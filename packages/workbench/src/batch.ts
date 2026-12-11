/**
 * Evaluates many rows of input values at once, for an assistant that checks a model against a data set.
 * It reads the open model (with its unsaved changes) and changes nothing: the saved test cases are not touched.
 */
import * as engine from './engine';
import type { DmnModel } from './engine';
import { feelValueOf, matchesExpected } from './tests-file';
import { missingInputWarnings } from './input-check';

/** The most rows in one call. A larger data set goes in several calls. */
export const BATCH_MAX_ROWS = 5000;
/** The most rows in one answer. The rest comes with `offset`. */
export const BATCH_MAX_PAGE = 500;
const DEFAULT_PAGE = 200;

export type RowOutcome = 'match' | 'mismatch' | 'no expectation' | 'error';
export interface BatchRow {
  id: string | number;
  outcome: RowOutcome;
  /** For a mismatch: each decision that gave another value than expected. */
  mismatched?: { decision: string; expected: unknown; actual: unknown; note?: string }[];
  /** The values that the model gave: of the asked decisions, or of the decisions with an expectation, or of all. */
  actual?: Record<string, unknown>;
  problems?: string[];
  error?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function evaluateBatch(model: DmnModel, input: Record<string, unknown>) {
  const cases = input.cases;
  if (!Array.isArray(cases) || !cases.length) throw new Error('Give the rows in "cases": a list of { id, inputs, expect }.');
  if (cases.length > BATCH_MAX_ROWS) throw new Error(`"cases" has ${cases.length} rows. One call takes at most ${BATCH_MAX_ROWS}: send the rows in several calls.`);
  cases.forEach((c, i) => {
    if (!isRecord(c)) throw new Error(`Row ${i + 1} of "cases" is not an object with id, inputs and expect.`);
    if (typeof c.id !== 'string' && typeof c.id !== 'number') throw new Error(`Row ${i + 1} of "cases" has no "id". Give each row an id (a text or a number), so that the answer can name the row.`);
    if (!isRecord(c.inputs)) throw new Error(`Row ${i + 1} of "cases" (id ${JSON.stringify(c.id)}) has no "inputs" object.`);
    if (c.expect !== undefined && !isRecord(c.expect)) throw new Error(`"expect" of row ${i + 1} of "cases" (id ${JSON.stringify(c.id)}) must be an object: the expected value by decision name.`);
  });
  const include = input.include === undefined ? 'failures' : input.include;
  if (include !== 'failures' && include !== 'all') throw new Error('"include" must be "failures" (the rows that do not match, the default) or "all".');
  const whole = (v: unknown, name: string, min: number, max: number, fallback: number) => {
    if (v === undefined) return fallback;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Error(`"${name}" must be a whole number from ${min} to ${max}.`);
    return v;
  };
  const offset = whole(input.offset, 'offset', 0, Number.MAX_SAFE_INTEGER, 0);
  const limit = whole(input.limit, 'limit', 1, BATCH_MAX_PAGE, DEFAULT_PAGE);

  const runner = engine.createEngine(model);
  // the decisions to return: by the name that the model has for them
  let wanted: string[] | undefined;
  if (input.decisions !== undefined) {
    if (!Array.isArray(input.decisions) || input.decisions.some(d => typeof d !== 'string')) throw new Error('"decisions" must be a list of decision names.');
    // The engine knows the names: of the model, and of imported models ("rates.Base rate"). Ask it with no input values.
    const asked = input.decisions as string[];
    const probe = runner.evaluate({}, asked);
    const unknown = probe.issues.find(i => i.code === 'UNKNOWN_DECISION');
    if (unknown) {
      const all = Object.keys(runner.evaluate({}).values);
      throw new Error(`${unknown.message} The decisions are: ${all.join(', ')}.`);
    }
    const results = Object.values(probe.decisions);
    wanted = asked.map(ref => {
      const r = results.find(x => (x.qualifiedName ?? x.name) === ref) ?? results.find(x => x.name === ref || x.id === ref);
      return r ? r.qualifiedName ?? r.name : ref;
    });
    if (!wanted.length) wanted = undefined;
  }

  // The same inputs are evaluated one time. Each row still gets its own result.
  const seen = new Map<string, { values?: Record<string, unknown>; feel?: (name: string) => unknown; problems?: string[]; errors?: string[]; error?: string }>();
  const run = (inputs: Record<string, unknown>, targets: string[] | undefined) => {
    // The order of the keys stays in the key: FEEL can see it (get entries), so another order can be another result.
    const key = JSON.stringify([inputs, targets ?? null]);
    let r = seen.get(key);
    if (!r) {
      try {
        const evaluation = runner.evaluate(inputs, targets);
        // A name in "expect" that is not a decision is a mismatch of that row (see below), not an error of the evaluation.
        const issues = evaluation.issues.filter(i => i.code !== 'UNKNOWN_DECISION');
        const errors = issues.filter(i => i.severity === 'error').map(i => i.message);
        // An input with no value reads as null, and the engine says nothing. A row can then match for a wrong reason.
        const problems = [...issues.map(i => i.message), ...missingInputWarnings(runner as never, inputs, targets)];
        r = { values: evaluation.values, feel: (name: string) => feelValueOf(evaluation, name), problems: problems.length ? problems : undefined, errors: errors.length ? errors : undefined };
      } catch (e) {
        r = { error: String((e as Error).message ?? e) };
      }
      seen.set(key, r);
    }
    return r;
  };

  const counts = { match: 0, mismatch: 0, 'no expectation': 0, error: 0 } as Record<RowOutcome, number>;
  const rows: BatchRow[] = [];
  for (const c of cases as { id: string | number; inputs: Record<string, unknown>; expect?: Record<string, unknown> }[]) {
    const expect = c.expect ?? {};
    const expected = Object.keys(expect);
    // evaluate what is needed: the asked decisions and the decisions with an expectation, or all
    const targets = wanted ? [...new Set([...wanted, ...expected])] : expected.length ? expected : undefined;
    const r = run(c.inputs, targets);
    if (r.error || !r.values) {
      counts.error++;
      rows.push({ id: c.id, outcome: 'error', error: r.error });
      continue;
    }
    const values = r.values;
    const mismatched = expected.filter(name => !(name in values) || !matchesExpected(expect[name], values[name], r.feel?.(name)))
      .map(name => ({ decision: name, expected: expect[name], actual: name in values ? values[name] : undefined, ...(name in values ? {} : { note: 'The model has no decision with this name.' }) }));
    // The engine reports a wrong input value or a decision that cannot be evaluated as a problem with the severity
    // "error". Such a row is an error, whatever was expected: an expected null must not make it a match.
    const outcome: RowOutcome = r.errors ? 'error' : !expected.length ? 'no expectation' : mismatched.length ? 'mismatch' : 'match';
    counts[outcome]++;
    const shown = wanted ?? (expected.length ? expected : Object.keys(values));
    const actual: Record<string, unknown> = {};
    for (const name of shown) if (name in values) actual[name] = values[name] ?? null;
    rows.push({ id: c.id, outcome, ...(r.errors ? { error: r.errors[0] } : {}), ...(mismatched.length ? { mismatched } : {}), actual, ...(r.problems ? { problems: r.problems } : {}) });
  }

  const listed = include === 'all' ? rows : rows.filter(r => r.outcome === 'mismatch' || r.outcome === 'error');
  const page = listed.slice(offset, offset + limit);
  const more = listed.length - (offset + page.length);
  return {
    evaluated: rows.length,
    differentInputs: new Set((cases as { inputs: unknown }[]).map(c => JSON.stringify(c.inputs))).size,
    withExpectation: (cases as { expect?: Record<string, unknown> }[]).filter(c => c.expect && Object.keys(c.expect).length).length,
    matches: counts.match,
    mismatches: counts.mismatch,
    errors: counts.error,
    // A row with a problem can match for a wrong reason: an input value in a wrong form reads as "no value".
    rowsWithWarnings: rows.filter(r => r.problems?.length).length,
    ...(include !== 'all' && rows.some(r => r.problems?.length && r.outcome !== 'mismatch' && r.outcome !== 'error') ? { warning: 'Some rows that match have a problem, for example an input value that the model does not use. They are not in "rows". Call again with "include": "all" and read "problems" of each row.' } : {}),
    noExpectation: counts['no expectation'],
    include,
    rowsListed: listed.length,
    offset,
    rows: page,
    ...(more > 0 ? { moreRows: more, note: `${more} more ${more === 1 ? 'row is' : 'rows are'} not in this answer. Call again with the same cases and "offset": ${offset + page.length}.` } : {}),
    howToExplain: 'For the rules behind one row, call evaluate_case with the inputs of that row.',
  };
}
