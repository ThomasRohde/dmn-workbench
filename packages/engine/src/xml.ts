/**
 * A small XML reader and writer. It covers what DMN files use: elements, attributes,
 * text, CDATA, comments, entities and namespace prefixes. It does not read DTDs.
 */

export interface XmlElement {
  /** The name as written, with prefix: `dmn:decision`. */
  name: string;
  /** Attributes as written, with prefix, in file order. Includes xmlns declarations. */
  attributes: Record<string, string>;
  children: XmlNode[];
}

export type XmlNode = XmlElement | XmlText | XmlComment;

export interface XmlText {
  text: string;
  cdata?: boolean;
}

export interface XmlComment {
  comment: string;
}

export class XmlError extends Error {
  constructor(message: string, public offset: number, public line: number, public column: number) {
    super(`${message} (line ${line}, column ${column})`);
    this.name = 'XmlError';
  }
}

export function isElement(n: XmlNode): n is XmlElement {
  return (n as XmlElement).name !== undefined;
}
export function isText(n: XmlNode): n is XmlText {
  return (n as XmlText).text !== undefined;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodeEntities(s: string): string {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[body] ?? m;
  });
}

export function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escapeAttribute(s: string): string {
  return escapeText(s).replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;').replace(/\t/g, '&#9;');
}

/** Where an element is in the text that was read. The numbers count characters of the text with line feeds only (see `lineFeedsOnly`). */
export interface XmlSpan {
  /** The `<` of the start tag. */
  start: number;
  /** After the `>` of the start tag. */
  openEnd: number;
  /** The `<` of the end tag. For `<a/>` it is the same as `end`. */
  closeStart: number;
  /** After the `>` of the end tag. */
  end: number;
  selfClosing: boolean;
  /** For each attribute: `from` is the white space before the name, `valueStart` and `valueEnd` are inside the quotes, `quote` is the quote character. */
  attributes: Record<string, { from: number; valueStart: number; valueEnd: number; quote: string }>;
}

/** The text as an XML reader sees it: every line end is one line feed. */
export function lineFeedsOnly(input: string): string {
  return input.indexOf('\r') < 0 ? input : input.replace(/\r\n?/g, '\n');
}

/**
 * Reads an XML document and returns its root element. Throws XmlError when the text is not well formed.
 * `spans`, when given, gets the place of each element in the text.
 */
