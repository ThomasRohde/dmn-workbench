/**
 * The renderer entry for a host page such as the workbench: adds the style once, then starts the wizard.
 */
import { mountWizardCore, type MountOptions, type WizardHandle } from './mount';
import { injectWizardStyles } from './styles';

export type { MountOptions, WizardHandle } from './mount';
export { mountWizardCore } from './mount';
export { WIZARD_CSS, injectWizardStyles } from './styles';
export { renderGuided } from './render-guided';
export { renderForm } from './render-form';

export interface MountWithStyleOptions extends MountOptions {
  /** `inject` (default) adds the wizard style to the document once. `none` when the host adds `WIZARD_CSS` itself. */
  styles?: 'inject' | 'none';
}

/**
 * Starts a wizard inside `container`. Works for both modes: a guided sidecar gives the guided
 * questionnaire, a form sidecar (or none) gives the form wizard.
 */
export function mountWizard(container: HTMLElement, options: MountWithStyleOptions): WizardHandle {
  if (options.styles !== 'none') injectWizardStyles(container.ownerDocument);
  return mountWizardCore(container, options);
}
