/**
 * A small part of Markdown for help texts: paragraphs, line breaks, lists, bold, italic and links.
 * The parser is pure (no DOM), so the build checks and the tests use it too. The DOM part makes
 * elements only: never HTML text, so a help text cannot put markup or scripts into the page.
 */
import { h } from './dom';

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'b'; c: Inline[] }
  | { t: 'i'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

/** `start`: the number of the first item of a numbered list, when it is not 1 ("2. The provider shall ..."). */
export type Block = { t: 'p'; c: Inline[] } | { t: 'ul' | 'ol'; items: Inline[][]; start?: number };

const WORD = /[\p{L}\p{N}]/u;
const ESCAPABLE = /[\\*_[\]()`#]/;
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const NUMBER = /^\s{0,3}(\d{1,3})[.)]\s+(.*)$/;
const BARE_LINK = /^(https?:\/\/[^\s<>"]+)/i;

/** The address of a link when it is safe to open: `https:`, `http:` or `mailto:`. Else null. */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return null;
  // no spaces or control characters in an address
  if (/[\s\u0000-\u001f]/.test(href)) return null;
  return href;
}

/** True when the text has Markdown that this parser shows other than as plain words. */
export function hasMarkdown(text: string): boolean {
  const blocks = parseMarkdown(text);
  return blocks.length > 1 || blocks.some((b) => b.t !== 'p' || b.c.some((i) => i.t !== 'text'));
}

/** Paragraphs (an empty line between them), lists (`- ` or `1. `) and lines. */
export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { t: 'ul' | 'ol'; items: string[]; start?: number } | null = null;
  const endPara = () => {
    if (para.length) blocks.push({ t: 'p', c: joinLines(para) });
    para = [];
  };
  const endList = () => {
    if (list) blocks.push({ t: list.t, items: list.items.map((item) => parseInline(item)), ...(list.start !== undefined ? { start: list.start } : {}) });
    list = null;
  };
  for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) {
      endPara();
      endList();
      continue;
    }
    const bullet = BULLET.exec(line);
    const number = bullet ? null : NUMBER.exec(line);
    if (bullet || number) {
      const kind = bullet ? 'ul' : 'ol';
      endPara();
      if (list && list.t !== kind) endList();
      if (!list) {
        // a numbered list keeps the number of its first item, as in a quote of a law: "2. The provider shall ..."
        const start = number ? Number(number[1]) : 1;
        list = start === 1 ? { t: kind, items: [] } : { t: kind, items: [], start };
      }
      list.items.push((bullet ? bullet[1] : number![2]).trim());
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      // an indented line goes on with the last item of the list
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    endList();
    para.push(line.trim());
  }
  endPara();
  endList();
  return blocks;
}

/** The lines of one paragraph, with a line break between them. */
function joinLines(lines: string[]): Inline[] {
  const out: Inline[] = [];
  lines.forEach((line, i) => {
    if (i) out.push({ t: 'br' });
    out.push(...parseInline(line));
  });
  return out;
}

/** Bold (`**x**`), italic (`*x*`, `_x_`), links (`[text](https://…)` and bare `https://…`) and `\*` for a plain star. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ t: 'text', v: buf });
    buf = '';
  };
  const s = String(text ?? '');
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const prev = i > 0 ? s[i - 1] : '';
    if (ch === '\\' && i + 1 < s.length && ESCAPABLE.test(s[i + 1])) {
      buf += s[i + 1];
      i += 2;
      continue;
    }
    if (s.startsWith('**', i) && s[i + 2] && !/\s/.test(s[i + 2])) {
      const end = findClose(s, '**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ t: 'b', c: parseInline(s.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if ((ch === '*' || ch === '_') && s[i + 1] && !/\s/.test(s[i + 1]) && s[i + 1] !== ch && !(ch === '_' && WORD.test(prev))) {
      const end = findClose(s, ch, i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: 'i', c: parseInline(s.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const link = readLink(s, i);
      if (link) {
        flush();
        const href = safeHref(link.href);
        const label = noLinks(parseInline(link.text));
        // an address that is not safe: the words stay, with no link
        if (href) out.push({ t: 'link', href, c: label.length ? label : [{ t: 'text', v: href }] });
        else out.push(...label);
        i = link.end;
        continue;
      }
    }
    if ((ch === 'h' || ch === 'H') && !WORD.test(prev)) {
      const bare = BARE_LINK.exec(s.slice(i));
      if (bare) {
        let url = bare[1];
        // punctuation at the end belongs to the sentence, not to the address
        while (/[.,;:!?'"]$/.test(url) || (url.endsWith(')') && count(url, '(') < count(url, ')'))) url = url.slice(0, -1);
        const href = safeHref(url);
        if (href && url.length > 8) {
          flush();
          out.push({ t: 'link', href, c: [{ t: 'text', v: url }] });
          i += url.length;
          continue;
        }
      }
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

/** A link cannot hold another link: the inner one keeps only its words, with their bold and italic. */
function noLinks(nodes: Inline[]): Inline[] {
  return nodes.flatMap((n): Inline[] => (n.t === 'link' ? noLinks(n.c) : n.t === 'b' || n.t === 'i' ? [{ t: n.t, c: noLinks(n.c) }] : [n]));
}

/** The end of an emphasis: the same mark, not after a space, and for `_` not inside a word. */
function findClose(s: string, mark: string, from: number): number {
  let j = from;
  while (j < s.length) {
    const at = s.indexOf(mark, j);
    if (at < 0) return -1;
    if (s[at - 1] === '\\') {
      j = at + mark.length;
      continue;
    }
    const before = s[at - 1];
    const after = s[at + mark.length] ?? '';
    const single = mark.length === 1;
    const ok = !/\s/.test(before) && !(single && after === mark) && !(single && s[at - 1] === mark) && !(mark === '_' && WORD.test(after));
    if (ok) return at;
    j = at + mark.length;
  }
  return -1;
}

/** `[text](address)` from position `i`. The text may hold brackets in pairs, the address parentheses in pairs. */
function readLink(s: string, i: number): { text: string; href: string; end: number } | null {
  let depth = 0;
  let j = i;
  for (; j < s.length; j++) {
    if (s[j] === '\\') {
      j++;
      continue;
    }
    if (s[j] === '[') depth++;
    else if (s[j] === ']' && --depth === 0) break;
  }
  if (j >= s.length || s[j + 1] !== '(') return null;
  const text = s.slice(i + 1, j);
  let k = j + 2;
  depth = 1;
  for (; k < s.length; k++) {
    if (s[k] === '(') depth++;
    else if (s[k] === ')' && --depth === 0) break;
    else if (/\s/.test(s[k]) && s[k] !== ' ') return null;
  }
  if (k >= s.length) return null;
  const href = s.slice(j + 2, k).trim().replace(/^<(.*)>$/, '$1');
  if (!href) return null;
  return { text, href, end: k + 1 };
}

/** The links of a text, for the build check: each address and whether it is safe to open. */
export function linksIn(text: string): { href: string; safe: boolean }[] {
  const out: { href: string; safe: boolean }[] = [];
  const s = String(text ?? '');
  for (let i = s.indexOf('['); i >= 0; i = s.indexOf('[', i + 1)) {
    if (s[i - 1] === '\\') continue;
    const link = readLink(s, i);
    if (link) out.push({ href: link.href, safe: safeHref(link.href) !== null });
  }
  return out;
}

/** The words of a Markdown text with no marks: for a record, a name for screen readers or a search. */
/** The words of inline nodes, with no marks. A line break is a new line. */
const inlineText = (nodes: Inline[]): string => nodes.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? '\n' : inlineText(n.c))).join('');

export function plainOf(text: string): string {
  const inline = inlineText;
  return parseMarkdown(text)
    .map((b) => (b.t === 'p' ? inline(b.c) : b.items.map((item, i) => `${b.t === 'ol' ? `${(b.start ?? 1) + i}.` : '-'} ${inline(item)}`).join('\n')))
    .join('\n\n');
}

// ------------------------------------------------------------------ DOM

export interface RichOptions {
  /** False in a sandboxed frame with no popups: a link shows its address and a Copy button, and does not open. */
  canOpen: boolean;
  /** Words for the Copy button of an address. */
  words: { copyAddress: string; copied: string; copyManual: string };
  /**
   * Plain words as nodes: the glossary marks its terms here. Not used for the words of a link. `around`
   * has the characters just before and after the words, also when they are in other nodes
   * (`**payee**s`): a term must be a whole word of the text that the user sees.
   */
  terms?: (text: string, around: Around) => Node[];
}

/** The character just before and just after a part of a text (empty at the start or the end). */
export interface Around {
  before: string;
  after: string;
}
const lastChar = (s: string) => Array.from(s.slice(-2)).pop() ?? '';
const firstChar = (s: string) => Array.from(s.slice(0, 2))[0] ?? '';

/** The text as elements: `<p>`, `<ul>`, `<ol>`, `<strong>`, `<em>`, `<a>`. */
export function richText(text: string, options: RichOptions): HTMLElement {
  return h('div', { class: 'wz-rich' }, blockNodes(parseMarkdown(text), options));
}

/** Paragraphs and lists as elements. */
export function blockNodes(blocks: Block[], options: RichOptions): HTMLElement[] {
  return blocks.map((block) =>
    block.t === 'p' ? h('p', null, inlineNodes(block.c, options)) : h(block.t, { class: 'wz-list', start: block.start === undefined ? null : String(block.start) }, block.items.map((item) => h('li', null, inlineNodes(item, options)))),
  );
}

/** The visible characters next to node `i` of a list, also from the nodes around the list (`around`). */
export const aroundOf = (nodes: Inline[], i: number, around: Around = { before: '', after: '' }): Around => ({
  before: lastChar(around.before + inlineText(nodes.slice(0, i))),
  after: firstChar(inlineText(nodes.slice(i + 1)) + around.after),
});

export function inlineNodes(nodes: Inline[], options: RichOptions, around: Around = { before: '', after: '' }): Node[] {
  const near = (i: number) => aroundOf(nodes, i, around);
  return nodes.flatMap((n, i): Node | Node[] => {
    if (n.t === 'text') return options.terms ? options.terms(n.v, near(i)) : document.createTextNode(n.v);
    if (n.t === 'br') return h('br');
    if (n.t === 'b') return h('strong', null, inlineNodes(n.c, options, near(i)));
    if (n.t === 'i') return h('em', null, inlineNodes(n.c, options, near(i)));
    // the words of a link are not marked: a term in a link would be a button in a link
    const words = inlineNodes(n.c, { ...options, terms: undefined });
    if (options.canOpen) return h('a', { class: 'wz-md-link', href: n.href, target: '_blank', rel: 'noopener noreferrer' }, words);
    return blockedLink(n.href, words, options);
  });
}

/**
 * A link in a frame that cannot open it: the words, the address to select, and Copy. Copy uses the old
 * way (a selection and the copy command): the Clipboard API is blocked in a sandboxed frame.
 */
function blockedLink(href: string, label: Node[], options: RichOptions): HTMLElement {
  const address = h('span', { class: 'wz-link-address', translate: 'no' }, href);
  const status = h('span', { class: 'wz-link-status', role: 'status' });
  const sameText = label.length === 1 && label[0].textContent === href;
  const copy = h('button', {
    type: 'button',
    class: 'wz-link-copy',
    'data-action': 'copy-address',
    onClick: () => {
      const range = document.createRange();
      range.selectNodeContents(address);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      let done = false;
      try {
        done = document.execCommand('copy');
      } catch {
        done = false;
      }
      status.textContent = done ? options.words.copied : options.words.copyManual;
    },
  }, options.words.copyAddress);
  return h('span', { class: 'wz-link-off', 'data-href': href }, sameText ? null : [h('span', null, label), ' '], address, ' ', copy, status);
}
