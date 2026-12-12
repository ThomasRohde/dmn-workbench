/**
 * Proposals from the agent. A proposal is a changed copy of the model (and tests) that the user
 * sees next to the current one and then accepts or rejects. Nothing here touches the live model.
 */
import type { DmnModel, DecisionTable, DrgElement, ItemDefinition } from './engine';
import type { TestsDoc } from './tests-file';
import { applyExtraOperation, boxedTarget, normalizeOperation } from './copilot/ops';
import { applyImportOperation } from './imports/ops';
import { attachedTo, connect, createNode, exprOf, findByName, findByNameOrImported, findNote, insertRule, isImported, newRule, notesOf, removeNode, renameNode, setExprOf, uid, HIT_POLICIES, KIND_LABEL, type NodeKind } from './model-ops';
import { growNote, placeNote, syncDiagram, NOTE_SIDES, type NoteSide } from './diagram';
import { copyRuleSources, documentVersion, readSources, refsFrom, setDocumentVersion, setElementSources, setRuleSources } from './sources';

export interface Change { kind: 'add' | 'change' | 'remove' | 'test'; text: string; elementId?: string; /** The change is in the wizard sidecar. */ sidecar?: boolean; /** A test case that an answer in the review made. */ review?: boolean }

export interface Operation { op: string; [key: string]: any }

function need(model: DmnModel, ref: unknown): DrgElement {
  const el = typeof ref === 'string' ? findByName(model, ref) : undefined;
  if (!el) throw new Error(`There is no element with the name "${ref}" in the model.`);
  return el;
}
/** An element that another one requires: it can be an element of an imported model (`rates.Base rate`). */
function needRequired(model: DmnModel, ref: unknown): DrgElement {
  const el = typeof ref === 'string' ? findByNameOrImported(model, ref) : undefined;
  if (!el) throw new Error(`There is no element with the name "${ref}" in the model or in its imported models.`);
  return el;
}
function tableOf(model: DmnModel, ref: unknown): DecisionTable {
  const el = need(model, ref);
  const e = exprOf(el);
  if (e?.kind !== 'decisionTable') throw new Error(`"${el.name}" is not a decision table.`);
  return e;
}
function ruleIndex(t: DecisionTable, n: unknown): number {
  const i = Number(n) - 1;
  if (!Number.isInteger(i) || i < 0 || i >= t.rules.length) throw new Error(`Rule ${n} does not exist. The table has ${t.rules.length} rules.`);
  return i;
}
function fillRule(t: DecisionTable, rule: DecisionTable['rules'][number], op: Operation) {
  const cells = (given: unknown, heads: string[], what: string): (string | undefined)[] => {
    if (given === undefined) return [];
    if (Array.isArray(given)) {
      if (given.length > heads.length) throw new Error(`The rule has ${given.length} ${what} cells, but the table has ${heads.length} ${what} columns.`);
      return given.map(v => (v === null || v === undefined ? undefined : String(v)));
    }
    if (typeof given === 'object' && given) {
      const out: (string | undefined)[] = [];
      for (const [k, v] of Object.entries(given)) {
        const i = heads.findIndex(h => h === k || h.toLowerCase() === k.toLowerCase());
        if (i < 0) throw new Error(`The table has no ${what} column "${k}". Columns: ${heads.join(', ')}.`);
        out[i] = String(v);
      }
      return out;
    }
    return [String(given)];
  };
  cells(op.when, t.inputs.map(i => i.expression.text), 'input').forEach((v, i) => { if (v !== undefined) rule.inputEntries[i].text = v; });
  cells(op.then, t.outputs.map((o, i) => o.name ?? `Output ${i + 1}`), 'output').forEach((v, i) => { if (v !== undefined) rule.outputEntries[i].text = v; });
  if (op.note !== undefined && t.annotations.length) rule.annotationEntries[0] = String(op.note);
}

// ------------------------------------------------------------------ the fields of each operation

const TABLE = ['decision', 'element'];
/**
 * The fields that each operation knows. An operation with another field is refused: a field that is ignored in
 * silence makes a change that looks complete and is not (an aggregation that was never set, for example).
 */
