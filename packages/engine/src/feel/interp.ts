/**
 * FEEL evaluator. Walks the tree from the parser and gives a value.
 *
 * FEEL does not stop on an error: the result of the part that failed is null. So that the user
 * still learns what went wrong, each such case is reported as a warning through `Runtime.warn`.
 */
import type { BinaryOp, CompareOp, Iterator, Node, Span, TypeNode } from './parser';
import { Parser } from './parser';
import {
  FeelContext,
  FeelDate,
  FeelDateTime,
  FeelDTDuration,
  FeelFunction,
  FeelRange,
  FeelTime,
  FeelValue,
  FeelYMDuration,
  dateTimeFromLocalParts,
  epochParts,
  secondsBetween,
  timeFromParts,
  timeParts,
  daysInMonth,
  daysFromCivil,
  civilFromDays,
  feelCompare,
  feelEquals,
  fitDuration,
  formatValue,
  isContext,
  offsetOf,
  zoneOffset,
  parseDate,
  parseDateTime,
  parseDuration,
  parseTime,
  rangeIncludes,
  roundNumber,
  typeOf,
} from './values';
import { BUILTINS } from './builtins';
import { FeelDecimal, isNum, numAdd, numDivide, numMultiply, numNegate, numPower, numSubtract } from './decimal';

export interface Warning {
  code: string;
  message: string;
  span?: Span;
}

export class Runtime {
  warnings: Warning[] = [];
  /** While > 0, warnings are dropped (used for trial evaluation). */
  muted = 0;
  /** The span of the call that is running, for warnings from built-in functions. */
  span?: Span;
  private builtinCache = new Map<string, FeelFunction>();
  /** Checks a value against a named type from the model (item definition). */
  resolveType?: (name: string) => ((v: FeelValue) => boolean) | undefined;

  /**
   * `now`: the time for now() and today(). `nowOffset`: their time zone offset in seconds east of UTC; without it,
   * now() is in UTC and today() is the date in the time zone of the computer.
   */
  constructor(
    public now: () => Date = () => new Date(),
    public nowOffset?: number,
  ) {}

  /** Reads a range from text, for the function range(). Only fixed values are allowed. */
  parseRange(text: string): FeelValue {
    try {
      const node = new Parser(text).parseExpression();
      if (node.type !== 'range' && node.type !== 'unaryCmp') return null;
      const ends = node.type === 'range' ? [node.low, node.high] : [node.expr];
      const fixed = (n: Node): boolean =>
        ['num', 'str', 'temporal'].includes(n.type) || (n.type === 'neg' && n.expr.type === 'num') || (n.type === 'call' && n.fn.type === 'name' && ['date', 'time', 'date and time', 'duration'].includes(n.fn.name) && n.args.every((x) => x.type === 'str'));
      if (!ends.every(fixed)) return null;
      this.muted++;
      try {
        return evaluate(node, new Scope({}), this);
      } finally {
        this.muted--;
      }
    } catch {
      return null;
    }
  }

  warn(code: string, message: string, span?: Span): null {
    if (this.muted === 0) this.warnings.push({ code, message, span: span ?? this.span });
    return null;
  }

  builtin(name: string): FeelFunction | undefined {
    let f = this.builtinCache.get(name);
    if (f) return f;
    const b = BUILTINS[name];
    if (!b || !Object.prototype.hasOwnProperty.call(BUILTINS, name)) return undefined;
    const open = b.params.some((sig) => sig.some((p) => p.endsWith('...')));
    const most = Math.max(...b.params.map((sig) => sig.length));
    f = new FeelFunction(name, b.params[0] ?? [], (args) => {
      if (!open && args.length > most) return this.warn('BAD_ARGUMENT', `${name}: takes ${most} argument${most === 1 ? '' : 's'} at most, but got ${args.length}.`);
      return b.fn(args, this);
    });
    (f as FeelFunction & { signatures?: string[][] }).signatures = b.params;
    this.builtinCache.set(name, f);
    return f;
  }
}

