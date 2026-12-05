import { describe, expect, it } from 'vitest';
import { boxedParts, createEngine, parseDmn, serializeDmn, validateModel } from '../src';
import type { Decision, Expression } from '../src';

const lit = (text: string) => `<literalExpression><text>${text}</text></literalExpression>`;
const model = (logic: string, more = '') => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="n">
  <inputData id="i" name="Numbers"><variable name="Numbers"/></inputData>
  <inputData id="p" name="People"><variable name="People"/></inputData>
  <decision id="d" name="D"><variable name="D"/>
    <informationRequirement><requiredInput href="#i"/></informationRequirement>
    <informationRequirement><requiredInput href="#p"/></informationRequirement>
    ${logic}
  </decision>${more}
</definitions>`;
const read = (logic: string) => {
  const m = parseDmn(model(logic)).model!;
  return { m, x: (m.drgElements[2] as Decision).expression as Expression };
};
const run = (logic: string, input: Record<string, unknown> = {}) => createEngine(parseDmn(model(logic)).model!).evaluate(input);

describe('boxed conditional, filter and loops as parts of the model (version 1.1)', () => {
  it('reads a conditional with its three boxes, and writes it as it was', () => {
    const { m, x } = read(`<conditional id="c1" typeRef="number"><if id="a">${lit('count(Numbers) > 2')}</if><then id="b">${lit('1')}</then><else id="c">${lit('2')}</else></conditional>`);
    expect(x).toMatchObject({ kind: 'conditional', id: 'c1', typeRef: 'number', if: { id: 'a', expression: { kind: 'literal', text: 'count(Numbers) > 2' } }, else: { id: 'c' } });
    expect(boxedParts(x).map((p) => p.name)).toEqual(['if', 'then', 'else']);
    const out = serializeDmn(m);
    expect(out).toContain('<conditional id="c1" typeRef="number">');
    expect(out).toContain('<if id="a">');
    expect(parseDmn(out).model!.drgElements).toEqual(m.drgElements);
  });

  it('reads a filter and the three loops', () => {
    expect(read(`<filter><in>${lit('Numbers')}</in><match>${lit('item > 2')}</match></filter>`).x).toMatchObject({ kind: 'filter', match: { expression: { text: 'item > 2' } } });
    for (const [kind, body] of [
      ['for', 'return'],
      ['some', 'satisfies'],
      ['every', 'satisfies'],
    ]) {
      const { m, x } = read(`<${kind} id="l" iteratorVariable="n"><in typeRef="number">${lit('Numbers')}</in><${body}>${lit('n > 2')}</${body}></${kind}>`);
      expect(x).toMatchObject({ kind, variable: 'n', in: { typeRef: 'number' }, body: { expression: { text: 'n > 2' } } });
      const out = serializeDmn(m);
      expect(out).toContain(`<${kind} id="l" iteratorVariable="n">`);
      expect(out).toContain(`<${body}>`);
      expect(parseDmn(out).model!.drgElements).toEqual(m.drgElements);
    }
  });

  it('holds any expression in a box, as a context entry does', () => {
    const { x } = read(
      `<conditional><if>${lit('true')}</if><then><context><contextEntry><variable name="a"/>${lit('1')}</contextEntry></context></then><else><conditional><if>${lit('false')}</if><then>${lit('2')}</then><else>${lit('3')}</else></conditional></else></conditional>`,
    );
    expect(x).toMatchObject({ kind: 'conditional', then: { expression: { kind: 'context' } }, else: { expression: { kind: 'conditional' } } });
  });

  it('keeps a shape that is not of the standard as it is in the file', () => {
    for (const odd of [
      `<conditional><if>${lit('true')}</if><if>${lit('false')}</if></conditional>`,
      `<conditional><if>${lit('true')}${lit('false')}</if></conditional>`,
      `<conditional><if odd="1">${lit('true')}</if></conditional>`,
      `<conditional><other/></conditional>`,
      `<filter iteratorVariable="x"><in>${lit('Numbers')}</in></filter>`,
    ]) {
      const { m, x } = read(odd);
      expect(x.kind).toBe('unsupported');
      expect(parseDmn(serializeDmn(m)).model!.drgElements).toEqual(m.drgElements);
    }
    // and it is still evaluated
    expect(run(`<conditional><if odd="1">${lit('true')}</if><then>${lit('1')}</then></conditional>`).values.D).toBe(1);
  });

  it('evaluates them', () => {
    const numbers = { Numbers: [1, 2, 3, 4] };
    expect(run(`<conditional><if>${lit('count(Numbers) > 2')}</if><then>${lit('"many"')}</then><else>${lit('"few"')}</else></conditional>`, numbers).values.D).toBe('many');
    expect(run(`<conditional><if>${lit('count(Numbers) > 9')}</if><then>${lit('"many"')}</then></conditional>`, numbers).values.D).toBe(null);
    expect(run(`<filter><in>${lit('Numbers')}</in><match>${lit('item > 2')}</match></filter>`, numbers).values.D).toEqual([3, 4]);
    expect(run(`<filter><in>${lit('People')}</in><match>${lit('age > 30')}</match></filter>`, { People: [{ age: 20 }, { age: 40 }] }).values.D).toEqual([{ age: 40 }]);
    expect(run(`<for iteratorVariable="n"><in>${lit('Numbers')}</in><return>${lit('n * 2')}</return></for>`, numbers).values.D).toEqual([2, 4, 6, 8]);
    expect(run(`<some iteratorVariable="n"><in>${lit('Numbers')}</in><satisfies>${lit('n > 3')}</satisfies></some>`, numbers).values.D).toBe(true);
    expect(run(`<every iteratorVariable="n"><in>${lit('Numbers')}</in><satisfies>${lit('n > 3')}</satisfies></every>`, numbers).values.D).toBe(false);
    // no name for the item: `item`
    expect(run(`<for><in>${lit('Numbers')}</in><return>${lit('item + 1')}</return></for>`, numbers).values.D).toEqual([2, 3, 4, 5]);
  });

  it('gives the values of the boxes for "Try it"', () => {
    const d = run(`<conditional><if>${lit('count(Numbers) > 2')}</if><then>${lit('"many"')}</then><else>${lit('"few"')}</else></conditional>`, { Numbers: [1] }).decisions.d;
    expect(d.entries!.map((e) => [e.name, e.json])).toEqual([
      ['if', false],
      ['else', 'few'],
    ]);
    const f = run(`<filter><in>${lit('Numbers')}</in><match>${lit('item > 2')}</match></filter>`, { Numbers: [1, 5] }).decisions.d;
    expect(f.entries!.map((e) => [e.name, e.json])).toEqual([['in', [1, 5]]]);
  });

  it('checks the text of each box, with the name of the item', () => {
    const issues = (logic: string) => validateModel(parseDmn(model(logic)).model!).map((i) => `${i.code}: ${i.message}`);
    expect(issues(`<for iteratorVariable="n"><in>${lit('Numbers')}</in><return>${lit('n * 2')}</return></for>`)).toEqual([]);
    expect(issues(`<for iteratorVariable="n"><in>${lit('Numbers')}</in><return>${lit('m * 2')}</return></for>`).join()).toContain('UNKNOWN_NAME: The name "m" is not known here.');
    expect(issues(`<conditional><if>${lit('Nobody')}</if><then>${lit('1 +')}</then><else>${lit('2')}</else></conditional>`).join()).toContain('"Nobody" is not known');
    // the test of a filter can use the fields of an item, so a name that is not known is not an error there
    expect(issues(`<filter><in>${lit('People')}</in><match>${lit('age > 30')}</match></filter>`)).toEqual([]);
    expect(issues(`<filter><in>${lit('People')}</in><match>${lit('age >')}</match></filter>`).length).toBe(1);
    // a name of an item with a space is read as one name
    expect(run(`<for iteratorVariable="one number"><in>${lit('Numbers')}</in><return>${lit('one number * 2')}</return></for>`, { Numbers: [1] }).values.D).toEqual([2]);
  });
});
