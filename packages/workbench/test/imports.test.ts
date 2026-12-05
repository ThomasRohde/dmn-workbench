// Imported models: how the workbench sees their elements and types, the changes of the imports, loading
// them from the files of a workspace, and the file format of the shapes of imported nodes.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import type { DmnModel } from '../src/engine';
import { connect, fieldsOf, findByName, findByNameOrImported, findNode, findType, importedLinks, linksOf, neighbours, removeNode, renameNode, scopeFor, typeNames, allowedList, allowedLiterals, baseType } from '../src/model-ops';
import { edgeGeometry, syncDiagram, shapeOf } from '../src/diagram';
import { tryCall } from '../src/insight';
import { formStarter } from '../src/wizard/starter';
import { renameInSidecar } from '../src/wizard/sidecar-edit';
import { applyOperations } from '../src/proposals';
import { parseTests } from '../src/tests-file';
import { idSeenFrom, importedByName, importedElements, importedInfo, importedNode, importedOnDiagram, importedTypeNames, setImportedModels, dmnImports } from '../src/imports/registry';
import {
  addImport, describeImportChanges, freeImportName, importNameProblem, relativeLocation, removeImport, renameImport, replaceImportName, resolveLocation,
  safeImportName, setImportLocation, usesOfImport,
} from '../src/imports/ops';
import { loadImports, mergeImportIssues, importsSignature, type FileAccess } from '../src/imports/load';

// the tests must not depend on the line endings of the checkout
const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const QUOTE = sample('quote-with-rates.dmn'), RATES = sample('rates.dmn');
const NS = 'https://example.org/dmn/rates';
const parse = (xml: string) => engine.parseDmn(xml).model as DmnModel;
const quote = () => parse(QUOTE);
const tests = () => parseTests(sample('quote-with-rates.tests.yaml')).doc;

beforeEach(() => setImportedModels({ [NS]: parse(RATES) }));

