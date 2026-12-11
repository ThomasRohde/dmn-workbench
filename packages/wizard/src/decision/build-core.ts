/**
 * The parts that every target built from the decisions of a model shares (Node only): read the model and its
 * imports, make the decider, run the test cases as a gate, and write a folder so that a build that fails leaves
 * nothing half new. The APM package (package.ts) uses them; a new target of this kind uses them too.
 */
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import YAML from 'yaml';
import { parseClock } from '@dmn-workbench/engine';
import { findImportedFiles } from '../model-files';
import type { Problem } from '../types';
import { createDecider, type Decider, type TestCaseLike } from './decider';

/**
 * A time as ISO text with a time zone offset, or a problem (since 1.17.5 also for a time with no offset, or a date
 * that does not exist). A YAML time without quotes can come as a Date.
 */
export function testClock(value: unknown, where: string): { now?: string; error?: string } {
  if (value === undefined || value === null) return {};
  const text = value instanceof Date ? value.toISOString() : typeof value === 'string' ? value.trim() : JSON.stringify(value);
  const clock = parseClock(text, where);
  if (clock.error !== undefined) return { error: clock.error.replace(`not ${JSON.stringify(text)}`, `not ${JSON.stringify(value)}`) };
  return { now: text };
}

/**
 * Reads a tests.yaml file into cases. A file that is not in the right form gives a problem. `now` at the top is
 * the time for `now()` and `today()` in all cases (the same in the workbench, `dmn-wizard test` and the package).
 */
export function readTestCases(text: string): { cases: TestCaseLike[]; now?: string; error?: string } {
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e) { return { cases: [], error: `The test file is not valid YAML: ${String((e as Error).message).split('\n')[0]}` }; }
  if (raw === null || raw === undefined) return { cases: [] };
  const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  // a list or a text at the top is a fault, as in the workbench: it must not pass the gate as "no cases"
  if (!isMap(raw)) return { cases: [], error: 'The test file must start with "cases:".' };
  const clock = testClock(raw.now, 'The test file is not in the right form: "now"');
  if (clock.error) return { cases: [], error: clock.error };
  const now = clock.now ? { now: clock.now } : {};
  const cases = raw.cases;
  if (cases === undefined || cases === null) return { cases: [], ...now };
  if (!Array.isArray(cases)) return { cases: [], error: 'The test file is not in the right form: "cases:" must be a list.' };
  // a case that is not a map is a fault of the file, as in the workbench: it must not pass the gate by going away
  const wrong = cases.findIndex((c) => !isMap(c));
  if (wrong >= 0) return { cases: [], error: `The test file is not in the right form: case ${wrong + 1} must have a name, inputs and expected values.` };
  return {
    ...now,
    cases: (cases as Record<string, unknown>[]).map((c, i) => ({
      name: String(c.name ?? `Case ${i + 1}`),
      inputs: isMap(c.inputs) ? c.inputs : {},
      expect: isMap(c.expect) ? c.expect : isMap(c.expected) ? c.expected : {},
    })),
  };
}

export interface DecisionModelInput {
  /** The DMN file (a full path). */
  dmnPath: string;
  /** The DMN XML text. */
  dmnXml: string;
  /** The imported models. Without it, the files next to the model (as for the wizard). */
  imports?: { path?: string; text: string }[];
  /** The decisions to offer, by name. Default: the decision services, else the top decisions. */
  decisions?: string[];
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. `false`: no test cases. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file. */
  now?: string;
}

/** The counts of a test run that passed the gate. */
export interface GateTests { total: number; passed: number; failed: number; skipped?: number }

/** A model that is ready for a build: its decider, and the test cases that all pass. */
export interface PreparedDecisions {
  decider: Decider;
  imports: { path?: string; text: string }[];
  /** The model or an import reads the clock (`now()`, `today()`): it gives other results on another day. */
  usesClock: boolean;
  cases: TestCaseLike[];
  /** The time of the test run, when one was given (option or test file). */
  now?: string;
  tests?: GateTests;
  /** Warnings. */
  problems: Problem[];
}

/**
 * Makes the decider of a model and runs its test cases. All cases must pass: a build must not make decisions that
 * its tests say are wrong. Gives `failed` with the problems (and the counts of the tests) when the build must stop.
 */
