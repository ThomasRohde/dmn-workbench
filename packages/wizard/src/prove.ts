/**
 * `dmn prove`: writes the decision tables of a model as Lean 4 code, with the theorem that the hit policy of each
 * table asks for, for all input values (not only the test cases).
 *
 * - UNIQUE: exactly one rule matches each allowed input (`Unique`). With a default output: at most one (`NoOverlap`).
 * - FIRST and PRIORITY: at least one rule matches (`Complete`). With a default output there is nothing to prove.
 * - ANY: at least one rule matches, and rules that match together give the same output (`sameOutput`).
 * - COLLECT, RULE ORDER and OUTPUT ORDER: nothing to prove. They allow gaps and overlaps.
 *
 * The proofs make the same assumptions as the gap check of the workbench (`analyzeTable`): the allowed values of
 * each column and of its type, whole numbers and numbers that are never below 0. When the check finds a gap or an
 * overlap, the file has a theorem that its example really is one, so Lean checks the claim of the check.
 * With `empty`, each input can also be empty (null): the type of each column is then an `Option`.
 *
 * The cells are read with the FEEL parser of the engine. Each file ends with a translation check: Lean must give
 * the same answer as the engine for each cell at the values around its limits.
 */
import * as engine from '@dmn-workbench/engine';
import type { DecisionTable, DmnModel, FeelNode, TableAnalysis, TableColumn } from '@dmn-workbench/engine';

/** The Lean version of the project that `dmn prove` writes. The proofs use `grind`, so an older Lean may fail. */
export const LEAN_TOOLCHAIN = 'leanprover/lean4:v4.36.0';

export type Duty = 'unique' | 'complete' | 'noOverlap' | 'sameOutput';

/** A gap or an overlap that the gap check found, as a Lean theorem. */
export interface ProofExample {
  kind: 'gap' | 'overlap';
  /** The words of the gap check. */
  description: string;
  /** One value for each column (null: empty), with the column titles as names. */
  input: Record<string, unknown>;
  /** For an overlap: the rules that match, as R1, R2. */
  rules?: string[];
  /** The name of the Lean theorem. */
  theorem: string;
}

/** A part of a Lean file: a theorem or the translation check, with its lines (from 1). */
export interface ProofPart {
  name: string;
  kind: 'duty' | 'example' | 'check';
  from: number;
  to: number;
}

export interface TableProof {
  /** The id of the decision or BKM. */
  id: string;
  name: string;
  element: 'decision' | 'bkm';
  hitPolicy: string;
  aggregation?: string;
  rules: number;
  columns: number;
  /** What the hit policy asks for. Empty: nothing to prove. */
  duty: Duty[];
  /** The result of the gap check of the workbench, in the same mode (with or without empty values). */
  workbench: { status: TableAnalysis['status']; summary: string; reason?: string };
  /** Why the table is not in Lean. Then there is no file. */
  reason?: string;
  /** The Lean module, for example `Proofs.d_risk`, and its file and text. */
  module?: string;
  file?: string;
  text?: string;
  /** The gaps and overlaps of the gap check, as theorems in the file. When there are some, the duty is not tried. */
  examples: ProofExample[];
  parts: ProofPart[];
  /** How many cases the proof makes from the columns with a fixed list of values. */
  cases?: number;
  /** Remarks: allowed values that the proof does not use (the proof is then about more inputs). */
  notes: string[];
}

export interface LeanProject {
  /** The files of the project, by path in the folder (with / between the parts). */
  files: Record<string, string>;
  tables: TableProof[];
  /** Decision tables inside other expressions (a context, a function): the gap check does not check them either. */
  nested: { id: string; name: string }[];
}

export interface ProveInput {
  dmnXml: string;
  /** The DMN XML texts of the imported models (and of the models that those import). */
  imports?: string[];
  /** Each input can be empty (null). */
  empty?: boolean;
  /** Only the tables of these decisions or BKMs (name or id). */
  decisions?: string[];
  /** The file name of the model, for the comments. */
  source?: string;
}

class Unsupported extends Error {}

// ---------------------------------------------------------------- Lean text

const KEYWORDS = new Set(['def', 'theorem', 'end', 'open', 'in', 'fun', 'if', 'then', 'else', 'do', 'let', 'match', 'with', 'where', 'at', 'by', 'have', 'show', 'from', 'structure', 'inductive', 'namespace', 'section', 'import', 'example', 'instance', 'class', 'deriving', 'abbrev', 'true', 'false', 'none', 'some', 'Type', 'Prop', 'Sort']);

/** A Lean string literal. */
export function leanString(s: string): string {
  let out = '"';
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\r') out += '\\r';
    else if (code < 0x20 || code === 0x7f) out += `\\x${code.toString(16).padStart(2, '0')}`;
    else out += ch;
  }
  return out + '"';
}

/** A Lean name for any text: «…» keeps spaces and other characters. */
function quotedName(s: string): string {
  const clean = s.replace(/[«»\n\r\t]/g, ' ').trim() || '_';
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(clean) && !KEYWORDS.has(clean) ? clean : `«${clean}»`;
}

/** A module name from an id: letters, digits and _. */
function moduleName(id: string, used: Set<string>): string {
  let base = id.replace(/[^A-Za-z0-9_]/g, '_');
  if (!/^[A-Za-z]/.test(base) || KEYWORDS.has(base)) base = `T_${base}`;
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}_${n}`;
  used.add(name.toLowerCase());
  return name;
}

/** Text for a doc comment: a comment must not end early. */
const docText = (s: string) => s.replace(/-\//g, '- /').replace(/\/-/g, '/ -').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- numbers and dates

/** A decimal as text with no exponent, for example "0.035" or "-12". */
function decimalText(n: number): string {
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return s.startsWith('-') ? `-${withoutExponent(s.slice(1))}` : withoutExponent(s);
}

/** A decimal text with an exponent, such as "1e3" or "2.5E-2", as a decimal text with no exponent (exact). */
function withoutExponent(t: string): string {
  const m = /^(\d*)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(t);
  if (!m) return t;
  const digits = m[1] + (m[2] ?? '');
  const point = m[1].length + Number(m[3]);
  let out: string;
  if (point <= 0) out = `0.${'0'.repeat(-point)}${digits}`;
  else if (point >= digits.length) out = digits + '0'.repeat(point - digits.length);
  else out = `${digits.slice(0, point)}.${digits.slice(point)}`;
  // No zeros in front (but one before the point), and no zeros at the end of the decimals.
  out = out.replace(/^0+(?=\d)/, '');
  if (out.includes('.')) out = out.replace(/0+$/, '').replace(/\.$/, '');
  return out || '0';
}

/** Normalises a FEEL number literal for Lean: ".5" is "0.5", "5." is "5", "1e3" is "1000". */
function literalText(s: string): string {
  let t = s.trim();
  const neg = t.startsWith('-');
  if (neg) t = t.slice(1).trim();
  if (t.startsWith('.')) t = `0${t}`;
  if (t.endsWith('.')) t = t.slice(0, -1);
  t = withoutExponent(t);
  return (neg ? '-' : '') + t;
}

/** The whole number below or above a decimal text (exact, with big integers). */
function roundDecimal(text: string, up: boolean): bigint {
  const neg = text.startsWith('-');
  const [whole, frac = ''] = text.replace(/^-/, '').split('.');
  const w = BigInt(whole || '0');
  const exact = !/[1-9]/.test(frac);
  if (exact) return neg ? -w : w;
  // positive: floor = w, ceil = w + 1. negative: floor = -(w + 1), ceil = -w.
  if (neg) return up ? -w : -(w + 1n);
  return up ? w + 1n : w;
}

const isWholeText = (text: string) => !/[1-9]/.test(text.split('.')[1] ?? '');

/** Days since 1970-01-01 of a calendar date (proleptic Gregorian). */
export function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z: number): { year: number; month: number; day: number } {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

function dateDays(text: string): number | undefined {
  const m = /^(-?\d{4,})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  const days = daysFromCivil(y, mo, d);
  const back = civilFromDays(days);
  return back.month === mo && back.day === d ? days : undefined;
}

const dateText = (days: number) => {
  const c = civilFromDays(days);
  return `${String(c.year).padStart(4, '0')}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;
};

