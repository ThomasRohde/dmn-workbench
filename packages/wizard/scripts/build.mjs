// Builds dist/ so that plain Node (the CLI, the workbench extension) can use the wizard without TypeScript:
//   dist/assets.json   the engine script and the wizard script that go into every HTML file
//   dist/decide.mjs    the decision script that goes into the skill of an APM package
//   dist/batch.mjs     the batch runner of a batch export (--target batch)
//   dist/python-runtime.py  the FEEL runtime in Python of --target python and --target excel (a copy of
//                      src/decision/python/runtime.py)
//   dist/compile.mjs   the compiler (validateWizard, compileWizard, buildDecisionPackage) for Node
//   dist/cli.mjs       the command dmn-wizard. It loads compile.mjs from its own folder
//   dist/runtime.mjs   the public runtime of @trohde/dmn (createDecider), browser-safe
//   dist/index.mjs     the browser-safe API (validator, runtime, renderer) as one ES module
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const engineEntry = resolve(root, '../engine/src/index.ts');
const alias = { '@dmn-workbench/engine': engineEntry };

/**
 * The files of dist/ that the compiler needs next to it. The npm package and the extension copy all of them.
 * A new file of dist/ that a target needs goes here, and the copies follow.
 */
export const COMPILER_FILES = ['compile.mjs', 'cli.mjs', 'assets.json', 'decide.mjs', 'runtime.mjs', 'batch.mjs', 'python-runtime.py'];
/**
 * The files of dist/ in the npm package: the compiler, with the public runtime (`@trohde/dmn/runtime`, since 1.19),
 * which the JavaScript package of `--target js` holds too (since 1.20).
 */
export const PACKAGE_FILES = [...COMPILER_FILES];

/**
 * The scripts that go into a built output (one per runtime) and their bundle options. This is the one place for
 * these options: the build of dist/ uses them, and so does the compiler when it runs from the sources (tests).
 * - `engineIife`, `runtimeJs`: the engine and the wizard, in every wizard. In dist/assets.json.
 * - `decideJs`: the decision script of an APM package. In dist/decide.mjs.
 * - `moduleJs`: the public runtime (`createDecider`), browser-safe (no Node). In dist/runtime.mjs: `@trohde/dmn/runtime`
 *   and the runtime of the JavaScript package of `--target js`. The names stay readable for a debugger.
 * - `batchJs`: the batch runner of `--target batch`. In dist/batch.mjs.
 */
export const RUNTIMES = {
  engineIife: { entry: engineEntry, options: { format: 'iife', target: 'es2020', globalName: 'DmnEngine' } },
  runtimeJs: { entry: resolve(root, 'src/standalone.ts'), options: { format: 'iife', target: 'es2020' } },
  decideJs: { entry: resolve(root, 'src/decision/script-main.ts'), options: { format: 'esm', platform: 'node', target: 'node18', alias } },
  moduleJs: { entry: resolve(root, 'src/decision/public-runtime.ts'), options: { format: 'esm', platform: 'neutral', target: 'es2020', minify: false, minifyWhitespace: true, alias } },
  batchJs: { entry: resolve(root, 'src/decision/batch-main.ts'), options: { format: 'esm', platform: 'node', target: 'node18', alias } },
};

/** Bundles one script of `RUNTIMES` from the sources and gives its text. */
export async function bundleRuntime(name) {
  const runtime = RUNTIMES[name];
  if (!runtime) throw new Error(`There is no runtime script "${name}".`);
  const out = await build({ entryPoints: [runtime.entry], bundle: true, minify: true, write: false, legalComments: 'none', ...runtime.options });
  return out.outputFiles[0].text;
}

export async function buildWizardPackage({ quiet = false } = {}) {
  mkdirSync(dist, { recursive: true });
  // One file per runtime: a file stays well below the 1 000 000 bytes that the Copilot app takes for one file of an
  // extension (see host-canvas/test/extension-files.test.ts), also when a target adds a runtime.
  const assets = { engineIife: await bundleRuntime('engineIife'), runtimeJs: await bundleRuntime('runtimeJs') };
  const decideJs = await bundleRuntime('decideJs');
  writeFileSync(resolve(dist, 'assets.json'), JSON.stringify(assets));
  writeFileSync(resolve(dist, 'decide.mjs'), decideJs);
  writeFileSync(resolve(dist, 'batch.mjs'), await bundleRuntime('batchJs'));
  copyFileSync(resolve(root, 'src/decision/python/runtime.py'), resolve(dist, 'python-runtime.py'));
  // No spaces and line breaks of the sources: the file stays well below the 1 000 000 bytes that the Copilot app
  // takes for one file of an extension (see host-canvas/test/extension-files.test.ts). The names stay readable.
  await build({ entryPoints: [resolve(root, 'src/compile.ts')], outfile: resolve(dist, 'compile.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', minifyWhitespace: true, external: ['esbuild'], alias, banner: { js: "import { createRequire as __wzCreateRequire } from 'node:module'; const require = __wzCreateRequire(import.meta.url);" }, legalComments: 'none', logLevel: 'warning' });
  // The command uses the compiler file next to it, so the compiler is on disk once.
  const compilerNextToIt = { name: 'compiler-next-to-it', setup(b) { b.onResolve({ filter: /^\.\/compile$/ }, () => ({ path: './compile.mjs', external: true })); } };
  await build({ entryPoints: [resolve(root, 'src/cli-main.ts')], outfile: resolve(dist, 'cli.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', plugins: [compilerNextToIt], banner: { js: '#!/usr/bin/env node' }, legalComments: 'none', logLevel: 'warning' });
  // The public runtime: browser-safe (no Node), so the platform is neutral.
  writeFileSync(resolve(dist, 'runtime.mjs'), await bundleRuntime('moduleJs'));
  await build({ entryPoints: [resolve(root, 'src/index.ts')], outfile: resolve(dist, 'index.mjs'), bundle: true, format: 'esm', target: 'es2020', alias, legalComments: 'none', logLevel: 'warning' });
  if (!quiet) {
    const kb = (s) => `${Math.round(s.length / 1024)} KB`;
    console.log(`Built dist/: engine script ${kb(assets.engineIife)}, wizard script ${kb(assets.runtimeJs)}, decision script ${kb(decideJs)}, batch.mjs, python-runtime.py, compile.mjs, cli.mjs, runtime.mjs, index.mjs`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildWizardPackage();
