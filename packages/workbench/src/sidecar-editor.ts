/**
 * The YAML editor for the wizard sidecar: one CodeMirror 6 setup with colour, problems at their
 * line and column, completion and help on hover. The text lives in the store, and undo and redo
 * are the undo and redo of the workbench (so a rename in the model and an edit here are one
 * history). This file knows nothing about the sidecar format: it gets functions for that.
 */
import { EditorView, keymap, lineNumbers, drawSelection, highlightActiveLine, highlightActiveLineGutter, hoverTooltip, tooltips, Decoration, type DecorationSet } from '@codemirror/view';
import { Annotation, EditorState, Prec, StateEffect, StateField, type Extension } from '@codemirror/state';
import { syntaxHighlighting, indentOnInput, indentUnit, bracketMatching } from '@codemirror/language';
import { defaultKeymap, indentLess, insertNewlineAndIndent } from '@codemirror/commands';
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, acceptCompletion, closeCompletion, completionStatus, startCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { setDiagnostics, lintGutter, type Diagnostic } from '@codemirror/lint';
import { yaml } from '@codemirror/lang-yaml';
import { tags as t, tagHighlighter } from '@lezer/highlight';
import type { Suggestions, KeyHelp } from './wizard/complete';

export interface EditorProblem { severity: 'error' | 'warning'; message: string; line?: number; column?: number }
export interface RefMark { line: number; column: number; /** Mark the value after the key, not the key. */ value?: boolean }

export interface SidecarEditorOptions {
  parent: HTMLElement;
  doc: string;
  readOnly?: boolean;
  onChange(text: string): void;
  /** The cursor moved (also by typing). `replaced`: the text was set from outside (`setDoc`), so the cursor is not where the user put it. */
  onCursor?(pos: number, replaced: boolean): void;
  /** A right click in the text, at `pos`. True when the caller opened its own menu. Shift and a right click give the menu of the browser. */
  onContextMenu?(pos: number, event: MouseEvent): boolean;
  suggest(text: string, pos: number): Suggestions | null;
  help(text: string, pos: number): KeyHelp | null;
  onUndo(): void;
  onRedo(): void;
}
export interface SidecarEditor {
  view: EditorView;
  /** Put a text from outside into the editor (undo, a rename, a proposal). The cursor goes to the change. */
  setDoc(text: string): void;
  setProblems(problems: EditorProblem[]): void;
  /** The names that are links to the model: they show in bold. */
  setRefs(marks: RefMark[]): void;
  /** Show a place and put the cursor there (1-based line and column). */
  jump(line: number, column?: number): void;
  /**
   * Mark lines (1-based, both included) for the parts picked in the preview, and scroll the first one
   * into view when `scroll` is true. The cursor and the focus stay where they are. An empty list removes the marks.
   */
  markLines(ranges: { from: number; to: number }[], scroll?: boolean): void;
  destroy(): void;
}

const yamlClasses = tagHighlighter([
  { tag: t.definition(t.propertyName), class: 'tok-key' },
  { tag: [t.string, t.special(t.string)], class: 'tok-string' },
  { tag: t.lineComment, class: 'tok-comment' },
  { tag: [t.separator, t.squareBracket, t.brace, t.punctuation], class: 'tok-operator' },
  { tag: [t.keyword, t.meta, t.labelName, t.typeName], class: 'tok-atom' },
]);

const external = Annotation.define<boolean>();
const setRefMarks = StateEffect.define<DecorationSet>();
const refField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const e of tr.effects) if (e.is(setRefMarks)) return e.value;
    return marks.map(tr.changes);
  },
  provide: f => EditorView.decorations.from(f),
});
const refMark = Decoration.mark({ class: 'sc-ref', attributes: { title: 'A name from the model' } });
const setLineMarks = StateEffect.define<DecorationSet>();
const lineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const e of tr.effects) if (e.is(setLineMarks)) return e.value;
    return marks.map(tr.changes);
  },
  provide: f => EditorView.decorations.from(f),
});
const pickedLine = Decoration.line({ class: 'sc-picked' });

/** The end of the key or value that starts at `from` on its line. */
function tokenEnd(line: string, from: number): number {
  const rest = line.slice(from);
  const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^:#,{}\[\]\n]+?)(?=\s*(?::(?:\s|$)|[,}\]]|$|\s#))/.exec(rest);
  return from + Math.max(1, (m ? m[1] : rest.trimEnd()).length);
}

