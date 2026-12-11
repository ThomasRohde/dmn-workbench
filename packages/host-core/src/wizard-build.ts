/**
 * The wizard build of a host: <name>.wizard.html from the saved model and its sidecar.
 * The compiler is a built file (compile.mjs with assets.json next to it). The host says where it can be.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WIZARD_TARGETS, quotedList } from '@dmn-workbench/wizard/targets';
import { SKIP_DIRS, fail, insideRoot, isModelFile, isWizardHtml, walkFiles, writeReplacing } from './files';

export interface WizardBuilder {
  /** The path of the compiler that will be used, when one is built. */
  compilerPath(): string | undefined;
  /**
   * Build <name>.wizard.html from the saved <name>.dmn and (when it is there) <name>.wizard.yaml.
   * `built` gets the hash of the file that was written, by its path from the workspace root.
   */
  build(root: string, relativeModel: unknown, built: Map<string, string>, options?: BuildOptions): Promise<Record<string, unknown>>;
  /**
   * For a file that was built with `scripts: 'external'`: the same wizard with its scripts inline. The preview and
   * the views of the host show this copy, because the script files are not at their real address on this computer.
   * `html` is the text of the built file as it is on disk now. Undefined for a file with inline scripts.
   */
  inlineCopy(fullPath: string, html: string | Uint8Array): string | undefined;
  /**
   * For the preview of the Wizard view: the picture files (logo, pictures, icons) that the sidecar of the model
   * names, as data addresses by name. Only files next to the model (or in a folder below it) that are pictures.
   * A file that cannot be used is left out: the preview shows its name.
   */
  images(root: string, relativeModel: unknown, files: unknown): Promise<{ images: Record<string, string> }>;
}

/** At most this many picture names in one request of the preview. */
const MAX_PREVIEW_IMAGES = 64;

export interface BuildOptions {
  /** True: look for imported models in the folder `root` only, not in its subfolders. */
  shallow?: boolean;
  /** `external`: the engine and the wizard script are two .js files next to the HTML file. Default: `inline`. */
  scripts?: unknown;
  /** For `external`: the address of the folder that will hold the two script files. */
  scriptBaseUrl?: unknown;
  /** Values to put on the sidecar for this build only (merged into it). The sidecar file is not changed. */
  sidecarOverrides?: unknown;
  /** `confluence`: a file for the HTML macro "HTML Just Add+" of Confluence Cloud. Default: `standard`. */
  target?: unknown;
}

/** A script file of a wizard that was built with `scripts: 'external'`. Only such a name is written. */
export const isWizardScript = (p: string) => /(^|[\\/])dmn-wizard-(engine|runtime)\.[0-9a-f]{16}\.js$/.test(p);
const hashOf = (text: string | Uint8Array) => createHash('sha256').update(text).digest('hex');

/** The build options that an action or a request gave. Throws a clear error for a wrong value. */
export function buildOptionsOf(input: { scripts?: unknown; scriptBaseUrl?: unknown; sidecarOverrides?: unknown; target?: unknown } | null | undefined): Pick<BuildOptions, 'scripts' | 'scriptBaseUrl' | 'sidecarOverrides' | 'target'> {
  const { scripts, scriptBaseUrl, sidecarOverrides, target } = input ?? {};
  if (sidecarOverrides !== undefined && (typeof sidecarOverrides !== 'object' || sidecarOverrides === null || Array.isArray(sidecarOverrides))) throw fail(400, '"sidecarOverrides" must be a map, for example { "export": { "submit": { "targetOrigin": "https://example.sharepoint.com" } } }.');
  if (scripts !== undefined && scripts !== 'inline' && scripts !== 'external') throw fail(400, '"scripts" must be "inline" or "external".');
  if (scriptBaseUrl !== undefined && (typeof scriptBaseUrl !== 'string' || scriptBaseUrl.length > 2000)) throw fail(400, '"scriptBaseUrl" must be a text of at most 2000 characters.');
  if (target !== undefined && !(WIZARD_TARGETS as readonly unknown[]).includes(target)) throw fail(400, `"target" must be ${quotedList(WIZARD_TARGETS)}.`);
  if (target === 'confluence' && scripts === 'external') throw fail(400, 'A build for Confluence has its scripts inline: leave out "scripts": "external".');
  return { ...(scripts !== undefined ? { scripts } : {}), ...(scriptBaseUrl !== undefined ? { scriptBaseUrl } : {}), ...(sidecarOverrides !== undefined ? { sidecarOverrides } : {}), ...(target !== undefined ? { target } : {}) };
}

