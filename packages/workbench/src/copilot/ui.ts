/**
 * The small state of the Copilot affordances: the open menu, the open request box, and the setting that hides
 * the Copilot actions in menus. It also has the one function that sends an action (`sendAction`), so that every
 * entry point gives the same kind of request and the same result handling.
 */
import { chatName } from '../chat-name';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getState, sendPrompt, selectCase, type State } from '../store';
import { hasChat } from '../assistant';
import { activeDoc, eachRoot } from '../windows';
import { actionPrompt, actionsForAll, labelOf, newRef, selectionTargets, targetLabel, type CopilotAction, type Target } from './actions';

/** A plain entry of a context menu, for example Rename or Delete. */
export interface MenuItem { key: string; label: string; icon?: ComponentChildren; kbd?: string; title?: string; danger?: boolean; disabled?: boolean; run: () => void }
export interface MenuState {
  x: number; y: number;
  /** For screen readers, and shown as a small title when `title` is set. */
  label: string; title?: string;
  items: MenuItem[];
  /** What the Copilot actions of the menu are about, the most specific first. */
  targets: Target[];
  /** The element that gets the focus back when the menu closes. */
  returnTo: { focus?: (o?: FocusOptions) => void } | null;
}
export interface DraftState { actionId: string; target: Target; /** Open with the text for Copilot in view. */ peek: boolean; /** The element that gets the focus back when the box closes. */ returnTo: MenuState['returnTo'] }
interface Ui { menu: MenuState | null; draft: DraftState | null; hidden: boolean }

const KEY = 'dmnwb.copilot.menus';
function readHidden(): boolean { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } }

let ui: Ui = { menu: null, draft: null, hidden: typeof localStorage === 'undefined' ? false : readHidden() };
const listeners = new Set<() => void>();
const markRoot = () => { if (typeof document !== 'undefined') eachRoot(root => root.classList.toggle('copilot-off', ui.hidden)); };
markRoot();

/** A host where the page cannot send requests has no Copilot actions at all: they count as hidden. */
const seen = (): Ui => (hasChat() || ui.hidden ? ui : { ...ui, hidden: true });
export const getUi = () => seen();
function setUi(patch: Partial<Ui>) { ui = { ...ui, ...patch }; listeners.forEach(l => l()); }
export function useUi(): Ui {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return seen();
}

/** The setting "show Copilot actions in menus". It is kept in the browser. The Ask Copilot button of the top bar always stays. */
export const copilotHidden = () => seen().hidden;
export function setCopilotHidden(hidden: boolean) {
  try { localStorage.setItem(KEY, hidden ? 'off' : 'on'); } catch { /* private mode: the setting lasts until the page closes */ }
  setUi({ hidden, menu: null });
  markRoot();
}

/**
 * Open a menu at a point of the screen or under an element. Gives false when there is nothing to show
 * (no plain entries, and no Copilot action or the Copilot actions are hidden).
 */
export function openMenu(at: { x: number; y: number } | Element, opts: { label: string; title?: string; items?: MenuItem[]; targets?: Target[]; returnTo?: MenuState['returnTo'] }): boolean {
  const items = opts.items ?? [];
  const targets = seen().hidden ? [] : opts.targets ?? [];
  if (!items.length && !actionsForAll(getState(), targets).length) return false;
  let x: number, y: number;
  if ('getBoundingClientRect' in at) { const r = at.getBoundingClientRect(); x = r.left; y = r.bottom + 4; } else ({ x, y } = at);
  const active = typeof document !== 'undefined' ? (activeDoc().activeElement as HTMLElement | null) : null;
  setUi({ menu: { x, y, label: opts.label, title: opts.title, items, targets, returnTo: opts.returnTo === undefined ? active : opts.returnTo } });
  return true;
}
export function closeMenu(refocus = true) {
  const m = ui.menu;
  if (!m) return;
  setUi({ menu: null });
  if (refocus) try { m.returnTo?.focus?.({ preventScroll: true }); } catch { /* the element is gone */ }
}
export function closeDraft() {
  const d = ui.draft;
  if (!d) return;
  setUi({ draft: null });
  setTimeout(() => { try { if (typeof document !== 'undefined' && (!activeDoc().activeElement || activeDoc().activeElement === activeDoc().body)) d.returnTo?.focus?.({ preventScroll: true }); } catch { /* the element is gone */ } }, 0);
}

/** True for the keys that open a context menu: the menu key and Shift F10. */
export const isMenuKey = (e: KeyboardEvent) => e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10');

/** Send a Copilot action to the agent. The answer shows in the Copilot panel; a change comes back as a proposal. */
export function sendAction(action: CopilotAction, target: Target, typed = '', request?: string) {
  if (target.place === 'case' && target.caseIndex !== undefined) selectCase(target.caseIndex);
  const s = getState();
  const ref = newRef();
  return sendPrompt(labelOf(s, action, target), actionPrompt(s, action, target, typed, ref, request), { actionId: action.id, about: targetLabel(s, target), expects: action.expects, ref });
}

/**
 * Run an action from a menu or a button. An action that needs a text from the user opens the request box.
 * So does `peek`: the box then shows the text for Copilot before anything is sent. Everything else is sent at once.
 */
export function runAction(action: CopilotAction, target: Target, peek = false) {
  const returnTo = ui.menu ? ui.menu.returnTo : typeof document !== 'undefined' ? (activeDoc().activeElement as HTMLElement | null) : null;
  closeMenu(false);
  if (action.input || peek) setUi({ draft: { actionId: action.id, target, peek, returnTo } });
  else sendAction(action, target);
}

/** The Copilot entries of the Go to palette: every action for what is selected now. */
export function paletteItems(s: State): { key: string; kind: string; label: string; hint: string; run: () => void }[] {
  const toggle = { key: 'copilot:setting', kind: 'copilot', label: ui.hidden ? `${chatName}: show the ${chatName} actions in menus` : `${chatName}: hide the ${chatName} actions in menus`, hint: 'Setting', run: () => setCopilotHidden(!ui.hidden) };
  if (!s.model || !hasChat()) return [];
  if (ui.hidden) return [toggle];
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return [
    ...actionsForAll(s, selectionTargets(s)).map(({ action, target }) => ({ key: 'copilot:' + action.id, kind: 'copilot', label: `${chatName}: ` + labelOf(s, action, target), hint: cap(targetLabel(s, target)), run: () => runAction(action, target) })),
    toggle,
  ];
}
