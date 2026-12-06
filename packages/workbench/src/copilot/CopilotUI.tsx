/**
 * What the user sees of the Copilot actions: the button that opens their menu, the menu itself (also used as the
 * context menu of the Map, the table and the test rail), the request box, and the small parts of the proposal bar
 * and the answer panel. Every place uses these parts, so that Copilot looks and works the same everywhere.
 */
import { chatName } from '../chat-name';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import './copilot.css';
import { useStore, getState, openAsk, pickProposal, testCounts, type AskEntry, type State } from '../store';
import { Dialog } from '../components/Dialogs';
import { IconClose, IconAssistant } from '../components/icons';
import { TextFileButton } from '../components/TextFile';
import { actionById, actionPrompt, actionsFor, actionsForAll, answerNote, labelOf, requestOf, targetLabel, tipOf, type CopilotAction, type Expects, type Target } from './actions';
import { closeDraft, closeMenu, getUi, openMenu, runAction, sendAction, setCopilotHidden, useUi } from './ui';
import { Who } from '../assistant';
import { activeDoc, eachWindow, useWin } from '../windows';

const svg = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
/** "Show the text": lines of text in a frame. */
const IconText = () => <svg {...svg}><rect x="2.5" y="2.5" width="11" height="11" rx="1.5" /><path d="M5 6h6M5 8.500h6M5 11h3.500" /></svg>;
const IconCaret = () => <svg {...svg} width="12" height="12"><path d="m4 6 4 4 4-4" /></svg>;

const PEEK = `Show the text for ${chatName} before it is sent`;
type Targets = Target[] | (() => Target[]);
const list = (t: Targets) => (typeof t === 'function' ? t() : t);

/** One Copilot action in a menu: the action, and a small button that shows the text first. */
export function CopilotItem({ action, target, onDone }: { action: CopilotAction; target: Target; onDone?: () => void }) {
  const label = labelOf(getState(), action, target);
  return (
    <div class="cp-row" role="none">
      <button role="menuitem" class="cp-item" data-action={action.id} title={tipOf(action, target)} onClick={e => { e.stopPropagation(); onDone?.(); runAction(action, target, e.shiftKey); }}>
        <IconAssistant /><span>{label}</span>
      </button>
      <button role="menuitem" class="cp-peek" tabIndex={-1} data-peek={action.id} aria-label={`${PEEK}: ${label}`} title={PEEK + ' (Shift Enter)'} onClick={e => { e.stopPropagation(); onDone?.(); runAction(action, target, true); }}><IconText /></button>
    </div>
  );
}

/**
 * One Copilot action as a button or a link in the page, for a place that has one clear action
 * (a gap, an overlap, a cell with an error, a problem of the wizard).
 */
export function CopilotInline({ actionId, target, variant = 'btn', label }: { actionId: string; target: Target; variant?: 'btn' | 'link' | 'icon'; label?: string }) {
  const { hidden } = useUi();
  const s = getState();
  const action = actionById(actionId);
  if (hidden || !action || !actionsFor(s, target).includes(action)) return null;
  const text = label ?? labelOf(s, action, target);
  return (
    <span class={`cp-inline cp-${variant}`}>
      <button class={variant === 'link' ? 'link cp-go' : variant === 'icon' ? 'btn ghost sm icon cp-go' : 'btn sm cp-go'} data-action={action.id} aria-label={variant === 'icon' ? text : undefined} title={tipOf(action, target)}
        onClick={e => { e.stopPropagation(); runAction(action, target, e.shiftKey); }}>
        <IconAssistant />{variant !== 'icon' && <span>{text}</span>}
      </button>
      {variant !== 'icon' && <button class="cp-peek" data-peek={action.id} aria-label={`${PEEK}: ${text}`} title={PEEK} onClick={e => { e.stopPropagation(); runAction(action, target, true); }}><IconText /></button>}
    </span>
  );
}

/** The button that opens the menu with the Copilot actions for something. It is not shown when there is no action, or when the user hid the Copilot actions. */
export function CopilotButton({ targets, label, cls = 'btn ghost sm', about, title }: { targets: Targets; label?: string; cls?: string; /** For the tooltip and for screen readers: "the case Low score". */ about?: string; title?: string }) {
  const { hidden } = useUi();
  if (hidden) return null;
  const s = getState();
  const now = list(targets);
  if (!actionsForAll(s, now).length) return null;
  const what = about ?? (now[0] ? targetLabel(s, now[0]) : 'this');
  const name = `${chatName} actions for ${what}`;
  return (
    <button class={`${cls}${label ? '' : ' icon'} cp-btn`} aria-haspopup="menu" aria-label={name} title={title ?? `${name}. Each one sends a ready-made request.`}
      onMouseDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); const el = e.currentTarget as HTMLElement; openMenu(el, { label: name, targets: list(targets), returnTo: el }); }}>
      <IconAssistant />{label && <span>{label}</span>}{label && <IconCaret />}
    </button>
  );
}

