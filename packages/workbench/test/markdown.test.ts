import { describe, expect, it } from 'vitest';
import { parseMarkdown, parseInline, markdownLines, markdownText, noteTitle, safeHref, isMarkdown, MARKDOWN } from '../src/markdown';
import { noteSize, NOTE_MAX_HEIGHT } from '../src/diagram';
import { createNode, setNoteText, nodeLabel } from '../src/model-ops';
import { parseDmn, serializeDmn } from '@dmn-workbench/engine';

const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="m" namespace="n"></definitions>';

describe('Markdown of a note: blocks', () => {
  it('reads a heading, a paragraph and a list', () => {
    const tree = parseMarkdown('### Why 620?\n\nThe limit comes from **Credit Policy 4.2**.\n\n- one\n- two\n');
    expect(tree.map(b => b.t)).toEqual(['h', 'p', 'list']);
    expect(tree[0]).toMatchObject({ t: 'h', level: 3, c: [{ t: 'text', s: 'Why 620?' }] });
    expect(tree[2]).toMatchObject({ t: 'list', ordered: false });
    expect((tree[2] as { items: unknown[] }).items).toHaveLength(2);
  });
  it('reads a list with numbers, with its first number', () => {
    const [list] = parseMarkdown('3. three\n4. four');
    expect(list).toMatchObject({ t: 'list', ordered: true, start: 3 });
  });
  it('reads a list inside a list', () => {
    const [list] = parseMarkdown('- a\n  - a1\n  - a2\n- b');
    const items = (list as { items: { t: string }[][] }).items;
    expect(items).toHaveLength(2);
    expect(items[0].map(b => b.t)).toEqual(['p', 'list']);
  });
  it('reads a quote, a code block and a line', () => {
    expect(parseMarkdown('> said\n> twice\n\n```\na < b\n**not bold**\n```\n\n---').map(b => b.t)).toEqual(['quote', 'code', 'hr']);
    expect(parseMarkdown('```\na < b\n```')[0]).toEqual({ t: 'code', text: 'a < b' });
  });
  it('keeps the lines of plain text: a line end is a line break', () => {
    const [p] = parseMarkdown('first line\nsecond line');
    expect(p).toEqual({ t: 'p', c: [{ t: 'text', s: 'first line' }, { t: 'br' }, { t: 'text', s: 'second line' }] });
  });
  it('a heading ends a paragraph, and a list starts without a blank line', () => {
    expect(parseMarkdown('text\n# Head\n- item').map(b => b.t)).toEqual(['p', 'h', 'list']);
  });
  it('takes text of any shape without an error', () => {
    for (const text of ['', '\n\n', '#', '-', '>', '```', '* * *', '[', '**', '`', '1.', '    code?', '- \n- ', '> - a\n> - b', '\\', '_'.repeat(50), '['.repeat(200), '- '.repeat(40)]) {
      expect(() => markdownLines(parseMarkdown(text))).not.toThrow();
    }
  });
});

