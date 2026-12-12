/**
 * Runs the test cases of a DMN model (Node only), for `dmn test`: the same rule as the workbench and as
 * `decide.mjs check`. The report is text for a person, JSON for a script, or JUnit XML for a CI system.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { findImportedFiles, readModelText } from '../model-files';
import type { Problem } from '../types';
import type { CheckOutcome } from './decider';
import { deciderFor, readServiceFile, readTestCases, serviceFileOf, testClock } from './build-core';

export interface ModelTestInput {
  dmnPath: string;
  /** Default: `<name>.tests.yaml` next to the model. */
  testsPath?: string;
  /** The time for `now()` and `today()` in the model, as ISO text. Default: `now` of the test file. */
  now?: string;
  /** The one decision service to run the cases as (since 1.19), as `--service` of a build. Default: `service` of the service file. */
  service?: string;
  /** The decisions to run the cases as (since 1.19), as `--decision` of a build. */
  decisions?: string[];
  /** `false`: do not read `<name>.service.yaml` next to the model. */
  serviceFile?: false;
}

export interface ModelTestResult {
  ok: boolean;
  problems: Problem[];
  model?: string;
  testsPath?: string;
  outcome?: CheckOutcome;
  /** The time for `now()` and `today()` of the run, when one was given (option or test file). */
  now?: string;
  /** The time of the run in milliseconds. */
  ms?: number;
  /** The decision service that the cases ran as (option or service file). */
  service?: string;
}

export function testModel(input: ModelTestInput): ModelTestResult {
  const fail = (message: string, path = ''): ModelTestResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  const dmnPath = resolve(input.dmnPath);
  if (!existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const base = dmnPath.replace(/\.(dmn|xml)$/i, '');
  const testsPath = input.testsPath ? resolve(input.testsPath) : [`${base}.tests.yaml`, `${base}.tests.yml`].find((p) => existsSync(p));
  if (!testsPath) return fail(`There is no test file: ${basename(base)}.tests.yaml is not next to the model. Give the file with --tests.`, 'tests');
  if (!existsSync(testsPath)) return fail(`The test file "${input.testsPath}" does not exist.`, 'tests');
  const dmnXml = readModelText(dmnPath);
  // the same decisions as a build: --service or --decision, else the service of the service file
  const warnings: Problem[] = [];
  const servicePath = input.serviceFile === false ? undefined : serviceFileOf(dmnPath);
  let serviceOfFile: string | undefined;
  if (servicePath) {
    const read = readServiceFile(servicePath);
    if (!read.file) return { ok: false, problems: read.problems };
    warnings.push(...read.problems);
    if (input.service === undefined && !input.decisions?.length) serviceOfFile = read.file.service;
  }
  const service = input.service ?? serviceOfFile;
  const made = deciderFor({ dmnXml, imports: findImportedFiles(dmnXml, dmnPath), ...(input.decisions ? { decisions: input.decisions } : {}), ...(service !== undefined ? { service } : {}) });
  if (!made.decider) {
    // a wrong service in the file is a fault of the file, not of the command line
    const problems = serviceOfFile === undefined ? made.problems : made.problems.map((p) => (p.path === 'service' ? { ...p, path: 'service.yaml/service', message: `${servicePath}: ${p.message}` } : p));
    return { ok: false, problems };
  }
  const read = readTestCases(readFileSync(testsPath, 'utf8'));
  if (read.error) return fail(read.error, 'tests');
  // keys that a run does not use, and a file with no cases: they passed as "0 of 0" before (black box test)
  warnings.push(...(read.warnings ?? []).map((message) => ({ severity: 'warning' as const, path: 'tests', message })));
  if (!read.cases.length) {
    const message = `The test file ${basename(testsPath)} has no test cases, so nothing was tested. Put the cases in a list under "cases:", each with name, inputs and expect (see "dmn help tests").`;
    return { ok: false, problems: [{ severity: 'error', path: 'tests', message }, ...warnings], testsPath };
  }
  const given = testClock(input.now, '--now');
  if (given.error) return fail(given.error, 'now');
  const now = given.now ?? read.now;
  const start = Date.now();
  const outcome = made.decider.check(read.cases, now);
  return { ok: outcome.failed === 0, problems: [...warnings, ...made.warnings], model: made.decider.model.name, testsPath, outcome, ms: Date.now() - start, ...(now ? { now } : {}), ...(service !== undefined ? { service } : {}) };
}

const show = (v: unknown) => (typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v) ?? 'null');

