/**
 * Focus: the full-size editor for the selected decision, BKM or input.
 * Top line: what it reads and where it is used. Then the logic. Then why the result came out.
 */
import { useState } from 'preact/hooks';
import type { DecisionTable, DmnModel, Expression, Issue, TableTrace } from '../engine';
import { useStore, update, select, openFocus, openTypes, show, currentCase, currentResult, setState, type State } from '../store';
import {
  findNode, exprOf, setExprOf, neighbours, scopeFor, renameNode, newTable, typeNames, fieldsOf, uid,
  KIND_LABEL, HIT_POLICIES, type AnyNode, type ScopeName,
} from '../model-ops';
import { DecisionTableGrid } from './DecisionTableGrid';
import { LiteralEditor } from './LiteralEditor';
import { TypesEditor } from './TypesEditor';
import { ValueField } from './InputFields';
import { IconPlus, IconClose, IconWarn, KindGlyph } from './icons';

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
    const commit = (v: string) => { setEditing(false); if (v.trim() && v.trim() !== name) update('Rename', (m, tests) => renameNode(m, tests, node.id, v)); };
    return <input class="title-input" aria-label="Name" defaultValue={name} ref={el => { if (el && !(el as any)._f) { (el as any)._f = 1; el.focus(); el.select(); } }}
      onKeyDown={e => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditing(false); }} onBlur={e => commit((e.target as HTMLInputElement).value)} />;
  }
  return <h1 class="title"><button class="title-btn" disabled={readOnly} title={readOnly ? undefined : 'Rename (F2)'} onClick={() => setEditing(true)} onKeyDown={e => { if (e.key === 'F2') setEditing(true); }}>{name || 'No name'}</button></h1>;
}

function Breadcrumb({ model, node, narrow }: { model: DmnModel; node: AnyNode; narrow: boolean }) {
  if (node.kind === 'textAnnotation') return null;
  const n = neighbours(model, node.id);
  const chip = (x: AnyNode) => <button class={`crumb kind-${x.kind}`} onClick={() => openFocus(x.id, narrow)} title={`Open ${KIND_LABEL[x.kind].toLowerCase()} "${(x as any).name}"`}>{(x as any).name}</button>;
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

// ------------------------------------------------------------------ "why this result"

function phrase(entry: string): string {
  const e = entry.trim();
  let m;
  if ((m = /^>=\s*(.+)$/.exec(e))) return `is ${m[1]} or more`;
  if ((m = /^<=\s*(.+)$/.exec(e))) return `is ${m[1]} or less`;
  if ((m = /^>\s*(.+)$/.exec(e))) return `is more than ${m[1]}`;
  if ((m = /^<\s*(.+)$/.exec(e))) return `is below ${m[1]}`;
  if (/^[\[\(\]].*\.\..*[\]\)\[]$/.test(e)) return `is in ${e}`;
  if ((m = /^not\s*\((.+)\)$/.exec(e))) return `is not ${m[1]}`;
  if (/^"(?:[^"\\]|\\.)*"(\s*,\s*"(?:[^"\\]|\\.)*")+$/.test(e) || /^-?[\d.]+(\s*,\s*-?[\d.]+)+$/.test(e)) return `is one of ${e}`;
  if (/^(true|false|null|-?[\d.]+|"(?:[^"\\]|\\.)*")$/.test(e)) return `is ${e}`;
  return `matches ${e}`;
}
const shortName = (text: string, label?: string) => label || text.trim().split('.').pop() || text;

