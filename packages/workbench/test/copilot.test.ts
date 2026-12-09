/**
 * The Copilot actions of the canvas: the list of actions, the request text that each one builds (with the right
 * context for a rule, a cell, a gap, a test case, an expression, a data type and a part of the wizard), the small
 * operations that the agent uses to answer them, and proposals with several alternatives.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { buildSnapshot, editSidecar, evaluateAll, getState, openFile, setState, handleAgentRequest, LONG_SIDECAR, propose, pickProposal, acceptProposal, rejectProposal, wizardContextText, wizardShown, type State } from '../src/store';
import { contextText } from '../src/ask';
import { onTileAsk, setActiveTile, setTiles, viewInUse } from '../src/tiles';
import { saveWizardRun } from '../src/store';
import { parseTests } from '../src/tests-file';
import { exprOf, findByName } from '../src/model-ops';
import { applyOperations } from '../src/proposals';
import { noteSize } from '../src/diagram';
import { ACTIONS, actionById, actionPrompt, actionsFor, actionsForAll, focusText, labelOf, selectionTargets, targetLabel, tipOf, type Place, type Target } from '../src/copilot/actions';
import { findColumn, parsePath } from '../src/copilot/ops';
import { agentExtras } from '../src/copilot/agent';
import { checkLabel } from '../src/insight';
import type { DecisionTable } from '../src/engine';

import { setImportedModels } from '../src/imports/registry';
const here = dirname(fileURLToPath(import.meta.url));
// the tests must not depend on the line endings of the sample files
const sample = (name: string) => readFileSync(resolve(here, '../samples', name), 'utf8').replace(/\r\n/g, '\n');

function load(name: string, withSidecar = false): State {
  const model = engine.parseDmn(sample(name + '.dmn')).model!;
  const tests = parseTests(sample(name + '.tests.yaml')).doc;
  setState({
    ready: false, model, tests, filePath: `models/${name}.dmn`, sidecar: withSidecar ? sample(name + '.wizard.yaml') : null, ...evaluateAll(model, tests),
    selectedId: null, selectedIds: [], selectedLink: null, caseIndex: 0, view: 'split', showTypes: false, proposal: null, proposalOptions: [], asks: [], undo: [], redo: [], rev: 0, savedRev: 0,
    wizardPlace: null, wizardShow: null,
  });
  return getState();
}
/** The PSD2 example: a long guided sidecar (more than 700 lines). */
function loadPsd2(): State {
  const file = (ext: string) => readFileSync(resolve(here, '../../../examples/psd2-sca-exemptions/psd2-sca-exemptions' + ext), 'utf8').replace(/\r\n/g, '\n');
  const model = engine.parseDmn(file('.dmn')).model!;
  const tests = parseTests(file('.tests.yaml')).doc;
  setState({
    ready: false, model, tests, filePath: 'models/psd2-sca-exemptions.dmn', sidecar: file('.wizard.yaml'), ...evaluateAll(model, tests),
    selectedId: null, selectedIds: [], selectedLink: null, caseIndex: 0, view: 'split', showTypes: false, proposal: null, proposalOptions: [], asks: [], undo: [], redo: [], rev: 0, savedRev: 0,
    wizardPlace: null, wizardShow: null,
  });
  return getState();
}
const ids = (s: State, t: Target) => actionsFor(s, t).map(a => a.id);
const prompt = (s: State, id: string, t: Target, typed = '') => actionPrompt(s, actionById(id)!, t, typed, 'rTEST');
const table = (s: State, name: string) => exprOf(findByName(s.model!, name)) as DecisionTable;

describe('the list of Copilot actions', () => {
  it('has one entry for each id, with a label, a hint and a place', () => {
    expect(new Set(ACTIONS.map(a => a.id)).size).toBe(ACTIONS.length);
    for (const a of ACTIONS) {
      expect(a.hint.length, a.id).toBeGreaterThan(10);
      expect(a.places.length, a.id).toBeGreaterThan(0);
      expect(['explanation', 'proposal', 'choices', 'either'], a.id).toContain(a.expects);
    }
  });
  it('has an action for every place', () => {
    const places: Place[] = ['node', 'nodes', 'canvas', 'next', 'link', 'rule', 'cell', 'column', 'table', 'gap', 'overlap', 'feel', 'case', 'railColumn', 'rail', 'types', 'type', 'wizardProblem', 'wizardPart', 'wizard'];
    for (const p of places) expect(ACTIONS.some(a => a.places.includes(p)), p).toBe(true);
  });
  it('gives each kind of node its own actions', () => {
    const s = load('loan-pre-approval');
    expect(ids(s, { place: 'node', elementId: 'd_risk' })).toEqual(['explain', 'why-result', 'write-logic', 'tests-limits', 'gaps', 'simplify-table', 'split-decision', 'convert-logic', 'document']);
    expect(labelOf(s, actionById('convert-logic')!, { place: 'node', elementId: 'd_risk' })).toBe('Convert to a FEEL expression');
    expect(labelOf(s, actionById('convert-logic')!, { place: 'node', elementId: 'd_affordability' })).toBe('Convert to a decision table');
    expect(ids(s, { place: 'node', elementId: 'd_affordability' })).not.toContain('gaps');
    expect(ids(s, { place: 'node', elementId: 'in_applicant' })).toEqual(['document', 'suggest-type']);
    expect(ids(s, { place: 'node', elementId: 'bkm_instalment' })).toEqual(['explain', 'write-logic', 'tests-limits', 'convert-logic', 'document', 'write-examples']);
    expect(ids(s, { place: 'node', elementId: 'ks_policy' })).toEqual(['policy-to-decisions']);
    expect(ids(s, { place: 'nodes', elementIds: ['d_risk', 'in_applicant'] })).toEqual(['explain-together', 'tidy-names']);
    expect(ids(s, { place: 'node', elementId: 'gone' })).toEqual([]);
  });
  it('shows "fix" actions only where something is wrong', () => {
    const s = load('loan-pre-approval');
    const failing = s.results.findIndex(r => r.pass === false), passing = s.results.findIndex(r => r.pass === true);
    expect(ids(s, { place: 'case', caseIndex: failing })).toEqual(['why-fail', 'fix-model', 'fix-expectation', 'cases-near']);
    expect(ids(s, { place: 'case', caseIndex: passing })).toEqual(['why-case-result', 'cases-near']);
    expect(ids(s, { place: 'cell', elementId: 'd_risk', rule: 0, column: { part: 'input', index: 0 } })).toEqual(['describe-to-feel']);
    expect(ids(s, { place: 'cell', elementId: 'd_risk', rule: 0, column: { part: 'input', index: 0 }, issue: 'bad' })).toEqual(['fix-cell', 'describe-to-feel']);
    expect(ids(s, { place: 'feel', elementId: 'd_affordability', feel: { text: 'a +', where: 'the FEEL expression' }, issue: 'bad' })[0]).toBe('fix-expression');
  });
  it('says in the tooltip what Copilot gets and what comes back', () => {
    const tip = tipOf(actionById('explain-rule')!, { place: 'rule', elementId: 'd_risk', rule: 1 });
    expect(tip).toMatch(/Copilot gets this rule, the whole table and the selected test case/);
    expect(tip).toMatch(/Nothing changes/);
    expect(tipOf(actionById('resolve-overlap')!, { place: 'overlap' })).toMatch(/you choose one/);
  });
  it('lists the actions of the selection for the Go to palette', () => {
    const s = load('loan-pre-approval');
    setState({ selectedId: 'd_risk', selectedIds: ['d_risk'], caseIndex: s.results.findIndex(r => r.pass === false) });
    const list = actionsForAll(getState(), selectionTargets(getState())).map(x => x.action.id);
    for (const id of ['explain', 'gaps', 'reorder-rules', 'why-fail', 'fix-expectation', 'missing-cases', 'build-model', 'suggest-types']) expect(list, id).toContain(id);
    expect(new Set(list).size).toBe(list.length);
    setState({ view: 'wizard' });
    expect(actionsForAll(getState(), selectionTargets(getState())).map(x => x.action.id)).toEqual(['first-sidecar']);
  });
  it('with tiles, a wizard run that is saved as a test case asks for the Tests tile', () => {
    const s = load('loan-pre-approval');
    const asked: string[] = [];
    const off = onTileAsk(view => asked.push(view));
    try {
      setTiles(true);
      saveWizardRun(s.tests.cases[0].inputs, {});
      expect(asked).toEqual(['tests']);
      expect(getState().tests.cases[getState().caseIndex].name).toBe('Wizard run 1');
    } finally { off(); setTiles(false); }
  });
  it('with tiles, follows the tile in front and not the stored view', () => {
    load('loan-pre-approval');
    const ids = () => actionsForAll(getState(), selectionTargets(getState())).map(x => x.action.id);
    try {
      setTiles(true);
      setState({ view: 'split', selectedId: 'd_risk', selectedIds: ['d_risk'] });
      setActiveTile('wizard');
      expect(ids()).toEqual(['first-sidecar']);
      expect(contextText(getState(), {})).toBe(contextText(getState(), { wizard: true }));
      // the stored view is still "wizard" from before the tiles, and the user works in the Map
      setState({ view: 'wizard' });
      setActiveTile('map');
      expect(ids()).toContain('explain');
      expect(contextText(getState(), {})).toBe(contextText(getState(), { wizard: false }));
    } finally { setTiles(false); setState({ view: 'split' }); }
    expect(viewInUse('wizard')).toBe('wizard');
  });
});

