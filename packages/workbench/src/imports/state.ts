/**
 * Imported models in the workbench state: loading them from the workspace, loading them again when a
 * file or the list of imports changes, and the actions of the Imports panel and the Map palette.
 * The store calls the load functions; the views call the actions.
 */
import * as api from '../api';
import * as engine from '../engine';
import type { DmnImport, DmnModel, Issue } from '../engine';
import { getState, setState, update, toast, runNow, select, requestOpen, type State } from '../store';
import { DEFAULT_SIZE, IMPORTED_SERVICE_SIZE, mainDiagram, shapeOf, snap } from '../diagram';
import { uid, type AnyNode } from '../model-ops';
import { renameInSidecar } from '../wizard/sidecar-edit';
import { loadImports, importsSignature, type LoadedImports, type ModelIndexEntry } from './load';
import { addImport, findImport, freeImportName, qualifiedRenames, relativeLocation, removeImport, renameImport, setImportLocation, usesOfImport, type ImportUse } from './ops';
import { addImportedModel, dmnImports, importFor, importedElements, importedInfo, importedNode, modelOfImport, qualify, setImportedModels, splitRef } from './registry';

// ------------------------------------------------------------------ loading

const files = {
  index: () => api.listModelIndex(),
  read: async (path: string) => (await api.readFileOrNull(path))?.content ?? null,
};
const EMPTY: LoadedImports = { models: {}, paths: {}, issues: [], entries: [] };

/** Read the models that `model` imports from the workspace. Never throws. */
export async function loadImportsOf(model: DmnModel, filePath: string): Promise<LoadedImports> {
  try { return await loadImports(model, filePath, files); } catch (e) {
    const message = 'The imported models could not be loaded. ' + String((e as Error)?.message ?? e);
    return { ...EMPTY, issues: [{ severity: 'error', code: 'IMPORT_MISSING', message }], entries: dmnImports(model).map(i => ({ id: i.id, name: i.name, namespace: i.namespace, locationURI: i.locationURI, state: 'missing', message })) };
  }
}

let loadedFor = '';
let loadedSignature = '';
const railKey = (filePath: string) => 'dmnwb.rail:' + (getState().info?.workspace ?? '') + ':' + filePath;

/** Make the loaded models the ones that the engine and the views use. Returns the part of the state that goes with them. */
export function applyLoadedImports(loaded: LoadedImports, filePath: string, model?: DmnModel): Partial<State> {
  setImportedModels(loaded.models);
  if (model) loadedSignature = importsSignature(model);
  let railImported = getState().railImported;
  if (loadedFor !== filePath) {
    railImported = [];
    try { railImported = JSON.parse(localStorage.getItem(railKey(filePath)) ?? '[]'); } catch { /* start without columns */ }
    if (!Array.isArray(railImported)) railImported = [];
  }
  loadedFor = filePath;
  return { imports: loaded.entries, importIssues: loaded.issues, importPaths: loaded.paths, importsRev: getState().importsRev + 1, railImported };
}

let loadRun = 0;
/** Load the imported models of the open model again: after a change of its imports, or of a file. */
export async function reloadImports(): Promise<void> {
  const { model, filePath } = getState();
  if (!model || !filePath) return;
  const run = ++loadRun;
  const signature = importsSignature(model);
  const loaded = await loadImportsOf(model, filePath);
  const now = getState();
  // another load started, another file was opened, or the imports changed again while the files were read
  if (run !== loadRun || now.filePath !== filePath || !now.model || importsSignature(now.model) !== signature) return;
  const patch = applyLoadedImports(loaded, filePath);
  loadedSignature = signature;
  setState(patch);
  runNow();
}

/** The store calls this after every change of the model: when the list of imports changed, the files are read again. */
export function importsMaybeChanged() {
  const { model, filePath } = getState();
  if (!model || !filePath) return;
  if (filePath === loadedFor && importsSignature(model) === loadedSignature) return;
  if (filePath !== loadedFor) return; // the model is being opened: `openFile` loads the imports itself
  loadedSignature = importsSignature(model);
  void reloadImports();
}

