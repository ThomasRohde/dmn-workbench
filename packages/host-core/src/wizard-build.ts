/**
 * The wizard build of a host: <name>.wizard.html from the saved model and its sidecar.
 * The compiler is a built file (compile.mjs with assets.json next to it). The host says where it can be.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SKIP_DIRS, fail, insideRoot, isModelFile, isWizardHtml, walkFiles, writeReplacing } from './files';

export interface WizardBuilder {
  /** The path of the compiler that will be used, when one is built. */
  compilerPath(): string | undefined;
  /**
   * Build <name>.wizard.html from the saved <name>.dmn and (when it is there) <name>.wizard.yaml.
   * `built` gets the hash of the file that was written, by its path from the workspace root.
   */
  build(root: string, relativeModel: unknown, built: Map<string, string>, options?: { /** True: look for imported models in the folder `root` only, not in its subfolders. */ shallow?: boolean }): Promise<Record<string, unknown>>;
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

  async function build(root: string, relativeModel: unknown, built: Map<string, string>, { shallow = false } = {}) {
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
    const result = await compileWizard({ dmnPath: model, ...(sidecar ? { sidecarPath: sidecar } : {}), ...(imports ? { imports } : {}) });
    if (result.ok && result.html) await writeReplacing(out, result.html);
    if (result.ok && result.html) built.set(rel(out), createHash('sha256').update(result.html, 'utf8').digest('hex'));
    return {
      ok: result.ok, mode: result.mode, problems: result.problems,
      model: rel(model), sidecar: sidecar ? rel(sidecar) : null, importedModels: imports?.length ?? 0,
      ...(result.ok ? { path: rel(out), fullPath: out, bytes: result.bytes ?? Buffer.byteLength(result.html ?? '', 'utf8') } : {}),
    };
  }

  return { compilerPath, build };
}
