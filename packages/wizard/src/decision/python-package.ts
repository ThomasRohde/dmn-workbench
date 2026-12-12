/**
 * Writes a DMN model as a Python module (Node only; since 1.22, issue 214): one file with the FEEL runtime of DMN
 * Workbench in Python (standard library only) and the model as data. It runs with Python 3.9 or later, with no pip
 * install and no network.
 *
 *   <out>/<module>.py             the module: decide, describe, IDENTITY; and a command line (decide, describe)
 *   <out>/examples/inputs.json    the inputs of the first test case (when the model has test cases)
 *   <out>/README.md               for people (kept when it exists and is not written by @trohde/dmn)
 *
 * The module is a translated target: its runtime is a second evaluator, not the engine. So the build runs every test
 * case of the model in Python too (each decision, with and without missing inputs allowed), and stops when a result,
 * a status, the missing inputs or the reason lines are not the same as the engine gives. The same model, the same
 * options and the same Node.js give the same bytes (the module carries the Unicode data of Node.js). Other files in the
 * folder stay.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_VERSION, evaluateFeel, parseDmn } from '@dmn-workbench/engine';
import { readModelText } from '../model-files';
import type { Problem } from '../types';
import { WIZARD_VERSION } from '../version';
import { prepareDecisions, readServiceFile, serviceFileOf, emptyOut, writeOutputFolder, type PreparedDecisions, type ServiceFile } from './build-core';
import type { Decider, TestCaseLike } from './decider';
import { identityOf, type DecisionIdentity } from './identity';
import { packageNameFor, textHash, type DecisionPackageResult } from './package';
import { pythonModelData } from './python-model';

export interface PythonPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models (also the models that those import). Default: the files that the imports name, next to the model. */
  imports?: { path?: string; text: string }[];
  /** The folder of the module. Default: `<name of the model file>-python` next to the model. */
  outDir?: string;
  /** The name of the module (a Python name: small letters, digits and _). Default: `targets.python.name` of the service file, else from the file name. */
  name?: string;
  /** The version of the module. Default: `version` of the service file, else the version in the module that is there, else 1.0.0. */
  version?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. `false`: no test cases (and no check of the module). */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions that the module makes, by name. Default: the decision services, else the top decisions. */
  decisions?: string[];
  /** The one decision service that the module makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read `<name>.service.yaml` next to the model. */
  serviceFile?: false;
  /** The Python runtime. Default: python-runtime.py of the build of @trohde/dmn. A test can give it. */
  runtimePy?: string;
}

/** The check of a translated target: how many calls ran in Python and in the engine, and which Python ran them. */
export interface TranslationCheck {
  calls: number;
  /** The version of Python, for example 3.12.1. */
  python: string;
}

/** The result of `buildPythonPackage`: the fields of `buildDecisionPackage`, and the check against the engine. */
export interface PythonPackageResult extends DecisionPackageResult {
  /** The check against the engine. Left out when there was no check (no test cases, or no Python on the computer). */
  checked?: TranslationCheck;
}

const here = dirname(fileURLToPath(import.meta.url));
const MARK = '<!-- Written by @trohde/dmn. It is written again at each build, unless you remove this line. -->';
export const PYTHON_NAME = /^[a-z_][a-z0-9_]*$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const KEYWORDS = new Set('false none true and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case type'.split(' '));
/**
 * The modules of the Python standard library (`sys.stdlib_module_names` of Python 3.13, small letters only). A module
 * with one of these names hides the module of the library: `python json.py` imports the file itself for `import json`.
 */
const STDLIB = new Set(
  [
  'abc antigravity argparse array ast asyncio atexit base64 bdb binascii bisect builtins bz2 calendar cmath',
  'cmd code codecs codeop collections colorsys compileall concurrent configparser contextlib contextvars',
  'copy copyreg csv ctypes curses dataclasses datetime dbm decimal difflib dis doctest email encodings',
  'ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc',
  'genericpath getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib',
  'importlib inspect io ipaddress itertools json keyword linecache locale logging lzma mailbox marshal math',
  'mimetypes mmap modulefinder msvcrt multiprocessing netrc nt ntpath nturl2path numbers opcode operator',
  'optparse os pathlib pdb pickle pickletools pkgutil platform plistlib poplib posix posixpath pprint',
  'profile pstats pty pwd py_compile pyclbr pydoc pydoc_data pyexpat queue quopri random re readline',
  'reprlib resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site',
  'smtplib socket socketserver sqlite3 sre_compile sre_constants sre_parse ssl stat statistics string',
  'stringprep struct subprocess symtable sys sysconfig syslog tabnanny tarfile tempfile termios textwrap',
  'this threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle',
  'turtledemo types typing unicodedata unittest urllib uuid venv warnings wave weakref webbrowser winreg',
  'winsound wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo',
  ]
    .join(' ')
    .split(' '),
);
/** A name that a module cannot have: a word of Python, or the name of a module of the standard library. */
const RESERVED = (name: string) => KEYWORDS.has(name) || STDLIB.has(name);
/** The longest text in one string of the model data: a line of the module, and a cell of the Excel target. */
const CHUNK = 4000;

