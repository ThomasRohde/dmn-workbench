// Makes the screenshots of the web page again: 1440 by 900 at scale 2, the font Inter, the sample models
// and the three worked examples of the folder examples/.
// Use: node scripts/shots.mjs [folder for the pictures] [name of one picture]
// It needs the built extension (npm run build in the root), `npm ci` in this folder, and Playwright.
// The pictures of the example wizards need the built wizards too: npm run examples in the root.
import { spawn, execSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = process.argv[2] ? resolve(process.argv[2]) : join(repo, 'site/src/assets/shots');
const only = process.argv[3];
await mkdir(out, { recursive: true });
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(join(globalRoot, 'x.js'))('playwright'));
}
const ws = await mkdtemp(join(tmpdir(), 'dmnwb-site-'));
await cp(join(repo, 'packages/workbench/samples'), join(ws, 'samples'), { recursive: true });
// the worked examples, without the built wizards and the exports
await cp(join(repo, 'examples'), join(ws, 'examples'), { recursive: true, filter: source => !/\.(html|svg)$/.test(source) });
// only the samples that the pictures show
const shown = /^(loan-pre-approval|fleet-insurance|quote-with-rates|rates)\./;
for (const name of await readdir(join(ws, 'samples'))) if (!shown.test(name)) await rm(join(ws, 'samples', name), { force: true });
const inter = (await readFile(join(repo, 'site/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'))).toString('base64');
const FONT = `@font-face { font-family: "Inter"; src: url(data:font/woff2;base64,${inter}) format("woff2"); font-weight: 100 900; }
  :root, body, .app { --font-sans: "Inter", system-ui, sans-serif !important; }`;
