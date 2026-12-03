// Bundles the canvas host and the host core into one file: plugin/extensions/dmn-workbench/extension.mjs
// It also writes extension.json next to it (see the end of this file).
// The Copilot app loads that file. It must work when only the extension folder is present, so it cannot
// import from packages/. The Copilot SDK is not bundled: the Copilot app gives it to the extension.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

await build({
  entryPoints: ['src/extension.ts'],
  outfile: '../../plugin/extensions/dmn-workbench/extension.mjs',
  // The paths in the comments of the built file are from this folder, on every computer.
  absWorkingDir: here,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Not minified: the file is in the repository, and a person must be able to read a change of it.
  minify: false,
  legalComments: 'none',
  alias: { '@dmn-workbench/host-core': resolve(here, '../host-core/src/index.ts') },
  external: ['@microsoft/copilot-sdk', '@microsoft/copilot-sdk/*', '@github/copilot-sdk', '@github/copilot-sdk/*'],
  banner: {
    js: [
      '// DMN Workbench: a GitHub Copilot canvas extension.',
      '//',
      '// This file is built. Do not change it by hand. The source is in packages/host-canvas (the Copilot part)',
      '// and packages/host-core (the server, the file rules and the actions).',
      '// Build: npm run build -w @dmn-workbench/host-canvas',
      '//',
      '// Development without the Copilot app:',
      '//   node plugin/extensions/dmn-workbench/extension.mjs --dev --port 5173 [--root <workspace folder>] [--watch poll]',
      '//   then open http://127.0.0.1:5173/ .',
    ].join('\n'),
  },
  logLevel: 'info',
});

// extension.json: the declaration of the canvas, for a start of the extension on demand. It is made from the
// same source as the canvas that extension.mjs registers (src/declaration.ts), so the two cannot differ.
const declaration = await build({
  entryPoints: ['src/declaration.ts'],
  absWorkingDir: here,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  write: false,
  alias: { '@dmn-workbench/host-core': resolve(here, '../host-core/src/index.ts') },
  logLevel: 'silent',
});
const { extensionManifest } = await import('data:text/javascript;base64,' + Buffer.from(declaration.outputFiles[0].text).toString('base64'));
const manifestFile = resolve(here, '../../plugin/extensions/dmn-workbench/extension.json');
writeFileSync(manifestFile, JSON.stringify(extensionManifest, null, 2) + '\n');
console.log('  ' + manifestFile);
