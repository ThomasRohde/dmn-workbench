/**
 * Writes a model into the text of the file that it was read from, and changes only what is different.
 *
 * `serializeDmn` writes the whole file new: its own layout, no comments. That is right for a new file. For a file
 * that exists, a change of one cell must be a change of one line. So this writer compares three trees:
 *
 *   - `canon`: the model of the file as it is, written as a tree by the normal writer,
 *   - `next`:  the model to save, written the same way,
 *   - the elements of the file itself, each with its place in the text.
 *
 * Where `next` and `canon` are equal, the text of the file stays, character for character. Where they differ, the
 * smallest part is written new: the text of one element, one attribute, or one new child element.
 *
 * At the end the result is read again and compared with what was meant. When anything is in doubt, the whole
 * file is written new, as `serializeDmn` does: a save is always correct, and small when it can be.
 */
import type { DmnModel } from './model';
import { parseDmn } from './dmn-read';
import { DMN16, modelToXml, serializeDmn } from './dmn-write';
import { XmlElement, XmlNode, XmlSpan, escapeAttribute, escapeText, isElement, isText, lineFeedsOnly, localName, parseXml, writeXml } from './xml';

export interface InPlaceOptions {
  /**
   * The diagram (DMNDI) of the file stays as it is: the positions in `model` are not written. For a program that
   * makes a layout by itself when it opens a file, and whose user did not move anything.
   */
  keepDiagram?: boolean;
}

/** Thrown inside when the small way does not work. The whole file is written then. */
class NotInPlace extends Error {}
const giveUp = (why: string): never => {
  throw new NotInPlace(why);
};

type Kind = 'empty' | 'text' | 'elements' | 'mixed';
const DIAGRAM = 'DMNDI';
/** A requirement needs an id only for its line in the diagram. A program can give it one in memory. */
const REQUIREMENTS = new Set(['informationRequirement', 'knowledgeRequirement', 'authorityRequirement']);

/** The children that count: elements and text. White space between elements does not count, and comments do not. */
function parts(el: XmlElement): XmlNode[] {
  const hasElement = el.children.some(isElement);
  return el.children.filter((c) => isElement(c) || (isText(c) && (c.cdata || !hasElement || c.text.trim() !== '')));
}
function kindOf(el: XmlElement): Kind {
  const p = parts(el);
  if (!p.length) return 'empty';
  const elements = p.filter(isElement).length;
  return elements === p.length ? 'elements' : elements === 0 ? 'text' : 'mixed';
}
const textIn = (el: XmlElement) => el.children.map((c) => (isText(c) ? c.text : '')).join('');

