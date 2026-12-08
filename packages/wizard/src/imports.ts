/**
 * Imported models. A DMN model can import other models (`<import name="rates" namespace="..."/>`) and
 * use their inputs, decisions, functions and types under qualified names (`rates.Customer`).
 *
 * The wizard does not read files. The host gives the imported models with the `imports` option
 * (`validateWizard`, `mountWizard`, `compileWizard`): a list of DMN XML texts or of models that are read
 * already. Models that the imported models import must be in the list too. `engineWithImports` then
 * makes an engine that knows them, so the rest of the wizard works as it does for one model.
 */
import type { EngineApi, EngineItemDefinition, EngineModel } from './types';

/** The imported models: DMN XML texts or parsed models, in any order. */
export type WizardImports = ReadonlyArray<string | EngineModel>;

interface ImportOfModel { name?: string; namespace?: string; importType?: string }
type ModelWithImports = EngineModel & { namespace?: string; imports?: ImportOfModel[] };

const SIMPLE = new Set(['number', 'string', 'boolean', 'date', 'time', 'date and time', 'dateTime', 'days and time duration', 'years and months duration', 'dayTimeDuration', 'yearMonthDuration', 'Any']);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Reads the imported models and puts them by namespace. A text that is not DMN is left out: the model check reports the missing import. */
export function importsByNamespace(engine: EngineApi, imports: WizardImports | undefined | null): Record<string, EngineModel> {
  const out: Record<string, EngineModel> = {};
  for (const item of imports ?? []) {
    let model: ModelWithImports | undefined;
    if (typeof item === 'string') {
      try { model = engine.parseDmn(item).model as ModelWithImports | undefined; } catch { model = undefined; }
    } else model = item as ModelWithImports;
    if (model && typeof model.namespace === 'string' && model.namespace && !has(out, model.namespace)) out[model.namespace] = model;
  }
  return out;
}

/**
 * The types of the imported models, with the names that the importing model uses for them
 * (`rates.tCustomer`). The type names inside each type are written the same way.
 */
export function importedTypes(model: EngineModel, byNamespace: Record<string, EngineModel>): EngineItemDefinition[] {
  const out = new Map<string, EngineItemDefinition>();
  const visit = (from: ModelWithImports, prefix: string, seen: string[]) => {
    for (const imp of from.imports ?? []) {
      const ns = imp.namespace ?? '';
      if (!ns || seen.includes(ns) || !has(byNamespace, ns)) continue;
      const owner = byNamespace[ns] as ModelWithImports;
      const name = [prefix, (imp.name ?? '').trim()].filter(Boolean).join('.');
      const own = new Set((owner.itemDefinitions ?? []).map((d) => d.name));
      const nested = new Set<string>();
      visit(owner, name, [...seen, ns]);
      for (const key of out.keys()) if (name && key.startsWith(name + '.')) nested.add(key.slice(name.length + 1));
      const ref = (typeRef: string | undefined) => (typeRef && name && !SIMPLE.has(typeRef) && (own.has(typeRef) || nested.has(typeRef)) ? `${name}.${typeRef}` : typeRef);
      const copy = (d: EngineItemDefinition, top: boolean): EngineItemDefinition => ({ ...d, name: top && name ? `${name}.${d.name}` : d.name, typeRef: ref(d.typeRef), components: (d.components ?? []).map((c) => copy(c, false)) });
      for (const d of owner.itemDefinitions ?? []) {
        const q = copy(d, true);
        if (!out.has(q.name)) out.set(q.name, q);
      }
    }
  };
  visit(model as ModelWithImports, '', [(model as ModelWithImports).namespace ?? '']);
  return [...out.values()];
}

/**
 * An engine that knows the imported models: `createEngine` and `validateModel` get them, and
 * `importedTypes(model)` gives their types for the form fields. Without imports, the engine itself is returned.
 */
export function engineWithImports(engine: EngineApi, imports: WizardImports | undefined | null): EngineApi {
  if (!imports || !imports.length) return engine;
  const byNamespace = importsByNamespace(engine, imports);
  if (!Object.keys(byNamespace).length) return engine;
  const version = (engine as { ENGINE_VERSION?: unknown }).ENGINE_VERSION;
  return {
    parseDmn: (xml) => engine.parseDmn(xml),
    formatValue: (value) => engine.formatValue(value),
    createEngine: (model, options) => engine.createEngine(model, { ...(options ?? {}), imports: byNamespace }),
    validateModel: (model, options) => engine.validateModel(model, { ...(options ?? {}), imports: byNamespace }),
    importedTypes: (model) => importedTypes(model, byNamespace),
    importedModel: (namespace) => (has(byNamespace, namespace) ? byNamespace[namespace] : undefined),
    ...(engine.evaluateFeel ? { evaluateFeel: engine.evaluateFeel.bind(engine) } : {}),
    ...(engine.unknownNamesInFeel ? { unknownNamesInFeel: engine.unknownNamesInFeel.bind(engine) } : {}),
    // the version of the engine goes into the Submit message
    ...(typeof version === 'string' ? { ENGINE_VERSION: version } : {}),
  };
}
