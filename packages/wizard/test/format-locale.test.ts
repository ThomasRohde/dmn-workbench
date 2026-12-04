import { afterEach, describe, expect, it } from 'vitest';
import { formatDate, formatLocale, formatNumber, setFormatLocale, useSystemFormats } from '../src/format';
import { readable } from '../src/value-shape';

describe('numbers and dates in the language of the system', () => {
  afterEach(() => {
    setFormatLocale(null);
    delete (globalThis as { DMN_WORKBENCH_LOCALE?: string }).DMN_WORKBENCH_LOCALE;
  });

  it('a language that the page set stays when a wizard starts and asks for the language of the system', () => {
    (globalThis as { DMN_WORKBENCH_LOCALE?: string }).DMN_WORKBENCH_LOCALE = 'en-US';
    setFormatLocale('da-DK');
    useSystemFormats();
    expect(formatLocale()).toBe('da-DK');
    expect(formatNumber(31277.5)).toBe('31.277,50');
    // without a choice, the page follows the setting of the window
    setFormatLocale(null);
    useSystemFormats();
    expect(formatNumber(31277.5)).toBe('31,277.50');
  });

  it('the neutral format is the default: a space between the groups, a point, "1 Mar 2026"', () => {
    expect(formatLocale()).toBe('neutral');
    expect(formatNumber(31277.5)).toBe('31 277.50');
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026');
  });

  it('Danish: a point between the groups and a comma for the decimals', () => {
    setFormatLocale('da-DK');
    expect(formatLocale()).toBe('da-DK');
    expect(formatNumber(31277.5)).toBe('31.277,50');
    expect(formatNumber(-1234567)).toBe('−1.234.567');
    expect(formatNumber(2015)).toBe('2015');
    expect(formatDate('2026-03-01')).toMatch(/^1\. mar\.? 2026$/);
    expect(readable(362000)).toBe('362.000');
  });

  it('American English: a comma between the groups, and the month first', () => {
    setFormatLocale(['en-US', 'da-DK']);
    expect(formatNumber(31277.5)).toBe('31,277.50');
    expect(formatDate('2026-03-01')).toBe('Mar 1, 2026');
    expect(formatDate('2026-03-01T10:30:00Z')).toBe('Mar 1, 2026, 10:30 UTC');
  });

  it('a number for a tool (no groups) keeps the point', () => {
    setFormatLocale('da-DK');
    expect(formatNumber(31277.44, { group: false })).toBe('31277.44');
  });

  it('a tag that is not a language gives the neutral format', () => {
    setFormatLocale('not a language tag');
    expect(formatLocale()).toBe('neutral');
    expect(formatNumber(31277.5)).toBe('31 277.50');
  });

  it('a date that does not exist stays as the neutral text', () => {
    setFormatLocale('en-US');
    expect(formatDate('2026-02-31')).toBe('31 Feb 2026');
  });
});
