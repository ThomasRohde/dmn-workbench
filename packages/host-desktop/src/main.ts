/**
 * DMN Workbench as a desktop app. This is the main program of Electron.
 *
 * It shows one window. With no folder open, the window shows the start page (Open folder, and the folders that
 * were open before). With a folder open, it shows the workbench: the same page as the Copilot canvas, served by
 * the host core of this process, and told that the assistant is of the kind "mcp". So the page has no request
 * buttons and uses neutral words.
 *
 * An assistant connects through the MCP server (packages/host-mcp). The server starts with the app and keeps
 * its address and its token between runs, so that the settings of an assistant stay valid. The dialog
 * "Connect an assistant" shows them.
 *
 * The window has no title bar of Windows. The top of the window is a bar in the look of the app: the menus on
 * the left (a small page of the app in its own view, pages/bar.html), a free part to move the window, and the
 * three window buttons of Windows on the right. The menu of Electron is still there, but not shown: it gives
 * the keys (Ctrl+Shift+O, F11, ...).
 *
 * The app updates itself: see update.ts, and the part "the automatic update" below.
 *
 * Arguments: --folder <path> opens that folder. --data <path> keeps the settings in that folder (for tests).
 * With --data the app does not look for a new version.
 */
import { app, BrowserWindow, Menu, WebContentsView, nativeTheme, clipboard, dialog, ipcMain, net, session, shell, type IpcMainInvokeEvent, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { autoUpdater } from 'electron-updater';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOST_VERSION, cleanRoot, startWorkbench, type Workbench } from '@dmn-workbench/host-core';
import { loadSkills, startMcpServer, type LoadedSkills, type McpEndpoint } from '@dmn-workbench/host-mcp';
import { clientConfigs, type ConnectionFile } from './connect';
import { addRecent, newToken, readSettings, removeRecent, writeSettings, type Settings, type ThemeChoice } from './settings';
import { switchingSource } from './source';
import { canUpdate, listHas, listName, listUrl, signatureFits, updateDue } from './update';
import updateKeys from '../update-keys.json';

const NAME = 'DMN Workbench';
const WEB_PAGE = 'https://thomasrohde.github.io/dmn-workbench/';
const argValue = (argv: string[], name: string) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };

app.setName(NAME);
const dataDir = argValue(process.argv, '--data');
if (dataDir) app.setPath('userData', resolve(dataDir));

// Where the files of the app are: in the installed app next to the program, in the repository in their packages.
const repo = resolve(__dirname, '..', '..', '..');
const shipped = join(process.resourcesPath ?? '', 'workbench');
const uiDir = app.isPackaged ? join(shipped, 'ui') : join(repo, 'plugin', 'extensions', 'dmn-workbench', 'ui');
const compilerPlaces = app.isPackaged ? [join(shipped, 'wizard', 'compile.mjs')] : [join(repo, 'plugin', 'extensions', 'dmn-workbench', 'wizard', 'compile.mjs'), join(repo, 'packages', 'wizard', 'dist', 'compile.mjs')];
const skillPlaces = app.isPackaged ? [join(shipped, 'skills')] : [join(repo, 'plugin', 'skills'), join(repo, 'packages', 'host-mcp', 'skills')];
const iconFile = app.isPackaged ? join(shipped, 'icon.png') : join(__dirname, '..', 'build', 'icon.png');
const pagesDir = join(__dirname, '..', 'pages');
const pagesUrl = pathToFileURL(pagesDir).href + '/';
const preload = join(__dirname, 'preload.cjs');
/** What an assistant starts to reach this app: this program as Node.js, with the bridge file. */
// With --data the connection file is not where the bridge looks by itself: then the settings name the file.
// An AppImage (Linux) has its files in a folder that is new at each start. So the bridge file is copied to the
// data folder of the user, and the command is the AppImage file itself.
function bridgeFile(): string {
  const inApp = join(__dirname, 'bridge.cjs');
  if (!process.env.APPIMAGE) return inApp;
  try {
    const copy = join(app.getPath('userData'), 'bridge.cjs');
    mkdirSync(app.getPath('userData'), { recursive: true });
    copyFileSync(inApp, copy);
    return copy;
  } catch (error) { console.error('The bridge file was not copied:', error); return inApp; }
}
const bridgeCommand = { command: process.env.APPIMAGE ?? process.execPath, args: [bridgeFile(), ...(dataDir ? ['--connection', join(resolve(dataDir), 'connection.json')] : [])] };

