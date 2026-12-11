/**
 * FEEL parser. Turns FEEL text into a tree.
 *
 * FEEL names can have spaces ("Loan request"). The parser can only read such a name when it
 * knows it, so the caller passes the names that are in scope. Names that the expression itself
 * defines (context keys, loop variables, function parameters) are added while parsing.
 */

import { FeelDecimal, parseNum } from './decimal';

export interface Span {
  start: number;
  end: number;
}

export type TypeNode =
  | { kind: 'named'; name: string }
  | { kind: 'list'; of: TypeNode }
  | { kind: 'range'; of: TypeNode }
  | { kind: 'context'; fields: { name: string; type: TypeNode }[] }
  | { kind: 'function'; params: TypeNode[]; result: TypeNode };

export type Node = Span &
  (
    | { type: 'num'; value: number | FeelDecimal }
    | { type: 'str'; value: string }
    | { type: 'bool'; value: boolean }
    | { type: 'null' }
    | { type: 'name'; name: string }
    | { type: 'temporal'; value: string }
    | { type: 'list'; items: Node[] }
    | { type: 'context'; entries: { key: string; value: Node }[] }
    | { type: 'range'; low: Node; high: Node; lowInclusive: boolean; highInclusive: boolean }
    | { type: 'unaryCmp'; op: CompareOp; expr: Node }
    | { type: 'binary'; op: BinaryOp; left: Node; right: Node }
    | { type: 'neg'; expr: Node }
    | { type: 'between'; expr: Node; low: Node; high: Node }
    | { type: 'in'; expr: Node; tests: Node[] }
    | { type: 'instanceOf'; expr: Node; of: TypeNode }
    | { type: 'path'; expr: Node; name: string }
    | { type: 'filter'; expr: Node; filter: Node }
    | { type: 'call'; fn: Node; args: Node[]; names?: string[] }
    | { type: 'if'; cond: Node; then: Node; else: Node }
    | { type: 'for'; iterators: Iterator[]; body: Node }
    | { type: 'quantified'; every: boolean; iterators: Iterator[]; body: Node }
    | { type: 'function'; params: { name: string; type?: TypeNode }[]; body: Node; external: boolean }
    | { type: 'unaryTests'; tests: Node[]; negate: boolean }
    | { type: 'any' }
  );

export interface Iterator {
  name: string;
  in: Node;
  /** Set for a number range `in 1..5`. */
  to?: Node;
}

export type CompareOp = '=' | '!=' | '<' | '<=' | '>' | '>=';
export type BinaryOp = CompareOp | '+' | '-' | '*' | '/' | '**' | 'and' | 'or';

export class FeelSyntaxError extends Error {
  constructor(message: string, public start: number, public end: number) {
    super(message);
    this.name = 'FeelSyntaxError';
  }
}

type TokenType = 'num' | 'str' | 'name' | 'op' | 'temporal' | 'eof';
interface Token {
  type: TokenType;
  text: string;
  value?: string | number | FeelDecimal;
  start: number;
  end: number;
}

const KEYWORDS = new Set([
  'if', 'then', 'else', 'for', 'in', 'return', 'some', 'every', 'satisfies', 'and', 'or', 'between', 'instance', 'of',
  'true', 'false', 'null', 'function', 'external', 'not',
]);

const NAME_START = /[\p{L}_?\p{Extended_Pictographic}\u{D800}-\u{DBFF}]/u;
const NAME_PART = /[\p{L}\p{N}_?\p{Extended_Pictographic}\u{D800}-\u{DFFF}\u{FE0F}\u{200D}]/u;
const OPS = ['**', '<=', '>=', '!=', '..', '->', '+', '-', '*', '/', '(', ')', '[', ']', '{', '}', ',', ':', '.', '<', '>', '=', '@'];

/** Property names with spaces that are part of FEEL itself. */
const BUILTIN_MEMBERS = ['start included', 'end included', 'time offset'];
const BUILTIN_TYPES = ['date and time', 'days and time duration', 'years and months duration'];

