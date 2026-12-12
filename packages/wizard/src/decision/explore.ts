/** Change one fact at a time. Paths use the names in the case and list positions start at 1. */
import { decideCase } from './case';
import type { Decider, DecisionOutcome } from './decider';
import { equalValues, isObject } from './replay';

export type Facts = Record<string, unknown>;
export type Path = (string | number)[];
export interface Field { name: string; path: Path; value: unknown }

export function fieldName(path: Path) {
  return path.map((key, i) => typeof key === 'number' ? `[${key + 1}]` : (i ? '.' : '') + key).join('');
}

/** Use the actual keys. A path from a command line can never add a key to another object. */
export function fieldsOf(facts: Facts): Field[] {
  const fields: Field[] = [];
  function visit(value: unknown, path: Path) {
    if (path.length > 32) return;
    if (path.length) fields.push({ name: fieldName(path), path, value });
    if (Array.isArray(value)) value.forEach((v, i) => visit(v, [...path, i]));
    else if (isObject(value)) for (const [k, v] of Object.entries(value)) visit(v, [...path, k]);
  }
  visit(facts, []);
  return fields;
}

export function fieldOf(facts: Facts, name: string): Field {
  const found = fieldsOf(facts).filter((f) => f.name === name);
  if (!found.length) throw new Error(`The case has no field "${name}".`);
  if (found.length > 1) throw new Error(`Two fields have the path "${name}". Select a different field.`);
  return found[0];
}

export function replaceField(facts: Facts, path: Path, value: unknown): Facts {
  function replace(current: unknown, at: number): unknown {
    if (at === path.length) return value;
    const key = path[at];
    if (Array.isArray(current) && typeof key === 'number' && Object.hasOwn(current, key)) {
      const copy = current.slice();
      copy[key] = replace(current[key], at + 1);
      return copy;
    }
    if (isObject(current) && typeof key === 'string' && Object.hasOwn(current, key)) {
      return { ...current, [key]: replace(current[key], at + 1) };
    }
    throw new Error(`Check the path "${fieldName(path)}".`);
  }
  if (!path.length) throw new Error('Select one field.');
  return replace(facts, 0) as Facts;
}

/** The first different value. In a test only fields in the expectation are checked. */
export function firstChange(before: unknown, after: unknown, partial = false, path: Path = []): Field & { after: unknown } | undefined {
  if (before === after) return;
  if (Array.isArray(before) && Array.isArray(after) || isObject(before) && isObject(after)) {
    const keys = new Set([...Object.keys(before), ...(partial && !Array.isArray(before) ? [] : Object.keys(after))]);
    for (const k of keys) {
      const key = Array.isArray(before) ? Number(k) : k;
      const a = Object.hasOwn(before, k) ? (before as Facts)[k] : undefined;
      const b = Object.hasOwn(after, k) ? (after as Facts)[k] : undefined;
      const change = firstChange(a, b, partial, [...path, key]);
      if (change) return change;
    }
    return;
  }
  return { name: fieldName(path), path, value: before, after };
}

export function canSplit(field: Field) {
  return typeof field.value === 'number' && Number.isSafeInteger(field.value) && field.value >= 2
    && (typeof field.path.at(-1) === 'number' || typeof field.path.at(-2) === 'number');
}

export function splitLine(facts: Facts, field: Field, a: number, b: number): Facts {
  if (!canSplit(field) || !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < 1 || a + b !== field.value) {
    throw new Error(`Give two positive whole numbers that add up to ${field.value} for "${field.name}".`);
  }
  const pos = typeof field.path.at(-1) === 'number' ? field.path.length - 1 : field.path.length - 2;
  const path = field.path.slice(0, pos), index = field.path[pos] as number;
  const rows = fieldOf(facts, fieldName(path)).value as unknown[];
  const row = rows[index], column = field.path[pos + 1];
  const item = (n: number) => typeof column === 'string' ? { ...(row as Facts), [column]: n } : n;
  return replaceField(facts, path, [...rows.slice(0, index), item(a), item(b), ...rows.slice(index + 1)]);
}

