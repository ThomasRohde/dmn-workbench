// The APM packages of the examples, installed by the real APM CLI (Agent Package Manager, github.com/microsoft/apm)
// in a project for GitHub Copilot, Claude Code and Codex. Then the installed scripts decide, `apm audit --ci` passes,
// and a changed file is found by APM and refused by the script.
//
//   npm run build && npm run test:apm -w @dmn-workbench/wizard
//
// It needs the command `apm` (CI: pipx install apm-cli==<version>). It uses the command of the npm package.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const cli = resolve(root, 'packages/wizard-cli/dist/cli.mjs');
const apm = process.env.APM ?? 'apm';
let failures = 0;
const check = (ok, text) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`);
  if (!ok) failures++;
};
const run = (command, args, options = {}) => {
  const out = spawnSync(command, args, { encoding: 'utf8', shell: process.platform === 'win32' && command === apm, ...options });
  if (out.error) throw out.error;
  return { code: out.status, out: out.stdout ?? '', err: out.stderr ?? '' };
};

const version = run(apm, ['--version']);
if (version.code !== 0) {
  console.error(`The command "${apm}" does not run. Install the APM CLI first (pipx install apm-cli).\n${version.err}`);
  process.exit(2);
}
console.log(version.out.trim().split('\n').pop());
if (!existsSync(cli)) {
  console.error(`${cli} is missing. Run "npm run build" first.`);
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'dmn-apm-'));
const packages = [
  { model: 'examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn', skill: 'psd2-sca-exemptions', cases: 139 },
  { model: 'examples/eu-bank-workload-placement/workload-placement.dmn', skill: 'workload-placement', cases: 53 },
  { model: 'examples/aws-disaster-recovery/disaster-recovery-plan.dmn', skill: 'disaster-recovery-plan', cases: 79 },
];
for (const p of packages) {
  p.dir = join(work, p.skill);
  const built = run(process.execPath, [cli, 'build', resolve(root, p.model), '--target', 'apm', '--out', p.dir]);
  check(built.code === 0, `dmn-wizard builds the APM package ${p.skill}${built.code ? `\n${built.err}` : ''}`);
}

// the project of the agent
const project = join(work, 'project');
mkdirSync(project);
run('git', ['init', '-q'], { cwd: project });
writeFileSync(join(project, 'apm.yml'), ['name: agent-project', 'version: 0.1.0', 'targets: [copilot, claude, codex]', 'dependencies:', '  apm:', ...packages.map((p) => `    - ${p.dir.split('\\').join('/')}`), ''].join('\n'));
const install = run(apm, ['install'], { cwd: project });
check(install.code === 0, `apm install${install.code ? `\n${install.out}\n${install.err}` : ''}`);
check(!/hidden characters/i.test(install.out + install.err), 'apm install finds no hidden characters');
const compiled = run(apm, ['compile'], { cwd: project });
check(compiled.code === 0, `apm compile${compiled.code ? `\n${compiled.out}\n${compiled.err}` : ''}`);
const agents = existsSync(join(project, 'AGENTS.md')) ? readFileSync(join(project, 'AGENTS.md'), 'utf8') : '';
for (const p of packages) check(agents.includes(`use the skill "${p.skill}"`), `AGENTS.md tells the agent to use the skill ${p.skill}`);

for (const folder of ['.agents/skills', '.claude/skills']) {
  for (const p of packages) {
    const script = join(project, folder, p.skill, 'scripts', 'decide.mjs');
    if (!existsSync(script)) { check(false, `${folder}/${p.skill} is installed`); continue; }
    const tests = run(process.execPath, [script, 'check'], { cwd: project });
    const counted = tests.code === 0 ? JSON.parse(tests.out) : {};
    check(counted.passed === p.cases && counted.failed === 0, `${folder}/${p.skill}: ${counted.passed ?? 0} of ${p.cases} test cases pass`);
    const described = run(process.execPath, [script, 'describe'], { cwd: project });
    const decision = described.code === 0 ? JSON.parse(described.out).decisions[0].name : '';
    const one = run(process.execPath, [script, 'describe', decision], { cwd: project });
    const example = one.code === 0 ? JSON.parse(one.out).example : undefined;
    if (!example) { check(false, `${folder}/${p.skill}: describe gives an example`); continue; }
    const inputs = join(work, `${p.skill}.json`);
    writeFileSync(inputs, JSON.stringify(example.inputs));
    const decided = run(process.execPath, [script, 'decide', inputs, '--decision', decision, '--record', join(work, 'records.jsonl')], { cwd: project });
    const answer = decided.code === 0 ? JSON.parse(decided.out) : {};
    check(answer.status === 'decided' && Array.isArray(answer.why), `${folder}/${p.skill}: decides "${decision}" for the case "${example.name}"`);
  }
}

// the lock file has the same SHA-256 for the model as the record of a decision
const lock = readFileSync(join(project, 'apm.lock.yaml'), 'utf8');
const records = readFileSync(join(work, 'records.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check(records.every((r) => lock.includes(`sha256:${r.model.sha256}`)), 'each record has the SHA-256 of the model that apm.lock.yaml has');

const clean = run(apm, ['audit', '--ci'], { cwd: project });
check(clean.code === 0, `apm audit --ci passes${clean.code ? `\n${clean.out}\n${clean.err}` : ''}`);
const model = join(project, '.claude/skills/psd2-sca-exemptions/assets/psd2-sca-exemptions.dmn');
appendFileSync(model, '<!-- changed -->\n');
const drift = run(apm, ['audit', '--ci'], { cwd: project });
check(drift.code === 1, `apm audit --ci fails for a changed model (exit code ${drift.code})`);
const refused = run(process.execPath, [join(project, '.claude/skills/psd2-sca-exemptions/scripts/decide.mjs'), 'decide', '{}'], { cwd: project });
check(refused.code === 3 && /not the file that was built/.test(refused.err), 'the script refuses the changed model');

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
