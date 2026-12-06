/**
 * Pure helpers that read and change the typed DMN model. No engine calls, no UI.
 * Every function that changes something works on the model object it is given (the store clones first).
 */
import type {
  DmnModel, DrgElement, Decision, BusinessKnowledgeModel, Expression, DecisionTable, ItemDefinition,
  TextAnnotation, Artifact, TableRule,
} from './engine';
import type { TestsDoc } from './tests-file';
import { importedNode, importedByName, importedInfo, findImportedType, importedTypeNames, importedOnDiagram, idSeenFrom, type ImportedNode } from './imports/registry';
import { renameInFeel } from './engine';

import { MARKDOWN, noteTitle } from './markdown';
export type NodeKind = DrgElement['kind'] | 'textAnnotation';
export type AnyNode = DrgElement | TextAnnotation;

export const KIND_LABEL: Record<string, string> = {
  decision: 'Decision', inputData: 'Input data', bkm: 'Business knowledge', knowledgeSource: 'Knowledge source',
  decisionService: 'Decision service', textAnnotation: 'Note',
};
export const BUILTIN_TYPES = ['number', 'string', 'boolean', 'date', 'time', 'date and time', 'days and time duration', 'years and months duration', 'Any'];
export const HIT_POLICIES: { value: DecisionTable['hitPolicy']; label: string; letter: string; hint: string }[] = [
  { value: 'UNIQUE', label: 'Unique', letter: 'U', hint: 'Only one rule can match.' },
  { value: 'FIRST', label: 'First', letter: 'F', hint: 'The first rule that matches gives the result.' },
  { value: 'PRIORITY', label: 'Priority', letter: 'P', hint: 'The matching rule with the highest output priority gives the result.' },
  { value: 'ANY', label: 'Any', letter: 'A', hint: 'Many rules can match, but they must give the same result.' },
  { value: 'COLLECT', label: 'Collect', letter: 'C', hint: 'The results of all matching rules, as a list or as one number.' },
  { value: 'RULE ORDER', label: 'Rule order', letter: 'R', hint: 'The results of all matching rules, in rule order.' },
  { value: 'OUTPUT ORDER', label: 'Output order', letter: 'O', hint: 'The results of all matching rules, in output priority order.' },
];

export const uid = (prefix: string) => prefix + '_' + Math.random().toString(36).slice(2, 9);

export function findNode(model: DmnModel | null, id: string | null | undefined): AnyNode | undefined {
  if (!model || !id) return undefined;
  return model.drgElements.find(e => e.id === id) ?? (model.artifacts.find(a => a.id === id && a.kind === 'textAnnotation') as TextAnnotation | undefined)
    // an element of an imported model has the id `namespace#id`
    ?? importedNode(model, id);
}
export function findByName(model: DmnModel, nameOrId: string): DrgElement | undefined {
  return model.drgElements.find(e => e.name === nameOrId) ?? model.drgElements.find(e => e.id === nameOrId)
    ?? model.drgElements.find(e => e.name.toLowerCase() === String(nameOrId).toLowerCase());
}
/** As `findByName`, and also an element of an imported model by its qualified name (`rates.Base rate`). It cannot be changed. */
export const findByNameOrImported = (model: DmnModel, nameOrId: string): DrgElement | undefined => findByName(model, nameOrId) ?? importedByName(model, String(nameOrId));
/** True for an element of an imported model. It is shown, but it cannot be changed here. */
export const isImported = (node: AnyNode | undefined): boolean => !!importedInfo(node);
/** The name of a node. A note has no name: its first line stands for it. */
export const nodeLabel = (n: AnyNode) => (n.kind === 'textAnnotation' ? noteTitle(n, 80) : n.name);
export const decisionsOf = (model: DmnModel) => model.drgElements.filter(e => e.kind === 'decision') as Decision[];
export const inputsOf = (model: DmnModel) => model.drgElements.filter(e => e.kind === 'inputData') as Extract<DrgElement, { kind: 'inputData' }>[];

export function exprOf(el: AnyNode | undefined): Expression | undefined {
  if (!el) return undefined;
  if (el.kind === 'decision') return el.expression;
  if (el.kind === 'bkm') return el.encapsulatedLogic?.body;
  return undefined;
}
export function setExprOf(el: AnyNode, expr: Expression | undefined) {
  if (el.kind === 'decision') el.expression = expr;
  else if (el.kind === 'bkm') {
    el.encapsulatedLogic ??= { kind: 'function', parameters: [] };
    el.encapsulatedLogic.body = expr;
  }
}

// ------------------------------------------------------------------ requirements (the lines on the map)

