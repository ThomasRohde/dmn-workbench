/**
 * Boxed expressions: context, invocation, list, relation and function. They nest to any depth.
 * A `Path` says where a nested expression sits inside the logic of an element. No UI here.
 */
import type { DecisionTable, Expression } from './engine';
import { exprOf, setExprOf, uid, type AnyNode } from './model-ops';

export type Step =
  | { t: 'entry'; i: number }
  | { t: 'callee' }
  | { t: 'binding'; i: number }
  | { t: 'item'; i: number }
  | { t: 'cell'; r: number; c: number }
  | { t: 'body' };
export type Path = Step[];

export const pathKey = (path: Path) => path.map(s => (s.t === 'cell' ? `cell${s.r}.${s.c}` : 'i' in s ? `${s.t}${s.i}` : s.t)).join('/');

export interface Slot { get(): Expression | undefined; set(e: Expression | undefined): void }

function step(parent: Expression | undefined, s: Step): Slot | null {
  if (!parent) return null;
  if (s.t === 'entry' && parent.kind === 'context' && parent.entries[s.i]) { const e = parent.entries[s.i]; return { get: () => e.expression, set: x => { e.expression = x; } }; }
  if (s.t === 'callee' && parent.kind === 'invocation') return { get: () => parent.callee, set: x => { parent.callee = x; } };
  if (s.t === 'binding' && parent.kind === 'invocation' && parent.bindings[s.i]) { const b = parent.bindings[s.i]; return { get: () => b.expression, set: x => { b.expression = x; } }; }
  if (s.t === 'item' && parent.kind === 'list' && s.i < parent.items.length) return { get: () => parent.items[s.i], set: x => { parent.items[s.i] = x ?? blank('literal'); } };
  if (s.t === 'cell' && parent.kind === 'relation' && parent.rows[s.r] && s.c < parent.columns.length) { const row = parent.rows[s.r]; return { get: () => row.cells[s.c], set: x => { row.cells[s.c] = x ?? blank('literal'); } }; }
  if (s.t === 'body' && parent.kind === 'function') return { get: () => parent.body, set: x => { parent.body = x; } };
  return null;
}

/** The place of a nested expression inside the logic of a decision or BKM. `null` when the path does not exist (any more). */
export function slotOf(el: AnyNode, path: Path): Slot | null {
  let slot: Slot = { get: () => exprOf(el), set: e => setExprOf(el, e) };
  for (const s of path) {
    const next = step(slot.get(), s);
    if (!next) return null;
    slot = next;
  }
  return slot;
}

export type BoxedKind = 'literal' | 'decisionTable' | 'context' | 'list' | 'relation' | 'invocation' | 'function';
export const KINDS: { value: BoxedKind; label: string; hint: string }[] = [
  { value: 'literal', label: 'FEEL expression', hint: 'One formula.' },
  { value: 'decisionTable', label: 'Decision table', hint: 'Rules in rows.' },
  { value: 'context', label: 'Context', hint: 'Named steps, one after the other, and a result.' },
  { value: 'list', label: 'List', hint: 'A list of values.' },
  { value: 'relation', label: 'Relation', hint: 'A small table of values: rows and named columns.' },
  { value: 'invocation', label: 'Invocation', hint: 'A call of a function with named parameters.' },
  { value: 'function', label: 'Function', hint: 'Parameters and a body.' },
];
export const kindLabel = (e: Expression | undefined) => (!e ? 'Empty' : e.kind === 'unsupported' ? `Boxed ${e.elementName}` : KINDS.find(k => k.value === e.kind)?.label ?? e.kind);

const literal = (text = ''): Expression => ({ kind: 'literal', id: uid('expr'), text });

export function blankTable(): DecisionTable {
  return {
    kind: 'decisionTable', id: uid('table'), hitPolicy: 'UNIQUE',
    inputs: [{ id: uid('in'), expression: { kind: 'literal', text: '' } }], outputs: [{ id: uid('out') }], annotations: [],
    rules: [{ id: uid('rule'), inputEntries: [{ id: uid('c'), text: '-' }], outputEntries: [{ id: uid('c'), text: '' }], annotationEntries: [] }],
  };
}

