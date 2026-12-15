/**
 * The decision engine: evaluates the decisions of a model for a set of input values.
 * It walks the decision requirements graph, evaluates decision tables, FEEL expressions,
 * BKMs and the other boxed expressions, and says why each result came out.
 */
import type {
  BusinessKnowledgeModel,
  Decision,
  DecisionService,
  DecisionTable,
  DmnImport,
  DmnModel,
  DrgElement,
  Expression,
  FunctionDefinition,
  InputData,
  Issue,
  ItemDefinition,
  TableOutput,
} from './model';
import type { DecisionResult, EngineInput, EngineOptions, EvaluationResult, FoundType, InputValues, InvocationTrace, TableTrace } from './api';
import { describeImport, importIssue, isDmnImport } from './imports';
import { Compiled, FeelMode, NameSet, compile, safely, warningToIssue } from './feel';
import { Runtime, Scope, Warning, evaluate, evaluateTests } from './feel/interp';
import { findUnknownNames } from './feel/names';
import { Num, isNum, numAdd, parseNum } from './feel/decimal';
import { parseDmn } from './dmn-read';
import { boxedParts } from './model';
import { DMN16 } from './dmn-write';
import { XmlElement, el, isElement, writeXml } from './xml';
import { normalizeName, type Node as FeelNode } from './feel/parser';
import {
  FeelContext,
  FeelDate,
  FeelDateTime,
  FeelDTDuration,
  FeelFunction,
  FeelTime,
  FeelValue,
  FeelYMDuration,
  feelCompare,
  feelEquals,
  formatValue,
  fromJson,
  isContext,
  parseDate,
  parseDateTime,
  parseDuration,
  parseTime,
  toJson,
  typeOf,
} from './feel/values';

type Where = Pick<Issue, 'elementId' | 'elementName' | 'cell' | 'importName' | 'modelNamespace'>;
/** A DRG element together with the engine of the model it belongs to (the main model or an imported model). */
type Ref<T extends DrgElement = DrgElement> = { unit: EngineImpl; e: T };
const own = (o: unknown, key: string): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, key);
type StampedWarning = Warning & { where?: Where; source?: string };

/** A date where a date and time is asked for becomes midnight in UTC on that date (the DMN standard says so). */
function dateAsDateTime(value: FeelValue, typeRef: string): FeelValue {
  return value instanceof FeelDate && SIMPLE_TYPES[typeRef] === 'date and time' ? new FeelDateTime(value.year, value.month, value.day, 0, 0, 0, 0) : value;
}

// No prototype: a type of the model named `constructor` or `toString` is not a built-in type (1.23.1).
const SIMPLE_TYPES: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
  number: 'number',
  string: 'string',
  boolean: 'boolean',
  date: 'date',
  time: 'time',
  'date and time': 'date and time',
  dateTime: 'date and time',
  'days and time duration': 'days and time duration',
  dayTimeDuration: 'days and time duration',
  'years and months duration': 'years and months duration',
  yearMonthDuration: 'years and months duration',
  // the column types of Camunda Modeler (since 1.17.5): FEEL has one number type
  integer: 'number',
  long: 'number',
  double: 'number',
});

const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const ruleNumbers = (rules: number[]) => list(rules.map((r) => String(r + 1)));

export interface Engine {
  readonly model: DmnModel;
  /**
   * Evaluates decisions. `inputs` gives a value for each input data element, by name (or id).
   * `decisions` names the decisions to evaluate (name or id). Without it, all decisions are evaluated.
   */
  evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult;
  /** Checks the model without input values: syntax, links, names, table shape. */
  validate(): Issue[];
  /**
   * The input data elements that a decision needs, directly or through other decisions. Inputs of imported
   * models are included, with their qualified name (`rates.Customer`), so that a host can ask for them.
   */
  inputsOf(decision?: string): EngineInput[];
  /**
   * The names of the inputs that `inputs` gives no value, and that a decision needs (the given decisions, or
   * all). An input of an imported model has its qualified name. The engine reads such an input as null and
   * says nothing, so a host can warn with this.
   */
  missingInputs(inputs: InputValues, decisions?: string | string[]): string[];
  /**
   * The values that `inputs` gives, as the engine reads them (since 1.17.3). `values`: the value of each input
   * data element that has one, by its name in `inputsOf` (an input of an imported model by its qualified name),
   * also when it came by id, by namespace or nested under an import name. The values are as given, not converted
   * to their type. `unknown`: the keys of `inputs` that no input reads. `issues` (since 1.17.4): the problems of
   * the values, as `evaluate` reports them (a value that does not fit its type, a field that the type does not
   * have), each with the `elementId` of its input as `inputsOf` gives it. A host can report them also when it
   * does not evaluate, for example because an input is missing.
   */
  readInputs(inputs: InputValues): { values: Record<string, unknown>; unknown: string[]; issues: Issue[] };
  /**
   * Finds a type by the name that a `typeRef` has, also a type of an imported model (`rates.tCustomer`).
   * `importName` says in which model the `typeRef` is written ('' or nothing: the main model).
   */
  findType(typeRef: string, importName?: string): FoundType | undefined;
  /** Problems with the imports: a model that was not supplied, a wrong namespace, a loop, a name clash. */
  readonly importIssues: Issue[];
  /**
   * Calls a BKM or decision service with arguments (a list, or values by parameter name).
   * `inputs` gives input data values, for a BKM that needs them through a decision service.
   */
  invoke(name: string, args: unknown[] | Record<string, unknown>, inputs?: InputValues): InvokeResult;
}

/** The result of `invoke`. */
export interface InvokeResult {
  value: FeelValue;
  json: unknown;
  issues: Issue[];
  invocations: InvocationTrace[];
  /**
   * Since version 1.19, for a decision service: the decisions that ran inside the call, by id, in the form of
   * `EvaluationResult.decisions` (with the trace of each table). An input decision that the call gives is not here.
   */
  decisions?: Record<string, DecisionResult>;
}

/**
 * Makes an engine for a model. When the model imports other models, give them in `options.imports`
 * (a map by namespace, or a function that returns the model for an import). See also `resolveImports`.
 */
export function createEngine(model: DmnModel, options: EngineOptions = {}): Engine {
  return new EngineImpl(model, options);
}

/**
 * All names of a model that FEEL text can use: elements, fields of types, parameters, and the keys of
 * context literals. Pass them as `names` to `checkFeel`, so that names with spaces are read correctly.
 */
export function modelNames(model: DmnModel, options: EngineOptions = {}): string[] {
  return new EngineImpl(model, options).names.names;
}

export function validateModel(model: DmnModel, options: EngineOptions = {}): Issue[] {
  return new EngineImpl(model, options).validate();
}

/**
 * The places in the logic of a model where the types surely do not fit: a number that is compared with a
 * string, a field that the type does not have, a text in a column of numbers. Each is a warning with the code
 * `TYPE`. The list is apart from `validateModel`: a type warning never stops anything. Where FEEL does not let
 * the type be known, nothing is said.
 */
export function typeWarnings(model: DmnModel, options: EngineOptions = {}): Issue[] {
  return modelTypes(model, options).warnings();
}

/** The types of one FEEL text of a model: the type of the whole text and of each part, and the type warnings. */
export function feelTypes(model: DmnModel, text: string, opts: FeelTypesOptions = {}, options: EngineOptions = {}): FeelTypes {
  return modelTypes(model, options).feel(text, opts);
}

/** The types of a model, for many questions about the same model (an editor asks on each key). */
export function modelTypes(model: DmnModel, options: EngineOptions = {}): ModelTypes {
  return modelTypesOf(new EngineImpl(model, options), cellLabel);
}

/**
 * The parse tree of a FEEL text of the model, as the engine reads it: with the names of the model (names with
 * spaces) and of the models it imports. `error` is the message of a syntax error. Since 1.22, for the targets
 * that write the logic of a model in another language (the Python of `--target python`).
 */
export function feelTree(engine: Engine, text: string, mode: FeelMode): { node?: FeelNode; error?: string } {
  const c = (engine as EngineImpl).compile(text, mode);
  return c.error ? { error: c.error.message } : { node: c.node };
}

/** One loaded model of an engine, as `engineUnits` gives it. */
export interface EngineUnit {
  model: DmnModel;
  /** The name of the model as the main model sees it: '' for the main model, `outer.inner` for a nested import. */
  importName: string;
  /** Each way from the main model to this model, as a list of import names ('' for an import without a name). The shortest way is first. */
  paths: string[][];
  /** The DMN imports of the model whose model is loaded, in the order of the model: the import name and the place of the model in the list. */
  links: { name: string; unit: number }[];
}

/**
 * The models that an engine has loaded: the main model first, then each imported model (also the models that those
 * import) in the order of loading. Since 1.24, for the targets that write the logic of a model in another language:
 * they need the same names and links as the engine.
 */
export function engineUnits(engine: Engine): EngineUnit[] {
  const units = [...(engine as EngineImpl).root.units.values()];
  return units.map((u) => ({
    model: u.model,
    importName: u.importName,
    paths: u.paths.map((p) => [...p]),
    links: u.links.filter((l) => l.unit).map((l) => ({ name: l.name, unit: units.indexOf(l.unit!) })),
  }));
}

export class EngineImpl implements Engine {
  byId = new Map<string, DrgElement>();
  byName = new Map<string, DrgElement>();
  types = new Map<string, ItemDefinition>();
  /** The engine of the model that was given to `createEngine`. Each imported model has an engine of its own. */
  root: EngineImpl;
  /** All loaded models by namespace: the main model and every model it imports, directly or through other models. */
  units = new Map<string, EngineImpl>();
  /** The DMN imports of this model, each with the engine of the imported model when that model was supplied. */
  links: { imp: DmnImport; name: string; unit?: EngineImpl }[] = [];
  /** The ways from the main model to this model, as lists of import names. The shortest way is first. */
  paths: string[][] = [];
  /** The import name of this model as the main model sees it: '' for the main model, `outer.inner` for a nested import. */
  importName = '';
  /** Problems with the imports of all loaded models (kept on the main engine). */
  importIssues: Issue[] = [];
  private ownNames = new Set<string>();
  private sharedNames?: NameSet;

  constructor(public model: DmnModel, public options: EngineOptions, root?: EngineImpl) {
    const names = this.ownNames;
    for (const e of model.drgElements) {
      this.byId.set(e.id, e);
      const name = normalizeName(e.name);
      if (!this.byName.has(name)) this.byName.set(name, e);
      names.add(name);
      if (e.kind === 'bkm' && e.encapsulatedLogic) collectExpressionNames(e.encapsulatedLogic, names);
      if (e.kind === 'decision' && e.expression) collectExpressionNames(e.expression, names);
    }
    const addType = (t: ItemDefinition) => {
      names.add(t.name);
      t.components.forEach(addType);
    };
    for (const t of model.itemDefinitions) {
      this.types.set(t.name, t);
      addType(t);
    }
    this.root = root ?? this;
    if (root) this.units = root.units;
    else this.link();
  }

  /** The names that FEEL text can use. All loaded models share one set, so that `rates.Base rate` can be read everywhere. */
  get names(): NameSet {
    const root = this.root;
    if (!root.sharedNames) {
      const all = new Set<string>();
      for (const unit of root.units.values()) {
        unit.ownNames.forEach((n) => all.add(n));
        unit.links.forEach((l) => l.name && all.add(l.name));
      }
      root.sharedNames = new NameSet(all);
    }
    return root.sharedNames;
  }

  // ------------------------------------------------------------ imported models

