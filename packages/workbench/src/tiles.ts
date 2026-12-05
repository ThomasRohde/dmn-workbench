/**
 * The tiled layout (dockview). It is off until the user switches it on ("Tiles" in the top bar, or "Go to"),
 * and the choice is remembered. The normal views (Map, Focus, Split, Wizard, Help) do not change.
 */
import { useEffect, useState } from 'preact/hooks';

const KEY = 'dmn-workbench.tiles';
export const LAYOUT_KEY = 'dmn-workbench.tiles.layout.1';
const listeners = new Set<() => void>();
const read = (): boolean => {
  try {
    if (new URLSearchParams(location.search).has('tiles')) return true;
    return localStorage.getItem(KEY) === '1';
  } catch { return false; }
};
let on = typeof window === 'undefined' ? false : read();

export const tilesOn = () => on;
export function setTiles(value: boolean) {
  on = value;
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* the choice lasts for this page only */ }
  listeners.forEach(l => l());
}
export function useTiles(): boolean {
  const [, draw] = useState(0);
  useEffect(() => { const l = () => draw(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return on;
}
