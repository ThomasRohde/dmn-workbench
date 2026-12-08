// Checks a Codex plugin catalog (.agents/plugins/marketplace.json) and the plugin that each entry points to.
// It fails when an entry points to a folder that is not there, or to a plugin that misses a manifest, the server,
// the page, the wizard compiler, the preview page or a skill guide. Codex skips such an entry and says nothing,
// so the user sees no DMN Workbench, or a plugin that does not start.
// Run: node scripts/check-codex-marketplace.mjs [folder ...]
//      With no folder, it checks the root of the repository. The folder of the release ZIP also works:
//      node scripts/check-codex-marketplace.mjs packages/host-chat/dist/release-marketplace
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pluginFiles } from '../packages/host-chat/package-files.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const CATALOG = '.agents/plugins/marketplace.json';
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const INSTALLATION = ['AVAILABLE', 'INSTALLED_BY_DEFAULT', 'NOT_AVAILABLE'];

const inside = (root, path) => {
  const part = relative(root, path);
  return part === '' || (!part.startsWith('..') && !isAbsolute(part));
};
const isFile = path => existsSync(path) && statSync(path).isFile() && statSync(path).size > 0;
function readJson(path, problems, label) {
  if (!existsSync(path)) { problems.push(`${label}: the file is not there`); return undefined; }
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) { problems.push(`${label}: not valid JSON (${error.message})`); return undefined; }
}

/** A path in a manifest: it starts with ./ and stays in the plugin folder. */
function checkPluginPath(plugin, value, label, problems) {
  if (typeof value !== 'string' || !value.startsWith('./')) { problems.push(`${label}: "${value}" must start with ./`); return; }
  const path = resolve(plugin, value);
  if (!inside(plugin, path)) problems.push(`${label}: "${value}" goes out of the plugin folder`);
  else if (!isFile(path)) problems.push(`${label}: "${value}" is not in the plugin`);
}

/** The servers of an MCP configuration: each file that the command runs must be in the plugin. */
function checkServers(plugin, config, label, problems) {
  const servers = config?.mcpServers;
  if (!servers || typeof servers !== 'object' || !Object.keys(servers).length) {
    problems.push(`${label}: no server in "mcpServers"`);
    return;
  }
  for (const [name, server] of Object.entries(servers)) {
    if (server.url) continue; // a remote server has no files in the plugin
    if (typeof server.command !== 'string' || !server.command) { problems.push(`${label}: server "${name}" has no command`); continue; }
    const expand = value => String(value).replaceAll('${PLUGIN_ROOT}', plugin);
    const cwd = server.cwd === undefined ? plugin : resolve(plugin, expand(server.cwd));
    if (!inside(plugin, cwd)) problems.push(`${label}: server "${name}" runs in a folder out of the plugin`);
    for (const arg of server.args ?? []) {
      if (!/\.(mjs|cjs|js)$/.test(String(arg))) continue;
      const path = resolve(cwd, expand(arg));
      if (!inside(plugin, path)) problems.push(`${label}: server "${name}" runs "${arg}", which is out of the plugin`);
      else if (!isFile(path)) problems.push(`${label}: server "${name}" runs "${arg}", which is not in the plugin`);
    }
  }
}

/**
 * Checks the catalog in a folder. Gives a list of problems (empty when all is good) and the plugins that it found.
 * @param {string} root the folder that has .agents/plugins/marketplace.json (the root of the marketplace)
 * @param {{ files?: string[] }} options the files that each plugin must have (default: the files of the DMN Workbench plugin)
 */