function sameAttributes(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
function same(a: XmlElement, b: XmlElement): boolean {
  if (a.name !== b.name || !sameAttributes(a.attributes, b.attributes)) return false;
  const ka = kindOf(a);
  if (ka !== kindOf(b)) return false;
  if (ka === 'text') return textIn(a) === textIn(b);
  const pa = parts(a);
  const pb = parts(b);
  if (pa.length !== pb.length) return false;
  return pa.every((x, i) => {
    const y = pb[i];
    return isElement(x) ? isElement(y) && same(x, y) : isText(x) && isText(y) && x.text === y.text;
  });
}

/** One text for an element: equal elements have equal texts. */
function print(el: XmlElement): string {
  const attrs = Object.keys(el.attributes)
    .sort()
    .map((k) => `${k}=${JSON.stringify(el.attributes[k])}`)
    .join(' ');
  const kids = kindOf(el) === 'text' ? JSON.stringify(textIn(el)) : parts(el).map((c) => (isElement(c) ? print(c) : JSON.stringify((c as { text: string }).text))).join('');
  return `<${el.name} ${attrs}>${kids}</>`;
}
/** What says that two children are the same thing: the id when there is one, else all of the content. */
const token = (el: XmlElement) => (el.attributes.id !== undefined ? `${el.name}#${el.attributes.id}` : `${el.name}=${print(el)}`);

type Step = { old?: number; now?: number };

/** The most cells of the table that compares two lists of children. Above it the whole file is written new. */
const MAX_COMPARE = 4_000_000;

/** The steps from the old list to the new list: keep (both), take away (`old` only), put in (`now` only). */
function steps(old: XmlElement[], now: XmlElement[]): Step[] {
  const a = old.map(token);
  const b = now.map(token);
  // What both lists start with and end with stays. Only the part between is compared, so a change of one rule in
  // a table with many rules costs little.
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n * m > MAX_COMPARE) giveUp('too many children changed places');
  const out: Step[] = [];
  let i = 0;
  let j = 0;
  for (; i < head; i++, j++) out.push({ old: i, now: j });
  // the longest list of children that both have, in the same order
  const table: Uint32Array[] = [];
  for (let r = 0; r <= n; r++) table.push(new Uint32Array(m + 1));
  for (let r = n - 1; r >= 0; r--) for (let c = m - 1; c >= 0; c--) table[r][c] = a[head + r] === b[head + c] ? table[r + 1][c + 1] + 1 : Math.max(table[r + 1][c], table[r][c + 1]);
  const between = (toI: number, toJ: number) => {
    // Children between two that stay. One that was taken away and one that was put in, with the same name, are
    // one child that changed.
    while (i < toI && j < toJ && old[i].name === now[j].name) out.push({ old: i++, now: j++ });
    while (i < toI) out.push({ old: i++ });
    while (j < toJ) out.push({ now: j++ });
  };
  let x = 0;
  let y = 0;
  while (x < n && y < m) {
    if (a[head + x] === b[head + y]) {
      between(head + x, head + y);
      out.push({ old: i++, now: j++ });
      x++;
      y++;
    } else if (table[x + 1][y] >= table[x][y + 1]) x++;
    else y++;
  }
  between(head + n, head + m);
  for (let k = 0; k < tail; k++) out.push({ old: i++, now: j++ });
  return out;
}

/** The white space at the start of the line that `at` is on. */
function indentAt(source: string, at: number): string {
  const lineStart = source.lastIndexOf('\n', at - 1) + 1;
  return /^[ \t]*/.exec(source.slice(lineStart, at))![0];
}

