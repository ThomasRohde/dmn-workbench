/**
 * The review of a proposal (since 1.28.0). A pass count alone can hide a wrong change. Example: a proposal moves a
 * limit from 15 to 20 and also changes the expected value of the test case at 16. Every test passes, also when the
 * new limit is one step off. So the review compares with the test cases as they were before the proposal, and shows:
 * - the results that change: each old test case with the model now and with the change;
 * - the expected values that the proposal changes or removes, old and new;
 * - the test cases that give an error with the change;
 * - questions at each number limit that the change moves or adds: cases just below, on and just above the limit,
 *   made from a test case. The user says what the result must be before the page shows the two results.
 * The limit questions are for a decision table with one result (hit policy UNIQUE, ANY, FIRST or PRIORITY), a
 * column that reads input data directly, and outputs that are fixed values.
 */
import type { DecisionResult, DecisionTable, DmnModel, Issue } from './engine';
import * as engine from './engine';
import type { TestsDoc } from './tests-file';
import type { CaseResult } from './store';
import { exprOf } from './model-ops';

export interface ResultChange {
  case: string; decision: string; now: unknown; withChange: unknown;
  /** The value that the old test case expects for this decision, when it expects one. */
  expected?: unknown;
  /** The proposal changes the expected value of this decision in this test case too. */
  expectationChanges?: boolean;
}
export interface ExpectationChange { case: string; what: 'changed' | 'removed' | 'new' | 'inputs'; decision?: string; before?: unknown; after?: unknown }
export interface CaseError {
  case: string; text: string;
  /** The same error was there before the change too. */
  before: boolean;
  /** The old test case, as it was before the proposal: the proposal removes it or changes its inputs. */
  old?: boolean;
}
export interface Choice { label: string; value: unknown }
export interface LimitCase {
  value: number; where: 'below' | 'on' | 'above'; inputs: Record<string, unknown>;
  now: unknown; withChange: unknown;
  /** The rule (from 1) that gives the result, and its note: the source or the assumption. */
  nowRule?: number; nowNote?: string; changeRule?: number; changeNote?: string;
  /** The error of the decision at this case, now and with the change. A result with an error is never right. */
  nowError?: string; changeError?: string;
}
export interface LimitQuestion {
  decisionId: string; decision: string; column: string; limit: number;
  /** new: only the change has the limit. gone: only the model now has it. same: both have it, and a result around it changes. */
  kind: 'new' | 'gone' | 'same';
  baseCase: string; cases: LimitCase[]; choices: Choice[];
}
export interface Review {
  results: ResultChange[]; expectations: ExpectationChange[]; errors: CaseError[]; limits: LimitQuestion[];
  /**
   * Limits that the review did not check or that have no questions: there are too many, or no test case to start
   * from. Each is a limit that the change moves or a limit that the review could not run in its work limit.
   */
  skippedLimits: number;
}
export interface Side { model: DmnModel; tests: TestsDoc; results: CaseResult[] }
export type Evaluate = (model: DmnModel, tests: TestsDoc) => CaseResult[];

const MAX_LIMITS = 6;
/** The work limit: at most this many limits are run (three cases each, with the model now and with the change). */
const MAX_PROBED = 20;
const ONE_RESULT = new Set(['UNIQUE', 'ANY', 'FIRST', 'PRIORITY']);

/** One text for a value, with the keys of each group in order, so that two equal values give the same text. */
const key = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x)) ?? 'undefined';
export const same = (a: unknown, b: unknown) => key(a) === key(b);
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A short text of a fixed output value, for a choice. */
export function choiceLabel(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && !Array.isArray(v)) return Object.entries(v).map(([k, x]) => `${k}: ${choiceLabel(x)}`).join(', ');
  return v === null ? 'null' : JSON.stringify(v);
}

/**
 * The key of a step of a path in a group of input values: the name, or for the first step also the id of the input
 * data. A test case can give an input by its id, as the engine allows.
 */
