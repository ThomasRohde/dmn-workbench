/**
 * Blocks on a page: a section with fields (form steps), a note, a text and a quote. This file reads
 * the blocks of a sidecar and draws the blocks that are only text. A form step draws its sections itself.
 */
import { h, icon } from './dom';
import type { PageTexts } from './glossary';
import type { BlockCopy, NoteTone } from './types';

export const BLOCK_KINDS = ['section', 'note', 'text', 'quote'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export const NOTE_TONES: NoteTone[] = ['info', 'caution', 'positive'];
/** The keys that each kind of block can have. */
export const BLOCK_KEYS: Record<BlockKind, string[]> = {
  section: ['section', 'fields'],
  note: ['note', 'tone'],
  text: ['text'],
  quote: ['quote', 'source'],
};

/** A block that is only text. */
export type TextBlock = { kind: 'note'; text: string; tone: NoteTone } | { kind: 'text'; text: string } | { kind: 'quote'; text: string; source?: string };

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
  return null;
}

/** Draws a note, a text or a quote. The texts can use the small part of Markdown, and the glossary marks its terms. */
export function textBlockNode(block: TextBlock, T: PageTexts): HTMLElement {
  if (block.kind === 'note') {
    return h('div', { class: `wz-note wz-note-${block.tone}`, role: 'note', 'data-block': 'note' }, icon(block.tone === 'positive' ? 'check' : 'info'), T.block('p', { class: 'wz-note-text' }, block.text));
  }
  if (block.kind === 'quote') {
    return h('figure', { class: 'wz-quote', 'data-block': 'quote' }, h('blockquote', null, T.block('p', null, block.text)), block.source ? h('figcaption', null, block.source) : null);
  }
  return T.block('p', { class: 'wz-text', 'data-block': 'text' }, block.text);
}
