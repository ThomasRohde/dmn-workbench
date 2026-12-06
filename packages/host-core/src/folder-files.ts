/**
 * The files of one folder for a host that has no workspace: the folder of the open model is the workspace.
 * A read gives a tag of the content (its hash). A write gives the tag back, and the file is replaced only when
 * it still has that content. So a change by another program is never lost without a message.
 */
import { createHash } from 'node:crypto';
import { readFile, stat, unlink } from 'node:fs/promises';
import { fail, insideRoot, writeNew, writeReplacing, type HttpError, type InsideRootOptions } from './files';

export const MAX_TEXT_BYTES = 4_000_000;
export const fileTag = (content: string | Uint8Array) => createHash('sha256').update(content).digest('hex');

/** A file name of the folder itself: a host without a workspace does not go into the folders below it. */
function nameOnly(path: unknown): string {
  if (typeof path !== 'string' || !path || /[\\/]/.test(path)) throw fail(400, 'Give the name of a file in the folder of the model.');
  return path;
}

/** The text of a file with its tag. `null` when the file is not there. */
export async function readTagged(root: string, name: unknown, options: InsideRootOptions = {}): Promise<{ path: string; content: string; etag: string } | null> {
  let full: string;
  try { full = await insideRoot(root, nameOnly(name), { ...options, mustExist: true }); }
  catch (error) { if ((error as HttpError).status === 404) return null; throw error; }
  const info = await stat(full);
  if (!info.isFile() || info.size > MAX_TEXT_BYTES) throw fail(413, 'The file must be a normal file of at most 4 MB.');
  const bytes = await readFile(full);
  return { path: name as string, content: bytes.toString('utf8'), etag: fileTag(bytes) };
}

/** One change at a time for each file of this process: two writes with the same tag must not both pass the check. */
const queues = new Map<string, Promise<unknown>>();
function oneAtATime<T>(full: string, task: () => Promise<T>): Promise<T> {
  const mine = (queues.get(full) ?? Promise.resolve()).then(task, task);
  const settled = mine.catch(() => {});
  queues.set(full, settled);
  void settled.then(() => { if (queues.get(full) === settled) queues.delete(full); });
  return mine;
}
const changed = (name: unknown) => fail(409, `"${name}" changed on disk. Your changes are still open. Nothing was written to this file.`);
const current = (full: string) => readFile(full).catch(error => { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; });

/**
 * Writes a text file. `expected` is the tag from the last read or write. `null` means: the file must be new.
 * An error with the status 409 says that the file on disk is not the one that the caller knows.
 */
export async function writeTagged(root: string, name: unknown, content: unknown, expected: string | null, options: InsideRootOptions = {}): Promise<{ path: string; etag: string }> {
  if (typeof content !== 'string') throw fail(400, 'The content is missing.');
  if (Buffer.byteLength(content) > MAX_TEXT_BYTES) throw fail(413, 'The file is larger than 4 MB.');
  const full = await insideRoot(root, nameOnly(name), options);
  await oneAtATime(full, async () => {
    if (expected === null) return writeNew(full, content);
    const now = await current(full);
    if (now === null || fileTag(now) !== expected) throw changed(name);
    await writeReplacing(full, content);
  });
  return { path: name as string, etag: fileTag(content) };
}

/**
 * Removes a file. `expected` is the tag from the last read or write: a file that another program changed since is
 * not removed (status 409). `null`: the caller does not know the file, and only a file that is not there passes.
 */
export async function removeTagged(root: string, name: unknown, expected: string | null, options: InsideRootOptions = {}): Promise<{ path: string; removed: boolean }> {
  const full = await insideRoot(root, nameOnly(name), options);
  const removed = await oneAtATime(full, async () => {
    const now = await current(full);
    if (now === null) return false;
    if (expected === null || fileTag(now) !== expected) throw changed(name);
    await unlink(full);
    return true;
  });
  return { path: name as string, removed };
}
