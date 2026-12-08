import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { loadSidecar, validateWizard } from '../src/sidecar';
import { ROUTE_WALK_LIMIT } from '../src/validate';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api } from './helpers';

/** The example sidecar with one change, as YAML text. */
function changed(edit: (data: any) => void): string {
  const data = parse(REPORT_YAML);
  edit(data);
  return stringify(data);
}
const errorsOf = (text: string) => loadSidecar(text).problems.filter((p) => p.severity === 'error');
const check = (text: string | undefined, xml = REPORT_DMN, fileName = 'example-report-delivery.dmn') => validateWizard({ sidecarText: text, xml, fileName }, api);

describe('a good sidecar', () => {
  it('the guided example loads without problems and passes the model check', () => {
    const loaded = loadSidecar(REPORT_YAML);
    expect(loaded.problems).toEqual([]);
    expect(loaded.mode).toBe('guided');
    const full = check(REPORT_YAML);
    expect(full.problems).toEqual([]);
    expect(full.ok).toBe(true);
  });

  it('keeps typed values: quoted keys stay text, true and false stay Boolean', () => {
    const s = loadSidecar(REPORT_YAML).sidecar as any;
    expect(Object.keys(s.questions['schedule-needed'].choices)).toEqual(['yes', 'no', 'unknown']);
    expect(s.questions['schedule-needed'].choices.no.value).toBe(false);
    expect(s.contentVersion).toBe('1.2');
    expect(s.questions['report-checks'].extraChoices.none.value).toEqual([]);
  });

  it('the form example and a model without a sidecar pass', () => {
    expect(check(LOAN_YAML, LOAN_DMN, 'loan-pre-approval.dmn')).toMatchObject({ ok: true, mode: 'form', problems: [] });
    expect(check(undefined, LOAN_DMN, 'loan-pre-approval.dmn')).toMatchObject({ ok: true, mode: 'form', sidecar: null });
  });
});

describe('YAML that the safe loader rejects', () => {
  it('a duplicate key, with line and column', () => {
    const p = errorsOf('schemaVersion: 1\nmodel:\n  file: a.dmn\n  file: b.dmn\n');
    expect(p).toHaveLength(1);
    expect(p[0].message).toMatch(/used twice/);
    expect(p[0].line).toBe(4);
  });

  it('keys that are not text', () => {
    expect(errorsOf('schemaVersion: 1\nresults:\n  1.0: x\n')[0]).toMatchObject({ message: expect.stringMatching(/key 1\.0 is not a text.*quotes/), line: 3, column: 3 });
    expect(errorsOf('true: x\n')[0].message).toMatch(/key true is not a text/);
    expect(errorsOf('? [a, b]\n: x\n')[0].message).toMatch(/not a text/);
  });

  it('anchors, aliases, custom tags and broken YAML', () => {
    expect(errorsOf('a: &x {b: 1}\nc: *x\n').map((p) => p.message).join(' ')).toMatch(/Anchors and aliases/);
    expect(errorsOf('a: !!js/function "x"\n').length).toBeGreaterThan(0);
    expect(errorsOf('a: [1, 2\nb: 3\n')[0].message).toMatch(/cannot be read/);
    expect(errorsOf('- a\n- b\n')[0].message).toMatch(/must be a map/);
  });

  it('a __proto__ key cannot change a prototype', () => {
    loadSidecar('__proto__:\n  polluted: true\nlabels:\n  __proto__:\n    polluted: true\n');
    expect(({} as any).polluted).toBeUndefined();
  });
});

