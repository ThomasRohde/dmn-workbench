// Smoke test in a real browser (Edge, through Playwright). Run: npm run check -w @dmn-workbench/workbench
// It copies the sample models to a temp folder, starts the dev server there, and checks the main paths:
// load, test results, the keyboard in the table, undo, save, agent proposals and actions, Ask Copilot,
// the gap and overlap check, function (BKM) results, boxed expressions, the Map (many nodes, bends,
// decision services), a table with 200 rules, the file watcher, the wizard (smoke-wizard.mjs), the Copilot actions
// (smoke-copilot.mjs), the Help view (smoke-help.mjs) and three panel widths.
// ONLY=wizard runs the wizard part alone. ONLY=copilot runs the Copilot actions part alone. ONLY=help runs the help part alone.
// ONLY=imports runs the imported models part alone (smoke-imports.mjs).
// ONLY=neutral runs the part for a host without Copilot alone (smoke-neutral.mjs).
// ONLY=preview runs the preview of a built wizard alone (smoke-preview.mjs).
// ONLY=export runs the Export dialog alone (smoke-export.mjs).
// ONLY=warnings runs the warnings of the test cases alone (smoke-warnings.mjs).
// ONLY=types runs the static types of FEEL alone (smoke-types.mjs).
// ONLY=coverage runs the Coverage view alone (smoke-coverage.mjs).
// ONLY=tiles runs the tiled layout alone (smoke-tiles.mjs).
// ONLY=notes runs the notes with Markdown alone (smoke-notes.mjs).
// PARTS=core,wizard,... runs these parts (a list of the names above; "core" is the part on the main page that
// has no name of its own: load, results, keyboard, undo, save, the dividers and the widths). CI runs the parts
// in three jobs at the same time (.github/workflows/ci.yml). Each part prints the seconds it took.
// Set SHOTS=<folder> to get screenshots of every screen at 570, 1360 and 2280 px.
// Playwright is not a dependency of this repository: install it globally (npm i -g playwright) or locally.
import { spawn, execSync } from 'node:child_process';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wizardChecks } from './smoke-wizard.mjs';
import { previewChecks } from './smoke-preview.mjs';
import { exportChecks } from './smoke-export.mjs';
import { warningChecks } from './smoke-warnings.mjs';
import { typeChecks } from './smoke-types.mjs';
import { exploreChecks } from './smoke-explore.mjs';
import { policyChecks } from './smoke-policy.mjs';
import { authoringChecks } from './smoke-authoring.mjs';
import { coverageChecks } from './smoke-coverage.mjs';
import { tilesChecks } from './smoke-tiles.mjs';
import { notesChecks } from './smoke-notes.mjs';
import { copilotChecks } from './smoke-copilot.mjs';
import { helpChecks, helpWithoutModelChecks } from './smoke-help.mjs';
import { importsChecks } from './smoke-imports.mjs';
import { neutralChecks } from './smoke-neutral.mjs';

const here = dirname(fileURLToPath(import.meta.url));
/** The lines that are only in one of two texts. */
function lineChanges(before, after) {
  const only = (x, y) => { const have = new Map(); for (const l of y) have.set(l, (have.get(l) ?? 0) + 1); return x.filter(l => { const n = have.get(l) ?? 0; if (n) have.set(l, n - 1); return !n; }); };
  const a = before.split('\n'), b = after.split('\n');
  return { gone: only(a, b), added: only(b, a) };
}
// PORT=<number> runs the test on another port, for two runs at the same time
const PORT = Number(process.env.PORT) || 5199, URL = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS;
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(join(globalRoot, 'x.js'))('playwright'));
}