export function createSidecarEditor(opts: SidecarEditorOptions): SidecarEditor {
  const source = (ctx: CompletionContext): CompletionResult | null => {
    const found = opts.suggest(ctx.state.doc.toString(), ctx.pos);
    if (!found) return null;
    // without typed text, open the list only when it is asked for or the line is at a key
    if (!ctx.explicit && ctx.pos === found.from && !/[:\s,{[-]$/.test(ctx.state.sliceDoc(Math.max(0, ctx.pos - 1), ctx.pos))) return null;
    return {
      from: found.from,
      validFor: /^[^:\n,{}\[\]]*$/,
      options: found.options.map((o, i) => ({
        label: o.label, detail: o.detail, info: o.info, type: o.kind === 'key' ? 'property' : o.kind === 'name' ? 'variable' : 'constant',
        boost: (o.kind === 'name' ? 20 : 0) - i * 0.01,
        apply: (view: EditorView, _c: unknown, from: number, to: number) => {
          // a value that is replaced goes away up to the end of its token
          const line = view.state.doc.lineAt(to);
          const tail = line.text.slice(to - line.from);
          const rest = /^[^\s:#,{}\[\]]*/.exec(tail)?.[0] ?? '';
          view.dispatch({ changes: { from, to: to + rest.length, insert: o.insert }, selection: { anchor: from + o.insert.length }, userEvent: 'input.complete' });
          // after "key: " the values of that key are the next thing to pick
          if (/:\s$|\[$/.test(o.insert)) setTimeout(() => startCompletion(view), 0);
        },
      })),
    };
  };
  const hover = hoverTooltip((view, pos) => {
    const help = opts.help(view.state.doc.toString(), pos);
    if (!help) return null;
    const line = view.state.doc.lineAt(pos);
    if (!line.text.trim() || pos === line.to && pos !== line.from && /\s/.test(line.text.slice(-1))) return null;
    return {
      pos, above: true,
      create() {
        const dom = document.createElement('div');
        dom.className = 'sc-hover';
        const head = document.createElement('b');
        head.textContent = help.path;
        const body = document.createElement('p');
        body.textContent = help.doc;
        dom.append(head, body);
        for (const extra of [help.values ? `Values: ${help.values.join(', ')}` : '', help.ref ?? '', help.required ? 'Needed in guided mode.' : '']) {
          if (!extra) continue;
          const p = document.createElement('p');
          p.className = 'sc-hover-more';
          p.textContent = extra;
          dom.append(p);
        }
        return { dom };
      },
    };
  }, { hoverTime: 350 });

  const extensions: Extension[] = [
    opts.readOnly ? EditorState.transactionFilter.of(tr => tr.docChanged && !tr.annotation(external) ? [] : tr) : Prec.highest(keymap.of([
      { key: 'Mod-z', run: () => { opts.onUndo(); return true; }, preventDefault: true },
      { key: 'Mod-y', run: () => { opts.onRedo(); return true; }, preventDefault: true },
      { key: 'Mod-Shift-z', run: () => { opts.onRedo(); return true; }, preventDefault: true },
      { key: 'Tab', run: v => (completionStatus(v.state) === 'active' && acceptCompletion(v)) || (v.dispatch(v.state.replaceSelection('  ')), true) },
      { key: 'Shift-Tab', run: indentLess },
      { key: 'Enter', run: v => acceptCompletion(v) || insertNewlineAndIndent(v) },
      { key: 'Escape', run: v => closeCompletion(v) || (v.contentDOM.blur(), true) },
    ])),
    lineNumbers(),
    lintGutter(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    drawSelection(),
    bracketMatching(),
    closeBrackets(),
    indentOnInput(),
    indentUnit.of('  '),
    EditorState.tabSize.of(2),
    yaml(),
    syntaxHighlighting(yamlClasses),
    refField,
    lineField,
    autocompletion({ override: [source], activateOnTyping: true, icons: false, defaultKeymap: true, maxRenderedOptions: 60 }),
    hover,
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...defaultKeymap]),
    tooltips({ parent: opts.parent.ownerDocument.body }),
    EditorView.lineWrapping,
    EditorState.readOnly.of(!!opts.readOnly),
    EditorView.editable.of(!opts.readOnly),
    EditorView.contentAttributes.of({ 'aria-label': 'Wizard sidecar, YAML', ...(opts.readOnly && { 'aria-readonly': 'true', tabindex: '0' }), spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    EditorView.domEventHandlers({
      contextmenu(event, view) {
        if (event.shiftKey || !opts.onContextMenu) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos === null || !opts.onContextMenu(pos, event)) return false;
        event.preventDefault();
        return true;
      },
    }),
    EditorView.updateListener.of(u => {
      const replaced = u.docChanged && u.transactions.some(tr => tr.annotation(external));
      if (u.docChanged && !replaced) opts.onChange(u.state.doc.toString());
      if (u.selectionSet || u.docChanged || u.focusChanged) opts.onCursor?.(u.state.selection.main.head, replaced);
    }),
  ];
  const view = new EditorView({ parent: opts.parent, state: EditorState.create({ doc: opts.doc, extensions }) });

  const place = (line: number, column = 1) => {
    const doc = view.state.doc;
    const l = doc.line(Math.max(1, Math.min(line, doc.lines)));
    return { line: l, pos: Math.min(l.to, l.from + Math.max(0, column - 1)) };
  };
  return {
    view,
    setDoc(text) {
      const now = view.state.doc.toString();
      if (now === text) return;
      let start = 0;
      const max = Math.min(now.length, text.length);
      while (start < max && now.charCodeAt(start) === text.charCodeAt(start)) start++;
      let endNow = now.length, endNew = text.length;
      while (endNow > start && endNew > start && now.charCodeAt(endNow - 1) === text.charCodeAt(endNew - 1)) { endNow--; endNew--; }
      view.dispatch({ changes: { from: start, to: endNow, insert: text.slice(start, endNew) }, selection: { anchor: endNew }, annotations: external.of(true), scrollIntoView: view.hasFocus });
    },
    setProblems(problems) {
      const doc = view.state.doc;
      const diagnostics: Diagnostic[] = problems.map(p => {
        if (!p.line) return { from: 0, to: Math.min(doc.length, doc.line(1).to), severity: p.severity, message: p.message };
        const { line, pos } = place(p.line, p.column);
        const to = Math.min(line.to, line.from + tokenEnd(line.text, pos - line.from));
        return { from: pos, to: Math.max(to, Math.min(pos + 1, line.to)), severity: p.severity, message: p.message };
      }).sort((a, b) => a.from - b.from);
      view.dispatch(setDiagnostics(view.state, diagnostics));
    },
    setRefs(marks) {
      const doc = view.state.doc;
      const ranges: { from: number; to: number }[] = [];
      for (const m of marks) {
        if (m.line < 1 || m.line > doc.lines) continue;
        const line = doc.line(m.line);
        let from = Math.min(line.length, m.column - 1);
        if (m.value) {
          const colon = /:\s+/.exec(line.text.slice(tokenEnd(line.text, from)));
          if (!colon) continue;
          from = tokenEnd(line.text, from) + colon.index + colon[0].length;
        }
        const to = tokenEnd(line.text, from);
        if (to > from && !/^[{[]/.test(line.text.slice(from))) ranges.push({ from: line.from + from, to: line.from + to });
      }
      ranges.sort((a, b) => a.from - b.from);
      view.dispatch({ effects: setRefMarks.of(Decoration.set(ranges.filter((r, i) => i === 0 || r.from >= ranges[i - 1].to).map(r => refMark.range(r.from, r.to)))) });
    },
    jump(line, column) {
      const { pos } = place(line, column);
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
      view.focus();
    },
    markLines(ranges, scroll = false) {
      const doc = view.state.doc;
      const starts = new Set<number>();
      for (const r of ranges) for (let n = Math.max(1, r.from); n <= Math.min(r.to, doc.lines); n++) starts.add(doc.line(n).from);
      const set = Decoration.set([...starts].sort((a, b) => a - b).map(at => pickedLine.range(at)));
      const first = ranges.length && ranges[0].from <= doc.lines ? doc.line(Math.max(1, ranges[0].from)).from : null;
      view.dispatch({ effects: [setLineMarks.of(set), ...(scroll && first !== null ? [EditorView.scrollIntoView(first, { y: 'nearest', yMargin: 48 })] : [])] });
    },
    destroy() { view.destroy(); },
  };
}
