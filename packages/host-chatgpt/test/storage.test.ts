import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'workbench-storage-'));
  vi.stubEnv('DMN_WORKBENCH_SAMPLE_DIR', folder);
  vi.resetModules();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { force: true, recursive: true });
});

it('remembers the last ten distinct models and survives a server restart', async () => {
  const { recentModels, rememberModel } = await import('../src/storage');
  expect(await recentModels()).toEqual([]);
  const paths = Array.from({ length: 12 }, (_, i) => join(folder, i + '.dmn'));
  await Promise.all(paths.map(rememberModel));
  await rememberModel(paths[4]);
  const expected = [paths[4], ...paths.slice(2).reverse().filter(p => p !== paths[4])];
  expect(await recentModels()).toEqual(expected);
  vi.resetModules();
  expect(await (await import('../src/storage')).recentModels()).toEqual(expected);
});

it('keeps the existing practice document on the next launch', async () => {
  const { initializePractice } = await import('../src/storage');
  const path = join(folder, 'loan-pre-approval.dmn');
  initializePractice(path, 'saved loan');
  initializePractice(path, 'bundled example');
  expect(await readFile(path, 'utf8')).toBe('saved loan');
});
