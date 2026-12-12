// The help of the command `dmn` (2026-12-12): agents in a black box test had only the command. They could not find the
// format of the sidecar and of the test file, and a one-line error came with 100 lines of help. These tests keep the
// help short where it must be short, and keep each example of the help valid against a real model.
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { ALL_HELP, BUILD_HELP, CHECK_HELP, DECIDE_HELP, HELP_NAMES, OVERVIEW, SERVICE_HELP, SIDECAR_HELP, TARGETS_HELP, TESTS_HELP, TEST_HELP } from '../src/cli-help';
import { compileWizard } from '../src/compile';
import { createDecider } from '../src/decision/decider';
import { parseServiceFile } from '../src/decision/service-file';
import { answersOf } from '../src/validate';

const fixture = fileURLToPath(new URL('./help/', import.meta.url));

async function run(...argv: string[]) {
  let out = '';
  let err = '';
  const code = await runCli(argv, { out: (t) => (out += `${t}\n`), err: (t) => (err += `${t}\n`) });
  return { code, out, err };
}

/** A copy of the expense model, the model of the examples in the help. */
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-help-'));
  cpSync(fixture, dir, { recursive: true });
  return dir;
}

/** The YAML example of a topic: the lines with an indent of two, from the first key to the first blank line after it. */
function example(text: string, firstKey: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`  ${firstKey}`));
  const end = lines.findIndex((l, i) => i > start && !l.startsWith('  ') && l.trim() !== '');
  return lines.slice(start, end).filter((l) => l.trim() !== '').map((l) => l.slice(2)).join('\n');
}