export function parseXml(input: string, spans?: Map<XmlElement, XmlSpan>): XmlElement {
  // The XML standard says: a reader gives every line end as one line feed. A file saved on Windows
  // has CR LF, and without this the CR would end up inside FEEL text.
  const source = lineFeedsOnly(input);
  let pos = 0;
  const len = source.length;

  const fail = (message: string, at = pos): never => {
    let line = 1;
    let col = 1;
    for (let i = 0; i < at && i < len; i++) {
      if (source.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else col++;
    }
    throw new XmlError(message, at, line, col);
  };

  const isNameChar = (c: number) =>
    (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95 || c === 58 || c === 45 || c === 46 || c > 127;
  const skipSpace = () => {
    while (pos < len) {
      const c = source.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
      else break;
    }
  };
  const readName = (): string => {
    const start = pos;
    while (pos < len && isNameChar(source.charCodeAt(pos))) pos++;
    if (pos === start) fail('An XML name is expected here');
    return source.slice(start, pos);
  };

  // Skip things before the root: BOM, declaration, comments, doctype.
  const skipMisc = () => {
    for (;;) {
      skipSpace();
      if (source.startsWith('<?', pos)) {
        const end = source.indexOf('?>', pos);
        if (end < 0) fail('The processing instruction is not closed');
        pos = end + 2;
      } else if (source.startsWith('<!--', pos)) {
        const end = source.indexOf('-->', pos);
        if (end < 0) fail('The comment is not closed');
        pos = end + 3;
      } else if (source.startsWith('<!DOCTYPE', pos)) {
        const end = source.indexOf('>', pos);
        if (end < 0) fail('The DOCTYPE is not closed');
        pos = end + 1;
      } else break;
    }
  };

  const parseElement = (): XmlElement => {
    const open = pos;
    pos++; // <
    const name = readName();
    const attributes: Record<string, string> = {};
    const places: XmlSpan['attributes'] = {};
    const done = (element: XmlElement, openEnd: number, closeStart: number, selfClosing: boolean): XmlElement => {
      spans?.set(element, { start: open, openEnd, closeStart, end: pos, selfClosing, attributes: places });
      return element;
    };
    for (;;) {
      const from = pos;
      skipSpace();
      if (pos >= len) fail(`The tag <${name}> is not closed`, open);
      const c = source[pos];
      if (c === '/') {
        if (source[pos + 1] !== '>') fail("'>' is expected after '/'");
        pos += 2;
        return done({ name, attributes, children: [] }, pos, pos, true);
      }
      if (c === '>') {
        pos++;
        break;
      }
      const attr = readName();
      skipSpace();
      if (source[pos] !== '=') fail(`'=' is expected after the attribute name "${attr}"`);
      pos++;
      skipSpace();
      const q = source[pos];
      if (q !== '"' && q !== "'") fail(`The value of attribute "${attr}" must be in quotes`);
      const end = source.indexOf(q, pos + 1);
      if (end < 0) fail(`The value of attribute "${attr}" is not closed`);
      attributes[attr] = decodeEntities(source.slice(pos + 1, end));
      places[attr] = { from, valueStart: pos + 1, valueEnd: end, quote: q };
      pos = end + 1;
    }
    const openEnd = pos;
    const children: XmlNode[] = [];
    for (;;) {
      if (pos >= len) fail(`The element <${name}> is not closed`, open);
      const lt = source.indexOf('<', pos);
      if (lt < 0) fail(`The element <${name}> is not closed`, open);
      if (lt > pos) children.push({ text: decodeEntities(source.slice(pos, lt)) });
      pos = lt;
      if (source.startsWith('</', pos)) {
        const closeStart = pos;
        pos += 2;
        const closeName = readName();
        if (closeName !== name) fail(`The closing tag </${closeName}> does not match <${name}>`);
        skipSpace();
        if (source[pos] !== '>') fail("'>' is expected");
        pos++;
        return done({ name, attributes, children }, openEnd, closeStart, false);
      }
      if (source.startsWith('<!--', pos)) {
        const end = source.indexOf('-->', pos);
        if (end < 0) fail('The comment is not closed');
        children.push({ comment: source.slice(pos + 4, end) });
        pos = end + 3;
      } else if (source.startsWith('<![CDATA[', pos)) {
        const end = source.indexOf(']]>', pos);
        if (end < 0) fail('The CDATA section is not closed');
        children.push({ text: source.slice(pos + 9, end), cdata: true });
        pos = end + 3;
      } else if (source.startsWith('<?', pos)) {
        const end = source.indexOf('?>', pos);
        if (end < 0) fail('The processing instruction is not closed');
        pos = end + 2;
      } else {
        children.push(parseElement());
      }
    }
  };

  if (source.charCodeAt(0) === 0xfeff) pos = 1;
  skipMisc();
  if (source[pos] !== '<') fail('The file does not start with an XML element');
  const root = parseElement();
  skipMisc();
  if (pos < len) fail('There is text after the end of the root element');
  return root;
}

export interface WriteOptions {
  indent?: string;
  declaration?: boolean;
  /** White space before every line: for a part that goes into a text that is indented already. */
  prefix?: string;
}

/** Writes an element as indented XML text. */
export function writeXml(root: XmlElement, options: WriteOptions = {}): string {
  const indent = options.indent ?? '  ';
  const prefix = options.prefix ?? '';
  const out: string[] = [];
  if (options.declaration !== false) out.push('<?xml version="1.0" encoding="UTF-8"?>\n');

  const writeEl = (el: XmlElement, depth: number, pretty: boolean) => {
    const pad = pretty ? prefix + indent.repeat(depth) : '';
    let tag = `${pad}<${el.name}`;
    for (const key of Object.keys(el.attributes)) tag += ` ${key}="${escapeAttribute(el.attributes[key])}"`;
    const kids = el.children.filter((c) => !(isText(c) && !c.cdata && c.text.trim() === '' && hasElementSibling(el)));
    if (kids.length === 0) {
      out.push(tag + '/>' + (pretty ? '\n' : ''));
      return;
    }
    // Mixed or text-only content is written on one line so that the text does not change.
    const hasText = kids.some((c) => isText(c));
    if (hasText) {
      out.push(tag + '>');
      for (const c of kids) {
        if (isElement(c)) writeEl(c, 0, false);
        else if (isText(c)) out.push(c.cdata ? `<![CDATA[${c.text}]]>` : escapeText(c.text));
        else out.push(`<!--${c.comment}-->`);
      }
      out.push(`</${el.name}>` + (pretty ? '\n' : ''));
      return;
    }
    out.push(tag + '>' + (pretty ? '\n' : ''));
    for (const c of kids) {
      if (isElement(c)) writeEl(c, depth + 1, pretty);
      else if (!isText(c)) out.push(`${pretty ? prefix + indent.repeat(depth + 1) : ''}<!--${c.comment}-->${pretty ? '\n' : ''}`);
    }
    out.push(`${pad}</${el.name}>` + (pretty ? '\n' : ''));
  };

  writeEl(root, 0, true);
  return out.join('');
}

function hasElementSibling(el: XmlElement): boolean {
  return el.children.some((c) => isElement(c));
}

// ---------------------------------------------------------------- helpers

/** The part of a name after the prefix. */
export function localName(name: string): string {
  const i = name.indexOf(':');
  return i < 0 ? name : name.slice(i + 1);
}

export function prefixOf(name: string): string {
  const i = name.indexOf(':');
  return i < 0 ? '' : name.slice(0, i);
}

/** All text directly inside an element, joined. */
export function textOf(el: XmlElement): string {
  let s = '';
  for (const c of el.children) if (isText(c)) s += c.text;
  return s;
}

export function childElements(el: XmlElement): XmlElement[] {
  return el.children.filter(isElement);
}

export function el(name: string, attributes: Record<string, string | undefined> = {}, children: (XmlNode | undefined)[] = []): XmlElement {
  const attrs: Record<string, string> = {};
  for (const k of Object.keys(attributes)) {
    const v = attributes[k];
    if (v !== undefined) attrs[k] = v;
  }
  return { name, attributes: attrs, children: children.filter((c): c is XmlNode => c !== undefined) };
}

export function textEl(name: string, text: string, attributes: Record<string, string | undefined> = {}): XmlElement {
  return el(name, attributes, text === '' ? [] : [{ text }]);
}