// ---------------------------------------------------------------- the cells

type Literal =
  | { kind: 'number'; text: string }
  | { kind: 'string'; value: string }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'date'; days: number }
  | { kind: 'null' };

type Kind = 'unit' | 'bool' | 'enum' | 'string' | 'int' | 'rat' | 'date';

interface Col {
  title: string;
  text: string;
  kind: Kind;
  /** For an enum: the allowed texts, and the Lean name of each. */
  values?: string[];
  ctor?: Map<string, string>;
  /** The Lean type of one value (without Option). */
  lean: string;
  /** For an enum: the name of the Lean type. */
  typeName?: string;
  /** Allowed values that become a test in `allowed`. */
  allowedTests: FeelNode[];
  allowedTexts: string[];
  min0: boolean;
}

/** The fixed value of a part of a cell. Throws Unsupported for a name, a calculation or a call other than date("…"). */
function literal(n: FeelNode, text: string): Literal {
  switch (n.type) {
    case 'num':
      return { kind: 'number', text: literalText(text.slice(n.start, n.end)) };
    case 'neg':
      if (n.expr.type === 'num') return { kind: 'number', text: literalText(`-${text.slice(n.expr.start, n.expr.end)}`) };
      break;
    case 'str':
      return { kind: 'string', value: n.value };
    case 'bool':
      return { kind: 'boolean', value: n.value };
    case 'null':
      return { kind: 'null' };
    case 'temporal': {
      const days = dateDays(n.value);
      if (days !== undefined) return { kind: 'date', days };
      throw new Unsupported(`uses @"${n.value}". The proof works with dates, not with times or durations`);
    }
    case 'call':
      if (n.fn.type === 'name' && n.fn.name === 'date' && n.args.length === 1 && n.args[0].type === 'str') {
        const days = dateDays(n.args[0].value);
        if (days !== undefined) return { kind: 'date', days };
      }
      break;
  }
  throw new Unsupported('uses other values or a calculation');
}

/** The tests of a cell (a list of tests, maybe negated), or undefined for "-". */
function testsOf(n: FeelNode): { tests: FeelNode[]; negate: boolean } | undefined {
  if (n.type === 'any') return undefined;
  if (n.type === 'unaryTests') return { tests: n.tests, negate: n.negate };
  return { tests: [n], negate: false };
}

/** The literals that a cell compares with, for the kind of its column. */
function literalsOf(n: FeelNode, text: string): Literal[] {
  const t = testsOf(n);
  if (!t) return [];
  const out: Literal[] = [];
  for (const test of t.tests) {
    if (test.type === 'unaryCmp') out.push(literal(test.expr, text));
    else if (test.type === 'range') out.push(literal(test.low, text), literal(test.high, text));
    else out.push(literal(test, text));
  }
  return out;
}

const literalKind = (l: Literal) => (l.kind === 'number' ? 'number' : l.kind === 'string' ? 'string' : l.kind === 'boolean' ? 'boolean' : l.kind === 'date' ? 'date' : undefined);

/** The Lean term of a literal in a column. */
function leanValue(col: Col, l: Literal, round?: 'down' | 'up'): string {
  switch (col.kind) {
    case 'rat':
      if (l.kind === 'number') return `(${l.text} : Rat)`;
      break;
    case 'int':
      if (l.kind === 'number') return `(${round ? roundDecimal(l.text, round === 'up') : BigInt(l.text.split('.')[0])} : Int)`;
      break;
    case 'date':
      if (l.kind === 'date') return `(${l.days} : Int)`;
      break;
    case 'string':
      if (l.kind === 'string') return leanString(l.value);
      break;
    case 'enum':
      if (l.kind === 'string') return `.${col.ctor!.get(l.value)}`;
      break;
    case 'bool':
      if (l.kind === 'boolean') return String(l.value);
      break;
  }
  throw new Unsupported('mixes values of different types');
}

/**
 * A part of a cell that FEEL answers with null (not true, not false) for each value: a comparison or a range with
 * null as its limit, such as "< null". Only cellTest sees it: it is not Lean.
 */
const UNKNOWN = '<unknown>';

/**
 * The Lean test (a Bool) of one part of a cell on the value `v`, 'false' when it can never match, or UNKNOWN when
 * FEEL answers null for each value.
 */
function oneTest(col: Col, t: FeelNode, text: string, v: string): string {
  const ordered = col.kind === 'int' || col.kind === 'rat' || col.kind === 'date';
  const whole = col.kind === 'int' || col.kind === 'date';
  const eq = (l: Literal): string => {
    if (l.kind === 'null') return 'false';
    if (col.kind === 'enum' && l.kind === 'string' && !col.ctor!.has(l.value)) return 'false';
    if (col.kind === 'int' && l.kind === 'number' && !isWholeText(l.text)) return 'false';
    if (col.kind === 'bool' && l.kind === 'boolean') return l.value ? v : `!${v}`;
    return ordered ? `decide (${v} = ${leanValue(col, l)})` : `${v} == ${leanValue(col, l)}`;
  };
  // The comparison with a limit. For whole numbers, a limit such as 2.5 becomes 2 or 3.
  const cmp = (op: string, l: Literal): string => {
    // A value is never equal to null; any other comparison with null is null in FEEL.
    if (l.kind === 'null') return op === '=' ? 'false' : op === '!=' ? 'true' : UNKNOWN;
    if (!ordered) throw new Unsupported(`compares ${col.kind === 'bool' ? 'true or false' : 'text'} with <, > or a range. The proof works with text only as separate values`);
    const r = (dir: 'down' | 'up') => (whole && l.kind === 'number' ? leanValue(col, l, dir) : leanValue(col, l));
    switch (op) {
      case '<': return `decide (${v} < ${r('up')})`;
      case '<=': return `decide (${v} ≤ ${r('down')})`;
      case '>': return `decide (${r('down')} < ${v})`;
      case '>=': return `decide (${r('up')} ≤ ${v})`;
      case '=': return eq(l);
      case '!=': { const e = eq(l); return e === 'false' ? 'true' : `!(${e})`; }
    }
    throw new Unsupported(`uses the comparison ${op}`);
  };
  if (t.type === 'unaryCmp') return cmp(t.op, literal(t.expr, text));
  if (t.type === 'range') {
    const low = cmp(t.lowInclusive ? '>=' : '>', literal(t.low, text));
    const high = cmp(t.highInclusive ? '<=' : '<', literal(t.high, text));
    // The engine answers null for a range with a null limit, also on a value outside the other limit.
    if (low === UNKNOWN || high === UNKNOWN) return UNKNOWN;
    return low === 'false' || high === 'false' ? 'false' : `(${low} && ${high})`;
  }
  return eq(literal(t, text));
}

