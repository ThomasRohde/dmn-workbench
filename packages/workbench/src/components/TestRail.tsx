/**
 * The test rail: always at the bottom. Cases are rows, decisions are columns.
 * The selected case drives the value chips on the Map and the highlight in Focus.
 */
import { chatHost, chatName } from '../chat-name';
import { Sash } from './Sash';
import { useMemo, useRef, useState } from 'preact/hooks';
import type { BusinessKnowledgeModel, Decision, DmnModel } from '../engine';
import { useStore, selectCase, addCase, deleteCase, setState, show, testCounts, runNow, openFocus, update, blankValue, openAsk, type CaseResult, type State } from '../store';
import { warningsOf } from '../input-check';
import { decisionsOf, linksOf } from '../model-ops';
import * as engine from '../engine';
import { importedNode } from '../imports/registry';
import { importedDecisions } from '../imports/state';
import { RailImportedMenu } from '../imports/ImportsUI';
import { callsOf } from '../insight';
import { ValueField, DraftInput, hasShape, looseText } from './InputFields';
import { CopilotButton } from '../copilot/CopilotUI';
import { hasChat } from '../assistant';
import type { Target } from '../copilot/actions';
import { isMenuKey, openMenu } from '../copilot/ui';
import { IconOpen, IconCheck, IconCopy, IconDown, IconEdit, IconPlus, IconTrash, IconUp, IconClose, IconAssistant } from './icons';
import { HelpLink } from '../help/nav';
import { summarize } from '@dmn-workbench/wizard';
import { ValueCell, ValueInline, differenceText, feelOf, lineText, testDifferences, valueText } from './ValueView';
import { openViewer, useValues, valueMode, type ValueMode } from '../value-viewer';

/** The expected value of a failed check, in one line: a single value as text, a list or a group as its count. */
const cutText = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
const expectedText = (json: unknown, mode: ValueMode) => summarize(json)?.count ?? cutText(valueText(json, show(json), mode), 30);

/** Decisions in the order of the flow: the ones that others need first, the final ones last. */
export function orderedDecisions(model: DmnModel) {
  const links = linksOf(model).filter(l => l.kind === 'information');
  const depth = new Map<string, number>();
  const d = (id: string, seen: string[] = []): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.includes(id)) return 0;
    const v = 1 + Math.max(-1, ...links.filter(l => l.target === id).map(l => d(l.source, [...seen, id])));
    depth.set(id, v);
    return v;
  };
  return decisionsOf(model).map((x, i) => ({ x, i, depth: d(x.id) })).sort((a, b) => a.depth - b.depth || a.i - b.i).map(o => o.x);
}

/** The columns of the rail: every decision in the order of the flow, and each BKM just before the first decision that calls it. */
export function railColumns(model: DmnModel): (Decision | BusinessKnowledgeModel)[] {
  const calls = linksOf(model).filter(l => l.kind === 'knowledge');
  const seen = new Set<string>();
  const out: (Decision | BusinessKnowledgeModel)[] = [];
  const addFunctions = (callerId: string, depth = 0) => {
    for (const l of calls.filter(x => x.target === callerId)) {
      const fn = model.drgElements.find(e => e.id === l.source);
      if (fn?.kind !== 'bkm' || seen.has(fn.id) || depth > 6) continue;
      seen.add(fn.id);
      addFunctions(fn.id, depth + 1);
      out.push(fn);
    }
  };
  for (const d of orderedDecisions(model)) { addFunctions(d.id); out.push(d); }
  return out;
}

export function Segments({ results, onPick, current }: { results: CaseResult[]; onPick?: (i: number) => void; current?: number }) {
  const c = testCounts(results);
  if (!results.length) return null;
  return (
    <div class="segments" role="img" aria-label={`${c.passed} of ${c.total} test cases passed${c.failed ? `, ${c.failed} failed` : ''}${c.withWarnings ? `, ${c.withWarnings} with warnings` : ''}`}>
      {results.map((r, i) => <span class={`${r.pass === true ? 'ok' : r.pass === false ? 'bad' : 'open'}${r.pass !== false && warningsOf(r).length ? ' warn' : ''}${current === i ? ' cur' : ''}`} onClick={onPick ? () => onPick(i) : undefined} />)}
    </div>
  );
}

