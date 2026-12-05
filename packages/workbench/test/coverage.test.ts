/**
 * The coverage of a model: the test cases that reach each rule, the source of each rule and element, and the
 * lists of what has no test, no source or is an assumption.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import type { DecisionTable } from '../src/engine';
import { evaluateAll, getState, setState, type State } from '../src/store';
import { parseTests } from '../src/tests-file';
import { exprOf, findByName } from '../src/model-ops';
import { coverage, isAssumption, rulesWithNoTest, sourceOfNote, sourcesInText } from '../src/coverage';
import { agentExtras } from '../src/copilot/agent';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function load(name: string, change?: (model: NonNullable<State['model']>, tests: State['tests']) => void): State {
  const model = engine.parseDmn(sample(name + '.dmn')).model!;
  const tests = parseTests(sample(name + '.tests.yaml')).doc;
  change?.(model, tests);
  setState({ ready: false, model, tests, filePath: `models/${name}.dmn`, sidecar: null, ...evaluateAll(model, tests), selectedId: null, selectedIds: [], selectedLink: null, caseIndex: 0, proposal: null, proposalOptions: [], asks: [], undo: [], redo: [], rev: 0, savedRev: 0 });
  return getState();
}
const cover = (s: State, id?: string) => coverage(s.model!, s.tests, s.results, id);
const tools = {
  needElement: (m: any, ref: unknown) => { const el = findByName(m, String(ref)); if (!el) throw new Error(`There is no element "${ref}".`); return el; },
  describeElement: (_m: any, el: any) => ({ name: el.name, kind: el.kind }),
};

describe('the source of a note', () => {
  it('is the first part, up to the first colon', () => {
    expect(sourceOfNote('Art. 16(b): a payment of at most 30 euro')).toBe('Art. 16(b)');
    expect(sourceOfNote('  NIST 800-63B 5.1.1:  length ')).toBe('NIST 800-63B 5.1.1');
  });
  it('is not there for a note with no colon, for an assumption and for an address', () => {
    expect(sourceOfNote('The low risk group')).toBeUndefined();
    expect(sourceOfNote('Assumption: the limit is included')).toBeUndefined();
    expect(sourceOfNote('https://example.org/policy')).toBeUndefined();
    expect(sourceOfNote('')).toBeUndefined();
    expect(isAssumption('assumption : x')).toBe(true);
    expect(isAssumption('Assumptions were made')).toBe(false);
  });
  it('"Source: ..." in a description goes to the end of the line', () => {
    expect(sourcesInText('Checks the amount.\nSource: Art. 16(a).\nMore text')).toEqual(['Art. 16(a)']);
    expect(sourcesInText('no reference here')).toEqual([]);
  });
});

describe('the coverage of the loan model', () => {
  it('counts for each rule the test cases that reach it, as the results say', () => {
    const s = load('loan-pre-approval');
    const c = cover(s);
    const el = findByName(s.model!, 'Credit risk category')!;
    const t = exprOf(el) as DecisionTable;
    const table = c.tables.find(x => x.element === 'Credit risk category')!;
    expect(table.rules.length).toBe(t.rules.length);
    t.rules.forEach((_, r) => {
      const names = s.tests.cases.filter((_c, i) => s.results[i].evaluation?.decisions[el.id]?.table?.matchedRules.includes(r)).map(x => x.name);
      expect(table.rules[r].testCases, `rule ${r + 1}`).toBe(names.length);
      expect(table.rules[r].reachedBy).toEqual(names.slice(0, 8));
    });
    expect(c.summary.rules).toBe(c.tables.reduce((n, x) => n + x.rules.length, 0));
    expect(c.summary.rulesWithNoTest).toBe(c.rulesWithNoTest.length);
    expect(c.summary.testCases).toBe(s.tests.cases.length);
    expect(c.summary.testCasesWithWarnings).toBe(0);
  });
  it('lists a rule that no case reaches, and the grid gets the same rules', () => {
    const s = load('loan-pre-approval', (_m, tests) => { tests.cases = tests.cases.slice(0, 1); });
    const c = cover(s);
    const el = findByName(s.model!, 'Credit risk category')!;
    const none = c.rulesWithNoTest.filter(r => r.element === 'Credit risk category').map(r => r.rule - 1);
    expect(none.length).toBeGreaterThan(0);
    expect([...rulesWithNoTest(s.model!, s.tests, s.results, el.id)]).toEqual(none);
    // with no test case at all the grid marks nothing
    expect(rulesWithNoTest(s.model!, { cases: [] }, [], el.id).size).toBe(0);
  });
  it('lists the decisions with no expected result', () => {
    const s = load('loan-pre-approval', (_m, tests) => { for (const c of tests.cases) delete c.expect?.['Affordability']; });
    expect(cover(s).decisionsWithNoExpectation).toContain('Affordability');
    expect(cover(load('loan-pre-approval')).elements.find(e => e.element === 'Affordability')!.expectedBy).toBeGreaterThan(0);
  });
  it('reads the sources, the assumptions and the rules with no note', () => {
    const s = load('loan-pre-approval', (model, tests) => {
      const t = exprOf(findByName(model, 'Credit risk category')) as DecisionTable;
      t.rules.forEach(r => { r.annotationEntries = []; });
      t.rules[0].annotationEntries = ['Art. 4(1): a high score'];
      t.rules[1].annotationEntries = ['Assumption: the text does not say what a middle score is'];
      findByName(model, 'Affordability')!.description = 'Can the applicant pay?\nSource: Art. 5';
      tests.cases[0].name = 'Art. 4(1) at the limit';
    });
    const c = cover(s);
    const rules = c.tables.find(x => x.element === 'Credit risk category')!.rules;
    expect(rules[0]).toMatchObject({ source: 'Art. 4(1)', assumption: false });
    expect(rules[1]).toMatchObject({ assumption: true });
    expect(rules[1].source).toBeUndefined();
    expect(c.assumptions).toEqual([{ element: 'Credit risk category', rule: 2, note: 'Assumption: the text does not say what a middle score is' }]);
    // an assumption in the description of a decision or of an input is in the list too, with no rule
    const d = load('loan-pre-approval', model => {
      findByName(model, 'Affordability')!.description = 'Can the applicant pay?\nSource: Art. 5\nAssumption: "income" is the income after tax.';
      model.drgElements.find(e => e.kind === 'inputData')!.description = 'Assumption: one input for the whole of Art. 2.';
    });
    const input = d.model!.drgElements.find(e => e.kind === 'inputData')!.name;
    expect(cover(d).assumptions).toEqual(expect.arrayContaining([
      { element: 'Affordability', note: 'Assumption: "income" is the income after tax.' },
      { element: input, note: 'Assumption: one input for the whole of Art. 2.' },
    ]));
    expect(cover(d).summary.assumptions).toBe(cover(d).assumptions.length);
    expect(cover(d).elements.find(e => e.element === 'Affordability')!.source).toBe('Art. 5');
    expect(c.rulesWithNoSource.filter(r => r.element === 'Credit risk category').map(r => r.rule)).toEqual(rules.slice(2).map(r => r.rule));
    expect(c.sources.find(x => x.source === 'Art. 4(1)')).toEqual({ source: 'Art. 4(1)', rules: [{ element: 'Credit risk category', rule: 1 }], elements: [], testCases: ['Art. 4(1) at the limit'] });
    expect(c.sources.find(x => x.source === 'Art. 5')!.elements).toEqual(['Affordability']);
    expect(c.elementsWithNoSource).not.toContain('Affordability');
    // a knowledge source that an element is linked to is a source too
    const linked = c.elements.find(e => e.element === 'Credit risk category')!;
    expect(linked.source).toBeTruthy();
    expect(c.sources.some(x => x.source === linked.source && x.elements.includes('Credit risk category'))).toBe(true);
    expect(c.elementsWithNoSource).toEqual(c.elements.filter(e => !e.source).map(e => e.element));
    expect(c.elementsWithNoSource.length).toBeGreaterThan(0);
  });
});

describe('a decision table in a BKM', () => {
  it('counts the test cases through the calls of the function', () => {
    const s = load('fleet-insurance');
    const c = cover(s);
    const inBkm = c.tables.filter(t => t.kind === 'Business knowledge');
    expect(inBkm.length).toBeGreaterThan(0);
    for (const t of inBkm) expect(t.rules.reduce((n, r) => n + r.testCases, 0), t.element).toBeGreaterThan(0);
    // the engine says which rules matched in each call
    const calls = s.results.flatMap(r => r.evaluation?.invocations ?? []).filter(i => i.table);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[0].table!.matchedRules.length).toBeGreaterThan(0);
  });
  it('does not need the list of calls, which stops at 500: the engine counts the rules over every call', () => {
    const s = load('fleet-insurance');
    const before = cover(s).tables.filter(t => t.kind === 'Business knowledge').map(t => t.rules.map(r => r.testCases));
    const hits = s.results.map(r => r.evaluation!.functionRules!);
    expect(Object.values(hits[0])[0].calls).toBeGreaterThan(0);
    // as when every call came after the first 500
    const cut = s.results.map(r => ({ ...r, evaluation: { ...r.evaluation!, invocations: [] } }));
    const after = coverage(s.model!, s.tests, cut).tables.filter(t => t.kind === 'Business knowledge').map(t => t.rules.map(r => r.testCases));
    expect(after).toEqual(before);
  });
});

describe('the action get_coverage', () => {
  it('has the summary and the short lists first, and no ids', () => {
    const s = load('loan-pre-approval');
    const out = agentExtras(s, 'get_coverage', {}, tools) as any;
    expect(Object.keys(out).slice(0, 2)).toEqual(['summary', 'rulesWithNoTest']);
    expect(Object.keys(out)).toEqual(expect.arrayContaining(['decisionsWithNoExpectation', 'rulesWithNoSource', 'assumptions', 'elementsWithNoSource', 'sources', 'tables', 'elements', 'howToRead']));
    expect(JSON.stringify(out)).not.toContain('elementId');
    expect(out.warning).toBeUndefined();
  });
  it('gives one element when asked, and refuses an element with no logic of its own', () => {
    const s = load('loan-pre-approval');
    const out = agentExtras(s, 'get_coverage', { element: 'Credit risk category' }, tools) as any;
    expect(out.element).toBe('Credit risk category');
    expect(out.tables.map((t: any) => t.element)).toEqual(['Credit risk category']);
    expect(out.elements.map((e: any) => e.element)).toEqual(['Credit risk category']);
    expect(() => agentExtras(s, 'get_coverage', { element: 'Applicant' }, tools)).toThrow(/is not a decision or a BKM/);
  });
  it('refuses an element of an imported model, and does not give an empty report', () => {
    const s = load('loan-pre-approval');
    const imported = { needElement: () => ({ id: 'https://example.org/rates#d_base', name: 'rates.Base rate', kind: 'decision' }) };
    expect(() => agentExtras(s, 'get_coverage', { element: 'rates.Base rate' }, imported as never)).toThrow(/is an element of an imported model/);
  });
});