/** The Python runtime. Next to the compiled code it is the file python-runtime.py; in the sources it is python/runtime.py. */
export function loadPythonRuntime(): string {
  for (const file of [resolve(here, 'python-runtime.py'), resolve(here, 'python/runtime.py')]) if (existsSync(file)) return readFileSync(file, 'utf8');
  throw new Error('The Python runtime (python-runtime.py) is not built.');
}

/** The name of a module from the name of a file: "Price check.dmn" gives "price_check". */
export function moduleNameFor(file: string): string {
  let name = packageNameFor(file).replace(/[-.]+/g, '_');
  if (!/^[a-z_]/.test(name)) name = `m_${name}`;
  return RESERVED(name) ? `${name}_model` : name;
}

/** A Python string literal with ASCII only (a \u or \U escape for each other character). */
export function pyString(text: string): string {
  let out = '"';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === '"' || ch === '\\') out += `\\${ch}`;
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (cp >= 0x20 && cp < 0x7f) out += ch;
    else if (cp > 0xffff) out += `\\U${cp.toString(16).padStart(8, '0')}`;
    else out += `\\u${cp.toString(16).padStart(4, '0')}`;
  }
  return `${out}"`;
}

/** A text in parts of at most `size` characters, never between the two halves of a surrogate pair. */
function chunks(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    let end = Math.min(text.length, i + size);
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end--;
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}

// The general categories of Unicode, without Cs: the surrogates are one run of their own.
const CATEGORIES = 'Lu Ll Lt Lm Lo Mn Mc Me Nd Nl No Pc Pd Ps Pe Pi Pf Po Sm Sc Sk So Zs Zl Zp Cc Cf Co Cn'.split(' ');
let unicodeCache: { version: string; text: string } | undefined;

/**
 * The Unicode data of the JavaScript that runs the build, which is the engine that the module must equal: the general
 * category of each code point and the upper and lower case of each character. Python can know another version of
 * Unicode, so the module carries this data: `\p{...}` takes these categories, and `upper case`, `lower case` and the
 * flag `i` give null with a message for a character whose case letters are not the same in Python.
 *
 * The text: the categories as runs (`Cc1wZs1Po3...`: a category, then the length of the run in base 36), then `|`
 * and the upper case, then `|` and the lower case of each character that has one, as `gap:delta` (one character:
 * the gap from the character before and the distance to its case, in base 36) or `gap=a.b` (more characters), and
 * `token*n` for n same tokens in a row.
 */
export function engineUnicode(): { version: string; text: string } {
  if (unicodeCache) return unicodeCache;
  const parts: string[] = [];
  for (let start = 0; start < 0x110000; start += 4096) {
    const cps: number[] = [];
    for (let cp = start; cp < start + 4096; cp++) if (cp < 0xd800 || cp > 0xdfff) cps.push(cp);
    parts.push(String.fromCodePoint(...cps));
  }
  const all = parts.join('');
  // the code point at an index of `all`: the surrogates are not in it, and a code point above U+FFFF takes two units
  const at = (i: number) => (i < 0xd800 ? i : i < 0xf800 ? i + 0x800 : 0x10000 + ((i - 0xf800) >> 1));
  const runs: [number, number, string][] = [[0xd800, 0xdfff, 'Cs']];
  for (const category of CATEGORIES) for (const m of all.matchAll(new RegExp(`\\p{${category}}+`, 'gu'))) runs.push([at(m.index), at(m.index + m[0].length - 1), category]);
  runs.sort((a, b) => a[0] - b[0]);
  let next = 0;
  for (const [first, last] of runs) {
    if (first !== next) throw new Error(`The Unicode data of this JavaScript has no category for U+${next.toString(16).toUpperCase()}.`);
    next = last + 1;
  }
  const caseMap = (change: (s: string) => string): string => {
    const tokens: string[] = [];
    let before = 0;
    for (let cp = 0; cp < 0x110000; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const s = String.fromCodePoint(cp);
      const to = change(s);
      if (to === s) continue;
      const cps = [...to].map((c) => c.codePointAt(0)!);
      const gap = (cp - before).toString(36);
      tokens.push(cps.length === 1 ? `${gap}:${(cps[0] - cp).toString(36)}` : `${gap}=${cps.map((c) => c.toString(36)).join('.')}`);
      before = cp;
    }
    const out: string[] = [];
    for (let i = 0; i < tokens.length; ) {
      let j = i;
      while (j < tokens.length && tokens[j] === tokens[i]) j++;
      out.push(j - i > 1 ? `${tokens[i]}*${(j - i).toString(36)}` : tokens[i]);
      i = j;
    }
    return out.join(' ');
  };
  const categories = runs.map(([first, last, category]) => `${category}${(last - first + 1).toString(36)}`).join('');
  const version = (globalThis as { process?: { versions?: { unicode?: string } } }).process?.versions?.unicode ?? '';
  unicodeCache = { version, text: `${categories}|${caseMap((s) => s.toUpperCase())}|${caseMap((s) => s.toLowerCase())}` };
  return unicodeCache;
}