export type LinkKind = 'information' | 'knowledge' | 'authority' | 'association';
export interface Link {
  id: string;
  kind: LinkKind;
  /** The required element (the line starts here). */
  source: string;
  /** The element that has the requirement (the arrowhead points here). */
  target: string;
  /** A line of an imported model, between two of its elements. It is shown, and it cannot be changed here. */
  imported?: boolean;
}

/** Give every requirement an id, so that diagram edges and selection can refer to it. */
const REQUIREMENT_KEYS = ['informationRequirements', 'knowledgeRequirements', 'authorityRequirements'] as const;
type RequirementKey = (typeof REQUIREMENT_KEYS)[number];
export function ensureRequirementIds(model: DmnModel) {
  for (const el of model.drgElements) {
    for (const key of REQUIREMENT_KEYS) {
      for (const r of ((el as Partial<Record<RequirementKey, { id?: string }[]>>)[key] ?? [])) r.id ||= uid('req');
    }
  }
  for (const a of model.artifacts) a.id ||= uid(a.kind === 'association' ? 'assoc' : 'art');
}

export function linksOf(model: DmnModel): Link[] {
  const links: Link[] = [];
  const ids = new Set<string>([...model.drgElements.map(e => e.id), ...model.artifacts.map(a => a.id)]);
  const add = (id: string | undefined, kind: LinkKind, source: string | undefined, target: string) => {
    if (source && (ids.has(source) || importedNode(model, source))) links.push({ id: id || `${kind}:${source}>${target}`, kind, source, target });
  };
  for (const el of model.drgElements) {
    if (el.kind === 'decision') for (const r of el.informationRequirements) add(r.id, 'information', r.requiredInput ?? r.requiredDecision, el.id);
    if (el.kind === 'decision' || el.kind === 'bkm') for (const r of el.knowledgeRequirements) add(r.id, 'knowledge', r.requiredKnowledge, el.id);
    if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') {
      for (const r of el.authorityRequirements) add(r.id, 'authority', r.requiredAuthority ?? r.requiredDecision ?? r.requiredInput, el.id);
    }
  }
  for (const a of model.artifacts) if (a.kind === 'association' && ids.has(a.targetRef)) add(a.id, 'association', a.sourceRef, a.targetRef);
  return links;
}

/**
 * The requirement lines between two elements of imported models that are both on the Map. They belong to
 * the imported model: the Map shows them, the file of the open model does not have them.
 */
export function importedLinks(model: DmnModel): Link[] {
  const nodes = importedOnDiagram(model).filter(n => !n.imported.missing);
  if (nodes.length < 2) return [];
  const on = new Set(nodes.map(n => n.id));
  const links: Link[] = [];
  const add = (kind: LinkKind, required: string | undefined, n: ImportedNode) => {
    const source = required ? idSeenFrom(n, required) : '';
    if (source && source !== n.id && on.has(source)) links.push({ id: `imported:${kind}:${source}>${n.id}`, kind, source, target: n.id, imported: true });
  };
  for (const n of nodes) {
    if (n.kind === 'decision') for (const r of n.informationRequirements) add('information', r.requiredInput ?? r.requiredDecision, n);
    if (n.kind === 'decision' || n.kind === 'bkm') for (const r of n.knowledgeRequirements) add('knowledge', r.requiredKnowledge, n);
    if (n.kind === 'decision' || n.kind === 'bkm' || n.kind === 'knowledgeSource') for (const r of n.authorityRequirements) add('authority', r.requiredAuthority ?? r.requiredDecision ?? r.requiredInput, n);
  }
  return links;
}

export function neighbours(model: DmnModel, id: string) {
  const links = [...linksOf(model), ...importedLinks(model)];
  const get = (ids: string[]) => ids.map(i => model.drgElements.find(e => e.id === i) ?? importedNode(model, i)).filter(Boolean) as DrgElement[];
  return {
    reads: get(links.filter(l => l.target === id && l.kind === 'information').map(l => l.source)),
    calls: get(links.filter(l => l.target === id && l.kind === 'knowledge').map(l => l.source)),
    authorities: get(links.filter(l => l.target === id && l.kind === 'authority').map(l => l.source)),
    usedBy: get(links.filter(l => l.source === id && l.kind !== 'association').map(l => l.target)),
  };
}

function reaches(model: DmnModel, from: string, to: string): boolean {
  const links = linksOf(model).filter(l => l.kind === 'information' || l.kind === 'knowledge');
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (id === to) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return links.filter(l => l.target === id).some(l => walk(l.source));
  };
  return walk(from);
}

