/**
 * The coverage of a model: which test cases reach each rule, which decisions have an expected result, and where
 * each rule and element comes from. One answer for the question "what did nobody test, and what has no source?".
 *
 * A source is read from the text of the model: the first part of the note of a rule, up to the first colon
 * ("Art. 16(b): ..."), and "Source: ..." in a description or in a note on the diagram. A note that starts with
 * "Assumption:" marks a rule that the text does not have. A line "Assumption: ..." in the description of a
 * decision, a function or an input, or in a note on the diagram, marks an assumption of that element.
 *
 * Since version 1.1 a source can also be data (see `sources.ts`): the document, a web address and a quote. The
 * text mark still decides which clause a rule has. The data only adds to it.
 */
import type { DecisionTable, DmnModel, EvaluationResult } from './engine';
import { exprOf, linksOf, neighbours, nodeLabel, KIND_LABEL } from './model-ops';
import { warningsOf, type CaseNotes } from './input-check';
import { elementSources, isAssumption, readSources, ruleSources, sourceOfNote, sourcesInText, type SourceDetail } from './sources';

export { isAssumption, sourceOfNote, sourcesInText };
export type { SourceDetail };

type Results = ({ evaluation: EvaluationResult | null; notes?: CaseNotes } | undefined)[];
interface Tests { cases: { name: string; expect?: Record<string, unknown> }[] }

export interface RuleCoverage {
  rule: number;
  note?: string;
  source?: string;
  /** Only when the rule has source data: each source with its document, its web address and its quote. */
  sources?: SourceDetail[];
  /** True when the rule has source data, but the mark in its note names another clause. The text wins, and the data is not used. */
  sourceDataIgnored?: boolean;
  assumption: boolean;
  /** The count of the test cases that reach the rule: every input cell of the rule matches. */
  testCases: number;
  /** The names of these cases. At most `MAX_NAMES`; `moreTestCases` says how many are left out. */
  reachedBy: string[];
  moreTestCases?: number;
  /** The count of the cases where the rule gives the result (with FIRST or PRIORITY, a rule can match and not give it). */
  givesTheResultIn: number;
}
export interface TableCoverage { element: string; elementId: string; kind: string; hitPolicy: string; rules: RuleCoverage[] }
export interface ElementCoverage {
  element: string; elementId: string; kind: string; logic: string;
  description?: string; source?: string;
  /** Only when the element has source data: each source with its document, its web address and its quote. */
  sources?: SourceDetail[];
  /** For a decision: the test cases that expect a value for it. */
  expectedBy?: number;
  /** The test cases that evaluate it. For a function: the cases with a call of it. */
  evaluatedBy: number;
}
export interface SourceUse { source: string; /** From the source data, when there is some: the name of the knowledge source and the web address. */ document?: string; href?: string; rules: { element: string; rule: number }[]; elements: string[]; testCases: string[] }
export interface Coverage {
  summary: {
    testCases: number; testCasesWithWarnings: number;
    rules: number; rulesWithNoTest: number; rulesWithNoSource: number; assumptions: number;
    decisions: number; decisionsWithNoExpectation: number; elementsWithNoSource: number;
  };
  tables: TableCoverage[];
  elements: ElementCoverage[];
  rulesWithNoTest: { element: string; rule: number; note?: string }[];
  decisionsWithNoExpectation: string[];
  rulesWithNoSource: { element: string; rule: number }[];
  /** With `rule`: the note of a rule. With no `rule`: a line in the description of the element, or in a note on it. */
  assumptions: { element: string; rule?: number; note: string }[];
  elementsWithNoSource: string[];
  sources: SourceUse[];
}

const MAX_NAMES = 8;
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** "Assumption: ..." in a description or a note: each one up to the end of its line. */
export function assumptionsInText(text: string | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? '').matchAll(/\bassumption\s*:\s*([^\n]+)/gi)) { const s = clean(m[1]); if (s) out.push('Assumption: ' + s); }
  return out;
}

