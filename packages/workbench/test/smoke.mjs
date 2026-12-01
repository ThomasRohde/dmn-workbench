// Smoke test in a real browser (Edge, through Playwright). Run: npm run check -w @dmn-workbench/workbench
// It copies the sample model to a temp folder, starts the dev server there, and checks the main paths:
// load, test results, a cell edit with the keyboard, undo, save, an agent proposal, and three panel widths.
// Playwright is not a dependency of this repository: install it globally (npm i -g playwright) or locally.
import { spawn, execSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 5199, URL = `http://127.0.0.1:${PORT}/`;
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(join(globalRoot, 'x.js'))('playwright'));
}

const ws = await mkdtemp(join(tmpdir(), 'dmnwb-'));
await cp(resolve(here, '../samples'), join(ws, 'models'), { recursive: true });
const server = spawn(process.execPath, [resolve(here, '../../../.github/extensions/dmn-workbench/extension.mjs'), '--dev', '--port', String(PORT), '--root', ws], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(done => server.stdout.once('data', done));

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : '  ' + detail}`); if (!ok) failed++; };
const action = async (name, body = {}) => (await fetch(`${URL}dev/action/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

const browser = await chromium.launch({ channel: 'msedge', headless: true }).catch(() => chromium.launch({ headless: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 1348 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const state = () => page.evaluate(() => { const s = window.__workbench.getState(); return { engine: s.engine, dirty: s.rev !== s.savedRev, passed: s.results.filter(r => r.pass === true).length, failed: s.results.filter(r => r.pass === false).length, elements: s.model.drgElements.length }; });

  await page.goto(URL);
  await page.waitForSelector('.cases tbody tr');
  let s = await state();
  check('the sample loads with the real engine', s.engine === 'real' && s.elements === 7, JSON.stringify(s));
  check('7 cases pass and 1 fails', s.passed === 7 && s.failed === 1, JSON.stringify(s));
  check('the map draws 7 nodes and 7 lines', (await page.locator('.node').count()) === 7 && (await page.locator('.edge').count()) === 7);

  await page.click('[data-node="d_risk"] .shape');
  check('the why line names the matched rule', /Rule 2 matched/.test(await page.textContent('.why')));
  check('the matched rule is highlighted', (await page.locator('.dt-row.hit').count()) === 1);

  // keyboard: go to rule 2, column 2, edit, commit
  await page.click('.cell[data-r="0"][data-c="0"]');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('>= 40'); await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  s = await state();
  check('a cell edit runs the tests again', s.dirty && s.failed > 1, JSON.stringify(s));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  s = await state();
  check('undo restores the model and the clean state', !s.dirty && s.failed === 1, JSON.stringify(s));

  // agent: propose a rule, accept it, save
  const proposal = await action('propose_change', { title: 'Extra rule', operations: [{ op: 'add_rule', decision: 'Credit risk category', when: ['< 300', '-'], then: ['"High"'], note: 'smoke' }] });
  check('a proposal is shown and not applied', !!proposal.result?.proposalId && (await page.locator('.proposal').count()) === 1 && !(await state()).dirty, JSON.stringify(proposal));
  check('a path outside the workspace is refused', /outside the workspace/.test((await action('open_file', { path: '../x.dmn' })).error ?? ''));
  await page.click('.proposal button:has-text("Accept")'); await page.waitForTimeout(300);
  check('accept changes the model', (await state()).dirty);
  await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
  const saved = await readFile(join(ws, 'models', 'loan-pre-approval.dmn'), 'utf8');
  check('save writes DMN 1.6 with the new rule and the diagram', saved.includes('20240513/MODEL') && saved.includes('&lt; 300') && saved.includes('DMNShape'));
  check('the summary action sees the saved model', (await action('get_model_summary')).result?.unsavedChanges === false);

  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const views = await page.locator('.views button').count();
    check(`width ${width}: no page overflow, ${width < 900 ? 3 : 4} views`, overflow <= 0 && views === (width < 900 ? 3 : 4), `overflow ${overflow}, views ${views}`);
  }
  check('no errors in the browser console', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  await rm(ws, { recursive: true, force: true }).catch(() => {});
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
