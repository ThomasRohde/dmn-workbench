// Bundles the workbench UI into the extension folder: plugin/extensions/dmn-workbench/ui
//   node build.mjs                 real engine if packages/engine/src/index.ts exists, else the stub
//   node build.mjs --engine=stub   force the stub engine (src/engine-stub.ts)
//   node build.mjs --watch         rebuild on change
//
// It also makes the extension folder self-contained for wizards:
//   ui/wizard-frame.html + .js     the page inside the preview frame of the Wizard view (the wizard renderer)
//   ui/preview.html + .js + .css   the preview of a built wizard in a stand-in host page (packages/preview)
//   wizard/compile.mjs + cli.mjs + assets.json + decide.mjs   the wizard compiler that "Build HTML file" runs in
//                                  the extension process (COMPILER_FILES of packages/wizard/scripts/build.mjs).
//                                  They are built by that script and copied here, so the extension works when only
//                                  plugin/extensions/dmn-workbench is present.
import { build, context } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const extension = resolve(here, '../../plugin/extensions/dmn-workbench');
const out = resolve(extension, 'ui');
const args = process.argv.slice(2);
const wanted = args.find(a => a.startsWith('--engine='))?.split('=')[1];
const realEntry = resolve(here, '../engine/src/index.ts');
const engine = wanted ?? (existsSync(realEntry) ? 'real' : 'stub');
if (engine === 'real' && !existsSync(realEntry)) throw new Error('packages/engine/src/index.ts does not exist. Use --engine=stub.');
const watch = args.includes('--watch');

const shared = {
  bundle: true,
  target: 'es2022',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  legalComments: 'none',
  // dockview: the file that carries its styles (the module build has no styles)
  alias: { '@dmn-workbench/engine': engine === 'real' ? realEntry : resolve(here, 'src/engine-stub.ts'), 'dockview-core': resolve(here, '../../node_modules/dockview-core/dist/dockview-core.js') },
  define: { __ENGINE__: JSON.stringify(engine) },
  logLevel: 'info',
};
// The Copilot app installs an extension from GitHub only when each file is smaller than 1 000 000 bytes. One file
// with the page and all libraries is larger. So the libraries go into files of their own: the "lib" entry
// points import the libraries, and esbuild puts the code that the page and a lib entry both use into a shared
// file (lib-<hash>.js). app.js imports those files. The output of the lib entries themselves is not used.
const LIB_ENTRIES = ['lib-editor', 'lib-engine', 'lib-other', 'lib-layout', 'lib-wizard', 'lib-tools'];
const app = {
  ...shared,
  define: { ...shared.define, __BASKET_LESSON__: JSON.stringify((await readFile(resolve(here, 'samples/basket-check.dmn'), 'utf8')).replace(/\r\n?/g, '\n')) },
  entryPoints: { app: resolve(here, 'src/main.tsx'), ...Object.fromEntries(LIB_ENTRIES.map(name => [name, resolve(here, `src/${name}.ts`)])) },
  outdir: out,
  entryNames: '[name]',
  chunkNames: 'lib-[hash]',
  splitting: true,
  format: 'esm',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  external: ['*.otf'],
};
// The preview frame gets the wizard renderer only. The engine is handed in by the workbench page.
const frame = {
  ...shared,
  entryPoints: [resolve(here, 'src/wizard-frame.ts')],
  outfile: resolve(out, 'wizard-frame.js'),
  format: 'iife',
};

// The preview page of a built wizard: one script with no libraries.
const previewDir = resolve(here, '../preview/src');
const preview = {
  ...shared,
  entryPoints: [resolve(previewDir, 'preview.ts')],
  outfile: resolve(out, 'preview.js'),
  format: 'iife',
};
const copyPreview = async () => { for (const name of ['preview.html', 'preview.css']) await copyFile(resolve(previewDir, name), resolve(out, name)); };

await mkdir(out, { recursive: true });
await copyPreview();
await copyFile(resolve(here, 'src/index.html'), resolve(out, 'index.html'));
await copyFile(resolve(here, 'src/wizard-frame.html'), resolve(out, 'wizard-frame.html'));
await copyFile(resolve(here, 'src/popout.html'), resolve(out, 'popout.html'));

/** Build the wizard package and copy its compiler into the extension folder. */
async function copyCompiler() {
  const script = resolve(here, '../wizard/scripts/build.mjs');
  if (!existsSync(script)) { console.warn('packages/wizard is not here: the wizard compiler in the extension folder stays as it is.'); return; }
  const { COMPILER_FILES, buildWizardPackage } = await import(pathToFileURL(script).href);
  await buildWizardPackage({ quiet: true });
  const target = resolve(extension, 'wizard');
  await mkdir(target, { recursive: true });
  // cli.mjs is the command dmn: `node <this folder>/cli.mjs build model.dmn` works from the installed extension too.
  for (const name of COMPILER_FILES) await copyFile(resolve(here, '../wizard/dist', name), resolve(target, name));
}

if (watch) {
  for (const options of [app, frame, preview]) await (await context(options)).watch();
  await copyCompiler();
  console.log(`Watching. Engine: ${engine}.`);
} else {
  // the shared files have a hash in their name: take the old ones away
  for (const name of await readdir(out)) if (/^lib-.*\.(js|css)$/.test(name)) await rm(resolve(out, name));
  await build(app);
  for (const name of LIB_ENTRIES) for (const end of ['.js', '.css']) await rm(resolve(out, name + end), { force: true });
  await build(frame);
  await build(preview);
  await copyCompiler();
  const kb = async name => Math.round((await stat(resolve(extension, name))).size / 1024) + ' KB';
  const libs = (await readdir(out)).filter(name => /^lib-.*\.js$/.test(name));
  console.log(`Built with the ${engine} engine: app.js ${await kb('ui/app.js')}, ${(await Promise.all(libs.map(async name => `${name} ${await kb('ui/' + name)}`))).join(', ')}, app.css ${await kb('ui/app.css')}, wizard-frame.js ${await kb('ui/wizard-frame.js')}, wizard compiler ${await kb('wizard/compile.mjs')} + ${await kb('wizard/assets.json')} + ${await kb('wizard/decide.mjs')}`);
}
