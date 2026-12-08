/**
 * The displays of choices (`display` of a guided question or a form field): which display fits which
 * choices. No DOM: the renderers, the check of a sidecar and the tests use the same rule.
 */
import type { ChoiceDisplay } from './types';

export const CHOICE_DISPLAYS: ChoiceDisplay[] = ['list', 'cards', 'tiles', 'chips', 'segments', 'dropdown'];
/** Tiles: 2 to 8 choices. */
export const TILES_MAX = 8;
/** Segments: 2 to 4 choices, each label this long or shorter. */
export const SEGMENTS_MAX = 4;
export const SEGMENT_LABEL_MAX = 24;

export interface ChoiceSet {
  /** The labels of the choices. */
  labels: string[];
  /** True when the user can choose more than one (the options of a guided question with more answers). */
  multiple?: boolean;
}

/** Why a display does not fit the choices, or null when it fits. The page then shows `list`. */
export function displayMisfit(display: ChoiceDisplay, choices: ChoiceSet): string | null {
  const n = choices.labels.length;
  switch (display) {
    case 'tiles':
      return n < 2 || n > TILES_MAX ? `Tiles are for 2 to ${TILES_MAX} choices, and there are ${n}.` : null;
    case 'segments':
      if (choices.multiple) return 'Segments are for one answer only.';
      if (n < 2 || n > SEGMENTS_MAX) return `Segments are for 2 to ${SEGMENTS_MAX} choices, and there are ${n}.`;
      {
        const long = choices.labels.find((l) => l.length > SEGMENT_LABEL_MAX);
        return long ? `Segments are for short labels (${SEGMENT_LABEL_MAX} characters or fewer), and "${long}" is longer.` : null;
      }
    case 'dropdown':
      return choices.multiple ? 'A dropdown is for one answer only.' : null;
    default:
      return null;
  }
}

/** The display that the page shows: the wanted one when it fits, else `list`. */
export function choiceDisplay(wanted: unknown, choices: ChoiceSet): ChoiceDisplay {
  if (typeof wanted !== 'string' || !(CHOICE_DISPLAYS as string[]).includes(wanted)) return 'list';
  return displayMisfit(wanted as ChoiceDisplay, choices) ? 'list' : (wanted as ChoiceDisplay);
}
