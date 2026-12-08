/**
 * Where is the cursor in a YAML text? Gives the path of keys around a position, also while the
 * text is not valid YAML (the user is typing). It reads indentation, list dashes and one-line
 * `{...}` and `[...]` parts. It is made for the sidecar: block style with short flow maps.
 */
import type { SidecarPath } from './schema';

export interface YamlContext {
  /** 'key': the cursor is where a key (or a list entry) is typed, inside the container `path`. 'value': it is in the value of the key `path`. */
  kind: 'key' | 'value';
  path: SidecarPath;
  /** The text typed so far, and where it starts in the document. */
  prefix: string;
  from: number;
  /** The cursor is inside `{...}` or `[...]` on this line. */
  flow: boolean;
  /** Column where a key of this container starts (block style only). */
  column: number;
}

interface LineInfo { indent: number; dashes: number[]; keyColumn: number; key?: string; rest: string }

const KEY = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s:#'"{}\[\],&*!|>%@`-][^:#]*?|-[^\s:#][^:#]*?)\s*:(?=\s|$)/;
export const unquote = (s: string) => (/^".*"$/s.test(s) ? safeJson(s) : /^'.*'$/s.test(s) ? s.slice(1, -1).replace(/''/g, "'") : s);
function safeJson(s: string): string { try { return String(JSON.parse(s)); } catch { return s.slice(1, -1); } }

/** Indent, list dashes and the key of one line. */
function readLine(line: string): LineInfo | null {
  if (!line.trim() || line.trimStart().startsWith('#')) return null;
  const indent = line.length - line.trimStart().length;
  let col = indent;
  const dashes: number[] = [];
  while (line[col] === '-' && (line[col + 1] === ' ' || col + 1 === line.length)) {
    dashes.push(col);
    col++;
    while (line[col] === ' ') col++;
  }
  const rest = line.slice(col);
  const m = KEY.exec(rest);
  return { indent, dashes, keyColumn: col, key: m ? unquote(m[1]) : undefined, rest };
}

/** The keys and list positions above line `index` for something that starts at `column` after the dashes `ownDashes` of its own line. */
function parentsOf(lines: string[], index: number, column: number, ownDashes: number[]): SidecarPath {
  const path: SidecarPath = [];
  // a parent key stands in a column <= keyMax, a parent dash in a column <= dashMax
  let keyMax = column - 1, dashMax = column - 1;
  const itemIndex = (line: number, d: number) => {
    let n = 0;
    for (let k = line - 1; k >= 0; k--) {
      const info = readLine(lines[k]);
      if (!info) continue;
      if (info.dashes.includes(d)) { n++; if (info.indent < d) break; }
      else if (info.indent <= d) break;
    }
    return n;
  };
  const takeDashes = (line: number, dashes: number[]) => {
    for (const d of [...dashes].reverse()) {
      if (d > dashMax) continue;
      path.unshift(itemIndex(line, d));
      keyMax = d; // the key that owns a list can stand in the same column as its dashes
      dashMax = d - 1;
    }
  };
  takeDashes(index, ownDashes);
  for (let i = index - 1; i >= 0 && keyMax >= 0; i--) {
    const info = readLine(lines[i]);
    if (!info) continue;
    if (info.key !== undefined && info.keyColumn <= keyMax) {
      path.unshift(info.key);
      keyMax = dashMax = info.keyColumn - 1;
    }
    takeDashes(i, info.dashes);
  }
  return path;
}