export class Scope {
  constructor(public vars: Record<string, FeelValue>, public parent?: Scope) {}
  lookup(name: string): FeelValue | undefined {
    for (let s: Scope | undefined = this; s; s = s.parent) {
      if (Object.prototype.hasOwnProperty.call(s.vars, name)) return s.vars[name];
    }
    return undefined;
  }
}

const describe = (v: FeelValue) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;

export function evaluate(node: Node, scope: Scope, rt: Runtime): FeelValue {
  switch (node.type) {
    case 'num':
    case 'str':
    case 'bool':
      return node.value;
    case 'null':
      return null;
    case 'name': {
      const v = scope.lookup(node.name);
      if (v !== undefined) return v;
      const b = rt.builtin(node.name);
      if (b) return b;
      // A name with a dot can be a name of the model in another place (a parameter "Person.Name" of a
      // function). Where no value has that name, it is read as a field: `Name` of `Person`.
      if (node.name.includes('.')) {
        const parts = node.name.split('.').map((p) => p.trim());
        for (let k = parts.length - 1; k >= 1; k--) {
          const head = scope.lookup(parts.slice(0, k).join('.'));
          if (head === undefined) continue;
          return parts.slice(k).reduce<FeelValue>((at, p) => member(at, p, rt, node), head);
        }
      }
      return rt.warn('UNKNOWN_NAME', node.name === '?' ? "'?' can only be used in a test of an input value." : `The name "${node.name}" is not known here.`, node);
    }
    case 'temporal': {
      const v = parseDate(node.value) ?? parseDateTime(node.value) ?? parseTime(node.value) ?? parseDuration(node.value);
      return v ?? rt.warn('BAD_LITERAL', `@"${node.value}" is not a valid date, time or duration.`, node);
    }
    case 'list':
      return node.items.map((i) => evaluate(i, scope, rt));
    case 'context': {
      const ctx: FeelContext = {};
      const inner = new Scope(ctx, scope);
      for (const e of node.entries) {
        if (Object.prototype.hasOwnProperty.call(ctx, e.key)) return rt.warn('DUPLICATE_KEY', `The key "${e.key}" is in the context two times.`, node);
        ctx[e.key] = evaluate(e.value, inner, rt);
      }
      return ctx;
    }
    case 'range': {
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (low !== null && high !== null && feelCompare(low, high) === null)
        return rt.warn('BAD_RANGE', `The two ends of the range are of different kinds: ${describe(low)} and ${describe(high)}.`, node);
      return new FeelRange(low, node.lowInclusive, high, node.highInclusive, low === null || high === null ? 'null' : '');
    }
    case 'unaryCmp': {
      const v = evaluate(node.expr, scope, rt);
      switch (node.op) {
        case '<':
          return new FeelRange(null, false, v, false);
        case '<=':
          return new FeelRange(null, false, v, true);
        case '>':
          return new FeelRange(v, false, null, false);
        case '>=':
          return new FeelRange(v, true, null, false);
        default:
          return new FeelRange(v, true, v, true, node.op === '=' ? '=' : '!=');
      }
    }
    case 'neg': {
      const v = evaluate(node.expr, scope, rt);
      if (v === null) return null;
      if (isNum(v)) return numNegate(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(-v.months);
      if (v instanceof FeelDTDuration) return new FeelDTDuration(-v.seconds);
      return rt.warn('BAD_OPERAND', `'-' needs a number or a duration, but got ${describe(v)}.`, node);
    }
    case 'binary':
      return binary(node, scope, rt);
    case 'between': {
      const v = evaluate(node.expr, scope, rt);
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (v === null || low === null || high === null) return null;
      const a = feelCompare(v, low);
      const b = feelCompare(v, high);
      if (a === null || b === null) return rt.warn('BAD_OPERAND', `'between' cannot compare ${describe(v)} with ${describe(low)} and ${describe(high)}.`, node);
      return a >= 0 && b <= 0;
    }
    case 'in': {
      const v = evaluate(node.expr, scope, rt);
      return matchTests(node.tests, v, scope, rt);
    }
    case 'instanceOf':
      return instanceOf(evaluate(node.expr, scope, rt), node.of, rt, node);
    case 'path':
      return member(evaluate(node.expr, scope, rt), node.name, rt, node);
    case 'filter':
      return filter(node, scope, rt);
    case 'call':
      return call(node, scope, rt);
    case 'if': {
      const c = evaluate(node.cond, scope, rt);
      if (c !== null && typeof c !== 'boolean') rt.warn('BAD_CONDITION', `The condition of 'if' must be true or false, but it is ${describe(c)}.`, node.cond);
      return evaluate(c === true ? node.then : node.else, scope, rt);
    }
    case 'for': {
      const results: FeelValue[] = [];
      const ok = iterate(node.iterators, 0, scope, rt, { partial: results }, (inner) => {
        results.push(evaluate(node.body, inner, rt));
        return true;
      });
      return ok ? results : null;
    }
    case 'quantified': {
      let sawNull = false;
      let decided: boolean | null = null;
      const ok = iterate(node.iterators, 0, scope, rt, {}, (inner) => {
        const r = evaluate(node.body, inner, rt);
        if (r === !node.every) {
          decided = !node.every;
          return false;
        }
        if (r !== node.every) sawNull = true;
        return true;
      });
      if (!ok) return null;
      if (decided !== null) return decided;
      return sawNull ? null : node.every;
    }
    case 'function': {
      if (node.external) return rt.warn('UNSUPPORTED', 'External functions (Java, PMML) are not supported.', node);
      const params = node.params.map((p) => p.name);
      return new FeelFunction('function', params, (args) => {
        const vars: Record<string, FeelValue> = {};
        for (let i = 0; i < params.length; i++) {
          let value = args[i] ?? null;
          const type = node.params[i].type;
          if (value !== null && type) {
            // One item for a list of one, and a list of one for one item, as for the parameters of a BKM.
            if (Array.isArray(value) && value.length === 1 && type.kind !== 'list' && conformsTo(value, type, rt) === false && conformsTo(value[0], type, rt) === true) value = value[0];
            else if (!Array.isArray(value) && type.kind === 'list' && conformsTo([value], type, rt) === true) value = [value];
            // A value that does not fit the declared type of the parameter: the call gives null.
            if (conformsTo(value, type, rt) === false)
              return rt.warn('BAD_ARGUMENT', `The function was called with ${describe(value)} for the parameter "${params[i]}", which does not fit its declared type. So the call gives null.`, node);
          }
          vars[params[i]] = value;
        }
        return evaluate(node.body, new Scope(vars, scope), rt);
      });
    }
    case 'unaryTests':
    case 'any':
      return rt.warn('BAD_EXPRESSION', 'A test of an input value cannot be used as an expression.', node);
  }
}

// ---------------------------------------------------------------- operators

function binary(node: Node & { type: 'binary' }, scope: Scope, rt: Runtime): FeelValue {
  // A long chain such as a + b + c + ... is a deep tree on its left side. It is walked in a loop,
  // so that a chain of thousands of terms does not fill the stack.
  const chain: (Node & { type: 'binary' })[] = [];
  let first: Node = node;
  while (first.type === 'binary') {
    chain.push(first);
    first = first.left;
  }
  let value = evaluate(first, scope, rt);
  for (let i = chain.length - 1; i >= 0; i--) value = applyBinary(chain[i], value, scope, rt);
  return value;
}

function applyBinary(node: Node & { type: 'binary' }, l: FeelValue, scope: Scope, rt: Runtime): FeelValue {
  const op = node.op;
  if (op === 'and' || op === 'or') {
    const stop = op === 'or';
    if (l === stop) return stop;
    const r = evaluate(node.right, scope, rt);
    if (r === stop) return stop;
    return typeof l === 'boolean' && typeof r === 'boolean' ? !stop : null;
  }
  const r = evaluate(node.right, scope, rt);
  if (op === '=' || op === '!=') {
    const eq = feelEquals(l, r);
    if (eq === null) return rt.warn('BAD_COMPARE', `'${op}' cannot compare ${describe(l)} with ${describe(r)}: they are of different kinds.`, node);
    return op === '=' ? eq : !eq;
  }
  if (l === null || r === null) return null;
  if (op === '<' || op === '<=' || op === '>' || op === '>=') {
    const c = feelCompare(l, r);
    if (c === null) return rt.warn('BAD_COMPARE', `'${op}' cannot compare ${describe(l)} with ${describe(r)}.`, node);
    return compareResult(op, c);
  }
  let v = arithmetic(op, l, r);
  if (v instanceof FeelYMDuration || v instanceof FeelDTDuration) v = fitDuration(v);
  // A date has a year of at most 9 digits, as in date().
  if ((v instanceof FeelDate || v instanceof FeelDateTime) && Math.abs(v.year) > 999999999) v = null;
  if (v === undefined) {
    const word = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '**': 'raise to a power' }[op as '+'];
    return rt.warn('BAD_OPERAND', `'${op}' cannot ${word} ${describe(l)} and ${describe(r)}.`, node);
  }
  const zero = r === 0 || (r instanceof FeelYMDuration && r.months === 0) || (r instanceof FeelDTDuration && r.seconds === 0);
  if (v === null) return rt.warn('NO_RESULT', op === '/' && zero ? 'Division by zero.' : `'${op}' has no valid result for ${describe(l)} and ${describe(r)}.`, node);
  return v;
}