/** What kind of line a connection from `source` (required) to `target` gives. `null` if DMN does not allow it. */
export function linkKindFor(sourceKind: NodeKind, targetKind: NodeKind): LinkKind | null {
  if (sourceKind === 'textAnnotation' || targetKind === 'textAnnotation') return sourceKind !== targetKind ? 'association' : null;
  if (targetKind === 'decision') {
    if (sourceKind === 'inputData' || sourceKind === 'decision') return 'information';
    if (sourceKind === 'bkm' || sourceKind === 'decisionService') return 'knowledge';
    if (sourceKind === 'knowledgeSource') return 'authority';
  }
  if (targetKind === 'bkm') {
    if (sourceKind === 'bkm' || sourceKind === 'decisionService') return 'knowledge';
    if (sourceKind === 'knowledgeSource') return 'authority';
  }
  if (targetKind === 'knowledgeSource') {
    if (sourceKind === 'decision' || sourceKind === 'inputData' || sourceKind === 'knowledgeSource') return 'authority';
  }
  return null;
}

/** The kinds of node that can be made by a drag from a node of kind `sourceKind`. */
export function nextKindsFor(sourceKind: NodeKind): NodeKind[] {
  return (['decision', 'bkm', 'knowledgeSource', 'textAnnotation'] as NodeKind[]).filter(k => linkKindFor(sourceKind, k));
}

/** Connect two nodes. Returns an error text when the connection is not possible. */
export function connect(model: DmnModel, sourceId: string, targetId: string): string | null {
  const source = findNode(model, sourceId), target = findNode(model, targetId);
  if (!source || !target || sourceId === targetId) return 'These nodes cannot be connected.';
  let kind = linkKindFor(source.kind, target.kind);
  let s = source, t = target;
  if (!kind && linkKindFor(target.kind, source.kind)) { kind = linkKindFor(target.kind, source.kind); s = target; t = source; }
  // An imported element cannot get a requirement: the line must end at an element of this model.
  if (kind && isImported(t)) {
    const back = isImported(s) ? null : linkKindFor(t.kind, s.kind);
    if (!back || back === 'association') return isImported(s) ? 'Both elements are imported. A connection between them is made in their own model.' : `"${nodeLabel(t)}" is imported and cannot be changed here. Connect it to a decision of this model.`;
    kind = back; const swap = s; s = t; t = swap;
  }
  if (kind === 'association' && (isImported(s) || isImported(t))) return 'A note cannot be connected to an imported element.';
  if (!kind) return `${KIND_LABEL[source.kind]} cannot connect to ${KIND_LABEL[target.kind].toLowerCase()}.`;
  if (linksOf(model).some(l => l.source === s.id && l.target === t.id)) return 'These nodes are connected already.';
  if (kind === 'association') {
    const note = s.kind === 'textAnnotation' ? s : t, other = s.kind === 'textAnnotation' ? t : s;
    model.artifacts.push({ kind: 'association', id: uid('assoc'), name: '', sourceRef: note.id, targetRef: other.id });
    return null;
  }
  if ((kind === 'information' || kind === 'knowledge') && reaches(model, s.id, t.id)) return 'This connection would make a loop.';
  const id = uid('req');
  if (kind === 'information') (t as Decision).informationRequirements.push(s.kind === 'inputData' ? { id, requiredInput: s.id } : { id, requiredDecision: s.id });
  else if (kind === 'knowledge') (t as Decision | BusinessKnowledgeModel).knowledgeRequirements.push({ id, requiredKnowledge: s.id });
  else (t as Decision).authorityRequirements.push(s.kind === 'knowledgeSource' ? { id, requiredAuthority: s.id } : s.kind === 'decision' ? { id, requiredDecision: s.id } : { id, requiredInput: s.id });
  return null;
}

