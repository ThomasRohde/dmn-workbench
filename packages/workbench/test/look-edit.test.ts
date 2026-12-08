/**
 * The Look tab writes the keys of `look` into the sidecar text: a value goes in, the default takes the key
 * out (with a map that is then empty), and comments and the other keys stay.
 */
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { lookProblem, lookValue, setLook } from '../src/wizard/look-edit';

const SIDECAR = `schemaVersion: 1
# the title is for the team
presentation:
  title: Loan pre-approval
`;

describe('the Look tab: the keys of look in the sidecar text', () => {
  it('adds look with the key, and keeps the comments and the other keys', () => {
    const out = setLook(SIDECAR, ['layout'], 'focus');
    expect(out).toContain('# the title is for the team');
    expect(parse(out)).toEqual({ schemaVersion: 1, presentation: { title: 'Loan pre-approval' }, look: { layout: 'focus' } });
  });

  it('writes an accent in quotes: in YAML, # starts a comment', () => {
    const out = setLook(SIDECAR, ['theme', 'accent'], '#2E7D4F');
    expect(out).toMatch(/accent: ["']#2E7D4F["']/);
    expect(lookValue(parse(out), ['theme', 'accent'])).toBe('#2E7D4F');
  });

  it('removes a key, and a map that is empty after it, up to look', () => {
    let text = setLook(SIDECAR, ['theme', 'accent'], '#2E7D4F');
    text = setLook(text, ['theme', 'mode'], 'dark');
    text = setLook(text, ['theme', 'accent'], undefined);
    expect(parse(text).look).toEqual({ theme: { mode: 'dark' } });
    text = setLook(text, ['theme', 'mode'], undefined);
    expect(parse(text)).toEqual({ schemaVersion: 1, presentation: { title: 'Loan pre-approval' } });
    expect(text).toContain('# the title is for the team');
    // a key that is not there: the text does not change
    expect(setLook(SIDECAR, ['density'], undefined)).toBe(SIDECAR);
  });

  it('fills an empty look and an empty theme', () => {
    const out = setLook(SIDECAR + 'look:\n  theme:\n', ['theme', 'corners'], 12);
    expect(parse(out).look).toEqual({ theme: { corners: 12 } });
  });

  it('changes a logo from a file name to a map with the text, and back', () => {
    let text = setLook(SIDECAR, ['logo'], 'logo.svg');
    expect(lookValue(parse(text), ['logo'])).toBe('logo.svg');
    text = setLook(text, ['logo'], { file: 'logo.svg', alt: 'Example Bank' });
    expect(lookValue(parse(text), ['logo'])).toEqual({ file: 'logo.svg', alt: 'Example Bank' });
    text = setLook(text, ['logo', 'file'], 'team.png');
    expect(lookValue(parse(text), ['logo', 'file'])).toBe('team.png');
  });

  it('says why it cannot change a text', () => {
    expect(lookProblem(SIDECAR)).toBeNull();
    expect(lookProblem(SIDECAR + 'look:\n')).toBeNull();
    expect(lookProblem('presentation: [\n')).toMatch(/has an error/);
    expect(lookProblem(SIDECAR + 'look: big\n')).toBe('"look" in the sidecar is not a map. Correct it in the text first.');
    expect(lookProblem(SIDECAR + 'look:\n  theme: dark\n')).toBe('"look.theme" in the sidecar is not a map. Correct it in the text first.');
    expect(lookProblem('- a\n- b\n')).toMatch(/not a map of keys/);
  });
});
