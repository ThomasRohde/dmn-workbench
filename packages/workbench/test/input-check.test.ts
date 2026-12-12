/**
 * The check of the input values of a test case. In a trial, 20 of 39 test cases gave a list in a wrong form.
 * All passed, and no answer said a word. A warning does not make a case fail, but it must show.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import type { DmnModel } from '../src/engine';
import { caseNotes, noteFields, warningsOf, warningNote } from '../src/input-check';
import { evaluateBatch } from '../src/batch';
import { parseTests } from '../src/tests-file';
import { createEngine } from '../src/engine';
import { setImportedModels } from '../src/imports/registry';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** The loan model, with one more input: a list of applicants. No decision reads it. */
const loanXml = () => sample('loan-pre-approval.dmn').replace('<inputData id="in_loan"',
  '<itemDefinition id="t_apps" name="tApplicants" isCollection="true"><typeRef>tApplicant</typeRef></itemDefinition>\n  <inputData id="in_co" name="Co applicants"><variable id="v_co" name="Co applicants" typeRef="tApplicants"/></inputData>\n  <inputData id="in_loan"');
const loan = () => engine.parseDmn(loanXml()).model as unknown as DmnModel;
const applicant = { age: 30, 'monthly income': 5000, 'credit score': 700, employment: 'Employed' };
const request = { amount: 10000, rate: 5, months: 24 };
const notes = (inputs: Record<string, unknown>) => {
  const model = loan();
  return caseNotes(model, inputs, engine.createEngine(model as never).evaluate(inputs) as never);
};

describe('the notes of a test case', () => {
  it('has nothing to say about input in the right form', () => {
    expect(notes({ Applicant: applicant, 'Loan request': request, 'Co applicants': [applicant] })).toEqual({ inputWarnings: [], problems: [], remarks: [] });
  });
  it('the test cases of the samples have no warning', () => {
    for (const name of ['loan-pre-approval', 'order-price', 'fleet-insurance']) {
      const model = engine.parseDmn(sample(name + '.dmn')).model as unknown as DmnModel;
      const runner = engine.createEngine(model as never);
      for (const c of parseTests(sample(name + '.tests.yaml')).doc.cases) {
        const n = caseNotes(model, c.inputs, runner.evaluate(c.inputs ?? {}) as never);
        expect(n.inputWarnings, `${name}: ${c.name}`).toEqual([]);
      }
    }
  });
  it('says a wrong kind of value', () => {
    const n = notes({ Applicant: { ...applicant, age: 'old' }, 'Loan request': request });
    expect(n.inputWarnings).toEqual(['The input "Applicant.age" must be of type number, but the value is "old". Write a number such as 1250.5, with no unit.']);
  });
  it('says a value that is not a list, where the type is a list', () => {
    const n = notes({ Applicant: applicant, 'Loan request': request, 'Co applicants': applicant });
    expect(n.inputWarnings.join(' ')).toContain('The input "Co applicants" must be a list');
  });
  it('says an item of a list in a wrong form: the fault of the trial, a list of lists', () => {
    const n = notes({ Applicant: applicant, 'Loan request': request, 'Co applicants': [[30, 5000, 700, 'Employed']] });
    expect(n.inputWarnings.join(' ')).toContain('The input "Co applicants[1]" must have the fields age, monthly income, credit score and employment');
  });
  it('says a list where the type is one value', () => {
    const n = notes({ Applicant: [applicant, applicant], 'Loan request': request });
    expect(n.inputWarnings.join(' ')).toContain('The input "Applicant" must have the fields');
  });
  it('says a field that the type does not have, and remarks the field with no value', () => {
    const { 'credit score': _, ...rest } = applicant;
    const n = notes({ Applicant: { ...rest, credit_score: 700 }, 'Loan request': request });
    expect(n.inputWarnings).toEqual(['The input "Applicant" has the field "credit_score", but its type has no field with this name, so the value is not used. The fields are age, monthly income, credit score and employment.']);
    expect(n.remarks).toEqual(['"Applicant" has no value for the field "credit score".']);
  });
  it('a field with no value alone is a remark, not a warning', () => {
    const { employment: _, ...rest } = applicant;
    const n = notes({ Applicant: rest, 'Loan request': request });
    expect(n.inputWarnings).toEqual([]);
    expect(n.remarks).toEqual(['"Applicant" has no value for the field "employment".']);
    expect(warningsOf({ notes: n }).filter(w => w.includes('employment" has no value'))).toEqual([]);
  });
  it('says a value that is not allowed', () => {
    const n = notes({ Applicant: { ...applicant, employment: 'Pirate' }, 'Loan request': request });
    expect(n.inputWarnings.join(' ')).toContain('The value "Pirate" is not allowed for "Applicant.employment"');
  });
  it('says an input name that the model does not have', () => {
    const n = notes({ Applicant: applicant, 'Loan request': request, Applicants: [applicant] });
    expect(n.inputWarnings).toEqual(['The input value "Applicants" is not used: the model has no input data element with this name.']);
  });
  it('says an input with no value, when a decision reads it', () => {
    const n = notes({ Applicant: applicant });
    expect(n.inputWarnings).toEqual(['The input "Loan request" has no value. A decision reads it, and gets null.']);
    // no decision reads the list of applicants, and null is a value
    expect(notes({ Applicant: applicant, 'Loan request': null }).inputWarnings).toEqual([]);
  });
  it('does not say a problem of the model again for each case', () => {
    const model = loan();
    const evaluation = engine.createEngine(model as never).evaluate({ Applicant: applicant, 'Loan request': request });
    evaluation.issues.push({ severity: 'warning', code: 'UNKNOWN_NAME', message: 'The name x is not known here.' }, { severity: 'error', code: 'NO_LOGIC', message: 'no logic' });
    expect(caseNotes(model, { Applicant: applicant, 'Loan request': request }, evaluation as never).problems).toEqual(['The name x is not known here.']);
    expect(caseNotes(model, { Applicant: applicant, 'Loan request': request }, evaluation as never, new Set(['The name x is not known here.'])).problems).toEqual([]);
  });
  it('gives the fields of an answer only when there is something, and a sentence for the top', () => {
    expect(noteFields({ notes: { inputWarnings: [], problems: [], remarks: [] } })).toEqual({});
    expect(noteFields({ notes: { inputWarnings: ['a'], problems: [], remarks: ['r'] } })).toEqual({ inputWarnings: ['a'], remarks: ['r'] });
    expect(warningNote(1)).toMatch(/^1 test case has a warning/);
    expect(warningNote(20)).toMatch(/^20 test cases have a warning/);
  });
});