const isNote = (a: Artifact): a is TextAnnotation => a.kind === 'textAnnotation';
/** The notes of the model. */
export const notesOf = (model: DmnModel): TextAnnotation[] => model.artifacts.filter(isNote);
/** The elements that a note is attached to. */
export function attachedTo(model: DmnModel, noteId: string): DrgElement[] {
  const ids = linksOf(model).filter(l => l.kind === 'association' && (l.source === noteId || l.target === noteId)).map(l => (l.source === noteId ? l.target : l.source));
  return ids.map(id => model.drgElements.find(e => e.id === id)).filter((e): e is DrgElement => !!e);
}
/** The notes that are attached to an element. */
export function notesOn(model: DmnModel, elementId: string): TextAnnotation[] {
  return notesOf(model).filter(n => attachedTo(model, n.id).some(e => e.id === elementId));
}
/** Find a note by its id or by its text. Throws a clear error when no note fits, or more than one. */
export function findNote(model: DmnModel, ref: unknown): TextAnnotation {
  const notes = notesOf(model);
  const want = String(ref ?? '').trim();
  const list = () => (notes.length ? ' The notes are: ' + notes.map(n => `${n.id} ("${n.text.length > 60 ? n.text.slice(0, 60) + '…' : n.text}")`).join(', ') + '.' : ' The model has no notes.');
  if (!want) throw new Error('Give the note: its id or its text.' + list());
  const byId = notes.find(n => n.id === want);
  if (byId) return byId;
  const same = (a: string) => a.trim().replace(/\s+/g, ' ').toLowerCase();
  let found = notes.filter(n => same(n.text) === same(want));
  if (!found.length) found = notes.filter(n => same(n.text).startsWith(same(want)));
  if (found.length === 1) return found[0];
  throw new Error((found.length ? `More than one note fits "${want}". Use the id of the note.` : `There is no note with the id or the text "${want}".`) + list());
}

export function removeLink(model: DmnModel, linkId: string) {
  for (const el of model.drgElements) {
    const holder = el as Partial<Record<RequirementKey, { id?: string }[]>>;
    for (const key of REQUIREMENT_KEYS) if (holder[key]) holder[key] = holder[key]!.filter(r => r.id !== linkId);
  }
  model.artifacts = model.artifacts.filter(a => a.id !== linkId);
}

