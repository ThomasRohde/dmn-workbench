import { useMemo, useState } from 'preact/hooks';
import { equalValues } from '@dmn-workbench/wizard/decision/replay';
import { clauses, impact, type Clause } from './clauses';
import { openFocus, selectCase, setState, useStore, serviceChoice } from '../store';
import { SourceChips } from '../components/SourcesDialog';
import { ReviewTests } from '../components/TrialQuestions';
import { answerValue, shown } from '../explore';
import { type TestCase } from '../tests-file';

function Interpretation({ source, wording, index }: { source: Clause; wording: string; index: number }) {
  const s = useStore();
  const c = s.tests.cases[index], run = s.results[index];
  const changed = s.proposal?.tests.cases.findIndex((r) => r.name === c.name && equalValues(r.inputs, c.inputs)) ?? -1;
  const [name, setName] = useState(Object.keys(c.expect)[0] ?? source.references[0].name);
  const [next, setNext] = useState('');
  const [note, setNote] = useState('');
  const values = run?.evaluation?.values ?? {};
  const decisions = s.model!.drgElements.filter((e) => e.kind === 'decision' && Object.hasOwn(values, e.name));
  const result = decisions.find((e) => e.name === name) ?? decisions[0];
  const proposed = changed >= 0 && result && s.proposal?.tests.extra?.now === s.tests.extra?.now
    ? s.proposal?.results[changed]?.evaluation?.decisions[result.id] : undefined;
  const draft = (): TestCase[] => [{
    name: `${source.source.clause} · ${c.name} · revised reading`,
    description: [source.source.document, wording.trim(), note.trim()].filter(Boolean).join('\n'),
    inputs: c.inputs, expect: { [result.name]: answerValue(next) },
  }];
  return <section class="exp-question">
    <div class="exp-line">
      <h3>{c.name}</h3>
      <button class="btn outline sm" onClick={() => { selectCase(index); setState({ policyOpen: undefined, exploreOpen: 'compare' }); }}>Explore this case</button>
    </div>
    <details><summary>Inputs</summary><pre>{JSON.stringify(c.inputs, null, 2)}</pre></details>
    {!result && <p>This case has no decision result. Check its inputs in Tests.</p>}
    {result && <>
      <label>Result to check<select class="input" value={result.name} onChange={(e) => { setName(e.currentTarget.value); setNext(''); }}>
        {decisions.map((d) => <option>{d.name}</option>)}
      </select></label>
      <div class="exp-columns">
        <div>
          <b>Current reading</b>
          <p>Model · {shown(run.evaluation?.decisions[result.id]?.json)}</p>
          {Object.hasOwn(c.expect, result.name) && <p>Test · {shown(c.expect[result.name])}</p>}
          {proposed && <p>Waiting proposal · {shown(proposed.json)}</p>}
        </div>
        <div>
          <label>Expected under the revised wording<input class="input" value={next} onInput={(e) => setNext(e.currentTarget.value)} /></label>
          <label>Your interpretation<textarea rows={2} class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} /></label>
        </div>
      </div>
      <p>The revised paragraph and your note go into the new test description. The rules and the old expectation stay as they are. Different expectations for the same facts can give a failing test.</p>
      <ReviewTests title="Review a test for this reading" ready={!!next.trim() && !!wording.trim()} rows={draft} />
    </>}
  </section>;
}

function Details({ clause }: { clause: Clause }) {
  const s = useStore();
  const report = useMemo(() => impact(s.model!, s.tests, s.results, clause), [s.model, s.tests, s.results, clause]);
  const [wording, setWording] = useState('');
  const [index, setIndex] = useState(report.examples.find((e) => e.matches.length)?.i ?? report.examples[0]?.i);
  const visit = (id: string, rule?: number) => {
    setState({ policyOpen: undefined });
    openFocus(id);
    if (rule) setState({ flagged: { elementId: id, rules: [rule - 1], label: clause.source.clause } });
  };
  return <>
    <div class="exp-columns">
      <div><h4>Recorded source</h4>
        <SourceChips sources={[clause.source]} />
        {clause.quotes.length ? clause.quotes.map((q) => <p>{q}</p>) : <p>No quote is stored. Read the source before deciding what changed.</p>}
      </div>
      <label>Revised paragraph<textarea rows={4} class="input" value={wording} onInput={(e) => setWording(e.currentTarget.value)} /></label>
    </div>
    <p>These are exact references in the open model and the decisions that depend on them. You decide whether the wording changes a rule.</p>
    <div class="policy-impact" data-impact>
      <section><h4>Direct references ({clause.references.length})</h4>
        {clause.references.map((p) => <div><button class="link" onClick={() => visit(p.id, p.rule)}>{p.name}{p.rule ? ` · rule ${p.rule}` : ''}</button>
          {p.note && <p>{p.note}</p>}</div>)}
      </section>
      <section><h4>Dependent decisions and functions</h4>
        {report.downstream.length ? report.downstream.map((e) => <button class="link" onClick={() => visit(e.id)}>{e.name}</button>) : 'None'}
        <h4>Decision services</h4>
        {report.services.length ? report.services.map((e) => <button class="link" onClick={() => visit(e.id)}>{e.name}{e.name === serviceChoice(s).file?.service ? ' · selected for export' : ''}</button>) : 'None'}
      </section>
      <section><h4>Assumptions to check</h4>
        {report.assumptions.length ? report.assumptions.map((a) => <p><b>{a.element}{a.rule ? ` · rule ${a.rule}` : ''}</b> · {a.note}</p>) : 'None recorded'}
      </section>
    </div>
    <h3>Cases to check ({report.examples.length})</h3>
    <p>“Reached” means a test used the element or matched the rule. Other cases only check a related result. Select an example to try a reading.</p>
    <div class="policy-list">
      {report.examples.map((e) => <button class="policy-case" aria-pressed={e.i === index} onClick={() => setIndex(e.i)}>
        <b>{e.name}</b>
        <span>{e.matches.length ? 'Reached · ' + e.matches.map((p) => p.name + (p.rule ? ' rule ' + p.rule : '')).join(', ') : 'Related · ' + e.expected.join(', ')}</span>
      </button>)}
    </div>
    {index !== undefined && <Interpretation key={index} index={index} source={clause} wording={wording} />}
  </>;
}

export function FollowClause() {
  const s = useStore();
  const options = useMemo(() => clauses(s.model!), [s.model]);
  const [key, setKey] = useState(options[0]?.key);
  const clause = options.find((c) => c.key === key);
  return <section class="policy-section" data-clause-impact>
    <h3>Follow a revised clause</h3>
    {!clause ? <p>This model has no clause references. In Focus, give a decision a source or add a source to a rule.</p> : <>
      <label>Document and clause<select class="input" value={key} onChange={(e) => setKey(e.currentTarget.value)}>
        {options.map((c) => <option value={c.key}>{c.source.document ?? 'No document'} · {c.source.clause}</option>)}
      </select></label>
      <Details key={clause.key} clause={clause} />
    </>}
  </section>;
}
