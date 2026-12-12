/**
 * The high findings of a review of the command dmn (12 December 2026, @trohde/dmn 1.27.2): a wrong output path
 * replaced the source, an empty --out wrote to the current folder, a rebuild removed a file of the user or kept old
 * test data, a failed calculation in an imported model passed, the batch runner lost digits, a test file of the wrong
 * shape passed, and a failed build left files half new. Each test fails without its fix.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { compileWizard } from '../src/compile';
import { cellValue, losesDigits } from '../src/decision/batch';
import { buildBatchPackage } from '../src/decision/batch-package';
import { readTestCases } from '../src/decision/build-core';
import { createDecider } from '../src/decision/decider';
import { buildJsPackage } from '../src/decision/js-package';
import { buildDecisionPackage } from '../src/decision/package';
import { buildPythonPackage, findPython } from '../src/decision/python-package';
import { isModelFileName, overwriteProblem, placeProblem } from '../src/out-guard';

const NS = 'https://www.omg.org/spec/DMN/20240513/MODEL/';
const FEE = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="${NS}" id="fee" name="Fee" namespace="https://example.org/dmn/fee">
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <decision id="d_fee" name="Fee"><variable name="Fee" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <literalExpression><text>Amount + 1</text></literalExpression></decision>
</definitions>
`;
const FEE_TESTS = 'cases:\n  - name: one\n    inputs: { Amount: 1 }\n    expect: { Fee: 2 }\n';
const CALC = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="${NS}" id="calc" name="Calc" namespace="https://example.org/dmn/calc">
  <inputData id="in_div" name="Divisor"><variable name="Divisor" typeRef="number"/></inputData>
  <decision id="d_cost" name="Cost"><variable name="Cost" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_div"/></informationRequirement>
    <literalExpression><text>10 / Divisor</text></literalExpression></decision>
  <decision id="d_maybe" name="Maybe"><variable name="Maybe" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_div"/></informationRequirement>
    <literalExpression><text>if Divisor = 0 then null else 1</text></literalExpression></decision>
</definitions>
`;
const MAIN = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="${NS}" id="main" name="Main" namespace="https://example.org/dmn/main">
  <import namespace="https://example.org/dmn/calc" name="calc" locationURI="calc.dmn" importType="${NS}"/>
  <inputData id="in_n" name="N"><variable name="N" typeRef="number"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredDecision href="https://example.org/dmn/calc#d_cost"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_n"/></informationRequirement>
    <literalExpression><text>calc.Cost + N</text></literalExpression></decision>
</definitions>
`;
const PREC = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="${NS}" id="prec" name="Prec" namespace="https://example.org/dmn/prec">
  <inputData id="in_a" name="A"><variable name="A" typeRef="number"/></inputData>
  <decision id="d_diff" name="Diff"><variable name="Diff" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_a"/></informationRequirement>
    <literalExpression><text>A - 9007199254740992</text></literalExpression></decision>
</definitions>
`;

/** A new folder with fee.dmn and fee.tests.yaml. */
function feeFolder(tests = true): { dir: string; dmn: string; tests: string } {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-review-'));
  writeFileSync(join(dir, 'fee.dmn'), FEE);
  if (tests) writeFileSync(join(dir, 'fee.tests.yaml'), FEE_TESTS);
  return { dir, dmn: join(dir, 'fee.dmn'), tests: join(dir, 'fee.tests.yaml') };
}

const run = async (...argv: string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { code, out: out.join('\n'), err: err.join('\n') };
};

