import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCli } from '../src/cli';
import { watchTests } from '../src/cli-watch';
import { savedRun } from '../src/decision/replay';

const sample = fileURLToPath(new URL('../../workbench/samples/', import.meta.url));
const expense = fileURLToPath(new URL('./help/expense-approval.dmn', import.meta.url));
const expenseInput = JSON.stringify({ 'Employee level': 'Senior', Claim: { amount: 1800, category: 'Travel', 'receipt attached': true, 'expense date': '2026-12-01' } });
const clock = '2026-12-12T10:00:00+01:00';
const basket = join(sample, 'basket-check.dmn');
const one = ['--decision', 'Shipping', '--case', 'Many pieces of one product'];
const folders: string[] = [];
function folder() {
  const name = mkdtempSync(join(tmpdir(), 'dmn direct '));
  folders.push(name);
  return name;
}
afterEach(() => {
  vi.useRealTimers();
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function call(args: string[], stdin = '') {
  const out: string[] = [], err: string[] = [];
  const code = await runCli(args, { out: (s) => out.push(s), err: (s) => err.push(s), stdin: () => stdin });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

describe('direct decisions', () => {
  it('describes a service, reads a JSON case from stdin and keeps both named results', async () => {
    const dir = folder();
    const model = join(dir, 'cost.dmn');
    copyFileSync(expense, model);
    writeFileSync(join(dir, 'cost.service.yml'), 'service: Expense check\nversion: 2.3.4\n');
    const info = await call(['inspect', model, '--example', '--json']);
    expect(JSON.parse(info.out)).toMatchObject({ model: { version: '2.3.4' }, service: 'Expense check', example: { inputs: { Claim: null } } });
    const direct = await call(['decide', model, '--input', '-', '--json', '--now', clock], '\uFEFF' + expenseInput);
    expect([direct.code, direct.err]).toEqual([0, '']);
    expect(JSON.parse(direct.out)).toMatchObject({ now: clock, status: 'decided', result: { 'Expense decision': 'Manager review', 'Approval limit': 1500 } });
    const file = join(dir, 'one.json');
    writeFileSync(file, '\uFEFF' + expenseInput, 'utf16le');
    expect((await call(['decide', model, '--input', file])).out).toContain('Approval limit = 1500');
    expect((await call(['decide', model, '--input', file, '--service', 'Approval limit'])).code).toBe(2);
  });

  it('explains a saved case in a model with imports and respects its clock', async () => {
    const model = join(sample, 'quote-with-rates.dmn');
    const tests = join(folder(), 'custom.yml');
    writeFileSync(tests, `now: "${clock}"\n` + readFileSync(join(sample, 'quote-with-rates.tests.yaml'), 'utf8'));
    const args = ['explain', model, '--decision', 'Price', '--case', 'New customer in the North', '--tests', tests];
    const answer = JSON.parse((await call([...args, '--json'])).out);
    expect(answer).toMatchObject({ now: clock, result: { Price: 1050 } });
    expect(answer.trace.decisions.length).toBeGreaterThan(1);
    expect((await call(args)).out).toContain('Steps');
    expect((await call(['inspect', basket, '--decision=Shipping', '--example'])).out).toContain('Large basket');
  });

  it('separates missing, present null and invalid input, and never requires the test suite to pass', async () => {
    const args = ['decide', basket, '--decision', 'Shipping', '--input', '-', '--json'];
    const missing = await call(args, '{}');
    expect(missing.code).toBe(4);
    expect(JSON.parse(missing.out)).toMatchObject({ status: 'needs-input', needs: [{ name: 'Basket' }] });
    expect((await call(args, '{"Basket":null}')).code).not.toBe(4);
    expect((await call(args, '{"Basket":[{"quantity":"many","product":"Cup","price":3}]}')).code).toBe(1);
    expect((await call(['decide', join(sample, 'loan-pre-approval.dmn'), '--case', 'Score at limit 620', '--decision', 'Pre-approval'])).out).toContain('Approved');
  });

  it('rejects ambiguous selections, wrong options and broken files with one structured error', async () => {
    const tests = join(folder(), 'twice.yml');
    writeFileSync(tests, 'cases: [{name: twice}, {name: twice}]');
    for (const args of [
      ['decide', basket, '--case', 'Large basket'],
      ['decide', basket, ...one, '--case', 'again'],
      ['decide', basket, ...one, '--now', 'invalid'],
      ['decide', basket, ...one, '--input', '-'],
      ['decide', basket, '--decision', 'Shipping', '--case', 'twice', '--tests', tests],
      ['inspect', basket, '--service', 'Shipping'],
      ['inspect', basket, '--unknown'],
      ['explain', basket, '--decision', 'Shipping', '--input', '-'],
      ['replay', basket, '--record', '-'],
    ]) {
      const o = await call([...args, '--json'], '[]');
      expect([o.code, o.err], args.join(' ')).toEqual([2, '']);
      expect(JSON.parse(o.out)).toMatchObject({ status: 'error', hint: expect.stringContaining('dmn help') });
    }
  });

  it('shows help and runs the command built for Node without the source tree', async () => {
    for (const command of ['inspect', 'decide', 'explain', 'diff', 'replay']) {
      const help = await call([command, '--help']);
      expect(help.out).toContain(`Usage: dmn ${command}`);
      expect(help).toEqual(await call(['help', command]));
    }
    const cli = fileURLToPath(new URL('../dist/cli.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [cli, 'decide', expense, '--service', 'Expense check', '--input', '-', '--json'], { cwd: folder(), input: expenseInput, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).result['Approval limit']).toBe(1500);
  });
});

describe('records and changes', () => {
  it('checks original identity, distinguishes a changed file with the same result and refuses to replace a file', async () => {
    const dir = folder(), path = join(dir, 'record.json'), other = join(dir, 'after.dmn');
    const args = ['decide', basket, ...one, '--record', path, '--explain', 'none'];
    const first = await call(args);
    expect(first.code).toBe(0);
    expect(first.out).not.toContain('Shipping is');
    const text = readFileSync(path, 'utf8');
    expect(JSON.parse(text).why.length).toBeGreaterThan(0);
    expect((await call(args)).code).toBe(2);
    expect(readFileSync(path, 'utf8')).toBe(text);
    expect((await call(['decide', basket, ...one, '--record', other])).code).toBe(2);
    expect((await call(['replay', basket, '--record', path])).code).toBe(0);
    writeFileSync(other, readFileSync(basket, 'utf8') + '\n');
    const changed = await call(['replay', other, '--record', path, '--json']);
    expect(changed.code).toBe(1);
    expect(JSON.parse(changed.out).current).toMatchObject({ same: true, differences: ['The model file changed.'] });
    expect((await call(['replay', other, '--original', basket, '--record', path])).code).toBe(0);
    writeFileSync(other, readFileSync(basket, 'utf8').replace('>25</text>', '>24</text>'));
    const mismatch = await call(['replay', other, '--original', basket, '--record', path, '--json']);
    expect(mismatch.code).toBe(1);
    expect(JSON.parse(mismatch.out).current.answer.result).toEqual({ Shipping: 24 });
  });

  it('treats a wizard completion time as an estimate and rejects records with omitted inputs', async () => {
    const saved = { type: 'dmn-wizard:submit', version: 1, about: {}, decision: 'Shipping', inputs: { Basket: [] }, result: 10, completedAt: clock };
    const r = await call(['replay', basket, '--record', '-', '--json'], JSON.stringify(saved));
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).current.differences.join(' ')).toContain('completion time');
    expect(savedRun({ ...saved, redacted: true })).toContain('omits inputs');
    expect(savedRun({ ...saved, result: undefined, inputs: null })).toContain('inputs');
  });

  it('compares the old facts even if the new expected value hides a change and escapes HTML', async () => {
    const dir = folder(), html = join(dir, 'diff.html');
    const old = join(dir, 'before.dmn'), next = join(dir, 'after.dmn');
    copyFileSync(basket, old);
    writeFileSync(next, readFileSync(basket, 'utf8').replace('>25</text>', '>24</text>'));
    const cases = readFileSync(join(sample, 'basket-check.tests.yaml'), 'utf8').replace('Many pieces of one product', '"<img src=x>"');
    writeFileSync(join(dir, 'before.tests.yaml'), cases);
    writeFileSync(join(dir, 'after.tests.yaml'), cases.replace('Shipping: 25', 'Shipping: 24'));
    const args = ['diff', old, next, '--decision', 'Shipping', '--json', '--html', html];
    const r = await call(args);
    expect(r.code).toBe(1);
    const report = JSON.parse(r.out);
    expect(report.tests).toEqual(['<img src=x> has different expectations.']);
    expect(report.compared[0].changes).toMatchObject([{ before: { result: { Shipping: 25 } }, after: { result: { Shipping: 24 } } }]);
    expect(readFileSync(html, 'utf8')).toContain('&lt;img src=x&gt;');
    expect(readFileSync(html, 'utf8')).not.toContain('<img src=x>');
    expect((await call(args)).code).toBe(2);
    expect((await call(['diff', old, old])).code).toBe(0);
    expect((await call(['diff', old, next, '--html', old])).code).toBe(2);
  });

  it('runs an empty form as the tests do when comparing two models', async () => {
    const eu = fileURLToPath(new URL('../../../examples/eu-bank-workload-placement/workload-placement.dmn', import.meta.url));
    const result = await call(['diff', eu, eu, '--json']);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.out)).toMatchObject({ ok: true, cases: 53, compared: [{ changes: [], incomplete: [] }] });
  });

  it('does not read the test file of the new model when one suite is given', async () => {
    const dir = folder();
    const old = join(dir, 'before.dmn'), next = join(dir, 'after.dmn');
    copyFileSync(basket, old);
    copyFileSync(basket, next);
    writeFileSync(join(dir, 'after.tests.yaml'), 'cases: [ this is not YAML');
    const r = await call(['diff', old, next, '--tests', join(sample, 'basket-check.tests.yaml'), '--json']);
    expect([r.code, r.err]).toEqual([0, '']);
    expect(JSON.parse(r.out)).toMatchObject({ ok: true, tests: [], cases: 3 });
  });

  it('shows the steps of an input decision that ran on the facts, and diff names it', async () => {
    const dir = folder();
    const model = (rate: string) => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="Pricing" namespace="urn:pricing">
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="in_tier" name="Tier"><variable name="Tier" typeRef="string"/></inputData>
  <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>Amount * ${rate}</text></literalExpression></decision>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_tier"/></informationRequirement>
    <literalExpression><text>if Tier = "Gold" then Base else Base + 1</text></literalExpression></decision>
  <decisionService id="ds" name="Total service"><variable name="Total service"/>
    <outputDecision href="#d_total"/><inputDecision href="#d_base"/><inputData href="#in_tier"/></decisionService>
</definitions>`;
    const old = join(dir, 'before.dmn'), next = join(dir, 'after.dmn');
    writeFileSync(old, model('2'));
    writeFileSync(next, model('3'));
    writeFileSync(join(dir, 'before.tests.yaml'), 'cases:\n  - name: Silver\n    inputs: { Amount: 3, Tier: Silver }\n    expect: { Total: 7 }\n');
    const r = await call(['explain', old, '--input', '-', '--json'], JSON.stringify({ Amount: 3, Tier: 'Silver' }));
    expect(r.code).toBe(0);
    const out = JSON.parse(r.out);
    expect(out.result).toEqual({ Total: 7 });
    expect(out.trace.decisions.map((d: { decision: string; value: unknown }) => [d.decision, d.value])).toEqual([['Base', 6], ['Total', 7]]);
    expect(out.why[0]).toContain('Amount * 2');
    // the value of Base is given: there is no step for it
    const given = JSON.parse((await call(['explain', old, '--input', '-', '--json'], JSON.stringify({ Base: 6, Tier: 'Silver' }))).out);
    expect(given.trace.decisions.map((d: { decision: string }) => d.decision)).toEqual(['Total']);
    const diff = JSON.parse((await call(['diff', old, next, '--tests', join(dir, 'before.tests.yaml'), '--json'])).out);
    expect(diff.compared[0].changes).toMatchObject([{ step: 'Base', before: { result: { Total: 7 } }, after: { result: { Total: 10 } } }]);
  });

  it('explains how to choose one decision from a record file with several lines', async () => {
    const r = await call(['replay', basket, '--record', '-'], '{}\n{}\n');
    expect(r.code).toBe(2);
    expect(r.err).toContain('one line');
  });

  it('replays an APM record made with --allow-missing as that run read the inputs', async () => {
    const dir = folder();
    const model = join(dir, 'order-price.dmn');
    copyFileSync(join(sample, 'order-price.dmn'), model);
    copyFileSync(join(sample, 'order-price.tests.yaml'), join(dir, 'order-price.tests.yaml'));
    expect((await call(['build', model, '--target', 'apm', '--out', join(dir, 'apm')])).code).toBe(0);
    const decide = join(dir, 'apm/.apm/skills/order-price/scripts/decide.mjs');
    const records = join(dir, 'records.jsonl');
    // the customer is missing: with --allow-missing it is null, and no rule matches
    const run = (extra: string[]) => spawnSync(process.execPath, [decide, 'decide', '{"Order":{"amount":2000}}', '--now', clock, '--record', records, ...extra], { encoding: 'utf8' });
    expect(run(['--allow-missing']).status).toBe(0);
    expect(run([]).status).toBe(4);
    const [loose, strict] = readFileSync(records, 'utf8').trim().split('\n');
    expect([JSON.parse(loose).allowMissing, JSON.parse(strict).allowMissing]).toEqual([true, false]);
    for (const line of [loose, strict]) {
      const r = await call(['replay', model, '--record', '-', '--json'], line);
      expect(JSON.parse(r.out).current).toMatchObject({ same: true });
    }
    expect((await call(['replay', model, '--record', '-'], loose)).code).toBe(0);
  });

  it('watches an import, recovers from a bad save and reports only changed rows', async () => {
    const dir = folder();
    for (const f of ['quote-with-rates.dmn', 'quote-with-rates.tests.yaml', 'rates.dmn']) copyFileSync(join(sample, f), join(dir, f));
    const rates = join(dir, 'rates.dmn'), original = readFileSync(rates, 'utf8');
    const controller = new AbortController();
    const out: string[] = [], err: string[] = [];
    vi.useFakeTimers();
    const pending = watchTests({ dmnPath: join(dir, 'quote-with-rates.dmn') }, { out: (s) => out.push(s), err: (s) => err.push(s) }, controller.signal, 50);
    try {
      expect(out[0]).toContain('New customer in the North');
      writeFileSync(rates, original.replace('>0.05<', '>0.061<'));
      vi.advanceTimersByTime(60);
      expect(out[1]).toContain('FAIL  1. New customer in the North');
      expect(out[1]).not.toContain('Loyal customer in the West');
      writeFileSync(rates, 'broken');
      vi.advanceTimersByTime(60);
      expect(err.join(' ')).toContain('did not run');
      writeFileSync(rates, original);
      vi.advanceTimersByTime(60);
      expect(out.at(-1)).toContain('PASS  1. New customer in the North');
    } finally { controller.abort(); }
    expect(await pending).toBe(0);
    expect((await call(['test', basket, '--watch', '--json'])).code).toBe(2);
    expect((await call(['test', basket, '--watch', '--now', 'invalid'])).code).toBe(2);
  });
});
