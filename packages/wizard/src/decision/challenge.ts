/** Challenge one number limit at a time in a private copy of the main model. */
import { boxedParts, createEngine, feelTree, serializeDmn, type DmnModel, type Expression, type FeelNode } from '@dmn-workbench/engine';
import { createDecider, type Decider, type DecisionModelSource, type TestCaseLike } from './decider';
import { decideCase } from './case';
import { fieldsOf, replaceField, type Facts } from './explore';
import { equalValues, isObject } from './replay';

export interface Trial {
  decision: string;
  rule?: number;
  before: string;
  after: string;
  limit: number;
  status: 'caught' | 'question' | 'unknown' | 'invalid';
  caughtBy?: string[];
  reason?: string;
  tried: number;
  errors: number;
  question?: {
    caseName: string;
    field: string;
    inputs: Facts;
    decision: string;
    result: string;
    original: unknown;
    alternative: unknown;
  };
}

const MAX_CHANGES = 32;
const MAX_INPUTS = 100;
interface Edit { cell: { text: string }; decision: string; rule?: number; after: string; limit: number }

/**
 * The ids of the decisions and BKMs that the named decisions or decision services use, through requirements,
 * calls and the decisions of a service. An element of an imported model is not in this model.
 */
export function usedBy(model: DmnModel, names: string[]): Set<string> {
  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const ids = new Set<string>();
  const visit = (id?: string) => {
    const e = id === undefined ? undefined : byId.get(id);
    if (!e || ids.has(e.id)) return;
    ids.add(e.id);
    if (e.kind === 'decision') {
      e.informationRequirements.forEach((r) => visit(r.requiredDecision));
      e.knowledgeRequirements.forEach((r) => visit(r.requiredKnowledge));
    } else if (e.kind === 'bkm') e.knowledgeRequirements.forEach((r) => visit(r.requiredKnowledge));
    else if (e.kind === 'decisionService') [...e.outputDecisions, ...e.encapsulatedDecisions, ...e.inputDecisions].forEach(visit);
  };
  for (const e of model.drgElements) if ((e.kind === 'decision' || e.kind === 'decisionService') && names.includes(e.name)) visit(e.id);
  return ids;
}

/** Only touch an operator of a parsed comparison. A comment or a quoted string can look like a limit. */
function edits(model: DmnModel, scope?: Set<string>) {
  const engine = createEngine(model);
  const changes: Edit[] = [];
  let decision = '';
  function inspect(cell: { text: string }, rule?: number, unary = false) {
    const { text } = cell;
    const tree = feelTree(engine, text, unary ? 'unaryTests' : 'expression').node;
    function visit(value: unknown) {
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (!isObject(value)) return;
      const node = value as unknown as FeelNode;
      if ((node.type === 'binary' || node.type === 'unaryCmp') && ['<', '<=', '>', '>='].includes(node.op)) {
        const right = node.type === 'binary' ? node.right : node.expr;
        const left = node.type === 'binary' ? node.left : undefined;
        const number = (v?: FeelNode) => v?.type === 'num' || v?.type === 'neg' && v.expr.type === 'num';
        const constant = number(right) ? right : number(left) ? left : undefined;
        const start = left?.end ?? node.start;
        if (constant && text.slice(start, right.start).trim() === node.op) {
          const limit = Number(text.slice(constant.start, constant.end).replace(/\s+/g, ''));
          if (Number.isFinite(limit)) {
            const offset = text.indexOf(node.op, start);
            const opposite = node.op.length === 2 ? node.op[0] : node.op + '=';
            changes.push({ decision, rule, cell, after: text.slice(0, offset) + opposite + text.slice(offset + node.op.length), limit });
          }
        }
      }
      // A range such as (1..20]: change the end at a number from included to excluded, or back. A boundary between
      // two rules is often a shared range end, and a test that does not sit on it misses the change.
      if (node.type === 'range') {
        const number = (v: FeelNode) => v.type === 'num' || v.type === 'neg' && v.expr.type === 'num';
        const at = (v: FeelNode) => Number(text.slice(v.start, v.end).replace(/\s+/g, ''));
        const open = text[node.start], close = text[node.end - 1];
        if (number(node.low) && '[(]'.includes(open) && Number.isFinite(at(node.low))) {
          const flipped = node.lowInclusive ? '(' : '[';
          changes.push({ decision, rule, cell, after: text.slice(0, node.start) + flipped + text.slice(node.start + 1), limit: at(node.low) });
        }
        if (number(node.high) && '])['.includes(close) && Number.isFinite(at(node.high))) {
          const flipped = node.highInclusive ? ')' : ']';
          changes.push({ decision, rule, cell, after: text.slice(0, node.end - 1) + flipped + text.slice(node.end), limit: at(node.high) });
        }
      }
      for (const child of Object.values(value)) visit(child);
    }
    visit(tree);
  }
  function visit(x?: Expression) {
    if (!x) return;
    if (x.kind === 'literal') inspect(x);
    else if (x.kind === 'decisionTable') {
      x.inputs.forEach((i) => visit(i.expression));
      x.rules.forEach((r, i) => {
        r.inputEntries.forEach((cell) => inspect(cell, i + 1, true));
        r.outputEntries.forEach((cell) => inspect(cell, i + 1));
      });
    } else if (x.kind === 'function') visit(x.body);
    else if (x.kind === 'context') x.entries.forEach((e) => visit(e.expression));
    else if (x.kind === 'invocation') { visit(x.callee); x.bindings.forEach((b) => visit(b.expression)); }
    else if (x.kind === 'list') x.items.forEach(visit);
    else if (x.kind === 'relation') x.rows.forEach((r) => r.cells.forEach(visit));
    else boxedParts(x).forEach(({ part }) => visit(part.expression));
  }
  for (const e of model.drgElements) {
    if (scope && !scope.has(e.id)) continue;
    decision = e.name;
    if (e.kind === 'decision') visit(e.expression);
    if (e.kind === 'bkm') visit(e.encapsulatedLogic);
  }
  return changes;
}

