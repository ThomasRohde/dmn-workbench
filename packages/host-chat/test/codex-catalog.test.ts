import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
// @ts-expect-error a script of the repository, in JavaScript
import { checkCodexMarketplace } from '../../../scripts/check-codex-marketplace.mjs';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'codex-catalog-')); });
afterEach(async () => { await rm(root, { force: true, recursive: true }); });

async function write(path: string, text: string) {
  await mkdir(dirname(resolve(root, path)), { recursive: true });
  await writeFile(resolve(root, path), text);
}
const json = (value: unknown) => JSON.stringify(value, null, 2);
/** A small plugin that has all that Codex needs. */
async function goodPlugin() {
  await write('.agents/plugins/marketplace.json', json({
    name: 'dmn-workbench', plugins: [{
      name: 'dmn-workbench', source: { source: 'local', path: './codex-plugin' },
      policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity',
    }],
  }));
  await write('codex-plugin/plugin.json', json({ name: 'dmn-workbench', version: '1.0.0', extensions: { 'com.openai': { interface: { logo: './assets/icon.png' } } } }));
  await write('codex-plugin/mcp.json', json({ mcpServers: { 'dmn-workbench': { type: 'stdio', command: 'node', args: ['${PLUGIN_ROOT}/dist/server.mjs'], cwd: '${PLUGIN_ROOT}' } } }));
  await write('codex-plugin/.codex-plugin/plugin.json', json({ name: 'dmn-workbench', version: '1.0.0', mcpServers: './.mcp.json' }));
  await write('codex-plugin/.mcp.json', json({ mcpServers: { 'dmn-workbench': { command: 'node', args: ['dist/server.mjs'], cwd: '.' } } }));
  await write('codex-plugin/assets/icon.png', 'png');
  await write('codex-plugin/dist/server.mjs', 'export {};');
  await write('codex-plugin/dist/editor.html', '<!doctype html>');
}
const files = ['dist/server.mjs', 'dist/editor.html'];
const check = async () => (await checkCodexMarketplace(root, { files })).problems as string[];

it('passes the catalog and the built plugin of the repository', async () => {
  const { problems, plugins } = await checkCodexMarketplace(repository);
  expect(problems).toEqual([]);
  const { version } = JSON.parse(await readFile(resolve(repository, 'package.json'), 'utf8'));
  expect(plugins).toEqual([{ name: 'dmn-workbench', version, folder: resolve(repository, 'codex-plugin') }]);
});

it('passes a complete plugin', async () => {
  await goodPlugin();
  expect(await check()).toEqual([]);
});

it('finds a catalog that points to a folder that is not there', async () => {
  await goodPlugin();
  await rm(resolve(root, 'codex-plugin'), { recursive: true });
  expect(await check()).toEqual([expect.stringContaining('the plugin folder "./codex-plugin" is not there')]);
});

it('finds a path out of the marketplace', async () => {
  await goodPlugin();
  const catalog = JSON.parse(await readFile(resolve(root, '.agents/plugins/marketplace.json'), 'utf8'));
  catalog.plugins[0].source.path = './../elsewhere';
  await write('.agents/plugins/marketplace.json', json(catalog));
  expect(await check()).toEqual([expect.stringContaining('must be a folder in the marketplace')]);
});

it('finds a plugin without its server, its page or its manifest', async () => {
  await goodPlugin();
  await rm(resolve(root, 'codex-plugin/dist/server.mjs'));
  await writeFile(resolve(root, 'codex-plugin/dist/editor.html'), '');
  const problems = await check();
  expect(problems).toContainEqual(expect.stringContaining('codex-plugin/mcp.json: server "dmn-workbench" runs "${PLUGIN_ROOT}/dist/server.mjs", which is not in the plugin'));
  expect(problems).toContainEqual(expect.stringContaining('codex-plugin/.mcp.json: server "dmn-workbench" runs "dist/server.mjs", which is not in the plugin'));
  expect(problems).toContainEqual(expect.stringContaining('the file "dist/editor.html" of the plugin is missing or empty'));
  await rm(resolve(root, 'codex-plugin/plugin.json'));
  expect(await check()).toContainEqual(expect.stringContaining('codex-plugin/plugin.json: the file is not there'));
});

it('finds a name or a version that is not the same in all manifests', async () => {
  await goodPlugin();
  await write('codex-plugin/.codex-plugin/plugin.json', json({ name: 'dmn-workbench', version: '0.9.0', mcpServers: './.mcp.json' }));
  await write('codex-plugin/plugin.json', json({ name: 'other', version: '1.0.0' }));
  const problems = await check();
  expect(problems).toContainEqual(expect.stringContaining('the name "other" is not the name "dmn-workbench" of the catalog'));
  expect(problems).toContainEqual(expect.stringContaining('the version "0.9.0" is not "1.0.0"'));
});

it('finds an icon that is not in the plugin', async () => {
  await goodPlugin();
  await rm(resolve(root, 'codex-plugin/assets/icon.png'));
  expect(await check()).toEqual([expect.stringContaining('interface.logo: "./assets/icon.png" is not in the plugin')]);
});

it('finds a missing skill guide in a copy of the real plugin', async () => {
  await cp(resolve(repository, '.agents'), resolve(root, '.agents'), { recursive: true });
  await cp(resolve(repository, 'codex-plugin'), resolve(root, 'codex-plugin'), { recursive: true });
  expect((await checkCodexMarketplace(root)).problems).toEqual([]);
  await rm(resolve(root, 'codex-plugin/dist/skills/feel/SKILL.md'));
  expect((await checkCodexMarketplace(root)).problems).toEqual([expect.stringContaining('the file "dist/skills/feel/SKILL.md" of the plugin is missing or empty')]);
});
