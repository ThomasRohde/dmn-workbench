/**
 * The theme of the page: light or dark.
 *
 * The choice of the user is `system` (the default: the page follows the system), `light` or `dark`. The page
 * keeps it in the browser. The colours are in the style sheet, under `:root[data-theme="dark"]`: this file only
 * sets `data-theme` on the root of the page.
 *
 * A host that has its own theme setting (the desktop app) says so in `api/info`. Then the page shows no
 * selector and follows the system: the host makes "the system" what its user chose.
 */
import { eachRoot } from './windows';
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const KEY = 'dmnwb.theme';
const CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];
const isChoice = (value: unknown): value is ThemeChoice => CHOICES.includes(value as ThemeChoice);

let choice: ThemeChoice = 'system';
let byHost = false;
const listeners = new Set<() => void>();
const dark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export const themeChoice = () => choice;
/** The theme that the page shows now. */
export const theme = (): Theme => (choice === 'system' || byHost ? (dark?.matches ? 'dark' : 'light') : choice);
/** True when the page shows a selector for the theme. */
export const hasThemeSelector = () => !byHost;

function apply() {
  if (typeof document !== 'undefined') eachRoot(root => { root.dataset.theme = theme(); });
  for (const listener of listeners) listener();
}

export function setThemeChoice(value: ThemeChoice) {
  choice = value;
  try { if (value === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, value); } catch { /* private mode: the choice lasts until the page closes */ }
  apply();
}

/** The next choice, for a button that goes round: system, light, dark. */
export const nextThemeChoice = (): ThemeChoice => CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length];

/** The host has its own setting for the theme: the page follows the system and shows no selector. */
export function setThemeByHost(value: boolean) { if (byHost !== value) { byHost = value; apply(); } }

export function onThemeChange(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Read the choice and show the theme. Call it before the first drawing of the page. */
export function startTheme() {
  try { const stored = localStorage.getItem(KEY); if (isChoice(stored)) choice = stored; } catch { /* private mode */ }
  dark?.addEventListener('change', apply);
  apply();
}

export const themeLabel: Record<ThemeChoice, string> = { system: 'as the system', light: 'light', dark: 'dark' };
