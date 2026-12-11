/**
 * Imported models: a model that uses the inputs, decisions, BKMs, decision services and types of another model.
 * The fixtures are in `fixtures/imports`: "rates" is the shared model, "quote" imports it as `rates`,
 * "portfolio" imports "quote" (a nested import), "compare" imports "rates" twice, "plain" imports it
 * without a name, and "ping" and "pong" import each other.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DMN16, analyzeTable, createEngine, createModel, listImports, modelNames, parseDmn, resolveImports, resolveImportsAsync, serializeDmn, validateModel } from '../src';
import type { Decision, DmnImport, DmnModel, InputData } from '../src';

const RATES = 'https://example.org/dmn/rates';
const QUOTE = 'https://example.org/dmn/quote';
const DMN15 = 'https://www.omg.org/spec/DMN/20230324/MODEL/';

const text = (name: string) => readFileSync(new URL(`./fixtures/imports/${name}`, import.meta.url), 'utf8');

function read(name: string): DmnModel {
  const r = parseDmn(text(name));
  expect(r.issues).toEqual([]);
  return r.model!;
}

/** Reads a fixture with all models it imports, as a host does it. */
function load(name: string) {
  const model = read(name);
  const resolved = resolveImports(model, (uri) => (uri ? text(uri) : undefined));
  expect(resolved.issues).toEqual([]);
  return { model, imports: resolved.imports, engine: createEngine(model, { imports: resolved.imports }) };
}

const ann = { name: 'Ann', region: 'South', 'loyalty years': 6 };
const bo = { name: 'Bo', region: 'North', 'loyalty years': 1 };
const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

/** A small model that imports "rates" under the name `rates`, made in code. */
function importing(...elements: (InputData | Decision)[]): DmnModel {
  const m = createModel('Importing');
  m.namespace = 'https://example.org/dmn/importing';
  m.imports.push({ id: 'imp', name: 'rates', namespace: RATES, importType: DMN15, locationURI: 'rates.dmn' });
  m.drgElements.push(...elements);
  return m;
}

function decision(name: string, feel: string, needs: { inputs?: string[]; decisions?: string[]; knowledge?: string[] } = {}, typeRef?: string): Decision {
  return {
    kind: 'decision',
    id: `d_${name}`,
    name,
    variable: { name, ...(typeRef ? { typeRef } : {}) },
    informationRequirements: [...(needs.inputs ?? []).map((requiredInput) => ({ requiredInput })), ...(needs.decisions ?? []).map((requiredDecision) => ({ requiredDecision }))],
    knowledgeRequirements: (needs.knowledge ?? []).map((requiredKnowledge) => ({ requiredKnowledge })),
    authorityRequirements: [],
    expression: { kind: 'literal', text: feel },
  };
}

