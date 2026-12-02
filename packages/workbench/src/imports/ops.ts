/**
 * Changes of the imports of a model: add, rename, remove, set the file. Pure functions on the model
 * and the tests (the store clones first). No engine calls, no UI.
 */
import type { DmnImport, DmnModel } from '../engine';
import type { TestsDoc } from '../tests-file';
import { eachFeelText, exprOf, uid } from '../model-ops';
import { dmnImports, modelOfImport, qualify, splitRef } from './registry';

// ------------------------------------------------------------------ paths in the workspace

const parts = (path: string) => path.replace(/\\/g, '/').split('/').filter(p => p !== '' && p !== '.');
export const folderOf = (path: string) => parts(path).slice(0, -1).join('/');
export const fileNameOf = (path: string) => parts(path).pop() ?? path;

/** The workspace path of a `locationURI` that is written in the model file `fromFile`. Null for a web address or a path outside the workspace. */
export function resolveLocation(fromFile: string, locationURI: string | undefined): string | null {
  const uri = (locationURI ?? '').trim();
  if (!uri || /^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith('/') || uri.startsWith('\\')) return null;
  let decoded = uri;
  try { decoded = decodeURI(uri); } catch { /* keep the text as it is */ }
  const out = parts(folderOf(fromFile));
  for (const p of parts(decoded)) {
    if (p === '..') { if (!out.length) return null; out.pop(); } else out.push(p);
  }
  return out.join('/');
}

/** The `locationURI` to write in the model file `fromFile` for the workspace file `toFile`. */
export function relativeLocation(fromFile: string, toFile: string): string {
  const from = parts(folderOf(fromFile)), to = parts(toFile);
  let same = 0;
  while (same < from.length && same < to.length - 1 && from[same] === to[same]) same++;
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}

// ------------------------------------------------------------------ names

/** A name for an import that is easy to write in FEEL: letters, digits and `_`, and it starts with a small letter. */
export function safeImportName(text: string): string {
  let name = text.trim().replace(/\.dmn$/i, '').replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '');
  if (!name) name = 'imported';
  if (/^\p{N}/u.test(name)) name = 'm_' + name;
  return name[0].toLowerCase() + name.slice(1);
}

/** Why a name cannot be the name of an import. Null when it can. `except` is the import that has the name now. */
export function importNameProblem(model: DmnModel, name: string, except?: DmnImport): string | null {
  const n = name.trim();
  if (!n) return 'Give the import a name. The name comes first in the names of its elements, for example rates.Base rate.';
  if (!/^[\p{L}_][\p{L}\p{N}_ ]*$/u.test(n)) return 'Use letters, digits, spaces and _ in the name, and start with a letter.';
  if (model.imports.some(i => i !== except && i.id !== except?.id && i.name.trim() === n)) return `Another import has the name "${n}" already.`;
  if (model.drgElements.some(e => e.name === n)) return `The model has an element with the name "${n}". Choose another name for the import.`;
  return null;
}

/** A free name for a new import, from the name of the imported model. */
export function freeImportName(model: DmnModel, base: string): string {
  const safe = safeImportName(base);
  if (!importNameProblem(model, safe)) return safe;
  for (let i = 2; ; i++) if (!importNameProblem(model, safe + i)) return safe + i;
}

export const findImport = (model: DmnModel, nameOrId: string): DmnImport | undefined =>
  dmnImports(model).find(i => i.id === nameOrId) ?? dmnImports(model).find(i => i.name.trim() === String(nameOrId).trim());

// ------------------------------------------------------------------ add

export interface NewImport { name: string; namespace: string; locationURI?: string }

/** The namespace that marks an import as a DMN model (DMN 1.6). */
export const DMN_IMPORT_TYPE = 'https://www.omg.org/spec/DMN/20240513/MODEL/';

/** Adds an import. Returns an error text when it cannot be added. */
export function addImport(model: DmnModel, given: NewImport, importType: string = DMN_IMPORT_TYPE): string | null {
  const name = given.name.trim();
  if (!given.namespace) return 'The file has no namespace, so it cannot be imported.';
  if (given.namespace === model.namespace) return 'A model cannot import itself.';
  if (dmnImports(model).some(i => i.namespace === given.namespace)) return `This model is imported already, under the name "${dmnImports(model).find(i => i.namespace === given.namespace)!.name}".`;
  const problem = importNameProblem(model, name);
  if (problem) return problem;
  model.imports.push({ id: uid('import'), name, namespace: given.namespace, importType, ...(given.locationURI ? { locationURI: given.locationURI } : {}) });
  return null;
}

