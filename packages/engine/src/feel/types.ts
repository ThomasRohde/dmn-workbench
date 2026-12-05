/**
 * Static types for FEEL: the type of an expression before any value is known.
 *
 * The rule of this file: say something only when it is sure. Where FEEL does not let us know the type,
 * the answer is "not known" (`any`), and nothing is reported. A report is a warning, never an error:
 * the expression still runs, and FEEL gives null where the types do not fit.
 */
import type { BinaryOp, Node, Span, TypeNode } from './parser';

export type SimpleTypeName = 'number' | 'string' | 'boolean' | 'date' | 'time' | 'date and time' | 'days and time duration' | 'years and months duration';

export type StaticType =
  /** Not known. */
  | { kind: 'any' }
  | { kind: 'null' }
  | { kind: SimpleTypeName; name?: string }
  | { kind: 'list'; of: StaticType; name?: string }
  /** A value with fields. All its fields are known: a field that is not here does not exist. */
  | { kind: 'context'; fields: Record<string, StaticType>; name?: string; /** More fields can be there: a field that is not here is not known. */ open?: boolean }
  | { kind: 'range'; of: StaticType }
  | { kind: 'function'; params?: { name: string; type: StaticType }[]; result: StaticType; name?: string };

export interface TypeWarning {
  message: string;
  span: Span;
}

export interface TypeScope {
  /** The type of a name from outside the text. Undefined when the name is not known. */
  name(name: string): StaticType | undefined;
  /** In unary tests: the type of the value that is tested (`?`). */
  input?: StaticType;
  /** The text is the test of a boxed filter: one item of the list has this type, and its fields are names. */
  item?: StaticType;
}

export const ANY: StaticType = { kind: 'any' };
const NULL: StaticType = { kind: 'null' };
const NUMBER: StaticType = { kind: 'number' };
const STRING: StaticType = { kind: 'string' };
const BOOLEAN: StaticType = { kind: 'boolean' };
const SIMPLE = new Set<string>(['number', 'string', 'boolean', 'date', 'time', 'date and time', 'days and time duration', 'years and months duration']);
const listOf = (of: StaticType): StaticType => ({ kind: 'list', of });

export const isSimple = (t: StaticType): t is { kind: SimpleTypeName; name?: string } => SIMPLE.has(t.kind);

/** The fields that a value of a simple type has, with their types. */
const PROPERTIES: Record<string, Record<string, StaticType>> = {
  date: { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER },
  time: { hour: NUMBER, minute: NUMBER, second: NUMBER, 'time offset': { kind: 'days and time duration' }, timezone: STRING },
  'date and time': { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER, hour: NUMBER, minute: NUMBER, second: NUMBER, 'time offset': { kind: 'days and time duration' }, timezone: STRING },
  'years and months duration': { years: NUMBER, months: NUMBER },
  'days and time duration': { days: NUMBER, hours: NUMBER, minutes: NUMBER, seconds: NUMBER },
};

const WORDS: Record<string, string> = {
  number: 'a number',
  string: 'a string',
  boolean: 'a boolean',
  date: 'a date',
  time: 'a time',
  'date and time': 'a date and time',
  'days and time duration': 'a days and time duration',
  'years and months duration': 'a years and months duration',
};

/** The type as short text, for a person: `number`, `list of tPerson`, `not known`. */
export function typeText(t: StaticType, depth = 0): string {
  switch (t.kind) {
    case 'any':
      return 'not known';
    case 'null':
      return 'null';
    case 'list':
      return t.name ?? `list of ${t.of.kind === 'any' ? 'values' : typeText(t.of, depth + 1)}`;
    case 'context': {
      if (t.name) return t.name;
      const names = Object.keys(t.fields);
      if (depth > 0 || !names.length) return 'context';
      return `context with ${names.length === 1 ? 'the field' : 'the fields'} ${names.slice(0, 6).join(', ')}${names.length > 6 ? ', ...' : ''}`;
    }
    case 'range':
      return `range of ${t.of.kind === 'any' ? 'values' : typeText(t.of, depth + 1)}`;
    case 'function':
      return t.params ? `function (${t.params.map((p) => p.name).join(', ')})${t.result.kind === 'any' ? '' : ` that gives ${typeText(t.result, depth + 1)}`}` : 'function';
    default:
      return t.name && t.name !== t.kind ? `${t.name} (${t.kind})` : t.kind;
  }
}

