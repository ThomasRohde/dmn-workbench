/**
 * The rename of a field of a data type: the new name goes to the FEEL text, the columns and the test cases
 * that use the field, and only to them. Before, the model broke with no message.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import type { DecisionTable, DmnModel } from '../src/engine';
import { exprOf, findByName } from '../src/model-ops';
import { renameField } from '../src/field-rename';
import { setImportedModels } from '../src/imports/registry';
import { applyOperations } from '../src/proposals';
import { parseTests } from '../src/tests-file';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loan = () => engine.parseDmn(sample('loan-pre-approval.dmn')).model as unknown as DmnModel;
const loanTests = () => parseTests(sample('loan-pre-approval.tests.yaml')).doc;
const texts = (model: DmnModel) => JSON.stringify(model.drgElements.map(e => exprOf(e)));

describe('renameFieldInFeel', () => {
  type T = { fields: Record<string, T | undefined> };
  const tAddress: T = { fields: { city: undefined } };
  const tOther: T = { fields: { age: undefined } };
  const tPerson: T = { fields: { age: undefined, address: tAddress, 'credit score': undefined, cars: tOther } };
  const names: Record<string, T> = { Applicant: tPerson, Applicants: tPerson, Car: tOther };
  const rename = (text: string, from = 'age', to = 'years', owner = tPerson, mode: 'expression' | 'unaryTests' = 'expression', input?: T) =>
    engine.renameFieldInFeel(text, from, to, { ofName: n => names[n], field: (t, n) => t.fields[n], has: (t, n) => n in t.fields, isName: n => n in names || n === 'Position', resultOf: n => (n === 'Best applicant' ? tPerson : undefined), isOwner: t => t === owner }, { mode, names: ['Best applicant', 'credit score'], input });
  const cases: [string, string][] = [
    ['Applicant.age >= 18', 'Applicant.years >= 18'],
    ['Applicant . age + Car.age', 'Applicant . years + Car.age'],
    ['Applicants[age > 18 and item.age < 70]', 'Applicants[years > 18 and item.years < 70]'],
    ['for a in Applicants return a.age', 'for a in Applicants return a.years'],
    ['some a in Applicants satisfies a.age > 60', 'some a in Applicants satisfies a.years > 60'],
    ['Applicants[1].age', 'Applicants[1].years'],
    ['Best applicant(Applicants).age', 'Best applicant(Applicants).years'],
    ['{age: Applicant.age, result: age + 1}.result', '{age: Applicant.years, result: age + 1}.result'],
    ['if Applicant.age > 1 then "age" else "Applicant.age"', 'if Applicant.years > 1 then "age" else "Applicant.age"'],
    ['Car.age', 'Car.age'],
  ];
  for (const [text, expected] of cases) it(text, () => expect(rename(text)).toMatchObject({ text: expected, unsure: 0 }));
  it('renames a field of a field, and a name with a space', () => {
    expect(rename('Applicant.address.city', 'city', 'town', tAddress)?.text).toBe('Applicant.address.town');
    expect(rename('Applicant.credit score > 600', 'credit score', 'score')?.text).toBe('Applicant.score > 600');
  });
  it('counts a use on a value of a type that is not known, and leaves it', () => {
    expect(rename('Other.age + Applicant.age')).toEqual({ text: 'Other.age + Applicant.years', unsure: 1, type: undefined });
    expect(rename('{a: 1}.age')).toMatchObject({ text: '{a: 1}.age', unsure: 1 });
  });
  it('reads a table cell, where ? is the value of the column', () => {
    expect(rename('?.age > 18', 'age', 'years', tPerson, 'unaryTests', tPerson)?.text).toBe('?.years > 18');
    expect(rename('> 18', 'age', 'years', tPerson, 'unaryTests')?.text).toBe('> 18');
  });
  it('does not guess when two branches or the items of a list have different types', () => {
    expect(rename('(if false then Applicant else Car).age')).toMatchObject({ text: '(if false then Applicant else Car).age', unsure: 1 });
    expect(rename('(if true then Applicant else Applicants[1]).age')?.text).toBe('(if true then Applicant else Applicants[1]).years');
    expect(rename('[Applicant, Car][1].age')).toMatchObject({ text: '[Applicant, Car][1].age', unsure: 1 });
    expect(rename('[Applicant, Applicant][1].age')?.text).toBe('[Applicant, Applicant][1].years');
  });
  it('a field of the items of an inner filter hides the same name of the outer filter', () => {
    expect(rename('Applicants[count(cars[age > 18]) > 0].age')).toMatchObject({ text: 'Applicants[count(cars[age > 18]) > 0].years', unsure: 0 });
    expect(rename('Applicants[count(cars[item.age > 18]) > age].age')?.text).toBe('Applicants[count(cars[item.age > 18]) > years].years');
  });
  it('does not change a name in a filter that is also a name from outside', () => {
    expect(rename('Applicants[Position].Position', 'Position', 'place', { fields: {} })).toMatchObject({ unsure: 0 });
    const withPosition: T = { fields: { Position: undefined } };
    names.Ranked = withPosition;
    expect(rename('Ranked[Position].Position', 'Position', 'place', withPosition)).toMatchObject({ text: 'Ranked[Position].place', unsure: 1 });
    expect(rename('for Position in [1] return Ranked[Position].Position', 'Position', 'place', withPosition)).toMatchObject({ text: 'for Position in [1] return Ranked[Position].place' });
    delete names.Ranked;
  });
  it('a field with the name "item" is the field inside a filter, not the whole item', () => {
    const tBox: T = { fields: { item: undefined } };
    names.Boxes = tBox;
    expect(rename('Boxes[item > 18].item', 'item', 'value', tBox)).toMatchObject({ text: 'Boxes[value > 18].value', unsure: 0 });
    delete names.Boxes;
    expect(rename('Applicants[item.age > 18]')?.text).toBe('Applicants[item.years > 18]');
  });
  it('counts a filter that uses the new name for something from outside', () => {
    expect(rename('Applicants[age > years].age')).toMatchObject({ unsure: 1 });
  });
  it('keeps a comment between the dot and the name', () => {
    expect(rename('Applicant. /* a.b */ age')?.text).toBe('Applicant. /* a.b */ years');
    expect(rename('(Applicant) /* x.y */ . age + 1')?.text).toBe('(Applicant) /* x.y */ . years + 1');
  });
  it('says when the text cannot be read', () => expect(rename('Applicant.age +')).toBe(null));
});

