/**
 * The script of the preview frame in the Wizard view (wizard-frame.html).
 *
 * The wizard runs in a frame of its own, with the renderer of `@dmn-workbench/wizard`: the same
 * code that goes into the built HTML file. So its style cannot leak into the workbench, the
 * workbench style cannot leak into it, and its layout follows the width of the preview and not
 * the width of the whole panel. The workbench page calls `DmnWizardFrame.mount` and hands in its
 * own engine module, so both use one engine.
 *
 * After each draw the frame marks each text with the path of its key in the sidecar (`data-src`,
 * from `@dmn-workbench/wizard/marks`). A click on a text, or Alt or Shift and a click on an answer or
 * a button, picks that part: the workbench then shows its line in the sidecar and its tool bar.
 * A plain click on an answer or a button still works as in the built file.
 */
import { mountWizard, type MountOptions, type WizardHandle } from '@dmn-workbench/wizard/render';
import { markPage, SOURCE_ATTRIBUTE, SOURCE_TEXT_ATTRIBUTE } from '@dmn-workbench/wizard/marks';

export interface Box { left: number; top: number; right: number; bottom: number }
/** A part of the page that the user picked. `path` is null for a text that has no key in the sidecar. */
export interface PickedPart { path: string | null; text: string; box: Box }
export interface PickEvent {
  /** The part, or null: the user clicked next to the parts (Escape too), so the selection goes. */
  part: PickedPart | null;
  /** Shift: add the part to the selection, or take it away. */
  add: boolean;
  /** Right click: open the menu at this point (in the frame). */
  menu: { x: number; y: number } | null;
}

let current: WizardHandle | null = null;
let observer: MutationObserver | null = null;
let picked: string[] = [];
let here: string[] = [];
let pickListener: ((e: PickEvent) => void) | null = null;
let moveListener: (() => void) | null = null;
const root = () => document.getElementById('wizard-root')!;
const PICKED = 'data-wb-picked', HERE = 'data-wb-here';

const style = document.createElement('style');
style.textContent = `
[${PICKED}] { outline: 2px solid #1D4ED8 !important; outline-offset: 2px; border-radius: 3px; }
[${HERE}]:not([${PICKED}]) { outline: 2px dashed #1D4ED8 !important; outline-offset: 2px; border-radius: 3px; }
.wb-picking [${SOURCE_ATTRIBUTE}]:hover { outline: 1px dotted #1D4ED8; outline-offset: 2px; cursor: pointer; }
`;
document.head.append(style);

const visible = (el: Element) => el.getClientRects().length > 0;
/** Visible, and not a cell of a table that a condition switched off (it keeps its place, but shows nothing). */
const shown = (el: Element) => visible(el) && !el.closest('[data-off]');
const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
/**
 * Marks, counts and buttons inside a text that the wizard adds itself: "optional", "*", the count of a list, the "?"
 * of a tip and an open tip. A term of the glossary is a button too, but its word is part of the text: it stays.
 */
const DECORATION = '.wz-mark, .wz-count, .wz-tip-slot, button:not(.wz-term), [aria-hidden="true"]';
/** The words of a part, without the decorations in it: the text that a key of the sidecar gives. */
const textOf = (el: Element) => {
  // a part that shows more than the text of its key (a help text and a hint of the wizard) names that text itself
  const own = el.getAttribute(SOURCE_TEXT_ATTRIBUTE);
  if (own !== null) return own.replace(/\s+/g, ' ').trim();
  let copy = el;
  if (el.querySelector(DECORATION)) {
    copy = el.cloneNode(true) as Element;
    copy.querySelectorAll(DECORATION).forEach(x => x.remove());
  }
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
};
const marked = () => [...root().querySelectorAll<HTMLElement>(`[${SOURCE_ATTRIBUTE}]`)];
const under = (path: string, src: string) => src.startsWith(path + '.') || src.startsWith(path + '[');

/**
 * The element that shows a path best: the part with that path; else the first part inside it (the path
 * of a map, such as `questions.amount`); else the nearest part around it (a key that the page does not
 * show, such as `questions.amount.display`). Hidden parts come last.
 */
