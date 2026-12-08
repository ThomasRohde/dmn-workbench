/**
 * The documentation blocks as HTML.
 *
 * Every style is written on the element itself. A wiki page, a document or a mail keeps only such styles
 * when content is pasted, and drops a style sheet. The file for print adds a small sheet for the page only.
 * No script, no frame and no event attribute: the server refuses a file that has one.
 */
import type { Block, Cell } from './doc';
import { esc } from './diagram-svg';

const FONT = "'Segoe UI', -apple-system, 'Helvetica Neue', Arial, sans-serif";
const MONO = "Consolas, 'SF Mono', Menlo, 'Courier New', monospace";
const INK = '#1c2530', SOFT = '#5b6775', LINE = '#c9d1da';
const PART: Record<NonNullable<Cell['part']>, string> = { when: '#e4eefb', then: '#e3f4e8', note: '#f3f0e4' };
const HEAD = '#eef1f5';

const text = (s: string) => esc(s).replace(/\r?\n/g, '<br>');
// pre-wrap: two spaces inside a FEEL string stay two spaces, and the indent of a nested expression stays
const mono = (s: string) => (s ? `<code style="font-family:${MONO};font-size:0.92em;white-space:pre-wrap">${text(s)}</code>` : '');
const HEADING: Record<number, string> = {
  1: `font-size:26px;margin:0 0 10px`,
  2: `font-size:20px;margin:30px 0 10px;padding-bottom:4px;border-bottom:1px solid ${LINE}`,
  3: `font-size:16px;margin:24px 0 6px`,
  4: `font-size:14px;margin:16px 0 6px`,
};
/**
 * A text as a link, when it has an `https:` address with no space, quote or control character in it. A saved
 * page may have only such a link: the host refuses another (host-core export-markup.ts). Another address is
 * shown as text under the text, when the text does not show it already.
 */
// eslint-disable-next-line no-control-regex
const LINKABLE = /^https:\/\/[^\s"'<>\\`\u0000-\u001F\u007F]+$/i;
const linked = (html: string, href: string | undefined) => {
  if (!href) return html;
  if (LINKABLE.test(href)) return `<a href="${esc(href)}">${html}</a>`;
  return html.includes(esc(href)) ? html : `${html}<br><span style="color:${SOFT}">${esc(href)}</span>`;
};
const cellStyle = (extra = '') => `border:1px solid ${LINE};padding:5px 9px;text-align:left;vertical-align:top;${extra}`;

function tableHtml(b: Extract<Block, { kind: 'table' }>): string {
  const head = b.head.map(row => `<tr>${row.map(c =>
    `<th${c.span && c.span > 1 ? ` colspan="${c.span}"` : ''} style="${cellStyle(`background:${c.part ? PART[c.part] : HEAD};font-weight:600;`)}">${c.code ? mono(c.text) : text(c.text)}${c.detail ? `<br><span style="font-weight:400">${mono(c.detail)}</span>` : ''}</th>`).join('')}</tr>`).join('');
  const rows = b.rows.map(row => `<tr>${row.map(c => `<td style="${cellStyle()}">${linked(c.code ? mono(c.text) : text(c.text), c.href)}</td>`).join('')}</tr>`).join('');
  return `<table style="border-collapse:collapse;margin:8px 0 14px;font-size:14px"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
}

/** The blocks as HTML, without a page around them. `diagram`: the picture as SVG text, for the diagram block. */
export function toHtml(blocks: Block[], diagram?: string | null): string {
  return blocks.map(b => {
    switch (b.kind) {
      case 'heading': return `<h${b.level} style="font-family:${FONT};color:${INK};${HEADING[b.level]}">${text(b.text)}</h${b.level}>`;
      case 'para': return `<p style="margin:6px 0 10px;${b.soft ? `color:${SOFT};` : ''}">${text(b.text)}</p>`;
      case 'facts': return `<table style="border-collapse:collapse;margin:6px 0 12px;font-size:14px"><tbody>${b.rows.map(r =>
        `<tr><th style="${cellStyle(`background:${HEAD};font-weight:600;white-space:nowrap;`)}">${text(r.label)}</th><td style="${cellStyle()}">${linked(r.code ? mono(r.value) : text(r.value), r.href)}</td></tr>`).join('')}</tbody></table>`;
      case 'table': return tableHtml(b);
      case 'code': return `<pre style="font-family:${MONO};font-size:13px;background:#f4f6f8;border:1px solid ${LINE};border-radius:4px;padding:9px 12px;margin:8px 0 14px;white-space:pre-wrap">${esc(b.text)}</pre>`;
      case 'diagram': return diagram ? `<div class="diagram" style="margin:8px 0 14px">${diagram}</div>` : '';
    }
  }).filter(Boolean).join('\n');
}

/** What goes to the clipboard: the blocks in one box that carries the font. */
export const toClipboardHtml = (blocks: Block[]) => `<div style="font-family:${FONT};font-size:14px;line-height:1.45;color:${INK}">\n${toHtml(blocks)}\n</div>`;

/** A whole page: opens in a browser, and prints well to paper or to a PDF file. */
export function htmlDocument(title: string, blocks: Block[], diagram?: string | null): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  body { font-family: ${FONT}; font-size: 14px; line-height: 1.45; color: ${INK}; background: #fff; max-width: 1000px; margin: 32px auto; padding: 0 24px; }
  .diagram svg { max-width: 100%; height: auto; }
  table { max-width: 100%; }
  @page { margin: 16mm 14mm; }
  @media print {
    body { margin: 0; padding: 0; max-width: none; font-size: 11pt; }
    h1, h2, h3, h4 { break-after: avoid; }
    tr, pre, .diagram { break-inside: avoid; }
    thead { display: table-header-group; }
    th, td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
${toHtml(blocks, diagram)}
</body>
</html>
`;
}