export function prepareDecisions(input: DecisionModelInput): { prepared: PreparedDecisions; failed?: undefined } | { prepared?: undefined; failed: { problems: Problem[]; tests?: GateTests } } {
  const fail = (message: string, path = '') => ({ failed: { problems: [{ severity: 'error' as const, path, message }] } });
  const { dmnPath, dmnXml } = input;
  const problems: Problem[] = [];
  const imports = input.imports ?? findImportedFiles(dmnXml, dmnPath);
  const made = createDecider({ dmnXml, imports: imports.map((i) => i.text), ...(input.decisions?.length ? { decisions: input.decisions } : {}) });
  if (!made.decider) {
    // a decision that the model does not have is a fault of the command line
    const named = new Set((input.decisions ?? []).map((d) => `"${d}" is not a decision`));
    return { failed: { problems: made.problems.map((message) => ({ severity: 'error', path: [...named].some((n) => message.startsWith(n)) ? 'decision' : '', message })) } };
  }
  const decider = made.decider;
  for (const message of made.warnings ?? []) problems.push({ severity: 'warning', path: '', message });

  // a model that reads the clock gives other results on another day
  const usesClock = [dmnXml, ...imports.map((i) => i.text)].some((t) => /\b(now|today)\s*\(/.test(t));

  // the test cases: all must pass, or there is no build
  let cases: TestCaseLike[] = [];
  let tests: GateTests | undefined;
  const given = testClock(input.now, '--now');
  if (given.error) return fail(given.error, 'now');
  let now = given.now;
  const testsPath = input.tests === false ? undefined : input.tests !== undefined ? resolve(input.tests) : [`${dmnPath.replace(/\.(dmn|xml)$/i, '')}.tests.yaml`, `${dmnPath.replace(/\.(dmn|xml)$/i, '')}.tests.yml`].find((p) => existsSync(p));
  if (testsPath) {
    if (!existsSync(testsPath)) return fail(`The test file "${input.tests}" does not exist.`, 'tests');
    const read = readTestCases(readFileSync(testsPath, 'utf8'));
    if (read.error) return fail(read.error, 'tests');
    cases = read.cases;
    now ??= read.now;
    // a model that reads the clock gives other results later: with no test time, `check` can fail one day
    if (!now && cases.length && usesClock)
      problems.push({ severity: 'warning', path: 'now', message: 'The model uses now() or today(), and the test file has no "now". The tests ran with the time of the build, and the package does not keep that time, so "decide.mjs check" can give another result later. Put "now: <time>" at the top of the test file, or build with --now.' });
    const outcome = decider.check(cases, now);
    tests = { total: outcome.total, passed: outcome.passed, failed: outcome.failed, ...(outcome.skipped ? { skipped: outcome.skipped } : {}) };
    if (outcome.failed) {
      const shown = outcome.cases.filter((c) => !c.pass).slice(0, 10).map((c) => {
        const why = [...(c.mismatches ?? []).map((m) => `${m.decision}: expected ${JSON.stringify(m.expected)}, got ${JSON.stringify(m.actual)}`), ...(c.problems ?? []).slice(0, 2)];
        return `"${c.name}"${why.length ? ` (${why.join('; ')})` : ''}`;
      });
      return { failed: { tests, problems: [{ severity: 'error', path: 'tests', message: `${outcome.failed} of ${outcome.total} test cases fail: ${shown.join(', ')}${outcome.failed > 10 ? ', …' : ''}. The cases run as decide.mjs runs them. A package must not make decisions that its tests say are wrong. Correct the model or the test cases, or build with no tests.` }] } };
    }
    if (outcome.skipped) problems.push({ severity: 'warning', path: 'tests', message: `${outcome.skipped} of ${outcome.total} test cases have no expected values: they do not test anything.` });
  }
  return { prepared: { decider, imports, usesClock, cases, ...(now ? { now } : {}), ...(tests ? { tests } : {}), problems } };
}

/** The files in a folder, by their path from that folder with "/". */
export function filesIn(dir: string, prefix = ''): string[] {
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch { return []; }
  return entries.flatMap((n) => {
    const full = resolve(dir, n);
    let folder = false;
    try { folder = statSync(full).isDirectory(); } catch { /* gone */ }
    return folder ? filesIn(full, `${prefix}${n}/`) : [`${prefix}${n}`];
  });
}

/** One file that a build writes: a full path and the text. */
export interface OutputFile { path: string; text: string }

/**
 * Writes the files of a build into its folder. First it removes the folders and files of `remove` (the parts that
 * belong to the build and are written again). Before anything is removed or written, every place must be writable,
 * so that a build that fails does not leave a folder that is half new. Gives the files as `{path, bytes}` with
 * paths from `outDir`, or a problem.
 */
export function writeOutputFolder(outDir: string, files: OutputFile[], remove: string[] = []): { files: { path: string; bytes: number }[]; problem?: undefined } | { files?: undefined; problem: Problem } {
  for (const path of [outDir, ...files.map((f) => f.path), ...remove]) {
    let at = path;
    while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
    try { accessSync(at, constants.W_OK); } catch { return { problem: { severity: 'error', path: 'write', message: `The build cannot write to "${at}": it is read-only or not yours. Nothing was written.` } }; }
  }
  const written: { path: string; bytes: number }[] = [];
  try {
    for (const path of remove) rmSync(path, { recursive: true, force: true });
    for (const f of files) {
      mkdirSync(dirname(f.path), { recursive: true });
      writeFileSync(f.path, f.text, 'utf8');
      written.push({ path: relative(outDir, f.path).split('\\').join('/'), bytes: Buffer.byteLength(f.text, 'utf8') });
    }
  } catch (e) {
    return { problem: { severity: 'error', path: 'write', message: `The package was not written completely: ${(e as Error).message}. Correct the cause and build again.` } };
  }
  return { files: written };
}
