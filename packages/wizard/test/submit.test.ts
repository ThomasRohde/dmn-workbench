/**
 * Submit: the sidecar setting, and the message that a wizard sends to the page that embeds it.
 * The button itself is tested in the browser test (test/browser/run.mjs).
 */
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { createFormWizard } from '../src/form';
import { loadSidecar } from '../src/sidecar';
import { formSubmitContent, guidedSubmitContent, isTargetOrigin, newSubmitId, originOf, readSubmitted, submitKey, submitSettingOf } from '../src/submit';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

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
