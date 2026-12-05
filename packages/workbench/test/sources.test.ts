/**
 * The source of a rule or an element as data (version 1.1): the file format, the operations, and the rule
 * that the text mark wins.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as real from '@dmn-workbench/engine';
import * as engine from '../src/engine';
import type { DecisionTable, DmnModel } from '../src/engine';
import { applyOperations, describeChanges } from '../src/proposals';
const emptyTests = () => ({ cases: [] }) as any;
import { exprOf, findByName } from '../src/model-ops';
import { coverage } from '../src/coverage';
import { WB_NAMESPACE, documentVersion, editableElementSources, editableRuleSources, elementSources, readSources, ruleSources, setElementSources } from '../src/sources';
import { sourceBlocks } from '../src/export/doc';
import { toHtml } from '../src/export/doc-html';
import { toMarkdown } from '../src/export/doc-markdown';

const text = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loan = () => engine.parseDmn(text('loan-pre-approval.dmn')).model!;
const apply = (m: DmnModel, ...ops: any[]) => applyOperations(m, emptyTests(), ops);
const table = (m: DmnModel, name: string) => exprOf(findByName(m, name)!) as DecisionTable;
const again = (m: DmnModel) => engine.parseDmn(engine.serializeDmn(m)).model!;
const RISK = 'Credit risk category';
const DOC = { op: 'add_element', kind: 'knowledgeSource', name: 'Credit policy', address: 'https://example.org/policy', version: 'March 2026' };

describe('source data in the file', () => {
  it('a model of version 1.0 has no source data, and a save does not add any', () => {
    const m = loan();
    expect(readSources(m, findByName(m, RISK)!)).toEqual({ element: [], rules: {} });
    expect(engine.serializeDmn(m)).not.toContain('dmnwb');
    expect(engine.serializeDmn(m)).not.toContain(WB_NAMESPACE);
    // a change that has nothing to do with sources does not add the namespace
    apply(m, { op: 'update_rule', decision: RISK, rule: 1, note: 'Policy 4.1: low risk' });
    expect(engine.serializeDmn(m)).not.toContain('dmnwb');
  });

  it('a source with a document, an address and a quote goes to the file and comes back', () => {
    const m = loan();
    apply(m, DOC, { op: 'set_source', decision: RISK, rule: 2, source: { clause: 'Policy 4.2', document: 'Credit policy', href: 'https://example.org/policy#4.2', quote: 'A score from 620 to 720 is "medium" & more' } });
    const xml = engine.serializeDmn(m);
    expect(xml).toContain(`xmlns:dmnwb="${WB_NAMESPACE}"`);
    expect(xml).toContain('<dmnwb:sources>');
    expect(xml).toContain('locationURI="https://example.org/policy"');
    const back = engine.parseDmn(xml);
    expect(back.issues.filter(i => i.severity === 'error')).toEqual([]);
    const el = findByName(back.model!, RISK)!;
    const rule = table(back.model!, RISK).rules[1];
    expect(rule.annotationEntries[0].startsWith('Policy 4.2:')).toBe(true);
    expect(ruleSources(back.model!, el, rule)).toEqual({ mark: 'Policy 4.2', ignored: false, sources: [{ clause: 'Policy 4.2', document: 'Credit policy', documentVersion: 'March 2026', href: 'https://example.org/policy#4.2', quote: 'A score from 620 to 720 is "medium" & more' }] });
    expect(documentVersion(back.model!, findByName(back.model!, 'Credit policy')!)).toBe('March 2026');
    // a second save gives the same text
    expect(engine.serializeDmn(back.model!)).toBe(xml);
  });

  it('a save into the text of the file keeps the rest of the file', () => {
    const original = text('loan-pre-approval.dmn');
    const m = engine.parseDmn(original).model!;
    apply(m, DOC, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', document: 'Credit policy' } });
    const saved = real.serializeDmnInPlace(m, original);
    const back = engine.parseDmn(saved).model!;
    expect(ruleSources(back, findByName(back, RISK)!, table(back, RISK).rules[0]).sources).toEqual([{ clause: 'Policy 4.1', document: 'Credit policy', documentVersion: 'March 2026', href: 'https://example.org/policy' }]);
  });

  it('other extension elements of the element stay', () => {
    const m = loan();
    const el = findByName(m, RISK)!;
    el.extensionElements = { name: 'extensionElements', attributes: {}, children: [{ name: 'other:thing', attributes: { 'xmlns:other': 'urn:other', a: '1' }, children: [] }] };
    apply(m, { op: 'set_source', element: RISK, source: { clause: 'Policy 4', href: 'https://example.org/policy#4' } });
    const back = again(m);
    expect(engine.serializeDmn(back)).toContain('<other:thing');
    expect(elementSources(back, findByName(back, RISK)!).sources).toEqual([{ clause: 'Policy 4', href: 'https://example.org/policy#4' }]);
    // an empty list removes the data and the line, and keeps the other element
    apply(back, { op: 'set_source', element: RISK, sources: [] });
    expect(engine.serializeDmn(back)).toContain('<other:thing');
    expect(engine.serializeDmn(back)).not.toContain('dmnwb:sources');
    expect(findByName(back, RISK)!.description ?? '').not.toContain('Source:');
  });

  it('a clause that ends in a full stop keeps its data', () => {
    const m = loan();
    apply(m, { op: 'set_source', element: RISK, source: { clause: 'Art. 10.', href: 'https://example.org/a#10', quote: 'the words' } });
    const el = findByName(m, RISK)!;
    expect(elementSources(m, el)).toEqual({ sources: [{ clause: 'Art. 10.', href: 'https://example.org/a#10', quote: 'the words' }], ignored: false });
    const back = again(m);
    expect(elementSources(back, findByName(back, RISK)!).sources[0].href).toBe('https://example.org/a#10');
  });

  it('an empty list also removes a source that is a line of text only', () => {
    const m = loan();
    findByName(m, RISK)!.description = 'The risk of the applicant.';
    apply(m, { op: 'set_source', element: RISK, source: 'Policy 4' });
    expect(findByName(m, RISK)!.description).toBe('The risk of the applicant.\n\nSource: Policy 4');
    apply(m, { op: 'set_source', element: RISK, sources: [] });
    expect(findByName(m, RISK)!.description).toBe('The risk of the applicant.');
  });
});

describe('the text mark and the data are written together', () => {
  it('set_source on a rule writes the mark at the start of the note and keeps the rest of the note', () => {
    const m = loan();
    apply(m, { op: 'update_rule', decision: RISK, rule: 1, note: 'Old 1: a good score' });
    apply(m, { op: 'set_source', decision: RISK, rule: 1, sources: [{ clause: 'Policy 4.1', href: 'https://example.org/a' }, { clause: 'Policy 9', quote: 'second' }] });
    expect(table(m, RISK).rules[0].annotationEntries[0]).toBe('Policy 4.1, Policy 9: a good score');
    expect(ruleSources(m, findByName(m, RISK)!, table(m, RISK).rules[0]).sources.map(s => s.clause)).toEqual(['Policy 4.1', 'Policy 9']);
  });

  it('a source that is only a clause is text only: no data is written', () => {
    const m = loan();
    apply(m, { op: 'add_rule', decision: RISK, when: ['< 300', '-'], then: ['"High"'], source: 'Policy 4.9' });
    const rules = table(m, RISK).rules;
    expect(rules[rules.length - 1].annotationEntries[0]).toBe('Policy 4.9:');
    expect(engine.serializeDmn(m)).not.toContain('dmnwb');
  });

  it('the text wins when another tool changes the note', () => {
    const m = loan();
    apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', href: 'https://example.org/a' } });
    table(m, RISK).rules[0].annotationEntries[0] = 'Policy 7: changed by hand';
    const own = ruleSources(m, findByName(m, RISK)!, table(m, RISK).rules[0]);
    expect(own).toEqual({ mark: 'Policy 7', sources: [{ clause: 'Policy 7' }], ignored: true });
    const c = coverage(m, { cases: [] }, [], findByName(m, RISK)!.id);
    expect(c.tables[0].rules[0].source).toBe('Policy 7');
    expect(c.tables[0].rules[0].sources).toBeUndefined();
    expect(c.tables[0].rules[0].sourceDataIgnored).toBe(true);
  });

  it('an element gets a line "Source:" for each source, and a line of a person stays', () => {
    const m = loan();
    findByName(m, RISK)!.description = 'The risk group.\nSource: the old handbook';
    apply(m, DOC, { op: 'set_source', element: RISK, sources: [{ clause: 'Policy 4', document: 'Credit policy' }] });
    expect(findByName(m, RISK)!.description).toBe('The risk group.\nSource: the old handbook\n\nSource: Policy 4');
    expect(elementSources(m, findByName(m, RISK)!).sources).toEqual([{ clause: 'the old handbook' }, { clause: 'Policy 4', document: 'Credit policy', documentVersion: 'March 2026', href: 'https://example.org/policy' }]);
    apply(m, { op: 'set_source', element: RISK, sources: [{ clause: 'Policy 5', document: 'Credit policy' }] });
    expect(findByName(m, RISK)!.description).toBe('The risk group.\nSource: the old handbook\n\nSource: Policy 5');
  });

  it('a copy of a rule gets the data of the rule', () => {
    const m = loan();
    apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', href: 'https://example.org/a' } }, { op: 'duplicate_rule', decision: RISK, rule: 1 });
    expect(ruleSources(m, findByName(m, RISK)!, table(m, RISK).rules[1]).sources).toEqual([{ clause: 'Policy 4.1', href: 'https://example.org/a' }]);
  });

  it('set_table takes a source for each rule', () => {
    const m = loan();
    apply(m, DOC, { op: 'set_table', decision: RISK, inputs: ['Applicant.age'], outputs: ['Credit risk category'], rules: [{ when: ['< 25'], then: ['"High"'], note: 'young', source: { clause: 'Policy 4.3', document: 'Credit policy' } }, { when: ['>= 25'], then: ['"Low"'] }] });
    const t = table(m, RISK);
    expect(t.rules[0].annotationEntries[0]).toBe('Policy 4.3: young');
    expect(ruleSources(m, findByName(m, RISK)!, t.rules[0]).sources[0].document).toBe('Credit policy');
    expect(Object.keys(readSources(m, findByName(m, RISK)!).rules)).toEqual([t.rules[0].id]);
  });

  it('refuses a clause that cannot be a text mark, a document that is not there and an unknown field', () => {
    const m = loan();
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 1, source: 'Art. 4: too much' })).toThrow(/colon/);
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'x'.repeat(61) } })).toThrow(/60 characters/);
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'A', document: 'No such' } })).toThrow(/knowledge source/);
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'A', url: 'https://x' } })).toThrow(/"url"/);
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'A', href: 'ftp://x' } })).toThrow(/http/);
    expect(() => apply(m, { op: 'set_source', decision: RISK, rule: 99, source: 'A' })).toThrow(/Rule 99/);
    expect(() => apply(m, { op: 'set_source', decision: RISK })).toThrow(/needs/);
  });
});

describe('what a reader gets', () => {
  it('the same clause in two documents is two sources', () => {
    const m = loan();
    apply(m, DOC, { op: 'add_element', kind: 'knowledgeSource', name: 'Risk handbook', address: 'https://example.org/handbook' },
      { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Art. 1', document: 'Credit policy' } },
      { op: 'set_source', decision: RISK, rule: 2, source: { clause: 'Art. 1', document: 'Risk handbook' } },
      { op: 'update_rule', decision: RISK, rule: 3, note: 'Art. 1: text only' });
    const uses = coverage(m, { cases: [] }, []).sources.filter(s => s.source === 'Art. 1');
    expect(uses.map(s => [s.document, s.href, s.rules.map(r => r.rule)])).toEqual([
      [undefined, undefined, [3]],
      ['Credit policy', 'https://example.org/policy', [1]],
      ['Risk handbook', 'https://example.org/handbook', [2]],
    ]);
  });

  it('get_coverage has the document and the address of a source, and one list of sources', () => {
    const m = loan();
    apply(m, DOC,
      { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', document: 'Credit policy', quote: 'q' } },
      { op: 'update_rule', decision: RISK, rule: 2, note: 'Policy 4.1: text only' },
      { op: 'set_source', element: RISK, source: { clause: 'Policy 4', document: 'Credit policy' } });
    const c = coverage(m, { cases: [] }, []);
    const t = c.tables.find(x => x.element === RISK)!;
    expect(t.rules[0].sources).toEqual([{ clause: 'Policy 4.1', document: 'Credit policy', documentVersion: 'March 2026', href: 'https://example.org/policy', quote: 'q' }]);
    expect(t.rules[1].source).toBe('Policy 4.1');
    expect(t.rules[1].sources).toBeUndefined();
    const use = c.sources.find(s => s.source === 'Policy 4.1')!;
    expect(use.document).toBe('Credit policy');
    expect(use.href).toBe('https://example.org/policy');
    expect(use.rules).toEqual([{ element: RISK, rule: 1 }, { element: RISK, rule: 2 }]);
    expect(c.elements.find(e => e.element === RISK)!.sources![0].document).toBe('Credit policy');
  });

  it('a proposal names a change of the source data', () => {
    const before = loan();
    apply(before, DOC, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', document: 'Credit policy' } });
    const after = structuredClone(before);
    apply(after, { op: 'set_source', decision: RISK, rule: 1, source: { clause: 'Policy 4.1', document: 'Credit policy', quote: 'new quote' } }, { op: 'set_document', element: 'Credit policy', version: 'April 2026' });
    const texts = describeChanges(before, after, emptyTests(), emptyTests()).map(c => c.text);
    expect(texts).toContain(`${RISK}: the sources change (document, address or quote)`);
    expect(texts).toContain('Credit policy: the address or the version of the document changes');
  });
});

describe('what the editor and the export do with source data', () => {
  it('the editor starts with the data when the text agrees, and with the mark alone when it does not', () => {
    const m = loan();
    apply(m, DOC, { op: 'set_source', decision: RISK, rule: 2, source: { clause: 'Policy 4.2', document: 'Credit policy', quote: 'medium' } });
    const el = findByName(m, RISK)!;
    const ks = findByName(m, 'Credit policy')!;
    expect(editableRuleSources(m, el as any, table(m, RISK).rules[1])).toEqual([{ clause: 'Policy 4.2', document: ks.id, quote: 'medium' }]);
    table(m, RISK).rules[1].annotationEntries[0] = 'Policy 9: other';
    expect(editableRuleSources(m, el as any, table(m, RISK).rules[1])).toEqual([{ clause: 'Policy 9' }]);
  });

  it('with "all", the list of the editor replaces each "Source:" line of the description', () => {
    const m = loan();
    const el = findByName(m, RISK)! as any;
    el.description = 'How risky the applicant is.\nSource: Policy 4';
    expect(editableElementSources(m, el)).toEqual([{ clause: 'Policy 4' }]);
    setElementSources(m, el, [{ clause: 'Policy 5', href: 'https://example.org/5' }], true);
    expect(el.description).toBe('How risky the applicant is.\n\nSource: Policy 5');
    expect(elementSources(m, el).sources).toEqual([{ clause: 'Policy 5', href: 'https://example.org/5' }]);
    setElementSources(m, el, [], true);
    expect(el.description).toBe('How risky the applicant is.');
    expect(engine.serializeDmn(m)).not.toContain('dmnwb:sources');
  });

  it('the documentation has a table of the sources, with a link in HTML and in Markdown', () => {
    const m = loan();
    apply(m, DOC, { op: 'set_source', decision: RISK, rule: 2, source: { clause: 'Policy 4.2', document: 'Credit policy', quote: 'medium' } });
    const blocks = sourceBlocks(m, findByName(m, RISK)!);
    expect(blocks[0]).toEqual({ kind: 'heading', level: 4, text: 'Sources' });
    const html = toHtml(blocks), md = toMarkdown(blocks);
    expect(html).toContain('<a href="https://example.org/policy">Policy 4.2</a>');
    expect(html).toContain('Credit policy, March 2026');
    expect(md).toContain('[Policy 4.2](<https://example.org/policy>)');
    // an element with no source data has no such table
    expect(sourceBlocks(loan(), findByName(loan(), RISK)!)).toEqual([]);
  });

  it('the two worked examples have a document and a link for their clauses', () => {
    for (const [folder, name] of [['psd2-sca-exemptions', 'psd2-sca-exemptions'], ['aws-disaster-recovery', 'disaster-recovery-plan']]) {
      const m = engine.parseDmn(readFileSync(new URL(`../../../examples/${folder}/${name}.dmn`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')).model!;
      const c = coverage(m, emptyTests(), []);
      const rules = c.tables.flatMap(t => t.rules);
      expect(rules.filter(r => r.sourceDataIgnored), folder).toEqual([]);
      const withLink = rules.filter(r => r.sources?.some(d => d.document && d.href));
      // an assumption has no source, and so no link
      expect(withLink.length / rules.filter(r => r.source).length, folder).toBeGreaterThan(0.9);
      for (const d of c.sources.filter(x => x.href)) expect(d.href, folder).toMatch(/^https:\/\/(eur-lex\.europa\.eu|docs\.aws\.amazon\.com)\//);
    }
  });
});