/** `places`: where the built compiler can be. The newest one that is complete is used. */
export function createWizardBuilder(places: string[]): WizardBuilder {
  let compiler: { path: string; at: number; module: any } | null = null;
  const compilerPath = () => places
    .filter(p => existsSync(p) && existsSync(join(dirname(p), 'assets.json')))
    .map(p => ({ p, at: statSync(p).mtimeMs })).sort((a, b) => b.at - a.at)[0]?.p;
  async function loadCompiler() {
    const found = compilerPath();
    if (!found) throw fail(503, 'The wizard compiler is not built. Run "npm run build -w @dmn-workbench/workbench" in the repository. It builds the wizard package and copies the compiler into the extension folder.');
    const at = statSync(found).mtimeMs;
    if (compiler?.path !== found || compiler.at !== at) compiler = { path: found, at, module: await import(pathToFileURL(found).href + '?t=' + at) };
    return compiler.module;
  }

  /** The inline copy of each file that was built with external scripts: full path, to the hash of the built file and the copy. */
  const inlineCopies = new Map<string, { hash: string; html: string }>();
  const inlineCopy = (fullPath: string, html: string | Uint8Array) => {
    const copy = inlineCopies.get(fullPath);
    return copy && copy.hash === hashOf(html) ? copy.html : undefined;
  };

  async function build(root: string, relativeModel: unknown, built: Map<string, string>, { shallow = false, scripts, scriptBaseUrl, sidecarOverrides, target }: BuildOptions = {}) {
    const external = scripts === 'external';
    const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: '.dmn' });
    const base = model.replace(/\.dmn$/i, '');
    const rel = (p: string) => relative(root, p).split(sep).join('/');
    const sidecar = [base + '.wizard.yaml', base + '.wizard.yml'].find(p => existsSync(p));
    // The sidecar goes into the HTML file too: a link that leads outside the workspace is refused, as for every other file.
    if (sidecar) await insideRoot(root, rel(sidecar), { mustExist: true, allow: p => /\.wizard\.ya?ml$/i.test(p), kinds: '.wizard.yaml' });
    const out = await insideRoot(root, rel(base + '.wizard.html'), { allow: isWizardHtml, kinds: '.wizard.html' });
    const { compileWizard, findImportedModels } = await loadCompiler();
    // The models that the model imports go into the HTML file too: the file that locationURI names, else a .dmn file
    // of the workspace with the namespace of the import. (An older compiler finds nothing: the check then says what is missing.)
    const found = shallow ? (await readdir(root, { withFileTypes: true })).filter(e => e.isFile()).map(e => ({ path: e.name })) : await walkFiles(root);
    const others = found.filter(f => isModelFile(f.path)).map(f => join(root, f.path));
    // An imported file must be a model of this workspace, also when a locationURI or a link points somewhere else:
    // its whole text goes into the HTML file, which is made to be shared.
    const realRoot = await realpath(root);
    const inWorkspace = (path: string) => {
      try {
        const full = resolve(path);
        if (!full.startsWith(root + sep) || !isModelFile(full)) return false;
        if (relative(root, full).split(sep).some(part => SKIP_DIRS.has(part))) return false;
        return realpathSync(full).startsWith(realRoot + sep);
      } catch { return false; }
    };
    const imports = typeof findImportedModels === 'function' ? findImportedModels(await readFile(model, 'utf8'), model, others, inWorkspace) : [];
    // The compiler gives the text; this process writes it, so that the write cannot follow a link.
    const input = { dmnPath: model, ...(sidecar ? { sidecarPath: sidecar } : {}), ...(imports ? { imports } : {}), ...(sidecarOverrides !== undefined ? { sidecarOverrides } : {}) };
    const result = await compileWizard({ ...input, ...(scripts !== undefined ? { scripts } : {}), ...(scriptBaseUrl !== undefined ? { scriptBaseUrl } : {}), ...(target !== undefined ? { target } : {}) });
    const written: { role: string; name: string; path: string; url: string; bytes: number }[] = [];
    if (result.ok && result.html) {
      // A compiler from before this option gives a standard file, with the policy tag that stops the height of the macro: write nothing.
      if (target === 'confluence' && result.html.includes('http-equiv="Content-Security-Policy"')) throw fail(503, 'The wizard compiler of this installation is too old for target: "confluence". Update DMN Workbench.');
      if (external) {
        // A compiler from before this option gives a file with inline scripts and no list: say so, and write nothing.
        if (!Array.isArray(result.scripts) || result.scripts.length !== 2) throw fail(503, 'The wizard compiler of this installation is too old for scripts: "external". Update DMN Workbench.');
        for (const file of result.scripts as { role: string; name: string; url: string; text: string; bytes: number }[]) {
          const target = await insideRoot(root, rel(join(dirname(out), file.name)), { allow: isWizardScript, kinds: 'the script files of a wizard' });
          await writeReplacing(target, file.text);
          written.push({ role: file.role, name: file.name, path: rel(target), url: file.url, bytes: file.bytes });
        }
      }
      await writeReplacing(out, result.html);
      built.set(rel(out), hashOf(result.html));
      // The copy with inline scripts, for the preview. It is built from the same files, with the same time.
      inlineCopies.delete(out);
      if (external) {
        const builtAt = /"builtAt":"([^"]*)"/.exec(result.html)?.[1];
        const inline = await compileWizard({ ...input, ...(builtAt ? { builtAt } : {}) });
        if (inline.ok && inline.html) inlineCopies.set(out, { hash: hashOf(result.html), html: inline.html });
      }
    }
    return {
      ok: result.ok, mode: result.mode, problems: result.problems,
      model: rel(model), sidecar: sidecar ? rel(sidecar) : null, importedModels: imports?.length ?? 0,
      ...(result.ok ? { path: rel(out), fullPath: out, bytes: result.bytes ?? Buffer.byteLength(result.html ?? '', 'utf8') } : {}),
      ...(result.ok && external ? { scripts: written } : {}),
      ...(sidecarOverrides !== undefined ? { sidecarOverrides: true } : {}),
      ...(target === 'confluence' ? { target } : {}),
    };
  }

  async function images(root: string, relativeModel: unknown, files: unknown) {
    if (!Array.isArray(files) || files.length > MAX_PREVIEW_IMAGES || files.some(f => typeof f !== 'string' || f.length > 300)) throw fail(400, `"files" must be a list of at most ${MAX_PREVIEW_IMAGES} file names.`);
    const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: '.dmn' });
    const { readImageFiles } = await loadCompiler();
    // an older compiler cannot read pictures: the preview shows the names
    if (typeof readImageFiles !== 'function') return { images: {} };
    const names = [...new Set(files as string[])];
    const read = readImageFiles(names.map(file => ({ path: file, file })), { folder: dirname(model) });
    return { images: read.images as Record<string, string> };
  }

  return { compilerPath, build, inlineCopy, images };
}