describe('Markdown of a note: inline', () => {
  it('reads bold, italic, struck text and code', () => {
    expect(parseInline('a **b** *c* _d_ ~~e~~ `f`')).toEqual([
      { t: 'text', s: 'a ' }, { t: 'strong', c: [{ t: 'text', s: 'b' }] }, { t: 'text', s: ' ' }, { t: 'em', c: [{ t: 'text', s: 'c' }] }, { t: 'text', s: ' ' },
      { t: 'em', c: [{ t: 'text', s: 'd' }] }, { t: 'text', s: ' ' }, { t: 'del', c: [{ t: 'text', s: 'e' }] }, { t: 'text', s: ' ' }, { t: 'code', s: 'f' },
    ]);
  });
  it('reads bold and italic together, as the two buttons of the editor write it', () => {
    expect(parseInline('***both*** and **bold *inside***')).toEqual([
      { t: 'strong', c: [{ t: 'em', c: [{ t: 'text', s: 'both' }] }] }, { t: 'text', s: ' and ' },
      { t: 'strong', c: [{ t: 'text', s: 'bold ' }, { t: 'em', c: [{ t: 'text', s: 'inside' }] }] },
    ]);
    expect(markdownText('***both***')).toBe('both');
  });
  it('leaves a name with underscores and a product sign alone', () => {
    expect(parseInline('credit_risk_category and 2 * 3 * 4')).toEqual([{ t: 'text', s: 'credit_risk_category and 2 * 3 * 4' }]);
  });
  it('reads a link, and an address in the text', () => {
    expect(parseInline('[the page](https://example.com/a) and https://example.com/b.')).toEqual([
      { t: 'link', href: 'https://example.com/a', c: [{ t: 'text', s: 'the page' }] }, { t: 'text', s: ' and ' },
      { t: 'link', href: 'https://example.com/b', c: [{ t: 'text', s: 'https://example.com/b' }] }, { t: 'text', s: '.' },
    ]);
  });
  it('keeps only a link to the web or to a mail address', () => {
    expect(safeHref('https://example.com')).toBe('https://example.com');
    expect(safeHref('mailto:a@example.com')).toBe('mailto:a@example.com');
    for (const bad of ['javascript:alert(1)', 'JaVaScript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'vbscript:x', '//example.com', ' javascript:alert(1)']) expect(safeHref(bad)).toBeNull();
    expect(parseInline('[click](javascript:alert(1))')).toEqual([{ t: 'text', s: 'click' }]);
  });
  it('a picture gives only its words, and HTML stays text', () => {
    expect(parseInline('![a cat](https://example.com/cat.png)')).toEqual([{ t: 'text', s: 'a cat' }]);
    expect(parseInline('<script>alert(1)</script>')).toEqual([{ t: 'text', s: '<script>alert(1)</script>' }]);
    expect(JSON.stringify(parseMarkdown('<img src=x onerror=alert(1)>\n\n<b>bold</b>'))).not.toMatch(/"t":"(?!p|text|br)/);
  });
  it('a backslash takes the meaning of a mark away', () => {
    expect(parseInline('\\*not italic\\*')).toEqual([{ t: 'text', s: '*not italic*' }]);
  });
});

describe('Markdown of a note: plain lines', () => {
  it('gives the text without the marks', () => {
    expect(markdownText('### Why 620?\n\nThe limit comes from **Credit Policy 4.2**.\n\n- Under `620`: decline\n- [more](https://example.com)\n\n1. one\n2. two')).toBe(
      'Why 620?\nThe limit comes from Credit Policy 4.2.\n\u2022 Under 620: decline\n\u2022 more\n1. one\n2. two');
  });
  it('marks a heading as bold, and the lines of a list inside a list go further in', () => {
    const lines = markdownLines(parseMarkdown('# Head\n- a\n  - a1'));
    expect(lines.map(l => [l.text, !!l.bold, l.indent])).toEqual([['Head', true, 0], ['\u2022 a', false, 0], ['\u2022 a1', false, 1]]);
  });
  it('gives the first line as the title of a note', () => {
    expect(noteTitle({ text: '## Open points\n\n1. Ask Risk', textFormat: MARKDOWN })).toBe('Open points');
    expect(noteTitle({ text: '## Not a heading here\nmore' })).toBe('## Not a heading here');
    expect(noteTitle({ text: 'x'.repeat(100) }, 20)).toHaveLength(20);
  });
});

describe('a note in the model', () => {
  it('a new note is Markdown, and the file keeps the format', () => {
    const model = parseDmn(EMPTY).model!;
    const note = createNode(model, 'textAnnotation', '# Title\n\n**bold** text');
    expect(isMarkdown(note as { textFormat?: string })).toBe(true);
    expect(nodeLabel(note)).toBe('Title');
    const xml = serializeDmn(model);
    expect(xml).toContain('textFormat="text/markdown"');
    const again = parseDmn(xml).model!.artifacts[0] as { text: string; textFormat?: string };
    expect(again.text).toBe('# Title\n\n**bold** text');
    expect(isMarkdown(again)).toBe(true);
  });
  it('a plain note becomes Markdown when its text is set in the editor', () => {
    const model = parseDmn(EMPTY.replace('</definitions>', '<textAnnotation id="n1"><text>plain *text*</text></textAnnotation></definitions>')).model!;
    const note = model.artifacts[0] as { id: string; text: string; textFormat?: string };
    expect(isMarkdown(note)).toBe(false);
    expect(setNoteText(model, 'n1', 'now\r\nMarkdown')).toBeNull();
    expect(note.text).toBe('now\nMarkdown');
    expect(isMarkdown(note)).toBe(true);
    expect(setNoteText(model, 'nothing', 'x')).toMatch(/not in the model/);
  });
  it('the size of a Markdown note follows its lines, up to a limit', () => {
    const small = noteSize('one line', 220, true), more = noteSize('# Head\n\n- a\n- b\n- c\n\ntext', 220, true);
    expect(more.height).toBeGreaterThan(small.height);
    expect(noteSize(Array.from({ length: 80 }, (_, i) => `- line ${i}`).join('\n'), 220, true).height).toBe(NOTE_MAX_HEIGHT);
    // a plain note is as before: as high as its lines need
    expect(noteSize('a\nb\nc').height).toBe(noteSize('a\nb\nc', 220, false).height);
  });
});

describe('Markdown of a note: a table', () => {
  const src = 'Limits:\n| Score | Limit | Note |\n|---|---:|:---:|\n| 620 | 10 000 | **low** |\n| 700 | 25 000 |\n| a \\| b | `x | y` | c | too much |\n\nAfter.';

  it('reads the head, the sides of the columns and the rows', () => {
    const tree = parseMarkdown(src);
    expect(tree.map(b => b.t)).toEqual(['p', 'table', 'p']);
    const table = tree[1] as Extract<(typeof tree)[number], { t: 'table' }>;
    expect(table.align).toEqual([null, 'right', 'center']);
    expect(table.head.map(c => c.map(x => (x.t === 'text' ? x.s : '')).join(''))).toEqual(['Score', 'Limit', 'Note']);
    expect(table.rows).toHaveLength(3);
    expect(table.rows[0][2]).toEqual([{ t: 'strong', c: [{ t: 'text', s: 'low' }] }]);
    // a short row gets an empty cell, and a long row loses the cells that have no column
    expect(table.rows[1][2]).toEqual([]);
    expect(table.rows[2]).toHaveLength(3);
    // a bar after a backslash and a bar inside code are text
    expect(table.rows[2][0]).toEqual([{ t: 'text', s: 'a | b' }]);
    expect(table.rows[2][1]).toEqual([{ t: 'code', s: 'x | y' }]);
  });

  it('gives one plain line for each row, the head in bold', () => {
    expect(markdownLines(parseMarkdown('| A | B |\n|---|---|\n| 1 | 2 |'))).toEqual([{ text: 'A | B', bold: true, indent: 0 }, { text: '1 | 2', indent: 0 }]);
    expect(markdownText('A | B\n--- | ---\n1 | 2')).toBe('A | B\n1 | 2');
  });

  it('a line with a bar and no line under the head is plain text', () => {
    expect(parseMarkdown('a | b\nc | d').map(b => b.t)).toEqual(['p']);
    expect(parseMarkdown('| a | b |\n|---|').map(b => b.t)).toEqual(['p']);
    expect(parseMarkdown('Title\n---').map(b => b.t)).not.toContain('table');
    expect(parseMarkdown('- a | b\n- c').map(b => b.t)).toEqual(['list']);
  });

  it('a table has no HTML of its own', () => {
    const table = parseMarkdown('| <b>x</b> |\n|---|\n| <script>alert(1)</script> |')[0] as { t: 'table'; head: unknown[][]; rows: unknown[][][] };
    expect(table.head[0]).toEqual([{ t: 'text', s: '<b>x</b>' }]);
    expect(table.rows[0][0]).toEqual([{ t: 'text', s: '<script>alert(1)</script>' }]);
  });
});