/** The key that a plain "Ask Copilot" dialog needs for a target. */
function askContextOf(t: Target | undefined) {
  if (!t) return {};
  const wizard = t.place === 'wizard' || t.place === 'wizardProblem' || t.place === 'wizardPart';
  return { ...(t.elementId ? { elementId: t.elementId } : {}), ...(t.caseIndex !== undefined ? { caseIndex: t.caseIndex } : {}), ...(t.issue ? { issue: t.issue } : {}), ...(wizard ? { wizard: true } : {}) };
}

/** How many Copilot actions a menu shows before "More". */
const TOP = 3;

function Menu() {
  const s = useStore();
  const { menu } = useUi();
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const m = menu!;
  // the menu is drawn in the window where the user is: it keeps inside that window and listens there
  const win = useWin();
  const actions = actionsForAll(s, m.targets);
  const top = actions.slice(0, actions.length <= TOP + 1 ? TOP + 1 : TOP), rest = actions.slice(top.length);
  const items = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not(.cp-peek)') ?? [])];

  // keep the menu inside the window, then give the focus to its first entry
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const r = box.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(m.x, win.innerWidth - r.width - 8)), top: Math.max(8, m.y + r.height > win.innerHeight - 8 ? Math.max(8, win.innerHeight - r.height - 8) : m.y) });
  }, [m]);
  // the menu is hidden until it has its place, and a hidden entry cannot take the focus
  useLayoutEffect(() => { if (pos) items()[0]?.focus({ preventScroll: true }); }, [!!pos]);
  useLayoutEffect(() => {
    if (!more) return;
    const box = ref.current!;
    const r = box.getBoundingClientRect();
    if (r.bottom > win.innerHeight - 8) setPos(p => (p ? { ...p, top: Math.max(8, win.innerHeight - r.height - 8) } : p));
    box.querySelector<HTMLButtonElement>('[data-rest] .cp-item')?.focus({ preventScroll: true });
  }, [more]);
  useEffect(() => {
    const away = (e: Event) => {
      // Shift F10 and the menu key also make a 'contextmenu' event (not from the right mouse button): it must not close the menu that the key just opened
      if (e.type === 'contextmenu' && (e as MouseEvent).button !== 2) { e.preventDefault(); e.stopPropagation(); return; }
      if (!ref.current?.contains(e.target as Node)) closeMenu(false);
    };
    const gone = () => closeMenu(false);
    const doc = win.document;
    doc.addEventListener('mousedown', away, true);
    doc.addEventListener('contextmenu', away, true);
    doc.addEventListener('wheel', away, { capture: true, passive: true });
    win.addEventListener('resize', gone);
    win.addEventListener('blur', gone);
    return () => { doc.removeEventListener('mousedown', away, true); doc.removeEventListener('contextmenu', away, true); doc.removeEventListener('wheel', away, true); win.removeEventListener('resize', gone); win.removeEventListener('blur', gone); };
  }, []);

  const onKey = (e: KeyboardEvent) => {
    const all = items();
    const active = win.document.activeElement as HTMLButtonElement | null;
    const onPeek = !!active?.classList.contains('cp-peek');
    const at = all.indexOf((onPeek ? active!.previousElementSibling : active) as HTMLButtonElement);
    const to = e.key === 'ArrowDown' ? (at + 1) % all.length : e.key === 'ArrowUp' ? (at + all.length - 1) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
    if (to >= 0) all[to]?.focus();
    else if (e.key === 'Escape' || e.key === 'Tab') closeMenu();
    else if (e.key === 'ArrowRight' && !onPeek && active?.nextElementSibling?.classList.contains('cp-peek')) (active.nextElementSibling as HTMLElement).focus();
    else if (e.key === 'ArrowLeft' && onPeek) (active!.previousElementSibling as HTMLElement).focus();
    else if (e.key === 'Enter' && e.shiftKey && active?.classList.contains('cp-item')) (active.nextElementSibling as HTMLElement | null)?.click();
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  const about = m.targets[0] ? targetLabel(s, m.targets[0]) : '';
  return (
    <div class="cp-menu" role="menu" aria-label={m.label} ref={ref} style={pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : { left: `${m.x}px`, top: `${m.y}px`, visibility: 'hidden' }} onKeyDown={onKey} onContextMenu={e => e.preventDefault()}>
      {m.title && <div class="cp-menu-title">{m.title}</div>}
      {m.items.map(it => (
        <button key={it.key} role="menuitem" class={`cp-plain${it.danger ? ' danger' : ''}`} data-item={it.key} disabled={it.disabled} title={it.title} onClick={() => { closeMenu(); it.run(); }}>
          {it.icon ?? <span class="cp-noicon" />}<span>{it.label}</span>{it.kbd && <kbd>{it.kbd}</kbd>}
        </button>
      ))}
      {actions.length > 0 && (
        <div class={`cp-section${m.items.length ? ' sep' : ''}`} role="group" aria-label={chatName}>
          <div class="cp-section-head"><IconAssistant /><b>{chatName}</b><span class="cp-about" title={about}>{about}</span></div>
          {top.map(x => <CopilotItem key={x.action.id} action={x.action} target={x.target} />)}
          {rest.length > 0 && !more && <button role="menuitem" class="cp-plain cp-more" aria-expanded="false" onClick={e => { e.stopPropagation(); setMore(true); }}><span class="cp-noicon" /><span>More…</span><small>{rest.length}</small></button>}
          {more && <div data-rest role="none">{rest.map(x => <CopilotItem key={x.action.id} action={x.action} target={x.target} />)}</div>}
          <button role="menuitem" class="cp-plain cp-other" title={`Open Ask ${chatName} and write your own request about this (Ctrl I)`} onClick={() => { closeMenu(false); openAsk(askContextOf(m.targets[0])); }}><span class="cp-noicon" /><span>Ask something else…</span></button>
        </div>
      )}
    </div>
  );
}

