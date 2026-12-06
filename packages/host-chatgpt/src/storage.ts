import { closeSync, mkdirSync, openSync, unlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { readModel } from './local-models';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeReplacing } from '@dmn-workbench/host-core';

export const dataDir = process.env.DMN_WORKBENCH_SAMPLE_DIR ?? join(homedir(), '.dmn-workbench', 'chatgpt');
const recentPath = join(dataDir, 'recent.json');

export async function recentModels(): Promise<string[]> {
  try {
    const paths: unknown = JSON.parse(await readFile(recentPath, 'utf8'));
    if (!Array.isArray(paths) || !paths.every(p => typeof p === 'string')) throw new Error('Invalid Recent models list.');
    return paths.slice(0, 10);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}
let recentWrite = Promise.resolve();
export function rememberModel(path: string) {
  const write = recentWrite.then(async () => {
    const paths = [path, ...(await recentModels()).filter(p => p !== path)].slice(0, 10);
    await writeReplacing(recentPath, JSON.stringify(paths, null, 2) + '\n');
  });
  recentWrite = write.catch(() => {});
  return write;
}

/** Create the example on first open. Existing practice edits always take precedence. */
export async function openPractice(path: string, initial: string) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  let fd: number | undefined;
  try { fd = openSync(path, 'wx', 0o600); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  if (fd !== undefined) {
    try {
      try { writeFileSync(fd, initial); } finally { closeSync(fd); }
    } catch (error) {
      unlinkSync(path);
      throw error;
    }
  }
  let file = readModel(path);
  // A second server can open the same path between exclusive creation and the first write.
  const partialSeed = (text: string) => text.length < initial.trimEnd().length && initial.startsWith(text);
  if (fd === undefined && partialSeed(file.local.content)) {
    await delay(50);
    file = readModel(path);
    if (partialSeed(file.local.content)) throw new Error('The loan practice file is incomplete. Reopen the example or check ' + path);
  }
  return file;
}
