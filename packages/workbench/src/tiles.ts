/**
 * The tiled layout (dockview). It is the layout that a new user gets. The user can switch to one view at a time
 * (Map, Focus, Split, Wizard, Help) with the layout menu of the top bar or with "Go to", and the choice is remembered.
 */
import { useEffect, useState } from 'preact/hooks';
import { activeWindowView } from './windows';

const KEY = 'dmn-workbench.tiles';
export const LAYOUT_KEY = 'dmn-workbench.tiles.layout.1';
const listeners = new Set<() => void>();
const read = (): boolean => {
  try {
    if (new URLSearchParams(location.search).has('tiles')) return true;
    return localStorage.getItem(KEY) !== '0';
  } catch { return true; }
};
let on = typeof window === 'undefined' ? false : read();

export const tilesOn = () => on;
export function setTiles(value: boolean) {
  on = value;
  if (!value) activeTile = null;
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

/**
 * The tile that the user works in (the active tab of the tiled layout), or null with the normal views. A click
 * on a tab does not change the stored view, so what "the view in use" is comes from here.
 */
let activeTile: string | null = null;
export function setActiveTile(id: string | null) { activeTile = id; }
/** The id of the active tile, or null with the normal views. */
export const activeTileId = () => activeTile;
/** The view that the user looks at: the stored view, or with tiles the Wizard only while its tile is the active one. */
export function viewInUse<V extends string>(view: V): V | 'wizard' | 'split' {
  if (!on || activeTile === null) return view;
  // a view in a window of its own is the view in use while the user is in that window
  if ((activeWindowView() ?? activeTile) === 'wizard') return 'wizard';
  return view === 'wizard' ? 'split' : view;
}

/**
 * What the layout menu of the top bar shows and does: the tiles that are open, and the ways to open, close and
 * reset them. The tiled layout gives it while it is on the page.
 */
export interface TileControl {
  all: { id: string; title: string }[];
  open: string[];
  toggle(id: string): void;
  reset(): void;
  snapshot(): string;
  restore(saved: string): boolean;
}
let control: TileControl | null = null;
export function setTileControl(value: TileControl | null) { control = value; listeners.forEach(l => l()); }
export function useTileControl(): TileControl | null { useTiles(); return control; }

export function useTiles(): boolean {
  const [, draw] = useState(0);
  useEffect(() => { const l = () => draw(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return on;
}
