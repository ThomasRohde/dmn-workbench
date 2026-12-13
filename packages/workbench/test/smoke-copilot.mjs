// The Copilot part of the smoke test (see smoke.mjs, which runs it). ONLY=copilot runs this part alone.
// The dev server has no Copilot: a request from the page is kept (GET /dev/asks), and the test answers it as the
// agent would (POST /dev/action/propose_change with the requestRef of the request, then POST /dev/answer).
// For each place it checks, in a real browser: the Copilot actions are there, the menu opens with the mouse and
// with the keyboard, the request has the right context, and a proposal shows, can be accepted and can be undone.
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export async function copilotChecks({ page, check, action, post, shot, ws, URL, count, text }) {
  // own copies of the samples, so that the other parts of the smoke test do not change what this part sees
  for (const [from, to] of [['loan-pre-approval.dmn', 'cp-loan.dmn'], ['loan-pre-approval.tests.yaml', 'cp-loan.tests.yaml'], ['loan-pre-approval.wizard.yaml', 'cp-loan.wizard.yaml'], ['order-price.dmn', 'cp-order.dmn'], ['order-price.tests.yaml', 'cp-order.tests.yaml']]) {
    await copyFile(resolve(here, '../samples', from), join(ws, 'models', to));
  }
  // the sidecar names its model file
  await writeFile(join(ws, 'models', 'cp-loan.wizard.yaml'), (await readFile(join(ws, 'models', 'cp-loan.wizard.yaml'), 'utf8')).replaceAll('loan-pre-approval.dmn', 'cp-loan.dmn'));
  const st = () => page.evaluate(() => {
    const s = window.__workbench.getState();
    const table = id => { const e = s.model?.drgElements.find(x => x.id === id)?.expression; return e?.kind === 'decisionTable' ? e.rules.map(r => [...r.inputEntries.map(c => c.text), '=>', ...r.outputEntries.map(c => c.text)].join(' | ')) : null; };
    return {
      file: s.filePath, dirty: s.rev !== s.savedRev, undo: s.undo.length, proposal: s.proposal?.title ?? null, options: s.proposalOptions.length, source: s.proposal?.source ?? null,
      risk: table('d_risk'), rate: table('d_rate'), names: s.model?.drgElements.map(e => e.name) ?? [], failed: s.results.filter(r => r.pass === false).length,
      expr: s.model?.drgElements.find(x => x.id === 'd_affordability')?.expression?.text, types: JSON.stringify(s.model?.itemDefinitions.map(d => [d.name, d.allowedValues?.text])), sidecar: s.sidecar, selected: s.selectedIds, caseIndex: s.caseIndex,
    };
  });
  const open = async file => {
    if ((await st()).dirty) { await page.keyboard.press('Control+s'); await page.waitForFunction(() => { const s = window.__workbench.getState(); return s.rev === s.savedRev; }); }
    const r = await action('open_file', { path: 'models/' + file });
    if (r.error) throw new Error('open ' + file + ': ' + r.error);
    await page.waitForFunction(f => window.__workbench.getState().filePath?.endsWith(f) && window.__workbench.getState().results.length > 0, file);
  };
  const asks = async () => (await (await fetch(URL + 'dev/asks')).json()).asks;
  const closePanel = async () => { if (await count('.answer')) await page.click('.answer button[aria-label="Close the Copilot panel"]'); };
  /** The ids of the Copilot actions in the open menu, with the ones under "More". */
  const menuActions = async () => {
    await page.waitForSelector('.cp-menu');
    // on a slow machine the menu can show before its items
    await page.waitForSelector('.cp-menu .cp-item', { timeout: 3000 }).catch(() => {});
    if (await count('.cp-menu .cp-more')) await page.click('.cp-menu .cp-more');
    return page.$$eval('.cp-menu .cp-item', els => els.map(e => e.dataset.action));
  };
  const closeMenu = async () => { await page.keyboard.press('Escape'); await page.waitForSelector('.cp-menu', { state: 'detached' }); };
  /** Wait for the request that the page sends next, and give its text. `run` does the click or the key. */
  const sent = async run => {
    const before = (await asks()).length;
    await run();
    let list = [];
    for (let i = 0; i < 50 && (list = await asks()).length <= before; i++) await page.waitForTimeout(100);
    if (list.length <= before) throw new Error('no request was sent');
    await page.waitForSelector('.answer');
    return list[list.length - 1];
  };
  const pick = id => sent(async () => { await menuActions(); await page.click(`.cp-menu .cp-item[data-action="${id}"]`); });
  const refOf = ask => /requestRef "(r\w+)"/.exec(ask.prompt)?.[1];
  /** Answer a request as the agent would: a proposal with the requestRef of the request, then a text. */
  const answer = async (ask, proposal, say = 'Here is the change.') => {
    const r = await action('propose_change', { ...proposal, requestRef: refOf(ask) });
    await post('dev/answer', { id: ask.id, text: say });
    await page.waitForSelector('.proposal');
    return r;
  };
  const accept = async () => { await page.click('.proposal button:text-is("Accept")'); await page.waitForSelector('.proposal', { state: 'detached' }); await page.waitForTimeout(200); };
  const undo = async () => { await page.evaluate(() => document.activeElement?.blur?.()); await page.click('.topbar button[aria-label="Undo"]'); await page.waitForTimeout(250); };
  /** A screenshot at the size of the window as it is now. A change of the size would close an open menu. */
  const snap = async name => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, name + '.png') }); };
  const rightClick = sel => page.click(sel, { button: 'right' });

  // ================================================================ Map: node menu, toolbar, keyboard
  await open('cp-loan.dmn');
  check('Ask Copilot shows the Copilot icon of GitHub', await count('.ask-btn [data-assistant-icon="Copilot"] path') === 2);
  await page.click('.views button:has-text("Split")');
  await rightClick('[data-node="d_risk"] .shape');
  let acts = await menuActions();
  check('right-click on a decision opens a menu with Rename, Delete and the Copilot actions', (await count('.cp-menu [data-item="rename"]')) === 1 && (await count('.cp-menu [data-item="delete"]')) === 1 && ['explain', 'write-logic', 'tests-limits', 'gaps', 'simplify-table', 'split-decision', 'convert-logic'].every(a => acts.includes(a)), acts.join(','));
  check('every Copilot entry has a tooltip that says what it sends', /Copilot gets this element as text.*Nothing changes/.test(await page.getAttribute('.cp-menu [data-action="explain"]', 'title')));
  await closeMenu();
  await rightClick('[data-node="d_risk"] .shape');
  await page.waitForSelector('.cp-menu');
  check('the menu shows a few Copilot actions first and the rest under "More"', (await count('.cp-menu .cp-item')) === 3 && (await count('.cp-menu .cp-more')) === 1 && /Copilot/.test(await text('.cp-section-head')), String(await count('.cp-menu .cp-item')));
  await shot('20-copilot-node-menu');
  await closeMenu();

  // keyboard: Shift F10 on the node, arrows, Enter
  await page.focus('[data-node="d_risk"]');
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('.cp-menu');
  check('Shift F10 on a node opens the same menu, with the focus on its first entry', (await page.evaluate(() => document.activeElement?.dataset.item)) === 'open');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  check('the arrow keys reach the Copilot entries', (await page.evaluate(() => document.activeElement?.dataset.action)) === 'explain');
  let ask = await sent(() => page.keyboard.press('Enter'));
  check('"Explain" from the node menu sends the element, its table, the case and "explain only"', /^Explain "Credit risk category"/.test(ask.prompt) && /This request is about:\nThe decision "Credit risk category"/.test(ask.prompt) && /Decision table, hit policy UNIQUE/.test(ask.prompt) && /Selected test case:/.test(ask.prompt) && /Do not propose a change for this request/.test(ask.prompt) && !refOf(ask), ask.prompt.slice(0, 300));
  check('the answer panel says what the request was about', /About decision “Credit risk category”/.test(await text('.answer [data-about]')) && ask.title === 'Explain this decision', await text('.answer-body'));
  await post('dev/answer', { id: ask.id, text: 'It sorts applicants by **credit score**.' });
  await page.waitForSelector('.answer[data-status="answered"]');
  await page.click('.cp-ask-source button.link');
  check('an answered request can still show the text that went to Copilot', /^Explain "Credit risk category"/.test(await text('.cp-ask-source .ask-pre')));
  await closePanel();

  // Both commands are present after a reply. Selecting policy answers must leave the reply intact.
  await page.keyboard.press('Control+k');
  await page.fill('.goto-input', 'answers');
  const choices = await page.locator('.goto-list .goto-label').allTextContents();
  check('Go to distinguishes policy answers from a Copilot reply', choices.includes('Read policy answers') && choices.includes('Show the answers from Copilot'), choices.join());
  await page.fill('.goto-input', 'Read policy answers');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.policy [data-answers]');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.fill('.goto-input', 'Show the answers from Copilot');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.answer[data-status="answered"]');
  check('the original answer still opens from Go to', (await text('.answer-body')).includes('credit score'));
  await closePanel();

  // the toolbar of the selected node, an action that needs a text, the preview, a proposal, accept, undo
  await page.click('[data-node="d_risk"] .shape');
  await page.click('.node-actions .cp-btn');
  await menuActions();
  await page.click('.cp-menu .cp-item[data-action="write-logic"]');
  await page.waitForSelector('.cp-dialog');
  check('an action that needs a description opens a box for it, and cannot go without the text', (await count('.cp-dialog #cp-typed')) === 1 && (await page.isDisabled('.cp-dialog .btn.primary')) && /Proposal/.test(await text('.cp-dialog .cp-pill')));
  await page.fill('#cp-typed', 'High below 600, otherwise Low.');
  await page.click('.cp-dialog .ask-context button.link');
  check('"Show the text for Copilot" shows the whole request with the description', /"""\nHigh below 600, otherwise Low\.\n"""/.test(await text('.cp-dialog .ask-pre')) && /How to answer this request/.test(await text('.cp-dialog .ask-pre')));
  await shot('21-copilot-request-box');
  ask = await sent(() => page.keyboard.press('Control+Enter'));
  check('the request carries a name for the answer (requestRef)', !!refOf(ask) && /Write the logic of "Credit risk category" from the description below/.test(ask.prompt), ask.prompt.slice(0, 200));
  let before = await st();
  await answer(ask, { title: 'New first rule', description: 'Rule 1 gives Low.', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, part: 'output', text: '"Low"' }, { op: 'set_cell', decision: 'Credit risk category', rule: 2, column: 1, part: 'output', text: '"Low"' }] });
  check('the proposal says which request it answers', /Answer to your request: Write the logic from a description/.test(await text('.proposal .cp-source')) && (await st()).source?.actionId === 'write-logic', await text('.proposal'));
  await accept();
  let after = await st();
  check('the proposal can be accepted', after.risk.join('\n') !== before.risk.join('\n') && after.dirty);
  await undo();
  check('and undone', (await st()).risk.join('\n') === before.risk.join('\n'));
  await closePanel();

  // other kinds of node
  for (const [id, want] of [['in_applicant', 'suggest-type'], ['bkm_instalment', 'write-examples'], ['ks_policy', 'policy-to-decisions']]) {
    await rightClick(`[data-node="${id}"] .shape`);
    acts = await menuActions();
    check(`the menu of ${id} has "${want}"`, acts.includes(want), acts.join(','));
    await closeMenu();
  }

  // several nodes
  await page.click('[data-node="d_risk"] .shape');
  await page.click('[data-node="d_affordability"] .shape', { modifiers: ['Shift'] });
  await page.click('.node-actions .cp-btn');
  acts = await menuActions();
  check('a selection of several nodes has its own Copilot actions', acts.join(',') === 'explain-together,tidy-names', acts.join(','));
  ask = await pick('tidy-names');
  check('the request for several nodes has each of them as text', /2 elements that the user selected on the Map: "Credit risk category", "Affordability"/.test(ask.prompt) && /Decision "Affordability"/.test(ask.prompt) && /rename_element/.test(ask.prompt));
  await answer(ask, { title: 'Clear names', operations: [{ op: 'rename_element', element: 'Affordability', name: 'Can pay the instalment' }] });
  await accept();
  check('a rename from Copilot is accepted', (await st()).names.includes('Can pay the instalment'));
  await undo();
  check('and undone', (await st()).names.includes('Affordability'));
  await closePanel();

  // a line
  await page.locator('.edge').first().dispatchEvent('pointerdown', { button: 0 });
  await page.waitForSelector('.node-actions .cp-btn');
  await page.click('.node-actions .cp-btn');
  ask = await pick('why-requirement');
  check('a selected line asks why the requirement is needed, with both elements', /^Why is this requirement needed\?/.test(ask.prompt) && /The line from ".+" to ".+" on the Map: an /.test(ask.prompt), ask.prompt.slice(0, 300));
  await closePanel();
  await page.locator('.edge').first().focus();
  await page.keyboard.press('Shift+F10');
  acts = await menuActions();
  check('Shift F10 on a line opens its menu', acts.includes('why-requirement') && (await count('.cp-menu [data-item="bend"]')) === 1);
  await closeMenu();

  // the canvas and the "next node" menu
  const stage = await page.locator('.map-svg').boundingBox();
  await page.mouse.click(stage.x + 12, stage.y + stage.height - 12, { button: 'right' });
  acts = await menuActions();
  check('right-click on the empty Map has "Build a model from a policy text"', acts.includes('build-model') && acts.includes('check-model') && (await count('.cp-menu [data-item="add-decision"]')) === 1, acts.join(','));
  await page.click('.cp-menu .cp-item[data-action="build-model"]');
  await page.waitForSelector('.cp-dialog textarea#cp-typed');
  check('it opens a box to paste the policy text', await page.isDisabled('.cp-dialog .btn.primary'));
  check('the request does not say "below", because the box of the policy text is above it', !/below/.test(await page.inputValue('#cp-request')) && /policy text that I give you/.test(await page.inputValue('#cp-request')));
  await page.setInputFiles('.cp-dialog .text-file input[type=file]', { name: 'policy.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
  await page.waitForSelector('.cp-dialog .text-file-note.bad-text');
  check('a file that is not text is refused, with a reason', /not a text file/.test(await text('.cp-dialog .text-file-note')) && (await page.inputValue('#cp-typed')) === '' && await page.isDisabled('.cp-dialog .btn.primary'));
  await page.setInputFiles('.cp-dialog .text-file input[type=file]', { name: 'policy.md', mimeType: 'text/markdown', buffer: Buffer.from('# Loan policy\r\nA loan is approved when the score is 620 or more.\r\n') });
  await page.waitForFunction(() => document.querySelector('#cp-typed').value.length > 0);
  check('"Choose a file" puts the text of a Markdown file in the box', (await page.inputValue('#cp-typed')) === '# Loan policy\nA loan is approved when the score is 620 or more.' && /policy\.md/.test(await text('.cp-dialog .text-file-note')) && !(await page.isDisabled('.cp-dialog .btn.primary')));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.cp-dialog', { state: 'detached' });
  await page.click('.map-toolbar button[title="Show the whole diagram"]');
  await page.click('[data-node="d_risk"] .shape');
  await page.waitForTimeout(300);
  const handle = await page.locator('[data-node="d_risk"] .handle').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down(); await page.mouse.move(handle.x + handle.width / 2 + 2, handle.y + handle.height / 2 - 2); await page.mouse.up();
  await page.waitForSelector('.menu [data-action="suggest-next"]');
  ask = await sent(() => page.click('.menu [data-action="suggest-next"]'));
  check('the "next node" menu lets Copilot suggest the next decision', /^Suggest the next decision that uses "Credit risk category"/.test(ask.prompt) && /"alternatives"/.test(ask.prompt) && (await count('.menu')) === 0);
  await closePanel();

  // ================================================================ decision table
  await page.click('[data-node="d_risk"] .shape');
  await page.click('.cell[data-r="1"][data-c="0"]');
  await page.click('.dt-toolbar .cp-btn');
  acts = await menuActions();
  check('the table toolbar has the Copilot actions for the rule, the cell and the table', ['explain-rule', 'rule-like', 'rule-conflict', 'describe-to-feel', 'reorder-rules', 'check-hit-policy', 'rename-columns'].every(a => acts.includes(a)), acts.join(','));
  await closeMenu();
  await rightClick('.cell[data-r="1"][data-c="0"]');
  await page.waitForSelector('.cp-menu');
  check('right-click on a rule opens a menu with the rule commands and Copilot', (await count('.cp-menu [data-item="copy"]')) === 1 && (await page.getAttribute('.cp-menu .cp-item', 'data-action')) === 'explain-rule');
  await shot('22-copilot-rule-menu');
  await closeMenu();
  await page.click('.cell[data-r="1"][data-c="0"]'); // a change of the window size closes a menu, and the screenshots change the size
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('.cp-menu');
  ask = await sent(() => page.click('.cp-menu .cp-item[data-action="explain-rule"]'));
  check('"Explain this rule" sends the rule by column and the whole table', /^Explain rule 2 of the decision table of "Credit risk category"/.test(ask.prompt) && /Rule 2 of the decision table of "Credit risk category" \(\d+ rules, hit policy Unique/.test(ask.prompt) && /\n {2}when .+: .+\n/.test(ask.prompt) && /\n {2}then .+: .+/.test(ask.prompt) && /Decision table, hit policy UNIQUE/.test(ask.prompt), ask.prompt.slice(0, 500));
  await closePanel();

  // a description becomes FEEL for one cell: the box takes one line and Enter sends it
  await page.click('.cell[data-r="1"][data-c="0"]');
  await page.click('.dt-toolbar .cp-btn');
  await menuActions();
  await page.click('.cp-menu .cp-item[data-action="describe-to-feel"]');
  await page.waitForSelector('.cp-dialog input#cp-typed');
  await page.keyboard.type('from 600 up to 720');
  ask = await sent(() => page.keyboard.press('Enter'));
  check('"Turn a description into FEEL" names the cell and asks for that cell only', /The cell: rule 2, input column 1/.test(ask.prompt) && /Change only this cell \(set_cell\)/.test(ask.prompt) && /"""\nfrom 600 up to 720\n"""/.test(ask.prompt));
  before = await st();
  const made = await answer(ask, { title: 'Score from 600', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 2, column: 1, text: '[600..720)' }] });
  check('set_cell changes one rule, and the answer has the check of the table', made.result?.changes?.length === 1 && /rule 2 changes/.test(made.result.changes[0]) && made.result.tableChecks?.length === 1, JSON.stringify(made).slice(0, 300));
  // the review of the change (since 1.28.0): counts in the bar, and a window with the questions at the limits
  check('the answer of propose_change has the review with the limit cases', made.result?.review?.limitCases?.some(q => q.limit === 600), JSON.stringify(made.result?.review ?? null).slice(0, 400));
  check('the bar says what changes and has a Review button with questions', /expected values? changes?/.test(await text('.proposal [data-review-facts]')) && /^Review \(\d+ questions?\)$/.test(await text('.proposal [data-review-open]')), await text('.proposal'));
  await page.click('.proposal [data-review-open]');
  await page.waitForSelector('.review-dialog [data-review-limit="600"]');
  check('a limit case shows no result before the answer', (await count('.review-dialog [data-review-answer]')) === 0 && !/With the change/.test(await text('.review-dialog [data-review="limits"]')));
  await page.click('.review-dialog [data-review-limit="600"] [data-review-case="600"] .rv-choices button:text-is("Medium")');
  await page.waitForSelector('.review-dialog [data-review-answer]');
  // [600..720) overlaps the rule "< 620" of this table (hit policy Unique): 600 gives an error with the change
  check('after the answer, the results now and with the change show, the review finds the overlap at 600, and the answer is a test case of the proposal',
    /Now: High.*With the change: error/.test(await text('.review-dialog [data-review-answer]')) && (await count('.review-dialog [data-review-answer] [data-review-error]')) === 1
      && (await page.getAttribute('.review-dialog [data-review-answer]', 'data-review-answer')) === 'differs'
      && await page.evaluate(() => window.__workbench.getState().proposal.tests.cases.some(c => c.name === 'Credit risk category: Credit score 600 (review)')), await text('.review-dialog [data-review-answer]'));
  await shot('29-review-limits');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.review-dialog', { state: 'detached' });
  // the answer disagrees with the change: Accept asks again (since 1.28.1)
  check('the bar says that an answer disagrees', /1 answer disagrees/.test(await text('.proposal [data-review-against]')), await text('.proposal'));
  await page.click('.proposal button:text-is("Accept")');
  await page.waitForSelector('.proposal [data-review-confirm]');
  check('Accept asks again and the proposal stays', /disagrees with this change/.test(await text('.proposal [data-review-confirm]')) && (await count('.proposal button:text-is("Accept")')) === 0, await text('.proposal'));
  await page.click('.proposal button:text-is("Back to the review")');
  await page.waitForSelector('.review-dialog [data-review-answer]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.review-dialog', { state: 'detached' });
  await page.click('.proposal button:text-is("Accept")');
  await page.click('.proposal button:text-is("Accept anyway")');
  await page.waitForSelector('.proposal', { state: 'detached' });
  await page.waitForTimeout(200);
  check('the cell proposal is accepted', /^\[600\.\.720\) /.test((await st()).risk[1]), (await st()).risk[1]);
  await undo();
  check('and undone', (await st()).risk[1] === before.risk[1]);
  await closePanel();

  // the head of a column
  await page.click('.cell.head[data-c="0"]');
  await page.click('.dt-toolbar .cp-btn');
  acts = await menuActions();
  check('a column head has "Suggest allowed values" and "Rename columns for clarity"', acts[0] === 'allowed-values' && acts.includes('rename-columns'), acts.join(','));
  await closeMenu();

  // a cell with an error
  await page.click('.cell[data-r="0"][data-c="0"]'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('>= ('); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.click('.cell[data-r="0"][data-c="0"]'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cell.editing .cm-content');
  await page.keyboard.press('Control+a'); await page.keyboard.type('>= 7 +'); await page.keyboard.press('Enter');
  await page.click('.cell[data-r="0"][data-c="0"]');
  await page.waitForSelector('.dt-issue [data-action="fix-cell"]');
  await page.click('.dt-issue [data-peek="fix-cell"]');
  await page.waitForSelector('.cp-dialog .ask-pre');
  check('the small button next to an action shows the text before anything is sent', /The error of the cell: /.test(await text('.cp-dialog .ask-pre')) && /Fix the error in this cell/.test(await page.inputValue('#cp-request')));
  await page.keyboard.press('Escape');
  ask = await sent(() => page.click('.dt-issue [data-action="fix-cell"]'));
  check('"Fix this cell" goes with one click and has the cell, its text and the error', /The cell: rule 1, input column 1/.test(ask.prompt) && /Its text now: >= 7 \+/.test(ask.prompt) && /The error of the cell: Rule 1/.test(ask.prompt), ask.prompt.slice(0, 400));
  await answer(ask, { title: 'Fix the cell', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, text: '>= 720' }] });
  await accept();
  check('the fix is accepted and the error is gone', (await count('.dt-issue')) === 0 && /^>= 720 /.test((await st()).risk[0]));
  await undo(); await undo();
  check('undo takes the fix and the error out again', (await st()).risk.join('\n') === before.risk.join('\n'), (await st()).risk[0]);
  await closePanel();

  // ================================================================ FEEL editor
  await page.click('[data-node="d_affordability"] .shape');
  await page.waitForSelector('.feel-editor .cp-btn');
  await page.click('.feel-editor .cp-btn');
  acts = await menuActions();
  check('the FEEL editor has its Copilot button', acts.join(',') === 'explain-expression,simplify-expression,describe-to-feel', acts.join(','));
  await closeMenu();
  await page.click('.feel-editor .cm-content');
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < 7; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('.cp-menu');
  check('Shift F10 in the editor opens the actions for the selected part', /Explain the selected part/.test(await text('.cp-menu [data-action="explain-expression"]')));
  ask = await sent(() => page.keyboard.press('Enter'));
  before = await st();
  check('the request has the expression and the selected part', ask.prompt.includes('The FEEL expression of "Affordability":\n```\n' + before.expr.trim()) && ask.prompt.includes('The part that the user selected:\n```\n' + before.expr.trim().slice(0, 7).trim()), ask.prompt.slice(0, 500));
  await closePanel();
  await page.click('.feel-editor .cp-btn');
  ask = await pick('simplify-expression');
  await answer(ask, { title: 'Shorter', operations: [{ op: 'set_expression', element: 'Affordability', text: 'true' }] });
  await accept();
  check('a proposal for one expression is accepted', (await st()).expr === 'true');
  await undo();
  check('and undone', (await st()).expr === before.expr);
  await closePanel();

  // ================================================================ test rail
  if (!(await count('.cases tbody tr'))) await page.click('.rail-head button[aria-expanded="false"]');
  await page.click('.cases tbody tr.failed .c-actions .cp-btn');
  await page.waitForSelector('.cp-menu');
  acts = await page.$$eval('.cp-menu .cp-item', els => els.map(e => e.dataset.action));
  check('a failed case shows "why", "fix the model" and "fix the expectation" as separate choices', acts.slice(0, 3).join(',') === 'why-fail,fix-model,fix-expectation', acts.join(','));
  await shot('23-copilot-case-menu');
  if (!(await count('.cp-menu'))) await page.click('.cases tbody tr.failed .c-actions .cp-btn');
  ask = await sent(() => page.click('.cp-menu .cp-item[data-action="fix-expectation"]'));
  check('"Fix the expectation instead" has the case with inputs, expected and actual results', /The test case "Score at limit 620" fails, and the model is right/.test(ask.prompt) && /Selected test case: "Score at limit 620" \(FAILS\)/.test(ask.prompt) && /\n {2}inputs: \{/.test(ask.prompt) && /\n {2}expected: \{/.test(ask.prompt) && /\n {2}actual results: \{/.test(ask.prompt) && /failed check:/.test(ask.prompt), ask.prompt.slice(0, 300));
  const got = await action('evaluate_case', { testCase: 'Score at limit 620' });
  const values = Object.fromEntries(got.result.decisions.map(d => [d.decision, d.value]));
  const want = Object.fromEntries(Object.keys(got.result.expected).map(k => [k, values[k]]));
  await answer(ask, { title: 'Expect what the model gives', operations: [{ op: 'update_test_case', name: 'Score at limit 620', expect: want }] });
  await accept();
  check('the new expectation is accepted and the case passes', (await st()).failed === 0);
  await undo();
  check('and undone: the case fails again', (await st()).failed === 1);
  await closePanel();
  await rightClick('.cases tbody tr.failed th');
  await page.waitForSelector('.cp-menu');
  check('right-click on a case opens a menu with Edit, Copy, Delete and Copilot', (await count('.cp-menu [data-item="edit"]')) === 1 && (await count('.cp-menu [data-action="fix-model"]')) === 1);
  await closeMenu();
  await page.focus('.cases tbody tr.on');
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('.cp-menu');
  check('Shift F10 on the selected case opens the same menu', (await count('.cp-menu [data-item="edit"]')) === 1 && (await count('.cp-menu [data-action="why-fail"]')) === 1);
  await closeMenu();
  await rightClick('.cases thead th[data-col="d_risk"]');
  await page.waitForSelector('.cp-menu');
  check('the column of a decision has "Add edge cases for this decision"', /Add edge cases for this decision/.test(await text('.cp-menu [data-action="tests-limits"]')));
  ask = await sent(() => page.click('.cp-menu [data-action="tests-limits"]'));
  check('its request has the result of the decision in every case', /The test results of the decision "Credit risk category", case by case:/.test(ask.prompt) && /"Score at limit 620": "Medium" \((as expected|not checked)\); inputs \{/.test(ask.prompt) && /propose_test_cases/.test(ask.prompt), ask.prompt.slice(0, 400));
  await closePanel();
  await page.click('.rail-head .cp-btn');
  acts = await menuActions();
  check('the rail has "Find missing cases" and "Write a test plan"', acts.includes('missing-cases') && acts.includes('test-plan'), acts.join(','));
  ask = await pick('missing-cases');
  check('its request lists every case with its inputs', /All 8 test cases of the model:/.test(ask.prompt) && /"Low risk": passes; inputs \{/.test(ask.prompt));
  const cases = await action('propose_test_cases', { requestRef: refOf(ask), cases: [{ name: 'Copilot smoke case', inputs: { Applicant: { age: 30, 'monthly income': 5000, 'credit score': 700, employment: 'Employed' }, 'Loan request': { amount: 1000, rate: 0.05, months: 12 } }, expect: {} }] });
  await page.waitForSelector('.proposal .cp-source');
  check('test cases from Copilot come back as a proposal with its request', /Find missing cases/.test(await text('.proposal .cp-source')) && !!cases.result?.cases, JSON.stringify(cases).slice(0, 200));
  await page.click('.proposal button:has-text("Reject")');
  await closePanel();

  // ================================================================ data types
  await page.keyboard.press('Control+k'); await page.keyboard.type('Data types'); await page.keyboard.press('Enter');
  await page.waitForSelector('.types .focus-head .cp-btn');
  await page.click('.types .focus-head .cp-btn');
  acts = await menuActions();
  check('the data types have "Suggest types from the inputs and tests" and "Add allowed values"', acts.join(',') === 'suggest-types,add-allowed-values', acts.join(','));
  await closeMenu();
  await page.click('.type-card[aria-label="Type tRisk"] .cp-btn');
  ask = await pick('add-allowed-values');
  check('the request for one type has the type, who uses it and the values of the tests', /The data type:\n {2}tRisk: string/.test(ask.prompt) && /Used by:/.test(ask.prompt) && /Values in the test cases:/.test(ask.prompt), ask.prompt.slice(0, 400));
  before = await st();
  await answer(ask, { title: 'One more risk level', operations: [{ op: 'update_type', name: 'tRisk', allowedValues: '"Low", "Medium", "High", "Very high"' }] });
  await accept();
  check('a change of a data type is accepted', /Very high/.test((await st()).types));
  await undo();
  check('and undone', (await st()).types === before.types);
  await closePanel();

  // ================================================================ gaps and overlaps, and a proposal with choices
  await open('cp-order.dmn');
  await page.click('[data-node="d_rate"] .shape');
  await page.click('[data-check]');
  await page.waitForSelector('.check-panel');
  check('each gap and each overlap has its own Copilot action', (await count('[data-gap="0"] [data-action="rules-for-gap"]')) === 1 && (await count('[data-overlap="0"] [data-action="resolve-overlap"]')) === 1);
  ask = await sent(() => page.click('[data-gap="0"] [data-action="rules-for-gap"]'));
  check('the gap request has the gap with example values', /A gap in the decision table of ".+": No rule matches when/.test(ask.prompt) && /input cells of one rule that covers it: "Regular" \| \[500\.\.1000\)/.test(ask.prompt));
  await closePanel();
  ask = await sent(() => page.click('[data-overlap="0"] [data-action="resolve-overlap"]'));
  check('the overlap request has its rules and asks for ways to choose from', /Rules 1 and 5 both match/.test(ask.prompt) && /Rule 5:\n {2}when /.test(ask.prompt) && /put them in "alternatives"/.test(ask.prompt));
  before = await st();
  const ways = await action('propose_change', {
    title: 'Two ways', requestRef: refOf(ask),
    alternatives: [
      { title: 'Remove rule 5', description: 'Rule 1 covers these orders already.', operations: [{ op: 'remove_rule', decision: 'Discount rate', rule: 5 }] },
      { title: 'First rule wins', description: 'Keep both rules and let the first one decide.', operations: [{ op: 'set_hit_policy', decision: 'Discount rate', hitPolicy: 'FIRST' }] },
    ],
  });
  await post('dev/answer', { id: ask.id, text: 'There are two ways.' });
  await page.waitForSelector('.cp-choices');
  check('several alternatives come back as choices', (await count('.cp-choice')) === 2 && ways.result?.alternatives?.length === 2 && /Copilot proposes: Remove rule 5/.test(await text('.proposal')) && /Resolve this overlap/.test(await text('.proposal .cp-source')), JSON.stringify(ways).slice(0, 300));
  await shot('24-copilot-choices');
  await page.focus('.cp-choice[data-choice="0"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.__workbench.getState().proposal?.title === 'First rule wins');
  check('the arrow keys and a click pick another choice', (await page.getAttribute('.cp-choice[data-choice="1"]', 'aria-checked')) === 'true' && (await text('.read-only .dt-corner .hit')) === 'F');
  await page.click('.cp-choice[data-choice="0"]');
  check('the picked choice shows in the table', (await count('.dt-row.prop-removed')) === 1 && (await st()).proposal === 'Remove rule 5');
  await page.click('.cp-choice[data-choice="1"]');
  await accept();
  after = await st();
  check('only the picked choice is accepted', after.rate.length === before.rate.length && (await text('.dt-corner .hit')) === 'F' && after.options === 0);
  await undo();
  check('and undone', (await text('.dt-corner .hit')) === 'U');
  await closePanel();

  // ================================================================ agent actions that the requests point to
  const hood = await action('get_neighbourhood', { element: 'Discount rate' });
  const rule = await action('get_rule', { element: 'Discount rate', rule: 1 });
  const types = await action('get_data_types');
  const list = await action('get_test_cases');
  check('the agent can read a neighbourhood, one rule, the data types and the test cases', hood.result?.readsAndCalls?.length > 0 && rule.result?.when?.length === 2 && rule.result?.overlaps?.length === 1 && Array.isArray(types.result?.dataTypes) && list.result?.cases?.length === 3 && !!list.result.cases[0].inputs, JSON.stringify([hood.error, rule.error, types.error, list.error]));
  const order = await action('propose_change', { title: 'Order', operations: [{ op: 'move_rule', decision: 'Discount rate', rule: 1, to: 2 }] });
  check('move_rule gives a proposal that says the order is new', /new order/.test(order.result?.changes?.[0] ?? ''), JSON.stringify(order).slice(0, 200));
  await page.click('.proposal button:has-text("Reject")');
  const listed = (await (await fetch(URL + 'dev/actions')).json()).actions;
  const change = listed.find(a => a.name === 'propose_change');
  check('the action list has the new read actions, the small operations and "alternatives"', ['get_neighbourhood', 'get_rule', 'get_data_types', 'get_test_cases'].every(n => listed.some(a => a.name === n)) && ['set_cell', 'move_rule', 'set_column', 'update_type', 'add_input'].every(o => change.inputSchema.properties.operations.items.properties.op.enum.includes(o)) && !!change.inputSchema.properties.alternatives && !!change.inputSchema.properties.requestRef);

  // ================================================================ Go to palette
  await page.click('[data-node="d_rate"] .shape');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Copilot:');
  await page.waitForSelector('.goto-list li[data-kind="copilot"]');
  check('Go to uses the Copilot mark for assistant actions', await count('.goto-list [data-assistant-icon="Copilot"] path') > 0);
  const inPalette = await page.$$eval('.goto-list li[data-kind="copilot"] .goto-label', els => els.map(e => e.textContent));
  check('Go to lists every Copilot action for the selection', inPalette.length >= 12 && ['Copilot: Explain this decision', 'Copilot: Find gaps and overlaps', 'Copilot: Check the hit policy fits', 'Copilot: Find missing cases', 'Copilot: Build a model from a policy text'].every(l => inPalette.includes(l)), inPalette.join(' | '));
  await shot('25-copilot-palette');
  await page.fill('.goto-input', 'copilot hit policy');
  ask = await sent(() => page.keyboard.press('Enter'));
  check('an action from Go to sends its request', /^Check that the hit policy UNIQUE fits the decision table of "Discount rate"/.test(ask.prompt));
  await closePanel();

  // ================================================================ wizard
  await open('cp-loan.dmn');
  await page.click('.views button:has-text("Wizard")');
  await page.waitForSelector('.wv-bar .cp-btn');
  // the actions of the Wizard view need the wizard of the model, which is made after the view shows
  await page.waitForFunction(() => window.__workbench.getState().view === 'wizard' && !!window.__workbench.getState().model, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.click('.wv-bar .cp-btn');
  acts = await menuActions();
  check('the Wizard view has its Copilot actions', acts.join(',') === 'improve-all-wording,first-sidecar', acts.join(','));
  await closeMenu();
  await page.waitForSelector('.wv-src [data-action="improve-wording"]');
  const part = await page.getAttribute('.wv-src[data-from="sidecar"] [data-action="improve-wording"]', 'aria-label');
  ask = await sent(() => page.click('.wv-src[data-from="sidecar"] [data-action="improve-wording"]'));
  check('each part of the wizard page has "Improve this wording"', /^Improve this wording: /.test(part) && /One part of the wizard: /.test(ask.prompt) && /Sidecar path: /.test(ask.prompt) && /How to work on the wizard/.test(ask.prompt), ask.prompt.slice(0, 400));
  await closePanel();
  before = await st();
  await page.click('.sc-editor .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('Shift+End'); await page.keyboard.type('nonsense: 1');
  await page.waitForSelector('[data-wizard-status="warnings"], [data-wizard-status="errors"]');
  await page.click('.wv-tabs [data-tab="problems"]');
  await page.waitForSelector('.wv-problems [data-action="fix-sidecar-problem"]');
  check('a problem keeps "explain" and gets "Fix this in the sidecar"', (await count('.wv-problems button[aria-label^="Ask Copilot to explain"]')) >= 1);
  ask = await sent(() => page.locator('.wv-problems [data-action="fix-sidecar-problem"]').first().click());
  check('the request has the problem and the lines of the sidecar around it', /^Fix this problem of the wizard sidecar: /.test(ask.prompt) && /A problem that the check of the wizard reports: /.test(ask.prompt) && /nonsense/.test(ask.prompt) && /validate_wizard/.test(ask.prompt), ask.prompt.slice(0, 400));
  await answer(ask, { title: 'Take the wrong key out', sidecar: before.sidecar });
  await accept();
  await page.waitForSelector('.wv-problems [data-action="fix-sidecar-problem"]', { state: 'detached', timeout: 5000 }).catch(() => {});
  check('the sidecar fix is accepted', (await st()).sidecar.trim() === before.sidecar.trim() && (await count('.wv-problems [data-action="fix-sidecar-problem"]')) === 0, String((await st()).sidecar.trim() === before.sidecar.trim()));
  await undo();
  check('and undone', /nonsense/.test((await st()).sidecar));
  await page.keyboard.press('Control+z').catch(() => {});
  for (let i = 0; i < 6 && (await st()).sidecar !== before.sidecar; i++) await undo();
  await closePanel();

  // ================================================================ the setting that hides the Copilot actions
  await page.click('.views button:has-text("Split")');
  await page.click('[data-node="d_risk"] .shape');
  const shown = await count('.cp-btn');
  await page.keyboard.press('Control+k'); await page.keyboard.type('hide the Copilot actions'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('.cp-btn'));
  await rightClick('[data-node="d_risk"] .shape');
  await page.waitForSelector('.cp-menu');
  check('the setting hides the Copilot actions in menus and toolbars; the top bar button stays', shown >= 4 && (await count('.cp-menu .cp-section')) === 0 && (await count('.cp-menu [data-item="rename"]')) === 1 && (await count('.ask-btn')) === 1 && (await page.evaluate(() => localStorage.getItem('dmnwb.copilot.menus'))) === 'off', String(shown));
  await closeMenu();
  await page.click('.ask-btn');
  await page.waitForSelector('.ask-dialog .cp-setting input');
  check('Ask Copilot has the setting as a check box', !(await page.isChecked('.cp-setting input')));
  await page.check('.cp-setting input');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.cp-btn');
  check('the check box brings the Copilot actions back', (await count('.cp-btn')) === shown && (await page.evaluate(() => localStorage.getItem('dmnwb.copilot.menus'))) === 'on');

  // ================================================================ three widths: the menus stay inside the panel
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(300);
    await page.click(width < 900 ? '.views button:has-text("Focus")' : '.views button:has-text("Split")');
    await page.click('.cell[data-r="1"][data-c="0"]');
    await page.click('.dt-toolbar .cp-btn');
    await page.waitForSelector('.cp-menu');
    await page.click('.cp-menu .cp-more');
    const box = await page.locator('.cp-menu').boundingBox();
    check(`width ${width}: the Copilot menu is inside the panel`, box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 1348, JSON.stringify(box));
    await snap(`26-copilot-table-menu-${width}`);
    await closeMenu();
    await page.click('.cases tbody tr.failed .c-actions .cp-btn');
    await page.waitForSelector('.cp-menu');
    const caseBox = await page.locator('.cp-menu').boundingBox();
    check(`width ${width}: the menu of a test case is inside the panel`, caseBox.x >= 0 && caseBox.x + caseBox.width <= width && caseBox.y + caseBox.height <= 1348, JSON.stringify(caseBox));
    await snap(`27-copilot-case-menu-${width}`);
    await closeMenu();
    if (width < 900) await page.click('.views button:has-text("Map")');
    await page.click('.map-toolbar button[title="Show the whole diagram"]');
    await rightClick('[data-node="d_risk"] .shape');
    await page.waitForSelector('.cp-menu');
    await snap(`28-copilot-node-menu-${width}`);
    await closeMenu();
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.click('.views button:has-text("Split")');
  if ((await st()).dirty) { await page.keyboard.press('Control+s'); await page.waitForTimeout(500); }
}
