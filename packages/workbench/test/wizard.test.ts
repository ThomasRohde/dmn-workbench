import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { loadSidecar, validateWizard, type EngineApi } from '@dmn-workbench/wizard';
import type { DmnModel } from '../src/engine';
import { renameNode } from '../src/model-ops';
import { contextAt, pathAt, pathText } from '../src/wizard/yaml-context';
import { fieldsOfInput, modelFacts, resultValues } from '../src/wizard/facts';
import { formStarter, guidedStarter, yamlText } from '../src/wizard/starter';
import { applySidecarOperations, diffCounts, lineDiff, nameChanges, renameInSidecar } from '../src/wizard/sidecar-edit';
import { FORM_SCHEMA, GUIDED_SCHEMA, formatReference, looksGuided, nodeAt } from '../src/wizard/schema';

const samples = resolve(dirname(fileURLToPath(import.meta.url)), '../samples');
// the repository can be checked out with CRLF line ends: the tests work on "\n" only
const read = (name: string) => readFileSync(resolve(samples, name), 'utf8').replace(/\r\n/g, '\n');
const modelOf = (name: string) => engine.parseDmn(read(name)).model as unknown as DmnModel;
const api = engine as unknown as EngineApi;
const errors = (text: string, file: string) => validateWizard({ sidecarText: text, xml: read(file), fileName: file }, api).problems.filter(p => p.severity === 'error');

/** The context at the mark `|` in a text. */
const at = (marked: string) => { const pos = marked.indexOf('|'); const text = marked.replace('|', ''); return { ctx: contextAt(text, pos), path: pathAt(text, pos) }; };

describe('where the cursor is in the YAML', () => {
  it('finds the key path in block style', () => {
    expect(at('model:\n  de|').ctx).toMatchObject({ kind: 'key', path: ['model'], prefix: 'de' });
    expect(at('model:\n  decision: Pre|').ctx).toMatchObject({ kind: 'value', path: ['model', 'decision'], prefix: 'Pre' });
    expect(at('sch|').ctx).toMatchObject({ kind: 'key', path: [], prefix: 'sch' });
  });
  it('counts list entries', () => {
    const text = 'steps:\n  - input: Loan request\n    title: The loan\n  - input: Applicant\n    fields:\n      age: {label: Age}\n      |';
    expect(at(text).ctx).toMatchObject({ kind: 'key', path: ['steps', 1, 'fields'] });
    expect(at('steps:\n  - input: A\n  - in|').ctx).toMatchObject({ kind: 'key', path: ['steps', 1], prefix: 'in' });
    expect(at('steps:\n  - input: A\n  - input: |').ctx).toMatchObject({ kind: 'value', path: ['steps', 1, 'input'] });
    expect(at('steps:\n- input: A\n  title: |').ctx).toMatchObject({ kind: 'value', path: ['steps', 0, 'title'] });
  });
  it('reads one-line maps and lists', () => {
    const base = 'steps:\n  - input: A\n    fields:\n      monthly income: ';
    expect(at(base + '{label: Income, un|').ctx).toMatchObject({ kind: 'key', path: ['steps', 0, 'fields', 'monthly income'], prefix: 'un', flow: true });
    expect(at(base + '{label: Income, widget: ra|').ctx).toMatchObject({ kind: 'value', path: ['steps', 0, 'fields', 'monthly income', 'widget'], prefix: 'ra' });
    expect(at('record:\n  sections: [result, re|').ctx).toMatchObject({ kind: 'value', path: ['record', 'sections', 1], prefix: 're' });
    expect(at('results:\n  values:\n    Approved: {tone: |').ctx).toMatchObject({ kind: 'value', path: ['results', 'values', 'Approved', 'tone'] });
    // a list entry that is a flow map
    expect(at('navigation:\n  parts:\n    - {title: Scope, sta|').ctx).toMatchObject({ kind: 'key', path: ['navigation', 'parts', 0], prefix: 'sta', flow: true });
    expect(at('navigation:\n  parts:\n    - {title: A}\n    - {title: B, stages: [Sc|').ctx).toMatchObject({ kind: 'value', path: ['navigation', 'parts', 1, 'stages', 0], prefix: 'Sc' });
  });
  it('gives nothing inside a comment, and reads the whole key for help', () => {
    expect(at('model:   # the mo|').ctx).toBeNull();
    expect(at('presentation:\n  ti|tle: Loan').path).toEqual(['presentation', 'title']);
    expect(at('steps:\n  - input: A\n    fields:\n      age: {label: Age, un|it: years}').path).toEqual(['steps', 0, 'fields', 'age', 'unit']);
    expect(pathText(['steps', 0, 'fields', 'age'])).toBe('steps[0].fields.age');
  });
  it('agrees with the places in the real sample sidecars', () => {
    for (const file of ['loan-pre-approval.wizard.yaml', 'example-report-delivery.wizard.yaml']) {
      const text = read(file);
      const { positions } = loadSidecar(text);
      const lines = text.split('\n');
      let checked = 0;
      for (const [path, place] of positions) {
        if (!path || path.endsWith(']')) continue;
        const offset = lines.slice(0, place.line - 1).reduce((n, l) => n + l.length + 1, 0) + place.column - 1;
        const found = pathAt(text, offset + 1);
        // keys with a dot in them cannot be told apart in the text form of a path
        if (found && !found.some(p => typeof p === 'string' && p.includes('.'))) { expect(pathText(found), `${file} ${path}`).toBe(path); checked++; }
      }
      expect(checked).toBeGreaterThan(40);
    }
  });
});

