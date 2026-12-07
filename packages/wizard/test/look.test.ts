/**
 * The key look: its check. Where the help goes on the page is tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { validateWizard } from '../src/sidecar';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api } from './helpers';

const form = (look: unknown) => {
  const data = parse(LOAN_YAML);
  data.look = look;
  return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
};
const guided = (look: unknown) => {
  const data = parse(REPORT_YAML);
  data.look = look;
  return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
};
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);

describe('the key look', () => {
  it('accepts each place for the help', () => {
    for (const help of ['inline', 'tips', 'panel']) expect(issues(guided({ help })), help).toEqual([]);
    for (const help of ['inline', 'tips']) expect(issues(form({ help })), help).toEqual([]);
    expect(issues(form({}))).toEqual([]);
  });

  it('refuses another place, and warns about the panel in a form', () => {
    expect(issues(guided({ help: 'side' }))).toEqual(['error look.help: "side" is not a place for the help. Use inline, tips or panel.']);
    expect(issues(form({ help: 'panel' }))).toEqual([
      'warning look.help: The help panel is for guided wizards. A form shows the help in the page, as with "inline". Use "tips" to put the help of the fields into their "?" tips.',
    ]);
  });

  it('must be a map, and warns about a key that it does not know', () => {
    expect(issues(form('tips')).map((i) => i.split(':')[0])).toEqual(['error look']);
    expect(issues(guided({ help: 'tips', layout: 'focus' }))).toEqual([expect.stringMatching(/^warning look\.layout: /)]);
  });
});
