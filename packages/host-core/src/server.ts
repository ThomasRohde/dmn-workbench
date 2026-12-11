import { snapshotAnswer } from './snapshot';
/**
 * One open workbench: a small HTTP server on 127.0.0.1 that
 *   - serves the built workbench UI,
 *   - reads and writes .dmn, .tests.yaml, .wizard.yaml and .service.yaml files inside the workspace (never outside it),
 *   - builds a wizard into one HTML file next to the model,
 *   - pushes events to the page (server-sent events) and gets the page state back,
 *   - runs the actions of the assistant (the page answers the ones that need the model or the engine),
 *   - sends the "Ask" requests of the page to the assistant of the host.
 * It knows nothing about the program that hosts it. The host gives the places of the files and its assistant.
 */
import { isExportFile, writeExport } from './export-files';
import { previewCopy, previewInfo } from './wizard-preview';
import { spawn } from 'node:child_process';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, stat, unlink } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';
import { ACTIONS, type Action } from './actions';
import { ASSET_TYPES, fail, insideRoot, isModelFile, isSidecarFile, isWizardHtml, listModels, modelIndex, writeNew, writeReplacing, type HttpError } from './files';
import { HOST_VERSION } from './version';
import { MAX_VIEW_BYTES, mergeView, readView, viewScript, writeView } from './view-store';
import { watchFiles } from './watch';
import { buildOptionsOf, createWizardBuilder } from './wizard-build';

const RPC_TIMEOUT_MS = 20000;
const MAX_PROMPT = 60000;
const PAGE_WAIT_MS = 10000;

/** What a host tells the page about its assistant (see `WorkbenchOptions.assistantKind`). */
export type AssistantKind = 'copilot' | 'mcp' | 'none';
export const ASSISTANT_KINDS: AssistantKind[] = ['copilot', 'mcp', 'none'];

/** The assistant of a host, for example the Copilot session of the canvas. */
export interface AssistantPort {
  /** The name for people, for example "GitHub Copilot". */
  name: string;
  /** False while the host has no session with the assistant yet. */
  connected(): boolean;
  /**
   * Give the assistant a request from the page. Gives the text of its answer, or an empty text when the answer
   * is in the chat of the host only. An error with "timeout" in its message means: the assistant still works.
   */
  ask(prompt: string, about: { title: string }): Promise<string>;
}

export interface WorkbenchOptions {
  /** The workspace folder, as a full path (see `cleanRoot`). */
  root: string;
  /** The folder with the built workbench UI (index.html, app.js, ...). */
  uiDir: string;
  /** Where the built wizard compiler (compile.mjs) can be. */
  compilerPlaces: string[];
  /** Opens a file for the user (a built wizard). The default is the program that the system uses for the file. */
  openFile?: (fullPath: string) => void | Promise<void>;
  /** Opens an address of this server in the browser of the user (the preview of a built wizard). The default is the browser of the system. */
  openUrl?: (url: string) => void | Promise<void>;
  /** 0 takes a free port. */
  port?: number;
  /** The first part of every path, with `/` at both ends. A random one keeps other pages of the machine out. */
  base?: string;
  /** Without an assistant, the requests of the page are kept (see the `dev/asks` route). */
  assistant?: AssistantPort | null;
  /**
   * What the page is told about the assistant of the host. `copilot` (the default): the page can send requests
   * and shows the Copilot functions. `mcp`: an assistant uses the actions through an MCP server, the page sends
   * no requests and uses neutral words. `none`: no assistant.
   */
  assistantKind?: AssistantKind;
  /** True: the host has its own setting for the theme. The page then shows no selector and follows the system. */
  hostTheme?: boolean;
  /**
   * A file of the user where the server keeps what the page stores for the user (the layout of the tiles, the sizes
   * of the panes, the last model). For a host that gives the page a new address at each start. See view-store.ts.
   */
  viewFile?: string;
  /** `poll`, `watch` or `auto`. */
  watchMode?: string;
  /** Opens the `dev/` routes. Only for development and tests. */
  dev?: boolean;
  /** How long an action waits for the page of a canvas that was just opened. Default: 10 seconds. */
  pageWaitMs?: number;
}