describe('finding and loading imports', () => {
  it('lists the imports of a model', () => {
    const quote = read('quote.dmn');
    expect(listImports(quote)).toEqual([{ id: 'imp_rates', name: 'rates', namespace: RATES, importType: DMN15, locationURI: 'rates.dmn' }]);
    expect(listImports(read('rates.dmn'))).toEqual([]);
    // An import of something that is not a DMN model (a PMML file) is not an imported model.
    quote.imports.push({ id: 'imp_pmml', name: 'scores', namespace: 'https://example.org/pmml', importType: 'http://www.dmg.org/PMML-4_3' });
    expect(listImports(quote).map((i) => i.name)).toEqual(['rates']);
    expect(codes(validateModel(quote, { imports: { [RATES]: read('rates.dmn') } }))).toEqual([]);
  });

  it('loads the imports, also the imports of an imported model', () => {
    const asked: (string | undefined)[] = [];
    const portfolio = read('portfolio.dmn');
    const resolved = resolveImports(portfolio, (uri, namespace, context) => {
      asked.push(`${context.from.name}: ${uri} ${namespace}`);
      // XML text and a model that is already read are both fine.
      return uri === 'rates.dmn' ? read('rates.dmn') : text(uri!);
    });
    expect(asked).toEqual([`Portfolio: quote.dmn ${QUOTE}`, `Quote: rates.dmn ${RATES}`]);
    expect(resolved.issues).toEqual([]);
    expect(Object.keys(resolved.imports)).toEqual([QUOTE, RATES]);
    expect(resolved.imports[RATES].name).toBe('Rates');
  });

  it('loads each model once, also when models import each other', () => {
    let calls = 0;
    const resolved = resolveImports(read('ping.dmn'), (uri) => {
      calls++;
      return text(uri!);
    });
    expect(calls).toBe(1);
    expect(Object.keys(resolved.imports)).toEqual(['https://example.org/dmn/pong']);
    expect(resolved.issues).toEqual([]);
    const twice = resolveImports(read('compare.dmn'), (uri) => {
      calls++;
      return text(uri!);
    });
    expect(calls).toBe(2);
    expect(Object.keys(twice.imports)).toEqual([RATES]);
  });

  it('says which import was not found, with its name, namespace and file', () => {
    const resolved = resolveImports(read('quote.dmn'), () => undefined);
    expect(resolved.imports).toEqual({});
    expect(resolved.issues).toEqual([
      {
        severity: 'error',
        code: 'IMPORT_MISSING',
        message: 'The model "Quote" imports the model "rates" (namespace https://example.org/dmn/rates, file rates.dmn), but that model was not found. Add the file, or correct the import.',
        elementId: 'imp_rates',
        elementName: 'rates',
      },
    ]);
    // A problem inside an imported model says which model it is in.
    const nested = resolveImports(read('portfolio.dmn'), (uri) => (uri === 'quote.dmn' ? text(uri) : undefined));
    expect(Object.keys(nested.imports)).toEqual([QUOTE]);
    expect(nested.issues).toMatchObject([{ code: 'IMPORT_MISSING', elementId: 'imp_rates', modelNamespace: QUOTE }]);
  });

  it('says when the file has another namespace, cannot be read, or the loader fails', () => {
    const wrong = resolveImports(read('quote.dmn'), () => text('pong.dmn'));
    expect(wrong.imports).toEqual({});
    expect(wrong.issues).toHaveLength(1);
    expect(wrong.issues[0]).toMatchObject({ severity: 'error', code: 'IMPORT_NAMESPACE_MISMATCH', elementId: 'imp_rates' });
    expect(wrong.issues[0].message).toBe(
      'The import "rates" (namespace https://example.org/dmn/rates, file rates.dmn) of the model "Quote" points to a model with another namespace: "Pong" has the namespace https://example.org/dmn/pong. Correct the namespace of the import, or choose the right file.',
    );
    const broken = resolveImports(read('quote.dmn'), () => '<definitions><oops></definitions>');
    expect(broken.issues).toMatchObject([{ severity: 'error', code: 'IMPORT_UNREADABLE', elementId: 'imp_rates' }]);
    expect(broken.issues[0].message).toContain('The file of the import "rates" (namespace https://example.org/dmn/rates, file rates.dmn) cannot be read:');
    const failing = resolveImports(read('quote.dmn'), () => {
      throw new Error('no network');
    });
    expect(failing.issues).toMatchObject([{ code: 'IMPORT_MISSING' }]);
    expect(failing.issues[0].message).toContain('cannot be loaded: no network');
  });

  it('has a twin for a host that reads files with a promise', async () => {
    const portfolio = read('portfolio.dmn');
    const resolved = await resolveImportsAsync(portfolio, async (uri) => text(uri!));
    expect(resolved.issues).toEqual([]);
    expect(Object.keys(resolved.imports)).toEqual([QUOTE, RATES]);
    expect(createEngine(portfolio, { imports: resolved.imports }).evaluate({ Count: 2, 'one quote.Amount': 1000, 'one quote.rates.Customer': ann }).values.Total).toBe(126);
    const missing = await resolveImportsAsync(read('quote.dmn'), () => Promise.reject(new Error('offline')));
    expect(codes(missing.issues)).toEqual(['IMPORT_MISSING']);
    // A loader that is not async works too.
    expect(Object.keys((await resolveImportsAsync(read('quote.dmn'), (uri) => text(uri!))).imports)).toEqual([RATES]);
  });
});

