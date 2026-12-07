/**
 * "?" tips: a button that opens a small floating text next to it.
 *
 * - A click, a tap, Enter or Space opens it. Hover does not, because a touch screen has no hover.
 * - Escape, a click outside, the × button or focus that goes on to another part of the page closes it.
 * - One tip is open at a time.
 * - The tip floats above or below the part of the page that it explains (its zone), and never over it.
 * - The text goes into a live region next to the button, so that a screen reader reads it, and the
 *   links and the × of the tip come next in the Tab order.
 * - The place is set through the style properties of the element, which a strict Content-Security-Policy allows.
 */
import { h, icon, isSandboxedFrame, uid } from './dom';
import { richText, type RichOptions } from './md';
import type { Labels } from './types';

export interface TipWords {
  help: string;
  close: string;
  copyAddress: string;
  copied: string;
  copyManual: string;
}

/** The words of a tip, from the labels of the wizard. */
export const tipWords = (L: Labels): TipWords => ({ help: L.help, close: L.close, copyAddress: L.copyAddress, copied: L.copied, copyManual: L.copyAddressManual });

export interface TipOptions {
  /** The name of the button for a screen reader. Default: the word "Help". */
  name?: string;
  /** Words in place of the "?": the button is a marked term in a text (glossary). */
  term?: string;
  /** A heading in the tip, for example the term of a glossary entry. */
  title?: string;
  /** A line under the text, for example where a definition comes from. */
  note?: string;
  /** The part of the page that the tip must not cover. Default: the button. */
  zone?: () => Element | null;
  /** Where the tip goes first: below its zone (default) or above it. */
  prefer?: 'below' | 'above';
}

export interface Tip {
  /** The "?" button. Put it next to what it explains. */
  button: HTMLButtonElement;
  /** The live region that holds the open tip. Put it after the block that holds the button. */
  slot: HTMLElement;
}

interface OpenTip {
  button: HTMLButtonElement;
  bubble: HTMLElement;
  close: (focusButton: boolean) => void;
  zone?: () => Element | null;
  prefer?: 'below' | 'above';
}

let current: OpenTip | null = null;
let listening = false;

/** Closes the open tip, if there is one. */
export function closeTips(focusButton = false) {
  current?.close(focusButton);
}

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('pointerdown', (e) => {
    if (!current) return;
    const target = e.target as Node | null;
    if (target && (current.bubble.contains(target) || current.button.contains(target))) return;
    current.close(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !current) return;
    const inside = current.bubble.contains(document.activeElement) || current.button === document.activeElement;
    e.preventDefault();
    e.stopPropagation();
    current.close(inside);
  }, true);
  document.addEventListener('focusin', (e) => {
    if (!current) return;
    const target = e.target as Node | null;
    if (target && (current.bubble.contains(target) || current.button.contains(target))) return;
    current.close(false);
  });
  window.addEventListener('resize', () => current && place(current));
  window.addEventListener('scroll', (e) => {
    // a long tip scrolls inside itself: that does not move it
    if (current && !(e.target instanceof Node && current.bubble.contains(e.target))) place(current);
  }, { capture: true, passive: true });
}

const GAP = 6;
const MARGIN = 8;
/** The lowest height of a tip that has too little room: it scrolls inside itself. */
const MIN_ROOM = 96;

/** Puts the tip above or below its zone, inside the window. */
function place(open: OpenTip) {
  const { button, bubble } = open;
  if (!button.isConnected) {
    open.close(false);
    return;
  }
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const b = button.getBoundingClientRect();
  // the full height is measured with no limit: keep the place where the user scrolled to in the tip
  const scrolled = bubble.scrollTop;
  bubble.style.maxHeight = '';
  const width = Math.min(bubble.offsetWidth || 320, vw - 2 * MARGIN);
  const height = bubble.offsetHeight;
  /** The room above and below a part of the page (and the "?"). */
  const roomOf = (z: DOMRect) => {
    const top = Math.min(z.top, b.top);
    const bottom = Math.max(z.bottom, b.bottom);
    return { top, bottom, below: vh - bottom - GAP - MARGIN, above: top - GAP - MARGIN };
  };
  let r = roomOf((open.zone?.() ?? button).getBoundingClientRect());
  // A zone that fills the window (a tall field) leaves no room on either side: then the tip only keeps clear of the "?".
  if (Math.max(r.below, r.above) < Math.min(height, MIN_ROOM)) r = roomOf(b);
  const first = open.prefer ?? 'below';
  let side: 'below' | 'above' = first;
  if ((first === 'below' ? r.below : r.above) < height) side = (first === 'below' ? r.above : r.below) >= height ? (first === 'below' ? 'above' : 'below') : r.below >= r.above ? 'below' : 'above';
  const room = side === 'below' ? r.below : r.above;
  const shown = Math.min(height, Math.max(room, MIN_ROOM), vh - 2 * MARGIN);
  if (shown < height) bubble.style.maxHeight = `${shown}px`;
  // never outside the window, also when there is too little room
  const y = Math.max(MARGIN, Math.min(side === 'below' ? r.bottom + GAP : r.top - GAP - shown, vh - MARGIN - shown));
  // the middle of the tip at the "?", but inside the window
  const x = Math.max(MARGIN, Math.min(b.left + b.width / 2 - width / 2, vw - width - MARGIN));
  bubble.style.top = `${Math.round(y)}px`;
  bubble.style.left = `${Math.round(x)}px`;
  bubble.scrollTop = scrolled;
  bubble.dataset.side = side;
}

/** A "?" button and its tip. `text` is the small Markdown part. */
export function tip(text: string, words: TipWords, options: TipOptions = {}): Tip {
  listen();
  const id = uid('wz-tip');
  const button = (
    options.term !== undefined
      ? h('button', { type: 'button', class: 'wz-term', 'aria-expanded': 'false', 'aria-controls': id, 'data-tip': id }, options.term)
      : h('button', { type: 'button', class: 'wz-tip-btn', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': options.name ?? words.help, 'data-tip': id }, icon('question', 18))
  ) as HTMLButtonElement;
  // a span: the slot can stand in a line of text, next to a marked term
  const slot = h('span', { class: options.term !== undefined ? 'wz-tip-slot wz-tip-slot-inline' : 'wz-tip-slot', role: 'status' });
  const rich: RichOptions = { canOpen: !isSandboxedFrame(), words };

  const close = (focusButton: boolean) => {
    if (current?.button !== button) return;
    current = null;
    slot.replaceChildren();
    button.setAttribute('aria-expanded', 'false');
    if (focusButton && button.isConnected) button.focus();
  };
  const open = () => {
    current?.close(false);
    const bubble = h(
      'div',
      { class: 'wz-tip', id, 'data-tip-for': id },
      options.title ? h('p', { class: 'wz-tip-title' }, options.title) : null,
      richText(text, rich),
      options.note ? h('p', { class: 'wz-tip-note' }, options.note) : null,
      h('button', { type: 'button', class: 'wz-tip-close', 'aria-label': words.close, title: words.close, onClick: () => close(true) }, icon('cross', 14)),
    );
    const entry: OpenTip = { button, bubble, close, zone: options.zone, prefer: options.prefer };
    current = entry;
    slot.replaceChildren(bubble);
    button.setAttribute('aria-expanded', 'true');
    place(entry);
  };
  button.addEventListener('click', (e) => {
    // a "?" inside a label or a heading must not do what a click on that does
    e.preventDefault();
    e.stopPropagation();
    if (current?.button === button) close(false);
    else open();
  });
  return { button, slot };
}
