/**
 * A proposal that waits is there again after the workbench was closed and opened, when the files are the same.
 * And "accepted" is not "saved": the workbench says so, and it can accept and save in one step.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { acceptProposal, answerLimit, evaluateAll, filesMark, getState, isDirty, keepWaiting, propose, rejectProposal, restoreWaiting, setState, update } from '../src/store';
import { setImportedModels } from '../src/imports/registry';
import { parseTests } from '../src/tests-file';
import { snapshotAnswer } from '../../host-core/src/snapshot';

const here = dirname(fileURLToPath(import.meta.url));
const sample = (name: string) => readFileSync(resolve(here, '../samples', name), 'utf8').replace(/\r\n/g, '\n');
const KEY = 'dmnwb.waitingProposal';
const PATH = 'models/loan-pre-approval.dmn';

/** The model as it is after the file was opened: nothing waits, nothing is changed. */
function open() {
  const model = engine.parseDmn(sample('loan-pre-approval.dmn')).model!;
  const tests = parseTests(sample('loan-pre-approval.tests.yaml')).doc;
  setState({
    ready: false, model, tests, filePath: PATH, sidecar: null, ...evaluateAll(model, tests),
    selectedId: null, selectedIds: [], selectedLink: null, caseIndex: 0, view: 'split', showTypes: false,
    proposal: null, proposalOptions: [], acceptedNote: null, decided: [], asks: [], undo: [], redo: [], rev: 0, savedRev: 0, toast: null,
  });
}
const rename = { title: 'A clearer name', operations: [{ op: 'rename_element', element: 'Affordability', name: 'Can pay' }] };
/** Make the proposal and keep it, as the workbench does when it could read the files. */
async function proposeAndKeep(input: object, mark = 'm1') {
  propose(structuredClone(input) as never);
  const stamp = getState().proposal!.id.replace(/-\d+$/, '');
  return keepWaiting(structuredClone(input) as never, stamp, mark);
}

beforeEach(() => {
  const items = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => { items.set(k, String(v)); }, removeItem: (k: string) => { items.delete(k); },
  };
  open();
});