describe('evaluating a model with an import', () => {
  it('uses an imported input, decision, BKM, decision service and type', () => {
    const { engine } = load('quote.dmn');
    const r = engine.evaluate({ Amount: 1000, Partner: bo, 'rates.Customer': ann });
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.values).toEqual({
      'rates.Base rate': 0.07,
      Quote: 63,
      Band: 'Gold',
      'Partner check': bo,
      'Partner rate': 'Bo (North): 0.05',
    });
  });

  it('says which model each result belongs to', () => {
    const { engine } = load('quote.dmn');
    const r = engine.evaluate({ Amount: 1000, Partner: bo, 'rates.Customer': ann });
    expect(Object.keys(r.decisions)).toEqual([`${RATES}#d_base_rate`, 'd_quote', 'd_band', 'd_partner', 'd_partner_rate']);
    const rate = r.decisions[`${RATES}#d_base_rate`];
    expect(rate).toMatchObject({ id: `${RATES}#d_base_rate`, name: 'Base rate', qualifiedName: 'rates.Base rate', importName: 'rates', modelNamespace: RATES, json: 0.07 });
    expect(rate.table?.matchedRules).toEqual([1]);
    expect(r.decisions.d_quote).not.toHaveProperty('modelNamespace');
    expect(r.decisions.d_quote).not.toHaveProperty('qualifiedName');
    expect(r.invocations.map((i) => [i.elementId, i.elementName, i.importName, i.modelNamespace, i.callerId, i.json])).toEqual([
      [`${RATES}#bkm_discount`, 'Loyalty discount', 'rates', RATES, 'd_quote', 0.1],
      [`${RATES}#ds_rate`, 'Rate service', 'rates', RATES, 'd_partner_rate', 0.05],
      [`${RATES}#bkm_describe`, 'Describe customer', 'rates', RATES, 'd_partner_rate', 'Bo (North)'],
    ]);
  });

  it('reads qualified names with spaces in a table: input expression, input cell and output cell', () => {
    const { engine } = load('quote.dmn');
    const r = engine.evaluate({ 'rates.Customer': bo }, 'Band');
    expect(r.issues).toEqual([]);
    expect(r.values.Band).toBe('Silver in North');
    expect(r.decisions.d_band.table).toMatchObject({ matchedRules: [1], inputValues: [1, 0.05] });
  });

  it('takes the value of an imported input under its qualified name, nested, or by namespace', () => {
    const { engine } = load('quote.dmn');
    const forms: Record<string, unknown>[] = [{ 'rates.Customer': ann }, { rates: { Customer: ann } }, { [`${RATES}#Customer`]: ann }, { [`${RATES}#in_customer`]: ann }];
    for (const form of forms) {
      const r = engine.evaluate({ Amount: 1000, ...form }, 'Quote');
      expect(r.issues).toEqual([]);
      expect(r.values.Quote).toBe(63);
    }
    // Without a value the imported input is null, as a local input is.
    expect(engine.evaluate({ Amount: 1000 }, 'Quote').values.Quote).toBe(null);
    // A plain name is not the imported input.
    expect(codes(engine.evaluate({ Amount: 1000, Customer: ann }, 'Quote').issues)).toContain('UNKNOWN_INPUT');
    // readInputs gives each value as the engine reads it, by the name of inputsOf, and the keys that no input reads
    for (const form of forms) expect(engine.readInputs({ Amount: 1000, ...form })).toEqual({ values: { Amount: 1000, 'rates.Customer': ann }, unknown: [], issues: [] });
    expect(engine.readInputs({ Amount: 1000, Customer: ann })).toEqual({ values: { Amount: 1000 }, unknown: ['Customer'], issues: [] });
    // the problems of the values, with the id of the input as inputsOf gives it, without evaluating
    const ids = new Map(engine.inputsOf('Quote').map((i) => [i.name, i.id]));
    const wrong = engine.readInputs({ Amount: 'much', 'rates.Customer': { region: 'East', 'loyalty yeras': 2 } }).issues;
    expect(wrong.map((i) => [i.code, i.path, i.elementId])).toEqual([
      ['INPUT_TYPE', 'Amount', ids.get('Amount')],
      ['INPUT_NOT_ALLOWED', 'rates.Customer.region', ids.get('rates.Customer')],
      ['INPUT_FIELD', 'rates.Customer.loyalty yeras', ids.get('rates.Customer')],
    ]);
  });

  it('converts and checks the value of an imported input with the types of the imported model', () => {
    const { engine } = load('quote.dmn');
    const r = engine.evaluate({ Amount: '1000', 'rates.Customer': { name: 'Ann', region: 'South', 'loyalty years': '6' } }, 'Quote');
    expect(r.issues).toEqual([]);
    expect(r.values.Quote).toBe(63);
    const bad = engine.evaluate({ Amount: 1000, 'rates.Customer': { name: 'Ann', region: 'East', 'loyalty years': 'many' } }, 'Quote');
    expect(bad.issues.filter((i) => i.severity === 'error').map((i) => [i.code, i.path, i.elementId, i.importName, i.modelNamespace])).toEqual([
      ['INPUT_NOT_ALLOWED', 'rates.Customer.region', `${RATES}#in_customer`, 'rates', RATES],
      ['INPUT_TYPE', 'rates.Customer.loyalty years', `${RATES}#in_customer`, 'rates', RATES],
    ]);
    expect(bad.issues[0].message).toBe('The value "East" is not allowed for "rates.Customer.region". Allowed values: "North", "South".');
  });

  it('uses an imported type for a local input and for the result of a local decision', () => {
    const { engine } = load('quote.dmn');
    const bad = engine.evaluate({ Partner: { name: 'Bo', region: 'West', 'loyalty years': 1 } }, 'Partner check');
    expect(bad.issues.map((i) => [i.code, i.path])).toContainEqual(['INPUT_NOT_ALLOWED', 'Partner.region']);

    const rates = read('rates.dmn');
    const m = importing(decision('Region', '"East"', {}, 'rates.tRegion'), decision('Good region', '"North"', {}, 'rates.tRegion'));
    const r = createEngine(m, { imports: { [RATES]: rates } }).evaluate({});
    expect(r.values).toEqual({ Region: null, 'Good region': 'North' });
    expect(r.issues).toMatchObject([{ code: 'TYPE_MISMATCH', elementId: 'd_Region' }]);
    expect(r.issues[0].message).toContain('does not fit its type rates.tRegion');
  });

  it('checks the arguments of an imported BKM with the types of the imported model', () => {
    const { engine } = load('quote.dmn');
    // The parameter of "Describe customer" has the type tCustomer of the rates model: region "West" is not allowed.
    const r = engine.evaluate({ Partner: { name: 'Bo', region: 'West', 'loyalty years': 1 } }, 'Partner rate');
    expect(r.values['Partner rate']).toBe(null);
    expect(codes(r.issues)).toContain('BAD_ARGUMENT');
  });

  it('evaluates a decision of the imported model when it is asked for by name', () => {
    const { engine } = load('quote.dmn');
    for (const target of ['rates.Base rate', `${RATES}#d_base_rate`, `${RATES}#Base rate`]) {
      const r = engine.evaluate({ 'rates.Customer': bo }, target);
      expect(r.issues).toEqual([]);
      expect(r.values).toEqual({ 'rates.Base rate': 0.05 });
    }
    expect(codes(engine.evaluate({}, 'rates.Nothing').issues)).toEqual(['UNKNOWN_DECISION']);
  });

  it('calls an imported BKM or decision service directly', () => {
    const { engine } = load('quote.dmn');
    expect(engine.invoke('rates.Loyalty discount', [7])).toMatchObject({ json: 0.1, issues: [] });
    expect(engine.invoke('rates.Loyalty discount', { 'years of loyalty': 2 }).json).toBe(0);
    expect(engine.invoke('rates.Rate service', [bo]).json).toBe(0.05);
    expect(engine.invoke('rates.Describe customer', [{ name: 'Bo', region: 'West' }]).issues[0]).toMatchObject({ code: 'INPUT_NOT_ALLOWED', elementId: `${RATES}#bkm_describe`, modelNamespace: RATES });
  });

  it('keeps both values of a service whose output decisions have the same name in two models', () => {
    const other = parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="o" name="Other" namespace="urn:other">
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/><literalExpression><text>42</text></literalExpression></decision>
    </definitions>`).model!;
    const main = (outputs: string) =>
      parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Main" namespace="urn:main">
      <import name="other" namespace="urn:other" importType="https://www.omg.org/spec/DMN/20240513/MODEL/" locationURI="other.dmn"/>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/><literalExpression><text>2027</text></literalExpression></decision>
      <decision id="d_mine" name="Mine"><variable name="Mine" typeRef="number"/><literalExpression><text>1</text></literalExpression></decision>
      <decisionService id="ds" name="Both"><variable name="Both"/>${outputs}</decisionService>
      <decisionService id="ds_one" name="One"><variable name="One"/><outputDecision href="#d_mine"/><outputDecision href="urn:other#d_out"/></decisionService>
    </definitions>`).model!;
    for (const outputs of ['<outputDecision href="#d_out"/><outputDecision href="urn:other#d_out"/>', '<outputDecision href="urn:other#d_out"/><outputDecision href="#d_out"/>']) {
      const engine = createEngine(main(outputs), { imports: { 'urn:other': other } });
      // the output of the imported model has the name with the import name: no value is lost
      expect(engine.invoke('Both', []).json).toEqual({ Out: 2027, 'other.Out': 42 });
      // with no second output of that name, the name of the decision alone (as before)
      expect(engine.invoke('One', []).json).toEqual({ Mine: 1, Out: 42 });
    }
  });

  it('accepts the imported models as a map by namespace or as a function', () => {
    const quote = read('quote.dmn');
    const rates = read('rates.dmn');
    const inputs = { Amount: 1000, 'rates.Customer': ann };
    expect(createEngine(quote, { imports: { [RATES]: rates } }).evaluate(inputs, 'Quote').values.Quote).toBe(63);
    // A map with other keys works too: the models are found by their namespace.
    expect(createEngine(quote, { imports: { 'rates.dmn': rates } }).evaluate(inputs, 'Quote').values.Quote).toBe(63);
    const asked: [DmnImport, string][] = [];
    const engine = createEngine(quote, {
      imports: (imp, from) => {
        asked.push([imp, from.name]);
        return imp.namespace === RATES ? rates : undefined;
      },
    });
    expect(engine.evaluate(inputs, 'Quote').values.Quote).toBe(63);
    expect(asked.map(([imp, from]) => [imp.name, imp.locationURI, from])).toEqual([['rates', 'rates.dmn', 'Quote']]);
    expect(engine.importIssues).toEqual([]);
  });

  it('gives the inputs that a decision needs, with the inputs of the imported model', () => {
    const { engine } = load('quote.dmn');
    expect(engine.inputsOf('Quote').map((i) => [i.id, i.name, i.variable.name, i.variable.typeRef, i.localName, i.importName, i.modelNamespace])).toEqual([
      ['in_amount', 'Amount', 'Amount', 'number', undefined, undefined, undefined],
      [`${RATES}#in_customer`, 'rates.Customer', 'rates.Customer', 'rates.tCustomer', 'Customer', 'rates', RATES],
    ]);
    expect(engine.inputsOf('Partner check').map((i) => i.name)).toEqual(['Partner']);
    expect(engine.inputsOf().map((i) => i.name)).toEqual(['Amount', 'Partner', 'rates.Customer']);
    expect(engine.inputsOf('rates.Base rate').map((i) => i.name)).toEqual(['rates.Customer']);
    // The id and the name that inputsOf gives are both keys for the input values.
    const customer = engine.inputsOf('Quote')[1];
    expect(engine.evaluate({ Amount: 1000, [customer.id]: ann }, 'Quote').values.Quote).toBe(63);
    expect(engine.evaluate({ Amount: 1000, [customer.name]: ann }, 'Quote').values.Quote).toBe(63);
  });

  it('finds the types behind a qualified type name, so that a host can build a form', () => {
    const { engine } = load('quote.dmn');
    const customer = engine.findType('rates.tCustomer');
    expect(customer).toMatchObject({ importName: 'rates', modelNamespace: RATES });
    expect(customer!.type.components.map((c) => [c.name, c.typeRef])).toEqual([
      ['name', 'string'],
      ['region', 'tRegion'],
      ['loyalty years', 'number'],
    ]);
    // The type of a field is written as the imported model writes it. The import name says where to look.
    expect(engine.findType('tRegion')).toBeUndefined();
    expect(engine.findType('tRegion', customer!.importName)?.type.allowedValues?.text).toBe('"North", "South"');
    expect(engine.findType('rates.tNothing')).toBeUndefined();
  });

  it('does not change a model without imports', () => {
    const rates = read('rates.dmn');
    const engine = createEngine(rates);
    const r = engine.evaluate({ Customer: ann });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ 'Base rate': 0.07 });
    expect(r.decisions.d_base_rate).not.toHaveProperty('modelNamespace');
    expect(engine.inputsOf('Base rate')).toEqual([rates.drgElements[0]]);
    expect(engine.importIssues).toEqual([]);
  });
});

