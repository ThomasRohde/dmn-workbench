/**
 * Finds names in a parsed expression that are not defined: not in scope and not defined by the
 * expression itself. Used by the model check, before any value is known.
 */
import type { Node, Span } from './parser';

/**
 * `isKnownMember` is for names of imported models: `rates.Base rate` is a name `rates` with a member.
 * When it says that the member is not known, the whole qualified name is reported.
 */
export function findUnknownNames(
  root: Node,
  isKnown: (name: string) => boolean,
  isKnownMember?: (base: string, member: string) => boolean,
  /** Also look inside filters `list[...]` (for a rename). The model check does not, because the fields of the items are not known there. */
  intoFilters = false,
): { name: string; span: Span }[] {
  const found: { name: string; span: Span }[] = [];

  const walk = (node: Node, locals: Set<string>) => {
    switch (node.type) {
      case 'name':
        if (node.name !== '?' && !locals.has(node.name) && !isKnown(node.name)) found.push({ name: node.name, span: { start: node.start, end: node.end } });
        return;
      case 'context': {
        const inner = new Set(locals);
        for (const e of node.entries) {
          walk(e.value, inner);
          inner.add(e.key);
        }
        return;
      }
      case 'for':
      case 'quantified': {
        const inner = new Set(locals);
        if (node.type === 'for') inner.add('partial');
        for (const it of node.iterators) {
          walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          inner.add(it.name);
        }
        walk(node.body, inner);
        return;
      }
      case 'function': {
        const inner = new Set(locals);
        for (const p of node.params) inner.add(p.name);
        walk(node.body, inner);
        return;
      }
      case 'filter':
        // Inside a filter the fields of each item are in scope, and they are not known here.
        walk(node.expr, locals);
        if (intoFilters) walk(node.filter, new Set([...locals, 'item']));
        return;
      case 'path':
        if (isKnownMember && node.expr.type === 'name' && !locals.has(node.expr.name) && isKnown(node.expr.name) && !isKnownMember(node.expr.name, node.name)) {
          found.push({ name: `${node.expr.name}.${node.name}`, span: { start: node.start, end: node.end } });
          return;
        }
        walk(node.expr, locals);
        return;
      case 'call':
        walk(node.fn, locals);
        node.args.forEach((a) => walk(a, locals));
        return;
      case 'list':
        node.items.forEach((a) => walk(a, locals));
        return;
      case 'range':
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case 'unaryCmp':
      case 'neg':
      case 'instanceOf':
        walk(node.expr, locals);
        return;
      case 'binary':
        walk(node.left, locals);
        walk(node.right, locals);
        return;
      case 'between':
        walk(node.expr, locals);
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case 'in':
        walk(node.expr, locals);
        node.tests.forEach((a) => walk(a, locals));
        return;
      case 'if':
        walk(node.cond, locals);
        walk(node.then, locals);
        walk(node.else, locals);
        return;
      case 'unaryTests':
        node.tests.forEach((a) => walk(a, locals));
        return;
    }
  };

  walk(root, new Set());
  return found;
}
