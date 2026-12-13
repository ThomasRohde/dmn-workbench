// Collects the facts of a change for the model repo-rules.dmn.
// This file only reads Git. It makes no decision: the rules are in the model.
import { execFileSync } from 'node:child_process';

const NO_COMMIT = /^0+$/;
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
// The model does not read the text of built files and lock files (AGENTS.md, "Review guidelines").
// They are also too large to send line by line.
const NOT_READ = [
  ':(exclude)plugin/extensions',
  ':(exclude)codex-plugin',
  ':(exclude)claude-plugin',
  ':(exclude,glob)**/package-lock.json',
  ':(exclude,glob)**/dist/**',
];
const MAX_LINE = 300; // a longer line is minified code or data
const MAX_LINES = 4000;

export function gitIn(cwd) {
  return (args, ok = false) => {
    try {
      return execFileSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.quotepath=off', ...args], {
        cwd,
        encoding: 'utf8',
        maxBuffer: 512 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      if (ok) return null;
      throw error;
    }
  };
}

function jsonAt(git, rev, file) {
  if (!rev) return null;
  const text = git(['show', `${rev}:${file}`], true);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const CHANGE = { A: 'added', M: 'modified', D: 'deleted', R: 'renamed', C: 'copied', T: 'modified' };

export function changedFiles(git, base, head) {
  const out = git(['diff', '--raw', '-z', '--no-abbrev', '--no-renames', base, head]);
  const parts = out.split('\0');
  const files = [];
  for (let i = 0; i < parts.length - 1; ) {
    const meta = parts[i++];
    if (!meta.startsWith(':')) continue;
    const [oldMode, mode, , , status] = meta.slice(1).split(' ');
    const kind = status[0];
    const path = parts[i++];
    files.push({
      path,
      change: CHANGE[kind] ?? 'modified',
      mode: kind === 'D' ? null : mode,
      'old mode': kind === 'A' ? null : oldMode,
    });
  }
  return files;
}

// The version parts and their headings of a change log (Keep a Changelog form).
export function changeLog(text, version) {
  if (text === null) return { versions: [], headings: [] };
  const versions = [];
  const headings = [];
  let inPart = false;
  for (const line of text.split(/\r?\n/)) {
    const part = /^## \[([^\]]+)\]/.exec(line);
    if (part) {
      versions.push(part[1]);
      inPart = part[1] === version;
      continue;
    }
    const heading = /^### (.+?)\s*$/.exec(line);
    if (inPart && heading) headings.push(heading[1]);
  }
  return { versions, headings };
}

export function addedLines(git, base, head) {
  const out = git(['diff', '-U0', '--no-color', '--no-ext-diff', base, head, '--', '.', ...NOT_READ]);
  const lines = [];
  let path = null;
  let skipped = 0;
  for (const line of out.split('\n')) {
    if (line.startsWith('+++ ')) {
      path = line.startsWith('+++ b/') ? line.slice(6) : null;
      continue;
    }
    if (!path || !line.startsWith('+')) continue;
    const text = line.slice(1).replace(/\r$/, '');
    if (!text.trim() || text.length > MAX_LINE) continue;
    if (lines.length >= MAX_LINES) {
      skipped++;
      continue;
    }
    lines.push({ path, text });
  }
  return { lines, skipped };
}

function builtFiles(git, head) {
  const out = git(['ls-tree', '-r', '-l', head, '--', 'plugin/extensions/dmn-workbench'], true) ?? '';
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      return { path, bytes: Number(meta.trim().split(/\s+/)[3]) };
    })
    .filter((f) => Number.isFinite(f.bytes));
}

function dependencies(git, head) {
  const files = (git(['ls-tree', '--name-only', head, '--', 'packages/'], true) ?? '')
    .split('\n')
    .filter(Boolean)
    .map((dir) => `${dir}/package.json`);
  const list = [];
  for (const file of ['package.json', 'site/package.json', ...files]) {
    const json = jsonAt(git, head, file);
    if (!json) continue;
    for (const kind of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const name of Object.keys(json[kind] ?? {})) list.push({ file, name, kind });
    }
  }
  return list;
}

/**
 * The inputs of the decision service "Repository check".
 * base, head: commits (head may be the working tree's HEAD).
 * refs: the refs of a push ({ ref, deleted }), empty when it is not a push.
 * repository: { event, title, other open pull requests, main checks }, null values when not known.
 */
export function collectFacts({ cwd = process.cwd(), base, head, refs = [], repository = {}, time = null }) {
  const git = gitIn(cwd);
  const baseRev = base && !NO_COMMIT.test(base) ? base : null;
  const from = baseRev ?? EMPTY_TREE;
  const wbBefore = jsonAt(git, baseRev, 'package.json')?.version ?? null;
  const wbAfter = jsonAt(git, head, 'package.json')?.version ?? null;
  const cliBefore = jsonAt(git, baseRev, 'packages/wizard-cli/package.json')?.version ?? null;
  const cliAfter = jsonAt(git, head, 'packages/wizard-cli/package.json')?.version ?? null;
  const wbLog = changeLog(git(['show', `${head}:CHANGELOG.md`], true), wbAfter);
  const cliLog = changeLog(git(['show', `${head}:packages/wizard-cli/CHANGELOG.md`], true), cliAfter);
  const added = addedLines(git, from, head);
  return {
    'Changed files': changedFiles(git, from, head),
    Versions: {
      'workbench before': wbBefore,
      'workbench after': wbAfter,
      'cli before': cliBefore,
      'cli after': cliAfter,
    },
    'Change logs': {
      'workbench versions': wbLog.versions,
      'workbench headings': wbLog.headings,
      'cli versions': cliLog.versions,
      'cli headings': cliLog.headings,
    },
    'Built files': builtFiles(git, head),
    Dependencies: dependencies(git, head),
    'Added lines': added.lines,
    'Pushed refs': refs,
    Repository: {
      event: repository.event ?? null,
      title: repository.title ?? null,
      'other open pull requests': repository['other open pull requests'] ?? null,
      'main checks': repository['main checks'] ?? null,
      'lines not read': added.skipped,
    },
    'Time of the change': time ?? git(['show', '-s', '--format=%cI', head]).trim(),
  };
}
