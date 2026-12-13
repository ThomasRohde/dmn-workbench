import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createDecider } from '../src/decision/decider';
import { challenge, usedBy } from '../src/decision/challenge';
import { fieldOf, firstChange, replaceField, search, splitLine } from '../src/decision/explore';
import { runCli } from '../src/cli';
import { changedText, wanted } from '../src/cli-explore';
import { readTestCases } from '../src/compile';

const samples = fileURLToPath(new URL('../../workbench/samples/', import.meta.url));
const file = join(samples, 'basket-check.dmn');
const text = readFileSync(file, 'utf8');
const read = (s: string) => readTestCases(readFileSync(join(samples, s + '.tests.yaml'), 'utf8')).cases;
const cases = read('basket-check');
const source = { dmnXml: text, decisions: ['Shipping'] };
const decider = createDecider(source).decider!;
const now = '2026-12-12T10:00:00Z';
const cups = cases[2].inputs;
const name = 'Basket[1].quantity';
const pick = ['--decision', 'Shipping', '--case', cases[2].name];
async function cli(...args: string[]) {
  const out: string[] = [], err: string[] = [];
  const code = await runCli([...args, '--json'], { out: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, data: out.length ? JSON.parse(out.join('')) : null, err };
}

describe('one change at a time', () => {
  it('finds the first different list item and respects partial test expectations', () => {
    const field = fieldOf(cups, name);
    const changed = replaceField(cups, field.path, 10);
    expect(firstChange(cups, changed)).toMatchObject({ name, value: 12, after: 10 });
    expect(firstChange({ a: [null] }, { a: [null, 2] }, true)?.name).toBe('a[2]');
    expect(firstChange({ b: 4 }, { a: [5], b: 4 }, true)).toBeUndefined();
    expect(firstChange({ b: 4 }, { a: [5], b: 4 })?.name).toBe('a');
    expect(firstChange([1, 2], { 0: 1, 1: 2 })).toBeDefined();
    expect(() => fieldOf({ a: { b: 1 }, 'a.b': 2 }, 'a.b')).toThrow('Two fields');
    expect(() => replaceField({}, ['__proto__', 'x'], 1)).toThrow('Check');
    expect(() => splitLine(cups, field, 12, 1)).toThrow('add up');
    expect(fieldOf(cups, name).value).toBe(12);
  });

  it('runs all ordered splits, compares equal totals and never writes to the original case', () => {
    const report = search(decider, 'Shipping', cups, now, { name, from: 2, to: 50, step: 1, split: true });
    expect(report).toMatchObject({ tried: 1225, changed: 55, errors: 0, skipped: 0,
      first: { value: 11, parts: [1, 10], before: { result: { Shipping: 25 } }, after: { result: { Shipping: 10 } } } });
    expect(cups).toEqual({ Basket: [{ product: 'Cup', price: 4, quantity: 12 }] });
  });

  it('keeps other inputs fixed, uses a decimal step and reports limits honestly', () => {
    const report = search(decider, 'Shipping', cups, now, { name, from: 9.8, to: 10.1, step: 0.1, want: { Shipping: 25 } });
    expect(report).toMatchObject({ tried: 4, matches: 1, first: { value: 10.1 } });
    expect(fieldOf(report.first!.to, 'Basket[1].price').value).toBe(4);
    expect(() => search(decider, 'Shipping', cups, now, { name, from: 1, to: 10000, step: 1 })).toThrow('5000');
    expect(() => search(decider, 'Shipping', cups, now, { name, from: 2, to: 150, step: 1, split: true })).toThrow('smaller range');
    expect(() => search(decider, 'Shipping', cups, now, { name, from: 1, to: 10, step: 0 })).toThrow('positive');
    const incomplete = search(decider, 'Shipping', { Basket: [{ quantity: 3 }] }, now, { name, from: 1, to: 3, step: 1 });
    expect(incomplete.skipped + incomplete.errors).toBe(3);
    expect(incomplete.first).toBeUndefined();
  });

  it('runs a direct split, a search and a reversal from the command', async () => {
    const pair = await cli('explore', file, ...pick, '--set', name + '=12', '--split', name + '=6+6');
    expect(pair).toMatchObject({ code: 0, data: { before: { result: { Shipping: 25 } }, after: { result: { Shipping: 10 } } } });
    const sweep = await cli('explore', file, ...pick, '--vary', name + '=2..15', '--split', name);
    expect(sweep.data.report.first.parts).toEqual([1, 10]);
    const want = await cli('explore', file, ...pick, '--vary', name + '=1..12', '--want', '25');
    expect(want.data.report.first.value).toBe(11);
    const order = await cli('explore', file, '--decision', 'Line totals', '--reverse', 'Basket');
    expect(order.data.difference).toMatchObject({ name: 'Line totals[1]', value: 120, after: 90 });
    expect((await cli('explore', file, ...pick, '--split', name + '=1+6')).code).not.toBe(0);
  });

  it('reads --want as the value of a single result, also when that value is a context', async () => {
    expect(wanted({ amount: 2 }, ['D'])).toEqual({ D: { amount: 2 } });
    expect(wanted({ D: 2 }, ['D'])).toEqual({ D: 2 });
    expect(wanted(25, ['Shipping'])).toEqual({ Shipping: 25 });
    expect(wanted({ a: 1 }, ['a', 'b'])).toEqual({ a: 1 });
    expect(wanted(1, ['a', 'b'])).toBeUndefined();
    const dir = mkdtempSync(join(tmpdir(), 'dmn-want-'));
    const model = join(dir, 'context.dmn');
    writeFileSync(model, `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Context" namespace="urn:context">
  <inputData id="x" name="x"><variable name="x" typeRef="number"/></inputData>
  <decision id="d" name="D"><variable name="D"/>
    <informationRequirement><requiredInput href="#x"/></informationRequirement>
    <context><contextEntry><variable name="amount"/><literalExpression><text>x</text></literalExpression></contextEntry></context>
  </decision>
</definitions>`);
    writeFileSync(join(dir, 'case.json'), JSON.stringify({ x: 1 }));
    const run = await cli('explore', model, '--input', join(dir, 'case.json'), '--vary', 'x=1..3', '--want', '{"amount":2}');
    expect(run).toMatchObject({ code: 0, data: { report: { matches: 1, first: { value: 2 } } } });
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives exit code 2 for a fault of the command line', async () => {
    for (const args of [
      ['--vary', 'nofield=1..5'],
      ['--vary', name + '=20..1'],
      ['--vary', name + '=1..20', '--step', '0'],
      ['--vary', name + '=1..20', '--step', '-1'],
      ['--vary', name + '=1..10000'],
      ['--split', name + '=5+5'],
      ['--set', 'nofield=1'],
      ['--reverse', 'nofield'],
    ]) {
      const run = await cli('explore', file, ...pick, ...args);
      expect(run.code, args.join(' ')).toBe(2);
      expect(run.data.status, args.join(' ')).toBe('error');
    }
  });
});

describe('challenge the tests', () => {
  it('shows a real difference at 10 and the independent answer then catches the change', () => {
    const result = challenge(source, cases, now);
    const trial = result.trials.find((t) => t.decision === 'Each line is small')!;
    expect(trial).toMatchObject({ status: 'question', limit: 10, before: 'line.quantity <= 10', after: 'line.quantity < 10',
      question: { field: name, inputs: { Basket: [{ product: 'Cup', price: 4, quantity: 10 }] }, result: 'Shipping', original: 10, alternative: 25 } });
    const extra = { name: 'Exactly ten', inputs: trial.question!.inputs, expect: { Shipping: 10 } };
    expect(challenge(source, [...cases, extra], now).trials.find((t) => t.limit === 10)).toMatchObject({ status: 'caught', caughtBy: ['Exactly ten'] });
    expect(() => challenge(source, [{ ...extra, expect: { Shipping: 25 } }], now)).toThrow('fix');
    expect(readFileSync(file, 'utf8')).toBe(text);
  });

  it('uses parsed expressions and keeps inconclusive changes separate', () => {
    const containsText = { ...source, dmnXml: text.replace('line.quantity &lt;= 10', '"a &lt;= 10" = "a &lt;= 10" and line.quantity &lt;= 10') };
    expect(challenge(containsText, cases, now).trials.filter((t) => t.limit === 10)).toHaveLength(1);
    expect(challenge(source, cases, now).trials.some((t) => t.status === 'unknown')).toBe(true);
    const other = { dmnXml: readFileSync(join(samples, 'loan-pre-approval.dmn'), 'utf8') };
    // The sample has a deliberate failure at 620. Start with its passing medium-risk case.
    const loan = read('loan-pre-approval');
    expect(() => challenge(other, loan, now)).toThrow('fix');
    expect(challenge(other, [loan[0]], now).trials.some((t) => t.rule)).toBe(true);
  });

  it('changes only the logic that the selected decision or service uses', async () => {
    expect(challenge(source, cases, now).trials.map((t) => t.decision)).toContain('Large lines');
    const scoped = challenge(source, cases, now, ['Shipping']).trials.map((t) => t.decision);
    expect(scoped).not.toContain('Large lines');
    expect(scoped).toEqual(expect.arrayContaining(['Each line is small', 'Shipping']));
    const fromCli = await cli('test', file, '--decision', 'Shipping', '--challenge');
    expect(fromCli.data.trials.map((t: { decision: string }) => t.decision)).not.toContain('Large lines');
    // A decision service uses its decisions and the BKMs that they call, not the other decisions of the model.
    const order = createDecider({ dmnXml: readFileSync(join(samples, 'order-price.dmn'), 'utf8') }).decider!.model;
    const names = (ids: Set<string>) => order.drgElements.filter((e) => ids.has(e.id)).map((e) => e.name).sort();
    expect(names(usedBy(order, ['Pricing service']))).toEqual(['Discount rate', 'Net amount', 'Price', 'Pricing service']);
    expect(names(usedBy(order, ['Free shipping']))).toContain('Net amount');
  });

  it('changes each number end of a range, as at the limit between two rules', () => {
    const table = (low: string, high: string, extra = '') => ({ dmnXml: `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="r" name="Ranges" namespace="urn:ranges">
      <inputData id="in_m" name="Minutes"><variable name="Minutes" typeRef="number"/></inputData>
      <decision id="d_s" name="Strategy"><variable name="Strategy" typeRef="string"/>
        <informationRequirement><requiredInput href="#in_m"/></informationRequirement>
        <decisionTable id="t" hitPolicy="UNIQUE"><input id="i"><inputExpression typeRef="number"><text>Minutes</text></inputExpression></input>
          <output id="o" name="Strategy" typeRef="string"/>
          <rule id="r1"><inputEntry><text>${low}</text></inputEntry><outputEntry><text>"Warm standby"</text></outputEntry></rule>
          <rule id="r2"><inputEntry><text>${high}</text></inputEntry><outputEntry><text>"Pilot light"</text></outputEntry></rule>${extra}
        </decisionTable></decision>
    </definitions>` });
    const at = (m: number, s: string) => ({ name: `${m} minutes`, inputs: { Minutes: m }, expect: { Strategy: s } });
    const tests = [at(10, 'Warm standby'), at(16, 'Warm standby'), at(100, 'Pilot light')];
    // The limit moved from 15 to 20 minutes. Both forms pass the tests. Only a case at 20 tells them apart.
    for (const [low, high, answer] of [['(1..20]', '(20..240)', 'Warm standby'], ['(1..20)', '[20..240)', 'Pilot light']]) {
      const result = challenge(table(low, high), tests, now);
      expect(result.trials.map((t) => [t.rule, t.before, t.after, t.limit])).toEqual([
        [1, low, `[${low.slice(1)}`, 1], [1, low, low.slice(0, -1) + (low.endsWith(']') ? ')' : ']'), 20],
        [2, high, (high[0] === '(' ? '[' : '(') + high.slice(1), 20], [2, high, `${high.slice(0, -1)}]`, 240]]);
      const question = result.trials.find((t) => t.status === 'question' && t.limit === 20)!.question!;
      expect(question).toMatchObject({ inputs: { Minutes: 20 }, result: 'Strategy', original: answer });
    }
    // The other forms of an open end: ]1..20[ is (1..20).
    const other = challenge(table(']1..20[', '[20..240)'), tests, now).trials.slice(0, 2).map((t) => t.after);
    expect(other).toEqual(['[1..20[', ']1..20]']);
  });

  it('shows the changed line of a long expression', () => {
    expect(changedText('a <= 10', 'a < 10')).toBe('a <= 10 → a < 10');
    const context = '{\n  x: 1,\n  y: if a >= 5 then 1 else 0\n}';
    expect(changedText(context, context.replace('>=', '>'))).toBe('line 3: y: if a >= 5 then 1 else 0 → y: if a > 5 then 1 else 0');
    const wide = 'x'.repeat(300) + ' >= 5 and ' + 'y'.repeat(300);
    const short = changedText(wide, wide.replace('>=', '>'));
    expect(short.length).toBeLessThan(260);
    expect(short).toContain('>= 5');
    expect(short).toContain('… → …');
  });

  it('signals a demonstrated gap in CI and refuses incompatible modes', async () => {
    const result = await cli('test', file, '--decision', 'Shipping', '--challenge');
    expect(result).toMatchObject({ code: 1, data: { ok: false, passed: 3, questions: 1 } });
    expect((await cli('test', file, '--challenge', '--watch')).code).toBe(2);
  });
});
