/**
 * The small icon in a node of the Map and of the exported diagram. It says what is in the node:
 * - a decision and a business knowledge model: the kind of logic (a decision table, a FEEL expression, a context …);
 * - an input data: the kind of its data type (a number, a text, yes or no, a date, a structure, a list …);
 * - a knowledge source: a document.
 * The shape of the node still says the kind of the node, as DMN wants. The icons are our own drawings: 16 by 16,
 * lines only, so that the Map (Preact) and the export (SVG text) draw them from the same path data.
 */
import type { DmnModel } from './engine';
import { exprOf, findType, KIND_LABEL, type AnyNode } from './model-ops';
import { kindLabel } from './boxed';

/** The path data of each icon, in a box of 16 by 16. */
export const NODE_ICON_PATHS = {
  table: ['M2.5 3h11v10h-11z', 'M2.5 6.5h11', 'M6.5 6.5V13', 'M10 6.5V13'],
  feel: ['M11 2.8c-1.6-.6-3.2 0-3.5 1.6L6 11.6c-.3 1.6-1.9 2.2-3.5 1.6', 'M4.5 7h5.5', 'M10.5 9.5l3 3.5M13.5 9.5l-3 3.5'],
  context: ['M6 2.5c-1.6 0-2.2.7-2.2 2v1.8c0 .9-.4 1.4-1.3 1.7.9.3 1.3.8 1.3 1.7v1.8c0 1.3.6 2 2.2 2', 'M10 2.5c1.6 0 2.2.7 2.2 2v1.8c0 .9.4 1.4 1.3 1.7-.9.3-1.3.8-1.3 1.7v1.8c0 1.3-.6 2-2.2 2', 'M6.5 6h3M6.5 10h3'],
  list: ['M6 4h7.5M6 8h7.5M6 12h7.5', 'M2.5 4h.6M2.5 8h.6M2.5 12h.6'],
  relation: ['M2.5 3h11v10h-11z', 'M2.5 6.5h11M2.5 9.75h11', 'M8 3v10'],
  invocation: ['M1.5 8h6.5', 'M5.5 5.5 8 8l-2.5 2.5', 'M11 3.5c-1.1 1.2-1.6 2.7-1.6 4.5s.5 3.3 1.6 4.5', 'M13 3.5c1.1 1.2 1.6 2.7 1.6 4.5s-.5 3.3-1.6 4.5'],
  function: ['M5.5 3c-1.4 1.3-2 3-2 5s.6 3.7 2 5', 'M10.5 3c1.4 1.3 2 3 2 5s-.6 3.7-2 5', 'M6.8 6.2l2.4 3.6M9.2 6.2l-2.4 3.6'],
  conditional: ['M8 2.5V7', 'M8 7 4 11v2.5', 'M8 7l4 4v2.5', 'M2.5 12 4 13.5 5.5 12', 'M10.5 12l1.5 1.5 1.5-1.5'],
  filter: ['M2.5 3h11L9.3 8v4.6l-2.6 1.2V8z'],
  loop: ['M12.8 6.2A5 5 0 1 0 13 9.5', 'M13.2 2.8v3.6H9.6'],
  some: ['M4 3h8v10H4', 'M5 8h7'],
  every: ['M3.5 3 8 13l4.5-10', 'M5.3 7.2h5.4'],
  other: ['M2.5 2.5h11v11h-11z', 'M6.2 6.2a1.9 1.9 0 1 1 2.6 1.7c-.5.3-.8.7-.8 1.3', 'M8 11.3v.2'],
  empty: ['M2.5 2.5h2M6.5 2.5h3M11.5 2.5h2v2M13.5 6.5v3M13.5 11.5v2h-2M9.5 13.5h-3M4.5 13.5h-2v-2M2.5 9.5v-3M2.5 4.5v-2'],
  number: ['M6 2.5 4.5 13.5M11.5 2.5 10 13.5', 'M2.5 6h11M2 10h11'],
  text: ['M3 4.5V3h10v1.5', 'M8 3v10.5', 'M6 13.5h4'],
  boolean: ['M5 4.5h6a3.5 3.5 0 0 1 0 7H5a3.5 3.5 0 0 1 0-7z', 'M12.6 8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 0 1 3.8 0z'],
  date: ['M2.5 3.5h11v10h-11z', 'M2.5 6.5h11', 'M5.5 2v3M10.5 2v3', 'M5 9h1.2M7.4 9h1.2M9.8 9H11M5 11.3h1.2M7.4 11.3h1.2'],
  time: ['M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z', 'M8 4.5V8l2.5 1.5'],
  duration: ['M4 2h8M4 14h8', 'M4.8 2c0 3 3.2 3.6 3.2 6s-3.2 3-3.2 6', 'M11.2 2c0 3-3.2 3.6-3.2 6s3.2 3 3.2 6'],
  structure: ['M6 2.5c-1.6 0-2.2.7-2.2 2v1.8c0 .9-.4 1.4-1.3 1.7.9.3 1.3.8 1.3 1.7v1.8c0 1.3.6 2 2.2 2', 'M10 2.5c1.6 0 2.2.7 2.2 2v1.8c0 .9.4 1.4 1.3 1.7-.9.3-1.3.8-1.3 1.7v1.8c0 1.3-.6 2-2.2 2', 'M8 7.5v1'],
  any: ['M3 8h10', 'M9.5 4.5 13 8l-3.5 3.5'],
  document: ['M3.5 1.5h6l3 3v10h-9z', 'M9.5 1.5v3h3', 'M5.5 8h5M5.5 10.5h5M5.5 5.5h2'],
} as const;

