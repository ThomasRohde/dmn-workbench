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
 * Arguments: --folder <path> opens that folder. --data <path> keeps the settings in that folder (for tests).
 */
import { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, session, shell, type IpcMainInvokeEvent, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { randomBytes } from 'node:crypto';
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOST_VERSION, cleanRoot, startWorkbench, type Workbench } from '@dmn-workbench/host-core';
import { loadSkills, startMcpServer, type LoadedSkills, type McpEndpoint } from '@dmn-workbench/host-mcp';
import { clientConfigs, type ConnectionFile } from './connect';
import { addRecent, newToken, readSettings, removeRecent, writeSettings, type Settings } from './settings';
import { switchingSource } from './source';

const NAME = 'DMN Workbench';
const WEB_PAGE = 'https://github.com/ThomasRohde/dmn-workbench';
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
const bridgeCommand = { command: process.execPath, args: [join(__dirname, 'bridge.cjs'), ...(dataDir ? ['--connection', join(resolve(dataDir), 'connection.json')] : [])] };

const settingsFile = () => join(app.getPath('userData'), 'settings.json');
const connectionFile = () => join(app.getPath('userData'), 'connection.json');
let settings: Settings;
const save = () => { try { writeSettings(settingsFile(), settings); } catch (error) { console.error('The settings were not saved:', error); } };

let win: BrowserWindow | null = null;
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
const isBuiltWizard = (url: string) => !!open && url.startsWith(open.workbench.url + 'api/wizard/html?');
const titleOf = (pageTitle?: string) => (open ? `${pageTitle && pageTitle !== NAME ? pageTitle + ' - ' : ''}${basename(open.root)} - ${NAME}` : NAME);

/** A page of the app never opens another page in the app: a link to the web goes to the browser of the user. */
function guard(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    // A wizard that this app built ("Open" in the Wizard view) is a page of the local server: it also goes to the browser.
    if (/^https:\/\//.test(url) || isBuiltWizard(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (isOwnPage(url) || isWorkbenchPage(url)) return;
    event.preventDefault();
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
  });
}

function createWindow(): BrowserWindow {
  const place = settings.window;
  const created = new BrowserWindow({
    width: place?.width ?? 1440, height: place?.height ?? 920, ...(place?.x !== undefined && place.y !== undefined ? { x: place.x, y: place.y } : {}),
    minWidth: 560, minHeight: 420, title: NAME, icon: iconFile, backgroundColor: '#ffffff', show: false,
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (place?.maximized) created.maximize();
  guard(created.webContents);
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
  created.on('closed', () => { win = null; });
  return created;
}

/** Load a page. Gives false when the user chose to stay on the page that was there. */
async function show(load: (window: BrowserWindow) => Promise<void>): Promise<boolean> {
  if (!win) win = createWindow();
  const window = win;
  const stay = new Promise<boolean>(done => { stayed = () => done(false); });
  try { return await Promise.race([load(window).then(() => true, () => false), stay]); } finally { stayed = null; }
}

const showStart = () => show(window => window.loadFile(join(pagesDir, 'start.html')));
const changed = () => { buildMenu(); writeConnection(); for (const window of BrowserWindow.getAllWindows()) if (isOwnPage(window.webContents.getURL())) window.webContents.send('desktop:changed'); };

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
    const workbench = await startWorkbench({ root, uiDir, compilerPlaces, assistantKind: 'mcp', openFile: async file => { const problem = await shell.openPath(file); if (problem) throw new Error(problem); }, base: '/' + randomBytes(24).toString('hex') + '/' });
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
    width: 700, height: 820, minWidth: 520, minHeight: 480, title: 'Connect an assistant', icon: iconFile, backgroundColor: '#ffffff', show: false,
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
};

ipcMain.handle('desktop', (event, name: unknown, ...args: unknown[]) => {
  // only a page that is a file of the app; the workbench page and every other page get nothing
  if (!isOwnPage(event.senderFrame?.url ?? '')) throw new Error('Not allowed.');
  const call = typeof name === 'string' && Object.hasOwn(calls, name) ? calls[name] : null;
  if (!call) throw new Error('Unknown call.');
  return call(event, ...args);
});

// ---- the menu ----

function buildMenu(): void {
  const recent: MenuItemConstructorOptions[] = settings.recent.length
    ? [...settings.recent.map(path => ({ label: path.replace(/&/g, '&&'), click: () => { void openFolder(path); } })), { type: 'separator' }, { label: 'Clear the list', click: () => { settings.recent = []; save(); changed(); } }]
    : [{ label: 'No folders yet', enabled: false }];
  const template: MenuItemConstructorOptions[] = [
    { label: '&File', submenu: [
      { label: '&Open folder...', accelerator: 'CmdOrCtrl+Shift+O', click: () => { void chooseFolder(); } },
      { label: 'Open &recent', submenu: recent },
      { type: 'separator' },
      { label: '&Close folder', enabled: !!open, click: () => { void closeFolder(); } },
      { type: 'separator' },
      { label: 'E&xit', role: 'quit' },
    ] },
    { label: '&Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: '&View', submenu: [
      { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom', label: 'Actual size' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Full screen' },
      ...(app.isPackaged ? [] : [{ type: 'separator' as const }, { role: 'toggleDevTools' as const, label: 'Developer tools' }]),
    ] },
    { label: '&Assistant', submenu: [{ label: '&Connect an assistant...', click: () => showConnect() }] },
    { label: '&Help', submenu: [
      { label: 'DMN Workbench on the &web', click: () => { void shell.openExternal(WEB_PAGE); } },
      { type: 'separator' },
      { label: `&About ${NAME}`, click: () => { dialog.showMessageBoxSync({ type: 'info', title: `About ${NAME}`, message: NAME, detail: `Version ${HOST_VERSION}\n\nDevelop, test and manage DMN decision models.\nMIT license. Copyright 2026 Thomas Klok Rohde.`, buttons: ['OK'] }); } },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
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
    try { skills = await loadSkills(skillPlaces); } catch (error) { console.error('The skills were not read:', error); }
    await startMcp();
    buildMenu();
    const folder = folderArg();
    if (folder) await openFolder(resolve(folder));
    if (!open) await showStart();
  });
}
