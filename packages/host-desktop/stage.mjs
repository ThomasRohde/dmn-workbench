// Puts the files that the installed app needs next to its program into staged/workbench:
// the built page (ui), the wizard compiler, the skills and the icon. electron-builder copies that folder.
// Run "npm run build" first: the page and the compiler are built files.
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const extension = join(repo, 'plugin', 'extensions', 'dmn-workbench');
const out = join(here, 'staged', 'workbench');

for (const needed of [join(extension, 'ui', 'app.js'), join(extension, 'wizard', 'compile.mjs'), join(here, 'dist', 'main.cjs'), join(here, 'dist', 'bridge.cjs')]) {
  await stat(needed).catch(() => { console.error(`Missing: ${needed}\nRun "npm run build" first.`); process.exit(1); });
}
await rm(join(here, 'staged'), { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(extension, 'ui'), join(out, 'ui'), { recursive: true });
await cp(join(extension, 'wizard'), join(out, 'wizard'), { recursive: true });
// The skills of the plugin, and over them the edition of dmn-workbench for an MCP client.
await cp(join(repo, 'plugin', 'skills'), join(out, 'skills'), { recursive: true });
await cp(join(repo, 'packages', 'host-mcp', 'skills'), join(out, 'skills'), { recursive: true, force: true });
await cp(join(here, 'build', 'icon.png'), join(out, 'icon.png'));
await cp(join(repo, 'LICENSE'), join(here, 'staged', 'LICENSE.txt'));
console.log('Staged: ' + out);
