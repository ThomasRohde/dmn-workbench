/**
 * The compiler (Node only): checks a sidecar and its DMN model, then writes ONE self-contained
 * HTML file. The file has the style, the decision engine, the wizard code, the DMN XML and the
 * sidecar (as JSON) inline. It needs no network and runs from file:// and in a sandboxed iframe.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as engineModule from '@dmn-workbench/engine';
import { hasErrors, parseSidecarYaml, validateWizard } from './sidecar';
import { WIZARD_CSS } from './styles';
import type { EngineApi, Problem, Sidecar, WizardBundle, WizardMode } from './types';

const engine = engineModule as unknown as EngineApi;

export interface CompileInput {
  /** Path of the sidecar YAML file. Leave out (with `dmnPath`) for a form wizard without a sidecar. */
  sidecarPath?: string;
  /** The sidecar text, when it is not read from `sidecarPath` (for example an unsaved editor buffer). */
  sidecarText?: string;
  /** Path of the DMN file. Default: `model.file` of the sidecar, in the folder of the sidecar. */
  dmnPath?: string;
  /** The DMN XML text, when it is not read from `dmnPath`. */
  dmnText?: string;
  /**
   * The DMN XML texts of the models that the model imports (and that those import). Without it, the
   * compiler looks for them itself when `dmnPath` is given: the file that `locationURI` of the import
   * names, seen from the folder of the model, else a .dmn file in that folder with the namespace of the import.
   */
  imports?: string[];
  /** Where to write the HTML file. Without it, nothing is written and the HTML is only returned. */
  outPath?: string;
  /** Build time for the record (ISO text). Default: now. Set it for a build that must give the same bytes each time. */
  builtAt?: string;
  /** The scripts to put in the file. Default: built from the sources, or read from `dist/assets.json`. */
  assets?: WizardAssets;
}

export interface WizardAssets {
  /** The engine as one script that sets the global `DmnEngine`. */
  engineIife: string;
  /** The wizard runtime and renderer as one script (built from `src/standalone.ts`). */
  runtimeJs: string;
}

export interface CompileResult {
  ok: boolean;
  mode: WizardMode;
  /** Errors and warnings. With an error there is no HTML. */
  problems: Problem[];
  html?: string;
  /** Set when the file was written. */
  outPath?: string;
  bytes?: number;
}

const here = dirname(fileURLToPath(import.meta.url));
let cachedAssets: WizardAssets | undefined;

/**
 * Gives the two scripts for the HTML file. From `dist/` (after `npm run build`) they are read from
 * `assets.json`. From the sources they are bundled with esbuild, so they are never out of date.
 */
export async function loadWizardAssets(): Promise<WizardAssets> {
  if (cachedAssets) return cachedAssets;
  const prebuilt = resolve(here, 'assets.json');
  if (existsSync(prebuilt)) return (cachedAssets = JSON.parse(readFileSync(prebuilt, 'utf8')) as WizardAssets);
  const standalone = resolve(here, 'standalone.ts');
  const engineEntry = resolve(here, '../../engine/src/index.ts');
  if (!existsSync(standalone) || !existsSync(engineEntry)) {
    throw new Error('The wizard scripts are not built. Run "npm run build -w @dmn-workbench/wizard" first.');
  }
  const { build } = await import('esbuild');
  const bundle = async (entry: string, globalName?: string) => {
    const out = await build({ entryPoints: [entry], bundle: true, format: 'iife', target: 'es2020', minify: true, write: false, legalComments: 'none', ...(globalName ? { globalName } : {}) });
    return out.outputFiles[0].text;
  };
  cachedAssets = { engineIife: await bundle(engineEntry, 'DmnEngine'), runtimeJs: await bundle(standalone) };
  return cachedAssets;
}

interface ImportLike { namespace?: string; locationURI?: string; importType?: string }
interface ModelLike { namespace?: string; imports?: ImportLike[] }

/**
 * Reads the models that a DMN file imports, and the models that those import, from the files next to it.
 * An import that is not found is left out: the check of the model then reports it. Never throws.
 * `otherFiles`: more .dmn files (full paths) to look in for a namespace, for example all models of a workspace.
 * `allow`: asked for every file before it is read. A host with a workspace gives it, so that a `locationURI`
 * cannot bring a file from outside the workspace into the HTML file. A file that is not allowed is left out.
 */
export function findImportedModels(dmnText: string, dmnPath: string, otherFiles: string[] = [], allow: (path: string) => boolean = () => true): string[] {
  const out: string[] = [];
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
      out.push(found.text);
      const model = parse(found.text);
      if (model) queue.push({ model, path: found.path });
    }
  }
  return out;
}