const EXPECT_LABEL: Record<Expects, string> = { explanation: 'Explanation', proposal: 'Proposal', choices: 'Proposals to choose from', either: 'Explanation, and a proposal if needed' };

/** The request box of one action: the text that the user types, the request, and the whole text for Copilot. */
function Draft() {
  const s = useStore();
  const d = getUi().draft!;
  const action = actionById(d.actionId)!;
  const [typed, setTyped] = useState('');
  const [request, setRequest] = useState(() => requestOf(s, action, d.target));
  const [show, setShow] = useState(d.peek);
  const [sending, setSending] = useState(false);
  const connected = s.info?.copilot === true;
  const label = labelOf(s, action, d.target);
  // the focus goes to the first field at once, so that the user can type without a wait
  useLayoutEffect(() => { activeDoc().querySelector<HTMLElement>('.cp-dialog [data-autofocus]')?.focus(); }, []);
  const canSend = request.trim().length > 0 && (!action.input || action.input.optional || typed.trim().length > 0) && !sending;
  const send = async () => {
    if (!canSend) return;
    setSending(true);
    closeDraft();
    await sendAction(action, d.target, typed, request);
  };
  return (
    <Dialog label={`${chatName}: ${label}`} cls="ask-dialog cp-dialog" onClose={closeDraft}>
      <header class="dialog-head">
        <IconAssistant /><h2>{label}</h2>
        <span class="grow" />
        <button class="btn ghost sm icon" aria-label="Close" title="Close (Esc)" onClick={closeDraft}><IconClose /></button>
      </header>
      <div class="dialog-body" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); } }}>
        <p class="cp-what"><span class="pill cp-pill">{EXPECT_LABEL[action.expects]}</span><span>About {targetLabel(s, d.target)}. {action.hint}</span></p>
        {action.input && (
          <div class="field">
            <label for="cp-typed">{action.input.label}</label>
            {action.input.long
              ? <textarea id="cp-typed" class="input" rows={7} data-autofocus value={typed} placeholder={action.input.placeholder} onInput={e => setTyped((e.target as HTMLTextAreaElement).value)} />
              : <input id="cp-typed" class="input" data-autofocus value={typed} placeholder={action.input.placeholder} autocomplete="off" onInput={e => setTyped((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />}
            {action.input.long && <TextFileButton onText={setTyped} />}
          </div>
        )}
        <div class="field">
          <label for="cp-request">The request <span class="muted">You can change it.</span></label>
          <textarea id="cp-request" class="input" rows={3} data-autofocus={action.input ? undefined : ''} value={request} onInput={e => setRequest((e.target as HTMLTextAreaElement).value)} />
        </div>
        <div class="ask-context">
          <span class="muted small">{answerNote(action.expects)}</span>
          <button class="link small" aria-expanded={show} onClick={() => setShow(!show)}>{show ? `Hide the text for ${chatName}` : `Show the text for ${chatName}`}</button>
        </div>
        {show && <pre class="ask-pre" tabIndex={0} aria-label={`The text that goes to ${chatName}`}>{actionPrompt(s, action, d.target, typed, 'r…', request || '(your request)')}</pre>}
        {!connected && <p class="banner warn inline" role="status"><b>Not connected to {chatName}.</b> This is the workbench on its own (the dev server). You can make the request and see its text, but it is not sent.</p>}
      </div>
      <footer class="dialog-foot">
        <span class="muted small">Ctrl Enter sends.</span>
        <span class="grow" />
        <button class="btn" onClick={closeDraft}>Cancel</button>
        <button class="btn primary" disabled={!canSend} onClick={send}>{sending ? 'Sending' : connected ? `Send to ${chatName}` : 'Make the request'}</button>
      </footer>
    </Dialog>
  );
}

/** The one place where the menu and the request box are drawn. It sits at the end of the app. */
export function CopilotHost() {
  const { menu, draft } = useUi();
  // Esc closes the menu or the request box also when the focus is not inside it (yet)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (getUi().menu) { e.preventDefault(); closeMenu(); } else if (getUi().draft) { e.preventDefault(); closeDraft(); }
    };
    return eachWindow(win => { win.addEventListener('keydown', onKey); return () => win.removeEventListener('keydown', onKey); });
  }, []);
  return <>{menu && <Menu key={`${menu.x}:${menu.y}:${menu.label}`} />}{draft && <Draft key={draft.actionId + JSON.stringify(draft.target)} />}</>;
}

