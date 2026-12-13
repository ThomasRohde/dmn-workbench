/**
 * Focus: the full-size editor for the selected decision, BKM or input.
 * Top line: what it reads and where it is used. Then the logic. Then why the result came out.
 */
import { chatName } from '../chat-name';
import { FocusComparison } from './Comparison';
import { rulesWithNoTest } from '../coverage';
import { matchRules } from '../proposals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { DecisionTable, DmnModel, Expression, Issue, TableAnalysis, TableRule } from '../engine';
import { copyRuleSources, documentVersion, elementSources, setDocumentVersion } from '../sources';
import { SourceChips } from './SourcesDialog';
import { useStore, getState, update, select, openFocus, openTypes, currentCase, currentResult, setState, openAsk, type State } from '../store';
import {
  findNode, exprOf, setExprOf, neighbours, scopeFor, renameNode, newTable, typeNames, fieldsOf, uid, newRule, decisionsOf,
  KIND_LABEL, type AnyNode, type ScopeName,
} from '../model-ops';
import { KINDS, boxesOf, convert, kindLabel, hasUnsupported, type BoxedKind } from '../boxed';
import { whyText, toFeel } from '../describe';
import { ValueCell, ValueInline, differenceText, feelOf, isStructured, jsonOf, lineText, testDifferences } from './ValueView';
import { openViewer } from '../value-viewer';
import { tableCheck, checkLabel, gapCells, callsOf, tryCall, entryValues } from '../insight';
import { fitService } from '../diagram';
import { DecisionTableGrid } from './DecisionTableGrid';
import { LiteralEditor } from './LiteralEditor';
import { BoxedEditor } from './BoxedEditor';
import { TypesEditor } from './TypesEditor';
import { ValueField, DraftInput } from './InputFields';
import { CopilotButton, CopilotInline } from '../copilot/CopilotUI';
import { hasChat } from '../assistant';
import { IconPlus, IconClose, IconWarn, IconCheck, IconDown, IconRight, IconAssistant, KindGlyph } from './icons';
import { HelpLink, focusHelpAbout, focusHelpSection } from '../help/nav';
import { NoteFocus } from './NoteEditor';
import { idSeenFrom, importedId, importedInfo, qualify } from '../imports/registry';
import { homeOf, issueText } from '../imports/state';
import { ImportedBanner, ImportedFacts } from '../imports/ImportsUI';

export function TypeSelect({ model, value, onChange, label, pill }: { model: DmnModel; value: string | undefined; onChange: (v: string | undefined) => void; label: string; pill?: boolean }) {
  const names = typeNames(model);
  const all = value && !names.includes(value) ? [value, ...names] : names;
  return (
    <label class={pill ? 'pill select' : 'select-wrap'}>
      <span>{label}</span>
      <select value={value ?? ''} aria-label={label} onChange={e => { const v = (e.target as HTMLSelectElement).value; if (v === '__types') { (e.target as HTMLSelectElement).value = value ?? ''; openTypes(); } else onChange(v || undefined); }}>
        <option value="">Any</option>
        {all.map(n => <option value={n}>{n}</option>)}
        <option value="__types">Edit data types…</option>
      </select>
    </label>
  );
}

function EditableTitle({ node, readOnly }: { node: AnyNode; readOnly: boolean }) {
  const [editing, setEditing] = useState(false);
  const name = node.kind === 'textAnnotation' ? node.text : node.name;
  if (editing && !readOnly) {
    // the name as it is now: after Enter, the box also loses the focus, and that must not be a second step
    const nameNow = () => { const n = findNode(getState().model, node.id); return !n ? name : n.kind === 'textAnnotation' ? n.text : n.name; };
    const commit = (v: string) => { setEditing(false); if (v.trim() && v.trim() !== nameNow()) update('Rename', (m, tests) => renameNode(m, tests, node.id, v)); };
    return <input class="title-input" aria-label="Name" defaultValue={name} ref={el => { const input = el as (HTMLInputElement & { _f?: number }) | null; if (input && !input._f) { input._f = 1; input.focus(); input.select(); } }}
      onKeyDown={e => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditing(false); }} onBlur={e => commit((e.target as HTMLInputElement).value)} />;
  }
  return <h1 class="title"><button class="title-btn" disabled={readOnly} title={readOnly ? undefined : 'Rename (F2)'} onClick={() => setEditing(true)} onKeyDown={e => { if (e.key === 'F2') setEditing(true); }}>{name || 'No name'}</button></h1>;
}

function Breadcrumb({ model, node, narrow }: { model: DmnModel; node: AnyNode; narrow: boolean }) {
  if (node.kind === 'textAnnotation') return null;
  const n = neighbours(model, node.id);
  const chip = (x: AnyNode) => { const name = x.kind === 'textAnnotation' ? x.text : x.name; return <button class={`crumb kind-${x.kind}${importedInfo(x) ? ' imported' : ''}`} onClick={() => openFocus(x.id, narrow)} title={`Open ${importedInfo(x) ? 'the imported ' : ''}${KIND_LABEL[x.kind].toLowerCase()} "${name}"${importedInfo(x) ? ' (read only)' : ''}`}>{name}</button>; };
  return (
    <nav class="crumbs" aria-label="Position in the model">
      {node.kind !== 'inputData' && <><span class="crumb-label">Reads</span>{n.reads.length ? n.reads.map(chip) : <span class="muted">nothing</span>}</>}
      {n.calls.length > 0 && <><span class="crumb-label">Calls</span>{n.calls.map(chip)}</>}
      {node.kind !== 'inputData' && <span class="crumb-arrow" aria-hidden="true">→</span>}
      <span class="crumb here" aria-current="true">{node.name}</span>
      <span class="crumb-arrow" aria-hidden="true">→</span>
      <span class="crumb-label">Used by</span>{n.usedBy.length ? n.usedBy.map(chip) : <span class="muted">nothing</span>}
    </nav>
  );
}

