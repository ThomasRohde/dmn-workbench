/**
 * The divider between two panes. The user drags it, or moves it with the arrow keys, to give one pane more room.
 * A double click (or Enter) takes the size back to the size that the layout chooses.
 *
 * The size of a pane is a CSS variable on the root element (`--pane-split`), with an attribute (`data-pane-split`)
 * that the style sheet uses to tell a size that the user chose from the normal layout. The size is kept in the
 * browser, one size for each divider.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { eachRoot } from '../windows';

export type Pane = 'split' | 'inspector' | 'wizard' | 'rail';
const panes: Pane[] = ['split', 'inspector', 'wizard', 'rail'];

const key = (pane: Pane) => 'dmnwb.pane:' + pane;

/** The size of a pane is on the root of the page, and on the root of each window of a view. */
function show(pane: Pane, size: number | null) {
  eachRoot(root => {
    if (size === null) {
      root.style.removeProperty('--pane-' + pane);
      root.removeAttribute('data-pane-' + pane);
    } else {
      root.style.setProperty('--pane-' + pane, Math.round(size) + 'px');
      root.setAttribute('data-pane-' + pane, '');
    }
  });
}

function keep(pane: Pane, size: number | null) {
  try {
    if (size === null) localStorage.removeItem(key(pane));
    else localStorage.setItem(key(pane), String(Math.round(size)));
  } catch { /* private mode: the size holds until the page closes */ }
}

/** The sizes that the user chose before. Call it once, when the page starts. */
export function restorePanes() {
  for (const pane of panes) {
    let size = NaN;
    try { size = Number(localStorage.getItem(key(pane)) ?? NaN); } catch { /* ignore */ }
    if (Number.isFinite(size) && size > 0) show(pane, size);
  }
}

export function paneSizes(): Partial<Record<Pane, number>> {
  const result: Partial<Record<Pane, number>> = {};
  for (const pane of panes) {
    const size = parseInt(document.documentElement.style.getPropertyValue('--pane-' + pane), 10);
    if (Number.isFinite(size) && size > 0) result[pane] = size;
  }
  return result;
}

export function applyPaneSizes(sizes: Partial<Record<Pane, number>>) {
  for (const pane of panes) {
    const value = sizes[pane];
    const size = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
    show(pane, size);
    keep(pane, size);
  }
}

interface Props {
  /** Which size this divider sets. */
  pane: Pane;
  /** 'x': the panes are side by side. 'y': one is above the other. */
  axis?: 'x' | 'y';
  /** The pane that gets the size: the one before the divider or the one after it. The other pane takes the rest. */
  sizes: 'before' | 'after';
  /** The smallest size of that pane, and the room that the other pane keeps at least. */
  min: number;
  rest: number;
  label: string;
}

export function Sash({ pane, axis = 'x', sizes, min, rest, label }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  /** Ends a drag that is under way. The divider can go away in the middle of a drag (the user changes the view with the keyboard). */
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);
  const [now, setNow] = useState<{ size: number; max: number } | null>(null);

  const target = () => (sizes === 'before' ? ref.current?.previousElementSibling : ref.current?.nextElementSibling) as HTMLElement | null;
  /**
   * The room that the two panes share, and where it starts on the screen: from the start of the pane before the
   * divider to the end of the pane after it. Other things in the same parent (the top bar, a banner) are not in it.
   */
  const room = () => {
    const el = ref.current!;
    const parent = el.parentElement!.getBoundingClientRect();
    const before = el.previousElementSibling?.getBoundingClientRect() ?? parent;
    const after = el.nextElementSibling?.getBoundingClientRect() ?? parent;
    return axis === 'x' ? { start: before.left, end: after.right } : { start: before.top, end: after.bottom };
  };
  const limit = () => { const r = room(); return Math.max(min, r.end - r.start - rest); };
  const sizeNow = () => { const box = target()?.getBoundingClientRect(); return box ? (axis === 'x' ? box.width : box.height) : min; };
  const clamp = (size: number) => Math.min(Math.max(size, min), limit());
  const measure = () => { if (ref.current && target()) setNow({ size: Math.round(sizeNow()), max: Math.round(limit()) }); };

  useEffect(() => {
    measure();
    const t = target();
    if (!t || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    // both panes, and the parent: a banner that comes or goes changes the room
    for (const el of [ref.current!.previousElementSibling, ref.current!.nextElementSibling, ref.current!.parentElement]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [pane]);

  const set = (size: number, done: boolean) => {
    const s = clamp(size);
    show(pane, s);
    if (done) { keep(pane, s); measure(); }
  };
  const reset = () => { show(pane, null); keep(pane, null); measure(); };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = ref.current!;
    el.setPointerCapture(e.pointerId);
    // where in the divider the pointer took hold, so that the divider does not jump
    const r = room();
    const at = axis === 'x' ? e.clientX : e.clientY;
    const grip = sizes === 'before' ? at - (r.start + sizeNow()) : (r.end - sizeNow()) - at;
    let last = sizeNow();
    setDragging(true);
    el.ownerDocument.documentElement.classList.add(axis === 'x' ? 'sash-drag-x' : 'sash-drag-y');
    const move = (ev: PointerEvent) => {
      const rr = room();
      const p = axis === 'x' ? ev.clientX : ev.clientY;
      last = sizes === 'before' ? p - grip - rr.start : rr.end - p - grip;
      set(last, false);
    };
    const stop = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      el.ownerDocument.documentElement.classList.remove('sash-drag-x', 'sash-drag-y');
      stopDrag.current = null;
    };
    const end = () => {
      stop();
      setDragging(false);
      set(last, true);
    };
    stopDrag.current = stop;
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
    const forward = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
    const step = e.shiftKey ? 64 : 16;
    // an arrow moves the divider. The pane before it grows when the divider moves forward.
    const grow = sizes === 'before' ? 1 : -1;
    if (e.key === back) set(sizeNow() - grow * step, true);
    else if (e.key === forward) set(sizeNow() + grow * step, true);
    else if (e.key === 'Home') set(sizes === 'before' ? min : limit(), true);
    else if (e.key === 'End') set(sizes === 'before' ? limit() : min, true);
    else if (e.key === 'Enter') reset();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={ref}
      class={`sash sash-${axis}${dragging ? ' dragging' : ''}`}
      data-pane={pane}
      role="separator"
      tabIndex={0}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={now?.max}
      aria-valuenow={now?.size}
      title="Drag to resize. Double-click to reset."
      onPointerDown={onPointerDown}
      onDblClick={reset}
      onKeyDown={onKeyDown}
    />
  );
}
