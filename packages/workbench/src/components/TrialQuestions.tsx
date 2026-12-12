/** Independent answers to a test challenge, and a replay of a record that the user supplies. */
import { useState } from 'preact/hooks';
import { challenge, type Trial } from '@dmn-workbench/wizard/decision/challenge';
import { type DecisionModelSource, type DecisionOutcome } from '@dmn-workbench/wizard/decision/decider';
import { equalValues } from '@dmn-workbench/wizard/decision/replay';
import { firstChange } from '@dmn-workbench/wizard/decision/explore';
import { useStore, reviewLocalChange, savedModelText } from '../store';
import { moreTests, shown, answerValue, replayCase, reason } from '../explore';
import { chatHost } from '../chat-name';
import type { TestCase } from '../tests-file';

export function ReviewTests({ title, rows, ready }: { title: string; rows: () => TestCase[]; ready: boolean }) {
  const s = useStore();
  const [error, setError] = useState('');
  function review() {
    try {
      const cases = rows();
      reviewLocalChange({ title, description: 'Check the inputs and the expected values before you accept the tests.', tests: moreTests(s.tests, cases) });
    } catch (e) { setError((e as Error).message); }
  }
  if (s.proposal || s.testsError || chatHost.readOnlyCompanions) return <p class="muted small">{s.proposal ? 'Review the waiting proposal first.' : s.testsError ? 'Fix the test file before adding tests.' : 'Tests are read-only here.'}</p>;
  return <div><button class="btn primary" disabled={!ready} onClick={review}>{title}</button>{error && <p role="alert" class="bad-text">{error}</p>}</div>;
}

function Question({ trial }: { trial: Trial }) {
  const q = trial.question!;
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<{ value: unknown }>();
  const [error, setError] = useState('');
  function reveal() {
    try { setAnswer({ value: answerValue(text) }); setError(''); }
    catch (e) { setError((e as Error).message); }
  }
  return <article class="exp-question" data-question>
    <div class="cap">{q.caseName} · {q.field} = {trial.limit}</div>
    <h3>What should {q.result} be?</h3>
    <pre>{JSON.stringify(q.inputs, null, 2)}</pre>
    <div class="exp-line">
      <label>Your expectation<input class="input" placeholder="Type an answer" value={text} onInput={(e) => { setText(e.currentTarget.value); setAnswer(undefined); }} /></label>
      <button class="btn outline" disabled={!text.trim()} onClick={reveal}>Show both answers</button>
    </div>
    {error && <p class="bad-text" role="alert">{error}</p>}
    {answer && <div data-revealed>
      <p>{trial.decision}{trial.rule && ` · rule ${trial.rule}`} · <code>{trial.before}</code> gives <b>{shown(q.original)}</b>. <code>{trial.after}</code> gives <b>{shown(q.alternative)}</b>.</p>
      <p>{equalValues(answer.value, q.original) ? 'Your answer agrees with the current model.' : 'Your answer differs from the current model. The new test may fail.'}</p>
      <ReviewTests title="Review this test" ready rows={() => [{ name: `${q.result} when ${q.field} is ${trial.limit}`, inputs: q.inputs, expect: { [q.result]: answer.value } }]} />
    </div>}
  </article>;
}

