/**
 * The windows of the workbench: the page itself, and one more window for each view that the user moved out
 * (see `components/Popout.tsx`). All windows are drawn by the one program of the page, so they share the model,
 * the tests and the undo history. What differs is where things show and where the keys come from:
 *
 * - `activeWin()` is the window where the user is: the menus, the dialogs, the value viewer and the messages
 *   show there, and "the element with the focus" is asked there.
 * - `eachWindow()` puts a listener on every window, also on one that opens later (the keys Ctrl S, Ctrl K, Ctrl Z).
 * - `eachRoot()` changes the root element of every window (the theme, the sizes of the panes).
 */
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';

const main: Window | null = typeof window === 'undefined' ? null : window;
const wins = new Set<Window>(main ? [main] : []);
let active: Window | null = main;
const activeListeners = new Set<() => void>();
type Attach = (win: Window) => void | (() => void);
const attached = new Map<Attach, Map<Window, void | (() => void)>>();

/** The window where the user is: the one that had the last click, key or focus. */
export function activeWin(): Window {
  if (active && wins.has(active) && !active.closed) return active;
  return main!;
}
export const activeDoc = (): Document => activeWin().document;
export const allWins = (): Window[] => [...wins];
/** True when a view is in a window of its own. */
export const hasOtherWindows = () => wins.size > 1;

function setActive(win: Window) {
  if (active === win) return;
  active = win;
  activeListeners.forEach(l => l());
}

/** Put a listener on every window, now and when one opens. `attach` gives back how to take it off. Returns: take it off everywhere. */
export function eachWindow(attach: Attach): () => void {
  const offs = new Map<Window, void | (() => void)>();
  attached.set(attach, offs);
  for (const win of wins) offs.set(win, attach(win));
  return () => {
    for (const off of offs.values()) off?.();
    attached.delete(attach);
  };
}

/** Do something with the root element of every window. */
export function eachRoot(change: (root: HTMLElement) => void) {
  for (const win of wins) { try { change(win.document.documentElement); } catch { /* the window is gone */ } }
}

/** The view that each second window shows. */
const viewOf = new Map<Window, string>();
/** The view of the window where the user is, when that is a window of one view. Null in the main window. */
export const activeWindowView = (): string | null => (main ? viewOf.get(activeWin()) ?? null : null);

/** A new window of the workbench, for one view. Its root gets what the root of the page has: the theme, the sizes, the marks. */
export function addWindow(win: Window, view: string) {
  if (!main || wins.has(win)) return;
  viewOf.set(win, view);
  const from = main.document.documentElement, to = win.document.documentElement;
  for (const attr of [...from.attributes]) if (attr.name.startsWith('data-') || attr.name === 'style') to.setAttribute(attr.name, attr.value);
  for (const name of [...from.classList]) if (!name.startsWith('sash-drag')) to.classList.add(name);
  wins.add(win);
  for (const [attach, offs] of attached) offs.set(win, attach(win));
  setActive(win);
}

export function removeWindow(win: Window) {
  if (win === main || !wins.has(win)) return;
  for (const offs of attached.values()) {
    try { offs.get(win)?.(); } catch { /* the window is gone */ }
    offs.delete(win);
  }
  wins.delete(win);
  viewOf.delete(win);
  if (active === win) setActive(main!);
}

if (main) {
  eachWindow(win => {
    const here = () => setActive(win);
    win.addEventListener('focus', here);
    win.addEventListener('pointerdown', here, true);
    win.addEventListener('keydown', here, true);
    return () => { win.removeEventListener('focus', here); win.removeEventListener('pointerdown', here, true); win.removeEventListener('keydown', here, true); };
  });
}

/** The window that a part of the page is drawn in. The page itself, unless a view in its own window says otherwise. */
export const WinContext = createContext<Window>(main as Window);
export const useWin = (): Window => useContext(WinContext);

/** True while the window of this part is the one where the user is. The part draws again when that changes. */
export function useIsActiveWin(): boolean {
  const win = useWin();
  const [, draw] = useState(0);
  useEffect(() => { const l = () => draw(n => n + 1); activeListeners.add(l); return () => { activeListeners.delete(l); }; }, []);
  return activeWin() === win;
}

/** The clipboard of the window where the user is: a browser gives the clipboard only to the window with the focus. */
export const clipboard = (): Clipboard | undefined => (main ? activeWin().navigator : typeof navigator === 'undefined' ? undefined : navigator)?.clipboard;