describe('the request text of an action', () => {
  let s: State;
  beforeEach(() => { s = load('loan-pre-approval'); });

  it('for a rule: the rule by column, the whole table, the case and "explain only"', () => {
    const text = prompt(s, 'explain-rule', { place: 'rule', elementId: 'd_risk', rule: 1 });
    const t = table(s, 'Credit risk category');
    expect(text.startsWith('Explain rule 2 of the decision table of "Credit risk category"')).toBe(true);
    expect(text).toContain(`Rule 2 of the decision table of "Credit risk category" (${t.rules.length} rules, hit policy`);
    expect(text).toContain(`  when ${t.inputs[0].expression.text.trim()}: ${t.rules[1].inputEntries[0].text.trim()}`);
    expect(text).toContain(`  then ${t.outputs[0].name}: ${t.rules[1].outputEntries[0].text.trim()}`);
    expect(text).toMatch(/The selected test case ".+" (matches|does not match) this rule/);
    expect(text).toContain('Decision table, hit policy UNIQUE');
    expect(text).toContain('Selected test case:');
    expect(text).toContain('Do not propose a change for this request.');
    expect(text).not.toContain('requestRef');
    expect(text).toContain('How to work on this:');
  });
  it('for a rule with a text from the user: the text, and a proposal with the request name', () => {
    const text = prompt(s, 'rule-like', { place: 'rule', elementId: 'd_risk', rule: 0 }, 'the same for students');
    expect(text).toContain('"""\nthe same for students\n"""');
    expect(text).toContain('Pass requestRef "rTEST"');
    expect(text.indexOf('"""')).toBeLessThan(text.indexOf('This request is about:'));
    expect(text.indexOf('This request is about:')).toBeLessThan(text.indexOf('Context from the DMN Workbench canvas:'));
  });
  it('for a cell with an error: the cell, its text and the error', () => {
    const text = prompt(s, 'fix-cell', { place: 'cell', elementId: 'd_risk', rule: 2, column: { part: 'input', index: 0 }, issue: 'Rule 3, score: the test is not complete' });
    expect(text).toContain('The cell: rule 3, input column 1');
    expect(text).toContain('Its text now:');
    expect(text).toContain('The error of the cell: Rule 3, score: the test is not complete');
    expect(text).toContain('Change only this cell (set_cell).');
  });
  it('for a column: its type, its allowed values and the cells', () => {
    const text = prompt(s, 'allowed-values', { place: 'column', elementId: 'd_risk', column: { part: 'input', index: 0 } });
    expect(text).toContain('The input column 1 of the decision table of "Credit risk category"');
    expect(text).toContain('  cells of the rules: ');
    expect(text).toContain('set_column {allowedValues}');
  });
  it('for a test case that fails: both ways are separate requests', () => {
    const i = s.results.findIndex(r => r.pass === false);
    const name = s.tests.cases[i].name;
    const model = prompt(s, 'fix-model', { place: 'case', caseIndex: i });
    const expectation = prompt(s, 'fix-expectation', { place: 'case', caseIndex: i });
    expect(model).toContain(`The test case "${name}" fails, and its expected results are right.`);
    expect(model).toContain('Do not change the test case.');
    expect(expectation).toContain('the model is right');
    expect(expectation).toContain('update_test_case');
    for (const text of [model, expectation]) {
      expect(text).toContain(`Selected test case: "${name}" (FAILS)`);
      expect(text).toContain('  inputs: {');
      expect(text).toContain('  expected: {');
      expect(text).toContain('  actual results: {');
      expect(text).toContain('  failed check: ');
    }
  });
  it('for an expression: the text, the selected part and the error', () => {
    const text = prompt(s, 'simplify-expression', { place: 'feel', elementId: 'd_affordability', feel: { text: 'if a then true else false', selection: 'a then true', where: 'the FEEL expression' } });
    expect(text).toContain('The FEEL expression of "Affordability":\n```\nif a then true else false\n```');
    expect(text).toContain('The part that the user selected:\n```\na then true\n```');
    expect(text).toContain('Rewrite the selected part of this FEEL expression');
    const entry = prompt(s, 'describe-to-feel', { place: 'feel', elementId: 'd_affordability', feel: { text: '', where: 'the entry "rate"', path: 'entry0' } }, 'the yearly rate');
    expect(entry).toContain('set_expression with path "entry0"');
  });
  it('for several nodes, a line and the next decision', () => {
    const many = prompt(s, 'explain-together', { place: 'nodes', elementIds: ['d_risk', 'd_affordability'] });
    expect(many).toContain('2 elements that the user selected on the Map: "Credit risk category", "Affordability".');
    expect(many).toContain('Decision "Affordability"');
    setState({ selectedId: 'd_affordability' });
    const link = engine.parseDmn(sample('loan-pre-approval.dmn')).model!; // the ids of the lines come from the file
    void link;
    const next = prompt(getState(), 'suggest-next', { place: 'next', elementId: 'd_risk' });
    expect(next).toContain('A new decision that uses the decision "Credit risk category"');
    expect(next).toContain('"alternatives"');
  });
  it('for the data types: the types, who uses them and the values of the tests', () => {
    const text = prompt(s, 'suggest-types', { place: 'types' });
    expect(text).toContain('Data types of the model:');
    expect(text).toContain('  tApplicant: structure');
    expect(text).toContain('    age: number');
    expect(text).toContain('Values in the test cases:');
    expect(text).toMatch(/ {2}Applicant\.credit score: \d+/);
    expect(text).not.toContain('Selected element:');
    const one = prompt(s, 'add-allowed-values', { place: 'type', typeName: 'tRisk' });
    expect(one).toContain('The data type:');
    expect(one).toContain('the data type "tRisk"');
  });
  it('for the wizard: the part, its value now, the sidecar and the rules of the sidecar', () => {
    s = load('loan-pre-approval', true);
    const text = prompt(s, 'improve-wording', { place: 'wizardPart', part: 'Title of the wizard', sidecarPath: 'presentation.title' });
    expect(text).toContain('One part of the wizard: Title of the wizard');
    expect(text).toMatch(/ {3}Sidecar path: presentation\.title, lines? \d+/);
    expect(text).toMatch(/ {3} +\d+ {2}(presentation:| {2}title: .+)/);
    // the request has the lines of its part: the sidecar comes as a map of its keys, not as the whole text
    expect(text).not.toContain('```yaml');
    expect(text).toMatch(/The sidecar \(loan-pre-approval\.wizard\.yaml\) has \d+ lines\. Its keys, with their lines/);
    expect(text).toMatch(/\n {2}presentation\.title: line \d+\n/);
    expect(text).toContain('How to work on the wizard:');
    const fromModel = prompt(s, 'improve-wording', { place: 'wizardPart', part: 'Label of age', source: 'field “age” of tApplicant' });
    expect(fromModel).toContain('It comes from the model: field “age” of tApplicant');
    const problem = prompt(s, 'fix-sidecar-problem', { place: 'wizardProblem', issue: 'nonsense: this key is not known (line 3)', line: 3 });
    expect(problem).toContain('The sidecar around line 3:');
    expect(problem).toMatch(/ {2}3 > /);
  });
  it('for parts picked in the preview: each text on the screen, its path and lines, and the route to the page', () => {
    s = load('loan-pre-approval', true);
    const two: Target = { place: 'wizardPart', part: '2 parts', parts: [{ path: 'presentation.title', text: 'Loan pre-approval' }, { path: 'labels.back', text: 'Back' }], route: ['Step 1 of 3: “The loan”.'] };
    const text = prompt(s, 'shorten-wording', two);
    expect(text).toMatch(/^Make the text of these 2 parts of the wizard \(listed below\) shorter/);
    expect(text).toContain('Propose the new texts with set_sidecar on the path of each part, in one proposal.');
    expect(text).toContain('2 parts of the wizard, picked in the preview:');
    expect(text).toContain('1. Text on the screen: “Loan pre-approval”');
    expect(text).toMatch(/ {3}Sidecar path: presentation\.title, line \d+:\n {3} +\d+ {4}title: Loan pre-approval/);
    expect(text).toContain('2. Text on the screen: “Back”');
    expect(text).toContain('   Sidecar path: labels.back. The sidecar does not have this key yet');
    expect(text).toContain('How the preview got to this page:\n  Step 1 of 3: “The loan”.');
    expect(labelOf(s, actionById('improve-wording')!, two)).toBe('Improve the wording of these parts');
    expect(targetLabel(s, two)).toBe('2 parts of the wizard');
    const one: Target = { place: 'wizardPart', part: '“Loan pre-approval”', sidecarPath: 'presentation.title', parts: [{ path: 'presentation.title', text: 'Loan pre-approval' }], route: [] };
    const ask = prompt(s, 'ask-wizard-part', one, 'Say that it is only a proposal.');
    expect(ask).toMatch(/^My request below is about this part of the wizard: “Loan pre-approval” \(presentation\.title\)/);
    expect(ask).toContain('"""\nSay that it is only a proposal.\n"""');
    expect(actionById('ask-wizard-part')!.input).toBeTruthy();
    const model: Target = { place: 'wizardPart', part: '“Age”', source: 'a name in the model', parts: [{ path: null, text: 'Age' }] };
    expect(prompt(s, 'improve-wording', model)).toContain('A text without a path comes from a name in the model now');
    // a key of `fields` with a dot in it goes as a list, so that it stays one key
    const nested: Target = { place: 'wizardPart', part: '“City”', sidecarPath: 'steps[1].fields.address.city.label', parts: [{ path: 'steps[1].fields.address.city.label', text: 'City' }] };
    expect(prompt(s, 'improve-wording', nested)).toContain('Propose the new text with set_sidecar {path: ["steps",1,"fields","address.city","label"]}.');
    // a whole block or field is a map: the agent changes only the text keys in it
    const block: Target = { place: 'wizardPart', part: '“Loan”', sidecarPath: 'presentation', parts: [{ path: 'presentation', text: 'Loan' }] };
    expect(prompt(s, 'improve-wording', block)).toContain('“presentation” is a map of the sidecar, not one text: set only the text keys inside it');
  });
  it('for a gap and an overlap: the input values, the rules and a way to choose', () => {
    s = load('order-price');
    const rate = s.model!.drgElements.find(e => e.id === 'd_rate')!;
    const gap = prompt(s, 'rules-for-gap', { place: 'gap', elementId: 'd_rate', gap: 0 });
    expect(gap).toContain(`A gap in the decision table of "${rate.name}": No rule matches when`);
    expect(gap).toContain('  example input values: {');
    expect(gap).toContain('  input cells of one rule that covers it: "Regular" | [500..1000)');
    const overlap = prompt(s, 'resolve-overlap', { place: 'overlap', elementId: 'd_rate', overlap: 0 });
    expect(overlap).toContain('Rules 1 and 5 both match');
    expect(overlap).toContain('Rule 1:\n  when ');
    expect(overlap).toContain('Rule 5:\n  when ');
    expect(overlap).toContain('give two or three in ONE propose_change call: put them in "alternatives"');
    expect(focusText(s, { place: 'gap', elementId: 'd_rate', gap: 9 })).toContain('does not report any more');
  });
  it('names what a request is about in a few words', () => {
    expect(targetLabel(s, { place: 'rule', elementId: 'd_risk', rule: 2 })).toBe('rule 3 of “Credit risk category”');
    expect(targetLabel(s, { place: 'case', caseIndex: 0 })).toBe(`test case “${s.tests.cases[0].name}”`);
    expect(targetLabel(s, { place: 'node', elementId: 'bkm_instalment' })).toBe('function “Monthly instalment”');
  });
});

