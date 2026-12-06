/**
 * The folder of the open model is the workspace of this host: the tests file, the wizard sidecar, the models that
 * the model imports and the export files are in it. The page reaches them through tools of the server, for the
 * model that it has open. Nothing below or above that folder is read or written.
 */
import { createHash } from 'node:crypto';
import { readFile, realpath, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fail, insideRoot, isExportFile, isModelFile, isSidecarFile, listModels, modelIndex, openWithSystem, readTagged, writeExport, writeTagged } from '@dmn-workbench/host-core';

const folderOf = (modelPath: string) => realpath(dirname(modelPath));
/** The export files that this process wrote: the full path and the hash of the content. */
const exported = new Map<string, string>();

/** The full path of a model in the folder of the open model. `mustExist` false: the path for a new model. */
export async function folderModel(modelPath: string, name: string, mustExist = true) {
  if (/[\\/]/.test(name)) throw fail(400, 'Give the name of a .dmn file in the folder of the open model, without a folder.');
  return insideRoot(await folderOf(modelPath), name, { mustExist, allow: isModelFile, kinds: '.dmn' });
}
export const folderPath = folderOf;

/** The model with its companions, and every model of the folder with its namespace (for imports). */
export async function folderIndex(modelPath: string) {
  const root = await folderOf(modelPath);
  const [files, models] = await Promise.all([listModels(root, { shallow: true }), modelIndex(root, { shallow: true })]);
  return { files, models };
}
export const readFolderFile = async (modelPath: string, name: string) => readTagged(await folderOf(modelPath), name);
export const writeFolderFile = async (modelPath: string, name: string, content: string, etag: string | null) =>
  writeTagged(await folderOf(modelPath), name, content, etag);

/** Only a wizard sidecar can be removed: "undo the creation of the sidecar, then save" needs it. */
export async function removeFolderSidecar(modelPath: string, name: string) {
  if (/[\\/]/.test(name)) throw fail(400, 'Give the name of a file in the folder of the model.');
  const full = await insideRoot(await folderOf(modelPath), name, { allow: isSidecarFile, kinds: '.wizard.yaml' });
  let removed = true;
  try { await unlink(full); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; removed = false; }
  return { path: name, removed };
}

export async function exportFolderFile(modelPath: string, kind: string, content: string) {
  const root = await folderOf(modelPath);
  const written = new Map<string, string>();
  const result = await writeExport(root, basename(modelPath), kind, content, written);
  exported.set(result.fullPath, written.get(result.path)!);
  return result;
}

/** Opens an export file with the program of the computer for it. Only a file that this process wrote, and that did not change since. */
export async function openFolderExport(modelPath: string, name: string) {
  if (/[\\/]/.test(name)) throw fail(400, 'Give the name of a file in the folder of the model.');
  const root = await folderOf(modelPath);
  const full = await insideRoot(root, name, { mustExist: true, allow: isExportFile, kinds: 'export' });
  const known = exported.get(join(root, name));
  if (!known || known !== createHash('sha256').update(await readFile(full)).digest('hex')) throw fail(409, 'This file was not exported by the workbench in this session, or it changed since. Export it again.');
  await openWithSystem(full);
  return { ok: true, path: name };
}
