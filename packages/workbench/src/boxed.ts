/**
 * Boxed expressions: context, invocation, list, relation, function, conditional, filter and the loops
 * (for, some, every). They nest to any depth.
 * A `Path` says where a nested expression sits inside the logic of an element. No UI here.
 */
import type { BoxedPart, DecisionTable, Expression } from './engine';
import { exprOf, setExprOf, uid, type AnyNode } from './model-ops';

export type Step =
  | { t: 'entry'; i: number }
  | { t: 'callee' }
  | { t: 'binding'; i: number }
  | { t: 'item'; i: number }
  | { t: 'cell'; r: number; c: number }
  /** The body of a function, or of a loop (`return` of a for, `satisfies` of a some or an every). */
  | { t: 'body' }
  /** A box of a conditional (if, then, else), of a filter (in, match) or of a loop (in). */
  | { t: 'part'; name: PartName };
export type PartName = 'if' | 'then' | 'else' | 'in' | 'match';
export const PART_NAMES: PartName[] = ['if', 'then', 'else', 'in', 'match'];
export type Path = Step[];

export const pathKey = (path: Path) => path.map(s => (s.t === 'cell' ? `cell${s.r}.${s.c}` : s.t === 'part' ? s.name : 'i' in s ? `${s.t}${s.i}` : s.t)).join('/');

export interface Slot { get(): Expression | undefined; set(e: Expression | undefined): void }

function step(parent: Expression | undefined, s: Step): Slot | null {
  if (!parent) return null;
  if (s.t === 'entry' && parent.kind === 'context' && parent.entries[s.i]) { const e = parent.entries[s.i]; return { get: () => e.expression, set: x => { e.expression = x; } }; }
  if (s.t === 'callee' && parent.kind === 'invocation') return { get: () => parent.callee, set: x => { parent.callee = x; } };
  if (s.t === 'binding' && parent.kind === 'invocation' && parent.bindings[s.i]) { const b = parent.bindings[s.i]; return { get: () => b.expression, set: x => { b.expression = x; } }; }
  if (s.t === 'item' && parent.kind === 'list' && s.i < parent.items.length) return { get: () => parent.items[s.i], set: x => { parent.items[s.i] = x ?? blank('literal'); } };
  if (s.t === 'cell' && parent.kind === 'relation' && parent.rows[s.r] && s.c < parent.columns.length) { const row = parent.rows[s.r]; return { get: () => row.cells[s.c], set: x => { row.cells[s.c] = x ?? blank('literal'); } }; }
  if (s.t === 'body' && parent.kind === 'function') return { get: () => parent.body, set: x => { parent.body = x; } };
  const box = s.t === 'body' ? (isLoop(parent) ? parent.body : undefined) : s.t === 'part' ? partOf(parent, s.name) : undefined;
  if (box) return { get: () => box.expression, set: x => { box.expression = x; } };
  return null;
}

export type Loop = Extract<Expression, { kind: 'for' | 'some' | 'every' }>;
export const isLoop = (e: Expression | undefined): e is Loop => e?.kind === 'for' || e?.kind === 'some' || e?.kind === 'every';

/** The box with this name, when the expression has one. */
export function partOf(e: Expression, name: PartName): BoxedPart | undefined {
  if (e.kind === 'conditional') return name === 'if' ? e.if : name === 'then' ? e.then : name === 'else' ? e.else : undefined;
  if (e.kind === 'filter') return name === 'in' ? e.in : name === 'match' ? e.match : undefined;
  if (isLoop(e)) return name === 'in' ? e.in : undefined;
  return undefined;
}

/** The boxes of a conditional, a filter or a loop, with the step to each and the word that the user sees. Empty for each other kind. */
export function boxesOf(e: Expression): { step: Step; label: string; file: string; box: BoxedPart }[] {
  if (e.kind === 'conditional') return [
    { step: { t: 'part', name: 'if' }, label: 'If', file: 'if', box: e.if },
    { step: { t: 'part', name: 'then' }, label: 'Then', file: 'then', box: e.then },
    { step: { t: 'part', name: 'else' }, label: 'Else', file: 'else', box: e.else },
  ];
  if (e.kind === 'filter') return [
    { step: { t: 'part', name: 'in' }, label: 'In', file: 'in', box: e.in },
    { step: { t: 'part', name: 'match' }, label: 'Match', file: 'match', box: e.match },
  ];
  if (isLoop(e)) return [
    { step: { t: 'part', name: 'in' }, label: 'In', file: 'in', box: e.in },
    { step: { t: 'body' }, label: e.kind === 'for' ? 'Return' : 'Satisfies', file: e.kind === 'for' ? 'return' : 'satisfies', box: e.body },
  ];
  return [];
}

