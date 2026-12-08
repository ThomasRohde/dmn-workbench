/**
 * File safety of the extension server: writes stay inside the workspace, never go through a link,
 * and only a wizard sidecar can be removed. Runs the real server in dev mode on a temporary folder.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const extension = resolve(here, '../../../plugin/extensions/dmn-workbench/extension.mjs');
const PORT = 5187;
const url = (path: string) => `http://127.0.0.1:${PORT}/${path}`;

let server: ChildProcess;
let workspace = '';
let outside = '';

const post = async (path: string, body: unknown) => {
  const r = await fetch(url(path), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as Record<string, any> };
};

beforeAll(async () => {
  workspace = mkdtempSync(join(tmpdir(), 'dmnwb-files-'));
  outside = mkdtempSync(join(tmpdir(), 'dmnwb-outside-'));
  cpSync(resolve(here, '../samples/loan-pre-approval.dmn'), join(workspace, 'loan.dmn'));
  server = spawn(process.execPath, [extension, '--dev', '--port', String(PORT), '--root', workspace], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url('api/files'))).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('The dev server did not start.');
}, 30_000);

afterAll(() => {
  server?.kill();
  for (const dir of [workspace, outside]) if (dir) rmSync(dir, { recursive: true, force: true });
});

/** Makes a link, or says false where the system does not allow links (Windows without developer mode). */
function link(target: string, path: string): boolean {
  try {
    symlinkSync(target, path, 'file');
    return true;
  } catch {
    return false;
  }
}

