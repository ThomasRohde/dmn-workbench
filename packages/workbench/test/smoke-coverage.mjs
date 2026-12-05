// The Coverage view in a real browser. Called by smoke.mjs (ONLY=coverage runs this part alone).
// It checks the action get_coverage, the view with its filter, the way from a row to the rule in the table, and
// the mark in the table on a rule that no test case reaches.
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function coverageChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-coverage-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  const SHOTS = process.env.SHOTS;
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const shot = async name => { if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, name + '.png') }); } };
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const action = async (name, body = {}) => { const out = await post('dev/action/' + name, body); return out.result ?? out; };
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    const opened = await action('open_file', { path: 'models/loan-pre-approval.dmn' });
    if (opened.error) throw new Error('open: ' + opened.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn') && window.__workbench.getState().results.length > 0);

    // a source on rule 1, an assumption on rule 2, and a rule that no test case reaches
    const proposed = await action('propose_change', { title: 'Sources', operations: [
      { op: 'update_rule', decision: 'Credit risk category', rule: 1, note: 'Art. 4(1): a high score' },
      { op: 'update_rule', decision: 'Credit risk category', rule: 2, note: 'Assumption: the text does not say what a middle score is' },
      { op: 'add_rule', decision: 'Credit risk category', when: ['> 2000', '-'], then: ['"Low"'], note: 'Art. 9: a score that no test case has' },
    ] });
    if (proposed.error) throw new Error('propose: ' + JSON.stringify(proposed).slice(0, 300));
    await page.click('.proposal button:has-text("Accept")');
    await page.waitForFunction(() => !window.__workbench.getState().proposal);

    const cov = await action('get_coverage');
    const table = cov.tables?.find(t => t.element === 'Credit risk category');
    check('get_coverage has the summary first, and the test cases of each rule', Object.keys(cov)[0] === 'summary' && cov.summary.rules === 5 && table?.rules[0].source === 'Art. 4(1)' && table.rules[0].testCases > 0 && table.rules[1].assumption === true, JSON.stringify(cov.summary));
    check('get_coverage lists the rule with no test, the assumption and the sources', cov.rulesWithNoTest.some(r => r.element === 'Credit risk category' && /Art\. 9/.test(r.note ?? '')) && cov.assumptions.length === 1 && cov.assumptions[0].rule === 2 && cov.sources.some(s => s.source === 'Art. 4(1)' && s.rules[0].rule === 1) && cov.sources.some(s => s.source === 'Art. 9'), JSON.stringify({ none: cov.rulesWithNoTest, a: cov.assumptions, s: cov.sources.map(s => s.source) }).slice(0, 500));
    const one = await action('get_coverage', { element: 'Credit risk category' });
    check('get_coverage of one element has only that element', one.element === 'Credit risk category' && one.tables.length === 1 && one.elements.length === 1);
    const valid = await action('validate_model');
    check('validate_model has the short lists too', valid.rulesWithNoTest?.length === cov.rulesWithNoTest.length && Array.isArray(valid.decisionsWithNoExpectation) && valid.rulesWithNoSource?.length === cov.rulesWithNoSource.length);

    // the view
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    // the dialog takes the focus a moment after it opens, and Escape goes to the element with the focus
    await page.waitForFunction(() => document.querySelector('.coverage-dialog')?.contains(document.activeElement), null, { timeout: 5000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.coverage-dialog'), null, { timeout: 3000 }).catch(() => {});
    check('Escape closes the Coverage view', (await page.locator('.coverage-dialog').count()) === 0);
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    await shot('coverage-1-all');
    const summary = await page.locator('[data-coverage-summary]').textContent();
    const all = await page.locator('[data-coverage-rows] tbody tr').count();
    check('the Coverage view shows the counts and one row for each rule and decision', summary.includes(`${cov.summary.rules} rules`) && /1 assumption/.test(summary) && all === cov.summary.rules + cov.elements.filter(e => e.expectedBy !== undefined && e.logic !== 'none' || cov.tables.some(t => t.element === e.element)).length, JSON.stringify({ summary, all }));
    const row9 = page.locator('[data-coverage-rows] tbody tr', { hasText: 'Art. 9' });
    check('a rule with no test has its mark, and an assumption too', (await row9.locator('.cov-mark.no-test').count()) === 1 && (await page.locator('.cov-mark.assumption').count()) === 1 && (await page.locator('[data-coverage-sources]').textContent()).includes('Credit risk category, rule 1'));
    await page.check('[data-coverage-filter]');
    const open = await page.locator('[data-coverage-rows] tbody tr').count();
    check('the filter shows only what needs attention', open > 0 && open < all && (await page.locator('[data-coverage-rows] tbody tr:has(.cov-mark)').count()) === open, JSON.stringify({ open, all }));
    await shot('coverage-2-filter');
    await row9.locator('button.link').click();
    await page.waitForFunction(() => !document.querySelector('.coverage-dialog'));
    const state = await page.evaluate(() => { const s = window.__workbench.getState(); return { selected: s.model.drgElements.find(e => e.id === s.selectedId)?.name, flagged: s.flagged?.rules, view: s.view }; });
    const last = cov.tables.find(t => t.element === 'Credit risk category').rules.length - 1;
    await page.waitForSelector('.dt-row.flag');
    check('a click on a row opens the element and marks the rule', state.selected === 'Credit risk category' && state.flagged?.[0] === last && (await page.locator('.dt-row.flag').count()) === 1, JSON.stringify(state));
    check('the table has a mark on the rule that no test case reaches', (await page.locator('[data-no-test]').count()) === cov.rulesWithNoTest.filter(r => r.element === 'Credit risk category').length && (await page.locator('.dt-row.flag [data-no-test]').count()) === 1);
    await shot('coverage-3-table');

    // from "Go to"
    await page.keyboard.press('Control+k');
    // into the box itself: on a busy machine the focus was seen to leave the box while the keys came (see TODO.md)
    await page.locator('.goto-input').fill('coverage');
    await page.locator('.goto-input').press('Enter');
    await page.waitForSelector('.coverage-dialog');
    check('"Go to" opens the Coverage view', (await page.locator('[data-coverage-rows] tbody tr').count()) === all);
    await page.click('.coverage-dialog button[aria-label="Close"]');
    // nothing may lie over the page when the next proposal comes
    await page.waitForFunction(() => !document.querySelector('.overlay.top'), null, { timeout: 5000 }).catch(async () => { throw new Error('still over the page: ' + (await page.locator('.overlay.top').first().innerText()).slice(0, 200)); });

    // an assumption in the description of a decision and of an input: a row of its own, with the mark
    const described = await action('propose_change', { title: 'Assumptions in descriptions', operations: [
      { op: 'set_description', element: 'Affordability', description: 'Can the applicant pay?\nSource: Art. 5\nAssumption: the income is the income after tax.' },
      { op: 'set_description', element: 'Applicant', description: 'Assumption: one applicant for each loan.' },
    ] });
    if (described.error) throw new Error('propose: ' + JSON.stringify(described).slice(0, 300));
    await page.click('.proposal button:has-text("Accept")');
    await page.waitForFunction(() => !window.__workbench.getState().proposal);
    const cov2 = await action('get_coverage');
    check('get_coverage lists the assumptions in descriptions, with no rule number', cov2.summary.assumptions === 3 && cov2.assumptions.some(a => a.element === 'Affordability' && a.rule === undefined && /after tax/.test(a.note)) && cov2.assumptions.some(a => a.element === 'Applicant' && a.rule === undefined), JSON.stringify(cov2.assumptions));
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    await page.check('[data-coverage-filter]');
    const texts = await page.locator('[data-coverage-rows] [data-coverage-in-text]').allTextContents();
    check('the Coverage view has a row with the mark for each of them, also under the filter', /3 assumptions/.test(await page.locator('[data-coverage-summary]').textContent()) && texts.length === 2 && texts.some(t => /after tax/.test(t)) && texts.some(t => /one applicant/.test(t)) && (await page.locator('.cov-mark.assumption').count()) === 3, JSON.stringify(texts));
    await shot('coverage-4-in-descriptions');
    await page.locator('[data-coverage-rows] tr:has([data-coverage-in-text]) button.link', { hasText: 'Applicant' }).click();
    await page.waitForFunction(() => !document.querySelector('.coverage-dialog'));
    check('a click on such a row opens the element', await page.evaluate(() => { const s = window.__workbench.getState(); return s.model.drgElements.find(e => e.id === s.selectedId)?.name === 'Applicant'; }));

    // sources as data: a document, a link and a quote on a rule and on a decision
    const sourced = await action('propose_change', { title: 'Sources with a link', operations: [
      { op: 'add_element', kind: 'knowledgeSource', name: 'Credit policy', address: 'https://example.org/policy', version: 'March 2026' },
      { op: 'set_source', decision: 'Credit risk category', rule: 1, source: { clause: 'Art. 4(1)', document: 'Credit policy', href: 'https://example.org/policy#art4', quote: 'a score above 720 is low risk' } },
      { op: 'set_source', element: 'Affordability', source: { clause: 'Art. 5', document: 'Credit policy' } },
    ] });
    if (sourced.error) throw new Error('propose: ' + JSON.stringify(sourced).slice(0, 300));
    check('the proposal says that the sources change', JSON.stringify(sourced).includes('the sources change'), JSON.stringify(sourced.changes ?? sourced).slice(0, 300));
    await page.click('.proposal button:has-text("Accept")');
    await page.waitForFunction(() => !window.__workbench.getState().proposal);
    const cov3 = await action('get_coverage');
    const rule1 = cov3.tables.find(t => t.element === 'Credit risk category').rules[0];
    check('get_coverage gives the source data and the documents', rule1.sources?.[0]?.document === 'Credit policy' && rule1.sources[0].documentVersion === 'March 2026' && rule1.sources[0].href.endsWith('#art4') && /720/.test(rule1.sources[0].quote)
      && cov3.documents?.some(d => d.name === 'Credit policy' && d.address === 'https://example.org/policy' && d.version === 'March 2026') && cov3.sources.find(x => x.source === 'Art. 5')?.href === 'https://example.org/policy', JSON.stringify({ rule1, documents: cov3.documents }).slice(0, 400));
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    check('the Coverage view shows the clause of the rule as a link', (await page.locator('[data-coverage-rows] a.clause[data-clause="Art. 4(1)"]').getAttribute('href')) === 'https://example.org/policy#art4');
    await page.locator('[data-coverage-rows] tbody tr', { hasText: 'Art. 4(1)' }).locator('button.link').click();
    await page.waitForFunction(() => !document.querySelector('.coverage-dialog'));
    const chip = page.locator('.dt-row a.clause[data-clause="Art. 4(1)"]');
    await chip.waitFor();
    check('the rule shows its clause as a label with the link and the quote', (await chip.getAttribute('href')) === 'https://example.org/policy#art4' && /720/.test(await chip.getAttribute('title')) && /Credit policy, March 2026/.test(await chip.getAttribute('title')) && (await chip.getAttribute('target')) === '_blank');
    await shot('coverage-5-clause-label');
    // the editor: change the quote of the rule
    await page.locator('.dt [data-r="0"][data-c="0"]').click({ button: 'right' });
    await page.getByText('Sources of this rule…').click();
    await page.waitForSelector('.sources-dialog');
    check('the editor of the sources starts with the source of the rule', (await page.inputValue('#src-c0')) === 'Art. 4(1)' && (await page.inputValue('#src-h0')).endsWith('#art4') && (await page.locator('#src-d0 option:checked').textContent()) === 'Credit policy');
    await shot('coverage-6-sources-editor');
    await page.fill('#src-c0', 'Art. 4: too long');
    await page.click('[data-sources-save]');
    check('a clause with a colon is refused, with the reason', /colon/.test(await page.locator('[data-sources-error]').textContent()));
    await page.fill('#src-c0', 'Art. 4(2)');
    await page.fill('#src-q0', 'the new words');
    await page.click('[data-sources-save]');
    await page.waitForFunction(() => !document.querySelector('.sources-dialog'));
    const chip2 = page.locator('.dt-row a.clause[data-clause="Art. 4(2)"]');
    await chip2.waitFor();
    const note1 = (await action('get_rule', { element: 'Credit risk category', rule: 1 })).note;
    check('a save writes the clause to the note and keeps the text after it', /^Art\. 4\(2\): a high score/.test(note1 ?? '') && /new words/.test(await chip2.getAttribute('title')), String(note1));
    // the element: its sources under the logic
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    await page.locator('[data-coverage-rows] tr.cov-element button.link', { hasText: 'Affordability' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.coverage-dialog'));
    const own = page.locator('[data-element-sources] a.clause');
    await own.waitFor();
    check('a decision shows its sources, with the address of the document as the link', (await own.getAttribute('href')) === 'https://example.org/policy' && (await page.locator('[data-sources-edit]').count()) === 1);
    // Coverage by document
    await page.click('[data-coverage-open]');
    await page.waitForSelector('.coverage-dialog');
    await page.check('[data-coverage-by-document]');
    const groups = await page.locator('[data-coverage-document]').allTextContents();
    check('Coverage can group the sources by document', groups[0] === 'Credit policy' && (await page.locator('[data-coverage-sources] a.clause').count()) >= 2, JSON.stringify(groups));
    await shot('coverage-7-by-document');
    await page.click('.coverage-dialog button[aria-label="Close"]');
    check('the Coverage view reports no errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
