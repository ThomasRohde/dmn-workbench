/**
 * FEEL values: numbers, strings, booleans, lists, contexts, dates, times, durations, ranges and functions.
 *
 * Numbers have 34 significant decimal digits, as the DMN standard asks. A number with 15 digits or
 * fewer is a JavaScript number; a number that needs more digits is a FeelDecimal (see decimal.ts).
 */

import { FeelDecimal, numCompare, numToString } from './decimal';
export { FeelDecimal } from './decimal';

export type FeelValue =
  | null
  | boolean
  | number
  | FeelDecimal
  | string
  | FeelValue[]
  | FeelContext
  | FeelDate
  | FeelTime
  | FeelDateTime
  | FeelYMDuration
  | FeelDTDuration
  | FeelRange
  | FeelFunction;

export interface FeelContext {
  [key: string]: FeelValue;
}

export class FeelDate {
  constructor(public year: number, public month: number, public day: number) {}
  toString(): string {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}`;
  }
}

export class FeelTime {
  /** offset: seconds east of UTC, or null for a local time. zone: IANA zone name, or null. */
  constructor(public hour: number, public minute: number, public second: number, public offset: number | null = null, public zone: string | null = null) {}
  toString(): string {
    return formatClock(this.hour, this.minute, this.second) + formatZone(this.offset, this.zone);
  }
}

export class FeelDateTime {
  constructor(
    public year: number,
    public month: number,
    public day: number,
    public hour = 0,
    public minute = 0,
    public second = 0,
    public offset: number | null = null,
    public zone: string | null = null,
  ) {}
  toString(): string {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}T${formatClock(this.hour, this.minute, this.second)}${formatZone(this.offset, this.zone)}`;
  }
}

export class FeelYMDuration {
  constructor(public months: number) {}
  toString(): string {
    const m = Math.abs(this.months);
    const y = Math.floor(m / 12);
    const r = m % 12;
    return (this.months < 0 ? '-' : '') + 'P' + (y ? `${y}Y` : '') + (r || !y ? `${r}M` : '');
  }
}

export class FeelDTDuration {
  constructor(public seconds: number) {}
  toString(): string {
    // The seconds as decimal text first (15 digits at most), then the parts. In binary the parts would show
    // noise: 172799.85 seconds is P1DT23H59M59.85S, not 59.8500000000058S.
    const [w, f = ''] = numToString(roundNumber(Math.abs(this.seconds))).split('.');
    let whole = Number(w);
    const d = Math.floor(whole / 86400);
    whole -= d * 86400;
    const h = Math.floor(whole / 3600);
    whole -= h * 3600;
    const mi = Math.floor(whole / 60);
    whole -= mi * 60;
    const s = f ? `${whole}.${f}` : String(whole);
    let out = (this.seconds < 0 ? '-' : '') + 'P' + (d ? `${d}D` : '');
    if (h || mi || s !== '0' || !d) out += 'T' + (h ? `${h}H` : '') + (mi ? `${mi}M` : '') + (s !== '0' || (!h && !mi && !d) ? `${s}S` : '');
    return out;
  }
}

export class FeelRange {
  /**
   * A null end means "no limit on this side" (for example `> 5` has no high end).
   * `form` tells how the range was written when that changes what it means: '=' and '!=' for the tests
   * `= 5` and `!= 5` used as a value, and 'null' for a range written with null as an end, such as
   * `[1..null]`. Such a range has an end that is not known, so no value is known to be inside it.
   */
  constructor(public low: FeelValue, public lowInclusive: boolean, public high: FeelValue, public highInclusive: boolean, public form: '' | '=' | '!=' | 'null' = '') {}
  toString(): string {
    if (this.form === '=' || this.form === '!=') return `${this.form} ${formatValue(this.low)}`;
    if (this.form === 'null') return `${this.lowInclusive ? '[' : '('}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? ']' : ')'}`;
    if (this.low === null && this.high !== null) return `${this.highInclusive ? '<=' : '<'} ${formatValue(this.high)}`;
    if (this.high === null && this.low !== null) return `${this.lowInclusive ? '>=' : '>'} ${formatValue(this.low)}`;
    return `${this.lowInclusive ? '[' : '('}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? ']' : ')'}`;
  }
}

export class FeelFunction {
  constructor(
    public name: string,
    /** Parameter names, used for calls with named arguments. A name that ends with '...' takes the rest. */
    public parameters: string[],
    public invoke: (args: FeelValue[]) => FeelValue,
  ) {}
  toString(): string {
    return `function ${this.name}(${this.parameters.join(', ')})`;
  }
}

// ---------------------------------------------------------------- numbers

