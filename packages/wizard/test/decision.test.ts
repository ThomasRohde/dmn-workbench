// The decision skill of an APM package: the type schemas, the decider, the package writer, the decision script
// and the commands `dmn-wizard build --target apm` and `dmn-wizard test`.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { runCli } from '../src/cli';
import { createDecider } from '../src/decision/decider';
import { buildDecisionPackage, loadDecisionScript, packageNameFor, readTestCases, visibleScript } from '../src/decision/package';
import { allowedValuesSchema, typeSchema } from '../src/decision/schema';
import { junitReport, testModel } from '../src/decision/test-run';
import { LOAN_DMN, example } from './helpers';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const loanPath = here('../examples/loan-pre-approval.dmn');
const psd2Path = here('../../../examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn');
const placementPath = here('../../../examples/eu-bank-workload-placement/workload-placement.dmn');
const LOAN_INPUTS = { 'Loan request': { amount: 180000, rate: 0.041, months: 240 }, Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668, employment: 'Employed' } };
const loanCases = () => readTestCases(example('loan-pre-approval.tests.yaml')).cases;

let decideJs = '';
beforeAll(async () => {
  decideJs = await loadDecisionScript();
}, 60_000);

/** Runs the decision script of a package folder with Node. */
const fleetPath = here('../examples/fleet-insurance.dmn');
const SERVICE_DMN = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="ds" name="Service pricing" namespace="https://example.org/dmn/ds">
  <itemDefinition name="tCustomer">
    <itemComponent name="name"><typeRef>string</typeRef></itemComponent>
    <itemComponent name="years"><typeRef>number</typeRef></itemComponent>
    <itemComponent name="tier"><typeRef>string</typeRef><allowedValues><text>"Gold","Silver"</text></allowedValues></itemComponent>
  </itemDefinition>
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="in_rate" name="Rate"><variable name="Rate" typeRef="number"/></inputData>
  <inputData id="in_customer" name="Customer"><variable name="Customer" typeRef="tCustomer"/></inputData>
  <decision id="d_base" name="Base">
    <question>What is the base amount?</question>
    <variable name="Base" typeRef="number"/>
    <informationRequirement id="ir1"><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>Amount * 2</text></literalExpression>
  </decision>
  <decision id="d_total" name="Total">
    <variable name="Total" typeRef="number"/>
    <informationRequirement id="ir2"><requiredDecision href="#d_base"/></informationRequirement>
    <informationRequirement id="ir3"><requiredInput href="#in_rate"/></informationRequirement>
    <literalExpression><text>Base * Rate</text></literalExpression>
  </decision>
  <decision id="d_discount" name="Discount">
    <variable name="Discount" typeRef="number"/>
    <informationRequirement id="ir4"><requiredInput href="#in_customer"/></informationRequirement>
    <decisionTable id="dt1" hitPolicy="FIRST">
      <input id="i1" label="Customer years"><inputExpression typeRef="number"><text>Customer.years</text></inputExpression></input>
      <input id="i2" label="Tier"><inputExpression typeRef="string"><text>Customer.tier</text></inputExpression></input>
      <output id="o1" name="Discount" typeRef="number"/>
      <rule id="r1"><inputEntry><text>&gt; 5</text></inputEntry><inputEntry><text>"Gold"</text></inputEntry><outputEntry><text>0.2</text></outputEntry></rule>
      <rule id="r2"><inputEntry><text>&gt; 5</text></inputEntry><inputEntry><text>-</text></inputEntry><outputEntry><text>0.1</text></outputEntry></rule>
      <rule id="r3"><inputEntry><text>-</text></inputEntry><inputEntry><text>-</text></inputEntry><outputEntry><text>0</text></outputEntry></rule>
    </decisionTable>
  </decision>
  <decision id="d_price" name="Price">
    <question>What price does the customer pay?</question>
    <variable name="Price" typeRef="number"/>
    <informationRequirement id="ir5"><requiredDecision href="#d_total"/></informationRequirement>
    <informationRequirement id="ir6"><requiredDecision href="#d_discount"/></informationRequirement>
    <literalExpression><text>Total * (1 - Discount)</text></literalExpression>
  </decision>
  <decisionService id="ds_price" name="Price service">
    <variable name="Price service"/>
    <outputDecision href="#d_price"/>
    <inputDecision href="#d_total"/>
    <inputData href="#in_customer"/>
  </decisionService>
</definitions>
`;

function script(dir: string, skill: string, args: string[], input?: string) {
  const out = spawnSync(process.execPath, [join(dir, '.apm', 'skills', skill, 'scripts', 'decide.mjs'), ...args], { encoding: 'utf8', input });
  return { code: out.status, out: out.stdout, err: out.stderr, json: () => JSON.parse(out.stdout) };
}
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

describe('DMN types as JSON Schema', () => {
  it('says lists of values, ranges and bounds exactly, and keeps other tests as words', () => {
    expect(allowedValuesSchema('"Low", "Medium", "High"')).toEqual({ enum: ['Low', 'Medium', 'High'] });
    expect(allowedValuesSchema('"a, b", "c\\"d"')).toEqual({ enum: ['a, b', 'c"d'] });
    expect(allowedValuesSchema('1, 2, 3')).toEqual({ enum: [1, 2, 3] });
    expect(allowedValuesSchema('[0..100]')).toEqual({ minimum: 0, maximum: 100 });
    expect(allowedValuesSchema('(0..1]')).toEqual({ exclusiveMinimum: 0, maximum: 1 });
    expect(allowedValuesSchema('>= 18')).toEqual({ minimum: 18 });
    expect(allowedValuesSchema('< 5')).toEqual({ exclusiveMaximum: 5 });
    expect(allowedValuesSchema('not("Closed")')).toBeUndefined();
    expect(allowedValuesSchema('>= 18, < 5')).toBeUndefined();
  });

  it('gives the fields of a structure, a list, and the built-in types', () => {
    const model = engine.parseDmn(LOAN_DMN).model!;
    const eng = engine.createEngine(model);
    expect(typeSchema(eng, 'tApplicant')).toEqual({
      type: 'object',
      properties: {
        age: { type: 'number' },
        'monthly income': { type: 'number' },
        'credit score': { type: 'number' },
        employment: { type: 'string', enum: ['Employed', 'Self-employed', 'Student', 'Retired'] },
      },
      required: ['age', 'monthly income', 'credit score', 'employment'],
    });
    expect(typeSchema(eng, 'date')).toEqual({ type: 'string', format: 'date' });
    // FEEL forms that a JSON Schema format would refuse: a local time, a zone id, a negative duration
    const matches = (type: string, text: string) => new RegExp(typeSchema(eng, type).pattern as string).test(text);
    for (const t of ['10:30:00', '10:30', '10:30:00.5Z', '10:30:00+01:00', '10:30:00@Europe/Paris']) expect([t, matches('time', t)]).toEqual([t, true]);
    for (const t of ['2026-12-09T10:00:00', '2026-12-09T10:00:00@Europe/Copenhagen', '2026-12-09T10:00:00Z']) expect([t, matches('date and time', t)]).toEqual([t, true]);
    for (const [t, ok] of [['P1DT2H', true], ['-PT1H', true], ['PT0.5S', true], ['P1Y', false], ['P', false], ['PT', false]] as const) expect([t, matches('days and time duration', t)]).toEqual([t, ok]);
    for (const [t, ok] of [['P1Y2M', true], ['-P3M', true], ['P1D', false]] as const) expect([t, matches('years and months duration', t)]).toEqual([t, ok]);
    expect(typeSchema(eng, 'integer')).toEqual({ type: 'number' });
    expect(typeSchema(eng, 'feel:number')).toEqual({ type: 'number' });
    expect(typeSchema(eng, undefined)).toEqual({});
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="m" namespace="urn:m">
      <itemDefinition name="tScores" isCollection="true"><typeRef>number</typeRef><allowedValues><text>[0..10]</text></allowedValues></itemDefinition>
      <itemDefinition name="tState"><description>The state of the case.</description><typeRef>string</typeRef><allowedValues><text>not("Closed")</text></allowedValues></itemDefinition>
    </definitions>`;
    const other = engine.createEngine(engine.parseDmn(xml).model!);
    expect(typeSchema(other, 'tScores')).toEqual({ type: 'array', items: { type: 'number', minimum: 0, maximum: 10 } });
    expect(typeSchema(other, 'tState')).toEqual({ type: 'string', description: 'The state of the case. Allowed values: not("Closed") (FEEL unary tests).' });
  });
});

