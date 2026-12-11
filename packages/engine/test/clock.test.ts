// The fixed clock of now() and today() with its time zone offset, Camunda column types, the constraint of a list
// type and numbers that are too large (1.17.5: the third black box test of the APM package).
import { describe, expect, it } from 'vitest';
import { createEngine, evaluateFeel, parseClock, parseDmn } from '../src';

const NS = 'https://example.org/dmn/clock';
const dmn = (body: string) =>
  parseDmn(`<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Clock" namespace="${NS}">
${body}
</definitions>`).model!;

const clockModel = dmn(`
  <inputData id="x" name="X"><variable name="X" typeRef="number"/></inputData>
  <decision id="today" name="Today">
    <variable name="Today" typeRef="string"/>
    <informationRequirement><requiredInput href="#x"/></informationRequirement>
    <literalExpression><text>string(today()) + " " + string(X)</text></literalExpression>
  </decision>
  <decision id="now" name="Now">
    <variable name="Now" typeRef="string"/>
    <literalExpression><text>string(now())</text></literalExpression>
  </decision>`);

describe('the clock text', () => {
  it('reads a date and time with an offset, and a date alone as its start in UTC', () => {
    const a = parseClock('2026-12-09T23:30:00Z');
    expect(a.error).toBeUndefined();
    expect(a.now?.toISOString()).toBe('2026-12-09T23:30:00.000Z');
    expect(a.nowOffset).toBe(0);
    const b = parseClock('2026-06-14T22:00:00+05:00');
    expect(b.now?.toISOString()).toBe('2026-06-14T17:00:00.000Z');
    expect(b.nowOffset).toBe(5 * 3600);
    expect(parseClock('2026-06-14T22:00:00.5-03:30').nowOffset).toBe(-(3 * 3600 + 30 * 60));
    expect(parseClock('2026-12-09').now?.toISOString()).toBe('2026-12-09T00:00:00.000Z');
    expect(parseClock('2024-02-29T10:00Z').now?.toISOString()).toBe('2024-02-29T10:00:00.000Z');
  });

  it('refuses a time with no offset, a date that does not exist and other text', () => {
    expect(parseClock('2026-12-09T23:30:00', '--now').error).toMatch(/^--now "2026-12-09T23:30:00" has no time zone offset: add Z for UTC/);
    expect(parseClock('2026-12-09 23:30:00').error).toMatch(/must be a date and time as ISO text/);
    expect(parseClock('2026-02-30T10:00:00Z').error).toMatch(/is not a real date and time/);
    expect(parseClock('2025-02-29').error).toMatch(/is not a real date and time/);
    expect(parseClock('2026-12-09T24:00:00Z').error).toMatch(/is not a real date and time/);
    expect(parseClock('2026-12-09T10:00:00+15:00').error).toMatch(/offset that does not exist/);
    expect(parseClock('junk').error).toMatch(/not "junk"/);
  });
});

describe('now() and today() with a fixed clock', () => {
  it('today() is the date at the offset of the clock, not in the time zone of the computer', () => {
    const at = (text: string) => {
      const c = parseClock(text);
      return createEngine(clockModel, { now: c.now, nowOffset: c.nowOffset }).evaluate({ X: 1 }).values;
    };
    expect(at('2026-12-09T23:30:00Z')).toMatchObject({ Today: '2026-12-09 1', Now: '2026-12-09T23:30:00Z' });
    expect(at('2026-12-10T00:30:00+01:00')).toMatchObject({ Today: '2026-12-10 1', Now: '2026-12-10T00:30:00+01:00' });
    expect(at('2026-12-09T20:00:00-05:00')).toMatchObject({ Today: '2026-12-09 1', Now: '2026-12-09T20:00:00-05:00' });
    // the offset stays: hour and time offset of now() are those of the clock text
    const c = parseClock('2026-06-14T22:00:00+05:00');
    expect(evaluateFeel('now().hour', {}, { now: c.now, nowOffset: c.nowOffset }).json).toBe(22);
    expect(evaluateFeel('string(now().time offset)', {}, { now: c.now, nowOffset: c.nowOffset }).json).toBe('PT5H');
  });

  it('without an offset, now() is in UTC (as before 1.17.5)', () => {
    const now = new Date('2026-12-09T23:30:00Z');
    expect(createEngine(clockModel, { now }).evaluate({ X: 1 }).values.Now).toBe('2026-12-09T23:30:00Z');
  });
});

