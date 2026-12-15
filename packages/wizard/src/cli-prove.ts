/**
 * `dmn prove <model.dmn>`: proves with Lean 4 that each decision table does what its hit policy asks, for all
 * input values. It writes a Lean project (prove.ts makes the files), runs Lean when it is installed, and compares
 * each result with the gap check of the workbench. The format of the result is in docs/prove.md.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { CliIo } from './cli';
import { findImportedFiles, readModelText } from './model-files';
import { DMN_LEAN, LEAN_TOOLCHAIN, leanProject, type ProofExample, type TableProof } from './prove';
import { requireFile, UsageError } from './cli-source';
import { WIZARD_VERSION } from './version';

const VALUE_OPTIONS = ['--out', '--decision', '--lake', '--timeout'];
const FLAGS = ['--json', '--empty', '--no-run'];

/** The result of one table, as the command reports it. */
export type ProveStatus = 'proved' | 'gap' | 'overlap' | 'not-proved' | 'no-duty' | 'not-translated' | 'not-run' | 'timeout' | 'error';

export interface ProveResult {
  id: string;
  name: string;
  element: 'decision' | 'bkm';
  hitPolicy: string;
  aggregation?: string;
  rules: number;
  duty: TableProof['duty'];
  status: ProveStatus;
  /** The gap check of the workbench. */
  workbench: TableProof['workbench'];
  /** True when Lean and the gap check say the same. Left out when there is nothing to compare. */
  agrees?: boolean;
  /** The theorems that Lean proved. */
  theorems?: string[];
  /** The gaps and overlaps, each checked by Lean. */
  examples?: (ProofExample & { confirmed?: boolean })[];
  reason?: string;
  /** The first error of Lean. */
  error?: string;
  file?: string;
  seconds?: number;
  notes?: string[];
}

interface Parsed { file: string; options: Record<string, string>; decisions: string[] }

function parse(args: string[]): Parsed {
  const files: string[] = [];
  const options: Record<string, string> = Object.create(null);
  const decisions: string[] = [];
  let rest = false;
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (rest || !value.startsWith('-') || value === '-') { files.push(value); continue; }
    if (value === '--') { rest = true; continue; }
    const at = value.indexOf('=');
    const key = at < 0 ? value : value.slice(0, at);
    if (FLAGS.includes(key)) {
      if (at >= 0) throw new UsageError(`${key} takes no value.`);
      options[key] = 'true';
      continue;
    }
    if (!VALUE_OPTIONS.includes(key)) throw new UsageError(`Unknown option "${key}" for prove.`);
    const arg = at < 0 ? args[++i] : value.slice(at + 1);
    if (!arg?.trim() || (at < 0 && /^--/.test(arg))) throw new UsageError(`${key} needs a value.`);
    if (key === '--decision') { decisions.push(arg); continue; }
    if (Object.hasOwn(options, key)) throw new UsageError(`Give ${key} only once.`);
    options[key] = arg;
  }
  if (files.length !== 1) throw new UsageError(files.length ? 'Give one model.' : 'Give a DMN file.');
  if (options['--no-run'] && !options['--out']) throw new UsageError('--no-run needs --out <folder>: without Lean, the project is the only result.');
  if (options['--timeout'] !== undefined && !(/^\d+$/.test(options['--timeout']) && Number(options['--timeout']) > 0)) throw new UsageError('--timeout takes a whole number of seconds above 0.');
  return { file: files[0], options, decisions };
}

/** The first line of Dmn.lean that `dmn prove` writes: a folder with it is a folder of `dmn prove`. */
const MARK = DMN_LEAN.split('\n').slice(0, 3).join('\n');

/** Makes the output folder ready: a new folder, an empty folder or a folder of an earlier `dmn prove`. */
function prepareFolder(folder: string, model: string): void {
  const full = resolve(folder);
  const way = relative(full, model);
  if (way && !way.startsWith('..') && !isAbsolute(way)) throw new UsageError(`The folder "${full}" holds the model. Give another folder for the Lean project.`);
  if (existsSync(full)) {
    if (!statSync(full).isDirectory()) throw new UsageError(`"${full}" is a file. Give a folder for the Lean project.`);
    const names = readdirSync(full);
    const ours = names.includes('Dmn.lean') && readFileSync(join(full, 'Dmn.lean'), 'utf8').startsWith(MARK);
    if (names.length && !ours) throw new UsageError(`The folder "${full}" has other files. Give a new or an empty folder: dmn prove replaces the files in it.`);
    // the files of the earlier run; the build cache (.lake) stays
    rmSync(join(full, 'Proofs'), { recursive: true, force: true });
  }
  mkdirSync(full, { recursive: true });
}

