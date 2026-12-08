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
  button.addEventListener('click', () => {
    const root = button.closest<HTMLElement>('.wz');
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
  });
  return button;
}