// ------------------------------------------------------------------ rename

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Replace the import name at the start of qualified names in FEEL text (`rates.Base rate`), but not inside string literals. */
export function replaceImportName(text: string, from: string, to: string): string {
  if (!text || !from || !text.includes(from + '.')) return text;
  const re = new RegExp(`"(?:[^"\\\\]|\\\\.)*"|(?<![\\w.]|\\.\\s*)${escapeRe(from)}\\s*\\.(?=\\s*[\\p{L}_])`, 'gu');
  return text.replace(re, m => (m.startsWith('"') ? m : to + '.'));
}

/** Every `typeRef` in a part of the model. `fn` gives the new text. Raw XML that the workbench only keeps is not touched. */
function eachTypeRef(value: unknown, fn: (typeRef: string) => string, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 40) return;
  if (Array.isArray(value)) { for (const v of value) eachTypeRef(v, fn, depth + 1); return; }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key === 'extensionElements' || key === 'extra' || key === 'raw') continue;
    if (key === 'typeRef' && typeof obj[key] === 'string') obj[key] = fn(obj[key] as string);
    else eachTypeRef(obj[key], fn, depth + 1);
  }
}

function renameKeys(bag: Record<string, unknown> | undefined, from: string, to: string, localNames: Set<string>) {
  if (!bag) return;
  for (const key of Object.keys(bag)) {
    let next: string | null = null;
    if (key.startsWith(from + '.')) next = to + key.slice(from.length);
    else if (key === from && !localNames.has(key) && bag[key] && typeof bag[key] === 'object') next = to; // the nested form: { rates: { Customer: ... } }
    if (next === null || next === key) continue;
    // keep the place of the key
    const entries = Object.entries(bag).map(([k, v]) => [k === key ? next! : k, v] as [string, unknown]);
    for (const k of Object.keys(bag)) delete bag[k];
    for (const [k, v] of entries) bag[k] = v;
  }
}

/** The names that change in a sidecar when an import gets another name: [old, new] for decisions and inputs of the imported model. */
export function qualifiedRenames(model: DmnModel, imp: DmnImport, newName: string): { decisions: [string, string][]; inputs: [string, string][] } {
  const owner = modelOfImport(imp);
  const pairs = (kind: string) => (owner?.drgElements ?? []).filter(e => e.kind === kind).map(e => [qualify(imp.name.trim(), e.name), qualify(newName.trim(), e.name)] as [string, string]);
  return { decisions: pairs('decision'), inputs: pairs('inputData') };
}

/**
 * Give an import another name. The qualified names in FEEL, the type names and the names in the test
 * cases change with it. Returns an error text when the name cannot be used.
 */
export function renameImport(model: DmnModel, tests: TestsDoc | null, nameOrId: string, newName: string): string | null {
  const imp = findImport(model, nameOrId);
  if (!imp) return `The model has no import with the name "${nameOrId}".`;
  const to = newName.trim().replace(/\s+/g, ' ');
  const from = imp.name.trim();
  if (to === from) return null;
  const problem = importNameProblem(model, to, imp);
  if (problem) return problem;
  imp.name = to;
  if (!from) return null; // an import without a name: its names are used as they are, nothing to replace
  for (const el of model.drgElements) eachFeelText(exprOf(el), t => replaceImportName(t, from, to));
  for (const d of model.itemDefinitions) {
    if (d.allowedValues) d.allowedValues.text = replaceImportName(d.allowedValues.text, from, to);
    if (d.typeConstraint) d.typeConstraint.text = replaceImportName(d.typeConstraint.text, from, to);
  }
  const retype = (t: string) => (t.startsWith(from + '.') ? to + t.slice(from.length) : t);
  eachTypeRef(model.drgElements, retype);
  eachTypeRef(model.itemDefinitions, retype);
  if (tests) {
    const local = new Set(model.drgElements.map(e => e.name));
    for (const c of tests.cases) { renameKeys(c.inputs, from, to, local); renameKeys(c.expect, from, to, local); }
  }
  return null;
}

// ------------------------------------------------------------------ remove

export interface ImportUse { kind: 'requirement' | 'feel' | 'type' | 'test'; text: string; elementId?: string }

const refersTo = (text: string, name: string) => !!name && replaceImportName(text, name, name + '\u0001') !== text;

