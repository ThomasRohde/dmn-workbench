/**
 * Shows a value of the model as a designed view and not as FEEL text:
 * one value as text, a list as chips or lines, a group of values as rows of name and value,
 * and a list of groups as a table. Values inside values are shown the same way.
 *
 * The shape of a value comes from `value-shape.ts`, which the workbench uses too: a value reads the
 * same in both. This file makes the elements of the wizard for a shape.
 */
import { h } from './dom';
import { formatDate, formatNumber, isDateText, type NumberFormat, type NumberTextOptions } from './format';
import { shapeOf, type ValueShape } from './value-shape';

type Json = unknown;

const isGroup = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);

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
  /** The label of a field at a place, for example from the sidecar. */
  label?: (path: string[]) => string | undefined;
}

const TONE_CLASS = { num: 'wz-v-num', date: 'wz-v-date', none: 'wz-v-none', '': '' } as const;
const toneClass = (shape: ValueShape) => (shape.kind === 'text' ? TONE_CLASS[shape.tone] : '');

/** A value as elements of the wizard. The shape (text, chips or lines, rows of name and value, table) comes from `shapeOf`. */
export function valueView(value: Json, options: ValueViewOptions = {}): HTMLElement {
  const words = { none: options.none ?? '—', yes: options.yes, no: options.no };
  return drawShape(shapeOf(value, words, { maxColumns: 8, path: options.path ?? [], format: options.format, label: options.label }), options, 0);
}

function drawShape(shape: ValueShape, options: ValueViewOptions, depth: number): HTMLElement {
  // a single value inside a list, a group or a table is plain text, a value with a shape is drawn
  const inside = (s: ValueShape): HTMLElement | string => (s.kind === 'text' ? s.text : drawShape(s, options, depth + 1));
  switch (shape.kind) {
    case 'text':
      return h('span', { class: `wz-v ${toneClass(shape)}` }, shape.text);
    case 'chips':
      return h('ul', { class: 'wz-v-chips' }, shape.items.map((i) => h('li', { class: toneClass(i) }, i.text)));
    case 'lines':
      return h('ul', { class: 'wz-v-lines' }, shape.items.map((i) => h('li', null, i.text)));
    case 'stack':
      return h('div', { class: 'wz-v-stack' }, shape.items.map((i) => drawShape(i, options, depth + 1)));
    case 'group':
      return h(
        'dl',
        { class: `wz-v-group${depth ? ' wz-v-nested' : ''}` },
        shape.rows.map((row) =>
          h('div', { class: `wz-v-row${row.wide ? ' wz-v-row-wide' : ''}`, 'data-key': row.key }, h('dt', null, row.label), h('dd', { class: toneClass(row.value) }, inside(row.value))),
        ),
      );
    case 'table': {
      const max = options.maxRows ?? 8;
      const draw = (rows: ValueShape[][]) => rows.map((row) => h('tr', null, row.map((cell, i) => h('td', { class: toneClass(cell), 'data-label': shape.columns[i].label }, inside(cell)))));
      const body = h('tbody', null, draw(shape.rows.slice(0, max)));
      const table = h('table', { class: 'wz-v-table' }, h('thead', null, h('tr', null, shape.columns.map((c) => h('th', { scope: 'col', class: c.numeric ? 'wz-v-num' : '' }, c.label)))), body);
      const wrap = h('div', { class: 'wz-v-scroll' }, table);
      if (shape.rows.length <= max) return wrap;
      const allText = (options.showAll ?? 'Show all {count} rows').replace('{count}', String(shape.rows.length));
      const more = h('button', { type: 'button', class: 'wz-link wz-v-more', 'aria-expanded': 'false' }, allText);
      more.addEventListener('click', () => {
        const open = more.getAttribute('aria-expanded') !== 'true';
        body.replaceChildren(...draw(open ? shape.rows : shape.rows.slice(0, max)));
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? options.showFewer ?? 'Show fewer' : allText;
      });
      return h('div', { class: 'wz-v-block', 'data-rows': String(shape.rows.length) }, wrap, more);
    }
  }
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
.wz-v-chips li { padding: 2px 10px; border-radius: 999px; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 14px; line-height: 20px; font-weight: 500; }
.wz-v-lines { margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-weight: 400; }
.wz-v-lines li { position: relative; padding-left: 16px; }
.wz-v-lines li::before { content: ""; position: absolute; left: 2px; top: 9px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-navy-300); }
.wz-v-stack { display: flex; flex-direction: column; gap: 10px; }
.wz-v-block { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.wz-v-block > .wz-v-scroll { align-self: stretch; }
.wz-v-scroll { overflow-x: auto; max-width: 100%; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box, 6px); background: var(--wz-paper, #fff); }
.wz-v-table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 20px; font-weight: 400; }
.wz-v-table th { text-align: left; font-weight: 500; font-size: 13px; color: var(--wz-n-600); padding: 7px 12px; background: var(--wz-sand); border-bottom: 1px solid var(--wz-n-200); white-space: nowrap; }
/* break-word: a short word such as Medium stays whole, and the column is as wide as its longest word */
.wz-v-table td { padding: 7px 12px; border-bottom: 1px solid var(--wz-n-200); vertical-align: top; color: var(--wz-ink); overflow-wrap: break-word; }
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
