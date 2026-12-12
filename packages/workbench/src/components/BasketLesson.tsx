/** The same sample and evaluator as Explore. This lesson also works before the first file is open. */
import { useMemo, useState } from 'preact/hooks';
import { createDecider, type Decider, type DecisionOutcome } from '@dmn-workbench/wizard/decision/decider';
import { fieldOf, search, splitLine, type Facts, type SearchReport } from '@dmn-workbench/wizard/decision/explore';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { stringifyTests } from '../tests-file';
import { clipboard } from '../windows';
import { Walk } from './Walk';

declare const __BASKET_LESSON__: string;
const name = 'Shipping';
const quantity = 'Basket[1].quantity';
const now = '2026-01-01';
const one = { Basket: [{ product: 'Cup', quantity: 12, price: 4 }] };
const field = fieldOf(one, quantity);
const stepValue = (run: DecisionOutcome, label: string) => run.trace?.decisions.find((d) => d.decision === label)?.value;
const shipping = (run: DecisionOutcome) => String(run.result?.[name] ?? 'No answer');

function Cups({ count }: { count: number }) {
  return <div class="lesson-line">
    <span>{count} × 4</span>
    <div class="lesson-cups" aria-hidden="true">
      {Array.from({ length: count }, () =>
        <svg viewBox="0 0 34 32" width={34} height={32}>
          <path d="M22 9h4a5 5 0 0 1 0 10h-5" stroke="currentColor" stroke-width="2.5" fill="none" />
          <path d="M3 6h21l-1 13a8 8 0 0 1-8 7h-3a8 8 0 0 1-8-7Z" fill="currentColor" />
          <path d="M3 29h22" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>)}
    </div>
  </div>;
}

function RunSearch({ decider }: { decider: Decider }) {
  const [report, setReport] = useState<SearchReport>();
  const first = report?.first;
  return <>
    <h3>How few cups will show the difference?</h3>
    <p>Try each quantity from 2 to 50. For each one, compare a single line with every way to split it into two positive whole numbers. Count both orders.</p>
    {!report ? <button class="btn outline" data-lesson-search onClick={() => setReport(search(decider, name, one, now,
      { name: quantity, from: 2, to: 50, step: 1, split: true }))}>Find the first split</button> :
      <div class="walk-result" role="status">
        {first && <h4>{first.value} cups · {first.parts?.join(' + ')} changes shipping from {shipping(first.before)} to {shipping(first.after)}</h4>}
        <p>{report.tried} splits tried · {report.changed} changed the charge · {report.errors} errors · {report.skipped} skipped</p>
        <p>This describes the examples we tried. The search cannot tell us how often customers split an order.</p>
      </div>}
  </>;
}

function Expectations({ two, before, after, part }: { two: Facts; before: DecisionOutcome; after: DecisionOutcome; part: number }) {
  const [answers, setAnswers] = useState(['', '']);
  const [message, setMessage] = useState('');
  const ready = answers.every((text) => text.trim() && Number.isFinite(Number(text)));
  const cases = [one, two].map((inputs, i) => ({ name: i ? `${part} and ${12 - part} cups` : 'Twelve cups',
    inputs, expect: { Shipping: Number(answers[i]) } }));
  const yaml = ready ? stringifyTests({ cases }, 'basket-check.dmn') : '';
  return <>
    <h3>Which policy do you want to keep?</h3>
    <p>Should shipping depend on the quantity on each line or on the total for a product? Give your answer for each example. A test that fails can show where the policy and the model disagree.</p>
    <div class="walk-pair">
      {cases.map((c, i) => <label>{c.name}<input class="input" type="number" step="any" value={answers[i]} placeholder="Expected charge"
        onInput={(e) => { setAnswers(answers.map((value, j) => i === j ? e.currentTarget.value : value)); setMessage(''); }} /></label>)}
    </div>
    {ready && <>
      <div class="walk-result" role="status">{[before, after].map((out, i) => <p><b>{cases[i].name}</b> · {out.result?.Shipping === Number(answers[i]) ? 'Pass' : 'Fail'} · Shipping is {shipping(out)}</p>)}</div>
      <details>
        <summary>Take the tests with you</summary>
        <p>These are two test cases for the Basket check sample. To try the same change on your model, open Test cases and select Explore.</p>
        <pre>{yaml}</pre>
        <button class="btn sm outline" onClick={async () => {
          try {
            const target = clipboard();
            if (!target) throw new Error();
            await target.writeText(yaml);
            setMessage('Copied both cases.');
          } catch { setMessage('Select the text above and copy it.'); }
        }}>Copy tests</button> <span role="status">{message}</span>
      </details>
    </>}
  </>;
}

export function BasketLesson() {
  const [step, setStep] = useState(0);
  const [part, setPart] = useState(6);
  const made = useMemo(() => createDecider({ dmnXml: __BASKET_LESSON__, decisions: [name] }), []);
  const decider = made.decider!;
  const two = useMemo(() => splitLine(one, field, part, 12 - part), [part]);
  const before = useMemo(() => decideCase(decider, name, one, { now, explain: 'full' }), [decider]);
  const after = useMemo(() => decideCase(decider, name, two, { now, explain: 'full' }), [decider, two]);
  return <Walk title="Five-minute lesson" caption="Basket check · practice copy" step={step} count={5} change={setStep}
    next={['Split the order', 'See the answer', 'Find the limit', 'Make two tests'][step]}>
    {step === 0 && <>
      <h3>Twelve cups, one delivery</h3>
      <p>A customer orders 12 cups at 4 each. The model calculates the shipping charge. What do you think will happen if the customer puts the same cups on two lines?</p>
      <Cups count={12} />
      <div class="walk-result"><h4>Shipping · {shipping(before)}</h4>
        <p>Try the sample here. It cannot change your files or your work in the editor.</p>
      </div>
    </>}
    {step === 1 && <>
      <h3>Keep the order. Change the lines.</h3>
      <p>Move the divider. The order still contains twelve cups. Will shipping stay at {shipping(before)}?</p>
      <Cups count={part} /><Cups count={12 - part} />
      <label class="lesson-split">Cups on the first line · {part}
        <input type="range" min="1" max="11" step="1" value={part} onInput={(e) => setPart(Number(e.currentTarget.value))} />
      </label>
    </>}
    {step === 2 && <>
      <h3>{shipping(before) === shipping(after) ? 'The charge stayed the same' : 'The charge changed'}</h3>
      <p>Look at the answer to “Each line is small”. This decision checks the quantity on each line. Try a different split with Back.</p>
      <div class="walk-pair">
        {[before, after].map((run, i) => <div class="walk-result">
          <h4>{i ? `${part} + ${12 - part} cups` : '12 cups'}</h4>
          <p>Line totals · {String(stepValue(run, 'Line totals'))}</p>
          <p>Each line is small · {stepValue(run, 'Each line is small') ? 'Yes' : 'No'}</p>
          <strong>Shipping · {shipping(run)}</strong>
        </div>)}
      </div>
    </>}
    {step === 3 && <RunSearch decider={decider} />}
    {step === 4 && <Expectations two={two} before={before} after={after} part={part} />}
  </Walk>;
}
