/**
 * The part of a DMN Workbench host that does not depend on the program around it.
 * A host (the Copilot canvas extension, later a desktop app) gives the places of its files and its assistant,
 * and gets a running workbench with the actions for that assistant.
 */
export { HOST_VERSION } from './version';
export { ACTIONS, text, type Action, type ActionInfo } from './actions';
export { cleanRoot, fail, insideRoot, isModelFile, isServiceFile, isSidecarFile, isTestsFile, isTextFile, isWizardHtml, listModels, modelHead, modelIndex, walkFiles, writeNew, writeReplacing, type FoundFile, type HttpError, type InsideRootOptions } from './files';
export { MAX_TEXT_BYTES, fileTag, readTagged, removeTagged, writeTagged } from './folder-files';
export { EXPORT_KINDS, isExportFile, writeExport, type ExportKind } from './export-files';
export { watchFiles, type FileWatcher } from './watch';
export { buildOptionsOf, createWizardBuilder, isWizardScript, type BuildOptions, type WizardBuilder } from './wizard-build';
export { previewCopy, previewInfo, type PreviewInfo } from './wizard-preview';
export { startWorkbench, openWithSystem, PREVIEW_SANDBOX, ASSISTANT_KINDS, type AssistantKind, type AssistantPort, type Workbench, type WorkbenchOptions } from './server';
export { startDevServer, type DevOptions } from './dev';
export { MAX_VIEW_BYTES, mergeView, parseView, readView, replaceWith, viewScript, writeView, type ViewStore } from './view-store';
