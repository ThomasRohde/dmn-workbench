// Builds dist/ so that plain Node (the CLI, the workbench extension) can use the wizard without TypeScript:
//   dist/assets.json   the engine script and the wizard script that go into every HTML file
//   dist/decide.mjs    the decision script that goes into the skill of an APM package
//   dist/batch.mjs     the batch runner of a batch export (--target batch)
//   dist/python-runtime.py  the FEEL runtime in Python of --target python and --target excel (a copy of
//                      src/decision/python/runtime.py)
//   dist/compile.mjs   the compiler (validateWizard, compileWizard, buildDecisionPackage) for Node
//   dist/cli.mjs       the command dmn. It loads compile.mjs from its own folder
//   dist/runtime.mjs   the public runtime of @trohde/dmn (createDecider), browser-safe
//   dist/index.mjs     the browser-safe API (validator, runtime, renderer) as one ES module
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultDist = resolve(root, 'dist');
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

/**
 * An esbuild plugin that gives the built files another version: `WIZARD_VERSION` (src/version.ts) and
 * `ENGINE_VERSION` (the engine). The npm package @trohde/dmn has its own version since 1.26.2, so its files name
 * that version, and the files of the workbench name the version of the workbench. Each file must have its constant
 * one time, or the build stops: a moved constant must not give a package with the wrong version.
 */
export function versionPlugin(version) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`"${version}" is not a version.`);
  const files = [
    { filter: /[\\/]wizard[\\/]src[\\/]version\.ts$/, name: 'WIZARD_VERSION' },
    { filter: /[\\/]engine[\\/]src[\\/]index\.ts$/, name: 'ENGINE_VERSION' },
  ];
  return {
    name: 'version',
    setup(b) {
      for (const { filter, name } of files) {
        b.onLoad({ filter }, ({ path }) => {
          const text = readFileSync(path, 'utf8');
          const constant = new RegExp(`(export const ${name} = )'[^']*'`, 'g');
          const found = text.match(constant)?.length ?? 0;
          if (found !== 1) throw new Error(`${path} must have "export const ${name} = '…'" one time (found ${found}).`);
          return { contents: text.replace(constant, `$1${JSON.stringify(version)}`), loader: 'ts' };
        });
      }
    },
  };
}

/** Bundles one script of `RUNTIMES` from the sources and gives its text. With `version`, the script has that version. */
export async function bundleRuntime(name, { version } = {}) {
  const runtime = RUNTIMES[name];
  if (!runtime) throw new Error(`There is no runtime script "${name}".`);
  const plugins = version ? [versionPlugin(version)] : [];
  const out = await build({ entryPoints: [runtime.entry], bundle: true, minify: true, write: false, legalComments: 'none', plugins, ...runtime.options });
  return out.outputFiles[0].text;
}

/**
 * Builds dist/. With `outDir` and `version` (the npm package @trohde/dmn): builds only `PACKAGE_FILES`, in that
 * folder, with that version in each file.
 */
export async function buildWizardPackage({ quiet = false, outDir, version } = {}) {
  const dist = outDir ?? defaultDist;
  const plugins = version ? [versionPlugin(version)] : [];
  const bundle = (name) => bundleRuntime(name, { version });
  mkdirSync(dist, { recursive: true });
  // One file per runtime: a file stays well below the 1 000 000 bytes that the Copilot app takes for one file of an
  // extension (see host-canvas/test/extension-files.test.ts), also when a target adds a runtime.
  const assets = { engineIife: await bundle('engineIife'), runtimeJs: await bundle('runtimeJs') };
  const decideJs = await bundle('decideJs');
  writeFileSync(resolve(dist, 'assets.json'), JSON.stringify(assets));
  writeFileSync(resolve(dist, 'decide.mjs'), decideJs);
  writeFileSync(resolve(dist, 'batch.mjs'), await bundle('batchJs'));
  copyFileSync(resolve(root, 'src/decision/python/runtime.py'), resolve(dist, 'python-runtime.py'));
  // No spaces and line breaks of the sources, and shorter forms of the code (minifySyntax, since 1.27.2: about 30 KB
  // less): the file stays well below the 1 000 000 bytes that the Copilot app takes for one file of an extension (see
  // host-canvas/test/extension-files.test.ts). The names stay readable.
  await build({ entryPoints: [resolve(root, 'src/compile.ts')], outfile: resolve(dist, 'compile.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', minifyWhitespace: true, minifySyntax: true, external: ['esbuild'], alias, plugins, banner: { js: "import { createRequire as __wzCreateRequire } from 'node:module'; const require = __wzCreateRequire(import.meta.url);" }, legalComments: 'none', logLevel: 'warning' });
  // The command uses the compiler file next to it, so the compiler is on disk once.
  const compilerNextToIt = { name: 'compiler-next-to-it', setup(b) { b.onResolve({ filter: /^\.\/compile$/ }, () => ({ path: './compile.mjs', external: true })); } };
  await build({ entryPoints: [resolve(root, 'src/cli-main.ts')], outfile: resolve(dist, 'cli.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', plugins: [compilerNextToIt, ...plugins], banner: { js: '#!/usr/bin/env node' }, legalComments: 'none', logLevel: 'warning' });
  // The public runtime: browser-safe (no Node), so the platform is neutral.
  writeFileSync(resolve(dist, 'runtime.mjs'), await bundle('moduleJs'));
  // the browser-safe API of this package, not a file of the npm package
  if (!outDir) await build({ entryPoints: [resolve(root, 'src/index.ts')], outfile: resolve(dist, 'index.mjs'), bundle: true, format: 'esm', target: 'es2020', alias, legalComments: 'none', logLevel: 'warning' });
  if (!quiet) {
    const kb = (s) => `${Math.round(s.length / 1024)} KB`;
    console.log(`Built dist/: engine script ${kb(assets.engineIife)}, wizard script ${kb(assets.runtimeJs)}, decision script ${kb(decideJs)}, batch.mjs, python-runtime.py, compile.mjs, cli.mjs, runtime.mjs, index.mjs`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildWizardPackage();
