import { chatHost } from './chat-name';
/**
 * The one place that holds the workbench state: the open file, the model, the tests, the selection,
 * undo and redo, and the test results. Components read it with `useStore()` and change it with the
 * functions below.
 */
import { isMarkdown } from './markdown';
import { askTile } from './tiles';
import { onThemeChange, setThemeByHost } from './theme';
import { useEffect, useState } from 'preact/hooks';
import * as api from './api';
import * as engine from './engine';
import type { DmnModel, Issue, EvaluationResult } from './engine';
import { parseTests, sameTests, stringifyTests, testsPathFor, matchesExpected, feelValueOf, detachCase, type TestsDoc, type TestCase } from './tests-file';
import { syncDiagram, autoLayout, type SyncOptions } from './diagram';
import { evaluateBatch } from './batch';
import { boxedView, elementText, keptXml, show, whyText } from './describe';
import { tableCheck, checkLabel, looseEnds } from './insight';
import { buildPrompt, type AskContext } from './ask';
import { findNode, decisionsOf, exprOf, neighbours, describeLogic, attachedTo, notesOf, notesOn, fieldsOf, baseType, allowedList, type AnyNode } from './model-ops';
import { applyOperations, describeChanges, type Change, type Operation } from './proposals';
import { answerCase, reviewChange, reviewForAgent, type Review } from './review';
import { loadSidecar, validateWizard, type Problem, type Sidecar } from '@dmn-workbench/wizard';
import { baseName, normalizeText, sidecarPathFor } from './wizard/files';
import { servicePathFor } from './companions';
import { runService, type ServiceRun } from './service-run';
import { parseServiceFile, serviceFileText, type ServiceFile } from '@dmn-workbench/wizard/decision/service-file';
import { keyLines, keyMap, numberedLines } from './wizard/key-lines';
import { applySidecarOperations, diffCounts, isSidecarOperation, lineDiff, nameChanges, renameInSidecar } from './wizard/sidecar-edit';
import { formStarter, guidedStarter } from './wizard/starter';
import { fieldsOfInput, modelFacts, resultValues } from './wizard/facts';
import { formatReference } from './wizard/schema';
import { agentExtras } from './copilot/agent';
import { hasChat, setAssistantKind, who } from './assistant';
import { mergeImportIssues, type ImportEntry } from './imports/load';
import { importedModels, importsVersion, importedByName, importedInfo } from './imports/registry';
import { describeImportChanges } from './imports/ops';
import { importsMaybeChanged, loadImportsOf, applyLoadedImports, onImportFileChanged, describeImports, prepareImportOperations, importableModels, importedNames, homeOf, issueText } from './imports/state';

import { caseNotes, noteFields, warningsOf, warningNote, type CaseNotes } from './input-check';
import { coverage } from './coverage';

declare const __ENGINE__: string;

export type View = 'map' | 'focus' | 'split' | 'wizard' | 'help';
export interface Check { expected: unknown; actual: unknown; pass: boolean }
export interface CaseResult {
  evaluation: EvaluationResult | null;
  error?: string;
  /** By decision name: what the case expects and what came out. */
  checks: Record<string, Check>;
  /** null when the case expects nothing. */
  pass: boolean | null;
  /**
   * Why the case fails as the chosen decision service runs it (since 1.19): the build of a package would stop at
   * this case. See service-run.ts. With a chosen service, `pass` is the verdict of the service run.
   */
  serviceFail?: string;
  /** What is wrong with the input values, and the problems of the evaluation. A warning does not make a case fail. */
  notes?: CaseNotes;
}
export interface Proposal {
  id: string; title: string; description: string;
  model: DmnModel; tests: TestsDoc;
  /** The sidecar text with the proposal. The same text as now when the proposal does not change it. */
  sidecar: string | null;
  changes: Change[]; results: CaseResult[]; issues: Issue[];
  /** The revision of the model, tests and sidecar that the proposal was made from. */
  baseRev: number;
  /** The request from the canvas that this proposal answers, when the workbench knows it. */
  source?: { title: string; actionId?: string };
  /** The review: what changes for the test cases as they were, and the questions at the limits (since 1.28.0). */
  review?: Review;
  /** The answers of the user to the limit questions, by `question:case`: the place of the choice, or 'unclear'. */
  answers?: Record<string, number | 'unclear'>;
  /** The test cases that the answers made, by `question:case`. They are new test cases of the proposal. */
  made?: Record<string, string>;
}
/** The check of the wizard: the model as XML, the sidecar as data, and the problems. */
export interface WizardCheck {
  xml: string;
  mode: 'guided' | 'form';
  ok: boolean;
  /** The checked sidecar. Null for a form wizard without a sidecar. Missing when there is an error. */
  sidecar?: Sidecar | null;
  problems: Problem[];
  /** Where each path of the sidecar is in its text (1-based line and column). */
  positions: Map<string, { line: number; column: number }>;
  /** The imported models that the wizard needs (the loaded ones). */
  imports: DmnModel[];
}
/** One request that was sent to Copilot from the canvas, and what came back. */
export interface AskEntry {
  id: string; title: string; prompt: string; at: number;
  /** waiting: the agent works. answered: `text` is its answer. chat: the answer is in the chat. offline: not connected (dev server). */
  status: 'waiting' | 'answered' | 'chat' | 'error' | 'offline';
  text: string;
  /** Set when the request came from a Copilot action of the canvas: the action, what it was about, and what kind of answer it expects. */
  actionId?: string; about?: string; expects?: string;
  /** A short name that the agent passes back with its proposal (requestRef). */
  ref?: string;
}
export type AskMeta = Pick<AskEntry, 'actionId' | 'about' | 'expects' | 'ref'>;
export interface ConfirmAction { label: string; kind?: 'primary' | 'danger'; run?: () => void | Promise<unknown> }
export interface Confirm { title: string; text: string; actions: ConfirmAction[] }
interface Snapshot { model: DmnModel; tests: TestsDoc; sidecar: string | null; rev: number; label: string; key?: string; at: number }

/** What the Wizard view shows, and what the user picked there. The assistant reads it with get_selection. */
export interface WizardPlace {
  /** The page of the preview, in words: question “amount”, step 2 of 4, the result. */
  page: string;
  /** The parts picked in the preview: the path of each one in the sidecar (null for a text from the model) and its text on the screen. */
  parts: { path: string | null; text: string }[];
  /** The answers that lead to the page, in words. */
  route: string[];
  /** The key at the cursor of the sidecar text, after the user put the cursor there. */
  cursor: string | null;
}

/** The filters of Go to: the kinds of items that it lists. */
export type GoToGroup = 'all' | 'decision' | 'input' | 'knowledge' | 'type' | 'case' | 'file' | 'assistant' | 'command' | 'help';

export interface State {
  ready: boolean;
  info: api.ServerInfo | null;
  files: api.FileEntry[];
  filePath: string | null;
  loadError: string | null;
  model: DmnModel | null;
  tests: TestsDoc;
  testsError: string | null;
  /** The text of the wizard sidecar (<name>.wizard.yaml). Null when the model has no sidecar. */
  sidecar: string | null;
  /** The sidecar text that is on disk. */
  sidecarSaved: string | null;
  /**
   * The text of the service file (<name>.service.yaml) as it is on disk, since 1.19: what a build exports from the
   * model. Null when the model has none. The Export dialog writes it at once: it is not part of Undo or of Save.
   */
  serviceText: string | null;
  /** The test cases as the chosen decision service runs them, when the service file chooses one. */
  serviceRun: ServiceRun | null;
  /** The result of the last "Build HTML file". */
  wizardBuild: (api.WizardBuild & { at: number }) | { error: string; at: number } | null;
  building: boolean;
  /** A place in the sidecar that the editor must show (1-based line and column). */
  sidecarJump: { line: number; column: number; at: number } | null;
  undo: Snapshot[]; redo: Snapshot[];
  rev: number; savedRev: number; saving: boolean;
  diskChanged: boolean;
  view: View;
  selectedId: string | null;
  /** All nodes that are selected on the Map. `selectedId` is the main one (the one that Focus shows). */
  selectedIds: string[];
  selectedLink: string | null;
  showTypes: boolean;
  caseIndex: number;
  results: CaseResult[];
  issues: Issue[];
  proposal: Proposal | null;
  /** The proposal that was accepted last, until it is saved or the model changes again: the bar that says "not saved yet". */
  acceptedNote: { title: string; rev: number } | null;
  /** All choices, when Copilot proposed more than one way. `proposal` is the one that is shown. */
  proposalOptions: Proposal[];
  /** The window "Review the change" of the proposal is open. */
  reviewOpen: boolean;
  decided: { id: string; title: string; status: 'accepted' | 'rejected'; reviewAnswers?: ReviewAnswer[] }[];
  /** Go to (Ctrl K) is open. A group opens it with that filter, for example `file` from the name of the model. */
  goTo: boolean | GoToGroup;
  /** The Export dialog is open. */
  exportOpen: boolean;
  /** The Coverage view is open. */
  coverageOpen: boolean;
  exploreOpen?: 'compare' | 'challenge' | 'replay';
  policyOpen?: 'ask' | 'answers' | 'teach' | 'clause';
  tablePaste?: import('./table-range').PasteReview;
  layoutsOpen?: boolean;
  walk?: 'lesson' | 'present';
  comparison?: import('./explore').Comparison;
  /** The editor for the sources of a rule (with `rule`, from 0) or of an element is open. */
  sourcesEdit: { elementId: string; rule?: number } | null;
  editCase: number | null;
  railOpen: boolean;
  toast: { text: string; kind: 'info' | 'error'; at: number } | null;
  engine: string;
  /** The Ask Copilot box is open, for this context. */
  ask: AskContext | null;
  asks: AskEntry[];
  answerOpen: boolean;
  confirm: Confirm | null;
  help: boolean;
  /** Rules that are marked in the table of an element, for example the rules of an overlap. */
  flagged: { elementId: string; rules: number[]; label: string } | null;
  /** The imports of the open model, with the file that was found for each. */
  imports: ImportEntry[];
  /** The problems with loading the imported models. */
  importIssues: Issue[];
  /** The workspace path of each loaded imported model, by namespace. */
  importPaths: Record<string, string>;
  /** Counts the loads of the imported models: views that show imported elements paint again when it changes. */
  importsRev: number;
  /** The Imports panel is open. */
  importsPanel: boolean;
  /** The decisions of imported models that have a column in the test rail (their ids). */
  railImported: string[];
  /** What the Wizard view shows and what the user picked there. Null while the Wizard view is closed. */
  wizardPlace: WizardPlace | null;
  /** A key of the sidecar that the assistant asked to show (select {sidecarPath}). The Wizard view answers with wizardShown. */
  wizardShow: { path: string; at: number } | null;
}

let state: State = {
  ready: false, info: null, files: [], filePath: null, loadError: null, model: null, tests: { cases: [] }, testsError: null,
  sidecar: null, sidecarSaved: null, serviceText: null, serviceRun: null, wizardBuild: null, building: false, sidecarJump: null,
  undo: [], redo: [], rev: 0, savedRev: 0, saving: false, diskChanged: false,
  view: 'split', selectedId: null, selectedIds: [], selectedLink: null, showTypes: false, caseIndex: 0, results: [], issues: [],
  proposal: null, acceptedNote: null, proposalOptions: [], reviewOpen: false, decided: [], goTo: false, exportOpen: false, coverageOpen: false, sourcesEdit: null, editCase: null, railOpen: true, toast: null,
  ask: null, asks: [], answerOpen: false, confirm: null, help: false, flagged: null,
  imports: [], importIssues: [], importPaths: {}, importsRev: 0, importsPanel: false, railImported: [],
  wizardPlace: null, wizardShow: null,
  engine: typeof __ENGINE__ === 'string' ? __ENGINE__ : 'real',
};
const listeners = new Set<() => void>();
let nextRev = 1;