describe('the help of dmn', () => {
  it('gives a short overview, with the commands, the files next to a model and the topics', async () => {
    for (const argv of [['--help'], ['-h'], ['help']]) {
      const help = await run(...argv);
      expect([help.code, help.err]).toEqual([0, '']);
      expect(help.out.trim()).toBe(OVERVIEW);
    }
    expect(OVERVIEW.split('\n').length).toBeLessThan(45);
    for (const word of ['build <model.dmn>', 'check <model.dmn>', 'test <model.dmn>', 'targets', '<name>.wizard.yaml', '<name>.tests.yaml', '<name>.service.yaml', 'dmn help decide', '--target <where>']) expect(OVERVIEW).toContain(word);
    for (const name of HELP_NAMES) expect(OVERVIEW).toContain(name);
    const index = OVERVIEW.split('Help: dmn help ').at(-1);
    for (const name of ['inspect', 'decide', 'explain', 'diff', 'replay']) expect(index).toContain(name);
    // with no command: the overview, and the exit code of a wrong command line
    const none = await run();
    expect([none.code, none.out]).toEqual([2, '']);
    expect(none.err).toContain('Give a command.');
    expect(none.err).toContain('Commands:');
  });

  it('gives the help of one command with "dmn help <command>" and "dmn <command> --help"', async () => {
    const texts: Record<string, string> = { build: BUILD_HELP, check: CHECK_HELP, test: TEST_HELP, targets: TARGETS_HELP };
    for (const [name, text] of Object.entries(texts)) {
      expect((await run('help', name)).out.trim()).toBe(text);
      expect((await run(name, '--help')).out.trim()).toBe(text);
      expect((await run(name, 'model.dmn', '-h')).out.trim()).toBe(text);
    }
    const topics: Record<string, string> = { sidecar: SIDECAR_HELP, tests: TESTS_HELP, service: SERVICE_HELP, decide: DECIDE_HELP, wizard: SIDECAR_HELP, all: ALL_HELP };
    for (const [name, text] of Object.entries(topics)) expect((await run('help', name)).out.trim()).toBe(text);
    const unknown = await run('help', 'nothing');
    expect([unknown.code, unknown.err.trim()]).toEqual([2, `There is no help for "nothing". The help: dmn help ${HELP_NAMES.join(' | ')}, or a target: standard, confluence, apm, js, batch, python, excel.`]);
    // a target is a topic too (a second black box test: "dmn help excel" was an error)
    const excel = await run('help', 'Excel');
    expect(excel.code).toBe(0);
    expect(excel.out).toContain('--target excel: Not a wizard but an Excel workbook');
    expect(excel.out).toContain('It needs Excel with Python in Excel (Microsoft 365).');
    expect(excel.out).toMatch(/The options: --out, --json, --dmn, --name, [\s\S]*--now\.\sWhat each one does: "dmn help build"\./);
    expect((await run('help', 'batch')).out).toMatch(/A CSV file needs a column map\s\(--map\)/);
    expect((await run('help', 'standard')).out).toContain('--target standard (the default): ');
    expect((await run('help', 'standard')).out).toContain('--sidecar, --no-sidecar');
    for (const t of ['standard', 'confluence', 'apm', 'js', 'batch', 'python', 'excel']) expect(ALL_HELP).toContain(`--target ${t}`);
    // after --, "--help" is a file name, not a request for help
    expect((await run('check', '--', '--help')).err).toContain('The file "--help" does not exist.');
  });

  it('says a wrong command line in one line, with the place of the help, and not the full help', async () => {
    const dir = folder();
    const model = join(dir, 'expense-approval.dmn');
    const option = await run('build', model, '--colour');
    expect([option.code, option.out, option.err]).toEqual([2, '', 'Unknown option "--colour".\nRun "dmn help build" for the options of "build".\n']);
    expect((await run('test', join(dir, 'nothing.dmn'))).err).toBe('The file "' + join(dir, 'nothing.dmn') + '" does not exist.\nRun "dmn help test" for the options of "test".\n');
    // a positional file after the model needs --input
    const decide = await run('decide', model, 'inputs.json');
    expect(decide.code).toBe(2);
    expect(decide.err).toBe('Give one model. Put --input before the inputs file.\nTry \'dmn decide model.dmn --input case.json\'. Run "dmn help decide" for the options.\n');
    expect((await run('evaluate', model)).err).toContain('Try "dmn decide model.dmn --input inputs.json". See "dmn help decide".');
    expect((await run('init', model)).err).toContain('"dmn help sidecar" and "dmn help tests" give the formats');
    expect((await run('validate', model)).err).toContain('use "dmn check <model.dmn>"');
  });

  it('says what the mode of a wizard means, and where the words come from', async () => {
    const dir = folder();
    const model = join(dir, 'expense-approval.dmn');
    const plain = await run('check', model);
    expect([plain.code, plain.out.trim()]).toEqual([0, 'OK: expense-approval.dmn is a valid form wizard (it asks for the inputs, then shows the decision). It has no sidecar, so it shows the names of the model. For your own words, order and look, write expense-approval.wizard.yaml: see "dmn help sidecar".']);
    expect((await run('check', model, '--no-sidecar')).out.trim()).toBe('OK: expense-approval.dmn is a valid form wizard (it asks for the inputs, then shows the decision).');
    expect((await run('build', model)).out).toContain('form wizard). It has no sidecar, so it shows the names of the model.');
  });

  it('has a sidecar example that is valid for its model, with no warning', async () => {
    const dir = folder();
    const sidecar = example(SIDECAR_HELP, 'model:');
    expect(sidecar).toContain('layout: focus');
    writeFileSync(join(dir, 'expense-approval.wizard.yaml'), sidecar);
    const checked = await compileWizard({ sidecarPath: join(dir, 'expense-approval.wizard.yaml') });
    expect([checked.ok, checked.mode, checked.problems]).toEqual([true, 'form', []]);
    const built = await run('build', join(dir, 'expense-approval.dmn'));
    expect(built.code, built.err).toBe(0);
    // the output says which sidecar the build found next to the model
    expect(built.out).toMatch(/\(\d+ KB, form wizard, with the sidecar expense-approval\.wizard\.yaml\)\.\n/);
    expect((await run('check', join(dir, 'expense-approval.dmn'))).out.trim()).toBe('OK: expense-approval.wizard.yaml (the sidecar of expense-approval.dmn) is a valid form wizard (it asks for the inputs, then shows the decision).');
    expect(readFileSync(join(dir, 'expense-approval.wizard.html'), 'utf8')).toContain('<title>Expense check</title>');
  });

  it('has a test file example whose cases pass, and a service file example with no warning', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'expense-approval.tests.yaml'), example(TESTS_HELP, 'model:'));
    const tested = await run('test', join(dir, 'expense-approval.dmn'));
    expect([tested.code, tested.err]).toEqual([0, '']);
    expect(tested.out).toContain('2 of 2 test cases pass.');
    const service = example(SERVICE_HELP, 'service:');
    expect(parseServiceFile(service, 'expense-approval.service.yaml')).toMatchObject({ file: { service: 'Expense check', version: '2.1.0' }, problems: [] });
    writeFileSync(join(dir, 'expense-approval.service.yaml'), service);
    const apm = await run('build', join(dir, 'expense-approval.dmn'), '--target', 'apm', '--json');
    expect(apm.code, apm.out).toBe(0);
    expect(JSON.parse(apm.out)).toMatchObject({ ok: true, name: 'expense-check', packageVersion: '2.1.0', decisions: ['Expense check'], tests: { total: 2, passed: 2 } });
  }, 60_000);

  it('has a decide example with inputs that decide', () => {
    const lines = DECIDE_HELP.split('\n');
    const at = lines.findIndex((l) => l.startsWith('  {"'));
    const inputs = JSON.parse(`${lines[at]} ${lines[at + 1]}`);
    const { decider } = createDecider({ dmnXml: readFileSync(join(fixture, 'expense-approval.dmn'), 'utf8') });
    expect(decider!.decide(inputs, { decision: 'Expense check', now: '2026-12-12T10:00:00Z', explain: 'none' })).toMatchObject({ status: 'decided', result: { 'Expense decision': 'Manager review', 'Approval limit': 1500 } });
  });
});

