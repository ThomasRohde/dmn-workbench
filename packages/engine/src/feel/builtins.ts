/**
 * The built-in FEEL functions.
 */
import type { Runtime } from './interp';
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
  civilFromDays,
  dateTimeFromLocalSeconds,
  daysFromCivil,
  feelCompare,
  feelEquals,
  formatValue,
  isContext,
  isValidDate,
  parseDate,
  parseDateTime,
  parseDuration,
  parseTime,
  rangeIncludes,
  roundNumber,
  typeOf,
  valueToString,
} from './values';

import { FeelDecimal, Num, RoundingMode, isNum as isNumber, numAbs, numAdd, numCompare, numIsInteger, numDivide, numModulo, numMultiply, numRound, numSubtract, numToNumber, parseNum } from './decimal';

export interface Builtin {
  /** One list of parameter names for each way to call the function. '...' at the end means "and more". */
  params: string[][];
  fn: (args: FeelValue[], rt: Runtime) => FeelValue;
}

type Fn = Builtin['fn'];

const isNum = (v: FeelValue): v is number => typeof v === 'number';
const isStr = (v: FeelValue): v is string => typeof v === 'string';
const isInt = (v: FeelValue): v is number => typeof v === 'number' && Number.isInteger(v);
const show = (v: FeelValue) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;

/** Reports a bad argument and gives null. */
function bad(rt: Runtime, name: string, message: string): null {
  return rt.warn('BAD_ARGUMENT', `${name}: ${message}`);
}

/** Wraps a function so that it reports a clear warning when an argument has the wrong type. */
function typed(name: string, kinds: (string | undefined)[], fn: Fn, min = kinds.length): Fn {
  return (a, rt) => {
    if (a.length < min) return bad(rt, name, `needs ${min} argument${min === 1 ? '' : 's'}, but got ${a.length}.`);
    for (let i = 0; i < kinds.length && i < a.length; i++) {
      const want = kinds[i];
      if (!want) continue;
      const v = a[i];
      if (v === null) {
        if (i < min) return null;
        continue;
      }
      let t = typeOf(v);
      // A list with one item counts as that item, and one item counts as a list of one.
      if (want !== 'list' && want !== 'any' && Array.isArray(v) && v.length === 1) {
        a = a.slice();
        a[i] = v[0];
        t = typeOf(a[i]);
      } else if (want === 'list' && t !== 'list') {
        a = a.slice();
        a[i] = [v];
        t = 'list';
      }
      // A position or a count with decimals loses the decimals.
      if (want === 'integer' && t === 'number' && !isInt(a[i])) {
        a = a.slice();
        a[i] = Math.trunc(numToNumber(a[i] as Num));
      }
      const x = a[i];
      const ok = want === 'integer' ? isInt(x) : want === 'date' ? t === 'date' || t === 'date and time' : want === 'any' ? true : t === want;
      if (!ok) return bad(rt, name, `argument ${i + 1} must be ${want === 'integer' ? 'a whole number' : `of type ${want}`}, but it is ${show(v)}.`);
    }
    // Functions that work in binary get ordinary numbers.
    // A parameter that is a number goes to binary arithmetic and gets an ordinary number. A value that is only
    // compared or passed on (the item to find, the item to insert) keeps all its digits.
    const plain = a.map((v, i) => (v instanceof FeelDecimal && kinds[i] === 'number' ? v.toNumber() : v));
    // An exact number can be larger or smaller than a binary number can hold. Then there is no honest result.
    for (let i = 0; i < plain.length; i++) {
      const p = plain[i];
      if (a[i] instanceof FeelDecimal && typeof p === 'number' && (!Number.isFinite(p) || p === 0))
        return bad(rt, name, `argument ${i + 1} (${show(a[i])}) is too large or too small for this function.`);
    }
    return fn(plain, rt);
  };
}

/** Functions like sum(1, 2, 3) and sum([1, 2, 3]) take the list in both ways. */
const listArg = (a: FeelValue[]): FeelValue[] => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a);

function numbers(name: string, a: FeelValue[], rt: Runtime): Num[] | null {
  const list = listArg(a);
  for (const v of list) {
    if (!isNumber(v)) {
      if (v !== null) bad(rt, name, `all items must be numbers, but one is ${show(v)}.`);
      else bad(rt, name, 'one item of the list is null.');
      return null;
    }
  }
  return list as Num[];
}

/** Adds or multiplies a list exactly. Null when a step has no valid result. */
function fold(list: Num[], start: Num, step: (a: Num, b: Num) => Num | null): Num | null {
  let total: Num | null = start;
  for (const n of list) {
    if (total === null) return null;
    total = step(total, n);
  }
  return total;
}

const rounding = (name: string, mode: RoundingMode, scaleOptional: boolean): Builtin => ({
  params: [['n', 'scale']],
  fn: (a, rt) => {
    const n = a[0] ?? null;
    const scale = a[1] ?? null;
    if (n === null || (scale === null && !scaleOptional)) return a.length < (scaleOptional ? 1 : 2) ? bad(rt, name, `needs ${scaleOptional ? 1 : 2} argument${scaleOptional ? '' : 's'}, but got ${a.length}.`) : null;
    // A scale that is given and is null gives null. A scale that is left out is 0.
    if (a.length >= 2 && scale === null) return null;
    if (!isNumber(n)) return bad(rt, name, `argument 1 must be of type number, but it is ${show(n)}.`);
    if (scale !== null && (!isNumber(scale) || numToNumber(scale) < -6111 || numToNumber(scale) > 6176)) return bad(rt, name, `argument 2 must be a whole number between -6111 and 6176, but it is ${show(scale)}.`);
    return numRound(n, scale === null ? 0 : Math.trunc(numToNumber(scale)), mode);
  },
});

