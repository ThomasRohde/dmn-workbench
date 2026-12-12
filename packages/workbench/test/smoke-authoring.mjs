// Authoring checks use temporary models. Clipboard events below keep the system clipboard intact.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function authoringChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-authoring-'));
  const models = join(ws, 'models');
  await cp(samples, models, { recursive: true });
  const loan = await readFile(join(samples, 'loan-pre-approval.dmn'), 'utf8');
  const bands = Array.from({ length: 160 }, (_, i) =>
    `<rule id="range_${i}"><description>Band ${i + 1}</description>
    <inputEntry><text>${i}</text></inputEntry><inputEntry><text>-</text></inputEntry>
    <outputEntry><text>"Medium"</text></outputEntry><annotationEntry><text>Check</text></annotationEntry></rule>`).join('\n');
  await writeFile(join(models, 'wide.dmn'), loan.replace(/<rule id="r1">[\s\S]+?<\/decisionTable>/, bands + '</decisionTable>'));
  const basket = Array.from({ length: 40 }, (_, i) => ({ product: 'Cup ' + (i + 1), quantity: 2, price: 64 }));
  const expected = basket.map((r, i) => i === 31 ? { ...r, price: 65 } : i === 39 ? { ...r, quantity: 3 } : r);
  await writeFile(join(models, 'basket-check.tests.yaml'), `cases:
  - name: A long list
    inputs:
      Basket: ${JSON.stringify(basket)}
    expect:
      Large lines: ${JSON.stringify(expected)}
`);
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1360, height: 980 } });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.push(e.message));
  const shot = async name => {
    if (!process.env.SHOTS) return;
    await mkdir(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.SHOTS, 'authoring-' + name + '.png') });
  };
  const open = async name => {
    await fetch(url + 'dev/action/open_file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'models/' + name + '.dmn' }) });
    await page.waitForFunction(path => window.__workbench.getState().filePath === path, 'models/' + name + '.dmn');
  };
  const button = name => page.getByRole('button', { name, exact: true });
  const grid = page.locator('.dt').first();
  const transfer = async (type, text) => grid.evaluate((el, { type, text }) => {
    const clipboardData = new DataTransfer();
    if (text !== undefined) clipboardData.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  }, { type, text });
  const at = (r, c) => grid.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
  const risk = () => page.evaluate(() => {
    const s = window.__workbench.getState();
    return { table: s.model.drgElements.find(d => d.id === 'd_risk').expression, rev: s.rev, undo: s.undo.length };
  });
  const layout = { width: 1360, height: 980 };
  try {
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await open('loan-pre-approval');
    await page.keyboard.press('Alt+3');
    await page.click('[data-node="d_risk"] .shape');
    await at(0, 0).click();
    const original = await risk();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    check('Shift and arrows select four cells', await grid.locator('[data-range]').count() === 4);
    check('Copy uses tabs and one line per rule', await transfer('copy') === '>= 720\t-\n[620..720)\t>= 25');
    const changed = '>= 740\t-\r\n[620..740)\t>= 18\r\n';
    await transfer('paste', changed);
    await page.waitForSelector('[data-paste-preview]');
    check('The preview shows only the changed cells and leaves the table alone',
      await page.locator('[data-paste-preview] tbody tr').count() === 3 && JSON.stringify(original) === JSON.stringify(await risk()));
    await shot('paste');
    await button('Cancel').click();
    check('Cancelling a paste has no effect', JSON.stringify(original) === JSON.stringify(await risk()));
    await transfer('paste', changed);
    await button('Paste changes').click();
    const pasted = await risk();
    check('A rectangular paste takes one undo step', pasted.undo === original.undo + 1 && pasted.table.rules[1].inputEntries[1].text === '>= 18');
    await page.keyboard.press('Control+z');
    check('Undo restores every rule and id', JSON.stringify(original.table) === JSON.stringify((await risk()).table));
    await at(1, 2).click();
    await at(0, 1).click({ modifiers: ['Shift'] });
    check('A backwards selection copies quoted FEEL strings', (await transfer('copy')).includes('"""Low"""'));
    await page.keyboard.press('Escape');
    await at(1, 1).click();
    await transfer('paste', '>= 31');
    check('Single cell paste still edits directly', (await risk()).table.rules[1].inputEntries[1].text === '>= 31');
    await page.keyboard.press('Control+z');
    const before = (await risk()).undo;
    await at(0, 3).click();
    await transfer('paste', '"Section\t4"');
    const noted = (await risk()).table.rules[0].annotationEntries[0];
    const copied = await transfer('copy');
    await transfer('paste', copied);
    check('One copied note with a tab pastes back as the same note', noted === 'Section\t4' && copied === '"Section\t4"'
      && (await risk()).table.rules[0].annotationEntries[0] === 'Section\t4' && !(await page.locator('[data-paste-preview]').count()),
      JSON.stringify({ noted, copied }));
    for (let n = (await risk()).undo; n > before; n--) await page.keyboard.press('Control+z');

    await open('wide');
    await page.keyboard.press('Alt+3');
    await page.click('[data-node="d_risk"] .shape');
    await page.waitForSelector('.dt.big');
    await at(1, 1).click();
    await page.setViewportSize({ width: 1060, height: 920 });
    await page.keyboard.press('PageDown');
    await at(159, 1).waitFor();
    await page.locator('.dt-scroll').first().evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await page.waitForFunction(() => document.querySelector('.dt.big')?.style.getPropertyValue('--pin-head') !== '0px');
    const visible = await grid.evaluate(el => {
      const pane = el.closest('.focus').getBoundingClientRect();
      const last = el.querySelector('.dt-row.current .idx');
      const heading = el.querySelector('.dt-corner').getBoundingClientRect();
      const box = last.getBoundingClientRect();
      return { top: pane.top, left: el.parentElement.getBoundingClientRect().left, pinnedTop: heading.top,
        name: last.textContent, nameLeft: box.left, end: pane.bottom, rowTop: box.top, headingEnd: heading.bottom, horizontal: el.parentElement.scrollLeft };
    });
    check('Column heads and rule names stay in view when both axes scroll', visible.horizontal > 0 &&
      Math.abs(visible.top - visible.pinnedTop) < 3 && Math.abs(visible.left - visible.nameLeft) < 3 &&
      visible.name.includes('Band 160') && visible.rowTop < visible.end && visible.rowTop >= visible.headingEnd, JSON.stringify(visible));
    await shot('large');
    await page.setViewportSize(layout);

    await open('basket-check');
    await page.locator('[data-case="0"] [data-first-difference]').click();
    const location = page.locator('.vv-location');
    const detail = await location.innerText();
    check('The first difference is the price in row 32', /Row 32, Price/i.test(detail) && /64/.test(detail) && /65/.test(detail), detail);
    const marks = page.locator('.vv-failed .v-diff');
    check('Both long lists scroll to the changed price', await marks.count() === 2 && await marks.evaluateAll(items =>
      items.every(item => { const r = item.getBoundingClientRect(), box = item.closest('section').getBoundingClientRect();
        return r.top >= box.top && r.bottom <= box.bottom + 1; })));
    await shot('difference');
    const orders = await page.locator('.vv-failed .v-table thead').allTextContents();
    check('The two tables show common fields in the same order', orders.length === 2 && orders[0] === orders[1], orders.join(' / '));
    await button('Next difference').click();
    check('Next difference goes to the last row', /Row 40, Quantity/i.test(await location.innerText()));
    await button('Full comparison').click();
    check('The full viewer still shows every difference', await page.locator('.vv-diffs li').count() === 2);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.value-viewer', { state: 'detached' });

    const layouts = async () => {
      await page.click('[data-layout-menu]');
      await page.click('[data-layout-saved]');
    };
    const keep = async name => {
      await page.getByLabel('Layout name').fill(name);
      await button('Save current layout').click();
      await page.locator('.saved-layout').filter({ hasText: name }).waitFor();
    };
    await page.keyboard.press('Alt+2');
    await layouts();
    await keep('Rule review');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+6');
    await page.waitForSelector('.tile-focus');
    await page.click('[data-layout-menu]');
    await page.click('[data-tile-view="tests"]');
    await page.click('[data-layout-saved]');
    await keep('Two views');
    await shot('layouts');
    const use = async name => page.locator('.saved-layout').filter({ hasText: name }).getByText('Use layout').click();
    await use('Rule review');
    await page.waitForSelector('.view-focus .workspace');
    check('A named single view restores Focus with the same model', await page.evaluate(() => window.__workbench.getState().filePath === 'models/basket-check.dmn'));
    await page.reload();
    await page.waitForSelector('.view-focus .workspace');
    await layouts();
    await use('Two views');
    await page.waitForSelector('.tile-map');
    check('Named tiles survive a reload and restore the open views', await page.locator('.tile-focus').count() === 1 && await page.locator('.tile-tests').count() === 0);
    await page.click('[data-layout-menu]');
    await page.click('[data-layout-reset]');
    await page.waitForSelector('.tile-tests');
    await layouts();
    await use('Two views');
    await page.waitForSelector('.tile-tests', { state: 'detached' });
    await layouts();
    await page.locator('.saved-layout').filter({ hasText: 'Two views' }).getByText('Remove').click();
    await button('Remove layout').click();
    check('Removing one saved layout keeps the other', await page.locator('.saved-layout').count() === 1 && (await page.locator('.saved-layout').innerText()).includes('Rule review'));
    await page.keyboard.press('Escape');
    const unchanged = () => page.evaluate(() => {
      const { rev, filePath, caseIndex, tests } = window.__workbench.getState();
      return JSON.stringify([rev, filePath, caseIndex, tests]);
    });
    const prior = await unchanged();
    await page.click('[data-layout-menu]');
    await page.click('[data-present]');
    await page.getByLabel('Decision or service').selectOption('Shipping');
    await button('Start').click();
    check('Present a case shows the selected facts', (await page.locator('.walk-result').innerText()).includes('Cup 40'));
    for (let n = 0; n < 8 && !await button('Finish').count(); n++) await page.keyboard.press('ArrowRight');
    check('The presentation ends with a named answer', /Shipping/i.test(await page.locator('.walk-result').innerText()));
    await button('Finish').click();
    await page.click('[data-layout-menu]');
    await page.click('[data-lesson]');
    await shot('lesson');
    await button('Split the order').click();
    await button('See the answer').click();
    const value = () => page.locator('.walk-result strong').allTextContents();
    check('The lesson runs the real split order', (await value()).join() === 'Shipping · 25,Shipping · 10');
    await button('Back').click();
    await page.locator('.lesson-split input').press('Home');
    await button('See the answer').click();
    check('A split of 1 and 11 changes the lesson', (await value()).join() === 'Shipping · 25,Shipping · 25');
    await button('Find the limit').click();
    await button('Find the first split').click();
    const evidence = await page.locator('.walk-result').innerText();
    check('The lesson searches every split', evidence.includes('1225 splits') && evidence.includes('55 changed') && evidence.includes('1 + 10'), evidence);
    await button('Make two tests').click();
    await page.getByLabel('Twelve cups').fill('25');
    await page.getByLabel('1 and 11 cups').fill('10');
    await page.locator('.walk summary').click();
    check('The tests keep the learner’s answers even when one fails', /Fail/.test(await page.locator('.walk-result').innerText()) &&
      /Shipping: 10/.test(await page.locator('.walk pre').innerText()));
    await button('Finish').click();
    check('The lesson and presentation leave the editor intact', await unchanged() === prior);
    check('The authoring controls report no browser errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    await shot('stopped');
    throw new Error(String(e) + ' ' + errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
