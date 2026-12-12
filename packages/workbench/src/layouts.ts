/** Named arrangements belong to this browser. No model contents, case values or window positions. */
import type { View } from './store';
import type { Pane } from './components/Sash';

export interface Layout {
  name: string;
  view: View;
  rail: boolean;
  sizes: Partial<Record<Pane, number>>;
  tiles?: string;
}

const key = 'dmn-workbench.named-layouts.1';
const views = ['map', 'focus', 'wizard', 'help', 'split'];
const tileIds = ['map', 'focus', 'wizard', 'help', 'tests'];

export function tileList(snapshot: string): string[] {
  try {
    const { grid, panels } = JSON.parse(snapshot);
    const ids = Object.keys(panels);
    if (!grid?.root || !ids.length || !ids.every((id) => tileIds.includes(id) && panels[id]?.id === id && panels[id].contentComponent === id)) return [];
    return ids;
  } catch { return []; }
}

function valid(layout: Layout) {
  return !!layout && typeof layout.name === 'string' && !!layout.name.trim() && layout.name.length <= 60 &&
    views.includes(layout.view) && typeof layout.rail === 'boolean' && layout.sizes && typeof layout.sizes === 'object' &&
    (layout.tiles === undefined || typeof layout.tiles === 'string' && tileList(layout.tiles).length > 0);
}

export function savedLayouts(storage: Pick<Storage, 'getItem'> = localStorage): Layout[] {
  const raw = storage.getItem(key);
  if (!raw) return [];
  let list: unknown;
  try { list = JSON.parse(raw); } catch { /* Report the problem and leave the original in place. */ }
  if (!Array.isArray(list) || !list.every(valid)) throw new Error('The saved layouts cannot be read in this browser.');
  return list;
}

/** Read the latest list at the time of the change, including layouts saved in another window. */
export function saveLayout(change: Layout | string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  const list = savedLayouts(storage);
  if (typeof change === 'string') {
    const i = list.findIndex((entry) => entry.name === change);
    if (i !== -1) list.splice(i, 1);
  } else {
    if (!valid(change)) throw new Error('Use a name of at most 60 characters and keep at least one view in the main window.');
    if (list.some((item) => item.name.toLowerCase() === change.name.toLowerCase())) throw new Error('That name is in use. Give the layout another name.');
    list.push(change);
  }
  storage.setItem(key, JSON.stringify(list));
  return list;
}