describe('the format as data', () => {
  it('knows the keys of both modes', () => {
    expect(nodeAt(FORM_SCHEMA, ['steps', 0, 'fields', 'age', 'widget'])?.values).toContain('radio');
    expect(nodeAt(FORM_SCHEMA, ['results', 'values', 'Approved', 'tone'])?.values).toEqual(['positive', 'caution', 'negative', 'neutral']);
    expect(nodeAt(GUIDED_SCHEMA, ['questions', 'any-key', 'bind', 'op'])?.values).toContain('setCandidateMapValue');
    expect(nodeAt(GUIDED_SCHEMA, ['results', 'REDESIGN', 'next'])?.required).toBe(true);
    expect(nodeAt(GUIDED_SCHEMA, ['results', 'reasons', 'x'])?.doc).toMatch(/code/);
    expect(looksGuided(read('example-report-delivery.wizard.yaml'))).toBe(true);
    expect(looksGuided(read('loan-pre-approval.wizard.yaml'))).toBe(false);
    expect(formatReference('form')).toMatch(/steps \(list\)/);
  });
  it('knows the keys of the contract basic', () => {
    expect(nodeAt(GUIDED_SCHEMA, ['model', 'contract'])?.values).toEqual(['review', 'basic']);
    expect(nodeAt(GUIDED_SCHEMA, ['model', 'formalDecision'])?.required).toBeFalsy();
    expect(nodeAt(GUIDED_SCHEMA, ['questions', 'any-key', 'bind', 'op'])?.values).toContain('setMapValue');
    expect(nodeAt(GUIDED_SCHEMA, ['questions', 'any-key', 'bind', 'keyFrom'])?.values).toContain('question.item');
    expect(nodeAt(GUIDED_SCHEMA, ['questions', 'any-key', 'labelsFrom'])?.values).toContain('itemLabels');
    expect(nodeAt(GUIDED_SCHEMA, ['itemLabels', 'hotel'])?.kind).toBe('text');
    expect(nodeAt(GUIDED_SCHEMA, ['presentation', 'title'])?.required).toBe(true);
    expect(nodeAt(GUIDED_SCHEMA, ['presentation', 'whyTitle'])?.required).toBeFalsy();
    expect(nodeAt(GUIDED_SCHEMA, ['questions', 'any-key', 'why'])?.required).toBeFalsy();
  });
  it('has every key that the sample sidecars use', () => {
    for (const [file, schema] of [['loan-pre-approval.wizard.yaml', FORM_SCHEMA], ['example-report-delivery.wizard.yaml', GUIDED_SCHEMA], ['../../wizard/examples/travel-claim.wizard.yaml', GUIDED_SCHEMA]] as const) {
      const loaded = loadSidecar(read(file));
      const unknown = loaded.problems.filter(p => /not a known key/.test(p.message)).map(p => p.path);
      const walk = (value: unknown, path: (string | number)[]) => {
        if (unknown.some(u => pathText(path).startsWith(u))) return;
        // guided mode lets some blocks carry free, descriptive keys
        if (schema === GUIDED_SCHEMA && path.length > 1 && ['presentation', 'replay', 'export', 'results', 'adr', 'formalHandoff'].includes(String(path[0]))) return;
        if (path.length) expect(nodeAt(schema, path), `${file}: ${pathText(path)}`).toBeDefined();
        if (path.length > 3) return;
        if (Array.isArray(value)) value.slice(0, 1).forEach((v, i) => walk(v, [...path, i]));
        else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, [...path, k]);
      };
      walk(loaded.data, []);
    }
  });
});

