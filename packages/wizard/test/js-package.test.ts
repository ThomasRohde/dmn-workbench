// The JavaScript package of `dmn build --target js` (since 1.20, issue 215): the build, the module in Node, a clean
// project that installs the package and type checks it with TypeScript, and the same results as the Workbench.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { runCli } from '../src/cli';
import { buildTarget } from '../src/compile';
import { createDecider, type DecideOptions, type DecisionOutcome, type TestCaseLike } from '../src/decision/decider';
import { JS_PACKAGE_FILES, buildJsPackage, loadRuntimeModule, tsType } from '../src/decision/js-package';
import { readTestCases, textHash } from '../src/decision/package';
import { WIZARD_VERSION } from '../src/version';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const psd2Dir = here('../../../examples/psd2-sca-exemptions/');
const NOW = '2026-12-11T10:00:00Z';

let runtimeJs = '';
beforeAll(async () => {
  runtimeJs = await loadRuntimeModule();
}, 60_000);

/** A folder with a copy of the PSD2 model and its test cases, and a service file with this text. */
function psd2Copy(serviceYaml?: string): { dir: string; dmn: string; tests: string } {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-js-'));
  const dmn = join(dir, 'psd2.dmn');
  const tests = join(dir, 'psd2.tests.yaml');
  copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.dmn'), dmn);
  copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.tests.yaml'), tests);
  if (serviceYaml !== undefined) writeFileSync(join(dir, 'psd2.service.yaml'), serviceYaml);
  return { dir, dmn, tests };
}

