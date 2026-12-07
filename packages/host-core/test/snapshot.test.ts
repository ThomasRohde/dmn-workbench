import { expect, it } from 'vitest';
import { snapshotAnswer } from '../src/snapshot';

it('maps the page snapshot to the same public action answers for every host', () => {
  const snapshot = { file: 'loan.dmn', view: 'map', unsavedChanges: true, engine: 'real',
    summary: { name: 'Loan', elements: [], tests: { total: 1 } }, tests: { total: 1, cases: ['loan'] },
    selection: { element: 'risk', testCase: 'loan' }, proposal: null, decidedProposals: [] };
  expect(snapshotAnswer('get_model_summary', snapshot)).toEqual({ file: 'loan.dmn', unsavedChanges: true,
    engine: 'real', name: 'Loan', elements: [], tests: snapshot.tests, proposal: null, decidedProposals: [] });
  expect(snapshotAnswer('get_selection', snapshot)).toEqual({ file: 'loan.dmn', view: 'map', ...snapshot.selection });
  expect(snapshotAnswer('get_proposal_status', snapshot)).toEqual({ waiting: null, decided: [], unsavedChanges: true });
});