export function compareResult(op: CompareOp, c: number): boolean {
  switch (op) {
    case '<':
      return c < 0;
    case '<=':
      return c <= 0;
    case '>':
      return c > 0;
    case '>=':
      return c >= 0;
    case '=':
      return c === 0;
    default:
      return c !== 0;
  }
}

export function addMonths<T extends FeelDate | FeelDateTime>(d: T, months: number): T {
  const total = d.year * 12 + (d.month - 1) + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  const day = Math.min(d.day, daysInMonth(y, m));
  if (d instanceof FeelDateTime) return new FeelDateTime(y, m, day, d.hour, d.minute, d.second, d.offset, d.zone) as T;
  return new FeelDate(y, m, day) as T;
}

function addSeconds(d: FeelDate | FeelDateTime | FeelTime, seconds: number): FeelValue {
  if (d instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + Math.floor(seconds / 86400));
    return new FeelDate(c.year, c.month, c.day);
  }
  // The whole seconds and the fractions apart (see epochParts).
  const ws = Math.floor(seconds);
  const s0 = Math.floor(d.second);
  const fraction = d.second - s0 + (seconds - ws);
  if (d instanceof FeelTime) return timeFromParts(d.hour * 3600 + d.minute * 60 + s0 + ws, fraction, d.offset, d.zone);
  const local = daysFromCivil(d.year, d.month, d.day) * 86400 + d.hour * 3600 + d.minute * 60 + s0;
  // In a named time zone the duration is time that passes: over a change to or from summer time,
  // 24 hours later is not the same clock time on the next day.
  if (d.zone) {
    const instant = local - offsetOf(d) + ws;
    const offset = zoneOffset(d.zone, instant + Math.floor(fraction), true);
    if (offset !== null) return dateTimeFromLocalParts(instant + offset, fraction, d.offset, d.zone);
  }
  return dateTimeFromLocalParts(local + ws, fraction, d.offset, d.zone);
}

