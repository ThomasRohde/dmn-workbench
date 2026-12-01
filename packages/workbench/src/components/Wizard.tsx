/**
 * Wizard (basic): one step for each input data node, fields from the data types, and a result page
 * from the engine. The YAML sidecar and the HTML compiler are a later build step.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import * as engine from '../engine';
import type { EvaluationResult } from '../engine';
import { useStore, update, show, blankValue, currentCase, setState, toast } from '../store';
import { decisionsOf, inputsOf, neighbours, exprOf } from '../model-ops';
import { ValueField } from './InputFields';

export function Wizard() {
  const s = useStore();
  const model = s.model!;
  const inputs = useMemo(() => inputsOf(model), [model]);
  const finals = useMemo(() => decisionsOf(model).filter(d => !neighbours(model, d.id).usedBy.some(u => u.kind === 'decision')), [model]);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, unknown>>({});
  // start from the selected test case, so that the form is not empty
  useEffect(() => {
    const c = currentCase(s);
    setValues(Object.fromEntries(inputs.map(i => [i.name, structuredClone(c?.inputs?.[i.name]) ?? blankValue(model, i.variable.typeRef)])));
    setStep(0);
  }, [s.filePath]);

  const result = useMemo<EvaluationResult | null>(() => {
    try { return engine.createEngine(model).evaluate(values); } catch { return null; }
  }, [model, values]);

  if (!inputs.length || !finals.length) {
    return <section class="wizard" aria-label="Wizard"><div class="wizard-card"><div class="wizard-body"><h1>No wizard yet</h1><p class="muted">A wizard needs input data and a decision. Add them on the Map.</p></div></div></section>;
  }
  const last = step >= inputs.length;
  const input = inputs[Math.min(step, inputs.length - 1)];
  const total = inputs.length + 1;

  return (
    <section class="wizard" aria-label="Wizard">
      <span class="muted small">Preview. Each input data node is a step. The fields come from the data types. The result comes from the engine.</span>
      <div class="wizard-card">
        <div class="wizard-progress" role="img" aria-label={`Step ${Math.min(step, inputs.length) + 1} of ${total}`}>
          {Array.from({ length: total }, (_, i) => <span class={i <= step ? 'on' : ''} />)}
        </div>
        {!last ? (
          <form class="wizard-body" onSubmit={e => { e.preventDefault(); setStep(step + 1); }}>
            <div class="stack-4">
              <span class="cap">{model.name} · Step {step + 1} of {total}</span>
              <h1>{input.name}</h1>
              {input.description && <p class="muted">{input.description}</p>}
            </div>
            <ValueField key={input.id} model={model} typeRef={input.variable.typeRef} label={input.name} large value={values[input.name]} onChange={v => setValues({ ...values, [input.name]: v })} />
            <div class="wizard-nav">
              <button type="button" class="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
              <button type="submit" class="btn primary">{step === inputs.length - 1 ? 'Show result' : 'Next'}</button>
            </div>
          </form>
        ) : (
          <div class="wizard-body">
            <div class="stack-4"><span class="cap">{model.name} · Result</span><h1>Result</h1></div>
            {finals.map(d => {
              const r = result?.decisions[d.id];
              const e = exprOf(d);
              return (
                <div class="wizard-result" key={d.id}>
                  <span class="cap">{d.name}</span>
                  <span class="big-value">{r ? show(r.value, 80) : '—'}</span>
                  {r?.table && e?.kind === 'decisionTable' && <span class="muted">{r.table.selectedRules.length ? `Rule ${r.table.selectedRules.map(i => i + 1).join(', ')} of "${d.name}" matched.` : 'No rule matched.'}</span>}
                  {r?.issues.map(i => <span class="bad-text">{i.message}</span>)}
                </div>
              );
            })}
            <dl class="values sep">
              {decisionsOf(model).filter(d => !finals.includes(d)).map(d => <><dt>{d.name}</dt><dd>{show(result?.decisions[d.id]?.value, 40)}</dd></>)}
            </dl>
            <div class="wizard-nav">
              <button class="btn" onClick={() => setStep(inputs.length - 1)}>Back</button>
              <button class="btn" onClick={() => {
                const expect = Object.fromEntries(finals.map(d => [d.name, result?.decisions[d.id]?.json ?? null]));
                update('Save wizard run as test case', (_m, tests) => { tests.cases.push({ name: `Wizard run ${tests.cases.length + 1}`, inputs: structuredClone(values) as Record<string, any>, expect }); });
                setState({ caseIndex: s.tests.cases.length, railOpen: true });
                toast('The run is now a test case.');
              }}>Save as test case</button>
              <button class="btn primary" onClick={() => setStep(0)}>Start again</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
