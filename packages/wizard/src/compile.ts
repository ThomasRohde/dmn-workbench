/**
 * The compiler (Node only): checks a sidecar and its DMN model, then writes ONE self-contained
 * HTML file. The file has the style, the decision engine, the wizard code, the DMN XML and the
 * sidecar (as JSON) inline. It needs no network and runs from file:// and in a sandboxed iframe.
 *
 * With `scripts: 'external'` the two scripts are separate files, for a page that forbids inline
 * scripts (SharePoint Online). The HTML file then loads them with `<script src>`.
 *
 * With `target: 'confluence'` the file is for the HTML macro "HTML Just Add+" of Confluence Cloud: see `CompileInput.target`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as engineModule from '@dmn-workbench/engine';
import { readWizardImages } from './image-files';
import { runtimeBundler } from './runtime-bundler';
import { findImportedFiles, readModelText } from './model-files';
import { companionFiles, isModelFileName, overwriteProblem, placeProblem } from './out-guard';
import { hasErrors, overridesProblem, parseSidecarYaml, validateWizard } from './sidecar';
import { WIZARD_CSS } from './styles';
import { DEFAULT_TARGET, WIZARD_TARGETS, quotedList, targetNames, type WizardTarget } from './targets';
import { buildDecisionPackage, textHash, type DecisionPackageInput, type DecisionPackageResult } from './decision/package';
import { buildJsPackage, type JsPackageInput, type JsPackageResult } from './decision/js-package';
import { buildBatchPackage, type BatchPackageInput, type BatchPackageResult } from './decision/batch-package';
import { buildExcelWorkbook, type ExcelWorkbookInput, type ExcelWorkbookResult } from './decision/excel-workbook';
import { buildPythonPackage, type PythonPackageInput, type PythonPackageResult } from './decision/python-package';
import { readServiceFile, serviceFileOf } from './decision/build-core';
import { pageCss } from './theme';
import type { EngineApi, Problem, Sidecar, WizardBundle, WizardMode } from './types';

const engine = engineModule as unknown as EngineApi;

/**
 * The version of the public compiler interface: `compileWizard` with the fields of `CompileInput` and of
 * `CompileResult` that docs/wizard-compiler.md lists, `formatProblems`, and the command `dmn`.
 * It goes up only when a field or an option changes its meaning or goes away. A new optional field does not change it.
 */
export const COMPILER_API_VERSION = 1;
export { WIZARD_VERSION } from './version';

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
  /**
   * The picture files that the sidecar names (`look.logo`, the `picture` blocks, an `icon` that is a file),
   * by the name in the sidecar: the bytes, or a data address. Without an entry, the compiler reads the file
   * from the folder of `sidecarPath` (else of `dmnPath`). The files go into the HTML file.
   */
  images?: Record<string, Uint8Array | string>;
  /**
   * Values to put on the sidecar for this build, for what depends on where the wizard is published, for example
   * `{ export: { explicitActions: ['submit'], submit: { targetOrigin: 'https://example.sharepoint.com' } } }`.
   * The rules are those of a JSON Merge Patch (RFC 7396): a map is merged key by key, `null` removes a key,
   * and every other value (also a list) replaces the value of the sidecar. The result is checked as a whole.
   * The sidecar file is not changed. Without a sidecar, the overrides are the sidecar.
   */
  sidecarOverrides?: Record<string, unknown>;
  /**
   * The build time that goes into the file (`meta.builtAt`).
   * - `inputs` (default): the newest change time of the model file, the sidecar file and the picture files
   *   that the compiler read. The same files give the same bytes on each build. When no file was read (only texts were
   *   given), the file has no build time.
   * - `now`: the time of the build. Each build gives another file.
   * - `none`: no build time in the file.
   * - Another text: that text, as it is (for example an ISO time of your own).
   */
  builtAt?: string;
  /** The scripts to put in the file. Default: built from the sources, or read from `dist/assets.json`. */
  assets?: WizardAssets;
  /**
   * Where the two scripts (the engine and the wizard) go.
   * `inline` (default): into the HTML file. The file needs nothing else.
   * `external`: into two files of their own, which the HTML file loads with `<script src>`. Use it for a
   * host that forbids inline scripts. The data of the wizard stays in the HTML file.
   */
  scripts?: 'inline' | 'external';
  /**
   * For `scripts: 'external'`: the address of the folder that will hold the two script files.
   * - Left out, or a path (`assets/`, `/sites/team/SiteAssets/`): the HTML file names the scripts by that
   *   path, and its Content-Security-Policy allows scripts of its own origin (`'self'`).
   * - A full address (`https://example.sharepoint.com/sites/team/SiteAssets/wizard/`): the
   *   Content-Security-Policy allows exactly the two addresses. A wizard in a sandboxed frame needs this.
   * - A placeholder such as `__SCRIPT_BASE__`: it is written as it is. Replace it with a full address
   *   when you publish the files.
   */
  scriptBaseUrl?: string;
  /**
   * Where the wizard will run.
   * `standard` (default): a browser, a file, Teams, a SharePoint page.
   * `confluence`: the HTML macro "HTML Just Add+" in a Confluence Cloud page, with the whole file in the macro body.
   * The file then has no Content-Security-Policy tag (the macro adds a script of its own that measures the height
   * of the page, and the tag would block it), no Submit and no Print (no page listens to Submit there, and the
   * frame of the macro blocks print), no minimum height (the frame follows the wizard), and the button
   * "Copy for Confluence". Its scripts are always inline.
   */
  target?: WizardTarget;
}

