// Bundles the main program and the bridge of the desktop app into dist/.
// Electron itself is not in the bundle: the app runs in it.
import { build } from 'esbuild';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const common = {
  absWorkingDir: here,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  minify: false,
  legalComments: 'none',
  external: ['electron'],
  alias: {
    '@dmn-workbench/host-core': resolve(here, '../host-core/src/index.ts'),
    '@dmn-workbench/host-mcp': resolve(here, '../host-mcp/src/index.ts'),
  },
  logLevel: 'info',
};
await build({ ...common, entryPoints: ['src/main.ts'], outfile: 'dist/main.cjs' });
await build({ ...common, entryPoints: ['src/preload.ts'], outfile: 'dist/preload.cjs' });
// the code view of the pages (CodeMirror), for the browser of the app
await build({ absWorkingDir: here, bundle: true, platform: 'browser', format: 'iife', target: 'chrome120', minify: true, legalComments: 'none', entryPoints: ['page-src/code.js'], outfile: 'pages/code.js', logLevel: 'info' });
// the bridge for an assistant that starts a command (see src/bridge.ts)
await build({ ...common, entryPoints: ['src/bridge.ts'], outfile: 'dist/bridge.cjs' });