function find(path: string): HTMLElement | null {
  const els = marked();
  const pick = (list: HTMLElement[]) => list.find(visible) ?? list[0] ?? null;
  const exact = els.filter(el => el.getAttribute(SOURCE_ATTRIBUTE) === path);
  if (exact.length) return pick(exact);
  const inside = els.filter(el => under(path, el.getAttribute(SOURCE_ATTRIBUTE)!));
  if (inside.length) return pick(inside);
  let best: HTMLElement | null = null, length = 0;
  for (const el of els) {
    const src = el.getAttribute(SOURCE_ATTRIBUTE)!;
    if (under(src, path) && src.length > length && visible(el)) { best = el; length = src.length; }
  }
  return best;
}

/** Puts the marks of the selection and of the cursor of the sidecar on the page. */
function showMarks() {
  for (const el of root().querySelectorAll(`[${PICKED}], [${HERE}]`)) { el.removeAttribute(PICKED); el.removeAttribute(HERE); }
  for (const p of picked) find(p)?.setAttribute(PICKED, '');
  for (const p of here) find(p)?.setAttribute(HERE, '');
}

let queued = false;
/** After a draw: mark the page again, then tell the workbench, so that its tool bar can move. */
function redrawn() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    if (current) markPage(root(), current.wizard);
    showMarks();
    moveListener?.();
  });
}