export const OPERATION_FIELDS: Record<string, string[]> = {
  add_rule: [...TABLE, 'when', 'then', 'note', 'source', 'index'],
  update_rule: [...TABLE, 'rule', 'when', 'then', 'note', 'source'],
  remove_rule: [...TABLE, 'rule'],
  duplicate_rule: [...TABLE, 'rule'],
  move_rule: [...TABLE, 'rule', 'to'],
  set_cell: [...TABLE, 'rule', 'column', 'part', 'text'],
  set_column: [...TABLE, 'column', 'part', 'expression', 'label', 'name', 'typeRef', 'allowedValues', 'defaultOutput'],
  set_hit_policy: [...TABLE, 'hitPolicy', 'aggregation'],
  set_table: [...TABLE, 'hitPolicy', 'aggregation', 'inputs', 'outputs', 'rules'],
  set_expression: [...TABLE, 'text', 'entry', 'path'],
  set_boxed: [...TABLE, 'kind', 'path', 'variable', 'if', 'then', 'else', 'in', 'match', 'return', 'satisfies'],
  set_type: ['element', 'typeRef'],
  set_description: ['element', 'description', 'question'],
  set_source: [...TABLE, 'rule', 'source', 'sources'],
  set_document: ['element', 'address', 'version'],
  add_element: ['kind', 'name', 'typeRef', 'description', 'question', 'requires', 'usedBy', 'expression', 'parameters', 'source', 'address', 'version'],
  add_input: ['name', 'typeRef', 'description', 'usedBy'],
  add_decision: ['name', 'typeRef', 'description', 'question', 'requires', 'usedBy', 'expression'],
  add_requirement: [...TABLE, 'requires'],
  remove_element: ['element'],
  rename_element: ['element', 'name'],
  add_annotation: ['text', 'attachTo', 'position'],
  update_annotation: ['annotation', 'note', 'text'],
  remove_annotation: ['annotation', 'note'],
  add_type: ['name', 'typeRef', 'allowedValues', 'isCollection', 'fields'],
  update_type: ['name', 'typeRef', 'allowedValues', 'isCollection', 'fields', 'removeFields', 'renameFields'],
  remove_type: ['name'],
  add_test_case: ['name', 'description', 'inputs', 'expect', 'expected'],
  update_test_case: ['name', 'description', 'inputs', 'expect', 'expected', 'newName'],
  remove_test_case: ['name'],
  add_import: ['file', 'name'],
  rename_import: ['import', 'element', 'name'],
  remove_import: ['import', 'name', 'removeUses'],
  set_sidecar: ['path', 'value'],
  remove_sidecar: ['path'],
};
/** The fields of the parts of an operation: a rule, a column and a field of a type. */
const PART_FIELDS = { rule: ['when', 'then', 'note', 'source'], input: ['expression', 'label', 'typeRef'], output: ['name', 'typeRef'], field: ['name', 'typeRef', 'allowedValues', 'isCollection', 'fields'], parameter: ['name', 'typeRef'] };
/** What the workbench adds to an operation itself, before it applies it. */
const OWN_FIELDS = ['op', 'namespace', 'locationURI', 'problem'];

/**
 * Refuses an operation that the workbench does not know, or that has a field that its kind does not know.
 * The message names the operation, the field and the fields that are allowed.
 */
export function checkOperationFields(op: Operation): void {
  const known = typeof op?.op === 'string' ? OPERATION_FIELDS[op.op] : undefined;
  if (!known) throw new Error(`The operation "${op?.op}" is not known. The operations are: ${Object.keys(OPERATION_FIELDS).join(', ')}.`);
  // an operation with nothing to set gets its own, better message below
  if (op.op === 'set_description' && op.description === undefined && op.question === undefined) return;
  const unknown = (given: unknown, allowed: string[], own: string[] = []) => (given && typeof given === 'object' && !Array.isArray(given) ? Object.keys(given).filter(k => !allowed.includes(k) && !own.includes(k)) : []);
  const refuse = (what: string, fields: string[], allowed: string[]) => {
    if (!fields.length) return;
    const hint = fields.includes('aggregation') ? ' An aggregation is a field of set_table and of set_hit_policy.' : '';
    throw new Error(`${what} does not know the field${fields.length > 1 ? 's' : ''} ${fields.map(f => `"${f}"`).join(', ')}. Its fields are: ${allowed.join(', ')}.${hint} Nothing was changed.`);
  };
  refuse(op.op, unknown(op, known, OWN_FIELDS), known);
  const parts = (list: unknown, kind: keyof typeof PART_FIELDS, what: string) => {
    for (const [i, item] of (Array.isArray(list) ? list : []).entries()) {
      refuse(`${what} ${i + 1} of ${op.op}`, unknown(item, PART_FIELDS[kind]), PART_FIELDS[kind]);
      if (kind === 'field') parts((item as { fields?: unknown })?.fields, 'field', 'A field of field');
    }
  };
  if (op.op === 'set_table') { parts(op.rules, 'rule', 'Rule'); parts(op.inputs, 'input', 'Input column'); parts(op.outputs, 'output', 'Output column'); }
  if (op.op === 'add_type' || op.op === 'update_type') parts(op.fields, 'field', 'Field');
  if (op.op === 'add_element') parts(op.parameters, 'parameter', 'Parameter');
}

