import { describe, expect, it } from 'vitest';
import { applyBinding, assembleOptions, createGuidedEvaluator, createGuidedWizard, resolveBinding, sameAnswer, validateAnswer, type Intake, type QuestionRef } from '../src/runtime';
import { REPORT_DMN, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const ref = (key: string, candidateId: string | null = null, gateId: string | null = null, optionIds: string[] | null = null): QuestionRef => ({ key, candidateId, gateId, optionIds });
const start = (): Intake => ({ candidates: [] });

describe('bindings', () => {
  const s = reportSidecar();

  it('set binds the typed value of a fixed choice, and an explicit false is a value', () => {
    const q = s.questions['schedule-needed'];
    expect(resolveBinding(q, 'yes').value).toBe(true);
    expect(resolveBinding(q, 'no').value).toBe(false);
    expect(resolveBinding(q, 'unknown').value).toBe('unknown');
    const no = resolveBinding(q, 'no');
    expect(applyBinding(start(), no.bind, no.value, ref('schedule-needed'))).toEqual({ candidates: [], scheduleRequired: false });
  });

  it('does not change the input it was given', () => {
    const input = start();
    applyBinding(input, { op: 'set', field: 'a' }, 1, ref('x'));
    expect(input).toEqual({ candidates: [] });
  });

  it('setConstant ignores the selected ID', () => {
    const r = resolveBinding(s.questions['delivery-design'], 'done');
    expect(r.bind).toEqual({ op: 'setConstant', field: 'designsEntered', value: true });
    expect(applyBinding(start(), r.bind, r.value, ref('delivery-design'))).toEqual({ candidates: [], designsEntered: true });
  });

  it('addCandidate appends a design with the next ID', () => {
    const r = resolveBinding(s.questions['delivery-design'], 'file');
    const one = applyBinding(start(), r.bind, 'file', ref('delivery-design'));
    const two = applyBinding(one, r.bind, 'dashboard', ref('delivery-design'));
    expect(two.candidates).toEqual([{ candidateId: 'c1', kind: 'file' }, { candidateId: 'c2', kind: 'dashboard' }]);
  });

  it('setCandidate writes a list, an empty list or a text on the design of the question', () => {
    const q = s.questions['report-checks'];
    const base: Intake = { candidates: [{ candidateId: 'c1', kind: 'file' }, { candidateId: 'c2', kind: 'email' }] };
    const list = resolveBinding(q, ['LARGE-VOLUME']);
    expect(applyBinding(base, list.bind, list.value, ref('report-checks', 'c2')).candidates[1]).toEqual({ candidateId: 'c2', kind: 'email', applicableScenarios: ['LARGE-VOLUME'] });
    const none = resolveBinding(q, 'none');
    expect(applyBinding(base, none.bind, none.value, ref('report-checks', 'c1')).candidates[0].applicableScenarios).toEqual([]);
    const unknown = resolveBinding(q, 'unknown');
    expect(applyBinding(base, unknown.bind, unknown.value, ref('report-checks', 'c1')).candidates[0].applicableScenarios).toBe('unknown');
  });

  it('setCandidateMapValue writes an entry keyed by the check ID', () => {
    const q = s.questions['gate-feasibility'];
    const base: Intake = { candidates: [{ candidateId: 'c1', kind: 'file' }] };
    const r = resolveBinding(q, 'met');
    const one = applyBinding(base, r.bind, r.value, ref('gate-feasibility', 'c1', 'REQUIRED-COLUMNS'));
    const two = applyBinding(one, r.bind, 'mitigated', ref('gate-feasibility', 'c1', 'DELIVERY-WINDOW'));
    expect(two.candidates[0].declaredOutcomes).toEqual({ 'REQUIRED-COLUMNS': 'met', 'DELIVERY-WINDOW': 'mitigated' });
  });

  it('needs a design ID and a check ID where the binding uses them', () => {
    const base: Intake = { candidates: [{ candidateId: 'c1', kind: 'file' }] };
    expect(() => applyBinding(base, { op: 'setCandidate', field: 'x' }, 1, ref('q'))).toThrow(/needs a design/);
    expect(() => applyBinding(base, { op: 'setCandidate', field: 'x' }, 1, ref('q', 'c9'))).toThrow(/unknown design "c9"/);
    expect(() => applyBinding(base, { op: 'setCandidateMapValue', field: 'm', keyFrom: 'question.gateId' }, 1, ref('q', 'c1'))).toThrow(/needs a check ID/);
  });

  it('guards object writes: no prototype pollution', () => {
    const base: Intake = { candidates: [{ candidateId: 'c1', kind: 'file' }] };
    for (const name of ['__proto__', 'constructor', 'prototype']) {
      expect(() => applyBinding(base, { op: 'set', field: name }, { polluted: true }, ref('q'))).toThrow(/reserved/);
      expect(() => applyBinding(base, { op: 'setCandidateMapValue', field: 'm', keyFrom: 'question.gateId' }, 'x', ref('q', 'c1', name))).toThrow(/reserved/);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // A value that carries a __proto__ key is copied as plain data.
    const evil = JSON.parse('{"__proto__": {"polluted": true}}');
    const out = applyBinding(base, { op: 'set', field: 'safe' }, evil, ref('q'));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(out.safe)).toBe(Object.prototype);
  });
});

describe('option assembly', () => {
  const s = reportSidecar();

  it('puts choices first, then the model options, then extraChoices', () => {
    const q = structuredClone(s);
    q.questions['delivery-design'].choices = { first: 'First fixed choice' };
    const { options, problem } = assembleOptions(q, ref('delivery-design', null, null, ['dashboard', 'file']), start());
    expect(problem).toBeUndefined();
    expect(options.map((o) => [o.id, o.source])).toEqual([['first', 'choices'], ['dashboard', 'dynamic'], ['file', 'dynamic'], ['done', 'extraChoices']]);
    expect(options[1].label).toBe('Dashboard');
    expect(options[3].description).toMatch(/Go on/);
  });

  it('takes labels from gateLabels and from the designs in the current state', () => {
    expect(assembleOptions(s, ref('report-checks', 'c1', null, ['MOBILE-VIEW']), start()).options[0].label).toBe('Mobile view');
    const input: Intake = { candidates: [{ candidateId: 'c1', kind: 'file' }, { candidateId: 'c2', kind: 'email' }] };
    const out = assembleOptions(s, ref('compare-designs', null, null, ['c2', 'c1']), input);
    expect(out.options.map((o) => o.label)).toEqual(['Email with the report attached (c2)', 'File export (c1)', 'No preference yet']);
  });

  it('reports an option without a label, a design that does not exist, and a duplicate ID', () => {
    expect(assembleOptions(s, ref('delivery-design', null, null, ['fax']), start()).problem).toMatch(/"fax".*no label/);
    expect(assembleOptions(s, ref('compare-designs', null, null, ['c7']), start()).problem).toMatch(/no design with this ID/);
    expect(assembleOptions(s, ref('delivery-design', null, null, ['file', 'file']), start()).problem).toMatch(/offered twice/);
    expect(assembleOptions(s, ref('delivery-design', null, null, ['done']), start()).problem).toMatch(/"done".*no label|offered twice/);
    expect(assembleOptions(s, ref('delivery-design'), start()).problem).toMatch(/sent no "optionIds"/);
    expect(assembleOptions(s, ref('schedule-needed', null, null, ['x']), start()).problem).toMatch(/with an option \("x"\).*does not take them/);
  });

  it('an empty optionIds list on a question with fixed choices is the same as no list', () => {
    const empty = assembleOptions(s, ref('schedule-needed', null, null, []), start());
    expect(empty.problem).toBeUndefined();
    expect(empty.options).toEqual(assembleOptions(s, ref('schedule-needed'), start()).options);
    // With "choicesFrom", an empty list is a list: the fixed choices stay, and a missing list is still a fault.
    expect(assembleOptions(s, ref('delivery-design', null, null, []), start())).toEqual({ options: [expect.objectContaining({ id: 'done', source: 'extraChoices' })] });
  });

  it('a model that sends "optionIds: []" with each fixed-choice question does not stop the wizard', () => {
    const xml = REPORT_DMN.replace('{key: scopeFindings.next}', '{key: scopeFindings.next, optionIds: []}');
    expect(xml).not.toBe(REPORT_DMN);
    const wizard = createGuidedWizard(s, createGuidedEvaluator(api, xml, s));
    expect(wizard.fatal).toBeNull();
    expect(wizard.current?.result.question).toMatchObject({ key: 'schedule-needed', optionIds: [] });
    expect(wizard.current?.options.map((o) => o.id)).toEqual(Object.keys(s.questions['schedule-needed'].choices!));
    answerAll(wizard, SCOPE);
    expect(wizard.current?.result.question?.key).toBe('delivery-design');
  });
});

describe('answer validation', () => {
  const s = reportSidecar();
  const single = s.questions['schedule-needed'];
  const multi = s.questions['report-checks'];
  const singleOptions = assembleOptions(s, ref('schedule-needed'), start()).options;
  const multiOptions = assembleOptions(s, ref('report-checks', 'c1', null, ['LARGE-VOLUME', 'ARCHIVE-COPY']), start()).options;

  it('single: one offered option ID', () => {
    expect(validateAnswer(single, singleOptions, 'yes')).toEqual({ answer: 'yes' });
    expect(validateAnswer(single, singleOptions, 'maybe').problem).toMatch(/not one of the offered/);
    expect(validateAnswer(single, singleOptions, ['yes']).problem).toMatch(/Choose one/);
    expect(validateAnswer(single, singleOptions, true).problem).toBeTruthy();
  });

  it('multiple-or-exclusive: a non-empty list of distinct model options, or one fixed choice', () => {
    expect(validateAnswer(multi, multiOptions, ['ARCHIVE-COPY', 'LARGE-VOLUME'])).toEqual({ answer: ['LARGE-VOLUME', 'ARCHIVE-COPY'] });
    expect(validateAnswer(multi, multiOptions, 'none')).toEqual({ answer: 'none' });
    expect(validateAnswer(multi, multiOptions, []).problem).toMatch(/Nothing is selected/);
    expect(validateAnswer(multi, multiOptions, ['LARGE-VOLUME', 'LARGE-VOLUME']).problem).toMatch(/twice/);
    expect(validateAnswer(multi, multiOptions, ['LARGE-VOLUME', 'none']).problem).toMatch(/cannot be combined/);
    expect(validateAnswer(multi, multiOptions, ['MOBILE-VIEW']).problem).toMatch(/not one of the offered/);
    expect(validateAnswer(multi, multiOptions, 'LARGE-VOLUME').problem).toMatch(/confirm/);
  });

  it('compares scalars exactly and lists without order', () => {
    expect(sameAnswer('a', 'a')).toBe(true);
    expect(sameAnswer('a', 'b')).toBe(false);
    expect(sameAnswer(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameAnswer(['a'], ['a', 'b'])).toBe(false);
    expect(sameAnswer(['a'], 'a')).toBe(false);
  });
});

describe('the guided wizard with the example model', () => {
  it('asks the first question from the model', () => {
    const w = reportWizard();
    expect(w.fatal).toBeNull();
    expect(w.current!.result.question).toEqual({ key: 'schedule-needed', candidateId: null, gateId: null, optionIds: null });
    expect(w.current!.options.map((o) => o.id)).toEqual(['yes', 'no', 'unknown']);
  });

  it('records option IDs, not labels or bound values', () => {
    const w = reportWizard();
    answerAll(w, ['no']);
    expect(w.events).toEqual([{ question: ['schedule-needed', null, null], answer: 'no' }]);
    expect(w.current!.input.scheduleRequired).toBe(false);
  });

  it('walks a full route to REPORT_REVIEW with two designs and a preference', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'met', 'met', 'met', 'email', 'none', 'met', 'met', 'met', 'done']);
    expect(w.current!.result.question).toMatchObject({ key: 'compare-designs', optionIds: ['c1', 'c2'] });
    expect(w.current!.result.comparisonLenses).toEqual(['Open checks', 'Effort to run', 'Delivery on time', 'Control of access']);
    answerAll(w, ['c2']);
    const r = w.current!.result;
    expect(w.atResult).toBe(true);
    expect(r).toMatchObject({ action: 'REPORT_REVIEW', question: null, basis: 'STATED_PREFERENCE', preferredCandidateId: 'c2', provisionalCandidateIds: ['c1', 'c2'], validation: 'SELF_REPORTED', placementApproval: 'OUTSIDE_MODEL' });
    expect(w.events[7]).toEqual({ question: ['gate-feasibility', 'c1', 'REQUIRED-COLUMNS'], answer: 'met' });
    expect(w.events[6]).toEqual({ question: ['report-checks', 'c1', null], answer: ['ARCHIVE-COPY'] });
    expect(w.answer('c1')).toEqual({ ok: false, problem: expect.stringMatching(/no question/) });
  });

  it('reaches the other terminal actions', () => {
    const none = reportWizard();
    answerAll(none, ['no', 'internal', 'named', 'no', 'done']);
    expect(none.current!.result).toMatchObject({ action: 'NO_DESIGN', basis: 'NO_DESIGN_ENTERED' });

    const blocked = reportWizard();
    answerAll(blocked, ['no', 'internal', 'named', 'no', 'dashboard', 'none', 'not-met', 'done']);
    expect(blocked.current!.result).toMatchObject({ action: 'REDESIGN', basis: 'ALL_DESIGNS_BLOCKED', provisionalCandidateIds: [] });
    expect(blocked.current!.result.candidateFindings[0]).toMatchObject({ status: 'BLOCKED', blockingReason: 'CHECK_NOT_MET', failedGates: ['REQUIRED-COLUMNS'] });

    const open = reportWizard();
    answerAll(open, ['unknown', 'internal', 'not-named', 'no', 'file', 'unknown', 'mitigated', 'done']);
    const r = open.current!.result;
    expect(r).toMatchObject({ action: 'CLARIFY_FIRST', basis: 'SOLE_REMAINING_DESIGN', preferredCandidateId: 'c1' });
    expect(r.candidateFindings[0].openItems).toEqual(['SCHEDULE_UNKNOWN', 'OWNER_NOT_NAMED', 'CHECKS_NOT_CONFIRMED', 'MITIGATION_UNPROVEN']);
    expect(r.candidateFindings[0].mitigationGates).toEqual(['REQUIRED-COLUMNS']);
  });

  it('skips the checks after a failed one', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', 'none', 'met', 'not-met']);
    expect(w.current!.result.question!.key).toBe('delivery-design');
    expect(w.current!.result.question!.optionIds).toEqual(['dashboard', 'email']);
    expect(w.current!.result.candidateFindings[0]).toMatchObject({ failedGates: ['DELIVERY-WINDOW'], skippedGates: ['ACCESS-CONTROL'], evidenceRequiredFor: ['REQUIRED-COLUMNS'] });
  });
});

