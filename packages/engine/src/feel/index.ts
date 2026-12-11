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
  return new Runtime(now ? () => now : undefined, now ? options?.nowOffset : undefined);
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
  const { vars, names } = prepare(context, options?.names);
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
  const { vars, names } = prepare(context, options?.names);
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

/**
 * What `renameFieldInFeel` must know about the types of a model. `T` is what the caller uses for a type.
 */
export interface FieldTypes<T> {
  /** The type of a name from outside the text (an input, a decision, a parameter). */
  ofName(name: string): T | undefined;
  /** The type of a field of a type. */
  field(type: T, name: string): T | undefined;
  /** True when the type has a field with this name, also a field with a simple type. Without it, only fields with a type are seen. */
  has?(type: T, name: string): boolean;
  /** True when the name is a name from outside the text, of any type. A field with the same name inside a filter is then not sure. */
  isName?(name: string): boolean;
  /** The type of the result of a call of this name (a business knowledge model). */
  resultOf?(name: string): T | undefined;
  /** True for the type that has the field with the new name. */
  isOwner(type: T): boolean;
}

/**
 * Renames a field of a type in FEEL text: `Applicant.age`, `Applicants[age > 18]`, `for a in Applicants return a.age`.
 * Only a use that has the type of the field's owner is changed. `unsure` counts the uses of the name as a field
 * where the type of the value is not known, so they stay as they are. `type` is the type of the whole text.
 * Returns null when the text has a syntax error.
 */
export function renameFieldInFeel<T>(
  text: string,
  from: string,
  to: string,
  types: FieldTypes<T>,
  opts: {
    mode?: FeelMode; names?: string[]; input?: T;
    /** The text is the test of a boxed filter: a name can be a field of an item of this type. */
    item?: { type: T | undefined };
    /** With `item`: the names that are given inside the test, around this text (an entry of a boxed context, a parameter). They hide a field of the item. */
    inside?: Map<string, T | undefined>;
  } = {},
): { text: string; unsure: number; type?: T } | null {
  if (!text.trim()) return { text, unsure: 0 };
  const c = compile(text, opts.mode ?? 'expression', new NameSet([...(opts.names ?? []), from]));
  if (!c.node) return null;
  type Frame = { locals: Map<string, T | undefined> } | { item: T | undefined };
  const spans: { start: number; end: number }[] = [];
  let unsure = 0;
  const hit = (start: number, end: number) => spans.push({ start, end });

  /** Where the name of a path starts: after the value, the dot, and the spaces and comments between them. */
  const memberStart = (from: number): number => {
    let p = from;
    const skip = (brackets: boolean) => {
      for (;;) {
        if (/\s/.test(text[p] ?? '')) p++;
        else if (text.startsWith('/*', p)) { const end = text.indexOf('*/', p + 2); p = end < 0 ? text.length : end + 2; }
        else if (text.startsWith('//', p)) { const end = text.indexOf('\n', p); p = end < 0 ? text.length : end + 1; }
        else if (brackets && text[p] === ')') p++;
        else return;
      }
    };
    skip(true);
    if (text[p] === '.') p++;
    skip(false);
    return p;
  };

  const nameType = (node: Node & { type: 'name' }, frames: Frame[]): T | undefined => {
    if (node.name === '?') return opts.input;
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ('locals' in f) {
        if (f.locals.has(node.name)) return f.locals.get(node.name);
        continue;
      }
      // `item` is the whole item, unless the items have a field with that name
      if (node.name === 'item' && !(f.item !== undefined && types.has?.(f.item, 'item'))) return f.item;
      if (f.item === undefined) {
        // a filter on a value of a type that is not known: the name can be a field of its items
        if (node.name === from && types.ofName(from) === undefined) { unsure++; return undefined; }
        continue;
      }
      if (node.name === from && types.isOwner(f.item)) {
        // `list[age]` with a number `age` from outside is the item at that place, not a filter on the field
        const outside = types.isName?.(from) || frames.slice(0, i).some((o) => 'locals' in o && o.locals.has(from));
        if (outside) unsure++;
        else hit(node.start, node.end);
        return types.field(f.item, from);
      }
      // the new name is in use here for something from outside: after the rename it would mean the field
      if (node.name === to && types.isOwner(f.item)) unsure++;
      // a field of the items hides the same name further out, also when the field has a simple type
      const t = types.field(f.item, node.name);
      if (t !== undefined || types.has?.(f.item, node.name)) return t;
    }
    return types.ofName(node.name);
  };

  const walk = (node: Node, frames: Frame[]): T | undefined => {
    switch (node.type) {
      case 'name':
        return nameType(node, frames);
      case 'path': {
        const base = walk(node.expr, frames);
        if (base === undefined) { if (node.name === from) unsure++; return undefined; }
        if (node.name === from && types.isOwner(base)) {
          hit(memberStart(node.expr.end), node.end);
        }
        return types.field(base, node.name);
      }
      case 'filter': {
        const base = walk(node.expr, frames);
        walk(node.filter, [...frames, { item: base }]);
        return base;
      }
      case 'context': {
        const locals = new Map<string, T | undefined>();
        const inner = [...frames, { locals }];
        for (const e of node.entries) locals.set(e.key, walk(e.value, inner));
        return undefined;
      }
      case 'for':
      case 'quantified': {
        const locals = new Map<string, T | undefined>();
        const inner = [...frames, { locals }];
        if (node.type === 'for') locals.set('partial', undefined);
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          locals.set(it.name, it.to ? undefined : t);
        }
        const body = walk(node.body, inner);
        return node.type === 'for' ? body : undefined;
      }
      case 'function': {
        const locals = new Map<string, T | undefined>();
        for (const p of node.params) locals.set(p.name, undefined);
        walk(node.body, [...frames, { locals }]);
        return undefined;
      }
      case 'call': {
        node.args.forEach((a) => walk(a, frames));
        const fn = node.fn;
        if (fn.type === 'name') {
          const local = frames.some((f) => 'locals' in f && f.locals.has(fn.name));
          return local ? undefined : types.resultOf?.(fn.name);
        }
        walk(fn, frames);
        return undefined;
      }
      case 'list': {
        // a list of values of one type has that type; a mixed list has no type that is sure
        const all = node.items.map((a) => walk(a, frames));
        return all.every((t) => t === all[0]) ? all[0] : undefined;
      }
      case 'if': {
        walk(node.cond, frames);
        const a = walk(node.then, frames);
        const b = walk(node.else, frames);
        // the two branches can give values of different types: only the same type is sure
        return a === b ? a : undefined;
      }
      case 'range':
        walk(node.low, frames);
        walk(node.high, frames);
        return undefined;
      case 'unaryCmp':
      case 'neg':
      case 'instanceOf':
        walk(node.expr, frames);
        return undefined;
      case 'binary':
        walk(node.left, frames);
        walk(node.right, frames);
        return undefined;
      case 'between':
        walk(node.expr, frames);
        walk(node.low, frames);
        walk(node.high, frames);
        return undefined;
      case 'in':
        walk(node.expr, frames);
        node.tests.forEach((a) => walk(a, frames));
        return undefined;
      case 'unaryTests':
        node.tests.forEach((a) => walk(a, frames));
        return undefined;
      default:
        return undefined;
    }
  };

  const type = walk(c.node, opts.item ? [{ item: opts.item.type }, ...(opts.inside?.size ? [{ locals: opts.inside }] : [])] : []);
  let out = text;
  for (const s of spans.sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + to + out.slice(s.end);
  return { text: out, unsure, type };
}

