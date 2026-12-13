#!/usr/bin/env node
// The repository check: the rules of repo-rules.dmn on one change.
//
//   node scripts/repo-rules/check.mjs pre-push <remote> [<url>]   as a Git pre-push hook (refs on stdin)
//   node scripts/repo-rules/check.mjs ci                         in GitHub Actions (pull_request or push)
//   node scripts/repo-rules/check.mjs range <base> <head>        any two commits, for example a past merge
//   node scripts/repo-rules/check.mjs install                    writes .git/hooks/pre-push
//
// Options: --json (print the outcome as JSON), --title <text>, --open <n>, --main <state> (facts of GitHub by hand),
// --repo <folder> (the Git work tree to check; default this repository. The model and the command dmn always come
// from this repository. The tests use it: check.test.mjs).
// Exit code: 0 Go or Check, 1 Stop, 2 the check could not run.
//
// This script makes no decision. It builds the model with the command dmn of this repository (target js), gives
// it the facts of the change (facts.mjs), and prints the findings.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectFacts, gitIn } from './facts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const MODEL = join(here, 'repo-rules.dmn');
const CLI = join(root, 'packages/wizard-cli/dist/cli.mjs');
const ZERO = /^0+$/;

const argv = process.argv.slice(2);
const mode = argv[0];
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const json = argv.includes('--json');

function fail(text) {
  console.error(`Repository rules: ${text}`);
  // A pre-push hook that cannot run must not stop the push.
  process.exit(mode === 'pre-push' ? 0 : 2);
}

// Build the model as a JavaScript package, once for each version of the model and its tests.
async function loadPackage() {
  if (!existsSync(CLI)) fail('the command dmn is not built. Run npm ci and npm run build first.');
  const hash = createHash('sha256');
  for (const name of ['repo-rules.dmn', 'repo-rules.tests.yaml', 'repo-rules.service.yaml']) {
    if (existsSync(join(here, name))) hash.update(readFileSync(join(here, name)));
  }
  hash.update(readFileSync(CLI));
  const out = join(root, 'node_modules/.cache/repo-rules', hash.digest('hex').slice(0, 16));
  if (!existsSync(join(out, 'index.mjs'))) {
    mkdirSync(dirname(out), { recursive: true });
    try {
      // The build runs the test cases of the model: a rule that fails its own tests does not guard anything.
      execFileSync(process.execPath, [CLI, 'build', MODEL, '--target', 'js', '--out', out], { stdio: 'pipe', encoding: 'utf8' });
    } catch (error) {
      fail(`the model does not build.\n${error.stdout ?? ''}${error.stderr ?? ''}`);
    }
  }
  return import(pathToFileURL(join(out, 'index.mjs')).href);
}

async function github() {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return {};
  const get = async (path) => {
    const res = await fetch(`${process.env.GITHUB_API_URL ?? 'https://api.github.com'}/repos/${repo}/${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.json();
  };
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  const pr = event.pull_request;
  const facts = { event: pr ? 'pull request' : 'main', title: pr?.title ?? null };
  try {
    const open = await get('pulls?state=open&per_page=100');
    facts['other open pull requests'] = open.filter((p) => p.number !== pr?.number).length;
  } catch (error) {
    console.error(`Repository rules: no list of pull requests (${error.message}).`);
  }
  try {
    const runs = await get('actions/workflows/ci.yml/runs?branch=main&event=push&per_page=1');
    const run = runs.workflow_runs?.[0];
    if (run) facts['main checks'] = run.status !== 'completed' ? 'pending' : run.conclusion === 'success' ? 'success' : run.conclusion === 'failure' ? 'failure' : 'pending';
  } catch (error) {
    console.error(`Repository rules: no state of CI on main (${error.message}).`);
  }
  return facts;
}

function byHand(facts) {
  if (option('--title') !== undefined) facts.title = option('--title');
  if (option('--open') !== undefined) facts['other open pull requests'] = Number(option('--open'));
  if (option('--main') !== undefined) facts['main checks'] = option('--main');
  return facts;
}

function print(label, outcome, identity) {
  if (json) {
    console.log(JSON.stringify({ label, ...outcome, identity }, null, 2));
    return;
  }
  const findings = outcome.result?.Findings ?? [];
  const verdict = outcome.result?.Verdict ?? 'no verdict';
  console.log(`Repository rules${label ? ` (${label})` : ''}: ${verdict}${findings.length ? `, ${findings.length} finding${findings.length > 1 ? 's' : ''}` : ''}`);
  for (const f of findings) {
    console.log(`  ${f.level === 'block' ? 'BLOCK' : 'WARN '} ${f.rule}: ${f.message}`);
    console.log(`        Why: ${f.source}`);
  }
  for (const p of outcome.problems ?? []) if (p.severity === 'error') console.log(`  ERROR ${p.message}`);
  if (verdict === 'Stop') console.log('  A block needs the word of the owner. The rules and their sources: scripts/repo-rules/README.md');
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = findings.map((f) => `| ${f.level} | \`${f.rule}\` | ${f.message.replace(/\|/g, '\\|')} | ${f.source.replace(/\|/g, '\\|')} |`);
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Repository rules: ${verdict}\n\n` +
        (rows.length ? `| Level | Rule | Finding | Why |\n|---|---|---|---|\n${rows.join('\n')}\n` : 'No rule finds a problem.\n') +
        `\nModel \`scripts/repo-rules/repo-rules.dmn\`, SHA-256 \`${identity?.model?.sha256?.slice(0, 12) ?? '?'}\`.\n`,
    );
  }
}

