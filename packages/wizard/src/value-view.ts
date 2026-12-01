/**
 * Shows a value of the model as a designed view and not as FEEL text:
 * one value as text, a list as chips or lines, a group of values as rows of name and value,
 * and a list of groups as a table. Values inside values are shown the same way.
 *
 * Numbers that belong together (a column of a table) get the same number of decimals, so amounts
 * that the model rounds to 2 decimals line up. Dates read "1 Mar 2026".
 */
import { h } from './dom';
import { formatDate, formatNumber, isDateText, labelOf, numberFormatFor, type NumberFormat, type NumberTextOptions } from './format';

type Json = unknown;

const isGroup = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);
const isPlain = (v: Json) => v === null || v === undefined || typeof v !== 'object';

/** True for a list or a group of values: a value that needs more than one line of text. */
export function isStructured(v: Json): boolean {
  return Array.isArray(v) || isGroup(v);
}

/** A short text for a place where only one line fits, for example "6 rows" or "8 values". */
export function summaryOf(v: Json, words: { rows: string; values: string; none: string }): string {
  if (Array.isArray(v)) return `${v.length} ${words.rows}`;
  if (isGroup(v)) return `${Object.keys(v).length} ${words.values}`;
  return plainText(v, words.none);
}

/** One value as text for people: numbers with digit groups, readable dates, yes and no, no quotes around text. */
export function plainText(v: Json, none: string, yes = 'Yes', no = 'No', format: NumberTextOptions = {}): string {
  if (v === null || v === undefined) return none;
  if (typeof v === 'boolean') return v ? yes : no;
  if (typeof v === 'number') return formatNumber(v, format);
  if (typeof v === 'string' && isDateText(v)) return formatDate(v);
  return String(v);
}

export interface ValueViewOptions {
  none?: string;
  yes?: string;
  no?: string;
  /** Rows of a table to show before "Show all". Default 8. */
  maxRows?: number;
  /** The text of the "Show all" link, with `{count}` for the number of rows. */
  showAll?: string;
  showFewer?: string;
  /** Where the value is in the result: the decision name first, then field names. Used to find a number format. */
  path?: string[];
  /** The number format for a place, for example from the sidecar. */
  format?: (path: string[]) => NumberFormat | undefined;
}

export function valueView(value: Json, options: ValueViewOptions = {}, depth = 0): HTMLElement {
  const none = options.none ?? '—';
  const path = options.path ?? [];
  const formatAt = (p: string[], numbers: number[]): NumberTextOptions => numberFormatFor(options.format?.(p), numbers);
  const text = (v: Json, format: NumberTextOptions = {}) => plainText(v, none, options.yes, options.no, format);
  const cellClass = (v: Json) => (typeof v === 'number' ? 'wz-v-num' : isDateText(v) ? 'wz-v-date' : v === null || v === undefined ? 'wz-v-none' : '');
  const at = (key: string): ValueViewOptions => ({ ...options, path: [...path, key] });

  if (isPlain(value)) return h('span', { class: `wz-v ${cellClass(value)}` }, text(value, typeof value === 'number' ? formatAt(path, [value]) : {}));
  if (depth > 6) return h('span', { class: 'wz-v wz-v-none' }, '…');

  if (Array.isArray(value)) {
    if (!value.length) return h('span', { class: 'wz-v wz-v-none' }, none);
    // a list of groups with the same kind of values: a table
    if (value.every(isGroup)) {
      const columns: string[] = [];
      for (const row of value as Record<string, Json>[]) for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
      if (columns.length && columns.length <= 8) {
        const max = options.maxRows ?? 8;
        const rows = value as Record<string, Json>[];
        const formats = new Map(columns.map((c) => [c, formatAt([...path, c], rows.map((r) => r[c]).filter((x): x is number => typeof x === 'number'))]));
        const numeric = (c: string) => rows.some((r) => typeof r[c] === 'number') && rows.every((r) => typeof r[c] === 'number' || r[c] === null || r[c] === undefined);
        const cell = (v: Json, c: string): HTMLElement | string => (isPlain(v) ? text(v, formats.get(c)) : valueView(v, at(c), depth + 1));
        const draw = (list: Record<string, Json>[]) =>
          list.map((row) => h('tr', null, columns.map((c) => h('td', { class: cellClass(row[c]), 'data-label': labelOf(c) }, cell(row[c], c)))));
        const body = h('tbody', null, draw(rows.slice(0, max)));
        const table = h('table', { class: 'wz-v-table' }, h('thead', null, h('tr', null, columns.map((c) => h('th', { scope: 'col', class: numeric(c) ? 'wz-v-num' : '' }, labelOf(c))))), body);
        const wrap = h('div', { class: 'wz-v-scroll' }, table);
        if (rows.length <= max) return wrap;
        const allText = (options.showAll ?? 'Show all {count} rows').replace('{count}', String(rows.length));
        const more = h('button', { type: 'button', class: 'wz-link wz-v-more', 'aria-expanded': 'false' }, allText);
        more.addEventListener('click', () => {
          const open = more.getAttribute('aria-expanded') !== 'true';
          body.replaceChildren(...draw(open ? rows : rows.slice(0, max)));
          more.setAttribute('aria-expanded', String(open));
          more.textContent = open ? options.showFewer ?? 'Show fewer' : allText;
        });
        return h('div', { class: 'wz-v-block', 'data-rows': String(rows.length) }, wrap, more);
      }
      return h('div', { class: 'wz-v-stack' }, value.map((item) => valueView(item, options, depth + 1)));
    }
    // a list of single values: short ones as chips, long ones as lines
    if (value.every(isPlain)) {
      const format = formatAt(path, value.filter((x): x is number => typeof x === 'number'));
      const long = value.some((v) => typeof v === 'string' && v.length > 28);
      return long
        ? h('ul', { class: 'wz-v-lines' }, value.map((v) => h('li', null, text(v, format))))
        : h('ul', { class: 'wz-v-chips' }, value.map((v) => h('li', { class: cellClass(v) }, text(v, format))));
    }
    return h('div', { class: 'wz-v-stack' }, value.map((item) => valueView(item, options, depth + 1)));
  }

  const group = value as Record<string, Json>;
  const keys = Object.keys(group);
  if (!keys.length) return h('span', { class: 'wz-v wz-v-none' }, none);
  return h(
    'dl',
    { class: `wz-v-group${depth ? ' wz-v-nested' : ''}` },
    keys.map((key) => {
      const v = group[key];
      const wide = !isPlain(v) || (typeof v === 'string' && v.length > 48);
      return h(
        'div',
        { class: `wz-v-row${wide ? ' wz-v-row-wide' : ''}`, 'data-key': key },
        h('dt', null, labelOf(key)),
        h('dd', { class: cellClass(v) }, isPlain(v) ? text(v, typeof v === 'number' ? formatAt([...path, key], [v]) : {}) : valueView(v, at(key), depth + 1)),
      );
    }),
  );
}

