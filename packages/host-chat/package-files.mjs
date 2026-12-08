// The files of the installable Codex plugin, as paths in the plugin folder.
// The build copies them into each place where the plugin is (the release ZIP and the folder codex-plugin of the
// repository). The check of a Codex catalog (scripts/check-codex-marketplace.mjs) asks for each of them.
import { readdir } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../../', import.meta.url));

/** The manifests and the icon. `plugin.json` and `mcp.json` are the portable package, the rest is for older Codex desktop versions. */
export const manifestFiles = ['plugin.json', 'mcp.json', '.codex-plugin/plugin.json', '.mcp.json', 'assets/icon.png'];
/** The wizard compiler that "Build HTML file" runs in the server. */
export const compilerFiles = ['compile.mjs', 'assets.json'];
/** The stand-in host page that shows a built wizard in the browser of the user. */
export const previewFiles = ['preview.html', 'preview.css', 'preview.js'];

/** The shared skill guides: the file in the plugin (for example `feel/SKILL.md`) and its source. The MCP edition of a guide replaces the canvas edition. */
export async function skillSources(root = repository) {
  const found = new Map();
  for (const place of ['plugin/skills', 'packages/host-mcp/skills']) {
    const folder = resolve(root, place);
    for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const source = resolve(entry.parentPath, entry.name);
      found.set(relative(folder, source).split(sep).join('/'), source);
    }
  }
  return found;
}

/** The files that the server reads when it runs, next to `server.mjs`. */
export async function runtimeFiles(root = repository) {
  return ['server.mjs', 'editor.html', ...compilerFiles.map(name => 'wizard/' + name), ...previewFiles.map(name => 'preview/' + name),
    ...Array.from((await skillSources(root)).keys(), file => 'skills/' + file)];
}

/** Every file of the installable plugin. */
export async function pluginFiles(root = repository) {
  return [...manifestFiles, ...(await runtimeFiles(root)).map(file => 'dist/' + file)];
}
