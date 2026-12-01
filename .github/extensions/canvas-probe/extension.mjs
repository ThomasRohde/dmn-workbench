// Canvas probe: a throwaway test extension for the DMN Workbench project.
// It answers three questions about the GitHub Copilot canvas panel:
//   1. How big is the panel (narrow and wide)?
//   2. Can the extension read and write .dmn and .yaml files in the workspace?
//   3. Do bundled JavaScript libraries (CodeMirror 6 + lezer-feel) load?
// Everything the page learns is saved to probe-output/results.json.
import { createCanvas, joinSession } from '@microsoft/copilot-sdk/extension';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// <root>/.github/extensions/canvas-probe  ->  <root>
const rootFromLocation = resolve(here, '..', '..', '..');
const modelTypes = new Set(['.dmn', '.yaml', '.yml']);
const assetTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const instances = new Map();
let results = { startedAt: new Date().toISOString(), sizes: [] };

const outputFile = () => join(rootFromLocation, 'probe-output', 'results.json');
async function saveResults() {
  await mkdir(dirname(outputFile()), { recursive: true });
  await writeFile(outputFile(), JSON.stringify(results, null, 2) + '\n');
}

function insideRoot(root, relativePath) {
  const full = resolve(root, relativePath);
  if (full !== root && !full.startsWith(root + sep)) throw Object.assign(new Error('Path is outside the workspace.'), { status: 400 });
  if (!modelTypes.has(extname(full).toLowerCase())) throw Object.assign(new Error('Only .dmn, .yaml and .yml files are allowed.'), { status: 400 });
  return full;
}

async function listModelFiles(root, dir = root, found = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'probe-output') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await listModelFiles(root, full, found);
    else if (modelTypes.has(extname(entry.name).toLowerCase())) found.push(relative(root, full).split(sep).join('/'));
  }
  return found;
}

async function readJson(req, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Body too large.'), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function startProbe(openContext) {
  const base = '/' + randomBytes(24).toString('hex') + '/';
  const root = rootFromLocation;
  const info = {
    node: process.version,
    platform: process.platform,
    processCwd: process.cwd(),
    workspaceRoot: root,
    extensionDir: here,
    openContext,
  };
  results.info = info;
  await saveResults().catch(() => {});

  const server = createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!url.pathname.startsWith(base)) return send(404, {});
      const resource = url.pathname.slice(base.length);

      if (req.method === 'GET' && resource === 'api/info') return send(200, info);
      if (req.method === 'GET' && resource === 'api/files') return send(200, { files: await listModelFiles(root) });
      if (req.method === 'GET' && resource === 'api/file') {
        const full = insideRoot(root, url.searchParams.get('path') ?? '');
        return send(200, { path: url.searchParams.get('path'), content: await readFile(full, 'utf8') });
      }
      if (req.method === 'POST' && resource === 'api/file') {
        const body = await readJson(req);
        const full = insideRoot(root, body.path ?? '');
        await mkdir(dirname(full), { recursive: true });
        await writeFile(full, body.content, 'utf8');
        return send(200, { path: body.path, bytes: Buffer.byteLength(body.content), readBack: await readFile(full, 'utf8') });
      }
      if (req.method === 'POST' && resource === 'api/report') {
        const body = await readJson(req);
        if (body.size) {
          const key = body.size.width + 'x' + body.size.height;
          if (!results.sizes.some(s => s.width + 'x' + s.height === key)) results.sizes.push({ ...body.size, at: new Date().toISOString() });
        }
        if (body.section) results[body.section] = body.data;
        await saveResults();
        return send(200, { ok: true });
      }
      if (req.method === 'GET') {
        const name = resource === '' ? 'index.html' : resource;
        const full = resolve(here, 'ui', name);
        if (!full.startsWith(join(here, 'ui') + sep) || !assetTypes[extname(full)]) return send(404, {});
        return send(200, await readFile(full), assetTypes[extname(full)]);
      }
      send(404, {});
    } catch (error) {
      if (!res.headersSent) send(error.status || 500, { error: error.message, code: error.code });
    }
  });
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  return {
    url: 'http://127.0.0.1:' + server.address().port + base,
    close() { server.close(); server.closeAllConnections(); },
  };
}

const probe = createCanvas({
  id: 'canvas-probe',
  displayName: 'Canvas probe',
  description: 'Test page that measures the canvas panel size, workspace file access and bundled library loading.',
  async open(context) {
    const { instanceId } = context;
    if (!instances.has(instanceId)) {
      instances.set(instanceId, startProbe(context).catch(error => { instances.delete(instanceId); throw error; }));
    }
    const instance = await instances.get(instanceId);
    return { url: instance.url, title: 'Canvas probe' };
  },
  async onClose({ instanceId }) {
    const pending = instances.get(instanceId);
    instances.delete(instanceId);
    if (pending) (await pending).close();
  },
  actions: [
    {
      name: 'get_probe_results',
      description: 'Return everything the canvas probe has measured so far (panel sizes, file access, library loading).',
      async handler() { return results; },
    },
  ],
});

await joinSession({ canvases: { definitions: [probe] } });