export function Challenge({ source, now }: { source: DecisionModelSource; now: string }) {
  const s = useStore();
  const [result, setResult] = useState<ReturnType<typeof challenge>>();
  const [error, setError] = useState('');
  function run() {
    try { setResult(challenge(source, s.tests.cases, now, source.decisions)); setError(''); }
    catch (e) { setResult(undefined); setError((e as Error).message); }
  }
  return <div class="exp-page">
    <h3>Would a different limit pass every test?</h3>
    <p>Try one change at a time in a copy. Include or exclude the number at a limit. A question appears only when the tests still pass and a case gives a different result.</p>
    <button class="btn primary" disabled={!s.tests.cases.length} onClick={run}>Check number limits</button>
    {!s.tests.cases.length && <p>Add tests with expected values first.</p>}
    {error && <p class="bad-text" role="alert">{error}</p>}
    {result && <>
      <p role="status"><b>{result.questions} questions</b> · {result.trials.length} changes tried · {result.trials.filter((t) => t.status === 'caught').length} caught · {result.omitted} omitted · {result.skipped} tests skipped</p>
      {result.trials.filter((t) => t.question).map((t, i) => <Question key={i} trial={t} />)}
      <details><summary>Other changes and limits of this check</summary>
        <p>Up to 32 changes in this model and 100 examples for each change. An inconclusive check can still matter. The imported models stay the same.</p>
        {result.trials.filter((t) => !t.question).map((t) => <p><b>{t.decision}</b> · {t.before} → {t.after}<br />{t.caughtBy ? `Caught by ${t.caughtBy.join(', ')}` : t.reason ?? `No example found in ${t.tried} trials. ${t.errors} could not run.`}</p>)}
      </details>
    </>}
  </div>;
}

function Outcome({ answer }: { answer: DecisionOutcome }) {
  return <div><pre>{JSON.stringify(answer.result ?? answer.needs ?? answer.status, null, 2)}</pre>
    {answer.problems?.map((message) => <p>{message}</p>)}
    {answer.trace && <details><summary>How the model decided</summary>
      {answer.trace.decisions.map((d) => <p><b>{d.decision}</b> · {shown(d.value)}<br />{reason(d)}</p>)}
    </details>}
  </div>;
}

export function Replay() {
  const s = useStore();
  const [text, setText] = useState('');
  const [original, setOriginal] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof replayCase>>>();
  async function run() {
    setBusy(true); setError(''); setResult(undefined);
    try { setResult(await replayCase(text, s.filePath ?? '', s.model!, savedModelText(), original)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const part = (title: string, r: NonNullable<typeof result>['current']) => <div>
    <h3>{title}</h3>
    <p>{r.same ? 'Same answer' : 'Different answer'} · {r.differences.length || r.answer.status !== 'decided' ? 'Unverified' : 'Model, imports, engine and clock match'}</p>
    {r.differences.map((d) => <p class="warn-text">{d}</p>)}
    <Outcome answer={r.answer} />
  </div>;
  const change = result && firstChange(result.record.result, result.current.answer.result);
  const step = result?.old && result.current.answer.trace?.decisions.find((d) => !equalValues(d.value, result.old?.answer.trace?.decisions.find((a) => a.decision === d.decision)?.value));
  return <div class="exp-page">
    <h3>Reopen a decision</h3>
    <p>Paste a decision record or a wizard Submit message. The values stay in this window. A record with redacted inputs cannot run.</p>
    <label>Record (JSON)<textarea disabled={busy} class="input mono" rows={4} value={text} onInput={(e) => { setText(e.currentTarget.value); setResult(undefined); }} /></label>
    <div class="exp-line">
      <label>Original model (optional)<select class="input" disabled={busy} value={original} onChange={(e) => { setOriginal(e.currentTarget.value); setResult(undefined); }}>
        <option value="">Compare with the open model only</option>
        {s.files.map((file) => <option value={file.path}>{file.path}</option>)}
      </select></label>
      <button class="btn primary" onClick={run} disabled={busy || !text.trim()}>{busy ? 'Checking…' : 'Replay decision'}</button>
    </div>
    {error && <p role="alert" class="bad-text">{error}</p>}
    {result && <div data-replay-result>
      <p>Recorded · {result.record.decision} · {result.record.now}</p>
      <pre>{JSON.stringify(result.record.result ?? result.record.needs ?? result.record.status, null, 2)}</pre>
      {change && <p>First change · <b>{change.name}</b> · {shown(change.value)} → {shown(change.after)}</p>}
      {step && <p>First different step · {step.decision} · {reason(step)}</p>}
      <div class="exp-columns">{result.old && part('Original model', result.old)}{part('Open model', result.current)}</div>
    </div>}
  </div>;
}
