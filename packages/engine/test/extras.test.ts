import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeTable, createEngine, parseDmn } from '../src';
import type { Decision, DecisionTable } from '../src';

const loan = () => parseDmn(readFileSync(new URL('./fixtures/loan-pre-approval.dmn', import.meta.url), 'utf8')).model!;

describe('calling a BKM directly', () => {
  it('takes a list or names, and converts text to the parameter types', () => {
    const e = createEngine(loan());
    const byList = e.invoke('Monthly instalment', [100000, 0.05, 120]);
    expect(byList.issues).toEqual([]);
    expect(byList.json).toBeCloseTo(1060.655, 3);
    expect(e.invoke('bkm_instalment', { months: '120', amount: '100000', rate: '0.05' }).json).toBe(byList.json);
    expect(byList.invocations).toHaveLength(1);
  });

  it('gives clear problems', () => {
    const e = createEngine(loan());
    expect(e.invoke('Nothing', []).issues[0].message).toBe('There is no BKM or decision service with the name or id "Nothing" in this model.');
    const bad = e.invoke('Monthly instalment', ['a lot', 0.05, 120]);
    expect(bad.value).toBe(null);
    expect(bad.issues[0]).toMatchObject({ code: 'INPUT_TYPE', path: 'amount', elementId: 'bkm_instalment' });
  });
});

describe('extra details for the workbench', () => {
  it('gives the field path of an input problem', () => {
    const r = createEngine(loan()).evaluate({ Applicant: { age: 12, 'monthly income': 'x', 'credit score': 700 } });
    expect(r.issues.filter((i) => i.path).map((i) => `${i.code} ${i.path}`)).toEqual(['INPUT_NOT_ALLOWED Applicant.age', 'INPUT_TYPE Applicant.monthly income']);
  });

  it('gives the cells of a gap, ready for a new rule', () => {
    const m = loan();
    const table = (m.drgElements[4] as Decision).expression as DecisionTable;
    table.rules[2].inputEntries[1].text = '[20..25)';
    table.rules.pop();
    const a = analyzeTable(m, 'd_risk');
    expect(a.gaps.map((g) => g.cells)).toEqual([
      ['< 720', '[18..20)'],
      ['< 620', '>= 20'],
    ]);
  });

  it('gives the value of each entry of a boxed context', () => {
    const m = loan();
    const d = m.drgElements[5] as Decision;
    d.expression = {
      kind: 'context',
      entries: [
        { variable: { name: 'Risk is fine' }, expression: { kind: 'literal', text: 'Credit risk category != "High"' } },
        { expression: { kind: 'literal', text: 'if Affordability and Risk is fine then "Approved" else "Referred"' } },
      ],
    };
    const r = createEngine(m).evaluate({ 'Loan request': { amount: 100000, rate: 0.05, months: 120 }, Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668 } });
    expect(r.issues).toEqual([]);
    expect(r.decisions.d_pre_approval.entries?.map((e) => [e.name, e.json])).toEqual([
      ['Risk is fine', true],
      ['', 'Approved'],
    ]);
  });
});
