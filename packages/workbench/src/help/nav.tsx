/**
 * Where the Help view is: the section that it shows, and the view that the user came from.
 * Other views open the help at a section with `openHelp('map')` or with a small `<HelpLink />`.
 */
import { useEffect, useState } from 'preact/hooks';
import { getState, setView, type View } from '../store';
import { activeTileId, askTile, tilesOn } from '../tiles';

const KEY = 'dmnwb.help.section';
const read = () => { try { return localStorage.getItem(KEY) || 'introduction'; } catch { return 'introduction'; } };

let section = read();
/** Goes up with every request to show a section, so that the same section can be asked for twice. */
let jump = 0;
let cameFrom: View | null = null;
/** With tiles: the tile that was in front before the help (a click on a tab does not change the stored view). */
let cameFromTile: string | null = null;
/** The control that opened the help. Back gives it the focus again, or the same help link when its view was drawn again. */
let opener: HTMLElement | null = null;
let openerLink: string | null = null;
/** What Back does after it shows the view again, for example open the dialog that had the help link. */
let onBack: (() => void) | null = null;
const listeners = new Set<() => void>();
const tell = () => { for (const fn of listeners) fn(); };

export const helpPlace = () => ({ section, jump, cameFrom: (cameFromTile ?? cameFrom) as string | null });

/** Remembers the section that the reader is at. It does not scroll. */
export function rememberSection(id: string) {
  if (id === section) return;
  section = id;
  try { localStorage.setItem(KEY, id); } catch { /* private mode */ }
  tell();
}

/**
 * Shows the Help view. With a section id, the help opens at that section. `back` runs when the user leaves the
 * help again with Back or Esc: a dialog that had the help link opens again.
 */
export function openHelp(id?: string, back?: () => void) {
  const view = getState().view;
  const tile = tilesOn() ? activeTileId() : null;
  const inHelp = view === 'help' && (!tile || tile === 'help');
  if (!inHelp) {
    if (view !== 'help') cameFrom = view;
    cameFromTile = tile && tile !== 'help' ? tile : null;
    const active = document.activeElement;
    opener = active instanceof HTMLElement && active !== document.body && !active.closest('.hp') ? active : null;
    openerLink = opener?.getAttribute('data-help-link') ?? null;
    onBack = back ?? null;
  }
  if (id) { section = id; try { localStorage.setItem(KEY, id); } catch { /* private mode */ } }
  jump++;
  setView('help');
  tell();
}

/** Goes back to the view that the user came from, and gives the focus back to the control that opened the help. */
export function leaveHelp() {
  const model = getState().model;
  const tile = tilesOn() ? cameFromTile : null;
  const back = onBack, el = opener, link = openerLink;
  cameFromTile = null; opener = null; openerLink = null; onBack = null;
  setView(model ? cameFrom ?? 'split' : 'map');
  // with tiles the stored view does not say which tab was in front: bring that tile to the front
  if (tile && model) askTile(tile);
  back?.();
  // after the view (or the dialog) is drawn and has set its own first focus
  requestAnimationFrame(() => setTimeout(() => {
    if (el?.isConnected && el.offsetParent !== null) { el.focus({ preventScroll: true }); return; }
    // the view was drawn again: the same help link (in a dialog that opened again, first)
    const again = [...document.querySelectorAll<HTMLElement>(back ? '.dialog [data-help-link]' : `[data-help-link="${CSS.escape(link ?? '')}"]`)].find(b => b.offsetParent !== null);
    again?.focus({ preventScroll: true });
  }, 0));
}

export function useHelpPlace() {
  const [, setTick] = useState(0);
  useEffect(() => { const fn = () => setTick(n => n + 1); listeners.add(fn); return () => { listeners.delete(fn); }; }, []);
  return helpPlace();
}

/** The help section for what Focus shows now. */
export function focusHelpSection(nodeKind: string | undefined, logicKind: string | undefined, showTypes = false): string {
  if (showTypes) return 'focus-types';
  if (nodeKind === 'decisionService') return 'map-services';
  if (nodeKind === 'inputData') return 'focus-types';
  if (nodeKind === 'knowledgeSource') return 'tests-sources';
  if (nodeKind === 'bkm') return 'focus-bkm';
  if (logicKind === 'decisionTable') return 'focus-tables';
  if (logicKind === 'literal') return 'focus-feel';
  if (logicKind && logicKind !== 'unsupported') return 'focus-boxed';
  return 'focus';
}

const ABOUT: Record<string, string> = {
  'focus-types': 'data types', 'map-services': 'decision services', 'tests-sources': 'sources', 'focus-bkm': 'business knowledge models',
  'focus-tables': 'decision tables', 'focus-feel': 'FEEL expressions', 'focus-boxed': 'boxed expressions',
};
/** The words for the "?" button of Focus: what its section is about. */
export const focusHelpAbout = (section: string) => ABOUT[section] ?? 'Focus';

/** A small round "?" button that opens the help at one section. */
export function HelpLink({ section: id, about, leave, back }: { section: string; about: string; leave?: () => void; back?: () => void }) {
  return (
    <button type="button" class="hp-link" data-help-link={id} aria-label={`Help: ${about}`} title={`Help: ${about}`} onClick={e => { e.stopPropagation(); openHelp(id, back); leave?.(); }}>?</button>
  );
}