function keyOf(o: object, step: string, id?: string): string | undefined {
  const keys = Object.keys(o);
  return keys.find(x => norm(x) === norm(step)) ?? (id !== undefined ? keys.find(x => x === id) : undefined);
}
/** The number at a path of the input values, or undefined. `id` is the id of the input data of the first step. */
function numberAt(inputs: unknown, path: string[], id?: string): number | undefined {
  let o: unknown = inputs;
  for (const [i, step] of path.entries()) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return undefined;
    const k = keyOf(o, step, i === 0 ? id : undefined);
    if (k === undefined) return undefined;
    o = (o as Record<string, unknown>)[k];
  }
  return typeof o === 'number' && Number.isFinite(o) ? o : undefined;
}
/** A copy of the input values with another number at the path. The keys stay as the test case gives them. */
function withNumber(inputs: Record<string, unknown>, path: string[], value: number, id?: string): Record<string, unknown> {
  const out = structuredClone(inputs);
  let o = out as Record<string, unknown>;
  path.forEach((step, i) => {
    const k = keyOf(o, step, i === 0 ? id : undefined)!;
    if (i === path.length - 1) o[k] = value;
    else o = o[k] as Record<string, unknown>;
  });
  return out;
}

/** The number of decimal places of a number, also when JavaScript writes it with an exponent (1e-7). At most 20. */
export function decimals(n: number): number {
  const [mantissa, exponent] = String(n).toLowerCase().split('e');
  const places = (mantissa.split('.')[1] ?? '').length - Number(exponent ?? 0);
  return Math.min(20, Math.max(0, places));
}

const PLAIN: Record<string, string> = { string: 'string', number: 'number', boolean: 'boolean' };
/**
 * True when the engine gives the value of an output cell as it is: null, or a text, a number or a true/false value
 * that fits the type of the output. The engine changes other values to the type (a list of one item becomes the
 * item, for example), so those are not choices.
 */
function plain(v: unknown, ...typeRefs: (string | undefined)[]): boolean {
  if (v === null) return true;
  if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') return false;
  return typeRefs.every(t => { const name = t?.trim().replace(/^feel:/, '').toLowerCase(); return !name || !(name in PLAIN) || PLAIN[name] === typeof v; });
}

/**
 * The fixed values that the table can give, from the rules now and with the change. Null when an output is not a
 * fixed, plain value. `decisionType` is the type of the decision: the engine fits the result of a table of one
 * output to it too.
 */
function choicesOf(tables: DecisionTable[], decisionType?: string): Choice[] | null {
  const out: Choice[] = [];
  const add = (value: unknown) => { if (!out.some(c => same(c.value, value))) out.push({ label: value === null ? 'No result' : choiceLabel(value), value }); };
  // A fixed value gives the same at two different times: an output such as today() is not a choice.
  const valueOf = (text: string): { ok: boolean; json: unknown } => {
    const a = engine.evaluateFeel(text, {}, { now: new Date(Date.UTC(2001, 0, 1)) }), b = engine.evaluateFeel(text, {}, { now: new Date(Date.UTC(2031, 6, 15, 12)) });
    return { ok: !a.issues.length && !b.issues.length && same(a.json, b.json) && (a.json !== null || text.trim() === 'null'), json: a.json };
  };
  /** Adds the value of one row of output texts. False when a text is not a fixed value. */
  const addRow = (t: DecisionTable, texts: string[]): boolean => {
    const row = texts.map(valueOf);
    if (row.some((x, i) => !x.ok || !plain(x.json, t.outputs[i]?.typeRef, t.outputs.length === 1 ? decisionType : undefined))) return false;
    // the names of the outputs as the engine gives them: spaces made normal, and "output 1" for a column with no name
    add(t.outputs.length === 1 ? row[0].json : Object.fromEntries(t.outputs.map((o, i) => [norm(o.name ?? `output ${i + 1}`), row[i].json])));
    return true;
  };
  let noMatch = false;
  for (const t of tables) {
    for (const rule of t.rules) if (!addRow(t, t.outputs.map((_o, i) => rule.outputEntries[i]?.text ?? ''))) return null;
    // the default output is the result when no rule matches: a column with no default gives null
    if (t.outputs.some(o => o.defaultOutputEntry?.text.trim())) {
      if (!addRow(t, t.outputs.map(o => o.defaultOutputEntry?.text.trim() || 'null'))) return null;
    } else noMatch = true;
  }
  // a table with no default output gives no result (null) when no rule matches: the user can expect that too
  if (noMatch) add(null);
  return out.length > 1 ? out : null;
}

/** The decisions whose logic or name the proposal changes, by their name with the change. */
function changedDecisions(before: DmnModel, after: DmnModel): string[] {
  const old = new Map(before.drgElements.map(e => [e.id, e]));
  return after.drgElements.filter(e => e.kind === 'decision').filter(e => {
    const p = old.get(e.id);
    return !p || p.name !== e.name || !same(exprOf(p) ?? null, exprOf(e) ?? null);
  }).map(e => e.name);
}

