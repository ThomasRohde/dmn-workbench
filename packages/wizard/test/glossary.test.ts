/**
 * The glossary: which entries it has, where it finds the terms, and the checks of the key.
 * The marked terms on the page are tested in the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { findTerms, glossaryOf, type GlossaryEntry } from '../src/glossary';
import { aroundOf, parseInline } from '../src/md';
import { loadSidecar, validateWizard } from '../src/sidecar';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api } from './helpers';

const entries: GlossaryEntry[] = [
  { term: 'payee', text: 'The person who gets the money.' },
  { term: 'trusted beneficiaries', text: 'A list of payees.', also: ['trusted beneficiary'] },
  { term: 'beneficiaries', text: 'Payees.' },
];
const found = (text: string) => findTerms(text, entries).map((f) => `${text.slice(f.start, f.end)}=${f.entry.term}`);

describe('the terms in a text', () => {
  it('match without regard to case, as whole words, the longest first', () => {
    expect(found('Is the Payee on a list of trusted  beneficiaries of the payer?')).toEqual(['Payee=payee', 'trusted  beneficiaries=trusted beneficiaries']);
    expect(found('payees and a trusted beneficiary.')).toEqual(['trusted beneficiary=trusted beneficiaries']);
    expect(found('Other beneficiaries, and payee-side.')).toEqual(['beneficiaries=beneficiaries', 'payee=payee']);
    expect(found('superpayee')).toEqual([]);
    expect(findTerms('', entries)).toEqual([]);
    expect(findTerms('payee', [])).toEqual([]);
  });

  it('try a shorter term where a longer one goes on into a word', () => {
    const credit: GlossaryEntry[] = [{ term: 'credit report', text: 'x' }, { term: 'credit', text: 'y' }];
    expect(findTerms('Two credit reports and a credit report.', credit).map((f) => f.entry.term)).toEqual(['credit', 'credit report']);
  });

  it('read a character outside the basic plane as one character, and always end', () => {
    const name: GlossaryEntry[] = [{ term: '𠮷田', text: 'x' }];
    expect(findTerms('𠮷田氏', name)).toEqual([]);
    expect(findTerms('Mr 𠮷田 came.', name).map((f) => [f.start, f.end])).toEqual([[3, 6]]);
    expect(findTerms('𠮷payee', entries)).toEqual([]);
  });

  it('are whole words of the visible text, also when a mark splits a word', () => {
    expect(found('payee')).toEqual(['payee=payee']);
    expect(findTerms('payee', entries, { after: 's' })).toEqual([]);
    expect(findTerms('s then payee', entries, { before: 'e' }).map((f) => [f.start, f.end])).toEqual([[7, 12]]);
    expect(findTerms('payee', entries, { before: 'x' })).toEqual([]);
    expect(findTerms('payee', entries, { before: ' ', after: '.' }).map((f) => f.entry.term)).toEqual(['payee']);
    // the characters next to each part of "**payee**s then payee"
    const nodes = parseInline('**payee**s then payee');
    expect(aroundOf(nodes, 0)).toEqual({ before: '', after: 's' });
    expect(aroundOf(nodes, 1)).toEqual({ before: 'e', after: '' });
    const inner = nodes[0].t === 'b' ? nodes[0].c : [];
    expect(aroundOf(inner, 0, aroundOf(nodes, 0))).toEqual({ before: '', after: 's' });
    expect(aroundOf(parseInline('a 𠮷*x*'), 1)).toEqual({ before: '𠮷', after: '' });
  });

  it('can be words with signs that a pattern uses', () => {
    expect(findTerms('Check Art. 13(2) first.', [{ term: 'Art. 13(2)', text: 'x' }]).map((f) => [f.start, f.end])).toEqual([[6, 16]]);
  });
});

describe('the key glossary', () => {
  const form = (change: (d: Record<string, any>) => void) => {
    const data = parse(LOAN_YAML);
    change(data);
    return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
  };
  const guided = (change: (d: Record<string, any>) => void) => {
    const data = parse(REPORT_YAML);
    change(data);
    return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
  };
  const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);

  it('is in the examples, with texts and with maps', () => {
    expect(glossaryOf(loadSidecar(LOAN_YAML).sidecar as FormSidecar)).toEqual([
      { term: 'loan request', text: 'The form in which the applicant asks for the loan. It gives the amount, the rate and the term.' },
      { term: 'credit report', text: 'A report from a credit bureau about how the applicant paid debts before.', source: 'Example credit policy 4.2' },
    ]);
    expect(glossaryOf(loadSidecar(REPORT_YAML).sidecar).map((e) => [e.term, e.also ?? []])).toEqual([['handover', ['handed over']], ['roster', []], ['delivery window', ['delivery windows']]]);
    expect(glossaryOf(null)).toEqual([]);
  });

  it('checks each entry, and a word can mark only one entry', () => {
    expect(issues(form((d) => (d.glossary = { term: { text: 'x', also: ['Term'] } })))).toEqual(['error glossary.term.also[0]: "Term" is two times in the entry "term".']);
    expect(issues(form((d) => (d.glossary = { a: 'x', b: { text: 'y', also: ['A'] } })))).toEqual(['error glossary.b.also[0]: "A" is already in the glossary, in the entry "a". A word can mark only one entry.']);
    expect(issues(form((d) => (d.glossary = { a: '' })))).toEqual(['error glossary.a: The meaning of "a" is empty. Add a text.']);
    expect(issues(form((d) => (d.glossary = { a: { source: 'x' } })))).toEqual(['error glossary.a.text: "text" is missing. Add a text.']);
    expect(issues(form((d) => (d.glossary = { a: { text: 'x', see: 'y' } })))).toEqual(['warning glossary.a.see: "see" is not a known key here, so it is not used. Known keys: text, source, also.']);
    expect(issues(form((d) => (d.glossary = { a: 3 })))).toEqual(['error glossary.a: An entry of the glossary must be a text, or a map with "text", "source" and "also", but it is the number 3.']);
    expect(issues(form((d) => (d.glossary = ['a'])))).toEqual(['error glossary: "glossary" must be a map (key: value lines), but it is a list.']);
    expect(issues(guided((d) => (d.glossary = { a: 'See [b](ftp://b).' })))).toEqual(['warning glossary.a: The link to "ftp://b" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.']);
  });

  it('a link in a help text that does not open gives a warning too', () => {
    expect(issues(form((d) => (d.steps[0].intro = 'See [b](file:///b).')))).toEqual(['warning steps[0].intro: The link to "file:///b" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.']);
    expect(issues(guided((d) => (d.questions['schedule-needed'].why.matters = '[x](javascript:x)')))).toEqual(['warning questions.schedule-needed.why.matters: The link to "javascript:x" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.']);
  });
});