  /** Loads the imported models (also the models that those import) and notes the problems. Only for the main model. */
  private link() {
    this.units.set(this.model.namespace, this);
    const source = this.options.imports;
    const supply = (imp: DmnImport, from: DmnModel): DmnModel | undefined => {
      if (!source) return undefined;
      if (typeof source === 'function') {
        try {
          return source(imp, from) ?? undefined;
        } catch {
          return undefined;
        }
      }
      if (Object.prototype.hasOwnProperty.call(source, imp.namespace)) return source[imp.namespace] ?? undefined;
      return Object.values(source).find((m) => m && m.namespace === imp.namespace);
    };
    const pending: { unit: EngineImpl; issue: Issue }[] = [];
    const queue: EngineImpl[] = [this];
    for (let unit = queue.shift(); unit; unit = queue.shift()) {
      for (const imp of unit.model.imports) {
        if (!isDmnImport(imp)) continue;
        let target = this.units.get(imp.namespace);
        if (!target) {
          const found = supply(imp, unit.model);
          if (!found)
            pending.push({
              unit,
              issue: importIssue('error', 'IMPORT_MISSING', `The model "${unit.model.name}" imports the model ${describeImport(imp)}, but that model is not loaded. Add the file of that model.`, imp),
            });
          else if (found.namespace !== imp.namespace)
            pending.push({
              unit,
              issue: importIssue(
                'error',
                'IMPORT_NAMESPACE_MISMATCH',
                `The import ${describeImport(imp)} of the model "${unit.model.name}" got a model with another namespace: "${found.name}" has the namespace ${found.namespace || '(empty)'}. Correct the namespace of the import, or choose the right file.`,
                imp,
              ),
            });
          else {
            target = new EngineImpl(found, {}, this);
            this.units.set(imp.namespace, target);
            queue.push(target);
          }
        }
        unit.links.push({ imp, name: normalizeName(imp.name), ...(target ? { unit: target } : {}) });
      }
    }

    // The ways from the main model to each model. A model can be reached in more than one way (imported twice).
    this.paths = [[]];
    let count = 1;
    const walk = (unit: EngineImpl, path: string[], on: Set<EngineImpl>) => {
      for (const l of unit.links) {
        if (!l.unit || on.has(l.unit) || count >= 500) continue;
        const next = [...path, l.name];
        l.unit.paths.push(next);
        count++;
        on.add(l.unit);
        walk(l.unit, next, on);
        on.delete(l.unit);
      }
    };
    walk(this, [], new Set<EngineImpl>([this]));
    for (const unit of this.units.values()) {
      unit.paths.sort((a, b) => a.length - b.length);
      unit.importName = (unit.paths[0] ?? []).filter((p) => p !== '').join('.');
    }

    // Models that import each other. The engine can work with that, but it is seldom what the author wants.
    const state = new Map<EngineImpl, number>();
    const visit = (unit: EngineImpl, trail: EngineImpl[]) => {
      state.set(unit, 1);
      for (const l of unit.links) {
        if (!l.unit) continue;
        if (state.get(l.unit) === 1) {
          const loop = [...trail.slice(trail.indexOf(l.unit)), unit, l.unit].map((x) => `"${x.model.name}"`);
          pending.push({
            unit,
            issue: importIssue(
              'warning',
              'IMPORT_CYCLE',
              l.unit === unit ? `The model "${unit.model.name}" imports itself.` : `The models import each other in a loop: ${loop.join(' → ')}. Take one of these imports away.`,
              l.imp,
            ),
          });
        } else if (!state.has(l.unit)) visit(l.unit, [...trail, unit]);
      }
      state.set(unit, 2);
    };
    visit(this, []);

    // Names that mean two things.
    for (const unit of this.units.values()) {
      const byImportName = new Map<string, string>();
      const fromNameless = new Map<string, EngineImpl>();
      for (const l of unit.links) {
        if (l.name !== '') {
          const other = byImportName.get(l.name);
          if (other !== undefined && other !== l.imp.namespace)
            pending.push({ unit, issue: importIssue('error', 'IMPORT_NAME_CLASH', `The model "${unit.model.name}" has two imports with the name "${l.name}" for two different models. Give one of them another name.`, l.imp) });
          byImportName.set(l.name, l.imp.namespace);
          const clash = unit.byName.get(l.name);
          if (clash)
            pending.push({
              unit,
              issue: importIssue('error', 'IMPORT_NAME_CLASH', `The import "${l.name}" of the model "${unit.model.name}" has the same name as the ${kindWord(clash)} "${clash.name}". Give one of them another name.`, l.imp),
            });
          continue;
        }
        // An import without a name puts the names of the imported model into this model.
        if (!l.unit || l.unit === unit) continue;
        for (const e of l.unit.model.drgElements) {
          if (e.kind === 'knowledgeSource' || !e.name.trim()) continue;
          const name = normalizeName(e.name);
          const first = fromNameless.get(name);
          if (unit.byName.has(name))
            pending.push({
              unit,
              issue: importIssue('warning', 'IMPORT_NAME_CLASH', `The model "${unit.model.name}" and the model "${l.unit.model.name}", which it imports without a name, both have an element "${e.name}". The name means the element of "${unit.model.name}".`, l.imp),
            });
          else if (first && first !== l.unit)
            pending.push({
              unit,
              issue: importIssue('warning', 'IMPORT_NAME_CLASH', `The models "${first.model.name}" and "${l.unit.model.name}" are both imported without a name, and both have an element "${e.name}". The name means the element of "${first.model.name}".`, l.imp),
            });
          else fromNameless.set(name, l.unit);
        }
      }
    }
    this.importIssues = pending.map(({ unit, issue }) => ({ ...issue, ...unit.tag }));
  }

  /** The fields that say which model an element belongs to. Empty for the main model. */
  get tag(): { importName?: string; modelNamespace?: string } {
    return this === this.root ? {} : { importName: this.importName, modelNamespace: this.model.namespace };
  }

  /** The id of an element of this model as results show it: the plain id for the main model, `namespace#id` for an imported model. */
  key(id: string): string {
    return this === this.root ? id : `${this.model.namespace}#${id}`;
  }

  /** The name of an element of this model as the main model sees it: `rates.Base rate`. */
  qualify(name: string): string {
    return this.importName ? `${this.importName}.${name}` : name;
  }

  /** A typeRef of this model, written so that the main model finds the type. */
  qualifyType(typeRef: string): string {
    if (!this.importName || typeRef === 'Any' || SIMPLE_TYPES[typeRef] || !this.lookupType(typeRef)) return typeRef;
    return `${this.importName}.${typeRef}`;
  }

  /** Finds the element that a requirement points to: an id of this model, or `namespace#id` for another model. */
  resolve(ref: string): Ref | undefined {
    const local = this.byId.get(ref);
    if (local) return { unit: this, e: local };
    const at = ref.lastIndexOf('#');
    if (at < 0) return undefined;
    const unit = this.units.get(ref.slice(0, at));
    const e = unit?.byId.get(ref.slice(at + 1));
    return unit && e ? { unit, e } : undefined;
  }

  /** The import names under which this model sees another model ('' for an import without a name). */
  aliasesOf(target: EngineImpl): string[] {
    const out: string[] = [];
    for (const l of this.links) if (l.unit === target && !out.includes(l.name)) out.push(l.name);
    return out;
  }

  /** Says why a reference to another model (`namespace#id`) leads nowhere. */
  missingRef(ref: string, owner: string): { code: string; message: string } {
    const at = ref.lastIndexOf('#');
    const namespace = ref.slice(0, at);
    const id = ref.slice(at + 1);
    const link = this.links.find((l) => l.imp.namespace === namespace);
    const unit = this.units.get(namespace);
    if (unit)
      return {
        code: 'IMPORT_ELEMENT_MISSING',
        message: `"${owner}" needs the element with the id "${id}" of the imported model "${link?.imp.name.trim() || unit.model.name}", but that model has no element with this id.`,
      };
    if (link) {
      // The import itself has a problem (not loaded, or a file with another namespace). Say that, with the element that needs it.
      const cause = this.root.importIssues.find((i) => i.elementId === link.imp.id && (i.code === 'IMPORT_MISSING' || i.code === 'IMPORT_NAMESPACE_MISMATCH') && i.modelNamespace === this.tag.modelNamespace);
      return {
        code: cause?.code ?? 'IMPORT_MISSING',
        message: `"${owner}" needs an element of an imported model, so it has no result. ${cause?.message ?? `The model ${describeImport(link.imp)} is not loaded. Add the file of that model.`}`,
      };
    }
    return { code: 'BROKEN_LINK', message: `"${owner}" has a requirement line to "${ref}", but this model has no import for the namespace ${namespace || '(empty)'}.` };
  }

  /**
   * Finds an element by id or name, also in an imported model: by its qualified name (`rates.Base rate`),
   * as `namespace#id` or as `namespace#name`.
   */
  findQualified(ref: string, seen = new Set<EngineImpl>()): Ref | undefined {
    if (seen.has(this)) return undefined;
    seen.add(this);
    const local = this.find(ref);
    if (local) return { unit: this, e: local };
    const byHref = this.resolve(ref);
    if (byHref) return byHref;
    const at = ref.lastIndexOf('#');
    if (at > 0) {
      const unit = this.units.get(ref.slice(0, at));
      const e = unit?.byName.get(normalizeName(ref.slice(at + 1)));
      if (unit && e) return { unit, e };
    }
    const name = normalizeName(ref);
    for (const l of this.links) {
      if (!l.unit) continue;
      const found = l.name === '' ? l.unit.findQualified(ref, seen) : name.startsWith(l.name + '.') ? l.unit.findQualified(name.slice(l.name.length + 1).trim()) : undefined;
      if (found) return found;
    }
    return undefined;
  }

  /** Finds a type by the name in a typeRef: a type of this model, or `importName.typeName` for a type of an imported model. */
  /** Whether a type is a list or one value. Undefined when the type is open (none, `Any`) or not known. */
  shapeOfType(typeRef: string | undefined): 'list' | 'single' | undefined {
    let ref = typeRef?.trim();
    let unit: EngineImpl = this;
    for (let depth = 0; ref && depth < 20; depth++) {
      if (ref === 'Any') return undefined;
      if (/^list</.test(ref)) return 'list';
      if (SIMPLE_TYPES[ref] || /^(context|function|range)</.test(ref)) return 'single';
      const found = unit.lookupType(ref);
      if (!found) return undefined;
      if (found.item.isCollection) return 'list';
      if (found.item.components.length || !found.item.typeRef) return found.item.components.length ? 'single' : undefined;
      ref = found.item.typeRef.trim();
      unit = found.unit;
    }
    return undefined;
  }

  lookupType(typeRef: string | undefined, seen?: Set<EngineImpl>): { item: ItemDefinition; unit: EngineImpl } | undefined {
    if (!typeRef) return undefined;
    const mine = this.types.get(typeRef);
    if (mine) return { item: mine, unit: this };
    if (!this.links.length || seen?.has(this)) return undefined;
    for (const l of this.links) {
      if (!l.unit) continue;
      let found: { item: ItemDefinition; unit: EngineImpl } | undefined;
      if (l.name === '') found = l.unit.lookupType(typeRef, new Set<EngineImpl>([...(seen ?? []), this]));
      else if (typeRef.startsWith(l.name + '.')) found = l.unit.lookupType(typeRef.slice(l.name.length + 1).trim());
      if (found) return found;
    }
    return undefined;
  }

  findType(typeRef: string, importName = ''): FoundType | undefined {
    let unit: EngineImpl | undefined;
    for (const u of this.units.values()) if (!unit && u.paths.some((p) => p.filter((x) => x !== '').join('.') === importName)) unit = u;
    const found = (unit ?? this).lookupType(typeRef);
    return found ? { type: found.item, importName: found.unit.importName, modelNamespace: found.unit.model.namespace } : undefined;
  }

  compile(text: string, mode: FeelMode): Compiled {
    return compile(text, mode, this.names);
  }

  find(ref: string): DrgElement | undefined {
    return this.byId.get(ref) ?? this.byName.get(normalizeName(ref));
  }

  decisions(): Decision[] {
    return this.model.drgElements.filter((e): e is Decision => e.kind === 'decision');
  }

  evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined, this.options.now ? this.options.nowOffset : undefined));
    const issues: Issue[] = [];
    run.loadInputs(inputs ?? {}, issues);
    let targets: Ref<Decision>[];
    if (decisions === undefined) targets = this.decisions().map((e) => ({ unit: this as EngineImpl, e }));
    else {
      targets = [];
      for (const ref of Array.isArray(decisions) ? decisions : [decisions]) {
        const found = this.findQualified(ref);
        if (found && found.e.kind === 'decision') targets.push({ unit: found.unit, e: found.e });
        else issues.push({ severity: 'error', code: 'UNKNOWN_DECISION', message: `There is no decision with the name or id "${ref}" in this model.` });
      }
    }
    for (const d of targets) run.decision(d.unit, d.e);
    const functionRules: NonNullable<EvaluationResult['functionRules']> = {};
    for (const [id, h] of run.functionRules) functionRules[id] = { calls: h.calls, matchedRules: [...h.matched].sort((a, b) => a - b), selectedRules: [...h.selected].sort((a, b) => a - b) };
    const decisionRules: NonNullable<EvaluationResult['decisionRules']> = {};
    const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);
    for (const [id, h] of run.decisionRules) decisionRules[id] = { matchedRules: sorted(h.matched), selectedRules: sorted(h.selected) };
    const out: EvaluationResult = { ok: true, decisions: {}, values: {}, issues, invocations: run.invocations, functionRules, decisionRules };
    for (const [id, r] of run.results) {
      out.decisions[id] = r;
      // A decision of an imported model has its qualified name as key. A decision of the main model wins when both have the same key.
      if (r.modelNamespace === undefined || !this.byName.has(normalizeName(r.qualifiedName ?? r.name))) out.values[r.qualifiedName ?? r.name] = r.json;
      issues.push(...r.issues);
    }
    out.ok = !issues.some((i) => i.severity === 'error');
    return out;
  }

  invoke(name: string, args: unknown[] | Record<string, unknown>, inputs: InputValues = {}): InvokeResult {
    const found = this.findQualified(name);
    const e = found?.e;
    if (!found || !e || (e.kind !== 'bkm' && e.kind !== 'decisionService'))
      return { value: null, json: null, issues: [{ severity: 'error', code: 'UNKNOWN_FUNCTION', message: `There is no BKM or decision service with the name or id "${name}" in this model.` }], invocations: [] };
    const unit = found.unit;
    const where: Where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined, this.options.now ? this.options.nowOffset : undefined));
    const issues: Issue[] = [];
    run.loadInputs(inputs, issues);
    const fn = run.callable(unit, e) as FeelFunction;
    const report = (code: string, message: string, path?: string) => issues.push({ severity: code === 'INPUT_FIELD' ? 'warning' : 'error', code, message, ...where, ...(path ? { path } : {}) });
    // A BKM gives the types of its parameters. A decision service takes the types of its input data and input decisions,
    // in the order of the standard, and of the model that each one belongs to.
    const serviceRefs = e.kind === 'decisionService' ? [...e.inputData, ...e.inputDecisions] : [];
    const typeOfParam = (i: number): { owner: EngineImpl; typeRef?: string } => {
      if (e.kind === 'bkm') return { owner: unit, typeRef: e.encapsulatedLogic?.parameters[i]?.typeRef };
      const ref = serviceRefs[i];
      const target = ref === undefined ? undefined : unit.resolve(ref);
      return target && (target.e.kind === 'inputData' || target.e.kind === 'decision') ? { owner: target.unit, typeRef: target.e.variable.typeRef } : { owner: unit };
    };
    const list = Array.isArray(args) ? args : fn.parameters.map((p) => (args as Record<string, unknown>)[p]);
    const values = fn.parameters.map((p, i) => {
      const t = typeOfParam(i);
      return t.owner.coerce(list[i], t.typeRef, p, report, run.rt);
    });
    const value = fn.invoke(values);
    issues.push(...(run.graphIssues.get(unit.key(e.id)) ?? []), ...run.issuesSince(0, where, unit));
    const out: InvokeResult = { value, json: toJson(value), issues, invocations: run.invocations };
    if (e.kind === 'decisionService' && run.lastService) out.decisions = Object.fromEntries(run.lastService);
    return out;
  }

  readInputs(inputs: InputValues): { values: Record<string, unknown>; unknown: string[]; issues: Issue[] } {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined, this.options.now ? this.options.nowOffset : undefined));
    const issues: Issue[] = [];
    run.loadInputs(inputs ?? {}, issues);
    return { values: Object.fromEntries(run.given), unknown: run.unknownKeys, issues: issues.filter((i) => i.elementId !== undefined) };
  }

  missingInputs(inputs: InputValues, decisions?: string | string[]): string[] {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined, this.options.now ? this.options.nowOffset : undefined));
    run.loadInputs(inputs ?? {}, []);
    const targets = decisions === undefined ? this.decisions().map((d) => d.id) : Array.isArray(decisions) ? decisions : [decisions];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const t of targets) {
      for (const i of this.inputsOf(t)) {
        if (seen.has(i.id)) continue;
        seen.add(i.id);
        if (run.missing.has(i.id)) out.push(i.name);
      }
    }
    return out;
  }

  inputsOf(decision?: string): EngineInput[] {
    const seen = new Set<string>();
    const found = new Set<string>();
    const imported: EngineInput[] = [];
    const visit = (from: EngineImpl, ref: string) => {
      const target = from.resolve(ref);
      if (!target) return;
      const { unit, e } = target;
      const key = unit.key(e.id);
      if (seen.has(key)) return;
      seen.add(key);
      if (e.kind === 'inputData') {
        if (unit === this) found.add(e.id);
        else {
          // An input of an imported model: the host asks for it under its qualified name.
          const name = unit.qualify(e.name);
          imported.push({
            ...e,
            id: key,
            name,
            variable: { ...e.variable, name, ...(e.variable.typeRef ? { typeRef: unit.qualifyType(e.variable.typeRef) } : {}) },
            localName: e.name,
            ...unit.tag,
          });
        }
      }
      if (e.kind === 'decision') {
        for (const r of e.informationRequirements) visit(unit, r.requiredInput ?? r.requiredDecision ?? '');
      }
    };
    if (decision === undefined) {
      for (const d of this.decisions()) visit(this, d.id);
      return [...this.model.drgElements.filter((e): e is InputData => e.kind === 'inputData'), ...imported];
    }
    const start = this.findQualified(decision);
    if (start) visit(start.unit, start.e.id);
    return [...this.model.drgElements.filter((e): e is InputData => e.kind === 'inputData' && found.has(e.id)), ...imported];
  }

  // ------------------------------------------------------------ types

  /** Converts a JSON input value to the declared type. Reports values that do not fit. */
  coerce(v: unknown, typeRef: string | undefined, label: string, report: (code: string, message: string, path?: string) => void, rt: Runtime, depth = 0): FeelValue {
    if (v === null || v === undefined) return null;
    if (!typeRef || typeRef === 'Any' || depth > 20) return fromJson(v);
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return this.coerceSimple(v, simple, label, report);
    const t = this.lookupType(typeRef);
    return t ? t.unit.coerceItem(v, t.item, label, report, rt, depth, false) : fromJson(v);
  }

  private coerceItem(v: unknown, item: ItemDefinition, label: string, report: (code: string, message: string, path?: string) => void, rt: Runtime, depth: number, element: boolean): FeelValue {
    if (v === null || v === undefined) return null;
    if (item.isCollection && !element) {
      if (!Array.isArray(v)) {
        report('INPUT_TYPE', `The input "${label}" must be a list, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const items = v.map((x, i) => this.coerceItem(x, item, `${label}[${i + 1}]`, report, rt, depth + 1, true));
      // DMN 1.5+: the constraint of a list type is on the list itself, for example count(?) <= 2 (since 1.17.5)
      const tests = item.typeConstraint;
      if (tests?.text.trim()) {
        const c = this.compile(tests.text, 'unaryTests');
        if (c.node) {
          rt.muted++;
          const ok = evaluateTests(c.node, items, new Scope({}), rt);
          rt.muted--;
          if (ok !== true) report('INPUT_NOT_ALLOWED', `The list ${formatValue(items)} does not meet the constraint of "${label}": ${tests.text}.`, label);
        }
      }
      return items;
    }
    let value: FeelValue;
    if (item.components.length) {
      if (typeof v !== 'object' || Array.isArray(v)) {
        report('INPUT_TYPE', `The input "${label}" must have the fields ${list(item.components.map((c) => c.name))}, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const ctx: FeelContext = {};
      const src = v as Record<string, unknown>;
      for (const c of item.components) ctx[c.name] = this.coerceItem(src[c.name], c, `${label}.${c.name}`, report, rt, depth + 1, false);
      // A field that the type does not have is not used. Most times it is a field name with a typing fault.
      for (const key of Object.keys(src)) {
        if (!item.components.some((c) => c.name === key))
          report('INPUT_FIELD', `The input "${label}" has the field "${key}", but its type has no field with this name, so the value is not used. The fields are ${list(item.components.map((c) => c.name))}.`, `${label}.${key}`);
      }
      value = ctx;
    } else value = this.coerce(v, item.typeRef, label, report, rt, depth + 1);
    if (value !== null) {
      // an item of a list: the constraint of the list type is on the whole list (see above)
      const checks: [typeof item.allowedValues, string][] = [[item.allowedValues, 'Allowed values'], [element && item.isCollection ? undefined : item.typeConstraint, 'Constraint']];
      for (const [tests, word] of checks) {
        if (!tests || !tests.text.trim()) continue;
        const c = this.compile(tests.text, 'unaryTests');
        if (!c.node) continue;
        rt.muted++;
        const ok = evaluateTests(c.node, value, new Scope({}), rt);
        rt.muted--;
        if (ok !== true) report('INPUT_NOT_ALLOWED', `The value ${formatValue(value)} is not allowed for "${label}". ${word}: ${tests.text}.`, label);
      }
    }
    return value;
  }

  private coerceSimple(v: unknown, type: string, label: string, report: (code: string, message: string, path?: string) => void): FeelValue {
    // JSON can write a number that a double cannot hold (1E400): it comes as Infinity
    if (typeof v === 'number' && !Number.isFinite(v)) {
      report('INPUT_TYPE', `The input "${label}" is a number that is too large: a number can be at most about 1.8e308.`, label);
      return null;
    }
    const value = fromJson(v);
    const actual = typeOf(value);
    if (actual === type) return value;
    if (typeof value === 'string') {
      const s = value.trim();
      let parsed: FeelValue = null;
      switch (type) {
        case 'number':
          parsed = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? parseNum(s) : null;
          break;
        case 'boolean':
          parsed = s === 'true' ? true : s === 'false' ? false : null;
          break;
        case 'date':
          parsed = parseDate(s);
          break;
        // A time without seconds ("13:45", as a browser time field gives it) is accepted for input values.
        case 'time':
          parsed = parseTime(/^\d{2}:\d{2}(?![:\d])/.test(s) ? s.slice(0, 5) + ':00' + s.slice(5) : s);
          break;
        case 'date and time':
          parsed = parseDateTime(s.replace(/(T\d{2}:\d{2})(?![:\d])/, '$1:00'));
          break;
        case 'days and time duration':
        case 'years and months duration': {
          const d = parseDuration(s);
          parsed = d && typeOf(d) === type ? d : null;
          break;
        }
      }
      if (parsed !== null) return parsed;
    }
    if (type === 'date' && value instanceof FeelDateTime) return new FeelDate(value.year, value.month, value.day);
    if (type === 'date and time' && value instanceof FeelDate) return new FeelDateTime(value.year, value.month, value.day);
    // what to write: "yes" for a boolean, or "1 250 EUR" for a number, gave no hint before (black box test)
    const hint: Record<string, string> = {
      number: ' Write a number such as 1250.5, with no unit.',
      boolean: ' Write true or false.',
      date: ' Write a date as "2026-01-31".',
      time: ' Write a time as "13:45:00".',
      'date and time': ' Write it as "2026-01-31T13:45:00".',
      'days and time duration': ' Write it as "P1DT2H".',
      'years and months duration': ' Write it as "P2Y6M".',
    };
    report('INPUT_TYPE', `The input "${label}" must be of type ${type}, but the value is ${formatValue(value)}.${hint[type] ?? ''}`, label);
    return null;
  }

  /**
   * The value as the type asks for it: a date becomes a date and time, a list of one item becomes the item, and an
   * item becomes a list of one. `mismatch` says why the value does not fit; the engine then makes it null.
   */
  fitValue(value: FeelValue, typeRef: string | undefined, rt: Runtime): { value: FeelValue } | { mismatch: string } {
    if (value === null || !typeRef) return { value };
    value = dateAsDateTime(value, typeRef);
    // A list with one item counts as that item when the type is not a list.
    if (Array.isArray(value) && value.length === 1 && !this.isCollectionType(typeRef) && (SIMPLE_TYPES[typeRef] || this.lookupType(typeRef))) {
      if (this.mismatch(value[0], typeRef, rt) === undefined) return { value: value[0] };
    }
    const m = this.mismatch(value, typeRef, rt);
    if (!m) return { value };
    // One item counts as a list of one when the type is a list.
    if (this.isCollectionType(typeRef) && !Array.isArray(value) && this.mismatch([value], typeRef, rt) === undefined) return { value: [value] };
    return { mismatch: m };
  }

  /** Says why a value does not fit a type, or returns undefined when it fits. */
  /**
   * `exact` is the check of `instance of`: the question there is the shape of the value, so a structure
   * must have each field, and the allowed values of the type are not looked at.
   */
  mismatch(value: FeelValue, typeRef: string | undefined, rt: Runtime, depth = 0, exact = false): string | undefined {
    if (value === null || !typeRef || typeRef === 'Any' || depth > 20) return undefined;
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return typeOf(value) === simple ? undefined : `${formatValue(value)} is of type ${typeOf(value)}, not ${simple}`;
    const t = this.lookupType(typeRef);
    return t ? t.unit.itemMismatch(value, t.item, rt, depth, false, exact) : undefined;
  }

  private itemMismatch(value: FeelValue, item: ItemDefinition, rt: Runtime, depth: number, element: boolean, exact = false): string | undefined {
    if (value === null) return undefined;
    if (item.isCollection && !element) {
      if (!Array.isArray(value)) return `${formatValue(value)} is not a list`;
      for (const x of value) {
        const m = this.itemMismatch(x, item, rt, depth + 1, true, exact);
        if (m) return m;
      }
      // DMN 1.5+: the constraint of a list type is on the list itself (since 1.17.5)
      if (!exact && item.typeConstraint?.text.trim()) {
        const c = this.compile(item.typeConstraint.text, 'unaryTests');
        if (c.node) {
          rt.muted++;
          const ok = evaluateTests(c.node, value, new Scope({}), rt);
          rt.muted--;
          if (ok !== true) return `${formatValue(value)} does not meet the constraint ${item.typeConstraint.text}`;
        }
      }
      return undefined;
    }
    if (item.components.length) {
      if (!isContext(value)) return `${formatValue(value)} does not have the fields of ${item.name}`;
      for (const c of item.components) {
        if (exact && !Object.prototype.hasOwnProperty.call(value, c.name)) return `the field "${c.name}" is missing`;
        const m = this.itemMismatch(value[c.name] ?? null, c, rt, depth + 1, false, exact);
        if (m) return `field "${c.name}": ${m}`;
      }
      // no return here: a structure can have allowed values of its own (for example `?.age >= 18`)
    } else {
      const m = this.mismatch(value, item.typeRef, rt, depth + 1, exact);
      if (m) return m;
    }
    if (exact) return undefined;
    for (const tests of [item.allowedValues, element && item.isCollection ? undefined : item.typeConstraint]) {
      if (!tests || !tests.text.trim()) continue;
      const c = this.compile(tests.text, 'unaryTests');
      if (!c.node) continue;
      rt.muted++;
      const ok = evaluateTests(c.node, value, new Scope({}), rt);
      rt.muted--;
      if (ok !== true) return `${formatValue(value)} is not one of the allowed values (${tests.text})`;
    }
    return undefined;
  }

  isCollectionType(typeRef: string | undefined): boolean {
    // A type can be another name for a list type (an alias): follow the chain, with a limit against loops.
    let found = this.lookupType(typeRef);
    for (let i = 0; found && i < 20; i++) {
      if (found.item.isCollection) return true;
      found = found.item.components.length || !found.item.typeRef ? undefined : found.unit.lookupType(found.item.typeRef);
    }
    return false;
  }

  // ------------------------------------------------------------ model check

  validate(): Issue[] {
    const issues: Issue[] = [];
    const add = (severity: Issue['severity'], code: string, message: string, e?: { id: string; name: string }, more: Partial<Issue> = {}) =>
      issues.push({ severity, code, message, ...(e ? { elementId: e.id, elementName: e.name } : {}), ...more });

    // Imports. An import that is not loaded hides names, so the checks below do not guess about them.
    issues.push(...this.importIssues);
    const imports = {
      members: new Map<string, Set<string>>(),
      open: new Set(this.links.filter((l) => !l.unit && l.name !== '').map((l) => l.name)),
      blind: this.links.some((l) => !l.unit && l.name === ''),
    };

    const ids = new Map<string, number>();
    const names = new Map<string, DrgElement[]>();
    for (const e of this.model.drgElements) {
      ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
      if (e.kind === 'knowledgeSource') continue;
      if (!e.name.trim()) add('error', 'NO_NAME', `A ${kindWord(e)} has no name.`, e);
      else names.set(normalizeName(e.name), [...(names.get(normalizeName(e.name)) ?? []), e]);
    }
    for (const [id, n] of ids) if (n > 1) add('error', 'DUPLICATE_ID', `The id "${id}" is used ${n} times. Each element needs its own id.`);
    for (const [name, els] of names) {
      if (els.length > 1) for (const e of els) add('error', 'DUPLICATE_NAME', `The name "${name}" is used by ${els.length} elements. Names must be different, because expressions refer to elements by name.`, e);
    }

    // Types
    const checkType = (typeRef: string | undefined, what: string, e?: { id: string; name: string }) => {
      if (!typeRef || typeRef === 'Any' || SIMPLE_TYPES[typeRef] || /^(list|context|function|range)</.test(typeRef) || this.lookupType(typeRef)) return;
      if (typeRef.includes('.')) {
        // `rates.tCustomer`: a type of an imported model. Without the imported model the check cannot know.
        const link = this.links.find((l) => l.name !== '' && typeRef.startsWith(l.name + '.'));
        if (link?.unit) add('warning', 'UNKNOWN_TYPE', `The type "${typeRef}" of ${what} is not defined in the imported model "${link.name}".`, e);
        return;
      }
      if (!imports.blind) add('warning', 'UNKNOWN_TYPE', `The type "${typeRef}" of ${what} is not defined in this model.`, e);
    };
    const typeNames = new Set<string>();
    const visitType = (t: ItemDefinition, top: boolean, path: string) => {
      const ref = { id: t.id, name: path };
      if (top) {
        if (typeNames.has(t.name)) add('error', 'DUPLICATE_NAME', `The type name "${t.name}" is used more than once.`, ref);
        typeNames.add(t.name);
        if (SIMPLE_TYPES[t.name]) add('error', 'DUPLICATE_NAME', `"${t.name}" is a built-in type. Give the type another name.`, ref);
      }
      checkType(t.typeRef, `type "${path}"`, ref);
      for (const tests of [t.allowedValues, t.typeConstraint]) {
        if (tests?.text.trim()) {
          const c = this.compile(tests.text, 'unaryTests');
          if (c.error) issues.push({ ...c.error, message: `Allowed values of type "${path}": ${c.error.message}`, elementId: t.id, elementName: path });
        }
      }
      t.components.forEach((c) => visitType(c, false, `${path}.${c.name}`));
    };
    this.model.itemDefinitions.forEach((t) => visitType(t, true, t.name));

    // Links and logic
    for (const e of this.model.drgElements) {
      if (e.kind === 'inputData') checkType(e.variable.typeRef, `input "${e.name}"`, e);
      if (e.kind !== 'decision' && e.kind !== 'bkm') continue;
      checkType(e.variable.typeRef, `${kindWord(e)} "${e.name}"`, e);
      const scope = new Set<string>(imports.open);
      imports.members = new Map();
      const link = (ref: string | undefined, kinds: DrgElement['kind'][], what: string) => {
        if (ref === undefined) return;
        const found = this.resolve(ref);
        if (!found) {
          if (!ref.includes('#')) add('error', 'BROKEN_LINK', `"${e.name}" has a requirement line to "${ref}", but there is no element with this id.`, e);
          else {
            // An element of an imported model. A model that is not loaded is reported once, with the import.
            const missing = this.missingRef(ref, e.name);
            if (missing.code !== 'IMPORT_MISSING' && missing.code !== 'IMPORT_NAMESPACE_MISMATCH') add('error', missing.code, missing.message, e);
          }
          return;
        }
        const target = found.e;
        if (!kinds.includes(target.kind)) add('error', 'BROKEN_LINK', `"${e.name}" has ${what} to "${target.name}", but that is a ${kindWord(target)}.`, e);
        else if (found.unit === this) scope.add(normalizeName(target.name));
        else {
          const aliases = this.aliasesOf(found.unit);
          if (!aliases.length)
            add('error', 'BROKEN_LINK', `"${e.name}" has ${what} to "${target.name}" of the model "${found.unit.model.name}", but this model does not import that model (namespace ${found.unit.model.namespace}).`, e);
          for (const alias of aliases) {
            // With an import name the element is used as `rates.Base rate`. Without one, by its own name.
            if (alias === '') scope.add(normalizeName(target.name));
            else {
              scope.add(alias);
              if (!imports.members.has(alias)) imports.members.set(alias, new Set());
              imports.members.get(alias)!.add(normalizeName(target.name));
            }
          }
        }
      };
      if (e.kind === 'decision') {
        for (const r of e.informationRequirements) {
          link(r.requiredInput, ['inputData'], 'an input line');
          link(r.requiredDecision, ['decision'], 'a decision line');
          if (r.requiredInput === undefined && r.requiredDecision === undefined) add('error', 'BROKEN_LINK', `"${e.name}" has a requirement line without a target.`, e);
        }
      } else scope.add(normalizeName(e.name));
      for (const k of e.knowledgeRequirements) link(k.requiredKnowledge, ['bkm', 'decisionService'], 'a knowledge line');
      const expr = e.kind === 'decision' ? e.expression : e.encapsulatedLogic;
      if (!expr || (expr.kind === 'function' && !expr.body)) {
        add('warning', 'NO_LOGIC', `The ${kindWord(e)} "${e.name}" has no logic yet.`, e);
        continue;
      }
      this.checkExpression(expr, scope, e, issues, imports);
      // A table that gives a list where the type says one value. The value then does not fit the type: a
      // decision that reads it gets no value, and its answer can still look right. The other way (one number
      // for a list type) is fine: the engine makes the number a list of one.
      if (e.kind === 'decision' && expr.kind === 'decisionTable') {
        const type = e.variable.typeRef;
        const shape = this.shapeOfType(type);
        const manyRules = expr.hitPolicy === 'RULE ORDER' || expr.hitPolicy === 'OUTPUT ORDER' || (expr.hitPolicy === 'COLLECT' && !expr.aggregation);
        if (manyRules && shape === 'single')
          add('warning', 'RESULT_TYPE', `The table of "${e.name}" gives a list (hit policy ${expr.hitPolicy}${expr.hitPolicy === 'COLLECT' ? ' with no aggregation' : ''}), but the type "${type}" of "${e.name}" is one value. When more than one rule matches, the result does not fit the type, and a decision that reads "${e.name}" then gets no value.${expr.hitPolicy === 'COLLECT' ? ' Set an aggregation (SUM, MIN, MAX or COUNT), or' : ' Change the hit policy, or'} give "${e.name}" a type that is a list.`, e);      }
    }

    // Cycles (a loop can go through an imported model when models import each other)
    const state = new Map<string, number>();
    const visit = (from: EngineImpl, ref: string, path: string[]) => {
      const found = from.resolve(ref);
      if (!found || found.e.kind !== 'decision') return;
      const { unit, e } = found;
      const id = unit.key(e.id);
      const name = unit.qualify(e.name);
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const loop = [...path.slice(path.indexOf(name)), name];
        add('error', 'CYCLE', `There is a loop in the requirements: ${loop.join(' → ')}. A decision cannot need itself.`, { id, name: e.name }, unit.tag);
        return;
      }
      state.set(id, 1);
      for (const r of e.informationRequirements) if (r.requiredDecision) visit(unit, r.requiredDecision, [...path, name]);
      state.set(id, 2);
    };
    for (const d of this.decisions()) visit(this, d.id, []);
    return issues;
  }

  private checkExpression(expr: Expression, scope: Set<string>, e: DrgElement, issues: Issue[], imports: { members: Map<string, Set<string>>; open: Set<string>; blind: boolean }) {
    const where = { elementId: e.id, elementName: e.name };
    const check = (text: string, mode: FeelMode, cell: Issue['cell'] | undefined, names: Set<string>, emptyOk = true) => {
      if (!text.trim()) {
        if (!emptyOk) issues.push({ severity: 'warning', code: 'EMPTY_EXPRESSION', message: `"${e.name}" has an empty expression.`, ...where, ...(cell ? { cell } : {}) });
        return;
      }
      // Text that uses an imported model that is not loaded cannot be read: the names of that model are not known.
      // The missing import is reported once. An import without a name can bring any name, so nothing can be said at all.
      if (imports.blind || [...imports.open].some((n) => text.includes(n))) return;
      const c = this.compile(text, mode);
      if (c.error) {
        issues.push({ ...c.error, ...where, ...(cell ? { cell } : {}), message: `${cellLabel(cell)}${c.error.message}` });
        return;
      }
      // `rates.Base rate`: the element of the imported model must have a requirement line, as a local element must.
      const memberKnown = (base: string, member: string) => {
        if (this.byName.has(base) || !this.links.some((l) => l.name === base && l.name !== '')) return true;
        return imports.open.has(base) || !!imports.members.get(base)?.has(member);
      };
      if (open) return;
      for (const u of findUnknownNames(c.node!, (n) => names.has(n) || isBuiltinName(n), memberKnown)) {
        const target = this.byName.get(u.name);
        let hint = target ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : '';
        const link = target ? undefined : this.links.find((l) => l.name !== '' && (u.name === l.name || u.name.startsWith(l.name + '.')));
        if (link && u.name === link.name) hint = ` "${link.name}" is an imported model. Draw a requirement line from the element of "${link.name}" that is needed to "${e.name}".`;
        else if (link?.unit)
          hint = link.unit.byName.has(u.name.slice(link.name.length + 1)) ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : ` The imported model "${link.name}" has no element with this name.`;
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_NAME',
          message: `${cellLabel(cell)}The name "${u.name}" is not known here.${hint}`,
          ...where,
          ...(cell ? { cell } : {}),
          span: u.span,
          source: text,
        });
      }
    };
    /** More than 0 in the test of a boxed filter, where a name that is not known can be a field of the item. */
    let open = 0;
    const visit = (x: Expression, names: Set<string>) => {
      switch (x.kind) {
        case 'literal':
          check(x.text, 'expression', undefined, names, false);
          break;
        case 'decisionTable': {
          if (!x.outputs.length) issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `The decision table of "${e.name}" has no output column.`, ...where });
          if (x.outputs.length > 1 && x.outputs.some((o) => !o.name?.trim()))
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `The decision table of "${e.name}" has more than one output, so each output column needs a name.`, ...where });
          if (x.hitPolicy === 'COLLECT' && x.aggregation && x.outputs.length > 1)
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `Hit policy COLLECT with ${x.aggregation} works only with one output column.`, ...where });
          if ((x.hitPolicy === 'PRIORITY' || x.hitPolicy === 'OUTPUT ORDER') && !x.outputs.some((o) => o.outputValues?.text.trim()))
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `Hit policy ${x.hitPolicy} needs a list of output values on an output column. The order of the list is the priority.`, ...where });
          x.inputs.forEach((i, column) => {
            check(i.expression.text, 'expression', { column, part: 'inputExpression' }, names, false);
            if (i.inputValues) check(i.inputValues.text, 'unaryTests', { column, part: 'inputExpression' }, names);
          });
          x.outputs.forEach((o, column) => {
            if (o.outputValues) check(o.outputValues.text, 'unaryTests', { column, part: 'defaultOutput' }, names);
            if (o.defaultOutputEntry) check(o.defaultOutputEntry.text, 'expression', { column, part: 'defaultOutput' }, names);
          });
          x.rules.forEach((r, rule) => {
            if (r.inputEntries.length !== x.inputs.length || r.outputEntries.length !== x.outputs.length)
              issues.push({
                severity: 'error',
                code: 'TABLE_SHAPE',
                message: `Rule ${rule + 1} has ${r.inputEntries.length} input cells and ${r.outputEntries.length} output cells, but the table has ${x.inputs.length} input columns and ${x.outputs.length} output columns.`,
                ...where,
                cell: { rule, part: 'input' },
              });
            r.inputEntries.forEach((c, column) => check(c.text, 'unaryTests', { rule, column, part: 'input' }, names));
            r.outputEntries.forEach((c, column) => check(c.text, 'expression', { rule, column, part: 'output' }, names));
          });
          break;
        }
        case 'function': {
          if (x.functionKind && x.functionKind !== 'FEEL')
            issues.push({ severity: 'warning', code: 'UNSUPPORTED', message: `"${e.name}" is a ${x.functionKind} function. Only FEEL functions can be evaluated.`, ...where });
          const inner = new Set(names);
          x.parameters.forEach((p) => inner.add(normalizeName(p.name)));
          if (x.body) visit(x.body, inner);
          break;
        }
        case 'context': {
          const inner = new Set(names);
          for (const entry of x.entries) {
            if (entry.expression) visit(entry.expression, inner);
            if (entry.variable) inner.add(normalizeName(entry.variable.name));
          }
          break;
        }
        case 'invocation':
          if (x.callee) visit(x.callee, names);
          x.bindings.forEach((b) => b.expression && visit(b.expression, names));
          break;
        case 'list':
          x.items.forEach((i) => visit(i, names));
          break;
        case 'relation':
          x.rows.forEach((r) => r.cells.forEach((c) => visit(c, names)));
          break;
        case 'conditional':
          for (const p of [x.if, x.then, x.else]) if (p.expression) visit(p.expression, names);
          break;
        case 'filter': {
          if (x.in.expression) visit(x.in.expression, names);
          // In the test, the fields of an item are names too. Which fields an item has is not known here, so
          // the test is read for its grammar only.
          const inner = new Set(names);
          inner.add('item');
          open++;
          if (x.match.expression) visit(x.match.expression, inner);
          open--;
          break;
        }
        case 'for':
        case 'some':
        case 'every': {
          if (x.in.expression) visit(x.in.expression, names);
          const inner = new Set(names);
          inner.add(normalizeName(x.variable || 'item'));
          if (x.body.expression) visit(x.body.expression, inner);
          break;
        }
        case 'unsupported':
          if (!BOXED_KINDS.includes(x.elementName))
            issues.push({ severity: 'warning', code: 'UNSUPPORTED', message: `"${e.name}" uses a boxed "${x.elementName}" expression. It is kept in the file, but it cannot be evaluated yet.`, ...where });
          break;
      }
    };
    visit(expr, scope);
  }
}

