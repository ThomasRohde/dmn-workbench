/**
 * The page of the preview frame in the Wizard view, as text.
 *
 * `null`: the host serves `wizard-frame.html` next to the workbench page (Copilot canvas, desktop app).
 * A host that is one HTML file and cannot serve a second page (a chat app) swaps this module at build
 * time for one that has the page with its script as text. The frame then gets it as `srcdoc`.
 */
export const wizardFrameDoc: string | null = null;