describe('the rename of a field in a model', () => {
  it('changes the FEEL text and the test cases, and the tests still pass', () => {
    const model = loan(), tests = loanTests();
    const owner = model.itemDefinitions.find(d => d.name === 'tApplicant')!;
    const index = owner.components.findIndex(c => c.name === 'credit score');
    expect(texts(model)).toContain('Applicant.credit score');
    const before = tests.cases.filter(c => 'credit score' in (c.inputs.Applicant ?? {})).length;
    expect(before).toBeGreaterThan(0);
    // the results of each case before the rename (the sample has a case that fails on purpose)
    const was = tests.cases.map(c => engine.createEngine(model as never).evaluate(structuredClone(c.inputs)).values);

    expect(renameField(model, tests, owner, index, 'score')).toEqual({ unsure: [] });
    expect(owner.components[index].name).toBe('score');
    expect(texts(model)).not.toContain('credit score');
    expect(texts(model)).toContain('Applicant.score');
    expect(tests.cases.filter(c => 'score' in (c.inputs.Applicant ?? {})).length).toBe(before);
    expect(tests.cases.some(c => 'credit score' in (c.inputs.Applicant ?? {}))).toBe(false);

    const run = engine.createEngine(model as never);
    tests.cases.forEach((c, i) => {
      const result = run.evaluate(c.inputs);
      expect(result.issues.filter(issue => issue.severity === 'error')).toEqual([]);
      expect(result.values).toEqual(was[i]);
    });
  });

  it('refuses a name that another field has, and an empty name', () => {
    const model = loan();
    const owner = model.itemDefinitions.find(d => d.name === 'tApplicant')!;
    expect(renameField(model, null, owner, 0, owner.components[1].name).error).toMatch(/exists already/);
    expect(renameField(model, null, owner, 0, '  ').error).toMatch(/cannot be empty/);
    expect(renameField(model, null, owner, 0, 'item').error).toMatch(/whole item/);
  });

  it('renames the output column of a table that gives a value of the type', () => {
    const model = loan();
    const [changed] = [applyOperations(model, parseTests('cases: []\n').doc, [
      { op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] },
      { op: 'add_element', kind: 'decision', name: 'Offer', typeRef: 'tOffer' },
      { op: 'add_requirement', element: 'Offer', requires: 'Applicant' },
      { op: 'set_table', element: 'Offer', inputs: [{ expression: 'Applicant.age' }], outputs: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }], rules: [{ when: ['-'], then: ['5', '12'] }] },
      { op: 'add_element', kind: 'decision', name: 'Offer text', typeRef: 'string' },
      { op: 'add_requirement', element: 'Offer text', requires: 'Offer' },
      { op: 'set_expression', element: 'Offer text', text: 'string(Offer.rate) + " for " + string(Offer.term)' },
      { op: 'update_type', name: 'tOffer', renameFields: [{ from: 'rate', to: 'interest rate' }] },
    ])];
    const m = (changed as unknown as { model?: DmnModel }).model ?? model;
    const table = exprOf(findByName(m, 'Offer')!) as DecisionTable;
    expect(table.outputs.map(o => o.name)).toEqual(['interest rate', 'term']);
    expect(JSON.stringify(exprOf(findByName(m, 'Offer text')!))).toContain('string(Offer.interest rate) + \\" for \\" + string(Offer.term)');
  });

  it('reads the parameters of a BKM, its table, and a cell with ? on a column with no field name in it', () => {
    const model = loan();
    applyOperations(model, parseTests('cases: []\n').doc, [
      { op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] },
      { op: 'add_element', kind: 'bkm', name: 'Better offer', typeRef: 'tOffer', parameters: [{ name: 'first', typeRef: 'tOffer' }, { name: 'second', typeRef: 'tOffer' }] },
      { op: 'set_expression', element: 'Better offer', text: 'if first.rate < second.rate then first else second' },
      { op: 'add_element', kind: 'decision', name: 'Old enough', typeRef: 'boolean' },
      { op: 'add_requirement', element: 'Old enough', requires: 'Applicant' },
      { op: 'set_table', element: 'Old enough', inputs: [{ expression: 'Applicant' }], outputs: [{ name: 'Old enough', typeRef: 'boolean' }], rules: [{ when: ['?.age >= 18'], then: ['true'] }, { when: ['-'], then: ['false'] }] },
      { op: 'update_type', name: 'tOffer', renameFields: [{ from: 'rate', to: 'interest' }] },
      { op: 'update_type', name: 'tApplicant', renameFields: [{ from: 'age', to: 'years' }] },
    ]);
    expect(JSON.stringify(exprOf(findByName(model, 'Better offer')!))).toContain('if first.interest < second.interest then first else second');
    expect((exprOf(findByName(model, 'Old enough')!) as DecisionTable).rules[0].inputEntries[0].text).toBe('?.years >= 18');
  });

  it('a parameter has its type only inside its function', () => {
    const model = loan();
    const applicant = findByName(model, 'Applicant')!;
    const decision = findByName(model, 'Pre-approval')!;
    const literal = (text: string) => ({ kind: 'literal' as const, id: 'x' + text.length, text });
    // "Applicant" is the input of the model in the first entry, and a parameter of another type in the second
    (decision as { expression?: unknown }).expression = { kind: 'context', id: 'ctx', entries: [
      { variable: { name: 'first' }, expression: literal('Applicant.age') },
      { variable: { name: 'second' }, expression: { kind: 'function', id: 'fn', parameters: [{ name: 'Applicant', typeRef: 'number' }], body: literal('Applicant.age') } },
      { expression: literal('first') },
    ] };
    const owner = model.itemDefinitions.find(d => d.name === (applicant as { variable: { typeRef?: string } }).variable.typeRef)!;
    const result = renameField(model, null, owner, owner.components.findIndex(c => c.name === 'age'), 'years');
    const text = JSON.stringify(exprOf(decision));
    expect(text).toContain('"text":"Applicant.years"');
    expect(text).toContain('"text":"Applicant.age"');
    expect(result.unsure).toEqual(['Pre-approval']);
  });

  // version 1.1: the static types say what a decision with no declared type gives
  it('finds a value that comes out of another value: a decision with no type, and an entry of a context', () => {
    const model = loan();
    const applicant = findByName(model, 'Applicant')!;
    const literal = (text: string) => ({ kind: 'literal' as const, id: 'v' + text.length, text });
    const decision = (id: string, name: string, needs: Record<string, string>[], expression: unknown) => ({ kind: 'decision', id, name, variable: { name }, informationRequirements: needs, knowledgeRequirements: [], authorityRequirements: [], expression });
    (model.drgElements as unknown[]).push(
      decision('d_who', 'Who', [{ requiredInput: applicant.id }], literal('Applicant')),
      decision('d_adult', 'Adult', [{ requiredDecision: 'd_who' }], literal('Who.age >= 18')),
      decision('d_ctx', 'In a context', [{ requiredInput: applicant.id }], { kind: 'context', id: 'c', entries: [{ variable: { name: 'person' }, expression: literal('Applicant') }, { expression: literal('person.age + 1') }] }),
    );
    expect(engine.validateModel(model as never).filter(i => i.severity === 'error')).toEqual([]);
    const owner = model.itemDefinitions.find(d => d.name === (applicant as { variable: { typeRef?: string } }).variable.typeRef)!;
    const result = renameField(model, null, owner, owner.components.findIndex(c => c.name === 'age'), 'years');
    expect(result.unsure).toEqual([]);
    expect(JSON.stringify(exprOf(findByName(model, 'Adult')!))).toContain('Who.years >= 18');
    expect(JSON.stringify(exprOf(findByName(model, 'In a context')!))).toContain('person.years + 1');
    expect(engine.validateModel(model as never).filter(i => i.severity === 'error')).toEqual([]);
  });

  it('a decision with no type that gives a value of one of two types with the same fields is not sure', () => {
    const model = loan();
    const applicant = findByName(model, 'Applicant')!;
    const typeName = (applicant as { variable: { typeRef?: string } }).variable.typeRef!;
    const owner = model.itemDefinitions.find(d => d.name === typeName)!;
    // a second type with the same fields, and an input of it
    model.itemDefinitions.push({ ...JSON.parse(JSON.stringify(owner)), name: 'tTwin', id: 'twin' });
    const literal = (text: string) => ({ kind: 'literal' as const, id: 'x' + text.length, text });
    const decision = (id: string, name: string, needs: Record<string, string>[], expression: unknown) => ({ kind: 'decision', id, name, variable: { name }, informationRequirements: needs, knowledgeRequirements: [], authorityRequirements: [], expression });
    (model.drgElements as unknown[]).push(
      { kind: 'inputData', id: 'i_twin', name: 'Twin', variable: { name: 'Twin', typeRef: 'tTwin' } },
      decision('d_sel', 'Selected', [{ requiredInput: applicant.id }, { requiredInput: 'i_twin' }], literal('if false then Applicant else Twin')),
      decision('d_old', 'Old', [{ requiredDecision: 'd_sel' }], literal('Selected.age >= 18')),
    );
    const result = renameField(model, null, owner, owner.components.findIndex(c => c.name === 'age'), 'years');
    expect(result.unsure).toContain('Old');
    expect(JSON.stringify(exprOf(findByName(model, 'Old')!))).toContain('Selected.age >= 18');
  });

  it('does not trust the type of a decision with no type when an imported model has a type with the same name', () => {
    const model = loan();
    const applicant = findByName(model, 'Applicant')!;
    const typeName = (applicant as { variable: { typeRef?: string } }).variable.typeRef!;
    const literal = (text: string) => ({ kind: 'literal' as const, id: 'w' + text.length, text });
    const decision = (id: string, name: string, needs: Record<string, string>[], expression: unknown) => ({ kind: 'decision', id, name, variable: { name }, informationRequirements: needs, knowledgeRequirements: [], authorityRequirements: [], expression });
    (model.drgElements as unknown[]).push(
      decision('d_who', 'Who', [{ requiredInput: applicant.id }], literal('Applicant')),
      decision('d_adult', 'Adult', [{ requiredDecision: 'd_who' }], literal('Who.age >= 18')),
    );
    const other = engine.createModel('Other');
    other.namespace = 'urn:other';
    other.itemDefinitions.push({ name: typeName, components: [{ name: 'age', typeRef: 'number', components: [] }] } as never);
    setImportedModels({ 'urn:other': other });
    try {
      const owner = model.itemDefinitions.find(d => d.name === typeName)!;
      const result = renameField(model, null, owner, owner.components.findIndex(c => c.name === 'age'), 'years');
      expect(result.unsure).toContain('Adult');
      expect(JSON.stringify(exprOf(findByName(model, 'Adult')!))).toContain('Who.age >= 18');
    } finally { setImportedModels({}); }
  });

  it('renames the output column of a table inside a context entry with the type', () => {
    const model = loan();
    applyOperations(model, parseTests('cases: []\n').doc, [{ op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] }]);
    const decision = findByName(model, 'Pre-approval')!;
    const literal = (text: string) => ({ kind: 'literal' as const, id: 'l' + text.length, text });
    const table = { kind: 'decisionTable', id: 't', hitPolicy: 'UNIQUE', inputs: [], annotations: [], outputs: [{ id: 'o1', name: 'rate' }, { id: 'o2', name: 'term' }], rules: [{ id: 'r', inputEntries: [], outputEntries: [literal('5'), literal('12')], annotationEntries: [] }] };
    (decision as { expression?: unknown }).expression = { kind: 'context', id: 'ctx', entries: [{ variable: { name: 'offer', typeRef: 'tOffer' }, expression: table }, { expression: literal('offer.rate') }] };
    const owner = model.itemDefinitions.find(d => d.name === 'tOffer')!;
    expect(renameField(model, null, owner, 0, 'interest')).toEqual({ unsure: [] });
    const text = JSON.stringify(exprOf(decision));
    expect(text).toContain('"name":"interest"');
    expect(text).toContain('"text":"offer.interest"');
  });

  it('names a decision that builds a value of the type in its text', () => {
    const model = loan();
    applyOperations(model, parseTests('cases: []\n').doc, [
      { op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] },
      { op: 'add_element', kind: 'decision', name: 'Offer', typeRef: 'tOffer' },
      { op: 'set_expression', element: 'Offer', text: '{rate: 5, term: 12}' },
    ]);
    const owner = model.itemDefinitions.find(d => d.name === 'tOffer')!;
    expect(renameField(model, null, owner, 0, 'interest')).toEqual({ unsure: ['Offer'] });
  });

  it('an assistant gets the names of the elements that are not sure, and can then correct them in one proposal', () => {
    const start = () => {
      const model = loan();
      applyOperations(model, parseTests('cases: []\n').doc, [
        { op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] },
        { op: 'add_element', kind: 'decision', name: 'Offer', typeRef: 'tOffer' },
        { op: 'set_expression', element: 'Offer', text: '{rate: 5, term: 12}' },
      ]);
      return model;
    };
    expect(() => applyOperations(start(), parseTests('cases: []\n').doc, [{ op: 'update_type', name: 'tOffer', renameFields: [{ from: 'rate', to: 'interest' }] }])).toThrow(/was not renamed, because "Offer" may use it.*allowUnsure/);
    const model = start();
    applyOperations(model, parseTests('cases: []\n').doc, [
      { op: 'update_type', name: 'tOffer', renameFields: [{ from: 'rate', to: 'interest', allowUnsure: true }] },
      { op: 'set_expression', element: 'Offer', text: '{interest: 5, term: 12}' },
    ]);
    expect(model.itemDefinitions.find(d => d.name === 'tOffer')!.components[0].name).toBe('interest');
  });

  it('renames the column of a relation with the type', () => {
    const model = loan();
    applyOperations(model, parseTests('cases: []\n').doc, [{ op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] }, { op: 'add_type', name: 'tOffers', typeRef: 'tOffer', isCollection: true }]);
    const decision = findByName(model, 'Pre-approval')! as { expression?: unknown; variable: { typeRef?: string } };
    decision.variable.typeRef = 'tOffers';
    decision.expression = { kind: 'relation', id: 'rel', columns: [{ name: 'rate' }, { name: 'term' }], rows: [{ cells: [{ kind: 'literal', id: 'c1', text: '5' }, { kind: 'literal', id: 'c2', text: '12' }] }] };
    const owner = model.itemDefinitions.find(d => d.name === 'tOffer')!;
    expect(renameField(model, null, owner, 0, 'interest')).toEqual({ unsure: [] });
    expect(JSON.stringify(decision.expression)).toContain('"columns":[{"name":"interest"},{"name":"term"}]');
    // a cell of a column with a type that builds the value in its text is named
    applyOperations(model, parseTests('cases: []\n').doc, [{ op: 'add_type', name: 'tWrap', fields: [{ name: 'offer', typeRef: 'tOffer' }] }]);
    decision.variable.typeRef = 'tWrap';
    decision.expression = { kind: 'relation', id: 'rel2', columns: [{ name: 'offer', typeRef: 'tOffer' }], rows: [{ cells: [{ kind: 'literal', id: 'c3', text: '{interest: 5, term: 12}' }] }] };
    expect(renameField(model, null, owner, 0, 'rate')).toEqual({ unsure: ['Pre-approval'] });
    owner.components[0].name = 'interest';
    decision.variable.typeRef = 'tOffers';
    // the same inside a boxed list of the type
    decision.expression = { kind: 'list', id: 'list', items: [{ kind: 'relation', id: 'rel', columns: [{ name: 'interest' }, { name: 'term' }], rows: [] }] };
    expect(renameField(model, null, owner, 0, 'rate')).toEqual({ unsure: [] });
    expect(JSON.stringify(decision.expression)).toContain('"columns":[{"name":"rate"},{"name":"term"}]');
  });

  it('changes the permitted values of the type, and names a table cell that builds the value', () => {
    const model = loan();
    applyOperations(model, parseTests('cases: []\n').doc, [
      { op: 'add_type', name: 'tOffer', fields: [{ name: 'rate', typeRef: 'number' }, { name: 'term', typeRef: 'number' }] },
      { op: 'add_element', kind: 'decision', name: 'Offer', typeRef: 'tOffer' },
      { op: 'set_table', element: 'Offer', inputs: [], outputs: [{ name: 'Offer', typeRef: 'tOffer' }], rules: [{ when: [], then: ['{rate: 5, term: 12}'] }] },
    ]);
    const owner = model.itemDefinitions.find(d => d.name === 'tOffer')!;
    owner.allowedValues = { text: '?.rate >= 0' } as never;
    expect(renameField(model, null, owner, 0, 'interest')).toEqual({ unsure: ['Offer'] });
    expect(owner.allowedValues?.text).toBe('?.interest >= 0');
  });

  it('refuses a rename of a field that the type does not have', () => {
    expect(() => applyOperations(loan(), parseTests('cases: []\n').doc, [{ op: 'update_type', name: 'tApplicant', renameFields: [{ from: 'nothing', to: 'x' }] }])).toThrow(/has no field "nothing"/);
  });
});