describe('a nested import', () => {
  it('evaluates through two models', () => {
    const { engine } = load('portfolio.dmn');
    const r = engine.evaluate({ Count: 3, 'one quote.Amount': 1000, 'one quote.rates.Customer': ann });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ 'one quote.rates.Base rate': 0.07, 'one quote.Quote': 63, Total: 189 });
    expect(r.decisions[`${RATES}#d_base_rate`]).toMatchObject({ qualifiedName: 'one quote.rates.Base rate', importName: 'one quote.rates', modelNamespace: RATES });
    expect(r.decisions[`${QUOTE}#d_quote`]).toMatchObject({ qualifiedName: 'one quote.Quote', importName: 'one quote', modelNamespace: QUOTE });
    expect(r.invocations).toMatchObject([{ elementId: `${RATES}#bkm_discount`, importName: 'one quote.rates', callerId: `${QUOTE}#d_quote` }]);
  });

  it('takes nested input values', () => {
    const { engine } = load('portfolio.dmn');
    const r = engine.evaluate({ Count: 3, 'one quote': { Amount: 1000, rates: { Customer: ann } } });
    expect(r.issues).toEqual([]);
    expect(r.values.Total).toBe(189);
  });

  it('gives the inputs of all models, with qualified names and types', () => {
    const { engine } = load('portfolio.dmn');
    expect(engine.inputsOf('Total').map((i) => [i.name, i.variable.typeRef, i.importName])).toEqual([
      ['Count', 'number', undefined],
      ['one quote.Amount', 'number', 'one quote'],
      ['one quote.rates.Customer', 'one quote.rates.tCustomer', 'one quote.rates'],
    ]);
    expect(engine.findType('one quote.rates.tCustomer')?.type.name).toBe('tCustomer');
    expect(engine.findType('tRegion', 'one quote.rates')?.type.name).toBe('tRegion');
  });

  it('says in which model a problem is', () => {
    const { model, imports } = load('portfolio.dmn');
    // Region "South" is taken out of the table of the rates model: no rule matches.
    const rates = imports[RATES];
    const base = rates.drgElements.find((e) => e.id === 'd_base_rate') as Decision;
    if (base.expression?.kind === 'decisionTable') base.expression.rules.pop();
    const r = createEngine(model, { imports }).evaluate({ Count: 3, 'one quote.Amount': 1000, 'one quote.rates.Customer': ann });
    expect(r.values.Total).toBe(null);
    expect(r.issues[0]).toMatchObject({ code: 'NO_RULE_MATCHED', elementId: `${RATES}#d_base_rate`, elementName: 'Base rate', importName: 'one quote.rates', modelNamespace: RATES });
  });

  it('reports a missing model of the inner import', () => {
    const portfolio = read('portfolio.dmn');
    const quote = read('quote.dmn');
    const issues = validateModel(portfolio, { imports: { [QUOTE]: quote } });
    expect(issues).toMatchObject([{ severity: 'error', code: 'IMPORT_MISSING', elementId: 'imp_rates', elementName: 'rates', importName: 'one quote', modelNamespace: QUOTE }]);
    const r = createEngine(portfolio, { imports: { [QUOTE]: quote } }).evaluate({ Count: 1 });
    expect(r.values.Total).toBe(null);
    expect(r.issues.filter((i) => i.severity === 'error').map((i) => [i.code, i.elementId])).toEqual([['IMPORT_MISSING', `${QUOTE}#d_quote`]]);
  });
});