/** Finds the program lake: the option, the PATH, or the folder of elan in the home folder. */
function findLake(option: string | undefined, cwd: string): { lake: string; version: string } | { problem: string } {
  const exe = process.platform === 'win32' ? 'lake.exe' : 'lake';
  const tries = option ? [option] : ['lake', join(homedir(), '.elan', 'bin', exe)];
  for (const lake of tries) {
    const run = spawnSync(lake, ['--version'], { cwd, encoding: 'utf8', windowsHide: true, timeout: 30 * 60 * 1000 });
    if (run.error || run.status !== 0) continue;
    const version = /Lean version v?(\d+\.\d+\.\d+[^\s)]*)/i.exec(`${run.stdout}${run.stderr}`)?.[1] ?? `${run.stdout}`.trim();
    return { lake, version };
  }
  return { problem: option ? `The program "${option}" does not run as lake.` : 'Lean is not installed (no "lake" program). Install it from https://lean-lang.org/install, or give --lake <path>.' };
}

/** Runs a program and gives its output. Never throws. */
function run(program: string, args: string[], cwd: string, seconds: number): Promise<{ code: number | null; output: string; timedOut: boolean; seconds: number }> {
  const started = Date.now();
  return new Promise((done) => {
    let output = '';
    let timedOut = false;
    const child = spawn(program, args, { cwd, windowsHide: true });
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, seconds * 1000);
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('error', (e) => { clearTimeout(timer); done({ code: null, output: `${output}${e.message}`, timedOut, seconds: (Date.now() - started) / 1000 }); });
    child.on('close', (code) => { clearTimeout(timer); done({ code, output, timedOut, seconds: (Date.now() - started) / 1000 }); });
  });
}

/** The lines (from 1) of the errors of Lean, with the first line of each message. */
function errorsOf(output: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  const lines = output.split(/\r?\n/);
  lines.forEach((text, i) => {
    const m = /^(?:.*[\\/])?[^\\/]+\.lean:(\d+):\d+: error: ?(.*)$/.exec(text);
    // a message such as that of #guard starts on the next line
    if (m) out.push({ line: Number(m[1]), text: (m[2].trim() || lines[i + 1] || '').trim() });
  });
  return out;
}

/** The result of one table from the output of Lean. */
function resultOf(t: TableProof, ran?: { code: number | null; output: string; timedOut: boolean; seconds: number }): ProveResult {
  const base: ProveResult = {
    id: t.id, name: t.name, element: t.element, hitPolicy: t.hitPolicy, ...(t.aggregation ? { aggregation: t.aggregation } : {}), rules: t.rules, duty: t.duty,
    status: 'not-run', workbench: t.workbench, ...(t.file ? { file: t.file } : {}), ...(t.notes.length ? { notes: t.notes } : {}),
  };
  if (t.reason) return { ...base, status: 'not-translated', reason: t.reason };
  const examples: (ProofExample & { confirmed?: boolean })[] = t.examples.map((e) => ({ ...e }));
  if (!ran) return { ...base, status: t.duty.length ? 'not-run' : 'no-duty', ...(examples.length ? { examples } : {}) };
  base.seconds = Math.round(ran.seconds * 100) / 100;
  if (ran.timedOut) return { ...base, status: 'timeout', error: 'Lean did not end in the time limit (--timeout).' };
  const errors = errorsOf(ran.output);
  if (ran.code !== 0 && !errors.length) return { ...base, status: 'error', error: ran.output.trim().split('\n').slice(0, 3).join(' ') || `Lean stopped with code ${ran.code}.` };
  const failed = (from: number, to: number) => errors.find((e) => e.line >= from && e.line <= to);
  const inParts = (e: { line: number }) => t.parts.some((p) => e.line >= p.from && e.line <= p.to);
  const outside = errors.find((e) => !inParts(e));
  const check = t.parts.find((p) => p.kind === 'check');
  const checkError = check && failed(check.from, check.to);
  if (outside || checkError) {
    const e = outside ?? checkError!;
    if (checkError && !outside) {
      const cell = /--\s*(.*)$/.exec(t.text?.split('\n')[checkError.line - 1] ?? '')?.[1];
      return { ...base, status: 'error', error: `The translation check failed: Lean and the FEEL engine give different answers${cell ? ` for ${cell}` : ' for a cell'} (line ${checkError.line}). Please report it.` };
    }
    return { ...base, status: 'error', error: `Line ${e.line}: ${e.text}` };
  }
  if (!t.duty.length) return { ...base, status: 'no-duty' };
  if (examples.length) {
    for (const e of examples) {
      const part = t.parts.find((p) => p.name === e.theorem)!;
      e.confirmed = !failed(part.from, part.to);
    }
    const all = examples.every((e) => e.confirmed);
    const kind = examples.some((e) => e.kind === 'gap') ? 'gap' : 'overlap';
    return { ...base, status: all ? kind : 'error', examples, agrees: all, ...(all ? {} : { error: `Lean does not confirm the example of the gap check: ${examples.find((e) => !e.confirmed)!.description}` }) };
  }
  const duties = t.parts.filter((p) => p.kind === 'duty');
  const proved = duties.filter((p) => !failed(p.from, p.to)).map((p) => p.name);
  const agrees = t.workbench.status === 'unknown' ? undefined : (proved.length === duties.length) === (t.workbench.status === 'complete');
  if (proved.length === duties.length) return { ...base, status: 'proved', theorems: proved, ...(agrees === undefined ? {} : { agrees }) };
  const first = duties.map((p) => failed(p.from, p.to)).find(Boolean)!;
  return { ...base, status: 'not-proved', ...(proved.length ? { theorems: proved } : {}), ...(agrees === undefined ? {} : { agrees }), error: `Line ${first.line}: ${first.text}` };
}

