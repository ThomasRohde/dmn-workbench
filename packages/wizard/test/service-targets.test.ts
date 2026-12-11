// The groundwork of issue 212 (since 1.19): the service file <name>.service.yaml, --service, the identity of an
// artifact, `dmn targets`, `listTargets` and `buildTarget`.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { buildTarget, compileWizard } from '../src/compile';
import { buildDecisionPackage, loadDecisionScript, textHash } from '../src/decision/package';
import { identityOf } from '../src/decision/identity';
import { parseServiceFile, serviceFileText } from '../src/decision/service-file';
import { listTargets, TARGETS } from '../src/targets';
import { testModel } from '../src/decision/test-run';
import { WIZARD_VERSION } from '../src/version';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const psd2Dir = here('../../../examples/psd2-sca-exemptions/');
const loanPath = here('../examples/loan-pre-approval.dmn');

let decideJs = '';
beforeAll(async () => {
  decideJs = await loadDecisionScript();
}, 60_000);

/** A folder with a copy of the PSD2 model and its test cases, and a service file with this text. */
function psd2Copy(serviceYaml?: string): { dir: string; dmn: string } {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-service-'));
  const dmn = join(dir, 'psd2.dmn');
  copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.dmn'), dmn);
  copyFileSync(join(psd2Dir, 'psd2-sca-exemptions.tests.yaml'), join(dir, 'psd2.tests.yaml'));
  if (serviceYaml !== undefined) writeFileSync(join(dir, 'psd2.service.yaml'), serviceYaml);
  return { dir, dmn };
}

const cli = async (args: string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, { out: (t) => out.push(t), err: (t) => err.push(t) });
  return { code, out: out.join('\n'), err: err.join('\n') };
};

