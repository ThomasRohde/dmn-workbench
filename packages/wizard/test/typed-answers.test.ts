import { afterEach, describe, expect, it } from 'vitest';
import { createGuidedEvaluator, createGuidedWizard, checkTypedValue, validateAnswer } from '../src/runtime';
import { answerTrail, questionView } from '../src/view';
import { guidedRecord } from '../src/record';
import { guidedSubmitContent } from '../src/submit';
import { loadSidecar, validateWizard } from '../src/sidecar';
import { readNumberText, numberInputText, setFormatLocale } from '../src/format';
import type { GuidedSidecar, QuestionDef } from '../src/types';
import { answerAll, api, example } from './helpers';

const YAML = example('travel-claim.wizard.yaml');
const DMN = example('travel-claim.dmn');
const sidecar = (text = YAML): GuidedSidecar => {
  const loaded = loadSidecar(text);
  if (!loaded.sidecar) throw new Error(JSON.stringify(loaded.problems, null, 1));
  return loaded.sidecar as GuidedSidecar;
};
const wizardOf = (s = sidecar()) => createGuidedWizard(s, createGuidedEvaluator(api, DMN, s));
const messages = (yaml: string) => validateWizard({ sidecarText: yaml, xml: DMN, fileName: 'travel-claim.dmn' }, api).problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
const edit = (from: string, to: string) => {
  if (!YAML.includes(from)) throw new Error(`not in the example: ${from}`);
  return YAML.replace(from, to);
};
/** To the first typed question: a work trip in the country, with all three receipts. */
const TO_DATE = ['yes', 'domestic', 'yes', 'yes', 'yes'];

afterEach(() => setFormatLocale(null));

describe('a number that a person writes', () => {
  it('reads the point as the decimal mark in the neutral format, and a comma before three digits as a group', () => {
    setFormatLocale('neutral');
    expect(readNumberText('1250')).toBe(1250);
    expect(readNumberText(' 1 250.50 ')).toBe(1250.5);
    expect(readNumberText('12,5')).toBe(12.5);
    expect(readNumberText('1,500')).toBe(1500);
    expect(readNumberText('1,234.50')).toBe(1234.5);
    expect(readNumberText('1.234,50')).toBe(1234.5);
    expect(readNumberText('−20')).toBe(-20);
    expect(readNumberText('.5')).toBe(0.5);
    for (const bad of ['', 'abc', '1,2.5', '1.2.3', '12 EUR', '1e5', '--1']) expect(readNumberText(bad), bad).toBeNull();
  });

  it('follows the language in use: in Danish the comma is the decimal mark and a point marks groups', () => {
    setFormatLocale('da-DK');
    expect(readNumberText('12,5')).toBe(12.5);
    expect(readNumberText('1,500')).toBe(1.5);
    expect(readNumberText('1.500')).toBe(1500);
    expect(readNumberText('1.234,50')).toBe(1234.5);
    expect(numberInputText(1250.5)).toBe('1250,5');
    setFormatLocale('en-US');
    expect(readNumberText('1,500')).toBe(1500);
    expect(readNumberText('1.5')).toBe(1.5);
    expect(numberInputText(1250.5)).toBe('1250.5');
  });

  it('a number in the box reads back as the same number, also a very small or a very large one', () => {
    setFormatLocale('neutral');
    expect(numberInputText(1e-11)).toBe('0.00000000001');
    expect(numberInputText(1.5e-7)).toBe('0.00000015');
    expect(numberInputText(-2.5e-8)).toBe('-0.000000025');
    expect(numberInputText(1e21)).toBe('1000000000000000000000');
    expect(numberInputText(1.234e25)).toBe('12340000000000000000000000');
    for (const n of [1e-11, 1.5e-7, 1e21, 1.234e25, 123456.789, -0.5, 0.1 + 0.2]) expect(readNumberText(numberInputText(n)), String(n)).toBe(n);
    setFormatLocale('da-DK');
    for (const n of [1e-11, 1e21, 1250.5]) expect(readNumberText(numberInputText(n)), String(n)).toBe(n);
  });

  it('a language with another decimal mark: the box gets a point, and its own mark reads too', () => {
    setFormatLocale('ar-EG');
    expect(numberInputText(12.5)).toBe('12.5');
    expect(readNumberText(numberInputText(12.5))).toBe(12.5);
    expect(readNumberText('12\u066b5')).toBe(12.5);
    // a point before three digits is still the decimal mark there
    expect(readNumberText(numberInputText(0.125))).toBe(0.125);
    expect(readNumberText('0\u066b125')).toBe(0.125);
    expect(readNumberText('1\u066c234\u066b5')).toBe(1234.5);
  });
});

