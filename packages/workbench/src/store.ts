/**
 * The one place that holds the workbench state: the open file, the model, the tests, the selection,
 * undo and redo, and the test results. Components read it with `useStore()` and change it with the
 * functions below.
 */
import { useEffect, useState } from 'preact/hooks';
import * as api from './api';
import * as engine from './engine';
import type { DmnModel, Issue, EvaluationResult } from './engine';
import { parseTests, stringifyTests, testsPathFor, matchesExpected, type TestsDoc, type TestCase } from './tests-file';
import { syncDiagram, autoLayout } from './diagram';
import { findNode, decisionsOf, inputsOf, exprOf, neighbours, describeLogic, fieldsOf, baseType, allowedList, type AnyNode } from './model-ops';
import { applyOperations, describeChanges, type Change, type Operation } from './proposals';

declare const __ENGINE__: string;

export type View = 'map' | 'focus' | 'split' | 'wizard';
export interface Check { expected: unknown; actual: unknown; pass: boolean }
export interface CaseResult {
  evaluation: EvaluationResult | null;
  error?: string;
  /** By decision name: what the case expects and what came out. */
  checks: Record<string, Check>;
  /** null when the case expects nothing. */
  pass: boolean | null;
}
export interface Proposal {
  id: string; title: string; description: string;
  model: DmnModel; tests: TestsDoc;
  changes: Change[]; results: CaseResult[]; issues: Issue[];
}
interface Snapshot { model: DmnModel; tests: TestsDoc; rev: number; label: string; key?: string; at: number }

export interface State {
  ready: boolean;
  info: api.ServerInfo | null;
  files: api.FileEntry[];
  filePath: string | null;
  loadError: string | null;
  model: DmnModel | null;
  tests: TestsDoc;
  testsError: string | null;
  undo: Snapshot[]; redo: Snapshot[];
  rev: number; savedRev: number; saving: boolean;
  diskChanged: boolean;
  view: View;
  selectedId: string | null;
  selectedLink: string | null;
  showTypes: boolean;
  caseIndex: number;
  results: CaseResult[];
  issues: Issue[];
  proposal: Proposal | null;
  decided: { id: string; title: string; status: 'accepted' | 'rejected' }[];
  goTo: boolean;
  editCase: number | null;
  railOpen: boolean;
  toast: { text: string; kind: 'info' | 'error'; at: number } | null;
  engine: string;
}

let state: State = {
  ready: false, info: null, files: [], filePath: null, loadError: null, model: null, tests: { cases: [] }, testsError: null,
  undo: [], redo: [], rev: 0, savedRev: 0, saving: false, diskChanged: false,
  view: 'split', selectedId: null, selectedLink: null, showTypes: false, caseIndex: 0, results: [], issues: [],
  proposal: null, decided: [], goTo: false, editCase: null, railOpen: true, toast: null,
  engine: typeof __ENGINE__ === 'string' ? __ENGINE__ : 'real',
};
const listeners = new Set<() => void>();
let nextRev = 1;

