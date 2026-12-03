// The workbench for a host without Copilot, in a real browser. Called by smoke.mjs (ONLY=neutral runs this part alone).
// A host such as the desktop app tells the page `assistant: "mcp"` (or "none"). The page then has no request
// buttons, and the word "Copilot" shows nowhere: not in a text, not in a tooltip, not in a label for screen
// readers, and not in Help. A proposal of an assistant still shows, with Accept and Reject and neutral words.
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EMPTY_MODEL = '<?xml version="1.0" encoding="UTF-8"?>\n<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="empty" name="Empty" namespace="urn:dmn-workbench:empty"/>\n';

export async function neutralChecks({ browser, startServer, samples, port, check }) {
  for (const kind of ['mcp', 'none']) {
    const ws = await mkdtemp(join(tmpdir(), 'dmnwb-neutral-'));
    await cp(samples, join(ws, 'models'), { recursive: true });
    for (const name of ['fleet-insurance.dmn', 'fleet-insurance.tests.yaml']) await rm(join(ws, 'models', name), { force: true });
    await writeFile(join(ws, 'models', 'zz-empty.dmn'), EMPTY_MODEL);
    const url = `http://127.0.0.1:${port}/`;
    const server = await startServer(port, ['--assistant', kind], ws);
    const context = await browser.newContext({ viewport: { width: 1360, height: 1348 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const action = (name, body = {}) => post('dev/action/' + name, body);
    const count = sel => page.locator(sel).count();
    const text = sel => page.locator(sel).first().textContent();
    /** Every text, tooltip and label of the page (also of the parts that do not show now) that has the word. */
    const found = () => page.evaluate(() => {
      const out = [];
      const word = /copilot/i;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (word.test(node.nodeValue) && !node.parentElement.closest('script, style')) out.push('text: ' + node.nodeValue.trim().slice(0, 90));
      for (const el of document.querySelectorAll('*')) for (const name of ['aria-label', 'title', 'placeholder', 'alt', 'value', 'aria-description']) {
        const value = el.getAttribute(name);
        if (value && word.test(value)) out.push(`${name}: ${value.slice(0, 90)}`);
      }
      if (word.test(document.title)) out.push('page title: ' + document.title);
      return out;
    });
    const clean = async where => { const hits = await found(); check(`${kind}: no "Copilot" ${where}`, hits.length === 0, hits.slice(0, 6).join(' | ')); };
    const title = `assistant "${kind}"`;
    try {
      const info = await (await fetch(url + 'api/info')).json();
      check(`${title}: the host tells the page the kind of assistant`, info.assistant === kind, JSON.stringify(info));
      await page.goto(url);
      await page.waitForSelector('.cases tbody tr');
      check(`${kind}: the model loads and the tests run`, (await count('.node')) === 7 && (await count('.cases tbody tr')) > 3);
      check(`${kind}: the top bar has no request button`, (await count('.ask-btn')) === 0 && (await count('.topbar button:has-text("Run tests")')) === 1);
      await clean('in Split with nothing selected');

      // a decision table, a cell, the menu of a node and of a rule
      await page.click('[data-node="d_risk"] .shape');
      await page.waitForSelector('.dt-row');
      await page.click('.cell[data-r="0"][data-c="0"]');
      check(`${kind}: the toolbars have no assistant buttons`, (await count('.cp-btn')) === 0 && (await count('.cp-inline')) === 0 && (await count('.ask-here')) === 0, `${await count('.cp-btn')} ${await count('.cp-inline')} ${await count('.ask-here')}`);
      await clean('with a table and a cell selected');
      await page.click('[data-node="d_risk"] .shape', { button: 'right' });
      await page.waitForTimeout(250);
      check(`${kind}: the menu of a node has its plain entries and no assistant part`, (await count('.cp-menu [role="menuitem"]')) > 0 && (await count('.cp-section')) === 0, `${await count('.cp-menu [role="menuitem"]')} entries`);
      await clean('in the menu of a node');
      await page.keyboard.press('Escape');

      // the request key does nothing; Go to has no request commands
      await page.keyboard.press('Control+i');
      await page.waitForTimeout(250);
      check(`${kind}: Ctrl I opens no request window`, (await count('.ask-dialog')) === 0);
      await page.keyboard.press('Control+k');
      await page.waitForSelector('.goto input');
      await clean('in Go to');
      await page.fill('.goto input', 'ask');
      await page.waitForTimeout(200);
      await clean('in Go to after a search for "ask"');
      await page.keyboard.press('Escape');
      await page.keyboard.press('?');
      await page.waitForTimeout(250);
      await clean('in the sheet of the keyboard shortcuts');
      await page.keyboard.press('Escape');

      // a failed test case and a table with a gap
      const proposed = await action('propose_change', { title: 'A gap', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, part: 'input', column: 1, text: '>= 740' }] });
      await page.waitForSelector('.proposal', { timeout: 5000 }).catch(() => { throw new Error('The proposal did not show: ' + JSON.stringify(proposed).slice(0, 300)); });
      const bar = await text('.proposal');
      check(`${kind}: a proposal shows with neutral words, Accept and Reject`, /The assistant proposes: A gap\./.test(bar) && (await count('.proposal button:has-text("Accept")')) === 1 && (await count('.proposal button:has-text("Reject")')) === 1 && (await page.getAttribute('.proposal', 'aria-label')) === 'Proposal from an assistant', bar.slice(0, 120));
      await clean('while a proposal waits');
      await page.click('.proposal button:has-text("Accept")');
      await page.waitForTimeout(400);
      check(`${kind}: an accepted proposal changes the model`, (await page.getAttribute('[data-check]', 'data-check')) === 'problems', await text('[data-check]'));
      await page.click('[data-check]').catch(() => {});
      await page.waitForTimeout(250);
      await clean('with a gap in the table and failed test cases');

      // a proposal with a new node: the Map marks it
      await action('propose_change', { title: 'New decision', operations: [{ op: 'add_element', kind: 'decision', name: 'Extra check', typeRef: 'boolean', requires: ['Applicant'], expression: 'Applicant.age >= 18' }] });
      await page.waitForSelector('.proposal');
      await page.click('.views button:has-text("Map")');
      await page.waitForTimeout(300);
      const ghost = await page.evaluate(() => [...document.querySelectorAll('.node-label small')].map(el => el.textContent));
      check(`${kind}: a proposed node has a neutral mark on the Map`, ghost.includes('Proposal from an assistant'), JSON.stringify(ghost));
      await clean('on the Map with a proposed node');
      await page.click('.proposal button:has-text("Reject")');
      await page.waitForTimeout(300);

      // every view
      await page.click('.views button:has-text("Focus")');
      await page.waitForTimeout(300);
      await clean('in Focus');
      await page.click('.views button:has-text("Wizard")');
      await page.waitForTimeout(800);
      await clean('in the Wizard view');
      await page.click('.views button:has-text("Help")');
      await page.waitForSelector('.hp .hp-section');
      const sections = await page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].map(el => el.dataset.helpSection));
      check(`${kind}: Help has the section Assistants in place of the Copilot section`, sections.includes('assistant') && !sections.includes('copilot') && sections.length === 13, sections.join());
      await clean('in Help');

      // a model without a sidecar, and an empty model
      await page.keyboard.press('Control+s');
      await page.waitForTimeout(600);
      const other = await action('open_file', { path: 'models/order-price.dmn' });
      await page.waitForTimeout(600);
      check(`${kind}: another model opens`, !other.error && (await page.evaluate(() => window.__workbench.getState().filePath)) === 'models/order-price.dmn', JSON.stringify(other).slice(0, 200));
      await page.click('.views button:has-text("Wizard")');
      await page.waitForTimeout(600);
      await clean('in the Wizard view of a model with no sidecar');
      const opened = await action('open_file', { path: 'models/zz-empty.dmn' });
      await page.waitForTimeout(600);
      await page.click('.views button:has-text("Map")');
      await page.waitForTimeout(300);
      check(`${kind}: an empty model offers to add a node, and no request`, (await count('.map-empty')) === 1 && (await count('[data-action="build-model"]')) === 0, JSON.stringify(opened).slice(0, 200));
      await clean('on the Map of an empty model');
      await page.click('.views button:has-text("Focus")');
      await page.waitForTimeout(300);
      await clean('in Focus of an empty model');

      // a narrow panel
      await page.setViewportSize({ width: 570, height: 1348 });
      await page.waitForTimeout(400);
      await clean('in a narrow panel');
      check(`${kind}: no errors in the browser console`, errors.length === 0, errors.join(' | '));
    } finally {
      await context.close();
      server.kill();
      await rm(ws, { recursive: true, force: true }).catch(() => {});
    }
  }
}
