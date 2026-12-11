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
 * The kind of a FEEL value that JSON gives as text, by its shape (the classes of the engine can come from another
 * bundle): a years and months duration, a days and time duration, or a time or a date and time.
 */
function temporalKind(feel: unknown): 'ym' | 'dt' | 'clock' | undefined {
  if (!feel || typeof feel !== 'object' || Array.isArray(feel)) return undefined;
  const o = feel as Record<string, unknown>;
  if (Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null) return undefined;
  if (typeof o.months === 'number') return 'ym';
  if (typeof o.seconds === 'number') return 'dt';
  if (typeof o.hour === 'number' && 'offset' in o) return 'clock';
  return undefined;
}

/**
 * A duration or a time with an offset as one form, so that the forms of a test file and of the engine compare
 * (since 1.17.5): "PT36H" and "P1DT12H" are one duration, "P1Y0M" and "P1Y" too, "+00:00" is "Z". Only for a
 * result that is a duration or a time (the FEEL value says so): a text result must be equal.
 */
function sameText(expected: string, actual: string, kind: 'ym' | 'dt' | 'clock' | undefined): boolean {
  if (expected === actual) return true;
  if (!kind) return false;
  const ym = (t: string) => { const m = /^(-?)P(?:(\d+)Y)?(?:(\d+)M)?$/.exec(t); return m && (m[2] || m[3]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0)) : null; };
  const dt = (t: string) => {
    const m = /^(-?)P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(t);
    return m && (m[2] || m[3] || m[4] || m[5]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 86400 + Number(m[3] ?? 0) * 3600 + Number(m[4] ?? 0) * 60 + Number(m[5] ?? 0)) : null;
  };
  if (kind === 'ym') { const a = ym(expected); return a !== null && a === ym(actual); }
  if (kind === 'dt') { const b = dt(expected); return b !== null && b === dt(actual); }
  // a time or a date and time: the offset +00:00 (or -00:00) is Z
  const utc = (t: string) => (/\d{2}:\d{2}(:\d{2}(\.\d+)?)?[+-]00:00$/.test(t) ? t.slice(0, -6) + 'Z' : t);
  return utc(expected) === utc(actual);
}

/**
 * The FEEL value of a result, by its name in `values` of an evaluation (a decision of the model before a decision
 * of an imported model with the same name, as in `values`). For the third argument of `matchesExpected`.
 */
export function feelValueOf(evaluation: { decisions: Record<string, { name: string; qualifiedName?: string; modelNamespace?: string; value: unknown }> }, name: string): unknown {
  let found: unknown;
  for (const d of Object.values(evaluation.decisions)) {
    if ((d.qualifiedName ?? d.name) !== name) continue;
    if (d.modelNamespace === undefined) return d.value;
    if (found === undefined) found = d.value;
  }
  return found;
}

/**
 * Is the actual value what the test expects? Numbers are compared at the precision that the test
 * was written with: expected 1100.26 accepts 1100.2567. A duration or a time can be written in another form of
 * the same value, when `feel` (the FEEL value of the result, as the engine gives it next to the JSON) says that
 * the result is a duration or a time. Everything else must be equal.
 */
export function matchesExpected(expected: unknown, actual: unknown, feel?: unknown): boolean {
  if (typeof expected === 'number') {
    const n = asNumber(actual);
    if (n === null) return false;
    const d = decimals(expected);
    // The room for rounding follows the size of the expected number: 1e-10 is not 0.
    return n === expected || Math.abs(n - expected) <= 1e-9 * Math.abs(expected) || (d > 0 && Number(n.toFixed(d)) === expected);
  }
  const list = Array.isArray(feel) ? feel : undefined;
  const context = isRecord(feel) && [Object.prototype, null].includes(Object.getPrototypeOf(feel)) ? feel : undefined;
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => matchesExpected(e, actual[i], list?.[i]));
  if (isRecord(expected)) return isRecord(actual) && Object.keys(expected).every(k => matchesExpected(expected[k], actual[k], context?.[k]));
  if (expected instanceof Date) return String(actual).startsWith(expected.toISOString().slice(0, 10));
  if (typeof expected === 'string' && typeof actual === 'string') return sameText(expected, actual, temporalKind(feel));
  return expected === actual || (expected === null && actual === undefined);
}