describe('elements of an imported model', () => {
  it('have the id namespace#id and the qualified name', () => {
    const m = quote();
    const rate = importedNode(m, `${NS}#d_base_rate`)!;
    expect(rate.name).toBe('rates.Base rate');
    expect(rate.kind).toBe('decision');
    expect(importedInfo(rate)).toMatchObject({ importName: 'rates', namespace: NS, localId: 'd_base_rate', localName: 'Base rate' });
    expect(findNode(m, `${NS}#d_base_rate`)).toBe(rate);
    expect(importedByName(m, 'rates.Base rate')).toBe(rate);
    expect(findByNameOrImported(m, 'rates.base rate')).toBe(rate);
    expect(findByName(m, 'rates.Base rate')).toBeUndefined(); // the plain lookup is for elements that can be changed
  });

  it('cannot be changed', () => {
    const rate = importedNode(quote(), `${NS}#d_base_rate`)!;
    expect(Object.isFrozen(rate)).toBe(true);
    expect(() => { (rate as { name: string }).name = 'x'; }).toThrow();
    expect(renameNode(quote(), null, rate.id, 'Other')).toMatch(/imported/);
  });

  it('write the type of an imported input as the importing model must write it', () => {
    const m = quote();
    const customer = importedNode(m, `${NS}#in_customer`)!;
    expect(customer.kind === 'inputData' && customer.variable.typeRef).toBe('rates.tCustomer');
    expect(fieldsOf(m, 'rates.tCustomer').map(f => [f.name, f.typeRef])).toEqual([['name', 'string'], ['region', 'rates.tRegion'], ['loyalty years', 'number']]);
    expect(allowedList(m, 'rates.tRegion')).toEqual(['North', 'South', 'West']);
    // a number that a JavaScript number cannot keep stays as it is written
    expect(allowedList(m, 'number', '9007199254740993, 5')).toEqual(['9007199254740993', 5]);
    // also a large whole number that ends in zeros (10 to the power 60)
    const big = '1' + '0'.repeat(60);
    expect(allowedList(m, 'number', `${big}, 900719925474099, 0.5`)).toEqual([big, 900719925474099, 0.5]);
    // a type without a base type: the engine keeps a text as a text there, so the value stays a number
    expect(allowedList(m, undefined, '1234567890123456, 5')).toEqual([1234567890123456, 5]);
    // as FEEL text it is still a number, and a text keeps its quotes
    expect(allowedLiterals(m, undefined, '1234567890123456, 5, "Low"')).toEqual(['1234567890123456', '5', '"Low"']);
    expect(allowedLiterals(m, undefined, '>= 18')).toEqual([]);
    expect(baseType(m, 'rates.tRegion')).toBe('string');
    expect(findType(m, 'tCustomer')).toBeUndefined();
    expect(importedTypeNames(m)).toEqual(['rates.tRegion', 'rates.tCustomer']);
    expect(typeNames(m)).toContain('rates.tCustomer');
  });

  it('are the palette of an import: decisions, inputs, functions and decision services', () => {
    const m = quote();
    expect(importedElements(m, dmnImports(m)[0]).map(e => [e.kind, e.name])).toEqual([['inputData', 'rates.Customer'], ['decision', 'rates.Base rate'], ['bkm', 'rates.Loyalty discount']]);
  });

  it('are on the Map when a line points to them or when they have a shape', () => {
    const m = quote();
    expect(importedOnDiagram(m).map(n => n.name).sort()).toEqual(['rates.Base rate', 'rates.Customer', 'rates.Loyalty discount']);
    syncDiagram(m);
    expect(shapeOf(m, `${NS}#in_customer`)).toBeTruthy();
    expect(linksOf(m).filter(l => l.source.startsWith(NS)).map(l => [l.kind, l.target]).sort()).toEqual([['information', 'd_band'], ['information', 'd_discount'], ['information', 'd_price'], ['knowledge', 'd_discount']]);
    const n = neighbours(m, 'd_price');
    expect(n.reads.map(x => x.name)).toEqual(['Order', 'rates.Base rate', 'Discount']);
    expect(neighbours(m, `${NS}#in_customer`).usedBy.map(x => x.name).sort()).toEqual(['Customer band', 'Discount', 'rates.Base rate']);
  });

  it('give the scope of a decision qualified names, with the fields of imported types', () => {
    const m = quote();
    const scope = scopeFor(m, findNode(m, 'd_discount'));
    expect(scope.map(s => `${s.kind} ${s.name}`)).toEqual([
      'input rates.Customer', 'field rates.Customer.name', 'field rates.Customer.region', 'field rates.Customer.loyalty years', 'function rates.Loyalty discount',
    ]);
    expect(scope.find(s => s.kind === 'function')!.params).toEqual(['years']);
    expect(scope.find(s => s.name === 'rates.Customer.region')!.path).toEqual(['rates.Customer', 'region']);
  });

  it('are stand-ins while the imported model is not loaded, so the Map keeps its nodes', () => {
    setImportedModels({});
    const m = quote();
    const customer = importedNode(m, `${NS}#in_customer`)!;
    expect(customer.kind).toBe('inputData');
    expect(importedInfo(customer)!.missing).toBe(true);
    expect(importedNode(m, `${NS}#bkm_discount`)!.kind).toBe('bkm');
    syncDiagram(m);
    expect(m.diagrams[0].shapes.filter(s => s.dmnElementRef.includes('#'))).toHaveLength(3);
    expect(importedNode(m, 'https://example.org/other#x')).toBeUndefined();
  });
});

describe('lines to imported elements', () => {
  it('a connection from an imported decision makes a requirement with namespace#id', () => {
    const m = quote();
    expect(connect(m, `${NS}#d_base_rate`, 'd_band')).toBeNull();
    const band = findNode(m, 'd_band')!;
    expect(band.kind === 'decision' && band.informationRequirements.map(r => r.requiredDecision ?? r.requiredInput)).toContain(`${NS}#d_base_rate`);
    expect(engine.serializeDmn(m)).toContain(`<requiredDecision href="${NS}#d_base_rate"/>`);
  });

  it('a drag the other way gives the same line: the imported element cannot have a requirement', () => {
    const m = quote();
    expect(connect(m, 'd_band', `${NS}#d_base_rate`)).toBeNull();
    expect(linksOf(m).some(l => l.source === `${NS}#d_base_rate` && l.target === 'd_band')).toBe(true);
  });

  it('refuses a line between two imported elements, and a line that an imported element cannot give', () => {
    const m = quote();
    expect(connect(m, `${NS}#in_customer`, `${NS}#d_base_rate`)).toMatch(/Both elements are imported/);
    expect(connect(m, 'in_order', `${NS}#d_base_rate`)).toMatch(/imported/);
  });

  it('removing an imported node takes its shape and the lines to it, and nothing else', () => {
    const m = quote();
    syncDiagram(m);
    removeNode(m, `${NS}#in_customer`);
    syncDiagram(m);
    expect(shapeOf(m, `${NS}#in_customer`)).toBeUndefined();
    expect(linksOf(m).some(l => l.source === `${NS}#in_customer`)).toBe(false);
    expect(importedByName(m, 'rates.Customer')).toBeTruthy(); // the element is still in its own model
    expect(m.drgElements).toHaveLength(4);
  });
});