describe('the small operations for the answers', () => {
  it('set_cell changes one cell, by column number or name', () => {
    const s = load('loan-pre-approval');
    const model = structuredClone(s.model!), tests = structuredClone(s.tests);
    const t = exprOf(findByName(model, 'Credit risk category')) as DecisionTable;
    const before = t.rules.map(r => r.inputEntries.map(c => c.text).join('|'));
    applyOperations(model, tests, [{ op: 'set_cell', decision: 'Credit risk category', rule: 2, column: 1, text: '[600..720)' }, { op: 'set_cell', decision: 'Credit risk category', rule: 1, column: t.outputs[0].name, text: '"Low"' }]);
    expect(t.rules[1].inputEntries[0].text).toBe('[600..720)');
    expect(t.rules[0].outputEntries[0].text).toBe('"Low"');
    expect(t.rules.map(r => r.inputEntries.map(c => c.text).join('|')).filter((x, i) => x !== before[i]).length).toBe(1);
    expect(() => applyOperations(model, tests, [{ op: 'set_cell', decision: 'Credit risk category', rule: 99, column: 1, text: 'x' }])).toThrow(/Rule 99 does not exist/);
    expect(() => findColumn(t, 'no such column')).toThrow(/has no column "no such column"/);
    expect(findColumn(t, t.inputs[1].expression.text)).toEqual({ part: 'input', index: 1 });
    expect(findColumn(t, 1, 'output')).toEqual({ part: 'output', index: 0 });
  });
  it('move_rule, set_column and update_type do what they say', () => {
    const s = load('loan-pre-approval');
    const model = structuredClone(s.model!), tests = structuredClone(s.tests);
    const t = exprOf(findByName(model, 'Credit risk category')) as DecisionTable;
    const first = t.rules[0].id;
    applyOperations(model, tests, [
      { op: 'move_rule', decision: 'Credit risk category', rule: 1, to: 3 },
      { op: 'set_column', decision: 'Credit risk category', column: 1, part: 'input', label: 'Score', allowedValues: '[300..850]' },
      { op: 'set_column', decision: 'Credit risk category', column: 1, part: 'output', defaultOutput: '"High"' },
      { op: 'update_type', name: 'tRisk', allowedValues: '"Low", "Medium", "High", "Very high"' },
      { op: 'update_type', name: 'tApplicant', fields: [{ name: 'age', allowedValues: '>= 18' }, { name: 'student', typeRef: 'boolean' }] },
      { op: 'add_input', name: 'Branch', typeRef: 'string', usedBy: ['Pre-approval'] },
    ]);
    expect(t.rules[2].id).toBe(first);
    expect(t.inputs[0].label).toBe('Score');
    expect(t.inputs[0].inputValues?.text).toBe('[300..850]');
    expect(t.outputs[0].defaultOutputEntry?.text).toBe('"High"');
    expect(model.itemDefinitions.find(d => d.name === 'tRisk')!.allowedValues?.text).toContain('"Very high"');
    const applicant = model.itemDefinitions.find(d => d.name === 'tApplicant')!;
    expect(applicant.components.find(f => f.name === 'age')!.allowedValues?.text).toBe('>= 18');
    expect(applicant.components.find(f => f.name === 'student')!.typeRef).toBe('boolean');
    const branch = findByName(model, 'Branch')!;
    expect(branch.kind).toBe('inputData');
    expect('variable' in branch && branch.variable.typeRef).toBe('string');
    expect(() => applyOperations(model, tests, [{ op: 'update_type', name: 'tNothing', allowedValues: '1' }])).toThrow(/no data type/);
  });
  it('set_expression can change one entry of a boxed context', () => {
    const s = load('loan-pre-approval');
    const model = structuredClone(s.model!), tests = structuredClone(s.tests);
    const el = findByName(model, 'Affordability')!;
    (el as any).expression = { kind: 'context', id: 'c1', entries: [{ variable: { name: 'instalment' }, expression: { kind: 'literal', id: 'e1', text: '1' } }, { expression: { kind: 'literal', id: 'e2', text: 'instalment < 2' } }] };
    applyOperations(model, tests, [{ op: 'set_expression', element: 'Affordability', entry: 'instalment', text: '100' }, { op: 'set_expression', element: 'Affordability', path: 'entry1', text: 'instalment < 200' }]);
    const ctx = exprOf(el) as any;
    expect(ctx.kind).toBe('context');
    expect(ctx.entries[0].expression.text).toBe('100');
    expect(ctx.entries[1].expression.text).toBe('instalment < 200');
    expect(() => applyOperations(model, tests, [{ op: 'set_expression', element: 'Affordability', entry: 'nothing', text: '1' }])).toThrow(/has no entry "nothing"/);
    expect(parsePath('entry0/body/item2/cell1.2/callee/binding0')).toEqual([{ t: 'entry', i: 0 }, { t: 'body' }, { t: 'item', i: 2 }, { t: 'cell', r: 1, c: 2 }, { t: 'callee' }, { t: 'binding', i: 0 }]);
    expect(() => parsePath('entry0/what')).toThrow(/not valid/);
  });
});

describe('proposals from the answers', () => {
  it('a new order of the rules is a change that the proposal names', () => {
    load('loan-pre-approval');
    const answer = propose({ title: 'Order', operations: [{ op: 'move_rule', decision: 'Credit risk category', rule: 1, to: 2 }] }) as { changes: string[] };
    expect(answer.changes).toEqual(['Credit risk category: the rules are in a new order']);
    rejectProposal();
  });
  it('alternatives are choices: one is shown, another can be picked, and only the picked one is accepted', () => {
    const s = load('loan-pre-approval');
    setState({ asks: [{ id: 'a1', title: 'Resolve this overlap', prompt: '', at: 1, status: 'offline', text: '', actionId: 'resolve-overlap', ref: 'rABC' }] });
    const before = table(s, 'Credit risk category').rules.map(r => r.outputEntries[0].text);
    const answer = propose({
      title: 'Two ways', requestRef: 'rABC',
      alternatives: [
        { title: 'Way A', description: 'First', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, part: 'output', text: '"A"' }] },
        { title: 'Way B', description: 'Second', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, part: 'output', text: '"B"' }] },
      ],
    }) as { alternatives: { title: string; changes: string[] }[] };
    expect(answer.alternatives.map(a => a.title)).toEqual(['Way A', 'Way B']);
    let now = getState();
    expect(now.proposalOptions.length).toBe(2);
    expect(now.proposal?.title).toBe('Way A');
    expect(now.proposal?.source).toEqual({ title: 'Resolve this overlap', actionId: 'resolve-overlap' });
    expect(table(now, 'Credit risk category').rules[0].outputEntries[0].text).toBe(before[0]); // nothing is applied yet
    pickProposal(1);
    expect(getState().proposal?.title).toBe('Way B');
    acceptProposal();
    now = getState();
    expect(now.proposal).toBeNull();
    expect(now.proposalOptions).toEqual([]);
    expect(table(now, 'Credit risk category').rules[0].outputEntries[0].text).toBe('"B"');
    expect(now.undo[now.undo.length - 1].label).toBe('Accept: Way B');
  });
  it('a bad alternative is refused with its number', () => {
    load('loan-pre-approval');
    expect(() => propose({ alternatives: [{ title: 'ok', operations: [{ op: 'set_cell', decision: 'Credit risk category', rule: 1, column: 1, text: '> 1' }] }, { title: 'bad', operations: [{ op: 'set_cell', decision: 'Nothing', rule: 1, column: 1, text: 'x' }] }] })).toThrow(/Alternative 2 \("bad"\)/);
    expect(getState().proposal).toBeNull();
  });
});

describe('the read actions for the agent', () => {
  const tools = {
    needElement: (model: any, ref: unknown) => { const el = findByName(model, String(ref)); if (!el) throw new Error('no element'); return el; },
    describeElement: (_m: any, el: any) => ({ name: el.name, kind: el.kind }),
  };
  it('get_rule gives the cells by column and the test cases that match', () => {
    const s = load('loan-pre-approval');
    const r = agentExtras(s, 'get_rule', { element: 'Credit risk category', rule: 2 }, tools) as any;
    expect(r.rule).toBe(2);
    expect(r.when.length).toBe(table(s, 'Credit risk category').inputs.length);
    expect(r.when[0].cell).toBe(table(s, 'Credit risk category').rules[1].inputEntries[0].text);
    expect(r.testCases.length).toBeGreaterThan(0);
    expect(r.testCases[0].why).toMatch(/Rule 2 matched/);
    expect(() => agentExtras(s, 'get_rule', { element: 'Credit risk category', rule: 0 }, tools)).toThrow(/does not exist/);
  });
  it('get_neighbourhood, get_data_types and get_test_cases give what the requests point to', () => {
    const s = load('loan-pre-approval');
    const n = agentExtras(s, 'get_neighbourhood', { element: 'Affordability' }, tools) as any;
    expect(n.readsAndCalls.map((x: any) => x.name).sort()).toEqual(['Applicant', 'Loan request', 'Monthly instalment']);
    expect(n.usedBy.map((x: any) => x.name)).toEqual(['Pre-approval']);
    const types = agentExtras(s, 'get_data_types', {}, tools) as any;
    expect(types.dataTypes.map((d: any) => d.name)).toContain('tApplicant');
    expect(types.valuesInTheTestCases['Applicant.age']).toMatch(/\d+/);
    expect(types.valuesInTheTables.length).toBeGreaterThan(0);
    const cases = agentExtras(s, 'get_test_cases', { names: [s.tests.cases[0].name] }, tools) as any;
    expect(cases.total).toBe(s.tests.cases.length);
    expect(cases.cases.length).toBe(1);
    expect(cases.cases[0].inputs).toEqual(s.tests.cases[0].inputs);
    expect(agentExtras(s, 'something_else', {}, tools)).toBeUndefined();
  });
});

