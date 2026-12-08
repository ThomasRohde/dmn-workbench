/**
 * The width classes of the wizard. The page itself (the button of a narrow wizard, the sheet) is tested in the browser test.
 */
import { describe, expect, it } from 'vitest';
import { nextWidthClass, widthClassOf } from '../src/width';

describe('the width classes', () => {
  it('give four classes from the width of the wizard', () => {
    expect([280, 479, 480, 719, 720, 1079, 1080, 1440].map(widthClassOf)).toEqual(['xs', 'xs', 's', 's', 'm', 'm', 'l', 'l']);
  });

  it('go up at the limit, and go down only 20 px below it (the scroll bar of a new page does not change the class)', () => {
    expect(nextWidthClass('m', 1080)).toBe('l');
    expect(nextWidthClass('l', 1065)).toBe('l');
    expect(nextWidthClass('l', 1059)).toBe('m');
    expect(nextWidthClass('s', 470)).toBe('s');
    expect(nextWidthClass('s', 459)).toBe('xs');
    expect(nextWidthClass('l', 400)).toBe('xs');
    expect(nextWidthClass('xs', 1200)).toBe('l');
  });
});