function toRegExp(rt: Runtime, name: string, pattern: string, flags: FeelValue, global: boolean): RegExp | null {
  let f = global ? 'gu' : 'u';
  let free = false;
  if (isStr(flags)) {
    for (const c of flags) {
      if (c === 'i' || c === 's' || c === 'm') f += c;
      else if (c === 'x') free = true;
      else if (c !== 'q') return bad(rt, name, `the flag "${c}" is not known. Use i, s, m or x.`);
    }
  }
  const p = isStr(flags) && flags.includes('q') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : fromXPath(pattern, free);
  if (p === null) return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
  try {
    return new RegExp(p, f);
  } catch {
    try {
      return new RegExp(p, f.replace('u', ''));
    } catch (e) {
      return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
    }
  }
}

/** The Unicode blocks that a pattern can name with \p{IsName}. JavaScript does not know blocks. */
const BLOCKS: Record<string, string> = {
  BasicLatin: '\\u0000-\\u007F',
  'Latin-1Supplement': '\\u0080-\\u00FF',
  'LatinExtended-A': '\\u0100-\\u017F',
  'LatinExtended-B': '\\u0180-\\u024F',
  IPAExtensions: '\\u0250-\\u02AF',
  Greek: '\\u0370-\\u03FF',
  GreekandCoptic: '\\u0370-\\u03FF',
  Cyrillic: '\\u0400-\\u04FF',
  Armenian: '\\u0530-\\u058F',
  Hebrew: '\\u0590-\\u05FF',
  Arabic: '\\u0600-\\u06FF',
  Devanagari: '\\u0900-\\u097F',
  Thai: '\\u0E00-\\u0E7F',
  GeneralPunctuation: '\\u2000-\\u206F',
  CurrencySymbols: '\\u20A0-\\u20CF',
  Hiragana: '\\u3040-\\u309F',
  Katakana: '\\u30A0-\\u30FF',
  CJKUnifiedIdeographs: '\\u4E00-\\u9FFF',
};

/**
 * Turns a pattern in the XPath dialect (the one FEEL uses) into a JavaScript pattern. Null when the
 * pattern is not valid. The differences that matter: with the flag x, spaces count inside [ ] only;
 * a class can take a class away (`[A-Z-[OI]]`); `\p{IsBasicLatin}` names a block; and a reference
 * such as `\2` must point to a group that is closed, and cannot be used inside [ ].
 */