describe('the selection of the Wizard view for the assistant', () => {
  const ask = (action: string, input: Record<string, unknown> = {}) => handleAgentRequest({ id: 't', action, input }) as Promise<any>;
  it('a long sidecar goes into a request as a map of its keys, with the lines of the picked parts', () => {
    const s = loadPsd2();
    const plain = contextText(s, { wizard: true });
    expect(plain).not.toContain('```yaml');
    expect(plain).not.toContain('cut here');
    expect(plain).toMatch(/has \d{3} lines\. Its keys, with their lines/);
    expect(plain).toContain('  questions.amount-contactless: lines 371-');
    setState({ wizardPlace: { page: 'question “amount-contactless”', parts: [{ path: 'questions.amount-contactless.title', text: 'What is the amount of the contactless payment?' }], route: ['Action: Payment', 'Then the question “amount-contactless”.'], cursor: 'questions.amount-contactless.help' } });
    const picked = contextText(getState(), { wizard: true });
    expect(picked).toContain('Picked in the preview (on question “amount-contactless”):');
    expect(picked).toContain('“What is the amount of the contactless payment?” (questions.amount-contactless.title)');
    expect(picked).toMatch(/ {3}In the sidecar at line 373:\n {3} +373 {2} {4}title: What is the amount/);
    expect(picked).toContain('How the preview got to this page:\n  Action: Payment');
    expect(picked).toMatch(/The cursor of the sidecar text is on questions\.amount-contactless\.help\.\n {3}In the sidecar at line 378:/);
    // a short sidecar goes whole: then the place of a part is enough
    load('loan-pre-approval', true);
    setState({ wizardPlace: { page: 'the first screen', parts: [{ path: 'presentation.title', text: 'Loan' }], route: [], cursor: null } });
    const short = contextText(getState(), { wizard: true });
    expect(short).toContain('```yaml');
    expect(short).toMatch(/“Loan” \(presentation\.title\)\n {3}In the sidecar at line \d+\./);
    // a model with no sidecar: the preview shows the default texts, and the picks still go into the request
    load('loan-pre-approval');
    setState({ wizardPlace: { page: 'step 1 of 2, “Loan request”', parts: [{ path: 'steps[0].fields.amount.label', text: 'amount' }], route: ['Step 1 of 2: “Loan request”.'], cursor: null } });
    const none = contextText(getState(), { wizard: true });
    expect(none).toContain('Picked in the preview (on step 1 of 2, “Loan request”):\n“amount” (steps[0].fields.amount.label)\n   Not in the sidecar yet: the wizard shows its default text. The model has no sidecar yet.');
    expect(none).toContain('How the preview got to this page:');
    expect(contextText(getState(), { wizard: true, sidecarMap: true })).not.toContain('Picked in the preview');
  });
  it('get_selection has the page, the picked parts with their lines, and the key at the cursor', () => {
    loadPsd2();
    setState({ wizardPlace: { page: 'question “amount-contactless”', parts: [{ path: 'questions.amount-contactless.title', text: 'What is the amount?' }, { path: 'labels.back', text: 'Back' }, { path: null, text: 'Payment' }], route: ['Action: Payment'], cursor: 'questions.amount-contactless' } });
    const w = (buildSnapshot().selection as any).wizard;
    expect(w.sidecarFile).toBe('models/psd2-sca-exemptions.wizard.yaml');
    expect(w.page).toBe('question “amount-contactless”');
    expect(w.route).toEqual(['Action: Payment']);
    expect(w.picked[0]).toMatchObject({ path: 'questions.amount-contactless.title', textOnScreen: 'What is the amount?', lines: '373' });
    expect(w.picked[0].text).toMatch(/^ +373 {2} {4}title: /);
    expect(w.picked[1]).toMatchObject({ path: 'labels.back', inSidecar: false });
    expect(w.picked[2]).toMatchObject({ path: null, textOnScreen: 'Payment' });
    expect(w.cursor).toMatchObject({ path: 'questions.amount-contactless', lines: expect.stringMatching(/^371-\d+$/) });
    expect(w.note).toBeUndefined();
    // the same in a few lines, for the context of a chat host
    const chat = wizardContextText(buildSnapshot());
    expect(chat).toContain('The user works in the Wizard view of DMN Workbench, on question “amount-contactless”.');
    expect(chat).toContain('- “What is the amount?”: questions.amount-contactless.title, line 373 of models/psd2-sca-exemptions.wizard.yaml');
    expect(chat).toContain('- “Back”: labels.back (not in the sidecar yet)');
    expect(chat).toContain('- “Payment”: from a name in the model');
    expect(chat).toMatch(/The cursor of the sidecar text is on questions\.amount-contactless, lines 371-\d+ of /);
    setState({ wizardPlace: null });
    expect((buildSnapshot().selection as any).wizard).toBeUndefined();
    expect(wizardContextText(buildSnapshot())).toBe('');
  });
  it('get_wizard_sidecar gives one key or some lines with their numbers', async () => {
    loadPsd2();
    const whole = await ask('get_wizard_sidecar', { whole: true });
    expect(whole.lineCount).toBeGreaterThan(700);
    expect(whole.sidecar.length).toBeGreaterThan(12000);
    const one = await ask('get_wizard_sidecar', { path: 'questions.amount-contactless.help' });
    expect(one).toMatchObject({ path: 'questions.amount-contactless.help', lines: '378', mode: 'guided', lineCount: whole.lineCount });
    expect(one.sidecar).toBeUndefined();
    expect(one.text).toMatch(/^ +378 {2} {4}help: Use the amount/);
    expect((await ask('get_wizard_sidecar', { path: ['questions', 'amount-contactless', 'title'] })).lines).toBe('373');
    const some = await ask('get_wizard_sidecar', { lines: '371-373' });
    expect(some.lines).toBe('371-373');
    expect(some.text.split('\n')).toHaveLength(3);
    expect((await ask('get_wizard_sidecar', { lines: 5 })).lines).toBe('5');
    expect((await ask('get_wizard_sidecar', { path: 'questions.amount-contactless.tip' }))).toMatchObject({ inSidecar: false, nearestKey: { path: 'questions.amount-contactless', line: 371 } });
    await expect(ask('get_wizard_sidecar', { path: 'nothing.here' })).rejects.toThrow(/no key on the path "nothing\.here"/);
    await expect(ask('get_wizard_sidecar', { lines: 'abc' })).rejects.toThrow(/"lines" must be a line or a range/);
    await expect(ask('get_wizard_sidecar', { lines: '9999' })).rejects.toThrow(/The sidecar has \d+ lines/);
  });
  it('get_wizard_sidecar gives a map of the keys of a long sidecar, not the whole text', async () => {
    const s = loadPsd2();
    expect(s.sidecar!.length).toBeGreaterThan(LONG_SIDECAR);
    const map = await ask('get_wizard_sidecar');
    expect(map.sidecar).toBeUndefined();
    expect(map).toMatchObject({ mode: 'guided', sidecarLength: s.sidecar!.length, lineCount: expect.any(Number) });
    expect(map.keys).toContainEqual({ path: 'questions.amount-contactless', lines: expect.stringMatching(/^371-\d+$/) });
    expect(map.note).toMatch(/The sidecar is long \(41,\d{3} characters, \d+ lines\), so this answer has a map of its keys/);
    expect(map.note).toMatch(/sidecarPart: \{part: 1, parts: n\}/);
    expect(map.namesInTheModel.intakeDecision).toBeTruthy();
    expect(map.format).toMatch(/guided mode/);
    // the answer without the format reference (the same for every sidecar) is small
    expect(JSON.stringify({ ...map, format: undefined }).length).toBeLessThan(12_000);
    // a short sidecar still comes whole
    load('loan-pre-approval', true);
    const short = await ask('get_wizard_sidecar');
    expect(short.sidecar).toContain('Loan pre-approval record');
    expect(short.keys).toBeUndefined();
    // a long text that is not YAML has no map: the note says to read it by lines
    setState({ sidecar: 'presentation:\n  title: "open\n' + 'x'.repeat(LONG_SIDECAR) + '\n' });
    const broken = await ask('get_wizard_sidecar');
    expect(broken.keys).toBeNull();
    expect(broken.note).toMatch(/no map: the text is not valid YAML/);
    expect(broken.sidecar).toBeUndefined();
  });
  it('propose_change takes a long sidecar in parts and shows one proposal', async () => {
    const s = loadPsd2();
    const text = s.sidecar!.replace('Use the amount', 'Give the amount');
    const lines = text.replace(/\n$/, '').split('\n');
    const cut = (n: number) => Array.from({ length: n }, (_v, i) => lines.slice(Math.floor((i * lines.length) / n), Math.floor(((i + 1) * lines.length) / n)).join('\n'));
    const parts = cut(4);
    expect(parts.every(p => p.length < LONG_SIDECAR)).toBe(true);
    const first = await ask('propose_change', { sidecar: parts[0], sidecarPart: { part: 1, parts: 4 }, title: 'A clearer help text' });
    expect(first).toMatchObject({ status: 'part received', part: 1, parts: 4 });
    expect(first.next).toMatch(/Send part 2 of 4/);
    expect(getState().proposal).toBeNull();
    // a part out of order is refused, and the parts that came stay
    await expect(ask('propose_change', { sidecar: parts[2], sidecarPart: { part: 3, parts: 4 } })).rejects.toThrow(/Part 3 of 4 came, but the next part is 2/);
    // a part that ends with a line end, and a part that does not, join the same way
    expect((await ask('propose_change', { sidecar: parts[1] + '\n', sidecarPart: { part: 2, parts: 4 } })).next).toMatch(/Send part 3 of 4/);
    // a part can come again: it replaces the part that came
    await ask('propose_change', { sidecar: 'nonsense: [', sidecarPart: { part: 3, parts: 4 } });
    await ask('propose_change', { sidecar: parts[2], sidecarPart: { part: 3, parts: 4 }, description: 'Says what to give.' });
    const last = await ask('propose_change', { sidecar: parts[3], sidecarPart: { part: 4, parts: 4 } });
    expect(last.proposalId).toBeTruthy();
    expect(last.changes).toEqual(['The wizard sidecar changes: 1 line added, 1 removed']);
    expect(last.wizardWithThisChange).toMatchObject({ mode: 'guided' });
    const p = getState().proposal!;
    expect(p.title).toBe('A clearer help text');
    expect(p.description).toBe('Says what to give.');
    expect(p.sidecar).toBe(text);
    rejectProposal();
  });
  it('a sidecar in parts: wrong forms are refused with a plain reason', async () => {
    loadPsd2();
    await expect(ask('propose_change', { sidecar: 'a: 1', sidecarPart: { part: 2, parts: 2 } })).rejects.toThrow(/no part 1 of 2 for propose_change came before it/);
    await expect(ask('propose_change', { sidecar: 'a: 1', sidecarPart: { part: 3, parts: 2 } })).rejects.toThrow(/"sidecarPart" must be \{"part": n, "parts": m\}, with m from 1 to 50/);
    await expect(ask('propose_change', { sidecar: 'a: 1', sidecarPart: { part: 1, parts: 51 } })).rejects.toThrow(/m from 1 to 50/);
    await expect(ask('propose_change', { sidecarPart: { part: 1, parts: 2 } })).rejects.toThrow(/Give the text of part 1 of the sidecar in "sidecar"/);
    await expect(ask('propose_change', { sidecar: 'a: 1', sidecarPart: { part: 1, parts: 2 }, alternatives: [{ title: 'a' }, { title: 'b' }] })).rejects.toThrow(/not for "alternatives"/);
    // the parts of one action are not the parts of another
    await ask('validate_wizard', { sidecar: 'mode: guided\n', sidecarPart: { part: 1, parts: 2 } });
    await expect(ask('propose_change', { sidecar: 'a: 1', sidecarPart: { part: 2, parts: 2 } })).rejects.toThrow(/no part 1 of 2 for propose_change/);
  });
  it('a sidecar in parts: each action keeps its own parts, and a part sent again takes the fields of later parts away', async () => {
    const s = loadPsd2();
    const lines = s.sidecar!.replace(/\n$/, '').split('\n');
    const third = Math.floor(lines.length / 3);
    const parts = [lines.slice(0, third), lines.slice(third, 2 * third), lines.slice(2 * third)].map(l => l.join('\n'));
    const changed = parts[0].replace('schemaVersion: 1', 'schemaVersion: 1\n# in parts');
    // a check in parts between the parts of a proposal does not stop the proposal
    await ask('propose_change', { sidecar: changed, sidecarPart: { part: 1, parts: 3 }, title: 'In parts' });
    await ask('validate_wizard', { sidecar: parts[0], sidecarPart: { part: 1, parts: 2 } });
    await ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 3 }, operations: [{ op: 'set_sidecar', path: 'presentation.title', value: 'NOT WANTED' }] });
    expect((await ask('validate_wizard', { sidecar: [parts[1], parts[2]].join('\n'), sidecarPart: { part: 2, parts: 2 } })).ok).toBe(true);
    // part 2 again, without the operation: the operation goes with the old part 2
    await ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 3 } });
    const last = await ask('propose_change', { sidecar: parts[2], sidecarPart: { part: 3, parts: 3 } });
    expect(last.changes).toEqual(['The wizard sidecar changes: 1 line added, 0 removed']);
    const p = getState().proposal!;
    expect(p.title).toBe('In parts');
    expect(p.sidecar).toContain('# in parts');
    expect(p.sidecar).not.toContain('NOT WANTED');
    rejectProposal();
  });
  it('a proposal in parts is refused when the workbench changed after part 1, and nothing shows', async () => {
    const s = loadPsd2();
    const lines = s.sidecar!.replace(/\n$/, '').split('\n');
    const half = Math.floor(lines.length / 2);
    const parts = [lines.slice(0, half).join('\n'), lines.slice(half).join('\n')].map(t => t.replace('Use the amount', 'Give the amount'));
    // the user edits the sidecar between the parts: the proposal would take the edit back
    await ask('propose_change', { sidecar: parts[0], sidecarPart: { part: 1, parts: 2 }, title: 'Help text' });
    editSidecar(s.sidecar!.replace(/^schemaVersion: 1$/m, 'schemaVersion: 1\n# my own edit'));
    const edited = getState().sidecar;
    await expect(ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 2 } })).rejects.toThrow(/changed in the workbench after part 1 came .* send the text again from part 1/);
    expect(getState().proposal).toBeNull();
    expect(getState().sidecar).toBe(edited);
    // the parts are gone: a part 2 alone is refused, a new part 1 starts again
    await expect(ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 2 } })).rejects.toThrow(/no part 1 of 2/);
    // a resend while nothing changed still works
    await ask('propose_change', { sidecar: parts[0], sidecarPart: { part: 1, parts: 2 }, title: 'Help text' });
    await ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 2 } });
    const again = await ask('propose_change', { sidecar: parts[1], sidecarPart: { part: 2, parts: 2 } });
    expect(again.proposalId).toBeTruthy();
    rejectProposal();
    // a check in parts does not care: it changes nothing
    await ask('validate_wizard', { sidecar: parts[0], sidecarPart: { part: 1, parts: 2 } });
    editSidecar(edited + '# one more\n');
    expect((await ask('validate_wizard', { sidecar: parts[1] + '\n', sidecarPart: { part: 2, parts: 2 } })).checkedText).toBe('the text you sent');
  });
  it('a proposal in parts is refused when the same file was opened again between the parts', async () => {
    const file = (ext: string) => readFileSync(resolve(here, '../../../examples/psd2-sca-exemptions/psd2-sca-exemptions' + ext), 'utf8').replace(/\r\n/g, '\n');
    const PATH = 'models/psd2-sca-exemptions.dmn';
    const files: Record<string, string> = { [PATH]: file('.dmn'), 'models/psd2-sca-exemptions.tests.yaml': file('.tests.yaml'), 'models/psd2-sca-exemptions.wizard.yaml': file('.wizard.yaml') };
    const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
    const before = (globalThis as { fetch?: unknown }).fetch;
    (globalThis as { fetch?: unknown }).fetch = async (url: string) => {
      const u = String(url);
      if (u === 'api/files') return json(200, { files: [{ path: PATH, hasTests: true, hasSidecar: true }] });
      const m = /^api\/file\?path=(.*)$/.exec(u);
      const path = m ? decodeURIComponent(m[1]) : '';
      return path in files ? json(200, { path, content: files[path], mtime: 1 }) : json(404, { error: 'not found' });
    };
    try {
      await openFile(PATH);
      expect(getState().filePath).toBe(PATH);
      const s = getState();
      const lines = s.sidecar!.replace(/\n$/, '').split('\n');
      const half = Math.floor(lines.length / 2);
      await ask('propose_change', { sidecar: lines.slice(0, half).join('\n'), sidecarPart: { part: 1, parts: 2 }, title: 'Again' });
      await openFile(PATH);
      expect(getState().rev).toBe(s.rev);
      await expect(ask('propose_change', { sidecar: lines.slice(half).join('\n').replace('Use the amount', 'Give the amount'), sidecarPart: { part: 2, parts: 2 } })).rejects.toThrow(/changed in the workbench after part 1 came/);
      expect(getState().proposal).toBeNull();
    } finally {
      (globalThis as { fetch?: unknown }).fetch = before;
    }
  });
  it('validate_wizard checks a long draft that comes in parts', async () => {
    const s = loadPsd2();
    const lines = s.sidecar!.replace(/\n$/, '').split('\n');
    const half = Math.floor(lines.length / 2);
    const one = await ask('validate_wizard', { sidecar: lines.slice(0, half).join('\n'), sidecarPart: { part: 1, parts: 2 } });
    expect(one).toMatchObject({ status: 'part received', part: 1, parts: 2 });
    expect(one.note).toMatch(/The check runs when the last part comes/);
    const two = await ask('validate_wizard', { sidecar: lines.slice(half).join('\n') + '\n', sidecarPart: { part: 2, parts: 2 } });
    expect(two).toMatchObject({ checkedText: 'the text you sent', mode: 'guided', ok: true });
    // one part only is the same as no parts
    const single = await ask('validate_wizard', { sidecar: 'mode: form\nsteps:\n  - input: Nobody\n', sidecarPart: { part: 1, parts: 1 } });
    expect(single.ok).toBe(false);
  });
  it('select {sidecarPath} opens the Wizard view and asks it to show the key, and a wrong path changes nothing', async () => {
    loadPsd2();
    const answer = ask('select', { sidecarPath: 'questions.amount-contactless.title' });
    const show = getState().wizardShow!;
    expect(show.path).toBe('questions.amount-contactless.title');
    expect(getState().view).toBe('wizard');
    wizardShown(show.at, false);
    expect(getState().wizardShow).toBeNull();
    const r = await answer;
    expect(r).toMatchObject({ path: 'questions.amount-contactless.title', lines: '373', shownInPreview: false });
    expect(r.note).toMatch(/does not show it now/);
    expect(r.note).toMatch(/answers of the user stay as they are/);
    setState({ view: 'split' });
    await expect(ask('select', { sidecarPath: 'nothing.here' })).rejects.toThrow(/no key on the path/);
    expect(getState().view).toBe('split');
    expect(getState().wizardShow).toBeNull();
  });
});

