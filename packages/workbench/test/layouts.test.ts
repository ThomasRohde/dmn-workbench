import { describe, expect, it } from 'vitest';
import { type Layout, savedLayouts, saveLayout, tileList } from '../src/layouts';

describe('saved arrangements of views', () => {
  const panel = (id: string) => JSON.stringify({ grid: { root: {} }, panels: { [id]: { id, contentComponent: id } } });
  const a: Layout = { name: 'Write', view: 'focus', rail: false, sizes: { split: 580, rail: 180 } };
  const b: Layout = { ...a, name: 'Read', tiles: panel('map') };

  it('keeps the latest layout list, refuses duplicate names and only removes the chosen item', () => {
    let raw = '';
    const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
    expect(savedLayouts(storage)).toEqual([]);
    saveLayout(a, storage);
    saveLayout(b, storage);
    expect(() => saveLayout({ ...a, name: 'write' }, storage)).toThrow('in use');
    expect(savedLayouts(storage)).toEqual([a, b]);
    expect(saveLayout('Write', storage)).toEqual([b]);
    expect(tileList(b.tiles!)).toEqual(['map']);
  });

  it('keeps damaged settings in place and refuses unknown panel types', () => {
    expect(tileList(panel('unknown'))).toEqual([]);
    expect(tileList('wrong')).toEqual([]);
    const store = { getItem: () => 'bad', setItem: () => { throw new Error('unexpected write'); } };
    expect(() => saveLayout(a, store)).toThrow('cannot be read');
    expect(() => saveLayout({ ...a, name: ' ' }, { ...store, getItem: () => '[]' })).toThrow('name');
  });
});
