import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
async function buildPage(hostName) {
  const browser = await build({
    ...shared, entryPoints: ['../workbench/src/main.tsx'], outfile: 'editor.js', write: false,
    target: 'es2022', format: 'iife', jsx: 'automatic', jsxImportSource: 'preact',
    alias: { 'dockview-core': resolve(here, '../../node_modules/dockview-core/dist/dockview-core.js') },
    loader: { '.otf': 'dataurl' },
    define: {
      __ENGINE__: '"real"', __WORKBENCH_CHAT_HOST__: JSON.stringify({
        name: hostName, icon: 'chat', readOnlyCompanions: false,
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
const skillFiles = new Map();
for (const place of ['../../plugin/skills', '../host-mcp/skills']) {
  const root = resolve(here, place);
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const source = resolve(entry.parentPath, entry.name);
    skillFiles.set(relative(root, source).split(sep).join('/'), source);
  }
}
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
const compilerFiles = ['compile.mjs', 'assets.json'];
const { buildWizardPackage } = await import(pathToFileURL(resolve(here, '../wizard/scripts/build.mjs')).href);
await buildWizardPackage({ quiet: true });
async function copyCompiler(runtime) {
  await mkdir(resolve(runtime, 'wizard'), { recursive: true });
  for (const name of compilerFiles) await copyFile(resolve(here, '../wizard/dist', name), resolve(runtime, 'wizard', name));
}
await copyCompiler(dist);
// The preview of a built wizard in a stand-in host page (packages/preview). The server gives it to the browser of the user.
const previewDir = resolve(here, '../preview/src');
const previewFiles = ['preview.html', 'preview.css', 'preview.js'];
await build({ ...shared, entryPoints: [resolve(previewDir, 'preview.ts')], outfile: resolve(dist, 'preview/preview.js'), target: 'es2022', format: 'iife' });
for (const name of ['preview.html', 'preview.css']) await copyFile(resolve(previewDir, name), resolve(dist, 'preview', name));
async function copyPreview(runtime) {
  await mkdir(resolve(runtime, 'preview'), { recursive: true });
  for (const name of previewFiles) await copyFile(resolve(dist, 'preview', name), resolve(runtime, 'preview', name));
}

// Install only the runtime and manifests. The copied plugin works without this checkout or node_modules.
const preview = process.argv.includes('--preview');
const stage = resolve(dist, preview ? 'marketplace' : 'release-marketplace');
const catalogue = resolve(stage, '.agents/plugins');
const plugin = resolve(stage, 'plugins/dmn-workbench');
await mkdir(catalogue, { recursive: true });
await mkdir(resolve(plugin, 'dist'), { recursive: true });
await mkdir(resolve(plugin, 'assets'), { recursive: true });
await copyFile(resolve(here, '../../plugin/extensions/dmn-workbench/icon.png'), resolve(plugin, 'assets/icon.png'));
const marketplace = JSON.parse(await readFile(resolve(here, 'marketplace.json'), 'utf8'));
if (preview) marketplace.name = 'dmn-workbench-prototype'; // Preserve existing local review installations and pins.
await writeFile(resolve(catalogue, 'marketplace.json'), JSON.stringify(marketplace, null, 2));
await copyFile(resolve(here, 'mcp.json'), resolve(plugin, 'mcp.json'));
for (const name of ['server.mjs', 'editor.html']) await copyFile(resolve(dist, name), resolve(plugin, 'dist', name));

// Desktop versions using the Codex manifest resolve cwd relative to the installed plugin.
await copySkills(resolve(plugin, 'dist'));
await copyCompiler(resolve(plugin, 'dist'));
await copyPreview(resolve(plugin, 'dist'));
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
await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
const { name, version, description } = manifest;
await mkdir(resolve(plugin, '.codex-plugin'), { recursive: true });
await writeFile(resolve(plugin, '.codex-plugin/plugin.json'), JSON.stringify({
  name, version, description, interface: manifest.extensions['com.openai'].interface, mcpServers: './.mcp.json',
}, null, 2));
await writeFile(resolve(plugin, '.mcp.json'), JSON.stringify({
  mcpServers: { 'dmn-workbench': { command: 'node', args: ['dist/server.mjs'], cwd: '.' } },
}, null, 2));

// The extension for the Claude desktop app (.mcpb): the same server, with the page that says "Claude".
const claude = resolve(dist, 'claude-extension');
const claudeFiles = ['manifest.json', 'icon.png', ...[
  'server.mjs', 'editor.html', ...compilerFiles.map(name => 'wizard/' + name), ...previewFiles.map(name => 'preview/' + name), ...Array.from(skillFiles.keys(), file => 'skills/' + file),
].map(file => 'dist/' + file)];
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
  const files = ['.agents/plugins/marketplace.json', ...[
    'plugin.json', 'mcp.json', '.codex-plugin/plugin.json', '.mcp.json', 'assets/icon.png', 'dist/server.mjs', 'dist/editor.html', ...compilerFiles.map(name => 'dist/wizard/' + name), ...previewFiles.map(name => 'dist/preview/' + name), ...Array.from(skillFiles.keys(), file => 'dist/skills/' + file),
  ].map(file => 'plugins/dmn-workbench/' + file)];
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
