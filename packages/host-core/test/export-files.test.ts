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
    const svg = (inside: string, attributes = '') => `<svg xmlns="http://www.w3.org/2000/svg"${attributes}>${inside}</svg>`;
    for (const bad of [
      svg('<script>alert(1)</script>'), svg('', ' onload="alert(1)"'), svg('<a href="javascript:alert(1)">x</a>'), svg('<foreignObject><p>x</p></foreignObject>'),
      // an address that a browser decodes after a check of the raw text
      svg('<a href="jav&#97;script:alert(1)"><text>x</text></a>'), svg('<path href="#a"/>'), svg('<image xlink:href="https://example.org/x.png"/>'),
      svg('<rect style="fill:url(https://example.org/x)"/>'), svg('<rect fill="url(&#104;ttps://example.org/x)"/>'), svg('<rect fill="u\\72l(x)"/>'),
      svg('<set attributeName="href" to="javascript:alert(1)"/>'), svg('<rect/>', ' xmlns:xlink="http://www.w3.org/1999/xlink"'),
      // markup that only a browser repairs
      svg('<rect/onload=alert(1)>'), svg("<rect onload='alert(1)'/>"), svg('<rect ONLOAD="alert(1)"/>'), svg('<!-- note -->'), svg('<![CDATA[<script>x</script>]]>'), svg('<rect fill=red/>'), svg('< script>x'),
    ]) expect(() => exportBytes('svg', bad), bad).toThrow('runs in a browser');
    const html = (inside: string) => `<!doctype html><html><head><title>x</title></head><body>${inside}</body></html>`;
    for (const bad of [
      html('<iframe src="https://example.org"></iframe>'), html('<img src="x" onerror="alert(1)">'), html('<form action="/x"><input></form>'),
      html('<p style="background:url(//example.org/x)">x</p>'), html('<style>@import "https://example.org/x.css";</style>'), html('<style>p { background: u/**/rl(x) }</style>'),
      html('<style></style><script>alert(1)</script>'), html('<style><!-- </style><script>alert(1)</script>'), html('<meta http-equiv="refresh" content="0;url=https://example.org">'),
      html('<link rel="stylesheet" href="x.css">'), html('<base href="https://example.org/">'), html('<svg><use href="#x"/></svg>'),
    ]) expect(() => exportBytes('html', bad), bad).toThrow('runs in a browser');
    // a link: only to an https: address, as a browser reads it, and with no attribute that acts
    for (const bad of [
      html('<a href="javascript:alert(1)">x</a>'), html('<a href="jav&#97;script:alert(1)">x</a>'), html('<a href="java&#9;script:alert(1)">x</a>'),
      html('<a href=" javascript:alert(1)">x</a>'), html('<a href=" https://example.org">x</a>'), html('<a href="https://exa&#10;mple.org">x</a>'),
      html('<a href="https://example.org/&quot;x">x</a>'), html('<a href="https://example.org/&#0;">x</a>'), html('<a href="https://example.org/&bogus;">x</a>'),
      html('<a href="http://example.org">x</a>'), html('<a href="//example.org">x</a>'), html('<a href="/x">x</a>'), html('<a href="#x">x</a>'),
      html('<a href="data:text/html,x">x</a>'), html('<a href="vbscript:x">x</a>'), html('<a href>x</a>'), html('<a href="">x</a>'),
      html('<a href="https://example.org" onclick="alert(1)">x</a>'), html('<a href="https://example.org" ping="https://example.org/p">x</a>'),
      html('<a href="https://example.org" download>x</a>'), html('<a href="https://example.org" target="_blank">x</a>'), html('<a xlink:href="https://example.org">x</a>'),
      html('<a href="https://example.org" style="background:url(https://example.org/x)">x</a>'), html('<a href="https://example.org" href="javascript:alert(1)">x</a>'),
      html('<p href="https://example.org">x</p>'), html('<svg><path href="https://example.org"/></svg>'), html('<a/href="https://example.org">x</a>'),
      html("<a href='https://example.org'>x</a>"),
    ]) expect(() => exportBytes('html', bad), bad).toThrow('runs in a browser');
    // a picture has no link
    expect(() => exportBytes('svg', svg('<a href="https://example.org"><text>x</text></a>'))).toThrow('the element <a>');
    // the example of the review: a tag that is not in the plain form
    expect(() => exportBytes('html', '<!doctype html><body/onload=alert(1)>')).toThrow(/not an HTML document|runs in a browser/);
    expect(() => exportBytes('html', '<!doctype html><html><body/onload=alert(1)></html>')).toThrow('runs in a browser');
  });
  it('takes the plain markup of a picture and of a document', () => {
    const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20" font-family="&quot;Segoe UI&quot;, sans-serif"><title>a &lt; b</title><defs><marker id="dmn-arrow" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#5C7F96"/></marker></defs>'
      + '<g transform="translate(2 2)"><rect width="10" height="10" rx="4" fill="#FFFFFF" stroke-dasharray="4 3"/><path d="M0 0L5 5" marker-end="url(#dmn-arrow)"/><text x="5" y="5" text-anchor="middle"><tspan x="5" dy="18">if x &gt; 1 then onload=1 &#128512;</tspan></text></g></svg>';
    expect(exportBytes('svg', picture).toString('utf8')).toBe(picture);
    expect(exportBytes('svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + picture).length).toBeGreaterThan(picture.length);
    const page = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Loan &amp; risk</title>\n<style>\n  body { font-family: 'Segoe UI', sans-serif; }\n  @page { margin: 16mm; }\n  @media print { tr { break-inside: avoid; } }\n</style>\n</head>\n<body>\n<h1 style="font-size:26px;margin:0 0 10px">Loan</h1>\n<table style="border-collapse:collapse"><thead><tr><th colspan="2" style="background:#e4eefb">When</th></tr></thead><tbody><tr><td><code style="font-family:Consolas, 'Courier New', monospace">&lt; 5</code><br>javascript: is only a word here, like url(x) and &lt;script&gt;</td></tr></tbody></table>\n<pre>a &amp;&amp; b</pre>\n<div class="diagram">${picture}</div>\n</body>\n</html>\n`;
    expect(exportBytes('html', page).toString('utf8')).toBe(page);
    // the source of a rule, linked to its page on the web: an https: address, with a query and a fragment
    const sources = page.replace('<pre>', '<table><tbody><tr><td><a href="https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp02.html">REL13-BP02</a></td>'
      + '<td><a href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32018R0389&amp;from=EN#d1e1003-23-1" title="Article 18">Article 18</a></td>'
      + '<td><a href="HTTPS://example.org/a%20b" style="color:#1c2530" lang="en"><code>x</code></a></td></tr></tbody></table>\n<pre>');
    expect(exportBytes('html', sources).toString('utf8')).toBe(sources);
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
  it('write the documentation of a model with a source that links to its web page', async () => {
    const page = '<!doctype html><html><head><title>Loan</title></head><body><table><tbody><tr><th>Where</th>'
      + '<td><a href="https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp02.html">REL13-BP02</a></td></tr></tbody></table></body></html>';
    const saved = await post('api/export', { path: 'loan.dmn', kind: 'html', content: page });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ ok: true, kind: 'html', path: 'loan.docs.html' });
    expect(readFileSync(join(workspace, 'loan.docs.html'), 'utf8')).toBe(page);
    const refused = await post('api/export', { path: 'loan.dmn', kind: 'html', content: page.replace('https://docs', 'javascript:alert(1)//docs') });
    expect(refused.status).toBe(400);
    expect((await refused.json() as { error: string }).error).toContain('a link that is not to an https: address');
    expect(readFileSync(join(workspace, 'loan.docs.html'), 'utf8')).toBe(page);
  });
  it('refuse another kind, another place and a model that is not there', async () => {
    expect((await post('api/export', { path: 'loan.dmn', kind: 'exe', content: 'x' })).status).toBe(400);
    expect((await post('api/export', { path: 'loan.dmn', kind: 'constructor', content: 'x' })).status).toBe(400);
    expect((await post('api/export', { path: '../loan.dmn', kind: 'svg', content: SVG })).status).toBe(400);
    expect((await post('api/export', { path: 'other.dmn', kind: 'svg', content: SVG })).status).toBe(404);
    expect((await post('api/export', { path: 'loan.tests.yaml', kind: 'svg', content: SVG })).status).toBe(400);
    expect((await post('api/export', { path: 'loan.dmn', kind: 'svg', content: '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>' })).status).toBe(400);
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
