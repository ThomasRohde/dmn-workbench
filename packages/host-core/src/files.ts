/**
 * The file rules of a host: which files the page can read and write, and that a path stays inside the workspace.
 */
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';

export const ASSET_TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.otf': 'font/otf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.map': 'application/json' };
export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'probe-output', '.claude']);

/** An error with the HTTP status that the server answers with. */
export type HttpError = Error & { status: number };
export const fail = (status: number, message: string): HttpError => Object.assign(new Error(message), { status });
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code;

export const isModelFile = (p: string) => /\.dmn$/i.test(p);
export const isTestsFile = (p: string) => /\.tests\.ya?ml$/i.test(p);
export const isSidecarFile = (p: string) => /\.wizard\.ya?ml$/i.test(p);
/** `<name>.service.yaml`: what a build exports from the model (since 1.19). */
export const isServiceFile = (p: string) => /\.service\.ya?ml$/i.test(p);
export const isWizardHtml = (p: string) => /\.wizard\.html$/i.test(p);
/** The files that the page can read and write. */
export const isTextFile = (p: string) => isModelFile(p) || isTestsFile(p) || isSidecarFile(p) || isServiceFile(p);
/** The full path of a workspace folder. Windows can give it with the prefix `\\?\`. */
export const cleanRoot = (p: string) => resolve(String(p).replace(/^\\\\\?\\/, ''));

export interface InsideRootOptions {
  /** The file must be there (a read). Without it the path is for a write. */
  mustExist?: boolean;
  allow?: (path: string) => boolean;
  /** The file kinds in the words of the error message. */
  kinds?: string;
}

/** Turn a workspace-relative path into a full path. Refuses anything outside the workspace or of another file type. */
export async function insideRoot(root: string, relativePath: unknown, { mustExist = false, allow = isTextFile, kinds = '.dmn, .tests.yaml, .wizard.yaml and .service.yaml' }: InsideRootOptions = {}): Promise<string> {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0')) throw fail(400, 'The path is missing.');
  const full = resolve(root, relativePath);
  if (full === root || !full.startsWith(root + sep)) throw fail(400, 'The path is outside the workspace.');
  if (!allow(full)) throw fail(400, `Only ${kinds} files are allowed.`);
  if (relative(root, full).split(sep).some(part => SKIP_DIRS.has(part))) throw fail(400, 'This folder is not part of the workspace files.');
  // a link inside the workspace must not lead outside it
  let probe = mustExist ? full : dirname(full);
  for (;;) {
    try {
      const real = await realpath(probe);
      const realRoot = await realpath(root);
      if (real !== realRoot && !real.startsWith(realRoot + sep)) throw fail(400, 'The path is outside the workspace.');
      break;
    } catch (error) {
      if ((error as HttpError).status) throw error;
      if (code(error) !== 'ENOENT') throw error;
      if (mustExist) throw fail(404, 'The file does not exist.');
      const up = dirname(probe);
      if (up === probe) break;
      probe = up;
    }
  }
  // A file that will be written must not be a link: a write through a link could change a file outside the workspace.
  if (!mustExist) {
    let info = null;
    try { info = await lstat(full); } catch (error) { if (code(error) !== 'ENOENT') throw error; }
    if (info?.isSymbolicLink()) throw fail(400, 'This file is a link to another place. The workbench does not write through links.');
    if (info && !info.isFile()) throw fail(400, 'This path is not a file.');
  }
  return full;
}

/** Writes a file so that an existing file is replaced, never followed: write a temporary file, then rename it. */
export async function writeReplacing(full: string, content: string | Uint8Array): Promise<void> {
  await mkdir(dirname(full), { recursive: true });
  const temp = full + '.' + randomBytes(4).toString('hex') + '.tmp';
  try {
    await writeFile(temp, content, typeof content === 'string' ? { encoding: 'utf8', flag: 'wx' } : { flag: 'wx' });
    await rename(temp, full);
  } catch (error) {
    await unlink(temp).catch(() => {});
    throw error;
  }
}