/** "a number", "a list", "a value of the type tPerson": the type in a sentence. */
function aType(t: StaticType): string {
  if (isSimple(t)) return WORDS[t.kind];
  if (t.kind === 'list') return 'a list';
  if (t.kind === 'context') return t.name ? `a value of the type ${t.name}` : 'a context';
  if (t.kind === 'range') return 'a range';
  if (t.kind === 'function') return 'a function';
  return t.kind === 'null' ? 'null' : 'a value';
}

/** The fields that can come after a dot, with their types. */
export function fieldsOfType(t: StaticType): { name: string; type: StaticType }[] {
  if (t.kind === 'list') return fieldsOfType(t.of).map((f) => ({ name: f.name, type: listOf(f.type) }));
  if (t.kind === 'context') return Object.keys(t.fields).map((name) => ({ name, type: t.fields[name] }));
  if (t.kind === 'range') return [{ name: 'start', type: t.of }, { name: 'end', type: t.of }, { name: 'start included', type: BOOLEAN }, { name: 'end included', type: BOOLEAN }];
  const p = PROPERTIES[t.kind];
  return p ? Object.keys(p).map((name) => ({ name, type: p[name] })) : [];
}

function same(a: StaticType, b: StaticType, depth = 0): boolean {
  if (a.kind !== b.kind || depth > 12) return false;
  if (a.kind === 'list' && b.kind === 'list') return same(a.of, b.of, depth + 1);
  if (a.kind === 'range' && b.kind === 'range') return same(a.of, b.of, depth + 1);
  if (a.kind === 'context' && b.kind === 'context') {
    const ka = Object.keys(a.fields);
    return ka.length === Object.keys(b.fields).length && ka.every((k) => b.fields[k] !== undefined && same(a.fields[k], b.fields[k], depth + 1));
  }
  return a.kind !== 'function';
}

/** The one type of two values, when there is one. null fits each type. */
export function unify(a: StaticType, b: StaticType): StaticType {
  if (a.kind === 'null') return b;
  if (b.kind === 'null') return a;
  if (a.kind === 'any' || b.kind === 'any') return ANY;
  if (a.kind === 'list' && b.kind === 'list') return listOf(unify(a.of, b.of));
  return same(a, b) ? oneOf(a, b) : ANY;
}

/**
 * Two types with the same shape as one type. Two types of the model with the same fields and another name are
 * not the same type: the result then has the fields and no name, so nobody takes it for one of the two.
 */
function oneOf(a: StaticType, b: StaticType, depth = 0): StaticType {
  if (depth > 12) return a;
  if (a.kind === 'list' && b.kind === 'list') return listOf(oneOf(a.of, b.of, depth + 1));
  if (a.kind === 'range' && b.kind === 'range') return { ...a, of: oneOf(a.of, b.of, depth + 1) };
  if (a.kind !== 'context' || b.kind !== 'context') return a;
  const fields: Record<string, StaticType> = {};
  for (const k of Object.keys(a.fields)) fields[k] = oneOf(a.fields[k], b.fields[k] ?? a.fields[k], depth + 1);
  const { name: _name, ...rest } = a;
  return { ...rest, fields, ...(a.name !== undefined && a.name === b.name ? { name: a.name } : {}) };
}

/** True when the two types are both simple and not the same: FEEL then gives null for a comparison. */
function clash(a: StaticType, b: StaticType): boolean {
  return isSimple(a) && isSimple(b) && a.kind !== b.kind;
}

