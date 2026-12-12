// The Help view in a real browser. Called by smoke.mjs (ONLY=help runs this part alone).
// It checks: the view opens, every section draws, the live FEEL examples, the search, the contents list,
// the deep links from the other views, Go to, the shortcuts sheet, and three panel widths.

export async function helpChecks({ page, check, action, shot, count, text }) {
  const scrollInfo = id => page.evaluate(id => {
    const box = document.querySelector('.hp-scroll'), el = document.getElementById('help-' + id);
    return el && box ? Math.round(el.getBoundingClientRect().top - box.getBoundingClientRect().top) : null;
  }, id);
  /** True when the place `id` of the help is at the top of the page (it waits a moment for the scroll). */
  const at = async id => {
    await page.waitForFunction(id => { const box = document.querySelector('.hp-scroll'), el = document.getElementById('help-' + id); return !!box && !!el && Math.abs(el.getBoundingClientRect().top - box.getBoundingClientRect().top) < 40; }, id, { timeout: 3000 }).catch(() => {});
    return Math.abs(await scrollInfo(id)) < 40;
  };
  const visibleSections = () => page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].filter(el => !el.hidden).map(el => el.dataset.helpSection));
  const result = feel => page.locator(`[data-feel-example=${JSON.stringify(feel)}] [data-feel-result]`).first().textContent();

  // ---------------------------------------------------------------- open, sections
  await page.click('.views button:has-text("Help")');
  await page.waitForSelector('.hp .hp-section');
  check('the view switch has Help, and it opens the Help view', (await page.getAttribute('.views button:has-text("Help")', 'aria-current')) === 'page' && (await count('.rail')) === 0 && (await count('.workspace')) === 0);
  const sections = await page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].map(el => ({ id: el.dataset.helpSection, title: el.querySelector('h2')?.textContent ?? '', chars: el.textContent.length, parts: el.querySelectorAll('[data-help-anchor]').length })));
  // the tasks first (Map, Focus, Tests, Wizards), then the FEEL reference
  const wanted = ['introduction', 'quick-start', 'map', 'focus', 'tests', 'wizards', 'feel', 'copilot', 'files', 'imports', 'problems', 'shortcuts', 'limits'];
  check('the help has its thirteen sections, each with a title and text', sections.map(x => x.id).join() === wanted.join() && sections.every(x => x.title.length > 3 && x.chars > 400), JSON.stringify(sections));
  const toc = await page.evaluate(() => {
    const out = { entries: 0, missing: [] };
    for (const b of document.querySelectorAll('.hp-toc [data-toc]')) { out.entries++; if (!document.getElementById('help-' + b.dataset.toc)) out.missing.push(b.dataset.toc); }
    return out;
  });
  check('every entry of the contents list has its place in the text', toc.entries >= 13 && toc.missing.length === 0, JSON.stringify(toc));
  const pictures = await page.evaluate(() => ({ screen: document.querySelectorAll('.hp-screen').length, nodes: document.querySelectorAll('[data-node-kind] svg').length, lines: document.querySelectorAll('[data-line-kind] svg').length, tables: document.querySelectorAll('.hp-dt').length, keys: document.querySelectorAll('.hp kbd').length }));
  check('the help has drawings: the screen, six node kinds, four line kinds, small tables, key caps', pictures.screen === 1 && pictures.nodes === 6 && pictures.lines === 4 && pictures.tables >= 3 && pictures.keys > 40, JSON.stringify(pictures));
  await shot('20-help-introduction');

  // ---------------------------------------------------------------- live FEEL examples
  check('a FEEL example shows the result that the engine gives', (await result('0.1 + 0.2')) === '0.3' && (await result('Applicant.monthly income * 12')) === '62400', await result('0.1 + 0.2'));
  const examples = await page.evaluate(() => ({ all: document.querySelectorAll('[data-feel-example]').length, bad: [...document.querySelectorAll('[data-feel-example] .hp-ex-result.bad')].map(el => el.closest('[data-feel-example]').dataset.feelExample) }));
  check('all FEEL examples evaluate without a problem', examples.all > 100 && examples.bad.length === 0, JSON.stringify(examples));
  const box = page.locator('[data-feel-example="0.1 + 0.2"] textarea');
  await box.fill('0.1 + 0.25');
  check('an edited example gives the new result', (await result('0.1 + 0.2')) === '0.35', await result('0.1 + 0.2'));
  await box.fill('0.1 +');
  check('a wrong expression shows the problem of the engine', /A value is expected/.test(await text('[data-feel-example="0.1 + 0.2"] .hp-problems')), await page.locator('[data-feel-example="0.1 + 0.2"]').textContent());
  await page.focus('[data-feel-example="0.1 + 0.2"] .hp-ex-reset');
  await page.keyboard.press('Enter');
  check('Reset puts the example back, and the focus stays in the box', (await box.inputValue()) === '0.1 + 0.2' && (await result('0.1 + 0.2')) === '0.3' && (await page.evaluate(() => document.activeElement?.closest('[data-feel-example]')?.dataset.feelExample)) === '0.1 + 0.2');
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-fn] textarea, [data-problem-example] textarea')].map(el => ({ name: el.getAttribute('aria-label'), result: document.getElementById((el.getAttribute('aria-describedby') ?? '').split(' ')[0])?.textContent })));
  check('each function and problem example has a name of its own, and its result is linked to the box', names.length > 70 && new Set(names.map(n => n.name)).size === names.length && names.every(n => n.result), JSON.stringify(names.slice(0, 2)));
  const functions = await page.evaluate(() => ({ said: Number(/has (\d+) built-in functions/.exec(document.getElementById('help-feel').textContent)?.[1]), shown: new Set([...document.querySelectorAll('#help-feel [data-fn]')].map(el => el.dataset.fn)).size, other: document.querySelectorAll('[data-fn-group="fn-other"]').length }));
  check('every built-in function of the engine is in a group of the help', functions.said > 80 && functions.shown === functions.said && functions.other === 0, JSON.stringify(functions));
  check('the hit policy examples come from the engine', (await text('[data-hit-policy="First"] [data-hit-result]')) === '"Ok"' && (await text('[data-hit-policy="Output order"] [data-hit-result]')) === '["Good", "Ok"]' && /only one rule may match/.test(await text('[data-hit-policy="Unique"] .hp-policy-problem')));
  const marked = () => page.evaluate(() => [...document.querySelectorAll('.hp-policies .hp-dt tbody tr')].map((tr, i) => (tr.classList.contains('also') ? i + 1 : 0)).filter(Boolean).join());
  check('the picture of the hit policies marks the rules that match the score', (await marked()) === '1,2' && /score 710, rule 1 and rule 2 match/.test(await text('.hp-policies figcaption')), await marked());
  await page.fill('.hp-policy-score input', '600');
  check('the hit policy examples follow another score', (await text('[data-hit-policy="First"] [data-hit-result]')) === '"Low"' && (await count('.hp-policy-problem')) === 0, await text('[data-hit-policy="First"] [data-hit-result]'));
  check('the picture follows the score too', (await marked()) === '3' && /score 600, rule 3 matches/.test(await text('.hp-policies figcaption')), `${await marked()} ${await text('.hp-policies figcaption')}`);
  await page.fill('.hp-policy-score input', '');
  check('with no score the picture marks no rule', (await marked()) === '' && /Type a score/.test(await text('.hp-policies figcaption')), await marked());
  await page.click('[data-hit-reset]');
  check('Reset puts the score back', (await page.inputValue('.hp-policy-score input')) === '710' && (await marked()) === '1,2' && (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Score for the hit policy examples');
  check('a problem example shows the message of the engine', /is not known here/.test(await text('[data-problem="UNKNOWN_NAME"] .hp-problems')));

  // ---------------------------------------------------------------- contents list
  await page.click('.hp-toc [data-toc="tests"]');
  await page.waitForTimeout(350);
  check('the contents list goes to a section and marks it', (await at('tests')) && (await count('.hp-toc-list li.on [data-toc="tests"]')) === 1 && (await count('.hp-toc-subs [data-toc="tests-rail"]')) === 1, String(await scrollInfo('tests')));
  await page.click('.hp-toc [data-toc="tests-file"]');
  await page.waitForTimeout(350);
  check('a part of a section can be opened from the contents list', (await at('tests-file')) && (await count('.hp-toc-sub.on[data-toc="tests-file"]')) === 1, String(await scrollInfo('tests-file')));
  await page.locator('.hp-scroll').evaluate(el => { el.scrollTop = document.getElementById('help-copilot').offsetTop - el.offsetTop + 200; });
  await page.waitForTimeout(350);
  check('the contents list follows the reading place', (await count('.hp-toc-list li.on [data-toc="copilot"]')) === 1, await page.locator('.hp-toc-list li.on').textContent());
  await page.click('.views button:has-text("Map")');
  await page.click('.views button:has-text("Help")');
  await page.waitForTimeout(350);
  const back = await page.evaluate(() => { const box = document.querySelector('.hp-scroll'), el = document.getElementById('help-copilot'); return box.scrollTop > 500 && el.getBoundingClientRect().top < box.getBoundingClientRect().bottom; });
  check('the Help view remembers the section', back && (await count('.hp-toc-list li.on [data-toc="copilot"]')) === 1);

  // ---------------------------------------------------------------- search
  await page.keyboard.press('/');
  check('the / key goes to the search box', await page.evaluate(() => document.activeElement?.classList.contains('hp-search-input')));
  await page.keyboard.type('overlap');
  await page.waitForTimeout(250);
  let shown = await visibleSections();
  const marks = await page.evaluate(() => CSS.highlights?.get('hp-search')?.size ?? -1);
  check('the search hides the sections without a match', shown.length >= 2 && shown.length < 13 && shown.includes('focus') && !shown.includes('wizards'), shown.join());
  check('the search marks the matches and counts them', marks > 5 && /^\d+ matches in \d+ sections$/.test(await text('[data-search-count]')) && (await count('.hp-toc-count')) === shown.length, `${marks} ${await text('[data-search-count]')}`);
  await shot('21-help-search');
  await page.keyboard.press('Enter');
  check('Enter goes to the first match, and the count says which one', await page.evaluate(() => CSS.highlights?.get('hp-search-current')?.size === 1) && /^1 of \d+$/.test(await text('[data-search-count]')), await text('[data-search-count]'));
  await page.click('[data-search-next]');
  check('the button "The next match" goes to the next match', /^2 of \d+$/.test(await text('[data-search-count]')), await text('[data-search-count]'));
  await page.fill('.hp-search-input', 'hit policies');
  await page.waitForTimeout(250);
  await page.press('.hp-search-input', 'Enter');
  const first = await page.evaluate(() => { const r = [...(CSS.highlights?.get('hp-search-current') ?? [])][0]; return r ? { text: r.toString(), heading: r.startContainer.parentElement.closest('h2, h3, h4')?.textContent ?? '' } : null; });
  check('a search of two words finds the phrase, and a heading comes first', first?.text.toLowerCase() === 'hit policies' && first.heading === 'Hit policies', JSON.stringify(first));
  // an example that the reader changes: the search finds the matches again when the reader leaves the box
  await page.fill('.hp-search-input', 'Applicant.salary');
  await page.waitForTimeout(250);
  const before = await text('[data-search-count]');
  await page.fill('[data-problem-example="Applicant.salary"] textarea', 'Applicant.salary + Applicant.salary');
  await page.focus('.hp-search-input');
  await page.waitForTimeout(250);
  check('the search counts again after an edit of an example', before === '1 match in 1 section' && (await text('[data-search-count]')) === '1 match in 1 section' && (await count('.hp-ex-input.hp-hit')) === 1, `${before} / ${await text('[data-search-count]')}`);
  await page.fill('[data-problem-example="Applicant.salary"] textarea', 'Applicant.age');
  await page.focus('.hp-search-input');
  await page.waitForTimeout(250);
  check('an edit that removes the match: the search says so', /No match/.test(await text('[data-search-count]')), await text('[data-search-count]'));
  await page.fill('.hp-search-input', '');
  await page.waitForTimeout(150);
  await page.fill('[data-problem-example="Applicant.salary"] textarea', 'Applicant.salary');
  await page.fill('.hp-search-input', 'satisfies');
  await page.waitForTimeout(250);
  shown = await visibleSections();
  check('the search also finds text inside the example boxes', shown.join() === 'focus,feel' && (await count('.hp-ex-input.hp-hit')) >= 2, shown.join());
  await page.fill('.hp-search-input', 'hit policy unique');
  await page.waitForTimeout(250);
  shown = await visibleSections();
  check('several words must all be in the section', shown.includes('focus') && shown.includes('problems') && !shown.includes('wizards'), shown.join());
  await page.fill('.hp-search-input', 'zzzqqq');
  await page.waitForTimeout(250);
  check('a search without a match says so', (await visibleSections()).length === 0 && (await count('.hp-nothing')) === 1 && /No match/.test(await text('[data-search-count]')));
  await page.focus('.hp-search-input');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  check('Esc empties the search box and shows the whole help again', (await visibleSections()).length === 13 && (await page.inputValue('.hp-search-input')) === '' && (await page.evaluate(() => !CSS.highlights?.has('hp-search'))));

  // ---------------------------------------------------------------- links inside the text
  await page.click('.hp-toc [data-toc="introduction"]');
  await page.click('#help-introduction a[data-help-go="files"]');
  await page.waitForTimeout(350);
  check('a link in the text goes to its section', (await at('files')), String(await scrollInfo('files')));
  const next = await page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].map(sec => sec.querySelector(':scope > [data-help-next] a')?.dataset.helpGo ?? ''));
  check('each section but the last ends with a link to the next section', next.slice(0, -1).every((id, i) => id === wanted[i + 1]) && next.at(-1) === '', next.join());

  // ---------------------------------------------------------------- print
  // Print puts a copy of the text at the top of the page while it prints: in the single view and in a tile alike
  await page.evaluate(() => { window.__printed = null; window.print = () => { const copy = document.querySelector('.hp-print-copy'); window.__printed = { text: copy?.textContent.length ?? 0, sections: copy?.querySelectorAll('[data-help-section]').length ?? 0, title: document.title, on: document.documentElement.classList.contains('hp-printing') }; }; });
  await page.click('[data-help-print]');
  const printed = await page.evaluate(() => window.__printed);
  check('Print copies the whole text of the help for the printer, with a title of its own', printed?.on && printed.sections === 13 && printed.text > 50000 && printed.title === 'DMN Workbench Help', JSON.stringify(printed));
  await page.waitForTimeout(1200);
  check('after the print, the copy is gone', (await count('.hp-print-copy')) === 0 && !(await page.evaluate(() => document.documentElement.classList.contains('hp-printing'))));

  // ---------------------------------------------------------------- deep links from the other views
  const table = await page.evaluate(() => { const e = window.__workbench.getState().model.drgElements.find(e => e.kind === 'decision' && e.expression?.kind === 'decisionTable'); return e ? { id: e.id, name: e.name } : null; });
  await page.click('.hp [data-help-back]');
  check('"Back" leaves the help', (await count('.hp')) === 0 && (await count('.workspace')) === 1);
  await action('select', { element: table?.name });
  await page.click('.views button:has-text("Focus")');
  await page.waitForSelector('.focus-head [data-help-link]');
  check('Focus has a help link for what it shows', (await page.getAttribute('.focus-head [data-help-link]', 'data-help-link')) === 'focus-tables', `${table?.name}: ${await page.getAttribute('.focus-head [data-help-link]', 'data-help-link')}`);
  await page.click('.focus-head [data-help-link]');
  await page.waitForSelector('.hp');
  await page.waitForTimeout(350);
  check('the help link of Focus opens the help at "Decision tables"', (await at('focus-tables')) && (await count('.hp-toc-sub.on[data-toc="focus-tables"]')) === 1 && (await page.evaluate(() => document.activeElement?.id)) === 'help-focus-tables', String(await scrollInfo('focus-tables')));
  await shot('22-help-from-focus');
  check('the help says where it was opened from', /Back to Focus/.test(await text('[data-help-back]')));
  await page.focus('#help-focus-tables');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Esc outside a box returns to the view before the help, and to the button that opened it', (await count('.focus')) === 1 && (await count('.hp')) === 0 && (await page.evaluate(() => document.activeElement?.closest('.focus-head')?.querySelector('[data-help-link]') === document.activeElement)));
  await page.click('.views button:has-text("Split")');
  check('the Map and the test rail have help links too', (await page.getAttribute('.map-toolbar [data-help-link]', 'data-help-link')) === 'map' && (await page.getAttribute('.rail-head [data-help-link]', 'data-help-link')) === 'tests');
  await page.click('.rail-head [data-help-link]');
  await page.waitForTimeout(350);
  check('the help link of the test rail opens "Tests"', (await at('tests')), String(await scrollInfo('tests')));
  await page.click('.views button:has-text("Wizard")');
  await page.waitForSelector('.wv-bar [data-help-link]');
  await page.click('.wv-bar [data-help-link]');
  await page.waitForTimeout(350);
  check('the help link of the Wizard view opens "Wizards"', (await at('wizards')) && /Back to Wizard/.test(await text('[data-help-back]')), String(await scrollInfo('wizards')));

  // ---------------------------------------------------------------- Go to, the shortcuts sheet, the keyboard
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Help: FEEL');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  check('Go to opens a section of the help', (await at('feel')), String(await scrollInfo('feel')));
  await shot('23-help-feel');
  await page.click('.views button:has-text("Split")');
  await page.keyboard.press('Alt+5');
  await page.waitForSelector('.hp');
  check('Alt 5 shows the Help view', (await count('.hp')) === 1);
  await page.click('[data-help-back]');
  await page.locator('.map-stage').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('?');
  await page.waitForSelector('.dialog.help');
  const sheetKeys = await count('.dialog.help .keys dt');
  await page.click('.dialog.help [data-open-help]');
  await page.waitForSelector('.hp');
  await page.waitForTimeout(350);
  const helpKeys = await count('#help-shortcuts .hp-keygroups dt');
  check('the shortcuts sheet links to the help, and both show the same list', (await count('.dialog.help')) === 0 && (await at('shortcuts')) && sheetKeys > 25 && helpKeys === sheetKeys, `${sheetKeys} ${helpKeys}`);
  await page.click('.hp-toc [data-toc="quick-start"]');
  await page.waitForTimeout(300);
  await shot('24-help-quick-start');
  await page.click('.hp-toc [data-toc="map"]');
  await page.waitForTimeout(300);
  await shot('25-help-map');
  await page.click('.hp-toc [data-toc="focus-hit-policies"]').catch(async () => { await page.click('.hp-toc [data-toc="focus"]'); await page.click('.hp-toc [data-toc="focus-hit-policies"]'); });
  await page.waitForTimeout(300);
  await shot('26-help-hit-policies');

  // ---------------------------------------------------------------- three widths
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => {
      const box = document.querySelector('.hp-scroll');
      const wide = [...box.querySelectorAll('.hp-doc *')].filter(el => !el.closest('.hp-table-scroll, .hp-code, svg') && el.getBoundingClientRect().right > box.getBoundingClientRect().right + 1).length;
      return { page: document.documentElement.scrollWidth - window.innerWidth, doc: box.scrollWidth - box.clientWidth, wide, toc: document.querySelectorAll('.hp-toc').length, menu: document.querySelectorAll('.hp-menu-btn').length, views: document.querySelectorAll('.views button').length };
    });
    check(`Help at width ${width}: no sideways scroll, ${width < 900 ? 'a contents menu' : 'the contents list at the side'}`, m.page <= 0 && m.doc <= 0 && m.wide === 0 && (width < 900 ? m.toc === 0 && m.menu === 1 && m.views === 4 : m.toc === 1 && m.menu === 0 && m.views === 5), JSON.stringify(m));
    if (width < 900) {
      await page.click('.hp-menu-btn');
      await page.keyboard.press('Escape');
      check('Esc closes the contents menu, and the focus goes back to its button', (await count('.hp-menu-list')) === 0 && (await count('.hp')) === 1 && (await page.evaluate(() => document.activeElement?.classList.contains('hp-menu-btn'))));
      await page.click('.hp-menu-btn');
      check('the contents menu of a narrow panel opens', (await page.getAttribute('.hp-menu-btn', 'aria-expanded')) === 'true' && (await count('.hp-menu-list [data-toc]')) >= 12);
      await page.click('.hp-menu-list [data-toc="limits"]');
      await page.waitForTimeout(350);
      check('the contents menu goes to a section and closes', (await count('.hp-menu-list')) === 0 && /Limits/.test(await text('.hp-menu-here')) && (await page.evaluate(() => document.querySelector('.hp-scroll').scrollTop > 1000)), await text('.hp-menu-here'));
    }
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.waitForTimeout(250);
  // print: the top bar, the contents and the search go away, the text is not cut
  await page.emulateMedia({ media: 'print' });
  const print = await page.evaluate(() => ({ bar: getComputedStyle(document.querySelector('.topbar')).display, toc: getComputedStyle(document.querySelector('.hp-toc')).display, search: getComputedStyle(document.querySelector('.hp-bar')).display, overflow: getComputedStyle(document.querySelector('.hp-scroll')).overflowY, body: getComputedStyle(document.body).overflowY }));
  check('the print layout shows only the text of the help', print.bar === 'none' && print.toc === 'none' && print.search === 'none' && print.overflow === 'visible' && print.body === 'visible', JSON.stringify(print));
  await page.emulateMedia({ media: 'screen' });
  await page.click('[data-help-back]');
  await page.waitForSelector('.workspace');
}