export const getState = () => state;
export function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
  schedulePush();
}
export function useStore(): State {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force(n => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return state;
}
export const isDirty = (s: State = state) => s.rev !== s.savedRev;
export const selectedNode = (s: State = state): AnyNode | undefined => findNode(s.model, s.selectedId);
export const currentCase = (s: State = state): TestCase | undefined => s.tests.cases[s.caseIndex];
export const currentResult = (s: State = state): CaseResult | undefined => s.results[s.caseIndex];

export function toast(text: string, kind: 'info' | 'error' = 'info') {
  const at = Date.now();
  setState({ toast: { text, kind, at } });
  setTimeout(() => { if (state.toast?.at === at) setState({ toast: null }); }, kind === 'error' ? 6000 : 3200);
}

// ------------------------------------------------------------------ evaluation

/** Run every test case on the engine. All results in the workbench come from here. */
export function evaluateAll(model: DmnModel, tests: TestsDoc): { results: CaseResult[]; issues: Issue[] } {
  let issues: Issue[] = [];
  try { issues = engine.validateModel(model); } catch (e: any) { issues = [{ severity: 'error', code: 'ENGINE', message: 'The engine could not check the model: ' + e.message }]; }
  let runner: ReturnType<typeof engine.createEngine> | null = null;
  let fatal: string | undefined;
  try { runner = engine.createEngine(model); } catch (e: any) { fatal = String(e.message ?? e); }
  const results = tests.cases.map((c): CaseResult => {
    if (!runner) return { evaluation: null, error: fatal, checks: {}, pass: false };
    try {
      const evaluation = runner.evaluate(c.inputs ?? {});
      const checks: Record<string, Check> = {};
      for (const [name, expected] of Object.entries(c.expect ?? {})) {
        const known = name in evaluation.values;
        const actual = known ? evaluation.values[name] : undefined;
        checks[name] = { expected, actual, pass: known && matchesExpected(expected, actual) };
      }
      const list = Object.values(checks);
      return { evaluation, checks, pass: list.length ? list.every(k => k.pass) : null };
    } catch (e: any) {
      return { evaluation: null, error: String(e.message ?? e), checks: {}, pass: false };
    }
  });
  return { results, issues };
}

let evalTimer: ReturnType<typeof setTimeout> | undefined;
export function runNow() {
  clearTimeout(evalTimer);
  if (!state.model) return;
  setState(evaluateAll(state.model, state.tests));
}
function scheduleRun() {
  clearTimeout(evalTimer);
  evalTimer = setTimeout(runNow, 120);
}
export function testCounts(results: CaseResult[] = state.results) {
  return { total: results.length, passed: results.filter(r => r.pass === true).length, failed: results.filter(r => r.pass === false).length, open: results.filter(r => r.pass === null).length };
}

/** Show a value. The engine formats it; long decimals are cut for display only. */
export function show(value: unknown, max = 0): string {
  let text: string;
  try {
    text = typeof value === 'number' && !Number.isInteger(value) ? engine.formatValue(Number(value.toFixed(4))) : value === undefined ? '' : engine.formatValue(value as any);
  } catch { text = String(value); }
  return max && text.length > max ? text.slice(0, max - 1) + '…' : text;
}

// ------------------------------------------------------------------ changing the model

interface UpdateOptions { key?: string; moved?: Set<string>; place?: Record<string, { x: number; y: number }>; quiet?: boolean }

/**
 * Change the model and/or the tests as one undo step. `fn` gets copies that it can change freely.
 * Return a string from `fn` to stop the change and show that text as an error.
 */
export function update(label: string, fn: (model: DmnModel, tests: TestsDoc) => string | null | void, opts: UpdateOptions = {}): boolean {
  if (!state.model) return false;
  const model = structuredClone(state.model), tests = structuredClone(state.tests);
  const error = fn(model, tests);
  if (typeof error === 'string') { toast(error, 'error'); return false; }
  syncDiagram(model, opts);
  const last = state.undo[state.undo.length - 1];
  const now = Date.now();
  const merge = !!opts.key && last?.key === opts.key && now - last.at < 1500;
  const undo = merge ? [...state.undo.slice(0, -1), { ...last, at: now }] : [...state.undo.slice(-199), { model: state.model, tests: state.tests, rev: state.rev, label, key: opts.key, at: now }];
  const caseIndex = Math.min(state.caseIndex, Math.max(0, tests.cases.length - 1));
  setState({ model, tests, undo, redo: [], rev: nextRev++, caseIndex, selectedId: findNode(model, state.selectedId) ? state.selectedId : null, selectedLink: null });
  scheduleRun();
  return true;
}
export function undo() {
  const snap = state.undo[state.undo.length - 1];
  if (!snap || !state.model) return;
  setState({
    model: snap.model, tests: snap.tests, rev: snap.rev, undo: state.undo.slice(0, -1),
    redo: [...state.redo, { model: state.model, tests: state.tests, rev: state.rev, label: snap.label, at: Date.now() }],
    selectedId: findNode(snap.model, state.selectedId) ? state.selectedId : null, caseIndex: Math.min(state.caseIndex, Math.max(0, snap.tests.cases.length - 1)),
  });
  runNow();
  toast('Undo: ' + snap.label);
}
export function redo() {
  const snap = state.redo[state.redo.length - 1];
  if (!snap || !state.model) return;
  setState({
    model: snap.model, tests: snap.tests, rev: snap.rev, redo: state.redo.slice(0, -1),
    undo: [...state.undo, { model: state.model, tests: state.tests, rev: state.rev, label: snap.label, at: Date.now() }],
    selectedId: findNode(snap.model, state.selectedId) ? state.selectedId : null,
  });
  runNow();
  toast('Redo: ' + snap.label);
}

// ------------------------------------------------------------------ selection and views

export function select(id: string | null) { setState({ selectedId: id, selectedLink: null, showTypes: id ? false : state.showTypes }); }
export function selectLink(id: string | null) { setState({ selectedLink: id, selectedId: null }); }
export function setView(view: View) { setState({ view }); try { localStorage.setItem('dmnwb.view', view); } catch { /* private mode */ } }
/** Select a node and make sure the Focus editor shows it. */
export function openFocus(id: string, narrow = false) {
  setState({ selectedId: id, selectedLink: null, showTypes: false, view: narrow || state.view === 'map' || state.view === 'wizard' ? 'focus' : state.view });
}
export function openTypes(narrow = false) { setState({ showTypes: true, view: narrow || state.view === 'map' || state.view === 'wizard' ? 'focus' : state.view }); }
export function selectCase(i: number) { setState({ caseIndex: i }); }

// ------------------------------------------------------------------ files

export async function init() {
  try {
    const [info, files] = await Promise.all([api.getInfo(), api.listFiles()]);
    let view = state.view;
    try { view = (localStorage.getItem('dmnwb.view') as View) || view; } catch { /* ignore */ }
    setState({ info, files, view });
    const asked = new URLSearchParams(location.search).get('file');
    let last: string | null = null;
    try { last = localStorage.getItem('dmnwb.file:' + info.workspace); } catch { /* ignore */ }
    const pick = [asked, last].find(p => p && files.some(f => f.path === p)) ?? files.find(f => f.hasTests)?.path ?? files[0]?.path;
    if (pick) await openFile(pick); else setState({ ready: true });
  } catch (e: any) {
    setState({ ready: true, loadError: 'The workbench cannot reach its extension process. ' + e.message });
  }
  api.connectEvents({ onRequest: handleAgentRequest, onFileChanged });
}

export async function refreshFiles() { try { setState({ files: await api.listFiles() }); } catch { /* keep the old list */ } }

export async function openFile(path: string): Promise<void> {
  try {
    const file = await api.readFile(path);
    const parsed = engine.parseDmn(file.content);
    if (!parsed.model) {
      setState({ ready: true, filePath: path, model: null, loadError: parsed.issues.map(i => i.message).join(' ') || 'The file could not be read as DMN.' });
      return;
    }
    const testsFile = await api.readFileOrNull(testsPathFor(path));
    const { doc, error } = parseTests(testsFile?.content ?? '');
    const model = parsed.model;
    syncDiagram(model);
    const first = decisionsOf(model).find(d => !neighbours(model, d.id).usedBy.length) ?? model.drgElements[0];
    nextRev = 1;
    setState({
      ready: true, filePath: path, loadError: null, model, tests: doc, testsError: error ?? null, undo: [], redo: [], rev: 0, savedRev: 0, diskChanged: false,
      selectedId: first?.id ?? null, selectedLink: null, showTypes: false, caseIndex: 0, proposal: null, results: [], issues: [], editCase: null,
    });
    try { localStorage.setItem('dmnwb.file:' + (state.info?.workspace ?? ''), path); } catch { /* ignore */ }
    runNow();
    if (parsed.issues.length) toast(parsed.issues[0].message, 'error');
  } catch (e: any) {
    setState({ ready: true, loadError: `The file "${path}" could not be opened. ${e.message}` });
  }
}

export async function newModel(path: string, name: string) {
  const clean = path.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  const full = /\.dmn$/i.test(clean) ? clean : clean + '.dmn';
  if (state.files.some(f => f.path === full)) { toast(`The file "${full}" exists already.`, 'error'); return; }
  try {
    const model = engine.createModel(name || full.replace(/^.*\//, '').replace(/\.dmn$/i, ''));
    await api.writeFile(full, engine.serializeDmn(model));
    await refreshFiles();
    await openFile(full);
  } catch (e: any) { toast('The model could not be made. ' + e.message, 'error'); }
}

export async function save() {
  const { model, filePath } = state;
  if (!model || !filePath || state.saving) return;
  const rev = state.rev;
  setState({ saving: true });
  try {
    await api.writeFile(filePath, engine.serializeDmn(model));
    const testsPath = testsPathFor(filePath);
    const hasTestsFile = state.files.find(f => f.path === filePath)?.hasTests;
    if (state.tests.cases.length || hasTestsFile) await api.writeFile(testsPath, stringifyTests(state.tests, filePath.replace(/^.*\//, '')));
    setState({ saving: false, savedRev: rev, diskChanged: false });
    toast('Saved ' + filePath.replace(/^.*\//, ''));
    refreshFiles();
  } catch (e: any) {
    setState({ saving: false });
    toast('The file could not be saved. ' + e.message, 'error');
  }
}

function onFileChanged(path: string) {
  if (!state.filePath) return;
  if (path !== state.filePath && path !== testsPathFor(state.filePath)) { refreshFiles(); return; }
  if (state.saving) return;
  if (isDirty()) setState({ diskChanged: true });
  else openFileKeepingPlace(state.filePath);
}
export async function openFileKeepingPlace(path: string) {
  const keep = { selectedId: state.selectedId, caseIndex: state.caseIndex, showTypes: state.showTypes };
  await openFile(path);
  if (state.model) setState({ selectedId: findNode(state.model, keep.selectedId) ? keep.selectedId : state.selectedId, caseIndex: Math.min(keep.caseIndex, Math.max(0, state.tests.cases.length - 1)), showTypes: keep.showTypes });
}

// ------------------------------------------------------------------ test cases

/** A starting value for an input of the given type, so that a new case can run at once. */
export function blankValue(model: DmnModel, typeRef: string | undefined, depth = 0): unknown {
  const fields = fieldsOf(model, typeRef);
  if (fields.length && depth < 5) return Object.fromEntries(fields.map(f => [f.name, blankValue(model, f.typeRef, depth + 1)]));
  const allowed = allowedList(model, typeRef);
  if (allowed) return allowed[0];
  const base = baseType(model, typeRef);
  return base === 'number' ? 0 : base === 'boolean' ? false : base === 'string' ? '' : null;
}
export function addCase(copyFrom?: number) {
  let index = 0;
  update(copyFrom === undefined ? 'Add test case' : 'Copy test case', (model, tests) => {
    const src = copyFrom === undefined ? undefined : tests.cases[copyFrom];
    const names = new Set(tests.cases.map(c => c.name));
    let name = src ? src.name + ' (copy)' : `Case ${tests.cases.length + 1}`;
    while (names.has(name)) name += ' 2';
    const c: TestCase = src ? { ...structuredClone(src), name } : { name, inputs: Object.fromEntries(inputsOf(model).map(i => [i.name, blankValue(model, i.variable.typeRef)])), expect: {} };
    index = src ? copyFrom! + 1 : tests.cases.length;
    tests.cases.splice(index, 0, c);
  });
  setState({ caseIndex: index, editCase: index, railOpen: true });
}
export function deleteCase(i: number) {
  update('Delete test case', (_m, tests) => { tests.cases.splice(i, 1); });
  setState({ editCase: null });
}

// ------------------------------------------------------------------ proposals from the agent

export function propose(input: { title?: string; description?: string; dmn?: string; operations?: Operation[]; tests?: string }) {
  if (!state.model) throw new Error('No model is open in the workbench.');
  let model = structuredClone(state.model), tests = structuredClone(state.tests);
  if (typeof input.dmn === 'string' && input.dmn.trim()) {
    const parsed = engine.parseDmn(input.dmn);
    if (!parsed.model) throw new Error('The proposed DMN could not be read: ' + parsed.issues.map(i => i.message).join(' '));
    model = parsed.model;
    // keep the positions of nodes that exist already
    const oldShapes = new Map((state.model.diagrams[0]?.shapes ?? []).map(s => [s.dmnElementRef, s]));
    if (!model.diagrams.length || !model.diagrams[0].shapes.length) model.diagrams = [{ ...structuredClone(state.model.diagrams[0] ?? { shapes: [], edges: [] }), shapes: [...oldShapes.values()].filter(s => findNode(model, s.dmnElementRef)).map(s => structuredClone(s)), edges: [] }];
  }
  if (typeof input.tests === 'string' && input.tests.trim()) {
    const t = parseTests(input.tests);
    if (t.error) throw new Error(t.error);
    tests = t.doc;
  }
  if (Array.isArray(input.operations)) applyOperations(model, tests, input.operations);
  syncDiagram(model);
  const changes = describeChanges(state.model, model, state.tests, tests);
  if (!changes.length) throw new Error('The proposal does not change anything.');
  const proposal: Proposal = {
    id: 'p' + Date.now().toString(36), title: input.title?.trim() || 'Change from Copilot', description: input.description?.trim() ?? '',
    model, tests, changes, ...evaluateAll(model, tests),
  };
  const focusId = changes.find(c => c.elementId && findNode(state.model, c.elementId))?.elementId;
  setState({ proposal, ...(focusId ? { selectedId: focusId, showTypes: false } : {}) });
  const counts = testCounts(proposal.results);
  return {
    proposalId: proposal.id, status: 'waiting for the user to accept or reject',
    changes: changes.map(c => c.text),
    issues: proposal.issues.map(i => `${i.severity}: ${i.message}`),
    testsWithThisChange: { passed: counts.passed, failed: counts.failed, failedCases: tests.cases.filter((_c, i) => proposal.results[i]?.pass === false).map(c => c.name) },
  };
}
export function acceptProposal() {
  const p = state.proposal;
  if (!p) return;
  setState({ proposal: null, decided: [...state.decided.slice(-20), { id: p.id, title: p.title, status: 'accepted' }] });
  update('Accept: ' + p.title, (model, tests) => {
    for (const k of Object.keys(model)) delete (model as any)[k];
    Object.assign(model, structuredClone(p.model));
    for (const k of Object.keys(tests)) delete (tests as any)[k];
    Object.assign(tests, structuredClone(p.tests));
  });
  toast('The proposal is now part of the model. Undo takes it out again.');
}
export function rejectProposal() {
  const p = state.proposal;
  if (!p) return;
  setState({ proposal: null, decided: [...state.decided.slice(-20), { id: p.id, title: p.title, status: 'rejected' }] });
}

// ------------------------------------------------------------------ what the agent can see and ask

function describeElement(model: DmnModel, el: AnyNode, full: boolean) {
  if (el.kind === 'textAnnotation') return { id: el.id, kind: 'textAnnotation', text: el.text };
  const n = neighbours(model, el.id);
  const e = exprOf(el);
  const out: Record<string, unknown> = {
    id: el.id, name: el.name, kind: el.kind, typeRef: (el as any).variable?.typeRef, logic: describeLogic(el),
    reads: n.reads.map(x => x.name), calls: n.calls.map(x => x.name), usedBy: n.usedBy.map(x => x.name),
  };
  if (el.kind === 'bkm') out.parameters = (el.encapsulatedLogic?.parameters ?? []).map(p => ({ name: p.name, typeRef: p.typeRef }));
  if (full && e?.kind === 'literal') out.expression = e.text;
  if (e?.kind === 'decisionTable') {
    out.hitPolicy = e.hitPolicy;
    if (full) {
      out.inputs = e.inputs.map(i => i.expression.text);
      out.outputs = e.outputs.map((o, i) => o.name ?? `Output ${i + 1}`);
      out.rules = e.rules.map((r, i) => ({ rule: i + 1, when: r.inputEntries.map(c => c.text), then: r.outputEntries.map(c => c.text), note: r.annotationEntries.filter(Boolean).join('; ') || undefined }));
    }
  }
  return out;
}
function describeTests(s: State) {
  const counts = testCounts(s.results);
  return {
    ...counts,
    cases: s.tests.cases.map((c, i) => {
      const r = s.results[i];
      return {
        name: c.name, result: r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation', error: r?.error,
        failures: Object.entries(r?.checks ?? {}).filter(([, k]) => !k.pass).map(([decision, k]) => ({ decision, expected: k.expected, actual: k.actual === undefined ? 'no such decision' : k.actual })),
      };
    }),
  };
}
export function buildSnapshot(s: State = state) {
  const model = s.model;
  const selected = model ? findNode(model, s.selectedId) : undefined;
  const c = s.tests.cases[s.caseIndex], r = s.results[s.caseIndex];
  return {
    file: s.filePath, unsavedChanges: isDirty(s), engine: s.engine, view: s.view,
    summary: model ? {
      name: model.name,
      elements: [...model.drgElements, ...model.artifacts.filter(a => a.kind === 'textAnnotation')].map(el => describeElement(model, el as AnyNode, false)),
      dataTypes: model.itemDefinitions.map(d => ({ name: d.name, typeRef: d.typeRef, isCollection: d.isCollection || undefined, allowedValues: d.allowedValues?.text, fields: d.components.length ? d.components.map(f => ({ name: f.name, typeRef: f.typeRef, allowedValues: f.allowedValues?.text })) : undefined })),
      issues: s.issues.map(i => ({ severity: i.severity, message: i.message, element: i.elementName, cell: i.cell })),
      tests: { total: s.results.length, passed: testCounts(s.results).passed, failed: testCounts(s.results).failed },
    } : null,
    selection: model ? {
      element: selected ? describeElement(model, selected, true) : null,
      testCase: c ? { name: c.name, inputs: c.inputs, expect: c.expect, result: r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation', values: r?.evaluation?.values ?? null } : null,
    } : null,
    tests: describeTests(s),
    proposal: s.proposal ? { id: s.proposal.id, title: s.proposal.title, status: 'waiting' } : null,
    decidedProposals: s.decided,
  };
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { if (state.ready) api.pushState(buildSnapshot()); }, 200);
}

async function handleAgentRequest(req: api.AgentRequest): Promise<unknown> {
  const input = req.input ?? {};
  switch (req.action) {
    case 'open_file': {
      if (isDirty()) throw new Error('The open model has unsaved changes. Ask the user to save first.');
      await refreshFiles();
      await openFile(String(input.path));
      if (state.loadError) throw new Error(state.loadError);
      return buildSnapshot().summary;
    }
    case 'propose_change': return propose(input);
    case 'run_tests': runNow(); return describeTests(state);
    case 'get_model_xml': if (!state.model) throw new Error('No model is open.'); return { file: state.filePath, unsavedChanges: isDirty(), dmn: engine.serializeDmn(state.model), tests: stringifyTests(state.tests, state.filePath?.replace(/^.*\//, '')) };
    case 'select': {
      const el = state.model?.drgElements.find(e => e.name === input.element || e.id === input.element);
      if (input.element && !el) throw new Error(`There is no element with the name "${input.element}".`);
      if (el) openFocus(el.id);
      if (input.testCase !== undefined) { const i = state.tests.cases.findIndex(c => c.name === input.testCase); if (i < 0) throw new Error(`There is no test case with the name "${input.testCase}".`); selectCase(i); }
      return buildSnapshot().selection;
    }
    default: throw new Error(`The workbench does not know the action "${req.action}".`);
  }
}

export function layoutNow() {
  update('Auto layout', model => { model.diagrams[0] && (model.diagrams[0].edges = []); autoLayout(model); });
}
