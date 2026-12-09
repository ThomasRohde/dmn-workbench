/**
 * Plain text for people and for the agent: a value as FEEL, the logic of an element as readable
 * text, and the sentence that says why a decision table gave its result. No UI, no state.
 */
import * as engine from './engine';
import type { DecisionTable, DmnModel, Expression, TableTrace } from './engine';
import { exprOf, neighbours, KIND_LABEL, type AnyNode } from './model-ops';
import { boxesOf, isLoop, itemName } from './boxed';

export { shortNumber, phrase, policyLabel } from '@dmn-workbench/wizard/decision/why';
import { shortNumber, whyText as sharedWhyText } from '@dmn-workbench/wizard/decision/why';

/** Show a value as FEEL text. The engine formats it; long decimals are cut for display only, unless `exact`. */
export function show(value: unknown, max = 0, exact = false): string {
  let text: string;
  try {
    text = value === undefined ? '' : engine.formatValue(value);
    if (!exact && engine.typeOf(value) === 'number') text = shortNumber(text);
  } catch { text = String(value); }
  return max && text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/** A plain JSON value as FEEL text: "text", 12, true, [1, 2], {"a": 1}. */
export function toFeel(json: unknown): string {
  if (json === null || json === undefined) return 'null';
  if (typeof json === 'string') return JSON.stringify(json);
  if (typeof json === 'number' || typeof json === 'boolean') return String(json);
  if (Array.isArray(json)) return `[${json.map(toFeel).join(', ')}]`;
  if (typeof json === 'object') return `{${Object.entries(json as Record<string, unknown>).map(([k, v]) => `${JSON.stringify(k)}: ${toFeel(v)}`).join(', ')}}`;
  return String(json);
}

// ------------------------------------------------------------------ why a table gave its result

/** "Rule 2 matched. Credit score 668 is in [620..720) and age 34 is 25 or more." The text is shared with the decision script of an APM package. */
export function whyText(table: DecisionTable, trace: TableTrace, value: unknown): string {
  return sharedWhyText(table, trace, value, show);
}

// ------------------------------------------------------------------ logic as text

export function tableText(t: DecisionTable): string {
  const head = ['#', ...t.inputs.map(i => i.expression.text.trim() + (i.expression.typeRef ? ` (${i.expression.typeRef})` : '')), ...t.outputs.map((o, i) => '=> ' + (o.name ?? o.label ?? `Output ${i + 1}`) + (o.typeRef ? ` (${o.typeRef})` : '')), ...t.annotations.map(a => a.name || 'Note')];
  const rows = t.rules.map((r, i) => [String(i + 1), ...t.inputs.map((_, c) => r.inputEntries[c]?.text.trim() || '-'), ...t.outputs.map((_, c) => r.outputEntries[c]?.text.trim() ?? ''), ...t.annotations.map((_, c) => r.annotationEntries[c] ?? '')]);
  const widths = head.map((h, c) => Math.min(40, Math.max(h.length, ...rows.map(r => r[c].length))));
  const line = (cells: string[]) => cells.map((x, c) => x.padEnd(widths[c])).join(' | ').trimEnd();
  const defaults = t.outputs.map((o, i) => (o.defaultOutputEntry?.text.trim() ? `${o.name ?? `Output ${i + 1}`} = ${o.defaultOutputEntry.text.trim()}` : '')).filter(Boolean);
  return [
    `Decision table, hit policy ${t.hitPolicy}${t.aggregation ? ' ' + t.aggregation : ''}, ${t.rules.length} ${t.rules.length === 1 ? 'rule' : 'rules'}`,
    line(head), ...rows.map(line),
    ...(defaults.length ? ['Default output: ' + defaults.join(', ')] : []),
  ].join('\n');
}

// ------------------------------------------------------------------ the parts of a boxed conditional, filter or loop
// The functions here give the parts of a boxed conditional, filter, for, some or every, so that a person or the
// assistant can see the logic. One with a shape that is not of the standard is kept as XML: the workbench has no
// editor for it, and the engine evaluates it.

interface XmlLike { name?: string; text?: string; attributes?: Record<string, string>; children?: XmlLike[] }
const local = (name: string | undefined) => (name ?? '').replace(/^.*:/, '');
const elementsOf = (x: XmlLike) => (x.children ?? []).filter(c => c.name !== undefined);
const textOf = (x: XmlLike): string => (x.children ?? []).map(c => (c.name === undefined && typeof c.text === 'string' ? c.text : '')).join('');

/** The parts of each kind, in the order of the standard, with what each one means. */
const KEPT_PARTS: Record<string, [role: string, means: string][]> = {
  conditional: [['if', 'the condition'], ['then', 'the result when the condition is true'], ['else', 'the result when the condition is not true']],
  filter: [['in', 'the list'], ['match', 'the condition for an item to stay in the list. The item has the name "item", and its fields can be used by their own names']],
  for: [['in', 'the list'], ['return', 'the result for each item. The results make a list']],
  some: [['in', 'the list'], ['satisfies', 'the condition. The result is true when at least one item meets it']],
  every: [['in', 'the list'], ['satisfies', 'the condition. The result is true when every item meets it']],
};
const ITERATES = new Set(['for', 'some', 'every']);

export interface KeptPart {
  role: string;
  /** What the part does, in words. */
  means: string;
  /** The FEEL text, when the part is a FEEL expression. */
  expression?: string;
  /** When the part is a boxed conditional, filter, for, some or every itself. */
  boxed?: KeptView;
  /** When the part is another kind of boxed expression: its kind, and its XML (kept) or its logic as text. */
  kind?: string;
  xml?: string;
  text?: string;
  /** Where the part is, for set_expression and set_boxed. Not for a kept expression: it cannot be changed. */
  path?: string;
}
export interface KeptView {
  kind: string;
  /** For "for", "some" and "every": the name of each item inside the second part. */
  iteratorVariable?: string;
  parts: KeptPart[];
  note: string;
}

/** Kept XML as text. Only the element and what is inside it. */
export function keptXml(x: XmlLike | string, indent = ''): string {
  if (typeof x === 'string') return x;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const attrs = Object.entries(x.attributes ?? {}).filter(([k]) => !k.startsWith('xmlns')).map(([k, v]) => ` ${k}="${esc(v).replace(/"/g, '&quot;')}"`).join('');
  const kids = elementsOf(x);
  if (!kids.length) {
    const t = textOf(x);
    return t ? `${indent}<${x.name}${attrs}>${esc(t)}</${x.name}>` : `${indent}<${x.name}${attrs}/>`;
  }
  return [`${indent}<${x.name}${attrs}>`, ...kids.map(k => keptXml(k, indent + '  ')), `${indent}</${x.name}>`].join('\n');
}

function keptViewOf(x: XmlLike): KeptView | undefined {
  const kind = local(x.name);
  const roles = KEPT_PARTS[kind];
  if (!roles) return undefined;
  const parts: KeptPart[] = [];
  for (const [role, means] of roles) {
    const holder = elementsOf(x).find(c => local(c.name) === role);
    const inner = holder && elementsOf(holder)[0];
    if (!inner) continue;
    const innerKind = local(inner.name);
    if (innerKind === 'literalExpression') {
      const text = elementsOf(inner).find(c => local(c.name) === 'text');
      parts.push({ role, means, expression: text ? textOf(text).trim() : '' });
    } else {
      const boxed = keptViewOf(inner);
      parts.push(boxed ? { role, means, boxed } : { role, means, kind: innerKind, xml: keptXml(inner) });
    }
  }
  const variable = ITERATES.has(kind) ? x.attributes?.iteratorVariable?.trim() || 'item' : undefined;
  return { kind, ...(variable ? { iteratorVariable: variable } : {}), parts, note: 'The workbench keeps this boxed expression as it is in the file and evaluates it. It has no editor for it: propose_change cannot change its parts.' };
}

/** The parts of a boxed conditional, filter or loop, each with its path. For a kept one: as `keptView`. Undefined for each other kind. */
export function boxedView(e: Expression | undefined, at = ''): KeptView | undefined {
  if (!e) return undefined;
  if (e.kind === 'unsupported') return keptView(e);
  const boxes = boxesOf(e);
  if (!boxes.length) return undefined;
  const parts = boxes.map((b, i): KeptPart => {
    const base = { role: b.file, means: KEPT_PARTS[e.kind][i][1], path: at + b.file };
    const inner = b.box.expression;
    if (!inner || inner.kind === 'literal') return { ...base, expression: inner?.text.trim() ?? '' };
    const boxed = inner.kind === 'unsupported' ? undefined : boxedView(inner, base.path + '/');
    return boxed ? { ...base, boxed } : { ...base, kind: inner.kind === 'unsupported' ? inner.elementName : inner.kind, text: exprText(inner) };
  });
  return { kind: e.kind, ...(isLoop(e) ? { iteratorVariable: itemName(e) } : {}), parts, note: 'To change one part, use set_expression with its "path". To change more than one, or the kind, use set_boxed.' };
}

/** The parts of a kept boxed expression, or undefined when the engine did not give its XML as a tree. */
export function keptView(e: Expression | undefined): KeptView | undefined {
  return e?.kind === 'unsupported' && typeof e.xml === 'object' && e.xml ? keptViewOf(e.xml as XmlLike) : undefined;
}

function keptText(v: KeptView, indent: string): string[] {
  const pad = indent + '  ';
  const lines = [`${indent}boxed ${v.kind}${v.iteratorVariable ? `, each item has the name "${v.iteratorVariable}"` : ''} (the workbench keeps it and evaluates it, but has no editor for it)`];
  for (const p of v.parts) {
    if (p.expression !== undefined) lines.push(p.expression.includes('\n') ? `${pad}${p.role}:\n${p.expression.split('\n').map(l => pad + '  ' + l).join('\n')}` : `${pad}${p.role}: ${p.expression || '(empty)'}`);
    else if (p.boxed) lines.push(`${pad}${p.role}:`, ...keptText(p.boxed, pad + '  '));
    else lines.push(`${pad}${p.role}: boxed ${p.kind}`, ...(p.xml ?? '').split('\n').map(l => pad + '  ' + l));
  }
  return lines;
}

export function exprText(e: Expression | undefined, indent = ''): string {
  if (!e) return indent + '(no logic yet)';
  const pad = indent + '  ';
  const nested = (x: Expression | undefined) => (x?.kind === 'literal' ? ' ' + (x.text.trim().includes('\n') ? '\n' + x.text.trim().split('\n').map(l => pad + '  ' + l).join('\n') : x.text.trim() || '(empty)') : '\n' + exprText(x, pad + '  '));
  switch (e.kind) {
    case 'literal': return e.text.split('\n').map(l => indent + l).join('\n');
    case 'decisionTable': return tableText(e).split('\n').map(l => indent + l).join('\n');
    case 'context': return [indent + 'context', ...e.entries.map(x => `${pad}${x.variable?.name ?? 'result'}:${nested(x.expression)}`)].join('\n');
    case 'list': return [indent + 'list', ...e.items.map((x, i) => `${pad}${i + 1}:${nested(x)}`)].join('\n');
    case 'relation': return [indent + `relation with the columns ${e.columns.map(c => c.name).join(', ')}`, ...e.rows.map((r, i) => `${pad}${i + 1}: ${r.cells.map(c => (c.kind === 'literal' ? c.text.trim() : `(${c.kind})`)).join(' | ')}`)].join('\n');
    case 'invocation': return [indent + `call of${nested(e.callee)}`, ...e.bindings.map(b => `${pad}${b.parameter.name}:${nested(b.expression)}`)].join('\n');
    case 'function': return [indent + `function (${e.parameters.map(p => p.name + (p.typeRef ? ': ' + p.typeRef : '')).join(', ')})`, `${pad}body:${nested(e.body)}`].join('\n');
    case 'conditional': return [indent + 'boxed conditional', `${pad}if:${nested(e.if.expression)}`, `${pad}then:${nested(e.then.expression)}`, `${pad}else:${nested(e.else.expression)}`].join('\n');
    case 'filter': return [indent + 'boxed filter (in "match", "item" is one item of the list)', `${pad}in:${nested(e.in.expression)}`, `${pad}match:${nested(e.match.expression)}`].join('\n');
    case 'for': case 'some': case 'every':
      return [indent + `boxed ${e.kind}, each item has the name "${e.variable.trim() || 'item'}"`, `${pad}in:${nested(e.in.expression)}`, `${pad}${e.kind === 'for' ? 'return' : 'satisfies'}:${nested(e.body.expression)}`].join('\n');
    case 'unsupported': {
      const view = keptView(e);
      return view ? keptText(view, indent).join('\n') : indent + `boxed ${e.elementName} (the workbench keeps it but cannot show or edit it)`;
    }
  }
}

/** Everything about one element as text that a person or the agent can read. */
export function elementText(model: DmnModel, el: AnyNode): string {
  if (el.kind === 'textAnnotation') return `Note: ${el.text}`;
  const n = neighbours(model, el.id);
  const names = (list: { name: string }[]) => list.map(x => `"${x.name}"`).join(', ') || 'nothing';
  const lines = [`${KIND_LABEL[el.kind]} "${el.name}" (id ${el.id})${'variable' in el && el.variable.typeRef ? `, ${el.kind === 'inputData' ? 'type' : 'result type'} ${el.variable.typeRef}` : ''}`];
  if (el.kind === 'decision' && el.question) lines.push(`Question: ${el.question}`);
  if (el.description) lines.push(`Description: ${el.description}`);
  if (el.kind !== 'inputData') lines.push(`Reads: ${names(n.reads)}${n.calls.length ? `. Calls: ${names(n.calls)}` : ''}`);
  lines.push(`Used by: ${names(n.usedBy)}`);
  if (el.kind === 'bkm') lines.push(`Parameters: ${(el.encapsulatedLogic?.parameters ?? []).map(p => p.name + (p.typeRef ? ': ' + p.typeRef : '')).join(', ') || 'none'}`);
  if (el.kind === 'decisionService') {
    const name = (id: string) => model.drgElements.find(e => e.id === id)?.name ?? id;
    lines.push(`Output decisions: ${el.outputDecisions.map(name).join(', ') || 'none'}`, `Decisions inside: ${el.encapsulatedDecisions.map(name).join(', ') || 'none'}`);
  }
  if (el.kind === 'decision' || el.kind === 'bkm') lines.push('Logic:', exprText(exprOf(el), '  '));
  return lines.join('\n');
}