describe('the shapes of imported nodes in the file', () => {
  it('are written with a namespace prefix and read back as namespace#id', () => {
    const m = quote();
    syncDiagram(m);
    const xml = engine.serializeDmn(m);
    expect(xml).toContain('xmlns:rates="https://example.org/dmn/rates"');
    expect(xml).toContain('dmnElementRef="rates:in_customer"');
    expect(xml).not.toContain('dmnElementRef="https://');
    expect(m.diagrams[0].shapes.some(s => s.dmnElementRef === `${NS}#in_customer`)).toBe(true); // the model in the workbench is not touched
    const back = parse(xml);
    expect(back.diagrams[0].shapes.map(s => s.dmnElementRef).filter(r => r.includes('#')).sort()).toEqual([`${NS}#bkm_discount`, `${NS}#d_base_rate`, `${NS}#in_customer`]);
    expect(back.diagrams[0].shapes.find(s => s.dmnElementRef === `${NS}#in_customer`)!.bounds).toEqual(shapeOf(m, `${NS}#in_customer`)!.bounds);
    expect(engine.serializeDmn(back)).toBe(xml);
  });

  it('the sample file has its imported nodes where its diagram puts them', () => {
    const m = quote();
    expect(m.diagrams[0].shapes.find(s => s.dmnElementRef === NS + '#in_customer')?.bounds).toEqual({ x: 500, y: 290, width: 150, height: 40 });
    const before = JSON.stringify(m.diagrams[0].shapes);
    syncDiagram(m);
    expect(JSON.stringify(m.diagrams[0].shapes)).toBe(before); // nothing is laid out again
  });

  it('use a safe prefix when the name of the import is not one', () => {
    const m = quote();
    m.imports[0].name = 'shared rates';
    m.namespaces = { dmndi2: 'urn:x' };
    syncDiagram(m);
    const xml = engine.serializeDmn(m);
    expect(xml).toContain('xmlns:shared_rates="https://example.org/dmn/rates"');
    expect(parse(xml).diagrams[0].shapes.some(s => s.dmnElementRef === `${NS}#d_base_rate`)).toBe(true);
  });

  it('a model without imported nodes is written as before', () => {
    const loan = parse(sample('loan-pre-approval.dmn'));
    expect(engine.serializeDmn(loan)).not.toContain('xmlns:included');
  });
});

describe('the engine gets the imported models', () => {
  it('checks and evaluates the quote sample', () => {
    const m = quote();
    expect(engine.validateModel(m).filter(i => i.severity === 'error')).toEqual([]);
    const result = engine.createEngine(m).evaluate(tests().cases[1].inputs);
    expect(result.values).toMatchObject({ Price: 996, Discount: 0.1, 'rates.Base rate': 0.09 });
    expect(engine.inputsFor(m).map(i => [i.name, i.variable.typeRef])).toEqual([['Order', 'tOrder'], ['rates.Customer', 'rates.tCustomer']]);
    expect(engine.checkFeel('rates.Base rate + rates.Loyalty discount(1)').filter(i => i.severity === 'error')).toEqual([]);
    expect(engine.analyzeTable(m, 'd_band').status).toBe('complete');
  });

  it('reports the missing model when it is not loaded', () => {
    setImportedModels({});
    const m = quote();
    expect(engine.validateModel(m).map(i => i.code)).toContain('IMPORT_MISSING');
    expect(engine.inputsFor(m).map(i => i.name)).toContain('Order');
  });

  it('all sample test cases of the quote model pass', () => {
    const m = quote();
    const runner = engine.createEngine(m);
    for (const c of tests().cases) {
      const values = runner.evaluate(c.inputs).values;
      for (const [name, expected] of Object.entries(c.expect)) expect([c.name, name, values[name]]).toEqual([c.name, name, expected]);
    }
  });
});

