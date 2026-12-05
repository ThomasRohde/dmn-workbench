/**
 * A view in a window of its own, for a second screen.
 *
 * The window is the small page `popout.html` of the workbench. The program of the main page draws the view
 * into it, so the view works on the same model, tests and undo history as the main page. The view is drawn
 * again there (it is not moved): a code editor then belongs to the new window from its start.
 *
 * When the window closes, the view goes back to the tiles of the main page. A host that does not allow a
 * second window gives no window: then the button is not shown again (see `popoutAllowed`).
 */
import { render, type ComponentChild } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isDirty, useStore } from '../store';
import { addWindow, removeWindow, WinContext } from '../windows';
import { Overlays } from './Overlays';
import { IconRestore } from './icons';

const BLOCKED_KEY = 'dmnwb.popout';
const NARROW = 720;
const WAIT_MS = 8000;

interface Popout { win: Window; close(dock: boolean): void }
const open = new Map<string, Popout>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

/** False after a host gave no window: the button to open one is not shown there any more. */
export function popoutAllowed(): boolean {
  try { return localStorage.getItem(BLOCKED_KEY) !== 'blocked'; } catch { return true; }
}
function blocked() {
  try { localStorage.setItem(BLOCKED_KEY, 'blocked'); } catch { /* the choice lasts for this page only */ }
  changed();
}
export function onPopoutChange(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
export const poppedOut = (): string[] => [...open.keys()];
export const isPoppedOut = (id: string) => open.has(id);
/** Bring the window of a view to the front. False when the view has no window. */
export function focusPopout(id: string): boolean {
  const p = open.get(id);
  if (!p) return false;
  try { p.win.focus(); } catch { /* the window is gone */ }
  return true;
}
/** Close the window of a view. `dock`: the view goes back to the tiles. */
export function closePopout(id: string, dock: boolean) { open.get(id)?.close(dock); }
export function closeAllPopouts(dock: boolean) { for (const p of [...open.values()]) p.close(dock); }

if (typeof window !== 'undefined') window.addEventListener('pagehide', () => closeAllPopouts(true));

function Shell({ id, title, view, win, onDock }: { id: string; title: string; view: (narrow: boolean) => ComponentChild; win: Window; onDock: () => void }) {
  const s = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(() => win.innerWidth < NARROW);
  useEffect(() => {
    const sizes = new ResizeObserver(entries => { const w = entries[0].contentRect.width; if (w > 50) setNarrow(w < NARROW); });
    sizes.observe(box.current!);
    return () => sizes.disconnect();
  }, []);
  const file = s.filePath?.replace(/^.*\//, '') ?? '';
  const dirty = isDirty(s);
  useEffect(() => { win.document.title = `${dirty ? '• ' : ''}${title}${file ? ` · ${file}` : ''} · DMN Workbench`; }, [title, file, dirty]);
  return (
    <WinContext.Provider value={win}>
      <div class={`app popout${narrow ? ' narrow' : ''}`} ref={box} data-popout={id}>
        <header class="popout-bar">
          <span class="popout-title">{title}</span>
          <span class="popout-file" title={s.filePath ?? undefined}>{file}{dirty && <span class="popout-dirty" title="There are changes that are not saved" aria-label="not saved"> •</span>}</span>
          <button type="button" class="btn ghost sm" data-popout-dock onClick={onDock} title="Close this window and put the view back in the workbench"><IconRestore /> Back to the workbench</button>
        </header>
        <div class={`tile tile-${id} popout-view`}>{s.model ? view(narrow) : <p class="muted popout-none">No model is open.</p>}</div>
        <Overlays narrow={narrow} />
      </div>
    </WinContext.Provider>
  );
}

const ready = (win: Window): boolean => {
  try { return win.document.readyState === 'complete' && /popout\.html$/.test(win.location.pathname) && !!win.document.getElementById('app'); } catch { return false; }
};

/**
 * Open a window for a view and draw the view there. Call it from a click: a browser opens a window only then.
 * Gives false when the host gave no window. `onClose` runs when the window is gone; `dock` says that the view
 * goes back to the tiles.
 */
export async function openPopout(id: string, title: string, view: (narrow: boolean) => ComponentChild, onClose: (dock: boolean) => void): Promise<boolean> {
  if (focusPopout(id)) return true;
  const width = Math.max(520, Math.min(1400, Math.round(window.innerWidth * 0.6)));
  const height = Math.max(420, Math.min(1000, Math.round(window.innerHeight * 0.8)));
  let win: Window | null = null;
  try { win = window.open(new URL('popout.html', location.href).href, `dmnwb-view-${id}`, `popup=yes,width=${width},height=${height}`); } catch { win = null; }
  if (!win || win.closed) { blocked(); return false; }
  const start = Date.now();
  while (!ready(win)) {
    if (win.closed || Date.now() - start > WAIT_MS) {
      try { win.close(); } catch { /* it is not ours to close */ }
      blocked();
      return false;
    }
    await new Promise(done => setTimeout(done, 40));
  }
  const page = win;
  const root = page.document.getElementById('app')!;
  let closed = false;
  const close = (dock: boolean) => {
    if (closed) return;
    closed = true;
    open.delete(id);
    try { render(null, root); } catch { /* the page is gone */ }
    removeWindow(page);
    try { if (!page.closed) page.close(); } catch { /* the window is gone */ }
    onClose(dock);
    changed();
  };
  addWindow(page, id);
  open.set(id, { win: page, close });
  // the user closed the window, or loaded its page again: the view goes back to the tiles
  page.addEventListener('pagehide', () => close(true));
  render(<Shell id={id} title={title} view={view} win={page} onDock={() => close(true)} />, root);
  changed();
  return true;
}