describe('the extension server and files', () => {
  it('builds the wizard HTML file next to the model', async () => {
    const r = await post('api/wizard/build', { path: 'loan.dmn' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, path: 'loan.wizard.html' });
    const html = readFileSync(join(workspace, 'loan.wizard.html'), 'utf8');
    expect(html.startsWith('<!doctype html>') || html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(r.body.bytes).toBe(Buffer.byteLength(html, 'utf8'));
  }, 60_000);

  it('builds the wizard with external scripts: two script files next to the HTML file, and a preview with inline scripts', async () => {
    const base = 'https://example.sharepoint.com/sites/team/SiteAssets/wizard/';
    const r = await post('api/wizard/build', { path: 'loan.dmn', scripts: 'external', scriptBaseUrl: base });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, path: 'loan.wizard.html', scripts: [{ role: 'engine' }, { role: 'runtime' }] });
    const html = readFileSync(join(workspace, 'loan.wizard.html'), 'utf8');
    for (const file of r.body.scripts) {
      expect(file.path).toMatch(/^dmn-wizard-(engine|runtime)\.[0-9a-f]{16}\.js$/);
      expect(file.url).toBe(base + file.name);
      expect(readFileSync(join(workspace, file.path)).length).toBe(file.bytes);
      expect(html).toContain(`<script src="${file.url}"></script>`);
    }
    expect(html).toContain(`script-src ${r.body.scripts[0].url} ${r.body.scripts[1].url};`);
    // The preview shows the same wizard with inline scripts: the script files are not at their real address on this computer.
    const frame = await (await fetch(url('api/wizard/preview-frame?path=loan.wizard.html'))).text();
    expect(frame).not.toContain('<script src=');
    expect(frame).toMatch(/script-src 'sha256-/);
    const data = (text: string) => /id="wizard-data">([\s\S]*?)<\/script>/.exec(text)![1];
    expect(data(frame)).toBe(data(html));
    // Wrong values are refused, and nothing is written.
    expect((await post('api/wizard/build', { path: 'loan.dmn', scripts: 'somewhere' })).status).toBe(400);
    const bad = await post('api/wizard/build', { path: 'loan.dmn', scripts: 'external', scriptBaseUrl: 'https://a.example/; script-src *' });
    expect(bad.body).toMatchObject({ ok: false, problems: [{ path: 'scriptBaseUrl' }] });
    expect(readFileSync(join(workspace, 'loan.wizard.html'), 'utf8')).toBe(html);
    // Overrides are in the built file and in the copy for the preview. The sidecar file is not needed for them.
    const withSubmit = await post('api/wizard/build', { path: 'loan.dmn', scripts: 'external', sidecarOverrides: { schemaVersion: 1, mode: 'form', export: { explicitActions: ['submit'], submit: { targetOrigin: 'https://example.sharepoint.com' } } } });
    expect(withSubmit.body).toMatchObject({ ok: true, sidecarOverrides: true });
    const info = (await (await fetch(url('api/wizard/preview-info?path=loan.wizard.html'))).json()) as Record<string, any>;
    expect(info.submit).toEqual({ targetOrigin: 'https://example.sharepoint.com', label: null });
    expect(await (await fetch(url('api/wizard/preview-frame?path=loan.wizard.html'))).text()).toContain('"targetOrigin":"*"');
    expect((await post('api/wizard/build', { path: 'loan.dmn', sidecarOverrides: ['x'] })).status).toBe(400);
    // A build with inline scripts again: the preview shows the file itself.
    expect((await post('api/wizard/build', { path: 'loan.dmn' })).body.scripts).toBeUndefined();
    expect(await (await fetch(url('api/wizard/preview-frame?path=loan.wizard.html'))).text()).toBe(readFileSync(join(workspace, 'loan.wizard.html'), 'utf8'));
  }, 60_000);

  it('gives the preview the picture files next to the model, and nothing else', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>';
    writeFileSync(join(workspace, 'logo.svg'), svg);
    writeFileSync(join(workspace, 'fake.png'), 'not a picture');
    writeFileSync(join(outside, 'private.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    const linked = link(join(outside, 'private.png'), join(workspace, 'away.png'));
    mkdirSync(join(workspace, 'folder.png'));
    const r = await post('api/wizard/images', { path: 'loan.dmn', files: ['folder.png', 'logo.svg', 'missing.png', '../private.png', 'fake.png', 'away.png', 'notes.txt'] });
    expect(r.status).toBe(200);
    expect(r.body.images).toEqual({ 'logo.svg': `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` });
    if (linked) rmSync(join(workspace, 'away.png'), { force: true });
    expect((await post('api/wizard/images', { path: 'loan.dmn', files: 'logo.svg' })).status).toBe(400);
    expect((await post('api/wizard/images', { path: 'loan.wizard.yaml', files: [] })).status).toBe(400);
    expect((await post('api/wizard/images', { path: '../loan.dmn', files: [] })).status).toBe(400);
    for (const f of ['logo.svg', 'fake.png', 'folder.png']) rmSync(join(workspace, f), { recursive: true, force: true });
  }, 60_000);

  it('does not write the HTML file through a link that leaves the workspace', async () => {
    const secret = join(outside, 'keep.txt');
    writeFileSync(secret, 'do not change');
    rmSync(join(workspace, 'loan.wizard.html'), { force: true });
    if (!link(secret, join(workspace, 'loan.wizard.html'))) return; // links are not allowed on this machine
    const r = await post('api/wizard/build', { path: 'loan.dmn' });
    expect(r.status).toBe(400);
    expect(r.body.error ?? r.body.message).toMatch(/link/);
    expect(readFileSync(secret, 'utf8')).toBe('do not change');
    rmSync(join(workspace, 'loan.wizard.html'), { force: true });
  }, 60_000);

  it('does not build a wizard from a sidecar that is a link to a file outside the workspace', async () => {
    const secret = join(outside, 'private.wizard.yaml');
    writeFileSync(secret, ['schemaVersion: 1', 'privateMarker: do-not-share', ''].join(String.fromCharCode(10)));
    cpSync(resolve(here, '../samples/loan-pre-approval.dmn'), join(workspace, 'linked.dmn'));
    if (!link(secret, join(workspace, 'linked.wizard.yaml'))) return; // links are not allowed on this machine
    const r = await post('api/wizard/build', { path: 'linked.dmn' });
    expect(r.status).toBe(400);
    expect(existsSync(join(workspace, 'linked.wizard.html'))).toBe(false);
    rmSync(join(workspace, 'linked.wizard.yaml'), { force: true });
    rmSync(join(workspace, 'linked.dmn'), { force: true });
  }, 60_000);

  it('does not write a model, tests or sidecar file through a link', async () => {
    const secret = join(outside, 'keep.yaml');
    writeFileSync(secret, 'do not change');
    if (!link(secret, join(workspace, 'loan.wizard.yaml'))) return;
    const r = await post('api/file', { path: 'loan.wizard.yaml', content: 'schemaVersion: 1\n' });
    expect(r.status).toBe(400);
    expect(readFileSync(secret, 'utf8')).toBe('do not change');
    rmSync(join(workspace, 'loan.wizard.yaml'), { force: true });
  });

  it('removes a sidecar, and nothing else', async () => {
    await post('api/file', { path: 'loan.wizard.yaml', content: 'schemaVersion: 1\nmode: form\n' });
    expect(existsSync(join(workspace, 'loan.wizard.yaml'))).toBe(true);
    expect((await post('api/file/remove', { path: 'loan.wizard.yaml' })).body).toMatchObject({ removed: true });
    expect(existsSync(join(workspace, 'loan.wizard.yaml'))).toBe(false);
    expect((await post('api/file/remove', { path: 'loan.wizard.yaml' })).body).toMatchObject({ removed: false });
    expect((await post('api/file/remove', { path: 'loan.dmn' })).status).toBe(400);
    expect((await post('api/file/remove', { path: '../x.wizard.yaml' })).status).toBe(400);
    expect(existsSync(join(workspace, 'loan.dmn'))).toBe(true);
  });
});

describe('the extension server and imported models', () => {
  const sample = (name: string) => readFileSync(resolve(here, '../samples', name), 'utf8');

  it('lists every model of the workspace with its namespace and name', async () => {
    cpSync(resolve(here, '../samples/rates.dmn'), join(workspace, 'shared', 'rates.dmn'), { recursive: true });
    // a root element with a prefix, attributes in single quotes, a comment in front and an escaped character
    writeFileSync(join(workspace, 'odd.dmn'), `<?xml version="1.0"?>\n<!-- <definitions namespace="not this one"> -->\n<dmn:definitions xmlns:dmn="https://www.omg.org/spec/DMN/20240513/MODEL/"\n  name='Odd &amp; even' namespace='urn:odd'/>`);
    writeFileSync(join(workspace, 'broken.dmn'), 'not xml');
    const models = ((await (await fetch(url('api/models'))).json()) as { models: { path: string; namespace: string; name: string }[] }).models;
    expect(models).toEqual(expect.arrayContaining([
      { path: 'loan.dmn', namespace: expect.stringContaining('loan'), name: expect.any(String) },
      { path: 'shared/rates.dmn', namespace: 'https://example.org/dmn/rates', name: 'Rates' },
      { path: 'odd.dmn', namespace: 'urn:odd', name: 'Odd & even' },
      { path: 'broken.dmn', namespace: '', name: '' },
    ]));
  });

  it('builds a wizard for a model with an import: the file named by locationURI goes into the HTML file', async () => {
    writeFileSync(join(workspace, 'shared', 'quote.dmn'), sample('quote-with-rates.dmn'));
    const r = await post('api/wizard/build', { path: 'shared/quote.dmn' });
    expect(r.body.problems?.filter((p: { severity: string }) => p.severity === 'error')).toEqual([]);
    expect(r.body).toMatchObject({ ok: true, mode: 'form', importedModels: 1, path: 'shared/quote.wizard.html' });
    const html = readFileSync(join(workspace, 'shared', 'quote.wizard.html'), 'utf8');
    const data = JSON.parse(/<script type="application\/json" id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]);
    expect(data.imports).toHaveLength(1);
    expect(data.imports[0]).toContain('namespace="https://example.org/dmn/rates"');
  });

  it('finds the imported model anywhere in the workspace by its namespace', async () => {
    writeFileSync(join(workspace, 'quote-far.dmn'), sample('quote-with-rates.dmn').replace(' locationURI="rates.dmn"', ' locationURI="not-here.dmn"'));
    const r = await post('api/wizard/build', { path: 'quote-far.dmn' });
    expect(r.body).toMatchObject({ ok: true, importedModels: 1 });
  });

  it('does not put a model from outside the workspace into the HTML file', async () => {
    const ns = 'https://example.org/dmn/rates-private';
    writeFileSync(join(outside, 'private-rates.dmn'), sample('rates.dmn').split('https://example.org/dmn/rates').join(ns));
    const away = relative(workspace, join(outside, 'private-rates.dmn')).split(sep).join('/');
    writeFileSync(join(workspace, 'quote-out.dmn'), sample('quote-with-rates.dmn').split('https://example.org/dmn/rates').join(ns).replace(' locationURI="rates.dmn"', ` locationURI="${away}"`));
    const r = await post('api/wizard/build', { path: 'quote-out.dmn' });
    expect(r.body.ok).toBe(false);
    expect(r.body.importedModels).toBe(0);
    expect(existsSync(join(workspace, 'quote-out.wizard.html'))).toBe(false);
  });

  it('refuses to build when the imported model is nowhere, and says which import', async () => {
    writeFileSync(join(workspace, 'quote-lost.dmn'), sample('quote-with-rates.dmn').split('https://example.org/dmn/rates').join('https://example.org/dmn/rates-lost'));
    const r = await post('api/wizard/build', { path: 'quote-lost.dmn' });
    expect(r.body.ok).toBe(false);
    expect(r.body.importedModels).toBe(0);
    expect(r.body.problems.map((p: { message: string }) => p.message).join(' ')).toMatch(/imports the model "rates"/);
    expect(existsSync(join(workspace, 'quote-lost.wizard.html'))).toBe(false);
  });
});
