/**
 * extension.json tells the Copilot app what the canvas is before the extension program runs. The app refuses the
 * file when it has a field that it does not know, or a null. And the file must say the same as the program.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIONS } from '@dmn-workbench/host-core';
import { canvasDeclaration, extensionManifest } from '../src/declaration';

const committed = JSON.parse(readFileSync(new URL('../../../.github/extensions/dmn-workbench/extension.json', import.meta.url), 'utf8'));

describe('extension.json', () => {
  it('is the declaration that the extension program registers', () => {
    expect(committed).toEqual(JSON.parse(JSON.stringify(extensionManifest)));
  });
  it('has version 1, a start with the module, and the one canvas', () => {
    expect(Object.keys(committed)).toEqual(['version', 'initialization', 'canvases']);
    expect(committed.version).toBe(1);
    expect(committed.initialization).toBe('module');
    expect(committed.canvases.map((c: { id: string }) => c.id)).toEqual(['dmn-workbench']);
  });
  it('has only the fields of a canvas declaration, and no null', () => {
    expect(Object.keys(canvasDeclaration).sort()).toEqual(['actions', 'description', 'displayName', 'icon', 'id', 'inputSchema']);
    for (const action of canvasDeclaration.actions) {
      for (const key of Object.keys(action)) expect(['name', 'description', 'inputSchema']).toContain(key);
    }
    const nulls: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (value === null) nulls.push(path);
      else if (typeof value === 'object') for (const [key, inner] of Object.entries(value)) walk(inner, `${path}/${key}`);
    };
    walk(committed, '');
    expect(nulls).toEqual([]);
  });
  it('has every action, with its group at the start of the description', () => {
    expect(canvasDeclaration.actions.map(a => a.name)).toEqual(ACTIONS.map(a => a.name));
    for (const action of canvasDeclaration.actions) expect(action.description).toMatch(/^\[(Build|Check|Test|Explain)\] /);
  });
  it('has an icon that is a PNG file in the extension folder', () => {
    // The Copilot app refuses the whole extension when the icon is not a .png file.
    expect(canvasDeclaration.icon).toMatch(/^[\w-]+\.png$/);
    const icon = readFileSync(new URL('../../../.github/extensions/dmn-workbench/' + canvasDeclaration.icon, import.meta.url));
    expect([...icon.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });
  it('is below the limit of 256 KiB', () => {
    const file = readFileSync(new URL('../../../.github/extensions/dmn-workbench/extension.json', import.meta.url));
    expect(file.byteLength).toBeLessThan(256 * 1024);
  });
});
