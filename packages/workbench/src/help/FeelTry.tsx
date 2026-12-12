/**
 * A FEEL example that the reader can change. The result comes from the engine, each time the text changes.
 */
import { useId, useMemo, useRef, useState } from 'preact/hooks';
import { createEngine } from '../engine';
import { getState } from '../store';
import { hitDemoMatches, runFeel, runHitDemo, type RunResult } from './run';
import { HIT_DEMO, type HitPolicyDemo } from './feel-data';
import { HitDemoTable } from './pictures';

function Problems({ result, id }: { result: RunResult; id?: string }) {
  if (!result.problems.length) return null;
  return <ul class="hp-problems" id={id} role="status">{result.problems.slice(0, 3).map(p => <li class={p.severity}>{p.message}</li>)}</ul>;
}

/** The box, the arrow, the result and Reset. Reset puts the text back and keeps the focus in the box. */
function TryRow({ feel, text, setText, label, rows, result, describedBy, ids, resetTitle }: {
  feel: string; text: string; setText: (t: string) => void; label: string; rows: number; result: RunResult; describedBy: string; ids: { result: string }; resetTitle: string;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <div class="hp-ex-row">
      <textarea ref={box} class="hp-ex-input" rows={rows} spellcheck={false} autocomplete="off" autocapitalize="off" aria-label={label} aria-describedby={describedBy}
        value={text} onInput={e => setText((e.target as HTMLTextAreaElement).value)} />
      <span class="hp-ex-arrow" aria-hidden="true">→</span>
      <output id={ids.result} class={`hp-ex-result${result.ok ? '' : ' bad'}`} data-feel-result aria-live="polite" title="The result, computed by the engine">{text.trim() ? result.text : '—'}</output>
      {text !== feel && <button type="button" class="hp-ex-reset" onClick={() => { setText(feel); box.current?.focus(); }} title={resetTitle}>Reset</button>}
    </div>
  );
}

export function FeelTry({ feel, note, big, label }: { feel: string; note?: string; big?: boolean; label?: string }) {
  const [text, setText] = useState(feel);
  const result = useMemo(() => runFeel(text), [text]);
  const changed = text !== feel;
  const id = useId();
  const ids = { result: id + '-result', problems: id + '-problems' };
  return (
    <div class={`hp-ex${big ? ' big' : ''}${changed ? ' changed' : ''}`} data-feel-example={feel}>
      <TryRow feel={feel} text={text} setText={setText} rows={big ? 3 : 1} result={result} ids={ids} resetTitle="Put the example back"
        label={label ?? (note ? `FEEL example: ${note}. You can change it.` : `FEEL example: ${feel}. You can change it.`)}
        describedBy={result.problems.length ? `${ids.result} ${ids.problems}` : ids.result} />
      {note && <p class="hp-ex-note">{note}</p>}
      <Problems result={result} id={ids.problems} />
    </div>
  );
}

/** A FEEL text with a problem. The message is the one that the engine gives. */
export function ProblemTry({ feel, title }: { feel: string; title: string }) {
  const [text, setText] = useState(feel);
  const result = useMemo(() => runFeel(text), [text]);
  const id = useId();
  const ids = { result: id + '-result', problems: id + '-problems' };
  return (
    <div class="hp-ex problem" data-problem-example={feel}>
      <TryRow feel={feel} text={text} setText={setText} rows={1} result={result} ids={ids} resetTitle="Put the example back"
        label={`FEEL text with a problem: ${title}. You can change it.`} describedBy={`${ids.result} ${ids.problems}`} />
      {result.problems.length ? <Problems result={result} id={ids.problems} /> : <p class="hp-ex-note ok" id={ids.problems}>No problem now.</p>}
    </div>
  );
}

/** The demo table with each hit policy, for a score that the reader can change. */
export function HitPolicyList({ demos }: { demos: HitPolicyDemo[] }) {
  const [scoreText, setScoreText] = useState(String(HIT_DEMO.value));
  const scoreBox = useRef<HTMLInputElement>(null);
  const score = Number(scoreText);
  const valid = scoreText.trim() !== '' && Number.isFinite(score);
  // the rules that match the score: the picture marks them, and its caption names them
  const matches = useMemo(() => (valid ? hitDemoMatches(score) : null), [score, valid]);
  const results = useMemo(() => {
    const out = demos.map(d => (valid ? runHitDemo(d, score) : null));
    // The engine adapter keeps the names of the model that was used last, for the FEEL check of the editors.
    // The demo table was the last one now, so give the adapter the open model again.
    const open = getState().model;
    if (open) { try { createEngine(open); } catch { /* the next test run does it */ } }
    return out;
  }, [demos, score, valid]);
  return (
    <div class="hp-policies">
      <HitDemoTable score={valid ? score : null} matches={matches ?? []} />
      <div class="hp-policy-score">
        <label>Try another score <input ref={scoreBox} class="input mono" type="number" inputMode="numeric" value={scoreText} aria-label="Score for the hit policy examples" onInput={e => setScoreText((e.target as HTMLInputElement).value)} /></label>
        {scoreText !== String(HIT_DEMO.value) && <button type="button" class="hp-ex-reset" data-hit-reset onClick={() => { setScoreText(String(HIT_DEMO.value)); scoreBox.current?.focus(); }} title="Put the score back">Reset</button>}
      </div>
      <dl class="hp-policy-list">
        {demos.map((d, i) => {
          const r = results[i];
          return (
            <div class="hp-policy-row" data-hit-policy={d.label}>
              <dt><span class="hp-policy">{d.letter}</span>{d.label}</dt>
              <dd>
                <span>{d.line}</span>
                <span class="hp-policy-result">Score {valid ? score : '?'} gives <output class={`hp-ex-result${r && !r.ok ? ' bad' : ''}`} data-hit-result>{r ? r.text : '—'}</output></span>
                {r && r.problems.length > 0 && <span class="hp-policy-problem">{r.problems[0].message}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
