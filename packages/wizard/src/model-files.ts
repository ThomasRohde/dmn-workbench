/**
 * The files of the models that a DMN file imports (Node only). The wizard compiler puts their texts into the HTML
 * file; the APM package writer copies the files into the skill.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as engineModule from '@dmn-workbench/engine';
import type { EngineApi } from './types';

const engine = engineModule as unknown as EngineApi;

interface ImportLike { name?: string; namespace?: string; locationURI?: string; importType?: string }
interface ModelLike { namespace?: string; imports?: ImportLike[] }

/**
 * Reads the models that a DMN file imports, and the models that those import, from the files next to it.
 * An import that is not found is left out: the check of the model then reports it. Never throws.
 * `otherFiles`: more .dmn files (full paths) to look in for a namespace, for example all models of a workspace.
 * `allow`: asked for every file before it is read. A host with a workspace gives it, so that a `locationURI`
 * cannot bring a file from outside the workspace into the HTML file. A file that is not allowed is left out.
 */
export function findImportedModels(dmnText: string, dmnPath: string, otherFiles: string[] = [], allow: (path: string) => boolean = () => true): string[] {
  return findImportedFiles(dmnText, dmnPath, otherFiles, allow).map((f) => f.text);
}

/** An imported model that `findImportedFiles` found: its file, its text, its namespace and the name of the import. */
export interface ImportedFile { path: string; text: string; namespace: string; name?: string }

/** As `findImportedModels`, with the file of each model. */
export function findImportedFiles(dmnText: string, dmnPath: string, otherFiles: string[] = [], allow: (path: string) => boolean = () => true): ImportedFile[] {
  const out: ImportedFile[] = [];
  const seen = new Set<string>();
  const parse = (text: string): ModelLike | undefined => { try { return engine.parseDmn(text).model as ModelLike | undefined; } catch { return undefined; } };
  const main = parse(dmnText);
  if (!main) return out;
  seen.add(main.namespace ?? '');
  const byNamespace = (folder: string, namespace: string): { path: string; text: string } | undefined => {
    let names: string[] = [];
    try { names = readdirSync(folder).filter((n) => /\.dmn$/i.test(n)).sort(); } catch { /* only the other files */ }
    for (const path of [...names.map((n) => resolve(folder, n)), ...otherFiles.map((f) => resolve(f))]) {
      try { if (!allow(path)) continue; const text = readFileSync(path, 'utf8'); if (parse(text)?.namespace === namespace) return { path, text }; } catch { /* next file */ }
    }
    return undefined;
  };
  const queue: { model: ModelLike; path: string }[] = [{ model: main, path: resolve(dmnPath) }];
  for (let item = queue.shift(); item; item = queue.shift()) {
    for (const imp of item.model.imports ?? []) {
      const ns = imp.namespace ?? '';
      if (!ns || seen.has(ns)) continue;
      const folder = dirname(item.path);
      let found: { path: string; text: string } | undefined;
      const uri = (imp.locationURI ?? '').trim();
      if (uri && !/^[a-z][a-z0-9+.-]*:/i.test(uri)) {
        const path = resolve(folder, uri);
        try { if (allow(path) && existsSync(path)) { const text = readFileSync(path, 'utf8'); if (parse(text)?.namespace === ns) found = { path, text }; } } catch { /* look by namespace */ }
      }
      found ??= byNamespace(folder, ns);
      if (!found) continue;
      seen.add(ns);
      out.push({ path: found.path, text: found.text, namespace: ns, ...(imp.name ? { name: imp.name } : {}) });
      const model = parse(found.text);
      if (model) queue.push({ model, path: found.path });
    }
  }
  return out;
}
