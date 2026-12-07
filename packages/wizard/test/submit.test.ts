/**
 * Submit: the sidecar setting, and the message that a wizard sends to the page that embeds it.
 * The button itself is tested in the browser test (test/browser/run.mjs).
 */
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { createFormWizard } from '../src/form';
import { loadSidecar } from '../src/sidecar';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { ENGINE_VERSION } from '@dmn-workbench/engine';
import { SUBMIT_TYPE, SUBMIT_VERSION, formSubmitContent, guidedSubmitContent, isTargetOrigin, newSubmitId, originOf, readSubmitted, submitKey, submitSettingOf, type SubmitContent } from '../src/submit';
import type { FormSidecar } from '../src/types';
import { WIZARD_VERSION } from '../src/version';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, example, reportSidecar, reportWizard } from './helpers';

const withExport = (yaml: string, exp: unknown) => {
  const data = parse(yaml);
  data.export = exp;
  return stringify(data);
};
const problems = (yaml: string) => loadSidecar(yaml).problems.map((p) => [p.severity, p.path, p.message]);
const date = new Date('2026-12-04T10:00:00Z');

describe('the sidecar setting export.submit', () => {
  it('is off without the setting, and the examples do not use it', () => {
    expect(submitSettingOf(loadSidecar(LOAN_YAML).sidecar)).toBeNull();
    expect(submitSettingOf(loadSidecar(REPORT_YAML).sidecar)).toBeNull();
    expect(submitSettingOf(null)).toBeNull();
  });

  it('is on with submit in explicitActions and a target origin, in both kinds of wizard', () => {
    for (const yaml of [LOAN_YAML, REPORT_YAML]) {
      const text = withExport(yaml, { explicitActions: ['print', 'submit'], submit: { targetOrigin: 'https://Example.SharePoint.com', label: 'Submit assessment' } });
      expect(problems(text)).toEqual([]);
      expect(submitSettingOf(loadSidecar(text).sidecar)).toEqual({ targetOrigin: 'https://example.sharepoint.com', label: 'Submit assessment' });
    }
    expect(submitSettingOf(loadSidecar(withExport(LOAN_YAML, { explicitActions: ['submit'], submit: { targetOrigin: '*' } })).sidecar)).toEqual({ targetOrigin: '*' });
  });

  it('says what is wrong with the setting', () => {
    const p = (exp: unknown) => problems(withExport(LOAN_YAML, exp));
    expect(p({ explicitActions: ['submit'] })).toEqual([['error', 'export.submit', expect.stringMatching(/"export.submit" is missing.*targetOrigin/)]]);
    expect(p({ explicitActions: ['submit'], submit: {} })).toEqual([['error', 'export.submit.targetOrigin', expect.stringMatching(/missing/)]]);
    expect(p({ explicitActions: ['submit'], submit: { targetOrigin: 'https://example.com/sites/risk' } })).toEqual([['error', 'export.submit.targetOrigin', expect.stringMatching(/no path after the host/)]]);
    expect(p({ explicitActions: ['submit'], submit: { targetOrigin: 'example.com' } })[0][1]).toBe('export.submit.targetOrigin');
    expect(p({ explicitActions: ['print'], submit: { targetOrigin: '*' } })).toEqual([['warning', 'export.submit', expect.stringMatching(/no Submit button/)]]);
    expect(p({ explicitActions: ['submit'], submit: { targetOrigin: '*', colour: 'blue' } })).toEqual([['warning', 'export.submit.colour', expect.stringMatching(/not a known key/)]]);
    // timeoutMs: a whole number of milliseconds, from one second to ten minutes
    expect(p({ explicitActions: ['submit'], submit: { targetOrigin: '*', timeoutMs: 60000 } })).toEqual([]);
    for (const timeoutMs of [500, 600001, 1500.5, '30000', null]) expect(p({ explicitActions: ['submit'], submit: { targetOrigin: '*', timeoutMs } }), String(timeoutMs)).toEqual([['error', 'export.submit.timeoutMs', expect.stringMatching(/whole number of milliseconds from 1000 to 600000/)]]);
    expect(submitSettingOf({ export: { explicitActions: ['submit'], submit: { targetOrigin: '*', timeoutMs: 60000 } } } as unknown as FormSidecar)).toEqual({ targetOrigin: '*', timeoutMs: 60000 });
    expect(submitSettingOf({ export: { explicitActions: ['submit'], submit: { targetOrigin: '*', timeoutMs: 5 } } } as unknown as FormSidecar)).toEqual({ targetOrigin: '*' });
    // a wrong setting gives no button
    expect(submitSettingOf({ export: { explicitActions: ['submit'], submit: { targetOrigin: 'example.com' } } } as unknown as FormSidecar)).toBeNull();
    expect(submitSettingOf({ export: { explicitActions: ['print'], submit: { targetOrigin: '*' } } } as unknown as FormSidecar)).toBeNull();
  });

  it('gives the origin the form that the browser uses, so the answer of the parent page is known (review of PR 64)', () => {
    const of = (targetOrigin: string) => submitSettingOf({ export: { explicitActions: ['submit'], submit: { targetOrigin } } } as unknown as FormSidecar)?.targetOrigin;
    expect(of('https://example.com:443')).toBe('https://example.com');
    expect(of('http://Example.com:80')).toBe('http://example.com');
    expect(of(' HTTPS://Example.SharePoint.com ')).toBe('https://example.sharepoint.com');
    expect(of('https://example.com:8443')).toBe('https://example.com:8443');
    expect(of('http://localhost:8080')).toBe('http://localhost:8080');
    expect(of('*')).toBe('*');
    expect(originOf('https://example.com:99999')).toBeNull();
    expect(originOf('https://exa mple.com')).toBeNull();
  });

  it('knows an origin from a URL', () => {
    for (const ok of ['*', 'https://example.com', 'https://danskebankgroup.sharepoint.com', 'http://localhost:8080']) expect(isTargetOrigin(ok), ok).toBe(true);
    for (const bad of ['', 'example.com', 'https://example.com/', 'https://example.com/x', 'https://user@example.com', 'null', 'file://', 'https://a b']) expect(isTargetOrigin(bad), bad).toBe(false);
  });
});