/** The help in a workspace with no model: it opens, it shows each section, and its examples still run. */
export async function helpWithoutModelChecks({ browser, startServer, port, check }) {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-help-'));
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const errors = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => !!window.__workbench?.getState().ready);
    check('a workspace with no model opens with no model', await page.evaluate(() => window.__workbench.getState().model === null));
    await page.locator('[data-lesson]:visible').first().click();
    await page.waitForSelector('.walk');
    check('the lesson runs a practice copy before the first file', (await page.locator('.walk').innerText()).includes('Shipping · 25'));
    await page.keyboard.press('Escape');
    await page.waitForSelector('.walk', { state: 'detached' });
    check('closing the lesson leaves the empty workspace alone', await page.evaluate(() => {
      const state = window.__workbench.getState();
      return state.model === null && state.files.length === 0 && !state.proposal;
    }));
    await page.keyboard.press('Alt+5');
    await page.waitForSelector('.hp .hp-section', { timeout: 5000 }).catch(() => {});
    const sections = await page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].filter(el => el.textContent.length > 400).length);
    check('Help without an open model: Alt 5 opens it, with its thirteen sections', sections === 13, String(sections));
    const examples = await page.evaluate(() => ({ all: document.querySelectorAll('[data-feel-example]').length, bad: document.querySelectorAll('[data-feel-example] .hp-ex-result.bad').length, first: document.querySelector('[data-feel-example="0.1 + 0.2"] [data-feel-result]')?.textContent }));
    check('Help without an open model: the FEEL examples give their results', examples.all > 100 && examples.bad === 0 && examples.first === '0.3', JSON.stringify(examples));
    await page.keyboard.press('/');
    await page.keyboard.type('hit policy');
    await page.waitForTimeout(300);
    const found = await page.evaluate(() => [...document.querySelectorAll('[data-help-section]')].filter(el => !el.hidden).length);
    check('Help without an open model: the search works', found >= 1 && found < 13, String(found));
    await page.keyboard.press('Escape');
    await page.click('[data-help-back]').catch(() => {});
    await page.waitForTimeout(200);
    check('Help without an open model: "Back" leaves the help', (await page.locator('.hp').count()) === 0);
    check('Help without an open model reports no errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