const extension = resolve(here, '../../../plugin/extensions/dmn-workbench/extension.mjs');
const ws = await mkdtemp(join(tmpdir(), 'dmnwb-'));
await cp(resolve(here, '../samples'), join(ws, 'models'), { recursive: true });
// the large stress model would be opened first (it comes first by name); this test starts on the loan model
for (const name of ['fleet-insurance.dmn', 'fleet-insurance.tests.yaml']) await rm(join(ws, 'models', name), { force: true });
// the sample with the boxed if, filter and loops comes in for its own part only, so that the lists of the other parts stay as they were
for (const name of ['basket-check.dmn', 'basket-check.tests.yaml']) await rm(join(ws, 'models', name), { force: true });
// a model with an intake decision and no sidecar, for "Create guided sidecar"
await copyFile(resolve(here, '../samples/example-report-delivery.dmn'), join(ws, 'models', 'intake-only.dmn'));
// a model without tests and without a sidecar, that the other parts of this test do not change
await copyFile(resolve(here, '../samples/order-price.dmn'), join(ws, 'models', 'plain.dmn'));
const ONLY = process.env.ONLY;
/** The parts to run: PARTS (a list), else ONLY (one part), else all. */
const PARTS = new Set((process.env.PARTS ?? ONLY ?? '').split(',').map(p => p.trim()).filter(Boolean));
const KNOWN_PARTS = ['core', 'wizard', 'copilot', 'imports', 'help', 'neutral', 'export', 'coverage', 'tiles', 'notes', 'types', 'warnings', 'preview'];
for (const p of PARTS) if (!KNOWN_PARTS.includes(p)) { console.log(`"${p}" is not a part. The parts are: ${KNOWN_PARTS.join(', ')}.`); process.exit(2); }
const want = part => !PARTS.size || PARTS.has(part);
/** Runs a part and prints how long it took. */
const timed = async (part, fn) => { const at = Date.now(); try { return await fn(); } finally { console.log(`---- ${part}: ${Math.round((Date.now() - at) / 1000)} s`); } };
const startServer = async (port, extra = [], root = ws) => {
  const child = spawn(process.execPath, [extension, '--dev', '--port', String(port), '--root', root, ...extra], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(done => child.stdout.once('data', done));
  return child;
};
const server = await startServer(PORT, process.env.SMOKE_WATCH ? ['--watch', process.env.SMOKE_WATCH] : []);
let pollServer;

let failed = 0;
const consoleErrors = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : '  ' + detail}`); if (!ok) failed++; };
const post = async (path, body = {}) => (await fetch(URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const action = (name, body = {}) => post('dev/action/' + name, body);
const sleep = ms => new Promise(done => setTimeout(done, ms));

const browser = await chromium.launch({ channel: 'msedge', headless: true }).catch(() => chromium.launch({ headless: true }));

// The checks read numbers and dates in the neutral format ("31 277.50", "1 Mar 2026") on every machine.
// A page of a context made with `systemFormats: true` follows the language of that context.
// The checks were written for one view at a time, so a page starts with that layout. A context made with
// `tilesDefault: true` starts as a new user does: with the tiles (smoke-tiles.mjs).
{
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async ({ systemFormats = false, tilesDefault = false, ...options } = {}) => {
    const context = await newContext(options);
    if (!systemFormats) await context.addInitScript(() => { window.DMN_WORKBENCH_LOCALE = 'neutral'; });
    if (!tilesDefault) await context.addInitScript(() => { try { if (localStorage.getItem('dmn-workbench.tiles') === null) localStorage.setItem('dmn-workbench.tiles', '0'); } catch { /* a frame without a store */ } });
    return context;
  };
}
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 1348 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL.replace(/\/$/, '') }).catch(() => {});
  const page = await context.newPage();
  const errors = consoleErrors;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const state = () => page.evaluate(() => {
    const s = window.__workbench.getState();
    return { engine: s.engine, file: s.filePath, dirty: s.rev !== s.savedRev, rev: s.rev, passed: s.results.filter(r => r.pass === true).length, failed: s.results.filter(r => r.pass === false).length, elements: s.model?.drgElements.length, selected: s.selectedIds, cases: s.tests.cases.length };
  });
  const shapes = () => page.evaluate(() => Object.fromEntries(window.__workbench.getState().model.diagrams[0].shapes.map(s => [s.dmnElementRef, s.bounds])));
  const text = sel => page.locator(sel).first().textContent();
  const count = sel => page.locator(sel).count();
  const shot = async name => {
    if (!SHOTS) return;
    await mkdir(SHOTS, { recursive: true });
    for (const width of [570, 1360, 2280]) {
      await page.setViewportSize({ width, height: 1348 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) });
    }
    await page.setViewportSize({ width: 1360, height: 1348 });
    await page.waitForTimeout(200);
  };

  await page.goto(URL);
  await page.waitForSelector('.cases tbody tr');
  let s = await state();
  core: {
  if (!want('core')) break core;
  const coreAt = Date.now();
  // ---------------------------------------------------------------- load, results, keyboard, undo
  // the theme: as the system at first, and the button in the top bar goes round system, light, dark
  const themeOf = () => page.evaluate(() => ({ shown: document.documentElement.dataset.theme, choice: document.querySelector('[data-theme-choice]')?.dataset.themeChoice, canvas: getComputedStyle(document.body).backgroundColor }));
  const light = await themeOf();
  check('the page starts in the theme of the system, which is light in the test', light.shown === 'light' && light.choice === 'system' && light.canvas === 'rgb(255, 255, 255)', JSON.stringify(light));
  await page.click('[data-theme-choice]');
  await page.click('[data-theme-choice]');
  const dark = await themeOf();
  check('the theme button changes to the dark theme', dark.shown === 'dark' && dark.choice === 'dark' && dark.canvas === 'rgb(15, 22, 27)', JSON.stringify(dark));
  check('the page keeps the choice of the theme', (await page.evaluate(() => localStorage.getItem('dmnwb.theme'))) === 'dark');
  await page.click('[data-theme-choice]');
  const back = await themeOf();
  check('the next click follows the system again', back.shown === 'light' && back.choice === 'system' && (await page.evaluate(() => localStorage.getItem('dmnwb.theme'))) === null, JSON.stringify(back));
  check('the sample loads with the real engine', s.engine === 'real' && s.elements === 7, JSON.stringify(s));
  check('7 cases pass and 1 fails', s.passed === 7 && s.failed === 1, JSON.stringify(s));
  check('the map draws 7 nodes and 7 lines', (await count('.node')) === 7 && (await count('.edge')) === 7);
  // the icon of what is in each node: the logic, the data type, a document
  const icons = await page.$$eval('.node[data-node]', els => Object.fromEntries(els.map(e => [e.getAttribute('data-node'), e.querySelector('.node-icon')?.getAttribute('data-node-icon') ?? null])));
  check('each node has the icon of its logic, its data type or its document', icons.d_risk === 'table' && icons.d_pre_approval === 'feel' && Object.values(icons).filter(Boolean).length === 7 && (await count('.node-icon title')) === 7, JSON.stringify(icons));
  check('a screen reader hears the logic of a decision', /^Decision: Credit risk category, decision table, \d+ rules/.test(await page.getAttribute('[data-node="d_risk"]', 'aria-label')), await page.getAttribute('[data-node="d_risk"]', 'aria-label'));
  // the app does not select its own text: a drag, a double-click or Ctrl A selects no button, tab or label
  const selectable = await page.evaluate(() => ['.topbar .brand-name', '.map-toolbar .btn', '.cases thead th', '.node-label'].map(sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el).userSelect : 'missing'; }));
  check('the text of buttons, tabs and labels cannot be selected', selectable.every(v => v === 'none'), JSON.stringify(selectable));
  check('a field and the code editor keep the selection', await page.evaluate(() => { const i = document.createElement('input'); document.body.append(i); const v = getComputedStyle(i).userSelect; i.remove(); return v === 'text'; }) && (await page.evaluate(() => { const e = document.querySelector('.cm-editor'); return !e || getComputedStyle(e).userSelect === 'text'; })));
  // Go to: the filters show one kind, Tab goes to the next one, and the name of the model opens the models
  await page.keyboard.press('Control+k');
  await page.waitForSelector('.goto .goto-filter');
  const filters = await page.$$eval('.goto-filter', els => els.map(e => e.getAttribute('data-goto-filter')));
  check('Go to has a filter for each kind that is there', ['all', 'decision', 'input', 'knowledge', 'type', 'case', 'file', 'command', 'help'].every(f => filters.includes(f)) && (await page.getAttribute('.goto-filter[data-goto-filter="all"]', 'aria-pressed')) === 'true', JSON.stringify(filters));
  await page.keyboard.press('Tab');
  const decisions = await page.$$eval('.goto-list li[data-kind]', els => els.map(e => e.getAttribute('data-kind')));
  check('Tab shows the decisions only', (await page.getAttribute('.goto-filter[data-goto-filter="decision"]', 'aria-pressed')) === 'true' && decisions.length === 3 && decisions.every(k => k === 'decision'), JSON.stringify(decisions));
  await page.keyboard.type('risk');
  check('the filters count the items that match', (await text('.goto-filter[data-goto-filter="decision"] .goto-count')) === '1' && (await count('.goto-list li[data-kind]')) === 1);
  await page.keyboard.press('Shift+Tab');
  check('Shift Tab goes back to all kinds', (await page.getAttribute('.goto-filter[data-goto-filter="all"]', 'aria-pressed')) === 'true' && (await count('.goto-list li[data-kind]')) > 1);
  await page.keyboard.press('Escape');
  await page.click('.topbar button.file');
  await page.waitForSelector('.goto');
  check('the name of the model opens Go to with the models', (await page.getAttribute('.goto-filter[data-goto-filter="file"]', 'aria-pressed')) === 'true' && (await page.$$eval('.goto-list li[data-kind]', els => els.every(e => e.getAttribute('data-kind') === 'file' || e.textContent.includes('New model'))))
    && (await page.getAttribute('.goto-input', 'placeholder')) === 'Open a model, or make a new one');
  await page.keyboard.press('Escape');

  await page.click('[data-node="d_risk"] .shape');
  check('the why line names the matched rule', /Rule 2 matched/.test(await text('.why')));
  check('the matched rule is highlighted', (await count('.dt-row.hit')) === 1);
  check('the table check says "No gaps or overlaps"', /No gaps or overlaps/.test(await text('[data-check]')) && (await page.getAttribute('[data-check]', 'data-check')) === 'complete');
  await shot('01-split-table');

  await page.click('.cell[data-r="0"][data-c="0"]');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('>= 40'); await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  s = await state();
  check('a cell edit runs the tests again', s.dirty && s.failed > 1, JSON.stringify(s));
  check('the edit makes a gap, and the pill says so', (await page.getAttribute('[data-check]', 'data-check')) === 'problems' && /1 gap/.test(await text('[data-check]')), await text('[data-check]'));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  s = await state();
  check('undo restores the model and the clean state', !s.dirty && s.failed === 1, JSON.stringify(s));

  // ---------------------------------------------------------------- the DMN notation: title cell, hit indicator, allowed values, merged cells
  const table = (id = 'd_risk') => page.evaluate(i => { const t = window.__workbench.getState().model.drgElements.find(e => e.id === i).expression; return { hit: t.hitPolicy, agg: t.aggregation ?? null, inputValues: t.inputs.map(x => x.inputValues?.text ?? null), outputValues: t.outputs.map(x => x.outputValues?.text ?? null), defaults: t.outputs.map(x => x.defaultOutputEntry?.text ?? null), col0: t.rules.map(r => r.inputEntries[0].text) }; }, id);
  const revOf = async () => (await state()).rev;
  check('the table name is in a title cell above the table', (await text('.dt-name')).trim() === 'Credit risk category');
  check('the corner cell shows U for Unique, with the full name as a tooltip', (await text('.dt-corner .hit')) === 'U' && /Hit policy: Unique\. Only one rule can match/.test(await page.getAttribute('.dt-corner', 'title')));
  check('there is one control for the hit policy', (await count('select[aria-label="Hit policy"]')) === 0 && (await count('.dt-corner')) === 1);
  check('inputs and outputs have a label and their own tint', /^Inputs?$/.test((await text('.group.p-input')).trim()) && /^Outputs?$/.test((await text('.group.p-output')).trim())
    && await page.evaluate(() => { const bg = s => getComputedStyle(document.querySelector(s)).backgroundColor; return bg('.cell.head.p-input') !== bg('.cell.head.p-output') && getComputedStyle(document.querySelector('.cell.head.p-output.first')).borderLeftStyle === 'double'; }));
  // the keyboard reaches the corner, and the menu changes the model in one undo step
  await page.click('.cell[data-r="0"][data-c="0"]');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  check('arrow up from the first column head goes to the corner cell', (await page.getAttribute('.dt-corner', 'aria-selected')) === 'true');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft');
  check('arrow left goes to the corner cell too', (await page.getAttribute('.dt-corner', 'aria-selected')) === 'true');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.hit-item:focus');
  const letters = await page.locator('.hit-menu .hit-letter').allTextContents();
  check('the menu has every hit policy and the ways to collect', letters.join(' ') === 'U A P F R O C C+ C< C> C#' && (await page.getAttribute('.hit-item[data-hit="U"]', 'aria-checked')) === 'true' && /first rule that matches/.test(await text('.hit-item[data-hit="F"]')), letters.join(' '));
  await shot('01b-hit-menu');
  const rev0 = await revOf();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('the keyboard picks First in the menu, and the corner shows F', (await table()).hit === 'FIRST' && (await text('.dt-corner .hit')) === 'F' && (await count('.hit-menu')) === 0, JSON.stringify(await table()));
  const shown = {};
  for (const letter of ['U', 'A', 'P', 'R', 'O', 'C', 'C+', 'C<', 'C>', 'C#']) {
    await page.click('.dt-corner'); await page.click(`.hit-item[data-hit="${letter}"]`); await page.waitForTimeout(120);
    const t = await table();
    shown[letter] = `${await text('.dt-corner .hit')} ${t.hit}${t.agg ? ' ' + t.agg : ''}`;
  }
  check('the corner cell shows the right letter for each policy', JSON.stringify(shown) === JSON.stringify({ U: 'U UNIQUE', A: 'A ANY', P: 'P PRIORITY', R: 'R RULE ORDER', O: 'O OUTPUT ORDER', C: 'C COLLECT', 'C+': 'C+ COLLECT SUM', 'C<': 'C< COLLECT MIN', 'C>': 'C> COLLECT MAX', 'C#': 'C# COLLECT COUNT' }), JSON.stringify(shown));
  await page.click('.dt-corner'); await page.click('.hit-item[data-hit="U"]'); await page.waitForTimeout(150);
  check('going from collect to unique removes the aggregation', (await table()).hit === 'UNIQUE' && (await table()).agg === null);
  const rev1 = await revOf();
  await page.click('.dt-corner'); await page.click('.hit-item[data-hit="C+"]'); await page.waitForTimeout(150);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  check('a change of the hit policy is one undo step', (await table()).hit === 'UNIQUE' && (await table()).agg === null && (await revOf()) === rev1, JSON.stringify(await table()));
  await page.click('.dt-corner'); await page.waitForSelector('.hit-item:focus'); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('Esc closes the menu without a change', (await count('.hit-menu')) === 0 && (await revOf()) === rev1);
  for (let i = 0; i < 12; i++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  check('undo takes the hit policy changes back', (await table()).hit === 'UNIQUE' && !(await state()).dirty && rev0 !== undefined, JSON.stringify(await state()));

  // merged cells: rules 2 and 3 have the same credit score test
  check('equal input cells in rules that follow each other are shown as one cell', (await count('.cell[data-merge="2-3"]')) === 2 && (await text('.cell[data-r="1"][data-c="0"]')) === '[620..720)' && (await text('.cell[data-r="2"][data-c="0"]')) === '' && /Rules 2 and 3 have the same value[\s\S]*changes all of these rules[\s\S]*split the cell/.test(await page.getAttribute('.cell[data-r="2"][data-c="0"]', 'title')));
  await page.click('.cell[data-r="0"][data-c="0"]');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  check('arrow down leaves a merged cell in one step', (await page.getAttribute('.cell[data-r="3"][data-c="0"]', 'aria-selected')) === 'true');
  await page.keyboard.press('ArrowUp');
  check('the merged cell says which rules change together', (await page.getAttribute('.cell[data-r="1"][data-c="0"]', 'aria-selected')) === 'true' && /Rules 2 and 3 change together/.test(await text('.cell[data-r="2"][data-c="0"]')));
  await shot('01c-merged-cell');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cell[data-r="1"][data-c="0"].editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('< 700'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('an edit of a merged cell changes all its rules, as the tooltip says', (await table()).col0.join(' | ') === '>= 720 | < 700 | < 700 | < 620', (await table()).col0.join(' | '));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  // a range can close with another bracket than it opened with: the bracket that the editor added must not stay
  const cellsBefore = (await table()).col0.join(' | ');
  await page.click('.cell[data-r="0"][data-c="0"]'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  const typedAs = async typed => { await page.keyboard.press('Control+a'); await page.keyboard.type(typed); return page.textContent('.cell.editing .cm-content .cm-line'); };
  const typedRanges = [];
  for (const typed of ['[600..700)', '(600..700]', ']600..700[', '[600..700]', 'count([1, 2])']) typedRanges.push(await typedAs(typed));
  check('a range with two different brackets is in the editor as it was typed', typedRanges.join(' | ') === '[600..700) | (600..700] | ]600..700[ | [600..700] | count([1, 2])', typedRanges.join(' | '));
  await typedAs(cellsBefore.split(' | ')[0]); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('the cell has its first text again', (await table()).col0.join(' | ') === cellsBefore, (await table()).col0.join(' | '));
  check('and it is one undo step', (await table()).col0.join(' | ') === '>= 720 | [620..720) | [620..720) | < 620' && !(await state()).dirty);
  await page.click('.cell[data-r="2"][data-c="0"]');
  await page.click('[data-split]');
  check('"Split cell" gives each rule its own cell again', (await count('.cell[data-merge]')) === 0 && (await text('.cell[data-r="2"][data-c="0"]')) === '[620..720)');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cell[data-r="2"][data-c="0"].editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('>= 650'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('after a split, an edit changes one rule only', (await table()).col0.join(' | ') === '>= 720 | [620..720) | >= 650 | < 620', (await table()).col0.join(' | '));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  await page.keyboard.press('Alt+m');
  check('Alt M merges the cells again', (await count('.cell[data-merge="2-3"]')) === 2);
  await page.uncheck('.dt-merge input');
  check('"Merge equal cells" can be turned off', (await count('.cell[data-merge]')) === 0 && (await text('.cell[data-r="2"][data-c="0"]')) === '[620..720)');
  await page.check('.dt-merge input');

  // allowed values and the default output
  check('the rows for allowed values are hidden when no column has any', (await count('.cell.vals')) === 0 && (await count('[data-vals="add"]')) === 1);
  await page.click('.cell[data-r="0"][data-c="0"]');
  await page.click('[data-vals="add"]');
  await page.waitForSelector('.cell.vals.editing .cm-content');
  await page.keyboard.type('[300..850]'); await page.keyboard.press('Tab'); await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.vals.p-output.editing .cm-content');
  await page.keyboard.type('"Low", "Medium", "High"'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  check('the allowed values row edits inputValues and outputValues', (await table()).inputValues[0] === '[300..850]' && (await table()).outputValues[0] === '"Low", "Medium", "High"', JSON.stringify(await table()));
  check('after the allowed values of an output comes its default', (await page.getAttribute('.cell.def.p-output', 'aria-selected')) === 'true' && /Default\s*none/.test(await text('.cell.def.p-output')));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.def.editing .cm-content');
  await page.keyboard.type('"High"'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  check('the default output is editable and shown underlined', (await table()).defaults[0] === '"High"' && (await text('.cell.def u')) === '"High"' && (await text('.cell.vals.p-output u')) === '"High"' && (await page.evaluate(() => getComputedStyle(document.querySelector('.cell.vals.p-input')).fontStyle)) === 'italic', JSON.stringify(await table()));
  await shot('01d-allowed-values');
  await page.click('.cell.def.p-output'); await page.keyboard.press('Delete'); await page.waitForTimeout(200);
  check('Delete removes the default output', (await table()).defaults[0] === null);
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  check('undo takes the allowed values back', (await table()).inputValues[0] === null && (await table()).outputValues[0] === null && !(await state()).dirty, JSON.stringify(await table()));
  await page.click('[data-vals="hide"]');
  check('the empty rows can be hidden again', (await count('.cell.vals')) === 0);

  // ---------------------------------------------------------------- function (BKM) results
  const fnCell = page.locator('.cases tbody tr').first().locator('td.fn .val');
  check('the rail has a column for the function with the value of its call', (await count('.cases thead th.fn')) === 1 && /^1100.27/.test(await fnCell.textContent()), await fnCell.textContent().catch(() => 'no cell'));
  check('the function node on the map has a value chip', /1100.27/.test(await text('[data-node="bkm_instalment"] .chip')));
  await page.click('[data-node="bkm_instalment"] .shape');
  await page.waitForSelector('.call-list li');
  check('Focus lists the call of the function with arguments and result', /Affordability/.test(await text('.call-list li')) && /180.000/.test(await text('.call-list li')) && /1100.27/.test(await text('.call-result')));
  check('"Try it" starts with the values of the case', /^1100.27/.test(await text('[data-try-result]')), await text('[data-try-result]'));
  await page.fill('#try-0', '1200'); await page.fill('#try-1', '0'.padEnd(1)); await page.fill('#try-1', '0.12'); await page.fill('#try-2', '12');
  await page.waitForTimeout(200);
  check('"Try it" evaluates the function with typed arguments', /^106\.6/.test(await text('[data-try-result]')), await text('[data-try-result]'));
  await shot('02-function');

  // ---------------------------------------------------------------- agent: proposals and actions
  await page.click('[data-node="d_risk"] .shape');
  const proposal = await action('propose_change', { title: 'Extra rule', operations: [{ op: 'add_rule', decision: 'Credit risk category', when: ['< 300', '-'], then: ['"High"'], note: 'smoke' }] });
  check('a proposal is shown and not applied', !!proposal.result?.proposalId && (await count('.proposal')) === 1 && !(await state()).dirty, JSON.stringify(proposal));
  check('the proposal answer has the table check: the new rule overlaps', proposal.result?.tableChecks?.[0]?.overlaps?.length === 1, JSON.stringify(proposal.result?.tableChecks));
  // a proposal that waits is there again after the page loads again (the files are the same)
  await page.waitForFunction(() => !!localStorage.getItem('dmnwb.waitingProposal'));
  await page.reload(); await page.waitForSelector('.proposal'); await page.waitForTimeout(500);
  check('a proposal that waits comes back after the page loads again, with the same id', (await action('get_proposal_status')).result?.waiting?.id === proposal.result?.proposalId && /Extra rule/.test(await text('.proposal')) && !(await state()).dirty, await text('.proposal'));
  await page.click('[data-node="d_risk"] .shape');
  check('a path outside the workspace is refused', /outside the workspace/.test((await action('open_file', { path: '../x.dmn' })).error ?? ''));
  const removal = await action('propose_change', { title: 'Remove and change', operations: [{ op: 'remove_rule', decision: 'Credit risk category', rule: 3 }, { op: 'update_rule', decision: 'Credit risk category', rule: 1, then: ['"Medium"'] }] });
  await page.waitForSelector('.dt-row.prop-removed');
  check('a rule that the proposal removes stays visible, struck through', (await count('.dt-row.prop-removed')) === 1 && (await count('.dt-row.prop-changed')) === 1 && /Policy 4\.2/.test(await text('.dt-row.prop-removed')), JSON.stringify(removal));
  await page.click('.dt-corner');
  check('the proposal view has the same notation, and its hit policy cannot be changed', (await text('.read-only .dt-corner .hit')) === 'U' && (await count('.hit-menu')) === 0 && (await text('.read-only .dt-name')).trim() === 'Credit risk category' && (await count('.read-only .cell[data-merge]')) === 0);
  await shot('03-proposal-removed-rule');
  await page.click('.proposal button:has-text("Reject")');
  // a note on the diagram from the assistant: the text in full, next to its element, with a line to it
  {
    const noteText = 'The limit of 620 comes from the credit policy of 2024, section 3.2. A score of exactly 620 is referred.';
    const notesBefore = await count('.node.kind-textAnnotation');
    const noted = await action('propose_change', { title: 'Say where the limit comes from', operations: [{ op: 'add_annotation', text: noteText, attachTo: ['Credit risk category'] }] });
    await page.waitForFunction(n => document.querySelectorAll('.node.kind-textAnnotation').length === n + 1, notesBefore);
    const seen = await page.evaluate(text => {
      const node = [...document.querySelectorAll('.node.kind-textAnnotation')].find(n => n.textContent.includes(text));
      // a note from the assistant is Markdown: its text is in the formatted block
      const span = node?.querySelector('.node-label .md'), label = node?.querySelector('.node-label');
      const box = node?.getBoundingClientRect(), el = document.querySelector('[data-node="d_risk"]').getBoundingClientRect();
      return node ? { cut: span.scrollHeight > span.clientHeight + 1 || label.scrollHeight > label.clientHeight + 1, rightOf: box.left >= el.right - 1, near: Math.abs((box.top + box.bottom) / 2 - (el.top + el.bottom) / 2) < 120 } : null;
    }, noteText);
    check('a note from the assistant shows on the Map with all of its text, next to its element', /New note .* on Credit risk category/.test(noted.result?.changes?.[0] ?? '') && !!seen && !seen.cut && seen.rightOf && seen.near, JSON.stringify({ noted: noted.result?.changes ?? noted, seen }));
    await shot('03b-proposal-note');
    await page.click('.proposal button:has-text("Reject")');
    await page.waitForFunction(n => document.querySelectorAll('.node.kind-textAnnotation').length === n, notesBefore);
  }
  await action('propose_change', { title: 'Extra rule', operations: [{ op: 'add_rule', decision: 'Credit risk category', when: ['< 300', '-'], then: ['"High"'], note: 'smoke' }] });
  await page.click('.proposal button:text-is("Accept")'); await page.waitForTimeout(300);
  check('accept changes the model', (await state()).dirty);
  check('after the accept a bar says that the change is not saved yet, and nothing waits in the store', /Accepted, not saved yet/.test(await text('.banner.note')) && (await page.evaluate(() => localStorage.getItem('dmnwb.waitingProposal'))) === null);
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
  check('the bar goes away with the save', (await count('.banner.note')) === 0);
  const saved = await readFile(join(ws, 'models', 'loan-pre-approval.dmn'), 'utf8');
  check('save writes DMN 1.6 with the new rule and the diagram', saved.includes('20240513/MODEL') && saved.includes('&lt; 300') && saved.includes('DMNShape'));
  // a save changes the file only where the model changed: here, the lines of the new rule
  const sampleLoan = (await readFile(resolve(here, '../samples/loan-pre-approval.dmn'), 'utf8')).replace(/\r\n/g, '\n');
  const loanDiff = lineChanges(sampleLoan, saved.replace(/\r\n/g, '\n'));
  check('a save changes only the lines of the new rule, and the rest of the file stays as it was', loanDiff.gone.length === 0 && loanDiff.added.length > 0 && loanDiff.added.length <= 16 && loanDiff.added.some(line => line.includes('&lt; 300')), JSON.stringify(loanDiff));
  // the page sends its state to the extension a moment after the save: ask until the saved state is there
  let summary;
  for (let i = 0; i < 20; i++) { summary = (await action('get_model_summary')).result; if (summary?.unsavedChanges === false) break; await page.waitForTimeout(250); }
  check('the summary action sees the saved model', summary?.unsavedChanges === false);

  const element = (await action('get_element', { element: 'Credit risk category' })).result;
  check('get_element gives the table as text and as data', /Decision table, hit policy UNIQUE/.test(element?.asText ?? '') && element?.rules?.length === 5, JSON.stringify(element)?.slice(0, 200));
  const analysis = (await action('analyze_table', { element: 'Credit risk category' })).result;
  check('analyze_table reports the overlap with rule numbers from 1', analysis?.status === 'problems' && analysis.overlaps[0]?.rules.join() === '4,5', JSON.stringify(analysis));
  const validation = (await action('validate_model')).result;
  check('validate_model lists problems, tables and loose ends', Array.isArray(validation?.problems) && validation.tables.length === 1 && Array.isArray(validation.inputsThatNoDecisionReads), JSON.stringify(validation)?.slice(0, 200));
  const evaluation = (await action('evaluate_case', { testCase: 'Score at limit 620' })).result;
  const risk = evaluation?.decisions.find(d => d.decision === 'Credit risk category');
  check('evaluate_case explains the matched rule and the function call', risk?.matchedRules?.join() === '2' && /Rule 2 matched/.test(risk.why) && evaluation.functionCalls[0]?.function === 'Monthly instalment' && evaluation.result === 'fail', JSON.stringify(evaluation)?.slice(0, 300));
  const adhoc = (await action('evaluate_case', { inputs: { Applicant: { age: 30, 'monthly income': 9000, 'credit score': 800, employment: 'Employed' }, 'Loan request': { amount: 1000, rate: 0.05, months: 12 } } })).result;
  check('evaluate_case works with new input values', adhoc?.decisions.find(d => d.decision === 'Pre-approval')?.value === 'Approved', JSON.stringify(adhoc)?.slice(0, 200));
  const newCases = (await action('propose_test_cases', { cases: [{ name: 'Very low score', inputs: { Applicant: { age: 30, 'monthly income': 5000, 'credit score': 250, employment: 'Employed' }, 'Loan request': { amount: 1000, rate: 0.05, months: 12 } }, expect: { 'Credit risk category': 'High' } }] })).result;
  check('propose_test_cases says what the model gives for the new case', newCases?.cases?.[0]?.modelGives?.['Credit risk category'] === null || newCases?.cases?.[0]?.wouldPass === false, JSON.stringify(newCases)?.slice(0, 300));
  await page.click('.proposal button:has-text("Reject")');
  const listed = await (await fetch(URL + 'dev/actions')).json();
  check('the agent sees actions in the four groups', ['Build', 'Check', 'Test', 'Explain'].every(g => listed.actions.some(a => a.group === g)) && listed.actions.length >= 14, String(listed.actions.length));

  // ---------------------------------------------------------------- Ask Copilot (not connected in the dev server)
  await page.click('.ask-btn');
  await page.waitForSelector('.ask-dialog');
  check('Ask Copilot opens with requests for the selection', (await count('.ask-preset')) >= 5 && (await count('[data-preset="explain"]')) === 1 && (await count('[data-preset="gaps"]')) === 1 && (await count('[data-preset="build"]')) === 1);
  check('the dialog says that it is not connected', /Not connected to Copilot/.test(await text('.ask-dialog .banner')));
  await shot('04-ask-dialog');
  await page.click('[data-preset="explain"]');
  await page.click('.ask-dialog button:has-text("Make the request")');
  await page.waitForSelector('.answer');
  check('the answer panel says clearly that the request was not sent', (await page.getAttribute('.answer', 'data-status')) === 'offline' && /was not sent/.test(await text('.answer-body')));
  const asks = (await (await fetch(URL + 'dev/asks')).json()).asks;
  const prompt = asks[asks.length - 1]?.prompt ?? '';
  check('the request has the element, the table as text, the case and how to answer', /Explain "Credit risk category"/.test(prompt) && /Decision table, hit policy UNIQUE/.test(prompt) && /Selected test case/.test(prompt) && /propose_change/.test(prompt) && /Gap and overlap check/.test(prompt), prompt.slice(0, 300));
  await post('dev/answer', { id: asks[asks.length - 1].id, text: 'The table gives **High** for low scores.\n\n- Rule 1: score 720 or more\n- Rule 2: `[620..720)`' });
  await page.waitForSelector('.answer[data-status="answered"]');
  check('an answer from the agent shows in the panel', /gives High for low scores/.test((await text('.answer-text')).replace(/\s+/g, ' ')) && (await count('.answer-text li')) === 2);
  await shot('05-answer');
  await page.click('.answer button[aria-label="Close the Copilot panel"]');
  await page.click('.cases tbody tr.failed .c-actions .cp-btn');
  await page.waitForSelector('.cp-menu');
  check('a failed case has its own Copilot actions', (await count('.cp-menu [data-action="why-fail"]')) === 1 && (await count('.cp-menu [data-action="fix-model"]')) === 1 && (await count('.cp-menu [data-action="fix-expectation"]')) === 1);
  await page.click('.cp-menu .cp-other');
  await page.waitForSelector('.ask-dialog');
  check('"Ask something else" opens Ask Copilot for that case', (await page.getAttribute('[data-preset="why-fail"]', 'aria-checked')) === 'true' && /Score at limit 620/.test(await page.inputValue('#ask-text')));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+i');
  await page.waitForSelector('.ask-dialog').catch(() => {});
  check('Ctrl I opens Ask Copilot', (await count('.ask-dialog')) === 1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await page.waitForSelector('.dialog.help');
  await shot('06-shortcuts');
  check('? opens the sheet with the shortcuts', (await count('.dialog.help .keys dt')) > 25);
  await page.keyboard.press('Escape');

  // ---------------------------------------------------------------- unsaved changes: ask before another model opens
  await page.click('.cell[data-r="0"][data-c="2"]'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('"Medium"'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+k'); await page.keyboard.type('order-price'); await page.keyboard.press('Enter');
  await page.waitForSelector('.dialog.confirm');
  check('opening another model with unsaved changes asks first', /not saved/.test(await text('.dialog.confirm')) && (await state()).file.includes('loan'));
  await shot('07-confirm');
  await page.click('.dialog.confirm button:has-text("Stay here")');
  check('"Stay here" keeps the model and the changes', (await state()).dirty && (await state()).file.includes('loan'));
  await page.keyboard.press('Control+k'); await page.keyboard.type('order-price'); await page.keyboard.press('Enter');
  await page.click('.dialog.confirm button:has-text("Go on without saving")');
  await page.waitForFunction(() => window.__workbench.getState().filePath?.includes('order-price') && window.__workbench.getState().results.length === 3);
  s = await state();
  check('the other model opens', s.elements === 6 && s.passed === 2 && !s.dirty, JSON.stringify(s));

  // ---------------------------------------------------------------- gaps and overlaps
  await page.click('[data-node="d_rate"] .shape');
  await page.waitForSelector('[data-check="problems"]');
  check('the pill counts the gaps and overlaps', /1 gap, 1 overlap/.test(await text('[data-check]')), await text('[data-check]'));
    check('the order price sample shows allowed values in italics and a merged cell', /"New", "Regular", "Gold"/.test(await text('.cell.vals.p-input')) && (await count('.cell[data-merge="2-3"]')) === 2 && (await text('.cell[data-r="1"][data-c="0"]')) === '"Regular"', await text('.cell.vals.p-input').catch(() => 'no row'));
  await page.click('[data-check]');
  await page.waitForSelector('.check-panel');
  check('the list says each gap and overlap in plain English', /No rule matches when/.test(await text('[data-gap="0"]')) && /Rules 1 and 5 both match/.test(await text('[data-overlap="0"]')), await text('.check-panel'));
  await page.click('[data-overlap="0"] button');
  check('the rules of the selected overlap are marked', (await count('.dt-row.flag')) === 2);
  await shot('08-gaps-overlaps');
  await page.click('[data-gap="0"] button');
  await page.waitForTimeout(300);
  const gapRule = await page.evaluate(() => { const t = window.__workbench.getState().model.drgElements.find(e => e.id === 'd_rate').expression; return t.rules[t.rules.length - 1].inputEntries.map(c => c.text); });
  check('"add a rule for this gap" fills the rule from the gap', gapRule.join(' | ') === '"Regular" | [500..1000)', gapRule.join(' | '));
  check('the gap is closed after that', /^1 overlap/.test((await text('[data-check]')).trim()), await text('[data-check]'));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);

  // ---------------------------------------------------------------- function called twice, decision service
  const twice = page.locator('.cases tbody tr').first().locator('td.fn');
  check('a function that is called twice shows the first value and the count', /1800/.test(await twice.textContent()) && /×2/.test(await twice.textContent()), await twice.textContent());
  const frame = (await shapes()).ds_pricing, inner = (await shapes()).d_rate, outer = (await shapes()).d_price;
  const inside = b => b.x >= frame.x && b.y >= frame.y && b.x + b.width <= frame.x + frame.width && b.y + b.height <= frame.y + frame.height;
  check('the decision service is a frame around its decisions, with a divider line', (await count('.node.kind-decisionService .shape.service')) === 1 && (await count('.service-divider')) === 1 && inside(inner) && inside(outer), JSON.stringify({ frame, inner, outer }));

  // ---------------------------------------------------------------- boxed context
  await page.click('[data-node="d_price"] .shape');
  await page.waitForSelector('.boxed .bx-row');
  check('a boxed context shows its entries and a nested context', (await count('.boxed > .bx > .bx-row')) === 4 && (await count('.bx-nest .bx-row')) === 2);
  const live = await page.locator('.boxed > .bx > .bx-row .bx-live').allTextContents();
  check('each entry shows its value for the selected case', live[0] === '1800' && live[1] === '450', live.join(','));
  await shot('09-boxed-context');
  await page.click('.bx-row[data-path="entry1"] .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('Net * 0.2'); await page.waitForTimeout(700);
  s = await state();
  check('an edit inside the context runs the tests again', s.dirty && s.failed === 2, JSON.stringify(s));
  await page.click('.bx-row[data-path="entry2"] .bx-toggle');
  check('a nested part can be closed to one line', (await count('.bx-row.shut')) === 1 && /Context, 2 entries/.test(await text('.bx-row.shut .bx-toggle')));
  await page.click('.boxed > .bx > .bx-add button:has-text("Entry")'); await page.waitForTimeout(200);
  check('an entry can be added before the result', (await count('.boxed > .bx > .bx-row')) === 5 && /Result/.test(await text('.boxed > .bx > .bx-row:nth-child(5) .bx-name')));
  await page.selectOption('.bx-row[data-path="entry3"] .bx-kind', 'decisionTable'); await page.waitForTimeout(200);
  check('a table inside a context has the same notation', (await text('.bx-row[data-path="entry3"] .dt-corner .hit')) === 'U' && (await count('.bx-row[data-path="entry3"] .group.p-output')) === 1);
  await page.click('.bx-row[data-path="entry3"] .dt-corner'); await page.click('.hit-item[data-hit="F"]'); await page.waitForTimeout(200);
  check('the hit policy of a nested table changes in its corner cell', (await text('.bx-row[data-path="entry3"] .dt-corner .hit')) === 'F');
  await shot('09b-nested-table');
  await page.selectOption('.bx-row[data-path="entry3"] .bx-kind', 'list'); await page.waitForTimeout(200);
  check('the kind of a part can change (FEEL to list)', (await count('.bx-row[data-path="entry3"] .bx-list')) === 1);
  await page.click('.bx-row[data-path="entry3"] > .bx-side button[aria-label^="Move"][aria-label$="up"]'); await page.waitForTimeout(200);
  check('entries can be moved', (await count('.bx-row[data-path="entry2"] .bx-list')) === 1);
  await page.click('.bx-row[data-path="entry2"] > .bx-side button[aria-label^="Delete"]'); await page.waitForTimeout(200);
  check('entries can be deleted', (await count('.boxed > .bx > .bx-row')) === 4);
  await page.selectOption('select[aria-label="Kind of logic"]', 'relation'); await page.waitForTimeout(200);
  check('the logic of a decision can become a relation', (await count('.bx-rel-cell')) === 2);
  await shot('10-relation');
  for (let i = 0; i < 8; i++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  s = await state();
  check('undo takes all of it back', !s.dirty && s.failed === 0, JSON.stringify(s));

  // ---------------------------------------------------------------- boxed if, filter, for, some and every
  {
    await copyFile(resolve(here, '../samples/basket-check.dmn'), join(ws, 'models', 'zz-basket.dmn'));
    await writeFile(join(ws, 'models', 'zz-basket.tests.yaml'), (await readFile(resolve(here, '../samples/basket-check.tests.yaml'), 'utf8')).replace('model: basket-check.dmn', 'model: zz-basket.dmn'));
    await action('open_file', { path: 'models/zz-basket.dmn' });
    await page.waitForFunction(() => window.__workbench.getState().filePath?.includes('zz-basket') && window.__workbench.getState().results.length === 3);
    s = await state();
    check('the sample with the boxed if, filter and loops opens, and its test cases pass', s.elements === 6 && s.passed === 3 && s.failed === 0, JSON.stringify(s));
    const logicOf = id => page.evaluate(i => { const e = window.__workbench.getState().model.drgElements.find(x => x.id === i).expression; return { kind: e.kind, variable: e.variable, body: e.body?.expression?.text, in: e.in?.expression?.text }; }, id);
    await page.click('[data-node="d_shipping"] .shape');
    await page.waitForSelector('.boxed .bx-conditional');
    const names = await page.locator('.boxed > .bx-conditional > .bx-row > .bx-name').allTextContents();
    check('a boxed if has the boxes If, Then and Else, and the box Else holds another if', names.join() === 'If,Then,Else' && (await count('.bx-row[data-path="else"] .bx-nest .bx-conditional > .bx-row')) === 3, names.join());
    const seen = await page.locator('.boxed > .bx-conditional > .bx-row > .bx-side .bx-live').allTextContents();
    check('the test of the if and the branch that ran show their values for the selected case', seen.join() === 'Yes,0', seen.join());
    check('no notice says that the logic cannot be changed', (await count('.focus .notice')) === 0);
    await shot('10b-boxed-if');
    await page.click('[data-node="d_totals"] .shape');
    await page.waitForSelector('.boxed .bx-for');
    const item = page.locator('.boxed .bx-item input');
    check('a boxed for shows the name of one item, and the boxes In and Return', (await item.inputValue()) === 'line' && (await page.locator('.boxed > .bx-for > .bx-row > .bx-name').allTextContents()).join() === 'In,Return');
    await item.fill('row'); await item.press('Enter'); await page.waitForTimeout(300);
    let loop = await logicOf('d_totals');
    s = await state();
    check('a new name for the item changes the name in the box Return too, and the results stay', loop.variable === 'row' && loop.body === 'row.price * row.quantity' && s.passed === 3, JSON.stringify(loop));
    await page.selectOption('select[aria-label="Kind of logic"]', 'some'); await page.waitForTimeout(300);
    loop = await logicOf('d_totals');
    check('from a for to a some: the name of the item, the list and the other box stay', loop.kind === 'some' && loop.variable === 'row' && loop.in === 'Basket' && loop.body === 'row.price * row.quantity' && (await page.locator('.boxed > .bx-some > .bx-row > .bx-name').allTextContents()).join() === 'In,Satisfies', JSON.stringify(loop));
    // the cursor is in the field of the name: a click on a word takes it out, so that undo is the undo of the model
    await page.locator('.boxed .bx-result').first().click();
    await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
    s = await state();
    check('undo takes the two changes back', !s.dirty && (await logicOf('d_totals')).variable === 'line', JSON.stringify(s));
    await page.click('[data-node="d_large"] .shape');
    await page.waitForSelector('.boxed .bx-filter');
    check('a boxed filter has the boxes In and Match, and says what "item" is', (await page.locator('.boxed > .bx-filter > .bx-row > .bx-name').allTextContents()).join() === 'In,Match' && /one item of the list/.test(await text('.boxed .bx-hint')));
    await shot('10c-boxed-filter');
    // an assistant makes one, as a proposal
    const made = await action('propose_change', { summary: 'An every', operations: [{ op: 'set_boxed', element: 'Has a free line', kind: 'every', variable: 'one', in: 'Basket', satisfies: 'one.price = 0' }] });
    check('set_boxed makes a proposal with no problem', !made.error && (made.problems ?? []).filter(p => p.severity === 'error').length === 0, JSON.stringify(made).slice(0, 300));
    await page.click('.proposal button:has-text("Reject")').catch(() => {}); await page.waitForTimeout(300);
    await action('open_file', { path: 'models/order-price.dmn' });
    await page.waitForFunction(() => window.__workbench.getState().filePath?.includes('order-price') && window.__workbench.getState().results.length === 3);
    for (const name of ['zz-basket.dmn', 'zz-basket.tests.yaml']) await rm(join(ws, 'models', name), { force: true });
    await page.click('[data-node="d_price"] .shape'); await page.waitForTimeout(300);
    s = await state();
  }

  // ---------------------------------------------------------------- tests YAML keeps comments on save
  await action('propose_test_cases', { cases: [{ name: 'New customer', inputs: { Order: { amount: 300, customer: 'New' } }, expect: { 'Discount rate': 0 } }, { name: 'Gold, small order', inputs: { Order: { amount: 200, customer: 'Gold' } }, expect: { 'Discount rate': 0.15 } }] });
  await page.click('.proposal button:text-is("Accept")'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
  const yaml = await readFile(join(ws, 'models', 'order-price.tests.yaml'), 'utf8');
  // only the tests changed: the model file stays as it was, and it gets no diagram that the user did not make
  check('a save does not change a model file that did not change', (await readFile(join(ws, 'models', 'order-price.dmn'), 'utf8')) === (await readFile(resolve(here, '../samples/order-price.dmn'), 'utf8')));
  check('the tests file keeps comments and formatting on save',
    yaml.includes('# Comments and the layout of this file stay') && yaml.includes('Order: { amount: 2000, customer: Regular }   # 2000 - 10% = 1800, plus 25% tax') && yaml.includes('# the table has no rule for a regular customer')
    && yaml.includes('Order: { amount: 200, customer: Gold }') && yaml.includes('name: New customer') && !yaml.includes('Price: 111.25'), yaml);

  // ---------------------------------------------------------------- map: many nodes, bends
  await page.click('.views button:has-text("Map")');
  await page.waitForSelector('.inspector');
  await page.click('[data-node="in_order"] .shape');
  await page.click('[data-node="bkm_net"] .shape', { modifiers: ['Shift'] });
  check('Shift click selects a second node', (await state()).selected.join() === 'in_order,bkm_net');
  let before = await shapes();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
  let after = await shapes();
  check('the arrow keys move all selected nodes', after.in_order.x === before.in_order.x + 20 && after.bkm_net.x === before.bkm_net.x + 20 && after.d_rate.x === before.d_rate.x);
  const boxOf = async id => page.locator(`[data-node="${id}"] .shape`).boundingBox();
  const a = await boxOf('in_order');
  before = after;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + a.width / 2 + 40, a.y + a.height / 2 + 30, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  after = await shapes();
  check('a drag moves all selected nodes together', after.in_order.x > before.in_order.x && after.in_order.x - before.in_order.x === after.bkm_net.x - before.bkm_net.x && after.in_order.y - before.in_order.y === after.bkm_net.y - before.bkm_net.y, JSON.stringify([before.in_order, after.in_order, before.bkm_net, after.bkm_net]));
  const stage = await page.locator('.map-svg').boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(stage.x + 4, stage.y + 4); await page.mouse.down(); await page.mouse.move(stage.x + stage.width - 4, stage.y + stage.height - 4, { steps: 6 }); await page.mouse.up();
  await page.keyboard.up('Shift'); await page.waitForTimeout(200);
  check('Shift and drag selects the nodes in a box', (await state()).selected.length === 6, JSON.stringify((await state()).selected));
  await shot('11-map-many-selected');
  before = await shapes();
  await page.click('[data-node="ds_pricing"] .node-label', { position: { x: 30, y: 10 } });
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
  after = await shapes();
  check('a decision service takes its decisions along when it moves', after.ds_pricing.y === before.ds_pricing.y + 10 && after.d_rate.y === before.d_rate.y + 10 && after.d_price.y === before.d_price.y + 10 && after.in_order.y === before.in_order.y);

  await page.locator('[data-edge="ir_1"]').focus(); await page.keyboard.press('Enter');
  await page.click('.node-actions button:has-text("Add bend")'); await page.waitForTimeout(200);
  check('a line gets a bend', (await count('.bend')) === 1);
  const bendOf = () => page.evaluate(() => window.__workbench.getState().model.diagrams[0].edges.find(e => e.dmnElementRef === 'ir_1').waypoints);
  const w1 = await bendOf();
  const handle = await page.locator('.bend').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down(); await page.mouse.move(handle.x + 60, handle.y + 40, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  const w2 = await bendOf();
  check('a bend can be dragged', w2.length === 3 && (w2[1].x !== w1[1].x || w2[1].y !== w1[1].y), JSON.stringify([w1, w2]));
  await page.locator('.bend').focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200);
  check('a bend can be moved with the keyboard', (await bendOf())[1].x === w2[1].x - 10);
  await shot('12-map-bend');
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
  const savedMap = await readFile(join(ws, 'models', 'order-price.dmn'), 'utf8');
  const edgeXml = /<dmndi:DMNEdge[^>]*dmnElementRef="ir_1"[\s\S]*?<\/dmndi:DMNEdge>/.exec(savedMap)?.[0] ?? '';
  check('the bend and the service divider are saved in the diagram', (edgeXml.match(/waypoint/g) ?? []).length === 3 && savedMap.includes('DMNDecisionServiceDividerLine'), edgeXml);
  await page.locator('.bend').dblclick(); await page.waitForTimeout(200);
  check('a double-click removes the bend', (await count('.bend')) === 0 && (await bendOf()).length === 2);
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+s'); await page.waitForTimeout(500);

  // ---------------------------------------------------------------- a table with 200 rules stays fast
  const rules = Array.from({ length: 200 }, (_, i) => ({ when: [`[${i * 10}..${i * 10 + 10})`], then: [String(i)], note: `Band ${i + 1}` }));
  await action('propose_change', { title: 'Large table', operations: [{ op: 'add_element', kind: 'decision', name: 'Band', typeRef: 'number', requires: ['Order'] }, { op: 'set_table', element: 'Band', inputs: [{ expression: 'Order.amount', typeRef: 'number' }], outputs: [{ name: 'Band', typeRef: 'number' }], rules }] });
  await page.click('.proposal button:text-is("Accept")'); await page.waitForTimeout(400);
  await page.keyboard.press('Control+k'); await page.keyboard.type('Band'); await page.keyboard.press('Enter');
  await page.waitForSelector('.dt.big');
  const drawn = await count('.dt.big .dt-row');
  check('a table with 200 rules draws only the rules near the visible part', drawn > 10 && drawn < 120, String(drawn));
  await page.click('.cell[data-r="2"][data-c="1"]'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('999');
  const t0 = Date.now();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__workbench.getState().model.drgElements.find(e => e.name === 'Band').expression.rules[2].outputEntries[0].text === '999');
  await page.waitForFunction(() => document.querySelector('.cell[data-r="2"][data-c="1"]')?.textContent === '999');
  const editMs = Date.now() - t0;
  check(`an edit in the large table shows in ${editMs} ms`, editMs < 600, String(editMs));
  const t1 = Date.now();
  await page.keyboard.press('PageDown');
  await page.waitForSelector('.cell[data-r="199"][data-c="1"]');
  check(`Page Down goes to rule 200 in ${Date.now() - t1} ms`, Date.now() - t1 < 800 && (await page.getAttribute('.cell[data-r="199"][data-c="1"]', 'aria-selected')) === 'true');
  check('the gap check works on the large table', /gap/.test(await text('[data-check]')), await text('[data-check]'));
  await shot('13-large-table');
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);

  // ---------------------------------------------------------------- the file watcher (native and by polling)
  check('the server watches the files', ['watch', 'poll'].includes((await (await fetch(URL + 'api/info')).json()).watching));
  const dmnPath = join(ws, 'models', 'order-price.dmn');
  await writeFile(dmnPath, (await readFile(dmnPath, 'utf8')).replace('name="Free shipping"', 'name="Ships free"').replace('<variable name="Free shipping"', '<variable name="Ships free"'));
  await page.waitForFunction(() => window.__workbench.getState().model.drgElements.some(e => e.name === 'Ships free'), null, { timeout: 8000 }).then(() => check('a change of the file on disk loads into the workbench', true), () => check('a change of the file on disk loads into the workbench', false));
  pollServer = await startServer(PORT + 1, ['--watch', 'poll']);
  const pollUrl = `http://127.0.0.1:${PORT + 1}/`;
  check('the server can watch by polling where fs.watch cannot', (await (await fetch(pollUrl + 'api/info')).json()).watching === 'poll');
  const events = await fetch(pollUrl + 'api/events');
  const reader = events.body.getReader();
  await sleep(2000);
  await writeFile(join(ws, 'models', 'loan-pre-approval.tests.yaml'), (await readFile(join(ws, 'models', 'loan-pre-approval.tests.yaml'), 'utf8')) + '\n# touched\n');
  let seen = '';
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline && !seen.includes('file-changed')) {
    const chunk = await Promise.race([reader.read(), sleep(deadline - Date.now()).then(() => null)]);
    if (!chunk || chunk.done) break;
    seen += Buffer.from(chunk.value).toString('utf8');
  }
  await reader.cancel().catch(() => {});
  check('polling reports the changed tests file', /file-changed[\s\S]*loan-pre-approval\.tests\.yaml/.test(seen), seen.slice(0, 200));
  console.log(`---- core (first half): ${Math.round((Date.now() - coreAt) / 1000)} s`);
  } // core

  // ---------------------------------------------------------------- the wizard
  if (want('wizard')) await timed('wizard', async () => {
    try { await wizardChecks({ page, check, action, shot, ws, URL, count, text }); } catch (e) {
      if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, 'stopped.png') }).catch(() => {}); }
      throw e;
    }
  });

  // ---------------------------------------------------------------- the Copilot actions
  if (want('copilot')) await timed('copilot', async () => {
    try { await copilotChecks({ page, check, action, post, shot, ws, URL, count, text }); } catch (e) {
      if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, 'stopped.png') }).catch(() => {}); }
      throw e;
    }
    await action('open_file', { path: 'models/order-price.dmn' });
  });

  // ---------------------------------------------------------------- imported models
  if (want('imports')) await timed('imports', async () => {
    try { await importsChecks({ page, check, action, shot, ws, URL, count, text }); } catch (e) {
      if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, 'stopped-imports.png') }).catch(() => {}); }
      throw e;
    }
    await action('open_file', { path: 'models/order-price.dmn' });
  });

  // ---------------------------------------------------------------- the Help view
  if (want('help')) await timed('help', async () => {
    try { await helpChecks({ page, check, action, shot, count, text }); } catch (e) {
      if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, 'stopped-help.png') }).catch(() => {}); }
      throw e;
    }
    try { await helpWithoutModelChecks({ browser, startServer, port: PORT + 9, check }); } catch (e) { check('the part for the help without a model ran to its end', false, String(e?.stack ?? e).slice(0, 600)); }
  });

  // ---------------------------------------------------------------- parts with a server of their own
  if (want('neutral')) await timed('neutral', () => neutralChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 2, check }));
  if (want('export')) await timed('export', async () => { try { await exportChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 4, check }); } catch (e) { check('the export part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('coverage')) await timed('explore', async () => { try { await exploreChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 14, check }); } catch (e) { check('Explore ran to its end', false, String(e?.stack ?? e).slice(0, 700)); } });
  if (want('coverage')) await timed('policy', async () => { try { await policyChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 15, check }); } catch (e) { check('Policy tools ran to the end', false, String(e?.stack ?? e).slice(0, 700)); } });
  if (want('coverage')) await timed('coverage', async () => { try { await coverageChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 6, check }); } catch (e) { check('the coverage part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('tiles')) await timed('tiles', async () => { try { await tilesChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 7, check }); } catch (e) { check('the tiles part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('tiles')) await timed('authoring', async () => { try { await authoringChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 16, check }); } catch (e) { check('Authoring ran to the end', false, String(e?.stack ?? e).slice(0, 700)); } });
  if (want('notes')) await timed('notes', async () => { try { await notesChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 8, check }); } catch (e) { check('the notes part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('types')) await timed('types', async () => { try { await typeChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 10, check }); } catch (e) { check('the static types part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('warnings')) await timed('warnings', async () => { try { await warningChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 5, check }); } catch (e) { check('the warnings part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });
  if (want('preview')) await timed('preview', async () => { try { await previewChecks({ browser, startServer, samples: resolve(here, '../samples'), port: PORT + 3, check }); } catch (e) { check('the preview part ran to its end', false, String(e?.stack ?? e).slice(0, 600)); } });

  // ---------------------------------------------------------------- open the same path again after a change on disk
  const tailAt = Date.now();
  if (want('core')) {
    const reopen = (allowed) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="reopen" name="Reopen" namespace="https://example.org/reopen">
  <inputData id="i" name="items"><variable name="items"/></inputData>
  <decision id="d" name="D"><variable name="D" typeRef="string"/>
    <informationRequirement><requiredInput href="#i"/></informationRequirement>
    <decisionTable hitPolicy="FIRST">
      <input label="Count"><inputExpression typeRef="number"><text>sum(items)</text></inputExpression><inputValues><text>${allowed}</text></inputValues></input>
      <output name="out" typeRef="string"/>
      <rule><inputEntry><text>0</text></inputEntry><outputEntry><text>"none"</text></outputEntry></rule>
      <rule><inputEntry><text>1</text></inputEntry><outputEntry><text>"one"</text></outputEntry></rule>
      <rule><inputEntry><text>&gt; 1</text></inputEntry><outputEntry><text>"several"</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>
`;
    const file = join(ws, 'models', 'reopen.dmn');
    const seen = async () => [(await action('analyze_table', { element: 'D' })).result?.summary, (await action('validate_model')).result?.tables?.[0]?.summary].join(' / ');
    const wrong = [];
    // both directions: from a gap to no gap, and back
    for (const [allowed, want] of [['&gt;= 0', '1 gap'], ['0, &gt;= 1', 'No gaps or overlaps'], ['&gt;= 0', '1 gap'], ['0, &gt;= 1', 'No gaps or overlaps']]) {
      await writeFile(file, reopen(allowed));
      await action('open_file', { path: 'models/reopen.dmn' });
      const again = await seen();
      // a fresh load: another file first, then this one
      await action('open_file', { path: 'models/order-price.dmn' });
      await action('open_file', { path: 'models/reopen.dmn' });
      const fresh = await seen();
      if (again !== fresh || fresh !== `${want} / ${want}`) wrong.push(`${allowed}: ${again} | fresh: ${fresh}`);
    }
    check('open_file on the path that is open gives the analysis of the new text', wrong.length === 0, wrong.join(' ; '));
    // the cause that was found: the assistant sent open_file and the next action at the same moment
    await writeFile(file, reopen('&gt;= 0'));
    const atOnce = () => Promise.all([action('open_file', { path: 'models/reopen.dmn' }), action('analyze_table', { element: 'D' }), action('validate_model'), action('get_model_summary')]);
    const told = (r) => [r[1].result?.summary ?? r[1].error, r[2].result?.tables?.[0]?.summary ?? r[2].error, r[3].result?.file ?? r[3].error].join(' / ');
    const samePath = told(await atOnce());
    await action('open_file', { path: 'models/order-price.dmn' });
    const otherPath = told(await atOnce());
    check('actions that come together with open_file wait for it', samePath === '1 gap / 1 gap / models/reopen.dmn' && otherPath === samePath, `${samePath} | ${otherPath}`);
    await action('open_file', { path: 'models/order-price.dmn' });
    await rm(file, { force: true }).catch(() => {});
  }

  // ---------------------------------------------------------------- dividers between the panes
  if (want('core')) {
    const size = (sel, side = 'width') => page.evaluate(([s, k]) => Math.round(document.querySelector(s)?.getBoundingClientRect()[k] ?? -1), [sel, side]);
    const grip = async (pane) => { const b = await page.locator(`.sash[data-pane="${pane}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const drag = async (pane, dx, dy) => { const g = await grip(pane); await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + dx / 2, g.y + dy / 2); await page.mouse.move(g.x + dx, g.y + dy); await page.mouse.up(); await page.waitForTimeout(150); };
    const stored = (pane) => page.evaluate(p => localStorage.getItem('dmnwb.pane:' + p), pane);
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.click('.views button:has-text("Split")'); await page.waitForTimeout(300);
    const split0 = await size('.map');
    await drag('split', 150, 0);
    const split1 = await size('.map');
    check('Split: a drag of the divider gives the map more room', split1 === split0 + 150 && (await stored('split')) === String(split1), `${split0} -> ${split1}`);
    await drag('split', -2000, 0);
    check('Split: the map keeps its smallest width', (await size('.map')) === 380, String(await size('.map')));
    await drag('split', 3000, 0);
    check('Split: Focus keeps its smallest width', (await size('.focus')) >= 420, String(await size('.focus')));
    // with the keyboard
    await page.locator('.sash[data-pane="split"]').focus();
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(150);
    const sep = await page.locator('.sash[data-pane="split"]').evaluate(el => [el.getAttribute('role'), el.getAttribute('aria-orientation'), el.getAttribute('aria-valuenow')].join());
    check('Split: the arrow keys move the divider, and it says its place', (await size('.map')) === 460 && sep === 'separator,vertical,460', `${await size('.map')} ${sep}`);
    // the size is there again when the page starts: a second page of the same browser has it before it shows a model
    const second = await page.context().newPage();
    await second.goto(page.url()); await second.waitForSelector('.app');
    const again = await second.evaluate(() => [document.documentElement.hasAttribute('data-pane-split'), document.documentElement.style.getPropertyValue('--pane-split')].join());
    await second.close();
    check('Split: the size is remembered', again === 'true,460px', again);
    { const g = await grip('split'); await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(150); }
    check('Split: a double click takes the normal size back', (await size('.map')) === split0 && (await stored('split')) === null, String(await size('.map')));

    // the view changes in the middle of a drag: nothing of the drag stays behind
    { const g = await grip('split'); await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + 40, g.y); }
    const during = await page.evaluate(() => document.documentElement.classList.contains('sash-drag-x'));
    await page.keyboard.press('Alt+2'); await page.waitForTimeout(200);
    const left = await page.evaluate(() => document.documentElement.className);
    await page.mouse.up();
    check('a drag that the view change cuts off leaves no resize cursor behind', during && !left.includes('sash-drag'), `${during} "${left}"`);
    await page.click('.views button:has-text("Split")'); await page.waitForTimeout(200);
    { const g = await grip('split'); await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(150); }

    await page.click('.views button:has-text("Map")'); await page.waitForTimeout(300);
    const ins0 = await size('.inspector');
    await drag('inspector', -120, 0);
    const ins1 = await size('.inspector');
    await page.locator('.sash[data-pane="inspector"]').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    check('Map: the divider beside the panel of the selected node', ins1 === ins0 + 120 && (await size('.inspector')) === ins0, `${ins0} -> ${ins1}`);

    await page.click('.views button:has-text("Wizard")'); await page.waitForSelector('.wv-cols'); await page.waitForTimeout(300);
    const wz0 = await size('.wv-preview');
    await drag('wizard', -100, 0);
    const wz1 = await size('.wv-preview');
    { const g = await grip('wizard'); await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(150); }
    check('Wizard: the divider between the preview and the sidecar', wz1 === wz0 - 100 && (await size('.wv-preview')) === wz0, `${wz0} -> ${wz1}`);

    await page.click('.views button:has-text("Split")'); await page.waitForTimeout(300);
    if (!(await page.locator('.rail:not(.closed)').count())) { await page.click('.rail-head button[aria-expanded]'); await page.waitForTimeout(200); }
    const rail0 = await size('.rail', 'height');
    await drag('rail', 0, -100);
    const rail1 = await size('.rail', 'height');
    { const g = await grip('rail'); await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(150); }
    // the view above the tests keeps its room, also with the top bar in the same parent
    await drag('rail', 0, -2000);
    const above = await size('.workspace', 'height');
    check('Tests: the view above the test cases keeps its smallest height', above === 200, String(above));
    await page.setViewportSize({ width: 1500, height: 520 }); await page.waitForTimeout(200);
    const aboveSmall = await size('.workspace', 'height');
    await page.setViewportSize({ width: 1500, height: 900 }); await page.waitForTimeout(200);
    check('Tests: in a small window the test cases give way first', aboveSmall === 200, String(aboveSmall));
    { const g = await grip('rail'); await page.mouse.dblclick(g.x, g.y); await page.waitForTimeout(150); }
    check('Tests: the divider above the test cases', rail1 === rail0 + 100 && (await size('.rail', 'height')) === rail0, `${rail0} -> ${rail1}`);
  }

  // ---------------------------------------------------------------- views and widths
  if (want('core')) {
  await page.click('.views button:has-text("Split")');
  await page.click('[data-node="d_rate"] .shape').catch(() => {});
  await shot('14-order-split');
  await page.click('.views button:has-text("Map")');
  await shot('15-map');
  await page.click('.views button:has-text("Split")');
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(300);
    // the layout follows the width a moment later when the machine is busy: wait for it, then measure
    await page.waitForFunction(n => document.querySelectorAll('.views button').length === n, width < 900 ? 3 : 4, { timeout: 4000 }).catch(() => {});
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const views = await count('.views button');
    check(`width ${width}: no page overflow, ${width < 900 ? 4 : 5} views`, overflow <= 0 && views === (width < 900 ? 4 : 5), `overflow ${overflow}, views ${views}`);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('.topbar button, .topbar .brand')].filter(el => { const r = el.getBoundingClientRect(); return r.right > window.innerWidth + 1 || r.left < -1; }).length);
    check(`width ${width}: every control of the top bar is inside the panel`, clipped === 0, String(clipped));
  }
  console.log(`---- core (second half): ${Math.round((Date.now() - tailAt) / 1000)} s`);
  }
  check('no errors in the browser console', errors.length === 0, errors.join(' | '));
} catch (e) {
  // a step that could not run at all (a wait that timed out): count it as a failed check
  failed++;
  console.log(`FAIL the test stopped: ${String(e.message).split('\n').slice(0, 12).join(' / ')}`);
  console.log(String(e.stack).split('\n').filter(l => /smoke/.test(l)).slice(0, 3).join('\n'));
  if (consoleErrors.length) console.log('Browser console: ' + consoleErrors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  pollServer?.kill();
  await rm(ws, { recursive: true, force: true }).catch(() => {});
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
