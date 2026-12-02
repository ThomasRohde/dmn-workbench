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
