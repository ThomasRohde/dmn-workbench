// Tests of facts.mjs and check.mjs on a temporary Git repository.
// The 45 test cases of repo-rules.tests.yaml test the rules. These tests check the parts around them: the facts
// that Git gives, the modes of check.mjs, its exit codes and a real git push through a pre-push hook.
//
//   npm run build                                  (check.mjs builds the model with the command dmn)
//   node --test scripts/repo-rules/check.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFacts } from './facts.mjs';
import { packageKey } from './package-key.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const CHECK = join(here, 'check.mjs');
const CLI = join(here, '../../packages/wizard-cli/dist/cli.mjs');
const ZERO = '0'.repeat(40);
const WHEN = '2026-12-13T00:00:00Z'; // after the start of each rule

let tmp;
let repo;
let env;
const sha = {};

// Git and the check run with no settings of this computer, and with no facts of GitHub Actions.
function cleanEnv() {
  const out = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('GIT_') || key.startsWith('GITHUB_') || key === 'GH_TOKEN') continue;
    out[key] = value;
  }
  const empty = join(tmp, 'gitconfig');
  writeFileSync(empty, '');
  return {
    ...out,
    GIT_CONFIG_GLOBAL: empty,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_AUTHOR_DATE: WHEN,
    GIT_COMMITTER_DATE: WHEN,
  };
}