describe('dmn test and a test file that tests nothing', () => {
  it('fails a file with no cases, and warns of the keys that a run does not use', async () => {
    const dir = folder();
    const model = join(dir, 'expense-approval.dmn');
    const tests = join(dir, 'expense-approval.tests.yaml');
    // "tests:" in place of "cases:" was "0 of 0 test cases pass" and exit code 0: a CI step showed green
    writeFileSync(tests, 'tests:\n  - name: x\n    inputs: {}\n');
    const wrong = await run('test', model);
    expect(wrong.code).toBe(1);
    expect(wrong.err).toContain('error  tests: The test file expense-approval.tests.yaml has no test cases, so nothing was tested. Put the cases in a list under "cases:"');
    expect(wrong.err).toContain('warning  tests: The test file has the key "tests", which a test run does not use. The keys of the file: model, now and cases.');
    writeFileSync(tests, '');
    expect((await run('test', model)).code).toBe(1);
    // JUnit: the error is the first line of the report, so a CI system shows it
    const junit = await run('test', model, '--reporter', 'junit', '-o', join(dir, 'junit.xml'));
    expect(junit.code).toBe(1);
    expect(readFileSync(join(dir, 'junit.xml'), 'utf8')).toContain('<error message="The test file expense-approval.tests.yaml has no test cases');
    // a key of a case that a run does not use: a warning, and the case runs
    writeFileSync(tests, 'now: 2026-12-12T10:00:00Z\ncases:\n  - name: a\n    inputs: {Employee level: Junior, Claim: {amount: 10, category: Meals, receipt attached: true, expense date: 2026-12-11}}\n    outputs: {Expense decision: Approved}\n    expect: {Expense decision: Approved}\n');
    const extra = await run('test', model);
    expect(extra.code).toBe(0);
    expect(extra.err).toContain('Case 1 ("a") has the key "outputs", which a test run does not use. The keys of a case: name, description, inputs and expect.');
  });
});

describe('a build and a test file that tests nothing', () => {
  // Spot's check of 1.27.0: `dmn test` failed a file with no cases, but a package build passed it as "0 of 0"
  it('stops the build of each package target, and builds with --no-tests', async () => {
    const dir = folder();
    const model = join(dir, 'expense-approval.dmn');
    writeFileSync(join(dir, 'expense-approval.tests.yaml'), 'tests: []\n');
    for (const target of ['apm', 'js', 'batch', 'python', 'excel']) {
      const out = join(dir, target === 'excel' ? 'out.xlsx' : `out-${target}`);
      const built = await run('build', model, '--target', target, '--service', 'Expense check', '-o', out);
      expect(built.code, `${target}: ${built.out}${built.err}`).toBe(1);
      expect(built.err).toContain('The test file expense-approval.tests.yaml has no test cases, so the build cannot check the decisions.');
      expect(built.err).toContain('The test file has the key "tests", which a test run does not use.');
      expect(existsSync(out), target).toBe(false);
      const without = await run('build', model, '--target', target, '--service', 'Expense check', '-o', out, '--no-tests');
      expect(without.code, `${target}: ${without.out}${without.err}`).toBe(0);
    }
  }, 120_000);
});

