/**
 * Imported models: the models that the open model imports, and how their elements and types are seen
 * from the open model. No engine calls, no UI.
 *
 * - The loaded models are kept here by namespace (the store fills this in). They are read-only.
 * - An element of an imported model has the id `namespace#id` (the same text as the `href` of a
 *   requirement line) and the qualified name `importName.name`, for example `rates.Base rate`.
 * - A type of an imported model is written `importName.typeName`, for example `rates.tCustomer`.
 */
import type { DmnImport, DmnModel, DrgElement, ItemDefinition } from '../engine';

const DMN_MODEL_NS = /\/spec\/DMN\/\d{8}\/(MODEL\/?|dmn\.xsd)$/i;

let models: Record<string, DmnModel> = {};
let version = 0;
let viewCache = new WeakMap<DmnModel, Map<string, ImportedNode>>();
let typeCache = new WeakMap<DmnModel, Map<string, ItemDefinition>>();

/** The loaded imported models, by namespace. This is what the engine gets as `{ imports }`. */
export const importedModels = (): Record<string, DmnModel> => models;
/** Counts the changes of the loaded models. Caches that depend on them compare it. */
export const importsVersion = () => version;
/** Replace all loaded imported models. */
export function setImportedModels(next: Record<string, DmnModel>) {
  models = next;
  version++;
  viewCache = new WeakMap();
  typeCache = new WeakMap();
}
/** Add one loaded model (for an import that is being added). */
export function addImportedModel(model: DmnModel) {
  setImportedModels({ ...models, [model.namespace]: model });
}

/** Is this an import of a DMN model? An import can also point to other things, for example a PMML file. */
export function isDmnImport(imp: DmnImport): boolean {
  const type = (imp.importType ?? '').trim();
  return type === '' || DMN_MODEL_NS.test(type);
}
/** The imports of a model that point to other DMN models. */
export const dmnImports = (model: DmnModel): DmnImport[] => (model.imports ?? []).filter(isDmnImport);

export interface ImportedInfo {
  /** The name of the import, for example `rates`. Empty for an import without a name. */
  importName: string;
  namespace: string;
  /** The id and the name inside the imported model. */
  localId: string;
  localName: string;
  /** True when the model is not loaded, or it has no element with this id. */
  missing?: boolean;
  /** The other qualified names of the element, when the open model imports its model under more than one name. */
  alsoAs?: string[];
}
/** An element of an imported model as the open model sees it. It cannot be changed. */
export type ImportedNode = DrgElement & { imported: ImportedInfo };

export const isImportedId = (id: string | null | undefined): boolean => !!id && id.includes('#');
export function splitRef(id: string): { namespace: string; localId: string } {
  const at = id.lastIndexOf('#');
  return { namespace: id.slice(0, at), localId: id.slice(at + 1) };
}
export const importedId = (namespace: string, localId: string) => `${namespace}#${localId}`;
export const qualify = (importName: string, name: string) => (importName ? `${importName}.${name}` : name);
/** The import info of a node, when it is an element of an imported model. */
export const importedInfo = (node: unknown): ImportedInfo | undefined => (node && typeof node === 'object' ? (node as { imported?: ImportedInfo }).imported : undefined);
/**
 * An id that an element writes (a requirement, a member of a decision service), as the open model writes it.
 * An element of an imported model writes the ids of its own model without the namespace.
 */
export const idSeenFrom = (node: unknown, id: string): string => { const info = importedInfo(node); return info && !id.includes('#') ? importedId(info.namespace, id) : id; };
/** The import of a model for a namespace (the first one, when the model is imported under two names). */
export const importFor = (model: DmnModel, namespace: string): DmnImport | undefined => dmnImports(model).find(i => i.namespace === namespace);
/** The loaded model of an import. */
export const modelOfImport = (imp: DmnImport | undefined): DmnModel | undefined => (imp && Object.prototype.hasOwnProperty.call(models, imp.namespace) ? models[imp.namespace] : undefined);

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) freeze(v);
  }
  return value;
}

const BUILTIN = new Set(['number', 'string', 'boolean', 'date', 'time', 'date and time', 'dateTime', 'days and time duration', 'years and months duration', 'dayTimeDuration', 'yearMonthDuration', 'Any', 'context', 'list', 'function', 'range', 'Null']);

