/**
 * Changes of the sidecar text that are not typed by the user:
 *   - a rename in the model (decision, input data, type field) changes the names in the sidecar,
 *   - the agent proposes small operations (set a value, remove a key),
 *   - a line diff shows a proposed sidecar next to the current one.
 * Renames change only the characters of the name, so comments and layout stay as they are.
 */
import YAML, { isMap, isScalar, isSeq, type Scalar, type YAMLMap } from 'yaml';
import { renameInFeel, type DmnModel } from '../engine';
import { inputsOf } from '../model-ops';
import { fieldsOfType } from './facts';
import { yamlText } from './starter';

export interface NameChanges {
  decisions: [from: string, to: string][];
  inputs: [from: string, to: string][];
  /** By the name of the input data element after the change: field paths that have a new name. */
  fields: { input: string; paths: [from: string, to: string][] }[];
  /**
   * By the name of the input data element after the change: all its field paths before the change (`names`), and
   * the paths of its lists of records (`lists`). They tell which names a condition can use alone, so that a field
   * name hides an input with the same name, and a field of a list item gets its new name in the item.
   */
  shapes?: { input: string; names: string[]; lists: string[] }[];
  /**
   * The name of an import that changed. Every name of a decision or an input that starts with it changes:
   * `rates.Customer` becomes `prices.Customer`, and so does `rates.inner.Customer` (an input of a model that
   * the imported model imports). A field path is not a qualified name, and it does not change.
   */
  prefixes?: [from: string, to: string][];
}

/** The renames between two versions of a model: elements by id, type fields by position. */
export function nameChanges(before: DmnModel, after: DmnModel): NameChanges | null {
  const out: NameChanges = { decisions: [], inputs: [], fields: [] };
  const old = new Map(before.drgElements.map(e => [e.id, e]));
  for (const el of after.drgElements) {
    const prev = old.get(el.id);
    if (!prev || prev.kind !== el.kind || prev.name === el.name) continue;
    if (el.kind === 'decision') out.decisions.push([prev.name, el.name]);
    if (el.kind === 'inputData') out.inputs.push([prev.name, el.name]);
  }
  if (before.itemDefinitions !== after.itemDefinitions) {
    const oldInputs = new Map(inputsOf(before).map(i => [i.id, i]));
    for (const input of inputsOf(after)) {
      const prev = oldInputs.get(input.id);
      if (!prev) continue;
      const a = fieldsOfType(before, prev.variable.typeRef), b = fieldsOfType(after, input.variable.typeRef);
      // a rename keeps the number and the kind of the fields; anything else is a change of structure
      if (a.length !== b.length || a.some((f, i) => f.group !== b[i].group)) continue;
      const paths = a.map((f, i) => [f.path, b[i].path] as [string, string]).filter(([x, y]) => x !== y);
      if (paths.length) out.fields.push({ input: input.name, paths });
    }
  }
  if (!out.decisions.length && !out.inputs.length && !out.fields.length) return null;
  const oldInputs = new Map(inputsOf(before).map(i => [i.id, i]));
  out.shapes = inputsOf(after).flatMap(input => {
    const prev = oldInputs.get(input.id);
    const facts = fieldsOfType(prev ? before : after, (prev ?? input).variable.typeRef).filter(f => !f.whole);
    return facts.length ? [{ input: input.name, names: facts.map(f => f.path), lists: facts.filter(f => f.list).map(f => f.path) }] : [];
  });
  return out;
}

interface Splice { start: number; end: number; text: string }

function rewrite(node: Scalar, source: string, value: string): Splice | null {
  if (!node.range) return null;
  const [start, end] = node.range;
  const raw = source.slice(start, end);
  const text = raw.startsWith('"') ? JSON.stringify(value) : raw.startsWith("'") ? `'${value.replace(/'/g, "''")}'` : yamlText(value);
  return { start, end, text };
}