export function roundNumber(x: number): number {
  if (!Number.isFinite(x)) return x;
  if (Number.isInteger(x) && Math.abs(x) < 9007199254740992) return x;
  return Number(x.toPrecision(15));
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
function padYear(y: number): string {
  const a = Math.abs(y);
  return (y < 0 ? '-' : '') + (a < 1000 ? String(a).padStart(4, '0') : String(a));
}
function formatClock(h: number, m: number, s: number): string {
  const whole = Math.floor(s);
  // Nine digits after the point at most. A fraction that rounds up to 1 stays .999999999: the clock does not
  // move to the next second. (Before, 1e-9 was written as "e-9".)
  let frac = (s - whole).toFixed(9);
  if (frac.startsWith('1')) frac = '0.999999999';
  frac = frac.replace(/\.?0+$/, '');
  return `${pad2(h)}:${pad2(m)}:${pad2(whole)}${frac === '0' ? '' : frac.slice(1)}`;
}
function formatOffset(offset: number): string {
  if (offset === 0) return 'Z';
  const a = Math.abs(offset);
  const h = Math.floor(a / 3600);
  const m = Math.floor((a % 3600) / 60);
  const s = a % 60;
  return `${offset < 0 ? '-' : '+'}${pad2(h)}:${pad2(m)}${s ? ':' + pad2(s) : ''}`;
}
function formatZone(offset: number | null, zone: string | null): string {
  if (zone) return `@${zone}`;
  return offset === null ? '' : formatOffset(offset);
}

// ---------------------------------------------------------------- calendar

/** Days since 1970-01-01 in the proleptic Gregorian calendar. */
export function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(z: number): { year: number; month: number; day: number } {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
}

export function isValidDate(y: number, m: number, d: number): boolean {
  return Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

/** The offset (seconds east of UTC) of an IANA zone at a local wall-clock time. Null when the zone is not known. */
export function zoneOffset(zone: string, localSeconds: number, atInstant = false): number | null {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      era: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    const offsetAt = (utcSeconds: number): number => {
      const parts: Record<string, number> = {};
      let beforeChrist = false;
      for (const p of fmt.formatToParts(new Date(utcSeconds * 1000))) {
        if (p.type === 'era') beforeChrist = p.value.startsWith('B');
        else if (p.type !== 'literal') parts[p.type] = Number(p.value);
      }
      // the year before year 1 is year 0 here, and 1 BC in the calendar of the formatter
      if (beforeChrist) parts.year = 1 - parts.year;
      const local = daysFromCivil(parts.year, parts.month, parts.day) * 86400 + (parts.hour % 24) * 3600 + parts.minute * 60 + parts.second;
      return local - Math.floor(utcSeconds);
    };
    // with atInstant the number is a point on the timeline (seconds in UTC), not a wall-clock time
    if (atInstant) return offsetAt(localSeconds);
    let offset = offsetAt(localSeconds);
    offset = offsetAt(localSeconds - offset);
    return offset;
  } catch {
    return null;
  }
}

/** Seconds since 1970-01-01T00:00:00 on the local clock of the value. */
export function localSeconds(v: FeelDate | FeelDateTime): number {
  const days = daysFromCivil(v.year, v.month, v.day);
  return v instanceof FeelDateTime ? days * 86400 + v.hour * 3600 + v.minute * 60 + v.second : days * 86400;
}

export function offsetOf(v: FeelDateTime | FeelTime): number {
  if (v.zone) {
    const local = v instanceof FeelDateTime ? localSeconds(v) : v.hour * 3600 + v.minute * 60 + v.second + 86400 * 365 * 30;
    return zoneOffset(v.zone, Math.floor(local)) ?? 0;
  }
  return v.offset ?? 0;
}

/** Seconds since the epoch in UTC. A value without offset counts as UTC. */
export function epochSeconds(v: FeelDate | FeelDateTime): number {
  return v instanceof FeelDateTime ? localSeconds(v) - offsetOf(v) : localSeconds(v);
}

/**
 * Seconds as [whole seconds, fraction]. A time since 1970 (about 1.8e9 seconds) in one binary number keeps only
 * about 7 digits of a fraction of a second, so the engine counts the whole seconds and the fraction apart.
 */
export type SecondParts = [number, number];

function secondParts(whole: number, second: number, offset: number): SecondParts {
  const s = Math.floor(second);
  const o = Math.floor(offset);
  return [whole + s - o, second - s - (offset - o)];
}

/** Seconds since the epoch in UTC, as [whole seconds, fraction]. A value without offset counts as UTC. */
export function epochParts(v: FeelDate | FeelDateTime): SecondParts {
  const days = daysFromCivil(v.year, v.month, v.day) * 86400;
  return v instanceof FeelDateTime ? secondParts(days + v.hour * 3600 + v.minute * 60, v.second, offsetOf(v)) : [days, 0];
}

/** The seconds of a time in UTC, as [whole seconds, fraction]. */
export function timeParts(t: FeelTime): SecondParts {
  return secondParts(t.hour * 3600 + t.minute * 60, t.second, offsetOf(t));
}

/** a - b in seconds: the whole seconds, then the fractions. */
export function secondsBetween(a: SecondParts, b: SecondParts): number {
  return a[0] - b[0] + (a[1] - b[1]);
}

/** a and b in whole milliseconds, for equality to the millisecond. */
function millis(p: SecondParts): number {
  return p[0] * 1000 + Math.floor(p[1] * 1000 + 0.001);
}

/** The date and time of local seconds, given as whole seconds and a fraction (the fraction can be 1 or more). */
export function dateTimeFromLocalParts(whole: number, fraction: number, offset: number | null, zone: string | null): FeelDateTime {
  const carry = Math.floor(fraction);
  const total = whole + carry;
  const days = Math.floor(total / 86400);
  let rest = total - days * 86400;
  const c = civilFromDays(days);
  const h = Math.floor(rest / 3600);
  rest -= h * 3600;
  const mi = Math.floor(rest / 60);
  return new FeelDateTime(c.year, c.month, c.day, h, mi, roundNumber(rest - mi * 60 + (fraction - carry)), offset, zone);
}

export function dateTimeFromLocalSeconds(total: number, offset: number | null, zone: string | null): FeelDateTime {
  const whole = Math.floor(total);
  return dateTimeFromLocalParts(whole, total - whole, offset, zone);
}

export function timeSeconds(t: FeelTime): number {
  return t.hour * 3600 + t.minute * 60 + t.second;
}

export function timeFromSeconds(total: number, offset: number | null, zone: string | null): FeelTime {
  const whole = Math.floor(total);
  return timeFromParts(whole, total - whole, offset, zone);
}

/** The time of seconds of the day, given as whole seconds and a fraction (the fraction can be 1 or more). */
export function timeFromParts(whole: number, fraction: number, offset: number | null, zone: string | null): FeelTime {
  const carry = Math.floor(fraction);
  let s = (((whole + carry) % 86400) + 86400) % 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const mi = Math.floor(s / 60);
  return new FeelTime(h, mi, roundNumber(s - mi * 60 + (fraction - carry)), offset, zone);
}

// ---------------------------------------------------------------- parsing of literals

// A year with more than four digits does not start with a zero.
const DATE_RE = /^(-?(?:\d{4}|[1-9]\d{4,8}))-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2}(?::\d{2})?|@[A-Za-z0-9_+\-/]+)?$/;
const DURATION_RE = /^(-)?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d*)?)S)?)?$/;

