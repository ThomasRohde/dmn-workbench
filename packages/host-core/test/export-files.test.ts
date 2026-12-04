/** The export files of a model: the server writes them next to the model, and opens only what it wrote. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanRoot, startWorkbench, type Workbench } from '../src/index';
import { exportBytes, isExportFile } from '../src/export-files';

// the smallest PNG picture: one pixel
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#fff"/></svg>';

let workspace = '';
let ui = '';
let bench: Workbench;
const opened: string[] = [];

beforeAll(async () => {
  workspace = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-export-')));
  ui = cleanRoot(mkdtempSync(join(tmpdir(), 'dmnwb-export-ui-')));
  writeFileSync(join(workspace, 'loan.dmn'), '<definitions name="Loan" namespace="urn:loan"/>');
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>ui</title>');
  bench = await startWorkbench({ root: workspace, uiDir: ui, compilerPlaces: [], openFile: file => { opened.push(file); } });
});
afterAll(() => {
  bench?.close();
  for (const dir of [workspace, ui]) if (dir) rmSync(dir, { recursive: true, force: true });
});

const post = (route: string, body: unknown) => fetch(bench.url + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('the content of an export file', () => {
  it('takes a picture and a text', () => {
    expect(exportBytes('svg', SVG).toString('utf8')).toBe(SVG);
    expect(exportBytes('png', PNG).subarray(1, 4).toString('latin1')).toBe('PNG');
    expect(exportBytes('md', '# Loan\n\n| a | b |\n').toString('utf8')).toContain('# Loan');
    expect(exportBytes('html', '<!doctype html><html><body><p>if once = true then 1</p></body></html>').length).toBeGreaterThan(20);
  });
  it('refuses what is not of the kind', () => {
    expect(() => exportBytes('png', Buffer.from('not a picture, but long enough to be one').toString('base64'))).toThrow('not a PNG');
    expect(() => exportBytes('png', '<svg/>')).toThrow('base64');
    expect(() => exportBytes('svg', '<html></html>')).toThrow('not an SVG');
    expect(() => exportBytes('html', '<p>text</p>')).toThrow('not an HTML document');
    expect(() => exportBytes('svg', '')).toThrow('missing');
    expect(() => exportBytes('svg', 5)).toThrow('missing');
  });
  it('refuses a part that runs in a browser', () => {
    for (const bad of ['<svg xmlns="x"><script>alert(1)</script></svg>', '<svg xmlns="x" onload="alert(1)"></svg>', '<svg xmlns="x"><a href="javascript:alert(1)">x</a></svg>', '<svg xmlns="x"><foreignObject><p>x</p></foreignObject></svg>']) {
      expect(() => exportBytes('svg', bad), bad).toThrow('runs in a browser');
    }
    expect(() => exportBytes('html', '<!doctype html><iframe src="https://example.org"></iframe>')).toThrow('runs in a browser');
  });
  it('knows the names of export files', () => {
    expect(['a.diagram.svg', 'a.DIAGRAM.PNG', 'x/a.docs.html', 'a.docs.md'].every(isExportFile)).toBe(true);
    expect(['a.svg', 'a.dmn', 'a.wizard.html', 'a.md'].some(isExportFile)).toBe(false);
  });
});

describe('the export routes', () => {
  it('write the file next to the model, with the name of the kind', async () => {
    const svg = await (await post('api/export', { path: 'loan.dmn', kind: 'svg', content: SVG })).json() as { ok: boolean; path: string; fullPath: string; bytes: number };
    expect(svg).toMatchObject({ ok: true, kind: 'svg', path: 'loan.diagram.svg', bytes: SVG.length });
    expect(readFileSync(join(workspace, 'loan.diagram.svg'), 'utf8')).toBe(SVG);
    expect(svg.fullPath).toBe(join(workspace, 'loan.diagram.svg'));
    const png = await (await post('api/export', { path: 'loan.dmn', kind: 'png', content: PNG })).json();
    expect(png).toMatchObject({ ok: true, path: 'loan.diagram.png', bytes: Buffer.from(PNG, 'base64').length });
    expect(readFileSync(join(workspace, 'loan.diagram.png')).equals(Buffer.from(PNG, 'base64'))).toBe(true);
    // a second export replaces the file
    expect((await post('api/export', { path: 'loan.dmn', kind: 'svg', content: SVG.replace('#fff', '#eee') })).status).toBe(200);
    expect(readFileSync(join(workspace, 'loan.diagram.svg'), 'utf8')).toContain('#eee');
  });
  it('refuse another kind, another place and a model that is not there', async () => {
    expect((await post('api/export', { path: 'loan.dmn', kind: 'exe', content: 'x' })).status).toBe(400);
    expect((await post('api/export', { path: 'loan.dmn', kind: 'constructor', content: 'x' })).status).toBe(400);
    expect((await post('api/export', { path: '../loan.dmn', kind: 'svg', content: SVG })).status).toBe(400);
    expect((await post('api/export', { path: 'other.dmn', kind: 'svg', content: SVG })).status).toBe(404);
    expect((await post('api/export', { path: 'loan.tests.yaml', kind: 'svg', content: SVG })).status).toBe(400);
    expect((await post('api/export', { path: 'loan.dmn', kind: 'svg', content: '<svg onload="x()"></svg>' })).status).toBe(400);
    expect(existsSync(join(workspace, 'other.diagram.svg'))).toBe(false);
  });
  it('open only a file that this process exported, and that did not change', async () => {
    await post('api/export', { path: 'loan.dmn', kind: 'svg', content: SVG });
    expect((await post('api/export/open', { path: 'loan.diagram.svg' })).status).toBe(200);
    expect(opened).toEqual([join(workspace, 'loan.diagram.svg')]);
    writeFileSync(join(workspace, 'loan.diagram.svg'), SVG + '<!-- changed -->');
    expect((await post('api/export/open', { path: 'loan.diagram.svg' })).status).toBe(409);
    writeFileSync(join(workspace, 'other.diagram.svg'), SVG);
    expect((await post('api/export/open', { path: 'other.diagram.svg' })).status).toBe(409);
    expect((await post('api/export/open', { path: 'loan.dmn' })).status).toBe(400);
    expect((await post('api/export/open', { path: '../x.diagram.svg' })).status).toBe(400);
    expect(opened).toHaveLength(1);
  });
});
