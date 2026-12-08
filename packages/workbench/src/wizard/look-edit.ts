/**
 * The Look tab of the Wizard view: read a value of the sidecar, and set or remove one in the sidecar text.
 * Most keys are in `look`; the tab also writes `navigation.style`, `navigation.progress`, `language` and the
 * Print button (`print` in `export.explicitActions`). A value that is the default is removed, so that the
 * sidecar stays short. Comments and the other keys stay as they are.
 */
import YAML, { isMap, isScalar, isSeq } from 'yaml';
import { applySidecarOperations } from './sidecar-edit';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const parsed = (text: string) => YAML.parseDocument(text, { uniqueKeys: false, merge: false });
/** Write the document as `applySidecarOperations` does: one-line maps keep their style. */
const written = (doc: YAML.Document, text: string) => {
  const padded = (text.match(/\{ \S/g)?.length ?? 0) > (text.match(/\{[^\s}]/g)?.length ?? 0);
  return doc.toString({ lineWidth: 0, flowCollectionPadding: padded });
};

/**
 * A key that is new at the top of the sidecar gets an empty line before it, when the other keys at the top have
 * one. Then a key that the tab takes out and puts back gives the same text.
 */
function spaced(doc: YAML.Document, key: string): void {
  if (!isMap(doc.contents)) return;
  const pairs = doc.contents.items;
  const index = pairs.findIndex((p) => (isScalar(p.key) ? p.key.value : p.key) === key);
  if (index < 1 || !pairs.slice(1).some((p, i) => i + 1 !== index && isScalar(p.key) && p.key.spaceBefore)) return;
  // a key that the library made is a plain string: it becomes a node, which can have the empty line
  const node = isScalar(pairs[index].key) ? pairs[index].key : doc.createNode(key);
  node.spaceBefore = true;
  pairs[index].key = node;
}

/** The value at `<path>` of parsed sidecar data, from the top of the sidecar, or undefined. */
export function keyValue(data: unknown, path: string[]): unknown {
  let v: unknown = data;
  for (const key of path) {
    if (!isObj(v) || !Object.prototype.hasOwnProperty.call(v, key)) return undefined;
    v = v[key];
  }
  return v;
}

/** The value at `look.<path>` of parsed sidecar data, or undefined. */
export const lookValue = (data: unknown, path: string[]): unknown => keyValue(data, ['look', ...path]);

/** Why the Look tab cannot change this sidecar text, or null when it can. */
export function lookProblem(text: string): string | null {
  const doc = parsed(text);
  if (doc.errors.length) return 'The sidecar text has an error. Correct it in the text first.';
  if (doc.contents !== null && !isMap(doc.contents)) return 'The sidecar text is not a map of keys. Correct it in the text first.';
  const empty = (node: unknown) => node === undefined || node === null || (isScalar(node) && node.value === null);
  for (const path of [['look'], ['look', 'theme'], ['navigation'], ['export']]) {
    const node = doc.getIn(path, true);
    if (!empty(node) && !isMap(node)) return `"${path.join('.')}" in the sidecar is not a map. Correct it in the text first.`;
  }
  const actions = doc.getIn(['export', 'explicitActions'], true);
  if (!empty(actions) && !isSeq(actions)) return '"export.explicitActions" in the sidecar is not a list. Correct it in the text first.';
  return null;
}

/**
 * Sets the key at `path` (from the top of the sidecar) to `value`, or removes it when `value` is undefined. A map
 * that is empty after a removal goes too, up to the key at the top.
 */
export function setKey(text: string, path: string[], value: unknown): string {
  if (value !== undefined) {
    const isNew = !parsed(text).has(path[0]);
    const next = applySidecarOperations(text, [{ op: 'set_sidecar', path, value }]);
    if (!isNew) return next;
    const doc = parsed(next);
    spaced(doc, path[0]);
    return written(doc, next);
  }
  if (!parsed(text).hasIn(path)) return text;
  text = applySidecarOperations(text, [{ op: 'remove_sidecar', path }]);
  for (let i = path.length - 1; i >= 1; i--) {
    const parent = parsed(text).getIn(path.slice(0, i), true);
    const empty = (isMap(parent) && parent.items.length === 0) || (isScalar(parent) && parent.value === null);
    if (!empty) break;
    text = applySidecarOperations(text, [{ op: 'remove_sidecar', path: path.slice(0, i) }]);
  }
  return text;
}

/** Sets `look.<path>` in the sidecar text to `value`, or removes it when `value` is undefined. */
export const setLook = (text: string, path: string[], value: unknown): string => setKey(text, ['look', ...path], value);

/** True when the result page has a Print button: `print` is in `export.explicitActions`. */
export function hasPrint(data: unknown): boolean {
  const list = keyValue(data, ['export', 'explicitActions']);
  return Array.isArray(list) && list.includes('print');
}

/**
 * Adds `print` to `export.explicitActions`, or takes it out. The list keeps its style (`[print, submit]` stays on
 * one line). When the list is empty after that and `export` has no other key, `export` goes.
 */
export function setPrint(text: string, on: boolean): string {
  const doc = parsed(text);
  if (doc.errors.length) throw new Error('The sidecar is not valid YAML.');
  if (doc.contents === null) doc.contents = doc.createNode({}) as never;
  const list = doc.getIn(['export', 'explicitActions'], true);
  const isPrint = (item: unknown) => isScalar(item) && item.value === 'print';
  if (on) {
    if (isSeq(list)) {
      if (list.items.some(isPrint)) return text;
      list.items.push(doc.createNode('print'));
    } else {
      const seq = doc.createNode(['print']);
      seq.flow = true;
      const isNew = !doc.has('export');
      if (!isMap(doc.getIn(['export'], true))) doc.setIn(['export'], doc.createNode({}));
      doc.setIn(['export', 'explicitActions'], seq);
      if (isNew) spaced(doc, 'export');
    }
    return written(doc, text);
  }
  if (!isSeq(list) || !list.items.some(isPrint)) return text;
  list.items = list.items.filter((item) => !isPrint(item));
  const exp = doc.getIn(['export'], true);
  if (list.items.length === 0 && isMap(exp) && exp.items.length === 1) doc.deleteIn(['export']);
  return written(doc, text);
}