// ------------------------------------------------------------------ live values next to an expression

function leafValues(s: State, scope: ScopeName[], text: string, prefix = '') {
  const c = currentCase(s), r = currentResult(s);
  const lookup = (given: string[]): unknown => {
    // inside an imported model the names are short; the test case has them with the import name in front
    const path = prefix ? [qualify(prefix, given[0]), ...given.slice(1)] : given;
    let v: unknown = c?.inputs?.[path[0]];
    if (v === undefined) { const d = Object.values(r?.evaluation?.decisions ?? {}).find(x => (x.qualifiedName ?? x.name) === path[0]); v = d?.value; }
    for (const p of path.slice(1)) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[p] : undefined;
    return v;
  };
  const leaves = scope.filter(x => x.path && !scope.some(y => y.name.startsWith(x.name + '.')));
  const used = leaves.filter(x => text.includes(x.name));
  return { rows: (used.length ? used : leaves).slice(0, 14).map(x => ({ name: x.name, value: lookup(x.path!) })), lookup };
}
function makeValueOf(s: State, prefix = '') {
  const c = currentCase(s), r = currentResult(s);
  return (given: string[]): string | undefined => {
    const path = prefix ? [qualify(prefix, given[0]), ...given.slice(1)] : given;
    let v: unknown = c?.inputs?.[path[0]];
    if (v === undefined) v = Object.values(r?.evaluation?.decisions ?? {}).find(x => (x.qualifiedName ?? x.name) === path[0])?.value;
    for (const p of path.slice(1)) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[p] : undefined;
    return v === undefined || (v && typeof v === 'object') ? undefined : lineText(v, 24);
  };
}

function IssueList({ issues, elementId }: { issues: Issue[]; elementId: string }) {
  if (!issues.length) return null;
  return (
    <ul class="issues" role="status">
      {issues.slice(0, 6).map(i => (
        <li class={i.severity}><IconWarn /><span>{issueText(i)}</span>
          {i.severity === 'error' && hasChat() && <button class="link" onClick={() => openAsk({ elementId, issue: i.message, preset: 'fix' })}>Ask {chatName} to fix this</button>}
        </li>
      ))}
      {issues.length > 6 && <li class="muted">and {issues.length - 6} more</li>}
    </ul>
  );
}

// ------------------------------------------------------------------ gaps and overlaps

function CheckPill({ check, open, onToggle }: { check: TableAnalysis; open: boolean; onToggle: () => void }) {
  const label = checkLabel(check);
  // with remarks ("no rule matches, the table gives an empty list") the pill opens the list of them
  if (check.status === 'complete' && check.emptyResults?.length) return (
    <button class="pill ok pill-btn" data-check="complete" data-check-remarks aria-expanded={open} aria-controls="check-panel" onClick={onToggle} title={open ? 'Hide the remarks' : check.emptyNote}>
      <IconCheck />{label}{open ? <IconDown /> : <IconRight />}
    </button>
  );
  if (check.status === 'complete') return <span class="pill ok" data-check="complete" title={check.note ?? 'Every combination of input values matches exactly the rules that the hit policy allows.'}><IconCheck />{label}</span>;
  return (
    <button class={`pill ${check.status === 'problems' ? 'warn' : 'plain'} pill-btn`} data-check={check.status} aria-expanded={open} aria-controls="check-panel" onClick={onToggle}
      title={check.status === 'unknown' ? check.reason : open ? 'Hide the list' : 'Show the list'}>
      {check.status === 'problems' && <IconWarn />}{check.status === 'unknown' ? `${label}${open ? '' : ': ' + shorten(check.reason ?? '', 46)}` : label}{open ? <IconDown /> : <IconRight />}
    </button>
  );
}
const shorten = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);

