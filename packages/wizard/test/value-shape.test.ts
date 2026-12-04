import { describe, expect, it } from 'vitest';
import { readable, readableText, shapeOf, summarize } from '../src/value-shape';

const premiums = [
  { id: 't1', kind: 'truck', premium: 5983.58, value: 95000 },
  { id: 't2', kind: 'truck', premium: 8001.2, value: 127000 },
];

describe('the shape of a value for people', () => {
  it('one value is text: no quotes, digit groups, a readable date, Yes and No', () => {
    expect(readable('Decline')).toBe('Decline');
    expect(readable(362000)).toBe('362 000');
    expect(readable(2015)).toBe('2015');
    expect(readable('2026-03-01')).toBe('1 Mar 2026');
    expect(readable(true)).toBe('Yes');
    expect(readable(false)).toBe('No');
    expect(readable(null)).toBe('—');
    expect(shapeOf(12.5)).toEqual({ kind: 'text', text: '12.50', tone: 'num' });
    expect(shapeOf(0.5)).toEqual({ kind: 'text', text: '0.5', tone: 'num' });
    expect(shapeOf(null)).toEqual({ kind: 'text', text: '—', tone: 'none' });
  });

  it('a list of single values is chips, and lines when a value is long', () => {
    expect(shapeOf(['truck', 'van', 'car'])).toMatchObject({ kind: 'chips', items: [{ text: 'truck' }, { text: 'van' }, { text: 'car' }] });
    expect(shapeOf(['The fleet has a driver below 23 years', 'x']).kind).toBe('lines');
    expect(shapeOf([])).toMatchObject({ kind: 'text', tone: 'none' });
  });

  it('a group is rows of name and value, with the names as labels', () => {
    const s = shapeOf({ count: 6, 'first due': '2026-03-01', inner: { a: 1 } });
    expect(s).toMatchObject({ kind: 'group', rows: [
      { key: 'count', label: 'Count', wide: false, value: { kind: 'text', text: '6' } },
      { key: 'first due', label: 'First due', value: { text: '1 Mar 2026', tone: 'date' } },
      { key: 'inner', wide: true, value: { kind: 'group' } },
    ] });
  });

  it('a list of groups is a table: numbers of a column have the same decimals', () => {
    const s = shapeOf(premiums);
    expect(s.kind).toBe('table');
    if (s.kind !== 'table') return;
    expect(s.columns).toEqual([
      { key: 'id', label: 'Id', numeric: false }, { key: 'kind', label: 'Kind', numeric: false },
      { key: 'premium', label: 'Premium', numeric: true }, { key: 'value', label: 'Value', numeric: true },
    ]);
    expect(s.rows[1].map((c) => (c.kind === 'text' ? c.text : '?'))).toEqual(['t2', 'truck', '8001.20', '127 000']);
    // a row without a value of a column, and a column limit
    expect(shapeOf([{ a: 1 }, { b: 2 }])).toMatchObject({ kind: 'table', rows: [[{ text: '1' }, { text: '—' }], [{ text: '—' }, { text: '2' }]] });
    expect(shapeOf(premiums, {}, { maxColumns: 3 }).kind).toBe('stack');
    // a list with groups and other values is a stack
    expect(shapeOf([{ a: 1 }, 2]).kind).toBe('stack');
  });

  it('a summary says what the value is and how many', () => {
    expect(summarize(premiums)).toEqual({ icon: 'table', count: '2 rows', preview: 't1, t2' });
    expect(summarize([{ a: 1 }])?.count).toBe('1 row');
    expect(summarize(['a', 'b', 'c'])).toEqual({ icon: 'list', count: '3 values', preview: 'a; b; c' });
    expect(summarize({ count: 6, total: 362000, list: [1] })).toEqual({ icon: 'group', count: '3 values', preview: 'Count 6, Total 362 000, List …' });
    expect(summarize(Array.from({ length: 5000 }, (_, i) => i))?.preview).toBe('0; 1; 2; 3; 4; 5; …');
    expect(summarize(Array.from({ length: 7 }, (_, i) => ({ id: i })))?.preview).toBe('0, 1, 2, 3, 4, 5, …');
    expect(summarize('text')).toBeNull();
    expect(summarize(null)).toBeNull();
  });

  it('takes a number format for each place: a column of a table, a value of a group', () => {
    const format = (path: string[]) => (path.join('.') === 'Quote.lines.premium' ? { decimals: 0, unit: 'DKK' } : path.join('.') === 'Quote.rate' ? { decimals: 3 } : undefined);
    const shape = shapeOf({ rate: 0.0275, lines: [{ id: 't1', premium: 5983.58 }] }, {}, { path: ['Quote'], format });
    if (shape.kind !== 'group') throw new Error('not a group');
    expect(shape.rows[0].value).toMatchObject({ kind: 'text', text: '0.028' });
    const table = shape.rows[1].value;
    if (table.kind !== 'table') throw new Error('not a table');
    // the space before the unit is a space that does not break
    expect(table.rows[0][1].kind === 'text' && table.rows[0][1].text).toMatch(/^5984\sDKK$/);
  });

  it('the text to copy has a tab between the cells of a table and "Name: value" for a group', () => {
    expect(readableText(premiums)).toBe('Id\tKind\tPremium\tValue\nt1\ttruck\t5983.58\t95 000\nt2\ttruck\t8001.20\t127 000');
    expect(readableText({ decision: 'Decline', reasons: ['a', 'b'] })).toBe('Decision: Decline\nReasons:\n  a\n  b');
    expect(readableText(['a', 'b'])).toBe('a\nb');
    expect(readableText(5)).toBe('5');
    // a cell with a tab, a new line or a quote stays one cell in a sheet
    expect(readableText([{ name: 'Alice\tBob', note: 'first\nsecond', said: 'a "word"' }])).toBe('Name\tNote\tSaid\n"Alice\tBob"\t"first\nsecond"\t"a ""word"""');
  });
});

