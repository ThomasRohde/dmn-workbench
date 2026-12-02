/**
 * Brackets of a FEEL range. A range can open and close with different brackets: `[1..2)`, `(1..2]`, `]1..2[`.
 * The editor closes a bracket when the user types the opening one (`[` gives `[]`). For a range that is wrong:
 * the user types `[1..2)` and gets `[1..2)]`. This module says what to do with a typed bracket in that case.
 */

/** The opening bracket before the cursor that is not closed yet, with the text after it. */
function openBefore(before: string): { bracket: string; inside: string } | null {
  let depth = 0;
  for (let i = before.length - 1; i >= 0; i--) {
    const c = before[i];
    if (c === '"') {
      // a text: go to its start
      i = before.lastIndexOf('"', i - 1);
      if (i < 0) return null;
    } else if (c === ')' || c === ']' || c === '}') depth++;
    else if (c === '(' || c === '[' || c === '{') {
      if (depth === 0) return c === '{' ? null : { bracket: c, inside: before.slice(i + 1) };
      depth--;
    }
  }
  return null;
}

/** True when the text has `..` outside of texts and outside of brackets that are closed: `1..2`, not `sum([1..2]`. */
function dotsAtTopLevel(inside: string): boolean {
  let text = inside.replace(/"(\\.|[^"\\])*"/g, '""');
  for (let before = ''; before !== text;) {
    before = text;
    text = text.replace(/\([^()[\]{}]*\)|\[[^()[\]{}]*\]|\{[^()[\]{}]*\}/g, '0');
  }
  return text.includes('..');
}

/** How many brackets of the text have no partner in it: the opening ones, or the closing ones. Texts are left out. */
function unmatched(text: string, which: 'openers' | 'closers'): number {
  let open = 0, closers = 0;
  for (const c of text.replace(/"(\\.|[^"\\])*"/g, '""')) {
    if (c === '(' || c === '[' || c === '{') open++;
    else if (c === ')' || c === ']' || c === '}') { if (open > 0) open--; else closers++; }
  }
  return which === 'openers' ? open : closers;
}

export type BracketFix =
  /** Put the typed bracket in the place of the next character (the bracket that the editor added). */
  | { kind: 'replace-next' }
  /** Put in the typed bracket only: the editor must not add a closing one. */
  | { kind: 'insert-only' };

/**
 * `typed` is the character that the user types, `before` and `after` are the text of the line around the cursor.
 * Gives null when the editor can do what it always does.
 */
export function rangeBracketFix(typed: string, before: string, after: string): BracketFix | null {
  // inside a text (an odd number of quotes before the cursor) a bracket is only a character
  // (a quote after a backslash is part of the text)
  if ((before.replace(/\\./g, '').split('"').length - 1) % 2 === 1) return null;
  // `[1..2|]` + `)`  or  `(1..2|)` + `]`: the range ends with the other bracket
  if ((typed === ')' && after[0] === ']') || (typed === ']' && after[0] === ')')) {
    const open = openBefore(before);
    const pair = typed === ')' ? '[' : '(';
    // The next bracket must be the partner of the open one. In `[[1..2|]` it is not: two brackets are open and
    // one is closed, so the `]` closes the outer list and must stay.
    if (open && open.bracket === pair && dotsAtTopLevel(open.inside) && unmatched(after, 'closers') >= unmatched(before, 'openers')) return { kind: 'replace-next' };
  }
  // `]1..2|` + `[`: the bracket ends a range that opened with `]`
  if (typed === '[' && /(^|[^\w\])"])\s*\][^()[\]{}"]*\.\.[^()[\]{}"]*$/.test(before)) return { kind: 'insert-only' };
  return null;
}
