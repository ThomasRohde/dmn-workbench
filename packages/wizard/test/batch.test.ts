// The batch runner of `dmn build --target batch` (since 1.21, issue 213): cases from JSON Lines and CSV with a column
// map, one bad case among good ones, the same results as the Workbench, and the compare of two versions at one time.
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { runCli } from '../src/cli';
import { buildTarget } from '../src/compile';
import { casesFromCsv, cellValue, columnMapFor, parseColumnMap, parseCsv, resolvePath, type BatchCompareResult, type BatchRunResult, type ColumnMap } from '../src/decision/batch';
import { buildBatchPackage, loadBatchScript } from '../src/decision/batch-package';
import { createDecider } from '../src/decision/decider';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const fixture = here('./batch/');
const psd2Dir = here('../../../examples/psd2-sca-exemptions/');
const NOW = '2026-12-11T10:00:00Z';

let batchJs = '';
beforeAll(async () => {
  batchJs = await loadBatchScript();
}, 60_000);

/** A copy of the fixture, with the two versions built as batch exports in v1-batch and v2-batch. */
async function built(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
  cpSync(fixture, dir, { recursive: true });
  for (const v of ['v1', 'v2']) {
    const out = await buildBatchPackage({ dmnPath: join(dir, v, 'credit-limit.dmn'), outDir: join(dir, `${v}-batch`), batchJs });
    expect(out.problems).toEqual([]);
    expect(out).toMatchObject({ ok: true, name: 'credit-limit', version: v === 'v1' ? '1.0.0' : '1.1.0', decisions: ['Credit check'] });
  }
  return dir;
}