const errorOf = (r: CaseResult | undefined): string | undefined =>
  !r ? undefined : r.error ?? (r.evaluation && !r.evaluation.ok ? r.evaluation.issues.find(i => i.severity === 'error')?.message ?? 'A decision gives an error.' : undefined);

interface Fault { key: string; text: string }
/** The errors in a list of issues: one key for each kind of error at each element and field. */
const faultsIn = (issues: Issue[]): Fault[] =>
  issues.filter(i => i.severity === 'error').map(i => ({ key: [i.code, i.importName ?? '', i.elementId ?? '', i.path ?? ''].join('|'), text: i.message }));
/** The errors of the run of a test case. */
function faultsOf(r: CaseResult | undefined): Fault[] {
  if (!r) return [];
  if (r.error) return [{ key: `run|${r.error}`, text: r.error }];
  const list = faultsIn(r.evaluation?.issues ?? []);
  return list.length || !r.evaluation || r.evaluation.ok ? list : [{ key: 'failed', text: 'A decision gives an error.' }];
}
/**
 * The error of a case with the change, compared with the errors now one by one: a new error shows also when the
 * case had another error before. Undefined when the case has no error with the change.
 */
function compareFaults(now: Fault[], later: Fault[]): { text: string; before: boolean } | undefined {
  if (!later.length) return undefined;
  const fresh = later.find(f => !now.some(x => x.key === f.key));
  return fresh ? { text: fresh.text, before: false } : { text: later[0].text, before: true };
}

/**
 * The review of a change. `before` is the model, the tests and the results now; `after` is the proposal. The old
 * test cases are run with the change too (`evaluate`), so a changed expected value cannot hide a changed result.
 */
