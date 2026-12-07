// The desktop app, started for real (Electron, driven by Playwright). Run: npm run test:app -w @dmn-workbench/host-desktop
// Build first (npm run build). Playwright is not a dependency of this repository: install it globally.
// The test opens the app with its own settings folder and a copy of the sample models. It checks the start page,
// the menu, a folder, an assistant over MCP (a real MCP client), the dialog "Connect an assistant", the question
// about changes that are not saved, and a second start. The word "Copilot" must show nowhere.
// SHOTS=<folder> writes screenshots. --installed tests the packed app: npm run test:installed (after npm run pack).
import { execSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const require = createRequire(import.meta.url);
// --installed [path of the program] tests the packed app (npm run pack) and not the app from the source.
const at = process.argv.indexOf('--installed');
const installed = at < 0 ? null : resolve(process.argv[at + 1] ?? (process.platform === 'win32' ? join(appDir, 'release', 'win-unpacked', 'DMN Workbench.exe') : join(appDir, 'release', 'linux-unpacked', 'dmn-workbench')));
const electronPath = installed ?? require('electron');
let electron;
try { ({ _electron: electron } = await import('playwright')); } catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ _electron: electron } = createRequire(join(globalRoot, 'x.js'))('playwright'));
}
const SHOTS = process.env.SHOTS;
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const data = await mkdtemp(join(tmpdir(), 'dmnwb-app-data-'));
const ws = await mkdtemp(join(tmpdir(), 'dmnwb-app-'));
await cp(resolve(here, '../../workbench/samples'), ws, { recursive: true });
for (const name of ['fleet-insurance.dmn', 'fleet-insurance.tests.yaml']) await rm(join(ws, name), { force: true });

let failed = 0;
let lastCheck = '(none)';
const check = (name, ok, detail = '') => { lastCheck = name; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : '  → ' + detail}`); };
const exists = path => stat(path).then(() => true, () => false);
const sleep = ms => new Promise(done => setTimeout(done, ms));
// The run takes about half a minute. A step that waits with no end (an app that does not answer) must stop the run with a
// message, not hold it until the time limit of the job. unref: the timer does not keep a finished run alive.
setTimeout(() => {
  console.log(`FAIL the test did not end in 5 minutes. The last check was: ${lastCheck}`);
  try { app?.process().kill('SIGKILL'); } catch { /* the app is not started yet, or it is gone */ }
  process.exit(1);
}, 5 * 60 * 1000).unref();
const until = async (test, ms = 8000) => { const end = Date.now() + ms; for (;;) { const value = await test(); if (value || Date.now() > end) return value; await sleep(100); } };
// colorScheme: Playwright would hold the pages on the light scheme, and the theme of the app could not show
const launch = (...args) => electron.launch({ executablePath: electronPath, colorScheme: 'no-override', args: [...(installed ? [] : [appDir]), '--data', data, ...args] });
/** Every text, tooltip and label of the page that has the word. */
const found = page => page.evaluate(() => {
  const out = [];
  const word = /copilot/i;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (word.test(node.nodeValue) && !node.parentElement.closest('script, style')) out.push('text: ' + node.nodeValue.trim().slice(0, 90));
  for (const el of document.querySelectorAll('*')) for (const name of ['aria-label', 'title', 'placeholder', 'alt', 'value']) {
    const value = el.getAttribute(name);
    if (value && word.test(value)) out.push(`${name}: ${value.slice(0, 90)}`);
  }
  if (word.test(document.title)) out.push('page title: ' + document.title);
  return out;
});
const clean = async (page, where) => { const hits = await found(page); check(`no "Copilot" ${where}`, hits.length === 0, hits.slice(0, 5).join(' | ')); };
/** The bar with the menus is a page of its own, in a view at the top left of the main window. */
const isBar = page => /\/bar\.html$/.test(page.url());
/** The pages that are windows: every page but the bar. */
const pagesOf = app => app.windows().filter(page => !isBar(page));
const mainPage = app => until(() => app.windows().find(page => page.url() && page.url() !== 'about:blank' && !isBar(page)), 20000);
const barPageOf = app => until(() => app.windows().find(isBar), 20000);
/** The place of the view with the menus in the main window. */
const barBounds = app => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(window => window.contentView.children.length)?.contentView.children[0].getBounds() ?? null);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
/** The labels of the menu, with the path: "File > Open folder...". */
const menuLabels = app => app.evaluate(({ Menu }) => {
  const out = [];
  const walk = (items, path) => { for (const item of items) { if (item.type === 'separator') continue; const here = [...path, item.label.replace(/&/g, '')]; out.push(here.join(' > ')); if (item.submenu) walk(item.submenu.items, here); } };
  walk(Menu.getApplicationMenu().items, []);
  return out;
});
const clickMenu = (app, top, label) => app.evaluate(({ Menu }, [top, label]) => {
  const plain = item => item.label.replace(/&/g, '');
  Menu.getApplicationMenu().items.find(item => plain(item) === top).submenu.items.find(item => plain(item) === label).click();
}, [top, label]);
const connection = async () => JSON.parse(await readFile(join(data, 'connection.json'), 'utf8'));
async function mcpClient({ url, token }) {
  const client = new Client({ name: 'desktop-app-test', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}
const textOf = result => result.content?.[0]?.text ?? '';

let app = await launch();
let client;
try {
  // ---- the start page ----
  const page = await mainPage(app);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The question about changes that are not saved is a window of the app itself (see the stubs below). Playwright
  // also sees it as a dialog of the page: with this listener it leaves it alone.
  page.on('dialog', () => {});
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // The console names no address for a request that failed. This does: the request, and what the host answered.
  page.on('response', async r => {
    if (r.status() < 500) return;
    const body = await r.text().catch(() => '');
    errors.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')} ${body.slice(0, 300)}`);
  });
  // the page is ready when it has its data from the main program
  await page.waitForFunction(() => document.getElementById('version')?.textContent);
  check('the app starts with the start page', (await page.title()) === 'DMN Workbench' && (await page.textContent('h1')) === 'DMN Workbench');
  check('the window has the name of the app', (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())) === 'DMN Workbench');
  check('the start page has Open folder, and no folders yet', (await page.locator('#open').count()) === 1 && /No folders yet/.test(await page.textContent('#recent')));
  check('the start page shows the version', /^Version \d+\.\d+\.\d+$/.test(await page.textContent('#version')), await page.textContent('#version'));
  check('the start page has a link to the examples on the web page', (await page.getAttribute('#examples', 'href')) === 'https://thomasrohde.github.io/dmn-workbench/#examples' && (await page.locator('#examples').isVisible()));
