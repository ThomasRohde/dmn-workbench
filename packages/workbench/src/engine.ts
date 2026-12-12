/**
 * The only door to the decision engine. Every engine call in the workbench goes through this file.
 *
 * `@dmn-workbench/engine` is the real engine (packages/engine). `build.mjs` can point this import at
 * `./engine-stub.ts` instead (`node build.mjs --engine=stub`: same signatures, rough results).
 *
 * Imported models: the loaded models are kept in `imports/registry`, and every call that takes
 * `{ imports }` gets them from there (`createEngine`, `validateModel`, `analyzeTable`, `modelNames`).
 */
import * as real from '@dmn-workbench/engine';
import type { DmnModel, Issue } from '../../engine/src/model';
import type { TableAnalysis, TableLimits, EngineInput, ResolvedImports, AsyncImportLoader, ParseDmnResult } from '../../engine/src/api';
import { importedModels, importsVersion, dmnImports, importFor } from './imports/registry';

export {
  createModel,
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

/**
 * Reads the `now` text of a test file into the clock of the engine (since 1.17.5), with the rule of
 * `dmn test`: a time zone offset is needed, a date alone is 00:00 UTC. `undefined` with the stub engine.
 */
export function parseClock(text: string): { now?: Date; nowOffset?: number; error?: string } | undefined {
  const read = pick<(t: string) => { now?: Date; nowOffset?: number; error?: string }>('parseClock');
  return read ? read(text) : undefined;
}

/** The imported models go to every engine call that takes them. */
const withImports = () => ({ imports: importedModels() });

// ------------------------------------------------------------------ files
// On the Map, an imported element has the id `namespace#id`. In the file, the shape of an imported element is
// written as the standard asks: `dmnElementRef="prefix:id"`, with `xmlns:prefix="namespace"` on the root element.

/** Reads DMN XML. The shapes of imported elements get the id `namespace#id`. */
export function parseDmn(xml: string): ParseDmnResult {
  const result = real.parseDmn(xml) as ParseDmnResult;
  const model = result.model;
  if (model) {
    const namespaces = new Set(dmnImports(model).map(i => i.namespace));
    for (const d of model.diagrams) for (const shape of d.shapes) {
      const at = shape.dmnElementRef.indexOf(':');
      if (at <= 0 || shape.dmnElementRef.includes('#')) continue;
      const uri = model.namespaces?.[shape.dmnElementRef.slice(0, at)];
      if (uri && namespaces.has(uri)) shape.dmnElementRef = uri + '#' + shape.dmnElementRef.slice(at + 1);
    }
  }
  return result;
}

const RESERVED_PREFIXES = new Set(['xml', 'xmlns', 'dmndi', 'dc', 'di', 'feel', 'dmn']);
/** Writes DMN 1.6 XML. The shapes of imported elements are written with a namespace prefix. */
export function serializeDmn(model: DmnModel): string {
  return real.serializeDmn(forFile(model) as never);
}

/**
 * Writes the model into the text of its file: only what is different changes (see `serializeDmnInPlace` of the
 * engine). `keepDiagram`: the user did not touch the diagram, so the diagram of the file stays as it is.
 */
export function serializeDmnInPlace(model: DmnModel, original: string, keepDiagram: boolean): string {
  const fn = pick<(m: DmnModel, text: string, o: { keepDiagram: boolean }) => string>('serializeDmnInPlace');
  return fn ? fn(forFile(model), original, { keepDiagram }) : serializeDmn(model);
}

/** The model as the file has it: the shapes of imported elements have a namespace prefix. */
function forFile(model: DmnModel): DmnModel {
  if (!model.diagrams.some(d => d.shapes.some(s => s.dmnElementRef.includes('#')))) return model;
  const namespaces: Record<string, string> = { ...(model.namespaces ?? {}) };
  const prefixOf = (uri: string): string => {
    const have = Object.keys(namespaces).find(k => namespaces[k] === uri);
    if (have) return have;
    const name = dmnImports(model).find(i => i.namespace === uri)?.name ?? '';
    let base = name.trim().replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^[^A-Za-z_]+/, '');
    if (!base || RESERVED_PREFIXES.has(base.toLowerCase())) base = 'included';
    let prefix = base;
    for (let n = 1; prefix in namespaces; n++) prefix = base + n;
    namespaces[prefix] = uri;
    return prefix;
  };
  const diagrams = model.diagrams.map(d => ({
    ...d,
    shapes: d.shapes.map(s => {
      const at = s.dmnElementRef.lastIndexOf('#');
      return at < 0 ? s : { ...s, dmnElementRef: prefixOf(s.dmnElementRef.slice(0, at)) + ':' + s.dmnElementRef.slice(at + 1) };
    }),
  }));
  return { ...model, namespaces, diagrams } as DmnModel;
}

