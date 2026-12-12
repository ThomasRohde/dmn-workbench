import { useState } from 'preact/hooks';
import { type TraceStep } from '@dmn-workbench/wizard/decision/decider';
import { firstChange } from '@dmn-workbench/wizard/decision/explore';
import { equalValues } from '@dmn-workbench/wizard/decision/replay';
import { openFocus, setState, setView, useStore } from '../store';
import { type Comparison, answerValue, reason, shown, steps } from '../explore';
import { type DmnModel, type Expression } from '../engine';
import { summary } from '../boxed';
import { elementSources, ruleSources } from '../sources';
import { SourceChips } from './SourcesDialog';
import { ReviewTests } from './TrialQuestions';

function detailOf(x: Expression | undefined, depth = 0): string {
  if (!x || depth >= 4) return summary(x);
  if (x.kind === 'conditional') return `if ${summary(x.if.expression)} then ${detailOf(x.then.expression, depth + 1)} else ${detailOf(x.else.expression, depth + 1)}`;
  if (x.kind === 'every' || x.kind === 'some' || x.kind === 'for') return summary(x.body.expression);
  if (x.kind === 'filter') return summary(x.match.expression);
  return x.kind === 'decisionTable' || (x.kind === 'literal' && !depth) ? '' : summary(x);
}

export function Explanation({ model, step, hideValue }: { model: DmnModel; step?: TraceStep; hideValue?: boolean }) {
  if (!step) return <span class="muted">Not evaluated</span>;
  const el = model.drgElements.find((e) => e.name === step.decision);
  const x = el?.kind === 'decision' && el.expression;
  const detail = x && detailOf(x);
  return <div class="exp-why">
    {!hideValue && <strong>{shown(step.value)}</strong>}
    <div>{reason(step)}</div>
    {detail && <code>{detail}</code>}
    {el && <SourceChips sources={elementSources(model, el).sources} />}
    {x && x.kind === 'decisionTable' && el && step.rules?.map((number) => {
      const row = x.rules[number - 1];
      if (!row) return null;
      return <div>
        {row.inputEntries.map((cell, i) => cell.text && cell.text !== '-' && <div>{x.inputs[i]?.expression.text} <code>{cell.text}</code></div>)}
        <SourceChips sources={ruleSources(model, el, row).sources} />
      </div>;
    })}
  </div>;
}

export function ComparisonStrip() {
  const { comparison: p } = useStore();
  if (!p) return null;
  const delta = firstChange(p.from, p.to);
  const short = delta && [delta.value, delta.after].every((v) => typeof v !== 'object' && shown(v).length < 25);
  return <div class="exp-pin" data-comparison>
    <b>Comparing</b><span>{p.name} → {p.other}</span><code>{p.field}{short && ` · ${shown(delta.value)} → ${shown(delta.after)}`}</code><span class="grow" />
    <button class="btn sm outline" onClick={() => setState({ walk: 'present' })}>Present</button>
    <button class="btn sm" onClick={() => setState({ exploreOpen: 'compare' })}>Return to Explore</button>
    <button class="btn sm ghost" onClick={() => setState({ comparison: undefined })}>Unpin</button>
  </div>;
}

export function FocusComparison({ name }: { name: string }) {
  const s = useStore(), pair = s.comparison;
  if (!pair || !s.model) return null;
  const row = steps(pair).find((d) => d.name === name);
  if (!row) return null;
  return <details class="exp-focus" open data-focus-comparison>
    <summary>{pair.name} → {pair.other} · {row.changed ? 'Changed' : 'Same step'}</summary>
    <div class="exp-columns">
      <Explanation model={s.model} step={row.before} />
      <Explanation model={s.model} step={row.after} />
    </div>
  </details>;
}

