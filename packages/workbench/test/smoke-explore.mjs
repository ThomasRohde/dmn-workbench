// Called from the coverage job. Work only in a copy of the samples.
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function exploreChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-explore-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const recovery = 'disaster-recovery-plan';
  for (const suffix of ['.dmn', '.tests.yaml']) {
    await cp(join(samples, '../../../examples/aws-disaster-recovery', recovery + suffix), join(ws, 'models', recovery + suffix));
  }
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1380, height: 900 } });
  const errors = [];
  const page = await context.newPage();
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    await mkdir(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.SHOTS, 'explore-' + name + '.png') });
  };
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.push(e.message));
  const open = async (name) => {
    await fetch(url + 'dev/action/open_file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'models/' + name + '.dmn' }) });
    await page.waitForFunction(path => window.__workbench.getState().filePath === path, 'models/' + name + '.dmn');
  };
  const button = name => page.getByRole('button', { name, exact: true });
  const get = () => page.evaluate(() => {
    const { tests, proposal, rev, savedRev } = window.__workbench.getState();
    return { count: tests.cases.length, proposal: proposal?.tests.cases.slice(tests.cases.length), dirty: rev !== savedRev };
  });
  const close = async () => page.locator('.explore [aria-label="Close"]').click();
  try {
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await open('basket-check');
    const original = await get();
    await page.click('[data-case="2"] .c-name');
    await page.click('[data-explore]');
    await page.click('[data-split]');
    const step = page.locator('[data-step="Each line is small"]');
    const scores = await page.locator('.exp-score strong').allTextContents();
    check('Explore splits the line and explains both charges', scores.join() === '25,10' && (await step.innerText()).includes('line.quantity <= 10'), scores.join());
    await shot('split');
    await page.locator('.exp-find summary').click();
    await button('Search range').click();
    const counts = await page.locator('[data-search-result]').innerText();
    check('Explore finds the first of all 55 differences', counts.includes('11 → 1 + 10') && counts.includes('1225 tried') && counts.includes('55 changed'), counts);
    check('the split control and the trial label use the displayed 11, while the saved case still has 12',
      (await page.locator('[data-split]').innerText()) === 'Split into 1 + 10' &&
      (await page.locator('.exp-scores .cap').first().innerText()).includes('11'));
    const top = await page.locator('.exp-score strong').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
    check('the two charges line up when one heading wraps', top.length === 2 && Math.abs(top[0] - top[1]) < 1);
    await shot('first');
    await step.locator('button').click();
    check('Focus explains the pinned comparison', (await page.locator('[data-focus-comparison]').innerText()).includes('line.quantity <= 10'));
    await button('Return to Explore').click();
    check('returning to the pinned trial keeps the first part', await page.getByLabel('First part').inputValue() === '1');
    await page.getByLabel('First part').fill('2');
    await page.click('[data-split]');
    const trialCommand = await page.locator('.exp-command code').textContent();
    check('another split uses eleven and the command reproduces both changes',
      trialCommand.includes('--set "Basket[1].quantity=11" --split "Basket[1].quantity=2+9"') &&
      (await page.locator('.exp-scores').innerText()).includes('2 + 9'), trialCommand);
    await page.getByLabel('First part').fill('1');
    await page.click('[data-split]');
    await button('Pin on Map').click();
    await page.waitForSelector('[data-node="d_shipping"][data-compared=changed]');
    check('Map marks the changed shipping result', (await page.locator('[data-node="d_shipping"] .chip').first().textContent()).includes('25 → 10'));
    await shot('map');
    const pinned = page.locator('[data-comparison]');
    check('The case, input and two values stay visible on the Map', (await pinned.innerText()).includes('Basket[1].quantity · 11 → 1'));
    await button('Present').click();
    await button('Start').click();
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('[data-walk-step="3"]');
    check('The presentation takes the two pinned runs', await page.locator('.walk-pair .walk-result').count() === 2);
    await shot('present');
    await page.keyboard.press('Escape');
    check('Closing the presentation keeps the comparison', await pinned.isVisible());
    await button('Unpin').click();
    check('A temporary run changes neither the tests nor the model', JSON.stringify(original) === JSON.stringify(await get()));

    await page.click('[data-explore]');
    check('the next run starts from the saved 12', await page.locator('[data-split]').innerText() === 'Split into 6 + 6');
    await page.locator('.exp-find summary').click();
    await button('Search range').click();
    await button('Reset the copy').click();
    check('reset restores the saved quantity and clears the range command',
      await page.locator('[data-split]').innerText() === 'Split into 6 + 6' &&
      (await page.locator('.exp-command code').textContent()).startsWith('dmn explain '));
    await page.click('[data-split]');
    await page.locator('.exp-expect summary').click();
    await page.getByLabel('Expected Shipping for case 1').fill('25');
    await page.getByLabel('Expected Shipping for case 2').fill('25');
    await button('Review both tests').click();
    await page.waitForSelector('.review-dialog');
    const pair = await get();
    const preview = await page.locator('[data-review="examples"]').innerText();
    check('Review shows the failing expectation and the actual charge', preview.includes('Fail') && preview.includes('Shipping gave 10'), preview);
    check('Both expectations come from the author and wait for acceptance', pair.count === 3 && !pair.dirty && pair.proposal?.length === 2 && pair.proposal[1].expect.Shipping === 25);
    await page.locator('.review-dialog [aria-label="Close"]').click();
    await button('Reject').click();

    await page.click('[data-explore]');
    await button('Replay').click();
    const xml = await readFile(join(ws, 'models/basket-check.dmn'), 'utf8');
    const sha256 = createHash('sha256').update(xml.replace(/\r\n?/g, '\n')).digest('hex');
    const record = { type: 'dmn-decision-record', recordVersion: 1, model: { sha256 }, engine: 'earlier',
      decision: 'Shipping', status: 'decided', inputs: { Basket: [{ product: 'Cup', price: 4, quantity: 12 }] }, result: { Shipping: 10 }, time: new Date().toISOString() };
    await page.locator('.explore textarea').fill(JSON.stringify(record));
    await page.getByLabel('Original model').selectOption('models/basket-check.dmn');
    await button('Replay decision').click();
    const replay = await page.locator('[data-replay-result]').innerText();
    check('Replay shows the original, the changed answer and the missing clock', replay.includes('Original model') && replay.includes('Different answer') && replay.includes('no evaluation clock') && !replay.includes('model file changed'), replay.slice(0, 500));
    await shot('replay');
    await close();

    await open(recovery);
    await page.click('[data-explore]');
    await page.getByLabel('Decision or service').selectOption('Recovery strategy');
    await page.getByText('Edit the copy and lock inputs', { exact: true }).click();
    await page.locator('.exp-input').getByLabel('RTO minutes').first().fill('240');
    await page.waitForSelector('[data-step="RTO strategy"][data-changed=yes]');
    check('The RTO step can change while the result stays the same', (await page.locator('[data-explore-result]').innerText()) === 'Same result' && (await page.locator('[data-step="RTO strategy"]').innerText()).includes('Backup and restore'));
    await close();

    await open('basket-check');
    await page.click('[data-coverage-open]');
    await button('Challenge my tests').click();
    await button('Check number limits').click();
    const question = page.locator('[data-question]').first();
    check('The question hides the two charges until the user answers', (await question.innerText()).includes('What should Shipping be?') && !await question.locator('[data-revealed]').count());
    await question.getByLabel('Your expectation').fill('10');
    await button('Show both answers').click();
    await shot('challenge');
    await button('Review this test').click();
    await page.locator('.review-dialog [aria-label="Close"]').click();
    await button('Accept').click();
    check('Accept adds the independent test without a file write', (await get()).count === 4 && (await get()).dirty);
    await page.click('[data-explore]');
    check('Copy command is unavailable for unsaved tests', (await page.locator('.explore').innerText()).includes('terminal reads the files on disk') && !await page.locator('.exp-command').count());
    await button('Challenge my tests').click();
    await button('Check number limits').click();
    await page.waitForSelector('.explore [role=status]');
    check('The accepted example catches the change', !await page.locator('[data-question]').count());
    await page.setViewportSize({ width: 570, height: 780 });
    await button('Try a case').click();
    await shot('narrow');
    check('Explore fits a narrow host', await page.locator('.explore .dialog-body').evaluate(el => el.scrollWidth <= el.clientWidth + 2));
    await close();
    check('The test rail actions fit a narrow host', await page.locator('.rail-head button').evaluateAll(buttons =>
      buttons.every(b => b.getBoundingClientRect().right <= innerWidth + 1)));
    check('Explore reports no browser errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    await shot('stopped');
    throw new Error(String(e) + ' ' + errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
