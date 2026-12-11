/**
 * The model as data for the Python runtime (since 1.22, issue 214): the elements of the DRG, their logic as trees of
 * FEEL (parsed by the engine, with the names of the model), the types, and the facts that `decide` needs (the
 * decisions that the model offers, their inputs and results). runtime.py reads it; see the comment at the top of
 * its model part for the form. No Node: the Excel target uses it too.
 */
import * as engineModule from '@dmn-workbench/engine';
import type { DecisionTable, DmnModel, Engine, Expression, FeelNode, FeelTypeNode, ItemDefinition } from '@dmn-workbench/engine';
import type { Decider } from './decider';

/** A tree of FEEL as runtime.py reads it: a list whose first item says the kind. */
export type FeelArray = unknown[];

const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ');

/** A FEEL type tree as runtime.py reads it. */
function typeArray(t: FeelTypeNode): FeelArray {
  switch (t.kind) {
    case 'named':
      return ['T', t.name];
    case 'list':
      return ['Tl', typeArray(t.of)];
    case 'range':
      return ['Tr', typeArray(t.of)];
    case 'context':
      return ['Tc', t.fields.map((f) => [f.name, typeArray(f.type)])];
    case 'function':
      return ['Tf', t.params.map(typeArray), typeArray(t.result)];
  }
}

/** A FEEL parse tree of the engine as the compact tree of runtime.py. */
export function feelArray(node: FeelNode): FeelArray {
  const a = feelArray;
  switch (node.type) {
    case 'num':
      return ['n', String(node.value)];
    case 'str':
      return ['s', node.value];
    case 'bool':
      return ['b', node.value];
    case 'null':
      return ['0'];
    case 'name':
      return ['v', node.name];
    case 'temporal':
      return ['@', node.value];
    case 'list':
      return ['l', node.items.map(a)];
    case 'context':
      return ['c', node.entries.map((e) => [e.key, a(e.value)])];
    case 'range':
      return ['r', a(node.low), a(node.high), node.lowInclusive, node.highInclusive];
    case 'unaryCmp':
      return ['u', node.op, a(node.expr)];
    case 'binary':
      return [node.op, a(node.left), a(node.right)];
    case 'neg':
      return ['neg', a(node.expr)];
    case 'between':
      return ['btw', a(node.expr), a(node.low), a(node.high)];
    case 'in':
      return ['in', a(node.expr), node.tests.map(a)];
    case 'instanceOf':
      return ['is', a(node.expr), typeArray(node.of)];
    case 'path':
      return ['.', a(node.expr), node.name];
    case 'filter':
      return ['[]', a(node.expr), a(node.filter)];
    case 'call':
      return ['()', a(node.fn), node.args.map(a), node.names ?? null];
    case 'if':
      return ['if', a(node.cond), a(node.then), a(node.else)];
    case 'for':
    case 'quantified':
      return [node.type === 'for' ? 'for' : node.every ? 'every' : 'some', node.iterators.map((i) => [i.name, a(i.in), i.to ? a(i.to) : null]), a(node.body)];
    case 'function':
      return ['fn', node.params.map((p) => [p.name, p.type ? typeArray(p.type) : null]), a(node.body), node.external];
    case 'unaryTests':
      return ['ut', node.tests.map(a), node.negate];
    case 'any':
      return ['-'];
  }
}