describe('the same model imported twice', () => {
  it('means the same elements under both names', () => {
    const { engine } = load('compare.dmn');
    for (const inputs of [{ 'first.Customer': ann }, { 'second.Customer': ann }, { second: { Customer: ann } }, { [`${RATES}#Customer`]: ann }, { 'first.Customer': ann, 'second.Customer': ann }]) {
      const r = engine.evaluate(inputs);
      expect(r.issues).toEqual([]);
      expect(r.values.Both).toEqual(['Ann', 'Ann', 0.14]);
    }
    // One input, so the host asks for it once.
    expect(engine.inputsOf('Both').map((i) => [i.name, i.id])).toEqual([['first.Customer', `${RATES}#in_customer`]]);
  });

  it('warns when the two names get different values', () => {
    const { engine } = load('compare.dmn');
    const r = engine.evaluate({ 'first.Customer': ann, 'second.Customer': bo });
    expect(r.values.Both).toEqual(['Ann', 'Ann', 0.14]);
    expect(r.issues).toMatchObject([{ severity: 'warning', code: 'INPUT_CONFLICT', elementId: `${RATES}#in_customer` }]);
    expect(r.issues[0].message).toBe('The input "first.Customer" got different values under different names. It is one input, so the first value is used.');
  });
});

describe('an import without a name', () => {
  it('puts the names of the imported model into the model', () => {
    const { model, imports, engine } = load('plain.dmn');
    expect(validateModel(model, { imports })).toEqual([]);
    const r = engine.evaluate({ Customer: ann, 'Second customer': bo });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ 'Base rate': 0.07, 'Rate text': 'Ann (South) pays 0.07, like Bo' });
    expect(r.decisions[`${RATES}#d_base_rate`]).toMatchObject({ name: 'Base rate', importName: '', modelNamespace: RATES });
    expect(engine.inputsOf('Rate text').map((i) => [i.name, i.variable.typeRef, i.modelNamespace])).toEqual([
      ['Second customer', 'tCustomer', undefined],
      ['Customer', 'tCustomer', RATES],
    ]);
    expect(engine.findType('tCustomer')?.modelNamespace).toBe(RATES);
  });

  it('lets an element of the model itself win over an imported element with the same name', () => {
    const { model, imports } = load('plain.dmn');
    model.drgElements.push(decision('Base rate', '0.5'), decision('Uses rate', 'Base rate * 2', { decisions: ['d_Base rate'] }));
    const issues = validateModel(model, { imports });
    expect(issues).toMatchObject([{ severity: 'warning', code: 'IMPORT_NAME_CLASH', elementId: 'imp_rates' }]);
    expect(issues[0].message).toBe('The model "Plain" and the model "Rates", which it imports without a name, both have an element "Base rate". The name means the element of "Plain".');
    const r = createEngine(model, { imports }).evaluate({ Customer: ann, 'Second customer': bo });
    expect(r.values).toMatchObject({ 'Base rate': 0.5, 'Uses rate': 1 });
  });
});