const DTD = 'days and time duration';
const YMD = 'years and months duration';
const DT = 'date and time';

/** The result type of an operator on two simple types. Undefined: FEEL gives null. */
function arithmetic(op: BinaryOp, a: SimpleTypeName, b: SimpleTypeName): SimpleTypeName | undefined {
  const duration = (t: string) => t === DTD || t === YMD;
  switch (op) {
    case '+':
      if (a === b && (a === 'number' || a === 'string' || duration(a))) return a;
      if ((a === 'date' || a === DT) && duration(b)) return a;
      if (duration(a) && (b === 'date' || b === DT)) return b;
      if (a === 'time' && b === DTD) return 'time';
      if (a === DTD && b === 'time') return 'time';
      return undefined;
    case '-':
      if (a === b && (a === 'number' || duration(a))) return a;
      if (a === b && (a === 'date' || a === DT || a === 'time')) return DTD;
      // a date counts as midnight in UTC next to a date and time
      if ((a === 'date' && b === DT) || (a === DT && b === 'date')) return DTD;
      if ((a === 'date' || a === DT) && duration(b)) return a;
      if (a === 'time' && b === DTD) return 'time';
      return undefined;
    case '*':
      if (a === 'number' && b === 'number') return 'number';
      if (duration(a) && b === 'number') return a;
      if (a === 'number' && duration(b)) return b;
      return undefined;
    case '/':
      if (a === 'number' && b === 'number') return 'number';
      if (duration(a) && b === 'number') return a;
      if (duration(a) && a === b) return 'number';
      return undefined;
    case '**':
      return a === 'number' && b === 'number' ? 'number' : undefined;
    default:
      return undefined;
  }
}

const OP_WORD: Record<string, string> = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '**': 'raise' };

// ---------------------------------------------------------------- built-in functions

/**
 * The parameters and the result of the built-in functions, as short text.
 * A parameter: n number, s string, b boolean, date (a date or a date and time), time (a time or a date and time),
 * dur (a duration), numdur (a number or a duration), nums (numbers, or lists of numbers), any, list, fn.
 * `?` after it: can be left out. `*` after it: any count.
 * A result: a type name, `list:<type>`, `arg0` (the type of the first argument), `elem` (the type of one item of
 * the arguments), `list0` (the list of the first argument), `lists` (a list of the items of all arguments), `any`.
 */
