/** Make one UNIQUE table from a finite set of examples. No default, interpolation or proposed answers. */
import * as engine from '../engine';
import { connect, createNode, uid } from '../model-ops';
import { DEFAULT_SIZE, freeSpot, mainDiagram } from '../diagram';
import { toFeel } from '../describe';
import type { TestCase } from '../tests-file';

export type Choice = number | string | boolean;
export interface Column { name: string; values: Choice[] }
export interface Example { inputs: Choice[]; answer: Choice }
export interface Lesson { name: string; fields: Column[]; examples: Example[] }

export function choice(text: string): Choice {
  const clean = text.trim();
  if (!clean) throw new Error('Give a value.');
  if (clean === 'true' || clean === 'false') return clean === 'true';
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(clean) && Number.isFinite(Number(clean))) return Number(clean);
  if (clean.startsWith('"')) {
    try { const parsed = JSON.parse(clean); if (typeof parsed === 'string') return parsed; }
    catch { /* Explain a missing closing quote. */ }
    throw new Error('Check the quotes around the text.');
  }
  return clean;
}

function kind(values: Choice[], label: string) {
  const types = new Set(values.map((x) => typeof x));
  if (types.size !== 1) throw new Error(`Use one kind of value for "${label}". Put quotes around numbers that are text.`);
  return typeof values[0];
}

/** No two typed combinations can have the same key. Highlight the different fields for each contrast. */
export function analyse(lesson: Lesson) {
  const { fields, examples } = lesson;
  if (!fields.length || fields.length > 6) throw new Error('Give one to six inputs.');
  const names = [lesson.name, ...fields.map((f) => f.name)];
  if (names.some((n) => !n.trim() || n.trim() !== n || /[\r\n]/.test(n)) || new Set(names).size !== names.length) throw new Error('Give the result and each input a different name.');
  let all: Choice[][] = [[]];
  for (const f of fields) {
    if (f.values.length < 2 || new Set(f.values).size !== f.values.length) throw new Error(`Give at least two different choices for "${f.name}". Do not repeat a choice.`);
    kind(f.values, f.name);
    if (all.length * f.values.length > 256) throw new Error('Use at most 256 combinations. Reduce the number of inputs or choices.');
    all = all.flatMap((row) => f.values.map((v) => [...row, v]));
  }
  const given = new Map<string, number>();
  const conflicts: string[] = [];
  const contrasts: { left: number; right: number; changes: string[] }[] = [];
  for (const [i, example] of examples.entries()) {
    if (example.inputs.length !== fields.length || fields.some((f, j) => !f.values.includes(example.inputs[j]))) throw new Error(`Choose a value for each input in example ${i + 1}.`);
    const key = JSON.stringify(example.inputs);
    const previous = given.get(key);
    if (previous !== undefined) {
      conflicts.push(examples[previous].answer !== example.answer
        ? `Examples ${previous + 1} and ${i + 1} have the same inputs and different answers. Which fact is missing?`
        : `Examples ${previous + 1} and ${i + 1} are the same. Remove one.`);
    } else given.set(key, i);
    for (let j = 0; j < i; j++) if (example.answer !== examples[j].answer) {
      const changes = fields.filter((_, n) => examples[j].inputs[n] !== example.inputs[n]).map((f) => f.name);
      if (changes.length) contrasts.push({ left: j + 1, right: i + 1, changes });
    }
  }
  const missing = all.filter((row) => !given.has(JSON.stringify(row)));
  return { total: all.length, missing, conflicts, contrasts: contrasts.sort((a, b) => a.changes.length - b.changes.length) };
}

export function teach(original: engine.DmnModel, lesson: Lesson) {
  const { name, fields, examples } = lesson;
  const report = analyse(lesson);
  if (report.conflicts.length) throw new Error(report.conflicts[0]);
  if (!report.contrasts.length) throw new Error('Give two examples with different answers.');
  const outputType = kind(examples.map((e) => e.answer), name);
  const model = structuredClone(original);
  if (model.drgElements.some((e) => e.name === name)) throw new Error(`The name "${name}" is in use. Choose a new result name.`);
  const decision = createNode(model, 'decision', name);
  if (decision.kind !== 'decision' || decision.name !== name) throw new Error('Choose a new result name.');
  decision.variable.typeRef = outputType;
  const diagram = mainDiagram(model);
  const bounds = freeSpot(diagram, DEFAULT_SIZE.decision);
  diagram.shapes.push({ id: uid('shape'), dmnElementRef: decision.id, bounds });
  const inputs = fields.map((field, i) => {
    const type = kind(field.values, field.name);
    const found = model.drgElements.find((e) => e.name === field.name);
    const input = found ?? createNode(model, 'inputData', field.name);
    if (input.kind !== 'inputData' || input.name !== field.name || (found && input.variable.typeRef !== type)) {
      throw new Error(`"${field.name}" is in use. Choose a new name or use an input of type ${type}.`);
    }
    if (!found) {
      input.variable.typeRef = type;
      const place = freeSpot(diagram, DEFAULT_SIZE.inputData, { x: bounds.x + i * (DEFAULT_SIZE.inputData.width + 30), y: bounds.y + 160 });
      diagram.shapes.push({ id: uid('shape'), dmnElementRef: input.id, bounds: place });
    }
    const error = connect(model, input.id, decision.id);
    if (error) throw new Error(error);
    return { id: uid('clause'), expression: { kind: 'literal' as const, typeRef: type, text: input.name },
      inputValues: { text: field.values.map(toFeel).join(', ') } };
  });
  const table: engine.DecisionTable = {
    kind: 'decisionTable', id: uid('table'), hitPolicy: 'UNIQUE', inputs,
    outputs: [{ id: uid('out'), typeRef: outputType }], annotations: [],
    rules: examples.map((row) => ({
      id: uid('rule'), inputEntries: row.inputs.map((v) => ({ id: uid('cell'), text: toFeel(v) })),
      outputEntries: [{ id: uid('cell'), text: toFeel(row.answer) }], annotationEntries: [],
    })),
  };
  decision.expression = table;
  const cases: TestCase[] = examples.map((row, i) => ({
    name: `${name} · example ${i + 1}`,
    inputs: Object.fromEntries(fields.map((f, j) => [f.name, row.inputs[j]])), expect: { [name]: row.answer },
  }));
  // Expectations come directly from the examples. Refuse a table that cannot reproduce them.
  const runner = engine.createEngine(model);
  for (const c of cases) {
    const run = runner.evaluate(c.inputs, [name]);
    const problem = run.issues.find((p) => p.severity === 'error');
    if (problem || run.decisions[decision.id]?.json !== c.expect[name]) {
      throw new Error(problem?.message ?? `The table cannot reproduce "${c.name}". Check the input names and types.`);
    }
  }
  return { model, cases, decision, report };
}