describe('the service file', () => {
  it('reads the service, the version and the settings of a target; a wrong form is an error, an unknown key a warning', () => {
    const ok = parseServiceFile('service: SCA check\nversion: 2.3.0\ntargets:\n  apm: { name: psd2-sca, description: The SCA check }\n', 'x.service.yaml');
    expect(ok.problems).toEqual([]);
    expect(ok.file).toEqual({ path: 'x.service.yaml', service: 'SCA check', version: '2.3.0', targets: { apm: { name: 'psd2-sca', description: 'The SCA check' } } });
    expect(parseServiceFile('', 'x').file).toEqual({ path: 'x' });
    const number = parseServiceFile('version: 1.0\n', 'x');
    expect(number.file).toBeUndefined();
    expect(number.problems[0]).toMatchObject({ severity: 'error', path: 'service.yaml/version' });
    expect(number.problems[0].message).toContain('in quotes');
    expect(parseServiceFile('- a\n', 'x').problems[0].message).toBe('x: must be a YAML map with "service", "version" and "targets".');
    expect(parseServiceFile('service: [a]\n', 'x').problems[0].path).toBe('service.yaml/service');
    const unknown = parseServiceFile('servce: SCA check\ntargets:\n  excel: { sheet: A }\n  apm: { nam: x }\n', 'x');
    expect(unknown.file).toEqual({ path: 'x', targets: { apm: {} } });
    expect(unknown.problems.map((p) => [p.severity, p.path])).toEqual([['warning', 'service.yaml/servce'], ['warning', 'service.yaml/targets.excel'], ['warning', 'service.yaml/targets.apm.nam']]);
  });

  it('is written with the values, and keeps the comments and the other keys of the text that is there', () => {
    const fresh = serviceFileText({ service: 'SCA check', version: '1.0.0' });
    expect(fresh).toMatch(/^# What a build exports/);
    expect(parseServiceFile(fresh, 'x').file).toEqual({ path: 'x', service: 'SCA check', version: '1.0.0' });
    const kept = serviceFileText({ service: 'Other', version: undefined }, '# mine\nservice: SCA check # the export\nversion: 1.0.0\ntargets:\n  apm: { name: a }\n');
    expect(kept).toContain('# mine');
    expect(kept).toContain('service: Other');
    expect(kept).not.toContain('version');
    expect(parseServiceFile(kept, 'x').file?.targets).toEqual({ apm: { name: 'a' } });
  });
});

describe('a build with a service file', () => {
  it('offers the service of the file, with its version and the name of the target, and the record has the identity', async () => {
    const { dir, dmn } = psd2Copy('service: SCA check\nversion: 2.3.0\ntargets:\n  apm: { name: psd2-sca }\n');
    const out = join(dir, 'pkg');
    const result = await buildDecisionPackage({ dmnPath: dmn, outDir: out, decideJs });
    expect(result.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(result).toMatchObject({ ok: true, name: 'psd2-sca', version: '2.3.0', decisions: ['SCA check'] });
    expect(readFileSync(join(out, 'apm.yml'), 'utf8')).toContain('version: 2.3.0');
    const skill = join(out, '.apm', 'skills', 'psd2-sca');
    const manifest = JSON.parse(readFileSync(join(skill, 'assets', 'manifest.json'), 'utf8'));
    expect(manifest.model).toMatchObject({ name: manifest.model.name, version: '2.3.0', sha256: textHash(readFileSync(dmn, 'utf8')) });
    expect(manifest.service).toBe('SCA check');
    // the README says how to build again: the service file is read again, so the command needs no --service
    expect(readFileSync(join(out, 'README.md'), 'utf8')).not.toContain('--service');

    const script = join(skill, 'scripts', 'decide.mjs');
    const version = spawnSync(process.execPath, [script, '--version'], { encoding: 'utf8' });
    expect(version.stdout).toMatch(/^psd2-sca 2\.3\.0: model ".+" version 2\.3\.0 \(sha256 [0-9a-f]{12}\), service "SCA check", built with @trohde\/dmn /);
    const record = join(dir, 'records.jsonl');
    const cases = readFileSync(join(dir, 'psd2.tests.yaml'), 'utf8');
    expect(cases).toContain('cases:');
    const inputs = JSON.parse(spawnSync(process.execPath, [script, 'describe', 'SCA check'], { encoding: 'utf8' }).stdout).example?.inputs;
    expect(inputs).toBeTruthy();
    const run = spawnSync(process.execPath, [script, 'decide', '-', '--record', record, '--now', '2026-12-11T10:00:00Z'], { input: JSON.stringify(inputs), encoding: 'utf8' });
    expect(run.status, run.stderr).toBe(0);
    const line = JSON.parse(readFileSync(record, 'utf8').trim());
    expect(line.model).toEqual({ name: manifest.model.name, namespace: manifest.model.namespace, version: '2.3.0', sha256: manifest.model.sha256 });
    expect(line.service).toBe('SCA check');
    expect(Object.keys(line).slice(0, 10)).toEqual(['type', 'recordVersion', 'id', 'time', 'package', 'model', 'service', 'engine', 'builtWith', 'decision']);
    expect(identityOf({ model: manifest.model, service: 'SCA check', engine: line.engine, builtWith: line.builtWith })).toEqual({ model: line.model, service: 'SCA check', engine: line.engine, builtWith: line.builtWith });
  }, 60_000);

  it('lets the command line win, and says when the service of the file is wrong', async () => {
    const { dir, dmn } = psd2Copy('service: Strong customer authentication\n');
    // a decision, not a service: a fault of the file (exit 1), with the decision services of the model
    const wrong = await cli(['build', dmn, '--target', 'apm', '--out', join(dir, 'a'), '--json']);
    expect(wrong.code).toBe(1);
    const problem = JSON.parse(wrong.out).problems.find((p: { severity: string }) => p.severity === 'error');
    expect(problem.path).toBe('service.yaml/service');
    expect(problem.message).toContain('"Strong customer authentication" is a decision, not a decision service.');
    expect(problem.message).toContain('"SCA check"');
    // --decision wins over the file
    const decision = await cli(['build', dmn, '--target', 'apm', '--out', join(dir, 'b'), '--decision', 'SCA check', '--json']);
    expect(decision.code, decision.out).toBe(0);
    // --service wins too, and a wrong one is a wrong command line (exit 2)
    expect((await cli(['build', dmn, '--target', 'apm', '--out', join(dir, 'c'), '--service', 'SCA check'])).code).toBe(0);
    const bad = await cli(['build', dmn, '--target', 'apm', '--out', join(dir, 'd'), '--service', 'Exemptions that apply']);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain('is a decision, not a decision service');
    const both = await cli(['build', dmn, '--target', 'apm', '--service', 'SCA check', '--decision', 'SCA check']);
    expect(both.code).toBe(2);
    expect(both.err).toContain('Give --service or --decision, not both');
    expect((await cli(['build', dmn, '--service', 'SCA check'])).err).toContain('--service is only for "test", --target apm, --target js, --target batch, --target python and --target excel.');
    // the API can leave the file out
    const noFile = await buildDecisionPackage({ dmnPath: dmn, outDir: join(dir, 'e'), serviceFile: false, decideJs });
    expect(noFile.ok).toBe(true);
  }, 60_000);

  it('puts the version of the file and the hashes of the model files into the wizard', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dmn-service-wizard-'));
    const dmn = join(dir, 'loan.dmn');
    copyFileSync(loanPath, dmn);
    writeFileSync(join(dir, 'loan.service.yaml'), 'version: 4.1.0\n');
    const result = await compileWizard({ dmnPath: dmn, builtAt: 'none' });
    expect(result.ok).toBe(true);
    const meta = JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(result.html!)![1]).meta;
    expect(meta).toEqual({ modelFile: 'loan.dmn', modelVersion: '4.1.0', modelSha256: textHash(readFileSync(dmn, 'utf8')) });
    // a wrong file does not stop a wizard: a warning
    writeFileSync(join(dir, 'loan.service.yaml'), 'version: 4\n');
    const warned = await compileWizard({ dmnPath: dmn, builtAt: 'none' });
    expect(warned.ok).toBe(true);
    expect(warned.problems.find((p) => p.path === 'service.yaml/version')).toMatchObject({ severity: 'warning' });
  }, 60_000);
});