/** The coverage of the model, or of one element of it. `results`: the result of each test case, in the order of the cases. */
export function coverage(model: DmnModel, tests: Tests, results: Results, onlyId?: string): Coverage {
  const links = linksOf(model);
  const tables: TableCoverage[] = [];
  const elements: ElementCoverage[] = [];
  const sources = new Map<string, SourceUse>();
  // One entry for a clause of a document: "Art. 1" of one policy and "Art. 1" of another policy are two entries.
  // `detail`: the source data of this use, when there is some (the document and the web address).
  const use = (source: string, detail?: SourceDetail) => {
    const key = source.toLowerCase() + '\n' + (detail?.document ?? '').toLowerCase();
    let s = sources.get(key);
    if (!s) sources.set(key, (s = { source, ...(detail?.document ? { document: detail.document } : {}), rules: [], elements: [], testCases: [] }));
    if (detail?.href && !s.href) s.href = detail.href;
    return s;
  };
  const same = (a: string, b: string) => a.replace(/[.;]$/, '').toLowerCase() === b.replace(/[.;]$/, '').toLowerCase();

  for (const el of model.drgElements) {
    if (el.kind !== 'decision' && el.kind !== 'bkm') continue;
    if (onlyId && el.id !== onlyId) continue;
    const expr = exprOf(el);
    const name = el.name;

    // the traces of the table of this element in each case: of the decision itself, or of each call of the function
    const tracesOf = (i: number) => {
      const ev = results[i]?.evaluation;
      if (!ev) return [];
      if (el.kind === 'decision') {
        // also the evaluations inside a decision service, which are not in `decisions`
        const t = ev.decisions[el.id]?.table, all = ev.decisionRules?.[el.id];
        return [...(t ? [t] : []), ...(all ? [all] : [])];
      }
      // The engine counts the rules over every call. The list of calls stops at 500, so it is only the way for a result with no count.
      const hits = ev.functionRules?.[el.id];
      if (hits) return [hits];
      return (ev.invocations ?? []).filter(c => c.elementId === el.id && c.table).map(c => c.table!);
    };

    // where the element comes from
    const texts = [el.description, ...links.filter(l => l.kind === 'association' && (l.source === el.id || l.target === el.id))
      .map(l => model.artifacts.find(a => a.kind === 'textAnnotation' && (a.id === l.source || a.id === l.target))).map(a => (a as { text?: string } | undefined)?.text)];
    const found = [...texts.flatMap(sourcesInText), ...neighbours(model, el.id).authorities.map(nodeLabel)].filter(Boolean);
    const data = readSources(model, el);
    const ownSources = elementSources(model, el, data).sources.filter(d => d.document || d.href || d.quote);
    for (const s of new Set(found)) use(s, ownSources.find(d => same(d.clause, s))).elements.push(name);

    const evaluatedBy = tests.cases.filter((_, i) => {
      const ev = results[i]?.evaluation;
      return !!ev && (el.kind === 'decision' ? el.id in ev.decisions || !!ev.decisionRules?.[el.id] : !!ev.functionRules?.[el.id] || (ev.invocations ?? []).some(c => c.elementId === el.id));
    }).length;
    elements.push({
      element: name, elementId: el.id, kind: KIND_LABEL[el.kind] ?? el.kind,
      logic: !expr ? 'none' : expr.kind === 'decisionTable' ? 'decision table' : expr.kind === 'literal' ? 'FEEL expression' : expr.kind,
      description: clean(el.description) || undefined, source: found.length ? [...new Set(found)].join('; ') : undefined,
      ...(ownSources.length ? { sources: ownSources } : {}),
      ...(el.kind === 'decision' ? { expectedBy: tests.cases.filter(c => c.expect && name in c.expect).length } : {}),
      evaluatedBy,
    });

    if (expr?.kind !== 'decisionTable') continue;
    const t: DecisionTable = expr;
    const reached = t.rules.map(() => [] as string[]);
    const gives = t.rules.map(() => 0);
    tests.cases.forEach((c, i) => {
      const traces = tracesOf(i);
      t.rules.forEach((_, r) => {
        if (traces.some(x => x.matchedRules.includes(r))) reached[r].push(c.name);
        if (traces.some(x => x.selectedRules.includes(r))) gives[r]++;
      });
    });
    tables.push({
      element: name, elementId: el.id, kind: KIND_LABEL[el.kind] ?? el.kind, hitPolicy: t.hitPolicy + (t.aggregation ? ' ' + t.aggregation : ''),
      rules: t.rules.map((rule, r): RuleCoverage => {
        const note = clean(rule.annotationEntries.filter(Boolean).join('; '));
        const source = sourceOfNote(note);
        const own = ruleSources(model, el, rule, data);
        const details = own.sources.filter(d => d.document || d.href || d.quote);
        if (source) use(source, own.sources.length === 1 ? details[0] : undefined).rules.push({ element: name, rule: r + 1 });
        // a rule with two clauses ("Art. 11, Art. 16") is listed under each clause too
        if (own.sources.length > 1) for (const d of details) use(d.clause, d).rules.push({ element: name, rule: r + 1 });
        return {
          rule: r + 1, ...(note ? { note } : {}), ...(source ? { source } : {}), ...(details.length ? { sources: details } : {}), ...(own.ignored ? { sourceDataIgnored: true } : {}), assumption: isAssumption(note),
          testCases: reached[r].length, reachedBy: reached[r].slice(0, MAX_NAMES),
          ...(reached[r].length > MAX_NAMES ? { moreTestCases: reached[r].length - MAX_NAMES } : {}),
          givesTheResultIn: gives[r],
        };
      }),
    });
  }

  // A use with no source data (the clause as text only) goes to the entry of its document, when one document
  // only has that clause in this model.
  for (const [key, bare] of [...sources]) {
    if (bare.document) continue;
    const withDocument = [...sources.values()].filter(s => s.document && s.source.toLowerCase() === bare.source.toLowerCase());
    if (withDocument.length !== 1) continue;
    const to = withDocument[0];
    to.rules.push(...bare.rules);
    to.elements.push(...bare.elements);
    if (!to.href && bare.href) to.href = bare.href;
    sources.delete(key);
  }
  // a test case carries a source by the reference at the start of its name: "Art. 16(b) at the limit"
  for (const s of sources.values()) s.testCases = tests.cases.map(c => c.name).filter(n => n.toLowerCase().startsWith(s.source.toLowerCase()));

  const rules = tables.flatMap(t => t.rules.map(r => ({ element: t.element, ...r })));
  // the assumptions that are not on a rule: in the description of an element (also of an input), or in a note on it
  const inTexts: Coverage['assumptions'] = [];
  for (const el of model.drgElements) {
    if (onlyId && el.id !== onlyId) continue;
    const notes = links.filter(l => l.kind === 'association' && (l.source === el.id || l.target === el.id))
      .map(l => model.artifacts.find(a => a.kind === 'textAnnotation' && (a.id === l.source || a.id === l.target))).map(a => (a as { text?: string } | undefined)?.text);
    for (const note of new Set([el.description, ...notes].flatMap(assumptionsInText))) inTexts.push({ element: el.name, note });
  }
  const decisions = elements.filter(e => e.expectedBy !== undefined);
  const out: Coverage = {
    summary: { testCases: tests.cases.length, testCasesWithWarnings: results.filter(r => warningsOf(r).length > 0).length, rules: rules.length, rulesWithNoTest: 0, rulesWithNoSource: 0, assumptions: 0, decisions: decisions.length, decisionsWithNoExpectation: 0, elementsWithNoSource: 0 },
    tables, elements,
    rulesWithNoTest: rules.filter(r => r.testCases === 0).map(r => ({ element: r.element, rule: r.rule, ...(r.note ? { note: r.note } : {}) })),
    decisionsWithNoExpectation: decisions.filter(e => e.logic !== 'none' && e.expectedBy === 0).map(e => e.element),
    rulesWithNoSource: rules.filter(r => !r.note).map(r => ({ element: r.element, rule: r.rule })),
    assumptions: [...rules.filter(r => r.assumption).map(r => ({ element: r.element, rule: r.rule, note: r.note! })), ...inTexts],
    elementsWithNoSource: elements.filter(e => e.logic !== 'none' && !e.source).map(e => e.element),
    sources: [...sources.values()].sort((a, b) => a.source.localeCompare(b.source, 'en', { numeric: true }) || (a.document ?? '').localeCompare(b.document ?? '')),
  };
  out.summary.rulesWithNoTest = out.rulesWithNoTest.length;
  out.summary.rulesWithNoSource = out.rulesWithNoSource.length;
  out.summary.assumptions = out.assumptions.length;
  out.summary.decisionsWithNoExpectation = out.decisionsWithNoExpectation.length;
  out.summary.elementsWithNoSource = out.elementsWithNoSource.length;
  return out;
}

/** The rules of one table that no test case reaches, by index from 0. Empty when there is no test case at all. */
export function rulesWithNoTest(model: DmnModel, tests: Tests, results: Results, elementId: string): Set<number> {
  if (!tests.cases.length) return new Set();
  const t = coverage(model, tests, results, elementId).tables[0];
  return new Set(t ? t.rules.filter(r => r.testCases === 0).map(r => r.rule - 1) : []);
}
