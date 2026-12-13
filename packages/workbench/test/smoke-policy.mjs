// Start from real examples and take the questions page offline before a person answers it.
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function policyChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-policy-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const recovery = 'disaster-recovery-plan';
  for (const suffix of ['.dmn', '.tests.yaml']) {
    await cp(join(samples, '../../../examples/aws-disaster-recovery', recovery + suffix), join(ws, 'models', recovery + suffix));
  }
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1380, height: 900 } });
  const owner = await browser.newContext({ offline: true, viewport: { width: 540, height: 820 } });
  const errors = [];
  const page = await context.newPage();
  const sheet = await owner.newPage();
  const shot = async (name, p = page) => {
    if (!process.env.SHOTS) return;
    await mkdir(process.env.SHOTS, { recursive: true });
    await p.screenshot({ path: join(process.env.SHOTS, 'policy-' + name + '.png') });
  };
  for (const p of [page, sheet]) {
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => errors.push(e.message));
  }
  sheet.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  const open = async (name) => {
    await fetch(url + 'dev/action/open_file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'models/' + name + '.dmn' }) });
    await page.waitForFunction(path => window.__workbench.getState().filePath === path, 'models/' + name + '.dmn');
  };
  const button = name => page.getByRole('button', { name, exact: true });
  const policy = async () => {
    await page.click('[data-coverage-open]');
    await button('Policy tools').click();
    await page.waitForSelector('.policy');
  };
  const get = () => page.evaluate(() => {
    const { tests, proposal, model, rev, savedRev } = window.__workbench.getState();
    return { count: tests.cases.length, proposal: proposal?.tests.cases.slice(tests.cases.length),
      table: model.drgElements.some(e => e.name === 'Delivery route'), dirty: rev !== savedRev };
  });
  const download = async (p, label, file) => {
    const [item] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: label }).click()]);
    await item.saveAs(join(ws, file));
    return item.suggestedFilename();
  };
  const finish = async (action) => {
    await page.locator('.review-dialog [aria-label="Close"]').click();
    await button(action).click();
  };
  try {
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await open('basket-check');
    await policy();
    await page.getByLabel('Decision or service').selectOption('Shipping');
    const confirm = page.locator('[data-questions] input[type=checkbox]').last();
    check('Sending needs confirmation and starts with five invented examples',
      await button('Download questions').isDisabled() && await page.locator('[data-questions] .policy-case').count() === 5);
    await confirm.check();
    await page.getByLabel('Title of question 1').fill('Small delivery </script>');
    // A text that looks like a number must not look like the number on the page.
    await page.locator('[data-questions] .policy-edit').getByLabel('product, row 1').fill('10');
    check('A change clears the confirmation', !await confirm.isChecked());
    await confirm.check();
    await shot('send');
    const name = await download(page, 'Download questions', 'questions.html');
    await sheet.goto(pathToFileURL(join(ws, 'questions.html')).href);
    const cases = sheet.locator('fieldset');
    await cases.first().waitFor();
    check('The offline page has no saved tests, logic or computed results', (await cases.count()) === 5 &&
      (await sheet.locator('legend').first().textContent()).includes('Small delivery </script>') &&
      !/Each line is small|Large basket|Lamp|25/.test(await sheet.locator('fieldset').first().innerText()));
    const facts = await cases.first().locator('dt, dd').allInnerTexts();
    const fact = (name) => facts[facts.indexOf(name) + 1];
    check('The offline page shows text that looks like a number in quotes, and a number without', fact('Basket[1].product') === '"10"'
      && fact('Basket[1].quantity') === '1', JSON.stringify(facts));
    await shot('offline', sheet);
    for (let i = 0; i < 5; i++) {
      if (i === 4) await cases.nth(i).getByLabel('Unclear').check();
      else await cases.nth(i).getByLabel('What should Shipping').fill(i === 0 ? '45' : '10');
    }
    await cases.first().locator('textarea').fill('Ask dispatch before changing the charge.');
    const first = cases.first().getByLabel('What should Shipping');
    await first.fill('[10,');
    await sheet.getByRole('button', { name: 'Save my answers' }).click();
    check('the offline page helps the owner correct an unfinished list before returning the answers',
      (await sheet.locator('[role=status]').innerText()).includes('JSON') &&
      await first.evaluate(el => el === document.activeElement) &&
      await cases.nth(1).getByLabel('What should Shipping').inputValue() === '10');
    await first.fill('45');
    const answerName = await download(sheet, 'Save my answers', 'answers.json');
    check('The same question number is in both file names', name.slice(10, 22) === answerName.slice(8, 20));
    await button('Read answers').click();
    const file = page.getByLabel('Answer file');
    await file.setInputFiles(join(ws, 'answers.json'));
    await page.waitForSelector('[data-state=New]');
    check('The owner can decline a question', await page.locator('[data-state=Unclear] input').isDisabled());
    await page.locator('[data-state=New] input').first().check();
    await shot('returns');
    await button('Review selected tests').click();
    const pending = await get();
    check('Only the selected independent answer goes into review', pending.count === 3 && !pending.dirty &&
      pending.proposal?.length === 1 && pending.proposal[0].expect.Shipping === 45 && pending.proposal[0].description.includes('Ask dispatch'));
    await finish('Reject');
    await policy();
    await button('Read answers').click();
    await file.setInputFiles(join(ws, 'answers.json'));
    await page.waitForSelector('[data-state=New]');
    const other = JSON.parse(await readFile(join(ws, 'answers.json'), 'utf8'));
    other.answers[0].text = '30';
    await page.getByText('Paste JSON', { exact: true }).click();
    await page.getByLabel('Returned JSON').fill(JSON.stringify(other));
    await page.locator('[data-answers]').getByRole('button', { name: 'Read answers' }).click();
    await page.waitForSelector('[data-state=Conflict]');
    check('Two owners in conflict cannot overwrite a test', await page.locator('[data-state=Conflict] input:disabled').count() === 2);
    check('Each reply names the other amount', (await page.locator('[data-state=Conflict]').first().innerText()).includes('Return 2 · 30') &&
      (await page.locator('[data-state=Conflict]').last().innerText()).includes('Return 1 · 45'));
    // A return for another version of the logic and of Workbench: stale, with the version as a note.
    await page.locator('[data-answers]').getByRole('button', { name: 'Clear returns' }).click();
    const stale = JSON.parse(await readFile(join(ws, 'answers.json'), 'utf8'));
    stale.packet.model = 'a'.repeat(64);
    stale.packet.engine = '1.0.0';
    stale.id = createHash('sha256').update(JSON.stringify(stale.packet)).digest('hex');
    if (!await page.getByLabel('Returned JSON').isVisible()) await page.getByText('Paste JSON', { exact: true }).click();
    await page.getByLabel('Returned JSON').fill(JSON.stringify(stale));
    await page.locator('[data-answers]').getByRole('button', { name: 'Read answers' }).click();
    await page.waitForSelector('[data-state=Stale]');
    const staleBox = page.locator('[data-state=Stale] input').first();
    check('A stale answer waits for an explicit check and names the other version',
      await staleBox.isDisabled() && (await page.locator('[data-engine-note]').first().innerText()).includes('1.0.0'));
    await page.locator('[data-check-stale] input').check();
    await staleBox.check();
    await button('Review selected tests').click();
    const fromStale = await get();
    check('A checked stale answer that still runs goes into review', fromStale.proposal?.length === 1 && fromStale.proposal[0].expect.Shipping === 45,
      JSON.stringify(fromStale.proposal));
    await finish('Reject');
    await policy();
    await button('Teach a table').click();
    check('Teach shows the one difference and the two gaps',
      (await page.locator('[data-contrast]').innerText()).includes('Express delivery') && (await page.locator('.policy-missing').innerText()).includes('2 of 4'));
    await page.getByLabel('Example 2 · Express delivery').selectOption('0');
    check('Contradictions stop the table', await button('Review table and tests').isDisabled() && (await page.locator('[data-teach] [role=alert]').innerText()).includes('Which fact'));
    await page.getByLabel('Example 2 · Express delivery').selectOption('1');
    await shot('teach');
    await page.setViewportSize({ width: 570, height: 780 });
    check('Only the examples table scrolls sideways in a narrow host', await page.locator('.policy .dialog-body').evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    check('The rule label fits on one line', await page.locator('[data-teach-examples] thead th').first().evaluate(th => {
      const range = document.createRange();
      range.selectNodeContents(th);
      return range.getClientRects().length === 1;
    }));
    await shot('teach-narrow');
    await page.setViewportSize({ width: 1380, height: 900 });
    await button('Review table and tests').click();
    const before = await get();
    check('A table and tests start as one proposal', !before.table && before.count === 3 && before.proposal?.length === 2);
    await finish('Accept');
    const after = await get();
    check('The new table and both tests are in the editor', after.table && after.count === 5 && after.dirty);
    await page.keyboard.press('Control+z');
    const undone = await get();
    check('One undo removes the decision, inputs and both tests', !undone.table && undone.count === 3 && !undone.dirty);

    await open(recovery);
    await policy();
    await button('Follow a clause').click();
    const list = page.getByLabel('Document and clause');
    const option = await list.locator('option').filter({ hasText: 'REL13-BP02' }).first().getAttribute('value');
    await list.selectOption(option);
    await page.getByLabel('Revised paragraph').fill('Review the recovery objective with the service owner.');
    const impact = await page.locator('[data-impact]').innerText();
    check('One source shows its rules and example cases', impact.includes('rule 2') && await page.locator('[data-clause-impact] .policy-case').count() > 0);
    await shot('clause');
    await page.getByLabel('Expected under the revised wording').fill('Pilot light');
    await button('Review a test for this reading').click();
    const reading = await get();
    check('A revised reading is a proposed test only', reading.proposal?.length === 1 &&
      reading.proposal[0].description.includes('Review the recovery objective') && !reading.dirty);
    await finish('Reject');
    check('Policy tools and the offline page report no browser errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    await shot('stopped');
    await shot('sheet-stopped', sheet);
    throw new Error(String(e) + ' ' + errors.join(' | '));
  } finally {
    await owner.close();
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
