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
 */
import YAML from 'yaml';

export interface TestCase {
  name: string;
  description?: string;
  inputs: Record<string, any>;
  expect: Record<string, any>;
}
export interface TestsDoc {
  model?: string;
  cases: TestCase[];
  /** Other top-level keys of the file, kept and written back. */
  extra?: Record<string, unknown>;
}

export const testsPathFor = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '') + '.tests.yaml';
const isRecord = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseTests(text: string): { doc: TestsDoc; error?: string } {
  const empty: TestsDoc = { cases: [] };
  if (!text.trim()) return { doc: empty };
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e: any) { return { doc: empty, error: 'The test file is not valid YAML: ' + String(e.message).split('\n')[0] }; }
  if (!isRecord(raw)) return { doc: empty, error: 'The test file must start with "cases:".' };
  const { model, cases, ...extra } = raw;
  const doc: TestsDoc = { model: typeof model === 'string' ? model : undefined, cases: [], extra };
  for (const c of Array.isArray(cases) ? cases : []) {
    if (!isRecord(c)) continue;
    doc.cases.push({
      name: String(c.name ?? `Case ${doc.cases.length + 1}`),
      description: typeof c.description === 'string' ? c.description : undefined,
      inputs: isRecord(c.inputs) ? c.inputs : {},
      expect: isRecord(c.expect) ? c.expect : isRecord(c.expected) ? c.expected : {},
    });
  }
  return { doc };
}

export function stringifyTests(doc: TestsDoc, modelFile?: string): string {
  const out: Record<string, unknown> = { model: modelFile ?? doc.model, ...(doc.extra ?? {}) };
  if (!out.model) delete out.model;
  out.cases = doc.cases.map(c => {
    const o: Record<string, unknown> = { name: c.name };
    if (c.description) o.description = c.description;
    o.inputs = c.inputs;
    o.expect = c.expect;
    return o;
  });
  return YAML.stringify(out, { lineWidth: 0 });
}

const decimals = (n: number) => { const s = String(n); const i = s.indexOf('.'); return i < 0 || s.includes('e') ? 0 : s.length - i - 1; };

/**
 * Is the actual value what the test expects? Numbers are compared at the precision that the test
 * was written with: expected 1100.26 accepts 1100.2567. Everything else must be equal.
 */
export function matchesExpected(expected: unknown, actual: unknown): boolean {
  if (typeof expected === 'number' && typeof actual === 'number') {
    const d = decimals(expected);
    return Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)) || (d > 0 && Number(actual.toFixed(d)) === expected);
  }
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => matchesExpected(e, actual[i]));
  if (isRecord(expected)) return isRecord(actual) && Object.keys(expected).every(k => matchesExpected(expected[k], actual[k]));
  if (expected instanceof Date) return String(actual).startsWith(expected.toISOString().slice(0, 10));
  return expected === actual || (expected === null && actual === undefined);
}
