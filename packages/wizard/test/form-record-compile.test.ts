import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { compileWizard, loadWizardAssets, readOverrides } from '../src/compile';
import { FormWizard, buildFormPlan, createFormWizard, parseAllowedValues, sentence } from '../src/form';
import { formRecord, guidedRecord, recordFileName } from '../src/record';
import { applySidecarOverrides, loadSidecar } from '../src/sidecar';
import type { FormSidecar } from '../src/types';
import { answerTrail, designViews, questionView } from '../src/view';
import { LOAN_DMN, LOAN_YAML, SCOPE, answerAll, api, example, reportWizard } from './helpers';

const date = new Date('2026-12-01T10:00:00Z');
const meta = { modelFile: 'example-report-delivery.dmn', sidecarFile: 'example-report-delivery.wizard.yaml' };
const loanSidecar = () => loadSidecar(LOAN_YAML).sidecar as FormSidecar;
const model = () => api.parseDmn(LOAN_DMN).model;

describe('views of the guided wizard', () => {
  it('a check question takes rationale and reference from the check guidance', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', 'none', 'met']);
    const v = questionView(w.sidecar, w.current!);
    expect(v).toMatchObject({ key: 'gate-feasibility', designLabel: 'File export (c1)', gateLabel: 'Delivery window', source: 'Example report brief, timing' });
    expect(v.why!.matters).toMatch(/arrives before people need it/);
    expect(v.check).toEqual({ text: expect.stringMatching(/inside the agreed window/), conditions: expect.arrayContaining([expect.stringMatching(/largest sample/)]) });
    expect(v.recovery!.check).toMatch(/delivery fails/);
    expect(v.help).toMatch(/busiest day/);
    expect(v.evidence).toMatch(/three sample runs/);
  });

  it('a question without a check uses its own rationale', () => {
    const w = reportWizard();
    const v = questionView(w.sidecar, w.current!);
    expect(v).toMatchObject({ stage: 'Scope', stageIndex: 0, check: null, recovery: null, evidence: null, source: 'Example report brief, timing' });
    expect(v.stages).toEqual(['Scope', 'Handover', 'Requirements', 'Designs', 'Comparison']);
    expect(v.consider).toHaveLength(2);
  });

  it('check states come from the findings of the model', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['LARGE-VOLUME'], 'met', 'mitigated', 'unknown']);
    expect(designViews(w)[0].gates.map((g) => [g.id, g.state])).toEqual([['REQUIRED-COLUMNS', 'met'], ['DELIVERY-WINDOW', 'mitigated'], ['ACCESS-CONTROL', 'unknown'], ['LARGE-VOLUME', 'waiting']]);
    answerAll(w, ['not-met']);
    expect(designViews(w)[0].gates.map((g) => g.state)).toEqual(['met', 'mitigated', 'unknown', 'failed']);
    expect(designViews(w)[0]).toMatchObject({ status: 'BLOCKED', statusLabel: 'Blocked', compared: false, mitigation: true });
  });

  it('the trail marks answers after the cursor as kept', () => {
    const w = reportWizard();
    answerAll(w, SCOPE);
    w.goTo(3);
    expect(answerTrail(w).map((t) => t.kept)).toEqual([false, false, false, true, true]);
    expect(answerTrail(w)[2]).toMatchObject({ stage: 'Handover', mapLabel: 'Owner', answerLabels: ['Yes, a team is named'] });
  });
});