function fromXPath(pattern: string, free: boolean): string | null {
  const s = Array.from(pattern);
  let i = 0;
  let out = '';
  const open: number[] = [];
  let groups = 0;
  const closed = new Set<number>();
  const digit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
  // An escape, from the '\' at position i. Leaves i after it. `inClass` tells if it is inside [ ].
  const escape = (inClass: boolean): string | null => {
    if (free && !inClass) while (s[i + 1] !== undefined && /\s/.test(s[i + 1])) s.splice(i + 1, 1);
    const c = s[i + 1];
    if (c === undefined) return null;
    if (digit(c)) {
      if (inClass || c === '0') return null;
      let n = Number(c);
      i += 2;
      while (digit(s[i]) && closed.has(n * 10 + Number(s[i]))) n = n * 10 + Number(s[i++]);
      return closed.has(n) ? `(?:\\${n})` : null;
    }
    if (c === 'p' || c === 'P') {
      if (s[i + 2] !== '{') return null;
      const end = s.indexOf('}', i);
      if (end < 0) return null;
      let prop = s.slice(i + 3, end).join('');
      if (free) prop = prop.replace(/\s+/g, '');
      if (/\s/.test(prop)) return null;
      i = end + 1;
      if (prop.startsWith('Is')) {
        const block = BLOCKS[prop.slice(2)];
        if (!block) return null;
        if (inClass) return c === 'p' ? block : null;
        return `[${c === 'P' ? '^' : ''}${block}]`;
      }
      return `\\${c}{${prop}}`;
    }
    i += 2;
    const nameChars = c === 'i' || c === 'I' ? '\\p{L}_:' : '\\p{L}\\p{N}._:\\-';
    if (c === 'i' || c === 'c') return inClass ? nameChars : `[${nameChars}]`;
    if (c === 'I' || c === 'C') return inClass ? null : `[^${nameChars}]`;
    if (c === '-') return inClass ? '\\-' : '-';
    return '\\' + c;
  };
  // A class, from the '[' at position i. Leaves i after the ']'.
  const charClass = (): string | null => {
    i++;
    let body = '';
    if (s[i] === '^') {
      body = '^';
      i++;
    }
    for (;;) {
      const c = s[i];
      if (c === undefined) return null;
      if (c === ']') {
        i++;
        return `[${body}]`;
      }
      if (c === '-' && s[i + 1] === '[') {
        i++;
        const away = charClass();
        if (away === null || s[i] !== ']') return null;
        i++;
        return `(?:(?!${away})[${body}])`;
      }
      if (c === '\\') {
        const e = escape(true);
        if (e === null) return null;
        body += e;
      } else {
        body += c === '[' ? '\\[' : c;
        i++;
      }
    }
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const e = escape(false);
      if (e === null) return null;
      out += e;
    } else if (c === '[') {
      const k = charClass();
      if (k === null) return null;
      out += k;
    } else if (c === '(') {
      open.push(s[i + 1] === '?' ? 0 : ++groups);
      out += c;
      i++;
    } else if (c === ')') {
      const g = open.pop();
      if (g) closed.add(g);
      out += c;
      i++;
    } else if (free && /\s/.test(c)) {
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const chars = (s: string) => Array.from(s);

function toDate(v: FeelValue): FeelDate | null {
  if (v instanceof FeelDate) return v;
  if (v instanceof FeelDateTime) return new FeelDate(v.year, v.month, v.day);
  return null;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekday = (d: FeelDate | FeelDateTime) => ((((daysFromCivil(d.year, d.month, d.day) + 3) % 7) + 7) % 7) + 1;
const dayOfYear = (d: FeelDate | FeelDateTime) => daysFromCivil(d.year, d.month, d.day) - daysFromCivil(d.year, 1, 1) + 1;

function weekOfYear(d: FeelDate | FeelDateTime): number {
  // ISO 8601: week 1 is the week with the first Thursday of the year.
  const days = daysFromCivil(d.year, d.month, d.day);
  const thursday = days - (weekday(d) - 1) + 3;
  const y = civilFromDays(thursday).year;
  return Math.floor((thursday - daysFromCivil(y, 1, 1)) / 7) + 1;
}

// ---------------------------------------------------------------- ranges

type Cmp = (a: FeelValue, b: FeelValue) => number | null;
const R = (v: FeelValue): v is FeelRange => v instanceof FeelRange;

function rangeFn(name: string, fn: (a: FeelValue, b: FeelValue, lt: (x: FeelValue, y: FeelValue) => boolean, eq: (x: FeelValue, y: FeelValue) => boolean) => boolean | undefined): Builtin {
  return {
    params: [['a', 'b'], ['point', 'range'], ['range', 'point'], ['range1', 'range2'], ['point1', 'point2']],
    fn: (a, rt) => {
      if (a.length < 2 || a[0] === null || a[1] === null) return null;
      class Incomparable extends Error {}
      const cmp: Cmp = (x, y) => {
        const c = feelCompare(x, y);
        if (c === null) throw new Incomparable();
        return c;
      };
      try {
        const r = fn(a[0], a[1], (x, y) => cmp(x, y)! < 0, (x, y) => cmp(x, y) === 0);
        if (r === undefined) return bad(rt, name, `cannot be used on ${show(a[0])} and ${show(a[1])}.`);
        return r;
      } catch (e) {
        if (e instanceof Incomparable) return bad(rt, name, `cannot compare ${show(a[0])} with ${show(a[1])}.`);
        throw e;
      }
    },
  };
}

const before = (a: FeelValue, b: FeelValue, lt: (x: FeelValue, y: FeelValue) => boolean, eq: (x: FeelValue, y: FeelValue) => boolean): boolean => {
  if (R(a) && R(b)) return lt(a.high, b.low) || (eq(a.high, b.low) && (!a.highInclusive || !b.lowInclusive));
  if (R(a)) return lt(a.high, b) || (eq(a.high, b) && !a.highInclusive);
  if (R(b)) return lt(a, b.low) || (eq(a, b.low) && !b.lowInclusive);
  return lt(a, b);
};

type RangeTest = Parameters<typeof rangeFn>[1];
const flip = (fn: RangeTest): RangeTest => (a, b, lt, eq) => fn(b, a, lt, eq);

const meets: RangeTest = (a, b, _lt, eq) => (R(a) && R(b) ? a.highInclusive && b.lowInclusive && eq(a.high, b.low) : undefined);
const overlapsBefore: RangeTest = (a, b, lt, eq) =>
  R(a) && R(b)
    ? (lt(a.low, b.low) || (eq(a.low, b.low) && a.lowInclusive && !b.lowInclusive)) &&
      (lt(b.low, a.high) || (eq(a.high, b.low) && a.highInclusive && b.lowInclusive)) &&
      (lt(a.high, b.high) || (eq(a.high, b.high) && (!a.highInclusive || b.highInclusive)))
    : undefined;
const finishes: RangeTest = (a, b, lt, eq) => {
  if (!R(b)) return undefined;
  if (!R(a)) return b.highInclusive && eq(a, b.high);
  return a.highInclusive === b.highInclusive && eq(a.high, b.high) && (lt(b.low, a.low) || (eq(a.low, b.low) && (!a.lowInclusive || b.lowInclusive)));
};
const includes: RangeTest = (a, b, lt, eq) => {
  if (!R(a)) return undefined;
  if (!R(b)) return rangeIncludes(a, b) === true;
  return (
    (lt(a.low, b.low) || (eq(a.low, b.low) && (a.lowInclusive || !b.lowInclusive))) &&
    (lt(b.high, a.high) || (eq(a.high, b.high) && (a.highInclusive || !b.highInclusive)))
  );
};
const starts: RangeTest = (a, b, lt, eq) => {
  if (!R(b)) return undefined;
  if (!R(a)) return b.lowInclusive && eq(a, b.low);
  return a.lowInclusive === b.lowInclusive && eq(a.low, b.low) && (lt(a.high, b.high) || (eq(a.high, b.high) && (!a.highInclusive || b.highInclusive)));
};

// ---------------------------------------------------------------- the table

const B: Record<string, Builtin> = {
  // ---- conversion
  date: {
    params: [['from'], ['year', 'month', 'day']],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isInt(a[2]) || !isValidDate(a[0], a[1], a[2]) || Math.abs(a[0]) > 999999999)
          return bad(rt, 'date', `${a.map((x) => formatValue(x)).join(', ')} is not a valid year, month and day.`);
        return new FeelDate(a[0], a[1], a[2]);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDate(v) ?? bad(rt, 'date', `"${v}" is not a valid date. Write it as "2026-01-31".`);
      return toDate(v) ?? bad(rt, 'date', `cannot make a date from ${show(v)}.`);
    },
  },
  time: {
    params: [['from'], ['hour', 'minute', 'second', 'offset']],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        const off = a[3] ?? null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isNum(a[2]) || a[0] < 0 || a[0] > 23 || a[1] < 0 || a[1] > 59 || a[2] < 0 || a[2] >= 60 || (off !== null && !(off instanceof FeelDTDuration)))
          return bad(rt, 'time', `${a.map((x) => formatValue(x)).join(', ')} is not a valid hour, minute, second and offset.`);
        return new FeelTime(a[0], a[1], a[2], off ? off.seconds : null);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseTime(v) ?? bad(rt, 'time', `"${v}" is not a valid time. Write it as "13:45:00".`);
      if (v instanceof FeelTime) return v;
      if (v instanceof FeelDateTime) return new FeelTime(v.hour, v.minute, v.second, v.offset, v.zone);
      if (v instanceof FeelDate) return new FeelTime(0, 0, 0, 0);
      return bad(rt, 'time', `cannot make a time from ${show(v)}.`);
    },
  },
  'date and time': {
    params: [['from'], ['date', 'time']],
    fn: (a, rt) => {
      if (a.length >= 2) {
        const d = toDate(a[0]);
        const t = a[1];
        if (a[0] === null || t === null) return null;
        if (!d || !(t instanceof FeelTime)) return bad(rt, 'date and time', `needs a date and a time, but got ${show(a[0])} and ${show(t)}.`);
        return new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDateTime(v) ?? bad(rt, 'date and time', `"${v}" is not a valid date and time. Write it as "2026-01-31T13:45:00".`);
      if (v instanceof FeelDateTime) return v;
      if (v instanceof FeelDate) return new FeelDateTime(v.year, v.month, v.day);
      return bad(rt, 'date and time', `cannot make a date and time from ${show(v)}.`);
    },
  },
  duration: {
    params: [['from']],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (v instanceof FeelYMDuration || v instanceof FeelDTDuration) return v;
      if (!isStr(v)) return bad(rt, 'duration', `needs a text such as "P1D" or "P2Y6M", but got ${show(v)}.`);
      return parseDuration(v) ?? bad(rt, 'duration', `"${v}" is not a valid duration. Write it as "P1DT2H" (days and time) or "P2Y6M" (years and months).`);
    },
  },
  'years and months duration': {
    params: [['from', 'to']],
    fn: typed('years and months duration', ['date', 'date'], (a) => {
      const from = a[0] as FeelDate;
      const to = a[1] as FeelDate;
      // Only the dates count: the time of day of a date and time is not used.
      let months = (to.year - from.year) * 12 + (to.month - from.month);
      const cmp = to.day - from.day;
      if (months > 0 && cmp < 0) months--;
      else if (months < 0 && cmp > 0) months++;
      return new FeelYMDuration(months);
    }),
  },
  number: {
    params: [['from', 'grouping separator', 'decimal separator']],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      const group = a[1] ?? null;
      const dec = a[2] ?? null;
      if (group !== null && (!isStr(group) || !['', ' ', ',', '.'].includes(group))) return bad(rt, 'number', `the grouping separator must be a space, a comma or a period, but it is ${show(group)}.`);
      if (dec !== null && (!isStr(dec) || !['.', ','].includes(dec))) return bad(rt, 'number', `the decimal separator must be a period or a comma, but it is ${show(dec)}.`);
      if (group !== null && group === dec) return bad(rt, 'number', 'the grouping separator and the decimal separator must be different.');
      if (isNumber(v)) return v;
      if (!isStr(v)) return bad(rt, 'number', `cannot make a number from ${show(v)}.`);
      let s = v.trim();
      if (isStr(group) && group !== '') s = s.split(group).join('');
      if (isStr(dec) && dec !== '.') s = s.replace(dec, '.');
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return bad(rt, 'number', `"${v}" is not a number.`);
      return parseNum(s);
    },
  },
  string: { params: [['from']], fn: (a) => (a[0] === null || a[0] === undefined ? null : valueToString(a[0])) },
  context: {
    params: [['entries']],
    fn: (a, rt) => {
      const list = a[0];
      if (list === null || list === undefined) return null;
      const out: FeelContext = {};
      for (const e of Array.isArray(list) ? list : [list]) {
        if (!isContext(e) || !isStr(e.key) || !('value' in e)) return bad(rt, 'context', 'each entry must be a context with "key" and "value".');
        if (Object.prototype.hasOwnProperty.call(out, e.key)) return bad(rt, 'context', `the key "${e.key}" is there two times.`);
        out[e.key] = e.value;
      }
      return out;
    },
  },

  // ---- boolean
  not: { params: [['negand']], fn: (a) => (typeof a[0] === 'boolean' ? !a[0] : null) },

  // ---- string
  substring: {
    params: [['string', 'start position', 'length']],
    fn: typed(
      'substring',
      ['string', 'integer', 'integer'],
      (a, rt) => {
        const c = chars(a[0] as string);
        const start = a[1] as number;
        if (start === 0) return bad(rt, 'substring', 'the start position cannot be 0. Positions start at 1.');
        const from = start > 0 ? start - 1 : Math.max(0, c.length + start);
        const len = a[2] ?? null;
        if (isNum(len) && len < 0) return bad(rt, 'substring', 'the length cannot be negative.');
        return c.slice(from, len === null ? undefined : from + (len as number)).join('');
      },
      2,
    ),
  },
  'string length': { params: [['string']], fn: typed('string length', ['string'], (a) => chars(a[0] as string).length) },
  'upper case': { params: [['string']], fn: typed('upper case', ['string'], (a) => (a[0] as string).toUpperCase()) },
  'lower case': { params: [['string']], fn: typed('lower case', ['string'], (a) => (a[0] as string).toLowerCase()) },
  'substring before': {
    params: [['string', 'match']],
    fn: typed('substring before', ['string', 'string'], (a) => {
      const i = (a[0] as string).indexOf(a[1] as string);
      return i < 0 ? '' : (a[0] as string).slice(0, i);
    }),
  },
  'substring after': {
    params: [['string', 'match']],
    fn: typed('substring after', ['string', 'string'], (a) => {
      const i = (a[0] as string).indexOf(a[1] as string);
      return i < 0 ? '' : (a[0] as string).slice(i + (a[1] as string).length);
    }),
  },
  replace: {
    params: [['input', 'pattern', 'replacement', 'flags']],
    fn: typed(
      'replace',
      ['string', 'string', 'string', 'string'],
      (a, rt) => {
        const re = toRegExp(rt, 'replace', a[1] as string, a[3] ?? null, true);
        // XPath writes the whole match as $0, JavaScript as $&.
        return re ? (a[0] as string).replace(re, (a[2] as string).replace(/\$0/g, '$$&')) : null;
      },
      3,
    ),
  },
  contains: { params: [['string', 'match']], fn: typed('contains', ['string', 'string'], (a) => (a[0] as string).includes(a[1] as string)) },
  'starts with': { params: [['string', 'match']], fn: typed('starts with', ['string', 'string'], (a) => (a[0] as string).startsWith(a[1] as string)) },
  'ends with': { params: [['string', 'match']], fn: typed('ends with', ['string', 'string'], (a) => (a[0] as string).endsWith(a[1] as string)) },
  matches: {
    params: [['input', 'pattern', 'flags']],
    fn: typed(
      'matches',
      ['string', 'string', 'string'],
      (a, rt) => {
        const re = toRegExp(rt, 'matches', a[1] as string, a[2] ?? null, false);
        return re ? re.test(a[0] as string) : null;
      },
      2,
    ),
  },
  split: {
    params: [['string', 'delimiter']],
    fn: typed('split', ['string', 'string'], (a, rt) => {
      const re = toRegExp(rt, 'split', a[1] as string, null, true);
      return re ? (a[0] as string).split(re) : null;
    }),
  },
  'string join': {
    params: [['list', 'delimiter']],
    fn: typed(
      'string join',
      ['list', 'string', 'string', 'string'],
      (a, rt) => {
        const items = (a[0] as FeelValue[]).filter((x) => x !== null);
        if (!items.every(isStr)) return bad(rt, 'string join', 'all items of the list must be text.');
        return ((a[2] as string) ?? '') + items.join((a[1] as string) ?? '') + ((a[3] as string) ?? '');
      },
      1,
    ),
  },

  // ---- list
  'list contains': {
    params: [['list', 'element']],
    fn: typed('list contains', ['list', 'any'], (a) => (a[0] as FeelValue[]).some((x) => feelEquals(x, a[1] ?? null) === true), 1),
  },
  count: { params: [['list']], fn: typed('count', ['list'], (a) => (a[0] as FeelValue[]).length) },
  min: { params: [['list'], ['c1', 'cs...']], fn: (a, rt) => extreme('min', a, rt, -1) },
  max: { params: [['list'], ['c1', 'cs...']], fn: (a, rt) => extreme('max', a, rt, 1) },
  sum: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      const n = numbers('sum', a, rt);
      return n === null || n.length === 0 ? null : fold(n, 0, numAdd);
    },
  },
  mean: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      const n = numbers('mean', a, rt);
      if (n === null || n.length === 0) return null;
      const total = fold(n, 0, numAdd);
      return total === null ? null : numDivide(total, n.length);
    },
  },
  product: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      const n = numbers('product', a, rt);
      return n === null || n.length === 0 ? null : fold(n, 1, numMultiply);
    },
  },
  median: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      const exact = numbers('median', a, rt);
      if (exact === null || exact.length === 0) return null;
      // On the exact values: the middle one, or half of the sum of the two in the middle.
      const s = [...exact].sort(numCompare);
      const mid = s.length >> 1;
      if (s.length % 2) return s[mid];
      const sum = numAdd(s[mid - 1], s[mid]);
      return sum === null ? null : numDivide(sum, 2);
    },
  },
  stddev: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      const exact = numbers('stddev', a, rt);
      if (exact === null) return null;
      if (exact.length < 2) return bad(rt, 'stddev', 'needs two numbers or more.');
      // The mean and the squared distances are calculated on the exact values. Only the square root at the end is binary.
      const total = fold(exact, 0, numAdd);
      const mean = total === null ? null : numDivide(total, exact.length);
      if (mean === null) return null;
      let squares: Num | null = 0;
      const distances: number[] = [];
      for (const x of exact) {
        const d = numSubtract(x, mean);
        if (d !== null) distances.push(Math.abs(numToNumber(d)));
        const sq = d === null ? null : numMultiply(d, d);
        squares = squares === null || sq === null ? null : numAdd(squares, sq);
      }
      const variance = squares === null ? null : numDivide(squares, exact.length - 1);
      const v = variance === null ? NaN : numToNumber(variance);
      if (v > 1e-280 && v < 1e280) return roundNumber(Math.sqrt(v));
      // The squares do not fit a binary number, but the result may: calculate with the distances divided by the largest one.
      const largest = Math.max(...distances);
      if (distances.length !== exact.length || !Number.isFinite(largest)) return bad(rt, 'stddev', 'the numbers are too large or too small for this function.');
      if (largest === 0) return exact.every((x) => numCompare(x, mean) === 0) ? 0 : bad(rt, 'stddev', 'the numbers are too large or too small for this function.');
      const scaled = distances.reduce((sum, d) => sum + (d / largest) * (d / largest), 0);
      const result = largest * Math.sqrt(scaled / (exact.length - 1));
      return Number.isFinite(result) ? roundNumber(result) : bad(rt, 'stddev', 'the result is too large for a number.');
    },
  },
  mode: {
    params: [['list'], ['n1', 'ns...']],
    fn: (a, rt) => {
      if (a.length === 0) return bad(rt, 'mode', 'needs a list or one or more numbers.');
      const exact = numbers('mode', a, rt);
      if (exact === null) return null;
      // Counted on the exact values: two numbers that differ only after the 16th digit are two numbers.
      const sorted = [...exact].sort(numCompare);
      const groups: { value: Num; count: number }[] = [];
      for (const x of sorted) {
        const last = groups[groups.length - 1];
        if (last && numCompare(last.value, x) === 0) last.count++;
        else groups.push({ value: x, count: 1 });
      }
      const top = Math.max(0, ...groups.map((g) => g.count));
      return groups.filter((g) => g.count === top).map((g) => g.value);
    },
  },
  all: { params: [['list'], ['b1', 'bs...']], fn: (a, rt) => (a.length === 0 ? bad(rt, 'all', 'needs a list or one or more values.') : allAny(listArg(a), true)) },
  any: { params: [['list'], ['b1', 'bs...']], fn: (a, rt) => (a.length === 0 ? bad(rt, 'any', 'needs a list or one or more values.') : allAny(listArg(a), false)) },
  sublist: {
    params: [['list', 'start position', 'length']],
    fn: typed(
      'sublist',
      ['list', 'integer', 'integer'],
      (a, rt) => {
        const list = a[0] as FeelValue[];
        const start = a[1] as number;
        if (start === 0 || Math.abs(start) > list.length) return bad(rt, 'sublist', `the start position ${start} is outside the list (${list.length} items).`);
        const from = start > 0 ? start - 1 : list.length + start;
        const len = a[2] ?? null;
        return list.slice(from, len === null ? undefined : from + (len as number));
      },
      2,
    ),
  },
  append: { params: [['list', 'item...']], fn: (a) => (a[0] === null ? null : [...(Array.isArray(a[0]) ? a[0] : [a[0]]), ...a.slice(1)]) },
  concatenate: {
    params: [['list...']],
    fn: (a) => {
      const out: FeelValue[] = [];
      for (const l of a) {
        if (l === null) return null;
        if (Array.isArray(l)) out.push(...l);
        else out.push(l);
      }
      return out;
    },
  },
  'insert before': {
    params: [['list', 'position', 'newItem']],
    fn: typed('insert before', ['list', 'integer', 'any'], (a, rt) => {
      const list = a[0] as FeelValue[];
      const pos = a[1] as number;
      if (pos === 0 || Math.abs(pos) > list.length) return bad(rt, 'insert before', `the position ${pos} is outside the list (${list.length} items).`);
      const i = pos > 0 ? pos - 1 : list.length + pos;
      return [...list.slice(0, i), a[2] ?? null, ...list.slice(i)];
    }, 2),
  },
  remove: {
    params: [['list', 'position']],
    fn: typed('remove', ['list', 'integer'], (a, rt) => {
      const list = a[0] as FeelValue[];
      const pos = a[1] as number;
      if (pos === 0 || Math.abs(pos) > list.length) return bad(rt, 'remove', `the position ${pos} is outside the list (${list.length} items).`);
      const i = pos > 0 ? pos - 1 : list.length + pos;
      return [...list.slice(0, i), ...list.slice(i + 1)];
    }),
  },
  'list replace': {
    params: [['list', 'position', 'newItem'], ['list', 'match', 'newItem']],
    fn: (a, rt) => {
      const first = a[0] ?? null;
      const where = a[1] ?? null;
      if (first === null || where === null) return null;
      // One item counts as a list of one.
      const list = Array.isArray(first) ? first : [first];
      if (where instanceof FeelFunction) {
        if (where.parameters.length !== 2) return bad(rt, 'list replace', `the match function must have 2 parameters (the item and the new item), but it has ${where.parameters.length}.`);
        const out: FeelValue[] = [];
        for (const item of list) {
          const hit = where.invoke([item, a[2] ?? null]);
          if (typeof hit !== 'boolean') return bad(rt, 'list replace', `the match function must give true or false, but it gave ${show(hit)}.`);
          out.push(hit ? a[2] ?? null : item);
        }
        return out;
      }
      if (!isNumber(where)) return bad(rt, 'list replace', `the position must be a number or a function, but it is ${show(where)}.`);
      const at = Math.trunc(numToNumber(where));
      if (at === 0 || Math.abs(at) > list.length) return bad(rt, 'list replace', `the position ${formatValue(where)} is outside the list (${list.length} items).`);
      const i = at > 0 ? at - 1 : list.length + at;
      return list.map((item, n) => (n === i ? a[2] ?? null : item));
    },
  },
  reverse: { params: [['list']], fn: typed('reverse', ['list'], (a) => [...(a[0] as FeelValue[])].reverse()) },
  'index of': {
    params: [['list', 'match']],
    fn: typed('index of', ['list', 'any'], (a) => {
      const out: number[] = [];
      (a[0] as FeelValue[]).forEach((x, i) => {
        if (feelEquals(x, a[1] ?? null) === true) out.push(i + 1);
      });
      return out;
    }, 1),
  },
  union: { params: [['list...']], fn: (a) => (a.some((l) => l === null) ? null : distinct(a.flatMap((l) => (Array.isArray(l) ? l : [l])))) },
  'distinct values': { params: [['list']], fn: typed('distinct values', ['list'], (a) => distinct(a[0] as FeelValue[])) },
  flatten: {
    params: [['list']],
    fn: typed('flatten', ['list'], (a) => {
      const out: FeelValue[] = [];
      const walk = (l: FeelValue[]) => l.forEach((x) => (Array.isArray(x) ? walk(x) : out.push(x)));
      walk(a[0] as FeelValue[]);
      return out;
    }),
  },
  sort: {
    params: [['list', 'precedes']],
    fn: typed(
      'sort',
      ['list', 'function'],
      (a, rt) => {
        const list = [...(a[0] as FeelValue[])];
        const precedes = a[1] as FeelFunction | null | undefined;
        let failed = false;
        list.sort((x, y) => {
          if (precedes) return precedes.invoke([x, y]) === true ? -1 : precedes.invoke([y, x]) === true ? 1 : 0;
          const c = feelCompare(x, y);
          if (c === null) failed = true;
          return c ?? 0;
        });
        return failed ? bad(rt, 'sort', 'the items of the list cannot be compared with each other.') : list;
      },
      1,
    ),
  },

  // ---- numbers
  decimal: rounding('decimal', 'even', false),
  floor: rounding('floor', 'floor', true),
  ceiling: rounding('ceiling', 'ceiling', true),
  'round up': rounding('round up', 'up', true),
  'round down': rounding('round down', 'down', true),
  'round half up': rounding('round half up', 'halfUp', true),
  'round half down': rounding('round half down', 'halfDown', true),
  abs: {
    params: [['n']],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isNumber(v)) return numAbs(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(Math.abs(v.months));
      if (v instanceof FeelDTDuration) return new FeelDTDuration(Math.abs(v.seconds));
      return bad(rt, 'abs', `needs a number or a duration, but got ${show(v)}.`);
    },
  },
  modulo: {
    params: [['dividend', 'divisor']],
    fn: (a, rt) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (x === null || y === null) return null;
      if (!isNumber(x) || !isNumber(y)) return bad(rt, 'modulo', `needs two numbers, but got ${show(x)} and ${show(y)}.`);
      const r = numModulo(x, y);
      return r === null ? bad(rt, 'modulo', 'the divisor cannot be 0.') : r;
    },
  },
  sqrt: {
    params: [['number']],
    fn: typed('sqrt', ['number'], (a, rt) => ((a[0] as number) < 0 ? bad(rt, 'sqrt', 'the number cannot be negative.') : roundNumber(Math.sqrt(a[0] as number)))),
  },
  log: {
    params: [['number']],
    fn: typed('log', ['number'], (a, rt) => ((a[0] as number) <= 0 ? bad(rt, 'log', 'the number must be more than 0.') : roundNumber(Math.log(a[0] as number)))),
  },
  exp: {
    params: [['number']],
    // Math.exp gives Infinity beyond about exp(709.78): not a number of FEEL (and not of JSON), so no value
    fn: typed('exp', ['number'], (a, rt) => {
      const v = Math.exp(a[0] as number);
      return Number.isFinite(v) ? roundNumber(v) : bad(rt, 'exp', 'the result is too large for a number.');
    }),
  },
  odd: { params: [['number']], fn: (a, rt) => parity('odd', a, rt, 1) },
  even: { params: [['number']], fn: (a, rt) => parity('even', a, rt, 0) },

  // ---- date and time
  now: {
    params: [[]],
    fn: (_a, rt) => {
      const offset = rt.nowOffset ?? 0;
      return dateTimeFromLocalSeconds(Math.floor(rt.now().getTime() / 1000) + offset, offset, null);
    },
  },
  today: {
    params: [[]],
    fn: (_a, rt) => {
      const d = rt.now();
      if (rt.nowOffset === undefined) return new FeelDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      // the date at the offset of the clock, never the date in the time zone of the computer
      const at = new Date(d.getTime() + rt.nowOffset * 1000);
      return new FeelDate(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate());
    },
  },
  'day of week': { params: [['date']], fn: typed('day of week', ['date'], (a) => DAYS[weekday(a[0] as FeelDate) - 1]) },
  'day of year': { params: [['date']], fn: typed('day of year', ['date'], (a) => dayOfYear(a[0] as FeelDate)) },
  'week of year': { params: [['date']], fn: typed('week of year', ['date'], (a) => weekOfYear(a[0] as FeelDate)) },
  'month of year': { params: [['date']], fn: typed('month of year', ['date'], (a) => MONTHS[(a[0] as FeelDate).month - 1]) },
  is: {
    params: [['value1', 'value2']],
    fn: (a) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (typeOf(x) !== typeOf(y)) return false;
      if (x instanceof FeelTime && y instanceof FeelTime) return String(x) === String(y);
      if (x instanceof FeelDateTime && y instanceof FeelDateTime) return String(x) === String(y);
      return feelEquals(x, y) === true;
    },
  },

  // ---- ranges
  range: {
    params: [['from']],
    fn: (a, rt) => {
      const text = a[0] ?? null;
      if (text === null) return null;
      if (!isStr(text)) return bad(rt, 'range', `needs a text such as "[1..5)", but got ${show(text)}.`);
      const made = /^\s*[[(\]]/.test(text) ? rt.parseRange(text) : null;
      if (!R(made)) return bad(rt, 'range', `"${text}" is not a valid range. Write it as "[1..5)" with fixed values.`);
      if (made.low !== null && made.high !== null && (feelCompare(made.low, made.high) ?? 0) > 0) return bad(rt, 'range', `"${text}" starts after its end.`);
      return made;
    },
  },
  before: rangeFn('before', before),
  after: rangeFn('after', flip(before)),
  meets: rangeFn('meets', meets),
  'met by': rangeFn('met by', flip(meets)),
  overlaps: rangeFn('overlaps', (a, b, lt, eq) =>
    R(a) && R(b)
      ? (lt(b.low, a.high) || (eq(a.high, b.low) && a.highInclusive && b.lowInclusive)) && (lt(a.low, b.high) || (eq(a.low, b.high) && a.lowInclusive && b.highInclusive))
      : undefined,
  ),
  'overlaps before': rangeFn('overlaps before', overlapsBefore),
  'overlaps after': rangeFn('overlaps after', flip(overlapsBefore)),
  finishes: rangeFn('finishes', finishes),
  'finished by': rangeFn('finished by', flip(finishes)),
  includes: rangeFn('includes', includes),
  during: rangeFn('during', flip(includes)),
  starts: rangeFn('starts', starts),
  'started by': rangeFn('started by', flip(starts)),
  coincides: rangeFn('coincides', (a, b) => (R(a) === R(b) ? feelEquals(a, b) === true : undefined)),

  // ---- context
  'get value': {
    params: [['m', 'key']],
    fn: (a, rt) => {
      const m = a[0] ?? null;
      const key = a[1] ?? null;
      if (m === null || key === null) return null;
      if (!isContext(m)) return bad(rt, 'get value', `the first argument must be a context, but it is ${show(m)}.`);
      let cur: FeelValue = m;
      for (const k of Array.isArray(key) ? key : [key]) {
        if (!isStr(k) || cur === null || !isContext(cur)) return null;
        cur = Object.prototype.hasOwnProperty.call(cur, k) ? cur[k] : null;
      }
      return cur;
    },
  },
  'get entries': {
    params: [['m']],
    fn: typed('get entries', ['context'], (a) => Object.keys(a[0] as FeelContext).map((key) => ({ key, value: (a[0] as FeelContext)[key] }))),
  },
  'context put': {
    params: [['context', 'key', 'value'], ['context', 'keys', 'value']],
    fn: (a, rt) => {
      const ctx = a[0] ?? null;
      const key = a[1] ?? null;
      if (ctx === null || key === null) return null;
      if (a.length < 3) return bad(rt, 'context put', `needs 3 arguments (the context, the key and the value), but got ${a.length}.`);
      const named = (a as FeelValue[] & { names?: string[] }).names;
      if (named?.includes('key') && Array.isArray(key)) return bad(rt, 'context put', 'the argument "key" must be one text. Use "keys" for a list of keys.');
      if (!isContext(ctx)) return bad(rt, 'context put', `the first argument must be a context, but it is ${show(ctx)}.`);
      const put = (c: FeelContext, keys: FeelValue[]): FeelValue => {
        const k = keys[0];
        if (!isStr(k)) return bad(rt, 'context put', 'a key must be text.');
        if (keys.length === 1) return { ...c, [k]: a[2] ?? null };
        const inner = c[k];
        if (inner === null || inner === undefined || !isContext(inner)) return bad(rt, 'context put', `"${k}" is not a context.`);
        const next = put(inner, keys.slice(1));
        return next === null ? null : { ...c, [k]: next };
      };
      const keys = Array.isArray(key) ? key : [key];
      return keys.length ? put(ctx, keys) : bad(rt, 'context put', 'the list of keys is empty.');
    },
  },
  'context merge': {
    params: [['contexts']],
    fn: typed('context merge', ['list'], (a, rt) => {
      const out: FeelContext = {};
      for (const c of a[0] as FeelValue[]) {
        if (c === null || !isContext(c)) return bad(rt, 'context merge', 'all items of the list must be contexts.');
        Object.assign(out, c);
      }
      return out;
    }),
  },
};

