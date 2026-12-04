/**
 * The export files of a model: the diagram as a picture, and the documentation.
 *
 * The page makes the content (it has the model and the browser, which can draw). This process writes the file,
 * next to the model, with a fixed name for each kind. So the page cannot write a file of another kind or at
 * another place, and a write never follows a link.
 */
import { createHash } from 'node:crypto';
import { relative, sep } from 'node:path';
import { fail, insideRoot, isModelFile, writeReplacing } from './files';

/** The kinds of export file, with the end of the file name. `loan.dmn` gives `loan.diagram.svg`. */
export const EXPORT_KINDS = {
  svg: { suffix: '.diagram.svg', text: true },
  png: { suffix: '.diagram.png', text: false },
  html: { suffix: '.docs.html', text: true },
  md: { suffix: '.docs.md', text: true },
} as const;
export type ExportKind = keyof typeof EXPORT_KINDS;
export const isExportKind = (value: unknown): value is ExportKind => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXPORT_KINDS, value);
export const isExportFile = (path: string) => Object.values(EXPORT_KINDS).some(kind => path.toLowerCase().endsWith(kind.suffix));

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Things that run or load in a browser. An export file is a picture or a text: it has none of them. */
const ACTIVE = /<\s*script\b|<\s*iframe\b|<\s*object\b|<\s*embed\b|<\s*foreignObject\b|<[^>]*\son[a-z]+\s*=|(href|src)\s*=\s*["']?\s*javascript:/i;

/** The bytes of an export file, checked. `content` is text, or base64 for a PNG picture. */
export function exportBytes(kind: ExportKind, content: unknown): Buffer {
  if (typeof content !== 'string' || !content) throw fail(400, 'The content is missing.');
  if (kind === 'png') {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(content)) throw fail(400, 'The picture is not base64 text.');
    const bytes = Buffer.from(content, 'base64');
    if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_START)) throw fail(400, 'The content is not a PNG picture.');
    return bytes;
  }
  // Markdown is shown as text by the tools that read it; a picture and an HTML document are drawn by a browser
  if (kind !== 'md' && ACTIVE.test(content)) throw fail(400, 'The content has a part that runs in a browser (a script or an event). An export file is a picture or a text only.');
  if (kind === 'svg' && !/^\s*(<\?xml[^>]*\?>\s*)?<svg[\s>]/.test(content)) throw fail(400, 'The content is not an SVG picture.');
  if (kind === 'html' && !/^\s*<!doctype html>/i.test(content)) throw fail(400, 'The content is not an HTML document.');
  return Buffer.from(content, 'utf8');
}

/**
 * Writes one export file next to the model. `written` gets the hash of the file, by its path from the workspace
 * root: only such a file is opened afterwards.
 */
export async function writeExport(root: string, relativeModel: unknown, kind: unknown, content: unknown, written: Map<string, string>) {
  if (!isExportKind(kind)) throw fail(400, `The kind of the export must be one of: ${Object.keys(EXPORT_KINDS).join(', ')}.`);
  const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: '.dmn' });
  const { suffix } = EXPORT_KINDS[kind];
  const rel = (p: string) => relative(root, p).split(sep).join('/');
  const out = await insideRoot(root, rel(model.replace(/\.dmn$/i, '') + suffix), { allow: p => p.toLowerCase().endsWith(suffix), kinds: suffix });
  const bytes = exportBytes(kind, content);
  await writeReplacing(out, bytes);
  written.set(rel(out), createHash('sha256').update(bytes).digest('hex'));
  return { ok: true, kind, path: rel(out), fullPath: out, bytes: bytes.length };
}
