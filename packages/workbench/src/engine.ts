/**
 * The only door to the decision engine. Every engine call in the workbench goes through this file.
 *
 * `@dmn-workbench/engine` is the real engine (packages/engine). `build.mjs` can point this import at
 * `./engine-stub.ts` instead (`node build.mjs --engine=stub`: same signatures, rough results).
 */
import * as real from '@dmn-workbench/engine';
import type { DmnModel } from '../../engine/src/model';
import type { TableAnalysis } from '../../engine/src/api';

export {
  parseDmn,
  serializeDmn,
  createModel,
  validateModel,
  evaluateFeel,
  evaluateUnaryTests,
  toJson,
  BUILTIN_NAMES,
} from '@dmn-workbench/engine';

export type * from '../../engine/src/model';
export type * from '../../engine/src/api';
export type { XmlElement } from '../../engine/src/xml';

/** Any FEEL value. Show it with `formatValue`. Do not look inside it: a number is not always a JavaScript number. */
export type FeelValue = unknown;

// The stub engine does not have every function. Read the newer ones by name, so that both engines build.
const optional = real as unknown as Record<string, unknown>;
const pick = <T>(name: string): T | undefined => (typeof optional[name] === 'function' ? (optional[name] as T) : undefined);

// The editors check FEEL text while the user types. A name with spaces (a field such as "start date",
// a key of a context in another decision) is only read correctly when the check knows it. So the names
// of the model that is in use are kept here, and every check gets them.
let namesOfModel: string[] = [];
let namesFor: DmnModel | null = null;

/** Makes an engine for a model. The names of this model are then used by `checkFeel`. */
export function createEngine(model: DmnModel, options?: Parameters<typeof real.createEngine>[1]) {
  if (namesFor !== model) {
    const fn = pick<(m: DmnModel) => string[]>('modelNames');
    namesOfModel = fn ? fn(model) : [];
    namesFor = model;
  }
  return real.createEngine(model as never, options);
}

/**
 * Renames a name in FEEL text with the engine's parser, so that a name the text defines itself (a context key,
 * a loop variable) and a field of another value keep their meaning. Null when the text cannot be read.
 */
export function renameInFeel(text: string, from: string, to: string): string | null {
  const fn = pick<(t: string, f: string, to: string, o: { mode?: 'expression' | 'unaryTests'; names?: string[] }) => string | null>('renameInFeel');
  if (!fn) return null;
  const names = [...namesOfModel, from];
  return fn(text, from, to, { mode: 'expression', names }) ?? fn(text, from, to, { mode: 'unaryTests', names });
}

/** Checks the syntax of FEEL text, with the names of the current model and the names given. */
export function checkFeel(text: string, opts: { mode?: 'expression' | 'unaryTests'; names?: string[] } = {}) {
  return real.checkFeel(text, { ...opts, names: [...(opts.names ?? []), ...namesOfModel] });
}

/** The engine's text for a value, for example `"Medium"`, `1100.26` or `date("2026-01-01")`. */
export function formatValue(value: unknown): string {
  return real.formatValue(value as never);
}

/** The FEEL type name of a value: 'number', 'string', 'boolean', 'list', 'context', 'date', … */
export function typeOf(value: unknown): string {
  const fn = pick<(v: unknown) => string>('typeOf');
  if (fn) return fn(value);
  return value === null || value === undefined ? 'null' : Array.isArray(value) ? 'list' : typeof value === 'object' ? 'context' : typeof value;
}

/** Gap and overlap check of the decision table of a decision or BKM. */
export function analyzeTable(model: DmnModel, elementId: string): TableAnalysis {
  const fn = pick<(m: DmnModel, id: string) => TableAnalysis>('analyzeTable');
  if (!fn) return { status: 'unknown', summary: 'Cannot be checked', reason: 'This engine has no table check.', gaps: [], overlaps: [] };
  try {
    return fn(model, elementId);
  } catch (e) {
    return { status: 'unknown', summary: 'Cannot be checked', reason: 'The check stopped with an error: ' + String((e as Error)?.message ?? e), gaps: [], overlaps: [] };
  }
}

/** The engine as the wizard package takes it (validateWizard, mountWizard). The same module that the workbench uses. */
export const wizardEngine = real as unknown as import('../../wizard/src/types').EngineApi;