import { BUILTINS } from './feel/builtins';
import { modelTypesOf, type FeelTypes, type FeelTypesOptions, type ModelTypes } from './type-check';
const isBuiltinName = (n: string) => Object.prototype.hasOwnProperty.call(BUILTINS, n);

const BOXED_KINDS = ['conditional', 'filter', 'for', 'some', 'every'];
const boxedCache = new WeakMap<XmlElement, Expression | null>();

/** Reads one part of a boxed conditional, filter or iterator (kept as raw XML in the model) as an expression. */
function boxedPart(xml: XmlElement, name: string): Expression | undefined {
  const holder = xml.children.find((c): c is XmlElement => isElement(c) && c.name === name);
  const inner = holder?.children.find(isElement);
  if (!inner) return undefined;
  if (!boxedCache.has(inner)) {
    const doc = el('definitions', { xmlns: DMN16.model, id: 'x', name: 'x', namespace: 'x' }, [el('decision', { id: 'd', name: 'd' }, [el('variable', { name: 'd' }), inner])]);
    const d = parseDmn(writeXml(doc)).model?.drgElements[0];
    boxedCache.set(inner, d && d.kind === 'decision' ? d.expression ?? null : null);
  }
  return boxedCache.get(inner) ?? undefined;
}

function kindWord(e: DrgElement): string {
  return { inputData: 'input data element', decision: 'decision', bkm: 'BKM', decisionService: 'decision service', knowledgeSource: 'knowledge source' }[e.kind];
}

