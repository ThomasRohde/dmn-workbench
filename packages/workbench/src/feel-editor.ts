/**
 * FEEL as code: one CodeMirror 6 setup for table cells and for full expressions.
 * lezer-feel gives the grammar (colour and structure only). Errors and results come from the engine.
 */
import { EditorView, keymap, lineNumbers, drawSelection, highlightActiveLine, hoverTooltip, placeholder as placeholderExt, tooltips } from '@codemirror/view';
import { EditorState, Prec, StateEffect, type Extension } from '@codemirror/state';
import { LRLanguage, LanguageSupport, syntaxHighlighting, bracketMatching } from '@codemirror/language';
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands';
import {
  autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, acceptCompletion, closeCompletion, completionStatus,
  type CompletionContext, type CompletionResult, type Completion,
} from '@codemirror/autocomplete';
import { linter, type Diagnostic } from '@codemirror/lint';
import { tags as t, tagHighlighter, highlightTree } from '@lezer/highlight';
import { parser, trackVariables } from 'lezer-feel';
import { BUILTIN_NAMES, feelTypes, type Issue, type TextTypes } from './engine';
import { rangeBracketFix } from './range-brackets';
import type { ScopeName } from './model-ops';

export type FeelMode = 'expression' | 'unaryTests';

/** Token classes. The colours are in styles.css (.tok-*), shared by the editor and by read-only cells. */
const feelClasses = tagHighlighter([
  { tag: [t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.keyword], class: 'tok-keyword' },
  { tag: [t.string, t.special(t.string)], class: 'tok-string' },
  { tag: t.number, class: 'tok-number' },
  { tag: [t.bool, t.null], class: 'tok-atom' },
  { tag: [t.lineComment, t.blockComment], class: 'tok-comment' },
  { tag: t.function(t.special(t.variableName)), class: 'tok-function' },
  { tag: t.function(t.propertyName), class: 'tok-property' },
  { tag: [t.variableName, t.special(t.variableName)], class: 'tok-name' },
  { tag: t.typeName, class: 'tok-type' },
  { tag: [t.compareOperator, t.arithmeticOperator, t.punctuation], class: 'tok-operator' },
]);

function configured(mode: FeelMode, names: string[]) {
  const context: Record<string, unknown> = {};
  for (const n of names) context[n] = {};
  try {
    return parser.configure({ top: mode === 'unaryTests' ? 'UnaryTests' : 'Expression', contextTracker: trackVariables(context) });
  } catch {
    return parser;
  }
}

export interface Piece { text: string; cls?: string }
/** Colour a FEEL text without an editor (for the cells of a table that are not in edit mode). */
const pieceCache = new Map<string, Piece[]>();
export function highlightFeel(text: string, mode: FeelMode, names: string[] = []): Piece[] {
  if (!text) return [];
  // a table shows the same few texts in many cells and on every repaint: parse each text once
  const key = mode + '\u0001' + names.join('\u0002') + '\u0001' + text;
  const cached = pieceCache.get(key);
  if (cached) return cached;
  const pieces = highlightNow(text, mode, names);
  if (pieceCache.size > 4000) pieceCache.clear();
  pieceCache.set(key, pieces);
  return pieces;
}
function highlightNow(text: string, mode: FeelMode, names: string[]): Piece[] {
  const pieces: Piece[] = [];
  let pos = 0;
  try {
    const tree = configured(mode, names).parse(text);
    highlightTree(tree, feelClasses, (from, to, cls) => {
      if (from > pos) pieces.push({ text: text.slice(pos, from) });
      pieces.push({ text: text.slice(from, to), cls });
      pos = to;
    });
  } catch { /* fall through to plain text */ }
  if (pos < text.length) pieces.push({ text: text.slice(pos) });
  return pieces;
}