describe('the guided record', () => {
  it('is marked Proposed and keeps the trail, versions, file names and date', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'mitigated', 'unknown', 'met', 'email', 'unknown', 'met', 'not-met', 'done']);
    const text = guidedRecord(w, { meta, date });
    expect(w.current!.result.action).toBe('CLARIFY_FIRST');
    for (const part of [
      '# Report delivery guide',
      '**Status: Proposed.**',
      '| Date | 2026-12-01 |',
      '| Model file | example-report-delivery.dmn |',
      '| Model version | 1.0 |',
      '| Guidance file | example-report-delivery.wizard.yaml |',
      '| Guidance version | 1.2 |',
      'SELF\\_REPORTED (declared by the user, not verified)',
      '**Close the open points first** (`CLARIFY_FIRST`)',
      'Only one design is left after the checks. (`SOLE_REMAINING_DESIGN`)',
      'Preferred design: File export (c1). Not an approval',
      // A title that names the design or the check with a placeholder does not repeat it in brackets.
      '7. Designs: Which additional checks apply to the File export (c1)?  ',
      'Answer: **Archive copy** (`ARCHIVE-COPY`)',
      '9. Designs: Can the File export (c1) meet the check “Delivery window”?  ',
      'Answer: **Yes, if the planned change works** (`mitigated`)',
      '## Notes for the Architecture Decision Record',
      'Nothing here is verified.',
    ]) expect(text).toContain(part);
    expect(text).toContain(`\`\`\`json\n${JSON.stringify(w.events)}\n\`\`\``);
    // the answer log is for a tool: it is the last part, under its own heading, after the parts for the reader
    expect(text.indexOf('## Technical details')).toBeGreaterThan(text.indexOf('## Notes for the Architecture Decision Record'));
    expect(text.indexOf('```json')).toBeGreaterThan(text.indexOf('## Technical details'));
  });

  it('keeps unanswered, uncertain, skipped and failed checks apart, and a planned change apart from evidence', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'mitigated', 'unknown', 'met', 'email', 'unknown', 'met', 'not-met', 'done']);
    const text = guidedRecord(w, { meta, date });
    const c1 = text.slice(text.indexOf('### File export (c1)'), text.indexOf('### Email'));
    const c2 = text.slice(text.indexOf('### Email'), text.indexOf('## Your answers'));
    expect(c1).toContain('Met as declared (declared, evidence still needed): Required columns (`REQUIRED-COLUMNS`); Archive copy (`ARCHIVE-COPY`)');
    expect(c1).toContain('Planned change, not proven (a proposed change, with no evidence yet that it works): Delivery window');
    expect(c1).toContain('Not sure (uncertain): Access control');
    expect(c1).toContain('Show that each planned change works. (`MITIGATION_UNPROVEN`)');
    expect(c1).toContain('Bring the steps for a failed delivery');
    expect(c2).toContain('Cannot be met (failed): Delivery window');
    expect(c2).toContain('Skipped (skipped, not assessed): Access control');
    expect(c2).toContain('Confirm which additional checks apply to this design.');
    expect(c2).toContain('Blocked because: At least one check cannot be met by this design.');

    const part = reportWizard();
    answerAll(part, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met']);
    const early = guidedRecord(part, { meta, date });
    expect(early).toContain('No result yet. The guide stopped at the question "Can the File export (c1) meet the check “Delivery window”?"');
    expect(early).toContain('Not answered yet (unanswered): Delivery window (`DELIVERY-WINDOW`); Archive copy (`ARCHIVE-COPY`)');
  });

  it('leaves out answers that are only kept after Back, and escapes Markdown in texts', () => {
    const w = reportWizard();
    w.sidecar.presentation.title = 'Guide *one* <b>';
    answerAll(w, SCOPE);
    w.goTo(2);
    const text = guidedRecord(w, { date });
    expect(text).toContain('# Guide \\*one\\* \\<b\\>');
    expect(text).toContain('2. Scope: Who reads the report?');
    expect(text).not.toContain('3. Handover');
    expect(recordFileName('Report delivery guide', date)).toBe('report-delivery-guide-proposed-2026-12-01.md');
  });
});

