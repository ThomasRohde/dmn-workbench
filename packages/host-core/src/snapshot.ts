/** Answers shared by page-backed hosts. This module can also run in a browser. */
interface PageSnapshot {
  file: unknown; view: unknown; engine: unknown; unsavedChanges: boolean;
  summary: object | null; selection: object | null; tests: unknown; proposal: unknown; decidedProposals: unknown;
}
export function snapshotAnswer(action: string, state: PageSnapshot) {
  switch (action) {
    case 'get_model_summary': return { file: state.file, unsavedChanges: state.unsavedChanges, engine: state.engine,
      ...state.summary, tests: state.tests, proposal: state.proposal, decidedProposals: state.decidedProposals };
    case 'get_selection': return { file: state.file, view: state.view, ...state.selection };
    case 'get_proposal_status': {
      // "accepted" is not "saved": the files have the change only after the user saves
      const accepted = Array.isArray(state.decidedProposals) && state.decidedProposals.some(d => (d as { status?: unknown } | null)?.status === 'accepted');
      return {
        waiting: state.proposal, decided: state.decidedProposals, unsavedChanges: state.unsavedChanges,
        ...(state.unsavedChanges && accepted ? { note: 'The model in the workbench has changes that are not saved. An accepted proposal is in the files only after the user saves (Ctrl S, or "Accept and save"). build_wizard and each tool that reads the files use the saved files. Ask the user to save before you build.' } : {}),
      };
    }
    default: throw new Error('Unknown snapshot action: ' + action);
  }
}
