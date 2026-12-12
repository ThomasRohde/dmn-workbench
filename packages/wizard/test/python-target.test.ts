// The Python module of `dmn build --target python` and the Excel workbook of `--target excel` (since 1.22, issue
// 214): the build, the check against the engine, the module in Python, and the workbook in a stand-in of Python in
// Excel (test/python/excel_sim.py runs its =PY cells as Excel does). Python 3.9 or later must be on the computer.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { buildTarget, listTargets } from '../src/compile';
import { readTestCases } from '../src/decision/build-core';
import { createDecider } from '../src/decision/decider';
import { buildExcelWorkbook, formulaText } from '../src/decision/excel-workbook';
import { buildPythonPackage, commentLines, findPython, loadPythonRuntime, moduleNameFor, pyString } from '../src/decision/python-package';
import { crc32 } from '../src/decision/zip';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const python = findPython();
if (!python && process.env.CI) throw new Error('The tests of --target python and excel need Python 3.9 or later in CI.');
const NOW = '2026-12-11T10:00:00Z';

/** Runs Python with these arguments in the folder; gives the exit code and the output. */
function py(dir: string, args: string[], input?: string) {
  const run = spawnSync(python!.command, ['-X', 'utf8', ...args], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 27, ...(input !== undefined ? { input } : {}) });
  // Python writes CRLF on Windows. Compare the same lines on each system.
  return { code: run.status, out: run.stdout.replace(/\r\n/g, '\n'), err: run.stderr.replace(/\r\n/g, '\n') };
}

/** A folder with a copy of a model, its test cases, and other files. */
function copyOf(dmn: string, files: Record<string, string> = {}): { dir: string; dmn: string } {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
  const name = dmn.split('/').pop()!;
  copyFileSync(here(dmn), join(dir, name));
  try { copyFileSync(here(dmn.replace(/\.dmn$/, '.tests.yaml')), join(dir, name.replace(/\.dmn$/, '.tests.yaml'))); } catch { /* no tests */ }
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  return { dir, dmn: join(dir, name) };
}

/** The files of a ZIP file (deflate or stored), by name. */
function unzip(bytes: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50; ) {
    const method = bytes.readUInt16LE(at + 8);
    const crc = bytes.readUInt32LE(at + 14);
    const size = bytes.readUInt32LE(at + 18);
    const nameLength = bytes.readUInt16LE(at + 26);
    const extra = bytes.readUInt16LE(at + 28);
    const name = bytes.toString('utf8', at + 30, at + 30 + nameLength);
    const data = bytes.subarray(at + 30 + nameLength + extra, at + 30 + nameLength + extra + size);
    const raw = method === 8 ? inflateRawSync(data) : data;
    expect(crc32(raw), name).toBe(crc);
    files[name] = raw.toString('utf8');
    at += 30 + nameLength + extra + size;
  }
  return files;
}

// A decision service whose input decision "Total" is a column of its own; a date, a list and a number.
const PRICE = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="Pricing" namespace="urn:pricing">
  <itemDefinition name="tTier"><typeRef>string</typeRef><allowedValues><text>"Gold","Silver"</text></allowedValues></itemDefinition>
  <itemDefinition name="tTags" isCollection="true"><typeRef>string</typeRef></itemDefinition>
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="in_rate" name="Rate"><variable name="Rate" typeRef="number"/></inputData>
  <inputData id="in_tier" name="Tier"><variable name="Tier" typeRef="tTier"/></inputData>
  <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
  <inputData id="in_tags" name="Tags"><variable name="Tags" typeRef="tTags"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_rate"/></informationRequirement>
    <literalExpression><text>Amount * Rate</text></literalExpression></decision>
  <decision id="d_price" name="Price"><variable name="Price" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_total"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_tier"/></informationRequirement>
    <literalExpression><text>if Tier = "Gold" then Total * 0.9 else Total</text></literalExpression></decision>
  <decision id="d_note" name="Note"><variable name="Note" typeRef="string"/>
    <informationRequirement><requiredInput href="#in_day"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_tags"/></informationRequirement>
    <literalExpression><text>string(Day) + " " + string(count(Tags))</text></literalExpression></decision>
  <decisionService id="ds_price" name="Price service"><variable name="Price service"/>
    <outputDecision href="#d_price"/><inputDecision href="#d_total"/><inputData href="#in_tier"/></decisionService>
  <decisionService id="ds_note" name="Note service"><variable name="Note service"/>
    <outputDecision href="#d_note"/><inputData href="#in_day"/><inputData href="#in_tags"/></decisionService>
</definitions>`;
const PRICE_TESTS = `model: price.dmn
now: ${NOW}
cases:
  - name: gold
    inputs: { Total: 100, Tier: Gold }
    expect: { Price: 90 }
  - name: from the facts
    inputs: { Amount: 10, Rate: 3, Tier: Silver }
    expect: { Price: 30 }
  - name: note
    inputs: { Day: "2026-03-01", Tags: [a, b] }
    expect: { Note: "2026-03-01 2" }
`;

// the models of the engine's tests of imports (rates; quote imports rates; portfolio imports quote; compare imports
// rates twice; plain imports it without a name; ping and pong import each other), and main.dmn with extras.dmn
const importsDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-python-imports-'));
  for (const from of [here('../../engine/test/fixtures/imports'), here('python/imports')]) for (const f of readdirSync(from)) copyFileSync(join(from, f), join(dir, f));
  return dir;
};
const IMPORT_TEXTS = (dir: string, names: string[]) => names.map((n) => readFileSync(join(dir, `${n}.dmn`), 'utf8'));
const ANN = { name: 'Ann', region: 'North', 'loyalty years': 6 };
const BO = { name: 'Bo', region: 'South', 'loyalty years': 1 };
const EAST = { name: 'Cy', region: 'East', 'loyalty years': 2 };
const RATES = 'https://example.org/dmn/rates';
/** Each way to give an imported input, and values that are wrong, unknown or given twice. */
const IMPORT_CASES: Record<string, Record<string, unknown>[]> = {
  quote: [
    {},
    { Amount: 1000, 'rates.Customer': ANN, Partner: BO },
    { Amount: 500, rates: { Customer: BO }, Partner: ANN },
    { Amount: 500, [`${RATES}#in_customer`]: ANN, Partner: BO },
    { Amount: 500, [`${RATES}#Customer`]: BO },
    { Amount: 1, 'rates.Customer': ANN, rates: { Customer: BO }, Partner: BO },
    { Amount: 1, 'rates.Customer': ANN, rates: { Customer: { ...ANN } }, [`${RATES}#Customer`]: ANN },
    { Amount: 2, 'rates.Customer': EAST, Partner: EAST },
    { Amount: 2, 'rates.Customer': ANN, 'rates.Unknown': 1, 'rates.Base rate': 0.1, Foo: 2, Partner: 'x' },
    { Amount: '12', 'rates.Customer': { name: 'Di', region: null, 'loyalty years': 5, age: 3 }, Partner: { name: 'E' } },
    { Amount: 3, rates: 5, Partner: [ANN] },
    { Amount: 3, rates: { Customer: [ANN] }, Partner: null },
    { Amount: 3, rates: { Customer: ANN, Other: 1 }, Customer: BO, 'rates.Customer ': ANN },
  ],
  portfolio: [
    {},
    { Count: 2, 'one quote.Amount': 1000, 'one quote.rates.Customer': ANN },
    { Count: 2, 'one quote': { Amount: 10, rates: { Customer: BO } } },
    { Count: 2, 'one quote': { Amount: 10, 'rates.Customer': BO } },
    { Count: 3, 'https://example.org/dmn/quote#Amount': 7, [`${RATES}#in_customer`]: ANN },
    { Count: 3, 'one quote.Amount': 7, 'https://example.org/dmn/quote#in_amount': 8, 'one quote.rates.Customer': EAST },
  ],
  compare: [{}, { 'first.Customer': ANN }, { second: { Customer: BO } }, { 'first.Customer': ANN, 'second.Customer': BO }, { 'first.Customer': ANN, 'second.Customer': { ...ANN } }, { 'first.Customer': ANN, 'third.Customer': ANN, 'first.Unknown': 1 }],
  plain: [{}, { Customer: ANN, 'Second customer': BO }, { [`${RATES}#in_customer`]: ANN, 'Second customer': BO, Customer: BO }, { Customer: EAST, 'Second customer': { name: 1 } }, { Customer: ANN, 'Base rate': 1, 'Describe customer': 2 }],
  ping: [{}, { 'pong.ping': 1 }],
  main: [
    {},
    { Amount: 1000, Who: ANN, 'rates.Customer': BO, Score: 70, 'More scores': [30, 10, 50] },
    { Amount: 1000, Who: EAST, rates: { Customer: ANN }, 'urn:extras#in_score': 40, 'More scores': [5, 90] },
    { Amount: 10, Who: { name: 'Z' }, 'rates.Customer': ANN, Score: 101, 'More scores': 50, 'urn:extras#Amount': 'a' },
    { Amount: 10, Score: 60, 'urn:extras#Score': 61, 'More scores': [], 'rates.Base rate': 0.5 },
    { Amount: 10, Score: 60, 'More scores': [3, 1, 2, 9, 8, 7, 6, 5, 4, 10, 11, 12], Who: ANN },
    { Amount: 10, 'rates.Base rate': 0.25, 'Base rate': 0.1, Combined: 5, Grade: 'x' },
    { Amount: '5', Who: ANN, Score: '70', 'More scores': ['10', 20] },
  ],
};
const IMPORTS_OF: Record<string, string[]> = { quote: ['rates'], portfolio: ['quote', 'rates'], compare: ['rates'], plain: ['rates'], ping: ['pong'], main: ['rates', 'extras'] };

