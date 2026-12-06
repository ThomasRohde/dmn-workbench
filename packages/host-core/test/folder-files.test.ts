import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fileTag, listModels, modelIndex, readTagged, removeTagged, writeTagged } from '../src/index';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'dmnwb-folder-')); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('the files of the folder of a model', () => {
  it('reads a file with the tag of its content, and gives null for a file that is not there', async () => {
    await writeFile(join(dir, 'a.tests.yaml'), 'cases: []\n');
    expect(await readTagged(dir, 'a.tests.yaml')).toEqual({ path: 'a.tests.yaml', content: 'cases: []\n', etag: fileTag('cases: []\n') });
    expect(await readTagged(dir, 'b.tests.yaml')).toBeNull();
  });

  it('replaces a file only when it still has the content that the caller knows', async () => {
    await writeFile(join(dir, 'a.wizard.yaml'), 'one');
    const { etag } = await writeTagged(dir, 'a.wizard.yaml', 'two', fileTag('one'));
    expect(etag).toBe(fileTag('two'));
    await writeFile(join(dir, 'a.wizard.yaml'), 'from another program');
    await expect(writeTagged(dir, 'a.wizard.yaml', 'three', etag)).rejects.toMatchObject({ status: 409 });
    expect(await readFile(join(dir, 'a.wizard.yaml'), 'utf8')).toBe('from another program');
  });

  it('writes a new file only when the name is free', async () => {
    await writeTagged(dir, 'new.tests.yaml', 'x', null);
    await expect(writeTagged(dir, 'new.tests.yaml', 'y', null)).rejects.toMatchObject({ status: 409 });
    expect(await readFile(join(dir, 'new.tests.yaml'), 'utf8')).toBe('x');
    // a file that was removed in the meantime is not made again by a write that expects it
    await expect(writeTagged(dir, 'gone.tests.yaml', 'y', fileTag('x'))).rejects.toMatchObject({ status: 409 });
  });

  it('lets only one of two writes with the same tag pass', async () => {
    await writeFile(join(dir, 'a.tests.yaml'), 'start');
    const done = await Promise.allSettled([writeTagged(dir, 'a.tests.yaml', 'first', fileTag('start')), writeTagged(dir, 'a.tests.yaml', 'second', fileTag('start'))]);
    // Which of the two comes first is not fixed: the first read of the file decides it.
    expect(done.map(d => d.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await readFile(join(dir, 'a.tests.yaml'), 'utf8')).toBe(done[0].status === 'fulfilled' ? 'first' : 'second');
  });

  it('removes a file only when it still has the content that the caller knows', async () => {
    await writeFile(join(dir, 'a.wizard.yaml'), 'newer, from another program');
    await expect(removeTagged(dir, 'a.wizard.yaml', fileTag('older'))).rejects.toMatchObject({ status: 409 });
    await expect(removeTagged(dir, 'a.wizard.yaml', null)).rejects.toMatchObject({ status: 409 });
    expect(await readFile(join(dir, 'a.wizard.yaml'), 'utf8')).toBe('newer, from another program');
    expect(await removeTagged(dir, 'a.wizard.yaml', fileTag('newer, from another program'))).toEqual({ path: 'a.wizard.yaml', removed: true });
    expect(await removeTagged(dir, 'a.wizard.yaml', null)).toEqual({ path: 'a.wizard.yaml', removed: false });
  });

  it('refuses other folders, other kinds of files and links', async () => {
    await mkdir(join(dir, 'sub'));
    await writeFile(join(dir, 'sub', 'a.dmn'), '<definitions/>');
    await expect(readTagged(dir, 'sub/a.dmn')).rejects.toMatchObject({ status: 400 });
    await expect(readTagged(dir, '../a.dmn')).rejects.toMatchObject({ status: 400 });
    await expect(writeTagged(dir, 'notes.txt', 'x', null)).rejects.toMatchObject({ status: 400 });
    await writeFile(join(dir, 'target.txt'), 'keep');
    const linked = await symlink(join(dir, 'target.txt'), join(dir, 'link.tests.yaml')).then(() => true, () => false);
    if (linked) {
      await expect(writeTagged(dir, 'link.tests.yaml', 'x', fileTag('keep'))).rejects.toMatchObject({ status: 400 });
      expect(await readFile(join(dir, 'target.txt'), 'utf8')).toBe('keep');
    }
  });

  it('lists the models of the folder only, when asked', async () => {
    await mkdir(join(dir, 'sub'));
    await writeFile(join(dir, 'a.dmn'), '<definitions namespace="urn:a" name="A"/>');
    await writeFile(join(dir, 'a.tests.yml'), '');
    await writeFile(join(dir, 'sub', 'b.dmn'), '<definitions namespace="urn:b" name="B"/>');
    expect(await listModels(dir, { shallow: true })).toEqual([{ path: 'a.dmn', hasTests: true, hasSidecar: false, testsFile: 'a.tests.yml' }]);
    expect(await modelIndex(dir, { shallow: true })).toEqual([{ path: 'a.dmn', namespace: 'urn:a', name: 'A' }]);
    expect((await modelIndex(dir)).map(m => m.path)).toEqual(['a.dmn', 'sub/b.dmn']);
  });
});
