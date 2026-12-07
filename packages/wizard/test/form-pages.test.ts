/**
 * Pages of a form: more than one input on a page (`inputs`), and a part of an input on a page (`only`).
 * How the pages look is tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { FormWizard, buildFormPlan, ownerOf } from '../src/form';
import { formRecord } from '../src/record';
import { formSubmitContent } from '../src/submit';
import { validateWizard } from '../src/sidecar';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, api, example } from './helpers';

const FLEET_DMN = example('fleet-insurance.dmn');
const loan = () => api.parseDmn(LOAN_DMN).model;
const fleet = () => api.parseDmn(FLEET_DMN).model;

/** The loan example with both inputs on one page. */
const onePage: FormSidecar = {
  mode: 'form',
  steps: [
    {
      inputs: ['Loan request', 'Applicant'],
      title: 'The loan and you',
      required: true,
      fields: {
        'Loan request.amount': { label: 'Loan amount', unit: 'DKK' },
        'Applicant.monthly income': { label: 'Income each month' },
        'Applicant.employment': { required: false },
      },
    },
  ],
};
/** The fleet example: the vehicles and the drivers on two pages. */
const split: FormSidecar = {
  mode: 'form',
  steps: [
    { input: 'Fleet', title: 'Vehicles', only: ['vehicles'] },
    { input: 'Fleet', title: 'Drivers', only: ['drivers'], fields: { drivers: { itemName: 'driver' } } },
  ],
};

const loanCheck = (steps: unknown) => {
  const data = parse(LOAN_YAML);
  data.steps = steps;
  return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api).problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
};
const fleetCheck = (steps: unknown) =>
  validateWizard({ sidecarText: stringify({ schemaVersion: 1, mode: 'form', model: { decision: 'Quote summary' }, steps }), xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api).problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);

