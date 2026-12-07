/**
 * A proposal that waits is there again after the workbench was closed and opened, when the files are the same.
 * And "accepted" is not "saved": the workbench says so, and it can accept and save in one step.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { acceptProposal, evaluateAll, filesMark, getState, isDirty, keepWaiting, propose, rejectProposal, restoreWaiting, setState, update } from '../src/store';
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