/** A typeRef that is written inside the model `owner`, as it must be written in a model that imports `owner` under `prefix`. */
function qualifyTypeRef(owner: DmnModel, prefix: string, typeRef: string | undefined): string | undefined {
  if (!typeRef || !prefix || BUILTIN.has(typeRef)) return typeRef;
  if (owner.itemDefinitions.some(d => d.name === typeRef) || findImportedType(owner, typeRef)) return `${prefix}.${typeRef}`;
  return typeRef;
}
function qualifiedType(owner: DmnModel, prefix: string, def: ItemDefinition, top = true): ItemDefinition {
  return {
    ...def,
    name: top ? qualify(prefix, def.name) : def.name,
    typeRef: qualifyTypeRef(owner, prefix, def.typeRef),
    components: def.components.map(c => qualifiedType(owner, prefix, c, false)),
  };
}

/**
 * Finds a type of an imported model by the name in a typeRef of `model`, for example `rates.tCustomer`.
 * The result is a copy where the type names inside it are written as `model` must write them.
 */
export function findImportedType(model: DmnModel, typeRef: string | undefined, depth = 0): ItemDefinition | undefined {
  if (!typeRef || depth > 6) return undefined;
  let cache = typeCache.get(model);
  if (!cache) typeCache.set(model, (cache = new Map()));
  if (cache.has(typeRef)) return cache.get(typeRef);
  let found: ItemDefinition | undefined;
  for (const imp of dmnImports(model)) {
    const m = modelOfImport(imp);
    if (!m || m === model) continue;
    const name = imp.name.trim();
    if (name && !typeRef.startsWith(name + '.')) continue;
    const rest = name ? typeRef.slice(name.length + 1) : typeRef;
    const own = m.itemDefinitions.find(d => d.name === rest);
    if (own) { found = qualifiedType(m, name, own); break; }
    const nested = findImportedType(m, rest, depth + 1);
    if (nested) { found = qualifiedType({ ...m, itemDefinitions: [...m.itemDefinitions, nested] }, name, nested); break; }
  }
  if (found) freeze(found);
  cache.set(typeRef, found as ItemDefinition);
  return found;
}

/** The names of the types of the imported models, as a typeRef of `model` writes them. */
export function importedTypeNames(model: DmnModel): string[] {
  const out: string[] = [];
  for (const imp of dmnImports(model)) {
    const m = modelOfImport(imp);
    if (m && m !== model) for (const d of m.itemDefinitions) out.push(qualify(imp.name.trim(), d.name));
  }
  return [...new Set(out)];
}

function makeView(owner: DmnModel, imp: DmnImport, el: DrgElement, alsoAs: string[]): ImportedNode {
  const prefix = imp.name.trim();
  const copy = structuredClone(el) as DrgElement & { imported?: ImportedInfo };
  const name = qualify(prefix, el.name);
  copy.id = importedId(owner.namespace, el.id);
  copy.name = name;
  if ('variable' in copy && copy.variable) copy.variable = { ...copy.variable, name, typeRef: qualifyTypeRef(owner, prefix, copy.variable.typeRef) };
  if (copy.kind === 'bkm' && copy.encapsulatedLogic) for (const p of copy.encapsulatedLogic.parameters) p.typeRef = qualifyTypeRef(owner, prefix, p.typeRef);
  copy.imported = { importName: prefix, namespace: owner.namespace, localId: el.id, localName: el.name, ...(alsoAs.length ? { alsoAs } : {}) };
  return freeze(copy as ImportedNode);
}

/** An element of the loaded model `owner` as `model` sees it through the import `imp`. */
function viewFor(model: DmnModel, owner: DmnModel, imp: DmnImport, el: DrgElement): ImportedNode {
  const prefix = imp.name.trim();
  // a model that is imported under two names: the element has a name for each of them
  const alsoAs = dmnImports(model).filter(i => i.namespace === owner.namespace && i.name.trim() !== prefix).map(i => qualify(i.name.trim(), el.name));
  let byKey = viewCache.get(owner);
  if (!byKey) viewCache.set(owner, (byKey = new Map()));
  const key = [prefix, el.id, ...alsoAs].join('\u0001');
  let view = byKey.get(key);
  if (!view) byKey.set(key, (view = makeView(owner, imp, el, alsoAs)));
  return view;
}

