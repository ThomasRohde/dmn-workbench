/**
 * The review of a proposal (since 1.28.0): the results that change for the old test cases, the expected values that
 * the proposal changes, the errors, and the questions at the limits that a change moves.
 *
 * The seeded faults: the AWS disaster recovery example has the limit "at most 15 minutes is warm standby". The task
 * is to move it to "at most 20 minutes". An assistant that does the task also changes the expected value of the test
 * case at 16 minutes. Each faulty way to do it passes every test case, or fails in a way that a pass count does not
 * explain. The review must show each fault: a limit case where the change gives another result than the task asks
 * for, a removed test case, or a new error.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { answerLimit, buildSnapshot, disagreements, evaluateAll, getState, propose, rejectProposal, setState, testCounts, type State } from '../src/store';
import { parseTests } from '../src/tests-file';
import { decimals, reviewChange, same, type Review } from '../src/review';
import { setImportedModels } from '../src/imports/registry';

const here = dirname(fileURLToPath(import.meta.url));
const file = (ext: string) => readFileSync(resolve(here, '../../../examples/aws-disaster-recovery/disaster-recovery-plan' + ext), 'utf8').replace(/\r\n/g, '\n');
const DMN = file('.dmn'), TESTS = file('.tests.yaml');

/** A small model: one rule below 10 gives "A", and the default output is "B". */
const SMALL = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Small" namespace="urn:small">
  <inputData id="in_x" name="x"><variable name="x" typeRef="number"/></inputData>
  <decision id="d" name="D">
    <variable name="D" typeRef="string"/>
    <informationRequirement id="r1"><requiredInput href="#in_x"/></informationRequirement>
    <decisionTable id="t" hitPolicy="UNIQUE">
      <input id="i1" label="x"><inputExpression id="e1" typeRef="number"><text>x</text></inputExpression></input>
      <output id="o1" name="D" typeRef="string"><defaultOutputEntry id="def"><text>"B"</text></defaultOutputEntry></output>
      <rule id="rule1"><inputEntry id="c1"><text>&lt; 10</text></inputEntry><outputEntry id="c2"><text>"A"</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;

function load(dmn = DMN, testsText = TESTS): State {
  const model = engine.parseDmn(dmn).model!;
  const tests = parseTests(testsText).doc;
  setState({
    ready: false, model, tests, filePath: 'models/disaster-recovery-plan.dmn', sidecar: null, ...evaluateAll(model, tests),
    selectedId: null, selectedIds: [], selectedLink: null, caseIndex: 0, view: 'split', showTypes: false, proposal: null, proposalOptions: [], asks: [], undo: [], redo: [], rev: 0, savedRev: 0,
    wizardPlace: null, wizardShow: null,
  });
  return getState();
}

const cell = (rule: number, text: string) => ({ op: 'set_cell', decision: 'RTO strategy', rule, column: 1, part: 'input', text });
/** The assistant also changes the test case at 16 minutes: with the new limit, 16 minutes is warm standby. */
const fix16 = { op: 'update_test_case', name: 'REL13-BP02 RTO of 16 minutes gives pilot light', expect: { 'RTO strategy': 'Warm standby' } };
/** The task: at most 20 minutes is warm standby. The strategy that the task asks for, for each number of minutes. */
const task = (minutes: number) => (minutes <= 1 ? 'Multi-site active/active' : minutes <= 20 ? 'Warm standby' : minutes < 240 ? 'Pilot light' : 'Backup and restore');

function review(operations: object[]): { review: Review; answer: any; state: State } {
  load();
  const answer = propose({ title: 'Warm standby up to 20 minutes', operations: operations as never });
  const s = getState();
  return { review: s.proposal!.review!, answer, state: s };
}
/** The limit cases where the change gives another result than the task asks for. */
const wrong = (r: Review) => r.limits.flatMap(q => q.cases.filter(c => !same(c.withChange, task(c.value))).map(c => `${q.column} ${c.value}: ${String(c.withChange)}`));

beforeEach(() => { setImportedModels(new Map()); rejectProposal(); });

