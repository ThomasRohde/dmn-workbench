/**
 * Imported models: finding the imports of a model and loading the files they point to.
 *
 * A DMN model can import other DMN models (`<import name="rates" namespace="..." locationURI="rates.dmn"/>`).
 * The engine does not read files. The host loads them, with these helpers, and gives the models to
 * `createEngine(model, { imports })`.
 */
import type { DmnImport, DmnModel, Issue } from './model';
import type { AsyncImportLoader, ImportLoader, ResolvedImports } from './api';
import { classifyNamespace, parseDmn } from './dmn-read';

/** Is this an import of a DMN model? (An import can also point to other things, for example a PMML file.) */
export function isDmnImport(imp: DmnImport): boolean {
  return imp.importType.trim() === '' || classifyNamespace(imp.importType.trim()) === 'model';
}

/** The imports of a model that point to other DMN models. */
export function listImports(model: DmnModel): DmnImport[] {
  return model.imports.filter(isDmnImport);
}

/** How an import is named in a message: its name, namespace and file. */
export function describeImport(imp: DmnImport): string {
  const name = imp.name.trim() ? `"${imp.name.trim()}"` : 'without a name';
  return `${name} (namespace ${imp.namespace || '(empty)'}${imp.locationURI ? `, file ${imp.locationURI}` : ''})`;
}

/** A problem of one import. `elementId` and `elementName` are the id and the name of the import. */
export function importIssue(severity: Issue['severity'], code: string, message: string, imp: DmnImport): Issue {
  return { severity, code, message, elementId: imp.id, elementName: imp.name };
}

/** Takes what a loader returned for one import and says what to do with it. */
function accept(loaded: string | DmnModel | undefined | null, imp: DmnImport, from: DmnModel, issues: Issue[]): DmnModel | undefined {
  if (loaded === undefined || loaded === null) {
    issues.push(
      importIssue('error', 'IMPORT_MISSING', `The model "${from.name}" imports the model ${describeImport(imp)}, but that model was not found. Add the file, or correct the import.`, imp),
    );
    return undefined;
  }
  let model: DmnModel | undefined;
  if (typeof loaded === 'string') {
    const parsed = parseDmn(loaded);
    model = parsed.model;
    if (!model) {
      const why = parsed.issues[0]?.message ?? 'It is not a DMN file.';
      issues.push(importIssue('error', 'IMPORT_UNREADABLE', `The file of the import ${describeImport(imp)} cannot be read: ${why}`, imp));
      return undefined;
    }
  } else model = loaded;
  if (model.namespace !== imp.namespace) {
    issues.push(
      importIssue(
        'error',
        'IMPORT_NAMESPACE_MISMATCH',
        `The import ${describeImport(imp)} of the model "${from.name}" points to a model with another namespace: "${model.name}" has the namespace ${model.namespace || '(empty)'}. Correct the namespace of the import, or choose the right file.`,
        imp,
      ),
    );
    return undefined;
  }
  return model;
}

/**
 * Loads all models that a model imports, and the models that those import. `load` gets the `locationURI` and the
 * namespace of an import and returns the DMN XML text or a model, or undefined when it has no such file.
 * The result has the models by namespace (give it to `createEngine(model, { imports })`) and the problems
 * with loading: an import that was not found, a file with another namespace, a file that cannot be read.
 * An issue of an import inside an imported model has the namespace of that model in `modelNamespace`.
 * Each namespace is loaded once, so models that import each other do no harm (`validateModel` reports the loop). Never throws.
 */
export function resolveImports(model: DmnModel, load: ImportLoader): ResolvedImports {
  const imports: Record<string, DmnModel> = {};
  const issues: Issue[] = [];
  const failed = new Set<string>();
  const queue: DmnModel[] = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded: string | DmnModel | undefined | null;
      try {
        loaded = load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue('error', 'IMPORT_MISSING', `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}

/** The same as `resolveImports`, for a host that reads files with a promise (fetch, the file system of an editor). */
export async function resolveImportsAsync(model: DmnModel, load: AsyncImportLoader): Promise<ResolvedImports> {
  const imports: Record<string, DmnModel> = {};
  const issues: Issue[] = [];
  const failed = new Set<string>();
  const queue: DmnModel[] = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded: string | DmnModel | undefined | null;
      try {
        loaded = await load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue('error', 'IMPORT_MISSING', `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}