/** The name of one item in the body of a loop. */
export const itemName = (e: Loop) => e.variable.trim() || 'item';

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

export type BoxedKind = 'literal' | 'decisionTable' | 'context' | 'list' | 'relation' | 'invocation' | 'function' | 'conditional' | 'filter' | 'for' | 'some' | 'every';
export const KINDS: { value: BoxedKind; label: string; hint: string }[] = [
  { value: 'literal', label: 'FEEL expression', hint: 'One formula.' },
  { value: 'decisionTable', label: 'Decision table', hint: 'Rules in rows.' },
  { value: 'context', label: 'Context', hint: 'Named steps, one after the other, and a result.' },
  { value: 'list', label: 'List', hint: 'A list of values.' },
  { value: 'relation', label: 'Relation', hint: 'A small table of values: rows and named columns.' },
  { value: 'invocation', label: 'Invocation', hint: 'A call of a function with named parameters.' },
  { value: 'function', label: 'Function', hint: 'Parameters and a body.' },
  { value: 'conditional', label: 'If', hint: 'A test, a value when it is true, and a value when it is not.' },
  { value: 'filter', label: 'Filter', hint: 'The items of a list that pass a test.' },
  { value: 'for', label: 'For', hint: 'A value for each item of a list. The result is a list.' },
  { value: 'some', label: 'Some', hint: 'True when at least one item of a list passes a test.' },
  { value: 'every', label: 'Every', hint: 'True when each item of a list passes a test.' },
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
    case 'conditional': return { kind, id: uid('if'), if: { expression: literal() }, then: { expression: literal() }, else: { expression: literal() } };
    case 'filter': return { kind, id: uid('filter'), in: { expression: literal() }, match: { expression: literal() } };
    case 'for': case 'some': case 'every': return { kind, id: uid(kind), variable: 'item', in: { expression: literal() }, body: { expression: literal() } };
  }
}

/** A new expression of another kind. The old expression moves into the new one where that makes sense. */
export function convert(old: Expression | undefined, kind: BoxedKind): Expression {
  const fresh = blank(kind);
  if (!old || old.kind === kind) return old?.kind === kind ? old : fresh;
  const hasContent = old.kind !== 'literal' || old.text.trim() !== '';
  if (!hasContent) return fresh;
  // from one loop to another: the name of the item, the list and the body stay
  if (isLoop(old) && isLoop(fresh)) return { ...old, kind: fresh.kind };
  // a filter and a loop read a list: the list stays
  if ((old.kind === 'filter' || isLoop(old)) && (fresh.kind === 'filter' || isLoop(fresh))) { fresh.in = old.in; return fresh; }
  // the old expression is the value when the test is true, or the list to go through
  if (fresh.kind === 'conditional') { fresh.then.expression = old; return fresh; }
  if (fresh.kind === 'filter' || isLoop(fresh)) { fresh.in.expression = old; return fresh; }
  if (fresh.kind === 'context') fresh.entries[fresh.entries.length - 1].expression = old;
  else if (fresh.kind === 'list') fresh.items[0] = old;
  else if (fresh.kind === 'function') fresh.body = old;
  else if (fresh.kind === 'invocation' && old.kind === 'literal') fresh.callee = old;
  else if (fresh.kind === 'literal') {
    // going back to FEEL: take the one expression inside, when there is exactly one
    const inner = old.kind === 'list' && old.items.length === 1 ? old.items[0] : old.kind === 'function' ? old.body : old.kind === 'context' && old.entries.length === 1 ? old.entries[0].expression : undefined;
    if (inner?.kind === 'literal') return inner;
    const text = feelOf(old);
    if (text !== null) return { ...fresh, text };
  }
  return fresh;
}