export const VALUE_VIEW_CSS = `
.wz-v-num { font-variant-numeric: tabular-nums; }
.wz-v-none { color: var(--wz-n-500); }
.wz-v-group { margin: 0; display: grid; grid-template-columns: 1fr; }
.wz-v-row { display: grid; grid-template-columns: minmax(120px, 34%) 1fr; gap: 2px 16px; padding: 8px 0; border-top: 1px solid var(--wz-n-200); align-items: baseline; }
.wz-v-row:first-child { border-top: 0; }
.wz-v-row-wide { grid-template-columns: 1fr; }
.wz-v-row dt { color: var(--wz-n-600); font-size: 14px; line-height: 20px; }
.wz-v-row dd { margin: 0; font-size: 15px; line-height: 22px; color: var(--wz-ink); font-weight: 500; overflow-wrap: anywhere; min-width: 0; }
.wz-v-row-wide dd { padding-top: 2px; }
.wz-v-nested { padding-left: 12px; border-left: 2px solid var(--wz-n-200); }
.wz-v-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.wz-v-chips li { padding: 2px 10px; border-radius: 999px; background: var(--wz-prussian-50); color: var(--wz-prussian-500); font-size: 14px; line-height: 20px; font-weight: 500; }
.wz-v-lines { margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-weight: 400; }
.wz-v-lines li { position: relative; padding-left: 16px; }
.wz-v-lines li::before { content: ""; position: absolute; left: 2px; top: 9px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-prussian-300); }
.wz-v-stack { display: flex; flex-direction: column; gap: 10px; }
.wz-v-block { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.wz-v-block > .wz-v-scroll { align-self: stretch; }
.wz-v-scroll { overflow-x: auto; max-width: 100%; border: 1px solid var(--wz-n-200); border-radius: 6px; background: #fff; }
.wz-v-table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 20px; font-weight: 400; }
.wz-v-table th { text-align: left; font-weight: 500; font-size: 13px; color: var(--wz-n-600); padding: 7px 12px; background: var(--wz-pampas); border-bottom: 1px solid var(--wz-n-200); white-space: nowrap; }
.wz-v-table td { padding: 7px 12px; border-bottom: 1px solid var(--wz-n-200); vertical-align: top; color: var(--wz-ink); }
.wz-v-table tr:last-child td { border-bottom: 0; }
.wz-v-table th.wz-v-num, .wz-v-table td.wz-v-num { text-align: right; white-space: nowrap; }
.wz-v-table td.wz-v-date { white-space: nowrap; }
.wz-v-table td .wz-v-scroll { margin: 2px 0; }
.wz-v-more { align-self: flex-start; min-height: 36px; }
@media (max-width: 520px) {
  .wz-v-row { grid-template-columns: 1fr; gap: 0; }
  .wz-v-table thead { display: none; }
  .wz-v-table tr { display: block; padding: 6px 0; border-bottom: 1px solid var(--wz-n-200); }
  .wz-v-table tr:last-child { border-bottom: 0; }
  .wz-v-table td { display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 8px; border: 0; padding: 2px 12px; text-align: left !important; white-space: normal !important; }
  .wz-v-table td::before { content: attr(data-label); color: var(--wz-n-600); font-size: 13px; }
}
`;