const SIGNATURES: Record<string, [params: string, result: string][]> = {
  date: [['s', 'date'], ['date', 'date'], ['n n n', 'date']],
  time: [['s', 'time'], ['time', 'time'], ['date', 'time'], ['n n n dur?', 'time']],
  'date and time': [['s', DT], ['date', DT], ['date time', DT]],
  duration: [['s', 'any']],
  'years and months duration': [['date date', YMD]],
  number: [['any any? any?', 'number']],
  string: [['any', 'string']],
  context: [['any', 'any']],
  not: [['b', 'boolean']],
  substring: [['s n n?', 'string']],
  'string length': [['s', 'number']],
  'upper case': [['s', 'string']],
  'lower case': [['s', 'string']],
  'substring before': [['s s', 'string']],
  'substring after': [['s s', 'string']],
  replace: [['s s s s?', 'string']],
  contains: [['s s', 'boolean']],
  'starts with': [['s s', 'boolean']],
  'ends with': [['s s', 'boolean']],
  matches: [['s s s?', 'boolean']],
  split: [['s s', 'list:string']],
  'string join': [['list s? s?', 'string']],
  'list contains': [['list any', 'boolean']],
  count: [['any*', 'number']],
  min: [['any*', 'elem']],
  max: [['any*', 'elem']],
  sum: [['nums*', 'number']],
  mean: [['nums*', 'number']],
  product: [['nums*', 'number']],
  median: [['nums*', 'number']],
  stddev: [['nums*', 'number']],
  mode: [['nums*', 'list:number']],
  all: [['any*', 'boolean']],
  any: [['any*', 'boolean']],
  sublist: [['list n n?', 'list0']],
  append: [['list any*', 'lists']],
  concatenate: [['list*', 'lists']],
  'insert before': [['list n any', 'any']],
  remove: [['list n', 'list0']],
  'list replace': [['list any any', 'any']],
  reverse: [['list', 'list0']],
  'index of': [['list any', 'list:number']],
  union: [['list*', 'lists']],
  'distinct values': [['list', 'list0']],
  flatten: [['list', 'list:any']],
  sort: [['list fn?', 'list0']],
  decimal: [['n n', 'number']],
  floor: [['n n?', 'number']],
  ceiling: [['n n?', 'number']],
  'round up': [['n n?', 'number']],
  'round down': [['n n?', 'number']],
  'round half up': [['n n?', 'number']],
  'round half down': [['n n?', 'number']],
  abs: [['numdur', 'arg0']],
  modulo: [['n n', 'number']],
  sqrt: [['n', 'number']],
  log: [['n', 'number']],
  exp: [['n', 'number']],
  odd: [['n', 'boolean']],
  even: [['n', 'boolean']],
  now: [['', DT]],
  today: [['', 'date']],
  'day of week': [['date', 'string']],
  'month of year': [['date', 'string']],
  'day of year': [['date', 'number']],
  'week of year': [['date', 'number']],
  is: [['any any', 'boolean']],
  range: [['s', 'any']],
  'get value': [['any any', 'any']],
  'get entries': [['any', 'list:any']],
  'context put': [['any*', 'any']],
  'context merge': [['any*', 'any']],
};
for (const name of ['before', 'after', 'meets', 'met by', 'overlaps', 'overlaps before', 'overlaps after', 'finishes', 'finished by', 'includes', 'during', 'starts', 'started by', 'coincides']) SIGNATURES[name] = [['any any', 'boolean']];

interface Param {
  token: string;
  optional: boolean;
  rest: boolean;
}
const paramCache = new Map<string, Param[]>();
function paramsOf(text: string): Param[] {
  let p = paramCache.get(text);
  if (!p) {
    p = text
      .split(' ')
      .filter(Boolean)
      .map((t) => ({ token: t.replace(/[?*]$/, ''), optional: t.endsWith('?'), rest: t.endsWith('*') }));
    paramCache.set(text, p);
  }
  return p;
}

const PARAM_WORD: Record<string, string> = { n: 'a number', s: 'a string', b: 'a boolean', date: 'a date', time: 'a time', dur: 'a duration', numdur: 'a number or a duration', nums: 'a number' };

/** False only when the argument is surely of a type that the parameter does not take. */
function accepts(token: string, arg: StaticType): boolean {
  // one value can stand for a list of one, and a list of one for its value: a list is never surely wrong
  if (token === 'nums') return arg.kind === 'list' ? !isSimple(arg.of) || arg.of.kind === 'number' : !isSimple(arg) || arg.kind === 'number';
  if (!isSimple(arg)) return true;
  switch (token) {
    case 'n':
      return arg.kind === 'number';
    case 's':
      return arg.kind === 'string';
    case 'b':
      return arg.kind === 'boolean';
    case 'date':
      return arg.kind === 'date' || arg.kind === DT;
    case 'time':
      return arg.kind === 'time' || arg.kind === DT;
    case 'dur':
      return arg.kind === DTD || arg.kind === YMD;
    case 'numdur':
      return arg.kind === 'number' || arg.kind === DTD || arg.kind === YMD;
    default:
      return true;
  }
}

function resultOf(token: string, args: StaticType[]): StaticType {
  const items = (t: StaticType) => (t.kind === 'list' ? t.of : t);
  switch (token) {
    case 'any':
      return ANY;
    case 'arg0':
      return args[0] && isSimple(args[0]) ? args[0] : ANY;
    case 'elem':
      return args.length ? args.map(items).reduce(unify) : ANY;
    case 'list0':
      return !args[0] || args[0].kind === 'any' || args[0].kind === 'null' ? listOf(ANY) : args[0].kind === 'list' ? args[0] : listOf(args[0]);
    case 'lists':
      return listOf(args.length ? args.map(items).reduce((a, b) => (a.kind === 'any' || b.kind === 'any' ? ANY : unify(a, b))) : ANY);
    default:
      if (token.startsWith('list:')) return listOf(resultOf(token.slice(5), args));
      return SIMPLE.has(token) ? ({ kind: token } as StaticType) : ANY;
  }
}