export interface PythonModule {
  /** The text of the module. */
  text: string;
  identity: DecisionIdentity;
}

/**
 * Lines of text as Python comments. A name in the model can hold a line break (&#10;): each line is a comment of
 * its own, so no text of the model becomes code. Other control characters (a null byte stops Python) become spaces.
 */
export function commentLines(lines: string[]): string[] {
  // eslint-disable-next-line no-control-regex
  return lines.flatMap((l) => l.split(/\r\n|[\r\n\u0085\u2028\u2029]/)).map((l) => `# ${l.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')}`.trimEnd());
}

/**
 * The text of the module: a header, the runtime, the name, version and identity, and the model as data in short
 * lines. `commandLine`: the lines that run `main()` when the file runs as a script (not in Excel).
 */
export function pythonModuleText(data: Record<string, unknown>, parts: { name: string; version: string; identity: DecisionIdentity; runtimePy: string; commandLine: boolean; header: string[] }): string {
  const { name, version, identity } = parts;
  const unicode = engineUnicode();
  const lines = [
    // Python reads a "coding" comment in the first two lines as the encoding of the file: this line is fixed, so a
    // name in the header cannot choose it
    '# -*- coding: utf-8 -*-',
    ...commentLines(parts.header),
    parts.runtimePy.replace(/\r\n?/g, '\n').trimEnd(),
    '',
    '',
    '# ---------------------------------------------------------------- the model (written by the build: do not change it)',
    '',
    `PACKAGE = {"name": ${pyString(name)}, "version": ${pyString(version)}}`,
    `IDENTITY = _json.loads(${pyString(JSON.stringify(identity))})`,
    '_U = []',
    ...chunks(unicode.text, CHUNK).map((c) => `_U.append(${pyString(c)})`),
    `_unicode_data(${pyString(unicode.version)}, ''.join(_U))`,
    'del _U',
    '_P = []',
    ...chunks(JSON.stringify(data), CHUNK).map((c) => `_P.append(${pyString(c)})`),
    "load(_json.loads(''.join(_P)))",
    'del _P',
  ];
  if (parts.commandLine) lines.push('', "if __name__ == '__main__':", '    raise SystemExit(main())');
  return lines.join('\n') + '\n';
}

/** Finds Python 3.9 or later: `DMN_PYTHON`, else python3, python or py. */
export function findPython(): { command: string; version: string } | undefined {
  const candidates = [process.env.DMN_PYTHON, 'python3', 'python', 'py'].filter((c): c is string => !!c && !!c.trim());
  for (const command of candidates) {
    const run = spawnSync(command, ['-c', 'import sys; print("%d.%d.%d" % sys.version_info[:3])'], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
    const version = run.status === 0 ? run.stdout.trim() : '';
    const [major, minor] = version.split('.').map(Number);
    if (major === 3 && minor >= 9) return { command, version };
  }
  return undefined;
}

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v ?? null));
const short = (v: unknown, most = 300) => {
  const t = JSON.stringify(v);
  return t.length > most ? `${t.slice(0, most)}…` : t;
};

/**
 * Runs the test cases in the module and in the engine, and compares status, results, missing inputs, reasons and
 * the full trace (each decision and each call of a function).
 * Each case runs for each decision of the module and each other decision of the model, with and without missing
 * inputs allowed. Gives the counts, `missing` when there is no Python, or the problem.
 */