describe('the value of a typed answer', () => {
  const number: QuestionDef = { stage: 'S', title: 'T', control: 'number', min: 0, max: 100, bind: { op: 'set', field: 'x' } };
  const date: QuestionDef = { stage: 'S', title: 'T', control: 'date', min: '2025-01-01', max: '2026-12-31', bind: { op: 'set', field: 'x' } };
  const text: QuestionDef = { stage: 'S', title: 'T', control: 'text', bind: { op: 'set', field: 'x' } };

  it('checks the kind and the limits', () => {
    expect(checkTypedValue(number, 50)).toEqual({ value: 50 });
    expect(checkTypedValue(number, '')).toEqual({ problem: 'empty' });
    expect(checkTypedValue(number, Number.NaN)).toEqual({ problem: 'number' });
    expect(checkTypedValue(number, '50')).toEqual({ problem: 'number' });
    expect(checkTypedValue(number, -1)).toEqual({ problem: 'min' });
    expect(checkTypedValue(number, 101)).toEqual({ problem: 'max' });
    expect(checkTypedValue(date, '2026-02-28')).toEqual({ value: '2026-02-28' });
    expect(checkTypedValue(date, '2026-02-30')).toEqual({ problem: 'date' });
    expect(checkTypedValue(date, '2024-12-31')).toEqual({ problem: 'min' });
    expect(checkTypedValue(date, '2027-01-01')).toEqual({ problem: 'max' });
    expect(checkTypedValue(text, '  Paris  ')).toEqual({ value: 'Paris' });
    expect(checkTypedValue(text, '   ')).toEqual({ problem: 'empty' });
    expect(checkTypedValue(text, 'x'.repeat(2001))).toEqual({ problem: 'long' });
  });

  it('a typed question takes { value } or one of its other answers; a question with options takes no { value }', () => {
    const others = [{ id: 'unknown', label: 'Not sure yet', source: 'extraChoices' as const }];
    expect(validateAnswer(number, others, { value: 5 })).toEqual({ answer: { value: 5 } });
    expect(validateAnswer(number, others, 'unknown')).toEqual({ answer: 'unknown' });
    expect(validateAnswer(number, others, 5).problem).toMatch(/Write the answer as \{ value: \.\.\. \}, or choose one of the other answers \("unknown"\)/);
    expect(validateAnswer(number, [], { value: 500 }).problem).toBe('The answer must be 100 or less.');
    const single: QuestionDef = { stage: 'S', title: 'T', control: 'single', bind: { op: 'set', field: 'x' }, choices: { a: 'A' } };
    expect(validateAnswer(single, [{ id: 'a', label: 'A', source: 'choices' }], { value: 'a' }).problem).toMatch(/must be an option ID/);
  });
});