const FEEL_WORD = /(^|[ .])(if|then|else|for|in|return|some|every|satisfies|and|or|not|between|instance|of|function|true|false|null)($|[ .])/;
/** A boxed if, filter or loop as one FEEL text. Null when a box holds something that is not FEEL text, or is empty. */
function feelOf(e: Expression): string | null {
  if (e.kind !== 'conditional' && e.kind !== 'filter' && !isLoop(e)) return null;
  const parts = boxesOf(e).map(b => (b.box.expression?.kind === 'literal' ? b.box.expression.text.trim() : ''));
  if (parts.some(p => !p)) return null;
  // a part with a line comment must end its line
  const [a, b, c] = parts.map(p => (/\/\/[^\n]*$/.test(p) ? p + '\n' : p));
  if (e.kind === 'conditional') return `if ${a} then ${b} else ${c}`;
  // a name can have the test right after it: all other texts get brackets. A text with a word of FEEL in it
  // (`if a then b else c`) is not a name here.
  // a test that can give a number is a position in FEEL text, and never in a boxed filter: only a test that
  // compares, or uses a word that gives true or false, gets a text
  if (e.kind === 'filter' && !/[<>=]|(^|[^\p{L}\p{N}_])(and|or|not|in|between|some|every|instance of|true|false)($|[^\p{L}\p{N}_])/u.test(b)) return null;
  if (e.kind === 'filter') return `${/^[\p{L}_][\p{L}\p{N}_ .]*$/u.test(a) && !FEEL_WORD.test(a) ? a : `(${a})`}[${b}]`;
  // a range as the list: a boxed loop takes the range as one item, and FEEL text goes through its numbers.
  // The two do not say the same, so there is no text for it.
  if (a.includes('..')) return null;
  // `partial` is a name of its own inside a FEEL `for` (the results so far), and not inside a boxed one
  if (e.kind === 'for' && (itemName(e) === 'partial' || /(^|[^\p{L}\p{N}_])partial($|[^\p{L}\p{N}_])/u.test(`${a} ${b}`))) return null;
  return `${e.kind} ${itemName(e)} in ${a} ${e.kind === 'for' ? 'return' : 'satisfies'} ${b}`;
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
    case 'conditional': return `If ${summary(e.if.expression)}`;
    case 'filter': return `Filter of ${summary(e.in.expression)}`;
    case 'for': case 'some': case 'every': return `${e.kind === 'for' ? 'For' : e.kind === 'some' ? 'Some' : 'Every'} ${itemName(e)} in ${summary(e.in.expression)}`;
    case 'unsupported': return `Boxed ${e.elementName} (read only)`;
  }
}

/** A name inside a boxed expression. `valueText`: the FEEL text of its value. `itemOf`: the FEEL text of the list that it is one item of. */
export interface LocalName { name: string; kind: 'entry' | 'parameter'; typeRef?: string; valueText?: string; itemOf?: string }

/**
 * The names that a nested expression can use, on top of the names of the element: earlier context entries,
 * function parameters, the item of a loop, and `item` in the test of a filter.
 */
export function localNames(root: Expression | undefined, path: Path): LocalName[] {
  const names: LocalName[] = [];
  const textOf = (e: Expression | undefined) => (e?.kind === 'literal' && e.text.trim() ? e.text : undefined);
  let cur = root;
  for (const s of path) {
    if (!cur) break;
    if (cur.kind === 'context' && s.t === 'entry') for (const e of cur.entries.slice(0, s.i)) if (e.variable?.name) names.push({ name: e.variable.name, kind: 'entry', typeRef: e.variable.typeRef, valueText: e.variable.typeRef ? undefined : textOf(e.expression) });
    if (cur.kind === 'function' && s.t === 'body') for (const p of cur.parameters) names.push({ name: p.name, kind: 'parameter', typeRef: p.typeRef });
    if (isLoop(cur) && s.t === 'body') names.push({ name: itemName(cur), kind: 'parameter', itemOf: textOf(cur.in.expression) });
    if (cur.kind === 'filter' && s.t === 'part' && s.name === 'match') names.push({ name: 'item', kind: 'parameter' });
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
    case 'conditional': case 'filter': case 'for': case 'some': case 'every': return boxesOf(e).some(b => hasUnsupported(b.box.expression));
    default: return false;
  }
}