export function parseDate(s: string): FeelDate | null {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return isValidDate(y, mo, d) && Math.abs(y) <= 999999999 ? new FeelDate(y, mo, d) : null;
}

export function parseTime(s: string): FeelTime | null {
  const m = TIME_RE.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  const sec = Number(m[3]) + (m[4] ? Number(m[4]) : 0);
  if (h > 23 || mi > 59 || sec >= 60) return null;
  let offset: number | null = null;
  let zone: string | null = null;
  const z = m[5];
  if (z) {
    if (z === 'Z') offset = 0;
    else if (z[0] === '@') {
      zone = z.slice(1);
      if (zoneOffset(zone, 0) === null) return null;
    } else {
      const p = z.slice(1).split(':').map(Number);
      if (p[0] > 18 || p[1] > 59) return null;
      offset = (z[0] === '-' ? -1 : 1) * (p[0] * 3600 + p[1] * 60 + (p[2] ?? 0));
    }
  }
  return new FeelTime(h, mi, sec, offset, zone);
}

export function parseDateTime(s: string): FeelDateTime | null {
  const i = s.indexOf('T');
  if (i < 0) {
    const d = parseDate(s);
    return d ? new FeelDateTime(d.year, d.month, d.day) : null;
  }
  let d = parseDate(s.slice(0, i));
  let rest = s.slice(i + 1);
  // 24:00:00 is the start of the next day.
  if (d && /^24:00:00(\.0+)?/.test(rest)) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + 1);
    d = new FeelDate(c.year, c.month, c.day);
    rest = '00' + rest.slice(2);
  }
  const t = parseTime(rest);
  return d && t ? new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone) : null;
}

