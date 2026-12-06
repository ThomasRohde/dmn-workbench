/**
 * "Build HTML file" of this host: <name>.wizard.html next to the model, from the saved files.
 * The compiler is the one of the other hosts. The plugin carries it in ./wizard, next to the server.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWizardBuilder, openWithSystem, writeReplacing } from '@dmn-workbench/host-core';

const builder = createWizardBuilder([fileURLToPath(new URL('./wizard/compile.mjs', import.meta.url))]);
/** The files that this process built: the full path and the hash of the text that was written. */
const built = new Map<string, string>();
const htmlPath = (model: string) => model.replace(/\.dmn$/i, '') + '.wizard.html';

/**
 * Builds the HTML file of the model. `sidecar` is for the practice copy: its sidecar is part of the plugin and not
 * a file of the user, so it is written next to the copy when it is not there yet.
 */
export async function buildWizardFile(modelPath: string, sidecar?: { path: string; content: string }) {
  // The folder of the model is the whole workspace of this host: an imported model must be in that folder.
  const root = await realpath(dirname(modelPath));
  if (sidecar && !['.wizard.yaml', '.wizard.yml'].some(end => existsSync(htmlPath(modelPath).replace(/\.wizard\.html$/, end)))) {
    await writeReplacing(htmlPath(modelPath).replace(/\.html$/, '.yaml'), sidecar.content);
  }
  const hashes = new Map<string, string>();
  const result = await builder.build(root, basename(modelPath), hashes, { shallow: true });
  if (result.ok && typeof result.path === 'string' && typeof result.fullPath === 'string') built.set(result.fullPath, hashes.get(result.path)!);
  return result;
}

/** Opens the built file in the browser of the user. Only a file that this process built, and that did not change since. */
export async function openWizardFile(modelPath: string) {
  const full = htmlPath(await realpath(modelPath));
  const hash = built.get(full);
  const now = hash && await readFile(full, 'utf8').then(text => createHash('sha256').update(text, 'utf8').digest('hex'), () => null);
  if (!hash || now !== hash) throw new Error('The HTML file was not built in this session, or it changed since. Build it again.');
  await openWithSystem(full);
  return { ok: true, path: basename(full) };
}