/** Where the elements and types of an import are used in the model and the tests. */
export function usesOfImport(model: DmnModel, tests: TestsDoc | null, nameOrId: string): ImportUse[] {
  const imp = findImport(model, nameOrId);
  if (!imp) return [];
  const name = imp.name.trim();
  const owner = modelOfImport(imp);
  // another import of the same model keeps the requirement lines alive
  const twin = dmnImports(model).some(i => i !== imp && i.namespace === imp.namespace);
  const out: ImportUse[] = [];
  const refName = (id: string) => { const local = splitRef(id).localId; return qualify(name, owner?.drgElements.find(e => e.id === local)?.name ?? local); };
  for (const el of model.drgElements) {
    if (!twin) {
      const refs: string[] = [];
      if (el.kind === 'decision') for (const r of el.informationRequirements) refs.push(r.requiredInput ?? r.requiredDecision ?? '');
      if (el.kind === 'decision' || el.kind === 'bkm') for (const r of el.knowledgeRequirements) refs.push(r.requiredKnowledge);
      if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') for (const r of el.authorityRequirements) refs.push(r.requiredAuthority ?? r.requiredDecision ?? r.requiredInput ?? '');
      for (const id of refs) if (id.includes('#') && splitRef(id).namespace === imp.namespace) out.push({ kind: 'requirement', elementId: el.id, text: `"${el.name}" has a line to ${refName(id)}` });
    }
    if (name) {
      let inFeel = false;
      eachFeelText(exprOf(el), t => { if (refersTo(t, name)) inFeel = true; return t; });
      if (inFeel) out.push({ kind: 'feel', elementId: el.id, text: `The logic of "${el.name}" uses names that start with ${name}.` });
      const types = new Set<string>();
      eachTypeRef(el, t => { if (t.startsWith(name + '.')) types.add(t); return t; });
      for (const t of types) out.push({ kind: 'type', elementId: el.id, text: `"${el.name}" uses the type ${t}` });
    }
  }
  if (name) {
    for (const d of model.itemDefinitions) {
      const types = new Set<string>();
      eachTypeRef(d, t => { if (t.startsWith(name + '.')) types.add(t); return t; });
      for (const t of types) out.push({ kind: 'type', text: `The data type "${d.name}" uses the type ${t}` });
    }
    for (const c of tests?.cases ?? []) {
      const keys = [...Object.keys(c.inputs ?? {}), ...Object.keys(c.expect ?? {})].filter(k => k.startsWith(name + '.'));
      if (keys.length) out.push({ kind: 'test', text: `The test case "${c.name}" has ${keys.join(', ')}` });
    }
  }
  return out;
}

/**
 * Remove an import. With `removeUses`, the lines to its elements, its types (they become "Any") and its
 * values in the test cases are removed too. FEEL text is never changed: it is the user's to correct.
 * Returns an error text when the import is still used and `removeUses` is not set.
 */
export function removeImport(model: DmnModel, tests: TestsDoc | null, nameOrId: string, removeUses = false): string | null {
  const imp = findImport(model, nameOrId);
  if (!imp) return `The model has no import with the name "${nameOrId}".`;
  const uses = usesOfImport(model, tests, imp.id || imp.name);
  if (uses.length && !removeUses) return `The import "${imp.name}" is still used: ${uses.slice(0, 6).map(u => u.text).join('; ')}${uses.length > 6 ? `; and ${uses.length - 6} more` : ''}.`;
  const name = imp.name.trim();
  const twin = dmnImports(model).some(i => i !== imp && i.namespace === imp.namespace);
  model.imports = model.imports.filter(i => i !== imp);
  if (!twin) {
    const gone = (id: string | undefined) => !!id && id.includes('#') && splitRef(id).namespace === imp.namespace;
    for (const el of model.drgElements) {
      if (el.kind === 'decision') el.informationRequirements = el.informationRequirements.filter(r => !gone(r.requiredInput) && !gone(r.requiredDecision));
      if (el.kind === 'decision' || el.kind === 'bkm') el.knowledgeRequirements = el.knowledgeRequirements.filter(r => !gone(r.requiredKnowledge));
      if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') el.authorityRequirements = el.authorityRequirements.filter(r => !gone(r.requiredAuthority) && !gone(r.requiredDecision) && !gone(r.requiredInput));
    }
    for (const d of model.diagrams) d.shapes = d.shapes.filter(s => !gone(s.dmnElementRef));
  }
  if (name) {
    const untype = (t: string) => (t.startsWith(name + '.') ? (undefined as unknown as string) : t);
    eachTypeRef(model.drgElements, untype);
    eachTypeRef(model.itemDefinitions, untype);
    for (const c of tests?.cases ?? []) for (const bag of [c.inputs, c.expect]) if (bag) for (const k of Object.keys(bag)) if (k.startsWith(name + '.')) delete bag[k];
  }
  return null;
}