export function parseDuration(s: string): FeelYMDuration | FeelDTDuration | null {
  const m = DURATION_RE.exec(s);
  if (!m || s === 'P' || s === '-P' || s.endsWith('T')) return null;
  const sign = m[1] ? -1 : 1;
  const hasYM = m[2] !== undefined || m[3] !== undefined;
  const hasDT = m[4] !== undefined || m[5] !== undefined || m[6] !== undefined || m[7] !== undefined;
  if (hasYM && hasDT) return null;
  if (hasYM) return fitDuration(new FeelYMDuration(sign * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0))));
  if (hasDT) return fitDuration(new FeelDTDuration(sign * (Number(m[4] ?? 0) * 86400 + Number(m[5] ?? 0) * 3600 + Number(m[6] ?? 0) * 60 + Number(m[7] ?? 0))));
  return null;
}

/** The duration when a number of JavaScript holds it exactly: the months a whole number, and the months or the
 * seconds at most 2^53 - 1. Null for a larger one (it would lose digits, or be Infinity). */
export function fitDuration<T extends FeelYMDuration | FeelDTDuration>(d: T): T | null {
  const n = d instanceof FeelYMDuration ? d.months : d.seconds;
  if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) return null;
  return d instanceof FeelYMDuration && !Number.isInteger(n) ? null : d;
}

// ---------------------------------------------------------------- types, equality, order

export type FeelTypeName =
  | 'null'
  | 'boolean'
  | 'number'
  | 'string'
  | 'list'
  | 'context'
  | 'date'
  | 'time'
  | 'date and time'
  | 'years and months duration'
  | 'days and time duration'
  | 'range'
  | 'function';

export function typeOf(v: FeelValue): FeelTypeName {
  if (v === null || v === undefined) return 'null';
  switch (typeof v) {
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'number';
    case 'string':
      return 'string';
  }
  if (Array.isArray(v)) return 'list';
  if (v instanceof FeelDecimal) return 'number';
  if (v instanceof FeelDate) return 'date';
  if (v instanceof FeelTime) return 'time';
  if (v instanceof FeelDateTime) return 'date and time';
  if (v instanceof FeelYMDuration) return 'years and months duration';
  if (v instanceof FeelDTDuration) return 'days and time duration';
  if (v instanceof FeelRange) return 'range';
  if (v instanceof FeelFunction) return 'function';
  return 'context';
}

export function isContext(v: FeelValue): v is FeelContext {
  return typeOf(v) === 'context';
}

/** FEEL equality. Returns null when the two values are of different kinds (they cannot be compared). */
export function feelEquals(a: FeelValue, b: FeelValue): boolean | null {
  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta === 'null' || tb === 'null') return ta === tb;
  if (ta !== tb) return null;
  switch (ta) {
    case 'number':
      return numCompare(a as number, b as number) === 0;
    case 'boolean':
    case 'string':
      return a === b;
    case 'list': {
      const la = a as FeelValue[];
      const lb = b as FeelValue[];
      if (la.length !== lb.length) return false;
      for (let i = 0; i < la.length; i++) if (feelEquals(la[i], lb[i]) !== true) return false;
      return true;
    }
    case 'context': {
      const ca = a as FeelContext;
      const cb = b as FeelContext;
      const ka = Object.keys(ca);
      if (ka.length !== Object.keys(cb).length) return false;
      for (const k of ka) if (!(k in cb) || feelEquals(ca[k], cb[k]) !== true) return false;
      return true;
    }
    case 'range': {
      const ra = a as FeelRange;
      const rb = b as FeelRange;
      return ra.form === rb.form && ra.lowInclusive === rb.lowInclusive && ra.highInclusive === rb.highInclusive && feelEquals(ra.low, rb.low) === true && feelEquals(ra.high, rb.high) === true;
    }
    case 'function':
      return a === b;
    case 'time':
    case 'date and time': {
      // Two times are equal when they are the same to the millisecond.
      const c = feelCompare(a, b);
      if (c === null || c === 0) return c === null ? null : true;
      const ms = (v: FeelValue) => millis(v instanceof FeelDateTime ? epochParts(v) : timeParts(v as FeelTime));
      return Math.abs(c) < 0.001 && ms(a) === ms(b);
    }
    default: {
      const c = feelCompare(a, b);
      return c === null ? null : c === 0;
    }
  }
}