const BUILTINS: [string, string][] = [
  ['abs', 'n'], ['ceiling', 'n'], ['floor', 'n'], ['decimal', 'n, scale'], ['round half up', 'n, scale'], ['modulo', 'dividend, divisor'], ['sqrt', 'number'],
  ['min', 'list'], ['max', 'list'], ['sum', 'list'], ['mean', 'list'], ['count', 'list'], ['all', 'list'], ['any', 'list'],
  ['append', 'list, item'], ['list contains', 'list, element'], ['distinct values', 'list'], ['flatten', 'list'], ['sort', 'list, precedes'], ['string join', 'list, delimiter'],
  ['substring', 'string, start position, length'], ['string length', 'string'], ['upper case', 'string'], ['lower case', 'string'], ['contains', 'string, match'],
  ['starts with', 'string, match'], ['ends with', 'string, match'], ['matches', 'input, pattern'], ['replace', 'input, pattern, replacement'], ['split', 'string, delimiter'],
  ['string', 'from'], ['number', 'from'], ['date', 'from'], ['time', 'from'], ['date and time', 'from'], ['duration', 'from'], ['years and months duration', 'from, to'],
  ['now', ''], ['today', ''], ['day of week', 'date'], ['month of year', 'date'], ['not', 'negand'], ['is defined', 'value'], ['get value', 'context, key'],
];
let builtinCache: [string, string][] | null = null;
/** Our list has the parameter hints; the engine list says which functions really exist. */
function allBuiltins(): [string, string][] {
  if (builtinCache) return builtinCache;
  const known = new Map(BUILTINS);
  let names: string[] = [];
  try { names = [...BUILTIN_NAMES]; } catch { /* older engine */ }
  builtinCache = names.length ? names.map(n => [n, known.get(n) ?? '…'] as [string, string]) : BUILTINS;
  return builtinCache;
}
const KEYWORDS = ['if', 'then', 'else', 'for', 'in', 'return', 'some', 'every', 'satisfies', 'between', 'and', 'or', 'true', 'false', 'null', 'instance of'];

export interface FeelEditorOptions {
  parent: HTMLElement;
  doc: string;
  mode: FeelMode;
  /** true: a full editor with line numbers. false: one line in a table cell. */
  multiline: boolean;
  /** Line numbers. Default: as `multiline`. */
  gutter?: boolean;
  scope: () => ScopeName[];
  /** Values of the selected test case by path, shown next to completions. */
  valueOf?: (path: string[]) => string | undefined;
  /** Literal values that fit this cell, for example the permitted values of the column type. */
  literals?: () => string[];
  lint: (text: string) => Issue[];
  /**
   * The static types: a warning line where the types surely do not fit, the type on hover, and the fields after a dot.
   * `inputText`: for unary tests, the FEEL text of the value that is tested. `false`: no types here (in the test
   * of a boxed filter a name can be a field of the item, so the names of the scope say nothing).
   */
  types?: false | { inputText?: () => string | undefined };
  onChange?: (text: string) => void;
  onCommit?: (text: string, how: 'enter' | 'tab' | 'shift-tab' | 'blur') => void;
  onCancel?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  selectAll?: boolean;
}

function applyName(label: string, insert = label, cursorBack = 0) {
  return (view: EditorView, _c: Completion, _from: number, to: number) => {
    const before = view.state.sliceDoc(Math.max(0, to - label.length), to).toLowerCase();
    let k = 0;
    for (let n = Math.min(label.length, before.length); n > 0; n--) {
      if (before.endsWith(label.slice(0, n).toLowerCase())) {
        const start = to - n;
        const prev = start > 0 ? view.state.sliceDoc(start - 1, start) : '';
        if (!/[\w]/.test(prev)) { k = n; break; }
      }
    }
    const from = to - k;
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length - cursorBack }, userEvent: 'input.complete' });
  };
}

/**
 * After the name of an import and a dot (`rates.`): the elements of that imported model.
 * The scope has them with their qualified names (`rates.Base rate`), so the text before the dot is looked up
 * as the first part of those names.
 */