describe('what the sidecar can refer to', () => {
  const loan = modelOf('loan-pre-approval.dmn');
  it('lists inputs, fields and result values', () => {
    const facts = modelFacts(loan);
    expect(facts.inputs).toEqual(expect.arrayContaining(['Applicant', 'Loan request']));
    expect(facts.topDecision).toBe('Pre-approval');
    expect(fieldsOfInput(loan, 'Applicant').map(f => f.path)).toEqual(['age', 'monthly income', 'credit score', 'employment']);
    expect(fieldsOfInput(loan, 'Applicant').find(f => f.path === 'employment')?.allowed).toContain('Self-employed');
    expect(resultValues(loan, 'Pre-approval')).toEqual(expect.arrayContaining(['Approved', 'Referred']));
    expect(facts.intake).toBeUndefined();
  });
  it('finds the intake decision, the question keys, the actions and the check IDs of a guided model', () => {
    const facts = modelFacts(modelOf('example-report-delivery.dmn'));
    expect(facts.intake).toEqual({ decision: 'reportIntake', input: 'intake', version: '1.0' });
    expect(facts.questionKeys).toEqual(expect.arrayContaining(['delivery-design', 'gate-feasibility', 'schedule-needed']));
    expect(facts.actions).toEqual(expect.arrayContaining(['REDESIGN', 'NO_DESIGN']));
    expect(facts.gateIds).toEqual(expect.arrayContaining(['REQUIRED-COLUMNS', 'ARCHIVE-COPY']));
    expect(facts.gateIds).not.toContain('UTF-8');
  });
});

