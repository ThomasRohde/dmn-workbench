import { linkSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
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

/** Publish a complete initial copy exactly once even if two windows open the example together. */
export function initializePractice(path: string, content: string) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const temp = join(dataDir, randomUUID() + '.tmp');
  writeFileSync(temp, content, { flag: 'wx', mode: 0o600 });
  try { linkSync(temp, path); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  } finally { unlinkSync(temp); }
}
