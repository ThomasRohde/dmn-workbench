/**
 * The test file that sits next to a model: `<name>.tests.yaml`.
 *
 *   model: loan-pre-approval.dmn
 *   cases:
 *     - name: Medium risk, can pay
 *       inputs:            # by input data name
 *         Applicant: { age: 34, income: 5200, creditScore: 668 }
 *       expect:            # by decision name; only the decisions listed are checked
 *         Pre-approval: Approved
 *
 * Saving keeps the file as the user wrote it: comments, blank lines, the order of keys and the
 * `{ a: 1 }` style stay. Only the values that really changed are written again. To do this, the
 * parsed document remembers its source text and each case remembers which entry of the file it
 * came from (`origin`).
 */
import YAML, { isMap, isScalar, isSeq, type Document, type YAMLMap, type YAMLSeq } from 'yaml';

export interface TestCase {
  name: string;
  description?: string;
  inputs: Record<string, any>;
  expect: Record<string, any>;
  /** Position of this case in the `cases` list of the source text. Missing for a case that is new. */
  origin?: number;
}
export interface TestsDoc {
  model?: string;
  cases: TestCase[];
  /** Other top-level keys of the file, kept and written back. */
  extra?: Record<string, unknown>;
  /** The text of the file that this document was read from. */
  source?: string;
}

export { testsPathFor } from './companions';
const isRecord = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseTests(text: string): { doc: TestsDoc; error?: string } {
  const empty: TestsDoc = { cases: [] };
  if (!text.trim()) return { doc: empty };
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e) { return { doc: empty, error: 'The test file is not valid YAML: ' + String((e as Error).message).split('\n')[0] }; }
  if (!isRecord(raw)) return { doc: empty, error: 'The test file must start with "cases:".' };
  const { model, cases, ...extra } = raw;
  // A file whose cases are not a list (a missing "-", for example) is reported, not read as "no cases":
  // the next save would then write an empty list over the cases of the user.
  if (cases !== undefined && cases !== null && !Array.isArray(cases))
    return { doc: empty, error: 'The test file is not in the right form: "cases:" must be a list, and each case starts with "- name:".' };
  const notCases = Array.isArray(cases) ? cases.findIndex(c => !isRecord(c)) : -1;
  if (notCases >= 0) return { doc: empty, error: `The test file is not in the right form: case ${notCases + 1} must have a name, inputs and expected values.` };
  const doc: TestsDoc = { model: typeof model === 'string' ? model : undefined, cases: [], extra, source: text };
  (Array.isArray(cases) ? cases : []).forEach((c, origin) => {
    if (!isRecord(c)) return;
    doc.cases.push({
      name: String(c.name ?? `Case ${doc.cases.length + 1}`),
      description: typeof c.description === 'string' ? c.description : undefined,
      inputs: isRecord(c.inputs) ? c.inputs : {},
      expect: isRecord(c.expect) ? c.expect : isRecord(c.expected) ? c.expected : {},
      origin,
    });
  });
  return { doc };
}

/** A copy of a case that is a new case in the file. */
export function detachCase(c: TestCase): TestCase {
  const { origin: _origin, ...rest } = structuredClone(c);
  return rest;
}

function caseObject(c: TestCase): Record<string, unknown> {
  const o: Record<string, unknown> = { name: c.name };
  if (c.description) o.description = c.description;
  o.inputs = c.inputs ?? {};
  o.expect = c.expect ?? {};
  return o;
}

