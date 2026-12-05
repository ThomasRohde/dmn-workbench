import { describe, expect, it } from 'vitest';
import type { Expression, IteratorExpression } from '@dmn-workbench/engine';
import { eachFeelText, givesName, replaceName } from '../src/model-ops';

const lit = (text: string): Expression => ({ kind: 'literal', text });
const loop = (variable: string, list: string, body: Expression): IteratorExpression => ({ kind: 'for', variable, in: { expression: lit(list) }, body: { expression: body } });
/** What the editor does when the item of a loop gets a new name. */
const rename = (l: IteratorExpression, to: string) => { const old = l.variable; l.variable = to; eachFeelText(l.body.expression, t => replaceName(t, old, to), old); };

describe('a new name for the item of a boxed loop', () => {
  it('changes the name in the body', () => {
    const l = loop('item', '[1, 2]', lit('item * 2'));
    rename(l, 'order');
    expect(l.body.expression).toEqual(lit('order * 2'));
  });

  it('leaves the body of a nested loop that has the same item name, and changes its list', () => {
    const inner = loop('item', '[item, 20]', lit('item + 1'));
    const outer = loop('item', '[1, 2]', inner);
    rename(outer, 'order');
    expect(inner.variable).toBe('item');
    expect(inner.in.expression).toEqual(lit('[order, 20]'));
    expect(inner.body.expression).toEqual(lit('item + 1'));
  });

  it('changes the body of a nested loop with another item name', () => {
    const inner = loop('x', '[10, 20]', lit('x + item'));
    const outer = loop('item', '[1, 2]', inner);
    rename(outer, 'order');
    expect(inner.body.expression).toEqual(lit('x + order'));
  });

  it('leaves the body of a function with a parameter of that name, and the entries after a context entry of that name', () => {
    const fn: Expression = { kind: 'function', parameters: [{ name: 'item' }], body: lit('item + 1') };
    const context: Expression = { kind: 'context', entries: [{ variable: { name: 'a' }, expression: lit('item') }, { variable: { name: 'item' }, expression: lit('item * 2') }, { expression: lit('item + a') }] };
    const outer = loop('item', '[1, 2]', { kind: 'list', items: [fn, context] });
    rename(outer, 'order');
    expect(fn.body).toEqual(lit('item + 1'));
    expect(context.entries.map(e => (e.expression as { text: string }).text)).toEqual(['order', 'order * 2', 'item + a']);
  });

  it('knows a new name that a part inside the loop gives already (the editor then refuses the name)', () => {
    const inner = loop('order', '[10, 20]', lit('item + order'));
    expect(givesName(inner, 'order')).toBe(true);
    expect(givesName({ kind: 'list', items: [{ kind: 'function', parameters: [{ name: 'p' }], body: lit('p') }] }, 'p')).toBe(true);
    expect(givesName({ kind: 'context', entries: [{ variable: { name: 'a' }, expression: lit('1') }] }, 'a')).toBe(true);
    expect(givesName(inner, 'other')).toBe(false);
    expect(givesName(lit('order'), 'order')).toBe(false);
  });

  it('leaves "Match" of a filter when the old name is item', () => {
    const filter: Expression = { kind: 'filter', in: { expression: lit('[item, 5]') }, match: { expression: lit('item > 1') } };
    const outer = loop('item', '[1, 2]', filter);
    rename(outer, 'order');
    expect(filter.in.expression).toEqual(lit('[order, 5]'));
    expect(filter.match.expression).toEqual(lit('item > 1'));
  });
});
