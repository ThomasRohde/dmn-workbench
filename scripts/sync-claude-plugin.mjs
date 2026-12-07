// Makes the skills of the Claude plugin (claude-plugin/skills) from the shared skills.
// The Claude plugin has no canvas: it takes the guide "dmn-workbench" in its MCP edition (packages/host-mcp/skills),
// as the chat hosts do. The folder is committed, because Claude reads a plugin from the repository.
// Run: node scripts/sync-claude-plugin.mjs          (writes the folder)
//      node scripts/sync-claude-plugin.mjs --check  (fails when the folder is not the copy of the sources)
import { cp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(root, 'claude-plugin/skills');
const sources = ['plugin/skills', 'packages/host-mcp/skills'].map(place => resolve(root, place));

async function files(folder) {
  const found = new Map();
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile()) continue;
    const full = resolve(entry.parentPath, entry.name);
    found.set(relative(folder, full).split(sep).join('/'), full);
  }
  return found;
}
// a later source replaces a file of an earlier one
const wanted = new Map();
for (const source of sources) for (const [name, full] of await files(source)) wanted.set(name, full);

if (process.argv.includes('--check')) {
  const have = await files(target);
  const wrong = [];
  for (const [name, full] of wanted) {
    if (!have.has(name)) wrong.push(name + ' (missing)');
    else if (!(await readFile(full)).equals(await readFile(have.get(name)))) wrong.push(name + ' (different)');
  }
  for (const name of have.keys()) if (!wanted.has(name)) wrong.push(name + ' (not in the sources)');
  if (wrong.length) {
    console.error('claude-plugin/skills is not the copy of the shared skills. Run: node scripts/sync-claude-plugin.mjs');
    for (const line of wrong) console.error('  ' + line);
    process.exit(1);
  }
  console.log(`claude-plugin/skills is the copy of the shared skills (${wanted.size} files).`);
} else {
  await rm(target, { recursive: true, force: true });
  for (const [name, full] of wanted) {
    await mkdir(resolve(target, name, '..'), { recursive: true });
    await cp(full, resolve(target, name));
  }
  console.log(`Wrote ${wanted.size} files to claude-plugin/skills.`);
}
