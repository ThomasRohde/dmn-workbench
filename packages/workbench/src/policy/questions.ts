/** The author sends invented facts, the reviewer returns independent answers. */
import { WIZARD_VERSION } from '@dmn-workbench/wizard';
import { type DecisionInfo, type DecisionModelSource } from '@dmn-workbench/wizard/decision/decider';
import { type Facts } from '@dmn-workbench/wizard/decision/explore';
import { equalValues, isObject } from '@dmn-workbench/wizard/decision/replay';
import { answerValue, hashText } from '../explore';
import { parseClock, serializeDmn, type DmnModel } from '../engine';
import type { TestCase } from '../tests-file';

export interface Question { id: string; title: string; inputs: Facts }
export interface Packet {
  name: string;
  model: string;
  engine: string;
  decision: string;
  result: string;
  clock: string;
  questions: Question[];
}
export interface Answer { id: string; unclear: boolean; text: string; reason: string }
export interface Response { id: string; packet: Packet; answers: Answer[] }

/**
 * The files of the stamp: the model and its imports without the diagram. A new layout keeps the answers current.
 * A change of the logic, a type, a name or a note gives a new stamp.
 */
export function logicSource(model: DmnModel, imports: DmnModel[] = []): DecisionModelSource {
  const text = (m: DmnModel) => serializeDmn({ ...m, diagrams: [], diagramExtra: undefined });
  return { dmnXml: text(model), imports: imports.map(text) };
}

/**
 * A decision service with input decisions takes their values from each answer. The test file runs the whole model,
 * which works out those decisions itself, unless that service is the one chosen for export. Then a test of the
 * answer would check a different calculation. Gives the reason to stop, or nothing.
 */
export function serviceGap(info: DecisionInfo | undefined, exported?: string): string | undefined {
  const given = info?.inputs.filter((i) => i.fromDecision).map((i) => `"${i.name}"`) ?? [];
  if (!info || !given.length || exported === info.name) return undefined;
  return `"${info.name}" takes ${given.join(' and ')} from each answer. The tests run the whole model, which works out `
    + `${given.length > 1 ? 'these values' : 'this value'} itself. In Export, choose "${info.name}" and select Save the choice. Then review the tests again.`;
}

export async function identity(source: DecisionModelSource) {
  const files = [source.dmnXml, ...[...(source.imports ?? [])].sort()].map((text) => text.replace(/\r\n?/g, '\n'));
  return hashText(JSON.stringify(files));
}

/** Start from the schema only. Never copy values from the user's saved tests or the evaluation. */
export function invent(info: DecisionInfo) {
  const items: Question[] = [];
  for (let n = 0; n < 32 && items.length < 5; n++) {
    let pick = n;
    function valueOf(schema: Facts, depth = 0): unknown {
      if (depth > 10) return null;
      const options = Array.isArray(schema.enum) ? schema.enum : schema.type === 'boolean' ? [false, true] : [];
      if (options.length) {
        const value = options[pick % options.length];
        pick = Math.floor(pick / options.length);
        return value;
      }
      if (schema.type === 'array') return [valueOf(isObject(schema.items) ? schema.items : {}, depth + 1)];
      if (schema.type === 'object') return Object.fromEntries(Object.entries(isObject(schema.properties) ? schema.properties : {})
        .map(([k, v]) => [k, valueOf(isObject(v) ? v : {}, depth + 1)]));
      if (schema.type === 'number' || schema.type === 'integer') {
        const low = typeof schema.minimum === 'number' ? schema.minimum : typeof schema.exclusiveMinimum === 'number' ? schema.exclusiveMinimum + 1 : 1;
        const high = typeof schema.maximum === 'number' ? schema.maximum : typeof schema.exclusiveMaximum === 'number' ? schema.exclusiveMaximum - 1 : Infinity;
        return Math.min(high, low + [0, 4, 9, 10, 19][n % 5]);
      }
      if (schema.format === 'date') return `2026-01-${String(1 + n % 5).padStart(2, '0')}`;
      return `Example ${n % 5 + 1}`;
    }
    const inputs = Object.fromEntries(info.inputs.map((i) => [i.name, valueOf(i.schema)]));
    if (items.some((q) => equalValues(q.inputs, inputs))) continue;
    const id = String(items.length + 1);
    items.push({ id, title: `Example ${id}`, inputs });
  }
  return items;
}

const stamp = /^[a-f0-9]{64}$/;
export const MAX_RETURN = 512000;
const text = (s: unknown, length = 200) => typeof s === 'string' && !!s.trim() && s.length <= length;
const keys = (v: Facts, names: string[]) => Object.keys(v).every((key) => names.includes(key)) && names.every((key) => Object.hasOwn(v, key));
function safeData(v: unknown, depth = 0): boolean {
  if (depth > 25) return false;
  if (Array.isArray(v)) return v.every((x) => safeData(x, depth + 1));
  if (isObject(v)) return Object.entries(v).every(([k, x]) => !['__proto__', 'constructor', 'prototype'].includes(k) && safeData(x, depth + 1));
  return v === null || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v);
}

