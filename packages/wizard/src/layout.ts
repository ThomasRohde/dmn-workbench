/**
 * Parts of the layouts of `look.layout` that both modes use. The focus layout has the route behind a
 * button in the header: the button opens the route in a dialog at the side.
 */
import { h, icon } from './dom';

export interface RouteButtonOptions {
  /** The name of the route, on the button and as the title of the dialog. */
  label: string;
  /** How far the user is, for example "3 answers". Empty for none. */
  count: string;
  /** The word for the button that closes the dialog. */
  close: string;
  /** Makes the content of the dialog when it opens: the route as it is then. */
  content: () => HTMLElement;
}

/**
 * The button of the focus layout that opens the route. The dialog is a `<dialog>` that opens with
 * `showModal`: the browser keeps the focus in it, Escape closes it, and the focus goes back to the button.
 * A sandboxed frame allows it: it is not one of the dialogs that need "allow-modals". The dialog is in the
 * root of the wizard, so the style of the wizard applies, and a new page removes it.
 *
 * A row of the route that goes somewhere (back to an answer, or to a section of the page) closes the
 * dialog first. Then the page behind it is not inert, and the action can move the focus there.
 */
export function routeButton(options: RouteButtonOptions): HTMLButtonElement {
  const button = h(
    'button',
    { type: 'button', class: 'wz-btn wz-btn-ghost wz-btn-sm wz-route-btn', 'data-action': 'route', 'aria-haspopup': 'dialog' },
    icon('text'),
    h('span', { class: 'wz-route-btn-label' }, options.label),
    options.count ? h('span', { class: 'wz-route-btn-count' }, options.count) : null,
  ) as HTMLButtonElement;
  button.addEventListener('click', () => openRoute(button, options));
  return button;
}

export interface NarrowButtonOptions extends RouteButtonOptions {
  /** Where the user is, in large text: the step or the part on the page. */
  here: string;
  /** Under it: "Step 4 of 5", or "11 answers". */
  where: string;
  /** The state of each step, for the small bar of a form: done, now or later. */
  bar?: ('done' | 'now' | 'later')[];
}

/** A bar with more steps than this is one line that fills up, not a dot for each step. */
const NARROW_DOTS_MAX = 10;

/** The small progress bar of the narrow button: a dot for each step, or one line for a long form. */
function narrowBar(bar: readonly ('done' | 'now' | 'later')[]): HTMLElement | null {
  if (!bar.length) return null;
  if (bar.length <= NARROW_DOTS_MAX) return h('span', { class: 'wz-narrow-bar', 'aria-hidden': 'true' }, bar.map((state) => h('i', { class: `is-${state}` })));
  const done = bar.filter((state) => state === 'done').length + (bar.includes('now') ? 0.5 : 0);
  const fill = h('i', { class: 'is-done' });
  fill.style.setProperty('width', `${Math.round((done / bar.length) * 100)}%`);
  return h('span', { class: 'wz-narrow-bar is-line', 'aria-hidden': 'true' }, fill);
}

/**
 * The navigation of a narrow wizard (less than 480 px wide), in all styles: one button above the card with the
 * place of the user. It opens the route in the same dialog as the focus layout. In a narrow wizard the dialog
 * comes from the bottom (the style of `data-w="xs"`).
 */
export function narrowButton(options: NarrowButtonOptions): HTMLButtonElement {
  const button = h(
    'button',
    { type: 'button', class: 'wz-narrow-nav', 'data-action': 'route', 'aria-haspopup': 'dialog' },
    h('span', { class: 'wz-narrow-text' }, h('span', { class: 'wz-narrow-here' }, options.here), options.where ? h('span', { class: 'wz-narrow-where' }, options.where) : null),
    narrowBar(options.bar ?? []),
    h('span', { class: 'wz-narrow-open' }, options.label, icon('chevron', 14)),
  ) as HTMLButtonElement;
  button.addEventListener('click', () => openRoute(button, options));
  return button;
}

/** Opens the route in a dialog. The focus goes back to `opener` when the dialog closes. */
function openRoute(opener: HTMLElement, options: RouteButtonOptions): void {
  const root = opener.closest<HTMLElement>('.wz');
  if (!root) return;
  const closeButton = h('button', { type: 'button', class: 'wz-icon-btn', 'data-action': 'close-route', 'aria-label': options.close, title: options.close }, icon('cross'));
  const dialog = h(
    'dialog',
    { class: 'wz-drawer', 'aria-label': options.label },
    h('div', { class: 'wz-drawer-box' }, h('div', { class: 'wz-drawer-head' }, h('h2', { class: 'wz-drawer-title' }, options.label, options.count ? h('span', { class: 'wz-route-count' }, options.count) : null), closeButton), h('div', { class: 'wz-drawer-body' }, options.content())),
  ) as HTMLDialogElement;
  const close = () => {
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    dialog.remove();
  };
  closeButton.addEventListener('click', close);
  // a click on the dark part around the box
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  // capture: before the row does its action
  dialog.addEventListener(
    'click',
    (e) => {
      const row = (e.target as Element | null)?.closest?.('button.wz-row');
      if (row && !row.hasAttribute('aria-expanded')) close();
    },
    true,
  );
  // Escape: the browser closes the dialog. Then it is removed too.
  dialog.addEventListener('close', () => dialog.remove());
  root.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else {
    // an old browser: an open dialog without the modal part
    dialog.setAttribute('open', '');
    closeButton.focus();
  }
}