// ------------------------------------------------------------------ operations of the agent

/**
 * The import operations of a proposal. Returns false when `op` is not one of them. Throws a clear error for a bad one.
 * `add_import` needs the namespace of the file: the store reads the file first and fills it in.
 */
export function applyImportOperation(model: DmnModel, tests: TestsDoc, op: { op: string; [key: string]: any }): boolean {
  const fail = (error: string | null) => { if (error) throw new Error(error); };
  switch (op.op) {
    case 'add_import':
      if (!op.namespace) throw new Error(op.problem ?? 'add_import needs "file": the path of a .dmn file of the workspace.');
      fail(addImport(model, { name: String(op.name ?? ''), namespace: String(op.namespace), locationURI: op.locationURI ? String(op.locationURI) : undefined }));
      return true;
    case 'rename_import': fail(renameImport(model, tests, String(op.import ?? op.element ?? ''), String(op.name ?? ''))); return true;
    case 'remove_import': fail(removeImport(model, tests, String(op.import ?? op.name ?? ''), op.removeUses === true)); return true;
    default: return false;
  }
}

/** What is different between the imports of two versions of a model, in plain words. */
export function describeImportChanges(before: DmnModel, after: DmnModel): { kind: 'add' | 'change' | 'remove'; text: string }[] {
  const out: { kind: 'add' | 'change' | 'remove'; text: string }[] = [];
  const old = new Map(dmnImports(before).map(i => [i.namespace, i]));
  for (const imp of dmnImports(after)) {
    const prev = old.get(imp.namespace);
    if (!prev) out.push({ kind: 'add', text: `New import "${imp.name}"${imp.locationURI ? ` (file ${imp.locationURI})` : ''}` });
    else if (prev.name !== imp.name) out.push({ kind: 'change', text: `The import "${prev.name}" gets the name "${imp.name}"` });
    else if ((prev.locationURI ?? '') !== (imp.locationURI ?? '')) out.push({ kind: 'change', text: `The import "${imp.name}" points to the file ${imp.locationURI ?? '(none)'}` });
  }
  const kept = new Set(dmnImports(after).map(i => i.namespace));
  for (const imp of dmnImports(before)) if (!kept.has(imp.namespace)) out.push({ kind: 'remove', text: `The import "${imp.name}" is removed` });
  return out;
}

/** Set the file of an import. */
export function setImportLocation(model: DmnModel, nameOrId: string, locationURI: string, namespace?: string): string | null {
  const imp = findImport(model, nameOrId);
  if (!imp) return `The model has no import with the name "${nameOrId}".`;
  imp.locationURI = locationURI || undefined;
  if (namespace && namespace !== imp.namespace) {
    if (namespace === model.namespace) return 'A model cannot import itself.';
    // the lines and shapes that pointed to the old namespace follow the import
    const old = imp.namespace;
    const move = (id: string | undefined) => (id && id.includes('#') && splitRef(id).namespace === old ? `${namespace}#${splitRef(id).localId}` : id);
    for (const el of model.drgElements) {
      if (el.kind === 'decision') for (const r of el.informationRequirements) { if (r.requiredInput) r.requiredInput = move(r.requiredInput); if (r.requiredDecision) r.requiredDecision = move(r.requiredDecision); }
      if (el.kind === 'decision' || el.kind === 'bkm') for (const r of el.knowledgeRequirements) r.requiredKnowledge = move(r.requiredKnowledge)!;
      if (el.kind === 'decision' || el.kind === 'bkm' || el.kind === 'knowledgeSource') for (const r of el.authorityRequirements) { if (r.requiredAuthority) r.requiredAuthority = move(r.requiredAuthority); if (r.requiredDecision) r.requiredDecision = move(r.requiredDecision); if (r.requiredInput) r.requiredInput = move(r.requiredInput); }
    }
    for (const d of model.diagrams) for (const s of d.shapes) s.dmnElementRef = move(s.dmnElementRef)!;
    imp.namespace = namespace;
  }
  return null;
}
