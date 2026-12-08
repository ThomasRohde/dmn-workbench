/**
 * The record as a table of two columns: a name and a value on each row. "Copy for Confluence" puts it on the
 * clipboard as HTML, so that it pastes into a Confluence page as a table. In the Content properties macro (Page
 * Properties) of a record page, the Content properties report of another page then lists all records, one column
 * for each name.
 * No DOM.
 */
import { formatNumber, labelOf, numberFormatFor, type NumberFormat } from './format';
import type { FormWizard } from './form';
import { parseMarkdown, type Inline } from './md';
import { isTypedAnswer, type GuidedWizard } from './runtime';
import { labelsOf, presentationOf, type WizardMeta } from './types';
import { answerTrail, resultView } from './view';

export interface RecordRow {
  /** The name in the first column. The same wizard gives the same names, so a report can line them up. */
  key: string;
  /** The value, as plain text on one line. */
  value: string;
}

export interface RecordRowOptions {
  meta?: WizardMeta;
  /** The date of the record. Default: now. */
  date?: Date;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const oneLine = (text: string) => String(text).replace(/\s+/g, ' ').trim();

/** The text of a help text with the small part of Markdown, with no marks: "**Art. 21**" gives "Art. 21". */
export function plainFromMarkdown(text: string): string {
  const inline = (nodes: Inline[]): string => nodes.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? ' ' : inline(n.c))).join('');
  return oneLine(parseMarkdown(String(text)).map((b) => (b.t === 'p' ? inline(b.c) : b.items.map(inline).join('; '))).join(' '));
}

/** Adds a row when the value is there. A second row with the same name gets a number: "Name (2)". */
function rowList() {
  const rows: RecordRow[] = [];
  const add = (key: string, value: unknown) => {
    if (value === undefined || value === null) return;
    const text = oneLine(String(value));
    if (!text) return;
    let name = oneLine(key) || '-';
    for (let n = 2; rows.some((r) => r.key === name); n++) name = `${oneLine(key)} (${n})`;
    rows.push({ key: name, value: text });
  };
  return { rows, add };
}

/** The rows of a guided wizard: the result, where it comes from, then one row for each answer. */
export function guidedRecordRows(wizard: GuidedWizard, options: RecordRowOptions = {}): RecordRow[] {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const meta = options.meta ?? {};
  const step = wizard.current;
  const result = resultView(wizard);
  const { rows, add } = rowList();
  add(L.record, presentationOf(s).title);
  add('Status', L.proposed);
  add(L.result, result ? result.title : wizard.fatal ? `${L.modelProblem}: ${wizard.fatal}` : L.noResult);
  if (result?.basis) add(L.reasons, plainFromMarkdown(result.basis.text));
  add('Date', day(options.date ?? new Date()));
  add('Model file', meta.modelFile ?? s.model.file);
  add('Model version', step?.result.modelVersion ?? s.model.version);
  add('Guidance version', s.contentVersion);
  for (const t of answerTrail(wizard).filter((x) => !x.kept)) {
    const about = [!t.names.design && t.designLabel, !t.names.check && t.gateLabel].filter(Boolean).join(', ');
    const answer = t.answerLabels.join('; ') || (isTypedAnswer(t.answer) ? String(t.answer.value) : '');
    add(about ? `${t.title} (${about})` : t.title, answer);
  }
  return rows;
}

/** The rows of a form wizard: the result, where it comes from, then one row for each step of inputs. */
export function formRecordRows(wizard: FormWizard, options: RecordRowOptions = {}): RecordRow[] {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const meta = options.meta ?? {};
  const r = wizard.result();
  const { rows, add } = rowList();
  const words = { none: L.noResult, yes: L.yes, no: L.no };
  add(L.record, s?.record?.title ?? s?.presentation?.title ?? r.decision);
  add('Status', L.proposed);
  if (r.value === null) add(L.result, L.noResult);
  else if (Array.isArray(r.value) || isGroup(r.value)) add(L.result, `${r.title}: ${inlineValue(r.value, words, { path: [r.decision], format: (path) => wizard.formatOf(path), label: (path) => wizard.labelAt(path) })}`);
  else add(L.result, r.title !== r.valueText ? `${r.title} (${r.valueText})` : r.title);
  add('Decision', r.decision);
  add('Date', day(options.date ?? new Date()));
  add('Model file', meta.modelFile ?? s?.model?.file);
  add('Model version', s?.model?.version);
  add('Guidance version', s?.contentVersion);
  wizard.plan.steps.forEach((step, i) => {
    const shown = wizard.inputDisplay(i, false);
    add(step.root.label || step.title, inlineValue(shown, { ...words, none: L.notGiven }, { keepKeys: true }));
  });
  return rows;
}

const isGroup = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Deeper than this, a value is cut (a guard only: the values of a wizard are plain data of a few levels). */
const MAX_DEPTH = 12;

interface InlineContext {
  /** Where the value is in a result: the decision name first, then field names. List items add no name. */
  path?: string[];
  /** The number format (unit, decimals) that the sidecar gives for a place in a result. */
  format?: (path: string[]) => NumberFormat | undefined;
  /** The label of a field at a place in a result, from the sidecar. */
  label?: (path: string[]) => string | undefined;
  /** The keys are labels already (the inputs as the wizard shows them): do not change them. */
  keepKeys?: boolean;
}

/**
 * A value on one line: a group as "name: value; name: value", a list as "a, b", and a group in a list in
 * brackets, at every level, so that the fields of each list item stay in the record. A number of a result
 * has the unit and the decimals that the sidecar gives for its place, as in the Markdown record.
 */
function inlineValue(v: unknown, words: { none: string; yes: string; no: string }, ctx: InlineContext = {}, depth = 0): string {
  const path = ctx.path ?? [];
  if (v === null || v === undefined || v === '') return words.none;
  if (typeof v === 'boolean') return v ? words.yes : words.no;
  if (typeof v === 'number') return formatNumber(v, { ...(ctx.format ? numberFormatFor(ctx.format(path), [v]) : {}), group: false }).replace(/\u00a0/g, ' ');
  if (depth > MAX_DEPTH) return '…';
  if (Array.isArray(v)) {
    if (!v.length) return words.none;
    return v.map((x) => (isGroup(x) ? `(${inlineValue(x, words, ctx, depth + 1)})` : inlineValue(x, words, ctx, depth + 1))).join(', ');
  }
  if (isGroup(v)) {
    const keys = Object.keys(v);
    if (!keys.length) return words.none;
    const name = (k: string) => (ctx.keepKeys ? k : (ctx.label?.([...path, k]) ?? labelOf(k)));
    return keys.map((k) => `${name(k)}: ${inlineValue(v[k], words, { ...ctx, path: [...path, k] }, depth + 1)}`).join('; ');
  }
  return oneLine(String(v));
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The rows as clipboard content: an HTML table with the names in header cells (the form that the Page
 * Properties macro reads), and the same rows as text with a tab between name and value.
 */
export function recordTable(rows: RecordRow[]): { html: string; text: string } {
  const body = rows.map((r) => `<tr><th>${escapeHtml(r.key)}</th><td>${escapeHtml(r.value)}</td></tr>`).join('');
  return {
    html: `<table><tbody>${body}</tbody></table>`,
    text: rows.map((r) => `${r.key.replace(/\t/g, ' ')}\t${r.value.replace(/\t/g, ' ')}`).join('\n'),
  };
}
