/**
 * The glossary of a sidecar, and the help texts of a page.
 *
 * A help text is the small part of Markdown (see md.ts). The terms of the glossary are marked in the
 * texts: the first time that a term is on a page, it is a button that opens a tip with its meaning.
 * Terms match without regard to case, and only as whole words. A longer term wins over a shorter one.
 */
import { isSandboxedFrame } from './dom';
import { blockNodes, inlineNodes, parseInline, parseMarkdown, type Around, type RichOptions } from './md';
import { tip, tipWords } from './tip';
import type { Labels, Sidecar } from './types';

export interface GlossaryEntry {
  /** The term as the glossary writes it. It is the title of the tip. */
  term: string;
  text: string;
  /** Where the meaning comes from, for example a law and its article. */
  source?: string;
  /** Other forms of the term that are marked too, for example the singular. */
  also?: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []);

/** The entries of the key `glossary`. An entry that is not complete is left out (the check reports it). */
export function glossaryOf(sidecar: Sidecar | null | undefined): GlossaryEntry[] {
  const raw = (sidecar as { glossary?: unknown } | null | undefined)?.glossary;
  if (!isObj(raw)) return [];
  const out: GlossaryEntry[] = [];
  for (const [term, v] of Object.entries(raw)) {
    if (!term.trim()) continue;
    if (typeof v === 'string' && v.trim()) out.push({ term, text: v });
    else if (isObj(v) && typeof v.text === 'string' && v.text.trim()) {
      const also = texts(v.also);
      out.push({ term, text: v.text, ...(typeof v.source === 'string' && v.source.trim() ? { source: v.source } : {}), ...(also.length ? { also } : {}) });
    }
  }
  return out;
}

const WORD = /[\p{L}\p{N}]/u;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The character (the full code point) just before place `i` of a text. */
const charBefore = (text: string, i: number) => {
  const low = text.charCodeAt(i - 1);
  return low >= 0xdc00 && low <= 0xdfff && i >= 2 ? text.slice(i - 2, i) : text.charAt(i - 1);
};

/**
 * Finds the terms in a text: whole words, any case, the longest name first. `around` gives the characters
 * just before and after the text when it is a part of a longer text (`**payee**s`).
 */
export function findTerms(text: string, entries: GlossaryEntry[], around: Partial<Around> = {}): { start: number; end: number; entry: GlossaryEntry }[] {
  const names = entries
    .flatMap((entry) => [entry.term, ...(entry.also ?? [])].map((name) => ({ name: name.trim(), entry })))
    .filter((x) => x.name)
    .sort((a, b) => b.name.length - a.name.length);
  if (!names.length || !text) return [];
  // One group for each name: the group that matched says which entry it is. A name must end at the end of
  // a word, so that a shorter name still matches where a longer one goes on into a word ("credit reports").
  const re = new RegExp(`(?:${names.map((x) => `(${escape(x.name).replace(/\s+/g, '\\s+')})`).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const out: { start: number; end: number; entry: GlossaryEntry }[] = [];
  // the character after the text takes part in the check of the end of a word
  const all = text + (around.after ?? '');
  let m: RegExpExecArray | null;
  while ((m = re.exec(all)) && m.index < text.length) {
    const start = m.index;
    const end = start + m[0].length;
    const before = start > 0 ? charBefore(all, start) : around.before ?? '';
    if (WORD.test(before) || end > text.length) {
      // the end of a longer word, or a match that goes on past the text: try again from the next
      // character (a full code point, not half of one)
      re.lastIndex = start + ((all.codePointAt(start) ?? 0) > 0xffff ? 2 : 1);
      continue;
    }
    const i = m.slice(1).findIndex((g) => g !== undefined);
    out.push({ start, end, entry: names[i].entry });
  }
  return out;
}

export interface PageTexts {
  /** A help text: Markdown, with the terms marked. A text of one paragraph goes into `tag`; a longer text into a div. */
  block(tag: 'p' | 'span', attrs: Record<string, unknown> | null, text: string): HTMLElement;
  /** One line of Markdown (a list item, a short note), with the terms marked. */
  line(text: string): Node[];
  /** A text with no Markdown (a title), with the terms marked. */
  plain(text: string): Node[];
  /** A new page: each term is marked again the first time it is there. */
  reset(): void;
}

/** The help texts of the pages of one wizard. */
export function pageTexts(sidecar: Sidecar | null | undefined, L: Labels): PageTexts {
  const entries = glossaryOf(sidecar);
  const words = tipWords(L);
  let seen = new Set<GlossaryEntry>();

  const terms = (text: string, around?: Around): Node[] => {
    const found = entries.length ? findTerms(text, entries, around) : [];
    if (!found.length) return [document.createTextNode(text)];
    const out: Node[] = [];
    let at = 0;
    for (const { start, end, entry } of found) {
      if (seen.has(entry)) continue;
      seen.add(entry);
      if (start > at) out.push(document.createTextNode(text.slice(at, start)));
      const t = tip(entry.text, words, { term: text.slice(start, end), title: entry.term, note: [L.glossary, entry.source].filter(Boolean).join(' · ') });
      out.push(t.button, t.slot);
      at = end;
    }
    if (at < text.length) out.push(document.createTextNode(text.slice(at)));
    return out;
  };
  const options = (): RichOptions => ({ canOpen: !isSandboxedFrame(), words, terms });

  return {
    block(tag, attrs, text) {
      const blocks = parseMarkdown(text);
      const el = document.createElement(blocks.length === 1 && blocks[0].t === 'p' ? tag : 'div');
      for (const [k, v] of Object.entries(attrs ?? {})) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, String(v));
      if (el.tagName === 'DIV') el.classList.add('wz-rich');
      if (blocks.length === 1 && blocks[0].t === 'p') el.append(...inlineNodes(blocks[0].c, options()));
      else el.append(...blockNodes(blocks, options()));
      return el;
    },
    line: (text) => inlineNodes(parseInline(text), options()),
    plain: (text) => terms(text),
    reset: () => (seen = new Set()),
  };
}