/** Returns undefined when the operand kinds do not fit, null when there is no valid result. */
function arithmetic(op: BinaryOp, l: FeelValue, r: FeelValue): FeelValue | undefined {
  if (isNum(l) && isNum(r)) {
    switch (op) {
      case '+':
        return numAdd(l, r);
      case '-':
        return numSubtract(l, r);
      case '*':
        return numMultiply(l, r);
      case '/':
        return numDivide(l, r);
      default:
        return numPower(l, r);
    }
  }
  // Durations are multiplied and divided with ordinary numbers.
  if (l instanceof FeelDecimal) l = l.toNumber();
  if (r instanceof FeelDecimal) r = r.toNumber();
  const isDate = (v: FeelValue): v is FeelDate | FeelDateTime => v instanceof FeelDate || v instanceof FeelDateTime;
  if (op === '+') {
    if (typeof l === 'string' && typeof r === 'string') return l + r;
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months + r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds + r.seconds));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, r.months);
    if (isDate(r) && l instanceof FeelYMDuration) return addMonths(r, l.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, r.seconds);
    if ((isDate(r) || r instanceof FeelTime) && l instanceof FeelDTDuration) return addSeconds(r, l.seconds);
    return undefined;
  }
  if (op === '-') {
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months - r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds - r.seconds));
    if (isDate(l) && isDate(r)) {
      // A date counts as midnight in UTC. A value with a time zone and a value without one have no difference.
      const zoned = (v: FeelDate | FeelDateTime) => !(v instanceof FeelDateTime) || v.offset !== null || v.zone !== null;
      if (l instanceof FeelDateTime || r instanceof FeelDateTime) if (zoned(l) !== zoned(r)) return null;
      return new FeelDTDuration(roundNumber(secondsBetween(epochParts(l), epochParts(r))));
    }
    if (l instanceof FeelTime && r instanceof FeelTime) return new FeelDTDuration(roundNumber(secondsBetween(timeParts(l), timeParts(r))));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, -r.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, -r.seconds);
    return undefined;
  }
  if (op === '*') {
    if (l instanceof FeelYMDuration && typeof r === 'number') return new FeelYMDuration(Math.trunc(l.months * r));
    if (r instanceof FeelYMDuration && typeof l === 'number') return new FeelYMDuration(Math.trunc(r.months * l));
    if (l instanceof FeelDTDuration && typeof r === 'number') return new FeelDTDuration(roundNumber(l.seconds * r));
    if (r instanceof FeelDTDuration && typeof l === 'number') return new FeelDTDuration(roundNumber(r.seconds * l));
    return undefined;
  }
  if (op === '/') {
    if (l instanceof FeelYMDuration && typeof r === 'number') return r === 0 ? null : new FeelYMDuration(Math.trunc(l.months / r));
    if (l instanceof FeelDTDuration && typeof r === 'number') return r === 0 ? null : new FeelDTDuration(roundNumber(l.seconds / r));
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return r.months === 0 ? null : roundNumber(l.months / r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return r.seconds === 0 ? null : roundNumber(l.seconds / r.seconds);
    return undefined;
  }
  return undefined;
}

