/**
 * Small DOM helpers for the renderer. No framework. No inline style attributes, so the page
 * works under a strict Content-Security-Policy.
 */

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
const ICONS: Record<string, string> = {
  chevron: 'M6 3.5 10.5 8 6 12.5',
  back: 'M10 3.5 5.5 8 10 12.5',
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  cross: 'M4 4l8 8M12 4l-8 8',
  question: 'M6 6.2a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.6M8 11.9v.1',
  dash: 'M4 8h8',
  clock: 'M8 4.5V8l2.2 1.6M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
  wrench: 'M9.5 2.5a3.5 3.5 0 0 0-3.2 4.9L2.5 11.2l2.3 2.3 3.8-3.8a3.5 3.5 0 0 0 4.9-3.2l-2.2 1.7-1.8-1.8 1.7-2.2a3.5 3.5 0 0 0-1.7-1.7Z',
  plus: 'M8 3.5v9M3.5 8h9',
  copy: 'M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z',
  download: 'M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10',
  print: 'M4.5 6V2.5h7V6M4.5 11.5h-2V6h11v5.5h-2M4.5 9.5h7v4h-7z',
  restart: 'M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.8h2.8',
  info: 'M8 7.2v4M8 4.6v.1M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
  star: 'M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4L2.2 6.4l4-.6z',
  up: 'M8 12.5v-9M4.5 7 8 3.5 11.5 7',
  down: 'M8 3.5v9M4.5 9 8 12.5 11.5 9',
  trash: 'M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9M6.8 7.2v3.6M9.2 7.2v3.6',
  wand: 'M2.5 13.5 9.5 6.5M11 2.5v2M10 3.5h2M13 7v2M12 8h2M5.5 2.5v1.6M4.7 3.3h1.6',
  text: 'M3 4h10M3 8h10M3 12h6',
  send: 'M13.5 2.5 7 9M13.5 2.5 9.5 13.5 7 9 2.5 6.5z',
};

/** A small line icon. It is decoration: the text next to it carries the meaning. */
export function icon(name: keyof typeof ICONS | string, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', `wz-icon wz-icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[name] ?? ICONS.dash);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5');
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
