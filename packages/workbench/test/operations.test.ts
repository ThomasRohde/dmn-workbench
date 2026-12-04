/**
 * The operations of a proposal are strict: an operation with a field that it does not know is refused, and a
 * COLLECT table can get an aggregation. A field that is ignored in silence makes a change that looks complete
 * and is not: in a trial, an aggregation that was never set gave a wrong result that looked right.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { ACTIONS } from '../../host-core/src/actions';
import type { DecisionTable, DmnModel } from '../src/engine';
import { exprOf, findByName } from '../src/model-ops';
import { OPERATION_FIELDS, applyOperations, checkOperationFields, describeChanges, type Operation } from '../src/proposals';
import { parseTests } from '../src/tests-file';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loan = () => engine.parseDmn(sample('loan-pre-approval.dmn')).model as unknown as DmnModel;
const noTests = () => parseTests('cases: []\n').doc;
const apply = (model: DmnModel, ...ops: Operation[]) => applyOperations(model, noTests(), ops);
const tableOf = (model: DmnModel, name: string) => exprOf(findByName(model, name)!) as DecisionTable;
const warnings = (model: DmnModel) => engine.validateModel(model as never).filter(i => i.code === 'RESULT_TYPE').map(i => i.message);
/** A table of points: each rule that matches gives a number. */
const points = (more: Record<string, unknown> = {}): Operation => ({
  op: 'set_table', element: 'Credit risk category', hitPolicy: 'COLLECT',
  inputs: [{ expression: 'Applicant.credit score', typeRef: 'number' }, { expression: 'Applicant.age', typeRef: 'number' }],
  outputs: [{ name: 'Points', typeRef: 'number' }],
  rules: [{ when: ['-', '-'], then: ['0'] }, { when: ['< 620', '-'], then: ['3'] }, { when: ['-', '< 25'], then: ['2'] }],
  ...more,
});

