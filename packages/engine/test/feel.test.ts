import { describe, expect, it } from 'vitest';
import { checkFeel, evaluateFeel, evaluateUnaryTests, formatValue, renameInFeel, unknownNamesInFeel } from '../src';

/** Evaluates and shows the result as FEEL text. */
function feel(text: string, context?: Record<string, unknown>): string {
  const r = evaluateFeel(text, context, { now: new Date('2026-12-01T10:30:00Z') });
  const errors = r.issues.filter((i) => i.code === 'FEEL_SYNTAX');
  if (errors.length) throw new Error(`${text}: ${errors[0].message}`);
  return formatValue(r.value);
}

function table(cases: [string, string][], context?: Record<string, unknown>) {
  for (const [text, expected] of cases) {
    it(`${text}  →  ${expected}`, () => expect(feel(text, context)).toBe(expected));
  }
}

describe('numbers', () => {
  table([
    ['1 + 2', '3'],
    ['0.1 + 0.2', '0.3'],
    ['1.1 * 3', '3.3'],
    ['10 / 4', '2.5'],
    ['1 / 3', '0.3333333333333333333333333333333333'],
    ['2 ** 10', '1024'],
    ['2 ** -1', '0.5'],
    ['-3 ** 2', '9'],
    ['2 + 3 * 4', '14'],
    ['(2 + 3) * 4', '20'],
    ['10 - 4 - 3', '3'],
    ['-5 + 2', '-3'],
    ['.5 + .25', '0.75'],
    ['1e3', '1000'],
    ['1 / 0', 'null'],
    ['1 + null', 'null'],
    ['1 + "a"', 'null'],
    ['decimal(2.5, 0)', '2'],
    ['decimal(3.5, 0)', '4'],
    ['decimal(1/3, 2)', '0.33'],
    ['round half up(2.5)', '3'],
    ['round half up(-2.5)', '-3'],
    ['round half down(2.5)', '2'],
    ['round up(1.121, 2)', '1.13'],
    ['round down(-1.129, 2)', '-1.12'],
    ['round half up(1.005, 2)', '1.01'],
    ['floor(-1.5)', '-2'],
    ['ceiling(1.2)', '2'],
    ['floor(1.56, 1)', '1.5'],
    ['abs(-3)', '3'],
    ['modulo(12, 5)', '2'],
    ['modulo(-12, 5)', '3'],
    ['modulo(12, -5)', '-3'],
    ['sqrt(16)', '4'],
    ['sqrt(-1)', 'null'],
    ['odd(5)', 'true'],
    ['even(5)', 'false'],
    ['number("1 000,5", " ", ",")', '1000.5'],
    ['number("abc")', 'null'],
  ]);
});

