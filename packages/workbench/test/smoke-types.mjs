// The static types of FEEL in a real browser. Called by smoke.mjs (ONLY=types runs this part alone).
// A place where the types surely do not fit gets a warning line. The warning never stops a save or a test.
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function typeChecks({ browser, startServer, samples, port, check, shot }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-types-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const action = async (name, body = {}) => { const out = await post('dev/action/' + name, body); return out.result ?? out; };
    const typeIssues = () => page.evaluate(() => window.__workbench.getState().issues.filter(i => i.code === 'TYPE').map(i => i.message));
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    const opened = await action('open_file', { path: 'models/loan-pre-approval.dmn' });
    if (opened.error) throw new Error('open: ' + opened.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn') && window.__workbench.getState().results.length > 0);
    check('the sample has no type warning', (await typeIssues()).length === 0, (await typeIssues()).join(' | '));
    const before = await page.evaluate(() => window.__workbench.getState().results.map(r => r.pass).join());

    // ---------------------------------------------------------------- a FEEL expression
    await page.click('[data-node="d_affordability"] .shape');
    await page.waitForSelector('.feel-editor .cm-content');
    const original = await page.evaluate(() => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.text);
    await page.click('.feel-editor .cm-content');
    await page.keyboard.press('Control+a'); await page.keyboard.type('Applicant.age + "x"');
    await page.waitForSelector('.feel-editor .cm-lintRange-warning');
    check('a number plus a string gets a warning line, not an error line', (await page.locator('.feel-editor .cm-lintRange-warning').count()) >= 1 && (await page.locator('.feel-editor .cm-lintRange-error').count()) === 0);
    await page.waitForFunction(() => window.__workbench.getState().issues.some(i => i.code === 'TYPE'));
    const seen = await typeIssues();
    check('the model has the type warning', seen.length === 1 && seen[0].startsWith('"+" cannot add a number and a string'), seen.join(' | '));
    const listed = await page.locator('.focus .issues li.warning').allTextContents();
    check('the list of problems of the element shows it as a warning', listed.some(t => t.includes('cannot add a number and a string')), listed.join(' | '));
    const st = await page.evaluate(() => { const s = window.__workbench.getState(); return { errors: s.issues.filter(i => i.severity === 'error').length, results: s.results.length }; });
    check('a type warning is no error, and the test cases still run', st.errors === 0 && st.results > 0, JSON.stringify(st));
    if (shot) await shot('20-type-warning');
    const answer = await action('validate_model');
    check('validate_model has the type warning in a list of its own', answer.typeWarnings?.length === 1 && /cannot add a number and a string/.test(answer.typeWarnings[0].message) && answer.typeWarnings[0].element === 'Affordability'
      && !(answer.problems ?? []).some(p => /cannot add/.test(p.message)), JSON.stringify({ t: answer.typeWarnings, p: answer.problems }).slice(0, 400));
    const proposed = await action('propose_change', { summary: 'A text', operations: [{ op: 'set_expression', element: 'Affordability', text: 'Applicant.age > "old"' }] });
    check('a proposal with a type warning is made, and its answer says the warning', !proposed.error && !!proposed.proposalId && (proposed.issues ?? []).some(i => /^warning: A number is compared with a string/.test(i)), JSON.stringify(proposed).slice(0, 400));
    await page.click('.proposal button:has-text("Reject")').catch(() => {}); await page.waitForTimeout(300);

    // the type on hover
    await page.click('.feel-editor .cm-content');
    await page.locator('.feel-editor .cm-line .tok-name').first().hover();
    await page.waitForSelector('.feel-type', { timeout: 4000 }).catch(() => {});
    const hover = await page.locator('.feel-type').first().textContent().catch(() => '');
    check('a pointer on a name shows its type', hover === 'tApplicant' || hover === 'number', String(hover));
    await page.mouse.move(5, 5);

    // the fields after a dot, where only the types know them
    await page.click('.feel-editor .cm-content');
    await page.keyboard.press('Control+a'); await page.keyboard.type('today().');
    await page.waitForSelector('.cm-tooltip-autocomplete li');
    const fields = await page.locator('.cm-tooltip-autocomplete li .cm-completionLabel').allTextContents();
    check('after a dot the fields of the value show: a date has year, month, day and weekday', [...fields].sort().join() === 'day,month,weekday,year', fields.join());
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+a'); await page.keyboard.type(original);
    await page.waitForFunction(t => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.text === t, original);
    await page.waitForFunction(() => !window.__workbench.getState().issues.some(i => i.code === 'TYPE'));
    check('with the first text again the warning is gone, and the results are as before', before === await page.evaluate(() => window.__workbench.getState().results.map(r => r.pass).join()));

    // ---------------------------------------------------------------- a cell of a decision table
    await page.click('[data-node="d_risk"] .shape');
    await page.waitForSelector('.cell[data-r="0"][data-c="0"]');
    await page.click('.cell[data-r="0"][data-c="0"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.cell.editing .cm-content');
    await page.keyboard.press('Control+a'); await page.keyboard.type('"high"');
    await page.waitForSelector('.cell.editing .cm-lintRange-warning');
    check('a text in a column of numbers gets a warning line while you type', (await page.locator('.cell.editing .cm-lintRange-warning').count()) >= 1);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__workbench.getState().issues.some(i => i.code === 'TYPE'));
    await page.click('.cell[data-r="0"][data-c="0"]');
    await page.waitForSelector('.dt-issue.warning');
    const cell = await page.locator('.dt-issue.warning').textContent();
    check('the cell has the mark of a warning, and the line under the table says why', (await page.locator('.cell.warn[data-r="0"][data-c="0"]').count()) === 1 && (await page.locator('.cell.err').count()) === 0 && /compared with a string\. This test never matches/.test(cell), cell);
    if (shot) await shot('21-type-warning-cell');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    check('undo takes the warning away', (await typeIssues()).length === 0 && (await page.locator('.cell.warn').count()) === 0, (await typeIssues()).join(' | '));

    // ---------------------------------------------------------------- a box of a loop: the item has the type of the list
    await page.click('[data-node="d_affordability"] .shape');
    await page.waitForSelector('.feel-editor .cm-content');
    await page.selectOption('select[aria-label="Kind of logic"]', 'for');
    await page.waitForFunction(() => document.querySelectorAll('.focus .bx-row .cm-content').length === 2);
    const loopBox = i => page.locator('.focus .bx-row').nth(i);
    await loopBox(0).locator('.cm-content').click();
    await page.keyboard.press('Control+a'); await page.keyboard.type('[1, 2]');
    check('a box that holds a text of more lines can be changed', (await loopBox(0).locator('.cm-content').textContent()) === '[1, 2]', String(await loopBox(0).locator('.cm-content').textContent()));
    await loopBox(1).locator('.cm-content').click();
    await page.keyboard.press('Control+a'); await page.keyboard.type('item + "a"');
    await loopBox(1).locator('.cm-lintRange-warning').first().waitFor({ timeout: 4000 }).catch(() => {});
    check('in "Return" of a loop, the item has the type of the list: a number plus a string gets a warning line', (await loopBox(1).locator('.cm-lintRange-warning').count()) >= 1);
    await loopBox(0).locator('.cm-content').click();
    await page.keyboard.press('Control+a'); await page.keyboard.type('["x"]');
    await page.waitForFunction(() => document.querySelectorAll('.focus .bx-row')[1]?.querySelectorAll('.cm-lintRange-warning').length === 0, null, { timeout: 4000 }).catch(() => {});
    check('a change of the list checks "Return" again: the warning line goes away', (await loopBox(1).locator('.cm-lintRange-warning').count()) === 0);
    await page.locator('.focus h1, .focus .title').first().click().catch(() => {});
    for (let i = 0; i < 6 && (await page.evaluate(() => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.kind)) !== 'literal'; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(250); }
    check('the static types report no errors in the browser', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