describe('the decider', () => {
  const loan = createDecider({ dmnXml: LOAN_DMN }).decider!;

  it('offers the top decisions of a model without a decision service, with their inputs', () => {
    expect(loan.decisions.map((d) => d.name)).toEqual(['Pre-approval']);
    expect(loan.decisions[0].inputs.map((i) => [i.name, i.type])).toEqual([['Loan request', 'tLoan'], ['Applicant', 'tApplicant']]);
    expect(loan.otherDecisions).toContain('Credit risk category');
    expect(loan.inputSchema('Pre-approval')).toMatchObject({ type: 'object', required: ['Loan request', 'Applicant'] });
  });

  it('decides, says why, and gives the same answer each time', () => {
    const out = loan.decide(LOAN_INPUTS);
    expect(out).toMatchObject({ decision: 'Pre-approval', status: 'decided', result: { 'Pre-approval': 'Approved' } });
    expect(out.why).toEqual([
      'Pre-approval is "Approved". FEEL: if Affordability and Credit risk category != "High" then "Approved" else "Referred"',
      expect.stringMatching(/^Affordability is true\. FEEL: /),
      expect.stringMatching(/^Credit risk category is "Medium"\. Rule \d+ matched\. Credit score 668 /),
    ]);
    expect(loan.decide(LOAN_INPUTS)).toEqual(out);
    expect(loan.decide(LOAN_INPUTS, { explain: 'none' })).toEqual({ decision: 'Pre-approval', status: 'decided', result: { 'Pre-approval': 'Approved' } });
    const full = loan.decide(LOAN_INPUTS, { explain: 'full' });
    expect(full.trace?.decisions.map((s) => s.decision)).toEqual(expect.arrayContaining(['Credit risk category', 'Affordability', 'Pre-approval']));
    expect(full.trace?.calls.length).toBeGreaterThan(0);
  });

  it('names the missing inputs and decides nothing, unless missing inputs are allowed', () => {
    const out = loan.decide({ Applicant: LOAN_INPUTS.Applicant });
    expect(out.status).toBe('needs-input');
    expect(out.needs?.map((n) => n.name)).toEqual(['Loan request']);
    expect(out.needs?.[0].schema).toMatchObject({ type: 'object' });
    expect(out.result).toBeUndefined();
    const anyway = loan.decide({ Applicant: LOAN_INPUTS.Applicant }, { allowMissing: true, explain: 'none' });
    expect(anyway.status).not.toBe('needs-input');
    expect(anyway.problems?.join(' ')).toMatch(/No value for "Loan request": read as null/);
  });

  it('names a missing field of a structure, as a missing input: a field that is left out is not a decision for null', () => {
    const partial = { 'Loan request': { amount: 180000, rate: 0.041 }, Applicant: LOAN_INPUTS.Applicant };
    const out = loan.decide(partial);
    expect(out).toMatchObject({ status: 'needs-input', needs: [{ name: 'Loan request.months', schema: { type: 'number' } }] });
    expect(out.result).toBeUndefined();
    // null is a value: "no value" on purpose
    expect(loan.decide({ ...partial, 'Loan request': { ...partial['Loan request'], months: null } }).status).not.toBe('needs-input');
    const anyway = loan.decide(partial, { allowMissing: true, explain: 'none' });
    expect(anyway.status).not.toBe('needs-input');
    expect(anyway.problems?.join(' ')).toMatch(/No value for "Loan request\.months": read as null/);
    // a list of structures: the item by its number
    const psd2 = createDecider({ dmnXml: readFileSync(psd2Path, 'utf8') }).decider!;
    const base = readTestCases(readFileSync(psd2Path.replace(/\.dmn$/, '.tests.yaml'), 'utf8')).cases[0].inputs as Record<string, Record<string, unknown>>;
    const { amount: _amount, ...request } = base.Request;
    expect(psd2.decide({ ...base, intake: undefined, Request: request }).needs?.map((n) => n.name)).toEqual(['Request.amount']);
  });

  it('finds a missing field also when the input comes by id, by namespace or nested under the import name', () => {
    const quote = createDecider({ dmnXml: example('quote-with-rates.dmn'), imports: [example('rates.dmn')] }).decider!;
    const order = { amount: 1000, express: false };
    const customer = { region: 'North' };
    const forms = [
      { Order: order, 'rates.Customer': customer },
      { Order: order, rates: { Customer: customer } },
      { Order: order, 'https://example.org/dmn/rates#in_customer': customer },
      { in_order: { amount: 1000 }, 'rates.Customer': { ...customer, name: 'Ann', 'loyalty years': 2 } },
    ];
    const needs = forms.map((f) => quote.decide(f, { decision: 'Price' }).needs?.map((n) => n.name));
    expect(needs).toEqual([
      ['rates.Customer.name', 'rates.Customer.loyalty years'],
      ['rates.Customer.name', 'rates.Customer.loyalty years'],
      ['rates.Customer.name', 'rates.Customer.loyalty years'],
      ['Order.express'],
    ]);
    // the nested form is not a name that no input reads
    expect(quote.decide(forms[1], { decision: 'Price' }).problems).toBeUndefined();
  });

  it('says why an input name is not used, also when inputs are missing', () => {
    const typo = loan.decide({ Loan: LOAN_INPUTS['Loan request'], Applicant: LOAN_INPUTS.Applicant });
    expect(typo).toMatchObject({ status: 'needs-input', needs: [{ name: 'Loan request' }] });
    expect(typo.problems).toEqual(['The input value "Loan" is not used: the model has no input data element with this name.']);
    // the form of a test case, or of the example of describe: the inputs inside "inputs"
    const wrapped = loan.decide({ name: 'A case', inputs: LOAN_INPUTS });
    expect(wrapped.status).toBe('needs-input');
    expect(wrapped.problems?.join(' ')).toMatch(/"inputs" is not used[\s\S]*Give the input values at the top level of the case/);
  });

  it('names a wrong value and a misspelled field also when inputs are missing, so that one answer corrects all', () => {
    const out = loan.decide({ 'Loan request': { amount: 'much', rate: 0.041, mnths: 240 }, Applicant: LOAN_INPUTS.Applicant });
    expect(out).toMatchObject({ status: 'needs-input', needs: [{ name: 'Loan request.months' }] });
    expect(out.problems?.join(' ')).toMatch(/"Loan request\.amount" must be of type number, but the value is "much"/);
    expect(out.problems?.join(' ')).toMatch(/has the field "mnths", but its type has no field with this name/);
    // a value of an input that this decision does not read is not its problem
    const risk = loan.decide({ 'Loan request': { amount: 'much' }, Applicant: { ...LOAN_INPUTS.Applicant, age: undefined } }, { decision: 'Credit risk category' });
    expect(risk.status).toBe('needs-input');
    expect(risk.problems?.join(' ') ?? '').not.toMatch(/much/);
  });

  it('follows the reason down to the tables when a result is not a table', () => {
    const awsPath = here('../../../examples/aws-disaster-recovery/disaster-recovery-plan.dmn');
    const aws = createDecider({ dmnXml: readFileSync(awsPath, 'utf8') }).decider!;
    const cases = readTestCases(readFileSync(awsPath.replace(/\.dmn$/, '.tests.yaml'), 'utf8')).cases;
    const why = aws.decide(cases[0].inputs).why ?? [];
    // "Recovery strategy" is FEEL over two tables: their rules are the reason
    expect(why.some((w) => w.startsWith('Recovery strategy is '))).toBe(true);
    expect(why.some((w) => /^RTO strategy is "[^"]+"\. Rule \d+ matched/.test(w))).toBe(true);
    expect(why.length).toBeLessThanOrEqual(16);
  });

  it('reports a wrong decision, wrong inputs, a wrong time and an input it does not use', () => {
    expect(loan.decide(LOAN_INPUTS, { decision: 'Nope' })).toMatchObject({ status: 'error', problems: [expect.stringMatching(/"Nope" is not a decision of this model/)] });
    expect(loan.decide([1, 2]).status).toBe('error');
    expect(loan.decide(LOAN_INPUTS, { now: 'yesterday' }).problems?.[0]).toMatch(/"now" must be a date and time as ISO text with a time zone offset/);
    expect(loan.decide({ ...LOAN_INPUTS, Extra: 1 }, { explain: 'none' }).problems).toEqual(['The input value "Extra" is not used: the model has no input data element with this name.']);
    const psd2 = createDecider({ dmnXml: readFileSync(psd2Path, 'utf8') }).decider!;
    expect(psd2.decide({ intake: {} }).problems).toEqual(['"intake" is an input of the model, but "SCA check" does not use it.']);
    // a decision that the skill does not offer can still be made by name
    expect(loan.decide(LOAN_INPUTS, { decision: 'Credit risk category', explain: 'none' }).result).toEqual({ 'Credit risk category': 'Medium' });
  });

  it('offers the decision services of a model, and the rule notes are the reason', () => {
    const psd2 = createDecider({ dmnXml: readFileSync(psd2Path, 'utf8') }).decider!;
    expect(psd2.decisions.map((d) => [d.name, d.kind, d.results.length, d.inputs.length])).toEqual([['SCA check', 'decision service', 3, 5]]);
    const cases = readTestCases(readFileSync(psd2Path.replace(/\.dmn$/, '.tests.yaml'), 'utf8')).cases;
    const out = psd2.decide(cases[0].inputs);
    expect(out.result).toEqual({ 'Strong customer authentication': 'Not required', 'Exemptions that apply': ['Art. 10'], 'Access through an account information service provider': 'Does not apply' });
    expect(out.why).toHaveLength(3);
    expect(out.why?.[1]).toMatch(/Notes: Art\. 10\(1\), \(2\)/);
    expect(psd2.check(cases)).toMatchObject({ total: 139, passed: 139, failed: 0 });
  });

  it('uses the imported models, and refuses a model with an error', () => {
    const made = createDecider({ dmnXml: example('quote-with-rates.dmn'), imports: [example('rates.dmn')] });
    expect(made.problems).toEqual([]);
    expect(made.decider?.decisions.map((d) => d.name)).toEqual(['Price', 'Customer band']);
    expect(createDecider({ dmnXml: example('quote-with-rates.dmn') }).problems.join(' ')).toMatch(/not loaded/);
    expect(createDecider({ dmnXml: '<nope/>' }).decider).toBeUndefined();
    expect(createDecider({ dmnXml: LOAN_DMN, decisions: ['Nope'] }).problems).toEqual(['"Nope" is not a decision or a decision service of the model "Loan pre-approval".']);
  });

  it('gives the fields of an input of an imported model', () => {
    const quote = createDecider({ dmnXml: example('quote-with-rates.dmn'), imports: [example('rates.dmn')] }).decider!;
    const customer = quote.info('Price')!.inputs.find((i) => i.name === 'rates.Customer')!;
    expect(customer.type).toBe('rates.tCustomer');
    expect(customer.schema).toMatchObject({ type: 'object', properties: { name: { type: 'string' }, region: { type: 'string', enum: expect.any(Array) }, 'loyalty years': { type: 'number' } } });
  });

  it('calls a decision service with input decisions, with the values that the caller gives', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Service" namespace="urn:service">
      <inputData id="in_a" name="A"><variable name="A" typeRef="number"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/></decision>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
        <informationRequirement><requiredInput href="#in_a"/></informationRequirement>
        <literalExpression><text>Base + A</text></literalExpression></decision>
      <decisionService id="ds" name="Add"><variable name="Add"/>
        <outputDecision href="#d_out"/><inputDecision href="#d_base"/><inputData href="#in_a"/></decisionService>
    </definitions>`;
    const made = createDecider({ dmnXml: xml });
    expect(made.problems).toEqual([]);
    const service = made.decider!;
    expect(service.decisions.map((d) => [d.name, d.inputs.map((i) => i.name)])).toEqual([['Add', ['A', 'Base']]]);
    const out = service.decide({ A: 1, Base: 4 });
    expect(out).toMatchObject({ decision: 'Add', status: 'decided', result: { Out: 5 } });
    // since 1.19 the reasons of the decisions inside the service, as for a decision of the model
    expect(out.why).toEqual(['"Add" is a decision service: it ran as one call, with the values given for "Base".', 'Out is 5. FEEL: Base + A']);
    expect(service.decide({ A: 1, Base: 4 }, { explain: 'full' }).trace?.decisions).toEqual([{ decision: 'Out', value: 5, logic: 'FEEL', why: 'FEEL: Base + A' }]);
    expect(service.decide({ A: 1 })).toMatchObject({ status: 'needs-input', needs: [{ name: 'Base', type: 'number', schema: { type: 'number' } }] });
    expect(service.decide({ A: 1, Base: 4, C: 2 }, { explain: 'none' }).problems).toEqual(['"C" is not a parameter of "Add": it is not used.']);
  });

  it('gives the result of a decision service with a type in that type, as an engine call does (since 1.19)', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Typed" namespace="urn:typed">
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_next" name="Next"><variable name="Next" typeRef="date"/>
        <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
        <literalExpression><text>Day + duration("P1D")</text></literalExpression></decision>
      <decisionService id="ds" name="When"><variable name="When" typeRef="dateTime"/>
        <outputDecision href="#d_next"/><inputData href="#in_day"/></decisionService>
    </definitions>`;
    const decider = createDecider({ dmnXml: xml }).decider!;
    const out = decider.decide({ Day: '2026-12-10' }, { decision: 'When' });
    const called = engine.createEngine(engine.parseDmn(xml).model!).invoke('When', [ '2026-12-10' ]);
    expect(called.json).not.toBe('2026-12-11');
    expect(out).toMatchObject({ status: 'decided', result: { Next: called.json } });
    expect(out.why).toEqual(['"When" is a decision service: it ran as one call.', expect.stringMatching(/^Next is /)]);
    expect(decider.check([{ name: 'typed', inputs: { Day: '2026-12-10' }, expect: { Next: called.json } }])).toMatchObject({ passed: 1 });
    // describe says the type that decide gives: the type of the service
    expect(decider.info('When')!.results).toEqual([expect.objectContaining({ name: 'Next', type: 'dateTime', schema: expect.objectContaining({ pattern: expect.stringContaining('T') }) })]);
  });

  it('gives each result of a decision service with a structure type the type of its component (since 1.19)', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Typed" namespace="urn:typed">
      <itemDefinition name="tDay"><typeRef>date</typeRef></itemDefinition>
      <itemDefinition name="tWhen"><itemComponent name="Next"><typeRef>tDay</typeRef></itemComponent><itemComponent name="Count"><typeRef>number</typeRef></itemComponent></itemDefinition>
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_next" name="Next"><variable name="Next" typeRef="date"/>
        <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
        <literalExpression><text>Day + duration("P1D")</text></literalExpression></decision>
      <decision id="d_count" name="Count"><variable name="Count" typeRef="number"/><literalExpression><text>1</text></literalExpression></decision>
      <decisionService id="ds" name="When"><variable name="When" typeRef="tWhen"/>
        <outputDecision href="#d_next"/><outputDecision href="#d_count"/><inputData href="#in_day"/></decisionService>
    </definitions>`;
    const decider = createDecider({ dmnXml: xml }).decider!;
    const results = decider.info('When')!.results;
    expect(results.map((r) => [r.name, r.type])).toEqual([['Next', 'tDay'], ['Count', 'number']]);
    const called = engine.createEngine(engine.parseDmn(xml).model!).invoke('When', ['2026-12-10']);
    expect(called.json).toEqual({ Next: '2026-12-11', Count: 1 });
    expect(decider.decide({ Day: '2026-12-10' }, { decision: 'When' }).result).toEqual(called.json);
  });

  it('splits the result of a decision service whose type is a list: the outputs are in its one item (since 1.19)', () => {
    for (const types of [
      '<itemDefinition name="tRows" isCollection="true"><itemComponent name="A"><typeRef>number</typeRef></itemComponent><itemComponent name="B"><typeRef>number</typeRef></itemComponent></itemDefinition>',
      '<itemDefinition name="tRow"><itemComponent name="A"><typeRef>number</typeRef></itemComponent><itemComponent name="B"><typeRef>number</typeRef></itemComponent></itemDefinition><itemDefinition name="tRows" isCollection="true"><typeRef>tRow</typeRef></itemDefinition>',
    ]) {
      const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Rows" namespace="urn:rows">${types}
        <decision id="d_a" name="A"><variable name="A" typeRef="number"/><literalExpression><text>1</text></literalExpression></decision>
        <decision id="d_b" name="B"><variable name="B" typeRef="number"/><literalExpression><text>2</text></literalExpression></decision>
        <decisionService id="ds" name="Both"><variable name="Both" typeRef="tRows"/><outputDecision href="#d_a"/><outputDecision href="#d_b"/></decisionService>
      </definitions>`;
      expect(engine.createEngine(engine.parseDmn(xml).model!).invoke('Both', []).json).toEqual([{ A: 1, B: 2 }]);
      const decider = createDecider({ dmnXml: xml }).decider!;
      expect(decider.decide({}, { decision: 'Both' })).toMatchObject({ status: 'decided', result: { A: 1, B: 2 } });
      expect(decider.info('Both')!.results.map((r) => [r.name, r.type])).toEqual([['A', 'number'], ['B', 'number']]);
      expect(decider.check([{ name: 'rows', inputs: {}, expect: { A: 1, B: 2 } }])).toMatchObject({ passed: 1 });
    }
  });

  it('gives a result of a decision service the list flag and the fields of its component (since 1.19)', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Parts" namespace="urn:parts">
      <itemDefinition name="tBoth"><itemComponent name="A" isCollection="true"><typeRef>number</typeRef></itemComponent>
        <itemComponent name="B"><itemComponent name="x"><typeRef>number</typeRef></itemComponent></itemComponent></itemDefinition>
      <decision id="d_a" name="A"><variable name="A"/><literalExpression><text>[1, 2]</text></literalExpression></decision>
      <decision id="d_b" name="B"><variable name="B"/><literalExpression><text>{ x: 2 }</text></literalExpression></decision>
      <decisionService id="ds" name="Both"><variable name="Both" typeRef="tBoth"/><outputDecision href="#d_a"/><outputDecision href="#d_b"/></decisionService>
    </definitions>`;
    const decider = createDecider({ dmnXml: xml }).decider!;
    expect(decider.decide({}, { decision: 'Both' })).toMatchObject({ status: 'decided', result: { A: [1, 2], B: { x: 2 } } });
    const [a, b] = decider.info('Both')!.results;
    expect([a.type, a.schema]).toEqual(['number (a list)', { type: 'array', items: { type: 'number' } }]);
    expect(b.schema).toMatchObject({ type: 'object', properties: { x: { type: 'number' } } });
  });

  it('reads typed values for a decision service, such as a date, from JSON', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Dates" namespace="urn:dates">
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/></decision>
      <decision id="d_year" name="Year"><variable name="Year" typeRef="number"/>
        <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
        <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
        <literalExpression><text>Day.year + Base</text></literalExpression></decision>
      <decisionService id="ds" name="Next year"><variable name="Next year"/>
        <outputDecision href="#d_year"/><inputDecision href="#d_base"/><inputData href="#in_day"/></decisionService>
    </definitions>`;
    const service = createDecider({ dmnXml: xml }).decider!;
    const out = service.decide({ Day: '2026-12-09', Base: 1 });
    expect(out).toMatchObject({ status: 'decided', result: { Year: 2027 } });
    expect(out.problems).toBeUndefined();
    expect(service.decide({ Day: 'soon', Base: 1 }).status).not.toBe('decided');
  });

  it('calls a decision service with input data and input decisions of an imported model', () => {
    const other = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="o" name="Other" namespace="urn:other">
      <itemDefinition name="tAmount"><typeRef>number</typeRef><allowedValues><text>&gt;= 0</text></allowedValues></itemDefinition>
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="tAmount"/></decision>
      <decision id="d_answer" name="Answer"><variable name="Answer" typeRef="tAmount"/><literalExpression><text>42</text></literalExpression></decision>
    </definitions>`;
    const main = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Main" namespace="urn:main">
      <import name="other" namespace="urn:other" importType="https://www.omg.org/spec/DMN/20240513/MODEL/" locationURI="other.dmn"/>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredInput href="urn:other#in_day"/></informationRequirement>
        <informationRequirement><requiredDecision href="urn:other#d_base"/></informationRequirement>
        <literalExpression><text>other.Day.year + other.Base</text></literalExpression></decision>
      <decisionService id="ds" name="Next"><variable name="Next"/>
        <outputDecision href="#d_out"/><outputDecision href="urn:other#d_answer"/><inputDecision href="urn:other#d_base"/><inputData href="urn:other#in_day"/></decisionService>
      <decisionService id="ds_ask" name="Ask"><variable name="Ask"/><outputDecision href="urn:other#d_answer"/></decisionService>
    </definitions>`;
    const made = createDecider({ dmnXml: main, imports: [other] });
    expect(made.problems).toEqual([]);
    const service = made.decider!;
    expect(service.decisions.map((d) => d.name)).toEqual(['Next', 'Ask']);
    expect(service.decisions[0].inputs).toEqual([
      { name: 'other.Day', type: 'date', schema: expect.objectContaining({ type: 'string' }) },
      // a decision of an imported model: decide --decision cannot make it, so no fromDecision
      { name: 'other.Base', type: 'other.tAmount', schema: { type: 'number', minimum: 0 } },
    ]);
    const out = service.decide({ 'other.Day': '2026-12-09', 'other.Base': 1 }, { decision: 'Next' });
    expect(out).toMatchObject({ status: 'decided', result: { Out: 2027, 'other.Answer': 42 } });
    expect(out.problems).toBeUndefined();
    expect(out.why?.[0]).toMatch(/"other\.Base"/);
    expect(out.why?.some((line) => line.startsWith('other.Answer is 42.'))).toBe(true);
    expect(service.decide({ 'other.Day': '2026-12-09' }, { decision: 'Next' })).toMatchObject({ status: 'needs-input', needs: [{ name: 'other.Base' }] });
    // Spot (#212): the fixture has the import and a decision that the caller gives; an explicit null is a value
    const parsedMain = engine.parseDmn(main).model!;
    expect(parsedMain.imports?.map((i) => i.namespace)).toEqual(['urn:other']);
    expect(parsedMain.drgElements.find((e) => e.name === 'Next')).toMatchObject({ kind: 'decisionService', inputDecisions: ['urn:other#d_base'] });
    expect(service.decide({ 'other.Day': '2026-12-09', 'other.Base': null }, { decision: 'Next' })).toMatchObject({ status: 'decided', result: { Out: null, 'other.Answer': 42 } });
    const gate = service.check([
      { name: 'given', inputs: { 'other.Day': '2026-12-09', 'other.Base': 1 }, expect: { Out: 2027, 'other.Answer': 42 } },
      { name: 'null', inputs: { 'other.Day': '2026-12-09', 'other.Base': null }, expect: { Out: null } },
    ]);
    expect(gate).toMatchObject({ passed: 2, failed: 0 });
    // a service whose output decision is one of the imported model
    expect(service.info('Ask')?.results).toEqual([{ name: 'other.Answer', type: 'other.tAmount', schema: { type: 'number', minimum: 0 } }]);
    const asked = service.decide({}, { decision: 'Ask', explain: 'full' });
    expect(asked).toMatchObject({ status: 'decided', result: { 'other.Answer': 42 } });
    expect(asked.why?.[0]).toMatch(/^other\.Answer is 42\./);
    expect(asked.trace?.decisions.map((t) => t.decision)).toEqual(['other.Answer']);
  });

  it('keeps both results of a service whose output decisions have the same name in two models', () => {
    // Spot (#212): the imported decision is also named "Out". Both values came back null, in either order.
    const other = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="o" name="Other" namespace="urn:other">
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/></decision>
      <decision id="d_answer" name="Out"><variable name="Out" typeRef="number"/><literalExpression><text>42</text></literalExpression></decision>
    </definitions>`;
    const mainWith = (outputs: string) => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Main" namespace="urn:main">
      <import name="other" namespace="urn:other" importType="https://www.omg.org/spec/DMN/20240513/MODEL/" locationURI="other.dmn"/>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredInput href="urn:other#in_day"/></informationRequirement>
        <informationRequirement><requiredDecision href="urn:other#d_base"/></informationRequirement>
        <literalExpression><text>other.Day.year + other.Base</text></literalExpression></decision>
      <decision id="d_use" name="Use"><variable name="Use" typeRef="number"/>
        <informationRequirement><requiredInput href="urn:other#in_day"/></informationRequirement>
        <knowledgeRequirement><requiredKnowledge href="#ds"/></knowledgeRequirement>
        <literalExpression><text>get value(Next(other.Day, 1), "other.Out")</text></literalExpression></decision>
      <decisionService id="ds" name="Next"><variable name="Next"/>
        ${outputs}<inputDecision href="urn:other#d_base"/><inputData href="urn:other#in_day"/></decisionService>
    </definitions>`;
    for (const outputs of ['<outputDecision href="#d_out"/><outputDecision href="urn:other#d_answer"/>', '<outputDecision href="urn:other#d_answer"/><outputDecision href="#d_out"/>']) {
      const made = createDecider({ dmnXml: mainWith(outputs), imports: [other] });
      expect(made.problems).toEqual([]);
      const service = made.decider!;
      expect(service.info('Next')!.results.map((r) => r.name).sort()).toEqual(['Out', 'other.Out']);
      const out = service.decide({ 'other.Day': '2026-12-09', 'other.Base': 1 }, { decision: 'Next' });
      expect(out).toMatchObject({ status: 'decided', result: { Out: 2027, 'other.Out': 42 } });
      expect(service.check([{ name: 'both', inputs: { 'other.Day': '2026-12-09', 'other.Base': 1 }, expect: { Out: 2027, 'other.Out': 42 } }])).toMatchObject({ passed: 1, failed: 0 });
      // in FEEL the value of the imported decision has the name with the import name
      expect(service.decide({ 'other.Day': '2026-12-09' }, { decision: 'Use' })).toMatchObject({ status: 'decided', result: { Use: 42 } });
    }
  });

  it('gives the decisions of an imported model in the reasons', () => {
    const quote = createDecider({ dmnXml: example('quote-with-rates.dmn'), imports: [example('rates.dmn')] }).decider!;
    const inputs = { Order: { amount: 100, express: false }, 'rates.Customer': { name: 'Bo', region: 'North', 'loyalty years': 1 } };
    const brief = quote.decide(inputs, { decision: 'Price' });
    expect(brief.why?.join(' ')).toMatch(/rates\.Base rate is 0\.05/);
    const full = quote.decide(inputs, { decision: 'Price', explain: 'full' });
    const rate = full.trace?.decisions.find((t) => t.decision === 'rates.Base rate');
    expect(rate).toBeDefined();
    expect(rate).toMatchObject({ value: 0.05, rules: [1] });
    expect(rate?.notes?.join(' ')).toMatch(/Short routes/);
    expect(full.trace?.decisions.map((t) => t.decision)).toEqual(expect.arrayContaining(['Price', 'Discount', 'rates.Base rate']));
  });

  it('runs test cases with the rule of the workbench', () => {
    const out = loan.check(loanCases());
    expect(out).toMatchObject({ total: 8, passed: 7, failed: 1 });
    expect(out.cases.find((c) => !c.pass)).toMatchObject({ name: 'Score at limit 620', mismatches: [{ decision: 'Pre-approval', expected: 'Referred', actual: 'Approved' }] });
  });
});