export interface Range { from: number; to: number; step: number }
export interface Search extends Range {
  name: string;
  split?: boolean;
  want?: Facts;
}
export interface Pair {
  from: Facts;
  to: Facts;
  before: DecisionOutcome;
  after: DecisionOutcome;
  value: number;
  parts?: [number, number];
}
export interface SearchReport extends Search {
  tried: number;
  changed: number;
  matches: number;
  errors: number;
  skipped: number;
  first?: Pair;
  exampleProblem?: string;
}

export const MAX_TRIALS = 5000;

/** Stay on a decimal grid, including at a boundary such as 0.3. */
function grid(range: Range) {
  const { from, to, step } = range;
  if (![from, to, step].every(Number.isFinite) || step <= 0 || from > to) throw new Error('Give a start, an end at least as large and a positive step.');
  const places = (value: number) => {
    const [digits, exponent = '0'] = String(value).split('e');
    return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent));
  };
  const scale = 10 ** Math.max(places(from), places(to), places(step));
  const [a, b, delta] = [from, to, step].map((n) => Math.round(n * scale));
  if (![a, b, delta, b - a].every(Number.isSafeInteger) || !delta) throw new Error('Use smaller numbers or fewer decimal places.');
  const count = Math.floor((b - a) / delta) + 1;
  if (count > MAX_TRIALS) throw new Error(`Use at most ${MAX_TRIALS} trials. Increase the step or reduce the range.`);
  return Array.from({ length: count }, (_, i) => (a + i * delta) / scale);
}

/** Vary one number with everything else fixed. A split compares a line with two parts of the same total. */
export function search(decider: Decider, decision: string, facts: Facts, now: string, options: Search): SearchReport {
  const { name, split, want } = options;
  const field = fieldOf(facts, name);
  if (typeof field.value !== 'number') throw new Error(`"${name}" must be a number in this case.`);
  const values = grid(options);
  if (split) {
    if (!values.every((n) => canSplit({ ...field, value: n }))) throw new Error('Select a whole number in a list. Start at 2 or more.');
    if (values.reduce((sum, n) => sum + n - 1, 0) > MAX_TRIALS) throw new Error(`Use a smaller range. The limit is ${MAX_TRIALS} splits.`);
  }
  const expected = Object.keys(want ?? {});
  const results = decider.info(decision)?.results ?? [];
  if (want && (!expected.length || expected.some((n) => !results.some((r) => r.name === n)))) throw new Error(`Give a wanted result for ${results.map((r) => r.name).join(', ')}.`);
  const report: SearchReport = { ...options, tried: 0, changed: 0, matches: 0, errors: 0, skipped: 0 };
  const run = (inputs: Facts, full = false) => decideCase(decider, decision, inputs, { now, explain: full ? 'full' : 'none' });
  const base = split ? undefined : run(facts);
  for (const value of values) {
    const varied = replaceField(facts, field.path, value);
    const from = split ? varied : facts, before = base ?? run(from);
    for (let a = 1; a < (split ? value : 2); a++) {
      const parts: [number, number] | undefined = split ? [a, value - a] : undefined;
      const to = parts ? splitLine(from, { ...field, value }, ...parts) : varied;
      const after = run(to);
      report.tried++;
      if (before.status !== 'decided' || after.status !== 'decided') {
        if (before.status === 'error' || after.status === 'error') report.errors++;
        else report.skipped++;
        const issue = before.status === 'decided' ? after : before;
        report.exampleProblem ??= issue.problems?.[0] ?? `Missing ${issue.needs?.map((n) => n.name).join(', ')}.`;
        continue;
      }
      const changed = !equalValues(before.result, after.result);
      if (changed) report.changed++;
      if (want ? expected.every((key) => equalValues(want[key], after.result?.[key])) : changed) {
        report.matches++;
        report.first ??= { from, to, value, parts, before: run(from, true), after: run(to, true) };
      }
    }
  }
  return report;
}