/** Opens the closed sections around an element, so that it can be seen: `details`, and the disclosures of the wizard (a button and a hidden body). */
function reveal(el: HTMLElement, scroll: boolean) {
  for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])') ?? null) (d as HTMLDetailsElement).open = true;
  for (let b = el.closest<HTMLElement>('.wz-disclosure-body[hidden]'); b; b = b.parentElement?.closest<HTMLElement>('.wz-disclosure-body[hidden]') ?? null) {
    // the button of the disclosure opens it, so that its own state (aria-expanded) stays right
    const button = b.id ? root().querySelector<HTMLElement>(`[aria-controls="${CSS.escape(b.id)}"]`) : null;
    if (button) button.click();
    else b.hidden = false;
  }
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const api = {
  /** Start a wizard in the frame. The one that ran before is removed. Throws when the wizard cannot start. */
  mount(options: MountOptions): WizardHandle {
    api.clear();
    current = mountWizard(root(), options);
    observer = new MutationObserver(redrawn);
    observer.observe(root(), { childList: true, subtree: true });
    redrawn();
    return current;
  },
  clear() {
    observer?.disconnect();
    observer = null;
    try { current?.destroy(); } catch { /* the page goes on */ }
    current = null;
    root().replaceChildren();
  },
  /** The workbench hears here when the user picks a part of the page, or clicks next to the parts. */
  onPick(listener: ((e: PickEvent) => void) | null) { pickListener = listener; },
  /** The workbench hears here when the parts move: a scroll, a new size or a new draw. */
  onMove(listener: (() => void) | null) { moveListener = listener; },
  /** Marks the picked parts. Gives the part of the first path, or null when the page does not show it. */
  pick(paths: string[]): PickedPart | null {
    picked = [...paths];
    showMarks();
    const el = paths.length ? find(paths[0]) : null;
    return el ? { path: paths[0], text: textOf(el), box: boxOf(el) } : null;
  },
  /**
   * Marks the place of the cursor of the sidecar and scrolls to it. Gives false when the page does not
   * show that path (then the workbench can go to the page that shows it).
   */
  here(path: string | null, exact = false): boolean {
    const el = path ? find(path) : null;
    const src = el?.getAttribute(SOURCE_ATTRIBUTE) ?? '';
    // "nearest part around it" only counts when the page shows the key of the question, the step or the result
    const near = !!el && (!exact || src === path || under(path!, src) || (under(src, path!) && src.split(/[.[]/).length >= 2));
    // a closed section opens; a part that a condition (showIf) hides stays hidden, so the page does not show it now
    if (near) reveal(el!, false);
    const fits = near && shown(el!);
    here = fits && path ? [path] : [];
    showMarks();
    if (fits) el!.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return fits;
  },
  /** The text of a part on the page now (a new draw can change it), or null when the page does not show it. */
  textAt(path: string): string | null { const el = find(path); return el ? textOf(el) : null; },
  /** True when the page has the part of this path, but a condition (showIf) hides it now. */
  hidden(path: string): boolean {
    const el = find(path);
    const src = el?.getAttribute(SOURCE_ATTRIBUTE) ?? '';
    return !!el && (src === path || under(path, src)) && !shown(el);
  },
  /** The place of a picked part on the page now (it moves with a scroll), or null. */
  boxOf(path: string): Box | null { const el = find(path); return el && visible(el) ? boxOf(el) : null; },
  /** The paths that the page shows now (for the tests). */
  paths(): string[] { return [...new Set(marked().map(el => el.getAttribute(SOURCE_ATTRIBUTE)!))]; },
};
export type WizardFrameApi = typeof api;
(window as unknown as { DmnWizardFrame: WizardFrameApi }).DmnWizardFrame = api;

// ------------------------------------------------------------------ picking a part

/** Answers, buttons, links and fields: a plain click on them works as in the built file. */
const INTERACTIVE = 'button, a[href], input, select, textarea, label, summary, [role="button"], [contenteditable]';
/** A text without a key in the sidecar: the nearest element that holds a line of text. */
const TEXT = 'p, h1, h2, h3, h4, li, dt, dd, legend, figcaption, blockquote, .wz-row-label, .wz-option-label, .wz-option-desc';

function partAt(target: Element | null): PickedPart | null {
  if (!target || !root().contains(target)) return null;
  const el = target.closest<HTMLElement>(`[${SOURCE_ATTRIBUTE}]`);
  if (el) return { path: el.getAttribute(SOURCE_ATTRIBUTE), text: textOf(el), box: boxOf(el) };
  const text = target.closest<HTMLElement>(TEXT);
  return text && textOf(text) ? { path: null, text: textOf(text), box: boxOf(text) } : null;
}

// Shift and a click would select text in the page
document.addEventListener('mousedown', e => { if ((e.shiftKey || e.altKey) && pickListener && partAt(e.target as Element)) e.preventDefault(); }, true);
// A click in the page is a test of the wizard: the mark of the cursor of the sidecar goes, so that the page looks as in the built file.
document.addEventListener('pointerdown', () => { if (here.length) { here = []; showMarks(); } }, true);
document.addEventListener('click', e => {
  if (!pickListener || !current) return;
  const target = e.target as Element;
  const key = e.altKey || e.shiftKey;
  if (!key && target.closest(INTERACTIVE)) return;
  // a selected text stays selected: the user wants to copy it
  if (!key && String(window.getSelection() ?? '').trim()) return;
  const part = partAt(target);
  if (key && part) { e.preventDefault(); e.stopPropagation(); }
  pickListener({ part, add: e.shiftKey && !!part, menu: null });
}, true);
document.addEventListener('contextmenu', e => {
  const part = pickListener && current ? partAt(e.target as Element) : null;
  if (!part) return;
  e.preventDefault();
  pickListener!({ part, add: false, menu: { x: e.clientX, y: e.clientY } });
}, true);
window.addEventListener('scroll', () => moveListener?.(), { capture: true, passive: true });
window.addEventListener('resize', () => moveListener?.());
// Alt held down: the parts that can be picked show a dotted line
const holding = (on: boolean) => document.documentElement.classList.toggle('wb-picking', on && !!pickListener);
window.addEventListener('keyup', e => { if (e.key === 'Alt') holding(false); });
window.addEventListener('blur', () => holding(false));

// The shortcuts of the workbench work while the focus is in the preview.
window.addEventListener('keydown', e => {
  if (e.key === 'Alt') holding(true);
  // a tip of the wizard takes its Escape first; an open dialog closes with it
  if (e.key === 'Escape' && picked.length && pickListener && !e.defaultPrevented && !document.querySelector('dialog[open]')) { pickListener({ part: null, add: false, menu: null }); return; }
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const forward = (mod && ['s', 'k', 'i', '/'].includes(key)) || (e.altKey && !mod && ['1', '2', '3', '4'].includes(e.key));
  if (!forward || window.parent === window) return;
  e.preventDefault();
  window.parent.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
});