/** The Lean test (a Bool) of a cell on the value `v` (never empty). 'true' for "-". */
function cellTest(col: Col, node: FeelNode, text: string, v: string): string {
  const t = testsOf(node);
  if (!t) return 'true';
  const all = t.tests.map((x) => oneTest(col, x, text, v));
  const parts = all.filter((p) => p !== 'false' && p !== UNKNOWN);
  if (parts.includes('true')) return t.negate ? 'false' : 'true';
  // FEEL has three values: "a or null" is true or null, never false. So not(…) with a null part never matches,
  // and without not, a null part is only no match.
  if (t.negate && all.includes(UNKNOWN)) return 'false';
  const any = parts.length === 0 ? 'false' : parts.length === 1 ? parts[0] : `(${parts.join(' || ')})`;
  if (!t.negate) return any;
  return any === 'false' ? 'true' : `!${any.startsWith('(') ? any : `(${any})`}`;
}

/** The answer of the engine for a cell on an empty value. */
function onEmpty(text: string): boolean {
  return engine.evaluateUnaryTests(text, null).matches === true;
}

// ---------------------------------------------------------------- the columns

/** The kinds of column that each simple type of FEEL can give. */
const KINDS_OF_TYPE: Record<string, Kind[]> = { number: ['int', 'rat'], string: ['string', 'enum'], boolean: ['bool'], date: ['date'] };
/** The column types of Camunda Modeler. The engine reads them as number (SIMPLE_TYPES in the engine). */
const NUMBER_TYPES = new Set(['integer', 'long', 'double']);

/**
 * Throws Unsupported when the type of the column does not tell that its values are of the kind that the cells test.
 * The proof is about the values of that kind only. With no type (or Any), an input can also hold a value of another
 * kind, for example a text in a column of numbers: then no rule matches, and a proof would claim too much.
 */
function typeFits(info: TableColumn, index: number, kind: Kind, calculation: boolean): void {
  if (kind === 'unit') return;
  const given = info.baseType?.replace(/^feel:/, '');
  const type = given && NUMBER_TYPES.has(given) ? 'number' : given;
  const word = { bool: 'true or false', enum: 'texts', string: 'texts', int: 'numbers', rat: 'numbers', date: 'dates' }[kind];
  const name = `input column ${index + 1} ("${info.title}")`;
  if (!type || type === 'Any') {
    // A count, such as count(Items), is always a number.
    if (info.whole && (kind === 'int' || kind === 'rat')) return;
    const like = { bool: 'boolean', enum: 'string', string: 'string', int: 'number', rat: 'number', date: 'date' }[kind];
    // The engine does not check the typeRef of an input expression, so a calculation can give a value of any type.
    if (calculation)
      throw new Unsupported(
        `Input column ${index + 1} ("${info.title}") is a calculation that tests ${word}. The engine does not check the type of a calculation, so it can give values of other types. Make the calculation a decision of the type ${like}, and use that decision in the column.`,
      );
    throw new Unsupported(`Input column ${index + 1} ("${info.title}") tests ${word}, but its input has no type, so it can hold values of other types. Set the type of the input to ${like}.`);
  }
  if (type === 'list') throw new Unsupported(`Input column ${index + 1} ("${info.title}") holds a list. The proof works with one value in each column: a number, a text, true or false, or a date.`);
  if (!KINDS_OF_TYPE[type]) throw new Unsupported(`The type of ${name} is ${given}. The proof works with the types number, string, boolean and date.`);
  if (!KINDS_OF_TYPE[type].includes(kind)) throw new Unsupported(`The cells of ${name} test ${word}, but its type is ${given}.`);
}

function columnOf(ctx: engine.Engine, info: TableColumn, index: number, cells: { node: FeelNode; text: string }[]): { col: Col; notes: string[] } {
  const notes: string[] = [];
  const kinds = new Set<string>();
  for (const c of cells) {
    try {
      for (const l of literalsOf(c.node, c.text)) {
        const k = literalKind(l);
        if (k) kinds.add(k);
      }
    } catch (e) {
      if (e instanceof Unsupported) throw new Unsupported(`The cell "${c.text.trim()}" of input column ${index + 1} ("${info.title}") ${e.message}.`);
      throw e;
    }
  }
  // A column with only "-" (and null tests): the value does not matter, only whether it is empty.
  const cellKinds = kinds.size;
  // The allowed values: a plain list of texts becomes the type; the others become a test in `allowed`.
  const plainLists: string[][] = [];
  const allowedTests: FeelNode[] = [];
  const allowedTexts: string[] = [];
  for (const text of info.allowed) {
    const tree = engine.feelTree(ctx, text, 'unaryTests');
    const node = tree.node;
    const t = node && testsOf(node);
    if (!node || !t) continue;
    if (!cellKinds) continue;
    if (!t.negate && t.tests.every((x) => x.type === 'str')) {
      plainLists.push(t.tests.map((x) => (x as { value: string }).value));
      kinds.add('string');
      continue;
    }
    try {
      for (const l of literalsOf(node, text)) {
        const k = literalKind(l);
        if (k) kinds.add(k);
      }
      allowedTests.push(node);
      allowedTexts.push(text);
    } catch {
      notes.push(`The allowed values "${text.trim()}" of input column ${index + 1} ("${info.title}") are not in the proof: it is then about more values than the model allows.`);
    }
  }
  if (kinds.size > 1) throw new Unsupported(`Input column ${index + 1} ("${info.title}") mixes values of different types (${[...kinds].join(', ')}).`);
  const kindName = [...kinds][0];
  let kind: Kind;
  const col: Col = { title: info.title, text: info.text, kind: 'unit', lean: 'Unit', allowedTests, allowedTexts, min0: false };
  if (kindName === undefined) kind = 'unit';
  else if (kindName === 'boolean') kind = 'bool';
  else if (kindName === 'string') kind = plainLists.length ? 'enum' : 'string';
  else if (kindName === 'date') kind = 'date';
  else kind = info.whole ? 'int' : 'rat';
  col.kind = kind;
  // A name or a field, such as Applicant.age, reads a value whose type the engine checks. Anything else is a calculation.
  let read = engine.feelTree(ctx, info.text, 'expression').node;
  while (read?.type === 'path') read = read.expr;
  typeFits(info, index, kind, read?.type !== 'name');
  if (kind === 'enum') {
    let values = plainLists[0];
    for (const list of plainLists.slice(1)) values = values.filter((v) => list.includes(v));
    values = [...new Set(values)];
    if (!values.length) throw new Unsupported(`Input column ${index + 1} ("${info.title}") has no value that its type allows.`);
    const used = new Set<string>();
    col.ctor = new Map();
    for (const v of values) {
      let name = quotedName(v);
      for (let n = 2; used.has(name); n++) name = quotedName(`${v} ${n}`);
      used.add(name);
      col.ctor.set(v, name);
    }
    col.values = values;
    col.typeName = `V${index + 1}`;
    col.lean = col.typeName;
  } else {
    col.lean = { unit: 'Unit', bool: 'Bool', string: 'String', int: 'Int', rat: 'Rat', date: 'Int' }[kind as Exclude<Kind, 'enum'>];
  }
  col.min0 = info.min0 && (kind === 'int' || kind === 'rat');
  return { col, notes };
}

