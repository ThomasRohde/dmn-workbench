/**
 * One test runner (since 1.19): the test rail of the Workbench and the build of a package (`createDecider().check`,
 * as `dmn test`, `dmn build --target apm` and `decide.mjs check` run the cases) give the same verdict for each case.
 * Every worked example runs through both, also as each of its decision services. A chosen service makes the rail
 * run the cases as that service, so a case that a build would stop at fails in the rail too.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createDecider } from '@dmn-workbench/wizard/decision/decider';
import * as engine from '../src/engine';
import type { DmnModel } from '../src/engine';
import { checkWizard, evaluateAll, setState } from '../src/store';
import { comparison, previewCase } from '../src/export/preview';
import { paperFor, printPage } from '../src/export/worksheet';
import { parseTests } from '../src/tests-file';
import { setImportedModels } from '../src/imports/registry';
import { runService } from '../src/service-run';
import { buildCommand, serviceFacts, servicesOf, withNewService } from '../src/export/service';

const root = fileURLToPath(new URL('../../../examples/', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const folders = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [];

/** Loads the models that a model imports from its own folder into the registry. Gives their texts. */
async function loadImports(dir: string, model: DmnModel): Promise<string[]> {
  const texts: string[] = [];
  const { imports } = await engine.resolveImports(model, async (uri: string) => {
    const path = join(dir, uri);
    if (!existsSync(path)) return undefined;
    const text = read(path);
    texts.push(text);
    return text;
  });
  setImportedModels(imports);
  return texts;
}

const DATES = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Dates" namespace="urn:dates">
  <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
  <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/><literalExpression><text>99</text></literalExpression></decision>
  <decision id="d_year" name="Year"><variable name="Year" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
    <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
    <literalExpression><text>Day.year + Base</text></literalExpression></decision>
  <decisionService id="ds" name="Next year"><variable name="Next year"/>
    <outputDecision href="#d_year"/><inputDecision href="#d_base"/><inputData href="#in_day"/></decisionService>