let changeTimer: ReturnType<typeof setTimeout> | undefined;
/** A file of the workspace changed on disk. When it is (or could be) an imported model, the imports are loaded again. */
export function onImportFileChanged(path: string) {
  const s = getState();
  if (!s.model || !/\.dmn$/i.test(path) || !dmnImports(s.model).length) return;
  const used = Object.values(s.importPaths).includes(path);
  const waiting = s.imports.some(i => i.state !== 'loaded');
  if (!used && !waiting) return;
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => { void reloadImports().then(() => { if (used) toast(`The imported model ${path.replace(/^.*\//, '')} changed on disk. It was loaded again.`); }); }, 150);
}

// ------------------------------------------------------------------ the Imports panel

export function openImports() { setState({ importsPanel: true, goTo: false }); }
export function closeImports() { setState({ importsPanel: false }); }

/** The .dmn files of the workspace that the open model can import: not itself, and not a model that it imports already. */
export async function importableFiles(): Promise<ModelIndexEntry[]> {
  const s = getState();
  const index = await api.listModelIndex();
  const have = new Set(s.model ? dmnImports(s.model).map(i => i.namespace) : []);
  return index.filter(e => e.path !== s.filePath && e.namespace && e.namespace !== s.model?.namespace && !have.has(e.namespace));
}

async function readModel(path: string): Promise<DmnModel> {
  // ask for the file only when the workspace has it: a request for a missing file shows as an error in the browser console
  const index = await api.listModelIndex().catch(() => null);
  const file = index && !index.some(e => e.path === path) ? null : await api.readFileOrNull(path);
  if (!file) throw new Error(`The file "${path}" does not exist.`);
  const parsed = engine.parseDmn(file.content);
  if (!parsed.model) throw new Error(`The file "${path}" cannot be read as DMN. ${parsed.issues[0]?.message ?? ''}`.trim());
  return parsed.model;
}