export function reviewChange(before: Side, after: Side, evaluate: Evaluate): Review {
  // 1. the results that change: the old cases, as they were, with the model now and with the change
  const changed = changedDecisions(before.model, after.model);
  const oldWithChange = evaluate(after.model, before.tests);
  const newCases = new Map(after.tests.cases.map(c => [c.name, c]));
  const results: ResultChange[] = [];
  before.tests.cases.forEach((c, i) => {
    const a = before.results[i]?.evaluation?.values ?? {}, b = oldWithChange[i]?.evaluation?.values ?? {};
    // each decision: also one that the proposal does not change, but that uses a changed decision or knowledge model
    for (const name of new Set([...Object.keys(c.expect ?? {}), ...changed, ...Object.keys(a), ...Object.keys(b)])) {
      if (!(name in a) && !(name in b)) continue;
      if (same(a[name], b[name])) continue;
      const expects = !!c.expect && name in c.expect;
      const later = newCases.get(c.name);
      results.push({
        case: c.name, decision: name, now: a[name], withChange: b[name],
        ...(expects ? { expected: c.expect[name] } : {}),
        ...(expects && later && !same(later.expect?.[name], c.expect[name]) ? { expectationChanges: true } : {}),
      });
    }
  });

  // 2. the expected values that the proposal changes or removes, and its new test cases
  const expectations: ExpectationChange[] = [];
  for (const c of before.tests.cases) {
    const n = newCases.get(c.name);
    if (!n) { expectations.push({ case: c.name, what: 'removed' }); continue; }
    for (const name of new Set([...Object.keys(c.expect ?? {}), ...Object.keys(n.expect ?? {})]))
      if (!same(c.expect?.[name], n.expect?.[name])) expectations.push({ case: c.name, what: 'changed', decision: name, before: c.expect?.[name], after: n.expect?.[name] });
    if (!same(c.inputs ?? {}, n.inputs ?? {})) expectations.push({ case: c.name, what: 'inputs' });
  }
  const oldNames = new Set(before.tests.cases.map(c => c.name));
  for (const n of after.tests.cases) if (!oldNames.has(n.name)) expectations.push({ case: n.name, what: 'new' });

  // 3. the test cases that give an error with the change
  const errors: CaseError[] = [];
  after.tests.cases.forEach((c, i) => {
    const j = before.tests.cases.findIndex(x => x.name === c.name);
    const e = compareFaults(j >= 0 ? faultsOf(before.results[j]) : [], faultsOf(after.results[i]));
    if (e) errors.push({ case: c.name, ...e });
  });
  // the old test cases with the change: a proposal that removes a test case or changes its inputs cannot hide an error
  before.tests.cases.forEach((c, i) => {
    const n = newCases.get(c.name);
    if (n && same(n.inputs ?? {}, c.inputs ?? {})) return;
    const e = compareFaults(faultsOf(before.results[i]), faultsOf(oldWithChange[i]));
    if (e) errors.push({ case: c.name, ...e, old: true });
  });

  // 4. questions at the number limits that the change moves
  const limits: LimitQuestion[] = [];
  let skippedLimits = 0, probed = 0;
  for (const el of after.model.drgElements) {
    const prev = before.model.drgElements.find(e => e.id === el.id);
    const t1 = exprOf(el), t0 = prev ? exprOf(prev) : undefined;
    if (el.kind !== 'decision' || t1?.kind !== 'decisionTable' || t0?.kind !== 'decisionTable' || same(t0, t1)) continue;
    const l0 = engine.tableLimits(before.model, el.id), l1 = engine.tableLimits(after.model, el.id);
    if (!l0 || !l1 || !ONE_RESULT.has(l1.hitPolicy) || !ONE_RESULT.has(l0.hitPolicy)) continue;
    const choices = choicesOf([t0, t1], el.variable?.typeRef);
    if (!choices) continue;
    // the old cases that reach this decision with no error: the start of each limit case
    const starts = before.tests.cases.map((c, i) => ({ c, r: before.results[i] })).filter(x => x.r?.evaluation?.decisions[el.id] && !errorOf(x.r));
    const asked: { q: Omit<LimitQuestion, 'cases'>; values: { value: number; where: LimitCase['where']; inputs: Record<string, unknown> }[] }[] = [];
    l1.columns.forEach(col => {
      const old = l0.columns.find(x => x.text === col.text);
      if (!old || !col.path || col.source !== 'input') return;
      const inputId = before.model.drgElements.find(e => e.kind === 'inputData' && e.name === col.path![0])?.id;
      const all = [...new Set([...old.numbers, ...col.numbers])].sort((a, b) => a - b);
      if (!all.length) return;
      const d = col.whole ? 0 : Math.max(...all.map(decimals));
      const step = 10 ** -d;
      const round = (n: number) => Number(n.toFixed(d));
      for (const limit of all) {
        let best: { c: (typeof starts)[number]['c']; dist: number } | undefined;
        for (const x of starts) {
          const v = numberAt(x.c.inputs, col.path, inputId);
          if (v !== undefined && (!best || Math.abs(v - limit) < best.dist)) best = { c: x.c, dist: Math.abs(v - limit) };
        }
        const kind = !old.numbers.includes(limit) ? 'new' : !col.numbers.includes(limit) ? 'gone' : 'same';
        if (!best) { if (kind !== 'same') skippedLimits++; continue; }
        const values = ([['below', round(limit - step)], ['on', limit], ['above', round(limit + step)]] as const).map(([where, value]) => ({ where, value, inputs: withNumber(best!.c.inputs ?? {}, col.path!, value, inputId) }));
        asked.push({ q: { decisionId: el.id, decision: el.name, column: col.label || col.text, limit, kind, baseCase: best.c.name, choices }, values });
      }
    });
    // the work limit, before the runs: the new and gone limits first (each one is a question), then the limits that
    // both have (a question only when a result changes). The limits over the work limit are not checked.
    const order = [...asked.filter(a => a.q.kind !== 'same'), ...asked.filter(a => a.q.kind === 'same')];
    let moved = limits.length;
    const chosen = new Set(order.filter(a => {
      const room = probed < MAX_PROBED && (a.q.kind === 'same' || moved < MAX_LIMITS);
      if (!room) { skippedLimits++; return false; }
      probed++;
      if (a.q.kind !== 'same') moved++;
      return true;
    }));
    asked.splice(0, asked.length, ...asked.filter(a => chosen.has(a)));
    if (!asked.length) continue;
    // one run of all limit cases of this table with the model now, and one with the change. Each run has the
    // settings of its own test file (the clock `now:`): an answer becomes a test case of the proposal.
    const cases = asked.flatMap(a => a.values.map(v => ({ name: `${a.q.column} ${v.value}`, inputs: v.inputs, expect: {} })));
    const r0 = evaluate(before.model, { ...before.tests, cases }), r1 = evaluate(after.model, { ...after.tests, cases });
    const note = (t: DecisionTable, r: number | undefined) => (r === undefined ? undefined : t.rules[r]?.annotationEntries[0]?.trim() || undefined);
    // the error of the decision (for example two rules of a Unique table that match), or of the run
    const fault = (r: CaseResult | undefined, x: DecisionResult | undefined): Fault[] => (x ? faultsIn(x.issues) : faultsOf(r).length ? faultsOf(r) : [{ key: 'none', text: 'The decision gives no result.' }]);
    let k = 0;
    for (const a of asked) {
      const cases: LimitCase[] = a.values.map(v => {
        const x = r0[k]?.evaluation?.decisions[el.id], y = r1[k]?.evaluation?.decisions[el.id];
        const f0 = fault(r0[k], x), e1 = compareFaults(f0, fault(r1[k], y));
        const nowError = f0[0]?.text, changeError = e1?.text;
        k++;
        const nowRule = x?.table?.selectedRules[0], changeRule = y?.table?.selectedRules[0];
        // a new error at a limit case is an error of the change, also when nobody answers the question
        const name = `${a.q.decision}: ${a.q.column} ${v.value} (limit case)`;
        if (e1 && !e1.before && !errors.some(e => e.case === name)) errors.push({ case: name, text: e1.text, before: false });
        return {
          ...v, now: x ? x.json : null, withChange: y ? y.json : null,
          ...(nowRule !== undefined ? { nowRule: nowRule + 1, nowNote: note(t0, nowRule) } : {}),
          ...(changeRule !== undefined ? { changeRule: changeRule + 1, changeNote: note(t1, changeRule) } : {}),
          ...(nowError ? { nowError } : {}), ...(changeError ? { changeError } : {}),
        };
      });
      if (a.q.kind === 'same' && cases.every(c => same(c.now, c.withChange) && same(c.nowError, c.changeError))) continue;
      if (limits.length >= MAX_LIMITS) { skippedLimits++; continue; }
      limits.push({ ...a.q, cases });
    }
  }
  return { results, expectations, errors, limits, skippedLimits };
}

