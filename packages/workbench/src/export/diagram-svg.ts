/**
 * The diagram of a model as one SVG text that stands alone.
 *
 * The Map draws its labels as HTML inside the SVG, and takes its colours from the style sheet of the page. A file
 * for a wiki or a document cannot use either. So this file draws the same picture again with plain SVG only:
 * shapes, lines and text, with every colour written out. It needs no font file, no style sheet and no script.
 *
 * The picture is always in the light colours: it goes into documents, and they are light.
 */
import type { Bounds, DmnModel, Point } from '@dmn-workbench/engine';
import { diagramBox, dividerY, edgeGeometry, shapeOf } from '../diagram';
import { nodeLabel, type AnyNode, type LinkKind, type NodeKind } from '../model-ops';
import { importedInfo, importedOnDiagram } from '../imports/registry';
import { isMarkdown, markdownLines, parseMarkdown } from '../markdown';
import { LABEL_INSET, NODE_ICON_PATHS, nodeIcon, nodeIconPlace, nodeIconTransform } from '../node-icons';

export interface DiagramSvg {
  svg: string;
  /** The size of the picture in CSS pixels. */
  width: number;
  height: number;
}

export interface DiagramSvgOptions {
  /** The free space around the diagram. */
  padding?: number;
  /** A white background. Without it the picture is see-through. */
  background?: boolean;
  /** The width of a text in pixels. The browser measures it; a test gives its own. */
  measure?: (text: string, font: Font) => number;
}

export interface Font { size: number; weight: number }

const C = { fill: '#FFFFFF', line: '#5C7F96', text: '#003755', soft: '#4B5563', faint: '#6B7280', sand: '#F6F4F2', danger: '#B3261E', dangerBg: '#FBE9E8' };
export const FONT_FAMILY = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const LINE = 18;

export const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // half of a character pair that lost its other half: no text file can hold it
  .replace(/[\uD800-\uDFFF]/gu, '')
  // characters that XML does not allow
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '');
const num = (value: number) => String(Math.round(value * 100) / 100);

let ctx: CanvasRenderingContext2D | null | undefined;
/** The width of a text as the browser draws it. Without a browser: an estimate from the number of characters. */
export function measureText(text: string, font: Font): number {
  if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * font.size * (font.weight >= 500 ? 0.56 : 0.53);
  ctx.font = `${font.weight} ${font.size}px ${FONT_FAMILY}`;
  return ctx.measureText(text).width;
}

/**
 * Breaks a text into lines that fit a width. A word that is too long alone is cut. When there are more lines
 * than `maxLines`, the last line ends with "…".
 */
export function wrapText(text: string, width: number, maxLines: number, font: Font, measure: (text: string, font: Font) => number, keepBreaks = false): string[] {
  const fits = (s: string) => measure(s, font) <= width;
  const lines: string[] = [];
  const paragraphs = keepBreaks ? text.split(/\r?\n/) : [text.replace(/\s+/g, ' ').trim()];
  // one line more than what shows is enough to know that the text is cut: the rest is not measured
  const enough = () => lines.length > maxLines;
  for (const paragraph of paragraphs) {
    if (enough()) break;
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (enough()) break;
      if (line && fits(line + ' ' + word)) { line += ' ' + word; continue; }
      if (line) { lines.push(line); line = ''; }
      // a word that does not fit on a line of its own is cut between characters, never inside one (an emoji is two units)
      let rest = Array.from(word);
      while (rest.length > 1 && !enough() && !fits(rest.join(''))) {
        // the start that fits grows from one character: a line holds few characters, the word can hold thousands
        let cut = 1;
        let head = rest[0];
        while (cut < rest.length - 1 && fits(head + rest[cut])) head += rest[cut++];
        lines.push(head);
        rest = rest.slice(cut);
      }
      line = rest.join('');
    }
    if (line || keepBreaks) lines.push(line);
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, Math.max(1, maxLines));
  const last = Array.from(kept[kept.length - 1]);
  while (last.length > 1 && !fits(last.join('') + '…')) last.pop();
  kept[kept.length - 1] = last.join('').trimEnd() + '…';
  return kept;
}

function shape(kind: NodeKind, w: number, h: number, divider: number | undefined, attrs: string): string {
  if (kind === 'decision') return `<rect width="${num(w)}" height="${num(h)}" rx="4" ${attrs}/>`;
  if (kind === 'inputData') return `<rect width="${num(w)}" height="${num(h)}" rx="${num(h / 2)}" ${attrs}/>`;
  if (kind === 'bkm') return `<path d="M12 0H${num(w)}V${num(h - 12)}L${num(w - 12)} ${num(h)}H0V12Z" ${attrs}/>`;
  if (kind === 'knowledgeSource') return `<path d="M0 0H${num(w)}V${num(h - 6)}C${num(w * 0.8)} ${num(h - 16)} ${num(w * 0.7)} ${num(h + 5)} ${num(w / 2)} ${num(h - 5)}C${num(w * 0.3)} ${num(h - 15)} ${num(w * 0.2)} ${num(h + 4)} 0 ${num(h - 4)}Z" ${attrs}/>`;
  if (kind === 'decisionService') {
    return `<rect width="${num(w)}" height="${num(h)}" rx="16" fill="${C.sand}" fill-opacity="0.55" stroke="${C.line}" stroke-width="1.5"/>`
      + (divider !== undefined ? `<path d="M0 ${num(divider)}H${num(w)}" fill="none" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="6 4"/>` : '');
  }
  // a note: no frame, a bracket on the left
  return `<path d="M12 0H0V${num(h)}H12" fill="none" stroke="${C.line}" stroke-width="1.5"/>`;
}