describe('numbers have 34 digits', () => {
  table([
    ['0.1 + 0.2 = 0.3', 'true'],
    ['0.1 * 3', '0.3'],
    ['1 / 3 * 3', '0.9999999999999999999999999999999999'],
    ['2 / 3', '0.6666666666666666666666666666666667'],
    ['-2 / 3', '-0.6666666666666666666666666666666667'],
    ['1 / 7', '0.1428571428571428571428571428571429'],
    ['100 / 8', '12.5'],
    ['2 ** 100', '1267650600228229401496703205376'],
    ['2 ** 0.5', '1.4142135623731'],
    ['10 ** -3', '0.001'],
    ['12345678901234567890 + 1', '12345678901234567891'],
    ['12345678901234567890.123456789 * 2', '24691357802469135780.246913578'],
    ['0.1234567890123456789012345678901234', '0.1234567890123456789012345678901234'],
    ['1.00000000000000000001 > 1', 'true'],
    ['1.00000000000000000001 = 1.00000000000000000001', 'true'],
    ['1.00000000000000000001 - 1', '0.00000000000000000001'],
    ['999999999999999 + 1', '1000000000000000'],
    ['1000000000000000 * 1000000000000000', '1000000000000000000000000000000'],
    ['0.000001 * 0.000001', '0.000000000001'],
    ['decimal(1 / 3, 20)', '0.33333333333333333333'],
    ['round half up(2 / 3, 30)', '0.666666666666666666666666666667'],
    ['floor(12345678901234567890.9)', '12345678901234567890'],
    ['abs(-12345678901234567890.5)', '12345678901234567890.5'],
    ['modulo(12345678901234567891, 10)', '1'],
    ['sum([0.1, 0.2, 0.3, 0.4])', '1'],
    ['sum([12345678901234567890, 0.5])', '12345678901234567890.5'],
    ['product([1.1, 1.1, 1.1])', '1.331'],
    ['mean([0.1, 0.2])', '0.15'],
    ['max([1 / 3, 0.3333])', '0.3333333333333333333333333333333333'],
    ['number("0.12345678901234567890")', '0.1234567890123456789'],
    ['string(1 / 3)', '"0.3333333333333333333333333333333333"'],
    ['(1 / 3) instance of number', 'true'],
    ['1 / 3 in [0.33..0.34]', 'true'],
    ['[3, 1 / 3, 2][item < 1]', '[0.3333333333333333333333333333333333]'],
    ['sqrt(1 / 4)', '0.5'],
    ['duration("P3D") * (1 / 3)', 'duration("P1D")'],
    ['1e-7 + 0', '0.0000001'],
    ['1.5e3 * 2', '3000'],
    ['0 / 5', '0'],
    ['-0.5 + 0.5', '0'],
  ]);

  it('keeps all digits of a value that a list function only compares or passes on', () => {
    expect(evaluateFeel('list contains([0.1234567890123456789], 0.1234567890123456789)').json).toBe(true);
    expect(evaluateFeel('index of([1, 0.1234567890123456789], 0.1234567890123456789)').json).toEqual([2]);
    expect(formatValue(evaluateFeel('insert before([1], 1, 0.1234567890123456789)').value)).toBe('[0.1234567890123456789, 1]');
    expect(evaluateFeel('sqrt(0.25000000000000000000)').json).toBe(0.5);
  });

  it('counts the mode on exact numbers', () => {
    expect(formatValue(evaluateFeel('mode([9007199254740992, 9007199254740993, 1, 1])').value)).toBe('[1]');
    expect(formatValue(evaluateFeel('mode([0.1234567890123456781, 0.1234567890123456781, 0.1234567890123456782])').value)).toBe('[0.1234567890123456781]');
    expect(evaluateFeel('mode([6, 1, 9, 6, 1])').json).toEqual([1, 6]);
    expect(evaluateFeel('mode([])').json).toEqual([]);
  });

  it('checks odd and even on exact whole numbers', () => {
    expect(evaluateFeel('odd(9007199254740993)').json).toBe(true);
    expect(evaluateFeel('even(9007199254740993)').json).toBe(false);
    expect(evaluateFeel('even(12345678901234567890)').json).toBe(true);
    expect(evaluateFeel('[odd(-3), even(-3), odd(0), even(0)]').json).toEqual([true, false, false, true]);
    expect(evaluateFeel('odd(2.5)').issues[0].code).toBe('BAD_ARGUMENT');
  });

  it('keeps exact values in the median, and very small or very large numbers', () => {
    expect(evaluateFeel('median([0.1234567890123456789]) = 0.1234567890123456789').json).toBe(true);
    expect(formatValue(evaluateFeel('median([1, 0.1234567890123456789, 0.1234567890123456791, 0])').value)).toBe('0.123456789012345679');
    expect(evaluateFeel('median([6, 1, 2, 3])').json).toBe(2.5);
    expect(evaluateFeel('(1e-200 * 1e-200) / 1e-200 = 1e-200').json).toBe(true);
    expect(evaluateFeel('1e-200 * 1e-200 > 0').json).toBe(true);
    expect(evaluateFeel('(1e200 * 1e200) / 1e200 = 1e200').json).toBe(true);
    expect(evaluateFeel('1e-200 * 0').json).toBe(0);
  });

  it('takes the modulo without a rounded quotient, and adds a tiny number to zero', () => {
    expect(evaluateFeel('modulo(1e40, 3)').json).toBe(1);
    expect(evaluateFeel('modulo(1e40, 7)').json).toBe(4);
    expect(evaluateFeel('[modulo(12, 5), modulo(-12, 5), modulo(12, -5), modulo(-12, -5)]').json).toEqual([2, 3, -3, -2]);
    expect(evaluateFeel('[modulo(5.5, 2), modulo(-5.5, 2), modulo(1, 0.3), modulo(10.1, 0)]').json).toEqual([1.5, 0.5, 0.1, null]);
    expect(evaluateFeel('1e-5990 = (0 + 1e-5990)').json).toBe(true);
    expect(evaluateFeel('sum([1e-5990]) = 1e-5990').json).toBe(true);
    expect(evaluateFeel('1e-5990 - 0 = 1e-5990').json).toBe(true);
  });

  it('calculates the standard deviation on exact values', () => {
    expect(evaluateFeel('stddev([9007199254740992, 9007199254740993])').json).toBeCloseTo(0.707106781186548, 12);
    expect(evaluateFeel('stddev(2, 4, 7, 5)').json).toBe(2.08166599946613);
  });

  it('refuses a number literal beyond 1e6000 or 1e-6000, and number() of such a text gives null', () => {
    for (const text of ['1e6001 + 1', '1e-6001', '-1e6001 > 1']) {
      const r = evaluateFeel(text);
      expect(r.value).toBe(null);
      expect(r.issues[0]).toMatchObject({ code: 'FEEL_SYNTAX' });
      expect(r.issues[0].message).toContain('too large or too small');
    }
    expect(evaluateFeel('1e6000 * 10').value).toBe(null);
    expect(evaluateFeel('number("1e1000000")').value).toBe(null);
    expect(evaluateFeel('number("1e1000000")').issues).toEqual([]);
  });

  it('gives no duration beyond 2^53 - 1 months or seconds (no Infinity, no lost digits)', () => {
    for (const text of ['duration("P1Y") * 1e400', 'duration("PT1S") * 1e400', 'duration("P1Y") * 123456789012345678', 'duration("PT1S") / 1e-400']) {
      const r = evaluateFeel(text);
      expect(r.value, text).toBe(null);
      expect(r.issues[0]).toMatchObject({ code: 'NO_RESULT' });
      expect(r.issues[0].message).not.toContain('Division by zero');
    }
    expect(evaluateFeel('duration("P99999999999999999Y")').value).toBe(null);
    expect(evaluateFeel('duration("P1Y") / 0').issues[0].message).toBe('Division by zero.');
    expect(evaluateFeel('duration("P1Y") * 0.5').json).toBe('P6M');
    expect(evaluateFeel('duration("PT9007199254740991S")').value).not.toBe(null);
    expect(evaluateFeel('date("2024-01-01") + duration("P750599937895082Y")').value).toBe(null);
  });

  it('keeps fractions of a second exact in date and time sums and in duration text', () => {
    expect(evaluateFeel('date and time("2026-12-11T12:00:00.1") - date and time("2026-12-11T12:00:00")').json).toBe('PT0.1S');
    expect(evaluateFeel('date and time("2026-12-11T12:00:00.1") - date and time("2026-12-11T12:00:00") >= duration("PT0.1S")').value).toBe(true);
    expect(evaluateFeel('time("12:00:00.1") - time("12:00:00")').json).toBe('PT0.1S');
    expect(evaluateFeel('date and time("2026-12-11T12:00:00") + duration("PT0.1S")').json).toBe('2026-12-11T12:00:00.1');
    expect(evaluateFeel('time("12:00:00.3") + duration("PT0.1S") = time("12:00:00.4")').value).toBe(true);
    expect(evaluateFeel('time("23:59:59.9") + duration("PT0.2S")').json).toBe('00:00:00.1');
    expect(evaluateFeel('duration("PT0.15S") + duration("-P2D")').json).toBe('-P1DT23H59M59.85S');
    expect(evaluateFeel('time("12:00:00.000000001")').json).toBe('12:00:00.000000001');
  });

  it('says when a number is too large or too small for a binary function', () => {
    const r = evaluateFeel('sqrt(1e400)');
    expect(r.value).toBe(null);
    expect(r.issues[0]).toMatchObject({ code: 'BAD_ARGUMENT' });
    expect(r.issues[0].message).toContain('too large or too small for this function');
    expect(evaluateFeel('log(1e400)').value).toBe(null);
    expect(evaluateFeel('exp(1e-400)').value).toBe(null);
    // a result beyond the binary numbers (Infinity) is no value, with a message
    const e = evaluateFeel('exp(1000)');
    expect(e.value).toBe(null);
    expect(e.issues[0]).toMatchObject({ code: 'BAD_ARGUMENT', message: 'exp: the result is too large for a number.' });
    expect(evaluateFeel('exp(709)').json).toBe(8.21840746155497e307);
    expect(evaluateFeel('sqrt(0.25000000000000000000)').json).toBe(0.5);
    // the same for a power that is not a whole number
    const p = evaluateFeel('1e-400 ** 0.5');
    expect(p.value).toBe(null);
    expect(p.issues[0].code).toBe('NO_RESULT');
    expect(evaluateFeel('1e400 ** 0.5').value).toBe(null);
    expect(evaluateFeel('2 ** 0.5').json).toBe(1.4142135623731);
    expect(evaluateFeel('1e-400 ** 2 = 1e-800').json).toBe(true);
  });

  it('adds a duration to a date and time in a named zone as time that passes', () => {
    // the clocks go forward in Berlin on 29 March 2026
    expect(evaluateFeel('string(date and time("2026-03-28T12:00:00@Europe/Berlin") + duration("PT24H"))').json).toBe('2026-03-29T13:00:00@Europe/Berlin');
    expect(evaluateFeel('(date and time("2026-03-28T12:00:00@Europe/Berlin") + duration("PT24H")) - date and time("2026-03-28T12:00:00@Europe/Berlin") = duration("PT24H")').json).toBe(true);
    expect(evaluateFeel('string(date and time("2026-03-29T13:00:00@Europe/Berlin") - duration("PT24H"))').json).toBe('2026-03-28T12:00:00@Europe/Berlin');
    // the clocks go back on 25 October 2026
    expect(evaluateFeel('string(date and time("2026-10-24T12:00:00@Europe/Berlin") + duration("P1D"))').json).toBe('2026-10-25T11:00:00@Europe/Berlin');
    // a fixed offset and no zone stay as before
    expect(evaluateFeel('string(date and time("2026-03-28T12:00:00+01:00") + duration("PT24H"))').json).toBe('2026-03-29T12:00:00+01:00');
    expect(evaluateFeel('string(date and time("2026-03-28T12:00:00") + duration("PT24H"))').json).toBe('2026-03-29T12:00:00');
  });

  it('treats a calculated list position as a position', () => {
    expect(evaluateFeel('[10,20][3 - 1]').json).toBe(20);
    const zero = evaluateFeel('[10,20][1 - 1]');
    expect(zero.value).toBe(null);
    expect(zero.issues[0].code).toBe('BAD_INDEX');
    expect(evaluateFeel('[10,20][1 / 2]').issues[0].code).toBe('BAD_INDEX');
    expect(evaluateFeel('[][2 - 1]').value).toBe(null);
    expect(evaluateFeel('[10,20][5 - 1]').value).toBe(null);
    // a condition is still a condition
    expect(evaluateFeel('[10,20,30][item > 15]').json).toEqual([20, 30]);
    expect(evaluateFeel('[{a: 1}, {a: 2}][a + 1 > 2]').json).toEqual([{ a: 2 }]);
  });

  it('calculates stddev for very large and very small numbers', () => {
    expect(evaluateFeel('stddev([0, 1e200])').json).toBeCloseTo(7.07106781186548e199, -186);
    expect(evaluateFeel('stddev([0, 1e-200])').json).toBeCloseTo(7.07106781186548e-201, 213);
    expect(evaluateFeel('stddev([0, 1e-200])').json).not.toBe(0);
    expect(evaluateFeel('stddev([5, 5, 5])').json).toBe(0);
  });

  it('gives plain JSON numbers to the host', () => {
    expect(evaluateFeel('1 / 3').json).toBe(1 / 3);
    expect(evaluateFeel('12345678901234567890 + 1').json).toBe(12345678901234567891);
    expect(evaluateFeel('0.1 + 0.2').json).toBe(0.3);
  });
});