function freshText(doc: TestsDoc, modelFile?: string): string {
  const out: Record<string, unknown> = { model: modelFile ?? doc.model, ...(doc.extra ?? {}) };
  if (!out.model) delete out.model;
  out.cases = doc.cases.map(caseObject);
  return YAML.stringify(out, { lineWidth: 0 });
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isRecord(a)) {
    if (!isRecord(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(k => k in b && same(a[k], b[k]));
  }
  return false;
};

/**
 * Make `node` hold `value`, with as few changes as possible. Returns the node to use: the same
 * node when it could be changed in place, a new node when the kind of value changed.
 */
function syncNode(doc: Document, node: unknown, value: unknown): unknown {
  if (node && typeof (node as { toJSON?: unknown }).toJSON === 'function' && same((node as { toJSON(): unknown }).toJSON(), value)) return node;
  if (isMap(node) && isRecord(value)) {
    syncMap(doc, node as YAMLMap, value);
    return node;
  }
  if (isSeq(node) && Array.isArray(value)) {
    const seq = node as YAMLSeq;
    value.forEach((v, i) => { if (i < seq.items.length) seq.items[i] = syncNode(doc, seq.items[i], v); else seq.items.push(doc.createNode(v)); });
    seq.items.length = value.length;
    return node;
  }
  if (isScalar(node) && (value === null || typeof value !== 'object')) {
    node.value = value;
    // the old way of writing (plain, quoted) may not fit the new value: let the library choose again
    if (typeof value !== 'string') node.type = undefined;
    return node;
  }
  const made = doc.createNode(value) as { commentBefore?: string | null; comment?: string | null; spaceBefore?: boolean };
  const old = node as { commentBefore?: string | null; comment?: string | null; spaceBefore?: boolean } | null;
  if (old && typeof old === 'object') { made.commentBefore = old.commentBefore; made.comment = old.comment; made.spaceBefore = old.spaceBefore; }
  return made;
}

const keyOf = (pair: { key: unknown }) => (isScalar(pair.key) ? String(pair.key.value) : String(pair.key));

function syncMap(doc: Document, map: YAMLMap, value: Record<string, unknown>, rename: Record<string, string> = {}) {
  const wanted = new Map(Object.entries(value).map(([k, v]) => [rename[k] ?? k, v]));
  map.items = map.items.filter(pair => wanted.has(keyOf(pair)));
  for (const [key, v] of wanted) {
    const pair = map.items.find(p => keyOf(p) === key);
    if (pair) pair.value = syncNode(doc, pair.value, v) as typeof pair.value;
    else map.items.push(doc.createPair(key, v));
  }
}

/**
 * The text of the tests file. When the document came from a file, the text of that file is changed
 * in place, so comments and formatting stay. A document that was made here is written from nothing.
 */
export function stringifyTests(doc: TestsDoc, modelFile?: string): string {
  if (!doc.source?.trim()) return freshText(doc, modelFile);
  const text = changedText(doc, modelFile);
  // Nothing changed when the file, read again and written the same way, gives the same text. Then the file
  // stays as it is, character for character: the YAML library would write its own spacing.
  const read = parseTests(doc.source);
  if (!read.error && text === changedText(read.doc)) return doc.source;
  return (read.error ? null : inSource(doc, read.doc, text)) ?? text;
}

/** A value as text, to compare two values. Unlike JSON it keeps infinity and "not a number" apart from null. */
const asText = (value: unknown): string => JSON.stringify(value, (_key, v) => (typeof v === 'number' && !Number.isFinite(v) ? { '(number)': String(v) } : v));

export function sameTests(a: TestsDoc, b: TestsDoc, modelFile: string) {
  // Most edits touch only the DMN. Avoid parsing the original YAML again in that case.
  if (a.source === b.source && a.model === b.model && asText(a.cases) === asText(b.cases) && asText(a.extra) === asText(b.extra)) return true;
  return stringifyTests(a, modelFile) === stringifyTests(b, modelFile);
}

/** The text of a tests file, cut at its cases: what is before the first case, each case with the lines before it, and the rest. */
function cutAtCases(text: string): { head: string; cases: string[]; tail: string; column: number } | null {
  let ydoc: Document;
  try { ydoc = YAML.parseDocument(text); } catch { return null; }
  if (ydoc.errors.length || !isMap(ydoc.contents)) return null;
  const seq = (ydoc.contents as YAMLMap).get('cases', true) as unknown;
  if (!isSeq(seq) || (seq as YAMLSeq).flow || !(seq as YAMLSeq).items.length) return null;
  const starts: number[] = [];
  const ends: number[] = [];
  let column = -1;
  for (const item of (seq as YAMLSeq).items) {
    const range = isMap(item) ? (item as YAMLMap).range : null;
    if (!range) return null;
    // the "-" of the case must be the first thing on its line, and all cases must start in the same column
    let dash = range[0] - 1;
    while (dash >= 0 && text[dash] === ' ') dash--;
    if (text[dash] !== '-') return null;
    const lineStart = text.lastIndexOf('\n', dash - 1) + 1;
    if (text.slice(lineStart, dash).trim() !== '') return null;
    if (column >= 0 && column !== dash - lineStart) return null;
    column = dash - lineStart;
    let end = range[1];
    if (end > 0 && text[end - 1] !== '\n') { const next = text.indexOf('\n', end); end = next < 0 ? text.length : next + 1; }
    if (starts.length && lineStart < ends[ends.length - 1]) return null;
    starts.push(lineStart);
    ends.push(end);
  }
  return { head: text.slice(0, starts[0]), cases: starts.map((start, i) => text.slice(i ? ends[i - 1] : start, ends[i])), tail: text.slice(ends[ends.length - 1]), column };
}

/**
 * The new text, made from the text of the file: a case that did not change is copied from the file as it is,
 * with its layout. Only a case that changed, or a new case, comes from `written` (the text that the YAML library
 * wrote). Gives null when the file cannot be cut at its cases; then `written` is used.
 */
function inSource(doc: TestsDoc, inFile: TestsDoc, written: string): string | null {
  const source = doc.source!;
  if (doc.model !== undefined && inFile.model !== doc.model) return null;
  const old = cutAtCases(source);
  const now = cutAtCases(written);
  if (!old || !now || now.cases.length !== doc.cases.length || old.cases.length !== inFile.cases.length) return null;
  // what is around the cases (the name of the model, other keys) must say the same in both texts
  try { if (asText(YAML.parse(old.head + old.tail)) !== asText(YAML.parse(now.head + now.tail))) return null; } catch { return null; }
  const shift = old.column - now.column;
  const moved = (text: string) => text.split('\n').map(line => (!line.trim() ? line : shift >= 0 ? ' '.repeat(shift) + line : line.replace(new RegExp(`^ {0,${-shift}}`), ''))).join('\n');
  const closed = (text: string) => (text === '' || text.endsWith('\n') ? text : text + '\n');
  const used = new Set<number>();
  // made once: a save that changes many cases must not read the whole file again for each of them
  const spacing = spacingOf(source);
  const out = doc.cases.map((c, i) => {
    const before = c.origin !== undefined && !used.has(c.origin) ? inFile.cases[c.origin] : undefined;
    if (before) used.add(c.origin!);
    if (before && asText(caseObject(before)) === asText(caseObject(c))) return closed(old.cases[c.origin!]);
    return closed(keepSpacing(spacing, moved(now.cases[i])));
  });
  let text = closed(old.head) + out.join('') + old.tail;
  if (!source.endsWith('\n') && old.tail === '') text = text.replace(/\n$/, '');
  // the check: the text must read as what the YAML library wrote
  try { if (asText(YAML.parse(text)) !== asText(YAML.parse(written))) return null; } catch { return null; }
  return text;
}

function changedText(doc: TestsDoc, modelFile?: string): string {
  if (!doc.source?.trim()) return freshText(doc, modelFile);
  let ydoc: Document;
  try {
    ydoc = YAML.parseDocument(doc.source, { keepSourceTokens: false });
    if (ydoc.errors.length || !isMap(ydoc.contents)) return freshText(doc, modelFile);
  } catch { return freshText(doc, modelFile); }
  const root = ydoc.contents as YAMLMap;

  if (modelFile && root.get('model') !== modelFile) {
    if (root.has('model')) root.set('model', modelFile);
    else root.items.unshift(ydoc.createPair('model', modelFile));
  }

  let seq = root.get('cases', true) as unknown;
  if (!isSeq(seq)) {
    if (!doc.cases.length && !root.has('cases')) return String(ydoc);
    seq = ydoc.createNode([]);
    root.set('cases', seq);
  }
  const list = seq as YAMLSeq;
  const old = [...list.items];
  const used = new Set<number>();
  const items: unknown[] = [];
  for (const c of doc.cases) {
    const source = c.origin !== undefined && !used.has(c.origin) ? old[c.origin] : undefined;
    if (isMap(source)) {
      used.add(c.origin!);
      const map = source as YAMLMap;
      // a file can say `expected:` instead of `expect:`; keep the word that the file uses
      const rename: Record<string, string> = map.has('expected') && !map.has('expect') ? { expect: 'expected' } : {};
      const value = caseObject(c);
      // keys of the case that the workbench does not know stay as they are
      for (const pair of map.items) { const k = keyOf(pair); if (!(k in value) && k !== 'expected' && k !== 'description') value[k] = (pair.value as { toJSON(): unknown } | null)?.toJSON?.() ?? null; }
      syncMap(ydoc, map, value, rename);
      items.push(map);
    } else {
      items.push(ydoc.createNode(caseObject(c)));
    }
  }
  list.items = items;
  if (list.flow && items.length) list.flow = false;
  return keepSpacing(doc.source, ydoc.toString({ lineWidth: 0 }));
}

/**
 * A line without the spacing that the YAML library chooses by itself: the spaces before a comment at the end of
 * the line, and the spaces around the brackets and commas of a list or map that is written on one line
 * (`{"a":1,"b":[2,3]}`). Text in quotes stays as it is.
 */
function withoutOwnSpacing(line: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' || c === "'") {
      let end = i + 1;
      while (end < line.length && line[end] !== c) end += c === '"' && line[end] === '\\' ? 2 : 1;
      out += line.slice(i, end + 1);
      i = end;
    } else if (c === '{' || c === '[') {
      // a bracket opens a list or map only where a value starts: at the start of the line, or after ":" or "-"
      if (depth || /(^|:|-)\s*$/.test(out)) { depth++; out += c; while (line[i + 1] === ' ') i++; }
      else out += c;
    } else if (depth && (c === '}' || c === ']')) {
      depth--;
      out = out.replace(/ +$/, '') + c;
    } else if (depth && c === ',') {
      out = out.replace(/ +$/, '') + c;
      while (line[i + 1] === ' ') i++;
    } else if (depth && c === ':' && /["']$/.test(out)) {
      out += c;
      while (line[i + 1] === ' ') i++;
    } else if (!depth && c === '#' && /\s$/.test(out)) {
      return out.trimEnd() + ' ' + line.slice(i).trimEnd();
    } else out += c;
  }
  return out.trimEnd();
}

