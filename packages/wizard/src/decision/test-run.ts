/**
 * Runs the test cases of a DMN model (Node only), for `dmn-wizard test`: the same rule as the workbench and as
 * `decide.mjs check`. The report is text for a person, JSON for a script, or JUnit XML for a CI system.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { findImportedFiles } from '../model-files';
import type { Problem } from '../types';
import { createDecider, type CheckOutcome } from './decider';
import { readTestCases } from './package';

export interface ModelTestInput {
  dmnPath: string;
  /** Default: `<name>.tests.yaml` next to the model. */
  testsPath?: string;
  /** The time for `now()` and `today()` in the model, as ISO text. */
  now?: string;
}

export interface ModelTestResult {
  ok: boolean;
  problems: Problem[];
  model?: string;
  testsPath?: string;
  outcome?: CheckOutcome;
  /** The time of the run in milliseconds. */
  ms?: number;
}

export function testModel(input: ModelTestInput): ModelTestResult {
  const fail = (message: string, path = ''): ModelTestResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  const dmnPath = resolve(input.dmnPath);
  if (!existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const base = dmnPath.replace(/\.(dmn|xml)$/i, '');
  const testsPath = input.testsPath ? resolve(input.testsPath) : [`${base}.tests.yaml`, `${base}.tests.yml`].find((p) => existsSync(p));
  if (!testsPath) return fail(`There is no test file: ${basename(base)}.tests.yaml is not next to the model. Give the file with --tests.`, 'tests');
  if (!existsSync(testsPath)) return fail(`The test file "${input.testsPath}" does not exist.`, 'tests');
  const dmnXml = readFileSync(dmnPath, 'utf8');
  const made = createDecider({ dmnXml, imports: findImportedFiles(dmnXml, dmnPath).map((f) => f.text) });
  if (!made.decider) return { ok: false, problems: made.problems.map((message) => ({ severity: 'error', path: '', message })) };
  const read = readTestCases(readFileSync(testsPath, 'utf8'));
  if (read.error) return fail(read.error, 'tests');
  const start = Date.now();
  const outcome = made.decider.check(read.cases, input.now);
  return { ok: outcome.failed === 0, problems: [], model: made.decider.model.name, testsPath, outcome, ms: Date.now() - start };
}

const show = (v: unknown) => (typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v) ?? 'null');

/** One line for each case, then the count. */
export function textReport(result: ModelTestResult): string {
  const o = result.outcome;
  if (!o) return '';
  const lines = o.cases.map((c) => {
    if (c.pass) return `PASS  ${c.name}`;
    const why = (c.mismatches ?? []).map((m) => `\n      ${m.decision}: expected ${show(m.expected)}, got ${show(m.actual)}`).join('') + (c.problems ?? []).map((p) => `\n      ${p}`).join('');
    return `FAIL  ${c.name}${why}`;
  });
  lines.push('', `${o.passed} of ${o.total} test cases pass${o.failed ? `, ${o.failed} fail` : ''}.`);
  return lines.join('\n');
}

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** JUnit XML: one test suite (the model), one test case for each case. Most CI systems show it. */
export function junitReport(result: ModelTestResult, fileName: string): string {
  const o = result.outcome;
  const seconds = ((result.ms ?? 0) / 1000).toFixed(3);
  const suite = xml(result.model ?? fileName);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', `<testsuites name="dmn-wizard test" tests="${o?.total ?? 0}" failures="${o?.failed ?? 0}" errors="0" time="${seconds}">`, `  <testsuite name="${suite}" tests="${o?.total ?? 0}" failures="${o?.failed ?? 0}" errors="0" skipped="0" time="${seconds}">`];
  for (const c of o?.cases ?? []) {
    const head = `    <testcase name="${xml(c.name)}" classname="${xml(fileName)}" time="0"`;
    if (c.pass) { out.push(`${head}/>`); continue; }
    const details = [...(c.mismatches ?? []).map((m) => `${m.decision}: expected ${show(m.expected)}, got ${show(m.actual)}`), ...(c.problems ?? [])];
    out.push(`${head}>`, `      <failure message="${xml(details[0] ?? 'The case fails.')}" type="mismatch">${xml(details.join('\n'))}</failure>`, '    </testcase>');
  }
  out.push('  </testsuite>', '</testsuites>', '');
  return out.join('\n');
}
