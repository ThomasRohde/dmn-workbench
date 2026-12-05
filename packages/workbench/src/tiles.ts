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
/**
 * Another part of the workbench asks for a view ("Go to" a decision, a help link, a proposal for the wizard).
 * The tiled layout brings the tile of that view to the front, or opens it. The stored view may not change with
 * such an ask (it stays "split", or it is "help" already), so the ask has its own way.
 */
const asks = new Set<(view: string) => void>();
export function askTile(view: string) { if (on) asks.forEach(l => l(view)); }
export function onTileAsk(listener: (view: string) => void): () => void { asks.add(listener); return () => { asks.delete(listener); }; }

export function useTiles(): boolean {
  const [, draw] = useState(0);
  useEffect(() => { const l = () => draw(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return on;
}
