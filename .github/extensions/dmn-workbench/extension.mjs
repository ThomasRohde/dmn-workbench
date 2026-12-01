// DMN Workbench: a GitHub Copilot canvas extension.
//
// This file runs in its own Node process. It starts a small HTTP server on 127.0.0.1 that
//   - serves the built workbench UI from ./ui (built by packages/workbench/build.mjs),
//   - reads and writes .dmn and .tests.yaml files inside the workspace (never outside it),
//   - pushes events to the page (server-sent events) and gets the page state back,
//   - gives the agent actions: read the model, see the selection, open a file, propose a change, run the tests.
//
// The decision engine runs in the page. The agent actions that need it are sent to the page and answered there.
//
// Development without the Copilot app:
//   node .github/extensions/dmn-workbench/extension.mjs --dev --port 5173 [--root <workspace folder>]
//   then open http://127.0.0.1:5173/ . In dev mode the actions are also reachable with
//   POST http://127.0.0.1:5173/dev/action/<name>  (JSON body = the action input).
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = join(here, 'ui');
const argv = process.argv.slice(2);
const DEV = argv.includes('--dev');
const argValue = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const VERSION = '0.1.0';
const ASSET_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.otf': 'font/otf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.map': 'application/json' };
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'probe-output', '.claude']);
const RPC_TIMEOUT_MS = 20000;

const fail = (status, message) => Object.assign(new Error(message), { status });
const isModelFile = p => /\.dmn$/i.test(p);
const isTestsFile = p => /\.tests\.ya?ml$/i.test(p);
const cleanRoot = p => resolve(String(p).replace(/^\\\\\?\\/, ''));

/** Turn a workspace-relative path into a full path. Refuses anything outside the workspace or of another file type. */
async function insideRoot(root, relativePath, { mustExist = false } = {}) {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0')) throw fail(400, 'The path is missing.');
  const full = resolve(root, relativePath);
  if (full === root || !full.startsWith(root + sep)) throw fail(400, 'The path is outside the workspace.');
  if (!isModelFile(full) && !isTestsFile(full)) throw fail(400, 'Only .dmn and .tests.yaml files are allowed.');
  if (relative(root, full).split(sep).some(part => SKIP_DIRS.has(part))) throw fail(400, 'This folder is not part of the workspace files.');
  // a link inside the workspace must not lead outside it
  let probe = mustExist ? full : dirname(full);
  for (;;) {
    try {
      const real = await realpath(probe);
      const realRoot = await realpath(root);
      if (real !== realRoot && !real.startsWith(realRoot + sep)) throw fail(400, 'The path is outside the workspace.');
      break;
    } catch (error) {
      if (error.status) throw error;
      if (error.code !== 'ENOENT') throw error;
      if (mustExist) throw fail(404, 'The file does not exist.');
      const up = dirname(probe);
      if (up === probe) break;
      probe = up;
    }
  }
  return full;
}