import { differences, pathLabel } from '../src/value-shape';

describe('the places where a result is not what was expected', () => {
  it('finds the cells of a table that differ', () => {
    const expected = [{ id: 't1', premium: 5983.58 }, { id: 't2', premium: 7950 }];
    const actual = [{ id: 't1', premium: 5983.58, extra: 1 }, { id: 't2', premium: 8001.28 }];
    const d = differences(expected, actual);
    expect(d).toEqual([{ path: [1, 'premium'], expected: 7950, actual: 8001.28 }]);
    expect(pathLabel(d[0].path)).toBe('Row 2, Premium');
  });

  it('a list of another length has rows that only one side has', () => {
    expect(differences([1, 2, 3], [1, 2])).toEqual([{ path: [2], expected: 3, actual: undefined, only: 'expected' }]);
    expect(differences(['a'], ['a', 'b'])).toEqual([{ path: [1], expected: undefined, actual: 'b', only: 'actual' }]);
    expect(pathLabel([2])).toBe('Value 3');
  });

  it('of a group only the expected names count, and another kind of value is one difference', () => {
    expect(differences({ a: 1 }, { a: 1, b: 2 })).toEqual([]);
    expect(differences({ a: 1, b: { c: 'x' } }, { a: 2, b: { c: 'y' } }).map((d) => pathLabel(d.path))).toEqual(['A', 'B, C']);
    expect(differences({ a: 1 }, [1])).toEqual([{ path: [], expected: { a: 1 }, actual: [1] }]);
    expect(differences({ a: null }, {})).toEqual([]);
    expect(differences(5, 5)).toEqual([]);
  });

  it('uses the given rule for single values', () => {
    const near = (e: unknown, a: unknown) => typeof e === 'number' && typeof a === 'number' ? Math.abs(e - a) < 0.01 : e === a;
    expect(differences([{ p: 1100.26 }], [{ p: 1100.2567 }], near)).toEqual([]);
  });
});