const extension = join(repo, 'plugin/extensions/dmn-workbench/extension.mjs');
const start = async (port, extra = []) => { const child = spawn(process.execPath, [extension, '--dev', '--port', String(port), '--root', ws, ...extra], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(done => child.stdout.once('data', done)); return child; };
const servers = [];
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
const sleep = ms => new Promise(r => setTimeout(r, ms));
let port = 5400;

/** One shot: its own server (so that no state is left from the shot before) and its own page. */
async function shot(name, file, run, { extra = [], after } = {}) {
  if (only && only !== name) return;
  const p = ++port;
  const server = await start(p, extra); servers.push(server);
  const url = `http://127.0.0.1:${p}/`;
  const action = async (n, body = {}) => (await fetch(url + 'dev/action/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.tiles .dv-tab', { timeout: 20000 });
  await page.addStyleTag({ content: FONT });
  const opened = await action('open_file', { path: file.includes('/') ? file : 'samples/' + file });
  if (opened.error) console.log(name, 'open_file', JSON.stringify(opened).slice(0, 200));
  await sleep(600);
  const max = async title => { await page.locator(`.dv-tab:has-text("${title}")`).first().dblclick(); await sleep(400); };
  const view = async id => { await page.click('[data-layout-menu]'); await page.click(`[data-tile-view="${id}"]`); await sleep(500); };
  await run({ page, action, max, view, context });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(720, 2);
  await sleep(700);
  // the first font of the page: it must be Inter
  const fonts = await page.evaluate(() => [...new Set([...document.querySelectorAll('.app *')].slice(0, 400).map(e => getComputedStyle(e).fontFamily.split(',')[0]))].join(' | '));
  if (after) await after({ page, context, name }); else await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name, 'fonts:', fonts);
  await context.close();
  server.kill();
}

/** A picture of a built wizard file, 1200 by 800, with the font Inter. */
async function wizardShot(name, file, run) {
  if (only && only !== name) return;
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light', locale: 'en-US', bypassCSP: true });
  const page = await context.newPage();
  await page.goto(pathToFileURL(join(repo, 'examples', file)).href);
  await page.addStyleTag({ content: `${FONT} html, body, body * { font-family: "Inter", system-ui, sans-serif !important; }` });
  await run(page);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(600, 2);
  await sleep(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name, 'fonts:', await page.evaluate(() => [...new Set([...document.querySelectorAll('body *')].slice(0, 300).map(e => getComputedStyle(e).fontFamily.split(',')[0]))].join(' | ')));
  await context.close();
}

try {
  await shot('tiles', 'loan-pre-approval.dmn', async ({ action }) => {
    await action('select', { element: 'Credit risk category', testCase: 'Medium risk, can pay' });
  });
  await shot('map', 'quote-with-rates.dmn', async ({ action, max, page }) => {
    await max('Map');
  });
  await shot('table', 'loan-pre-approval.dmn', async ({ action, max }) => {
    await action('select', { element: 'Credit risk category', testCase: 'Medium risk, can pay' });
    await max('Focus');
  });
  await shot('feel', 'fleet-insurance.dmn', async ({ action, max }) => {
    await action('select', { element: 'Quote summary' });
    await max('Focus');
  });
  await shot('tests', 'loan-pre-approval.dmn', async ({ action, max }) => {
    await action('select', { element: 'Pre-approval', testCase: 'Score at limit 620' });
  });
  await shot('proposal', 'loan-pre-approval.dmn', async ({ action, page }) => {
    await action('select', { element: 'Credit risk category', testCase: 'Medium risk, can pay' });
    const r = await action('propose_change', { title: 'Refer applicants at the score limit', summary: 'The case "Score at limit 620" expects "Referred", but rule 2 starts at 620. This change moves a score of 620 from rule 2 to rule 4.', operations: [
      { op: 'update_rule', decision: 'Credit risk category', rule: 2, when: ['(620..720)', '>= 25'] },
      { op: 'update_rule', decision: 'Credit risk category', rule: 3, when: ['(620..720)', '< 25'] },
      { op: 'update_rule', decision: 'Credit risk category', rule: 4, when: ['<= 620', '-'] },
    ] });
    if (!r.result?.proposalId) console.log('proposal', JSON.stringify(r).slice(0, 400));
    await page.waitForSelector('.proposal');
  });
  // the preview of the wizard is a frame with a style sheet of its own: it gets Inter too
  await shot('wizard', 'loan-pre-approval.dmn', async ({ view, max, page }) => {
    await view('wizard'); await max('Wizard');
    await sleep(800);
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue;
      await frame.addStyleTag({ content: `${FONT} html, body, body * { font-family: "Inter", system-ui, sans-serif !important; }` });
      console.log('wizard frame fonts:', await frame.evaluate(() => [...new Set([...document.querySelectorAll('body *')].slice(0, 300).map(e => getComputedStyle(e).fontFamily.split(',')[0]))].join(' | ')));
    }
    // a click on the title of the preview: the sidecar marks its line, and the tool bar for the assistant opens
    await page.frameLocator('.wv-frame').locator('[data-src="presentation.title"]').first().click();
    await page.waitForSelector('[data-pick-bar]');
    await sleep(500);
  });
  await shot('help', 'loan-pre-approval.dmn', async ({ view, max, page }) => {
    await view('help'); await max('Help');
    await page.locator('[data-toc="focus"]').first().click().catch(() => {});
    await sleep(300);
    await page.locator('[data-toc="focus-hit-policies"]').first().click();
    await sleep(600);
  });
  await shot('coverage', 'loan-pre-approval.dmn', async ({ page }) => { await page.click('[data-coverage-open]'); await page.waitForSelector('.coverage-dialog'); });

  // the three worked examples: the Map with a note open in Focus, and the built wizard
  await shot('example-psd2', 'examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn', async ({ page }) => {
    await page.locator('.map [data-node="note_about"]').first().focus(); await page.keyboard.press('Enter'); await sleep(500);
    await page.click('.note-mode button:has-text("Read")'); await page.evaluate(() => document.querySelector('.map [title="Show the whole diagram"]')?.click()); await sleep(500);
  });
  await shot('example-dr', 'examples/aws-disaster-recovery/disaster-recovery-plan.dmn', async ({ page }) => {
    await page.locator('.map [data-node="note_about"]').first().focus(); await page.keyboard.press('Enter'); await sleep(500);
    await page.click('.note-mode button:has-text("Read")'); await page.evaluate(() => document.querySelector('.map [title="Show the whole diagram"]')?.click()); await sleep(500);
  });
  // the diagram is wide (a row of imported elements): the Map shows its left part, the decisions of the root model
  // the diagram is wide (a row of imported elements): the Map shows the decisions of the root model, then the note opens
  await shot('example-placement', 'examples/eu-bank-workload-placement/workload-placement.dmn', async ({ page }) => {
    // clicks from the page itself: a click of Playwright would scroll the tile to the button
    for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelector('.map [title="Zoom in"]').click()); await sleep(300); }
    const box = await page.evaluate(() => {
      const rects = [...document.querySelectorAll('.map [data-node^="d_"], .map [data-node^="in_"], .map [data-node^="ks_"]')].map(e => e.getBoundingClientRect());
      const svg = document.querySelector('.map svg.map-svg').getBoundingClientRect();
      return { x: (Math.min(...rects.map(r => r.left)) + Math.max(...rects.map(r => r.right))) / 2, y: (Math.min(...rects.map(r => r.top)) + Math.max(...rects.map(r => r.bottom))) / 2, cx: svg.left + svg.width / 2, cy: svg.top + svg.height / 2, bottom: svg.bottom, left: svg.left };
    });
    const from = { x: box.left + 40, y: box.bottom - 30 };
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.mouse.move(from.x + (box.cx - box.x) / 2, from.y + (box.cy - box.y) / 2, { steps: 5 });
    await page.mouse.move(from.x + box.cx - box.x, from.y + box.cy - box.y, { steps: 5 }); await page.mouse.up(); await sleep(500);
    await page.evaluate(() => document.querySelector('.map [data-node="note_root"]').focus({ preventScroll: true })); await page.keyboard.press('Enter'); await sleep(500);
    await page.click('.note-mode button:has-text("Read")'); await sleep(500);
  });
  // a page in the middle of a route: the parts of the outline, a quote of the regulation and the help panel
  await wizardShot('example-psd2-wizard', 'psd2-sca-exemptions/psd2-sca-exemptions.wizard.html', async page => {
    const answer = async label => { await page.locator('.wz-option-label', { hasText: new RegExp(`^${label}$`) }).first().click(); await sleep(250); };
    for (const label of ['Initiates a payment', 'No', 'Yes', 'Yes', 'Remote', 'Card-based payment']) await answer(label);
  });
  await wizardShot('example-dr-wizard', 'aws-disaster-recovery/disaster-recovery-plan.wizard.html', async page => {
    await page.locator('[data-action="start"]').click().catch(() => {});
    await sleep(300);
  });
  // the result of the first test case: the recommended plan of a hybrid workload
  await wizardShot('example-placement-wizard', 'eu-bank-workload-placement/workload-placement.wizard.html', async page => {
    const cases = createRequire(join(repo, 'x.js'))('yaml').parse(await readFile(join(repo, 'examples/eu-bank-workload-placement/workload-placement.tests.yaml'), 'utf8')).cases;
    const flagship = cases.find(c => c.name.startsWith('F01'));
    await page.evaluate(c => window.dmnWizard.setExample({ name: c.name, values: c.inputs }), flagship);
    await page.locator('.wz-start [data-action="example"]').click();
    for (let i = 0; i < 8 && !(await page.locator('.wz-result').count()); i++) { await page.locator('[data-action="next"]').click(); await sleep(250); }
    await page.locator('.wz-result').waitFor();
  });

  // the desktop app: the real page of the bar above the real workbench page
  await shot('desktop', 'loan-pre-approval.dmn', async ({ action, page }) => {
    await action('select', { element: 'Pre-approval', testCase: 'Medium risk, can pay' });
    await page.addStyleTag({ content: `body { padding-top: 36px !important; } [data-theme-choice], .theme-menu { display: none !important; }` });
  }, { extra: ['--assistant', 'mcp'], after: async ({ page, context, name }) => {
    const below = await page.screenshot();
    const barContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', bypassCSP: true });
    const barPage = await barContext.newPage();
    await barPage.addInitScript(() => {
      const menus = ['File', 'Edit', 'View', 'Assistant', 'Help'].map(label => ({ label, key: label[0].toLowerCase(), items: [] }));
      window.desktop = { call: async n => n === 'bar:info' ? { menus, folder: 'samples' } : n === 'bar:size' ? { width: 1200, height: 600 } : null, onChange() {}, onMenu() {} };
    });
    await barPage.goto(pathToFileURL(join(repo, 'packages/host-desktop/pages/bar.html')).href);
    await barPage.waitForSelector('#menus button');
    await barPage.addStyleTag({ content: `@font-face { font-family: "Inter"; src: url(data:font/woff2;base64,${inter}) format("woff2"); font-weight: 100 900; } html, body, button, * { font-family: "Inter", system-ui, sans-serif !important; }` });
    await barPage.evaluate(() => document.fonts.ready);
    await sleep(300);
    const top = await barPage.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 1440, height: 36 } });
    const joined = await context.newPage();
    await joined.setContent(`<body style="margin:0;position:relative;width:1440px;height:900px;overflow:hidden">
      <img src="data:image/png;base64,${below.toString('base64')}" style="position:absolute;left:0;top:0;width:1440px;height:900px">
      <img src="data:image/png;base64,${top.toString('base64')}" style="position:absolute;left:0;top:0;width:1440px;height:36px">
      <div style="position:absolute;left:0;right:0;top:35px;height:1px;background:#E3E8EB"></div>
      <svg style="position:absolute;right:0;top:0" width="138" height="36" viewBox="0 0 138 36" fill="none" stroke="#003755" stroke-width="1">
        <path d="M18 18.500h10M59 13.500h10v10h-10zM110 13l10 10M120 13l-10 10"/></svg></body>`);
    await sleep(300);
    await joined.screenshot({ path: join(out, `${name}.png`) });
  } });
} finally {
  await browser.close();
  for (const s of servers) s.kill();
  await rm(ws, { recursive: true, force: true }).catch(() => {});
}
console.log('done');
