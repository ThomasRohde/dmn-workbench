/**
 * Read actions for the agent that the Copilot requests of the canvas need: the neighbourhood of an element,
 * one rule of a table, the data types with the values of the tests, and the test cases with their inputs.
 * The store answers them (see handleAgentRequest); they change nothing.
 */
import { noteFields, warningsOf, warningNote } from '../input-check';
import type { State } from '../store';
import { coverage } from '../coverage';
import type { DmnModel, DrgElement } from '../engine';
import { documentVersion, ruleSources } from '../sources';
import { exprOf, linksOf, neighbours, nodeLabel, KIND_LABEL, type AnyNode } from '../model-ops';
import { whyText } from '../describe';
import { tableCheck } from '../insight';
import { ruleLines, testValues } from './actions';

export interface AgentTools {
  needElement(model: DmnModel, ref: unknown): AnyNode;
  describeElement(model: DmnModel, el: AnyNode, full: boolean): Record<string, unknown>;
}

const typeOut = (d: DmnModel['itemDefinitions'][number]): Record<string, unknown> => ({
  name: d.name, typeRef: d.typeRef, isCollection: d.isCollection || undefined, allowedValues: d.allowedValues?.text,
  fields: d.components.length ? d.components.map(typeOut) : undefined,
});

/** Answer one of the extra actions. Gives undefined when the action is not one of them. */
export function agentExtras(s: State, action: string, input: Record<string, any>, tools: AgentTools): unknown {
  const model = s.model;
  if (!['get_neighbourhood', 'get_rule', 'get_data_types', 'get_test_cases', 'get_coverage'].includes(action)) return undefined;
  if (!model) throw new Error('No model is open in the workbench.');
  switch (action) {
    case 'get_neighbourhood': {
      const el = tools.needElement(model, input.element);
      if (el.kind === 'textAnnotation') return { element: tools.describeElement(model, el, true) };
      const n = neighbours(model, el.id);
      const depth = Math.min(Math.max(Number(input.depth) || 1, 1), 3);
      // go up to the inputs and down to the final decisions, as far as "depth" says
      const walk = (start: AnyNode[], dir: 'up' | 'down') => {
        const seen = new Map<string, { el: AnyNode; steps: number }>();
        let level = start;
        for (let d = 1; d <= depth && level.length; d++) {
          const next: AnyNode[] = [];
          for (const x of level) {
            if (seen.has(x.id) || x.id === el.id) continue;
            seen.set(x.id, { el: x, steps: d });
            if (x.kind !== 'textAnnotation') { const nn = neighbours(model, x.id); next.push(...(dir === 'up' ? [...nn.reads, ...nn.calls] : nn.usedBy)); }
          }
          level = next;
        }
        return [...seen.values()].map(v => ({ steps: v.steps, ...tools.describeElement(model, v.el, depth === 1 || v.steps === 1) }));
      };
      return {
        element: tools.describeElement(model, el, true),
        readsAndCalls: walk([...n.reads, ...n.calls], 'up'),
        usedBy: walk(n.usedBy, 'down'),
        authorities: n.authorities.map(x => ({ name: nodeLabel(x), kind: x.kind, description: 'description' in x ? x.description : undefined })),
        notes: linksOf(model).filter(l => l.kind === 'association' && (l.source === el.id || l.target === el.id)).map(l => model.artifacts.find(a => a.kind === 'textAnnotation' && (a.id === l.source || a.id === l.target))).filter(Boolean).map(a => (a as { text: string }).text),
      };
    }
    case 'get_rule': {
      const el = tools.needElement(model, input.element ?? input.decision);
      const t = exprOf(el);
      if (t?.kind !== 'decisionTable') throw new Error(`"${nodeLabel(el)}" has no decision table.`);
      const r = Number(input.rule) - 1;
      if (!Number.isInteger(r) || r < 0 || r >= t.rules.length) throw new Error(`Rule ${input.rule} does not exist. The table has ${t.rules.length} rules.`);
      const rule = t.rules[r];
      const check = tableCheck(model, el.id);
      const own = model.drgElements.some(e => e.id === el.id) ? ruleSources(model, el as DrgElement, rule) : { sources: [], ignored: false };
      return {
        element: nodeLabel(el), rule: r + 1, ofRules: t.rules.length, hitPolicy: t.hitPolicy + (t.aggregation ? ' ' + t.aggregation : ''),
        when: t.inputs.map((inp, i) => ({ column: i + 1, expression: inp.expression.text.trim(), label: inp.label, typeRef: inp.expression.typeRef, cell: rule.inputEntries[i]?.text ?? '-' })),
        then: t.outputs.map((o, i) => ({ column: i + 1, name: o.name ?? o.label ?? `Output ${i + 1}`, typeRef: o.typeRef, cell: rule.outputEntries[i]?.text ?? '' })),
        note: rule.annotationEntries.filter(Boolean).join('; ') || undefined,
        ...(own.sources.some(d => d.document || d.href || d.quote) ? { sources: own.sources } : {}), ...(own.ignored ? { sourceDataIgnored: true } : {}),
        asText: ruleLines(t, r).map(l => l.trim()).join('\n'),
        problems: s.issues.filter(i => i.elementId === el.id && i.cell?.rule === r).map(i => i.message),
        overlaps: check.overlaps.filter(o => o.rules.includes(r)).map(o => ({ rules: o.rules.map(x => x + 1), outputsDiffer: o.conflict, description: o.description, exampleInputs: o.example })),
        testCases: s.tests.cases.map((c, i) => {
          const trace = s.results[i]?.evaluation?.decisions[el.id];
          if (!trace?.table?.matchedRules.includes(r)) return null;
          return { name: c.name, givesTheResult: trace.table.selectedRules.includes(r), value: trace.json, why: whyText(t, trace.table, trace.value) };
        }).filter(Boolean),
      };
    }
    case 'get_data_types': {
      const typed = model.drgElements.filter(e => 'variable' in e);
      return {
        dataTypes: model.itemDefinitions.map(typeOut),
        elements: typed.map(e => ({ name: e.name, kind: KIND_LABEL[e.kind], typeRef: ('variable' in e && e.variable.typeRef) || null })),
        elementsWithoutType: typed.filter(e => 'variable' in e && !e.variable.typeRef).map(e => e.name),
        valuesInTheTestCases: Object.fromEntries(testValues(s, 20).map(l => { const i = l.indexOf(': '); return [l.slice(0, i).trim(), l.slice(i + 2)]; })),
        valuesInTheTables: model.drgElements.flatMap(e => {
          const t = exprOf(e);
          if (t?.kind !== 'decisionTable') return [];
          return t.inputs.map((inp, i) => ({ element: e.name, input: inp.expression.text.trim(), typeRef: inp.expression.typeRef, allowedValues: inp.inputValues?.text, cells: [...new Set(t.rules.map(r => r.inputEntries[i]?.text.trim() || '-'))].slice(0, 30) }));
        }),
        note: 'Change a type with propose_change: add_type, update_type {name, typeRef?, allowedValues?, fields?}, set_type {element, typeRef}.',
      };
    }
    case 'get_coverage': {
      const el = input.element === undefined || input.element === '' ? undefined : tools.needElement(model, input.element);
      if (el && el.kind !== 'decision' && el.kind !== 'bkm') throw new Error(`"${nodeLabel(el)}" is not a decision or a BKM, so it has no coverage.`);
      // An element of an imported model is not in this model. Its coverage belongs to the file of that model.
      if (el && !model.drgElements.some(e => e.id === el.id)) throw new Error(`"${nodeLabel(el)}" is an element of an imported model. get_coverage reads the model that is open: open the file of the imported model for its coverage.`);
      const c = coverage(model, s.tests, s.results, el?.id);
      const { summary, tables, elements, sources, ...lists } = c;
      const documents = model.drgElements.filter(e => e.kind === 'knowledgeSource').map(e => ({ name: e.name, address: (e.kind === 'knowledgeSource' && e.locationURI) || undefined, version: documentVersion(model, e) }));
      // the summary and the short lists come first: they say what needs attention
      return {
        ...(el ? { element: nodeLabel(el) } : {}), summary,
        ...(summary.testCasesWithWarnings ? { warning: warningNote(summary.testCasesWithWarnings) } : {}),
        ...lists, sources,
        ...(documents.length ? { documents } : {}),
        tables: tables.map(({ elementId: _id, ...t }) => t),
        elements: elements.map(({ elementId: _id, ...e }) => e),
        howToRead: 'A test case reaches a rule when every input cell of the rule matches. The source of a rule is the first part of its note, up to the first colon. A note that starts with "Assumption:" marks a rule that the text does not have. The source of an element is "Source: ..." in its description or in a note on the diagram, or a knowledge source that it is linked to. A test case carries a source when its name starts with it. "sources" on a rule or an element is the source data: the document, the web address and the quote of each clause. The text mark decides the clause: with "sourceDataIgnored" the note of the rule names another clause than its data, and the data is not used. Change a source with propose_change: set_source.',
      };
    }
    case 'get_test_cases': {
      const only = Array.isArray(input.names) && input.names.length ? new Set(input.names.map(String)) : null;
      const withWarnings = s.results.filter(r => warningsOf(r).length > 0).length;
      return {
        total: s.tests.cases.length, withWarnings, ...(withWarnings ? { warning: warningNote(withWarnings) } : {}),
        cases: s.tests.cases.map((c, i) => ({ c, r: s.results[i] })).filter(x => !only || only.has(x.c.name)).map(({ c, r }) => ({
          name: c.name, description: c.description, inputs: c.inputs, expect: c.expect,
          result: r?.pass === true ? 'pass' : r?.pass === false ? 'fail' : 'no expectation', error: r?.error,
          values: r?.evaluation?.values ?? null,
          ...noteFields(r),
        })),
      };
    }
  }
  return undefined;
}
