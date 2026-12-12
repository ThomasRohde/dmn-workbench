import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseDmn, type DecisionTable } from '../src/engine';
import { applyPaste, copyCell, copyRange, planPaste, readRange, rectangle } from '../src/table-range';

function risk() {
  const model = parseDmn(readFileSync(new URL('../samples/loan-pre-approval.dmn', import.meta.url), 'utf8')).model!;
  const decision = model.drgElements.find((e) => e.id === 'd_risk');
  if (decision?.kind !== 'decision' || decision.expression?.kind !== 'decisionTable') throw new Error('Missing credit table.');
  return decision.expression;
}
const top = rectangle({ r: 0, c: 0 });
const result = rectangle({ r: 0, c: 2 });

describe('rectangular table edits', () => {
  it('keeps FEEL strings, blank fields, quoted tabs, new lines and Windows line ends', () => {
    expect(readRange('1\t"High"\t"two\twords"\r\n2\t""\t"two\r\nlines"\r\n'))
      .toEqual([['1', '"High"', 'two\twords'], ['2', '""', 'two\nlines']]);
    expect(readRange('1\t\r\n\t\r\n')).toEqual([['1', ''], ['', '']]);
    expect(readRange('"""\t"""\t"""High"""')).toEqual([['"\t"', '"High"']]);
    expect(readRange('1\n\n')).toEqual([['1'], ['']]);
    expect(readRange('')).toEqual([['']]);
    expect(() => readRange('1\t2\n3')).toThrow('same number');
    expect(() => readRange('a\t'.repeat(10000))).toThrow('10 000');
    expect(() => readRange('x'.repeat(1000001))).toThrow('too much');
  });

  it('copies one cell so that a paste gives the same cell back', () => {
    for (const value of ['Section\t4', 'Line 1\nLine 2', 'Ends with a line break\n', '"a""b"', '"High"', '""', '', '>= 18', '"A", "B"']) {
      expect(readRange(copyCell(value))).toEqual([[value]]);
    }
    // Text that a paste reads as one cell stays as it is, for other programs too.
    expect(copyCell('"High"')).toBe('"High"');
    expect(copyCell('>= 18')).toBe('>= 18');
    expect(copyCell('Section\t4')).toBe('"Section\t4"');
  });

  it('copies a reversed selection with the exact contents, including an empty last note', () => {
    const table = risk();
    table.rules[0].annotationEntries[0] = 'A "quote"\tand\nB';
    const area = rectangle({ r: 1, c: 3 }, { r: 0, c: 2 });
    expect(readRange(copyRange(table, area))).toEqual([['"Low"', 'A "quote"\tand\nB'], ['"Medium"', '']]);
    expect(readRange(copyRange(table, { ...area, left: 3, width: 1 }))).toEqual([['A "quote"\tand\nB'], ['']]);
  });

  it('previews physical cells in a merged column and keeps every other cell and id', () => {
    const table = risk(), before = structuredClone(table);
    const plan = planPaste(table, top, readRange('>= 720\t> 20\n\t>= 25'));
    expect(table).toEqual(before);
    expect(plan.changes).toMatchObject([{ r: 0, c: 1, before: '-', after: '> 20' }, { r: 1, c: 0, after: '-' }]);
    expect(applyPaste(table, plan)).toBeUndefined();
    before.rules[0].inputEntries[1].text = '> 20';
    before.rules[1].inputEntries[0].text = '-';
    expect(table).toEqual(before);
  });

  it('does not truncate to fit or partly apply a stale preview', () => {
    const table = risk();
    expect(() => planPaste(table, result, readRange('x\ty\tz'))).toThrow('past');
    expect(() => planPaste(table, { ...top, height: 2 }, readRange('x\ty'))).toThrow('selection');
    expect(() => planPaste(table, { ...top, top: -1 }, readRange('x\ty'))).toThrow('rule cell');
    const plan = planPaste(table, result, [['"Changed"', 'note']]);
    table.rules[0].annotationEntries[0] = 'A later edit';
    checkStale(table);
    function checkStale(t: DecisionTable) {
      const current = structuredClone(t);
      expect(applyPaste(t, plan)).toContain('changed');
      expect(t).toEqual(current);
    }
  });
});