export function blank(kind: BoxedKind): Expression {
  switch (kind) {
    case 'literal': return literal();
    case 'decisionTable': return blankTable();
    case 'context': return { kind, id: uid('ctx'), entries: [{ id: uid('entry'), variable: { name: 'Step 1' }, expression: literal() }, { id: uid('entry'), expression: literal() }] };
    case 'list': return { kind, id: uid('list'), items: [literal()] };
    case 'relation': return { kind, id: uid('rel'), columns: [{ name: 'Column 1' }, { name: 'Column 2' }], rows: [{ id: uid('row'), cells: [literal(), literal()] }] };
    case 'invocation': return { kind, id: uid('inv'), callee: literal(), bindings: [] };
    case 'function': return { kind, id: uid('fn'), parameters: [], body: literal() };
  }
}

/** A new expression of another kind. The old expression moves into the new one where that makes sense. */
export function convert(old: Expression | undefined, kind: BoxedKind): Expression {
  const fresh = blank(kind);
  if (!old || old.kind === kind) return old?.kind === kind ? old : fresh;
  const hasContent = old.kind !== 'literal' || old.text.trim() !== '';
  if (!hasContent) return fresh;
  if (fresh.kind === 'context') fresh.entries[fresh.entries.length - 1].expression = old;
  else if (fresh.kind === 'list') fresh.items[0] = old;
  else if (fresh.kind === 'function') fresh.body = old;
  else if (fresh.kind === 'invocation' && old.kind === 'literal') fresh.callee = old;
  else if (fresh.kind === 'literal') {
    // going back to FEEL: take the one expression inside, when there is exactly one
    const inner = old.kind === 'list' && old.items.length === 1 ? old.items[0] : old.kind === 'function' ? old.body : old.kind === 'context' && old.entries.length === 1 ? old.entries[0].expression : undefined;
    if (inner?.kind === 'literal') return inner;
  }
  return fresh;
}

/** One line that says what is inside, for a collapsed part. */
export function summary(e: Expression | undefined): string {
  if (!e) return 'Empty';
  const n = (count: number, one: string, many = one + 's') => `${count} ${count === 1 ? one : many}`;
  switch (e.kind) {
    case 'literal': return e.text.trim() ? e.text.trim().replace(/\s+/g, ' ').slice(0, 80) : 'Empty expression';
    case 'decisionTable': return `Decision table, ${n(e.rules.length, 'rule')}`;
    case 'context': return `Context, ${n(e.entries.length, 'entry', 'entries')}`;
    case 'list': return `List, ${n(e.items.length, 'item')}`;
    case 'relation': return `Relation, ${n(e.rows.length, 'row')} and ${n(e.columns.length, 'column')}`;
    case 'invocation': return `Call of ${e.callee?.kind === 'literal' && e.callee.text.trim() ? e.callee.text.trim() : 'a function'}, ${n(e.bindings.length, 'parameter')}`;
    case 'function': return `Function (${e.parameters.map(p => p.name).join(', ')})`;
    case 'unsupported': return `Boxed ${e.elementName} (read only)`;
  }
}

/** The names that a nested expression can use, on top of the names of the element: earlier context entries and function parameters. */
export function localNames(root: Expression | undefined, path: Path): { name: string; kind: 'entry' | 'parameter'; typeRef?: string }[] {
  const names: { name: string; kind: 'entry' | 'parameter'; typeRef?: string }[] = [];
  let cur = root;
  for (const s of path) {
    if (!cur) break;
    if (cur.kind === 'context' && s.t === 'entry') for (const e of cur.entries.slice(0, s.i)) if (e.variable?.name) names.push({ name: e.variable.name, kind: 'entry', typeRef: e.variable.typeRef });
    if (cur.kind === 'function' && s.t === 'body') for (const p of cur.parameters) names.push({ name: p.name, kind: 'parameter', typeRef: p.typeRef });
    cur = step(cur, s)?.get();
  }
  return names;
}

/** True when the expression, or something inside it, is a kind that the workbench cannot edit. */
export function hasUnsupported(e: Expression | undefined): boolean {
  if (!e) return false;
  switch (e.kind) {
    case 'unsupported': return true;
    case 'context': return e.entries.some(x => hasUnsupported(x.expression));
    case 'list': return e.items.some(hasUnsupported);
    case 'relation': return e.rows.some(r => r.cells.some(hasUnsupported));
    case 'invocation': return hasUnsupported(e.callee) || e.bindings.some(b => hasUnsupported(b.expression));
    case 'function': return hasUnsupported(e.body);
    default: return false;
  }
}
