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
    case 'get_proposal_status': return { waiting: state.proposal, decided: state.decidedProposals };
    default: throw new Error('Unknown snapshot action: ' + action);
  }
}