export interface Workbench {
  url: string;
  /** Every action of the assistant, by its name. */
  actions: Record<string, (input?: any) => Promise<unknown>>;
  /** The same actions as a list with their descriptions, for the assistant of the host. */
  actionList: Action[];
  /** Call `listener` each time the page reports a new state (the model, the tests, the sidecar or the selection changed). Gives a function that stops it. */
  onPageState(listener: () => void): () => void;
  close(): void;
}

async function readBody(req: IncomingMessage, limit = 8 * 1024 * 1024): Promise<any> {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw fail(413, 'The request is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, 'The request body is not JSON.'); }
}

/** What the frame of the preview may do: run its script, show its form, and save the record as a file. It has no origin. */
export const PREVIEW_SANDBOX = 'allow-scripts allow-forms allow-downloads';

/** Opens a file or an address with the program that the system uses for it (for an HTML file: the browser of the user). */
export function openWithSystem(fullPath: string): Promise<void> {
  // no shell: the path goes to the program as one argument, whatever characters it has
  const [command, args]: [string, string[]] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', fullPath]]
    : process.platform === 'darwin' ? ['open', [fullPath]] : ['xdg-open', [fullPath]];
  return new Promise((done, reject) => {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); done(); });
  });
}

/** One open workbench: an HTTP server, the connected pages and the last state that the page sent. */
export async function startWorkbench({ root, uiDir, compilerPlaces, port = 0, base = '/', assistant = null, assistantKind = 'copilot', hostTheme = false, viewFile, watchMode = 'auto', dev = false, pageWaitMs = PAGE_WAIT_MS, openUrl = openWithSystem, openFile = openWithSystem }: WorkbenchOptions): Promise<Workbench> {
  const clients = new Set<ServerResponse>();
  const pending = new Map<string, { done: (result: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const ownWrites = new Map<string, number>();
  const devAsks: { id: string; title: string; prompt: string; at: number }[] = [];
  /** The dev server opens no program: it keeps the files that the page asked to open (see the `dev/opened` route). */
  const devOpened: string[] = [];
  /** The wizard files that this process built, with the hash of their content. Only these can be opened through the server. */
  const built = new Map<string, string>();
  /** The export files that this process wrote: path from the root, and the hash of the content. */
  const exported = new Map<string, string>();
  const wizard = createWizardBuilder(compilerPlaces);
  let pageState: any = null;
  let nextId = 1;

  const send = (event: string, data: unknown) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

  /**
   * The page of a canvas that was just opened needs a moment to load, and the host loads it only when its tab shows.
   * An action that comes before that waits here, at most `pageWaitMs`. Gives false when the page did not come.
   */
  const waiters = new Set<{ check: () => void; stop: () => void }>();
  function waitForPage(ready: () => boolean): Promise<boolean> {
    if (ready()) return Promise.resolve(true);
    return new Promise(done => {
      const end = (ok: boolean) => { clearTimeout(timer); waiters.delete(waiter); done(ok); };
      const waiter = { check: () => { if (ready()) end(true); }, stop: () => end(false) };
      const timer = setTimeout(waiter.stop, pageWaitMs);
      waiters.add(waiter);
    });
  }
  const stateListeners = new Set<() => void>();
  const pageChanged = () => { for (const waiter of [...waiters]) waiter.check(); };
  const waited = pageWaitMs >= 1000 ? Math.round(pageWaitMs / 100) / 10 + ' seconds' : pageWaitMs + ' ms';
  // The words fit the host: the Copilot app loads the page of a canvas only when its tab shows; another host has a window.
  const NOT_LOADED = assistantKind === 'copilot'
    ? `The page of the DMN Workbench canvas has not loaded (waited ${waited}). The page loads when its tab shows: ask the user to bring the DMN Workbench canvas to the front, and to close an older DMN Workbench tab if there is one. Then call the action again.`
    : `The page of DMN Workbench has not loaded (waited ${waited}). Ask the user to bring the window of DMN Workbench to the front. Then call the action again.`;

  /** A wizard file that this process built, and that did not change since. Only such a file is served or opened. */
  async function builtWizard(rel: string) {
    const full = await insideRoot(root, rel, { mustExist: true, allow: isWizardHtml, kinds: '.wizard.html' });
    const data = await readFile(full);
    const key = relative(root, full).split(sep).join('/');
    if (built.get(key) !== createHash('sha256').update(data).digest('hex')) throw fail(409, 'This file was not built by the workbench in this session, or it changed since. Build the HTML file again.');
    // A file with external scripts is shown as its copy with inline scripts: the script files are not at their real address here.
    const inline = wizard.inlineCopy(full, data);
    return { full, key, data, show: inline === undefined ? data : Buffer.from(inline, 'utf8') };
  }

  /** The address of the preview page for a built wizard. */
  const previewUrl = (key: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}${base}preview.html?path=${encodeURIComponent(key)}`;

  /** Opens the preview page of a built wizard in the browser of the user. The dev server opens no program: it keeps what was asked. */
  async function openPreview(key: string): Promise<string> {
    const address = previewUrl(key);
    if (dev) { devOpened.push('preview:' + key); if (devOpened.length > 50) devOpened.shift(); }
    else await openUrl(address);
    return address;
  }

  /** Ask the page to do something and wait for its answer. */
  async function askPage(action: string, input: unknown): Promise<unknown> {
    if (!(await waitForPage(() => clients.size > 0))) throw new Error(NOT_LOADED);
    const id = String(nextId++);
    return new Promise((done, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('The workbench did not answer in time.')); }, RPC_TIMEOUT_MS);
      pending.set(id, { done, reject, timer });
      // only the newest page gets the request, so that two open pages do not both answer
      const target = [...clients].pop()!;
      target.write(`event: request\ndata: ${JSON.stringify({ id, action, input: input ?? {} })}\n\n`);
    });
  }

  // tell the page when a model or test file changes on disk (for example when the agent edits the file)
  const watcher = watchFiles(root, watchMode, async rel => {
    const mtime = await stat(join(root, rel)).then(s => s.mtimeMs, () => 0);
    const own = ownWrites.get(rel);
    if (own && Math.abs(own - mtime) < 5) return;
    send('file-changed', { path: rel, mtime });
  });

  const needState = async () => {
    if (!(await waitForPage(() => !!pageState))) throw new Error(clients.size ? `${assistantKind === 'copilot' ? 'The DMN Workbench canvas' : 'DMN Workbench'} has not loaded a model yet. Try again in a moment.` : NOT_LOADED);
    return pageState;
  };
  const actions: Workbench['actions'] = {
    async get_model_summary() { return snapshotAnswer('get_model_summary', await needState()); },
    async get_selection() { return snapshotAnswer('get_selection', await needState()); },
    async get_proposal_status() { return snapshotAnswer('get_proposal_status', await needState()); },
    async list_models() { return { workspace: root, models: await listModels(root) }; },
    async build_wizard(input) {
      const options = buildOptionsOf(input);
      const s = await needState();
      if (!s.file) throw new Error('No model is open in the workbench.');
      if (s.unsavedChanges) throw new Error('The workbench has unsaved changes, and the wizard is built from the saved files. Ask the user to save first (Ctrl S).');
      const result = await wizard.build(root, s.file, built, options);
      send('wizard-built', result);
      return result.ok && typeof result.path === 'string' ? { ...result, previewUrl: previewUrl(result.path) } : result;
    },
    async preview_wizard() {
      const s = await needState();
      if (!s.file) throw new Error('No model is open in the workbench.');
      const path = s.file.replace(/\.dmn$/i, '') + '.wizard.html';
      let file: Awaited<ReturnType<typeof builtWizard>>;
      try { file = await builtWizard(path); } catch { throw new Error(`The wizard of "${s.file}" was not built in this session, or the built file changed since. Call build_wizard first.`); }
      const info = previewInfo(file.data.toString('utf8'));
      if (!info) throw new Error(`"${file.key}" is not a built wizard. Call build_wizard first.`);
      const url = await openPreview(file.key);
      return { ok: true, path: file.key, url, opened: true, submit: info.submit, note: info.submit ? 'The preview page is open in the browser of the user. It shows the message that the wizard sends on Submit, and the user chooses what the host answers.' : 'The preview page is open in the browser of the user. This wizard has no Submit button, so it sends nothing to a host page. To add one, put "submit" in export.explicitActions of the sidecar, with export.submit.targetOrigin.' };
    },
    async create_model(input) {
      const asked = typeof input?.path === 'string' ? input.path.trim().replace(/\\/g, '/') : '';
      if (!asked) throw new Error('Give the path of the new model in "path", from the workspace root, for example "models/my-decision.dmn".');
      if (input?.name !== undefined && (typeof input.name !== 'string' || input.name.length > 200)) throw new Error('"name" must be a text of at most 200 characters.');
      const full = await insideRoot(root, /\.dmn$/i.test(asked) ? asked : asked + '.dmn', { allow: isModelFile, kinds: '.dmn' });
      const path = relative(root, full).split(sep).join('/');
      // The page writes the file, and the write itself refuses a path that is taken. This check gives the clear answer first.
      if (await stat(full).then(() => true, () => false)) throw new Error(`The file "${path}" exists already. Nothing was changed. Open it with open_file, or give another path.`);
      return askPage('create_model', { path, name: typeof input?.name === 'string' ? input.name.trim() : '', open: input?.open !== false });
    },
    async open_file(input) {
      const full = await insideRoot(root, String(input?.path ?? ''), { mustExist: true, allow: isModelFile, kinds: '.dmn' });
      return askPage('open_file', { path: relative(root, full).split(sep).join('/') });
    },
  };
  // everything else is answered by the page, where the model and the engine are
  for (const a of ACTIONS) if (!actions[a.name]) actions[a.name] = input => askPage(a.name, input);

  // One action at a time, in the order they came. An assistant can send two actions at once, for example
  // open_file and analyze_table. Without the queue the second one ran on the model that was open before.
  let last: Promise<unknown> = Promise.resolve();
  for (const name of Object.keys(actions)) {
    const run = actions[name];
    actions[name] = input => {
      const mine = last.then(() => run(input));
      last = mine.catch(() => {});
      return mine;
    };
  }

  /** Send an "Ask Copilot" request of the page to the agent. The answer comes back to the page as an event. */
  function startAsk(prompt: string, title: string) {
    const id = 'ask' + (nextId++);
    if (!assistant) {
      devAsks.push({ id, title, prompt, at: Date.now() });
      if (devAsks.length > 50) devAsks.shift();
      return { id, connected: false };
    }
    Promise.resolve()
      .then(() => assistant.ask(prompt, { title }))
      .then(answer => send('ask-update', { id, status: answer ? 'answered' : 'chat', text: answer || '' }))
      .catch(error => {
        const message = String(error?.message ?? error);
        // a timeout does not stop the agent: it is still working and will answer in the chat
        if (/time(d)? ?out/i.test(message)) send('ask-update', { id, status: 'chat', text: '' });
        else send('ask-update', { id, status: 'error', text: message });
      });
    return { id, connected: true };
  }

  const server = createServer(async (req, res) => {
    const json = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      // only this machine, and only pages that this server served
      const host = String(req.headers.host ?? '').replace(/:\d+$/, '');
      if (host !== '127.0.0.1' && host !== 'localhost') return json(403, { error: 'Forbidden.' });
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return json(403, { error: 'Forbidden.' });
      if (!url.pathname.startsWith(base)) return json(404, { error: 'Not found.' });
      const resource = url.pathname.slice(base.length);

      if (req.method === 'GET' && resource === 'api/info') return json(200, { workspace: root, dev, version: HOST_VERSION, copilot: !!assistant, assistant: assistantKind, ...(hostTheme ? { hostTheme: true } : {}), watching: watcher.mode(), wizardCompiler: !!wizard.compilerPath() });
      // ---- the view of the user, for a host with a new address at each start (see view-store.ts) ----
      if (req.method === 'GET' && resource === 'view.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(viewScript(viewFile ? readView(viewFile) : null));
      }
      if (req.method === 'POST' && resource === 'api/view') {
        if (!viewFile) return json(404, { error: 'Not found.' });
        // only what changed on this page: another canvas with the same file keeps its entries
        const body = await readBody(req, MAX_VIEW_BYTES + 1024);
        const view = mergeView(readView(viewFile), body.set, body.remove);
        if ((JSON.stringify(body.set ?? null) ?? '').length > MAX_VIEW_BYTES || JSON.stringify(view).length > MAX_VIEW_BYTES) throw fail(413, 'The view is too large.');
        writeView(viewFile, view);
        return json(200, { ok: true });
      }
      if (req.method === 'GET' && resource === 'api/files') return json(200, { files: await listModels(root) });
      if (req.method === 'GET' && resource === 'api/models') return json(200, { models: await modelIndex(root) });
      if (req.method === 'GET' && resource === 'api/file') {
        const rel = url.searchParams.get('path') ?? '';
        const full = await insideRoot(root, rel, { mustExist: true });
        const [content, info] = await Promise.all([readFile(full, 'utf8'), stat(full)]);
        return json(200, { path: rel, content, mtime: info.mtimeMs });
      }
      if (req.method === 'POST' && resource === 'api/file') {
        const body = await readBody(req);
        if (typeof body.content !== 'string') throw fail(400, 'The content is missing.');
        const full = await insideRoot(root, body.path);
        // `create`: a new file only. A file that is there is never replaced.
        if (body.create === true) await writeNew(full, body.content);
        else await writeReplacing(full, body.content);
        const info = await stat(full);
        ownWrites.set(relative(root, full).split(sep).join('/'), info.mtimeMs);
        return json(200, { path: body.path, mtime: info.mtimeMs });
      }
      if (req.method === 'POST' && resource === 'api/file/remove') {
        // Only a wizard sidecar can be removed: this is what "undo the creation of the sidecar, then save" needs.
        const body = await readBody(req);
        const full = await insideRoot(root, body.path, { allow: isSidecarFile, kinds: '.wizard.yaml' });
        let removed = true;
        try { await unlink(full); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; removed = false; }
        ownWrites.delete(relative(root, full).split(sep).join('/'));
        return json(200, { path: body.path, removed });
      }
      if (req.method === 'POST' && resource === 'api/wizard/build') {
        const body = await readBody(req);
        return json(200, await wizard.build(root, body.path, built, buildOptionsOf(body)));
      }
      if (req.method === 'POST' && resource === 'api/wizard/images') {
        const body = await readBody(req);
        return json(200, await wizard.images(root, body.path, body.files));
      }
      if (req.method === 'GET' && resource === 'api/wizard/html') {
        // Only a file that this process built, and that did not change since, is served: the page runs on the origin of this server.
        const { show } = await builtWizard(url.searchParams.get('path') ?? '');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
        return res.end(show);
      }
      // ---- the preview of a built wizard in a stand-in host page (see wizard-preview.ts and packages/preview) ----
      if (req.method === 'GET' && resource === 'api/wizard/preview-info') {
        const { data, key } = await builtWizard(url.searchParams.get('path') ?? '');
        const info = previewInfo(data.toString('utf8'));
        if (!info) throw fail(409, 'This file is not a built wizard. Build the HTML file again.');
        return json(200, { path: key, ...info });
      }
      if (req.method === 'GET' && resource === 'api/wizard/preview-frame') {
        // The copy for the frame. The frame has no origin (sandbox without allow-same-origin), also when the
        // address is opened by itself: so the wizard cannot read or call anything of this server.
        const { show } = await builtWizard(url.searchParams.get('path') ?? '');
        const copy = previewCopy(show.toString('utf8'));
        if (copy === null) throw fail(409, 'This file is not a built wizard. Build the HTML file again.');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': `sandbox ${PREVIEW_SANDBOX}` });
        return res.end(copy);
      }
      if (req.method === 'POST' && resource === 'api/wizard/preview') {
        // The host opens the preview page in the browser of the user: a canvas cannot open a window by itself.
        const { key } = await builtWizard(String((await readBody(req)).path ?? ''));
        return json(200, { ok: true, path: key, url: await openPreview(key) });
      }
      if (req.method === 'POST' && resource === 'api/wizard/open') {
        // The page cannot always open a new window (a canvas is a frame inside another app). So the host opens the
        // file, with the program that the system uses for HTML files. Only a file that this process built.
        const { full, key } = await builtWizard(String((await readBody(req)).path ?? ''));
        if (dev) { devOpened.push(key); if (devOpened.length > 50) devOpened.shift(); }
        else await openFile(full);
        return json(200, { ok: true, path: key });
      }
      // ---- export: the diagram as a picture and the documentation, next to the model (see export-files.ts) ----
      if (req.method === 'POST' && resource === 'api/export') {
        const body = await readBody(req, 24 * 1024 * 1024);
        return json(200, await writeExport(root, body.path, body.kind, body.content, exported));
      }
      if (req.method === 'POST' && resource === 'api/export/open') {
        // Only a file that this process wrote, and that did not change since, is opened.
        const full = await insideRoot(root, String((await readBody(req)).path ?? ''), { mustExist: true, allow: isExportFile, kinds: 'export' });
        const key = relative(root, full).split(sep).join('/');
        if (exported.get(key) !== createHash('sha256').update(await readFile(full)).digest('hex')) throw fail(409, 'This file was not exported by the workbench in this session, or it changed since. Export it again.');
        if (dev) { devOpened.push('export:' + key); if (devOpened.length > 50) devOpened.shift(); }
        else await openFile(full);
        return json(200, { ok: true, path: key });
      }
      if (req.method === 'GET' && resource === 'api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 1000\n\n');
        clients.add(res);
        pageChanged();
        const beat = setInterval(() => res.write(': keep-alive\n\n'), 25000);
        req.on('close', () => { clearInterval(beat); clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && resource === 'api/state') {
        pageState = await readBody(req);
        pageChanged();
        for (const listener of [...stateListeners]) {
          try { listener(); } catch { /* a listener must not break the page */ }
        }
        return json(200, { ok: true });
      }
      if (req.method === 'POST' && resource === 'api/reply') {
        const body = await readBody(req);
        const waiting = pending.get(String(body.id));
        if (waiting) {
          pending.delete(String(body.id));
          clearTimeout(waiting.timer);
          if (body.error) waiting.reject(new Error(body.error)); else waiting.done(body.result);
        }
        return json(200, { ok: true });
      }
      if (req.method === 'POST' && resource === 'api/ask') {
        const body = await readBody(req, 512 * 1024);
        const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
        if (!prompt) throw fail(400, 'The request for Copilot is empty.');
        if (prompt.length > MAX_PROMPT) throw fail(413, 'The request for Copilot is too long.');
        return json(200, startAsk(prompt, String(body.title ?? '').slice(0, 200)));
      }
      if (dev && req.method === 'POST' && resource.startsWith('dev/action/')) {
        const action = actions[resource.slice('dev/action/'.length)];
        if (!action) return json(404, { error: 'There is no such action.' });
        try { return json(200, { result: await action(await readBody(req)) }); } catch (error) { return json(200, { error: (error as Error).message }); }
      }
      if (dev && req.method === 'GET' && resource === 'dev/asks') return json(200, { asks: devAsks });
      if (dev && req.method === 'GET' && resource === 'dev/opened') return json(200, { opened: devOpened });
      if (dev && req.method === 'GET' && resource === 'dev/actions') return json(200, { actions: ACTIONS });
      if (dev && req.method === 'POST' && resource === 'dev/answer') {
        const body = await readBody(req);
        send('ask-update', { id: String(body.id), status: body.status ?? 'answered', text: String(body.text ?? '') });
        return json(200, { ok: true });
      }
      if (req.method === 'GET') {
        const name = resource === '' ? 'index.html' : resource;
        const full = resolve(uiDir, name);
        const type = ASSET_TYPES[extname(full).toLowerCase()];
        if (!full.startsWith(uiDir + sep) || !type) return json(404, { error: 'Not found.' });
        const data = await readFile(full).catch(() => null);
        if (!data) return json(404, { error: 'Not found.' });
        res.writeHead(200, { 'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(data);
      }
      json(404, { error: 'Not found.' });
    } catch (error) {
      if (!res.headersSent) json((error as HttpError).status || 500, { error: (error as Error).message });
      else res.end();
    }
  });
  await new Promise<void>((done, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', done); });

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${base}`,
    actions,
    actionList: ACTIONS.map(a => ({ ...a, run: (input?: unknown) => actions[a.name](input ?? {}) })),
    onPageState(listener) { stateListeners.add(listener); return () => { stateListeners.delete(listener); }; },
    close() {
      watcher.close();
      for (const waiter of [...waiters]) waiter.stop();
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('The workbench was closed.')); }
      for (const res of clients) res.end();
      server.close();
      server.closeAllConnections?.();
    },
  };
}