const textLines = (lines: string[], x: number, firstBaseline: number, attrs: string) =>
  `<text ${attrs}>${lines.map((line, i) => `<tspan x="${num(x)}" y="${num(firstBaseline + i * LINE)}">${esc(line)}</tspan>`).join('')}</text>`;

/** Every node that the Map draws, frames first. */
export function diagramNodes(model: DmnModel): AnyNode[] {
  const all = [...model.drgElements, ...importedOnDiagram(model), ...model.artifacts.filter(a => a.kind === 'textAnnotation')] as AnyNode[];
  return [...all.filter(n => n.kind === 'decisionService'), ...all.filter(n => n.kind !== 'decisionService')];
}

function nodeSvg(model: DmnModel, n: AnyNode, b: Bounds, measure: (text: string, font: Font) => number): string {
  const imported = importedInfo(n);
  const isService = n.kind === 'decisionService' && !imported;
  const kind: NodeKind = n.kind === 'decisionService' && imported ? 'decision' : n.kind;
  const own = shapeOf(model, n.id);
  const stroke = imported?.missing ? C.danger : C.line;
  const attrs = imported
    ? `fill="${imported.missing ? C.dangerBg : C.sand}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="2 3" stroke-linecap="round"`
    : `fill="${C.fill}" stroke="${C.line}" stroke-width="1.5"`;
  const parts = [shape(kind, b.width, b.height, isService && own ? dividerY(own) - own.bounds.y : undefined, attrs)];
  const family = `font-family="${esc(FONT_FAMILY)}"`;
  if (isService) {
    const font = { size: 13, weight: 500 };
    const [line = ''] = wrapText(nodeLabel(n) || 'No name', b.width - 32, 1, font, measure);
    parts.push(`<text x="16" y="21.5" ${family} font-size="13" font-weight="500" fill="${C.soft}">${esc(line)}</text>`);
  } else if (n.kind === 'textAnnotation' && isMarkdown(n)) {
    // a note with Markdown: its lines without the marks, a heading in bold, a list further in. Text that has no room is left out.
    const max = Math.max(1, Math.floor((b.height - 8) / LINE));
    const rows: { text: string; bold: boolean; x: number }[] = [];
    for (const l of markdownLines(parseMarkdown(n.text))) {
      if (rows.length > max) break;
      const x = 16 + l.indent * 14;
      for (const part of wrapText(l.text || ' ', Math.max(40, b.width - 12 - x), max + 1, { size: 13, weight: l.bold ? 700 : 400 }, measure)) rows.push({ text: part, bold: !!l.bold, x });
    }
    const shown = rows.slice(0, max);
    if (rows.length > max) shown[max - 1] = { ...shown[max - 1], text: shown[max - 1].text.replace(/.{0,2}$/, '…') };
    parts.push(`<text ${family} font-size="13" fill="${C.soft}">${shown.map((r, i) => `<tspan x="${num(r.x)}" y="${num(20 + i * LINE)}"${r.bold ? ` font-weight="700" fill="${C.text}"` : ''}>${esc(r.text)}</tspan>`).join('')}</text>`);
  } else if (n.kind === 'textAnnotation') {
    const font = { size: 13, weight: 400 };
    const lines = wrapText(n.text, b.width - 28, Math.max(1, Math.floor((b.height - 4) / LINE)), font, measure, true);
    const first = (b.height - lines.length * LINE) / 2 + 13;
    parts.push(textLines(lines, 16, Math.max(13, first), `${family} font-size="13" fill="${C.soft}"`));
  } else {
    const font = n.kind === 'decision' && !imported ? { size: 15, weight: 500 } : { size: 14, weight: 400 };
    const label = imported ? `${imported.importName ? imported.importName + '.' : ''}${imported.localName}` : nodeLabel(n) || 'No name';
    // the wave at the bottom of a knowledge source takes a part of the height
    const room = n.kind === 'knowledgeSource' ? b.height - 8 : b.height;
    // the icon of what is in the node, as on the Map: the label keeps room for it
    const icon = n.kind === 'decisionService' ? null : nodeIcon(model, n);
    const inset = icon ? LABEL_INSET : { left: 12, right: 12 };
    const lines = wrapText(label, b.width - inset.left - inset.right, Math.max(1, Math.floor((room - 4) / LINE)), font, measure);
    const first = (room - lines.length * LINE) / 2 + LINE / 2 + font.size * 0.35;
    parts.push(textLines(lines, inset.left + (b.width - inset.left - inset.right) / 2, first, `${family} font-size="${font.size}" font-weight="${font.weight}" fill="${imported ? C.soft : C.text}" text-anchor="middle"`));
    if (icon) {
      const at = nodeIconPlace(n.kind, b.height, !!imported);
      parts.push(`<g transform="${nodeIconTransform(at)}" fill="none" stroke="${imported ? C.faint : C.line}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><title>${esc(icon.title)}</title>${NODE_ICON_PATHS[icon.name].map(d => `<path d="${d}"/>`).join('')}</g>`);
    }
  }
  if (imported) {
    const word = imported.missing ? 'not found' : 'imported', w = imported.missing ? 58 : 56;
    parts.push(`<g transform="translate(10 -8)"><rect width="${w}" height="16" rx="8" fill="${imported.missing ? C.danger : C.fill}" stroke="${stroke}"/><text x="${w / 2}" y="11.5" ${family} font-size="10" fill="${imported.missing ? '#FFFFFF' : C.soft}" text-anchor="middle">${word}</text></g>`);
  }
  return `<g transform="translate(${num(b.x)} ${num(b.y)})">${parts.join('')}</g>`;
}

