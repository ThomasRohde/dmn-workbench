/**
 * Blocks on a page: sections with fields on a form step, and notes, texts and quotes on a form step or a
 * guided question. How the blocks look is tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { FormWizard, buildFormPlan } from '../src/form';
import { validateWizard } from '../src/sidecar';
import type { FormSidecar } from '../src/types';
import { questionView } from '../src/view';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const loan = () => api.parseDmn(LOAN_DMN).model!;
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
const form = (change: (d: Record<string, any>) => void) => {
  const data = parse(LOAN_YAML);
  change(data);
  return issues(validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api));
};
const guided = (change: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  change(data);
  return issues(validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api));
};

/** A model with an input without fields ("Amount") and an input with a nested group ("Person"). */
const SMALL_DMN = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
  <itemDefinition name="tPerson">
    <itemComponent name="name"><typeRef>string</typeRef></itemComponent>
    <itemComponent name="address">
      <itemComponent name="city"><typeRef>string</typeRef></itemComponent>
    </itemComponent>
  </itemDefinition>
  <inputData id="a" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="p" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
  <decision id="d" name="Answer"><variable name="Answer"/>
    <informationRequirement><requiredInput href="#a"/></informationRequirement>
    <informationRequirement><requiredInput href="#p"/></informationRequirement>
    <literalExpression><text>Person.name</text></literalExpression></decision></definitions>`;
const small = (steps: unknown) =>
  issues(validateWizard({ sidecarText: stringify({ schemaVersion: 1, mode: 'form', steps }), xml: SMALL_DMN, fileName: 'small.dmn' }, api));

describe('blocks on a form step', () => {
  const sidecar: FormSidecar = {
    mode: 'form',
    steps: [
      {
        input: 'Applicant',
        blocks: [
          { note: 'Use the numbers of **this year**.', tone: 'caution' },
          { section: 'Money', fields: ['monthly income', 'credit score'] },
          { quote: 'A loan must fit the income.', source: 'Lending policy, 4.2' },
          { section: 'You', fields: ['age', 'monthly income'] },
          { text: 'The rest of the fields come after this.' },
        ],
      },
    ],
  };

  it('gives the sections with their fields, and the notes, texts and quotes, in order', () => {
    const step = buildFormPlan(api, loan(), sidecar).steps[0];
    expect(step.input).toBe('Applicant');
    expect(step.blocks?.map((b) => (b.kind === 'section' ? [b.kind, b.title, b.fields.map((f) => f.segments.join('.'))] : [b.kind, b.kind === 'picture' ? b.file : b.text]))).toEqual([
      ['note', 'Use the numbers of **this year**.'],
      ['section', 'Money', ['monthly income', 'credit score']],
      ['quote', 'A loan must fit the income.'],
      // a field is in one section only: the first one wins
      ['section', 'You', ['age']],
      ['text', 'The rest of the fields come after this.'],
    ]);
    expect(step.blocks?.[0]).toMatchObject({ tone: 'caution' });
    expect(step.blocks?.[2]).toMatchObject({ source: 'Lending policy, 4.2' });
    // the fields of a section have their wording and type from the plan
    const money = step.blocks?.[1];
    expect(money?.kind === 'section' && money.fields[0]).toMatchObject({ input: 'Applicant', field: { name: 'monthly income', kind: 'number' } });
  });

  it('do not change the values, the problems and the result', () => {
    const w = new FormWizard(api, loan(), sidecar);
    expect(w.step?.input).toBe('Applicant');
    w.setValue('Applicant', ['monthly income'], 'many');
    expect(w.next().ok).toBe(false);
    expect([...w.problemsOf(0).byLabel.keys()]).toContain('Applicant.monthly income');
    w.setValue('Applicant', [], { age: 30, 'monthly income': 10000, 'credit score': 500, employment: 'Employed' });
    expect(w.next().ok).toBe(true);
  });

  it('a section on a step with "inputs" names the input first; an input without fields is a field of its own', () => {
    const plan = buildFormPlan(api, api.parseDmn(SMALL_DMN).model!, {
      steps: [{ inputs: ['Amount', 'Person'], blocks: [{ section: 'All', fields: ['Amount', 'Person.address', 'Person.name'] }] }],
    });
    const block = plan.steps[0].blocks?.[0];
    expect(block?.kind === 'section' && block.fields.map((f) => [f.input, f.segments.join('.'), f.field.kind])).toEqual([
      ['Amount', '', 'number'],
      ['Person', 'address', 'group'],
      ['Person', 'name', 'text'],
    ]);
    expect(small([{ inputs: ['Amount', 'Person'], blocks: [{ section: 'All', fields: ['Amount', 'Person.address', 'Person.name'] }] }])).toEqual([]);
    expect(small([{ input: 'Amount', blocks: [{ section: 'All', fields: ['value'] }] }])).toEqual([]);
  });
});

describe('a field named "value"', () => {
  it('is a field of the input, not the whole input', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tData">
        <itemComponent name="value"><typeRef>number</typeRef></itemComponent>
        <itemComponent name="unit"><typeRef>string</typeRef></itemComponent>
      </itemDefinition>
      <inputData id="i" name="Data"><variable name="Data" typeRef="tData"/></inputData>
      <inputData id="a" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
      <decision id="d" name="Big"><variable name="Big"/>
        <informationRequirement><requiredInput href="#i"/></informationRequirement>
        <informationRequirement><requiredInput href="#a"/></informationRequirement>
        <literalExpression><text>Data.value > Amount</text></literalExpression></decision></definitions>`;
    const model = api.parseDmn(xml).model!;
    const fieldsOf = (steps: FormSidecar['steps']) => {
      const b = buildFormPlan(api, model, { steps }).steps[0].blocks?.[0];
      return b?.kind === 'section' ? b.fields.map((f) => [f.input, f.segments.join('.')]) : null;
    };
    expect(fieldsOf([{ input: 'Data', blocks: [{ section: 'Size', fields: ['value'] }] }])).toEqual([['Data', 'value']]);
    expect(fieldsOf([{ inputs: ['Data', 'Amount'], blocks: [{ section: 'Size', fields: ['Data.value', 'Amount'] }] }])).toEqual([['Data', 'value'], ['Amount', '']]);
    const check = (steps: unknown) => issues(validateWizard({ sidecarText: stringify({ schemaVersion: 1, mode: 'form', steps }), xml, fileName: 'data.dmn' }, api));
    expect(check([{ input: 'Data', blocks: [{ section: 'Size', fields: ['value', 'unit'] }] }])).toEqual([]);
    expect(check([{ inputs: ['Data', 'Amount'], blocks: [{ section: 'Size', fields: ['Data.value', 'Amount'] }] }])).toEqual([]);
  });
});