describe('problems with imports', () => {
  it('reports an import that was not supplied, once, and does not guess about its names', () => {
    const quote = read('quote.dmn');
    const issues = validateModel(quote);
    expect(issues).toEqual([
      {
        severity: 'error',
        code: 'IMPORT_MISSING',
        message: 'The model "Quote" imports the model "rates" (namespace https://example.org/dmn/rates, file rates.dmn), but that model is not loaded. Add the file of that model.',
        elementId: 'imp_rates',
        elementName: 'rates',
      },
    ]);
    expect(createEngine(quote).importIssues).toEqual(issues);
  });

  it('gives null with a clear problem for a decision that needs a missing import', () => {
    const r = createEngine(read('quote.dmn')).evaluate({ Amount: 1000, Partner: bo });
    expect(r.ok).toBe(false);
    expect(r.values).toEqual({ Quote: null, Band: null, 'Partner check': bo, 'Partner rate': null });
    expect(r.issues.map((i) => [i.code, i.elementId])).toEqual([
      ['IMPORT_MISSING', 'd_quote'],
      ['IMPORT_MISSING', 'd_band'],
      ['IMPORT_MISSING', 'd_partner_rate'],
    ]);
    expect(r.issues[0].message).toBe(
      '"Quote" needs an element of an imported model, so it has no result. The model "Quote" imports the model "rates" (namespace https://example.org/dmn/rates, file rates.dmn), but that model is not loaded. Add the file of that model.',
    );
  });

  it('reports a supplied model with another namespace', () => {
    const quote = read('quote.dmn');
    const pong = read('pong.dmn');
    for (const imports of [{ [RATES]: pong }, () => pong]) {
      const issues = validateModel(quote, { imports });
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ severity: 'error', code: 'IMPORT_NAMESPACE_MISMATCH', elementId: 'imp_rates', elementName: 'rates' });
      expect(issues[0].message).toBe(
        'The import "rates" (namespace https://example.org/dmn/rates, file rates.dmn) of the model "Quote" got a model with another namespace: "Pong" has the namespace https://example.org/dmn/pong. Correct the namespace of the import, or choose the right file.',
      );
      const r = createEngine(quote, { imports }).evaluate({ Amount: 1 }, 'Quote');
      expect(r.values.Quote).toBe(null);
      expect(codes(r.issues)).toEqual(['IMPORT_NAMESPACE_MISMATCH']);
    }
  });

  it('reports a requirement line to an element that the imported model does not have', () => {
    const { model, imports } = load('quote.dmn');
    const quote = model.drgElements.find((e) => e.id === 'd_quote') as Decision;
    quote.informationRequirements[2].requiredDecision = `${RATES}#d_gone`;
    const issues = validateModel(model, { imports });
    expect(issues.map((i) => [i.code, i.elementId])).toEqual([
      ['IMPORT_ELEMENT_MISSING', 'd_quote'],
      ['UNKNOWN_NAME', 'd_quote'],
    ]);
    expect(issues[0].message).toBe('"Quote" needs the element with the id "d_gone" of the imported model "rates", but that model has no element with this id.');
    expect(issues[1].message).toBe('The name "rates.Base rate" is not known here. Draw a requirement line from "rates.Base rate" to "Quote".');
    const r = createEngine(model, { imports }).evaluate({ Amount: 1000, 'rates.Customer': ann }, 'Quote');
    expect(r.values.Quote).toBe(null);
    expect(codes(r.issues)).toContain('IMPORT_ELEMENT_MISSING');
  });

  it('reports a requirement line into a model that is not imported, and a line of the wrong kind', () => {
    const rates = read('rates.dmn');
    const m = importing(decision('A', '1', { decisions: ['https://example.org/dmn/other#d_x'] }), decision('B', '1', { decisions: [`${RATES}#in_customer`] }));
    const issues = validateModel(m, { imports: { [RATES]: rates } });
    expect(issues.map((i) => [i.code, i.elementId])).toEqual([
      ['BROKEN_LINK', 'd_A'],
      ['BROKEN_LINK', 'd_B'],
    ]);
    expect(issues[0].message).toBe('"A" has a requirement line to "https://example.org/dmn/other#d_x", but this model has no import for the namespace https://example.org/dmn/other.');
    expect(issues[1].message).toBe('"B" has a decision line to "Customer", but that is a input data element.');
  });

  it('knows qualified names in the name check, and asks for a requirement line when it is missing', () => {
    const rates = read('rates.dmn');
    const fine = importing(decision('Fine', 'rates.Base rate + rates.Loyalty discount(rates.Customer.loyalty years)', { inputs: [`${RATES}#in_customer`], decisions: [`${RATES}#d_base_rate`], knowledge: [`${RATES}#bkm_discount`] }));
    expect(validateModel(fine, { imports: { [RATES]: rates } })).toEqual([]);

    const m = importing(decision('No line', 'rates.Base rate * 2'), decision('Half', 'rates.Base rate + rates.Nothing', { decisions: [`${RATES}#d_base_rate`] }));
    const issues = validateModel(m, { imports: { [RATES]: rates } });
    expect(issues.map((i) => [i.code, i.elementId, i.message])).toEqual([
      ['UNKNOWN_NAME', 'd_No line', 'The name "rates" is not known here. "rates" is an imported model. Draw a requirement line from the element of "rates" that is needed to "No line".'],
      ['UNKNOWN_NAME', 'd_Half', 'The name "rates.Nothing" is not known here. The imported model "rates" has no element with this name.'],
    ]);
    expect(issues[1].span).toEqual({ start: 18, end: 31 });
  });

  it('knows imported types, and reports a type that the imported model does not have', () => {
    const rates = read('rates.dmn');
    const m = importing(
      { kind: 'inputData', id: 'in_a', name: 'A', variable: { name: 'A', typeRef: 'rates.tCustomer' } },
      { kind: 'inputData', id: 'in_b', name: 'B', variable: { name: 'B', typeRef: 'rates.tNothing' } },
    );
    const issues = validateModel(m, { imports: { [RATES]: rates } });
    expect(issues).toMatchObject([{ severity: 'warning', code: 'UNKNOWN_TYPE', elementId: 'in_b' }]);
    expect(issues[0].message).toBe('The type "rates.tNothing" of input "B" is not defined in the imported model "rates".');
    // Without the imported model the check cannot know the type, so it says nothing about it.
    expect(codes(validateModel(m))).toEqual(['IMPORT_MISSING']);
  });

  it('reports models that import each other, and still evaluates them', () => {
    const { model, imports, engine } = load('ping.dmn');
    const issues = validateModel(model, { imports });
    expect(issues).toEqual([
      {
        severity: 'warning',
        code: 'IMPORT_CYCLE',
        message: 'The models import each other in a loop: "Ping" → "Pong" → "Ping". Take one of these imports away.',
        elementId: 'imp_ping',
        elementName: 'ping',
        importName: 'pong',
        modelNamespace: 'https://example.org/dmn/pong',
      },
    ]);
    const r = engine.evaluate({});
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ 'Ping value': 1, 'pong.Pong value': 11, Sum: 111 });
  });

  it('reports a model that imports itself, and a loop of decisions through two models', () => {
    const self = read('ping.dmn');
    self.imports = [{ id: 'imp_self', name: 'me', namespace: self.namespace, importType: DMN15 }];
    self.drgElements = self.drgElements.filter((e) => e.id === 'd_ping');
    expect(validateModel(self)).toMatchObject([{ severity: 'warning', code: 'IMPORT_CYCLE', message: 'The model "Ping" imports itself.' }]);
    expect(createEngine(self).evaluate({}).values).toEqual({ 'Ping value': 1 });

    const { model, imports } = load('ping.dmn');
    const ping = model.drgElements.find((e) => e.id === 'd_ping') as Decision;
    ping.informationRequirements = [{ requiredDecision: 'https://example.org/dmn/pong#d_pong' }];
    ping.expression = { kind: 'literal', text: 'pong.Pong value + 1' };
    const issues = validateModel(model, { imports });
    expect(codes(issues)).toEqual(['IMPORT_CYCLE', 'CYCLE']);
    expect(issues[1].message).toBe('There is a loop in the requirements: Ping value → pong.Pong value → Ping value. A decision cannot need itself.');
    const r = createEngine(model, { imports }).evaluate({}, 'Ping value');
    expect(r.values['Ping value']).toBe(null);
    expect(codes(r.issues)).toContain('CYCLE');
  });

  it('reports names that mean two things', () => {
    const rates = read('rates.dmn');
    const clash = importing(decision('rates', '1'));
    const issues = validateModel(clash, { imports: { [RATES]: rates } });
    expect(issues).toMatchObject([{ severity: 'error', code: 'IMPORT_NAME_CLASH', elementId: 'imp' }]);
    expect(issues[0].message).toBe('The import "rates" of the model "Importing" has the same name as the decision "rates". Give one of them another name.');

    const two = importing();
    two.imports.push({ id: 'imp2', name: 'rates', namespace: QUOTE, importType: DMN15 });
    const twice = validateModel(two, { imports: { [RATES]: rates, [QUOTE]: read('quote.dmn') } });
    expect(twice).toMatchObject([{ severity: 'error', code: 'IMPORT_NAME_CLASH', elementId: 'imp2' }]);
    expect(twice[0].message).toBe('The model "Importing" has two imports with the name "rates" for two different models. Give one of them another name.');
  });
});