describe('strings', () => {
  table([
    ['"a" + "b"', '"ab"'],
    ['"say \\"hi\\""', '"say \\"hi\\""'],
    ['string length("héllo")', '5'],
    ['substring("foobar", 3)', '"obar"'],
    ['substring("foobar", 3, 3)', '"oba"'],
    ['substring("foobar", -2, 1)', '"a"'],
    ['upper case("aBc")', '"ABC"'],
    ['lower case("aBc")', '"abc"'],
    ['substring before("foobar", "bar")', '"foo"'],
    ['substring after("foobar", "ob")', '"ar"'],
    ['replace("abcd", "(ab)|(a)", "[1=$1][2=$2]")', '"[1=ab][2=]cd"'],
    ['contains("foobar", "ob")', 'true'],
    ['starts with("foobar", "fo")', 'true'],
    ['ends with("foobar", "r")', 'true'],
    ['matches("foobar", "^fo*b")', 'true'],
    ['matches("FOO", "foo", "i")', 'true'],
    ['split("John Doe", "\\\\s")', '["John", "Doe"]'],
    ['split("a;b;c;;", ";")', '["a", "b", "c", "", ""]'],
    ['string join(["a", "b", "c"], ", ")', '"a, b, c"'],
    ['string join(["a", null, "c"])', '"ac"'],
    ['string(1.5)', '"1.5"'],
    ['string(date("2026-01-31"))', '"2026-01-31"'],
    ['string([1, "a"])', '"[1, \\"a\\"]"'],
    ['"a" < "b"', 'true'],
  ]);
});

