import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { api, example, LOAN_DMN } from './helpers';
import { validateWizard } from '../src/sidecar';
import { createFormWizard, buildFormPlan } from '../src/form';
import { formSubmitContent } from '../src/submit';
import { engineWithImports, importedTypes, importsByNamespace } from '../src/imports';
import { buildWizardHtml, compileWizard, findImportedModels } from '../src/compile';

const QUOTE = example('quote-with-rates.dmn');
const RATES = example('rates.dmn');
const quotePath = fileURLToPath(new URL('../examples/quote-with-rates.dmn', import.meta.url));
const assets = { engineIife: 'var DmnEngine={};', runtimeJs: '/* runtime */' };

describe('a model with an imported model', () => {
  it('is refused without the imported model, with a text that names the import', () => {
    const check = validateWizard({ xml: QUOTE }, api);
    expect(check.ok).toBe(false);
    expect(check.problems.map((p) => p.message).join(' ')).toMatch(/imports the model "rates"/);
  });

  it('is accepted with the imported model as XML text or as a parsed model', () => {
    expect(validateWizard({ xml: QUOTE, imports: [RATES] }, api).ok).toBe(true);
    expect(validateWizard({ xml: QUOTE, imports: [api.parseDmn(RATES).model] }, api).ok).toBe(true);
  });

  it('works as before without imports: the engine is used as it is', () => {
    expect(engineWithImports(api, undefined)).toBe(api);
    expect(engineWithImports(api, [])).toBe(api);
    expect(validateWizard({ xml: LOAN_DMN }, api).ok).toBe(true);
    expect(validateWizard({ xml: LOAN_DMN, imports: [] }, api).ok).toBe(true);
  });

  it('gives the types of the imported model their qualified names', () => {
    const model = api.parseDmn(QUOTE).model;
    const types = importedTypes(model, importsByNamespace(api, [RATES]));
    expect(types.map((t) => t.name)).toEqual(['rates.tRegion', 'rates.tCustomer']);
    expect(types[1].components.map((c) => [c.name, c.typeRef])).toEqual([['name', 'string'], ['region', 'rates.tRegion'], ['loyalty years', 'number']]);
  });

  it('builds a form with a step for the imported input, with fields from its type', () => {
    const engine = engineWithImports(api, [RATES]);
    const plan = buildFormPlan(engine, api.parseDmn(QUOTE).model);
    expect(plan.decision.name).toBe('Price');
    expect(plan.steps.map((s) => s.input)).toEqual(['Order', 'rates.Customer']);
    const customer = plan.steps[1];
    expect(customer.paths).toEqual(['name', 'region', 'loyalty years']);
    const region = customer.root.children.find((f) => f.name === 'region')!;
    expect(region.kind).toBe('choice');
    expect(region.choices!.map((c) => c.value)).toEqual(['North', 'South', 'West']);
  });

  it('shows a wrong value of an imported input at its field, and does not go on', () => {
    const wizard = createFormWizard(engineWithImports(api, [RATES]), QUOTE, null);
    wizard.setExample({ name: 'case', values: { Order: { amount: 1000, express: true }, 'rates.Customer': { name: 'Bo', region: 'West', 'loyalty years': 'not a number' } } });
    wizard.useExample();
    const at = wizard.plan.steps.findIndex((s) => s.input === 'rates.Customer');
    const problems = wizard.problemsOf(at);
    expect([...problems.byLabel.keys(), ...problems.other].length).toBeGreaterThan(0);
    expect([...problems.byLabel.keys()].join(' ')).toContain('loyalty years');
  });

  it('evaluates with values for the imported input', () => {
    const wizard = createFormWizard(engineWithImports(api, [RATES]), QUOTE, null);
    wizard.setExample({ name: 'case', values: { Order: { amount: 1000, express: true }, 'rates.Customer': { name: 'Bo', region: 'West', 'loyalty years': 6 } } });
    wizard.useExample();
    expect(wizard.evaluation.values['Price']).toBe(996);
    expect(wizard.evaluation.values['rates.Base rate']).toBe(0.09);
    expect(wizard.evaluation.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('gives an imported decision its type from its own model in the Submit message', () => {
    const wizard = createFormWizard(engineWithImports(api, [RATES]), QUOTE, null);
    wizard.setExample({ name: 'case', values: { Order: { amount: 1000, express: true }, 'rates.Customer': { name: 'Bo', region: 'West', 'loyalty years': 6 } } });
    wizard.useExample();
    const c = formSubmitContent(wizard, { date: new Date('2026-12-07T00:00:00Z') });
    expect(c.decisions['rates.Base rate']).toBe(0.09);
    expect(c.fields.decisions['rates.Base rate']).toMatchObject({ label: 'Base rate', type: 'number', typeRef: 'number' });
    expect(c.fields.decisions['Price']).toMatchObject({ type: 'number' });
    // the engine with imports keeps the version of the engine
    expect(c.about.engineVersion).toBe((api as { ENGINE_VERSION?: string }).ENGINE_VERSION);
    expect(c.about.engineVersion).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('finds the imported models next to the DMN file', () => {
    const found = findImportedModels(QUOTE, quotePath);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('namespace="https://example.org/dmn/rates"');
    // without locationURI the file is found by its namespace
    expect(findImportedModels(QUOTE.replace(' locationURI="rates.dmn"', ''), quotePath)).toHaveLength(1);
    expect(findImportedModels(LOAN_DMN, quotePath)).toEqual([]);
  });

  it('compiles: the HTML file carries the imported models', async () => {
    const result = await compileWizard({ dmnPath: quotePath, assets, builtAt: '2026-01-01T00:00:00.000Z' });
    expect(result.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    const data = JSON.parse(/<script type="application\/json" id="wizard-data">([\s\S]*?)<\/script>/.exec(result.html!)![1]);
    expect(data.imports).toHaveLength(1);
    expect(data.imports[0]).toContain('Loyalty discount');
    // the imports can be given: nothing is read from the folder then
    const given = await compileWizard({ dmnText: QUOTE, imports: [RATES], assets });
    expect(given.ok).toBe(true);
    const missing = await compileWizard({ dmnText: QUOTE, assets });
    expect(missing.ok).toBe(false);
  });

  it('a file without imports has no "imports" in its data', () => {
    const html = buildWizardHtml({ mode: 'form', sidecar: null, dmnXml: LOAN_DMN, meta: {} }, assets);
    expect(html).not.toContain('"imports"');
  });
});
