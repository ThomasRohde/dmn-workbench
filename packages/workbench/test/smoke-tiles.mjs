// The tiled layout (dockview) in a real browser. Called by smoke.mjs (ONLY=tiles runs this part alone).
// It checks: the tiles are the layout of a new user, the views as tabs, the layout menu of the top bar (the views,
// "Reset layout", one view at a time), a drag that splits a group, maximize and restore, the theme, the layout
// after a reload, and the way back.
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function tilesChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-tiles-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, tilesDefault: true });
  const errors = [];
  const SHOTS = process.env.SHOTS;
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const shot = async (name, target = page) => { if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await target.screenshot({ path: join(SHOTS, name + '.png') }); } };
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await post('dev/action/open_file', { path: 'models/loan-pre-approval.dmn' });
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn') && window.__workbench.getState().results.length > 0);
    const tabs = async () => (await page.locator('.tiles .dv-tab').allTextContents()).map(t => t.trim());
    const groups = () => page.locator('.tiles .dv-groupview').count();
    const box = async selector => page.locator(selector).first().boundingBox();

    // the user gave the normal test rail a size before: that size must not hold inside the tile
    await page.evaluate(() => { document.documentElement.setAttribute('data-pane-rail', ''); document.documentElement.style.setProperty('--pane-rail', '150px'); });

    // the layout menu of the top bar: open it or close it, and choose in it
    const layoutMenu = async open => { if (((await page.locator('.layout-list').count()) > 0) !== open) await page.click('[data-layout-menu]'); };
    const views = async (...ids) => { for (const id of ids) { await layoutMenu(true); await page.click(`[data-tile-view="${id}"]`); } await layoutMenu(false); };

    // ---- a new user starts with the tiles
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });
    await page.waitForTimeout(600);
    check('tiles: a new user starts with the tiles: Map, Focus and Tests as tabs', JSON.stringify(await tabs()) === JSON.stringify(['Map', 'Focus', 'Tests']), JSON.stringify(await tabs()));
    check('tiles: with the tiles, the top bar has the layout button and no names of views', (await page.locator('nav.views').count()) === 0 && (await page.locator('.topbar [data-layout-menu]').count()) === 1 && (await page.locator('.tiles-bar').count()) === 0);
    const mapTile = await box('.tile-map'), focusTile = await box('.tile-focus');
    check('tiles: the Map has more of the width than Focus', !!mapTile && !!focusTile && mapTile.width > focusTile.width * 1.2, `${Math.round(mapTile?.width ?? 0)} and ${Math.round(focusTile?.width ?? 0)}`);
    await layoutMenu(true);
    const menuText = await page.locator('.layout-list').innerText();
    check('tiles: the layout menu has the two layouts, the views with a mark, and "Reset layout"', /Tiles/.test(menuText) && /One view at a time/.test(menuText) && /Reset layout/.test(menuText) && (await page.getAttribute('[data-layout="tiles"]', 'aria-checked')) === 'true' && (await page.getAttribute('[data-tile-view="map"]', 'aria-checked')) === 'true' && (await page.getAttribute('[data-tile-view="help"]', 'aria-checked')) === 'false', menuText);
    await shot('tiles-0-menu');
    await page.keyboard.press('Escape');
    check('tiles: Escape closes the layout menu', (await page.locator('.layout-list').count()) === 0);
    const stage = await box('.tile-map .map-stage'), tile = await box('.tile-map');
    const zoom = await page.locator('.tile-map .map-toolbar').innerText();
    check('tiles: the Map has the height of its tile and fits the diagram to it', !!stage && !!tile && stage.height > tile.height - 80 && Number(/(\d+)%/.exec(zoom)?.[1] ?? 0) > 50, `${Math.round(stage?.height ?? 0)} of ${Math.round(tile?.height ?? 0)}, ${/(\d+)%/.exec(zoom)?.[0]}`);
    const rail = await box('.tile-tests .rail'), railTile = await box('.tile-tests');
    check('tiles: the tests fill their tile, with no "Hide" button', !!rail && !!railTile && Math.abs(rail.y - railTile.y) < 2 && Math.abs(rail.height - railTile.height) < 2 && (await page.locator('.tile-tests button', { hasText: 'Hide' }).count()) === 0, `${Math.round(rail?.height ?? 0)} of ${Math.round(railTile?.height ?? 0)}`);
    await shot('tiles-1-default');

    // ---- the views work together, as in Split
    await page.locator('.tile-map .node-label').first().click();
    await page.waitForTimeout(400);
    const picked = await page.evaluate(() => window.__workbench.getState().selectedId ?? null);
    check('tiles: a click on a node in the Map shows the node in Focus', !!picked && (await page.locator('.tile-focus').innerText()).length > 20, String(picked));

    // ---- a rename on the Map with Enter is one undo step (the box also loses the focus)
    const stepsBefore = await page.evaluate(() => window.__workbench.getState().undo.length);
    await page.keyboard.press('F2');
    await page.locator('.tile-map input.node-rename').fill('Renamed for the test');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const stepsAfter = await page.evaluate(() => window.__workbench.getState().undo.length);
    check('tiles: a rename on the Map with Enter is one undo step', stepsAfter === stepsBefore + 1, `${stepsBefore} to ${stepsAfter}`);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(200);

    // ---- maximize and restore
    const focusBefore = await box('.tile-focus');
    await page.locator('.tiles .dv-tab', { hasText: 'Focus' }).click();
    await page.locator('.tiles .dv-groupview:has(.tile-focus) [data-tile-max]').click();
    await page.waitForTimeout(400);
    const focusMax = await box('.tile-focus');
    check('tiles: "Maximize" gives the view all the room', !!focusMax && focusMax.width > 1500 && focusMax.height > focusBefore.height + 100 && !(await page.locator('.tile-map').isVisible()), `${Math.round(focusMax?.width ?? 0)} x ${Math.round(focusMax?.height ?? 0)}`);
    check('tiles: the button now says "Restore"', (await page.locator('.tiles .dv-groupview:has(.tile-focus) [data-tile-max]').getAttribute('aria-label'))?.startsWith('Restore') === true);
    await shot('tiles-2-maximized');
    await page.locator('.tiles .dv-groupview:has(.tile-focus) [data-tile-max]').click();
    await page.waitForTimeout(400);
    const focusBack = await box('.tile-focus');
    check('tiles: "Restore" shows the other views again', !!focusBack && Math.abs(focusBack.width - focusBefore.width) < 4 && (await page.locator('.tile-map').isVisible()), `${Math.round(focusBack?.width ?? 0)}`);
    await page.locator('.tiles .dv-tab', { hasText: 'Tests' }).dblclick();
    await page.waitForTimeout(400);
    check('tiles: a double click on a tab maximizes its view', !(await page.locator('.tile-map').isVisible()) && (await page.locator('.tile-tests').isVisible()));
    await page.locator('.tiles .dv-tab', { hasText: 'Tests' }).dblclick();
    await page.waitForTimeout(400);
    check('tiles: a second double click restores it', await page.locator('.tile-map').isVisible());

    // ---- "Views": open and close
    await views('wizard', 'help');
    await page.waitForTimeout(500);
    check('tiles: "Views" opens the Wizard and the Help as tabs', (await tabs()).length === 5 && (await tabs()).includes('Wizard') && (await tabs()).includes('Help'), JSON.stringify(await tabs()));
    // the Wizard behind another tab keeps its preview, and the requests for Copilot follow the tab in front
    const preview = () => page.frameLocator('.tile-wizard iframe.wv-frame').locator('body').innerText().catch(() => '');
    const copilot = async () => {
      await page.keyboard.press('Control+k');
      await page.locator('.goto-input').fill('Copilot:');
      await page.waitForTimeout(300);
      const text = await page.locator('.overlay.top .goto-list').innerText();
      await page.locator('.goto-input').press('Escape');
      await page.waitForSelector('.overlay.top', { state: 'detached' });
      return text;
    };
    const front = async title => { await page.locator('.tiles .dv-tab', { hasText: title }).click(); await page.locator('.tiles .dv-tab.dv-active-tab', { hasText: title }).waitFor(); };
    await front('Wizard');
    await page.waitForFunction(() => (document.querySelector('.tile-wizard iframe.wv-frame')?.contentDocument?.body?.innerText ?? '').length > 20);
    const previewBefore = await preview();
    const askWizard = await copilot();
    await front('Help');
    const askHelp = await copilot();
    await page.locator('.tile-help .hp-scroll').evaluate(el => { el.scrollTop = 900; });
    await page.waitForTimeout(300);
    await front('Wizard');
    await page.waitForTimeout(500);
    await front('Help');
    await page.waitForTimeout(500);
    const helpTop = await page.locator('.tile-help .hp-scroll').evaluate(el => el.scrollTop);
    check('tiles: the Help keeps its place when another tab of its group was in front', Math.abs(helpTop - 900) < 5, String(helpTop));
    await front('Wizard');
    await page.waitForTimeout(500);
    check('tiles: the Wizard keeps its preview when another tab of its group was in front', previewBefore.length > 20 && (await preview()) === previewBefore, (await preview()).slice(0, 80));
    check('tiles: the requests for Copilot are about the wizard only while the Wizard tab is in front', /\nThe wizard\n/.test(askWizard) && !/Test case|Input data|Decision/.test(askWizard) && !/\nThe wizard\n/.test(askHelp) && /Test case/.test(askHelp), `${askWizard.slice(0, 200)} / ${askHelp.slice(0, 200)}`);
    await views('wizard');
    await page.waitForTimeout(300);
    check('tiles: "Views" closes a view', !(await tabs()).includes('Wizard'), JSON.stringify(await tabs()));
    // another part of the workbench asks for a view: it comes to the front, or it opens
    await page.locator('.tiles .dv-tab', { hasText: 'Map' }).click();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('Affordability');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    check('tiles: "Go to" a decision keeps the tiles and shows the decision in Focus', (await page.locator('.tiles').count()) === 1 && (await page.locator('.tile-focus').innerText()).includes('Affordability'));

    // a view that is closed opens again when it is asked for, also when the stored view does not change
    await views('focus', 'help');
    await page.waitForTimeout(300);
    const closed = await tabs();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('Credit risk category');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    check('tiles: "Go to" a decision opens Focus again when its tile was closed', !closed.includes('Focus') && (await tabs()).includes('Focus') && (await page.locator('.tile-focus').innerText()).includes('Credit risk category'), JSON.stringify(await tabs()));
    await page.locator('.tile-map [data-help-link]').first().click();
    await page.waitForTimeout(400);
    check('tiles: a help link opens the Help again when its tile was closed', !closed.includes('Help') && (await tabs()).includes('Help') && (await page.locator('.tile-help').isVisible()), JSON.stringify(await tabs()));
    check('tiles: the Help says which tile it goes back to', /Back to Map/.test(await page.locator('.tile-help [data-help-back]').textContent()), await page.locator('.tile-help [data-help-back]').textContent());
    await page.locator('.tile-help .hp-search-input').focus();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('tiles: Esc in the empty search box of the Help brings the tile of the help link to the front, with the focus on the link', (await page.locator('.tile-map').isVisible()) && !(await page.locator('.tile-help').isVisible()) && (await page.evaluate(() => !!document.activeElement?.closest('.tile-map') && document.activeElement.matches('[data-help-link]'))), JSON.stringify(await tabs()));

    await views('tests');
    await page.waitForTimeout(300);
    const noTests = await tabs();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('Young applicant');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    check('tiles: "Go to" a test case opens the Tests again when their tile was closed', !noTests.includes('Tests') && (await tabs()).includes('Tests') && (await page.locator('.tile-tests').isVisible()) && (await page.evaluate(() => { const s = window.__workbench.getState(); return s.tests.cases[s.caseIndex]?.name; })) === 'Young applicant', JSON.stringify(await tabs()));

    // ---- a drag of the Help tab to the right side of the Focus group: a new group
    const groupsBefore = await groups();
    const from = await page.locator('.tiles .dv-tab', { hasText: 'Help' }).boundingBox();
    const to = await page.locator('.tiles .dv-groupview:has(.tile-focus)').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 });
    await page.mouse.move(to.x + to.width - 30, to.y + to.height / 2, { steps: 15 });
    await page.waitForTimeout(300);
    await page.mouse.up();
    await page.waitForTimeout(500);
    const groupsAfter = await groups();
    check('tiles: a drag of a tab to the side of a view makes a new group', groupsAfter === groupsBefore + 1, `${groupsBefore} to ${groupsAfter}`);
    const helpTile = await box('.tile-help');
    // the Help shows its contents as a menu below 900 pixels: the text keeps room for its tables
    check('tiles: the Help has the narrow form when its tile is less wide than 900, and only then', !!helpTile && (helpTile.width < 900) === ((await page.locator('.tile-help .hp.narrow').count()) > 0), `${Math.round(helpTile?.width ?? 0)}`);
    await shot('tiles-3-split');
    // the print dialog does not open in a test: the copy stays until "afterprint"
    await page.evaluate(() => { window.print = () => {}; });
    await page.locator('.tile-help [data-help-print]').click();
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => {
      const copy = document.querySelector('.hp-print-copy');
      return { sections: copy?.querySelectorAll('[data-help-section]').length ?? 0, text: copy?.textContent.length ?? 0, shown: copy ? getComputedStyle(copy).display : 'none', others: [...document.body.children].filter(el => el !== copy && getComputedStyle(el).display !== 'none').length };
    });
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    check('tiles: Print in the Help tile prints the whole help and nothing else of the page', printed.sections === 13 && printed.text > 50000 && printed.shown === 'block' && printed.others === 0 && (await page.locator('.hp-print-copy').count()) === 0, JSON.stringify(printed));

    // ---- the theme
    await page.evaluate(() => window.__workbench.setTheme('dark'));
    await page.waitForTimeout(400);
    const colors = await page.evaluate(() => {
      const probe = document.createElement('div'); probe.style.background = 'var(--bg-subtle)'; document.body.append(probe);
      const want = getComputedStyle(probe).backgroundColor; probe.remove();
      return { want, bar: getComputedStyle(document.querySelector('.tiles .dv-tabs-and-actions-container')).backgroundColor };
    });
    check('tiles: the tabs have the colors of the dark theme of the workbench', colors.bar === colors.want, `${colors.bar} and ${colors.want}`);
    await shot('tiles-4-dark');

    // ---- the layout is remembered
    const tabsBefore = JSON.stringify((await tabs()).sort());
    await page.reload();
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });
    await page.waitForTimeout(600);
    check('tiles: after a reload the same views and groups are there', JSON.stringify((await tabs()).sort()) === tabsBefore && (await groups()) === groupsAfter, JSON.stringify(await tabs()));

    check('tiles: a group has two buttons: a window of its own, and maximize', (await page.locator('.tiles .tile-actions [data-tile-max]').count()) === (await groups()) && (await page.locator('.tiles .tile-actions button').count()) === 2 * (await groups()));

    // Shift and a drag makes no group that floats over the others
    const groupsNow = await groups();
    const tab = await page.locator('.tiles .dv-tab').first().boundingBox();
    await page.keyboard.down('Shift');
    await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2);
    await page.mouse.down();
    await page.mouse.move(tab.x + 200, tab.y + 300, { steps: 12 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(300);
    check('tiles: Shift and a drag makes no floating group', (await page.locator('.tiles .dv-resize-container, .tiles .dv-floating-overlay-host > *').count()) === 0 && (await groups()) === groupsNow, `${groupsNow} to ${await groups()}`);

    // ---- "Reset layout" of the layout menu
    await layoutMenu(true);
    await page.click('[data-layout-reset]');
    await page.waitForTimeout(500);
    check('tiles: "Reset layout" gives Map, Focus and Tests again, and closes the menu', JSON.stringify(await tabs()) === JSON.stringify(['Map', 'Focus', 'Tests']) && (await page.locator('.layout-list').count()) === 0, JSON.stringify(await tabs()));

    // ---- "Show Split" of "Go to" is a normal view: it leaves the tiles, as "Split" in the top bar does
    await page.keyboard.press('Control+k');
    await page.locator('.goto-input').fill('Show Split');
    await page.locator('.goto-input').press('Enter');
    await page.waitForSelector('.workspace', { timeout: 5000 }).catch(() => {});
    check('tiles: "Show Split" of "Go to" shows the normal Split view', (await page.locator('.tiles').count()) === 0 && (await page.locator('.workspace .map').count()) === 1 && (await page.evaluate(() => window.__workbench.getState().view)) === 'split');
    await page.keyboard.press('Alt+6');
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });

    // ---- back to the normal views, and the choice is remembered
    await layoutMenu(true);
    await page.click('[data-layout="single"]');
    await layoutMenu(false);
    await page.waitForSelector('.workspace');
    check('tiles: "One view at a time" shows the normal views again, with their names in the top bar', (await page.locator('.tiles').count()) === 0 && (await page.locator('.workspace .map').count()) === 1 && (await page.locator('nav.views button').count()) >= 5);
    const split = await box('.view-split .map'), whole = await box('.view-split');
    check('tiles: in Split the Map has the larger part of the width', !!split && !!whole && split.width > whole.width * 0.55, `${Math.round(split?.width ?? 0)} of ${Math.round(whole?.width ?? 0)}`);
    await page.reload();
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    check('tiles: the choice for one view at a time is remembered', (await page.locator('.tiles').count()) === 0 && (await page.locator('nav.views button').count()) >= 5);
    await layoutMenu(true);
    await page.click('[data-layout="tiles"]');
    await layoutMenu(false);
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });
    check('tiles: the layout menu shows the tiles again', (await page.locator('nav.views').count()) === 0);
    await page.keyboard.press('Alt+3');
    await page.waitForSelector('.workspace');
    await page.keyboard.press('Alt+6');
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });
    check('tiles: Alt 6 shows the tiles', true);

    // ---- a view in a window of its own
    await layoutMenu(true);
    await page.click('[data-layout-reset]');
    await layoutMenu(false);
    await page.evaluate(() => window.__workbench.setTheme('light'));
    const windowButton = '.dv-groupview:has(.tile-focus) [data-tile-window]';
    await page.waitForSelector(windowButton);
    const popOut = async () => {
      const [pop] = await Promise.all([context.waitForEvent('page'), page.click(windowButton)]);
      pop.on('pageerror', e => errors.push('window: ' + e.message));
      pop.on('console', m => { if (m.type() === 'error') errors.push('window: ' + m.text()); });
      await pop.waitForSelector('.app.popout[data-popout="focus"] .tile-focus');
      return pop;
    };
    check('window: each group of tiles has a button for a window of its own', (await page.locator('[data-tile-window]').count()) === (await groups()) && /window of its own/.test(await page.getAttribute(windowButton, 'aria-label')));
    let pop = await popOut();
    await page.waitForFunction(() => ![...document.querySelectorAll('.tiles .dv-tab')].some(t => t.textContent.trim() === 'Focus'));
    check('window: Focus has a window of its own, and has left the tiles', JSON.stringify(await tabs()) === JSON.stringify(['Map', 'Tests']) && /popout\.html$/.test(new URL(pop.url()).pathname) && /^Focus · loan-pre-approval\.dmn · DMN Workbench$/.test(await pop.title()), `${JSON.stringify(await tabs())} ${await pop.title()}`);
    await layoutMenu(true);
    check('window: the layout menu counts the view in its window as open', (await page.getAttribute('[data-tile-view="focus"]', 'aria-checked')) === 'true');
    await layoutMenu(false);

    // the Map of the main window and Focus of the second window work on the same model
    await page.click('[data-node="d_affordability"] .shape');
    await pop.waitForSelector('.feel-editor .cm-content');
    const editorHome = await pop.evaluate(() => { const cm = document.querySelector('.feel-editor .cm-editor'); return { here: cm.ownerDocument === document, styled: getComputedStyle(cm.querySelector('.cm-content')).whiteSpace !== 'normal', theme: document.documentElement.dataset.theme }; });
    check('window: the code editor is drawn in the new window, with its styles and the theme', editorHome.here && editorHome.styled && editorHome.theme === 'light', JSON.stringify(editorHome));
    const textOf = () => page.evaluate(() => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.text);
    const before = await textOf();
    await pop.click('.feel-editor .cm-content');
    await pop.keyboard.press('Control+End');
    await pop.keyboard.type(' + 1');
    await page.waitForFunction(t => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.text !== t, before);
    check('window: typing in the second window changes the model of the main window', (await textOf()) === before + ' + 1' && (await pop.title()).startsWith('• ') && (await page.title()).startsWith('• '), `${await textOf()} | ${await pop.title()}`);
    // completion: the list shows in the window of the editor
    await pop.keyboard.type(' + Appl');
    await pop.waitForSelector('.cm-tooltip-autocomplete');
    check('window: the completion list of the editor shows in the second window', (await pop.locator('.cm-tooltip-autocomplete').count()) === 1 && (await page.locator('.cm-tooltip-autocomplete').count()) === 0);
    await pop.keyboard.press('Escape');
    await shot('tiles-window-focus', pop);

    // the keys of the workbench work in the second window, and what they open shows there
    await pop.click('.popout-title');
    await pop.keyboard.press('Control+z');
    await pop.keyboard.press('Control+z');
    await page.waitForFunction(t => window.__workbench.getState().model.drgElements.find(e => e.id === 'd_affordability').expression.text === t, before).catch(() => {});
    check('window: Ctrl Z in the second window takes the change back', (await textOf()) === before, await textOf());
    await pop.keyboard.press('Control+k');
    await pop.waitForSelector('.dialog.goto');
    check('window: Ctrl K opens "Go to" in the window where the user is', (await pop.locator('.dialog.goto').count()) === 1 && (await page.locator('.dialog.goto').count()) === 0);
    await shot('tiles-window-goto', pop);
    await pop.keyboard.press('Escape');
    await pop.waitForSelector('.dialog.goto', { state: 'detached' });
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.dialog.goto');
    check('window: and in the main window when the user is there', (await pop.locator('.dialog.goto').count()) === 0);
    await page.keyboard.press('Escape');
    // a context menu of the second window shows there
    await page.click('[data-node="d_risk"] .shape');
    await pop.waitForSelector('.dt [data-r="0"][data-c="0"]');
    await pop.locator('.dt [data-r="0"][data-c="0"]').click({ button: 'right' });
    await pop.getByText('Sources of this rule…').waitFor();
    check('window: a right click in the second window opens its menu there', (await page.getByText('Sources of this rule…').count()) === 0);
    await shot('tiles-window-menu', pop);
    await pop.getByText('Sources of this rule…').click();
    await pop.waitForSelector('.sources-dialog');
    check('window: and the dialog of that menu shows there too', (await page.locator('.sources-dialog').count()) === 0);
    // the dialog stays in its window, with what was typed, when the user goes to the other window and back
    if (!(await pop.locator('#src-c0').count())) await pop.click('[data-source-add]');
    const firstField = pop.locator('#src-c0');
    await firstField.fill('Draft 9.9');
    await page.keyboard.press('Shift');
    const stays = { there: await pop.locator('.sources-dialog').count(), here: await page.locator('.sources-dialog').count(), text: await firstField.inputValue() };
    check('window: an open dialog stays in its window, with its text, when the user goes to the other window', stays.there === 1 && stays.here === 0 && stays.text === 'Draft 9.9', JSON.stringify(stays));
    await pop.keyboard.press('Shift');
    await pop.keyboard.press('Escape');
    await pop.waitForSelector('.sources-dialog', { state: 'detached' });
    await page.click('[data-node="d_affordability"] .shape');
    await pop.waitForSelector('.feel-editor .cm-content');
    // a message of the workbench shows where the user is
    await pop.click('.feel-editor .cm-content');
    await pop.keyboard.type(' ');
    await pop.keyboard.press('Control+s');
    await page.waitForFunction(() => { const s = window.__workbench.getState(); return s.rev === s.savedRev && !s.saving; });
    check('window: Ctrl S in the second window saves the model', !(await pop.title()).startsWith('• '), await pop.title());
    // the theme and the choice "Readable or FEEL" reach the second window
    await page.evaluate(() => window.__workbench.setTheme('dark'));
    check('window: the theme of the second window follows', (await pop.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
    await shot('tiles-window-dark', pop);
    await page.evaluate(() => window.__workbench.setTheme('light'));

    // back to the tiles: the button of the window
    await pop.click('[data-popout-dock]');
    await pop.waitForEvent('close').catch(() => {});
    await page.waitForFunction(() => [...document.querySelectorAll('.tiles .dv-tab')].some(t => t.textContent.trim() === 'Focus'));
    check('window: "Back to the workbench" closes the window and the view is a tile again', pop.isClosed() && (await tabs()).includes('Focus') && (await page.locator('.tile-focus .feel-editor .cm-content').count()) === 1, JSON.stringify(await tabs()));
    // back to the tiles: the user closes the window
    pop = await popOut();
    await page.waitForFunction(() => ![...document.querySelectorAll('.tiles .dv-tab')].some(t => t.textContent.trim() === 'Focus'));
    await pop.close();
    await page.waitForFunction(() => [...document.querySelectorAll('.tiles .dv-tab')].some(t => t.textContent.trim() === 'Focus'));
    check('window: when the user closes the window, the view is a tile again', (await tabs()).includes('Focus'));
    // "Go to" a decision brings the window of Focus to the front, and the layout menu closes the view
    pop = await popOut();
    await layoutMenu(true);
    await page.click('[data-tile-view="focus"]');
    await layoutMenu(false);
    await pop.waitForEvent('close').catch(() => {});
    check('window: the layout menu closes a view that has a window', pop.isClosed() && !(await tabs()).includes('Focus'), JSON.stringify(await tabs()));
    await views('focus');
    check('window: and opens it again as a tile', (await tabs()).includes('Focus'));
    // one view at a time: the windows close
    pop = await popOut();
    await page.keyboard.press('Alt+3');
    await page.waitForSelector('.workspace');
    await pop.waitForEvent('close').catch(() => {});
    check('window: with one view at a time there is no second window', pop.isClosed());
    await page.keyboard.press('Alt+6');
    await page.waitForSelector('.tiles .dv-dockview', { timeout: 10000 });
    await layoutMenu(true);
    await page.click('[data-layout-reset]');
    await layoutMenu(false);
    // a host that gives no window: a message, and the button goes away
    await page.waitForSelector(windowButton);
    await page.evaluate(() => { window.__open = window.open; window.open = () => null; });
    await page.click(windowButton);
    await page.waitForSelector('.toast.error');
    const noWindow = { toast: await page.locator('.toast.error').innerText(), buttons: await page.locator('[data-tile-window]').count(), tabs: await tabs(), kept: await page.evaluate(() => localStorage.getItem('dmnwb.popout')) };
    check('window: a host that gives no window: a message, the view stays, and the button goes away', /gave no second window/.test(noWindow.toast) && noWindow.buttons === 0 && noWindow.tabs.includes('Focus') && noWindow.kept === 'blocked', JSON.stringify(noWindow));
    await page.evaluate(() => { window.open = window.__open; localStorage.removeItem('dmnwb.popout'); });
    await page.keyboard.press('Alt+3');
    await page.waitForSelector('.workspace');
    await page.evaluate(() => window.__workbench.setTheme('system'));
    check('tiles: no errors in the console', errors.length === 0, errors.slice(0, 4).join(' | '));
  } finally {
    await context.close();
    server.kill?.();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