describe('other functions with imports', () => {
  it('gives the names of the imported models to the FEEL parser', () => {
    const { model, imports } = load('quote.dmn');
    const names = modelNames(model, { imports });
    expect(names).toEqual(expect.arrayContaining(['rates', 'Base rate', 'Loyalty discount', 'loyalty years', 'years of loyalty', 'Partner rate']));
    expect(modelNames(model)).not.toContain('Loyalty discount');
  });

  it('checks a table whose input has an imported type', () => {
    const rates = read('rates.dmn');
    const m = importing({
      kind: 'decision',
      id: 'd_t',
      name: 'Zone',
      variable: { name: 'Zone' },
      informationRequirements: [{ requiredInput: `${RATES}#in_customer` }],
      knowledgeRequirements: [],
      authorityRequirements: [],
      expression: {
        kind: 'decisionTable',
        hitPolicy: 'UNIQUE',
        inputs: [{ expression: { kind: 'literal', text: 'rates.Customer.region' } }],
        outputs: [{}],
        annotations: [],
        rules: [{ inputEntries: [{ text: '"North"' }], outputEntries: [{ text: '1' }], annotationEntries: [] }],
      },
    });
    const analysis = analyzeTable(m, 'd_t', { imports: { [RATES]: rates } });
    expect(analysis.status).toBe('problems');
    expect(analysis.gaps.map((g) => g.cells)).toEqual([['"South"']]);
    // Without the imported model the allowed values are not known.
    expect(analyzeTable(m, 'd_t').gaps.map((g) => g.cells)).not.toEqual([['"South"']]);
  });
});

