/** Follow only explicit clause references. No interpretation of the proposed wording happens here. */
import type { DmnModel } from '../engine';
import type { CaseResult } from '../store';
import type { TestsDoc } from '../tests-file';
import { coverage } from '../coverage';
import { exprOf, linksOf } from '../model-ops';
import { elementSources, readSources, ruleSources, sourcesInText, type SourceDetail } from '../sources';

interface Place { name: string; id: string; rule?: number; note?: string }
export interface Clause {
  key: string;
  source: SourceDetail;
  references: Place[];
  quotes: string[];
}

export function clauses(model: DmnModel) {
  const sources = new Map<string, Clause>();
  const links = linksOf(model);
  const add = (source: SourceDetail, place: Place) => {
    const key = JSON.stringify([source.document ?? '', source.clause]);
    let row = sources.get(key);
    if (!row) {
      row = { key, source, references: [], quotes: [] };
      sources.set(key, row);
    }
    if (!row.references.some((p) => place.id === p.id && place.rule === p.rule)) row.references.push(place);
    if (source.quote && !row.quotes.includes(source.quote)) row.quotes.push(source.quote);
  };
  for (const element of model.drgElements) {
    const place = { name: element.name, id: element.id };
    const data = readSources(model, element);
    for (const source of elementSources(model, element, data).sources) add(source, place);
    for (const link of links) {
      if (link.kind !== 'association' || link.source !== element.id && link.target !== element.id) continue;
      const note = model.artifacts.find((a) => a.id === (link.source === element.id ? link.target : link.source));
      if (note?.kind === 'textAnnotation') for (const clause of sourcesInText(note.text)) add({ clause }, place);
    }
    const table = exprOf(element);
    if (table?.kind === 'decisionTable') table.rules.forEach((rule, index) => {
      for (const source of ruleSources(model, element, rule, data).sources) add(source, { ...place, rule: index + 1, note: rule.annotationEntries.join(' ') });
    });
  }
  return [...sources.values()];
}

function reaches(result: CaseResult | undefined, place: Place) {
  const ev = result?.evaluation;
  if (!ev) return false;
  const { id, rule } = place;
  if (rule === undefined) return !!ev.decisions[id] || !!ev.decisionRules?.[id] || !!ev.functionRules?.[id] || (ev.invocations ?? []).some((c) => c.elementId === id);
  const traces = [ev.decisions[id]?.table, ev.decisionRules?.[id], ev.functionRules?.[id],
    ...(ev.invocations ?? []).filter((c) => c.elementId === id).map((c) => c.table)];
  return traces.some((t) => t?.matchedRules.includes(rule - 1));
}

export function impact(model: DmnModel, tests: TestsDoc, results: CaseResult[], clause: Clause) {
  const direct = new Set(clause.references.map((p) => p.id));
  const affected = new Set(direct);
  const links = linksOf(model).filter((l) => l.kind === 'information' || l.kind === 'knowledge');
  for (const id of affected) {
    for (const link of links) if (link.source === id) affected.add(link.target);
    for (const el of model.drgElements) {
      if (el.kind === 'decisionService' && [...el.outputDecisions, ...el.inputDecisions, ...el.encapsulatedDecisions, ...el.inputData].includes(id)) affected.add(el.id);
    }
  }
  const touched = model.drgElements.filter((e) => affected.has(e.id));
  const downstream = touched.filter((e) => !direct.has(e.id) && e.kind !== 'decisionService');
  const services = touched.filter((e) => e.kind === 'decisionService');
  const assumptions = coverage(model, tests, results).assumptions.filter((a) => touched.some((e) => e.name === a.element));
  const examples = tests.cases.flatMap((c, i) => {
    const matches = clause.references.filter((p) => reaches(results[i], p)
      || p.rule === undefined && (Object.hasOwn(c.inputs, p.name) || Object.hasOwn(c.expect, p.name)));
    const expected = touched.filter((e) => Object.hasOwn(c.expect, e.name)).map((e) => e.name);
    return matches.length || expected.length ? [{ i, name: c.name, matches, expected }] : [];
  });
  return { downstream, services, assumptions, examples };
}