export async function checkCodexMarketplace(root, options = {}) {
  const problems = [];
  const plugins = [];
  const files = options.files ?? await pluginFiles();
  const catalog = readJson(resolve(root, CATALOG), problems, CATALOG);
  if (!catalog) return { problems, plugins };
  if (typeof catalog.name !== 'string' || !NAME.test(catalog.name)) problems.push(`${CATALOG}: "name" must be a name in kebab-case`);
  if (!Array.isArray(catalog.plugins) || !catalog.plugins.length) {
    problems.push(`${CATALOG}: "plugins" has no entry`);
    return { problems, plugins };
  }
  for (const [index, entry] of catalog.plugins.entries()) {
    const label = `${CATALOG} plugins[${index}]${entry?.name ? ` (${entry.name})` : ''}`;
    if (typeof entry?.name !== 'string' || !NAME.test(entry.name)) problems.push(`${label}: "name" must be a name in kebab-case`);
    if (!INSTALLATION.includes(entry?.policy?.installation)) problems.push(`${label}: "policy.installation" must be one of ${INSTALLATION.join(', ')}`);
    if (typeof entry?.policy?.authentication !== 'string') problems.push(`${label}: "policy.authentication" is missing`);
    if (typeof entry?.category !== 'string' || !entry.category) problems.push(`${label}: "category" is missing`);
    const source = typeof entry?.source === 'string' ? { source: 'local', path: entry.source } : entry?.source;
    if (source?.source !== 'local') { problems.push(`${label}: the source must be a local folder of the repository`); continue; }
    if (typeof source.path !== 'string' || !source.path.startsWith('./')) { problems.push(`${label}: the path "${source.path}" must start with ./`); continue; }
    const plugin = resolve(root, source.path);
    if (!inside(root, plugin) || plugin === resolve(root)) { problems.push(`${label}: the path "${source.path}" must be a folder in the marketplace`); continue; }
    if (!existsSync(plugin) || !statSync(plugin).isDirectory()) { problems.push(`${label}: the plugin folder "${source.path}" is not there`); continue; }

    const where = source.path.replace(/^\.\//, '');
    const manifest = readJson(resolve(plugin, 'plugin.json'), problems, `${where}/plugin.json`);
    if (manifest) {
      if (manifest.name !== entry.name) problems.push(`${where}/plugin.json: the name "${manifest.name}" is not the name "${entry.name}" of the catalog`);
      if (typeof manifest.version !== 'string' || !manifest.version) problems.push(`${where}/plugin.json: "version" is missing`);
      const face = manifest.extensions?.['com.openai']?.interface ?? {};
      for (const key of ['logo', 'composerIcon']) if (face[key] !== undefined) checkPluginPath(plugin, face[key], `${where}/plugin.json interface.${key}`, problems);
      plugins.push({ name: manifest.name, version: manifest.version, folder: plugin });
    }
    if (existsSync(resolve(plugin, 'mcp.json'))) checkServers(plugin, readJson(resolve(plugin, 'mcp.json'), problems, `${where}/mcp.json`), `${where}/mcp.json`, problems);
    const overlayPath = resolve(plugin, '.codex-plugin/plugin.json');
    if (existsSync(overlayPath)) {
      const overlay = readJson(overlayPath, problems, `${where}/.codex-plugin/plugin.json`);
      if (overlay && manifest) {
        if (overlay.name !== manifest.name) problems.push(`${where}/.codex-plugin/plugin.json: the name "${overlay.name}" is not "${manifest.name}"`);
        if (overlay.version !== manifest.version) problems.push(`${where}/.codex-plugin/plugin.json: the version "${overlay.version}" is not "${manifest.version}"`);
      }
      if (typeof overlay?.mcpServers === 'string') {
        checkPluginPath(plugin, overlay.mcpServers, `${where}/.codex-plugin/plugin.json mcpServers`, problems);
        const config = resolve(plugin, overlay.mcpServers);
        if (inside(plugin, config) && existsSync(config)) checkServers(plugin, readJson(config, problems, `${where}/${overlay.mcpServers.slice(2)}`), `${where}/${overlay.mcpServers.slice(2)}`, problems);
      }
    }
    const missing = files.filter(file => !isFile(resolve(plugin, file)));
    for (const file of missing) problems.push(`${where}: the file "${file}" of the plugin is missing or empty`);
  }
  return { problems, plugins };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const folders = process.argv.slice(2);
  let failed = false;
  for (const folder of folders.length ? folders : [repository]) {
    const root = resolve(folder);
    const { problems, plugins } = await checkCodexMarketplace(root);
    const name = root === resolve(repository) ? 'the repository' : inside(repository, root) ? relative(repository, root) : root;
    if (problems.length) {
      failed = true;
      console.error(`The Codex catalog of ${name} has ${problems.length} problem(s):`);
      for (const problem of problems) console.error('  ' + problem);
    } else {
      console.log(`The Codex catalog of ${name} is complete: ${plugins.map(p => `${p.name} ${p.version}`).join(', ')}.`);
    }
  }
  process.exit(failed ? 1 : 0);
}
