// The Export dialog in a real browser. Called by smoke.mjs (ONLY=export runs this part alone).
// It checks the diagram as a picture: the preview, the files that the host writes next to the model, and the
// picture on the clipboard.
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function exportChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-export-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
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
    await page.uncheck('.ex-check input');
    const clear = await page.locator('[data-export-preview] img').evaluate(img => decodeURIComponent(img.src.split(',')[1]));
    check('without "White background" the picture is see-through', clear.length < preview.src.length && !/<rect x="-?\d+" y="-?\d+" width="\d+" height="\d+" fill="#FFFFFF"\/>/.test(clear) && (await page.locator('[data-export-preview].clear').count()) === 1);
    await page.keyboard.press('Escape');
    check('Escape closes the dialog', (await page.locator('.export-dialog').count()) === 0);

    // from "Go to"
    await page.keyboard.press('Control+k');
    await page.keyboard.type('export');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.export-dialog');
    check('"Go to" has the command "Export the diagram as a picture"', (await page.locator('[data-export-preview] img').count()) === 1);
    await page.keyboard.press('Escape');
    check('the Export dialog reports no errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
