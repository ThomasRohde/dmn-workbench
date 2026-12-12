/**
 * The parts that every target built from the decisions of a model shares (Node only): read the model and its
 * imports, make the decider, run the test cases as a gate, and write a folder so that a build that fails leaves
 * nothing half new. The APM package (package.ts) uses them; a new target of this kind uses them too.
 */
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import YAML from 'yaml';
import { parseClock } from '@dmn-workbench/engine';
import { findImportedFiles } from '../model-files';
import { companionFiles, overwriteProblem, placeProblem } from '../out-guard';
import type { Problem } from '../types';
import { createDecider, type Decider, type TestCaseLike } from './decider';
import { parseServiceFile, type ServiceFile } from './service-file';
export type { ServiceFile } from './service-file';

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

/** The keys of a test file, and of a case in it (docs/tests-file.md). The workbench keeps other keys; `dmn test` warns. */
export const TEST_FILE_KEYS = ['model', 'now', 'cases'];
export const TEST_CASE_KEYS = ['name', 'description', 'inputs', 'expect', 'expected'];

/**
 * Reads a tests.yaml file into cases. A file that is not in the right form gives a problem. `now` at the top is
 * the time for `now()` and `today()` in all cases (the same in the workbench, `dmn test` and the package).
 */
export function readTestCases(text: string): { cases: TestCaseLike[]; now?: string; error?: string; keys?: string[]; warnings?: string[] } {
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e) { return { cases: [], error: `The test file is not valid YAML: ${String((e as Error).message).split('\n')[0]}` }; }
  if (raw === null || raw === undefined) return { cases: [] };
  const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  // a list or a text at the top is a fault, as in the workbench: it must not pass the gate as "no cases"
  if (!isMap(raw)) return { cases: [], error: 'The test file must start with "cases:".' };
  const clock = testClock(raw.now, 'The test file is not in the right form: "now"');
  if (clock.error) return { cases: [], error: clock.error };
  // keys that are not used: a case under "tests:" or "outputs:" is not tested, and must not look as if it is
  const warnings: string[] = [];
  const unused = Object.keys(raw).filter((k) => !TEST_FILE_KEYS.includes(k));
  if (unused.length) warnings.push(`The test file has ${unused.length === 1 ? 'the key' : 'the keys'} ${unused.map((k) => `"${k}"`).join(', ')}, which a test run does not use. The keys of the file: model, now and cases.`);
  const now = { ...(clock.now ? { now: clock.now } : {}), keys: Object.keys(raw), ...(warnings.length ? { warnings } : {}) };
  const cases = raw.cases;
  if (cases === undefined || cases === null) return { cases: [], ...now };
  if (!Array.isArray(cases)) return { cases: [], error: 'The test file is not in the right form: "cases:" must be a list.' };
  // a case that is not a map is a fault of the file, as in the workbench: it must not pass the gate by going away
  const wrong = cases.findIndex((c) => !isMap(c));
  if (wrong >= 0) return { cases: [], error: `The test file is not in the right form: case ${wrong + 1} must have a name, inputs and expected values.` };
  // "inputs" or "expect" that is there but not a map (a list, a number): the values would not take part in the test,
  // and the case could pass with them (since 1.27.2). Not there, or empty (null), stays an empty map.
  for (const [i, c] of (cases as Record<string, unknown>[]).entries()) {
    for (const key of ['inputs', 'expect', 'expected']) {
      const value = c[key];
      if (value === undefined || value === null || isMap(value)) continue;
      const kind = Array.isArray(value) ? 'a list' : typeof value === 'string' ? 'a text' : `the ${typeof value} ${JSON.stringify(value)}`;
      const what = key === 'inputs' ? 'the input names and their values, for example "inputs: { Amount: 1200 }"' : 'the decision names and their expected values, for example "expect: { Fee: 12 }"';
      return { cases: [], error: `The test file is not in the right form: "${key}" of case ${i + 1}${typeof c.name === 'string' ? ` ("${c.name}")` : ''} is ${kind}. It must be a map of ${what}.` };
    }
  }
  (cases as Record<string, unknown>[]).forEach((c, i) => {
    const other = Object.keys(c).filter((k) => !TEST_CASE_KEYS.includes(k));
    if (other.length) warnings.push(`Case ${i + 1}${typeof c.name === 'string' ? ` ("${c.name}")` : ''} has ${other.length === 1 ? 'the key' : 'the keys'} ${other.map((k) => `"${k}"`).join(', ')}, which a test run does not use. The keys of a case: name, description, inputs and expect.`);
  });
  return {
    ...now,
    ...(warnings.length ? { warnings } : {}),
    cases: (cases as Record<string, unknown>[]).map((c, i) => ({
      name: String(c.name ?? `Case ${i + 1}`),
      inputs: isMap(c.inputs) ? c.inputs : {},
      expect: isMap(c.expect) ? c.expect : isMap(c.expected) ? c.expected : {},
    })),
  };
}

