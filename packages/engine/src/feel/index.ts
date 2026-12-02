/**
 * FEEL entry points: compile (with a cache), evaluate, and check.
 */
import type { Issue } from '../model';
import type { EvaluateOptions, FeelResult } from '../api';
import { FeelSyntaxError, NameIndex, Node, Parser, buildNameIndex } from './parser';
import { Runtime, Scope, Warning, evaluate, evaluateTests } from './interp';
import { BUILTIN_NAMES } from './builtins';
import { findUnknownNames } from './names';
import { FeelValue, fromJson, isContext, toJson } from './values';

export type FeelMode = 'expression' | 'unaryTests';

export interface Compiled {
  mode: FeelMode;
  source: string;
  node?: Node;
  error?: Issue;
}

/** A set of known names, with an id so that parse results can be cached for each set. */
export class NameSet {
  private static ids = new Map<string, number>();
  readonly names: string[];
  readonly id: number;
  private built?: NameIndex;
  /** The names with spaces as an index for the parser. Built once. */
  get index(): NameIndex {
    return (this.built ??= buildNameIndex(this.names));
  }
  constructor(names: Iterable<string>) {
    const set = new Set<string>(BUILTIN_NAMES);
    for (const n of names) {
      const t = n.trim().replace(/\s+/g, ' ');
      if (t) set.add(t);
    }
    this.names = [...set].sort();
    const key = this.names.join('\u0001');
    let id = NameSet.ids.get(key);
    if (id === undefined) {
      if (NameSet.ids.size > 200) NameSet.ids.clear();
      id = nextNameSetId++;
      NameSet.ids.set(key, id);
    }
    this.id = id;
  }
}
let nextNameSetId = 1;

const cache = new Map<string, Compiled>();

/** Parses FEEL text. Never throws: a syntax error is returned in `error`. */
export function compile(source: string, mode: FeelMode, names: NameSet): Compiled {
  const key = `${names.id}\u0001${mode}\u0001${source}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: Compiled = { mode, source };
  try {
    const p = new Parser(source, { index: names.index });
    out.node = mode === 'expression' ? p.parseExpression() : p.parseUnaryTests();
  } catch (e) {
    if (e instanceof RangeError) {
      // The JavaScript stack is full. This must be an error for the user, never a crash.
      out.error = { severity: 'error', code: 'FEEL_SYNTAX', message: 'The expression is nested too deeply.', span: { start: 0, end: source.length }, source };
    } else if (!(e instanceof FeelSyntaxError)) throw e;
    else
      out.error = {
        severity: 'error',
        code: 'FEEL_SYNTAX',
        message: e.message.endsWith('.') ? e.message : e.message + '.',
        span: { start: e.start, end: e.end },
        source,
      };
  }
  if (cache.size > 20000) cache.clear();
  cache.set(key, out);
  return out;
}

const ERROR_CODES = new Set([
  'FEEL_SYNTAX',
  'UNKNOWN_NAME',
  'NOT_A_FUNCTION',
  'UNKNOWN_TYPE',
  'UNSUPPORTED',
  'BAD_EXPRESSION',
  'CYCLE',
  'BROKEN_LINK',
  'IMPORT_MISSING',
  'IMPORT_NAMESPACE_MISMATCH',
  'IMPORT_ELEMENT_MISSING',
  'NO_LOGIC',
  'RECURSION',
  'TOO_DEEP',
  'HIT_POLICY_UNIQUE',
  'HIT_POLICY_ANY',
  'HIT_POLICY_PRIORITY',
  'HIT_POLICY_COLLECT',
]);

export function warningToIssue(w: Warning & { source?: string }, extra: Partial<Issue> = {}): Issue {
  return {
    severity: ERROR_CODES.has(w.code) ? 'error' : 'warning',
    code: w.code,
    message: w.message,
    ...(w.span ? { span: { start: w.span.start, end: w.span.end } } : {}),
    ...(w.source !== undefined ? { source: w.source } : {}),
    ...extra,
  };
}

/** Adds all context keys inside a value to the set (they can be used as names with spaces). */
export function collectNames(v: FeelValue, into: Set<string>, depth = 0) {
  if (depth > 6 || v === null) return;
  if (Array.isArray(v)) {
    for (const item of v.slice(0, 20)) collectNames(item, into, depth + 1);
  } else if (isContext(v)) {
    for (const k of Object.keys(v)) {
      into.add(k);
      collectNames(v[k], into, depth + 1);
    }
  }
}

function prepare(context: Record<string, unknown> | undefined, extraNames?: Iterable<string>) {
  const vars = fromJson(context ?? {}) as Record<string, FeelValue>;
  const set = new Set<string>(extraNames ?? []);
  collectNames(vars, set);
  return { vars, names: new NameSet(set) };
}

function runtime(options?: EvaluateOptions): Runtime {
  const now = options?.now;
  return new Runtime(now ? () => now : undefined);
}

/**
 * Runs an evaluation. If the JavaScript stack gets full (an expression that is nested or that
 * calls itself too deeply), the result is null with a clear problem, and never a crash.
 */
export function safely<T>(run: () => T, rt: Runtime): T | null {
  try {
    return run();
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return rt.warn('TOO_DEEP', 'The expression is nested too deeply, or a function calls itself too many times. The result is null.');
  }
}

/** Evaluates a FEEL expression. `context` gives the variables. */
export function evaluateFeel(text: string, context?: Record<string, unknown>, options?: EvaluateOptions): FeelResult {
  const { vars, names } = prepare(context);
  const c = compile(text, 'expression', names);
  if (!c.node) return { value: null, json: null, issues: [c.error!] };
  const rt = runtime(options);
  const value = safely(() => evaluate(c.node!, new Scope(vars), rt), rt);
  return { value, json: toJson(value), issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}

/** Evaluates unary tests (the text of a decision table input cell) against an input value. */
export function evaluateUnaryTests(
  text: string,
  input: unknown,
  context?: Record<string, unknown>,
  options?: EvaluateOptions,
): { matches: boolean | null; issues: Issue[] } {
  const { vars, names } = prepare(context);
  const c = compile(text, 'unaryTests', names);
  if (!c.node) return { matches: null, issues: [c.error!] };
  const rt = runtime(options);
  const matches = safely(() => evaluateTests(c.node!, fromJson(input), new Scope(vars), rt), rt);
  return { matches, issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}

/**
 * Renames a name in FEEL text: only where the name means the thing from outside, not where the text
 * defines the same name itself (a context key, a loop variable, a function parameter) and not where
 * it is a field of another value (`Applicant.age`). Returns null when the text has a syntax error.
 */
export function renameInFeel(text: string, from: string, to: string, opts: { mode?: FeelMode; names?: string[] } = {}): string | null {
  const name = from.trim().replace(/\s+/g, ' ');
  if (!name || !text.trim()) return text;
  const c = compile(text, opts.mode ?? 'expression', new NameSet([...(opts.names ?? []), name]));
  if (!c.node) return null;
  const spans = findUnknownNames(c.node, (n) => n !== name, undefined, true)
    .map((u) => u.span)
    .sort((a, b) => b.start - a.start);
  let out = text;
  for (const s of spans) out = out.slice(0, s.start) + to + out.slice(s.end);
  return out;
}

/** Checks the syntax of FEEL text, for an editor. Returns an empty list when the text is fine. */
export function checkFeel(text: string, opts: { mode?: FeelMode; names?: string[] } = {}): Issue[] {
  const c = compile(text, opts.mode ?? 'expression', new NameSet(opts.names ?? []));
  return c.error ? [c.error] : [];
}