export function checkPacket(v: unknown): asserts v is Packet {
  if (!isObject(v) || !keys(v, ['name', 'model', 'engine', 'decision', 'result', 'clock', 'questions'])
    || !text(v.name) || typeof v.model !== 'string' || !stamp.test(v.model) || !text(v.engine) || !text(v.decision)
    || !text(v.result) || !text(v.clock) || !Array.isArray(v.questions) || !v.questions.length || v.questions.length > 5) throw new Error('Give one to five questions with a model, clock, decision and result.');
  if (!parseClock(v.clock as string)?.now) throw new Error('Check the time of the questions.');
  const seen = new Set<string>();
  const facts: Facts[] = [];
  for (const q of v.questions) {
    if (!isObject(q) || !keys(q, ['id', 'title', 'inputs']) || typeof q.id !== 'string' || !text(q.id) || seen.has(q.id)
      || !text(q.title) || !isObject(q.inputs) || !safeData(q.inputs)) throw new Error('Check the title, inputs and unique number of each question.');
    if (facts.some((row) => equalValues(row, q.inputs))) throw new Error(`Question ${facts.length + 1} repeats the facts of another question.`);
    facts.push(q.inputs);
    seen.add(q.id);
  }
  if (JSON.stringify(v).length > MAX_RETURN / 2) throw new Error('Use shorter questions or fewer examples.');
}

export async function readAnswers(raw: string): Promise<Response> {
  if (raw.length > MAX_RETURN) throw new Error('The answer file is too large.');
  let v: unknown;
  try { v = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { throw new Error('Give the JSON answer file from the questions page.'); }
  if (!isObject(v) || !keys(v, ['type', 'version', 'id', 'packet', 'answers']) || v.type !== 'dmn-policy-answers' || v.version !== 1
    || typeof v.id !== 'string' || !stamp.test(v.id) || !Array.isArray(v.answers)) throw new Error('Give a version 1 answer file.');
  checkPacket(v.packet);
  if (await hashText(JSON.stringify(v.packet)) !== v.id) throw new Error('The questions changed after the page was made.');
  const ids = new Set(v.packet.questions.map((q) => q.id));
  const answers: Answer[] = [];
  for (const a of v.answers) {
    if (!isObject(a) || !keys(a, ['id', 'unclear', 'text', 'reason']) || typeof a.id !== 'string' || !ids.delete(a.id)
      || typeof a.unclear !== 'boolean' || typeof a.text !== 'string' || typeof a.reason !== 'string' || a.reason.length > 1000
      || (a.unclear ? a.text !== '' : !text(a.text, 4000) || !safeData(answerValue(a.text)))) throw new Error('Each question needs one answer or Unclear.');
    answers.push({ id: a.id, text: a.text, unclear: a.unclear, reason: a.reason });
  }
  if (ids.size) throw new Error('Some answers are missing.');
  return { id: v.id, packet: v.packet, answers };
}

export interface AnswerRow {
  question: Question;
  answer: Answer;
  returnIndex: number;
  related: { from: string; value: unknown }[];
  state: 'New' | 'Unclear' | 'Stale' | 'Conflict' | 'Already tested' | 'Repeated';
  test?: TestCase;
  /** The Workbench version that made the questions, when it is not this version. Only a note. */
  engine?: string;
}

/** An answer is evidence, never authority to replace another person's expectation. */
export function classify(responses: Response[], model: string, tests: TestCase[], clock?: string): AnswerRow[] {
  const rows: AnswerRow[] = [];
  for (const [returnIndex, { packet, answers }] of responses.entries()) for (const question of packet.questions) {
    const answer = answers.find((a) => a.id === question.id)!;
    // A different engine version is only a note: the answer is about the facts, not about the program.
    const state = packet.model !== model || clock !== undefined && clock !== packet.clock
      ? 'Stale' : answer.unclear ? 'Unclear' : 'New';
    const row: AnswerRow = { question, answer, state, returnIndex, related: [], ...(packet.engine !== WIZARD_VERSION ? { engine: packet.engine } : {}) };
    rows.push(row);
    if (answer.unclear) continue;
    const result = packet.result;
    const expected = answerValue(answer.text);
    const sameInputs = (c: TestCase) => equalValues(c.inputs, question.inputs) && Object.hasOwn(c.expect, result);
    // A stale answer can become a test only after the author checks it. It takes no part in the comparisons.
    row.test = { name: `${question.title} · ${result}`, inputs: question.inputs, expect: { [result]: expected },
      ...(answer.reason ? { description: answer.reason } : {}) };
    if (state !== 'New') continue;
    const old = tests.filter(sameInputs);
    if (old.length) {
      row.state = old.some((c) => !equalValues(c.expect[result], expected)) ? 'Conflict' : 'Already tested';
      row.related = old.map((c) => ({ from: c.name, value: c.expect[result] }));
    }
    const others = rows.filter((r) => r !== row && r.state !== 'Stale' && r.test && sameInputs(r.test));
    if (others.some((r) => !equalValues(r.test!.expect[result], expected))) {
      row.state = 'Conflict';
      for (const r of others) {
        r.state = 'Conflict';
        if (equalValues(r.test!.expect[result], expected)) continue;
        r.related.push({ from: `Return ${returnIndex + 1}`, value: expected });
        row.related.push({ from: `Return ${r.returnIndex + 1}`, value: r.test!.expect[result] });
      }
    } else if (others.length && row.state === 'New') row.state = 'Repeated';
  }
  return rows;
}
