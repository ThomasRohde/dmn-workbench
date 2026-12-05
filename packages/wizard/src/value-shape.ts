/**
 * The shape of a value for people. No DOM: a page draws the shape with its own elements.
 *
 * There are four shapes: one value as text, a list of single values as chips or lines, a group of
 * values as rows of name and value, and a list of groups as a table. A value inside a value has a
 * shape of its own. The wizard and the workbench use the same rules, so a value reads the same in both.
 *
 * Numbers that belong together (a column of a table, a list) get the same number of decimals.
 */
import { formatDate, formatNumber, isDateText, labelOf, numberFormatFor, type NumberFormat, type NumberTextOptions } from './format';

type Json = unknown;

export type Tone = 'num' | 'date' | 'none' | '';
export interface TextShape { kind: 'text'; text: string; tone: Tone }
export interface ListShape { kind: 'chips' | 'lines'; items: TextShape[] }
export interface GroupShape { kind: 'group'; rows: { key: string; label: string; wide: boolean; value: ValueShape }[] }
export interface TableShape { kind: 'table'; columns: { key: string; label: string; numeric: boolean }[]; rows: ValueShape[][] }
export interface StackShape { kind: 'stack'; items: ValueShape[] }
export type ValueShape = TextShape | ListShape | GroupShape | TableShape | StackShape;

export interface ShapeWords {
  /** The text for no value. Default "—". */
  none?: string;
  yes?: string;
  no?: string;
}

const isGroup = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);
const isPlain = (v: Json) => v === null || v === undefined || typeof v !== 'object';
const numbersOf = (list: Json[]) => list.filter((x): x is number => typeof x === 'number');
const toneOf = (v: Json): Tone => (typeof v === 'number' ? 'num' : isDateText(v) ? 'date' : v === null || v === undefined ? 'none' : '');

/** One value as text for people: numbers with digit groups, readable dates, yes and no, no quotes around text. */
export function readable(v: Json, words: ShapeWords = {}, format: NumberTextOptions = {}): string {
  if (v === null || v === undefined) return words.none ?? '—';
  if (typeof v === 'boolean') return v ? words.yes ?? 'Yes' : words.no ?? 'No';
  if (typeof v === 'number') return formatNumber(v, format);
  if (typeof v === 'string' && isDateText(v)) return formatDate(v);
  return String(v);
}

/** The columns of a list of groups, in the order in which the rows name them. Null when the list is not a table. */
function columnsOf(list: Json[]): string[] | null {
  if (!list.length || !list.every(isGroup)) return null;
  const columns: string[] = [];
  for (const row of list as Record<string, Json>[]) for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
  return columns.length ? columns : null;
}

export interface ShapeOptions {
  /** A list of groups with more columns is a stack of groups. Default: no limit. */
  maxColumns?: number;
  /** Where the value is: the name of the decision first, then the names of the fields. Used to find a number format. */
  path?: string[];
  /** The number format for a place, for example from the sidecar of a wizard. */
  format?: (path: string[]) => NumberFormat | undefined;
  /** The label of a field at a place, for example from the sidecar of a wizard. Without one the label comes from the name. */
  label?: (path: string[]) => string | undefined;
}

/** The shape of a value. */
export function shapeOf(value: Json, words: ShapeWords = {}, options: ShapeOptions = {}, depth = 0): ValueShape {
  const path = options.path ?? [];
  const formatAt = (p: string[], numbers: number[]): NumberTextOptions => numberFormatFor(options.format?.(p), numbers);
  const text = (v: Json, format: NumberTextOptions = {}): TextShape => ({ kind: 'text', text: readable(v, words, format), tone: toneOf(v) });
  const labelAt = (key: string) => options.label?.([...path, key]) ?? labelOf(key);
  if (isPlain(value)) return text(value, typeof value === 'number' ? formatAt(path, [value]) : {});
  if (depth > 6) return { kind: 'text', text: '…', tone: 'none' };
  // a value inside a list is at the place of the list, a value of a group or of a column is one name further
  const inner = (v: Json, key?: string) => shapeOf(v, words, key === undefined ? options : { ...options, path: [...path, key] }, depth + 1);

  if (Array.isArray(value)) {
    if (!value.length) return text(null);
    const columns = columnsOf(value);
    if (columns && columns.length <= (options.maxColumns ?? Infinity)) {
      const rows = value as Record<string, Json>[];
      const formats = new Map(columns.map((c) => [c, formatAt([...path, c], numbersOf(rows.map((r) => r[c])))]));
      return {
        kind: 'table',
        columns: columns.map((c) => ({
          key: c,
          label: labelAt(c),
          numeric: rows.some((r) => typeof r[c] === 'number') && rows.every((r) => typeof r[c] === 'number' || r[c] === null || r[c] === undefined),
        })),
        rows: rows.map((r) => columns.map((c) => (isPlain(r[c]) ? text(r[c], formats.get(c)) : inner(r[c], c)))),
      };
    }
    if (value.every(isPlain)) {
      const format = formatAt(path, numbersOf(value));
      const long = value.some((v) => typeof v === 'string' && v.length > 28);
      return { kind: long ? 'lines' : 'chips', items: value.map((v) => text(v, format)) };
    }
    return { kind: 'stack', items: value.map((v) => inner(v)) };
  }

  const group = value as Record<string, Json>;
  const keys = Object.keys(group);
  if (!keys.length) return text(null);
  return {
    kind: 'group',
    rows: keys.map((key) => {
      const v = group[key];
      return { key, label: labelAt(key), wide: !isPlain(v) || (typeof v === 'string' && v.length > 48), value: isPlain(v) ? text(v, typeof v === 'number' ? formatAt([...path, key], [v]) : {}) : inner(v, key) };
    }),
  };
}