/** odd() and even(), on the exact value: a whole number with more than 15 digits keeps its last digit. */
function parity(name: string, a: FeelValue[], rt: Runtime, want: number): FeelValue {
  const v = a[0] ?? null;
  if (v === null) return null;
  if (!isNumber(v) || !numIsInteger(v)) return bad(rt, name, `needs a whole number, but got ${show(v)}.`);
  const rest = numModulo(numAbs(v), 2);
  return rest === null ? null : numCompare(rest, want) === 0;
}

function extreme(name: string, a: FeelValue[], rt: Runtime, sign: number): FeelValue {
  const list = listArg(a);
  if (list.length === 0) return null;
  let best = list[0];
  for (const v of list) {
    if (v === null) return bad(rt, name, 'one item of the list is null.');
    const c = feelCompare(v, best);
    if (c === null) return bad(rt, name, `cannot compare ${show(v)} with ${show(best)}.`);
    if (c * sign > 0) best = v;
  }
  return best;
}

function allAny(list: FeelValue[], all: boolean): FeelValue {
  let sawOther = false;
  for (const v of list) {
    if (v === !all) return !all;
    if (v !== all) sawOther = true;
  }
  return sawOther ? null : all;
}

function distinct(list: FeelValue[]): FeelValue[] {
  const out: FeelValue[] = [];
  for (const v of list) if (!out.some((x) => feelEquals(x, v) === true)) out.push(v);
  return out;
}

export const BUILTINS: Record<string, Builtin> = B;
export const BUILTIN_NAMES: string[] = Object.keys(B);
