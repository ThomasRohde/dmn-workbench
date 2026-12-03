/**
 * The Copilot app installs an extension from a GitHub address only when each file of the extension folder is
 * not larger than 1 000 000 bytes ("File ... is too large (1410550 bytes > 1000000 byte limit)").
 * The limit here is lower, so that a file that grows gives a failed test before it gives a failed install.
 */
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = fileURLToPath(new URL('../../../.github/extensions/dmn-workbench/', import.meta.url));
const LIMIT_OF_THE_APP = 1_000_000;
const OUR_LIMIT = 900_000;

function files(dir: string): { name: string; bytes: number }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [{ name: relative(folder, full).split(sep).join('/'), bytes: statSync(full).size }];
  });
}

describe('the files of the extension folder', () => {
  const all = files(folder);
  it('has the program, its declaration and the page', () => {
    const names = all.map(file => file.name);
    for (const name of ['extension.mjs', 'extension.json', 'ui/index.html', 'ui/app.js', 'ui/app.css']) expect(names).toContain(name);
  });
  it('has no file near the limit of the Copilot app', () => {
    expect(OUR_LIMIT).toBeLessThan(LIMIT_OF_THE_APP);
    expect(all.filter(file => file.bytes > OUR_LIMIT)).toEqual([]);
  });
});
