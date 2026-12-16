import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeTable, createEngine, createModel, fixedOutputs, parseDmn, tableColumns, tableLimits } from '../src';
import type { Decision, DecisionTable, DmnModel, HitPolicy } from '../src';

const loan = () => parseDmn(readFileSync(new URL('./fixtures/loan-pre-approval.dmn', import.meta.url), 'utf8')).model!;

function model(hitPolicy: HitPolicy, inputs: string[], rules: string[][]): DmnModel {
  const m = createModel('T');
  const table: DecisionTable = {
    kind: 'decisionTable',
    hitPolicy,
    inputs: inputs.map((text) => ({ expression: { kind: 'literal', text } })),
    outputs: [{ name: 'out' }],
    annotations: [],
    rules: rules.map((cells) => ({ inputEntries: cells.slice(0, inputs.length).map((text) => ({ text })), outputEntries: [{ text: cells[inputs.length] }], annotationEntries: [] })),
  };
  m.drgElements = [
    ...inputs.map((name) => ({ kind: 'inputData' as const, id: `in_${name}`, name, variable: { name } })),
    { kind: 'decision', id: 'd', name: 'D', variable: { name: 'D' }, informationRequirements: inputs.map((n) => ({ requiredInput: `in_${n}` })), knowledgeRequirements: [], authorityRequirements: [], expression: table } as Decision,
  ];
  return m;
}

const tableOf = (m: DmnModel) => (m.drgElements[m.drgElements.length - 1] as Decision).expression as DecisionTable;

