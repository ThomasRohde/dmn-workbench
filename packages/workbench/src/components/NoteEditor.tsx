/**
 * A note in Focus: a Markdown editor, and the formatted text as the Map shows it. You can see the editor, the
 * formatted text, or both side by side. The text goes to the model after a short pause.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { EditorView } from '@codemirror/view';
import type { DmnModel, TextAnnotation } from '../engine';
import { update, openFocus } from '../store';
import { attachedTo, setNoteText, KIND_LABEL } from '../model-ops';
import { growNote } from '../diagram';
import { isMarkdown, noteTitle, MARKDOWN } from '../markdown';
import { createNoteEditor, runNoteCommand, type NoteCommand } from '../note-editor';
import { proposalFrom } from '../assistant';
import { Markdown } from './Markdown';
import { KindGlyph } from './icons';
import { HelpLink } from '../help/nav';

type Mode = 'write' | 'both' | 'read';
const MODES: { value: Mode; label: string; title: string }[] = [
  { value: 'write', label: 'Write', title: 'Show the editor only' },
  { value: 'both', label: 'Side by side', title: 'Show the editor and the formatted text' },
  { value: 'read', label: 'Read', title: 'Show the formatted text only' },
];
const TOOLS: ({ command: NoteCommand; label: string; title: string; cls?: string } | null)[] = [
  { command: 'bold', label: 'B', title: 'Bold (Ctrl B)', cls: 'b' },
  { command: 'italic', label: 'I', title: 'Italic (Ctrl I)', cls: 'i' },
  { command: 'heading', label: 'H', title: 'Heading' },
  null,
  { command: 'bullets', label: '• List', title: 'List with dots' },
  { command: 'numbers', label: '1. List', title: 'List with numbers' },
  { command: 'quote', label: '“ Quote', title: 'Quote' },
  null,
  { command: 'link', label: 'Link', title: 'Link (Ctrl K)' },
  { command: 'code', label: '</>', title: 'Code (Ctrl E)', cls: 'mono' },
];
const savedMode = (): Mode => { try { const m = localStorage.getItem('dmnwb.noteMode'); return m === 'write' || m === 'read' ? m : 'both'; } catch { return 'both'; } };

interface Props {
  model: DmnModel;
  note: TextAnnotation;
  /** The note as a proposal has it, or the note of a model that is not the open one. */
  readOnly: boolean;
  proposed: boolean;
  removed: boolean;
  narrow: boolean;
}

export function NoteFocus({ model, note, readOnly, proposed, removed, narrow }: Props) {
  const [mode, setModeState] = useState<Mode>(savedMode);
  const setMode = (m: Mode) => { setModeState(m); try { localStorage.setItem('dmnwb.noteMode', m); } catch { /* private mode */ } };
  const shown: Mode = readOnly ? 'read' : mode;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  /** The text as it is in the editor now. The formatted text follows it at once. */
  const [draft, setDraft] = useState(note.text);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const external = useRef(false);
  const id = note.id;

  useLayoutEffect(() => {
    setDraft(note.text);
    if (shown === 'read' || !host.current) return;
    // bound to this note: a late save must not go to the next one
    const flush = () => {
      clearTimeout(timer.current);
      if (pending.current === null) return;
      const text = pending.current;
      pending.current = null;
      update('Edit the note', m => { const err = setNoteText(m, id, text); if (err) return err; growNote(m, id, text); return null; }, { key: `note:${id}` });
    };
    const v = createNoteEditor({
      parent: host.current, doc: note.text,
      onChange: text => { if (external.current) return; setDraft(text); pending.current = text; clearTimeout(timer.current); timer.current = setTimeout(flush, 350); },
    });
    view.current = v;
    v.contentDOM.addEventListener('blur', flush);
    return () => { flush(); v.contentDOM.removeEventListener('blur', flush); v.destroy(); view.current = null; };
  }, [id, shown === 'read']);

  // the model changed from outside (undo, a proposal that was accepted): show the new text
  useEffect(() => {
    const v = view.current;
    if (pending.current !== null) return;
    setDraft(note.text);
    if (!v) return;
    const now = v.state.doc.toString(), text = note.text.replace(/\r\n?/g, '\n');
    if (now !== text) { external.current = true; try { v.dispatch({ changes: { from: 0, to: now.length, insert: text } }); } finally { external.current = false; } }
  }, [note.text]);

  const about = attachedTo(model, id);
  const plain = !isMarkdown(note);
  // a plain note is shown as plain text, as the Map shows it, until a change in the editor makes it Markdown
  const asPlain = plain && draft === note.text;
  return (
    <section class={`focus note-focus${proposed ? ' proposed' : ''}`} aria-label="Focus">
      <div class="focus-main">
        <nav class="crumbs" aria-label="Position in the model">
          <span class="crumb-label">{about.length ? 'A note about' : 'A note. It is not attached to a node.'}</span>
          {about.map(x => <button class={`crumb kind-${x.kind}`} onClick={() => openFocus(x.id, narrow)} title={`Open the ${KIND_LABEL[x.kind].toLowerCase()} "${x.name}"`}>{x.name}</button>)}
        </nav>
        <header class="focus-head">
          <h1 class="title note-title">{noteTitle({ text: draft, textFormat: asPlain ? undefined : MARKDOWN }) || 'Note'}</h1>
          <div class="pills">
            <span class="pill"><KindGlyph kind="textAnnotation" />Note</span>
            {plain && !readOnly && <span class="pill" title="This note is plain text in the file. It is saved as Markdown when you change it here.">Plain text</span>}
            {proposed && <span class="pill prop">Proposal: not in the model yet</span>}
            {removed && <span class="pill prop">The proposal removes this</span>}
          </div>
          {!readOnly && (
            <div class="seg note-mode" role="group" aria-label="What to show">
              {MODES.map(m => <button type="button" aria-pressed={mode === m.value} title={m.title} onClick={() => setMode(m.value)}>{m.label}</button>)}
            </div>
          )}
          <HelpLink section="map-notes" about="notes" />
        </header>
        <div class={`note-work mode-${shown}`}>
          {shown !== 'read' && (
            <div class="note-write">
              <div class="note-tools" role="toolbar" aria-label="Format the text">
                {TOOLS.map(tool => (tool
                  ? <button type="button" class={`btn ghost sm note-tool ${tool.cls ?? ''}`} title={tool.title} aria-label={tool.title} data-note-tool={tool.command}
                      onMouseDown={e => e.preventDefault()} onClick={() => { if (view.current) runNoteCommand(view.current, tool.command); }}>{tool.label}</button>
                  : <span class="note-tool-sep" aria-hidden="true" />))}
              </div>
              <div class="note-editor" ref={host} />
            </div>
          )}
          {shown !== 'write' && (
            <div class="note-read" aria-label="The formatted text">
              {shown === 'both' && <span class="cap">As on the Map</span>}
              {proposed && <span class="cap">{proposalFrom()}</span>}
              {!draft.trim() ? <p class="muted">The note has no text yet.</p> : asPlain ? <p class="note-plain" data-note-plain>{draft}</p> : <Markdown text={draft} links />}
            </div>
          )}
        </div>
        {!readOnly && <p class="muted note-foot">The text is Markdown: <code># heading</code>, <code>**bold**</code>, <code>*italic*</code>, <code>- list</code>, <code>&gt; quote</code>, <code>[words](address)</code>. When the note is too long for its shape on the Map, drag the corner of the note there.</p>}
      </div>
    </section>
  );
}
