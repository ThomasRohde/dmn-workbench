/**
 * Blocks on a page: a section with fields (form steps), a note, a text, a quote and a picture. This file
 * reads the blocks of a sidecar and draws the blocks without fields. A form step draws its sections itself.
 */
import { h, icon } from './dom';
import type { PageTexts } from './glossary';
import { isImageFile, logoOf } from './images';
import type { BlockCopy, NoteTone } from './types';

export const BLOCK_KINDS = ['section', 'note', 'text', 'quote', 'picture'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export const NOTE_TONES: NoteTone[] = ['info', 'caution', 'positive'];
/** The keys that each kind of block can have. */
export const BLOCK_KEYS: Record<BlockKind, string[]> = {
  section: ['section', 'fields'],
  note: ['note', 'tone'],
  text: ['text'],
  quote: ['quote', 'source'],
  picture: ['picture', 'alt', 'caption'],
};

/** A block that has no fields: a note, a text, a quote or a picture. */
export type TextBlock =
  | { kind: 'note'; text: string; tone: NoteTone }
  | { kind: 'text'; text: string }
  | { kind: 'quote'; text: string; source?: string }
  | { kind: 'picture'; file: string; alt: string; caption?: string };

/** Finds a picture file by its name: a data address, or null when the page does not have it (a preview). */
export type ImageLookup = (file: string) => string | null;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** The kinds of a block: the kind keys that it has. A good block has one. */
export function kindsOf(block: unknown): BlockKind[] {
  return isObj(block) ? BLOCK_KINDS.filter((k) => has(block, k)) : [];
}

/** A note, a text or a quote, when the block is one and has a text. */
export function textBlockOf(block: BlockCopy): TextBlock | null {
  const kinds = kindsOf(block);
  if (kinds.length !== 1) return null;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
  if (kinds[0] === 'note' && text(block.note)) return { kind: 'note', text: block.note!, tone: NOTE_TONES.includes(block.tone as NoteTone) ? block.tone! : 'info' };
  if (kinds[0] === 'text' && text(block.text)) return { kind: 'text', text: block.text! };
  if (kinds[0] === 'quote' && text(block.quote)) return { kind: 'quote', text: block.quote!, ...(text(block.source) ? { source: block.source } : {}) };
  if (kinds[0] === 'picture' && text(block.picture)) return { kind: 'picture', file: block.picture!.trim(), alt: typeof block.alt === 'string' ? block.alt : '', ...(text(block.caption) ? { caption: block.caption } : {}) };
  return null;
}

/**
 * A picture file as an image. When the page does not have the file (the preview of the workbench cannot
 * always read it), a box with the name of the file stands in its place.
 */
export function imageNode(file: string, alt: string, images: ImageLookup | undefined, attrs: Record<string, unknown> = {}): HTMLElement {
  const url = images?.(file) ?? null;
  if (url) return h('img', { src: url, alt, decoding: 'async', ...attrs });
  return h('span', { class: 'wz-img-missing', role: alt ? 'img' : null, 'aria-label': alt || null, title: file, 'data-file': file }, icon('dash', 12), h('span', null, file));
}

/** The logo of `look.logo`, before the title of the wizard. */
export function logoNode(look: unknown, images: ImageLookup | undefined): HTMLElement | null {
  const logo = logoOf(look);
  return logo ? h('span', { class: 'wz-logo' }, imageNode(logo.file, logo.alt, images, { class: 'wz-logo-img' })) : null;
}

/** The icon of a choice: a built-in icon, or a picture file (`icon: team.svg`). A file that the page does not have shows a dash. */
export function choiceIconNode(name: string, size: number, images: ImageLookup | undefined): Element {
  if (!isImageFile(name)) return icon(name, size);
  const file = name.trim();
  const url = images?.(file) ?? null;
  if (!url) {
    const dash = icon('dash', size);
    dash.setAttribute('data-file', file);
    return dash;
  }
  return h('img', { src: url, alt: '', class: 'wz-icon-img', width: String(size), height: String(size), decoding: 'async' });
}

/** Draws a note, a text, a quote or a picture. The texts can use the small part of Markdown, and the glossary marks its terms. */
export function textBlockNode(block: TextBlock, T: PageTexts, images?: ImageLookup): HTMLElement {
  if (block.kind === 'picture') {
    return h('figure', { class: 'wz-picture', 'data-block': 'picture' }, imageNode(block.file, block.alt, images, { class: 'wz-picture-img' }), block.caption ? h('figcaption', null, T.plain(block.caption)) : null);
  }
  if (block.kind === 'note') {
    return h('div', { class: `wz-note wz-note-${block.tone}`, role: 'note', 'data-block': 'note' }, icon(block.tone === 'positive' ? 'check' : 'info'), T.block('p', { class: 'wz-note-text' }, block.text));
  }
  if (block.kind === 'quote') {
    return h('figure', { class: 'wz-quote', 'data-block': 'quote' }, h('blockquote', null, T.block('p', null, block.text)), block.source ? h('figcaption', null, block.source) : null);
  }
  return T.block('p', { class: 'wz-text', 'data-block': 'text' }, block.text);
}