describe('the message of a form wizard', () => {
  const filled = () => {
    const w = createFormWizard(api, LOAN_DMN, loadSidecar(LOAN_YAML).sidecar as FormSidecar);
    for (const [k, v] of Object.entries({ amount: '180000', rate: '0.041', months: '240' })) w.setValue('Loan request', [k], v);
    for (const [k, v] of Object.entries({ age: '34', 'monthly income': '5200', 'credit score': '668', employment: 'Employed' })) w.setValue('Applicant', [k], v);
    return w;
  };

  it('has the decision, its result, all decisions, the inputs by name and the record', () => {
    const c = formSubmitContent(filled(), { meta: { modelFile: 'loan-pre-approval.dmn' }, date });
    expect(c).toMatchObject({ model: 'loan-pre-approval.dmn', contentVersion: '1.0', decision: 'Pre-approval', result: 'Approved' });
    expect(c.decisions).toMatchObject({ 'Pre-approval': 'Approved', 'Credit risk category': 'Medium', Affordability: true });
    expect(Object.keys(c.decisions).sort()).toEqual(['Affordability', 'Credit risk category', 'Pre-approval']);
    expect(Object.keys(c.inputs).sort()).toEqual(['Applicant', 'Loan request']);
    expect(c.inputs.Applicant).toMatchObject({ employment: 'Employed' });
    expect(c.record).toContain('# Loan pre-approval record');
    expect(c.record).toContain('| Date | 2026-12-04 |');
    // plain JSON: it can cross a frame border
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it('the same answers have the same key, and other answers have another key', () => {
    const a = formSubmitContent(filled(), { date }), b = formSubmitContent(filled(), { date: new Date('2027-01-01T00:00:00Z') });
    expect(submitKey(a)).toBe(submitKey(b));
    const w = filled();
    w.setValue('Applicant', ['credit score'], '500');
    expect(submitKey(formSubmitContent(w, { date }))).not.toBe(submitKey(a));
  });

  it('has the type and the label of each input and decision, and the versions (since 1.6)', () => {
    const c = formSubmitContent(filled(), { meta: { modelFile: 'loan-pre-approval.dmn', builtAt: '2026-12-01T00:00:00.000Z' }, date });
    // the same names as in "inputs" and "decisions"
    expect(Object.keys(c.fields.inputs).sort()).toEqual(Object.keys(c.inputs).sort());
    expect(Object.keys(c.fields.decisions).sort()).toEqual(Object.keys(c.decisions).sort());
    // labels and units come from the sidecar, types from the model
    expect(c.fields.inputs.Applicant).toMatchObject({ label: 'The applicant', type: 'structure', typeRef: 'tApplicant' });
    expect(c.fields.inputs.Applicant.fields!['monthly income']).toEqual({ label: 'Monthly income', type: 'number', typeRef: 'number', unit: 'DKK' });
    expect(c.fields.inputs.Applicant.fields!.employment).toEqual({ label: 'Employment', type: 'choice', typeRef: 'tEmployment', allowedValues: ['Employed', 'Self-employed', 'Student', 'Retired'] });
    expect(c.fields.decisions).toEqual({
      Affordability: { label: 'Can pay the monthly instalment', type: 'boolean', typeRef: 'boolean' },
      'Credit risk category': { label: 'Credit risk', type: 'choice', typeRef: 'tRisk', allowedValues: ['Low', 'Medium', 'High'] },
      'Pre-approval': { label: 'Pre-approval', type: 'string', typeRef: 'string' },
    });
    expect(c.about).toEqual({ modelName: 'Loan pre-approval', modelNamespace: 'https://example.org/dmn/loan-pre-approval', modelVersion: null, workbenchVersion: WIZARD_VERSION, engineVersion: ENGINE_VERSION, builtAt: '2026-12-01T00:00:00.000Z' });
    // without a sidecar the labels come from the model
    const bare = formSubmitContent(createFormWizard(api, LOAN_DMN), { date });
    expect(bare.fields.inputs.Applicant.label).toBe('Applicant');
    expect(bare.fields.decisions['Credit risk category'].label).toBe('Credit risk category');
    expect(bare.about.builtAt).toBeNull();
  });

  it('lists, nested structures and labels of result fields (the fleet example)', () => {
    const w = createFormWizard(api, example('fleet-insurance.dmn'), loadSidecar(example('fleet-insurance.wizard.yaml')).sidecar as FormSidecar);
    const c = formSubmitContent(w, { date });
    const vehicles = c.fields.inputs.Fleet.fields!.vehicles;
    expect(vehicles).toMatchObject({ type: 'structure', list: true });
    expect(Object.keys(vehicles.fields!)).toEqual(expect.arrayContaining(['id', 'kind', 'value']));
    expect(vehicles.fields!.kind.type).toBe('choice');
    // a decision with a type in the model has it; a decision without one is "any" (the model does not say)
    expect(c.fields.decisions['Region factor']).toEqual({ label: 'Region factor', type: 'number', typeRef: 'number' });
    expect(c.fields.decisions['Fleet statistics'].type).toBe('any');
    // the unit that the sidecar sets for a result (results.format) is in the field
    expect(c.fields.decisions['Gross premium']).toMatchObject({ label: 'Premium for the whole policy', unit: 'EUR' });
    expect(c.fields.decisions['Region factor'].unit).toBeUndefined();
    for (const [name, field] of Object.entries(c.fields.decisions)) expect(field.label, name).toBeTruthy();
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it('says that a decision is a list when its table collects and the decision has no type of its own', () => {
    const dmn = (policy: string) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="defs" name="Collect" namespace="https://example.org/collect">
  <inputData id="i_n" name="N"><variable id="v_n" name="N" typeRef="number"/></inputData>
  <decision id="d_marks" name="Marks">
    <variable id="v_marks" name="Marks"/>
    <informationRequirement id="ir1"><requiredInput href="#i_n"/></informationRequirement>
    <decisionTable id="dt" ${policy}>
      <input id="in1"><inputExpression id="ie1" typeRef="number"><text>N</text></inputExpression></input>
      <output id="out1" typeRef="number"/>
      <rule id="r1"><inputEntry id="e1"><text>&gt; 0</text></inputEntry><outputEntry id="o1"><text>1</text></outputEntry></rule>
      <rule id="r2"><inputEntry id="e2"><text>&gt; 1</text></inputEntry><outputEntry id="o2"><text>2</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
    const marks = (policy: string) => {
      const w = createFormWizard(api, dmn(policy));
      w.setExample({ name: 'case', values: { N: 5 } });
      w.useExample();
      const c = formSubmitContent(w, { date });
      return { value: c.decisions.Marks, field: c.fields.decisions.Marks };
    };
    expect(marks('hitPolicy="COLLECT"')).toEqual({ value: [1, 2], field: { label: 'Marks', type: 'number', list: true, typeRef: 'number' } });
    expect(marks('hitPolicy="RULE ORDER"').field.list).toBe(true);
    expect(marks('hitPolicy="COLLECT" aggregation="SUM"')).toEqual({ value: 3, field: { label: 'Marks', type: 'number', typeRef: 'number' } });
    expect(marks('hitPolicy="FIRST"').field.list).toBeUndefined();
    // a count is a number, also when the output column has another type
    const text = (policy: string) => { const w = createFormWizard(api, dmn(policy).replace('<output id="out1" typeRef="number"/>', '<output id="out1" typeRef="string"/>').replace('<text>1</text>', '<text>"a"</text>').replace('<text>2</text>', '<text>"b"</text>')); w.setExample({ name: 'case', values: { N: 5 } }); w.useExample(); const c = formSubmitContent(w, { date }); return { value: c.decisions.Marks, field: c.fields.decisions.Marks }; };
    expect(text('hitPolicy="COLLECT" aggregation="COUNT"')).toEqual({ value: 2, field: { label: 'Marks', type: 'number', typeRef: 'number' } });
    expect(text('hitPolicy="COLLECT"')).toEqual({ value: ['a', 'b'], field: { label: 'Marks', type: 'string', list: true, typeRef: 'string' } });
  });

  it('the message fits its JSON Schema, and so does the answer', () => {
    const validate = (file: string) => new Ajv2020({ strict: true, allowUnionTypes: true, validateFormats: false }).compile(JSON.parse(readFileSync(fileURLToPath(new URL(`../../../docs/schemas/${file}`, import.meta.url)), 'utf8')));
    const submit = validate('wizard-submit.schema.json');
    const message = (content: SubmitContent) => ({ type: SUBMIT_TYPE, version: SUBMIT_VERSION, id: 'a1', ...content, completedAt: date.toISOString() });
    const fleet = createFormWizard(api, example('fleet-insurance.dmn'), loadSidecar(example('fleet-insurance.wizard.yaml')).sidecar as FormSidecar);
    const g = reportWizard();
    answerAll(g, ['no', 'internal', 'named', 'no', 'done']);
    for (const content of [formSubmitContent(filled(), { date }), formSubmitContent(createFormWizard(api, LOAN_DMN), { date }), formSubmitContent(fleet, { date }), guidedSubmitContent(g, { date }), guidedSubmitContent(g, { date, engine: api, model: api.parseDmn(REPORT_DMN).model })]) {
      expect(submit(message(content)), JSON.stringify(submit.errors)).toBe(true);
    }
    // a message of a wizard that was built before 1.6 (no "fields", no "about") fits too
    const { fields: _f, about: _a, ...old } = message(formSubmitContent(filled(), { date }));
    expect(submit(old)).toBe(true);
    expect(submit({ ...old, version: 2 })).toBe(false);
    expect(submit({ ...old, fields: { inputs: { x: { label: 'X', type: 'colour' } }, decisions: {} } })).toBe(false);
    const submitted = validate('wizard-submitted.schema.json');
    expect(submitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: true })).toBe(true);
    expect(submitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: false, message: 'The list is not there.' })).toBe(true);
    expect(submitted({ type: 'dmn-wizard:submitted', id: 'a1' })).toBe(false);
  });

  it('a wizard without a sidecar has no file name and no version to send', () => {
    const c = formSubmitContent(createFormWizard(api, LOAN_DMN), { date });
    expect(c).toMatchObject({ decision: 'Pre-approval', contentVersion: null, model: null });
    expect(c.decisions['Pre-approval']).toBe(c.result);
  });
});

