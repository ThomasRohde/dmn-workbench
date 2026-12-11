/**
 * The file `<name>.service.yaml` next to a model (since 1.19): what a build exports from the model, so that a build
 * on the command line or in CI repeats the choice that the author made in the Workbench. All keys are optional, and
 * options of the command line win. No Node: the Workbench reads and writes the file too.
 *
 *   service: SCA check          # the decision service to offer
 *   version: 2.3.0              # the version of the model: in the identity of each target, apm.yml, package.json
 *   targets:
 *     apm: { name: psd2-sca, description: The SCA check of PSD2 }
 *     js: { name: "@team/psd2-sca" }
 */
import YAML from 'yaml';
import type { Problem } from '../types';

export interface ServiceFile {
  /** The path of the file, for the messages. */
  path: string;
  /** The decision service to offer. */
  service?: string;
  /** The version of the model: it goes into the identity of each target, into apm.yml and into package.json. */
  version?: string;
  /** The settings of each target, by target name: `apm: { name, description }`, `js: { name, description }`, `batch: { name }`, `python: { name }`. */
  targets?: Record<string, Record<string, string>>;
}

/** The settings of each target in the service file. A target that is not here takes none. */
export const SERVICE_TARGET_KEYS: Readonly<Record<string, readonly string[]>> = { apm: ['name', 'description'], js: ['name', 'description'], batch: ['name'], python: ['name'] };
/** SemVer 2.0: three numbers with no leading zero, and an optional pre-release and build part. */
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Reads and checks the text of a service file. A fault in the form is an error (a build must not guess what to
 * export); a key that a build does not know is a warning. The problems have the path `service.yaml` or
 * `service.yaml/<key>`, and their messages start with the path of the file.
 */
export function parseServiceFile(text: string, path: string): { file?: ServiceFile; problems: Problem[] } {
  const problems: Problem[] = [];
  const at = (key?: string) => (key ? `service.yaml/${key}` : 'service.yaml');
  const error = (message: string, key?: string) => ({ problems: [...problems, { severity: 'error' as const, path: at(key), message: `${path}: ${message}` }] });
  const warn = (message: string, key?: string) => problems.push({ severity: 'warning', path: at(key), message: `${path}: ${message}` });
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e) { return error(`not valid YAML (${String((e as Error).message).split('\n')[0]}).`); }
  if (raw === null || raw === undefined) return { file: { path }, problems };
  if (!isMap(raw)) return error('must be a YAML map with "service", "version" and "targets".');
  const file: ServiceFile = { path };
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'service') {
      if (typeof value !== 'string' || !value.trim()) return error('"service" must be the name of a decision service of the model.', key);
      file.service = value.trim();
    } else if (key === 'version') {
      // `version: 1.0` is the number 1 in YAML: say how to write it
      if (typeof value !== 'string' || !SEMVER.test(value.trim()))
        return error(`"version" must be a semantic version such as 2.3.0 (three numbers with no leading zero)${typeof value === 'number' ? ', in quotes' : ''}, not ${JSON.stringify(value)}.`, key);
      file.version = value.trim();
    } else if (key === 'targets') {
      if (value === null) continue;
      if (!isMap(value)) return error('"targets" must be a map of target names, for example "apm: { name: price-check }".', key);
      file.targets = {};
      for (const [target, settings] of Object.entries(value)) {
        const keys = SERVICE_TARGET_KEYS[target];
        if (!keys) { warn(`the target "${target}" takes no settings in this file. A build does not use them.`, `targets.${target}`); continue; }
        if (settings === null) continue;
        if (!isMap(settings)) return error(`"targets.${target}" must be a map, for example "${target}: { ${keys[0]}: … }".`, `targets.${target}`);
        const kept: Record<string, string> = {};
        for (const [k, v] of Object.entries(settings)) {
          if (!keys.includes(k)) { warn(`"targets.${target}.${k}" is not a setting of the target "${target}" (it takes ${keys.map((x) => `"${x}"`).join(' and ')}). A build does not use it.`, `targets.${target}.${k}`); continue; }
          if (typeof v !== 'string' || !v.trim()) return error(`"targets.${target}.${k}" must be text.`, `targets.${target}.${k}`);
          kept[k] = v.trim();
        }
        file.targets[target] = kept;
      }
    } else warn(`"${key}" is not a key of a service file ("service", "version" and "targets" are). A build does not use it.`, key);
  }
  return { file, problems };
}

/**
 * The text of a service file with these values. The text that is there keeps its comments and its other keys; a
 * value `undefined` removes its key. With no text, a new file with a comment line at the top.
 */
export function serviceFileText(values: { service?: string; version?: string }, before?: string | null): string {
  const doc = before?.trim() ? YAML.parseDocument(before) : new YAML.Document({});
  if (!YAML.isMap(doc.contents)) doc.contents = doc.createNode({}) as never;
  if (!before?.trim()) doc.commentBefore = ' What a build exports from the model. Options of the command line win.\n See https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/targets.md';
  for (const key of ['service', 'version'] as const) {
    const value = values[key]?.trim();
    if (value) doc.set(key, value);
    else doc.delete(key);
  }
  return doc.toString();
}
