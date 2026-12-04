// The warnings of a test case in a real browser. Called by smoke.mjs (ONLY=warnings runs this part alone).
// A case with an input value in a wrong form passes, and the test rail and each answer to an assistant say so.
import { appendFile, cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// "credit_score" is not a field of the type: the model reads no credit score. Affordability does not read it, so the case passes.
const WRONG = `  - name: Wrong field name
    inputs:
      Loan request:
        amount: 180000
        rate: 0.041
        months: 240
      Applicant:
        age: 34
        monthly income: 5200
        credit_score: 668
        employment: Employed
    expect:
      Affordability: true
`;

export async function warningChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-warnings-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  await appendFile(join(ws, 'models', 'loan-pre-approval.tests.yaml'), WRONG);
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
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    const opened = await action('open_file', { path: 'models/loan-pre-approval.dmn' });
    if (opened.error) throw new Error('open: ' + opened.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn') && window.__workbench.getState().tests.cases.some(c => c.name === 'Wrong field name'));
    await page.waitForSelector('[data-with-warnings]');

    // the test rail
    check('the test rail counts the cases with a warning', (await page.locator('[data-with-warnings]').textContent()) === '1 with warnings', await page.locator('.rail-head .counts').textContent());
    // the sample has one case that fails on purpose: the warning adds no failure
    check('no case fails for a warning', (await page.locator('.rail-head .counts .bad-text').textContent()) === '1 failed', await page.locator('.rail-head .counts').textContent());
    const closed = page.locator('.rail-head button[aria-expanded="false"]');
    if (await closed.count()) await closed.click();
    await page.waitForSelector('.cases tbody tr');
    const marks = page.locator('[data-case-warning]');
    const row = page.locator('.cases tbody tr', { hasText: 'Wrong field name' });
    check('the case that passes with a warning has its own mark', (await marks.count()) === 1 && (await row.locator('[data-case-warning]').count()) === 1 && /^Pass/.test((await row.locator('.c-result').textContent()).trim()) && (await marks.getAttribute('title')).includes('"credit_score"'), await marks.first().getAttribute('title').catch(() => 'no mark'));
    check('the strip of the cases shows it', (await page.locator('.segments span.warn').count()) === 1);
    await row.locator('button[aria-label^="Edit case"]').click();
    await page.waitForSelector('.case-dialog');
    const notes = (await page.locator('[data-case-notes]').textContent().catch(() => '')) ?? '';
    check('the dialog of the case says the warning and the field with no value', notes.includes('has the field "credit_score"') && notes.includes('has no value for the field "credit score"') && notes.includes('can pass for a wrong reason'), notes.slice(0, 300));
    await page.keyboard.press('Escape');
    const good = page.locator('.cases tbody tr').first();
    await good.locator('button[aria-label^="Edit case"]').click();
    await page.waitForSelector('.case-dialog');
    check('a case with good input has no notes', (await page.locator('[data-case-notes]').count()) === 0);
    await page.keyboard.press('Escape');

    // the answers to an assistant
    const run = await action('run_tests');
    const bad = run.cases?.find(c => c.name === 'Wrong field name');
    check('run_tests has the count of the warnings at the top, and the warning in the case', Object.keys(run)[0] === 'withWarnings' && run.withWarnings === 1 && /^1 test case has a warning/.test(run.warning ?? '') && run.failed === 1 && bad?.result === 'pass' && bad?.inputWarnings?.length === 1 && bad?.remarks?.length === 1 && !run.cases[0].inputWarnings, JSON.stringify(run).slice(0, 400));
    const valid = await action('validate_model');
    check('validate_model lists the test cases with a warning', valid.testCasesWithWarnings?.length === 1 && valid.testCasesWithWarnings[0].name === 'Wrong field name' && valid.testCasesWithWarnings[0].warnings[0].includes('"credit_score"') && valid.tests?.withWarnings === 1, JSON.stringify(valid.testCasesWithWarnings).slice(0, 300));
    const listed = await action('get_test_cases', { names: ['Wrong field name'] });
    check('get_test_cases has the warning too', listed.withWarnings === 1 && listed.cases?.[0]?.inputWarnings?.length === 1, JSON.stringify(listed).slice(0, 300));
    const one = await action('evaluate_case', { testCase: 'Wrong field name' });
    check('evaluate_case has the input warnings and the remarks', one.inputWarnings?.length === 1 && one.remarks?.length === 1 && one.result === 'pass', JSON.stringify({ w: one.inputWarnings, r: one.remarks }).slice(0, 300));
    const fine = await action('evaluate_case', { testCase: 'Low risk' });
    check('evaluate_case of a good case has an empty list', Array.isArray(fine.inputWarnings) && fine.inputWarnings.length === 0 && fine.remarks === undefined);
    const applicant = { age: 34, 'monthly income': 5200, 'credit score': 668, employment: 'Employed' };
    const loan = { amount: 180000, rate: 0.041, months: 240 };
    const proposed = await action('propose_test_cases', { cases: [
      { name: 'A list in place of a structure', inputs: { 'Loan request': loan, Applicant: [34, 5200, 668, 'Employed'] }, expect: {} },
      { name: 'Text in place of a number', inputs: { 'Loan request': { ...loan, amount: 'much' }, Applicant: applicant } },
      { name: 'No loan request', inputs: { Applicant: applicant } },
      { name: 'An input that the model does not have', inputs: { 'Loan request': loan, Applicant: applicant, Customer: applicant } },
      { name: 'Good input', inputs: { 'Loan request': loan, Applicant: applicant } },
    ] });
    const by = name => proposed.cases?.find(c => c.name === name) ?? {};
    check('propose_test_cases has the count at the top, and each kind of warning in its case',
      Object.keys(proposed)[0] === 'casesWithWarnings' && proposed.casesWithWarnings === 4 && /^4 test cases have a warning/.test(proposed.warning ?? '')
      && /must have the fields/.test(by('A list in place of a structure').inputWarnings?.[0] ?? '')
      && /must be of type number/.test(by('Text in place of a number').inputWarnings?.[0] ?? '')
      && /"Loan request" has no value/.test(by('No loan request').inputWarnings?.[0] ?? '')
      && /"Customer" is not used/.test(by('An input that the model does not have').inputWarnings?.[0] ?? '')
      && by('Good input').inputWarnings === undefined && by('Good input').problems === undefined,
      JSON.stringify(proposed).slice(0, 700));
    check('the warnings of the test cases report no errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