/** The sidecar text with the names of a rename changed. The same text comes back when nothing refers to them. */
export function renameInSidecar(text: string, changes: NameChanges): string {
  let doc: YAML.Document.Parsed;
  try { doc = YAML.parseDocument(text, { uniqueKeys: false, merge: false }); } catch { return text; }
  const root = doc.contents;
  if (!isMap(root)) return text;
  const splices: Splice[] = [];
  const get = (map: unknown, key: string) => (isMap(map) ? map.items.find(p => isScalar(p.key) && p.key.value === key) : undefined);
  /** The new text of a name: by the list of renames, or (for a qualified name) by the new name of its import. */
  const renamed = (pairs: [string, string][], name: unknown, qualified: boolean): string | undefined => {
    if (typeof name !== 'string') return undefined;
    const exact = pairs.find(([from]) => from === name);
    if (exact) return exact[1];
    if (qualified) for (const [from, to] of changes.prefixes ?? []) if (from && to && name.startsWith(from + '.')) return to + name.slice(from.length);
    return undefined;
  };
  const value = (map: unknown, key: string, pairs: [string, string][]) => {
    const node = get(map, key)?.value;
    if (!isScalar(node) || typeof node.value !== 'string') return;
    const to = renamed(pairs, node.value, true);
    const s = to !== undefined && rewrite(node, text, to);
    if (s) splices.push(s);
  };
  const keys = (map: unknown, pairs: [string, string][], qualified = true) => {
    if (!isMap(map)) return;
    for (const p of (map as YAMLMap).items) {
      if (!isScalar(p.key) || typeof p.key.value !== 'string') continue;
      const to = renamed(pairs, p.key.value, qualified);
      const s = to !== undefined && rewrite(p.key as Scalar, text, to);
      if (s) splices.push(s);
    }
  };
  const model = get(root, 'model')?.value;
  for (const k of ['decision', 'intakeDecision', 'formalDecision']) value(model, k, changes.decisions);
  value(model, 'intakeInput', changes.inputs);
  const formalInputs = get(model, 'formalInputs')?.value;
  if (isSeq(formalInputs)) for (const item of formalInputs.items) {
    if (!isScalar(item)) continue;
    const to = renamed(changes.inputs, item.value, true);
    const s = to !== undefined && rewrite(item, text, to);
    if (s) splices.push(s);
  }
  keys(get(get(root, 'results')?.value, 'decisions')?.value, changes.decisions);
  /** Renames a list item (a scalar) with the name that `to` gives. */
  const items = (seq: unknown, to: (name: string) => string | undefined) => {
    if (!isSeq(seq)) return;
    for (const item of seq.items) {
      if (!isScalar(item) || typeof item.value !== 'string') continue;
      const name = to(item.value);
      const s = name !== undefined && name !== item.value && rewrite(item, text, name);
      if (s) splices.push(s);
    }
  };
  /** The fields in the sections of a step ("blocks"). */
  const sectionFields = (step: unknown, to: (name: string) => string | undefined) => {
    const blocks = get(step, 'blocks')?.value;
    if (isSeq(blocks)) for (const b of blocks.items) items(get(b, 'fields')?.value, to);
  };
  /**
   * The names that a condition can use alone, old name to new name: the fields of the input, and, for a field in a
   * list of records (`at`, its path in the input), the fields of each item that holds it. The nearest wins, as in
   * the wizard. A section (no `at`) and the input itself (`at` is empty) see the fields of the input or none.
   */
  const localNames = (input: string | undefined, at: string | undefined): Map<string, string> => {
    const out = new Map<string, string>();
    if (input === undefined || at === '') return out;
    const entry = changes.fields.find(f => f.input === input);
    const shape = changes.shapes?.find(f => f.input === input);
    const to = new Map(entry?.paths ?? []);
    const lists = (shape?.lists ?? []).filter(l => at !== undefined && at.startsWith(`${l}.`)).sort((x, y) => x.length - y.length);
    for (const scope of ['', ...lists]) {
      const prefix = scope ? `${scope}.` : '';
      for (const path of shape?.names ?? entry?.paths.map(([from]) => from) ?? []) {
        const name = path.startsWith(prefix) ? path.slice(prefix.length) : '';
        if (!name || name.includes('.')) continue;
        const now = to.get(path);
        out.set(name, now === undefined ? name : now.slice(now.lastIndexOf('.') + 1));
      }
    }
    return out;
  };
  /**
   * A showIf is FEEL: a new name of an input or an import, and of a field that the condition can use alone (see
   * `localNames`), changes there. A path such as `Applicant.income` keeps its field name; the check then reports it.
   */
  const condition = (map: unknown, input: string | undefined, at: string | undefined) => {
    const node = get(map, 'showIf')?.value;
    if (!isScalar(node) || typeof node.value !== 'string') return;
    let feel = node.value;
    const local = localNames(input, at);
    // a field name hides an input or an import with the same name
    const outer = [...changes.inputs, ...(changes.prefixes ?? [])].filter(([from]) => !local.has(from));
    const pairs = [...outer, ...[...local].filter(([from, to]) => from !== to)];
    // the old and the new names, so that a name with spaces is read as one name before and after its rename
    const known = [...pairs.flat(), ...local.keys()];
    for (const [from, to] of pairs) feel = (from && to && from !== to ? renameInFeel(feel, from, to, known) : null) ?? feel;
    const s = feel !== node.value && rewrite(node, text, feel);
    if (s) splices.push(s);
  };
  const steps = get(root, 'steps')?.value;
  if (isSeq(steps)) for (const step of steps.items) {
    // the conditions of the blocks of the step: on a step with one input, its fields are names too
    const stepInput = get(step, 'input')?.value;
    // the name of an input after the change
    const nowName = (input: string) => renamed(changes.inputs, input, true) ?? input;
    const stepNow = isScalar(stepInput) ? nowName(String(stepInput.value)) : undefined;
    const blockList = get(step, 'blocks')?.value;
    if (isSeq(blockList)) for (const b of blockList.items) condition(b, stepNow, undefined);
    // the conditions of the fields
    const fieldMap = get(step, 'fields')?.value;
    const list0 = get(step, 'inputs')?.value;
    const stepNames = isSeq(list0) ? list0.items.filter(isScalar).map(i => i.value).filter((v): v is string => typeof v === 'string') : null;
    if (isMap(fieldMap)) for (const p of (fieldMap as YAMLMap).items) {
      if (!isScalar(p.key) || typeof p.key.value !== 'string') continue;
      const key = p.key.value;
      const owner = stepNames ? stepNames.filter(n => key === n || key.startsWith(`${n}.`)).sort((x, y) => y.length - x.length)[0] : isScalar(stepInput) ? String(stepInput.value) : undefined;
      // the path of the field in its input: the key of a step with one input, else the key after the input name
      const at = owner === undefined ? undefined : stepNames ? key.slice(owner.length + 1) : key === 'value' ? '' : key;
      condition(p.value, owner === undefined ? undefined : nowName(owner), at);
    }
    const inputNode = get(step, 'input')?.value;
    const was = isScalar(inputNode) ? String(inputNode.value) : '';
    value(step, 'input', changes.inputs);
    const now = renamed(changes.inputs, was, true) ?? was;
    const fieldChanges = changes.fields.find(f => f.input === now);
    if (fieldChanges) {
      keys(get(step, 'fields')?.value, fieldChanges.paths, false);
      // "only" and the sections name fields of the first level of the input
      const field = (name: string) => renamed(fieldChanges.paths, name, false);
      items(get(step, 'only')?.value, field);
      sectionFields(step, field);
    }
    // A step with "inputs": the names in the list, and the field keys, which start with the name of the input.
    const list = get(step, 'inputs')?.value;
    if (isSeq(list)) {
      const names = list.items.filter(isScalar).map(i => i.value).filter((v): v is string => typeof v === 'string');
      items(list, name => renamed(changes.inputs, name, true));
      /** The new name of a key that starts with the name of an input of the step. */
      const prefixed = (key: string): string | undefined => {
        const owner = names.filter(n => key === n || key.startsWith(`${n}.`)).sort((x, y) => y.length - x.length)[0];
        if (!owner) return undefined;
        const input = renamed(changes.inputs, owner, true) ?? owner;
        const rest = key.slice(owner.length + 1);
        const path = rest ? renamed(changes.fields.find(f => f.input === input)?.paths ?? [], rest, false) ?? rest : '';
        return path ? `${input}.${path}` : input;
      };
      const fields = get(step, 'fields')?.value;
      if (isMap(fields)) for (const p of (fields as YAMLMap).items) {
        if (!isScalar(p.key) || typeof p.key.value !== 'string') continue;
        const to = prefixed(p.key.value);
        const s = to !== undefined && to !== p.key.value && rewrite(p.key as Scalar, text, to);
        if (s) splices.push(s);
      }
      sectionFields(step, prefixed);
    }
  }
  if (!splices.length) return text;
  splices.sort((a, b) => b.start - a.start);
  let out = text;
  for (const s of splices) out = out.slice(0, s.start) + s.text + out.slice(s.end);
  return out;
}