describe('logic and comparison', () => {
  table([
    ['true and false', 'false'],
    ['true and null', 'null'],
    ['false and null', 'false'],
    ['true or null', 'true'],
    ['false or null', 'null'],
    ['false or 1', 'null'],
    ['not(true)', 'false'],
    ['not(null)', 'null'],
    ['1 = 1', 'true'],
    ['1 != 2', 'true'],
    ['1 = "1"', 'null'],
    ['null = null', 'true'],
    ['1 = null', 'false'],
    ['1 < 2 and 2 <= 2 and 3 > 2 and 3 >= 3', 'true'],
    ['5 between 1 and 10', 'true'],
    ['5 between 6 and 10', 'false'],
    ['"b" between "a" and "c"', 'true'],
    ['if 1 > 2 then "a" else "b"', '"b"'],
    ['if null then "a" else "b"', '"b"'],
    ['[1, 2] = [1, 2]', 'true'],
    ['{a: 1, b: 2} = {b: 2, a: 1}', 'true'],
    ['1 instance of number', 'true'],
    ['"a" instance of number', 'false'],
    ['null instance of number', 'false'],
    ['[1, 2] instance of list<number>', 'true'],
    ['[1, "a"] instance of list<number>', 'false'],
    ['{a: 1} instance of context<a: number>', 'true'],
    ['date("2026-01-01") instance of date', 'true'],
    ['duration("P1D") instance of days and time duration', 'true'],
    ['date and time("2026-01-01T00:00:00") instance of date and time', 'true'],
  ]);
});

