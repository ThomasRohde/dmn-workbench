// The export of a model: the diagram as an SVG text that stands alone.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import type { DmnModel } from '../src/engine';
import { diagramSvg, esc, wrapText, type Font } from '../src/export/diagram-svg';
import { setImportedModels } from '../src/imports/registry';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const parse = (xml: string) => engine.parseDmn(xml).model as DmnModel;
/** Each character is 7 pixels wide: the tests do not depend on a font. */
const measure = (text: string, _font: Font) => text.length * 7;
const font = { size: 14, weight: 400 };

beforeEach(() => setImportedModels({}));

describe('the lines of a label', () => {
  it('breaks a text at the words', () => {
    expect(wrapText('Credit risk category', 100, 3, font, measure)).toEqual(['Credit risk', 'category']);
    expect(wrapText('  Short  ', 100, 2, font, measure)).toEqual(['Short']);
  });
  it('ends with "…" when the lines do not all fit', () => {
    const lines = wrapText('one two three four five six seven eight', 70, 2, font, measure);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    expect(measure(lines[1], font)).toBeLessThanOrEqual(70);
  });
  it('cuts a word that is longer than a line', () => {
    const lines = wrapText('Supercalifragilistic', 70, 5, font, measure);
    expect(lines.join('')).toBe('Supercalifragilistic');
    expect(lines.every(line => measure(line, font) <= 70)).toBe(true);
  });
  it('never cuts inside a character of two units, such as an emoji', () => {
    const whole = (line: string) => !/[\uD800-\uDFFF]/u.test(line);
    const cut = wrapText('A' + '\u{1F600}'.repeat(12), 70, 9, font, measure);
    expect(cut.length).toBeGreaterThan(1);
    expect(cut.every(whole)).toBe(true);
    expect(cut.join('')).toBe('A' + '\u{1F600}'.repeat(12));
    const short = wrapText('\u{1F600}'.repeat(8) + ' ' + 'A\u{1F600}\u{1F600}\u{1F600}\u{1F600} more words here', 70, 2, font, measure);
    expect(short.every(whole)).toBe(true);
    expect(short[1].endsWith('…')).toBe(true);
    expect(() => encodeURIComponent(short.join(''))).not.toThrow();
  });
  it('drops half of a character pair from a text', () => {
    expect(esc('a\uD83Db\uDE00c \u{1F600}')).toBe('abc \u{1F600}');
  });
  it('stops measuring when it has the lines that show', () => {
    let calls = 0;
    const counted = (text: string, f: Font) => { calls++; return measure(text, f); };
    const lines = wrapText('x'.repeat(4000) + ' ' + 'word '.repeat(2000), 156, 2, font, counted);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('x'.repeat(22));
    expect(lines[1]).toBe('x'.repeat(21) + '…');
    expect(calls).toBeLessThan(200);
  });
  it('keeps the line breaks of a note', () => {
    expect(wrapText('first\n\nthird line', 200, 5, font, measure, true)).toEqual(['first', '', 'third line']);
  });
});

describe('the diagram as SVG', () => {
  const loan = () => parse(sample('loan-pre-approval.dmn'));
  it('is one SVG text with every node and every line', () => {
    const model = loan();
    const picture = diagramSvg(model, { measure })!;
    expect(picture.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(picture.svg.endsWith('</svg>')).toBe(true);
    expect(picture.width).toBeGreaterThan(300);
    expect(picture.height).toBeGreaterThan(150);
    // a name can take two lines: the room at the left of a name is for the icon of the node
    const joined = picture.svg.replace(/<\/tspan><tspan[^>]*>/g, ' ');
    for (const element of model.drgElements) expect(joined, element.name).toContain(`>${esc(element.name)}</tspan>`);
    // one path for each line: arrows for what a decision reads, an open arrow for a call, a dot for an authority
    expect(picture.svg.match(/marker-end="url\(#dmn-arrow\)"/g)!.length).toBeGreaterThanOrEqual(4);
    expect(picture.svg).toContain('marker-end="url(#dmn-open)"');
    expect(picture.svg).toContain('marker-end="url(#dmn-dot)"');
  });
  it('stands alone: no HTML inside, no style sheet, no script, no class', () => {
    const { svg } = diagramSvg(loan(), { measure })!;
    expect(svg).not.toMatch(/foreignObject|<style|<script|class=|var\(--/);
    expect(svg).not.toMatch(/\son[a-z]+=/);
  });
  it('has a white background, or none', () => {
    const model = loan();
    const white = diagramSvg(model, { measure })!, clear = diagramSvg(model, { measure, background: false })!;
    expect(white.svg).toContain(`<rect x="`);
    expect(white.svg.length - clear.svg.length).toBeGreaterThan(40);
    expect(clear.svg).not.toMatch(/<rect x="-?\d+" y="-?\d+" width="\d+" height="\d+" fill="#FFFFFF"\/>/);
  });
  it('has room around the diagram, also for the bends of the lines', () => {
    const model = loan();
    const tight = diagramSvg(model, { measure, padding: 0 })!, roomy = diagramSvg(model, { measure, padding: 40 })!;
    expect(roomy.width - tight.width).toBe(80);
    expect(roomy.height - tight.height).toBe(80);
    const [x0, y0, width, height] = /viewBox="(-?\d+) (-?\d+) (\d+) (\d+)"/.exec(tight.svg)!.slice(1).map(Number);
    for (const shape of model.diagrams[0].shapes) {
      expect(shape.bounds.x).toBeGreaterThanOrEqual(x0);
      expect(shape.bounds.y).toBeGreaterThanOrEqual(y0);
      expect(shape.bounds.x + shape.bounds.width).toBeLessThanOrEqual(x0 + width);
      expect(shape.bounds.y + shape.bounds.height).toBeLessThanOrEqual(y0 + height);
    }
  });
  it('draws the icon of what is in each node, as the Map does', () => {
    const { svg } = diagramSvg(loan(), { measure })!;
    expect(svg).toContain('<title>Decision table, 4 rules</title>');
    expect(svg).toContain('<title>FEEL expression</title>');
    expect(svg).toContain('<title>Knowledge source</title>');
    expect(svg).toContain('<title>Data type: tLoan (a structure)</title>');
    // the input icon is smaller: the name keeps its room in the low, round shape
    expect(svg).toMatch(/<g transform="translate\(10 \d+\) scale\(0\.875\)"/);
  });
  it('writes a name with special characters as text', () => {
    const model = loan();
    model.name = 'A & B';
    model.drgElements[0].name = 'Rate < 5 & "ok"';
    const { svg } = diagramSvg(model, { measure })!;
    expect(svg.replace(/<\/tspan><tspan[^>]*>/g, ' ')).toContain('Rate &lt; 5 &amp; &quot;ok&quot;');
    expect(svg).toContain('aria-label="Decision requirements diagram of A &amp; B"');
    expect(svg).not.toContain('Rate < 5');
  });
  it('draws an imported element with its import name and a mark', () => {
    setImportedModels({ 'https://example.org/dmn/rates': parse(sample('rates.dmn')) });
    const { svg } = diagramSvg(parse(sample('quote-with-rates.dmn')), { measure })!;
    expect(svg).toContain('>imported</text>');
    expect(svg).toContain('stroke-dasharray="2 3"');
    expect(svg).toMatch(/>rates\.[^<]+<\/tspan>/);
  });
  it('gives nothing for a model without a diagram', () => {
    const model = loan();
    model.diagrams = [];
    expect(diagramSvg(model, { measure })).toBeNull();
  });
});
