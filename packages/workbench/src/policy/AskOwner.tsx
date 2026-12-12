/** Send a small offline page. Read the returned JSON as data, then ask for review. */
import { useMemo, useState } from 'preact/hooks';
import { WIZARD_VERSION } from '@dmn-workbench/wizard';
import { type Decider, type DecisionInfo } from '@dmn-workbench/wizard/decision/decider';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { fieldsOf, type Facts } from '@dmn-workbench/wizard/decision/explore';
import { checkPacket, classify, identity, invent, logicSource, readAnswers, serviceGap, MAX_RETURN, type Packet, type Response } from './questions';
import { importedModels } from '../imports/registry';
import type { DmnModel } from '../engine';
import { questionSheet } from './question-sheet';
import { serviceChoice, useStore } from '../store';
import { shown } from '../explore';
import { ValueField } from '../components/InputFields';
import { ReviewTests } from '../components/TrialQuestions';
import { ValueView } from '../components/ValueView';

function summary(inputs: Facts) {
  const fields = fieldsOf(inputs).filter((f) => !f.value || typeof f.value !== 'object' || Object.keys(f.value).length === 0);
  return fields.slice(0, 3).map((f) => `${f.name} = ${shown(f.value)}`).join(' · ') + (fields.length > 3 ? ` · +${fields.length - 3}` : '');
}

/** The stamp of the logic of the open model and its imports. A layout change keeps it. */
const stampOf = (model: DmnModel) => identity(logicSource(model, Object.values(importedModels())));

function download(html: string, id: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  link.download = `questions-${id.slice(0, 12)}.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function Questions({ decider, info, clock }: { decider: Decider; info: DecisionInfo; clock: string }) {
  const s = useStore();
  const [questions, setQuestions] = useState(() => invent(info));
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(info.results[0]?.name);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const q = questions[index];
  function change(next: typeof questions, at = index) {
    setQuestions(next); setIndex(at); setConfirmed(false); setMessage(''); setError('');
  }
  async function save() {
    setBusy(true); setError(''); setMessage('');
    try {
      const packet: Packet = { name: s.model!.name, model: await stampOf(s.model!), engine: WIZARD_VERSION,
        decision: info.name, result, clock, questions };
      checkPacket(packet);
      for (const [i, row] of questions.entries()) {
        const run = decideCase(decider, info.name, row.inputs, { now: clock, explain: 'none' });
        if (run.status !== 'decided' || run.problems?.length) throw new Error(`Check question ${i + 1}. ${run.problems?.join(' ') || 'Missing ' + run.needs?.map((n) => n.name).join(', ')}`);
      }
      const sheet = await questionSheet(packet);
      download(sheet.html, sheet.id);
      setMessage(`Questions ${sheet.id.slice(0, 12)}. Send the HTML file yourself. Ask for the JSON file back.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section class="policy-section" data-questions>
    <h3>Send up to five questions</h3>
    <p>These examples start from the input types. Edit them to make each case useful. The page leaves out the model rules, saved tests and answers. It works offline.</p>
    <fieldset class="policy-fields" disabled={busy}>
      <div class="exp-line">
        <label>Ask for<select class="input" value={result} onChange={(e) => { setResult(e.currentTarget.value); change(questions); }}>
          {info.results.map((r) => <option>{r.name}</option>)}
        </select></label>
        <button class="btn outline sm" disabled={questions.length >= 5} onClick={() => {
          const id = String(1 + Math.max(...questions.map((r) => Number(r.id))));
          change([...questions, { ...q, id, title: 'Example ' + id }], questions.length);
        }}>Copy question</button>
        <button class="btn ghost sm" disabled={questions.length <= 1} onClick={() => change(questions.filter((_, i) => i !== index), Math.max(0, index - 1))}>Remove</button>
      </div>
      <div class="policy-grid">
        <div class="policy-list">
          {questions.map((r, i) => <button class="policy-case" aria-pressed={i === index} onClick={() => setIndex(i)}>
            <b>{i + 1}. {r.title}</b><span>{summary(r.inputs)}</span>
          </button>)}
        </div>
        <div>
          <label>Title of question {index + 1}<input class="input" value={q.title} maxLength={200} onInput={(e) => change(questions.map((row, i) => i === index ? { ...row, title: e.currentTarget.value } : row))} /></label>
          <div class="policy-edit" key={q.id}>
            {info.inputs.map((input) => <ValueField model={s.model!} typeRef={input.type} label={input.name} value={q.inputs[input.name]} large
              onChange={(v) => change(questions.map((row, i) => i === index ? { ...row, inputs: { ...row.inputs, [input.name]: v } } : row))} />)}
          </div>
        </div>
      </div>
      <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.currentTarget.checked)} /> I checked every example. All inputs are invented and safe to share.</label>
      <button class="btn primary" disabled={!confirmed} onClick={save}>Download questions</button>
    </fieldset>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" class="bad-text">{error}</p>}
  </section>;
}

