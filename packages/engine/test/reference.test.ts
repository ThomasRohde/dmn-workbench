/**
 * Second check: the same expressions go through feelin (another FEEL engine, used here only
 * as a test reference) and the results must be the same.
 *
 * Left out on purpose, because the reference differs from the DMN standard there:
 * `instance of` (the reference gives false for `1 instance of number`), and the names of days
 * and months (the reference gives them in the language of the computer, the standard says English),
 * and a duration divided by a duration (the reference, from version 8, gives null; the standard
 * says a number).
 */
import { describe, expect, it } from 'vitest';
import { evaluate as feelinEvaluate, unaryTest as feelinUnaryTest } from 'feelin';
import { evaluateFeel, evaluateUnaryTests } from '../src';

const context = {
  'Loan request': { amount: 100000, rate: 0.05, months: 120 },
  Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668, name: 'Ann Lee' },
  orders: [
    { id: 1, amount: 120.5, status: 'open' },
    { id: 2, amount: 80, status: 'closed' },
    { id: 3, amount: 310.25, status: 'open' },
  ],
  limit: 100,
  flag: true,
  nothing: null,
};

const expressions = [
  '1 + 2 * 3 - 4 / 2',
  '(1 + 2) * (3 - 4)',
  '2 ** 3 ** 2',
  '10 / 4',
  '-limit + 1',
  'limit > 99 and flag',
  'flag or nothing',
  'nothing and false',
  'nothing = null',
  '"abc" + "def"',
  'Loan request.amount * Loan request.rate / 12',
  'Applicant.monthly income * 0.35',
  'Applicant.age >= 18 and Applicant.credit score in [620..720)',
  'if Applicant.age < 25 then "young" else "adult"',
  'Applicant.age between 30 and 40',
  'Applicant.credit score in (< 600, >= 650)',
  'orders[1].amount',
  'orders[-1].id',
  'orders[status = "open"].amount',
  'orders[amount > limit].id',
  'orders.status',
  'count(orders[status = "open"])',
  'sum(orders.amount)',
  'min(orders.amount)',
  'max(orders.amount)',
  'mean([1, 2, 3, 4])',
  'median([4, 1, 3, 2])',
  'for o in orders return o.amount * 2',
  'for i in 1..4 return i * i',
  'for x in [1, 2], y in [3, 4] return x * y',
  'some o in orders satisfies o.amount > 300',
  'every o in orders satisfies o.amount > 100',
  '{a: 1, b: a + 1, c: b * 2}',
  '{a: {b: [1, 2, 3]}}.a.b[2]',
  '[1, 2, 3][item > 1]',
  'append([1, 2], 3)',
  'concatenate([1], [2, 3])',
  'reverse([1, 2, 3])',
  'sublist([1, 2, 3, 4], 2, 2)',
  'index of([1, 2, 3, 2], 2)',
  'distinct values([1, 2, 2, 3, 1])',
  'flatten([1, [2, [3, 4]]])',
  'union([1, 2], [2, 3])',
  'insert before([1, 3], 2, 2)',
  'remove([1, 2, 3], 1)',
  'list contains([1, 2, 3], 3)',
  'sort([3, 1, 2], function(a, b) a > b)',
  'all([true, flag])',
  'any([false, nothing])',
  'string length(Applicant.name)',
  'upper case(Applicant.name)',
  'substring(Applicant.name, 1, 3)',
  'substring before(Applicant.name, " ")',
  'substring after(Applicant.name, " ")',
  'contains(Applicant.name, "Lee")',
  'starts with(Applicant.name, "Ann")',
  'ends with(Applicant.name, "x")',
  'matches(Applicant.name, "^A.*e$")',
  'replace(Applicant.name, "n+", "N")',
  'split(Applicant.name, " ")',
  'string join(["a", "b"], "-")',
  'decimal(1.115, 2)',
  'floor(1.7)',
  'ceiling(1.2)',
  'round up(5.5, 0)',
  'round down(-5.5, 0)',
  'round half up(-5.5, 0)',
  'round half down(5.5, 0)',
  'abs(-4.5)',
  'modulo(-7, 3)',
  'sqrt(81)',
  'odd(3)',
  'even(3)',
  'number("12.5")',
  'string(12.5)',
  'not(flag)',
  'date("2026-03-15").month',
  'date("2026-03-15").weekday',
  'day of year(date("2026-03-15"))',
  'week of year(date("2026-03-15"))',
  'date("2026-03-15") < date("2026-04-01")',
  'date("2026-03-15") + duration("P1M") = date("2026-04-15")',
  'date("2026-01-31") + duration("P1M") = date("2026-02-28")',
  'duration("P1D") + duration("PT12H") = duration("PT36H")',
  'duration("P1Y6M").years',
  'duration("P2DT5H").hours',
  'date and time("2026-03-15T10:30:00").hour',
  'time("10:30:15").second',
  'years and months duration(date("2020-01-15"), date("2026-03-15")).years',
  'before([1..5], [6..10])',
  'overlaps([1..5], [5..10])',
  'includes([1..10], 5)',
  'get value({a: 1}, "a")',
  'get entries({a: 1})',
  'context put({a: 1}, "b", 2)',
  'context merge([{a: 1}, {b: 2}])',
];

/** Our engine rounds to 15 digits and the reference does not, so numbers are compared on 12 digits. */
function sameDigits(v: unknown): unknown {
  if (typeof v === 'number') return Number(v.toPrecision(12));
  if (Array.isArray(v)) return v.map(sameDigits);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sameDigits(x)]));
  return v;
}

describe('same result as the reference engine (expressions)', () => {
  for (const text of expressions) {
    it(text, () => {
      const ours = evaluateFeel(text, context);
      expect(ours.issues.filter((i) => i.code === 'FEEL_SYNTAX')).toEqual([]);
      const reference = JSON.parse(JSON.stringify(feelinEvaluate(text, context)?.value ?? null));
      expect(sameDigits(ours.json)).toEqual(sameDigits(reference));
    });
  }
});

const tests: [string, unknown][] = [
  ['[620..720)', 668],
  ['[620..720)', 720],
  ['(620..720]', 620],
  ['< 620', 500],
  ['>= 720', 720],
  ['< 620, >= 720', 668],
  ['"open", "closed"', 'open'],
  ['"open", "closed"', 'lost'],
  ['not("open", "closed")', 'lost'],
  ['not(< 10)', 5],
  ['-', 'anything'],
  ['limit', 100],
  ['> limit', 101],
  ['<= limit / 2', 50],
  ['? > 10 and ? < 20', 15],
  ['? * 2 = limit', 50],
  ['starts with(?, "A")', 'Ann'],
  ['true', true],
  ['false', true],
  ['[1, 2, 3]', 2],
  ['5', 5],
  ['5', 6],
];

describe('same result as the reference engine (table cells)', () => {
  for (const [text, input] of tests) {
    it(`${JSON.stringify(input)} against "${text}"`, () => {
      const ours = evaluateUnaryTests(text, input, context);
      expect(ours.issues.filter((i) => i.code === 'FEEL_SYNTAX')).toEqual([]);
      const reference = feelinUnaryTest(text, { ...context, '?': input })?.value;
      expect(ours.matches).toBe(reference);
    });
  }
});
