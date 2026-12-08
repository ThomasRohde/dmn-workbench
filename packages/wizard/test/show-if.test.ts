/**
 * showIf: a FEEL condition on the answers shows or hides a field or a block of a form. A hidden field sends
 * null to the model, and `required` counts only while it shows. How it looks is tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { FormWizard } from '../src/form';
import { formRecord } from '../src/record';
import { formSubmitContent } from '../src/submit';
import { validateWizard } from '../src/sidecar';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, api, example } from './helpers';

const FLEET_DMN = example('fleet-insurance.dmn');
const loan = () => api.parseDmn(LOAN_DMN).model!;
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
const loanCheck = (change: (d: Record<string, any>) => void) => {
  const data = parse(LOAN_YAML);
  change(data);
  return issues(validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api));
};

/** The applicant: the credit score only for a person who is not a student, and a note for a student. */
const sidecar: FormSidecar = {
  mode: 'form',
  steps: [
    {
      input: 'Applicant',
      blocks: [{ note: 'A student loan has its own form.', showIf: 'employment = "Student"' }],
      fields: {
        'credit score': { required: true, showIf: 'employment != "Student"' },
        age: { showIf: 'credit score > 500' },
      },
    },
  ],
};
const applicant = { age: 30, 'monthly income': 10000, 'credit score': 700, employment: 'Student' };