// ---------------------------------------------------------------- members, filters, calls

export function member(base: FeelValue, name: string, rt: Runtime, span?: Span): FeelValue {
  if (base === null) return null;
  if (Array.isArray(base)) return base.map((item) => member(item, name, rt, span));
  if (isContext(base)) {
    if (Object.prototype.hasOwnProperty.call(base, name)) return base[name];
    return rt.warn('UNKNOWN_FIELD', `There is no field "${name}" here. The fields are: ${Object.keys(base).join(', ') || '(none)'}.`, span);
  }
  const offset = (v: FeelTime | FeelDateTime) => (v.offset === null && !v.zone ? null : new FeelDTDuration(offsetOf(v)));
  if (base instanceof FeelDate || base instanceof FeelDateTime) {
    switch (name) {
      case 'year':
        return base.year;
      case 'month':
        return base.month;
      case 'day':
        return base.day;
      case 'weekday':
        return ((((daysFromCivil(base.year, base.month, base.day) + 3) % 7) + 7) % 7) + 1;
    }
  }
  if (base instanceof FeelTime || base instanceof FeelDateTime) {
    switch (name) {
      case 'hour':
        return base.hour;
      case 'minute':
        return base.minute;
      case 'second':
        return base.second;
      case 'time offset':
        return offset(base);
      case 'timezone':
        return base.zone;
    }
  }
  if (base instanceof FeelYMDuration) {
    if (name === 'years') return Math.trunc(base.months / 12);
    if (name === 'months') return base.months % 12;
  }
  if (base instanceof FeelDTDuration) {
    const s = base.seconds;
    switch (name) {
      case 'days':
        return Math.trunc(s / 86400);
      case 'hours':
        return Math.trunc((s % 86400) / 3600);
      case 'minutes':
        return Math.trunc((s % 3600) / 60);
      case 'seconds':
        return roundNumber(s % 60);
    }
  }
  if (base instanceof FeelRange) {
    switch (name) {
      case 'start':
        return base.low;
      case 'end':
        return base.high;
      case 'start included':
        return base.lowInclusive;
      case 'end included':
        return base.highInclusive;
    }
  }
  return rt.warn('UNKNOWN_FIELD', `A value of type ${typeOf(base)} has no field "${name}".`, span);
}

