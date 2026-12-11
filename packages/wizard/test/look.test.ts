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
  // the example keeps the outline (style: outline); the document and conversation layouts warn about a style
  delete data.navigation.style;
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

  it('takes columns or single for the fields of a form, and warns in a guided wizard', () => {
    for (const fields of ['columns', 'single']) expect(issues(form({ fields })), fields).toEqual([]);
    expect(issues(form({ fields: 'two' }))).toEqual(['error look.fields: "two" is not a way to put the fields. Use columns or single.']);
    expect(issues(guided({ fields: 'single' }))).toEqual(['warning look.fields: The fields are for forms. A guided wizard has one question on each page, so "fields" has no effect. Remove it.']);
  });

  it('takes bar, top or end for the buttons of the result page, in both modes', () => {
    for (const buttons of ['bar', 'top', 'end']) {
      expect(issues(form({ buttons })), buttons).toEqual([]);
      expect(issues(guided({ buttons })), buttons).toEqual([]);
    }
    expect(issues(form({ buttons: 'bottom' }))).toEqual(['error look.buttons: "bottom" is not a place for the buttons. Use bar, top, end.']);
  });

  it('must be a map, and warns about a key that it does not know', () => {
    expect(issues(form('tips')).map((i) => i.split(':')[0])).toEqual(['error look']);
    expect(issues(guided({ help: 'tips', shape: 'round' }))).toEqual([expect.stringMatching(/^warning look\.shape: /)]);
  });
});

describe('the key look.layout', () => {
  it('accepts each layout in both modes', () => {
    for (const layout of ['card', 'focus', 'document']) {
      expect(issues(guided({ layout })), layout).toEqual([]);
      expect(issues(form({ layout })), layout).toEqual([]);
    }
  });

  it('refuses another layout', () => {
    expect(issues(guided({ layout: 'chat' }))).toEqual(['error look.layout: "chat" is not a layout. Use card, focus, document, conversation.']);
    expect(issues(form({ layout: 3 })).map((i) => i.split(':')[0])).toEqual(['error look.layout']);
  });

  it('accepts the conversation layout in a guided wizard, and warns in a form', () => {
    expect(issues(guided({ layout: 'conversation' }))).toEqual([]);
    expect(issues(form({ layout: 'conversation' }))).toEqual(['warning look.layout: The layout conversation is for guided wizards. A form shows as with the layout card. Use card, focus or document.']);
  });

  it('warns that the help panel needs the card layout', () => {
    expect(issues(guided({ layout: 'card', help: 'panel' }))).toEqual([]);
    for (const layout of ['focus', 'document', 'conversation']) {
      expect(issues(guided({ layout, help: 'panel' }))).toEqual([`warning look.help: The help panel is for the card layout. With the layout ${layout}, the help is in the page, as with "inline".`]);
    }
  });

  it('warns that the document layout of a guided wizard has no use for navigation.style', () => {
    const data = parse(REPORT_YAML);
    data.look = { layout: 'document' };
    data.navigation = { style: 'outline', progress: 'answers' };
    const r = validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
    expect(issues(r)).toEqual(['warning navigation.style: The document layout shows all the parts in the page, so "style" has no effect. Remove it, or use the layout card or focus.']);
    // progress still counts: it is the line above the title of the question
    data.navigation = { progress: 'answers' };
    expect(issues(validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api))).toEqual([]);
  });

  it('in a form with the document layout, accepts navigation.style none and warns about the other styles', () => {
    const data = parse(LOAN_YAML);
    data.look = { layout: 'document' };
    const check = () => issues(validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api));
    // none takes away the lines of the steps to come
    data.navigation = { style: 'none', progress: 'none' };
    expect(check()).toEqual([]);
    for (const style of ['tabs', 'columns', 'overview', 'outline']) {
      data.navigation = { style };
      expect(check()).toEqual([`warning navigation.style: The document layout shows the steps in the page, so "style: ${style}" has no effect. Use "none" to show only the steps that are done and the step on the page. Or use the layout card or focus.`]);
    }
  });

  it('warns that the conversation layout has no use for navigation.style', () => {
    const data = parse(REPORT_YAML);
    data.look = { layout: 'conversation' };
    data.navigation = { style: 'outline', progress: 'answers' };
    const r = validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
    expect(issues(r)).toEqual(['warning navigation.style: The conversation layout shows the answers as a log, not as an outline, so "style" has no effect. Remove it, or use the layout card or focus.']);
  });
});