// ---------------------------------------------------------------- values for examples and checks

/**
 * A text for "any other value" of a text column: no rule names it, and the allowed values of the column accept it
 * (for example not("(other)")). Undefined when no such text is found.
 */
function otherText(col: Col, others: string[]): string | undefined {
  let other = '(other)';
  for (let n = 0; n < 50; n++, other += '*') {
    if (others.includes(other)) continue;
    if (col.allowedTexts.every((t) => engine.evaluateUnaryTests(t, other).matches === true)) return other;
  }
  return undefined;
}

/** The Lean term of a value of the gap check (JSON) in a column, or undefined when it cannot be written. */
function leanOf(col: Col, value: unknown, empty: boolean, others: string[]): string | undefined {
  const wrap = (s: string) => (empty ? `some ${s.startsWith('(') ? s : `(${s})`}` : s);
  if (value === null) return empty ? 'none' : col.kind === 'unit' ? '()' : undefined;
  // The gap check leaves out a column that every rule there matches ("-"), and the value "any other value" of a text.
  if (value === undefined) {
    if (col.kind === 'unit') return wrap('()');
    if (col.kind === 'string') {
      const other = otherText(col, others);
      return other === undefined ? undefined : wrap(leanString(other));
    }
    // "-" matches an empty value too, so the example stays an example when this column is empty.
    return empty ? 'none' : undefined;
  }
  switch (col.kind) {
    case 'unit': return wrap('()');
    case 'bool': return typeof value === 'boolean' ? wrap(String(value)) : undefined;
    case 'enum': return typeof value === 'string' && col.ctor!.has(value) ? wrap(`.${col.ctor!.get(value)}`) : undefined;
    case 'string': return typeof value === 'string' ? wrap(leanString(value)) : undefined;
    case 'int': return typeof value === 'number' && Number.isInteger(value) ? wrap(`(${decimalText(value)} : Int)`) : undefined;
    case 'rat': return typeof value === 'number' && Number.isFinite(value) ? wrap(`(${decimalText(value)} : Rat)`) : undefined;
    case 'date': {
      const days = typeof value === 'string' ? dateDays(value.slice(0, 10)) : undefined;
      return days === undefined ? undefined : wrap(`(${days} : Int)`);
    }
  }
}

/** Values around the limits of a column, for the translation check: each as a Lean term and as a value for the engine. */
function samplesOf(col: Col, literals: Literal[]): { lean: string; feel: unknown; label: string }[] {
  const out: { lean: string; feel: unknown; label: string }[] = [];
  switch (col.kind) {
    case 'unit':
      // A column whose cells name no value but null: the answer must be the same for each value.
      return [0, 'x', true].map((x) => ({ lean: '()', feel: x, label: JSON.stringify(x) }));
    case 'bool':
      return [true, false].map((b) => ({ lean: String(b), feel: b, label: String(b) }));
    case 'enum':
      return col.values!.map((v) => ({ lean: `.${col.ctor!.get(v)}`, feel: v, label: JSON.stringify(v) }));
    case 'string': {
      const texts = [...new Set(literals.flatMap((l) => (l.kind === 'string' ? [l.value] : [])))];
      let other = '(other)';
      while (texts.includes(other)) other += '*';
      return [...texts, other].map((t) => ({ lean: leanString(t), feel: t, label: JSON.stringify(t) }));
    }
    case 'int':
    case 'date': {
      const points = new Set<bigint>();
      for (const l of literals) {
        if (l.kind === 'number') points.add(roundDecimal(l.text, false)).add(roundDecimal(l.text, true));
        if (l.kind === 'date') points.add(BigInt(l.days));
      }
      const all = new Set<bigint>();
      for (const p of points) [p - 1n, p, p + 1n].forEach((q) => all.add(q));
      for (const p of [...all].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
        if (col.kind === 'date') {
          const c = civilFromDays(Number(p));
          out.push({ lean: `(${p} : Int)`, feel: new engine.FeelDate(c.year, c.month, c.day), label: dateText(Number(p)) });
        } else if (p >= BigInt(Number.MIN_SAFE_INTEGER) && p <= BigInt(Number.MAX_SAFE_INTEGER)) {
          out.push({ lean: `(${p} : Int)`, feel: Number(p), label: String(p) });
        }
      }
      return out;
    }
    case 'rat': {
      // Only limits that a JavaScript number holds exactly enough (15 digits): the engine gets the value as a number.
      const texts = [...new Set(literals.flatMap((l) => (l.kind === 'number' && l.text.replace(/[-.]/g, '').replace(/^0+/, '').length <= 15 ? [l.text] : [])))];
      const points = texts.map(Number).sort((a, b) => a - b);
      const values: number[] = [];
      points.forEach((p, i) => {
        if (i === 0) values.push(p - 1);
        values.push(p);
        values.push(i + 1 < points.length ? (p + points[i + 1]) / 2 : p + 1);
      });
      for (const v of [...new Set(values)]) {
        const text = decimalText(v);
        out.push({ lean: `(${text} : Rat)`, feel: Number(text), label: text });
      }
      return out;
    }
    default:
      return out;
  }
}

/** The most inputs of the rule check of one table. */
const MAX_RULE_CHECKS = 200;

type Sample = { lean: string; feel: unknown; label: string };

/** One value of a column for the rule check when its cells give no values to try. */
function anyValue(col: Col): Sample {
  switch (col.kind) {
    case 'bool': return { lean: 'true', feel: true, label: 'true' };
    case 'enum': return { lean: `.${col.ctor!.get(col.values![0])}`, feel: col.values![0], label: JSON.stringify(col.values![0]) };
    case 'string': return { lean: leanString('(other)'), feel: '(other)', label: '"(other)"' };
    case 'date': return { lean: '(0 : Int)', feel: new engine.FeelDate(1970, 1, 1), label: '1970-01-01' };
    case 'int': return { lean: '(0 : Int)', feel: 0, label: '0' };
    case 'rat': return { lean: '(0 : Rat)', feel: 0, label: '0' };
    default: return { lean: '()', feel: 0, label: '0' };
  }
}

/**
 * The inputs of the rule check, each with the rules that match it in the FEEL engine. For each rule: an input that
 * matches each of its cells (where the values allow it), and for each column an input that only that cell does not
 * match. With empty values, also an input with that column empty.
 */
