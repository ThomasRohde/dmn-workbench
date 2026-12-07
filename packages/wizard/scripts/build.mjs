// Builds dist/ so that plain Node (the CLI, the workbench extension) can use the wizard without TypeScript:
//   dist/assets.json   the engine script and the wizard script that go into every HTML file
//   dist/compile.mjs   the compiler (validateWizard, compileWizard) for Node
//   dist/cli.mjs       the command dmn-wizard. It loads compile.mjs from its own folder
//   dist/index.mjs     the browser-safe API (validator, runtime, renderer) as one ES module
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const engineEntry = resolve(root, '../engine/src/index.ts');
const alias = { '@dmn-workbench/engine': engineEntry };

export async function buildWizardPackage({ quiet = false } = {}) {
  mkdirSync(dist, { recursive: true });
  const iife = async (entry, globalName) => {
    const out = await build({ entryPoints: [entry], bundle: true, format: 'iife', target: 'es2020', minify: true, write: false, legalComments: 'none', ...(globalName ? { globalName } : {}) });
    return out.outputFiles[0].text;
  };
  const assets = { engineIife: await iife(engineEntry, 'DmnEngine'), runtimeJs: await iife(resolve(root, 'src/standalone.ts')) };
  writeFileSync(resolve(dist, 'assets.json'), JSON.stringify(assets));
  await build({ entryPoints: [resolve(root, 'src/compile.ts')], outfile: resolve(dist, 'compile.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', external: ['esbuild'], alias, banner: { js: "import { createRequire as __wzCreateRequire } from 'node:module'; const require = __wzCreateRequire(import.meta.url);" }, legalComments: 'none', logLevel: 'warning' });
  // The command uses the compiler file next to it, so the compiler is on disk once.
  const compilerNextToIt = { name: 'compiler-next-to-it', setup(b) { b.onResolve({ filter: /^\.\/compile$/ }, () => ({ path: './compile.mjs', external: true })); } };
  await build({ entryPoints: [resolve(root, 'src/cli-main.ts')], outfile: resolve(dist, 'cli.mjs'), bundle: true, format: 'esm', platform: 'node', target: 'node18', plugins: [compilerNextToIt], banner: { js: '#!/usr/bin/env node' }, legalComments: 'none', logLevel: 'warning' });
  await build({ entryPoints: [resolve(root, 'src/index.ts')], outfile: resolve(dist, 'index.mjs'), bundle: true, format: 'esm', target: 'es2020', alias, legalComments: 'none', logLevel: 'warning' });
  if (!quiet) {
    const kb = (s) => `${Math.round(s.length / 1024)} KB`;
    console.log(`Built dist/: engine script ${kb(assets.engineIife)}, wizard script ${kb(assets.runtimeJs)}, compile.mjs, cli.mjs, index.mjs`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildWizardPackage();
