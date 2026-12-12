/** Walk through one real run, or the two runs that the author pinned in Explore. */
import { useMemo, useState } from 'preact/hooks';
import { createDecider, type DecisionOutcome, type TraceStep } from '@dmn-workbench/wizard/decision/decider';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { modelSource, steps } from '../explore';
import { openFocus, serviceChoice, useStore } from '../store';
import { ValueView } from './ValueView';
import { Explanation } from './Comparison';
import { closeWalk, Walk } from './Walk';

function Outcome({ result }: { result: DecisionOutcome }) {
  return <>
    {result.result && <ValueView json={result.result} />}
    {result.needs?.length && <p class="warn-text">Missing · {result.needs.map((n) => n.name).join(', ')}</p>}
    {result.problems?.map((message) => <p class="warn-text">{message}</p>)}
  </>;
}

function Evidence({ result, item }: { result: DecisionOutcome; item?: TraceStep }) {
  const { model } = useStore();
  if (!item) return <p>This run did not use this decision.</p>;
  const calls = result.trace?.calls.filter((c) => c.calledBy === item.decision) ?? [];
  return <>
    <ValueView json={item.value} />
    <Explanation model={model!} step={item} hideValue />
    {item.problems?.map((p) => <p class="warn-text">{p}</p>)}
    {calls.length > 0 && <details><summary>Function calls ({calls.length})</summary>
      {calls.map((call) => <div><h4>{call.function}</h4>
        <ValueView json={call.arguments} /><ValueView json={call.result} /></div>)}
    </details>}
  </>;
}

export function PresentCase() {
  const s = useStore(), model = s.model!;
  const [step, setStep] = useState(0);
  const [compare, setCompare] = useState(!!s.comparison);
  const pair = compare ? s.comparison : undefined;
  const [index, setIndex] = useState(s.caseIndex);
  const c = s.tests.cases[index];
  const made = useMemo(() => {
    try { return createDecider(modelSource(model)); }
    catch (e) { return { problems: [(e as Error).message] }; }
  }, [model, s.importsRev]);
  const decider = made.decider;
  const choices = [...decider?.decisions.map((d) => d.name) ?? [], ...decider?.otherDecisions ?? []];
  const chosen = serviceChoice(s).file?.service;
  const [decision, setDecision] = useState(chosen && choices.includes(chosen) ? chosen :
    choices.find((d) => decider?.info(d)?.results.some((r) => r.name === Object.keys(c?.expect ?? {}).at(-1))) ?? choices[0]);
  const [clock] = useState(() => typeof s.tests.extra?.now === 'string' ? s.tests.extra.now : new Date().toISOString());
  const name = pair?.before.decision ?? decision;
  const before = useMemo(() => pair?.before ?? (c && decider && name
    ? decideCase(decider, name, c.inputs, { now: clock, explain: 'full', allowMissing: true }) : undefined), [pair, c, decider, name, clock]);
  const trace = pair ? steps(pair) : (before?.trace?.decisions ?? []).map((item) => ({
    name: item.decision, before: item, after: undefined, changed: false,
  }));
  const current = trace[step - 2];
  const element = current && model.drgElements.find((e) => e.kind === 'decision' && e.name === current.name);
  const runs = before ? [{ name: pair?.name ?? c?.name, inputs: pair?.from ?? c?.inputs, result: before, item: current?.before },
    ...pair ? [{ name: pair.other, inputs: pair.to, result: pair.after, item: current?.after }] : []] : [];
  const count = before ? trace.length + 3 : 1;
  return <Walk title="Present a case" caption={step ? name : model.name} step={step} count={count} change={setStep}
    actions={element && <button class="btn sm outline" onClick={() => { closeWalk(); openFocus(element.id); }}>Open in Focus</button>}
    next={step === 0 ? 'Start' : step === count - 2 ? 'Show the result' : 'Next decision'}>
    {!step ? <>
      <h3>Walk through a decision</h3>
      <p>Show the inputs, the decisions in order and the named results. Check that the audience may see the case values, rules and sources before you start. Use the arrow keys to move between steps.</p>
      {s.comparison && <label class="check"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.currentTarget.checked)} />
        Use the pinned comparison · {s.comparison.name} and {s.comparison.other}</label>}
      {!pair && <div class="walk-pair">
        <label>Test case<select class="input" value={index} onChange={(e) => setIndex(Number(e.currentTarget.value))}>
          {s.tests.cases.map((row, i) => <option value={i}>{row.name}</option>)}
        </select></label>
        <label>Decision or service<select class="input" value={decision} onChange={(e) => setDecision(e.currentTarget.value)}>
          {choices.map((d) => <option>{d}</option>)}
        </select></label>
      </div>}
      {!before ? <p role="alert">{!c ? 'Add a case or pin a comparison in Explore first.' : made.problems?.join(' ') || 'Choose a decision that can run.'}</p>
        : <p class="muted">{trace.length} decision steps · {pair?.now ?? clock} · {pair ? 'Two runs from Explore' : 'Missing inputs are read as null, as in the tests.'}</p>}
    </> : <>
      <h3>{step === 1 ? 'The facts' : current?.name ?? 'The result'}</h3>
      {pair && <p class="muted">{pair.field}{current && (current.changed ? ' · This step changed' : ' · Same value and rules')}</p>}
      <div class={pair ? 'walk-pair' : ''}>
        {runs.map((run) => <div class="walk-result">
          <h4>{run.name}</h4>
          {step === 1 ? <ValueView json={run.inputs} /> : current
            ? <Evidence result={run.result} item={run.item} /> : <Outcome result={run.result} />}
        </div>)}
      </div>
    </>}
  </Walk>;
}