/** Order of two values: negative, zero or positive. Null when the values have no order. */
export function feelCompare(a: FeelValue, b: FeelValue): number | null {
  const ta = typeOf(a);
  if (ta !== typeOf(b)) return null;
  switch (ta) {
    case 'number':
      return numCompare(a as number, b as number);
    case 'string':
      return a === b ? 0 : (a as string) < (b as string) ? -1 : 1;
    case 'boolean':
      return null;
    case 'date':
      return epochSeconds(a as FeelDate) - epochSeconds(b as FeelDate);
    case 'date and time':
      return secondsBetween(epochParts(a as FeelDateTime), epochParts(b as FeelDateTime));
    case 'time':
      return secondsBetween(timeParts(a as FeelTime), timeParts(b as FeelTime));
    case 'years and months duration':
      return (a as FeelYMDuration).months - (b as FeelYMDuration).months;
    case 'days and time duration':
      return (a as FeelDTDuration).seconds - (b as FeelDTDuration).seconds;
  }
  return null;
}

/** Is the value inside the range? Null when the value cannot be compared with the range ends. */
export function rangeIncludes(r: FeelRange, v: FeelValue): boolean | null {
  if (v === null || r.form === 'null') return null;
  if (r.form === '!=') {
    const eq = feelEquals(v, r.low);
    return eq === null ? null : !eq;
  }
  if (r.low !== null) {
    const c = feelCompare(v, r.low);
    if (c === null) return null;
    if (c < 0 || (c === 0 && !r.lowInclusive)) return false;
  }
  if (r.high !== null) {
    const c = feelCompare(v, r.high);
    if (c === null) return null;
    if (c > 0 || (c === 0 && !r.highInclusive)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- conversion

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function formatNumber(n: number | FeelDecimal): string {
  if (typeof n === 'number' && !Number.isFinite(n)) return String(n);
  return numToString(n);
}

/** Shows a value as FEEL text, for example `"Medium"`, `1100.26`, `date("2026-01-01")`, `[1, 2]`. */
export function formatValue(v: FeelValue): string {
  switch (typeOf(v)) {
    case 'null':
      return 'null';
    case 'boolean':
      return String(v);
    case 'number':
      return formatNumber(v as number);
    case 'string':
      return JSON.stringify(v);
    case 'list':
      return `[${(v as FeelValue[]).map(formatValue).join(', ')}]`;
    case 'context': {
      const c = v as FeelContext;
      return `{${Object.keys(c)
        .map((k) => `${NAME_RE.test(k) ? k : JSON.stringify(k)}: ${formatValue(c[k])}`)
        .join(', ')}}`;
    }
    case 'date':
      return `date("${v}")`;
    case 'time':
      return `time("${v}")`;
    case 'date and time':
      return `date and time("${v}")`;
    case 'years and months duration':
    case 'days and time duration':
      return `duration("${v}")`;
    default:
      return String(v);
  }
}

/** The text that the FEEL function `string()` gives: like formatValue, but a string has no quotes at the top level. */
export function valueToString(v: FeelValue): string {
  const t = typeOf(v);
  if (t === 'string') return v as string;
  if (t === 'date' || t === 'time' || t === 'date and time' || t === 'years and months duration' || t === 'days and time duration') return String(v);
  return formatValue(v);
}

/** Converts a FEEL value to plain JSON. Dates, times and durations become ISO strings. */
export function toJson(v: FeelValue): unknown {
  switch (typeOf(v)) {
    case 'null':
      return null;
    case 'number':
      return v instanceof FeelDecimal ? v.toNumber() : v;
    case 'boolean':
    case 'string':
      return v;
    case 'list':
      return (v as FeelValue[]).map(toJson);
    case 'context': {
      const out: Record<string, unknown> = {};
      const c = v as FeelContext;
      for (const k of Object.keys(c)) out[k] = toJson(c[k]);
      return out;
    }
    default:
      return String(v);
  }
}

/** Converts a JavaScript value to a FEEL value. Plain objects become contexts. */
export function fromJson(v: unknown): FeelValue {
  if (v === null || v === undefined) return null;
  switch (typeof v) {
    case 'boolean':
    case 'string':
      return v;
    case 'number':
      return Number.isFinite(v) ? v : null;
    case 'bigint':
      return Number(v);
    case 'function':
      return null;
  }
  if (Array.isArray(v)) return v.map(fromJson);
  if (v instanceof FeelDecimal || v instanceof FeelDate || v instanceof FeelTime || v instanceof FeelDateTime || v instanceof FeelYMDuration || v instanceof FeelDTDuration || v instanceof FeelRange || v instanceof FeelFunction)
    return v;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    const whole = Math.floor(v.getTime() / 1000);
    return dateTimeFromLocalParts(whole, (v.getTime() - whole * 1000) / 1000, 0, null);
  }
  const out: FeelContext = {};
  for (const k of Object.keys(v as object)) out[k] = fromJson((v as Record<string, unknown>)[k]);
  return out;
}
