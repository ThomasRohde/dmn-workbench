/**
 * Full-size FEEL editor for a literal expression: colour, completion for the names in scope,
 * and errors from the engine while you type. The text goes to the model after a short pause.
 */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { EditorView } from '@codemirror/view';
import { checkFeel } from '../engine';
import { createFeelEditor } from '../feel-editor';
import { scopeNamesOnly, type ScopeName } from '../model-ops';

interface Props {
  /** Changes when another element or another version of the scope needs a new editor. */
  editorKey: string;
  text: string;
  scope: ScopeName[];
  readOnly?: boolean;
  valueOf?: (path: string[]) => string | undefined;
  onChange: (text: string) => void;
  /** A small editor without line numbers, for one part of a boxed expression. */
  compact?: boolean;
  label?: string;
  placeholder?: string;
}

export function LiteralEditor({ editorKey, text, scope, readOnly, valueOf, onChange, compact, label, placeholder }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const live = useRef({ scope, valueOf, onChange, text });
  live.current = { scope, valueOf, onChange, text };
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pending = useRef<string | null>(null);
  const external = useRef(false);

  useLayoutEffect(() => {
    const commit = onChange; // bound to this element: a late flush must not go to the next one
    const flush = () => { clearTimeout(timer.current); if (pending.current !== null) { const t = pending.current; pending.current = null; commit(t); } };
    const v = createFeelEditor({
      parent: host.current!, doc: text, mode: 'expression', multiline: true, gutter: !compact, ariaLabel: label ?? 'FEEL expression',
      scope: () => live.current.scope, valueOf: p => live.current.valueOf?.(p),
      lint: t => checkFeel(t, { mode: 'expression', names: scopeNamesOnly(live.current.scope) }),
      placeholder: placeholder ?? (compact ? 'FEEL' : 'Type a FEEL expression. Ctrl Space shows the names you can use.'),
      onChange: t => { if (readOnly || external.current) return; pending.current = t; clearTimeout(timer.current); timer.current = setTimeout(flush, 350); },
    });
    view.current = v;
    const blur = () => flush();
    v.contentDOM.addEventListener('blur', blur);
    if (readOnly) v.contentDOM.setAttribute('contenteditable', 'false');
    return () => { flush(); v.contentDOM.removeEventListener('blur', blur); v.destroy(); view.current = null; };
  }, [editorKey, readOnly]);

  // the model changed from outside (undo, a proposal, a rename): show the new text
  useEffect(() => {
    const v = view.current;
    if (!v || pending.current !== null) return;
    const now = v.state.doc.toString();
    if (now !== text) { external.current = true; try { v.dispatch({ changes: { from: 0, to: now.length, insert: text } }); } finally { external.current = false; } }
  }, [text]);

  return <div class={`feel-editor${compact ? ' compact' : ''}${readOnly ? ' read-only' : ''}`} ref={host} />;
}
