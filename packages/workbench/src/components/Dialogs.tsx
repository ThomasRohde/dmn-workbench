/**
 * The small windows of the workbench: Ask Copilot and its answers, the question about unsaved
 * changes, and the sheet with the keyboard shortcuts.
 */
import { chatName } from '../chat-name';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { useStore, setState, sendAsk, toast, type AskEntry, type State } from '../store';
import { presetsFor, contextText, buildPrompt, type Preset } from '../ask';
import { findNode, KIND_LABEL } from '../model-ops';
import { IconClose, IconAssistant } from './icons';
import { TextFileButton } from './TextFile';
import { AskSource, CopilotSetting } from '../copilot/CopilotUI';
import { hasChat } from '../assistant';
import { openHelp } from '../help/nav';
import { clipboard } from '../windows';

/** Keep the Tab key inside a dialog, and give the focus back to where it was when the dialog closes. */
export function useDialogFocus() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // the window of the dialog: the page, or the window of a view that was moved out
    const doc = ref.current?.ownerDocument ?? document;
    const before = doc.activeElement as HTMLElement | null;
    const box = ref.current;
    if (!box) return;
    const items = () => [...box.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null);
    if (!box.contains(doc.activeElement)) (box.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = items();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    box.addEventListener('keydown', onKey);
    return () => {
      box.removeEventListener('keydown', onKey);
      // This can run a moment after the dialog went away. When the next window has the focus by then, it keeps it.
      const now = doc.activeElement;
      if (before && doc.contains(before) && (!now || now === doc.body || box.contains(now))) before.focus?.();
    };
  }, []);
  return ref;
}

export function Dialog({ label, cls, onClose, children }: { label: string; cls?: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useDialogFocus();
  return (
    <div class="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`dialog ${cls ?? ''}`} role="dialog" aria-modal="true" aria-label={label} ref={ref} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Ask Copilot

function aboutLine(s: State): string {
  const ctx = s.ask ?? {};
  const el = s.model ? findNode(s.model, ctx.elementId === undefined ? s.selectedId : ctx.elementId) : undefined;
  const c = s.tests.cases[ctx.caseIndex ?? s.caseIndex];
  const parts: string[] = [];
  if (el && el.kind !== 'textAnnotation') parts.push(`${KIND_LABEL[el.kind].toLowerCase()} “${el.name}”`);
  if (c) parts.push(`test case “${c.name}”`);
  return parts.length ? `${chatName} gets the ${parts.join(' and the ')} as context.` : s.model ? `${chatName} gets the open model as context.` : `No model is open. ${chatName} can build one.`;
}

export function AskDialog() {
  const s = useStore();
  const ctx = s.ask!;
  const presets = useMemo(() => presetsFor(s, ctx), [s.model, s.selectedId, s.caseIndex, s.results, s.issues, ctx]);
  const FREE: Preset = { id: 'free', label: 'Something else', hint: 'Write your own request.', request: '' };
  const first = presets.find(p => p.id === ctx.preset) ?? (ctx.preset ? undefined : presets[0]) ?? presets[0] ?? FREE;
  const [picked, setPicked] = useState<string>(first.id);
  const [text, setText] = useState(first.request);
  const [pasted, setPasted] = useState('');
  const [sending, setSending] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const preset = [...presets, FREE].find(p => p.id === picked) ?? FREE;
  const connected = s.info?.copilot === true;
  const close = () => setState({ ask: null });
  const pick = (p: Preset) => { setPicked(p.id); setText(p.request); };
  const canSend = text.trim().length > 0 && (!preset.paste || preset.paste.optional || pasted.trim().length > 0) && !sending;
  const send = async () => {
    if (!canSend) return;
    setSending(true);
    await sendAsk(preset.id === 'free' ? text.trim().split('\n')[0].slice(0, 80) : preset.label, text, ctx, preset.paste ? pasted : '');
  };
  return (
    <Dialog label={`Ask ${chatName}`} cls="ask-dialog" onClose={close}>
      <header class="dialog-head">
        <IconAssistant /><h2>Ask {chatName}</h2>
        <span class="grow" />
        <button class="btn ghost sm icon" aria-label="Close" title="Close (Esc)" onClick={close}><IconClose /></button>
      </header>
      <div class="dialog-body" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); } }}>
        <div class="ask-presets" role="radiogroup" aria-label="Ready-made requests">
          {[...presets, FREE].map(p => (
            <button key={p.id} role="radio" aria-checked={picked === p.id} class={`ask-preset${picked === p.id ? ' on' : ''}`} data-preset={p.id} onClick={() => pick(p)}>
              <b>{p.label}</b><span>{p.hint}</span>
            </button>
          ))}
        </div>
        <div class="field">
          <label for="ask-text">Your request</label>
          <textarea id="ask-text" class="input" rows={4} data-autofocus value={text} placeholder={`Say what you want ${chatName} to do, in your own words.`} onInput={e => setText((e.target as HTMLTextAreaElement).value)} />
        </div>
        {preset.paste && (
          <div class="field">
            <label for="ask-paste">{preset.paste.label}</label>
            <textarea id="ask-paste" class="input" rows={7} value={pasted} placeholder={preset.paste.placeholder} onInput={e => setPasted((e.target as HTMLTextAreaElement).value)} />
            <TextFileButton onText={setPasted} />
          </div>
        )}
        <div class="ask-context">
          <span class="muted small">{aboutLine(s)} Changes come back as a proposal that you accept or reject.</span>
          <button class="link small" aria-expanded={showContext} onClick={() => setShowContext(!showContext)}>{showContext ? `Hide the text for ${chatName}` : `Show the text for ${chatName}`}</button>
        </div>
        {showContext && <pre class="ask-pre" tabIndex={0} aria-label={`The text that goes to ${chatName}`}>{buildPrompt(s, text || '(your request)', ctx, preset.paste ? pasted : '')}</pre>}
        {!connected && <p class="banner warn inline" role="status"><b>Not connected to {chatName}.</b> This is the workbench on its own (the dev server). You can make the request and see its text, but it is not sent.</p>}
      </div>
      <footer class="dialog-foot">
        <CopilotSetting />
        <span class="muted small">Ctrl Enter sends.</span>
        <button class="btn" onClick={close}>Cancel</button>
        <button class="btn primary" disabled={!canSend} onClick={send}>{sending ? 'Sending' : connected ? `Send to ${chatName}` : 'Make the request'}</button>
      </footer>
    </Dialog>
  );
}

