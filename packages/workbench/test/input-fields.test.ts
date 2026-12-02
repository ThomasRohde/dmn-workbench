import { describe, expect, it } from 'vitest';
import { numberOrText, sameChoice } from '../src/components/InputFields';
import * as engine from '../src/engine';

describe('a number that the user writes in a field', () => {
  it('stays a number when a JavaScript number keeps every digit', () => {
    expect(numberOrText('42')).toBe(42);
    expect(numberOrText('-0.125')).toBe(-0.125);
    expect(numberOrText('1e3')).toBe(1000);
    expect(numberOrText('900719925474099')).toBe(900719925474099);
  });

  it('stays text when it has more digits than a JavaScript number keeps', () => {
    expect(numberOrText('9007199254740993')).toBe('9007199254740993');
    expect(numberOrText('0.1234567890123456789')).toBe('0.1234567890123456789');
    expect(numberOrText('1e400')).toBe('1e400');
    expect(numberOrText('1000000000000000000')).toBe('1000000000000000000');
  });

  it('finds the stored value among the choices, as a number or as text', () => {
    expect(sameChoice('1234567890123456', 1234567890123456)).toBe(true);
    expect(sameChoice(5, '5')).toBe(true);
    expect(sameChoice(5, 5)).toBe(true);
    expect(sameChoice('5', '05')).toBe(false);
    expect(sameChoice('Low', 'low')).toBe(false);
    expect(sameChoice(5, 6)).toBe(false);
  });

  it('the engine reads the text as the exact number', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="m" namespace="urn:m">
  <inputData id="i" name="A"><variable name="A" typeRef="number"/></inputData>
  <decision id="x" name="Same"><variable name="Same" typeRef="boolean"/><informationRequirement><requiredInput href="#i"/></informationRequirement>
    <literalExpression><text>A = 9007199254740993</text></literalExpression></decision>
</definitions>`;
    const model = engine.parseDmn(xml).model!;
    const run = (A: unknown) => engine.createEngine(model).evaluate({ A });
    const exact = run(numberOrText('9007199254740993'));
    expect(JSON.stringify(exact)).toContain('true');
    expect(JSON.stringify(exact)).not.toContain('"severity":"error"');
  });
});
