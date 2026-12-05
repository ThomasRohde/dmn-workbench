/**
 * Shows the Markdown of a note as formatted text. The tree comes from markdown.ts, and each part of it becomes
 * an element here: there is no HTML text anywhere, so the text of a note cannot add elements of its own.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseMarkdown, type Inline, type MdBlock } from '../markdown';

function inline(c: Inline[], links: boolean): ComponentChildren {
  return c.map(x => {
    if (x.t === 'text') return x.s;
    if (x.t === 'br') return <br />;
    if (x.t === 'code') return <code>{x.s}</code>;
    // on the Map a link is only text with a line under it: a click there selects and moves the note
    if (x.t === 'link') return links ? <a href={x.href} target="_blank" rel="noopener noreferrer">{inline(x.c, links)}</a> : <u class="md-link">{inline(x.c, links)}</u>;
    if (x.t === 'strong') return <strong>{inline(x.c, links)}</strong>;
    if (x.t === 'em') return <em>{inline(x.c, links)}</em>;
    return <del>{inline(x.c, links)}</del>;
  });
}

function blocks(list: MdBlock[], links: boolean): ComponentChildren {
  return list.map(b => {
    if (b.t === 'h') return <div class={`md-h md-h${Math.min(b.level, 4)}`} role="heading" aria-level={b.level + 1}>{inline(b.c, links)}</div>;
    if (b.t === 'p') return <p>{inline(b.c, links)}</p>;
    if (b.t === 'code') return <pre><code>{b.text}</code></pre>;
    if (b.t === 'hr') return <hr />;
    if (b.t === 'quote') return <blockquote>{blocks(b.c, links)}</blockquote>;
    if (b.t === 'table') {
      const side = (k: number) => (b.align[k] ? `md-${b.align[k]}` : undefined);
      return (
        <div class="md-table-wrap">
          <table class="md-table">
            <thead><tr>{b.head.map((c, k) => <th scope="col" class={side(k)}>{inline(c, links)}</th>)}</tr></thead>
            <tbody>{b.rows.map(r => <tr>{r.map((c, k) => <td class={side(k)}>{inline(c, links)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    const items = b.items.map(item => <li>{item.length === 1 && item[0].t === 'p' ? inline(item[0].c, links) : blocks(item, links)}</li>);
    return b.ordered ? <ol start={b.start}>{items}</ol> : <ul>{items}</ul>;
  });
}

/** The formatted text of a note. `links`: a link can be followed (it opens outside the workbench). */
export function Markdown({ text, links = false, cls = '' }: { text: string; links?: boolean; cls?: string }) {
  const tree = useMemo(() => parseMarkdown(text), [text]);
  return <div class={`md ${cls}`.trim()}>{blocks(tree, links)}</div>;
}

/**
 * The text of a note in its shape on the Map. When the text is longer than the shape, the end fades out
 * (the class `clipped`). `size` changes when the shape gets another size: then the check runs again.
 */
export function NoteBody({ text, markdown, size, children }: { text: string; markdown: boolean; size: string; children?: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (el) setClipped(el.scrollHeight > el.clientHeight + 1);
  }, [text, markdown, size]);
  return (
    <div class={`node-label note-text${markdown ? ' note-md' : ''}${clipped ? ' clipped' : ''}`} ref={box} data-clipped={clipped ? 'true' : undefined}>
      {markdown ? <Markdown text={text} /> : <span>{text || 'No text'}</span>}
      {children}
    </div>
  );
}