const DUTY_WORDS: Record<string, string> = {
  unique: 'exactly one rule matches each input',
  complete: 'one rule or more matches each input',
  noOverlap: 'at most one rule matches each input',
  sameOutput: 'rules that match together give the same output',
};

function textReport(model: string, lean: { version: string } | undefined, results: ProveResult[], options: { empty: boolean; out?: string; nested: { name: string }[]; problem?: string }): string {
  const lines = [`${model}${lean ? ` · Lean ${lean.version}` : ''}${options.empty ? ' · inputs can be empty' : ''} · ${results.length} decision table${results.length === 1 ? '' : 's'}`];
  const label: Record<ProveStatus, string> = { proved: 'proved', gap: 'gap', overlap: 'overlap', 'not-proved': 'NOT PROVED', 'no-duty': 'no proof', 'not-translated': 'not done', 'not-run': 'not run', timeout: 'TIME OUT', error: 'ERROR' };
  for (const r of results) {
    const head = `  ${label[r.status].padEnd(11)} ${r.name} (${r.hitPolicy}${r.aggregation ? ` ${r.aggregation}` : ''})`;
    switch (r.status) {
      case 'proved':
        lines.push(`${head}: ${r.duty.map((d) => DUTY_WORDS[d]).join(', and ')}.${r.agrees === undefined ? ` The gap check cannot check it: ${r.workbench.reason ?? r.workbench.summary}.` : ''}`);
        break;
      case 'gap':
      case 'overlap':
        lines.push(`${head}: ${r.examples!.length === 1 ? 'Lean confirms the example of the gap check' : `Lean confirms the ${r.examples!.length} examples of the gap check`}.`);
        for (const e of r.examples!) lines.push(`              ${e.description}`);
        break;
      case 'not-proved':
        lines.push(`${head}: Lean found no proof that ${r.duty.map((d) => DUTY_WORDS[d]).join(', and ')}.${r.agrees === false ? ` The gap check says "${r.workbench.summary}": they do not agree.` : r.workbench.status === 'problems' ? ` The gap check says "${r.workbench.summary}".` : ''}`);
        lines.push(`              ${r.error}`);
        break;
      case 'no-duty':
        lines.push(`${head}: the hit policy${r.duty.length ? '' : ` ${r.hitPolicy === 'UNIQUE' || r.hitPolicy === 'FIRST' || r.hitPolicy === 'PRIORITY' || r.hitPolicy === 'ANY' ? 'and the default output allow gaps' : 'allows gaps and overlaps'}`}. Nothing to prove.`);
        break;
      case 'not-translated':
        lines.push(`${head}: ${r.reason}`);
        break;
      case 'not-run':
        lines.push(`${head}: written, not run.`);
        break;
      default:
        lines.push(`${head}: ${r.error}`);
    }
    for (const note of r.notes ?? []) lines.push(`              Note: ${note}`);
  }
  for (const n of options.nested) lines.push(`  ${'not done'.padEnd(11)} ${n.name}: the decision table is inside another expression. The gap check does not check it either.`);
  const count = (s: ProveStatus) => results.filter((r) => r.status === s).length;
  const parts = ([['proved', 'proved'], ['gap', 'with a gap'], ['overlap', 'with an overlap'], ['not-proved', 'not proved'], ['no-duty', 'with nothing to prove'], ['not-translated', 'not translated'], ['not-run', 'not run'], ['timeout', 'out of time'], ['error', 'with an error']] as const)
    .filter(([s]) => count(s)).map(([s, w]) => `${count(s)} ${w}`);
  lines.push('', `${parts.join(', ') || 'No decision tables'}.`);
  const skipped = count('not-translated');
  if (skipped) lines.push(`Lean did not check the ${skipped === 1 ? 'table that is' : `${skipped} tables that are`} not translated.`);
  const disagree = results.filter((r) => r.agrees === false);
  if (disagree.length) lines.push(`Lean and the gap check of the workbench do not agree on ${disagree.map((r) => `"${r.name}"`).join(', ')}.`);
  else if (results.some((r) => r.agrees)) lines.push('Lean and the gap check of the workbench agree on each table that both can check.');
  if (options.problem) lines.push(options.problem);
  if (options.out) lines.push(`The Lean project is in ${options.out}. Run "lake build" there to check it again.`);
  return lines.join('\n');
}

