import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { WIZARD_VERSION } from '@dmn-workbench/wizard';
import { createDecider } from '@dmn-workbench/wizard/decision/decider';
import * as engine from '../src/engine';
import { modelSource, moreTests } from '../src/explore';
import { parseTests, type TestsDoc } from '../src/tests-file';
import { evaluateAll } from '../src/store';
import { connect, createNode } from '../src/model-ops';
import { setElementSources, setRuleSources } from '../src/sources';
import { analyse, choice, teach, type Lesson } from '../src/policy/teach';
import { checkPacket, classify, identity, invent, logicSource, readAnswers, serviceGap, type Packet, type Response } from '../src/policy/questions';
import { runService } from '../src/service-run';
import { questionSheet } from '../src/policy/question-sheet';
import { clauses, impact } from '../src/policy/clauses';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8');
const basket = () => engine.parseDmn(sample('basket-check.dmn')).model!;
const clock = '2026-12-12T12:05:01+01:00';

async function questions() {
  const source = modelSource(basket());
  const info = createDecider(source).decider!.info('Shipping')!;
  const packet: Packet = { name: 'Basket', model: await identity(source), engine: WIZARD_VERSION,
    decision: info.name, result: info.results[0].name, clock, questions: invent(info) };
  checkPacket(packet);
  return packet;
}