/** Checks the syntax of FEEL text, for an editor. Returns an empty list when the text is fine. */
export function checkFeel(text: string, opts: { mode?: FeelMode; names?: string[] } = {}): Issue[] {
  const c = compile(text, opts.mode ?? 'expression', new NameSet(opts.names ?? []));
  return c.error ? [c.error] : [];
}

const BUILTIN_SET = new Set(BUILTIN_NAMES);

/**
 * The names in FEEL text that are not known: a name that is not in `names` and not a built-in function, and a
 * field `a.b` of a known name `a` when `members(a)` gives a list without `b`. `fields`: more names that are only
 * fields of values (`credit score`), so that a name with spaces is read as one name. The text is read, not run,
 * so a name is found also in a branch that a run skips. The test of a filter (`list[...]`) is not read: the fields
 * of the items are names there. A syntax error gives its one issue.
 */
export function unknownNamesInFeel(
  text: string,
  opts: { names: Iterable<string>; fields?: Iterable<string>; members?: (base: string) => Iterable<string> | undefined; mode?: FeelMode },
): Issue[] {
  const known = new Set(opts.names);
  const c = compile(text, opts.mode ?? 'expression', new NameSet([...new Set([...known, ...(opts.fields ?? [])])]));
  if (!c.node) return [c.error!];
  const member = opts.members
    ? (base: string, name: string) => {
        const list = opts.members!(base);
        return list === undefined || new Set(list).has(name);
      }
    : undefined;
  return findUnknownNames(c.node, (n) => known.has(n) || BUILTIN_SET.has(n), member).map((u) => {
    const dot = u.name.indexOf('.');
    const field = dot > 0 && member && known.has(u.name.slice(0, dot));
    return {
      severity: 'error',
      code: field ? 'UNKNOWN_FIELD' : 'UNKNOWN_NAME',
      message: field ? `There is no field "${u.name.slice(dot + 1)}" in "${u.name.slice(0, dot)}".` : `The name "${u.name}" is not known here.`,
      span: u.span,
      source: text,
    } satisfies Issue;
  });
}
