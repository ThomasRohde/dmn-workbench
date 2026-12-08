/**
 * The Look tab writes the keys of `look` into the sidecar text: a value goes in, the default takes the key
 * out (with a map that is then empty), and comments and the other keys stay.
 */
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { hasPrint, keyValue, lookProblem, lookValue, setKey, setLook, setPrint } from '../src/wizard/look-edit';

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
    expect(lookProblem(SIDECAR + 'navigation: outline\n')).toBe('"navigation" in the sidecar is not a map. Correct it in the text first.');
    expect(lookProblem(SIDECAR + 'export: print\n')).toBe('"export" in the sidecar is not a map. Correct it in the text first.');
    expect(lookProblem(SIDECAR + 'export:\n  explicitActions: print\n')).toBe('"export.explicitActions" in the sidecar is not a list. Correct it in the text first.');
  });
});

describe('the Look tab: navigation, language and the Print button', () => {
  it('sets and removes navigation.style, and keeps the other keys of navigation', () => {
    const guided = SIDECAR + 'navigation:\n  parts:\n    - title: About\n      stages: [Scope]\n';
    let text = setKey(guided, ['navigation', 'style'], 'none');
    expect(keyValue(parse(text), ['navigation', 'style'])).toBe('none');
    text = setKey(text, ['navigation', 'progress'], 'answers');
    text = setKey(text, ['navigation', 'style'], undefined);
    text = setKey(text, ['navigation', 'progress'], undefined);
    expect(parse(text).navigation).toEqual({ parts: [{ title: 'About', stages: ['Scope'] }] });
    // navigation goes when it is empty
    text = setKey(SIDECAR, ['navigation', 'style'], 'outline');
    expect(setKey(text, ['navigation', 'style'], undefined)).toBe(SIDECAR);
  });

  it('sets and removes the language', () => {
    const text = setKey(SIDECAR, ['language'], 'da');
    expect(parse(text).language).toBe('da');
    expect(setKey(text, ['language'], undefined)).toBe(SIDECAR);
  });

  it('adds the Print button, and takes it out with export when nothing else is in it', () => {
    let text = setPrint(SIDECAR, true);
    expect(text).toContain('explicitActions: [print]');
    expect(hasPrint(parse(text))).toBe(true);
    expect(setPrint(text, true)).toBe(text);
    text = setPrint(text, false);
    expect(text).toBe(SIDECAR);
    expect(setPrint(SIDECAR, false)).toBe(SIDECAR);
  });

  it('gives the same text when a key at the top goes and comes back, with the empty line before it', () => {
    const spaced = SIDECAR + '\nrecord:\n  title: Record\n\nexport:\n  explicitActions: [print]\n';
    expect(setPrint(setPrint(spaced, false), true)).toBe(spaced);
    const withLanguage = setKey(spaced, ['language'], 'de');
    expect(withLanguage).toContain('\n\nlanguage: de\n');
    expect(setKey(withLanguage, ['language'], undefined)).toBe(spaced);
  });

  it('keeps submit and its setting when the Print button goes or comes', () => {
    const submit = SIDECAR + 'export:\n  explicitActions: [submit]\n  submit:\n    targetOrigin: "*"\n';
    let text = setPrint(submit, true);
    expect(text).toContain('explicitActions: [submit, print]');
    expect(parse(text).export.submit).toEqual({ targetOrigin: '*' });
    text = setPrint(text, false);
    expect(parse(text).export).toEqual({ explicitActions: ['submit'], submit: { targetOrigin: '*' } });
    // an empty list stays when export has more keys: a guided wizard needs explicitActions with export
    const only = SIDECAR + 'export:\n  explicitActions: [print]\n  submit:\n    targetOrigin: "*"\n';
    expect(parse(setPrint(only, false)).export).toEqual({ explicitActions: [], submit: { targetOrigin: '*' } });
  });
});