export function checkPythonModule(moduleText: string, decider: Decider, cases: TestCaseLike[], now: string): { checked?: TranslationCheck; missing?: true; problem?: Problem } {
  const python = findPython();
  if (!python) return { missing: true };
  const decisions = [...decider.decisions.map((d) => d.name), ...decider.otherDecisions];
  const calls: { name: string; inputs: unknown; decision: string; now: string; allowMissing: boolean; explain: string }[] = [];
  for (const c of cases) if (c.inputs) for (const decision of decisions) for (const allowMissing of [false, true]) calls.push({ name: c.name, inputs: c.inputs, decision, now, allowMissing, explain: 'full' });
  if (!calls.length) return { checked: { calls: 0, python: python.version } };
  const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
  try {
    const file = join(dir, 'checked_module.py');
    writeFileSync(file, moduleText, 'utf8');
    writeFileSync(join(dir, 'cases.json'), JSON.stringify(calls), 'utf8');
    const run = spawnSync(python.command, ['-I', '-X', 'utf8', file, 'cases', join(dir, 'cases.json')], { encoding: 'utf8', maxBuffer: 1 << 29, timeout: 600_000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    if (run.status !== 0) {
      const why = (run.stderr || String(run.error ?? '')).trim().split('\n').slice(-6).join('\n');
      return { problem: { severity: 'error', path: 'python', message: `The Python module did not run its check (Python ${python.version}, exit code ${run.status ?? 'none'}): ${why}` } };
    }
    let outs: Record<string, unknown>[];
    try { outs = JSON.parse(run.stdout) as Record<string, unknown>[]; } catch { return { problem: { severity: 'error', path: 'python', message: `The Python module gave no valid JSON in its check: ${run.stdout.slice(0, 300)}` } }; }
    const diffs: string[] = [];
    let count = 0;
    calls.forEach((c, i) => {
      const engine = decider.decide(c.inputs, { decision: c.decision, now: c.now, allowMissing: c.allowMissing, explain: 'full' });
      const py = outs[i] ?? {};
      const a = plain({ status: engine.status, result: engine.result ?? null, needs: engine.needs?.map((n) => n.name) ?? null, why: engine.why ?? null, trace: engine.trace ?? null });
      const b = plain({ status: py.status, result: py.result ?? null, needs: (py.needs as { name: string }[] | undefined)?.map((n) => n.name) ?? null, why: py.why ?? null, trace: py.trace ?? null });
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      count++;
      if (diffs.length < 3) {
        const where = `test case "${c.name}", decision "${c.decision}"${c.allowMissing ? ', missing inputs allowed' : ''}`;
        const crash = py.status === 'crash' ? ` (${(py.problems as string[] | undefined)?.join(' ')})` : '';
        diffs.push(`${where}: the engine gives ${short(a)}, Python gives ${short(b)}${crash}`);
      }
    });
    if (count)
      return { problem: { severity: 'error', path: 'python', message: `The Python module does not give the results of the engine in ${count} of ${calls.length} calls: ${diffs.join('; ')}${count > 3 ? '; …' : ''}. This is a fault of @trohde/dmn: please report it with the model. Nothing was written.` } };
    return { checked: { calls: calls.length, python: python.version } };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Where matches, replace and split take the pattern and the flags: the name and the position of each. */
const PATTERN_ARGS: Record<string, [string, number, string | null, number]> = { matches: ['pattern', 1, 'flags', 2], replace: ['pattern', 1, 'flags', 3], split: ['delimiter', 1, null, -1] };

/** The patterns of matches, replace and split that the model data writes as text, with flags as text or none. */
export function literalPatterns(data: unknown): { pattern: string; flags: string | null }[] {
  const found = new Map<string, { pattern: string; flags: string | null }>();
  const text = (x: unknown) => (Array.isArray(x) && x[0] === 's' && typeof x[1] === 'string' ? (x[1] as string) : undefined);
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    if (!Array.isArray(n)) {
      for (const v of Object.values(n)) walk(v);
      return;
    }
    const fn = n[0] === '()' && Array.isArray(n[1]) && n[1][0] === 'v' && Array.isArray(n[2]) ? PATTERN_ARGS[String(n[1][1])] : undefined;
    if (fn) {
      const args = n[2] as unknown[];
      const names = Array.isArray(n[3]) ? (n[3] as unknown[]) : null;
      const arg = (name: string | null, at: number) => (name === null ? undefined : names ? args[names.indexOf(name)] : args[at]);
      const pattern = text(arg(fn[0], fn[1]));
      const f = arg(fn[2], fn[3]);
      const flags = f === undefined || (Array.isArray(f) && f[0] === '0') ? null : text(f);
      if (pattern !== undefined && flags !== undefined) found.set(JSON.stringify([pattern, flags]), { pattern, flags });
    }
    for (const v of n) walk(v);
  };
  walk(data);
  return [...found.values()];
}

/**
 * Compiles in Python each pattern that the model writes as text and that the engine takes. JavaScript takes a
 * look-behind of any length, (?<=a+), and Python does not: such a pattern stops the build, also when no test case
 * reaches it. Nothing to check, or no Python: undefined.
 */
export function checkPatterns(moduleText: string, data: unknown): Problem | undefined {
  const patterns = literalPatterns(data).filter((p) => typeof evaluateFeel('matches("", p, f)', { p: p.pattern, f: p.flags }).value === 'boolean');
  if (!patterns.length) return undefined;
  const python = findPython();
  if (!python) return undefined;
  const dir = mkdtempSync(join(tmpdir(), 'dmn-python-'));
  try {
    writeFileSync(join(dir, 'checked_module.py'), moduleText, 'utf8');
    writeFileSync(join(dir, 'patterns.json'), JSON.stringify(patterns.map((p) => [p.pattern, p.flags])), 'utf8');
    const code = [
      'import json, sys',
      'sys.path.insert(0, sys.argv[1])',
      'import checked_module as m',
      "with open(sys.argv[2], encoding='utf-8') as f: ps = json.load(f)",
      'out = [m._compile_regexp(p, fl) for p, fl in ps]',
      'print(json.dumps([x if isinstance(x, str) else None for x in out]))',
    ].join('\n');
    const run = spawnSync(python.command, ['-I', '-X', 'utf8', '-c', code, dir, join(dir, 'patterns.json')], { encoding: 'utf8', maxBuffer: 1 << 24, timeout: 120_000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let outs: (string | null)[] | undefined;
    try { outs = run.status === 0 ? (JSON.parse(run.stdout) as (string | null)[]) : undefined; } catch { outs = undefined; }
    if (!outs) {
      const why = (run.stderr || String(run.error ?? '')).trim().split('\n').slice(-6).join('\n');
      return { severity: 'error', path: 'python', message: `The Python module did not run the check of its patterns (Python ${python.version}, exit code ${run.status ?? 'none'}): ${why}` };
    }
    const refused = outs.filter((o): o is string => typeof o === 'string');
    if (!refused.length) return undefined;
    return { severity: 'error', path: 'python', message: `Python cannot run ${refused.length === 1 ? 'a pattern' : `${refused.length} patterns`} of the model that the engine runs: ${refused.slice(0, 3).join(' ')}${refused.length > 3 ? ' …' : ''} Change the pattern, or use another target. Nothing was written.` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The parts of a build that the Python and Excel targets share: the model, its data, the identity, the check. */
export interface TranslatedBuild {
  decider: Decider;
  prepared: PreparedDecisions;
  serviceFile?: ServiceFile;
  servicePath?: string;
  service?: string;
  dmnPath: string;
  dmnXml: string;
  data: Record<string, unknown>;
  identity: DecisionIdentity;
  problems: Problem[];
  /** The build was asked for no test cases (`tests: false`, `--no-tests`): no check, and no warning about it. */
  noTests?: boolean;
}

/** Reads the model, the service file and the tests for a translated target, and makes the model data. */
export function prepareTranslated(input: Pick<PythonPackageInput, 'dmnPath' | 'dmnText' | 'imports' | 'tests' | 'now' | 'decisions' | 'service' | 'serviceFile'>): { build?: TranslatedBuild; failed?: Pick<PythonPackageResult, 'problems' | 'tests'> } {
  const fail = (message: string, path = '') => ({ failed: { problems: [{ severity: 'error' as const, path, message }] } });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.dmnText === undefined && !existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const dmnXml = input.dmnText ?? readModelText(dmnPath);
  const problems: Problem[] = [];
  let serviceFile: ServiceFile | undefined;
  const servicePath = input.serviceFile === false ? undefined : serviceFileOf(dmnPath);
  if (servicePath) {
    const read = readServiceFile(servicePath);
    if (!read.file) return { failed: { problems: read.problems } };
    problems.push(...read.problems);
    serviceFile = read.file;
  }
  const serviceOfFile = input.service === undefined && !input.decisions?.length ? serviceFile?.service : undefined;
  const service = input.service ?? serviceOfFile;
  const ready = prepareDecisions({ dmnPath, dmnXml, ...(input.imports ? { imports: input.imports } : {}), ...(input.decisions ? { decisions: input.decisions } : {}), ...(service !== undefined ? { service } : {}), ...(input.tests !== undefined ? { tests: input.tests } : {}), ...(input.now !== undefined ? { now: input.now } : {}) });
  if (!ready.prepared) {
    const failed = serviceOfFile === undefined ? ready.failed.problems : ready.failed.problems.map((p) => (p.path === 'service' ? { ...p, path: 'service.yaml/service', message: `${servicePath}: ${p.message}` } : p));
    return { failed: { ...(ready.failed.tests ? { tests: ready.failed.tests } : {}), problems: [...problems, ...failed] } };
  }
  const prepared = ready.prepared;
  const { decider } = prepared;
  problems.push(...prepared.problems);
  const made = pythonModelData(decider.model, decider, prepared.imports.map((i) => i.text));
  if (!made.data) return { failed: { problems: [...problems, ...made.problems.map((message) => ({ severity: 'error' as const, path: 'model', message }))] } };
  const identity = identityOf({
    model: { name: decider.model.name, namespace: decider.model.namespace, ...(serviceFile?.version ? { version: serviceFile.version } : {}), sha256: textHash(dmnXml) },
    // each model that it imports, as the JavaScript package names them (since 1.24)
    imports: prepared.imports.map((imp) => {
      const parsed = parseDmn(imp.text).model;
      return { ...(parsed?.name ? { name: parsed.name } : {}), namespace: (imp as { namespace?: string }).namespace ?? parsed?.namespace ?? '', sha256: textHash(imp.text) };
    }),
    ...(service !== undefined ? { service } : {}),
    engine: ENGINE_VERSION,
    builtWith: WIZARD_VERSION,
  });
  return { build: { decider, prepared, ...(serviceFile ? { serviceFile } : {}), ...(servicePath ? { servicePath } : {}), ...(service !== undefined ? { service } : {}), dmnPath, dmnXml, data: made.data, identity, problems, ...(input.tests === false ? { noTests: true } : {}) } };
}

/** The check of a translated target, as the result of the build gives it: a problem stops the build. */
export function checkTranslated(build: TranslatedBuild, moduleText: string): { checked?: TranslationCheck; problem?: Problem } {
  const { prepared } = build;
  const patterns = checkPatterns(moduleText, build.data);
  if (patterns) return { problem: patterns };
  const used = prepared.cases.filter((c) => c.inputs);
  if (!used.length) {
    // --no-tests: the user chose no check; the summary line says "no test cases (--no-tests)"
    if (!build.noTests) build.problems.push({ severity: 'warning', path: 'tests', message: 'The model has no test cases, so the build did not compare the Python code with the engine. Add test cases (<name>.tests.yaml, see "dmn help tests") to have the check.' });
    return {};
  }
  const outcome = checkPythonModule(moduleText, build.decider, used, prepared.now ?? new Date().toISOString().replace(/\.\d+Z$/, 'Z'));
  if (outcome.problem) return { problem: outcome.problem };
  if (outcome.missing) {
    build.problems.push({ severity: 'warning', path: 'python', message: 'There is no Python 3.9 or later on this computer (python3, python or py; or set DMN_PYTHON to its path), so the build did not compare the Python code with the engine on the test cases. Build on a computer with Python to have the check.' });
    return {};
  }
  return { ...(outcome.checked ? { checked: outcome.checked } : {}) };
}

const rel = (outDir: string, path: string) => relative(outDir, path).split('\\').join('/') || basename(path);
const arg = (text: string) => (/^[\w./@:-]+$/.test(text) ? text : `"${text.replace(/"/g, '\\"')}"`);

/** The command that builds the target again from its folder, with the options of this build. */
export function rebuildCommand(target: string, outDir: string, dmnPath: string, input: { name?: string; service?: string; decisions?: string[]; tests?: string | false; now?: string }, out = '.'): string {
  return [
    'npx @trohde/dmn build',
    arg(rel(outDir, dmnPath)),
    `--target ${target} --out ${arg(out)}`,
    ...(input.name !== undefined ? [`--name ${arg(input.name)}`] : []),
    ...(input.service !== undefined ? [`--service ${arg(input.service)}`] : []),
    ...[...new Set(input.decisions ?? [])].map((d) => `--decision ${arg(d)}`),
    ...(input.tests === false ? ['--no-tests'] : input.tests !== undefined ? [`--tests ${arg(rel(outDir, resolve(input.tests)))}`] : []),
    ...(input.now ? [`--now ${input.now}`] : []),
  ].join(' ');
}

/** The inputs of the first test case for the first decision of the module, as an example. */
function exampleInputs(decider: Decider, cases: TestCaseLike[]): Record<string, unknown> | undefined {
  const info = decider.decisions[0];
  const names = new Set([...info.inputs.map((i) => i.name), ...info.inputs.flatMap((i) => i.fromDecision?.inputs ?? [])]);
  return cases.find((c) => c.inputs && Object.keys(c.inputs).some((k) => names.has(k)))?.inputs;
}

function readmeText(decider: Decider, name: string, version: string, identity: DecisionIdentity, rebuild: string, example: boolean): string {
  const one = decider.decisions.length === 1;
  const names = decider.decisions.map((d) => `"${d.name}"`);
  const first = decider.decisions[0];
  const decision = one ? '' : `, decision=${pyString(first.name)}`;
  const cli = one ? '' : ` --decision "${first.name}"`;
  return `${MARK}
# ${name}

The ${one ? 'decision' : 'decisions'} ${names.join(', ')} of the DMN model "${decider.model.name}"${identity.model.version ? ` (version ${identity.model.version})` : ''} as a Python module. Version ${version}.

One file, \`${name}.py\`: Python 3.9 or later, the standard library only. No pip install, no network, no Workbench. It holds the FEEL runtime of DMN Workbench in Python and the model as data.

The runtime is not the decision engine of DMN Workbench but a port of it. So each build runs the test cases of the model in this module and in the engine (each case for each decision, with and without missing inputs allowed), and stops when the status, a result, the missing inputs or a reason is not the same. The build needs Python 3.9 or later on its computer for this check; without Python it gives a warning.

## Use it in a program

\`\`\`python
import ${name}

outcome = ${name}.decide({...}${decision})
if outcome["status"] == "decided":
    print(outcome["result"], outcome["why"])
\`\`\`

- \`decide(inputs, decision=None, explain="brief", allow_missing=False, now=None)\` gives a dict: \`status\` (decided, needs-input or error), \`result\` (each result by name), \`why\` (one line for each step; \`explain="full"\` gives every step), \`needs\` (the inputs to give), \`problems\`.
- Numbers are \`Decimal\`, as in DMN. \`${name}.json_text(outcome)\` writes JSON with each number as its exact digits.
- \`now\`: the time for \`now()\` and \`today()\`, as ISO text with a time zone offset, for example \`2026-12-11T10:00:00Z\`. Default: the time of the call.
- \`describe()\` gives the decisions, their inputs and results, each with a JSON Schema.
- \`IDENTITY\`: the model, its version and SHA-256, the service, the engine. Keep it with each decision that you record.

## Use it from the command line

\`\`\`
python ${name}.py decide ${example ? 'examples/inputs.json' : 'inputs.json'}${cli}
python ${name}.py decide - --explain full < inputs.json
python ${name}.py describe
\`\`\`

Exit code: 0 decided, 1 needs inputs or an error of the decision, 2 a wrong command line or file.

## Change the decision

Change the model in DMN Workbench, then build this folder again: in this folder, run \`${rebuild}\`. Do not change \`${name}.py\`: the next build writes it again.

The runtime is a port of the DMN engine of [DMN Workbench](https://github.com/ThomasRohde/dmn-workbench), MIT licence.
`;
}

/** Builds the Python module. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildPythonPackage(input: PythonPackageInput): Promise<PythonPackageResult> {
  const fail = (message: string, path = ''): PythonPackageResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  // the name and the folder first: a wrong option stops the build before the tests run
  let fromFile: { name?: string } = {};
  let servicePath: string | undefined;
  if (input.serviceFile !== false && existsSync(dmnPath)) {
    servicePath = serviceFileOf(dmnPath);
    if (servicePath) fromFile = readServiceFile(servicePath).file?.targets?.python ?? {};
  }
  const name = input.name ?? fromFile.name ?? moduleNameFor(dmnPath);
  if (!PYTHON_NAME.test(name) || KEYWORDS.has(name) || name.length > 64) {
    const ofFile = input.name === undefined && fromFile.name !== undefined;
    return fail(`${ofFile ? `${servicePath}: "targets.python.name": ` : ''}The name "${name}" is not a valid name of a Python module: use small letters (a to z), digits and _, not a digit first and not a word of Python, at most 64 characters, for example "price_check".`, ofFile ? 'service.yaml/targets.python.name' : 'name');
  }
  if (STDLIB.has(name)) {
    const ofFile = input.name === undefined && fromFile.name !== undefined;
    return fail(`${ofFile ? `${servicePath}: "targets.python.name": ` : ''}The name "${name}" is the name of a module of the Python standard library. A module with this name hides that module, and the runtime cannot import it. Use another name, for example "${name}_model".`, ofFile ? 'service.yaml/targets.python.name' : 'name');
  }
  const noOut = emptyOut(input.outDir);
  if (noOut) return { ok: false, problems: [noOut] };
  const outDir = resolve(input.outDir ?? resolve(dirname(dmnPath), `${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}-python`));
  if (existsSync(outDir) && !statSync(outDir).isDirectory()) return fail(`The folder "${outDir}" is a file. Give a folder with --out.`, 'out');

  const ready = prepareTranslated(input);
  if (!ready.build) return { ok: false, ...ready.failed! };
  const build = ready.build;
  const { decider, prepared } = build;

  // the version: given, else of the service file, else of the module that is there
  const modulePath = resolve(outDir, `${name}.py`);
  let oldVersion: string | undefined;
  if (existsSync(modulePath)) oldVersion = /^PACKAGE = \{"name": "[^"]*", "version": "([^"]+)"\}$/m.exec(readFileSync(modulePath, 'utf8'))?.[1];
  const version = (input.version ?? build.serviceFile?.version ?? oldVersion ?? '1.0.0').trim();
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0 (three numbers with no leading zero).`, 'version');

  let runtimePy: string;
  try { runtimePy = input.runtimePy ?? loadPythonRuntime(); } catch (e) { return fail((e as Error).message); }
  const header = [
    `${name} ${version}: the ${decider.decisions.length === 1 ? 'decision' : 'decisions'} ${decider.decisions.map((d) => `"${d.name}"`).join(', ')} of the DMN model "${decider.model.name}" as a Python module.`,
    `Written by @trohde/dmn ${WIZARD_VERSION}. Python 3.9 or later, standard library only. Do not change this file: build it again.`,
    `Use: import ${name}; ${name}.decide({...})    or    python ${name}.py decide inputs.json    (python ${name}.py --help)`,
    '',
  ];
  const text = pythonModuleText(build.data, { name, version, identity: build.identity, runtimePy, commandLine: true, header });
  const check = checkTranslated(build, text);
  if (check.problem) return { ok: false, problems: [...build.problems, check.problem] };

  const files: { path: string; text: string }[] = [];
  const put = (path: string, t: string) => files.push({ path: resolve(outDir, path), text: t.replace(/\r\n/g, '\n') });
  put(`${name}.py`, text);
  const example = exampleInputs(decider, prepared.cases);
  if (example) put('examples/inputs.json', JSON.stringify(example, null, 2) + '\n');
  const rebuild = rebuildCommand('python', outDir, dmnPath, input);
  const readme = resolve(outDir, 'README.md');
  if (!existsSync(readme) || readFileSync(readme, 'utf8').startsWith(MARK)) put('README.md', readmeText(decider, name, version, build.identity, rebuild, !!example));
  else build.problems.push({ severity: 'warning', path: 'README.md', message: 'README.md was kept: it was not written by @trohde/dmn.' });

  // the example of an earlier build holds a test case: with no cases now (--no-tests), it must not stay (since 1.27.2)
  const oldExample = resolve(outDir, 'examples', 'inputs.json');
  // the folder goes too when the example was its only file
  const isFile = (p: string) => existsSync(p) && statSync(p).isFile();
  const stale = !example && isFile(oldExample) ? [readdirSync(dirname(oldExample)).length === 1 ? dirname(oldExample) : oldExample] : [];
  if (stale.length) build.problems.push({ severity: 'warning', path: 'examples', message: 'The build removed examples/inputs.json of an earlier build: this build does not write it, and it held a test case of that build.' });
  const done = writeOutputFolder(outDir, files, stale, prepared.reads);
  if (!done.files) return { ok: false, problems: [done.problem] };
  return { ok: true, problems: build.problems, outDir, name, version, files: done.files, decisions: decider.decisions.map((d) => d.name), ...(prepared.tests ? { tests: prepared.tests } : {}), ...(check.checked ? { checked: check.checked } : {}) };
}
