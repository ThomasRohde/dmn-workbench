/**
 * Markdown for the notes on the Map: a small reader that gives a tree, and the plain lines of that tree.
 *
 * It reads the common part of Markdown: headings, bold, italic, struck text, lists (also inside each other),
 * quotes, links, inline code, code blocks, tables and lines. It gives no HTML. A piece of HTML in a note is plain text,
 * and a link is kept only when it is a web address or a mail address. So a note cannot carry a script.
 *
 * One difference from the standard: a line end inside a paragraph is a line break. A note that was written as
 * plain text keeps its lines that way.
 */

export type Inline =
  | { t: 'text'; s: string }
  | { t: 'code'; s: string }
  | { t: 'br' }
  | { t: 'strong' | 'em' | 'del'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] };

export type MdBlock =
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'p'; c: Inline[] }
  | { t: 'list'; ordered: boolean; start: number; items: MdBlock[][] }
  | { t: 'quote'; c: MdBlock[] }
  | { t: 'code'; text: string }
  | { t: 'table'; align: MdAlign[]; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' };

/** How a column of a table is aligned. Null: as the text runs. */
export type MdAlign = 'left' | 'center' | 'right' | null;

/** The format of a note with Markdown, as the DMN file has it in `textFormat`. */
export const MARKDOWN = 'text/markdown';
export const isMarkdown = (note: { textFormat?: string }) => (note.textFormat ?? '').toLowerCase() === MARKDOWN;

// ---------------------------------------------------------------- inline

/** A link that is safe to follow: the web and mail only. */
export function safeHref(url: string): string | null {
  const u = url.trim();
  return /^(https?:\/\/|mailto:)[^\s]+$/i.test(u) ? u : null;
}

const INLINE = new RegExp([
  /\\([!-/:-@[-`{-~])/,                                                         // 1: a character with a backslash
  /(`+)([\s\S]+?)\2(?!`)/,                                                      // 2, 3: code
  /!?\[((?:[^[\]\\]|\\.)*)\]\(\s*<?((?:[^\s<>()]|\([^\s<>()]*\))*)>?(?:\s+"[^"]*")?\s*\)/,          // 4, 5: a link or a picture
  /<((?:https?:\/\/|mailto:)[^\s<>]+)>/,                                        // 6: an address between < and >
  /\bhttps?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"]/,                                    // an address in the text
  /\*\*\*(?=[^\s*])([\s\S]*?[^\s*])\*\*\*/,                                       // 7: bold and italic
  /\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/,                                                 // 8: bold
  /(?<![A-Za-z0-9])__(?=\S)([\s\S]*?\S)__(?![A-Za-z0-9])/,                      // 9: bold
  /~~(?=\S)([\s\S]*?\S)~~/,                                                     // 10: struck
  /\*(?=[^\s*])([\s\S]*?[^\s*])\*/,                                             // 11: italic
  /(?<![A-Za-z0-9_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![A-Za-z0-9_])/,              // 12: italic
  /\n/,
].map(r => r.source).join('|'), 'g');

export function parseInline(src: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  const text = (s: string) => { if (!s) return; const last = out[out.length - 1]; if (last?.t === 'text') last.s += s; else out.push({ t: 'text', s }); };
  if (depth > 8) { text(src); return out; }
  const re = new RegExp(INLINE.source, 'g');
  let at = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    text(src.slice(at, m.index));
    at = m.index + m[0].length;
    const inner = (s: string) => parseInline(s, depth + 1);
    if (m[0] === '\n') out.push({ t: 'br' });
    else if (m[1] !== undefined) text(m[1]);
    else if (m[2] !== undefined) out.push({ t: 'code', s: m[3].replace(/\n/g, ' ').replace(/^ (.*[^ ].*) $/, '$1') });
    else if (m[4] !== undefined) {
      const href = m[0].startsWith('!') ? null : safeHref(m[5]);
      // a picture, or a link that is not safe: only its words stay
      if (href) out.push({ t: 'link', href, c: inner(m[4]) });
      else for (const x of inner(m[4])) { if (x.t === 'text') text(x.s); else out.push(x); }
    }
    else if (m[6] !== undefined) out.push({ t: 'link', href: m[6], c: [{ t: 'text', s: m[6].replace(/^mailto:/i, '') }] });
    else if (m[7] !== undefined) out.push({ t: 'strong', c: [{ t: 'em', c: inner(m[7]) }] });
    else if (m[8] !== undefined || m[9] !== undefined) out.push({ t: 'strong', c: inner(m[8] ?? m[9]) });
    else if (m[10] !== undefined) out.push({ t: 'del', c: inner(m[10]) });
    else if (m[11] !== undefined || m[12] !== undefined) out.push({ t: 'em', c: inner(m[11] ?? m[12]) });
    else out.push({ t: 'link', href: m[0], c: [{ t: 'text', s: m[0] }] });
  }
  text(src.slice(at));
  return out;
}

// ---------------------------------------------------------------- blocks

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const QUOTE = /^ {0,3}>[ \t]?/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
/** The line under the head of a table: `| --- | :---: | ---: |`. */
const TABLE_RULE = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
/** The cells of a table row. A `|` after a backslash, and a `|` inside code, is text. */
function cellsOf(line: string): string[] {
  const cells: string[] = [];
  let cell = '', code = 0;
  const t = line.trim();
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '\\' && t[i + 1] === '|') { cell += '|'; i++; continue; }
    if (ch === '`') {
      let n = 1;
      while (t[i + n] === '`') n++;
      if (!code) code = t.indexOf('`'.repeat(n), i + n) >= 0 ? n : 0;
      else if (code === n) code = 0;
      cell += '`'.repeat(n);
      i += n - 1;
      continue;
    }
    if (ch === '|' && !code) { cells.push(cell); cell = ''; continue; }
    cell += ch;
  }
  cells.push(cell);
  // the bars at the two ends of the line are not cells
  if (t.startsWith('|')) cells.shift();
  if (t.endsWith('|') && !t.endsWith('\\|') && cells.length) cells.pop();
  return cells.map(c => c.trim());
}
/** True when a table starts at this line: a row with a bar, then the line under the head with as many cells. */
function tableAt(lines: string[], i: number): boolean {
  const head = lines[i], rule = lines[i + 1];
  if (rule === undefined || !head.includes('|') || !rule.includes('-') || !TABLE_RULE.test(rule) || indentOf(head) >= 4) return false;
  if (!rule.includes('|') && !head.trim().startsWith('|')) return false;
  return cellsOf(head).length === cellsOf(rule).length;
}
const indentOf = (line: string) => /^[ \t]*/.exec(line)![0].replace(/\t/g, '    ').length;
const blank = (line: string) => !line.trim();

export function parseMarkdown(src: string, depth = 0): MdBlock[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: MdBlock[] = [];
  if (depth > 6) { if (src.trim()) out.push({ t: 'p', c: parseInline(src.trim()) }); return out; }
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) { i++; continue; }
    const fence = FENCE.exec(line);
    if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
      const body: string[] = [];
      const close = new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}[ \\t]*$`);
      for (i++; i < lines.length && !close.test(lines[i]); i++) body.push(lines[i]);
      i++;
      out.push({ t: 'code', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) { out.push({ t: 'h', level: heading[1].length, c: parseInline((heading[2] ?? '').trim()) }); i++; continue; }
    if (RULE.test(line)) { out.push({ t: 'hr' }); i++; continue; }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) body.push(lines[i].replace(QUOTE, ''));
      out.push({ t: 'quote', c: parseMarkdown(body.join('\n'), depth + 1) });
      continue;
    }
    if (tableAt(lines, i)) {
      const head = cellsOf(line);
      const align = cellsOf(lines[i + 1]).map((c): MdAlign => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null));
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && !blank(lines[i]) && lines[i].includes('|') && !HEADING.test(lines[i]) && !QUOTE.test(lines[i]) && !FENCE.test(lines[i]); i++) {
        // a row has as many cells as the head: the rest is cut, and a short row gets empty cells
        const cells = cellsOf(lines[i]);
        rows.push(head.map((_, k) => parseInline(cells[k] ?? '')));
      }
      out.push({ t: 'table', align, head: head.map(c => parseInline(c)), rows });
      continue;
    }
    const first = ITEM.exec(line);
    if (first && first[1].length < 4) {
      const base = first[1].length, ordered = /\d/.test(first[2]);
      const items: MdBlock[][] = [];
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered || RULE.test(lines[i])) break;
        // the text of the item starts after the mark; the lines under it belong to it when they are further in
        const body = [lines[i].slice(m[0].length)];
        for (i++; i < lines.length; i++) {
          if (blank(lines[i])) {
            let next = i + 1;
            while (next < lines.length && blank(lines[next])) next++;
            if (next < lines.length && indentOf(lines[next]) > base) { body.push(''); continue; }
            break;
          }
          if (indentOf(lines[i]) <= base) break;
          body.push(lines[i].replace(new RegExp(`^[ \\t]{0,${base + 2}}`), ''));
        }
        items.push(parseMarkdown(body.join('\n'), depth + 1));
        // blank lines between two items of the same list
        let next = i;
        while (next < lines.length && blank(lines[next])) next++;
        const more = next < lines.length ? ITEM.exec(lines[next]) : null;
        if (more && more[1].length === base && /\d/.test(more[2]) === ordered) i = next;
      }
      out.push({ t: 'list', ordered, start: ordered ? Number.parseInt(first[2], 10) || 1 : 1, items });
      continue;
    }
    const para: string[] = [];
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (blank(l) || (para.length && (HEADING.test(l) || RULE.test(l) || QUOTE.test(l) || FENCE.test(l) || (ITEM.test(l) && indentOf(l) < 4) || tableAt(lines, i)))) break;
      para.push(l.trim());
    }
    out.push({ t: 'p', c: parseInline(para.join('\n')) });
  }
  return out;
}

// ---------------------------------------------------------------- plain lines

/** One line of a note without the marks: for a picture of the diagram, for a document and to work out a size. */
export interface MdLine { text: string; bold?: boolean; mono?: boolean; /** Steps to the right: a list inside a list, a quote. */ indent: number; /** The first line of a block: it has a small gap above it. */ gap?: boolean }

const inlineText = (c: Inline[]): string => c.map(x => (x.t === 'text' || x.t === 'code' ? x.s : x.t === 'br' ? '\n' : inlineText(x.c))).join('');

export function markdownLines(blocks: MdBlock[], indent = 0): MdLine[] {
  const out: MdLine[] = [];
  const add = (lines: MdLine[]) => { lines.forEach((l, k) => out.push(k === 0 && out.length ? { ...l, gap: true } : l)); };
  for (const b of blocks) {
    if (b.t === 'h') add([{ text: inlineText(b.c), bold: true, indent }]);
    else if (b.t === 'p') add(inlineText(b.c).split('\n').map(text => ({ text, indent })));
    else if (b.t === 'code') add(b.text.split('\n').map(text => ({ text, mono: true, indent })));
    else if (b.t === 'hr') add([{ text: '———', indent }]);
    // a table: one line for each row, the head in bold
    else if (b.t === 'table') add([{ text: b.head.map(inlineText).join(' | '), bold: true, indent }, ...b.rows.map(r => ({ text: r.map(inlineText).join(' | '), indent }))]);
    else if (b.t === 'quote') add(markdownLines(b.c, indent + 1));
    else {
      const items: MdLine[] = [];
      b.items.forEach((item, n) => {
        const mark = b.ordered ? `${b.start + n}. ` : '• ';
        const lines = markdownLines(item, indent + 1).map(l => ({ ...l, gap: false }));
        if (!lines.length) lines.push({ text: '', indent: indent + 1, gap: false });
        // the mark stands before the first line of the item
        lines[0] = { ...lines[0], text: mark + lines[0].text, indent };
        items.push(...lines);
      });
      add(items);
    }
  }
  return out;
}

/** The text of a note as a reader sees it: without the marks of Markdown. */
export const markdownText = (src: string): string => markdownLines(parseMarkdown(src)).map(l => '  '.repeat(l.indent) + l.text).join('\n');

/** The first line of a note, for a title or a label. */
export function noteTitle(note: { text: string; textFormat?: string }, max = 60): string {
  const first = (isMarkdown(note) ? markdownLines(parseMarkdown(note.text)).find(l => l.text.trim())?.text : note.text.split(/\r?\n/).find(l => l.trim())) ?? '';
  const t = first.trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}