/** The web address and the version of the document that a knowledge source stands for. */
function setDocument(model: DmnModel, el: DrgElement, address: unknown, version: unknown) {
  if (el.kind !== 'knowledgeSource') return;
  if (address !== undefined) {
    const a = String(address ?? '').trim();
    if (a && !/^https?:\/\//i.test(a)) throw new Error(`The address "${a}" must start with http:// or https://.`);
    if (a) el.locationURI = a; else delete el.locationURI;
  }
  if (version !== undefined) setDocumentVersion(model, el, String(version ?? ''));
}

const AGGREGATIONS = ['SUM', 'MIN', 'MAX', 'COUNT'] as const;
/** Sets the hit policy and the aggregation of a table. An aggregation needs COLLECT; `""` removes it. */
function setPolicy(t: DecisionTable, name: string, hitPolicy: unknown, aggregation: unknown) {
  if (hitPolicy !== undefined) {
    const policy = String(hitPolicy).trim().toUpperCase().replace(/[_-]+/g, ' ');
    if (!HIT_POLICIES.some(h => h.value === policy)) throw new Error(`The hit policy "${hitPolicy}" is not known. Use ${HIT_POLICIES.map(h => h.value).join(', ')}.`);
    t.hitPolicy = policy as DecisionTable['hitPolicy'];
  }
  if (aggregation !== undefined) {
    const wanted = String(aggregation ?? '').trim().toUpperCase();
    if (wanted && !(AGGREGATIONS as readonly string[]).includes(wanted)) throw new Error(`The aggregation "${aggregation}" is not known. Use ${AGGREGATIONS.join(', ')}, or "" for a list of all results.`);
    if (wanted && t.hitPolicy !== 'COLLECT') throw new Error(`An aggregation (${wanted}) needs the hit policy COLLECT, but "${name}" has ${t.hitPolicy}. Give "hitPolicy": "COLLECT" with it.`);
    t.aggregation = wanted ? (wanted as DecisionTable['aggregation']) : undefined;
  }
  // only COLLECT has an aggregation: another hit policy must not keep an old one
  if (t.hitPolicy !== 'COLLECT') t.aggregation = undefined;
  if (t.aggregation === undefined) delete t.aggregation;
}

/** A short name for an operation in a message: its place in the list, its name and what it is about. */
export function operationName(op: Operation, index: number): string {
  const about = [op.element, op.decision, op.annotation, op.name, op.import].find(v => typeof v === 'string' && v);
  const rule = op.rule !== undefined ? `, rule ${op.rule}` : '';
  return `Operation ${index + 1} (${op.op}${about ? ` "${about}"` : ''}${rule})`;
}

/**
 * Apply a list of operations to copies of the model and tests. Throws a clear error for a bad operation.
 * Gives the operations that ran but changed nothing (for example a description that the element has already),
 * so that the answer of a proposal can name them.
 */
export function applyOperations(model: DmnModel, tests: TestsDoc, ops: Operation[]): { withoutEffect: string[] } {
  const withoutEffect: string[] = [];
  const picture = () => JSON.stringify([model, tests]);
  let before = ops.length > 1 ? picture() : '';
  ops.forEach((raw, index) => {
    try {
      applyOperation(model, tests, raw);
    } catch (e) {
      // in a list of operations, say which one failed
      if (ops.length > 1 && e instanceof Error) e.message = `${operationName(raw, index)}: ${e.message}`;
      throw e;
    }
    if (ops.length > 1) {
      const after = picture();
      if (after === before) withoutEffect.push(operationName(raw, index));
      before = after;
    }
  });
  return { withoutEffect };
}

function applyOperation(model: DmnModel, tests: TestsDoc, raw: Operation) {
  {
    checkOperationFields(raw);
    const op = normalizeOperation(raw);
    switch (op.op) {
      case 'add_rule': {
        const t = tableOf(model, op.decision ?? op.element);
        const at = op.index ? Math.min(Math.max(Number(op.index) - 1, 0), t.rules.length) : t.rules.length;
        const rule = newRule(t);
        fillRule(t, rule, op);
        t.rules.splice(at, 0, rule);
        if (op.source !== undefined) setRuleSources(model, need(model, op.decision ?? op.element), at, refsFrom(model, op.source));
        break;
      }
      case 'update_rule': {
        const t = tableOf(model, op.decision ?? op.element);
        const i = ruleIndex(t, op.rule);
        fillRule(t, t.rules[i], op);
        if (op.source !== undefined) setRuleSources(model, need(model, op.decision ?? op.element), i, refsFrom(model, op.source));
        break;
      }
      case 'remove_rule': { const t = tableOf(model, op.decision ?? op.element); t.rules.splice(ruleIndex(t, op.rule), 1); break; }
      case 'duplicate_rule': {
        const t = tableOf(model, op.decision ?? op.element); const i = ruleIndex(t, op.rule); insertRule(t, i + 1, i);
        copyRuleSources(model, need(model, op.decision ?? op.element), t.rules[i].id, t.rules[i + 1].id);
        break;
      }
      case 'set_source': {
        const el = need(model, op.element ?? op.decision);
        const given = op.sources ?? op.source;
        if (given === undefined) throw new Error('set_source needs "source" (one source) or "sources" (a list). An empty list removes the sources.');
        const refs = refsFrom(model, given);
        if (op.rule !== undefined) { setRuleSources(model, el, ruleIndex(tableOf(model, el.name), op.rule), refs); break; }
        if (el.kind === 'knowledgeSource') throw new Error(`"${el.name}" is a knowledge source: it is a document, and it has no source of its own. Use set_document for its address and its version.`);
        // an empty list removes every source, also one that is a line of text only
        setElementSources(model, el, refs, refs.length === 0);
        break;
      }
      case 'set_document': {
        const el = need(model, op.element);
        if (el.kind !== 'knowledgeSource') throw new Error(`set_document works on a knowledge source, but "${el.name}" is ${KIND_LABEL[el.kind].toLowerCase()}.`);
        if (op.address === undefined && op.version === undefined) throw new Error('set_document needs "address", "version" or both. An empty text ("") removes it.');
        setDocument(model, el, op.address, op.version);
        break;
      }
      case 'set_expression': {
        const el = need(model, op.element ?? op.decision);
        if (el.kind !== 'decision' && el.kind !== 'bkm') throw new Error(`"${el.name}" has no logic.`);
        // one expression inside a boxed expression: an entry of a context, or a path
        const inner = boxedTarget(model, op);
        if (inner) { if ('set' in inner) inner.set({ kind: 'literal', id: uid('expr'), text: String(op.text ?? '') }); else inner.text = String(op.text ?? ''); break; }
        setExprOf(el, { kind: 'literal', id: exprOf(el)?.id ?? uid('expr'), text: String(op.text ?? '') });
        break;
      }
      case 'set_table': {
        const el = need(model, op.element ?? op.decision);
        if (el.kind !== 'decision' && el.kind !== 'bkm') throw new Error(`"${el.name}" has no logic.`);
        if (!Array.isArray(op.outputs) || !op.outputs.length) throw new Error('set_table needs at least one output.');
        const old = exprOf(el);
        const t: DecisionTable = {
          kind: 'decisionTable', id: old?.id ?? uid('table'), hitPolicy: 'UNIQUE',
          inputs: (Array.isArray(op.inputs) ? op.inputs : []).map((i: any) => ({ id: uid('in'), label: typeof i === 'object' ? i.label : undefined, expression: { kind: 'literal' as const, text: String(typeof i === 'string' ? i : i.expression ?? ''), typeRef: typeof i === 'object' ? i.typeRef : undefined } })),
          outputs: op.outputs.map((o: any, n: number) => ({ id: uid('out'), name: typeof o === 'string' ? o : o.name ?? (op.outputs.length === 1 ? el.name : `Output ${n + 1}`), typeRef: typeof o === 'object' ? o.typeRef : undefined })),
          annotations: [{ name: 'Note' }],
          rules: [],
        };
        setPolicy(t, el.name, op.hitPolicy ?? 'UNIQUE', op.aggregation);
        for (const r of Array.isArray(op.rules) ? op.rules : []) { const rule = newRule(t); fillRule(t, rule, r); t.rules.push(rule); }
        setExprOf(el, t);
        // a new table has new rules: the source data of the old rules goes, the data of the element stays
        (Array.isArray(op.rules) ? op.rules : []).forEach((r: any, i: number) => { if (r && typeof r === 'object' && r.source !== undefined) setRuleSources(model, el, i, refsFrom(model, r.source)); });
        if (readSources(model, el).element.length || Object.keys(readSources(model, el).rules).length) setElementSources(model, el, readSources(model, el).element);
        break;
      }
      case 'set_type': {
        const el = need(model, op.element);
        if (!('variable' in el)) throw new Error(`"${el.name}" has no type.`);
        el.variable.typeRef = op.typeRef ? String(op.typeRef) : undefined;
        break;
      }
      case 'set_description': {
        const el = need(model, op.element);
        // an operation with nothing to set must not pass without a word
        if (op.description === undefined && op.question === undefined) {
          const other = ['text', 'value', 'note', 'label'].find(k => op[k] !== undefined);
          throw new Error(`set_description for "${el.name}" has no "description" and no "question", so it would change nothing.${other ? ` It has "${other}": the text of a description goes in "description".` : ''} Give at least one of the two. An empty text ("") removes it.`);
        }
        if (op.question !== undefined && el.kind !== 'decision' && op.description === undefined) throw new Error(`set_description for "${el.name}" has only a "question", but only a decision has a question. "${el.name}" is ${KIND_LABEL[el.kind].toLowerCase()}. Use "description".`);
        if (op.description !== undefined) el.description = String(op.description ?? '') || undefined;
        if (op.question !== undefined && el.kind === 'decision') el.question = String(op.question ?? '') || undefined;
        break;
      }
      case 'add_type': {
        if (!op.name) throw new Error('add_type needs a name.');
        if (model.itemDefinitions.some(d => d.name === op.name)) throw new Error(`The data type "${op.name}" exists already.`);
        const field = (f: any): ItemDefinition => ({ id: uid('type'), name: String(f.name), typeRef: f.typeRef ? String(f.typeRef) : undefined, isCollection: !!f.isCollection, allowedValues: f.allowedValues ? { text: String(f.allowedValues) } : undefined, components: Array.isArray(f.fields) ? f.fields.map(field) : [] });
        const def = field(op);
        if (!def.components.length && !def.typeRef) def.typeRef = 'string';
        model.itemDefinitions.push(def);
        break;
      }
      case 'remove_type': {
        const i = model.itemDefinitions.findIndex(d => d.name === op.name);
        if (i < 0) throw new Error(`There is no data type with the name "${op.name}".`);
        model.itemDefinitions.splice(i, 1);
        break;
      }
      case 'set_hit_policy': {
        if (op.hitPolicy === undefined && op.aggregation === undefined) throw new Error('set_hit_policy needs "hitPolicy", "aggregation" or both.');
        setPolicy(tableOf(model, op.decision ?? op.element), String(op.decision ?? op.element), op.hitPolicy, op.aggregation);
        break;
      }
      case 'add_element': {
        const kind = ({ decision: 'decision', inputData: 'inputData', input: 'inputData', bkm: 'bkm', businessKnowledgeModel: 'bkm', knowledgeSource: 'knowledgeSource' } as Record<string, NodeKind>)[op.kind];
        if (!kind) throw new Error(`The kind "${op.kind}" is not known. Use decision, inputData, bkm or knowledgeSource.`);
        if (!op.name) throw new Error('add_element needs a name.');
        if (model.drgElements.some(e => e.name === op.name)) throw new Error(`The name "${op.name}" is used already.`);
        const el = createNode(model, kind, String(op.name)) as DrgElement;
        if (op.typeRef && 'variable' in el) el.variable.typeRef = String(op.typeRef);
        if (op.description) el.description = String(op.description);
        if (op.question && el.kind === 'decision') el.question = String(op.question);
        if (el.kind === 'bkm' && Array.isArray(op.parameters)) el.encapsulatedLogic!.parameters = op.parameters.map((p: any) => (typeof p === 'string' ? { name: p } : { name: String(p.name), typeRef: p.typeRef }));
        if (op.expression !== undefined && (el.kind === 'decision' || el.kind === 'bkm')) setExprOf(el, { kind: 'literal', id: uid('expr'), text: String(op.expression) });
        if (op.address !== undefined || op.version !== undefined) {
          if (el.kind !== 'knowledgeSource') throw new Error(`"address" and "version" are fields of a knowledge source, but "${op.name}" is ${KIND_LABEL[el.kind].toLowerCase()}.`);
          setDocument(model, el, op.address, op.version);
        }
        if (op.source !== undefined) {
          if (el.kind === 'knowledgeSource') throw new Error(`"${op.name}" is a knowledge source: it is a document, and it has no source of its own.`);
          setElementSources(model, el, refsFrom(model, op.source));
        }
        for (const r of Array.isArray(op.requires) ? op.requires : []) { const err = connect(model, needRequired(model, r).id, el.id); if (err) throw new Error(err); }
        for (const r of Array.isArray(op.usedBy) ? op.usedBy : []) { const err = connect(model, el.id, need(model, r).id); if (err) throw new Error(err); }
        break;
      }
      case 'add_requirement': { const err = connect(model, needRequired(model, op.requires).id, need(model, op.element ?? op.decision).id); if (err) throw new Error(err); break; }
      case 'remove_element': removeNode(model, needRequired(model, op.element).id); break; // for an imported element: only its node on the Map and the lines to it
      case 'rename_element': { const err = renameNode(model, tests, need(model, op.element).id, String(op.name ?? '')); if (err) throw new Error(err); break; }
      case 'add_annotation': {
        const text = String(op.text ?? '').trim();
        if (!text) throw new Error('add_annotation needs a text.');
        const names: unknown[] = Array.isArray(op.attachTo) ? op.attachTo : op.attachTo !== undefined && op.attachTo !== null ? [op.attachTo] : [];
        const targets = [...new Set(names.map(n => needRequired(model, n)))];
        for (const t of targets) if (isImported(t)) throw new Error(`"${t.name}" is an element of an imported model. A note can be attached only to an element of this model.`);
        let at: { x: number; y: number } | NoteSide | undefined;
        const pos = op.position;
        if (pos && typeof pos === 'object') {
          if (!Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) throw new Error('The position of a note is {x, y} in the units of the diagram, or one of: right, left, above, below.');
          at = { x: Number(pos.x), y: Number(pos.y) };
        } else if (pos !== undefined && pos !== null) {
          at = String(pos).toLowerCase() as NoteSide;
          if (!NOTE_SIDES.includes(at)) throw new Error(`The position "${pos}" is not known. Use right, left, above or below, or {x, y}.`);
        }
        // the elements of this proposal get their shapes first, so that the note can go next to one of them
        syncDiagram(model);
        const note = createNode(model, 'textAnnotation', text);
        for (const t of targets) { const err = connect(model, note.id, t.id); if (err) throw new Error(err); }
        placeNote(model, note.id, text, targets[0]?.id, at);
        break;
      }
      case 'update_annotation': {
        const note = findNote(model, op.annotation ?? op.note);
        const text = String(op.text ?? '').trim();
        if (!text) throw new Error('update_annotation needs a text. Use remove_annotation to remove the note.');
        note.text = text;
        growNote(model, note.id, text);
        break;
      }
      case 'remove_annotation': removeNode(model, findNote(model, op.annotation ?? op.note).id); break;
      case 'add_test_case': {
        if (!op.name) throw new Error('add_test_case needs a name.');
        if (tests.cases.some(x => x.name === op.name)) throw new Error(`A test case with the name "${op.name}" exists already. Use update_test_case.`);
        tests.cases.push({ name: String(op.name), ...(op.description ? { description: String(op.description) } : {}), inputs: op.inputs ?? {}, expect: op.expect ?? op.expected ?? {} });
        break;
      }
      case 'update_test_case': {
        const c = tests.cases.find(x => x.name === op.name);
        if (!c) throw new Error(`There is no test case with the name "${op.name}".`);
        if (op.inputs) c.inputs = op.inputs;
        if (op.expect ?? op.expected) c.expect = op.expect ?? op.expected;
        if (op.description !== undefined) c.description = String(op.description) || undefined;
        if (op.newName) c.name = String(op.newName);
        break;
      }
      case 'remove_test_case': {
        const i = tests.cases.findIndex(x => x.name === op.name);
        if (i < 0) throw new Error(`There is no test case with the name "${op.name}".`);
        tests.cases.splice(i, 1);
        break;
      }
      default: if (!applyExtraOperation(model, op, tests) && !applyImportOperation(model, tests, op)) throw new Error(`The operation "${op.op}" is not known.`);
    }
  }
}

const strip = (v: unknown) => JSON.stringify(v, (k, val) => (k === 'id' || k === 'origin' ? undefined : val));
const cellsOf = (r: DecisionTable['rules'][number]) => [...r.inputEntries.map(c => c.text || '-'), '→', ...r.outputEntries.map(c => c.text)].join(' ');

/**
 * Says which rule of the old table each rule of the new table comes from.
 * Rules are matched by id when every rule has its own id. Many models have rules without ids
 * (the DMN standard does not ask for them): then rules are matched by their content and place,
 * so that a change of one cell shows as one changed rule and not as a table of new rules.
 */
export function matchRules(before: DecisionTable['rules'], after: DecisionTable['rules']): { from: (number | undefined)[]; removed: number[] } {
  const ids = (rules: DecisionTable['rules']) => rules.every(r => !!r.id) && new Set(rules.map(r => r.id)).size === rules.length;
  const from: (number | undefined)[] = after.map(() => undefined);
  if (ids(before) && ids(after)) {
    const at = new Map(before.map((r, i) => [r.id, i]));
    after.forEach((r, i) => { from[i] = at.get(r.id); });
  } else {
    const a = before.map(r => strip(r)), b = after.map(r => strip(r));
    // the longest run of rules that are the same in both tables, in order
    const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    const same: [number, number][] = [];
    for (let i = 0, j = 0; i < a.length && j < b.length;) {
      if (a[i] === b[j]) { same.push([i, j]); i++; j++; } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++; else j++;
    }
    // between two rules that are the same, the rules in the same places are one rule that changed
    let i0 = 0, j0 = 0;
    for (const [i1, j1] of [...same, [a.length, b.length] as [number, number]]) {
      for (let k = 0; k < Math.min(i1 - i0, j1 - j0); k++) from[j0 + k] = i0 + k;
      if (i1 < a.length) from[j1] = i1;
      i0 = i1 + 1; j0 = j1 + 1;
    }
  }
  const used = new Set(from.filter((x): x is number => x !== undefined));
  return { from, removed: before.map((_r, i) => i).filter(i => !used.has(i)) };
}

/** A short, readable list of what is different between two versions. */
export function describeChanges(before: DmnModel, after: DmnModel, testsBefore: TestsDoc, testsAfter: TestsDoc): Change[] {
  const out: Change[] = [];
  const old = new Map(before.drgElements.map(e => [e.id, e]));
  for (const el of after.drgElements) {
    const prev = old.get(el.id);
    if (!prev) { out.push({ kind: 'add', elementId: el.id, text: `New ${KIND_LABEL[el.kind].toLowerCase()} "${el.name}"` }); continue; }
    if (prev.name !== el.name) out.push({ kind: 'change', elementId: el.id, text: `"${prev.name}" gets the name "${el.name}"` });
    const a = exprOf(prev), b = exprOf(el);
    if (a?.kind === 'decisionTable' && b?.kind === 'decisionTable') {
      const match = matchRules(a.rules, b.rules);
      b.rules.forEach((r, i) => {
        const p = match.from[i] === undefined ? undefined : a.rules[match.from[i]!];
        if (!p) out.push({ kind: 'add', elementId: el.id, text: `${el.name}: new rule ${i + 1} (${cellsOf(r)})` });
        else if (strip(p) !== strip(r)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: rule ${i + 1} changes to ${cellsOf(r)}` });
      });
      for (const i of match.removed) out.push({ kind: 'remove', elementId: el.id, text: `${el.name}: rule ${i + 1} is removed (${cellsOf(a.rules[i])})` });
      const kept = match.from.filter((x): x is number => x !== undefined);
      if (kept.some((x, k) => k > 0 && x < kept[k - 1])) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the rules are in a new order` });
      const policy = (t: DecisionTable) => t.hitPolicy + (t.hitPolicy === 'COLLECT' && t.aggregation ? ' ' + t.aggregation : '');
      if (policy(a) !== policy(b)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: hit policy changes to ${policy(b)}${b.hitPolicy === 'COLLECT' ? (b.aggregation ? ' (one number)' : ' (a list)') : ''}` });
      if (strip(a.inputs) !== strip(b.inputs) || strip(a.outputs) !== strip(b.outputs)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the columns change` });
    } else if (strip(a) !== strip(b)) {
      out.push({ kind: 'change', elementId: el.id, text: b?.kind === 'literal' ? `${el.name}: the expression changes to ${b.text.length > 80 ? b.text.slice(0, 80) + '…' : b.text}` : `${el.name}: the logic changes` });
    }
    const reqs = (e: DrgElement) => { const r = e as Partial<Record<'informationRequirements' | 'knowledgeRequirements' | 'authorityRequirements', unknown>>; return strip([r.informationRequirements, r.knowledgeRequirements, r.authorityRequirements]); };
    const facts = (e: DrgElement) => strip(['variable' in e ? e.variable.typeRef : '', e.description, e.kind === 'decision' ? e.question : '', e.kind === 'bkm' ? e.encapsulatedLogic?.parameters : '', e.kind === 'decisionService' ? [e.outputDecisions, e.encapsulatedDecisions] : '']);
    if (facts(prev) !== facts(el)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the type, the description or the parameters change` });
    // the source data: the document, the address or the quote of a source (the clause is in the note or the description)
    const sourceData = (m: DmnModel, e: DrgElement) => { const d = readSources(m, e); const ids = exprOf(e)?.kind === 'decisionTable' ? (exprOf(e) as DecisionTable).rules.map(r => r.id) : []; return JSON.stringify([d.element, ids.map(id => (id && d.rules[id]) || [])]); };
    if (sourceData(before, prev) !== sourceData(after, el)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the sources change (document, address or quote)` });
    const doc = (m: DmnModel, e: DrgElement) => (e.kind === 'knowledgeSource' ? JSON.stringify([e.locationURI ?? '', documentVersion(m, e) ?? '']) : '');
    if (doc(before, prev) !== doc(after, el)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the address or the version of the document changes` });
    if (reqs(prev) !== reqs(el)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the connections change` });
  }
  const kept = new Set(after.drgElements.map(e => e.id));
  for (const el of before.drgElements) if (!kept.has(el.id)) out.push({ kind: 'remove', elementId: el.id, text: `"${el.name}" is removed` });
  // the notes on the diagram, and the elements that each one is attached to
  const short = (t: string) => (t.length > 60 ? t.slice(0, 60) + '…' : t);
  const on = (m: DmnModel, id: string) => attachedTo(m, id).map(e => e.name);
  const oldNotes = new Map(notesOf(before).map(n => [n.id, n]));
  for (const n of notesOf(after)) {
    const prev = oldNotes.get(n.id);
    const names = on(after, n.id);
    if (!prev) { out.push({ kind: 'add', elementId: n.id, text: `New note "${short(n.text)}"${names.length ? ' on ' + names.join(', ') : ''}` }); continue; }
    if (prev.text !== n.text) out.push({ kind: 'change', elementId: n.id, text: `The note "${short(prev.text)}" changes to "${short(n.text)}"` });
    if (strip(on(before, n.id).sort()) !== strip([...names].sort())) out.push({ kind: 'change', elementId: n.id, text: `The note "${short(n.text)}" is ${names.length ? 'now on ' + names.join(', ') : 'not attached to an element any more'}` });
  }
  for (const n of notesOf(before)) if (!notesOf(after).some(x => x.id === n.id)) out.push({ kind: 'remove', elementId: n.id, text: `The note "${short(n.text)}" is removed` });
  if (strip(before.itemDefinitions) !== strip(after.itemDefinitions)) out.push({ kind: 'change', text: 'The data types change' });
  const oldCases = new Map(testsBefore.cases.map(c => [c.name, c]));
  for (const c of testsAfter.cases) {
    const p = oldCases.get(c.name);
    if (!p) out.push({ kind: 'test', text: `New test case "${c.name}"` });
    else if (strip(p) !== strip(c)) out.push({ kind: 'test', text: `Test case "${c.name}" changes` });
  }
  for (const c of testsBefore.cases) if (!testsAfter.cases.some(x => x.name === c.name)) out.push({ kind: 'test', text: `Test case "${c.name}" is removed` });
  return out;
}