describe('a page with more than one input', () => {
  it('has a part for each input, and the field keys start with the name of the input', () => {
    const plan = buildFormPlan(api, loan(), onePage);
    expect(plan.steps).toHaveLength(1);
    const [step] = plan.steps;
    expect(step).toMatchObject({ title: 'The loan and you', key: 'Loan request + Applicant', copyIndex: 0, input: 'Loan request' });
    expect(step.parts.map((p) => [p.input, p.title])).toEqual([['Loan request', 'Loan request'], ['Applicant', 'Applicant']]);
    expect(step.parts[0].root.children[0]).toMatchObject({ name: 'amount', label: 'Loan amount', unit: 'DKK', required: true });
    const applicant = step.parts[1].root.children;
    expect(applicant.find((f) => f.name === 'monthly income')).toMatchObject({ label: 'Income each month', required: true });
    expect(applicant.find((f) => f.name === 'employment')!.required).toBe(false);
    // each input once, for the values, the record and the Submit message
    expect(plan.inputs.map((p) => p.input)).toEqual(['Loan request', 'Applicant']);
    expect(plan.inputs[0].root.children[0].label).toBe('Loan amount');
  });

  it('a field key names the input with the longest name that fits', () => {
    expect(ownerOf('Loan request.amount', ['Loan', 'Loan request'])).toBe('Loan request');
    expect(ownerOf('Loan.amount', ['Loan', 'Loan request'])).toBe('Loan');
    expect(ownerOf('Loan request', ['Loan request'])).toBe('Loan request');
    expect(ownerOf('Loans.amount', ['Loan'])).toBeNull();
  });

  it('Next waits for the fields of both inputs, and the summary has both', () => {
    const w = new FormWizard(api, loan(), onePage);
    const before = [...w.problemsOf(0).byLabel.keys()];
    expect(before).toEqual(expect.arrayContaining(['Loan request.amount', 'Applicant.monthly income']));
    expect(before).not.toContain('Applicant.employment');
    expect(w.next().ok).toBe(false);
    w.setValue('Loan request', [], { amount: 180000, rate: 0.04, months: 240 });
    w.setValue('Applicant', [], { age: 40, 'monthly income': 40000, 'credit score': 700, employment: 'Employed' });
    expect(w.problemsOf(0).byLabel.size).toBe(0);
    expect(w.stepSummary(0)).toMatch(/180[ ,. ]?000 DKK · .* · 240 · 40 · 40[ ,. ]?000 · 700 · Employed/);
    expect(w.next().ok).toBe(true);
    expect(w.atResult).toBe(true);
    // the result page and the record show the values under the title of each input
    const rows = w.result().inputs;
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe('The loan and you');
    expect(rows[0].rows.filter((r) => r.depth === 0).map((r) => r.label)).toEqual(['Loan request', 'Applicant']);
    const record = formRecord(w, { date: new Date('2026-12-01T10:00:00Z') });
    expect(record).toMatch(/### The loan and you\n\n- Loan request: 3 values \(below\)\n- Applicant: 4 values \(below\)\n\n\*\*Loan request\*\*\n\n- Loan amount: 180000 DKK\n[\s\S]*\*\*Applicant\*\*\n\n- Age: 40\n- Income each month: 40000/);
  });

  it('two inputs with the same title keep both their values: the parts show the names of the inputs', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <inputData id="a" name="First customer" label="Customer"><variable name="First customer" typeRef="string"/></inputData>
      <inputData id="b" name="Second customer" label="Customer"><variable name="Second customer" typeRef="string"/></inputData>
      <decision id="d" name="Both"><variable name="Both"/>
        <informationRequirement><requiredInput href="#a"/></informationRequirement>
        <informationRequirement><requiredInput href="#b"/></informationRequirement>
        <literalExpression><text>First customer + Second customer</text></literalExpression></decision></definitions>`;
    const w = new FormWizard(api, api.parseDmn(xml).model!, { steps: [{ inputs: ['First customer', 'Second customer'] }] });
    expect(w.plan.steps[0].parts.map((p) => p.title)).toEqual(['First customer', 'Second customer']);
    expect(w.plan.steps[0].title).toBe('First customer · Second customer');
    w.setValue('First customer', [], 'Ann');
    w.setValue('Second customer', [], 'Bo');
    expect(w.inputDisplay(0)).toEqual({ 'First customer': 'Ann', 'Second customer': 'Bo' });
  });

  it('the Submit message has each input once', () => {
    const w = new FormWizard(api, loan(), onePage);
    const content = formSubmitContent(w, { date: new Date('2026-12-07T00:00:00Z') });
    expect(Object.keys(content.fields!.inputs)).toEqual(['Loan request', 'Applicant']);
  });

  it('the check finds a key that names no input of the page, and a field that is not there', () => {
    expect(loanCheck([{ inputs: ['Loan request', 'Applicant'], title: 'All', fields: { 'Loan request.amount': { label: 'Amount' } } }])).toEqual([]);
    expect(loanCheck([{ inputs: ['Loan request', 'Applicant'], fields: { amount: { label: 'Amount' } } }])).toEqual([
      'error steps[0].fields.amount: "amount" does not start with the name of an input of this step. On a step with "inputs", a field key starts with the name of the input, for example "Loan request.amount". The inputs are: "Loan request", "Applicant".',
    ]);
    expect(loanCheck([{ inputs: ['Loan request', 'Applicant'], fields: { 'Applicant.salary': { label: 'Salary' } } }])).toEqual([
      'error steps[0].fields.Applicant.salary: The input "Applicant" has no field "salary". Its fields are: "age", "monthly income", "credit score", "employment".',
    ]);
  });

  it('the check refuses "input" with "inputs", "only" with "inputs", an input two times, and an unknown input', () => {
    expect(loanCheck([{ input: 'Applicant', inputs: ['Loan request'] }])).toEqual(['error steps[0].input: A step has "input" or "inputs", not both. Put all its inputs in "inputs".']);
    expect(loanCheck([{ inputs: ['Loan request', 'Applicant'], only: ['age'] }])).toEqual(['error steps[0].only: "only" is for a step with one "input". On a step with "inputs", each input shows all its fields.']);
    expect(loanCheck([{ inputs: ['Applicant', 'Applicant'] }])).toEqual(['error steps[0].inputs[1]: The input "Applicant" is in "inputs" two times.']);
    expect(loanCheck([{ inputs: ['Loan request', 'Applicant'] }, { input: 'Applicant' }])).toEqual([
      'error steps[1].input: The input "Applicant" is on two steps. Put each input on one step, or use "only" to put a part of it on each step.',
    ]);
    expect(loanCheck([{ inputs: ['Loan request', 'Customer'] }])).toEqual([
      'error steps[0].inputs[1]: The model has no input data with the name "Customer". The decision "Pre-approval" uses: "Loan request", "Applicant".',
    ]);
    expect(loanCheck([{ inputs: [] }])).toEqual(['error steps[0].inputs: "inputs" is an empty list. Add at least one text, or remove the key.']);
  });
});

describe('a part of an input on a page (only)', () => {
  it('puts each listed field on its page; the input is in the values once', () => {
    const plan = buildFormPlan(api, fleet(), split);
    expect(plan.steps.map((s) => [s.key, s.title, s.parts[0].only])).toEqual([
      ['Fleet: vehicles', 'Vehicles', ['vehicles']],
      ['Fleet: drivers', 'Drivers', ['drivers']],
      ['Policy', 'Policy', undefined],
      ['Company', 'Company', undefined],
    ]);
    expect(plan.inputs.map((p) => p.input)).toEqual(['Fleet', 'Policy', 'Company']);
    // the wording of a page is in the fields of the input for the record and the Submit message
    expect(plan.inputs[0].root.children.find((f) => f.name === 'drivers')!.itemName).toBe('driver');
  });

  it('a problem in a field goes to the page that shows the field', () => {
    const w = new FormWizard(api, fleet(), split);
    w.setValue('Fleet', [], { vehicles: [{ id: 'v1', kind: 'truck', value: 'much', year: 2020, mileage: 1000, garaged: true }], drivers: [{ name: 'Ann', 'birth date': '1980-01-01', 'licence date': '2000-01-01', points: 40, claims: [] }] });
    const vehicles = [...w.problemsOf(0).byLabel.keys()];
    const drivers = [...w.problemsOf(1).byLabel.keys()];
    expect(vehicles.length).toBeGreaterThan(0);
    expect(vehicles.every((p) => p.startsWith('Fleet.vehicles'))).toBe(true);
    expect(drivers.length).toBeGreaterThan(0);
    expect(drivers.every((p) => p.startsWith('Fleet.drivers'))).toBe(true);
    expect(w.stepSummary(0)).toMatch(/1 vehicle/);
    expect(w.stepSummary(0)).not.toMatch(/driver/);
    expect(w.stepSummary(1)).toMatch(/1 driver/);
  });

  it('a problem in a field with a dot in its name goes to the page that shows it', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tPerson">
        <itemComponent name="age.years"><typeRef>number</typeRef></itemComponent>
        <itemComponent name="name"><typeRef>string</typeRef></itemComponent>
      </itemDefinition>
      <inputData id="i" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
      <decision id="d" name="Adult"><variable name="Adult"/>
        <informationRequirement><requiredInput href="#i"/></informationRequirement>
        <literalExpression><text>Person.name</text></literalExpression></decision></definitions>`;
    const w = new FormWizard(api, api.parseDmn(xml).model!, { steps: [{ input: 'Person', only: ['age.years'] }, { input: 'Person', only: ['name'] }] });
    w.setValue('Person', ['age.years'], 'many');
    expect([...w.problemsOf(0).byLabel.keys()]).toEqual(['Person.age.years']);
    expect([...w.problemsOf(1).byLabel.keys()]).toEqual([]);
    expect(w.next().ok).toBe(false);
  });

  it('a problem of the whole input waits for its last page, so a rule of the type can name a later field', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tPerson">
        <itemComponent name="age"><typeRef>number</typeRef></itemComponent>
        <itemComponent name="name"><typeRef>string</typeRef></itemComponent>
        <typeConstraint><text>?.name != null</text></typeConstraint>
      </itemDefinition>
      <inputData id="i" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
      <decision id="d" name="Adult"><variable name="Adult"/>
        <informationRequirement><requiredInput href="#i"/></informationRequirement>
        <literalExpression><text>Person.age >= 18</text></literalExpression></decision></definitions>`;
    const w = new FormWizard(api, api.parseDmn(xml).model!, { steps: [{ input: 'Person', only: ['age'] }, { input: 'Person', only: ['name'] }] });
    w.setValue('Person', ['age'], 40);
    expect(w.evaluation.issues.some((i) => i.severity === 'error' && i.code.startsWith('INPUT'))).toBe(true);
    expect(w.next().ok).toBe(true);
    expect([...w.problemsOf(1).byLabel.keys(), ...w.problemsOf(1).other].length).toBe(1);
    expect(w.next().ok).toBe(false);
    w.setValue('Person', ['name'], 'Ann');
    expect(w.next().ok).toBe(true);
  });

  it('example values of one page fill only the fields of that page', () => {
    const w = new FormWizard(api, fleet(), split);
    w.setExample({ values: { Fleet: { vehicles: [{ id: 'v9' }], drivers: [{ name: 'Bo' }] } } });
    expect(w.hasExample(1)).toBe(true);
    w.useExample(1);
    expect(w.getValue('Fleet', ['drivers', 0, 'name'])).toBe('Bo');
    expect(w.getValue('Fleet', ['vehicles'])).toBeUndefined();
    w.useExample();
    expect(w.getValue('Fleet', ['vehicles', 0, 'id'])).toBe('v9');
  });

  it('an example that is not a map does not change the fields of the other pages', () => {
    const w = new FormWizard(api, fleet()!, split);
    w.setValue('Fleet', ['drivers'], [{ name: 'Ann' }]);
    w.setExample({ values: { Fleet: null } });
    expect(w.hasExample(0)).toBe(false);
    expect(w.useExample(0)).toBe(false);
    expect(w.values.Fleet).toEqual({ drivers: [{ name: 'Ann' }] });
  });

  it('the result and the record show the fields of each page under its title', () => {
    const w = new FormWizard(api, fleet(), split);
    w.setValue('Fleet', [], { vehicles: [], drivers: [] });
    w.goTo(w.plan.steps.length);
    const pages = w.result().inputs;
    expect(pages.map((p) => [p.title, p.rows[0]?.label])).toEqual([
      ['Vehicles', 'Vehicles'],
      ['Drivers', 'Drivers'],
      ['Policy', 'Start date'],
      ['Company', 'Name'],
    ]);
    expect(pages[0].rows.some((r) => r.label === 'Drivers')).toBe(false);
  });

  it('the check: a field of the input that is on no page, a field on two pages, a field that is not there, an input with no fields', () => {
    expect(fleetCheck(split.steps)).toEqual([]);
    expect(fleetCheck([{ input: 'Fleet', only: ['vehicles'] }])).toEqual([
      'warning steps[0].only: The field "drivers" of "Fleet" is on no step, so the model gets no value for it. Add it to "only" of a step.',
    ]);
    expect(fleetCheck([{ input: 'Fleet', only: ['vehicles', 'drivers'] }, { input: 'Fleet', only: ['drivers'] }])).toEqual([
      'error steps[1].only[0]: The field "drivers" of "Fleet" is on two steps: steps[0] and this one.',
    ]);
    expect(fleetCheck([{ input: 'Fleet', only: ['vehicles', 'trailers', 'drivers'] }])).toEqual([
      'error steps[0].only[1]: The input "Fleet" has no field "trailers". Its fields are: "vehicles", "drivers".',
    ]);
    expect(fleetCheck([{ input: 'Fleet' }, { input: 'Fleet', only: ['drivers'] }])).toEqual([
      'error steps[1].only: The input "Fleet" has a step of its own (steps[0]), so it cannot also be on a step with "only". Use "only" on each step that shows a part of it.',
    ]);
    expect(fleetCheck([...split.steps!, { input: 'Fleet' }])).toEqual([
      'error steps[2].input: The input "Fleet" is on a step with "only", so it cannot also be on a step of its own. Use "only" on each step that shows a part of it.',
    ]);
    expect(fleetCheck([{ input: 'Fleet', only: ['vehicles'], fields: { 'drivers': { itemName: 'driver' } } }, { input: 'Fleet', only: ['drivers'] }])).toEqual([
      'warning steps[0].fields.drivers: The field "drivers" is not on this step, because "only" lists "vehicles". Put the text on the step that shows the field.',
    ]);
    expect(loanCheck([{ input: 'Loan request', only: ['amount', 'rate', 'months'] }])).toEqual([]);
  });
});