describe('showIf on a field and a block', () => {
  it('hides a field while its condition is not true, and shows it again when it is', () => {
    const w = new FormWizard(api, loan(), sidecar);
    // no answers: a condition that is not true hides (null > 500 is null); null != "Student" is true
    expect([...w.hidden()]).toEqual([FormWizard.blockKey(0, 0), 'Applicant.age']);
    w.setValue('Applicant', [], { ...applicant, employment: 'Employed' });
    expect([...w.hidden()]).toEqual([FormWizard.blockKey(0, 0)]);
    w.setValue('Applicant', ['employment'], 'Student');
    // a hidden field reads as null for each condition, also for one above it: the age reads the credit score
    expect([...w.hidden()]).toEqual(['Applicant.age', 'Applicant.credit score']);
    // the value that the user typed stays, for when the field shows again
    expect(w.getValue('Applicant', ['credit score'])).toBe(700);
  });

  it('a hidden field sends null to the model and is not in the record or the Submit message', () => {
    const w = new FormWizard(api, loan(), sidecar);
    w.setValue('Applicant', [], applicant);
    expect(w.engineValues().Applicant).toEqual({ 'monthly income': 10000, employment: 'Student' });
    expect(w.stepSummary(0)).not.toContain('700');
    expect(w.inputDisplay(0)).toEqual({ 'Monthly income': expect.stringMatching(/^10\s000$/), Employment: 'Student' });
    const content = formSubmitContent(w);
    expect(JSON.stringify(content)).not.toContain('700');
    expect(formRecord(w)).not.toMatch(/Credit score/);
    expect(w.result().inputs[0].rows.map((r) => r.label)).toEqual(['Monthly income', 'Employment']);
  });

  it('"required" counts only while the field shows', () => {
    const w = new FormWizard(api, loan(), sidecar);
    w.setValue('Applicant', [], { ...applicant, 'credit score': null });
    expect([...w.problemsOf(0).byLabel.keys()]).toEqual([]);
    w.setValue('Applicant', ['employment'], 'Employed');
    expect([...w.problemsOf(0).byLabel.keys()]).toEqual(['Applicant.credit score']);
  });

  it('reads a number typed as text as a number', () => {
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'monthly income > 1000' } } }] });
    w.setValue('Applicant', ['monthly income'], '5200');
    expect(w.hidden().size).toBe(0);
    w.setValue('Applicant', ['monthly income'], '900');
    expect([...w.hidden()]).toEqual(['Applicant.age']);
  });

  it('a section that is hidden hides its fields', () => {
    const w = new FormWizard(api, loan(), {
      steps: [{ input: 'Applicant', blocks: [{ section: 'Credit', fields: ['credit score'], showIf: 'employment = "Employed"' }] }],
    });
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual([FormWizard.blockKey(0, 0), 'Applicant.credit score']);
    expect(w.engineValues().Applicant).not.toHaveProperty('credit score');
  });

  it('on a page with "inputs" a condition names the input; a field can also name the fields of its own input', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        {
          inputs: ['Loan request', 'Applicant'],
          blocks: [{ text: 'A long loan.', showIf: 'Loan request.months > 240' }],
          fields: { 'Applicant.age': { showIf: 'Loan request.amount > 100000 and employment = "Employed"' } },
        },
      ],
    });
    w.setValue('Loan request', [], { amount: 200000, months: 120 });
    w.setValue('Applicant', ['employment'], 'Employed');
    expect([...w.hidden()]).toEqual([FormWizard.blockKey(0, 0)]);
    w.setValue('Loan request', ['amount'], 50000);
    expect([...w.hidden()]).toEqual([FormWizard.blockKey(0, 0), 'Applicant.age']);
  });

  it('a field of an item of a list reads the fields of its item', () => {
    const fleet = api.parseDmn(FLEET_DMN).model!;
    const w = new FormWizard(api, fleet, { model: { decision: 'Quote summary' }, steps: [{ input: 'Fleet', fields: { 'vehicles.garaged': { showIf: 'mileage > 10000' } } }] });
    w.setValue('Fleet', ['vehicles'], [{ id: 'A', mileage: 20000, garaged: true }, { id: 'B', mileage: 500, garaged: true }]);
    expect([...w.hidden()]).toEqual(['Fleet.vehicles[2].garaged']);
    expect((w.engineValues().Fleet as { vehicles: unknown[] }).vehicles).toEqual([{ id: 'A', mileage: 20000, garaged: true }, { id: 'B', mileage: 500 }]);
    // the line of a card does not show a hidden field
    expect(w.itemLine(w.plan.steps[0].parts[0].root.children.find((c) => c.name === 'vehicles')!, w.shownValue('Fleet', ['vehicles', 1]), 1).summary).not.toMatch(/garaged/i);
    expect(w.itemLine(w.plan.steps[0].parts[0].root.children.find((c) => c.name === 'vehicles')!, w.shownValue('Fleet', ['vehicles', 0]), 0).summary).toMatch(/garaged/i);
  });

  it('an input that is hidden (value.showIf) hides its fields in sections too', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        { input: 'Loan request' },
        { input: 'Applicant', fields: { value: { showIf: 'Loan request.amount > 100000' } }, blocks: [{ section: 'You', fields: ['age'] }] },
      ],
    });
    w.setValue('Loan request', ['amount'], 200000);
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual([]);
    w.setValue('Loan request', ['amount'], 50000);
    expect([...w.hidden()]).toEqual(['Applicant', 'Applicant.age']);
    expect(w.engineValues()).not.toHaveProperty('Applicant');
  });

  it('a field inside an input that is hidden first does not stop the page', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        { input: 'Loan request' },
        { input: 'Applicant', fields: { value: { showIf: 'Loan request.amount > 100000' } }, blocks: [{ section: 'Age', fields: ['age'], showIf: 'Applicant != null' }] },
      ],
    });
    w.setValue('Loan request', ['amount'], 200000);
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual([]);
    w.setValue('Loan request', ['amount'], 50000);
    // the hidden input reads as null, so the section is hidden too
    expect([...w.hidden()]).toEqual(['Applicant', FormWizard.blockKey(1, 0), 'Applicant.age']);
    expect(() => w.engineValues()).not.toThrow();
    expect(() => w.stepSummary(1)).not.toThrow();
    expect(w.engineValues()).not.toHaveProperty('Applicant');
  });

  it('a field shows again when the field that its condition reads is hidden (the order does not matter)', () => {
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'credit score = null' }, 'credit score': { showIf: 'false' } } }] });
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual(['Applicant.credit score']);
    expect(w.engineValues().Applicant).toMatchObject({ age: 30 });
    // the same in sections, in the other order
    const v = new FormWizard(api, loan(), {
      steps: [{ input: 'Applicant', fields: { age: { showIf: 'credit score = null' }, 'credit score': { showIf: 'false' } }, blocks: [{ section: 'Score', fields: ['credit score'] }, { section: 'Age', fields: ['age'] }] }],
    });
    v.setValue('Applicant', [], applicant);
    expect([...v.hidden()]).toEqual(['Applicant.credit score']);
  });

  it('conditions that read each other in a loop end, and hide both fields', () => {
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'credit score = null' }, 'credit score': { showIf: 'age = null' } } }] });
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()].sort()).toEqual(['Applicant.age', 'Applicant.credit score']);
  });

  it('a hidden input reads as null; an input with no answer has its fields', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        { input: 'Applicant', fields: { value: { showIf: 'false' } } },
        { input: 'Loan request', fields: { amount: { showIf: 'Applicant != null' }, rate: { showIf: 'Applicant.age = null' } } },
      ],
    });
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual(['Applicant', 'Loan request.amount']);
    const v = new FormWizard(api, loan(), { steps: [{ input: 'Applicant' }, { input: 'Loan request', fields: { amount: { showIf: 'Applicant != null' } } }] });
    expect([...v.hidden()]).toEqual([]);
  });

  it('a hidden input still has the names of its fields: a name with spaces is one name', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        { input: 'Applicant', fields: { value: { showIf: 'false' } } },
        { input: 'Loan request', fields: { amount: { showIf: 'Applicant.credit score = null' } } },
      ],
    });
    w.setValue('Applicant', [], applicant);
    expect([...w.hidden()]).toEqual(['Applicant']);
  });

  it('reads each number text that the engine takes', () => {
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'monthly income > 1000' } } }] });
    for (const text of ['10000', '10000.', '1e4', '+10000', '.5e5']) {
      w.setValue('Applicant', ['monthly income'], text);
      expect([...w.hidden()]).toEqual([]);
    }
    w.setValue('Applicant', ['monthly income'], '999');
    expect([...w.hidden()]).toEqual(['Applicant.age']);
  });

  it('keeps each digit of a big number', () => {
    // 9007199254740993 is not a JavaScript number: Number() gives ...992
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'monthly income = 9007199254740993' } } }] });
    w.setValue('Applicant', ['monthly income'], '9007199254740993');
    expect([...w.hidden()]).toEqual([]);
    w.setValue('Applicant', ['monthly income'], '9007199254740992');
    expect([...w.hidden()]).toEqual(['Applicant.age']);
  });

  it('reads a big number of a choice of numbers as a number', () => {
    const from = '<itemComponent id="t_applicant_income" name="monthly income"><typeRef>number</typeRef>';
    expect(LOAN_DMN).toContain(from);
    const xml = LOAN_DMN.replace(from, `${from}<allowedValues><text>1000, 9007199254740993</text></allowedValues>`);
    const w = new FormWizard(api, api.parseDmn(xml).model!, { steps: [{ input: 'Applicant', fields: { age: { showIf: 'monthly income > 2000' } } }] });
    const income = w.plan.steps[0].parts[0].root.children.find((c) => c.name === 'monthly income')!;
    expect(income.kind).toBe('choice');
    w.setValue('Applicant', ['monthly income'], income.choices![1].value);
    expect([...w.hidden()]).toEqual([]);
    w.setValue('Applicant', ['monthly income'], income.choices![0].value);
    expect([...w.hidden()]).toEqual(['Applicant.age']);
  });

  it('value.showIf on one page of a split input hides each page of it', () => {
    const w = new FormWizard(api, loan(), {
      steps: [
        // the condition is on the second page; the section on the first page hides too
        { input: 'Applicant', only: ['age', 'monthly income'], blocks: [{ section: 'Money', fields: ['monthly income'] }] },
        { input: 'Applicant', only: ['credit score', 'employment'], fields: { value: { showIf: 'false' } } },
      ],
    });
    expect(w.inputHasCondition('Applicant')).toBe(true);
    expect(w.inputHasCondition('Loan request')).toBe(false);
    expect([...w.hidden()]).toEqual(['Applicant', 'Applicant.monthly income']);
  });

  it('a hidden field of a new item of a list is not required', () => {
    const fleet = api.parseDmn(FLEET_DMN).model!;
    const w = new FormWizard(api, fleet, { model: { decision: 'Quote summary' }, steps: [{ input: 'Fleet', only: ['vehicles'], fields: { 'vehicles.id': { required: true, showIf: 'false' } } }, { input: 'Fleet', only: ['drivers'] }] });
    w.start();
    w.addItem('Fleet', ['vehicles']);
    expect(w.getValue('Fleet', ['vehicles', 0])).toBeNull();
    expect([...w.problemsOf(0).byLabel.keys()].filter((k) => k.endsWith('.id'))).toEqual([]);
  });

  it('a hidden field of a new item of a list reads as null', () => {
    const fleet = api.parseDmn(FLEET_DMN).model!;
    const w = new FormWizard(api, fleet, { model: { decision: 'Quote summary' }, steps: [{ input: 'Fleet', fields: { 'drivers.claims': { showIf: 'false' }, 'drivers.points': { showIf: 'claims = null' } } }] });
    w.start();
    w.addItem('Fleet', ['drivers']);
    expect(w.getValue('Fleet', ['drivers', 0])).toBeNull();
    expect([...w.hidden()]).toEqual(['Fleet.drivers[1].claims']);
  });

  it('a condition can name a field that has no answer yet', () => {
    const w = new FormWizard(api, loan(), { steps: [{ input: 'Applicant', fields: { age: { showIf: 'monthly income = null' } } }] });
    expect([...w.hidden()]).toEqual([]);
    w.setValue('Applicant', ['monthly income'], 10000);
    expect([...w.hidden()]).toEqual(['Applicant.age']);
  });
});