function firstWord(name: string): string | undefined {
  return /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*/u.exec(name)?.[0];
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export interface ParseOptions {
  /** Names in scope: variables, functions and member names. Needed for names with spaces. */
  names?: Iterable<string>;
  /** The same names as a ready index (see `buildNameIndex`). Faster when many expressions share one set of names. */
  index?: NameIndex;
}

/** Names with spaces by their first word, longest first. */
export type NameIndex = Map<string, string[][]>;

const SIMPLE_NAME = /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*$/u;

/** Builds the index of names with spaces once, for many parsers. */
export function buildNameIndex(names: Iterable<string>): NameIndex {
  const index: NameIndex = new Map();
  const seen = new Set<string>();
  for (const name of [...BUILTIN_MEMBERS, ...BUILTIN_TYPES, ...names]) {
    const norm = normalizeName(name);
    if (seen.has(norm) || SIMPLE_NAME.test(norm)) continue;
    seen.add(norm);
    const first = firstWord(norm);
    if (!first) continue;
    const list = index.get(first);
    if (list) list.push(norm.split(' '));
    else index.set(first, [norm.split(' ')]);
  }
  for (const list of index.values()) list.sort((a, b) => b.join(' ').length - a.join(' ').length);
  return index;
}

/** How deep expressions may be nested. Deeper text gives a clear error and not a crash. */
const MAX_DEPTH = 250;

export class Parser {
  private pos = 0;
  private tok!: Token;
  /** Names that the expression itself defines (context keys, loop variables, parameters). */
  private known = new Map<string, string[][]>();
  /** Names from outside. Shared and never changed. */
  private base: NameIndex;
  private noFilter = false;
  private depth = 0;

  constructor(private src: string, options: ParseOptions = {}) {
    this.base = options.index ?? buildNameIndex(options.names ?? []);
    this.advance();
  }

  // ------------------------------------------------------------ names with spaces

  private addName(name: string): boolean {
    const norm = normalizeName(name);
    // Simple one-word names need no entry: the lexer reads them.
    if (SIMPLE_NAME.test(norm)) return false;
    const first = firstWord(norm);
    if (!first) return false;
    if (this.base.get(first)?.some((p) => p.join(' ') === norm)) return false;
    const list = this.known.get(first) ?? [];
    if (list.some((p) => p.join(' ') === norm)) return false;
    list.push(norm.split(' '));
    list.sort((a, b) => b.join(' ').length - a.join(' ').length);
    this.known.set(first, list);
    return true;
  }

  private removeName(name: string) {
    const norm = normalizeName(name);
    const first = firstWord(norm);
    if (!first) return;
    const list = this.known.get(first);
    if (!list) return;
    const i = list.findIndex((p) => p.join(' ') === norm);
    if (i >= 0) list.splice(i, 1);
  }

  /** Runs `fn` with extra names in scope. */
  private withNames<T>(names: string[], fn: () => T): T {
    const added = names.filter((n) => this.addName(n));
    try {
      return fn();
    } finally {
      for (const n of added) this.removeName(n);
    }
  }

  /** If a known name with spaces starts at the current token, returns it and where it ends. */
  private matchKnown(): { name: string; end: number } | undefined {
    if (this.tok.type !== 'name') return undefined;
    const local = this.known.get(this.tok.text);
    const shared = this.base.get(this.tok.text);
    if (!local && !shared) return undefined;
    // Both lists have the longest name first; the longest match of the two wins.
    const a = local ? this.matchIn(local) : undefined;
    const b = shared ? this.matchIn(shared) : undefined;
    return a && b ? (a.end >= b.end ? a : b) : a ?? b;
  }

  private matchIn(list: string[][]): { name: string; end: number } | undefined {
    const src = this.src;
    outer: for (const parts of list) {
      let p = this.tok.start;
      for (let i = 0; i < parts.length; i++) {
        if (i > 0) {
          const ws = p;
          while (p < src.length && /\s/.test(src[p])) p++;
          if (p === ws) continue outer;
        }
        if (!src.startsWith(parts[i], p)) continue outer;
        p += parts[i].length;
      }
      const last = parts[parts.length - 1];
      if (p < src.length && NAME_PART.test(src[p]) && NAME_PART.test(last[last.length - 1])) continue;
      return { name: parts.join(' '), end: p };
    }
    return undefined;
  }

  // ------------------------------------------------------------ lexer

  private fail(message: string, start = this.tok.start, end = this.tok.end): never {
    throw new FeelSyntaxError(message, start, Math.max(end, start));
  }

  private lex(from: number): Token {
    const src = this.src;
    let p = from;
    for (;;) {
      while (p < src.length && /\s/.test(src[p])) p++;
      if (src.startsWith('//', p)) {
        while (p < src.length && src[p] !== '\n') p++;
      } else if (src.startsWith('/*', p)) {
        const end = src.indexOf('*/', p + 2);
        if (end < 0) this.fail('The comment is not closed with */', p, src.length);
        p = end + 2;
      } else break;
    }
    if (p >= src.length) return { type: 'eof', text: '', start: src.length, end: src.length };
    const c = src[p];
    if ((c >= '0' && c <= '9') || (c === '.' && src[p + 1] >= '0' && src[p + 1] <= '9')) {
      const m = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p, p + 400))!;
      const value = parseNum(m[0]);
      // A number beyond the range of the engine would turn into Infinity or 0 without a word.
      if (value === null) this.fail(`The number ${m[0]} is too large or too small (the limits are about 1e6000 and 1e-6000)`, p, p + m[0].length);
      return { type: 'num', text: m[0], value, start: p, end: p + m[0].length };
    }
    if (c === '"') return this.lexString(p, p);
    if (c === '@' && src[p + 1] === '"') {
      const s = this.lexString(p + 1, p);
      return { ...s, type: 'temporal' };
    }
    if (NAME_START.test(c)) {
      let e = p + 1;
      while (e < src.length && NAME_PART.test(src[e])) e++;
      return { type: 'name', text: src.slice(p, e), start: p, end: e };
    }
    for (const op of OPS) if (src.startsWith(op, p)) return { type: 'op', text: op, start: p, end: p + op.length };
    return this.fail(`The character '${c}' is not allowed here`, p, p + 1);
  }

  private lexString(quote: number, start: number): Token {
    const src = this.src;
    let p = quote + 1;
    let value = '';
    for (;;) {
      if (p >= src.length) this.fail('The text is not closed with a quote (")', start, src.length);
      const c = src[p];
      if (c === '"') break;
      if (c === '\\') {
        const n = src[p + 1];
        const simple: Record<string, string> = { n: '\n', t: '\t', r: '\r', '"': '"', "'": "'", '\\': '\\', '/': '/', b: '\b', f: '\f' };
        if (n in simple) {
          value += simple[n];
          p += 2;
        } else if (n === 'u' && /^[0-9a-fA-F]{4}/.test(src.slice(p + 2, p + 6))) {
          value += String.fromCharCode(parseInt(src.slice(p + 2, p + 6), 16));
          p += 6;
        } else if (n === 'U' && /^[0-9a-fA-F]{6}/.test(src.slice(p + 2, p + 8))) {
          value += String.fromCodePoint(parseInt(src.slice(p + 2, p + 8), 16));
          p += 8;
        } else {
          value += c;
          p++;
        }
      } else {
        value += c;
        p++;
      }
    }
    return { type: 'str', text: src.slice(start, p + 1), value, start, end: p + 1 };
  }

  private advance(): Token {
    const prev = this.tok;
    this.tok = this.lex(this.pos);
    this.pos = this.tok.end;
    return prev;
  }

  private reset(pos: number) {
    this.pos = pos;
    this.advance();
  }

  private atEnd(): boolean {
    return this.tok.type === 'eof';
  }
  private isOp(text: string): boolean {
    return this.tok.type === 'op' && this.tok.text === text;
  }
  private isKw(text: string): boolean {
    return this.tok.type === 'name' && this.tok.text === text;
  }
  private eatOp(text: string): boolean {
    if (this.isOp(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  private eatKw(text: string): boolean {
    if (this.isKw(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  private describe(): string {
    return this.atEnd() ? 'the end of the text' : `'${this.tok.text}'`;
  }
  private expectOp(text: string, context: string) {
    if (!this.eatOp(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }
  private expectKw(text: string, context: string) {
    if (!this.eatKw(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }

  // ------------------------------------------------------------ entry points

  parseExpression(): Node {
    if (this.atEnd()) this.fail('The expression is empty');
    const n = this.expression();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the expression`);
    return n;
  }

  /** Unary tests: the content of a decision table input cell or of allowed values. */
  parseUnaryTests(): Node {
    const start = this.tok.start;
    if (this.atEnd()) return { type: 'any', start: 0, end: this.src.length };
    if (this.isOp('-')) {
      const save = this.tok.start;
      this.advance();
      if (this.atEnd()) return { type: 'any', start, end: this.src.length };
      this.reset(save);
    }
    if (this.isKw('not')) {
      const save = this.tok.start;
      this.advance();
      if (this.isOp('(')) {
        this.advance();
        try {
          const tests = this.unaryTestList();
          if (this.isOp(')')) {
            this.advance();
            if (this.atEnd()) return { type: 'unaryTests', tests, negate: true, start, end: this.src.length };
          }
        } catch (e) {
          if (!(e instanceof FeelSyntaxError)) throw e;
        }
      }
      this.reset(save);
    }
    const tests = this.unaryTestList();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the test`);
    return { type: 'unaryTests', tests, negate: false, start, end: this.src.length };
  }

  private unaryTestList(): Node[] {
    const tests = [this.unaryTest()];
    while (this.eatOp(',')) tests.push(this.unaryTest());
    return tests;
  }

  private unaryTest(narrow = false): Node {
    const t = this.tok;
    if (narrow && !(t.type === 'op' && ['=', '!='].includes(t.text))) return this.additive();
    if (t.type === 'op' && ['<', '<=', '>', '>=', '=', '!='].includes(t.text)) {
      this.advance();
      const expr = this.additive();
      return { type: 'unaryCmp', op: t.text as CompareOp, expr, start: t.start, end: expr.end };
    }
    return this.expression();
  }

  // ------------------------------------------------------------ expressions

  private expression(): Node {
    if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
    try {
      return this.orExpr();
    } finally {
      this.depth--;
    }
  }

  private orExpr(): Node {
    let left = this.andExpr();
    while (this.isKw('or')) {
      this.advance();
      const right = this.andExpr();
      left = { type: 'binary', op: 'or', left, right, start: left.start, end: right.end };
    }
    return left;
  }

  private andExpr(): Node {
    let left = this.comparison();
    while (this.isKw('and')) {
      this.advance();
      const right = this.comparison();
      left = { type: 'binary', op: 'and', left, right, start: left.start, end: right.end };
    }
    return left;
  }

  private comparison(): Node {
    let left = this.additive();
    for (;;) {
      const t = this.tok;
      if (t.type === 'op' && ['=', '!=', '<', '<=', '>', '>='].includes(t.text)) {
        this.advance();
        const right = this.additive();
        left = { type: 'binary', op: t.text as CompareOp, left, right, start: left.start, end: right.end };
      } else if (this.isKw('between')) {
        this.advance();
        const low = this.additive();
        this.expectKw('and', "after the first value of 'between'");
        const high = this.additive();
        left = { type: 'between', expr: left, low, high, start: left.start, end: high.end };
      } else if (this.isKw('in')) {
        this.advance();
        const tests = this.inTests();
        left = { type: 'in', expr: left, tests, start: left.start, end: tests[tests.length - 1].end };
      } else if (this.isKw('instance')) {
        this.advance();
        this.expectKw('of', "after 'instance'");
        const of = this.typeNode();
        left = { type: 'instanceOf', expr: left, of, start: left.start, end: this.tok.start };
      } else return left;
    }
  }

  private inTests(): Node[] {
    if (this.isOp('(')) {
      const save = this.tok.start;
      try {
        this.advance();
        const tests = this.unaryTestList();
        if (this.eatOp(')')) return tests;
      } catch (e) {
        if (!(e instanceof FeelSyntaxError)) throw e;
      }
      this.reset(save);
    }
    return [this.unaryTest(true)];
  }

  private additive(): Node {
    let left = this.multiplicative();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.advance().text as BinaryOp;
      const right = this.multiplicative();
      left = { type: 'binary', op, left, right, start: left.start, end: right.end };
    }
    return left;
  }

  private multiplicative(): Node {
    let left = this.exponent();
    while (this.isOp('*') || this.isOp('/')) {
      const op = this.advance().text as BinaryOp;
      const right = this.exponent();
      left = { type: 'binary', op, left, right, start: left.start, end: right.end };
    }
    return left;
  }

  private exponent(): Node {
    let left = this.unary();
    while (this.isOp('**')) {
      this.advance();
      const right = this.unary();
      left = { type: 'binary', op: '**', left, right, start: left.start, end: right.end };
    }
    return left;
  }

  private unary(): Node {
    if (this.isOp('-')) {
      const t = this.advance();
      if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
      try {
        const expr = this.unary();
        return { type: 'neg', expr, start: t.start, end: expr.end };
      } finally {
        this.depth--;
      }
    }
    return this.postfix();
  }

  private postfix(): Node {
    const noFilter = this.noFilter;
    this.noFilter = false;
    let node = this.primary();
    for (;;) {
      if (this.isOp('.')) {
        this.advance();
        const m = this.matchKnown();
        let name: string;
        let end: number;
        if (m) {
          name = m.name;
          end = m.end;
          this.reset(m.end);
        } else if (this.tok.type === 'name') {
          name = this.tok.text;
          end = this.tok.end;
          this.advance();
        } else return this.fail(`A name is expected after '.', but found ${this.describe()}`);
        node = { type: 'path', expr: node, name, start: node.start, end };
      } else if (this.isOp('[') && !noFilter) {
        this.advance();
        const filter = this.expression();
        const end = this.tok.end;
        this.expectOp(']', 'to close the filter');
        node = { type: 'filter', expr: node, filter, start: node.start, end };
      } else if (this.isOp('(')) {
        node = this.call(node);
      } else break;
    }
    this.noFilter = noFilter;
    return node;
  }

  private call(fn: Node): Node {
    this.advance(); // (
    const args: Node[] = [];
    let names: string[] | undefined;
    if (!this.isOp(')')) {
      for (;;) {
        const named = this.namedArgument();
        if (named !== undefined) {
          if (!names) {
            if (args.length) this.fail('Do not mix arguments with a name and arguments without a name');
            names = [];
          }
          names.push(named);
        } else if (names) this.fail('Do not mix arguments with a name and arguments without a name');
        args.push(this.expression());
        if (!this.eatOp(',')) break;
      }
    }
    const end = this.tok.end;
    this.expectOp(')', 'to close the argument list');
    return { type: 'call', fn, args, ...(names ? { names } : {}), start: fn.start, end };
  }

  /** Reads `name :` in front of an argument, if it is there. */
  private namedArgument(): string | undefined {
    if (this.tok.type !== 'name') return undefined;
    const save = this.tok.start;
    const words: string[] = [];
    while (this.tok.type === 'name') words.push(this.advance().text);
    if (this.isOp(':') && words.length) {
      this.advance();
      return words.join(' ');
    }
    this.reset(save);
    return undefined;
  }

  /** Reads a new name (it may have spaces) up to one of the stop tokens. */
  private newName(stop: (p: Parser) => boolean, what: string): string {
    if (this.tok.type === 'str') return String(this.advance().value);
    const words: string[] = [];
    const start = this.tok.start;
    let end = start;
    while (!this.atEnd() && !stop(this)) {
      if (this.tok.type !== 'name' && this.tok.type !== 'num' && !(this.tok.type === 'op' && ['+', '-', '*', '/', '.'].includes(this.tok.text)))
        this.fail(`${this.describe()} is not allowed in ${what}`);
      end = this.tok.end;
      words.push(this.advance().text);
    }
    if (!words.length) this.fail(`${what[0].toUpperCase()}${what.slice(1)} is expected here, but found ${this.describe()}`);
    return normalizeName(this.src.slice(start, end));
  }

  private primary(): Node {
    const t = this.tok;
    switch (t.type) {
      case 'eof':
        return this.fail('A value is expected here, but the text ends');
      case 'num':
        this.advance();
        return { type: 'num', value: t.value as number | FeelDecimal, start: t.start, end: t.end };
      case 'str':
        this.advance();
        return { type: 'str', value: t.value as string, start: t.start, end: t.end };
      case 'temporal':
        this.advance();
        return { type: 'temporal', value: t.value as string, start: t.start, end: t.end };
      case 'name': {
        const m = this.matchKnown();
        if (m) {
          this.reset(m.end);
          return { type: 'name', name: m.name, start: t.start, end: m.end };
        }
        switch (t.text) {
          case 'true':
          case 'false':
            this.advance();
            return { type: 'bool', value: t.text === 'true', start: t.start, end: t.end };
          case 'null':
            this.advance();
            return { type: 'null', start: t.start, end: t.end };
          case 'if':
            return this.ifExpr();
          case 'for':
            return this.forExpr();
          case 'some':
          case 'every':
            return this.quantified();
          case 'function':
            return this.functionLiteral();
          case 'then':
          case 'else':
          case 'in':
          case 'return':
          case 'satisfies':
          case 'and':
          case 'or':
          case 'between':
          case 'instance':
          case 'of':
          case 'external':
            return this.fail(`A value is expected here, but found the keyword '${t.text}'`);
        }
        this.advance();
        return { type: 'name', name: t.text, start: t.start, end: t.end };
      }
    }
    // operators
    switch (t.text) {
      case '(': {
        this.advance();
        const first = this.expression();
        if (this.isOp('..')) return this.rangeRest(t.start, first, false);
        this.expectOp(')', "to close '('");
        return first;
      }
      case '[': {
        this.advance();
        if (this.isOp(']')) {
          const end = this.advance().end;
          return { type: 'list', items: [], start: t.start, end };
        }
        const first = this.expression();
        if (this.isOp('..')) return this.rangeRest(t.start, first, true);
        const items = [first];
        while (this.eatOp(',')) items.push(this.expression());
        const end = this.tok.end;
        this.expectOp(']', 'to close the list');
        return { type: 'list', items, start: t.start, end };
      }
      case ']': {
        this.advance();
        const first = this.expression();
        if (!this.isOp('..')) this.fail(`'..' is expected in the range, but found ${this.describe()}`);
        return this.rangeRest(t.start, first, false);
      }
      case '{':
        return this.contextLiteral();
      case '=':
      case '!=':
      case '<':
      case '<=':
      case '>':
      case '>=': {
        // A comparison without a left side is a range value, for example `< 5`.
        this.advance();
        const expr = this.additive();
        return { type: 'unaryCmp', op: t.text as CompareOp, expr, start: t.start, end: expr.end };
      }
    }
    return this.fail(`A value is expected here, but found ${this.describe()}`);
  }

  private rangeRest(start: number, low: Node, lowInclusive: boolean): Node {
    this.advance(); // ..
    this.noFilter = true;
    const high = this.additive();
    this.noFilter = false;
    const t = this.tok;
    let highInclusive: boolean;
    if (this.isOp(']')) highInclusive = true;
    else if (this.isOp(')') || this.isOp('[')) highInclusive = false;
    else return this.fail(`']' or ')' is expected to close the range, but found ${this.describe()}`);
    this.advance();
    return { type: 'range', low, high, lowInclusive, highInclusive, start, end: t.end };
  }

  private contextLiteral(): Node {
    const start = this.advance().start; // {
    const entries: { key: string; value: Node }[] = [];
    const added: string[] = [];
    try {
      if (!this.isOp('}')) {
        for (;;) {
          const key = this.newName((p) => p.isOp(':'), 'a context key');
          this.expectOp(':', 'after the context key');
          const value = this.expression();
          entries.push({ key, value });
          // Later entries can use earlier entries.
          if (this.addName(key)) added.push(key);
          if (!this.eatOp(',')) break;
        }
      }
      const end = this.tok.end;
      this.expectOp('}', 'to close the context');
      return { type: 'context', entries, start, end };
    } finally {
      for (const n of added) this.removeName(n);
    }
  }

  private ifExpr(): Node {
    const start = this.advance().start;
    const cond = this.expression();
    this.expectKw('then', "after the condition of 'if'");
    const then = this.expression();
    this.expectKw('else', "('if' always needs an 'else' part)");
    const els = this.expression();
    return { type: 'if', cond, then, else: els, start, end: els.end };
  }

  private iterators(): Iterator[] {
    const list: Iterator[] = [];
    const added: string[] = [];
    try {
      for (;;) {
        const name = this.newName((p) => p.isKw('in'), 'a variable name');
        this.expectKw('in', 'after the variable name');
        const first = this.expression();
        const it: Iterator = { name, in: first };
        if (this.eatOp('..')) it.to = this.expression();
        list.push(it);
        if (this.addName(name)) added.push(name);
        if (!this.eatOp(',')) break;
      }
    } finally {
      for (const n of added) this.removeName(n);
    }
    return list;
  }

  private forExpr(): Node {
    const start = this.advance().start;
    const iterators = this.iterators();
    this.expectKw('return', "after the list of 'for'");
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: 'for', iterators, body, start, end: body.end };
  }

  private quantified(): Node {
    const t = this.advance();
    const iterators = this.iterators();
    this.expectKw('satisfies', `after the list of '${t.text}'`);
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: 'quantified', every: t.text === 'every', iterators, body, start: t.start, end: body.end };
  }

  private functionLiteral(): Node {
    const start = this.advance().start;
    this.expectOp('(', "after 'function'");
    const params: { name: string; type?: TypeNode }[] = [];
    if (!this.isOp(')')) {
      for (;;) {
        const name = this.newName((p) => p.isOp(':') || p.isOp(',') || p.isOp(')'), 'a parameter name');
        const param: { name: string; type?: TypeNode } = { name };
        if (this.eatOp(':')) param.type = this.typeNode();
        params.push(param);
        if (!this.eatOp(',')) break;
      }
    }
    this.expectOp(')', 'to close the parameter list');
    const external = this.eatKw('external');
    const body = this.withNames(params.map((p) => p.name), () => this.expression());
    return { type: 'function', params, body, external, start, end: body.end };
  }

  private typeNode(): TypeNode {
    const m = this.matchKnown();
    if (m) {
      this.reset(m.end);
      return { kind: 'named', name: m.name };
    }
    if (this.tok.type !== 'name') this.fail(`A type name is expected here, but found ${this.describe()}`);
    const name = this.advance().text;
    if (this.isOp('<') && (name === 'list' || name === 'range' || name === 'context' || name === 'function')) {
      this.advance();
      if (name === 'list' || name === 'range') {
        const of = this.typeNode();
        this.expectOp('>', `to close ${name}<`);
        return { kind: name, of };
      }
      if (name === 'context') {
        const fields: { name: string; type: TypeNode }[] = [];
        for (;;) {
          const field = this.newName((p) => p.isOp(':'), 'a field name');
          this.expectOp(':', 'after the field name');
          fields.push({ name: field, type: this.typeNode() });
          if (!this.eatOp(',')) break;
        }
        this.expectOp('>', 'to close context<');
        return { kind: 'context', fields };
      }
      const params: TypeNode[] = [];
      if (!this.isOp('>')) {
        for (;;) {
          params.push(this.typeNode());
          if (!this.eatOp(',')) break;
        }
      }
      this.expectOp('>', 'to close function<');
      this.expectOp('->', 'after the parameter types');
      return { kind: 'function', params, result: this.typeNode() };
    }
    let full = name;
    while (this.isOp('.')) {
      this.advance();
      if (this.tok.type !== 'name') this.fail(`A type name is expected after '.', but found ${this.describe()}`);
      full += '.' + this.advance().text;
    }
    return { kind: 'named', name: full };
  }
}

export function parseExpression(src: string, options?: ParseOptions): Node {
  return new Parser(src, options).parseExpression();
}

export function parseUnaryTests(src: string, options?: ParseOptions): Node {
  return new Parser(src, options).parseUnaryTests();
}

export { KEYWORDS };
