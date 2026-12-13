/**
 * The Coverage view: one row for each rule and each decision, with its source and its test cases, and one row
 * for each assumption that is in a description or in a note on the diagram.
 * It answers "what did nobody test, and what has no source?" for a model that was built from a policy text.
 * A click on a row opens the element, and marks the rule in its table.
 */
import { useMemo, useState } from 'preact/hooks';
import { useStore, setState, openFocus } from '../store';
import { coverage, type SourceDetail, type SourceUse } from '../coverage';
import { SourceChips } from './SourcesDialog';
import { Dialog } from './Dialogs';
import { IconClose } from './icons';

interface Row {
  key: string; elementId: string; element: string; rule?: number;
  what: string; source?: string; note?: string;
  /** The source data of the row, when it has some: the clause with its document, its address and its quote. */
  details?: SourceDetail[];
  /** The row is an assumption in the description of the element, or in a note on it: its text. */
  inText?: string;
  tests: number; names: string[]; more: number;
  /** What needs attention. Empty when the row is fine. */
  marks: { id: 'no-test' | 'no-source' | 'assumption' | 'no-expectation'; label: string; title: string }[];
}

const MARK = {
  'no-test': { id: 'no-test', label: 'No test', title: 'No test case reaches this rule.' },
  'no-source': { id: 'no-source', label: 'No source', title: 'The rule has no note, so nobody can see where it comes from.' },
  assumption: { id: 'assumption', label: 'Assumption', title: 'The note starts with "Assumption:". The text of the policy does not have this rule.' },
  'no-expectation': { id: 'no-expectation', label: 'No expected result', title: 'No test case expects a value for this decision.' },
} as const;
const IN_TEXT = { id: 'assumption', label: 'Assumption', title: 'The description of this element, or a note on it, has a line that starts with "Assumption:". The text of the policy does not say this.' } as const;