</definitions>`;

describe('one test runner', () => {
  afterEach(() => { setImportedModels({}); setState({ serviceText: null }); });

  it('compares by result name, including a null, without treating a missing answer as agreement', () => {
    expect(comparison(['A', 'B', 'C', 'D'], { A: null, B: [1, 2], C: null, D: { x: 1, y: 2 } },
      { D: { y: 2, x: 1 }, B: [2, 1], A: null }).map(r => r.status)).toEqual(['Same', 'Different', 'No comparison', 'Same']);
  });

  it('shows when the form computes a decision that a caller supplied, and uses the same fixed clock', () => {
    const dmnXml = DATES.replace('Day.year + Base','Day.year + Base + today().year');
    const model = engine.parseDmn(dmnXml).model!;
    const decider = createDecider({ dmnXml }).decider!;
    const info = decider.info('Next year')!;
    const sidecar = 'schemaVersion: 1\nmode: form\nmodel:\n  file: dates.dmn\n  decision: Year\npresentation:\n  title: Which year?\n';
    const check = checkWizard(model, sidecar, 'dates.dmn');
    const example = { name: 'Today', inputs: { Day: '2026-03-04', Base: 1 }, expect: {} };
    const run = previewCase(decider, info, example, check, '2030-01-01T00:01:00+02:00');
    expect(run.reference.result).toEqual({ Year: 4057 });
    expect(run.json.result).toEqual(run.reference.result);
    expect(run.sheet).toMatchObject({ title: 'Which year?', result: { Year: 4155 } });
    expect(run.checks.standard).toEqual([{ name: 'Year', status: 'Different' }]);
    expect(run.checks.excel).toEqual([{ name: 'Year', status: 'Same' }]);
    const partial = previewCase(decider, info, { ...example, inputs: { Day: '2026-03-04' } }, check, '2030-01-01');
    expect(partial.batch.result).toEqual({ Year: 4155 });
    expect(partial.json.status).toBe('needs-input');
    expect(partial.checks.js[0].status).toBe('No comparison');
    expect(partial.excel).toMatch(/input decision/);
    expect(partial.checks.excel[0].status).toBe('No comparison');
  });

  it('reads an Excel row back, protects numbers and gives the printable file only the chosen values', () => {
    const dmnXml = read(fileURLToPath(new URL('../samples/order-price.dmn', import.meta.url)));
    const model = engine.parseDmn(dmnXml).model!;
    const decider = createDecider({ dmnXml }).decider!;
    const info = decider.info('Pricing service')!;
    const check = checkWizard(model, null, 'order-price.dmn');
    const run = (Order: unknown) => previewCase(decider, info, { name: 'Gold', inputs: { Order }, expect: {} }, check, '2026-12-05');
    const inputs = { Order: { customer: 'Gold', amount: 100 } };
    const result = run(inputs.Order);
    expect(result.excel).toMatchObject({ response: { status: 'decided', result: { Price: 111.25 } } });
    if (typeof result.excel !== 'string') {
      expect(result.excel.headers.slice(0, 5)).toEqual(['Case', 'Order.amount', 'Order.customer', 'Status', 'Price']);
      expect(result.excel.values.slice(0, 5)).toEqual(['Gold', 100, 'Gold', 'decided', 111.25]);
    }
    expect(run(null).excel).toMatch(/cannot hold/);
    expect(run({ customer: 'Gold', amount: 1234567890123456 }).excel).toMatch(/lose digits/);
    expect(run({ customer: 'Gold', amount: null }).excel).toMatchObject({ values: expect.arrayContaining(['#null']) });
    const page = printPage(paperFor('No wizard', result.reference, inputs)!, '<script>x</script>', '2026-12-05');
    expect(page).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(page).toContain('Gold');
    expect(page).not.toMatch(/<script|Regular|Free shipping|<input/i);
  });

  for (const folder of folders) {
    const dir = join(root, folder);
    for (const file of readdirSync(dir).filter(f => f.endsWith('.dmn') && existsSync(join(dir, f.slice(0, -4) + '.tests.yaml')))) {
      it(`${folder}: the rail and the build give each case of ${file} the same verdict, also as each decision service`, async () => {
        const xml = read(join(dir, file));
        const model = engine.parseDmn(xml).model!;
        const imports = await loadImports(dir, model);
        const tests = parseTests(read(join(dir, file.slice(0, -4) + '.tests.yaml'))).doc;
        const rail = evaluateAll(model, tests).results.map(r => r.pass);
        const now = typeof tests.extra?.now === 'string' ? tests.extra.now : undefined;
        const cases = tests.cases.map(c => ({ name: c.name, inputs: c.inputs ?? {}, expect: c.expect ?? {} }));
        const build = createDecider({ dmnXml: xml, imports }).decider!.check(cases, now).cases.map(c => (c.skipped ? null : c.pass));
        expect(build).toEqual(rail);
        for (const service of servicesOf(model)) {
          const run = runService(model, tests, service.name);
          expect(run.error, service.name).toBeUndefined();
          expect(run.cases!.map(c => c.pass), service.name).toEqual(rail);
        }
      }, 60_000);
    }
  }

  it('fails a case in the rail when the chosen service gives another result than the whole model', () => {
    const model = engine.parseDmn(DATES).model!;
    // the case gives Base: the service takes it (2027), the whole model works Base out (99, so 2125)
    const tests = parseTests('cases:\n  - name: given\n    inputs: { Day: 2026-12-09, Base: 1 }\n    expect: { Year: 2125 }\n').doc;
    setState({ serviceText: null });
    expect(evaluateAll(model, tests).results[0].pass).toBe(true);
    setState({ serviceText: 'service: Next year\n' });
    const chosen = evaluateAll(model, tests);
    expect(chosen.results[0]).toMatchObject({ pass: false, serviceFail: 'As the decision service "Next year" runs it (as the package that a build makes runs it): Year is 2027, and the test expects 2125.' });
    expect(chosen.serviceRun).toEqual({ service: 'Next year', cases: [{ pass: false, text: chosen.results[0].serviceFail,
      first: { decision: 'Year', expected: 2125, actual: 2027 } }] });
    // a service that the model does not have: the rail says so and keeps its own verdict
    setState({ serviceText: 'service: Gone\n' });
    const gone = evaluateAll(model, tests);
    expect(gone.results[0].pass).toBe(true);
    expect(gone.serviceRun?.error).toMatch(/"Gone" is not a decision/);
  });

  it('passes a case that gives the value of an input decision of an imported model, as the build does (Spot, #212)', () => {
    const other = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="o" name="Other" namespace="urn:other">
      <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/></decision>
      <decision id="d_answer" name="Answer"><variable name="Answer" typeRef="number"/><literalExpression><text>42</text></literalExpression></decision>
    </definitions>`;
    const main = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Main" namespace="urn:main">
      <import name="other" namespace="urn:other" importType="https://www.omg.org/spec/DMN/20240513/MODEL/" locationURI="other.dmn"/>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredInput href="urn:other#in_day"/></informationRequirement>
        <informationRequirement><requiredDecision href="urn:other#d_base"/></informationRequirement>
        <literalExpression><text>other.Day.year + other.Base</text></literalExpression></decision>
      <decisionService id="ds" name="Next"><variable name="Next"/>
        <outputDecision href="#d_out"/><outputDecision href="urn:other#d_answer"/><inputDecision href="urn:other#d_base"/><inputData href="urn:other#in_day"/></decisionService>
    </definitions>`;
    setImportedModels({ 'urn:other': engine.parseDmn(other).model! });
    const model = engine.parseDmn(main).model!;
    const yaml = (base: string, out: string) => `  - name: base ${base}\n    inputs: { other.Day: 2026-12-09, other.Base: ${base} }\n    expect: { Out: ${out}, other.Answer: 42 }\n`;
    const tests = parseTests(`cases:\n${yaml('1', '2027')}${yaml('null', 'null')}${yaml('1', '2125')}`).doc;
    const build = createDecider({ dmnXml: main, imports: [other] }).decider!.check(tests.cases.map(c => ({ name: c.name, inputs: c.inputs ?? {}, expect: c.expect ?? {} }))).cases.map(c => c.pass);
    expect(build).toEqual([true, true, false]);
    setState({ serviceText: 'service: Next\n' });
    const rail = evaluateAll(model, tests).results;
    expect(rail.map(r => r.pass)).toEqual(build);
    // the whole model works Base out (it has no logic, so null): the rail says why its values differ
    expect(rail[0].notes?.remarks.at(-1)).toMatch(/^The case passes as the decision service "Next" runs it/);
    expect(rail[2].serviceFail).toMatch(/Out is 2027, and the test expects 2125\.$/);
  });

  it('proposes a decision service from the top decisions, and gives the command of a build', () => {
    const model = engine.parseDmn(DATES.replace(/<decisionService[\s\S]*?<\/decisionService>/, '')).model!;
    expect(servicesOf(model)).toEqual([]);
    const made = withNewService(model)!;
    expect(made).toMatchObject({ name: 'Dates service', outputs: ['Year'] });
    const service = servicesOf(made.model)[0];
    expect(serviceFacts(made.model, service)).toEqual({ inputs: ['Day'], given: [], outputs: ['Year'], inside: 1 });
    // the new service runs the cases as the whole model does
    const tests = parseTests('cases:\n  - name: a\n    inputs: { Day: 2026-12-09 }\n    expect: { Year: 2125 }\n').doc;
    expect(runService(made.model, tests, 'Dates service').cases).toEqual([{ pass: true }]);
    expect(serviceFacts(engine.parseDmn(DATES).model!, servicesOf(engine.parseDmn(DATES).model!)[0])).toEqual({ inputs: ['Day'], given: ['Base'], outputs: ['Year'], inside: 0 });
    expect(buildCommand('dates.dmn', 'apm', { service: 'Next year', version: '1.2.0' }, { service: 'Next year', version: '1.2.0' })).toBe('npx @trohde/dmn build dates.dmn --target apm');
    // the version of the model has no option (--package-version is only apm.yml): a changed version must be saved
    expect(buildCommand('dates.dmn', 'apm', { service: 'Next year', version: '1.2.0' }, { service: 'Next year' })).toBeUndefined();
    expect(buildCommand('dates.dmn', 'apm', { version: '2.0.0' }, { version: '1.0.0' })).toBeUndefined();
    expect(buildCommand('my dates.dmn', 'apm', { service: 'Next year' }, {})).toBe('npx @trohde/dmn build "my dates.dmn" --target apm --service "Next year"');
    // a cleared value of the service file has no option: the file would win, so there is no command until it is saved
    expect(buildCommand('dates.dmn', 'apm', {}, { service: 'Next year' })).toBeUndefined();
    expect(buildCommand('dates.dmn', 'apm', { service: 'Next year' }, { service: 'Next year', version: '1.0.0' })).toBeUndefined();
    expect(buildCommand('dates.dmn', 'apm', {}, {})).toBe('npx @trohde/dmn build dates.dmn --target apm');
    expect(buildCommand('dates.dmn', 'standard', { service: 'Next year' }, {})).toBe('npx @trohde/dmn build dates.dmn --target standard');
    expect(buildCommand('dates.dmn', 'js', { service: '$variable' }, {})).toBeUndefined();
    expect(buildCommand('not"one.dmn', 'excel', {}, {})).toBeUndefined();
    expect(buildCommand('-v.dmn', 'batch', {}, {})).toBeUndefined();
  });
});
