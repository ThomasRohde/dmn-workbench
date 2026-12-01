/**
 * What the engine can tell about a model beyond the test results: the gap and overlap check of a
 * table, the calls of a BKM in one evaluation, a trial call of a BKM, and the values of the
 * entries of a boxed context. No UI, no state.
 */
import * as engine from './engine';
import type { DecisionTable, DmnModel, EvaluationResult, Expression, InvocationTrace, Issue, TableAnalysis } from './engine';
import { exprOf, findNode, inputsOf, linksOf } from './model-ops';
import { toFeel } from './describe';

// ------------------------------------------------------------------ gaps and overlaps

const checks = new WeakMap<DmnModel, Map<string, TableAnalysis>>();

/** The gap and overlap check of the table of a decision or BKM. The result is kept as long as the model object lives. */
export function tableCheck(model: DmnModel, elementId: string): TableAnalysis {
  let byId = checks.get(model);
  if (!byId) checks.set(model, (byId = new Map()));
  let result = byId.get(elementId);
  if (!result) byId.set(elementId, (result = engine.analyzeTable(model, elementId)));
  return result;
}

/** "No gaps or overlaps", "2 gaps, 1 overlap" or "Cannot be checked". */
export function checkLabel(a: TableAnalysis): string {
  if (a.status === 'complete') return 'No gaps or overlaps';
  if (a.status === 'unknown') return 'Cannot be checked';
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [a.gaps.length ? count(a.gaps.length, 'gap') : '', a.overlaps.length ? count(a.overlaps.length, 'overlap') : ''].filter(Boolean).join(', ') || a.summary;
}

const columnTitle = (t: DecisionTable, c: number) => t.inputs[c].expression.text.trim() || t.inputs[c].label || `Input ${c + 1}`;

/**
 * The input cells of a new rule that covers a gap, one text for each input column.
 * The engine says the gap in a sentence ("No rule matches when Applicant.age in [18..20) and ...").
 * The parts of that sentence are valid cell texts, so the rule covers the whole gap, not only one value.
 */
export function gapCells(t: DecisionTable, gap: TableAnalysis['gaps'][number]): string[] {
  const fromExample = (c: number) => { const v = gap.example[columnTitle(t, c)]; return v === undefined ? '-' : toFeel(v); };
  const m = /^No rule matches when (.*)\.$/s.exec(gap.description);
  if (!m) return t.inputs.map((_, c) => fromExample(c));
  const body = m[1];
  const starts: { c: number; at: number; len: number }[] = [];
  t.inputs.forEach((_, c) => {
    const title = columnTitle(t, c);
    for (let from = 0; ;) {
      const at = body.indexOf(title + ' ', from);
      if (at < 0) break;
      if (at === 0 || body.slice(at - 5, at) === ' and ') { starts.push({ c, at, len: title.length + 1 }); break; }
      from = at + 1;
    }
  });
  starts.sort((a, b) => a.at - b.at);
  const cells = t.inputs.map(() => '-');
  starts.forEach((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1].at - 5 : body.length;
    const part = body.slice(s.at + s.len, end).trim();
    const pieces = part.split(' or ').map(p => p.trim().replace(/^=\s*/, '').replace(/^in\s+/, ''));
    if (pieces.includes('any value')) return;
    if (pieces.includes('any other value')) {
      // every text that the column names already; the gap is all the rest
      const used = new Set<string>();
      for (const r of t.rules) for (const lit of r.inputEntries[s.c]?.text.match(/"(?:[^"\\]|\\.)*"/g) ?? []) used.add(lit);
      const rest = pieces.filter(p => p !== 'any other value');
      cells[s.c] = used.size && !rest.length ? `not(${[...used].join(', ')})` : rest.length ? rest.join(', ') : '-';
      return;
    }
    cells[s.c] = pieces.join(', ') || fromExample(s.c);
  });
  return cells;
}

/** Input data that no decision reads, and decisions and BKMs without logic. */
export function looseEnds(model: DmnModel): { unusedInputs: string[]; noLogic: string[] } {
  const links = linksOf(model);
  return {
    unusedInputs: inputsOf(model).filter(i => !links.some(l => l.source === i.id && l.kind === 'information')).map(i => i.name),
    noLogic: model.drgElements.filter(e => (e.kind === 'decision' || e.kind === 'bkm') && !exprOf(e)).map(e => e.name),
  };
}

