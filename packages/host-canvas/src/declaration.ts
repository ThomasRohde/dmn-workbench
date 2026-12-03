/**
 * What the Copilot app must know about the canvas before the extension program runs: its name, its description,
 * its icon, its input and its actions. There are two users of this one declaration, so that they cannot differ:
 *
 * - extension.ts adds the handlers and registers the canvas with the Copilot SDK;
 * - build.mjs writes it to extension.json. With that file the Copilot app lists the canvas without a start of
 *   the extension program, and starts the program when the canvas or one of its actions is used.
 */
import { ACTIONS, text } from '@dmn-workbench/host-core';

export const canvasDeclaration = {
  id: 'dmn-workbench',
  displayName: 'DMN Workbench',
  description: 'Build, check, test and explain DMN decision models (decision tables, FEEL, BKMs) with a diagram, editors and live test results. Read with get_model_summary, get_element, get_neighbourhood and get_rule; change only with propose_change. The user can send ready-made requests from the canvas: answer them as the request says.',
  // The path is from the folder of extension.mjs. The Copilot app takes a .png file only: with another kind of
  // file the extension does not load ("canvas dmn-workbench icon must be a .png").
  icon: 'icon.png',
  inputSchema: { type: 'object', properties: { file: { ...text, description: 'Optional: path of a .dmn file to open, relative to the workspace root.' } } },
  actions: ACTIONS.map(({ group, description, ...action }) => ({ ...action, description: `[${group}] ${description}` })),
};

/** The content of extension.json. The Copilot app refuses the file when it has a field that it does not know. */
export const extensionManifest = {
  version: 1,
  initialization: 'module',
  canvases: [canvasDeclaration],
};
