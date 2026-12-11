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
 * A duration or a time with an offset as one form, so that the forms of a test file and of the engine compare
 * (since 1.17.5): "PT36H" and "P1DT12H" are one duration, "P1Y0M" and "P1Y" too, "+00:00" is "Z".
 */
function sameText(expected: string, actual: string): boolean {
  if (expected === actual) return true;
  const ym = (t: string) => { const m = /^(-?)P(?:(\d+)Y)?(?:(\d+)M)?$/.exec(t); return m && (m[2] || m[3]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0)) : null; };
  const dt = (t: string) => {
    const m = /^(-?)P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(t);
    return m && (m[2] || m[3] || m[4] || m[5]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 86400 + Number(m[3] ?? 0) * 3600 + Number(m[4] ?? 0) * 60 + Number(m[5] ?? 0)) : null;
  };
  const a = ym(expected);
  if (a !== null) return a === ym(actual);
  const b = dt(expected);
  if (b !== null) return b === dt(actual);
  // a time or a date and time: the offset +00:00 (or -00:00) is Z
  const utc = (t: string) => (/\d{2}:\d{2}(:\d{2}(\.\d+)?)?[+-]00:00$/.test(t) ? t.slice(0, -6) + 'Z' : t);
  return utc(expected) === utc(actual);
}

/**
 * Is the actual value what the test expects? Numbers are compared at the precision that the test
 * was written with: expected 1100.26 accepts 1100.2567. A duration or a time can be written in another form of
 * the same value. Everything else must be equal.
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
  if (typeof expected === 'string' && typeof actual === 'string') return sameText(expected, actual);
  return expected === actual || (expected === null && actual === undefined);
}