function cellLabel(cell: Issue['cell'] | undefined): string {
  if (!cell) return '';
  const col = cell.column !== undefined ? `column ${cell.column + 1}` : '';
  switch (cell.part) {
    case 'input':
      return `Rule ${(cell.rule ?? 0) + 1}, input ${col}: `;
    case 'output':
      return `Rule ${(cell.rule ?? 0) + 1}, output ${col}: `;
    case 'inputExpression':
      return `Input ${col}: `;
    default:
      return `Output ${col}: `;
  }
}

/** Names that boxed expressions define (parameters, context entries, columns), so that the parser knows them. */
/**
 * Finds the keys of context literals in FEEL text, such as `{"recent claims": 1}` or `{net amount: 2}`.
 * Another expression can read such a key (`Profile.recent claims`), and the parser can only read a
 * name with spaces when it knows the name. So the keys of all expressions of the model are collected.
 */
function collectContextKeys(text: string, into: Set<string>) {
  if (!text.includes(':')) return;
  for (const m of text.matchAll(/"((?:[^"\\\n]|\\.)+)"\s*:/g)) into.add(m[1].replace(/\\(.)/g, '$1'));
  for (const m of text.matchAll(/[{,]\s*([\p{L}_][\p{L}\p{N}_]*(?:[ \t]+[\p{L}\p{N}_]+)+)\s*:/gu)) into.add(m[1]);
}

function collectExpressionNames(x: Expression, into: Set<string>) {
  switch (x.kind) {
    case 'literal':
      collectContextKeys(x.text, into);
      break;
    case 'function':
      x.parameters.forEach((p) => into.add(p.name));
      if (x.body) collectExpressionNames(x.body, into);
      break;
    case 'context':
      for (const e of x.entries) {
        if (e.variable) into.add(e.variable.name);
        if (e.expression) collectExpressionNames(e.expression, into);
      }
      break;
    case 'invocation':
      if (x.callee) collectExpressionNames(x.callee, into);
      for (const b of x.bindings) {
        into.add(b.parameter.name);
        if (b.expression) collectExpressionNames(b.expression, into);
      }
      break;
    case 'list':
      x.items.forEach((i) => collectExpressionNames(i, into));
      break;
    case 'relation':
      x.columns.forEach((c) => into.add(c.name));
      x.rows.forEach((r) => r.cells.forEach((c) => collectExpressionNames(c, into)));
      break;
    case 'decisionTable':
      x.outputs.forEach((o) => {
        if (o.name) into.add(o.name);
        if (o.defaultOutputEntry) collectContextKeys(o.defaultOutputEntry.text, into);
      });
      x.inputs.forEach((i) => collectContextKeys(i.expression.text, into));
      x.rules.forEach((r) => [...r.inputEntries, ...r.outputEntries].forEach((c) => collectContextKeys(c.text, into)));
      break;
    case 'conditional':
    case 'filter':
    case 'for':
    case 'some':
    case 'every':
      if (x.kind !== 'conditional' && x.kind !== 'filter' && x.variable) into.add(x.variable);
      for (const p of boxedParts(x)) if (p.part.expression) collectExpressionNames(p.part.expression, into);
      break;
    case 'unsupported': {
      const walk = (n: XmlElement) => {
        if (n.attributes.iteratorVariable) into.add(n.attributes.iteratorVariable);
        if (n.attributes.name) into.add(n.attributes.name);
        n.children.forEach((c) => (isElement(c) ? walk(c) : 'text' in c && collectContextKeys(c.text, into)));
      };
      walk(x.xml);
      break;
    }
  }
}

// ---------------------------------------------------------------- one evaluation run

class Run {
  inputs = new Map<string, FeelValue>();
  /** The inputs that got no value: the id for an input of the main model, the key for an imported one. */
  missing = new Set<string>();
  /** The value of each input that got one, as given, by its name in `inputsOf` (see `readInputs`). */
  given = new Map<string, unknown>();
  /** The keys of the input values that no input reads. */
  unknownKeys: string[] = [];
  overrides = new Map<string, FeelValue>();
  results = new Map<string, DecisionResult>();
  /** The decisions that ran inside the decision service call of this run that ended last (for `invoke`). */
  lastService?: Map<string, DecisionResult>;
  private visiting: string[] = [];
  private visitingNames: string[] = [];
  invocations: InvocationTrace[] = [];
  /** The calls and the rules of the table of each function, over all calls of the run. A run inside a decision service shares it. */
  functionRules = new Map<string, { calls: number; matched: Set<number>; selected: Set<number> }>();
  /** The rules of the table of each decision that matched and that gave the result, over every evaluation of the run. A run inside a decision service shares it. */
  decisionRules = new Map<string, { matched: Set<number>; selected: Set<number> }>();
  /** The trace of the table of the function body that ran last. `recorded` puts it on the call. */
  private lastTable: TableTrace | undefined;
  /** Problems of the graph itself (a broken link, a loop, a decision without logic), with the element they belong to. */
  structural: Issue[] = [];
  private caller: string | undefined;
  private functions = new Map<string, FeelValue>();
  /** Graph problems of each BKM (a broken knowledge line of its own or of a BKM it needs), by its key. */
  graphIssues = new Map<string, Issue[]>();
  private depth = 0;