/**
 * The YAML library writes its own spacing: one space before a comment at the end of a line, and spaces inside
 * a list or map on one line. A line that is the same as a line of the source except for that spacing is written
 * as it was in the source.
 */
function spacingOf(source: string): Map<string, string> {
  const norm = withoutOwnSpacing;
  const known = new Map<string, string>();
  for (const line of source.split('\n')) { const n = norm(line); if (n !== line && !known.has(n)) known.set(n, line.replace(/\r$/, '')); }
  return known;
}
function keepSpacing(source: string | Map<string, string>, text: string): string {
  const norm = withoutOwnSpacing;
  const known = typeof source === 'string' ? spacingOf(source) : source;
  if (!known.size) return text;
  const kept = text.split('\n').map(line => known.get(norm(line)) ?? line).join('\n');
  if (kept === text) return text;
  // The check: the text must still say the same. A line inside a block of text (`text: |`) is a value, not
  // layout, and a change of only its spaces is a real change.
  try { if (asText(YAML.parse(kept)) === asText(YAML.parse(text))) return kept; } catch { /* use the text as written */ }
  return text;
}

/** A number from the engine or from a test file. The engine can give a long decimal as text. */
function asNumber(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v)) return Number(v);
  return null;
}
const decimals = (n: number) => { const s = String(n); const i = s.indexOf('.'); return i < 0 || s.includes('e') ? 0 : s.length - i - 1; };

/**
 * Is the actual value what the test expects? Numbers are compared at the precision that the test
 * was written with: expected 1100.26 accepts 1100.2567. Everything else must be equal.
 */
export function matchesExpected(expected: unknown, actual: unknown): boolean {
  if (typeof expected === 'number') {
    const n = asNumber(actual);
    if (n === null) return false;
    const d = decimals(expected);
    // The room for rounding follows the size of the expected number: 1e-10 is not 0.
    return n === expected || Math.abs(n - expected) <= 1e-9 * Math.abs(expected) || (d > 0 && Number(n.toFixed(d)) === expected);
  }
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => matchesExpected(e, actual[i]));
  if (isRecord(expected)) return isRecord(actual) && Object.keys(expected).every(k => matchesExpected(expected[k], actual[k]));
  if (expected instanceof Date) return String(actual).startsWith(expected.toISOString().slice(0, 10));
  return expected === actual || (expected === null && actual === undefined);
}
