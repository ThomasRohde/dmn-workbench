/**
 * Shows a result value of the model as a designed view and not as FEEL text:
 * one value as text, a list as a list, a group of values as rows of name and value,
 * and a list of groups as a table. Values inside values are shown the same way.
 */
import { h } from './dom';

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

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function groupDigits(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** One value as text for people: numbers with digit groups, yes and no, no quotes around text. */
export function plainText(v: Json, none: string, yes = 'Yes', no = 'No'): string {
  if (v === null || v === undefined) return none;
  if (typeof v === 'boolean') return v ? yes : no;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return String(v);
    // at most 6 decimals on screen; the record keeps the exact value
    const text = String(Math.round(v * 1e6) / 1e6);
    if (/e/i.test(text)) return text;
    const [whole, decimals] = text.replace('-', '').split('.');
    return (v < 0 ? '−' : '') + groupDigits(whole) + (decimals ? '.' + decimals : '');
  }
  return String(v);
}

/** "oldest year" → "Oldest year": the names of the model are shown as labels. */
function label(key: string): string {
  const text = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : key;
}

export interface ValueViewOptions {
  none?: string;
  yes?: string;
  no?: string;
  /** Rows of a table to show before "Show all". */
  maxRows?: number;
}

export function valueView(value: Json, options: ValueViewOptions = {}, depth = 0): HTMLElement {
  const none = options.none ?? '—';
  const text = (v: Json) => plainText(v, none, options.yes, options.no);
  const cellClass = (v: Json) => (typeof v === 'number' ? 'wz-v-num' : typeof v === 'string' && DATE.test(v) ? 'wz-v-date' : v === null || v === undefined ? 'wz-v-none' : '');
  const cell = (v: Json): HTMLElement | string => (isPlain(v) ? text(v) : valueView(v, options, depth + 1));

  if (isPlain(value)) return h('span', { class: `wz-v ${cellClass(value)}` }, text(value));
  if (depth > 6) return h('span', { class: 'wz-v wz-v-none' }, '…');

  if (Array.isArray(value)) {
    if (!value.length) return h('span', { class: 'wz-v wz-v-none' }, none);
    // a list of groups with the same kind of values: a table
    if (value.every(isGroup)) {
      const columns: string[] = [];
      for (const row of value as Record<string, Json>[]) for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
      if (columns.length && columns.length <= 8) {
        const max = options.maxRows ?? 12;
        const rows = value as Record<string, Json>[];
        const body = h('tbody', null);
        const draw = (list: Record<string, Json>[]) =>
          list.map((row) => h('tr', null, columns.map((c) => h('td', { class: cellClass(row[c]), 'data-label': label(c) }, cell(row[c])))));
        body.append(...draw(rows.slice(0, max)));
        const table = h('table', { class: 'wz-v-table' }, h('thead', null, h('tr', null, columns.map((c) => h('th', { scope: 'col', class: rows.every((r) => typeof r[c] === 'number' || r[c] === null) ? 'wz-v-num' : '' }, label(c))))), body);
        const wrap = h('div', { class: 'wz-v-scroll' }, table);
        if (rows.length <= max) return wrap;
        const more = h('button', { type: 'button', class: 'wz-link wz-v-more' }, `Show all ${rows.length} rows`);
        more.addEventListener('click', () => {
          body.append(...draw(rows.slice(max)));
          more.remove();
        });
        return h('div', { class: 'wz-v-block' }, wrap, more);
      }
      return h('div', { class: 'wz-v-stack' }, value.map((item) => valueView(item, options, depth + 1)));
    }
    // a list of single values: short ones as chips, long ones as lines
    if (value.every(isPlain)) {
      const long = value.some((v) => typeof v === 'string' && v.length > 28);
      return long
        ? h('ul', { class: 'wz-v-lines' }, value.map((v) => h('li', null, text(v))))
        : h('ul', { class: 'wz-v-chips' }, value.map((v) => h('li', { class: cellClass(v) }, text(v))));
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
      return h('div', { class: `wz-v-row${wide ? ' wz-v-row-wide' : ''}` }, h('dt', null, label(key)), h('dd', { class: cellClass(v) }, cell(v)));
    }),
  );
}

export const VALUE_VIEW_CSS = `
.wz-v-num { font-variant-numeric: tabular-nums; }
.wz-v-none { color: var(--wz-n-500); }
.wz-v-group { margin: 0; display: grid; grid-template-columns: 1fr; border-top: 1px solid var(--wz-n-200); }
.wz-v-row { display: grid; grid-template-columns: minmax(120px, 34%) 1fr; gap: 4px 16px; padding: 8px 0; border-bottom: 1px solid var(--wz-n-200); align-items: baseline; }
.wz-v-row-wide { grid-template-columns: 1fr; }
.wz-v-row dt { color: var(--wz-n-600); font-size: 14px; line-height: 20px; }
.wz-v-row dd { margin: 0; font-size: 15px; line-height: 22px; color: var(--wz-ink); font-weight: 500; overflow-wrap: anywhere; min-width: 0; }
.wz-v-row dd.wz-v-num { font-weight: 600; }
.wz-v-nested { border-top: 0; padding-left: 12px; border-left: 2px solid var(--wz-n-200); }
.wz-v-nested .wz-v-row:last-child { border-bottom: 0; }
.wz-v-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.wz-v-chips li { padding: 2px 10px; border-radius: 999px; background: var(--wz-n-100); border: 1px solid var(--wz-n-200); font-size: 14px; line-height: 20px; font-weight: 500; }
.wz-v-lines { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-weight: 400; }
.wz-v-stack { display: flex; flex-direction: column; gap: 10px; }
.wz-v-block { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.wz-v-scroll { overflow-x: auto; max-width: 100%; border: 1px solid var(--wz-n-200); border-radius: 6px; background: #fff; }
.wz-v-table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 20px; font-weight: 400; }
.wz-v-table th { text-align: left; font-weight: 600; font-size: 13px; color: var(--wz-n-600); padding: 8px 12px; background: var(--wz-n-100); border-bottom: 1px solid var(--wz-n-200); white-space: nowrap; }
.wz-v-table td { padding: 8px 12px; border-bottom: 1px solid var(--wz-n-200); vertical-align: top; }
.wz-v-table tr:last-child td { border-bottom: 0; }
.wz-v-table th.wz-v-num, .wz-v-table td.wz-v-num { text-align: right; white-space: nowrap; }
.wz-v-table td.wz-v-date { white-space: nowrap; }
.wz-v-more { align-self: flex-start; }
.wz-outcome .wz-v-group, .wz-outcome .wz-v-scroll { background: #fff; border-radius: 6px; }
.wz-outcome > .wz-v-group { border: 1px solid var(--wz-n-200); padding: 0 14px; }
.wz-outcome > .wz-v-group > .wz-v-row:last-child { border-bottom: 0; }
.wz-reason-value { padding-top: 2px; }
@media (max-width: 520px) {
  .wz-v-row { grid-template-columns: 1fr; gap: 0; }
  .wz-v-table thead { display: none; }
  .wz-v-table tr { display: block; padding: 6px 0; border-bottom: 1px solid var(--wz-n-200); }
  .wz-v-table tr:last-child { border-bottom: 0; }
  .wz-v-table td { display: grid; grid-template-columns: 40% 1fr; gap: 8px; border: 0; padding: 3px 12px; text-align: left !important; white-space: normal !important; }
  .wz-v-table td::before { content: attr(data-label); color: var(--wz-n-600); font-size: 13px; }
}
`;