describe('form mode', () => {
  it('reads allowed values and makes labels from names', () => {
    expect(parseAllowedValues('"Low", "Medium, high", "Q\\"x"')).toEqual(['Low', 'Medium, high', 'Q"x']);
    expect(parseAllowedValues('1, 2.5, true')).toEqual([1, 2.5, true]);
    // a number that a JavaScript number cannot keep stays as it is written
    expect(parseAllowedValues('9007199254740993, 5')).toEqual(['9007199254740993', 5]);
    expect(parseAllowedValues('>= 18')).toBeNull();
    expect(parseAllowedValues('[1..5]')).toBeNull();
    expect(sentence('monthly income')).toBe('Monthly income');
    expect(sentence('creditScore')).toBe('Credit score');
  });

  it('without a sidecar: steps from the inputs of the decision, fields from the types', () => {
    const plan = buildFormPlan(api, model(), null);
    expect(plan.decision.name).toBe('Pre-approval');
    expect(plan.steps.map((s) => [s.input, s.title])).toEqual([['Loan request', 'Loan request'], ['Applicant', 'Applicant']]);
    expect(plan.steps[1].root.children.map((f) => [f.name, f.label, f.kind, f.widget])).toEqual([
      ['age', 'Age', 'number', 'number'],
      ['monthly income', 'Monthly income', 'number', 'number'],
      ['credit score', 'Credit score', 'number', 'number'],
      ['employment', 'Employment', 'choice', 'radio'],
    ]);
    expect(plan.steps[1].root.children[3].choices!.map((c) => c.value)).toEqual(['Employed', 'Self-employed', 'Student', 'Retired']);
    expect(plan.steps[1].paths).toEqual(['age', 'monthly income', 'credit score', 'employment']);
  });

  it('a decision that needs fewer inputs gets fewer steps', () => {
    const plan = buildFormPlan(api, model(), { model: { decision: 'Credit risk category' } });
    expect(plan.steps.map((s) => s.input)).toEqual(['Applicant']);
  });

  it('the sidecar adds wording, units and order only', () => {
    const s = loanSidecar();
    s.steps = [s.steps![1], s.steps![0]];
    const plan = buildFormPlan(api, model(), s);
    expect(plan.steps.map((st) => st.title)).toEqual(['The applicant', 'The loan']);
    expect(plan.steps[1].root.children[0]).toMatchObject({ label: 'Loan amount', unit: 'DKK', placeholder: '180000' });
    expect(plan.steps[0].root.children[3].choices![2]).toEqual({ value: 'Student', label: 'Student' });
  });

  it('nested groups, lists, dates and true/false become fields', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
      <itemDefinition name="tOrder">
        <itemComponent name="placed"><typeRef>date</typeRef></itemComponent>
        <itemComponent name="express"><typeRef>boolean</typeRef></itemComponent>
        <itemComponent name="address"><itemComponent name="city"><typeRef>string</typeRef></itemComponent></itemComponent>
        <itemComponent name="lines" isCollection="true"><itemComponent name="qty"><typeRef>number</typeRef></itemComponent></itemComponent>
        <itemComponent name="tags" isCollection="true"><typeRef>string</typeRef></itemComponent>
      </itemDefinition>
      <inputData id="i" name="Order"><variable name="Order" typeRef="tOrder"/></inputData>
      <inputData id="j" name="Note"><variable name="Note"/></inputData>
      <decision id="d" name="Total"><variable name="Total"/>
        <informationRequirement><requiredInput href="#i"/></informationRequirement>
        <informationRequirement><requiredInput href="#j"/></informationRequirement>
        <literalExpression><text>sum(Order.lines.qty) + (if Order.express then 10 else 0)</text></literalExpression></decision></definitions>`;
    const w = createFormWizard(api, xml);
    const fields = w.plan.steps[0].root.children;
    expect(fields.map((f) => [f.name, f.kind, f.list])).toEqual([['placed', 'date', false], ['express', 'boolean', false], ['address', 'group', false], ['lines', 'group', true], ['tags', 'text', true]]);
    expect(w.plan.steps[0].paths).toContain('address.city');
    expect(w.plan.steps[1].root).toMatchObject({ kind: 'any', widget: 'textarea', path: 'value' });
    w.setValue('Order', ['express'], true);
    w.addItem('Order', ['lines']);
    w.setValue('Order', ['lines', 0, 'qty'], '2');
    w.addItem('Order', ['lines']);
    w.setValue('Order', ['lines', 1, 'qty'], '3.5');
    w.setValue('Order', ['address', 'city'], 'Odense');
    expect(w.values.Order).toEqual({ express: true, lines: [{ qty: '2' }, { qty: '3.5' }], address: { city: 'Odense' } });
    expect(w.result().valueText).toBe('15.5');
    w.removeItem('Order', ['lines'], 0);
    expect(w.result().valueText).toBe('13.5');
    w.setValue('Order', ['lines', 0, 'qty'], 'many');
    expect([...w.problemsOf(0).byLabel.keys()]).toEqual(['Order.lines[1].qty']);
    w.setValue('Order', ['__proto__'], { polluted: true });
    expect(({} as any).polluted).toBeUndefined();
  });

  it('input problems come from the engine and stop the step', () => {
    const w = createFormWizard(api, LOAN_DMN, loanSidecar());
    w.setValue('Loan request', ['amount'], 'a lot');
    expect(w.next()).toMatchObject({ ok: false, problem: expect.stringMatching(/Loan request\.amount.*number/) });
    expect(w.cursor).toBe(0);
    expect(w.problemsOf(0).byLabel.get(FormWizard.engineLabel('Loan request', ['amount']))).toHaveLength(1);
    w.setValue('Loan request', ['amount'], '180000');
    expect(w.next()).toEqual({ ok: true });
    w.setValue('Applicant', ['employment'], 'Pirate');
    expect(w.next()).toMatchObject({ ok: false, problem: expect.stringMatching(/not allowed/) });
  });

  it('gives the result with tone and message, and the reasons with the matched rules', () => {
    const cases = parse(example('loan-pre-approval.tests.yaml')).cases as { name: string; inputs: Record<string, Record<string, unknown>>; expect: Record<string, unknown> }[];
    // The sample has one case that the model fails on purpose (the policy team wants a review at exactly 620).
    for (const c of cases.filter((x) => !/at limit 620/.test(x.name))) {
      const w = createFormWizard(api, LOAN_DMN, loanSidecar());
      // Type the values as text, as a user does. The engine reads the numbers.
      for (const [input, fields] of Object.entries(c.inputs)) for (const [name, value] of Object.entries(fields)) w.setValue(input, [name], String(value));
      expect(w.next()).toEqual({ ok: true });
      expect(w.next()).toEqual({ ok: true });
      const r = w.result();
      expect(r.valueText, c.name).toBe(c.expect['Pre-approval']);
      expect(r.tone).toBe(r.valueText === 'Approved' ? 'positive' : 'caution');
      const risk = r.reasons.find((x) => x.name === 'Credit risk category')!;
      if (c.expect['Credit risk category']) expect(risk.valueText, c.name).toBe(c.expect['Credit risk category']);
      expect(risk.rules).toHaveLength(1);
      expect(risk.label).toBe('Credit risk');
    }
    const w = createFormWizard(api, LOAN_DMN, loanSidecar());
    for (const [k, v] of Object.entries({ amount: '180000', rate: '0.041', months: '240' })) w.setValue('Loan request', [k], v);
    for (const [k, v] of Object.entries({ age: '34', 'monthly income': '5200', 'credit score': '668', employment: 'Employed' })) w.setValue('Applicant', [k], v);
    const r = w.result();
    expect(r).toMatchObject({ title: 'The loan can be pre-approved', message: 'You can continue with the application.', problems: [] });
    expect(r.reasons.map((x) => [x.label, x.valueText])).toEqual([['Pre-approval', 'Approved'], ['Credit risk', 'Medium'], ['Can pay the monthly instalment', 'Yes']]);
    expect(r.reasons[1].rules![0]).toEqual({ number: 2, conditions: [{ label: 'Credit score', test: '[620..720)' }, { label: 'Age', test: '>= 25' }], outputs: ['"Medium"'], notes: [] });

    const text = formRecord(w, { meta: { modelFile: 'loan-pre-approval.dmn' }, date });
    for (const part of ['# Loan pre-approval record', '**Status: Proposed.**', '| Date | 2026-12-01 |', '| Model file | loan-pre-approval.dmn |', '| Guidance version | 1.0 |', '**The loan can be pre-approved** (Pre-approval: `Approved`)', '- Credit risk: **Medium**', 'Rule 2: Credit score `[620..720)` and Age `>= 25` → `"Medium"`', '- Monthly income: 5200 DKK', '- Employment: Employed', 'Not a credit decision.']) expect(text).toContain(part);
  });

  it('keeps the small Markdown of a result message, and escapes the rest', () => {
    const s = loanSidecar();
    s.results!.values!.Approved.message = 'You can **continue**, see [the guide](https://example.org/a(b)).\n\n- Bring *two* papers\n- Sign | date';
    const w = createFormWizard(api, LOAN_DMN, s);
    for (const [k, v] of Object.entries({ amount: '180000', rate: '0.041', months: '240' })) w.setValue('Loan request', [k], v);
    for (const [k, v] of Object.entries({ age: '34', 'monthly income': '5200', 'credit score': '668', employment: 'Employed' })) w.setValue('Applicant', [k], v);
    expect(formRecord(w, { date })).toContain('You can **continue**, see [the guide](https://example.org/a%28b%29).\n\n- Bring *two* papers\n- Sign \\| date\n');
  });

  it('says so when there is no result yet', () => {
    expect(formRecord(createFormWizard(api, LOAN_DMN), { date })).toContain('- Amount: _not given_');
    const xml = '<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n"><inputData id="i" name="X"><variable name="X" typeRef="number"/></inputData><decision id="d" name="Next"><variable name="Next"/><informationRequirement><requiredInput href="#i"/></informationRequirement><literalExpression><text>X + 1</text></literalExpression></decision></definitions>';
    const w = createFormWizard(api, xml);
    expect(w.result().value).toBeNull();
    expect(formRecord(w, { date })).toContain('**No result yet.**');
    w.setValue('X', [], '41');
    expect(w.result()).toMatchObject({ valueText: '42', title: '42', tone: 'neutral' });
  });
});

describe('the compiler', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-test-'));
  const sidecarPath = fileURLToPath(new URL('../examples/example-report-delivery.wizard.yaml', import.meta.url));
  const loanPath = fileURLToPath(new URL('../examples/loan-pre-approval.dmn', import.meta.url));

  it('writes one self-contained file with a strict policy and no outside links', async () => {
    const out = join(dir, 'guided.html');
    const r = await compileWizard({ sidecarPath, outPath: out, builtAt: '2026-12-01T00:00:00Z' });
    expect(r).toMatchObject({ ok: true, mode: 'guided', problems: [] });
    const html = readFileSync(out, 'utf8');
    expect(html).toBe(r.html);
    expect(html).toMatch(/<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-[^']+' 'sha256-[^']+'; style-src 'sha256-[^']+'; img-src data:; base-uri 'none'; form-action 'none'">/);
    expect(html).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(html).not.toMatch(/<(script|link|img|iframe)[^>]+(src|href)=/i);
    expect(html).not.toMatch(/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|WebSocket)\b\s*\(/);
    expect(html.match(/<script/g)).toHaveLength(3);
    expect(html).not.toMatch(/url\(/);
    // Same input, same bytes.
    expect((await compileWizard({ sidecarPath, builtAt: '2026-12-01T00:00:00Z' })).html).toBe(html);
  }, 30_000);

  it('embeds the checked sidecar as JSON and the DMN text, safely', async () => {
    const r = await compileWizard({ sidecarPath, builtAt: 'x' });
    const data = /<script type="application\/json" id="wizard-data">([\s\S]*?)<\/script>/.exec(r.html!)![1];
    expect(data).not.toContain('<');
    const bundle = JSON.parse(data);
    expect(bundle.mode).toBe('guided');
    // since 1.19 the SHA-256 of the model text with LF line ends, as in an APM package
    expect(bundle.meta).toEqual({ modelFile: 'example-report-delivery.dmn', sidecarFile: 'example-report-delivery.wizard.yaml', builtAt: 'x', modelSha256: createHash('sha256').update(example('example-report-delivery.dmn').replace(/\r\n?/g, '\n'), 'utf8').digest('hex') });
    expect(bundle.sidecar.questions['schedule-needed'].choices.no.value).toBe(false);
    expect(bundle.dmnXml.replace(/\r\n/g, '\n')).toBe(example('example-report-delivery.dmn'));
  }, 30_000);

  it('the two scripts run without Node and without a YAML parser', async () => {
    const assets = await loadWizardAssets();
    expect(assets.runtimeJs).not.toMatch(/\brequire\(|uniqueKeys|LineCounter/);
    const sandbox: Record<string, unknown> = {};
    vm.runInNewContext(`${assets.engineIife}; this.E = DmnEngine;`, sandbox);
    expect(typeof (sandbox.E as { parseDmn: unknown }).parseDmn).toBe('function');
  }, 30_000);

  it('the same files give the same bytes: the build time is the newest change time of the files that were read', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wizard-time-'));
    const dmn = join(folder, 'loan-pre-approval.dmn');
    const yaml = join(folder, 'loan-pre-approval.wizard.yaml');
    writeFileSync(dmn, example('loan-pre-approval.dmn'));
    writeFileSync(yaml, example('loan-pre-approval.wizard.yaml'));
    utimesSync(dmn, new Date('2026-11-01T08:00:00.700Z'), new Date('2026-11-01T08:00:00.700Z'));
    utimesSync(yaml, new Date('2026-11-02T09:30:00Z'), new Date('2026-11-02T09:30:00Z'));
    const meta = (html: string) => JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]).meta;
    const first = await compileWizard({ sidecarPath: yaml });
    expect(meta(first.html!).builtAt).toBe('2026-11-02T09:30:00.000Z');
    await new Promise((r) => setTimeout(r, 20));
    expect((await compileWizard({ sidecarPath: yaml })).html).toBe(first.html);
    expect((await compileWizard({ sidecarPath: yaml, builtAt: 'inputs' })).html).toBe(first.html);
    // Without a sidecar, the model file alone counts, in whole seconds.
    expect(meta((await compileWizard({ dmnPath: dmn })).html!).builtAt).toBe('2026-11-01T08:00:00.000Z');
    // A text that was not read from a file has no time: only the files that were read count.
    expect(meta((await compileWizard({ sidecarPath: yaml, sidecarText: example('loan-pre-approval.wizard.yaml') })).html!).builtAt).toBe('2026-11-01T08:00:00.000Z');
    expect(Object.keys(meta((await compileWizard({ dmnText: example('loan-pre-approval.dmn') })).html!))).toEqual(['modelSha256']);
    // The other choices
    expect(meta((await compileWizard({ sidecarPath: yaml, builtAt: 'none' })).html!).builtAt).toBeUndefined();
    const before = Date.now();
    const now = Date.parse(meta((await compileWizard({ sidecarPath: yaml, builtAt: 'now' })).html!).builtAt);
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
    expect(meta((await compileWizard({ sidecarPath: yaml, builtAt: '2026-12-01T00:00:00Z' })).html!).builtAt).toBe('2026-12-01T00:00:00Z');
    expect(await compileWizard({ sidecarPath: yaml, builtAt: 5 as unknown as string })).toMatchObject({ ok: false, problems: [{ path: 'builtAt' }] });
    for (const empty of ['', '  ']) expect(await compileWizard({ sidecarPath: yaml, builtAt: empty }), JSON.stringify(empty)).toMatchObject({ ok: false, problems: [{ path: 'builtAt' }] });
  }, 30_000);

  it('sidecar overrides are merged into the sidecar for one build, and the result is checked', async () => {
    const yaml = fileURLToPath(new URL('../examples/loan-pre-approval.wizard.yaml', import.meta.url));
    const sidecarOf = (html: string) => JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]).sidecar;
    const plain = sidecarOf((await compileWizard({ sidecarPath: yaml })).html!);
    expect(plain.export).toEqual({ explicitActions: ['print'] });
    const sidecarOverrides = { export: { explicitActions: ['print', 'submit'], submit: { targetOrigin: 'https://Example.sharepoint.com', label: 'Send' } }, presentation: { title: 'Loan check (SharePoint)' } };
    const r = await compileWizard({ sidecarPath: yaml, sidecarOverrides });
    expect(r.ok).toBe(true);
    const merged = sidecarOf(r.html!);
    // A list replaces, a map merges: the other keys of "presentation" stay.
    expect(merged.export).toEqual(sidecarOverrides.export);
    expect(merged.presentation).toEqual({ ...plain.presentation, title: 'Loan check (SharePoint)' });
    expect({ ...merged, export: plain.export, presentation: plain.presentation }).toEqual(plain);
    expect(r.html).toContain('<title>Loan check (SharePoint)</title>');
    // null removes a key
    expect(sidecarOf((await compileWizard({ sidecarPath: yaml, sidecarOverrides: { export: null } })).html!).export).toBeUndefined();
    // The overrides are not changed, and the file is as it was
    expect(sidecarOverrides.export.explicitActions).toEqual(['print', 'submit']);
    expect(sidecarOf((await compileWizard({ sidecarPath: yaml })).html!)).toEqual(plain);
    // The merged sidecar is checked: a wrong value gives a problem with its path, and no file
    const bad = await compileWizard({ sidecarPath: yaml, sidecarOverrides: { export: { explicitActions: ['submit'], submit: { targetOrigin: 'https://example.sharepoint.com/sites/x' } } } });
    expect(bad).toMatchObject({ ok: false, problems: [{ severity: 'error', path: 'export.submit.targetOrigin' }] });
    expect(bad.html).toBeUndefined();
    // A problem at a value from the overrides has no line of the file, also when the file has a parent of it.
    // A problem at a value of the file keeps its line.
    const fromFile = 'schemaVersion: 1\nmode: form\nexport:\n  explicitActions: [copy]\npresentation:\n  title: 5\n';
    const placed = loadSidecar(fromFile, { export: { submit: { targetOrigin: 'not an address' } } }).problems;
    const atOverride = placed.find(p => p.path.startsWith('export.submit'))!;
    expect(atOverride).toBeDefined();
    expect(atOverride.line).toBeUndefined();
    expect(placed.find(p => p.path === 'presentation.title')?.line).toBe(6);
    expect(loadSidecar(fromFile, { export: { explicitActions: 'x' } }).problems.find(p => p.path.startsWith('export.explicitActions'))?.line).toBeUndefined();
    expect(loadSidecar(fromFile.replace('[copy]', 'x')).problems.find(p => p.path.startsWith('export.explicitActions'))?.line).toBe(4);
    // What is in a list is data, not a patch: a null in it stays (the same sidecar as a file fails the check too)
    expect(applySidecarOverrides({ a: [1] }, { a: [{ keep: null, b: 1 }], c: { d: null, e: [null] } })).toEqual({ a: [{ keep: null, b: 1 }], c: { e: [null] } });
    for (const wrong of [[], 'x', { a: () => 1 }, { a: Number.NaN }, { a: new Date() }]) expect(await compileWizard({ sidecarPath: yaml, sidecarOverrides: wrong as never }), JSON.stringify(wrong)).toMatchObject({ ok: false, problems: [{ path: 'sidecarOverrides' }] });
    // A key such as __proto__ is a normal key: it gives a problem of the sidecar check and changes no prototype
    await compileWizard({ sidecarPath: yaml, sidecarOverrides: JSON.parse('{"__proto__":{"polluted":true}}') });
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    // Without a sidecar, the overrides are the sidecar
    const alone = await compileWizard({ dmnPath: loanPath, sidecarOverrides: { schemaVersion: 1, mode: 'form', presentation: { title: 'From overrides' } } });
    expect(alone.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(alone.html).toContain('<title>From overrides</title>');
  }, 30_000);

  it('reads overrides for the command line from JSON text or from a file', () => {
    expect(readOverrides('{"export":{"submit":{"targetOrigin":"*"}}}')).toEqual({ overrides: { export: { submit: { targetOrigin: '*' } } } });
    const file = join(dir, 'overrides.yaml');
    writeFileSync(file, 'export:\n  explicitActions: [submit]\n');
    expect(readOverrides(file)).toEqual({ overrides: { export: { explicitActions: ['submit'] } } });
    expect(readOverrides(join(dir, 'none.yaml')).error).toMatch(/does not exist/);
    writeFileSync(file, '- a list\n');
    expect(readOverrides(file).error).toMatch(/must be a map/);
    expect(readOverrides('{ not json').error).toMatch(/cannot be read/);
  });

  it('scripts: external gives an HTML file with no inline script, and two script files with a hash in the name', async () => {
    const assets = await loadWizardAssets();
    const out = join(dir, 'ext', 'guided.html');
    const r = await compileWizard({ sidecarPath, outPath: out, builtAt: 'x', scripts: 'external' });
    expect(r.ok).toBe(true);
    const html = readFileSync(out, 'utf8');
    expect(r.scripts!.map((f) => f.role)).toEqual(['engine', 'runtime']);
    for (const f of r.scripts!) {
      expect(f.name).toMatch(/^dmn-wizard-(engine|runtime)\.[0-9a-f]{16}\.js$/);
      expect(f.url).toBe(f.name);
      expect(readFileSync(f.path!, 'utf8')).toBe(f.text);
      expect(f.path).toBe(join(dir, 'ext', f.name));
      expect(html).toContain(`<script src="${f.name}"></script>`);
    }
    expect(r.scripts![0].text).toBe(assets.engineIife);
    expect(r.scripts![1].text).toBe(assets.runtimeJs);
    // The only script element with content is the data block, which is not a script that runs.
    expect([...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => m[2] && !m[1].includes('application/json'))).toEqual([]);
    expect(html).toMatch(/script-src 'self'; style-src/);
    expect(html).not.toMatch(/unsafe-inline|unsafe-eval/);
    // The data is the same as in the file with inline scripts.
    const data = (text: string) => /id="wizard-data">([\s\S]*?)<\/script>/.exec(text)![1];
    expect(data(html)).toBe(data((await compileWizard({ sidecarPath, builtAt: 'x' })).html!));
  }, 30_000);

  it('scripts: external with a full address names exactly the two scripts in the policy', async () => {
    const base = 'https://example.sharepoint.com/sites/team/SiteAssets/wizard';
    const r = await compileWizard({ sidecarPath, builtAt: 'x', scripts: 'external', scriptBaseUrl: base });
    const [engine, runtime] = r.scripts!;
    expect(engine.url).toBe(`${base}/${engine.name}`);
    expect(engine.path).toBeUndefined();
    expect(r.html).toContain(`script-src ${engine.url} ${runtime.url}; style-src`);
    expect(r.html).toContain(`<script src="${engine.url}"></script>\n<script src="${runtime.url}"></script>`);
    // A placeholder is written as it is, for a later replace with the full address.
    const p = await compileWizard({ sidecarPath, builtAt: 'x', scripts: 'external', scriptBaseUrl: '__SCRIPT_BASE__' });
    expect(p.html).toContain(`script-src __SCRIPT_BASE__/${engine.name} __SCRIPT_BASE__/${runtime.name};`);
    // A path: the scripts of the origin of the file.
    const rel = await compileWizard({ sidecarPath, builtAt: 'x', scripts: 'external', scriptBaseUrl: '/sites/team/SiteAssets/' });
    expect(rel.html).toContain(`script-src 'self';`);
    expect(rel.html).toContain(`<script src="/sites/team/SiteAssets/${engine.name}"></script>`);
  }, 30_000);

  it('refuses a script address that could change the HTML or the policy', async () => {
    for (const scriptBaseUrl of ['https://a.example/x; script-src *', 'https://a.example/"><script>', 'javascript:alert(1)', '//a.example/x', "a b", "'unsafe-inline'"]) {
      const r = await compileWizard({ sidecarPath, scripts: 'external', scriptBaseUrl });
      expect(r, scriptBaseUrl).toMatchObject({ ok: false, problems: [{ severity: 'error', path: 'scriptBaseUrl' }] });
      expect(r.html).toBeUndefined();
    }
    expect(await compileWizard({ sidecarPath, scriptBaseUrl: 'https://a.example/' })).toMatchObject({ ok: false, problems: [{ path: 'scriptBaseUrl' }] });
    expect(await compileWizard({ sidecarPath, scripts: 'outside' as 'external' })).toMatchObject({ ok: false, problems: [{ path: 'scripts' }] });
  }, 30_000);

  it('builds a form wizard from a DMN file alone', async () => {
    const r = await compileWizard({ dmnPath: loanPath });
    expect(r).toMatchObject({ ok: true, mode: 'form' });
    expect(r.html).toContain('<title>loan-pre-approval.dmn</title>');
  }, 30_000);

  it('gives problems and no file for a bad sidecar', async () => {
    const bad = example('example-report-delivery.wizard.yaml').replace("version: '1.0'", "version: '9'");
    const r = await compileWizard({ sidecarText: bad, sidecarPath, outPath: join(dir, 'never.html') });
    expect(r.ok).toBe(false);
    expect(r.html).toBeUndefined();
    expect(r.problems[0]).toMatchObject({ severity: 'error', path: 'model.version' });
    expect(() => readFileSync(join(dir, 'never.html'))).toThrow();
    expect((await compileWizard({ sidecarPath: join(dir, 'missing.yaml') })).problems[0].message).toMatch(/does not exist/);
    expect((await compileWizard({ sidecarText: 'schemaVersion: 1\n' })).problems[0].path).toBe('model.file');
  }, 30_000);
});
