/**
 * Is a result what a test case expects? The workbench (the test cases of a model) and the decision script of an
 * APM package (`check`) use this one rule, so that a case passes in both or fails in both.
 */

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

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
