/**
 * "?" tips: the small part of Markdown, and the key `tip` in both modes of the sidecar.
 * The tip on the page is tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { createFormWizard } from '../src/form';
import { hasMarkdown, linksIn, parseInline, parseMarkdown, plainOf, safeHref } from '../src/md';
import { loadSidecar, validateWizard } from '../src/sidecar';
import type { FormSidecar, GuidedSidecar } from '../src/types';
import { questionView, resultView } from '../src/view';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

describe('the small part of Markdown', () => {
  it('reads bold, italic and plain stars', () => {
    expect(parseInline('Write **0.041** for 4.1 %.')).toEqual([{ t: 'text', v: 'Write ' }, { t: 'b', c: [{ t: 'text', v: '0.041' }] }, { t: 'text', v: ' for 4.1 %.' }]);
    expect(parseInline('a *wish* and _a plan_')).toEqual([{ t: 'text', v: 'a ' }, { t: 'i', c: [{ t: 'text', v: 'wish' }] }, { t: 'text', v: ' and ' }, { t: 'i', c: [{ t: 'text', v: 'a plan' }] }]);
    expect(parseInline('**bold with *italic* in it**')).toEqual([{ t: 'b', c: [{ t: 'text', v: 'bold with ' }, { t: 'i', c: [{ t: 'text', v: 'italic' }] }, { t: 'text', v: ' in it' }] }]);
    // no mark: a star with a space after it, a name with underscores, a star that is escaped, a mark with no end
    expect(parseInline('5 * 3 = 15')).toEqual([{ t: 'text', v: '5 * 3 = 15' }]);
    expect(parseInline('the field snake_case_name')).toEqual([{ t: 'text', v: 'the field snake_case_name' }]);
    expect(parseInline('\\*not italic\\*')).toEqual([{ t: 'text', v: '*not italic*' }]);
    expect(parseInline('**open')).toEqual([{ t: 'text', v: '**open' }]);
  });

  it('reads links, and keeps only the words of an address that is not safe', () => {
    expect(parseInline('See [the guide](https://example.org/a_b) now.')).toEqual([
      { t: 'text', v: 'See ' },
      { t: 'link', href: 'https://example.org/a_b', c: [{ t: 'text', v: 'the guide' }] },
      { t: 'text', v: ' now.' },
    ]);
    expect(parseInline('[mail](mailto:team@example.org)')).toEqual([{ t: 'link', href: 'mailto:team@example.org', c: [{ t: 'text', v: 'mail' }] }]);
    expect(parseInline('[run](javascript:alert(1))')).toEqual([{ t: 'text', v: 'run' }]);
    expect(parseInline('[page](/local/page)')).toEqual([{ t: 'text', v: 'page' }]);
    // a link in the words of a link keeps only its words, with no other mark
    expect(parseInline('[see [the **guide**](https://a.org) now](https://b.org)')).toEqual([
      { t: 'link', href: 'https://b.org', c: [{ t: 'text', v: 'see ' }, { t: 'text', v: 'the ' }, { t: 'b', c: [{ t: 'text', v: 'guide' }] }, { t: 'text', v: ' now' }] },
    ]);
    // an address alone is a link; the full stop after it is not part of it
    expect(parseInline('Read https://example.org/x(1).')).toEqual([{ t: 'text', v: 'Read ' }, { t: 'link', href: 'https://example.org/x(1)', c: [{ t: 'text', v: 'https://example.org/x(1)' }] }, { t: 'text', v: '.' }]);
    expect(parseInline('(see https://example.org)')).toEqual([{ t: 'text', v: '(see ' }, { t: 'link', href: 'https://example.org', c: [{ t: 'text', v: 'https://example.org' }] }, { t: 'text', v: ')' }]);
  });

  it('reads paragraphs, line breaks and lists', () => {
    expect(parseMarkdown('One line.\nNext line.\n\nNew paragraph.')).toEqual([
      { t: 'p', c: [{ t: 'text', v: 'One line.' }, { t: 'br' }, { t: 'text', v: 'Next line.' }] },
      { t: 'p', c: [{ t: 'text', v: 'New paragraph.' }] },
    ]);
    expect(parseMarkdown('Examples:\n- a name\n- a number\n  that goes on\n1. first\n2. second')).toEqual([
      { t: 'p', c: [{ t: 'text', v: 'Examples:' }] },
      { t: 'ul', items: [[{ t: 'text', v: 'a name' }], [{ t: 'text', v: 'a number that goes on' }]] },
      { t: 'ol', items: [[{ t: 'text', v: 'first' }], [{ t: 'text', v: 'second' }]] },
    ]);
    expect(parseMarkdown('')).toEqual([]);
  });

  it('keeps the number of the first item of a numbered list, as in a quote of a law', () => {
    expect(parseMarkdown('2. The provider shall apply it.\n3. It shall record it.')).toEqual([
      { t: 'ol', start: 2, items: [[{ t: 'text', v: 'The provider shall apply it.' }], [{ t: 'text', v: 'It shall record it.' }]] },
    ]);
    expect(plainOf('2. The provider shall apply it.\n3. It shall record it.')).toBe('2. The provider shall apply it.\n3. It shall record it.');
    expect(parseMarkdown('0) zero')).toEqual([{ t: 'ol', start: 0, items: [[{ t: 'text', v: 'zero' }]] }]);
  });

  it('gives the plain words, the links and whether a text has marks', () => {
    expect(plainOf('**A** and [b](https://x.org)\n- c')).toBe('A and b\n\n- c');
    expect(linksIn('[a](https://x.org) and [b](ftp://x.org) and \\[c](d)')).toEqual([{ href: 'https://x.org', safe: true }, { href: 'ftp://x.org', safe: false }]);
    expect(hasMarkdown('Plain words.')).toBe(false);
    expect(hasMarkdown('With **bold**.')).toBe(true);
    expect(safeHref(' https://x.org ')).toBe('https://x.org');
    expect(safeHref('https://x.org/a b')).toBeNull();
    expect(safeHref('data:text/html,x')).toBeNull();
  });
});

const guided = (change: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  change(data);
  return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
};
const form = (change: (d: Record<string, any>) => void) => {
  const data = parse(LOAN_YAML);
  change(data);
  return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
};
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);

describe('the key tip', () => {
  it('is in the examples, with no problem', () => {
    expect(issues(guided(() => {}))).toEqual([]);
    expect(issues(form(() => {}))).toEqual([]);
  });

  it('goes to the question, the choice and the result of a guided wizard', () => {
    const wizard = reportWizard();
    answerAll(wizard, [...SCOPE.slice(0, 3)]);
    const v = questionView(wizard.sidecar, wizard.current!);
    expect(v.key).toBe('personal-data');
    expect(v.tip).toContain('**Personal data**');

    const s = reportSidecar();
    const w2 = reportWizard(s);
    answerAll(w2, [...SCOPE, 'file', 'none']);
    const q = questionView(w2.sidecar, w2.current!);
    expect(q.key).toBe('gate-feasibility');
    // {design} is filled in, as in the title
    expect(q.tip).toMatch(/^Answer for the .+ only\./);
    expect(q.tip).not.toContain('{design}');
    expect(q.options.find((o) => o.id === 'mitigated')?.tip).toContain('*A wish is not a plan.*');
    expect(q.options.find((o) => o.id === 'met')?.tip).toBeUndefined();
    expect(resultView(w2)).toBeNull();
  });

  it('goes to the step, the field, the choice and the result of a form', () => {
    const loaded = loadSidecar(LOAN_YAML);
    const wizard = createFormWizard(api, LOAN_DMN, loaded.sidecar as FormSidecar);
    const plan = wizard.plan;
    expect(plan.steps[0].tip).toContain('[guide to loan requests](https://example.org/loan-requests)');
    expect(plan.steps[0].root.children.find((f) => f.name === 'rate')?.tip).toBe('Write it as a decimal number: **0.041** is 4.1 %.');
    const employment = plan.steps[1].root.children.find((f) => f.name === 'employment')!;
    expect(employment.choices).toEqual([
      { value: 'Employed', label: 'Employed', description: 'You work for an employer.' },
      { value: 'Self-employed', label: 'Self-employed', tip: 'You own a firm, or you work for yourself. Bring the *tax returns* of the last two years.' },
      { value: 'Student', label: 'Student' },
      { value: 'Retired', label: 'Retired', description: 'You get a pension.' },
    ]);
    wizard.setValue('Loan request', [], { amount: 900000, rate: 0.05, months: 120 });
    wizard.setValue('Applicant', [], { age: 30, 'monthly income': 10000, 'credit score': 500, employment: 'Employed' });
    expect(wizard.result()).toMatchObject({ title: 'A person must review this loan', tip: 'A person checks the numbers and the credit report. This takes one or two working days.' });
  });

  it('must be a text, and a link that is not safe gives a warning', () => {
    expect(issues(guided((d) => (d.questions['schedule-needed'].tip = 3)))).toEqual(['error questions.schedule-needed.tip: "tip" must be text, but it is the number 3. If you mean text, put it in quotes.']);
    expect(issues(guided((d) => (d.questions['schedule-needed'].tip = 'See [the page](file:///c/x).')))).toEqual([
      'warning questions.schedule-needed.tip: The link to "file:///c/x" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.',
    ]);
    expect(issues(guided((d) => (d.questions['schedule-needed'].tip = 'About {kind}.')))).toEqual(['warning questions.schedule-needed.tip: "{kind}" is not filled in: a question text can use only {design} and {check}.']);
    expect(issues(guided((d) => (d.results.REPORT_REVIEW.tip = '')))).toEqual(['error results.REPORT_REVIEW.tip: "tip" is empty. Add a text.']);
    expect(issues(form((d) => (d.steps[0].tip = ['a'])))).toEqual(['error steps[0].tip: "tip" must be text, but it is a list. If you mean text, put it in quotes.']);
    expect(issues(form((d) => (d.results.default = { tip: '[x](ftp://x)' })))).toEqual(['warning results.default.tip: The link to "ftp://x" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.']);
  });

  it('on a form choice: a label or a map with label and tip, shown with radio buttons', () => {
    expect(issues(form((d) => (d.steps[1].fields.employment.choices.Student = { label: 'Student', tips: 'x' })))).toEqual(['warning steps[1].fields.employment.choices.Student.tips: "tips" is not a known key here, so it is not used. Known keys: label, description, tip, icon.']);
    expect(issues(form((d) => (d.steps[1].fields.employment.choices.Student = 4)))).toEqual(['error steps[1].fields.employment.choices.Student: A choice must be a label (text) or a map with one or more of "label", "description", "tip" and "icon", but it is the number 4.']);
    expect(issues(form((d) => (d.steps[1].fields.employment.widget = 'select')))).toEqual([
      'warning steps[1].fields.employment.choices.Self-employed.tip: A tip on a choice shows only with radio buttons, but "employment" shows a list to choose from (widget select). Add "widget: radio", or put the text in the tip of the field.',
    ]);
    expect(issues(form((d) => (d.steps[0].fields.rate.choices = { '1': { tip: 'x' } })))).toEqual([
      'warning steps[0].fields.rate.choices.1.tip: A tip on a choice shows only with radio buttons, and "rate" has none. Put the text in the tip of the field.',
    ]);
  });
});

describe('the examples keep their types', () => {
  it('a guided sidecar with tips is still a guided sidecar', () => {
    const s = loadSidecar(REPORT_YAML).sidecar as GuidedSidecar;
    expect(s.questions['personal-data'].tip).toBeTruthy();
  });
});
