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

export const testsPathFor = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '') + '.tests.yaml';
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
 * The YAML library writes one space before a comment at the end of a line. A line that is the
 * same as a line of the source except for that space is written as it was in the source.
 */
function keepSpacing(source: string, text: string): string {
  const norm = (line: string) => line.replace(/\s+#/g, ' #').trimEnd();
  const known = new Map<string, string>();
  for (const line of source.split('\n')) { const n = norm(line); if (n !== line && !known.has(n)) known.set(n, line.replace(/\r$/, '')); }
  if (!known.size) return text;
  return text.split('\n').map(line => known.get(norm(line)) ?? line).join('\n');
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