// ------------------------------------------------------------------ the proposal bar

/** The line of the proposal bar that says which request the proposal answers. */
export function ProposalSource({ s }: { s: State }) {
  const src = s.proposal?.source;
  if (!src) return null;
  return <span class="cp-source" data-source={src.actionId ?? ''}><IconAssistant />Answer to your request: {src.title}</span>;
}

/** When Copilot gave several ways: the choices. The one that is picked shows in the model, and Accept takes that one. */
export function ProposalChoices({ s }: { s: State }) {
  const options = s.proposalOptions;
  if (!s.proposal || options.length < 2 || !options.includes(s.proposal)) return null;
  const at = options.indexOf(s.proposal);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const to = (at + d + options.length) % options.length;
    pickProposal(to);
    setTimeout(() => (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(`[data-choice="${to}"]`)?.focus(), 0);
  };
  return (
    <div class="cp-choices">
      <span class="cp-choices-text">{Who()} gives {options.length} ways. Look at each one, then accept the one you want.</span>
      <div class="cp-choice-row" role="radiogroup" aria-label="The ways of the proposal" onKeyDown={onKey}>
        {options.map((p, i) => {
          const c = testCounts(p.results);
          const errors = p.issues.filter(x => x.severity === 'error').length;
          return (
            <button key={p.id} role="radio" aria-checked={i === at} tabIndex={i === at ? 0 : -1} class={`cp-choice${i === at ? ' on' : ''}`} data-choice={i} title={p.description || p.title} onClick={() => pickProposal(i)}>
              <b><span class="cp-choice-n">{i + 1}</span>{p.title}</b>
              <span>{p.changes.length} {p.changes.length === 1 ? 'change' : 'changes'} · tests: {c.passed} passed{c.failed ? <>, <span class="bad-text">{c.failed} failed</span></> : ''}{errors ? <>, <span class="bad-text">{errors} {errors === 1 ? 'error' : 'errors'}</span></> : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the answer panel and the setting

/** In the answer panel: what the request was about, what comes back, and the text that went to Copilot. */
export function AskSource({ a }: { a: AskEntry }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [a.id]);
  if (!a.about && a.status === 'offline') return null;
  return (
    <div class="cp-ask-source">
      {a.about && <p class="muted small" data-about><IconAssistant />About {a.about}. {a.expects ? answerNote(a.expects as Expects) : ''}</p>}
      {a.status !== 'offline' && (
        <>
          <button class="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? `Hide the text for ${chatName}` : `Show the text for ${chatName}`}</button>
          {open && <pre class="ask-pre" tabIndex={0} aria-label={`The text that went to ${chatName}`}>{a.prompt}</pre>}
        </>
      )}
    </div>
  );
}

/** The setting that hides the Copilot actions in menus, as a check box. */
export function CopilotSetting(): ComponentChildren {
  const { hidden } = useUi();
  return (
    <label class="check cp-setting" title={`Without the mark, the menus, the toolbars and the editors show no ${chatName} actions. The Ask ${chatName} button at the top stays.`}>
      <input type="checkbox" checked={!hidden} onChange={e => setCopilotHidden(!(e.target as HTMLInputElement).checked)} />Show {chatName} actions in menus
    </label>
  );
}