function git(args, cwd = repo) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function write(path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

// A branch from `from` with one commit. `change` writes the files; `modes` sets the executable bit in Git.
function branch(name, from, change, modes = {}) {
  git(['checkout', '-q', '-b', name, from]);
  change();
  git(['add', '-A']);
  for (const [path, executable] of Object.entries(modes)) git(['update-index', `--chmod=${executable ? '+x' : '-x'}`, path]);
  git(['commit', '-q', '-m', name]);
  // update-index changes the mode in Git only: make the work tree the same before the checkout.
  git(['reset', '-q', '--hard']);
  sha[name] = git(['rev-parse', 'HEAD']);
  git(['checkout', '-q', 'main']);
  return sha[name];
}

function check(args, { input = '', cwd = repo } = {}) {
  const res = spawnSync(process.execPath, [CHECK, ...args, '--repo', cwd], { cwd, env, input, encoding: 'utf8' });
  return { code: res.status, out: `${res.stdout}${res.stderr}`, stdout: res.stdout };
}

function checkJson(args, options) {
  const res = check([...args, '--json'], options);
  assert.ok(res.stdout.trim().startsWith('{'), `no JSON in the output:\n${res.out}`);
  return { code: res.code, outcome: JSON.parse(res.stdout) };
}

const rules = (outcome) => outcome.result.Findings.map((f) => `${f.rule}:${f.level}`);

before(() => {
  assert.ok(existsSync(CLI), 'The command dmn is not built. Run npm ci and npm run build first.');
  tmp = mkdtempSync(join(tmpdir(), 'repo-rules-'));
  env = cleanEnv();
  repo = join(tmp, 'work');
  mkdirSync(repo);
  git(['init', '-q']);
  git(['symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(['config', 'core.autocrlf', 'false']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['config', 'tag.gpgsign', 'false']);
  write('package.json', '{ "name": "demo", "version": "1.0.0", "private": true }\n');
  write('CHANGELOG.md', '# Change log\n\n## [Unreleased]\n\n## [1.0.0] - 2026-12-01\n\n### Added\n\n- The first version.\n');
  write('packages/engine/package.json', '{ "name": "@demo/engine", "version": "1.0.0", "devDependencies": { "vitest": "^3.0.0" } }\n');
  write('packages/engine/src/index.ts', 'export const one = 1;\n');
  write('scripts/tool.mjs', "#!/usr/bin/env node\nconsole.log('tool');\n");
  chmodSync(join(repo, 'scripts/tool.mjs'), 0o755); // so that a later git add -A keeps the mode
  write('README.md', '# Demo\n');
  write('LICENSE', 'MIT Licence\n');
  git(['add', '-A']);
  git(['update-index', '--chmod=+x', 'scripts/tool.mjs']);
  git(['commit', '-q', '-m', 'Start']);
  sha.main = git(['rev-parse', 'HEAD']);
  // As after a fetch: the hook compares a branch with main of the remote.
  git(['update-ref', 'refs/remotes/origin/main', sha.main]);

  branch('docs', 'main', () => write('docs/guide.md', 'Plain text for the guide.\n'));
  branch('mode', 'main', () => {}, { 'scripts/tool.mjs': false });
  branch('dep', 'main', () =>
    write('packages/engine/package.json', '{ "name": "@demo/engine", "version": "1.0.0", "optionalDependencies": { "fsevents": "^2.3.3" }, "devDependencies": { "vitest": "^3.0.0" } }\n'),
  );
  branch(
    'release',
    'main',
    () => {
      write('package.json', '{ "name": "demo", "version": "1.1.0", "private": true }\n');
      write(
        'CHANGELOG.md',
        '# Change log\n\n## [Unreleased]\n\n## [1.1.0] - 2026-12-13\n\n### Added\n\n- A new part.\n\n### Fixed\n\n- A fault.\n\n## [1.0.0] - 2026-12-01\n\n### Added\n\n- The first version.\n',
      );
      write('docs/new.md', `A new line of text.\n${'x'.repeat(301)}\n`);
      write('package-lock.json', '{ "lockfileVersion": 3 }\n');
      rmSync(join(repo, 'README.md'));
    },
    { 'scripts/tool.mjs': false },
  );
});

// A release branch in two pushes: first the version, then the Codex copy of the build.
function releaseInTwoPushes() {
  git(['checkout', '-q', '-b', 'rel', 'main']);
  write('package.json', '{ "name": "demo", "version": "1.1.0", "private": true }\n');
  write('CHANGELOG.md', '# Change log\n\n## [Unreleased]\n\n## [1.1.0] - 2026-12-13\n\n### Added\n\n- A new part.\n\n## [1.0.0] - 2026-12-01\n\n### Added\n\n- The first version.\n');
  git(['commit', '-q', '-am', 'Version 1.1.0']);
  sha.rel1 = git(['rev-parse', 'HEAD']);
  write('codex-plugin/plugin.json', '{ "version": "1.1.0" }\n');
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'Codex copy']);
  sha.rel2 = git(['rev-parse', 'HEAD']);
  git(['checkout', '-q', 'main']);
}

after(() => {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

test('facts: changed files, versions, change log, dependencies, added lines and time', () => {
  const facts = collectFacts({ cwd: repo, base: sha.main, head: sha.release });
  const files = Object.fromEntries(facts['Changed files'].map((f) => [f.path, f]));
  assert.deepEqual(files['docs/new.md'], { path: 'docs/new.md', change: 'added', mode: '100644', 'old mode': null });
  assert.deepEqual(files['README.md'], { path: 'README.md', change: 'deleted', mode: null, 'old mode': '100644' });
  assert.deepEqual(files['scripts/tool.mjs'], { path: 'scripts/tool.mjs', change: 'modified', mode: '100644', 'old mode': '100755' });
  assert.deepEqual(facts.Versions, { 'workbench before': '1.0.0', 'workbench after': '1.1.0', 'cli before': null, 'cli after': null });
  assert.deepEqual(facts['Change logs']['workbench versions'], ['Unreleased', '1.1.0', '1.0.0']);
  assert.deepEqual(facts['Change logs']['workbench headings'], ['Added', 'Fixed']);
  assert.deepEqual(facts['Added lines'].filter((l) => l.path === 'docs/new.md'), [{ path: 'docs/new.md', text: 'A new line of text.' }]);
  assert.ok(!facts['Added lines'].some((l) => l.path === 'package-lock.json'), 'a lock file is not read');
  assert.ok(facts['Time of the change'].startsWith('2026-12-13T00:00:00'), facts['Time of the change']);
  assert.deepEqual(facts['Pushed refs'], []);

  const dep = collectFacts({ cwd: repo, base: sha.main, head: sha.dep });
  assert.ok(dep.Dependencies.some((d) => d.file === 'packages/engine/package.json' && d.name === 'fsevents' && d.kind === 'optionalDependencies'));
});

test('facts: with no base, each file of the head is added', () => {
  const facts = collectFacts({ cwd: repo, base: null, head: sha.main });
  assert.ok(facts['Changed files'].every((f) => f.change === 'added'));
  assert.equal(facts.Versions['workbench before'], null);
});

test('range: a plain change goes (exit 0)', () => {
  const { code, outcome } = checkJson(['range', sha.main, sha.docs]);
  assert.equal(outcome.result.Verdict, 'Go', rules(outcome).join(', '));
  assert.deepEqual(outcome.result.Findings, []);
  assert.equal(code, 0);
});

test('range: a lost executable mode stops (exit 1)', () => {
  const { code, outcome } = checkJson(['range', sha.main, sha.mode]);
  assert.equal(outcome.result.Verdict, 'Stop');
  assert.ok(rules(outcome).includes('executable-mode:block'), rules(outcome).join(', '));
  assert.equal(code, 1);
});

test('range: an optional dependency of the engine stops (exit 1)', () => {
  const { code, outcome } = checkJson(['range', sha.main, sha.dep]);
  assert.ok(rules(outcome).includes('engine-no-dependencies:block'), rules(outcome).join(', '));
  assert.equal(code, 1);
});

test('range: the text output gives each finding and its source', () => {
  const { code, out } = check(['range', sha.main, sha.mode]);
  assert.equal(code, 1);
  assert.match(out, /Repository rules \(.+\): Stop/);
  assert.match(out, /BLOCK executable-mode: /);
  assert.match(out, /Why: /);
});

test('pre-push: the refs that Git gives on stdin', () => {
  assert.equal(check(['pre-push', 'origin'], { input: '' }).code, 0, 'no refs: nothing to check');
  const line = (local, localSha, remote, remoteSha) => `${local} ${localSha} ${remote} ${remoteSha}\n`;

  const docs = checkJson(['pre-push', 'origin'], { input: line('refs/heads/docs', sha.docs, 'refs/heads/docs', sha.main) });
  assert.equal(docs.outcome.result.Verdict, 'Go', rules(docs.outcome).join(', '));
  assert.equal(docs.code, 0);

  const mode = checkJson(['pre-push', 'origin'], { input: line('refs/heads/mode', sha.mode, 'refs/heads/mode', sha.main) });
  assert.ok(rules(mode.outcome).includes('executable-mode:block'));
  assert.equal(mode.code, 1);

  const tag = checkJson(['pre-push', 'origin'], { input: line('refs/tags/v1.0.0', sha.main, 'refs/tags/v1.0.0', ZERO) });
  assert.ok(rules(tag.outcome).includes('no-tag-push:block'), rules(tag.outcome).join(', '));
  assert.equal(tag.code, 1);

  const main = checkJson(['pre-push', 'origin'], { input: line('refs/heads/docs', sha.docs, 'refs/heads/main', sha.main) });
  assert.ok(rules(main.outcome).includes('no-push-to-main:block'), rules(main.outcome).join(', '));
  assert.equal(main.code, 1);
});

test('pre-push: a later push of a branch is checked as the whole branch, as its pull request', () => {
  releaseInTwoPushes();
  const later = checkJson(['pre-push', 'origin'], { input: `refs/heads/rel ${sha.rel2} refs/heads/rel ${sha.rel1}\n` });
  assert.ok(!rules(later.outcome).includes('codex-copy-with-version:block'), rules(later.outcome).join(', '));
  assert.notEqual(later.outcome.result.Verdict, 'Stop', rules(later.outcome).join(', '));
  assert.equal(later.code, 0);
  // The same commit on its own changes the Codex copy with no new version.
  const alone = checkJson(['range', sha.rel1, sha.rel2]);
  assert.ok(rules(alone.outcome).includes('codex-copy-with-version:block'), rules(alone.outcome).join(', '));
});

test('ci: a pull request fails on Stop, a push to main only reports', () => {
  git(['checkout', '-q', '-b', 'merge', 'main']);
  git(['merge', '-q', '--no-ff', '-m', 'Merge mode', 'mode']);
  const merge = git(['rev-parse', 'HEAD']);
  git(['checkout', '-q', 'main']);

  const event = join(tmp, 'event.json');
  const run = (body) => {
    writeFileSync(event, JSON.stringify(body));
    const res = spawnSync(process.execPath, [CHECK, 'ci', '--head', merge, '--repo', repo], {
      cwd: repo,
      env: { ...env, GITHUB_EVENT_PATH: event },
      encoding: 'utf8',
    });
    return { code: res.status, out: `${res.stdout}${res.stderr}` };
  };

  const pr = run({ pull_request: { number: 7, title: 'Scripts: the tool' } });
  assert.match(pr.out, /pull request 7\): Stop/);
  assert.match(pr.out, /executable-mode/);
  assert.equal(pr.code, 1);

  const push = run({});
  assert.match(push.out, /\(main\): Stop/);
  assert.equal(push.code, 0, 'on main the change is in already');
});

test('a real git push through the pre-push hook', () => {
  const remote = join(tmp, 'remote.git');
  git(['init', '-q', '--bare', remote], tmp);
  git(['remote', 'add', 'origin', remote]);
  git(['push', '-q', '--no-verify', 'origin', 'main']);

  const hooks = join(tmp, 'hooks');
  mkdirSync(hooks);
  const slash = (p) => p.replace(/\\/g, '/');
  writeFileSync(join(hooks, 'pre-push'), `#!/bin/sh\nexec "${slash(process.execPath)}" "${slash(CHECK)}" pre-push "$@" --repo "${slash(repo)}"\n`);
  chmodSync(join(hooks, 'pre-push'), 0o755);
  git(['config', 'core.hooksPath', slash(hooks)]);

  const push = (...args) => {
    const res = spawnSync('git', ['push', ...args], { cwd: repo, env, encoding: 'utf8' });
    return { code: res.status, out: `${res.stdout}${res.stderr}` };
  };
  const onRemote = (ref) => git(['ls-remote', remote, ref]) !== '';

  const docs = push('origin', 'docs');
  assert.equal(docs.code, 0, docs.out);
  assert.ok(onRemote('refs/heads/docs'));

  const mode = push('origin', 'mode');
  assert.notEqual(mode.code, 0, mode.out);
  assert.match(mode.out, /BLOCK executable-mode/);
  assert.ok(!onRemote('refs/heads/mode'));

  git(['tag', 'v1.0.0', 'main']);
  const tag = push('origin', 'v1.0.0');
  assert.notEqual(tag.code, 0, tag.out);
  assert.match(tag.out, /BLOCK no-tag-push/);
  assert.ok(!onRemote('refs/tags/v1.0.0'));

  const skip = push('--no-verify', 'origin', 'mode');
  assert.equal(skip.code, 0, skip.out);
  assert.ok(onRemote('refs/heads/mode'));
});

test('the package key changes with the model and with each file of the built command dmn', () => {
  const model = join(tmp, 'key-model');
  const dist = join(tmp, 'key-dist');
  mkdirSync(model);
  mkdirSync(dist);
  writeFileSync(join(model, 'repo-rules.dmn'), '<definitions/>');
  writeFileSync(join(model, 'repo-rules.tests.yaml'), 'cases: []');
  for (const name of ['cli.mjs', 'compile.mjs', 'runtime.mjs']) writeFileSync(join(dist, name), name);
  const first = packageKey(model, dist);
  assert.equal(packageKey(model, dist), first, 'the same files give the same key');
  const keys = new Set([first]);
  const change = (dir, name) => {
    writeFileSync(join(dir, name), `${readFileSync(join(dir, name), 'utf8')} changed`);
    keys.add(packageKey(model, dist));
  };
  // cli.mjs loads compile.mjs, and the target js copies runtime.mjs: a new build of each needs a new package.
  for (const name of ['compile.mjs', 'runtime.mjs', 'cli.mjs']) change(dist, name);
  for (const name of ['repo-rules.dmn', 'repo-rules.tests.yaml']) change(model, name);
  assert.equal(keys.size, 6);
});

test('install: writes the hook once and keeps a hook of another tool', () => {
  const other = join(tmp, 'other');
  mkdirSync(other);
  git(['init', '-q'], other);
  const first = check(['install'], { cwd: other });
  assert.equal(first.code, 0, first.out);
  const file = join(other, '.git', 'hooks', 'pre-push');
  assert.match(readFileSync(file, 'utf8'), /node scripts\/repo-rules\/check\.mjs pre-push "\$@"/);
  if (process.platform !== 'win32') assert.ok(statSync(file).mode & 0o100, 'the hook is executable');
  assert.equal(check(['install'], { cwd: other }).code, 0, 'a second install writes the same hook');

  writeFileSync(file, '#!/bin/sh\necho another tool\n');
  const refused = check(['install'], { cwd: other });
  assert.equal(refused.code, 2);
  assert.match(refused.out, /is there already/);
  assert.equal(readFileSync(file, 'utf8'), '#!/bin/sh\necho another tool\n');
});
