/**
 * The documentation blocks as Markdown, in the form that GitHub, GitLab, Azure DevOps and most wikis read.
 */
import type { Block, Cell } from './doc';

/**
 * Words of the model as plain Markdown text. A sign that Markdown or HTML reads as markup gets a backslash, so
 * `<manual>` and `*required*` show as they are written in the model.
 */
export const plainText = (s: string) => s
  .replace(/[\\`*_[\]<>#~|]/g, '\\$&')
  .replace(/&(?=#?\w+;)/g, '&amp;')
  // the start of a line that would make a list
  .replace(/^(\s*)([-+])(?=\s)/gm, '$1\\$2')
  .replace(/^(\s*\d+)([.)])(?=\s)/gm, '$1\\$2');

/** Text in a table cell: no bar ends the cell, and a new line stays a new line. */
const inCell = (s: string) => plainText(s).replace(/\r?\n/g, '<br>');

/**
 * FEEL as code, one piece for each line: a code span does not survive a new line in every reader.
 * `inTable`: a bar inside backticks still ends a table cell, so it is escaped there, and only there.
 */
function codeLines(s: string, inTable: boolean): string[] {
  if (!s) return [];
  return s.split(/\r?\n/).map(line => {
    if (!line.trim()) return '';
    // one backtick more than the longest run in the line, so no run in the text can end the code
    const fence = '`'.repeat(Math.max(0, ...(line.match(/`+/g) ?? []).map(run => run.length)) + 1);
    const pad = line.includes('`') ? ' ' : '';
    // Leading spaces show the nesting.
    const indent = line.match(/^ */)![0].length;
    return '&nbsp;'.repeat(indent) + fence + pad + (inTable ? line.trim().replace(/\|/g, '\\|') : line.trim()) + pad + fence;
  });
}
/** FEEL in a table cell. */
const codeCell = (s: string) => codeLines(s, true).join('<br>');
/** A text as a link, when it has a web address. The address is in angle brackets, so a bracket in it is a part of it. */
const linked = (md: string, href: string | undefined) => (href && /^https?:\/\/[^\s<>]+$/i.test(href) ? `[${md}](<${href}>)` : md);
const cell = (c: Cell) => linked(c.code ? codeCell(c.text) : inCell(c.text), c.href) + (c.detail ? '<br>' + codeCell(c.detail) : '');

const PART = { when: 'When', then: 'Then', note: 'Note' } as const;

function table(b: Extract<Block, { kind: 'table' }>): string {
  // Markdown has one head row. So the part of a decision table goes in front of the column name.
  const columns = b.head[b.head.length - 1].map(c => {
    const name = cell(c);
    return b.head.length > 1 && c.part ? (name && name !== PART[c.part] ? `${PART[c.part]}: ${name}` : PART[c.part]) : name || (b.head.length > 1 ? '#' : '');
  });
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(columns), line(columns.map(() => '---')), ...b.rows.map(r => line(r.map(cell)))].join('\n');
}

function fenced(text: string): string {
  let fence = '```';
  while (text.includes(fence)) fence += '`';
  return `${fence}\n${text}\n${fence}`;
}

/** The blocks as Markdown. `diagram`: the file name of the picture, for the diagram block. */
export function toMarkdown(blocks: Block[], diagram?: string | null): string {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.kind) {
      case 'heading': out.push(`${'#'.repeat(b.level)} ${plainText(b.text.replace(/\r?\n/g, ' '))}`); break;
      case 'para': out.push(b.soft ? b.text.split(/\r?\n/).map(l => `_${plainText(l.trim())}_`).join('  \n') : plainText(b.text).replace(/\r?\n/g, '  \n')); break;
      case 'facts': out.push(b.rows.map(r => `- **${plainText(r.label)}:** ${linked(r.code ? codeLines(r.value, false).filter(Boolean).join('; ') : plainText(r.value.replace(/\r?\n/g, ' ')), r.href)}`).join('\n')); break;
      case 'table': out.push(table(b)); break;
      case 'code': out.push(fenced(b.text)); break;
      case 'diagram':
        // the name of a file, not an address: "#", "?" and a bracket are a part of the name
        if (diagram) out.push(`![Diagram](${encodeURIComponent(diagram).replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))})`);
        else if (out.length && out[out.length - 1].startsWith('## ')) out.pop();
        break;
    }
  }
  return out.join('\n\n') + '\n';
}