describe('types', () => {
  const typed = dmn(`
  <itemDefinition id="t1" name="tShortList" isCollection="true"><typeRef>string</typeRef><typeConstraint><text>count(?) &lt;= 2</text></typeConstraint></itemDefinition>
  <itemDefinition id="t2" name="tPositive"><typeRef>number</typeRef><typeConstraint><text>&gt; 0</text></typeConstraint></itemDefinition>
  <inputData id="g" name="Guests"><variable name="Guests" typeRef="integer"/></inputData>
  <inputData id="w" name="Weight"><variable name="Weight" typeRef="double"/></inputData>
  <inputData id="s" name="Short"><variable name="Short" typeRef="tShortList"/></inputData>
  <inputData id="p" name="P"><variable name="P" typeRef="tPositive"/></inputData>
  <decision id="d" name="Sum">
    <variable name="Sum" typeRef="number"/>
    <informationRequirement><requiredInput href="#g"/></informationRequirement>
    <informationRequirement><requiredInput href="#w"/></informationRequirement>
    <literalExpression><text>Guests + Weight</text></literalExpression>
  </decision>
  <decision id="l" name="Three">
    <variable name="Three" typeRef="tShortList"/>
    <literalExpression><text>["a", "b", "c"]</text></literalExpression>
  </decision>
  <decision id="c" name="Count">
    <variable name="Count" typeRef="number"/>
    <informationRequirement><requiredInput href="#s"/></informationRequirement>
    <informationRequirement><requiredInput href="#p"/></informationRequirement>
    <literalExpression><text>count(Short) + P</text></literalExpression>
  </decision>`);

  it('reads the Camunda types integer, long and double as number', () => {
    const engine = createEngine(typed);
    expect(engine.validate().filter((i) => i.code === 'UNKNOWN_TYPE')).toEqual([]);
    expect(engine.evaluate({ Guests: '20', Weight: 1.5 }, ['d']).values.Sum).toBe(21.5);
    const wrong = engine.evaluate({ Guests: 'six', Weight: 1 }, ['d']);
    expect(wrong.issues).toContainEqual(expect.objectContaining({ severity: 'error', code: 'INPUT_TYPE', message: expect.stringMatching(/"Guests" must be of type number/) }));
  });

  it('checks the constraint of a list type on the list, for an input and for a result', () => {
    const engine = createEngine(typed);
    const input = engine.evaluate({ Short: ['a', 'b', 'c'], P: 1 }, ['c']);
    expect(input.issues).toContainEqual(expect.objectContaining({ severity: 'error', code: 'INPUT_NOT_ALLOWED', message: expect.stringMatching(/does not meet the constraint of "Short": count\(\?\) <= 2/) }));
    expect(engine.evaluate({ Short: ['a', 'b'], P: 1 }, ['c']).values.Count).toBe(3);
    const result = engine.evaluate({}, ['l']);
    expect(result.values.Three).toBeNull();
    expect(result.issues).toContainEqual(expect.objectContaining({ code: 'TYPE_MISMATCH', message: expect.stringMatching(/does not meet the constraint count\(\?\) <= 2/) }));
    // the constraint of a type that is one value is called a constraint, not allowed values
    expect(engine.evaluate({ Short: [], P: -1 }, ['c']).issues).toContainEqual(expect.objectContaining({ message: 'The value -1 is not allowed for "P". Constraint: > 0.' }));
  });
});

describe('a type with the name of a key of every object (1.23.1, found by Spot)', () => {
  const model = dmn(`
  <itemDefinition id="t1" name="constructor"><itemComponent id="t1a" name="a"><typeRef>number</typeRef></itemComponent></itemDefinition>
  <itemDefinition id="t2" name="toString"><typeRef>string</typeRef></itemDefinition>
  <itemDefinition id="t3" name="hasOwnProperty"><typeRef>number</typeRef><typeConstraint><text>&gt; 0</text></typeConstraint></itemDefinition>
  <inputData id="c" name="C"><variable name="C" typeRef="constructor"/></inputData>
  <inputData id="s" name="S"><variable name="S" typeRef="toString"/></inputData>
  <inputData id="h" name="H"><variable name="H" typeRef="hasOwnProperty"/></inputData>
  <decision id="d" name="Out">
    <variable name="Out" typeRef="toString"/>
    <informationRequirement><requiredInput href="#c"/></informationRequirement>
    <informationRequirement><requiredInput href="#s"/></informationRequirement>
    <informationRequirement><requiredInput href="#h"/></informationRequirement>
    <literalExpression><text>S + string(C.a + H) + string(C instance of constructor)</text></literalExpression>
  </decision>`);

  it('is a type of the model, not a built-in type', () => {
    const engine = createEngine(model);
    expect(engine.validate().filter((i) => i.severity === 'error' || i.code === 'UNKNOWN_TYPE' || i.code === 'DUPLICATE_NAME')).toEqual([]);
    const r = engine.evaluate({ C: { a: 2 }, S: 'x', H: 3 }, ['d']);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.values.Out).toBe('x5true');
    // the constraint of the type holds
    expect(engine.evaluate({ C: { a: 2 }, S: 'x', H: -1 }, ['d']).issues).toContainEqual(expect.objectContaining({ code: 'INPUT_NOT_ALLOWED' }));
  });
});

describe('numbers that are too large', () => {
  it('an input of 1E400 (Infinity after JSON.parse) is refused with a clear problem', () => {
    const engine = createEngine(clockModel);
    const r = engine.evaluate(JSON.parse('{"X": 1E400}'), ['today']);
    expect(r.issues).toContainEqual(expect.objectContaining({ code: 'INPUT_TYPE', message: 'The input "X" is a number that is too large: a number can be at most about 1.8e308.' }));
  });
});