describe('the message of a guided wizard', () => {
  it('has the action as the result, the answer of the intake decision and the intake', () => {
    const w = reportWizard();
    answerAll(w, ['no', 'internal', 'named', 'no', 'done']);
    const s = reportSidecar();
    const c = guidedSubmitContent(w, { meta: { modelFile: 'example-report-delivery.dmn' }, date });
    expect(c).toMatchObject({ model: 'example-report-delivery.dmn', contentVersion: '1.2', decision: s.model.intakeDecision, result: 'NO_DESIGN' });
    expect(c.decisions[s.model.intakeDecision]).toMatchObject({ action: 'NO_DESIGN' });
    expect(Object.keys(c.inputs)).toEqual([s.model.intakeInput]);
    expect(c.record).toContain('No design to assess');
    // without the model, the types are not known; with it, the versions and the labels of the model are there
    expect(c.fields).toEqual({ inputs: { [s.model.intakeInput]: { label: s.model.intakeInput, type: 'any' } }, decisions: { [s.model.intakeDecision]: { label: s.model.intakeDecision, type: 'any' } } });
    const full = guidedSubmitContent(w, { date, engine: api, model: api.parseDmn(REPORT_DMN).model });
    expect(full.about).toMatchObject({ modelName: 'Example report delivery', modelVersion: '1.0', workbenchVersion: WIZARD_VERSION, engineVersion: ENGINE_VERSION });
    expect(Object.keys(full.fields.inputs)).toEqual([s.model.intakeInput]);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
    expect(SCOPE.length).toBeGreaterThan(0);
  });
});

