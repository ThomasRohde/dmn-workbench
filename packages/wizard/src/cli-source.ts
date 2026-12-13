/** Read a model for a single run. A failing test must not hide the case that the user wants to explain. */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { deciderFor, findImportedFiles, identityOf, readModelText, readServiceFile, readTestCases, serviceFileOf, testClock, textHash, type Decider, type DecisionIdentity, type DecisionInfo } from './compile';
import type { TestCaseLike } from './decision/decider';
import { WIZARD_VERSION } from './version';

export class UsageError extends Error {}

export interface Source {
  file: string;
  identity: DecisionIdentity;
  decider: Decider;
  modelSource: import('./decision/decider').DecisionModelSource;
  warnings: string[];
}

export type Options = Record<string, string | undefined>;

export function requireFile(path: string): string {
  if (!existsSync(path)) throw new UsageError(`The file "${path}" does not exist.`);
  if (!statSync(path).isFile()) throw new UsageError(`"${path}" is not a file.`);
  return resolve(path);
}

export function readSource(path: string, options: Options): Source {
  const file = requireFile(path);
  if (!/\.(dmn|xml)$/i.test(file)) throw new UsageError(`"${path}" must be a DMN file (.dmn).`);
  const dmnXml = readModelText(file);
  const imports = findImportedFiles(dmnXml, file);
  const sidecar = serviceFileOf(file);
  const config = sidecar ? readServiceFile(sidecar) : undefined;
  if (config && !config.file) throw new Error(config.problems.map((p) => p.message).join(' '));
  const decision = options['--decision'];
  const service = options['--service'] ?? (decision ? undefined : config?.file?.service);
  const made = deciderFor({ dmnXml, imports, service, decisions: decision ? [decision] : undefined });
  if (!made.decider) {
    const message = made.problems.map((p) => p.message).join(' ');
    if (made.problems.some((p) => (decision && p.path === 'decision') || (options['--service'] && p.path === 'service'))) throw new UsageError(message);
    throw new Error(message);
  }
  const { model } = made.decider;
  const identity = identityOf({
    model: { name: model.name, namespace: model.namespace, version: config?.file?.version, sha256: textHash(dmnXml) },
    imports: imports.map((i) => ({ name: i.name, namespace: i.namespace, sha256: textHash(i.text) })),
    service: service ?? (made.decider.decisions.length === 1 && made.decider.decisions[0].kind === 'decision service' ? made.decider.decisions[0].name : undefined),
    engine: WIZARD_VERSION, builtWith: WIZARD_VERSION,
  });
  const modelSource = { dmnXml, imports: imports.map((i) => i.text), decisions: made.decider.decisions.map((d) => d.name) };
  return { file, identity, modelSource, decider: made.decider, warnings: [...(config?.problems ?? []), ...made.warnings].map((p) => p.message) };
}

export function oneDecision(source: Source): DecisionInfo {
  const choices = source.decider.decisions;
  if (choices.length !== 1) throw new UsageError(`Select one decision with --decision. The choices are ${choices.map((d) => JSON.stringify(d.name)).join(', ')}.`);
  return choices[0];
}

export interface Suite { path?: string; cases: TestCaseLike[]; now?: string; warnings: string[] }

export function readSuite(file: string, path?: string, optional = false): Suite {
  const base = file.replace(/\.(dmn|xml)$/i, '');
  const tests = path ? requireFile(path) : [`${base}.tests.yaml`, `${base}.tests.yml`].find((f) => existsSync(f));
  if (!tests && optional) return { cases: [], warnings: [] };
  if (!tests) throw new UsageError(`No tests for ${basename(file)}. Give a test file with --tests.`);
  const read = readTestCases(readFileSync(tests, 'utf8'));
  if (read.error) throw new Error(`${tests}: ${read.error}`);
  if (!read.cases.length && !optional) throw new Error(`${tests} has no test cases.`);
  return { path: tests, cases: read.cases, now: read.now, warnings: read.warnings ?? [] };
}

export function clock(value?: string): string {
  if (value === undefined) return new Date().toISOString();
  const clock = testClock(value, 'The evaluation time');
  if (clock.error || !clock.now) throw new UsageError(clock.error ?? 'Give a time with an offset.');
  return clock.now;
}

/** Do not overwrite any existing file when saving a record or a report. These can contain personal data. */
export function writeNew(path: string, text: string, end: '.json' | '.html'): void {
  if (!path.toLowerCase().endsWith(end)) throw new UsageError(`Give a file name ending in ${end}.`);
  if (existsSync(path)) throw new UsageError(`The output "${path}" already exists. Choose a new file.`);
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, text, { flag: 'wx', mode: 0o600 });
}