function inPlace(original: string, model: DmnModel, options: InPlaceOptions): string {
  const source = lineFeedsOnly(original);
  const spans = new Map<XmlElement, XmlSpan>();
  const fileRoot = parseXml(source, spans);
  const read = parseDmn(source);
  if (!read.model) return giveUp('the file cannot be read');
  // Only a DMN 1.6 file with the usual names. An older file is written new, as DMN 1.6.
  if (fileRoot.name !== 'definitions' || fileRoot.attributes.xmlns !== DMN16.model) return giveUp('not a plain DMN 1.6 file');

  const canon = modelToXml(read.model);
  let next = modelToXml(model);
  if (options.keepDiagram) {
    const diagram = canon.children.find((c) => isElement(c) && localName(c.name) === DIAGRAM);
    const others = next.children.filter((c) => !(isElement(c) && localName(c.name) === DIAGRAM));
    next = { ...next, children: diagram ? [...others, diagram] : others };
  }
  if (same(next, canon)) return original;

  // The id of a requirement that was only made in memory (the file has none there) is written only when the
  // diagram points to it.
  const pointedAt = new Set<string>();
  const collect = (el: XmlElement) => {
    const ref = el.attributes.dmnElementRef;
    if (ref !== undefined) pointedAt.add(ref.replace(/^#/, ''));
    el.children.forEach((c) => isElement(c) && collect(c));
  };
  next.children.forEach((c) => isElement(c) && localName(c.name) === DIAGRAM && collect(c));

  const unit = /\n([ \t]+)</.exec(source.slice(spans.get(fileRoot)!.openEnd))?.[1] ?? '  ';
  const prefixes = new Set<string>();
  const notePrefixes = (el: XmlElement) => {
    for (const name of [el.name, ...Object.keys(el.attributes)]) {
      const at = name.indexOf(':');
      if (at > 0 && !name.startsWith('xmlns:') && !name.startsWith('xml:')) prefixes.add(name.slice(0, at));
    }
    el.children.forEach((c) => isElement(c) && notePrefixes(c));
  };
  /** A new element as text, for a line that starts with `indent`. The first line has no indent. */
  const fresh = (el: XmlElement, indent: string): string => {
    notePrefixes(el);
    return writeXml(el, { declaration: false, indent: unit, prefix: indent }).slice(indent.length).replace(/\n$/, '');
  };

  /** The start tag of an element of the file, with other attributes. `more` is added. */
  const startTag = (span: XmlSpan, changes: Record<string, string | undefined>, selfClosing: boolean): string => {
    let tagEnd = span.openEnd - (span.selfClosing ? 2 : 1);
    while (/\s/.test(source[tagEnd - 1])) tagEnd--;
    type Edit = { from: number; to: number; text: string };
    const edits: Edit[] = [];
    let added = '';
    for (const key of Object.keys(changes)) {
      const value = changes[key];
      const place = span.attributes[key];
      if (value === undefined) {
        if (place) edits.push({ from: place.from, to: place.valueEnd + 1, text: '' });
      } else {
        const text = place?.quote === "'" ? escapeAttribute(value).replace(/'/g, '&apos;') : escapeAttribute(value);
        if (place) edits.push({ from: place.valueStart, to: place.valueEnd, text });
        else added += ` ${key}="${text}"`;
      }
    }
    edits.sort((a, b) => b.from - a.from);
    let tag = source.slice(span.start, tagEnd);
    for (const e of edits) tag = tag.slice(0, e.from - span.start) + e.text + tag.slice(e.to - span.start);
    return tag + added + (selfClosing ? '/>' : '>');
  };

  let rootChanges: Record<string, string | undefined> = {};

  /**
   * The text for `now`, made from the element `file` of the file. `old` is the same element as the normal writer
   * sees it. Gives the text, and the element that the text stands for.
   */
  const write = (now: XmlElement, old: XmlElement, file: XmlElement): { text: string; element: XmlElement } => {
    const span = spans.get(file)!;
    if (same(now, old)) return { text: source.slice(span.start, span.end), element: old };
    const whole = () => ({ text: fresh(now, indentAt(source, span.start)), element: now });
    if (localName(file.name) !== localName(now.name) || now.name !== old.name) return whole();

    // the attributes
    const changes: Record<string, string | undefined> = {};
    const attributes: Record<string, string> = {};
    for (const key of Object.keys(old.attributes)) {
      if (now.attributes[key] === undefined) changes[key] = undefined;
      else attributes[key] = now.attributes[key];
    }
    for (const key of Object.keys(now.attributes)) {
      const value = now.attributes[key];
      if (old.attributes[key] === value) continue;
      if (key === 'id' && old.attributes.id === undefined && REQUIREMENTS.has(now.name) && !pointedAt.has(value)) continue;
      changes[key] = value;
      attributes[key] = value;
    }
    for (const key of Object.keys(changes)) {
      const inFile = file.attributes[key];
      // the file must say what the normal writer says, or the change has no clear place
      if (inFile !== old.attributes[key] && !(key.startsWith('xmlns:') && inFile === undefined)) return whole();
    }
    const isRoot = file === fileRoot;
    if (isRoot) rootChanges = changes;
    const tag = (selfClosing: boolean) => (isRoot ? '\u0000' : startTag(span, changes, selfClosing));
    const element = (children: XmlNode[]): XmlElement => ({ name: now.name, attributes, children });

    const kinds = [kindOf(now), kindOf(old), kindOf(file)];
    if (kinds.includes('mixed')) return whole();

    // text, or nothing
    if (kinds.every((k) => k === 'text' || k === 'empty')) {
      const text = textIn(now);
      if (text === textIn(old)) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element(now.children) };
      if (text === '') return { text: span.selfClosing ? tag(true) : tag(false) + source.slice(span.closeStart, span.end), element: element([]) };
      const first = file.children.find(isText);
      const cdata = first?.cdata === true && !text.includes(']]>');
      const body = cdata ? `<![CDATA[${text}]]>` : escapeText(text);
      return { text: tag(false) + body + (span.selfClosing ? `</${file.name}>` : source.slice(span.closeStart, span.end)), element: element([{ text }]) };
    }

    // child elements
    if (!kinds.every((k) => k === 'elements' || k === 'empty')) return whole();
    const nowKids = parts(now) as XmlElement[];
    const oldKids = parts(old) as XmlElement[];
    const fileKids = parts(file) as XmlElement[];
    if (fileKids.length !== oldKids.length || fileKids.some((f, i) => localName(f.name) !== localName(oldKids[i].name))) return whole();

    const gaps: string[] = [];
    let at = span.openEnd;
    for (const f of fileKids) {
      const s = spans.get(f)!;
      gaps.push(source.slice(at, s.start));
      at = s.end;
    }
    const tail = source.slice(at, span.closeStart);
    const ownIndent = indentAt(source, span.start);
    const onLines = fileKids.length ? gaps[0].includes('\n') : true;
    const childIndent = fileKids.length ? (onLines ? /[ \t]*$/.exec(gaps[0])![0] : '') : ownIndent + unit;
    const before = onLines ? '\n' + childIndent : '';

    const out: string[] = [];
    const children: XmlElement[] = [];
    for (const step of steps(oldKids, nowKids)) {
      if (step.old !== undefined && step.now !== undefined) {
        const made = write(nowKids[step.now], oldKids[step.old], fileKids[step.old]);
        out.push(gaps[step.old], made.text);
        children.push(made.element);
      } else if (step.old !== undefined) {
        // a comment before the child that goes away stays
        if (gaps[step.old].trim() !== '') out.push(gaps[step.old].replace(/\s+$/, ''));
      } else {
        out.push(before, fresh(nowKids[step.now!], childIndent));
        children.push(nowKids[step.now!]);
      }
    }
    if (!fileKids.length) {
      if (!children.length) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element([]) };
      return { text: tag(false) + out.join('') + '\n' + ownIndent + `</${file.name}>`, element: element(children) };
    }
    return { text: tag(false) + out.join('') + tail + source.slice(span.closeStart, span.end), element: element(children) };
  };

  const made = write(next, canon, fileRoot);
  const rootSpan = spans.get(fileRoot)!;
  let body = made.text;
  if (body.startsWith('\u0000')) {
    // The start tag of the root comes last: a new part can use a prefix that the file does not have yet.
    const changes = { ...rootChanges };
    for (const prefix of prefixes) {
      const key = 'xmlns:' + prefix;
      const wanted = next.attributes[key];
      if (wanted === undefined) return giveUp(`the prefix "${prefix}" has no namespace`);
      if (fileRoot.attributes[key] === undefined) changes[key] = wanted;
      else if (fileRoot.attributes[key] !== wanted) return giveUp(`the prefix "${prefix}" means something else in the file`);
    }
    body = startTag(rootSpan, changes, rootSpan.selfClosing && body.length === 1) + body.slice(1);
  }
  const text = source.slice(0, rootSpan.start) + body + source.slice(rootSpan.end);

  // The check: the new text must read as the model that was to be saved.
  const again = parseDmn(text);
  if (!again.model || !same(modelToXml(again.model), made.element)) return giveUp('the new text does not read as the model');
  return original.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
}

/**
 * Writes `model` as DMN 1.6 XML into `original`, the text of the file that the model was read from. Only what is
 * different changes: the layout, the comments and the order of the attributes of the file stay. When this is not
 * possible (the file is older than DMN 1.6, or has a form that cannot be changed in parts), the result is the
 * same as from `serializeDmn`.
 */
export function serializeDmnInPlace(model: DmnModel, original: string, options: InPlaceOptions = {}): string {
  try {
    return inPlace(original, model, options);
  } catch {
    // The whole file is written new. The diagram of the file still stays when the caller asked for that.
    if (options.keepDiagram) {
      let onDisk: DmnModel | undefined;
      try { onDisk = parseDmn(original).model ?? undefined; } catch { onDisk = undefined; }
      if (onDisk) return serializeDmn({ ...model, diagrams: onDisk.diagrams, diagramExtra: onDisk.diagramExtra });
    }
    return serializeDmn(model);
  }
}