describe('a field that an operation does not know', () => {
  it('is refused, with the name of the operation, the field and the fields that are allowed', () => {
    expect(() => apply(loan(), { op: 'set_type', element: 'Affordability', typeRef: 'boolean', isCollection: true }))
      .toThrow('set_type does not know the field "isCollection". Its fields are: element, typeRef. Nothing was changed.');
    expect(() => apply(loan(), { op: 'add_rule', decision: 'Credit risk category', when: ['-', '-'], then: ['"Low"'], comment: 'x', source: 'y' }))
      .toThrow('add_rule does not know the fields "comment", "source". Its fields are: decision, element, when, then, note, index.');
    expect(() => apply(loan(), { op: 'update_rule', decision: 'Credit risk category', rule: 1, aggregation: 'MAX' })).toThrow(/An aggregation is a field of set_table and of set_hit_policy/);
  });
  it('is refused inside a rule, a column and a field of a type too', () => {
    expect(() => apply(loan(), points({ rules: [{ when: ['-', '-'], then: ['0'], annotation: 'Art. 1' }] }))).toThrow('Rule 1 of set_table does not know the field "annotation". Its fields are: when, then, note.');
    expect(() => apply(loan(), points({ outputs: [{ name: 'Points', type: 'number' }] }))).toThrow('Output column 1 of set_table does not know the field "type". Its fields are: name, typeRef.');
    expect(() => apply(loan(), points({ inputs: [{ expression: 'Applicant.age', allowed: '> 0' }] }))).toThrow(/Input column 1 of set_table does not know the field "allowed"/);
    expect(() => apply(loan(), { op: 'add_type', name: 'tNew', fields: [{ name: 'a', typeRef: 'number' }, { name: 'b', type: 'string' }] })).toThrow('Field 2 of add_type does not know the field "type".');
  });
  it('says which operation of a list it was, and changes nothing', () => {
    const model = loan();
    const before = JSON.stringify(model);
    expect(() => apply(model, { op: 'set_description', element: 'Affordability', description: 'x' }, { op: 'rename_element', element: 'Affordability', name: 'Can pay', reason: 'clearer' }))
      .toThrow(/^Operation 2 \(rename_element "Affordability"\): rename_element does not know the field "reason"/);
    expect(JSON.stringify(loan())).toBe(before);
  });
  it('an operation that is not known is refused with the list of operations', () => {
    expect(() => apply(loan(), { op: 'set_aggregation', decision: 'Credit risk category', aggregation: 'MAX' })).toThrow(/^The operation "set_aggregation" is not known\. The operations are: add_rule, /);
  });
  it('keeps the clear message of an operation with nothing to set', () => {
    expect(() => apply(loan(), { op: 'set_description', element: 'Affordability', text: 'x' })).toThrow(/the text of a description goes in "description"/);
  });
  it('every field that the description of propose_change names is allowed', () => {
    const text = ACTIONS.find(a => a.name === 'propose_change')!.inputSchema.properties.operations.description as string;
    // the same reading as the test of host-core: the fields at the top level of each "name {...}"
    let count = 0;
    const re = /([a-z_]+) \{/g;
    for (let m: RegExpExecArray | null; (m = re.exec(text));) {
      const name = m[1];
      if (!OPERATION_FIELDS[name]) continue;
      let depth = 1, top = '';
      for (let i = re.lastIndex; i < text.length && depth; i++) {
        const ch = text[i];
        if ('{[('.includes(ch)) depth++; else if ('}])'.includes(ch)) depth--;
        top += depth === 1 && !'}])'.includes(ch) ? ch : ' ';
      }
      const fields = top.split(',').map(t => /^\s*([A-Za-z]+)/.exec(t)?.[1]).filter((f): f is string => !!f);
      for (const field of fields) expect(OPERATION_FIELDS[name], `${name}.${field}`).toContain(field);
      checkOperationFields({ op: name, ...Object.fromEntries(fields.map(f => [f, 'x'])) });
      count++;
    }
    expect(count).toBeGreaterThan(25);
    // and every operation of the schema is known
    const names: string[] = (ACTIONS.find(a => a.name === 'propose_change')!.inputSchema.properties.operations as { items: { properties: { op: { enum: string[] } } } }).items.properties.op.enum;
    expect(names.filter(n => !OPERATION_FIELDS[n])).toEqual([]);
  });
});

describe('the aggregation of a COLLECT table', () => {
  it('set_table takes it, and the table gives one number', () => {
    const model = loan();
    apply(model, points({ aggregation: 'max' }), { op: 'set_type', element: 'Credit risk category', typeRef: 'number' }, { op: 'set_expression', element: 'Pre-approval', text: 'if Credit risk category >= 3 then "Referred" else "Approved"' });
    expect(tableOf(model, 'Credit risk category')).toMatchObject({ hitPolicy: 'COLLECT', aggregation: 'MAX' });
    const run = (score: number, age: number) => engine.createEngine(model as never).evaluate({ Applicant: { 'credit score': score, age, 'monthly income': 5000, employment: 'Employed' }, 'Loan request': { amount: 1000, rate: 0.04, months: 12 } } as never).values;
    expect(run(600, 22)['Credit risk category']).toBe(3);
    expect(run(700, 22)['Credit risk category']).toBe(2);
    expect(run(700, 40)).toMatchObject({ 'Credit risk category': 0, 'Pre-approval': 'Approved' });
    expect(run(600, 40)['Pre-approval']).toBe('Referred');
    expect(warnings(model)).toEqual([]);
  });
  it('goes through the file and back', () => {
    const model = loan();
    apply(model, points({ aggregation: 'SUM' }));
    const xml = engine.serializeDmn(model as never);
    expect(xml).toMatch(/hitPolicy="COLLECT"[^>]*aggregation="SUM"|aggregation="SUM"[^>]*hitPolicy="COLLECT"/);
    expect(tableOf(engine.parseDmn(xml).model as unknown as DmnModel, 'Credit risk category')).toMatchObject({ hitPolicy: 'COLLECT', aggregation: 'SUM' });
  });
  it('set_hit_policy sets it, changes it and removes it', () => {
    const model = loan();
    apply(model, points());
    expect(tableOf(model, 'Credit risk category').aggregation).toBeUndefined();
    apply(model, { op: 'set_hit_policy', decision: 'Credit risk category', aggregation: 'COUNT' });
    expect(tableOf(model, 'Credit risk category')).toMatchObject({ hitPolicy: 'COLLECT', aggregation: 'COUNT' });
    apply(model, { op: 'set_hit_policy', decision: 'Credit risk category', aggregation: '' });
    expect('aggregation' in tableOf(model, 'Credit risk category')).toBe(false);
    apply(model, { op: 'set_hit_policy', decision: 'Credit risk category', hitPolicy: 'collect', aggregation: 'Min' });
    expect(tableOf(model, 'Credit risk category')).toMatchObject({ hitPolicy: 'COLLECT', aggregation: 'MIN' });
    // another hit policy does not keep the aggregation
    apply(model, { op: 'set_hit_policy', decision: 'Credit risk category', hitPolicy: 'FIRST' });
    expect(tableOf(model, 'Credit risk category')).toMatchObject({ hitPolicy: 'FIRST' });
    expect('aggregation' in tableOf(model, 'Credit risk category')).toBe(false);
  });
  it('is refused with another hit policy, and with a word that is no aggregation', () => {
    expect(() => apply(loan(), { op: 'set_hit_policy', decision: 'Credit risk category', aggregation: 'MAX' })).toThrow('An aggregation (MAX) needs the hit policy COLLECT, but "Credit risk category" has UNIQUE.');
    expect(() => apply(loan(), points({ hitPolicy: 'FIRST', aggregation: 'SUM' }))).toThrow(/needs the hit policy COLLECT/);
    expect(() => apply(loan(), points({ aggregation: 'AVERAGE' }))).toThrow('The aggregation "AVERAGE" is not known. Use SUM, MIN, MAX, COUNT, or "" for a list of all results.');
    expect(() => apply(loan(), { op: 'set_hit_policy', decision: 'Credit risk category', hitPolicy: 'BEST' })).toThrow(/The hit policy "BEST" is not known\. Use UNIQUE, FIRST/);
    expect(() => apply(loan(), { op: 'set_hit_policy', decision: 'Credit risk category' })).toThrow(/needs "hitPolicy", "aggregation" or both/);
  });
  it('shows in the list of changes', () => {
    const before = loan(), after = loan();
    apply(before, points());
    apply(after, points({ aggregation: 'MAX' }));
    expect(describeChanges(before, after, noTests(), noTests()).map(c => c.text)).toContain('Credit risk category: hit policy changes to COLLECT MAX (one number)');
    expect(describeChanges(after, before, noTests(), noTests()).map(c => c.text)).toContain('Credit risk category: hit policy changes to COLLECT (a list)');
  });
});

describe('a table whose result does not fit the type of its decision', () => {
  it('a list for a type that is one value gives a warning', () => {
    const model = loan();
    apply(model, points(), { op: 'set_type', element: 'Credit risk category', typeRef: 'number' });
    expect(warnings(model)).toHaveLength(1);
    expect(warnings(model)[0]).toMatch(/^The table of "Credit risk category" gives a list \(hit policy COLLECT with no aggregation\), but the type "number" of "Credit risk category" is one value\./);
    expect(warnings(model)[0]).toMatch(/Set an aggregation \(SUM, MIN, MAX or COUNT\), or give "Credit risk category" a type that is a list\.$/);
    // the type of the sample (tRisk, a text with allowed values) is one value too
    const kept = loan();
    apply(kept, points());
    expect(warnings(kept)).toHaveLength(1);
  });
  it('no warning for a list type, for an open type, and for the sample model', () => {
    expect(warnings(loan())).toEqual([]);
    const list = loan();
    apply(list, { op: 'add_type', name: 'tPoints', typeRef: 'number', isCollection: true }, points(), { op: 'set_type', element: 'Credit risk category', typeRef: 'tPoints' });
    expect(warnings(list)).toEqual([]);
    const open = loan();
    apply(open, points(), { op: 'set_type', element: 'Credit risk category', typeRef: 'Any' });
    expect(warnings(open)).toEqual([]);
  });
  it('one number for a list type gives a warning', () => {
    const model = loan();
    apply(model, { op: 'add_type', name: 'tPoints', typeRef: 'number', isCollection: true }, points({ aggregation: 'SUM' }), { op: 'set_type', element: 'Credit risk category', typeRef: 'tPoints' });
    expect(warnings(model)[0]).toMatch(/gives one number \(hit policy COLLECT with SUM\), but the type "tPoints" of "Credit risk category" is a list/);
  });
  it('RULE ORDER is a list too', () => {
    const model = loan();
    apply(model, points({ hitPolicy: 'RULE ORDER' }), { op: 'set_type', element: 'Credit risk category', typeRef: 'number' });
    expect(warnings(model)[0]).toMatch(/gives a list \(hit policy RULE ORDER\).*Change the hit policy, or give/);
  });
  it('no sample model has such a table', () => {
    for (const name of ['loan-pre-approval.dmn', 'order-price.dmn', 'fleet-insurance.dmn', 'rates.dmn', 'example-report-delivery.dmn']) expect(warnings(engine.parseDmn(sample(name)).model as unknown as DmnModel), name).toEqual([]);
  });
});
