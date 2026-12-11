/**
 * The theme of a wizard (`look.theme`, `look.density`, `look.layout`): light, dark or auto, the accent colour, the
 * surface, the corners and the font names. The static parts are classes in styles.ts. The accent,
 * the corners and the font are CSS variables on the root element of the wizard: the page sets them
 * through the CSSOM, which the content security policy of the built file allows (no style text).
 */
import type { LookCopy, ResultButtons, WizardLayout } from './types';

export const LAYOUTS = ['card', 'focus', 'document', 'conversation'] as const;
/** The places of the buttons of the result page (`look.buttons`). The first is the default. */
export const RESULT_BUTTONS = ['bar', 'top', 'end'] as const;
export const THEME_MODES = ['light', 'dark', 'auto'] as const;
export const SURFACES = ['sand', 'white'] as const;
export const DENSITIES = ['comfortable', 'compact'] as const;
export const MAX_CORNERS = 16;
/** The default font stack of the wizard: font names of `look.theme.font` come before it. */
export const DEFAULT_FONT_STACK = '"Inter", system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
/** The background of a page in dark mode, for the built file (html and body). */
export const DARK_PAGE = '#0E1A22';
/** The colour of a card in dark mode: the accent text must be easy to read on it. */
const DARK_PAPER = '#16252F';
/** WCAG AA for normal text. */
export const MIN_CONTRAST = 4.5;

type Rgb = [number, number, number];

/** `#RGB` or `#RRGGBB` (any case) to red, green and blue (0 to 255). Null for other text. */
export function parseHex(text: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Mixes `a` with `b`: `t` = 0 gives `a`, 1 gives `b`. */
function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as Rgb;
}

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two colours (1 to 21). */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/**
 * What is wrong with an accent colour, or null. White text is on the accent (the main button), and the
 * accent is the colour of links and of the selected option on a white card: both need 4.5 to 1.
 */
export function accentProblem(text: string): string | null {
  const c = parseHex(text);
  if (!c) return `"${text}" is not a colour. Write it as #RRGGBB or #RGB, for example "#0077A4", in quotes.`;
  const ratio = contrast(c, WHITE);
  if (ratio < MIN_CONTRAST) {
    return `The accent ${text} is too light: white text on it has a contrast of ${(Math.floor(ratio * 100) / 100).toFixed(2)} to 1, and it must be ${MIN_CONTRAST} to 1 or more. Use a darker colour.`;
  }
  return null;
}

/** A font name: letters, digits, spaces, hyphens and underscores. No quotes, so that the CSS stays safe. */
const FONT_NAME = /^[\p{L}\p{N} _-]{1,64}$/u;

/** The font names of `look.theme.font` (a text with names split by commas, or a list), or null when there is none. */
export function fontNames(font: unknown): string[] | null {
  const list = typeof font === 'string' ? font.split(',') : Array.isArray(font) ? font : [];
  const names = list.filter((f): f is string => typeof f === 'string' && f.trim() !== '').map((f) => f.trim());
  return names.length ? names : null;
}

export function fontProblem(name: string): string | null {
  return FONT_NAME.test(name) ? null : `"${name}" is not a font name the page can use. Use only letters, digits, spaces, hyphens and underscores, for example "Segoe UI".`;
}

/** The layout of `look.layout`, or `card` when it is not one of the layouts. */
export function layoutOf(look: LookCopy | undefined): WizardLayout {
  const layout = look?.layout;
  return (LAYOUTS as readonly unknown[]).includes(layout) ? (layout as WizardLayout) : 'card';
}

/** The place of the buttons of the result page: `look.buttons`, or `bar` when it is not one of the places. */
export function buttonsOf(look: LookCopy | undefined): ResultButtons {
  const place = look?.buttons;
  return (RESULT_BUTTONS as readonly unknown[]).includes(place) ? (place as ResultButtons) : 'bar';
}

/** The classes for the root element (after `wz wz-mode-…`). */
export function lookClasses(look: LookCopy | undefined): string[] {
  const out: string[] = [];
  const layout = layoutOf(look);
  if (layout !== 'card') out.push(`wz-layout-${layout}`);
  const mode = look?.theme?.mode;
  if (mode === 'dark') out.push('wz-dark');
  if (mode === 'auto') out.push('wz-auto');
  if (look?.theme?.surface === 'white') out.push('wz-surface-white');
  if (look?.density === 'compact') out.push('wz-compact');
  if (look?.fields === 'single') out.push('wz-fields-single');
  return out;
}

/**
 * The CSS variables for the root element: the accent colours (light and dark), the corners and the
 * font. Values that are not correct are left out (the check of the sidecar says why).
 */
export function themeVariables(look: LookCopy | undefined): Record<string, string> {
  const vars: Record<string, string> = {};
  const theme = look?.theme;
  if (!theme) return vars;
  if (typeof theme.accent === 'string' && !accentProblem(theme.accent)) {
    const a = parseHex(theme.accent)!;
    vars['--wz-a-700'] = hex(a);
    vars['--wz-a-800'] = hex(mix(a, BLACK, 0.2));
    vars['--wz-a-500'] = hex(mix(a, WHITE, 0.2));
    vars['--wz-a-100'] = hex(mix(a, WHITE, 0.76));
    vars['--wz-a-progress'] = hex(mix(a, WHITE, 0.76));
    vars['--wz-a-50'] = hex(mix(a, WHITE, 0.9));
    // Dark mode: the accent as text on a dark card must be light enough to read.
    const paper = parseHex(DARK_PAPER)!;
    let text = a;
    for (let t = 0.3; t <= 1.0001; t += 0.05) {
      text = mix(a, WHITE, t);
      if (contrast(text, paper) >= MIN_CONTRAST) break;
    }
    vars['--wz-a-dark-text'] = hex(text);
    vars['--wz-a-dark-50'] = hex(mix(paper, a, 0.18));
    vars['--wz-a-dark-100'] = hex(mix(paper, a, 0.32));
  }
  if (typeof theme.corners === 'number' && Number.isInteger(theme.corners) && theme.corners >= 0 && theme.corners <= MAX_CORNERS) {
    const c = theme.corners;
    vars['--wz-r-card'] = `${c}px`;
    vars['--wz-r-box'] = `${Math.round(c * 0.75)}px`;
    vars['--wz-r-ctl'] = `${Math.round(c * 0.5)}px`;
  }
  const names = fontNames(theme.font)?.filter((n) => !fontProblem(n));
  if (names?.length) vars['--wz-font'] = `${names.map((n) => `"${n}"`).join(', ')}, ${DEFAULT_FONT_STACK}`;
  return vars;
}

/** Puts the classes and the variables of the look on the root element of a wizard. */
export function applyLook(root: HTMLElement, look: LookCopy | undefined): void {
  for (const c of lookClasses(look)) root.classList.add(c);
  for (const [name, value] of Object.entries(themeVariables(look))) root.style.setProperty(name, value);
}

/**
 * The page part of the style of a built file: the background of html and body follows the surface and
 * the mode, so that the page has no light edge around a dark wizard.
 */
export function pageCss(look: LookCopy | undefined): string {
  const mode = look?.theme?.mode;
  const white = look?.theme?.surface === 'white';
  // only on a screen: a printed record is light on the whole page
  const dark = `html,body{background:${white ? DARK_PAPER : DARK_PAGE};color-scheme:dark}`;
  if (mode === 'dark') return `@media screen{${dark}}`;
  const light = white ? 'html,body{background:#fff}' : '';
  return mode === 'auto' ? `${light}@media screen and (prefers-color-scheme:dark){${dark}}` : light;
}
