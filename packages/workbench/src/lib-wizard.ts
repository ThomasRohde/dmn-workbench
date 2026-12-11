/**
 * Not a part of the page. The build uses this file to put the wizard code (the plan of a form, the check of a
 * sidecar, the renderer) into a file of its own, so that no built file is larger than the limit of the Copilot
 * app: see build.mjs.
 */
export * as wizard from '@dmn-workbench/wizard';
export * as wizardRender from '@dmn-workbench/wizard/render';
export * as decider from '@dmn-workbench/wizard/decision/decider';
export * as serviceFile from '@dmn-workbench/wizard/decision/service-file';