describe('in and ranges', () => {
  table([
    ['5 in [1..10]', 'true'],
    ['10 in [1..10)', 'false'],
    ['1 in (1..10]', 'false'],
    ['1 in ]1..10]', 'false'],
    ['10 in [1..10[', 'false'],
    ['5 in (< 3, > 4)', 'true'],
    ['5 in < 3', 'false'],
    ['5 in >= 5', 'true'],
    ['5 in [1, 5, 9]', 'true'],
    ['5 in 5', 'true'],
    ['"b" in ["a".."c"]', 'true'],
    ['5 in [1..10] and true', 'true'],
    ['date("2026-06-01") in [date("2026-01-01")..date("2026-12-31")]', 'true'],
    ['[1..5].start', '1'],
    ['[1..5).end included', 'false'],
    ['(> 5).start', '5'],
    ['before(1, 10)', 'true'],
    ['before([1..5], [6..10])', 'true'],
    ['before([1..5], [5..10])', 'false'],
    ['before([1..5), [5..10])', 'true'],
    ['after([6..10], [1..5])', 'true'],
    ['meets([1..5], [5..10])', 'true'],
    ['met by([5..10], [1..5])', 'true'],
    ['overlaps([1..5], [3..8])', 'true'],
    ['overlaps([1..5), [5..8])', 'false'],
    ['overlaps before([1..5], [3..8])', 'true'],
    ['overlaps after([3..8], [1..5])', 'true'],
    ['finishes(10, [1..10])', 'true'],
    ['finishes([5..10], [1..10])', 'true'],
    ['finished by([1..10], 10)', 'true'],
    ['includes([1..10], 5)', 'true'],
    ['includes([1..10], [4..6])', 'true'],
    ['during(5, [1..10])', 'true'],
    ['starts(1, [1..10])', 'true'],
    ['starts([1..5], [1..10])', 'true'],
    ['started by([1..10], [1..5])', 'true'],
    ['coincides([1..5], [1..5])', 'true'],
    ['coincides(5, 5)', 'true'],
  ]);
});

describe('lists', () => {
  table([
    ['[1, 2, 3][1]', '1'],
    ['[1, 2, 3][-1]', '3'],
    ['[1, 2, 3][5]', 'null'],
    ['[1, 2, 3, 4][item > 2]', '[3, 4]'],
    ['[{a: 1, b: "x"}, {a: 2, b: "y"}][a > 1]', '[{a: 2, b: "y"}]'],
    ['[{a: 1}, {a: 2}].a', '[1, 2]'],
    ['[{a: 1, b: "x"}, {a: 2, b: "y"}][a > 1].b', '["y"]'],
    ['count([1, 2, 3])', '3'],
    ['min([3, 1, 2])', '1'],
    ['min(3, 1, 2)', '1'],
    ['max(["a", "c", "b"])', '"c"'],
    ['min([])', 'null'],
    ['sum([1, 2, 3])', '6'],
    ['sum(0.1, 0.2)', '0.3'],
    ['sum([])', 'null'],
    ['mean([1, 2, 4])', '2.333333333333333333333333333333333'],
    ['product(2, 3, 4)', '24'],
    ['median(8, 2, 5, 3, 4)', '4'],
    ['median([6, 1, 2, 3])', '2.5'],
    ['stddev(2, 4, 7, 5)', '2.08166599946613'],
    ['mode(6, 3, 9, 6, 6)', '[6]'],
    ['mode([6, 1, 9, 6, 1])', '[1, 6]'],
    ['all([true, true])', 'true'],
    ['all([true, null])', 'null'],
    ['all([false, null])', 'false'],
    ['all([])', 'true'],
    ['any([false, null, true])', 'true'],
    ['any([])', 'false'],
    ['sublist([4, 5, 6], 1, 2)', '[4, 5]'],
    ['sublist([4, 5, 6], -1)', '[6]'],
    ['append([1], 2, 3)', '[1, 2, 3]'],
    ['concatenate([1, 2], [3])', '[1, 2, 3]'],
    ['insert before([1, 3], 1, 2)', '[2, 1, 3]'],
    ['remove([1, 2, 3], 2)', '[1, 3]'],
    ['reverse([1, 2, 3])', '[3, 2, 1]'],
    ['index of([1, 2, 3, 2], 2)', '[2, 4]'],
    ['union([1, 2], [2, 3])', '[1, 2, 3]'],
    ['distinct values([1, 2, 3, 2, 1])', '[1, 2, 3]'],
    ['flatten([[1, 2], [[3]], 4])', '[1, 2, 3, 4]'],
    ['sort([3, 1, 4, 1, 5], function(x, y) x < y)', '[1, 1, 3, 4, 5]'],
    ['sort([3, 1, 2])', '[1, 2, 3]'],
    ['list contains([1, 2, 3], 2)', 'true'],
    ['list replace([2, 4, 7, 8], 3, 6)', '[2, 4, 6, 8]'],
    ['list replace([2, 4, 7, 8], function(item, newItem) item < newItem, 5)', '[5, 5, 7, 8]'],
    ['for x in [1, 2, 3] return x * 2', '[2, 4, 6]'],
    ['for x in 1..3 return x', '[1, 2, 3]'],
    ['for x in 3..1 return x', '[3, 2, 1]'],
    ['for x in [1, 2], y in [10, 20] return x + y', '[11, 21, 12, 22]'],
    ['for i in 1..5 return if i = 1 then 1 else i * partial[-1]', '[1, 2, 6, 24, 120]'],
    ['some x in [1, 2, 3] satisfies x > 2', 'true'],
    ['every x in [1, 2, 3] satisfies x > 2', 'false'],
    ['every x in [] satisfies x > 2', 'true'],
    ['some x in [1, 2], y in [2, 3] satisfies x = y', 'true'],
  ]);
});