await clean(page, 'on the start page');
  await shot(page, 'start-empty');

  // ---- the bar at the top of the window ----
  const barPage = await barPageOf(app);
  check('the window has a bar with the menus', !!barPage);
  await barPage.waitForFunction(() => document.querySelectorAll('#menus button').length > 0);
  check('the bar has the five menus', (await barPage.locator('#menus button').allTextContents()).join(' ') === 'File Edit View Assistant Help', (await barPage.locator('#menus button').allTextContents()).join(' '));
  check('the menu of Windows is not shown', (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMenuBarVisible())) === false);
  const padding = target => target.evaluate(() => getComputedStyle(document.body).paddingTop);
  check('the start page keeps the height of the bar free', (await padding(page)) === '36px', await padding(page));
  const closed = await until(async () => { const bounds = await barBounds(app); return bounds && bounds.height === 36 && bounds.width > 200 && bounds.width < 500 ? bounds : null; });
  check('the view of the bar is as large as the bar', !!closed, JSON.stringify(await barBounds(app)));
  await barPage.click('#menus button:has-text("File")');
  await barPage.waitForSelector('#drop button:has-text("Open folder")', { state: 'visible' });
  const fileItems = await barPage.locator('#drop button').allTextContents();
  check('the menu File of the bar has its entries, with the keys', fileItems.some(text => /Open folder\.\.\.\s*Ctrl\+Shift\+O/.test(text)) && fileItems.some(text => /^Exit/.test(text)), fileItems.join(' | '));
  check('with no folder open, "Close folder" cannot be chosen', await barPage.locator('#drop button:has-text("Close folder")').isDisabled());
  check('the view is larger while a menu is open', ((await barBounds(app))?.height ?? 0) > 100, JSON.stringify(await barBounds(app)));
  const fits = await barPage.evaluate(() => { const drop = document.getElementById('drop'); return { max: parseFloat(getComputedStyle(drop).maxHeight), bottom: drop.getBoundingClientRect().bottom, room: innerHeight, scrolls: getComputedStyle(drop).overflowY }; });
  check('an open menu stays in the window, and scrolls when the window is small', fits.max > 0 && fits.max <= fits.room - 36 && fits.bottom <= fits.room && fits.scrolls === 'auto', JSON.stringify(fits));
  // the window gets narrow while the last menu is open: the menu moves to the left, into the view
  const sizeBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize());
  // with a menu open, the pointer on another name opens that menu (a click would close it again)
  await barPage.hover('#menus button:has-text("Help")');
  await barPage.waitForSelector('#drop button:has-text("About")', { state: 'visible' });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(560, 420); });
  const inside = () => barPage.evaluate(() => { const drop = document.getElementById('drop'); const box = drop.getBoundingClientRect(); return !drop.hidden && drop.style.visibility !== 'hidden' && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight; });
  check('an open menu stays in the view when the window gets narrow', !!(await until(inside)), JSON.stringify(await barPage.evaluate(() => ({ box: document.getElementById('drop').getBoundingClientRect().toJSON(), w: innerWidth, h: innerHeight }))));
  await app.evaluate(({ BrowserWindow }, [width, height]) => { BrowserWindow.getAllWindows()[0].setSize(width, height); }, sizeBefore);
  await barPage.hover('#menus button:has-text("File")');
  await barPage.waitForSelector('#drop button:has-text("Open folder")', { state: 'visible' });
  await shot(barPage, 'bar-file');
  await barPage.keyboard.press('ArrowRight');
  await barPage.waitForSelector('#drop button:has-text("Cut")', { state: 'visible' });
  check('the arrow keys go to the next menu', (await barPage.getAttribute('#menus button:has-text("Edit")', 'aria-expanded')) === 'true');
  await barPage.keyboard.press('Escape');
  check('Escape closes the menu, and the view is small again', !!(await until(async () => (await barBounds(app))?.height === 36)) && (await barPage.locator('#drop').isHidden()), JSON.stringify(await barBounds(app)));
  // zoom with the keys of the menu: the page of the window gets larger, the bar does not
  const zoomOf = () => app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; return { page: window.webContents.getZoomLevel(), bar: window.contentView.children[0].webContents.getZoomLevel() }; });
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu().items.find(item => item.label.replace(/&/g, '') === 'View').submenu.items.find(item => item.label.replace(/&/g, '') === 'Zoom in').click(); });
  const zoomed = await zoomOf();
  check('Zoom in makes the page larger and leaves the bar as it is', zoomed.page === 0.5 && zoomed.bar === 0, JSON.stringify(zoomed));
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu().items.find(item => item.label.replace(/&/g, '') === 'View').submenu.items.find(item => item.label.replace(/&/g, '') === 'Actual size').click(); });
  check('Actual size takes the zoom back', (await zoomOf()).page === 0);
  await clean(barPage, 'in the bar');

  // ---- the menu ----
  const labels = await menuLabels(app);
  check(installed ? 'the packed app has no developer tools in the menu' : 'the app from the source has the developer tools in the menu', labels.includes('View > Developer tools') === !installed);
  if (installed) check('the packed app says that it is packed', await app.evaluate(({ app }) => app.isPackaged));
  for (const wanted of ['File > Open folder...', 'File > Open recent', 'File > Close folder', 'File > Exit', 'Assistant > Connect an assistant...', 'Help > Check for updates...', 'Help > Check for updates at the start', 'Help > About DMN Workbench']) check(`the menu has "${wanted}"`, labels.includes(wanted), labels.join(' | '));
  check('no menu entry names Copilot', !labels.some(label => /copilot/i.test(label)), labels.filter(label => /copilot/i.test(label)).join(' | '));

  // ---- the automatic update: the setting, and no check in a test ----
  const settingsNow = async () => JSON.parse(await readFile(join(data, 'settings.json'), 'utf8'));
  check('the app looks for a new version at the start, unless the user says no', (await settingsNow()).updateCheck === true);
  check('a test run does not look for a new version', (await settingsNow()).lastUpdateCheck === undefined);
  await barPage.click('#menus button:has-text("Help")');
  await barPage.waitForSelector('#drop button:has-text("Check for updates at the start")', { state: 'visible' });
  check('the menu Help has the setting, switched on', (await barPage.getAttribute('#drop button:has-text("Check for updates at the start")', 'aria-checked')) === 'true' && (await barPage.getAttribute('#drop button:has-text("Check for updates at the start")', 'role')) === 'menuitemcheckbox');
  await barPage.click('#drop button:has-text("Check for updates at the start")');
  check('a click turns the check at the start off, and the app keeps that', !!(await until(async () => (await settingsNow()).updateCheck === false)));
  await clickMenu(app, 'Help', 'Check for updates at the start');
  check('a second click turns it on again', !!(await until(async () => (await settingsNow()).updateCheck === true)));
  await app.evaluate(({ dialog }) => { globalThis.__said = []; dialog.showMessageBox = async (...args) => { globalThis.__said.push(args[args.length - 1].message); return { response: 0 }; }; });
  await clickMenu(app, 'Help', 'Check for updates...');
  check('"Check for updates" in a test run says that this copy does not update itself', (await until(() => app.evaluate(() => globalThis.__said[0]))) === 'This copy of the app does not update itself.');

  // ---- the MCP server runs before a folder is open ----
  const first = await connection();
  check('the app writes where it listens for an assistant', /^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(first.url) && /^[0-9a-f]{64}$/.test(first.token) && first.folder === null, JSON.stringify({ ...first, token: '…' }));
  check('a request without the token is refused', (await fetch(first.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status === 401);
  client = await mcpClient(first);
  check('an MCP client connects with the newest protocol version', client.getNegotiatedProtocolVersion() === '2026-07-28', String(client.getNegotiatedProtocolVersion()));
  check('the rules of the server name the skills and not Copilot', /read_skill/.test(client.getInstructions() ?? '') && !/copilot|canvas/i.test(client.getInstructions() ?? ''));
  const tools = (await client.listTools()).tools.map(tool => tool.name);
  check('the client gets the actions and the tool for the skills', tools.length === 27 && tools.includes('propose_change') && tools.includes('read_skill'), tools.length + ' tools');
  const early = await client.callTool({ name: 'get_model_summary', arguments: {} });
  check('with no folder open, an action says so', early.isError === true && /No folder is open in DMN Workbench/.test(textOf(early)), textOf(early).slice(0, 120));
  const skill = await client.callTool({ name: 'read_skill', arguments: { name: 'dmn-workbench' } });
  check('the client reads a skill, in the edition without Copilot', /^# Drive DMN Workbench/.test(textOf(skill)) && !/copilot|canvas/i.test(textOf(skill)), textOf(skill).slice(0, 80));

  // ---- open a folder ----
  await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, ws);
  await page.click('#open');
  await page.waitForSelector('.cases tbody tr', { timeout: 20000 });
  check('Open folder shows the workbench with the first model', (await page.locator('.node').count()) > 3 && /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{48}\/$/.test(page.url().split('?')[0]), page.url());
  const info = await page.evaluate(() => fetch('api/info').then(r => r.json()));
  check('the page is told that the assistant is of the kind "mcp"', info.assistant === 'mcp', JSON.stringify(info));
  check('the app has the wizard compiler', info.wizardCompiler === true, JSON.stringify(info));
  check('the workbench has no request buttons', (await page.locator('.ask-btn').count()) === 0 && (await page.locator('.cp-btn').count()) === 0);
  check('the workbench page keeps the height of the bar free', (await padding(page)) === '36px', await padding(page));
  check('the bar shows the folder', !!(await until(async () => (await barPage.textContent('#folder')) === basename(ws))), await barPage.textContent('#folder'));
  // ---- the theme: the app has the setting (View > Theme), and the page follows ----
  const shown = () => page.evaluate(() => document.documentElement.dataset.theme);
  check('the workbench page has no theme button of its own in the app', (await page.locator('[data-theme-choice]').count()) === 0);
  const before = await shown();
  await barPage.click('#menus button:has-text("View")');
  await barPage.waitForSelector('#drop button:has-text("Dark")', { state: 'visible' });
  check('the menu View has the theme, with the choice of now', (await barPage.getAttribute('#drop button:has-text("As the system")', 'aria-checked')) === 'true');
  await barPage.click('#drop button:has-text("Dark")');
  check('the theme Dark makes the workbench page dark', !!(await until(async () => (await shown()) === 'dark')), `${before} -> ${await shown()}`);
  check('the bar is dark too', !!(await until(() => barPage.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches))));
  check('the app keeps the theme', JSON.parse(await readFile(join(data, 'settings.json'), 'utf8')).theme === 'dark');
  await barPage.click('#menus button:has-text("View")');
  await barPage.waitForSelector('#drop button:has-text("Light")', { state: 'visible' });
  check('the menu marks the dark theme', (await barPage.getAttribute('#drop button:has-text("Dark")', 'aria-checked')) === 'true');
  await barPage.click('#drop button:has-text("Light")');
  check('the theme Light makes the page light again', !!(await until(async () => (await shown()) === 'light')), String(await shown()));
  check('the workbench page has no bridge to the main program', (await page.evaluate(() => typeof window.desktop)) === 'undefined');
  const title = await until(async () => { const t = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()); return t.endsWith(`${basename(ws)} - DMN Workbench`) ? t : null; });
  check('the title of the window has the model and the folder', !!title && /\.dmn - /.test(title), String(title));
  await clean(page, 'in the workbench');
  // the app starts with the tiles: Map, Focus and Tests. The layout menu of the top bar opens another view.
  check('the workbench starts with the tiles', (await page.locator('.tiles .dv-tab').allTextContents()).map(t => t.trim()).join(' ') === 'Map Focus Tests', (await page.locator('.tiles .dv-tab').allTextContents()).join(' '));
  const layoutMenu = async open => { if (((await page.locator('.layout-list').count()) > 0) !== open) await page.click('[data-layout-menu]'); };
  await layoutMenu(true);
  await page.click('[data-tile-view="help"]');
  await page.waitForSelector('.hp .hp-section');
  await clean(page, 'in Help');
  await layoutMenu(true);
  await page.click('[data-tile-view="help"]');
  await layoutMenu(false);
  await shot(page, 'workbench');

  // ---- a view in a window of its own ----
  {
    const windowButton = '.dv-groupview:has(.tile-focus) [data-tile-window]';
    await page.waitForSelector(windowButton);
    const [view] = await Promise.all([app.waitForEvent('window'), page.click(windowButton)]);
    await view.waitForSelector('.app.popout[data-popout="focus"] .tile-focus');
    check('a view of the tiles opens in a window of its own', /\/popout\.html$/.test(new URL(view.url()).pathname) && pagesOf(app).length === 2 && !(await page.locator('.tiles .dv-tab').allTextContents()).map(t => t.trim()).includes('Focus'), view.url());
    check('the window of the view has no bridge to the main program', (await view.evaluate(() => typeof window.desktop)) === 'undefined');
    const viewTitle = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(window => window.getTitle()).find(title => title.startsWith('Focus')) ?? null);
    check('the window of the view has the name of the view', /^Focus · .*\.dmn · DMN Workbench$/.test(String(viewTitle)), String(viewTitle));
    await view.keyboard.press('Control+k');
    await view.waitForSelector('.dialog.goto');
    check('the keys of the workbench work in the window of the view', (await page.locator('.dialog.goto').count()) === 0);
    await view.keyboard.press('Escape');
    await shot(view, 'view-window');
    // the window of a view opens no window, and goes to no other page
    await view.evaluate(() => { window.open('popout.html'); window.open('api/info'); });
    await sleep(300);
    check('the window of a view opens no window itself', pagesOf(app).length === 2);
    await clean(view, 'in the window of a view');
    // the click closes its own window: the window can be gone before the click reports back
    await Promise.all([view.waitForEvent('close'), view.click('[data-popout-dock]').catch(error => { if (!/has been closed/.test(String(error))) throw error; })]);
    check('"Back to the workbench" closes the window, and the view is a tile again', !!(await until(async () => (await page.locator('.tiles .dv-tab').allTextContents()).map(t => t.trim()).includes('Focus'))) && pagesOf(app).length === 1);
    // any other address gets no window
    await page.evaluate(() => { window.open('popout.html?x=1'); window.open('index.html'); });
    await sleep(300);
    check('only the page for a view gets a window', pagesOf(app).length === 1);
  }
  // one view at a time, with the names in the top bar
  await layoutMenu(true);
  await page.click('[data-layout="single"]');
  await layoutMenu(false);
  await page.click('.views button:has-text("Split")');
  check('"One view at a time" shows the names of the views in the top bar', (await page.locator('.tiles').count()) === 0 && (await page.locator('.view-split').count()) === 1);
  check('the app keeps the layout in a file of the user', !!(await until(async () => { try { return JSON.parse(await readFile(join(data, 'view.json'), 'utf8'))['dmn-workbench.tiles'] === '0'; } catch { return false; } })));
  check('the connection file names the open folder', (await until(async () => (await connection()).folder)) !== null);

  // ---- an assistant works on the open model ----
  const summary = await client.callTool({ name: 'get_model_summary', arguments: {} });
  check('the assistant reads the open model', !summary.isError && /\.dmn$/.test(summary.structuredContent?.file ?? ''), textOf(summary).slice(0, 160));
  const resource = await client.readResource({ uri: 'dmn-workbench://open/model.dmn' });
  check('the assistant reads the model as a resource', /<definitions/.test(resource.contents[0].text ?? ''));
  const decision = 'Credit risk category';
  const opened = await client.callTool({ name: 'open_file', arguments: { path: 'loan-pre-approval.dmn' } });
  await page.waitForFunction(() => /loan-pre-approval/.test(document.title), null, { timeout: 10000 }).catch(() => {});
  check('the assistant opens another model', !opened.isError, textOf(opened).slice(0, 160));
  const proposed = await client.callTool({ name: 'propose_change', arguments: { title: 'Low risk starts at 740', description: 'Rule 1 needs a score of 740 or more.', operations: [{ op: 'set_cell', decision, rule: 1, part: 'input', column: 1, text: '>= 740' }] } });
  check('the assistant makes a proposal', !proposed.isError, textOf(proposed).slice(0, 200));
  await page.waitForSelector('.proposal', { timeout: 8000 }).catch(() => {});
  const bar = (await page.locator('.proposal').count()) ? await page.textContent('.proposal') : '';
  check('the proposal shows with neutral words, Accept and Reject', /The assistant proposes: Low risk starts at 740/.test(bar) && (await page.locator('.proposal button:text-is("Accept")').count()) === 1 && (await page.locator('.proposal button:has-text("Reject")').count()) === 1, bar.slice(0, 120));
  await clean(page, 'while a proposal waits');
  await shot(page, 'proposal');
  await page.click('.proposal button:text-is("Accept")');
  const status = await until(async () => { const s = await client.callTool({ name: 'get_proposal_status', arguments: {} }); return /accepted/i.test(textOf(s)) ? s : null; });
  check('the assistant sees that the user accepted', !!status, status ? '' : textOf(await client.callTool({ name: 'get_proposal_status', arguments: {} })).slice(0, 200));

  // ---- the dialog "Connect an assistant" ----
  await barPage.click('#menus button:has-text("Assistant")');
  await barPage.waitForSelector('#drop button:has-text("Connect an assistant")', { state: 'visible' });
  const [dialogPage] = await Promise.all([app.waitForEvent('window'), barPage.click('#drop button:has-text("Connect an assistant")')]);
  check('a click on an entry closes the menu of the bar', !!(await until(async () => (await barBounds(app))?.height === 36)));
  await dialogPage.waitForSelector('#config');
  await dialogPage.waitForFunction(() => window.configText().length > 20);
  const configText = () => dialogPage.evaluate(() => window.configText());
  check('the dialog says that it is ready', /^Ready\./.test(await dialogPage.textContent('#status-text')), await dialogPage.textContent('#status-text'));
  check('the dialog shows the address, and hides the token', (await dialogPage.inputValue('#url')) === first.url && (await dialogPage.getAttribute('#token', 'type')) === 'password' && (await dialogPage.inputValue('#token')) === first.token);
  check('the token is asked for at first, and the dialog says how to switch it off', (await dialogPage.isChecked('#require-token')) && /cannot send a token/.test(await dialogPage.textContent('#require-note')), await dialogPage.textContent('#require-note'));
  const config = JSON.parse(await configText());
  check('the settings text is in a code view, with colours', (await dialogPage.locator('#config .cm-content .tok-propertyName').count()) > 3 && (await dialogPage.locator('#config .cm-content').getAttribute('aria-readonly')) === 'true');
  const box = name => dialogPage.locator(name).boundingBox();
  const [checkBox, pageHeight] = [await box('#require-token'), await dialogPage.evaluate(() => innerHeight)];
  check('the dialog shows the check box of the token with no scroll', !!checkBox && checkBox.y + checkBox.height < pageHeight && (await dialogPage.evaluate(() => document.querySelector('.connect-body').scrollTop === 0 && scrollY === 0)), JSON.stringify({ checkBox, pageHeight }));
  check('the copy buttons are icons with a name', (await dialogPage.getAttribute('#copy-config', 'aria-label')) === 'Copy the settings' && (await dialogPage.getAttribute('#copy-url', 'aria-label')) === 'Copy the address' && (await dialogPage.textContent('#copy-config')).trim() === '');
  const entry = config.servers?.['dmn-workbench'];
  check('the settings text for VS Code starts the bridge, with no address and no token', entry?.type === 'stdio' && entry.command === electronPath && /bridge\.cjs$/.test(entry.args?.[0] ?? '') && entry.env?.ELECTRON_RUN_AS_NODE === '1' && !(await configText()).includes(first.token), JSON.stringify(config));
  await dialogPage.click('#copy-config');
  const copied = await until(() => app.evaluate(({ clipboard }) => clipboard.readText()));
  check('Copy puts the settings text on the clipboard', copied === await configText() && /copied/.test(await dialogPage.textContent('#copied')) && (await dialogPage.locator('#copy-config.done').count()) === 1);
  await app.evaluate(({ clipboard }) => clipboard.clear());
  await dialogPage.click('#tabs button:nth-child(2)');
  check('the second form is for other programs', JSON.parse(await configText()).mcpServers?.['dmn-workbench']?.type === 'stdio');
  await dialogPage.click('#tabs button:nth-child(3)');
  const byAddress = JSON.parse(await configText()).mcpServers?.['dmn-workbench'];
  check('the third form connects by address, with the token', byAddress?.url === first.url && byAddress.headers.Authorization === `Bearer ${first.token}`);
  await dialogPage.click('#tabs button:nth-child(1)');

  // ---- an assistant that starts a command: the settings text of the dialog, used as it is ----
  const started = new Client({ name: 'desktop-app-test-stdio', version: '1.0.0' });
  // the bridge finds the app through its connection file; the test app keeps that file in its own data folder,
  // so the settings text names the file
  check('with a data folder of its own, the settings text names the connection file', entry.args?.[1] === '--connection' && entry.args?.[2] === join(data, 'connection.json'), JSON.stringify(entry.args));
  await started.connect(new StdioClientTransport({ command: entry.command, args: entry.args, env: { ...process.env, ...entry.env }, stderr: 'pipe' }));
  const viaBridge = await started.callTool({ name: 'get_model_summary', arguments: {} });
  check('an assistant that starts the bridge reads the open model', !viaBridge.isError && /loan-pre-approval\.dmn$/.test(viaBridge.structuredContent?.file ?? ''), textOf(viaBridge).slice(0, 160));
  check('the bridge has the same tools as the app', (await started.listTools()).tools.length === tools.length);
  await started.close();
  await dialogPage.click('#show-token');
  check('Show shows the token', (await dialogPage.getAttribute('#token', 'type')) === 'text');
  await clean(dialogPage, 'in the dialog');
  await shot(dialogPage, 'connect');
  // the click closes the page: when the page goes before the click reports back, the click fails, and that is no fault
  await Promise.all([dialogPage.waitForEvent('close'), dialogPage.click('#close').catch(error => { if (!/has been closed/.test(String(error))) throw error; })]);
  check('Close closes the dialog', pagesOf(app).length === 1);

  // ---- links that open a window ----
  await app.evaluate(({ shell }) => { globalThis.__opened = []; shell.openExternal = async url => { globalThis.__opened.push(url); }; });
  await page.evaluate(() => { window.open('api/wizard/html?path=loan-pre-approval.wizard.html'); window.open('https://example.com/docs'); window.open('http://127.0.0.1:9/other'); window.open('api/info'); });
  await sleep(300);
  const openedUrls = await app.evaluate(() => globalThis.__opened);
  check('a built wizard and a link to the web open in the browser of the user, and nothing else does', openedUrls.length === 2 && /\/api\/wizard\/html\?path=/.test(openedUrls[0]) && openedUrls[1] === 'https://example.com/docs', JSON.stringify(openedUrls));
  check('no link opens a second window in the app', pagesOf(app).length === 1);

  // ---- changes that are not saved ----
  const asked = () => app.evaluate(() => globalThis.__asked ?? 0);
  const answer = choice => app.evaluate(({ dialog }, choice) => { globalThis.__asked = 0; dialog.showMessageBoxSync = () => { globalThis.__asked++; return choice; }; }, choice);
  await answer(0);
  await clickMenu(app, 'File', 'Close folder');
  check('Close folder asks when the model has changes', (await until(asked)) === 1);
  await sleep(300);
  check('"Stay" keeps the folder open, with the change', (await page.locator('.node').count()) > 3 && (await connection()).folder !== null && !(await client.callTool({ name: 'get_model_summary', arguments: {} })).isError);
  // Exit, and then "Stay": the app goes on, with its servers
  await answer(0);
  await app.evaluate(({ app }) => { app.quit(); });
  check('Exit asks when the model has changes', (await until(asked)) === 1);
  await sleep(400);
  check('"Stay" after Exit keeps the app at work: the page saves and the assistant reads', pagesOf(app).length === 1 && (await page.evaluate(() => fetch('api/info').then(r => r.ok))) === true && !(await client.callTool({ name: 'get_model_summary', arguments: {} })).isError && (await exists(join(data, 'connection.json'))));
  await answer(1);
  await clickMenu(app, 'File', 'Close folder');
  await page.waitForSelector('#open', { timeout: 10000 });
  check('"Go on without saving" closes the folder', (await asked()) === 1 && (await until(async () => (await connection()).folder === null)) === true);
  const after = await client.callTool({ name: 'get_model_summary', arguments: {} });
  check('the assistant is told that no folder is open', after.isError === true && /No folder is open/.test(textOf(after)));
  check('the start page lists the folder', (await page.textContent('.recent .name')) === basename(ws) && (await page.getAttribute('.recent .open', 'title')).toLowerCase() === ws.toLowerCase(), await page.textContent('#recent'));
  check('the menu lists the folder', (await menuLabels(app)).some(label => label.startsWith('File > Open recent > ') && label.toLowerCase().endsWith(ws.toLowerCase())));
  await clean(page, 'on the start page with a folder in the list');
  await shot(page, 'start-recent');
  await page.click('.recent .open');
  await page.waitForSelector('.cases tbody tr', { timeout: 20000 });
  check('a click on a recent folder opens it', (await page.locator('.node').count()) > 3);
  check('the same MCP connection works on the folder that is open now', !(await client.callTool({ name: 'list_models', arguments: {} })).isError);
  check('no errors in the console of the app', errors.length === 0, errors.slice(0, 4).join(' | '));

  // ---- a second start ----
  await client.close();
  client = null;
  await app.close();
  app = null;
  check('the connection file is gone when the app is closed', !(await exists(join(data, 'connection.json'))));
  app = await launch('--folder', ws);
  const again = await mainPage(app);
  await again.waitForSelector('.cases tbody tr', { timeout: 20000 });
  check('--folder opens the folder at the start', (await again.locator('.node').count()) > 3);
  check('the layout of the last run is back after a new start', (await again.locator('.tiles').count()) === 0 && (await again.locator('.view-split').count()) === 1 && (await again.evaluate(() => localStorage.getItem('dmn-workbench.tiles'))) === '0');
  const second = await connection();
  check('the address and the token are the same after a new start', second.url === first.url && second.token === first.token, `${second.url} / ${first.url}`);
  client = await mcpClient(second);
  check('the assistant connects again with the same settings', !(await client.callTool({ name: 'get_model_summary', arguments: {} })).isError);
} catch (error) {
  failed++;
  console.log('FAIL the test stopped: ' + (error?.stack ?? error));
} finally {
  // an app that does not close must not hold the test run until the time limit of the job
  const orStop = (work, ms = 15000) => Promise.race([Promise.resolve(work).catch(() => {}), sleep(ms)]);
  await orStop(client?.close());
  if (await orStop(app?.close().then(() => true)) !== true && app) { console.log('NOTE the app did not close in time: its process is stopped'); try { app.process().kill('SIGKILL'); } catch { /* it is gone */ } }
  await sleep(300);
  for (const dir of [data, ws]) await rm(dir, { recursive: true, force: true }).catch(() => {});
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
