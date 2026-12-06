/** Browser port used by hosts that embed the shared editor. */
import { getState, setState, openFile } from './store';
import { parseTests, stringifyTests } from './tests-file';
export { buildSnapshot, leaveModel, toast } from './store';
export { setCompanions } from './companions';
export { parseDmn } from './engine';
export type { AgentRequest, FileEntry, ServerEvents, ServerInfo, WizardBuild } from './api';
export type HostApi = typeof import('./api');

export const editorLoaded = () => !!getState().model && !getState().loadError;
export const saving = () => getState().saving;
export const waitingProposal = () => !!getState().proposal;
export const hasAsk = (id: string) => getState().asks.some(ask => ask.id === id);
export async function switchEditorDocument(model: string) {
  const { info } = getState();
  setState({ asks: [], ask: null, answerOpen: false, decided: [], proposalOptions: [], wizardBuild: null,
    info: info && { ...info, workspace: model } });
  await openFile(model);
}

export const normalizedTests = (source: string, model: string) => stringifyTests(parseTests(source).doc, model);
export function companionsChanged(model: string, baseline: string) {
  const s = getState();
  return s.sidecar !== s.sidecarSaved || (!s.testsError && stringifyTests(s.tests, model) !== baseline);
}