function qualifiedCompletion(ctx: CompletionContext, scope: ScopeName[], head: string, typed: string): CompletionResult | null {
  const prefixes = new Set<string>();
  for (const s of scope) {
    if (s.kind === 'field' || s.kind === 'parameter' || s.kind === 'entry') continue;
    for (let i = s.name.indexOf('.'); i > 0; i = s.name.indexOf('.', i + 1)) prefixes.add(s.name.slice(0, i));
  }
  const prefix = [...prefixes].sort((a, b) => b.length - a.length).find(p => head.endsWith(p) && !/[\w]/.test(head[head.length - p.length - 1] ?? ''));
  if (!prefix) return null;
  const kids = scope.filter(s => s.kind !== 'field' && s.name.startsWith(prefix + '.'));
  if (!kids.length) return null;
  return {
    from: ctx.pos - typed.length, validFor: /^[\w ]*$/,
    options: kids.map(s => {
      const label = s.name.slice(prefix.length + 1);
      return s.kind === 'function'
        ? { label, type: 'function', detail: `(${(s.params ?? []).join(', ')}) · imported`, apply: applyName(label, label + '()', s.params?.length ? 1 : 0) }
        : { label, type: 'variable', detail: [s.typeRef, 'imported'].filter(Boolean).join(' · '), apply: applyName(label) };
    }),
  };
}

/** The types of a text in this editor, with the names of its scope. */
function textTypes(opts: FeelEditorOptions, text: string, mode: FeelMode = opts.mode): TextTypes | null {
  if (opts.types === false || !text.trim()) return null;
  const names = opts.scope().filter(s => s.kind !== 'field' && !s.name.includes('.'))
    .map(s => (s.kind === 'parameter' || s.kind === 'entry' ? { name: s.name, typeRef: s.typeRef, valueText: s.valueText, itemOf: s.itemOf } : { name: s.name, element: true, typeRef: s.kind === 'function' ? undefined : s.typeRef }));
  try { return feelTypes(text, { mode, names, inputText: mode === 'unaryTests' && opts.types ? opts.types.inputText?.() : undefined }); } catch { return null; }
}

const BEFORE_VALUE = /(^|[^\w])(and|or|then|else|in|return|satisfies|if|not|between)$/;
/**
 * The fields of the value that the text ends with (`Fee(1).` or `Applicant.home address.`), from the static types.
 * The value is the shortest end of the text that is a whole value and has fields.
 */