/** The service file of a model: `<name>.service.yaml` (or `.yml`) next to it, when it exists. */
export function serviceFileOf(dmnPath: string): string | undefined {
  const base = dmnPath.replace(/\.(dmn|xml)$/i, '');
  return [`${base}.service.yaml`, `${base}.service.yml`].find((p) => existsSync(p));
}

/** Reads and checks a service file (see service-file.ts). */
export function readServiceFile(path: string): { file?: ServiceFile; problems: Problem[] } {
  return parseServiceFile(readFileSync(path, 'utf8'), path);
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
  /** The one decision service to offer (since 1.19), instead of `decisions`. It must be a decision service of the model. */
  service?: string;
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
  /** The decision service that was selected (`service`). */
  service?: string;
  imports: { path?: string; text: string }[];
  /** The model or an import reads the clock (`now()`, `today()`): it gives other results on another day. */
  usesClock: boolean;
  cases: TestCaseLike[];
  /** The time of the test run, when one was given (option or test file). */
  now?: string;
  tests?: GateTests;
  /** The files that the build read: the model, its imports, its test file and its companion files. No write replaces them. */
  reads: string[];
  /** Warnings. */
  problems: Problem[];
}

/**
 * Makes the decider of a model and runs its test cases. All cases must pass: a build must not make decisions that
 * its tests say are wrong. Gives `failed` with the problems (and the counts of the tests) when the build must stop.
 */
/**
 * The decider of a build (and of `dmn test`): the decisions to offer, or the one decision service. A fault of the
 * command line has the path `decision` or `service`.
 */
export function deciderFor(input: { dmnXml: string; imports: { text: string }[]; decisions?: string[]; service?: string }): { decider: Decider; warnings: Problem[]; problems?: undefined } | { decider?: undefined; problems: Problem[] } {
  const fail = (message: string, path = '') => ({ problems: [{ severity: 'error' as const, path, message }] });
  const { service } = input;
  if (service !== undefined && input.decisions?.length) return fail('Give one decision service, or decisions, not both.', 'service');
  const decisions = service !== undefined ? [service] : input.decisions;
  const made = createDecider({ dmnXml: input.dmnXml, imports: input.imports.map((i) => i.text), ...(decisions?.length ? { decisions } : {}) });
  if (!made.decider) {
    // a decision that the model does not have is a fault of the command line
    const named = new Set((decisions ?? []).map((d) => `"${d}" is not a decision`));
    return { problems: made.problems.map((message) => ({ severity: 'error', path: [...named].some((n) => message.startsWith(n)) ? (service !== undefined ? 'service' : 'decision') : '', message })) };
  }
  const decider = made.decider;
  if (service !== undefined && decider.decisions[0]?.kind !== 'decision service') {
    const services = decider.model.drgElements.filter((e) => e.kind === 'decisionService').map((e) => `"${e.name}"`);
    return fail(`"${service}" is a decision, not a decision service. ${services.length ? `The decision services of the model "${decider.model.name}": ${services.join(', ')}.` : `The model "${decider.model.name}" has no decision service: make one in DMN Workbench, or offer the decision with --decision.`}`, 'service');
  }
  return { decider, warnings: (made.warnings ?? []).map((message) => ({ severity: 'warning', path: '', message })) };
}