describe('shape problems, each with a path and a plain message', () => {
  const cases: [string, (d: any) => void, string, RegExp][] = [
    ['schemaVersion as text', (d) => (d.schemaVersion = '1'), 'schemaVersion', /integer 1/],
    ['wrong specification', (d) => (d.model.specification = 'DMN 1.3'), 'model.specification', /OMG DMN 1\.6/],
    ['model.file with a folder', (d) => (d.model.file = 'models/x.dmn'), 'model.file', /file name only/],
    ['same intake and formal decision', (d) => (d.model.formalDecision = 'reportIntake'), 'model.formalDecision', /different decision/],
    ['missing presentation title', (d) => delete d.presentation.title, 'presentation.title', /missing/],
    ['empty presentation text', (d) => (d.presentation.back = ' '), 'presentation.back', /empty/],
    ['replay.initial without candidates', (d) => (d.replay.initial = {}), 'replay.initial.candidates', /candidates: \[\]/],
    ['no questions', (d) => (d.questions = {}), 'questions', /at least one question/],
    ['question without a stage', (d) => delete d.questions['schedule-needed'].stage, 'questions.schedule-needed.stage', /missing/],
    ['question without why.strategy', (d) => delete d.questions['schedule-needed'].why.strategy, 'questions.schedule-needed.why.strategy', /missing/],
    ['unknown control', (d) => (d.questions['schedule-needed'].control = 'dropdown'), 'questions.schedule-needed.control', /single, multiple-or-exclusive, number, date, text or yesno/],
    ['unknown bind op', (d) => (d.questions['schedule-needed'].bind.op = 'append'), 'questions.schedule-needed.bind.op', /not a binding operation/],
    ['bind field with a path', (d) => (d.questions['schedule-needed'].bind.field = 'scope.schedule'), 'questions.schedule-needed.bind.field', /Start with a letter/],
    ['bind field with a reserved name', (d) => (d.questions['schedule-needed'].bind.field = 'constructor'), 'questions.schedule-needed.bind.field', /reserved object name/],
    ['bind field __proto__', (d) => (d.questions['schedule-needed'].bind.field = '__proto__'), 'questions.schedule-needed.bind.field', /reserved object name/],
    ['bind that writes the designs list', (d) => (d.questions['schedule-needed'].bind.field = 'candidates'), 'questions.schedule-needed.bind.field', /managed by the guide/],
    ['setConstant without value', (d) => delete d.questions['delivery-design'].extraChoices.done.bind.value, 'questions.delivery-design.extraChoices.done.bind.value', /needs "value"/],
    ['addCandidate with other fields', (d) => (d.questions['delivery-design'].bind.fields = ['id', 'type']), 'questions.delivery-design.bind.fields', /\[candidateId, kind\]/],
    ['setCandidateMapValue without keyFrom', (d) => delete d.questions['gate-feasibility'].bind.keyFrom, 'questions.gate-feasibility.bind.keyFrom', /keyFrom: question\.gateId/],
    ['an extra key in a binding', (d) => (d.questions['schedule-needed'].bind.when = 'x > 1'), 'questions.schedule-needed.bind.when', /does not use "when"/],
    ['option ID in choices and extraChoices', (d) => (d.questions['schedule-needed'].extraChoices = { unknown: 'Other' }), 'questions.schedule-needed.extraChoices.unknown', /must be unique/],
    ['fixed option ID that the model can also offer', (d) => (d.questions['delivery-design'].extraChoices.file = 'A file'), 'questions.delivery-design.extraChoices.file', /unique across/],
    ['choicesFrom without labelsFrom', (d) => delete d.questions['delivery-design'].labelsFrom, 'questions.delivery-design.labelsFrom', /missing/],
    ['wrong choicesFrom', (d) => (d.questions['delivery-design'].choicesFrom = 'result.options'), 'questions.delivery-design.choicesFrom', /question\.optionIds/],
    ['labelsFrom a map that is not there', (d) => delete d.candidateKinds, 'questions.delivery-design.labelsFrom', /no "candidateKinds" map/],
    ['question without options', (d) => delete d.questions['schedule-needed'].choices, 'questions.schedule-needed', /no options/],
    ['multiple-or-exclusive without model options', (d) => (d.questions['schedule-needed'].control = 'multiple-or-exclusive'), 'questions.schedule-needed.control', /needs options from the model/],
    ['choice without a label', (d) => (d.questions['schedule-needed'].choices.yes = { value: true }), 'questions.schedule-needed.choices.yes.label', /missing/],
    ['wrong displayContext', (d) => (d.questions['compare-designs'].displayContext = ['findings']), 'questions.compare-designs.displayContext', /\[comparisonLenses\]/],
    ['empty guidance.consider', (d) => (d.questions['schedule-needed'].guidance.consider = []), 'questions.schedule-needed.guidance.consider', /empty list/],
    ['helpByGate for an unknown check', (d) => (d.questions['gate-feasibility'].helpByGate.NOPE = 'x'), 'questions.gate-feasibility.helpByGate.NOPE', /not a check/],
    ['gate label without guidance', (d) => (d.gateLabels.EXTRA = 'Extra'), 'gateLabels.EXTRA', /no guidance/],
    ['gate guidance without label', (d) => delete d.gateLabels['MOBILE-VIEW'], 'gateGuidance.MOBILE-VIEW', /no label/],
    ['gate guidance without evidence', (d) => delete d.gateGuidance['MOBILE-VIEW'].evidence, 'gateGuidance.MOBILE-VIEW.evidence', /missing/],
    ['recovery as text', (d) => (d.gateGuidance['DELIVERY-WINDOW'].recovery = 'yes'), 'gateGuidance.DELIVERY-WINDOW.recovery', /true or false/],
    ['recovery: true without recoveryGuidance', (d) => delete d.recoveryGuidance, 'recoveryGuidance', /recovery: true/],
    ['results without a terminal action', (d) => (d.results = { reasons: {} }), 'results', /no terminal action/],
    ['result without next', (d) => delete d.results.REDESIGN.next, 'results.REDESIGN.next', /missing/],
    ['trace without a state label', (d) => delete d.trace.gateStates.skipped, 'trace.gateStates.skipped', /missing/],
    ['routeReasons for an unknown action', (d) => (d.trace.routeReasons.SHIP_IT = 'x'), 'trace.routeReasons.SHIP_IT', /not a terminal action/],
    ['routeMap without the mark for now', (d) => delete d.routeMap.here, 'routeMap.here', /missing/],
    ['export without explicitActions', (d) => (d.export = {}), 'export.explicitActions', /Add a list/],
    ['adr with an empty list', (d) => (d.adr.sources = []), 'adr.sources', /empty list/],
    ['adr.routeActions for an unknown action', (d) => (d.adr.routeActions.SHIP_IT = ['x']), 'adr.routeActions.SHIP_IT', /not a terminal action/],
  ];
  for (const [name, edit, path, message] of cases) {
    it(name, () => {
      const problems = errorsOf(changed(edit));
      const hit = problems.find((p) => p.path === path);
      expect(hit, `paths: ${problems.map((p) => p.path).join(', ') || 'none'}`).toBeDefined();
      expect(hit!.message).toMatch(message);
      expect(hit!.line).toBeGreaterThan(0);
      expect(loadSidecar(changed(edit)).sidecar).toBeUndefined();
    });
  }

  it('gives line and column of the bad key', () => {
    const text = REPORT_YAML.replace('bind: {op: set, field: scheduleRequired}', 'bind: {op: set, field: schedule.required}');
    const p = errorsOf(text).find((x) => x.path === 'questions.schedule-needed.bind.field')!;
    const line = text.split('\n').findIndex((l) => l.includes('schedule.required')) + 1;
    expect(p.line).toBe(line);
    expect(p.column).toBe(text.split('\n')[line - 1].indexOf('field') + 1);
  });

  it('warns about keys it does not use, and keeps descriptive fields', () => {
    const loaded = loadSidecar(changed((d) => ((d.colour = 'blue'), (d.export.explicitActions = ['print', 'fax']))));
    expect(loaded.sidecar).toBeDefined();
    expect(loaded.problems.map((p) => [p.severity, p.path]).sort()).toEqual([['warning', 'colour'], ['warning', 'export.explicitActions[1]']]);
    expect((loaded.sidecar as any).formalHandoff.note).toMatch(/separate step/);
    expect((loaded.sidecar as any).presentation.audience).toBe('Report owners and delivery teams');
  });

  it('warns about the keys of the route map of 1.6, which the route outline does not use', () => {
    const loaded = loadSidecar(changed((d) => {
      d.routeMap.title = 'Route map';
      d.routeMap.nodes = { scope: 'Scope' };
      d.questions['schedule-needed'].mapSection = 'scope';
    }));
    expect(loaded.sidecar).toBeDefined();
    expect(loaded.problems.map((p) => [p.severity, p.path]).sort()).toEqual([
      ['warning', 'questions.schedule-needed.mapSection'],
      ['warning', 'routeMap.nodes'],
      ['warning', 'routeMap.title'],
    ]);
    expect(loaded.problems[0].message).toMatch(/not used/);
  });
});