/** One line for each case, then the count. */
export function textReport(result: ModelTestResult): string {
  const o = result.outcome;
  if (!o) return '';
  const lines = o.cases.map((c) => {
    if (c.skipped) return `SKIP  ${c.name} (no expected values)`;
    if (c.pass) return `PASS  ${c.name}`;
    const why = (c.mismatches ?? []).map((m) => `\n      ${m.decision}: expected ${show(m.expected)}, got ${show(m.actual)}`).join('') + (c.problems ?? []).map((p) => `\n      ${p}`).join('');
    return `FAIL  ${c.name}${why}`;
  });
  const as = result.service !== undefined ? ` as the decision service "${result.service}"` : '';
  lines.push('', `${o.passed} of ${o.total} test cases pass${as}${o.failed ? `, ${o.failed} fail` : ''}${o.skipped ? `, ${o.skipped} ${o.skipped === 1 ? 'has' : 'have'} no expected values` : ''}.`);
  return lines.join('\n');
}

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/**
 * The report when the tests did not run (the model or the test file has an error). With `--out` it replaces the
 * report of an earlier run, so that a CI step never shows an old green report.
 */
export function errorReport(reporter: 'text' | 'json' | 'junit', problems: Problem[], fileName: string): string {
  const lines = problems.map((p) => p.message);
  if (reporter === 'json') return JSON.stringify({ ok: false, problems }, null, 2) + '\n';
  if (reporter === 'text') return `${lines.join('\n')}\n\nThe tests did not run.\n`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<testsuites name="dmn test" tests="1" failures="0" errors="1" time="0.000">',
    `  <testsuite name="${xml(fileName)}" tests="1" failures="0" errors="1" skipped="0" time="0.000">`,
    `    <testcase name="Read the model and the test cases" classname="${xml(fileName)}" time="0">`,
    `      <error message="${xml(lines[0] ?? 'The tests did not run.')}" type="error">${xml(lines.join('\n'))}</error>`,
    '    </testcase>',
    '  </testsuite>',
    '</testsuites>',
    '',
  ].join('\n');
}

/** JUnit XML: one test suite (the model), one test case for each case. Most CI systems show it. */
export function junitReport(result: ModelTestResult, fileName: string): string {
  const o = result.outcome;
  const seconds = ((result.ms ?? 0) / 1000).toFixed(3);
  const suite = xml(result.model ?? fileName);
  const skipped = o?.skipped ?? 0;
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', `<testsuites name="dmn test" tests="${o?.total ?? 0}" failures="${o?.failed ?? 0}" errors="0" skipped="${skipped}" time="${seconds}">`, `  <testsuite name="${suite}" tests="${o?.total ?? 0}" failures="${o?.failed ?? 0}" errors="0" skipped="${skipped}" time="${seconds}">`];
  for (const c of o?.cases ?? []) {
    const head = `    <testcase name="${xml(c.name)}" classname="${xml(fileName)}" time="0"`;
    if (c.skipped) { out.push(`${head}>`, '      <skipped message="The case has no expected values."/>', '    </testcase>'); continue; }
    if (c.pass) { out.push(`${head}/>`); continue; }
    const details = [...(c.mismatches ?? []).map((m) => `${m.decision}: expected ${show(m.expected)}, got ${show(m.actual)}`), ...(c.problems ?? [])];
    out.push(`${head}>`, `      <failure message="${xml(details[0] ?? 'The case fails.')}" type="mismatch">${xml(details.join('\n'))}</failure>`, '    </testcase>');
  }
  out.push('  </testsuite>', '</testsuites>', '');
  return out.join('\n');
}
