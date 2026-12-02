/**
 * Reads a sidecar from YAML text and checks it.
 *
 * The YAML is read with a safe loader: plain data only, no custom tags, no anchors or aliases,
 * no duplicate keys, and every map key must be a text. The `yaml` package is needed here only.
 * The compiled HTML file embeds the checked sidecar as JSON and does not load this module.
 */
import { LineCounter, isAlias, isMap, isScalar, isSeq, parseDocument } from 'yaml';
import type { EngineApi, Problem, Sidecar, WizardMode } from './types';
import { checkSidecarAgainstModel, validateSidecarShape, type ModelSource, type Positions } from './validate';

export interface LoadedSidecar {
  /** The sidecar. Present only when there is no error. */
  sidecar?: Sidecar;
  mode: WizardMode;
  /** Errors and warnings, in file order where the place is known. */
  problems: Problem[];
  /** The parsed data, also when it has errors (for tools that want to show it). */
  data?: unknown;
  /** Place of each path in the YAML text. */
  positions: Positions;
}

export const hasErrors = (problems: Problem[]) => problems.some((p) => p.severity === 'error');

/** Reads YAML text into plain data. Reports syntax errors, duplicate keys, non-text keys, aliases and tags. */
export function parseSidecarYaml(text: string): { data?: unknown; problems: Problem[]; positions: Positions } {
  const problems: Problem[] = [];
  const positions: Positions = new Map();
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { uniqueKeys: true, lineCounter, prettyErrors: false, merge: false, version: '1.2', schema: 'core' });
  const at = (offset: number | undefined) => {
    if (offset === undefined) return {};
    const p = lineCounter.linePos(offset);
    return { line: p.line, column: p.col };
  };
  for (const e of doc.errors) {
    const duplicate = e.code === 'DUPLICATE_KEY';
    problems.push({
      severity: 'error',
      path: '',
      message: duplicate ? `A key is used twice in the same map. ${e.message} Remove or rename one of them.` : `The YAML cannot be read: ${e.message}`,
      ...at(e.pos?.[0]),
    });
  }
  for (const w of doc.warnings) problems.push({ severity: 'error', path: '', message: `The YAML uses something that is not allowed: ${w.message}`, ...at(w.pos?.[0]) });
  if (problems.length) return { problems, positions };

  const convert = (node: unknown, path: string): unknown => {
    const range = (node as { range?: [number, number, number] } | null)?.range;
    if (range && !positions.has(path)) positions.set(path, at(range[0]) as { line: number; column: number });
    const tag = (node as { tag?: string } | null)?.tag;
    if (tag && !tag.startsWith('tag:yaml.org,2002:')) {
      problems.push({ severity: 'error', path, message: `The tag "${tag}" is not allowed. Use plain values only.`, ...at(range?.[0]) });
    }
    if ((node as { anchor?: string } | null)?.anchor || isAlias(node)) {
      problems.push({ severity: 'error', path, message: 'Anchors and aliases (& and *) are not allowed. Write the value out in each place.', ...at(range?.[0]) });
      return null;
    }
    if (isMap(node)) {
      const out: Record<string, unknown> = {};
      for (const pair of node.items) {
        const k = pair.key;
        const keyPos = at((k as { range?: [number, number, number] } | null)?.range?.[0]);
        if (!isScalar(k) || typeof k.value !== 'string') {
          const shown = isScalar(k) ? String(k.source ?? k.value) : 'a list or map';
          problems.push({ severity: 'error', path, message: `The key ${shown} is not a text. Put it in quotes, for example '${isScalar(k) ? String(k.source ?? k.value) : 'key'}'.`, ...keyPos });
          continue;
        }
        const childPath = path ? `${path}.${k.value}` : k.value;
        if (keyPos.line) positions.set(childPath, keyPos as { line: number; column: number });
        const value = convert(pair.value, childPath);
        // defineProperty: a key such as __proto__ becomes a normal own key and cannot change the prototype.
        Object.defineProperty(out, k.value, { value, enumerable: true, writable: true, configurable: true });
      }
      return out;
    }
    if (isSeq(node)) return node.items.map((item, i) => convert(item, `${path}[${i}]`));
    if (isScalar(node)) {
      const v = node.value;
      if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      problems.push({ severity: 'error', path, message: `The value ${String(node.source ?? v)} cannot be used. Use text, a number, true, false, a list or a map.`, ...at(range?.[0]) });
      return null;
    }
    return null; // an empty value
  };
  const data = convert(doc.contents, '');
  return { data, problems, positions };
}

/** Reads and checks the shape of a sidecar. Does not look at the DMN model (see `validateWizard`). */
export function loadSidecar(yamlText: string): LoadedSidecar {
  const parsed = parseSidecarYaml(yamlText);
  if (hasErrors(parsed.problems)) return { mode: 'form', problems: parsed.problems, positions: parsed.positions };
  const shape = validateSidecarShape(parsed.data, parsed.positions);
  const problems = sortProblems([...parsed.problems, ...shape.problems]);
  return { sidecar: hasErrors(problems) ? undefined : (parsed.data as Sidecar), mode: shape.mode, problems, data: parsed.data, positions: parsed.positions };
}

export interface ValidateInput extends ModelSource {
  /** The YAML text of the sidecar. Leave out for a form wizard without a sidecar. */
  sidecarText?: string;
}

export interface ValidatedWizard {
  ok: boolean;
  mode: WizardMode;
  /** Present when `ok` is true (null for a form wizard without a sidecar). */
  sidecar?: Sidecar | null;
  problems: Problem[];
}

/** The full check: YAML, shape, and the sidecar against the DMN model (with a probe of the first question). */
export function validateWizard(input: ValidateInput, engine: EngineApi): ValidatedWizard {
  let sidecar: Sidecar | null = null;
  let problems: Problem[] = [];
  let positions: Positions | undefined;
  let mode: WizardMode = 'form';
  if (input.sidecarText !== undefined) {
    const loaded = loadSidecar(input.sidecarText);
    problems = loaded.problems;
    mode = loaded.mode;
    positions = loaded.positions;
    if (!loaded.sidecar) return { ok: false, mode, problems };
    sidecar = loaded.sidecar;
  }
  problems = sortProblems([...problems, ...checkSidecarAgainstModel(sidecar, input, engine, positions)]);
  const ok = !hasErrors(problems);
  return { ok, mode, problems, ...(ok ? { sidecar } : {}) };
}

function sortProblems(problems: Problem[]): Problem[] {
  return problems
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (a.p.line ?? 1e9) - (b.p.line ?? 1e9) || (a.p.column ?? 0) - (b.p.column ?? 0) || a.i - b.i)
    .map((x) => x.p);
}

/** One line for each problem, for a terminal or a log. */
export function formatProblems(problems: Problem[], fileName = 'sidecar'): string {
  return problems
    .map((p) => `${fileName}${p.line ? `:${p.line}:${p.column}` : ''}  ${p.severity}  ${p.path ? `${p.path}: ` : ''}${p.message}`)
    .join('\n');
}
