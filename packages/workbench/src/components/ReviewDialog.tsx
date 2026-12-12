/**
 * The window "Review the change" of a proposal (since 1.28.0). It compares with the test cases as they were before
 * the proposal. First the questions at the limits that the change moves: the user chooses the result that each
 * limit case must give, and only then sees the result now and with the change. Then the results that change, the
 * expected values that the proposal changes or removes, and the errors. See review.ts.
 */
import type { ComponentChildren } from 'preact';
import { useStore, setState, answerLimit, type Proposal } from '../store';
import type { LimitQuestion } from '../review';
import { matchesExpected } from '../tests-file';
import { Dialog } from './Dialogs';
import { lineText } from './ValueView';
import { IconClose } from './icons';

const show = (v: unknown) => (v === undefined || v === null ? 'no result' : lineText(v, 60));
const KIND = { new: (q: LimitQuestion) => `${q.limit} is a new limit`, gone: (q: LimitQuestion) => `the limit ${q.limit} is gone`, same: (q: LimitQuestion) => `results around ${q.limit} change` };
const WHERE = { below: 'just below', on: 'on', above: 'just above' };

function Section({ title, count, children, data }: { title: string; count: number; children: ComponentChildren; data: string }) {
  return (
    <section class="rv-part" data-review={data}>
      <h3>{title} <span class="muted">({count})</span></h3>
      {count ? children : <p class="muted small">None.</p>}
    </section>
  );
}