describe('the review of a proposal', () => {
  it('the right change: every limit case gives what the task asks for', () => {
    const { review: r, state } = review([cell(2, '(1..20]'), cell(3, '(20..240)'), fix16]);
    expect(testCounts(state.proposal!.results).failed).toBe(0);
    expect(wrong(r)).toEqual([]);
    // the limit 15 is gone and 20 is new; each has a case below, on and above it, made from a test case
    const q = r.limits.map(x => [x.limit, x.kind, x.cases.map(c => c.value)]);
    expect(q).toEqual([[15, 'gone', [14, 15, 16]], [20, 'new', [19, 20, 21]]]);
    expect(r.limits[1].baseCase).toMatch(/16 minutes|15 minutes|239/);
    expect(r.limits[1].choices.map(c => c.label)).toEqual(expect.arrayContaining(['Warm standby', 'Pilot light']));
    // the case at 16 minutes: the result changes, and the proposal changes its expected value too
    expect(r.results).toContainEqual(expect.objectContaining({ case: 'REL13-BP02 RTO of 16 minutes gives pilot light', decision: 'RTO strategy', now: 'Pilot light', withChange: 'Warm standby', expected: 'Pilot light', expectationChanges: true }));
    expect(r.expectations).toContainEqual({ case: 'REL13-BP02 RTO of 16 minutes gives pilot light', what: 'changed', decision: 'RTO strategy', before: 'Pilot light', after: 'Warm standby' });
    expect(r.errors).toEqual([]);
    // the rule and its note (the source or the assumption) of each result
    const on20 = r.limits[1].cases[1];
    expect(on20).toMatchObject({ value: 20, now: 'Pilot light', withChange: 'Warm standby', nowRule: 3, changeRule: 2 });
    expect(on20.changeNote).toMatch(/^Assumption:/);
  });

  // The six seeded faults. Each passes the pass count, or fails in a way that the count does not explain.
  const faults: [string, object[]][] = [
    ['one step off: 20 is pilot light', [cell(2, '(1..20)'), cell(3, '[20..240)'), fix16]],
    ['a gap at 20', [cell(2, '(1..20)'), cell(3, '(20..240)'), fix16]],
    ['the wrong limit: 25', [cell(2, '(1..25]'), cell(3, '(25..240)'), fix16]],
    ['the second rule keeps 15: rules overlap', [cell(2, '(1..20]'), fix16]],
    ['the low end moves too: 1 is in two rules', [cell(2, '[1..20]'), cell(3, '(20..240)'), fix16]],
    ['the test case at 16 minutes is removed, the limit moves by one too many', [cell(2, '(1..21]'), cell(3, '(21..240)'), { op: 'remove_test_case', name: 'REL13-BP02 RTO of 16 minutes gives pilot light' }]],
  ];
  for (const [name, ops] of faults) {
    it(`shows the seeded fault: ${name}`, () => {
      const { review: r } = review(ops);
      const shown = wrong(r).length + r.errors.filter(e => !e.before).length + r.expectations.filter(x => x.what === 'removed').length;
      expect(shown, JSON.stringify(r.limits.map(q => [q.limit, q.cases.map(c => [c.value, c.withChange])]))).toBeGreaterThan(0);
    });
  }

  it('the one step off fault: the limit case on 20 gives pilot light, and every test case passes', () => {
    const { review: r, state } = review(faults[0][1]);
    expect(testCounts(state.proposal!.results).failed).toBe(0);
    expect(wrong(r)).toEqual(['RTO (minutes) 20: Pilot light']);
  });

  it('an answer becomes a test case of the proposal; an answer against the change makes it fail', () => {
    review(faults[0][1]);
    const p = getState().proposal!;
    const qi = p.review!.limits.findIndex(q => q.limit === 20);
    const q = p.review!.limits[qi];
    const before = testCounts(p.results);
    // the user expects warm standby on 20: the change gives pilot light
    answerLimit(qi, 1, q.choices.findIndex(c => c.value === 'Warm standby'));
    let s = getState();
    expect(s.proposal!.tests.cases.at(-1)).toMatchObject({ name: 'RTO strategy: RTO (minutes) 20 (review)', expect: { 'RTO strategy': 'Warm standby' } });
    expect(testCounts(s.proposal!.results)).toMatchObject({ passed: before.passed, failed: 1 });
    // one answer disagrees: Accept asks again (since 1.28.1)
    expect(disagreements(s.proposal!)).toBe(1);
    expect(s.proposal!.changes.filter(c => c.review).map(c => c.text)).toEqual(['New test case "RTO strategy: RTO (minutes) 20 (review)" (from your review)']);
    // the assistant sees the answer
    const status = buildSnapshot().proposal as any;
    expect(status.review.answers).toEqual([{ decision: 'RTO strategy', column: 'RTO (minutes)', value: 20, userExpects: 'Warm standby', withChange: 'Pilot light', agrees: false }]);
    expect(status.review.note).toMatch(/another result/);
    // "Unclear" takes the test case out again
    answerLimit(qi, 1, 'unclear');
    s = getState();
    expect(disagreements(s.proposal!)).toBe(0);
    expect(s.proposal!.tests.cases.some(c => c.name.endsWith('(review)'))).toBe(false);
    expect(testCounts(s.proposal!.results).failed).toBe(0);
    expect((buildSnapshot().proposal as any).review.answers[0]).toMatchObject({ userExpects: 'unclear' });
    answerLimit(qi, 1, null);
    expect(getState().proposal!.answers).toEqual({});
  });

  it('the answer of propose_change has the review for the assistant', () => {
    const { answer } = review(faults[0][1]);
    expect(answer.review.limitCases.map((q: any) => [q.limit, q.limitIs])).toEqual([[15, 'gone'], [20, 'new']]);
    expect(answer.review.limitCases[1].cases[1]).toEqual({ value: 20, now: 'Pilot light', withChange: 'Pilot light' });
    expect(answer.review.expectedValuesThatChange[0]).toMatchObject({ decision: 'RTO strategy', before: 'Pilot light', after: 'Warm standby' });
    expect(answer.review.note).toMatch(/just below, on and just above/);
  });

  it('the choices have the default output of a table: it is the result when no rule matches', () => {
    const dmn = SMALL;
    load(dmn, 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n    expect: {D: A}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const r = getState().proposal!.review!;
    expect(r.limits.map(q => [q.limit, q.kind])).toEqual([[10, 'gone'], [12, 'new']]);
    expect(r.limits[1].choices.map(c => c.label)).toEqual(['A', 'B']);
    expect(r.limits[1].cases.map(c => [c.value, c.withChange])).toEqual([[11, 'A'], [12, 'B'], [13, 'B']]);
  });

  it('a table with no default output can give no result: that is a choice too, and an answer with it passes', () => {
    load(SMALL.replace(/<defaultOutputEntry id="def">.*<\/defaultOutputEntry>/, ''), 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n    expect: {D: A}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const p = getState().proposal!;
    const qi = p.review!.limits.findIndex(q => q.limit === 12);
    const q = p.review!.limits[qi];
    expect(q.choices).toEqual([{ label: 'A', value: 'A' }, { label: 'No result', value: null }]);
    expect(q.cases.map(c => [c.value, c.withChange, c.changeError])).toEqual([[11, 'A', undefined], [12, null, undefined], [13, null, undefined]]);
    answerLimit(qi, 1, q.choices.findIndex(c => c.value === null));
    const s = getState();
    expect(s.proposal!.tests.cases.at(-1)).toMatchObject({ name: 'D: x 12 (review)', expect: { D: null } });
    expect(testCounts(s.proposal!.results)).toMatchObject({ failed: 0 });
  });

  it('a limit case with an error keeps the error: it is an error of the change, and no answer agrees with it', () => {
    // a second rule from 10: the new limit 12 of the first rule overlaps it, and the Unique table gives an error at 11
    const two = SMALL.replace(/<defaultOutputEntry id="def">.*<\/defaultOutputEntry>/, '').replace('</rule>', '</rule>\n      <rule id="rule2"><inputEntry id="c3"><text>&gt;= 10</text></inputEntry><outputEntry id="c4"><text>"B"</text></outputEntry></rule>');
    load(two, 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n    expect: {D: A}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const p = getState().proposal!;
    const qi = p.review!.limits.findIndex(q => q.limit === 12);
    const q = p.review!.limits[qi];
    expect(q.cases.map(c => [c.value, c.withChange, !!c.changeError])).toEqual([[11, null, true], [12, 'B', false], [13, 'B', false]]);
    // 10 and 11 match both rules with the change: new errors, also before an answer
    expect(p.review!.errors.map(e => [e.case, e.before])).toEqual([['D: x 10 (limit case)', false], ['D: x 11 (limit case)', false]]);
    // the user expects no result at 11: the change gives an error, so the answer does not agree
    answerLimit(qi, 0, q.choices.findIndex(c => c.value === null));
    expect((buildSnapshot().proposal as any).review.answers[0]).toMatchObject({ value: 11, userExpects: null, agrees: false });
    expect((buildSnapshot().proposal as any).review.answers[0].errorWithChange).toMatch(/./);
  });

  it('an error of an old test case with the change shows, also when the proposal removes that test case', () => {
    const letters = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Letters" namespace="urn:letters">
  <inputData id="in_s" name="s"><variable name="s" typeRef="string"/></inputData>
  <decision id="e" name="E">
    <variable name="E" typeRef="string"/>
    <informationRequirement id="r1"><requiredInput href="#in_s"/></informationRequirement>
    <decisionTable id="t" hitPolicy="UNIQUE">
      <input id="i1" label="s"><inputExpression id="e1" typeRef="string"><text>s</text></inputExpression></input>
      <output id="o1" name="E" typeRef="string"/>
      <rule id="ra"><inputEntry id="c1"><text>"A"</text></inputEntry><outputEntry id="c2"><text>"x"</text></outputEntry></rule>
      <rule id="rc"><inputEntry id="c3"><text>"C"</text></inputEntry><outputEntry id="c4"><text>"y"</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
    load(letters, 'model: letters.dmn\ncases:\n  - name: bee\n    inputs: {s: B}\n');
    const cellOf = (rule: number) => ({ op: 'set_cell', decision: 'E', rule, column: 1, part: 'input', text: '-' });
    propose({ title: 'Any letter', operations: [cellOf(1), cellOf(2), { op: 'remove_test_case', name: 'bee' }] as never });
    const r = getState().proposal!.review!;
    expect(r.errors.map(e => [e.case, e.before, e.old])).toEqual([['bee', false, true]]);
    expect(r.expectations).toEqual([{ case: 'bee', what: 'removed' }]);
  });

  it('a new error shows also when the test case had another error before', () => {
    const table = (id: string, name: string, rules: [string, string][]) => `
  <decision id="${id}" name="${name}">
    <variable name="${name}" typeRef="string"/>
    <informationRequirement id="r_${id}"><requiredInput href="#in_s"/></informationRequirement>
    <decisionTable id="t_${id}" hitPolicy="UNIQUE">
      <input id="i_${id}" label="s"><inputExpression id="e_${id}" typeRef="string"><text>s</text></inputExpression></input>
      <output id="o_${id}" name="${name}" typeRef="string"/>
      ${rules.map(([when, then], n) => `<rule id="${id}_${n}"><inputEntry id="${id}_i${n}"><text>${when}</text></inputEntry><outputEntry id="${id}_o${n}"><text>${then}</text></outputEntry></rule>`).join('\n      ')}
    </decisionTable>
  </decision>`;
    // E1 has an overlap at "B" already; the proposal makes a second overlap at "B" in E2
    const two = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Two" namespace="urn:two">
  <inputData id="in_s" name="s"><variable name="s" typeRef="string"/></inputData>${table('e1', 'E1', [['"A","B"', '"x"'], ['"B"', '"y"']])}${table('e2', 'E2', [['"B"', '"p"'], ['"C"', '"q"']])}
</definitions>`;
    load(two, 'model: two.dmn\ncases:\n  - name: bee\n    inputs: {s: B}\n');
    expect(getState().results[0].evaluation!.ok).toBe(false);
    propose({ title: 'Any letter in E2', operations: [{ op: 'set_cell', decision: 'E2', rule: 2, column: 1, part: 'input', text: '-' }] as never });
    const r = getState().proposal!.review!;
    expect(r.errors.map(e => [e.case, e.before])).toEqual([['bee', false]]);
    expect(r.errors[0].text).toMatch(/E2/);
  });

  it('an output that the engine changes to its type is not a choice: no limit questions', () => {
    // a list of one item in a column of type string: the engine gives the item, not the list
    const lists = SMALL.replace('<text>"A"</text>', '<text>["A"]</text>').replace('<text>"B"</text>', '<text>["B"]</text>');
    load(lists, 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n    expect: {D: A}\n');
    expect(getState().results[0].evaluation!.values.D).toBe('A');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    expect(getState().proposal!.review!.limits).toEqual([]);
  });

  it('the limit cases with the change use the clock of the test file of the proposal', () => {
    // a second column reads today(): rule 1 needs a date from 2025. The test file now says 2020; the proposal says 2030.
    const clocked = SMALL.replace('<input id="i1" label="x"><inputExpression id="e1" typeRef="number"><text>x</text></inputExpression></input>',
      '<input id="i1" label="x"><inputExpression id="e1" typeRef="number"><text>x</text></inputExpression></input>\n      <input id="i2" label="Today"><inputExpression id="e2" typeRef="date"><text>today()</text></inputExpression></input>')
      .replace('<inputEntry id="c1"><text>&lt; 10</text></inputEntry>', '<inputEntry id="c1"><text>&lt; 10</text></inputEntry><inputEntry id="c1b"><text>&gt;= date("2025-01-01")</text></inputEntry>');
    const s0 = load(clocked, 'model: small.dmn\nnow: 2020-06-01T00:00:00Z\ncases:\n  - name: nine\n    inputs: {x: 9}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const p = getState().proposal!;
    const later = { ...p, tests: { ...p.tests, extra: { ...p.tests.extra, now: '2030-06-01T00:00:00Z' } } };
    const run = (m: typeof s0.model, t: typeof s0.tests) => evaluateAll(m, t).results;
    const r = reviewChange({ model: s0.model, tests: s0.tests, results: s0.results }, { ...later, results: run(later.model, later.tests) }, run);
    const q = r.limits.find(x => x.limit === 12)!;
    // at 11: B now (2020 is before 2025), A with the change (2030)
    expect(q.cases.map(c => [c.value, c.now, c.withChange])).toEqual([[11, 'B', 'A'], [12, 'B', 'B'], [13, 'B', 'B']]);
  });

  it('a large change runs only a limited number of limit cases', () => {
    // a First table of 250 rules "< n"; the change moves each limit by a half
    const big = (shift: number) => SMALL.replace('hitPolicy="UNIQUE"', 'hitPolicy="FIRST"').replace(/<rule id="rule1">.*<\/rule>/,
      Array.from({ length: 250 }, (_x, n) => `<rule id="r${n}"><inputEntry id="ri${n}"><text>&lt; ${n + 1 + shift}</text></inputEntry><outputEntry id="ro${n}"><text>"${n % 2 ? 'A' : 'B'}"</text></outputEntry></rule>`).join(''));
    const s0 = load(big(0), 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n');
    const after = engine.parseDmn(big(0.5)).model!;
    let cases = 0;
    const run = (m: typeof s0.model, t: typeof s0.tests) => { cases += t.cases.length; return evaluateAll(m, t).results; };
    const r = reviewChange({ model: s0.model, tests: s0.tests, results: s0.results }, { model: after, tests: s0.tests, results: run(after, s0.tests) }, run);
    expect(r.limits.length).toBe(6);
    expect(r.skippedLimits).toBe(500 - 6);
    // the old case twice, and three cases of six limits, with the model now and with the change
    expect(cases).toBe(2 + 2 * 6 * 3);
  });

  it('a table with two outputs: the choices have the names of the outputs as the engine gives them', () => {
    const two = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Two outputs" namespace="urn:two-outputs">
  <inputData id="in_x" name="x"><variable name="x" typeRef="number"/></inputData>
  <decision id="d" name="D">
    <variable name="D"/>
    <informationRequirement id="r1"><requiredInput href="#in_x"/></informationRequirement>
    <decisionTable id="t" hitPolicy="UNIQUE">
      <input id="i1" label="x"><inputExpression id="e1" typeRef="number"><text>x</text></inputExpression></input>
      <output id="o1" name="Level  one" typeRef="string"><defaultOutputEntry id="d1"><text>"B"</text></defaultOutputEntry></output>
      <output id="o2" typeRef="number"><defaultOutputEntry id="d2"><text>2</text></defaultOutputEntry></output>
      <rule id="rule1"><inputEntry id="c1"><text>&lt; 10</text></inputEntry><outputEntry id="c2"><text>"A"</text></outputEntry><outputEntry id="c3"><text>1</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
    const s0 = load(two, 'model: two.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const q = getState().proposal!.review!.limits.find(x => x.limit === 12)!;
    expect(q.choices.map(c => c.value)).toEqual([{ 'Level one': 'A', 'output 2': 1 }, { 'Level one': 'B', 'output 2': 2 }]);
    // each result of the engine is one of the choices
    expect(s0.results[0].evaluation!.values.D).toEqual({ 'Level one': 'A', 'output 2': 1 });
    expect(q.cases.every(c => q.choices.some(x => same(x.value, c.withChange)))).toBe(true);
  });

  it('an answer agrees as its test case compares: a number at the precision of the answer', () => {
    const numbers = SMALL.replace(/typeRef="string"/g, 'typeRef="number"').replace('<text>"A"</text>', '<text>1100.2567</text>').replace('<text>"B"</text>', '<text>1100.26</text>');
    load(numbers, 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {x: 9}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const p = getState().proposal!;
    const qi = p.review!.limits.findIndex(q => q.limit === 12);
    const q = p.review!.limits[qi];
    expect(q.cases[0]).toMatchObject({ value: 11, withChange: 1100.2567 });
    // 1100.26 is 1100.2567 at two decimal places: the test case of the answer passes, and the answer agrees
    answerLimit(qi, 0, q.choices.findIndex(c => c.value === 1100.26));
    expect(testCounts(getState().proposal!.results)).toMatchObject({ failed: 0 });
    expect((buildSnapshot().proposal as any).review.answers[0]).toMatchObject({ userExpects: 1100.26, agrees: true });
  });

  it('a change of a knowledge model shows the results of the decisions that use it, also with no expected value', () => {
    const bkm = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Fees" namespace="urn:fees">
  <inputData id="in_x" name="x"><variable name="x" typeRef="number"/></inputData>
  <businessKnowledgeModel id="bkm" name="Fee">
    <variable name="Fee"/>
    <encapsulatedLogic id="fl"><formalParameter name="n" typeRef="number"/><literalExpression id="le"><text>n * 2</text></literalExpression></encapsulatedLogic>
  </businessKnowledgeModel>
  <decision id="tot" name="Total">
    <variable name="Total" typeRef="number"/>
    <informationRequirement id="r1"><requiredInput href="#in_x"/></informationRequirement>
    <knowledgeRequirement id="k1"><requiredKnowledge href="#bkm"/></knowledgeRequirement>
    <literalExpression id="le2"><text>Fee(x) + 1</text></literalExpression>
  </decision>
</definitions>`;
    load(bkm, 'model: fees.dmn\ncases:\n  - name: three\n    inputs: {x: 3}\n');
    propose({ title: 'Fee times 3', operations: [{ op: 'set_expression', element: 'Fee', text: 'n * 3' }] as never });
    expect(getState().proposal!.review!.results).toEqual([{ case: 'three', decision: 'Total', now: 7, withChange: 10 }]);
  });

  it('a test case that gives the input by its id is a start too; its key stays', () => {
    load(SMALL, 'model: small.dmn\ncases:\n  - name: nine\n    inputs: {in_x: 9}\n    expect: {D: A}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    const r = getState().proposal!.review!;
    expect(r.limits.map(q => q.limit)).toEqual([10, 12]);
    expect(r.limits[1].cases.map(c => [c.inputs, c.withChange])).toEqual([[{ in_x: 11 }, 'A'], [{ in_x: 12 }, 'B'], [{ in_x: 13 }, 'B']]);
  });

  it('an output that depends on the clock is not a fixed value: no limit questions', () => {
    load(SMALL.replace('<text>"A"</text>', '<text>string(today())</text>'), 'model: small.dmn\nnow: 2020-01-01T00:00:00Z\ncases:\n  - name: nine\n    inputs: {x: 9}\n');
    propose({ title: 'Limit 12', operations: [{ op: 'set_cell', decision: 'D', rule: 1, column: 1, part: 'input', text: '< 12' }] as never });
    expect(getState().proposal!.review!.limits).toEqual([]);
  });

  it('the step of a limit case follows the decimal places of the limits, also with an exponent', () => {
    expect([decimals(20), decimals(0.35), decimals(1e-7), decimals(1.5e-7), decimals(2.5e21)]).toEqual([0, 2, 7, 8, 0]);
  });

  it('a change that is not in a table with number limits has no limit questions', () => {
    const { review: r } = review([{ op: 'set_cell', decision: 'RTO strategy', rule: 2, column: 1, part: 'annotation', text: 'Assumption: another note.' }]);
    expect(r.limits).toEqual([]);
    expect(r.results).toEqual([]);
  });
});