/** A stand-in for an element that cannot be found (the model is not loaded, or the element is gone). */
function placeholder(model: DmnModel, imp: DmnImport, id: string): ImportedNode {
  const { namespace, localId } = splitRef(id);
  let kind: 'decision' | 'inputData' | 'bkm' = 'decision';
  for (const el of model.drgElements) {
    if (el.kind === 'decision' && el.informationRequirements.some(r => r.requiredInput === id)) kind = 'inputData';
    if ((el.kind === 'decision' || el.kind === 'bkm') && el.knowledgeRequirements.some(r => r.requiredKnowledge === id)) kind = 'bkm';
  }
  const name = qualify(imp.name.trim(), localId);
  const imported: ImportedInfo = { importName: imp.name.trim(), namespace, localId, localName: localId, missing: true };
  const base = { id, name, variable: { name }, imported };
  if (kind === 'inputData') return freeze({ kind, ...base });
  if (kind === 'bkm') return freeze({ kind, ...base, knowledgeRequirements: [], authorityRequirements: [] });
  return freeze({ kind, ...base, informationRequirements: [], knowledgeRequirements: [], authorityRequirements: [] });
}

/**
 * The element with the id `namespace#id`, as `model` sees it. Undefined when `model` has no import for that
 * namespace. A stand-in (with `imported.missing`) when the imported model is not loaded or has no such element.
 */
export function importedNode(model: DmnModel | null | undefined, id: string | null | undefined): ImportedNode | undefined {
  if (!model || !id || !id.includes('#')) return undefined;
  const { namespace, localId } = splitRef(id);
  const imp = importFor(model, namespace);
  if (!imp) return undefined;
  const owner = modelOfImport(imp);
  const el = owner?.drgElements.find(e => e.id === localId);
  if (!owner || !el) return placeholder(model, imp, id);
  return viewFor(model, owner, imp, el);
}

/** The element of an imported model by its qualified name (`rates.Base rate`) or by its id (`namespace#id`). */
export function importedByName(model: DmnModel, nameOrId: string): ImportedNode | undefined {
  if (typeof nameOrId !== 'string' || !nameOrId) return undefined;
  if (nameOrId.includes('#')) { const byId = importedNode(model, nameOrId); if (byId && !byId.imported.missing) return byId; }
  const lower = nameOrId.toLowerCase();
  let loose: ImportedNode | undefined;
  for (const imp of dmnImports(model)) {
    const owner = modelOfImport(imp);
    if (!owner || owner === model) continue;
    const prefix = imp.name.trim();
    for (const el of owner.drgElements) {
      const q = qualify(prefix, el.name);
      if (q === nameOrId) return importedNode(model, importedId(owner.namespace, el.id));
      if (!loose && q.toLowerCase() === lower) loose = importedNode(model, importedId(owner.namespace, el.id));
    }
  }
  return loose;
}

const PALETTE_KINDS = new Set(['decision', 'inputData', 'bkm', 'decisionService']);
/**
 * The elements of one imported model that can be placed on the Map: decisions, input data, BKMs and decision services.
 * They have the names of this import: a model that is imported under two names gives its elements under each name.
 */
export function importedElements(model: DmnModel, imp: DmnImport): ImportedNode[] {
  const owner = modelOfImport(imp);
  if (!owner || owner === model) return [];
  return owner.drgElements.filter(e => PALETTE_KINDS.has(e.kind)).map(e => viewFor(model, owner, imp, e));
}

/** Every `namespace#id` that a requirement of `model` points to. */
export function importedRefs(model: DmnModel): string[] {
  const out = new Set<string>();
  const add = (id: string | undefined) => { if (id && id.includes('#')) out.add(id); };
  for (const el of model.drgElements) {
    if (el.kind === 'decision') for (const r of el.informationRequirements) { add(r.requiredInput); add(r.requiredDecision); }
    if (el.kind === 'decision' || el.kind === 'bkm') for (const r of el.knowledgeRequirements) add(r.requiredKnowledge);
    if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') for (const r of el.authorityRequirements) { add(r.requiredAuthority); add(r.requiredDecision); add(r.requiredInput); }
  }
  return [...out];
}

/** The imported elements that are on the Map: the ones with a shape in the diagram, and the ones that a requirement line points to. */
export function importedOnDiagram(model: DmnModel): ImportedNode[] {
  const ids = new Set<string>(importedRefs(model));
  for (const s of model.diagrams[0]?.shapes ?? []) if (s.dmnElementRef.includes('#')) ids.add(s.dmnElementRef);
  const out: ImportedNode[] = [];
  for (const id of ids) { const n = importedNode(model, id); if (n) out.push(n); }
  return out;
}