// ------------------------------------------------------------------ the engine

/** Checks a model. The imported models are given to the engine. */
export function validateModel(model: DmnModel): Issue[] {
  return real.validateModel(model as never, withImports() as never) as Issue[];
}

/** The imports of a model that are DMN models. */
export const listImports = dmnImports;

/** Loads the models that a model imports, and the models that those import. `load` gives the file of one import. */
export async function resolveImports(model: DmnModel, load: AsyncImportLoader): Promise<ResolvedImports> {
  const fn = pick<(m: DmnModel, l: AsyncImportLoader) => Promise<ResolvedImports>>('resolveImportsAsync');
  if (!fn) return { imports: {}, issues: [] };
  return fn(model, load);
}

// The editors check FEEL text while the user types. A name with spaces (a field such as "start date",
// a key of a context in another decision) is only read correctly when the check knows it. So the names
// of the model that is in use are kept here, and every check gets them.
let namesOfModel: string[] = [];
let namesFor: DmnModel | null = null;
let namesVersion = -1;

/** Makes an engine for a model. The names of this model are then used by `checkFeel`. */
export function createEngine(model: DmnModel, options?: Parameters<typeof real.createEngine>[1]) {
  if (namesFor !== model || namesVersion !== importsVersion()) {
    const fn = pick<(m: DmnModel, o?: unknown) => string[]>('modelNames');
    try { namesOfModel = fn ? fn(model, withImports()) : []; } catch { namesOfModel = []; }
    namesFor = model;
    namesVersion = importsVersion();
  }
  return real.createEngine(model as never, { ...withImports(), ...options } as never);
}

const inputsCache = new WeakMap<DmnModel, { version: number; inputs: EngineInput[] }>();
/**
 * The inputs that a test case can give a value: every input data of the model, and the inputs of imported
 * models that a decision of the model needs. An imported input has its qualified name (`rates.Customer`),
 * and its type is written so that the type helpers find it (`rates.tCustomer`).
 */
export function inputsFor(model: DmnModel): EngineInput[] {
  const known = inputsCache.get(model);
  if (known && known.version === importsVersion()) return known.inputs;
  const local = model.drgElements.filter(e => e.kind === 'inputData') as EngineInput[];
  let inputs = local;
  try {
    const all = real.createEngine(model as never, withImports() as never).inputsOf() as EngineInput[];
    const imported = all.filter(i => i.modelNamespace !== undefined && i.modelNamespace !== model.namespace);
    inputs = [...local, ...imported.filter(i => !local.some(l => l.name === i.name))];
  } catch { /* a model that the engine cannot load still shows its own inputs */ }
  inputsCache.set(model, { version: importsVersion(), inputs });
  return inputs;
}

/**
 * Renames a name in FEEL text with the engine's parser, so that a name the text defines itself (a context key,
 * a loop variable) and a field of another value keep their meaning. Null when the text cannot be read.
 */
export function renameInFeel(text: string, from: string, to: string, moreNames: string[] = []): string | null {
  const fn = pick<(t: string, f: string, to: string, o: { mode?: 'expression' | 'unaryTests'; names?: string[] }) => string | null>('renameInFeel');
  if (!fn) return null;
  const names = [...namesOfModel, ...moreNames, from];
  return fn(text, from, to, { mode: 'expression', names }) ?? fn(text, from, to, { mode: 'unaryTests', names });
}

/** What the rename of a field must know about the types of the model. */
export interface FieldTypes<T> { ofName(name: string): T | undefined; field(type: T, name: string): T | undefined; has?(type: T, name: string): boolean; isName?(name: string): boolean; resultOf?(name: string): T | undefined; isOwner(type: T): boolean }
/**
 * Renames a field of a type in FEEL text, where the value has the type of the field's owner.
 * `unsure` counts the uses that stay because the type of the value is not known. Null when the text cannot be read.
 */
