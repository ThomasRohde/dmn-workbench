/**
 * Completion and help for the sidecar editor. Keys come from the format (schema.ts) by the place
 * of the cursor. Names come from the model where the format refers to it: decisions, input data,
 * fields, result values, and the question keys, actions and check IDs found in the FEEL text.
 * No editor code here.
 */
import YAML from 'yaml';
import type { DmnModel } from '../engine';
import { fieldsOfInput, modelFacts, resultValues } from './facts';
import { LABEL_KEYS, REF_WORDS, nodeAt, schemaFor, type KeyNode, type Ref, type SidecarPath } from './schema';
import { inputsFor, sentence, yamlText } from './starter';
import { contextAt, pathAt, pathText } from './yaml-context';

export interface Suggestion {
  label: string;
  /** Short text at the right of the list, for example "decision name". */
  detail?: string;
  /** The help text of the key. */
  info?: string;
  /** The text that goes into the editor. */
  insert: string;
  kind: 'key' | 'value' | 'name';
}
export interface Suggestions { from: number; options: Suggestion[] }

/** The sidecar as plain data, also when the text has errors. */
export function looseData(text: string): unknown {
  try { return YAML.parseDocument(text, { uniqueKeys: false, merge: false }).toJS(); } catch { return null; }
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function getIn(data: unknown, path: SidecarPath): unknown {
  let v = data;
  for (const p of path) {
    if (typeof p === 'number' && Array.isArray(v)) v = v[p];
    else if (typeof p === 'string' && isObj(v) && Object.prototype.hasOwnProperty.call(v, p)) v = v[p];
    else return undefined;
  }
  return v;
}

/** The names that a place in the sidecar can take from the model. */
export function namesFor(ref: Ref, path: SidecarPath, data: unknown, model: DmnModel): string[] {
  const facts = modelFacts(model);
  const decision = () => { const d = getIn(data, ['model', 'decision']); return typeof d === 'string' && facts.decisions.includes(d) ? d : facts.topDecision; };
  const stepInput = () => { const i = getIn(data, ['steps', path[1], 'input']); return typeof i === 'string' ? i : ''; };
  switch (ref) {
    case 'decision': return facts.decisions;
    case 'input': {
      if (path[0] !== 'steps') return facts.inputs;
      const used = new Set((Array.isArray(getIn(data, ['steps'])) ? (getIn(data, ['steps']) as unknown[]) : []).map((s, i) => (i !== path[1] && isObj(s) ? s.input : undefined)));
      const wanted = inputsFor(model, decision()).map(i => i.name).filter(n => !used.has(n));
      return wanted.length ? wanted : facts.inputs;
    }
    case 'field': return fieldsOfInput(model, stepInput()).map(f => f.path);
    case 'allowedValue': return fieldsOfInput(model, stepInput()).find(f => f.path === path[3])?.allowed ?? [];
    case 'resultValue': return resultValues(model, decision());
    case 'questionKey': return facts.questionKeys;
    case 'action': return facts.actions;
    case 'gate': return [...new Set([...facts.gateIds, ...Object.keys(isObj(getIn(data, ['gateLabels'])) ? (getIn(data, ['gateLabels']) as object) : {})])];
    case 'candidateKind': return [];
    case 'label': return LABEL_KEYS;
  }
}

function keyInsert(name: string, node: KeyNode, column: number, flow: boolean): string {
  const key = yamlText(name);
  if (flow) return `${key}: `;
  const pad = ' '.repeat(column + 2);
  if (node.item) return node.item.values ? `${key}: [` : `${key}:\n${pad}- `;
  if (node.keys || node.each) return node.kind === 'any' ? `${key}: ` : `${key}:\n${pad}`;
  return `${key}: `;
}

/** What can be typed at a position of the sidecar text. */
export function suggestionsAt(text: string, pos: number, model: DmnModel): Suggestions | null {
  const ctx = contextAt(text, pos);
  if (!ctx) return null;
  const schema = schemaFor(text);
  const data = looseData(text);
  const options: Suggestion[] = [];
  const typed = ctx.prefix.trim().toLowerCase();

  const values = (node: KeyNode | undefined, path: SidecarPath) => {
    if (!node) return;
    const used = typeof path[path.length - 1] === 'number' && Array.isArray(getIn(data, path.slice(0, -1))) ? new Set((getIn(data, path.slice(0, -1)) as unknown[]).map(String)) : new Set<string>();
    for (const v of node.values ?? []) if (!used.has(v) || v.toLowerCase() === typed) options.push({ label: v, insert: v, kind: 'value', info: node.doc });
    if (node.ref) for (const n of namesFor(node.ref, path, data, model)) options.push({ label: n, insert: yamlText(n), kind: 'name', detail: `${REF_WORDS[node.ref]} in the model`, info: node.doc });
  };

  if (ctx.kind === 'value') values(nodeAt(schema, ctx.path), ctx.path);
  else {
    const container = nodeAt(schema, ctx.path);
    if (!container) return null;
    if (!container.keys && !container.each) values(container, ctx.path); // an entry of a plain list
    else {
      const here = getIn(data, ctx.path);
      const have = new Set(isObj(here) ? Object.keys(here) : []);
      // the key that is being typed is in the data already when the line reads as "key: value"
      for (const [name, node] of Object.entries(container.keys ?? {})) {
        if (have.has(name) && name.toLowerCase() !== typed) continue;
        options.push({ label: name, insert: keyInsert(name, node, ctx.column, ctx.flow), kind: 'key', detail: node.required ? 'needed' : shape(node), info: node.doc });
      }
      if (container.each && container.eachRef) {
        for (const name of namesFor(container.eachRef, ctx.path, data, model)) {
          if (have.has(name) && name.toLowerCase() !== typed) continue;
          const insert = container.eachRef === 'field' && !ctx.flow ? `${yamlText(name)}: {label: ${yamlText(sentence(name.split('.').pop()!))}}` : keyInsert(name, container.each, ctx.column, ctx.flow);
          options.push({ label: name, insert, kind: 'name', detail: container.eachRef === 'label' ? REF_WORDS.label : `${REF_WORDS[container.eachRef]} in the model`, info: container.each.doc });
        }
      }
    }
  }
  return options.length ? { from: ctx.from + (ctx.prefix.length - ctx.prefix.trimStart().length), options } : null;
}

const a = (words: string) => (/^[aeiou]/i.test(words) ? 'an ' : 'a ') + words;
const shape = (node: KeyNode) => (node.item ? 'list' : node.keys || node.each ? 'map' : node.values && node.values.length <= 4 ? node.values.join(' | ') : node.ref ? REF_WORDS[node.ref] : undefined);

export interface KeyHelp {
  /** For example `steps[0].fields.age.widget`. */
  path: string;
  key: string;
  doc: string;
  values?: string[];
  /** The key or the value is a name from the model. */
  ref?: string;
  required?: boolean;
}

/** The help for the key under a position, or null when the format does not know the place. */
export function helpAt(text: string, pos: number): KeyHelp | null {
  const path = pathAt(text, pos);
  if (!path || !path.length) return null;
  const schema = schemaFor(text);
  // a list position has the help of its list
  let at = path;
  while (at.length && typeof at[at.length - 1] === 'number') at = at.slice(0, -1);
  const node = nodeAt(schema, at);
  if (!node) return null;
  const parent = nodeAt(schema, at.slice(0, -1));
  const last = at[at.length - 1];
  const free = typeof last === 'string' && !!parent && !(parent.keys && Object.prototype.hasOwnProperty.call(parent.keys, last)) && !!parent.each;
  return {
    path: pathText(path), key: String(last), doc: node.doc,
    ...(node.values ? { values: node.values } : {}),
    ...(free && parent?.eachRef ? { ref: `This key is ${a(REF_WORDS[parent.eachRef])}${parent.eachRef === 'label' ? '' : ' from the model'}.` } : node.ref ? { ref: `The value is ${a(REF_WORDS[node.ref])} from the model.` } : {}),
    ...(node.required ? { required: true } : {}),
  };
}