describe('evaluate_cases', () => {
  it('counts the rows with a warning, also when they match', () => {
    const { 'credit score': _, ...rest } = applicant;
    const out = evaluateBatch(loan(), { cases: [
      { id: 1, inputs: { Applicant: applicant, 'Loan request': request } },
      { id: 2, inputs: { Applicant: { ...rest, credit_score: 700 }, 'Loan request': request } },
    ] });
    expect(out.rowsWithWarnings).toBe(1);
    expect(out.errors).toBe(0);
    expect(out.warning).toMatch(/"include": "all"/);
    const all = evaluateBatch(loan(), { include: 'all', cases: [{ id: 2, inputs: { Applicant: { ...rest, credit_score: 700 }, 'Loan request': request } }] });
    expect(all.rows[0].problems?.join(' ')).toContain('has the field "credit_score"');
    expect(all.warning).toBeUndefined();
  });
});

describe('an input of an imported model', () => {
  const order = { amount: 1000, express: false };
  const customer = { name: 'Ann', region: 'North', 'loyalty years': 1 };
  const withRates = (inputs: Record<string, unknown>) => {
    const rates = engine.parseDmn(sample('rates.dmn')).model!;
    setImportedModels({ [rates.namespace]: rates } as never);
    try {
      const model = engine.parseDmn(sample('quote-with-rates.dmn')).model as unknown as DmnModel;
      return { rates, notes: caseNotes(model, inputs, createEngine(model).evaluate(inputs) as never) };
    } finally {
      setImportedModels({});
    }
  };
  it('with no value gives a warning', () => {
    expect(withRates({ Order: order }).notes.inputWarnings).toEqual(['The input "rates.Customer" has no value. A decision reads it, and gets null.']);
  });
  it('has no warning when the value comes in one of the forms that the engine takes', () => {
    expect(withRates({ Order: order, 'rates.Customer': customer }).notes.inputWarnings).toEqual([]);
    expect(withRates({ Order: order, rates: { Customer: customer } }).notes.inputWarnings).toEqual([]);
    const ns = withRates({ Order: order }).rates.namespace;
    expect(withRates({ Order: order, [ns + '#Customer']: customer }).notes.inputWarnings).toEqual([]);
  });
  it('a value under a wrong path is no value', () => {
    expect(withRates({ Order: order, rates: { typo: { Customer: customer } } }).notes.inputWarnings).toEqual(['The input "rates.Customer" has no value. A decision reads it, and gets null.']);
  });
});

describe('a row of evaluate_cases with an input that has no value', () => {
  it('has the warning, and counts as a row with a warning', () => {
    const out = evaluateBatch(loan(), { cases: [{ id: 1, inputs: { Applicant: applicant } }], include: 'all' });
    expect(out.rowsWithWarnings).toBe(1);
    expect(out.rows[0].problems).toContain('The input "Loan request" has no value. A decision reads it, and gets null.');
  });
  it('only for the inputs that the asked decisions read', () => {
    const out = evaluateBatch(loan(), { cases: [{ id: 1, inputs: { Applicant: applicant } }], decisions: ['Credit risk category'], include: 'all' });
    expect(out.rows[0].problems ?? []).not.toContain('The input "Loan request" has no value. A decision reads it, and gets null.');
  });
});
