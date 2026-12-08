/**
 * The check of an export file that a browser draws: an SVG picture or an HTML document.
 *
 * The content is read tag by tag, in a strict form: `<name attr="value">`. Only elements from a short list
 * pass, and no attribute that holds an address or that runs on an event. Whatever is not in this strict form
 * is refused. So the check does not depend on how a browser repairs odd markup: odd markup does not pass.
 *
 * One address passes: the `https:` address of a link in an HTML document. The documentation links a source to
 * its page on the web. A link only opens that page when a person clicks it; it does not load or run anything.
 */

/** The elements of the documentation page and of the diagram. No picture, no frame, no form. A link: see `LINK`. */
const ELEMENTS = new Set([
  'html', 'head', 'meta', 'title', 'style', 'body', 'div', 'span', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'pre', 'code', 'b', 'i', 'em', 'strong', 'sub', 'sup', 'ul', 'ol', 'li',
  'svg', 'g', 'defs', 'marker', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'desc',
]);
/** A link to a web page. Only in an HTML document, only with these attributes, and `href` only with an `https:` address. */
const LINK = { element: 'a', attributes: new Set(['href', 'title', 'style', 'lang']) };
/**
 * A safe web address, as a browser reads it: `https://`, then the address with no space, quote, angle bracket,
 * backslash or control character. A browser drops such characters and spaces from an address, so
 * `java&#9;script:` or ` javascript:` could pass a check that took them. Here they do not pass.
 */
// eslint-disable-next-line no-control-regex
const WEB_ADDRESS = /^https:\/\/[^\s"'<>\\`\u0000-\u001F\u007F]+$/i;
/** Attributes that hold an address, or that make a page load or do something. */
const REFUSED = new Set(['href', 'xlink:href', 'src', 'srcset', 'srcdoc', 'action', 'formaction', 'data', 'background', 'poster', 'ping', 'http-equiv', 'manifest', 'codebase', 'is', 'from', 'to', 'values', 'attributename']);
/** Attributes with words for a person. A style rule does not apply to them. */
const WORDS = new Set(['title', 'alt', 'aria-label', 'content', 'lang', 'name', 'charset']);
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z][A-Za-z0-9:-]*(?:="[^"<]*")?)*)\s*(\/?)>/y;
const ATTRIBUTE = /\s+([A-Za-z][A-Za-z0-9:-]*)(?:="([^"<]*)")?/g;
const START = { svg: /^\s*(?:<\?xml version="1\.0"(?: encoding="[A-Za-z0-9-]+")?\s*\?>\s*)?(?=<svg[\s>])/, html: /^\s*<!doctype html>\s*/i };

/** The text of an attribute as a browser reads it. `null`: it has a character reference that is not on the list. */
function decoded(value: string): string | null {
  let unknown = false;
  const text = value.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));?/g, (_, dec, hex, name) => {
    if (name !== undefined) { if (name in NAMED) return NAMED[name]; unknown = true; return ''; }
    const code = dec !== undefined ? Number(dec) : parseInt(hex, 16);
    if (!(code > 0 && code <= 0x10ffff) || (code >= 0xd800 && code <= 0xdfff)) { unknown = true; return ''; }
    return String.fromCodePoint(code);
  });
  return unknown ? null : text;
}

/** A style that loads something or runs something. The only address that passes is a part of the same picture: `url(#name)`. */
function activeStyle(css: string): boolean {
  // a browser reads a style without its comments and its escapes, so they are refused: they could hide a word
  if (/\\|\/\*/.test(css)) return true;
  const text = css.toLowerCase().replace(/\s+/g, '');
  return /url\((?!#[a-z0-9_-]+\))|@import|@font-face|@namespace|expression\(|javascript:|vbscript:|behavior:|-moz-binding|image-set\(|image\(|src\(/.test(text);
}

/** Why the content is not a safe picture or document, or `null` when it is one. */
export function markupProblem(kind: 'svg' | 'html', content: string): string | null {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(content)) return 'a control character';
  const start = START[kind].exec(content);
  if (!start) return kind === 'svg' ? 'not an SVG picture' : 'not an HTML document';
  let at = start[0].length;
  let first = true;
  while (at < content.length) {
    const next = content.indexOf('<', at);
    if (next < 0) break;
    TAG.lastIndex = next;
    const tag = TAG.exec(content);
    if (!tag) return `markup that is not a plain tag: "${content.slice(next, next + 24)}"`;
    const [whole, closing, rawName, attributes] = tag;
    const name = rawName.toLowerCase();
    const link = kind === 'html' && name === LINK.element;
    if (!ELEMENTS.has(name) && !link) return `the element <${rawName}>`;
    if (first && name !== kind) return kind === 'svg' ? 'not an SVG picture' : 'not an HTML document';
    first = false;
    if (closing && attributes.trim()) return `a closing tag with attributes: </${rawName}>`;
    for (const [, rawAttribute, rawValue = ''] of attributes.matchAll(ATTRIBUTE)) {
      const attribute = rawAttribute.toLowerCase();
      if (link && !LINK.attributes.has(attribute)) return `the attribute "${rawAttribute}" of a link`;
      if (attribute.startsWith('on') || (REFUSED.has(attribute) && !(link && attribute === 'href'))) return `the attribute "${rawAttribute}"`;
      const value = decoded(rawValue);
      if (value === null) return `a character reference in the attribute "${rawAttribute}"`;
      if (link && attribute === 'href') {
        if (!WEB_ADDRESS.test(value)) return `a link that is not to an https: address: "${rawValue.slice(0, 40)}"`;
      } else if (attribute === 'xmlns' || attribute.startsWith('xmlns:')) {
        if (value !== 'http://www.w3.org/2000/svg') return `the namespace "${rawValue.slice(0, 40)}"`;
      } else if (!WORDS.has(attribute) && activeStyle(value)) return `the value of the attribute "${rawAttribute}"`;
    }
    at = next + whole.length;
    if (name === 'style' && !closing) {
      // the text of a style sheet is not markup: it runs to the closing tag
      const end = content.toLowerCase().indexOf('</style>', at);
      if (end < 0) return 'a style sheet without an end';
      const css = content.slice(at, end);
      if (css.includes('<') || css.includes('&') || activeStyle(css)) return 'a style sheet that loads or runs something';
      at = end;
    }
  }
  return first ? (kind === 'svg' ? 'not an SVG picture' : 'not an HTML document') : null;
}