describe('changes of a table whose rules have no ids', () => {
  const rule = (...cells: string[]) => ({ inputEntries: [{ text: cells[0] }], outputEntries: [{ text: cells[1] }], annotationEntries: [] });
  it('matches rules by content and place', async () => {
    const { matchRules } = await import('../src/proposals');
    const before = [rule('"a"', '1'), rule('"b"', '2'), rule('"c"', '3')];
    // one cell changes
    expect(matchRules(before, [rule('"a"', '1'), rule('"x"', '2'), rule('"c"', '3')])).toEqual({ from: [0, 1, 2], removed: [] });
    // a rule is added at the end, one is added in the middle
    expect(matchRules(before, [...before, rule('"d"', '4')])).toEqual({ from: [0, 1, 2, undefined], removed: [] });
    expect(matchRules(before, [before[0], rule('"n"', '9'), before[1], before[2]])).toEqual({ from: [0, undefined, 1, 2], removed: [] });
    // a rule is removed
    expect(matchRules(before, [before[0], before[2]])).toEqual({ from: [0, 2], removed: [1] });
    // with ids, the ids decide
    const withIds = before.map((r, i) => ({ ...r, id: 'r' + i }));
    expect(matchRules(withIds, [withIds[2], { ...withIds[0], outputEntries: [{ text: '7' }] }])).toEqual({ from: [2, 0], removed: [1] });
  });
});