export type NodeIconName = keyof typeof NODE_ICON_PATHS;

export interface NodeIcon {
  name: NodeIconName;
  /** What the icon says, for a tip and for a screen reader: "Decision table, 12 rules" or "Data type: number". */
  title: string;
}

const LOGIC_ICON: Record<string, NodeIconName> = {
  decisionTable: 'table', literal: 'feel', context: 'context', list: 'list', relation: 'relation', invocation: 'invocation',
  function: 'function', conditional: 'conditional', filter: 'filter', for: 'loop', some: 'some', every: 'every', unsupported: 'other',
};

const TYPE_ICON: Record<string, NodeIconName> = {
  number: 'number', string: 'text', boolean: 'boolean', date: 'date', time: 'time', 'date and time': 'date', dateTime: 'date',
  'days and time duration': 'duration', 'years and months duration': 'duration', dayTimeDuration: 'duration', yearMonthDuration: 'duration',
};

/** The kind of a data type: a built-in type, `structure`, `list`, or `Any` when the type is not known. Aliases are followed. */
export function typeIconOf(model: DmnModel, typeRef: string | undefined): { icon: NodeIconName; text: string } {
  let ref = typeRef?.trim();
  for (let depth = 0; ref && depth < 9; depth++) {
    // Own keys only: a type named "constructor" or "toString" is a type of the model, not a key of every object.
    if (Object.hasOwn(TYPE_ICON, ref)) return { icon: TYPE_ICON[ref], text: ref };
    const def = findType(model, ref);
    if (!def) break;
    if (def.isCollection) return { icon: 'list', text: 'a list' };
    if (def.components.length) return { icon: 'structure', text: 'a structure' };
    ref = def.typeRef?.trim();
  }
  return { icon: 'any', text: ref && ref !== 'Any' ? ref : 'any value' };
}

/** The icon of a node, or null when the node has none (a decision service and a note). */
export function nodeIcon(model: DmnModel, node: AnyNode): NodeIcon | null {
  if (node.kind === 'decision' || node.kind === 'bkm') {
    const e = exprOf(node);
    if (!e) return { name: 'empty', title: node.kind === 'decision' ? 'No logic yet' : 'No body yet' };
    const label = kindLabel(e);
    const title = e.kind === 'decisionTable' ? `${label}, ${e.rules.length} ${e.rules.length === 1 ? 'rule' : 'rules'}`
      : e.kind === 'literal' || e.kind === 'unsupported' ? label
      : `Boxed ${label.toLowerCase()}`;
    return { name: Object.hasOwn(LOGIC_ICON, e.kind) ? LOGIC_ICON[e.kind] : 'other', title };
  }
  if (node.kind === 'inputData') {
    const t = typeIconOf(model, node.variable.typeRef);
    return { name: t.icon, title: node.variable.typeRef ? `Data type: ${node.variable.typeRef}${t.text !== node.variable.typeRef ? ` (${t.text})` : ''}` : 'No data type: any value' };
  }
  if (node.kind === 'knowledgeSource') return { name: 'document', title: KIND_LABEL.knowledgeSource };
  return null;
}

/**
 * Where the icon goes in a node of this kind and size: the top left corner, or the middle of the left end of an
 * input. In an imported node the mark "imported" is on the top line, so the icon is a little lower.
 */
export function nodeIconPlace(kind: AnyNode['kind'], height: number, imported = false): { x: number; y: number; scale: number } {
  // an input is low and round at the ends: a smaller icon, so that the name keeps its room
  if (kind === 'inputData') return { x: 10, y: Math.round((height - 14) / 2), scale: 0.875 };
  const y = imported ? 11 : 7;
  return kind === 'bkm' ? { x: 10, y: y + 1, scale: 1 } : { x: 7, y, scale: 1 };
}

/** The SVG transform of the icon. */
export const nodeIconTransform = (at: { x: number; y: number; scale: number }) => `translate(${at.x} ${at.y})${at.scale === 1 ? '' : ` scale(${at.scale})`}`;

/** The room that the label keeps free at the left and at the right of a node with an icon. Without an icon: 12 and 12. */
export const LABEL_INSET = { left: 26, right: 10 };