function CheckPanel({ s, id, name, table, check, readOnly, onAddRule }: { s: State; id: string; name: string; table: DecisionTable; check: TableAnalysis; readOnly: boolean; onAddRule: (cells: string[]) => void }) {
  const flagged = s.flagged?.elementId === id ? s.flagged : null;
  if (check.status === 'unknown') {
    return (
      <section class="check-panel" id="check-panel" aria-label="Gap and overlap check">
        <p><b>The gaps and overlaps of this table cannot be checked.</b> {check.reason}</p>
        <p class="muted small">The check works when the input cells compare with fixed values, such as <span class="mono">&gt;= 620</span> or <span class="mono">"High"</span>.</p>
      </section>
    );
  }
  return (
    <section class="check-panel" id="check-panel" aria-label="Gap and overlap check">
      {check.gaps.length > 0 && (
        <div class="check-group">
          <h3>{check.gaps.length === 1 ? 'Gap' : 'Gaps'} <span class="muted">Input values that no rule covers</span></h3>
          <ul>
            {check.gaps.map((g, i) => (
              <li key={'g' + i} data-gap={i}>
                <span class="check-text">{g.description}</span>
                {!readOnly && <button class="btn sm" title={`Add a rule with ${gapCells(table, g).join(' | ')} and an empty result`} onClick={() => onAddRule(gapCells(table, g))}><IconPlus />Add a rule for this gap</button>}
                {!readOnly && <CopilotInline actionId="rules-for-gap" target={{ place: 'gap', elementId: id, gap: i }} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(check.emptyResults?.length ?? 0) > 0 && (
        <div class="check-group" data-check-empty>
          <h3>{check.emptyResults!.length === 1 ? 'Remark' : 'Remarks'} <span class="muted">Input values that no rule covers. This is not a gap</span></h3>
          <p class="muted small">{check.emptyNote}</p>
          <ul>
            {check.emptyResults!.map((g, i) => (
              <li key={'e' + i} data-empty-result={i}>
                <span class="check-text">{g.description}</span>
                {!readOnly && <button class="btn sm" title={`Add a rule with ${gapCells(table, g).join(' | ')} and an empty result`} onClick={() => onAddRule(gapCells(table, g))}><IconPlus />Add a rule</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {check.overlaps.length > 0 && (
        <div class="check-group">
          <h3>{check.overlaps.length === 1 ? 'Overlap' : 'Overlaps'} <span class="muted">Input values that more than one rule covers</span></h3>
          <ul>
            {check.overlaps.map((o, i) => {
              const label = 'o' + i;
              const on = flagged?.label === label;
              return (
                <li key={label} data-overlap={i} class={on ? 'on' : ''}>
                  <span class="check-text">{o.description}{!o.conflict && <span class="muted"> They give the same output.</span>}</span>
                  <button class="btn sm" aria-pressed={on} onClick={() => setState({ flagged: on ? null : { elementId: id, rules: o.rules, label } })}>{on ? 'Hide the marks' : `Show rules ${o.rules.map(r => r + 1).join(' and ')}`}</button>
                  {!readOnly && <CopilotInline actionId="resolve-overlap" target={{ place: 'overlap', elementId: id, overlap: i }} />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div class="check-foot">
        <span class="muted small">The check runs again after every change.</span>
        {hasChat() && <button class="link" onClick={() => openAsk({ elementId: id, preset: 'gaps' })}>Ask {chatName} to fix the table of {name}</button>}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ BKM: calls and a trial call

function FunctionCalls({ s, model, node }: { s: State; model: DmnModel; node: Extract<AnyNode, { kind: 'bkm' }> }) {
  const params = node.encapsulatedLogic?.parameters ?? [];
  const c = currentCase(s);
  const calls = callsOf(currentResult(s)?.evaluation, node.id);
  const [args, setArgs] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);
  // start with the values of the first call in the selected case
  const seed = calls.first ? params.map(p => (p.name in calls.first!.arguments ? toFeel(calls.first!.arguments[p.name]) : '')) : params.map(() => '');
  useEffect(() => { setTouched(false); setArgs([]); }, [node.id]);
  const values = params.map((_, i) => (touched ? args[i] ?? '' : seed[i] ?? ''));
  const ready = values.some(v => v.trim() !== '');
  const trial = useMemo(() => (ready ? tryCall(model, node.id, values) : null), [model, node.id, values.join('\u0001'), ready]);
  const setArg = (i: number, v: string) => { const next = [...values]; next[i] = v; setArgs(next); setTouched(true); };
  // the caller can be an element of an imported model (its id is namespace#id)
  const caller = (id?: string) => { const x = findNode(model, id); return x && 'name' in x ? x.name : undefined; };
  return (
    <>
      <section class="calls" aria-label="Calls in this case">
        <h2>Calls in this case {c && <span class="muted">{c.name}</span>}</h2>
        {!c ? <p class="muted">Select a test case to see the calls of this function.</p>
          : !calls.count ? <p class="muted">No decision called this function in the selected test case.</p>
          : (
            <ol class="call-list">
              {calls.all.slice(0, 20).map((call, i) => (
                <li key={i}>
                  <span class="call-who">{caller(call.callerId) ? <button class="link" onClick={() => openFocus(call.callerId!)}>{caller(call.callerId)}</button> : 'A decision'}</span>
                  <span class="call-args">{params.length ? params.map(p => <span class="call-arg"><span class="muted">{p.name}</span> {p.name in call.arguments ? lineText(call.arguments[p.name], 24) : '–'}</span>) : <span class="muted">no arguments</span>}</span>
                  <span class="call-result"><ValueCell json={call.json} value={call.value} title={`${node.name}, call ${i + 1}`} caption={`Test case “${c.name}”`} max={40} preview={false} cls="" /></span>
                </li>
              ))}
              {calls.count > 20 && <li class="muted">and {calls.count - 20} more calls</li>}
            </ol>
          )}
      </section>
      <section class="try" aria-label="Try it">
        <h2>Try it <span class="muted">Call the function with your own values</span></h2>
        <div class="try-row">
          {params.map((p, i) => (
            <div class="field" key={p.name + i}>
              <label for={`try-${i}`}>{p.name}{p.typeRef && <span class="type-tag">{p.typeRef}</span>}</label>
              <DraftInput id={`try-${i}`} class="input mono" placeholder="FEEL value" value={values[i]} onText={(v: string) => setArg(i, v)} />
            </div>
          ))}
          {!params.length && <p class="muted">This function has no parameters.</p>}
          <div class="try-result" role="status" aria-live="polite">
            <span class="cap">Result</span>
            <div class={`big-value${trial && !trial.ok ? ' bad' : ''}`} data-try-result>{trial ? (trial.ok || trial.value !== null ? <ValueInline value={trial.value} title={`${node.name}, your values`} max={60} maxRows={6} /> : 'no result') : '—'}</div>
          </div>
        </div>
        {trial && trial.issues.length > 0 && <ul class="issues">{trial.issues.slice(0, 3).map(i => <li class={i.severity}><IconWarn /><span>{i.message}</span></li>)}</ul>}
        {touched && calls.first && <button class="link" onClick={() => { setTouched(false); setArgs([]); }}>Use the values of the selected test case again</button>}
      </section>
    </>
  );
}

// ------------------------------------------------------------------ decision service

/** An imported decision service: what it gives, what is inside it and what it needs. It is read only. */
function ImportedService({ model, live, node, narrow }: { model: DmnModel; live: AnyNode; node: Extract<AnyNode, { kind: 'decisionService' }>; narrow: boolean }) {
  const part = (ids: string[]) => [...new Set(ids)].map(x => findNode(model, idSeenFrom(live, x))).filter((x): x is AnyNode => !!x);
  const list = (title: string, nodes: AnyNode[], none: string) => (
    <><dt>{title}</dt><dd class="links">{nodes.length ? nodes.map(x => <button class="link" data-service-member onClick={() => openFocus(x.id, narrow)}>{'name' in x ? x.name : ''}</button>) : <span class="muted">{none}</span>}</dd></>
  );
  return (
    <div class="service-panel imported" data-imported-service>
      <p class="muted">This decision service belongs to the imported model. Call it in FEEL with its qualified name, for example <span class="mono">{'name' in live ? live.name : ''}(…)</span>. Its output decisions give the result. The other decisions inside it are hidden steps.</p>
      <dl class="facts">
        {list('Output decisions', part(node.outputDecisions), 'None')}
        {list('Inside (hidden steps)', part(node.encapsulatedDecisions.filter(x => !node.outputDecisions.includes(x))), 'None')}
        {list('Needs from outside', part([...node.inputData, ...node.inputDecisions]), 'Nothing')}
      </dl>
    </div>
  );
}

function ServicePanel({ model, node, readOnly, mutateNode }: { model: DmnModel; node: Extract<AnyNode, { kind: 'decisionService' }>; readOnly: boolean; mutateNode: Mutate }) {
  const decisions = decisionsOf(model);
  const set = (id: string, where: 'output' | 'inside' | 'none') => mutateNode('Change the decision service', (el, m) => {
    el.outputDecisions = el.outputDecisions.filter((x: string) => x !== id);
    el.encapsulatedDecisions = el.encapsulatedDecisions.filter((x: string) => x !== id);
    if (where === 'output') el.outputDecisions.push(id);
    if (where === 'inside') el.encapsulatedDecisions.push(id);
    // what the service needs from outside: everything that its decisions read and that is not inside it
    const inside = new Set<string>([...el.outputDecisions, ...el.encapsulatedDecisions]);
    const needs = [...inside].flatMap(d => neighbours(m, d).reads).filter(x => !inside.has(x.id));
    el.inputData = [...new Set(needs.filter(x => x.kind === 'inputData').map(x => x.id))];
    el.inputDecisions = [...new Set(needs.filter(x => x.kind === 'decision').map(x => x.id))];
    fitService(m, el.id);
  });
  const name = (id: string) => model.drgElements.find(e => e.id === id)?.name ?? id;
  return (
    <div class="service-panel">
      <p class="muted">A decision service is a group of decisions that can be called as one function. Its output decisions give the result. The other decisions inside it are hidden steps.</p>
      {!decisions.length ? <p class="muted">The model has no decisions yet.</p> : (
        <table class="service-table">
          <thead><tr><th scope="col">Decision</th><th scope="col">Place in the service</th></tr></thead>
          <tbody>
            {decisions.map(d => {
              const where = node.outputDecisions.includes(d.id) ? 'output' : node.encapsulatedDecisions.includes(d.id) ? 'inside' : 'none';
              return (
                <tr key={d.id}>
                  <th scope="row">{d.name}</th>
                  <td>
                    <select class="input" aria-label={`Place of ${d.name}`} disabled={readOnly} value={where} onChange={e => set(d.id, (e.target as HTMLSelectElement).value as 'output' | 'inside' | 'none')}>
                      <option value="none">Not in the service</option><option value="output">Output decision</option><option value="inside">Inside (hidden step)</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <dl class="facts">
        <dt>Needs</dt><dd>{[...node.inputData, ...node.inputDecisions].map(name).join(', ') || <span class="muted">nothing from outside</span>}</dd>
      </dl>
    </div>
  );
}

type Mutate = (label: string, fn: (el: any, m: DmnModel) => string | null | void, key?: string) => void;

// ------------------------------------------------------------------ the view

export function FocusView({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const model = s.model!;
  const [checkOpen, setCheckOpen] = useState(false);
  if (s.showTypes) return <section class="focus" aria-label="Focus"><TypesEditor /></section>;
  const liveNode = findNode(model, s.selectedId);
  if (!liveNode) {
    return (
      <section class="focus" aria-label="Focus">
        <div class="focus-empty">
          <h1 class="title">Nothing is open</h1>
          <p class="muted">{model.drgElements.length ? 'Select a node on the Map, or open one here.' : hasChat() ? `The model has no nodes yet. Add the first one on the Map, or ask ${chatName} to build the model from a policy text.` : 'The model has no nodes yet. Add the first one on the Map.'}</p>
          {model.drgElements.length > 0 && (
            <div class="pick-list">
              {model.drgElements.map(e => <button class="pick" onClick={() => select(e.id)}><KindGlyph kind={e.kind} /><span>{e.name}</span><small>{KIND_LABEL[e.kind]}</small></button>)}
            </div>
          )}
          {!model.drgElements.length && hasChat() && <div class="row"><button class="btn outline" onClick={() => openAsk({ preset: 'build' })}><IconAssistant />Ask {chatName} to build a model</button></div>}
        </div>
      </section>
    );
  }
  const id = liveNode.id;
  // An element of an imported model is shown read only, as its own model has it: with its own names and its own types.
  const importedFrom = importedInfo(liveNode);
  if (importedFrom?.missing) {
    return (
      <section class="focus imported" aria-label="Focus">
        <div class="focus-empty"><h1 class="title">{'name' in liveNode ? liveNode.name : ''}</h1><ImportedFacts s={s} node={liveNode} /></div>
      </section>
    );
  }
  const home = importedFrom ? homeOf(model, liveNode) : null;
  const proposed = !home && s.proposal && s.proposal.changes.some(c => c.elementId === id) ? findNode(s.proposal.model, id) : undefined;
  const removedByProposal = !!s.proposal && !findNode(s.proposal.model, id);
  const viewModel = home ? home.model : proposed ? s.proposal!.model : model;
  const node = home ? home.node : proposed ?? liveNode;
  const readOnly = !!proposed || !!home;
  if (node.kind === 'textAnnotation') return <NoteFocus model={viewModel} note={node} readOnly={readOnly} proposed={!!proposed} removed={removedByProposal} narrow={narrow} />;
  /** The id of the element inside the model that is shown. */
  const localId = node.id;
  /** The id that the results of a test case use for an element of the model that is shown. */
  const resultId = (x: string) => (home && importedFrom && !x.includes('#') ? importedId(importedFrom.namespace, x) : x);
  const expr = exprOf(node);
  const scope = scopeFor(viewModel, node);
  const results = proposed ? s.proposal!.results : s.results;
  const result = node.kind === 'decision' ? results[s.caseIndex]?.evaluation?.decisions[id] : undefined;
  const elementIssues = (proposed ? s.proposal!.issues : s.issues).filter(i => i.elementId === id);
  const runIssues = (result?.issues ?? []).filter(i => !elementIssues.some(e => e.message === i.message));
  const check = node.kind === 'decision' && liveNode.kind === 'decision' ? results[s.caseIndex]?.checks[home ? liveNode.name : node.name] : undefined;
  const valueOf = makeValueOf(s, importedFrom?.importName);
  const testCase = currentCase(s);
  const caseCaption = testCase ? `Test case “${testCase.name}”` : undefined;

  const mutateNode: Mutate = (label, fn, key) => update(label, m => { const el = findNode(m, id); return el ? fn(el, m) : 'This node does not exist any more.'; }, { key });
  const mutateExpr = <E extends Expression>(label: string, fn: (e: E) => string | null | void, key?: string) => mutateNode(label, el => { const e = exprOf(el); return e ? fn(e as E) : null; }, key);

  // proposal marks for table rows: new, changed and removed rules
  let marks: Map<number, 'added' | 'changed'> | undefined;
  let removed: Map<number, TableRule[]> | undefined;
  if (proposed && expr?.kind === 'decisionTable') {
    const old = exprOf(liveNode);
    const oldTable = old?.kind === 'decisionTable' ? old : undefined;
    const text = (r: TableRule) => JSON.stringify([r.inputEntries.map(c => c.text), r.outputEntries.map(c => c.text), r.annotationEntries]);
    // rules are matched by id, or by content and place when the model has no rule ids
    const oldRules = oldTable?.rules ?? [];
    const match = matchRules(oldRules, expr.rules);
    marks = new Map();
    expr.rules.forEach((r, i) => {
      const from = match.from[i];
      if (from === undefined) marks!.set(i, 'added');
      else if (text(oldRules[from]) !== text(r)) marks!.set(i, 'changed');
    });
    removed = new Map();
    const newPlace = new Map<number, number>();
    match.from.forEach((from, i) => { if (from !== undefined) newPlace.set(from, i); });
    let waiting: TableRule[] = [];
    oldRules.forEach((r, i) => {
      const at = newPlace.get(i);
      if (at === undefined) waiting.push(r);
      else if (waiting.length) { removed!.set(at, [...(removed!.get(at) ?? []), ...waiting]); waiting = []; }
    });
    if (waiting.length) removed.set(expr.rules.length, waiting);
  }

  const typeRef = 'variable' in node ? node.variable.typeRef : undefined;
  const hasLogic = node.kind === 'decision' || node.kind === 'bkm';
  const live = expr?.kind === 'literal' && node.kind === 'decision' ? leafValues(s, scope, expr.text, importedFrom?.importName) : null;
  const reqDecisions = node.kind === 'decision' ? neighbours(viewModel, localId).reads.filter(x => x.kind === 'decision') : [];
  const analysis = expr?.kind === 'decisionTable' ? tableCheck(viewModel, localId) : null;
  const flagged = s.flagged?.elementId === id && !readOnly ? new Set(s.flagged.rules) : undefined;
  // the rules that no test case reaches get a small mark
  const untested = !readOnly && s.tests.cases.length ? rulesWithNoTest(model, s.tests, s.results, node.id) : undefined;
  const boxed = expr && expr.kind !== 'decisionTable' && expr.kind !== 'literal' ? expr : null;
  const entries = boxed && (boxed.kind === 'context' || boxesOf(boxed).length > 0) && node.kind === 'decision' && testCase ? entryValues(results[s.caseIndex]?.evaluation, id) : null;
  const errors = elementIssues.filter(i => i.severity === 'error').length;
  const showCheck = !!analysis && (analysis.status !== 'complete' || !!analysis.emptyResults?.length) && checkOpen;

  return (
    <section class={`focus${proposed ? ' proposed' : ''}${home ? ' imported' : ''}`} aria-label="Focus">
      <div class="focus-main">
        {home
          ? <ImportedBanner s={s} node={liveNode} usedBy={neighbours(model, id).usedBy} narrow={narrow} />
          : <Breadcrumb model={viewModel} node={node} narrow={narrow} />}
        {!proposed && s.comparison && <FocusComparison name={node.name} />}
        <header class="focus-head">
          <EditableTitle node={node} readOnly={readOnly} />
          <div class="pills">
            {hasLogic && expr && !readOnly && expr.kind !== 'unsupported' ? (
              <label class="pill select" title="Change how the logic is written">
                <KindGlyph kind={node.kind} /><span class="sr-only">Logic</span>
                <select aria-label="Kind of logic" value={expr.kind} onChange={e => { const kind = (e.target as HTMLSelectElement).value as BoxedKind; mutateNode(`Change the logic to ${KINDS.find(k => k.value === kind)?.label.toLowerCase()}`, (el, m) => { const old = exprOf(el); setExprOf(el, kind === 'decisionTable' && (!old || (old.kind === 'literal' && !old.text.trim())) ? newTable(m, el) : convert(old, kind)); }); }}>
                  {KINDS.map(k => <option value={k.value}>{k.label}</option>)}
                </select>
              </label>
            ) : <span class="pill"><KindGlyph kind={node.kind} />{expr ? kindLabel(expr) : KIND_LABEL[node.kind]}</span>}
            {/* the hit policy is in the corner cell of the table, as in the DMN notation */}
            {'variable' in node && (readOnly
              ? <span class="pill">{node.kind === 'inputData' ? 'Type' : 'Result type'}: {typeRef ?? 'Any'}</span>
              : <TypeSelect pill model={model} value={typeRef} label={node.kind === 'inputData' ? 'Type' : 'Result type'} onChange={v => mutateNode('Change type', el => { el.variable.typeRef = v; })} />)}
            {analysis && <CheckPill check={analysis} open={showCheck} onToggle={() => setCheckOpen(!checkOpen)} />}
            {errors > 0 && <span class="pill bad">{errors} {errors === 1 ? 'error' : 'errors'}</span>}
            {proposed && <span class="pill prop">Proposal: not in the model yet</span>}
            {home && <span class="pill prop">Imported: read only</span>}
            {removedByProposal && <span class="pill prop">The proposal removes this</span>}
          </div>
          <span class="cp-split">
            {hasChat() && <button class="btn outline sm ask-here" onClick={() => openAsk({ elementId: id })} title={`Ask ${chatName} about this (Ctrl I)`}><IconAssistant />Ask {chatName}</button>}
            {!readOnly && <CopilotButton cls="btn sm" targets={[{ place: 'node', elementId: id }, ...(expr?.kind === 'decisionTable' ? [{ place: 'table' as const, elementId: id }] : [])]} />}
          </span>
          <HelpLink section={focusHelpSection(node.kind, expr?.kind)} about={focusHelpAbout(focusHelpSection(node.kind, expr?.kind))} />
        </header>

        {analysis && showCheck && expr?.kind === 'decisionTable' && (
          <CheckPanel s={s} id={id} name={node.name} table={expr} check={analysis} readOnly={readOnly}
            onAddRule={cells => mutateExpr<DecisionTable>('Add a rule for a gap', t => { const rule = newRule(t); cells.forEach((text, c) => { if (rule.inputEntries[c]) rule.inputEntries[c].text = text; }); if (t.annotations.length) rule.annotationEntries[0] = 'Added for a gap: give it a result'; t.rules.push(rule); })} />
        )}

        {node.kind === 'bkm' && <Parameters model={model} node={node} readOnly={readOnly} mutateNode={mutateNode} />}

        {hasLogic && !expr && (
          <div class="choose">
            <p>This {KIND_LABEL[node.kind].toLowerCase()} has no logic yet. Choose how to write it.</p>
            <div class="choose-row">
              <button class="choice" disabled={readOnly} onClick={() => mutateNode('Add decision table', (el, m) => { setExprOf(el, newTable(m, el)); })}>
                <b>Decision table</b><span>Rules in rows. Good when the result depends on ranges or lists of values.</span>
              </button>
              <button class="choice" disabled={readOnly} onClick={() => mutateNode('Add expression', el => { setExprOf(el, { kind: 'literal', id: uid('expr'), text: '' }); })}>
                <b>FEEL expression</b><span>One formula. Good for calculations and for combining other decisions.</span>
              </button>
              <button class="choice" disabled={readOnly} onClick={() => mutateNode('Add context', el => { setExprOf(el, convert(undefined, 'context')); })}>
                <b>Context</b><span>Named steps, one after the other, and a result. Good for a long calculation.</span>
              </button>
            </div>
            <p class="muted small">Other kinds: {(['list', 'relation', 'invocation', 'function', 'conditional', 'filter', 'for', 'some', 'every'] as BoxedKind[]).map((k, i) => <>{i > 0 && ', '}<button class="link" disabled={readOnly} onClick={() => mutateNode('Add logic', el => { setExprOf(el, convert(undefined, k)); })}>{KINDS.find(x => x.value === k)!.label.toLowerCase()}</button></>)}.</p>
          </div>
        )}

        {expr?.kind === 'decisionTable' && (
          <DecisionTableGrid model={viewModel} elementId={localId} name={node.name} table={expr} scope={scope} issues={elementIssues} trace={result?.table} readOnly={readOnly} marks={marks} removed={removed} flagged={flagged} untested={untested} valueOf={valueOf}
            mutate={(label, fn, key) => mutateNode(label, (el, m) => {
              const t = exprOf(el) as DecisionTable | undefined;
              if (!t) return null;
              const before = t.rules.map(r => r.id);
              const out = fn(t);
              // a copy of a rule gets the source data of the rule too (the data is on the element, not on the rule)
              if (t.rules.length === before.length + 1) { const i = t.rules.findIndex((r, k) => r.id !== before[k]); if (i > 0 && label === 'Copy rule') copyRuleSources(m, el, t.rules[i - 1].id, t.rules[i].id); }
              return out;
            }, key)} />
        )}
        {expr?.kind === 'decisionTable' && result?.table && <p class="why" role="status"><b>{isStructured(result.value) ? 'Why this result?' : `Why ${lineText(result.value, 60)}?`}</b> {whyText(expr, result.table, result.value)}</p>}

        {expr?.kind === 'literal' && (
          <LiteralEditor editorKey={id + ':' + scope.map(x => x.name).join('|')} text={expr.text} scope={scope} readOnly={readOnly} valueOf={valueOf} copilot={{ elementId: id, where: 'the FEEL expression' }}
            onChange={text => update('Edit expression', m => { const e = exprOf(findNode(m, id)); if (e?.kind !== 'literal' || e.text === text) return; e.text = text; }, { key: 'expr:' + id })} />
        )}
        {boxed && boxed.kind === 'unsupported' && (
          <div class="notice"><b>This logic is a boxed {boxed.elementName} with a shape that the workbench does not know.</b> The workbench keeps it as it is in the file, but it cannot show or change it. You can write the same logic as a FEEL expression.</div>
        )}
        {boxed && boxed.kind !== 'unsupported' && (
          <>
            {hasUnsupported(boxed) && <div class="notice"><b>One part of this logic cannot be changed here.</b> It is a boxed expression with a shape that the workbench does not know. The workbench keeps it as it is in the file.</div>}
            <BoxedEditor model={viewModel} node={node} expr={boxed} scope={scope} readOnly={readOnly} valueOf={valueOf} entryValues={entries} />
            {result && node.kind === 'decision' && <div class="why" role="status"><b>Result for the selected test case:</b> <div class="why-value"><ValueInline value={result.value} title={node.name} caption={testCase ? `Test case “${testCase.name}”` : undefined} max={120} maxRows={8} /></div></div>}
          </>
        )}

        {check && !check.pass && (
          <p class="expect-fail" role="status">
            {isStructured(check.expected) || isStructured(check.actual)
              ? <>
                  <span><b>The selected test case expects another value.</b> {(() => { const d = testDifferences(check.expected, jsonOf(check.actual)); return d.length ? `${differenceText(d[0])}${d.length > 1 ? ` And ${d.length - 1} more.` : ''}` : ''; })()}</span>
                  {check.actual !== undefined && <button class="link" onClick={e => openViewer({ title: node.name, caption: testCase ? `Test case “${testCase.name}”` : undefined, json: jsonOf(check.actual), feel: feelOf(check.actual), expected: { json: check.expected, feel: feelOf(check.expected) }, returnTo: e.currentTarget as HTMLElement })}>Show what differs</button>}
                </>
              : <span><b>The selected test case expects {lineText(check.expected, 60)}.</b> The result is {check.actual === undefined ? 'missing' : lineText(check.actual, 60)}.</span>}
            {hasChat() && <button class="link" onClick={() => openAsk({ elementId: id, preset: 'why-fail' })}>Ask {chatName} why</button>}
          </p>
        )}
        <IssueList issues={[...elementIssues.filter(i => !i.cell), ...runIssues]} elementId={id} />

        {node.kind === 'bkm' && !readOnly && <FunctionCalls s={s} model={model} node={node} />}
        {/* a function of an imported model: the calls of the open model, and a trial call through the open model */}
        {home && liveNode.kind === 'bkm' && <FunctionCalls s={s} model={model} node={liveNode} />}
        {node.kind === 'decisionService' && !home && <ServicePanel model={viewModel} node={node} readOnly={readOnly} mutateNode={mutateNode} />}
        {node.kind === 'decisionService' && home && <ImportedService model={model} live={liveNode} node={node} narrow={narrow} />}
        {node.kind === 'inputData' && liveNode.kind === 'inputData' && <InputPanel s={s} model={model} node={home ? liveNode : node as typeof liveNode} />}
        {node.kind === 'knowledgeSource' && (
          <div class="form-stack">
            <div class="field"><label for="ks-uri">Location {/^https?:\/\//i.test(node.locationURI ?? '') && <a class="link small" data-ks-open href={node.locationURI} target="_blank" rel="noopener noreferrer">Open</a>}</label><input id="ks-uri" class="input" disabled={readOnly} key={id + 'uri'} defaultValue={node.locationURI ?? ''} placeholder="The web address of the document, or its name" onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); mutateNode('Edit location', el => { el.locationURI = v || undefined; }); }} /></div>
            <div class="field"><label for="ks-version">Version <span class="muted small">which version of the document the model follows</span></label><input id="ks-version" class="input" disabled={readOnly} key={id + 'version'} defaultValue={documentVersion(viewModel, node) ?? ''} placeholder="For example: consolidated text of 25 July 2023" onChange={e => { const v = (e.target as HTMLInputElement).value; mutateNode('Edit the version of the document', (el, m) => { setDocumentVersion(m, el, v); }); }} /></div>
          </div>
        )}
        {(node.kind === 'decision' || node.kind === 'bkm') && (() => {
          const own = elementSources(viewModel, node).sources;
          if (!own.length && readOnly) return null;
          return (
            <p class="sources-line" data-element-sources>
              {own.length > 0 && <><span>{own.length === 1 ? 'Source' : 'Sources'}:</span><span><SourceChips sources={own} /></span></>}
              {!readOnly && <button class="link small" data-sources-edit title="Say where this element comes from: the clause, the document, a web address and a quote" onClick={() => setState({ sourcesEdit: { elementId: id } })}>{own.length ? 'Edit the sources' : 'Add a source'}</button>}
            </p>
          );
        })()}
        {(
          <details class="details">
            <summary>Description{node.kind === 'decision' ? ' and question' : ''}</summary>
            <div class="form-stack">
              {node.kind === 'decision' && <div class="field"><label for="d-q">Question</label><input id="d-q" class="input" disabled={readOnly} defaultValue={node.question ?? ''} key={id + 'q'} placeholder="The question that this decision answers" onChange={e => { const v = (e.target as HTMLInputElement).value; mutateNode('Edit question', el => { el.question = v || undefined; }); }} /></div>}
              <div class="field"><label for="d-d">Description</label><textarea id="d-d" class="input" rows={3} disabled={readOnly} key={id + 'd'} defaultValue={node.description ?? ''} onChange={e => { const v = (e.target as HTMLTextAreaElement).value; mutateNode('Edit description', el => { el.description = v || undefined; }); }} /></div>
            </div>
          </details>
        )}
      </div>

      {live && node.kind === 'decision' && (
        <aside class="live" aria-label="Live values">
          <div class="stack-4">
            <h2>Live values</h2>
            <span class="muted">{testCase ? `Case: ${testCase.name}` : 'No test case is selected'}</span>
          </div>
          {live.rows.length > 0 && <dl class="values">{live.rows.map(r => <><dt>{r.name}</dt><dd>{r.value === undefined ? <span class="muted">no value</span> : <ValueCell value={r.value} title={r.name} caption={caseCaption} max={28} preview={false} cls="" />}</dd></>)}</dl>}
          {reqDecisions.some(d => !live.rows.some(r => r.name === d.name)) && <dl class="values sep">{reqDecisions.filter(d => !live.rows.some(r => r.name === d.name)).map(d => <><dt>{d.name}</dt><dd>{(() => { const dr = results[s.caseIndex]?.evaluation?.decisions[resultId(d.id)]; return dr ? <ValueCell json={dr.json} value={dr.value} title={d.name} caption={caseCaption} max={28} preview={false} cls="" /> : null; })()}</dd></>)}</dl>}
          {(() => {
            const calls = (results[s.caseIndex]?.evaluation?.invocations ?? []).filter(c => c.callerId === id);
            return calls.length > 0 && <dl class="values sep">{calls.slice(0, 6).map(c => <><dt><button class="link" onClick={() => openFocus(c.elementId, narrow)}>{c.elementName}(…)</button></dt><dd><ValueCell json={c.json} value={c.value} title={`${c.elementName}(…)`} caption={caseCaption} max={28} preview={false} cls="" /></dd></>)}</dl>;
          })()}
          <div class="stack-4 sep">
            <span class="cap">Result</span>
            <div class={`big-value${check && !check.pass ? ' bad' : ''}`}>{result ? <ValueInline value={result.value} title={node.name} caption={caseCaption} max={80} maxRows={4} expected={check && !check.pass ? check.expected : undefined} /> : '—'}</div>
            {check && <span class={check.pass ? 'ok-text' : 'bad-text'}>{check.pass ? 'As the test case expects.' : `The test case expects ${lineText(check.expected, 40)}.`}</span>}
          </div>
        </aside>
      )}
    </section>
  );
}

function Parameters({ model, node, readOnly, mutateNode }: { model: DmnModel; node: Extract<AnyNode, { kind: 'bkm' }>; readOnly: boolean; mutateNode: Mutate }) {
  const params = node.encapsulatedLogic?.parameters ?? [];
  const types = typeNames(model);
  return (
    <div class="params" role="group" aria-label="Parameters">
      <span class="cap">Parameters</span>
      {params.map((p, i) => (
        <span class="param" key={i + ':' + params.length}>
          <input class="param-name" aria-label={`Parameter ${i + 1} name`} disabled={readOnly} defaultValue={p.name} placeholder="name" size={Math.max(4, p.name.length)}
            onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); if (v) mutateNode('Rename parameter', el => { el.encapsulatedLogic.parameters[i].name = v; }); }} />
          <select aria-label={`Parameter ${i + 1} type`} disabled={readOnly} value={p.typeRef ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; mutateNode('Change parameter type', el => { el.encapsulatedLogic.parameters[i].typeRef = v || undefined; }); }}>
            <option value="">Any</option>{types.map(t => <option value={t}>{t}</option>)}
          </select>
          {!readOnly && <button class="x" aria-label={`Remove parameter ${p.name}`} onClick={() => mutateNode('Remove parameter', el => { el.encapsulatedLogic.parameters.splice(i, 1); })}><IconClose /></button>}
        </span>
      ))}
      {!readOnly && <button class="btn ghost sm" onClick={() => mutateNode('Add parameter', el => { el.encapsulatedLogic ??= { kind: 'function', parameters: [] }; const n = el.encapsulatedLogic.parameters.length + 1; el.encapsulatedLogic.parameters.push({ name: 'p' + n, typeRef: 'number' }); })}><IconPlus />Parameter</button>}
    </div>
  );
}

function InputPanel({ s, model, node }: { s: State; model: DmnModel; node: Extract<AnyNode, { kind: 'inputData' }> }) {
  const c = currentCase(s);
  const fields = fieldsOf(model, node.variable.typeRef);
  return (
    <div class="input-panel">
      {fields.length > 0 && (
        <div class="stack-8">
          <span class="cap">Fields of {node.variable.typeRef}</span>
          <ul class="field-list">{fields.map(f => <li><span class="mono">{f.name}</span><span class="muted">{f.typeRef ?? (f.components.length ? 'structure' : 'Any')}{f.allowedValues?.text ? ` · ${f.allowedValues.text}` : ''}</span></li>)}</ul>
          <button class="link" onClick={() => openTypes()}>Edit data types</button>
        </div>
      )}
      {c ? (
        <div class="stack-8 sep">
          <span class="cap">Value in the test case “{c.name}”</span>
          <ValueField model={model} typeRef={node.variable.typeRef} label={node.name} value={c.inputs?.[node.name]}
            onChange={v => update('Edit test input', (_m, tests) => { const tc = tests.cases[s.caseIndex]; if (tc) { tc.inputs ??= {}; tc.inputs[node.name] = v; } }, { key: `in:${s.caseIndex}:${node.name}` })} />
        </div>
      ) : <p class="muted sep">Add a test case to give this input a value.</p>}
    </div>
  );
}
export { setState };
