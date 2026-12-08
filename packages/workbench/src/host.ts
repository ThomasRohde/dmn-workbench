/** Browser port used by hosts that embed the shared editor. */
import { getState, setState, openFile } from './store';
export { buildSnapshot, leaveModel, refreshFiles, toast, wizardContextText } from './store';
export { setCompanions } from './companions';
export { parseDmn } from './engine';
export type { AgentRequest, ExportKind, ExportResult, FileEntry, ServerEvents, ServerInfo, WizardBuild } from './api';
export type HostApi = typeof import('./api');

export const editorLoaded = () => !!getState().model && !getState().loadError;
/** The path of the model that the page has open, or null. */
export const openModelPath = () => getState().filePath;
/** True while the page shows that the open model changed on disk and the user has not chosen yet. */
export const diskChangedShown = () => getState().diskChanged;
export const saving = () => getState().saving;
export const waitingProposal = () => !!getState().proposal;
export const hasAsk = (id: string) => getState().asks.some(ask => ask.id === id);
export async function switchEditorDocument(model: string) {
  const { info } = getState();
  setState({ asks: [], ask: null, answerOpen: false, decided: [], proposalOptions: [], wizardBuild: null,
    info: info && { ...info, workspace: model } });
  await openFile(model);
}
export { chatName } from './chat-name';