export function CoverageDialog() {
  const s = useStore();
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [byDocument, setByDocument] = useState(false);
  const close = () => setState({ coverageOpen: false });
  const c = useMemo(() => (s.model ? coverage(s.model, s.tests, s.results) : null), [s.model, s.tests, s.results]);
  if (!s.model || !c) return null;

  const rows: Row[] = [];
  // the assumptions that are not on a rule: after the rows of their element, or at the end for an element with no row (an input)
  const inText = c.assumptions.filter(a => a.rule === undefined);
  const placed = new Set<string>();
  const textRows = (element: string) => {
    const id = s.model!.drgElements.find(el => el.name === element)?.id ?? '';
    placed.add(element);
    inText.filter(a => a.element === element).forEach((a, i) => rows.push({ key: `${id}:a${i + 1}`, elementId: id, element, what: 'In the description or a note', inText: a.note, tests: 0, names: [], more: 0, marks: [IN_TEXT] }));
  };
  for (const e of c.elements) {
    const table = c.tables.find(t => t.elementId === e.elementId);
    if (e.expectedBy !== undefined && e.logic !== 'none') {
      rows.push({
        key: e.elementId, elementId: e.elementId, element: e.element, what: `${e.kind}, ${e.logic}`, source: e.source, details: e.sources,
        tests: e.expectedBy, names: s.tests.cases.filter(t => t.expect && e.element in t.expect).slice(0, 8).map(t => t.name), more: Math.max(0, e.expectedBy - 8),
        marks: e.expectedBy === 0 ? [MARK['no-expectation']] : [],
      });
    } else if (!table) { textRows(e.element); continue; }
    else rows.push({ key: e.elementId, elementId: e.elementId, element: e.element, what: `${e.kind}, ${e.logic}`, source: e.source, details: e.sources, tests: e.evaluatedBy, names: [], more: 0, marks: [] });
    for (const r of table?.rules ?? []) {
      rows.push({
        key: `${e.elementId}:${r.rule}`, elementId: e.elementId, element: e.element, rule: r.rule, what: `Rule ${r.rule}`, source: r.source, note: r.note, details: r.sources,
        tests: r.testCases, names: r.reachedBy, more: r.moreTestCases ?? 0,
        marks: [...(r.testCases === 0 ? [MARK['no-test']] : []), ...(!r.note ? [MARK['no-source']] : []), ...(r.assumption ? [MARK.assumption] : [])],
      });
    }
    textRows(e.element);
  }
  for (const element of new Set(inText.map(a => a.element))) if (!placed.has(element)) textRows(element);
  const shown = onlyOpen ? rows.filter(r => r.marks.length) : rows;
  const open = rows.filter(r => r.marks.length).length;
  const go = (r: Row) => {
    openFocus(r.elementId);
    setState({ coverageOpen: false, flagged: r.rule === undefined ? null : { elementId: r.elementId, rules: [r.rule - 1], label: 'coverage' } });
  };
  const sum = c.summary;
  // the sources by document: a knowledge source is its own document, and a clause belongs to the document that its data names
  const documentNames = new Set(s.model.drgElements.filter(e => e.kind === 'knowledgeSource').map(e => e.name));
  const documentOf = (x: SourceUse) => x.document ?? (documentNames.has(x.source) ? x.source : '');
  const hasDocuments = c.sources.some(x => x.document);
  const groups = [...new Set(c.sources.map(documentOf))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b))).map(document => ({ document: document as string | null, sources: c.sources.filter(x => documentOf(x) === document && x.source !== document) })).filter(g => g.sources.length);
  const fact = (n: number, one: string, many: string, bad = n > 0) => <span class={`cov-fact${bad ? ' warn' : ''}`}><b>{n}</b> {n === 1 ? one : many}</span>;

  return (
    <Dialog label="Coverage" cls="coverage-dialog" onClose={close}>
      <div class="dialog-head">
        <h2>Coverage</h2>
        <span class="grow" />
        <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
      </div>
      <div class="dialog-body">
        <div class="exp-line">
          <button class="btn outline sm" onClick={() => setState({ coverageOpen: false, exploreOpen: 'challenge' })}>Challenge my tests</button>
          <button class="btn outline sm" onClick={() => setState({ coverageOpen: false, policyOpen: 'ask' })}>Policy tools</button>
        </div>
        <p class="muted small">Which test cases reach each rule, and where each rule comes from. The source of a rule is the first part of its note, up to the first colon, for example “Art. 16(b): …”. A note that starts with “Assumption:” marks a rule that the text does not have. A line “Assumption: …” in a description, or in a note on the diagram, has a row of its own.</p>
        <div class="cov-facts" data-coverage-summary>
          {fact(sum.rules, 'rule', 'rules', false)}
          {fact(sum.rulesWithNoTest, 'rule with no test', 'rules with no test')}
          {fact(sum.rulesWithNoSource, 'rule with no source', 'rules with no source')}
          {fact(sum.assumptions, 'assumption', 'assumptions')}
          {fact(sum.decisionsWithNoExpectation, 'decision with no expected result', 'decisions with no expected result')}
          {sum.testCasesWithWarnings > 0 && fact(sum.testCasesWithWarnings, 'test case with a warning', 'test cases with warnings')}
        </div>
        <label class="check"><input type="checkbox" data-coverage-filter checked={onlyOpen} onChange={e => setOnlyOpen((e.target as HTMLInputElement).checked)} /> Show only what needs attention ({open})</label>
        {shown.length ? (
          <table class="cov-table" data-coverage-rows>
            <thead><tr><th>Element</th><th>Rule</th><th>Source</th><th>Test cases</th><th>Needs attention</th></tr></thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.key} class={r.rule === undefined ? 'cov-element' : ''} data-coverage-row={r.key}>
                  <td>{r.rule === undefined ? <button class="link" title="Open this element" onClick={() => go(r)}>{r.element}</button> : <span class="muted">{r.element}</span>}</td>
                  <td>{r.rule === undefined ? <span class="muted small">{r.what}</span> : <button class="link" title="Open the table and mark this rule" onClick={() => go(r)}>{r.what}</button>}</td>
                  <td title={r.inText ?? r.note}>{r.inText ? <span data-coverage-in-text>{r.inText.length > 70 ? r.inText.slice(0, 70) + '…' : r.inText}</span> : r.details?.length && r.rule !== undefined ? <SourceChips sources={r.details} /> : r.source ?? (r.note && !r.marks.some(m => m.id === 'assumption') ? <span class="muted" title={r.note}>{r.note.length > 40 ? r.note.slice(0, 40) + '…' : r.note}</span> : <span class="muted">–</span>)}</td>
                  <td title={r.names.length ? r.names.join('\n') + (r.more ? `\nand ${r.more} more` : '') : undefined}>{r.inText ? <span class="muted">–</span> : r.tests}{r.rule === undefined && r.marks.length === 0 && r.names.length > 0 ? <span class="muted small"> expect a result</span> : null}</td>
                  <td>{r.marks.map(m => <span class={`pill cov-mark ${m.id}`} title={m.title}>{m.label}</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p class="muted" data-coverage-empty>{rows.length ? 'Nothing needs attention: each rule has a test case and a source, and each decision has an expected result.' : 'The model has no decision with logic yet.'}</p>}
        {c.sources.length > 0 && (
          <section class="cov-sources" data-coverage-sources>
            <h3>Sources</h3>
            {hasDocuments && <label class="check"><input type="checkbox" data-coverage-by-document checked={byDocument} onChange={e => setByDocument((e.target as HTMLInputElement).checked)} /> Group by document</label>}
            <table class="cov-table">
              <thead><tr><th>Source</th><th>In the model as</th><th>Test cases</th></tr></thead>
              <tbody>
                {(byDocument && hasDocuments ? groups : [{ document: null as string | null, sources: c.sources }]).map(g => (
                  <>
                    {g.document !== null && <tr class="cov-doc" data-coverage-document={g.document}><td colSpan={3}>{g.document || 'No document'}</td></tr>}
                    {g.sources.map(x => (
                      <tr key={x.source + '\n' + (x.document ?? '')}>
                        <td>{x.href ? <a class="clause link" href={x.href} target="_blank" rel="noopener noreferrer" title={`${x.document ? x.document + '\n' : ''}Click to open the text.`}>{x.source}</a> : x.source}{!byDocument && x.document && <span class="muted small"> {x.document}</span>}</td>
                        <td>{[...x.rules.map(r => `${r.element}, rule ${r.rule}`), ...x.elements].join('; ')}</td>
                        <td title={x.testCases.join('\n') || undefined}>{x.testCases.length || <span class="muted">–</span>}</td>
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </table>
            <p class="muted small">A test case belongs to a source when its name starts with it.</p>
          </section>
        )}
      </div>
    </Dialog>
  );
}