/**
 * Writes a new file. It never replaces a file: when the path is taken (also when another program made the file a
 * moment ago), nothing is written and the error has the status 409.
 */
export async function writeNew(full: string, content: string): Promise<void> {
  await mkdir(dirname(full), { recursive: true });
  try {
    await writeFile(full, content, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (code(error) === 'EEXIST') throw fail(409, 'The file exists already. Nothing was changed.');
    throw error;
  }
}

export interface FoundFile { /** From the workspace root, with `/`. */ path: string; mtime: number }

/** Every .dmn, .tests.yaml, .wizard.yaml and .service.yaml file of the workspace, with its change time. `deepest` 0: the files of the root folder only. */
export async function walkFiles(root: string, dir = root, found: FoundFile[] = [], depth = 0, deepest = 8): Promise<FoundFile[]> {
  if (depth > deepest) return found;
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return found; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await walkFiles(root, full, found, depth + 1, deepest); }
    else if (isTextFile(entry.name)) {
      const mtime = await stat(full).then(s => s.mtimeMs, () => 0);
      found.push({ path: relative(root, full).split(sep).join('/'), mtime });
    }
  }
  return found;
}

/**
 * The models of the workspace. The tests file of a model is <name>.tests.yaml, its sidecar is <name>.wizard.yaml,
 * and its service file (since 1.19) is <name>.service.yaml. A file that ends in .yml is taken too, when the .yaml
 * file is not there: `testsFile`, `sidecarFile` and `serviceFile` then give its path, and the page reads and writes
 * that file. `shallow`: the root folder only.
 */
export async function listModels(root: string, { shallow = false } = {}) {
  const all = await walkFiles(root, root, [], 0, shallow ? 0 : 8);
  const paths = new Set(all.map(f => f.path));
  return all.filter(f => isModelFile(f.path))
    .map(f => {
      const base = f.path.replace(/\.dmn$/i, '');
      const yml = (kind: string) => (!paths.has(`${base}.${kind}.yaml`) && paths.has(`${base}.${kind}.yml`) ? `${base}.${kind}.yml` : undefined);
      const testsFile = yml('tests'), sidecarFile = yml('wizard'), serviceFile = yml('service');
      return {
        path: f.path, hasTests: paths.has(base + '.tests.yaml') || !!testsFile, hasSidecar: paths.has(base + '.wizard.yaml') || !!sidecarFile,
        // only when there is one (since 1.19): the list of a model with no service file stays as it was
        ...(paths.has(base + '.service.yaml') || serviceFile ? { hasService: true } : {}),
        ...(testsFile ? { testsFile } : {}), ...(sidecarFile ? { sidecarFile } : {}), ...(serviceFile ? { serviceFile } : {}),
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** What is inside a quoted attribute value of the root element. */
const unescapeXml = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-fA-F]+);/g, (_m, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10))).replace(/&amp;/g, '&');
/** The namespace and the name of the model in a DMN file, read from its root element. Empty texts when it has none. */
export function modelHead(xml: string): { namespace: string; name: string } {
  const root = /<(?:[A-Za-z_][\w.-]*:)?definitions\b[^>]*>/.exec(xml.replace(/<!--[\s\S]*?-->/g, ''))?.[0] ?? '';
  const attr = (name: string) => { const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(root); return m ? unescapeXml(m[1] ?? m[2] ?? '') : ''; };
  return { namespace: attr('namespace'), name: attr('name') };
}

/** Every .dmn file of the workspace with the namespace and the name of its model. The page uses it to find imported models. */
export async function modelIndex(root: string, { shallow = false } = {}) {
  const out = [];
  for (const f of (await walkFiles(root, root, [], 0, shallow ? 0 : 8)).filter(x => isModelFile(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const xml = await readFile(join(root, f.path), 'utf8').catch(() => '');
    out.push({ path: f.path, ...modelHead(xml) });
  }
  return out;
}