export function renameFieldInFeel<T>(text: string, from: string, to: string, types: FieldTypes<T>, input?: T, item?: { type: T | undefined }, inside?: Map<string, T | undefined>): { text: string; unsure: number; type?: T } | null {
  const fn = pick<(t: string, f: string, to: string, types: FieldTypes<T>, o: { mode?: 'expression' | 'unaryTests'; names?: string[]; input?: T; item?: { type: T | undefined }; inside?: Map<string, T | undefined> }) => { text: string; unsure: number; type?: T } | null>('renameFieldInFeel');
  if (!fn) return null;
  const names = [...namesOfModel, from];
  return fn(text, from, to, types, { mode: 'expression', names, input, item, inside }) ?? fn(text, from, to, types, { mode: 'unaryTests', names, input, item, inside });
}

/** One expression as an XML tree, as it is written to the file. Undefined with the stub engine. */
export function expressionElement(e: real.Expression): real.XmlElement | undefined {
  return pick<(e: real.Expression) => real.XmlElement>('expressionElement')?.(e);
}

/** Checks the syntax of FEEL text, with the names of the current model and the names given. */
export function checkFeel(text: string, opts: { mode?: 'expression' | 'unaryTests'; names?: string[] } = {}) {
  return real.checkFeel(text, { ...opts, names: [...(opts.names ?? []), ...namesOfModel] });
}

// ------------------------------------------------------------------ static types
// The engine reads the type of each part of a FEEL text from the types of the model. Where the types surely do not
// fit, it gives a warning. A warning never stops anything.

interface TypesOfModel {
  warnings(): Issue[];
  feel(text: string, opts?: unknown): { type: unknown; warnings: Issue[]; at(pos: number): { type: { kind: string }; span: { start: number; end: number } } | undefined };
}
const typesCache = new WeakMap<DmnModel, { version: number; types: TypesOfModel | null }>();
function typesOf(model: DmnModel): TypesOfModel | null {
  const known = typesCache.get(model);
  if (known && known.version === importsVersion()) return known.types;
  let types: TypesOfModel | null = null;
  try { types = pick<(m: DmnModel, o: unknown) => TypesOfModel>('modelTypes')?.(model, withImports()) ?? null; } catch { /* a model that the engine cannot load has no types */ }
  typesCache.set(model, { version: importsVersion(), types });
  return types;
}

/** The places in a model where the types surely do not fit. Each is a warning with the code `TYPE`. */
let importedIssues: { version: number; list: Issue[] } | null = null;
/**
 * The problems that the loaded imported models have themselves: the check and the type warnings of each
 * model, as if it was open. Each problem has the namespace of its model, the name of the import (when the open
 * model imports it directly) and the id of the element as the open model writes it (`namespace#id`).
 */
export function importedModelIssues(model: DmnModel): Issue[] {
  if (!importedIssues || importedIssues.version !== importsVersion()) {
    const list: Issue[] = [];
    for (const [namespace, imported] of Object.entries(importedModels())) {
      let own: Issue[] = [];
      try { own = real.validateModel(imported as never, withImports() as never) as Issue[]; } catch { continue; }
      try { own = [...own, ...(pick<(m: DmnModel, o: unknown) => TypesOfModel>('modelTypes')?.(imported, withImports())?.warnings() ?? [])]; } catch { /* no type warnings for this model */ }
      for (const i of own) {
        // a problem of a model that this one imports: that model says it itself. A problem with the load of an
        // import: the check of the open model says it already.
        if ((i.modelNamespace !== undefined && i.modelNamespace !== namespace) || i.code.startsWith('IMPORT_')) continue;
        list.push({ ...i, modelNamespace: namespace, elementId: i.elementId && !i.elementId.includes('#') ? `${namespace}#${i.elementId}` : i.elementId });
      }
    }
    importedIssues = { version: importsVersion(), list };
  }
  return importedIssues.list.filter(i => i.modelNamespace !== model.namespace).map(i => ({ ...i, importName: importFor(model, i.modelNamespace!)?.name.trim() ?? '' }));
}

