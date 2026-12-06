import { describe, expect, it } from 'vitest';
import { createEngine, parseDmn, serializeDmn, validateModel } from '@dmn-workbench/engine';
import type { DmnModel, Expression } from '@dmn-workbench/engine';
import { blank, boxesOf, convert, hasUnsupported, isLoop, localNames, pathKey, slotOf, summary } from '../src/boxed';
import { parsePath } from '../src/copilot/ops';
import { applyOperations, type Operation } from '../src/proposals';
import { exprText } from '../src/describe';
import { exprOf, findByName } from '../src/model-ops';
import { renameField } from '../src/field-rename';
import { matchesExpected, parseTests, type TestsDoc } from '../src/tests-file';
import { exprBlocks } from '../src/export/doc';
import { readFileSync } from 'node:fs';

const XML = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="n">
  <itemDefinition name="tPerson"><itemComponent name="age"><typeRef>number</typeRef></itemComponent><itemComponent name="name"><typeRef>string</typeRef></itemComponent></itemDefinition>
  <itemDefinition name="tPeople" isCollection="true"><typeRef>tPerson</typeRef></itemDefinition>
  <inputData id="p" name="People"><variable name="People" typeRef="tPeople"/></inputData>
  <decision id="d" name="Adults"><variable name="Adults"/>
    <informationRequirement><requiredInput href="#p"/></informationRequirement>
    <literalExpression><text>People</text></literalExpression>
  </decision>
