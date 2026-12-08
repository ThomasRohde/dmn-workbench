import { describe, expect, it } from 'vitest';
import { createFormWizard } from '../src/form';
import { loadSidecar } from '../src/sidecar';
import { captureState, restoreState } from '../src/state';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const loanSidecar = () => loadSidecar(LOAN_YAML).sidecar as FormSidecar;

describe('start a wizard again with the answers of another one', () => {
  it('keeps the values and the step of a form wizard', () => {
    const first = createFormWizard(api, LOAN_DMN, loanSidecar());
    first.setValue('Loan request', ['amount'], '180000');
    first.setValue('Applicant', ['age'], '34');
    first.goTo(1);
    const state = captureState(first);
    expect(state).toEqual({ mode: 'form', values: { 'Loan request': { amount: '180000' }, Applicant: { age: '34' } }, cursor: 1, atResult: false, started: true, finished: [] });

    const second = createFormWizard(api, LOAN_DMN, null);
    expect(restoreState(second, state)).toEqual({ kept: 2, dropped: 0 });
    expect(second.getValue('Loan request', ['amount'])).toBe('180000');
    expect(second.cursor).toBe(1);
    // the state is a copy: a later change of the first wizard does not reach the second
    first.setValue('Loan request', ['amount'], '1');
    expect(second.getValue('Loan request', ['amount'])).toBe('180000');
  });

  it('keeps the steps that the user finished (overview), but not a step that is gone, and restart clears them', () => {
    const first = createFormWizard(api, LOAN_DMN, null);
    const [one, two] = first.plan.steps.map((s) => s.key);
    first.finished.add(one!);
    const state = captureState(first);
    expect(state.mode === 'form' && state.finished).toEqual([one]);

    const second = createFormWizard(api, LOAN_DMN, null);
    restoreState(second, state.mode === 'form' ? { ...state, finished: [one!, 'No such step'] } : state);
    expect([...second.finished]).toEqual([one]);
    expect(second.finished.has(two!)).toBe(false);
    second.restart();
    expect(second.finished.size).toBe(0);
  });

  it('stays on the result page, and drops the values of an input that is gone', () => {
    const first = createFormWizard(api, LOAN_DMN, null);
    first.setValue('Applicant', ['age'], '34');
    first.goTo(first.plan.steps.length);
    const state = captureState(first);
    const renamed = LOAN_DMN.split('name="Applicant"').join('name="Customer"').split('Applicant.').join('Customer.');
    const second = createFormWizard(api, renamed, null);
    expect(second.plan.steps.map((s) => s.input)).toContain('Customer');
    expect(restoreState(second, state)).toEqual({ kept: 0, dropped: 1 });
    expect(second.atResult).toBe(true);
    expect(second.values).toEqual({});
  });

  it('replays the answer log of a guided wizard, and only the start that still fits', () => {
    const first = reportWizard();
    answerAll(first, SCOPE);
    first.back();
    const state = captureState(first);
    expect(state.mode === 'guided' && state.events.length).toBe(SCOPE.length);

    const second = reportWizard();
    expect(restoreState(second, state)).toEqual({ kept: SCOPE.length, dropped: 0 });
    expect(second.cursor).toBe(SCOPE.length - 1);
    expect(second.events).toEqual(first.events);

    // the third answer no longer fits: the first two are kept, the rest is dropped
    const broken = state.mode === 'guided' ? { ...state, events: state.events.map((e, i) => (i === 2 ? { ...e, answer: 'not-an-option' } : e)) } : state;
    const third = reportWizard();
    expect(restoreState(third, broken)).toEqual({ kept: 2, dropped: SCOPE.length - 2 });
    expect(third.events.length).toBe(2);
    expect(third.cursor).toBe(2);
  });

  it('ignores a state of the other mode and no state', () => {
    const form = createFormWizard(api, LOAN_DMN, null);
    expect(restoreState(form, { mode: 'guided', events: [], cursor: 3 })).toEqual({ kept: 0, dropped: 0 });
    expect(form.cursor).toBe(0);
    const guided = reportWizard(reportSidecar());
    expect(restoreState(guided, { mode: 'form', values: { a: 1 }, cursor: 1, atResult: true })).toEqual({ kept: 0, dropped: 0 });
    expect(restoreState(guided, null)).toEqual({ kept: 0, dropped: 0 });
    expect(guided.cursor).toBe(0);
  });
});