  /**
   * The engine of the model whose logic is running now. It changes while the run goes through imported
   * models, because type names and requirement lines mean something else in each model.
   * A run inside a decision service shares it with the run that called the service.
   */
  private current: { engine: EngineImpl };
  private get engine(): EngineImpl {
    return this.current.engine;
  }

  constructor(engine: EngineImpl, public rt: Runtime, parent?: Run) {
    if (parent) this.current = parent.current;
    else {
      const current = (this.current = { engine });
      rt.resolveType = (name) => (current.engine.lookupType(name) ? (v) => current.engine.mismatch(v, name, rt, 0, true) === undefined : undefined);
    }
  }

  /** Runs `fn` as logic of the model of `unit`. */
  private within<T>(unit: EngineImpl, fn: () => T): T {
    const before = this.current.engine;
    this.current.engine = unit;
    try {
      return fn();
    } finally {
      this.current.engine = before;
    }
  }

  loadInputs(values: InputValues, issues: Issue[]) {
    const root = this.engine.root;
    const used = new Set<string>();
    for (const unit of root.units.values()) {
      for (const e of unit.model.drgElements) {
        if (e.kind !== 'inputData') continue;
        let raw: unknown;
        let found = false;
        let conflict = false;
        const take = (v: unknown, topKey: string) => {
          used.add(topKey);
          if (!found) {
            raw = v;
            found = true;
          } else if (!conflict) {
            try {
              conflict = JSON.stringify(v) !== JSON.stringify(raw);
            } catch {
              conflict = false;
            }
          }
        };
        if (unit === root) {
          used.add(e.name);
          used.add(e.id);
          raw = Object.prototype.hasOwnProperty.call(values, e.name) ? values[e.name] : values[e.id];
          found = own(values, e.name) || own(values, e.id);
        } else {
          // An input of an imported model is one input, also when the model is imported under two names.
          // Its value can be given by namespace, under each qualified name, or nested under the import names.
          const namespace = unit.model.namespace;
          for (const key of [`${namespace}#${e.id}`, `${namespace}#${e.name}`]) if (own(values, key)) take(values[key], key);
          for (const path of unit.paths) {
            const parts = path.filter((p) => p !== '');
            if (!parts.length) {
              // Imported without a name: the plain name, unless the main model has an element with that name.
              if (!root.byName.has(normalizeName(e.name)) && own(values, e.name)) take(values[e.name], e.name);
              continue;
            }
            const flat = [...parts, e.name].join('.');
            if (own(values, flat)) take(values[flat], flat);
            let node: unknown = values;
            for (const p of parts) node = own(node, p) ? node[p] : undefined;
            if (own(node, e.name)) take(node[e.name], parts[0]);
          }
        }
        if (!found) this.missing.add(unit === root ? e.id : unit.key(e.id));
        const label = unit.qualify(e.name);
        if (found && !this.given.has(label)) this.given.set(label, raw);
        const where: Where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
        if (conflict)
          issues.push({ severity: 'warning', code: 'INPUT_CONFLICT', message: `The input "${label}" got different values under different names. It is one input, so the first value is used.`, ...where });
        const value = unit.coerce(raw, e.variable.typeRef, label, (code, message, path) => issues.push({ severity: code === 'INPUT_FIELD' ? 'warning' : 'error', code, message, ...where, ...(path ? { path } : {}) }), this.rt);
        this.inputs.set(unit.key(e.id), value);
      }
    }
    // A value nested under an import name (`{ rates: { ... } }`) is not reported when a part of it is not used.
    for (const l of root.links) if (l.name !== '') used.add(l.name);
    for (const key of Object.keys(values)) {
      if (!used.has(key) && !root.findQualified(key)) {
        this.unknownKeys.push(key);
        issues.push({ severity: 'warning', code: 'UNKNOWN_INPUT', message: `The input value "${key}" is not used: the model has no input data element with this name.` });
      }
    }
  }

  /** Runs `fn` and marks the warnings it adds with the place they come from. */
  private at<T>(where: Where, source: string | undefined, fn: () => T): T {
    const start = this.rt.warnings.length;
    try {
      return fn();
    } finally {
      for (let i = start; i < this.rt.warnings.length; i++) {
        const w = this.rt.warnings[i] as StampedWarning;
        if (!w.where) {
          w.where = where;
          if (source !== undefined) w.source = source;
        }
      }
    }
  }