describe('notes on the diagram', () => {
  const notes = () => getState().model!.artifacts.filter(a => a.kind === 'textAnnotation') as { id: string; text: string }[];
  const shape = (id: string) => getState().model!.diagrams[0].shapes.find(s => s.dmnElementRef === id)!.bounds;
  const summary = () => buildSnapshot().summary!.elements as { id: string; name?: string; kind: string; text?: string; attachedTo?: string[]; notes?: { id: string; text: string }[] }[];
  const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

  it('add_annotation makes the note, a line to each element and a shape next to the first element', () => {
    load('loan-pre-approval');
    const text = 'The limit of 620 comes from the credit policy of 2024, section 3.2. A score of exactly 620 is referred.';
    const answer = propose({ title: 'Say where the limit comes from', operations: [{ op: 'add_annotation', text, attachTo: ['Credit risk category', 'Pre-approval'] }] }) as { changes: string[]; testsWithThisChange: { failed: number } };
    expect(answer.changes).toEqual([`New note "${text.slice(0, 60)}…" on Credit risk category, Pre-approval`]);
    expect(notes()).toHaveLength(0); // nothing changes before the user accepts
    const failedBefore = getState().results.filter(r => r.pass === false).length;
    expect(answer.testsWithThisChange.failed).toBe(failedBefore);
    acceptProposal();

    const [note] = notes();
    expect(note.text).toBe(text);
    const model = getState().model!;
    const lines = model.artifacts.filter(a => a.kind === 'association') as { id: string; sourceRef: string; targetRef: string }[];
    expect(lines.map(l => [l.sourceRef, l.targetRef])).toEqual([[note.id, findByName(model, 'Credit risk category')!.id], [note.id, findByName(model, 'Pre-approval')!.id]]);
    // the diagram: a shape for the note and an edge for each line
    const box = shape(note.id), first = shape(findByName(model, 'Credit risk category')!.id);
    expect(box.x).toBeGreaterThanOrEqual(first.x + first.width);
    expect(box.height).toBeGreaterThan(46); // as high as the text needs
    for (const s of model.diagrams[0].shapes) if (s.dmnElementRef !== note.id && !model.drgElements.some(e => e.id === s.dmnElementRef && e.kind === 'decisionService')) expect(overlap(box, s.bounds), s.dmnElementRef).toBe(false);
    for (const l of lines) expect(model.diagrams[0].edges.find(e => e.dmnElementRef === l.id)?.waypoints.length).toBeGreaterThanOrEqual(2);
    // the file keeps all of it
    const again = engine.parseDmn(engine.serializeDmn(model)).model!;
    expect(again.artifacts.filter(a => a.kind === 'textAnnotation').map(a => (a as { text: string }).text)).toEqual([text]);
    expect(again.artifacts.filter(a => a.kind === 'association')).toHaveLength(2);
    expect(again.diagrams[0].shapes.some(s => s.dmnElementRef === note.id)).toBe(true);

    // the summary and get_element list the note and what it is attached to
    expect(summary().find(e => e.kind === 'textAnnotation')).toEqual({ id: note.id, kind: 'textAnnotation', text, format: 'markdown', attachedTo: ['Credit risk category', 'Pre-approval'] });
    expect(summary().find(e => e.name === 'Pre-approval')!.notes).toEqual([{ id: note.id, text }]);
    expect(summary().find(e => e.name === 'Applicant')!.notes).toBeUndefined();
  });

  it('a note takes a side or a point, and it can stand alone', () => {
    load('loan-pre-approval');
    const model = structuredClone(getState().model!), tests = structuredClone(getState().tests);
    applyOperations(model, tests, [
      { op: 'add_annotation', text: 'Left', attachTo: 'Pre-approval', position: 'left' },
      { op: 'add_annotation', text: 'Below', attachTo: ['Pre-approval'], position: 'below' },
      { op: 'add_annotation', text: 'At a point', position: { x: 1203, y: 404 } },
      { op: 'add_annotation', text: 'Alone' },
    ]);
    const at = (text: string) => model.diagrams[0].shapes.find(s => s.dmnElementRef === (model.artifacts.find(a => a.kind === 'textAnnotation' && a.text === text)!.id))!.bounds;
    const el = model.diagrams[0].shapes.find(s => s.dmnElementRef === findByName(model, 'Pre-approval')!.id)!.bounds;
    expect(at('Left').x + at('Left').width).toBeLessThanOrEqual(el.x);
    expect(at('Below').y).toBeGreaterThanOrEqual(el.y + el.height);
    expect(at('At a point')).toMatchObject({ x: 1200, y: 400 });
    expect(model.artifacts.filter(a => a.kind === 'association')).toHaveLength(2);
    expect(at('Alone')).toBeTruthy();
  });

  it('a note with wide characters gets the height that its text needs', () => {
    const latin = 'a'.repeat(56), wide = '\u8d37'.repeat(56);
    // 56 wide characters of 13px need 4 lines of a 220px note; 56 latin letters need 2
    expect(noteSize(wide).height).toBeGreaterThanOrEqual(4 * 18 + 8);
    expect(noteSize(wide).height).toBeGreaterThan(noteSize(latin).height);
    expect(noteSize('one\ntwo\nthree\nfour').height).toBeGreaterThanOrEqual(4 * 18 + 8);
  });

  it('a note goes next to an element that the same proposal adds', () => {
    load('loan-pre-approval');
    propose({ title: 'New decision with a note', operations: [{ op: 'add_element', kind: 'decision', name: 'Manual review', requires: ['Pre-approval'], expression: 'Pre-approval = "Refer"' }, { op: 'add_annotation', text: 'Asked for by the risk team', attachTo: ['Manual review'] }] });
    acceptProposal();
    const model = getState().model!;
    const el = shape(findByName(model, 'Manual review')!.id), box = shape(notes()[0].id);
    expect(box.x).toBeGreaterThanOrEqual(el.x + el.width);
    expect(Math.abs(box.y - el.y)).toBeLessThan(200);
  });

  it('update_annotation and remove_annotation find the note by its id or by its text', () => {
    load('loan-pre-approval');
    propose({ title: 'Two notes', operations: [{ op: 'add_annotation', text: 'From policy 3.2', attachTo: ['Credit risk category'] }, { op: 'add_annotation', text: 'From policy 4.1', attachTo: ['Affordability'] }] });
    acceptProposal();
    const [first, second] = notes();
    const height = shape(first.id).height;

    const long = 'From policy 3.2, in the version of March 2025. The limits changed then: ask the credit team before you change them again, and keep the test cases at the limits.';
    let answer = propose({ title: 'More detail', operations: [{ op: 'update_annotation', annotation: 'from policy 3.2', text: long }] }) as { changes: string[] };
    expect(answer.changes).toEqual([`The note "From policy 3.2" changes to "${long.slice(0, 60)}…"`]);
    acceptProposal();
    expect(notes().map(n => n.text)).toEqual([long, 'From policy 4.1']);
    expect(shape(first.id).height).toBeGreaterThan(height);

    answer = propose({ title: 'Remove', operations: [{ op: 'remove_annotation', annotation: second.id }] }) as { changes: string[] };
    expect(answer.changes).toEqual(['The note "From policy 4.1" is removed']);
    acceptProposal();
    const model = getState().model!;
    expect(notes().map(n => n.id)).toEqual([first.id]);
    expect(model.artifacts.filter(a => a.kind === 'association')).toHaveLength(1);
    expect(model.diagrams[0].shapes.some(s => s.dmnElementRef === second.id)).toBe(false);
    expect(model.diagrams[0].edges.every(e => model.artifacts.some(a => a.id === e.dmnElementRef) || model.drgElements.some(d => JSON.stringify(d).includes(e.dmnElementRef)))).toBe(true);
  });

  it('says clearly what is wrong with a note operation', () => {
    load('loan-pre-approval');
    const run = (ops: Record<string, unknown>[]) => applyOperations(structuredClone(getState().model!), structuredClone(getState().tests), ops as never);
    expect(() => run([{ op: 'add_annotation', text: ' ' }])).toThrow(/needs a text/);
    expect(() => run([{ op: 'add_annotation', text: 'x', attachTo: ['Nothing'] }])).toThrow(/no element with the name "Nothing"/);
    expect(() => run([{ op: 'add_annotation', text: 'x', position: 'middle' }])).toThrow(/right, left, above or below/);
    expect(() => run([{ op: 'update_annotation', annotation: 'nothing', text: 'x' }])).toThrow(/no note with the id or the text "nothing".*has no notes/);
    expect(() => run([{ op: 'add_annotation', text: 'Policy A' }, { op: 'add_annotation', text: 'Policy B' }, { op: 'remove_annotation', annotation: 'Policy' }])).toThrow(/More than one note fits "Policy"/);
    expect(() => run([{ op: 'add_annotation', text: 'Policy A' }, { op: 'update_annotation', annotation: 'Policy A', text: '' }])).toThrow(/Use remove_annotation/);
  });
});

describe('the table check of a table that may match more than one rule (issue 58)', () => {
  it('the fleet sample: Quote decision is clean, and the summary does not say "no overlaps"', () => {
    load('fleet-insurance');
    const model = getState().model!;
    const table = exprOf(findByName(model, 'Quote decision')) as DecisionTable;
    expect(table.hitPolicy).toBe('PRIORITY');
    const check = engine.analyzeTable(model, findByName(model, 'Quote decision')!.id);
    expect(check).toMatchObject({ status: 'complete', summary: 'No gaps. Overlaps are allowed', overlaps: [] });
    expect(check.allowedOverlaps).toBeGreaterThan(0);
    expect(check.note).toMatch(/more than one rule matches. Hit policy PRIORITY allows that/);
    // the page and the assistant get the same words
    expect(checkLabel(check)).toBe('No gaps. Overlaps are allowed');
  });

  it('the answer of analyze_table and of validate_model has the count and the note', async () => {
    load('fleet-insurance');
    const model = getState().model!;
    const check = engine.analyzeTable(model, findByName(model, 'Quote decision')!.id);
    type Answer = { element: string; status: string; summary: string; allowedOverlaps?: number; note?: string; overlaps: unknown[] };
    const one = (await handleAgentRequest({ id: 't1', action: 'analyze_table', input: { element: 'Quote decision' } })) as Answer;
    expect(one).toMatchObject({ status: 'complete', summary: 'No gaps. Overlaps are allowed', allowedOverlaps: check.allowedOverlaps, note: check.note, overlaps: [] });
    const all = (await handleAgentRequest({ id: 't2', action: 'validate_model', input: {} })) as { tables: Answer[] };
    expect(all.tables.find(t => t.element === 'Quote decision')).toMatchObject({ allowedOverlaps: check.allowedOverlaps, note: check.note });
  });

  it('a UNIQUE table without overlaps keeps the old words', () => {
    // a UNIQUE table without overlaps keeps the old words
    load('loan-pre-approval');
    const loan = getState().model!;
    expect(checkLabel(engine.analyzeTable(loan, findByName(loan, 'Credit risk category')!.id))).toBe('No gaps or overlaps');
  });
});

