/**
 * How values read for people: numbers, dates, words made from the names of the model. No DOM.
 * The page, the summaries and the Markdown record all use this, so they say the same.
 */

export interface NumberFormat {
  /** Fixed number of decimals, 0 to 10. */
  decimals?: number;
  /** A unit shown after the value, for example `DKK` or `%`. */
  unit?: string;
}

const NBSP = ' ';

/**
 * The marks of a number and the form of a date follow the language settings of the system, when the
 * page asks for it (`useSystemFormats`). Without that, and in a tool that runs outside a browser, the
 * format is the neutral one: `31 277.50` and `1 Mar 2026`. So a test and a record made by a tool
 * read the same on every machine.
 */
let groupMark = NBSP;
let decimalMark = '.';
let dateFormat: Intl.DateTimeFormat | null = null;
let currentLocale = 'neutral';
/** The page chose a language with `setFormatLocale`: the language of the system does not replace it. */
let chosen = false;

/** The locale in use: a language tag such as `da-DK`, or `neutral`. */
export const formatLocale = (): string => currentLocale;

/**
 * Sets the language for numbers and dates: a tag such as `da-DK` or `en-US`, a list of tags in order of
 * preference, or `neutral` for the fixed format. A tag that the system does not know gives the neutral format.
 * The choice stays: a wizard that mounts later does not go back to the language of the system.
 * `null` takes the choice away: the next `useSystemFormats` follows the system again.
 */
export function setFormatLocale(locale: string | readonly string[] | null | undefined): void {
  chosen = locale !== null && locale !== undefined;
  applyLocale(locale);
}

function applyLocale(locale: string | readonly string[] | null | undefined): void {
  groupMark = NBSP;
  decimalMark = '.';
  dateFormat = null;
  currentLocale = 'neutral';
  if (!locale || locale === 'neutral' || typeof Intl === 'undefined') return;
  try {
    const tags = typeof locale === 'string' ? [locale] : [...locale];
    const number = new Intl.NumberFormat(tags, { useGrouping: true });
    const parts = number.formatToParts(1234567.5);
    const group = parts.find((x) => x.type === 'group')?.value;
    const decimal = parts.find((x) => x.type === 'decimal')?.value;
    // a plain space would let a number break over two lines
    groupMark = group === undefined ? NBSP : group === ' ' ? NBSP : group;
    decimalMark = decimal ?? '.';
    dateFormat = new Intl.DateTimeFormat(tags, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    currentLocale = number.resolvedOptions().locale;
  } catch {
    groupMark = NBSP;
    decimalMark = '.';
    dateFormat = null;
    currentLocale = 'neutral';
  }
}

/**
 * Follow the language settings of the system: the languages of the browser, which come from the
 * system. A page can choose itself: it sets `DMN_WORKBENCH_LOCALE` on the window before the wizard or
 * the workbench starts, to a tag such as `da-DK` or to `neutral`. A language set with
 * `setFormatLocale` stays as it is.
 */
export function useSystemFormats(): void {
  if (chosen) return;
  const scope = globalThis as { DMN_WORKBENCH_LOCALE?: unknown; navigator?: { languages?: readonly string[]; language?: string } };
  const own = scope.DMN_WORKBENCH_LOCALE;
  if (typeof own === 'string' && own) return applyLocale(own);
  const nav = scope.navigator;
  applyLocale(nav?.languages?.length ? nav.languages : nav?.language ?? 'neutral');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2}|@.+)?$/;

export const isDateText = (v: unknown): v is string => typeof v === 'string' && (DATE.test(v) || DATE_TIME.test(v));