const settingsFile = () => join(app.getPath('userData'), 'settings.json');
const connectionFile = () => join(app.getPath('userData'), 'connection.json');
/** What the workbench page keeps for the user (the tiles, the sizes, the last model): see view-store.ts of host-core. */
const viewFile = () => join(app.getPath('userData'), 'view.json');
let settings: Settings;
const save = () => { try { writeSettings(settingsFile(), settings); } catch (error) { console.error('The settings were not saved:', error); } };

let win: BrowserWindow | null = null;
/** The view with the menus, at the top left of the window. */
let bar: WebContentsView | null = null;
/** The height of the bar at the top of the window, and the part on the right that the window buttons need. */
const BAR_HEIGHT = 36;
const WINDOW_BUTTONS = 140;
/**
 * The colours that the main program gives to Windows: the part of the bar with the window buttons, and the
 * window before its page shows. The pages have the same colours (pages.css, and the dark theme of the workbench).
 */
const chrome = () => nativeTheme.shouldUseDarkColors ? { bar: '#0F161B', symbols: '#DCE8EF', page: '#0F161B' } : { bar: '#ffffff', symbols: '#003755', page: '#ffffff' };
const BAR_START = { width: 420, height: BAR_HEIGHT };
/** What the bar page asks for: its own width, and more height while a menu is open. */
let barSize = { ...BAR_START };
let connectWin: BrowserWindow | null = null;
let open: { root: string; workbench: Workbench } | null = null;
let opening = false;
/** Set when the user chose to stay on a model with changes that are not saved. */
let stayed: (() => void) | null = null;
let mcp: McpEndpoint | null = null;
let mcpProblem: string | null = null;
let skills: LoadedSkills | undefined;
const source = switchingSource();

// ---- the MCP server ----