function ask(trial: Trial, original: Decider, alternative: Decider, cases: TestCaseLike[], now: string) {
  // Prefer a short question. Try the cases with the fewest input fields first.
  const examples = cases.map((c) => ({ c, fields: fieldsOf(c.inputs) })).sort((a, b) => a.fields.length - b.fields.length);
  for (const { c, fields } of examples) for (const field of fields) {
    if (typeof field.value !== 'number' || field.value === trial.limit) continue;
    const inputs = replaceField(c.inputs, field.path, trial.limit);
    for (const { name, results } of original.decisions) {
      if (trial.tried >= MAX_INPUTS) return;
      trial.tried++;
      const run = (model: Decider) => decideCase(model, name, inputs, { now, explain: 'none' });
      const a = run(original), b = run(alternative);
      if (a.status !== 'decided' || b.status !== 'decided') { trial.errors++; continue; }
      const result = results.find((r) => !equalValues(a.result?.[r.name], b.result?.[r.name]))?.name;
      if (!result) continue;
      trial.status = 'question';
      trial.question = { caseName: c.name, field: field.name, inputs, decision: name, result,
        original: a.result?.[result], alternative: b.result?.[result] };
      return;
    }
  }
}

/**
 * `scope`: the names of the selected decisions or decision services. Then only the logic that they use changes, so
 * that a change that the selection can never show does not count as unknown.
 */
export function challenge(source: DecisionModelSource, cases: TestCaseLike[], now: string, scope?: string[]) {
  const made = createDecider(source);
  if (!made.decider) throw new Error(made.problems.join(' '));
  const baseline = made.decider.check(cases, now);
  if (baseline.failed || !baseline.passed) throw new Error('Run the tests and fix any failures first. At least one case needs an expected value.');
  const copy = createDecider(source).decider!.model;
  const changes = edits(copy, scope?.length ? usedBy(copy, scope) : undefined);
  const trials: Trial[] = [];
  for (const change of changes.slice(0, MAX_CHANGES)) {
    const { decision, rule, cell, after, limit } = change;
    const before = cell.text;
    const trial: Trial = { decision, rule, before, after, limit, status: 'unknown', tried: 0, errors: 0 };
    trials.push(trial);
    try {
      cell.text = after;
      const other = createDecider({ ...source, dmnXml: serializeDmn(copy) });
      if (!other.decider) { trial.status = 'invalid'; trial.reason = other.problems.join(' '); continue; }
      const outcome = other.decider.check(cases, now);
      if (outcome.failed) {
        trial.status = 'caught';
        trial.caughtBy = outcome.cases.filter((c) => !c.pass && !c.skipped).map((c) => c.name);
      } else ask(trial, made.decider, other.decider, cases, now);
    } catch (e) {
      trial.status = 'invalid';
      trial.reason = (e as Error).message;
    } finally { cell.text = before; }
  }
  const questions = trials.filter((t) => t.status === 'question').length;
  return { now, passed: baseline.passed, skipped: baseline.skipped ?? 0, trials, questions, omitted: changes.length - trials.length };
}