describe('questions for the policy owner', () => {
  it('uses the schema for five invented baskets and only includes the questions and identifiers', async () => {
    const packet = await questions();
    expect(packet.questions).toHaveLength(5);
    expect(packet.questions[0].inputs).toHaveProperty('Basket.0.quantity', 1);
    packet.questions[0].title = '</script><img src=x onerror=alert(1)> &';
    const { html, id } = await questionSheet(packet);
    expect(id).toHaveLength(64);
    expect(html).not.toContain('Each line is small');
    expect(html).not.toContain('Large basket');
    expect(html).not.toContain('Lamp');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('fetch(');
    const script = html.match(/<script>([\s\S]+?)<\/script>/)![1];
    expect(html).toContain(`script-src 'sha256-${createHash('sha256').update(script).digest('base64')}'`);
    expect(JSON.parse(html.match(/id="questions">(.+?)<\/script>/)![1])).toEqual({ packet, id });
  });

  it('checks the model, every imported model and line endings', async () => {
    const stamp = await identity({ dmnXml: 'M\r\n', imports: ['C', 'B'] });
    expect(await identity({ dmnXml: 'M\n', imports: ['B', 'C'] })).toBe(stamp);
    expect(await identity({ dmnXml: 'M\n', imports: ['B', 'D'] })).not.toBe(stamp);
    expect(await identity({ dmnXml: 'M\n' })).not.toBe(stamp);
  });

  it('keeps the stamp after a layout change and changes it with the logic', async () => {
    const model = engine.parseDmn(sample('loan-pre-approval.dmn')).model!;
    const stamp = await identity(logicSource(model));
    const moved = structuredClone(model);
    for (const shape of moved.diagrams[0].shapes) shape.bounds = { ...shape.bounds, x: shape.bounds.x + 40 };
    expect(engine.serializeDmn(moved)).not.toBe(engine.serializeDmn(model));
    expect(await identity(logicSource(moved))).toBe(stamp);
    const changed = structuredClone(model);
    const table = changed.drgElements.map((e) => e.kind === 'decision' ? e.expression : undefined).find((x) => x?.kind === 'decisionTable');
    if (table?.kind !== 'decisionTable') throw new Error('The sample has a decision table.');
    table.rules[0].outputEntries[0].text = '"Changed"';
    expect(await identity(logicSource(changed))).not.toBe(stamp);
    expect(await identity(logicSource(model, [basket()]))).not.toBe(stamp);
  });

  it('refuses changed facts and incomplete, duplicate, malformed or oversized returns', async () => {
    const packet = await questions();
    const { id } = await questionSheet(packet);
    const answers = packet.questions.map((q) => ({ id: q.id, text: '10', unclear: false, reason: 'One line' }));
    const raw = { type: 'dmn-policy-answers', version: 1, packet, id, answers };
    const read = (patch: object) => readAnswers(JSON.stringify({ ...raw, ...patch }));
    expect(await read({})).toMatchObject({ answers, packet, id });
    await expect(read({ packet: { ...packet, result: 'Wrong' } })).rejects.toThrow('changed');
    await expect(read({ packet: { ...packet, clock: 'not a date' } })).rejects.toThrow('time');
    await expect(read({ answers: answers.slice(1) })).rejects.toThrow('missing');
    await expect(read({ answers: [...answers, answers[0]] })).rejects.toThrow('one answer');
    await expect(read({ answers: [{ ...answers[0], text: '{"__proto__":1}' }, ...answers.slice(1)] })).rejects.toThrow('one answer');
    await expect(read({ extra: true })).rejects.toThrow('version');
    await expect(readAnswers('x'.repeat(512001))).rejects.toThrow('large');
    expect(() => checkPacket({ ...packet, questions: [packet.questions[0], packet.questions[0]] })).toThrow('unique');
    expect(() => checkPacket({ ...packet, questions: [packet.questions[0], { ...packet.questions[0], id: '2' }] })).toThrow('repeats');
  });

  it('keeps stale and conflicting replies out of a proposal and preserves independent answers', async () => {
    const packet = await questions();
    const reply = (values: string[]): Response => ({ id: '1', packet,
      answers: packet.questions.map((q, i) => ({ id: q.id, text: values[i], unclear: !values[i], reason: 'My reason' })) });
    const first = reply(['10', '', '0', 'null', '25']);
    const second = reply(['20', '', '0', '', '10']);
    const saved = [{ name: 'Saved', inputs: packet.questions[2].inputs, expect: { Shipping: 0 } }];
    const run = (responses: Response[]) => classify(responses, packet.model, saved, clock);
    const rows = run([first, second]);
    expect(rows.map((r) => r.state)).toEqual(['Conflict', 'Unclear', 'Already tested', 'New', 'Conflict',
      'Conflict', 'Unclear', 'Already tested', 'Unclear', 'Conflict']);
    expect(rows[3].test).toMatchObject({ expect: { Shipping: null }, description: 'My reason' });
    expect(rows[0].related).toEqual([{ from: 'Return 2', value: 20 }]);
    expect(rows[5].related).toEqual([{ from: 'Return 1', value: 10 }]);
    expect(rows[2].related).toEqual([{ from: 'Saved', value: 0 }]);
    expect(run([first, first])[5].state).toBe('Repeated');
    // Another Workbench version is a note, not a reason to refuse the answer.
    const older = run([{ ...first, packet: { ...packet, engine: '1.0' } }]);
    expect(older.map((r) => r.state)).toEqual(run([first]).map((r) => r.state));
    expect(older[0]).toMatchObject({ state: 'New', engine: '1.0' });
    expect(run([first])[0].engine).toBeUndefined();
    expect(classify([first], packet.model, saved, '2026-01-02')[0].state).toBe('Stale');
    const stale = classify([first], 'changed', saved);
    expect(stale.every((r) => r.state === 'Stale')).toBe(true);
    // A stale answer keeps its proposed test for an explicit check. An unclear answer has none.
    expect(stale[0].test).toMatchObject({ expect: { Shipping: 10 } });
    expect(stale[1].test).toBeUndefined();
    // A stale answer takes no part in the comparison with the current returns.
    expect(classify([first, { ...second, packet: { ...packet, model: 'changed' } }], packet.model, saved, clock)[0].state).toBe('New');
    expect(classify([first], packet.model, [{ ...saved[0], expect: { Shipping: 4 } }])[2].state).toBe('Conflict');
  });

  it('makes tests of a service with input decisions only when the test run uses that service', async () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Service" namespace="urn:service">
      <inputData id="in_a" name="A"><variable name="A" typeRef="number"/></inputData>
      <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/>
        <informationRequirement><requiredInput href="#in_a"/></informationRequirement>
        <literalExpression><text>A * 10</text></literalExpression></decision>
      <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
        <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
        <informationRequirement><requiredInput href="#in_a"/></informationRequirement>
        <literalExpression><text>Base + A</text></literalExpression></decision>
      <decisionService id="ds" name="Add"><variable name="Add"/>
        <outputDecision href="#d_out"/><inputDecision href="#d_base"/><inputData href="#in_a"/></decisionService>
    </definitions>`;
    const model = engine.parseDmn(xml).model!;
    const decider = createDecider(modelSource(model)).decider!;
    const packet: Packet = { name: 'Add', model: 'm', engine: WIZARD_VERSION, decision: 'Add', result: 'Out', clock,
      questions: [{ id: 'q1', title: 'Question 1', inputs: { A: 1, Base: 4 } }] };
    const [row] = classify([{ id: '1', packet, answers: [{ id: 'q1', text: '5', unclear: false, reason: '' }] }], 'm', [], clock);
    const tests: TestsDoc = { cases: [row.test!], extra: { now: clock } };
    // The answer agrees with the service. The whole model works out Base itself (10), so the same test fails there.
    expect(runService(model, tests, 'Add').cases?.[0].pass).toBe(true);
    expect(evaluateAll(model, tests).results[0].checks.Out).toMatchObject({ actual: 11, pass: false });
    expect(serviceGap(decider.info('Add'), undefined)).toBe('"Add" takes "Base" from each answer. The tests run the whole model, which works out this value itself. In Export, choose "Add" and select Save the choice. Then review the tests again.');
    expect(serviceGap(decider.info('Add'), 'Other')).toContain('choose "Add"');
    expect(serviceGap(decider.info('Add'), 'Add')).toBeUndefined();
    expect(serviceGap(decider.info('Out'), undefined)).toBeUndefined();
  });
});

const lesson: Lesson = {
  name: 'Delivery route',
  fields: [{ name: 'Zone', values: ['A', 'B'] }, { name: 'Express', values: [false, true] }],
  examples: [{ inputs: ['A', false], answer: 'Van' }, { inputs: ['A', true], answer: 'Courier' }],
};

describe('teach one table from contrasts', () => {
  it('finds the shortest contrast, lists gaps and catches contradictions before making a table', () => {
    const report = analyse(lesson);
    expect(report.missing).toEqual([['B', false], ['B', true]]);
    expect(report.contrasts).toEqual([{ left: 1, right: 2, changes: ['Express'] }]);
    const conflict = { ...lesson, examples: [...lesson.examples, { inputs: ['A', true], answer: 'Van' }] };
    expect(() => teach(basket(), conflict)).toThrow('Which fact is missing');
    expect(() => teach(basket(), { ...lesson, examples: [lesson.examples[0], lesson.examples[0]] })).toThrow('Remove one');
    expect(() => teach(basket(), { ...lesson, name: 'Shipping' })).toThrow('in use');
    expect(() => analyse({ ...lesson, fields: [{ name: 'Too many', values: Array.from({ length: 257 }, (_, i) => i) }] })).toThrow('256');
    expect([choice('10'), choice('"10"'), choice('false'), choice('12.5'), choice('No')]).toEqual([10, '10', false, 12.5, 'No']);
  });

  it('round trips the generated table and its two expectations without changing the source or filling gaps', () => {
    const model = basket();
    const before = engine.serializeDmn(model);
    const copy = teach(model, lesson);
    expect(engine.serializeDmn(model)).toBe(before);
    const xml = engine.serializeDmn(copy.model);
    const read = engine.parseDmn(xml).model!;
    const t = parseTests(sample('basket-check.tests.yaml')).doc;
    const tests = moreTests(t, copy.cases);
    expect(t.cases.length).toBe(3);
    expect(tests).toContain('# Test cases for the basket check model.');
    const { results } = evaluateAll(read, parseTests(tests).doc);
    expect(results.map((r) => r.pass)).toEqual([true, true, true, true, true]);
    expect(engine.createEngine(read).evaluate({ Zone: 'B', Express: true }, [lesson.name]).values[lesson.name]).toBeNull();
    expect(xml).toContain('hitPolicy="UNIQUE"');
    expect(copy.decision.expression).toMatchObject({ kind: 'decisionTable', rules: [{}, {}] });
  });
});

describe('follow a clause', () => {
  it('separates the same clause number in different documents and follows the exact rule to cases, assumptions and a service', () => {
    const model = engine.parseDmn(sample('loan-pre-approval.dmn')).model!;
    const tests = parseTests(sample('loan-pre-approval.tests.yaml')).doc;
    const risk = model.drgElements.find((e) => e.id === 'd_risk')!;
    const end = model.drgElements.find((e) => e.id === 'd_pre_approval')!;
    const one = createNode(model, 'knowledgeSource', 'Risk policy');
    const two = createNode(model, 'knowledgeSource', 'Other policy');
    const service = createNode(model, 'decisionService', 'Loan checks');
    if (service.kind !== 'decisionService') throw new Error('Expected a service.');
    service.outputDecisions.push(end.id);
    setRuleSources(model, risk, 0, [{ clause: 'Section 2', document: one.id, quote: 'Check the score.' }]);
    setElementSources(model, end, [{ clause: 'Section 2', document: two.id }]);
    const note = createNode(model, 'textAnnotation', 'Assumption: the score is current.\nSource: Section 3');
    connect(model, note.id, end.id);
    const sources = clauses(model);
    const ref = sources.find((c) => c.source.document === 'Risk policy')!;
    expect(sources.filter((c) => c.source.clause === 'Section 2')).toHaveLength(2);
    expect(sources.find((c) => c.source.clause === 'Section 3')?.references[0].id).toBe(end.id);
    expect(ref.quotes).toEqual(['Check the score.']);
    expect(ref.references).toMatchObject([{ id: risk.id, rule: 1 }]);
    const report = impact(model, tests, evaluateAll(model, tests).results, ref);
    expect(report.downstream.map((e) => e.name)).toEqual(['Pre-approval']);
    expect(report.services.map((e) => e.name)).toEqual(['Loan checks']);
    expect(report.assumptions.some((a) => a.note.includes('score is current'))).toBe(true);
    expect(report.examples.some((e) => e.matches.length)).toBe(true);
    expect(report.examples.some((e) => !e.matches.length && e.expected.includes(end.name))).toBe(true);
  });
});
