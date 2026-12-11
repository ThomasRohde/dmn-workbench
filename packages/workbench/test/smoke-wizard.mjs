// The wizard part of the smoke test (see smoke.mjs, which runs it). ONLY=wizard runs this part alone.
// It checks, in a real browser: the live preview in both modes and without a sidecar, sidecar edits
// that change the preview, problems that show and jump, completion and help, save, undo, a rename
// that changes the sidecar, a proposal of a sidecar change, "Save as test case", the answer log,
// "Build HTML file" (the file opens and runs) and the layout at three widths.
import { readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function wizardChecks({ page, check, action, shot, ws, URL, count, text }) {
  const lf = s => s.replace(/\r\n/g, '\n');
  let s;
  const st = () => page.evaluate(() => {
    const s = window.__workbench.getState();
    return { file: s.filePath, dirty: s.rev !== s.savedRev, sidecar: s.sidecar, cases: s.tests.cases.length, lastCase: s.tests.cases[s.tests.cases.length - 1], lastPass: s.results[s.results.length - 1]?.pass, view: s.view, names: s.model?.drgElements.map(e => e.name), undo: s.undo.length };
  });
  const open = async file => {
    const r = await action('open_file', { path: 'models/' + file });
    if (r.error) throw new Error('open ' + file + ': ' + r.error);
    await page.waitForFunction(f => window.__workbench.getState().filePath?.endsWith(f), file);
  };
  const frame = page.frameLocator('.wv-frame');
  const inFrame = sel => frame.locator(sel).first();
  const status = () => page.getAttribute('[data-wizard-status]', 'data-wizard-status');
  const waitStatus = s => page.waitForSelector(`[data-wizard-status="${s}"]`, { timeout: 8000 });
  const activeLine = () => page.locator('.sc-editor .cm-activeLine').first().textContent();
  const source = path => page.locator(`.wv-src[data-from="sidecar"] button:text-is("${path}")`).first();
  const showSource = async path => { await source(path).click(); await page.waitForTimeout(200); };
  const tab = name => page.click(`.wv-tabs [data-tab="${name}"]`);
  /** The request text that an action sends: the last request of the dev server after `act`. */
  const sentAsk = async act => { const before = (await (await fetch(URL + 'dev/asks')).json()).asks.length; await act(); for (let i = 0; i < 40; i++) { const asks = (await (await fetch(URL + 'dev/asks')).json()).asks; if (asks.length > before) return asks[asks.length - 1].prompt ?? ''; await page.waitForTimeout(100); } return ''; };

  const pathsNow = () => page.evaluate(() => document.querySelector('.wv-frame').contentWindow.DmnWizardFrame.paths());
  // each path that the page marks is a key of the sidecar, or a key that the page shows with a default text
  const DEFAULTS = [/^labels\./, /^presentation\./, /\.mapLabel$/, /\.stage$/, /^results\.(reasons|openItems)\./];
  const missing = async () => {
    const yaml = (await import('yaml')).default;
    const data = yaml.parse((await st()).sidecar);
    const has = path => {
      let v = data;
      for (const part of path.split('.')) {
        const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part);
        if (m[1]) { if (!v || typeof v !== 'object' || !(m[1] in v)) return false; v = v[m[1]]; }
        for (const n of m[2].matchAll(/\[(\d+)\]/g)) { if (!Array.isArray(v) || v[Number(n[1])] === undefined) return false; v = v[Number(n[1])]; }
      }
      return true;
    };
    return (await pathsNow()).filter(p => !has(p) && !DEFAULTS.some(re => re.test(p)));
  };
  /** A click on a part of the preview finds its line in the sidecar, the tool bar works, and the cursor of the sidecar marks the part without a change of the answers. */
  async function linkChecks() {
    await frame.locator('button:has-text("Start again")').first().click().catch(() => {});
    await page.waitForTimeout(300);
    const first = await pathsNow();
    check('the preview marks each text of the page with its key in the sidecar', first.includes('presentation.title') && first.some(p => /^questions\.[^.]+\.title$/.test(p)) && first.some(p => /^questions\.[^.]+\.choices\./.test(p)), first.join(', '));
    let gone = await missing();
    check('each marked key of the first question is in the sidecar', !gone.length, gone.join(', '));
    const question = await inFrame('.wz-question').getAttribute('data-question');
    await inFrame('.wz-question .wz-title').click();
    await page.waitForSelector('[data-pick-bar]');
    const where = await text('[data-pick-where]');
    const line = Number(/Line (\d+)/.exec(where)?.[1]);
    const lines = (await st()).sidecar.split('\n');
    check('a click on the title of a question shows its line in the sidecar on the tool bar', /^Line \d+ · title$/.test(where) && /^\s+title:/.test(lines[line - 1] ?? '') && lines.slice(0, line).reverse().find(l => /^  \S/.test(l))?.trim() === `${question}:`, where);
    check('the editor marks that line, and the page did not change', /title:/.test(await text('.sc-editor .cm-line.sc-picked')) && (await inFrame('.wz-question').getAttribute('data-question')) === question);
    await page.waitForTimeout(400);
    const picked = (await action('get_selection')).result?.wizard;
    check('get_selection gives the assistant the picked part with its path, its lines and the page', picked?.picked?.[0]?.path === `questions.${question}.title` && picked.picked[0].lines === String(line) && new RegExp(`^ +${line}  +title: `).test(picked.picked[0].text) && picked.page === `question “${question}”`, JSON.stringify(picked)?.slice(0, 300));
    await frame.locator('.wz-options [data-option]').first().click({ modifiers: ['Shift'] });
    await page.waitForTimeout(250);
    check('Shift and a click on an answer adds it to the selection, and does not answer', /^2 parts/.test(await text('[data-pick-where]')) && (await inFrame('.wz-question').getAttribute('data-question')) === question, await text('[data-pick-where]'));
    let asked = await sentAsk(() => page.click('[data-pick-action="improve-wording"]'));
    check('"Improve" on the tool bar asks about the picked parts, with their lines and the route', /^Improve the wording of these 2 parts/.test(asked) && /2 parts of the wizard, picked in the preview:/.test(asked) && new RegExp(`Sidecar path: questions\\.${question}\\.title, line ${line}:`).test(asked) && /How the preview got to this page:/.test(asked), asked.slice(0, 600));
    await page.waitForSelector('.answer');
    await page.click('.answer button[aria-label="Close the Copilot panel"]');
    await page.waitForSelector('.answer', { state: 'detached' });
    await page.click('[data-pick-more]');
    await page.waitForSelector('.cp-menu');
    const items = await page.locator('.cp-menu [role="menuitem"]').allTextContents();
    check('the "⋯" menu has Copy reference and the other requests', items.some(t => /Copy reference/.test(t)) && items.some(t => /Ask about these parts/.test(t)), items.join(' | '));
    await page.locator('.cp-menu [role="menuitem"]:has-text("Copy reference")').click();
    await page.waitForTimeout(200);
    const ref = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    check('"Copy reference" puts the file, the line, the path and the text on the clipboard', new RegExp(`\\.wizard\\.yaml, line ${line}, questions\\.${question}\\.title: “`).test(ref), ref);
    await page.click('[data-pick-clear]');
    await page.waitForTimeout(250);
    check('the × clears the selection and the marks', (await count('[data-pick-bar]')) === 0 && (await count('.sc-editor .cm-line.sc-picked')) === 0 && (await frame.locator('[data-wb-picked]').count()) === 0);
    // a test of the wizard: a plain click on an answer still answers
    await frame.locator('.wz-options [data-option]').first().click();
    await page.waitForTimeout(300);
    const second = await inFrame('.wz-question').getAttribute('data-question');
    check('a plain click on an answer answers as before', second && second !== question && (await count('[data-pick-bar]')) === 0, String(second));
    gone = await missing();
    check('each marked key of the second question is in the sidecar', !gone.length, gone.join(', '));
    // the cursor of the sidecar: a key on the page is marked; a key on another page gives a note, and the page stays
    const putCursor = async (re) => page.evaluate(async src => {
      const re = new RegExp(src);
      const scroller = document.querySelector('.sc-editor .cm-scroller');
      for (let top = 0; top <= scroller.scrollHeight; top += 150) {
        scroller.scrollTop = top;
        await new Promise(r => setTimeout(r, 40));
        const line = [...document.querySelectorAll('.sc-editor .cm-line')].find(l => re.test(l.textContent));
        if (line) {
          // the editor draws some lines outside its box: bring the line to the middle of the box
          const box = scroller.getBoundingClientRect();
          scroller.scrollTop += line.getBoundingClientRect().top - box.top - box.height / 2;
          await new Promise(r => setTimeout(r, 60));
          const again = [...document.querySelectorAll('.sc-editor .cm-line')].find(l => re.test(l.textContent));
          const r = again.getBoundingClientRect();
          return { x: r.left + Math.min(60, r.width / 2), y: r.top + r.height / 2 };
        }
      }
      return null;
    }, re.source);
    const clickLine = async re => { const at = await putCursor(re); if (at) await page.mouse.click(at.x, at.y); await page.waitForTimeout(500); return !!at; };
    await page.evaluate(() => localStorage.removeItem('dmnwb.wizard.follow'));
    check('"Follow the cursor" is on at first', await page.isChecked('[data-follow]'));
    await clickLine(new RegExp(`^  ${second}:`));
    check('the cursor on the key of the question marks the question in the preview', (await frame.locator(`[data-wb-here][data-src="questions.${second}"]`).count()) === 1 && (await count('[data-cursor-away]')) === 0, `${second} | ${await activeLine().catch(() => '-')} | ${await frame.locator('[data-wb-here]').evaluateAll(els => els.map(e => e.dataset.src).join(','))} | focus ${await page.evaluate(() => document.activeElement?.className)}`);
    await clickLine(/^  gate-feasibility:/);
    check('the cursor on a question of another page gives a note, and the answers and the page stay', (await count('[data-cursor-away]')) === 1 && (await inFrame('.wz-question').getAttribute('data-question')) === second && (await count('[data-sample-route]')) === 0, await text('.wv-preview').catch(() => ''));
    await frame.locator('.wz-options [data-option]').first().click();
    await page.waitForTimeout(300);
    const third = await inFrame('.wz-question').getAttribute('data-question');
    check('the user can go on with the test while the cursor is in the sidecar', third !== second && (await frame.locator('[data-wb-here]').count()) === 0, third);
    await page.click('[data-show-place]');
    await page.waitForTimeout(500);
    check('"Show it" goes to that question on an example route, and keeps the own answers', (await inFrame('.wz-question').getAttribute('data-question')) === 'gate-feasibility' && /example route/.test(await text('[data-sample-route]')), await text('[data-sample-route]').catch(() => ''));
    gone = await missing();
    check('each marked key of a deep question is in the sidecar', !gone.length, gone.join(', '));
    const deep = await pathsNow();
    check('the outline line of a question about a check points to the label of the check', deep.some(p => /^gateLabels\./.test(p)) && !deep.includes('questions.gate-feasibility.mapLabel'), deep.filter(p => /gateLabels|mapLabel/.test(p)).join(', '));
    await page.click('[data-back-to-mine]');
    await page.waitForTimeout(500);
    check('"Back to my answers" brings the own route back', (await inFrame('.wz-question').getAttribute('data-question')) === third && (await count('[data-sample-route]')) === 0);
    // the assistant shows a key with select {sidecarPath}: it marks it, and it never changes the answers
    const away = (await action('select', { sidecarPath: 'questions.gate-feasibility' })).result ?? {};
    await page.waitForTimeout(300);
    check('select {sidecarPath} for a key of another page gives the note, and the page stays', away.shownInPreview === false && /^\d+-\d+$/.test(away.lines) && (await count('[data-cursor-away]')) === 1 && (await inFrame('.wz-question').getAttribute('data-question')) === third, JSON.stringify(away).slice(0, 200));
    const here = (await action('select', { sidecarPath: `questions.${third}.title` })).result ?? {};
    await page.waitForTimeout(300);
    check('select {sidecarPath} for a key of the page picks it in the preview, with the tool bar', here.shownInPreview === true && /^Line \d+ · title$/.test(await text('[data-pick-where]')) && (await frame.locator(`[data-wb-picked][data-src="questions.${third}.title"]`).count()) === 1 && (await count('[data-cursor-away]')) === 0, JSON.stringify(here).slice(0, 200));
    await page.click('[data-pick-clear]');
    // a narrow view: the preview and the sidecar take turns. The note of a key on another page is in the pane on the screen
    await page.setViewportSize({ width: 570, height: 1348 });
    await page.waitForTimeout(500);
    await page.click('.wv-switch button:has-text("Preview")');
    const ownRoute = async () => ({ question: await inFrame('.wz-question').getAttribute('data-question'), lines: await frame.locator('.wz-route-line[data-line]').count(), count: await inFrame('.wz-route-count').textContent().catch(() => '') });
    const mine = await ownRoute();
    const narrowAway = (await action('select', { sidecarPath: 'questions.gate-feasibility' })).result ?? {};
    await page.waitForTimeout(500);
    check('width 570: select {sidecarPath} for a key of another page shows the sidecar with the note and "Show it" in view, and the page stays', narrowAway.shownInPreview === false && (await page.isVisible('.sc-editor')) && (await count('[data-cursor-away]')) === 1 && (await page.isVisible('[data-cursor-away]')) && (await page.isVisible('[data-show-place]')) && JSON.stringify(await ownRoute()) === JSON.stringify(mine), JSON.stringify({ narrowAway, mine, now: await ownRoute() }).slice(0, 300));
    await page.click('[data-show-place]');
    await page.waitForTimeout(500);
    check('width 570: "Show it" shows the preview at that question on an example route', (await page.isVisible('.wv-frame')) && (await inFrame('.wz-question').getAttribute('data-question')) === 'gate-feasibility' && (await page.isVisible('[data-sample-route]')), await text('.wv-preview').catch(() => ''));
    await page.click('[data-back-to-mine]');
    await page.waitForTimeout(500);
    check('width 570: "Back to my answers" brings the own route back, with all its answers', JSON.stringify(await ownRoute()) === JSON.stringify(mine), JSON.stringify({ mine, now: await ownRoute() }));
    // the cursor of the sidecar in a narrow view: a key of the page gives no note (the hidden preview cannot see a condition), a key of another page does
    await page.click('.wv-switch button:has-text("Sidecar")');
    await clickLine(new RegExp(`^  ${mine.question}:`));
    check('width 570: the cursor on the key of the question on the page gives no note', (await count('[data-cursor-away]')) === 0, await text('.wv-side').catch(() => ''));
    await clickLine(/^  gate-feasibility:/);
    check('width 570: the cursor on a question of another page gives the note in the sidecar pane', (await page.isVisible('[data-cursor-away]')) && (await page.isVisible('[data-show-place]')) && JSON.stringify(await ownRoute()) === JSON.stringify(mine));
    await page.click('.wv-switch button:has-text("Preview")');
    await page.setViewportSize({ width: 1360, height: 1348 });
    await page.waitForTimeout(500);
    await page.click('[data-follow]');
    await clickLine(/^  gate-feasibility:/);
    check('with "Follow the cursor" off, the cursor gives no note', (await count('[data-cursor-away]')) === 0);
    await page.click('[data-follow]');
    // a right click in the text opens the tools of the key; Shift and a right click give the menu of the browser
    const at = await putCursor(/^  gate-feasibility:/);
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await page.waitForSelector('.cp-menu');
    const tools = await page.locator('.cp-menu [role="menuitem"]').allTextContents();
    check('a right click on a key of the sidecar opens its tools', tools.some(t => /Show in the preview/.test(t)) && tools.some(t => /Copy reference/.test(t)), tools.join(' | '));
    await page.keyboard.press('Escape');
    await frame.locator('button:has-text("Start again")').first().click().catch(() => {});
    await page.waitForTimeout(300);
  }

  // ---------------------------------------------------------------- form mode with a sidecar
  await open('loan-pre-approval.dmn');
  await page.click('.views button:has-text("Wizard")');
  await page.waitForSelector('.wv-frame');
  await inFrame('.wz-title').waitFor();
  await waitStatus('ok');
  // The wizard opens on its start screen. The rest of this test is about the steps, so from here on
  // the start button is pressed whenever a wizard shows its start screen.
  check('the wizard opens on a start screen with a Start button', (await frame.locator('[data-action="start"]').count()) === 1);
  const pressStart = () => frame.locator('[data-action="start"]').first().click({ timeout: 250 }).catch(() => {});
  await pressStart();
  setInterval(pressStart, 350).unref();
  await inFrame('.wz-app-title').waitFor();
  check('the Wizard view runs the real wizard in form mode', (await page.getAttribute('[data-wizard-mode]', 'data-wizard-mode')) === 'form' && /Loan pre-approval/.test(await inFrame('.wz-app-title').textContent()) && /The loan/.test(await inFrame('.wz-title').textContent()));
  check('the labels of the fields come from the sidecar', /Loan amount/.test(await inFrame('.wz-card').textContent()) && /DKK/.test(await inFrame('.wz-card').textContent()));
  {
    const marks = await pathsNow();
    const gone = await missing();
    check('in form mode the preview marks the step, its fields and their labels with their keys', marks.some(p => /^steps\[\d+\]\.title$/.test(p)) && marks.some(p => /^steps\[\d+\]\.fields\.[^.]+\.label$/.test(p)) && !gone.length, `${marks.join(', ')} | not in the sidecar: ${gone.join(', ')}`);
  }
  // The editor draws only the lines that are on the screen, so the bold names are counted while it scrolls.
  const refs = await page.evaluate(async () => {
    const scroller = document.querySelector('.sc-editor .cm-scroller');
    const seen = new Set();
    for (let top = 0; top <= scroller.scrollHeight; top += Math.max(100, scroller.clientHeight - 60)) {
      scroller.scrollTop = top;
      await new Promise(r => setTimeout(r, 120));
      for (const el of document.querySelectorAll('.sc-editor .sc-ref')) seen.add(el.closest('.cm-line').textContent);
    }
    scroller.scrollTop = 0;
    await new Promise(r => setTimeout(r, 120));
    return seen.size;
  });
  check('the sidecar is in the editor, with names from the model in bold', (await count('.sc-editor .cm-line')) > 10 && refs >= 8, String(refs));
  check('the wizard style stays inside the preview frame', (await page.evaluate(() => !document.querySelector('style[data-wizard-style]') && !document.querySelector('.wz'))) && (await frame.locator('style[data-wizard-style]').count()) === 1);
  check('"where each part comes from" lists the model and the sidecar', /input data “Loan request”/.test(await text('.wv-src[data-from="model"]')) && /steps\[0\]\.title/.test(await text('.wv-src[data-from="sidecar"]')), await text('.wv-sources'));
  await shot('20-wizard-form');

  // an edit of the sidecar changes the preview, and the answers stay
  await inFrame('.wz-card input').fill('180000');
  await showSource('presentation.title');
  check('a click on a sidecar source shows that line in the editor', /^\s*title: Loan pre-approval/.test(await activeLine()), await activeLine());
  await page.keyboard.press('End'); await page.keyboard.type(' check');
  await frame.locator('.wz-app-title:has-text("Loan pre-approval check")').waitFor({ timeout: 8000 }).then(() => check('an edit of the sidecar shows in the preview', true), () => check('an edit of the sidecar shows in the preview', false));
  check('the answers stay when the preview starts again', (await inFrame('.wz-card input').inputValue()) === '180000', await inFrame('.wz-card input').inputValue());
  check('the edit makes the model dirty', (await st()).dirty);
  await tab('help');
  check('the help shows the key under the cursor', (await page.getAttribute('.wv-help', 'data-help')) === 'presentation.title' && /title of the wizard/i.test(await text('.wv-help')), await text('.wv-help'));
  // the editor draws only the lines near the screen: scroll until the line is drawn
  const radioLine = page.locator('.sc-editor .cm-line', { hasText: 'widget: radio' }).first();
  for (let i = 0; i < 30 && !(await radioLine.count()); i++) {
    await page.evaluate(() => { document.querySelector('.sc-editor .cm-scroller').scrollTop += 120; });
    await page.waitForTimeout(80);
  }
  await radioLine.hover({ position: { x: 90, y: 8 } });
  await page.waitForSelector('.sc-hover', { timeout: 4000 }).then(() => {}, () => {});
  check('a hover over a key shows its help', /widget/.test((await text('.sc-hover').catch(() => '')) ?? ''), (await text('.sc-hover').catch(() => 'no tooltip')) ?? '');
  await page.mouse.move(5, 5);

  // a problem shows at its place, in the list, and the list jumps to it
  await page.waitForTimeout(1700); // a new undo step
  await tab('sources');
  await showSource('steps[0]');
  await page.keyboard.press('End'); await page.keyboard.type('x');
  await waitStatus('errors');
  await page.waitForSelector('.sc-editor .cm-lintRange-error', { timeout: 4000 }).catch(() => {}); // the mark comes a moment after the list
  check('a wrong name shows as a problem in the editor and in the list', (await count('.sc-editor .cm-lintRange-error')) >= 1 && (await count('.wv-problems li.error')) === 1 && /no input data with the name "Loan requestx"/.test(await text('.wv-problems')), await text('.wv-problems').catch(() => ''));
  check('the preview keeps the last version that worked and says so', (await count('[data-preview-stale]')) === 1 && /last version that worked/.test(await text('[data-preview-stale]')) && /The loan/.test(await inFrame('.wz-title').textContent()));
  await shot('21-wizard-problem');
  await page.keyboard.press('Control+Home');
  await page.click('.wv-problems .wv-problem'); await page.waitForTimeout(200);
  check('a click on a problem jumps to its line', /input: Loan requestx/.test(await activeLine()), await activeLine());
  await page.keyboard.press('Control+z');
  await waitStatus('ok');
  check('Ctrl Z in the editor is the undo of the workbench', /input: Loan request$/m.test((await st()).sidecar) && /title: Loan pre-approval check/.test((await st()).sidecar));

  // the Look tab: the keys of look as controls; the preview shows a change at once, and the answers stay
  await page.waitForTimeout(1700); // a new undo step
  const beforeLook = (await st()).sidecar;
  await page.click('[data-side-tab="look"]');
  await page.waitForSelector('[data-look-panel]');
  check('the Look tab shows the controls in place of the text', !(await page.isVisible('.sc-editor')) && (await count('[data-look-panel] [data-look]')) >= 8);
  await page.click('[data-look="layout"] button[data-value="document"]');
  await frame.locator('.wz.wz-layout-document').waitFor({ timeout: 8000 }).then(() => check('a layout in the Look tab shows in the preview', true), () => check('a layout in the Look tab shows in the preview', false));
  check('the layout is in the sidecar text, and the answers stay', /\nlook:\n  layout: document\n/.test((await st()).sidecar) && (await inFrame('.wz-card input').inputValue()) === '180000', (await st()).sidecar.slice(-80));
  // the steps in the document layout: "Up to this step" is navigation.style none, and the lines of the steps to come go
  check('the Look tab offers the steps of the document layout', (await text('[data-look="nav-style"]')).includes('Up to this step') && (await frame.locator('.wz-doc-step.is-later').count()) >= 1);
  check('the Look tab says that the wide styles are choices of the layout Card', (await text('[data-look="nav-style"]')).includes('Tabs, Columns, Overview and At the left are choices of the layout Card.'), await text('[data-look="nav-style"]'));
  await page.click('[data-look="nav-style"] button[data-value="none"]');
  await page.waitForFunction(() => /\nnavigation:\n  style: none\n/.test(window.__workbench.getState().sidecar));
  await frame.locator('.wz-doc-here').waitFor({ timeout: 8000 });
  await page.waitForTimeout(600);
  check('navigation.style none takes away the steps to come in the document layout', (await frame.locator('.wz-doc-step.is-later').count()) === 0 && (await inFrame('.wz-card input').inputValue()) === '180000');
  await page.locator('[data-look="nav-style"]').scrollIntoViewIfNeeded();
  await shot('21a-wizard-look-steps');
  await page.click('[data-look="nav-progress"] button[data-value="none"]');
  await page.waitForFunction(() => /\n  progress: none\n/.test(window.__workbench.getState().sidecar));
  await page.click('[data-look="nav-style"] button[data-value="page"]');
  await page.click('[data-look="nav-progress"] button[data-value="steps"]');
  await page.waitForFunction(() => !/\nnavigation:/.test(window.__workbench.getState().sidecar)).then(() => check('the default steps take navigation out of the sidecar', true), () => check('the default steps take navigation out of the sidecar', false));
  // look.fields: one field in each row, then back to the default
  await page.click('[data-look="fields"] button[data-value="single"]');
  await page.waitForFunction(() => /\n  fields: single\n/.test(window.__workbench.getState().sidecar)).then(() => check('look.fields is in the sidecar text', true), () => check('look.fields is in the sidecar text', false));
  await frame.locator('.wz.wz-fields-single').waitFor({ timeout: 8000 }).then(() => check('one field in each row shows in the preview', true), () => check('one field in each row shows in the preview', false));
  await page.click('[data-look="fields"] button[data-value="columns"]');
  await page.waitForFunction(() => !/\n  fields:/.test(window.__workbench.getState().sidecar)).then(() => check('the default fields take the key out again', true), () => check('the default fields take the key out again', false));
  // look.buttons: the place of the buttons of the result page, then back to the default bar
  check('the buttons of the result page are in the bar by default', (await page.getAttribute('[data-look="buttons"] button[data-value="bar"]', 'aria-pressed')) === 'true');
  await page.click('[data-look="buttons"] button[data-value="top"]');
  await page.waitForFunction(() => /\n  buttons: top\n/.test(window.__workbench.getState().sidecar)).then(() => check('look.buttons is in the sidecar text', true), () => check('look.buttons is in the sidecar text', false));
  check('the note says where the buttons are', /under the result/.test(await text('[data-look="buttons"] .wl-note')), await text('[data-look="buttons"] .wl-note'));
  await page.click('[data-look="buttons"] button[data-value="bar"]');
  await page.waitForFunction(() => !/\n  buttons:/.test(window.__workbench.getState().sidecar)).then(() => check('the default bar takes the key out again', true), () => check('the default bar takes the key out again', false));
  // the language of the built-in words, and the Print button of the result page
  await page.click('[data-look="language"] button[data-value="da"]');
  await page.waitForFunction(() => /\nlanguage: da\n/.test(window.__workbench.getState().sidecar)).then(() => check('the language is in the sidecar text', true), () => check('the language is in the sidecar text', false));
  await page.click('[data-look="language"] button[data-value="en"]');
  check('the sample has the Print button', (await page.getAttribute('[data-look="print"] button[data-value="on"]', 'aria-pressed')) === 'true');
  await page.click('[data-look="print"] button[data-value="off"]');
  await page.waitForFunction(() => !/\nexport:/.test(window.__workbench.getState().sidecar)).then(() => check('no Print button takes export out of the sidecar', true), () => check('no Print button takes export out of the sidecar', false));
  await page.click('[data-look="print"] button[data-value="on"]');
  await page.waitForFunction(() => /\nexport:\n  explicitActions: \[print\]\n/.test(window.__workbench.getState().sidecar)).then(() => check('the Print button is back in the sidecar', true), () => check('the Print button is back in the sidecar', false));
  await page.fill('#wl-accent-text', '#2E7D4F');
  await page.waitForFunction(() => /accent: ["']#2E7D4F["']/.test(window.__workbench.getState().sidecar));
  await page.waitForTimeout(600);
  check('an accent colour shows in the preview', (await inFrame('[data-action="next"]').evaluate(el => getComputedStyle(el).backgroundColor)) === 'rgb(46, 125, 79)');
  const forward = await inFrame('[data-action="next"]').getAttribute('data-src');
  check('the button that goes forward has the key of its word', /^(labels|presentation)\.(next|showResult)$/.test(forward ?? ''), String(forward));
  await page.fill('#wl-accent-text', '#FFD700');
  check('a colour that is too light is not written, and the note says why', /too light/.test(await text('[data-look="accent"] .wl-note')) && /#2E7D4F/.test((await st()).sidecar), await text('[data-look="accent"] .wl-note'));
  check('the help panel is off in a form', await page.isDisabled('[data-look="help"] button[data-value="panel"]'));
  await shot('21b-wizard-look');
  // the text of the logo: what is typed stays while the preview starts again after the file name
  await page.fill('#wl-logo', 'logo.svg');
  await page.press('#wl-logo', 'Tab');
  await page.click('#wl-logo-alt');
  await page.keyboard.type('Example Bank', { delay: 60 });
  await page.waitForTimeout(500);
  check('the text of the logo stays while the preview starts again', (await page.inputValue('#wl-logo-alt')) === 'Example Bank', await page.inputValue('#wl-logo-alt'));
  await page.press('#wl-logo-alt', 'Tab');
  check('the logo and its text are in the sidecar', /\n  logo:\n    file: logo\.svg\n    alt: Example Bank\n/.test((await st()).sidecar), (await st()).sidecar.slice(-160));
  await page.fill('#wl-logo', '');
  await page.press('#wl-logo', 'Tab');
  await page.click('[data-look="accent"] [data-action="accent-default"]');
  await page.click('[data-look="layout"] button[data-value="card"]');
  // the styles of the steps in the card layout: columns writes the key, and tabs (the default) takes it away
  await page.click('[data-look="nav-style"] button[data-value="columns"]');
  await page.waitForFunction(() => /\nnavigation:\n  style: columns\n/.test(window.__workbench.getState().sidecar)).then(() => check('the Look tab writes navigation.style columns', true), () => check('the Look tab writes navigation.style columns', false));
  await frame.locator('.wz-col-here, .wz-doc-here').first().waitFor({ timeout: 8000 }).then(() => check('the columns show in the preview (as columns, or as rows in a narrow preview)', true), () => check('the columns show in the preview (as columns, or as rows in a narrow preview)', false));
  await page.click('[data-look="nav-style"] button[data-value="tabs"]');
  await page.waitForFunction(text => window.__workbench.getState().sidecar === text, beforeLook, { timeout: 4000 }).then(() => check('the defaults take look out of the sidecar again', true), () => check('the defaults take look out of the sidecar again', false));
  await page.click('[data-side-tab="text"]');
  check('the Text tab shows the editor again', await page.isVisible('.sc-editor'));

  // completion: a field name from the model, then a key and a built-in word
  await tab('sources');
  await showSource('steps[0].fields.months');
  await page.keyboard.press('End');
  for (let i = (await activeLine()).trim().length; i > 0; i--) await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.type('mo');
  await page.waitForSelector('.cm-tooltip-autocomplete li'); await page.waitForTimeout(200); // the list takes a key press a moment after it opens
  check('completion offers the field names of the input', /months/.test(await text('.cm-tooltip-autocomplete')) && /field name in the model/.test(await text('.cm-tooltip-autocomplete')), await text('.cm-tooltip-autocomplete'));
  await page.keyboard.press('Enter');
  check('a field from the completion comes with a label', /^\s*months: \{label: Months\}/.test(await activeLine()), await activeLine());
  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
  await page.keyboard.type('lab');
  await page.waitForSelector('.cm-tooltip-autocomplete li'); await page.waitForTimeout(200);
  check('completion offers the keys that fit at the cursor', /labels/.test(await text('.cm-tooltip-autocomplete li')), await text('.cm-tooltip-autocomplete'));
  await page.keyboard.press('Enter');
  await page.keyboard.type('ne');
  await page.waitForSelector('.cm-tooltip-autocomplete li:has-text("next")'); await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Continue');
  await frame.locator('button:has-text("Continue")').first().waitFor({ timeout: 8000 }).then(() => check('a key from the completion changes the button of the preview', true), () => check('a key from the completion changes the button of the preview', false));
  check('the sidecar has the new block', /\nlabels:\n  next: Continue/.test((await st()).sidecar), (await st()).sidecar.slice(-80));

  // save writes the sidecar next to the model
  await page.keyboard.press('Control+s'); await page.waitForTimeout(700);
  const savedSidecar = lf(await readFile(join(ws, 'models', 'loan-pre-approval.wizard.yaml'), 'utf8'));
  check('Ctrl S saves the sidecar with the model', savedSidecar.includes('title: Loan pre-approval check') && savedSidecar.includes('next: Continue') && savedSidecar.includes('# Form mode sidecar') && !(await st()).dirty);
  check('the file list knows the sidecar', await page.evaluate(() => window.__workbench.getState().files.find(f => f.path.endsWith('loan-pre-approval.dmn'))?.hasSidecar === true));

  // unsaved sidecar changes: the question before another model opens
  await page.click('.sc-editor .cm-content'); await page.keyboard.press('Control+End'); await page.keyboard.type('# note');
  await page.keyboard.press('Control+k'); await page.keyboard.type('order-price.dmn'); await page.keyboard.press('Enter');
  await page.waitForSelector('.dialog.confirm');
  check('a sidecar change that is not saved asks before another model opens', /not saved/.test(await text('.dialog.confirm')) && (await st()).file.includes('loan'));
  await page.click('.dialog.confirm button:has-text("Stay here")');
  await page.click('.sc-editor .cm-content'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  s = await st();
  check('undo takes the sidecar back to the saved text', !s.dirty && !s.sidecar.includes('# note'), JSON.stringify({ dirty: s.dirty, undo: s.undo, tail: s.sidecar.slice(-60) }));

  // a run of the form wizard becomes a test case
  check('"Save as test case" waits for the result page', await page.isDisabled('[data-save-run]'));
  // the selected test case is the example of the wizard: its own button fills each step
  check('the workbench has no second button for test case values', (await count('.wv-bar button:has-text("Use test case values")')) === 0);
  // on a slow machine the first click can come before the wizard frame has the selected test case
  for (let i = 0; i < 5; i++) {
    await frame.locator('[data-action="example"]').first().click();
    if (await inFrame('.wz-notice').waitFor({ timeout: 3000 }).then(() => true, () => false)) break;
  }
  check('"Use example values" in the wizard fills the step with the selected test case', (await inFrame('.wz-card input').inputValue()) !== '' && /Example values are filled in/.test(await inFrame('.wz-notice').textContent()), await inFrame('.wz-card input').inputValue());
  await frame.locator('button:has-text("Continue")').first().click();
  await inFrame('.wz-title:has-text("The applicant")').waitFor();
  const choiceMarks = await frame.locator('[data-field="Applicant.employment"] [data-src]').evaluateAll(els => els.map(e => e.dataset.src.replace(/^steps\[1\]\.fields\.employment\./, '')));
  check('each answer of a choice in a form has its key in choices, with its label and description', ['choices.Employed', 'choices.Employed.label', 'choices.Employed.description', 'choices.Student', 'choices.Retired.description'].every(p => choiceMarks.includes(p)), choiceMarks.join(', '));
  await frame.locator('[data-action="example"]').first().click();
  await frame.locator('[data-action="next"]').first().click();
  await inFrame('.wz-result').waitFor({ timeout: 8000 });
  check('the result page shows the result with the text from the sidecar', /pre-approved|must review/.test(await inFrame('.wz-result').textContent()), (await inFrame('.wz-result').textContent()).slice(0, 120));
  await shot('22-wizard-result');
  const before = (await st()).cases;
  await page.click('[data-save-run]'); await page.waitForTimeout(400);
  s = await st();
  check('a finished run becomes a test case with the results as expected values', s.cases === before + 1 && typeof s.lastCase.inputs['Loan request']?.amount === 'number' && typeof s.lastCase.expect['Pre-approval'] === 'string' && 'Affordability' in s.lastCase.expect && s.lastPass === true, JSON.stringify(s.lastCase));
  await page.locator('.rail-head').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);

  // a rename in the model changes the sidecar in the same undo step
  await page.click('.views button:has-text("Focus")');
  await page.keyboard.press('Control+k'); await page.keyboard.type('Data types'); await page.keyboard.press('Enter');
  await page.waitForSelector('.type-card');
  const field = page.locator('.type-card:has(input[aria-label="Type name"][value="tApplicant"]) input[aria-label="Field name"]').first();
  const oldField = await field.inputValue();
  await field.fill('age in years'); await field.press('Tab'); await page.waitForTimeout(300);
  s = await st();
  check('a renamed type field gets its new name in the sidecar', oldField === 'age' && /^      age in years: \{label: Age, unit: years\}/m.test(s.sidecar) && !/^      age:/m.test(s.sidecar), s.sidecar.split('\n').filter(l => /Age/.test(l)).join('|'));
  // the new name also goes to the FEEL text and to the test cases, so the results stay as they were
  const uses = await page.evaluate(() => {
    const s = window.__workbench.getState();
    const text = JSON.stringify(s.model.drgElements);
    return { feel: text.includes('Applicant.age in years') && !/Applicant\.age(?! in years)/.test(text), cases: s.tests.cases.every(c => !c.inputs.Applicant || ('age in years' in c.inputs.Applicant && !('age' in c.inputs.Applicant))), errors: s.results.filter(r => r.error).length };
  });
  check('a renamed type field gets its new name in the FEEL text and in the test cases', uses.feel && uses.cases && uses.errors === 0, JSON.stringify(uses));
  await page.locator('.focus-head').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  s = await st();
  check('one undo takes the field and the sidecar back', /^      age: \{label: Age, unit: years\}/m.test(s.sidecar) && !s.dirty, String(s.dirty));
  const rename = await action('propose_change', { title: 'Rename the applicant', operations: [{ op: 'rename_element', element: 'Applicant', name: 'Customer' }, { op: 'rename_element', element: 'Pre-approval', name: 'Loan answer' }] });
  check('a proposal with a rename also proposes the sidecar change', rename.result?.changes?.some(c => /wizard sidecar changes: 2 lines added, 2 removed/.test(c)) && rename.result?.wizardWithThisChange?.ok === true, JSON.stringify(rename.result ?? rename.error).slice(0, 400));
  await page.click('.proposal button:text-is("Accept")'); await page.waitForTimeout(400);
  s = await st();
  check('the renames are in the sidecar after accept', /- input: Customer/.test(s.sidecar) && /decision: Loan answer/.test(s.sidecar) && s.names.includes('Customer'));
  await page.click('.views button:has-text("Wizard")');
  await waitStatus('ok');
  check('the wizard still works after the rename', /Loan pre-approval check/.test(await inFrame('.wz-app-title').textContent()));
  await page.locator('.wv-bar h1').click();
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  s = await st();
  check('one undo takes the renames back in the model and in the sidecar', /- input: Applicant/.test(s.sidecar) && /decision: Pre-approval/.test(s.sidecar) && s.names.includes('Applicant') && !s.dirty);

  // the agent: read, check and propose a sidecar change
  const got = (await action('get_wizard_sidecar')).result;
  check('get_wizard_sidecar gives the text, the mode, the names and the format', got?.mode === 'form' && got.sidecar.includes('Loan pre-approval check') && got.namesInTheModel.inputData.some(i => i.name === 'Applicant' && i.fields.some(f => f.field === 'monthly income')) && /steps \(list\)/.test(got.format) && got.problems.length === 0, JSON.stringify(got)?.slice(0, 300));
  const draft = (await action('validate_wizard', { sidecar: 'mode: form\nsteps:\n  - input: Nobody\n' })).result;
  check('validate_wizard checks a draft and says where the problem is', draft?.ok === false && draft.problems[0]?.line === 3 && /Nobody/.test(draft.problems[0].message), JSON.stringify(draft));
  check('validate_wizard checks the sidecar of the workbench', (await action('validate_wizard')).result?.ok === true);
  const bad = await action('propose_change', { title: 'Broken sidecar', sidecar: 'mode: form\nsteps:\n  - input: Nobody\n' });
  check('a proposal says what the wizard check finds with the change', bad.result?.wizardWithThisChange?.ok === false && (await st()).view === 'wizard', JSON.stringify(bad.result ?? bad.error).slice(0, 300));
  await page.click('.proposal button:has-text("Reject")');
  const prop = await action('propose_change', { title: 'A clearer intro', description: 'Says what the user gets.', operations: [{ op: 'set_sidecar', path: ['steps', 0, 'intro'], value: 'Five questions. You get an answer at once.' }, { op: 'set_sidecar', path: ['steps', 1, 'fields', 'age', 'help'], value: 'In whole years.' }] });
  await page.waitForSelector('.sc-diff');
  check('a proposed sidecar change shows as a diff', !!prop.result?.proposalId && (await count('.sc-diff-line.add')) === 2 && (await count('.sc-diff-line.remove')) === 2 && /Five questions/.test(await text('.sc-diff')) && !(await st()).sidecar.includes('Five questions'), JSON.stringify(prop.result ?? prop.error).slice(0, 300));
  await frame.locator('text=Five questions. You get an answer at once.').first().waitFor({ timeout: 8000 }).then(() => check('the preview shows the wizard with the proposal', true), () => check('the preview shows the wizard with the proposal', false));
  await shot('23-wizard-proposal');
  await page.click('.proposal button:text-is("Accept")'); await page.waitForTimeout(400);
  s = await st();
  check('accept puts the change into the sidecar and keeps the comments', s.sidecar.includes('intro: Five questions. You get an answer at once.') && s.sidecar.includes('help: In whole years.') && s.sidecar.includes('# Form mode sidecar') && (await count('.sc-editor')) === 1 && s.dirty);

  // Build HTML file
  const html = join(ws, 'models', 'loan-pre-approval.wizard.html');
  const refused = await action('build_wizard');
  check('build_wizard is refused while there are unsaved changes', /unsaved changes/.test(refused.error ?? ''), JSON.stringify(refused));
  await page.click('[data-build]');
  await page.waitForSelector('.dialog.confirm');
  check('"Build HTML file" asks to save first', /Save before the build/.test(await text('.dialog.confirm')));
  await page.click('.dialog.confirm button:has-text("Save and build")');
  await page.waitForSelector('[data-build="ok"]', { timeout: 20000 });
  const size = await stat(html).then(x => x.size, () => 0);
  check('the build writes <name>.wizard.html next to the model and shows size and path', size > 100000 && /Built loan-pre-approval\.wizard\.html/.test(await text('[data-build="ok"]')) && /KB|MB/.test(await text('[data-build="ok"]')) && (await text('.wv-build-path')).replace(/\\/g, '/').endsWith('models/loan-pre-approval.wizard.html') && !(await st()).dirty, `${size} ${await text('[data-build="ok"]')}`);
  await shot('24-wizard-built');
  const href = await page.getAttribute('[data-open-built]', 'href');
  // "Open the file" asks the host to open the file. The dev server opens no program: it keeps what was asked.
  await page.click('[data-open-built]'); await page.waitForTimeout(400);
  const opened = (await (await fetch(URL + 'dev/opened')).json()).opened;
  check('"Open the file" asks the host to open the built file in the browser of the user', opened.length === 1 && opened[0] === 'models/loan-pre-approval.wizard.html' && /opens in your browser/.test(await text('.toast')), JSON.stringify(opened));
  const built = await page.context().newPage();
  const builtErrors = [];
  built.on('pageerror', e => builtErrors.push(e.message));
  built.on('console', m => { if (m.type() === 'error') builtErrors.push(m.text()); });
  await built.goto(URL + href);
  await built.waitForSelector('.wz-title');
  check('the built file opens on its first screen', (await built.locator('.wz-start [data-action="start"]').count()) === 1 && /Loan pre-approval check/.test(await built.textContent('.wz-start .wz-title')));
  await built.locator('[data-action="start"]').click();
  await built.locator('.wz-card input').first().fill('1000');
  check('"Open the file" shows the built file through the extension server, and it runs', /Loan pre-approval check/.test(await built.textContent('.wz-app-title')) && /Five questions/.test(await built.textContent('.wz')) && builtErrors.length === 0, builtErrors.join(' | '));
  await built.goto(pathToFileURL(html).href);
  await built.waitForSelector('.wz-title');
  await built.locator('[data-action="start"]').click();
  for (const [i, value] of ['180000', '0.041', '240'].entries()) await built.locator('.wz-card input').nth(i).fill(value);
  await built.locator('.wz-actions button').last().click();
  await built.waitForSelector('.wz-title:has-text("The applicant")');
  check('the built file runs from disk without the workbench', builtErrors.length === 0, builtErrors.join(' | '));
  // the steps as tabs (the default style): all tabs in a wide wizard; tabs that scroll in a narrower one, with the tab of the page in view
  const tabs = () => built.evaluate(() => {
    const nav = document.querySelector('.wz-tabs');
    const here = nav?.querySelector('[aria-current]');
    const box = nav?.getBoundingClientRect();
    const tab = here?.getBoundingClientRect();
    return { strip: !!nav?.classList.contains('is-strip'), count: nav?.querySelectorAll('.wz-tab').length ?? 0, done: nav?.querySelectorAll('button.wz-tab.is-done').length ?? 0, inView: !!(box && tab && tab.left >= box.left - 1 && tab.right <= box.right + 1), current: here?.querySelector('.wz-tab-title')?.textContent };
  });
  await built.setViewportSize({ width: 1400, height: 900 }); await built.waitForTimeout(300);
  const roomy = await tabs();
  await built.setViewportSize({ width: 560, height: 900 }); await built.waitForTimeout(300);
  const tight = await tabs();
  check('the steps of a form are tabs: all of them in a wide wizard, and they scroll with the tab of the page in view in a narrower one', !roomy.strip && roomy.count >= 3 && roomy.done === 1 && roomy.inView && tight.strip && tight.inView && /The applicant/.test(tight.current ?? ''), JSON.stringify({ roomy, tight }));
  await built.close();
  const viaAction = (await action('build_wizard')).result;
  check('build_wizard builts the saved wizard and gives path and size', viaAction?.ok === true && viaAction.path === 'models/loan-pre-approval.wizard.html' && viaAction.bytes === size && viaAction.mode === 'form', JSON.stringify(viaAction)?.slice(0, 200));
  await writeFile(join(ws, 'models', 'other.wizard.html'), '<!doctype html><title>x</title>');
  const outside = await fetch(URL + 'api/wizard/html?path=' + encodeURIComponent('../x.wizard.html'));
  const notBuilt = await fetch(URL + 'api/wizard/html?path=' + encodeURIComponent('models/other.wizard.html'));
  const wrongKind = await fetch(URL + 'api/file?path=' + encodeURIComponent('models/other.wizard.html'));
  check('only a file that the workbench built is served, and only inside the workspace', outside.status === 400 && notBuilt.status === 409 && wrongKind.status === 400, `${outside.status} ${notBuilt.status} ${wrongKind.status}`);
  await page.click('.wv-build button[aria-label="Close the build result"]');

  // the file watcher knows the sidecar
  await writeFile(join(ws, 'models', 'loan-pre-approval.wizard.yaml'), lf(await readFile(join(ws, 'models', 'loan-pre-approval.wizard.yaml'), 'utf8')).replace('Loan pre-approval check', 'Loan check from disk'));
  await page.waitForFunction(() => window.__workbench.getState().sidecar?.includes('Loan check from disk'), null, { timeout: 8000 }).then(() => check('a change of the sidecar file on disk loads into the workbench', true), () => check('a change of the sidecar file on disk loads into the workbench', false));

  // ---------------------------------------------------------------- a model without a sidecar
  await open('plain.dmn');
  await inFrame('.wz-title').waitFor();
  await waitStatus('ok');
  check('a model without a sidecar gives a form wizard from the names in the model', (await count('[data-no-sidecar]')) === 1 && /Works without a sidecar/.test(await text('[data-wizard-status]')) && /Order/.test(await inFrame('.wz-title').textContent()) && (await st()).sidecar === null);
  await shot('25-wizard-no-sidecar');
  await page.click('[data-create="form"]');
  await page.waitForSelector('.sc-editor .cm-line');
  await waitStatus('ok');
  s = await st();
  check('"Create sidecar" makes a starter from the model that has no problems', /^steps:\n  - input: Order/m.test(s.sidecar) && /amount: \{label: Amount\}/.test(s.sidecar) && s.dirty && (await count('.wv-problems li')) === 0, s.sidecar);
  await page.locator('.wv-bar h1').click();
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  check('undo takes the new sidecar away again', (await st()).sidecar === null && !(await st()).dirty && (await count('[data-no-sidecar]')) === 1);

  // ---------------------------------------------------------------- guided mode
  await open('example-report-delivery.dmn');
  await page.waitForSelector('[data-wizard-mode="guided"]');
  await inFrame('.wz-title').waitFor();
  await waitStatus('ok');
  const firstQuestion = await inFrame('.wz-title').textContent();
  check('a guided sidecar gives the guided wizard, driven by the intake decision', /Report delivery guide/.test(await inFrame('.wz-app-title').textContent()) && firstQuestion.length > 5 && /asks for “/.test(await text('.wv-src[data-from="model"]')) && /questions\./.test(await text('.wv-src[data-from="sidecar"]')), await text('.wv-sources'));
  await shot('26-wizard-guided');
  const answer = async () => { const t = await inFrame('.wz-title').textContent(); await frame.locator('.wz-options .wz-option').first().click(); await frame.locator('.wz-title').first().waitFor(); await page.waitForTimeout(250); return t; };
  await answer(); await answer();
  const third = await inFrame('.wz-title').textContent();
  check('answers move the guide on', third !== firstQuestion, `${firstQuestion} -> ${third}`);
  await page.click('.wv-bar button:has-text("Copy answer log")'); await page.waitForTimeout(300);
  const log = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  let events = [];
  try { events = JSON.parse(log); } catch { /* checked below */ }
  check('"Copy answer log" puts the answers on the clipboard as JSON', Array.isArray(events) && events.length === 2 && Array.isArray(events[0].question), log.slice(0, 200));
  // an edit of the sidecar keeps the route
  await page.click('.sc-editor .cm-content'); await page.keyboard.press('Control+End'); await page.keyboard.type('# a note');
  await page.waitForTimeout(900);
  check('the answers of a guided wizard stay when the sidecar changes', (await inFrame('.wz-title').textContent()) === third, await inFrame('.wz-title').textContent());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(600);
  await frame.locator('button:has-text("Start again")').first().click();
  await page.waitForTimeout(300);
  check('"Start again" goes back to the first question', (await inFrame('.wz-title').textContent()) === firstQuestion);
  await page.click('.wv-bar button:has-text("Load answer log")');
  await page.waitForSelector('.log-dialog');
  await page.fill('#log-text', '[{"question": ["nothing", null, null], "answer": "x"}]');
  await page.click('.log-dialog button:has-text("Load")');
  check('a log that does not fit is refused with the reason', /Event 1 answers/.test(await text('.log-dialog [role="alert"]')), await text('.log-dialog [role="alert"]').catch(() => ''));
  await shot('27-wizard-log');
  await page.fill('#log-text', JSON.stringify(events));
  await page.click('.log-dialog button:has-text("Load")');
  await page.waitForTimeout(400);
  check('"Load answer log" plays the route again', (await count('.log-dialog')) === 0 && (await inFrame('.wz-title').textContent()) === third, await inFrame('.wz-title').textContent());

  // ---------------------------------------------------------------- preview and sidecar find each other
  await linkChecks();

  // a model with an intake decision and no sidecar: the guided starter
  await open('intake-only.dmn');
  await page.waitForSelector('[data-create="guided"]');
  check('a model with an intake decision offers a guided sidecar', /looks like an intake decision/.test(await text('[data-no-sidecar]')));
  await page.click('[data-create="guided"]');
  await page.waitForSelector('[data-wizard-mode="guided"]');
  s = await st();
  check('the guided starter names the intake decision, the questions and the results of the model', /intakeDecision: reportIntake/.test(s.sidecar) && /delivery-design:/.test(s.sidecar) && /REDESIGN:/.test(s.sidecar) && /file: intake-only\.dmn/.test(s.sidecar), s.sidecar.slice(0, 300));
  await page.locator('.wv-bar h1').click();
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);

  // Ask Copilot has requests for the wizard
  await open('loan-pre-approval.dmn');
  await waitStatus('ok');
  await page.click('.ask-btn');
  await page.waitForSelector('.ask-dialog');
  check('Ask Copilot has the wizard requests in the Wizard view', (await count('[data-preset="sidecar-first"]')) === 1 && (await count('[data-preset="sidecar-wording"]')) === 1 && (await count('[data-preset="sidecar-problem"]')) === 0);
  await page.click('[data-preset="sidecar-wording"]');
  await page.click('.ask-dialog button:has-text("Make the request")');
  await page.waitForSelector('.answer');
  const asks = (await (await fetch(URL + 'dev/asks')).json()).asks;
  const prompt = asks[asks.length - 1]?.prompt ?? '';
  check('the wizard request has the sidecar text and how to change it', /Improve the wording/.test(prompt) && /Wizard: form mode/.test(prompt) && /```yaml[\s\S]*presentation:/.test(prompt) && /propose_change with "sidecar"/.test(prompt) && /validate_wizard/.test(prompt), prompt.slice(0, 300));
  await page.click('.answer button[aria-label="Close the Copilot panel"]');
  await page.click('.sc-editor .cm-content'); await page.keyboard.press('Control+End'); await page.keyboard.type('nonsense: 1');
  await waitStatus('warnings');
  await tab('problems');
  await page.click('.wv-problems button[aria-label^="Ask Copilot to explain"]');
  await page.waitForSelector('.ask-dialog');
  check('a problem has its own entry to Ask Copilot', (await page.getAttribute('[data-preset="sidecar-problem"]', 'aria-checked')) === 'true' && /nonsense/.test(await page.inputValue('#ask-text')), await page.inputValue('#ask-text'));
  await page.keyboard.press('Escape');
  await page.click('.sc-editor .cm-content'); await page.keyboard.press('Control+z'); await page.waitForTimeout(300);

  // ---------------------------------------------------------------- a large model: lists, example values, the result
  const samples = new globalThis.URL('../samples/', import.meta.url);
  await writeFile(join(ws, 'models', 'zz-fleet.dmn'), await readFile(new globalThis.URL('fleet-insurance.dmn', samples), 'utf8'));
  await writeFile(join(ws, 'models', 'zz-fleet.tests.yaml'), (await readFile(new globalThis.URL('fleet-insurance.tests.yaml', samples), 'utf8')).replace('model: fleet-insurance.dmn', 'model: zz-fleet.dmn')
    // the second case fails on a group: the count is 2
    .replace('      Quote decision: "Accept"\n', '      Quote decision: "Accept"\n      Fleet statistics: {"count": 3, "total": 70000}\n'));
  await open('zz-fleet.dmn');

  // ---------------------------------------------------------------- readable values: summaries in the test cases table, and the value viewer
  await page.click('.views button:has-text("Split")');
  await page.waitForSelector('.cases tbody tr');
  const firstRow = page.locator('.cases tbody tr').first();
  const rowText = await firstRow.textContent();
  check('a list or a group in the test cases table is a summary, and a single value is text for people', (await firstRow.locator('.vsum').count()) > 5 && /6 rows/.test(rowText) && /Decline/.test(rowText) && !/"Decline"|\[\{/.test(rowText), rowText);
  await firstRow.locator('.vsum[data-shape="table"]', { hasText: '6 rows' }).first().click();
  await page.waitForSelector('.value-viewer');
  check('a click on a summary opens the value viewer with the value as a table', (await count('.value-viewer .v-table tbody tr')) === 6 && /Vehicle premiums/.test(await text('.value-viewer h2')) && /Mixed fleet/.test(await text('.value-viewer .vv-title p')), await text('.value-viewer'));
  check('the table has the names of the model as headers and no brackets', /Premium/.test(await text('.value-viewer .v-table thead')) && !/[\[\]{}"]/.test(await text('.value-viewer .v-table')), await text('.value-viewer .v-table'));
  await shot('27b-value-viewer');
  await page.click('.value-viewer .seg button:has-text("FEEL")');
  check('the FEEL switch shows the exact text of the engine', /^\[\{id: "t1"/.test(await text('.value-viewer .v-raw')), await text('.value-viewer .v-raw'));
  await page.keyboard.press('Escape');
  check('Escape closes the viewer and the summary has the focus again', (await count('.value-viewer')) === 0 && (await page.evaluate(() => document.activeElement?.classList.contains('vsum'))));
  check('the app remembers FEEL: single values in the table are FEEL text again', /"Decline"/.test(await firstRow.textContent()) && (await page.evaluate(() => localStorage.getItem('dmnwb.values.mode'))) === 'feel', await firstRow.textContent());
  await firstRow.locator('.vsum').first().click();
  await page.click('.value-viewer .seg button:has-text("Readable")');
  await page.click('.value-viewer .dialog-foot button:has-text("Close")');
  check('Readable is back for the table too', !/"Decline"/.test(await firstRow.textContent()) && (await count('.value-viewer')) === 0, await firstRow.textContent());

  // the Map and the live values: no FEEL text of a list or a group
  const chips = (await page.locator('.node .chip').allTextContents()).join(' | ');
  check('the Map shows a list or a group as its count, and a single value as text for people', /6 rows/.test(chips) && /Decline/.test(chips) && !/[\[{"]/.test(chips), chips);
  await page.click('.cases thead th:has-text("Quote summary")');
  await page.waitForSelector('.live .values');
  const liveText = await text('.live');
  check('the live values show summaries, and the result of the decision in view as rows of name and value', (await count('.live .values .vsum')) >= 3 && (await count('.live .big-value .v-group .v-row')) >= 6 && /1 Mar 2026/.test(liveText) && !/[\[{]|date\(/.test(liveText), liveText);
  await page.locator('.live .values .vsum[data-shape="table"]').first().click();
  await page.waitForSelector('.value-viewer [data-autofocus]:focus');
  check('a summary in the live values opens the viewer', (await count('.value-viewer .v-table tbody tr')) > 0, await text('.value-viewer').catch(() => 'no viewer'));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.value-viewer', { state: 'detached' });
  await shot('27d-live-values');

  // a failed check on a group of values: the result beside the expected value, with a mark on what differs
  const failedRow = page.locator('.cases tbody tr.failed').first();
  check('a failed check on a group says "expected … what differs?"', /expected 2 values · what differs\?/.test(await failedRow.locator('button.want').textContent()), await failedRow.textContent());
  await failedRow.locator('button.want').click();
  await page.waitForSelector('.value-viewer');
  check('the viewer shows the result and the expected value, and marks the value that differs', (await count('.value-viewer .vv-pair section')) === 2 && (await count('.value-viewer .v-row.v-diff')) === 2 && /1 value differs/.test(await text('.value-viewer .pill')) && /^Count: the result is 2\. The test case expects 3\.$/.test(await text('.value-viewer .vv-diffs')), await text('.value-viewer'));
  await shot('27c-value-differs');
  // Escape closes the viewer only when the focus is inside it: wait for the focus, and then for the viewer to go
  await page.waitForSelector('.value-viewer [data-autofocus]:focus');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.value-viewer', { state: 'detached' });
  await page.click('.rail-head button:has-text("Hide")');
  check('the one line of the hidden rail says where the value differs', /Fleet statistics is not as the test expects\. Count: the result is 2\. The test case expects 3\./.test(await text('.rail')), await text('.rail'));
  await page.click('.rail-head button[aria-expanded="false"]');

  // numbers and dates follow the language of the system: with Danish, 1. mar. 2026 and 95.000,00
  await page.evaluate(() => window.__workbench.setFormats('da-DK'));
  await page.locator('.cases tbody tr').first().locator('.vsum[data-shape="table"]').first().click();
  await page.waitForSelector('.value-viewer [data-autofocus]:focus');
  const dkTable = await page.locator('.value-viewer .v-table').first().innerText();
  const dkPage = await page.locator('body').innerText();
  check('with a Danish system, dates and numbers for people are Danish', /1\. mar\.? 2026/.test(dkPage) && !/1 Mar 2026/.test(dkPage) && /0,0\d/.test(dkTable), `${dkTable.slice(0, 300)} / ${dkPage.slice(0, 300)}`);
  await page.click('.value-viewer .seg button:has-text("FEEL")');
  check('FEEL text stays exact, with a point', /0\.0\d/.test(await text('.value-viewer')) && !/0,0\d/.test(await text('.value-viewer')), await text('.value-viewer'));
  await page.click('.value-viewer .seg button:has-text("Readable")');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__workbench.setFormats('neutral'));

  // the test case editor: a list is a table with rows to add and remove, not JSON text
  // (a double click on the row can land on a summary button, which opens the viewer)
  await page.locator('.cases tbody tr.failed').first().locator('button[aria-label^="Edit case"]').click();
  await page.waitForSelector('.case-dialog');
  const vehicles = page.locator('.case-dialog .list-field[data-list="table"]').first();
  const fieldTexts = await page.locator('.case-dialog input[type="text"]').evaluateAll(els => els.map(e => e.value));
  check('the test case editor has no list or group as text', (await vehicles.locator('tbody tr').count()) > 0 && !fieldTexts.some(t => /^\s*[[{]/.test(t)), JSON.stringify(fieldTexts).slice(0, 300));
  const rowsBefore = await vehicles.locator('tbody tr').count();
  await vehicles.locator('button:has-text("Add row")').click();
  check('"Add row" adds a row to the table', (await vehicles.locator('tbody tr').count()) === rowsBefore + 1);
  await vehicles.locator('tbody tr').last().locator('button[aria-label^="Remove row"]').click();
  check('a row can be removed', (await vehicles.locator('tbody tr').count()) === rowsBefore);
  await vehicles.locator('button:has-text("Edit as FEEL")').click();
  check('"Edit as FEEL" has the list as FEEL text', /^\[\{/.test(await vehicles.locator('.feel-field input').inputValue()), await vehicles.textContent());
  await vehicles.locator('button:has-text("Edit as a table")').click();
  const box = page.locator('.case-dialog .expect-box').first();
  check('an expected group of values shows as rows of name and value, with what differs', (await box.locator('.v-row').count()) === 2 && /Use the result/.test(await box.textContent()) && /What differs\?/.test(await box.textContent()), await box.textContent());
  await box.locator('button:has-text("Edit")').click();
  check('"Edit" gives a field for each expected value', (await box.locator('.field-grid .field input').count()) === 2, await box.textContent());
  await shot('27e-case-editor');
  await box.locator('button:has-text("Done")').click();
  await page.click('.case-dialog .dialog-foot button:has-text("Done")');
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  check('undo takes the row that was added and removed back', !(await st()).dirty);
  // back to the first test case (its edit button selects it)
  await page.locator('.cases tbody tr').first().locator('button[aria-label^="Edit case"]').click();
  await page.click('.case-dialog .dialog-foot button:has-text("Done")');

  await page.click('.views button:has-text("Wizard")').catch(() => {});
  await waitStatus('warnings').catch(() => waitStatus('ok'));
  await inFrame('.wz-step').waitFor({ timeout: 8000 });
  const frameWide = () => page.frames().find(f => /wizard-frame/.test(f.url())).evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('a large model without a sidecar: the first step has friendly empty lists', /No vehicles yet/.test(await inFrame('.wz-card').textContent()) && /Add a driver/.test(await inFrame('.wz-card').textContent()), (await inFrame('.wz-card').textContent()).slice(0, 200));
  await tab('sources');
  check('the first screen and the steps are in "where each part comes from"', /input data “Fleet”/.test(await text('.wv-src[data-from="model"]')), await text('.wv-sources'));
  await frame.locator('[data-action="example"]').first().click();
  check('the selected test case fills the lists of the step', (await frame.locator('[data-list="Fleet.vehicles"] [data-item]').count()) === 6 && (await frame.locator('[data-list="Fleet.drivers"] [data-item]').count()) >= 3, String(await frame.locator('[data-list="Fleet.vehicles"] [data-item]').count()));
  await frame.locator('[data-list="Fleet.drivers"] .wz-item-toggle').nth(1).click();
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(500);
    if (width < 900) await page.click('.wv-switch button:has-text("Preview")').catch(() => {});
    await page.waitForTimeout(300);
    check(`width ${width}: the lists of the large model fit the preview`, (await frameWide()) <= 0, String(await frameWide()));
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.waitForTimeout(400);
  await shot('28-wizard-fleet-step');
  for (let i = 0; i < 3; i++) {
    if (i) await frame.locator('[data-action="example"]').first().click();
    await frame.locator('[data-action="next"]').first().click();
    await page.waitForTimeout(250);
  }
  await inFrame('.wz-result').waitFor({ timeout: 8000 });
  check('the result of the large model shows the answer first, and the run can become a test case', (await inFrame('.wz-result').getAttribute('data-result')) === 'Decline' && /Decline/.test(await inFrame('.wz-stat-main').textContent()) && !(await page.isDisabled('[data-save-run]')) && /found by their names in the result/.test(await text('.wv-src[data-from="model"]')), await text('.wv-sources'));
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(500);
    if (width < 900) await page.click('.wv-switch button:has-text("Preview")').catch(() => {});
    await page.waitForTimeout(300);
    const bar = await inFrame('.wz-result-bar').boundingBox();
    check(`width ${width}: the result fits the preview and the record actions are in view`, (await frameWide()) <= 0 && !!bar && bar.height <= 80, JSON.stringify({ wide: await frameWide(), bar }));
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.waitForTimeout(400);
  await shot('29-wizard-fleet-result');
  await open('loan-pre-approval.dmn');
  await waitStatus('ok');

  // ---------------------------------------------------------------- layout at three widths
  await tab('sources').catch(() => {});
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(400);
    const box = async sel => page.locator(sel).first().boundingBox();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('.wv-bar button, .wv-bar .pill')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
    if (width < 900) {
      await page.click('.wv-switch button:has-text("Preview")');
      const frameBox = await box('.wv-frame');
      await page.click('.wv-switch button:has-text("Sidecar")');
      const editorBox = await box('.sc-editor');
      check(`width ${width}: a switch shows the preview or the sidecar`, overflow <= 0 && clipped === 0 && frameBox?.width > 500 && editorBox?.width > 500 && !(await page.isVisible('.wv-frame')), JSON.stringify({ overflow, clipped, frameBox, editorBox }));
      await page.click('.wv-switch button:has-text("Preview")');
    } else {
      const frameBox = await box('.wv-frame'), editorBox = await box('.sc-editor');
      const side = !!frameBox && !!editorBox && editorBox.x >= frameBox.x + frameBox.width - 1 && frameBox.width > 400 && editorBox.width > 350 && frameBox.height > 300;
      const infoColumn = await count('.wv-info-col');
      check(`width ${width}: preview and sidecar are side by side${width >= 1800 ? ', with the lists in a third column' : ''}`, overflow <= 0 && clipped === 0 && side && infoColumn === (width >= 1800 ? 1 : 0), JSON.stringify({ overflow, clipped, frameBox, editorBox, infoColumn }));
    }
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.click('.views button:has-text("Split")');
}
