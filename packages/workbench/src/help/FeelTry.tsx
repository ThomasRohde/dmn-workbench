/**
 * A FEEL example that the reader can change. The result comes from the engine, each time the text changes.
 */
import { useMemo, useState } from 'preact/hooks';
import { createEngine } from '../engine';
import { getState } from '../store';
import { runFeel, runHitDemo, type RunResult } from './run';
import { HIT_DEMO, type HitPolicyDemo } from './feel-data';

function Problems({ result }: { result: RunResult }) {
  if (!result.problems.length) return null;
  return <ul class="hp-problems" role="status">{result.problems.slice(0, 3).map(p => <li class={p.severity}>{p.message}</li>)}</ul>;
}

export function FeelTry({ feel, note, big, label }: { feel: string; note?: string; big?: boolean; label?: string }) {
  const [text, setText] = useState(feel);
  const result = useMemo(() => runFeel(text), [text]);
  const changed = text !== feel;
  return (
    <div class={`hp-ex${big ? ' big' : ''}${changed ? ' changed' : ''}`} data-feel-example={feel}>
      <div class="hp-ex-row">
        <textarea class="hp-ex-input" rows={big ? 3 : 1} spellcheck={false} autocomplete="off" autocapitalize="off" aria-label={label ?? (note ? `FEEL example: ${note}. You can change it.` : 'FEEL example. You can change it.')}
          value={text} onInput={e => setText((e.target as HTMLTextAreaElement).value)} />
        <span class="hp-ex-arrow" aria-hidden="true">→</span>
        <output class={`hp-ex-result${result.ok ? '' : ' bad'}`} data-feel-result aria-live="polite" title="The result, computed by the engine">{text.trim() ? result.text : '—'}</output>
        {changed && <button type="button" class="hp-ex-reset" onClick={() => setText(feel)} title="Put the example back">Reset</button>}
      </div>
      {note && <p class="hp-ex-note">{note}</p>}
      <Problems result={result} />
    </div>
  );
}

/** A FEEL text with a problem. The message is the one that the engine gives. */
export function ProblemTry({ feel }: { feel: string }) {
  const [text, setText] = useState(feel);
  const result = useMemo(() => runFeel(text), [text]);
  return (
    <div class="hp-ex problem" data-problem-example={feel}>
      <div class="hp-ex-row">
        <textarea class="hp-ex-input" rows={1} spellcheck={false} autocomplete="off" aria-label="FEEL text with a problem. You can change it." value={text} onInput={e => setText((e.target as HTMLTextAreaElement).value)} />
        <span class="hp-ex-arrow" aria-hidden="true">→</span>
        <output class={`hp-ex-result${result.ok ? '' : ' bad'}`} aria-live="polite">{text.trim() ? result.text : '—'}</output>
        {text !== feel && <button type="button" class="hp-ex-reset" onClick={() => setText(feel)}>Reset</button>}
      </div>
      {result.problems.length ? <Problems result={result} /> : <p class="hp-ex-note ok">No problem now.</p>}
    </div>
  );
}

/** The demo table with each hit policy, for a score that the reader can change. */
export function HitPolicyList({ demos }: { demos: HitPolicyDemo[] }) {
  const [scoreText, setScoreText] = useState(String(HIT_DEMO.value));
  const score = Number(scoreText);
  const valid = scoreText.trim() !== '' && Number.isFinite(score);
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
      <label class="hp-policy-score">Try another score <input class="input mono" type="number" inputMode="numeric" value={scoreText} aria-label="Score for the hit policy examples" onInput={e => setScoreText((e.target as HTMLInputElement).value)} /></label>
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