describe('the APM package', () => {
  it('has a name from the file name', () => {
    expect(packageNameFor('/x/PSD2 SCA exemptions.dmn')).toBe('psd2-sca-exemptions');
    expect(packageNameFor('Ærø_løn.dmn')).toBe('aero-lon');
    expect(packageNameFor('Prisberegning æøå.dmn')).toBe('prisberegning-aeoa');
    expect(packageNameFor('über-größe.dmn')).toBe('uber-grosse');
    expect(packageNameFor('定价.dmn')).toBe('decision');
    expect(packageNameFor('---.dmn')).toBe('decision');
  });

  it('writes the skill, the instructions and apm.yml; the script decides, describes and checks', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-psd2-')), 'pkg');
    const result = await buildDecisionPackage({ dmnPath: psd2Path, outDir: dir, decideJs });
    expect(result).toMatchObject({ ok: true, problems: [], name: 'psd2-sca-exemptions', version: '1.0.0', decisions: ['SCA check'], tests: { total: 139, passed: 139, failed: 0 } });
    const skill = 'psd2-sca-exemptions';
    expect(files(dir).map((f) => relative(dir, f).split('\\').join('/')).sort()).toEqual([
      '.apm/instructions/psd2-sca-exemptions.instructions.md',
      '.apm/skills/psd2-sca-exemptions/SKILL.md',
      '.apm/skills/psd2-sca-exemptions/assets/manifest.json',
      '.apm/skills/psd2-sca-exemptions/assets/psd2-sca-exemptions.dmn',
      '.apm/skills/psd2-sca-exemptions/assets/tests.json',
      '.apm/skills/psd2-sca-exemptions/references/decisions.md',
      '.apm/skills/psd2-sca-exemptions/scripts/decide.mjs',
      'README.md',
      'apm.yml',
    ]);
    const skillMd = readFileSync(join(dir, '.apm/skills', skill, 'SKILL.md'), 'utf8');
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skillMd);
    expect(front?.[1]).toBe(skill);
    expect(JSON.parse(front![2]).length).toBeLessThanOrEqual(1024);
    expect(JSON.parse(front![2])).toMatch(/Must the payment service provider apply strong customer authentication\?/);
    expect(readFileSync(join(dir, '.apm/instructions', `${skill}.instructions.md`), 'utf8')).toMatch(/applyTo: "\*\*"[\s\S]*use the skill "psd2-sca-exemptions"\. It answers "Must the payment service provider apply strong customer authentication\?/);
    expect(skillMd).not.toMatch(/\?\./);
    expect(skillMd).toMatch(/`example\.inputs` is a full set of inputs/);
    expect(skillMd).toMatch(/There is no result\. Correct the inputs and run again, or tell the user what the problem is\. Do not make a result yourself\./);
    expect(skillMd).toMatch(/When you do not know a value, leave it out: the script then answers `needs-input`, and you ask the user\. Never give `null` for a value that is not known/);
    // one decision: no word about one file for all the decisions
    expect(skillMd).not.toMatch(/One file can have the inputs of all the decisions/);
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toBe('name: psd2-sca-exemptions\nversion: 1.0.0\ndescription: A worked example for DMN Workbench.\n');
    // no character that a reader cannot see: apm warns about them
    expect(readFileSync(join(dir, '.apm/skills', skill, 'scripts/decide.mjs'), 'utf8')).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFEFF\u200B-\u200F]/);

    expect(script(dir, skill, ['--version']).out).toMatch(/^psd2-sca-exemptions 1\.0\.0: model "PSD2: exemptions from strong customer authentication" \(sha256 [0-9a-f]{12}\)/);
    expect(script(dir, skill, ['check'])).toMatchObject({ code: 0 });
    expect(script(dir, skill, ['check']).json()).toEqual({ total: 139, passed: 139, failed: 0, skipped: 0, cases: [] });
    const list = script(dir, skill, ['describe']).json();
    expect(list.decisions.map((d: { name: string }) => d.name)).toEqual(['SCA check']);
    const one = script(dir, skill, ['describe', 'SCA check']).json();
    expect(Object.keys(one.inputSchema.properties)).toEqual(['Request', 'Since last SCA', 'Account view', 'Provider', 'Risk indicators found']);
    const inputs = join(dir, 'inputs.json');
    writeFileSync(inputs, JSON.stringify(one.example.inputs));
    const decided = script(dir, skill, ['decide', inputs, '--record', join(dir, 'records.jsonl')]);
    expect(decided.code).toBe(0);
    expect(decided.json()).toMatchObject({ status: 'decided', result: { 'Strong customer authentication': 'Not required' } });
    // standard input, a list of cases, and JSON text
    const two = script(dir, skill, ['decide', '-', '--explain', 'none'], JSON.stringify([one.example.inputs, {}])).json();
    expect(two.map((o: { status: string }) => o.status)).toEqual(['decided', 'needs-input']);
    expect(script(dir, skill, ['decide', '{}']).code).toBe(4);
    expect(script(dir, skill, ['decide', '{"Request": ']).code).toBe(2);
    expect(script(dir, skill, ['decide', inputs, '--explain', 'some']).code).toBe(2);
    // a wrong command line: exit code 2 and a message on standard error, never a stack trace
    const none = script(dir, skill, []);
    expect([none.code, none.out, none.err]).toEqual([2, '', expect.stringMatching(/^Give a command\.\n\nUsage:/)]);
    expect(script(dir, skill, ['decide', inputs, '--explain', 'none', '--explain', 'full']).err).toMatch(/^Give --explain one time\./);
    expect(script(dir, skill, ['decide', dir])).toMatchObject({ code: 2, err: expect.stringMatching(/are a folder/) });
    expect(script(dir, skill, ['decide', '5']).err).toMatch(/^The inputs "5" are not a file, and not JSON text that starts with \{/);
    writeFileSync(join(dir, 'five.json'), '5');
    expect(script(dir, skill, ['decide', join(dir, 'five.json')])).toMatchObject({ code: 2, err: expect.stringMatching(/^The inputs must be a JSON object \(one case\) or a list of cases, not 5\./) });
    // the record: one line, with the hash of the model
    const manifest = JSON.parse(readFileSync(join(dir, '.apm/skills', skill, 'assets/manifest.json'), 'utf8'));
    const records = readFileSync(join(dir, 'records.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ type: 'dmn-decision-record', recordVersion: 1, package: { name: skill, version: '1.0.0' }, model: { sha256: manifest.model.sha256 }, decision: 'SCA check', status: 'decided', inputs: one.example.inputs });
    // the record keeps the reason, also when the output has none
    const quiet = script(dir, skill, ['decide', inputs, '--explain', 'none', '--record', join(dir, 'quiet.jsonl')]);
    expect(quiet.json().why).toBeUndefined();
    expect(JSON.parse(readFileSync(join(dir, 'quiet.jsonl'), 'utf8')).why).toEqual(decided.json().why);
    // a file in UTF-16 (Windows PowerShell 5.1 writes it with ">" and Out-File)
    const utf16 = join(dir, 'utf16.json');
    writeFileSync(utf16, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(JSON.stringify(one.example.inputs), 'utf16le')]));
    expect(script(dir, skill, ['decide', utf16, '--explain', 'none']).json()).toMatchObject({ status: 'decided' });
    // a wrong time is a wrong command line, as for check
    expect(script(dir, skill, ['decide', inputs, '--now', 'yesterday']).code).toBe(2);
  }, 60_000);

  it('accepts Windows line ends, and refuses a changed model', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-loan-')), 'pkg');
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs })).ok).toBe(true);
    const model = join(dir, '.apm/skills/loan-pre-approval/assets/loan-pre-approval.dmn');
    writeFileSync(model, readFileSync(model, 'utf8').replace(/\n/g, '\r\n'));
    expect(script(dir, 'loan-pre-approval', ['decide', JSON.stringify(LOAN_INPUTS), '--explain', 'none']).json().result).toEqual({ 'Pre-approval': 'Approved' });
    writeFileSync(model, readFileSync(model, 'utf8').replace('"High"', '"Higher"'));
    const changed = script(dir, 'loan-pre-approval', ['decide', JSON.stringify(LOAN_INPUTS)]);
    expect(changed.code).toBe(3);
    expect(changed.err).toMatch(/is not the file that was built/);
    expect(changed.out).toBe('');
    // a manifest that is not JSON: a changed package, not a crash
    writeFileSync(join(dir, '.apm/skills/loan-pre-approval/assets/manifest.json'), '{');
    const broken = script(dir, 'loan-pre-approval', ['describe']);
    expect(broken.code).toBe(3);
    expect(broken.err).toMatch(/manifest\.json is not valid JSON/);
  }, 60_000);

  it('gives the same bytes for the same model, and keeps the version and a README of the user', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-same-')), 'pkg');
    const build = () => buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs });
    await build();
    const first = files(dir).map((f) => readFileSync(f, 'utf8'));
    await build();
    expect(files(dir).map((f) => readFileSync(f, 'utf8'))).toEqual(first);
    writeFileSync(join(dir, 'apm.yml'), 'name: loan-pre-approval\nversion: 2.3.0\ndescription: Ours.\nauthor: Team\n');
    writeFileSync(join(dir, 'README.md'), '# Our own text\n');
    const again = await build();
    expect(again).toMatchObject({ ok: true, version: '2.3.0' });
    expect(again.problems).toEqual([expect.objectContaining({ severity: 'warning', path: 'README.md' })]);
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toContain('author: Team');
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('# Our own text\n');
    expect(JSON.parse(readFileSync(join(dir, '.apm/skills/loan-pre-approval/assets/manifest.json'), 'utf8')).package.version).toBe('2.3.0');
    await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs, version: '2.4.0' });
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toMatch(/version: 2\.4\.0[\s\S]*author: Team/);
    // a README.md that a build before 1.18 wrote (the package was dmn-wizard) is written again
    writeFileSync(join(dir, 'README.md'), '<!-- Written by dmn-wizard. It is written again at each build, unless you remove this line. -->\n# Old\n');
    expect((await build()).problems).toEqual([]);
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toMatch(/^<!-- Written by @trohde\/dmn\. [^\n]*-->\n# loan-pre-approval\n/);
  }, 60_000);

  it('refuses failing test cases, a wrong name and a wrong version', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-refuse-'));
    const failing = await buildDecisionPackage({ dmnPath: loanPath, outDir: join(dir, 'a'), decideJs });
    expect(failing.ok).toBe(false);
    expect(failing.problems[0].message).toMatch(/1 of 8 test cases fail: "Score at limit 620" \(Pre-approval: expected "Referred", got "Approved"\)/);
    expect(existsSync(join(dir, 'a'))).toBe(false);
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: join(dir, 'b'), name: 'Loan Check', decideJs })).problems[0].path).toBe('name');
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: join(dir, 'c'), version: 'one', tests: false, decideJs })).problems[0].path).toBe('version');
  });

  it('can make the folder of the model the package, and keeps its README', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-here-'));
    copyFileSync(loanPath, join(dir, 'loan.dmn'));
    writeFileSync(join(dir, 'README.md'), '# The loan model\n');
    const result = await buildDecisionPackage({ dmnPath: join(dir, 'loan.dmn'), outDir: dir, tests: false, decideJs });
    expect(result).toMatchObject({ ok: true, name: 'loan' });
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('# The loan model\n');
    expect(script(dir, 'loan', ['decide', JSON.stringify(LOAN_INPUTS), '--explain', 'none']).json().result).toEqual({ 'Pre-approval': 'Approved' });
  });

  it('copies the imported models into the skill', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-imports-')), 'pkg');
    const result = await buildDecisionPackage({ dmnPath: placementPath, outDir: dir, decideJs });
    expect(result).toMatchObject({ ok: true, decisions: ['Placement recommendation'], tests: { failed: 0 } });
    const manifest = JSON.parse(readFileSync(join(dir, '.apm/skills/workload-placement/assets/manifest.json'), 'utf8'));
    expect(manifest.imports.map((i: { file: string }) => i.file).sort()).toEqual(['imports/component-eligibility.dmn', 'imports/placement-planning.dmn', 'imports/placement-types.dmn', 'imports/platform-catalogue.dmn', 'imports/recovery-policy.dmn']);
    expect(script(dir, 'workload-placement', ['check']).json()).toMatchObject({ failed: 0 });
    // the record names the hash of each imported model too: a change of an import alone changes the record
    const cases = JSON.parse(readFileSync(join(dir, '.apm/skills/workload-placement/assets/tests.json'), 'utf8'));
    expect(script(dir, 'workload-placement', ['decide', JSON.stringify(cases[0].inputs), '--explain', 'none', '--record', join(dir, 'r.jsonl')]).code).toBe(0);
    const record = JSON.parse(readFileSync(join(dir, 'r.jsonl'), 'utf8'));
    expect(record.model.sha256).toBe(manifest.model.sha256);
    expect(record.model.imports.map((i: { sha256: string }) => i.sha256)).toEqual(manifest.imports.map((i: { sha256: string }) => i.sha256));
    // the name of each imported model, also of a model with types only
    expect(manifest.imports.map((i: { name?: string }) => i.name).sort()).toEqual(['Component eligibility', 'Placement planning', 'Placement types', 'Platform catalogue', 'Recovery policy']);
    expect(record.model.imports[0]).toEqual({ name: manifest.imports[0].name, namespace: manifest.imports[0].namespace, sha256: manifest.imports[0].sha256 });
  }, 60_000);

  it('runs the test cases with one test clock: the test file, the build gate and the check of the package', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-clock-'));
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Clock" namespace="urn:clock">
      <decision id="d_year" name="Year"><variable name="Year" typeRef="number"/><literalExpression><text>now().year</text></literalExpression></decision>
    </definitions>`;
    writeFileSync(join(dir, 'clock.dmn'), xml);
    writeFileSync(join(dir, 'clock.tests.yaml'), 'now: 2025-06-15T12:00:00Z\ncases:\n  - name: Year of the clock\n    inputs: {}\n    expect: { Year: 2025 }\n');
    expect(readTestCases(readFileSync(join(dir, 'clock.tests.yaml'), 'utf8')).now).toBe('2025-06-15T12:00:00Z');
    expect(readTestCases('now: soon\ncases: []\n').error).toBe('The test file is not in the right form: "now" must be a date and time as ISO text with a time zone offset, for example 2026-12-09T10:00:00Z (UTC) or 2026-12-09T10:00:00+01:00, not "soon".');
    // dmn-wizard test: the clock of the file; --now wins
    expect(testModel({ dmnPath: join(dir, 'clock.dmn') })).toMatchObject({ ok: true, now: '2025-06-15T12:00:00Z' });
    expect(testModel({ dmnPath: join(dir, 'clock.dmn'), now: '2024-01-01T00:00:00Z' }).ok).toBe(false);
    // the build gate runs with the same clock, and the package keeps it for check
    const built = await buildDecisionPackage({ dmnPath: join(dir, 'clock.dmn'), outDir: join(dir, 'pkg'), decideJs });
    expect(built).toMatchObject({ ok: true, tests: { passed: 1, failed: 0 } });
    const manifest = JSON.parse(readFileSync(join(dir, 'pkg/.apm/skills/clock/assets/manifest.json'), 'utf8'));
    expect(manifest.tests).toMatchObject({ count: 1, now: '2025-06-15T12:00:00Z' });
    expect(script(join(dir, 'pkg'), 'clock', ['check']).json()).toMatchObject({ passed: 1, failed: 0, now: '2025-06-15T12:00:00Z' });
    const later = script(join(dir, 'pkg'), 'clock', ['check', '--now', '2030-01-01T00:00:00Z']);
    expect([later.code, later.json().failed]).toEqual([1, 1]);
    expect(script(join(dir, 'pkg'), 'clock', ['check', '--now', 'soon']).code).toBe(2);
    expect(script(join(dir, 'pkg'), 'clock', ['check', 'extra']).code).toBe(2);
    // a decision is not pinned: decide uses the time of the call
    expect([new Date().getUTCFullYear(), new Date().getFullYear()]).toContain(script(join(dir, 'pkg'), 'clock', ['decide', '{}', '--explain', 'none']).json().result.Year);
    // --now of the build wins over the test file
    const wrong = await buildDecisionPackage({ dmnPath: join(dir, 'clock.dmn'), outDir: join(dir, 'pkg2'), now: '2031-01-01T00:00:00Z', decideJs });
    expect(wrong.ok).toBe(false);
    expect((await buildDecisionPackage({ dmnPath: join(dir, 'clock.dmn'), outDir: join(dir, 'pkg3'), now: 'soon', decideJs })).problems[0].path).toBe('now');
    // with no test time, the build does not keep its own time (the same model gives the same bytes), and warns
    const year = new Date().getUTCFullYear();
    writeFileSync(join(dir, 'clock.tests.yaml'), `cases:\n  - name: This year\n    inputs: {}\n    expect: { Year: ${year} }\n`);
    const plain = await buildDecisionPackage({ dmnPath: join(dir, 'clock.dmn'), outDir: join(dir, 'pkg4'), decideJs });
    expect(plain.ok).toBe(true);
    expect(plain.problems).toContainEqual(expect.objectContaining({ severity: 'warning', path: 'now', message: expect.stringMatching(/uses now\(\) or today\(\), and the test file has no "now"/) }));
    expect(JSON.parse(readFileSync(join(dir, 'pkg4/.apm/skills/clock/assets/manifest.json'), 'utf8')).tests.now).toBeUndefined();
    // a model that does not read the clock gets no warning
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: join(dir, 'loan'), tests: false, decideJs })).problems.filter((p) => p.path === 'now')).toEqual([]);
  }, 60_000);

  it('refuses a test file with a case that is not a case', () => {
    expect(readTestCases('cases:\n  - definitely-not-a-test-case\n')).toEqual({ cases: [], error: 'The test file is not in the right form: case 1 must have a name, inputs and expected values.' });
    expect(readTestCases('cases:\n  - name: A\n    inputs: {}\n    expect: {}\n').cases).toHaveLength(1);
    // a list of cases with no "cases:" at the top is not "no cases"
    expect(readTestCases('- name: A\n  inputs: {}\n  expect: { Answer: 99 }\n')).toEqual({ cases: [], error: 'The test file must start with "cases:".' });
    expect(readTestCases('just text\n').error).toBe('The test file must start with "cases:".');
    expect(readTestCases('')).toEqual({ cases: [] });
  });

  it('gives two imported files with the same name two names, for any extension', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-same-name-')), 'pkg');
    const rates = example('rates.dmn');
    const result = await buildDecisionPackage({ dmnPath: here('../examples/quote-with-rates.dmn'), outDir: dir, tests: false, decideJs, imports: [{ path: '/a/rates.xml', text: rates }, { path: '/b/rates.xml', text: rates }, { path: '/c/rates.xml', text: rates }] });
    expect(result.ok).toBe(true);
    const manifest = JSON.parse(readFileSync(join(dir, '.apm/skills/quote-with-rates/assets/manifest.json'), 'utf8'));
    expect(manifest.imports.map((i: { file: string }) => i.file)).toEqual(['imports/rates.xml', 'imports/rates-2.xml', 'imports/rates-3.xml']);
  });

  it('writes hidden characters of the script as escapes that mean the same', () => {
    const js = 'const a = "x\u0001y", b = /^\uFEFF/, c = `\u200B`;';
    const safe = visibleScript(js);
    expect(safe).toBe('const a = "x\\u0001y", b = /^\\uFEFF/, c = `\\u200B`;');
    // eslint-disable-next-line no-new-func
    const run = (code: string) => new Function(`${code} return [a, b.source, c];`)();
    expect(run(safe)).toEqual([run(js)[0], '^\\uFEFF', '\u200B']);
  });
});

describe('the command', () => {
  const run = async (...argv: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };

  it('gives as the example of a decision a test case of that decision', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-example-'));
    copyFileSync(loanPath, join(dir, 'loan.dmn'));
    const tests = join(dir, 'loan.tests.yaml');
    writeFileSync(tests, [
      'model: loan.dmn',
      'cases:',
      '  - name: Only the pre-approval',
      '    inputs:',
      `      Loan request: ${JSON.stringify(LOAN_INPUTS['Loan request'])}`,
      `      Applicant: ${JSON.stringify(LOAN_INPUTS.Applicant)}`,
      '    expect: { Pre-approval: Approved }',
      '  - name: The risk',
      '    inputs:',
      `      Loan request: ${JSON.stringify(LOAN_INPUTS['Loan request'])}`,
      `      Applicant: ${JSON.stringify({ ...LOAN_INPUTS.Applicant, 'credit score': 760 })}`,
      '    expect: { Credit risk category: Low }',
      '',
    ].join('\n'));
    const out = join(dir, 'pkg');
    expect(await buildDecisionPackage({ dmnPath: join(dir, 'loan.dmn'), outDir: out, tests, decisions: ['Pre-approval', 'Credit risk category'], decideJs })).toMatchObject({ ok: true, tests: { failed: 0 } });
    expect(script(out, 'loan', ['describe', 'Credit risk category']).json().example.name).toBe('The risk');
    expect(script(out, 'loan', ['describe', 'Pre-approval']).json().example.name).toBe('Only the pre-approval');
    expect(readFileSync(join(out, '.apm/skills/loan/SKILL.md'), 'utf8')).toMatch(/One file can have the inputs of all the decisions: a decision does not use an input that it does not need, and `problems` says so\./);
  });

  it('says how to get the value of an input decision of a service, and makes an example for it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-service-'));
    writeFileSync(join(dir, 'pricing.dmn'), SERVICE_DMN);
    writeFileSync(join(dir, 'pricing.tests.yaml'), ['cases:', '  - name: Gold customer', '    inputs:', '      Amount: 100', '      Rate: 1.5', '      Customer: { name: Ann, years: 7, tier: Gold }', '    expect: { Price: 240 }', ''].join('\n'));
    const out = join(dir, 'pkg');
    expect(await buildDecisionPackage({ dmnPath: join(dir, 'pricing.dmn'), outDir: out, decideJs })).toMatchObject({ ok: true, decisions: ['Price service'], tests: { failed: 0 } });
    const info = script(out, 'pricing', ['describe', 'Price service']).json();
    expect(info.inputs.find((i: { name: string }) => i.name === 'Total').fromDecision).toEqual({ name: 'Total', inputs: ['Amount', 'Rate'] });
    // the test case gives Amount and Rate: the script makes Total from them
    expect(info.example).toMatchObject({ name: 'Gold customer', inputs: { Customer: { name: 'Ann', years: 7, tier: 'Gold' }, Total: 300 }, note: expect.stringMatching(/"Total"/) });
    expect(script(out, 'pricing', ['decide', JSON.stringify(info.example.inputs), '--explain', 'none']).json().result).toEqual({ Price: 240 });
    // the inputs of the input decision, given to the service: the script says to make the decision first
    const wrong = script(out, 'pricing', ['decide', JSON.stringify({ Customer: info.example.inputs.Customer, Amount: 100, Rate: 1.5 })]);
    expect(wrong.code).toBe(4);
    expect(wrong.json().needs).toMatchObject([{ name: 'Total', fromDecision: { name: 'Total' } }]);
    expect(wrong.json().problems[0]).toMatch(/"Amount" is not a parameter of "Price service": it is not used\. It is an input of "Total": make that decision first with decide --decision "Total"/);
    const skillMd = readFileSync(join(out, '.apm/skills/pricing/SKILL.md'), 'utf8');
    expect(skillMd).toMatch(/"Total" is the value of the decision "Total": make it first with `--decision "Total"` \(inputs "Amount" and "Rate"\), or give the value that the user gives\./);
    expect(skillMd).toMatch(/This model does not read the clock\./);
  });

  it('writes a SKILL.md and a README that fit the package: no tests, no inputs, the clock, the command that builds it again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-texts-'));
    const fleet = join(dir, 'fleet');
    expect(await buildDecisionPackage({ dmnPath: fleetPath, outDir: fleet, tests: false, decideJs })).toMatchObject({ ok: true });
    const skillMd = readFileSync(join(fleet, '.apm/skills/fleet-insurance/SKILL.md'), 'utf8');
    expect(skillMd).not.toMatch(/`example\.inputs`/);
    expect(skillMd).toMatch(/\*\*Excess options\*\* \(decision\)[^\n]*Inputs: none\./);
    // a model that reads the clock
    const clock = join(dir, 'clock.dmn');
    writeFileSync(clock, readFileSync(loanPath, 'utf8').replace(/(<decision [^>]*name="Affordability"[\s\S]*?<text>)/, '$1today() >= date("2000-01-01") and '));
    const clocked = await buildDecisionPackage({ dmnPath: clock, outDir: join(dir, 'clocked'), tests: false, decideJs });
    expect(clocked.ok).toBe(true);
    expect(readFileSync(join(dir, 'clocked/.apm/skills/clock/SKILL.md'), 'utf8')).toMatch(/This model reads the clock: without `--now` it uses the time of the call/);
    const readme = readFileSync(join(fleet, 'README.md'), 'utf8');
    expect(readme).toMatch(/in this folder, run `npx @trohde\/dmn build [^`]*fleet-insurance\.dmn --target apm --out \. --no-tests`/);
    expect(readme).toMatch(/decide\.mjs decide inputs\.json --decision "Quote summary"/);
    // a package with one decision: "the decision"
    const loan = join(dir, 'loan');
    await buildDecisionPackage({ dmnPath: loanPath, outDir: loan, tests: false, name: 'loan-check', decisions: ['Pre-approval'], decideJs });
    const loanReadme = readFileSync(join(loan, 'README.md'), 'utf8');
    expect(loanReadme).toMatch(/the decision "Pre-approval" of the DMN model/);
    expect(loanReadme).toMatch(/--target apm --out \. --name loan-check --decision "Pre-approval" --no-tests`/);
  });

  it('removes the skill of the same model when the package gets another name, and keeps a skill of another model', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-rename-')), 'pkg');
    await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs });
    await buildDecisionPackage({ dmnPath: fleetPath, outDir: dir, tests: false, name: 'fleet', decideJs });
    const renamed = await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, name: 'loan-check', decideJs });
    expect(renamed.problems).toEqual([expect.objectContaining({ severity: 'warning', path: 'name', message: expect.stringMatching(/The skill "loan-pre-approval" of the same model and decisions was removed/) })]);
    expect(readdirSync(join(dir, '.apm/skills')).sort()).toEqual(['fleet', 'loan-check']);
    // another model in the same namespace stays
    const twin = join(mkdtempSync(join(tmpdir(), 'dmn-twin-')), 'twin.dmn');
    writeFileSync(twin, readFileSync(loanPath, 'utf8').replace(/name="Loan pre-approval"/, 'name="Loan twin"'));
    expect((await buildDecisionPackage({ dmnPath: twin, outDir: dir, tests: false, decideJs })).problems).toEqual([]);
    expect(readdirSync(join(dir, '.apm/skills')).sort()).toEqual(['fleet', 'loan-check', 'twin']);
    rmSync(join(dir, '.apm/skills/twin'), { recursive: true });
    rmSync(join(dir, '.apm/instructions/twin.instructions.md'));
    expect(readdirSync(join(dir, '.apm/instructions')).sort()).toEqual(['fleet.instructions.md', 'loan-check.instructions.md']);
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toMatch(/^name: loan-check$/m);
    // the same model with other decisions under another name: both skills stay (Spot's case)
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, name: 'loan-risk', decisions: ['Credit risk category'], decideJs })).problems).toEqual([]);
    expect(readdirSync(join(dir, '.apm/skills')).sort()).toEqual(['fleet', 'loan-check', 'loan-risk']);
  });

  it('stops before it removes a file that it did not write in the skill folder, and writes nothing to a read-only file', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-records-')), 'pkg');
    await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs });
    const record = join(dir, '.apm/skills/loan-pre-approval/decisions.jsonl');
    writeFileSync(record, '{"type":"dmn-decision-record"}\n');
    const again = await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, version: '2.0.0', decideJs });
    expect(again).toMatchObject({ ok: false, problems: [{ severity: 'error', path: 'skill', message: expect.stringMatching(/has files that the build did not write: decisions\.jsonl\. The build replaces this folder\. Move them out of it/) }] });
    expect(readFileSync(record, 'utf8')).toBe('{"type":"dmn-decision-record"}\n');
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toMatch(/^version: 1\.0\.0$/m);
    rmSync(record);
    // a file as the package folder
    const file = join(dirname(dir), 'afile.txt');
    writeFileSync(file, 'x');
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: file, tests: false, decideJs })).problems[0]).toMatchObject({ path: 'out', message: expect.stringMatching(/is a file/) });
  });

  it('checks a kept apm.yml: a map with a name and a version, a semantic version, words that YAML reads as null', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-yml-')), 'pkg');
    await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, description: 'null', decideJs });
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toMatch(/^description: "null"$/m);
    writeFileSync(join(dir, 'apm.yml'), '- a\n- b\n');
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs })).problems[0]).toMatchObject({ path: 'apm.yml', message: expect.stringMatching(/must be a YAML map/) });
    writeFileSync(join(dir, 'apm.yml'), 'name: x\nversion: 1.0\n');
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs })).problems[0].message).toMatch(/^The version 1\.0 in .*apm\.yml is not a semantic version/);
    writeFileSync(join(dir, 'apm.yml'), 'name: x\n');
    const kept = await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, decideJs });
    expect(kept.ok).toBe(true);
    expect(readFileSync(join(dir, 'apm.yml'), 'utf8')).toMatch(/^version: 1\.0\.0$/m);
    expect((await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, version: '01.2.3', decideJs })).problems[0]).toMatchObject({ path: 'version' });
    const long = await buildDecisionPackage({ dmnPath: loanPath, outDir: dir, tests: false, description: 'x'.repeat(301), decideJs });
    expect(long.problems).toContainEqual(expect.objectContaining({ path: 'description', message: expect.stringMatching(/more than 300 characters/) }));
  });

  it('builds an APM package, and refuses options of the wizard', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-cli-')), 'pkg');
    const ok = await run('build', loanPath, '--target', 'apm', '--out', dir, '--no-tests', '--name', 'loan-check', '--package-version', '1.2.0', '--decision', 'Pre-approval', '--decision', 'Credit risk category', '--json');
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.out)).toMatchObject({ ok: true, target: 'apm', name: 'loan-check', packageVersion: '1.2.0', decisions: ['Pre-approval', 'Credit risk category'] });
    expect(script(dir, 'loan-check', ['describe']).json().decisions).toHaveLength(2);
    expect((await run('build', loanPath, '--target', 'apm', '--out', dir, '--scripts', 'external')).err).toMatch(/--scripts is not for --target apm/);
    expect((await run('build', loanPath, '--name', 'x')).err).toMatch(/--name is only for --target apm, --target js, --target batch, --target python and --target excel/);
    expect((await run('build', loanPath, '--now', '2026-01-01T00:00:00Z')).err).toMatch(/--now is only for "test", --target apm, --target js, --target batch, --target python and --target excel/);
    expect((await run('build', loanPath, '--target', 'apm', '--out', join(dir, '..', 'clock'), '--no-tests', '--now', '2026-01-01T00:00:00Z')).code).toBe(0);
    expect((await run('check', loanPath, '--target', 'apm')).code).toBe(2);
    expect((await run('build', loanPath, '--target', 'apm', '--tests', 'x.yaml', '--no-tests')).code).toBe(2);
    const failing = await run('build', loanPath, '--target', 'apm', '--out', join(dir, '..', 'other'));
    expect(failing.code).toBe(1);
    expect(failing.err).toMatch(/test cases fail/);
  }, 60_000);

  it('takes a sidecar and builds from its model', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'apm-sidecar-')), 'pkg');
    const ok = await run('build', here('../../../examples/aws-disaster-recovery/disaster-recovery-plan.wizard.yaml'), '--target', 'apm', '--out', dir);
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/Wrote the APM package disaster-recovery-plan 1\.0\.0 .*79 of 79 test cases pass/);
  }, 60_000);

  it('runs the test cases of a model, with a report for a CI system', async () => {
    const text = await run('test', loanPath);
    expect(text.code).toBe(1);
    expect(text.out).toMatch(/^PASS {2}Medium risk, can pay$/m);
    expect(text.out).toMatch(/FAIL {2}Score at limit 620\n {6}Pre-approval: expected "Referred", got "Approved"/);
    expect(text.out).toMatch(/7 of 8 test cases pass, 1 fail\.$/);
    const dir = mkdtempSync(join(tmpdir(), 'dmn-test-'));
    const junit = await run('test', psd2Path, '--reporter', 'junit', '--out', join(dir, 'report.xml'));
    expect(junit.code).toBe(0);
    const xml = readFileSync(join(dir, 'report.xml'), 'utf8');
    expect(xml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<testsuites name="dmn test" tests="139" failures="0"/);
    expect(xml.match(/<testcase /g)).toHaveLength(139);
    const json = await run('test', loanPath, '--json');
    expect(JSON.parse(json.out)).toMatchObject({ ok: false, total: 8, passed: 7, failed: 1 });
    expect((await run('test', loanPath, '--reporter', 'tap')).code).toBe(2);
    expect((await run('test', loanPath, '--target', 'apm')).code).toBe(2);
    expect((await run('test', here('../examples/travel-claim.dmn'))).err).toMatch(/There is no test file/);
    // a test file that cannot be read replaces the report of an earlier run with an error report
    copyFileSync(psd2Path, join(dir, 'm.dmn'));
    writeFileSync(join(dir, 'm.tests.yaml'), 'cases: [');
    const broken = await run('test', join(dir, 'm.dmn'), '--reporter', 'junit', '--out', join(dir, 'report.xml'));
    expect(broken.code).toBe(1);
    expect(broken.err).toMatch(/not valid YAML[\s\S]*The tests did not run\. Wrote the error to /);
    const error = readFileSync(join(dir, 'report.xml'), 'utf8');
    expect(error).toMatch(/<testsuites name="dmn test" tests="1" failures="0" errors="1"/);
    expect(error).toMatch(/<error message="The test file is not valid YAML/);
    expect(JSON.parse((await run('test', join(dir, 'm.dmn'), '--json')).out)).toMatchObject({ ok: false, problems: [{ path: 'tests' }] });
    await run('test', join(dir, 'm.dmn'), '--reporter', 'json', '--out', join(dir, 'report.json'));
    expect(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))).toMatchObject({ ok: false });
  });

  it('writes a failure into the JUnit report with the expected and the actual value', () => {
    const result = testModel({ dmnPath: loanPath });
    const xml = junitReport(result, 'loan-pre-approval.dmn');
    expect(xml).toContain('<testcase name="Score at limit 620" classname="loan-pre-approval.dmn" time="0">\n      <failure message="Pre-approval: expected &quot;Referred&quot;, got &quot;Approved&quot;" type="mismatch">');
  });
});

describe('the third black box test (1.17.5)', () => {
  const MODEL = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="bb" name="Black box" namespace="urn:bb">
    <itemDefinition name="tImpact"><typeRef>string</typeRef><allowedValues><text>"Low","High"</text></allowedValues></itemDefinition>
    <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
    <inputData id="in_div" name="Divisor"><variable name="Divisor" typeRef="number"/></inputData>
    <inputData id="in_items" name="Items"><variable name="Items" typeRef="Any"/></inputData>
    <inputData id="in_impact" name="Impact"><variable name="Impact" typeRef="tImpact"/></inputData>
    <inputData id="in_x" name="X"><variable name="X" typeRef="number"/></inputData>
    <decision id="d_limit" name="Limit"><variable name="Limit" typeRef="number"/>
      <informationRequirement><requiredInput href="#in_div"/></informationRequirement>
      <literalExpression><text>1000 / Divisor</text></literalExpression></decision>
    <decision id="d_band" name="Band"><variable name="Band" typeRef="string"/>
      <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
      <informationRequirement><requiredDecision href="#d_limit"/></informationRequirement>
      <literalExpression><text>if Amount &gt; Limit then "High" else "Low"</text></literalExpression></decision>
    <decision id="d_count" name="Doubled"><variable name="Doubled" typeRef="Any"/>
      <informationRequirement><requiredInput href="#in_items"/></informationRequirement>
      <literalExpression><text>for i in Items return i * 2</text></literalExpression></decision>
    <decision id="d_prio" name="Priority"><variable name="Priority" typeRef="string"/>
      <informationRequirement><requiredInput href="#in_impact"/></informationRequirement>
      <decisionTable hitPolicy="UNIQUE">
        <input label="Impact"><inputExpression typeRef="string"><text>Impact</text></inputExpression></input>
        <output name="Priority" typeRef="string"><defaultOutputEntry><text>"Review"</text></defaultOutputEntry></output>
        <rule><inputEntry><text>"High"</text></inputEntry><outputEntry><text>"P1"</text></outputEntry></rule>
      </decisionTable></decision>
    <decision id="d_today" name="Today"><variable name="Today" typeRef="string"/>
      <informationRequirement><requiredInput href="#in_x"/></informationRequirement>
      <literalExpression><text>string(today()) + " " + string(X)</text></literalExpression></decision>
    <decision id="d_small" name="Small"><variable name="Small" typeRef="number"/>
      <informationRequirement><requiredInput href="#in_x"/></informationRequirement>
      <literalExpression><text>X</text></literalExpression></decision>
  </definitions>`;
  const bb = () => createDecider({ dmnXml: MODEL }).decider!;

  it('gives today() the date at the offset of --now, not of the computer', () => {
    const d = bb();
    expect(d.decide({ X: 1 }, { decision: 'Today', now: '2026-12-09T23:30:00Z' }).result).toEqual({ Today: '2026-12-09 1' });
    expect(d.decide({ X: 1 }, { decision: 'Today', now: '2026-12-10T00:30:00+01:00' }).result).toEqual({ Today: '2026-12-10 1' });
    expect(d.decide({ X: 1 }, { decision: 'Today', now: '2026-12-09T23:30:00' }).problems?.[0]).toMatch(/has no time zone offset/);
    expect(d.decide({ X: 1 }, { decision: 'Today', now: '2026-02-30T10:00:00Z' }).problems?.[0]).toMatch(/is not a real date and time/);
    expect(d.check([{ name: 'late', inputs: { X: 1 }, expect: { Today: '2026-12-10 1' } }], '2026-12-09T23:30:00Z').failed).toBe(1);
    expect(d.check([{ name: 'late', inputs: { X: 1 }, expect: { Today: '2026-12-09 1' } }], '2026-12-09T23:30:00Z').passed).toBe(1);
  });

  it('gives an error, with no result, for a fault while the model runs', () => {
    const d = bb();
    expect(d.decide({ Amount: 5000, Divisor: 2 }, { decision: 'Band' })).toMatchObject({ status: 'decided', result: { Band: 'High' } });
    const zero = d.decide({ Amount: 5000, Divisor: 0 }, { decision: 'Band' });
    expect(zero).toMatchObject({ status: 'error', problems: expect.arrayContaining([expect.stringMatching(/Division by zero/)]) });
    expect(zero.result).toBeUndefined();
    expect(zero.why).toBeUndefined();
    expect(d.decide({ Items: null }, { decision: 'Doubled' })).toMatchObject({ status: 'error', problems: [expect.stringMatching(/the list is null/)] });
    // a value that is not allowed: no result that looks valid (the default output "Review")
    const wrong = d.decide({ Impact: 'Critical' }, { decision: 'Priority' });
    expect(wrong).toMatchObject({ status: 'error', problems: [expect.stringMatching(/"Critical" is not allowed for "Impact"/)] });
    expect(wrong.result).toBeUndefined();
    // a number that JSON cannot hold
    expect(d.decide(JSON.parse('{"X": 1E400}'), { decision: 'Small' })).toMatchObject({ status: 'error', problems: [expect.stringMatching(/too large/)] });
    // a small number keeps its digits in the reason
    expect(d.decide({ X: 0.00004 }, { decision: 'Small' }).why).toEqual(['Small is 0.00004. FEEL: X']);
  });

  it('says that a value given for a decision is not used', () => {
    expect(bb().decide({ Amount: 5000, Divisor: 2, Limit: 1 }, { decision: 'Band' }).problems).toEqual(['"Limit" is a decision of the model, not an input: the model makes its value, so the value given for it is not used.']);
  });

  it('runs a test case as decide does: an error fails, no expected value is skipped, a name that is not used fails', () => {
    const out = bb().check([
      { name: 'not allowed', inputs: { Impact: 'Unknown' }, expect: { Priority: 'Review' } },
      { name: 'no expectation', inputs: { Impact: 'High' }, expect: {} },
      { name: 'typing fault', inputs: { Impact: 'High', Impakt: 'Low' }, expect: { Priority: 'P1' } },
      { name: 'good', inputs: { Impact: 'High' }, expect: { Priority: 'P1' } },
    ]);
    expect(out).toMatchObject({ total: 4, passed: 1, failed: 2, skipped: 1 });
    expect(out.cases[0]).toMatchObject({ pass: false, problems: [expect.stringMatching(/Priority: The value "Unknown" is not allowed/)] });
    expect(out.cases[1]).toMatchObject({ pass: true, skipped: true });
    expect(out.cases[2]).toMatchObject({ pass: false, problems: ['The input value "Impakt" is not used: the model has no input data element with this name.'] });
  });

  it('checks a decision service with input decisions as decide calls it, and names a wrong value with a missing one', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Dates" namespace="urn:dates">
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/><literalExpression><text>99</text></literalExpression></decision>
      <decision id="d_year" name="Year"><variable name="Year" typeRef="number"/>
        <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
        <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
        <literalExpression><text>Day.year + Base</text></literalExpression></decision>
      <decisionService id="ds" name="Next year"><variable name="Next year"/>
        <outputDecision href="#d_year"/><inputDecision href="#d_base"/><inputData href="#in_day"/></decisionService>
    </definitions>`;
    const service = createDecider({ dmnXml: xml }).decider!;
    // Spot: the gate must give what the skill gives (2027 with Base 1), not the model alone (2125)
    expect(service.check([{ name: 'given', inputs: { Day: '2026-12-09', Base: 1 }, expect: { Year: 2125 } }]).failed).toBe(1);
    expect(service.check([{ name: 'given', inputs: { Day: '2026-12-09', Base: 1 }, expect: { Year: 2027 } }]).passed).toBe(1);
    // a case that does not give Base: the gate makes it as an agent does (decide --decision "Base")
    expect(service.check([{ name: 'made', inputs: { Day: '2026-12-09' }, expect: { Year: 2125 } }]).passed).toBe(1);
    // Spot: a bad date with a missing value: both in one answer
    expect(service.decide({ Day: 'soon' })).toMatchObject({ status: 'needs-input', needs: [{ name: 'Base' }], problems: [expect.stringMatching(/"Day" must be of type date/)] });
    // Codex: the name of the service is not one of its results, so an expected null must not pass
    const named = service.check([{ name: 'service name', inputs: { Day: '2026-12-09', Base: 1 }, expect: { 'Next year': null } }]);
    expect(named.failed).toBe(1);
    expect(named.cases[0].mismatches?.[0].actual).toMatch(/not a result of "Next year": its results are "Year"/);
  });

  it('gives a number as the result schema of a table with COLLECT COUNT or SUM (Codex review)', () => {
    const table = (aggregation: string, typeRef: string, text: string) => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Count" namespace="urn:count">
      <decision id="d_n" name="N"><variable name="N"/>
        <decisionTable hitPolicy="COLLECT" aggregation="${aggregation}">
          <output name="Label" typeRef="${typeRef}"/>
          <rule><outputEntry><text>${text}</text></outputEntry></rule>
        </decisionTable></decision>
    </definitions>`;
    const schemaOf = (xml: string) => createDecider({ dmnXml: xml }).decider!.info('N')!.results[0].schema;
    const count = createDecider({ dmnXml: table('COUNT', 'string', '"a"') }).decider!;
    expect(count.info('N')!.results[0].schema).toMatchObject({ type: 'number' });
    expect(count.decide({}).result).toEqual({ N: 1 });
    expect(schemaOf(table('SUM', 'number', '2'))).toMatchObject({ type: 'number' });
    expect(schemaOf(table('MAX', 'string', '"a"'))).toMatchObject({ type: 'string' });
  });

  it('fails a case when an input decision of a service has an error (Codex review)', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="z" name="Zero" namespace="urn:zero">
      <inputData id="in_x" name="X"><variable name="X" typeRef="number"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/>
        <informationRequirement><requiredInput href="#in_x"/></informationRequirement>
        <literalExpression><text>10 / X</text></literalExpression></decision>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
        <literalExpression><text>if Base = null then 42 else Base + 1</text></literalExpression></decision>
      <decisionService id="ds" name="Svc"><variable name="Svc"/>
        <outputDecision href="#d_out"/><inputDecision href="#d_base"/></decisionService>
    </definitions>`;
    const d = createDecider({ dmnXml: xml }).decider!;
    const zero = d.check([{ name: 'zero', inputs: { X: 0 }, expect: { Out: 42 } }]);
    expect(zero.failed).toBe(1);
    expect(zero.cases[0].mismatches?.[0].actual).toBe('no result (Base: error)');
    expect(zero.cases[0].problems?.join(' ')).toMatch(/^Base: .*[Dd]ivision by zero/);
    expect(d.check([{ name: 'two', inputs: { X: 2 }, expect: { Out: 6 } }]).passed).toBe(1);
  });

  it('warns about a type that the model does not define, and reads the Camunda types as numbers', () => {
    const xml = MODEL.replace('<variable name="X" typeRef="number"/>', '<variable name="X" typeRef="tNoSuchType"/>').replace('<variable name="Amount" typeRef="number"/>', '<variable name="Amount" typeRef="integer"/>');
    const made = createDecider({ dmnXml: xml });
    expect(made.warnings).toEqual([expect.stringMatching(/The type "tNoSuchType" of .* is not defined in this model\. A value of this type is not checked: any value passes\./)]);
    expect(made.decider!.decide({ Amount: 'six', Divisor: 2 }, { decision: 'Band' })).toMatchObject({ status: 'error', problems: [expect.stringMatching(/"Amount" must be of type number/)] });
  });

  it('runs the script with exit 2 for a wrong decision, and writes no empty record line', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-bb3-'));
    writeFileSync(join(dir, 'bb.dmn'), MODEL);
    const pkg = join(dir, 'pkg');
    const built = await buildDecisionPackage({ dmnPath: join(dir, 'bb.dmn'), outDir: pkg, tests: false, decideJs });
    expect(built.ok).toBe(true);
    const skill = built.name!;
    expect(script(pkg, skill, ['decide', '{"X":1}']).code).toBe(2);
    expect(script(pkg, skill, ['decide', '{"X":1}']).err).toMatch(/^Name the decision with --decision: /);
    const nope = script(pkg, skill, ['decide', '{"X":1}', '--decision', 'Nope']);
    expect(nope.code).toBe(2);
    expect(nope.err).toMatch(/"Nope" is not a decision of this model\. The decisions of the skill: .*\nRun "node scripts\/decide\.mjs --help" for the usage\.\n?$/);
    expect(script(pkg, skill, ['decide', '{"X":1}', '--decision', 'Today', '--now', '2026-12-09T23:30:00']).code).toBe(2);
    // --option=value is the same as --option value
    const eq = script(pkg, skill, ['decide', '{"X":1}', '--decision=Today', '--now=2026-12-10T00:30:00+01:00', '--explain=none']);
    expect(eq.code).toBe(0);
    expect(JSON.parse(eq.out).result).toEqual({ Today: '2026-12-10 1' });
    const record = join(dir, 'rec.jsonl');
    expect(script(pkg, skill, ['decide', '[]', '--decision', 'Small', '--record', record]).code).toBe(0);
    expect(existsSync(record)).toBe(false);
    expect(script(pkg, skill, ['decide', '{"Amount":5000,"Divisor":0}', '--decision', 'Band', '--record', record]).code).toBe(1);
    expect(JSON.parse(readFileSync(record, 'utf8'))).toMatchObject({ status: 'error', problems: expect.arrayContaining([expect.stringMatching(/Division by zero/)]) });
    const deep = '['.repeat(5000) + ']'.repeat(5000);
    const nested = script(pkg, skill, ['decide', `{"X":${deep}}`, '--decision', 'Small']);
    expect(nested.code).not.toBe(0);
    expect(nested.err).not.toMatch(/\n\s+at /);
  });

  it('builds from a model file in UTF-16', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-utf16-'));
    const text = readFileSync(loanPath, 'utf8').replace(/encoding="UTF-8"/i, 'encoding="UTF-16"');
    writeFileSync(join(dir, 'loan.dmn'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
    const built = await buildDecisionPackage({ dmnPath: join(dir, 'loan.dmn'), outDir: join(dir, 'pkg'), tests: false, decideJs });
    expect(built.ok).toBe(true);
    expect(readFileSync(join(dir, 'pkg/.apm/skills/loan/assets/loan.dmn'), 'utf8')).toMatch(/^<\?xml[^>]*encoding="UTF-8"/);
  });
});

describe('the compare rule of a test case (1.17.5)', () => {
  it('compares durations and times by value, not by their text, when the result is a duration or a time', async () => {
    const { matchesExpected } = await import('../src/decision/compare');
    const { FeelYMDuration, FeelDTDuration, FeelDateTime, FeelTime } = await import('@dmn-workbench/engine');
    expect(matchesExpected('P1DT12H', 'PT36H', new FeelDTDuration(129600))).toBe(true);
    expect(matchesExpected('P1Y0M', 'P1Y', new FeelYMDuration(12))).toBe(true);
    expect(matchesExpected('P12M', 'P1Y', new FeelYMDuration(12))).toBe(true);
    expect(matchesExpected('-PT1H', 'PT1H', new FeelDTDuration(3600))).toBe(false);
    expect(matchesExpected('P1D', 'P1M', new FeelYMDuration(1))).toBe(false);
    expect(matchesExpected('2026-12-09T10:00:00+00:00', '2026-12-09T10:00:00Z', new FeelDateTime(2026, 12, 9, 10, 0, 0, 0))).toBe(true);
    expect(matchesExpected('10:00:00Z', '10:00:00-00:00', new FeelTime(10, 0, 0, 0))).toBe(true);
    expect(matchesExpected('2026-12-09T10:00:00+01:00', '2026-12-09T10:00:00Z', new FeelDateTime(2026, 12, 9, 10, 0, 0, 0))).toBe(false);
    expect(matchesExpected('Approved', 'Approved', 'Approved')).toBe(true);
    // a text result must be equal, also when it looks like a duration or a time (Codex review)
    expect(matchesExpected('P12M', 'P1Y', 'P1Y')).toBe(false);
    expect(matchesExpected('P12M', 'P1Y')).toBe(false);
    expect(matchesExpected('10:00:00Z', '10:00:00+00:00', '10:00:00+00:00')).toBe(false);
    // in a list and in a context, by position and by key
    expect(matchesExpected(['PT90M'], ['PT1H30M'], [new FeelDTDuration(5400)])).toBe(true);
    expect(matchesExpected({ Wait: 'PT90M', Code: 'P1Y' }, { Wait: 'PT1H30M', Code: 'P1Y' }, { Wait: new FeelDTDuration(5400), Code: 'P1Y' })).toBe(true);
    expect(matchesExpected({ Code: 'P12M' }, { Code: 'P1Y' }, { Code: 'P1Y' })).toBe(false);
  });

  it('uses the type of the result in check and dmn-wizard test', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Terms" namespace="urn:terms">
      <inputData id="in_x" name="X"><variable name="X" typeRef="number"/></inputData>
      <decision id="d_term" name="Term"><variable name="Term" typeRef="years and months duration"/>
        <informationRequirement><requiredInput href="#in_x"/></informationRequirement>
        <literalExpression><text>duration("P12M") * X</text></literalExpression></decision>
      <decision id="d_code" name="Code"><variable name="Code" typeRef="string"/>
        <informationRequirement><requiredInput href="#in_x"/></informationRequirement>
        <literalExpression><text>if X = 1 then "P1Y" else "P2Y"</text></literalExpression></decision>
    </definitions>`;
    const d = createDecider({ dmnXml: xml }).decider!;
    expect(d.check([{ name: 'term', inputs: { X: 1 }, expect: { Term: 'P12M' } }]).passed).toBe(1);
    expect(d.check([{ name: 'code', inputs: { X: 1 }, expect: { Code: 'P12M' } }]).failed).toBe(1);
    expect(d.check([{ name: 'code', inputs: { X: 1 }, expect: { Code: 'P1Y' } }]).passed).toBe(1);
  });
});