describe('contexts and functions', () => {
  table([
    ['{a: 1, b: a + 1}', '{a: 1, b: 2}'],
    ['{a: 1, b: a + 1}.b', '2'],
    ['{"full name": "Ann", greeting: "Hi " + full name}.greeting', '"Hi Ann"'],
    ['{full name: "Ann", n: string length(full name)}.n', '3'],
    ['{a: {b: {c: 5}}}.a.b.c', '5'],
    ['{a: 1}.b', 'null'],
    ['get value({a: 1}, "a")', '1'],
    ['get value({a: {b: 2}}, ["a", "b"])', '2'],
    ['get entries({a: 1, b: 2})', '[{key: "a", value: 1}, {key: "b", value: 2}]'],
    ['context([{key: "a", value: 1}])', '{a: 1}'],
    ['context put({a: 1}, "b", 2)', '{a: 1, b: 2}'],
    ['context put({a: {b: 1}}, ["a", "c"], 2)', '{a: {b: 1, c: 2}}'],
    ['context merge([{a: 1}, {a: 2, b: 3}])', '{a: 2, b: 3}'],
    ['{f: function(x, y) x + y, r: f(1, 2)}.r', '3'],
    ['{f: function(x: number) x * 2, r: f(x: 4)}.r', '8'],
    ['substring(string: "foobar", start position: 3)', '"obar"'],
    ['date(year: 2026, month: 1, day: 31)', 'date("2026-01-31")'],
    ['{fact: function(n) if n <= 1 then 1 else n * fact(n - 1), r: fact(5)}.r', '120'],
    ['// a comment\n 1 + /* inline */ 2', '3'],
  ]);
});

describe('more names (options.names)', () => {
  it('reads a name with spaces of a value that is null now', () => {
    expect(evaluateFeel('Applicant.credit score = null', { Applicant: null }).issues[0]?.code).toBe('FEEL_SYNTAX');
    expect(evaluateFeel('Applicant.credit score = null', { Applicant: null }, { names: ['credit score'] }).json).toBe(true);
    expect(evaluateFeel('count(cars[annual mileage > 5])', { cars: [] }, { names: ['annual mileage'] }).json).toBe(0);
    expect(evaluateUnaryTests('> credit score', 1, { 'credit score': null }, { names: ['credit score'] }).issues).toEqual([]);
  });
});

describe('unknown names without a run', () => {
  const codes = (text: string) =>
    unknownNamesInFeel(text, { names: ['Applicant', 'monthly income'], fields: ['credit score'], members: (b) => (b === 'Applicant' ? ['age', 'credit score'] : undefined) }).map((i) => `${i.code} ${i.message}`);
  it('finds a name in a branch that a run skips, and a field that a known name does not have', () => {
    expect(codes('if monthly income = null then true else salary > 1000')).toEqual(['UNKNOWN_NAME The name "salary" is not known here.']);
    expect(codes('if true then 1 else Applicant.salary')).toEqual(['UNKNOWN_FIELD There is no field "salary" in "Applicant".']);
    expect(codes('Applicant.credit score > 5 and count([1, 2]) > 1')).toEqual([]);
    // a loop variable, a context key and the fields in a filter are names of the text itself
    expect(codes('some x in [1, 2] satisfies x > 1')).toEqual([]);
    expect(codes('{a: 1, b: a + 1}.b > 1')).toEqual([]);
    expect(codes('count([{p: 1}][p > 0]) > 0')).toEqual([]);
    // a field name alone is not a name
    expect(codes('credit score > 5')).toEqual(['UNKNOWN_NAME The name "credit score" is not known here.']);
    expect(codes('1 +')[0]).toMatch(/^FEEL_SYNTAX/);
  });
});

