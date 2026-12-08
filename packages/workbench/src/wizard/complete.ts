/**
 * Completion and help for the sidecar editor. Keys come from the format (schema.ts) by the place
 * of the cursor. Names come from the model where the format refers to it: decisions, input data,
 * fields, result values, and the question keys, actions and check IDs found in the FEEL text.
 * No editor code here.
 */
import YAML from 'yaml';
import type { DmnModel } from '../engine';
import { fieldsOfInput, inputIsList, modelFacts, resultValues } from './facts';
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
  const stepInputs = () => { const list = getIn(data, ['steps', path[1], 'inputs']); return Array.isArray(list) ? list.filter((n): n is string => typeof n === 'string') : null; };
  /** The fields of the step: on a step with "inputs", each key starts with the name of the input. */
  const stepFields = () => {
    const several = stepInputs();
    if (!several) return fieldsOfInput(model, stepInput());
    // an input without fields has the one field "value": its key is the name of the input
    return several.flatMap(name => fieldsOfInput(model, name).map(f => ({ ...f, path: f.whole ? name : `${name}.${f.path}` })));
  };
  switch (ref) {
    case 'decision': return facts.decisions;
    case 'input': {
      if (path[0] !== 'steps') return facts.inputs;
      const used = new Set((Array.isArray(getIn(data, ['steps'])) ? (getIn(data, ['steps']) as unknown[]) : []).flatMap((s, i) => (i !== path[1] && isObj(s) && !Array.isArray(s.only) ? [s.input, ...(Array.isArray(s.inputs) ? s.inputs : [])] : [])));
      // the other names in the "inputs" of this step
      const list = path[2] === 'inputs' ? getIn(data, ['steps', path[1], 'inputs']) : undefined;
      if (Array.isArray(list)) list.forEach((n, k) => { if (k !== path[3]) used.add(n); });
      const wanted = inputsFor(model, decision()).map(i => i.name).filter(n => !used.has(n));
      return wanted.length ? wanted : facts.inputs;
    }
    case 'field': {
      // "only" takes the fields of the first level of the input
      if (path[2] === 'only') {
        if (inputIsList(model, stepInput())) return [];
        const fields = fieldsOfInput(model, stepInput());
        // a field is on one step: not the ones in "only" of this step or of another step of the same input
        const taken = new Set<unknown>();
        const steps = getIn(data, ['steps']);
        if (Array.isArray(steps)) steps.forEach((st, i) => {
          if (isObj(st) && st.input === stepInput() && Array.isArray(st.only)) st.only.forEach((n, k) => { if (i !== path[1] || k !== path[3]) taken.add(n); });
        });
        return fields.filter(f => !fields.some(g => g.group && f.path.startsWith(`${g.path}.`)) && !taken.has(f.path)).map(f => f.path);
      }
      // a section takes fields of the first level of the step, each in one section
      if (path[2] === 'blocks') {
        const firstLevel = (fields: ReturnType<typeof fieldsOfInput>) => fields.filter(f => !fields.some(g => g.group && f.path.startsWith(`${g.path}.`)));
        const several = stepInputs();
        const only = getIn(data, ['steps', path[1], 'only']);
        // a list (also a list of records) is one whole value: `value`, or the name of the input on a page with "inputs"
        const names = several
          ? several.flatMap(name => (inputIsList(model, name) ? [name] : firstLevel(fieldsOfInput(model, name)).map(f => (f.whole ? name : `${name}.${f.path}`))))
          : inputIsList(model, stepInput())
            ? ['value']
            : firstLevel(fieldsOfInput(model, stepInput())).map(f => f.path).filter(n => !Array.isArray(only) || only.includes(n));
        const taken = new Set<unknown>();
        const blocks = getIn(data, ['steps', path[1], 'blocks']);
        if (Array.isArray(blocks)) blocks.forEach((b, j) => { if (isObj(b) && Array.isArray(b.fields)) b.fields.forEach((n, k) => { if (j !== path[3] || k !== path[5]) taken.add(n); }); });
        return names.filter(n => !taken.has(n));
      }
      return stepFields().map(f => f.path);
    }
    case 'allowedValue': return stepFields().find(f => f.path === path[3])?.allowed ?? [];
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
        if (node.notWith?.some(k => have.has(k))) continue;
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