const MARKERS = `<marker id="dmn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L10 5L0 9.5z" fill="${C.line}"/></marker>`
  + `<marker id="dmn-open" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1.5 1.5L10.5 6L1.5 10.5" fill="none" stroke="${C.line}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></marker>`
  + `<marker id="dmn-dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><circle cx="5" cy="5" r="4" fill="${C.line}"/></marker>`;
const EDGE: Record<LinkKind, string> = {
  information: 'stroke-width="2" marker-end="url(#dmn-arrow)"',
  knowledge: 'stroke-width="2" stroke-dasharray="6 4" marker-end="url(#dmn-open)"',
  authority: 'stroke-width="2" stroke-dasharray="6 4" marker-end="url(#dmn-dot)"',
  association: 'stroke-width="1.5" stroke-dasharray="2 4"',
};

/** The diagram of the model as SVG text. Null when the diagram has no shapes. */
export function diagramSvg(model: DmnModel, { padding = 24, background = true, measure = measureText }: DiagramSvgOptions = {}): DiagramSvg | null {
  const box = diagramBox(model);
  if (!box) return null;
  const nodes = diagramNodes(model).map(n => ({ n, b: shapeOf(model, n.id)?.bounds })).filter((x): x is { n: AnyNode; b: Bounds } => !!x.b);
  if (!nodes.length) return null;
  const edges = edgeGeometry(model);
  // the bends of a line can be outside the box of the shapes; the mark "imported" sits above its node
  const points: Point[] = [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }, ...edges.flatMap(e => e.points),
    ...nodes.filter(x => importedInfo(x.n)).map(x => ({ x: x.b.x, y: x.b.y - 9 }))];
  const x0 = Math.floor(Math.min(...points.map(p => p.x)) - padding), y0 = Math.floor(Math.min(...points.map(p => p.y)) - padding);
  const width = Math.ceil(Math.max(...points.map(p => p.x)) + padding) - x0, height = Math.ceil(Math.max(...points.map(p => p.y)) + padding) - y0;
  const frames = nodes.filter(x => x.n.kind === 'decisionService' && !importedInfo(x.n)), others = nodes.filter(x => !frames.includes(x));
  const draw = (list: typeof nodes) => list.map(x => nodeSvg(model, x.n, x.b, measure)).join('');
  const lines = edges.map(e => `<path d="${e.points.map((p, i) => `${i ? 'L' : 'M'}${num(p.x)} ${num(p.y)}`).join('')}" fill="none" stroke="${C.line}" ${EDGE[e.link.kind]}/>`).join('');
  const title = model.name ? `Decision requirements diagram of ${model.name}` : 'Decision requirements diagram';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x0} ${y0} ${width} ${height}" role="img" aria-label="${esc(title)}">`
    + `<title>${esc(title)}</title><defs>${MARKERS}</defs>`
    + (background ? `<rect x="${x0}" y="${y0}" width="${width}" height="${height}" fill="#FFFFFF"/>` : '')
    + `<g>${draw(frames)}</g><g>${lines}</g><g>${draw(others)}</g></svg>`;
  return { svg, width, height };
}

/** The SVG as a PNG picture. `scale` 2 gives a sharp picture on a screen with many pixels and in print. */
export async function svgToPng(picture: DiagramSvg, scale = 2): Promise<Blob> {
  // a very large diagram: stay under the largest canvas of a browser
  const most = 8000;
  const k = Math.min(scale, most / picture.width, most / picture.height);
  // A data address, as the preview of the Export dialog has: a chat app can show the page with rules that refuse
  // a picture from a blob address (found in the ChatGPT app, 6 December 2026).
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(picture.svg);
  {
    const image = new Image();
    await new Promise<void>((done, reject) => { image.onload = () => done(); image.onerror = () => reject(new Error('The browser could not draw the picture.')); image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * k));
    canvas.height = Math.max(1, Math.round(picture.height * k));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The browser could not draw the picture.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((done, reject) => canvas.toBlob(blob => (blob ? done(blob) : reject(new Error('The browser could not make the PNG file.'))), 'image/png'));
  }
}