describe('replay rules', () => {
  const route = [...SCOPE, 'file', 'none', 'met', 'met', 'met', 'done'];

  it('Back keeps later answers', () => {
    const w = reportWizard();
    answerAll(w, route);
    expect(w.atResult).toBe(true);
    const events = structuredClone(w.events);
    expect(w.back()).toBe(true);
    expect(w.back()).toBe(true);
    expect(w.cursor).toBe(route.length - 2);
    expect(w.events).toEqual(events);
    expect(w.current!.result.question).toMatchObject({ key: 'gate-feasibility', gateId: 'ACCESS-CONTROL' });
    expect(w.previousAnswer).toBe('met');
  });

  it('confirming the same answer keeps later answers', () => {
    const w = reportWizard();
    answerAll(w, route);
    const events = structuredClone(w.events);
    w.goTo(0);
    expect(w.answer('yes')).toEqual({ ok: true });
    expect(w.cursor).toBe(1);
    expect(w.events).toEqual(events);
    w.goTo(events.length);
    expect(w.atResult).toBe(true);
  });

  it('a changed answer discards later answers and the model computes the new route', () => {
    const w = reportWizard();
    answerAll(w, route);
    w.goTo(0);
    expect(w.answer('no')).toEqual({ ok: true });
    expect(w.events).toEqual([{ question: ['schedule-needed', null, null], answer: 'no' }]);
    expect(w.cursor).toBe(1);
    expect(w.current!.result.question!.key).toBe('report-audience');
    answerAll(w, ['external', 'named', 'no']);
    // Not scheduled: the roster question is not asked this time.
    expect(w.current!.result.question!.key).toBe('delivery-design');
  });

  it('does not reuse an answer because the next question looks the same', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', 'none', 'met', 'met', 'met', 'email', 'none', 'met']);
    // Go back to the choice of the first design and change it.
    w.goTo(5);
    expect(w.answer('dashboard')).toEqual({ ok: true });
    expect(w.events).toHaveLength(6);
    expect(w.current!.result.question).toMatchObject({ key: 'report-checks', candidateId: 'c1', optionIds: ['MOBILE-VIEW'] });
    expect(w.previousAnswer).toBeUndefined();
  });

  it('compares a multi-select answer without regard to order', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['LARGE-VOLUME', 'ARCHIVE-COPY'], 'met', 'met']);
    w.goTo(6);
    expect(w.answer(['ARCHIVE-COPY', 'LARGE-VOLUME'])).toEqual({ ok: true });
    expect(w.events).toHaveLength(9);
    w.goTo(6);
    expect(w.answer(['ARCHIVE-COPY'])).toEqual({ ok: true });
    expect(w.events).toHaveLength(7);
  });

  it('rejects an invalid answer without replacing accepted answers', () => {
    const w = reportWizard();
    answerAll(w, route);
    const events = structuredClone(w.events);
    w.goTo(5);
    for (const bad of ['fax', 'file-and-more', ['file'], [], null, 7]) {
      const out = w.answer(bad);
      expect(out.ok).toBe(false);
    }
    expect(w.events).toEqual(events);
    expect(w.cursor).toBe(5);
    // "file" is the unchanged answer, so later answers are still there.
    expect(w.answer('file')).toEqual({ ok: true });
    expect(w.events).toEqual(events);
  });

  it('rejects an option that is no longer available', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', 'none', 'met', 'met', 'met']);
    expect(w.current!.result.question!.optionIds).toEqual(['dashboard', 'email']);
    expect(w.answer('file')).toMatchObject({ ok: false });
  });

  it('rejects a result that does not fit the sidecar and keeps the state', () => {
    const s = reportSidecar();
    delete (s.results as Record<string, unknown>).NO_DESIGN;
    const w = reportWizard(s);
    answerAll(w, ['no', 'internal', 'named', 'no']);
    const out = w.answer('done');
    expect(out).toMatchObject({ ok: false, problem: expect.stringMatching(/NO_DESIGN/) });
    expect(w.events).toHaveLength(4);
    expect(w.current!.result.question!.key).toBe('delivery-design');
  });

  it('load replays a saved log and checks every event against the model', () => {
    const w = reportWizard();
    answerAll(w, route);
    const log = structuredClone(w.events);
    const fresh = reportWizard();
    expect(fresh.load(log)).toEqual({ ok: true });
    expect(fresh.current!.result.action).toBe('REPORT_REVIEW');

    const wrongQuestion = structuredClone(log);
    wrongQuestion[1].question = ['personal-data', null, null];
    const a = reportWizard();
    expect(a.load(wrongQuestion)).toMatchObject({ ok: false, problem: expect.stringMatching(/Event 2 .* now asks \["report-audience"/) });
    expect(a.events).toEqual([]);

    const wrongOption = structuredClone(log);
    wrongOption[5].answer = 'fax';
    expect(reportWizard().load(wrongOption)).toMatchObject({ ok: false, problem: expect.stringMatching(/Event 6/) });
    expect(reportWizard().load([...log, log[0]])).toMatchObject({ ok: false, problem: expect.stringMatching(/already has the result/) });
  });

  it('restart discards all answers', () => {
    const w = reportWizard();
    answerAll(w, route);
    w.restart();
    expect(w.events).toEqual([]);
    expect(w.cursor).toBe(0);
    expect(w.current!.result.question!.key).toBe('schedule-needed');
  });

  it('tells listeners about each change', () => {
    const w = reportWizard();
    let n = 0;
    const stop = w.subscribe(() => n++);
    w.answer('yes');
    w.answer('nonsense');
    w.back();
    stop();
    w.answer('yes');
    expect(n).toBe(2);
  });
});