describe('paths and names', () => {
  it('resolves a locationURI from the folder of the model', () => {
    expect(resolveLocation('models/quote.dmn', 'rates.dmn')).toBe('models/rates.dmn');
    expect(resolveLocation('models/a/quote.dmn', '../shared/rates.dmn')).toBe('models/shared/rates.dmn');
    expect(resolveLocation('quote.dmn', './sub/rates%20old.dmn')).toBe('sub/rates old.dmn');
    expect(resolveLocation('quote.dmn', '../rates.dmn')).toBeNull();
    expect(resolveLocation('quote.dmn', 'https://example.org/rates.dmn')).toBeNull();
    expect(resolveLocation('quote.dmn', '')).toBeNull();
    expect(resolveLocation('quote.dmn', undefined)).toBeNull();
  });

  it('writes a locationURI for a file of the workspace', () => {
    expect(relativeLocation('models/quote.dmn', 'models/rates.dmn')).toBe('rates.dmn');
    expect(relativeLocation('models/a/quote.dmn', 'models/shared/rates.dmn')).toBe('../shared/rates.dmn');
    expect(relativeLocation('quote.dmn', 'shared/rates.dmn')).toBe('shared/rates.dmn');
    expect(relativeLocation('a/b/quote.dmn', 'rates.dmn')).toBe('../../rates.dmn');
    for (const [from, to] of [['models/a/quote.dmn', 'models/shared/rates.dmn'], ['a/b/q.dmn', 'r.dmn'], ['q.dmn', 'x/y/r.dmn']]) expect(resolveLocation(from, relativeLocation(from, to))).toBe(to);
  });

  it('makes a safe name for an import from the name of a model', () => {
    expect(safeImportName('Rates')).toBe('rates');
    expect(safeImportName('Shared rates (2026)')).toBe('shared_rates_2026');
    expect(safeImportName('2026 rates.dmn')).toBe('m_2026_rates');
    expect(safeImportName('  ')).toBe('imported');
    const m = quote();
    expect(freeImportName(m, 'Rates')).toBe('rates2');
    expect(freeImportName(m, 'Order')).toBe('order');
    expect(importNameProblem(m, 'Order')).toMatch(/element with the name/);
    expect(importNameProblem(m, 'rates')).toMatch(/Another import/);
    expect(importNameProblem(m, 'rates', m.imports[0])).toBeNull();
    expect(importNameProblem(m, 'a.b')).toMatch(/letters/);
    expect(importNameProblem(m, '')).toMatch(/Give the import a name/);
  });
});