export function uniqueName(model: DmnModel, base: string): string {
  const names = new Set(model.drgElements.map(e => e.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

export function createNode(model: DmnModel, kind: NodeKind, name?: string): AnyNode {
  const baseName: Record<string, string> = { decision: 'New decision', inputData: 'New input', bkm: 'New function', knowledgeSource: 'New source', decisionService: 'New service' };
  if (kind === 'textAnnotation') {
    // a note that the workbench makes is Markdown: the Map shows it as formatted text
    const note: TextAnnotation = { kind: 'textAnnotation', id: uid('note'), name: '', text: name ?? 'Note', textFormat: MARKDOWN };
    model.artifacts.push(note);
    return note;
  }
  const n = uniqueName(model, name ?? baseName[kind]);
  const id = uid(kind === 'inputData' ? 'input' : kind);
  let el: DrgElement;
  if (kind === 'decision') el = { kind, id, name: n, variable: { name: n }, informationRequirements: [], knowledgeRequirements: [], authorityRequirements: [] };
  else if (kind === 'inputData') el = { kind, id, name: n, variable: { name: n, typeRef: 'number' } };
  else if (kind === 'bkm') el = { kind, id, name: n, variable: { name: n }, encapsulatedLogic: { kind: 'function', parameters: [], body: { kind: 'literal', text: '' } }, knowledgeRequirements: [], authorityRequirements: [] };
  else if (kind === 'knowledgeSource') el = { kind, id, name: n, authorityRequirements: [] };
  else el = { kind: 'decisionService', id, name: n, variable: { name: n }, outputDecisions: [], encapsulatedDecisions: [], inputDecisions: [], inputData: [] };
  model.drgElements.push(el);
  return el;
}

export function removeNode(model: DmnModel, id: string) {
  model.drgElements = model.drgElements.filter(e => e.id !== id);
  for (const el of model.drgElements) {
    if (el.kind === 'decision') el.informationRequirements = el.informationRequirements.filter(r => r.requiredInput !== id && r.requiredDecision !== id);
    if (el.kind === 'decision' || el.kind === 'bkm') el.knowledgeRequirements = el.knowledgeRequirements.filter(r => r.requiredKnowledge !== id);
    if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') el.authorityRequirements = el.authorityRequirements.filter(r => r.requiredAuthority !== id && r.requiredDecision !== id && r.requiredInput !== id);
    if (el.kind === 'decisionService') for (const key of ['outputDecisions', 'encapsulatedDecisions', 'inputDecisions', 'inputData'] as const) el[key] = el[key].filter(x => x !== id);
  }
  model.artifacts = model.artifacts.filter(a => a.id !== id && !(a.kind === 'association' && (a.sourceRef === id || a.targetRef === id)));
  // an imported element is only on the diagram: take its shape away (the element stays in its own model)
  if (id.includes('#')) for (const d of model.diagrams) d.shapes = d.shapes.filter(s => s.dmnElementRef !== id);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Replace a name in FEEL text, but not inside string literals, not as part of a longer word, and not
 * where it is a field of something else (`Applicant.age` keeps its `age` when the element `age` is renamed).
 */
export function replaceName(text: string, from: string, to: string): string {
  if (!text || !from || !text.includes(from)) return text;
  // The engine knows which uses of the name mean the element and which are a name of the text itself.
  const exact = renameInFeel(text, from, to);
  if (exact !== null) return exact;
  // Text with a syntax error cannot be read by the engine: a careful text replace is the best that is left.
  const re = new RegExp(`"(?:[^"\\\\]|\\\\.)*"|(?<![\\w]|\\.\\s*)${escapeRe(from)}(?![\\w])(?!\\s*:(?!:))`, 'g');
  return text.replace(re, m => (m.startsWith('"') && from[0] !== '"' ? m : to));
}
interface XmlLike { name?: string; text?: string; children?: XmlLike[] }
/** Changes the FEEL text of every <text> element inside kept XML. */
function eachXmlFeelText(node: XmlLike, fn: (text: string) => string) {
  for (const child of node.children ?? []) {
    if (child.name === undefined) continue;
    if (child.name.replace(/^.*:/, '') === 'text') { for (const t of child.children ?? []) if (typeof t.text === 'string' && t.name === undefined) t.text = fn(t.text); }
    else eachXmlFeelText(child, fn);
  }
}
/** True when a part inside the expression gives this name: the item of a loop, a parameter of a function, an entry of a context, or `item` in a filter. */
export function givesName(expr: Expression | undefined, name: string): boolean {
  if (!expr) return false;
  const any = (list: (Expression | undefined)[]) => list.some(e => givesName(e, name));
  switch (expr.kind) {
    case 'function': return expr.parameters.some(p => p.name === name) || givesName(expr.body, name);
    case 'context': return expr.entries.some(e => e.variable?.name === name) || any(expr.entries.map(e => e.expression));
    case 'filter': return name === 'item' || any([expr.in.expression, expr.match.expression]);
    case 'for': case 'some': case 'every': return (expr.variable.trim() || 'item') === name || any([expr.in.expression, expr.body.expression]);
    case 'list': return any(expr.items);
    case 'relation': return any(expr.rows.flatMap(r => r.cells));
    case 'invocation': return any([expr.callee, ...expr.bindings.map(b => b.expression)]);
    case 'conditional': return any([expr.if.expression, expr.then.expression, expr.else.expression]);
    default: return false;
  }
}

/**
 * Changes the FEEL text of every part of an expression.
 * With `local` (the name of a loop item that gets a new name): a part that gives the same name again is left as
 * it is, because the name means another thing there. That is the body of a nested loop with that item name, the
 * body of a function with that parameter, the entries after a context entry of that name, and "Match" of a
 * filter when the name is `item`.
 */
export function eachFeelText(expr: Expression | undefined, fn: (text: string) => string, local?: string) {
  if (!expr) return;
  if (local !== undefined) {
    const each = (e: Expression | undefined) => eachFeelText(e, fn, local);
    if (expr.kind === 'function') { if (!expr.parameters.some(p => p.name === local)) each(expr.body); return; }
    if (expr.kind === 'context') { for (const e of expr.entries) { each(e.expression); if (e.variable?.name === local) break; } return; }
    if (expr.kind === 'filter') { each(expr.in.expression); if (local !== 'item') each(expr.match.expression); return; }
    if (expr.kind === 'for' || expr.kind === 'some' || expr.kind === 'every') { each(expr.in.expression); if ((expr.variable.trim() || 'item') !== local) each(expr.body.expression); return; }
    if (expr.kind === 'list') { for (const e of expr.items) each(e); return; }
    if (expr.kind === 'relation') { for (const r of expr.rows) for (const c of r.cells) each(c); return; }
    if (expr.kind === 'invocation') { each(expr.callee); for (const b of expr.bindings) each(b.expression); return; }
    if (expr.kind === 'conditional') { for (const p of [expr.if, expr.then, expr.else]) each(p.expression); return; }
  }
  if (expr.kind === 'literal') expr.text = fn(expr.text);
  else if (expr.kind === 'decisionTable') {
    for (const i of expr.inputs) i.expression.text = fn(i.expression.text);
    for (const o of expr.outputs) if (o.defaultOutputEntry) o.defaultOutputEntry.text = fn(o.defaultOutputEntry.text);
    for (const r of expr.rules) { for (const c of r.inputEntries) c.text = fn(c.text); for (const c of r.outputEntries) c.text = fn(c.text); }
  } else if (expr.kind === 'function') eachFeelText(expr.body, fn);
  else if (expr.kind === 'context') for (const e of expr.entries) eachFeelText(e.expression, fn);
  else if (expr.kind === 'list') for (const e of expr.items) eachFeelText(e, fn);
  else if (expr.kind === 'relation') for (const r of expr.rows) for (const c of r.cells) eachFeelText(c, fn);
  else if (expr.kind === 'invocation') { eachFeelText(expr.callee, fn); for (const b of expr.bindings) eachFeelText(b.expression, fn); }
  else if (expr.kind === 'conditional') for (const p of [expr.if, expr.then, expr.else]) eachFeelText(p.expression, fn);
  else if (expr.kind === 'filter') for (const p of [expr.in, expr.match]) eachFeelText(p.expression, fn);
  else if (expr.kind === 'for' || expr.kind === 'some' || expr.kind === 'every') for (const p of [expr.in, expr.body]) eachFeelText(p.expression, fn);
  // A boxed conditional, filter or loop with a shape that is not known is kept as XML, and the engine evaluates it: its FEEL is in the <text> elements.
  else if (expr.kind === 'unsupported') eachXmlFeelText(expr.xml as XmlLike, fn);
}

/** Give a note a new text. The text is Markdown from then on. */
export function setNoteText(model: DmnModel, id: string, text: string): string | null {
  const note = findNode(model, id);
  if (!note || note.kind !== 'textAnnotation') return 'This note is not in the model.';
  note.text = text.replace(/\r\n?/g, '\n');
  note.textFormat = MARKDOWN;
  return null;
}

/** Rename a node. The name is also changed in the FEEL of the nodes that use it and in the test cases. */
export function renameNode(model: DmnModel, tests: TestsDoc | null, id: string, newName: string): string | null {
  const node = findNode(model, id);
  const name = newName.trim().replace(/\s+/g, ' ');
  if (!node || !name) return 'The name cannot be empty.';
  if (isImported(node)) return 'This element is imported. Rename it in its own model.';
  if (node.kind === 'textAnnotation') { node.text = newName.trim(); return null; }
  if (node.name === name) return null;
  if (model.drgElements.some(e => e.id !== id && e.name === name)) return `The name "${name}" is used already.`;
  const old = node.name;
  node.name = name;
  if ('variable' in node && node.variable) node.variable.name = name;
  if (node.kind === 'decision' && node.expression?.kind === 'decisionTable' && node.expression.outputs.length === 1 && (!node.expression.outputs[0].name || node.expression.outputs[0].name === old)) node.expression.outputs[0].name = name;
  if (old) {
    for (const el of model.drgElements) {
      // a BKM can call itself: its own text uses its name too
      const uses = el.id === id ? el.kind === 'bkm' : linksOf(model).some(l => l.source === id && l.target === el.id);
      if (uses) eachFeelText(exprOf(el), t => replaceName(t, old, name));
    }
    if (tests) for (const c of tests.cases) {
      for (const bag of [c.inputs, c.expect]) if (bag && old in bag) { bag[name] = bag[old]; delete bag[old]; }
    }
  }
  return null;
}

// ------------------------------------------------------------------ data types

export function findType(model: DmnModel, typeRef: string | undefined): ItemDefinition | undefined {
  if (!typeRef) return undefined;
  // a type of an imported model is written `importName.typeName`
  return model.itemDefinitions.find(d => d.name === typeRef) ?? findImportedType(model, typeRef);
}
/** Follow simple aliases (tRisk -> string) to the base built-in type name, or 'structure'. */
export function baseType(model: DmnModel, typeRef: string | undefined, depth = 0): string {
  if (!typeRef) return 'Any';
  const def = findType(model, typeRef);
  if (!def || depth > 8) return typeRef;
  if (def.components.length) return 'structure';
  return baseType(model, def.typeRef, depth + 1);
}
export function fieldsOf(model: DmnModel, typeRef: string | undefined, depth = 0): ItemDefinition[] {
  const def = findType(model, typeRef);
  if (!def || depth > 8) return [];
  if (def.components.length) return def.components;
  return def.typeRef ? fieldsOf(model, def.typeRef, depth + 1) : [];
}
/**
 * A number as it is written. A number that a JavaScript number does not keep exactly stays text, and the engine
 * reads the text as the exact number: more than 15 significant digits, a whole number beyond the safe range
 * (also one that ends in zeros, such as 10 to the power 60), or a number beyond the range of a binary number.
 * `Number()` would change it without a word (9007199254740993 becomes ...992).
 */
export function numberOrText(raw: string): number | string {
  const digits = raw.replace(/e.*$/i, '').replace(/[-.]/g, '').replace(/^0+/, '').replace(/0+$/, '');
  const n = Number(raw);
  const unsafeWhole = /^-?\d+$/.test(raw) && !Number.isSafeInteger(n);
  return digits.length > 15 || unsafeWhole || !Number.isFinite(n) ? raw : n;
}
/** The parts of a list of permitted values, as they are written. */
const allowedParts = (text: string) => text.match(/"(?:[^"\\]|\\.)*"|[^,]+/g)?.map(s => s.trim()).filter(Boolean) ?? [];
/**
 * The permitted values as FEEL literals, as the model writes them ("Low" with its quotes, 1234567890123456 without).
 * For a place that offers FEEL text: a long number that `allowedList` keeps as text is still a number here.
 */
export function allowedLiterals(model: DmnModel, typeRef: string | undefined, own?: string): string[] {
  const text = own ?? allowedText(model, typeRef);
  return text && allowedList(model, typeRef, own) ? allowedParts(text) : [];
}
/** The permitted values of a type as a plain list, when they are simple literals ("Low", "Medium" or 1, 2, 3). */
export function allowedList(model: DmnModel, typeRef: string | undefined, own?: string): unknown[] | null {
  const text = own ?? allowedText(model, typeRef);
  if (!text) return null;
  const parts = allowedParts(text);
  const numeric = baseType(model, typeRef) === 'number';
  const out: unknown[] = [];
  for (const p of parts) {
    if (/^".*"$/.test(p)) { try { out.push(JSON.parse(p)); } catch { return null; } }
    // A number with more digits than a JavaScript number keeps stays text: the engine reads it as the exact number.
    // Only for a number type: the engine reads a text as a number there. For a type without a base type (or Any)
    // a text stays a text in the engine, so the value must be a number.
    else if (/^-?\d+(\.\d+)?$/.test(p)) out.push(numeric ? numberOrText(p) : Number(p));
    else if (p === 'true' || p === 'false') out.push(p === 'true');
    else return null;
  }
  return out.length ? out : null;
}
function allowedText(model: DmnModel, typeRef: string | undefined, depth = 0): string | undefined {
  const def = findType(model, typeRef);
  if (!def || depth > 8) return undefined;
  return def.allowedValues?.text || def.typeConstraint?.text || allowedText(model, def.typeRef, depth + 1);
}
export const typeNames = (model: DmnModel) => [...BUILTIN_TYPES, ...model.itemDefinitions.map(d => d.name), ...importedTypeNames(model)];

// ------------------------------------------------------------------ names in scope (for completion and checks)

export interface ScopeName {
  /** Full text to type, for example `Applicant.creditScore`. */
  name: string;
  kind: 'input' | 'decision' | 'function' | 'parameter' | 'field' | 'entry';
  typeRef?: string;
  /** Path of the value in the test case inputs, for example ['Applicant', 'creditScore']. */
  path?: string[];
  params?: string[];
  /** For a name with no declared type: the FEEL text of its value (an entry of a context). */
  valueText?: string;
  /** For a name with no declared type: the FEEL text of the list that it is one item of (the item of a loop). */
  itemOf?: string;
}

function addWithFields(model: DmnModel, out: ScopeName[], name: string, kind: ScopeName['kind'], typeRef: string | undefined, path: string[], depth = 0) {
  out.push({ name, kind, typeRef, path });
  if (depth > 3) return;
  for (const f of fieldsOf(model, typeRef)) addWithFields(model, out, `${name}.${f.name}`, 'field', f.typeRef ?? (f.components.length ? undefined : 'Any'), [...path, f.name], depth + 1);
}

export function scopeFor(model: DmnModel, el: AnyNode | undefined): ScopeName[] {
  const out: ScopeName[] = [];
  if (!el || el.kind === 'textAnnotation') return out;
  const n = neighbours(model, el.id);
  for (const r of n.reads) addWithFields(model, out, r.name, r.kind === 'inputData' ? 'input' : 'decision', (r as any).variable?.typeRef, [r.name]);
  for (const k of n.calls) out.push({ name: k.name, kind: 'function', typeRef: (k as any).variable?.typeRef, params: k.kind === 'bkm' ? (k.encapsulatedLogic?.parameters ?? []).map(p => p.name) : [] });
  if (el.kind === 'bkm') for (const p of el.encapsulatedLogic?.parameters ?? []) addWithFields(model, out, p.name, 'parameter', p.typeRef, [p.name]);
  return out;
}
export const scopeNamesOnly = (scope: ScopeName[]) => scope.filter(s => s.kind !== 'field').map(s => s.name);

/** The type of an input expression such as `Applicant.age`, when the scope knows it. */
export function typeOfExpression(scope: ScopeName[], text: string): string | undefined {
  return scope.find(s => s.name === text.trim())?.typeRef;
}

// ------------------------------------------------------------------ decision tables

export function newTable(model: DmnModel, el: AnyNode): DecisionTable {
  const scope = scopeFor(model, el).filter(s => s.kind !== 'function');
  const first = scope.find(s => s.kind === 'field') ?? scope[0];
  const name = el.kind === 'textAnnotation' ? 'Result' : el.name;
  const t: DecisionTable = {
    kind: 'decisionTable', id: uid('table'), hitPolicy: 'UNIQUE',
    inputs: [{ id: uid('in'), expression: { kind: 'literal', text: first?.name ?? '', typeRef: first?.typeRef } }],
    outputs: [{ id: uid('out'), name, typeRef: (el as any).variable?.typeRef }],
    annotations: [{ name: 'Note' }],
    rules: [],
  };
  t.rules.push(newRule(t));
  return t;
}
export function newRule(t: DecisionTable): TableRule {
  return { id: uid('rule'), inputEntries: t.inputs.map(() => ({ id: uid('c'), text: '-' })), outputEntries: t.outputs.map(() => ({ id: uid('c'), text: '' })), annotationEntries: t.annotations.map(() => '') };
}
export function insertRule(t: DecisionTable, at: number, copyFrom?: number) {
  const rule = copyFrom === undefined ? newRule(t) : { ...structuredClone(t.rules[copyFrom]), id: uid('rule') };
  if (copyFrom !== undefined) for (const c of [...rule.inputEntries, ...rule.outputEntries]) c.id = uid('c');
  t.rules.splice(at, 0, rule);
}
export function moveItem<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return false;
  list.splice(to, 0, list.splice(from, 1)[0]);
  return true;
}
export type ColumnPart = 'input' | 'output' | 'annotation';
export function addColumn(t: DecisionTable, part: ColumnPart, at?: number) {
  if (part === 'input') {
    const i = at ?? t.inputs.length;
    t.inputs.splice(i, 0, { id: uid('in'), expression: { kind: 'literal', text: '' } });
    for (const r of t.rules) r.inputEntries.splice(i, 0, { id: uid('c'), text: '-' });
  } else if (part === 'output') {
    const i = at ?? t.outputs.length;
    if (t.outputs.length === 1 && !t.outputs[0].name) t.outputs[0].name = 'Output 1';
    t.outputs.splice(i, 0, { id: uid('out'), name: `Output ${t.outputs.length + 1}` });
    for (const r of t.rules) r.outputEntries.splice(i, 0, { id: uid('c'), text: '' });
  } else {
    const i = at ?? t.annotations.length;
    t.annotations.splice(i, 0, { name: t.annotations.length ? `Note ${t.annotations.length + 1}` : 'Note' });
    for (const r of t.rules) { while (r.annotationEntries.length < t.annotations.length - 1) r.annotationEntries.push(''); r.annotationEntries.splice(i, 0, ''); }
  }
}
export function removeColumn(t: DecisionTable, part: ColumnPart, i: number): string | null {
  if (part === 'output' && t.outputs.length === 1) return 'A decision table needs one output.';
  if (part === 'input') { t.inputs.splice(i, 1); for (const r of t.rules) r.inputEntries.splice(i, 1); }
  else if (part === 'output') { t.outputs.splice(i, 1); for (const r of t.rules) r.outputEntries.splice(i, 1); }
  else { t.annotations.splice(i, 1); for (const r of t.rules) r.annotationEntries.splice(i, 1); }
  return null;
}
export function moveColumn(t: DecisionTable, part: ColumnPart, from: number, to: number) {
  const head = part === 'input' ? t.inputs : part === 'output' ? t.outputs : t.annotations;
  if (!moveItem(head as unknown[], from, to)) return false;
  for (const r of t.rules) moveItem((part === 'input' ? r.inputEntries : part === 'output' ? r.outputEntries : r.annotationEntries) as unknown[], from, to);
  return true;
}

export function describeLogic(el: AnyNode): string {
  const e = exprOf(el);
  if (el.kind === 'inputData') return 'Input data';
  if (!e) return el.kind === 'decision' ? 'No logic yet' : KIND_LABEL[el.kind];
  if (e.kind === 'decisionTable') return `Decision table, ${e.rules.length} ${e.rules.length === 1 ? 'rule' : 'rules'}`;
  if (e.kind === 'literal') return 'FEEL expression';
  return e.kind === 'unsupported' ? `Boxed ${e.elementName}` : `Boxed ${e.kind}`;
}
export type { Artifact };