function Question({ p, q, qi }: { p: Proposal; q: LimitQuestion; qi: number }) {
  return (
    <div class="rv-q" data-review-limit={q.limit}>
      <h4>{q.decision} · {q.column}: {KIND[q.kind](q)}</h4>
      <p class="muted small">Each case is the test case “{q.baseCase}” with only {q.column} changed.</p>
      <table class="cov-table rv-cases">
        <tbody>
          {q.cases.map((c, ci) => {
            const a = p.answers?.[`${qi}:${ci}`];
            const expects = typeof a === 'number' ? q.choices[a]?.value : undefined;
            // as the test case of the answer compares (a number at the precision of the answer); a result with an
            // error never agrees, also when the user expects no result
            const agrees = typeof a === 'number' ? !c.changeError && matchesExpected(expects, c.withChange) : undefined;
            return (
              <tr key={ci} data-review-case={c.value}>
                <td class="rv-at"><b>{c.value}</b> <span class="muted small">{WHERE[c.where]}</span></td>
                <td>
                  <div class="rv-choices" role="group" aria-label={`What must ${q.decision} be when ${q.column} is ${c.value}?`}>
                    {q.choices.map((choice, i) => (
                      <button type="button" class="pill" aria-pressed={a === i} onClick={() => answerLimit(qi, ci, a === i ? null : i)}>{choice.label}</button>
                    ))}
                    <button type="button" class="pill" aria-pressed={a === 'unclear'} onClick={() => answerLimit(qi, ci, a === 'unclear' ? null : 'unclear')}>Unclear</button>
                  </div>
                  {a === undefined ? <p class="muted small">Choose the result that the policy gives. The results show after your answer.</p> : (
                    <div class="rv-answer" data-review-answer={agrees === undefined ? 'unclear' : agrees ? 'agrees' : 'differs'}>
                      <span>Now: <b>{c.nowError ? 'error' : show(c.now)}</b>{c.nowRule ? ` (rule ${c.nowRule})` : ''}</span>
                      <span>With the change: <b class={agrees === false || c.changeError ? 'bad-text' : agrees ? 'ok-text' : ''}>{c.changeError ? 'error' : show(c.withChange)}</b>{c.changeRule ? ` (rule ${c.changeRule})` : ''}</span>
                      {c.changeError && <span class="bad-text" data-review-error>Error with the change: {c.changeError}</span>}
                      {c.nowError && !c.changeError && <span class="muted small">Error now: {c.nowError}</span>}
                      {agrees === false && !c.changeError && <span class="bad-text">The change gives another result than you expect. Your answer is a test case of the proposal, and it fails.</span>}
                      {agrees === false && c.changeError && <span class="bad-text">Correct the change first. Your answer is a test case of the proposal.</span>}
                      {agrees === true && <span class="ok-text">As you expect. Your answer is a test case of the proposal.</span>}
                      {a === 'unclear' && <span class="muted">Marked unclear. No test case is made. Ask the owner of the policy.</span>}
                      {c.changeNote && <span class="muted small" title="The note of the rule: its source or assumption">Rule {c.changeRule}: {c.changeNote}</span>}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ReviewDialog() {
  const s = useStore();
  const p = s.proposal;
  const r = p?.review;
  const close = () => setState({ reviewOpen: false });
  if (!p || !r) return null;
  const changed = r.expectations.filter(x => x.what !== 'new');
  const added = r.expectations.filter(x => x.what === 'new').map(x => x.case);
  return (
    <Dialog label="Review the change" cls="review-dialog" onClose={close}>
      <div class="dialog-head">
        <h2>Review the change</h2>
        <span class="grow" />
        <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
      </div>
      <div class="dialog-body">
        <p class="muted small">The review compares with the test cases as they were before this proposal. So a changed expected value cannot hide a changed result. {r.limits.length ? 'Answer the questions at the limits first.' : ''}</p>
        {r.limits.length > 0 && (
          <section class="rv-part" data-review="limits">
            <h3>Check the limits</h3>
            {r.limits.map((q, qi) => <Question p={p} q={q} qi={qi} />)}
          </section>
        )}
        {r.skippedLimits > 0 && <p class="muted small" data-review="skipped">{r.skippedLimits} more {r.skippedLimits === 1 ? 'limit is' : 'limits are'} not in the review. Check {r.skippedLimits === 1 ? 'it' : 'them'} with your own test cases.</p>}
        <Section title="Results that change" count={r.results.length} data="results">
          <table class="cov-table">
            <thead><tr><th>Test case</th><th>Decision</th><th>Now</th><th>With the change</th><th>The test case expected</th></tr></thead>
            <tbody>
              {r.results.slice(0, 100).map(x => (
                <tr>
                  <td>{x.case}</td><td>{x.decision}</td><td>{show(x.now)}</td><td>{show(x.withChange)}</td>
                  <td>{'expected' in x ? show(x.expected) : <span class="muted">–</span>}{x.expectationChanges && <span class="pill rv-mark" title="The proposal changes the expected value of this test case too">expected value changes</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.results.length > 100 && <p class="muted small">And {r.results.length - 100} more.</p>}
        </Section>
        <Section title="Expected values that the proposal changes or removes" count={changed.length} data="expectations">
          <table class="cov-table">
            <thead><tr><th>Test case</th><th>Decision</th><th>Before</th><th>After</th></tr></thead>
            <tbody>
              {changed.slice(0, 100).map(x => (
                <tr>
                  <td>{x.case}</td>
                  {x.what === 'changed' ? <><td>{x.decision}</td><td>{show(x.before)}</td><td>{show(x.after)}</td></>
                    : <td colSpan={3} class="bad-text">{x.what === 'removed' ? 'The proposal removes this test case.' : 'The proposal changes the inputs of this test case.'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        {added.length > 0 && <p class="small" data-review="new">New test cases: {added.join(', ')}.</p>}
        {added.length > 0 && p.id.startsWith('local-') && <section class="rv-part" data-review="examples">
          <h3>Check the new examples</h3>
          {p.tests.cases.map((c, i) => {
            if (!added.includes(c.name)) return null;
            const result = p.results[i];
            return <details open={added.length <= 5}>
              <summary>{c.name} · <b class={result?.pass === false ? 'bad-text' : ''}>{result?.pass === false ? 'Fail' : result?.pass ? 'Pass' : 'No expectation'}</b></summary>
              <p>Inputs · <code>{JSON.stringify(c.inputs)}</code></p>
              <p>Expected · <code>{JSON.stringify(c.expect)}</code></p>
              {result?.serviceFail ? <p>{result.serviceFail}</p> : Object.entries(result?.checks ?? {}).filter(([, check]) => !check.pass).map(([name, check]) =>
                <p class="bad-text">{name} gave <code>{JSON.stringify(check.actual)}</code></p>)}
            </details>;
          })}
        </section>}
        <Section title="Errors with the change" count={r.errors.length} data="errors">
          <ul class="rv-errors">
            {r.errors.slice(0, 50).map(x => <li><b>{x.case}</b>{x.old && <span class="muted"> (the test case as it was before the proposal)</span>}: {x.text}{x.before && <span class="muted"> (also before the change)</span>}</li>)}
          </ul>
        </Section>
      </div>
    </Dialog>
  );
}
