/**
 * The lines of one key of the sidecar text: from the line of the key to the last line of its value.
 * The Wizard view marks them when the user picks a part of the preview, and a request to the assistant
 * gets them as the exact context. Paths have the form of the positions of the wizard package:
 * `questions.amount.help`, `steps[0].fields.age.label`. A key with a dot in it is found too.
 */
import { LineCounter, isMap, isPair, isScalar, isSeq, parseDocument, type Node as YamlNode } from 'yaml';

export interface KeyLines {
  /** The path of the key that was found: the path asked for, or the nearest key around it that the text has. */
  path: string;
  /** True when the text has the whole path. */
  exact: boolean;
  /** 1-based, both included. */
  from: number;
  to: number;
  /** True when the value of the key is a map (a block, a field, a question): its words are keys inside it. */
  map?: boolean;
}

/** The parts of a path: keys and list places. `a.b[2].c` gives a, b, 2, c. */
function tokens(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const part of path.split('.')) {
    const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part);
    if (!m) { out.push(part); continue; }
    if (m[1]) out.push(m[1]);
    for (const n of m[2].matchAll(/\[(\d+)\]/g)) out.push(Number(n[1]));
  }
  return out;
}

const join = (path: string, k: string | number) => (typeof k === 'number' ? `${path}[${k}]` : path ? `${path}.${k}` : k);

/** The lines of the key at `path`, or of the nearest key around it. Null when the text is not YAML, or has no key of the path. */
export function keyLines(text: string, path: string): KeyLines | null {
  const counter = new LineCounter();
  const doc = parseDocument(text, { lineCounter: counter, uniqueKeys: false, merge: false });
  if (doc.errors.length) return null;
  const line = (offset: number) => counter.linePos(offset).line;
  // the end of a value is often the start of the next line: count it to the line before
  const lastLine = (end: number) => { let at = end; while (at > 0 && /\s/.test(text[at - 1])) at--; return line(Math.max(0, at - 1)); };
  const parts = tokens(path);
  let node: unknown = doc.contents;
  let found: KeyLines | null = null;
  let at = '';
  for (let i = 0; i < parts.length;) {
    const t = parts[i];
    if (typeof t === 'number') {
      if (!isSeq(node)) break;
      const item = node.items[t] as YamlNode | undefined;
      if (!item?.range) break;
      at = join(at, t);
      found = { path: at, exact: false, from: line(item.range[0]), to: lastLine(item.range[1]) };
      node = item;
      i++;
      continue;
    }
    if (!isMap(node)) break;
    // the longest run of keys that is one key of this map (a key can have a dot in it)
    let pair: unknown = null, taken = 0;
    for (let n = parts.length - i; n >= 1 && !pair; n--) {
      const run = parts.slice(i, i + n);
      if (run.some(p => typeof p === 'number')) continue;
      const name = run.join('.');
      pair = node.items.find(p => isPair(p) && isScalar(p.key) && String(p.key.value) === name) ?? null;
      if (pair) taken = n;
    }
    if (!pair || !isPair(pair)) break;
    const key = pair.key as YamlNode;
    const value = pair.value as YamlNode | null;
    const start = key.range?.[0] ?? 0;
    const end = value?.range?.[1] ?? key.range?.[1] ?? start;
    at = join(at, parts.slice(i, i + taken).join('.'));
    found = { path: at, exact: false, from: line(start), to: Math.max(line(start), lastLine(end)) };
    node = value;
    i += taken;
  }
  if (found && found.path === path) {
    found.exact = true;
    if (isMap(node)) found.map = true;
  }
  return found;
}

/**
 * The path of a key as a list, for set_sidecar. A key of `fields` can have dots in it (`address.city`, the field
 * `city` of the group `address`): as a text, a new key such as `steps[0].fields.address.city.label` would become maps
 * in maps. The answers of a choice keep `choices` and the key of the answer apart. Other paths stay as they are.
 */
export function sidecarPathArg(path: string): string | (string | number)[] {
  // an answer of a choice: `<field>.choices.<key>`, then perhaps its label, description or tip (the key can have dots too)
  const c = /^steps\[(\d+)\]\.fields\.(.+?)\.choices\.(.+?)(?:\.(label|description|tip|icon))?$/.exec(path);
  if (c) return ['steps', Number(c[1]), 'fields', c[2], 'choices', c[3], ...(c[4] ? [c[4]] : [])];
  const m = /^steps\[(\d+)\]\.fields\.(.+\..+)\.([A-Za-z]+)$/.exec(path);
  return m ? ['steps', Number(m[1]), 'fields', m[2], m[3]] : path;
}

/** The lines `from` to `to` of a text, with their numbers: "  371  title: …". */
export function numberedLines(text: string, from: number, to: number, max = 40): string[] {
  const lines = text.split('\n');
  const last = Math.min(to, from + max - 1, lines.length);
  const out: string[] = [];
  for (let n = from; n <= last; n++) out.push(`${String(n).padStart(5)}  ${lines[n - 1]}`);
  if (to > last) out.push(`      (${to - last} more lines)`);
  return out;
}

export interface KeyRange { path: string; from: number; to: number }

/**
 * The keys of the sidecar with their lines, to `depth` levels (a list entry counts as a level): a map of a long
 * sidecar, so that a request does not need the whole text. At most `max` keys; null when the text is not YAML.
 */
export function keyMap(text: string, depth = 2, max = 200): { keys: KeyRange[]; more: number } | null {
  const counter = new LineCounter();
  const doc = parseDocument(text, { lineCounter: counter, uniqueKeys: false, merge: false });
  if (doc.errors.length) return null;
  const line = (offset: number) => counter.linePos(offset).line;
  const lastLine = (end: number) => { let at = end; while (at > 0 && /\s/.test(text[at - 1])) at--; return line(Math.max(0, at - 1)); };
  const keys: KeyRange[] = [];
  let more = 0;
  const add = (path: string, start: number, end: number) => { if (keys.length < max) keys.push({ path, from: line(start), to: Math.max(line(start), lastLine(end)) }); else more++; };
  const walk = (node: unknown, path: string, level: number) => {
    if (level > depth) return;
    if (isMap(node)) {
      for (const p of node.items) {
        if (!isPair(p) || !isScalar(p.key)) continue;
        const key = p.key as YamlNode, value = p.value as YamlNode | null;
        const start = key.range?.[0] ?? 0;
        const at = join(path, String(p.key.value));
        add(at, start, value?.range?.[1] ?? key.range?.[1] ?? start);
        walk(value, at, level + 1);
      }
    } else if (isSeq(node)) {
      node.items.forEach((item, i) => {
        const range = (item as YamlNode | null)?.range;
        if (!range) return;
        const at = join(path, i);
        add(at, range[0], range[1]);
        walk(item, at, level + 1);
      });
    }
  };
  walk(doc.contents, '', 1);
  return { keys, more };
}