describe('changes of the imports', () => {
  it('adds an import with name, namespace and locationURI', () => {
    const m = parse(sample('order-price.dmn'));
    expect(addImport(m, { name: 'rates', namespace: NS, locationURI: 'rates.dmn' })).toBeNull();
    expect(m.imports).toHaveLength(1);
    const xml = engine.serializeDmn(m);
    expect(xml).toMatch(/<import [^>]*name="rates"[^>]*namespace="https:\/\/example.org\/dmn\/rates"[^>]*locationURI="rates.dmn"/);
    expect(dmnImports(parse(xml))).toHaveLength(1);
    expect(addImport(m, { name: 'again', namespace: NS })).toMatch(/imported already/);
    expect(addImport(m, { name: 'self', namespace: m.namespace })).toMatch(/cannot import itself/);
    expect(importedByName(m, 'rates.Base rate')).toBeTruthy();
  });

  it('renames an import in FEEL, in types and in the tests', () => {
    const m = quote(), t = tests();
    m.drgElements.push({ kind: 'inputData', id: 'in_partner', name: 'Partner', variable: { name: 'Partner', typeRef: 'rates.tCustomer' } });
    m.itemDefinitions.unshift({ id: 't_pair', name: 'tPair', isCollection: false, components: [{ id: 't_pair_a', name: 'first', typeRef: 'rates.tRegion', isCollection: false, components: [] }] });
    expect(renameImport(m, t, 'rates', 'shared')).toBeNull();
    expect(m.imports[0].name).toBe('shared');
    const text = JSON.stringify(m.drgElements);
    expect(text).not.toMatch(/\brates\./);
    expect(text).toContain('shared.Loyalty discount(shared.Customer.loyalty years)');
    expect(text).toContain('Order.amount * (1 + shared.Base rate)');
    expect(text).toContain('"shared.tCustomer"');
    expect(m.itemDefinitions[0].components[0].typeRef).toBe('shared.tRegion');
    expect(Object.keys(t.cases[0].inputs)).toEqual(['Order', 'shared.Customer']);
    expect(Object.keys(t.cases[0].expect)).toEqual(['Discount', 'Customer band', 'Price', 'shared.Base rate']);
    // the lines still point to the same elements, and the model still works
    const result = engine.createEngine(m).evaluate(t.cases[1].inputs);
    expect(engine.validateModel(m).filter(i => i.severity === 'error')).toEqual([]);
    expect(result.values).toMatchObject({ Price: 996, 'shared.Base rate': 0.09 });
    expect(describeImportChanges(quote(), m)).toEqual([{ kind: 'change', text: 'The import "rates" gets the name "shared"' }]);
  });

  it('renames only the import name: not text in quotes, not a field, not a longer word', () => {
    expect(replaceImportName('rates.Base rate + other rates.x + "rates.y" + a.rates.z + xrates.q + rates .Customer', 'rates', 'r'))
      .toBe('r.Base rate + other r.x + "rates.y" + a.rates.z + xrates.q + r.Customer');
    expect(replaceImportName('rates', 'rates', 'r')).toBe('rates');
  });

  it('refuses a name that is used', () => {
    const m = quote();
    expect(renameImport(m, null, 'rates', 'Order')).toMatch(/element with the name/);
    expect(renameImport(m, null, 'nope', 'x')).toMatch(/no import/);
    expect(m.imports[0].name).toBe('rates');
  });

  it('lists where an import is used, and refuses to remove it while it is', () => {
    const m = quote(), t = tests();
    const uses = usesOfImport(m, t, 'rates');
    expect(uses.filter(u => u.kind === 'requirement').map(u => u.text)).toEqual([
      '"Discount" has a line to rates.Customer', '"Discount" has a line to rates.Loyalty discount', '"Price" has a line to rates.Base rate', '"Customer band" has a line to rates.Customer',
    ]);
    expect(uses.filter(u => u.kind === 'feel')).toHaveLength(3);
    expect(uses.filter(u => u.kind === 'test')).toHaveLength(3);
    const error = removeImport(m, t, 'rates');
    expect(error).toMatch(/still used: "Discount" has a line to rates.Customer/);
    expect(m.imports).toHaveLength(1);
  });

  it('removes an import with its uses: lines, shapes, types and test values', () => {
    const m = quote(), t = tests();
    const order = findNode(m, 'in_order')!;
    if (order.kind === 'inputData') order.variable.typeRef = 'rates.tCustomer';
    syncDiagram(m);
    expect(removeImport(m, t, 'rates', true)).toBeNull();
    syncDiagram(m);
    expect(m.imports).toHaveLength(0);
    expect(linksOf(m).map(l => l.source)).toEqual(['in_order', 'd_discount']);
    expect(m.diagrams[0].shapes.some(s => s.dmnElementRef.includes('#'))).toBe(false);
    expect(order.kind === 'inputData' && order.variable.typeRef).toBeUndefined();
    expect(Object.keys(t.cases[0].inputs)).toEqual(['Order']);
    expect(Object.keys(t.cases[0].expect)).toEqual(['Discount', 'Customer band', 'Price']);
    expect(engine.serializeDmn(m)).not.toContain('example.org/dmn/rates#');
  });

  it('removes an import that is not used at once', () => {
    const m = parse(sample('order-price.dmn'));
    addImport(m, { name: 'rates', namespace: NS, locationURI: 'rates.dmn' });
    expect(usesOfImport(m, null, 'rates')).toEqual([]);
    expect(removeImport(m, null, 'rates')).toBeNull();
    expect(m.imports).toHaveLength(0);
  });

  it('"Choose the file" sets the file, and the namespace of that file when it is another one', () => {
    const m = quote();
    syncDiagram(m);
    expect(setImportLocation(m, 'rates', 'shared/rates-2.dmn')).toBeNull();
    expect(m.imports[0]).toMatchObject({ locationURI: 'shared/rates-2.dmn', namespace: NS });
    expect(setImportLocation(m, 'rates', 'other.dmn', 'urn:other')).toBeNull();
    expect(m.imports[0].namespace).toBe('urn:other');
    expect(linksOf(m).filter(l => l.source.includes('#')).every(l => l.source.startsWith('urn:other#'))).toBe(true);
    expect(m.diagrams[0].shapes.filter(s => s.dmnElementRef.includes('#')).every(s => s.dmnElementRef.startsWith('urn:other#'))).toBe(true);
  });

  it('a proposal can add an import and a line to one of its elements', () => {
    const m = parse(sample('order-price.dmn'));
    const price = m.drgElements.find(e => e.kind === 'decision')!;
    applyOperations(m, { cases: [] }, [
      { op: 'add_import', name: 'rates', namespace: NS, locationURI: 'rates.dmn' },
      { op: 'add_requirement', element: price.name, requires: 'rates.Base rate' },
    ]);
    expect(linksOf(m).some(l => l.source === `${NS}#d_base_rate` && l.target === price.id)).toBe(true);
    expect(describeImportChanges(parse(sample('order-price.dmn')), m)).toEqual([{ kind: 'add', text: 'New import "rates" (file rates.dmn)' }]);
    expect(() => applyOperations(m, { cases: [] }, [{ op: 'add_import', file: 'missing.dmn' }])).toThrow(/add_import needs "file"/);
    expect(() => applyOperations(m, { cases: [] }, [{ op: 'remove_import', import: 'rates' }])).toThrow(/still used/);
    applyOperations(m, { cases: [] }, [{ op: 'rename_import', import: 'rates', name: 'r' }, { op: 'remove_import', import: 'r', removeUses: true }]);
    expect(m.imports).toHaveLength(0);
  });
});

