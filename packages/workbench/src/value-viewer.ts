/**
 * The value viewer: one window that shows a list or a group of values in full, opened from the places
 * where only a summary fits. Also the setting "Readable or FEEL", which the browser keeps.
 */
import { useEffect, useState } from 'preact/hooks';
import { activeDoc, eachRoot } from './windows';

export type ValueMode = 'readable' | 'feel';

export interface ViewerState {
  /** The name of the value, for example the name of the decision. */
  title: string;
  /** Where the value comes from, for example the name of the test case. */
  caption?: string;
  /** The value as plain JSON. */
  json: unknown;
  /** The exact FEEL text of the value. */
  feel: string;
  /** For a failed check of a test case: what the case expects. The viewer shows both and marks what differs. */
  expected?: { json: unknown; feel: string };
  /** Open on the first failed field, with links to the next and previous ones. */
  firstDifference?: boolean;
  /** The element that gets the focus back when the viewer closes. */
  returnTo?: { focus?: (o?: FocusOptions) => void } | null;
}

const KEY = 'dmnwb.values.mode';
function readMode(): ValueMode { try { return localStorage.getItem(KEY) === 'feel' ? 'feel' : 'readable'; } catch { return 'readable'; } }

let ui: { viewer: ViewerState | null; mode: ValueMode } = { viewer: null, mode: typeof localStorage === 'undefined' ? 'readable' : readMode() };
const listeners = new Set<() => void>();
/** The root element knows the mode, so the styles can use mono type for FEEL text. */
const markRoot = () => { if (typeof document !== 'undefined') eachRoot(root => root.setAttribute('data-values', ui.mode)); };
markRoot();
function set(patch: Partial<typeof ui>) { ui = { ...ui, ...patch }; markRoot(); listeners.forEach(l => l()); }

export function useValues() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return ui;
}
export const valueMode = () => ui.mode;
export const viewerOpen = () => ui.viewer !== null;
export function setValueMode(mode: ValueMode) {
  try { localStorage.setItem(KEY, mode); } catch { /* private mode: the setting lasts until the page closes */ }
  set({ mode });
}
export function openViewer(viewer: ViewerState) {
  const active = typeof document !== 'undefined' ? (activeDoc().activeElement as HTMLElement | null) : null;
  set({ viewer: { ...viewer, returnTo: viewer.returnTo === undefined ? active : viewer.returnTo } });
}
export function closeViewer() {
  const v = ui.viewer;
  if (!v) return;
  set({ viewer: null });
  v.returnTo?.focus?.({ preventScroll: true });
}
