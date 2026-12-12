/**
 * The model as data for the Python runtime (since 1.22, issue 214): the elements of the DRG, their logic as trees of
 * FEEL (parsed by the engine, with the names of the model), the types, and the facts that `decide` needs (the
 * decisions that the model offers, their inputs and results). runtime.py reads it; see the comment at the top of
 * its model part for the form. No Node: the Excel target uses it too.
 */
import * as engineModule from '@dmn-workbench/engine';
import type { DecisionTable, DmnModel, DrgElement, Engine, Expression, FeelNode, FeelTypeNode, ItemDefinition } from '@dmn-workbench/engine';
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

/**
 * The facts of a model for runtime.py, or the problems that stop the Python target. `imports`: the DMN texts of the
 * models that it imports (and that those import), as the decider got them (since 1.24).
 */
export function pythonModelData(model: DmnModel, decider: Decider, imports: string[] = []): { data?: Record<string, unknown>; problems: string[] } {
  const problems: string[] = [];
  const supplied: Record<string, DmnModel> = {};
  for (const text of imports) {
    const m = engineModule.parseDmn(text).model;
    if (m?.namespace && !supplied[m.namespace]) supplied[m.namespace] = m;
  }
  const engine: Engine = engineModule.createEngine(model, { imports: supplied });
  // the main model first, then each imported model, as the engine loaded them
  const units = engineModule.engineUnits(engine);
  const unitOf = new Map<string, number>();
  units.forEach((u, i) => unitOf.set(u.model.namespace, i));
  const byIdOf = units.map((u) => new Map(u.model.drgElements.map((e) => [e.id, e])));
  /** The key of an element, as the engine keys its result: the id in the main model, `namespace#id` in an imported model. */
  const keyOf = (u: number, id: string) => (u === 0 ? id : `${units[u].model.namespace}#${id}`);
  /** The element that a link of the model u points to: an id of that model, or `namespace#id` (as `resolve` of the engine). */
  const resolveRef = (u: number, ref: string): { u: number; e: DrgElement } | undefined => {
    const local = byIdOf[u].get(ref);
    if (local) return { u, e: local };
    const at = ref.lastIndexOf('#');
    if (at < 0) return undefined;
    const t = unitOf.get(ref.slice(0, at));
    const e = t === undefined ? undefined : byIdOf[t].get(ref.slice(at + 1));
    return t !== undefined && e ? { u: t, e } : undefined;
  };
  /** The keys of the links of the model u to elements of these kinds (the engine reports the others, and the build stops). */
  const linked = (u: number, refs: string[], kinds: DrgElement['kind'][]) =>
    refs.flatMap((ref) => {
      const found = resolveRef(u, ref);
      return found && kinds.includes(found.e.kind) ? [keyOf(found.u, found.e.id)] : [];
    });
  /** A FEEL text: null for no text, ["!", message] for a syntax error. All models share the names (`rates.Base rate`). */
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

  // the elements of all models by key; an element of an imported model has its model ("u") and its qualified name ("qn")
  const elements: Record<string, Record<string, unknown>> = {};
  const inputs: string[] = [];
  units.forEach((unit, u) => {
    for (const e of unit.model.drgElements) {
      const key = keyOf(u, e.id);
      const head = { id: key, name: e.name, vn: normalizeName(e.name), ...(u ? { u, qn: unit.importName ? `${unit.importName}.${e.name}` : e.name } : {}) };
      switch (e.kind) {
        case 'inputData':
          elements[key] = { k: 'i', ...head, ...(e.variable.typeRef !== undefined ? { t: e.variable.typeRef } : {}) };
          inputs.push(key);
          break;
        case 'decision':
          elements[key] = {
            k: 'd',
            ...head,
            ...(e.variable.typeRef !== undefined ? { t: e.variable.typeRef } : {}),
            req: linked(u, e.informationRequirements.map((r) => r.requiredInput ?? r.requiredDecision).filter((id): id is string => !!id), ['inputData', 'decision']),
            know: linked(u, e.knowledgeRequirements.map((k) => k.requiredKnowledge), ['bkm', 'decisionService']),
            x: e.expression ? expr(e.expression, e.name) : null,
          };
          break;
        case 'bkm':
          elements[key] = {
            k: 'b',
            ...head,
            know: linked(u, e.knowledgeRequirements.map((k) => k.requiredKnowledge), ['bkm', 'decisionService']),
            x: e.encapsulatedLogic ? expr(e.encapsulatedLogic, e.name) : null,
          };
          break;
        case 'decisionService':
          elements[key] = {
            k: 's',
            ...head,
            ...(e.variable?.typeRef !== undefined ? { t: e.variable.typeRef } : {}),
            in: linked(u, e.inputData, ['inputData']),
            dec: linked(u, e.inputDecisions, ['decision']),
            out: linked(u, e.outputDecisions, ['decision']),
          };
          break;
      }
    }
  });
  // each model: its namespace, types, links (import name, model), and the ids and names of all its elements (to know a key
  // of the input values); for an imported model also each way to it from the main model (to read its input values)
  const unitData = units.map((unit, u) => {
    const types: Record<string, unknown> = {};
    for (const t of unit.model.itemDefinitions) types[t.name] = typeData(t);
    return {
      ns: unit.model.namespace,
      types,
      links: unit.links.map((l) => [l.name, l.unit]),
      ids: [...new Set(unit.model.drgElements.map((e) => e.id))],
      names: [...new Set(unit.model.drgElements.map((e) => normalizeName(e.name)))],
      ...(u ? { paths: unit.paths } : {}),
    };
  });

  // the facts of decide: the decisions that the model offers, and the other decisions that decide takes by name
  const services = model.drgElements.filter((e) => e.kind === 'decisionService');
  const decisions = model.drgElements.filter((e) => e.kind === 'decision');
  /** The key of a link of the main model as the decider keys an input of a decision service (`namespace#id` for another model). */
  const inputKey = (ref: string) => {
    const at = ref.lastIndexOf('#');
    const ns = at < 0 || ref.slice(0, at) === model.namespace ? '' : ref.slice(0, at);
    const id = at < 0 ? ref : ref.slice(at + 1);
    return ns ? `${ns}#${id}` : id;
  };
  const items: Record<string, unknown> = {};
  for (const name of [...decider.decisions.map((d) => d.name), ...decider.otherDecisions]) {
    const info = decider.info(name);
    const e = services.find((s) => s.name === name) ?? decisions.find((d) => d.name === name);
    if (!info || !e) continue;
    // each result decision with the name of its result (`rates.Base rate` for a decision of the import "rates")
    const keys = e.kind === 'decisionService' ? linked(0, e.outputDecisions, ['decision']) : [e.id];
    if (keys.length !== info.results.length) {
      problems.push(`The Python target cannot match the results of "${name}" with its output decisions.`);
      continue;
    }
    const targets = keys.map((key, i) => [key, info.results[i].name]);
    const inputIds: Record<string, string> = {};
    for (const key of keys) for (const i of engine.inputsOf(key)) inputIds[i.name] = i.id;
    if (e.kind === 'decisionService') {
      const asFunction = e.inputDecisions.length > 0 || !!e.variable?.typeRef?.trim();
      items[name] = { info, targets, inputIds, service: asFunction ? e.id : null, inputKeys: e.inputData.map(inputKey) };
    } else items[name] = { info, targets, inputIds, service: null, inputKeys: [] };
  }
  // the names of the decisions, services and functions, also of the models that the model imports with a name
  const elementNames = model.drgElements.filter((e) => e.kind !== 'inputData' && e.kind !== 'knowledgeSource').map((e) => e.name);
  for (const imp of model.imports) {
    const m = supplied[imp.namespace];
    if (m && imp.name) for (const e of m.drgElements) if (e.kind !== 'inputData' && e.kind !== 'knowledgeSource') elementNames.push(`${imp.name}.${e.name}`);
  }
  if (problems.length) return { problems };
  return {
    problems,
    data: {
      model: { name: model.name, namespace: model.namespace },
      units: unitData,
      elements,
      inputs,
      decide: {
        offered: decider.decisions.map((d) => d.name),
        others: decider.otherDecisions,
        modelInputs: model.drgElements.filter((e) => e.kind === 'inputData').map((e) => e.name),
        elementNames: [...new Set(elementNames)],
        items,
      },
    },
  };
}