describe('Create sidecar', () => {
  it('gives a form starter that the wizard accepts', () => {
    for (const file of ['loan-pre-approval.dmn', 'order-price.dmn']) {
      const text = formStarter(modelOf(file), file);
      expect(errors(text, file), text).toEqual([]);
      expect(text).toMatch(/^steps:/m);
    }
    const loan = formStarter(modelOf('loan-pre-approval.dmn'), 'loan-pre-approval.dmn');
    expect(loan).toContain('monthly income: {label: Monthly income}');
    expect(loan).toContain('decision: Pre-approval');
    expect(loan).toMatch(/Approved: \{tone: neutral/);
  });
  it('gives a guided starter with the right shape for a model with an intake decision', () => {
    const file = 'example-report-delivery.dmn';
    const text = guidedStarter(modelOf(file), file);
    const loaded = loadSidecar(text);
    expect(loaded.mode).toBe('guided');
    expect(loaded.problems.filter(p => p.severity === 'error'), text).toEqual([]);
    expect(text).toContain('intakeDecision: reportIntake');
    expect(text).toContain('delivery-design:');
  });
  it('quotes texts that YAML would read as something else', () => {
    expect(yamlText('Loan request')).toBe('Loan request');
    expect(yamlText('true')).toBe("'true'");
    expect(yamlText("it's: here")).toBe("'it''s: here'");
  });
});

describe('a rename in the model changes the sidecar', () => {
  const sidecar = read('loan-pre-approval.wizard.yaml');
  it('changes the decision, the step input and the field names, and nothing else', () => {
    const before = modelOf('loan-pre-approval.dmn');
    const after = structuredClone(before);
    renameNode(after, null, after.drgElements.find(e => e.name === 'Pre-approval')!.id, 'Loan answer');
    renameNode(after, null, after.drgElements.find(e => e.name === 'Applicant')!.id, 'Customer');
    renameNode(after, null, after.drgElements.find(e => e.name === 'Affordability')!.id, 'Can pay');
    const type = after.itemDefinitions.find(t => t.components.some(c => c.name === 'monthly income'))!;
    type.components.find(c => c.name === 'monthly income')!.name = 'income';
    const changes = nameChanges(before, after)!;
    expect(changes.decisions).toEqual(expect.arrayContaining([['Pre-approval', 'Loan answer'], ['Affordability', 'Can pay']]));
    expect(changes.inputs).toEqual([['Applicant', 'Customer']]);
    expect(changes.fields).toEqual([{ input: 'Customer', paths: [['monthly income', 'income']] }]);
    expect(changes.shapes).toContainEqual({ input: 'Customer', names: ['age', 'monthly income', 'credit score', 'employment'], lists: [] });
    const out = renameInSidecar(sidecar, changes);
    expect(out).toContain('decision: Loan answer');
    expect(out).toContain('- input: Customer');
    expect(out).toContain("      income: {label: Monthly income, unit: DKK, help: 'Income after tax, **each month**.'}");
    expect(out).toContain('    Can pay: {label: Can pay the monthly instalment}');
    expect(out).toContain('# Form mode sidecar for loan-pre-approval.dmn.');
    const { added, removed } = diffCounts(lineDiff(sidecar, out));
    expect([added, removed]).toEqual([4, 4]);
    expect(validateWizard({ sidecarText: out, xml: engine.serializeDmn(after as never), fileName: 'loan-pre-approval.dmn' }, api).problems.filter(p => p.severity === 'error' && p.path !== 'model.file')).toEqual([]);
  });
  it('changes the names of a guided sidecar', () => {
    const text = read('example-report-delivery.wizard.yaml');
    const out = renameInSidecar(text, { decisions: [['reportIntake', 'Report intake'], ['reportEvidenceReview', 'review']], inputs: [['intake', 'answers'], ['report', 'the report']], fields: [] });
    expect(out).toContain('intakeDecision: Report intake');
    expect(out).toContain('formalDecision: review');
    expect(out).toContain('intakeInput: answers');
    expect(out).toContain('formalInputs: [the report, evidence]');
  });
  it('changes the names in "inputs", in "only", and in the field keys of a step with "inputs"', () => {
    const text = 'steps:\n  - inputs: [Loan request, Applicant]\n    fields:\n      Applicant.monthly income: {label: Income}\n      Loan request.amount: {unit: DKK}\n  - input: Fleet\n    only: [vehicles]\n';
    const out = renameInSidecar(text, { decisions: [], inputs: [['Applicant', 'Customer']], fields: [{ input: 'Customer', paths: [['monthly income', 'income']] }, { input: 'Fleet', paths: [['vehicles', 'cars']] }] });
    expect(out).toBe('steps:\n  - inputs: [Loan request, Customer]\n    fields:\n      Customer.income: {label: Income}\n      Loan request.amount: {unit: DKK}\n  - input: Fleet\n    only: [cars]\n');
  });

  it('changes the names in a showIf: inputs, and the fields of the input that the condition names alone', () => {
    const text = 'steps:\n  - input: Applicant\n    blocks:\n      - note: x\n        showIf: monthly income > 100\n    fields:\n      age: {showIf: \'Applicant.employment = "Student" and monthly income < 10\'}\n  - inputs: [Loan request, Applicant]\n    fields:\n      Applicant.age:\n        showIf: monthly income > Loan request.amount\n';
    const out = renameInSidecar(text, { decisions: [], inputs: [['Applicant', 'Customer'], ['Loan request', 'Loan']], fields: [{ input: 'Customer', paths: [['monthly income', 'income']] }] });
    expect(out).toBe('steps:\n  - input: Customer\n    blocks:\n      - note: x\n        showIf: \'income > 100\'\n    fields:\n      age: {showIf: \'Customer.employment = "Student" and income < 10\'}\n  - inputs: [Loan, Customer]\n    fields:\n      Customer.age:\n        showIf: \'income > Loan.amount\'\n');
  });

  it('changes the names of the fields of a list item in the conditions of the fields in the item', () => {
    const text = 'steps:\n  - input: Fleet\n    fields:\n      vehicles.fuel:\n        showIf: mileage > 1000 and owner = 1\n      vehicles: {showIf: mileage > 5}\n    blocks:\n      - note: x\n        showIf: mileage > 7\n  - inputs: [Fleet]\n    fields:\n      Fleet.vehicles.fuel: {showIf: mileage > 1000}\n';
    // `mileage` of the input and `mileage` of a vehicle both change; in an item, the field of the item wins
    const fleet = { input: 'Fleet', paths: [['mileage', 'km'], ['vehicles.mileage', 'vehicles.distance']] as [string, string][] };
    const shape = { input: 'Fleet', names: ['owner', 'mileage', 'vehicles', 'vehicles.mileage', 'vehicles.fuel'], lists: ['vehicles'] };
    const out = renameInSidecar(text, { decisions: [], inputs: [], fields: [fleet], shapes: [shape] });
    expect(out).toBe("steps:\n  - input: Fleet\n    fields:\n      vehicles.fuel:\n        showIf: 'distance > 1000 and owner = 1'\n      vehicles: {showIf: 'km > 5'}\n    blocks:\n      - note: x\n        showIf: 'km > 7'\n  - inputs: [Fleet]\n    fields:\n      Fleet.vehicles.fuel: {showIf: 'distance > 1000'}\n");
    // a field hides the input with the same name, also when no field has a new name
    const shadow = 'steps:\n  - input: Fleet\n    fields:\n      vehicles.fuel: {showIf: owner = 1 and mileage > 10000}\n';
    const only = renameInSidecar(shadow, { decisions: [], inputs: [['owner', 'holder'], ['mileage', 'Distance']], fields: [], shapes: [{ ...shape, names: [...shape.names, 'vehicles.owner'] }] });
    expect(only).toBe(shadow);
  });
  it('knows the lists of records of an input', () => {
    const before = modelOf('loan-pre-approval.dmn');
    const type = before.itemDefinitions.find(t => t.components.some(c => c.name === 'monthly income'))!;
    type.components.push({ id: 'loans', name: 'loans', isCollection: true, components: [{ id: 'loan_amount', name: 'amount', typeRef: 'number', isCollection: false, components: [] }] } as never);
    const after = structuredClone(before);
    after.itemDefinitions.find(t => t.components.some(c => c.name === 'loans'))!.components.find(c => c.name === 'loans')!.components[0].name = 'sum';
    const changes = nameChanges(before, after)!;
    expect(changes.fields).toEqual([{ input: 'Applicant', paths: [['loans.amount', 'loans.sum']] }]);
    expect(changes.shapes).toContainEqual({ input: 'Applicant', names: ['age', 'monthly income', 'credit score', 'employment', 'loans', 'loans.amount'], lists: ['loans'] });
  });

  it('changes the names of fields in the sections of a step', () => {
    const text = 'steps:\n  - inputs: [Loan request, Applicant]\n    blocks:\n      - section: You\n        fields: [Applicant.monthly income, Loan request.amount]\n      - note: Read this\n  - input: Fleet\n    blocks:\n      - section: Cars\n        fields:\n          - vehicles\n';
    const out = renameInSidecar(text, { decisions: [], inputs: [['Applicant', 'Customer']], fields: [{ input: 'Customer', paths: [['monthly income', 'income']] }, { input: 'Fleet', paths: [['vehicles', 'cars']] }] });
    expect(out).toBe('steps:\n  - inputs: [Loan request, Customer]\n    blocks:\n      - section: You\n        fields: [Customer.income, Loan request.amount]\n      - note: Read this\n  - input: Fleet\n    blocks:\n      - section: Cars\n        fields:\n          - cars\n');
  });
  it('gives no change for a model edit that is not a rename', () => {
    const before = modelOf('loan-pre-approval.dmn');
    const after = structuredClone(before);
    after.itemDefinitions[0].components.pop();
    expect(nameChanges(before, after)).toBeNull();
    expect(renameInSidecar('not: [valid', { decisions: [['a', 'b']], inputs: [], fields: [] })).toBe('not: [valid');
  });
});

describe('sidecar operations from the agent', () => {
  const sidecar = read('loan-pre-approval.wizard.yaml');
  it('sets and removes values and keeps the rest of the file', () => {
    const out = applySidecarOperations(sidecar, [
      { op: 'set_sidecar', path: 'presentation.title', value: 'Loan check' },
      { op: 'set_sidecar', path: ['steps', 1, 'fields', 'age', 'help'], value: 'In whole years.' },
      { op: 'set_sidecar', path: 'steps[1].fields.monthly income.unit', value: 'EUR' },
      { op: 'remove_sidecar', path: 'export' },
    ]);
    expect(out).toContain('title: Loan check');
    expect(out).toMatch(/age: \{ ?label: Age, unit: years, help: In whole years\. ?\}/);
    expect(out).toMatch(/monthly income: \{ ?label: Monthly income, unit: EUR/);
    expect(out).not.toContain('explicitActions');
    expect(out).toContain('# The model gives the steps (its inputs), the fields (its types) and the result.');
    expect(errors(out, 'loan-pre-approval.dmn')).toEqual([]);
    const { added, removed } = diffCounts(lineDiff(sidecar, out));
    expect(added).toBeLessThanOrEqual(4);
    expect(removed).toBeLessThanOrEqual(6);
  });
  it('makes a sidecar from nothing, and says what is wrong with a bad operation', () => {
    expect(applySidecarOperations(null, [{ op: 'set_sidecar', path: 'presentation.title', value: 'New' }])).toBe('presentation:\n  title: New\n');
    expect(() => applySidecarOperations(sidecar, [{ op: 'remove_sidecar', path: 'nothing.here' }])).toThrow(/has no/);
    expect(() => applySidecarOperations(sidecar, [{ op: 'set_sidecar', path: 'a' }])).toThrow(/needs "value"/);
    expect(() => applySidecarOperations(sidecar, [{ op: 'set_sidecar', path: 'presentation.title', value: 'New', aggregation: 'SUM' } as never])).toThrow(/set_sidecar does not know the field "aggregation"\. Its fields are: path, value/);
    expect(() => applySidecarOperations(sidecar, [{ op: 'remove_sidecar', path: 'presentation.title', value: 1 } as never])).toThrow(/remove_sidecar does not know the field "value"/);
  });
});

describe('line diff', () => {
  it('marks added and removed lines', () => {
    const d = lineDiff('a\nb\nc\n', 'a\nx\nc\nd\n');
    expect(d.map(l => l.kind[0] + l.text).join(' ')).toBe('sa rb ax sc ad');
    expect(lineDiff('', 'a\n').map(l => l.kind)).toEqual(['add']);
    expect(diffCounts(lineDiff('a\n', 'a\n'))).toEqual({ added: 0, removed: 0 });
  });
});


describe('review fixes', () => {
  it('a rename also changes the default output of a table', async () => {
    const { eachFeelText, replaceName } = await import('../src/model-ops');
    const table: any = {
      kind: 'decisionTable', hitPolicy: 'UNIQUE', annotations: [],
      inputs: [{ expression: { kind: 'literal', text: 'A' } }],
      outputs: [{ name: 'out', defaultOutputEntry: { kind: 'literal', text: 'A * 2' } }],
      rules: [{ inputEntries: [{ text: '> 100' }], outputEntries: [{ text: 'A' }], annotationEntries: [] }],
    };
    eachFeelText(table, text => replaceName(text, 'A', 'B'));
    expect(table.inputs[0].expression.text).toBe('B');
    expect(table.outputs[0].defaultOutputEntry.text).toBe('B * 2');
    expect(table.rules[0].outputEntries[0].text).toBe('B');
  });
});

describe('rename keeps fields of other values', () => {
  it('does not touch a field or a context key with the same name', async () => {
    const { replaceName } = await import('../src/model-ops');
    expect(replaceName('Applicant.age + age', 'age', 'years')).toBe('Applicant.years + years'.replace('Applicant.years', 'Applicant.age'));
    expect(replaceName('Applicant . age > age', 'age', 'years')).toBe('Applicant . age > years');
    expect(replaceName('{age: age + 1}.age', 'age', 'years')).toBe('{age: years + 1}.age');
    expect(replaceName('"age" + string(age)', 'age', 'years')).toBe('"age" + string(years)');
    expect(replaceName('age.value + page', 'age', 'years')).toBe('years.value + page');
  });
});

describe('rename of a data type', () => {
  it('reaches type names at any depth of the logic', async () => {
    const { renameType } = await import('../src/components/TypesEditor');
    const model: any = {
      itemDefinitions: [{ id: 't', name: 'tMoney', typeRef: 'number', isCollection: false, components: [] }, { id: 'u', name: 'tOrder', isCollection: false, components: [{ id: 'c', name: 'amount', typeRef: 'tMoney', isCollection: false, components: [] }] }],
      drgElements: [
        { kind: 'inputData', id: 'i', name: 'In', variable: { name: 'In', typeRef: 'tMoney' } },
        {
          kind: 'decision', id: 'd', name: 'D', variable: { name: 'D', typeRef: 'tMoney' }, informationRequirements: [], knowledgeRequirements: [], authorityRequirements: [],
          expression: {
            kind: 'context',
            entries: [
              { variable: { name: 'Net', typeRef: 'tMoney' }, expression: { kind: 'literal', text: '1', typeRef: 'tMoney' } },
              { variable: { name: 'F' }, expression: { kind: 'function', parameters: [{ name: 'p', typeRef: 'tMoney' }], body: { kind: 'decisionTable', hitPolicy: 'UNIQUE', annotations: [], rules: [], inputs: [{ expression: { kind: 'literal', text: 'p', typeRef: 'tMoney' } }], outputs: [{ name: 'o', typeRef: 'tMoney' }] } } },
              { expression: { kind: 'relation', columns: [{ name: 'x', typeRef: 'tMoney' }], rows: [] } },
            ],
          },
        },
      ],
    };
    renameType(model, 'tMoney', 'tAmount');
    expect(JSON.stringify(model).match(/"typeRef":"tMoney"/g)).toBe(null);
    expect(JSON.stringify(model).match(/"typeRef":"tAmount"/g)).toHaveLength(9);
    expect(model.itemDefinitions[0].typeRef).toBe('number');
  });
});

describe('rename of a BKM that calls itself', () => {
  it('changes the name inside its own logic too', async () => {
    const { renameNode } = await import('../src/model-ops');
    const model: any = {
      itemDefinitions: [], artifacts: [], diagrams: [],
      drgElements: [{ kind: 'bkm', id: 'b', name: 'Factorial', variable: { name: 'Factorial' }, knowledgeRequirements: [{ requiredKnowledge: 'b' }], authorityRequirements: [], encapsulatedLogic: { kind: 'function', parameters: [{ name: 'n' }], body: { kind: 'literal', text: 'if n <= 1 then 1 else n * Factorial(n - 1)' } } }],
    };
    expect(renameNode(model, null, 'b', 'Fact')).toBe(null);
    expect(model.drgElements[0].encapsulatedLogic.body.text).toBe('if n <= 1 then 1 else n * Fact(n - 1)');
  });
});

describe('rename reaches boxed conditionals, filters and loops', () => {
  it('changes the name in the FEEL of the kept XML', async () => {
    const { eachFeelText, replaceName } = await import('../src/model-ops');
    const text = (t: string) => ({ name: 'text', attributes: {}, children: [{ text: t }] });
    const lit = (t: string) => ({ name: 'literalExpression', attributes: {}, children: [text(t)] });
    const expr: any = { kind: 'unsupported', elementName: 'conditional', xml: { name: 'conditional', attributes: {}, children: [
      { name: 'if', attributes: {}, children: [lit('A > 10')] },
      { name: 'then', attributes: {}, children: [lit('A * 2')] },
      { name: 'else', attributes: {}, children: [lit('"A"')] },
    ] } };
    eachFeelText(expr, t => replaceName(t, 'A', 'B'));
    expect(JSON.stringify(expr.xml)).toContain('"text":"B > 10"');
    expect(JSON.stringify(expr.xml)).toContain('"text":"B * 2"');
    expect(JSON.stringify(expr.xml)).toContain('"text":"\\"A\\""');
  });
});
