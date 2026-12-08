/**
 * Pictures from files next to the sidecar: the logo (`look.logo`), the picture block (`picture`) and an
 * icon of a choice that is a file (`icon: team.svg`). The build puts each file into the HTML file as a
 * data address, so the wizard still loads nothing from a network. No DOM and no file access here: the
 * compiler reads the files, the renderer shows them.
 */
import type { Sidecar } from './types';

/** The kinds of picture files, by extension. */
export const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};
/** One file at most this large. */
export const MAX_IMAGE_BYTES = 512 * 1024;
/** All files of one wizard together at most this large. */
export const MAX_IMAGES_BYTES = 2 * 1024 * 1024;

const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';

/** True when the text names a picture file (by its extension), and not a built-in icon. */
export const isImageFile = (name: unknown): name is string => typeof name === 'string' && Object.prototype.hasOwnProperty.call(IMAGE_TYPES, extensionOf(name.trim()));

/** The media type of a picture file name, or null. */
export const imageTypeOf = (name: string): string | null => IMAGE_TYPES[extensionOf(name)] ?? null;

/**
 * What is wrong with the name of a picture file, or null. The file is next to the sidecar or in a folder
 * below it: a relative path with "/", without ".." and without a drive or an address.
 */
export function imageNameProblem(name: string): string | null {
  const n = name.trim();
  if (!isImageFile(n)) return `"${name}" is not a picture file. Use a .png, .svg, .jpg, .webp or .gif file next to the sidecar.`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(n) || n.startsWith('/') || n.startsWith('\\') || n.includes('\\')) return `"${name}" must be a file next to the sidecar, for example logo.svg or images/logo.svg: no drive, no address and no "\\".`;
  if (n.split('/').some((part) => part === '..' || part === '.' || part === '')) return `"${name}" must be a file next to the sidecar or in a folder below it: no "..", "." or "//".`;
  return null;
}

/** A place in the sidecar that names a picture file. */
export interface ImageRef {
  /** The path of the key in the sidecar, for a problem. */
  path: string;
  file: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The file of `look.logo`: a text, or `file` of a map. */
export function logoOf(look: unknown): { file: string; alt: string } | null {
  if (!isObj(look)) return null;
  const logo = look.logo;
  if (typeof logo === 'string' && logo.trim()) return { file: logo.trim(), alt: '' };
  if (isObj(logo) && typeof logo.file === 'string' && logo.file.trim()) return { file: logo.file.trim(), alt: typeof logo.alt === 'string' ? logo.alt : '' };
  return null;
}

/** Every picture file that a sidecar names, in the order of the file, each name once. */
export function imagesOf(sidecar: Sidecar | Record<string, unknown> | null | undefined): ImageRef[] {
  const out: ImageRef[] = [];
  const seen = new Set<string>();
  const add = (path: string, file: unknown) => {
    if (!isImageFile(file)) return;
    const name = file.trim();
    if (seen.has(name)) return;
    seen.add(name);
    out.push({ path, file: name });
  };
  if (!isObj(sidecar)) return out;
  const logo = logoOf(sidecar.look);
  if (logo) add(isObj(sidecar.look) && isObj(sidecar.look.logo) ? 'look.logo.file' : 'look.logo', logo.file);
  const blocks = (list: unknown, path: string) => {
    if (Array.isArray(list)) list.forEach((b, i) => isObj(b) && add(`${path}.blocks[${i}].picture`, b.picture));
  };
  const choices = (map: unknown, path: string) => {
    if (isObj(map)) for (const [id, c] of Object.entries(map)) if (isObj(c)) add(`${path}.${id}.icon`, c.icon);
  };
  if (Array.isArray(sidecar.steps)) {
    sidecar.steps.forEach((step, i) => {
      if (!isObj(step)) return;
      blocks(step.blocks, `steps[${i}]`);
      if (isObj(step.fields)) for (const [key, f] of Object.entries(step.fields)) if (isObj(f)) choices(f.choices, `steps[${i}].fields.${key}.choices`);
    });
  }
  if (isObj(sidecar.questions)) {
    for (const [key, q] of Object.entries(sidecar.questions)) {
      if (!isObj(q)) continue;
      blocks(q.blocks, `questions.${key}`);
      choices(q.choices, `questions.${key}.choices`);
      choices(q.extraChoices, `questions.${key}.extraChoices`);
    }
  }
  return out;
}

const DATA_URL = /^data:image\/(png|svg\+xml|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
/** True for a data address of a picture: the only kind of address that the renderer puts into a page. */
export const isImageDataUrl = (url: unknown): url is string => typeof url === 'string' && DATA_URL.test(url);

/** The pictures of a wizard by file name: only names of picture files with a data address of a picture. */
export function cleanImages(images: Record<string, unknown> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isObj(images)) return out;
  for (const [name, url] of Object.entries(images)) if (isImageFile(name) && isImageDataUrl(url)) out[name] = url;
  return out;
}

/**
 * The kind of a picture from its first bytes (and for SVG its text), or null when the bytes do not fit
 * the extension. So a file with a wrong extension is refused, and not put into a page as another kind.
 */
export function sniffImage(bytes: Uint8Array, name: string): string | null {
  const type = imageTypeOf(name);
  const starts = (...b: number[]) => b.every((v, i) => bytes[i] === v);
  switch (type) {
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? type : null;
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff) ? type : null;
    case 'image/gif':
      return starts(0x47, 0x49, 0x46, 0x38) ? type : null;
    case 'image/webp':
      return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 ? type : null;
    case 'image/svg+xml': {
      const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096)).replace(/^﻿/, '');
      return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head) ? type : null;
    }
    default:
      return null;
  }
}