/** Use the verdict of the selected service, which can differ from the run on the whole model. */
function FirstDifference({ s, index }: { s: State; index: number }) {
  const result = s.results[index];
  if (result?.pass !== false) return null;
  const service = result.serviceFail ? s.serviceRun : null;
  const [name, failed] = Object.entries(result.checks).find(([, check]) => !check.pass) ?? [];
  const diff = service ? service.cases?.[index]?.first : name && failed && { decision: name, actual: failed.actual, expected: failed.expected };
  if (!diff) return null;
  return <button class="link first-difference" data-first-difference onDblClick={(e) => e.stopPropagation()} onClick={(e) => {
    e.stopPropagation();
    selectCase(index);
    openViewer({ title: diff.decision, caption: [s.tests.cases[index].name, service?.service].filter(Boolean).join(' · '),
      json: diff.actual, feel: feelOf(diff.actual), expected: { json: diff.expected, feel: feelOf(diff.expected) },
      firstDifference: true, returnTo: e.currentTarget });
  }}>Show the first difference</button>;
}

function failureSentence(s: State): { index: number; text: string; name: string } | null {
  const i = s.results.findIndex(r => r.pass === false);
  if (i < 0) return null;
  const r = s.results[i];
  const [decision, check] = Object.entries(r.checks).find(([, k]) => !k.pass) ?? [];
  // a list or a group: say where it differs, not the whole value as text
  const structured = check && (summarize(check.actual) || summarize(check.expected));
  const diffs = structured ? testDifferences(check.expected, check.actual) : [];
  const text = r.error ? r.error
    : r.serviceFail ? r.serviceFail
    : check && structured ? `${decision} is not as the test expects. ${diffs.length ? `${differenceText(diffs[0])}${diffs.length > 1 ? ` And ${diffs.length - 1} more.` : ''}` : ''}`.trim()
    : check ? `${decision} is ${check.actual === undefined ? 'missing' : valueText(check.actual, show(check.actual, 40), valueMode())}. The test expects ${valueText(check.expected, show(check.expected, 40), valueMode())}.` : 'The case failed.';
  return { index: i, name: s.tests.cases[i]?.name ?? '', text };
}