describe('a proposal that waits', () => {
  it('has the answers of its review again, with their test cases (since 1.28.0)', async () => {
    const score = { title: 'Score from 600', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 2, column: 1, text: '[600..720)' }] };
    expect(await proposeAndKeep(score)).toBe(true);
    const q = getState().proposal!.review!.limits.findIndex(x => x.limit === 600);
    expect(q).toBeGreaterThanOrEqual(0);
    const medium = getState().proposal!.review!.limits[q].choices.findIndex(c => c.value === 'Medium');
    answerLimit(q, 1, medium);
    answerLimit(q, 2, 'unclear');
    const before = getState().proposal!;
    expect(before.tests.cases.some(c => c.name.endsWith('(review)'))).toBe(true);
    // closed and opened again: the proposal, the answers and the test case of the answer are there
    open();
    expect(await restoreWaiting(PATH, 'm1')).toBe(true);
    const after = getState().proposal!;
    expect(after.answers).toEqual(before.answers);
    expect(after.tests.cases.map(c => c.name)).toEqual(before.tests.cases.map(c => c.name));
    // an answer taken back is not there after the next opening
    answerLimit(q, 1, null);
    answerLimit(q, 2, null);
    open();
    expect(await restoreWaiting(PATH, 'm1')).toBe(true);
    expect(getState().proposal!.answers ?? {}).toEqual({});
  });
  it('is not read from an entry that has no time or no title', async () => {
    expect(await proposeAndKeep(rename)).toBe(true);
    const entry = JSON.parse(localStorage.getItem(KEY)!);
    open();
    localStorage.setItem(KEY, JSON.stringify({ ...entry, at: undefined }));
    expect(await restoreWaiting(PATH, 'm1')).toBe(false);
    localStorage.setItem(KEY, JSON.stringify({ ...entry, title: undefined }));
    expect(await restoreWaiting(PATH, 'm1')).toBe(false);
    expect(getState().proposal).toBeNull();
  });
  it('is not kept without the texts of the files, and no file is read for the mark', async () => {
    const asked: string[] = [];
    (globalThis as { fetch?: unknown }).fetch = async (url: string) => { asked.push(String(url)); return { ok: false, status: 404, json: async () => ({}) }; };
    try {
      propose(structuredClone(rename) as never);
      const stamp = getState().proposal!.id.replace(/-\d+$/, '');
      expect(await keepWaiting(structuredClone(rename) as never, stamp)).toBe(false);
      expect(asked).toEqual([]);
    } finally { delete (globalThis as { fetch?: unknown }).fetch; }
  });
  it('is there again when it adds an import and uses an element of the imported model', async () => {
    const files: Record<string, string> = { 'models/rates.dmn': sample('rates.dmn') };
    (globalThis as { fetch?: unknown }).fetch = async (url: string) => {
      const u = String(url);
      const json = u === 'api/models' ? { models: [{ path: 'models/rates.dmn', namespace: '', name: 'rates' }] }
        : u.startsWith('api/file?path=') ? (c => c === undefined ? null : { path: u, content: c, mtime: 1 })(files[decodeURIComponent(u.slice('api/file?path='.length))]) : null;
      return { ok: json !== null, status: json === null ? 404 : 200, json: async () => json ?? {} };
    };
    try {
      const model = engine.parseDmn(sample('order-price.dmn')).model!;
      const tests = parseTests(sample('order-price.tests.yaml')).doc;
      const price = model.drgElements.find(e => e.kind === 'decision')!;
      const openOrder = () => setState({ model: engine.parseDmn(sample('order-price.dmn')).model!, tests, filePath: 'models/order-price.dmn', proposal: null, proposalOptions: [], undo: [], redo: [], rev: 0, savedRev: 0, ...evaluateAll(model, tests) });
      openOrder();
      const input = { title: 'Use the base rate', operations: [{ op: 'add_import', file: 'models/rates.dmn' }, { op: 'add_requirement', element: price.name, requires: 'rates.Base rate' }] };
      // as the workbench does: the operations are made complete (the namespace is put in), then the proposal is made and kept
      const { prepareImportOperations } = await import('../src/imports/state');
      await prepareImportOperations(input);
      expect((input.operations[0] as { namespace?: string }).namespace).toBeTruthy();
      expect(await proposeAndKeep(input)).toBe(true);
      // closed and opened: the model is new, and the imported models are those of the saved file (none)
      openOrder();
      setImportedModels({});
      expect(await restoreWaiting('models/order-price.dmn', 'm1')).toBe(true);
      expect(getState().proposal?.title).toBe('Use the base rate');
    } finally { delete (globalThis as { fetch?: unknown }).fetch; }
  });
  it('is there again after the model was opened again, with the same id', async () => {
    expect(await proposeAndKeep(rename)).toBe(true);
    const id = getState().proposal!.id;
    open();
    expect(getState().proposal).toBeNull();
    expect(await restoreWaiting(PATH, 'm1')).toBe(true);
    const p = getState().proposal!;
    expect(p.id).toBe(id);
    expect(p.title).toBe('A clearer name');
    expect(p.model.drgElements.some(e => e.name === 'Can pay')).toBe(true);
    expect(getState().model!.drgElements.some(e => e.name === 'Can pay')).toBe(false);
    expect(getState().toast?.text).toContain('It is here again');
    // it can be accepted as before
    expect(acceptProposal()).toBe(true);
    expect(getState().model!.drgElements.some(e => e.name === 'Can pay')).toBe(true);
  });
  it('comes back with all its alternatives', async () => {
    await proposeAndKeep({ title: 'Two names', alternatives: [rename, { title: 'Another name', operations: [{ op: 'rename_element', element: 'Affordability', name: 'Able to pay' }] }] });
    const ids = getState().proposalOptions.map(p => p.id);
    expect(ids).toHaveLength(2);
    open();
    expect(await restoreWaiting(PATH, 'm1')).toBe(true);
    expect(getState().proposalOptions.map(p => p.id)).toEqual(ids);
  });
  it('is dropped with a message when the files changed', async () => {
    await proposeAndKeep(rename);
    open();
    expect(await restoreWaiting(PATH, 'm2')).toBe(false);
    expect(getState().proposal).toBeNull();
    expect(getState().toast?.text).toContain('the files of the model changed');
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('stays for its own model while another model is open', async () => {
    await proposeAndKeep(rename);
    open();
    expect(await restoreWaiting('models/other.dmn', 'm1')).toBe(false);
    expect(getState().toast).toBeNull();
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(await restoreWaiting(PATH, 'm1')).toBe(true);
  });
  it('is not kept after it was accepted or rejected', async () => {
    await proposeAndKeep(rename);
    rejectProposal();
    expect(localStorage.getItem(KEY)).toBeNull();
    await proposeAndKeep(rename);
    acceptProposal();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('is not kept when the model has unsaved changes: the files are not what the proposal was made from', async () => {
    update('A change of the user', model => { model.name = 'Changed'; });
    expect(isDirty()).toBe(true);
    expect(await proposeAndKeep(rename)).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('is not kept when it is too large for the store', async () => {
    expect(await proposeAndKeep({ ...rename, description: 'x'.repeat(200_000) })).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('is not kept after two weeks', async () => {
    await proposeAndKeep(rename);
    const entry = JSON.parse(localStorage.getItem(KEY)!);
    localStorage.setItem(KEY, JSON.stringify({ ...entry, at: Date.now() - 15 * 24 * 60 * 60 * 1000 }));
    open();
    expect(await restoreWaiting(PATH, 'm1')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it('a store with other content does no harm', async () => {
    localStorage.setItem(KEY, '{"path": 5');
    expect(await restoreWaiting(PATH, 'm1')).toBe(false);
    localStorage.setItem(KEY, JSON.stringify({ path: PATH, mark: 'm1', stamp: 'p1', title: 'T', workspace: '', at: Date.now(), input: { operations: [{ op: 'no such operation' }] } }));
    expect(await restoreWaiting(PATH, 'm1')).toBe(false);
    expect(getState().proposal).toBeNull();
  });
});

describe('the mark of the files', () => {
  it('is the same for the same texts, with each kind of line end', () => {
    expect(filesMark('a\nb', 't', null)).toBe(filesMark('a\r\nb', 't', null));
  });
  it('changes with each file, and a missing file is not an empty file', () => {
    const base = filesMark('a', 't', 's');
    expect(filesMark('b', 't', 's')).not.toBe(base);
    expect(filesMark('a', 'u', 's')).not.toBe(base);
    expect(filesMark('a', 't', 'r')).not.toBe(base);
    expect(filesMark('a', '', null)).not.toBe(filesMark('a', null, ''));
  });
});

describe('accepted is not saved', () => {
  it('the workbench keeps a note after the accept, until the model changes again', () => {
    propose(structuredClone(rename) as never);
    expect(acceptProposal()).toBe(true);
    const s = getState();
    expect(s.acceptedNote).toEqual({ title: 'A clearer name', rev: s.rev });
    expect(isDirty()).toBe(true);
    expect(s.toast?.text).toContain('not saved yet');
  });
  it('a new proposal takes the note away', () => {
    propose(structuredClone(rename) as never);
    acceptProposal();
    propose({ title: 'Back', operations: [{ op: 'rename_element', element: 'Can pay', name: 'Affordability' }] } as never);
    expect(getState().acceptedNote).toBeNull();
  });
  it('the assistant is told that the files do not have the accepted change', () => {
    const state = { file: PATH, view: 'split', engine: 'real', summary: null, selection: null, tests: null, proposal: null, decidedProposals: [{ id: 'p1', title: 'T', status: 'accepted' }] };
    const unsaved = snapshotAnswer('get_proposal_status', { ...state, unsavedChanges: true }) as { note?: string; unsavedChanges: boolean };
    expect(unsaved.unsavedChanges).toBe(true);
    expect(unsaved.note).toContain('not saved');
    const saved = snapshotAnswer('get_proposal_status', { ...state, unsavedChanges: false }) as { note?: string };
    expect(saved.note).toBeUndefined();
    const rejected = snapshotAnswer('get_proposal_status', { ...state, unsavedChanges: true, decidedProposals: [{ id: 'p1', title: 'T', status: 'rejected' }] }) as { note?: string };
    expect(rejected.note).toBeUndefined();
  });
});