/** Where a built wizard will run. See `CompileInput.target`. The list is in targets.ts. */
export type { WizardTarget };

export interface WizardAssets {
  /** The engine as one script that sets the global `DmnEngine`. */
  engineIife: string;
  /** The wizard runtime and renderer as one script (built from `src/standalone.ts`). */
  runtimeJs: string;
  /** The decision script of an APM package. A wizard does not use it. In dist/ it is a file of its own: decide.mjs. */
  decideJs?: string;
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
  /** For `scripts: 'external'`: the two script files, in the order in which the HTML file loads them. */
  scripts?: WizardScriptFile[];
}

/** One script file of a build with `scripts: 'external'`. */
export interface WizardScriptFile {
  role: 'engine' | 'runtime';
  /** The file name. It has a hash of the content, so a changed script has another name. */
  name: string;
  /** The address in the HTML file: `scriptBaseUrl` and the name. */
  url: string;
  /** The JavaScript text. */
  text: string;
  bytes: number;
  /** Set when the file was written: next to the HTML file. */
  path?: string;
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
  const bundleRuntime = await runtimeBundler(resolve(here, '../scripts/build.mjs'), 'The wizard scripts are not built.');
  cachedAssets = { engineIife: await bundleRuntime('engineIife'), runtimeJs: await bundleRuntime('runtimeJs') };
  return cachedAssets;
}

const sha256 = (text: string) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
/**
 * Makes script text safe inside a script element. All replacements keep the meaning of the JavaScript.
 * The minifier writes a control character such as U+0001 as it is in a template literal. The HTML is valid,
 * but a store that keeps pages as XML (Confluence) refuses the file, so such a character is written as an
 * escape. The minified code has them only in strings, template literals and regular expressions.
 */
export const safeScript = (js: string) =>
  js
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<!--/g, '<\\!--')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const BOOT_CSS = `.wz-boot-error,noscript{display:block;max-width:560px;margin:48px auto;padding:16px;font:16px/24px system-ui,sans-serif;color:#B3261E}`;
const PAGE_CSS = `html,body{margin:0;min-height:100%;background:#F6F4F2}body{min-height:100vh}#wizard-root{min-height:100vh}#wizard-root>.wz{min-height:100vh}${BOOT_CSS}`;
/** For a frame that takes the height of its page: no minimum height, or the frame could grow but never get smaller. */
const FLOW_PAGE_CSS = `html,body{margin:0;background:#F6F4F2}${BOOT_CSS}`;

