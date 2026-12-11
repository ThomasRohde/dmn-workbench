import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import type { DmnModel } from '../src/engine';
import { helpAt, suggestionsAt } from '../src/wizard/complete';

const samples = resolve(dirname(fileURLToPath(import.meta.url)), '../samples');
// the repository can be checked out with CRLF line ends: the tests work on "\n" only
const read = (name: string) => readFileSync(resolve(samples, name), 'utf8').replace(/\r\n/g, '\n');
const modelOf = (name: string) => engine.parseDmn(read(name)).model as unknown as DmnModel;

describe('completion and help in the sidecar editor', () => {
  const loan = modelOf('loan-pre-approval.dmn');
  const sidecar = read('loan-pre-approval.wizard.yaml');
  /** What is offered at the mark `|` in a text. */
  const found = (marked: string, model = loan) => suggestionsAt(marked.replace('|', ''), marked.indexOf('|'), model);
  const offer = (marked: string, model = loan) => found(marked, model)?.options.map(o => o.label) ?? [];

  it('offers the keys that fit and are not there yet', () => {
    expect(offer('schemaVersion: 1\n|')).toEqual(expect.arrayContaining(['model', 'presentation', 'steps', 'results', 'labels']));
    expect(offer('schemaVersion: 1\n|')).not.toContain('schemaVersion');
    expect(offer('presentation:\n  title: x\n  |')).toEqual(['intro', 'start', 'disclaimer', 'back', 'restart', 'next', 'showResult']);
    expect(offer('steps:\n  - input: Applicant\n    |')).toEqual(['only', 'title', 'intro', 'tip', 'required', 'fields', 'blocks']);
    expect(offer('# a comment |')).toEqual([]);
  });

  it('offers names from the model where the format refers to it', () => {
    expect(offer('model:\n  decision: |')).toEqual(expect.arrayContaining(['Pre-approval', 'Affordability']));
    expect(offer('steps:\n  - input: Applicant\n  - input: |')).toEqual(['Loan request']);
    expect(offer(sidecar.replace(/\n      months: [^\n]*/, '\n      mo|'))).toContain('months');
    expect(offer('steps:\n  - input: Applicant\n    fields:\n      |')).toEqual(['age', 'monthly income', 'credit score', 'employment']);
    expect(offer('steps:\n  - input: Applicant\n    fields:\n      employment:\n        choices:\n          |')).toContain('Self-employed');
    expect(offer('results:\n  values:\n    |')).toEqual(expect.arrayContaining(['Approved', 'Referred']));
    expect(offer('results:\n  decisions:\n    |')).toContain('Credit risk category');
  });

  it('a step with "inputs" or "only": the names of the inputs and of the fields', () => {
    expect(offer('steps:\n  - inputs: [Applicant, |')).toEqual(['Loan request']);
    expect(offer('steps:\n  - inputs: [Loan request, Applicant]\n    |')).toEqual(['title', 'intro', 'tip', 'required', 'fields', 'blocks']);
    expect(offer('steps:\n  - inputs: [Loan request, Applicant]\n    fields:\n      |')).toEqual(['Loan request.amount', 'Loan request.rate', 'Loan request.months', 'Applicant.age', 'Applicant.monthly income', 'Applicant.credit score', 'Applicant.employment']);
    expect(offer('steps:\n  - inputs: [Loan request, Applicant]\n    fields:\n      Applicant.employment:\n        choices:\n          |')).toContain('Self-employed');
    expect(offer('steps:\n  - input: Applicant\n    only: [age, |')).toEqual(['monthly income', 'credit score', 'employment']);
    // an input that is on steps with "only" can be on another step with "only"
    expect(offer('steps:\n  - input: Applicant\n    only: [age]\n  - input: |')).toEqual(['Loan request', 'Applicant']);
  });

  it('blocks: the kind keys, and the fields of a section', () => {
    const step = 'steps:\n  - input: Applicant\n    blocks:\n';
    expect(offer(step + '      - |')).toEqual(['section', 'fields', 'note', 'tone', 'text', 'quote', 'source', 'picture', 'alt', 'caption', 'showIf']);
    // a block has one kind: a note takes "tone" and no other kind key
    expect(offer(step + '      - note: Read this\n        |')).toEqual(['tone', 'showIf']);
    expect(offer(step + '      - picture: flow.png\n        |')).toEqual(['alt', 'caption', 'showIf']);
    expect(offer(step + '      - section: You\n        |')).toEqual(['fields', 'showIf']);
    expect(offer(step + '      - note: x\n        tone: |')).toEqual(['info', 'caution', 'positive']);
    // fields of the first level, each in one section of the step
    expect(offer(step + '      - section: Money\n        fields: [monthly income]\n      - section: You\n        fields: [|')).toEqual(['age', 'credit score', 'employment']);
    expect(offer('steps:\n  - inputs: [Loan request, Applicant]\n    blocks:\n      - section: Loan\n        fields: [Loan request.amount, |')).toEqual(['Loan request.rate', 'Loan request.months', 'Applicant.age', 'Applicant.monthly income', 'Applicant.credit score', 'Applicant.employment']);
    expect(offer('steps:\n  - input: Applicant\n    only: [age, employment]\n    blocks:\n      - section: You\n        fields: [|')).toEqual(['age', 'employment']);
    // a field named "value" of an input with fields keeps its name; an input without fields is its name alone
    const data = engine.parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tData"><itemComponent name="value"><typeRef>number</typeRef></itemComponent><itemComponent name="unit"><typeRef>string</typeRef></itemComponent></itemDefinition>
      <inputData id="i" name="Data"><variable name="Data" typeRef="tData"/></inputData>
      <inputData id="a" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
      <decision id="d" name="Big"><variable name="Big"/><informationRequirement><requiredInput href="#i"/></informationRequirement><informationRequirement><requiredInput href="#a"/></informationRequirement>
        <literalExpression><text>Data.value > Amount</text></literalExpression></decision></definitions>`).model as unknown as DmnModel;
    expect(offer('steps:\n  - inputs: [Data, Amount]\n    blocks:\n      - section: All\n        fields: [|', data)).toEqual(['Data.value', 'Data.unit', 'Amount']);
    expect(offer('steps:\n  - inputs: [Data, Amount]\n    fields:\n      |', data)).toEqual(['Data.value', 'Data.unit', 'Amount']);
    // a list of records is one whole value: "value", or the name of the input on a page with "inputs"; "only" has nothing to offer
    const people = engine.parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tPerson"><itemComponent name="name"><typeRef>string</typeRef></itemComponent></itemDefinition>
      <itemDefinition name="tPeople" isCollection="true"><typeRef>tPerson</typeRef></itemDefinition>
      <inputData id="i" name="People"><variable name="People" typeRef="tPeople"/></inputData>
      <inputData id="a" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
      <decision id="d" name="Many"><variable name="Many"/><informationRequirement><requiredInput href="#i"/></informationRequirement><informationRequirement><requiredInput href="#a"/></informationRequirement>
        <literalExpression><text>count(People) > Amount</text></literalExpression></decision></definitions>`).model as unknown as DmnModel;
    expect(offer('steps:\n  - input: People\n    blocks:\n      - section: All\n        fields: [|', people)).toEqual(['value']);
    expect(offer('steps:\n  - inputs: [People, Amount]\n    blocks:\n      - section: All\n        fields: [|', people)).toEqual(['People', 'Amount']);
    expect(offer('steps:\n  - input: People\n    only: [|', people)).toEqual([]);
    // a question has no sections, and can place its blocks
    const report = modelOf('example-report-delivery.dmn');
    expect(offer('model:\n  intakeDecision: reportIntake\nquestions:\n  q1:\n    blocks:\n      - |', report)).toEqual(['note', 'tone', 'text', 'quote', 'source', 'picture', 'alt', 'caption', 'place']);
  });

  it('writes a key so that typing can go on', () => {
    const insert = (marked: string, label: string) => found(marked)?.options.find(o => o.label === label)?.insert;
    expect(insert('|', 'presentation')).toBe('presentation:\n  ');
    expect(insert('|', 'steps')).toBe('steps:\n  - ');
    expect(insert('record:\n  |', 'sections')).toBe('sections: [');
    expect(insert('steps:\n  - input: Applicant\n    fields:\n      |', 'monthly income')).toBe('monthly income: {label: Monthly income}');
    expect(insert('steps:\n  - input: Applicant\n    fields:\n      age: {label: Age, |', 'unit')).toBe('unit: ');
    expect(found('model:\n  decision: Pre|')?.from).toBe('model:\n  decision: '.length);
  });

  it('offers the values of a key', () => {
    expect(offer('steps:\n  - input: Applicant\n    fields:\n      age: {label: Age, widget: |')).toEqual(['radio', 'select', 'toggle', 'textarea', 'number', 'text', 'date']);
    expect(offer('results:\n  default: {tone: |')).toEqual(['positive', 'caution', 'negative', 'neutral']);
    expect(offer('record:\n  sections: [result, |')).toEqual(['reasons', 'inputs', 'problems']);
    expect(offer('look:\n  layout: |')).toEqual(['card', 'focus', 'document']);
    expect(offer('look:\n  |')).toEqual(['layout', 'help', 'density', 'fields', 'buttons', 'theme', 'logo']);
  });

  it('offers what is found in the FEEL text of a guided model', () => {
    const report = modelOf('example-report-delivery.dmn');
    const head = 'model:\n  intakeDecision: reportIntake\n';
    expect(offer(head + 'questions:\n  |', report)).toEqual(expect.arrayContaining(['delivery-design', 'compare-designs']));
    expect(offer(head + 'results:\n  |', report)).toEqual(expect.arrayContaining(['reasons', 'REDESIGN', 'NO_DESIGN']));
    expect(offer(head + 'gateLabels:\n  |', report)).toContain('REQUIRED-COLUMNS');
    expect(offer(head + 'questions:\n  a-question:\n    control: |', report)).toEqual(['single', 'multiple-or-exclusive', 'number', 'date', 'text', 'yesno']);
    expect(offer(head + 'questions:\n  a-question:\n    bind: {op: |', report)).toContain('setCandidate');
  });

  it('explains the key under the cursor', () => {
    const at = (marked: string) => helpAt(marked.replace('|', ''), marked.indexOf('|'));
    expect(at('presentation:\n  ti|tle: Loan')).toMatchObject({ path: 'presentation.title', key: 'title' });
    expect(at('steps:\n  - input: Applicant\n    fields:\n      ag|e: {label: Age}')).toMatchObject({ path: 'steps[0].fields.age', ref: 'This key is a field name from the model.' });
    expect(at('model:\n  decision: Pre|')).toMatchObject({ path: 'model.decision', ref: 'The value is a decision name from the model.' });
    expect(at('nothing:\n  he|re: 1')).toBeNull();
  });
});