const sha256 = (text: string) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
/** Makes script text safe inside a script element. Both replacements keep the meaning of the JavaScript. */
const safeScript = (js: string) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PAGE_CSS = `html,body{margin:0;min-height:100%;background:#F6F4F2}body{min-height:100vh}#wizard-root{min-height:100vh}#wizard-root>.wz{min-height:100vh}.wz-boot-error,noscript{display:block;max-width:560px;margin:48px auto;padding:16px;font:16px/24px system-ui,sans-serif;color:#B3261E}`;

/** Builds the HTML text from a checked bundle and the two scripts. Pure: no file access. */
export function buildWizardHtml(bundle: WizardBundle, assets: WizardAssets): string {
  const css = PAGE_CSS + WIZARD_CSS;
  const engineJs = safeScript(assets.engineIife);
  const runtimeJs = safeScript(assets.runtimeJs);
  // "<" is escaped so that no text in the data can end the element.
  const data = JSON.stringify(bundle).replace(/</g, '\\u003c');
  const title = (bundle.sidecar?.presentation as { title?: string } | undefined)?.title ?? bundle.meta.modelFile ?? 'Wizard';
  // Only the three inline blocks of this file may run or apply. Nothing may be loaded from anywhere.
  const csp = [`default-src 'none'`, `script-src ${sha256(engineJs)} ${sha256(runtimeJs)}`, `style-src ${sha256(css)}`, `img-src data:`, `base-uri 'none'`, `form-action 'none'`].join('; ');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="generator" content="DMN Workbench wizard">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${css}</style>`,
    '</head>',
    '<body>',
    '<div id="wizard-root"><noscript>This guide needs JavaScript. Open the file in a browser with JavaScript on.</noscript></div>',
    `<script type="application/json" id="wizard-data">${data}</script>`,
    `<script>${engineJs}</script>`,
    `<script>${runtimeJs}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/**
 * Checks the sidecar and the model and builds the HTML file.
 * It never throws for a problem in the sidecar or the model: look at `ok` and `problems`.
 */
export async function compileWizard(input: CompileInput): Promise<CompileResult> {
  const fail = (message: string, path = ''): CompileResult => ({ ok: false, mode: 'form', problems: [{ severity: 'error', path, message }] });

  let sidecarText = input.sidecarText;
  if (sidecarText === undefined && input.sidecarPath) {
    if (!existsSync(input.sidecarPath)) return fail(`The sidecar file "${input.sidecarPath}" does not exist.`);
    sidecarText = readFileSync(input.sidecarPath, 'utf8');
  }
  if (sidecarText === undefined && input.dmnText === undefined && !input.dmnPath) return fail('Give a sidecar file or a DMN file.');

  // Find the DMN file: the given one, else the file the sidecar names, next to the sidecar.
  let dmnPath = input.dmnPath;
  let dmnText = input.dmnText;
  if (dmnText === undefined && !dmnPath && sidecarText !== undefined) {
    const parsed = parseSidecarYaml(sidecarText);
    if (hasErrors(parsed.problems)) return { ok: false, mode: 'form', problems: parsed.problems };
    const named = (parsed.data as { model?: { file?: unknown } } | null)?.model?.file;
    if (typeof named !== 'string' || !named.trim()) return fail('The sidecar does not name its DMN file. Add "model.file", or give the DMN file.', 'model.file');
    dmnPath = resolve(dirname(input.sidecarPath ?? '.'), basename(named.trim()));
  }
  if (dmnText === undefined) {
    if (!dmnPath || !existsSync(dmnPath)) return fail(`The DMN file "${dmnPath}" does not exist.`, 'model.file');
    dmnText = readFileSync(dmnPath, 'utf8');
  }

  const imports = input.imports ?? (dmnPath ? findImportedModels(dmnText, dmnPath) : []);
  const checked = validateWizard({ sidecarText, xml: dmnText, fileName: dmnPath, imports }, engine);
  if (!checked.ok) return { ok: false, mode: checked.mode, problems: checked.problems };

  const bundle: WizardBundle = {
    mode: checked.mode,
    sidecar: (checked.sidecar ?? null) as Sidecar | null,
    dmnXml: dmnText,
    ...(imports.length ? { imports } : {}),
    meta: {
      ...(dmnPath ? { modelFile: basename(dmnPath) } : {}),
      ...(input.sidecarPath ? { sidecarFile: basename(input.sidecarPath) } : {}),
      builtAt: input.builtAt ?? new Date().toISOString(),
    },
  };
  const html = buildWizardHtml(bundle, input.assets ?? (await loadWizardAssets()));
  const result: CompileResult = { ok: true, mode: checked.mode, problems: checked.problems, html, bytes: Buffer.byteLength(html, 'utf8') };
  if (input.outPath) {
    mkdirSync(dirname(resolve(input.outPath)), { recursive: true });
    writeFileSync(input.outPath, html, 'utf8');
    result.outPath = resolve(input.outPath);
  }
  return result;
}

export { validateWizard, formatProblems } from './sidecar';
export type { Problem, WizardBundle } from './types';