describe('a key of results.values that the decision does not give', () => {
  const table = (cells: string[], extra: Record<string, unknown> = {}) => ({ kind: 'decision', id: 'd', name: 'D', expression: { kind: 'decisionTable', hitPolicy: 'FIRST', outputs: [{ ...extra }], rules: cells.map((t) => ({ inputEntries: [], outputEntries: [{ text: t }], annotationEntries: [] })) } });
  const literal = (text: string) => ({ kind: 'decision', id: 'd', name: 'D', expression: { kind: 'literal', text } });

  it('knows the texts of a decision when the model says them all', () => {
    expect(answersOf(table(['"Approved"', '"Referred"', '"Approved"']))).toEqual(['Approved', 'Referred']);
    expect(answersOf(table(['"A"'], { outputValues: { text: '"A", "B", "C"' } }))).toEqual(['A', 'B', 'C']);
    // the default output comes when no rule matches, also when the output values do not list it
    expect(answersOf(table(['"A"'], { outputValues: { text: '"A"' }, defaultOutputEntry: { text: '"B"' } }))).toEqual(['A', 'B']);
    expect(answersOf(table(['"A"'], { defaultOutputEntry: { text: '"B"' } }))).toEqual(['A', 'B']);
    expect(answersOf(table(['"A"'], { outputValues: { text: '"A"' }, defaultOutputEntry: { text: 'Other decision' } }))).toBeUndefined();
    // the output values do not limit the outputs of the rules
    expect(answersOf(table(['"A"', '"B"'], { outputValues: { text: '"A"' } }))).toEqual(['A', 'B']);
    expect(answersOf(table(['"A"', 'Other decision'], { outputValues: { text: '"A", "B"' } }))).toBeUndefined();
    expect(answersOf(literal('// a note\nif Affordability and Risk != "High" then "Approved" else "Referred"'))).toEqual(['Approved', 'Referred']);
    expect(answersOf(literal('if a then "X" else if b then "Y" else "Z"'))).toEqual(['X', 'Y', 'Z']);
    expect(answersOf(literal('"Always"'))).toEqual(['Always']);
    // a comment sign in a string is part of the string; a comment outside a string is not
    expect(answersOf(literal('if a /* "Note" */ then "A/*B*/C" else "D // E" // the end'))).toEqual(['A/*B*/C', 'D // E']);
    expect(answersOf(literal('if a = "x then" then "Y" else "Z"'))).toEqual(['Y', 'Z']);
    // an escape of FEEL that JSON does not have: the check does not guess the text
    expect(answersOf(literal('if a then "Don\\\'t" else "Do"'))).toBeUndefined();
    expect(answersOf(table(['"Don\\\'t"']))).toBeUndefined();
    expect(answersOf(literal('"\\U01F600"'))).toBeUndefined();
    expect(answersOf(literal('"Tab\\tthere"'))).toEqual(['Tab\tthere']);
    // a decision or an output of a list type makes a list of one text ("A" gives ["A"])
    const types = [{ name: 'tCodes', typeRef: 'string', isCollection: true, components: [] }, { name: 'tMore', typeRef: 'tCodes', isCollection: false, components: [] }];
    expect(answersOf({ ...literal('"A"'), variable: { name: 'D', typeRef: 'tCodes' } }, types)).toBeUndefined();
    expect(answersOf({ ...literal('"A"'), variable: { name: 'D', typeRef: 'tMore' } }, types)).toBeUndefined();
    expect(answersOf({ ...table(['"A"'], { typeRef: 'tCodes' }) }, types)).toBeUndefined();
    expect(answersOf({ ...literal('"A"'), variable: { name: 'D', typeRef: 'string' } }, types)).toEqual(['A']);
    // a table that gives a list gives no texts to compare
    for (const hitPolicy of ['COLLECT', 'RULE ORDER', 'OUTPUT ORDER']) expect(answersOf({ ...table(['"A"']), expression: { ...table(['"A"']).expression, hitPolicy } })).toBeUndefined();
    // not all texts are in the model: the check cannot tell, and says nothing
    expect(answersOf(table(['"A"', 'Other decision']))).toBeUndefined();
    expect(answersOf(table(['200', '500']))).toBeUndefined();
    expect(answersOf(literal('if a then "X" else lookup(b)'))).toBeUndefined();
    expect(answersOf(literal('if a then "X" + b else "Y"'))).toBeUndefined();
    expect(answersOf(literal('Claim.amount > 100'))).toBeUndefined();
  });

  it('warns of a typo in a key, with the values of the decision', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'expense-approval.wizard.yaml'), 'results:\n  values:\n    Aproved: {tone: positive}\n    Rejected: {tone: negative}\n');
    const checked = await compileWizard({ dmnPath: join(dir, 'expense-approval.dmn'), sidecarPath: join(dir, 'expense-approval.wizard.yaml') });
    expect(checked.ok).toBe(true);
    expect(checked.problems.map((p) => [p.severity, p.path, p.message])).toEqual([['warning', 'results.values.Aproved', 'The decision "Expense decision" does not give "Aproved", so these words never show. It gives: "Rejected", "Manager review", "Approved". A key of "values" is a result value, as the model writes it.']]);
  });
});

describe('the example of a JavaScript package with no test cases', () => {
  it('shows the fields of each structure, not null for the whole input', async () => {
    const dir = folder();
    const built = await run('build', join(dir, 'expense-approval.dmn'), '--target', 'js', '--no-tests', '-o', join(dir, 'js'));
    expect(built.code, built.err).toBe(0);
    const example = readFileSync(join(dir, 'js', 'examples', 'node.mjs'), 'utf8');
    expect(example).toContain('// No test case gives an example: put a value in place of each null.');
    expect(example).toMatch(/"Claim": \{\n\s+"amount": null,\n\s+"category": null,/);
    expect(readFileSync(join(dir, 'js', 'README.md'), 'utf8')).toContain("import { decide } from './<folder>/index.mjs'");
  });
});