describe.skipIf(!python)('the Python module (--target python)', () => {
  it('makes the decision service of PSD2 as the engine does, in Python and from the command line', async () => {
    const { dir, dmn } = copyOf('../../../examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn');
    const built = await buildPythonPackage({ dmnPath: dmn, outDir: join(dir, 'out'), service: 'SCA check' });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(built).toMatchObject({ ok: true, name: 'psd2_sca_exemptions', version: '1.0.0', decisions: ['SCA check'], tests: { total: 139, passed: 139, failed: 0 } });
    // each case for the decision service and each other decision, with and without missing inputs allowed
    expect(built.checked!.calls).toBeGreaterThan(139 * 2);
    expect(built.files?.map((f) => f.path).sort()).toEqual(['README.md', 'examples/inputs.json', 'psd2_sca_exemptions.py']);

    const out = join(dir, 'out');
    const inputs = JSON.parse(readFileSync(join(out, 'examples', 'inputs.json'), 'utf8'));
    const decided = py(out, ['psd2_sca_exemptions.py', 'decide', 'examples/inputs.json', '--now', NOW, '--explain', 'full']);
    expect(decided.code, decided.err).toBe(0);
    const decider = createDecider({ dmnXml: readFileSync(dmn, 'utf8'), decisions: ['SCA check'] }).decider!;
    const engine = JSON.parse(JSON.stringify(decider.decide(inputs, { now: NOW, explain: 'full' })));
    const fromPython = JSON.parse(decided.out);
    expect({ status: fromPython.status, result: fromPython.result, why: fromPython.why, trace: fromPython.trace }).toEqual({ status: engine.status, result: engine.result, why: engine.why, trace: engine.trace });
    // explain full: each decision that ran and each call of a function, as in the engine
    expect(fromPython.trace.decisions.length).toBeGreaterThan(3);
    // standard input, a missing input, a wrong command line
    const { Request: _r, ...fewer } = inputs;
    const needs = py(out, ['psd2_sca_exemptions.py', 'decide', '-', '--explain=none'], JSON.stringify(fewer));
    expect(needs.code).toBe(1);
    expect(JSON.parse(needs.out).needs.map((n: { name: string }) => n.name)).toEqual(decider.decide(fewer, { explain: 'none' }).needs!.map((n) => n.name));
    expect(py(out, ['psd2_sca_exemptions.py', 'decide', '--nope']).code).toBe(2);
    expect(py(out, ['psd2_sca_exemptions.py']).code).toBe(2);

    // the module as an import: describe with the identity, decide, exact numbers
    const program = `import json, psd2_sca_exemptions as m
d = m.describe()
o = m.decide(json.load(open('examples/inputs.json')), now=${pyString(NOW)})
print(json.dumps({'package': d['package'], 'identity': d['identity'], 'decisions': [x['name'] for x in d['decisions']], 'status': o['status'], 'IDENTITY': m.IDENTITY, 'text': m.json_text(o['result'])}))`;
    const imported = py(out, ['-c', program]);
    expect(imported.code, imported.err).toBe(0);
    const got = JSON.parse(imported.out);
    expect(got.package).toEqual({ name: 'psd2_sca_exemptions', version: '1.0.0' });
    expect(got.identity).toEqual(got.IDENTITY);
    expect(got.identity).toMatchObject({ model: { name: decider.model.name }, service: 'SCA check' });
    expect(got.decisions).toEqual(['SCA check']);
    expect(JSON.parse(got.text)).toEqual(engine.result);

    // the same build gives the same bytes; the version of the module that is there stays
    const module = readFileSync(join(out, 'psd2_sca_exemptions.py'), 'utf8');
    expect(module.split('\n').every((l) => l.length < 9000)).toBe(true);
    expect((await buildPythonPackage({ dmnPath: dmn, outDir: out, service: 'SCA check', version: '2.1.0' })).version).toBe('2.1.0');
    const again = await buildPythonPackage({ dmnPath: dmn, outDir: out, service: 'SCA check' });
    expect(again.version).toBe('2.1.0');
    expect(readFileSync(join(out, 'psd2_sca_exemptions.py'), 'utf8')).toBe(module.replace('psd2_sca_exemptions 1.0.0:', 'psd2_sca_exemptions 2.1.0:').replace('"version": "1.0.0"', '"version": "2.1.0"'));
    expect(readFileSync(join(out, 'README.md'), 'utf8')).toContain('import psd2_sca_exemptions');
  }, 300_000);

  it('refuses a wrong name, and stops when Python does not give the result of the engine', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    writeFileSync(join(dir, 'price.dmn'), PRICE);
    writeFileSync(join(dir, 'price.tests.yaml'), PRICE_TESTS);
    for (const name of ['class', 'Price', '1price', 'price-check', 'json', 'decimal']) {
      const wrong = await buildPythonPackage({ dmnPath: join(dir, 'price.dmn'), name });
      expect(wrong.ok, name).toBe(false);
      expect(wrong.problems[0].path).toBe('name');
    }
    // a module named as a module of the standard library would hide it: python json.py imports itself for `import json`
    expect((await buildPythonPackage({ dmnPath: join(dir, 'price.dmn'), name: 'json' })).problems[0].message).toContain('the name of a module of the Python standard library');
    expect(moduleNameFor('/x/Price check-2.dmn')).toBe('price_check_2');
    expect(moduleNameFor('/x/2026 rules.dmn')).toBe('m_2026_rules');
    expect(moduleNameFor('/x/class.dmn')).toBe('class_model');
    expect(moduleNameFor('/x/json.dmn')).toBe('json_model');
    expect(moduleNameFor('/x/Decimal.dmn')).toBe('decimal_model');

    // a runtime that gives another result: the build stops and names a case
    const wrong = `${loadPythonRuntime()}
_decide = Decider.decide
def _wrong(self, *args, **kwargs):
    out = _decide(self, *args, **kwargs)
    if out.get('result'):
        out['result'] = dict((k, 'wrong') for k in out['result'])
    return out
Decider.decide = _wrong
`;
    const stopped = await buildPythonPackage({ dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'out'), runtimePy: wrong });
    expect(stopped.ok).toBe(false);
    expect(stopped.problems.at(-1)!.message).toMatch(/^The Python module does not give the results of the engine in \d+ of \d+ calls: test case "gold", decision "Price service"/);
    expect(stopped.problems.at(-1)!.path).toBe('python');

    // a name with a line break stays in the comments of the header: no text of the model becomes code
    expect(commentLines(['a\nb', 'c\r\nd\re', 'f\u2028g', 'h\u0000i'])).toEqual(['# a', '# b', '# c', '# d', '# e', '# f', '# g', '# h i']);
    writeFileSync(join(dir, 'evil.dmn'), '<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="e" name="Evil&#10;import sys; sys.exit(7)&#13;import sys; sys.exit(8)" namespace="urn:evil"><decision id="d" name="Out"><literalExpression><text>1</text></literalExpression></decision></definitions>');
    writeFileSync(join(dir, 'evil.tests.yaml'), 'model: evil.dmn\ncases:\n  - name: one\n    inputs: {}\n    expect: { Out: 1 }\n');
    const evil = await buildPythonPackage({ dmnPath: join(dir, 'evil.dmn'), outDir: join(dir, 'evil') });
    expect(evil.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(evil.checked?.calls).toBeGreaterThan(0);
    const evilText = readFileSync(join(dir, 'evil', 'evil.py'), 'utf8');
    const evilLines = evilText.split('\n');
    const firstCode = evilLines.findIndex((l) => !l.startsWith('#'));
    // the first line that is not a comment is the first line of the runtime
    expect(evilLines[firstCode]).toBe(loadPythonRuntime().split(/\r?\n/).find((l) => !l.startsWith('#')));
    expect(evilLines.slice(0, firstCode)).toContain('# import sys; sys.exit(7)');
    expect(evilLines.slice(0, firstCode)).toContain('# import sys; sys.exit(8)" as a Python module.');
    // a name with "coding: ascii" in the header does not choose the encoding of the file: the first line does
    expect(evilLines[0]).toBe('# -*- coding: utf-8 -*-');
    writeFileSync(join(dir, 'cookie.dmn'), '<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="coding: ascii" namespace="urn:cookie"><decision id="d" name="Out"><literalExpression><text>"\u00e9"</text></literalExpression></decision></definitions>');
    const cookie = await buildPythonPackage({ dmnPath: join(dir, 'cookie.dmn'), outDir: join(dir, 'cookie'), tests: false });
    expect(cookie.ok).toBe(true);
    const cookieRun = spawnSync(python!.command, ['-I', join(dir, 'cookie', readdirSync(join(dir, 'cookie')).find((f) => f.endsWith('.py'))!), 'decide', '-'], { input: '{}', encoding: 'utf8' });
    expect(cookieRun.status, cookieRun.stderr).toBe(0);
    expect(JSON.parse(cookieRun.stdout).result).toEqual({ Out: '\u00e9' });
    // The module reads and writes UTF-8 also where Python uses the code page of the system for a pipe or a file (as
    // on Windows; here PYTHONIOENCODING makes it so). Before, "→" stopped the output and "Ł" stopped the input.
    writeFileSync(join(dir, 'route.dmn'), '<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="r" name="route" namespace="urn:route"><inputData id="i" name="City"><variable name="City" typeRef="string"/></inputData><decision id="d" name="Route"><variable name="Route" typeRef="string"/><informationRequirement><requiredInput href="#i"/></informationRequirement><literalExpression><text>City + " \u2192 \u0141\u00f3d\u017a \u2265 5"</text></literalExpression></decision></definitions>');
    const route = await buildPythonPackage({ dmnPath: join(dir, 'route.dmn'), outDir: join(dir, 'route'), tests: false });
    expect(route.ok).toBe(true);
    const routeModule = join(dir, 'route', readdirSync(join(dir, 'route')).find((f) => f.endsWith('.py'))!);
    const codePage = { ...process.env, PYTHONIOENCODING: 'cp1252', PYTHONUTF8: '0' };
    // a byte order mark at the start of the input is not part of the JSON
    const routeRun = spawnSync(python!.command, [routeModule, 'decide', '-'], { cwd: join(dir, 'route'), input: Buffer.from('\ufeff{"City": "\u0141\u00f3d\u017a \u2713"}', 'utf8'), env: codePage });
    expect(routeRun.status, routeRun.stderr.toString('utf8')).toBe(0);
    expect(JSON.parse(routeRun.stdout.toString('utf8')).result).toEqual({ Route: '\u0141\u00f3d\u017a \u2713 \u2192 \u0141\u00f3d\u017a \u2265 5' });

    // with no test file there is no check, and a warning says so and where the format is
    mkdirSync(join(dir, 'alone'));
    writeFileSync(join(dir, 'alone', 'price.dmn'), PRICE);
    const untested = await buildPythonPackage({ dmnPath: join(dir, 'alone', 'price.dmn'), outDir: join(dir, 'out') });
    expect(untested.ok).toBe(true);
    expect(untested.checked).toBeUndefined();
    expect(untested.problems.find((p) => p.path === 'tests')?.message).toContain('see "dmn help tests"');
    // the command line names a file of inputs that it cannot read; JSON that is wrong keeps its own message
    const priceModule = join(dir, 'out', readdirSync(join(dir, 'out')).find((f) => f.endsWith('.py'))!);
    const missing = py(dir, ['-I', priceModule, 'decide', 'no-such-inputs.json']);
    expect([missing.code, missing.out]).toEqual([2, '']);
    expect(missing.err).toMatch(/^The file of inputs "no-such-inputs\.json" cannot be read: .+\n$/);
    // a file that is not UTF-8 is a wrong file too (exit code 2), not a traceback
    writeFileSync(join(dir, 'latin.json'), Buffer.from([0x7b, 0x22, 0x41, 0xff, 0x22, 0x3a, 0x31, 0x7d]));
    const latin = py(dir, ['-I', priceModule, 'decide', 'latin.json']);
    expect([latin.code, latin.out]).toEqual([2, '']);
    expect(latin.err).toMatch(/^The file of inputs "latin\.json" cannot be read: .*utf-8.*\n$/);
    writeFileSync(join(dir, 'broken.json'), '{"Amount": ');
    const broken = py(dir, ['-I', priceModule, 'decide', 'broken.json']);
    expect([broken.code, broken.err.startsWith('The inputs are not a JSON object: ')]).toEqual([2, true]);
    // a wrong number says what to write, as the engine does
    const unit = py(dir, ['-I', priceModule, 'decide', '-', '--decision', 'Total'], '{"Amount": "100 EUR", "Rate": 0.9}');
    expect(unit.code).toBe(1);
    expect(JSON.parse(unit.out).problems[0]).toContain('Write a number such as 1250.5, with no unit.');
    // --no-tests (tests: false): the user chose no check, so no warning that says to add test cases
    const off = await buildPythonPackage({ dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'out'), tests: false });
    expect([off.ok, off.checked, off.problems.filter((p) => p.path === 'tests')]).toEqual([true, undefined, []]);
  }, 120_000);


  it('builds a model that imports other models, and gives the results of the engine for each way to give an imported input', async () => {
    const dir = importsDir();
    for (const model of Object.keys(IMPORT_CASES)) {
      const hasTests = ['quote', 'portfolio', 'main'].includes(model);
      const built = await buildPythonPackage({ dmnPath: join(dir, `${model}.dmn`), outDir: join(dir, `py-${model}`), ...(hasTests ? { now: NOW } : { tests: false }) });
      expect(built.problems.filter((p) => p.severity === 'error'), model).toEqual([]);
      if (hasTests) expect(built.checked?.calls, model).toBeGreaterThan(0);
      const decider = createDecider({ dmnXml: readFileSync(join(dir, `${model}.dmn`), 'utf8'), imports: IMPORT_TEXTS(dir, IMPORTS_OF[model]) }).decider!;
      const decisions = [...decider.decisions.map((d) => d.name), ...decider.otherDecisions];
      const calls = IMPORT_CASES[model].flatMap((inputs) => decisions.flatMap((decision) => [false, true].flatMap((allowMissing) => ['full', 'brief'].map((explain) => ({ inputs, decision, now: NOW, allowMissing, explain })))));
      writeFileSync(join(dir, `${model}-calls.json`), JSON.stringify(calls));
      const file = join(dir, `py-${model}`, readdirSync(join(dir, `py-${model}`)).find((f) => f.endsWith('.py'))!);
      const run = spawnSync(python!.command, ['-I', '-X', 'utf8', file, 'cases', join(dir, `${model}-calls.json`)], { encoding: 'utf8', maxBuffer: 1 << 28 });
      expect(run.status, run.stderr).toBe(0);
      const outs = JSON.parse(run.stdout) as Record<string, unknown>[];
      const pickOut = (o: Record<string, unknown>) => ({ status: o.status, result: o.result ?? null, needs: (o.needs as { name: string }[] | undefined)?.map((n) => n.name) ?? null, problems: o.problems ?? null, why: o.why ?? null, trace: o.trace ?? null });
      const diffs = calls.flatMap((c, i) => {
        const want = pickOut(JSON.parse(JSON.stringify(decider.decide(c.inputs, { decision: c.decision, now: c.now, allowMissing: c.allowMissing, explain: c.explain as 'full' }))));
        const got = pickOut(outs[i]);
        return isDeepStrictEqual(want, got) ? [] : [{ model, call: c, engine: want, python: got }];
      });
      expect(diffs.slice(0, 2), model).toEqual([]);
      expect(outs.filter((o) => o.status === 'decided').length, model).toBeGreaterThan(calls.length / 5);
    }

    // the names of the imported models: the decisions, inputs and reasons as the main model names them
    const quote = py(join(dir, 'py-quote'), ['-c', `import json, quote as m; print(json.dumps([m.describe()["decisions"][0]["inputs"], m.IDENTITY["model"]["imports"]])); print(m.json_text(m.decide({"Amount": 1000, "rates": {"Customer": {"name": "Ann", "region": "North", "loyalty years": 6}}}, "Quote")))`]);
    expect(quote.code, quote.err).toBe(0);
    const [inputs, imported] = JSON.parse(quote.out.split('\n')[0]) as [{ name: string }[], { name: string; namespace: string; sha256: string }[]];
    expect(inputs.map((i) => i.name)).toEqual(['Amount', 'rates.Customer']);
    expect(imported).toEqual([{ name: 'Rates', namespace: RATES, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
    expect(JSON.parse(quote.out.split('\n')[1])).toEqual({ decision: 'Quote', status: 'decided', result: { Quote: 45 }, why: ['Quote is 45. FEEL: Amount * rates.Base rate * (1 - rates.Loyalty discount(rates.Customer.loyalty years))', 'rates.Base rate is 0.05. Rule 1 matched. Region "North" is "North".'] });
    // a decision service with two outputs of the same name, one of an imported model
    const both = py(join(dir, 'py-main'), ['-c', 'import main as m; print(m.json_text(m.decide({"Amount": 1000, "rates.Customer": {"name": "Bo", "region": "South", "loyalty years": 1}}, "Both rates")["result"]))']);
    expect(JSON.parse(both.out)).toEqual({ 'Base rate': 1, 'rates.Base rate': 0.07 });
  }, 300_000);

  it('sorts with a function as Array.prototype.sort of the engine: the same calls in the same order, also for a function that is not consistent', async () => {
    let seed = 5;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const lists = Array.from({ length: 120 }, (_, t) => {
      const n = t < 70 ? t : Math.floor(random() * 2500);
      return Array.from({ length: n }, (_, i) => (t % 3 === 0 ? Math.floor(random() * 4) : t % 3 === 1 ? (i < n / 2 ? i : n - i) : Math.floor(random() * 1000)));
    });
    const order = (mode: number) => (x: number, y: number) => (mode === 0 ? x - y : mode === 1 ? ((x * 31 + y * 17) % 7) - 3 : (x % 10) - (y % 10));
    const want = lists.map((list, t) => {
      const calls: [number, number][] = [];
      const sorted = [...list].sort((x, y) => (calls.push([x, y]), order(t % 3)(x, y)));
      return { sorted, calls };
    });
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-sort-'));
    writeFileSync(join(dir, 'runtime.py'), loadPythonRuntime());
    writeFileSync(join(dir, 'lists.json'), JSON.stringify(lists));
    const program = [
      'import json, runtime',
      'def order(mode):',
      '    return lambda x, y: x - y if mode == 0 else (((x * 31 + y * 17) % 7) - 3 if mode == 1 else (x % 10) - (y % 10))',
      'out = []',
      "for t, items in enumerate(json.load(open('lists.json'))):",
      '    calls = []',
      '    f = order(t % 3)',
      '    s = runtime._js_sort(list(items), lambda x, y: (calls.append([x, y]), f(x, y))[1])',
      "    out.append({'sorted': s, 'calls': calls})",
      'print(json.dumps(out))',
    ].join('\n');
    const run = py(dir, ['-c', program]);
    expect(run.code, run.err).toBe(0);
    const got = JSON.parse(run.out) as typeof want;
    expect(got.findIndex((g, i) => !isDeepStrictEqual(g, want[i]))).toBe(-1);
  }, 120_000);

  it('changes the sign of a number with all 34 digits, and gives the full trace of the calls of a function', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const xmlText = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="n" name="Signs" namespace="urn:signs">
  <inputData id="i_x" name="X"><variable name="X" typeRef="number"/></inputData>
  <businessKnowledgeModel id="b_half" name="Half"><variable name="Half"/><encapsulatedLogic><formalParameter name="v" typeRef="number"/><literalExpression><text>v / 2</text></literalExpression></encapsulatedLogic></businessKnowledgeModel>
  <decision id="d_neg" name="Negative"><variable name="Negative" typeRef="string"/><informationRequirement><requiredInput href="#i_x"/></informationRequirement><knowledgeRequirement><requiredKnowledge href="#b_half"/></knowledgeRequirement><literalExpression><text>string(-(X / 3)) + " " + string(abs(-(2 / 3))) + " " + string(Half(-(X / 3)))</text></literalExpression></decision>
</definitions>`;
    writeFileSync(join(dir, 'signs.dmn'), xmlText);
    const decider = createDecider({ dmnXml: xmlText }).decider!;
    const engine = JSON.parse(JSON.stringify(decider.decide({ X: 1 }, { explain: 'full' })));
    expect(engine.result.Negative).toBe('-0.3333333333333333333333333333333333 0.6666666666666666666666666666666667 -0.1666666666666666666666666666666666');
    writeFileSync(join(dir, 'signs.tests.yaml'), `model: signs.dmn\ncases:\n  - name: one\n    inputs: { X: 1 }\n    expect:\n      Negative: ${JSON.stringify(engine.result.Negative)}\n`);
    // the check of the build compares the results and the full trace of each case
    const built = await buildPythonPackage({ dmnPath: join(dir, 'signs.dmn'), outDir: join(dir, 'out') });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const decided = py(join(dir, 'out'), ['signs.py', 'decide', '-', '--explain', 'full'], '{"X": 1}');
    expect(decided.code, decided.err).toBe(0);
    const got = JSON.parse(decided.out);
    expect(got.result).toEqual(engine.result);
    expect(got.trace).toEqual(engine.trace);
    expect(got.trace.calls).toEqual([{ function: 'Half', calledBy: 'Negative', arguments: { v: -0.3333333333333333333333333333333333 }, result: -0.1666666666666666666666666666666666 }]);
    // a number in the JSON of the inputs is a binary number, as JSON.parse reads it: 1e-400 is 0, 1e400 is too large
    for (const text of ['{"X": 1e-400}', '{"X": 1e400}', '{"X": 12345678901234567890}', '{"X": "12345678901234567890"}', '{"X": 5e-324}']) {
      const want = decider.decide(JSON.parse(text), { explain: 'none' });
      const run = py(join(dir, 'out'), ['signs.py', 'decide', '-', '--explain', 'none'], text);
      const got = JSON.parse(run.out);
      expect({ status: got.status, result: got.result ?? null, problems: got.problems ?? null }, text).toEqual({ status: want.status, result: want.result ?? null, problems: want.problems ?? null });
    }
    expect(py(join(dir, 'out'), ['signs.py', 'decide', '-'], '{"X": NaN}').code).toBe(2);
  }, 120_000);

  it('keeps a number of JSON with more than 15 digits as a binary number, as the engine does', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const exprs = ['string(time(12, 0, X))', 'string(time(12, 0, abs(-X)))', 'string(time(12, 0, X + 0))', '[1, 2, 3][X]', 'string(duration("PT1S") * X)', 'sqrt(X)', 'string(floor(X))', 'X = 72057594037927950', 'string(X)'];
    const xmlText = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="b" name="Binary" namespace="urn:binary">
  <inputData id="i_x" name="X"><variable name="X" typeRef="number"/></inputData>
  ${exprs.map((e, i) => `<decision id="d${i}" name="E${i}"><variable name="E${i}"/><informationRequirement><requiredInput href="#i_x"/></informationRequirement><literalExpression><text>${e}</text></literalExpression></decision>`).join('\n  ')}
</definitions>`;
    writeFileSync(join(dir, 'binary.dmn'), xmlText);
    const built = await buildPythonPackage({ dmnPath: join(dir, 'binary.dmn'), outDir: join(dir, 'out'), tests: false });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const decider = createDecider({ dmnXml: xmlText }).decider!;
    for (const text of ['{"X": 0.30000000000000004}', '{"X": 1.0000000000000002}', '{"X": 2.5e-310}', '{"X": 1e300}', '{"X": 72057594037927950}', '{"X": "1e999999999999999999999"}', '{"X": "0e999999999999999999999"}']) {
      for (let i = 0; i < exprs.length; i++) {
        const want = decider.decide(JSON.parse(text), { decision: `E${i}`, explain: 'none' });
        const got = JSON.parse(py(join(dir, 'out'), ['binary.py', 'decide', '-', '--decision', `E${i}`, '--explain', 'none'], text).out);
        expect({ status: got.status, result: got.result ?? null, problems: got.problems ?? null }, `${text} ${exprs[i]}`).toEqual({ status: want.status, result: want.result ?? null, problems: want.problems ?? null });
      }
    }
    expect(decider.decide({ X: 0.30000000000000004 }, { decision: 'E0' }).result).toEqual({ E0: '12:00:00.3' });
  }, 120_000);

  it('gives the patterns, the split and the loops over ranges of the engine, with the standard library only', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const exprs = [
      'matches("abc", "^\\p{L}+$")',
      'matches("a1", "^[\\p{L}\\p{Nd}]+$")',
      'matches("\u00c9", "^\\p{Lu}$")',
      'matches("1", "^\\P{L}$")',
      'matches("x", "[\\P{N}]")',
      'matches("x:y.1", "^\\i\\c*$")',
      'matches("1x", "^\\i")',
      'matches("a", "\\p{Xy}")',
      'matches("a", "^\\p{Letter}$")',
      'matches("Ab", "^\\p{LC}\\P{Lu}*$")',
      'replace("a1b2", "\\p{N}", "#")',
      'split("abc", "")',
      'split("a,b,,c", ",")',
      'split("", ",")',
      'split("", "")',
      'split("a1b22c", "\\d")',
      'split("abc", "x*")',
      'split("a1b", "(\\d)")',
      'for x in [1..3] return x',
      'for x in 3..1 return x',
      'for x in [0.5..3] return x',
      'for x in [1000000000000000000000000000000..1000000000000000000000000000000] return x',
      'for x in 1000000000000000000000000000000..1000000000000000000000000000000 return x',
      'for x in 9007199254740992..9007199254740993 return x',
      'for x in [12345678901234567..12345678901234568] return x',
      '1e40 + 0',
      'string(1e40 * 1) + " " + string(decimal(1e40, 0))',
      'replace("a", "(a)", "$12")',
      'replace("abc", "(b)", "<$1|$0|$$|$&|$2|$10|$x>")',
      'replace("a-b-c", "-", "[$\']")',
      'replace("aaa", "a*", "-")',
      'matches("\u00e9", "\\w+")',
      'matches("\u0661\u0662", "\\d+")',
      'replace("\u00e9clair", "\\w+", "X")',
      'replace("a\u00a0b\u0085c\ufeffd", "\\s", "_")',
      'replace("a\u00a0b\u0085c\ufeffd", "[\\S]", "_")',
      'matches("\u00e9x", "\\\\bx")',
      'matches("\u017f", "^\\w$", "i")',
      'matches("-", "[\\d-z]")',
      'matches("A", "\\A")',
      'matches("ab", "a\\p{L }")',
      'matches("x", "\\x78\\u0078?")',
      'split("a1b\u0661c", "\\d")',
      'matches("abc\\n", "^abc$")',
      'matches("x\\ry", "^y$", "m")',
      'matches("x\\ny", "^y$")',
      'matches("a\\rb", "a.b")',
      'matches("a\\rb", "a.b", "s")',
      'matches("a\u2028b", "a.b")',
      'log(1e-400)',
      'sqrt(1e400)',
      'exp(1e-400)',
      'sqrt(1.00000000000000000001)',
      'log(1e300)',
      'for x in [1e-300..1] return x',
      'matches("\u0131", "i", "i")',
      'matches("\u0130", "i", "i")',
      'matches("\u017f", "S", "i")',
      'matches("\u212a", "[a-z]", "i")',
      'matches("s", "\\W", "i")',
      'matches("\u017f", "[^a-z]", "i")',
      'matches("A", "^\\P{Lu}$", "i")',
      'matches("\u212a", "^\\p{Ll}$", "i")',
      'matches("\u00df", "\u1e9e", "i")',
      'matches("ss", "^\u00df$", "i")',
      'replace("Ii\u0130\u0131", "i", "x", "i")',
      'matches("A.B", "a.b", "iq")',
      'matches("AxB", "a.b", "iq")',
      'matches("x\u017f", "x\\\\b", "i")',
      'matches("x\u017f", "x\\\\b")',
      'matches("K", "\\x6b", "i")',
      'matches("a", "[]")',
      'matches("a", "[^]")',
      'stddev([0, 1e200])',
      'stddev([0, 1e-200])',
      'stddev([1e300, -1e300, 0])',
      'stddev([5, 5, 5])',
      'stddev([1, 2, 3, 4])',
      '1e400',
      '{a: [1, 1e400]}',
      'append()',
      '[1, 2].hour',
      '(1).hour = (1).hour',
      'number("1e1000000")',
      'number("-1e-1000000")',
      'number("\\uFEFF12")',
      'number("\\u001C12")',
      '1e6000 * 10',
      '1e-6000 / 10',
      '"\\uD83D\\uDE00" < "\\uFF21"',
      'sort(["\\uFF21", "\\uD83D\\uDE00", "b"])',
      'matches("b", "(a)?b\\\\1")',
      'replace("b", "(a)?b", "[$1]")',
      'matches("b", "(?<g>a)?b\\\\k<g>")',
      '1e-400 ** 0.5',
      '2 ** 1e-400',
      'number("\u0661\u0662")',
      '"\\uD83D"',
      '"\\uD83D" + "\\uDE42" = "\\uD83D\\uDE42"',
      'string length(string join(["\\uD83D", "\\uDE42"]))',
      'contains("\\uD83D\\uDE42", "\\uD83D")',
      'substring before("\\uD83D\\uDE42", "\\uDE42")',
      'string("\\uD83D\\uDE42x") + string(-1e400)',
      '-(1e-400)',
      'duration("P1Y") * 1e400',
      'duration("PT1S") / 1e-400',
      'duration("P1Y") * 123456789012345678',
      'duration("P99999999999999999Y")',
      'duration("P1Y") * 2.9999999999999999',
      'duration("P1Y") / duration("P7M")',
      'time(12, 0, 0, duration("PT0.5S")).time offset = duration("PT0.5S")',
      'time(12, 0, 0, duration("PT0.5S")) = time(12, 0, 0, duration("PT0S"))',
      'string(time(12, 0, 0, duration("PT1H0.1S")))',
      'date and time("2026-12-11T12:00:00.1") - date and time("2026-12-11T12:00:00") >= duration("PT0.1S")',
      'date and time("2026-12-11T23:59:59.9@Europe/Copenhagen") + duration("PT0.2S")',
      // a zone name in any case of letters, as JavaScript finds it (the value keeps the name as written)
      'string(date and time("2026-07-01T12:00:00@europe/copenhagen"))',
      'date and time("2026-07-01T12:00:00@EUROPE/copenhagen") = date and time("2026-07-01T10:00:00Z")',
      'time("12:00:00@america/new_york") = time("12:00:00-05:00")',
      // files of Python's zone data that are no zones
      'date and time("2026-07-01T12:00:00@Factory")',
      'date and time("2026-07-01T12:00:00@posixrules")',
      // offsets beyond the years 1 to 9999 of Python's datetime, and none beyond the range of a Date of JavaScript
      'date and time("10000-01-01T12:00:00@Europe/Copenhagen") = date and time("10000-01-01T12:00:00Z")',
      'date and time("12345-07-01T12:00:00@Europe/Berlin") - date and time("12345-07-01T12:00:00Z")',
      'string(date and time("10000-03-26T02:30:00@Europe/Berlin") + duration("PT1H"))',
      'date and time("10000-10-29T02:30:00@Europe/Berlin") - date and time("10000-10-29T00:00:00Z")',
      'date and time("275000-07-01T12:00:00@America/New_York") - date and time("275000-07-01T12:00:00Z")',
      'date and time("300000-07-01T12:00:00@America/New_York") - date and time("300000-07-01T12:00:00Z")',
      'date and time(date(-500, 7, 1), time("12:00:00@Asia/Tokyo")) - date and time(date(-500, 7, 1), time("12:00:00Z"))',
      'string(date and time("9999-12-31T23:30:00@Pacific/Kiritimati") + duration("PT1H"))',
      'time("23:59:59.9") + duration("PT0.2S")',
      'duration("PT0.15S") + duration("-P2D")',
      'date("2024-01-01") + duration("P750599937895082Y")',
      'range("[\\"x\\\\q\\"..\\"z\\"]")',
      'range("[\\"a\\\\\\"b\\"..\\"z\\"]")',
      'range("[- 1..2e3) // c")',
      'range("[date(from: \\"2024-01-01\\")..date and time(\\"2024-12-31T10:00:00\\")]")',
      'range("[\\"..\\"..\\"z\\"]")',
      'range("[1..null]")',
      'string(1.01 ** 100)',
      '1.01 ** 100 = 2.704813829421526093267194710807532',
      'string(1.0000001 ** 99999)',
      'sublist([1, 2, 3], 1e6000)',
      'sublist([1, 2, 3], 12345678901234567890)',
      'insert before([1], 1e300, 2)',
      'remove([1, 2, 3], 9007199254740993)',
      'substring("abc", 1e6000)',
      'substring("abcdef", 2.9, 12345678901234567890)',
      'matches("xcd abd", "(?<=ab|c)d")',
      'replace("xcd abd ad", "(?<!ab|c)d", "#")',
      'replace("Aq Yzq", "(?<=a|[bc]|x|yz)q", "#", "i")',
      'matches("b", "(?<=a)*b")',
      'matches("ab", "(?<=a) *b", "x")',
      'duration("PT1.0000000000000001S") = duration("PT1S")',
      'duration("PT1.0000000000000001S") - duration("PT1S")',
      'duration("P1DT0.1S").seconds',
      'duration("-P3DT12345.6789012345S").hours',
      'duration("PT0.1S") + duration("PT0.2S")',
      'time("23:59:59.99999999999999999")',
      'time("12:00:00.10000000000000001").second',
      'time(12, 0, 1.0000000000000001)',
      'replace("abc", "(?<word>[a-z]+)", "[$<word>]")',
      'replace("abc", "(?<word>[a-z]+)", "[$<nope>]")',
      'replace("abc", "(?<word>[a-z]+)", "[$<word]")',
      'replace("abc", "([a-z]+)", "[$<word>]")',
      'replace("abc", "(?<w>x)?abc", "[$<w>]")',
      'replace("abc", "(?<w>a)", "$<w$<w>>")',
      '[1, 2][0.1234567890123456]',
      '[1, 2][1e6000]',
      '[1, 2][1e-7]',
      '[1, 2, 3][if item = 2 then 12345678901234567890 else false]',
      'get entries({"2": "two", "1": "one", b: 3, "01": 4, "4294967295": 6, "4294967294": 7, "10": 8})',
      'string({"2": 1, "1": 2, a: 3})',
      'get entries(context merge([{b: 1, "7": 2}, {"3": 3, b: 4}]))',
      'list replace([10, 20], 1.9999999999999999, 99)',
      'list replace([10, 20], 1e6000, 99)',
      'round up(1.23456, 2.9999999999999999)',
      'decimal(1.23456, 6176.00000000000000001)',
      'round up(1, -6001) = null',
      'round half up(5e6000, -6001) = null',
      'ceiling(1, -6001) = null',
      'round down(1, -6001)',
      'round up(1, -5999) = 1e5999',
      'for x in [-0.9..1.1] return x = 0.1',
      'for x in (-0.9..1.1] return string(x)',
      'duration("P" + string join(for i in 1..5000 return "1") + "Y")',
      'string(duration("P" + string join(for i in 1..5000 return "0") + "3Y"))',
      'matches("a", "a", "ii")',
      'replace("abc", "b", "x", "ss")',
      'matches("a", "a", "xqx")',
      'matches("\u00e9", "^\\P{ASCII}$")',
      'replace("a\u00e9b", "\\p{ASCII}", "x")',
      'matches("\u0378", "^\\P{Assigned}$")',
      'replace("a\ud83d\ude00b", "[\\\\uD83D\\\\uDE00]", "-")',
      'split("a\ud83d\ude00b", "\\\\uD83D\\\\uDE00")',
      'matches("\ud83d\ude00", "^..\\\\q?$")',
      'replace("a\ud83d\ude00b", ".\\\\q?", "x")',
      'split("a\ud83d\ude00b", "\\\\q?")',
      'string length(replace("\ud83d\ude00", "\\\\uDE00\\\\q?", ""))',
      'exp(1000) = null',
      'exp(709.79)',
      // 15 digits as toPrecision(15) of JavaScript gives them: a value just between two goes away from zero
      'sqrt(1.000061036087572574615478515625)',
      'string(duration("PT1.000030517578125S"))',
      'string(duration("-PT1.000030517578125S"))',
      // the categories of \\p{...} are those of the engine, also for a letter that Python's Unicode does not know yet
      'matches("\u088f", "^\\p{L}$")',
      'matches("\u088f\u0378", "^\\p{Assigned}\\P{Assigned}$")',
      'replace("a\u088fb", "\\p{Lo}", "-")',
      'upper case("\u00e9\u00df\u0149")',
      'lower case("\u03a3\u0391\u03a3 \u03a3")',
      'matches("\u00c9", "\u00e9", "i")',
      // a loop counts with binary numbers, also beyond 15 digits
      'every x in 1000000000000000..1000000000000010 satisfies [1][x] = null',
      'for x in 9007199254740981..9007199254740991 return [1, 2][x]',
      'for x in 1000000000000002..999999999999998 return string(x)',
      'for x in 0..2, y in 999999999999999..1000000000000001 return [7][y - x]',
      // a look-behind with a repeated group: the same result where its text is not used
      'replace("abcbc", "(?<=(a|b){2})c", "-$&-")',
      'matches("abc", "(?<=(a|b){2})c")',
      'replace("abc", "(?<=(a)(b))c", "$2$1")',
      'replace("aab", "(?=(a){2})", "[$1]")',
    ];
    const decisions = exprs.map((e, i) => `<decision id="d${i}" name="E${i}"><literalExpression><text>${e.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></literalExpression></decision>`).join('\n  ');
    const xmlText = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Texts" namespace="urn:texts">\n  ${decisions}\n</definitions>`;
    writeFileSync(join(dir, 'texts.dmn'), xmlText);
    const built = await buildPythonPackage({ dmnPath: join(dir, 'texts.dmn'), outDir: join(dir, 'out'), tests: false });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const decider = createDecider({ dmnXml: xmlText }).decider!;
    const calls = exprs.map((_, i) => ({ name: `E${i}`, inputs: {}, decision: `E${i}`, now: NOW, allowMissing: true, explain: 'full' }));
    writeFileSync(join(dir, 'calls.json'), JSON.stringify(calls));
    // no module "regex" on the path: Python with -I and the standard library only
    const run = spawnSync(python!.command, ['-I', '-X', 'utf8', join(dir, 'out', 'texts.py'), 'cases', join(dir, 'calls.json')], { encoding: 'utf8', maxBuffer: 1 << 27 });
    expect(run.status, run.stderr).toBe(0);
    const outs = JSON.parse(run.stdout) as Record<string, unknown>[];
    exprs.forEach((e, i) => {
      const engine = JSON.parse(JSON.stringify(decider.decide({}, { decision: `E${i}`, now: NOW, allowMissing: true, explain: 'full' })));
      const fromPython = outs[i];
      expect({ status: fromPython.status, result: fromPython.result ?? null, problems: fromPython.problems ?? null, trace: fromPython.trace ?? null }, e).toEqual({ status: engine.status, result: engine.result ?? null, problems: engine.problems ?? null, trace: engine.trace ?? null });
    });
    // JSON text keeps a text that looks like the marker of a number
    const marker = py(join(dir, 'out'), ['-c', 'import texts; print(texts.json_text({"s": chr(0) + "NUM42" + chr(0), "n": texts.Decimal("1E+40")}))']);
    expect(marker.code, marker.err).toBe(0);
    expect(JSON.parse(marker.out)).toEqual({ s: '\u0000NUM42\u0000', n: 1e40 });
    // a back reference with the flag i: no result (not another one) for letters that Python compares in another way
    const ci = py(join(dir, 'out'), ['-c', 'import texts; rt = texts.Rt(); print(texts._b_matches(["i\u0130", "(i)\\\\1", "i"], rt), texts._b_matches(["iI", "(i)\\\\1", "i"], rt), rt.warnings[0][1])']);
    expect(ci.code, ci.err).toBe(0);
    expect(ci.out).toMatch(/^None True matches: the pattern "\(i\)\\1" has a back reference with the flag i, and the text has the letters "i" and "\u0130"/);
    // a group inside a repeated group: JavaScript forgets its text at each repeat, so a use of its text gives no result
    const stale = py(join(dir, 'out'), ['-c', 'import texts; rt = texts.Rt(); print(texts._b_replace(["aba", "(a|(b))+", "$2"], rt), texts._b_replace(["aba", "(a|(b))+", "[$1]"], rt), texts._b_split(["aba", "(a|(b))+"], rt), texts._compile_regexp("(?:(a)|b)+\\\\1", None)[:60]); print(rt.warnings[0][1])']);
    expect(stale.code, stale.err).toBe(0);
    expect(stale.out.split('\n')[0]).toContain('None [a] None the pattern "(?:(a)|b)+\\1" has a back reference to a group');
    expect(stale.out).toContain('the replacement uses its text');
    // the rounding to 15 digits takes the context of the module, not the one of the program that imports it
    const ctx = py(join(dir, 'out'), ['-c', 'import decimal, math; c = decimal.getcontext(); c.prec = 10; c.traps[decimal.Inexact] = True; c.traps[decimal.FloatOperation] = True; import texts; print(texts._float15(math.sqrt(2)), texts._js_round(1.000030517578125))']);
    expect(ctx.code, ctx.err).toBe(0);
    expect(ctx.out.trim()).toBe('1.4142135623731 1.00003051757813');
    // JavaScript reads a look-behind from right to left: a repeated group inside it keeps the text of its first
    // repeat ("a" of "ab"), Python the text of the last; a use of that text gives no result
    const behind = py(join(dir, 'out'), ['-c', 'import texts; rt = texts.Rt(); print(texts._b_replace(["abc", "(?<=(a|b){2})c", "$1"], rt), texts._b_replace(["abc", "(?<=(a|b){2})c", "x"], rt), texts._b_matches(["abc", "(?<=(a|b){2})c"], rt), texts._b_split(["abcd", "(?<=(a|b){2})c"], rt), texts._b_replace(["abc", "(?<=(?:(a)|b){2})c", "$1"], rt), texts._b_replace(["abc", "(?<=(a)(b))c", "$2$1"], rt)); print(texts._compile_regexp("(?<=(a|b){2})c\\\\1", None)); print(rt.warnings[0][1]); print(rt.warnings[1][1])']);
    expect(behind.code, behind.err).toBe(0);
    const behindLines = behind.out.split('\n');
    expect(behindLines[0]).toBe('None abx True None None abba');
    expect(behindLines[1]).toMatch(/^the pattern "\(\?<=\(a\|b\)\{2\}\)c\\1" has a back reference to a group inside a repeated group \(or to a repeated group inside a look-behind\)/);
    expect(behindLines[2]).toMatch(/^replace: the pattern .* \(or a repeated group inside a look-behind\), and the replacement uses its text/);
    expect(behindLines[3]).toMatch(/^split: the pattern .* cannot give the parts of split\.$/);
    // a script or a binary property of Unicode: Python has no data for it, so no result (and the build stops on it);
    // with a part that JavaScript refuses with the flag u, the engine reads \p{...} as text, and so does Python
    const props = py(join(dir, 'out'), ['-c', 'import texts; rt = texts.Rt(); print(texts._b_matches(["\u03a3", "\\p{Script=Greek}"], rt), texts._b_matches(["p{Emoji}A", "\\p{Emoji}\\A"], rt), rt.warnings[0][1])']);
    expect(props.code, props.err).toBe(0);
    expect(props.out).toMatch(/^None True matches: the pattern "\\p\{Script=Greek\}" has the Unicode property \\p\{Script=Greek\}, which the Python target cannot run/);
    // the module carries the Unicode data of the engine; where Python gives other case letters for a character (it can
    // know another version of Unicode), upper case, lower case and the flag i give no result, not another one
    const cases = py(join(dir, 'out'), ['-c', 'import texts; u = texts._ENGINE_UNICODE; print(u["version"], texts._gc("\u088f"), len(u["upper"]) > 1000, len(u["lower"]) > 1000); u["upper"]["\u00e9"] = "X"; rt = texts.Rt(); print(texts._case_text("upper case", "a\u00e9", rt), texts._case_text("lower case", "A\u00c9", rt), texts._b_matches(["\u00e9", "\u00c9", "i"], rt), texts._b_matches(["\u00e9", "\u00c9"], rt)); print(rt.warnings[0][1]); print(rt.warnings[1][1])']);
    expect(cases.code, cases.err).toBe(0);
    const caseLines = cases.out.split('\n');
    expect(caseLines[0]).toBe(`${process.versions.unicode} ${['Lu', 'Ll', 'Lt', 'Lm', 'Lo', 'Cn'].find((c) => new RegExp(`^\\p{${c}}$`, 'u').test('\u088f'))} True True`);
    expect(caseLines[1]).toBe('None a\u00e9 None False');
    expect(caseLines[2]).toMatch(/^upper case: Python \(Unicode [\d.]+\) and the engine that made this module \(Unicode [\d.]+\) do not give the same Unicode data for "\u00e9" \(U\+00E9\)\.$/);
    expect(caseLines[3]).toMatch(/^matches: Python .* for "\u00e9" \(U\+00E9\), and the pattern "\u00c9" has the flag i; the Python target cannot run it\.$/);
    // spot checks of the engine's answers
    expect(decider.decide({}, { decision: 'E0' }).result).toEqual({ E0: true });
    expect(decider.decide({}, { decision: 'E11' }).result).toEqual({ E11: ['a', 'b', 'c'] });
    expect(decider.decide({}, { decision: 'E21' }).status).toBe('error');
    expect(decider.decide({}, { decision: 'E9' }).result).toEqual({ E9: true });
    // ASCII \\w, \\d and \\b, the white space and the ends of lines of JavaScript, and no binary number for 1e-400
    expect(decider.decide({}, { decision: 'E31' }).result).toEqual({ E31: false });
    expect(decider.decide({}, { decision: 'E33' }).result).toEqual({ E33: '\u00e9X' });
    expect(decider.decide({}, { decision: 'E34' }).result).toEqual({ E34: 'a_b\u0085c_d' });
    expect(decider.decide({}, { decision: 'E36' }).result).toEqual({ E36: true });
    expect(decider.decide({}, { decision: 'E43' }).result).toEqual({ E43: false });
    expect(decider.decide({}, { decision: 'E44' }).result).toEqual({ E44: true });
    expect(decider.decide({}, { decision: 'E46' }).result).toEqual({ E46: false });
    expect(decider.decide({}, { decision: 'E49' }).status).toBe('error');
    expect(decider.decide({}, { decision: 'E51' }).status).toBe('error');
    // the flag i folds case as JavaScript does (dotless i and dotted I are other letters), and stddev of extreme numbers
    expect(decider.decide({}, { decision: 'E55' }).result).toEqual({ E55: false });
    expect(decider.decide({}, { decision: 'E57' }).result).toEqual({ E57: true });
    expect(decider.decide({}, { decision: 'E65' }).result).toEqual({ E65: 'xx\u0130\u0131' });
    expect(decider.decide({}, { decision: 'E73' }).result).toEqual({ E73: 7.07106781186548e199 });
    // a number out of range is null, text order is by UTF-16 units, and a back reference to a group with no match is empty
    const at = (e: string) => decider.decide({}, { decision: `E${exprs.indexOf(e)}` });
    expect(at('number("1e1000000")').result).toEqual({ [`E${exprs.indexOf('number("1e1000000")')}`]: null });
    expect(Object.values(at('"\\uD83D\\uDE00" < "\\uFF21"').result!)).toEqual([true]);
    expect(Object.values(at('matches("b", "(a)?b\\\\1")').result!)).toEqual([true]);
    expect(Object.values(at('replace("b", "(a)?b", "[$1]")').result!)).toEqual(['[]']);
    // a power with a whole exponent rounds at each step, as the engine does; a look-behind with choices of other lengths
    expect(Object.values(at('string(1.01 ** 100)').result!)).toEqual(['2.704813829421526093267194710807532']);
    expect(Object.values(at('replace("xcd abd ad", "(?<!ab|c)d", "#")').result!)).toEqual(['xcd abd a#']);
    expect(Object.values(at('replace("Aq Yzq", "(?<=a|[bc]|x|yz)q", "#", "i")').result!)).toEqual(['A# Yz#']);
    expect(JSON.stringify(at('insert before([1], 1e300, 2)').problems)).toContain('the position 1e+300 is outside');
    // a duration and a time read their seconds in binary, as the engine does
    expect(Object.values(at('duration("PT1.0000000000000001S") = duration("PT1S")').result!)).toEqual([true]);
    expect(Object.values(at('duration("P1DT0.1S").seconds').result!)).toEqual([0.100000000005821]);
    // a named group in the text of a replacement, and a number that is not a JavaScript number is not a position
    expect(Object.values(at('replace("abc", "(?<word>[a-z]+)", "[$<word>]")').result!)).toEqual(['[abc]']);
    expect(Object.values(at('[1, 2][1e6000]').result!)).toEqual([[]]);
    // the keys of a context come in the order of JavaScript: list positions first
    expect(Object.values(at('string({"2": 1, "1": 2, a: 3})').result!)).toEqual(['{"1": 2, "2": 1, a: 3}']);
    expect(Object.values(at('list replace([10, 20], 1.9999999999999999, 99)').result!)).toEqual([[10, 99]]);

    // a look-behind of a length that can vary, written as text in the model: Python cannot run it, so the build stops
    writeFileSync(join(dir, 'look.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="l" name="Look" namespace="urn:look">
  <decision id="d1" name="A"><literalExpression><text>matches("aab", "(?&lt;=a+)b")</text></literalExpression></decision>
  <decision id="d2" name="B"><literalExpression><text>replace(flags: "i", input: "x", replacement: "", pattern: "(?&lt;=(ab|c))x")</text></literalExpression></decision>
  <decision id="d3" name="C"><literalExpression><text>matches("abd", "(?&lt;=ab|c)d") and split("a1b", "(?&lt;=\\d)")[1] = "a1"</text></literalExpression></decision>
</definitions>`);
    const look = await buildPythonPackage({ dmnPath: join(dir, 'look.dmn'), outDir: join(dir, 'look'), tests: false });
    expect(look.ok).toBe(false);
    expect(look.problems.at(-1)!.path).toBe('python');
    expect(look.problems.at(-1)!.message).toMatch(/^Python cannot run 2 patterns of the model that the engine runs: the pattern "\(\?<=a\+\)b" has a look-behind/);
    expect(look.problems.at(-1)!.message).toContain('"(?<=(ab|c))x"');
  }, 120_000);

  it('matches, replaces and splits as the engine for 2,000 random patterns, texts and flags', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const xmlText = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Patterns" namespace="urn:patterns">
  <inputData id="s" name="s"><variable name="s" typeRef="string"/></inputData>
  <inputData id="p" name="p"><variable name="p" typeRef="string"/></inputData>
  <inputData id="f" name="f"><variable name="f" typeRef="string"/></inputData>
  <decision id="m" name="M"><variable name="M"/><informationRequirement><requiredInput href="#s"/></informationRequirement><informationRequirement><requiredInput href="#p"/></informationRequirement><informationRequirement><requiredInput href="#f"/></informationRequirement><literalExpression><text>[matches(s, p, f), replace(s, p, "&lt;$0>", f), split(s, p)]</text></literalExpression></decision>
</definitions>`;
    writeFileSync(join(dir, 'patterns.dmn'), xmlText);
    const built = await buildPythonPackage({ dmnPath: join(dir, 'patterns.dmn'), outDir: join(dir, 'out'), tests: false });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const decider = createDecider({ dmnXml: xmlText }).decider!;
    let seed = 7;
    const pick = <T,>(list: T[]) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return list[seed % list.length];
    };
    // letters with special case foldings (dotless i, long s, Kelvin, sharp s), digits and spaces of other scripts, line ends
    const chars = [...'aAiIsSkKxOZ1_-. ', 'ı', 'İ', 'ſ', 'K', 'ß', 'ẞ', 'é', 'É', '١', ' ', '\n', '\r', ' ', '\u0085', '﻿'];
    const parts = ['a', 'i', 'I', 's', 'k', 'ß', 'é', 'x', '.', '\\.', '\\-', '\\$', '\\w', '\\W', '\\d', '\\D', '\\s', '\\S', '\\b', '\\B', '^', '$', '[a-z]', '[^a-z]', '[a-zA-Z]', '[\\w-]', '[\\W]', '[^\\s]', '[é]', '[ſ]', '[K]', '[.]', '[]', '[^]', '[\\d-z]', '[a-\\d]', '\\p{L}', '\\P{Lu}', '\\p{Ll}', '\\p{IsBasicLatin}', '\\P{IsBasicLatin}', '\\p{Xy}', '[\\p{Lu}-[A]]', '[A-Z-[OI]]', '\\i', '\\c', '\\I', '\\C', '[\\i]', '(a|s)', '(?:a)', '(?=a)', '(?!s)', '(?<g>s)', '\\k<g>', '+', '*', '?', '{2}', 'a{1,2}', '|', '\\x41', '[\\x41-\\x5a]', '\\u0041', '\\u{73}', '\\A', '\\k', '\\n', '[\\n]', '[\\b]'];
    const flags = ['', 'i', 's', 'm', 'x', 'q', 'is', 'im', 'iq', 'ims'];
    const calls = Array.from({ length: 2000 }, (_, k) => {
      const s = Array.from({ length: 1 + (k % 7) }, () => pick(chars)).join('');
      const p = Array.from({ length: 1 + (k % 4) }, () => pick(parts)).join('');
      return { name: `c${k}`, inputs: { s, p, f: pick(flags) }, decision: 'M', now: NOW };
    });
    writeFileSync(join(dir, 'calls.json'), JSON.stringify(calls));
    const run = spawnSync(python!.command, ['-I', '-X', 'utf8', join(dir, 'out', 'patterns.py'), 'cases', join(dir, 'calls.json')], { encoding: 'utf8', maxBuffer: 1 << 27 });
    expect(run.status, run.stderr).toBe(0);
    const outs = JSON.parse(run.stdout) as Record<string, unknown>[];
    const diffs = calls.flatMap((c, i) => {
      const engine = JSON.parse(JSON.stringify(decider.decide(c.inputs, { decision: 'M', now: NOW })));
      const want = { status: engine.status, result: engine.result ?? null, problems: engine.problems ?? null };
      const got = { status: outs[i].status, result: outs[i].result ?? null, problems: outs[i].problems ?? null };
      return isDeepStrictEqual(want, got) ? [] : [{ inputs: c.inputs, engine: want, python: got }];
    });
    expect(diffs.slice(0, 5)).toEqual([]);
    // the random cases reach the parts that matter: matches true and false, and patterns that are not valid
    const states = new Set(outs.map((o) => (o.status === 'error' ? 'error' : JSON.stringify((o.result as { M: unknown[] }).M[0]))));
    expect([...states].sort()).toEqual(['error', 'false', 'true']);
  }, 120_000);

  it('gives the results, problems and full trace of the engine for 2,000 random calls and expressions', async () => {
    let seed = 11;
    const pick = <T,>(list: T[]) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return list[seed % list.length];
    };
    const functions = ['date', 'time', 'date and time', 'duration', 'years and months duration', 'number', 'string', 'context', 'not', 'substring', 'string length', 'upper case', 'lower case', 'substring before', 'substring after', 'replace', 'contains', 'starts with', 'ends with', 'matches', 'split', 'string join', 'list contains', 'count', 'min', 'max', 'sum', 'mean', 'product', 'median', 'stddev', 'mode', 'all', 'any', 'sublist', 'append', 'concatenate', 'insert before', 'remove', 'list replace', 'reverse', 'index of', 'union', 'distinct values', 'flatten', 'sort', 'decimal', 'floor', 'ceiling', 'round up', 'round down', 'round half up', 'round half down', 'abs', 'modulo', 'sqrt', 'log', 'exp', 'odd', 'even', 'day of week', 'day of year', 'week of year', 'month of year', 'is', 'range', 'get value', 'get entries', 'context put', 'context merge', 'before', 'after', 'meets', 'met by', 'overlaps', 'overlaps before', 'overlaps after', 'finishes', 'finished by', 'includes', 'during', 'starts', 'started by', 'coincides'];
    const values = ['0', '1', '-1', '2.5', '-2.5', '0.1', '3', '1e20', '1.00000000000000000001', '123456789012345678', '1e-300', '1e400', 'null', 'true', 'false', '""', '"abc"', '"a,b,,c"', '"ÄÖß"', '"2024-02-29"', '"12:30:00"', '"P1D"', '"1,234.5"', 'date("2024-02-29")', 'date and time("2024-03-31T02:30:00@Europe/Copenhagen")', 'date and time("2024-06-15T12:00:00+02:00")', 'time("23:59:59Z")', 'duration("P1Y2M")', 'duration("PT36H")', 'duration("-P2D")', '[]', '[1, 2, 3]', '[1, "a"]', '[null]', '[[1], [2, [3]]]', '["b", "a"]', '[1..5]', '(1..5)', '>= 3', '{a: 1}', '{a: 1, b: "x"}', '[{key: "a", value: 1}]', '"a"', 'function(x, y) x < y'];
    const operators = ['+', '-', '*', '/', '**', '=', '!=', '<', '<=', '>', '>=', 'and', 'or'];
    const fields = ['year', 'month', 'hour', 'time offset', 'days', 'months', 'start', 'end included', 'a', 'value'];
    const v = () => `(${pick(values)})`;
    const forms = [
      () => `${pick(functions)}(${Array.from({ length: seed % 4 }, () => pick(values)).join(', ')})`,
      () => `${v()} ${pick(operators)} ${v()}`,
      () => `${v()} ${pick(operators)} ${v()} ${pick(operators)} ${v()}`,
      () => `${v()} in ${v()}`,
      () => `${v()} between ${v()} and ${v()}`,
      () => `${v()} instance of ${pick(['number', 'string', 'date', 'list<number>', 'context<a: number>', 'Any', 'range<number>'])}`,
      () => `-${v()}`,
      () => `if ${v()} then ${v()} else ${v()}`,
      () => `for x in ${v()}, y in ${v()} return x + y`,
      () => `some x in ${v()} satisfies x > 1`,
      () => `${v()}[${pick(['1', '-1', '0', 'item > 1', 'a = 1', '1.5'])}]`,
      () => `${v()}.${pick(fields)}`,
    ];
    const exprs = Array.from({ length: 2000 }, () => pick(forms)());
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const xmlText = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Expressions" namespace="urn:expressions">\n${exprs.map((e, i) => `<decision id="d${i}" name="E${i}"><literalExpression><text>${e.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></literalExpression></decision>`).join('\n')}\n</definitions>`;
    writeFileSync(join(dir, 'expressions.dmn'), xmlText);
    const built = await buildPythonPackage({ dmnPath: join(dir, 'expressions.dmn'), outDir: join(dir, 'out'), tests: false });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const decider = createDecider({ dmnXml: xmlText }).decider!;
    const calls = exprs.map((_, i) => ({ name: `E${i}`, inputs: {}, decision: `E${i}`, now: NOW, allowMissing: true, explain: 'full' }));
    writeFileSync(join(dir, 'calls.json'), JSON.stringify(calls));
    const run = spawnSync(python!.command, ['-I', '-X', 'utf8', join(dir, 'out', 'expressions.py'), 'cases', join(dir, 'calls.json')], { encoding: 'utf8', maxBuffer: 1 << 28 });
    expect(run.status, run.stderr).toBe(0);
    const outs = JSON.parse(run.stdout) as Record<string, unknown>[];
    const pickOut = (o: Record<string, unknown>) => ({ status: o.status, result: o.result ?? null, problems: o.problems ?? null, why: o.why ?? null, trace: o.trace ?? null });
    const diffs = exprs.flatMap((e, i) => {
      const want = pickOut(JSON.parse(JSON.stringify(decider.decide({}, { decision: `E${i}`, now: NOW, allowMissing: true, explain: 'full' }))));
      const got = pickOut(outs[i]);
      return isDeepStrictEqual(want, got) ? [] : [{ expression: e, engine: want, python: got }];
    });
    expect(diffs.slice(0, 3)).toEqual([]);
    const decided = outs.filter((o) => o.status === 'decided').length;
    expect(decided).toBeGreaterThan(400);
    expect(decided).toBeLessThan(1600);
  }, 120_000);

  it('warns when there is no Python on the computer of the build', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    writeFileSync(join(dir, 'price.dmn'), PRICE);
    writeFileSync(join(dir, 'price.tests.yaml'), PRICE_TESTS);
    const saved = { PATH: process.env.PATH, DMN_PYTHON: process.env.DMN_PYTHON };
    process.env.PATH = join(dir, 'no-such-folder');
    delete process.env.DMN_PYTHON;
    try {
      const built = await buildPythonPackage({ dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'out') });
      expect(built.ok).toBe(true);
      expect(built.checked).toBeUndefined();
      expect(built.problems.find((p) => p.path === 'python')?.message).toContain('There is no Python 3.9 or later on this computer');
    } finally {
      process.env.PATH = saved.PATH;
      if (saved.DMN_PYTHON !== undefined) process.env.DMN_PYTHON = saved.DMN_PYTHON;
    }
  }, 60_000);

  it('builds with "dmn build --target python" and --target excel, with buildTarget, and lists both as translated', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    writeFileSync(join(dir, 'price.dmn'), PRICE);
    writeFileSync(join(dir, 'price.tests.yaml'), PRICE_TESTS);
    writeFileSync(join(dir, 'price.service.yaml'), 'version: 3.0.0\ntargets:\n  python: { name: pricing }\n');
    const out: string[] = [];
    const err: string[] = [];
    const io = { out: (t: string) => out.push(t), err: (t: string) => err.push(t) };
    expect(await runCli(['build', join(dir, 'price.dmn'), '--target', 'python', '--json'], io)).toBe(0);
    const json = JSON.parse(out.join('\n'));
    expect(json).toMatchObject({ ok: true, target: 'python', name: 'pricing', packageVersion: '3.0.0', decisions: ['Price service', 'Note service'], tests: { total: 3, passed: 3 } });
    expect(json.checked.calls).toBeGreaterThan(0);
    out.length = 0;
    expect(await runCli(['build', join(dir, 'price.dmn'), '--target', 'excel', '--out', join(dir, 'book', 'prices.xlsx')], io)).toBe(0);
    expect(out.join('\n')).toMatch(/^Wrote the Excel workbook .*prices\.xlsx \(\d+ KB, 3 of 3 test cases pass\)\. The build compared it with the engine: \d+ calls in Python/);
    expect(await runCli(['build', join(dir, 'price.dmn'), '--target', 'python', '--name', 'Bad'], io)).toBe(2);

    const viaTarget = await buildTarget({ target: 'python', dmnPath: join(dir, 'price.dmn'), outDir: join(dir, 'via') });
    expect(viaTarget).toMatchObject({ target: 'python', ok: true, name: 'pricing' });
    const listed = listTargets().filter((t) => t.name === 'python' || t.name === 'excel');
    expect(listed.map((t) => [t.name, t.output, t.evaluator])).toEqual([
      ['python', 'folder', 'translated'],
      ['excel', 'file', 'translated'],
    ]);
    expect(listed[0].options).toContain('--name');
    expect(listed[0].options).not.toContain('--description');
  }, 120_000);
});