/** Runs an ES module with Node in the folder, as a program that imports the package does. Gives its JSON output. */
function node(dir: string, code: string): any {
  const file = join(dir, `run-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(file, code);
  const run = spawnSync(process.execPath, [file], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout);
  return JSON.parse(run.stdout);
}

/** The outcomes of `decide` of the package for each case, made in a Node process. */
function outcomesOf(dir: string, pkg: string, cases: { inputs: unknown; options: DecideOptions }[]): DecisionOutcome[] {
  writeFileSync(join(dir, 'cases.json'), JSON.stringify(cases));
  return node(dir, `import { readFileSync } from 'node:fs';
import { decideJson } from ${JSON.stringify(`./${pkg}/index.mjs`)};
const cases = JSON.parse(readFileSync('cases.json', 'utf8'));
console.log(JSON.stringify(cases.map((c) => decideJson(c.inputs, c.options))));`);
}

const cli = async (args: string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { code, out: out.join('\n'), err: err.join('\n') };
};

// A model with an import, a decision service with two results (one of the imported model), and a decision of the
// imported model that the caller gives (an input decision).
const OTHER = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="o" name="Other" namespace="urn:other">
  <itemDefinition name="tAmount"><typeRef>number</typeRef><allowedValues><text>&gt;= 0</text></allowedValues></itemDefinition>
  <inputData id="in_day" name="Day"><variable name="Day" typeRef="date"/></inputData>
  <decision id="d_base" name="Base"><variable name="Base" typeRef="tAmount"/></decision>
  <decision id="d_answer" name="Answer"><variable name="Answer" typeRef="tAmount"/><literalExpression><text>42</text></literalExpression></decision>
</definitions>`;
const MAIN = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Main" namespace="urn:main">
  <import name="other" namespace="urn:other" importType="https://www.omg.org/spec/DMN/20240513/MODEL/" locationURI="other.dmn"/>
  <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
    <informationRequirement><requiredInput href="urn:other#in_day"/></informationRequirement>
    <informationRequirement><requiredDecision href="urn:other#d_base"/></informationRequirement>
    <literalExpression><text>other.Day.year + other.Base</text></literalExpression></decision>
  <decisionService id="ds" name="Next"><variable name="Next"/>
    <outputDecision href="#d_out"/><outputDecision href="urn:other#d_answer"/><inputDecision href="urn:other#d_base"/><inputData href="urn:other#in_day"/></decisionService>
  <decisionService id="ds_ask" name="Ask"><variable name="Ask"/><outputDecision href="urn:other#d_answer"/></decisionService>
</definitions>`;

// A decision service whose input decision "Total" is a decision of the same model: the caller makes it first.
const PRICE = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="p" name="Pricing" namespace="urn:pricing">
  <itemDefinition name="tTier"><typeRef>string</typeRef><allowedValues><text>"Gold","Silver"</text></allowedValues></itemDefinition>
  <inputData id="in_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
  <inputData id="in_rate" name="Rate"><variable name="Rate" typeRef="number"/></inputData>
  <inputData id="in_tier" name="Tier"><variable name="Tier" typeRef="tTier"/></inputData>
  <decision id="d_total" name="Total"><variable name="Total" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_amount"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_rate"/></informationRequirement>
    <literalExpression><text>Amount * Rate</text></literalExpression></decision>
  <decision id="d_price" name="Price"><question>What price does the customer pay?</question><variable name="Price" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_total"/></informationRequirement>
    <informationRequirement><requiredInput href="#in_tier"/></informationRequirement>
    <literalExpression><text>if Tier = "Gold" then Total * 0.9 else Total</text></literalExpression></decision>
  <decisionService id="ds_price" name="Price service"><variable name="Price service"/>
    <outputDecision href="#d_price"/><inputDecision href="#d_total"/><inputData href="#in_tier"/></decisionService>
</definitions>`;

describe('the JavaScript package', () => {
  it('makes the decision service of PSD2 as the Workbench does, for every test case and an incomplete case', async () => {
    const { dir, dmn, tests } = psd2Copy();
    const built = await buildJsPackage({ dmnPath: dmn, outDir: join(dir, 'pkg'), service: 'SCA check', runtimeJs });
    expect(built.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(built).toMatchObject({ ok: true, name: 'psd2', version: '1.0.0', decisions: ['SCA check'], tests: { total: 139, passed: 139, failed: 0 } });
    expect(built.files?.map((f) => f.path).sort()).toEqual([...JS_PACKAGE_FILES].sort());

    const dmnXml = readFileSync(dmn, 'utf8');
    const cases: TestCaseLike[] = readTestCases(readFileSync(tests, 'utf8')).cases;
    expect(cases).toHaveLength(139);
    // the cases leave out the inputs that do not apply: they run as check runs them, with allowMissing
    const outcomes = outcomesOf(dir, 'pkg', cases.map((c) => ({ inputs: c.inputs, options: { explain: 'full', now: NOW, allowMissing: true } })));
    // the Workbench runs a decision service with the same decider (service-run.ts), and a decision with the engine
    const workbench = createDecider({ dmnXml, decisions: ['SCA check'] }).decider!;
    const eng = engine.createEngine(engine.parseDmn(dmnXml).model!);
    const results = workbench.info('SCA check')!.results.map((r) => r.name);
    let decided = 0;
    cases.forEach((c, i) => {
      expect(outcomes[i], c.name).toEqual(JSON.parse(JSON.stringify(workbench.decide(c.inputs, { explain: 'full', now: NOW, allowMissing: true }))));
      if (outcomes[i].status !== 'decided') return;
      decided++;
      const values = eng.evaluate(c.inputs, results).values;
      for (const r of results) expect(outcomes[i].result?.[r], `${c.name}: ${r}`).toEqual(values[r]);
    });
    expect(decided).toBe(139);

    // the cases of the model pass in the package; an input that is left out decides nothing and is named
    const checked = node(dir, `import { readFileSync } from 'node:fs';
import { check, decide, describe, identity, inputSchema, decisions, packageName, packageVersion } from './pkg/index.mjs';
const cases = JSON.parse(readFileSync('cases.json', 'utf8')).map((c, i) => ({ name: String(i), inputs: c.inputs, expect: {} }));
const first = JSON.parse(readFileSync('cases.json', 'utf8'))[0].inputs;
const { Request: _r, ...fewer } = first;
console.log(JSON.stringify({
  check: check(${JSON.stringify(cases)}, ${JSON.stringify(NOW)}),
  incomplete: decide(fewer, { explain: 'none' }),
  allowMissing: decide(fewer, { allowMissing: true, explain: 'none' }).status,
  identity, decisions, packageName, packageVersion,
  inputs: describe('SCA check').inputs.map((i) => i.name),
  schema: inputSchema().type,
  none: describe('Nope') === undefined,
}));`);
    expect(checked.check).toMatchObject({ total: 139, passed: 139, failed: 0 });
    expect(checked.incomplete).toMatchObject({ decision: 'SCA check', status: 'needs-input', needs: [{ name: 'Request', type: 'tRequest' }] });
    expect(checked.incomplete.result).toBeUndefined();
    expect(checked.allowMissing).toBe('decided');
    expect(checked.identity).toEqual({ model: { name: 'PSD2: exemptions from strong customer authentication', namespace: 'https://example.org/dmn/psd2-sca-exemptions', sha256: textHash(dmnXml) }, service: 'SCA check', engine: engine.ENGINE_VERSION, builtWith: WIZARD_VERSION });
    expect(checked).toMatchObject({ decisions: ['SCA check'], packageName: 'psd2', packageVersion: '1.0.0', inputs: ['Request', 'Since last SCA', 'Account view', 'Provider', 'Risk indicators found'], schema: 'object', none: true });

    // the examples run; the Node example shows a decision and an incomplete case
    const example = spawnSync(process.execPath, [join(dir, 'pkg', 'examples', 'node.mjs')], { encoding: 'utf8' });
    expect(example.status, example.stderr).toBe(0);
    expect(example.stdout).toMatch(/^decided \{/);
    expect(example.stdout).toContain("needs-input [ 'Request' ]");
    const page = readFileSync(join(dir, 'pkg', 'examples', 'browser.html'), 'utf8');
    expect(page).toContain("import { decideJson } from '../index.mjs';");
    expect(page).toContain('&quot;Request&quot;'.replace(/&quot;/g, '"'));

    // no Node and no network in the module: it runs in a browser
    for (const file of ['index.mjs', 'runtime.mjs']) {
      const text = readFileSync(join(dir, 'pkg', file), 'utf8');
      expect(text, file).not.toMatch(/\bnode:|\brequire\(|\bprocess\.|\bfetch\(|XMLHttpRequest|import\(/);
    }
  }, 120_000);

  it('makes a service with an import, an input decision of the imported model and two results', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-js-'));
    writeFileSync(join(dir, 'main.dmn'), MAIN);
    writeFileSync(join(dir, 'other.dmn'), OTHER);
    const built = await buildJsPackage({ dmnPath: join(dir, 'main.dmn'), runtimeJs });
    expect(built).toMatchObject({ ok: true, name: 'main', decisions: ['Next', 'Ask'], outDir: join(dir, 'main-js') });
    const cases: { inputs: Record<string, unknown>; options: DecideOptions }[] = [
      { inputs: { 'other.Day': '2026-12-09', 'other.Base': 1 }, options: { decision: 'Next' } },
      { inputs: { 'other.Day': '2026-12-09', 'other.Base': null }, options: { decision: 'Next' } },
      { inputs: { 'other.Day': '2026-12-09' }, options: { decision: 'Next' } },
      { inputs: {}, options: { decision: 'Ask', explain: 'full' } },
      { inputs: { 'other.Day': '2026-12-09', 'other.Base': 1 }, options: {} },
    ];
    const outcomes = outcomesOf(dir, 'main-js', cases);
    const workbench = createDecider({ dmnXml: MAIN, imports: [OTHER] }).decider!;
    cases.forEach((c, i) => expect(outcomes[i]).toEqual(JSON.parse(JSON.stringify(workbench.decide(c.inputs, c.options)))));
    expect(outcomes[0]).toMatchObject({ status: 'decided', result: { Out: 2027, 'other.Answer': 42 } });
    expect(outcomes[1]).toMatchObject({ status: 'decided', result: { Out: null, 'other.Answer': 42 } });
    expect(outcomes[2]).toMatchObject({ status: 'needs-input', needs: [{ name: 'other.Base' }] });
    expect(outcomes[3]).toMatchObject({ status: 'decided', result: { 'other.Answer': 42 } });
    // two decisions: the caller must name one
    expect(outcomes[4].status).toBe('error');

    const index = readFileSync(join(dir, 'main-js', 'index.mjs'), 'utf8');
    expect(index).toContain(`"imports": [\n      {\n        "name": "Other",\n        "namespace": "urn:other",\n        "sha256": "${textHash(OTHER)}"`);
    const types = readFileSync(join(dir, 'main-js', 'index.d.mts'), 'utf8');
    expect(types).toContain('export type DecisionName = "Next" | "Ask";');
    expect(types).toContain('  "other.Base"?: number | null;');
    expect(types).toMatch(/export interface NextResult \{\n(?:.*\n)*? {2}"Out": number \| null;\n(?:.*\n)*? {2}"other\.Answer": number \| null;\n\}/);
    expect(types).toContain('export declare function decide<D extends DecisionName = DecisionName>(inputs: Inputs[D], options?: DecideOptions<D>): Outcome<Results[D]>;');
  }, 60_000);

  it('says how to make an input decision, and its example makes it from a test case', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-js-'));
    writeFileSync(join(dir, 'price.dmn'), PRICE);
    writeFileSync(join(dir, 'price.tests.yaml'), 'cases:\n  - name: Gold\n    inputs: { Amount: 100, Rate: 2, Tier: Gold }\n    expect: { Price: 180 }\n');
    const built = await buildJsPackage({ dmnPath: join(dir, 'price.dmn'), runtimeJs });
    expect(built).toMatchObject({ ok: true, decisions: ['Price service'], tests: { total: 1, passed: 1 } });
    const out = node(dir, `import { decide, decideJson, describe } from './price-js/index.mjs';
const total = decideJson({ Amount: 100, Rate: 2 }, { decision: 'Total', explain: 'none' });
console.log(JSON.stringify({ total, price: decide({ Total: total.result.Total, Tier: 'Gold' }, { explain: 'none' }), info: describe('Price service').inputs }));`);
    expect(out.total).toMatchObject({ status: 'decided', result: { Total: 200 } });
    expect(out.price).toMatchObject({ status: 'decided', result: { Price: 180 } });
    expect(out.info.find((i: { name: string }) => i.name === 'Total')).toMatchObject({ fromDecision: { name: 'Total', inputs: ['Amount', 'Rate'] } });
    const types = readFileSync(join(dir, 'price-js', 'index.d.mts'), 'utf8');
    expect(types).toContain('An input decision: give the result of the decision "Total". Make it first with decideJson(inputs, { decision: "Total" }), from "Amount", "Rate".');
    expect(types).toContain('  "Tier"?: "Gold" | "Silver" | null;');
    expect(types).toContain('What price does the customer pay?');
    // the example has the value of the input decision, made from the inputs of the test case
    expect(readFileSync(join(dir, 'price-js', 'examples', 'node.mjs'), 'utf8')).toContain('const inputs = {\n  "Tier": "Gold",\n  "Total": 200\n};');
    const example = spawnSync(process.execPath, [join(dir, 'price-js', 'examples', 'node.mjs')], { encoding: 'utf8' });
    expect(example.stdout).toContain('decided { Price: 180 }');
  }, 60_000);

  it('builds a model with types named "constructor" and "toString", and the tests pass (1.23.1, found by Spot)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-js-'));
    writeFileSync(join(dir, 'odd.dmn'), `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="odd" name="Odd" namespace="urn:odd">
  <itemDefinition id="t1" name="constructor"><itemComponent id="t1a" name="a"><typeRef>number</typeRef></itemComponent></itemDefinition>
  <itemDefinition id="t2" name="toString"><typeRef>string</typeRef></itemDefinition>
  <inputData id="c" name="C"><variable name="C" typeRef="constructor"/></inputData>
  <inputData id="s" name="S"><variable name="S" typeRef="toString"/></inputData>
  <decision id="d" name="Out">
    <variable name="Out" typeRef="toString"/>
    <informationRequirement><requiredInput href="#c"/></informationRequirement>
    <informationRequirement><requiredInput href="#s"/></informationRequirement>
    <literalExpression><text>S + string(C.a)</text></literalExpression>
  </decision>
</definitions>`);
    writeFileSync(join(dir, 'odd.tests.yaml'), 'cases:\n  - name: One\n    inputs: { C: { a: 2 }, S: x }\n    expect: { Out: x2 }\n');
    const built = await buildJsPackage({ dmnPath: join(dir, 'odd.dmn'), runtimeJs });
    expect(built).toMatchObject({ ok: true, decisions: ['Out'], tests: { total: 1, passed: 1 } });
    const types = readFileSync(join(dir, 'odd-js', 'index.d.mts'), 'utf8');
    expect(types).toMatch(/"C"\?: \{\n\s+"a": number \| null;\n\s+\} \| null;/);
    expect(types).toContain('"S"?: string | null;');
  }, 60_000);

  it('installs in a clean project, and TypeScript checks the inputs, the results and the decision names', async () => {
    const { dir, dmn } = psd2Copy('version: 2.1.0\ntargets:\n  js: { name: "@team/psd2-sca", description: The SCA check of PSD2 }\n');
    const built = await buildJsPackage({ dmnPath: dmn, outDir: join(dir, 'pkg'), service: 'SCA check', tests: false, runtimeJs });
    expect(built).toMatchObject({ ok: true, name: '@team/psd2-sca', version: '2.1.0' });
    const shell = process.platform === 'win32';
    const packed = spawnSync('npm', ['pack', '--silent', '--pack-destination', dir], { cwd: join(dir, 'pkg'), encoding: 'utf8', shell });
    expect(packed.status, packed.stderr).toBe(0);
    const tgz = join(dir, packed.stdout.trim().split('\n').pop()!);
    const app = join(dir, 'app');
    mkdirSync(app);
    writeFileSync(join(app, 'package.json'), '{ "name": "app", "private": true, "type": "module" }\n');
    const installed = spawnSync('npm', ['install', tgz, '--offline', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: app, encoding: 'utf8', shell });
    expect(installed.status, installed.stderr).toBe(0);
    expect(existsSync(join(app, 'node_modules', '@team', 'psd2-sca', 'runtime.mjs'))).toBe(true);
    expect(existsSync(join(app, 'node_modules', '@team', 'psd2-sca', 'psd2.service.yaml'))).toBe(false);

    writeFileSync(join(app, 'main.mts'), `import { decide, decideJson, describe, identity, packageVersion, type Outcome, type SCACheckInputs, type SCACheckResult } from '@team/psd2-sca';
const inputs: SCACheckInputs = {
  Request: { action: 'View account information', channel: null, instrument: null, amount: null, series: null, 'fare payment': null, 'payee is a trusted beneficiary': null, 'payer is the payee': null, 'accounts at one provider': null, 'dedicated corporate process': null, 'authorities are satisfied': null },
  'Since last SCA': null,
  'Account view': { access: 'Direct', 'limited scope': true, 'sensitive payment data': false, 'first access': false, 'days since last SCA': 10, 'fraud reasons': false },
  Provider: { 'complies with Article 2': true, 'monitors fraud data': true, 'fraud rate': 0.01, 'risk analysis exemption ceased': false },
  'Risk indicators found': [],
};
const out: Outcome<SCACheckResult> = decide(inputs, { now: '2026-12-11T10:00:00Z' });
const sca: 'Required' | 'Not required' | 'Must not be applied' | null | undefined = out.result?.['Strong customer authentication'];
// @ts-expect-error a value that the model does not allow
decide({ Request: { ...inputs.Request!, action: 'Pay' } });
// @ts-expect-error a decision that the package does not make
decide(inputs, { decision: 'Nope' });
// @ts-expect-error an input of the wrong type
decide({ 'Risk indicators found': 'none' });
// @ts-expect-error a result that the decision does not give
out.result?.['Total'];
const loose = decideJson({ Request: 1 }, { decision: 'SCA check', explain: 'none' });
console.log(JSON.stringify({ status: out.status, sca, why: out.why?.length, loose: loose.status, inputs: describe('SCA check')?.inputs.length, version: identity.model.version, packageVersion }));
`);
    const tsc = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
    for (const [module, resolution] of [['node16', 'node16'], ['esnext', 'bundler']]) {
      writeFileSync(join(app, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, module, moduleResolution: resolution, target: 'es2022', outDir: 'out', skipLibCheck: false, types: [] }, files: ['main.mts'] }));
      const compiled = spawnSync(process.execPath, [tsc, '-p', '.'], { cwd: app, encoding: 'utf8' });
      expect(compiled.status, `${resolution}: ${compiled.stdout}`).toBe(0);
    }
    const ran = spawnSync(process.execPath, [join(app, 'out', 'main.mjs')], { cwd: app, encoding: 'utf8' });
    expect(ran.status, ran.stderr).toBe(0);
    expect(JSON.parse(ran.stdout)).toEqual({ status: 'decided', sca: 'Not required', why: 3, loose: 'needs-input', inputs: 5, version: '2.1.0', packageVersion: '2.1.0' });
  }, 120_000);

  it('keeps what the owner wrote in the folder, and gives the same bytes again', async () => {
    const { dir, dmn } = psd2Copy();
    const outDir = join(dir, 'pkg');
    const first = await buildJsPackage({ dmnPath: dmn, outDir, service: 'SCA check', tests: false, runtimeJs });
    expect(first.ok).toBe(true);
    const index = readFileSync(join(outDir, 'index.mjs'), 'utf8');
    const pkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
    expect(pkg).toEqual({
      name: 'psd2',
      version: '1.0.0',
      description: 'A worked example for DMN Workbench.',
      type: 'module',
      main: './index.mjs',
      types: './index.d.mts',
      exports: { '.': { types: './index.d.mts', default: './index.mjs' }, './package.json': './package.json' },
      files: ['index.mjs', 'index.d.mts', 'runtime.mjs', 'README.md', 'examples/'],
      sideEffects: false,
    });
    writeFileSync(join(outDir, 'package.json'), JSON.stringify({ ...pkg, version: '3.0.0', description: 'Mine', repository: 'github:team/psd2', publishConfig: { access: 'public' }, main: 'old.js' }));
    writeFileSync(join(outDir, 'README.md'), '# Our package\n');
    const again = await buildJsPackage({ dmnPath: dmn, outDir, service: 'SCA check', tests: false, runtimeJs });
    expect(again).toMatchObject({ ok: true, version: '3.0.0', problems: [{ severity: 'warning', path: 'README.md' }] });
    expect(readFileSync(join(outDir, 'README.md'), 'utf8')).toBe('# Our package\n');
    expect(JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'))).toMatchObject({ version: '3.0.0', description: 'Mine', repository: 'github:team/psd2', publishConfig: { access: 'public' }, main: './index.mjs' });
    // the version of the package is in the module: only that line changed
    expect(readFileSync(join(outDir, 'index.mjs'), 'utf8')).toBe(index.replace(/1\.0\.0/g, '3.0.0'));
    // a given version and description win over the file
    const given = await buildJsPackage({ dmnPath: dmn, outDir, service: 'SCA check', tests: false, version: '3.1.0', description: 'New', runtimeJs });
    expect(JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'))).toMatchObject({ version: '3.1.0', description: 'New' });
    expect(given.ok).toBe(true);
  }, 60_000);

  it('stops for a wrong name, version or folder', async () => {
    const { dir, dmn } = psd2Copy();
    const bad = await buildJsPackage({ dmnPath: dmn, name: 'Price Check', tests: false, runtimeJs });
    expect(bad).toMatchObject({ ok: false, problems: [{ path: 'name', message: expect.stringContaining('is not a valid npm package name') }] });
    expect((await buildJsPackage({ dmnPath: dmn, version: '1.0', tests: false, runtimeJs })).problems[0].path).toBe('version');
    writeFileSync(join(dir, 'file'), 'x');
    expect((await buildJsPackage({ dmnPath: dmn, outDir: join(dir, 'file'), tests: false, runtimeJs })).problems[0].path).toBe('out');
    const { dmn: withFile } = psd2Copy('targets:\n  js: { name: "Bad Name" }\n');
    expect((await buildJsPackage({ dmnPath: withFile, tests: false, runtimeJs })).problems[0]).toMatchObject({ path: 'service.yaml/targets.js.name', message: expect.stringContaining('"targets.js.name"') });
    mkdirSync(join(dir, 'broken'));
    writeFileSync(join(dir, 'broken', 'package.json'), '{ not json');
    expect((await buildJsPackage({ dmnPath: dmn, outDir: join(dir, 'broken'), tests: false, runtimeJs })).problems[0].path).toBe('package.json');
  }, 60_000);
});

describe('the command and the API for --target js', () => {
  it('builds with "dmn build --target js" and with buildTarget', async () => {
    const { dir, dmn } = psd2Copy('service: SCA check\n');
    const json = await cli(['build', dmn, '--target', 'js', '--no-tests', '--json']);
    expect(json.code, json.err).toBe(0);
    expect(JSON.parse(json.out)).toMatchObject({ ok: true, target: 'js', name: 'psd2', packageVersion: '1.0.0', decisions: ['SCA check'], outDir: join(dir, 'psd2-js') });
    const text = await cli(['build', dmn, '--target', 'js', '--no-tests', '--out', join(dir, 'other')]);
    expect(text.out).toContain(`Wrote the JavaScript package psd2 1.0.0 in ${join(dir, 'other')} (7 files, no test cases: --no-tests).`);
    expect(text.out).toContain('It makes: "SCA check". Try it: node ');
    expect((await cli(['build', dmn, '--target', 'js', '--sidecar', 'x.yaml'])).err).toContain('--sidecar is not for --target js: the package has no wizard.');
    expect((await cli(['build', dmn, '--target', 'js', '--name', 'Bad Name', '--no-tests'])).code).toBe(2);
    expect((await cli(['check', dmn, '--target', 'js'])).code).toBe(2);
    const api = await buildTarget({ target: 'js', dmnPath: dmn, outDir: join(dir, 'api'), tests: false, runtimeJs });
    expect(api).toMatchObject({ target: 'js', ok: true, decisions: ['SCA check'] });
  }, 60_000);

  it('writes TypeScript types from the JSON Schema of the types of the model', () => {
    expect(tsType({ enum: ['A', 'B'] })).toBe('"A" | "B"');
    expect(tsType({ type: 'array', items: { type: 'integer' } })).toBe('Array<number | null>');
    expect(tsType({ type: 'array', items: {} })).toBe('Array<unknown>');
    expect(tsType({ type: 'object' })).toBe('Record<string, unknown>');
    expect(tsType({})).toBe('unknown');
    expect(tsType({ type: 'object', properties: { a: { type: 'string', format: 'date' }, 'b c': { type: 'boolean' } }, required: ['a'] })).toBe('{\n  /** A date as text, for example "2026-12-11". */\n  "a": string | null;\n  "b c"?: boolean | null;\n}');
  });
});
