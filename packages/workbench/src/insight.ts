/**
 * What the engine can tell about a model beyond the test results: the gap and overlap check of a
 * table, the calls of a BKM in one evaluation, a trial call of a BKM, and the values of the
 * entries of a boxed context. No UI, no state.
 */
import * as engine from './engine';
import type { DecisionTable, DmnModel, EvaluationResult, InvocationTrace, Issue, TableAnalysis } from './engine';
import { exprOf, findNode, inputsOf, linksOf } from './model-ops';
import { importsVersion } from './imports/registry';

// ------------------------------------------------------------------ gaps and overlaps

let checks = new WeakMap<DmnModel, Map<string, TableAnalysis>>();
/** A table can use names of imported models: when those models are loaded again, the checks are made again. */
let checksVersion = importsVersion();

/** The gap and overlap check of the table of a decision or BKM. The result is kept as long as the model object lives. */
export function tableCheck(model: DmnModel, elementId: string): TableAnalysis {
  if (checksVersion !== importsVersion()) { checksVersion = importsVersion(); checks = new WeakMap(); }
  let byId = checks.get(model);
  if (!byId) checks.set(model, (byId = new Map()));
  let result = byId.get(elementId);
  if (!result) byId.set(elementId, (result = engine.analyzeTable(model, elementId)));
  return result;
}

/** "No gaps or overlaps", "No gaps. Overlaps are allowed", "No gaps that matter", "2 gaps, 1 overlap" or "Cannot be checked". */
export function checkLabel(a: TableAnalysis): string {
  // rules that match together where the hit policy allows it: clean, but not "no overlaps"
  // no rule matches somewhere, but the table gives an empty list (or 0) there: a remark, not a gap
  if (a.status === 'complete' && a.emptyResults?.length) return a.allowedOverlaps || a.note ? 'No gaps that matter. Overlaps are allowed' : 'No gaps that matter';
  if (a.status === 'complete') return a.allowedOverlaps || a.note ? 'No gaps. Overlaps are allowed' : 'No gaps or overlaps';
  if (a.status === 'unknown') return 'Cannot be checked';
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [a.gaps.length ? count(a.gaps.length, 'gap') : '', a.overlaps.length ? count(a.overlaps.length, 'overlap') : ''].filter(Boolean).join(', ') || a.summary;
}

/**
 * The input cells of a new rule that covers a gap, one text for each input column.
 * The engine gives them with the gap (`cells`), so the rule covers the whole gap and not only one value.
 */
export function gapCells(t: DecisionTable, gap: TableAnalysis['gaps'][number]): string[] {
  return t.inputs.map((_, c) => gap.cells?.[c] ?? '-');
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

/**
 * Call a BKM with arguments typed as FEEL text. Each argument is evaluated on its own, then the
 * engine calls the function directly (`invoke`).
 */
export function tryCall(model: DmnModel, bkmId: string, args: string[]): { ok: boolean; value: unknown; issues: Issue[] } {
  const bkm = findNode(model, bkmId);
  if (!bkm || bkm.kind !== 'bkm') return { ok: false, value: null, issues: [{ severity: 'error', code: 'TRY', message: 'This function does not exist any more.' }] };
  const params = bkm.encapsulatedLogic?.parameters ?? [];
  try {
    const issues: Issue[] = [];
    const values = args.map((text, i) => {
      if (text.trim() === '') return null;
      const r = engine.evaluateFeel(text);
      for (const issue of r.issues) issues.push({ ...issue, message: `${params[i]?.name ?? `Argument ${i + 1}`}: ${issue.message}` });
      return r.value;
    });
    if (issues.some(i => i.severity === 'error')) return { ok: false, value: null, issues };
    const runner = engine.createEngine(model);
    if (typeof runner.invoke !== 'function') return { ok: false, value: null, issues: [{ severity: 'error', code: 'TRY', message: 'This engine cannot call a function on its own.' }] };
    const result = runner.invoke(bkmId, values);
    issues.push(...result.issues);
    return { ok: !issues.some(i => i.severity === 'error'), value: result.value ?? null, issues };
  } catch (e) {
    return { ok: false, value: null, issues: [{ severity: 'error', code: 'TRY', message: String((e as Error).message ?? e) }] };
  }
}

// ------------------------------------------------------------------ values of context entries

/**
 * The value of each entry of the boxed context of a decision, by entry name, from an evaluation.
 * The engine gives them with the result of the decision (`entries`). `null` when the decision is
 * not a context or did not run.
 */
export function entryValues(evaluation: EvaluationResult | null | undefined, decisionId: string): Record<string, unknown> | null {
  const entries = evaluation?.decisions[decisionId]?.entries;
  if (!entries?.length) return null;
  const out: Record<string, unknown> = {};
  for (const e of entries) if (e.name) out[e.name] = e.json;
  return Object.keys(out).length ? out : null;
}