/** The test case that an answer to a limit question makes: the inputs of the limit case and the value that the user expects. */
export function answerCase(q: LimitQuestion, c: LimitCase, choice: Choice, taken: Set<string>) {
  let name = `${q.decision}: ${q.column} ${c.value} (review)`;
  for (let n = 2; taken.has(name); n++) name = `${q.decision}: ${q.column} ${c.value} (review ${n})`;
  return {
    name, description: `From the review of a change: ${c.where === 'on' ? 'on' : `just ${c.where}`} the limit ${q.limit}. Made from the test case "${q.baseCase}".`,
    inputs: c.inputs, expect: { [q.decision]: choice.value },
  };
}

/** Counts for the bar: the results that change, the expected values that change or go, and the errors. */
export function reviewCounts(r: Review) {
  return {
    results: r.results.length,
    expectations: r.expectations.filter(x => x.what !== 'new').length,
    errors: r.errors.filter(x => !x.before).length,
    limits: r.limits.length,
  };
}

/** The review for the assistant, in the answer of `propose_change`. Long lists are cut. */
export function reviewForAgent(r: Review) {
  const MAX = 25;
  const cut = <T, U>(name: string, list: T[], map: (x: T) => U) => (list.length ? { [name]: list.slice(0, MAX).map(map), ...(list.length > MAX ? { [name + 'More']: list.length - MAX } : {}) } : {});
  return {
    note: 'The review compares with the test cases as they were before this proposal. A changed expected value does not hide a changed result. Check each limit case against the policy: is "withChange" right just below, on and just above the limit? The user answers these questions in the workbench before the results show, and each answer becomes a test case.',
    ...cut('resultsThatChange', r.results, x => ({ case: x.case, decision: x.decision, now: x.now, withChange: x.withChange, ...('expected' in x ? { oldTestExpects: x.expected } : {}), ...(x.expectationChanges ? { proposalChangesTheExpectedValue: true } : {}) })),
    ...cut('expectedValuesThatChange', r.expectations.filter(x => x.what !== 'new'), x => (x.what === 'changed' ? { case: x.case, decision: x.decision, before: x.before ?? null, after: x.after ?? null } : x.what === 'removed' ? { case: x.case, removed: true } : { case: x.case, inputsChange: true })),
    ...cut('errors', r.errors, x => ({ case: x.case, error: x.text, ...(x.before ? { alsoBefore: true } : {}), ...(x.old ? { oldTestCase: true } : {}) })),
    ...cut('limitCases', r.limits, q => ({ decision: q.decision, column: q.column, limit: q.limit, limitIs: q.kind === 'same' ? 'kept' : q.kind, from: q.baseCase, cases: q.cases.map(c => ({ value: c.value, now: c.now, withChange: c.withChange, ...(c.nowError ? { errorNow: c.nowError } : {}), ...(c.changeError ? { errorWithChange: c.changeError } : {}) })) })),
    ...(r.skippedLimits ? { limitsNotChecked: r.skippedLimits } : {}),
  };
}
