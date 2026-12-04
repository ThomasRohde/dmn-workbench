import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeTable, createModel, parseDmn } from '../src';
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
    // a count: 0, or 1 and more. No value between 0 and 1 is allowed, so the table has no gap there.
    const counts = (allowed: string, rules: string[][]) => {
      const m = model('FIRST', ['count(items)'], rules);
      m.drgElements[0] = { kind: 'inputData', id: 'in_count(items)', name: 'items', variable: { name: 'items' } };
      tableOf(m).inputs[0].expression.typeRef = 'number';
      tableOf(m).inputs[0].inputValues = { text: allowed };
      return analyzeTable(m, 'd');
    };
    const rules = [['0', '"none"'], ['1', '"one"'], ['> 1', '"several"']];
    expect(counts('0, >= 1', rules)).toEqual({ status: 'complete', summary: 'No gaps or overlaps', gaps: [], overlaps: [] });
    // a single range leaves the values between 0 and 1 in
    expect(counts('>= 0', rules).gaps.map((g) => g.description)).toEqual(['No rule matches when count(items) in (0..1).']);
    // two ranges: the values between them, and after the first, are not allowed
    expect(counts('[0..10], > 100', [['[0..10]', '"low"'], ['> 100', '"high"']]).status).toBe('complete');
    expect(counts('[0..10], > 100', [['[0..5]', '"low"'], ['> 100', '"high"']]).gaps.map((g) => g.description)).toEqual(['No rule matches when count(items) in (5..10].']);
    // not(...): all but these
    expect(counts('not(< 0, (0..1))', rules).status).toBe('complete');
    expect(counts('not(< 0)', rules).gaps.map((g) => g.description)).toEqual(['No rule matches when count(items) in (0..1).']);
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
