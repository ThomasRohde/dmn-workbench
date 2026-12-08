/**
 * Reads the picture files of a wizard (Node only): the logo, the picture blocks and the icons that are
 * files. Each file must be next to the sidecar or in a folder below it, also after links are followed,
 * and its first bytes must fit its extension. The result is a data address for each file.
 */
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { MAX_IMAGES_BYTES, MAX_IMAGE_BYTES, imageNameProblem, imageTypeOf, imagesOf, isImageDataUrl, sniffImage, type ImageRef } from './images';
import type { Problem, Sidecar } from './types';

export interface ReadImagesOptions {
  /** The folder of the sidecar: the names are seen from it. Without it, only `given` files can be used. */
  folder?: string;
  /** Files that are given, by the name in the sidecar: the bytes, or a data address. They are not read from the folder. */
  given?: Record<string, Uint8Array | string>;
}

export interface ReadImagesResult {
  /** A data address for each file that could be read, by the name in the sidecar. */
  images: Record<string, string>;
  /** One error for each file that is missing, too large, outside the folder or not the kind of its extension. */
  problems: Problem[];
  /** The full paths of the files that were read from the folder. */
  read: string[];
}

const kb = (bytes: number) => `${Math.ceil(bytes / 1024)} KB`;
const KIND: Record<string, string> = { 'image/png': 'PNG', 'image/svg+xml': 'SVG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP', 'image/gif': 'GIF' };

/** Reads the picture files that a sidecar names. It never throws: a file that cannot be used gives a problem. */
export function readWizardImages(sidecar: Sidecar | Record<string, unknown> | null | undefined, options: ReadImagesOptions = {}): ReadImagesResult {
  return readImageFiles(imagesOf(sidecar), options);
}

/** Reads picture files by name (for a preview that knows the names). A name that is not a correct picture name is left out. */
export function readImageFiles(refs: ImageRef[], options: ReadImagesOptions = {}): ReadImagesResult {
  const images: Record<string, string> = {};
  const problems: Problem[] = [];
  const read: string[] = [];
  const error = (path: string, message: string) => problems.push({ severity: 'error', path, message });
  let total = 0;
  let realFolder: string | null = null;
  if (options.folder) {
    try { realFolder = realpathSync(options.folder); } catch { realFolder = null; }
  }
  for (const ref of refs) {
    // the check of the sidecar says what is wrong with a name
    if (imageNameProblem(ref.file)) continue;
    const type = imageTypeOf(ref.file)!;
    let bytes: Uint8Array | null = null;
    const given = options.given && Object.prototype.hasOwnProperty.call(options.given, ref.file) ? options.given[ref.file] : undefined;
    if (typeof given === 'string') {
      if (!isImageDataUrl(given) || !given.startsWith(`data:${type};`)) {
        error(ref.path, `The picture "${ref.file}" that was given is not a data address with the type ${type}.`);
        continue;
      }
      bytes = Buffer.from(given.slice(given.indexOf(',') + 1), 'base64');
    } else if (given instanceof Uint8Array) bytes = given;
    else if (given !== undefined) {
      error(ref.path, `The picture "${ref.file}" that was given must be bytes (Uint8Array) or a data address (text).`);
      continue;
    } else {
      if (!options.folder || !realFolder) {
        error(ref.path, `The picture "${ref.file}" cannot be read: give the path of the sidecar file, so that the build can find the files next to it.`);
        continue;
      }
      const full = resolve(options.folder, ref.file);
      let real: string;
      try { real = realpathSync(full); } catch {
        error(ref.path, `The picture file "${ref.file}" does not exist next to the sidecar.`);
        continue;
      }
      if (!real.startsWith(realFolder + sep)) {
        error(ref.path, `The picture file "${ref.file}" is a link to a place outside the folder of the sidecar. Copy the file into the folder.`);
        continue;
      }
      // a folder with the name of a picture, or a file that this user cannot read: a problem at its key, and the others go on
      try {
        const info = statSync(real);
        if (!info.isFile()) {
          error(ref.path, `"${ref.file}" is not a file next to the sidecar (it is a folder or another kind of entry).`);
          continue;
        }
        if (info.size > MAX_IMAGE_BYTES) {
          error(ref.path, `The picture file "${ref.file}" is ${kb(info.size)}. A picture can be ${kb(MAX_IMAGE_BYTES)} at most: make it smaller.`);
          continue;
        }
        bytes = readFileSync(real);
      } catch (e) {
        error(ref.path, `The picture file "${ref.file}" cannot be read (${(e as NodeJS.ErrnoException).code ?? String(e)}).`);
        continue;
      }
      read.push(real);
    }
    if (bytes.byteLength > MAX_IMAGE_BYTES) {
      error(ref.path, `The picture "${ref.file}" is ${kb(bytes.byteLength)}. A picture can be ${kb(MAX_IMAGE_BYTES)} at most: make it smaller.`);
      continue;
    }
    if (!sniffImage(bytes, ref.file)) {
      error(ref.path, `The content of "${ref.file}" is not ${KIND[type]}: it does not fit the extension. Save the file again as ${KIND[type]}, or give it the right extension.`);
      continue;
    }
    total += bytes.byteLength;
    if (total > MAX_IMAGES_BYTES) {
      error(ref.path, `The pictures of this wizard are more than ${kb(MAX_IMAGES_BYTES)} together. Make them smaller, or use fewer pictures.`);
      break;
    }
    images[ref.file] = `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  return { images, problems, read };
}
