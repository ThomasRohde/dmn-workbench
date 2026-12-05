/**
 * Move an item of a list with the mouse or a finger. The handle of an item is the element with
 * `data-drag` inside it. The keys (Alt and the arrow keys) and the buttons stay: this is one more way.
 */

export interface DragOptions {
  /** The tooltip of the handle. */
  title: string;
  /** False while the list cannot be sorted, for example while a search hides items. */
  enabled?: () => boolean;
  /** An item was dropped at a new place. Both numbers count from 0. */
  onMove: (from: number, to: number) => void;
}

/** A drag starts after this many pixels, so a click on the handle is still a click. */
const START = 4;

const itemsOf = (list: HTMLElement) => Array.from(list.children).filter((el) => el.hasAttribute('data-item')) as HTMLElement[];

/**
 * The place where a dragged item lands: before the first item whose middle is under the pointer.
 * `middles` are the middles of all items in order, `from` is the dragged item.
 */
export function dropIndex(middles: number[], from: number, y: number): number {
  let before = middles.findIndex((m) => y < m);
  if (before < 0) before = middles.length;
  return before > from ? before - 1 : before;
}

export function dragToMove(list: HTMLElement, options: DragOptions): void {
  const doc = list.ownerDocument;
  for (const item of itemsOf(list)) {
    const handle = item.querySelector<HTMLElement>('[data-drag]');
    if (!handle) continue;
    handle.classList.add('wz-drag');
    handle.title = options.title;
    handle.addEventListener('pointerdown', (down) => {
      if (down.button !== 0 || !down.isPrimary || options.enabled?.() === false) return;
      const all = itemsOf(list);
      const from = all.indexOf(item);
      if (from < 0 || all.length < 2) return;
      const startY = down.clientY;
      let dragging = false;
      let to = from;
      const unmark = () => {
        for (const el of all) el.classList.remove('wz-drop-before', 'wz-drop-after');
      };
      const move = (e: PointerEvent) => {
        if (e.pointerId !== down.pointerId) return;
        if (!dragging) {
          if (Math.abs(e.clientY - startY) < START) return;
          dragging = true;
          item.classList.add('wz-dragging');
          list.classList.add('wz-sorting');
          try {
            handle.setPointerCapture(down.pointerId);
          } catch {
            // the pointer is gone: the events on the document still come
          }
        }
        e.preventDefault();
        // measured without the shift of the dragged item
        item.style.transform = '';
        const middles = all.map((el) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        });
        to = dropIndex(middles, from, e.clientY);
        unmark();
        if (to < from) all[to].classList.add('wz-drop-before');
        else if (to > from) all[to].classList.add('wz-drop-after');
        item.style.transform = `translateY(${Math.round(e.clientY - startY)}px)`;
      };
      const stop = (e: PointerEvent) => {
        if (e.pointerId !== down.pointerId) return;
        doc.removeEventListener('pointermove', move);
        doc.removeEventListener('pointerup', stop);
        doc.removeEventListener('pointercancel', stop);
        if (!dragging) return;
        unmark();
        item.classList.remove('wz-dragging');
        list.classList.remove('wz-sorting');
        item.style.transform = '';
        // the click that follows a drag does not open or close the item
        const noClick = (c: Event) => {
          c.stopPropagation();
          c.preventDefault();
        };
        item.addEventListener('click', noClick, { capture: true, once: true });
        setTimeout(() => item.removeEventListener('click', noClick, true), 0);
        if (e.type === 'pointerup' && to !== from) options.onMove(from, to);
      };
      doc.addEventListener('pointermove', move);
      doc.addEventListener('pointerup', stop);
      doc.addEventListener('pointercancel', stop);
    });
  }
}