// ---------------------------------------------------------------- the walk

type Frame = { locals: Map<string, StaticType> } | { item: StaticType };

export interface TypeResult {
  /** The type of the whole text. */
  type: StaticType;
  warnings: TypeWarning[];
  /** The type of the smallest part of the text around a position. */
  at(pos: number): { type: StaticType; span: Span } | undefined;
}

function fromTypeNode(t: TypeNode | undefined, scope: TypeScope): StaticType {
  if (!t) return ANY;
  switch (t.kind) {
    case 'named': {
      if (SIMPLE.has(t.name)) return { kind: t.name } as StaticType;
      // a type of the model has the same name space as the names here: the scope knows it under `type <name>`
      return scope.name(`\u0000type ${t.name}`) ?? ANY;
    }
    case 'list':
      return listOf(fromTypeNode(t.of, scope));
    case 'range':
      return { kind: 'range', of: fromTypeNode(t.of, scope) };
    case 'context': {
      const fields: Record<string, StaticType> = {};
      for (const f of t.fields) fields[f.name] = fromTypeNode(f.type, scope);
      return { kind: 'context', fields };
    }
    case 'function':
      return { kind: 'function', result: fromTypeNode(t.result, scope) };
  }
}

/** Reads the type of each part of a parsed FEEL text, and finds the places where the types surely do not fit. */
export function checkTypes(root: Node, scope: TypeScope, isBuiltin: (name: string) => boolean = (n) => SIGNATURES[n] !== undefined): TypeResult {
  const warnings: TypeWarning[] = [];
  const seen: { node: Node; type: StaticType }[] = [];
  const warn = (node: Span, message: string) => {
    if (!warnings.some((w) => w.span.start === node.start && w.span.end === node.end)) warnings.push({ message, span: { start: node.start, end: node.end } });
  };

  const nameType = (name: string, frames: Frame[]): StaticType => {
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ('locals' in f) {
        if (f.locals.has(name)) return f.locals.get(name)!;
        continue;
      }
      const item = f.item;
      if (item.kind === 'context') {
        if (item.fields[name] !== undefined) return item.fields[name];
        if (name === 'item') return item;
        if (item.open) return ANY;
        continue;
      }
      if (name === 'item') return item;
      // an item of a type that is not known can have a field with this name
      if (!isSimple(item)) return ANY;
    }
    return scope.name(name) ?? ANY;
  };

  const member = (base: StaticType, name: string, node: Span): StaticType => {
    switch (base.kind) {
      case 'any':
      case 'null':
        return ANY;
      case 'list':
        return listOf(member(base.of, name, node));
      case 'context': {
        const t = base.fields[name];
        if (t !== undefined) return t;
        if (base.open) return ANY;
        const names = Object.keys(base.fields);
        warn(node, `${base.name ? `The type ${base.name}` : 'This context'} has no field "${name}". ${names.length ? `Its fields are: ${names.join(', ')}.` : 'It has no fields.'}`);
        return ANY;
      }
      case 'range': {
        if (name === 'start' || name === 'end') return base.of;
        if (name === 'start included' || name === 'end included') return BOOLEAN;
        warn(node, `A range has no field "${name}". Its fields are: start, end, start included, end included. The result is null.`);
        return ANY;
      }
      case 'function':
        return ANY;
      default: {
        const p = PROPERTIES[base.kind];
        if (p?.[name]) return p[name];
        warn(node, p ? `${cap(WORDS[base.kind])} has no field "${name}". Its fields are: ${Object.keys(p).join(', ')}. The result is null.` : `${cap(WORDS[base.kind])} has no fields, so ".${name}" gives null.`);
        return ANY;
      }
    }
  };

  /** One test of a list of unary tests, against the type of the value that is tested. */
  const test = (input: StaticType, node: Node, frames: Frame[]): void => {
    switch (node.type) {
      case 'any':
        return;
      case 'unaryTests':
        node.tests.forEach((t) => test(input, t, frames));
        return;
      case 'unaryCmp': {
        const t = walk(node.expr, frames);
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
        return;
      }
      case 'range': {
        const of = walk(node, frames);
        if (of.kind === 'range' && clash(input, of.of)) warn(node, `The value is ${aType(input)}, and the range is of ${typeText(of.of)} values. This test never matches.`);
        return;
      }
      case 'list':
        // a list in a test: the value is one of its items
        if (input.kind !== 'list') {
          node.items.forEach((t) => test(input, t, frames));
          seen.push({ node, type: listOf(ANY) });
          return;
        }
        walk(node, frames);
        return;
      default: {
        const t = walk(node, frames);
        // a test that gives true or false is a condition, not a value to compare with
        if (t.kind === 'boolean' && input.kind !== 'boolean') return;
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
      }
    }
  };

  const call = (node: Node & { type: 'call' }, frames: Frame[]): StaticType => {
    const args = node.args.map((a) => walk(a, frames));
    const fn = node.fn;
    let callee: StaticType | undefined;
    let builtin: string | undefined;
    if (fn.type === 'name') {
      const local = frames.some((f) => 'locals' in f && f.locals.has(fn.name));
      const known = local ? nameType(fn.name, frames) : scope.name(fn.name);
      if (known) callee = known;
      else if (isBuiltin(fn.name) && SIGNATURES[fn.name]) builtin = fn.name;
      seen.push({ node: fn, type: callee ?? (builtin ? { kind: 'function', result: ANY } : ANY) });
    } else callee = walk(fn, frames);

    if (builtin) {
      const sigs = SIGNATURES[builtin];
      if (node.names) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], []) : ANY;
      const fitting = sigs.filter(([text]) => {
        const p = paramsOf(text);
        const min = p.filter((x) => !x.optional && !x.rest).length;
        return args.length >= min && (p.some((x) => x.rest) || args.length <= p.length);
      });
      if (!fitting.length) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], args) : ANY;
      const paramAt = (text: string, i: number) => {
        const p = paramsOf(text);
        return p[Math.min(i, p.length - 1)];
      };
      const good = fitting.find(([text]) => args.every((a, i) => accepts(paramAt(text, i).token, a)));
      if (good) return resultOf(good[1], args);
      // no form of the function takes these arguments: name the first one that is wrong for the first form
      const [text, result] = fitting[0];
      const i = args.findIndex((a, k) => !accepts(paramAt(text, k).token, a));
      const token = paramAt(text, i).token;
      const what = token === 'nums' && args[i].kind === 'list' ? 'a list of numbers' : PARAM_WORD[token];
      warn(node.args[i], `Parameter ${i + 1} of "${builtin}" must be ${what}, but it gets ${args[i].kind === 'list' ? `a list of ${typeText((args[i] as { of: StaticType }).of)} values` : aType(args[i])}. The result is null.`);
      return resultOf(result, args);
    }
    if (callee?.kind !== 'function') return ANY;
    if (callee.params) {
      const params = callee.params;
      node.args.forEach((arg, i) => {
        const p = node.names ? params.find((x) => x.name === node.names![i]) : params[i];
        if (!p) return;
        const fault = misfit(args[i], p.type);
        if (fault) warn(arg, `The parameter "${p.name}"${callee!.name ? ` of "${callee!.name}"` : ''} has the type ${typeText(p.type)}, but it gets ${fault}. The call then gives null.`);
      });
    }
    return callee.result;
  };

  const walk = (node: Node, frames: Frame[]): StaticType => {
    const type = typeOf(node, frames);
    seen.push({ node, type });
    return type;
  };

  const typeOf = (node: Node, frames: Frame[]): StaticType => {
    switch (node.type) {
      case 'num':
        return NUMBER;
      case 'str':
        return STRING;
      case 'bool':
        return BOOLEAN;
      case 'null':
        return NULL;
      case 'any':
        return ANY;
      case 'temporal': {
        const v = node.value.trim();
        if (/^-?P/.test(v)) return { kind: /[DT]/.test(v.replace(/^-?P/, '')) ? DTD : YMD };
        if (/^-?\d{4,}-\d\d-\d\dT/.test(v)) return { kind: DT };
        if (/^-?\d{4,}-\d\d-\d\d$/.test(v)) return { kind: 'date' };
        if (/^\d\d:\d\d/.test(v)) return { kind: 'time' };
        return ANY;
      }
      case 'name':
        return node.name === '?' ? scope.input ?? ANY : nameType(node.name, frames);
      case 'list':
        return listOf(node.items.length ? node.items.map((i) => walk(i, frames)).reduce(unify) : ANY);
      case 'context': {
        const locals = new Map<string, StaticType>();
        const inner = [...frames, { locals }];
        const fields: Record<string, StaticType> = {};
        for (const e of node.entries) {
          const t = walk(e.value, inner);
          locals.set(e.key, t);
          fields[e.key] = t;
        }
        return { kind: 'context', fields };
      }
      case 'range': {
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        return { kind: 'range', of: unify(low, high) };
      }
      case 'unaryCmp':
        return { kind: 'range', of: walk(node.expr, frames) };
      case 'neg': {
        const t = walk(node.expr, frames);
        if (t.kind === 'number' || t.kind === DTD || t.kind === YMD) return t;
        if (isSimple(t)) warn(node, `A minus sign does not work in front of ${aType(t)}. The result is null.`);
        return ANY;
      }
      case 'binary': {
        const a = walk(node.left, frames);
        const b = walk(node.right, frames);
        if (node.op === 'and' || node.op === 'or') {
          // `false and 1` is false, and `true or 1` is true: the other side decides, so nothing is wrong with the result
          const decides = (n: Node) => n.type === 'bool' && n.value === (node.op === 'or');
          if (isSimple(a) && a.kind !== 'boolean' && !decides(node.right)) warn(node.left, `"${node.op}" needs true or false on each side, but the left side is ${aType(a)}.`);
          if (isSimple(b) && b.kind !== 'boolean' && !decides(node.left)) warn(node.right, `"${node.op}" needs true or false on each side, but the right side is ${aType(b)}.`);
          return BOOLEAN;
        }
        if (['=', '!=', '<', '<=', '>', '>='].includes(node.op)) {
          if (clash(a, b)) warn(node, `${cap(aType(a))} is compared with ${aType(b)}. The result is null, so the comparison is never true.`);
          else if (a.kind === 'boolean' && b.kind === 'boolean' && node.op !== '=' && node.op !== '!=') warn(node, `"${node.op}" does not work with true and false. The result is null.`);
          return BOOLEAN;
        }
        if (!isSimple(a) || !isSimple(b)) return ANY;
        const r = arithmetic(node.op, a.kind, b.kind);
        if (r) return { kind: r };
        warn(node, a.kind === b.kind ? `"${node.op}" does not work with two ${typeText(a)} values. The result is null.` : `"${node.op}" cannot ${OP_WORD[node.op]} ${aType(a)} and ${aType(b)}. The result is null.`);
        return ANY;
      }
      case 'between': {
        const t = walk(node.expr, frames);
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        if (clash(t, low)) warn(node.low, `${cap(aType(t))} is compared with ${aType(low)}. The result is null.`);
        else if (clash(t, high)) warn(node.high, `${cap(aType(t))} is compared with ${aType(high)}. The result is null.`);
        return BOOLEAN;
      }
      case 'in': {
        const t = walk(node.expr, frames);
        node.tests.forEach((x) => test(t, x, frames));
        return BOOLEAN;
      }
      case 'instanceOf':
        walk(node.expr, frames);
        return BOOLEAN;
      case 'path':
        return member(walk(node.expr, frames), node.name, node);
      case 'filter': {
        const base = walk(node.expr, frames);
        const item = base.kind === 'list' ? base.of : base.kind === 'null' ? ANY : base;
        const f = walk(node.filter, [...frames, { item }]);
        if (f.kind === 'number') return item;
        if (f.kind === 'boolean') return listOf(item);
        return ANY;
      }
      case 'call':
        return call(node, frames);
      case 'if': {
        const c = walk(node.cond, frames);
        if (isSimple(c) && c.kind !== 'boolean') warn(node.cond, `The condition of "if" is ${aType(c)}, not true or false. So the result is always the "else" part.`);
        return unify(walk(node.then, frames), walk(node.else, frames));
      }
      case 'for':
      case 'quantified': {
        const locals = new Map<string, StaticType>();
        const inner = [...frames, { locals }];
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) {
            walk(it.to, inner);
            locals.set(it.name, NUMBER);
          } else locals.set(it.name, t.kind === 'list' ? t.of : t.kind === 'range' ? t.of : t.kind === 'null' ? ANY : t);
        }
        if (node.type === 'quantified') {
          walk(node.body, inner);
          return BOOLEAN;
        }
        // `partial` is the list of the results so far: its type is the type of the result, which is not known yet
        locals.set('partial', listOf(ANY));
        return listOf(walk(node.body, inner));
      }
      case 'function': {
        const locals = new Map<string, StaticType>();
        const params = node.params.map((p) => ({ name: p.name, type: fromTypeNode(p.type, scope) }));
        for (const p of params) locals.set(p.name, p.type);
        const result = node.external ? ANY : walk(node.body, [...frames, { locals }]);
        return { kind: 'function', params, result };
      }
      case 'unaryTests':
        node.tests.forEach((t) => test(scope.input ?? ANY, t, frames));
        return BOOLEAN;
    }
  };

  const type = walk(root, scope.item ? [{ item: scope.item }] : []);
  return {
    type,
    warnings,
    at(pos) {
      let best: { node: Node; type: StaticType } | undefined;
      for (const s of seen) {
        if (s.node.start > pos || s.node.end < pos) continue;
        if (!best || s.node.end - s.node.start < best.node.end - best.node.start) best = s;
      }
      return best ? { type: best.type, span: { start: best.node.start, end: best.node.end } } : undefined;
    },
  };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Says how a value of the type `got` surely does not fit the type `want`, as words for a message ("a string").
 * Undefined when it fits, or when it is not sure. A date fits a date and time, one value fits a list, and a
 * context can lack a field: the engine takes these.
 */
export function misfit(got: StaticType, want: StaticType, depth = 0): string | undefined {
  if (depth > 12 || got.kind === 'any' || got.kind === 'null' || want.kind === 'any' || want.kind === 'null') return undefined;
  if (isSimple(want)) {
    if (isSimple(got)) return got.kind === want.kind || (got.kind === 'date' && want.kind === DT) ? undefined : aType(got);
    return got.kind === 'context' ? aType(got) : undefined;
  }
  if (want.kind === 'list') {
    const item = got.kind === 'list' ? got.of : got;
    const inner = misfit(item, want.of, depth + 1);
    return inner && (got.kind === 'list' ? `a list of ${typeText(item)} values` : inner);
  }
  if (want.kind === 'context') {
    if (isSimple(got)) return aType(got);
    if (got.kind !== 'context') return undefined;
    for (const name of Object.keys(want.fields)) {
      if (got.fields[name] === undefined) continue;
      const inner = misfit(got.fields[name], want.fields[name], depth + 1);
      if (inner) return `${inner} for the field "${name}"`;
    }
  }
  return undefined;
}