/** The facts of a model for runtime.py, or the problems that stop the Python target. */
export function pythonModelData(model: DmnModel, decider: Decider): { data?: Record<string, unknown>; problems: string[] } {
  const problems: string[] = [];
  if (model.imports.length)
    return { problems: [`The model "${model.name}" imports other models (${model.imports.map((i) => `"${i.name || i.namespace}"`).join(', ')}). The Python target does not take DMN imports yet.`] };
  const engine: Engine = engineModule.createEngine(model);
  /** A FEEL text: null for no text, ["!", message] for a syntax error. */
  const feel = (text: string | undefined, mode: 'expression' | 'unaryTests'): FeelArray | null => {
    if (text === undefined || !text.trim()) return null;
    const t = engineModule.feelTree(engine, text, mode);
    return t.node ? feelArray(t.node) : ['!', t.error ?? 'The text is not valid FEEL.'];
  };
  /** The tests of a type: null when there is no text, or when it is not valid FEEL (the engine does not use it then). */
  const typeTests = (text: string | undefined) => {
    const t = feel(text, 'unaryTests');
    return t && t[0] !== '!' ? t : null;
  };
  const typeData = (item: ItemDefinition): Record<string, unknown> => ({
    n: item.name,
    ...(item.typeRef !== undefined ? { t: item.typeRef } : {}),
    l: item.isCollection,
    f: item.components.map(typeData),
    ...(typeTests(item.allowedValues?.text) ? { av: typeTests(item.allowedValues?.text), avt: item.allowedValues!.text } : {}),
    ...(typeTests(item.typeConstraint?.text) ? { tc: typeTests(item.typeConstraint?.text), tct: item.typeConstraint!.text } : {}),
  });

  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const where = (name: string) => `"${name}"`;
  const expr = (x: Expression, owner: string): Record<string, unknown> => {
    const base = x.typeRef !== undefined ? { t: x.typeRef } : {};
    const sub = (e: Expression | undefined) => (e ? expr(e, owner) : null);
    switch (x.kind) {
      case 'literal':
        return { k: 'lit', ...base, e: feel(x.text, 'expression'), text: x.text };
      case 'decisionTable':
        return { k: 'table', ...base, ...tableData(x) };
      case 'function':
        return { k: 'fn', ...base, params: x.parameters.map((p) => [normalizeName(p.name), p.typeRef ?? null, p.name]), body: sub(x.body), ...(x.functionKind ? { fk: x.functionKind } : {}) };
      case 'context':
        return { k: 'ctx', ...base, entries: x.entries.map((e) => [e.variable?.name ?? null, e.variable?.typeRef ?? null, sub(e.expression)]) };
      case 'invocation':
        return { k: 'call', ...base, callee: sub(x.callee), calleeText: x.callee?.kind === 'literal' ? x.callee.text : null, bind: x.bindings.map((b) => [b.parameter.name, sub(b.expression)]) };
      case 'list':
        return { k: 'list', ...base, items: x.items.map((i) => expr(i, owner)) };
      case 'relation':
        return { k: 'rel', ...base, cols: x.columns.map((c) => [c.name, c.typeRef ?? null]), rows: x.rows.map((r) => x.columns.map((_, i) => sub(r.cells[i]))) };
      case 'conditional':
      case 'filter':
      case 'for':
      case 'some':
      case 'every':
        return {
          k: 'boxed',
          ...base,
          kind: x.kind,
          var: x.kind === 'conditional' || x.kind === 'filter' ? '' : x.variable,
          parts: Object.fromEntries(engineModule.boxedParts(x).map((p) => [p.name, sub(p.part.expression)])),
        };
      case 'unsupported':
        problems.push(`${where(owner)} has a boxed expression of the kind "${x.elementName}". The Python target cannot write it yet.`);
        return { k: 'unsup', ...base, what: x.elementName };
    }
  };
  const tableData = (t: DecisionTable) => {
    const columns = t.inputs.length;
    return {
      hp: t.hitPolicy,
      ...(t.aggregation ? { agg: t.aggregation } : {}),
      in: t.inputs.map((i) => feel(i.expression.text, 'expression')),
      inText: t.inputs.map((i) => i.expression.text),
      out: t.outputs.map((o) => ({
        ...(o.name !== undefined ? { name: o.name } : {}),
        ...(o.typeRef !== undefined ? { t: o.typeRef } : {}),
        def: o.defaultOutputEntry ? feel(o.defaultOutputEntry.text, 'expression') : null,
        ov: o.outputValues ? feel(o.outputValues.text, 'unaryTests') : null,
      })),
      rules: t.rules.map((r) => ({
        in: Array.from({ length: columns }, (_, c) => {
          const text = r.inputEntries[c]?.text ?? '';
          return text.trim() === '' || text.trim() === '-' ? null : feel(text, 'unaryTests');
        }),
        out: t.outputs.map((_, c) => feel(r.outputEntries[c]?.text ?? '', 'expression')),
      })),
      // the facts of the reason line (see why.ts): the short name of each input, the text of each rule cell, the notes
      why: {
        labels: t.inputs.map((i) => i.label || i.expression.text.trim().split('.').pop() || i.expression.text),
        entries: t.rules.map((r) => t.inputs.map((_, i) => r.inputEntries[i]?.text ?? '-')),
        notes: t.rules.map((r) => {
          const out: string[] = [];
          for (const [c, text] of (r.annotationEntries ?? []).entries()) {
            const n = (text ?? '').trim();
            if (!n || n === '-') continue;
            const name = t.annotations[c]?.name?.trim();
            const line = t.annotations.length > 1 && name ? `${name}: ${n}` : n;
            if (!out.includes(line)) out.push(line);
          }
          return out;
        }),
      },
    };
  };

  const elements: Record<string, Record<string, unknown>> = {};
  const otherNames: string[] = [];
  const otherIds: string[] = [];
  const kindOf = (id: string) => byId.get(id)?.kind;
  for (const e of model.drgElements) {
    const head = { id: e.id, name: e.name, vn: normalizeName(e.name) };
    switch (e.kind) {
      case 'inputData':
        elements[e.id] = { k: 'i', ...head, ...(e.variable.typeRef !== undefined ? { t: e.variable.typeRef } : {}) };
        break;
      case 'decision':
        elements[e.id] = {
          k: 'd',
          ...head,
          ...(e.variable.typeRef !== undefined ? { t: e.variable.typeRef } : {}),
          req: e.informationRequirements.map((r) => r.requiredInput ?? r.requiredDecision).filter((id): id is string => !!id && (kindOf(id) === 'inputData' || kindOf(id) === 'decision')),
          know: e.knowledgeRequirements.map((k) => k.requiredKnowledge).filter((id) => kindOf(id) === 'bkm' || kindOf(id) === 'decisionService'),
          x: e.expression ? expr(e.expression, e.name) : null,
        };
        break;
      case 'bkm':
        elements[e.id] = {
          k: 'b',
          ...head,
          know: e.knowledgeRequirements.map((k) => k.requiredKnowledge).filter((id) => kindOf(id) === 'bkm' || kindOf(id) === 'decisionService'),
          x: e.encapsulatedLogic ? expr(e.encapsulatedLogic, e.name) : null,
        };
        break;
      case 'decisionService': {
        const known = (ids: string[], kinds: string[]) => ids.filter((id) => kinds.includes(kindOf(id) ?? ''));
        elements[e.id] = {
          k: 's',
          ...head,
          ...(e.variable?.typeRef !== undefined ? { t: e.variable.typeRef } : {}),
          in: known(e.inputData, ['inputData']),
          dec: known(e.inputDecisions, ['decision']),
          out: known(e.outputDecisions, ['decision']),
        };
        break;
      }
      default:
        otherNames.push(head.vn);
        otherIds.push(e.id);
    }
  }
  const types: Record<string, unknown> = {};
  for (const t of model.itemDefinitions) types[t.name] = typeData(t);

  // the facts of decide: the decisions that the model offers, and the other decisions that decide takes by name
  const services = model.drgElements.filter((e) => e.kind === 'decisionService');
  const decisions = model.drgElements.filter((e) => e.kind === 'decision');
  const items: Record<string, unknown> = {};
  for (const name of [...decider.decisions.map((d) => d.name), ...decider.otherDecisions]) {
    const info = decider.info(name);
    const e = services.find((s) => s.name === name) ?? decisions.find((d) => d.name === name);
    if (!info || !e) continue;
    if (e.kind === 'decisionService') {
      const asFunction = e.inputDecisions.length > 0 || !!e.variable?.typeRef?.trim();
      const targets = e.outputDecisions.filter((id) => kindOf(id) === 'decision').map((id) => [id, byId.get(id)!.name]);
      const inputIds: Record<string, string> = {};
      for (const [id] of targets) for (const i of engine.inputsOf(id as string)) inputIds[i.name] = i.id;
      items[name] = { info, targets, inputIds, service: asFunction ? e.id : null, inputKeys: e.inputData };
    } else if (e.kind === 'decision') {
      const inputIds: Record<string, string> = {};
      for (const i of engine.inputsOf(e.id)) inputIds[i.name] = i.id;
      items[name] = { info, targets: [[e.id, e.name]], inputIds, service: null, inputKeys: [] };
    }
  }
  if (problems.length) return { problems };
  return {
    problems,
    data: {
      model: { name: model.name, namespace: model.namespace },
      types,
      elements,
      otherNames,
      otherIds,
      decide: {
        offered: decider.decisions.map((d) => d.name),
        others: decider.otherDecisions,
        modelInputs: model.drgElements.filter((e) => e.kind === 'inputData').map((e) => e.name),
        elementNames: model.drgElements.filter((e) => e.kind !== 'inputData' && e.kind !== 'knowledgeSource').map((e) => e.name),
        items,
      },
    },
  };
}