/** Runs batch.mjs of an export with Node, as a person or a scheduler does. */
function batch(dir: string, exportDir: string, args: string[]) {
  const run = spawnSync(process.execPath, [join(dir, exportDir, 'batch.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

const cli = async (args: string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { code, out: out.join('\n'), err: err.join('\n') };
};

describe('the batch runner', () => {
  it('runs the rows of a CSV file with a column map: each row gets its result, and a bad row does not hide the others', async () => {
    const dir = await built();
    expect(readFileSync(join(dir, 'v1-batch', 'model', 'manifest.json'), 'utf8')).toContain('"format": "dmn-batch"');
    const run = batch(dir, 'v1-batch', ['run', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json']);
    expect(run.code, run.err).toBe(1);
    const result = JSON.parse(run.out) as BatchRunResult;
    expect(result).toMatchObject({ type: 'dmn-batch-result', decision: 'Credit check', now: NOW, source: { file: 'cases.csv', format: 'csv', map: 'map.json' }, counts: { total: 6, decided: 3, needsInput: 1, error: 2 } });
    expect(result.identity.model).toMatchObject({ name: 'Credit limit', version: '1.0.0' });
    expect(result.cases.map((c) => [c.line, c.id, c.status])).toEqual([
      [2, 'A-1', 'decided'],
      [3, 'A-2', 'decided'],
      [4, 'A-3', 'error'],
      [5, 'A-4', 'needs-input'],
      [6, 'A-5', 'error'],
      [7, 'A-6', 'decided'],
    ]);
    expect(result.cases[2].problems?.join(' ')).toContain('"lots"');
    expect(result.cases[3].needs).toEqual(['Applicant.income']);
    expect(result.cases[4].problems).toEqual(['The row has 4 cells, the header row has 6.']);

    // the same results as the Workbench: the same decider, and the engine for each decision
    const dmnXml = readFileSync(join(dir, 'v1', 'credit-limit.dmn'), 'utf8');
    const workbench = createDecider({ dmnXml, decisions: ['Credit check'] }).decider!;
    const eng = engine.createEngine(engine.parseDmn(dmnXml).model!);
    const rows: Record<string, Record<string, unknown>> = {
      'A-1': { Applicant: { income: 100000, score: 630, segment: 'Retail' }, 'Requested amount': 20000, Flags: [] },
      'A-2': { Applicant: { income: 100000, score: 700, segment: 'Retail' }, 'Requested amount': 20000, Flags: ['New customer'] },
      'A-6': { Applicant: { income: 60000, score: 700, segment: 'Business' }, 'Requested amount': 25000, Flags: ['Arrears', 'Fraud alert'] },
    };
    for (const c of result.cases.filter((x) => x.status === 'decided')) {
      const inputs = rows[c.id!];
      expect(c.result, c.id).toEqual(workbench.decide(inputs, { decision: 'Credit check', now: NOW }).result);
      const values = eng.evaluate(inputs, ['Approved', 'Limit']).values;
      expect(c.result, c.id).toEqual({ Approved: values.Approved, Limit: values.Limit });
    }
    expect(result.cases.map((c) => c.result?.Approved)).toEqual([false, true, undefined, undefined, undefined, false]);

    // the summary for people, and a line for each case
    const text = batch(dir, 'v1-batch', ['run', 'cases.csv', '--map', 'map.json', '--now', NOW]);
    expect(text.out).toContain('Decision "Credit check" at 2026-12-11T10:00:00Z. 6 cases from cases.csv: 3 decided, 1 needs inputs, 2 with an error.');
    expect(text.out).toContain('Line 5 (id A-4): needs inputs: Applicant.income.');
    const lines = batch(dir, 'v1-batch', ['run', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'jsonl']).out.trim().split('\n');
    expect(lines.map((l) => JSON.parse(l).id)).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6']);
    const out = batch(dir, 'v1-batch', ['run', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json', '--out', 'result.json']);
    expect(out.out.trim()).toBe('Wrote result.json: 6 cases, 3 decided, 1 needs inputs, 2 with an error.');
    expect(JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')).cases).toEqual(result.cases);
  }, 120_000);

  it('runs JSON Lines: a line that is not JSON and a case with a missing input are kept apart', async () => {
    const dir = await built();
    const run = batch(dir, 'v1-batch', ['run', 'cases.jsonl', '--now', NOW, '--format', 'json']);
    expect(run.code).toBe(1);
    const result = JSON.parse(run.out) as BatchRunResult;
    expect(result.cases.map((c) => [c.line, c.id ?? null, c.status])).toEqual([
      [1, 'J-1', 'decided'],
      [2, 'J-2', 'decided'],
      [3, null, 'error'],
      [4, 'J-4', 'needs-input'],
    ]);
    expect(result.cases[2].problems?.[0]).toMatch(/^The line is not valid JSON/);
    expect(result.cases[3].needs).toEqual(['Requested amount']);
    // the inputs alone on a line, with the id under a key of its own; all decided: exit 0
    writeFileSync(join(dir, 'flat.jsonl'), `${JSON.stringify({ ref: 'F-1', Applicant: { income: 50000, score: 660, segment: 'Retail' }, 'Requested amount': 1000, Flags: [] })}\n`);
    const flat = batch(dir, 'v1-batch', ['run', 'flat.jsonl', '--id', 'ref', '--now', NOW, '--format', 'json']);
    expect(flat.code).toBe(0);
    expect(JSON.parse(flat.out).cases).toEqual([{ line: 1, id: 'F-1', status: 'decided', result: { Approved: true, Limit: 15000 } }]);
  }, 120_000);

  it('compares two versions at one time: both identities, the changed case with its values, the unchanged cases', async () => {
    const dir = await built();
    const run = batch(dir, 'v1-batch', ['compare', 'v2-batch', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json']);
    expect(run.code, run.err).toBe(1);
    const compared = JSON.parse(run.out) as BatchCompareResult;
    expect(compared).toMatchObject({
      type: 'dmn-batch-compare',
      now: NOW,
      before: { package: { name: 'credit-limit', version: '1.0.0' }, identity: { model: { version: '1.0.0' } }, counts: { total: 6, decided: 3, needsInput: 1, error: 2 } },
      after: { package: { name: 'credit-limit', version: '1.1.0' }, identity: { model: { version: '1.1.0' } }, counts: { total: 6, decided: 3, needsInput: 1, error: 2 } },
      compatibility: { same: true, inputsAdded: [], inputsRemoved: [], inputsChanged: [], resultsAdded: [], resultsRemoved: [], resultsChanged: [] },
      counts: { total: 6, changed: 1, unchanged: 5 },
    });
    expect(compared.before.identity.model.sha256).not.toBe(compared.after.identity.model.sha256);
    expect(compared.changed).toEqual([{ line: 2, id: 'A-1', status: { before: 'decided', after: 'decided' }, results: { Approved: { before: false, after: true } } }]);
    const text = batch(dir, 'v1-batch', ['compare', 'v2-batch', 'cases.csv', '--map', 'map.json', '--now', NOW]);
    expect(text.out).toContain('After:  credit-limit 1.1.0: model "Credit limit" version 1.1.0');
    expect(text.out).toContain('Changed: 1. Unchanged: 5.');
    expect(text.out).toContain('Line 2 (id A-1): decided.\n  Approved: false before, true after.');
    // the same version: nothing changed, exit 0
    const self = batch(dir, 'v1-batch', ['compare', 'v1-batch/batch.mjs', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json']);
    expect(self.code).toBe(0);
    expect(JSON.parse(self.out).counts).toEqual({ total: 6, changed: 0, unchanged: 6 });
  }, 120_000);

  it('says when the two versions do not take or give the same, and shows a change of status', async () => {
    const dir = await built();
    // version 3: the service gives Approved only, and the limit needs a new input
    const v3 = readFileSync(join(dir, 'v1', 'credit-limit.dmn'), 'utf8')
      .replace('    <outputDecision href="#d_limit"/>\n', '')
      .replace('<inputData id="in_flags"', '<inputData id="in_region" name="Region"><variable name="Region" typeRef="string"/></inputData>\n  <inputData id="in_flags"')
      .replace('<informationRequirement id="ir1"><requiredInput href="#in_applicant"/></informationRequirement>', '<informationRequirement id="ir1"><requiredInput href="#in_applicant"/></informationRequirement><informationRequirement id="ir6"><requiredInput href="#in_region"/></informationRequirement>')
      .replace('    <inputData href="#in_flags"/>\n  </decisionService>', '    <inputData href="#in_flags"/>\n    <inputData href="#in_region"/>\n  </decisionService>');
    writeFileSync(join(dir, 'v3.dmn'), v3);
    const out = await buildBatchPackage({ dmnPath: join(dir, 'v3.dmn'), outDir: join(dir, 'v3-batch'), service: 'Credit check', version: '2.0.0', batchJs });
    expect(out.ok, JSON.stringify(out.problems)).toBe(true);
    const run = batch(dir, 'v1-batch', ['compare', 'v3-batch', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json']);
    expect(run.code).toBe(1);
    const compared = JSON.parse(run.out) as BatchCompareResult;
    expect(compared.compatibility).toEqual({ same: false, inputsAdded: ['Region'], inputsRemoved: [], inputsChanged: [], resultsAdded: [], resultsRemoved: ['Limit'], resultsChanged: [] });
    // the decided cases now need the region: a change of status, with the results before and the missing input after
    expect(compared.changed.find((c) => c.id === 'A-2')).toEqual({ line: 3, id: 'A-2', status: { before: 'decided', after: 'needs-input' }, results: { Approved: { before: true }, Limit: { before: 30000 } }, needs: { after: ['Region'] } });
    const text = batch(dir, 'v1-batch', ['compare', 'v3-batch', 'cases.csv', '--map', 'map.json', '--now', NOW]).out;
    expect(text).toContain('Inputs and results: NOT the same in the two versions.\n  New inputs: "Region".\n  Results that are gone: "Limit".');
    expect(text).toContain('Line 3 (id A-2): decided before, needs-input after.');
  }, 120_000);

  it('sees a type that changed under the same name', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    const model = (ageType: string, description: string) => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="People" namespace="urn:people">
  <itemDefinition name="tPerson"><itemComponent name="age"><description>${description}</description><typeRef>${ageType}</typeRef></itemComponent></itemDefinition>
  <inputData id="in_person" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
  <decision id="d_known" name="Known"><variable name="Known" typeRef="boolean"/>
    <informationRequirement><requiredInput href="#in_person"/></informationRequirement>
    <literalExpression><text>Person != null</text></literalExpression></decision>
</definitions>`;
    for (const [v, type, text] of [['v1', 'number', 'Age in years'], ['v2', 'string', 'Age in years'], ['v3', 'number', 'The age in whole years']]) {
      writeFileSync(join(dir, `${v}.dmn`), model(type, text));
      expect((await buildBatchPackage({ dmnPath: join(dir, `${v}.dmn`), outDir: join(dir, `${v}-batch`), batchJs })).ok).toBe(true);
    }
    writeFileSync(join(dir, 'cases.jsonl'), JSON.stringify({ id: 'none', inputs: { Person: null } }));
    const changed = batch(dir, 'v1-batch', ['compare', 'v2-batch', 'cases.jsonl', '--now', NOW, '--format', 'json']);
    expect(changed.code).toBe(1);
    expect((JSON.parse(changed.out) as BatchCompareResult).compatibility).toMatchObject({ same: false, inputsChanged: [{ name: 'Person', before: 'tPerson', after: 'tPerson' }] });
    expect(batch(dir, 'v1-batch', ['compare', 'v2-batch', 'cases.jsonl', '--now', NOW]).out).toContain('The input "Person" has a changed type tPerson: other fields, list form or allowed values.');
    // a new description is not a new type
    const words = batch(dir, 'v1-batch', ['compare', 'v3-batch', 'cases.jsonl', '--now', NOW, '--format', 'json']);
    expect(words.code).toBe(0);
    expect((JSON.parse(words.out) as BatchCompareResult).compatibility.same).toBe(true);
  }, 120_000);

  it('sees a changed FEEL rule of a type, and not a new order of fields', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    const field = (name: string) => `<itemComponent name="${name}"><typeRef>number</typeRef></itemComponent>`;
    const model = (fields: string[], rule: string) => `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="People" namespace="urn:people">
  <itemDefinition name="tPerson">${fields.map(field).join('')}</itemDefinition>
  <itemDefinition name="tStatus"><typeRef>string</typeRef><allowedValues><text>${rule}</text></allowedValues></itemDefinition>
  <inputData id="in_person" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
  <inputData id="in_status" name="Status"><variable name="Status" typeRef="tStatus"/></inputData>
  <decision id="d_known" name="Known"><variable name="Known" typeRef="boolean"/>
    <informationRequirement><requiredInput href="#in_person"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_status"/></informationRequirement>
    <literalExpression><text>Person != null and Status != null</text></literalExpression></decision>
</definitions>`;
    for (const [v, fields, rule] of [['w1', ['age', 'score'], 'not("Closed")'], ['w2', ['score', 'age'], 'not("Closed")'], ['w3', ['age', 'score'], 'not("Open")']] as const) {
      writeFileSync(join(dir, `${v}.dmn`), model([...fields], rule));
      expect((await buildBatchPackage({ dmnPath: join(dir, `${v}.dmn`), outDir: join(dir, `${v}-batch`), batchJs })).ok).toBe(true);
    }
    // an empty structure needs both fields: the same set, in the order of the fields
    writeFileSync(join(dir, 'cases.jsonl'), [{ id: 'other', inputs: { Person: { age: 30, score: 2 }, Status: 'Other' } }, { id: 'empty', inputs: { Person: {}, Status: 'Other' } }].map((c) => JSON.stringify(c)).join('\n'));
    const order = batch(dir, 'w1-batch', ['compare', 'w2-batch', 'cases.jsonl', '--now', NOW, '--format', 'json']);
    expect(order.code).toBe(0);
    expect(JSON.parse(order.out) as BatchCompareResult).toMatchObject({ compatibility: { same: true }, changed: [] });
    const rule = batch(dir, 'w1-batch', ['compare', 'w3-batch', 'cases.jsonl', '--now', NOW, '--format', 'json']);
    expect(rule.code).toBe(1);
    expect((JSON.parse(rule.out) as BatchCompareResult).compatibility).toMatchObject({ same: false, inputsChanged: [{ name: 'Status', before: 'tStatus', after: 'tStatus' }] });
  }, 120_000);

  it('refuses a changed model file, and a wrong command line', async () => {
    const dir = await built();
    const bad = (args: string[]) => batch(dir, 'v1-batch', args);
    expect(bad(['run', 'cases.csv', '--now', NOW]).err).toContain('A CSV file needs a column map: --map <map.json>.');
    writeFileSync(join(dir, 'wrong-map.json'), JSON.stringify({ inputs: { 'Applicant.income': 'Salary' } }));
    expect(bad(['run', 'cases.csv', '--map', 'wrong-map.json']).err).toContain('The map gives "Applicant.income" the column "Salary", which is not in the header row');
    expect(bad(['run', 'cases.csv', '--map', 'map.json', '--now', '2026-12-11T10:00:00']).code).toBe(2);
    expect(bad(['run', 'cases.csv', '--map', 'map.json', '--color']).code).toBe(2);
    expect(bad(['compare', 'v2-batch', 'cases.csv', '--map', 'map.json', '--format', 'jsonl']).code).toBe(2);
    expect(bad(['compare', 'nowhere', 'cases.csv', '--map', 'map.json']).err).toContain('"nowhere" is not an export of the batch target');
    expect(bad(['run', 'cases.jsonl', '--map', 'map.json']).err).toContain('--map is for a CSV file.');
    // a map entry that no input takes: a warning, and the other columns are read
    writeFileSync(join(dir, 'extra-map.json'), JSON.stringify({ id: 'Case', inputs: { ...JSON.parse(readFileSync(join(dir, 'map.json'), 'utf8')).inputs, Region: 'Segment' } }));
    const extra = JSON.parse(bad(['run', 'cases.csv', '--map', 'extra-map.json', '--now', NOW, '--format', 'json']).out) as BatchRunResult;
    expect(extra.problems).toEqual(['The map names "Region", which is not an input of "Credit check" or a field of one: the column "Segment" is not read.']);
    expect(extra.counts.decided).toBe(3);
    // the map to start from, and what the export decides
    expect(JSON.parse(bad(['map']).out)).toEqual({ id: 'id', inputs: { 'Applicant.income': 'Applicant.income', 'Applicant.score': 'Applicant.score', 'Applicant.segment': 'Applicant.segment', 'Requested amount': 'Requested amount', Flags: { column: 'Flags', separator: ';' } } });
    expect(JSON.parse(bad(['describe']).out).decisions[0]).toMatchObject({ name: 'Credit check', inputs: [{ name: 'Applicant', type: 'tApplicant' }, { name: 'Requested amount', type: 'number' }, { name: 'Flags', type: 'tFlags (a list)' }], results: [{ name: 'Approved', type: 'boolean' }, { name: 'Limit', type: 'number' }] });
    expect(bad(['--version']).out).toMatch(/^credit-limit 1\.0\.0: model "Credit limit" version 1\.0\.0 \(sha256 [0-9a-f]{12}\), service "Credit check", engine /);
    // a changed model file: no run (3), also as the other export of compare
    writeFileSync(join(dir, 'v2-batch', 'model', 'credit-limit.dmn'), readFileSync(join(dir, 'v2-batch', 'model', 'credit-limit.dmn'), 'utf8').replace('0.3', '0.4'));
    expect(batch(dir, 'v2-batch', ['run', 'cases.csv', '--map', 'map.json']).code).toBe(3);
    const other = bad(['compare', 'v2-batch', 'cases.csv', '--map', 'map.json']);
    expect(other.code).toBe(3);
    expect(other.err).toContain('is not the file that was built');
  }, 120_000);

  it('makes an input decision of a service first, from the facts of the case', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    writeFileSync(join(dir, 'price.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="Pricing" namespace="urn:pricing">
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="in_rate" name="Rate"><variable name="Rate" typeRef="number"/></inputData>
  <inputData id="in_tier" name="Tier"><variable name="Tier" typeRef="string"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_rate"/></informationRequirement>
    <literalExpression><text>Amount * Rate</text></literalExpression></decision>
  <decision id="d_price" name="Price"><variable name="Price" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_total"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_tier"/></informationRequirement>
    <literalExpression><text>if Tier = "Gold" then Total * 0.9 else Total</text></literalExpression></decision>
  <decisionService id="ds" name="Price service"><variable name="Price service"/>
    <outputDecision href="#d_price"/><inputDecision href="#d_total"/><inputData href="#in_tier"/></decisionService>
</definitions>`);
    expect((await buildBatchPackage({ dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'out'), batchJs })).ok).toBe(true);
    writeFileSync(join(dir, 'cases.jsonl'), [{ id: 'facts', inputs: { Amount: 100, Rate: 2, Tier: 'Gold' } }, { id: 'value', inputs: { Total: 50, Tier: 'Silver' } }, { id: 'half', inputs: { Amount: 100, Tier: 'Gold' } }].map((c) => JSON.stringify(c)).join('\n'));
    const result = JSON.parse(batch(dir, 'out', ['run', 'cases.jsonl', '--now', NOW, '--format', 'json']).out) as BatchRunResult;
    expect(result.cases.map((c) => [c.id, c.status, c.result?.Price ?? c.needs])).toEqual([
      ['facts', 'decided', 180],
      ['value', 'decided', 50],
      ['half', 'needs-input', ['Rate']],
    ]);
  }, 60_000);

  it('makes two input decisions that read the same fact', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    writeFileSync(join(dir, 'price.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="Pricing" namespace="urn:pricing">
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>Amount * 2</text></literalExpression></decision>
  <decision id="d_tax" name="Tax"><variable name="Tax" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>Amount * 0.1</text></literalExpression></decision>
  <decision id="d_price" name="Price"><variable name="Price" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_total"/></informationRequirement>
    <informationRequirement><requiredDecision href="#d_tax"/></informationRequirement>
    <literalExpression><text>Total + Tax</text></literalExpression></decision>
  <decisionService id="ds" name="Price service"><variable name="Price service"/>
    <outputDecision href="#d_price"/><inputDecision href="#d_total"/><inputDecision href="#d_tax"/></decisionService>
</definitions>`);
    expect((await buildBatchPackage({ dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'out'), batchJs })).ok).toBe(true);
    // a case that stops the engine in an input decision is an error of that case only
    const deep = `{"id": "deep", "inputs": {"Amount": ${'['.repeat(10_000)}${']'.repeat(10_000)}}}`;
    // a case that is a deep list (not an object) is an error of that line only
    const list = `${'['.repeat(10_000)}${']'.repeat(10_000)}`;
    writeFileSync(join(dir, 'cases.jsonl'), `${deep}\n${list}\n${JSON.stringify({ id: 'facts', inputs: { Amount: 100 } })}\n`);
    const result = JSON.parse(batch(dir, 'out', ['run', 'cases.jsonl', '--now', NOW, '--format', 'json']).out) as BatchRunResult;
    expect(result.cases.map((c) => [c.id ?? null, c.status, c.result?.Price ?? c.needs ?? null])).toEqual([['deep', 'error', null], [null, 'error', null], ['facts', 'decided', 210]]);
    expect(result.cases[1].problems?.[0]).toMatch(/^The case is not a JSON object: /);
  }, 60_000);

  it('makes an input decision that reads no input, and keeps a null structure out of the CSV example', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    writeFileSync(join(dir, 'const.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Constant" namespace="urn:constant">
  <itemDefinition name="tPerson"><itemComponent name="age"><typeRef>number</typeRef></itemComponent></itemDefinition>
  <inputData id="in_person" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
  <decision id="d_const" name="Constant"><variable name="Constant" typeRef="number"/>
    <literalExpression><text>5</text></literalExpression></decision>
  <decision id="d_result" name="Result"><variable name="Result" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_const"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_person"/></informationRequirement>
    <literalExpression><text>if Person = null then Constant else Constant * 2</text></literalExpression></decision>
  <decisionService id="ds" name="Result service"><variable name="Result service"/>
    <outputDecision href="#d_result"/><inputDecision href="#d_const"/><inputData href="#in_person"/></decisionService>
</definitions>`);
    writeFileSync(join(dir, 'const.tests.yaml'), `model: const.dmn
cases:
  - name: no person
    inputs: { Person: null, Constant: 5 }
    expect: { Result: 5 }
  - name: a person
    inputs: { Person: { age: 30 }, Constant: 5 }
    expect: { Result: 10 }
  - name: an empty person
    inputs: { Person: {}, Constant: 5 }
    expect: { Result: 10 }
`);
    const out = await buildBatchPackage({ dmnPath: join(dir, 'const.dmn'), batchJs });
    expect(out).toMatchObject({ ok: true, tests: { total: 3, passed: 3 } });
    // an empty structure has no cells: the row would give no structure, so the case is in the JSON Lines only
    expect(readFileSync(join(dir, 'const-batch', 'examples', 'cases.csv'), 'utf8')).toBe('id,Person.age,Constant\na person,30,5\n');
    expect(readFileSync(join(dir, 'const-batch', 'examples', 'cases.jsonl'), 'utf8')).toContain('"id":"an empty person"');
    writeFileSync(join(dir, 'cases.jsonl'), JSON.stringify({ id: 'facts', inputs: { Person: { age: 30 } } }));
    const result = JSON.parse(batch(dir, 'const-batch', ['run', 'cases.jsonl', '--now', NOW, '--format', 'json']).out) as BatchRunResult;
    expect(result.cases.map((c) => [c.id, c.status, c.result?.Result])).toEqual([['facts', 'decided', 10]]);
  }, 60_000);

  it('makes an input decision with its facts read as null when missing inputs are allowed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    writeFileSync(join(dir, 'total.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Total" namespace="urn:total">
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>if Amount = null then 5 else Amount * 2</text></literalExpression></decision>
  <decision id="d_result" name="Result"><variable name="Result" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_total"/></informationRequirement>
    <literalExpression><text>Total * 2</text></literalExpression></decision>
  <decisionService id="ds" name="Result service"><variable name="Result service"/>
    <outputDecision href="#d_result"/><inputDecision href="#d_total"/></decisionService>
</definitions>`);
    expect((await buildBatchPackage({ dmnPath: join(dir, 'total.dmn'), outDir: join(dir, 'out'), batchJs })).ok).toBe(true);
    writeFileSync(join(dir, 'cases.jsonl'), [{ id: 'none', inputs: {} }, { id: 'null', inputs: { Amount: null } }, { id: 'three', inputs: { Amount: 3 } }].map((c) => JSON.stringify(c)).join('\n'));
    const result = JSON.parse(batch(dir, 'out', ['run', 'cases.jsonl', '--now', NOW, '--allow-missing', '--format', 'json']).out) as BatchRunResult;
    expect(result.cases.map((c) => [c.id, c.status, c.result?.Result])).toEqual([['none', 'decided', 10], ['null', 'decided', 10], ['three', 'decided', 12]]);
    // a CSV row gives the facts of the input decision, as a JSON case does: the map has a column for them
    const map = JSON.parse(batch(dir, 'out', ['map']).out) as ColumnMap;
    expect(map.inputs).toEqual({ Total: 'Total', Amount: 'Amount' });
    writeFileSync(join(dir, 'map.json'), JSON.stringify({ id: 'id', inputs: { Amount: 'Amount' } }));
    writeFileSync(join(dir, 'cases.csv'), 'id,Amount\nthree,3\nvalue,\n');
    for (const extra of [[], ['--allow-missing']]) {
      const csv = JSON.parse(batch(dir, 'out', ['run', 'cases.csv', '--map', 'map.json', '--now', NOW, '--format', 'json', ...extra]).out) as BatchRunResult;
      expect(csv.problems ?? []).toEqual([]);
      expect(csv.cases.map((c) => [c.id, c.status, c.result?.Result ?? c.needs])).toEqual([['three', 'decided', 12], extra.length ? ['value', 'decided', 10] : ['value', 'needs-input', ['Total']]]);
    }
  }, 60_000);

  it('keeps a case that a CSV cell cannot hold exactly out of the CSV example', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    writeFileSync(join(dir, 'tags.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Tags" namespace="urn:tags">
  <itemDefinition name="tTags" isCollection="true"><typeRef>string</typeRef></itemDefinition>
  <inputData id="in_tags" name="Tags"><variable name="Tags" typeRef="tTags"/></inputData>
  <inputData id="in_note" name="Note"><variable name="Note" typeRef="string"/></inputData>
  <decision id="d_count" name="Count"><variable name="Count" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_tags"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_note"/></informationRequirement>
    <literalExpression><text>count(Tags) + string length(Note)</text></literalExpression></decision>
</definitions>`);
    writeFileSync(join(dir, 'tags.tests.yaml'), `model: tags.dmn
cases:
  - name: plain
    inputs: { Tags: [a, b], Note: x }
    expect: { Count: 3 }
  - name: separator in a tag
    inputs: { Tags: ["a;b"], Note: x }
    expect: { Count: 2 }
  - name: the text "#null"
    inputs: { Tags: [a], Note: "#null" }
    expect: { Count: 6 }
  - name: empty list
    inputs: { Tags: [], Note: "" }
    expect: { Count: 0 }
`);
    const out = await buildBatchPackage({ dmnPath: join(dir, 'tags.dmn'), batchJs });
    expect(out).toMatchObject({ ok: true, tests: { total: 4, passed: 4 } });
    const csv = readFileSync(join(dir, 'tags-batch', 'examples', 'cases.csv'), 'utf8');
    expect(csv).toBe('id,Tags,Note\nplain,a;b,x\nseparator in a tag,"[""a;b""]",x\n');
    const args = ['--now', NOW, '--format', 'json'];
    const json = JSON.parse(batch(dir, 'tags-batch', ['run', 'tags-batch/examples/cases.jsonl', ...args]).out) as BatchRunResult;
    const table = JSON.parse(batch(dir, 'tags-batch', ['run', 'tags-batch/examples/cases.csv', '--map', 'tags-batch/examples/map.json', ...args]).out) as BatchRunResult;
    expect(json.cases.map((c) => [c.id, c.result?.Count])).toEqual([['plain', 3], ['separator in a tag', 2], ['the text "#null"', 6], ['empty list', 0]]);
    expect(table.cases.map((c) => [c.id, c.result?.Count])).toEqual([['plain', 3], ['separator in a tag', 2]]);
  }, 60_000);

  it('writes the test cases as examples: the CSV rows give the same results as the JSON lines', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.dmn'), join(dir, 'psd2.dmn'));
    copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.tests.yaml'), join(dir, 'psd2.tests.yaml'));
    const out = await buildBatchPackage({ dmnPath: join(dir, 'psd2.dmn'), service: 'SCA check', batchJs });
    expect(out).toMatchObject({ ok: true, tests: { total: 139, passed: 139 } });
    expect(out.files?.map((f) => f.path).sort()).toEqual(['README.md', 'batch.mjs', 'examples/cases.csv', 'examples/cases.jsonl', 'examples/map.json', 'model/manifest.json', 'model/psd2.dmn']);
    const args = ['--allow-missing', '--now', NOW, '--format', 'json'];
    const json = JSON.parse(batch(dir, 'psd2-batch', ['run', 'psd2-batch/examples/cases.jsonl', ...args]).out) as BatchRunResult;
    const csv = JSON.parse(batch(dir, 'psd2-batch', ['run', 'psd2-batch/examples/cases.csv', '--map', 'psd2-batch/examples/map.json', ...args]).out) as BatchRunResult;
    expect(json.counts).toEqual({ total: 139, decided: 139, needsInput: 0, error: 0 });
    expect(csv.counts).toEqual(json.counts);
    expect(csv.cases.map((c) => [c.id, c.result])).toEqual(json.cases.map((c) => [c.id, c.result]));
    expect(readFileSync(join(dir, 'psd2-batch', 'README.md'), 'utf8')).toContain('node batch.mjs compare ../new-version-batch cases.csv --map map.json');
  }, 120_000);
});

describe('the parts of the batch runner', () => {
  it('reads CSV with quotes, line breaks in a cell, and the delimiter of the header row', () => {
    expect(parseCsv('a,b\n"x, ""y""",2\r\n"two\nlines",3\n\n').rows).toEqual([
      { line: 1, cells: ['a', 'b'] },
      { line: 2, cells: ['x, "y"', '2'] },
      { line: 3, cells: ['two\nlines', '3'] },
    ]);
    expect(parseCsv('a;b\n1,5;2').rows[1].cells).toEqual(['1,5', '2']);
    // a quoted empty cell is a row (a case with a missing value), an empty line or a line of spaces is not
    expect(parseCsv('X\n""\n3\n  \n\n').rows).toEqual([{ line: 1, cells: ['X'] }, { line: 2, cells: [''] }, { line: 3, cells: ['3'] }]);
    expect(parseCsv('X\n3\n""').rows.map((r) => r.cells)).toEqual([['X'], ['3'], ['']]);
    // a quote that is not closed, with spaces only: the row stays, so that the run says so
    expect(parseCsv('X\n3\n"  ').rows[2]).toEqual({ line: 3, cells: ['  '], open: true });
    expect(parseCsv('a\tb\n1\t2').delimiter).toBe('\t');
    expect(parseCsv('"Amount;in;USD",id\n5,a').rows[1].cells).toEqual(['5', 'a']);
    expect(parseCsv('"a\tb\nc",d\n1,2').delimiter).toBe(',');
    expect(parseCsv('a,b\n"open,1\n2,3').rows[1]).toMatchObject({ line: 2, open: true });
  });

  it('reads a cell by the type of its input: empty is missing, #null is null, TRUE and 0 are values', () => {
    expect(cellValue('', { type: 'number' })).toBeUndefined();
    expect(cellValue(' #NULL ', { type: 'string' })).toBeNull();
    expect(cellValue('0', { type: 'number' })).toBe(0);
    expect(cellValue('1e3', { type: 'number' })).toBe(1000);
    expect(cellValue('12 000', { type: 'number' })).toBe('12 000');
    expect(cellValue('FALSE', { type: 'boolean' })).toBe(false);
    expect(cellValue('yes', { type: 'boolean' })).toBe('yes');
    expect(cellValue('a; b ;', { type: 'array', items: { type: 'string' } })).toEqual(['a', 'b']);
    expect(cellValue('1|2', { type: 'array', items: { type: 'number' } }, '|')).toEqual([1, 2]);
    expect(cellValue('[]', { type: 'array', items: { type: 'string' } })).toEqual([]);
    expect(cellValue('{"a": 1}', { type: 'object' })).toEqual({ a: 1 });
    expect(cellValue('2026-12-11', { type: 'string', format: 'date' })).toBe('2026-12-11');
  });

  it('builds structures from the paths of the map, also under an input whose name has a dot', () => {
    const info = { name: 'D', kind: 'decision' as const, results: [], inputs: [{ name: 'other.Customer', schema: { type: 'object', properties: { age: { type: 'number' }, name: { type: 'string' } } } }] };
    const read = casesFromCsv('id,Age,Name\nc1,40,Bo\nc2,,Al\n', { id: 'id', inputs: { 'other.Customer.age': 'Age', 'other.Customer.name': 'Name' } }, info);
    expect(read.cases).toEqual([
      { line: 2, id: 'c1', inputs: { 'other.Customer': { age: 40, name: 'Bo' } } },
      { line: 3, id: 'c2', inputs: { 'other.Customer': { name: 'Al' } } },
    ]);
    expect(columnMapFor(info)).toEqual({ id: 'id', inputs: { 'other.Customer.age': 'other.Customer.age', 'other.Customer.name': 'other.Customer.name' } });
  });

  it('reads a field whose name has a dot', () => {
    const dotted = { name: 'D', kind: 'decision' as const, results: [], inputs: [{ name: 'Person', schema: { type: 'object', properties: { 'net.income': { type: 'number' }, age: { type: 'number' } } } }] };
    expect(Object.keys(columnMapFor(dotted).inputs)).toEqual(['Person.net.income', 'Person.age']);
    expect(resolvePath('Person.net.income', dotted)).toMatchObject({ input: 'Person', fields: ['net.income'], schema: { type: 'number' } });
    const read = casesFromCsv('id,Person.net.income,Person.age\nc1,5000,40\n', columnMapFor(dotted), dotted);
    expect(read.cases).toEqual([{ line: 2, id: 'c1', inputs: { Person: { 'net.income': 5000, age: 40 } } }]);
  });

  it('gives the case id another column when an input is named "id"', () => {
    const info = { name: 'D', kind: 'decision' as const, results: [], inputs: [{ name: 'id', schema: { type: 'string' } }, { name: 'Case id', schema: { type: 'string' } }] };
    const map = columnMapFor(info);
    expect(map.id).toBe('case id 2');
    const read = casesFromCsv(`${map.id},id,Case id\nexample,actual-value,x\n`, map, info);
    expect(read.cases).toEqual([{ line: 2, id: 'example', inputs: { id: 'actual-value', 'Case id': 'x' } }]);
  });

  it('gives a cell text a value with "values" of the map, and refuses a key that the map does not know', () => {
    // the black box test of 2026-12-12: a CSV with yes and no, and a guessed "values" that was ignored without a word
    const info = { name: 'D', kind: 'decision' as const, results: [], inputs: [{ name: 'Claim', schema: { type: 'object', properties: { receipt: { type: 'boolean' }, amount: { type: 'number' } } } }] };
    const parsed = parseColumnMap(JSON.stringify({ id: 'id', inputs: { 'Claim.receipt': { column: 'Receipt', values: { yes: true, No: false, 'n/a': null } }, 'Claim.amount': 'Amount' } }));
    expect(parsed.error).toBeUndefined();
    const read = casesFromCsv('id,Receipt,Amount\nc1,yes,10\nc2,NO,20\nc3,n/a,30\nc4,TRUE,40\nc5,,50\n', parsed.map!, info);
    expect(read.cases.map((c) => c.inputs)).toEqual([{ Claim: { receipt: true, amount: 10 } }, { Claim: { receipt: false, amount: 20 } }, { Claim: { receipt: null, amount: 30 } }, { Claim: { receipt: true, amount: 40 } }, { Claim: { amount: 50 } }]);
    expect(parseColumnMap(JSON.stringify({ inputs: { 'Claim.receipt': { column: 'Receipt', valus: { yes: true } } } })).error).toBe('The column map gives "Claim.receipt" the key "valus", which it does not know. A column has "column", "separator" (for a list) and "values" (the value for a cell text, for example {"yes": true, "no": false}).');
    expect(parseColumnMap(JSON.stringify({ inputs: {}, columns: {} })).error).toBe('The column map has the key "columns", which it does not know. A map has "id" and "inputs".');
    expect(parseColumnMap(JSON.stringify({ inputs: { 'Claim.receipt': { column: 'Receipt', values: ['yes'] } } })).error).toContain('a wrong value');
  });
});

describe('the command and the API for --target batch', () => {
  it('builds with "dmn build --target batch" and with buildTarget', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    cpSync(fixture, dir, { recursive: true });
    const json = await cli(['build', join(dir, 'v1', 'credit-limit.dmn'), '--target', 'batch', '--json']);
    expect(json.code, json.err).toBe(0);
    expect(JSON.parse(json.out)).toMatchObject({ ok: true, target: 'batch', name: 'credit-limit', packageVersion: '1.0.0', decisions: ['Credit check'], outDir: join(dir, 'v1', 'credit-limit-batch') });
    const text = await cli(['build', join(dir, 'v1', 'credit-limit.dmn'), '--target', 'batch', '--out', join(dir, 'other')]);
    expect(text.out).toContain(`Wrote the batch runner credit-limit 1.0.0 in ${join(dir, 'other')} (5 files, no test cases: add credit-limit.tests.yaml to check the decisions, see "dmn help tests").`);
    expect((await cli(['build', join(dir, 'v1', 'credit-limit.dmn'), '--target', 'batch', '--description', 'x'])).err).toContain('--description is only for --target apm and --target js.');
    expect((await cli(['build', join(dir, 'v1', 'credit-limit.dmn'), '--target', 'batch', '--name', 'Bad/Name'])).code).toBe(2);
    const api = await buildTarget({ target: 'batch', dmnPath: join(dir, 'v2', 'credit-limit.dmn'), outDir: join(dir, 'api'), batchJs });
    expect(api).toMatchObject({ target: 'batch', ok: true, version: '1.1.0' });
  }, 60_000);
});
