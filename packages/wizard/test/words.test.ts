/**
 * The built-in words of the wizard: the word list of each language, the key `language`, a label
 * with an empty text in a guided wizard, and labels for the fields of a group result.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { dropIndex } from '../src/drag';
import { createFormWizard } from '../src/form';
import { rangeHint, sentenceList } from '../src/format';
import { formRecord } from '../src/record';
import { loadSidecar, validateWizard } from '../src/sidecar';
import { DEFAULT_LABELS, LABELS_THAT_CAN_BE_EMPTY, LANGUAGES, labelsOf, languageOf, type FormSidecar, type GuidedSidecar } from '../src/types';
import { shapeOf } from '../src/value-shape';
import { WORD_LISTS } from '../src/words';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api, example } from './helpers';

const FLEET_DMN = example('fleet-insurance.dmn');
const FLEET_YAML = example('fleet-insurance.wizard.yaml');
const CASES = parse(example('fleet-insurance.tests.yaml')).cases as { name: string; inputs: Record<string, unknown> }[];
const names = (text: string) => [...text.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]).sort();
const fleet = (change: (d: Record<string, any>) => void = () => {}) => {
  const data = parse(FLEET_YAML);
  change(data);
  return loadSidecar(stringify(data));
};
const loan = (extra: string) => validateWizard({ sidecarText: `${LOAN_YAML}\n${extra}\n`, xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
const report = (change: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  change(data);
  return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
};

describe('the word lists', () => {
  it('there is one word list for each language but English', () => {
    expect(Object.keys(WORD_LISTS).sort()).toEqual(Object.keys(LANGUAGES).filter((k) => k !== 'en').sort());
  });

  for (const [language, words] of Object.entries(WORD_LISTS)) {
    it(`${language}: every word is there, and no other`, () => {
      expect(Object.keys(words).sort()).toEqual(Object.keys(DEFAULT_LABELS).sort());
      for (const [key, text] of Object.entries(words)) expect(text.trim(), key).not.toBe('');
    });

    it(`${language}: a text keeps the names in braces of the English text`, () => {
      for (const key of Object.keys(DEFAULT_LABELS) as (keyof typeof DEFAULT_LABELS)[]) expect(names(words[key]), key).toEqual(names(DEFAULT_LABELS[key]));
    });
  }

  it('the labels that can be empty are labels', () => {
    for (const key of LABELS_THAT_CAN_BE_EMPTY) expect(DEFAULT_LABELS[key]).toBeTruthy();
  });
});

describe('the key language', () => {
  it('reads the language, with a region and with the other codes for Norwegian', () => {
    expect(languageOf(null)).toBe('en');
    expect(languageOf({ language: 'da' } as FormSidecar)).toBe('da');
    expect(languageOf({ language: 'da-DK' } as FormSidecar)).toBe('da');
    expect(languageOf({ language: 'DE_at' } as FormSidecar)).toBe('de');
    expect(languageOf({ language: 'no' } as FormSidecar)).toBe('nb');
    expect(languageOf({ language: 'nn-NO' } as FormSidecar)).toBe('nb');
    expect(languageOf({ language: 'fr' } as FormSidecar)).toBe('en');
    expect(languageOf({ language: 7 } as unknown as FormSidecar)).toBe('en');
  });

  it('the word list gives the words, the texts of presentation win over it, and labels win over all', () => {
    expect(labelsOf(null).next).toBe('Next');
    expect(labelsOf({ language: 'da' } as FormSidecar).next).toBe('Næste');
    expect(labelsOf({ language: 'da', presentation: { next: 'Videre' } } as FormSidecar).next).toBe('Videre');
    expect(labelsOf({ language: 'da', presentation: { next: 'Videre' }, labels: { next: 'Frem' } } as FormSidecar).next).toBe('Frem');
    // a word that the sidecar does not set comes from the word list
    expect(labelsOf({ language: 'sv', labels: { next: 'Fram' } } as FormSidecar).back).toBe('Tillbaka');
    expect(labelsOf({ language: 'fr' } as FormSidecar).next).toBe('Next');
  });

  it('the validator takes the key, and warns for a language with no word list', () => {
    expect(loan('language: da').problems).toEqual([]);
    expect(loan('language: de-CH').problems).toEqual([]);
    expect(loan('language: en').problems).toEqual([]);
    const other = loan('language: fr');
    expect(other.ok).toBe(true);
    expect(other.problems).toEqual([expect.objectContaining({ severity: 'warning', path: 'language', message: expect.stringMatching(/no word list for the language "fr".*en, da, sv, nb, de/) })]);
    expect(loan('language: 7').ok).toBe(false);
    expect(report((d) => (d.language = 'sv')).problems).toEqual([]);
  });

  it('a form wizard says its own sentences in the language', () => {
    const w = createFormWizard(api, FLEET_DMN, { schemaVersion: 1, mode: 'form', language: 'da' } as unknown as FormSidecar);
    expect(w.intro().lead).toMatch(/^Besvar 3 trin, og få et forslag til svar for ".+" med begrundelsen for det\.$/);
    const steps = w.intro().steps.map((s) => s.needs).join(' | ');
    expect(steps).toMatch(/ og /);
    expect(steps).not.toMatch(/ and /);
    const hints = w.plan.steps.flatMap((s) => s.root.children.map((c) => c.hint)).filter(Boolean);
    expect(hints.length).toBeGreaterThan(0);
    for (const hint of hints) expect(hint).not.toMatch(/\b(From|or more|More than|Less than|or less)\b/);
  });

  it('hints for allowed values, and a list in a sentence', () => {
    const da = WORD_LISTS.da;
    expect(rangeHint('[0..12]', da)).toBe('Fra 0 til 12');
    expect(rangeHint('(0..1]', da)).toBe('Mere end 0 og op til 1');
    expect(rangeHint('[0..1)', da)).toBe('Fra 0, mindre end 1');
    expect(rangeHint('(0..1)', da)).toBe('Mere end 0, mindre end 1');
    expect(rangeHint('>= 0', da)).toBe('0 eller mere');
    expect(rangeHint('< 100', WORD_LISTS.de)).toBe('Weniger als 100');
    expect(rangeHint('[0..1)')).toBe('From 0, less than 1');
    expect(sentenceList(['a', 'b', 'c'], 'og')).toBe('a, b og c');
  });

  it('German keeps the capital letter of a noun in a sentence', () => {
    const steps = [{ input: 'Fleet', fields: { vehicles: { label: 'Fahrzeuge', itemName: 'Fahrzeug' }, drivers: { label: 'Fahrer' } } }];
    const de = createFormWizard(api, FLEET_DMN, { schemaVersion: 1, mode: 'form', language: 'de', steps } as unknown as FormSidecar);
    const en = createFormWizard(api, FLEET_DMN, { schemaVersion: 1, mode: 'form', steps } as unknown as FormSidecar);
    for (const w of [de, en]) {
      w.setExample({ name: CASES[0].name, values: CASES[0].inputs });
      w.useExample();
    }
    const index = de.plan.steps.findIndex((s) => s.input === 'Fleet');
    expect(de.stepSummary(index)).toMatch(/\d Fahrzeuge · \d Fahrer/);
    expect(en.stepSummary(index)).toMatch(/\d fahrzeuge · \d fahrer/);
  });

  it('true and false read in the language, and the key of results.values stays Yes and No', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="Adult" namespace="urn:test:adult">
  <inputData id="i" name="Age"><variable name="Age" typeRef="number"/></inputData>
  <decision id="a" name="Is adult"><variable name="Is adult" typeRef="boolean"/><informationRequirement><requiredInput href="#i"/></informationRequirement>
    <literalExpression><text>Age &gt;= 18</text></literalExpression></decision>
</definitions>`;
    const side = { schemaVersion: 1, mode: 'form', language: 'da', results: { values: { Yes: { message: 'Voksen.' } } } } as unknown as FormSidecar;
    const w = createFormWizard(api, xml, side);
    w.start();
    w.setValue('Age', [], 20);
    w.next();
    const r = w.result();
    expect(r.title).toBe('Ja');
    expect(r.valueText).toBe('Yes');
    expect(r.message).toBe('Voksen.');
  });
});

describe('a label with an empty text', () => {
  it('a guided wizard takes an empty text for a heading or a note, and leaves the line out', () => {
    const guided = { ...(loadSidecar(REPORT_YAML).sidecar as GuidedSidecar), labels: { nextStep: '', noChecks: '', confirm: '' } };
    const L = labelsOf(guided);
    expect(L.nextStep).toBe('');
    expect(L.noChecks).toBe('');
    // a button always has its word
    expect(L.confirm).toBe('Confirm');
  });

  it('a form wizard does not: the built-in word stays', () => {
    expect(labelsOf({ schemaVersion: 1, mode: 'form', labels: { reasons: '' } } as unknown as FormSidecar).reasons).toBe(DEFAULT_LABELS.reasons);
  });

  it('the validator takes the empty text only where the page can leave the line out', () => {
    expect(report((d) => (d.labels = { nextStep: '', answers: '' })).problems).toEqual([]);
    const button = report((d) => (d.labels = { confirm: '' }));
    expect(button.ok).toBe(false);
    expect(button.problems[0]).toMatchObject({ severity: 'error', path: 'labels.confirm' });
    const form = loan('labels:\n  reasons: ""');
    expect(form.ok).toBe(false);
    expect(form.problems[0]).toMatchObject({ severity: 'error', path: 'labels.reasons' });
  });
});

describe('labels for the fields of a group result', () => {
  const side = () =>
    fleet((d) => {
      d.results.fields = { 'first due': 'First payment', 'Quote summary.company age': 'Age of the company', 'Payment schedule.amount': 'To pay', line: 'Each vehicle' };
    });

  it('the validator takes results.fields as a map of texts', () => {
    expect(side().problems).toEqual([]);
    const wrong = fleet((d) => (d.results.fields = { line: 7 }));
    expect(wrong.problems[0]).toMatchObject({ severity: 'error', path: 'results.fields.line' });
    expect(fleet((d) => (d.results.fields = ['line'])).problems[0]).toMatchObject({ severity: 'error', path: 'results.fields' });
  });

  it('the place with the decision wins, then the name of the field', () => {
    const w = createFormWizard(api, FLEET_DMN, side().sidecar as FormSidecar);
    expect(w.labelAt(['Quote summary', 'company age'])).toBe('Age of the company');
    expect(w.labelAt(['Quote summary', 'first due'])).toBe('First payment');
    expect(w.labelAt(['Payment schedule', 'amount'])).toBe('To pay');
    expect(w.labelAt(['Vehicle premiums', 'amount'])).toBeUndefined();
    expect(w.labelAt(['Quote summary', 'start day'])).toBeUndefined();
    expect(w.labelAt(['Quote summary'])).toBeUndefined();
    expect(createFormWizard(api, FLEET_DMN, null).labelAt(['Quote summary', 'line'])).toBeUndefined();
  });

  it('the result page and the record use the labels', () => {
    const w = createFormWizard(api, FLEET_DMN, side().sidecar as FormSidecar);
    w.setExample({ name: CASES[0].name, values: CASES[0].inputs });
    w.useExample();
    for (let i = 0; i < w.plan.steps.length; i++) expect(w.next()).toEqual({ ok: true });
    const r = w.result();
    expect(r.headline!.fields.map((f) => f.label)).toEqual(['Decision', 'First payment', 'Last due']);
    const shape = shapeOf(r.headline!.rest as never, {}, { path: [r.decision], label: (p) => w.labelAt(p) });
    expect(shape.kind === 'group' && shape.rows.map((row) => row.label)).toEqual(expect.arrayContaining(['Each vehicle', 'Age of the company', 'Start day']));
    const schedule = r.reasons.find((x) => x.name === 'Payment schedule')!;
    const table = shapeOf(schedule.json as never, {}, { path: [schedule.name], label: (p) => w.labelAt(p) });
    expect(table.kind === 'table' && table.columns.map((c) => c.label)).toContain('To pay');
    const record = formRecord(w, { date: new Date('2026-12-01T10:00:00Z') } as never);
    expect(record).toMatch(/- First payment: /);
    expect(record).toMatch(/- Age of the company: /);
    expect(record).toMatch(/\| To pay \|/);
    expect(record).not.toMatch(/- Company age: /);
  });
});

describe('moving an item with the mouse', () => {
  it('an item lands before the first item whose middle is under the pointer', () => {
    const middles = [10, 30, 50, 70];
    expect(dropIndex(middles, 0, 5)).toBe(0);
    expect(dropIndex(middles, 0, 35)).toBe(1);
    expect(dropIndex(middles, 0, 55)).toBe(2);
    expect(dropIndex(middles, 0, 500)).toBe(3);
    expect(dropIndex(middles, 3, 0)).toBe(0);
    expect(dropIndex(middles, 3, 45)).toBe(2);
    expect(dropIndex(middles, 2, 45)).toBe(2);
    expect(dropIndex(middles, 2, 60)).toBe(2);
  });
});
