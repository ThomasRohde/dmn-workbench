/**
 * The plugin folder can be removed while the server of the plugin runs.
 * Codex starts the server with the plugin folder as its working folder (`.mcp.json`: "cwd": "."). On Windows a
 * folder that is the working folder of a process cannot be removed, so Uninstall, the removal of the marketplace and
 * the removal of the old version after an Upgrade failed while the plugin ran ("Failed to uninstall plugin").
 * The test starts the server as Codex does, from a copy of the built plugin, removes the copy, and then reads the
 * editor page from the server that still runs. It is for Windows; on other systems it passes also without the fix.
 *
 * Run: node packages/host-chat/test/folder-lock.mjs [--plugin <folder of the built plugin>]
 * The default folder is packages/host-chat/dist/release-marketplace/plugins/dmn-workbench (`npm run build` makes it).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('../', import.meta.url));
const at = process.argv.indexOf('--plugin');
const value = at > 0 ? process.argv[at + 1] : undefined;
if (at > 0 && (!value || value.startsWith('--'))) throw new Error('--plugin needs the folder of the built plugin.');
const built = resolve(value ?? join(here, 'dist/release-marketplace/plugins/dmn-workbench'));

const temp = await mkdtemp(join(tmpdir(), 'dmn-folder-lock-'));
const plugin = join(temp, 'dmn-workbench');
await cp(built, plugin, { recursive: true });
// Start the server as Codex does: the command, the arguments and the working folder of the plugin's .mcp.json.
const manifest = JSON.parse(await readFile(join(plugin, '.codex-plugin/plugin.json'), 'utf8'));
const config = JSON.parse(await readFile(join(plugin, manifest.mcpServers), 'utf8')).mcpServers['dmn-workbench'];
assert.equal(config.command, 'node');
const server = spawn(process.execPath, config.args, { cwd: resolve(plugin, config.cwd ?? '.'), stdio: ['pipe', 'pipe', 'inherit'] });
const exited = new Promise(done => server.on('exit', done));

const waiting = new Map();
let next = 0;
createInterface({ input: server.stdout }).on('line', line => {
  // Only answers to the requests of this test count. A line that is not JSON is not an answer.
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (waiting.has(message?.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
});
const send = message => server.stdin.write(JSON.stringify(message) + '\n');
function request(method, params) {
  const id = ++next;
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('No answer to ' + method)), 30_000);
    waiting.set(id, message => {
      clearTimeout(timer);
      if (message.error) fail(new Error(method + ': ' + message.error.message)); else done(message.result);
    });
    send({ jsonrpc: '2.0', id, method, params });
  });
}

try {
  const started = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'folder-lock test', version: '1' } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(started.serverInfo.name, 'dmn-workbench');

  // The server runs. Its folder must go, as when the app uninstalls the plugin or removes an old version.
  await rm(plugin, { recursive: true, maxRetries: 3, retryDelay: 200 });
  await assert.rejects(stat(plugin), { code: 'ENOENT' }, 'the plugin folder is gone');

  // The server still works: it read its page when it started.
  const page = await request('resources/read', { uri: 'ui://dmn-workbench/editor.html' });
  assert.ok(page.contents[0].text.length > 500_000, 'the server still gives the editor page');
  console.log(`The folder of the running plugin server (${started.serverInfo.version}) could be removed on ${process.platform}.`);
} finally {
  server.stdin.end();
  server.kill();
  await exited;
  await rm(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}