describe('dates, times and durations', () => {
  table([
    ['date("2026-01-31")', 'date("2026-01-31")'],
    ['date("2026-02-30")', 'null'],
    ['date(2024, 2, 29)', 'date("2024-02-29")'],
    ['@"2026-01-31"', 'date("2026-01-31")'],
    ['@"P1D" + @"PT12H"', 'duration("P1DT12H")'],
    ['date("2026-01-31").year', '2026'],
    ['date("2026-12-01").weekday', '2'],
    ['day of week(date("2026-12-01"))', '"Tuesday"'],
    ['day of year(date("2026-12-31"))', '365'],
    ['week of year(date("2026-01-01"))', '1'],
    ['week of year(date("2027-01-01"))', '53'],
    ['month of year(date("2026-12-01"))', '"December"'],
    ['date("2026-01-31") + duration("P1M")', 'date("2026-02-28")'],
    ['date("2026-01-31") + duration("P1D")', 'date("2026-02-01")'],
    ['date("2026-03-01") - duration("P1D")', 'date("2026-02-28")'],
    ['date("2026-03-01") - date("2026-02-01")', 'duration("P28D")'],
    ['date("2026-01-01") < date("2026-01-02")', 'true'],
    ['date and time("2026-01-31T10:00:00") + duration("PT36H")', 'date and time("2026-02-01T22:00:00")'],
    ['date and time("2026-01-31T10:00:00Z") = date and time("2026-01-31T12:00:00+02:00")', 'true'],
    ['date and time("2026-01-31T23:30:00+01:00") - date and time("2026-01-31T22:30:00Z")', 'duration("PT0S")'],
    ['date and time("2026-07-01T12:00:00@Europe/Copenhagen").time offset', 'duration("PT2H")'],
    ['date and time(date("2026-01-31"), time("10:15:00"))', 'date and time("2026-01-31T10:15:00")'],
    ['date(date and time("2026-01-31T10:15:00"))', 'date("2026-01-31")'],
    ['time("10:15:30").minute', '15'],
    ['time("10:15:30") + duration("PT50M")', 'time("11:05:30")'],
    ['time("23:30:00") + duration("PT1H")', 'time("00:30:00")'],
    ['time("10:00:00+02:00").time offset', 'duration("PT2H")'],
    ['time(10, 15, 0)', 'time("10:15:00")'],
    ['duration("P1Y6M").years', '1'],
    ['duration("P1Y6M").months', '6'],
    ['duration("P2DT3H").hours', '3'],
    ['duration("P1D") * 2', 'duration("P2D")'],
    ['duration("P1D") / duration("PT12H")', '2'],
    ['duration("P1Y") + duration("P6M")', 'duration("P1Y6M")'],
    ['duration("P1Y") < duration("P13M")', 'true'],
    ['duration("PT90M")', 'duration("PT1H30M")'],
    ['-duration("P1D")', 'duration("-P1D")'],
    ['years and months duration(date("2020-01-15"), date("2026-12-01"))', 'duration("P6Y10M")'],
    ['years and months duration(date("2026-12-01"), date("2020-01-15"))', 'duration("-P6Y10M")'],
    ['today()', 'date("2026-12-01")'],
    ['now() > date and time("2026-01-01T00:00:00")', 'true'],
    ['is(date("2026-01-01"), date("2026-01-01"))', 'true'],
    ['is(time("10:00:00Z"), time("11:00:00+01:00"))', 'false'],
  ]);
});

describe('names with spaces', () => {
  const ctx = {
    'Loan request': { amount: 200000, 'interest rate': 0.04, months: 240 },
    Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668 },
    'Monthly instalment': 1211.96,
    'a-b': 7,
    a: 10,
    b: 4,
  };
  table(
    [
      ['Loan request.amount', '200000'],
      ['Loan   request.interest rate * 100', '4'],
      ['Applicant.monthly income * 0.35 >= Monthly instalment', 'true'],
      ['Applicant.credit score in [620..720)', 'true'],
      ['if Applicant.age >= 25 and Applicant.credit score > 600 then "ok" else "no"', '"ok"'],
      ['a-b', '7'],
      ['a - b', '6'],
      ['a -b', '6'],
      ['Monthly instalment + 1', '1212.96'],
    ],
    ctx,
  );
});

describe('unary tests', () => {
  const cases: [string, unknown, boolean | null][] = [
    ['-', 5, true],
    ['', 5, true],
    ['5', 5, true],
    ['>= 720', 668, false],
    ['[620..720)', 668, true],
    ['[620..720)', 720, false],
    ['< 620, >= 720', 800, true],
    ['"Low", "Medium"', 'Medium', true],
    ['"Low", "Medium"', 'High', false],
    ['not("Low", "Medium")', 'High', true],
    ['not("Low", "Medium")', 'Low', false],
    ['not(> 5)', 3, true],
    ['? > 5 and ? < 10', 7, true],
    ['? * 2 = 10', 5, true],
    ['starts with(?, "ab")', 'abc', true],
    ['true', true, true],
    ['false', true, false],
    ['null', null, true],
    ['> 5', null, null],
    ['-5', -5, true],
    ['[1, 2, 3]', 2, true],
    ['<= date("2026-12-31")', '2026-06-01', null],
    ['limit', 5, true],
    ['> limit', 5, false],
  ];
  for (const [text, input, expected] of cases) {
    it(`${JSON.stringify(input)} against "${text}"  →  ${expected}`, () => {
      const r = evaluateUnaryTests(text, input, { limit: 5 });
      expect(r.issues.filter((i) => i.code === 'FEEL_SYNTAX')).toEqual([]);
      expect(r.matches).toBe(expected);
    });
  }
});