async function listModels(root, dir = root, found = [], depth = 0) {
  if (depth > 8) return found;
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return found; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await listModels(root, full, found, depth + 1); }
    else if (isModelFile(entry.name)) {
      const rel = relative(root, full).split(sep).join('/');
      const tests = full.replace(/\.dmn$/i, '') + '.tests.yaml';
      found.push({ path: rel, hasTests: await stat(tests).then(() => true, () => false) });
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

async function readBody(req, limit = 8 * 1024 * 1024) {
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

/** One open workbench: an HTTP server, the connected pages and the last state that the page sent. */
async function startWorkbench({ root, port = 0, base = '/' }) {
  const clients = new Set();
  const pending = new Map();
  const ownWrites = new Map();
  let pageState = null;
  let nextId = 1;

  const send = (event, data) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

  /** Ask the page to do something and wait for its answer. */
  function askPage(action, input) {
    if (!clients.size) return Promise.reject(new Error('The DMN Workbench canvas is not open. Open the canvas first.'));
    const id = String(nextId++);
    return new Promise((done, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('The workbench did not answer in time.')); }, RPC_TIMEOUT_MS);
      pending.set(id, { done, reject, timer });
      // only the newest page gets the request, so that two open pages do not both answer
      const target = [...clients].pop();
      target.write(`event: request\ndata: ${JSON.stringify({ id, action, input: input ?? {} })}\n\n`);
    });
  }

  // tell the page when a model or test file changes on disk (for example when the agent edits the file)
  let watcher;
  const changed = new Map();
  try {
    watcher = watch(root, { recursive: true }, (_type, name) => {
      if (!name) return;
      const rel = String(name).split(sep).join('/');
      if (!(isModelFile(rel) || isTestsFile(rel)) || rel.split('/').some(part => SKIP_DIRS.has(part))) return;
      clearTimeout(changed.get(rel));
      changed.set(rel, setTimeout(async () => {
        changed.delete(rel);
        const mtime = await stat(join(root, rel)).then(s => s.mtimeMs, () => 0);
        if (ownWrites.get(rel) && Math.abs(ownWrites.get(rel) - mtime) < 5) return;
        send('file-changed', { path: rel, mtime });
      }, 150));
    });
    watcher.on('error', () => {});
  } catch { /* watching is a convenience only */ }

  const actions = {
    async get_model_summary() {
      if (!pageState) throw new Error('The DMN Workbench canvas is not open, or it has not loaded a model yet.');
      return { file: pageState.file, unsavedChanges: pageState.unsavedChanges, engine: pageState.engine, ...pageState.summary, tests: pageState.tests, proposal: pageState.proposal, decidedProposals: pageState.decidedProposals };
    },
    async get_selection() {
      if (!pageState) throw new Error('The DMN Workbench canvas is not open, or it has not loaded a model yet.');
      return { file: pageState.file, view: pageState.view, ...pageState.selection };
    },
    async list_models() { return { workspace: root, models: await listModels(root) }; },
    async open_file(input) {
      const full = await insideRoot(root, String(input?.path ?? ''), { mustExist: true });
      return askPage('open_file', { path: relative(root, full).split(sep).join('/') });
    },
    async select(input) { return askPage('select', input); },
    async propose_change(input) { return askPage('propose_change', input); },
    async get_proposal_status() {
      if (!pageState) throw new Error('The DMN Workbench canvas is not open.');
      return { waiting: pageState.proposal, decided: pageState.decidedProposals };
    },
    async run_tests() { return askPage('run_tests', {}); },
    async get_model_xml() { return askPage('get_model_xml', {}); },
  };

  const server = createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      // only this machine, and only pages that this server served
      const host = String(req.headers.host ?? '').replace(/:\d+$/, '');
      if (host !== '127.0.0.1' && host !== 'localhost') return json(403, { error: 'Forbidden.' });
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return json(403, { error: 'Forbidden.' });
      if (!url.pathname.startsWith(base)) return json(404, { error: 'Not found.' });
      const resource = url.pathname.slice(base.length);

      if (req.method === 'GET' && resource === 'api/info') return json(200, { workspace: root, dev: DEV, version: VERSION });
      if (req.method === 'GET' && resource === 'api/files') return json(200, { files: await listModels(root) });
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
        await mkdir(dirname(full), { recursive: true });
        const temp = full + '.' + randomBytes(4).toString('hex') + '.tmp';
        await writeFile(temp, body.content, 'utf8');
        await rename(temp, full);
        const info = await stat(full);
        ownWrites.set(relative(root, full).split(sep).join('/'), info.mtimeMs);
        return json(200, { path: body.path, mtime: info.mtimeMs });
      }
      if (req.method === 'GET' && resource === 'api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 1000\n\n');
        clients.add(res);
        const beat = setInterval(() => res.write(': keep-alive\n\n'), 25000);
        req.on('close', () => { clearInterval(beat); clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && resource === 'api/state') { pageState = await readBody(req); return json(200, { ok: true }); }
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
      if (DEV && req.method === 'POST' && resource.startsWith('dev/action/')) {
        const action = actions[resource.slice('dev/action/'.length)];
        if (!action) return json(404, { error: 'There is no such action.' });
        try { return json(200, { result: await action(await readBody(req)) }); } catch (error) { return json(200, { error: error.message }); }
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
      if (!res.headersSent) json(error.status || 500, { error: error.message });
      else res.end();
    }
  });
  await new Promise((done, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', done); });

  return {
    url: `http://127.0.0.1:${server.address().port}${base}`,
    actions,
    close() {
      watcher?.close();
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('The workbench was closed.')); }
      for (const res of clients) res.end();
      server.close();
      server.closeAllConnections?.();
    },
  };
}

// ------------------------------------------------------------------ the actions the agent sees

