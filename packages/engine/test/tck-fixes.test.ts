import { describe, expect, it } from 'vitest';
import { createEngine, evaluateFeel, formatValue, parseDmn } from '../src';

/** The value of a FEEL expression, as text. */
const feel = (text: string) => formatValue(evaluateFeel(text, {}).value);

// The behaviour that version 1.1 changed to follow the DMN test suite (TCK).
describe('FEEL as the DMN test suite asks (version 1.1)', () => {
  it('reads a pattern in the XPath dialect', () => {
    expect(feel('matches("x", "[A-Z-[OI]]", "i")')).toBe('true');
    expect(feel('matches("O", "[A-Z-[OI]]")')).toBe('false');
    expect(feel('matches("hello world", "he ll o[ ]worl d", "x")')).toBe('true');
    expect(feel('matches("hello world", "\\\\p{IsBasicLatin}+")')).toBe('true');
    expect(feel('matches("abab", "(ab)\\\\1")')).toBe('true');
    expect(feel('matches("h", "(.)\\\\2")')).toBe('null');
    expect(feel('matches("abcd", "(asd)[\\\\1]")')).toBe('null');
  });

  it('checks the function of list replace', () => {
    expect(feel('list replace([2, 4], function(item, newItem) item = 2, 5)')).toBe('[5, 4]');
    expect(feel('list replace([2, 4], function(item) item = 2, 5)')).toBe('null');
    expect(feel('list replace([2, 4], function(item, newItem) item, 5)')).toBe('null');
    expect(feel('list replace(1, 1, 5)')).toBe('[5]');
  });

  it('gives null for a key that is there two times', () => {
    expect(feel('{foo: "bar", foo: "baz"}')).toBe('null');
    expect(feel('context([{key: "a", value: 1}, {key: "a", value: 2}])')).toBe('null');
    expect(feel('context put({}, "a")')).toBe('null');
    expect(feel('context put(context: {x: 1}, key: ["x"], value: 2)')).toBe('null');
    expect(feel('context put(context: {x: 1}, keys: ["x"], value: 2)')).toBe('{x: 2}');
  });

  it('tells a range with null as an end from a test such as < 10', () => {
    expect(feel('(< 10) = (null..10)')).toBe('false');
    expect(feel('(< 10) = (< 10)')).toBe('true');
    expect(feel('(= 10) = [10..10]')).toBe('false');
    expect(feel('(!= 10) = (!= 10)')).toBe('true');
    expect(feel('5 in (null..10]')).toBe('null');
    expect(feel('5 in (< 10)')).toBe('true');
    expect(feel('5 in (!= 10)')).toBe('true');
  });

  it('compares times to the millisecond', () => {
    expect(feel('time("10:30:00.0001") = time("10:30:00.0002")')).toBe('true');
    expect(feel('time("10:30:00.001") = time("10:30:00.002")')).toBe('false');
  });

  it('gives null for a scale that is null, and takes a scale up to 6176', () => {
    expect(feel('floor(1.56)')).toBe('1');
    expect(feel('floor(n: 1.56)')).toBe('1');
    expect(feel('floor(1.56, null)')).toBe('null');
    expect(feel('round up(5.5, 6176)')).toBe('5.5');
    expect(feel('round up(5.5, 6177)')).toBe('null');
  });

  it('a boxed invocation of floor with no scale rounds, as the FEEL call does', () => {
    const boxed = (bindings: string) => parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="n">
  <decision id="d" name="D"><variable name="D"/><invocation><literalExpression><text>floor</text></literalExpression>${bindings}</invocation></decision>
</definitions>`).model!;
    const binding = (name: string, text: string) => `<binding><parameter name="${name}"/><literalExpression><text>${text}</text></literalExpression></binding>`;
    expect(formatValue(createEngine(boxed(binding('n', '1.56'))).evaluate({}).values.D)).toBe('1');
    expect(formatValue(createEngine(boxed(binding('n', '1.56') + binding('scale', '1'))).evaluate({}).values.D)).toBe('1.5');
    expect(formatValue(createEngine(boxed(binding('n', '1.56') + binding('scale', 'null'))).evaluate({}).values.D)).toBe('null');
  });

  it('checks the separators of number', () => {
    expect(feel('number("1,000,000.01", ",", ".")')).toBe('1000000.01');
    expect(feel('number("1,000,000.01", ",", ":")')).toBe('null');
    expect(feel('number("1,000,000.00", ",", ",")')).toBe('null');
  });

  it('gives null for all, any and mode without a value', () => {
    expect(feel('all()')).toBe('null');
    expect(feel('any()')).toBe('null');
    expect(feel('mode()')).toBe('null');
    expect(feel('all([])')).toBe('true');
  });

  it('checks dates', () => {
    expect(feel('date("01211-12-31")')).toBe('null');
    expect(feel('date(-1000999999, 12, 1)')).toBe('null');
    expect(feel('years and months duration(date and time("2014-12-31T23:59:59"), date and time("2016-12-31T00:00:01"))')).toBe('duration("P2Y")');
    expect(feel('@"2021-01-02T10:10:10+02:00" - @"2021-01-01T10:10:10"')).toBe('null');
    expect(feel('@"2021-01-02T10:10:10" - @"2021-01-01T10:10:10"')).toBe('duration("P1D")');
    expect(feel('@"2021-01-02T00:00:00Z" - @"2021-01-01"')).toBe('duration("P1D")');
    expect(feel('@"2021-01-02T00:00:00" - @"2021-01-01"')).toBe('null');
  });

  it('checks the text of range', () => {
    expect(feel('range("[1..3]")')).toBe('[1..3]');
    expect(feel('range(">= 10")')).toBe('null');
    expect(feel('range("[3..1]")')).toBe('null');
  });

  it('goes through a range of whole numbers only', () => {
    expect(feel('for i in [1..3] return i')).toBe('[1, 2, 3]');
    expect(feel('for i in [2..1] return i')).toBe('null');
    expect(feel('for i in ["a".."z"] return i')).toBe('null');
  });

  it('takes a field that is null as a field of the type', () => {
    expect(feel('{a: null} instance of context<a: string>')).toBe('true');
    expect(feel('{b: 1} instance of context<a: string>')).toBe('false');
  });
});