function ruleChecks(columns: Col[], cells: { node: FeelNode; text: string }[][], samplesByColumn: Sample[][], empty: boolean): { lean: string[]; names: string[]; label: string }[] {
  const some = (s: Sample): Sample => ({ ...s, lean: `some ${s.lean.startsWith('(') ? s.lean : `(${s.lean})`}` });
  const none: Sample = { lean: 'none', feel: null, label: 'empty' };
  const pools = columns.map((col, c) => {
    const pool = samplesByColumn[c].length ? samplesByColumn[c] : [anyValue(col)];
    return empty ? [...pool.map(some), none] : pool;
  });
  const matches = (text: string, value: unknown) => engine.evaluateUnaryTests(text, value).matches === true;
  const seen = new Set<string>();
  const out: { lean: string[]; names: string[]; label: string }[] = [];
  const push = (values: Sample[]) => {
    const key = values.map((v) => v.lean).join('\u0001');
    if (seen.has(key) || out.length >= MAX_RULE_CHECKS) return;
    seen.add(key);
    const names = cells.flatMap((row, r) => (row.every((cell, c) => matches(cell.text, values[c].feel)) ? [`R${r + 1}`] : []));
    const label = `the rules that match ${values.map((v, c) => `${columns[c].title} = ${v.label}`).join(', ')}`;
    out.push({ lean: values.map((v) => v.lean), names, label });
  };
  cells.forEach((row) => {
    const base = row.map((cell, c) => pools[c].find((s) => matches(cell.text, s.feel)) ?? pools[c][0]);
    push(base);
    row.forEach((cell, c) => {
      const miss = pools[c].find((s) => s.feel !== null && !matches(cell.text, s.feel));
      if (miss) push(base.map((v, i) => (i === c ? miss : v)));
      if (empty && base[c] !== none) push(base.map((v, i) => (i === c ? none : v)));
    });
  });
  return out;
}

// ---------------------------------------------------------------- the gap check, also with empty values

type Analysis = { status: TableAnalysis['status']; summary: string; reason?: string; examples: Omit<ProofExample, 'theorem'>[] };

function fromAnalysis(a: TableAnalysis, map: (r: number) => number = (r) => r, extra: Record<string, unknown> = {}): Analysis {
  const examples: Omit<ProofExample, 'theorem'>[] = [
    ...a.gaps.map((g) => ({ kind: 'gap' as const, description: g.description, input: { ...g.example, ...extra } })),
    ...a.overlaps.map((o) => ({ kind: 'overlap' as const, description: o.description, input: { ...o.example, ...extra }, rules: o.rules.map((r) => `R${map(r) + 1}`) })),
  ];
  return { status: a.status, summary: a.summary, ...(a.reason ? { reason: a.reason } : {}), examples };
}

/** The most sets of empty columns that the check with empty values tries. */
const MAX_EMPTY_SETS = 64;

/**
 * The gap check with empty values: for each set of columns that are empty, a smaller table with only the rules that
 * match there (each cell of an empty column on null, as the engine says), checked as the workbench checks a table.
 * `outputTexts` are the outputs of the rules as the proof compares them: for ANY, the same value has the same text.
 */
function analyseWithEmpty(model: DmnModel, id: string, table: DecisionTable, columns: Col[], options: engine.EngineOptions, base: Analysis, outputTexts: string[][]): Analysis {
  if (base.status === 'unknown') return base;
  const n = table.inputs.length;
  const matter = columns.map((_, c) => table.rules.some((r) => (r.inputEntries[c]?.text ?? '').trim() !== '-' && (r.inputEntries[c]?.text ?? '').trim() !== ''));
  const columnsThatMatter = matter.flatMap((m, c) => (m ? [c] : []));
  if (2 ** columnsThatMatter.length > MAX_EMPTY_SETS) return { status: 'unknown', summary: 'Cannot be checked', reason: `The check with empty values tries at most ${MAX_EMPTY_SETS} sets of empty inputs. This table needs ${2 ** columnsThatMatter.length}.`, examples: [] };
  const examples = [...base.examples];
  let unknown: string | undefined;
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  const policy = table.hitPolicy;
  for (let mask = 1; mask < 2 ** columnsThatMatter.length; mask++) {
    const emptyCols = columnsThatMatter.filter((_, i) => mask & (1 << i));
    const kept = table.rules.flatMap((r, i) => (emptyCols.every((c) => onEmpty(r.inputEntries[c]?.text ?? '-')) ? [i] : []));
    const extra = Object.fromEntries(emptyCols.map((c) => [columns[c].title, null]));
    if (emptyCols.length === n) {
      // every column is empty: the kept rules all match. ANY compares their outputs by value, as the engine does.
      const outputs = new Set(kept.map((r) => outputTexts[r].join('\u0001')));
      if (!kept.length && !hasDefault && ['UNIQUE', 'FIRST', 'PRIORITY', 'ANY'].includes(policy)) examples.push({ kind: 'gap', description: 'No rule matches when every input is empty.', input: extra });
      else if (kept.length > 1 && (policy === 'UNIQUE' || (policy === 'ANY' && outputs.size > 1))) examples.push({ kind: 'overlap', description: `Rules ${kept.map((r) => r + 1).join(', ')} match when every input is empty.`, input: extra, rules: kept.map((r) => `R${r + 1}`) });
      continue;
    }
    const copy = structuredClone(model);
    const element = copy.drgElements.find((e) => e.id === id)!;
    const t = (element.kind === 'decision' ? element.expression : element.kind === 'bkm' ? element.encapsulatedLogic?.body : undefined) as DecisionTable;
    t.inputs = t.inputs.filter((_, c) => !emptyCols.includes(c));
    t.rules = kept.map((r) => ({ ...t.rules[r], inputEntries: t.rules[r].inputEntries.filter((_, c) => !emptyCols.includes(c)) }));
    if (!t.rules.length) {
      if (!hasDefault && ['UNIQUE', 'FIRST', 'PRIORITY', 'ANY'].includes(policy)) examples.push({ kind: 'gap', description: `No rule matches when ${emptyCols.map((c) => `"${columns[c].title}"`).join(' and ')} ${emptyCols.length > 1 ? 'are' : 'is'} empty.`, input: extra });
      continue;
    }
    const a = engine.analyzeTable(copy, id, options);
    if (a.status === 'unknown') unknown ??= a.reason;
    else if (a.status === 'problems') {
      const part = fromAnalysis(a, (r) => kept[r], extra);
      for (const e of part.examples) examples.push({ ...e, description: `${e.description.replace(/\.$/, '')}, and ${emptyCols.map((c) => `"${columns[c].title}"`).join(' and ')} ${emptyCols.length > 1 ? 'are' : 'is'} empty.` });
    }
  }
  if (examples.length) {
    const gaps = examples.filter((e) => e.kind === 'gap').length;
    const overlaps = examples.length - gaps;
    const count = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;
    return { status: 'problems', summary: [gaps ? count(gaps, 'gap') : '', overlaps ? count(overlaps, 'overlap') : ''].filter(Boolean).join(', ') + ' with empty values', examples };
  }
  if (unknown) return { status: 'unknown', summary: 'Cannot be checked', reason: unknown, examples: [] };
  return { status: 'complete', summary: `${base.summary}, also with empty values`, examples: [] };
}

// ---------------------------------------------------------------- one table

/** What the hit policy asks for. */
export function dutyOf(table: DecisionTable): Duty[] {
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  switch (table.hitPolicy) {
    case 'UNIQUE': return hasDefault ? ['noOverlap'] : ['unique'];
    case 'FIRST':
    case 'PRIORITY': return hasDefault ? [] : ['complete'];
    case 'ANY': return hasDefault ? ['sameOutput'] : ['complete', 'sameOutput'];
    default: return [];
  }
}