describe('the command line of dmn-wizard (1.17.5)', () => {
  const run = async (...argv: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };

  it('gives exit 2 for a wrong option value, a file as a folder and a missing test file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-cli2-'));
    const pkg = join(dir, 'pkg');
    for (const [option, value] of [['--name', 'MyPkg'], ['--package-version', '1.0'], ['--decision', 'Nope'], ['--now', 'junk']]) {
      const r = await run('build', loanPath, '--target', 'apm', '--out', pkg, '--no-tests', option, value);
      expect([option, r.code]).toEqual([option, 2]);
    }
    expect((await run('build', loanPath, '--target', 'apm', '--out', pkg, '--no-tests', '--name', '-lead')).err).toMatch(/"-lead" is not a valid skill name: .*must start and end with a letter or a digit/);
    writeFileSync(join(dir, 'afile.txt'), 'x');
    expect((await run('build', loanPath, '--target', 'apm', '--out', join(dir, 'afile.txt'), '--no-tests')).code).toBe(2);
    expect((await run('build', loanPath, '--out', dir)).code).toBe(2);
    expect((await run('test', loanPath, '--out', dir)).code).toBe(2);
    expect((await run('test', loanPath, '--now', 'junk')).code).toBe(2);
    expect((await run('test', loanPath, '--reporter', 'junit', '--json')).code).toBe(2);
    copyFileSync(loanPath, join(dir, 'alone.dmn'));
    expect((await run('test', join(dir, 'alone.dmn'))).code).toBe(2);
  });

  it('takes --option=value, a value that starts with "-", and -- before the input', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'apm-cli3-'));
    const pkg = join(dir, 'pkg');
    const r = await run('build', '--target=apm', `--out=${pkg}`, '--no-tests', '--description', '-x stays', '--', loanPath);
    expect(r.code).toBe(0);
    expect(readFileSync(join(pkg, 'apm.yml'), 'utf8')).toMatch(/^description: "-x stays"$/m);
    expect((await run('build', loanPath, '--no-tests=yes', '--target', 'apm')).err).toMatch(/The option --no-tests takes no value/);
  });
});
