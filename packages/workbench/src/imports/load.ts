/**
 * Loads the models that a model imports, from the files of the workspace.
 *
 * For each import: first the file that `locationURI` names, seen from the folder of the model that has
 * the import. When there is no such file (or no `locationURI`), the workspace is searched for a .dmn
 * file whose namespace is the namespace of the import. Imports of imported models are followed.
 */
import * as engine from '../engine';
import type { DmnImport, DmnModel, Issue } from '../engine';
import { dmnImports } from './registry';
import { resolveLocation } from './ops';

/** One .dmn file of the workspace: its path, and the namespace and the name of its model. */
export interface ModelIndexEntry { path: string; namespace: string; name: string }

export type ImportState = 'loaded' | 'missing' | 'wrong-namespace' | 'unreadable';
/** One import of the open model, with what was found for it. */
export interface ImportEntry {
  id: string;
  name: string;
  namespace: string;
  locationURI?: string;
  state: ImportState;
  /** The workspace path of the file that was loaded, or that was tried. */
  path?: string;
  /** True when the file was found by its namespace and not by `locationURI`. */
  foundByNamespace?: boolean;
  /** The name of the loaded model. */
  modelName?: string;
  /** The problem in plain words, when the state is not 'loaded'. */
  message?: string;
}

export interface LoadedImports {
  /** The loaded models by namespace: the models that the open model imports, and the ones that those import. */
  models: Record<string, DmnModel>;
  /** The workspace path of each loaded model, by namespace. */
  paths: Record<string, string>;
  issues: Issue[];
  entries: ImportEntry[];
}

export interface FileAccess {
  /** Every .dmn file of the workspace. */
  index(): Promise<ModelIndexEntry[]>;
  /** The text of a file, or null when it does not exist. */
  read(path: string): Promise<string | null>;
}

export const STATE_LABEL: Record<ImportState, string> = { loaded: 'Loaded', missing: 'File not found', 'wrong-namespace': 'Wrong namespace', unreadable: 'Cannot be read' };

export async function loadImports(model: DmnModel, filePath: string, files: FileAccess): Promise<LoadedImports> {
  const direct = dmnImports(model);
  if (!direct.length) return { models: {}, paths: {}, issues: [], entries: [] };
  let index: ModelIndexEntry[] = [];
  try { index = await files.index(); } catch { /* without the list, only locationURI is tried */ }
  const known = new Set(index.map(e => e.path));
  const paths: Record<string, string> = {};
  /** For each import (by object): the file that was read for it. */
  const tried = new Map<DmnImport, { path: string; byNamespace: boolean; modelName?: string }>();

  const resolved = await engine.resolveImports(model, async (locationURI, namespace, context) => {
    const fromPath = context.from === model ? filePath : paths[context.from.namespace] ?? filePath;
    let path = resolveLocation(fromPath, locationURI);
    let byNamespace = false;
    let text: string | null = null;
    if (path && (!index.length || known.has(path))) text = await files.read(path).catch(() => null);
    if (text === null) {
      const hit = index.find(e => e.namespace === namespace && e.path !== fromPath);
      if (hit) { path = hit.path; byNamespace = true; text = await files.read(hit.path).catch(() => null); }
    }
    if (text === null || !path) return undefined;
    const parsed = engine.parseDmn(text);
    tried.set(context.import, { path, byNamespace, modelName: parsed.model?.name });
    if (!parsed.model) return text; // the engine says why it cannot be read
    if (parsed.model.namespace === namespace) paths[namespace] = path;
    return parsed.model;
  });

  const entries = direct.map((imp): ImportEntry => {
    const t = tried.get(imp);
    const base = { id: imp.id, name: imp.name, namespace: imp.namespace, locationURI: imp.locationURI };
    const loaded = Object.prototype.hasOwnProperty.call(resolved.imports, imp.namespace) ? resolved.imports[imp.namespace] : undefined;
    if (loaded) return { ...base, state: 'loaded', path: paths[imp.namespace] ?? t?.path, foundByNamespace: t?.byNamespace || (!t && !!paths[imp.namespace] && resolveLocation(filePath, imp.locationURI) !== paths[imp.namespace]), modelName: loaded.name };
    const issue = resolved.issues.find(i => i.modelNamespace === undefined && (i.elementId ? i.elementId === imp.id : i.elementName === imp.name));
    const state: ImportState = issue?.code === 'IMPORT_NAMESPACE_MISMATCH' ? 'wrong-namespace' : issue?.code === 'IMPORT_UNREADABLE' ? 'unreadable' : 'missing';
    const message = state === 'missing'
      ? (imp.locationURI ? `The file "${imp.locationURI}" was not found, and no other .dmn file of the workspace has this namespace.` : 'No .dmn file of the workspace has this namespace.')
      : state === 'wrong-namespace' ? `The file "${t?.path ?? imp.locationURI}" is the model "${t?.modelName ?? '?'}", and that model has another namespace.`
      : issue?.message ?? 'The file cannot be read as DMN.';
    return { ...base, state, path: t?.path, modelName: t?.modelName, message };
  });
  return { models: resolved.imports, paths, issues: resolved.issues, entries };
}

/** A short text that says which imports are used: it changes when the imports must be loaded again. */
export const importsSignature = (model: DmnModel | null): string => (model ? JSON.stringify(dmnImports(model).map(i => [i.id, i.name, i.namespace, i.locationURI ?? ''])) : '');

/**
 * The problems of a model with its imports, for the list of issues: the load problems first, and the
 * problems of the check without the "not loaded" lines that say the same thing again.
 */
export function mergeImportIssues(loadIssues: Issue[], checked: Issue[]): Issue[] {
  if (!loadIssues.length) return checked;
  const said = new Set(loadIssues.map(i => i.elementId || i.elementName || ''));
  return [...loadIssues, ...checked.filter(i => !(i.code === 'IMPORT_MISSING' && said.has(i.elementId || i.elementName || '')))];
}
