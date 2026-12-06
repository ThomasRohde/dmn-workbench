/**
 * Full-size FEEL editor for a literal expression: colour, completion for the names in scope,
 * and errors from the engine while you type. The text goes to the model after a short pause.
 */
import { chatName } from '../chat-name';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { EditorView } from '@codemirror/view';
import { checkFeel } from '../engine';
import { checkAgain, createFeelEditor } from '../feel-editor';
import { scopeNamesOnly, type ScopeName } from '../model-ops';
import { CopilotButton } from '../copilot/CopilotUI';
import type { Target } from '../copilot/actions';
import { isMenuKey, openMenu } from '../copilot/ui';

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
  /** Show the Copilot actions for this expression: the element it belongs to, and where the expression is in its logic. */
  copilot?: { elementId: string; where: string; entry?: string; path?: string };
  /** No type warnings here: the test of a boxed filter, where a name can be a field of the item. */
  untyped?: boolean;
  /** Changes when the type of a name of the scope can have changed: the editor then checks its text again. */
  typesKey?: string;
}

export function LiteralEditor({ editorKey, text, scope, readOnly, valueOf, onChange, compact, label, placeholder, copilot, untyped, typesKey }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const live = useRef({ scope, valueOf, onChange, text });
  live.current = { scope, valueOf, onChange, text };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const external = useRef(false);
  /** What a Copilot action is about: the text as it is in the editor now, the selected part, and the first error. */
  const copilotTarget = (): Target[] => {
    if (!copilot) return [];
    const v = view.current;
    const now = v ? v.state.doc.toString() : text;
    const sel = v?.state.selection.main;
    const selection = v && sel && !sel.empty ? v.state.sliceDoc(sel.from, sel.to) : undefined;
    let issue: string | undefined;
    try { issue = now.trim() ? checkFeel(now, { mode: 'expression', names: scopeNamesOnly(live.current.scope) }).find(i => i.severity === 'error')?.message : undefined; } catch { /* no check, no error text */ }
    return [{ place: 'feel', elementId: copilot.elementId, issue, feel: { text: now, selection, where: copilot.where, entry: copilot.entry, path: copilot.path } }];
  };
  const targetRef = useRef(copilotTarget); targetRef.current = copilotTarget;

  useLayoutEffect(() => {
    const commit = onChange; // bound to this element: a late flush must not go to the next one
    const flush = () => { clearTimeout(timer.current); if (pending.current !== null) { const t = pending.current; pending.current = null; commit(t); } };
    const v = createFeelEditor({
      parent: host.current!, doc: text, mode: 'expression', multiline: true, gutter: !compact, ariaLabel: label ?? 'FEEL expression',
      scope: () => live.current.scope, valueOf: p => live.current.valueOf?.(p),
      lint: t => checkFeel(t, { mode: 'expression', names: scopeNamesOnly(live.current.scope) }),
      types: untyped ? false : undefined,
      placeholder: placeholder ?? (compact ? 'FEEL' : 'Type a FEEL expression. Ctrl Space shows the names you can use.'),
      onChange: t => { if (readOnly || external.current) return; pending.current = t; clearTimeout(timer.current); timer.current = setTimeout(flush, 350); },
    });
    view.current = v;
    const blur = () => flush();
    v.contentDOM.addEventListener('blur', blur);
    // the menu key and Shift F10 open the Copilot actions for this expression
    const menuKey = (e: KeyboardEvent) => { if (!isMenuKey(e) || readOnly) return; const at = v.coordsAtPos(v.state.selection.main.head); flush(); if (openMenu(at ? { x: at.left, y: at.bottom + 4 } : host.current!, { label: `${chatName} actions for this expression`, targets: targetRef.current(), returnTo: v.contentDOM })) { e.preventDefault(); e.stopPropagation(); } };
    v.contentDOM.addEventListener('keydown', menuKey, true);
    if (readOnly) v.contentDOM.setAttribute('contenteditable', 'false');
    return () => { flush(); v.contentDOM.removeEventListener('blur', blur); v.contentDOM.removeEventListener('keydown', menuKey, true); v.destroy(); view.current = null; };
  }, [editorKey, readOnly]);

  // another box changed the type of a name: the warning lines of this text can be other ones now
  useEffect(() => { if (view.current) checkAgain(view.current); }, [typesKey]);

  // the model changed from outside (undo, a proposal, a rename): show the new text
  useEffect(() => {
    const v = view.current;
    if (!v || pending.current !== null) return;
    const now = v.state.doc.toString();
    if (now !== text) { external.current = true; try { v.dispatch({ changes: { from: 0, to: now.length, insert: text } }); } finally { external.current = false; } }
  }, [text]);

  return (
    <div class={`feel-editor${compact ? ' compact' : ''}${readOnly ? ' read-only' : ''}`} ref={host}>
      {copilot && !readOnly && <CopilotButton cls="btn ghost sm" targets={() => copilotTarget()} about={`${copilot.where}`} title={`${chatName} actions for this expression, or for the part that you selected (Shift F10)`} />}
    </div>
  );
}