function filter(node: Node & { type: 'filter' }, scope: Scope, rt: Runtime): FeelValue {
  const base = evaluate(node.expr, scope, rt);
  if (base === null) return null;
  const list = Array.isArray(base) ? base : [base];
  // A number selects one item: list[1] is the first, list[-1] the last.
  rt.muted++;
  let index: FeelValue;
  try {
    // The position can be calculated (list[n - 1]). It is evaluated without an item first: an expression that
    // needs the item (item > 2, a field of the item) then gives no number, and is a condition for each item.
    index = evaluate(node.filter, scope, rt);
  } finally {
    rt.muted--;
  }
  if (typeof index === 'number') {
    if (!Number.isInteger(index) || index === 0) return rt.warn('BAD_INDEX', `A list position must be a whole number and not 0, but it is ${index}.`, node.filter);
    const i = index > 0 ? index - 1 : list.length + index;
    return i >= 0 && i < list.length ? list[i] : null;
  }
  const out: FeelValue[] = [];
  for (const item of list) {
    const vars: Record<string, FeelValue> = isContext(item) ? { item, ...item } : { item };
    const r = evaluate(node.filter, new Scope(vars, scope), rt);
    if (typeof r === 'number' && Number.isInteger(r) && r !== 0) {
      const i = r > 0 ? r - 1 : list.length + r;
      return i >= 0 && i < list.length ? list[i] : null;
    }
    if (r === true) out.push(item);
  }
  return out;
}

function call(node: Node & { type: 'call' }, scope: Scope, rt: Runtime): FeelValue {
  const fnName = node.fn.type === 'name' ? node.fn.name : node.fn.type === 'path' ? node.fn.name : 'the function';
  let fn = evaluate(node.fn, scope, rt);
  // A value with the name of a built-in function (a context entry `count`, an input `date`) hides the
  // function. In a call, the function is meant, so the built-in function is used.
  if (!(fn instanceof FeelFunction) && fn !== null && node.fn.type === 'name') fn = rt.builtin(node.fn.name) ?? fn;
  const args = node.args.map((a) => evaluate(a, scope, rt));
  if (!(fn instanceof FeelFunction)) {
    if (fn !== null) rt.warn('NOT_A_FUNCTION', `"${fnName}" is not a function, it is ${describe(fn)}.`, node.fn);
    return null;
  }
  let positional = args;
  if (node.names) {
    const signatures = (fn as FeelFunction & { signatures?: string[][] }).signatures ?? [fn.parameters];
    const names = node.names;
    const sig = signatures.find((s) => names.every((n) => s.includes(n) || s.includes(n + '...')));
    if (!sig) {
      const known = signatures.map((s) => `(${s.join(', ')})`).join(' or ');
      return rt.warn('BAD_ARGUMENT', `"${fnName}" has no parameter with one of these names: ${names.join(', ')}. Its parameters are ${known}.`, node);
    }
    // A parameter at the end that the call does not name is left out, as in a call by position:
    // `floor(n: 1.5)` is `floor(1.5)`, not `floor(1.5, null)`.
    const places = names.map((n) => (sig.indexOf(n) >= 0 ? sig.indexOf(n) : sig.indexOf(n + '...')));
    positional = Array.from({ length: Math.max(...places) + 1 }, () => null);
    names.forEach((_n, i) => (positional[places[i]] = args[i]));
    (positional as FeelValue[] & { names?: string[] }).names = names;
  }
  const before = rt.span;
  rt.span = node;
  try {
    return fn.invoke(positional);
  } finally {
    rt.span = before;
  }
}