export interface ValueSummary {
  /** What the value is: a list of groups, a list of single values, or a group. */
  icon: 'table' | 'list' | 'group';
  /** "6 rows" or "8 values". */
  count: string;
  /** The first values, for a place with room for some more words. */
  preview: string;
}

const PREVIEW_ITEMS = 6;

/** A short text for a list or a group, for a place where only one line fits. Null for a single value. */
export function summarize(v: Json, words: ShapeWords & { rows?: string; row?: string; values?: string; value?: string } = {}): ValueSummary | null {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const short = (x: Json) => (isPlain(x) ? readable(x, words) : '…');
  // the preview is for one line: the first values only, also when the list has thousands
  const first = <T>(list: T[], text: (x: T) => string, between: string) => list.slice(0, PREVIEW_ITEMS).map(text).join(between) + (list.length > PREVIEW_ITEMS ? `${between}…` : '');
  if (Array.isArray(v)) {
    const columns = columnsOf(v);
    if (columns) return { icon: 'table', count: count(v.length, words.row ?? 'row', words.rows ?? 'rows'), preview: first(v as Record<string, Json>[], (r) => short(r[columns[0]]), ', ') };
    return { icon: 'list', count: count(v.length, words.value ?? 'value', words.values ?? 'values'), preview: first(v, short, '; ') };
  }
  if (isGroup(v)) {
    const keys = Object.keys(v);
    return { icon: 'group', count: count(keys.length, words.value ?? 'value', words.values ?? 'values'), preview: keys.slice(0, 3).map((k) => `${labelOf(k)} ${short(v[k])}`).join(', ') };
  }
  return null;
}

/**
 * A value as plain text for people, to copy into a mail or a sheet: a table has one line for each row
 * with a tab between the cells (a cell with a tab, a new line or a quote is in quotes), a group has one line "Name: value" for each value, a list has one line for each value.
 */
export function readableText(value: Json, words: ShapeWords = {}): string {
  // A cell with a tab, a new line or a quote is written in quotes, as a sheet expects it: the cell stays one cell.
  const cellText = (text: string) => (/[\t\n\r"]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
  const lines = (shape: ValueShape, indent: string): string[] => {
    switch (shape.kind) {
      case 'text':
        return [indent + shape.text];
      case 'chips':
      case 'lines':
        return shape.items.map((i) => indent + i.text);
      case 'stack':
        return shape.items.flatMap((i, n) => [...(n ? [''] : []), ...lines(i, indent)]);
      case 'table':
        return [indent + shape.columns.map((c) => cellText(c.label)).join('\t'), ...shape.rows.map((r) => indent + r.map((c) => cellText(c.kind === 'text' ? c.text : lines(c, '').join('; '))).join('\t'))];
      case 'group':
        return shape.rows.flatMap((r) => (r.value.kind === 'text' ? [`${indent}${r.label}: ${r.value.text}`] : [`${indent}${r.label}:`, ...lines(r.value, indent + '  ')]));
    }
  };
  return lines(shapeOf(value, words), '').join('\n');
}

/** A place inside a value: the index in a list, the name in a group. */
export type ValuePath = (string | number)[];
export interface Difference {
  path: ValuePath;
  expected: Json;
  /** `undefined` when the result has nothing at this place. */
  actual: Json;
  /** A row or a value that only one side has. */
  only?: 'expected' | 'actual';
}

/**
 * The places where a result is not what was expected. The rule is the rule of a test case: a list must
 * have the same length, and of a group only the names that are expected are compared. `same` compares
 * two single values (for example numbers at the precision that the test was written with).
 */
export function differences(expected: Json, actual: Json, same: (expected: Json, actual: Json) => boolean = (a, b) => a === b || (a === null && b === undefined), path: ValuePath = []): Difference[] {
  if (Array.isArray(expected) && Array.isArray(actual)) {
    const out: Difference[] = [];
    for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
      if (i >= actual.length) out.push({ path: [...path, i], expected: expected[i], actual: undefined, only: 'expected' });
      else if (i >= expected.length) out.push({ path: [...path, i], expected: undefined, actual: actual[i], only: 'actual' });
      else out.push(...differences(expected[i], actual[i], same, [...path, i]));
    }
    return out;
  }
  if (isGroup(expected) && isGroup(actual)) return Object.keys(expected).flatMap((k) => differences(expected[k], actual[k], same, [...path, k]));
  if (isPlain(expected) || isPlain(actual) ? same(expected, actual) : false) return [];
  return [{ path, expected, actual }];
}

/** The key of a place, for a set of marked places. */
export const pathKey = (path: ValuePath): string => JSON.stringify(path);

/** A place in words: "Row 2, Premium" or "Value 3". */
export function pathLabel(path: ValuePath, words: { row?: string; value?: string } = {}): string {
  return path
    .map((step, i) => (typeof step === 'number' ? `${typeof path[i + 1] === 'string' ? words.row ?? 'Row' : words.value ?? 'Value'} ${step + 1}` : labelOf(step)))
    .join(', ');
}