const DUTY_TEXT: Record<Duty, { prop: string; doc: string }> = {
  unique: { prop: 'Unique allowed rules', doc: 'Hit policy UNIQUE: for each allowed input, exactly one rule matches.' },
  complete: { prop: 'Complete allowed rules', doc: 'No allowed input falls through: for each allowed input, one rule or more matches.' },
  noOverlap: { prop: 'NoOverlap allowed rules', doc: 'Hit policy UNIQUE with a default output: for each allowed input, at most one rule matches.' },
  sameOutput: { prop: 'NoOverlap allowed (byOutput rules outputs)', doc: 'Hit policy ANY: rules that match together give the same output. (At most one output matches.)' },
};

/**
 * The outputs of each rule for hit policy ANY, so that the same value has the same text: 1 + 0 becomes 1 when an
 * earlier rule gives 1, as the engine compares the outputs by value when it runs the table. A text (the reason) when
 * an output is not a fixed value (see `fixedOutputs` of the engine): it needs an input, reads the clock, uses a name
 * of the model or gives a problem, such as 1 / 0.
 */
function sameValueTexts(model: DmnModel, id: string, table: DecisionTable, options: engine.EngineOptions): string[][] | string {
  const fixed = engine.fixedOutputs(model, id, options) ?? [];
  const seen: { value: engine.FeelValue; text: string }[][] = [];
  const out: string[][] = [];
  for (let r = 0; r < table.rules.length; r++) {
    const row: string[] = [];
    for (let k = 0; k < table.rules[r].outputEntries.length; k++) {
      const text = table.rules[r].outputEntries[k].text.trim();
      const f = fixed[r]?.[k];
      if (!f) return `Rule ${r + 1} gives the output "${text}", which is not a fixed value. For hit policy ANY, the proof compares only fixed outputs, such as 1 or "high".`;
      seen[k] ??= [];
      const same = seen[k].find((s) => engine.feelEquals(s.value, f.value) === true);
      if (!same) seen[k].push({ value: f.value, text });
      row.push(same ? same.text : text);
    }
    out.push(row);
  }
  return out;
}