// ------------------------------------------------------------------ operations from the agent

export interface SidecarOperation { op: string; path?: unknown; value?: unknown }

/** `steps[0].fields.age.label` or ['steps', 0, 'fields', 'age', 'label']. A text path follows existing keys first, so that a key with a dot in it is found. */
function resolvePath(doc: YAML.Document, path: unknown): (string | number)[] {
  if (Array.isArray(path)) {
    if (!path.length || path.some(p => typeof p !== 'string' && !(typeof p === 'number' && Number.isInteger(p) && p >= 0))) throw new Error('A sidecar path must be a list of keys and list positions, for example ["steps", 0, "title"].');
    return path as (string | number)[];
  }
  if (typeof path !== 'string' || !path.trim()) throw new Error('The sidecar operation needs "path", for example "presentation.title" or ["steps", 0, "fields", "monthly income", "label"].');
  const tokens: (string | number)[] = [];
  for (const part of path.split('.')) {
    const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part);
    if (!m) throw new Error(`The sidecar path "${path}" cannot be read.`);
    if (m[1]) tokens.push(m[1]);
    for (const n of m[2].matchAll(/\[(\d+)\]/g)) tokens.push(Number(n[1]));
  }
  const out: (string | number)[] = [];
  let node: unknown = doc.contents;
  for (let i = 0; i < tokens.length;) {
    const t = tokens[i];
    if (typeof t === 'number') { out.push(t); node = isSeq(node) ? node.items[t] : undefined; i++; continue; }
    // the longest run of text tokens that is a key of this map
    let taken = 1;
    if (isMap(node)) {
      let run = 1;
      while (i + run < tokens.length && typeof tokens[i + run] === 'string') run++;
      for (let n = run; n > 1; n--) if (node.has(tokens.slice(i, i + n).join('.'))) { taken = n; break; }
    }
    const key = tokens.slice(i, i + taken).join('.');
    out.push(key);
    node = isMap(node) ? node.get(key, true) : undefined;
    i += taken;
  }
  return out;
}

