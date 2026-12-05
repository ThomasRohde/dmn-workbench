/**
 * The Markdown editor for a note: one CodeMirror 6 setup with the colours of Markdown, undo and redo, and the
 * commands of the small toolbar (bold, italic, heading, lists, quote, link, code).
 */
import { EditorView, keymap, lineNumbers, drawSelection, highlightActiveLine, highlightActiveLineGutter, placeholder } from '@codemirror/view';
import { EditorState, EditorSelection, Prec, type Extension } from '@codemirror/state';
import { syntaxHighlighting } from '@codemirror/language';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { tags as t, tagHighlighter } from '@lezer/highlight';

const classes = tagHighlighter([
  { tag: t.heading, class: 'tok-md-heading' },
  { tag: t.strong, class: 'tok-md-strong' },
  { tag: t.emphasis, class: 'tok-md-em' },
  { tag: t.strikethrough, class: 'tok-md-del' },
  { tag: t.link, class: 'tok-md-link' },
  { tag: t.url, class: 'tok-md-url' },
  { tag: t.monospace, class: 'tok-md-code' },
  { tag: t.quote, class: 'tok-md-quote' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], class: 'tok-md-mark' },
]);

export type NoteCommand = 'bold' | 'italic' | 'heading' | 'bullets' | 'numbers' | 'quote' | 'link' | 'code';

/** Put a mark on both sides of each selected text, or take it away when it is there already. */
function wrap(view: EditorView, mark: string, empty: string): boolean {
  const { state } = view;
  view.dispatch(state.changeByRange(range => {
    const n = mark.length;
    const before = state.sliceDoc(Math.max(0, range.from - n), range.from), after = state.sliceDoc(range.to, range.to + n);
    // a longer run of the same character is another mark: ** is not * twice
    const lone = (at: number, dir: -1 | 1) => mark.length > 1 || state.sliceDoc(dir < 0 ? at - 1 : at, dir < 0 ? at : at + 1) !== mark;
    if (before === mark && after === mark && lone(range.from - n, -1) && lone(range.to + n, 1)) {
      return { changes: [{ from: range.from - n, to: range.from }, { from: range.to, to: range.to + n }], range: EditorSelection.range(range.from - n, range.to - n) };
    }
    const text = state.sliceDoc(range.from, range.to);
    if (text.length >= 2 * n && text.startsWith(mark) && text.endsWith(mark)) {
      return { changes: { from: range.from, to: range.to, insert: text.slice(n, -n) }, range: EditorSelection.range(range.from, range.to - 2 * n) };
    }
    const body = text || empty;
    return { changes: { from: range.from, to: range.to, insert: mark + body + mark }, range: EditorSelection.range(range.from + n, range.from + n + body.length) };
  }), { scrollIntoView: true, userEvent: 'input' });
  return true;
}

/** Put a mark at the start of each selected line, or take it away when every line has it. */
function prefix(view: EditorView, kind: 'heading' | 'bullets' | 'numbers' | 'quote'): boolean {
  const { state } = view;
  const has: Record<typeof kind, RegExp> = { heading: /^#{1,6}[ \t]+/, bullets: /^[ \t]*[-*+][ \t]+/, numbers: /^[ \t]*\d{1,9}[.)][ \t]+/, quote: /^[ \t]*>[ \t]?/ };
  const other = /^(#{1,6}[ \t]+|[ \t]*[-*+][ \t]+|[ \t]*\d{1,9}[.)][ \t]+)/;
  const lines: { from: number; text: string }[] = [];
  for (const range of state.selection.ranges) {
    for (let pos = range.from; ;) {
      const line = state.doc.lineAt(pos);
      if (!lines.some(l => l.from === line.from)) lines.push({ from: line.from, text: line.text });
      if (line.to >= range.to) break;
      pos = line.to + 1;
    }
  }
  const all = lines.every(l => has[kind].test(l.text));
  let n = 0;
  const changes = lines.map(l => {
    const old = (kind === 'quote' ? has.quote : other).exec(l.text)?.[0] ?? '';
    const lead = /^[ \t]*/.exec(l.text)![0];
    const mark = kind === 'heading' ? '### ' : kind === 'bullets' ? `${lead}- ` : kind === 'numbers' ? `${lead}${++n}. ` : '> ';
    return all ? { from: l.from, to: l.from + has[kind].exec(l.text)![0].length, insert: kind === 'heading' || kind === 'quote' ? '' : lead } : { from: l.from, to: l.from + old.length, insert: mark };
  });
  view.dispatch({ changes, scrollIntoView: true, userEvent: 'input' });
  return true;
}

function link(view: EditorView): boolean {
  const { state } = view;
  const range = state.selection.main;
  const text = state.sliceDoc(range.from, range.to);
  // a selected address becomes the address of the link; other text becomes its words
  const isUrl = /^(https?:\/\/|mailto:)\S+$/i.test(text);
  const words = isUrl ? 'text' : text || 'text', url = isUrl ? text : 'https://';
  const insert = `[${words}](${url})`;
  const at = isUrl ? range.from + 1 : range.from + words.length + 3;
  view.dispatch({ changes: { from: range.from, to: range.to, insert }, selection: EditorSelection.range(at, at + (isUrl ? words.length : url.length)), scrollIntoView: true, userEvent: 'input' });
  return true;
}

export function runNoteCommand(view: EditorView, command: NoteCommand): boolean {
  if (view.state.readOnly) return false;
  const done = command === 'bold' ? wrap(view, '**', 'bold text')
    : command === 'italic' ? wrap(view, '*', 'italic text')
    : command === 'code' ? wrap(view, '`', 'code')
    : command === 'link' ? link(view)
    : prefix(view, command);
  view.focus();
  return done;
}

export interface NoteEditorOptions {
  parent: HTMLElement;
  doc: string;
  readOnly?: boolean;
  onChange(text: string): void;
}

export function createNoteEditor(opts: NoteEditorOptions): EditorView {
  const run = (command: NoteCommand) => (view: EditorView) => runNoteCommand(view, command);
  const extensions: Extension[] = [
    Prec.highest(keymap.of([
      { key: 'Mod-b', run: run('bold'), preventDefault: true },
      { key: 'Mod-i', run: run('italic'), preventDefault: true },
      { key: 'Mod-k', run: run('link'), preventDefault: true },
      { key: 'Mod-e', run: run('code'), preventDefault: true },
      { key: 'Tab', run: indentMore },
      { key: 'Shift-Tab', run: indentLess },
      { key: 'Escape', run: v => (v.contentDOM.blur(), true) },
    ])),
    history(),
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    drawSelection(),
    markdown(),
    syntaxHighlighting(classes),
    keymap.of([...historyKeymap, ...defaultKeymap]),
    placeholder('Write the note. Markdown works: # heading, **bold**, - list.'),
    EditorView.lineWrapping,
    EditorState.readOnly.of(!!opts.readOnly),
    EditorView.contentAttributes.of({ 'aria-label': 'The text of the note, Markdown', spellcheck: 'true' }),
    EditorView.updateListener.of(u => { if (u.docChanged) opts.onChange(u.state.doc.toString()); }),
  ];
  const doc = opts.doc.replace(/\r\n?/g, '\n');
  return new EditorView({ parent: opts.parent, state: EditorState.create({ doc, extensions, selection: { anchor: doc.length } }) });
}