describe('the check of showIf', () => {
  it('a condition that reads the answers is fine', () => {
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'employment = "Employed" and monthly income > 1000'))).toEqual([]);
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'Loan request.amount > 100000'))).toEqual([]);
    expect(loanCheck((d) => (d.steps[1].blocks = [{ note: 'x', showIf: 'credit score < 500' }]))).toEqual([]);
  });

  it('reports a name in a branch that the check does not run', () => {
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'if monthly income = null then true else salary > 1000'))).toEqual([
      'error steps[1].fields.age.showIf: The condition cannot be used: The name "salary" is not known here. A condition can name the inputs ("Loan request", "Applicant") and the fields next to it.',
    ]);
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'if monthly income = null then true else Applicant.salary > 1000'))).toEqual([
      'error steps[1].fields.age.showIf: The condition cannot be used: There is no field "salary" in "Applicant". A condition can name the inputs ("Loan request", "Applicant") and the fields next to it.',
    ]);
  });

  it('a condition can name a field with spaces of the items of a list', () => {
    const sidecar = { mode: 'form', model: { decision: 'Quote summary' }, steps: [{ input: 'Fleet' }, { input: 'Policy', fields: { excess: { showIf: 'some d in Fleet.drivers satisfies d.birth date < date("2000-01-01")' } } }, { input: 'Company' }] };
    const r = validateWizard({ sidecarText: stringify(sidecar), xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api);
    expect(issues(r).filter((x) => x.startsWith('error'))).toEqual([]);
  });

  it('reports a name that is not an answer, a field that is not there, and a text that is not FEEL', () => {
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'salary > 3'))).toEqual([
      'error steps[1].fields.age.showIf: The condition cannot be used: The name "salary" is not known here. A condition can name the inputs ("Loan request", "Applicant") and the fields next to it.',
    ]);
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'Applicant.salary > 3'))).toEqual([
      'error steps[1].fields.age.showIf: The condition cannot be used: There is no field "salary" here. The fields are: age, monthly income, credit score, employment. A condition can name the inputs ("Loan request", "Applicant") and the fields next to it.',
    ]);
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = 'employment ='))).toEqual([
      'error steps[1].fields.age.showIf: The condition cannot be used: A value is expected here, but the text ends. A condition can name the inputs ("Loan request", "Applicant") and the fields next to it.',
    ]);
    // a block on a step with more inputs names the inputs only
    expect(
      loanCheck((d) => {
        d.steps = [{ inputs: ['Loan request', 'Applicant'], blocks: [{ note: 'x', showIf: 'employment = "Student"' }] }];
      }),
    ).toEqual(['error steps[0].blocks[0].showIf: The condition cannot be used: The name "employment" is not known here. A condition can name the inputs ("Loan request", "Applicant").']);
  });

  it('must be a text; a guided block has no showIf', () => {
    expect(loanCheck((d) => (d.steps[1].fields.age.showIf = true))).toEqual(['error steps[1].fields.age.showIf: "showIf" must be text, but it is the Boolean true. If you mean text, put it in quotes.']);
    const report = parse(example('example-report-delivery.wizard.yaml'));
    report.questions['personal-data'].blocks = [{ note: 'x', showIf: 'true' }];
    expect(issues(validateWizard({ sidecarText: stringify(report), xml: example('example-report-delivery.dmn'), fileName: 'example-report-delivery.dmn' }, api))).toEqual([
      'warning questions.personal-data.blocks[0].showIf: "showIf" is not a known key here, so it is not used. Known keys: note, tone, place.',
    ]);
  });
});