describe('the check of blocks', () => {
  it('a block has one kind, a known tone and known keys', () => {
    expect(form((d) => (d.steps[1].blocks = 'x'))).toEqual(['error steps[1].blocks: "blocks" must be a list, but it is the text "x".']);
    expect(form((d) => (d.steps[1].blocks = [{ tone: 'info' }]))).toEqual(['error steps[1].blocks[0]: A block needs one of the keys section, note, text, quote, picture.']);
    expect(form((d) => (d.steps[1].blocks = [{ note: 'a', text: 'b' }]))).toEqual(['error steps[1].blocks[0]: A block has one of the keys section, note, text, quote, picture, but this one has note and text. Make a block for each.']);
    expect(form((d) => (d.steps[1].blocks = [{ note: 'a', tone: 'red' }]))).toEqual(['error steps[1].blocks[0].tone: "red" is not a tone of a note. Use info, caution, positive.']);
    expect(form((d) => (d.steps[1].blocks = [{ note: 'a', place: 'below' }]))).toEqual(['warning steps[1].blocks[0].place: "place" is not a known key here, so it is not used. Known keys: note, tone, showIf.']);
    expect(form((d) => (d.steps[1].blocks = [{ text: '' }]))).toEqual(['error steps[1].blocks[0].text: "text" is empty. Add a text.']);
    expect(form((d) => (d.steps[1].blocks = [{ quote: 'a', source: 3 }]))).toEqual(['error steps[1].blocks[0].source: "source" must be text, but it is the number 3. If you mean text, put it in quotes.']);
  });

  it('the fields of a section are fields of the step, of the first level, and in one section', () => {
    expect(form((d) => (d.steps[1].blocks = [{ section: 'You', fields: ['age', 'age'] }]))).toEqual(['error steps[1].blocks[0].fields[1]: "age" is in "fields" two times.']);
    expect(form((d) => (d.steps[1].blocks = [{ section: 'A', fields: ['age'] }, { section: 'B', fields: ['age'] }]))).toEqual(['error steps[1].blocks[1].fields[0]: "age" is in two sections of this step. Put each field in one section.']);
    expect(form((d) => (d.steps[1].blocks = [{ section: 'You', fields: ['amount'] }]))).toEqual([
      'error steps[1].blocks[0].fields[0]: The input "Applicant" has no field "amount". The fields on this step are: "age", "monthly income", "credit score", "employment".',
    ]);
    expect(form((d) => (d.steps[1].blocks = [{ section: 'You', fields: ['value'] }]))).toEqual([
      'error steps[1].blocks[0].fields[0]: A section takes fields of "Applicant" by name: "age", "monthly income", "credit score", "employment".',
    ]);
    expect(small([{ input: 'Person', blocks: [{ section: 'Where', fields: ['address.city'] }] }])).toEqual([
      'error steps[0].blocks[0].fields[0]: A section takes fields of the first level of the input, not "address.city". Name the group: "address".',
    ]);
    expect(small([{ input: 'Person', only: ['name'] }, { input: 'Person', only: ['address'], blocks: [{ section: 'Who', fields: ['name'] }] }])).toEqual([
      'error steps[1].blocks[0].fields[0]: The field "name" is not on this step, because "only" lists "address".',
    ]);
    expect(small([{ inputs: ['Amount', 'Person'], blocks: [{ section: 'All', fields: ['Size'] }] }])).toEqual([
      'error steps[0].blocks[0].fields[0]: "Size" does not start with the name of an input of this step. The inputs are: "Amount", "Person".',
    ]);
    expect(small([{ input: 'Amount', blocks: [{ section: 'All', fields: ['size'] }] }])).toEqual([
      'error steps[0].blocks[0].fields[0]: "Amount" has no fields, so a section takes it whole: write "value".',
    ]);
  });

  it('a guided question has no sections, and "place" is above or below', () => {
    expect(guided((d) => (d.questions['personal-data'].blocks = [{ section: 'x', fields: [] }]))).toEqual([
      'error questions.personal-data.blocks[0].section: A section is for the steps of a form. A question shows its choices; use "note", "text", "quote" or "picture" here.',
    ]);
    expect(guided((d) => (d.questions['personal-data'].blocks = [{ note: 'a', place: 'left' }]))).toEqual(['error questions.personal-data.blocks[0].place: "place" must be above or below, but it is the text "left".']);
    expect(guided((d) => (d.questions['personal-data'].blocks = [{ note: 'a', place: 'below' }, { quote: 'b', source: 'c' }]))).toEqual([]);
  });
});

describe('blocks on a guided question', () => {
  it('go above the choices, or below them with "place: below"', () => {
    const s = reportSidecar();
    s.questions['personal-data'].blocks = [
      { note: 'Ask the data protection officer when you are not sure.', place: 'below' },
      { quote: 'Personal data means any information relating to an identified person.', source: 'GDPR, Article 4(1)' },
      { text: '' },
      { section: 'not on a question' },
    ];
    const wizard = reportWizard(s);
    answerAll(wizard, [...SCOPE.slice(0, 3)]);
    const v = questionView(wizard.sidecar, wizard.current!);
    expect(v.key).toBe('personal-data');
    expect(v.blocks).toEqual({
      above: [{ kind: 'quote', text: 'Personal data means any information relating to an identified person.', source: 'GDPR, Article 4(1)' }],
      below: [{ kind: 'note', text: 'Ask the data protection officer when you are not sure.', tone: 'info' }],
    });
  });
});
