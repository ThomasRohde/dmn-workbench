/** Text on the clipboard uses tabs between columns and line breaks between rules. */
import type { DecisionTable } from './engine';

export interface Position { r: number; c: number }
export interface Rectangle { top: number; left: number; height: number; width: number }
export interface CellChange extends Position { label: string; before: string; after: string }
export interface PastePlan extends Rectangle { changes: CellChange[] }
export interface PasteReview { plan: PastePlan; apply: () => void }

export function rectangle(a: Position, b: Position = a): Rectangle {
  return { top: Math.min(a.r, b.r), left: Math.min(a.c, b.c), height: 1 + Math.abs(a.r - b.r), width: 1 + Math.abs(a.c - b.c) };
}

const MAX_CELLS = 10000;
function checkSize(count: number) {
  if (count > MAX_CELLS) throw new Error('Select at most 10 000 cells at a time.');
}

export function cellText(table: DecisionTable, r: number, c: number): string {
  const row = table.rules[r];
  if (c < table.inputs.length) return row.inputEntries[c]?.text ?? '';
  c -= table.inputs.length;
  if (c < table.outputs.length) return row.outputEntries[c]?.text ?? '';
  return row.annotationEntries[c - table.outputs.length] ?? '';
}

export function copyRange(table: DecisionTable, area: Rectangle) {
  checkSize(area.width * area.height);
  const rows: string[] = [];
  for (let r = area.top; r < area.top + area.height; r++) {
    const row: string[] = [];
    for (let c = area.left; c < area.left + area.width; c++) {
      const value = cellText(table, r, c);
      row.push(/[\t\r\n"]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value);
    }
    rows.push(row.join('\t'));
  }
  return rows.join('\n') + (rows.at(-1) === '' ? '\n' : '');
}

/**
 * The text of one cell on the clipboard. Paste reads the clipboard as a range, so a cell that would not come back as
 * the same one cell (a tab, a line break or a doubled quote) gets spreadsheet quoting. Other text, such as the FEEL
 * string "High", stays as it is.
 */
export function copyCell(value: string) {
  try {
    const back = readRange(value);
    if (back.length === 1 && back[0].length === 1 && back[0][0] === value) return value;
  } catch { /* too long for a range: quote it */ }
  return '"' + value.replace(/"/g, '""') + '"';
}

/** Keep plain FEEL strings such as "High". Decode spreadsheet quoting for a tab, a line break or a doubled quote. */
export function readRange(text: string): string[][] {
  if (text.length > 1000000) throw new Error('The clipboard has too much text. Paste a smaller range.');
  const raw = text.replace(/\r\n?/g, '\n');
  const rows: string[][] = [[]];
  let at = 0, count = 0;
  const quoted = /"((?:[^"]|"")*)"(?=\t|\n|$)/y;
  const plain = /[^\t\n]*/y;
  while (at <= raw.length) {
    checkSize(++count);
    quoted.lastIndex = plain.lastIndex = at;
    const match = raw[at] === '"' ? quoted.exec(raw) : null;
    const wrapped = match && /[\t\n"]/.test(match[1]);
    const value = wrapped ? match[1].replace(/""/g, '"') : plain.exec(raw)![0];
    at = wrapped ? quoted.lastIndex : plain.lastIndex;
    rows[rows.length - 1].push(value);
    if (at === raw.length || raw[at] === '\n' && at + 1 === raw.length) break;
    if (raw[at++] === '\n') rows.push([]);
  }
  if (rows.some((row) => row.length !== rows[0].length)) throw new Error('Give the same number of columns in each row.');
  return rows;
}

function heading(t: DecisionTable, c: number) {
  if (c < t.inputs.length) return t.inputs[c].expression.text || `Input ${c + 1}`;
  c -= t.inputs.length;
  if (c < t.outputs.length) return t.outputs[c].name || t.outputs[c].label || `Output ${c + 1}`;
  return t.annotations[c - t.outputs.length].name || 'Note';
}

/** Check the whole range before any write. The preview names the physical rules, even for a merged cell. */
export function planPaste(t: DecisionTable, target: Rectangle, values: string[][]): PastePlan {
  const { top, left } = target;
  if (top < 0 || left < 0) throw new Error('Select the first rule cell for this range.');
  const width = values[0].length, height = values.length;
  if (target.height * target.width > 1 && (width !== target.width || height !== target.height)) {
    throw new Error(`The selection has ${target.height} rows and ${target.width} columns. The clipboard has ${height} rows and ${width} columns. Select one starting cell or a range of the same size.`);
  }
  if (top + height > t.rules.length || left + width > t.inputs.length + t.outputs.length + t.annotations.length) {
    throw new Error('This range goes past the last rule or column. Add the missing rules or columns first.');
  }
  const changes: CellChange[] = [];
  values.forEach((row, i) => row.forEach((value, j) => {
    const r = top + i, c = left + j;
    const before = cellText(t, r, c);
    const after = c < t.inputs.length && !value.trim() ? '-' : value;
    if (before !== after) changes.push({ r, c, label: heading(t, c), before, after });
  }));
  return { top, left, height, width, changes };
}

/** A single editor command. Keep cell ids, descriptions and annotations outside the range. */
export function applyPaste(t: DecisionTable, plan: PastePlan) {
  for (const { r, c, before } of plan.changes) {
    const rule = t.rules[r];
    const out = c - t.inputs.length;
    if (!rule || (out < 0 ? !rule.inputEntries[c] : out < t.outputs.length ? !rule.outputEntries[out] : !t.annotations[out - t.outputs.length])
      || cellText(t, r, c) !== before) return 'The table changed or a cell is missing. Check the table and paste again.';
  }
  for (const { r, c, after } of plan.changes) {
    const rule = t.rules[r];
    const out = c - t.inputs.length;
    if (out < 0) rule.inputEntries[c].text = after;
    else if (out < t.outputs.length) rule.outputEntries[out].text = after;
    else {
      const note = out - t.outputs.length;
      while (rule.annotationEntries.length <= note) rule.annotationEntries.push('');
      rule.annotationEntries[note] = after;
    }
  }
}