const text = { type: 'string' };
const ACTIONS = [
  { name: 'get_model_summary', description: 'Describe the DMN model that is open in the workbench: decisions, input data, BKMs, data types, problems found by the engine, and the result of every test case. Includes unsaved changes.' },
  { name: 'get_selection', description: 'Return what the user has selected in the workbench: the element (with its full decision table or FEEL expression) and the test case (inputs, expected results and the values the engine gave).' },
  { name: 'list_models', description: 'List the .dmn files in the workspace and say which have a tests file next to them.' },
  { name: 'open_file', description: 'Open a .dmn file of the workspace in the workbench. Refused when the open model has unsaved changes.', inputSchema: { type: 'object', properties: { path: { ...text, description: 'Path of the .dmn file, relative to the workspace root.' } }, required: ['path'] } },
  { name: 'select', description: 'Select an element and/or a test case in the workbench, so that the user sees it.', inputSchema: { type: 'object', properties: { element: { ...text, description: 'Name or id of a decision, input data or BKM.' }, testCase: { ...text, description: 'Name of a test case.' } } } },
  {
    name: 'propose_change',
    description: 'Propose a change of the model or of the tests. The workbench shows it as a proposal. The model does not change until the user accepts it. The answer lists the changes, the problems of the proposed model and the test results with the change. Use small operations when you can; use "dmn" (the full new DMN XML) for large changes. Call get_proposal_status later to see if the user accepted.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { ...text, description: 'A few words: what the change is.' },
        description: { ...text, description: 'One or two plain sentences for the user: what changes and why.' },
        operations: {
          type: 'array',
          description: 'Operations, applied in order. Each is an object with "op" and its fields: ' +
            'add_rule {decision, when: [cell texts by input column] or {inputExpression: text}, then: [cell texts by output column], note?, index? (1-based)}; ' +
            'update_rule {decision, rule (1-based), when?, then?, note?}; remove_rule {decision, rule}; set_hit_policy {decision, hitPolicy}; ' +
            'set_expression {element, text (FEEL)}; ' +
            'add_element {kind: decision|inputData|bkm|knowledgeSource, name, typeRef?, requires?: [names], usedBy?: [names], expression?: FEEL text, parameters?: [{name, typeRef}]}; ' +
            'add_requirement {element, requires}; remove_element {element}; rename_element {element, name}; ' +
            'add_test_case {name, inputs: {inputName: value}, expect: {decisionName: value}}; update_test_case {name, inputs?, expect?}; remove_test_case {name}.',
          items: { type: 'object', properties: { op: text }, required: ['op'] },
        },
        dmn: { ...text, description: 'The full new DMN XML of the model. Keep the ids of elements that stay, so that the workbench can show what changed.' },
        tests: { ...text, description: 'The full new content of the tests YAML file (model, cases with name, inputs, expect).' },
      },
      required: ['title'],
    },
  },
  { name: 'get_proposal_status', description: 'Say if a proposal is still waiting, and which proposals the user accepted or rejected.' },
  { name: 'run_tests', description: 'Run all test cases of the open model on the engine and return pass or fail for each case, with expected and actual values for the failures.' },
  { name: 'get_model_xml', description: 'Return the DMN XML and the tests YAML of the open model as they are in the workbench now, including unsaved changes.' },
];

if (DEV) {
  const root = cleanRoot(argValue('--root') ?? process.cwd());
  const instance = await startWorkbench({ root, port: Number(argValue('--port') ?? 5173), base: '/' });
  console.log(`DMN Workbench dev server: ${instance.url}  (workspace: ${root})`);
} else {
  const { createCanvas, joinSession } = await import('@microsoft/copilot-sdk/extension');
  const instances = new Map();
  const rootFromLocation = resolve(here, '..', '..', '..');
  const find = async ctx => {
    const pending = instances.get(ctx?.instanceId) ?? [...instances.values()].pop();
    if (!pending) throw new Error('The DMN Workbench canvas is not open. Open the canvas first.');
    return pending;
  };
  const canvas = createCanvas({
    id: 'dmn-workbench',
    displayName: 'DMN Workbench',
    description: 'Build, test and manage DMN decision models (decision tables, FEEL, BKMs) with a diagram, editors and live test results.',
    inputSchema: { type: 'object', properties: { file: { ...text, description: 'Optional: path of a .dmn file to open, relative to the workspace root.' } } },
    async open(ctx) {
      const { instanceId } = ctx;
      if (!instances.has(instanceId)) {
        const root = cleanRoot(ctx.session?.workingDirectory ?? rootFromLocation);
        const base = '/' + randomBytes(24).toString('hex') + '/';
        instances.set(instanceId, startWorkbench({ root, base }).catch(error => { instances.delete(instanceId); throw error; }));
      }
      const instance = await instances.get(instanceId);
      const file = typeof ctx.input?.file === 'string' && ctx.input.file ? '?file=' + encodeURIComponent(ctx.input.file.replace(/\\/g, '/')) : '';
      return { url: instance.url + file, title: 'DMN Workbench' };
    },
    async onClose({ instanceId }) {
      const pending = instances.get(instanceId);
      instances.delete(instanceId);
      if (pending) (await pending).close();
    },
    actions: ACTIONS.map(a => ({ ...a, handler: async ctx => (await find(ctx)).actions[a.name](ctx.input ?? {}) })),
  });
  await joinSession({ canvases: { definitions: [canvas] } });
}