export const getState = () => state;
export function setState(patch: Partial<State>) {
  if ((patch.rev !== undefined && patch.rev !== state.rev) || (patch.filePath !== undefined && patch.filePath !== state.filePath)
    || (patch.importsRev !== undefined && patch.importsRev !== state.importsRev) || (patch.caseIndex !== undefined && patch.caseIndex !== state.caseIndex)) {
    patch = { ...patch, comparison: undefined, exploreOpen: undefined, policyOpen: undefined, tablePaste: undefined, walk: undefined };
  }
  if (patch.proposal || patch.selectedId !== undefined && patch.selectedId !== state.selectedId) patch = { ...patch, tablePaste: undefined };
  state = { ...state, ...patch };
  listeners.forEach(l => l());
  schedulePush();
}
/** The Wizard view tells what it shows and what is picked. Only a real change goes to the state (and to the assistant). */
export function setWizardPlace(place: WizardPlace | null) {
  if (JSON.stringify(place) !== JSON.stringify(state.wizardPlace)) setState({ wizardPlace: place });
}
const showWaits = new Map<number, (shown: boolean | 'hidden') => void>();
/**
 * The Wizard view did what select {sidecarPath} asked: `shown` is true when the page of the preview shows the key,
 * 'hidden' when the page has it but a condition (showIf) hides it now.
 */
export function wizardShown(at: number, shown: boolean | 'hidden') {
  showWaits.get(at)?.(shown);
  showWaits.delete(at);
  if (state.wizardShow?.at === at) setState({ wizardShow: null });
}
let showCount = 0;

// the theme changed (the choice of the user, or the system): draw again, so that the selector shows it
onThemeChange(() => { listeners.forEach(l => l()); });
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

const issueKey = (i: Issue) => [i.modelNamespace ?? '', i.code, i.elementId ?? '', i.message].join('\u0001');

/** The service file of the open model, read (the same text gives the same object). */
let serviceRead: { text: string | null; file?: ServiceFile; problems: Problem[] } = { text: null, problems: [] };
export function serviceChoice(s: State = state): { file?: ServiceFile; problems: Problem[] } {
  if (serviceRead.text !== s.serviceText) serviceRead = { text: s.serviceText, ...(s.serviceText === null ? { problems: [] } : parseServiceFile(s.serviceText, s.filePath ? servicePathFor(s.filePath) : 'service.yaml')) };
  return serviceRead;
}

/** Run every test case on the engine. All results in the workbench come from here. */
export function evaluateAll(model: DmnModel, tests: TestsDoc): { results: CaseResult[]; issues: Issue[]; serviceRun: ServiceRun | null } {
  let issues: Issue[] = [];
  try { issues = engine.validateModel(model); } catch (e: any) { issues = [{ severity: 'error', code: 'ENGINE', message: 'The engine could not check the model: ' + e.message }]; }
  let runner: ReturnType<typeof engine.createEngine> | null = null;
  let fatal: string | undefined;
  // `now:` at the top of the test file: the time for now() and today() in every case, as in `dmn test`
  // with its offset: today() is the date at that offset, and a date alone is 00:00 UTC, as in `dmn test` and
  // the APM package (since 1.17.5). A text that `dmn` refuses (no offset) gives the time of the run.
  const text = typeof tests.extra?.now === 'string' ? tests.extra.now : undefined;
  const read = text !== undefined ? engine.parseClock(text) : undefined;
  const clock = read ? read.now : text !== undefined && !Number.isNaN(new Date(text).getTime()) ? new Date(text) : undefined;
  const nowOffset = read?.nowOffset;
  try { runner = engine.createEngine(model, clock ? { now: clock, ...(nowOffset !== undefined ? { nowOffset } : {}) } : undefined); } catch (e: any) { fatal = String(e.message ?? e); }
  const modelProblems = new Set(issues.map(i => i.message));
  const results = tests.cases.map((c): CaseResult => {
    if (!runner) return { evaluation: null, error: fatal, checks: {}, pass: false };
    try {
      const evaluation = runner.evaluate(c.inputs ?? {});
      const checks: Record<string, Check> = {};
      for (const [name, expected] of Object.entries(c.expect ?? {})) {
        const known = name in evaluation.values;
        const actual = known ? evaluation.values[name] : undefined;
        checks[name] = { expected, actual, pass: known && matchesExpected(expected, actual, feelValueOf(evaluation, name)) };
      }
      const list = Object.values(checks);
      return { evaluation, checks, pass: list.length ? list.every(k => k.pass) : null, notes: caseNotes(model, c.inputs, evaluation, modelProblems, runner as never) };
    } catch (e: any) {
      return { evaluation: null, error: String(e.message ?? e), checks: {}, pass: false };
    }
  });
  // the problems with loading the imports come first; the check does not say the same thing again.
  // The type warnings come last: they are warnings only, and they never stop anything.
  // Then the problems that the imported models have themselves, each with the name of its model.
  const own = mergeImportIssues(state.importIssues, issues);
  const said = new Set(own.map(issueKey));
  const imported = engine.importedModelIssues(model).filter(i => !said.has(issueKey(i)));
  // The chosen decision service runs the cases as a build does, and its verdict is the verdict of the rail: a case
  // that the build stops at fails here, and a case that the build accepts passes. The values in the rail stay those
  // of the whole model, which works out the input decisions of the service itself; a remark says so where they differ.
  const service = serviceChoice().file?.service;
  const serviceRun = service && tests.cases.length && !fatal ? runService(model, tests, service) : null;
  serviceRun?.cases?.forEach((c, i) => {
    const r = results[i];
    if (!r || c.pass === null) return;
    if (c.pass === false) Object.assign(r, { pass: false, serviceFail: c.text });
    else if (c.pass === true && r.pass === false && !r.error) {
      const remark = `The case passes as the decision service "${service}" runs it (as a build does). The values here come from the whole model, which works out the input decisions of the service itself.`;
      Object.assign(r, { pass: true, notes: { inputWarnings: [], problems: [], ...r.notes, remarks: [...(r.notes?.remarks ?? []), remark] } });
    }
  });
  return { results, issues: [...own, ...imported.filter(i => i.code !== 'TYPE'), ...engine.typeWarnings(model), ...imported.filter(i => i.code === 'TYPE')], serviceRun };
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
  return { total: results.length, passed: results.filter(r => r.pass === true).length, failed: results.filter(r => r.pass === false).length, open: results.filter(r => r.pass === null).length, withWarnings: results.filter(r => warningsOf(r).length > 0).length };
}

export { show };

// ------------------------------------------------------------------ changing the model

function changesReadOnlyCompanions(tests: TestsDoc, sidecar: string | null) {
  return chatHost.readOnlyCompanions && (sidecar !== state.sidecar ||
    !sameTests(tests, state.tests, state.filePath ?? ''));
}

interface UpdateOptions extends SyncOptions { key?: string; /** Keep the selected line selected (for changes of its bends). */ keepLink?: boolean }

/**
 * Change the model and/or the tests as one undo step. `fn` gets copies that it can change freely.
 * Return a string from `fn` to stop the change and show that text as an error.
 */
export function update(label: string, fn: (model: DmnModel, tests: TestsDoc, side: { text: string | null }) => string | null | void, opts: UpdateOptions = {}): boolean {
  if (!state.model) return false;
  const model = structuredClone(state.model), tests = structuredClone(state.tests);
  const side = { text: state.sidecar };
  const error = fn(model, tests, side);
  if (typeof error === 'string') { toast(error, 'error'); return false; }
  syncDiagram(model, opts);
  // a rename in the model changes the names in the sidecar in the same step
  if (side.text !== null && side.text === state.sidecar) {
    const renames = nameChanges(state.model, model);
    if (renames) side.text = renameInSidecar(side.text, renames);
  }
  if (changesReadOnlyCompanions(tests, side.text)) {
    toast('This edit would change the read-only tests or wizard sidecar. Use the standalone workbench to make it.', 'error');
    return false;
  }
  const last = state.undo[state.undo.length - 1];
  const now = Date.now();
  const merge = !!opts.key && last?.key === opts.key && now - last.at < 1500 && state.rev !== state.savedRev; // never across a save: undo must be able to stop at the saved state
  const undo = merge ? [...state.undo.slice(0, -1), { ...last, at: now }] : [...state.undo.slice(-199), { model: state.model, tests: state.tests, sidecar: state.sidecar, rev: state.rev, label, key: opts.key, at: now }];
  const caseIndex = Math.min(state.caseIndex, Math.max(0, tests.cases.length - 1));
  const selectedIds = state.selectedIds.filter(id => findNode(model, id));
  const flagged = state.flagged && findNode(model, state.flagged.elementId) ? state.flagged : null;
  setState({ model, tests, sidecar: side.text, undo, redo: [], rev: nextRev++, caseIndex, selectedId: findNode(model, state.selectedId) ? state.selectedId : selectedIds[selectedIds.length - 1] ?? null, selectedIds, selectedLink: opts.keepLink ? state.selectedLink : null, flagged });
  scheduleRun();
  importsMaybeChanged();
  return true;
}
/** A text edit of the sidecar, as an undo step. Edits that follow each other closely are one step. */
export function editSidecar(text: string | null, label = 'Edit the sidecar', key: string | undefined = 'sidecar-text') {
  if (!state.model || text === state.sidecar) return;
  if (chatHost.readOnlyCompanions) { toast('The wizard sidecar is read-only in this host.', 'error'); return; }
  const last = state.undo[state.undo.length - 1];
  const now = Date.now();
  const merge = !!key && last?.key === key && now - last.at < 1500 && state.rev !== state.savedRev;
  const undo = merge ? [...state.undo.slice(0, -1), { ...last, at: now }] : [...state.undo.slice(-199), { model: state.model, tests: state.tests, sidecar: state.sidecar, rev: state.rev, label, key, at: now }];
  setState({ sidecar: text, undo, redo: [], rev: nextRev++ });
}
export function undo() {
  const snap = state.undo[state.undo.length - 1];
  if (!snap || !state.model) return;
  setState({
    model: snap.model, tests: snap.tests, sidecar: snap.sidecar, rev: snap.rev, undo: state.undo.slice(0, -1),
    redo: [...state.redo, { model: state.model, tests: state.tests, sidecar: state.sidecar, rev: state.rev, label: snap.label, at: Date.now() }],
    selectedId: findNode(snap.model, state.selectedId) ? state.selectedId : null, selectedIds: state.selectedIds.filter(id => findNode(snap.model, id)), flagged: null,
    caseIndex: Math.min(state.caseIndex, Math.max(0, snap.tests.cases.length - 1)),
  });
  runNow();
  importsMaybeChanged();
  toast('Undo: ' + snap.label);
}
export function redo() {
  const snap = state.redo[state.redo.length - 1];
  if (!snap || !state.model) return;
  setState({
    model: snap.model, tests: snap.tests, sidecar: snap.sidecar, rev: snap.rev, redo: state.redo.slice(0, -1),
    undo: [...state.undo, { model: state.model, tests: state.tests, sidecar: state.sidecar, rev: state.rev, label: snap.label, at: Date.now() }],
    selectedId: findNode(snap.model, state.selectedId) ? state.selectedId : null, selectedIds: state.selectedIds.filter(id => findNode(snap.model, id)), flagged: null,
  });
  runNow();
  importsMaybeChanged();
  toast('Redo: ' + snap.label);
}

// ------------------------------------------------------------------ selection and views

/** Select one node. With `add`, the node joins the selection, or leaves it when it was selected already. */
export function select(id: string | null, add = false) {
  if (add && id) {
    const has = state.selectedIds.includes(id);
    const selectedIds = has ? state.selectedIds.filter(x => x !== id) : [...state.selectedIds, id];
    setState({ selectedIds, selectedId: has ? selectedIds[selectedIds.length - 1] ?? null : id, selectedLink: null, showTypes: false });
    return;
  }
  setState({ selectedId: id, selectedIds: id ? [id] : [], selectedLink: null, showTypes: id ? false : state.showTypes, flagged: id === state.flagged?.elementId ? state.flagged : null });
}
/** Select several nodes at once (the box on the Map). The last one is the main one. */
export function selectMany(ids: string[]) { setState({ selectedIds: ids, selectedId: ids.includes(state.selectedId ?? '') ? state.selectedId : ids[ids.length - 1] ?? null, selectedLink: null }); }
export function selectLink(id: string | null) { setState({ selectedLink: id, selectedId: null, selectedIds: [] }); }
export function setView(view: View) { setState({ view }); askTile(view); try { localStorage.setItem('dmnwb.view', view); } catch { /* private mode */ } }
/** Select a node and make sure the Focus editor shows it. */
export function openFocus(id: string, narrow = false) {
  setState({ selectedId: id, selectedIds: [id], selectedLink: null, showTypes: false, view: narrow || state.view === 'map' || state.view === 'wizard' || state.view === 'help' ? 'focus' : state.view });
  askTile('focus');
}
export function openTypes(narrow = false) { setState({ showTypes: true, view: narrow || state.view === 'map' || state.view === 'wizard' || state.view === 'help' ? 'focus' : state.view }); askTile('focus'); }
export function selectCase(i: number) { setState({ caseIndex: i }); }

