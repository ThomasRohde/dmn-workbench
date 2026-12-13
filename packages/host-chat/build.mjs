import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compilerFiles, pluginFiles, previewFiles, runtimeFiles, skillSources } from './package-files.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, 'dist');
const shared = { absWorkingDir: here, bundle: true, legalComments: 'none', minify: true };
await mkdir(dist, { recursive: true });
// The preview frame of the Wizard view. This host is one HTML file, so the page of the frame goes into it as text.
const frame = await build({
  ...shared, entryPoints: ['../workbench/src/wizard-frame.ts'], write: false, target: 'es2022', format: 'iife',
});
const frameDoc = (await readFile(resolve(here, '../workbench/src/wizard-frame.html'), 'utf8'))
  .replace('<script src="wizard-frame.js"></script>', () => '<script>' + frame.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>');
if (!frameDoc.includes('DmnWizardFrame')) throw new Error('The script of the wizard preview frame is not in its page.');
// One page for each chat host: the name of the assistant is in menu labels and request texts, which are made when the page loads.
const template = await readFile(resolve(here, 'src/editor.html'), 'utf8');
const lesson = (await readFile(resolve(here, '../workbench/samples/basket-check.dmn'), 'utf8')).replace(/\r\n?/g, '\n');
async function buildPage(hostName) {
  const browser = await build({
    ...shared, entryPoints: ['../workbench/src/main.tsx'], outfile: 'editor.js', write: false,
    target: 'es2022', format: 'iife', jsx: 'automatic', jsxImportSource: 'preact',
    alias: { 'dockview-core': resolve(here, '../../node_modules/dockview-core/dist/dockview-core.js') },
    loader: { '.otf': 'dataurl' },
    define: {
      __BASKET_LESSON__: JSON.stringify(lesson),
      __ENGINE__: '"real"', __WORKBENCH_CHAT_HOST__: JSON.stringify({
        name: hostName, icon: hostName === 'ChatGPT' ? 'chatgpt' : 'chat', readOnlyCompanions: false,
        howToRead: '- Use the DMN Workbench MCP tools for the editorId in this request. Read get_model_summary and inspect the relevant rule or element before proposing.',
      }),
    },
    plugins: [{
      name: 'chat-host-api',
      setup(builder) {
        // Only replace the workbench API module. The engine has its own api.ts.
        const api = resolve(here, '../workbench/src/api');
        builder.onResolve({ filter: /\/api$/ }, args =>
          resolve(args.resolveDir, args.path) === api ? { path: resolve(here, 'src/api.ts') } : undefined);
        const doc = resolve(here, '../workbench/src/wizard-frame-doc');
        builder.onResolve({ filter: /\/wizard-frame-doc$/ }, args =>
          resolve(args.resolveDir, args.path) === doc ? { path: doc, namespace: 'wizard-frame-doc' } : undefined);
        builder.onLoad({ filter: /.*/, namespace: 'wizard-frame-doc' }, () =>
          ({ contents: 'export const wizardFrameDoc = ' + JSON.stringify(frameDoc) + ';', loader: 'js' }));
      },
    }],
  });
  const js = browser.outputFiles.find(f => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script');
  const css = browser.outputFiles.find(f => f.path.endsWith('.css')).text;
  return template.replace('/* WORKBENCH_CSS */', () => css).replace('/* WORKBENCH_JS */', () => js);
}
const [html, claudeHtml] = await Promise.all([buildPage('ChatGPT'), buildPage('Claude')]);
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
await writeFile(resolve(dist, 'editor.html'), html);
await build({
  ...shared, entryPoints: ['src/server.ts'], outfile: 'dist/server.mjs', platform: 'node', target: 'node22', format: 'esm',
  loader: { '.dmn': 'text', '.yaml': 'text', '.png': 'dataurl' },
  banner: { js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);' },
});

// Stage the shared skill guides, using the MCP edition of the workbench guide.
const skillFiles = await skillSources();
async function copySkills(runtime) {
  for (const [file, source] of skillFiles) {
    const target = resolve(runtime, 'skills', file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }
}
await copySkills(dist);
// The wizard compiler that "Build HTML file" runs in the server: the built files of the wizard package.
// The wizard package is built here, as the workbench build does: this build can run before that one, or alone.
const { buildWizardPackage } = await import(pathToFileURL(resolve(here, '../wizard/scripts/build.mjs')).href);
await buildWizardPackage({ quiet: true });
async function copyCompiler(runtime) {
  await mkdir(resolve(runtime, 'wizard'), { recursive: true });
  for (const name of compilerFiles) await copyFile(resolve(here, '../wizard/dist', name), resolve(runtime, 'wizard', name));
}
await copyCompiler(dist);
// The preview of a built wizard in a stand-in host page (packages/preview). The server gives it to the browser of the user.
const previewDir = resolve(here, '../preview/src');
await build({ ...shared, entryPoints: [resolve(previewDir, 'preview.ts')], outfile: resolve(dist, 'preview/preview.js'), target: 'es2022', format: 'iife' });
for (const name of ['preview.html', 'preview.css']) await copyFile(resolve(previewDir, name), resolve(dist, 'preview', name));
async function copyPreview(runtime) {
  await mkdir(resolve(runtime, 'preview'), { recursive: true });
  for (const name of previewFiles) await copyFile(resolve(dist, 'preview', name), resolve(runtime, 'preview', name));
}
const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');

// The installable Codex plugin: only the runtime and the manifests. The copied plugin works without this checkout or
// node_modules. The same files go into the release ZIP and into the folder codex-plugin of the repository.
async function stagePlugin(plugin, manifest) {
  await rm(plugin, { recursive: true, force: true });
  await mkdir(resolve(plugin, 'dist'), { recursive: true });
  await mkdir(resolve(plugin, 'assets'), { recursive: true });
  await copyFile(resolve(here, '../../plugin/extensions/dmn-workbench/icon.png'), resolve(plugin, 'assets/icon.png'));
  await copyFile(resolve(here, 'mcp.json'), resolve(plugin, 'mcp.json'));
  for (const name of ['server.mjs', 'editor.html']) await copyFile(resolve(dist, name), resolve(plugin, 'dist', name));
  // Desktop versions using the Codex manifest resolve cwd relative to the installed plugin.
  await copySkills(resolve(plugin, 'dist'));
  await copyCompiler(resolve(plugin, 'dist'));
  await copyPreview(resolve(plugin, 'dist'));
  await writeJson(resolve(plugin, 'plugin.json'), manifest);
  const { name, version, description } = manifest;
  await mkdir(resolve(plugin, '.codex-plugin'), { recursive: true });
  await writeJson(resolve(plugin, '.codex-plugin/plugin.json'), {
    name, version, description, interface: manifest.extensions['com.openai'].interface, mcpServers: './.mcp.json',
  });
  await writeJson(resolve(plugin, '.mcp.json'), {
    mcpServers: { 'dmn-workbench': { command: 'node', args: ['dist/server.mjs'], cwd: '.' } },
  });
}

const preview = process.argv.includes('--preview');
const stage = resolve(dist, preview ? 'marketplace' : 'release-marketplace');
const plugin = resolve(stage, 'plugins/dmn-workbench');
const manifestPath = resolve(plugin, 'plugin.json');
const manifest = JSON.parse(await readFile(resolve(here, 'plugin.json'), 'utf8'));
// Desktop keeps loaded versions open and chooses the greatest cache version. A bare content hash can sort backwards.
if (preview) {
  const previous = await readFile(manifestPath, 'utf8').then(JSON.parse).catch(() => null);
  const stamp = digest(digest(html) + digest(await readFile(resolve(dist, 'server.mjs'))));
  const prefix = manifest.version + '+prototype.';
  manifest.version = previous?.version?.startsWith(prefix) && previous.version.endsWith('.h' + stamp)
    ? previous.version : prefix + Date.now() + '.h' + stamp;
}
const { version } = manifest;
const marketplace = JSON.parse(await readFile(resolve(here, 'marketplace.json'), 'utf8'));
if (preview) marketplace.name = 'dmn-workbench-prototype'; // Preserve existing local review installations and pins.
await mkdir(resolve(stage, '.agents/plugins'), { recursive: true });
await writeJson(resolve(stage, '.agents/plugins/marketplace.json'), marketplace);
await stagePlugin(plugin, manifest);

// The same plugin in the repository: Codex installs it from GitHub with
// `codex plugin marketplace add ThomasRohde/dmn-workbench`. Codex reads the catalog .agents/plugins/marketplace.json
// of the repository root. Like the Copilot extension in plugin/, the folder is committed. It is the build of the last
// release: the build writes it again only when the version changes (in the version pull request), or with
// --codex-copy. Codex keeps an installed plugin by its version, and the desktop app keeps the page of a version. So a
// new build must come with a new version, or a user can get a new server with an old page.
if (!preview) {
  const repository = resolve(here, '../..');
  const folder = 'codex-plugin';
  const committed = await readFile(resolve(repository, folder, 'plugin.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (process.argv.includes('--codex-copy') || committed?.version !== version) {
    await stagePlugin(resolve(repository, folder), manifest);
    await writeFile(resolve(repository, folder, 'README.md'), [
      '# DMN Workbench plugin for Codex and ChatGPT desktop',
      '',
      'The files in this folder are built. Do not change them by hand. They are the build of the last release:',
      '`npm run build` makes them again from `packages/host-chat` when the version changes. To make them again',
      'on purpose, run `npm run build -w @dmn-workbench/host-chat -- --codex-copy`.',
      '',
      'Codex finds this folder through the catalog `.agents/plugins/marketplace.json` of the repository.',
      'For the install, see [packages/host-chat/README.md](../packages/host-chat/README.md).',
      '',
    ].join('\n'));
    await mkdir(resolve(repository, '.agents/plugins'), { recursive: true });
    await writeJson(resolve(repository, '.agents/plugins/marketplace.json'), {
      ...marketplace,
      plugins: marketplace.plugins.map(entry => ({ ...entry, source: { source: 'local', path: './' + folder } })),
    });
  }
}

// The extension for the Claude desktop app (.mcpb): the same server, with the page that says "Claude".
const claude = resolve(dist, 'claude-extension');
const claudeFiles = ['manifest.json', 'icon.png', ...(await runtimeFiles()).map(file => 'dist/' + file)];
if (!preview) {
  await rm(claude, { recursive: true, force: true });
  await mkdir(resolve(claude, 'dist'), { recursive: true });
  await copyFile(resolve(here, 'claude/manifest.json'), resolve(claude, 'manifest.json'));
  await copyFile(resolve(here, '../host-desktop/build/icon.png'), resolve(claude, 'icon.png'));
  await copyFile(resolve(dist, 'server.mjs'), resolve(claude, 'dist/server.mjs'));
  await writeFile(resolve(claude, 'dist/editor.html'), claudeHtml);
  await copySkills(resolve(claude, 'dist'));
  await copyCompiler(resolve(claude, 'dist'));
  await copyPreview(resolve(claude, 'dist'));
}

if (process.argv.includes('--pack')) {
  if (preview) throw new Error('Release archives require the release marketplace.');
  const zip = resolve(dist, 'dmn-workbench-chatgpt-v' + version + '.zip');
  const temp = zip + '.new.zip';
  await rm(temp, { force: true });
  const files = ['.agents/plugins/marketplace.json', ...(await pluginFiles()).map(file => 'plugins/dmn-workbench/' + file)];
  try {
    if (process.platform === 'win32') execFileSync('tar.exe', ['--format', 'zip', '-cf', temp, ...files], { cwd: stage });
    else execFileSync('zip', ['-q', '-X', temp, ...files], { cwd: stage });
    await rename(temp, zip);
  } finally { await rm(temp, { force: true }); }
  console.log(zip);
  // An .mcpb file is a zip file with manifest.json at its top.
  const bundle = resolve(dist, 'dmn-workbench-claude-v' + version + '.mcpb');
  const tempBundle = bundle + '.new.zip';
  await rm(tempBundle, { force: true });
  try {
    if (process.platform === 'win32') execFileSync('tar.exe', ['--format', 'zip', '-cf', tempBundle, ...claudeFiles], { cwd: claude });
    else execFileSync('zip', ['-q', '-X', tempBundle, ...claudeFiles], { cwd: claude });
    await rename(tempBundle, bundle);
  } finally { await rm(tempBundle, { force: true }); }
  console.log(bundle);
}
