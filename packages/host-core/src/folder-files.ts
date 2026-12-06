/**
 * The files of one folder for a host that has no workspace: the folder of the open model is the workspace.
 * A read gives a tag of the content (its hash). A write gives the tag back, and the file is replaced only when
 * it still has that content. So a change by another program is never lost without a message.
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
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

/**
 * Writes a text file. `expected` is the tag from the last read or write. `null` means: the file must be new.
 * An error with the status 409 says that the file on disk is not the one that the caller knows.
 */
export async function writeTagged(root: string, name: unknown, content: unknown, expected: string | null, options: InsideRootOptions = {}): Promise<{ path: string; etag: string }> {
  if (typeof content !== 'string') throw fail(400, 'The content is missing.');
  if (Buffer.byteLength(content) > MAX_TEXT_BYTES) throw fail(413, 'The file is larger than 4 MB.');
  const full = await insideRoot(root, nameOnly(name), options);
  if (expected === null) await writeNew(full, content);
  else {
    const now = await readFile(full).catch(error => { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; });
    if (now === null || fileTag(now) !== expected) throw fail(409, `"${name}" changed on disk. Your changes are still open. Nothing was written to this file.`);
    await writeReplacing(full, content);
  }
  return { path: name as string, etag: fileTag(content) };
}