  issuesSince(start: number, self: Where, unit: EngineImpl): Issue[] {
    const out: Issue[] = [];
    const seen = new Set<string>();
    for (const w of this.rt.warnings.slice(start) as StampedWarning[]) {
      const where = w.where ?? self;
      let message = w.message;
      if (w.code === 'UNKNOWN_NAME') {
        const m = /^The name "(.*)" is not known here\.$/.exec(message);
        const home = where.modelNamespace === undefined ? unit.root : unit.units.get(where.modelNamespace) ?? unit;
        if (m && home.byName.has(m[1])) message += ` Draw a requirement line from "${m[1]}" to "${where.elementName}".`;
      }
      if (where.cell) message = cellLabel(where.cell) + message;
      const issue = warningToIssue({ ...w, message }, where);
      const key = JSON.stringify([issue.code, issue.message, issue.elementId, issue.cell, issue.span]);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(issue);
      }
    }
    return out;
  }

  private feel(text: string, mode: FeelMode, where: Where): Compiled {
    const c = this.engine.compile(text, mode);
    if (c.error) this.at(where, text, () => this.rt.warn(c.error!.code, c.error!.message, c.error!.span));
    return c;
  }

  private expr(text: string, scope: Scope, where: Where): FeelValue {
    if (!text.trim()) return null;
    const c = this.feel(text, 'expression', where);
    return c.node ? this.at(where, text, () => safely(() => evaluate(c.node!, scope, this.rt), this.rt)) : null;
  }

  // ------------------------------------------------------------ DRG

  /** Puts the value of a required element into `vars` under the name that the logic of `from` uses for it. */
  private bind(vars: Record<string, FeelValue>, from: EngineImpl, target: Ref, value: FeelValue) {
    const name = normalizeName(target.e.name);
    if (target.unit === from) {
      vars[name] = value;
      return;
    }
    for (const alias of from.aliasesOf(target.unit)) {
      if (alias === '') {
        // Imported without a name: the plain name, but an element of the model itself with that name wins.
        if (!from.byName.has(name)) vars[name] = value;
        continue;
      }
      // `rates.Base rate`: the import name is a context with the required elements of the imported model.
      const holder = vars[alias];
      const ctx: FeelContext = isContext(holder) ? holder : (vars[alias] = {});
      ctx[name] = value;
    }
  }

  decision(unit: EngineImpl, d: Decision): FeelValue {
    const id = unit.key(d.id);
    if (this.overrides.has(id)) return this.overrides.get(id)!;
    const done = this.results.get(id);
    if (done) return done.value;
    const where: Where = { elementId: id, elementName: d.name, ...unit.tag };
    const result: DecisionResult = { id, name: d.name, ...(unit === unit.root ? {} : { qualifiedName: unit.qualify(d.name), ...unit.tag }), value: null, json: null, issues: [] };
    if (this.visiting.includes(id)) return null;
    this.visiting.push(id);
    this.visitingNames.push(unit.qualify(d.name));
    const structural: Issue[] = [];
    const vars: Record<string, FeelValue> = {};
    const before = this.current.engine;
    this.current.engine = unit;
    try {
      for (const r of d.informationRequirements) {
        const ref = r.requiredInput ?? r.requiredDecision;
        if (ref === undefined) continue;
        const target = unit.resolve(ref);
        if (!target || (target.e.kind !== 'inputData' && target.e.kind !== 'decision')) {
          const problem =
            !target && ref.includes('#') ? unit.missingRef(ref, d.name) : { code: 'BROKEN_LINK', message: `"${d.name}" has a requirement line to "${ref}", but there is no input or decision with this id.` };
          if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: 'error', ...problem, ...where });
          continue;
        }
        const key = target.unit.key(target.e.id);
        if (target.e.kind === 'decision' && this.visiting.includes(key)) {
          const loop = [...this.visitingNames.slice(this.visiting.indexOf(key)), target.unit.qualify(target.e.name)];
          structural.push({ severity: 'error', code: 'CYCLE', message: `There is a loop in the requirements: ${loop.join(' → ')}. A decision cannot need itself.`, ...where });
          this.bind(vars, unit, target, null);
          continue;
        }
        this.bind(vars, unit, target, target.e.kind === 'inputData' ? (this.overrides.has(key) ? this.overrides.get(key)! : this.inputs.get(key) ?? null) : this.decision(target.unit, target.e));
      }
      this.knowledge(unit, d, vars, structural);
      const start = this.rt.warnings.length;
      let value: FeelValue = null;
      if (!d.expression) structural.push({ severity: 'error', code: 'NO_LOGIC', message: `The decision "${d.name}" has no logic yet, so it has no result.`, ...where });
      else if (structural.some((s) => s.code === 'IMPORT_MISSING' || s.code === 'IMPORT_NAMESPACE_MISMATCH')) {
        // Without the imported model the logic cannot be read (its names are not known), so it is not run.
      } else {
        const trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] } = {};
        const outer = this.caller;
        this.caller = id;
        try {
          value = this.at(where, undefined, () => this.expression(d.expression!, new Scope(vars), where, trace));
        } finally {
          this.caller = outer;
        }
        if (trace.table) {
          result.table = trace.table;
          // also for a run inside a decision service, whose result is not in the result of the evaluation
          let hits = this.decisionRules.get(id);
          if (!hits) this.decisionRules.set(id, (hits = { matched: new Set(), selected: new Set() }));
          for (const r of trace.table.matchedRules) hits.matched.add(r);
          for (const r of trace.table.selectedRules) hits.selected.add(r);
        }
        if (trace.entries) result.entries = trace.entries;
        value = this.fitType(value, d.variable.typeRef ?? expressionType(d.expression), `The result of "${d.name}"`, where);
      }
      result.value = value;
      result.json = toJson(value);
      result.issues = [...structural, ...this.issuesSince(start, where, unit)];
      this.structural.push(...structural);
    } finally {
      this.visiting.pop();
      this.visitingNames.pop();
      this.current.engine = before;
    }
    this.results.set(id, result);
    return result.value;
  }

  private fitType(value: FeelValue, typeRef: string | undefined, what: string, where: Where): FeelValue {
    const fit = this.engine.fitValue(value, typeRef, this.rt);
    if ('value' in fit) return fit.value;
    // The DMN standard says: a value that does not fit its type becomes null.
    return this.at(where, undefined, () => this.rt.warn('TYPE_MISMATCH', `${what} does not fit its type ${typeRef}: ${fit.mismatch}. So the result is null.`, undefined));
  }

  /** Puts the functions that an element may call (BKMs, decision services) into `vars`. */
  private knowledge(unit: EngineImpl, e: Decision | BusinessKnowledgeModel, vars: Record<string, FeelValue>, structural: Issue[]) {
    for (const k of e.knowledgeRequirements) {
      const target = unit.resolve(k.requiredKnowledge);
      if (!target || (target.e.kind !== 'bkm' && target.e.kind !== 'decisionService')) {
        const problem =
          !target && k.requiredKnowledge.includes('#')
            ? unit.missingRef(k.requiredKnowledge, e.name)
            : { code: 'BROKEN_LINK', message: `"${e.name}" has a knowledge line to "${k.requiredKnowledge}", but there is no BKM or decision service with this id.` };
        if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: 'error', ...problem, elementId: unit.key(e.id), elementName: e.name, ...unit.tag });
        continue;
      }
      this.bind(vars, unit, target, this.callable(target.unit, target.e));
      for (const s of this.graphIssues.get(target.unit.key(target.e.id)) ?? []) {
        if (!structural.some((x) => x.code === s.code && x.message === s.message)) structural.push(s);
      }
    }
  }

  /** Wraps a BKM or decision service function so that each call is written to the trace. */
  private recorded(unit: EngineImpl, e: BusinessKnowledgeModel | DecisionService, params: string[], invoke: (args: FeelValue[]) => FeelValue): FeelFunction {
    return new FeelFunction(e.name, params, (args) => {
      this.lastTable = undefined;
      const value = invoke(args);
      const table = this.lastTable as TableTrace | undefined;
      this.lastTable = undefined;
      // every call counts here, also when the list of calls is full
      const key = unit.key(e.id);
      let hits = this.functionRules.get(key);
      if (!hits) this.functionRules.set(key, (hits = { calls: 0, matched: new Set(), selected: new Set() }));
      hits.calls++;
      if (table) {
        for (const r of table.matchedRules) hits.matched.add(r);
        for (const r of table.selectedRules) hits.selected.add(r);
      }
      if (this.invocations.length < 500) {
        const named: Record<string, unknown> = {};
        params.forEach((p, i) => (named[p] = toJson(args[i] ?? null)));
        this.invocations.push({ elementId: unit.key(e.id), elementName: e.name, ...unit.tag, ...(this.caller ? { callerId: this.caller } : {}), arguments: named, value, json: toJson(value), ...(table ? { table } : {}) });
      }
      return value;
    });
  }

  callable(unit: EngineImpl, e: BusinessKnowledgeModel | DecisionService): FeelValue {
    const id = unit.key(e.id);
    const cached = this.functions.get(id);
    if (cached !== undefined) return cached;
    const where: Where = { elementId: id, elementName: e.name, ...unit.tag };
    let fn: FeelValue;
    if (e.kind === 'bkm') {
      const logic = e.encapsulatedLogic;
      if (!logic || !logic.body) {
        fn = this.recorded(unit, e, [], () => this.at(where, undefined, () => this.rt.warn('NO_LOGIC', `The BKM "${e.name}" has no logic yet, so a call gives null.`, undefined)));
      } else {
        const vars: Record<string, FeelValue> = {};
        const structural: Issue[] = [];
        // Register first, so that a BKM can call itself.
        const holder: { fn?: FeelFunction } = {};
        const self = this.recorded(unit, e, logic.parameters.map((p) => normalizeName(p.name)), (args) => holder.fn!.invoke(args));
        this.functions.set(id, self);
        vars[normalizeName(e.name)] = self;
        this.knowledge(unit, e, vars, structural);
        // Kept for every element that uses this BKM: a function is made once, but each caller must report the problem.
        this.graphIssues.set(id, structural);
        // The body runs as logic of the model that the BKM belongs to, also when another model calls it.
        holder.fn = this.within(unit, () => this.functionValue(e.name, logic, new Scope(vars), where));
        return self;
      }
    } else {
      // The DMN standard gives the order of the parameters: the input data first, then the input decisions.
      const ids = [...e.inputData, ...e.inputDecisions];
      const targets = ids.map((ref) => unit.resolve(ref));
      const params = ids.map((ref, i) => normalizeName(targets[i]?.e.name ?? ref));
      fn = this.recorded(unit, e, params, (args) =>
        this.within(unit, () => {
          const inner = new Run(unit, this.rt, this);
          inner.inputs = this.inputs;
          inner.invocations = this.invocations;
          inner.functionRules = this.functionRules;
          inner.decisionRules = this.decisionRules;
          inner.caller = this.caller;
          const byName = (args as FeelValue[] & { names?: string[] }).names !== undefined;
          if (args.length > ids.length || (args.length < ids.length && !byName))
            return this.at(where, undefined, () =>
              this.rt.warn('BAD_ARGUMENT', `"${e.name}" takes ${ids.length} value${ids.length === 1 ? '' : 's'} (${params.join(', ') || 'none'}), but the call gives ${args.length}. So the call gives null.`, undefined),
            );
          for (let i = 0; i < ids.length; i++) {
            let value = args[i] ?? null;
            const target = targets[i];
            const owner = target?.unit ?? unit;
            const typeRef = target && (target.e.kind === 'inputData' || target.e.kind === 'decision') ? target.e.variable.typeRef : undefined;
            if (value !== null && typeRef) {
              // The same check as for the parameters of a BKM: a value that does not fit makes the call give null.
              if (Array.isArray(value) && value.length === 1 && !owner.isCollectionType(typeRef) && owner.mismatch(value[0], typeRef, this.rt) === undefined) value = value[0];
              else if (!Array.isArray(value) && owner.isCollectionType(typeRef) && owner.mismatch([value], typeRef, this.rt) === undefined) value = [value];
              const m = owner.mismatch(value, typeRef, this.rt);
              if (m)
                return this.at(where, undefined, () =>
                  this.rt.warn('BAD_ARGUMENT', `"${e.name}" was called with a value that does not fit "${params[i]}" of type ${typeRef}: ${m}. So the call gives null.`, undefined),
                );
            }
            inner.overrides.set(target ? target.unit.key(target.e.id) : ids[i], value);
          }
          const out: FeelContext = {};
          const outputs = e.outputDecisions.map((ref) => ({ ref, target: unit.resolve(ref) }));
          // Each output has the name of its decision. When an output decision of an imported model has the same name
          // as another output, its value has the name with the import name ("other.Out"), so that no value is lost.
          const count = new Map<string, number>();
          for (const { target } of outputs) if (target?.e.kind === 'decision') count.set(target.e.name, (count.get(target.e.name) ?? 0) + 1);
          for (const { ref, target } of outputs) {
            if (!target || target.e.kind !== 'decision') {
              this.at(where, undefined, () => this.rt.warn('BROKEN_LINK', `The decision service "${e.name}" has an output decision "${ref}" that does not exist.`, undefined));
              continue;
            }
            const alias = target.unit === unit ? '' : unit.aliasesOf(target.unit).find((a) => a !== '') ?? '';
            const key = (count.get(target.e.name) ?? 0) > 1 && alias ? `${alias}.${target.e.name}` : target.e.name;
            out[key] = inner.decision(target.unit, target.e);
          }
          // The decisions inside the service ran in a run of their own. Their graph problems must reach the caller,
          // or a service with a broken link would look fine.
          for (const s of inner.structural)
            this.at(
              { elementId: s.elementId, elementName: s.elementName, ...(s.modelNamespace !== undefined ? { importName: s.importName, modelNamespace: s.modelNamespace } : {}) },
              undefined,
              () => this.rt.warn(s.code, s.message, undefined),
            );
          this.lastService = inner.results;
          const keys = Object.keys(out);
          // Since 1.19 the result has the type of the service, as the result of a decision has its type: a date for
          // a "date and time" becomes a date and time, and a value that does not fit becomes null with a warning.
          return this.fitType(keys.length === 1 ? out[keys[0]] : out, e.variable?.typeRef, `The result of the decision service "${e.name}"`, where);
        }),
      );
    }
    this.functions.set(id, fn);
    return fn;
  }

  private functionValue(name: string, def: FunctionDefinition, scope: Scope, where: Where): FeelFunction {
    const params = def.parameters.map((p) => normalizeName(p.name));
    // The function belongs to the model whose logic made it. Its types are the types of that model.
    const home = this.engine;
    const call = (args: FeelValue[]): FeelValue => {
      if (def.functionKind && def.functionKind !== 'FEEL')
        return this.at(where, undefined, () => this.rt.warn('UNSUPPORTED', `"${name}" is a ${def.functionKind} function. Only FEEL functions can be evaluated.`, undefined));
      if (!def.body) return null;
      if (this.depth > 150) return this.at(where, undefined, () => this.rt.warn('RECURSION', `"${name}" calls itself too many times (more than 150 levels).`, undefined));
      const vars: Record<string, FeelValue> = {};
      for (let i = 0; i < params.length; i++) {
        let value = args[i] ?? null;
        const typeRef = def.parameters[i].typeRef;
        if (value !== null && typeRef) {
          // The same conversions as for a result: one item for a list of one, and a list of one for one item.
          if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && this.engine.mismatch(value[0], typeRef, this.rt) === undefined) value = value[0];
          else if (!Array.isArray(value) && this.engine.isCollectionType(typeRef) && this.engine.mismatch([value], typeRef, this.rt) === undefined) value = [value];
          value = dateAsDateTime(value, typeRef);
          const m = this.engine.mismatch(value, typeRef, this.rt);
          // The DMN standard says: a call with an argument that does not fit its parameter type gives null.
          if (m)
            return this.at(where, undefined, () =>
              this.rt.warn('BAD_ARGUMENT', `"${name}" was called with a value that does not fit the parameter "${def.parameters[i].name}" of type ${typeRef}: ${m}. So the call gives null.`, undefined),
            );
        }
        vars[params[i]] = value;
      }
      this.depth++;
      try {
        const trace: { table?: TableTrace } = {};
        const result = this.at(where, undefined, () => this.expression(def.body!, new Scope(vars, scope), where, trace));
        // Set after the body: a call inside the body has set and read its own trace by now.
        this.lastTable = trace.table;
        // A function body with a declared type: the result must fit it, as for a decision.
        // The type can be written on the body or on the function itself.
        return this.fitType(this.fitType(result, def.body!.typeRef, `The result of "${name}"`, where), def.typeRef, `The result of "${name}"`, where);
      } finally {
        this.depth--;
      }
    };
    return new FeelFunction(name, params, (args) => (this.engine === home ? call(args) : this.within(home, () => call(args))));
  }

  // ------------------------------------------------------------ boxed expressions

  /** Evaluates an expression and checks the result against the type that the expression declares for itself. */
  private expression(x: Expression, scope: Scope, where: Where, trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] }): FeelValue {
    const value = this.expressionValue(x, scope, where, trace);
    // For a function the declared type is the type of its result, which is checked when it is called.
    return x.typeRef && x.kind !== 'function' ? this.fitType(value, x.typeRef, `The value of an expression in "${where.elementName}"`, where) : value;
  }

  private expressionValue(x: Expression, scope: Scope, where: Where, trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] }): FeelValue {
    switch (x.kind) {
      case 'literal':
        if (!x.text.trim()) return this.at(where, undefined, () => this.rt.warn('EMPTY_EXPRESSION', `"${where.elementName}" has an empty expression, so the result is null.`, undefined));
        return this.expr(x.text, scope, where);
      case 'decisionTable':
        return this.table(x, scope, where, trace);
      case 'function':
        return this.functionValue(where.elementName ?? 'function', x, scope, where);
      case 'context': {
        const ctx: FeelContext = {};
        const inner = new Scope(ctx, scope);
        const entries: { name: string; value: FeelValue; json: unknown }[] = (trace.entries = []);
        for (const entry of x.entries) {
          const v = entry.expression ? this.expression(entry.expression, inner, where, {}) : null;
          if (!entry.variable) {
            entries.push({ name: '', value: v, json: toJson(v) });
            return v;
          }
          const fitted = this.fitType(v, entry.variable.typeRef, `The context entry "${entry.variable.name}"`, where);
          ctx[normalizeName(entry.variable.name)] = fitted;
          entries.push({ name: entry.variable.name, value: fitted, json: toJson(fitted) });
        }
        return ctx;
      }
      case 'invocation': {
        const fn = x.callee ? this.expression(x.callee, scope, where, {}) : null;
        if (!(fn instanceof FeelFunction)) {
          const name = x.callee?.kind === 'literal' ? x.callee.text : 'the function';
          return this.at(where, undefined, () => this.rt.warn('NOT_A_FUNCTION', `The invocation in "${where.elementName}" calls "${name}", but that is not a function that is known here.`, undefined));
        }
        // A built-in function can have more than one list of parameters (date(from) and date(year, month, day)):
        // the list that has every name of the bindings is used, as in a FEEL call with names.
        const signatures = (fn as FeelFunction & { signatures?: string[][] }).signatures ?? [fn.parameters];
        const names = x.bindings.map((b) => normalizeName(b.parameter.name));
        const parameters = signatures.find((s) => names.every((n) => s.includes(n))) ?? fn.parameters;
        const args = parameters.map(() => null as FeelValue);
        let last = -1;
        for (const b of x.bindings) {
          const at = parameters.indexOf(normalizeName(b.parameter.name));
          const v = b.expression ? this.expression(b.expression, scope, where, {}) : null;
          if (at < 0)
            this.at(where, undefined, () => this.rt.warn('BAD_ARGUMENT', `"${fn.name}" has no parameter "${b.parameter.name}". Its parameters are: ${signatures.map((s) => s.join(', ') || '(none)').join(' or ')}.`, undefined));
          else { args[at] = v; last = Math.max(last, at); }
        }
        // A built-in function knows a parameter at the end that is left out from one that is null (the scale of
        // `floor`), as in a FEEL call with names: a parameter at the end with no binding is left out.
        if ((fn as FeelFunction & { signatures?: string[][] }).signatures) args.length = last + 1;
        return fn.invoke(args);
      }
      case 'list':
        return x.items.map((i) => this.expression(i, scope, where, {}));
      case 'relation':
        return x.rows.map((r) => {
          const row: FeelContext = {};
          x.columns.forEach((c, i) => {
            const v = r.cells[i] ? this.expression(r.cells[i], scope, where, {}) : null;
            row[normalizeName(c.name)] = this.fitType(v, c.typeRef, `The value in the relation column "${c.name}"`, where);
          });
          return row;
        });
      case 'conditional':
      case 'filter':
      case 'for':
      case 'some':
      case 'every': {
        const parts = boxedParts(x);
        const variable = x.kind === 'conditional' || x.kind === 'filter' ? '' : x.variable;
        return this.boxed(x.kind, variable, (name) => parts.find((p) => p.name === (name === 'return' || name === 'satisfies' ? 'body' : name))?.part.expression, scope, where, trace);
      }
      case 'unsupported':
        return this.boxed(x.elementName, x.xml.attributes.iteratorVariable ?? '', (name) => boxedPart(x.xml, name), scope, where, {});
    }
  }

  /**
   * A boxed conditional, filter or loop. `part` gives the expression of a box by its name in the file
   * (if, then, else, in, match, return, satisfies). The trace gets the values of the boxes that give one value:
   * the test of an `if` and the branch that ran, and the list of a filter or a loop.
   */
  private boxed(
    kind: string,
    iterator: string,
    part: (name: string) => Expression | undefined,
    scope: Scope,
    where: Where,
    trace: { entries?: { name: string; value: FeelValue; json: unknown }[] },
  ): FeelValue {
    const entries: { name: string; value: FeelValue; json: unknown }[] = (trace.entries = []);
    const seen = (name: string, v: FeelValue) => {
      entries.push({ name, value: v, json: toJson(v) });
      return v;
    };
    const x = { elementName: kind };
    const run = (e: Expression | undefined, s: Scope) => (e ? this.expression(e, s, where, {}) : null);
    const variable = normalizeName(iterator || 'item');
    const notBoolean = (what: string, v: FeelValue) =>
      this.at(where, undefined, () => this.rt.warn('BAD_CONDITION', `${what} must give true or false, but it gave ${formatValue(v)}. So the result is null.`, undefined));
    const items = (): FeelValue[] | null => {
      const v = seen('in', run(part('in'), scope));
      return v === null ? null : Array.isArray(v) ? v : [v];
    };
    switch (x.elementName) {
      case 'conditional': {
        const c = seen('if', run(part('if'), scope));
        if (c !== null && typeof c !== 'boolean') return notBoolean('The condition of the boxed "if"', c);
        return seen(c === true ? 'then' : 'else', run(c === true ? part('then') : part('else'), scope));
      }
      case 'filter': {
        const list = items();
        if (!list) return null;
        const kept: FeelValue[] = [];
        for (const item of list) {
          const m = run(part('match'), new Scope(isContext(item) ? { item, ...item } : { item }, scope));
          if (m !== null && typeof m !== 'boolean') return notBoolean('The test of the boxed filter', m);
          if (m === true) kept.push(item);
        }
        return kept;
      }
      case 'for': {
        const list = items();
        return list && list.map((item) => run(part('return'), new Scope({ [variable]: item }, scope)));
      }
      case 'some':
      case 'every': {
        const list = items();
        if (!list) return null;
        const results = list.map((item) => run(part('satisfies'), new Scope({ [variable]: item }, scope)));
        const odd = results.find((r) => r !== null && typeof r !== 'boolean');
        if (odd !== undefined) return notBoolean(`The test of the boxed "${x.elementName}"`, odd);
        const want = x.elementName === 'every';
        if (results.some((r) => r === !want)) return !want;
        return results.every((r) => r === want) ? want : null;
      }
    }
    return this.at(where, undefined, () => this.rt.warn('UNSUPPORTED', `"${where.elementName}" uses a boxed "${x.elementName}" expression. It cannot be evaluated yet.`, undefined));
  }

  // ------------------------------------------------------------ decision tables

  private table(t: DecisionTable, scope: Scope, where: Where, trace: { table?: TableTrace }): FeelValue {
    const rt = this.rt;
    const cell = (c: Issue['cell']): Where => ({ ...where, cell: c });
    const inputValues = t.inputs.map((i, column) => this.expr(i.expression.text, scope, cell({ column, part: 'inputExpression' })));
    const cellMatches: (boolean | null)[][] = [];
    const matched: number[] = [];
    t.rules.forEach((rule, r) => {
      const row: (boolean | null)[] = [];
      let all = true;
      for (let column = 0; column < t.inputs.length; column++) {
        const text = rule.inputEntries[column]?.text ?? '';
        let m: boolean | null = true;
        if (text.trim() !== '' && text.trim() !== '-') {
          const w = cell({ rule: r, column, part: 'input' });
          const c = this.feel(text, 'unaryTests', w);
          m = c.node ? this.at(w, text, () => evaluateTests(c.node!, inputValues[column], scope, rt)) : null;
        }
        row.push(m);
        if (m !== true) all = false;
      }
      cellMatches.push(row);
      if (all) matched.push(r);
    });

    const outputOf = (r: number): FeelValue => {
      const values = t.outputs.map((o, column) => {
        const w = cell({ rule: r, column, part: 'output' });
        const v = this.expr(t.rules[r].outputEntries[column]?.text ?? '', scope, w);
        return this.fitType(v, o.typeRef, 'The output', w);
      });
      return this.combine(t.outputs, values);
    };
    const info: TableTrace = { hitPolicy: t.hitPolicy + (t.hitPolicy === 'COLLECT' && t.aggregation ? ` ${t.aggregation}` : ''), inputValues, matchedRules: matched, selectedRules: matched, cellMatches, usedDefault: false };
    trace.table = info;
    const fail = (code: string, message: string): null => {
      info.selectedRules = [];
      return this.at(where, undefined, () => rt.warn(code, message, undefined));
    };

    const multi = t.hitPolicy === 'COLLECT' || t.hitPolicy === 'RULE ORDER' || t.hitPolicy === 'OUTPUT ORDER';
    if (matched.length === 0) {
      info.usedDefault = true;
      if (t.hitPolicy === 'COLLECT' && t.aggregation === 'COUNT') return 0;
      const defaults = t.outputs.map((o, column) => {
        if (!o.defaultOutputEntry) return null;
        const w = cell({ column, part: 'defaultOutput' });
        return this.fitType(this.expr(o.defaultOutputEntry.text, scope, w), o.typeRef, 'The default output', w);
      });
      const hasDefault = t.outputs.some((o) => o.defaultOutputEntry?.text.trim());
      // With an aggregation (SUM, MIN, MAX) the default output is the result when no rule matches.
      if (multi) return t.aggregation ? (hasDefault ? this.combine(t.outputs, defaults) : null) : hasDefault ? [this.combine(t.outputs, defaults)] : [];
      if (hasDefault) return this.combine(t.outputs, defaults);
      this.at(where, undefined, () =>
        rt.warn(
          'NO_RULE_MATCHED',
          `No rule of "${where.elementName}" matches these inputs (${t.inputs.map((i, n) => `${i.expression.text} = ${formatValue(inputValues[n])}`).join(', ')}), so the result is null.`,
          undefined,
        ),
      );
      return null;
    }

    switch (t.hitPolicy) {
      case 'UNIQUE':
        if (matched.length > 1)
          return fail('HIT_POLICY_UNIQUE', `Rules ${ruleNumbers(matched)} of "${where.elementName}" all match. With hit policy UNIQUE only one rule may match, so the result is null.`);
        return outputOf(matched[0]);
      case 'FIRST':
        info.selectedRules = [matched[0]];
        return outputOf(matched[0]);
      case 'ANY': {
        const outputs = matched.map(outputOf);
        if (outputs.some((o) => feelEquals(o, outputs[0]) !== true))
          return fail('HIT_POLICY_ANY', `Rules ${ruleNumbers(matched)} of "${where.elementName}" match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.`);
        return outputs[0];
      }
      case 'PRIORITY':
      case 'OUTPUT ORDER': {
        const order = this.priorityOrder(t, matched, scope, where, outputOf);
        if (!order) return fail('HIT_POLICY_PRIORITY', `Hit policy ${t.hitPolicy} of "${where.elementName}" needs a list of output values. The order of the list is the priority.`);
        if (t.hitPolicy === 'PRIORITY') {
          info.selectedRules = [order[0].rule];
          return order[0].value;
        }
        info.selectedRules = order.map((o) => o.rule);
        return order.map((o) => o.value);
      }
      case 'RULE ORDER':
        return matched.map(outputOf);
      case 'COLLECT': {
        const outputs = matched.map(outputOf);
        if (!t.aggregation) return outputs;
        if (t.aggregation === 'COUNT') return outputs.length;
        if (t.outputs.length > 1) return fail('HIT_POLICY_COLLECT', `Hit policy COLLECT with ${t.aggregation} works only with one output column.`);
        if (t.aggregation === 'SUM') {
          if (!outputs.every((o) => isNum(o))) return fail('HIT_POLICY_COLLECT', `COLLECT with SUM needs numbers, but the matching rules of "${where.elementName}" give ${formatValue(outputs)}.`);
          return (outputs as Num[]).reduce<Num | null>((a, b) => (a === null ? null : numAdd(a, b)), 0);
        }
        let best = outputs[0];
        for (const o of outputs) {
          const c = o === null || best === null ? null : feelCompare(o, best);
          if (c === null) return fail('HIT_POLICY_COLLECT', `COLLECT with ${t.aggregation} cannot compare the outputs ${formatValue(outputs)} of "${where.elementName}".`);
          if (t.aggregation === 'MIN' ? c < 0 : c > 0) best = o;
        }
        return best;
      }
    }
  }

  private combine(outputs: TableOutput[], values: FeelValue[]): FeelValue {
    if (outputs.length === 1) return values[0];
    const ctx: FeelContext = {};
    outputs.forEach((o, i) => (ctx[normalizeName(o.name ?? `output ${i + 1}`)] = values[i]));
    return ctx;
  }

  /** Sorts the matching rules by the priority of their outputs (the order of the output values lists). */
  private priorityOrder(t: DecisionTable, matched: number[], scope: Scope, where: Where, outputOf: (r: number) => FeelValue) {
    const lists = t.outputs.map((o, column) => {
      const text = o.outputValues?.text ?? '';
      if (!text.trim()) return undefined;
      const w: Where = { ...where, cell: { column, part: 'defaultOutput' } };
      const c = this.feel(text, 'unaryTests', w);
      if (!c.node || c.node.type !== 'unaryTests') return undefined;
      const tests = c.node.tests;
      return this.at(w, text, () => tests.map((n) => evaluate(n, scope, this.rt)));
    });
    if (!lists.some((l) => l)) return undefined;
    const rank = (value: FeelValue): number[] =>
      lists.map((l, i) => {
        if (!l) return 0;
        const v = t.outputs.length === 1 ? value : isContext(value) ? value[normalizeName(t.outputs[i].name ?? `output ${i + 1}`)] ?? null : null;
        const at = l.findIndex((x) => feelEquals(x, v) === true);
        return at < 0 ? Number.MAX_SAFE_INTEGER : at;
      });
    return matched
      .map((rule) => {
        const value = outputOf(rule);
        return { rule, value, rank: rank(value) };
      })
      .sort((a, b) => {
        for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
        return a.rule - b.rule;
      });
  }
}

function expressionType(x: Expression): string | undefined {
  return x.typeRef;
}

// Re-exported so that hosts can make values without reaching into the FEEL folder.
export { FeelDate, FeelDateTime, FeelTime, FeelDTDuration, FeelYMDuration };
