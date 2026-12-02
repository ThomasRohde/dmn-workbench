/**
 * Where the Help view is: the section that it shows, and the view that the user came from.
 * Other views open the help at a section with `openHelp('map')` or with a small `<HelpLink />`.
 */
import { useEffect, useState } from 'preact/hooks';
import { getState, setView, type View } from '../store';

const KEY = 'dmnwb.help.section';
const read = () => { try { return localStorage.getItem(KEY) || 'introduction'; } catch { return 'introduction'; } };

let section = read();
/** Goes up with every request to show a section, so that the same section can be asked for twice. */
let jump = 0;
let cameFrom: View | null = null;
const listeners = new Set<() => void>();
const tell = () => { for (const fn of listeners) fn(); };

export const helpPlace = () => ({ section, jump, cameFrom });

/** Remembers the section that the reader is at. It does not scroll. */
export function rememberSection(id: string) {
  if (id === section) return;
  section = id;
  try { localStorage.setItem(KEY, id); } catch { /* private mode */ }
  tell();
}

/** Shows the Help view. With a section id, the help opens at that section. */
export function openHelp(id?: string) {
  const view = getState().view;
  if (view !== 'help') cameFrom = view;
  if (id) { section = id; try { localStorage.setItem(KEY, id); } catch { /* private mode */ } }
  jump++;
  setView('help');
  tell();
}

/** Goes back to the view that the user came from. */
export function leaveHelp() {
  const model = getState().model;
  setView(model ? cameFrom ?? 'split' : 'map');
}

export function useHelpPlace() {
  const [, setTick] = useState(0);
  useEffect(() => { const fn = () => setTick(n => n + 1); listeners.add(fn); return () => { listeners.delete(fn); }; }, []);
  return helpPlace();
}

/** The help section for what Focus shows now. */
export function focusHelpSection(nodeKind: string | undefined, logicKind: string | undefined, showTypes = false): string {
  if (showTypes) return 'focus-types';
  if (nodeKind === 'bkm') return 'focus-bkm';
  if (logicKind === 'decisionTable') return 'focus-tables';
  if (logicKind === 'literal') return 'focus-feel';
  if (logicKind && logicKind !== 'unsupported') return 'focus-boxed';
  return 'focus';
}

/** A small round "?" button that opens the help at one section. */
export function HelpLink({ section: id, about }: { section: string; about: string }) {
  return (
    <button type="button" class="hp-link" data-help-link={id} aria-label={`Help: ${about}`} title={`Help: ${about}`} onClick={e => { e.stopPropagation(); openHelp(id); }}>?</button>
  );
}