/** Apply `set_sidecar` and `remove_sidecar` operations to a sidecar text. Comments stay. */
export function applySidecarOperations(text: string | null, ops: SidecarOperation[]): string {
  const doc = YAML.parseDocument(text ?? '', { uniqueKeys: false, merge: false });
  if (doc.errors.length) throw new Error('The sidecar is not valid YAML, so operations cannot change it. Send the full new text in "sidecar". ' + doc.errors[0].message.split('\n')[0]);
  if (doc.contents === null) doc.contents = doc.createNode({}) as never;
  for (const op of ops) {
    // a field that the operation does not know is refused, as for an operation on the model
    const allowed = op.op === 'set_sidecar' ? ['op', 'path', 'value'] : ['op', 'path'];
    const unknown = Object.keys(op).filter(k => !allowed.includes(k));
    if ((op.op === 'set_sidecar' || op.op === 'remove_sidecar') && unknown.length)
      throw new Error(`${op.op} does not know the field${unknown.length > 1 ? 's' : ''} ${unknown.map(k => `"${k}"`).join(', ')}. Its fields are: ${allowed.slice(1).join(', ')}. Nothing was changed.`);
    const path = resolvePath(doc, op.path);
    if (op.op === 'set_sidecar') {
      if (op.value === undefined) throw new Error('set_sidecar needs "value".');
      // make the maps and lists on the way
      for (let i = 1; i < path.length; i++) {
        const parent = path.slice(0, i);
        if (!doc.hasIn(parent) || doc.getIn(parent) === null) doc.setIn(parent, doc.createNode(typeof path[i] === 'number' ? [] : {}));
      }
      doc.setIn(path, doc.createNode(op.value));
    } else if (op.op === 'remove_sidecar') {
      if (!doc.hasIn(path)) throw new Error(`The sidecar has no "${path.join('.')}".`);
      doc.deleteIn(path);
    } else throw new Error(`The sidecar operation "${op.op}" is not known. Use set_sidecar or remove_sidecar.`);
  }
  // keep the style of one-line maps: {a: 1} or { a: 1 }
  const padded = (text?.match(/\{ \S/g)?.length ?? 0) > (text?.match(/\{[^\s}]/g)?.length ?? 0);
  return doc.toString({ lineWidth: 0, flowCollectionPadding: padded });
}
export const isSidecarOperation = (op: { op: string }) => op.op === 'set_sidecar' || op.op === 'remove_sidecar';

// ------------------------------------------------------------------ line diff

export interface DiffLine { kind: 'same' | 'add' | 'remove'; text: string; oldLine?: number; newLine?: number }

/** A line-by-line diff of two texts (longest common subsequence). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before === '' ? [] : before.replace(/\n$/, '').split('\n'), b = after === '' ? [] : after.replace(/\n$/, '').split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const out: DiffLine[] = [];
  for (let i = 0; i < start; i++) out.push({ kind: 'same', text: a[i], oldLine: i + 1, newLine: i + 1 });
  const x = a.slice(start, endA), y = b.slice(start, endB);
  if (x.length * y.length > 4_000_000) {
    x.forEach((text, i) => out.push({ kind: 'remove', text, oldLine: start + i + 1 }));
    y.forEach((text, i) => out.push({ kind: 'add', text, newLine: start + i + 1 }));
  } else {
    const w = y.length + 1;
    const table = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) table[i * w + j] = x[i] === y[j] ? table[(i + 1) * w + j + 1] + 1 : Math.max(table[(i + 1) * w + j], table[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { out.push({ kind: 'same', text: x[i], oldLine: start + i + 1, newLine: start + j + 1 }); i++; j++; }
      else if (j < y.length && (i === x.length || table[i * w + j + 1] > table[(i + 1) * w + j])) { out.push({ kind: 'add', text: y[j], newLine: start + j + 1 }); j++; }
      else { out.push({ kind: 'remove', text: x[i], oldLine: start + i + 1 }); i++; }
    }
  }
  for (let i = endA; i < a.length; i++) out.push({ kind: 'same', text: a[i], oldLine: i + 1, newLine: endB + (i - endA) + 1 });
  return out;
}
export function diffCounts(lines: DiffLine[]) {
  return { added: lines.filter(l => l.kind === 'add').length, removed: lines.filter(l => l.kind === 'remove').length };
}