function WhyLine({ node, table, trace, value }: { node: AnyNode; table: DecisionTable; trace: TableTrace; value: unknown }) {
  const rules = trace.selectedRules.length ? trace.selectedRules : trace.matchedRules;
  let text: string;
  if (!rules.length) {
    const firstMiss = trace.cellMatches.map((cells, r) => ({ r, c: cells.findIndex(m => m !== true) })).filter(x => x.c >= 0);
    text = 'No rule matched.' + (trace.usedDefault && value !== null ? ' The default output was used.' : '') + (firstMiss.length && table.inputs.length ? ` Inputs: ${table.inputs.map((inp, i) => `${shortName(inp.expression.text, inp.label)} ${show(trace.inputValues[i], 30)}`).join(', ')}.` : '');
  } else {
    const reasons = (r: number) => table.inputs.map((inp, i) => ({ entry: table.rules[r]?.inputEntries[i]?.text ?? '-', inp, i })).filter(x => x.entry.trim() && x.entry.trim() !== '-')
      .map(x => `${shortName(x.inp.expression.text, x.inp.label)} ${show(trace.inputValues[x.i], 30)} ${phrase(x.entry)}`);
    if (rules.length === 1) {
      const rs = reasons(rules[0]);
      const sentence = rs.length ? rs.join(' and ') + '.' : 'It accepts every input.';
      text = `Rule ${rules[0] + 1} matched. ${sentence[0].toUpperCase()}${sentence.slice(1)}`;
    } else {
      text = `Rules ${rules.slice(0, -1).map(r => r + 1).join(', ')} and ${rules[rules.length - 1] + 1} matched (hit policy ${HIT_POLICIES.find(h => h.value === table.hitPolicy)?.label ?? table.hitPolicy}).`;
    }
  }
  return <p class="why" role="status"><b>Why {show(value, 60)}?</b> {text}</p>;
}

// ------------------------------------------------------------------ live values next to an expression

function leafValues(s: State, scope: ScopeName[], text: string) {
  const c = currentCase(s), r = currentResult(s);
  const lookup = (path: string[]): unknown => {
    let v: any = c?.inputs?.[path[0]];
    if (v === undefined) { const d = Object.values(r?.evaluation?.decisions ?? {}).find(x => x.name === path[0]); v = d?.value; }
    for (const p of path.slice(1)) v = v && typeof v === 'object' ? v[p] : undefined;
    return v;
  };
  const leaves = scope.filter(x => x.path && !scope.some(y => y.name.startsWith(x.name + '.')));
  const used = leaves.filter(x => text.includes(x.name));
  return { rows: (used.length ? used : leaves).slice(0, 14).map(x => ({ name: x.name, value: lookup(x.path!) })), lookup };
}
function makeValueOf(s: State) {
  const c = currentCase(s), r = currentResult(s);
  return (path: string[]): string | undefined => {
    let v: any = c?.inputs?.[path[0]];
    if (v === undefined) v = Object.values(r?.evaluation?.decisions ?? {}).find(x => x.name === path[0])?.value;
    for (const p of path.slice(1)) v = v && typeof v === 'object' ? v[p] : undefined;
    return v === undefined || (v && typeof v === 'object') ? undefined : show(v, 24);
  };
}

function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul class="issues" role="status">
      {issues.slice(0, 6).map(i => <li class={i.severity}><IconWarn /><span>{i.message}</span></li>)}
      {issues.length > 6 && <li class="muted">and {issues.length - 6} more</li>}
    </ul>
  );
}

// ------------------------------------------------------------------ the view