/** Add an import for a .dmn file of the workspace. The name comes from the name of its model. */
export async function addImportFromFile(path: string, name?: string): Promise<boolean> {
  const s = getState();
  if (!s.model || !s.filePath) return false;
  try {
    const imported = await readModel(path);
    addImportedModel(imported);
    const filePath = s.filePath;
    let given = '';
    const ok = update('Add import', m => { given = name?.trim() || freeImportName(m, imported.name || path.replace(/^.*\//, '')); return addImport(m, { name: given, namespace: imported.namespace, locationURI: relativeLocation(filePath, path) }); });
    if (ok) toast(`The model "${imported.name}" is imported as "${given}". Its elements are in the Imported list of the Map.`);
    return ok;
  } catch (e) { toast(String((e as Error)?.message ?? e), 'error'); return false; }
}

/** Give an import another name. The qualified names in FEEL, the types, the tests and the wizard sidecar change in the same undo step. */
export function renameImportTo(id: string, name: string): boolean {
  return update('Rename import', (m, tests, side) => {
    const imp = findImport(m, id);
    const from = imp?.name.trim() ?? '';
    const renames = imp ? qualifiedRenames(m, imp, name) : null;
    const error = renameImport(m, tests, id, name);
    if (error) return error;
    // the names of the elements of the import, and every other name that starts with the name of the import
    // (an input of a model that the imported model imports: `rates.inner.Customer`). The field paths of a
    // step do not have the name of the import in them, so they stay as they are under the step with the new name.
    if (renames && imp && side.text !== null) side.text = renameInSidecar(side.text, { ...renames, fields: [], prefixes: from ? [[from, imp.name.trim()]] : [] });
  });
}

/** Where an import is used. An empty list means that it can be removed at once. */
export function importUses(id: string): ImportUse[] {
  const s = getState();
  return s.model ? usesOfImport(s.model, s.tests, id) : [];
}
export function removeImportNow(id: string, removeUses: boolean): boolean {
  return update('Remove import', (m, tests) => removeImport(m, tests, id, removeUses));
}

/**
 * "Choose the file…": point an import at a .dmn file of the workspace. The import takes the namespace of that file.
 * The Imports panel asks the user first when that namespace is another one than the import has.
 */
export async function chooseImportFile(id: string, path: string): Promise<boolean> {
  const s = getState();
  if (!s.model || !s.filePath) return false;
  try {
    const imported = await readModel(path);
    addImportedModel(imported);
    const filePath = s.filePath;
    const ok = update('Choose the file of an import', m => setImportLocation(m, id, relativeLocation(filePath, path), imported.namespace));
    // the same text can be chosen again (the file itself was repaired): read the files again in any case
    if (ok) void reloadImports();
    return ok;
  } catch (e) { toast(String((e as Error)?.message ?? e), 'error'); return false; }
}

/** Open the model of an import in the workbench (with the question about unsaved changes). */
export function openImportedModel(namespace: string) {
  const path = getState().importPaths[namespace];
  if (!path) { toast('The file of this imported model was not found.', 'error'); return; }
  setState({ importsPanel: false });
  requestOpen(path);
}

// ------------------------------------------------------------------ the Map

/** Put an element of an imported model on the Map. `at` is the centre of the new node. */
export function placeImported(id: string, at?: { x: number; y: number }): boolean {
  const s = getState();
  const node = importedNode(s.model, id);
  if (!s.model || !node) return false;
  if (shapeOf(s.model, id)) { select(id); toast(`${node.name} is on the Map already.`); return false; }
  const size = node.kind === 'decisionService' ? IMPORTED_SERVICE_SIZE : DEFAULT_SIZE[node.kind];
  const ok = update(`Place ${node.name} on the Map`, m => {
    const d = mainDiagram(m);
    let x = snap((at?.x ?? 0) - size.width / 2), y = snap((at?.y ?? 0) - size.height / 2);
    if (!at) {
      // next to the diagram, at the bottom left: imported elements are mostly inputs for the decisions above
      x = d.shapes.length ? snap(Math.min(...d.shapes.map(sh => sh.bounds.x)) - size.width - 40) : 40;
      y = d.shapes.length ? snap(Math.max(...d.shapes.map(sh => sh.bounds.y + sh.bounds.height)) - size.height) : 40;
    }
    const hit = () => d.shapes.some(sh => x < sh.bounds.x + sh.bounds.width + 10 && x + size.width + 10 > sh.bounds.x && y < sh.bounds.y + sh.bounds.height + 10 && y + size.height + 10 > sh.bounds.y);
    for (let i = 0; i < 40 && hit(); i++) y += size.height + 20;
    d.shapes.push({ id: uid('shape'), dmnElementRef: id, bounds: { x, y, ...size } });
  });
  if (ok) select(id);
  return ok;
}

/** Show or hide the column of an imported decision in the test rail. The choice is kept for this model file. */
export function toggleRailImported(id: string) {
  const s = getState();
  const railImported = s.railImported.includes(id) ? s.railImported.filter(x => x !== id) : [...s.railImported, id];
  setState({ railImported });
  try { if (s.filePath) localStorage.setItem(railKey(s.filePath), JSON.stringify(railImported)); } catch { /* private mode */ }
}

/** The decisions of the imported models that a test case of the open model can show and check, with their qualified names. */
export function importedDecisions(s: State): { id: string; name: string }[] {
  const out = new Map<string, string>();
  for (const r of s.results) for (const d of Object.values(r.evaluation?.decisions ?? {})) if (d.importName !== undefined) out.set(d.id, d.qualifiedName ?? qualify(d.importName, d.name));
  // a column that was chosen stays, also when no case gives it a value right now
  for (const id of s.railImported) if (!out.has(id)) { const n = importedNode(s.model, id); if (n) out.set(id, n.name); }
  return [...out].map(([id, name]) => ({ id, name }));
}

// ------------------------------------------------------------------ helpers for views and for the agent

/** The model that an element belongs to, the element as that model has it, and its id there. For an element of the open model: itself. */
export function homeOf(model: DmnModel, el: AnyNode): { model: DmnModel; node: AnyNode; id: string; imported: boolean } {
  const info = importedInfo(el);
  const owner = info && !info.missing ? modelOfImport(importFor(model, info.namespace)) : undefined;
  const node = owner?.drgElements.find(e => e.id === info!.localId);
  return owner && node ? { model: owner, node, id: node.id, imported: true } : { model, node: el, id: el.id, imported: false };
}

/** The text of a problem. A problem that belongs to an imported model says which model. */
export function issueText(issue: Issue): string {
  if (issue.importName === undefined && issue.modelNamespace === undefined) return issue.message;
  const s = getState();
  const name = issue.importName || (s.model && issue.modelNamespace ? importFor(s.model, issue.modelNamespace)?.name : '') || '';
  const file = issue.modelNamespace ? s.importPaths[issue.modelNamespace]?.replace(/^.*\//, '') : undefined;
  return `In the imported model ${name ? `"${name}"` : ''}${file ? ` (${file})` : ''}: ${issue.message}`.replace('model :', 'model:');
}

/** The qualified names of all elements of the imported models. */
export function importedNames(model: DmnModel): string[] {
  return dmnImports(model).flatMap(imp => importedElements(model, imp).map(e => e.name));
}

/** The imports of the open model, for the agent. */
export function describeImports(s: State, full = false) {
  const model = s.model;
  if (!model) return [];
  return dmnImports(model).map((imp: DmnImport) => {
    const entry = s.imports.find(e => e.id === imp.id && e.namespace === imp.namespace) ?? s.imports.find(e => e.namespace === imp.namespace);
    const owner = modelOfImport(imp);
    const elements = importedElements(model, imp);
    const onMap = new Set((model.diagrams[0]?.shapes ?? []).map(sh => sh.dmnElementRef));
    return {
      name: imp.name, namespace: imp.namespace, locationURI: imp.locationURI, file: entry?.path, state: entry?.state ?? (owner ? 'loaded' : 'missing'), problem: entry?.message, model: owner?.name,
      ...(owner ? {
        elements: elements.map(e => ({ name: e.name, kind: e.kind, typeRef: 'variable' in e ? e.variable.typeRef : undefined, ...(full ? { id: e.id, onTheMap: onMap.has(e.id) } : {}), ...(e.kind === 'bkm' ? { parameters: (e.encapsulatedLogic?.parameters ?? []).map(p => p.name) } : {}) })),
        dataTypes: owner.itemDefinitions.map(d => qualify(imp.name.trim(), d.name)),
      } : {}),
      ...(full ? { usedIn: usesOfImport(model, s.tests, imp.id || imp.name).map(u => u.text) } : {}),
    };
  });
}

/** The .dmn files of the workspace that could be imported, for the agent. */
export async function importableModels() {
  try { return (await importableFiles()).map(e => ({ file: e.path, model: e.name, namespace: e.namespace })); } catch { return []; }
}

/**
 * Before a proposal is made: read the file of every `add_import` operation, so that the operation knows the
 * namespace and the proposal can use the elements of that model at once (`add_requirement` to `rates.Base rate`).
 */
export async function prepareImportOperations(input: { operations?: unknown; alternatives?: unknown }) {
  const s = getState();
  const lists: unknown[] = [input?.operations, ...(Array.isArray(input?.alternatives) ? (input.alternatives as { operations?: unknown }[]).map(a => a?.operations) : [])];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const op of list as Record<string, any>[]) {
      if (!op || op.op !== 'add_import') continue;
      if (op.namespace) {
        // The operation is complete already (for example a proposal that waited and is made again after the
        // workbench was opened). The imported model must still be known here, or an operation after this one
        // that names an element of it fails. The operation itself is not changed.
        const known = String(op.file ?? op.path ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
        if (known) { try { addImportedModel(await readModel(known)); } catch { /* the operation says what is wrong when it is applied */ } }
        continue;
      }
      const file = String(op.file ?? op.path ?? op.locationURI ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (!file) continue;
      try {
        const imported = await readModel(file);
        addImportedModel(imported);
        op.namespace = imported.namespace;
        op.file = file; // the path from the workspace root stays with the operation: `locationURI` becomes a relative address below
        op.locationURI = s.filePath ? relativeLocation(s.filePath, file) : file;
        if (!op.name && s.model) op.name = freeImportName(s.model, imported.name || file.replace(/^.*\//, ''));
      } catch (e) { op.problem = String((e as Error)?.message ?? e) + ' Give "file" as a path from the workspace root (see list_imports).'; }
    }
  }
}

export { splitRef };