function tableProof(model: DmnModel, id: string, table: DecisionTable, options: engine.EngineOptions, input: ProveInput, module: string): Omit<TableProof, 'id' | 'name' | 'element'> {
  const empty = !!input.empty;
  const duty = dutyOf(table);
  const head = { hitPolicy: table.hitPolicy, ...(table.aggregation ? { aggregation: table.aggregation } : {}), rules: table.rules.length, columns: table.inputs.length, duty };
  const base = fromAnalysis(engine.analyzeTable(model, id, options));
  const notTranslated = (reason: string, workbench: Analysis = base) => ({ ...head, workbench: { status: workbench.status, summary: workbench.summary, ...(workbench.reason ? { reason: workbench.reason } : {}) }, reason, examples: [], parts: [], notes: [] });
  if (!table.inputs.length) return notTranslated('The table has no input columns.');
  if (!table.rules.length) return notTranslated('The table has no rules.');
  // Hit policy ANY: the proof compares the outputs of the rules. It can do that only for fixed outputs, by their value.
  const outputTexts = duty.includes('sameOutput') ? sameValueTexts(model, id, table, options) : table.rules.map((rule) => rule.outputEntries.map((o) => o.text.trim()));
  if (typeof outputTexts === 'string') return notTranslated(outputTexts);
  const infos = engine.tableColumns(model, id, options)!;
  const ctx = engine.createEngine(model, options);
  // Read each cell with the FEEL parser of the engine.
  const cells: { node: FeelNode; text: string }[][] = [];
  try {
    for (let r = 0; r < table.rules.length; r++) {
      const row: { node: FeelNode; text: string }[] = [];
      for (let c = 0; c < table.inputs.length; c++) {
        const text = table.rules[r].inputEntries[c]?.text ?? '-';
        const tree = engine.feelTree(ctx, text, 'unaryTests');
        if (!tree.node) throw new Unsupported(`Rule ${r + 1}, input column ${c + 1} has a syntax error.`);
        row.push({ node: tree.node, text });
      }
      cells.push(row);
    }
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message);
    throw e;
  }
  const columns: Col[] = [];
  const notes: string[] = [];
  try {
    for (let c = 0; c < table.inputs.length; c++) {
      const made = columnOf(ctx, infos[c], c, cells.map((row) => row[c]));
      columns.push(made.col);
      notes.push(...made.notes);
    }
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message);
    throw e;
  }
  const workbench = empty ? analyseWithEmpty(model, id, table, columns, options, base, outputTexts) : base;
  const v = (c: number) => `x.c${c + 1}`;
  const test = (c: number, node: FeelNode, text: string): string => {
    const col = columns[c];
    const plain = cellTest(col, node, text, empty ? 'v' : v(c));
    if (!empty) return plain;
    if (plain === 'true' && onEmpty(text)) return 'true';
    return `Feel.orNull ${onEmpty(text)} (fun ${/\bv\b/.test(plain) ? 'v' : '_'} => ${plain}) ${v(c)}`;
  };
  let rules: string[];
  let allowedParts: string[];
  try {
    rules = table.rules.map((rule, r) => {
      const parts = cells[r].map((cell, c) => test(c, cell.node, cell.text)).filter((p) => p !== 'true');
      const body = parts.includes('false') ? 'false' : parts.join(' && ') || 'true';
      const outputs = `[${outputTexts[r].map(leanString).join(', ')}]`;
      return `  ⟨"R${r + 1}", fun ${body.includes('x.') ? 'x' : '_'} => ${body}, ${outputs}⟩`;
    });
    allowedParts = columns.flatMap((col, c) => {
      const tests = col.allowedTests.map((node, i) => cellTest(col, node, col.allowedTexts[i], empty ? 'v' : v(c)));
      if (col.min0) tests.push(`decide (${col.kind === 'int' ? '(0 : Int)' : '(0 : Rat)'} ≤ ${empty ? 'v' : v(c)})`);
      const all = tests.filter((t) => t !== 'true');
      if (!all.length) return [];
      return [empty ? `Feel.orNull true (fun v => ${all.join(' && ')}) ${v(c)}` : all.join(' && ')];
    });
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message, workbench);
    throw e;
  }

  // The Lean file
  const lines: string[] = [];
  const parts: ProofPart[] = [];
  // one entry for each line, so that the parts know their lines
  const add = (...more: string[]) => lines.push(...more.flatMap((m) => m.split('\n')));
  const element = model.drgElements.find((e) => e.id === id)!;
  add('import Dmn', '', '/-!');
  add(`# ${docText(element.name)}`, '');
  add(`Made by \`dmn prove\`${input.source ? ` from \`${docText(input.source)}\`` : ''}. Do not edit this file: run \`dmn prove\` again.`, '');
  add(`${element.kind === 'bkm' ? 'BKM' : 'Decision'} "${docText(element.name)}" (\`${docText(id)}\`), hit policy ${table.hitPolicy}${table.aggregation ? ` ${table.aggregation}` : ''}, ${table.rules.length} rules.`);
  add(`The gap check of the workbench says: ${docText(workbench.summary)}${workbench.reason ? ` (${docText(workbench.reason)})` : ''}.`);
  if (empty) add('Each input can be empty (`none`): a test on an empty value matches only as the FEEL engine says.');
  add('-/', '', `namespace Proofs.${module}`, '', 'open Dmn', '');
  for (const col of columns) {
    if (col.kind !== 'enum') continue;
    add(`/-- The allowed values of \`${docText(col.title)}\`. -/`, `inductive ${col.typeName} where`);
    for (const value of col.values!) add(`  | ${col.ctor!.get(value)}`);
    add('  deriving DecidableEq, Repr', '');
  }
  add('/-- One value for each input column. -/', 'structure Input where');
  columns.forEach((col, c) => {
    const kind = { unit: 'any value: every cell is "-"', bool: 'true or false', enum: 'one of the allowed values', string: 'text', int: 'a whole number', rat: 'a number (exact, as a fraction)', date: 'a date, as days since 1970-01-01' }[col.kind];
    add(`  /-- \`${docText(col.title)}\`: ${kind}${empty ? ', or empty' : ''} -/`, `  c${c + 1} : ${empty ? `Option ${col.lean}` : col.lean}`);
  });
  add('', '/-- The values that the model allows (the allowed values of the columns and their types). -/');
  add(allowedParts.length ? `def allowed (x : Input) : Bool :=\n  ${allowedParts.join(' &&\n  ')}` : 'def allowed (_ : Input) : Bool := true', '');
  add('/-- The rules: a name, the test of the input cells and the output cells (as text). -/', 'def rules : List (Rule Input (List String)) := [', rules.join(',\n'), ']', '');
  if (duty.includes('sameOutput')) {
    const outputs = [...new Set(outputTexts.map((texts) => `[${texts.map(leanString).join(', ')}]`))];
    add('/-- The different outputs of the rules. -/', `def outputs : List (List String) := [${outputs.join(', ')}]`, '');
  }
  // How the proof splits the cases: one case for each value of a column with a fixed list of values.
  const finite = columns.every((col) => col.kind === 'unit' || col.kind === 'bool' || col.kind === 'enum');
  const pattern = (col: Col, c: number): string | undefined => {
    const inner = col.kind === 'bool' ? '_ | _' : col.kind === 'enum' ? col.values!.map(() => '_').join(' | ') : col.kind === 'unit' ? '⟨⟩' : undefined;
    if (empty) return `_ | ${inner ? (inner.includes('|') ? `(${inner})` : inner) : `c${c + 1}`}`;
    return inner;
  };
  const splits = columns.flatMap((col, c) => { const p = pattern(col, c); return p ? [`rcases c${c + 1} with ${p}`] : []; });
  let cases = 1;
  for (const col of columns) cases *= (col.kind === 'bool' ? 2 : col.kind === 'enum' ? col.values!.length : 1) + (empty ? 1 : 0);
  const intro = `intro ⟨${columns.map((_, c) => `c${c + 1}`).join(', ')}⟩ h`;
  const examples: ProofExample[] = [];
  const startOf = () => lines.length + 1;
  if (workbench.status === 'problems' && workbench.examples.length) {
    // The gap check found gaps or overlaps: each example becomes a theorem that Lean checks.
    add('/-! The gaps and overlaps that the gap check found. Lean checks that each example really is one. -/', '');
    const literalsByColumn = columns.map((_, c) => cells.flatMap((row) => { try { return literalsOf(row[c].node, row[c].text); } catch { return []; } }));
    let n = 0;
    for (const ex of workbench.examples.slice(0, 6)) {
      const others = (c: number) => literalsByColumn[c].flatMap((l) => (l.kind === 'string' ? [l.value] : []));
      const values = columns.map((col, c) => leanOf(col, Object.hasOwn(ex.input, col.title) ? ex.input[col.title] : undefined, empty, others(c)));
      if (values.some((x) => x === undefined)) continue;
      n++;
      const name = `${ex.kind}_${n}`;
      const from = startOf();
      add(`/-- ${docText(ex.description)} -/`, `def ${name}_input : Input := ⟨${values.join(', ')}⟩`);
      const claim = ex.kind === 'gap'
        ? `hitCount rules ${name}_input = 0`
        : duty.includes('sameOutput') && !duty.includes('unique')
          ? `hitNames rules ${name}_input = [${ex.rules!.map((r) => `"${r}"`).join(', ')}] ∧ 2 ≤ hitCount (byOutput rules outputs) ${name}_input`
          : `hitNames rules ${name}_input = [${ex.rules!.map((r) => `"${r}"`).join(', ')}]`;
      add(`theorem ${name} : allowed ${name}_input = true ∧ ${claim} := by`, '  decide +kernel', '');
      parts.push({ name, kind: 'example', from, to: lines.length });
      examples.push({ ...ex, theorem: name });
    }
  }
  if (!examples.length) {
    for (const d of duty) {
      const from = startOf();
      const names = `${d === 'sameOutput' ? 'allowed, hitCount, byOutput, rules, outputs, List.countP_cons' : 'allowed, hitCount, rules, List.countP_cons'}${empty ? ', Feel.orNull' : ''}`;
      const tactic = finite
        ? `${splits.length ? `${splits.join(' <;> ')} <;> ` : ''}revert h <;> decide`
        : `${splits.length ? `${splits.join(' <;> ')} <;> ` : ''}(try simp_all [${names}]) <;> grind (splits := 100)`;
      add(`/-- ${DUTY_TEXT[d].doc} -/`, `theorem ${d} : ${DUTY_TEXT[d].prop} := by`, `  ${intro}`, `  ${tactic}`, '');
      parts.push({ name: d, kind: 'duty', from, to: lines.length });
    }
  }
  // The translation check: each cell text, at the values around the limits of its column, as the engine says.
  const from = startOf();
  add('/-! Translation check: for each cell, Lean gives the same answer as the FEEL engine of the workbench. -/');
  let checks = 0;
  const samplesByColumn = columns.map((col, c) => samplesOf(col, cells.flatMap((row) => { try { return literalsOf(row[c].node, row[c].text); } catch { return []; } })));
  columns.forEach((col, c) => {
    const texts = [...new Set(cells.map((row) => row[c].text).filter((t) => t.trim() !== '-' && t.trim() !== ''))];
    const samples = samplesByColumn[c];
    for (const text of texts) {
      const node = cells.find((row) => row[c].text === text)![c].node;
      const lean = cellTest(col, node, text, 'v');
      for (const s of samples) {
        const answer = engine.evaluateUnaryTests(text, s.feel).matches === true;
        add(`#guard (fun (${/\bv\b/.test(lean) ? 'v' : '_'} : ${col.lean}) => ${lean}) ${s.lean} == ${answer}  -- ${docText(text)} on ${docText(s.label)}`);
        checks++;
      }
    }
  });
  if (!checks) add('-- No cell has a value to compare with.');
  // The rule check: on inputs near the edge of each rule, the rules that match in Lean are the rules that match in
  // the FEEL engine. It checks `rules` as the proofs use them (each cell in its rule and its column), not a copy.
  add('', '/-! Rule check: on these inputs, the same rules match in Lean as in the FEEL engine of the workbench. -/');
  for (const check of ruleChecks(columns, cells, samplesByColumn, empty)) {
    add(`#guard hitNames rules (⟨${check.lean.join(', ')}⟩ : Input) == [${check.names.map((n) => `"${n}"`).join(', ')}]  -- ${docText(check.label)}`);
  }
  parts.push({ name: 'translation check', kind: 'check', from, to: lines.length });
  add('', `end Proofs.${module}`, '');
  return {
    ...head,
    workbench: { status: workbench.status, summary: workbench.summary, ...(workbench.reason ? { reason: workbench.reason } : {}) },
    module: `Proofs.${module}`, file: `Proofs/${module}.lean`, text: lines.join('\n'),
    examples, parts, cases, notes,
  };
}