describe('loading the imported models from the workspace', () => {
  const workspace = (files: Record<string, string>): FileAccess & { reads: string[] } => {
    const reads: string[] = [];
    return {
      reads,
      index: async () => Object.keys(files).filter(p => p.endsWith('.dmn')).map(path => { const m = engine.parseDmn(files[path]).model; return { path, namespace: m?.namespace ?? '', name: m?.name ?? '' }; }),
      read: async path => { reads.push(path); return path in files ? files[path] : null; },
    };
  };

  it('reads the file that locationURI names, from the folder of the model', async () => {
    const files = workspace({ 'models/quote.dmn': QUOTE, 'models/rates.dmn': RATES });
    const loaded = await loadImports(quote(), 'models/quote.dmn', files);
    expect(loaded.issues).toEqual([]);
    expect(Object.keys(loaded.models)).toEqual([NS]);
    expect(loaded.paths).toEqual({ [NS]: 'models/rates.dmn' });
    expect(loaded.entries).toEqual([expect.objectContaining({ name: 'rates', state: 'loaded', path: 'models/rates.dmn', modelName: 'Rates', foundByNamespace: false })]);
  });

  it('searches the workspace by namespace when the file is missing or no file is named', async () => {
    const files = workspace({ 'a/quote.dmn': QUOTE, 'shared/other-name.dmn': RATES });
    const loaded = await loadImports(quote(), 'a/quote.dmn', files);
    expect(loaded.entries[0]).toMatchObject({ state: 'loaded', path: 'shared/other-name.dmn', foundByNamespace: true });
    const none = quote();
    delete none.imports[0].locationURI;
    expect((await loadImports(none, 'a/quote.dmn', files)).entries[0]).toMatchObject({ state: 'loaded', path: 'shared/other-name.dmn' });
  });

  it('says clearly that a file was not found', async () => {
    const loaded = await loadImports(quote(), 'models/quote.dmn', workspace({ 'models/quote.dmn': QUOTE }));
    expect(loaded.models).toEqual({});
    expect(loaded.entries[0]).toMatchObject({ state: 'missing' });
    expect(loaded.entries[0].message).toBe('The file "rates.dmn" was not found, and no other .dmn file of the workspace has this namespace.');
    expect(loaded.issues.map(i => i.code)).toEqual(['IMPORT_MISSING']);
  });

  it('says clearly that a file has another namespace', async () => {
    const files = workspace({ 'models/quote.dmn': QUOTE, 'models/rates.dmn': RATES.replace('namespace="https://example.org/dmn/rates"', 'namespace="https://example.org/dmn/rates-v2"') });
    const loaded = await loadImports(quote(), 'models/quote.dmn', files);
    expect(loaded.entries[0]).toMatchObject({ state: 'wrong-namespace', path: 'models/rates.dmn', modelName: 'Rates' });
    expect(loaded.entries[0].message).toMatch(/another namespace/);
    expect(loaded.issues.map(i => i.code)).toEqual(['IMPORT_NAMESPACE_MISMATCH']);
  });

  it('says that a file cannot be read', async () => {
    const loaded = await loadImports(quote(), 'models/quote.dmn', workspace({ 'models/quote.dmn': QUOTE, 'models/rates.dmn': '<not dmn' }));
    expect(loaded.entries[0].state).toBe('unreadable');
  });

  it('follows the imports of imported models, from their own folders', async () => {
    const top = QUOTE.replace('namespace="https://example.org/dmn/quote-with-rates"', 'namespace="urn:top"').replace('locationURI="rates.dmn"', 'locationURI="lib/mid.dmn"').replace('namespace="https://example.org/dmn/rates"', 'namespace="urn:mid"');
    const mid = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="mid" name="Mid" namespace="urn:mid"><import name="rates" namespace="${NS}" locationURI="deep/rates.dmn"/></definitions>`;
    const files = workspace({ 'top.dmn': top, 'lib/mid.dmn': mid, 'lib/deep/rates.dmn': RATES });
    const loaded = await loadImports(parse(top), 'top.dmn', files);
    expect(Object.keys(loaded.models).sort()).toEqual([NS, 'urn:mid']);
    expect(loaded.paths).toEqual({ 'urn:mid': 'lib/mid.dmn', [NS]: 'lib/deep/rates.dmn' });
    expect(loaded.entries).toHaveLength(1); // the list shows the imports of the open model only
  });

  it('reads nothing for a model without imports', async () => {
    const files = workspace({ 'loan.dmn': sample('loan-pre-approval.dmn') });
    const loaded = await loadImports(parse(sample('loan-pre-approval.dmn')), 'loan.dmn', files);
    expect(loaded).toEqual({ models: {}, paths: {}, issues: [], entries: [] });
    expect(files.reads).toEqual([]);
  });

  it('shows the load problem once: the same problem of the check is dropped', () => {
    setImportedModels({});
    const m = quote();
    const load = [{ severity: 'error' as const, code: 'IMPORT_NAMESPACE_MISMATCH', message: 'wrong', elementId: 'imp_rates', elementName: 'rates' }];
    const merged = mergeImportIssues(load, engine.validateModel(m));
    expect(merged[0]).toBe(load[0]);
    expect(merged.filter(i => i.code === 'IMPORT_MISSING')).toEqual([]);
    expect(mergeImportIssues([], engine.validateModel(m)).some(i => i.code === 'IMPORT_MISSING')).toBe(true);
  });

  it('knows when the imports must be loaded again', () => {
    const a = quote(), b = quote();
    expect(importsSignature(a)).toBe(importsSignature(b));
    b.imports[0].locationURI = 'other.dmn';
    expect(importsSignature(a)).not.toBe(importsSignature(b));
    expect(importsSignature(null)).toBe('');
  });
});

// version 1.1
describe('what the open model shows of an imported model', () => {
  const decision = (id: string, name: string, text: string) => ({ kind: 'decision', id, name, variable: { name }, informationRequirements: [], knowledgeRequirements: [], authorityRequirements: [], expression: { kind: 'literal', id: id + '_x', text } });

  it('the Map has the lines between two imported elements, and the file of the open model does not', () => {
    const m = quote();
    expect(importedLinks(m).map(l => [l.kind, l.source, l.target, l.imported])).toEqual([['information', `${NS}#in_customer`, `${NS}#d_base_rate`, true]]);
    expect(linksOf(m).some(l => l.imported)).toBe(false);
    syncDiagram(m);
    const drawn = edgeGeometry(m).filter(e => e.link.imported);
    expect(drawn.length).toBe(1);
    expect(drawn[0].points.length).toBeGreaterThanOrEqual(2);
    expect(m.diagrams[0].edges.some(e => e.dmnElementRef.startsWith('imported:'))).toBe(false);
    expect(engine.serializeDmn(m)).not.toContain('imported:');
    expect(neighbours(m, `${NS}#d_base_rate`).reads.map(x => x.name)).toEqual(['rates.Customer']);
  });

  it('a model that is imported under two names gives its elements under each name', () => {
    const m = quote();
    m.imports.push({ ...m.imports[0], id: 'imp_again', name: 'prices' });
    const [first, second] = dmnImports(m);
    expect(importedElements(m, first).map(e => e.name)).toEqual(['rates.Customer', 'rates.Base rate', 'rates.Loyalty discount']);
    expect(importedElements(m, second).map(e => e.name)).toEqual(['prices.Customer', 'prices.Base rate', 'prices.Loyalty discount']);
    // one element, one node on the Map: the same id under both names
    expect(importedElements(m, second).map(e => e.id)).toEqual(importedElements(m, first).map(e => e.id));
    expect(importedInfo(importedNode(m, `${NS}#d_base_rate`))).toMatchObject({ importName: 'rates', alsoAs: ['prices.Base rate'] });
    expect(importedInfo(importedElements(m, second)[1])).toMatchObject({ importName: 'prices', alsoAs: ['rates.Base rate'] });
    expect(importedInfo(importedNode(quote(), `${NS}#d_base_rate`))!.alsoAs).toBeUndefined();
  });

  it('an imported decision service names its decisions with the ids of the open model', () => {
    const rates = parse(RATES);
    (rates.drgElements as unknown[]).push({ kind: 'decisionService', id: 'ds_rating', name: 'Rating', variable: { name: 'Rating' }, outputDecisions: ['d_base_rate'], encapsulatedDecisions: [], inputDecisions: [], inputData: ['in_customer'] });
    setImportedModels({ [NS]: rates });
    const m = quote();
    const service = importedNode(m, `${NS}#ds_rating`)!;
    expect(service.kind).toBe('decisionService');
    const outputs = service.kind === 'decisionService' ? service.outputDecisions.map(id => findNode(m, idSeenFrom(service, id))) : [];
    expect(outputs.map(x => x && 'name' in x && x.name)).toEqual(['rates.Base rate']);
    expect(idSeenFrom(service, 'other#x')).toBe('other#x');
    expect(idSeenFrom(findNode(m, 'd_price'), 'in_order')).toBe('in_order');
  });

  it('the problems of an imported model are listed with the name of the model', () => {
    const rates = parse(RATES);
    (rates.drgElements as unknown[]).push(decision('d_bad', 'Bad', '1 +'), decision('d_odd', 'Odd', '1 + "a"'));
    setImportedModels({ [NS]: rates });
    const m = quote();
    expect(engine.validateModel(m).filter(i => i.elementName === 'Bad')).toEqual([]);
    const list = engine.importedModelIssues(m);
    const bad = list.find(i => i.elementName === 'Bad')!;
    expect(bad).toMatchObject({ severity: 'error', modelNamespace: NS, importName: 'rates', elementId: `${NS}#d_bad` });
    const odd = list.find(i => i.elementName === 'Odd')!;
    expect(odd).toMatchObject({ severity: 'warning', code: 'TYPE', modelNamespace: NS, importName: 'rates', elementId: `${NS}#d_odd` });
    // the model of the sample has no problem of its own
    setImportedModels({ [NS]: parse(RATES) });
    expect(engine.importedModelIssues(m)).toEqual([]);
  });

  it('"Try it" calls a function of an imported model through the open model', () => {
    const m = quote();
    const fn = findNode(m, `${NS}#bkm_discount`)!;
    expect(fn.kind === 'bkm' && fn.encapsulatedLogic?.parameters.map(p => p.name)).toEqual(['years']);
    expect(tryCall(m, fn.id, ['3'])).toMatchObject({ ok: true, value: 0.05 });
    expect(tryCall(m, fn.id, ['7'])).toMatchObject({ ok: true, value: 0.1 });
    expect(tryCall(m, fn.id, ['"x" +']).ok).toBe(false);
  });

  it('the wizard starter makes a step for an input of an imported model', () => {
    const text = formStarter(quote(), 'quote-with-rates.dmn');
    expect(text).toContain('  - input: Order');
    expect(text).toContain('  - input: rates.Customer');
    expect(text).toMatch(/- input: rates\.Customer[\s\S]*loyalty years: \{label: Loyalty years\}/);
    expect(text.indexOf('input: Order')).toBeLessThan(text.indexOf('input: rates.Customer'));
  });

  it('the rename of an import changes every qualified name in the sidecar, and no field path', () => {
    const side = ['schemaVersion: 1', 'model:', '  decision: Price', '  formalInputs: [rates.inner.Customer, Order]', 'steps:', '  - input: rates.Customer', '    fields:', '      loyalty years: {label: Years}', '      rates.x: {label: A field with a dot}',
      '  - input: rates.inner.Customer', '  - input: ratesheet.Other', 'results:', '  decisions:', '    rates.Base rate: {title: Rate}', ''].join('\n');
    const out = renameInSidecar(side, { decisions: [['rates.Base rate', 'prices.Base rate']], inputs: [['rates.Customer', 'prices.Customer']], fields: [], prefixes: [['rates', 'prices']] });
    expect(out).toContain('  - input: prices.Customer');
    expect(out).toContain('  - input: prices.inner.Customer');
    expect(out).toContain('formalInputs: [prices.inner.Customer, Order]');
    expect(out).toContain('    prices.Base rate: {title: Rate}');
    expect(out).toContain('      loyalty years: {label: Years}');
    expect(out).toContain('      rates.x: {label: A field with a dot}');
    expect(out).toContain('  - input: ratesheet.Other');
  });
});