/** Runs `body` for each combination of the iterator values. Returns false when an iterator is not a list. */
function iterate(
  iterators: Iterator[],
  index: number,
  scope: Scope,
  rt: Runtime,
  extra: Record<string, FeelValue>,
  body: (scope: Scope) => boolean,
): boolean {
  let stopped = false;
  const step = (i: number, s: Scope): boolean => {
    if (i === iterators.length) {
      if (!body(s)) stopped = true;
      return true;
    }
    const it = iterators[i];
    let values: FeelValue[];
    const first = evaluate(it.in, s, rt);
    if (it.to) {
      const last = evaluate(it.to, s, rt);
      if (first instanceof FeelDate && last instanceof FeelDate) {
        const from = daysFromCivil(first.year, first.month, first.day);
        const to = daysFromCivil(last.year, last.month, last.day);
        if (Math.abs(to - from) > 1_000_000) {
          rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', it.in);
          return false;
        }
        const days: FeelValue[] = [];
        for (let n = from; from <= to ? n <= to : n >= to; n += from <= to ? 1 : -1) {
          const c = civilFromDays(n);
          days.push(new FeelDate(c.year, c.month, c.day));
        }
        for (const v of days) {
          if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
          if (stopped) return true;
        }
        return true;
      }
      // Whole numbers that JavaScript can count with: beyond 2^53, n + 1 is n again and the loop would never end.
      if (typeof first !== 'number' || typeof last !== 'number' || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)) {
        rt.warn('BAD_ITERATION', `A range in a loop needs two whole numbers, but got ${describe(first)} and ${describe(last)}.`, it.in);
        return false;
      }
      if (Math.abs(last - first) > 1_000_000) {
        rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', it.in);
        return false;
      }
      values = [];
      if (first <= last) for (let n = first; n <= last; n++) values.push(n);
      else for (let n = first; n >= last; n--) values.push(n);
    } else if (Array.isArray(first)) values = first;
    else if (first instanceof FeelRange && typeof first.low === 'number' && typeof first.high === 'number') {
      if (!Number.isSafeInteger(Math.floor(first.low)) || !Number.isSafeInteger(Math.ceil(first.high))) {
        rt.warn('BAD_ITERATION', `A range in a loop needs numbers that are not larger than 9007199254740991, but got ${describe(first.low)} and ${describe(first.high)}.`, it.in);
        return false;
      }
      if (first.high - first.low > 1_000_000) {
        rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', it.in);
        return false;
      }
      if (first.low > first.high) {
        rt.warn('BAD_ITERATION', `The range ${first} starts after its end, so a loop cannot go through it.`, it.in);
        return false;
      }
      values = [];
      for (let n = first.lowInclusive ? first.low : first.low + 1; first.highInclusive ? n <= first.high : n < first.high; n++) values.push(n);
    } else if (first instanceof FeelRange) {
      rt.warn('BAD_ITERATION', `A loop can go through a range of whole numbers only, but the range is ${first}.`, it.in);
      return false;
    } else if (first === null) {
      rt.warn('BAD_ITERATION', `"${it.name}" cannot go through the list, because the list is null.`, it.in);
      return false;
    } else values = [first];
    for (const v of values) {
      if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
      if (stopped) return true;
    }
    return true;
  };
  return step(index, new Scope(extra, scope));
}

function instanceOf(v: FeelValue, t: TypeNode, rt: Runtime, span: Span): boolean | null {
  const r = conformsTo(v, t, rt);
  if (r === null) return rt.warn('UNKNOWN_TYPE', `The type "${t.kind === 'named' ? t.name : t.kind}" is not known.`, span);
  return r;
}

// no prototype: `instance of constructor` names a type of the model
const TYPE_ALIASES: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  dateTime: 'date and time',
  dayTimeDuration: 'days and time duration',
  yearMonthDuration: 'years and months duration',
  'days and time duration': 'days and time duration',
  'years and months duration': 'years and months duration',
});