/**
 * Two services with the same result "Out" (Base + 1): "Inside" works out Base itself (99), "Given" takes Base from
 * the caller. A case that gives Base 1 and expects Out 2 passes only as "Given".
 */
function twoServices(serviceYaml?: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'dmn-two-'));
  const dmn = join(dir, 'two.dmn');
  writeFileSync(dmn, `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="d" name="Two" namespace="urn:two">
  <decision id="d_base" name="Base"><variable name="Base" typeRef="number"/><literalExpression><text>99</text></literalExpression></decision>
  <decision id="d_out" name="Out"><variable name="Out" typeRef="number"/>
    <informationRequirement><requiredDecision href="#d_base"/></informationRequirement>
    <literalExpression><text>Base + 1</text></literalExpression></decision>
  <decisionService id="ds_inside" name="Inside"><variable name="Inside"/><outputDecision href="#d_out"/><encapsulatedDecision href="#d_base"/></decisionService>
  <decisionService id="ds_given" name="Given"><variable name="Given"/><outputDecision href="#d_out"/><inputDecision href="#d_base"/></decisionService>
</definitions>`);
  writeFileSync(join(dir, 'two.tests.yaml'), 'cases:\n  - name: Base from the caller\n    inputs: { Base: 1 }\n    expect: { Out: 2 }\n');
  if (serviceYaml !== undefined) writeFileSync(join(dir, 'two.service.yaml'), serviceYaml);
  return dmn;
}

