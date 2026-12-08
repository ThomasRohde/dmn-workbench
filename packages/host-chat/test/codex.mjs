/**
 * The install of the plugin with the real Codex CLI, in a Codex profile of its own (CODEX_HOME in a temporary folder).
 * 1. `codex plugin marketplace add <source>` and `codex plugin add dmn-workbench@dmn-workbench`.
 * 2. Codex must take the catalog .agents/plugins/marketplace.json (not the Claude catalog) and install the version of
 *    this checkout.
 * 3. The app server of Codex (the same server that the desktop app uses) starts the MCP server of the plugin. The test
 *    reads the editor page from it and opens a model with the tool that the page calls.
 * No sign-in is necessary: the test asks no model.
 *
 * Run: node packages/host-chat/test/codex.mjs [--source <folder | owner/repo | Git URL>] [--ref <ref>] [--release]
 *      [--codex <codex command>] [--home <CODEX_HOME to keep>] [--version <expected version>]
 * Without --source it installs from the root of this checkout. With --release it installs from the folder of the
 * release ZIP (packages/host-chat/dist/release-marketplace; run `npm run pack:release` first).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('../', import.meta.url));
const repository = resolve(here, '../..');
// The value after a flag. A flag without a value is a fault: a default in its place would test something else.
const option = name => {
  const at = process.argv.indexOf(name);
  if (at < 0) return undefined;
  const value = process.argv[at + 1];
  if (!value || value.startsWith('--')) throw new Error(name + ' needs a value.');
  return value;
};
const codex = option('--codex') ?? 'codex';
const source = option('--source') ?? (process.argv.includes('--release') ? resolve(here, 'dist/release-marketplace') : repository);
const ref = option('--ref');
const expected = option('--version') ?? JSON.parse(await readFile(resolve(here, 'package.json'), 'utf8')).version;
const temp = await mkdtemp(join(tmpdir(), 'dmn-codex-'));
const home = option('--home') ? resolve(option('--home')) : join(temp, 'codex-home');
await mkdir(home, { recursive: true });
// Codex gives the MCP server only some variables of the environment, HOME among them. A home of its own keeps the
// Recent models list of the user as it is.
const userHome = join(temp, 'home');
await mkdir(userHome);
const env = { ...process.env, CODEX_HOME: home, HOME: userHome, USERPROFILE: userHome };
const run = (...args) => execFileSync(codex, args, { env, encoding: 'utf8', shell: process.platform === 'win32' }).trim();

let server;
try {
  console.log(run('--version'));
  console.log(run('plugin', 'marketplace', 'add', source, ...(ref ? ['--ref', ref] : [])));
  console.log(run('plugin', 'add', 'dmn-workbench@dmn-workbench'));
  const listed = JSON.parse(run('plugin', 'list', '--json'));
  const installed = listed.installed.find(p => p.pluginId === 'dmn-workbench@dmn-workbench');
  assert.ok(installed, 'Codex lists the installed plugin');
  assert.equal(installed.version, expected, 'Codex installed the version of this checkout');

  // The app server: one JSON-RPC message for each line on stdin and stdout.
  server = spawn(codex, ['app-server'], { env, stdio: ['pipe', 'pipe', 'ignore'], shell: process.platform === 'win32' });
  const waiting = new Map();
  createInterface({ input: server.stdout }).on('line', line => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (message.id !== undefined && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
  });
  let next = 0;
  const call = (method, params) => new Promise((done, fail) => {
    const id = ++next;
    const timer = setTimeout(() => fail(new Error(method + ': no answer in 60 s')), 60_000);
    waiting.set(id, message => {
      clearTimeout(timer);
      if (message.error) fail(new Error(method + ': ' + JSON.stringify(message.error)));
      else done(message.result);
    });
    server.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  });
  await call('initialize', { clientInfo: { name: 'dmn-workbench-test', title: 'DMN Workbench test', version: expected }, capabilities: null });
  server.stdin.write(JSON.stringify({ method: 'initialized' }) + '\n');

  const { marketplaces } = await call('plugin/installed', {});
  const marketplace = marketplaces.find(m => m.name === 'dmn-workbench');
  assert.ok(marketplace, 'the marketplace dmn-workbench is configured');
  assert.match(marketplace.path.replaceAll('\\', '/'), /\/\.agents\/plugins\/marketplace\.json$/, 'Codex reads the Codex catalog, not the Claude catalog');
  const entry = marketplace.plugins.find(p => p.id === 'dmn-workbench@dmn-workbench');
  assert.ok(entry?.installed && entry.enabled, 'the plugin is installed and on');
  assert.equal(entry.interface?.displayName, 'DMN Workbench');

  const status = await call('mcpServerStatus/list', {});
  const mcp = status.data.find(s => s.name === 'dmn-workbench');
  assert.ok(mcp, 'Codex started the MCP server of the plugin');
  assert.equal(mcp.pluginId, 'dmn-workbench@dmn-workbench');
  assert.equal(mcp.toolsError, null, 'the server gave its tools');
  assert.equal(mcp.serverInfo?.version, expected, 'the running server is the installed version');
  for (const tool of ['open_loan_workbench', 'attach_local_model', 'get_model_summary', 'propose_change']) assert.ok(mcp.tools[tool], 'the server has the tool ' + tool);
  assert.ok(mcp.resources.some(r => r.uri === 'ui://dmn-workbench/editor.html'), 'the server has the editor page');

  const page = await call('mcpServer/resource/read', { server: 'dmn-workbench', uri: 'ui://dmn-workbench/editor.html' });
  assert.equal(page.contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.ok(page.contents[0].text.length > 500_000 && page.contents[0].text.includes('DMN Workbench'), 'the editor page is the built workbench');

  // Open a model as the page does when the user chooses a file, then find it in Recent models.
  const models = join(temp, 'models');
  await mkdir(models);
  for (const suffix of ['.dmn', '.tests.yaml', '.wizard.yaml']) {
    await copyFile(resolve(here, '../workbench/samples/loan-pre-approval' + suffix), join(models, 'loan-pre-approval' + suffix));
  }
  const model = join(models, 'loan-pre-approval.dmn');
  const { thread } = await call('thread/start', { ephemeral: true, cwd: models });
  const tool = (name, args) => call('mcpServer/tool/call', { threadId: thread.id, server: 'dmn-workbench', tool: name, arguments: args });
  const opened = (await tool('attach_local_model', { path: model }))._meta['dmn-workbench/attachment'];
  assert.equal(opened.destination, model);
  assert.ok(opened.local.content.includes('name="Loan pre-approval"'), 'the model opened from its file');
  await tool('remember_open_model', { editorId: opened.editorId, key: opened.key });
  const recent = (await tool('recent_models', {}))._meta['dmn-workbench/attachment'];
  assert.ok(recent.includes(model), 'the model is in Recent models');
  assert.ok((await readFile(join(userHome, '.dmn-workbench/chatgpt/recent.json'), 'utf8')).includes('loan-pre-approval.dmn'), 'the server of Codex kept the list in the home of the test');
  console.log(`Codex installed DMN Workbench ${expected} from ${source}${ref ? ' at ' + ref : ''}, started its server and opened a model.`);
} finally {
  server?.kill();
  if (!option('--home')) await rm(temp, { recursive: true, force: true }).catch(() => {});
}
