/**
 * Proposals from the agent. A proposal is a changed copy of the model (and tests) that the user
 * sees next to the current one and then accepts or rejects. Nothing here touches the live model.
 */
import type { DmnModel, DecisionTable, DrgElement } from './engine';
import type { TestsDoc } from './tests-file';
import { connect, createNode, exprOf, findByName, insertRule, newRule, removeNode, renameNode, setExprOf, uid, KIND_LABEL, type NodeKind } from './model-ops';

export interface Change { kind: 'add' | 'change' | 'remove' | 'test'; text: string; elementId?: string }

export interface Operation { op: string; [key: string]: any }

function need(model: DmnModel, ref: unknown): DrgElement {
  const el = typeof ref === 'string' ? findByName(model, ref) : undefined;
  if (!el) throw new Error(`There is no element with the name "${ref}" in the model.`);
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

/** Apply a list of operations to copies of the model and tests. Throws a clear error for a bad operation. */
export function applyOperations(model: DmnModel, tests: TestsDoc, ops: Operation[]) {
  for (const op of ops) {
    switch (op.op) {
      case 'add_rule': {
        const t = tableOf(model, op.decision ?? op.element);
        const at = op.index ? Math.min(Math.max(Number(op.index) - 1, 0), t.rules.length) : t.rules.length;
        const rule = newRule(t);
        fillRule(t, rule, op);
        t.rules.splice(at, 0, rule);
        break;
      }
      case 'update_rule': { const t = tableOf(model, op.decision ?? op.element); fillRule(t, t.rules[ruleIndex(t, op.rule)], op); break; }
      case 'remove_rule': { const t = tableOf(model, op.decision ?? op.element); t.rules.splice(ruleIndex(t, op.rule), 1); break; }
      case 'duplicate_rule': { const t = tableOf(model, op.decision ?? op.element); const i = ruleIndex(t, op.rule); insertRule(t, i + 1, i); break; }
      case 'set_expression': {
        const el = need(model, op.element ?? op.decision);
        if (el.kind !== 'decision' && el.kind !== 'bkm') throw new Error(`"${el.name}" has no logic.`);
        setExprOf(el, { kind: 'literal', id: exprOf(el)?.id ?? uid('expr'), text: String(op.text ?? '') });
        break;
      }
      case 'set_hit_policy': { tableOf(model, op.decision ?? op.element).hitPolicy = String(op.hitPolicy).toUpperCase() as any; break; }
      case 'add_element': {
        const kind = ({ decision: 'decision', inputData: 'inputData', input: 'inputData', bkm: 'bkm', businessKnowledgeModel: 'bkm', knowledgeSource: 'knowledgeSource' } as Record<string, NodeKind>)[op.kind];
        if (!kind) throw new Error(`The kind "${op.kind}" is not known. Use decision, inputData, bkm or knowledgeSource.`);
        if (!op.name) throw new Error('add_element needs a name.');
        if (model.drgElements.some(e => e.name === op.name)) throw new Error(`The name "${op.name}" is used already.`);
        const el = createNode(model, kind, String(op.name)) as DrgElement;
        if (op.typeRef && 'variable' in el) el.variable.typeRef = String(op.typeRef);
        if (op.description) el.description = String(op.description);
        if (el.kind === 'bkm' && Array.isArray(op.parameters)) el.encapsulatedLogic!.parameters = op.parameters.map((p: any) => (typeof p === 'string' ? { name: p } : { name: String(p.name), typeRef: p.typeRef }));
        if (op.expression !== undefined && (el.kind === 'decision' || el.kind === 'bkm')) setExprOf(el, { kind: 'literal', id: uid('expr'), text: String(op.expression) });
        for (const r of Array.isArray(op.requires) ? op.requires : []) { const err = connect(model, need(model, r).id, el.id); if (err) throw new Error(err); }
        for (const r of Array.isArray(op.usedBy) ? op.usedBy : []) { const err = connect(model, el.id, need(model, r).id); if (err) throw new Error(err); }
        break;
      }
      case 'add_requirement': { const err = connect(model, need(model, op.requires).id, need(model, op.element ?? op.decision).id); if (err) throw new Error(err); break; }
      case 'remove_element': removeNode(model, need(model, op.element).id); break;
      case 'rename_element': { const err = renameNode(model, tests, need(model, op.element).id, String(op.name ?? '')); if (err) throw new Error(err); break; }
      case 'add_test_case': {
        if (!op.name) throw new Error('add_test_case needs a name.');
        tests.cases.push({ name: String(op.name), inputs: op.inputs ?? {}, expect: op.expect ?? op.expected ?? {} });
        break;
      }
      case 'update_test_case': {
        const c = tests.cases.find(x => x.name === op.name);
        if (!c) throw new Error(`There is no test case with the name "${op.name}".`);
        if (op.inputs) c.inputs = op.inputs;
        if (op.expect ?? op.expected) c.expect = op.expect ?? op.expected;
        break;
      }
      case 'remove_test_case': {
        const i = tests.cases.findIndex(x => x.name === op.name);
        if (i < 0) throw new Error(`There is no test case with the name "${op.name}".`);
        tests.cases.splice(i, 1);
        break;
      }
      default: throw new Error(`The operation "${op.op}" is not known.`);
    }
  }
}

const strip = (v: unknown) => JSON.stringify(v, (k, val) => (k === 'id' ? undefined : val));
const cellsOf = (r: DecisionTable['rules'][number]) => [...r.inputEntries.map(c => c.text || '-'), '→', ...r.outputEntries.map(c => c.text)].join(' ');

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
      const prevRules = new Map(a.rules.map((r, i) => [r.id, { r, i }]));
      b.rules.forEach((r, i) => {
        const p = r.id ? prevRules.get(r.id) : undefined;
        if (!p) out.push({ kind: 'add', elementId: el.id, text: `${el.name}: new rule ${i + 1} (${cellsOf(r)})` });
        else if (strip(p.r) !== strip(r)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: rule ${i + 1} changes to ${cellsOf(r)}` });
      });
      const kept = new Set(b.rules.map(r => r.id));
      a.rules.forEach((r, i) => { if (!kept.has(r.id)) out.push({ kind: 'remove', elementId: el.id, text: `${el.name}: rule ${i + 1} is removed (${cellsOf(r)})` }); });
      if (a.hitPolicy !== b.hitPolicy) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: hit policy changes to ${b.hitPolicy}` });
      if (strip(a.inputs) !== strip(b.inputs) || strip(a.outputs) !== strip(b.outputs)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the columns change` });
    } else if (strip(a) !== strip(b)) {
      out.push({ kind: 'change', elementId: el.id, text: b?.kind === 'literal' ? `${el.name}: the expression changes to ${b.text.length > 80 ? b.text.slice(0, 80) + '…' : b.text}` : `${el.name}: the logic changes` });
    }
    const reqs = (e: any) => strip([e.informationRequirements, e.knowledgeRequirements, e.authorityRequirements]);
    if (reqs(prev) !== reqs(el)) out.push({ kind: 'change', elementId: el.id, text: `${el.name}: the connections change` });
  }
  const kept = new Set(after.drgElements.map(e => e.id));
  for (const el of before.drgElements) if (!kept.has(el.id)) out.push({ kind: 'remove', elementId: el.id, text: `"${el.name}" is removed` });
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
