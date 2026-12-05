/**
 * The word lists of the wizard: the built-in words in each language. English is `DEFAULT_LABELS` in
 * `types.ts`. To add a language: copy one of these files, translate the texts (keep `{count}`, `{item}`
 * and the other names in braces), add the file here, and add the language to `LANGUAGES` in `types.ts`.
 */
import type { Labels } from '../types';
import { da } from './da';
import { de } from './de';
import { nb } from './nb';
import { sv } from './sv';

export const WORD_LISTS: Record<string, Labels> = { da, sv, nb, de };