export function FocusView({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const model = s.model!;
  if (s.showTypes) return <section class="focus" aria-label="Focus"><TypesEditor /></section>;
  const liveNode = findNode(model, s.selectedId);
  if (!liveNode) {
    return (
      <section class="focus" aria-label="Focus">
        <div class="focus-empty">
          <h1 class="title">Nothing is open</h1>
          <p class="muted">Select a node on the Map, or open one here.</p>
          <div class="pick-list">
            {model.drgElements.map(e => <button class="pick" onClick={() => select(e.id)}><KindGlyph kind={e.kind} /><span>{e.name}</span><small>{KIND_LABEL[e.kind]}</small></button>)}
            {!model.drgElements.length && <span class="muted">The model has no nodes yet. Add one on the Map.</span>}
          </div>
        </div>
      </section>
    );
  }
  const id = liveNode.id;
  const proposed = s.proposal && s.proposal.changes.some(c => c.elementId === id) ? findNode(s.proposal.model, id) : undefined;
  const viewModel = proposed ? s.proposal!.model : model;
  const node = proposed ?? liveNode;
  const readOnly = !!proposed;
  const expr = exprOf(node);
  const scope = scopeFor(viewModel, node);
  const results = proposed ? s.proposal!.results : s.results;
  const result = node.kind === 'decision' ? results[s.caseIndex]?.evaluation?.decisions[id] : undefined;
  const elementIssues = (proposed ? s.proposal!.issues : s.issues).filter(i => i.elementId === id);
  const runIssues = (result?.issues ?? []).filter(i => !elementIssues.some(e => e.message === i.message));
  const check = node.kind === 'decision' ? results[s.caseIndex]?.checks[node.name] : undefined;
  const valueOf = makeValueOf(s);

  const mutateNode = (label: string, fn: (el: any, m: DmnModel) => string | null | void, key?: string) => update(label, m => { const el = findNode(m, id); return el ? fn(el, m) : 'This node does not exist any more.'; }, { key });
  const mutateExpr = <E extends Expression>(label: string, fn: (e: E) => string | null | void, key?: string) => mutateNode(label, el => { const e = exprOf(el); return e ? fn(e as E) : null; }, key);

  // proposal marks for table rows
  let marks: Map<number, 'added' | 'changed'> | undefined;
  if (proposed && expr?.kind === 'decisionTable') {
    const old = exprOf(liveNode);
    const oldRules = new Map((old?.kind === 'decisionTable' ? old.rules : []).map(r => [r.id, JSON.stringify([r.inputEntries.map(c => c.text), r.outputEntries.map(c => c.text), r.annotationEntries])]));
    marks = new Map();
    expr.rules.forEach((r, i) => {
      const before = oldRules.get(r.id);
      if (before === undefined) marks!.set(i, 'added');
      else if (before !== JSON.stringify([r.inputEntries.map(c => c.text), r.outputEntries.map(c => c.text), r.annotationEntries])) marks!.set(i, 'changed');
    });
  }

  const typeRef = 'variable' in node ? node.variable.typeRef : undefined;
  const hasLogic = node.kind === 'decision' || node.kind === 'bkm';
  const live = expr?.kind === 'literal' && node.kind === 'decision' ? leafValues(s, scope, expr.text) : null;
  const reqDecisions = node.kind === 'decision' ? neighbours(viewModel, id).reads.filter(x => x.kind === 'decision') : [];

  return (
    <section class={`focus${readOnly ? ' proposed' : ''}`} aria-label="Focus">
      <div class="focus-main">
        <Breadcrumb model={viewModel} node={node} narrow={narrow} />
        <header class="focus-head">
          <EditableTitle node={node} readOnly={readOnly} />
          <div class="pills">
            <span class="pill"><KindGlyph kind={node.kind} />{expr?.kind === 'decisionTable' ? 'Decision table' : expr?.kind === 'literal' ? 'FEEL expression' : KIND_LABEL[node.kind]}</span>
            {expr?.kind === 'decisionTable' && (
              <label class="pill select" title={HIT_POLICIES.find(h => h.value === expr.hitPolicy)?.hint}>
                <span>Hit policy</span>
                <select aria-label="Hit policy" disabled={readOnly} value={expr.hitPolicy} onChange={e => { const v = (e.target as HTMLSelectElement).value as DecisionTable['hitPolicy']; mutateExpr<DecisionTable>('Change hit policy', t => { t.hitPolicy = v; if (v !== 'COLLECT') t.aggregation = undefined; }); }}>
                  {HIT_POLICIES.map(h => <option value={h.value}>{h.label}</option>)}
                </select>
              </label>
            )}
            {expr?.kind === 'decisionTable' && expr.hitPolicy === 'COLLECT' && (
              <label class="pill select">
                <span>Collect as</span>
                <select aria-label="Aggregation" disabled={readOnly} value={expr.aggregation ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; mutateExpr<DecisionTable>('Change aggregation', t => { t.aggregation = (v || undefined) as any; }); }}>
                  <option value="">List</option><option value="SUM">Sum</option><option value="COUNT">Count</option><option value="MIN">Minimum</option><option value="MAX">Maximum</option>
                </select>
              </label>
            )}
            {'variable' in node && (readOnly
              ? <span class="pill">{node.kind === 'inputData' ? 'Type' : 'Result type'}: {typeRef ?? 'Any'}</span>
              : <TypeSelect pill model={model} value={typeRef} label={node.kind === 'inputData' ? 'Type' : 'Result type'} onChange={v => mutateNode('Change type', el => { el.variable.typeRef = v; })} />)}
            {elementIssues.some(i => i.severity === 'error') && <span class="pill bad">{elementIssues.filter(i => i.severity === 'error').length} {elementIssues.filter(i => i.severity === 'error').length === 1 ? 'error' : 'errors'}</span>}
            {readOnly && <span class="pill prop">Proposal: not in the model yet</span>}
          </div>
        </header>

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
            </div>
          </div>
        )}

        {expr?.kind === 'decisionTable' && (
          <DecisionTableGrid model={viewModel} elementId={id} table={expr} scope={scope} issues={elementIssues} trace={result?.table} readOnly={readOnly} marks={marks} valueOf={valueOf}
            mutate={(label, fn, key) => mutateExpr<DecisionTable>(label, fn, key)} />
        )}
        {expr?.kind === 'decisionTable' && result?.table && <WhyLine node={node} table={expr} trace={result.table} value={result.value} />}

        {expr?.kind === 'literal' && (
          <LiteralEditor editorKey={id + ':' + scope.map(x => x.name).join('|')} text={expr.text} scope={scope} readOnly={readOnly} valueOf={valueOf}
            onChange={text => update('Edit expression', m => { const e = exprOf(findNode(m, id)); if (e?.kind !== 'literal' || e.text === text) return; e.text = text; }, { key: 'expr:' + id })} />
        )}
        {expr && expr.kind !== 'decisionTable' && expr.kind !== 'literal' && (
          <div class="notice"><b>This logic is a boxed {expr.kind === 'unsupported' ? expr.elementName : expr.kind}.</b> The workbench keeps it as it is and the engine evaluates it, but this version cannot edit it yet.</div>
        )}

        {check && !check.pass && <p class="expect-fail" role="status"><b>The selected test case expects {show(check.expected, 60)}.</b> The result is {check.actual === undefined ? 'missing' : show(check.actual, 60)}.</p>}
        <IssueList issues={[...elementIssues.filter(i => !i.cell), ...runIssues]} />

        {node.kind === 'inputData' && <InputPanel s={s} model={model} node={node} />}
        {node.kind === 'knowledgeSource' && (
          <div class="form-stack">
            <div class="field"><label for="ks-uri">Location</label><input id="ks-uri" class="input" defaultValue={node.locationURI ?? ''} placeholder="A link or a document name" onChange={e => { const v = (e.target as HTMLInputElement).value; mutateNode('Edit location', el => { el.locationURI = v || undefined; }); }} /></div>
          </div>
        )}
        {node.kind !== 'textAnnotation' && (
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
            <span class="muted">{currentCase(s) ? `Case: ${currentCase(s)!.name}` : 'No test case is selected'}</span>
          </div>
          {live.rows.length > 0 && <dl class="values">{live.rows.map(r => <><dt>{r.name}</dt><dd>{r.value === undefined ? <span class="muted">no value</span> : show(r.value, 28)}</dd></>)}</dl>}
          {reqDecisions.some(d => !live.rows.some(r => r.name === d.name)) && <dl class="values sep">{reqDecisions.filter(d => !live.rows.some(r => r.name === d.name)).map(d => <><dt>{d.name}</dt><dd>{show(results[s.caseIndex]?.evaluation?.decisions[d.id]?.value, 28)}</dd></>)}</dl>}
          <div class="stack-4 sep">
            <span class="cap">Result</span>
            <span class={`big-value${check && !check.pass ? ' bad' : ''}`}>{result ? show(result.value, 80) : '—'}</span>
            {check && <span class={check.pass ? 'ok-text' : 'bad-text'}>{check.pass ? 'As the test case expects.' : `The test case expects ${show(check.expected, 40)}.`}</span>}
          </div>
        </aside>
      )}
    </section>
  );
}

function Parameters({ model, node, readOnly, mutateNode }: { model: DmnModel; node: Extract<AnyNode, { kind: 'bkm' }>; readOnly: boolean; mutateNode: (label: string, fn: (el: any, m: DmnModel) => string | null | void, key?: string) => void }) {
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