describe('ids and answers of the parent page', () => {
  it('makes ids that differ', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newSubmitId({ crypto: globalThis.crypto } as unknown as Window)));
    expect(ids.size).toBe(50);
    // without crypto.randomUUID (a page that is not in a secure context)
    const plain = newSubmitId({ crypto: { getRandomValues: (b: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(b) } } as unknown as Window);
    expect(plain).toMatch(/^[0-9a-f]{32}$/);
    expect(newSubmitId({} as Window)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('reads only an answer to its own submission', () => {
    expect(readSubmitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: true }, 'a1')).toEqual({ ok: true, message: '' });
    expect(readSubmitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: false, message: ' The list is full. ' }, 'a1')).toEqual({ ok: false, message: 'The list is full.' });
    expect(readSubmitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: 'yes' }, 'a1')).toEqual({ ok: false, message: '' });
    expect(readSubmitted({ type: 'dmn-wizard:submitted', id: 'other', ok: true }, 'a1')).toBeNull();
    expect(readSubmitted({ type: 'something-else', id: 'a1', ok: true }, 'a1')).toBeNull();
    expect(readSubmitted('dmn-wizard:submitted', 'a1')).toBeNull();
    expect(readSubmitted({ type: 'dmn-wizard:submitted', id: 'a1', ok: false, message: 'x'.repeat(1000) }, 'a1')!.message).toHaveLength(300);
  });
});