async function startMcp(): Promise<void> {
  const start = (port: number) => startMcpServer({ workbench: source, version: HOST_VERSION, token: settings.token, withoutToken: () => !settings.tokenRequired, port, skills, onError: error => console.error('MCP:', error.message) });
  mcpProblem = null;
  try {
    try { mcp = await start(settings.port); } catch (error) {
      // the port of the last run is taken by another program: take a free one
      if (!settings.port || (error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
      mcp = await start(0);
    }
    if (settings.port !== mcp.port) { settings.port = mcp.port; save(); }
  } catch (error) {
    mcp = null;
    mcpProblem = error instanceof Error ? error.message : String(error);
    console.error('The MCP server did not start:', mcpProblem);
  }
  writeConnection();
}

/** Tell other programs of this user (the bridge for an assistant that starts a command) where the app listens. */
function writeConnection(): void {
  try {
    if (!mcp) { rmSync(connectionFile(), { force: true }); return; }
    const content: ConnectionFile = { url: mcp.url, token: settings.token, version: HOST_VERSION, pid: process.pid, folder: open?.root ?? null };
    writeFileSync(connectionFile(), JSON.stringify(content, null, 2) + '\n', { mode: 0o600 });
  } catch (error) { console.error('The connection file was not written:', error); }
}

// ---- the window ----

const isOwnPage = (url: string) => url.startsWith(pagesUrl);
const isWorkbenchPage = (url: string) => !!open && url.startsWith(open.workbench.url);
const isBuiltWizard = (url: string) => !!open && (url.startsWith(open.workbench.url + 'api/wizard/html?') || url.startsWith(open.workbench.url + 'preview.html?'));
const titleOf = (pageTitle?: string) => (open ? `${pageTitle && pageTitle !== NAME ? pageTitle + ' - ' : ''}${basename(open.root)} - ${NAME}` : NAME);

/** The page for a view in a window of its own. Only this one address, and only from the workbench page of the main window. */
const isViewWindow = (url: string) => !!open && url === open.workbench.url + 'popout.html';
/** The windows of views (a view of the tiles in a window of its own). They close with the main window. */
const viewWins = new Set<BrowserWindow>();

/**
 * A page of the app never opens another page in the app: a link to the web goes to the browser of the user.
 * The one exception is the workbench page of the main window (`views`): it may open a window for one of its views.
 */
function guard(contents: WebContents, views = false): void {
  contents.setWindowOpenHandler(({ url }) => {
    if (views && isViewWindow(url) && isWorkbenchPage(contents.getURL())) {
      // as the main window, but with the title bar of the system, and with no bridge to the main program
      return { action: 'allow', overrideBrowserWindowOptions: {
        width: 960, height: 800, minWidth: 420, minHeight: 320, title: NAME, icon: iconFile, backgroundColor: chrome().page, autoHideMenuBar: true,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
      } };
    }
    // A wizard that this app built ("Preview" and "Open the file" in the Wizard view) is a page of the local server: it also goes to the browser.
    if (/^https:\/\//.test(url) || isBuiltWizard(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  if (views) contents.on('did-create-window', created => {
    created.setMenuBarVisibility(false);
    guard(created.webContents);
    viewWins.add(created);
    created.on('closed', () => { viewWins.delete(created); });
  });
  contents.on('will-navigate', (event, url) => {
    if (isOwnPage(url) || isWorkbenchPage(url)) return;
    event.preventDefault();
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
  });
}

/**
 * The workbench page keeps the height of the bar free, and the user moves the window with that part. The page
 * itself knows nothing of the app: the app adds this to the page. In full screen the height is 0. The colour is
 * that of the page and of its top bar, so the bar and the page are one, in each theme.
 */
const BAR_CSS = `
body { padding-top: env(titlebar-area-height, 0px) !important; }
body::before { content: ""; position: fixed; top: 0; left: 0; right: 0; height: env(titlebar-area-height, 0px); background: var(--bg-canvas); box-shadow: inset 0 -1px 0 var(--border-1); -webkit-app-region: drag; app-region: drag; }
`;

/** Put the view with the menus at the top left. It never covers the window buttons, and never more than the window. */
function placeBar(): { width: number; height: number } {
  if (!win || !bar) return { width: 0, height: 0 };
  const [width, height] = win.getContentSize();
  const bounds = { x: 0, y: 0, width: Math.max(0, Math.min(barSize.width, width - WINDOW_BUTTONS)), height: Math.max(0, Math.min(Math.max(BAR_HEIGHT, barSize.height), height)) };
  bar.setBounds(bounds);
  return { width: bounds.width, height: bounds.height };
}

function createWindow(): BrowserWindow {
  const place = settings.window;
  const created = new BrowserWindow({
    width: place?.width ?? 1440, height: place?.height ?? 920, ...(place?.x !== undefined && place.y !== undefined ? { x: place.x, y: place.y } : {}),
    minWidth: 560, minHeight: 420, title: NAME, icon: iconFile, backgroundColor: chrome().page, show: false,
    titleBarStyle: 'hidden', titleBarOverlay: { color: chrome().bar, symbolColor: chrome().symbols, height: BAR_HEIGHT },
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  created.setMenuBarVisibility(false);
  if (place?.maximized) created.maximize();
  guard(created.webContents, true);
  created.webContents.on('dom-ready', () => { if (isWorkbenchPage(created.webContents.getURL())) void created.webContents.insertCSS(BAR_CSS).catch(() => {}); });
  // The menus. The view has its own store, so the zoom of the pages does not change the size of the bar.
  const view = new WebContentsView({ webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, partition: 'bar' } });
  view.setBackgroundColor('#00000000');
  guard(view.webContents);
  created.contentView.addChildView(view);
  bar = view;
  barSize = { ...BAR_START };
  void view.webContents.loadFile(join(pagesDir, 'bar.html'));
  // A menu that is open was placed for the room of the window before: the bar page places it again.
  created.on('resize', () => { placeBar(); if (barSize.height > BAR_HEIGHT) view.webContents.send('desktop:changed'); });
  // Alt with the letter of a menu (Alt+F), or F10, opens that menu in the bar. AltGr (Ctrl+Alt) writes a character.
  created.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.control || input.meta || !view.getVisible()) return;
    const key = input.key.toLowerCase();
    const index = input.alt && !input.shift ? menuEntries().findIndex(menu => keyOf(menu.label) === key) : key === 'f10' && !input.alt && !input.shift ? 0 : -1;
    if (index < 0) return;
    event.preventDefault();
    view.webContents.focus();
    view.webContents.send('desktop:menu', index);
  });
  // full screen has no bar: F11 goes back
  created.on('enter-full-screen', () => view.setVisible(false));
  created.on('leave-full-screen', () => { view.setVisible(true); placeBar(); });
  created.once('ready-to-show', () => created.show());
  created.on('page-title-updated', (event, title) => { event.preventDefault(); created.setTitle(titleOf(title)); });
  // The page asks to stay when the model has changes that are not saved (its "beforeunload").
  created.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(created, {
      type: 'warning', title: NAME, message: 'The model has changes that are not saved.', detail: 'When you go on, the changes are lost.',
      buttons: ['Stay', 'Go on without saving'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (choice === 1) event.preventDefault(); else { stayed?.(); }
  });
  created.on('close', () => {
    const bounds = created.getNormalBounds();
    settings.window = { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y, ...(created.isMaximized() ? { maximized: true } : {}) };
    save();
  });
  created.on('closed', () => { win = null; bar = null; for (const view of [...viewWins]) if (!view.isDestroyed()) view.destroy(); });
  return created;
}

/** Load a page. Gives false when the user chose to stay on the page that was there. */
async function show(load: (window: BrowserWindow) => Promise<void>): Promise<boolean> {
  if (!win) { win = createWindow(); placeBar(); }
  const window = win;
  const stay = new Promise<boolean>(done => { stayed = () => done(false); });
  try { return await Promise.race([load(window).then(() => true, () => false), stay]); } finally { stayed = null; }
}

/** The user chose a theme (View > Theme). The pages follow, because "the system" is now what the user chose. */
function setTheme(choice: ThemeChoice): void {
  settings.theme = choice;
  save();
  nativeTheme.themeSource = choice;
  changed();
}
// the theme changed (the choice of the user, or the system): the part of Windows in the bar takes the new colours
nativeTheme.on('updated', () => {
  const colors = chrome();
  win?.setTitleBarOverlay({ color: colors.bar, symbolColor: colors.symbols });
  for (const window of [win, connectWin, ...viewWins]) window?.setBackgroundColor(colors.page);
});

const showStart = () => show(window => window.loadFile(join(pagesDir, 'start.html')));
const changed = () => { buildMenu(); writeConnection(); for (const contents of [...BrowserWindow.getAllWindows().map(window => window.webContents), ...(bar ? [bar.webContents] : [])]) if (isOwnPage(contents.getURL())) contents.send('desktop:changed'); };

// ---- folders ----

async function openFolder(folder: string): Promise<void> {
  if (opening) return;
  opening = true;
  try {
    let root: string;
    try { root = cleanRoot(folder); if (!statSync(root).isDirectory()) throw new Error('not a folder'); } catch {
      settings.recent = removeRecent(settings.recent, folder); save(); changed();
      dialog.showMessageBoxSync({ type: 'error', title: NAME, message: 'The folder cannot be opened.', detail: folder, buttons: ['OK'] });
      return;
    }
    if (open && open.root === root) { win?.focus(); return; }
    // A random first part of the path, as the canvas has: other pages of this computer cannot guess the address.
    // The address is new at each start, so the server keeps the view of the user (the tiles, the sizes) in a file.
    const workbench = await startWorkbench({ root, uiDir, compilerPlaces, assistantKind: 'mcp', hostTheme: true, viewFile: viewFile(), openFile: async file => { const problem = await shell.openPath(file); if (problem) throw new Error(problem); }, base: '/' + randomBytes(24).toString('hex') + '/' });
    const before = open;
    open = { root, workbench };
    if (!(await show(window => window.loadURL(workbench.url)))) {
      // the user stays with the model that has changes
      open = before;
      workbench.close();
      return;
    }
    before?.workbench.close();
    source.use(workbench);
    settings.recent = addRecent(settings.recent, root);
    save();
    win?.setTitle(titleOf());
    changed();
  } catch (error) {
    dialog.showMessageBoxSync({ type: 'error', title: NAME, message: 'The folder was not opened.', detail: error instanceof Error ? error.message : String(error), buttons: ['OK'] });
  } finally { opening = false; }
}

async function chooseFolder(): Promise<void> {
  const options = { title: 'Open folder', buttonLabel: 'Open', properties: ['openDirectory' as const], defaultPath: open?.root ?? settings.recent[0] };
  const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  if (!picked.canceled && picked.filePaths[0]) await openFolder(picked.filePaths[0]);
}

async function closeFolder(): Promise<void> {
  if (!open || opening) return;
  const before = open;
  open = null;
  if (!(await showStart())) { open = before; return; }
  before.workbench.close();
  source.use(null);
  win?.setTitle(NAME);
  changed();
}

// ---- the dialog "Connect an assistant" ----

function showConnect(): void {
  if (connectWin) { connectWin.focus(); return; }
  connectWin = new BrowserWindow({
    width: 1120, height: 820, minWidth: 560, minHeight: 480, title: 'Connect an assistant', icon: iconFile, backgroundColor: chrome().page, show: false,
    ...(win ? { parent: win } : {}), minimizable: false, maximizable: false,
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  const created = connectWin;
  created.setMenu(null);
  guard(created.webContents);
  created.once('ready-to-show', () => created.show());
  created.on('closed', () => { connectWin = null; });
  void created.loadFile(join(pagesDir, 'connect.html'));
}

// ---- the automatic update ----

/** The installed app for Windows and the AppImage for Linux update themselves. A test (--data) never looks. */
const updatable = canUpdate(process.platform, process.env, app.isPackaged) && !dataDir;
let updateStep: 'idle' | 'busy' | 'ready' = 'idle';
let updateVersion = '';
let updateFound = false;
const say = (type: 'info' | 'error', message: string, detail: string) => { const options = { type, title: NAME, message, detail, buttons: ['OK'], noLink: true }; void (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options)); };

/** A text of the release, with a limit on the size. */
async function releaseText(url: string): Promise<string> {
  const answer = await net.fetch(url, { redirect: 'follow' });
  if (!answer.ok) throw new Error(`${url} gave ${answer.status}.`);
  const text = await answer.text();
  if (text.length > 100_000) throw new Error(`${url} is too large.`);
  return text;
}

/** The new version is on this computer. The user chooses when the app takes it: it never installs in silence. */
async function askRestart(): Promise<void> {
  const options = {
    type: 'info' as const, title: NAME, message: `Version ${updateVersion} is ready`,
    detail: 'Restart the app to use the new version. With "Later", the app installs it when you close it.',
    buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1, noLink: true,
  };
  const choice = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
  if (choice.response === 0) autoUpdater.quitAndInstall(true, true);
}

/**
 * Look for a new version, get it, and ask. `byUser`: the user chose "Check for updates", so each result gets an
 * answer. At the start, a check that does not work (no network, a proxy that stops it) says nothing.
 */
async function checkForUpdate(byUser: boolean): Promise<void> {
  if (!updatable) {
    if (byUser) say('info', 'This copy of the app does not update itself.', app.isPackaged ? `Version ${HOST_VERSION}. Get a new version from the Releases page of the repository.` : 'The app runs from the source.');
    return;
  }
  if (updateStep === 'ready') { await askRestart(); return; }
  if (updateStep === 'busy') return;
  updateStep = 'busy';
  settings.lastUpdateCheck = Date.now();
  save();
  try {
    updateFound = false;
    const result = await autoUpdater.checkForUpdates();
    if (!result || !updateFound) {
      updateStep = 'idle';
      if (byUser) say('info', 'You have the newest version.', `Version ${HOST_VERSION}`);
      return;
    }
    const info = result.updateInfo;
    // The release signs its update list. With a key built in, the hash that is checked must come from that list.
    const name = listName(process.platform);
    if (updateKeys.length && name) {
      const [list, signature] = await Promise.all([releaseText(listUrl(info.version, name)), releaseText(listUrl(info.version, name + '.sig'))]);
      if (!signatureFits(list, signature, updateKeys) || !listHas(list, info.files.map(file => file.sha512)))
        throw new Error(`The update list of version ${info.version} has no valid signature, so the app does not install it.`);
    }
    await autoUpdater.downloadUpdate();
    updateVersion = info.version;
    updateStep = 'ready';
    await askRestart();
  } catch (error) {
    updateStep = 'idle';
    console.error('The update did not work:', error);
    if (byUser) say('error', 'The check for a new version did not work.', error instanceof Error ? error.message.split('\n')[0].slice(0, 300) : String(error));
  }
}

function startUpdates(): void {
  if (!updatable) return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.on('update-available', () => { updateFound = true; });
  autoUpdater.on('update-not-available', () => { updateFound = false; });
  // without a listener, a fault of the update would be a fault of the app
  autoUpdater.on('error', error => console.error('Update:', error.message));
  // after the window shows, so that the start is not slower
  if (updateDue(settings, Date.now())) setTimeout(() => { void checkForUpdate(false); }, 10_000);
}

// ---- what the two pages of the app can ask ----

const calls: Record<string, (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown> = {
  'start:info': () => ({ version: HOST_VERSION, recent: settings.recent.map(path => ({ path, name: basename(path) || path })) }),
  'start:open': () => chooseFolder(),
  // only a folder of the list: a page cannot open any path
  'start:recent': (_event, path) => { const folder = settings.recent.find(other => other === path); return folder ? openFolder(folder) : undefined; },
  'start:forget': (_event, path) => { settings.recent = settings.recent.filter(other => other !== path); save(); changed(); },
  'connect:show': () => showConnect(),
  'connect:info': () => ({
    version: HOST_VERSION, url: mcp?.url ?? null, problem: mcpProblem, token: settings.token, tokenRequired: settings.tokenRequired, folder: open?.root ?? null,
    skills: skills?.skills.map(skill => skill.name) ?? [], configs: mcp ? clientConfigs({ url: mcp.url, token: settings.token, tokenRequired: settings.tokenRequired }, bridgeCommand) : [],
  }),
  'connect:copy': (_event, text) => { if (typeof text === 'string' && text.length <= 20000) clipboard.writeText(text); },
  'connect:new-token': async () => {
    const choice = dialog.showMessageBoxSync(connectWin ?? win!, {
      type: 'question', title: NAME, message: 'Make a new token?', detail: 'An assistant that has the old token cannot connect any more. You must give it the new settings.',
      buttons: ['Cancel', 'Make a new token'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (choice !== 1) return;
    settings.token = newToken();
    save();
    await mcp?.close();
    mcp = null;
    await startMcp();
    changed();
  },
  // The server asks the setting for each request: no new start, and a program that is connected stays connected.
  'connect:require-token': (_event, wanted) => {
    if (typeof wanted !== 'boolean' || wanted === settings.tokenRequired) return;
    if (!wanted) {
      const choice = dialog.showMessageBoxSync(connectWin ?? win!, {
        type: 'question', title: NAME, message: 'Connect without a token?',
        detail: 'Each program that runs on this computer can then reach the address, read the open models and make proposals. You still accept or reject each proposal. A web page and another computer cannot connect.',
        buttons: ['Cancel', 'Connect without a token'], defaultId: 0, cancelId: 0, noLink: true,
      });
      if (choice !== 1) { changed(); return; }
    }
    settings.tokenRequired = wanted;
    save();
    changed();
  },
  'connect:close': () => { connectWin?.close(); },
  // the bar at the top of the window: its menus, a click on an entry, and the room that the bar needs
  'bar:info': () => barInfo(),
  'bar:run': (_event, id) => {
    const entry = typeof id === 'string' ? barEntries.get(id) : undefined;
    win?.webContents.focus();
    if (entry && entry.enabled !== false) entry.run?.();
  },
  'bar:size': (_event, size) => {
    const { width, height } = (size ?? {}) as { width?: unknown; height?: unknown };
    if (typeof width !== 'number' || typeof height !== 'number' || !Number.isFinite(width) || !Number.isFinite(height)) return placeBar();
    barSize = { width: Math.min(Math.max(Math.ceil(width), 40), 4000), height: Math.min(Math.max(Math.ceil(height), BAR_HEIGHT), 4000) };
    return placeBar();
  },
  'bar:leave': () => { win?.webContents.focus(); },
};

ipcMain.handle('desktop', (event, name: unknown, ...args: unknown[]) => {
  // only a page that is a file of the app; the workbench page and every other page get nothing
  if (!isOwnPage(event.senderFrame?.url ?? '')) throw new Error('Not allowed.');
  const call = typeof name === 'string' && Object.hasOwn(calls, name) ? calls[name] : null;
  if (!call) throw new Error('Unknown call.');
  return call(event, ...args);
});

// ---- the menu ----

/**
 * One entry of the menus. The menu of Electron and the bar of the window are made from the same entries.
 * `role`: Electron does it for the page that has the keys (cut, copy, zoom). `run`: what a click in the bar does.
 */
interface Entry {
  label: string;
  /** The keys, as Electron names them. With a role, Electron knows the keys: then `keys` is what the bar shows. */
  accelerator?: string;
  keys?: string;
  enabled?: boolean;
  role?: MenuItemConstructorOptions['role'];
  /** An entry of a choice (the theme): true for the entry that is chosen now. */
  checked?: boolean;
  /** With `checked`: the entry is a setting that is on or off by itself, not one choice of a group. */
  box?: boolean;
  run?: () => void;
  submenu?: (Entry | 'separator')[];
}

/**
 * Zoom the page of the window that has the keys: never the bar, which keeps its size. The keys and a click in
 * the bar do the same, so the entries have no role of Electron (a role would zoom the bar when it has the keys).
 */
const zoom = (step: number | null) => () => { const contents = (BrowserWindow.getFocusedWindow() ?? win)?.webContents; if (contents) contents.setZoomLevel(step === null ? 0 : Math.min(Math.max(contents.getZoomLevel() + step, -3), 5)); };

function menuEntries(): Entry[] {
  const recent: (Entry | 'separator')[] = settings.recent.length
    ? [...settings.recent.map(path => ({ label: path.replace(/&/g, '&&'), run: () => { void openFolder(path); } })), 'separator', { label: 'Clear the list', run: () => { settings.recent = []; save(); changed(); } }]
    : [{ label: 'No folders yet', enabled: false }];
  return [
    { label: '&File', submenu: [
      { label: '&Open folder...', accelerator: 'CmdOrCtrl+Shift+O', run: () => { void chooseFolder(); } },
      { label: 'Open &recent', submenu: recent },
      'separator',
      { label: '&Close folder', enabled: !!open, run: () => { void closeFolder(); } },
      'separator',
      { label: 'E&xit', role: 'quit', keys: 'Alt+F4', run: () => app.quit() },
    ] },
    { label: '&Edit', submenu: [
      { label: 'Cu&t', role: 'cut', keys: 'Ctrl+X', run: () => win?.webContents.cut() },
      { label: '&Copy', role: 'copy', keys: 'Ctrl+C', run: () => win?.webContents.copy() },
      { label: '&Paste', role: 'paste', keys: 'Ctrl+V', run: () => win?.webContents.paste() },
      { label: 'Select &all', role: 'selectAll', keys: 'Ctrl+A', run: () => win?.webContents.selectAll() },
    ] },
    { label: '&View', submenu: [
      { label: 'Zoom &in', accelerator: 'CmdOrCtrl+Plus', keys: 'Ctrl++', run: zoom(0.5) },
      { label: 'Zoom &out', accelerator: 'CmdOrCtrl+-', keys: 'Ctrl+-', run: zoom(-0.5) },
      { label: '&Actual size', accelerator: 'CmdOrCtrl+0', keys: 'Ctrl+0', run: zoom(null) },
      'separator',
      { label: '&Theme', submenu: ([['system', 'As the &system'], ['light', '&Light'], ['dark', '&Dark']] as const).map(([choice, label]) => ({ label, checked: settings.theme === choice, run: () => setTheme(choice) })) },
      'separator',
      { label: '&Full screen', role: 'togglefullscreen', keys: 'F11', run: () => win?.setFullScreen(!win.isFullScreen()) },
      ...(app.isPackaged ? [] : ['separator' as const, { label: '&Developer tools', role: 'toggleDevTools' as const, keys: 'Ctrl+Shift+I', run: () => win?.webContents.toggleDevTools() }]),
    ] },
    { label: '&Assistant', submenu: [{ label: '&Connect an assistant...', run: () => showConnect() }] },
    { label: '&Help', submenu: [
      { label: 'DMN Workbench on the &web', run: () => { void shell.openExternal(WEB_PAGE); } },
      'separator',
      { label: 'Check for &updates...', run: () => { void checkForUpdate(true); } },
      { label: 'Check for updates at the &start', checked: settings.updateCheck, box: true, run: () => { settings.updateCheck = !settings.updateCheck; save(); changed(); } },
      'separator',
      { label: `&About ${NAME}`, run: () => { dialog.showMessageBoxSync({ type: 'info', title: `About ${NAME}`, message: NAME, detail: `Version ${HOST_VERSION}\n\nDevelop, test and manage DMN decision models.\nMIT license. Copyright 2026 Thomas Klok Rohde.`, buttons: ['OK'] }); } },
    ] },
  ];
}

const nativeEntry = (entry: Entry | 'separator'): MenuItemConstructorOptions => entry === 'separator' ? { type: 'separator' }
  : entry.submenu ? { label: entry.label, submenu: entry.submenu.map(nativeEntry) }
  : entry.role ? { label: entry.label, role: entry.role }
  : { label: entry.label, ...(entry.checked !== undefined ? { type: entry.box ? ('checkbox' as const) : ('radio' as const), checked: entry.checked } : {}), ...(entry.accelerator ? { accelerator: entry.accelerator } : {}), ...(entry.enabled === false ? { enabled: false } : {}), click: () => entry.run?.() };

function buildMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuEntries().map(nativeEntry)));
}

/** The entries that the bar shows, by the id that the bar page gives back on a click. */
const barEntries = new Map<string, Entry>();
/** A label without the mark of its key: "&File" is "File" with the key "f", and "&&" is "&". */
const plainLabel = (label: string) => label.replace(/&(.)/g, '$1');
const keyOf = (label: string) => /(?:^|[^&])&([^&])/.exec(label)?.[1]?.toLowerCase() ?? '';

interface BarItem { kind: 'item' | 'separator' | 'heading'; id?: string; label?: string; keys?: string; enabled?: boolean; checked?: boolean; box?: boolean }

/** The menus for the bar page. A menu in a menu ("Open recent") is a part with a heading: the bar has one level. */
function barInfo(): { folder: string | null; menus: { label: string; key: string; items: BarItem[] }[] } {
  barEntries.clear();
  const menus = menuEntries().map((menu, m) => {
    const items: BarItem[] = [];
    const add = (entries: (Entry | 'separator')[], path: string) => entries.forEach((entry, i) => {
      if (entry === 'separator') { items.push({ kind: 'separator' }); return; }
      const id = `${path}.${i}`;
      if (entry.submenu) { items.push({ kind: 'heading', label: plainLabel(entry.label) }); add(entry.submenu, id); return; }
      barEntries.set(id, entry);
      items.push({ kind: 'item', id, label: plainLabel(entry.label), keys: entry.keys ?? entry.accelerator?.replace('CmdOrCtrl', 'Ctrl'), enabled: entry.enabled !== false, ...(entry.checked !== undefined ? { checked: entry.checked } : {}), ...(entry.box ? { box: true } : {}) });
    });
    add(menu.submenu ?? [], String(m));
    return { label: plainLabel(menu.label), key: keyOf(menu.label), items };
  });
  return { folder: open ? basename(open.root) : null, menus };
}

// ---- start and stop ----

const folderArg = () => argValue(process.argv, '--folder');

if (!app.requestSingleInstanceLock({ folder: folderArg() ?? null })) {
  app.quit();
} else {
  app.on('second-instance', (_event, _argv, _cwd, more) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    const folder = (more as { folder?: unknown } | null)?.folder;
    if (typeof folder === 'string' && folder) void openFolder(resolve(folder));
  });
  app.on('window-all-closed', () => app.quit());
  // 'will-quit' and not 'before-quit': the user can still choose to stay with changes that are not saved, and
  // then the servers must go on.
  app.on('will-quit', () => {
    try { rmSync(connectionFile(), { force: true }); } catch { /* the file can stay */ }
    open?.workbench.close();
    void mcp?.close();
  });
  // A page of the app asks for nothing but the clipboard (copy a cell, copy a settings text).
  void app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((contents, permission, allow) => {
      const url = contents.getURL();
      allow(permission === 'clipboard-sanitized-write' && (isOwnPage(url) || isWorkbenchPage(url)));
    });
    settings = readSettings(settingsFile());
    save();
    nativeTheme.themeSource = settings.theme;
    try { skills = await loadSkills(skillPlaces); } catch (error) { console.error('The skills were not read:', error); }
    await startMcp();
    buildMenu();
    const folder = folderArg();
    if (folder) await openFolder(resolve(folder));
    if (!open) await showStart();
    startUpdates();
  });
}
