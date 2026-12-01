/**
 * The script of the preview frame in the Wizard view (wizard-frame.html).
 *
 * The wizard runs in a frame of its own, with the renderer of `@dmn-workbench/wizard`: the same
 * code that goes into the built HTML file. So its style cannot leak into the workbench, the
 * workbench style cannot leak into it, and its layout follows the width of the preview and not
 * the width of the whole panel. The workbench page calls `DmnWizardFrame.mount` and hands in its
 * own engine module, so both use one engine.
 */
import { mountWizard, type MountOptions, type WizardHandle } from '@dmn-workbench/wizard/render';

let current: WizardHandle | null = null;
const root = () => document.getElementById('wizard-root')!;

const api = {
  /** Start a wizard in the frame. The one that ran before is removed. Throws when the wizard cannot start. */
  mount(options: MountOptions): WizardHandle {
    api.clear();
    current = mountWizard(root(), options);
    return current;
  },
  clear() {
    try { current?.destroy(); } catch { /* the page goes on */ }
    current = null;
    root().replaceChildren();
  },
};
export type WizardFrameApi = typeof api;
(window as unknown as { DmnWizardFrame: WizardFrameApi }).DmnWizardFrame = api;

// The shortcuts of the workbench work while the focus is in the preview.
window.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const forward = (mod && ['s', 'k', 'i', '/'].includes(key)) || (e.altKey && !mod && ['1', '2', '3', '4'].includes(e.key));
  if (!forward || window.parent === window) return;
  e.preventDefault();
  window.parent.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
});