function ExpectedPair({ pair }: { pair: Comparison }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const keys = Object.keys(pair.before.result ?? {});
  const names = [pair.name, pair.other];
  const rows = () => names.map((name, i) => ({
    name, inputs: i ? pair.to : pair.from,
    expect: Object.fromEntries(keys.map((k) => [k, answerValue(values[i + k])])),
  }));
  return <details class="exp-expect">
    <summary>Make two tests</summary>
    <p>Enter what the policy requires for each case. Use JSON for a list or group. Type null for a null result.</p>
    <div class="exp-columns">
      {names.map((name, i) => <div><b>{name}</b>
        {keys.map((key) => <label>{key}<input class="input" aria-label={`Expected ${key} for case ${i + 1}`} value={values[i + key] ?? ''}
          onInput={(e) => setValues({ ...values, [i + key]: e.currentTarget.value })} /></label>)}
      </div>)}
    </div>
    <ReviewTests title="Review both tests" ready={keys.length > 0 && names.every((_, i) => keys.every((k) => values[i + k]?.trim()))} rows={rows} />
  </details>;
}

export function Results({ pair }: { pair: Comparison }) {
  const s = useStore();
  const [all, setAll] = useState(false);
  const { before, after } = pair;
  const same = equalValues(before.result, after.result);
  const ok = before.status === 'decided' && after.status === 'decided';
  const lines = steps(pair);
  const changed = lines.filter((step) => step.changed);
  const difference = firstChange(before.result, after.result);
  const input = firstChange(pair.from, pair.to);
  function pin(id?: string) {
    setState({ comparison: pair, exploreOpen: undefined });
    if (id) openFocus(id);
    else setView('map');
  }
  return <section class="exp-results" aria-label="Results">
    <div class="exp-line"><h3 data-explore-result aria-live="polite">{!ok ? 'Check the inputs' : same ? 'Same result' : 'Result changed'}</h3>
      <span class="grow" /><button class="btn outline sm" disabled={!ok} onClick={() => pin()}>Pin on Map</button>
    </div>
    <div class="exp-columns exp-scores">
      {[before, after].map((r, i) => <div>
        <span class="cap">{i ? pair.other : pair.name}</span>
        {Object.entries(r.result ?? {}).map(([name, value]) => <div class="exp-score"><span>{name}</span><strong>{shown(value)}</strong></div>)}
        {r.needs?.length && <p class="warn-text">Missing · {r.needs.map((n) => n.name).join(', ')}</p>}
        {r.problems?.map((p) => <div class="warn-text">{p}</div>)}
      </div>)}
    </div>
    {input && <details class="exp-delta">
      <summary>First input change · <b>{input.name}</b> · {shown(input.value)} → {shown(input.after)}</summary>
      <div class="exp-columns">
        <pre>{JSON.stringify(pair.from, null, 2)}</pre><pre>{JSON.stringify(pair.to, null, 2)}</pre>
      </div>
    </details>}
    {ok && difference && <p data-result-path>First difference · <b>{difference.name}</b> · {shown(difference.value)} → {shown(difference.after)}</p>}
    {ok && same && changed.length > 0 && <p>These steps changed while the result stayed the same. Check the last rule to see which conditions still held.</p>}
    {ok && <>
      <div class="exp-line">
        <h4>{changed.length} of {lines.length} steps changed</h4>
        <span class="grow" />
        <label><input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} /> All steps</label>
      </div>
      {(all ? lines : lines.filter((l) => l.changed || Object.hasOwn(after.result!, l.name))).map((l) => {
        const node = s.model!.drgElements.find((n) => n.name === l.name);
        return <div class="exp-step" data-step={l.name} data-changed={l.changed ? 'yes' : 'no'}>
          {node ? <button class="link" title="Open in Focus" onClick={() => pin(node.id)}>{l.name}</button> : <b>{l.name}</b>}
          <span class="muted small"> · {l.changed ? 'Changed' : 'Unchanged'}</span>
          <div class="exp-columns">
            <Explanation model={s.model!} step={l.before} />
            <Explanation model={s.model!} step={l.after} />
          </div>
        </div>;
      })}
      <ExpectedPair key={JSON.stringify([pair.from, pair.to, before.decision])} pair={pair} />
    </>}
  </section>;
}
