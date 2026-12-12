import { describe, expect, it } from 'vitest';
import { answerValue, caseCommand, moreTests, pairFor, steps, comparisonValue } from '../src/explore';
import { parseTests } from '../src/tests-file';

describe('the temporary case', () => {
  it('only gives a command for safe arguments and quotes spaces and brackets', () => {
    const clock = '2026-12-12T10:00:00Z';
    expect(caseCommand('a/b.dmn', 'Order fee', 'Ten cups', clock, ['--split', 'Basket[1].quantity=5+5']))
      .toBe('dmn explore b.dmn --decision "Order fee" --case "Ten cups" --now 2026-12-12T10:00:00Z --split "Basket[1].quantity=5+5"');
    for (const name of ['', '"', '$(a)', 'a\nb', '--now', '`cmd`', '%APPDATA%']) expect(caseCommand('m.dmn', 'D', name, clock)).toBeUndefined();
  });

  it('keeps test file comments and accepts null and ordinary text as independent expectations', () => {
    const { doc } = parseTests('# keep\ncases:\n  - name: A\n    inputs: {}\n    expect: { D: 1 }\n');
    const text = moreTests(doc, [{ name: 'A', inputs: {}, expect: { D: answerValue('null') } }, { name: 'A', inputs: {}, expect: { D: answerValue('Gold') } }]);
    expect(text).toContain('# keep');
    expect(parseTests(text).doc.cases.slice(1)).toMatchObject([{ name: 'A (2)', expect: { D: null } }, { name: 'A (3)', expect: { D: 'Gold' } }]);
    expect(doc.cases.length).toBe(1);
    expect(() => answerValue('')).toThrow('expected');
    expect(() => answerValue('[1,')).toThrow('JSON');
  });

  it('shows a different rule even for an unchanged result', () => {
    const run = (rule: number) => ({ status: 'decided' as const, decision: 'D', result: { D: 5 },
      trace: { calls: [], decisions: [{ decision: 'D', value: 5, rules: [rule], logic: 'table' }] } });
    const pair = pairFor('A', 'B', '2026-12-12', { X: 4 }, { X: 6 }, run(1), run(2));
    expect(steps(pair)[0].changed).toBe(true);
    expect(comparisonValue(pair, 'X')).toEqual({ a: 4, b: 6, changed: true });
    expect(comparisonValue(pair, 'D')).toEqual({ a: 5, b: 5, changed: true });
  });
});