export async function runProve(args: string[], io: CliIo): Promise<number> {
  const json = args.slice(0, args.includes('--') ? args.indexOf('--') : args.length).includes('--json');
  try {
    const { file, options, decisions } = parse(args);
    const model = requireFile(file);
    if (!/\.(dmn|xml)$/i.test(model)) throw new UsageError(`"${file}" must be a DMN file (.dmn).`);
    const dmnXml = readModelText(model);
    const imports = findImportedFiles(dmnXml, model).map((i) => i.text);
    const empty = !!options['--empty'];
    const project = leanProject({ dmnXml, imports, empty, decisions, source: basename(model) });
    if (decisions.length) {
      const known = new Set(project.tables.flatMap((t) => [t.name, t.id]).concat(project.nested.flatMap((n) => [n.name, n.id])));
      const missing = decisions.filter((d) => !known.has(d));
      if (missing.length) throw new UsageError(`No decision table for ${missing.map((d) => `"${d}"`).join(', ')}. Run "dmn inspect ${basename(file)}" for the decisions.`);
    }
    const keep = options['--out'];
    if (keep) prepareFolder(keep, model);
    const folder = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'dmn-prove-'));
    try {
      for (const [path, text] of Object.entries(project.files)) {
        const target = join(folder, ...path.split('/'));
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, text);
      }
      let lean: { lake: string; version: string } | undefined;
      let problem: string | undefined;
      const ran = new Map<string, Awaited<ReturnType<typeof run>>>();
      if (!options['--no-run'] && project.tables.some((t) => t.module)) {
        if (!json) io.err('Starting Lean. The first run can install the Lean version of the project.');
        const found = findLake(options['--lake'], folder);
        if ('problem' in found) problem = found.problem;
        else {
          lean = found;
          const library = await run(found.lake, ['build', 'Dmn'], folder, 30 * 60);
          if (library.code !== 0) problem = `Lean could not build the library Dmn.lean: ${library.output.trim().split('\n').slice(-3).join(' ')}`;
          else {
            const seconds = Number(options['--timeout'] ?? 300);
            const queue = project.tables.filter((t) => t.file);
            const workers = Math.max(1, Math.min(queue.length, availableParallelism()));
            await Promise.all(Array.from({ length: workers }, async () => {
              for (let t = queue.shift(); t; t = queue.shift()) ran.set(t.id, await run(found.lake, ['env', 'lean', t.file!], folder, seconds));
            }));
          }
        }
      }
      const results = project.tables.map((t) => resultOf(t, ran.get(t.id)));
      const bad = results.some((r) => ['gap', 'overlap', 'not-proved', 'timeout', 'error'].includes(r.status) || r.agrees === false);
      const ok = !bad && !problem;
      if (json) {
        io.out(JSON.stringify({
          ok, model: basename(model), version: WIZARD_VERSION, toolchain: LEAN_TOOLCHAIN, empty,
          lean: lean ? { version: lean.version } : null, ...(keep ? { out: folder } : {}), ...(problem ? { problem } : {}),
          tables: results, nested: project.nested,
        }, null, 2));
      } else {
        io.out(textReport(basename(model), lean, results, { empty, out: keep ? folder : undefined, nested: project.nested, problem }));
      }
      if (options['--no-run']) return 0;
      return ok ? 0 : 1;
    } finally {
      if (!keep) rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    }
  } catch (e) {
    const message = (e as Error).message.split('\n')[0];
    const hint = 'Try \'dmn prove model.dmn\'. Run "dmn help prove" for the options.';
    if (json) io.out(JSON.stringify({ ok: false, problems: [message], hint }));
    else io.err(`${message}\n${hint}`);
    return e instanceof UsageError ? 2 : 1;
  }
}