/** Is the value of this type? Null when the type name is not known. */
export function conformsTo(v: FeelValue, t: TypeNode, rt: Runtime): boolean | null {
  const kind = typeOf(v);
  switch (t.kind) {
    case 'named': {
      const name = TYPE_ALIASES[t.name] ?? t.name;
      if (name === 'Null') return v === null;
      if (name === 'Any') return v !== null;
      if (['number', 'string', 'boolean', 'date', 'time', 'date and time', 'days and time duration', 'years and months duration', 'context', 'list', 'function', 'range'].includes(name))
        return kind === name;
      if (name === 'duration') return kind === 'days and time duration' || kind === 'years and months duration';
      const check = rt.resolveType?.(name);
      return check ? check(v) : null;
    }
    case 'list':
      if (!Array.isArray(v)) return false;
      for (const item of v) {
        const r = conformsTo(item, t.of, rt);
        if (r !== true) return r;
      }
      return true;
    case 'range':
      if (!(v instanceof FeelRange)) return false;
      return conformsTo(v.low ?? v.high, t.of, rt);
    case 'context':
      if (!isContext(v)) return false;
      for (const f of t.fields) {
        if (!Object.prototype.hasOwnProperty.call(v, f.name)) return false;
        if (v[f.name] === null) continue;
        const r = conformsTo(v[f.name], f.type, rt);
        if (r !== true) return r;
      }
      return true;
    case 'function':
      return v instanceof FeelFunction;
  }
}

// ---------------------------------------------------------------- unary tests

function usesInput(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(usesInput);
  const n = node as Record<string, unknown>;
  if (n.type === 'name' && n.name === '?') return true;
  for (const key of Object.keys(n)) if (key !== 'start' && key !== 'end' && typeof n[key] === 'object' && usesInput(n[key])) return true;
  return false;
}

/** Does the value pass one of the tests? */
export function matchTests(tests: Node[], value: FeelValue, scope: Scope, rt: Runtime): boolean | null {
  let sawNull = false;
  for (const t of tests) {
    const r = matchTest(t, value, scope, rt);
    if (r === true) return true;
    if (r === null) sawNull = true;
  }
  return sawNull ? null : false;
}

function matchTest(test: Node, value: FeelValue, scope: Scope, rt: Runtime): boolean | null {
  if (test.type === 'any') return true;
  if (test.type === 'unaryTests') {
    const r = matchTests(test.tests, value, scope, rt);
    return test.negate ? (r === null ? null : !r) : r;
  }
  if (test.type === 'unaryCmp') {
    const limit = evaluate(test.expr, scope, rt);
    if (test.op === '=' || test.op === '!=') {
      const eq = feelEquals(value, limit);
      return eq === null ? null : test.op === '=' ? eq : !eq;
    }
    if (value === null || limit === null) return null;
    const c = feelCompare(value, limit);
    if (c === null) return rt.warn('BAD_COMPARE', `The test '${test.op} ${formatValue(limit)}' cannot be used on ${describe(value)}.`, test);
    return compareResult(test.op, c);
  }
  const inner = new Scope({ '?': value }, scope);
  const v = evaluate(test, inner, rt);
  if (usesInput(test)) {
    if (v === null || typeof v === 'boolean') return v;
    return rt.warn('BAD_TEST', `A test with '?' must give true or false, but it gives ${describe(v)}.`, test);
  }
  if (v instanceof FeelRange) {
    const r = rangeIncludes(v, value);
    if (r === null && value !== null && v.form !== 'null') rt.warn('BAD_COMPARE', `The range ${v} cannot be used on ${describe(value)}.`, test);
    return r;
  }
  if (Array.isArray(v)) {
    if (Array.isArray(value) && feelEquals(value, v) === true) return true;
    for (const item of v) {
      if (item instanceof FeelRange ? rangeIncludes(item, value) === true : feelEquals(value, item) === true) return true;
    }
    return false;
  }
  if (typeof v === 'boolean' && typeof value !== 'boolean' && value !== null) return v;
  const eq = feelEquals(value, v);
  if (eq === null) return rt.warn('BAD_COMPARE', `The test value ${describe(v)} cannot be compared with the input ${describe(value)}.`, test);
  return eq;
}

/** Evaluates a parsed unary tests node (from `parseUnaryTests`) against an input value. */
export function evaluateTests(node: Node, value: FeelValue, scope: Scope, rt: Runtime): boolean | null {
  return matchTest(node, value, scope, rt);
}
