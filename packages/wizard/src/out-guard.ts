/**
 * Guards for the files that a build or a test run writes (Node only, since @trohde/dmn 1.27.2). A write must never
 * replace a file that the command reads, or a file of the model (its tests, sidecar or service file). A build finds
 * each problem of a place before it writes the first file, so that a build that fails leaves no file half new.
 * A review of 12 December 2026 found that `-o` with the name of the model replaced the model.
 */
import { existsSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { findImportedFiles, readModelText } from './model-files';

/** The names of the files of a model: no build and no report writes a file with such a name. */
const MODEL_FILE = /\.(dmn|tests\.ya?ml|wizard\.ya?ml|service\.ya?ml)$/i;

/** Whether a path has the name of a file of a model (.dmn, .tests.yaml, .wizard.yaml or .service.yaml, or .yml). */
export const isModelFileName = (path: string): boolean => MODEL_FILE.test(basename(path));

/** The files next to a model that belong to it and exist: its tests, its sidecar and its service file. */
export function companionFiles(dmnPath: string): string[] {
  const base = dmnPath.replace(/\.(dmn|xml)$/i, '');
  return ['tests', 'wizard', 'service'].flatMap((kind) => [`${base}.${kind}.yaml`, `${base}.${kind}.yml`]).filter((p) => existsSync(p));
}

/** The files that a command reads for a model: the model, the models that it imports and its companion files. */
export function modelInputs(dmnPath: string): string[] {
  const out = [dmnPath, ...companionFiles(dmnPath)];
  try {
    out.push(...findImportedFiles(readModelText(dmnPath), dmnPath).map((f) => f.path));
  } catch {
    // a model that cannot be read: the command says so itself
  }
  return out;
}

const realPath = (path: string): string => {
  try {
    return realpathSync.native(path);
  } catch {
    return resolve(path);
  }
};

/** Whether two paths are the same file on the disk: also another case, a link or a relative path of it. */
export function sameFile(a: string, b: string): boolean {
  try {
    const x = statSync(a, { bigint: true });
    const y = statSync(b, { bigint: true });
    if (x.ino !== 0n || y.ino !== 0n) return x.dev === y.dev && x.ino === y.ino;
  } catch {
    return false;
  }
  // a file system with no file numbers: compare the real paths
  const [p, q] = [realPath(a), realPath(b)];
  return process.platform === 'win32' || process.platform === 'darwin' ? p.toLowerCase() === q.toLowerCase() : p === q;
}

/** Whether `inner` is the folder `outer` or a file or folder in it. */
function isInside(inner: string, outer: string): boolean {
  const rel = relative(realPath(outer), realPath(inner));
  return rel === '' || (!/^\.\.([\\/]|$)/.test(rel) && !isAbsolute(rel));
}

/**
 * The problem when a command would write over a file that it reads: a path of `writes` that is one of `reads`, or a
 * folder of `removes` that holds one. Gives the message, or nothing.
 */
export function overwriteProblem(writes: string[], reads: string[], removes: string[] = []): string | undefined {
  const read = [...new Set(reads.filter((p) => !!p && existsSync(p)).map((p) => resolve(p)))];
  for (const w of writes) {
    const same = read.find((r) => sameFile(w, r));
    if (same) return `${resolve(w) === same ? `The output "${same}" is` : `The output "${resolve(w)}" is the file "${same}",`} a file that the command reads. It would be lost. Give another path for the output.`;
  }
  for (const d of removes) {
    const held = existsSync(d) ? read.find((r) => isInside(r, d)) : undefined;
    if (held) return `The build replaces the folder "${resolve(d)}", which holds "${held}", a file that the command reads. Build from the model outside this folder, or give another output folder.`;
  }
  return undefined;
}

/**
 * The problem of a place for a file, before anything is written: the place is a folder, or a folder on the way to it
 * is a file. Gives the message, or nothing.
 */
export function placeProblem(path: string): string | undefined {
  const full = resolve(path);
  if (existsSync(full) && statSync(full).isDirectory()) return `"${full}" is a folder, but the build writes a file there. Move the folder, or give another output path.`;
  for (let at = dirname(full); dirname(at) !== at; at = dirname(at)) {
    if (!existsSync(at)) continue;
    if (!statSync(at).isDirectory()) return `"${at}" is a file, but the build needs a folder there for "${full}". Move the file, or give another output path.`;
    break;
  }
  return undefined;
}