describe('gap check of a table that collects', () => {
  const rules = [['< 10', '"low"'], ['> 20', '"high"']];
  it('COLLECT with no aggregation: no rule matches is a remark, not a gap', () => {
    const a = analyzeTable(model('COLLECT', ['x'], rules), 'd');
    expect(a.status).toBe('complete');
    expect(a.summary).toBe('No gaps that matter');
    expect(a.gaps).toEqual([]);
    expect(a.emptyResults).toHaveLength(1);
    expect(a.emptyResults![0].description).toBe('No rule matches when x in [10..20]. The table gives an empty list.');
    expect(a.emptyResults![0].cells).toEqual(['[10..20]']);
    expect(a.emptyNote).toContain('gives an empty list');
  });
  it('a remark names a computed column, so its example is not taken for input data', () => {
    const m = model('COLLECT', ['x'], rules);
    tableOf(m).inputs[0].expression = { kind: 'literal', text: 'count(x)' };
    const a = analyzeTable(m, 'd');
    expect(a.status).toBe('complete');
    expect(a.emptyResults).toHaveLength(1);
    expect(a.computedColumns).toEqual(['count(x)']);
    expect(a.exampleNote).toContain('computed');
    // with no remark, the answer stays short
    expect(analyzeTable(model('UNIQUE', ['x'], [['< 10', '1'], ['>= 10', '2']]), 'd').computedColumns).toBeUndefined();
  });
  it('RULE ORDER and OUTPUT ORDER: the same', () => {
    for (const policy of ['RULE ORDER', 'OUTPUT ORDER'] as HitPolicy[]) expect(analyzeTable(model(policy, ['x'], rules), 'd').summary).toBe('No gaps that matter');
  });
  it('COLLECT with COUNT gives 0: a remark', () => {
    const m = model('COLLECT', ['x'], rules);
    tableOf(m).aggregation = 'COUNT';
    const a = analyzeTable(m, 'd');
    expect(a.summary).toBe('No gaps that matter');
    expect(a.emptyResults![0].description).toContain('The table gives 0.');
  });
  it('COLLECT with SUM gives null: still a gap', () => {
    const m = model('COLLECT', ['x'], [['< 10', '1'], ['> 20', '2']]);
    tableOf(m).aggregation = 'SUM';
    const a = analyzeTable(m, 'd');
    expect(a.status).toBe('problems');
    expect(a.summary).toBe('1 gap');
    expect(a.emptyResults).toBeUndefined();
  });
  it('with overlaps that are allowed, the summary names both', () => {
    const a = analyzeTable(model('COLLECT', ['x'], [['< 10', '"low"'], ['< 5', '"very low"'], ['> 20', '"high"']]), 'd');
    expect(a.summary).toBe('No gaps that matter. Overlaps are allowed');
    expect(a.allowedOverlaps).toBe(1);
  });
  it('a table with a rule for each value has no remark', () => {
    const a = analyzeTable(model('COLLECT', ['x'], [['< 10', '"low"'], ['>= 10', '"high"']]), 'd');
    expect(a).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
  });
  it('FIRST keeps its gaps', () => {
    expect(analyzeTable(model('FIRST', ['x'], rules), 'd').summary).toBe('1 gap');
  });
});
describe('gap and overlap check', () => {
  it('finds no problems in the loan table', () => {
    expect(analyzeTable(loan(), 'Credit risk category')).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
  });

  it('uses the allowed values of the type (age must be 18 or more)', () => {
    const m = loan();
    const table = (m.drgElements[4] as Decision).expression as DecisionTable;
    table.rules[2].inputEntries[1].text = '[18..25)';
    expect(analyzeTable(m, 'd_risk').status).toBe('complete');
    table.rules[2].inputEntries[1].text = '[20..25)';
    const a = analyzeTable(m, 'd_risk');
    expect(a.summary).toBe('1 gap');
    expect(a.gaps[0].description).toBe('No rule matches when Applicant.credit score in [620..720) and Applicant.age in [18..20).');
    expect(a.gaps[0].example).toEqual({ 'Applicant.credit score': 620, 'Applicant.age': 18 });
  });

  it('finds gaps at the limits', () => {
    const a = analyzeTable(model('UNIQUE', ['Score'], [['< 10', '"a"'], ['> 10', '"b"']]), 'd');
    expect(a.status).toBe('problems');
    expect(a.gaps.map((g) => g.description)).toEqual(['No rule matches when Score = 10.']);
    const b = analyzeTable(model('UNIQUE', ['Score'], [['[0..10]', '"a"'], ['(10..20)', '"b"']]), 'd');
    expect(b.gaps.map((g) => g.description)).toEqual(['No rule matches when Score < 0 or >= 20.']);
  });

  it('finds overlaps and says if they conflict', () => {
    const a = analyzeTable(model('UNIQUE', ['Score', 'Kind'], [['>= 10', '"x"', '"a"'], ['<= 10', '"x"', '"b"'], ['-', 'not("x")', '"c"']]), 'd');
    expect(a.summary).toBe('1 overlap');
    expect(a.overlaps[0]).toMatchObject({ rules: [0, 1], conflict: true, example: { Score: 10, Kind: 'x' } });
    expect(a.overlaps[0].description).toBe('Rules 1 and 2 both match when Score = 10 and Kind = "x", and they give different outputs.');
  });

  it('follows the hit policy', () => {
    const rules = [['>= 10', '"a"'], ['>= 20', '"a"'], ['< 10', '"b"']];
    expect(analyzeTable(model('UNIQUE', ['Score'], rules), 'd').summary).toBe('1 overlap');
    expect(analyzeTable(model('ANY', ['Score'], rules), 'd').status).toBe('complete');
    expect(analyzeTable(model('FIRST', ['Score'], rules), 'd').status).toBe('complete');
    rules[1][1] = '"c"';
    expect(analyzeTable(model('ANY', ['Score'], rules), 'd').overlaps[0].conflict).toBe(true);
  });

  it('ANY: compares fixed outputs by their value, as the engine does when it runs the table', () => {
    const any = (a: string, b: string) => analyzeTable(model('ANY', ['Score'], [['>= 10', a], ['>= 20', b], ['< 10', '"b"']]), 'd');
    expect(any('1', '1 + 0').status).toBe('complete');
    expect(any('1', '1.0').status).toBe('complete');
    expect(any('1', '2').overlaps[0].conflict).toBe(true);
    // a date and a text are not the same value, also with the same digits
    expect(any('date("2026-01-01")', '"2026-01-01"').overlaps[0].conflict).toBe(true);
    // an output that needs an input, or that gives a problem, counts by its text
    expect(any('Score * 2', 'Score * 2').status).toBe('complete');
    expect(any('Score * 2', '2 * Score').overlaps[0].conflict).toBe(true);
    expect(any('1 / 0', '1 / 0').status).toBe('complete');
    // no fixed value: a function call other than date, time or duration, the clock, a name of the model
    expect(any('count([1])', '1').overlaps[0].conflict).toBe(true);
    const today = new Date().toISOString().slice(0, 10);
    expect(any('today()', `date("${today}")`).overlaps[0].conflict).toBe(true);
    expect(any('date("2026-01-01")', '@"2026-01-01"').status).toBe('complete');
    const m = model('ANY', ['Score'], [['>= 10', 'date("2026-01-01")'], ['>= 20', '@"2026-01-01"'], ['< 10', '"b"']]);
    m.drgElements.unshift({ kind: 'inputData', id: 'in_date', name: 'date', variable: { name: 'date' } });
    expect(analyzeTable(m, 'd').overlaps[0].conflict).toBe(true);
    // a BKM with a parameter named date: date("2026-01-01") calls the parameter, so it is not fixed
    const table = tableOf(model('ANY', ['Score'], [['>= 10', 'date("2026-01-01")'], ['>= 20', '@"2026-01-01"'], ['< 10', '"b"']]));
    const bkm = createModel('B');
    bkm.drgElements = [{ kind: 'bkm', id: 'b', name: 'B', variable: { name: 'B' }, knowledgeRequirements: [], authorityRequirements: [], encapsulatedLogic: { kind: 'function', parameters: [{ name: 'Score' }, { name: 'date' }], body: table } }];
    expect(analyzeTable(bkm, 'b').overlaps[0].conflict).toBe(true);
    expect(fixedOutputs(bkm, 'b')![0]).toEqual([undefined]);
    (bkm.drgElements[0] as { encapsulatedLogic: { parameters: { name: string }[] } }).encapsulatedLogic.parameters = [{ name: 'Score' }];
    expect(fixedOutputs(bkm, 'b')![0]).toMatchObject([{ value: expect.anything() }]);
  });

  it('ANY: fits a fixed output to the type of its output column first, as the engine does when it runs the table', () => {
    const typed = (typeRef: string, a: string, b: string, items: DmnModel['itemDefinitions'] = []) => {
      const m = model('ANY', ['Score'], [['>= 10', a], ['>= 20', b], ['< 10', 'null']]);
      tableOf(m).outputs[0].typeRef = typeRef;
      m.itemDefinitions = items;
      return m;
    };
    // the same moment, but only 12:00 fits the type: the engine makes the second output null, and the rules disagree
    const noon = [{ name: 'tNoon', typeRef: 'date and time', isCollection: false, components: [], allowedValues: { text: '?.hour = 12' } }];
    const m = typed('tNoon', 'date and time("2026-01-01T12:00:00Z")', 'date and time("2026-01-01T13:00:00+01:00")', noon);
    expect(fixedOutputs(m, 'd')![1]).toEqual([undefined]);
    expect(analyzeTable(m, 'd').overlaps[0].conflict).toBe(true);
    const run = createEngine(m).evaluate({ Score: 25 }, ['D']);
    expect(run.issues.map((i) => i.code)).toContain('HIT_POLICY_ANY');
    // a list of one item is that item when the type is not a list: the engine gives 1 for both rules
    const one = typed('number', '[1]', '1');
    expect(analyzeTable(one, 'd').status).toBe('complete');
    expect(fixedOutputs(one, 'd')![0]).toEqual([{ value: 1 }]);
    expect(createEngine(one).evaluate({ Score: 25 }, ['D']).values.D).toBe(1);
    // a constraint that reads the clock can change from day to day: the output is not a fixed value
    const clock = [{ name: 'tLate', typeRef: 'date', isCollection: false, components: [], allowedValues: { text: '>= today()' } }];
    expect(fixedOutputs(typed('tLate', 'date("2999-01-01")', 'date("2999-01-01")', clock), 'd')![0]).toEqual([undefined]);
  });

  it('gives the fixed outputs of each rule, and does not run an output that is not fixed', () => {
    const m = model('UNIQUE', ['Score'], [['>= 10', '1 + 1'], ['>= 20', 'for i in 1..100000000 return i'], ['< 10', 'Score']]);
    expect(fixedOutputs(m, 'd')).toEqual([[{ value: 2 }], [undefined], [undefined]]);
    // the check of the overlap of rules 1 and 2 does not make the list of 100 million numbers
    expect(analyzeTable(m, 'd').overlaps[0].conflict).toBe(true);
    expect(fixedOutputs(m, 'nothing')).toBeUndefined();
  });

  it('says so when rules match together and the hit policy allows it (issue 58)', () => {
    // rules 1 and 2 both match from 20 up
    const rules = [['>= 10', '"a"'], ['>= 20', '"a"'], ['< 10', '"b"']];
    // UNIQUE: the overlap is a problem, and nothing is "allowed"
    const unique = analyzeTable(model('UNIQUE', ['Score'], rules), 'd');
    expect(unique).toMatchObject({ status: 'problems', summary: '1 overlap' });
    expect(unique.allowedOverlaps).toBeUndefined();
    expect(unique.note).toBeUndefined();
    // the policies that allow it: a clean status, no entry in "overlaps", and words that do not say "no overlaps"
    for (const policy of ['FIRST', 'PRIORITY', 'COLLECT', 'RULE ORDER', 'OUTPUT ORDER', 'ANY'] as HitPolicy[]) {
      const a = analyzeTable(model(policy, ['Score'], rules), 'd');
      expect(a, policy).toMatchObject({ status: 'complete', summary: 'No gaps. Overlaps are allowed', allowedOverlaps: 1, gaps: [], overlaps: [] });
      expect(a.note, policy).toContain(`Hit policy ${policy} allows that`);
    }
    expect(analyzeTable(model('PRIORITY', ['Score'], rules), 'd').note).toBe('For some input values more than one rule matches. Hit policy PRIORITY allows that: the output that comes first in the list of output values gives the result.');
    // ANY with different outputs: still a problem, and it is not counted as allowed
    rules[1][1] = '"c"';
    const any = analyzeTable(model('ANY', ['Score'], rules), 'd');
    expect(any).toMatchObject({ status: 'problems', summary: '1 overlap' });
    expect(any.allowedOverlaps).toBeUndefined();
    // a table of a policy that allows overlaps, with none: the old words
    const apart = [['>= 10', '"a"'], ['< 10', '"b"']];
    expect(analyzeTable(model('PRIORITY', ['Score'], apart), 'd')).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
    // the allowed values use another value, so a place where rules match together may not be allowed: no count (review of PR 66)
    const limited = model('FIRST', ['Score'], [['-', '"a"'], ['>= 20', '"b"']]);
    tableOf(limited).inputs[0].inputValues = { text: '< Limit' };
    const unsure = analyzeTable(limited, 'd');
    expect(unsure).toMatchObject({ status: 'complete', summary: 'No gaps. Overlaps are allowed', overlaps: [] });
    expect(unsure.allowedOverlaps).toBeUndefined();
    expect(unsure.note).toBe('More than one rule can match the same input values. Hit policy FIRST allows that: the first rule that matches gives the result. The allowed values of input column 1 ("Score") are "< Limit". They use other values, so the check does not know if such input values are allowed.');
    // a gap and an allowed overlap: the gap is the problem, and the note is still there
    const gap = analyzeTable(model('FIRST', ['Score'], [['>= 10', '"a"'], ['>= 20', '"a"']]), 'd');
    expect(gap).toMatchObject({ status: 'problems', summary: '1 gap', allowedOverlaps: 1 });
  });

  it('accepts a default output as cover for gaps', () => {
    const m = model('UNIQUE', ['Score'], [['< 10', '"a"']]);
    expect(analyzeTable(m, 'd').summary).toBe('1 gap');
    tableOf(m).outputs[0].defaultOutputEntry = { kind: 'literal', text: '"z"' };
    expect(analyzeTable(m, 'd').status).toBe('complete');
  });

  it('works with text, true or false, and dates', () => {
    expect(analyzeTable(model('UNIQUE', ['Flag'], [['true', '1'], ['false', '2']]), 'd').status).toBe('complete');
    expect(analyzeTable(model('UNIQUE', ['Kind'], [['"a", "b"', '1']]), 'd').gaps[0].description).toBe('No rule matches when Kind = any other value.');
    const m = model('UNIQUE', ['Kind'], [['"a", "b"', '1']]);
    tableOf(m).inputs[0].inputValues = { text: '"a", "b", "c"' };
    expect(analyzeTable(m, 'd').gaps[0].description).toBe('No rule matches when Kind = "c".');
    const d = analyzeTable(model('UNIQUE', ['Day'], [['< date("2026-01-01")', '1'], ['> date("2026-06-30")', '2']]), 'd');
    expect(d.gaps[0].description).toBe('No rule matches when Day in [date("2026-01-01")..date("2026-06-30")].');
  });

  it('uses a list of allowed numbers: each entry is a value or a range, and together they are what is allowed', () => {
    // a number that is 0, or 1 and more (the check does not know more about a sum). No value between 0 and 1 is allowed, so the table has no gap there.
    const counts = (allowed: string, rules: string[][]) => {
      const m = model('FIRST', ['sum(items)'], rules);
      m.drgElements[0] = { kind: 'inputData', id: 'in_sum(items)', name: 'items', variable: { name: 'items' } };
      tableOf(m).inputs[0].expression.typeRef = 'number';
      tableOf(m).inputs[0].inputValues = { text: allowed };
      return analyzeTable(m, 'd');
    };
    const rules = [['0', '"none"'], ['1', '"one"'], ['> 1', '"several"']];
    expect(counts('0, >= 1', rules)).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
    // a single range leaves the values between 0 and 1 in
    expect(counts('>= 0', rules).gaps.map((g) => g.description)).toEqual(['No rule matches when sum(items) in (0..1).']);
    // two ranges: the values between them, and after the first, are not allowed
    expect(counts('[0..10], > 100', [['[0..10]', '"low"'], ['> 100', '"high"']]).status).toBe('complete');
    expect(counts('[0..10], > 100', [['[0..5]', '"low"'], ['> 100', '"high"']]).gaps.map((g) => g.description)).toEqual(['No rule matches when sum(items) in (5..10].']);
    // not(...): all but these
    expect(counts('not(< 0, (0..1))', rules).status).toBe('complete');
    expect(counts('not(< 0)', rules).gaps.map((g) => g.description)).toEqual(['No rule matches when sum(items) in (0..1).']);
  });

  it('a count is never below 0 and is a whole number: no example with -1 or 0.5 (issue 59)', () => {
    const counts = (rules: string[][], expression = 'count(items)') => {
      const m = model('UNIQUE', [expression], rules);
      m.drgElements[0] = { kind: 'inputData', id: `in_${expression}`, name: 'items', variable: { name: 'items' } };
      return analyzeTable(m, 'd');
    };
    // 0, 1, and more than 1: all the counts there are
    expect(counts([['0', '"none"'], ['1', '"one"'], ['> 1', '"several"']])).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
    // the same rules for a sum of unknown numbers: -1 and 0.5 are possible
    expect(counts([['0', '"none"'], ['1', '"one"'], ['> 1', '"several"']], 'sum(items)').gaps.map((g) => g.description)).toEqual(['No rule matches when sum(items) < 0 or in (0..1).']);
    // a real gap: the example is a count that can be
    const gap = counts([['0', '"none"'], ['>= 5', '"many"']]);
    expect(gap.gaps).toEqual([{ description: 'No rule matches when count(items) in (0..5).', example: { 'count(items)': 2 }, cells: ['(0..5)'] }]);
    // the low end of a count is 0: "< 5", not "[0..5)", and the example is above 0 when it can be
    expect(counts([['>= 5', '"many"']]).gaps).toEqual([{ description: 'No rule matches when count(items) < 5.', example: { 'count(items)': 2 }, cells: ['< 5'] }]);
    // only 0 is left out: the example is 0
    expect(counts([['> 0', '"some"']]).gaps).toEqual([{ description: 'No rule matches when count(items) = 0.', example: { 'count(items)': 0 }, cells: ['0'] }]);
    // limits that are not whole numbers, and limits next to each other
    expect(counts([['< 2.5', '"few"'], ['> 2.5', '"more"']]).status).toBe('complete');
    expect(counts([['[0..1]', '"a"'], ['[2..3]', '"b"'], ['> 3', '"c"']]).status).toBe('complete');
    expect(counts([['[0..1]', '"a"'], ['[3..4]', '"b"'], ['> 4', '"c"']]).gaps.map((g) => g.description)).toEqual(['No rule matches when count(items) in (1..3).']);
    // an overlap of counts
    expect(counts([['<= 3', '"a"'], ['>= 3', '"b"']]).overlaps.map((o) => [o.description, o.example])).toEqual([['Rules 1 and 2 both match when count(items) = 3, and they give different outputs.', { 'count(items)': 3 }]]);
    // other functions that are never below 0
    expect(counts([['>= 0', '"x"']], 'string length(items)').status).toBe('complete');
    expect(counts([['>= 0', '"x"']], 'count(items) + count(items) * 2').status).toBe('complete');
    expect(counts([['>= 0', '"x"']], 'count(items) - 1').status).toBe('problems');
    // a local name hides a decision with the same name: nothing is known then, and -1 is tried (review of PR 67)
    const hidden = (expression: string, service = false) => {
      const m = model('UNIQUE', [expression], [['>= 0', '"x"']]);
      if (service) m.drgElements.push({ kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d'], encapsulatedDecisions: [], inputDecisions: ['n'], inputData: [] });
      m.drgElements[0] = { kind: 'inputData', id: `in_${expression}`, name: 'items', variable: { name: 'items' } };
      m.drgElements.unshift({ kind: 'decision', id: 'n', name: 'n', variable: { name: 'n' }, informationRequirements: [], knowledgeRequirements: [], authorityRequirements: [], expression: { kind: 'literal', text: 'count([])' } });
      return analyzeTable(m, 'd').status;
    };
    expect(hidden('n')).toBe('complete');
    // the caller of a decision service gives the value of its input decision "n": nothing is known then (review of PR 67)
    expect(hidden('n', true)).toBe('problems');
    expect(hidden('sum([n, n])')).toBe('complete');
    expect(hidden('sum(for n in [-1] return n)')).toBe('problems');
    expect(hidden('sum(for x in [1] return {n: -1, m: n}.m)')).toBe('problems');
    expect(hidden('sum(for x in [1] return n)')).toBe('complete');
    // a key that is there two times: the last value counts, so nothing is known (review of PR 67)
    expect(hidden('sum([{x: 1}.x])')).toBe('complete');
    expect(hidden('sum([{x: 1, x: -1}.x])')).toBe('problems');
    // a model that is imported without a name can give a BKM with the name "count": then it is not the built-in (review of PR 67)
    const other = createModel('Other');
    other.namespace = 'https://example.org/other';
    other.drgElements = [{ kind: 'bkm', id: 'c', name: 'count', variable: { name: 'count' }, knowledgeRequirements: [], authorityRequirements: [], encapsulatedLogic: { kind: 'function', parameters: [{ name: 'list' }], body: { kind: 'literal', text: '-1' } } }];
    const main = model('UNIQUE', ['count(items)'], [['>= 0', '"x"']]);
    main.drgElements[0] = { kind: 'inputData', id: 'in_count(items)', name: 'items', variable: { name: 'items' } };
    expect(analyzeTable(main, 'd').status).toBe('complete');
    main.imports = [{ id: 'imp', name: '', namespace: other.namespace, importType: 'https://www.omg.org/spec/DMN/20240513/MODEL/' }];
    expect(analyzeTable(main, 'd', { imports: { [other.namespace]: other } }).status).toBe('problems');
    // a column is "computed" when it is not a plain value of input data
    expect(gap.computedColumns).toEqual(['count(items)']);
    expect(gap.exampleNote).toMatch(/^Each example gives one value for each column of the table\. This column is computed from other values, not read from input data: "count\(items\)"\./);
    const plain = analyzeTable(model('UNIQUE', ['Score'], [['>= 10', '"a"']]), 'd');
    expect(plain.status).toBe('problems');
    expect(plain.computedColumns).toBeUndefined();
    expect(plain.exampleNote).toBeUndefined();
  });

  it('the fleet sample: the gap of "Discount rate" is real, and its example can be reached (issue 59)', () => {
    const m = parseDmn(readFileSync(new URL('./fixtures/fleet-insurance.dmn', import.meta.url), 'utf8')).model!;
    const a = analyzeTable(m, 'Discount rate');
    // the finding: one gap
    expect(a).toMatchObject({ status: 'problems', summary: '1 gap', overlaps: [] });
    expect(a.gaps[0].description).toBe('No rule matches when count(Fleet.vehicles) < 5 and every v in Fleet.vehicles satisfies v.garaged = false and Policy.months in [1..24) and sum(Driver profiles.recent claims) > 0.');
    expect(a.gaps[0].cells).toEqual(['< 5', 'false', '[1..24)', '> 0']);
    // the example: no negative number of claims, and no fleet of -1 vehicles. The sum is of counts, three steps away in the model.
    expect(a.gaps[0].example).toEqual({ 'count(Fleet.vehicles)': 2, 'every v in Fleet.vehicles satisfies v.garaged': false, 'Policy.months': 1, 'sum(Driver profiles.recent claims)': 1 });
    // which values are inputs of the model, and which are not
    expect(a.computedColumns).toEqual(['count(Fleet.vehicles)', 'every v in Fleet.vehicles satisfies v.garaged', 'sum(Driver profiles.recent claims)']);
    expect(a.exampleNote).toContain('A value of a computed column is not an input of the model');
    // and the example is a real case: these inputs give those column values, and no discount
    const engine = createEngine(m);
    const vehicle = (id: string, garaged: boolean) => ({ id, kind: 'car', value: 20000, year: 2022, mileage: 10000, garaged });
    const result = engine.evaluate(
      {
        Fleet: { vehicles: [vehicle('a1', true), vehicle('a2', false)], drivers: [{ name: 'Ann', 'birth date': '1980-01-01', 'licence date': '2000-01-01', points: 0, claims: [{ date: '2026-01-10', amount: 500, 'at fault': false }] }] },
        Policy: { 'start date': '2026-06-01', months: 1, cover: 'comprehensive', excess: 500, region: 'north' },
      },
      ['Discount rate', 'Driver profiles'],
    );
    expect((result.values['Driver profiles'] as { 'recent claims': number }[]).map((p) => p['recent claims'])).toEqual([1]);
    expect(result.values['Discount rate'] ?? null).toBeNull();
  });

  it('says "cannot be checked", and not "gap", when it cannot use the allowed values', () => {
    const m = model('FIRST', ['n'], [['0', '"none"'], ['>= 1', '"some"']]);
    // the allowed values use another value: the check does not know them
    tableOf(m).inputs[0].inputValues = { text: '0, >= Limit' };
    const a = analyzeTable(m, 'd');
    expect(a.status).toBe('unknown');
    expect(a.gaps).toEqual([]);
    expect(a.reason).toBe('The allowed values of input column 1 ("n") are "0, >= Limit". They use other values, so the check cannot tell if a gap or an overlap is inside the allowed values.');
    // allowed values on more than one line show on one line
    tableOf(m).inputs[0].inputValues = { text: '0,\n   >= Limit' };
    expect(analyzeTable(m, 'd').reason).toContain('are "0, >= Limit". They use other values');
    tableOf(m).inputs[0].inputValues = { text: '0, >= ' };
    expect(analyzeTable(m, 'd').reason).toContain('They have a syntax error');
    // a table that has no problem without the allowed values has none with them
    const full = model('FIRST', ['n'], [['< 1', '"none"'], ['>= 1', '"some"']]);
    tableOf(full).inputs[0].inputValues = { text: '0, >= Limit' };
    expect(analyzeTable(full, 'd').status).toBe('complete');
  });

  it('does not take a constraint such as not("x") for a full list of values', () => {
    const m = model('UNIQUE', ['Kind'], [['"a"', '1']]);
    tableOf(m).inputs[0].inputValues = { text: 'not("x")' };
    const a = analyzeTable(m, 'd');
    expect(a.status).toBe('problems');
    expect(a.gaps[0].description).toBe('No rule matches when Kind = any other value.');
  });

  it('does not certify a table that puts texts in order', () => {
    const a = analyzeTable(model('UNIQUE', ['Name'], [['<= "m"', '1'], ['>= "n"', '2']]), 'd');
    expect(a.status).toBe('unknown');
    expect(a.reason).toBe('Input column 1 ("Name") compares text with <, > or a range. The check works with text only as separate values.');
    expect(analyzeTable(model('UNIQUE', ['Name'], [['["a".."f"]', '1'], ['"x"', '2']]), 'd').status).toBe('unknown');
  });

  it('does not certify a table with a very large limit', () => {
    const a = analyzeTable(model('UNIQUE', ['Score'], [['1e20', '1']]), 'd');
    expect(a.status).toBe('unknown');
    expect(a.reason).toBe('Input column 1 ("Score") uses a very large number. The check cannot make test values around it.');
  });

  it('does not certify a table with a limit of more than 15 digits', () => {
    const a = analyzeTable(model('UNIQUE', ['Score'], [['0.1234567890123456', '1']]), 'd');
    expect(a.status).toBe('unknown');
    expect(a.reason).toBe('Input column 1 ("Score") uses a number with more than 15 digits. The check cannot make test values around it.');
  });

  it('does not certify a table that only tests for null', () => {
    const a = analyzeTable(model('UNIQUE', ['A'], [['null', '1']]), 'd');
    expect(a.status).toBe('unknown');
    expect(a.reason).toBe('Input column 1 ("A") has a test with no fixed value to compare with (for example null). The check cannot make test values for it.');
    // a column where every cell is "-" is still fine
    expect(analyzeTable(model('UNIQUE', ['A', 'B'], [['-', '< 5', '1'], ['-', '>= 5', '2']]), 'd').status).toBe('complete');
  });

  it('says when a table cannot be checked', () => {
    const a = analyzeTable(model('UNIQUE', ['Score', 'Limit'], [['> Limit', '-', '1']]), 'd');
    expect(a).toMatchObject({ status: 'unknown', summary: 'Cannot be checked' });
    expect(a.reason).toBe('Rule 1, input column 1 ("> Limit") uses other values, so the check cannot know when it matches.');
    expect(analyzeTable(loan(), 'Pre-approval').reason).toBe('This element has no decision table.');
  });
});

describe('tableLimits (since 1.28.0)', () => {
  it('gives the number limits of each column, the path of the input and if it is a whole number', () => {
    const l = tableLimits(loan(), 'd_risk')!;
    expect(l.hitPolicy).toBe('UNIQUE');
    expect(l.columns[0]).toMatchObject({ text: 'Applicant.credit score', numbers: [620, 720], path: ['Applicant', 'credit score'], source: 'input', whole: false });
  });
  it('a column with a name in a cell has no numbers; a count is a whole number; a computed column has no path', () => {
    const m = model('UNIQUE', ['x', 'y'], [['< limit', '[1..2.5]', '"a"'], ['>= limit', '> 2.5', '"b"']]);
    m.drgElements.unshift({ kind: 'inputData', id: 'in_limit', name: 'limit', variable: { name: 'limit' } });
    tableOf(m).inputs[1].expression.text = 'count([1, 2, y])';
    const l = tableLimits(m, 'd')!;
    expect(l.columns[0]).toMatchObject({ numbers: [], path: ['x'], source: 'input' });
    expect(l.columns[1]).toMatchObject({ numbers: [1, 2.5], whole: true, source: 'computed' });
    expect(l.columns[1].path).toBeUndefined();
  });
  it('gives undefined for an element with no decision table', () => {
    expect(tableLimits(loan(), 'd_affordability')).toBeUndefined();
    expect(tableLimits(loan(), 'no such id')).toBeUndefined();
  });
});

describe('tableColumns', () => {
  it('gives the allowed values of a column and of its type, also of a type from an imported model', () => {
    const types = createModel('Types');
    types.namespace = 'https://example.org/types';
    types.itemDefinitions = [{ name: 'tLevel', typeRef: 'string', isCollection: false, components: [], allowedValues: { text: '"Low", "High"' } }];
    const m = model('UNIQUE', ['level', 'amount'], [['"Low"', '> 0', '"a"']]);
    m.imports = [{ id: 'imp', name: 'types', namespace: types.namespace, importType: 'https://www.omg.org/spec/DMN/20240513/MODEL/' }];
    (m.drgElements[0] as { variable: { typeRef?: string } }).variable.typeRef = 'types.tLevel';
    (m.drgElements[1] as { variable: { typeRef?: string } }).variable.typeRef = 'number';
    tableOf(m).inputs[1].inputValues = { text: '[0..1000]' };
    const columns = tableColumns(m, 'd', { imports: { [types.namespace]: types } })!;
    expect(columns[0]).toEqual({ title: 'level', text: 'level', baseType: 'string', allowed: ['"Low", "High"'], min0: false, whole: false, source: 'input' });
    expect(columns[1]).toMatchObject({ baseType: 'number', allowed: ['[0..1000]'], min0: false, whole: false });
    // without the imported model, the type is only a name
    expect(tableColumns(m, 'd')![0]).toMatchObject({ baseType: 'types.tLevel', allowed: [] });
  });
  it('knows that a count is a whole number that is never below 0, and gives undefined with no table', () => {
    const m = model('UNIQUE', ['items'], [['>= 0', '"x"']]);
    tableOf(m).inputs[0].expression.text = 'count(items)';
    expect(tableColumns(m, 'd')).toEqual([{ title: 'count(items)', text: 'count(items)', baseType: 'number', allowed: [], min0: true, whole: true, source: 'computed' }]);
    expect(tableColumns(loan(), 'd_affordability')).toBeUndefined();
  });
  it('gives a calculation only the type that the engine surely gives, not the typeRef of the input expression', () => {
    const m = model('UNIQUE', ['items'], [['>= 0', '"x"']]);
    const column = (text: string, typeRef?: string) => {
      tableOf(m).inputs[0].expression.text = text;
      tableOf(m).inputs[0].expression.typeRef = typeRef;
      return tableColumns(m, 'd')![0];
    };
    // a count is a number, whatever the typeRef says
    expect(column('count(items)', 'Any')).toMatchObject({ baseType: 'number', whole: true });
    // the engine does not check the typeRef: this calculation gives a text for 1 (review of 1.31.1)
    expect(column('if items = 1 then "text" else items', 'number').baseType).toBeUndefined();
    expect(column('items + 1', 'number').baseType).toBeUndefined();
    // comparisons, tests and quantifiers give true, false or null
    for (const text of ['items > 1', 'items = 1 and items < 2', 'items between 1 and 2', 'items in [1, 2]', 'some i in items satisfies i > 1', 'not(items)', 'list contains(items, 1)', 'if items = null then null else items > 1'])
      expect(column(text).baseType, text).toBe('boolean');
    // a calculation on values whose type the engine checks: items is not typed, Amount is a number
    m.drgElements.unshift({ kind: 'inputData', id: 'in_amount', name: 'Amount', variable: { name: 'Amount', typeRef: 'number' } });
    for (const text of ['Amount - 1', '-Amount', 'if Amount > 1 then Amount * 2 else 0', 'sum([Amount, 1])']) expect(column(text).baseType, text).toBe('number');
    for (const text of ['Amount + items', 'if Amount > 1 then Amount else "none"', 'max([Amount, 1])', 'null']) expect(column(text).baseType, text).toBeUndefined();
    // a path through a list gives a list, also when the field is a number (review of PR 260)
    m.itemDefinitions = [
      { name: 'tRow', isCollection: false, components: [{ name: 'amount', typeRef: 'number', isCollection: false, components: [] }] },
      { name: 'tRows', typeRef: 'tRow', isCollection: true, components: [] },
      { name: 'tNumbers', typeRef: 'number', isCollection: true, components: [] },
      { name: 'tOrder', isCollection: false, components: [{ name: 'lines', typeRef: 'tRow', isCollection: true, components: [] }] },
    ];
    m.drgElements.unshift(
      { kind: 'inputData', id: 'in_rows', name: 'Rows', variable: { name: 'Rows', typeRef: 'tRows' } },
      { kind: 'inputData', id: 'in_numbers', name: 'Numbers', variable: { name: 'Numbers', typeRef: 'tNumbers' } },
      { kind: 'inputData', id: 'in_order', name: 'Order', variable: { name: 'Order', typeRef: 'tOrder' } },
    );
    for (const text of ['Rows.amount', 'Numbers', 'Order.lines.amount']) expect(column(text).baseType, text).toBe('list');
    for (const text of ['if true then Rows.amount else 0', 'Numbers + 1', '-Order.lines.amount']) expect(column(text).baseType, text).toBeUndefined();
    // a BKM named count is not the count of FEEL
    m.drgElements.unshift({ kind: 'bkm', id: 'b', name: 'count', variable: { name: 'count' }, knowledgeRequirements: [], authorityRequirements: [] });
    expect(column('count(items)').baseType).toBeUndefined();
    // a BKM call: the type that the engine checks on the result, not the type of the variable of the BKM alone
    const bkm = (encapsulatedLogic: object) => (m.drgElements[0] = { kind: 'bkm', id: 'b', name: 'Limit', variable: { name: 'Limit', typeRef: 'number' }, knowledgeRequirements: [], authorityRequirements: [], encapsulatedLogic } as DmnModel['drgElements'][number]);
    bkm({ kind: 'function', parameters: [], body: { kind: 'literal', text: '"text"' } });
    expect(column('Limit()').baseType).toBeUndefined();
    bkm({ kind: 'function', typeRef: 'number', parameters: [], body: { kind: 'literal', text: '"text"' } });
    expect(column('Limit()').baseType).toBe('number');
    bkm({ kind: 'function', parameters: [], body: { kind: 'literal', typeRef: 'boolean', text: 'true' } });
    expect(column('Limit()').baseType).toBe('boolean');
    const body = tableOf(model('UNIQUE', ['x'], [['-', 'true']]));
    body.outputs[0].typeRef = 'boolean';
    bkm({ kind: 'function', parameters: [], body });
    expect(column('Limit()').baseType).toBe('boolean');
    // COLLECT gives a list
    bkm({ kind: 'function', parameters: [], body: { ...body, hitPolicy: 'COLLECT' } });
    expect(column('Limit()').baseType).toBeUndefined();
  });
});