describe('a text in a formula of Excel', () => {
  it('doubles the quotes and cuts a long text into parts of at most 255 characters', () => {
    expect(formulaText('Case "A"')).toBe('"Case ""A"""');
    expect(formulaText('')).toBe('""');
    const long = 'x'.repeat(249) + '\u{1F600}' + 'y'.repeat(300);
    const parts = formulaText(long).split('&').map((p) => p.slice(1, -1));
    expect(parts.join('')).toBe(long);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(255);
    // the smiley (two UTF-16 units) is not cut in two
    expect(parts[1].startsWith('\u{1F600}')).toBe(true);
  });
});

describe.skipIf(!python)('the Excel workbook (--target excel)', () => {
  /** Runs the =PY cells of a workbook as Python in Excel does. */
  function inExcel(file: string): Record<string, Record<string, unknown>> {
    const run = spawnSync(python!.command, ['-I', '-X', 'utf8', here('python/excel_sim.py'), file], { encoding: 'utf8', maxBuffer: 1 << 27 });
    if (run.status !== 0) throw new Error(run.stderr);
    return JSON.parse(run.stdout);
  }

  /** The value of a result in a cell, as assess() writes it: a list or a structure as JSON text. */
  const asCell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? v : v);
  const cellValue = (v: unknown) => (typeof v === 'string' && /^[[{]/.test(v) ? JSON.parse(v) : v);

  it('writes a workbook whose =PY cells give the decisions of the engine for each example row', async () => {
    const { dir, dmn } = copyOf('../examples/fleet-insurance.dmn');
    const file = join(dir, 'fleet.xlsx');
    const built = await buildExcelWorkbook({ dmnPath: dmn, outFile: file });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(built).toMatchObject({ ok: true, name: 'fleet_insurance', files: [{ path: 'fleet.xlsx' }] });
    expect(built.checked!.calls).toBeGreaterThan(0);

    const bytes = readFileSync(file);
    const parts = unzip(bytes);
    expect(Object.keys(parts)).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', ...Array.from({ length: 10 }, (_, i) => `xl/worksheets/sheet${i + 1}.xml`), 'xl/styles.xml', 'xl/metadata.xml', 'xl/python.xml']);
    const sheetNames = [...parts['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
    // the hidden sheet "Lists" (since 1.25) has the values of the drop-down lists, after the other sheets
    expect(sheetNames).toEqual(['Python', ...built.decisions!, 'Test cases', 'About', 'Lists']);
    // the program is on a hidden sheet (Thomas: the users need the cases, not the code)
    expect(parts['xl/workbook.xml']).toContain('<sheet name="Python" sheetId="1" state="hidden" r:id="rId1"/>');
    expect(parts['xl/workbook.xml']).toContain('<workbookView firstSheet="1" activeTab="1"/>');
    expect(parts['xl/workbook.xml']).toContain('<calcPr calcId="191029" fullCalcOnLoad="1"/>');
    expect(parts['xl/_rels/workbook.xml.rels']).toContain('Type="http://schemas.microsoft.com/office/2023/09/relationships/Python" Target="python.xml"');
    expect(parts['[Content_Types].xml']).toContain('<Override PartName="/xl/python.xml" ContentType="application/vnd.ms-excel.python+xml"/>');
    expect(parts['xl/worksheets/sheet1.xml']).toContain('<sheetProtection sheet="1"');
    // no script of a =PY cell is longer than the 8,192 characters of a formula of Excel
    for (const m of parts['xl/python.xml'].matchAll(/<code xml:space="preserve">([\s\S]*?)<\/code>/g)) expect(m[1].length).toBeLessThan(2000);

    // the program on the sheet "Python": one line in each cell, readable, indented
    const results = inExcel(file);
    expect(results.Python.A1).toBe('fleet_insurance 1.0.0: ready');
    expect(parts['xl/worksheets/sheet1.xml']).toContain('<t xml:space="preserve">    def __init__(self, year, month, day):</t>');

    const decider = createDecider({ dmnXml: readFileSync(dmn, 'utf8') }).decider!;
    const cases = readTestCases(readFileSync(dmn.replace(/\.dmn$/, '.tests.yaml'), 'utf8')).cases;
    let rows = 0;
    built.decisions!.forEach((decision, s) => {
      const info = decider.info(decision)!;
      const sheet = parts[`xl/worksheets/sheet${s + 2}.xml`];
      const status = Object.entries(results[decision]);
      // the name of a case is the text of a HYPERLINK formula, with the name as its value (since @trohde/dmn 1.28.0)
      const named = [...sheet.matchAll(/<c r="A(\d+)" s="\d+" t="str"><f>[^<]*<\/f><v>([^<]*)<\/v>/g)].filter((m) => m[1] !== '1');
      // a row of a case has a fixed height: Excel makes a row with wrapped text very high when it saves
      if (info.inputs.length) expect(sheet).toContain('<row r="2" ht="45" customHeight="1">');
      if (!info.inputs.length) {
        // a decision with no inputs: one row, decided at once
        expect(status).toHaveLength(1);
        expect((status[0][1] as unknown[][])[0][0]).toBe('decided');
        return;
      }
      expect(status).toHaveLength(named.length + 10);
      for (const [ref, value] of status) {
        const row = Number(ref.replace(/^[A-Z]+/, ''));
        const name = named.find((m) => Number(m[1]) === row)?.[2]?.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        const [cells] = value as unknown[][];
        if (!name) {
          expect(cells.every((c) => c === ''), `${decision} ${ref}`).toBe(true);
          continue;
        }
        rows++;
        const c = cases.find((x) => x.name === name)!;
        const engine = decider.decide(c.inputs, { decision, explain: 'brief' });
        expect(cells[0], `${decision}: ${name}`).toBe(engine.status === 'needs-input' ? 'needs input' : engine.status);
        info.results.forEach((r, i) => expect(cellValue(cells[1 + i]), `${decision}: ${name}: ${r.name}`).toEqual(JSON.parse(JSON.stringify(asCell(engine.result?.[r.name])))));
        expect(cells.at(-1)).toBe((engine.why ?? []).join('\n'));
      }
    });
    expect(rows).toBeGreaterThan(5);

    // the sheet "Test cases": each test case with its expected results, and pass in Excel
    const tests = parts['xl/worksheets/sheet8.xml'];
    expect(tests).toContain('<t xml:space="preserve">Expected</t>');
    expect(tests).toMatch(/<f>SUM\(COUNTIF\([A-Z]+\d+:[A-Z]+\d+,&quot;pass&quot;\)\)&amp;&quot; of 3 test cases pass in Excel\.&quot;<\/f>/);
    expect(Object.values(results['Test cases']).map((v) => (v as unknown[][])[0][0])).toEqual(['pass', 'pass', 'pass']);

    // the same build gives the same bytes
    await buildExcelWorkbook({ dmnPath: dmn, outFile: file });
    expect(readFileSync(file).equals(bytes)).toBe(true);
  }, 300_000);

  it('writes a workbook for a model with imports: a column for each field of an imported input, and each test case as the engine reads it', async () => {
    const dir = importsDir();
    for (const [model, rows] of [['quote', 5], ['portfolio', 3], ['main', 7]] as const) {
      const file = join(dir, `${model}.xlsx`);
      const built = await buildExcelWorkbook({ dmnPath: join(dir, `${model}.dmn`), outFile: file });
      expect(built.problems.filter((p) => p.severity === 'error'), model).toEqual([]);
      expect(built.checked!.calls, model).toBeGreaterThan(0);
      // a case that gives an imported input nested under the import name or by namespace has its values in the row;
      // a result that two decision services give is tested with the first one, as dmn test does
      const checks = Object.values(inExcel(file)['Test cases']).map((v) => (v as unknown[][])[0][0]);
      expect(checks, model).toEqual(Array.from({ length: rows }, () => 'pass'));
    }
    const parts = unzip(readFileSync(join(dir, 'quote.xlsx')));
    expect(parts['xl/worksheets/sheet2.xml']).toContain('<t xml:space="preserve">rates.Customer.loyalty years</t>');
    const about = Object.entries(parts).find(([n, x]) => n.startsWith('xl/worksheets/') && x.includes('Identity of the model'))![1];
    expect(about).toMatch(/<t xml:space="preserve">Imports Rates<\/t>.*<t xml:space="preserve">https:\/\/example\.org\/dmn\/rates, SHA-256 [0-9a-f]{64}<\/t>/);
  }, 300_000);

  it('runs the sheet "Test cases" with the time of the test file, and the case sheets with the time of today', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    writeFileSync(join(dir, 'day.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="t" name="Day" namespace="urn:day">
  <inputData id="i" name="Name"><variable name="Name" typeRef="string"/></inputData>
  <decision id="d" name="Day"><variable name="Day" typeRef="string"/><informationRequirement><requiredInput href="#i"/></informationRequirement><literalExpression><text>Name + " " + string(today())</text></literalExpression></decision>
</definitions>`);
    writeFileSync(join(dir, 'day.tests.yaml'), 'model: day.dmn\nnow: 2020-01-01T00:00:00Z\ncases:\n  - name: one\n    inputs: { Name: Ann }\n    expect: { Day: "Ann 2020-01-01" }\n');
    const built = await buildExcelWorkbook({ dmnPath: join(dir, 'day.dmn') });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(built.tests).toMatchObject({ passed: 1 });
    const parts = unzip(readFileSync(join(dir, 'day.xlsx')));
    expect(parts['xl/python.xml']).toContain(', None, 1, &quot;2020-01-01T00:00:00Z&quot;)');
    expect(parts['xl/worksheets/sheet4.xml']).toContain('The test cases use the time 2020-01-01T00:00:00Z for now() and today(), as the build did.');
    expect(parts['xl/worksheets/sheet4.xml']).toContain('The first rows are test cases of the model.');
    // with no test cases the rows are empty: the sheet About does not say that they hold test cases
    const none = await buildExcelWorkbook({ dmnPath: join(dir, 'day.dmn'), outFile: join(dir, 'none.xlsx'), tests: false });
    expect(none.ok).toBe(true);
    const noneParts = unzip(readFileSync(join(dir, 'none.xlsx')));
    const sheets = Object.keys(noneParts).filter((n) => n.startsWith('xl/worksheets/sheet'));
    expect(sheets.some((n) => noneParts[n].includes('The sheet "Test cases"'))).toBe(false);
    expect(sheets.some((n) => noneParts[n].includes('Where the data goes'))).toBe(true);
    expect(sheets.some((n) => noneParts[n].includes('The first rows are test cases'))).toBe(false);
    const results = inExcel(join(dir, 'day.xlsx'));
    expect(Object.values(results['Test cases']).map((v) => (v as unknown[][])[0].slice(0, 3))).toEqual([['pass', 'decided', 'Ann 2020-01-01']]);
    // the case sheet is for new cases: it uses the time of today
    const today = (Object.values(results.Cases)[0] as unknown[][])[0];
    expect(today[0]).toBe('decided');
    expect(today[1]).toMatch(/^Ann \d{4}-\d\d-\d\d$/);
    expect(today[1]).not.toBe('Ann 2020-01-01');
  }, 120_000);

  it('helps in each input cell: a drop-down list of allowed values and of TRUE and FALSE, a check of numbers, a note, and the inputs on About (since 1.25)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const long = `${'The date when the customer joined the club, as the club office keeps it in its register. '.repeat(4)}End.`;
    writeFileSync(join(dir, 'club.dmn'), `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Club" namespace="urn:club">
  <itemDefinition name="tLevel"><typeRef>string</typeRef><allowedValues><text>"Gold","Silver","Bronze"</text></allowedValues></itemDefinition>
  <itemDefinition name="tCode"><typeRef>string</typeRef><allowedValues><text>"1","2"</text></allowedValues></itemDefinition>
  <itemDefinition name="tScore"><typeRef>number</typeRef><allowedValues><text>[0..100]</text></allowedValues></itemDefinition>
  <itemDefinition name="tPositiveScore"><typeRef>tScore</typeRef><allowedValues><text>&gt; 0</text></allowedValues></itemDefinition>
  <itemDefinition name="tLevels" isCollection="true"><typeRef>tLevel</typeRef></itemDefinition>
  <itemDefinition name="tCustomer">
    <itemComponent name="name"><typeRef>string</typeRef></itemComponent>
    <itemComponent name="level"><description>The level of the card.</description><typeRef>tLevel</typeRef></itemComponent>
    <itemComponent name="score"><typeRef>tScore</typeRef></itemComponent>
    <itemComponent name="the number of visits in the last twelve months"><typeRef>tPositiveScore</typeRef></itemComponent>
  </itemDefinition>
  <inputData id="i1" name="Customer"><variable name="Customer" typeRef="tCustomer"/></inputData>
  <inputData id="i2" name="Member"><description>True when the customer is a member.</description><variable name="Member" typeRef="boolean"/></inputData>
  <inputData id="i3" name="Since"><description>${long}</description><variable name="Since" typeRef="date"/></inputData>
  <inputData id="i4" name="Code"><variable name="Code" typeRef="tCode"/></inputData>
  <inputData id="i5" name="Earlier levels"><variable name="Earlier levels" typeRef="tLevels"/></inputData>
  <decision id="d" name="Greeting"><variable name="Greeting" typeRef="string"/>
    <informationRequirement><requiredInput href="#i1"/></informationRequirement><informationRequirement><requiredInput href="#i2"/></informationRequirement>
    <informationRequirement><requiredInput href="#i3"/></informationRequirement><informationRequirement><requiredInput href="#i4"/></informationRequirement>
    <informationRequirement><requiredInput href="#i5"/></informationRequirement>
    <literalExpression><text>Customer.name + " " + Customer.level + " " + string(Member) + " " + string(count(Earlier levels))</text></literalExpression>
  </decision>
</definitions>`);
    writeFileSync(join(dir, 'club.tests.yaml'), 'model: club.dmn\ncases:\n  - name: Ann\n    inputs: { Customer: { name: Ann, level: Gold, score: 80, "the number of visits in the last twelve months": 3 }, Member: true, Since: 2020-01-01, Code: "1", Earlier levels: [Silver] }\n    expect: { Greeting: "Ann Gold true 1" }\n');
    const built = await buildExcelWorkbook({ dmnPath: join(dir, 'club.dmn') });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(built.tests).toMatchObject({ passed: 1 });
    const parts = unzip(readFileSync(join(dir, 'club.xlsx')));
    const book = parts['xl/workbook.xml'];
    expect([...book.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])).toEqual(['Python', 'Cases', 'Test cases', 'About', 'Lists']);
    expect(book).toContain('<sheet name="Lists" sheetId="5" state="hidden" r:id="rId5"/>');
    // a name for the range of each list (hidden in the list of names), and the rows that each printed page repeats
    expect(book).toContain(`<definedNames><definedName name="DMN_list_1" hidden="1">'Lists'!$A$2:$A$4</definedName><definedName name="DMN_list_2" hidden="1">'Lists'!$B$2:$B$3</definedName><definedName name="_xlnm.Print_Titles" localSheetId="1">'Cases'!$A:$A,'Cases'!$1:$1</definedName><definedName name="_xlnm.Print_Titles" localSheetId="2">'Test cases'!$A:$A,'Test cases'!$5:$6</definedName></definedNames><calcPr`);
    const lists = parts['xl/worksheets/sheet5.xml'];
    for (const v of ['Gold', 'Silver', 'Bronze']) expect(lists).toContain(`<t xml:space="preserve">${v}</t>`);
    expect(lists).toContain('<c r="B2" t="b"><v>1</v></c>');
    expect(lists).toContain('<c r="B3" t="b"><v>0</v></c>');
    expect(lists).toContain('<sheetProtection sheet="1"');

    /** The checks and notes of the input cells of a sheet, by the title of the note. */
    const rules = (sheet: string) =>
      Object.fromEntries(
        [...sheet.matchAll(/<dataValidation([^>]*)>(?:<formula1>([^<]*)<\/formula1>)?<\/dataValidation>/g)].map((m) => {
          const attr = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(m[1])?.[1]?.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
          return [attr('promptTitle'), { type: attr('type'), style: attr('errorStyle'), formula: m[2]?.replace(/&gt;/g, '>').replace(/&lt;/g, '<'), prompt: attr('prompt'), range: attr('sqref') }];
        }),
      );
    const cases = rules(parts['xl/worksheets/sheet2.xml']);
    expect(Object.keys(cases)).toEqual(['Customer.name', 'Customer.level', 'Customer.score', 'Customer.the number of visits i…', 'Member', 'Since', 'Code', 'Earlier levels']);
    expect(cases['Customer.name']).toEqual({ prompt: 'Text.', range: 'B2:B12' });
    expect(cases['Customer.level']).toEqual({ type: 'list', style: 'warning', formula: 'DMN_list_1', prompt: 'Choose a value from the list: Gold, Silver, Bronze. The level of the card.', range: 'C2:C12' });
    expect(cases['Customer.score']).toMatchObject({ type: 'custom', style: 'warning', formula: 'AND(ISNUMBER(D2),D2>=0,D2<=100)', prompt: 'A number from 0 to 100.' });
    // a base type [0..100] and a bound of its own (> 0): the stricter bound counts on each side
    expect(cases['Customer.the number of visits i…']).toMatchObject({ type: 'custom', formula: 'AND(ISNUMBER(E2),E2>0,E2<=100)', prompt: 'A number more than 0 and at most 100.' });
    expect(cases.Member).toMatchObject({ type: 'list', formula: 'DMN_list_2', prompt: 'Choose TRUE or FALSE from the list. True when the customer is a member.' });
    // a note has at most 255 characters: the sheet About has the whole text
    expect(cases.Since.type).toBeUndefined();
    expect(cases.Since.prompt).toHaveLength(255);
    expect(cases.Since.prompt).toMatch(/^A date, such as 2026-12-11\. The date when the customer joined .*…$/);
    // texts that Excel changes when they are typed (1 becomes a number) get no drop-down list
    expect(cases.Code).toEqual({ prompt: 'One of: "1", "2".', range: 'H2:H12' });
    expect(cases['Earlier levels']).toEqual({ prompt: 'A list: the values with ; between them, from: Gold, Silver, Bronze. Or JSON text.', range: 'I2:I12' });
    // printed across the page, made smaller to fit the width of the pages across, as many pages down as it takes
    // (since 1.26.1); at three quarters of full size at least (since 1.26.3), so the cases take 2 pages across
    // (columns of 320 characters) and the test cases 3 (383 characters, and the column of the names is on each page)
    expect(parts['xl/worksheets/sheet2.xml']).toContain('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews>');
    expect(parts['xl/worksheets/sheet2.xml']).toContain('<pageSetup orientation="landscape" fitToWidth="2" fitToHeight="0"/>');
    expect(parts['xl/worksheets/sheet3.xml']).toContain('<pageSetup orientation="landscape" fitToWidth="3" fitToHeight="0"/>');
    expect(parts['xl/worksheets/sheet4.xml']).not.toContain('<pageSetup');
    // Eight input columns. A case links to Status and a test skips the expected result to reach Check.
    const entry = parts['xl/worksheets/sheet2.xml'];
    const report = parts['xl/worksheets/sheet3.xml'];
    expect(entry).toContain(`<hyperlink ref="A1" location="'About'!A1"`);
    // the link of a row is a formula with a relative reference: it goes to the same row after a sort (a link of the
    // sheet keeps its target, and went to another row)
    expect(entry).toContain('<c r="A2" s="15" t="str"><f>HYPERLINK(&quot;#&quot;&amp;ADDRESS(ROW(J2),COLUMN(J2)),&quot;');
    expect(report).toContain('<c r="A7" s="15" t="str"><f>HYPERLINK(&quot;#&quot;&amp;ADDRESS(ROW(K7),COLUMN(K7)),&quot;');
    for (const sheet of [entry, report]) expect(sheet.match(/<hyperlink /g)).toHaveLength(1);
    expect(report).toContain('<mergeCell ref="B3:');
    expect(entry).toContain('<c r="B1" s="11"');
    expect(entry).toContain('<c r="J1" s="12"');
    expect(entry).toContain('<c r="K2" s="13"/>');
    for (let i = 1; i <= 5; i++) expect(parts[`xl/worksheets/sheet${i}.xml`]).toContain('showGridLines="0"');
    // the input cells of the test cases have the same help
    const tests = rules(parts['xl/worksheets/sheet3.xml']);
    expect(tests['Customer.level']).toEqual({ ...cases['Customer.level'], range: 'C7:C7' });
    expect(tests['Customer.score'].formula).toBe('AND(ISNUMBER(D7),D7>=0,D7<=100)');
    const about = parts['xl/worksheets/sheet4.xml'];
    expect(about).toContain(`location="'Cases'!A1"`);
    expect(about).toContain(`location="'Test cases'!A1"`);
    expect(about).toContain('<mergeCell ref="A1:B1"/>');
    expect(about).toContain('<t xml:space="preserve">The inputs</t>');
    expect(about).toContain(`<t xml:space="preserve">A date, such as 2026-12-11. ${long.trim()}</t>`);
    expect(report).toContain('<conditionalFormatting sqref="A2">');
    expect(report).toContain('1 of 1 test cases pass in Excel.');
    expect(lists).toContain('state="frozen"');
    expect(about).toContain('<t xml:space="preserve">Customer.the number of visits in the last twelve months</t>');
    // the =PY cells give the same results with the help in the cells
    const results = inExcel(join(dir, 'club.xlsx'));
    expect(Object.values(results['Test cases']).map((v) => (v as unknown[][])[0].slice(0, 3))).toEqual([['pass', 'decided', 'Ann Gold true 1']]);
    expect((Object.values(results.Cases)[0] as unknown[][])[0].slice(0, 2)).toEqual(['decided', 'Ann Gold true 1']);
  }, 120_000);

  it('reads cells as Excel gives them: a date, a number as a float, a list with ;, blank and #null, an input decision', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    writeFileSync(join(dir, 'price.dmn'), PRICE);
    writeFileSync(join(dir, 'price.tests.yaml'), PRICE_TESTS);
    const built = await buildExcelWorkbook({ dmnPath: join(dir, 'price.dmn') });
    expect(built.ok).toBe(true);
    const parts = unzip(readFileSync(join(dir, 'price.xlsx')));
    const results = inExcel(join(dir, 'price.xlsx'));
    // "Price service": the column Total is the input decision; the case with the facts only is not a row
    expect(parts['xl/worksheets/sheet2.xml']).toContain('<t xml:space="preserve">Total</t>');
    expect((results['Price service'].D2 as unknown[][])[0].slice(0, 3)).toEqual(['decided', 90, '']);
    expect(parts['xl/worksheets/sheet2.xml']).not.toContain('from the facts');
    // "Note service": a date as text and a list with the separator
    expect(parts['xl/worksheets/sheet3.xml']).toContain('<t xml:space="preserve">a;b</t>');
    expect((results['Note service'].D2 as unknown[][])[0].slice(0, 2)).toEqual(['decided', '2026-03-01 2']);
    // the sheet "Test cases": a part for each service; the case with the facts of the input decision is on the sheet
    // "Test cases inside", in the part of the decision "Price" inside the service (with its own inputs)
    const titles = (xml: string) => [...xml.matchAll(/<c r="A\d+" s="1" t="inlineStr"><is><t xml:space="preserve">([^<]+)<\/t>/g)].map((m) => m[1]);
    expect([...parts['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])).toEqual(['Python', 'Price service', 'Note service', 'Test cases', 'Test cases inside', 'About', 'Lists']);
    expect(titles(parts['xl/worksheets/sheet4.xml'])).toEqual(['Price service', 'Note service']);
    expect(parts['xl/worksheets/sheet4.xml']).not.toContain('not on a sheet');
    expect(parts['xl/worksheets/sheet5.xml']).toContain('<t xml:space="preserve">The test cases that expect only the results of a decision inside the service.');
    expect(Object.values(results['Test cases']).map((v) => (v as unknown[][])[0].slice(0, 3))).toEqual([['pass', 'decided', 90], ['pass', 'decided', '2026-03-01 2']]);
    // both parts have their message and reason in the same columns: the =PY cell fills the result cells it needs
    expect(Object.values(results['Test cases']).map((v) => (v as unknown[][])[0].length)).toEqual([5, 5]);
    expect(Object.values(results['Test cases inside']).map((v) => (v as unknown[][])[0].slice(0, 3))).toEqual([['pass', 'decided', 30]]);

    // the module of the workbook with the cells as pandas gives them: a datetime, a float, NaN, a blank row
    mkdirSync(join(dir, 'py'));
    const sheet = parts['xl/worksheets/sheet1.xml'];
    const lines: string[] = [];
    for (const m of sheet.matchAll(/<row r="(\d+)">(?:<c r="A\d+" s="2" t="inlineStr"><is><t xml:space="preserve">([^<]*)<\/t><\/is><\/c>)?<\/row>/g)) if (m[1] !== '1') lines[Number(m[1]) - 2] = (m[2] ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    writeFileSync(join(dir, 'py', 'book.py'), Array.from(lines, (l) => l ?? '').join('\n') + '\n');
    const program = `import datetime, json, book
rows = [
  book.assess([['Day', 'Tags']], [[datetime.datetime(2026, 3, 1), 'a; b ;c']], 'Note service'),
  book.assess([['Total', 'Tier']], [[200.0, 'Silver']], 'Price service'),
  book.assess([['Total', 'Tier']], [[float('nan'), None]], 'Price service'),
  book.assess([['Total', 'Tier']], [[50.0, None]], 'Price service'),
  book.assess([['Total', 'Tier']], [['#null', 'Gold']], 'Price service'),
  book.columns('Price service'),
  book.test([['Total', 'Tier']], [[100.0, 'Gold']], [['Price']], [[91.0]], 'Price service'),
  book.test([['Total', 'Tier']], [[100.0, 'Gold']], [['Price']], [[90.0]], 'Price service'),
  book.assess([['Total', 'Tier']], [['100.0000000000000000000000000000000001', 'Silver']], 'Price service'),
  book.assess([['Total', 'Tier']], [['1e6001', 'Silver']], 'Price service'),
  book.test([['Total', 'Tier']], [['100', 'Gold']], [['Price']], [['90']], 'Price service'),
  book.assess([['Total', 'Tier']], [['1e999999999999999999999', 'Silver']], 'Price service'),
  book.test([['Total', 'Tier']], [['100', 'Gold']], [['Price']], [['1e999999999999999998']], 'Price service'),
  [book._same({'a': 1, 'b': 2}, {'a': 1}), book._same(1100.2567, 1100.26), book._same('PT36H', 'P1DT12H'), book._same([1, 2], [1]), book._same('12:00:00+00:00', '12:00:00Z'), book._same(1100.2567, 1100.25)],
]
print(book.json_text(rows))`;
    const run = py(join(dir, 'py'), ['-c', program]);
    expect(run.code, run.err).toBe(0);
    const [note, silver, blank, missing, nul, columns, failed, passed, digits, huge, textPassed, giant, giantExpected, same] = JSON.parse(run.out);
    expect(note[0].slice(0, 2)).toEqual(['decided', '2026-03-01 3']);
    expect(silver[0].slice(0, 2)).toEqual(['decided', 200]);
    expect(blank).toEqual([['', '', '', '']]);
    expect(missing[0].slice(0, 3)).toEqual(['needs input', '', 'Give a value for: Tier.']);
    expect(nul[0][0]).toBe('decided');
    expect(columns).toEqual([['Status', 'Price', 'Message', 'Why']]);
    // a test case of the sheet "Test cases": the rule of dmn test (a structure by its expected fields, a number at
    // the precision of the expected number, a duration in another form)
    expect(failed[0].slice(0, 4)).toEqual(['fail', 'decided', 90, 'Price: expected 91, got 90.']);
    expect(passed[0].slice(0, 4)).toEqual(['pass', 'decided', 90, '']);
    // a number typed as text in an input cell is read as the engine reads a number in a text: 34 digits, and an error
    // beyond 1e6000
    expect(digits[0].slice(0, 2)).toEqual(['decided', 100]);
    expect(huge[0][0]).toBe('error');
    expect(textPassed[0].slice(0, 3)).toEqual(['pass', 'decided', 90]);
    // an exponent beyond the Decimal of Python: an error of the input, or a failed test, not a crash
    expect(giant[0][0]).toBe('error');
    expect(giantExpected[0].slice(0, 3)).toEqual(['fail', 'decided', 90]);
    expect(same).toEqual([true, true, true, false, true, false]);
  }, 120_000);
});
