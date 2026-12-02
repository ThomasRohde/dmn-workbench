import { describe, expect, it } from 'vitest';
import { rangeBracketFix } from '../src/range-brackets';

describe('brackets of a FEEL range in the editor', () => {
  it('a range that opens with [ can close with )', () => {
    expect(rangeBracketFix(')', '[1..2', ']')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', 'x in [date("2026-01-01")..date("2026-12-31")', ']')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', '< 5, [10..20', ']')).toEqual({ kind: 'replace-next' });
  });
  it('a range that opens with ( can close with ]', () => {
    expect(rangeBracketFix(']', '(1..2', ')')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(']', '(a + (b * 2)..10', ')')).toEqual({ kind: 'replace-next' });
  });
  it('a range that opens with ] closes with [ and gets no second bracket', () => {
    expect(rangeBracketFix('[', ']1..2', '')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix('[', '< 5, ]10..20', '')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix('[', ']date("2026-01-01")..date("2026-12-31")', '')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix('[', 'x in ]a[1]..max([2, 3])', '')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix('[', ']1..2[, ]3..4', '')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix('[', ']1..2[ + list', '')).toBeNull();     // the range is closed: this is a filter
  });
  it('a range that opens with ] and closes with ] or ) does not close the bracket around it', () => {
    expect(rangeBracketFix(']', 'f(]1..2], (3..4', ')')).toBeNull();          // the ) closes the call: it must stay
    expect(rangeBracketFix(']', 'f(]1..2], (3..4', '))')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(']', 'f([0, ]1..2]], (3..4', ')')).toBeNull();     // a range that opens with ] inside a list
    expect(rangeBracketFix('[', '[0, ]1..2', ']')).toEqual({ kind: 'insert-only' });
    expect(rangeBracketFix(']', 'f([], (3..4', ')')).toBeNull();              // an empty list
    expect(rangeBracketFix(']', 'f([ ], (3..4', '))')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', 'f(]1..2), [3..4', ']')).toBeNull();
    expect(rangeBracketFix(')', 'f(]1..2), [3..4', '])')).toEqual({ kind: 'replace-next' });
  });
  it('a quote after a backslash does not end a text', () => {
    expect(rangeBracketFix(')', '["a\\"b".."z"', ']')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(']', '("a\\"(b".."z"', ')')).toEqual({ kind: 'replace-next' });
  });
  it('brackets inside a comment do not count', () => {
    expect(rangeBracketFix(')', '/* [1..2', '] */ 3')).toBeNull();            // the cursor is inside a comment
    expect(rangeBracketFix(')', '1 // [1..2', ']')).toBeNull();
    expect(rangeBracketFix('[', '/* ]1..2', ' */')).toBeNull();
    expect(rangeBracketFix(')', '[1..2 /* ] */', ']')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', '[1..2', '] /* ) */')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', '[1 /* .. */, 2', ']')).toBeNull();           // the dots are inside a comment
    expect(rangeBracketFix(')', '"/*" + [1..2', ']')).toEqual({ kind: 'replace-next' }); // a text, not a comment
  });
  it('a text or a comment that starts on a line above counts', () => {
    expect(rangeBracketFix(')', '"first line\n[1..2', ']"')).toBeNull();
    expect(rangeBracketFix(')', '/* first line\n[1..2', '] */ 3')).toBeNull();
    expect(rangeBracketFix(')', '1 // a note [\n+ x in [1..2', ']')).toEqual({ kind: 'replace-next' });  // the comment ended with its line
    expect(rangeBracketFix(')', 'x in\n  [1..2', ']\n')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', '[1..2', ']\n+ count([1, 2])')).toEqual({ kind: 'replace-next' });
  });
  it('lists, calls and other text stay as they are', () => {
    expect(rangeBracketFix(')', '[1, 2', ']')).toBeNull();            // a list, not a range
    expect(rangeBracketFix(']', 'sum(1, 2', ')')).toBeNull();          // a call
    expect(rangeBracketFix(')', '[1..2', '')).toBeNull();              // nothing to replace
    expect(rangeBracketFix(']', '[1..2', ']')).toBeNull();             // the same bracket: the editor types over it
    expect(rangeBracketFix(')', '["a..b"', ']')).toBeNull();           // the dots are inside a text
    expect(rangeBracketFix('[', 'list[1]', '')).toBeNull();            // a filter after a name
    expect(rangeBracketFix('[', 'a[1] + x..', '')).toBeNull();
    expect(rangeBracketFix('[', '', '')).toBeNull();
    expect(rangeBracketFix(')', '"[1..2', ']"')).toBeNull();          // the cursor is inside a text
    expect(rangeBracketFix(']', 'x = "(1..2', ')"')).toBeNull();
    expect(rangeBracketFix('[', '"]1..2', '"')).toBeNull();
    expect(rangeBracketFix(')', '[[1..2', ']')).toBeNull();            // the next bracket closes the outer list
    expect(rangeBracketFix(')', '[[1..2', ']]')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(']', 'f((1..2', ')')).toBeNull();
    expect(rangeBracketFix(']', 'sum([1..2]', ')')).toBeNull();        // the range is inside the call, and it is closed
    expect(rangeBracketFix(')', '[count([1..2]), 3', ']')).toBeNull();
    expect(rangeBracketFix(']', '(max([1, 2])..10', ')')).toEqual({ kind: 'replace-next' });
    expect(rangeBracketFix(')', '"say \\"hi\\" [1..2', ']"')).toBeNull();  // a quote after a backslash does not end the text
    expect(rangeBracketFix(')', '"a" + [1..2', ']')).toEqual({ kind: 'replace-next' }); // after a closed text
    expect(rangeBracketFix(')', '{a: [1..2', ']}')).toEqual({ kind: 'replace-next' });
  });
});