describe('set_description, and operations that change nothing (issue 57)', () => {
  it('a proposal with a description, a question and a note changes all three in the file', () => {
    load('fleet-insurance');
    const answer = propose({ title: 'Describe the fleet', operations: [
      { op: 'set_description', element: 'Fleet', description: 'Vehicles and their drivers.' },
      { op: 'set_description', element: 'Quote decision', description: 'Accept, refer or decline the quote.', question: 'What do we do with this quote?' },
      { op: 'add_annotation', text: 'From the underwriting guide', attachTo: ['Quote decision'] },
    ] }) as { changes: string[]; operationsWithoutEffect?: string[] };
    expect(answer.changes).toHaveLength(3);
    expect(answer.operationsWithoutEffect).toBeUndefined();
    acceptProposal();
    const xml = engine.serializeDmn(getState().model!);
    const again = engine.parseDmn(xml).model!;
    expect(findByName(again, 'Fleet')!.description).toBe('Vehicles and their drivers.');
    expect(findByName(again, 'Quote decision')).toMatchObject({ description: 'Accept, refer or decline the quote.', question: 'What do we do with this quote?' });
    expect(xml).toContain('<description>Vehicles and their drivers.</description>');
    expect(xml).toContain('<question>What do we do with this quote?</question>');
    expect(again.artifacts.some(a => a.kind === 'textAnnotation' && a.text === 'From the underwriting guide')).toBe(true);
  });

  it('refuses a set_description with nothing to set, and names the operation and the element', () => {
    load('fleet-insurance');
    // "text" is a field of other operations: here it is a mistake, and the answer says what to use
    expect(() => propose({ title: 'Mixed', operations: [
      { op: 'add_annotation', text: 'A note', attachTo: ['Fleet'] },
      { op: 'set_description', element: 'Fleet', text: 'Vehicles and their drivers.' },
    ] })).toThrow(/^Operation 2 \(set_description "Fleet"\): set_description for "Fleet" has no "description" and no "question".*It has "text".*goes in "description"/);
    expect(getState().proposal).toBeNull();
    expect(() => propose({ title: 'One', operations: [{ op: 'set_description', element: 'Fleet' }] })).toThrow(/has no "description" and no "question"/);
    expect(() => propose({ title: 'One', operations: [{ op: 'set_description', element: 'Fleet', question: 'Which fleet?' }] })).toThrow(/only a decision has a question/);
  });

  it('an empty text removes a description, and null too', () => {
    load('fleet-insurance');
    propose({ title: 'Set', operations: [{ op: 'set_description', element: 'Fleet', description: 'x' }, { op: 'set_description', element: 'Quote decision', question: 'q' }] });
    acceptProposal();
    propose({ title: 'Clear', operations: [{ op: 'set_description', element: 'Fleet', description: '' }, { op: 'set_description', element: 'Quote decision', question: '' }] });
    acceptProposal();
    expect(findByName(getState().model!, 'Fleet')!.description).toBeUndefined();
    expect((findByName(getState().model!, 'Quote decision') as { question?: string }).question).toBeUndefined();
  });

  it('names the operations of a mixed proposal that changed nothing', () => {
    load('fleet-insurance');
    const type = (findByName(getState().model!, 'Fleet') as { variable: { typeRef?: string } }).variable.typeRef;
    const answer = propose({ title: 'Mixed', operations: [
      { op: 'set_sidecar', path: 'presentation.title', value: 'Fleet quote' },
      { op: 'set_type', element: 'Fleet', typeRef: type },
      { op: 'set_description', element: 'Fleet', description: 'Vehicles and their drivers.' },
    ] }) as { changes: string[]; operationsWithoutEffect?: string[]; note?: string };
    // the place is the place in the list that was sent, with the sidecar operation counted
    expect(answer.operationsWithoutEffect).toEqual(['Operation 2 (set_type "Fleet")']);
    expect(answer.note).toMatch(/changed nothing/);
    // an error in a mixed list has the same numbering
    expect(() => propose({ title: 'Mixed', operations: [{ op: 'set_sidecar', path: 'presentation.title', value: 'x' }, { op: 'set_type', element: 'Fleet', typeRef: type }, { op: 'remove_rule', decision: 'Quote decision', rule: 99 }] })).toThrow(/^Operation 3 \(remove_rule "Quote decision", rule 99\): Rule 99 does not exist/);
  });
});

describe('evaluate_cases: many rows in one call (issue 61)', () => {
  type Row = { id: string | number; outcome: string; mismatched?: { decision: string; expected: unknown; actual: unknown; note?: string }[]; actual?: Record<string, unknown>; error?: string };
  type Answer = { file: string; unsavedChanges: boolean; evaluated: number; differentInputs: number; withExpectation: number; matches: number; mismatches: number; errors: number; noExpectation: number; rowsListed: number; rows: Row[]; moreRows?: number; note?: string };
  const run = async (input: Record<string, unknown>) => (await handleAgentRequest({ id: 't', action: 'evaluate_cases', input })) as Answer;
  const good = { 'Loan request': { amount: 180000, rate: 0.041, months: 240 }, Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668, employment: 'Employed' } };

  it('three rows, two with the same inputs and different recorded outcomes: three results, and the mismatch shows', async () => {
    const s = load('loan-pre-approval');
    const tests = JSON.stringify(s.tests);
    const a = await run({ cases: [
      { id: 'row-1', inputs: good, expect: { 'Pre-approval': 'Approved' } },
      { id: 'row-2', inputs: good, expect: { 'Pre-approval': 'Declined' } },
      { id: 3, inputs: { ...good, Applicant: { ...good.Applicant, 'credit score': 760 } }, expect: { 'Credit risk category': 'Low', 'Pre-approval': 'Approved' } },
    ] });
    expect(a).toMatchObject({ file: 'models/loan-pre-approval.dmn', unsavedChanges: false, evaluated: 3, differentInputs: 2, withExpectation: 3, matches: 2, mismatches: 1, errors: 0, noExpectation: 0, rowsListed: 1 });
    // only the row that does not match is listed, with its id and the expected and the actual value
    expect(a.rows).toEqual([{ id: 'row-2', outcome: 'mismatch', mismatched: [{ decision: 'Pre-approval', expected: 'Declined', actual: 'Approved' }], actual: { 'Pre-approval': 'Approved' } }]);
    // the same result as one evaluation of that row, where the rules are
    const one = (await handleAgentRequest({ id: 't', action: 'evaluate_case', input: { inputs: good, decisions: ['Pre-approval'] } })) as { decisions: { decision: string; value: unknown; why?: string }[] };
    expect(one.decisions[0]).toMatchObject({ decision: 'Pre-approval', value: 'Approved' });
    expect(one.decisions[0].why).toBeTruthy();
    // nothing was changed: the saved test cases and the model
    expect(JSON.stringify(getState().tests)).toBe(tests);
    expect(getState().rev).toBe(0);
    expect(getState().proposal).toBeNull();
  });

  it('lists all rows when asked, in parts, with the values of the asked decisions', async () => {
    load('loan-pre-approval');
    const cases = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, inputs: { ...good, Applicant: { ...good.Applicant, 'credit score': 600 + i * 30 } }, ...(i === 6 ? {} : { expect: { 'Pre-approval': 'Approved' } }) }));
    const all = await run({ cases, include: 'all', decisions: ['Credit risk category'], limit: 3 });
    expect(all).toMatchObject({ evaluated: 7, withExpectation: 6, noExpectation: 1, rowsListed: 7, moreRows: 4 });
    expect(all.matches + all.mismatches).toBe(6);
    expect(all.rows.map(r => r.id)).toEqual([1, 2, 3]);
    expect(Object.keys(all.rows[0].actual!)).toEqual(['Credit risk category']);
    expect(all.note).toContain('"offset": 3');
    const rest = await run({ cases, include: 'all', decisions: ['Credit risk category'], limit: 3, offset: 6 });
    expect(rest.rows).toMatchObject([{ id: 7, outcome: 'no expectation', actual: { 'Credit risk category': 'Low' } }]);
    expect(rest.moreRows).toBeUndefined();
    // the same values with the keys in another order are other inputs: FEEL can see the order (get entries)
    const turned = { Applicant: { employment: 'Employed', 'credit score': 668, 'monthly income': 5200, age: 34 }, 'Loan request': { months: 240, rate: 0.041, amount: 180000 } };
    expect((await run({ cases: [{ id: 1, inputs: good }, { id: 2, inputs: turned }] })).differentInputs).toBe(2);
    // a row with no expectation and no asked decisions gets every value
    const open = await run({ cases: [{ id: 'x', inputs: good }], include: 'all' });
    expect(Object.keys(open.rows[0].actual!).sort()).toEqual(['Affordability', 'Credit risk category', 'Pre-approval']);
  });

  it('uses the open model with its unsaved changes', async () => {
    load('loan-pre-approval');
    const rows = [{ id: 1, inputs: good, expect: { 'Credit risk category': 'Medium' } }];
    expect((await run({ cases: rows })).matches).toBe(1);
    for (const r of table(getState(), 'Credit risk category').rules) for (const o of r.outputEntries) if (o.text.trim() === '"Medium"') o.text = '"Low"';
    const changed = await run({ cases: rows });
    expect(changed.rows).toMatchObject([{ id: 1, outcome: 'mismatch', mismatched: [{ decision: 'Credit risk category', expected: 'Medium', actual: 'Low' }] }]);
  });

  it('says what is wrong with the request, and a wrong decision name in a row is a mismatch of that row', async () => {
    load('loan-pre-approval');
    await expect(run({})).rejects.toThrow('Give the rows in "cases"');
    await expect(run({ cases: [{ inputs: good }] })).rejects.toThrow('Row 1 of "cases" has no "id"');
    await expect(run({ cases: [{ id: 1 }] })).rejects.toThrow('has no "inputs" object');
    await expect(run({ cases: [{ id: 1, inputs: good, expect: 'Approved' }] })).rejects.toThrow('"expect" of row 1');
    await expect(run({ cases: [{ id: 1, inputs: good }], decisions: ['Nothing'] })).rejects.toThrow(/There is no decision with the name or id "Nothing" in this model\. The decisions are: .*Pre-approval/);
    await expect(run({ cases: [{ id: 1, inputs: good }], include: 'some' })).rejects.toThrow('"include" must be');
    await expect(run({ cases: [{ id: 1, inputs: good }], limit: 501 })).rejects.toThrow('"limit" must be a whole number from 1 to 500');
    await expect(run({ cases: Array.from({ length: 5001 }, (_, i) => ({ id: i, inputs: good })) })).rejects.toThrow('One call takes at most 5000');
    const odd = await run({ cases: [{ id: 'r', inputs: good, expect: { 'Pre approval': 'Approved', 'Pre-approval': 'Approved' } }] });
    expect(odd.rows).toMatchObject([{ id: 'r', outcome: 'mismatch', mismatched: [{ decision: 'Pre approval', expected: 'Approved', note: 'The model has no decision with this name.' }] }]);
  });

  it('a row that the engine cannot evaluate is an error, also when nothing or null was expected', async () => {
    load('loan-pre-approval');
    const bad = { ...good, Applicant: { ...good.Applicant, 'credit score': 'high' } };
    const a = await run({ cases: [
      { id: 'none', inputs: bad },
      { id: 'null', inputs: bad, expect: { 'Credit risk category': null } },
      { id: 'ok', inputs: good, expect: { 'Pre-approval': 'Approved' } },
    ] });
    expect(a).toMatchObject({ evaluated: 3, matches: 1, mismatches: 0, errors: 2, noExpectation: 0, rowsListed: 2 });
    expect(a.rows.map(r => [r.id, r.outcome])).toEqual([['none', 'error'], ['null', 'error']]);
    expect(a.rows[0].error).toBeTruthy();
  });

  it('takes a decision of an imported model by its qualified name', async () => {
    setImportedModels({});
    const rates = engine.parseDmn(sample('rates.dmn')).model!;
    setImportedModels({ [rates.namespace]: rates });
    try {
      load('quote-with-rates');
      const inputs = { Order: { amount: 1000, express: false }, 'rates.Customer': { name: 'Ann', region: 'North', 'loyalty years': 1 } };
      const a = await run({ cases: [{ id: 1, inputs, expect: { 'rates.Base rate': 0.05, Price: 1050 } }], decisions: ['rates.Base rate', 'Price'], include: 'all' });
      expect(a).toMatchObject({ evaluated: 1, matches: 1, errors: 0 });
      expect(a.rows[0].actual).toEqual({ 'rates.Base rate': 0.05, Price: 1050 });
      await expect(run({ cases: [{ id: 1, inputs }], decisions: ['rates.Nothing'] })).rejects.toThrow('rates.Nothing');
    } finally {
      setImportedModels({});
    }
  });
});