export function typeWarnings(model: DmnModel): Issue[] {
  // read new each time: this runs with every check of the model, and the editors then use the same reader
  typesCache.delete(model);
  try { return typesOf(model)?.warnings() ?? []; } catch { return []; }
}

/**
 * Gives, for the name of an element, the name of the model type that its value has, when the logic says it for
 * sure: also for a decision with no declared type (`Applicants[age > 18]` gives items of the type of the list).
 * A list of values of a type counts as the type, and so does the result of a function.
 */
export function valueTypeNames(model: DmnModel): (element: string) => string | undefined {
  let types: TypesOfModel | null = null;
  try { types = pick<(m: DmnModel, o: unknown) => TypesOfModel>('modelTypes')?.(model, withImports()) ?? null; } catch { /* no types */ }
  return element => {
    if (!types) return undefined;
    try {
      let t = types.feel(element, { names: [{ name: element, element: true }] }).type as { kind: string; of?: unknown; result?: unknown; name?: string } | undefined;
      for (let i = 0; t && i < 6 && (t.kind === 'list' || t.kind === 'function'); i++) t = (t.kind === 'list' ? t.of : t.result) as typeof t;
      const name = t?.kind === 'context' ? t.name : undefined;
      // The name of a type says nothing about its model. When an imported model has a type with the same name,
      // the value can be of that type: then the type is not known here.
      if (name && Object.values(importedModels()).some(m => m.itemDefinitions.some(d => d.name === name))) return undefined;
      return name;
    } catch { return undefined; }
  };
}

/** A name for the types of a text: an element of the model (its type comes from the model), or a name with a type of its own. */
export interface TypedName { name: string; typeRef?: string; element?: boolean; valueText?: string; itemOf?: string }
export interface TextTypes {
  warnings: Issue[];
  /** The type of the whole text, as words. */
  type: string;
  /** The fields that can come after a dot. */
  fields: { name: string; type: string }[];
  /** The type of the smallest part of the text around a position. Undefined where the type is not known. */
  at(pos: number): { type: string; from: number; to: number } | undefined;
}
/** The types of one FEEL text, with the model that is in use. Null when the engine has no types (the stub engine). */
export function feelTypes(text: string, o: { mode?: 'expression' | 'unaryTests'; names?: TypedName[]; inputText?: string } = {}): TextTypes | null {
  const types = namesFor && typesOf(namesFor);
  const say = pick<(t: unknown) => string>('typeText');
  const fieldsOf = pick<(t: unknown) => { name: string; type: unknown }[]>('fieldsOfType');
  if (!types || !say || !fieldsOf) return null;
  try {
    const r = types.feel(text, o);
    return {
      warnings: r.warnings,
      type: say(r.type),
      fields: fieldsOf(r.type).map(f => ({ name: f.name, type: say(f.type) })),
      at: pos => { const hit = r.at(pos); return hit && hit.type.kind !== 'any' ? { type: say(hit.type), from: hit.span.start, to: hit.span.end } : undefined; },
    };
  } catch { return null; }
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
  const fn = pick<(m: DmnModel, id: string, o?: unknown) => TableAnalysis>('analyzeTable');
  if (!fn) return { status: 'unknown', summary: 'Cannot be checked', reason: 'This engine has no table check.', gaps: [], overlaps: [] };
  try {
    return fn(model, elementId, withImports());
  } catch (e) {
    return { status: 'unknown', summary: 'Cannot be checked', reason: 'The check stopped with an error: ' + String((e as Error)?.message ?? e), gaps: [], overlaps: [] };
  }
}

/** The number limits of the input columns of a decision table, for the review of a change. `undefined` with the stub engine. */
export function tableLimits(model: DmnModel, elementId: string): TableLimits | undefined {
  const fn = pick<(m: DmnModel, id: string, o?: unknown) => TableLimits | undefined>('tableLimits');
  try {
    return fn?.(model, elementId, withImports());
  } catch {
    return undefined;
  }
}

/** The engine as the wizard package takes it (validateWizard, mountWizard). The same module that the workbench uses. */
export const wizardEngine = real as unknown as import('../../wizard/src/types').EngineApi;