async function decide(pkg, facts, label) {
  const outcome = pkg.decideJson(facts, { explain: 'none' });
  if (outcome.status !== 'decided') {
    print(label, outcome, pkg.identity);
    fail(`the model gave no decision (${outcome.status}).`);
  }
  print(label, outcome, pkg.identity);
  return outcome.result.Verdict;
}

const work = option('--repo') ? resolve(option('--repo')) : root;
const git = gitIn(work);

if (mode === 'install') {
  const hooks = resolve(work, git(['rev-parse', '--git-path', 'hooks']).trim());
  mkdirSync(hooks, { recursive: true });
  const file = join(hooks, 'pre-push');
  if (existsSync(file) && !readFileSync(file, 'utf8').includes('repo-rules/check.mjs')) fail(`${file} is there already. Add this line to it: node scripts/repo-rules/check.mjs pre-push "$@"`);
  writeFileSync(
    file,
    '#!/bin/sh\n# The repository rules (scripts/repo-rules). git push --no-verify skips them.\n' +
      '# A branch without the rules (older than the rules) is not checked.\n' +
      '[ -f scripts/repo-rules/check.mjs ] || exit 0\n' +
      'exec node scripts/repo-rules/check.mjs pre-push "$@"\n',
  );
  chmodSync(file, 0o755);
  console.log(`Wrote ${file}.`);
  process.exit(0);
}

const pkg = await loadPackage();
let verdicts = [];

if (mode === 'pre-push') {
  const remote = argv[1] ?? 'origin';
  const lines = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  // Git does not give the hook a ref that it refuses itself (for example a push that is not a fast-forward).
  if (lines.length === 0) process.exit(0);
  const refs = lines.map((line) => {
    const [localRef, localSha, remoteRef, remoteSha] = line.split(' ');
    return { localRef, localSha, remoteRef, remoteSha };
  });
  const pushed = refs.map((r) => ({ ref: r.remoteRef, deleted: ZERO.test(r.localSha) }));
  const branches = refs.filter((r) => !ZERO.test(r.localSha) && r.remoteRef.startsWith('refs/heads/'));
  const repository = byHand({ event: 'pre-push' });
  if (branches.length === 0) {
    // A push of tags only: the rules about pushes still apply.
    const head = git(['rev-parse', 'HEAD']).trim();
    const facts = collectFacts({ cwd: work, base: head, head, refs: pushed, repository, time: new Date().toISOString() });
    verdicts.push(await decide(pkg, facts, 'push'));
  }
  for (const r of branches) {
    // Compare with main of the remote, as the pull request will. Then the rules about a version or a release see the
    // whole branch, also on a later push of it. Without main of the remote, compare with the commit that the remote has.
    let base = git(['merge-base', r.localSha, `${remote}/main`], true)?.trim() || null;
    if (!base && !ZERO.test(r.remoteSha) && git(['cat-file', '-e', `${r.remoteSha}^{commit}`], true) !== null) base = r.remoteSha;
    const facts = collectFacts({ cwd: work, base, head: r.localSha, refs: pushed, repository, time: new Date().toISOString() });
    verdicts.push(await decide(pkg, facts, r.remoteRef.replace('refs/heads/', '')));
  }
} else if (mode === 'ci') {
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  // pull_request: GitHub checks out the merge commit; its first parent is main. push: the commit before the push.
  const head = option('--head') ?? 'HEAD';
  const before = event.before && !ZERO.test(event.before) && git(['cat-file', '-e', `${event.before}^{commit}`], true) !== null ? event.before : null;
  const base = option('--base') ?? (event.pull_request ? `${head}^1` : (before ?? `${head}^1`));
  const repository = byHand(await github());
  const facts = collectFacts({ cwd: work, base: git(['rev-parse', base]).trim(), head, repository, time: new Date().toISOString() });
  const verdict = await decide(pkg, facts, event.pull_request ? `pull request ${event.pull_request.number}` : 'main');
  // On main the change is in already: report, do not fail.
  if (event.pull_request || option('--base')) verdicts.push(verdict);
} else if (mode === 'range') {
  const given = (i) => (argv[i] && !argv[i].startsWith('--') ? argv[i] : undefined);
  const [base, head] = [given(1), given(2) ?? 'HEAD'];
  if (!base) fail('give two commits: range <base> <head>.');
  const repository = byHand({ event: option('--event') ?? 'pull request' });
  const facts = collectFacts({ cwd: work, base, head, repository, time: option('--time') ?? null });
  verdicts.push(await decide(pkg, facts, `${base}..${head}`));
} else {
  fail('give a mode: pre-push, ci, range or install.');
}

process.exit(verdicts.includes('Stop') ? 1 : 0);