describe('reading and writing models with imports', () => {
  const versions: [string, string][] = [
    ['1.2', 'http://www.omg.org/spec/DMN/20180521/MODEL/'],
    ['1.3', 'https://www.omg.org/spec/DMN/20191111/MODEL/'],
    ['1.4', 'https://www.omg.org/spec/DMN/20211108/MODEL/'],
    ['1.5', DMN15],
  ];
  const files = ['rates.dmn', 'quote.dmn', 'portfolio.dmn', 'compare.dmn', 'plain.dmn'];

  for (const [version, namespace] of versions) {
    it(`keeps imports, references into imports and qualified types from DMN ${version} to DMN 1.6`, () => {
      const before = new Map<string, DmnModel>();
      const after = new Map<string, DmnModel>();
      for (const file of files) {
        const parsed = parseDmn(text(file).split(DMN15).join(namespace));
        expect(parsed.issues).toEqual([]);
        expect(parsed.model!.sourceVersion).toBe(version);
        const xml = serializeDmn(parsed.model!);
        expect(xml).toContain(`xmlns="${DMN16.model}"`);
        const again = parseDmn(xml);
        expect(again.issues).toEqual([]);
        expect(again.model!.sourceVersion).toBe('1.6');
        expect(again.model!.imports).toEqual(parsed.model!.imports);
        expect(again.model!.drgElements).toEqual(parsed.model!.drgElements);
        expect(again.model!.itemDefinitions).toEqual(parsed.model!.itemDefinitions);
        // Writing it a second time gives the same text.
        expect(serializeDmn(again.model!)).toBe(xml);
        before.set(file, parsed.model!);
        after.set(file, again.model!);
      }

      const quoteXml = serializeDmn(before.get('quote.dmn')!);
      expect(quoteXml).toContain(`<import id="imp_rates" name="rates" namespace="${RATES}" locationURI="rates.dmn" importType="${namespace}"/>`);
      expect(quoteXml).toContain(`<requiredInput href="${RATES}#in_customer"/>`);
      expect(quoteXml).toContain(`<requiredDecision href="${RATES}#d_base_rate"/>`);
      expect(quoteXml).toContain(`<requiredKnowledge href="${RATES}#ds_rate"/>`);
      expect(quoteXml).toContain('<requiredInput href="#in_amount"/>');
      expect(quoteXml).toContain('typeRef="rates.tCustomer"');
      expect(serializeDmn(before.get('plain.dmn')!)).toContain(`<import id="imp_rates" name="" namespace="${RATES}"`);

      // The models that were written and read again give the same results.
      const run = (models: Map<string, DmnModel>, file: string, inputs: Record<string, unknown>) => {
        const all = [...models.values()];
        return createEngine(models.get(file)!, { imports: (imp) => all.find((m) => m.namespace === imp.namespace) }).evaluate(inputs);
      };
      const cases: [string, Record<string, unknown>][] = [
        ['quote.dmn', { Amount: 1000, Partner: bo, 'rates.Customer': ann }],
        ['portfolio.dmn', { Count: 3, 'one quote.Amount': 1000, 'one quote.rates.Customer': ann }],
        ['compare.dmn', { 'first.Customer': ann }],
        ['plain.dmn', { Customer: ann, 'Second customer': bo }],
      ];
      for (const [file, inputs] of cases) {
        const a = run(before, file, inputs);
        const b = run(after, file, inputs);
        expect(a.issues).toEqual([]);
        expect(b.issues).toEqual([]);
        expect(b.values).toEqual(a.values);
      }
      expect(run(after, 'portfolio.dmn', cases[1][1]).values.Total).toBe(189);
    });
  }

  it('reads a reference with the namespace of the model itself as a local reference', () => {
    const xml = text('rates.dmn').replace('href="#in_customer"/></informationRequirement>', `href="${RATES}#in_customer"/></informationRequirement>`);
    expect(xml).not.toBe(text('rates.dmn'));
    const model = parseDmn(xml).model!;
    expect((model.drgElements.find((e) => e.id === 'd_base_rate') as Decision).informationRequirements).toEqual([{ id: 'ir_1', requiredInput: 'in_customer' }]);
    expect(createEngine(model).evaluate({ Customer: ann }).values).toEqual({ 'Base rate': 0.07 });
  });
});
