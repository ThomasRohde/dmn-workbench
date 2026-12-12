/** A temporary run. Only the explicit review action can change the test cases. */
import { WIZARD_VERSION } from '@dmn-workbench/wizard';
import { createDecider, type DecisionModelSource, type DecisionOutcome, type TraceStep } from '@dmn-workbench/wizard/decision/decider';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { type Facts, firstChange } from '@dmn-workbench/wizard/decision/explore';
import { compareRecord, equalValues, savedRun, type SavedRun } from '@dmn-workbench/wizard/decision/replay';
import * as engine from './engine';
import { importedModels } from './imports/registry';
import { loadImports } from './imports/load';
import * as api from './api';
import { stringifyTests, type TestCase, type TestsDoc } from './tests-file';

export interface Comparison {
  caseIndex?: number;
  commandArgs?: string[];
  trial?: { original: Facts; field?: string; part: string; locked: string[]; compare: number };
  name: string;
  other: string;
  field: string;
  now: string;
  before: DecisionOutcome;
  after: DecisionOutcome;
  from: Facts;
  to: Facts;
}

export function modelSource(model: engine.DmnModel, decision?: string): DecisionModelSource {
  return { dmnXml: engine.serializeDmn(model), imports: Object.values(importedModels()).map(engine.serializeDmn),
    ...(decision ? { decisions: [decision] } : {}) };
}

export function steps(pair: Comparison) {
  const a = pair.before.trace?.decisions ?? [], b = pair.after.trace?.decisions ?? [];
  const names = new Set([...a, ...b].map((s) => s.decision));
  return [...names].map((name) => {
    const before = a.find((s) => s.decision === name), after = b.find((s) => s.decision === name);
    return { name, before, after, changed: !before || !after || !equalValues(before.value, after.value) || !equalValues(before.rules, after.rules) };
  });
}

export function comparisonValue(pair: Comparison | undefined, name: string) {
  if (!pair) return;
  if (Object.hasOwn(pair.from, name) || Object.hasOwn(pair.to, name)) {
    const a = pair.from[name], b = pair.to[name];
    return { a, b, changed: !equalValues(a, b) };
  }
  const step = steps(pair).find((s) => s.name === name);
  if (step) return { a: step.before?.value, b: step.after?.value, changed: step.changed };
}

export const shown = (v: unknown) => v === undefined ? 'Missing' : v === null ? 'null' : typeof v === 'string' ? v || '""' : JSON.stringify(v);

export function reason(step?: TraceStep) {
  return step ? [step.rules?.length ? 'Rule ' + step.rules.join(', ') : undefined, step.why, ...(step.notes ?? [])].filter(Boolean).join(' · ') || step.logic : 'Not evaluated';
}

export function pairFor(name: string, other: string, now: string, from: Facts, to: Facts, before: DecisionOutcome, after: DecisionOutcome): Comparison {
  return { name, other, now, from, to, before, after, field: firstChange(from, to)?.name ?? 'Same inputs' };
}

/** A copied command is for PowerShell or a POSIX shell. Refuse names that could add another instruction. */
export function caseCommand(path: string, decision: string, name: string, now: string, change?: string[]) {
  const quote = (s: string) => /^[\w./:+-]+$/.test(s) ? s : `"${s}"`;
  const file = path.split(/[\\/]/).pop()!;
  const args = [change ? 'explore' : 'explain', file, '--decision', decision, '--case', name, '--now', now, ...change ?? []];
  if (!name.trim() || file.startsWith('-') || decision.startsWith('--') || name.startsWith('--')
    || args.some((a) => /["$%!\x60\\\r\n\u201c\u201d]/.test(a))) return;
  return 'dmn ' + args.map(quote).join(' ');
}

export function answerValue(value: string) {
  if (!value.trim()) throw new Error('Give the expected result. Enter null for a null result.');
  try { return JSON.parse(value); } catch {
    if (/^[\s]*[{\["]/.test(value)) throw new Error('Check the JSON for the expected result.');
    return value;
  }
}

/** Keep all old cases and their comments. Never use a result of a run as an expectation. */
export function moreTests(doc: TestsDoc, rows: TestCase[]) {
  const names = new Set(doc.cases.map((c) => c.name));
  const added = rows.map((row) => {
    let name = row.name;
    for (let i = 2; names.has(name); i++) name = `${row.name} (${i})`;
    names.add(name);
    return { ...row, name };
  });
  return stringifyTests({ ...doc, cases: [...doc.cases, ...added] });
}

export async function hashText(text: string) {
  if (!globalThis.crypto?.subtle) throw new Error('This host cannot check a file hash. Use dmn replay in the terminal.');
  const bytes = new TextEncoder().encode(text.replace(/\r\n?/g, '\n'));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('');
}

async function replayOne(record: SavedRun, dmnXml: string, path: string, unsaved = false) {
  const { model } = engine.parseDmn(dmnXml);
  if (!model) throw new Error(`Cannot read the model "${path}".`);
  const read = new Map<string, string>();
  const loaded = await loadImports(model, path, {
    index: () => api.listModelIndex(),
    read: async (name) => {
      const file = await api.readFileOrNull(name);
      if (file) read.set(name, file.content);
      return file?.content ?? null;
    },
  });
  const files = Object.entries(loaded.paths).map(([namespace, file]) => ({ namespace, text: read.get(file)! }));
  const imports = await Promise.all(files.map(async (i) => ({ namespace: i.namespace, sha256: await hashText(i.text) })));
  const made = createDecider({ dmnXml, imports: files.map((i) => i.text), decisions: [record.decision] });
  if (!made.decider) throw new Error(made.problems.join(' '));
  const service = made.decider.decisions[0]?.kind === 'decision service' ? record.decision : undefined;
  const answer = decideCase(made.decider, record.decision, record.inputs, { now: record.now, explain: 'full', allowMissing: record.allowMissing });
  const identity = { model: { name: model.name, namespace: model.namespace, sha256: await hashText(dmnXml), imports },
    service, engine: WIZARD_VERSION, builtWith: WIZARD_VERSION };
  const check = compareRecord(record, identity, answer);
  if (unsaved) check.differences.push('This run uses the open editor. Its file identity is unverified.');
  return { answer, ...check };
}

/** Only an explicit workspace choice can supply the original. Never read a path from a record. */
export async function replayCase(text: string, path: string, model: engine.DmnModel, saved?: string, original?: string) {
  const record = savedRun(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (typeof record === 'string') throw new Error(record);
  const problem = engine.parseClock(record.now)?.error;
  if (problem) throw new Error(problem);
  const old = original ? await replayOne(record, (await api.readFile(original)).content, original) : undefined;
  const current = await replayOne(record, saved ?? engine.serializeDmn(model), path, !saved);
  return { record, old, current };
}