function fieldsBefore(opts: FeelEditorOptions, head: string): { name: string; type: string }[] {
  const text = head.slice(-300);
  const starts = [...text.matchAll(/(?<![\w.])[\w("[{@]/g)].map(m => m.index!).reverse().slice(0, 40);
  for (const at of starts) {
    const prev = text.slice(0, at).trimEnd();
    // a word, a dot or a closing bracket before it: the value starts further to the left
    if (/[\w.)\]"]$/.test(prev) && !BEFORE_VALUE.test(prev)) continue;
    const t = textTypes(opts, text.slice(at), 'expression');
    if (t?.fields.length) return t.fields;
  }
  return [];
}

function completionSource(opts: FeelEditorOptions) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const scope = opts.scope();
    const before = ctx.state.sliceDoc(Math.max(0, ctx.pos - 300), ctx.pos);
    const dot = /\.\s*([\w]*)$/.exec(before);
    if (dot) {
      const head = before.slice(0, dot.index).trimEnd();
      const owner = scope.filter(s => s.kind !== 'function').sort((a, b) => b.name.length - a.name.length)
        .find(s => head.endsWith(s.name) && !/[\w]/.test(head[head.length - s.name.length - 1] ?? ''));
      const typed = (): CompletionResult | null => {
        const fields = fieldsBefore(opts, head);
        return fields.length ? { from: ctx.pos - dot[1].length, validFor: /^[\w ]*$/, options: fields.map(f => ({ label: f.name, type: 'property', detail: f.type === 'not known' ? '' : f.type })) } : null;
      };
      if (!owner) return qualifiedCompletion(ctx, scope, head, dot[1]) ?? typed();
      const kids = scope.filter(s => s.name.startsWith(owner.name + '.') && !s.name.slice(owner.name.length + 1).includes('.'));
      if (!kids.length) return typed();
      return {
        from: ctx.pos - dot[1].length, validFor: /^\w*$/,
        options: kids.map(s => {
          const value = s.path && opts.valueOf?.(s.path);
          return { label: s.name.slice(owner.name.length + 1), type: 'property', detail: [s.typeRef, value].filter(Boolean).join(' · ') };
        }),
      };
    }
    const word = ctx.matchBefore(/[A-Za-z_][\w]*$/);
    if (!word && !ctx.explicit) return null;
    const options: Completion[] = [];
    for (const lit of opts.literals?.() ?? []) options.push({ label: lit, type: 'constant', detail: 'permitted value', boost: 30 });
    for (const s of scope) {
      if (s.kind === 'field') continue;
      if (s.kind === 'function') {
        options.push({ label: s.name, type: 'function', detail: `(${(s.params ?? []).join(', ')})`, boost: 20, apply: applyName(s.name, s.name + '()', s.params?.length ? 1 : 0) });
      } else {
        const value = s.path && opts.valueOf?.(s.path);
        options.push({ label: s.name, type: 'variable', detail: [s.kind === 'parameter' ? 'parameter' : s.kind === 'entry' ? 'entry above' : s.typeRef, value].filter(Boolean).join(' · '), boost: 25, apply: applyName(s.name) });
      }
    }
    if (opts.mode === 'expression' || word) {
      for (const [name, params] of allBuiltins()) options.push({ label: name, type: 'function', detail: `(${params})`, apply: applyName(name, name + '()', params ? 1 : 0) });
      for (const k of KEYWORDS) options.push({ label: k, type: 'keyword', boost: -10, apply: applyName(k) });
    }
    // names can have spaces ("Loan request"): start the match at the first word of such a name
    let from = word ? word.from : ctx.pos;
    const tailStart = Math.max(0, ctx.pos - 60);
    const tail = ctx.state.sliceDoc(tailStart, ctx.pos);
    for (const m of tail.matchAll(/(?<![\w])[A-Za-z_]/g)) {
      const fragment = tail.slice(m.index).toLowerCase();
      if (fragment.includes(' ') && options.some(o => o.label.toLowerCase().startsWith(fragment))) { from = tailStart + m.index!; break; }
    }
    return { from, options, validFor: /^[\w ]*$/ };
  };
}

function toDiagnostics(text: string, issues: Issue[]): Diagnostic[] {
  return issues.map(i => {
    let from = i.span?.start ?? 0, to = i.span?.end ?? text.length;
    from = Math.max(0, Math.min(from, text.length));
    to = Math.max(from, Math.min(to, text.length));
    if (from === to) { if (to < text.length) to++; else if (from > 0) from--; }
    return { from, to, severity: i.severity === 'warning' ? 'warning' : 'error', message: i.message };
  });
}

export function createFeelEditor(opts: FeelEditorOptions): EditorView {
  const names = opts.scope().filter(s => s.kind !== 'field').map(s => s.name);
  const language = LRLanguage.define({ parser: configured(opts.mode, names), languageData: { commentTokens: { line: '//' }, closeBrackets: { brackets: ['(', '[', '{', '"'] } } });
  const commit = (how: 'enter' | 'tab' | 'shift-tab' | 'blur') => (view: EditorView) => { opts.onCommit?.(view.state.doc.toString(), how); return true; };
  const cellKeys = [
    { key: 'Enter', run: (v: EditorView) => acceptCompletion(v) || commit('enter')(v) },
    { key: 'Tab', run: (v: EditorView) => (completionStatus(v.state) === 'active' && acceptCompletion(v)) || commit('tab')(v) },
    { key: 'Shift-Tab', run: commit('shift-tab') },
    { key: 'Escape', run: (v: EditorView) => closeCompletion(v) || (opts.onCancel?.(), true) },
  ];
  const fullKeys = [
    { key: 'Tab', run: (v: EditorView) => completionStatus(v.state) === 'active' && acceptCompletion(v) },
    { key: 'Escape', run: (v: EditorView) => closeCompletion(v) || (v.contentDOM.blur(), true) },
  ];
  const extensions: Extension[] = [
    Prec.highest(keymap.of(opts.multiline ? fullKeys : cellKeys)),
    history(),
    drawSelection(),
    bracketMatching(),
    // before closeBrackets: a range can close with another bracket than the one that the editor added
    Prec.high(EditorView.inputHandler.of((view, from, to, text) => {
      if (from !== to || text.length !== 1 || view.state.readOnly) return false;
      // the whole text, not only the line: a text or a comment can start on a line above
      const doc = view.state.doc;
      const fix = rangeBracketFix(text, doc.sliceString(0, from), doc.sliceString(from));
      if (!fix) return false;
      view.dispatch({ changes: { from, to: fix.kind === 'replace-next' ? from + 1 : from, insert: text }, selection: { anchor: from + 1 }, userEvent: 'input.type', scrollIntoView: true });
      return true;
    })),
    closeBrackets(),
    new LanguageSupport(language),
    syntaxHighlighting(feelClasses),
    autocompletion({ override: [completionSource(opts)], activateOnTyping: true, icons: false, defaultKeymap: true, maxRenderedOptions: 40 }),
    linter(view => toDiagnostics(view.state.doc.toString(), safeLint(opts, view.state.doc.toString())), { delay: 250, needsRefresh: update => update.transactions.some(tr => tr.effects.some(e => e.is(checkAgainEffect))) }),
    hoverTooltip((view, pos) => {
      const hit = textTypes(opts, view.state.doc.toString())?.at(pos);
      if (!hit || hit.from > pos || hit.to < pos) return null;
      return {
        pos: hit.from, end: hit.to, above: true,
        create() {
          const dom = document.createElement('div');
          dom.className = 'feel-type';
          dom.textContent = hit.type;
          return { dom };
        },
      };
    }, { hoverTime: 400 }),
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...historyKeymap, ...defaultKeymap]),
    // the tooltips go to the page of the editor: that is another page for a view in a window of its own
    tooltips({ parent: opts.parent.ownerDocument.body }),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': opts.ariaLabel ?? 'FEEL expression', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    EditorView.updateListener.of(u => { if (u.docChanged) opts.onChange?.(u.state.doc.toString()); }),
    EditorView.domEventHandlers({ blur: (_e, view) => { if (!opts.multiline) opts.onCommit?.(view.state.doc.toString(), 'blur'); } }),
  ];
  if (opts.multiline && opts.gutter !== false) extensions.push(lineNumbers(), highlightActiveLine());
  // a small editor takes no new line. A text that came with more lines (from the file, or from another kind of
  // logic) can still be changed: only a change that adds a line is refused.
  else extensions.push(EditorState.transactionFilter.of(tr => (tr.docChanged && tr.newDoc.lines > Math.max(1, tr.startState.doc.lines) ? [] : tr)));
  if (opts.placeholder) extensions.push(placeholderExt(opts.placeholder));
  const view = new EditorView({
    parent: opts.parent,
    // The editor counts a line end as one character. Text with CR LF would be longer than the editor's own
    // text, and a cursor at its end would be outside the document (the editor then fails to start).
    state: (() => {
      const doc = opts.doc.replace(/\r\n?/g, '\n');
      return EditorState.create({ doc, extensions, selection: opts.selectAll ? { anchor: 0, head: doc.length } : { anchor: doc.length } });
    })(),
  });
  return view;
}
/** Check the text of an editor again: the types of its names can have changed, and the text itself did not. */
const checkAgainEffect = StateEffect.define<null>();
export function checkAgain(view: EditorView) { view.dispatch({ effects: checkAgainEffect.of(null) }); }
function safeLint(opts: FeelEditorOptions, text: string): Issue[] {
  let issues: Issue[] = [];
  try { issues = opts.lint(text); } catch { return []; }
  // text that cannot be read has no types. `-` is "any value".
  if (issues.some(i => i.severity === 'error') || (opts.mode === 'unaryTests' && text.trim() === '-')) return issues;
  return [...issues, ...(textTypes(opts, text)?.warnings ?? [])];
}