/** Show an answer as text with a little structure: paragraphs, lists, `code` and **strong** words. */
function AnswerText({ text }: { text: string }) {
  const inline = (line: string) => line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map(part => (part.startsWith('`') && part.length > 2 ? <code>{part.slice(1, -1)}</code> : part.startsWith('**') && part.length > 4 ? <b>{part.slice(2, -2)}</b> : part));
  const blocks: ComponentChildren[] = [];
  let list: string[] = [], para: string[] = [], code: string[] | null = null;
  const flush = () => {
    if (list.length) { blocks.push(<ul>{list.map(i => <li>{inline(i)}</li>)}</ul>); list = []; }
    if (para.length) { blocks.push(<p>{inline(para.join(' '))}</p>); para = []; }
  };
  for (const raw of text.split('\n')) {
    if (raw.trim().startsWith('```')) { if (code) { blocks.push(<pre class="ask-pre">{code.join('\n')}</pre>); code = null; } else { flush(); code = []; } continue; }
    if (code) { code.push(raw); continue; }
    const line = raw.trim();
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const head = /^#{1,4}\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (head) { flush(); blocks.push(<p><b>{inline(head[1])}</b></p>); }
    else if (item) { if (para.length) flush(); list.push(item[1]); }
    else { if (list.length) flush(); para.push(line); }
  }
  if (code) blocks.push(<pre class="ask-pre">{code.join('\n')}</pre>);
  flush();
  return <div class="answer-text">{blocks}</div>;
}

