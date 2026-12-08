/**
 * Small DOM helpers for the renderer. No framework. No inline style attributes, so the page
 * works under a strict Content-Security-Policy.
 */
import { ICONS, isIconName } from './icons';

type Child = Node | string | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/** Creates an element. `on*` props are listeners, `class` is the class name, true/false toggle an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key === 'class') el.className = String(value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: Child) {
  if (children === null || children === undefined || children === false) return;
  if (Array.isArray(children)) children.forEach((c) => append(parent, c));
  else parent.appendChild(typeof children === 'string' ? document.createTextNode(children) : children);
}

const SVG = 'http://www.w3.org/2000/svg';

/** A small line icon. It is decoration: the text next to it carries the meaning. A large icon keeps a thin line. */
export function icon(name: string, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  // a name that is not a built-in icon (a wizard that was not checked) shows the dash, with its class
  const shown = isIconName(name) ? name : 'dash';
  svg.setAttribute('class', `wz-icon wz-icon-${shown}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[shown]!);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  if (size > 16) {
    // the line stays about 2 pixels wide in a tile, not 1.5 times the scale
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    path.setAttribute('stroke-width', String(Math.min(2.25, 1.5 + (size - 16) / 24)));
  } else path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

let counter = 0;
/** A unique id for aria links. */
export const uid = (prefix: string) => `${prefix}-${++counter}`;

/** A section that opens and closes. It stays in the page when closed, so the print style can show it. */
export function disclosure(title: Child, body: HTMLElement, options: { open?: boolean; class?: string; onToggle?: (open: boolean) => void } = {}): HTMLElement {
  const id = uid('wz-d');
  body.id = id;
  body.classList.add('wz-disclosure-body');
  body.hidden = !options.open;
  const button = h('button', { type: 'button', class: 'wz-disclosure-button', 'aria-expanded': String(!!options.open), 'aria-controls': id }, icon('chevron'), h('span', null, title));
  button.addEventListener('click', () => {
    const open = !!body.hidden;
    body.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    options.onToggle?.(open);
  });
  return h('div', { class: `wz-disclosure ${options.class ?? ''}`.trim() }, button, body);
}

/** True when the page runs in a frame without its own origin (a sandboxed iframe): no clipboard, downloads or print. */
export function isSandboxedFrame(win: Window = window): boolean {
  let framed = true;
  try {
    framed = win.self !== win.top;
  } catch {
    framed = true;
  }
  let opaque = false;
  try {
    opaque = win.origin === 'null' || win.location.origin === 'null';
  } catch {
    opaque = true;
  }
  return framed && opaque;
}

/** The selected text of a text box: start, end and direction. */
export type TextSelection = [number, number, 'forward' | 'backward' | 'none'];

/** The selected text of a control, or null for a control with no text selection (a date box, a radio button, a list box). */
export function selectionOf(el: Element | null | undefined): TextSelection | null {
  const box = el as HTMLInputElement | null | undefined;
  if (!box || typeof box.setSelectionRange !== 'function') return null;
  try {
    if (box.selectionStart === null || box.selectionEnd === null) return null;
    return [box.selectionStart, box.selectionEnd, box.selectionDirection ?? 'none'];
  } catch {
    return null;
  }
}

/** Puts back the selected text of a control. A control with no text selection is left as it is. */
export function setSelection(el: Element | null | undefined, range: TextSelection | null) {
  const box = el as HTMLInputElement | null | undefined;
  if (!box || !range || typeof box.setSelectionRange !== 'function') return;
  try {
    box.setSelectionRange(range[0], range[1], range[2]);
  } catch {
    // no text selection in this kind of control
  }
}
