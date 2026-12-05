/**
 * The small operations that the Copilot actions need on top of the ones in proposals.ts:
 * one cell, one column, the place of a rule, one expression inside a boxed expression, and a change of a data type.
 * They work on copies of the model, as all operations of a proposal do.
 */
import { renameField } from '../field-rename';
import type { TestsDoc } from '../tests-file';
import type { DecisionTable, DmnModel, Expression, ItemDefinition } from '../engine';
import { exprOf, findByName, moveItem, uid } from '../model-ops';
import { PART_NAMES, blank, isLoop, slotOf, type Path, type PartName, type Step } from '../boxed';

interface Op { op: string; [key: string]: any }

function tableOf(model: DmnModel, ref: unknown): DecisionTable {
  const el = typeof ref === 'string' ? findByName(model, ref) : undefined;
  if (!el) throw new Error(`There is no element with the name "${ref}" in the model.`);
  const e = exprOf(el);
  if (e?.kind !== 'decisionTable') throw new Error(`"${el.name}" is not a decision table.`);
  return e;
}
function ruleIndex(t: DecisionTable, n: unknown): number {
  const i = Number(n) - 1;
  if (!Number.isInteger(i) || i < 0 || i >= t.rules.length) throw new Error(`Rule ${n} does not exist. The table has ${t.rules.length} rules.`);
  return i;
}
const same = (a: string | undefined, b: string) => (a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

/** Find a column by its number (from 1, inside its part) or by its expression, label or name. */
export function findColumn(t: DecisionTable, column: unknown, part?: unknown): { part: 'input' | 'output' | 'annotation'; index: number } {
  const want = part === undefined || part === null ? undefined : String(part).toLowerCase().replace(/^note$/, 'annotation');
  if (want && !['input', 'output', 'annotation'].includes(want)) throw new Error(`The part "${part}" is not known. Use input, output or annotation.`);
  const heads = {
    input: t.inputs.map(i => [i.expression.text, i.label]),
    output: t.outputs.map((o, i) => [o.name, o.label, `Output ${i + 1}`]),
    annotation: t.annotations.map(a => [a.name]),
  };
  const parts = (want ? [want] : ['input', 'output', 'annotation']) as ('input' | 'output' | 'annotation')[];
  if (typeof column === 'number' || /^\d+$/.test(String(column))) {
    const p = (want ?? 'input') as 'input' | 'output' | 'annotation';
    const index = Number(column) - 1;
    if (index < 0 || index >= heads[p].length) throw new Error(`The table has no ${p} column ${column}. It has ${heads[p].length}.`);
    return { part: p, index };
  }
  for (const p of parts) {
    const index = heads[p].findIndex(names => names.some(n => n !== undefined && same(n, String(column))));
    if (index >= 0) return { part: p, index };
  }
  throw new Error(`The table has no column "${column}". Input columns: ${heads.input.map(h => h[0]).join(', ') || 'none'}. Output columns: ${heads.output.map(h => h[0] ?? h[2]).join(', ')}.`);
}

/**
 * "entry0/body/item2/cell1.2/callee/binding0" as a path into a boxed expression. The boxes of a conditional, a
 * filter or a loop have their names of the file: if, then, else, in, match, return, satisfies.
 */
export function parsePath(key: string): Path {
  return key.split('/').filter(Boolean).map((part): Step => {
    let m;
    if (part === 'callee' || part === 'body') return { t: part };
    if (part === 'return' || part === 'satisfies') return { t: 'body' };
    if ((PART_NAMES as string[]).includes(part)) return { t: 'part', name: part as PartName };
    if ((m = /^(entry|binding|item)(\d+)$/.exec(part))) return { t: m[1] as 'entry' | 'binding' | 'item', i: Number(m[2]) };
    if ((m = /^cell(\d+)\.(\d+)$/.exec(part))) return { t: 'cell', r: Number(m[1]), c: Number(m[2]) };
    throw new Error(`The path "${key}" is not valid at "${part}". A path looks like entry0/body, item2 or then/else.`);
  });
}

function typeOfName(model: DmnModel, name: unknown): ItemDefinition {
  const def = model.itemDefinitions.find(d => d.name === name) ?? model.itemDefinitions.find(d => same(d.name, String(name)));
  if (!def) throw new Error(`There is no data type with the name "${name}". The types are: ${model.itemDefinitions.map(d => d.name).join(', ') || 'none'}.`);
  return def;
}
const values = (v: unknown, old?: { text: string }) => (v === undefined ? old : String(v).trim() ? { ...(old ?? {}), text: String(v).trim() } : undefined);

/** The FEEL text of the boxes that a set_boxed operation can give, by the kind of the expression. */
const BOXED_FIELDS: Record<string, string[]> = {
  conditional: ['if', 'then', 'else'],
  filter: ['in', 'match'],
  for: ['in', 'return'],
  some: ['in', 'satisfies'],
  every: ['in', 'satisfies'],
};

/**
 * set_boxed: makes a boxed conditional, filter or loop the logic of an element, or the part at "path" of its
 * boxed logic. Each box gets FEEL text. A box that the operation does not name stays as it is when the place
 * has an expression of that kind already; else it is empty.
 */
export function setBoxed(model: DmnModel, op: Op) {
  const el = findByName(model, String(op.element ?? op.decision));
  if (!el) throw new Error(`There is no element with the name "${op.element ?? op.decision}" in the model.`);
  if (el.kind !== 'decision' && el.kind !== 'bkm') throw new Error(`"${el.name}" has no logic.`);
  const kind = String(op.kind ?? '').toLowerCase().replace(/^if$/, 'conditional');
  const fields = BOXED_FIELDS[kind];
  if (!fields) throw new Error(`set_boxed needs "kind": conditional, filter, for, some or every. It got "${op.kind}".`);
  for (const other of ['if', 'then', 'else', 'in', 'match', 'return', 'satisfies']) if (op[other] !== undefined && !fields.includes(other)) throw new Error(`A boxed ${kind} has no box "${other}". Its boxes are: ${fields.join(', ')}.`);
  const loop = kind === 'for' || kind === 'some' || kind === 'every';
  if (op.variable !== undefined && !loop) throw new Error(`A boxed ${kind} has no "variable". Only for, some and every give a name to one item.`);
  const slot = slotOf(el, op.path === undefined ? [] : parsePath(String(op.path)));
  if (!slot) throw new Error(`"${el.name}" has no expression at the path "${op.path}".`);
  const old = slot.get();
  const x = old?.kind === kind ? old : blank(kind as 'conditional');
  if (isLoop(x)) x.variable = op.variable !== undefined ? String(op.variable).trim() || 'item' : x.variable;
  const boxes = x as unknown as Record<string, { expression?: Expression }>;
  for (const f of fields) {
    if (op[f] === undefined) continue;
    const box = boxes[f === 'return' || f === 'satisfies' ? 'body' : f];
    const now = box.expression;
    if (now?.kind === 'literal') now.text = String(op[f]);
    else box.expression = { kind: 'literal', id: uid('expr'), text: String(op[f]) };
  }
  if (x !== old) slot.set(x);
}

/** Other names for operations that exist already. */
export function normalizeOperation(op: Op): Op {
  if (op.op === 'add_input') return { ...op, op: 'add_element', kind: 'inputData' };
  if (op.op === 'add_decision') return { ...op, op: 'add_element', kind: 'decision' };
  return op;
}

/** Apply one of the extra operations. Gives false when the operation is not one of them. */
export function applyExtraOperation(model: DmnModel, op: Op, tests: TestsDoc | null = null): boolean {
  switch (op.op) {
    case 'set_boxed': setBoxed(model, op); return true;
    case 'set_cell': {
      const t = tableOf(model, op.decision ?? op.element);
      const r = ruleIndex(t, op.rule);
      const col = findColumn(t, op.column ?? 1, op.part);
      const text = String(op.text ?? '');
      const rule = t.rules[r];
      if (col.part === 'input') rule.inputEntries[col.index].text = text.trim() === '' ? '-' : text;
      else if (col.part === 'output') rule.outputEntries[col.index].text = text;
      else { while (rule.annotationEntries.length <= col.index) rule.annotationEntries.push(''); rule.annotationEntries[col.index] = text; }
      return true;
    }
    case 'move_rule': {
      const t = tableOf(model, op.decision ?? op.element);
      const from = ruleIndex(t, op.rule), to = ruleIndex(t, op.to);
      moveItem(t.rules, from, to);
      return true;
    }
    case 'set_column': {
      const t = tableOf(model, op.decision ?? op.element);
      const col = findColumn(t, op.column ?? 1, op.part);
      if (col.part === 'input') {
        const c = t.inputs[col.index];
        if (op.expression !== undefined) c.expression.text = String(op.expression);
        if (op.label !== undefined) c.label = String(op.label).trim() || undefined;
        if (op.typeRef !== undefined) c.expression.typeRef = String(op.typeRef).trim() || undefined;
        if (op.allowedValues !== undefined) c.inputValues = values(op.allowedValues, c.inputValues);
      } else if (col.part === 'output') {
        const c = t.outputs[col.index];
        if (op.name !== undefined) c.name = String(op.name).trim() || undefined;
        if (op.label !== undefined) c.label = String(op.label).trim() || undefined;
        if (op.typeRef !== undefined) c.typeRef = String(op.typeRef).trim() || undefined;
        if (op.allowedValues !== undefined) c.outputValues = values(op.allowedValues, c.outputValues);
        if (op.defaultOutput !== undefined) c.defaultOutputEntry = String(op.defaultOutput).trim() ? { ...(c.defaultOutputEntry ?? { kind: 'literal' as const, id: uid('expr') }), text: String(op.defaultOutput).trim() } : undefined;
      } else if (op.name !== undefined) t.annotations[col.index].name = String(op.name);
      return true;
    }
    case 'update_type': {
      const def = typeOfName(model, op.name);
      if (op.typeRef !== undefined) { def.typeRef = String(op.typeRef).trim() || undefined; if (def.typeRef) def.components = []; }
      if (op.isCollection !== undefined) def.isCollection = !!op.isCollection;
      if (op.allowedValues !== undefined) def.allowedValues = values(op.allowedValues, def.allowedValues);
      // a rename comes first, so that "fields" can use the new name in the same operation
      for (const r of Array.isArray(op.renameFields) ? op.renameFields : []) {
        const unknown = Object.keys(r ?? {}).filter(k => k !== 'from' && k !== 'to' && k !== 'allowUnsure');
        if (!r?.from || !r?.to || unknown.length) throw new Error('Each entry of renameFields of update_type is {from, to, allowUnsure?}: the name of the field now, and its new name.');
        const index = def.components.findIndex(x => x.name === r.from);
        if (index < 0) throw new Error(`The data type "${def.name}" has no field "${r.from}".`);
        const result = renameField(model, tests, def, index, String(r.to));
        if (result.error) throw new Error(result.error);
        // a use that cannot be changed for sure must not pass in silence: the model would break with no message
        if (result.unsure.length && r.allowUnsure !== true) throw new Error(`The field "${r.from}" of "${def.name}" was not renamed, because ${result.unsure.map(n => `"${n}"`).join(', ')} may use it in a way that cannot be changed for sure (a value of a type that is not known, a context that builds the value, or text with a syntax error). Send the rename with "allowUnsure: true" and, in the same proposal, the new text of ${result.unsure.length === 1 ? 'that element' : 'those elements'} with set_expression or set_cell.`);
      }
      for (const f of Array.isArray(op.fields) ? op.fields : []) {
        if (!f?.name) throw new Error('Each field of update_type needs a name.');
        let field = def.components.find(x => x.name === f.name);
        if (!field) { field = { id: uid('field'), name: String(f.name), typeRef: 'string', isCollection: false, components: [] }; def.components.push(field); def.typeRef = undefined; def.allowedValues = undefined; }
        if (f.typeRef !== undefined) field.typeRef = String(f.typeRef).trim() || undefined;
        if (f.isCollection !== undefined) field.isCollection = !!f.isCollection;
        if (f.allowedValues !== undefined) field.allowedValues = values(f.allowedValues, field.allowedValues);
      }
      for (const name of Array.isArray(op.removeFields) ? op.removeFields : []) def.components = def.components.filter(x => x.name !== name);
      return true;
    }
    default: return false;
  }
}

/**
 * Where a set_expression with "entry" or "path" writes: one FEEL text inside a boxed expression.
 * "entry" is the name of an entry of a context ("result" for the entry without a name).
 * Gives null when the operation has neither, so that the whole logic is replaced as before.
 */
export function boxedTarget(model: DmnModel, op: Op): Extract<Expression, { kind: 'literal' }> | { set: (e: Expression) => void } | null {
  if (op.entry === undefined && op.path === undefined) return null;
  const el = findByName(model, String(op.element ?? op.decision));
  if (!el) throw new Error(`There is no element with the name "${op.element ?? op.decision}" in the model.`);
  let path: Path;
  if (op.path !== undefined) path = parsePath(String(op.path));
  else {
    const root = exprOf(el);
    if (root?.kind !== 'context') throw new Error(`"${el.name}" is not a boxed context, so it has no entries. Leave "entry" out to replace its whole logic.`);
    const i = root.entries.findIndex(x => (x.variable?.name ?? 'result') === op.entry || same(x.variable?.name ?? 'result', String(op.entry)));
    if (i < 0) throw new Error(`The context of "${el.name}" has no entry "${op.entry}". Its entries are: ${root.entries.map(x => x.variable?.name ?? 'result').join(', ')}.`);
    path = [{ t: 'entry', i }];
  }
  const slot = slotOf(el, path);
  if (!slot) throw new Error(`"${el.name}" has no expression at the path "${op.path ?? op.entry}".`);
  const now = slot.get();
  if (now?.kind === 'literal') return now;
  return { set: e => slot.set(e) };
}