function AnswerBody({ a, s }: { a: AskEntry; s: State }) {
  const copy = () => clipboard()?.writeText(a.prompt).then(() => toast('The text is on the clipboard.'), () => toast('The clipboard cannot be used here. Select the text and copy it.', 'error'));
  if (a.status === 'waiting') return <p class="answer-wait" role="status"><span class="spinner" aria-hidden="true" />{chatName} is working on this. The answer shows here. A change shows as a proposal at the top of the canvas. You can go on with your work.</p>;
  if (a.status === 'error') return <p class="expect-fail" role="alert"><b>{chatName} could not answer.</b> {a.text}</p>;
  if (a.status === 'chat') return <p role="status"><b>The answer is in the chat.</b> {chatName} gave no text to show here, or it is still working. Look at the {chatName} chat next to this canvas.{s.proposal ? ` A proposal from ${chatName} is waiting at the top of the canvas.` : ''}</p>;
  if (a.status === 'offline') {
    return (
      <>
        <p class="banner warn inline" role="status"><b>Not connected to {chatName}.</b> The request was not sent. This is the text that {chatName} would get. You can copy it into a chat.</p>
        <pre class="ask-pre" tabIndex={0}>{a.prompt}</pre>
        <div class="row"><button class="btn sm" onClick={copy}>Copy the text</button></div>
      </>
    );
  }
  return (
    <>
      <AnswerText text={a.text} />
      {s.proposal && <p class="muted small">A proposal from {chatName} is waiting at the top of the canvas.</p>}
    </>
  );
}