export function prepareDecisions(input: DecisionModelInput): { prepared: PreparedDecisions; failed?: undefined } | { prepared?: undefined; failed: { problems: Problem[]; tests?: GateTests } } {
  const fail = (message: string, path = '') => ({ failed: { problems: [{ severity: 'error' as const, path, message }] } });
  const { dmnPath, dmnXml } = input;
  const problems: Problem[] = [];
  const imports = input.imports ?? findImportedFiles(dmnXml, dmnPath);
  const { service } = input;
  const made = deciderFor({ dmnXml, imports, ...(input.decisions ? { decisions: input.decisions } : {}), ...(service !== undefined ? { service } : {}) });
  if (!made.decider) return { failed: { problems: made.problems } };
  const decider = made.decider;
  problems.push(...made.warnings);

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
    // keys that a run does not use, and a file with no cases, as in `dmn test`: a build must not pass as "0 of 0"
    const unused = (read.warnings ?? []).map((message) => ({ severity: 'warning' as const, path: 'tests', message }));
    if (!read.cases.length) {
      const message = `The test file ${basename(testsPath)} has no test cases, so the build cannot check the decisions. Put the cases in a list under "cases:", each with name, inputs and expect (see "dmn help tests"), or build with no tests (--no-tests).`;
      return { failed: { problems: [{ severity: 'error', path: 'tests', message }, ...unused] } };
    }
    problems.push(...unused);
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
  const reads = [dmnPath, ...imports.flatMap((i) => (i.path ? [i.path] : [])), ...(testsPath ? [testsPath] : []), ...companionFiles(dmnPath)];
  return { prepared: { decider, ...(service !== undefined ? { service } : {}), imports, usesClock, cases, ...(now ? { now } : {}), ...(tests ? { tests } : {}), reads, problems } };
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

/** An output path that is empty (`--out=`, or a variable of a script that is empty): a problem, not the current folder. */
export function emptyOut(value: unknown, key: 'outDir' | 'outFile' = 'outDir'): Problem | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value.trim()) return undefined;
  return { severity: 'error', path: 'out', message: `"${key}" is empty. Give the ${key === 'outDir' ? 'folder' : 'file'} for the build (--out).` };
}

/**
 * The problems of the places of a build, before anything is written (since 1.27.2): a file to write that is a file
 * that the build reads (`reads`), a folder to remove that holds one, a file to write where a folder is, or a folder
 * on the way to a file that is a file.
 */
export function outputProblem(files: string[], reads: string[], remove: string[] = []): Problem | undefined {
  const over = overwriteProblem(files, reads, remove);
  if (over) return { severity: 'error', path: 'out', message: `${over} Nothing was written.` };
  for (const f of files) {
    const place = placeProblem(f);
    if (place) return { severity: 'error', path: 'write', message: `${place} Nothing was written.` };
  }
  return undefined;
}

/**
 * Writes the files of a build into its folder. First it removes the folders and files of `remove` (the parts that
 * belong to the build and are written again). Before anything is removed or written, every place must be writable
 * and of the right kind, and no file may be one that the build reads (`reads`), so that a build that fails does not
 * leave a folder that is half new. Gives the files as `{path, bytes}` with paths from `outDir`, or a problem.
 */
export function writeOutputFolder(outDir: string, files: OutputFile[], remove: string[] = [], reads: string[] = []): { files: { path: string; bytes: number }[]; problem?: undefined } | { files?: undefined; problem: Problem } {
  const wrong = outputProblem(files.map((f) => f.path), reads, remove);
  if (wrong) return { problem: wrong };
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