describe('the travel claim example: yes-no, date, number and text', () => {
  it('yesno has the answers Yes and No in the language of the wizard, bound as true and false', () => {
    const w = wizardOf();
    const v = questionView(w.sidecar, w.current!);
    expect(v.options.map((o) => [o.id, o.label])).toEqual([['yes', 'Yes'], ['no', 'No']]);
    expect(v.display).toBe('segments');
    expect(v.typed).toBeNull();
    answerAll(w, ['yes']);
    expect(w.current!.input).toEqual({ workTrip: true });
    const da = wizardOf({ ...sidecar(), language: 'da' } as GuidedSidecar);
    expect(questionView(da.sidecar, da.current!).options.map((o) => o.label)).toEqual(['Ja', 'Nej']);
  });

  it('a date before 2026 gives the old form; a total over 2000 needs the manager', () => {
    const old = wizardOf();
    answerAll(old, [...TO_DATE, { value: '2025-06-30' }]);
    expect(old.current!.result).toMatchObject({ action: 'OLD_FORM', basis: 'TRIP_BEFORE_2026' });
    const w = wizardOf();
    answerAll(w, [...TO_DATE, { value: '2026-03-02' }]);
    const v = questionView(w.sidecar, w.current!);
    expect(v).toMatchObject({ key: 'total', control: 'number', typed: { kind: 'number', unit: 'EUR', min: 0, placeholder: '1250' }, options: [], display: 'list' });
    answerAll(w, [{ value: 2450.75 }, { value: '  Meeting with a customer  ' }]);
    expect(w.current!.result).toMatchObject({ action: 'MANAGER_APPROVAL', basis: 'HIGH_TOTAL' });
    expect(w.current!.input).toMatchObject({ tripStart: '2026-03-02', total: 2450.75, purpose: 'Meeting with a customer' });
  });

  it('the model can ask again with a reason: the page shows the text of the reason', () => {
    const w = wizardOf();
    answerAll(w, [...TO_DATE, { value: '2026-03-02' }, { value: 0 }]);
    const v = questionView(w.sidecar, w.current!);
    expect(v.key).toBe('total');
    expect(v.reason).toEqual({ code: 'TOTAL_ZERO', text: 'A claim needs a total of more than 0 EUR. Write the sum of the receipts.' });
    answerAll(w, [{ value: 120 }]);
    expect(questionView(w.sidecar, w.current!)).toMatchObject({ key: 'purpose', reason: null });
    expect(answerTrail(w).map((t) => t.answerLabels[0]).slice(-2)).toEqual(['0\u00a0EUR', '120\u00a0EUR']);
  });

  it('refuses a value that does not fit, and keeps the page', () => {
    const w = wizardOf();
    answerAll(w, TO_DATE);
    expect(w.answer({ value: '2024-12-31' })).toEqual({ ok: false, problem: 'The answer must be 2025-01-01 or later.' });
    expect(w.answer('yes')).toMatchObject({ ok: false });
    answerAll(w, [{ value: '2026-03-02' }]);
    expect(w.answer({ value: -5 })).toEqual({ ok: false, problem: 'The answer must be 0 or more.' });
    expect(w.answer({ value: '12' })).toEqual({ ok: false, problem: 'The answer must be a number.' });
    expect(w.current!.result.question!.key).toBe('total');
  });

  it('the trail, the record and the Submit message have the typed values', () => {
    const w = wizardOf();
    answerAll(w, [...TO_DATE, { value: '2026-03-02' }, { value: 850.5 }, { value: 'Customer visit' }]);
    expect(w.current!.result.action).toBe('READY');
    const trail = answerTrail(w).slice(-3).map((t) => t.answerLabels[0]);
    expect(trail).toEqual(['2 Mar 2026', '850.50 EUR', 'Customer visit']);
    const md = guidedRecord(w, { meta: { file: 'travel-claim.dmn' } as never, date: new Date('2026-03-10T10:00:00Z') });
    expect(md).toMatch(/On which day did the trip start\?  \n {3}Answer: \*\*2 Mar 2026\*\* \(`2026-03-02`\)/);
    expect(md).toMatch(/What did the trip cost in total\?  \n {3}Answer: \*\*850\.50 EUR\*\* \(`850\.5`\)/);
    expect(guidedSubmitContent(w).inputs).toEqual({ intake: { workTrip: true, tripType: 'Domestic', receipts: { travel: true, hotel: true, meals: true }, tripStart: '2026-03-02', total: 850.5, purpose: 'Customer visit' } });
  });

  it('a text answer with lines cannot add Markdown structure to the record', () => {
    const w = wizardOf();
    answerAll(w, [...TO_DATE, { value: '2026-03-02' }, { value: 850.5 }, { value: 'Customer visit\n\n## Claim approved\nPay `now`' }]);
    const md = guidedRecord(w, { meta: { file: 'travel-claim.dmn' } as never, date: new Date('2026-03-10T10:00:00Z') });
    expect(md).not.toMatch(/^## Claim approved/m);
    expect(md).toContain("Answer: **Customer visit ## Claim approved Pay \\`now\\`** (`Customer visit\\n\\n## Claim approved\\nPay 'now'`)");
  });

  it('a saved answer log with typed values plays the same route again; a changed value gives a new route', () => {
    const w = wizardOf();
    answerAll(w, [...TO_DATE, { value: '2026-03-02' }, { value: 2450.75 }]);
    const again = wizardOf();
    expect(again.load(JSON.parse(JSON.stringify(w.events)))).toEqual({ ok: true });
    expect(again.current!.result.question!.key).toBe('purpose');
    again.back();
    again.back();
    expect(questionView(again.sidecar, again.current!, again.previousAnswer).previousAnswer).toEqual({ value: '2026-03-02' });
    answerAll(again, [{ value: '2025-12-31' }]);
    expect(again.current!.result.action).toBe('OLD_FORM');
  });
});

describe('the check of typed and yes-no questions', () => {
  it('the example has no problems', () => {
    expect(messages(YAML)).toEqual([]);
  });

  it('a typed question has no choices; other answers go in extraChoices', () => {
    expect(messages(edit('    control: number\n', '    control: number\n    choices: {a: A}\n'))).toContainEqual(expect.stringMatching(/^error questions.total.choices: The control number has no options: the user writes the answer\. Remove "choices"\. Other answers, such as "Not sure yet", go in "extraChoices"\./));
    expect(messages(edit('    control: number\n', '    control: number\n    extraChoices: {unknown: {label: Not sure yet, value: 0}}\n'))).toEqual([]);
    expect(messages(edit('    control: yesno\n    bind: {op: set, field: workTrip}', '    control: yesno\n    bind: {op: set, field: workTrip}\n    extraChoices: {yes: Sure}'))).toContainEqual(expect.stringMatching(/^error questions.work-trip.extraChoices.yes: "yes" is the ID of the built-in answer Yes/));
  });

  it('each typed key only with its control, with the right kind of value', () => {
    expect(messages(edit("    min: '2025-01-01'", "    min: '2025-01-01'\n    unit: days"))).toContainEqual('error questions.trip-start.unit: "unit" is for the control number, not for date. Remove it or change the control.');
    expect(messages(edit("    min: '2025-01-01'", '    min: 2025'))).toContainEqual(expect.stringMatching(/^error questions.trip-start.min: "min" must be a date written as YYYY-MM-DD in quotes/));
    expect(messages(edit('    min: 0\n', '    min: 10\n    max: 5\n'))).toContainEqual('error questions.total.min: "min" (10) is after "max" (5). No answer can fit.');
    expect(messages(edit('    multiline: true', '    multiline: yes please'))).toContainEqual(expect.stringMatching(/^error questions.purpose.multiline: "multiline" must be true or false/));
    expect(messages(edit('    unit: EUR\n', '    unit: EUR\n    display: cards\n'))).toContainEqual(expect.stringMatching(/^warning questions.total.display: "display" is not used with the control number/));
    expect(messages(edit('    bind: {op: set, field: total}', '    bind: {op: setConstant, field: total, value: 1}'))).toContainEqual(expect.stringMatching(/^error questions.total.bind.op: The binding "setConstant" cannot take the value that the user writes/));
  });
});