/** The answers from Copilot, in a panel at the side that does not block the work. */
export function AnswerPanel() {
  const s = useStore();
  const [index, setIndex] = useState<number | null>(null);
  const list = s.asks;
  useEffect(() => { setIndex(null); }, [list.length]);
  if (!list.length) return null;
  const a = list[Math.min(index ?? list.length - 1, list.length - 1)];
  const statusText = { waiting: 'Working', answered: 'Answer', chat: 'See the chat', error: 'Error', offline: 'Not sent' }[a.status];
  return (
    <aside class="answer" aria-label={chatName} data-status={a.status} onKeyDown={e => { if (e.key === 'Escape') setState({ answerOpen: false }); }}>
      <header class="answer-head">
        <IconAssistant /><h2>{chatName}</h2><span class={`pill ${a.status === 'answered' ? 'ok' : a.status === 'error' ? 'bad' : ''}`}>{statusText}</span>
        <span class="grow" />
        <button class="btn ghost sm icon" aria-label={`Close the ${chatName} panel`} title="Close (Esc)" onClick={() => setState({ answerOpen: false })}><IconClose /></button>
      </header>
      <div class="answer-body">
        <p class="answer-title">{a.title}</p>
        <AnswerBody a={a} s={s} />
        <AskSource a={a} />
      </div>
      {list.length > 1 && (
        <footer class="answer-foot">
          <label class="select-wrap"><span>Earlier requests</span>
            <select value={String(Math.min(index ?? list.length - 1, list.length - 1))} onChange={e => setIndex(Number((e.target as HTMLSelectElement).value))}>
              {list.map((x, i) => <option value={String(i)}>{new Date(x.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {x.title}</option>)}
            </select>
          </label>
        </footer>
      )}
    </aside>
  );
}

// ------------------------------------------------------------------ confirm

export function ConfirmDialog() {
  const s = useStore();
  const c = s.confirm!;
  const close = () => setState({ confirm: null });
  return (
    <Dialog label={c.title} cls="confirm" onClose={close}>
      <div class="dialog-body">
        <h2>{c.title}</h2>
        <p>{c.text}</p>
      </div>
      <footer class="dialog-foot">
        <span class="grow" />
        {[...c.actions].reverse().map(a => (
          <button class={`btn ${a.kind === 'primary' ? 'primary' : a.kind === 'danger' ? 'danger-text' : ''}`} data-autofocus={a.kind === 'primary' ? '' : undefined} onClick={() => { close(); a.run?.(); }}>{a.label}</button>
        ))}
      </footer>
    </Dialog>
  );
}

// ------------------------------------------------------------------ keyboard shortcuts

/** The one list of the keyboard shortcuts: this sheet and the Help view both show it. */
const SHORTCUTS: { title: string; keys: [string, string][] }[] = [
  { title: 'Everywhere', keys: [['Ctrl|K', 'Go to a decision, a type, a test case, a model or a command'], ['Ctrl|I', `Ask ${chatName}`], ['Shift|F10', `Open the menu of a node, a line, a rule, an expression or a test case, with its ${chatName} actions`], ['Ctrl|S', 'Save the model, the tests and the wizard sidecar'], ['Ctrl|Z', 'Undo'], ['Ctrl|Y', 'Redo'], ['Alt|1|2|3|4|5', 'Show Map, Focus, Split, Wizard or Help alone (one view at a time)'], ['Alt|6', 'Show the views as tiles'], ['?', 'Show this sheet'], ['Esc', 'Close a window or a menu']] },
  { title: 'Go to', keys: [['↑|↓', 'Move in the list'], ['Enter', 'Open the item'], ['Tab', 'Show the next kind of item'], ['Shift|Tab', 'Show the kind before']] },
  { title: 'Map', keys: [['Tab', 'Go to the next node or line'], ['Enter', 'Open the node in Focus'], ['F2', 'Rename the node'], ['Arrow keys', 'Move the selected nodes (Shift: larger steps)'], ['Shift click', 'Add a node to the selection'], ['Shift drag', 'Select the nodes in a box'], ['Ctrl|A', 'Select all nodes'], ['Del', 'Delete the selected nodes or line'], ['Double-click a line', 'Add a bend. Double-click a bend to remove it.']] },
  { title: 'Decision table', keys: [['Arrow keys', 'Move from cell to cell'], ['Enter or F2', 'Edit the cell. Typing starts the edit too.'], ['Tab', 'Save the cell and go to the next one'], ['Esc', 'Stop the edit without a change'], ['Ctrl|Enter', 'Add a rule below (with Shift: above)'], ['Ctrl|D', 'Copy the rule'], ['Alt|↑|↓', 'Move the rule'], ['Alt|←|→', 'Move the column'], ['Alt|Del', 'Delete the rule'], ['Ctrl|C, X, V', 'Copy, cut and paste a cell'], ['Home, End', 'First and last cell of the rule'], ['↑ or ← at the top left', 'Go to the hit policy in the corner. Enter opens its menu.'], ['Alt|M', 'Split a merged cell, or merge the cells again'], ['Page Up, Page Down', 'First and last rule']] },
  { title: 'FEEL editor', keys: [['Ctrl|Space', 'Show the names and functions you can use'], ['Tab or Enter', 'Take the suggestion'], ['Esc', 'Close the list, then leave the editor']] },
  { title: 'Wizard sidecar', keys: [['Ctrl|Space', 'Show the keys and the names from the model that fit at the cursor'], ['Tab or Enter', 'Take the suggestion'], ['Tab', 'Indent the line (Shift Tab: less)'], ['Esc', 'Close the list, then leave the editor'], ['Ctrl|Z', 'Undo, also for a rename that changed the sidecar']] },
  { title: 'Divider between two panes', keys: [['Drag', 'Give one pane more room'], ['Double-click or Enter', 'Take the normal size back'], ['Arrow keys', 'Move the divider (Shift: larger steps)'], ['Home, End', 'Move the divider as far as it goes']] },
  { title: 'Test cases', keys: [['↑|↓', 'Select a case'], ['Enter', 'Edit the case'], ['Del', 'Delete the case']] },
];
/** The shortcuts of this host. A host where the page cannot send requests has no request key. */
export const shortcuts = (): typeof SHORTCUTS => (hasChat() ? SHORTCUTS : SHORTCUTS.map(group => ({ ...group, keys: group.keys.filter(([key]) => key !== 'Ctrl|I').map(([key, text]): [string, string] => [key, text.replace(`, with its ${chatName} actions`, '')]) })));

export function HelpSheet() {
  const close = () => setState({ help: false });
  return (
    <Dialog label="Keyboard shortcuts" cls="help" onClose={close}>
      <header class="dialog-head">
        <h2>Keyboard shortcuts</h2>
        <span class="grow" />
        <button class="btn ghost sm icon" data-autofocus aria-label="Close" title="Close (Esc)" onClick={close}><IconClose /></button>
      </header>
      <div class="dialog-body help-body">
        {shortcuts().map(group => (
          <section>
            <h3>{group.title}</h3>
            <dl class="keys">{group.keys.map(([k, what]) => <><dt>{/click|drag/i.test(k) ? <span class="key-text">{k}</span> : k.split(/(\|| or |, )/).map(part => (part === '|' ? ' ' : / or |, /.test(part) || !part ? part : <kbd>{part}</kbd>))}</dt><dd>{what}</dd></>)}</dl>
          </section>
        ))}
      </div>
      <footer class="dialog-foot"><span class="muted small">On a Mac, use Cmd where this sheet says Ctrl.</span><span class="grow" /><button class="btn" data-open-help onClick={() => { close(); openHelp('shortcuts'); }}>Open the help</button><button class="btn primary" onClick={close}>Done</button></footer>
    </Dialog>
  );
}
export { contextText };
