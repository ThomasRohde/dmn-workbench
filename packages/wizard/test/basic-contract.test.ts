/** `model.contract: basic`: a guided wizard for any model. The intake decision returns only action, question and modelVersion. */
import { describe, expect, it } from 'vitest';
import { routeOutline } from '../src/outline';
import { guidedRecord } from '../src/record';
import { contractResult, createGuidedEvaluator, createGuidedWizard, readGuidedResult } from '../src/runtime';
import { loadSidecar } from '../src/sidecar';
import { guidedSubmitContent } from '../src/submit';
import { labelsOf, presentationOf, type GuidedSidecar } from '../src/types';
import { validateWizard } from '../src/sidecar';
import { questionView, resultView } from '../src/view';
import { answerAll, api, example, reportSidecar } from './helpers';

const TRAVEL_YAML = example('travel-claim.wizard.yaml');
const TRAVEL_DMN = example('travel-claim.dmn');

function travelSidecar(): GuidedSidecar {
  const loaded = loadSidecar(TRAVEL_YAML);
  if (!loaded.sidecar) throw new Error(JSON.stringify(loaded.problems, null, 1));
  return loaded.sidecar as GuidedSidecar;
}
const travelWizard = (s = travelSidecar()) => createGuidedWizard(s, createGuidedEvaluator(api, TRAVEL_DMN, s));

/** The problems of a sidecar text: YAML, shape, and the check against the model. */
const problems = (yaml: string, xml = TRAVEL_DMN, fileName = 'travel-claim.dmn') => validateWizard({ sidecarText: yaml, xml, fileName }, api).problems;
const messages = (yaml: string) => problems(yaml).map((p) => `${p.severity} ${p.path}: ${p.message}`);