/** The context of a position in the text, or null inside a comment. */
export function contextAt(text: string, pos: number): YamlContext | null {
  const before = text.slice(0, pos);
  const lineStart = before.lastIndexOf('\n') + 1;
  const lines = text.split('\n');
  const lineIndex = before.split('\n').length - 1;
  const head = before.slice(lineStart);
  if (/(^|\s)#/.test(stripQuoted(head))) return null;

  const indent = head.length - head.trimStart().length;
  let col = indent;
  const dashes: number[] = [];
  while (head[col] === '-' && head[col + 1] === ' ') {
    dashes.push(col);
    col++;
    while (head[col] === ' ') col++;
  }
  const rest = head.slice(col);
  const m = KEY.exec(rest);
  const base = parentsOf(lines, lineIndex, col, dashes);
  if (!m) {
    // a list entry that is a one-line flow map or list: `- {title: Scope, stages: [Scope]}`
    if (dashes.length && /^[{[]/.test(rest)) return walkFlow(rest, col, base, lineStart, pos, col);
    // no "key:" before the cursor: a key is typed, or a plain list entry
    return { kind: 'key', path: base, prefix: rest, from: lineStart + col, flow: false, column: col };
  }
  const key = unquote(m[1]);
  let valueStart = col + m[0].length;
  while (head[valueStart] === ' ') valueStart++;
  const value = head.slice(valueStart);
  const path: SidecarPath = [...base, key];
  if (!/^[{[]/.test(value)) return { kind: 'value', path, prefix: value, from: lineStart + valueStart, flow: false, column: col };
  return walkFlow(value, valueStart, path, lineStart, pos, col);
}

/** A one-line flow map or list, from `valueStart` of the line to the cursor at its end: walked with a stack. `path` is the path of the flow node. */
function walkFlow(value: string, valueStart: number, path: SidecarPath, lineStart: number, pos: number, col: number): YamlContext {
  interface Frame { map: boolean; key?: string; index: number; inValue: boolean; tokenStart: number }
  const stack: Frame[] = [];
  let quote = '';
  for (let k = 0; k < value.length; k++) {
    const ch = value[k];
    const top = stack[stack.length - 1];
    if (quote) { if (ch === quote && value[k - 1] !== '\\') quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '{' || ch === '[') { stack.push({ map: ch === '{', index: 0, inValue: ch === '[', tokenStart: k + 1 }); continue; }
    if (!top) continue;
    if (ch === '}' || ch === ']') { stack.pop(); const up = stack[stack.length - 1]; if (up) up.tokenStart = k + 1; continue; }
    if (ch === ',') { top.index++; top.key = undefined; top.inValue = !top.map; top.tokenStart = k + 1; continue; }
    if (ch === ':' && top.map && !top.inValue && (value[k + 1] === ' ' || k + 1 === value.length)) {
      top.key = unquote(value.slice(top.tokenStart, k).trim());
      top.inValue = true;
      top.tokenStart = k + 1;
    }
  }
  if (!stack.length) return { kind: 'value', path, prefix: '', from: pos, flow: false, column: col };
  stack.forEach((f, n) => {
    const last = n === stack.length - 1;
    if (f.map) { if (f.key !== undefined && (f.inValue || !last)) path.push(f.key); }
    else path.push(f.index);
  });
  const top = stack[stack.length - 1];
  let start = top.tokenStart;
  while (value[start] === ' ') start++;
  const inKey = top.map && !top.inValue;
  return { kind: inKey ? 'key' : 'value', path, prefix: value.slice(start), from: lineStart + valueStart + start, flow: true, column: col };
}

function stripQuoted(s: string): string {
  return s.replace(/"(?:[^"\\]|\\.)*"?|'(?:[^']|'')*'?/g, m => 'x'.repeat(m.length));
}

/** The path of the key or value under the cursor (for help). */
export function pathAt(text: string, pos: number): SidecarPath | null {
  const ctx = contextAt(text, pos);
  if (!ctx) return null;
  if (ctx.kind === 'value') return ctx.path;
  // read the whole key, also the part after the cursor
  const end = text.indexOf('\n', pos);
  const tail = text.slice(pos, end < 0 ? text.length : end);
  const more = /^[^:,{}\[\]#]*/.exec(tail)?.[0] ?? '';
  const word = (ctx.prefix + more).trim();
  const colon = tail.slice(more.length).startsWith(':');
  if (!word || (!colon && !ctx.flow && !ctx.prefix.trim())) return ctx.path;
  return colon || ctx.prefix.trim() ? [...ctx.path, unquote(word)] : ctx.path;
}

/** `steps[0].fields.age` for a path. This is the form that the problems of the wizard package use. */
export function pathText(path: SidecarPath): string {
  let out = '';
  for (const p of path) out += typeof p === 'number' ? `[${p}]` : out ? `.${p}` : p;
  return out;
}