describe('dmn test with a service file', () => {
  it('runs the cases as the service of the file, as the build gate does; --service wins', async () => {
    const dmn = twoServices('service: Given\n');
    const run = testModel({ dmnPath: dmn });
    expect(run).toMatchObject({ ok: true, service: 'Given', outcome: { passed: 1, failed: 0 } });
    expect((await buildDecisionPackage({ dmnPath: dmn, outDir: join(dmn, '..', 'pkg') })).ok).toBe(true);
    // the same model as the other service: the case gives Base, which "Inside" works out itself
    expect(testModel({ dmnPath: dmn, service: 'Inside' })).toMatchObject({ ok: false, service: 'Inside', outcome: { failed: 1 } });
    expect(testModel({ dmnPath: dmn, serviceFile: false, service: 'Given' }).ok).toBe(true);
    const text = await cli(['test', dmn]);
    expect(text.code, text.err).toBe(0);
    expect(text.out).toContain('1 of 1 test cases pass as the decision service "Given".');
    const json = await cli(['test', dmn, '--json']);
    expect(JSON.parse(json.out)).toMatchObject({ ok: true, service: 'Given', passed: 1 });
    expect((await cli(['test', dmn, '--service', 'Inside'])).code).toBe(1);
  });

  it('stops for a wrong service: of the file with 1, of the command line with 2', async () => {
    const dmn = twoServices('service: Out\n');
    const run = testModel({ dmnPath: dmn });
    expect(run.ok).toBe(false);
    expect(run.problems[0]).toMatchObject({ severity: 'error', path: 'service.yaml/service' });
    expect(run.problems[0].message).toMatch(/two\.service\.yaml: "Out" is a decision, not a decision service\. The decision services of the model "Two": "Inside", "Given"\./);
    expect((await cli(['test', dmn])).code).toBe(1);
    expect((await cli(['test', dmn, '--service', 'Nope'])).code).toBe(2);
    const both = await cli(['test', dmn, '--service', 'Given', '--decision', 'Out']);
    expect(both.code).toBe(2);
    expect(both.err).toContain('Give --service or --decision, not both');
    expect((await cli(['test', dmn, '--service', 'Given'])).code).toBe(0);
  });
});

describe('the list of targets for a host', () => {
  it('gives each target with its options, as "dmn targets --json" does', async () => {
    const list = listTargets();
    expect(list.map((t) => t.name)).toEqual(TARGETS.map((t) => t.name));
    expect(list.find((t) => t.default)?.name).toBe('standard');
    expect(list.find((t) => t.name === 'apm')?.options).toEqual(expect.arrayContaining(['--service', '--decision', '--name']));
    expect(list.find((t) => t.name === 'apm')?.options).not.toContain('--sidecar');
    const json = await cli(['targets', '--json']);
    expect(json.code).toBe(0);
    expect(JSON.parse(json.out)).toEqual({ ok: true, apiVersion: 1, version: WIZARD_VERSION, targets: list });
    const text = await cli(['targets']);
    expect(text.out).toContain('standard (default): from the model and its sidecar, writes a file');
    expect(text.out).toContain('apm: from the decisions of the model, writes a folder');
    expect((await cli(['targets', '--all'])).code).toBe(2);
  });

  it('builds any target by its name', async () => {
    const { dir, dmn } = psd2Copy();
    const apm = await buildTarget({ target: 'apm', dmnPath: dmn, outDir: join(dir, 'pkg'), service: 'SCA check', decideJs });
    expect(apm).toMatchObject({ target: 'apm', ok: true, decisions: ['SCA check'] });
    const wizard = await buildTarget({ dmnPath: loanPath, builtAt: 'none' });
    expect(wizard).toMatchObject({ target: 'standard', ok: true, mode: 'form' });
    const wrong = await buildTarget({ dmnPath: loanPath, target: 'word' as never });
    expect(wrong.ok).toBe(false);
    expect(wrong.problems[0].message).toBe('"target" must be "standard", "confluence", "apm", "js", "batch", "python" or "excel", but it is "word".');
  }, 60_000);
});
