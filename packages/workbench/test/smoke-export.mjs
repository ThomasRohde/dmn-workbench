// The Export dialog in a real browser. Called by smoke.mjs (ONLY=export runs this part alone).
// It checks the diagram as a picture: the preview, the files that the host writes next to the model, and the
// picture on the clipboard. And the documentation: the formatted copy, the page for print and Markdown, also
// for a model whose sources link to the web.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// a worked example: its sources link to their pages on the web
const linkedModel = fileURLToPath(new URL('../../../examples/aws-disaster-recovery/disaster-recovery-plan.dmn', import.meta.url));

export async function exportChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-export-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  await writeFile(join(ws, 'models', 'order-price.wizard.yaml'), 'schemaVersion: 1\nmode: form\nmodel:\n  file: order-price.dmn\n  decision: Price\npresentation:\n  title: Order confirmation\n');
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const errors = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const text = sel => page.locator(sel).first().textContent();
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    const opened = await post('dev/action/open_file', { path: 'models/loan-pre-approval.dmn' });
    if (opened.error) throw new Error('open: ' + opened.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn'));

    await page.click('[data-export-open]');
    await page.waitForSelector('.export-dialog');
    const preview = await page.locator('[data-export-preview] img').evaluate(async img => { await img.decode(); return { w: img.naturalWidth, h: img.naturalHeight, src: decodeURIComponent(img.src.split(',')[1]) }; });
    check('the Export dialog shows the diagram as a picture', preview.w > 300 && preview.h > 150 && preview.src.startsWith('<svg') && preview.src.includes('>Pre-approval</tspan>') && !preview.src.includes('foreignObject'), JSON.stringify({ w: preview.w, h: preview.h }));
    // the dialog takes the focus a moment after it shows
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-export') === 'copy-png', null, { timeout: 3000 }).catch(() => {});
    check('the focus is on "Copy as picture"', await page.evaluate(() => document.activeElement?.getAttribute('data-export')) === 'copy-png');

    // files next to the model
    await page.click('[data-export="save-svg"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('.diagram.svg'));
    const svg = await readFile(join(ws, 'models', 'loan-pre-approval.diagram.svg'), 'utf8').catch(() => '');
    check('"Save as SVG" writes <name>.diagram.svg next to the model', svg === preview.src && /Saved loan-pre-approval\.diagram\.svg/.test(await text('[data-export-saved]')) && (await text('.ex-path')).replace(/\\/g, '/').endsWith('models/loan-pre-approval.diagram.svg'), await text('[data-export-saved]'));
    await page.selectOption('[data-export-scale]', '1');
    await page.click('[data-export="save-png"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('.diagram.png'));
    const png = await readFile(join(ws, 'models', 'loan-pre-approval.diagram.png')).catch(() => Buffer.alloc(0));
    // the size of a PNG picture is at bytes 16 to 24
    const size = png.length > 24 ? { w: png.readUInt32BE(16), h: png.readUInt32BE(20) } : { w: 0, h: 0 };
    check('"Save as PNG" writes a PNG picture of the chosen size', png.subarray(1, 4).toString('latin1') === 'PNG' && size.w === preview.w && size.h === preview.h, JSON.stringify({ size, bytes: png.length }));
    await page.click('[data-export="open"]');
    await page.waitForTimeout(300);
    const asked = (await (await fetch(url + 'dev/opened')).json()).opened;
    check('"Open" asks the host to open the saved file', asked.length === 1 && asked[0] === 'export:models/loan-pre-approval.diagram.png', JSON.stringify(asked));

    // the clipboard
    await page.selectOption('[data-export-scale]', '2');
    await page.click('[data-export="copy-png"]');
    await page.waitForFunction(() => /clipboard, as a picture/.test(document.querySelector('.toast')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
    const clip = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const blob = await item.getType('image/png');
      const bitmap = await createImageBitmap(blob);
      return { types: item.types, w: bitmap.width, h: bitmap.height };
    }).catch(e => ({ error: String(e) }));
    check('"Copy as picture" puts a PNG picture on the clipboard, in the chosen size', clip.types?.includes('image/png') && clip.w === preview.w * 2 && clip.h === preview.h * 2, JSON.stringify(clip));
    await page.click('[data-export="copy-svg"]');
    await page.waitForTimeout(300);
    check('"Copy SVG text" puts the SVG on the clipboard', (await page.evaluate(() => navigator.clipboard.readText())) === preview.src);

    await page.keyboard.press('Escape');
    check('Escape closes the dialog right after a copy', (await page.locator('.export-dialog').count()) === 0);
    await page.click('[data-export-open]');
    await page.waitForSelector('.export-dialog');

    // without a background
    await page.uncheck('[data-export-background]');
    const clear = await page.locator('[data-export-preview] img').evaluate(img => decodeURIComponent(img.src.split(',')[1]));
    check('without "White background" the picture is see-through', clear.length < preview.src.length && !/<rect x="-?\d+" y="-?\d+" width="\d+" height="\d+" fill="#FFFFFF"\/>/.test(clear) && (await page.locator('[data-export-preview].clear').count()) === 1);

    // the documentation
    const clipboard = () => page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const read = async type => (item.types.includes(type) ? (await item.getType(type)).text() : '');
      return { html: await read('text/html'), plain: await read('text/plain') };
    }).catch(e => ({ html: '', plain: '', error: String(e) }));
    const toastSays = pattern => page.waitForFunction(p => new RegExp(p).test(document.querySelector('.toast')?.textContent ?? ''), pattern, { timeout: 8000 }).catch(() => {});
    await page.click('[data-export="copy-doc"]');
    await toastSays('with headings and tables');
    const whole = await clipboard();
    check('"Copy formatted" puts the documentation on the clipboard, as formatted content and as text',
      /<h1[^>]*>Loan pre-approval<\/h1>/.test(whole.html) && /<th colspan="2"[^>]*>When<\/th>/.test(whole.html) && whole.html.includes('&gt;= 720') && /<h2[^>]*>Test cases<\/h2>/.test(whole.html)
      && !/<style|<script|class=|<svg/.test(whole.html) && whole.plain.startsWith('# Loan pre-approval') && whole.plain.includes('| 1 | `>= 720` | `-` | `"Low"` |'), JSON.stringify({ html: whole.html.length, plain: whole.plain.length, error: whole.error }));
    await page.uncheck('[data-doc-opt="tests"]');
    await page.click('[data-export="copy-md"]');
    await toastSays('as Markdown');
    const markdown = await page.evaluate(() => navigator.clipboard.readText());
    check('"Copy as Markdown" leaves out what is not ticked', markdown.includes('## Data types') && !markdown.includes('## Test cases') && !markdown.includes('![Diagram]'), markdown.slice(0, 80));
    await page.check('[data-doc-opt="tests"]');

    await page.click('[data-export="save-html"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('.docs.html'));
    const html = await readFile(join(ws, 'models', 'loan-pre-approval.docs.html'), 'utf8').catch(() => '');
    check('"Save as HTML file" writes one page with the diagram in it', html.startsWith('<!doctype html>') && html.includes('<title>Loan pre-approval</title>') && html.includes('>Pre-approval</tspan>') && html.includes('@media print') && !/<script|foreignObject|src=|href=/.test(html), String(html.length));
    const shown = await context.newPage();
    await shown.setContent(html);
    const layout = await shown.evaluate(() => ({ tables: document.querySelectorAll('table').length, svg: document.querySelector('.diagram svg')?.getBoundingClientRect().width ?? 0, wide: document.documentElement.scrollWidth > innerWidth }));
    const pdf = await shown.pdf({ format: 'A4' }).catch(() => Buffer.alloc(0));
    check('the page shows the tables and the diagram, and prints to a PDF file', layout.tables >= 8 && layout.svg > 300 && !layout.wide && pdf.subarray(0, 4).toString('latin1') === '%PDF', JSON.stringify({ ...layout, pdf: pdf.length }));
    await shown.close();

    await rm(join(ws, 'models', 'loan-pre-approval.diagram.svg'));
    await page.click('[data-export="save-md"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('.docs.md'));
    const md = await readFile(join(ws, 'models', 'loan-pre-approval.docs.md'), 'utf8').catch(() => '');
    const again = await readFile(join(ws, 'models', 'loan-pre-approval.diagram.svg'), 'utf8').catch(() => '');
    check('"Save as Markdown file" writes the text, and the diagram as its own file', md.startsWith('# Loan pre-approval') && md.includes('![Diagram](loan-pre-approval.diagram.svg)') && md.includes('## Test cases') && again.startsWith('<svg'), String(md.length));

    await page.selectOption('[data-doc-scope]', { label: 'Decision: Credit risk category' });
    check('one element has no options for the whole model', (await page.locator('[data-doc-opt]').count()) === 0);
    await page.click('[data-export="copy-doc"]');
    await toastSays('"Credit risk category" is on the clipboard');
    const single = await clipboard();
    check('one element can be copied alone', /<h2[^>]*>Credit risk category<\/h2>/.test(single.html) && single.html.includes('Hit policy: Unique') && !single.html.includes('Monthly instalment(') && !single.html.includes('<h1'), String(single.html.length));

    await page.keyboard.press('Escape');
    check('Escape closes the dialog', (await page.locator('.export-dialog').count()) === 0);

    // from "Go to"
    await page.keyboard.press('Control+k');
    await page.keyboard.type('export');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.export-dialog');
    check('"Go to" has the command "Export the diagram or the documentation"', (await page.locator('[data-export-preview] img').count()) === 1);
    // at once, with no wait for the focus: Escape must close the dialog also when the focus is not inside it yet
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check('Escape closes the dialog that "Go to" opened', (await page.locator('.export-dialog').count()) === 0, await page.evaluate(() => JSON.stringify({ open: window.__workbench.getState().exportOpen, goTo: window.__workbench.getState().goTo, focus: document.activeElement?.outerHTML.slice(0, 90), goto: !!document.querySelector('.goto') })));
    await page.keyboard.press('Control+k');
    await page.keyboard.type('export');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.export-dialog');
    await page.waitForTimeout(300);
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check('Escape closes the dialog when the focus is on the page', (await page.locator('.export-dialog').count()) === 0);

    // a model with sources that link to their pages on the web: the host takes a link to an https: address
    await cp(linkedModel, join(ws, 'models', 'disaster-recovery-plan.dmn'));
    const example = await post('dev/action/open_file', { path: 'models/disaster-recovery-plan.dmn' });
    if (example.error) throw new Error('open: ' + example.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('disaster-recovery-plan.dmn'));
    await page.click('[data-export-open]');
    await page.waitForSelector('.export-dialog');
    await page.click('[data-export="save-html"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('disaster-recovery-plan.docs.html'), null, { timeout: 8000 }).catch(() => {});
    const linkedPage = await readFile(join(ws, 'models', 'disaster-recovery-plan.docs.html'), 'utf8').catch(() => '');
    const links = linkedPage.match(/<a href="https:\/\/[^"]+">/g) ?? [];
    check('"Save as HTML file" writes the page of a model whose sources link to the web, with the links',
      linkedPage.startsWith('<!doctype html>') && links.length >= 10 && links.some(l => l.includes('docs.aws.amazon.com/wellarchitected/')) && !/<script|foreignObject|src=|javascript:/.test(linkedPage),
      JSON.stringify({ bytes: linkedPage.length, links: links.length, toast: await page.locator('.toast').first().textContent().catch(() => '') }));
    await page.click('[data-export="save-svg"]');
    await page.waitForFunction(() => document.querySelector('[data-export-saved]')?.textContent.includes('disaster-recovery-plan.diagram.svg'), null, { timeout: 8000 }).catch(() => {});
    const linkedSvg = await readFile(join(ws, 'models', 'disaster-recovery-plan.diagram.svg'), 'utf8').catch(() => '');
    check('"Save as SVG" writes the diagram of that model', linkedSvg.startsWith('<svg') && !/<a[\s>]|href=/.test(linkedSvg), String(linkedSvg.length));
    await page.keyboard.press('Escape');
    const shot = async name => {
      if (!process.env.SHOTS) return;
      await mkdir(process.env.SHOTS, { recursive: true });
      await page.screenshot({ path: join(process.env.SHOTS, 'delivery-' + name + '.png') });
    };
    const price = await post('dev/action/open_file', { path: 'models/order-price.dmn' });
    if (price.error) throw new Error('open: ' + price.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('order-price.dmn'));
    await page.click('[data-export-open]');
    await page.selectOption('[data-service-pick]', 'Pricing service');
    await page.click('[data-export="preview-case"]');
    await page.selectOption('[data-preview-case]', '1');
    await shot('paper');
    const paper = await text('[data-preview-paper]');
    check('the form uses the title in the sidecar and the answer to the chosen case',
      paper.includes('Order confirmation') && paper.includes('Gold, small order') && /111[,.]25/.test(paper) &&
      await page.locator('[data-preview-check] [data-match="Same"]').count() === 1, paper);
    check('the wizard command uses the model without a service option', await text('[data-preview-build] code') === 'npx @trohde/dmn build order-price.dmn --target standard');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-print-worksheet]')]);
    const sheetHtml = await readFile(await download.path(), 'utf8');
    const printed = await context.newPage();
    await printed.emulateMedia({ media: 'print' });
    await printed.setContent(sheetHtml);
    const visible = await printed.locator('body').innerText();
    check('the file for print has only this case and no script', !/<script/i.test(sheetHtml) && /111[,.]25/.test(visible) && visible.includes('Gold') && !visible.includes('Regular'), visible);
    await printed.close();
    await page.bringToFront();
    await page.click('[data-preview-tab="js"]');
    const response = JSON.parse(await text('[data-preview-json]'));
    check('the JSON response has the named service result', response.status === 'decided' && response.result.Price === 111.25, JSON.stringify(response));
    await page.click('[data-preview-build] button');
    check('the copied build command has the unsaved service choice', await page.evaluate(() => navigator.clipboard.readText()) === 'npx @trohde/dmn build order-price.dmn --target js --service "Pricing service"');
    await page.click('[data-preview-tab="excel"]');
    const row = await page.locator('[data-preview-row] td').allTextContents();
    check('the Excel row includes the two input cells and a forecast from those cells', row.slice(0, 5).join('|') === 'Gold, small order|100|Gold|decided|111.25', JSON.stringify(row));
    await shot('row');
    await page.selectOption('[data-preview-case]', '0');
    check('another case updates the same row', (await text('[data-preview-row]')).includes('2250'));
    await page.setViewportSize({ width: 420, height: 750 });
    check('the wide sheet scrolls inside the preview', await page.locator('.delivery-body').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await shot('narrow');
    await page.click('[data-preview-tab="batch"]');
    const line = JSON.parse(await text('[data-preview-batch]'));
    check('the batch input has one line with the case name and facts', line.id === 'Regular, large order' && line.inputs.Order.amount === 2000);
    await page.selectOption('[data-preview-case]', '-1');
    check('the example can start with invented facts', await page.locator('.delivery-fields input').count() > 0);
    await page.getByText('Back to Export', { exact: true }).click();
    check('returning to Export keeps the service choice', await page.inputValue('[data-service-pick]') === 'Pricing service');
    await page.keyboard.press('Escape');
    check('the Export dialog reports no errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