</definitions>`;
const fresh = () => parseDmn(XML).model!;
const apply = (model: DmnModel, ...operations: Operation[]) => applyOperations(model, { cases: [] } as unknown as TestsDoc, operations);
const logic = (model: DmnModel, name = 'Adults') => exprOf(findByName(model, name)!)!;
const run = (model: DmnModel, input: Record<string, unknown>) => createEngine(model).evaluate(input).values;
const people = { People: [{ age: 12, name: 'Ann' }, { age: 40, name: 'Bo' }] };

describe('boxed conditional, filter and loops in the workbench (version 1.1)', () => {
  it('makes a new one with a box for each part', () => {
    expect(boxesOf(blank('conditional')).map(b => b.label)).toEqual(['If', 'Then', 'Else']);
    expect(boxesOf(blank('filter')).map(b => b.file)).toEqual(['in', 'match']);
    expect(boxesOf(blank('for')).map(b => b.file)).toEqual(['in', 'return']);
    expect(boxesOf(blank('every')).map(b => b.label)).toEqual(['In', 'Satisfies']);
    expect(boxesOf(blank('context'))).toEqual([]);
  });

  it('keeps what makes sense when the kind changes', () => {
    const text: Expression = { kind: 'literal', text: 'People' };
    const filter = convert(text, 'filter');
    expect(filter).toMatchObject({ kind: 'filter', in: { expression: { text: 'People' } } });
    const loop = convert(filter, 'for');
    expect(loop).toMatchObject({ kind: 'for', variable: 'item', in: { expression: { text: 'People' } } });
    if (isLoop(loop)) { loop.variable = 'person'; loop.body.expression = { kind: 'literal', text: 'person.age' }; }
    expect(convert(loop, 'some')).toMatchObject({ kind: 'some', variable: 'person', body: { expression: { text: 'person.age' } } });
    expect(convert({ kind: 'literal', text: '1' }, 'conditional')).toMatchObject({ kind: 'conditional', then: { expression: { text: '1' } } });
    // back to FEEL: the boxes become one text
    const lit = (t: string) => ({ expression: { kind: 'literal' as const, id: 'x', text: t } });
    expect(convert({ kind: 'some', id: 's', variable: 'p', in: lit('[1, 2, 3]'), body: lit('p > 2') }, 'literal')).toMatchObject({ kind: 'literal', text: 'some p in [1, 2, 3] satisfies p > 2' });
    expect(convert({ kind: 'for', id: 'f', variable: '', in: lit('Lines'), body: lit('item.price * 2') }, 'literal')).toMatchObject({ kind: 'literal', text: 'for item in Lines return item.price * 2' });
    expect(convert({ kind: 'conditional', id: 'c', if: lit('a > 1'), then: lit('"yes"'), else: lit('"no"') }, 'literal')).toMatchObject({ kind: 'literal', text: 'if a > 1 then "yes" else "no"' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('Order lines'), match: lit('price > 100') }, 'literal')).toMatchObject({ kind: 'literal', text: 'Order lines[price > 100]' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('a + b'), match: lit('item > 1') }, 'literal')).toMatchObject({ kind: 'literal', text: '(a + b)[item > 1]' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('if true then xs else ys'), match: lit('item > 1') }, 'literal')).toMatchObject({ kind: 'literal', text: '(if true then xs else ys)[item > 1]' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('[1, 2, 3]'), match: lit('item > 1') }, 'literal')).toMatchObject({ kind: 'literal', text: '([1, 2, 3])[item > 1]' });
    // a range as the list of a loop: FEEL text would go through its numbers, a boxed loop does not
    expect(convert({ kind: 'for', id: 'f', variable: 'x', in: lit('[1..3]'), body: lit('x') }, 'literal')).toMatchObject({ kind: 'literal', text: '' });
    // a test of a filter that is only a name can be a number: in FEEL text that is a position
    expect(convert({ kind: 'filter', id: 'q', in: lit('Lines'), match: lit('active') }, 'literal')).toMatchObject({ kind: 'literal', text: '' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('Lines'), match: lit('2') }, 'literal')).toMatchObject({ kind: 'literal', text: '' });
    expect(convert({ kind: 'filter', id: 'q', in: lit('Lines'), match: lit('active = true') }, 'literal')).toMatchObject({ kind: 'literal', text: 'Lines[active = true]' });
    // the name `partial` means another thing inside a FEEL `for`
    expect(convert({ kind: 'for', id: 'f', variable: 'x', in: lit('partial'), body: lit('x') }, 'literal')).toMatchObject({ kind: 'literal', text: '' });
    expect(convert({ kind: 'some', id: 'f', variable: 'x', in: lit('partial'), body: lit('x > 1') }, 'literal')).toMatchObject({ kind: 'literal', text: 'some x in partial satisfies x > 1' });
    // a box that is empty, or is not FEEL text: no text can say the same, so the result is an empty expression as before
    expect(convert({ kind: 'conditional', id: 'c', if: lit('a'), then: lit(''), else: lit('1') }, 'literal')).toMatchObject({ kind: 'literal', text: '' });
    expect(summary(loop)).toBe('For person in People');
    expect(hasUnsupported(loop)).toBe(false);
  });

  it('finds a box by its path, and knows the names of the place', () => {
    expect(pathKey(parsePath('entry0/then/in/return/satisfies/match'))).toBe('entry0/then/in/body/body/match');
    const model = fresh();
    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'for', variable: 'person', in: 'People', return: 'person.name' });
    const el = findByName(model, 'Adults')!;
    expect(slotOf(el, parsePath('return'))!.get()).toMatchObject({ text: 'person.name' });
    expect(slotOf(el, parsePath('then'))).toBeNull();
    expect(localNames(logic(model), parsePath('return')).map(n => n.name)).toEqual(['person']);
    expect(localNames(logic(model), parsePath('in'))).toEqual([]);
    expect(localNames(blank('filter'), parsePath('match')).map(n => n.name)).toEqual(['item']);
  });

  it('the assistant makes each kind with set_boxed, and the model gives the right values', () => {
    const model = fresh();
    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'filter', in: 'People', match: 'age >= 18' });
    expect(validateModel(model).filter(i => i.severity === 'error')).toEqual([]);
    expect(run(model, people).Adults).toEqual([{ age: 40, name: 'Bo' }]);
    // and the file has the boxed filter
    expect(serializeDmn(model)).toContain('<filter');
    expect(exprText(logic(model))).toContain('match: age >= 18');

    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'every', variable: 'p', in: 'People', satisfies: 'p.age >= 18' });
    expect(run(model, people).Adults).toBe(false);
    // one box later: the other boxes stay
    apply(model, { op: 'set_expression', element: 'Adults', path: 'satisfies', text: 'p.age >= 10' });
    expect(logic(model)).toMatchObject({ kind: 'every', variable: 'p', in: { expression: { text: 'People' } } });
    expect(run(model, people).Adults).toBe(true);
    // the same kind again: a box that is not named stays
    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'every', variable: 'one' });
    expect(logic(model)).toMatchObject({ variable: 'one', body: { expression: { text: 'p.age >= 10' } } });

    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'conditional', if: 'count(People) > 1', then: '"many"', else: '"one"' });
    expect(run(model, people).Adults).toBe('many');
    // a box in a box
    apply(model, { op: 'set_boxed', element: 'Adults', path: 'else', kind: 'for', in: 'People', return: 'item.name' });
    expect(run(model, { People: [{ age: 1, name: 'Cy' }] }).Adults).toEqual(['Cy']);
    expect(exprText(logic(model))).toContain('boxed for, each item has the name "item"');
  });

  it('refuses a box that the kind does not have', () => {
    const model = fresh();
    expect(() => apply(model, { op: 'set_boxed', element: 'Adults', kind: 'filter', in: 'People', then: '1' })).toThrow(/A boxed filter has no box "then"/);
    expect(() => apply(model, { op: 'set_boxed', element: 'Adults', kind: 'while', in: 'People' })).toThrow(/conditional, filter, for, some or every/);
    expect(() => apply(model, { op: 'set_boxed', element: 'Adults', kind: 'conditional', variable: 'x' })).toThrow(/has no "variable"/);
  });

  it('a rename of a field changes the boxes of a filter and of a loop', () => {
    const model = fresh();
    const owner = model.itemDefinitions.find(d => d.name === 'tPerson')!;
    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'filter', in: 'People', match: 'age >= 18 and item.age < 99' });
    expect(renameField(model, null, owner, 0, 'years')).toEqual({ unsure: [] });
    expect(logic(model)).toMatchObject({ match: { expression: { text: 'years >= 18 and item.years < 99' } } });
    expect(run(model, { People: [{ years: 40, name: 'Bo' }] }).Adults).toEqual([{ years: 40, name: 'Bo' }]);

    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'for', variable: 'person', in: 'People', return: 'person.years + 1' });
    expect(renameField(model, null, owner, 0, 'age')).toEqual({ unsure: [] });
    expect(logic(model)).toMatchObject({ body: { expression: { text: 'person.age + 1' } } });

    // a list of a type that is not known: the element is named, and the text stays
    apply(model, { op: 'set_boxed', element: 'Adults', kind: 'filter', in: 'append(People, null)', match: 'age >= 18' });
    expect(renameField(model, null, owner, 0, 'years')).toEqual({ unsure: ['Adults'] });
    expect(logic(model)).toMatchObject({ match: { expression: { text: 'age >= 18' } } });
  });

  it('a rename of a field leaves a name that a context inside the test of a filter gives again', () => {
    const model = parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="n">
  <itemDefinition name="tAddress"><itemComponent name="zip"><typeRef>string</typeRef></itemComponent></itemDefinition>
  <itemDefinition name="tOther"><itemComponent name="zip"><typeRef>string</typeRef></itemComponent></itemDefinition>
  <itemDefinition name="tPerson"><itemComponent name="partner"><typeRef>tAddress</typeRef></itemComponent><itemComponent name="home"><typeRef>tAddress</typeRef></itemComponent></itemDefinition>
  <itemDefinition name="tPeople" isCollection="true"><typeRef>tPerson</typeRef></itemDefinition>
  <inputData id="p" name="People"><variable name="People" typeRef="tPeople"/></inputData>
  <inputData id="o" name="Other"><variable name="Other" typeRef="tOther"/></inputData>
  <decision id="d" name="Near"><variable name="Near"/>
    <informationRequirement><requiredInput href="#p"/></informationRequirement>
    <informationRequirement><requiredInput href="#o"/></informationRequirement>
    <literalExpression><text>People</text></literalExpression>
  </decision>
</definitions>`).model!;
    apply(model, { op: 'set_boxed', element: 'Near', kind: 'filter', in: 'People', match: 'true' });
    const filter = logic(model, 'Near') as Extract<Expression, { kind: 'filter' }>;
    filter.match.expression = { kind: 'context', entries: [
      { variable: { name: 'first' }, expression: { kind: 'literal', text: 'partner.zip' } },
      { variable: { name: 'partner', typeRef: 'tOther' }, expression: { kind: 'literal', text: 'Other' } },
      { expression: { kind: 'literal', text: 'partner.zip = "1000" and home.zip = first' } },
    ] };
    const owner = model.itemDefinitions.find(d => d.name === 'tAddress')!;
    expect(renameField(model, null, owner, 0, 'postcode')).toEqual({ unsure: [] });
    const texts = (filter.match.expression as Extract<Expression, { kind: 'context' }>).entries.map(e => (e.expression as { text: string }).text);
    // before the entry "partner", the name is the field of the item; after it, the name is the entry
    expect(texts).toEqual(['partner.postcode', 'Other', 'partner.zip = "1000" and home.postcode = first']);
  });

  it('the sample "Basket check" has each kind, no problem, and its test cases pass', () => {
    const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const parsed = parseDmn(sample('basket-check.dmn'));
    expect(parsed.issues).toEqual([]);
    const model = parsed.model!;
    expect(validateModel(model)).toEqual([]);
    expect(model.drgElements.map(e => exprOf(e)?.kind).filter(Boolean)).toEqual(['for', 'filter', 'some', 'every', 'conditional']);
    expect(hasUnsupported(logic(model, 'Shipping'))).toBe(false);
    const { doc, error } = parseTests(sample('basket-check.tests.yaml'));
    expect(error).toBeUndefined();
    expect(doc.cases.length).toBe(3);
    for (const c of doc.cases) {
      const result = createEngine(model).evaluate(c.inputs as Record<string, unknown>);
      expect(result.issues, c.name).toEqual([]);
      for (const [name, want] of Object.entries(c.expect ?? {})) expect(matchesExpected(want, result.values[name]), `${c.name}: ${name}`).toBe(true);
    }
    // the documentation export shows the boxes
    expect(JSON.stringify(exprBlocks(logic(model, 'Line totals')))).toContain('Name of one item');
    expect(JSON.stringify(exprBlocks(logic(model, 'Shipping')))).toContain('Else');
  });
});