describe('the example of a gap (issue 59)', () => {
  it('the fleet sample: the gap of Discount rate has a count that can be, and it is not called inputs', async () => {
    load('fleet-insurance');
    const model = getState().model!;
    const check = engine.analyzeTable(model, findByName(model, 'Discount rate')!.id);
    expect(check.gaps).toHaveLength(1);
    for (const v of Object.values(check.gaps[0].example)) if (typeof v === 'number') expect(v).toBeGreaterThanOrEqual(0);
    expect(check.computedColumns).toContain('sum(Driver profiles.recent claims)');
    // the answer to the assistant
    const answer = (await handleAgentRequest({ id: 't1', action: 'analyze_table', input: { element: 'Discount rate' } })) as { computedColumns?: string[]; exampleNote?: string; gaps: Record<string, unknown>[] };
    expect(answer.computedColumns).toContain('count(Fleet.vehicles)');
    expect(answer.exampleNote).toContain('is not an input of the model');
    expect(answer.gaps[0].exampleInputs).toBeUndefined();
    expect((answer.gaps[0].exampleColumnValues as Record<string, unknown>)['sum(Driver profiles.recent claims)']).toBe(1);
    // a table that reads input data only keeps "exampleInputs"
    load('loan-pre-approval');
    const loan = getState().model!;
    (exprOf(findByName(loan, 'Credit risk category')) as DecisionTable).rules.pop();
    const plain = (await handleAgentRequest({ id: 't2', action: 'analyze_table', input: { element: 'Credit risk category' } })) as { computedColumns?: string[]; gaps: Record<string, unknown>[] };
    expect(plain.computedColumns).toBeUndefined();
    expect(plain.gaps[0].exampleInputs).toBeTruthy();
  });
});

describe('get_element for a boxed conditional, filter or loop (issue 63)', () => {
  type Part = { role: string; means: string; path?: string; expression?: string; boxed?: { kind: string; parts: Part[] }; kind?: string; xml?: string; text?: string };
  type Answer = { logic: string; boxed?: { kind: string; iteratorVariable?: string; parts: Part[]; note: string }; xml?: string; asText: string; expression?: string };
  const get = async (element: string) => (await handleAgentRequest({ id: 't', action: 'get_element', input: { element } })) as Answer;
  const short = (a: Answer) => a.boxed!.parts.map(p => [p.role, p.expression]);

  it('gives the parts of a filter, a conditional, a for and a some of the fleet sample', async () => {
    load('fleet-insurance');
    const filter = await get('High value vehicles');
    expect(filter.logic).toBe('Boxed filter');
    expect(filter.boxed).toMatchObject({ kind: 'filter' });
    expect(filter.boxed!.iteratorVariable).toBeUndefined();
    expect(short(filter)).toEqual([['in', 'Fleet.vehicles'], ['match', 'item.value > 50000']]);
    expect(filter.boxed!.parts[1].means).toContain('The item has the name "item"');
    // since version 1.1 the workbench has an editor for it: each part has its path
    expect(filter.boxed!.parts.map(p => p.path)).toEqual(['in', 'match']);
    expect(filter.boxed!.note).toContain('set_expression');
    expect(filter.xml).toBe('<filter>\n  <in>\n    <literalExpression>\n      <text>Fleet.vehicles</text>\n    </literalExpression>\n  </in>\n  <match>\n    <literalExpression>\n      <text>item.value &gt; 50000</text>\n    </literalExpression>\n  </match>\n</filter>');
    expect(filter.asText).toContain('boxed filter (in "match", "item" is one item of the list)\n    in: Fleet.vehicles\n    match: item.value > 50000');

    const cond = await get('Cover note');
    expect(short(cond)).toEqual([
      ['if', 'Policy.cover = "comprehensive" and not(Has young driver)'],
      ['then', '"Full cover, any named driver"'],
      ['else', 'if Has young driver then "Young drivers need an extra excess" else "Third party only"'],
    ]);
    const some = await get('Has young driver');
    expect(some.boxed).toMatchObject({ kind: 'some', iteratorVariable: 'd' });
    expect(short(some)).toEqual([['in', 'Fleet.drivers'], ['satisfies', 'Age in years(d.birth date, Policy.start date) < 25']]);
    const loop = await get('Vehicle labels');
    expect(loop.boxed).toMatchObject({ kind: 'for', iteratorVariable: 'one vehicle' });
    expect(short(loop)).toEqual([['in', 'Fleet.vehicles'], ['return', 'one vehicle.kind + " " + one vehicle.id']]);
    expect(loop.asText).toContain('boxed for, each item has the name "one vehicle"');
    // an element with FEEL or a table has no "boxed"
    expect((await get('Worst driver score')).boxed).toBeUndefined();
    expect((await get('Worst driver score')).xml).toBeUndefined();
  });

  it('reads a boxed expression inside another one, and the file is written as it was', async () => {
    const odd = (text: string) => text.replace('<conditional>', '<conditional>\n      <if><literalExpression><text>true</text></literalExpression></if>');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="https://example.org/m">
  <inputData id="i" name="Order"><variable name="Order"/></inputData>
  <decision id="d" name="Big lines">
    <variable name="Big lines"/>
    <informationRequirement><requiredInput href="#i"/></informationRequirement>
    <conditional>
      <if><literalExpression><text>Order.express</text></literalExpression></if>
      <then><filter><in><literalExpression><text>Order.lines</text></literalExpression></in><match><literalExpression><text>amount &gt; 100</text></literalExpression></match></filter></then>
      <else><list><literalExpression><text>1</text></literalExpression></list></else>
    </conditional>
  </decision>
</definitions>
`;
    const model = engine.parseDmn(xml).model!;
    setState({ model, tests: parseTests('').doc, filePath: 'models/m.dmn', sidecar: null, ...evaluateAll(model, parseTests('').doc), proposal: null, proposalOptions: [] });
    const a = await get('Big lines');
    expect(a.boxed!.parts.map(p => p.role)).toEqual(['if', 'then', 'else']);
    expect(a.boxed!.parts[1].boxed).toMatchObject({ kind: 'filter', parts: [{ role: 'in', path: 'then/in', expression: 'Order.lines' }, { role: 'match', path: 'then/match', expression: 'amount > 100' }] });
    expect(a.boxed!.parts[2]).toMatchObject({ role: 'else', path: 'else', kind: 'list' });
    expect(a.boxed!.parts[2].text).toContain('1: 1');
    expect(a.asText).toContain('then:\n      boxed filter');
    // the path of a part works in set_expression
    await handleAgentRequest({ id: 't3', action: 'propose_change', input: { summary: 'One part', operations: [{ op: 'set_expression', element: 'Big lines', path: 'then/match', text: 'amount > 200' }] } });
    expect(JSON.stringify(getState().proposal?.model ?? {})).toContain('amount > 200');
    setState({ proposal: null, proposalOptions: [] });
    // reading does not change the model: the same XML goes out
    expect(engine.serializeDmn(getState().model!)).toBe(engine.serializeDmn(engine.parseDmn(xml).model!));
    expect(engine.serializeDmn(getState().model!)).toContain('<text>amount &gt; 100</text>');

    // a shape that is not of the standard (two times "if") is kept as XML: the parts, the XML, and no path
    const kept = engine.parseDmn(odd(xml)).model!;
    setState({ model: kept, tests: parseTests('').doc, filePath: 'models/m.dmn', sidecar: null, ...evaluateAll(kept, parseTests('').doc), proposal: null, proposalOptions: [] });
    const k = await get('Big lines');
    expect(k.logic).toBe('Boxed conditional');
    expect(k.boxed!.note).toContain('has no editor for it');
    expect(k.boxed!.parts[0].path).toBeUndefined();
    expect(k.xml).toContain('<conditional>');
    expect(k.asText).toContain('boxed conditional (the workbench keeps it and evaluates it, but has no editor for it)');
    expect(engine.serializeDmn(getState().model!)).toBe(engine.serializeDmn(engine.parseDmn(odd(xml)).model!));
  });
});
