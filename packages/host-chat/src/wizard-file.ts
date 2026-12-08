/**
 * "Build HTML file" of this host: <name>.wizard.html next to the model, from the saved files.
 * The compiler is the one of the other hosts. The plugin carries it in ./wizard, next to the server.
 */
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOptionsOf, createWizardBuilder, openWithSystem } from '@dmn-workbench/host-core';

const builder = createWizardBuilder([fileURLToPath(new URL('./wizard/compile.mjs', import.meta.url))]);
/** The files that this process built: the full path and the hash of the text that was written. */
const built = new Map<string, string>();
const htmlPath = (model: string) => model.replace(/\.dmn$/i, '') + '.wizard.html';

/** Builds the HTML file of the model. */
export async function buildWizardFile(modelPath: string, input?: { scripts?: unknown; scriptBaseUrl?: unknown; sidecarOverrides?: unknown; target?: unknown }) {
  const options = buildOptionsOf(input);
  // The folder of the model is the whole workspace of this host: an imported model must be in that folder.
  const root = await realpath(dirname(modelPath));
  const hashes = new Map<string, string>();
  const result = await builder.build(root, basename(modelPath), hashes, { shallow: true, ...options });
  if (result.ok && typeof result.path === 'string' && typeof result.fullPath === 'string') built.set(result.fullPath, hashes.get(result.path)!);
  return result;
}

/**
 * For the preview of the Wizard view: the picture files (logo, pictures, icons) that the sidecar names, as data
 * addresses by name. Only picture files next to the model, or in a folder below it. A file that cannot be used is
 * left out: the preview shows its name. The chat app shows a picture from a data address (not from a blob address).
 */
export async function wizardImages(modelPath: string, files: unknown) {
  const root = await realpath(dirname(modelPath));
  return builder.images(root, basename(modelPath), files);
}

/** The text of a built file. Only a file that this process built, and that did not change since. */
export async function builtWizardFile(modelPath: string) {
  const full = htmlPath(await realpath(modelPath));
  const hash = built.get(full);
  const text = hash ? await readFile(full, 'utf8').catch(() => null) : null;
  if (text === null || createHash('sha256').update(text, 'utf8').digest('hex') !== hash) throw new Error('The HTML file was not built in this session, or it changed since. Build it again.');
  // `show`: what the preview shows. For a file with external scripts it is the copy with inline scripts.
  return { full, text, show: builder.inlineCopy(full, text) ?? text };
}

/** Opens the built file in the browser of the user. */
export async function openWizardFile(modelPath: string) {
  const { full } = await builtWizardFile(modelPath);
  await openWithSystem(full);
  return { ok: true, path: basename(full) };
}
