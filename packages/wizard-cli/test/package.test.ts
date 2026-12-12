/**
 * The npm package "@trohde/dmn" as a user gets it: the files that `npm pack` takes, the public interface of
 * index.d.ts, and the command. Build first (npm run build): the test uses the built files.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type * as Api from '../index.js';
import type * as Runtime from '../runtime.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const examples = resolve(root, '../wizard/examples');
const pack = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const api = (await import(pathToFileURL(resolve(root, pack.exports['.'].default)).href)) as typeof Api;
const runtime = (await import(pathToFileURL(resolve(root, pack.exports['./runtime'].default)).href)) as typeof Runtime;
const cli = (...args: string[]) => spawnSync(process.execPath, [resolve(root, pack.bin.dmn), ...args], { encoding: 'utf8' });
const dataOf = (html: string) => JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]);

describe('the npm package @trohde/dmn', () => {
  it('packs the compiler, the command, the scripts, the types, the readme, the change log and the licence, and nothing else', () => {
    const [packed] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' }));
    expect(packed.files.map((f: { path: string }) => f.path).sort()).toEqual(['CHANGELOG.md', 'LICENSE', 'README.md', 'dist/assets.json', 'dist/batch.mjs', 'dist/cli.mjs', 'dist/compile.mjs', 'dist/decide.mjs', 'dist/python-runtime.py', 'dist/runtime.mjs', 'index.d.ts', 'package.json', 'runtime.d.ts']);
    expect(pack.dependencies).toBeUndefined();
    expect(pack.private).toBeUndefined();
  });

  it('has its own version in every built file, and a part of the change log for it (since 1.26.2)', () => {
    // the version of DMN Workbench: the package has its own since 1.26.2
    const workbench = JSON.parse(readFileSync(resolve(root, '../../package.json'), 'utf8')).version;
    const assets = JSON.parse(readFileSync(resolve(root, 'dist/assets.json'), 'utf8'));
    // the engine and the wizard of each built wizard (engineVersion and workbenchVersion of the Submit message)
    for (const script of [assets.engineIife, assets.runtimeJs]) expect(script).toContain(JSON.stringify(pack.version));
    for (const file of ['dist/compile.mjs', 'dist/cli.mjs', 'dist/decide.mjs', 'dist/runtime.mjs', 'dist/batch.mjs']) {
      const text = readFileSync(resolve(root, file), 'utf8');
      expect(text, file).toContain(JSON.stringify(pack.version));
      if (workbench !== pack.version) expect(text, file).not.toContain(JSON.stringify(workbench));
    }
    if (workbench !== pack.version) expect(JSON.stringify(assets)).not.toContain(JSON.stringify(JSON.stringify(workbench)).slice(1, -1));
    expect(readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8')).toContain(`\n## [${pack.version}] - `);
  });

  it('has the public interface of index.d.ts, with the version of the package', async () => {
    expect(api.COMPILER_API_VERSION).toBe(1);
    expect(api.WIZARD_VERSION).toBe(pack.version);
    const input: Api.CompileInput = { sidecarPath: join(examples, 'loan-pre-approval.wizard.yaml'), builtAt: 'none', scripts: 'external', scriptBaseUrl: '__SCRIPT_BASE__', sidecarOverrides: { export: { explicitActions: ['submit'], submit: { targetOrigin: 'https://example.sharepoint.com' } } } };
    const result: Api.CompileResult = await api.compileWizard(input);
    expect(result).toMatchObject({ ok: true, mode: 'form', problems: [] });
    expect(result.bytes).toBe(Buffer.byteLength(result.html!, 'utf8'));
    expect(result.scripts!.map((f) => [f.role, f.url])).toEqual([['engine', `__SCRIPT_BASE__/${result.scripts![0].name}`], ['runtime', `__SCRIPT_BASE__/${result.scripts![1].name}`]]);
    expect(dataOf(result.html!).sidecar.export.submit.targetOrigin).toBe('https://example.sharepoint.com');
    const bad = await api.compileWizard({ sidecarText: 'schemaVersion: 1\n' });
    expect(bad.ok).toBe(false);
    expect(api.formatProblems(bad.problems, 'x.yaml')).toMatch(/^x\.yaml.*error.*model\.file/);
  });

  it('lists its targets and builds by target name, in the API and in the command (since 1.19)', async () => {
    const targets: Api.TargetDescription[] = api.listTargets();
    expect(targets.map((t) => t.name)).toEqual(['standard', 'confluence', 'apm', 'js', 'batch', 'python', 'excel']);
    const listed = cli('targets', '--json');
    expect(listed.status, listed.stderr).toBe(0);
    expect(JSON.parse(listed.stdout)).toMatchObject({ ok: true, apiVersion: 1, version: pack.version, targets: targets.map((t) => ({ name: t.name })) });
    const built: Api.BuildTargetResult = await api.buildTarget({ target: 'standard', dmnPath: join(examples, 'loan-pre-approval.dmn'), builtAt: 'none' });
    expect(built).toMatchObject({ ok: true, target: 'standard' });
    const wrong = await api.buildTarget({ target: 'word' as Api.BuildTargetInput['target'], dmnPath: join(examples, 'loan-pre-approval.dmn') });
    expect(wrong.ok).toBe(false);
  });

  it('builds a batch runner that runs from the package files alone (since 1.21)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-batch-'));
    const built: Api.BatchPackageResult = await api.buildBatchPackage({ dmnPath: join(examples, 'fleet-insurance.dmn'), outDir: dir });
    expect(built.ok, JSON.stringify(built.problems)).toBe(true);
    const run = spawnSync(process.execPath, [join(dir, 'batch.mjs'), 'run', join(dir, 'examples', 'cases.jsonl'), '--decision', built.decisions![0], '--now', '2026-12-11T10:00:00Z', '--format', 'json'], { encoding: 'utf8' });
    expect([0, 1], run.stderr).toContain(run.status);
    const result = JSON.parse(run.stdout);
    expect(result).toMatchObject({ type: 'dmn-batch-result', identity: { builtWith: pack.version } });
    expect(result.counts.total).toBeGreaterThan(0);
  });

  it('builds a Python module and an Excel workbook from the package files alone (since 1.22)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
    const module: Api.PythonPackageResult = await api.buildPythonPackage({ dmnPath: join(examples, 'fleet-insurance.dmn'), outDir: join(dir, 'py') });
    expect(module.ok, JSON.stringify(module.problems)).toBe(true);
    expect(module.files?.map((f) => f.path)).toContain('fleet_insurance.py');
    const book: Api.ExcelWorkbookResult = await api.buildExcelWorkbook({ dmnPath: join(examples, 'fleet-insurance.dmn'), outFile: join(dir, 'fleet.xlsx') });
    expect(book.ok, JSON.stringify(book.problems)).toBe(true);
    expect(book.files).toEqual([{ path: 'fleet.xlsx', bytes: expect.any(Number) }]);
  });

  it('has the public runtime of runtime.d.ts: createDecider, with no Node (since 1.19)', () => {
    expect(runtime.VERSION).toBe(pack.version);
    expect(readFileSync(resolve(root, pack.exports['./runtime'].default), 'utf8')).not.toMatch(/from\s*["']node:/);
    const made = runtime.createDecider({ dmnXml: readFileSync(join(examples, 'loan-pre-approval.dmn'), 'utf8') });
    expect(made.problems).toEqual([]);
    const decider: Runtime.Decider = made.decider!;
    const name = decider.decisions[0].name;
    const asked: Runtime.DecisionOutcome = decider.decide({}, { decision: name });
    expect(asked.status).toBe('needs-input');
    expect(asked.needs?.length).toBeGreaterThan(0);
    expect(decider.check([{ name: 'empty', inputs: {}, expect: {} }])).toMatchObject({ total: 1, skipped: 1 });
  });

  it('the command builds from a DMN file with its sidecar, and the same files give the same bytes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-cli-'));
    for (const name of ['loan-pre-approval.dmn', 'loan-pre-approval.wizard.yaml']) {
      copyFileSync(join(examples, name), join(dir, name));
      utimesSync(join(dir, name), new Date('2026-11-02T09:30:00Z'), new Date('2026-11-02T09:30:00Z'));
    }
    const first = cli('build', join(dir, 'loan-pre-approval.dmn'));
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toMatch(/Wrote .*loan-pre-approval\.wizard\.html \(\d+ KB, form wizard, with the sidecar loan-pre-approval\.wizard\.yaml\)/);
    const html = readFileSync(join(dir, 'loan-pre-approval.wizard.html'), 'utf8');
    // since 1.19 the SHA-256 of the model text (LF line ends), as in the record of an APM package
    const modelSha256 = createHash('sha256').update(readFileSync(join(dir, 'loan-pre-approval.dmn'), 'utf8').replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
    expect(dataOf(html).meta).toEqual({ modelFile: 'loan-pre-approval.dmn', sidecarFile: 'loan-pre-approval.wizard.yaml', builtAt: '2026-11-02T09:30:00.000Z', modelSha256 });
    expect(dataOf(html).sidecar.presentation.title).toBeTruthy();
    expect(cli('build', join(dir, 'loan-pre-approval.dmn'), '--out', join(dir, 'again.html')).status).toBe(0);
    expect(readFileSync(join(dir, 'again.html'), 'utf8')).toBe(html);
    // without the sidecar, and as JSON for a script
    const bare = cli('build', join(dir, 'loan-pre-approval.dmn'), '--no-sidecar', '--out', join(dir, 'bare.html'), '--scripts', 'external', '--json');
    const answer = JSON.parse(bare.stdout);
    expect(answer).toMatchObject({ ok: true, apiVersion: 1, version: pack.version, mode: 'form', outPath: join(dir, 'bare.html'), scripts: [{ role: 'engine' }, { role: 'runtime' }] });
    expect(dataOf(readFileSync(join(dir, 'bare.html'), 'utf8')).sidecar).toBeNull();
    expect(readFileSync(answer.scripts[0].path, 'utf8').length).toBeGreaterThan(1000);
  });

  it('the command builds an APM package whose script decides, and runs the test cases', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-cli-apm-'));
    const built = cli('build', join(examples, 'fleet-insurance.dmn'), '--target', 'apm', '--out', join(dir, 'pkg'));
    expect(built.status, built.stderr).toBe(0);
    expect(built.stdout).toMatch(/Wrote the APM package fleet-insurance 1\.0\.0 .*3 of 3 test cases pass/);
    const decide = join(dir, 'pkg', '.apm', 'skills', 'fleet-insurance', 'scripts', 'decide.mjs');
    const check = spawnSync(process.execPath, [decide, 'check'], { encoding: 'utf8' });
    expect([check.status, JSON.parse(check.stdout).passed]).toEqual([0, 3]);
    const version = spawnSync(process.execPath, [decide, '--version'], { encoding: 'utf8' });
    expect(version.stdout).toMatch(new RegExp(`built with @trohde/dmn ${pack.version.replace(/\./g, '\\.')}, engine `));
    const result: Api.DecisionPackageResult = await api.buildDecisionPackage({ dmnPath: join(examples, 'loan-pre-approval.dmn'), outDir: join(dir, 'loan'), tests: false });
    expect(result).toMatchObject({ ok: true, name: 'loan-pre-approval', decisions: ['Pre-approval'] });
    const tested: Api.ModelTestResult = api.testModel({ dmnPath: join(examples, 'loan-pre-approval.dmn') });
    expect(tested.outcome).toMatchObject({ total: 8, passed: 7, failed: 1 });
    expect(api.junitReport(tested, 'loan.dmn')).toMatch(/<testsuites name="dmn test" tests="8" failures="1"/);
    const report = cli('test', join(examples, 'fleet-insurance.dmn'), '--reporter', 'junit');
    expect([report.status, report.stdout]).toEqual([0, expect.stringMatching(/^<\?xml/)]);
  });

  it('the command checks, says its version, and ends with 1 for an error in the files and 2 for a wrong command line', () => {
    expect(pack.name).toBe('@trohde/dmn');
    // one command: the old name dmn-wizard is gone since 1.26 (Thomas is its only user)
    expect(pack.bin).toEqual({ dmn: 'dist/cli.mjs' });
    expect(cli('--version').stdout.trim()).toBe(`dmn ${pack.version} (compiler API 1)`);
    expect(cli('--help').stdout).toMatch(/build <model\.dmn> +Build a wizard/);
    expect(cli('build', '--help').stdout).toMatch(/^Usage: dmn build <model\.dmn \| sidecar\.yaml>/);
    expect(cli('help', 'tests').stdout).toMatch(/^The test file: <name>\.tests\.yaml/);
    const ok = cli('check', join(examples, 'example-report-delivery.wizard.yaml'));
    expect([ok.status, ok.stdout.trim()]).toEqual([0, 'OK: example-report-delivery.wizard.yaml is a valid guided wizard (the model chooses each question).']);
    const bad = cli('check', join(examples, 'loan-pre-approval.dmn'), '--overrides', '{"export":{"explicitActions":["submit"]}}');
    expect(bad.status).toBe(1);
    expect(bad.stderr).toMatch(/error\s+export\.submit: .*\n\nNot valid: 1 error\./);
    for (const args of [[], ['make', 'x.dmn'], ['build'], ['build', join(examples, 'loan-pre-approval.dmn'), '--out', '--json'], ['build', join(examples, 'loan-pre-approval.dmn'), '--out'], ['check', join(examples, 'loan-pre-approval.dmn'), '--overrides', '-o'], ['build', join(examples, 'none.dmn')], ['build', join(examples, 'loan-pre-approval.dmn'), '--colour'], ['build', join(examples, 'loan-pre-approval.dmn'), '--script-base', 'https://a.example/'], ['check', join(examples, 'loan-pre-approval.dmn'), '--out', 'x.html']]) {
      const r = cli(...args);
      expect(r.status, args.join(' ')).toBe(2);
      // one line that says what is wrong, and where the help is (with no command: the overview)
      expect(r.stderr).toMatch(args.length ? /^[^\n]+\nRun "dmn help( [a-z]+)?" for the [a-z" ]+\.\n$/ : /^Give a command\.\n\ndmn makes a DMN decision model/);
    }
  });
});