/** A placeholder for the address of the scripts: two underscores, capital letters, digits or underscores, two underscores. */
const PLACEHOLDER_BASE = /^__[A-Z0-9_]+__\/?$/;
const isFullAddress = (base: string) => /^https?:\/\/[^/]/i.test(base);

/** Says what is wrong with a `scriptBaseUrl`, or gives '' when it can be used. */
export function scriptBaseProblem(base: string): string {
  // These characters would end the attribute, or would start a new part of the Content-Security-Policy.
  if (/[\s"'<>;,`\\]/.test(base)) return '"scriptBaseUrl" must not have a space, a quote, a backtick, a comma, a semicolon, a backslash, "<" or ">".';
  if (/^[a-z][a-z0-9+.-]*:/i.test(base) && !isFullAddress(base)) return '"scriptBaseUrl" must be a path, a placeholder such as __SCRIPT_BASE__, or an address that starts with https:// or http://.';
  if (base.startsWith('//')) return '"scriptBaseUrl" must not start with "//". Give the full address with https://.';
  return '';
}

/** The content hash in the name of a script file: the first 16 hex digits of its SHA-256. */
const nameHash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);

/** The two script files of a build with `scripts: 'external'`. Pure: no file access. */
export function wizardScriptFiles(assets: WizardAssets, scriptBaseUrl = ''): WizardScriptFile[] {
  const base = scriptBaseUrl && !scriptBaseUrl.endsWith('/') ? scriptBaseUrl + '/' : scriptBaseUrl;
  const file = (role: WizardScriptFile['role'], text: string): WizardScriptFile => {
    const name = `dmn-wizard-${role}.${nameHash(text)}.js`;
    return { role, name, url: base + name, text, bytes: Buffer.byteLength(text, 'utf8') };
  };
  return [file('engine', assets.engineIife), file('runtime', assets.runtimeJs)];
}

export interface HtmlOptions {
  scripts?: 'inline' | 'external';
  scriptBaseUrl?: string;
  /** `confluence`: no Content-Security-Policy tag and no minimum height. See `CompileInput.target`. */
  target?: WizardTarget;
}

/** Builds the HTML text from a checked bundle and the two scripts. Pure: no file access. */
export function buildWizardHtml(bundle: WizardBundle, assets: WizardAssets, options: HtmlOptions = {}): string {
  const confluence = options.target === 'confluence';
  // The page behind the wizard follows the surface and the mode of `look.theme`.
  const css = (confluence ? FLOW_PAGE_CSS : PAGE_CSS) + pageCss(bundle.sidecar?.look) + WIZARD_CSS;
  // "<" is escaped so that no text in the data can end the element.
  const data = JSON.stringify(bundle).replace(/</g, '\\u003c');
  const title = (bundle.sidecar?.presentation as { title?: string } | undefined)?.title ?? bundle.meta.modelFile ?? 'Wizard';
  let scriptSrc: string;
  let scriptTags: string[];
  if (options.scripts === 'external') {
    const base = options.scriptBaseUrl ?? '';
    const files = wizardScriptFiles(assets, base);
    // A full address (or a placeholder for one): exactly the two files may load. A path: scripts of the origin of the file.
    scriptSrc = isFullAddress(base) || PLACEHOLDER_BASE.test(base) ? files.map((f) => f.url).join(' ') : `'self'`;
    scriptTags = files.map((f) => `<script src="${escapeHtml(f.url)}"></script>`);
  } else {
    const engineJs = safeScript(assets.engineIife);
    const runtimeJs = safeScript(assets.runtimeJs);
    // Only the inline blocks of this file may run.
    scriptSrc = `${sha256(engineJs)} ${sha256(runtimeJs)}`;
    scriptTags = [`<script>${engineJs}</script>`, `<script>${runtimeJs}</script>`];
  }
  // Nothing else may be loaded from anywhere.
  const csp = [`default-src 'none'`, `script-src ${scriptSrc}`, `style-src ${sha256(css)}`, `img-src data:`, `base-uri 'none'`, `form-action 'none'`].join('; ');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    // In the HTML macro of Confluence the frame of the macro isolates the wizard, and the tag would block the script of the macro.
    ...(confluence ? [] : [`<meta http-equiv="Content-Security-Policy" content="${csp}">`]),
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="generator" content="DMN Workbench wizard">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${css}</style>`,
    '</head>',
    '<body>',
    '<div id="wizard-root"><noscript>This guide needs JavaScript. Open the file in a browser with JavaScript on.</noscript></div>',
    `<script type="application/json" id="wizard-data">${data}</script>`,
    ...scriptTags,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/**
 * Reads sidecar overrides for a command line: the path of a JSON or YAML file, or JSON text that starts with "{".
 * The file is read with the safe YAML loader of the sidecar (JSON is YAML too).
 */
export function readOverrides(fileOrJson: string): { overrides?: Record<string, unknown>; error?: string } {
  let text = fileOrJson;
  let from = 'The overrides';
  if (!fileOrJson.trim().startsWith('{')) {
    if (!existsSync(fileOrJson)) return { error: `The overrides file "${fileOrJson}" does not exist.` };
    text = readFileSync(fileOrJson, 'utf8');
    from = `The overrides file "${fileOrJson}"`;
  }
  const parsed = parseSidecarYaml(text);
  if (hasErrors(parsed.problems)) return { error: `${from} cannot be read. ${parsed.problems[0].message}` };
  const wrong = overridesProblem(parsed.data);
  if (wrong) return { error: `${from}: ${wrong}` };
  return { overrides: parsed.data as Record<string, unknown> };
}

/** The build time for the file: see `builtAt` of the input. Undefined: the file has no build time. */
function builtAtOf(asked: string | undefined, readFiles: string[]): string | undefined {
  if (asked === 'now') return new Date().toISOString();
  if (asked === 'none') return undefined;
  if (asked !== undefined && asked !== 'inputs') return asked;
  let newest = 0;
  for (const file of readFiles) {
    try { newest = Math.max(newest, statSync(file).mtimeMs); } catch { /* the file went away after the read: it does not count */ }
  }
  // Whole seconds: some file systems and some copies keep no more.
  return newest ? new Date(Math.floor(newest / 1000) * 1000).toISOString() : undefined;
}

/**
 * Checks the sidecar and the model and builds the HTML file.
 * It never throws for a problem in the sidecar or the model: look at `ok` and `problems`.
 */
export async function compileWizard(input: CompileInput): Promise<CompileResult> {
  const fail = (message: string, path = ''): CompileResult => ({ ok: false, mode: 'form', problems: [{ severity: 'error', path, message }] });
  if (input.scripts !== undefined && input.scripts !== 'inline' && input.scripts !== 'external') return fail(`"scripts" must be "inline" or "external", but it is ${JSON.stringify(input.scripts)}.`, 'scripts');
  const external = input.scripts === 'external';
  if (input.scriptBaseUrl !== undefined && typeof input.scriptBaseUrl !== 'string') return fail('"scriptBaseUrl" must be text.', 'scriptBaseUrl');
  if (input.scriptBaseUrl && !external) return fail('"scriptBaseUrl" is only for scripts: "external".', 'scriptBaseUrl');
  const baseProblem = scriptBaseProblem(input.scriptBaseUrl ?? '');
  if (baseProblem) return fail(baseProblem, 'scriptBaseUrl');
  if (input.target !== undefined && !(WIZARD_TARGETS as readonly unknown[]).includes(input.target)) return fail(`"target" must be ${quotedList(WIZARD_TARGETS)}, but it is ${JSON.stringify(input.target)}.`, 'target');
  const confluence = input.target === 'confluence';
  if (confluence && external) return fail('A build for Confluence has its scripts inline: the HTML macro takes one file. Leave out "scripts": "external".', 'scripts');

  // an empty text is refused: it would give a file with no build time, and "none" is the word for that
  if (input.builtAt !== undefined && (typeof input.builtAt !== 'string' || !input.builtAt.trim())) return fail('"builtAt" must be text that is not empty: "inputs", "now", "none" or a time.', 'builtAt');
  if (input.outPath !== undefined && (typeof input.outPath !== 'string' || !input.outPath.trim())) return fail('"outPath" is empty. Give the path of the HTML file.', 'outPath');
  if (input.outPath !== undefined && isModelFileName(input.outPath)) return fail(`The wizard would be written to "${input.outPath}", which has the name of a model file (.dmn, .tests.yaml, .wizard.yaml or .service.yaml). Give the path of an HTML file.`, 'outPath');
  /** The files that this build read: their newest change time is the default build time. */
  const readFiles: string[] = [];
  let sidecarText = input.sidecarText;
  if (sidecarText === undefined && input.sidecarPath) {
    if (!existsSync(input.sidecarPath)) return fail(`The sidecar file "${input.sidecarPath}" does not exist.`);
    sidecarText = readFileSync(input.sidecarPath, 'utf8');
    readFiles.push(input.sidecarPath);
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
    dmnText = readModelText(dmnPath);
    readFiles.push(dmnPath);
  }

  const importFiles = input.imports === undefined && dmnPath ? findImportedFiles(dmnText, dmnPath) : [];
  const imports = input.imports ?? importFiles.map((f) => f.text);
  const checked = validateWizard({ sidecarText, xml: dmnText, fileName: dmnPath, imports, ...(input.sidecarOverrides !== undefined ? { sidecarOverrides: input.sidecarOverrides } : {}) }, engine);
  if (!checked.ok) return { ok: false, mode: checked.mode, problems: checked.problems };

  // the logo, the pictures and the icons that are files go into the HTML file as data addresses
  if (input.images !== undefined && (typeof input.images !== 'object' || input.images === null || Array.isArray(input.images))) return fail('"images" must be a map of picture files by name.', 'images');
  const folder = input.sidecarPath ? dirname(resolve(input.sidecarPath)) : dmnPath ? dirname(resolve(dmnPath)) : undefined;
  const pictures = readWizardImages(checked.sidecar as Sidecar | null, { ...(folder ? { folder } : {}), ...(input.images ? { given: input.images } : {}) });
  if (pictures.problems.length) return { ok: false, mode: checked.mode, problems: [...checked.problems, ...pictures.problems] };
  readFiles.push(...pictures.read);

  const builtAt = builtAtOf(input.builtAt, readFiles);
  const problems = [...checked.problems];
  // the version of the model from its service file, for the record (since 1.19); a fault there does not stop a wizard
  let serviceVersion: string | undefined;
  const servicePath = dmnPath ? serviceFileOf(dmnPath) : undefined;
  if (servicePath) {
    const read = readServiceFile(servicePath);
    serviceVersion = read.file?.version;
    problems.push(...read.problems.map((p) => (p.severity === 'error' ? { ...p, severity: 'warning' as const, message: `${p.message} The wizard does not use the file.` } : p)));
  }
  // the identity of the model files (since 1.19): the SHA-256 of each text with LF line ends, as in an APM package
  const importIds = imports.map((text) => {
    const m = engineModule.parseDmn(text).model;
    return { ...(m?.name ? { name: m.name } : {}), namespace: m?.namespace ?? '', sha256: textHash(text) };
  });
  let sidecar = (checked.sidecar ?? null) as Sidecar | null;
  if (confluence) {
    const changed = forConfluence(sidecar);
    sidecar = changed.sidecar;
    problems.push(...changed.problems);
  }
  const bundle: WizardBundle = {
    mode: checked.mode,
    sidecar,
    dmnXml: dmnText,
    ...(imports.length ? { imports } : {}),
    ...(Object.keys(pictures.images).length ? { images: pictures.images } : {}),
    meta: {
      ...(dmnPath ? { modelFile: basename(dmnPath) } : {}),
      ...(input.sidecarPath ? { sidecarFile: basename(input.sidecarPath) } : {}),
      ...(builtAt ? { builtAt } : {}),
      ...(serviceVersion ? { modelVersion: serviceVersion } : {}),
      modelSha256: textHash(dmnText),
      ...(importIds.length ? { imports: importIds } : {}),
    },
  };
  const assets = input.assets ?? (await loadWizardAssets());
  const html = buildWizardHtml(bundle, assets, external ? { scripts: 'external', scriptBaseUrl: input.scriptBaseUrl } : confluence ? { target: 'confluence' } : {});
  const result: CompileResult = { ok: true, mode: checked.mode, problems, html, bytes: Buffer.byteLength(html, 'utf8') };
  if (external) result.scripts = wizardScriptFiles(assets, input.scriptBaseUrl);
  if (input.outPath !== undefined) {
    const folder = dirname(resolve(input.outPath));
    // The script files go next to the HTML file. Where they are served from is `scriptBaseUrl`.
    for (const file of result.scripts ?? []) file.path = resolve(folder, file.name);
    const writes = [input.outPath, ...(result.scripts ?? []).map((f) => f.path!)];
    // a wrong output path must not replace the model, the sidecar or another file that the build reads (since 1.27.2)
    const reads = [...readFiles, ...importFiles.map((f) => f.path), ...(servicePath ? [servicePath] : []), ...(dmnPath ? companionFiles(dmnPath) : [])];
    const over = overwriteProblem(writes, reads);
    if (over) return { ok: false, mode: checked.mode, problems: [...problems, { severity: 'error', path: 'outPath', message: over }] };
    const place = writes.map(placeProblem).find((p) => p !== undefined);
    if (place) return { ok: false, mode: checked.mode, problems: [...problems, { severity: 'error', path: 'write', message: `${place} Nothing was written.` }] };
    mkdirSync(folder, { recursive: true });
    // the scripts first, the HTML file last: a page that is there always has its scripts
    for (const file of result.scripts ?? []) writeFileSync(file.path!, file.text, 'utf8');
    writeFileSync(input.outPath, html, 'utf8');
    result.outPath = resolve(input.outPath);
  }
  return result;
}

/**
 * The input of `buildTarget`: a wizard target with the input of `compileWizard`, `apm` with the input of
 * `buildDecisionPackage`, `js` with the input of `buildJsPackage`, `batch` with the input of `buildBatchPackage`,
 * `python` with the input of `buildPythonPackage`, or `excel` with the input of `buildExcelWorkbook`.
 */
export type BuildTargetInput =
  | CompileInput
  | (DecisionPackageInput & { target: 'apm' })
  | (JsPackageInput & { target: 'js' })
  | (BatchPackageInput & { target: 'batch' })
  | (PythonPackageInput & { target: 'python' })
  | (ExcelWorkbookInput & { target: 'excel' });

/** The result of `buildTarget`: the result of the build function of the target, with the target. */
export type BuildTargetResult =
  | (CompileResult & { target: WizardTarget })
  | (DecisionPackageResult & { target: 'apm' })
  | (JsPackageResult & { target: 'js' })
  | (BatchPackageResult & { target: 'batch' })
  | (PythonPackageResult & { target: 'python' })
  | (ExcelWorkbookResult & { target: 'excel' });

/**
 * Builds any target of the list (`listTargets`) by its name (since 1.19). The same as `compileWizard` for a wizard
 * `buildDecisionPackage` for `apm`, `buildJsPackage` for `js`, `buildBatchPackage` for `batch`, `buildPythonPackage`
 * for `python` and `buildExcelWorkbook` for `excel`; a host needs no `if` of its own for each target.
 */
export async function buildTarget(input: BuildTargetInput): Promise<BuildTargetResult> {
  const target = (input as { target?: unknown }).target ?? DEFAULT_TARGET;
  if (target === 'apm') {
    const { target: _t, ...rest } = input as DecisionPackageInput & { target: 'apm' };
    return { target: 'apm', ...(await buildDecisionPackage(rest)) };
  }
  if (target === 'js') {
    const { target: _t, ...rest } = input as JsPackageInput & { target: 'js' };
    return { target: 'js', ...(await buildJsPackage(rest)) };
  }
  if (target === 'batch') {
    const { target: _t, ...rest } = input as BatchPackageInput & { target: 'batch' };
    return { target: 'batch', ...(await buildBatchPackage(rest)) };
  }
  if (target === 'python') {
    const { target: _t, ...rest } = input as PythonPackageInput & { target: 'python' };
    return { target: 'python', ...(await buildPythonPackage(rest)) };
  }
  if (target === 'excel') {
    const { target: _t, ...rest } = input as ExcelWorkbookInput & { target: 'excel' };
    return { target: 'excel', ...(await buildExcelWorkbook(rest)) };
  }
  if (!(WIZARD_TARGETS as readonly unknown[]).includes(target))
    return { target: target as WizardTarget, ok: false, mode: 'form', problems: [{ severity: 'error', path: 'target', message: `"target" must be ${quotedList(targetNames())}, but it is ${JSON.stringify(target)}.` }] };
  return { target: target as WizardTarget, ...(await compileWizard(input as CompileInput)) };
}

/**
 * The export actions of a build for Confluence: no Submit (no page listens to it in the HTML macro) and no
 * Print (the frame of the macro blocks it), but "Copy for Confluence". A warning says when Submit was taken out:
 * the user may count on it. Print goes without a word, as it would be off in the frame anyway.
 * The checked sidecar is not changed: the result is a copy.
 */
export function forConfluence(sidecar: Sidecar | null): { sidecar: Sidecar; problems: Problem[] } {
  const copy = (sidecar ? JSON.parse(JSON.stringify(sidecar)) : {}) as Sidecar & { export?: { explicitActions?: string[]; submit?: unknown } };
  const exp = { ...(copy.export ?? {}) } as { explicitActions?: string[]; submit?: unknown; [key: string]: unknown };
  const before = Array.isArray(exp.explicitActions) ? exp.explicitActions : [];
  const problems: Problem[] = [];
  const path = 'export.explicitActions';
  if (before.includes('submit')) problems.push({ severity: 'warning', path, message: 'A build for Confluence has no Submit: no page listens to it in the HTML macro. Users keep the result with "Copy for Confluence".' });
  const kept = before.filter((a) => a !== 'submit' && a !== 'print');
  exp.explicitActions = kept.includes('copy-confluence') ? kept : [...kept, 'copy-confluence'];
  delete exp.submit;
  copy.export = exp as typeof copy.export;
  return { sidecar: copy, problems };
}

export { validateWizard, formatProblems, applySidecarOverrides, parseSidecarYaml } from './sidecar';
export { findImportedModels, findImportedFiles, readModelText } from './model-files';
export { buildDecisionPackage, packageNameFor, readTestCases } from './decision/package';
export { readServiceFile, serviceFileOf, deciderFor, testClock } from './decision/build-core';
export { textHash } from './decision/package';
export type { ServiceFile } from './decision/build-core';
export { identityOf } from './decision/identity';
export type { DecisionIdentity, ModelFileIdentity } from './decision/identity';
export { listTargets } from './targets';
export type { TargetDescription } from './targets';
export type { DecisionPackageInput, DecisionPackageResult, DecisionPackageFile } from './decision/package';
export { buildJsPackage } from './decision/js-package';
export type { JsPackageInput, JsPackageResult } from './decision/js-package';
export { buildBatchPackage } from './decision/batch-package';
export type { BatchPackageInput, BatchPackageResult } from './decision/batch-package';
export { buildPythonPackage } from './decision/python-package';
export type { PythonPackageInput, PythonPackageResult, TranslationCheck } from './decision/python-package';
export { buildExcelWorkbook } from './decision/excel-workbook';
export type { ExcelWorkbookInput, ExcelWorkbookResult } from './decision/excel-workbook';
export { testModel, textReport, junitReport, errorReport } from './decision/test-run';
export type { ModelTestInput, ModelTestResult } from './decision/test-run';
export { createDecider } from './decision/decider';
export type { Decider, DecisionInfo, DecisionOutcome, DecideOptions, CheckOutcome } from './decision/decider';
export type { ImportedFile } from './model-files';
export { readImageFiles, readWizardImages } from './image-files';
export type { ReadImagesOptions, ReadImagesResult } from './image-files';
export type { Problem, WizardBundle } from './types';
