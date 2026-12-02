/**
 * Brackets of a FEEL range. A range can open and close with different brackets: `[1..2)`, `(1..2]`, `]1..2[`.
 * The editor closes a bracket when the user types the opening one (`[` gives `[]`). For a range that is wrong:
 * the user types `[1..2)` and gets `[1..2)]`. This module says what to do with a typed bracket in that case.
 */

/** A bracket that is open at the cursor. `rev` is the `]` that opens a range such as `]1..2[`. */
interface Open { bracket: '(' | '[' | '{' | 'rev'; /** `..` was seen directly inside this bracket. */ dots: boolean }

/** The words after which a value starts, so that a `]` there opens a range. */
const BEFORE_VALUE = /(^|[,(\[{:=<>+\-*/]|\b(in|not|and|or|then|else|return|satisfies|between))\s*$/;

/** A text, a block comment (slash star ... star slash), or a comment from two slashes to the end of the line. */
const TEXT_OR_COMMENT = /"(\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/.*/g;

/**
 * Texts are replaced by `""` and comments by a space, so that brackets, dots and quotes inside them do not count.
 * A text or a comment that is not closed stays.
 */
const withoutTexts = (text: string) => text.replace(TEXT_OR_COMMENT, found => (found[0] === '"' ? '""' : ' '));

/** The end of the text is inside a text or a comment: a quote or a `/*` is not closed, or a `//` comment is open. */
function endsInTextOrComment(before: string): boolean {
  let lineComment = false;
  // a comment from two slashes ends with its line: it is open only when it goes to the end of the text
  const rest = before.replace(TEXT_OR_COMMENT, (found, _in, at: number) => { if (found.startsWith('//') && at + found.length === before.length) lineComment = true; return ' '; });
  return lineComment || rest.includes('"') || rest.includes('/*');
}

/** The brackets that are open at the end of the text, the outer one first. */
function openBrackets(before: string): Open[] {
  const text = withoutTexts(before);
  const stack: Open[] = [];
  const top = () => stack[stack.length - 1];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '.' && text[i + 1] === '.') { if (top()) top().dots = true; i++; }
    else if (c === '(' || c === '{') stack.push({ bracket: c, dots: false });
    else if (c === '[') {
      // the `[` that ends `]1..2[`
      if (top()?.bracket === 'rev' && top().dots) stack.pop();
      else stack.push({ bracket: '[', dots: false });
    } else if (c === ']' && BEFORE_VALUE.test(text.slice(0, i)) && !(top()?.bracket === '[' && /\[\s*$/.test(text.slice(0, i)))) {
      // where a value starts, a `]` opens a range. Only directly after `[` it closes an empty list: `[]`.
      stack.push({ bracket: 'rev', dots: false });
    } else if (c === ')' || c === ']' || c === '}') {
      // A range closes with either bracket: `(1..2]`, and `]1..2]` too: then only the range closes, not the bracket
      // around it. A `rev` without dots is not a range: forget it.
      while (top()?.bracket === 'rev' && !top().dots) stack.pop();
      stack.pop();
    }
  }
  return stack;
}

/** How many closing brackets of the text have no opening bracket in it. Texts are left out. */
function closersWithoutOpener(after: string): number {
  let open = 0, closers = 0;
  for (const c of withoutTexts(after)) {
    if (c === '(' || c === '[' || c === '{') open++;
    else if (c === ')' || c === ']' || c === '}') { if (open > 0) open--; else closers++; }
  }
  return closers;
}

export type BracketFix =
  /** Put the typed bracket in the place of the next character (the bracket that the editor added). */
  | { kind: 'replace-next' }
  /** Put in the typed bracket only: the editor must not add a closing one. */
  | { kind: 'insert-only' };

/**
 * `typed` is the character that the user types, `before` and `after` are the whole text of the editor
 * before and after the cursor (not only the line: a text or a comment can start on a line above).
 * Gives null when the editor can do what it always does.
 */
export function rangeBracketFix(typed: string, before: string, after: string): BracketFix | null {
  if (typed !== ')' && typed !== ']' && typed !== '[') return null;
  // inside a text or a comment a bracket is only a character
  if (endsInTextOrComment(before)) return null;
  const stack = openBrackets(before);
  const open = stack[stack.length - 1];
  if (!open) return null;
  // `[1..2|]` + `)`  or  `(1..2|)` + `]`: the range ends with the other bracket
  if ((typed === ')' && after[0] === ']' && open.bracket === '[') || (typed === ']' && after[0] === ')' && open.bracket === '(')) {
    // The next bracket must be the partner of the open one. In `[[1..2|]` it is not: two brackets are open and
    // one is closed, so the `]` closes the outer list and must stay.
    const paired = stack.filter(o => o.bracket !== 'rev').length;
    if (open.dots && closersWithoutOpener(after) >= paired) return { kind: 'replace-next' };
  }
  // `]1..2|` + `[`: the bracket ends a range that opened with `]`
  if (typed === '[' && open.bracket === 'rev' && open.dots) return { kind: 'insert-only' };
  return null;
}