export function Answers({ decider }: { decider: Decider }) {
  const s = useStore();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [responses, setResponses] = useState<Response[]>([]);
  const [current, setCurrent] = useState('');
  const [chosen, setChosen] = useState<number[]>([]);
  const [checkedStale, setCheckedStale] = useState(false);
  const clock = typeof s.tests.extra?.now === 'string' ? s.tests.extra.now : undefined;
  const rows = useMemo(() => classify(responses, current, s.tests.cases, clock), [responses, current, s.tests, clock]);
  const selectable = (i: number) => rows[i].state === 'New' || (rows[i].state === 'Stale' && checkedStale && !!rows[i].test);
  /** A stale answer becomes a test only when its question still runs on the open model. */
  function tests() {
    return chosen.filter(selectable).map((i) => {
      const row = rows[i], p = responses[row.returnIndex].packet;
      const gap = serviceGap(decider.info(p.decision), serviceChoice(s).file?.service);
      if (gap) throw new Error(gap);
      if (row.state === 'Stale') {
        const info = decider.info(p.decision);
        const run = info?.results.some((r) => r.name === p.result) ? decideCase(decider, p.decision, row.question.inputs, { now: clock ?? p.clock, explain: 'none' }) : undefined;
        if (run?.status !== 'decided' || run.problems?.length) throw new Error(`"${row.question.title}" no longer fits the model. Send the question again.`);
      }
      return row.test!;
    });
  }
  async function read(file?: File) {
    setBusy(true); setError('');
    try {
      if (responses.length >= 10) throw new Error('Review at most ten returns at a time.');
      if (file && file.size > MAX_RETURN * 4) throw new Error('The answer file is too large.');
      const response = await readAnswers(file ? await file.text() : text);
      const model = await stampOf(s.model!);
      const p = response.packet;
      if (p.model === model) {
        const info = decider.info(p.decision);
        if (!info?.results.some((r) => r.name === p.result)) throw new Error('The result does not belong to this decision.');
        for (const q of p.questions) {
          const actual = decideCase(decider, p.decision, q.inputs, { now: p.clock, explain: 'none' });
          if (actual.status !== 'decided' || actual.problems?.length) throw new Error(`Check the inputs of "${q.title}" before making tests.`);
        }
      }
      setCurrent(model); setChosen([]); setText(''); setResponses([...responses, response]);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section class="policy-section" data-answers>
    <h3>Review returned answers</h3>
    <p>Read the JSON file or paste its contents. Compare the number with the page you sent. A matching number checks the questions. It cannot identify the person who answered.</p>
    <label>Answer file<input class="input" type="file" accept=".json,application/json" disabled={busy} onChange={(e) => {
      const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void read(file);
    }} /></label>
    <details><summary>Paste JSON</summary>
      <textarea class="input mono" rows={3} aria-label="Returned JSON" value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button class="btn outline" disabled={busy || !text.trim()} onClick={() => read()}>Read answers</button>
    </details>
    {error && <p role="alert" class="bad-text">{error}</p>}
    {responses.length > 0 && <>
      {responses.map((r, i) => <p>Return {i + 1} · questions <b>{r.id.slice(0, 12)}</b> · {r.packet.name} · {r.packet.decision} · {r.packet.clock}</p>)}
      <p>Review stale or conflicting answers separately. New answers can become tests. {clock ? 'The test file sets the time for all cases.' : 'The tests use the time of each run. Set now in the test file if the result depends on the date or time.'}</p>
      {rows.some((r) => r.state === 'Stale' && r.test) && <label data-check-stale><input type="checkbox" checked={checkedStale} onChange={(e) => {
        const on = e.currentTarget.checked;
        setCheckedStale(on);
        if (!on) setChosen(chosen.filter((i) => rows[i].state !== 'Stale'));
      }} /> The model or the time changed after the questions were sent. I checked that the stale questions still fit. Let me select them.</label>}
      {rows.map((row, i) => <div class="policy-answer" data-state={row.state}>
        <label><input type="checkbox" disabled={!selectable(i) || busy} checked={chosen.includes(i)} onChange={(e) =>
          setChosen(e.currentTarget.checked ? [...chosen, i] : chosen.filter((j) => j !== i))} />
          <b>{row.question.title}</b> · Return {row.returnIndex + 1} · {row.state}</label>
        <details><summary>{summary(row.question.inputs) || 'Inputs'}</summary>
          <ValueView json={row.question.inputs} />
        </details>
        <p><b>{responses[row.returnIndex].packet.result}</b> · {row.answer.unclear ? 'Unclear' : row.answer.text}</p>
        {row.related.map((other) => <p>{other.from} · {shown(other.value)}</p>)}
        {row.answer.reason && <p class="muted">{row.answer.reason}</p>}
        {row.engine && <p class="muted small" data-engine-note>Made with Workbench {row.engine}. This is version {WIZARD_VERSION}. The answer is about the facts, so it still counts.</p>}
      </div>)}
      <div class="exp-line">
        <ReviewTests title="Review selected tests" ready={!busy && chosen.some(selectable)} rows={tests} />
        <button class="btn outline" disabled={busy} onClick={() => { setResponses([]); setChosen([]); setCheckedStale(false); setError(''); }}>Clear returns</button>
      </div>
    </>}
  </section>;
}