describe('rename of a name in FEEL text', () => {
  const names = ['Loan request', 'A', 'age', 'Applicant'];
  const cases: [string, string, string, string][] = [
    ['{A: 2, B: A + 1}.B + A', 'A', 'X', '{A: 2, B: A + 1}.B + X'],
    ['A + (for A in [1, 2] return A) [1] + A', 'A', 'X', 'X + (for A in [1, 2] return A) [1] + X'],
    ['(function(A) A + 1)(A)', 'A', 'X', '(function(A) A + 1)(X)'],
    ['some A in [A] satisfies A > 1', 'A', 'X', 'some A in [X] satisfies A > 1'],
    ['Applicant.age + age', 'age', 'years', 'Applicant.age + years'],
    ['{age: age + 1}.age', 'age', 'years', '{age: years + 1}.age'],
    ['"age" + string(age)', 'age', 'years', '"age" + string(years)'],
    ['Loan  request.amount > A', 'Loan request', 'The loan', 'The loan.amount > A'],
    ['[1, 2, 3][item > A]', 'A', 'X', '[1, 2, 3][item > X]'],
  ];
  for (const [text, from, to, expected] of cases) it(`${text}: ${from} to ${to}`, () => expect(renameInFeel(text, from, to, { names })).toBe(expected));
  it('works in table cells, and says when the text cannot be read', () => {
    expect(renameInFeel('> A, < A - 5', 'A', 'X', { mode: 'unaryTests', names })).toBe('> X, < X - 5');
    expect(renameInFeel('A +', 'A', 'X', { names })).toBe(null);
  });
});

describe('errors are clear', () => {
  it('reports a syntax error with its position', () => {
    const issues = checkFeel('1 + * 2');
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ severity: 'error', code: 'FEEL_SYNTAX', span: { start: 4, end: 5 } });
    expect(issues[0].message).toBe("A value is expected here, but found '*'.");
  });
  it('reports text that is not closed', () => {
    expect(checkFeel('"abc')[0].message).toContain('not closed');
    expect(checkFeel('(1 + 2')[0].message).toBe("')' is expected to close '(', but found the end of the text.");
    expect(checkFeel('if a then b', { names: ['a', 'b'] })[0].message).toContain("'else'");
    expect(checkFeel('[1, 2')[0].message).toContain("']'");
    expect(checkFeel('1 2')[0].message).toContain("Unexpected '2'");
  });
  it('accepts valid text', () => {
    expect(checkFeel('Loan request.amount > 5', { names: ['Loan request'] })).toEqual([]);
    expect(checkFeel('[18..25), > 65', { mode: 'unaryTests' })).toEqual([]);
    expect(checkFeel('< ', { mode: 'unaryTests' })).toHaveLength(1);
  });
  it('says when a name is not known', () => {
    const r = evaluateFeel('Incom + 1', { Income: 5 });
    expect(r.value).toBe(null);
    expect(r.issues[0]).toMatchObject({ severity: 'error', code: 'UNKNOWN_NAME', span: { start: 0, end: 5 } });
    expect(r.issues[0].message).toBe('The name "Incom" is not known here.');
  });
  it('checks the declared types of the parameters of a function', () => {
    expect(evaluateFeel('(function(x: number) x + 1)(2)').json).toBe(3);
    expect(evaluateFeel('(function(x: number) x + 1)([2])').json).toBe(3);
    expect(evaluateFeel('(function(x: list<number>) count(x))(5)').json).toBe(1);
    expect(evaluateFeel('(function(x: Any, y) [x, y])("a", 1)').json).toEqual(['a', 1]);
    const bad = evaluateFeel('(function(x: number) x)("oops")');
    expect(bad.value).toBe(null);
    expect(bad.issues[0]).toMatchObject({ code: 'BAD_ARGUMENT' });
    expect(bad.issues[0].message).toBe('The function was called with "oops" (string) for the parameter "x", which does not fit its declared type. So the call gives null.');
  });

  it('stops a loop over a range that is too large', () => {
    expect(evaluateFeel('some i in [1..1000002] satisfies true').issues[0].code).toBe('BAD_ITERATION');
    expect(evaluateFeel('for i in [1..1000000000] return i').issues[0].message).toBe('The range in the loop is too large (more than 1,000,000 steps).');
    expect(evaluateFeel('count(for i in [1..1000] return i)').json).toBe(1000);
    // beyond 2^53 a number cannot be counted up by one: a clear problem, not a loop without end
    expect(evaluateFeel('for i in 1e20..1e20 return i').issues[0].code).toBe('BAD_ITERATION');
    expect(evaluateFeel('for i in [1e20..1e20] return i').issues[0].code).toBe('BAD_ITERATION');
    expect(evaluateFeel('some i in 9007199254740993..9007199254740995 satisfies true').issues[0].code).toBe('BAD_ITERATION');
  });

  it('says when types do not fit', () => {
    const r = evaluateFeel('"a" * 2');
    expect(r.issues[0].message).toBe(`'*' cannot multiply "a" (string) and 2 (number).`);
    expect(evaluateFeel('1 < "a"').issues[0].code).toBe('BAD_COMPARE');
    expect(evaluateFeel('5()').issues[0].code).toBe('NOT_A_FUNCTION');
    expect(evaluateFeel('date("31-01-2026")').issues[0].message).toContain('is not a valid date');
    expect(evaluateFeel('substring("abc", "x")').issues[0].message).toContain('argument 2 must be a whole number');
    expect(evaluateFeel('{a: 1}.b').issues[0].message).toContain('There is no field "b"');
    expect(evaluateFeel('1 / 0').issues[0].message).toBe('Division by zero.');
  });
});