describe('the result of the intake decision with contract basic', () => {
  const s = travelSidecar();
  const ask = (question: unknown, more: Record<string, unknown> = {}) => readGuidedResult({ action: 'ASK', question, modelVersion: '1.1', ...more }, s);

  it('needs only action, question and modelVersion; the loop item is question.item', () => {
    const r = ask({ key: 'receipt', item: 'hotel' });
    expect(r.problem).toBeUndefined();
    expect(r.result!.question).toEqual({ key: 'receipt', candidateId: 'hotel', gateId: null, optionIds: null });
    expect(r.result!.candidateFindings).toEqual([]);
  });

  it('refuses a design or a check, and says where the loop item goes', () => {
    expect(ask({ key: 'receipt', candidateId: 'c1' }).problem).toMatch(/question\.candidateId" belongs to the contract review.*question\.item/);
    expect(ask({ key: 'receipt', item: 3 }).problem).toMatch(/"question\.item" must be a text or null/);
  });

  it('takes "reason" as the reason of the result, and "progress"', () => {
    const r = readGuidedResult({ action: 'READY', question: null, modelVersion: '1.1', reason: 'ALL_RECEIPTS', progress: { remaining: 0 } }, s);
    expect(r.result!.basis).toBe('ALL_RECEIPTS');
    expect(r.result!.progress).toEqual({ remaining: 0 });
    expect(readGuidedResult({ action: 'READY', question: null, modelVersion: '1.1', reason: 4 }, s).problem).toMatch(/"reason" must be a text/);
  });

  it('a message to a tool has the fields of the contract basic only', () => {
    const r = ask({ key: 'receipt', item: 'hotel' }, { progress: { remaining: 2 } }).result!;
    expect(contractResult(s, r)).toEqual({ action: 'ASK', question: { key: 'receipt', item: 'hotel', optionIds: null }, modelVersion: '1.1', progress: { remaining: 2 } });
  });

  it('the contract review still needs its fields', () => {
    expect(readGuidedResult({ action: 'ASK', question: { key: 'schedule-needed' }, modelVersion: '1.0' }, reportSidecar()).problem).toMatch(/"validation" must be SELF_REPORTED/);
  });
});

describe('the travel claim example (contract basic)', () => {
  it('has no problem', () => {
    expect(messages(TRAVEL_YAML)).toEqual([]);
  });

  it('asks for a receipt for each cost: the cost is the loop item, and the answer goes into a map', () => {
    const w = travelWizard();
    answerAll(w, ['yes', 'international', 'yes', 'no']);
    const v = questionView(w.sidecar, w.current!);
    expect(v).toMatchObject({ key: 'receipt', title: 'Do you have a receipt for Meals?', designLabel: 'Meals', names: { design: true, check: false }, why: null, source: '', help: '' });
    expect(w.current!.input).toEqual({ workTrip: true, tripType: 'International', receipts: { travel: true, hotel: false } });
    expect(w.events.map((e) => e.question)).toEqual([
      ['work-trip', null, null],
      ['trip-type', null, null],
      ['receipt', 'travel', null],
      ['receipt', 'hotel', null],
    ]);
    answerAll(w, ['yes', 'yes']);
    expect(resultView(w)).toMatchObject({ action: 'RECEIPTS_MISSING', basis: { code: 'MISSING_RECEIPTS', text: 'At least one cost of the trip has no receipt.' }, designs: [], preferred: null });
  });

  it('a saved answer log plays the same route again', () => {
    const w = travelWizard();
    answerAll(w, ['yes', 'domestic', 'yes', 'yes', 'yes', { value: '2026-03-02' }, { value: 850.5 }, { value: 'Customer visit' }]);
    expect(w.current!.result.action).toBe('READY');
    const again = travelWizard();
    expect(again.load(JSON.parse(JSON.stringify(w.events)))).toEqual({ ok: true });
    expect(again.current!.result.action).toBe('READY');
  });

  it('the outline shows each receipt as a line with its answer: one question for each item needs no group', () => {
    const w = travelWizard();
    answerAll(w, ['yes', 'domestic', 'yes', 'no']);
    const part = routeOutline(w).parts.find((p) => p.title === 'Receipts')!;
    expect(part.items.map((it) => (it.kind === 'line' ? [it.line.label, it.line.answer, it.line.state] : ['group']))).toEqual([
      ['Train, flight or car', 'Yes', 'done'],
      ['Hotel', 'No', 'done'],
      ['Meals', '', 'now'],
    ]);
  });

  it('the record has the reason and the answers, but no designs and no approval', () => {
    const w = travelWizard();
    answerAll(w, ['yes', 'domestic', 'yes', 'no', 'yes']);
    const md = guidedRecord(w, { date: new Date('2026-12-08T10:00:00Z') });
    expect(md).toMatch(/^# Is my travel claim ready\?/);
    expect(md).toMatch(/- Why this result: At least one cost of the trip has no receipt\. \(`MISSING_RECEIPTS`\)/);
    expect(md).toMatch(/\| Answers are \| declared by the user, not verified \|/);
    expect(md).toMatch(/Receipts: Do you have a receipt for Hotel\?  \n {3}Answer: \*\*No\*\*/);
    expect(md).not.toMatch(/Approval|Designs|Preferred design/);
  });

  it('the Submit message has the result as the contract basic has it', () => {
    const w = travelWizard();
    answerAll(w, ['no']);
    const content = guidedSubmitContent(w);
    expect(content.decisions).toEqual({ 'Travel claim guide': { action: 'NOT_A_WORK_TRIP', question: null, modelVersion: '1.1', reason: 'PRIVATE_TRIP' } });
    expect(content.inputs).toEqual({ intake: { workTrip: false } });
  });
});

describe('the texts of presentation', () => {
  it('only the title is necessary; the other texts come from the built-in words', () => {
    const s = travelSidecar();
    expect(presentationOf(s)).toEqual({
      title: 'Is my travel claim ready?',
      intro: expect.stringMatching(/^Answer a few questions/),
      disclaimer: 'Example only. The answers are your statements.',
      helpDisclosure: 'More help',
      whyTitle: 'Why we ask',
      sourceLabel: 'Source',
      conditionsTitle: 'Before you answer',
      back: 'Back',
      restart: 'Start again',
    });
    expect(presentationOf({ ...s, language: 'da' } as GuidedSidecar).whyTitle).toBe('Hvorfor vi spørger');
    expect(labelsOf({ ...s, language: 'de' } as GuidedSidecar).conditionsTitle).toBe('Bevor Sie antworten');
  });

  it('a text of presentation wins over the built-in word, and a word of labels wins over both', () => {
    const report = reportSidecar();
    expect(presentationOf(report).whyTitle).toBe(report.presentation.whyTitle);
    const own = { ...report, presentation: { ...report.presentation, back: 'Go back', restart: 'From the start' } } as GuidedSidecar;
    expect(presentationOf(own)).toMatchObject({ back: 'Go back', restart: 'From the start' });
    expect(presentationOf({ ...own, labels: { back: 'Previous', whyTitle: 'Reason' } } as GuidedSidecar)).toMatchObject({ back: 'Previous', restart: 'From the start', whyTitle: 'Reason' });
  });
});

describe('the check of a sidecar with contract basic', () => {
  const edit = (from: string, to: string) => {
    expect(TRAVEL_YAML).toContain(from);
    return TRAVEL_YAML.replace(from, to);
  };

  it('refuses a contract that does not exist', () => {
    expect(messages(edit('  contract: basic\n', '  contract: simple\n'))).toContainEqual(expect.stringMatching(/^error model.contract: "contract" must be review or basic/));
  });

  it('refuses the bindings of designs, and explains which bindings to use', () => {
    const out = messages(edit('bind: {op: set, field: tripType}', 'bind: {op: setCandidate, field: tripType}'));
    expect(out).toContainEqual(expect.stringMatching(/^error questions.trip-type.bind.op: The binding "setCandidate" is for the designs of the contract review.*set, setConstant or setMapValue/));
  });

  it('refuses setMapValue without contract basic', () => {
    const out = messages(edit('  contract: basic\n', '  formalDecision: Costs of the trip\n'));
    expect(out).toContainEqual(expect.stringMatching(/^error questions.receipt.bind.op: The binding "setMapValue" is for the loop items of the contract basic/));
    expect(out).toContainEqual(expect.stringMatching(/^warning itemLabels: "itemLabels" is for the contract basic/));
  });

  it('needs keyFrom: question.item for setMapValue', () => {
    expect(messages(edit('keyFrom: question.item', 'keyFrom: question.gateId'))).toContainEqual(expect.stringMatching(/^error questions.receipt.bind.keyFrom: The binding "setMapValue" needs "keyFrom: question.item"/));
  });

  it('warns about the keys of a review, and about {design} in a question text', () => {
    const out = messages(edit('itemLabels:', 'candidateKinds:\n  x: X\nitemLabels:').replace('title: Do you have a receipt for {item}?', 'title: Do you have a receipt for {design}?'));
    expect(out).toContainEqual(expect.stringMatching(/^warning candidateKinds: "candidateKinds" is for the contract review/));
    expect(out).toContainEqual(expect.stringMatching(/^warning questions.receipt.title: "\{design\}" is not filled in: with "contract: basic" a question text can use only \{item\}/));
  });

  it('says that labelsFrom of a review is not for the contract basic', () => {
    const out = messages(edit("    choices:\n      domestic:", '    choicesFrom: question.optionIds\n    labelsFrom: candidateKinds\n    choices:\n      domestic:'));
    expect(out).toContainEqual(expect.stringMatching(/^error questions.trip-type.labelsFrom: "candidateKinds" is for the contract review.*labelsFrom: itemLabels/));
  });

  it('the review still needs candidates: [] at the start; basic does not', () => {
    expect(messages(TRAVEL_YAML).some((m) => m.includes('candidates'))).toBe(false);
    const report = example('example-report-delivery.wizard.yaml').replace('candidates: []', 'other: 1');
    expect(problems(report, example('example-report-delivery.dmn'), 'example-report-delivery.dmn').map((p) => p.path)).toContain('replay.initial.candidates');
  });
});