// ------------------------------------------------------------------ BKM calls

export interface Calls { all: InvocationTrace[]; first?: InvocationTrace; count: number }

export function callsOf(evaluation: EvaluationResult | null | undefined, elementId: string): Calls {
  const all = (evaluation?.invocations ?? []).filter(i => i.elementId === elementId);
  return { all, first: all[0], count: all.length };
}

const TRY_ID = '__workbench_try__';

/**
 * Call a BKM with arguments typed as FEEL text. The engine has no function for this, so the call
 * runs on a copy of the model that has one more decision: "<BKM name>(<arguments>)".
 */
export function tryCall(model: DmnModel, bkmId: string, args: string[]): { ok: boolean; value: unknown; issues: Issue[] } {
  const bkm = findNode(model, bkmId);
  if (!bkm || bkm.kind !== 'bkm') return { ok: false, value: null, issues: [{ severity: 'error', code: 'TRY', message: 'This function does not exist any more.' }] };
  const copy = structuredClone(model);
  copy.diagrams = [];
  const text = `${bkm.name}(${args.map(a => (a.trim() === '' ? 'null' : a)).join(', ')})`;
  copy.drgElements.push({
    kind: 'decision', id: TRY_ID, name: TRY_ID, variable: { name: TRY_ID },
    informationRequirements: [], knowledgeRequirements: [{ id: TRY_ID + 'k', requiredKnowledge: bkmId }], authorityRequirements: [],
    expression: { kind: 'literal', text },
  });
  try {
    const result = engine.createEngine(copy).evaluate({}, TRY_ID);
    const d = result.decisions[TRY_ID];
    const issues = (d?.issues.length ? d.issues : result.issues).map(i => ({ ...i, message: i.message.split(TRY_ID).join('the trial call') }));
    return { ok: !!d && !issues.some(i => i.severity === 'error'), value: d?.value ?? null, issues };
  } catch (e) {
    return { ok: false, value: null, issues: [{ severity: 'error', code: 'TRY', message: String((e as Error).message ?? e) }] };
  }
}

// ------------------------------------------------------------------ values of context entries

/** Take the result entry out of every context, so that the value of the context is the set of its entries. */
function openContexts(e: Expression | undefined, depth = 0) {
  if (!e || depth > 12) return;
  if (e.kind === 'context') {
    e.entries = e.entries.filter(x => x.variable);
    for (const x of e.entries) openContexts(x.expression, depth + 1);
  }
}

const entryCache = new WeakMap<DmnModel, Map<string, Record<string, unknown> | null>>();

/**
 * The value of each entry of the boxed context of a decision, for one set of inputs, by entry name.
 * The engine gives only the final result of a context, so this evaluates a copy of the decision
 * whose contexts have no result entry. `null` when the decision is not a context or cannot run.
 */
export function entryValues(model: DmnModel, decisionId: string, inputs: Record<string, unknown>, cacheKey: string): Record<string, unknown> | null {
  let byKey = entryCache.get(model);
  if (!byKey) entryCache.set(model, (byKey = new Map()));
  const key = decisionId + '\u0001' + cacheKey;
  if (byKey.has(key)) return byKey.get(key)!;
  let out: Record<string, unknown> | null = null;
  const el = findNode(model, decisionId);
  if (el?.kind === 'decision' && el.expression?.kind === 'context' && el.expression.entries.some(e => e.variable)) {
    try {
      const copy = structuredClone(model);
      copy.diagrams = [];
      const twin = findNode(copy, decisionId);
      if (twin?.kind === 'decision') {
        openContexts(twin.expression);
        // the copy gives a context where the model gives the result, so the declared type no longer fits
        twin.variable.typeRef = undefined;
        const json = engine.createEngine(copy).evaluate(inputs ?? {}, decisionId).decisions[decisionId]?.json;
        if (json && typeof json === 'object' && !Array.isArray(json)) out = json as Record<string, unknown>;
      }
    } catch { out = null; }
  }
  byKey.set(key, out);
  return out;
}
