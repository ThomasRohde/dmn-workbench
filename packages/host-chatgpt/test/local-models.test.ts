import { mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { browseModels, readModel, saveModel } from '../src/local-models';

let root: string, file: string;
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'dmn-local-test-')));
  file = join(root, 'practice.dmn');
  await writeFile(file, 'original');
});
afterEach(() => rm(root, { force: true, recursive: true }));

it('saves only to the selected model and rejects a stale version', async () => {
  const { destination, local } = readModel(file);
  await writeFile(join(root, 'notes.txt'), 'notes');
  expect((await browseModels(root)).items.map(item => item.name)).toEqual(['practice.dmn']);
  const saved = await saveModel(destination, 'new version', local.etag);
  expect(readModel(file).local.etag).toBe(saved.etag);
  await expect(saveModel(destination, 'stale version', local.etag)).rejects.toThrow('changed on disk');
  expect(await readFile(file, 'utf8')).toBe('new version');
  expect((await readdir(root)).sort()).toEqual(['notes.txt', 'practice.dmn']);
});

it('refuses oversized inputs and writes, and reports a moved recent model', async () => {
  const { local } = readModel(file);
  const large = 'é'.repeat(2_000_001);
  await expect(saveModel(file, large, local.etag)).rejects.toThrow('4 MB');
  expect(await readFile(file, 'utf8')).toBe('original');
  await writeFile(file, large);
  expect(() => readModel(file)).toThrow('4 MB');
  expect(() => readModel(join(root, 'missing.dmn'))).toThrow('Use Open model');
});

it('refuses a link in place of the selected file', async ctx => {
  const link = join(root, 'link.dmn');
  try { await symlink(file, link); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM') return ctx.skip('OS requires symlink privilege');
    throw error;
  }
  expect(() => readModel(link)).toThrow('regular DMN file');
  await expect(saveModel(link, 'replacement', readModel(file).local.etag)).rejects.toThrow('regular DMN file');
  expect(await readFile(file, 'utf8')).toBe('original');
});
