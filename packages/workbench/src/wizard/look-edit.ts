/**
 * The key `look` of a sidecar, for the Look tab of the Wizard view: read a value, and set or remove one in
 * the sidecar text. A value that is the default is removed, so that the sidecar stays short. Comments and
 * the other keys stay as they are.
 */
import YAML, { isMap } from 'yaml';
import { applySidecarOperations } from './sidecar-edit';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The value at `look.<path>` of parsed sidecar data, or undefined. */
export function lookValue(data: unknown, path: string[]): unknown {
  let v: unknown = isObj(data) ? data.look : undefined;
  for (const key of path) {
    if (!isObj(v) || !Object.prototype.hasOwnProperty.call(v, key)) return undefined;
    v = v[key];
  }
  return v;
}

/** Why the Look tab cannot change this sidecar text, or null when it can. */
export function lookProblem(text: string): string | null {
  const doc = YAML.parseDocument(text, { uniqueKeys: false, merge: false });
  if (doc.errors.length) return 'The sidecar text has an error. Correct it in the text first.';
  if (doc.contents !== null && !isMap(doc.contents)) return 'The sidecar text is not a map of keys. Correct it in the text first.';
  const look = doc.getIn(['look'], true);
  if (look !== undefined && look !== null && !isMap(look) && !(YAML.isScalar(look) && look.value === null)) return '"look" in the sidecar is not a map. Correct it in the text first.';
  const theme = doc.getIn(['look', 'theme'], true);
  if (theme !== undefined && theme !== null && !isMap(theme) && !(YAML.isScalar(theme) && theme.value === null)) return '"look.theme" in the sidecar is not a map. Correct it in the text first.';
  return null;
}

/**
 * Sets `look.<path>` in the sidecar text to `value`, or removes it when `value` is undefined. A map that is
 * empty after a removal goes too, up to `look` itself.
 */
export function setLook(text: string, path: string[], value: unknown): string {
  const full = ['look', ...path];
  if (value !== undefined) return applySidecarOperations(text, [{ op: 'set_sidecar', path: full, value }]);
  const parsed = () => YAML.parseDocument(text, { uniqueKeys: false, merge: false });
  if (!parsed().hasIn(full)) return text;
  text = applySidecarOperations(text, [{ op: 'remove_sidecar', path: full }]);
  for (let i = full.length - 1; i >= 1; i--) {
    const parent = parsed().getIn(full.slice(0, i), true);
    const empty = (isMap(parent) && parent.items.length === 0) || (YAML.isScalar(parent) && parent.value === null);
    if (!empty) break;
    text = applySidecarOperations(text, [{ op: 'remove_sidecar', path: full.slice(0, i) }]);
  }
  return text;
}