describe('the review of the command dmn of 12 December 2026', () => {
  it('High 1: a report or a build never writes over the model, its companion files or another file that it reads', async () => {
    const { dir, dmn, tests } = feeFolder();
    for (const argv of [
      ['test', dmn, '--json', '-o', tests],
      ['test', dmn, '--reporter', 'junit', '-o', dmn],
      ['test', dmn, '--json', '-o', join(dir, 'other.wizard.yml')],
      ['build', dmn, '-o', dmn],
      ['build', dmn, '-o', join(dir, 'sub', '..', 'fee.tests.yaml')],
    ]) {
      const r = await run(...argv);
      expect([argv.join(' '), r.code]).toEqual([argv.join(' '), 2]);
      expect(r.err).toMatch(/has the name of a model file/);
    }
    expect(readFileSync(dmn, 'utf8')).toBe(FEE);
    expect(readFileSync(tests, 'utf8')).toBe(FEE_TESTS);
    expect(existsSync(join(dir, 'other.wizard.yml'))).toBe(false);

    // a model with the extension .xml, and a sidecar with a name of its own: the same file, by another path
    writeFileSync(join(dir, 'model.xml'), FEE);
    writeFileSync(join(dir, 'look.yaml'), 'model:\n  file: model.xml\n');
    const xml = await run('test', join(dir, 'model.xml'), '--reporter', 'junit', '-o', join(dir, 'sub', '..', 'model.xml'));
    expect(xml.code).toBe(2);
    expect(xml.err).toMatch(/is a file that the command reads\. It would be lost/);
    expect(readFileSync(join(dir, 'model.xml'), 'utf8')).toBe(FEE);
    const look = await run('build', join(dir, 'model.xml'), '--sidecar', join(dir, 'look.yaml'), '-o', join(dir, 'look.yaml'));
    expect(look.code).toBe(2);
    expect(readFileSync(join(dir, 'look.yaml'), 'utf8')).toBe('model:\n  file: model.xml\n');
    const api = await compileWizard({ dmnPath: join(dir, 'model.xml'), sidecarPath: join(dir, 'look.yaml'), outPath: join(dir, 'look.yaml') });
    expect(api).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'outPath' })] });

    // a report with the extension .xml is still a report
    expect((await run('test', dmn, '--reporter', 'junit', '-o', join(dir, 'junit.xml'))).code).toBe(0);
    expect(readFileSync(join(dir, 'junit.xml'), 'utf8')).toMatch(/^<\?xml/);

    // a package built from the copy of the model in an earlier package: the build would replace its own input
    const pkg = join(dir, 'pkg');
    expect((await buildDecisionPackage({ dmnPath: dmn, outDir: pkg })).ok).toBe(true);
    const copy = join(pkg, '.apm', 'skills', 'fee', 'assets', 'fee.dmn');
    const again = await run('build', copy, '--target', 'apm', '-o', pkg, '--no-tests');
    expect(again.code).toBe(2);
    expect(again.err).toMatch(/a file that the command reads/);
    expect(readFileSync(copy, 'utf8')).toBe(FEE);
  });

  it('High 1: the guards find the same file by another path, and the names of model files', () => {
    const { dir, dmn } = feeFolder();
    expect(overwriteProblem([join(dir, '.', 'fee.dmn')], [dmn])).toMatch(/is a file that the command reads/);
    expect(overwriteProblem([join(dir, 'new.html')], [dmn])).toBeUndefined();
    expect(overwriteProblem([join(dir, 'x')], [dmn], [dir])).toMatch(/replaces the folder/);
    expect(['a.dmn', 'a.DMN', 'a.tests.yaml', 'a.wizard.yml', 'a.service.yaml'].every(isModelFileName)).toBe(true);
    expect(['a.xml', 'a.yaml', 'report.json', 'a.wizard.html'].some(isModelFileName)).toBe(false);
    expect(placeProblem(dir)).toMatch(/is a folder/);
    expect(placeProblem(join(dmn, 'x.html'))).toMatch(/is a file, but the build needs a folder there/);
    expect(placeProblem(join(dir, 'new', 'deep', 'x.html'))).toBeUndefined();
  });

  it('High 2: an empty output path is a wrong command line, and the API refuses it too', async () => {
    const { dir, dmn } = feeFolder(false);
    for (const argv of [
      ['build', dmn, '--out='],
      ['build', dmn, '--target', 'js', '--out='],
      ['build', dmn, '--target', 'js', '-o', ' '],
      ['build', dmn, '--target', 'apm', '--out', ''],
      ['test', dmn, '--out='],
      ['build', dmn, '--sidecar='],
    ]) {
      const r = await run(...argv);
      expect([argv.join(' '), r.code, r.err]).toEqual([argv.join(' '), 2, expect.stringMatching(/needs a value: it is empty/)]);
    }
    expect(readdirSync(dir)).toEqual(['fee.dmn']);
    for (const build of [buildJsPackage, buildBatchPackage, buildDecisionPackage]) {
      const r = await build({ dmnPath: dmn, outDir: ' ' });
      expect(r).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'out', message: expect.stringMatching(/"outDir" is empty/) })] });
    }
    expect(await compileWizard({ dmnPath: dmn, outPath: '' })).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'outPath' })] });
  });

  it('High 3: an APM rebuild keeps a file of the user in assets/, and stops', async () => {
    const { dir, dmn } = feeFolder();
    const pkg = join(dir, 'pkg');
    expect((await buildDecisionPackage({ dmnPath: dmn, outDir: pkg })).ok).toBe(true);
    const assets = join(pkg, '.apm', 'skills', 'fee', 'assets');
    for (const name of ['team.txt', join('imports', 'notes.dmn')]) {
      mkdirSync(join(assets, 'imports'), { recursive: true });
      writeFileSync(join(assets, name), 'mine');
      const r = await buildDecisionPackage({ dmnPath: dmn, outDir: pkg });
      expect(r).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'skill', message: expect.stringMatching(/files that the build did not write/) })] });
      expect(readFileSync(join(assets, name), 'utf8')).toBe('mine');
      rmSync(join(assets, name));
    }
    // the files that the manifest names are of the build: a rebuild replaces them
    rmSync(join(assets, 'imports'), { recursive: true });
    expect((await buildDecisionPackage({ dmnPath: dmn, outDir: pkg })).ok).toBe(true);
    // a name with two dots is a name, not a step out of the folder (Codex review of PR 240)
    writeFileSync(join(dir, 'fee..dmn'), FEE);
    const dots = join(dir, 'dots');
    expect((await buildDecisionPackage({ dmnPath: join(dir, 'fee..dmn'), outDir: dots, name: 'fee', tests: false })).ok).toBe(true);
    expect((await buildDecisionPackage({ dmnPath: join(dir, 'fee..dmn'), outDir: dots, name: 'fee', tests: false })).ok).toBe(true);
  });

  it('High 4: a decision of an imported model that fails does not pass as null; a valid null still passes', () => {
    const made = createDecider({ dmnXml: MAIN, imports: [CALC] });
    const decider = made.decider!;
    const out = decider.check([
      { name: 'zero', inputs: { N: 1, 'calc.Divisor': 0 }, expect: { 'calc.Cost': null } },
      { name: 'valid null', inputs: { N: 1, 'calc.Divisor': 0 }, expect: { 'calc.Maybe': null } },
      { name: 'good', inputs: { N: 1, 'calc.Divisor': 2 }, expect: { 'calc.Cost': 5 } },
    ]);
    expect(out.cases.map((c) => [c.name, c.pass])).toEqual([['zero', false], ['valid null', true], ['good', true]]);
    expect(out.cases[0].problems?.join(' ')).toMatch(/Division by zero/);
    // the imported model alone gives the same answer
    expect(createDecider({ dmnXml: CALC }).decider!.check([{ name: 'zero', inputs: { Divisor: 0 }, expect: { Cost: null } }]).failed).toBe(1);
  });

  it('High 5: a number cell of a CSV file keeps all its digits', () => {
    expect(cellValue('9007199254740993', { type: 'number' })).toBe('9007199254740993');
    expect(cellValue('0.12345678901234567890', { type: 'number' })).toBe('0.12345678901234567890');
    expect(cellValue('1250.5', { type: 'number' })).toBe(1250.5);
    expect(cellValue('1e21', { type: 'number' })).toBe(1e21);
    expect(cellValue('-0.000120', { type: 'number' })).toBe(-0.00012);
    expect(['0.1', '12.50', '+7', '1E-7', '-0', '9007199254740992'].some(losesDigits)).toBe(false);
    const decider = createDecider({ dmnXml: PREC }).decider!;
    expect(decider.decide({ A: cellValue('9007199254740993', { type: 'number' }) }).result).toEqual({ Diff: 1 });
  });

  it('High 6: "inputs" or "expect" of the wrong shape is a fault of the test file, not an empty map', async () => {
    const wrong = (cases: string) => readTestCases(`cases:\n${cases}`).error;
    expect(wrong('  - name: a\n    inputs: [2]\n    expect: { Fee: null }\n')).toMatch(/"inputs" of case 1 \("a"\) is a list\. It must be a map of the input names/);
    expect(wrong('  - name: b\n    inputs: { Amount: 1 }\n    expect: 99\n')).toMatch(/"expect" of case 1 \("b"\) is the number 99\. It must be a map of the decision names/);
    expect(wrong('  - inputs: { Amount: 1 }\n    expected: yes\n')).toMatch(/"expected" of case 1 is a text/);
    // not there, or empty: an empty map, as the document says
    expect(readTestCases('cases:\n  - name: c\n    inputs:\n    expect:\n')).toMatchObject({ cases: [{ name: 'c', inputs: {}, expect: {} }] });
    const { dir, dmn } = feeFolder(false);
    writeFileSync(join(dir, 'bad.yaml'), 'cases:\n  - name: bad\n    inputs: [2]\n    expect: { Fee: null }\n');
    const r = await run('test', dmn, '--tests', join(dir, 'bad.yaml'));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/is a list/);
    expect((await buildJsPackage({ dmnPath: dmn, outDir: join(dir, 'js'), tests: join(dir, 'bad.yaml') })).ok).toBe(false);
  });

  it('High 7: a rebuild with no test cases removes the examples of the earlier build that held them', async () => {
    const { dir, dmn } = feeFolder();
    const out = join(dir, 'batch');
    expect((await buildBatchPackage({ dmnPath: dmn, outDir: out })).ok).toBe(true);
    expect(readdirSync(join(out, 'examples')).sort()).toEqual(['cases.csv', 'cases.jsonl', 'map.json']);
    const again = await buildBatchPackage({ dmnPath: dmn, outDir: out, tests: false });
    expect(again.ok).toBe(true);
    expect(readdirSync(join(out, 'examples'))).toEqual(['map.json']);
    expect(again.problems).toEqual([expect.objectContaining({ severity: 'warning', path: 'examples', message: expect.stringMatching(/removed examples\/cases\.jsonl and examples\/cases\.csv/) })]);
    // a folder with the name of an example is not of the build: it stays, with its files (Codex review of PR 240)
    mkdirSync(join(out, 'examples', 'cases.csv'));
    writeFileSync(join(out, 'examples', 'cases.csv', 'notes.txt'), 'mine');
    expect((await buildBatchPackage({ dmnPath: dmn, outDir: out, tests: false })).problems).toEqual([]);
    expect(readFileSync(join(out, 'examples', 'cases.csv', 'notes.txt'), 'utf8')).toBe('mine');
  });

  it.skipIf(!findPython())('High 7: the Python module too', async () => {
    const { dir, dmn } = feeFolder();
    const out = join(dir, 'py');
    expect((await buildPythonPackage({ dmnPath: dmn, outDir: out })).ok).toBe(true);
    expect(existsSync(join(out, 'examples', 'inputs.json'))).toBe(true);
    const again = await buildPythonPackage({ dmnPath: dmn, outDir: out, tests: false });
    expect(again.ok).toBe(true);
    expect(existsSync(join(out, 'examples'))).toBe(false);
    expect(again.problems.map((p) => p.message).join(' ')).toMatch(/removed examples\/inputs\.json/);
    mkdirSync(join(out, 'examples', 'inputs.json'), { recursive: true });
    writeFileSync(join(out, 'examples', 'inputs.json', 'notes.txt'), 'mine');
    expect((await buildPythonPackage({ dmnPath: dmn, outDir: out, tests: false })).ok).toBe(true);
    expect(readFileSync(join(out, 'examples', 'inputs.json', 'notes.txt'), 'utf8')).toBe('mine');
  });

  it('High 8: a build that cannot write a file writes nothing; a wizard writes its HTML file last', async () => {
    const { dir, dmn } = feeFolder(false);
    const js = join(dir, 'js');
    expect((await buildJsPackage({ dmnPath: dmn, outDir: js })).ok).toBe(true);
    writeFileSync(join(js, 'index.mjs'), 'old');
    rmSync(join(js, 'examples'), { recursive: true });
    writeFileSync(join(js, 'examples'), 'a file where the folder was');
    const r = await buildJsPackage({ dmnPath: dmn, outDir: js });
    expect(r).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'write', message: expect.stringMatching(/is a file, but the build needs a folder there.*Nothing was written/) })] });
    expect(readFileSync(join(js, 'index.mjs'), 'utf8')).toBe('old');

    const page = join(dir, 'w', 'fee.html');
    const first = await compileWizard({ dmnPath: dmn, outPath: page, scripts: 'external' });
    expect(first.ok).toBe(true);
    const script = first.scripts!.find((s) => s.role === 'runtime')!.path!;
    rmSync(script);
    mkdirSync(script);
    writeFileSync(page, 'old');
    const second = await compileWizard({ dmnPath: dmn, outPath: page, scripts: 'external' });
    expect(second).toMatchObject({ ok: false, problems: [expect.objectContaining({ path: 'write', message: expect.stringMatching(/is a folder, but the build writes a file there.*Nothing was written/) })] });
    expect(readFileSync(page, 'utf8')).toBe('old');
  });
});
