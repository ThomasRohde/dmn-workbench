/**
 * File safety of the extension server: writes stay inside the workspace, never go through a link,
 * and only a wizard sidecar can be removed. Runs the real server in dev mode on a temporary folder.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const extension = resolve(here, '../../../.github/extensions/dmn-workbench/extension.mjs');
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