/** The day, the month and the year as people write them: "1 Mar 2026", or the form of the language in use. */
function dayText(year: string, month: string, day: string): string {
  if (dateFormat && Number(year) >= 100) {
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    // a day that does not exist (31 February) would show as another day
    if (date.getUTCDate() === Number(day)) return dateFormat.format(date);
  }
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** `2026-03-01` becomes "1 Mar 2026" (or the form of the language in use). A date with a time keeps the time. Other text is returned as it is. */
export function formatDate(text: string): string {
  const d = DATE.exec(text);
  if (d) return monthOk(d[2]) ? dayText(d[1], d[2], d[3]) : text;
  const t = DATE_TIME.exec(text);
  if (t && monthOk(t[2])) return `${dayText(t[1], t[2], t[3])}, ${t[4]}:${t[5]}${t[6] === 'Z' ? ' UTC' : t[6] ? ` ${t[6].replace(/^@/, '')}` : ''}`;
  return text;
}
const monthOk = (m: string) => Number(m) >= 1 && Number(m) <= 12;
/** Groups of three digits, from five digits on: 2015 stays a year, 31277 reads 31 277 (or 31,277 or 31.277, as the language in use writes it). */
const groupDigits = (whole: string) => (whole.length < 5 ? whole : whole.replace(/\B(?=(\d{3})+(?!\d))/g, groupMark));

/** The decimals a number has when written in full: 12.5 has 1, 3 has 0. */
export function decimalsOf(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const text = String(Math.abs(n));
  if (/e-/i.test(text)) return Math.min(10, Number(text.split(/e-/i)[1]) + (text.split(/e/i)[0].split('.')[1]?.length ?? 0));
  return text.split('.')[1]?.length ?? 0;
}

/**
 * How to show a set of numbers that belong together (one value, or a column).
 * Amounts that the model rounds to 2 decimals get 2 decimals everywhere, so `1737.3` reads `1 737.30`.
 * Long tails are cut: at most 4 decimals for numbers from 1, at most 6 below 1.
 * An empty result means: show each number as it is.
 */
export function decimalsFor(numbers: number[]): { decimals?: number; maxDecimals?: number } {
  const list = numbers.filter((n) => Number.isFinite(n));
  if (!list.length) return {};
  const most = Math.max(...list.map(decimalsOf));
  const largest = Math.max(...list.map((n) => Math.abs(n)));
  if (most === 0) return {};
  if (most <= 2 && largest >= 10) return { decimals: 2 };
  const cap = largest >= 1 ? 4 : 6;
  return most > cap ? { maxDecimals: cap } : {};
}

/** The format for a set of numbers: what is given (for example by the sidecar) wins, the rest follows the numbers. */
export function numberFormatFor(given: NumberFormat | undefined, numbers: number[]): NumberTextOptions {
  return { ...(given?.decimals !== undefined ? { decimals: given.decimals } : decimalsFor(numbers)), ...(given?.unit ? { unit: given.unit } : {}) };
}

export interface NumberTextOptions extends NumberFormat {
  /** Cut longer tails to this many decimals, without adding zeros. */
  maxDecimals?: number;
  /** Groups of three digits with a space between them, from five digits on. Default true. */
  group?: boolean;
}

/** A number as text: digit groups, a real minus sign, fixed decimals when asked for. */
export function formatNumber(n: number, options: NumberTextOptions = {}): string {
  if (!Number.isFinite(n)) return String(n);
  const auto = options.decimals === undefined && options.maxDecimals === undefined ? decimalsFor([n]) : {};
  const decimals = options.decimals ?? auto.decimals;
  const max = options.maxDecimals ?? auto.maxDecimals;
  let text: string;
  if (decimals === undefined && max !== undefined && decimalsOf(n) > max) {
    text = Math.abs(n).toFixed(max).replace(/\.?0+$/, '');
    if (Number(text) === 0) n = 0;
  } else if (decimals !== undefined) {
    text = Math.abs(n).toFixed(Math.max(0, Math.min(10, decimals)));
    // "0.00" for a value that rounds to zero must not get a minus sign
    if (Number(text) === 0) n = 0;
  } else text = String(Math.abs(n));
  if (/e/i.test(text)) return String(n) + (options.unit ? `${NBSP}${options.unit}` : '');
  const [whole, fraction] = text.split('.');
  const grouped = options.group === false ? whole : groupDigits(whole);
  return (n < 0 ? (options.group === false ? '-' : '−') : '') + grouped + (fraction ? `${options.group === false ? '.' : decimalMark}${fraction}` : '') + (options.unit ? `${NBSP}${options.unit}` : '');
}

/**
 * Reads a number that a person wrote, or null. Spaces are left out. With a point and a comma, the last of the two
 * is the decimal mark ("1,234.50" and "1.234,50" are both 1234.5). With only one of them, it is the decimal mark,
 * unless it marks groups of three digits in the language in use: "1,500" is 1500 in English and 1.5 in Danish,
 * "1.500" is 1.5 in English and 1500 in Danish. A minus sign can be "-" or "−".
 */
export function readNumberText(text: string): number | null {
  let t = text.replace(/[\s  ']/g, '').replace(/^−/, '-');
  // marks that are not a point or a comma (for example the Arabic ones): the group mark goes, the decimal mark reads as a point
  if (groupMark !== '.' && groupMark !== ',') t = t.split(groupMark).join('');
  if (decimalMark !== '.' && decimalMark !== ',') t = t.split(decimalMark).join('.');
  const point = t.lastIndexOf('.');
  const comma = t.lastIndexOf(',');
  const groups = (mark: string) => new RegExp(`^[+-]?\\d{1,3}(\\${mark}\\d{3})+$`).test(t);
  if (point >= 0 && comma >= 0) {
    const decimal = point > comma ? '.' : ',';
    const group = decimal === '.' ? ',' : '.';
    const [whole, fraction, ...rest] = t.split(decimal);
    if (rest.length || !/^[+-]?\d{1,3}([.,]\d{3})*$/.test(whole) || whole.includes(decimal)) return null;
    t = `${whole.split(group).join('')}.${fraction}`;
  } else if (comma >= 0) t = decimalMark !== ',' && groups(',') ? t.split(',').join('') : t.replace(',', '.');
  // a point marks groups only in a language that has the comma as its decimal mark
  else if (point >= 0 && decimalMark === ',' && groups('.')) t = t.split('.').join('');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** A number in plain digits, also when JavaScript writes it with an exponent: 1e-11 is 0.00000000001. Nothing is rounded. */
export function plainDigits(n: number): string {
  const text = String(n);
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(text);
  if (!m) return text;
  const [, sign, whole, fraction = '', exponent] = m;
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  const body = point <= 0 ? `0.${'0'.repeat(-point)}${digits}` : point >= digits.length ? digits + '0'.repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return sign + body;
}

/**
 * A number for a box where a person can change it: no digit groups; a comma as the decimal mark when the language
 * in use writes it so, else a point. Read back with `readNumberText`, it is the same number.
 */
export function numberInputText(n: number): string {
  const text = plainDigits(n);
  return decimalMark === ',' ? text.replace('.', ',') : text;
}

/** Text typed into a number field, shown with digit groups when it is a plain number. */
export function formatTypedNumber(text: string): string {
  const t = text.trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return text;
  const [whole, fraction] = t.replace(/^[+-]/, '').split('.');
  return (t.startsWith('-') ? '−' : '') + groupDigits(whole) + (fraction ? `${decimalMark}${fraction}` : '');
}

/** "oldest year" becomes "Oldest year": the names of the model are shown as labels. */
export function labelOf(key: string): string {
  const text = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : key;
}

/** The first letter in lower case, unless the word is written in capitals (`VAT`). */
export function lowerFirst(text: string): string {
  if (!text || /^[A-Z]{2}/.test(text)) return text;
  return text[0].toLowerCase() + text.slice(1);
}

/**
 * The word for one item of a list, from the name of the list or of its type:
 * `vehicles` gives "vehicle", `tVehicle` gives "vehicle". Null when no safe word is found.
 */
export function singular(listName: string | undefined, typeName?: string): string | null {
  const fromName = (raw: string | undefined): string | null => {
    if (!raw) return null;
    const words = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim().toLowerCase();
    if (!/^[a-z][a-z ]*$/.test(words)) return null;
    const parts = words.split(' ');
    const last = parts[parts.length - 1];
    let one: string | null = null;
    if (/[^aeiou]ies$/.test(last) && last.length > 4) one = last.slice(0, -3) + 'y';
    else if (/(sses|shes|ches|xes|zes)$/.test(last)) one = last.slice(0, -2);
    else if (/[^su]s$/.test(last) && !/(is|ss)$/.test(last) && last.length > 3) one = last.slice(0, -1);
    if (!one) return null;
    return [...parts.slice(0, -1), one].join(' ');
  };
  const fromType = (raw: string | undefined): string | null => {
    if (!raw) return null;
    const m = /^t(?:_|(?=[A-Z]))(.+)$/.exec(raw) ?? /^(.+?)(?:Type|_t)$/.exec(raw);
    if (!m) return null;
    const words = m[1].replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim().toLowerCase();
    return /^[a-z][a-z ]*$/.test(words) && !/(list|items|s)$/.test(words) ? words : null;
  };
  return fromName(listName) ?? fromType(typeName);
}

/** "a vehicle", "an item". */
export function withArticle(noun: string): string {
  return `${/^[aeiou]/i.test(noun) && !/^(uni|use|one|eu)/i.test(noun) ? 'an' : 'a'} ${noun}`;
}

/** "1 vehicle", "3 vehicles". */
export function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The field names inside `{...}` of an item label template. */
export function templateFields(template: string): string[] {
  return [...template.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim());
}

/**
 * Fills an item label template such as `{id} · {kind}`. Parts with no value are left out, with
 * the separator next to them. Gives an empty text when no field has a value.
 */
export function fillTemplate(template: string, value: (field: string) => string): string {
  let any = false;
  const MARK = '\u0000';
  const filled = template.replace(/\{([^{}]+)\}/g, (_, name: string) => {
    const v = value(name.trim());
    if (v) any = true;
    return v || MARK;
  });
  if (!any) return '';
  // drop an empty part with the separator before it (or after it at the start)
  return filled
    .replace(new RegExp(`[\\s·,;:/|()\\-–—]*${MARK}`, 'g'), '')
    .replace(/^[\s·,;:/|\-–—]+/, '')
    .replace(/\(\s*\)/g, '')
    .trim();
}

const RANGE_WORDS = {
  hintFromTo: 'From {min} to {max}',
  hintMoreLess: 'More than {min}, less than {max}',
  hintMoreTo: 'More than {min} to {max}',
  hintFromLess: 'From {min}, less than {max}',
  hintOrMore: '{value} or more',
  hintMoreThan: 'More than {value}',
  hintOrLess: '{value} or less',
  hintLessThan: 'Less than {value}',
};
type RangeWord = keyof typeof RANGE_WORDS;

/**
 * A hint from simple allowed values of a number: `[0..12]` gives "From 0 to 12", `>= 0` gives
 * "0 or more". Null for anything else.
 */
export function rangeHint(allowed: string | undefined, words: Partial<Record<RangeWord, string>> = {}): string | null {
  const t = allowed?.trim();
  if (!t) return null;
  const say = (key: RangeWord, values: Record<string, string>) => fillWords(words[key] ?? RANGE_WORDS[key], values);
  const num = '(-?\\d+(?:\\.\\d+)?)';
  let m = new RegExp(`^([\\[(\\]])\\s*${num}\\s*\\.\\.\\s*${num}\\s*([\\])\\[])$`).exec(t);
  if (m) {
    const open = m[1] !== '[';
    const close = m[4] !== ']';
    return say(open ? (close ? 'hintMoreLess' : 'hintMoreTo') : close ? 'hintFromLess' : 'hintFromTo', { min: m[2], max: m[3] });
  }
  m = new RegExp(`^(>=|>|<=|<)\\s*${num}$`).exec(t);
  if (m) return say(m[1] === '>=' ? 'hintOrMore' : m[1] === '>' ? 'hintMoreThan' : m[1] === '<=' ? 'hintOrLess' : 'hintLessThan', { value: m[2] });
  return null;
}

/** Joins words as a list in a sentence: "a, b and c". */
export function sentenceList(items: string[], and = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}

/** Puts values in a text of the word list: `{count} more` with count 3 gives "3 more". A name with no value stays. */
export function fillWords(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{([a-zA-Z]+)\}/g, (all, name: string) => (Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : all));
}