// ------------------------------------------------------------------ files

export async function init() {
  try {
    const [info, files] = await Promise.all([api.getInfo(), api.listFiles()]);
    setAssistantKind(info.assistant);
    setThemeByHost(info.hostTheme === true);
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
  api.connectEvents({ onRequest: answerRequest, onFileChanged, onAskUpdate, onWizardBuilt: result => setState({ wizardBuild: { ...result, at: Date.now() }, building: false }) });
}

export async function refreshFiles() { try { setState({ files: await api.listFiles() }); } catch { /* keep the old list */ } }

/**
 * `stillWanted`: for a reload that the user did not ask for. It is asked after the files are read and before the
 * model is replaced. When it says no (the user edited in the meantime), nothing is replaced.
 */
/** A host that keeps a version mark for each read is told that the page did not take the texts of a reload. */
const readsDropped = (path: string) => (api as { readsDropped?: (paths: string[]) => void }).readsDropped?.([path, testsPathFor(path), sidecarPathFor(path)]);
export async function openFile(path: string, stillWanted?: () => boolean): Promise<void> {
  try {
    const file = await api.readFile(path);
    const parsed = engine.parseDmn(file.content);
    if (!parsed.model) {
      setState({ ready: true, filePath: path, model: null, loadError: parsed.issues.map(i => i.message).join(' ') || 'The file could not be read as DMN.' });
      return;
    }
    // ask for the tests and the sidecar only when the file list has them (a request for a missing file shows as an error in the browser console)
    const files = await api.listFiles().catch(() => state.files);
    const entry = files.find(f => f.path === path);
    const testsFile = entry?.hasTests === false ? null : await api.readFileOrNull(testsPathFor(path));
    const { doc, error } = parseTests(testsFile?.content ?? '');
    const sidecarFile = entry?.hasSidecar === false ? null : await api.readFileOrNull(sidecarPathFor(path));
    const sidecar = sidecarFile ? normalizeText(sidecarFile.content) : null;
    // the list has `hasService` only when the model has a service file (since 1.19)
    const serviceFile = entry?.hasService ? await api.readFileOrNull(servicePathFor(path)) : null;
    const model = parsed.model;
    // the models that this model imports are read before the model shows, so that the first check knows them
    const loaded = await loadImportsOf(model, path);
    // a reload that is dropped must not replace the imported models that the edited model uses
    if (stillWanted && !stillWanted()) { readsDropped(path); return; }
    const importsPatch = applyLoadedImports(loaded, path, model);
    syncDiagram(model);
    onDisk = { path, text: file.content, diagram: diagramKey(model) };
    const first = decisionsOf(model).find(d => !neighbours(model, d.id).usedBy.length) ?? model.drgElements[0];
    nextRev = 1;
    openSession++;
    setState({
      ready: true, files, filePath: path, loadError: null, model, tests: doc, testsError: error ?? null, sidecar, sidecarSaved: sidecar, serviceText: serviceFile ? normalizeText(serviceFile.content) : null, wizardBuild: state.filePath === path ? state.wizardBuild : null, sidecarJump: null,
      undo: [], redo: [], rev: 0, savedRev: 0, diskChanged: false,
      selectedId: first?.id ?? null, selectedIds: first ? [first.id] : [], selectedLink: null, showTypes: false, caseIndex: 0, proposal: null, acceptedNote: null, reviewOpen: false, results: [], issues: [], editCase: null, flagged: null,
      ...importsPatch,
    });
    try { localStorage.setItem('dmnwb.file:' + (state.info?.workspace ?? ''), path); } catch { /* ignore */ }
    runNow();
    if (parsed.issues.length) toast(parsed.issues[0].message, 'error');
    loadedFiles = { path, dmn: file.content, tests: testsFile?.content ?? null, sidecar: sidecarFile?.content ?? null };
    await restoreWaiting(path, filesMark(file.content, testsFile?.content ?? null, sidecarFile?.content ?? null));
  } catch (e: any) {
    if (stillWanted && !stillWanted()) { readsDropped(path); return; }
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

/**
 * The model file as it is on disk: its text, and the diagram as it was right after the file was opened (the
 * workbench makes a layout by itself for a file that has none). A save changes this text only where the model
 * changed, and it writes the diagram only when the diagram is not the one from the opening any more.
 */
let onDisk: { path: string; text: string; diagram: string } | null = null;
const diagramKey = (model: DmnModel) => JSON.stringify([model.diagrams, model.diagramExtra ?? null]);

/** Counts the models that were opened. A save that ends after another model was opened must not touch the new model. */
let openSession = 0;

/** Save the model, the tests and the wizard sidecar. Gives `true` when the files are written. */
export async function save(): Promise<boolean> {
  const { model, filePath, tests, sidecar } = state;
  if (!model || !filePath || state.saving) return false;
  const rev = state.rev;
  // Everything the save needs is read now. The user can open another model while the files are written.
  const session = openSession;
  const sidecarSaved = state.sidecarSaved;
  const testsUnreadable = state.testsError !== null;
  const hasTestsFile = state.files.find(f => f.path === filePath)?.hasTests;
  setState({ saving: true });
  try {
    const before = onDisk?.path === filePath ? onDisk : null;
    const diagram = diagramKey(model);
    const keepDiagram = before?.diagram === diagram;
    const xml = before ? engine.serializeDmnInPlace(model, before.text, keepDiagram) : engine.serializeDmn(model);
    await api.writeFile(filePath, xml);
    // the next save starts from the text that is on disk now (unless another file was opened in the meantime)
    if (!onDisk || onDisk === before) onDisk = { path: filePath, text: xml, diagram: keepDiagram ? before!.diagram : diagram };
    const testsPath = testsPathFor(filePath);
    let saved: TestsDoc | null = null;
    // A tests file that could not be read is left as it is: writing now would replace it with an empty list.
    if (!testsUnreadable && (tests.cases.length || hasTestsFile)) {
      const text = stringifyTests(tests, filePath.replace(/^.*\//, ''));
      await api.writeFile(testsPath, text);
      // from now on the text that was written is the source that the next save changes in place
      saved = { ...tests, source: text, cases: tests.cases.map((c, origin) => ({ ...c, origin })) };
    }
    if (sidecar !== null && sidecar !== sidecarSaved) await api.writeFile(sidecarPathFor(filePath), sidecar);
    // The sidecar was saved before and is gone now (its creation was undone): remove the file too.
    if (sidecar === null && sidecarSaved !== null) await api.removeSidecarFile(sidecarPathFor(filePath));
    // Another model was opened while the files were written: its "saved" marks are its own.
    if (session !== openSession || state.filePath !== filePath) {
      setState({ saving: false });
      toast('Saved ' + filePath.replace(/^.*\//, ''));
      refreshFiles();
      return true;
    }
    // the mark of a proposal that waits comes from the texts that are on disk now
    loadedFiles = {
      path: filePath, dmn: xml,
      tests: saved ? saved.source ?? null : loadedFiles?.path === filePath ? loadedFiles.tests : null,
      sidecar: sidecar !== sidecarSaved ? sidecar : loadedFiles?.path === filePath ? loadedFiles.sidecar : sidecar,
    };
    setState({ saving: false, savedRev: rev, diskChanged: false, sidecarSaved: sidecar, ...(saved && state.tests === tests ? { tests: saved } : {}) });
    if (testsUnreadable) toast('Saved ' + filePath.replace(/^.*\//, '') + '. The tests file was not changed, because it has an error. Fix the file, then open the model again.', 'error');
    else toast('Saved ' + filePath.replace(/^.*\//, ''));
    refreshFiles();
    return true;
  } catch (e: any) {
    setState({ saving: false });
    toast('The file could not be saved. ' + e.message, 'error');
    return false;
  }
}

/** Do something that throws away the open model. With unsaved changes, ask first. */
export function leaveModel(what: string, go: () => void | Promise<unknown>) {
  if (!isDirty()) { go(); return; }
  const name = state.filePath?.replace(/^.*\//, '') ?? 'the model';
  setState({
    confirm: {
      title: 'You have changes that are not saved',
      text: `${name} has changes that are not saved. What do you want to do before you ${what}?`,
      actions: [
        { label: 'Save and go on', kind: 'primary', run: async () => { if (await save()) await go(); } },
        { label: 'Go on without saving', kind: 'danger', run: go },
        { label: 'Stay here' },
      ],
    },
  });
}
export const requestOpen = (path: string) => leaveModel('open the other model', () => openFile(path));
export const requestNew = (path: string) => leaveModel('make a new model', () => newModel(path, ''));

function onFileChanged(path: string, mtime: number) {
  if (!state.filePath) return;
  // the service file is not part of Undo or Save: read it again, and run the cases again
  if (path === servicePathFor(state.filePath)) { if (!api.hasVersion(path, mtime)) void reloadServiceFile(state.filePath); return; }
  if (path !== state.filePath && path !== testsPathFor(state.filePath) && path !== sidecarPathFor(state.filePath)) { refreshFiles(); onImportFileChanged(path); return; }
  // the page opened the model after this change: it has this version, and a reload would drop an open proposal
  if (api.hasVersion(path, mtime)) return;
  if (state.saving) return;
  if (isDirty()) setState({ diskChanged: true });
  else {
    // The files are read while the user can go on working. An edit, a save or another model in that time wins:
    // the reload is dropped, and the warning about the change on disk shows when there are changes to lose.
    const rev = state.rev, session = openSession, filePath = state.filePath;
    openFileKeepingPlace(filePath, () => {
      if (session !== openSession || state.filePath !== filePath) return false;
      if (state.rev === rev && !state.saving) return true;
      if (isDirty()) setState({ diskChanged: true });
      return false;
    });
  }
}
async function reloadServiceFile(filePath: string) {
  const file = await api.readFileOrNull(servicePathFor(filePath)).catch(() => null);
  if (state.filePath !== filePath) return;
  setState({ serviceText: file ? normalizeText(file.content) : null });
  runNow();
}

/**
 * Writes the service file of the open model with these values (since 1.19), and keeps its comments and other keys.
 * An empty value removes its key. The cases run again: a chosen service runs them as a build does.
 */
export async function saveServiceChoice(values: { service?: string; version?: string }): Promise<string> {
  const filePath = state.filePath;
  if (!filePath) throw new Error('No model is open.');
  const text = serviceFileText(values, state.serviceText);
  const written = await api.writeFile(servicePathFor(filePath), text);
  if (state.filePath !== filePath) return written.path;
  setState({ serviceText: normalizeText(text) });
  void refreshFiles();
  runNow();
  return written.path;
}

export async function openFileKeepingPlace(path: string, stillWanted?: () => boolean) {
  const keep = { selectedId: state.selectedId, caseIndex: state.caseIndex, showTypes: state.showTypes };
  const session = openSession;
  await openFile(path, stillWanted);
  if (stillWanted && session === openSession) return;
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
  const added = update(copyFrom === undefined ? 'Add test case' : 'Copy test case', (model, tests) => {
    const src = copyFrom === undefined ? undefined : tests.cases[copyFrom];
    const names = new Set(tests.cases.map(c => c.name));
    let name = src ? src.name + ' (copy)' : `Case ${tests.cases.length + 1}`;
    while (names.has(name)) name += ' 2';
    const c: TestCase = src ? { ...detachCase(src), name } : { name, inputs: Object.fromEntries(engine.inputsFor(model).map(i => [i.name, blankValue(model, i.variable.typeRef)])), expect: {} };
    index = src ? copyFrom! + 1 : tests.cases.length;
    tests.cases.splice(index, 0, c);
  });
  if (!added) return;
  setState({ caseIndex: index, editCase: index, railOpen: true });
  askTile('tests');
}
export function deleteCase(i: number) {
  update('Delete test case', (_m, tests) => { tests.cases.splice(i, 1); });
  setState({ editCase: null });
}

// ------------------------------------------------------------------ proposals from the agent

interface ProposalInput { title?: string; description?: string; dmn?: string; operations?: Operation[]; tests?: string; sidecar?: string; requestRef?: string; alternatives?: ProposalInput[] }

/** The request of the canvas that a proposal answers: the one with the same requestRef, or the one that Copilot works on now. */
function sourceOf(ref: unknown): Proposal['source'] {
  const ask = (typeof ref === 'string' && ref ? state.asks.find(a => a.ref === ref) : undefined) ?? [...state.asks].reverse().find(a => a.status === 'waiting');
  return ask ? { title: ask.title, actionId: ask.actionId } : undefined;
}

/** Make one proposal from the input of the agent. It changes nothing in the state. */
function makeProposal(input: ProposalInput, id: string) {
  if (!state.model) throw new Error('No model is open in the workbench.');
  let model = structuredClone(state.model), tests = structuredClone(state.tests);
  let sidecar = state.sidecar;
  const givenSidecar = typeof input.sidecar === 'string' && input.sidecar.trim() !== '';
  if (givenSidecar) sidecar = normalizeText(input.sidecar!).replace(/\n*$/, '\n');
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
  let withoutEffect: string[] = [];
  if (Array.isArray(input.operations)) {
    // the place of an operation in a message is its place in the list that the assistant sent
    const place = new Map(input.operations.map((op, i) => [op, i]));
    const modelOps = input.operations.filter(op => !isSidecarOperation(op));
    try {
      withoutEffect = applyOperations(model, tests, modelOps).withoutEffect;
    } catch (e) {
      if (e instanceof Error) e.message = e.message.replace(/^Operation (\d+) /, (_m, n) => `Operation ${place.get(modelOps[Number(n) - 1])! + 1} `);
      throw e;
    }
    withoutEffect = withoutEffect.map(t => t.replace(/^Operation (\d+) /, (_m, n) => `Operation ${place.get(modelOps[Number(n) - 1])! + 1} `));
    const sidecarOps = input.operations.filter(isSidecarOperation);
    if (sidecarOps.length) sidecar = applySidecarOperations(sidecar, sidecarOps);
  }
  syncDiagram(model);
  // a rename in the proposal changes the names in the sidecar too, unless the proposal brings its own sidecar text
  if (!givenSidecar && sidecar !== null) { const renames = nameChanges(state.model, model); if (renames) sidecar = renameInSidecar(sidecar, renames); }
  if (changesReadOnlyCompanions(tests, sidecar)) {
    throw new Error('Tests and wizard companions are read-only in this host. Propose DMN edits and describe companion changes in the chat.');
  }
  const changes: Change[] = [...describeImportChanges(state.model, model), ...describeChanges(state.model, model, state.tests, tests)];
  if (sidecar !== state.sidecar) {
    const d = diffCounts(lineDiff(state.sidecar ?? '', sidecar ?? ''));
    changes.push({ kind: state.sidecar === null ? 'add' : 'change', sidecar: true, text: state.sidecar === null ? `New wizard sidecar (${d.added} lines)` : `The wizard sidecar changes: ${d.added} ${d.added === 1 ? 'line' : 'lines'} added, ${d.removed} removed` });
  }
  if (!changes.length) throw new Error('The proposal does not change anything.');
  const proposal: Proposal = {
    id, title: input.title?.trim() || `Change from ${who()}`, description: input.description?.trim() ?? '',
    model, tests, sidecar, changes, ...evaluateAll(model, tests), baseRev: state.rev, source: sourceOf(input.requestRef),
  };
  // the review compares with the test cases as they are now: the old cases also run with the change
  const run = (m: DmnModel, t: TestsDoc) => evaluateAll(m, t).results;
  try { proposal.review = reviewChange({ model: state.model, tests: state.tests, results: run(state.model, state.tests) }, proposal, run); } catch { /* the proposal stays usable without a review */ }
  const wizard = sidecar !== state.sidecar || changes.some(c => !c.sidecar && c.kind !== 'test') ? checkWizard(model, sidecar, state.filePath) : null;
  const counts = testCounts(proposal.results);
  const answer = {
    proposalId: proposal.id, status: 'waiting for the user to accept or reject',
    changes: changes.map(c => c.text),
    ...(withoutEffect.length ? { operationsWithoutEffect: withoutEffect, note: 'Some operations changed nothing (the model had that value already, or the operation had nothing to set). They are in "operationsWithoutEffect". Check them before you tell the user that the change is complete.' } : {}),
    issues: proposal.issues.map(i => `${i.severity}: ${i.message}`),
    tableChecks: [...new Set(changes.map(c => c.elementId))].map(id => findNode(model, id)).filter((el): el is AnyNode => !!el && hasTable(el)).map(el => describeCheck(model, el)),
    testsWithThisChange: { passed: counts.passed, failed: counts.failed, failedCases: tests.cases.filter((_c, i) => proposal.results[i]?.pass === false).map(c => c.name) },
    ...(proposal.review ? { review: reviewForAgent(proposal.review) } : {}),
    ...(wizard ? { wizardWithThisChange: { mode: wizard.mode, ok: wizard.ok, problems: wizard.problems.map(problemLine) } } : {}),
  };
  return { proposal, answer };
}

/** Show a proposal: select the element that it changes, or the Wizard view when it changes only the sidecar. */
function showProposal(proposal: Proposal, options: Proposal[]) {
  const focusId = proposal.changes.find(c => c.elementId && findNode(state.model, c.elementId))?.elementId;
  const onlySidecar = proposal.changes.every(c => c.sidecar);
  setState({ proposal, proposalOptions: options, reviewOpen: false, flagged: null, ...(focusId ? { selectedId: focusId, selectedIds: [focusId], showTypes: false } : {}), ...(onlySidecar ? { view: 'wizard' as View } : {}) });
  if (onlySidecar) askTile('wizard');
}

/**
 * A proposal from the agent. With "alternatives" the agent gives several ways to do the same thing:
 * each one is a proposal of its own, the user sees them as choices and accepts one.
 */
export function propose(input: ProposalInput) {
  const stamp = 'p' + Date.now().toString(36);
  const answer = showMade(input, stamp);
  setState({ acceptedNote: null });
  void keepWaiting(input, stamp);
  return answer;
}

/** Review a change made in the editor. Do not assign it to a pending assistant request. */
export function reviewLocalChange(input: Pick<ProposalInput, 'title' | 'description' | 'dmn' | 'tests' | 'operations'>) {
  if (state.proposal) throw new Error('Review the waiting proposal first.');
  if (input.tests && state.testsError) throw new Error('Fix the test file before adding tests.');
  if (input.tests && chatHost.readOnlyCompanions) throw new Error('Tests are read-only here.');
  const { proposal } = makeProposal(input, 'local-' + Date.now().toString(36));
  proposal.source = { title: input.title ?? 'Workbench' };
  showProposal(proposal, [proposal]);
  setState({ acceptedNote: null, reviewOpen: true, comparison: undefined, exploreOpen: undefined, policyOpen: undefined });
}
/** Make the proposal (or its alternatives) from the input and show it. Gives the answer for the assistant. */
function showMade(input: ProposalInput, stamp: string) {
  const alts = Array.isArray(input.alternatives) ? input.alternatives.filter(a => a && typeof a === 'object') : [];
  if (!alts.length) {
    const { proposal, answer } = makeProposal(input, stamp);
    showProposal(proposal, [proposal]);
    return answer;
  }
  if (alts.length > 4) throw new Error('Give at most 4 alternatives.');
  const made = alts.map((a, i) => {
    try { return makeProposal({ ...a, title: a.title?.trim() || `Way ${i + 1}`, requestRef: input.requestRef }, `${stamp}-${i + 1}`); }
    catch (e: any) { throw new Error(`Alternative ${i + 1}${a.title ? ` ("${a.title}")` : ''}: ${e.message}`); }
  });
  showProposal(made[0].proposal, made.map(m => m.proposal));
  return {
    status: 'waiting for the user to choose one of the alternatives, or to reject them all', shown: made[0].proposal.id,
    ...(input.title ? { title: input.title } : {}),
    alternatives: made.map(m => ({ title: m.proposal.title, ...m.answer })),
  };
}

// A proposal that waits is kept in the store of the browser, so that it is there again after the workbench was
// closed and opened (the hosts with a new page address for each start copy that store to a file of the user).
// What is kept is the input of the assistant, not the proposed model: the proposal is made again from it. That is
// only right on the same files, so the entry has a mark of the three files, and it is kept only when the model
// has no unsaved changes.
/**
 * The texts of the three files of the open model as the workbench read or wrote them last. The mark of a
 * proposal that waits comes from them, not from a new read: a read in the background would tell the host that
 * the workbench knows the newest files, and then a change by another program would go by with no notice.
 */
let loadedFiles: { path: string; dmn: string; tests: string | null; sidecar: string | null } | null = null;
/** A record identifies the exact file contents, including formatting. */
export function savedModelText(): string | undefined {
  return loadedFiles?.path === state.filePath && !isDirty() && !state.diskChanged ? loadedFiles?.dmn : undefined;
}
const WAITING_KEY = 'dmnwb.waitingProposal';
/** Larger inputs are not kept: the store of the view has a limit, and it holds other things too. */
const WAITING_MAX_CHARS = 150_000;
/** An entry that is older is dropped: the user has forgotten the question by then. */
const WAITING_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
interface Waiting {
  workspace: string; path: string; mark: string; stamp: string; title: string; input: ProposalInput; at: number;
  /** The answers of the user to the limit questions of the review, by the id of the proposal (since 1.28.0). */
  answers?: Record<string, Record<string, number | 'unclear'>>;
}

/** A short mark of a text (not a secret, only to see that the text is the same). */
function textMark(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + '.' + (a >>> 0).toString(36) + '.' + text.length.toString(36);
}
/** The mark of the three files of a model as they are on disk. A missing file is not the same as an empty file. */
export const filesMark = (dmn: string, tests: string | null, sidecar: string | null): string =>
  [dmn, tests, sidecar].map(t => t === null ? '-' : textMark(t.replace(/\r\n/g, '\n'))).join('/');

function readWaiting(): Waiting | null {
  try {
    const w = JSON.parse(localStorage.getItem(WAITING_KEY) ?? 'null');
    return w && typeof w === 'object' && typeof w.path === 'string' && typeof w.mark === 'string' && typeof w.stamp === 'string' && typeof w.title === 'string' && typeof w.workspace === 'string' && Number.isFinite(w.at) && w.input && typeof w.input === 'object' ? w as Waiting : null;
  } catch { return null; }
}
function forgetWaiting() { try { localStorage.removeItem(WAITING_KEY); } catch { /* no store: nothing was kept */ } }

/**
 * Keep the proposal that was shown just now. The mark comes from the texts of the files as the workbench read or
 * wrote them last (no new read). Exported for the tests, which give the mark.
 */
export async function keepWaiting(input: ProposalInput, stamp: string, mark?: string): Promise<boolean> {
  forgetWaiting();
  const path = state.filePath;
  const shown = () => !!state.proposal && state.proposal.id.startsWith(stamp) && state.filePath === path;
  if (!path || isDirty() || !shown()) return false;
  try {
    if (mark === undefined) {
      // a change on disk that the workbench has seen but not loaded: the proposal is made from older texts
      if (loadedFiles?.path !== path || state.diskChanged) return false;
      mark = filesMark(loadedFiles.dmn, loadedFiles.tests, loadedFiles.sidecar);
    }
    if (isDirty() || !shown()) return false;
    const entry: Waiting = { workspace: state.info?.workspace ?? '', path, mark, stamp, title: state.proposal!.title, input, at: Date.now() };
    const text = JSON.stringify(entry);
    if (text.length > WAITING_MAX_CHARS) return false;
    localStorage.setItem(WAITING_KEY, text);
    return true;
  } catch { return false; }
}

/**
 * After a model was opened: show the proposal that waited for this model again, when the files are the same as
 * they were then. If they are not, the proposal is dropped and the user is told. Exported for the tests.
 */
export async function restoreWaiting(path: string, mark: string): Promise<boolean> {
  const w = readWaiting();
  if (!w) return false;
  if (Date.now() - w.at > WAITING_MAX_AGE_MS) { forgetWaiting(); return false; }
  // the proposal of another model stays: it shows when that model is opened again
  if (w.path !== path || w.workspace !== (state.info?.workspace ?? '')) return false;
  const drop = () => {
    forgetWaiting();
    toast(`The proposal "${w.title}" waited for you, but the files of the model changed since then. Ask ${who()} for the change again.`, 'error');
    return false;
  };
  if (w.mark !== mark) return drop();
  try {
    const session = openSession;
    await prepareImportOperations(w.input);
    // while the imported models were read, the model can have been opened again (with other files), and then
    // that opening has decided about the entry
    if (session !== openSession || readWaiting()?.stamp !== w.stamp) return false;
    if (state.filePath !== path || state.proposal || isDirty()) return false;
    showMade(w.input, w.stamp);
    restoreAnswers(w);
  } catch { return drop(); }
  toast(`The proposal "${w.title}" waited for you. It is here again.`);
  return true;
}
/** Show another one of the choices that Copilot gave. */
export function pickProposal(index: number) {
  const p = state.proposalOptions[index];
  if (p && state.proposal && state.proposalOptions.includes(state.proposal)) showProposal(p, state.proposalOptions);
}
/** One answer of the user to a limit question, for the assistant. */
export interface ReviewAnswer { decision: string; column: string; value: number; userExpects: unknown; withChange: unknown; errorWithChange?: string; agrees?: boolean }
/** The number of answers of the user that the change does not give: Accept asks again when there are some (since 1.28.1). */
export const disagreements = (p: Proposal) => reviewAnswers(p).filter(a => a.agrees === false).length;
/** The answers of the user to the limit questions of a proposal. */
export function reviewAnswers(p: Proposal): ReviewAnswer[] {
  const out: ReviewAnswer[] = [];
  for (const [id, a] of Object.entries(p.answers ?? {})) {
    const [qi, ci] = id.split(':').map(Number);
    const q = p.review?.limits[qi], c = q?.cases[ci];
    if (!q || !c) continue;
    const expects = a === 'unclear' ? 'unclear' : q.choices[a]?.value;
    // as the test case compares (a number at the precision of the answer); a result with an error never agrees
    out.push({ decision: q.decision, column: q.column, value: c.value, userExpects: expects, withChange: c.withChange, ...(c.changeError ? { errorWithChange: c.changeError } : {}), ...(a === 'unclear' ? {} : { agrees: !c.changeError && matchesExpected(expects, c.withChange) }) });
  }
  return out;
}
const answered = (p: Proposal) => { const a = reviewAnswers(p); return a.length ? { reviewAnswers: a } : {}; };

/**
 * The answer of the user to one limit question of the proposal: the place of a choice, 'unclear', or null to take
 * the answer back. A choice becomes a test case of the proposal, with the value that the user expects.
 */
export function answerLimit(question: number, at: number, choice: number | 'unclear' | null) {
  const p = state.proposal;
  if (!p) return;
  const next = withAnswer(p, question, at, choice);
  if (next === p) return;
  setState({ proposal: next, proposalOptions: state.proposalOptions.map(o => (o === p ? next : o)) });
  keepAnswers(next);
}
/** The answers stay with the proposal that waits: after the workbench is opened again, they and their test cases are there. */
function keepAnswers(p: Proposal) {
  const w = readWaiting();
  if (!w || !p.id.startsWith(w.stamp) || w.path !== state.filePath) return;
  const answers = { ...w.answers, [p.id]: { ...p.answers } };
  if (!Object.keys(p.answers ?? {}).length) delete answers[p.id];
  try { localStorage.setItem(WAITING_KEY, JSON.stringify({ ...w, answers })); } catch { /* no store: the answers are not kept */ }
}
/** After a proposal that waited is shown again: give it the answers that the user gave then. */
function restoreAnswers(w: Waiting) {
  if (!w.answers || typeof w.answers !== 'object' || !state.proposal) return;
  const replay = (p: Proposal) => {
    let x = p;
    for (const [id, a] of Object.entries(w.answers?.[p.id] ?? {})) {
      const [question, at] = id.split(':').map(Number);
      if (Number.isInteger(question) && Number.isInteger(at) && (typeof a === 'number' || a === 'unclear')) x = withAnswer(x, question, at, a);
    }
    return x;
  };
  const shown = state.proposal, options = state.proposalOptions.map(replay);
  const i = state.proposalOptions.indexOf(shown);
  setState({ proposal: i >= 0 ? options[i] : replay(shown), proposalOptions: options });
}
/** The proposal with one answer more, another answer, or (null) one answer less. The same proposal when the question is not there. */
function withAnswer(p: Proposal, question: number, at: number, choice: number | 'unclear' | null): Proposal {
  const q = p.review?.limits[question], c = q?.cases[at];
  if (!q || !c || (typeof choice === 'number' && !q.choices[choice])) return p;
  const id = `${question}:${at}`;
  const answers = { ...p.answers }, made = { ...p.made };
  let cases = p.tests.cases;
  if (made[id]) { cases = cases.filter(x => x.name !== made[id]); delete made[id]; }
  if (choice === null) delete answers[id];
  else answers[id] = choice;
  if (typeof choice === 'number') {
    const tc = answerCase(q, c, q.choices[choice], new Set(cases.map(x => x.name)));
    cases = [...cases, tc];
    made[id] = tc.name;
  }
  const tests = { ...p.tests, cases };
  const changes: Change[] = [...p.changes.filter(x => !x.review), ...Object.values(made).map(name => ({ kind: 'test' as const, review: true, text: `New test case "${name}" (from your review)` }))];
  return { ...p, tests, answers, made, changes, ...evaluateAll(p.model, tests) };
}

/** Take the proposal into the model. Gives `true` when the model has it now. */
export function acceptProposal(): boolean {
  const p = state.proposal;
  if (!p) return false;
  // The proposal holds the whole model, tests and sidecar as they were when it was made. If something changed
  // since then, accepting it would throw those changes away without a word. So it is not applied.
  if (state.rev !== p.baseRev) {
    forgetWaiting();
    setState({ proposal: null, proposalOptions: [], reviewOpen: false, decided: [...state.decided.slice(-20), { id: p.id, title: p.title, status: 'rejected', ...answered(p) }] });
    toast('The model changed after this proposal was made, so the proposal was not applied. Your changes are kept. Ask ' + who() + ' for the change again.', 'error');
    return false;
  }
  forgetWaiting();
  setState({ proposal: null, proposalOptions: [], reviewOpen: false, decided: [...state.decided.slice(-20), { id: p.id, title: p.title, status: 'accepted', ...answered(p) }] });
  const done = update('Accept: ' + p.title, (model, tests, side) => {
    for (const k of Object.keys(model)) delete (model as any)[k];
    Object.assign(model, structuredClone(p.model));
    for (const k of Object.keys(tests)) delete (tests as any)[k];
    Object.assign(tests, structuredClone(p.tests));
    side.text = p.sidecar;
  });
  if (!done) return false;
  // "Accepted" is not "saved": the files change only with a save. The bar says so until the save.
  setState({ acceptedNote: { title: p.title, rev: state.rev } });
  toast('The proposal is now part of the model. It is not saved yet. Undo takes it out again.');
  return true;
}
/** Accept the proposal and save the model, the tests and the sidecar in one step. */
export async function acceptProposalAndSave(): Promise<boolean> {
  return acceptProposal() === true && await save();
}
export function rejectProposal() {
  const p = state.proposal;
  if (!p) return;
  forgetWaiting();
  setState({ proposal: null, proposalOptions: [], reviewOpen: false, decided: [...state.decided.slice(-20), { id: p.id, title: p.title, status: 'rejected', ...answered(p) }] });
}

// ------------------------------------------------------------------ the wizard

const problemLine = (p: Problem) => ({ severity: p.severity, path: p.path, message: p.message, line: p.line, column: p.column });
let lastCheck: { model: DmnModel; sidecar: string | null; file: string | null; imports: number; result: WizardCheck } | null = null;

/** Check the wizard of a model: the YAML, the shape of the sidecar and its names against the model. Never throws. */
export function checkWizard(model: DmnModel, sidecar: string | null, filePath: string | null): WizardCheck {
  if (lastCheck && lastCheck.model === model && lastCheck.sidecar === sidecar && lastCheck.file === filePath && lastCheck.imports === importsVersion()) return lastCheck.result;
  const imports = Object.values(importedModels());
  let result: WizardCheck;
  let xml = '';
  try {
    xml = engine.serializeDmn(model);
    const positions = sidecar === null ? new Map() : loadSidecar(sidecar).positions;
    const checked = validateWizard({ ...(sidecar === null ? {} : { sidecarText: sidecar }), xml, ...(filePath ? { fileName: baseName(filePath) } : {}), imports }, engine.wizardEngine);
    result = { xml, mode: checked.mode, ok: checked.ok, sidecar: checked.sidecar, problems: checked.problems, positions, imports };
  } catch (e: any) {
    result = { xml, mode: 'form', ok: false, problems: [{ severity: 'error', path: '', message: 'The wizard could not be checked: ' + String(e?.message ?? e) }], positions: new Map(), imports };
  }
  lastCheck = { model, sidecar, file: filePath, imports: importsVersion(), result };
  return result;
}

/** Make a first sidecar from the model. 'guided' needs a model with an intake decision. */
export function createSidecar(kind: 'form' | 'guided') {
  const { model, filePath } = state;
  if (!model || !filePath || state.sidecar !== null) return;
  const file = baseName(filePath);
  editSidecar(kind === 'guided' ? guidedStarter(model, file) : formStarter(model, file), 'Create the sidecar', undefined);
  toast(`${baseName(sidecarPathFor(filePath))} is made from the model. Save to write the file.`);
}

/** Show a place of the sidecar in its editor. */
export function jumpToSidecar(line: number, column = 1) { setState({ sidecarJump: { line, column, at: Date.now() } }); }

/** Build the HTML file of the wizard from the saved files. With unsaved changes, ask first. */
export function buildWizardFile() {
  const run = async () => {
    const path = state.filePath;
    if (!path || state.building) return;
    setState({ building: true });
    try {
      const result = await api.buildWizard(path);
      setState({ building: false, wizardBuild: { ...result, at: Date.now() } });
      if (!result.ok) toast('The HTML file was not built. See the problems.', 'error');
    } catch (e: any) {
      setState({ building: false, wizardBuild: { error: String(e?.message ?? e), at: Date.now() } });
    }
  };
  if (!isDirty()) { run(); return; }
  setState({
    confirm: {
      title: 'Save before the build?',
      text: 'The HTML file is built from the saved files. You have changes that are not saved.',
      actions: [
        { label: 'Save and build', kind: 'primary', run: async () => { if (await save()) await run(); } },
        { label: 'Cancel' },
      ],
    },
  });
}

/** A finished run of the form wizard becomes a test case: the values are the inputs, the results are the expected values. */
export function saveWizardRun(inputs: Record<string, unknown>, expect: Record<string, unknown>) {
  let index = 0;
  let name = '';
  const ok = update('Save wizard run as test case', (_m, tests) => {
    const names = new Set(tests.cases.map(c => c.name));
    for (let n = 1; ; n++) { name = `Wizard run ${n}`; if (!names.has(name)) break; }
    index = tests.cases.length;
    tests.cases.push({ name, inputs: structuredClone(inputs) as Record<string, any>, expect: structuredClone(expect) as Record<string, any> });
  });
  if (!ok) return;
  setState({ caseIndex: index, railOpen: true });
  askTile('tests');
  toast(`“${name}” is now a test case. Its results are the expected values.`);
}

function describeWizard(s: State, draft?: string) {
  const model = s.model!;
  const text = draft === undefined ? s.sidecar : normalizeText(draft);
  const check = checkWizard(model, text, s.filePath);
  return {
    modelFile: s.filePath, sidecarFile: s.filePath ? sidecarPathFor(s.filePath) : null, hasSidecar: s.sidecar !== null,
    ...(draft === undefined ? {} : { checkedText: 'the text you sent' }),
    mode: check.mode, ok: check.ok, problems: check.problems.map(problemLine),
  };
}

// ------------------------------------------------------------------ Ask Copilot

export function openAsk(ctx: AskContext = {}) { if (hasChat()) setState({ ask: ctx, goTo: false }); }

/** Send a request to the Copilot agent, with the context of the selection. The answer comes back as an event. */
export function sendAsk(title: string, request: string, ctx: AskContext = {}, pasted = '') {
  return sendPrompt(title, buildPrompt(state, request, ctx, pasted));
}
/** Send a finished text to the Copilot agent. `meta` says which Copilot action of the canvas made it. */
export async function sendPrompt(title: string, prompt: string, meta: AskMeta = {}) {
  const add = (entry: AskEntry) => setState({ ask: null, asks: [...state.asks.slice(-9), entry], answerOpen: true });
  try {
    const sent = await api.askCopilot(prompt, title);
    add({ ...meta, id: sent.id, title, prompt, at: Date.now(), status: sent.connected ? 'waiting' : 'offline', text: '' });
  } catch (e: any) {
    add({ ...meta, id: 'local' + Date.now(), title, prompt, at: Date.now(), status: 'error', text: 'The request could not be sent. ' + e.message });
  }
}
function onAskUpdate(update: api.AskUpdate) {
  if (!state.asks.some(a => a.id === update.id)) return;
  setState({ asks: state.asks.map(a => (a.id === update.id ? { ...a, status: update.status, text: update.text } : a)), answerOpen: true });
}

// ------------------------------------------------------------------ what the agent can see and ask

function needElement(model: DmnModel, ref: unknown): AnyNode {
  const el = model.drgElements.find(e => e.name === ref) ?? model.drgElements.find(e => e.id === ref) ?? model.drgElements.find(e => e.name.toLowerCase() === String(ref).toLowerCase())
    // an element of an imported model, by its qualified name (rates.Base rate)
    ?? importedByName(model, String(ref))
    // a note, by its id
    ?? notesOf(model).find(n => n.id === ref);
  if (!el) {
    const notes = notesOf(model);
    throw new Error(`There is no element with the name or the id "${ref}". The elements are: ${[...model.drgElements.map(e => e.name), ...importedNames(model)].join(', ')}.`
      + (notes.length ? ` The notes, by id: ${notes.map(n => `${n.id} ("${n.text.length > 60 ? n.text.slice(0, 60) + '…' : n.text}")`).join(', ')}.` : ''));
  }
  return el;
}
/** The gap and overlap check of an element. For an imported element, its own model is checked. */
function checkOf(model: DmnModel, el: AnyNode) {
  const home = homeOf(model, el);
  return tableCheck(home.model, home.id);
}
const exampleKey = (a: { computedColumns?: string[] }) => (a.computedColumns ? 'exampleColumnValues' : 'exampleInputs');
function describeCheck(model: DmnModel, el: AnyNode) {
  const a = checkOf(model, el);
  return {
    element: el.kind === 'textAnnotation' ? el.id : el.name, status: a.status, summary: checkLabel(a), reason: a.reason, allowedOverlaps: a.allowedOverlaps, note: a.note,
    // An example has a value for each column. When a column is computed, such a value is not an input of the model,
    // so the answer does not call the example "inputs" and says which columns are computed.
    ...(a.computedColumns ? { computedColumns: a.computedColumns, exampleNote: a.exampleNote } : {}),
    gaps: a.gaps.map(g => ({ description: g.description, [exampleKey(a)]: g.example })),
    // a table that collects gives an empty list (or 0) where no rule matches: remarks, not gaps
    ...(a.emptyResults?.length ? { emptyResults: a.emptyResults.map(g => ({ description: g.description, [exampleKey(a)]: g.example })), emptyNote: a.emptyNote } : {}),
    overlaps: a.overlaps.map(o => ({ rules: o.rules.map(r => r + 1), outputsDiffer: o.conflict, description: o.description, [exampleKey(a)]: o.example })),
  };
}
const hasTable = (el: AnyNode) => exprOf(el)?.kind === 'decisionTable';

function describeElement(model: DmnModel, el: AnyNode, full: boolean) {
  if (el.kind === 'textAnnotation') return { id: el.id, kind: 'textAnnotation', text: el.text, ...(isMarkdown(el) ? { format: 'markdown' } : {}), attachedTo: attachedTo(model, el.id).map(x => x.name) };
  const n = neighbours(model, el.id);
  const e = exprOf(el);
  const out: Record<string, unknown> = {
    id: el.id, name: el.name, kind: el.kind, typeRef: 'variable' in el ? el.variable.typeRef : undefined, logic: describeLogic(el),
    reads: n.reads.map(x => x.name), calls: n.calls.map(x => x.name), usedBy: n.usedBy.map(x => x.name),
  };
  const notes = notesOn(model, el.id);
  if (notes.length) out.notes = notes.map(x => ({ id: x.id, text: x.text }));
  if (el.kind === 'bkm') out.parameters = (el.encapsulatedLogic?.parameters ?? []).map(p => ({ name: p.name, typeRef: p.typeRef }));
  if (full && e?.kind === 'literal') out.expression = e.text;
  // A boxed conditional, filter or loop: the kind, the name of one item, and each box with its path and its FEEL.
  if (full && e && e.kind !== 'unsupported') {
    const view = boxedView(e);
    if (view) { out.boxed = view; const xml = engine.expressionElement(e); if (xml) out.xml = keptXml(xml as Parameters<typeof keptXml>[0]); }
  }
  // The same with a shape that the workbench does not know: its parts with their FEEL, and its XML.
  if (full && e?.kind === 'unsupported') {
    const view = boxedView(e);
    if (view) out.boxed = view;
    out.xml = keptXml(e.xml as Parameters<typeof keptXml>[0]);
  }
  if (e?.kind === 'decisionTable') {
    out.hitPolicy = e.hitPolicy;
    if (full) {
      out.inputs = e.inputs.map(i => i.expression.text);
      out.outputs = e.outputs.map((o, i) => o.name ?? `Output ${i + 1}`);
      out.rules = e.rules.map((r, i) => ({ rule: i + 1, when: r.inputEntries.map(c => c.text), then: r.outputEntries.map(c => c.text), note: r.annotationEntries.filter(Boolean).join('; ') || undefined }));
      out.check = checkLabel(checkOf(model, el));
    }
  }
  const from = importedInfo(el);
  if (from) out.imported = { import: from.importName, nameInItsModel: from.localName, namespace: from.namespace, file: state.importPaths[from.namespace], note: 'This element belongs to an imported model. It cannot be changed here: open its own model to change it.' };
  if (full) { const home = homeOf(model, el); out.asText = elementText(home.model, home.node); }
  return out;
}
function describeTests(s: State) {
  const counts = testCounts(s.results);
  return {
    // the count of the warnings comes first, so that an assistant cannot miss it
    withWarnings: counts.withWarnings, ...(counts.withWarnings ? { warning: warningNote(counts.withWarnings) } : {}),
    total: counts.total, passed: counts.passed, failed: counts.failed, open: counts.open,
    cases: s.tests.cases.map((c, i) => {
      const r = s.results[i];
      return {
        name: c.name, result: r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation', error: r?.error,
        failures: Object.entries(r?.checks ?? {}).filter(([, k]) => !k.pass).map(([decision, k]) => ({ decision, expected: k.expected, actual: k.actual === undefined ? 'no such decision' : k.actual })),
        ...noteFields(r),
      };
    }),
  };
}
/** A type warning has a list of its own in an answer. */
const notType = (i: Issue) => i.code !== 'TYPE';
const issueLine = (i: Issue) => ({ severity: i.severity, message: issueText(i), element: i.elementName, importedModel: i.importName, cell: i.cell ? { ...i.cell, rule: i.cell.rule === undefined ? undefined : i.cell.rule + 1, column: i.cell.column === undefined ? undefined : i.cell.column + 1 } : undefined });

/** Evaluate one set of inputs and say why each decision gave its value. */
function explainEvaluation(model: DmnModel, inputs: Record<string, unknown>, only?: string[]) {
  const evaluation = engine.createEngine(model).evaluate(inputs ?? {});
  const wanted = only?.length ? new Set(only.map(n => needElement(model, n).id)) : null;
  const notes = caseNotes(model, inputs, evaluation);
  return {
    ok: evaluation.ok,
    inputWarnings: notes.inputWarnings, ...(notes.remarks.length ? { remarks: notes.remarks } : {}),
    decisions: decisionsOf(model).filter(d => !wanted || wanted.has(d.id)).map(d => {
      const r = evaluation.decisions[d.id];
      const t = d.expression?.kind === 'decisionTable' ? d.expression : undefined;
      return {
        decision: d.name, value: r?.json ?? null, asFeel: r ? show(r.value) : undefined,
        matchedRules: r?.table ? r.table.matchedRules.map(x => x + 1) : undefined,
        rulesThatGiveTheResult: r?.table ? r.table.selectedRules.map(x => x + 1) : undefined,
        why: r?.table && t ? whyText(t, r.table, r.value) : d.expression?.kind === 'literal' ? `FEEL: ${d.expression.text.trim()}` : undefined,
        problems: r?.issues.length ? r.issues.map(i => i.message) : undefined,
      };
    }),
    importedDecisions: Object.values(evaluation.decisions).filter(r => r.importName !== undefined && (!wanted || wanted.has(r.id))).map(r => ({ decision: r.qualifiedName ?? r.name, import: r.importName, value: r.json ?? null, asFeel: show(r.value), problems: r.issues.length ? r.issues.map(i => i.message) : undefined })),
    functionCalls: (evaluation.invocations ?? []).map(c => ({ function: c.elementName, calledBy: model.drgElements.find(e => e.id === c.callerId)?.name, arguments: c.arguments, result: c.json })),
    problems: evaluation.issues.map(issueLine),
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
      namespace: model.namespace,
      imports: describeImports(s),
      elements: [...model.drgElements, ...model.artifacts.filter(a => a.kind === 'textAnnotation')].map(el => describeElement(model, el as AnyNode, false)),
      dataTypes: model.itemDefinitions.map(d => ({ name: d.name, typeRef: d.typeRef, isCollection: d.isCollection || undefined, allowedValues: d.allowedValues?.text, fields: d.components.length ? d.components.map(f => ({ name: f.name, typeRef: f.typeRef, allowedValues: f.allowedValues?.text })) : undefined })),
      issues: s.issues.filter(notType).map(issueLine),
      tests: { total: s.results.length, passed: testCounts(s.results).passed, failed: testCounts(s.results).failed },
    } : null,
    selection: model ? {
      element: selected ? describeElement(model, selected, true) : null,
      testCase: c ? { name: c.name, inputs: c.inputs, expect: c.expect, result: r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation', values: r?.evaluation?.values ?? null } : null,
      ...(s.wizardPlace ? { wizard: wizardSelection(s, s.wizardPlace) } : {}),
    } : null,
    tests: describeTests(s),
    wizard: model && s.filePath ? { sidecarFile: sidecarPathFor(s.filePath), hasSidecar: s.sidecar !== null } : null,
    proposal: s.proposal ? { id: s.proposal.id, title: s.proposal.title, status: 'waiting', ...(s.proposalOptions.length > 1 ? { alternatives: s.proposalOptions.map(p => p.title) } : {}), ...proposalReview(s.proposal) } : null,
    decidedProposals: s.decided,
  };
}

/** The state of the review of a waiting proposal, for the assistant: the limit questions and the answers of the user. */
function proposalReview(p: Proposal) {
  if (!p.review?.limits.length) return {};
  const answers = reviewAnswers(p);
  const against = answers.filter(a => a.agrees === false);
  return {
    review: {
      limitQuestions: p.review.limits.reduce((n, q) => n + q.cases.length, 0), answered: answers.length, answers,
      ...(against.length ? { note: 'Where "agrees" is false, the user expects another result than the proposal gives at a limit. Each answer is a test case of the proposal, so that case fails. Make a new proposal that gives the result the user expects, or ask the user.' } : {}),
    },
  };
}

/**
 * One key of the sidecar for the assistant: its path, its lines and the numbered text of those lines. A key that the
 * sidecar does not have yet gets the nearest key around it; a text from the model has no path.
 */
export function sidecarPart(s: State, path: string | null, text?: string) {
  const shown = text !== undefined ? { textOnScreen: text } : {};
  if (!path) return { path: null, ...shown, comesFrom: 'a name in the model: the sidecar has no text for it yet' };
  const l = s.sidecar !== null ? keyLines(s.sidecar, path) : null;
  if (l?.exact) return { path, ...shown, lines: l.from === l.to ? `${l.from}` : `${l.from}-${l.to}`, text: numberedLines(s.sidecar!, l.from, l.to).join('\n') };
  return { path, ...shown, inSidecar: false, note: 'The sidecar does not have this key yet: the wizard shows its default text. Add the key to change the text.', ...(l ? { nearestKey: { path: l.path, line: l.from } } : {}) };
}

const lineCount = (text: string) => text.replace(/\n$/, '').split('\n').length;
/** A path of the sidecar as an agent gives it: "questions.amount.title", or a list such as ["steps", 0, "title"]. */
function pathInput(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (Array.isArray(v) && v.length) return v.reduce<string>((out, k) => (typeof k === 'number' ? `${out}[${k}]` : out ? `${out}.${k}` : String(k)), '');
  return null;
}
/**
 * get_wizard_sidecar {path} or {lines}: only one key or a range of lines, with numbers, and the problems on those
 * lines. Null when neither is given (then the answer is the whole sidecar).
 */
function sidecarRange(s: State, pathArg: unknown, linesArg: unknown) {
  const path = pathInput(pathArg);
  if (!path && (linesArg === undefined || linesArg === null || linesArg === '')) return null;
  if (s.sidecar === null) throw new Error('This model has no sidecar yet. Call get_wizard_sidecar without "path" and "lines" for the names that a first sidecar can use.');
  const total = lineCount(s.sidecar);
  const check = checkWizard(s.model!, s.sidecar, s.filePath);
  const base = { sidecarFile: s.filePath ? sidecarPathFor(s.filePath) : null, unsavedChanges: isDirty(s), mode: check.mode, lineCount: total };
  const problemsIn = (from: number, to: number) => {
    const list = check.problems.filter(p => p.line !== undefined && p.line >= from && p.line <= to).map(problemLine);
    return list.length ? { problems: list } : {};
  };
  if (path) {
    const part = sidecarPart(s, path);
    const l = keyLines(s.sidecar, path);
    if (!l) throw new Error(`The sidecar has no key on the path "${path}". Call get_wizard_sidecar without "path" for the whole text.`);
    return { ...base, ...part, ...(l.exact ? problemsIn(l.from, l.to) : {}) };
  }
  const m = /^\s*(\d+)\s*(?:(?:-|to|\.\.)\s*(\d+))?\s*$/.exec(Array.isArray(linesArg) ? linesArg.join('-') : String(linesArg));
  if (!m) throw new Error(`"lines" must be a line or a range of lines, for example "371" or "371-390". The sidecar has ${total} lines.`);
  const from = Math.max(1, Number(m[1])), to = Math.min(total, Number(m[2] ?? m[1]));
  if (from > total || to < from) throw new Error(`The sidecar has ${total} lines. Give lines from 1 to ${total}.`);
  const most = 400;
  return { ...base, lines: from === to ? `${from}` : `${from}-${Math.min(to, from + most - 1)}`, text: numberedLines(s.sidecar, from, to, most).join('\n'), ...problemsIn(from, to) };
}

// ------------------------------------------------------------------ a long sidecar: a map of keys, and text in parts

/**
 * Above this length (in characters), get_wizard_sidecar gives a map of the keys with their lines, not the whole
 * text. Some hosts refuse a large input or answer of one action (the Copilot app with a sidecar of about 100 KB).
 */
export const LONG_SIDECAR = 25_000;
/** The most parts of one sidecar text that comes in parts. */
export const MOST_SIDECAR_PARTS = 50;

/** get_wizard_sidecar for a long sidecar: the keys with their lines, and how to read and send the text. */
function longSidecarMap(s: State) {
  const text = s.sidecar!;
  const map = keyMap(text, 2, 200);
  const total = lineCount(text);
  const how = `Read the text of one key with "path", or of some lines with "lines" (at most 400 lines in one answer). Change it with the operations set_sidecar and remove_sidecar of propose_change. To send a new full text, send it in parts of at most ${LONG_SIDECAR.toLocaleString('en')} characters: propose_change {sidecar: "<whole lines>", sidecarPart: {part: 1, parts: n}}, then part 2 and so on.`;
  return {
    sidecarLength: text.length, lineCount: total,
    ...(map
      ? { keys: map.keys.map(k => ({ path: k.path, lines: k.from === k.to ? `${k.from}` : `${k.from}-${k.to}` })), ...(map.more ? { moreKeys: map.more } : {}) }
      : { keys: null }),
    note: `The sidecar is long (${text.length.toLocaleString('en')} characters, ${total} lines), so this answer has a map of its keys and not the whole text${map ? '' : ' (here no map: the text is not valid YAML; "problems" says where)'}. ${how} Give "whole": true only when you must have the whole text in one answer.`,
  };
}

/**
 * The parts of a sidecar text that came so far, by action: the model file, the open session and the revision at part
 * 1, the texts and the other fields of each part.
 */
const partsSoFar = new Map<string, { file: string | null; session: number; rev: number; parts: number; texts: string[]; fields: Record<string, unknown>[] }>();
/** The workbench as it was at part 1 of a proposal in parts. */
type PartsStart = { action: string; session: number; rev: number };

/**
 * A proposal in parts is made from what the assistant read before part 1. When the user changed the model, the tests or
 * the sidecar after that, or the file was opened again, the proposal would take those changes back: refuse it, and
 * forget its parts. Nothing is shown and nothing changes in the workbench.
 */
function sameAsAtPart1(start: PartsStart) {
  if (start.session === openSession && start.rev === state.rev) return;
  partsSoFar.delete(start.action);
  throw new Error(`The model, the tests or the sidecar changed in the workbench after part 1 came (the user made a change, or the file was opened again). Nothing is shown, and the parts that came are gone. Read the sidecar again with get_wizard_sidecar, and send the text again from part 1.`);
}

/**
 * A long sidecar text can come in parts, one action call each: {sidecar: "<whole lines>", sidecarPart: {part, parts}}.
 * Until the last part comes, `answer` says which part to send next. With the last part, `full` is the input with the
 * whole text in "sidecar": the parts in order, each one ended with a line end. The other fields can come with any
 * part (a later part wins). A part that came already can come again: it replaces that part, and the parts after it
 * go, with their fields. Each action keeps its own parts.
 */
export function sidecarInParts(action: string, input: Record<string, any>): { full: Record<string, any>; start?: PartsStart } | { answer: Record<string, unknown> } {
  const { sidecarPart, ...rest } = input;
  if (sidecarPart === undefined || sidecarPart === null) return { full: input };
  const part = Number(sidecarPart?.part), parts = Number(sidecarPart?.parts);
  if (typeof sidecarPart !== 'object' || !Number.isInteger(part) || !Number.isInteger(parts) || parts < 1 || parts > MOST_SIDECAR_PARTS || part < 1 || part > parts)
    throw new Error(`"sidecarPart" must be {"part": n, "parts": m}, with m from 1 to ${MOST_SIDECAR_PARTS} and n from 1 to m.`);
  if (typeof rest.sidecar !== 'string') throw new Error(`Give the text of part ${part} of the sidecar in "sidecar".`);
  if (Array.isArray(rest.alternatives)) throw new Error('A sidecar in parts is for one proposal, not for "alternatives". Send the alternatives with set_sidecar operations, or send one full text in parts.');
  const file = state.filePath;
  const sofar = partsSoFar.get(action);
  if (part > 1 && (!sofar || sofar.file !== file || sofar.parts !== parts)) {
    throw new Error(`Part ${part} of ${parts} came, but no part 1 of ${parts} for ${action} came before it. Send the sidecar again from part 1.`);
  }
  if (part > 1 && sofar!.texts.length < part - 1) {
    const next = sofar!.texts.length + 1;
    throw new Error(`Part ${part} of ${parts} came, but the next part is ${next}. Send part ${next} of ${parts}.`);
  }
  // a proposal: the workbench must be as it was at part 1 (a check of a text in parts does not change anything)
  if (part > 1 && action === 'propose_change') sameAsAtPart1({ action, session: sofar!.session, rev: sofar!.rev });
  const p = part === 1 ? { file, session: openSession, rev: state.rev, parts, texts: [] as string[], fields: [] as Record<string, unknown>[] } : sofar!;
  p.texts.length = part - 1;
  p.fields.length = part - 1;
  p.texts.push(rest.sidecar);
  delete rest.sidecar;
  p.fields.push(Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)));
  partsSoFar.set(action, p);
  if (part < parts) {
    return {
      answer: {
        status: 'part received', part, parts, charactersSoFar: p.texts.reduce((n, t) => n + t.length, 0),
        next: `Send part ${part + 1} of ${parts}: call ${action} again with "sidecarPart": {"part": ${part + 1}, "parts": ${parts}} and the next lines in "sidecar".`,
        note: action === 'propose_change'
          ? 'Nothing is shown to the user until the last part comes. The title, the description, the operations and the requestRef can come with any part.'
          : 'The check runs when the last part comes.',
      },
    };
  }
  const whole = p.texts.map(t => (t === '' || t.endsWith('\n') ? t : t + '\n')).join('');
  return { full: { ...Object.assign({}, ...p.fields), sidecar: whole }, start: { action, session: p.session, rev: p.rev } };
}

/** The selection of the Wizard view, for get_selection: the page, the picked parts with their lines, and the key at the cursor. */
function wizardSelection(s: State, w: WizardPlace) {
  return {
    sidecarFile: s.filePath ? sidecarPathFor(s.filePath) : null,
    page: w.page,
    ...(w.route.length ? { route: w.route } : {}),
    picked: w.parts.map(p => sidecarPart(s, p.path, p.text)),
    ...(w.cursor ? { cursor: sidecarPart(s, w.cursor) } : {}),
    ...(w.parts.length ? {} : { note: 'Nothing is picked in the preview. The user picks a text with a click, an answer or a button with Alt and a click, and more parts with Shift and a click.' }),
  };
}

/**
 * A few lines for the chat of a chat host (the context of the model, sent with the next message of the user): what
 * the user picked in the Wizard view, or where the cursor of the sidecar is. Empty when nothing is picked there.
 */
export function wizardContextText(snapshot: ReturnType<typeof buildSnapshot>): string {
  const w = (snapshot.selection as { wizard?: ReturnType<typeof wizardSelection> } | null)?.wizard;
  // only a pick or a cursor in the sidecar text: the Wizard view can stay open in a tile while the user works elsewhere
  if (!w || (!w.picked.length && !w.cursor)) return '';
  const where = (p: { path: string | null; lines?: string; inSidecar?: boolean }) =>
    !p.path ? 'from a name in the model' : p.lines ? `${p.path}, ${p.lines.includes('-') ? 'lines' : 'line'} ${p.lines} of ${w.sidecarFile}` : `${p.path} (not in the sidecar yet)`;
  const out = [`The user works in the Wizard view of DMN Workbench, on ${w.page}.`];
  if (w.picked.length) {
    out.push('Picked in the preview:');
    for (const p of w.picked) out.push(`- “${(p.textOnScreen ?? '').slice(0, 120)}”: ${where(p)}`);
  }
  if (w.cursor) out.push(`The cursor of the sidecar text is on ${where(w.cursor)}.`);
  out.push('When the user says "this", it means these parts. get_selection gives their lines with numbers; get_wizard_sidecar {path} gives one key.');
  return out.join('\n');
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushTimer = undefined; if (state.ready) api.pushState(buildSnapshot()); }, 200);
}
/** Sends the state now when a change waits for the timer of `schedulePush`. */
async function pushNow() {
  if (pushTimer === undefined) return;
  clearTimeout(pushTimer);
  pushTimer = undefined;
  if (state.ready) await api.pushState(buildSnapshot());
}

/**
 * Answers one action of the assistant. The host answers get_model_summary, get_selection and get_proposal_status
 * from the state that the page sent. So a change that waits for its timer (a click of the user a moment before,
 * or a change by this action) goes to the host before the answer: the next action sees it.
 */
async function answerRequest(req: api.AgentRequest): Promise<unknown> {
  try { return await handleAgentRequest(req); } finally { await pushNow(); }
}

/** Answers one action of the assistant. Exported for the tests. */
export async function handleAgentRequest(req: api.AgentRequest): Promise<unknown> {
  const input = req.input ?? {};
  const open = () => { if (!state.model) throw new Error('No model is open in the workbench.'); return state.model; };
  switch (req.action) {
    case 'open_file': {
      if (isDirty()) throw new Error('The open model has unsaved changes. Ask the user to save first.');
      await refreshFiles();
      await openFile(String(input.path));
      if (state.loadError) throw new Error(state.loadError);
      // The host answers get_model_summary from the state that the page sent. Send it now, before the answer,
      // so that the next action does not see the model that was open before.
      clearTimeout(pushTimer);
      pushTimer = undefined;
      const snapshot = buildSnapshot();
      await api.pushState(snapshot);
      return snapshot.summary;
    }
    case 'propose_change': {
      const got = sidecarInParts('propose_change', input);
      if ('answer' in got) return got.answer;
      await prepareImportOperations(got.full);
      // the user can change the model while the imported files are read
      if (got.start) sameAsAtPart1(got.start);
      return propose(got.full);
    }
    case 'list_imports': { open(); return { file: state.filePath, imports: describeImports(state, true), modelsInTheWorkspace: await importableModels() }; }
    case 'propose_test_cases': {
      open();
      if (!Array.isArray(input.cases) || !input.cases.length) throw new Error('Give at least one case in "cases".');
      const known = new Set(state.tests.cases.map(c => c.name));
      const operations: Operation[] = input.cases.map((c: Record<string, unknown>) => ({ ...c, op: known.has(String(c.name)) ? 'update_test_case' : 'add_test_case' }));
      const n = operations.length;
      const answer = propose({ title: input.title ?? `${n} test ${n === 1 ? 'case' : 'cases'}`, description: input.description, operations, requestRef: input.requestRef });
      const p = state.proposal!;
      const cases = input.cases.map((c: Record<string, unknown>) => {
        const i = p.tests.cases.findIndex(x => x.name === c.name);
        const r = p.results[i];
        return { name: c.name, wouldPass: r?.pass, modelGives: r?.evaluation?.values, error: r?.error, ...noteFields(r) };
      });
      // the count comes first, so that an assistant cannot miss it
      const withWarnings = cases.filter((c: { inputWarnings?: string[]; problems?: string[] }) => c.inputWarnings || c.problems).length;
      return { casesWithWarnings: withWarnings, ...(withWarnings ? { warning: warningNote(withWarnings) } : {}), ...answer, cases };
    }
    case 'validate_wizard': {
      open();
      const got = sidecarInParts('validate_wizard', input);
      if ('answer' in got) return got.answer;
      const draft = got.full.sidecar;
      return describeWizard(state, typeof draft === 'string' && draft.trim() ? draft : undefined);
    }
    case 'get_wizard_sidecar': {
      const model = open();
      const part = sidecarRange(state, input.path, input.lines);
      if (part) return part;
      const facts = modelFacts(model);
      const about = describeWizard(state);
      const long = state.sidecar !== null && state.sidecar.length > LONG_SIDECAR && input.whole !== true;
      return {
        ...about, unsavedChanges: isDirty(),
        ...(long
          ? longSidecarMap(state)
          : {
              sidecar: state.sidecar, ...(state.sidecar !== null ? { lineCount: lineCount(state.sidecar) } : {}),
              note: state.sidecar === null ? `This model has no sidecar yet. It still gives a form wizard with the names from the model. Propose a first sidecar with propose_change {sidecar: "<the full YAML text>"}. A text of more than ${LONG_SIDECAR.toLocaleString('en')} characters goes in parts: give "sidecarPart" {part, parts} with each part.` : undefined,
            }),
        namesInTheModel: {
          decisions: facts.decisions, topDecision: facts.topDecision,
          inputData: facts.inputs.map(name => ({ name, fields: fieldsOfInput(model, name).map(f => ({ field: f.path, type: f.typeRef, permittedValues: f.allowed.length ? f.allowed : undefined })) })),
          resultValues: resultValues(model, facts.topDecision),
          ...(facts.intake ? { intakeDecision: facts.intake, questionKeys: facts.questionKeys, terminalActions: facts.actions, checkIds: facts.gateIds } : {}),
        },
        format: formatReference(about.mode),
      };
    }
    case 'create_model': {
      // The host checked the path (inside the workspace, a .dmn file, not there yet).
      const path = String(input.path);
      const model = engine.createModel(String(input.name ?? '').trim() || path.replace(/^.*\//, '').replace(/\.dmn$/i, ''));
      try { await api.createFile(path, engine.serializeDmn(model)); }
      catch (e) {
        if ((e as { status?: number }).status === 409) throw new Error(`The file "${path}" exists already. Nothing was changed. Open it with open_file, or give another path.`);
        throw new Error(`The model could not be made. ${(e as Error).message}`);
      }
      await refreshFiles();
      const made = { created: path, name: model.name, namespace: model.namespace };
      toast(`The assistant made the model "${path}".`);
      if (input.open === false) return { ...made, opened: false, note: 'The file is made. Open it with open_file.' };
      // The open model is not thrown away: unsaved changes and a waiting proposal stay as they are.
      if (state.model && isDirty()) return { ...made, opened: false, note: `The file is made, but it is not opened: the open model (${state.filePath}) has unsaved changes, and they are kept. Ask the user to save (Ctrl S) or to undo the changes. Then call open_file with "${path}".` };
      if (state.proposal) return { ...made, opened: false, note: `The file is made, but it is not opened: the proposal "${state.proposal.title}" waits for the user in the open model (${state.filePath}). Ask the user to accept or reject it. Then call open_file with "${path}".` };
      // The user can change the open model while the new file loads. The check runs again right before the
      // open model is replaced: with a change or a proposal by then, the new file is not opened.
      const before = state.filePath;
      await openFile(path, () => state.filePath === before && !(state.model && isDirty()) && !state.proposal);
      if (state.filePath !== path) return { ...made, opened: false, note: `The file is made, but it is not opened: the open model (${state.filePath}) changed while the new file was loading, and the change is kept. Ask the user to save (Ctrl S), or to accept or reject the proposal. Then call open_file with "${path}".` };
      if (state.loadError) throw new Error(state.loadError);
      clearTimeout(pushTimer);
      pushTimer = undefined;
      const snapshot = buildSnapshot();
      await api.pushState(snapshot);
      return { ...made, opened: true, ...snapshot.summary };
    }
    case 'run_tests': runNow(); return describeTests(state);
    case 'get_model_xml': { const model = open(); return { file: state.filePath, unsavedChanges: isDirty(), dmn: engine.serializeDmn(model), tests: stringifyTests(state.tests, state.filePath?.replace(/^.*\//, '')), sidecar: state.sidecar }; }
    case 'get_element': { const model = open(); return describeElement(model, needElement(model, input.element), true); }
    case 'analyze_table': {
      const model = open();
      const el = needElement(model, input.element);
      if (!hasTable(el)) throw new Error(`"${(el as { name: string }).name}" has no decision table.`);
      return describeCheck(model, el);
    }
    case 'validate_model': {
      const model = open();
      runNow();
      const ends = looseEnds(model);
      const covered = coverage(model, state.tests, state.results);
      return {
        problems: state.issues.filter(notType).map(issueLine),
        typeWarnings: state.issues.filter(i => !notType(i)).map(issueLine),
        tables: model.drgElements.filter(hasTable).map(el => describeCheck(model, el)),
        inputsThatNoDecisionReads: ends.unusedInputs, elementsWithoutLogic: ends.noLogic,
        tests: testCounts(state.results),
        testCasesWithWarnings: state.tests.cases.map((c, i) => ({ name: c.name, warnings: warningsOf(state.results[i]) })).filter(x => x.warnings.length),
        // the short lists of get_coverage
        rulesWithNoTest: covered.rulesWithNoTest, decisionsWithNoExpectation: covered.decisionsWithNoExpectation, rulesWithNoSource: covered.rulesWithNoSource,
      };
    }
    case 'evaluate_case': {
      const model = open();
      let inputs = input.inputs as Record<string, unknown> | undefined;
      let named: TestCase | undefined;
      if (input.testCase !== undefined) {
        named = state.tests.cases.find(c => c.name === input.testCase);
        if (!named) throw new Error(`There is no test case with the name "${input.testCase}". The cases are: ${state.tests.cases.map(c => c.name).join(', ')}.`);
        inputs ??= named.inputs;
      }
      if (!inputs || typeof inputs !== 'object') throw new Error('Give "testCase" (the name of a case) or "inputs" (values by input data name).');
      const out = explainEvaluation(model, inputs, Array.isArray(input.decisions) ? input.decisions : undefined);
      const r = named ? state.results[state.tests.cases.indexOf(named)] : undefined;
      return { testCase: named?.name, inputs, ...out, expected: named?.expect, result: named ? (r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation') : undefined };
    }
    case 'evaluate_cases': {
      const model = open();
      return { file: state.filePath, unsavedChanges: isDirty(), ...evaluateBatch(model, input) };
    }
    case 'select': {
      const el = input.element ? needElement(open(), input.element) : undefined;
      const path = pathInput(input.sidecarPath);
      if (path) {
        // check first: a wrong path changes nothing
        open();
        if (state.sidecar === null) throw new Error('This model has no sidecar yet, so there is no key to show.');
        if (!keyLines(state.sidecar, path)) throw new Error(`The sidecar has no key on the path "${path}". get_wizard_sidecar gives the keys with their paths.`);
      }
      if (el) openFocus(el.id);
      if (input.testCase !== undefined) { const i = state.tests.cases.findIndex(c => c.name === input.testCase); if (i < 0) throw new Error(`There is no test case with the name "${input.testCase}".`); selectCase(i); }
      if (path) {
        // The Wizard view marks the key in the text and picks its part in the preview, when the page shows it. It
        // never changes the answers or the page: when the page does not show the key, a note offers to go there.
        const at = ++showCount;
        const shown = new Promise<boolean | 'hidden' | null>(done => { showWaits.set(at, done); setTimeout(() => { showWaits.delete(at); done(null); }, 3000); });
        setView('wizard');
        setState({ wizardShow: { path, at } });
        const inPreview = await shown;
        const part = sidecarPart(state, path);
        return {
          ...part,
          shownInPreview: inPreview === true,
          note: inPreview === true ? 'The Wizard view marks the lines of the key, and the preview marks its part with the tool bar.'
            : inPreview === 'hidden' ? 'The Wizard view marks the lines of the key. The page of the preview has the part, but a condition (showIf) hides it now: an answer that meets the condition shows it. The answers of the user stay as they are.'
            : inPreview === false ? 'The Wizard view marks the lines of the key. The page of the preview does not show it now: a note under the preview offers to go there. The answers of the user stay as they are.'
            : 'The Wizard view is open. The preview was not ready yet, so the key may not be marked.',
          ...(el || input.testCase !== undefined ? { selection: buildSnapshot().selection } : {}),
        };
      }
      return buildSnapshot().selection;
    }
    default: {
      const extra = agentExtras(state, req.action, input, { needElement, describeElement });
      if (extra !== undefined) return extra;
      throw new Error(`The workbench does not know the action "${req.action}".`);
    }
  }
}

export function layoutNow() {
  update('Auto layout', model => { if (model.diagrams[0]) model.diagrams[0].edges = []; autoLayout(model); });
}

// for the smoke test and for debugging in the console
export const debug = { handleAgentRequest };