// ---------------------------------------------------------------- the project

/** The Lean library that each table file imports: the rules, the hit count and the facts to prove. */
export const DMN_LEAN = `/-!
# Decision tables: the part of DMN that the proofs need

Made by \`dmn prove\`. A DMN decision table has rules. Each rule has one test for each input column and one
or more outputs. Here a rule is one Boolean test on the whole input, and its outputs. That is enough to say the
facts that a hit policy asks for:

* \`Complete\`: for each allowed input, one rule or more matches. No input falls through.
* \`NoOverlap\`: for each allowed input, one rule or fewer matches.
* \`Unique\`: both facts together: for each allowed input, exactly one rule matches (hit policy UNIQUE).

\`allowed\` says which inputs the model allows (the allowed values of the columns and of their types).
-/

namespace Dmn

/-- One rule of a decision table: a name (to read the results), a test and an output. -/
structure Rule (Input Output : Type) where
  name   : String
  test   : Input → Bool
  output : Output

variable {Input Output : Type}

/-- The number of rules that match the input \`x\`. -/
def hitCount (rules : List (Rule Input Output)) (x : Input) : Nat :=
  rules.countP (fun r => r.test x)

/-- The names of the rules that match the input \`x\`, in the order of the table. -/
def hitNames (rules : List (Rule Input Output)) (x : Input) : List String :=
  (rules.filter (fun r => r.test x)).map (·.name)

/-- No allowed input falls through: for each allowed input, one rule or more matches. -/
def Complete (allowed : Input → Bool) (rules : List (Rule Input Output)) : Prop :=
  ∀ x, allowed x = true → 1 ≤ hitCount rules x

/-- No two rules match the same allowed input. -/
def NoOverlap (allowed : Input → Bool) (rules : List (Rule Input Output)) : Prop :=
  ∀ x, allowed x = true → hitCount rules x ≤ 1

/-- Hit policy UNIQUE: for each allowed input, exactly one rule matches. -/
def Unique (allowed : Input → Bool) (rules : List (Rule Input Output)) : Prop :=
  ∀ x, allowed x = true → hitCount rules x = 1

/-- For hit policy ANY: one rule for each output, that matches when a rule with that output matches.
When at most one of them matches, the rules that match together give the same output. -/
def byOutput [BEq Output] (rules : List (Rule Input Output)) (outputs : List Output) : List (Rule Input Output) :=
  outputs.map fun o => ⟨"", fun x => (rules.filter (·.output == o)).any (·.test x), o⟩

end Dmn

namespace Feel

/-- A FEEL value can be empty (\`null\`). \`orNull e test\` is the test of a cell on a value that can be empty:
\`e\` is the answer of the FEEL engine for an empty value. For most tests it is \`false\`; for "-" and for
\`null\` it is \`true\`. -/
def orNull {α : Type} (e : Bool) (test : α → Bool) : Option α → Bool
  | none   => e
  | some v => test v

end Feel
`;

const LAKEFILE = `name = "dmn-proofs"
defaultTargets = ["Proofs"]

[[lean_lib]]
name = "Dmn"

[[lean_lib]]
name = "Proofs"
`;

function readme(source: string | undefined, empty: boolean): string {
  return `# Lean proofs of the decision tables${source ? ` of ${source}` : ''}

Made by \`dmn prove\`${empty ? ' --empty' : ''}. Do not edit the files: run the command again.

- \`Dmn.lean\`: the rules, the hit count and the facts that a hit policy asks for.
- \`Proofs/<id>.lean\`: one file for each decision table, with its theorem.

To check the proofs yourself, install Lean (https://lean-lang.org/install) and run \`lake build\` in this folder.
The file \`lean-toolchain\` gives the Lean version. In VS Code with the Lean 4 extension, open a file and put the
cursor after \`by\` to see each step of a proof.
`;
}

/** Finds the decision tables inside other expressions (they are not proved). */
function nestedTables(model: DmnModel): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  const walk = (v: unknown, top: boolean, owner: { id: string; name: string }) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach((x) => walk(x, false, owner)); return; }
    const o = v as Record<string, unknown>;
    if (o.kind === 'decisionTable' && !top) { out.push(owner); return; }
    for (const [k, x] of Object.entries(o)) if (k !== 'extensionElements' && k !== 'otherAttributes') walk(x, false, owner);
  };
  for (const e of model.drgElements) {
    if (e.kind === 'decision' && e.expression) walk(e.expression, true, e);
    if (e.kind === 'bkm' && e.encapsulatedLogic?.body) {
      const body = e.encapsulatedLogic.body;
      if (body.kind === 'decisionTable') continue;
      walk(body, true, e);
    }
  }
  return [...new Map(out.map((x) => [x.id, { id: x.id, name: x.name }])).values()];
}

/** Makes the Lean project of the decision tables of a model. Throws for a model that cannot be read. */
export function leanProject(input: ProveInput): LeanProject {
  const parsed = engine.parseDmn(input.dmnXml);
  if (!parsed.model) throw new Error(parsed.issues.map((i) => i.message).join(' ') || 'The model cannot be read.');
  const model = parsed.model;
  const imports: Record<string, DmnModel> = {};
  for (const text of input.imports ?? []) {
    const m = engine.parseDmn(text).model;
    if (m?.namespace && !imports[m.namespace]) imports[m.namespace] = m;
  }
  const options: engine.EngineOptions = { imports };
  const wanted = input.decisions?.length ? new Set(input.decisions) : undefined;
  const used = new Set<string>();
  const tables: TableProof[] = [];
  for (const e of model.drgElements) {
    const table = e.kind === 'decision' && e.expression?.kind === 'decisionTable' ? e.expression : e.kind === 'bkm' && e.encapsulatedLogic?.body?.kind === 'decisionTable' ? e.encapsulatedLogic.body : undefined;
    if (!table) continue;
    if (wanted && !wanted.has(e.name) && !wanted.has(e.id)) continue;
    const module = moduleName(e.id, used);
    tables.push({ id: e.id, name: e.name, element: e.kind === 'bkm' ? 'bkm' : 'decision', ...tableProof(model, e.id, table, options, input, module) });
  }
  const files: Record<string, string> = {
    'lean-toolchain': `${LEAN_TOOLCHAIN}\n`,
    'lakefile.toml': LAKEFILE,
    'Dmn.lean': DMN_LEAN,
    'README.md': readme(input.source, !!input.empty),
    'Proofs.lean': `${tables.filter((t) => t.module).map((t) => `import ${t.module}`).join('\n')}\n`,
  };
  for (const t of tables) if (t.file && t.text) files[t.file] = t.text;
  return { files, tables, nested: nestedTables(model).filter((n) => !wanted || wanted.has(n.name) || wanted.has(n.id)) };
}