/** `tile`: the rail is a tile of the tiled layout. It has the height of its tile, and it is always open. */
export function TestRail({ narrow, tile = false }: { narrow: boolean; tile?: boolean }) {
  const s = useStore();
  const model = s.model!;
  // the decisions and functions of the model, then the decisions of imported models that the user asked for
  const columns = useMemo(() => [...railColumns(model), ...s.railImported.map(id => importedNode(model, id)).filter((n): n is NonNullable<typeof n> & Decision => n?.kind === 'decision')], [model, s.railImported, s.importsRev]);
  const counts = testCounts(s.results);
  const cases = s.tests.cases;
  const { mode } = useValues();
  const bodyRef = useRef<HTMLDivElement>(null);
  const fail = failureSentence(s);
  const selected = cases[s.caseIndex];

  /** The menu of a test case: edit, copy, delete, and the Copilot actions for the case. */
  const caseMenu = (at: { x: number; y: number } | Element, i: number, returnTo: HTMLElement | null) => {
    selectCase(i);
    return openMenu(at, {
      label: `Menu for the test case ${cases[i]?.name ?? ''}`, title: cases[i]?.name, returnTo, targets: [{ place: 'case', caseIndex: i }],
      items: [
        { key: 'edit', label: chatHost.readOnlyCompanions ? 'View' : 'Edit', icon: chatHost.readOnlyCompanions ? <IconOpen /> : <IconEdit />, kbd: 'Enter', run: () => setState({ editCase: i }) },
        ...(chatHost.readOnlyCompanions ? [] : [
          { key: 'copy', label: 'Copy', icon: <IconCopy />, run: () => addCase(i) },
          { key: 'delete', label: 'Delete', icon: <IconTrash />, kbd: 'Del', danger: true, run: () => deleteCase(i) },
        ]),
      ],
    });
  };
  const columnTarget = (id: string): Target[] => [{ place: 'railColumn', elementId: id }];
  const selectedColumn = columns.find(d => d.id === s.selectedId && d.kind === 'decision');

  const onKey = (e: KeyboardEvent) => {
    if (isMenuKey(e) && (e.target as Element).closest('th')) { const th = (e.target as Element).closest('th') as HTMLElement; const id = th.dataset.col; if (id && openMenu(th, { label: `${chatName} actions for this column`, targets: columnTarget(id), returnTo: e.target as HTMLElement })) e.preventDefault(); return; }
    if ((e.target as Element).closest('button, input')) return;
    if (isMenuKey(e)) { const row = bodyRef.current?.querySelector(`[data-case="${s.caseIndex}"]`) as HTMLElement | null; if (row && cases[s.caseIndex]) { e.preventDefault(); caseMenu(row.querySelector('th') ?? row, s.caseIndex, row); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = Math.min(cases.length - 1, Math.max(0, s.caseIndex + (e.key === 'ArrowDown' ? 1 : -1)));
      selectCase(i);
      (bodyRef.current?.querySelector(`[data-case="${i}"]`) as HTMLElement | null)?.focus();
    } else if (e.key === 'Enter') { e.preventDefault(); setState({ editCase: s.caseIndex }); }
    else if (e.key === 'Delete' && !chatHost.readOnlyCompanions) { e.preventDefault(); if (cases[s.caseIndex]) deleteCase(s.caseIndex); }
  };

  const head = (
    <div class="rail-head">
      <h2>Test cases</h2>
      {chatHost.readOnlyCompanions && <span class="muted small">Read-only</span>}
      <HelpLink section="tests" about="tests" />
      <Segments results={s.results} onPick={selectCase} current={s.caseIndex} />
      {cases.length > 0 && (
        <span class="counts" aria-live="polite">
          <b class="ok-text">{counts.passed} passed</b>{counts.failed > 0 && <> · <b class="bad-text">{counts.failed} failed</b></>}{counts.withWarnings > 0 && <> · <b class="warn-text" data-with-warnings title="An input value does not fit the model, or the evaluation had a problem. Such a case can pass for a wrong reason. Open the case to read the warning.">{counts.withWarnings} with warnings</b></>}{counts.open > 0 && <> · <span class="muted">{counts.open} without expectation</span></>}
        </span>
      )}
      {!tile && !s.railOpen && selected && !narrow && <span class="muted ellipsis">Selected case: <b class="strong">{selected.name}</b></span>}
      <span class="grow" />
      <CopilotButton label={narrow ? undefined : chatName} about="the test cases" targets={[{ place: 'rail' }, ...(selectedColumn ? columnTarget(selectedColumn.id) : [])]} />
      <button class="btn ghost sm" data-explore title="Try a case, compare two results, challenge tests or replay a decision" onClick={() => setState({ exploreOpen: 'compare' })}>Explore</button>
      {!narrow && <button class="btn ghost sm" data-coverage-open title="Coverage: which test cases reach each rule, and where each rule comes from" onClick={() => setState({ coverageOpen: true })}>Coverage</button>}
      <RailImportedMenu s={s} narrow={narrow} />
      {!chatHost.readOnlyCompanions && <button class="btn ghost sm" onClick={() => addCase()}><IconPlus />{narrow ? 'Case' : 'Add case'}</button>}
      {!tile && <button class="btn ghost sm" aria-expanded={s.railOpen} onClick={() => setState({ railOpen: !s.railOpen })}>{s.railOpen ? <IconDown /> : <IconUp />}{s.railOpen ? 'Hide' : cases.length ? `Show all ${cases.length} cases` : 'Show'}</button>}
    </div>
  );

  if (!s.railOpen && !tile) {
    return (
      <section class="rail closed" aria-label="Tests">
        {head}
        {fail && (
          <div class="rail-fail">
            <span><b>{fail.name}.</b> {fail.text}</span>
            <FirstDifference s={s} index={fail.index} />
            {hasChat() && <button class="btn sm" onClick={() => { selectCase(fail.index); openAsk({ caseIndex: fail.index, preset: 'why-fail' }); }}><IconAssistant />Ask {chatName} why</button>}
            <button class="btn sm" onClick={() => { selectCase(fail.index); setState({ railOpen: true }); }}>Open</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <>
    {!tile && <Sash pane="rail" axis="y" sizes="after" min={120} rest={200} label="Height of the tests" />}
    <section class="rail" aria-label="Tests">
      {head}
      {s.testsError && <p class="expect-fail">{s.testsError}</p>}
      {!cases.length ? (
        <div class="rail-empty">
          <p>No test cases yet. A test case gives values to the inputs and says which results you expect. Every change of the model runs all cases again.</p>
          {!chatHost.readOnlyCompanions && <button class="btn primary" onClick={() => addCase()}>Add the first case</button>}
        </div>
      ) : (
        <div class="rail-scroll" ref={bodyRef} onKeyDown={onKey}>
          <table class="cases">
            <thead>
              <tr>
                <th class="c-name" scope="col">Case</th>
                {columns.map(d => <th scope="col" data-col={d.id} class={`${s.selectedId === d.id ? 'cur' : ''}${d.kind === 'bkm' ? ' fn' : ''}`} onContextMenu={e => { if (openMenu({ x: e.clientX, y: e.clientY }, { label: `${chatName} actions for the column ${d.name}`, title: d.name, targets: columnTarget(d.id), items: [{ key: 'open', label: 'Open in Focus', run: () => openFocus(d.id, narrow) }] })) e.preventDefault(); }}><button class="th-link" onClick={() => openFocus(d.id, narrow)} title={d.kind === 'bkm' ? `Function "${d.name}": the result of its first call in each case. Click to open.` : `Open "${d.name}"`}>{d.name}</button></th>)}
                <th scope="col" class="c-result">Result</th>
                <th class="c-actions"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c, i) => {
                const r = s.results[i];
                const on = i === s.caseIndex;
                return (
                  <tr key={i} class={`${on ? 'on' : ''} ${r?.pass === false ? 'failed' : ''}`} data-case={i} tabIndex={on ? 0 : -1} aria-selected={on}
                    onClick={() => selectCase(i)} onDblClick={() => setState({ editCase: i })}
                    onContextMenu={e => { if (caseMenu({ x: e.clientX, y: e.clientY }, i, e.currentTarget as HTMLElement)) e.preventDefault(); }}>
                    <th scope="row" class="c-name">{c.name}{r?.pass === false && <FirstDifference s={s} index={i} />}</th>
                    {columns.map(d => {
                      if (d.kind === 'bkm') {
                        const calls = callsOf(r?.evaluation, d.id);
                        return (
                          <td class={`fn${s.selectedId === d.id ? ' cur' : ''}`} data-fn={d.id}>
                            {calls.first ? <>{summarize(calls.first.json)
                              ? <ValueCell json={calls.first.json} value={calls.first.value} title={`${d.name}, first call`} caption={`Test case “${c.name}”`} preview={false} />
                              : <span class="val" title={`${d.name}(${Object.entries(calls.first.arguments).map(([k, v]) => `${k}: ${show(v)}`).join(', ')}) = ${show(calls.first.value)}`}>{cutText(valueText(calls.first.json, show(calls.first.value), mode), 24)}</span>}{calls.count > 1 && <span class="times" title={`Called ${calls.count} times in this case. This is the first result.`}>×{calls.count}</span>}</>
                              : <span class="muted" title="No decision called this function in this case">{r?.error ? 'error' : '–'}</span>}
                          </td>
                        );
                      }
                      const dr = r?.evaluation?.decisions[d.id];
                      const check = r?.checks[d.name];
                      return (
                        <td class={`${check ? (check.pass ? 'pass' : 'fail') : ''}${s.selectedId === d.id ? ' cur' : ''}`}>
                          {dr ? <ValueCell json={dr.json} value={dr.value} title={d.name} caption={`Test case “${c.name}”`} max={34} expected={check && !check.pass ? check.expected : undefined} /> : <span class="val">{r?.error ? 'error' : '…'}</span>}
                          {check && check.pass && <span class="tick" title={`As expected: ${show(check.expected)}`}><IconCheck /></span>}
                          {check && !check.pass && (dr && (summarize(dr.json) || summarize(check.expected))
                            ? <button type="button" class="want link" title="Show the result beside the expected value" onDblClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
                                onClick={e => { e.stopPropagation(); openViewer({ title: d.name, caption: `Test case “${c.name}”`, json: dr.json, feel: feelOf(dr.value), expected: { json: check.expected, feel: feelOf(check.expected) }, returnTo: e.currentTarget as HTMLElement }); }}>expected {expectedText(check.expected, mode)} · what differs?</button>
                            : <span class="want" title={`The test expects ${show(check.expected)}`}>expected {expectedText(check.expected, mode)}</span>)}
                        </td>
                      );
                    })}
                    <td class={`c-result ${r?.pass === true ? 'ok-text' : r?.pass === false ? 'bad-text' : 'muted'}`} title={r?.error ?? r?.serviceFail}>{r?.pass === true ? 'Pass' : r?.pass === false ? 'Fail' : '–'}{warningsOf(r).length > 0 && <span class="warn-mark" data-case-warning role="img" aria-label={`Warning: ${warningsOf(r).join(' ')}`} title={warningsOf(r).join('\n')}>!</span>}</td>
                    <td class="c-actions">
                      <CopilotButton cls="btn ghost sm" about={`the test case ${c.name}`} targets={[{ place: 'case', caseIndex: i }]} title={r?.pass === false ? `${chatName}: why did this case fail, fix the model, or fix the expectation` : `${chatName}: why this result, and cases near this one`} />
                      <button class="btn ghost sm icon" aria-label={`${chatHost.readOnlyCompanions ? 'View' : 'Edit'} case ${c.name}`} title={chatHost.readOnlyCompanions ? 'View (Enter)' : 'Edit (Enter)'} onClick={e => { e.stopPropagation(); selectCase(i); setState({ editCase: i }); }}>{chatHost.readOnlyCompanions ? <IconOpen /> : <IconEdit />}</button>
                      {!chatHost.readOnlyCompanions && <button class="btn ghost sm icon" aria-label={`Copy case ${c.name}`} title="Copy" onClick={e => { e.stopPropagation(); addCase(i); }}><IconCopy /></button>}
                      {!chatHost.readOnlyCompanions && <button class="btn ghost sm icon" aria-label={`Delete case ${c.name}`} title="Delete (Del)" onClick={e => { e.stopPropagation(); deleteCase(i); }}><IconTrash /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
    </>
  );
}

interface ExpectProps {
  model: DmnModel;
  decision: { id: string; name: string };
  /** The type of the result, for a decision of this model. */
  type: string | undefined;
  caseName: string;
  has: boolean;
  expected: unknown;
  actual: { value: unknown; json: unknown } | undefined;
  check: { pass: boolean; expected: unknown } | undefined;
  onSet: (value: unknown, how: 'use' | 'edit') => void;
  onClear: () => void;
}

/**
 * The expected result of one decision in the test case editor. A single value is a text field.
 * A list or a group shows as people read it, with "Use the result", "Edit" and "Do not check".
 */
function ExpectField({ model, decision: d, type, caseName, has, expected, actual, check, onSet, onClear }: ExpectProps) {
  const [editing, setEditing] = useState(false);
  const parseExpected = (text: string): unknown => { const t = text.trim(); try { return JSON.parse(t); } catch { return t; } };
  const shaped = has && summarize(expected) !== null;
  const tone = check ? (check.pass ? ' ok' : ' bad') : '';
  const use = <button class="btn sm" disabled={!actual} title="Use the result that the model gives now" onClick={() => { onSet(actual!.json, 'use'); setEditing(false); }}>Use {actual ? (shaped || editing ? 'the result' : lineText(actual.value, 18)) : 'result'}</button>;
  if (!shaped && !editing) {
    return (
      <div class="field expect">
        <label for={`ex-${d.id}`}>{d.name}</label>
        <div class="expect-row">
          <DraftInput id={`ex-${d.id}`} class={`input${tone}`} placeholder="Not checked" value={has ? looseText(expected) : ''}
            onText={(v: string) => { if (v.trim() === '') onClear(); else onSet(parseExpected(v), 'edit'); }} />
          {use}
        </div>
      </div>
    );
  }
  return (
    <div class="field expect">
      <span class="expect-name" id={`exl-${d.id}`}>{d.name}</span>
      <div class={`expect-box${tone}`} role="group" aria-labelledby={`exl-${d.id}`}>
        {editing
          ? <ValueField model={model} typeRef={hasShape(model, type) ? type : undefined} label="Expected value" value={expected} onChange={v => onSet(v, 'edit')} />
          : <ValueInline value={expected} title={d.name} caption={`Expected in the test case “${caseName}”`} maxRows={6} />}
        <div class="expect-actions">
          {use}
          <button class="btn sm" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
          <button class="btn sm" onClick={() => { onClear(); setEditing(false); }}>Do not check</button>
          {check && !check.pass && actual && <button class="link small" onClick={e => openViewer({ title: d.name, caption: `Test case “${caseName}”`, json: actual.json, feel: feelOf(actual.value), expected: { json: expected, feel: feelOf(expected) }, returnTo: e.currentTarget as HTMLElement })}>What differs?</button>}
        </div>
      </div>
    </div>
  );
}

/** The editor for one test case: name, input values by type, expected results. Changes apply at once. */
export function CaseDialog() {
  const s = useStore();
  const model = s.model!;
  const i = s.editCase!;
  const c = s.tests.cases[i];
  const decisions = useMemo(() => orderedDecisions(model), [model]);
  const inputs = engine.inputsFor(model);
  // results of imported decisions can be checked too: the ones with a column in the rail, and the ones this case checks already
  const importedResults = importedDecisions(s).filter(d => s.railImported.includes(d.id) || (!!s.tests.cases[i]?.expect && d.name in s.tests.cases[i].expect));
  if (!c) return null;
  const r = s.results[i];
  const close = () => setState({ editCase: null });
  const change = (label: string, fn: (tc: typeof c) => void, key: string) => update(label, (_m, tests) => { const tc = tests.cases[i]; if (tc) { tc.inputs ??= {}; tc.expect ??= {}; fn(tc); } }, { key: `case:${i}:${key}` });
  return (
    <div class="overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div class="dialog case-dialog" role="dialog" aria-modal="true" aria-labelledby="case-title" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
        <header class="dialog-head">
          <h2 id="case-title">Test case</h2>
          <span class={`pill ${r?.pass === true ? 'ok' : r?.pass === false ? 'bad' : ''}`}>{r?.pass === true ? 'Pass' : r?.pass === false ? 'Fail' : 'No expectation yet'}</span>
          <span class="grow" />
          <button class="btn ghost sm icon" aria-label="Close" onClick={close}><IconClose /></button>
        </header>
        <div class="dialog-body">
          {r?.serviceFail && <div class="case-notes warn" data-case-service role="alert">{r.serviceFail}</div>}
          {(warningsOf(r).length > 0 || !!r?.notes?.remarks.length) && (
            <div class={`case-notes${warningsOf(r).length ? ' warn' : ''}`} data-case-notes role={warningsOf(r).length ? 'alert' : undefined}>
              {warningsOf(r).length > 0 && <><b>{warningsOf(r).length === 1 ? 'A warning' : `${warningsOf(r).length} warnings`}.</b> The case can pass for a wrong reason.</>}
              <ul>
                {warningsOf(r).map(w => <li>{w}</li>)}
                {(r?.notes?.remarks ?? []).map(w => <li class="muted">{w}</li>)}
              </ul>
            </div>
          )}
          {chatHost.readOnlyCompanions ? <>
            <h3>{c.name}</h3>
            {c.description && <p>{c.description}</p>}
            <div class="dialog-cols">
              <div><h3>Inputs</h3><ValueInline value={c.inputs} title="Inputs" caption={c.name} /></div>
              <div><h3>Expected results</h3><ValueInline value={c.expect} title="Expected results" caption={c.name} /></div>
            </div>
          </> : <>
            <div class="field">
              <label for="case-name">Name</label>
              <DraftInput id="case-name" class="input" value={c.name} autoSelect onText={(v: string) => change('Rename test case', tc => { tc.name = v; }, 'name')} />
            </div>
            <div class="dialog-cols">
              <div class="stack-12">
                <h3>Inputs</h3>
                {inputs.map(inp => (
                  <ValueField key={inp.id} model={model} typeRef={inp.variable.typeRef} label={inp.name} value={c.inputs?.[inp.name]}
                    onChange={v => change('Edit test input', tc => { tc.inputs[inp.name] = v; }, 'in:' + inp.name)} />
                ))}
                {!inputs.length && <p class="muted">The model has no input data yet.</p>}
              </div>
              <div class="stack-12">
                <h3>Expected results</h3>
                <p class="muted small">Leave a field empty when the case does not check that decision. For a list or a group, press “Use the result” and then “Edit”.</p>
                {[...decisions, ...importedResults].map(d => (
                  <ExpectField key={d.id} model={model} decision={d} type={decisions.find(x => x.id === d.id)?.variable?.typeRef} caseName={c.name} has={!!c.expect && d.name in c.expect} expected={c.expect?.[d.name]}
                    actual={r?.evaluation?.decisions[d.id]} check={r?.checks[d.name]}
                    onSet={(v, key) => change(key === 'use' ? 'Set expected result' : 'Edit expected result', tc => { tc.expect[d.name] = v; }, (key === 'use' ? 'use:' + Date.now() : 'ex:') + d.name)}
                    onClear={() => change('Edit expected result', tc => { delete tc.expect[d.name]; }, 'ex:' + d.name)} />
                ))}
              </div>
            </div>
          </>}
        </div>
        <footer class="dialog-foot">
          {!chatHost.readOnlyCompanions && <button class="btn danger-text" onClick={() => deleteCase(i)}><IconTrash />Delete case</button>}
          <span class="grow" />
          <span class="muted small">{chatHost.readOnlyCompanions ? 'This test case is read-only.' : 'Changes apply at once. Undo with Ctrl Z after you close.'}</span>
          <button class="btn primary" onClick={close}>Done</button>
        </footer>
      </div>
    </div>
  );
}
export { runNow, blankValue };
