// Bundles the workbench UI into the extension folder: .github/extensions/dmn-workbench/ui
//   node build.mjs                 real engine if packages/engine/src/index.ts exists, else the stub
//   node build.mjs --engine=stub   force the stub engine (src/engine-stub.ts)
//   node build.mjs --watch         rebuild on change
import { build, context } from 'esbuild';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../.github/extensions/dmn-workbench/ui');
const args = process.argv.slice(2);
const wanted = args.find(a => a.startsWith('--engine='))?.split('=')[1];
const realEntry = resolve(here, '../engine/src/index.ts');
const engine = wanted ?? (existsSync(realEntry) ? 'real' : 'stub');
if (engine === 'real' && !existsSync(realEntry)) throw new Error('packages/engine/src/index.ts does not exist. Use --engine=stub.');

const options = {
  entryPoints: [resolve(here, 'src/main.tsx')],
  outfile: resolve(out, 'app.js'),
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: !args.includes('--watch'),
  sourcemap: args.includes('--watch') ? 'inline' : false,
  jsx: 'automatic',
  jsxImportSource: 'preact',
  legalComments: 'none',
  external: ['*.otf'],
  alias: { '@dmn-workbench/engine': engine === 'real' ? realEntry : resolve(here, 'src/engine-stub.ts') },
  define: { __ENGINE__: JSON.stringify(engine) },
  logLevel: 'info',
};

await mkdir(out, { recursive: true });
await copyFile(resolve(here, 'src/index.html'), resolve(out, 'index.html'));
if (args.includes('--watch')) {
  const ctx = await context(options);
  await ctx.watch();
  console.log(`Watching. Engine: ${engine}.`);
} else {
  await build(options);
  const kb = n => Math.round(n / 1024) + ' KB';
  console.log(`Built with the ${engine} engine: app.js ${kb((await stat(resolve(out, 'app.js'))).size)}, app.css ${kb((await stat(resolve(out, 'app.css'))).size)}`);
}