describe('the sidecar against the model', () => {
  const first = (r: ReturnType<typeof check>) => r.problems.find((p) => p.severity === 'error')!;

  it('the file name must match', () => {
    expect(first(check(REPORT_YAML, REPORT_DMN, 'C:\\models\\other.dmn'))).toMatchObject({ path: 'model.file', message: expect.stringMatching(/"example-report-delivery\.dmn".*"other\.dmn"/) });
  });
  it('the intake decision must exist', () => {
    expect(first(check(changed((d) => (d.model.intakeDecision = 'intakeFlow'))))).toMatchObject({ path: 'model.intakeDecision', message: expect.stringMatching(/no decision with the name "intakeFlow".*"reportIntake"/) });
  });
  it('the intake decision must be a literal expression', () => {
    const r = check(changed((d) => ((d.model.intakeDecision = 'reportEvidenceReview'), (d.model.formalDecision = 'reportIntake'))));
    expect(first(r)).toMatchObject({ path: 'model.intakeDecision', message: expect.stringMatching(/literal expression.*decisionTable/) });
  });
  it('the intake decision must have exactly the one named input', () => {
    expect(first(check(changed((d) => (d.model.intakeInput = 'answers'))))).toMatchObject({ path: 'model.intakeInput', message: expect.stringMatching(/exactly one input, "answers".*"intake"/) });
    expect(first(check(changed((d) => (d.model.intakeDecision = 'scopeFindings')), REPORT_DMN.replace('<informationRequirement id="ir_scope_1">', '<informationRequirement id="ir_scope_0"><requiredInput href="#in_report"/></informationRequirement><informationRequirement id="ir_scope_1">')))).toMatchObject({ path: 'model.intakeInput' });
  });
  it('the formal decision must exist; formalInputs that do not fit give a warning', () => {
    expect(first(check(changed((d) => (d.model.formalDecision = 'review'))))).toMatchObject({ path: 'model.formalDecision' });
    const r = check(changed((d) => (d.model.formalInputs = ['report', 'proof'])));
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([expect.objectContaining({ severity: 'warning', path: 'model.formalInputs', message: expect.stringMatching(/"proof"/) })]);
  });
  it('modelVersion must be the version of the sidecar', () => {
    expect(first(check(changed((d) => (d.model.version = '2.0'))))).toMatchObject({ path: 'model.version', message: expect.stringMatching(/modelVersion "1\.0".*version "2\.0"/) });
  });
  it('the first question must be a key in questions', () => {
    expect(first(check(changed((d) => delete d.questions['schedule-needed'])))).toMatchObject({ path: 'questions', message: expect.stringMatching(/asks the question "schedule-needed"/) });
  });
  it('a first terminal action must be in results', () => {
    const xml = REPORT_DMN.replace('if scopeFindings.next != null then\n      {action: "ASK", question: {key: scopeFindings.next}}', 'if scopeFindings.next != null then\n      {action: "STOP"}');
    expect(first(check(REPORT_YAML, xml))).toMatchObject({ path: 'results', message: expect.stringMatching(/action "STOP"/) });
  });
  it('an empty optionIds list with fixed choices is no problem', () => {
    const r = check(REPORT_YAML, REPORT_DMN.replace('{key: scopeFindings.next}', '{key: scopeFindings.next, optionIds: []}'));
    expect(r.problems).toEqual([]);
  });
  it('a question that does not fit, some answers away, gives a warning that names the answers', () => {
    // The first question is fine. Each later scope question gets an option that the sidecar does not take.
    const xml = REPORT_DMN.replace('{key: scopeFindings.next}', '{key: scopeFindings.next, optionIds: if scopeFindings.next = "schedule-needed" then [] else ["x"]}');
    expect(xml).not.toBe(REPORT_DMN);
    const r = check(REPORT_YAML, xml);
    expect(r.ok).toBe(true);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatchObject({ severity: 'warning', message: expect.stringMatching(/^After the answers "Yes" \("schedule-needed"\), the wizard stops, because the question does not fit the sidecar: the model sent "optionIds" with an option \("x"\)/) });
    expect(r.problems[0].path).toMatch(/^questions\./);
    expect(r.problems[0].line).toBeGreaterThan(0);
  });
  it('the route walk stops at its limit', () => {
    let calls = 0;
    const counting = { ...api, createEngine: (m: any) => { const e = api.createEngine(m); return { ...e, inputsOf: e.inputsOf.bind(e), evaluate: (...a: any[]) => (calls++, (e.evaluate as any)(...a)) }; } };
    expect(validateWizard({ sidecarText: REPORT_YAML, xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, counting as any).problems).toEqual([]);
    expect(calls).toBeGreaterThan(10);
    expect(calls).toBeLessThanOrEqual(ROUTE_WALK_LIMIT + 3);
  });
  it('a model with an error is reported', () => {
    expect(first(check(REPORT_YAML, REPORT_DMN.replace('count(provisional) > 1,', 'count(provisional) > ,')))).toMatchObject({ path: 'model.file', message: expect.stringMatching(/reportIntake/) });
    expect(first(check(REPORT_YAML, '<definitions'))).toMatchObject({ path: 'model.file' });
  });

  it('form mode: unknown decision, input, field, widget and tone', () => {
    const form = (edit: (d: any) => void) => {
      const d = parse(LOAN_YAML);
      edit(d);
      return check(stringify(d), LOAN_DMN, 'loan-pre-approval.dmn');
    };
    expect(first(form((d) => (d.model.decision = 'Approval')))).toMatchObject({ path: 'model.decision', message: expect.stringMatching(/"Pre-approval"/) });
    expect(first(form((d) => (d.steps[0].input = 'Loan')))).toMatchObject({ path: 'steps[0].input', message: expect.stringMatching(/no input data with the name "Loan"/) });
    expect(first(form((d) => (d.steps[1].fields.salary = { label: 'Salary' })))).toMatchObject({ path: 'steps[1].fields.salary', message: expect.stringMatching(/no field "salary".*"monthly income"/) });
    expect(first(form((d) => (d.steps[1].fields.age.widget = 'slider')))).toMatchObject({ path: 'steps[1].fields.age.widget' });
    expect(first(form((d) => (d.results.values.Approved.tone = 'green')))).toMatchObject({ path: 'results.values.Approved.tone' });
  });
});
