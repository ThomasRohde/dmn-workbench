/** A saved case and a temporary copy. A search compares complete runs with one fixed clock. */
import { useMemo, useState } from 'preact/hooks';
import { createDecider, type Decider, type DecisionInfo } from '@dmn-workbench/wizard/decision/decider';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { canSplit, fieldsOf, firstChange, search, splitLine, type Facts, type SearchReport } from '@dmn-workbench/wizard/decision/explore';
import { equalValues } from '@dmn-workbench/wizard/decision/replay';
import { useStore, serviceChoice, setState, isDirty, toast } from '../store';
import { answerValue, caseCommand, modelSource, pairFor, shown } from '../explore';
import { Dialog } from './Dialogs';
import { IconClose } from './icons';
import { Challenge, Replay } from './TrialQuestions';
import { Results } from './Comparison';
import { ValueField } from './InputFields';

const close = () => setState({ exploreOpen: undefined });

function CopyCase({ command, savedOnly }: { command?: string; savedOnly: boolean }) {
  const s = useStore();
  if (isDirty(s) || s.diskChanged || !s.filePath) return <p class="warn-text small">Save the model and tests first. The terminal reads the files on disk.</p>;
  if (!command) return <span class="muted small">Select a saved case with a unique, simple name to copy its command.</span>;
  return <details class="exp-command">
    <summary>{savedOnly ? 'Run only the saved case in the terminal' : 'Run in the terminal'}</summary>
    <p>From the folder with the saved model</p><code>{command}</code>
    <button class="btn sm outline" onClick={async () => {
      try { await navigator.clipboard.writeText(command); toast('Command copied.'); }
      catch { toast('Select the command and copy the text.', 'error'); }
    }}>Copy command</button>
  </details>;
}

function TryCase({ decider, info, now, index }: { decider: Decider; info: DecisionInfo; now: string; index: number }) {
  const s = useStore();
  const cases = s.tests.cases;
  const saved = cases[index];
  const pin = s.comparison?.before.decision === info.name && s.comparison.caseIndex === index ? s.comparison : undefined;
  // A range of splits can find a different starting quantity. Keep that pair until the user resets it.
  const [original, setOriginal] = useState<Facts>(pin?.trial?.original ?? saved?.inputs ?? {});
  const [base, setBase] = useState<Facts>(pin?.from ?? original);
  const [facts, setFacts] = useState<Facts>(pin?.to ?? original);
  const [other, setOther] = useState(pin?.other ?? 'Temporary copy');
  const [compare, setCompare] = useState(pin?.trial?.compare ?? -1);
  const [change, setChange] = useState<string[] | undefined>(pin?.commandArgs);
  const [error, setError] = useState('');
  const [report, setReport] = useState<SearchReport>();
  const [locked, setLocked] = useState<string[]>(pin?.trial?.locked ?? []);
  const fields = useMemo(() => fieldsOf(base), [base]);
  const numbers = fields.filter((f) => typeof f.value === 'number' && !locked.includes(String(f.path[0])));
  const [key, setKey] = useState(pin?.trial?.field ?? numbers.filter((f) => canSplit(f) && f.path.includes(0)).at(-1)?.name ?? numbers[0]?.name);
  const field = numbers.find((f) => f.name === key) ?? numbers[0];
  const split = !!field && canSplit(field);
  const [part, setPart] = useState(pin?.trial?.part ?? '');
  const [range, setRange] = useState({ from: '2', to: '50', step: '1' });
  const [want, setWant] = useState('');
  const [resultName, setResultName] = useState(info.results[0]?.name ?? '');
  const [splitSearch, setSplitSearch] = useState(true);
  const sourceName = saved?.name ?? 'New case';
  const delta = firstChange(original, base);
  const name = delta ? `${sourceName} · ${delta.name} = ${shown(delta.after)}` : sourceName;
  const prefix = delta ? ['--set', `${delta.name}=${JSON.stringify(delta.after)}`] : [];
  const one = (inputs: Facts) => decideCase(decider, info.name, inputs, { now, explain: 'full' });
  const before = useMemo(() => one(base), [base, info, now]);
  const after = useMemo(() => one(facts), [facts, info, now]);
  const pair = { ...pairFor(name, other, now, base, facts, before, after), caseIndex: index, commandArgs: change,
    trial: { original, field: field?.name, part, locked, compare } };
  const starting = fields.filter((f) => f.value === null || typeof f.value !== 'object');
  const command = saved && cases.filter((c) => c.name === sourceName).length === 1 && s.filePath
    ? caseCommand(s.filePath, info.name, sourceName, now, change) : undefined;
  const partA = part ? Number(part) : Math.floor(Number(field?.value) / 2);
  const partB = Number(field?.value) - partA;
  function reset(next: Facts = base, title = 'Temporary copy', args?: string[]) {
    setFacts(next); setOther(title); setReport(undefined); setError(''); setChange(args); setCompare(-1);
  }
  function restart(i = -1) {
    setBase(original); setPart(''); reset(cases[i]?.inputs ?? original, cases[i]?.name); setCompare(i);
  }
  function splitNow() {
    try {
      const next = splitLine(base, field, partA, partB);
      reset(next, `${partA} + ${partB}`, [...prefix, '--split', `${field.name}=${partA}+${partB}`]);
    } catch (e) { setError((e as Error).message); }
  }
  function find() {
    try {
      if (Object.values(range).some((n) => !n.trim())) throw new Error('Give the start, end and step.');
      const [from, to, step] = [range.from, range.to, range.step].map((n) => Number(n.replace(',', '.')));
      const target = want.trim() ? { [resultName]: answerValue(want) } : undefined;
      const both = split && splitSearch;
      const found = search(decider, info.name, original, now, { name: field.name, from, to, step, split: both, want: target });
      const first = found.first;
      const args = ['--vary', `${field.name}=${from}..${to}`, '--step', String(step), ...(both ? ['--split', field.name] : []),
        ...(target ? ['--want', JSON.stringify(info.results.length === 1 ? target[resultName] : target)] : [])];
      reset(first?.to ?? original, first ? first.parts?.join(' + ') ?? `${field.name} = ${first.value}` : undefined, args);
      setPart(first?.parts ? String(first.parts[0]) : '');
      setBase(first?.from ?? original); setReport(found);
    } catch (e) { setError((e as Error).message); setReport(undefined); }
  }
  const parameters = info.inputs.flatMap((i) => i.fromDecision && !Object.hasOwn(facts, i.name) && i.fromDecision.inputs.some((k) => Object.hasOwn(facts, k))
    ? i.fromDecision.inputs.map((k) => {
      const el = s.model!.drgElements.find((e) => e.name === k);
      return { name: k, type: el?.kind === 'inputData' ? el.variable.typeRef : undefined };
    })
    : [{ name: i.name, type: i.type }]);
  const displayed = parameters.filter((p, i) => parameters.findIndex((o) => o.name === p.name) === i);
  return <div class="exp-grid">
    <section class="exp-options" aria-label="Change the copy">
      <label>Compare with<select class="input" value={compare} onChange={(e) => {
        restart(Number(e.currentTarget.value)); setLocked([]);
      }}>
        <option value={-1}>Temporary copy</option>
        {cases.map((c, i) => <option value={i}>{c.name}</option>)}
      </select></label>
      {report && <div class="exp-report" role="status" data-search-result>
        <b>{report.first ? `First match tested · ${report.name} = ${report.first.value}${report.first.parts ? ' → ' + report.first.parts.join(' + ') : ''}` : 'No match in the cases checked'}</b>
        <div>{report.from} to {report.to} · step {report.step} · {report.tried} tried · {report.changed} changed · {report.errors} errors · {report.skipped} skipped</div>
        {report.want && <div>{report.matches} gave {shown(report.want)}</div>}
        {report.exampleProblem}
      </div>}
      {saved && <details class="exp-facts" open={starting.length <= 6}>
        <summary>Starting values ({starting.length})</summary>
        {starting.map((f) => <div class="exp-fact"><span>{f.name}</span><b>{shown(f.value)}</b></div>)}
      </details>}
      {numbers.length > 0 && <div class="exp-find">
        <label>Vary one number<select class="input" value={field.name} onChange={(e) => { setKey(e.currentTarget.value); restart(); }}>
          {numbers.map((f) => <option value={f.name}>{f.name}</option>)}
        </select></label>
        {split && <div class="exp-line">
          <label>First part<input type="number" min={1} max={Number(field.value) - 1} class="input" value={part || partA} onInput={(e) => setPart(e.currentTarget.value)} /></label>
          <button class="btn outline" data-split onClick={splitNow}>Split into {partA} + {partB}</button>
        </div>}
        <details open={!!report}>
          <summary>Find the first difference</summary>
          <p>Start from {sourceName}. Only the selected number varies. All other fields stay fixed.</p>
          <div class="exp-line">
            {(['from', 'to', 'step'] as const).map((k) => <label>{k === 'from' ? 'From' : k === 'to' ? 'To' : 'Step'}
              <input class="input" inputMode="decimal" value={range[k]} onInput={(e) => setRange({ ...range, [k]: e.currentTarget.value })} /></label>)}
          </div>
          {split && <label><input type="checkbox" checked={splitSearch} onChange={(e) => setSplitSearch(e.currentTarget.checked)} /> Compare every ordered split</label>}
          <div class="exp-line">
            {info.results.length > 1 && <label>Result<select class="input" value={resultName} onChange={(e) => setResultName(e.currentTarget.value)}>
              {info.results.map((r) => <option>{r.name}</option>)}
            </select></label>}
            <label>Wanted {resultName} (optional)<input class="input" value={want} placeholder="Any change" onInput={(e) => setWant(e.currentTarget.value)} /></label>
          </div>
          <button class="btn primary" onClick={find}>Search range</button>
        </details>
      </div>}
      {error && <p class="bad-text" role="alert">{error}</p>}
      <details open={!saved}>
        <summary>{saved ? 'Edit the copy and lock inputs' : 'Give the inputs'}</summary>
        <p>Changes here are temporary. A missing input and a null value are different.</p>
        {displayed.map((p) => <div class="exp-input" key={p.name}>
          <div class="exp-line">
            <label><input type="checkbox" checked={locked.includes(p.name)} onChange={(e) => {
              const on = e.currentTarget.checked;
              setLocked(on ? [...locked, p.name] : locked.filter((n) => n !== p.name));
              if (on && !equalValues(facts[p.name], base[p.name])) reset();
            }} /> Lock {p.name}</label>
            <span class="grow" />
            <button class="link" disabled={locked.includes(p.name)} onClick={() => reset({ ...facts, [p.name]: null })}>Set null</button>
            <button class="link" disabled={locked.includes(p.name)} onClick={() => {
              const next = { ...facts }; delete next[p.name]; reset(next);
            }}>Omit</button>
          </div>
          <fieldset disabled={locked.includes(p.name)}>
            <ValueField model={s.model!} typeRef={p.type} label={p.name} value={facts[p.name]} onChange={(v) => reset({ ...facts, [p.name]: v })} />
            {Array.isArray(base[p.name]) && <button class="link" onClick={() => reset({ ...base, [p.name]: [...base[p.name] as unknown[]].reverse() }, 'Reverse order', [...prefix, '--reverse', p.name])}>Reverse list</button>}
          </fieldset>
        </div>)}
        {!saved && <button class="btn outline" onClick={() => { setOriginal(facts); setBase(facts); setPart(''); reset(facts); }}>Use as starting case</button>}
      </details>
      <button class="link" onClick={() => { restart(); setLocked([]); }}>Reset the copy</button>
      <CopyCase command={command} savedOnly={!change && (!!delta || !equalValues(base, facts))} />
    </section>
    <Results pair={pair} />
  </div>;
}

export function ExploreDialog() {
  const s = useStore(), model = s.model!;
  const [index, setIndex] = useState(s.comparison?.caseIndex ?? (s.tests.cases.length ? s.caseIndex : -1));
  const [now] = useState(() => s.comparison?.now ?? (typeof s.tests.extra?.now === 'string' ? s.tests.extra.now : new Date().toISOString()));
  const made = useMemo(() => {
    try { return createDecider(modelSource(model)); }
    catch (e) { return { problems: [(e as Error).message] }; }
  }, [model, s.importsRev]);
  const decider = made.decider;
  const offered = decider?.decisions ?? [];
  const expected = Object.keys(s.tests.cases[index]?.expect ?? {});
  const [selected, setSelected] = useState(s.comparison?.before.decision ?? serviceChoice(s).file?.service ??
    offered.find((d) => d.results.some((r) => r.name === expected.at(-1)))?.name ?? offered[0]?.name ?? '');
  const info = decider?.info(selected);
  const tab = s.exploreOpen;
  return <Dialog label="Explore" cls="explore" onClose={close}>
    <div class="dialog-head"><h2>Explore</h2><span class="grow" />
      <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
    </div>
    <div class="exp-nav">
      {(['compare', 'challenge', 'replay'] as const).map((mode) => <button class="btn ghost sm" aria-pressed={tab === mode}
        onClick={() => setState({ exploreOpen: mode })}>{mode === 'compare' ? 'Try a case' : mode === 'challenge' ? 'Challenge my tests' : 'Replay'}</button>)}
    </div>
    <div class="dialog-body">
      {tab !== 'replay' && <div class="exp-toolbar">
        <label>Decision or service<select class="input" value={selected} onChange={(e) => setSelected(e.currentTarget.value)}>
          {[...offered.map((d) => d.name), ...decider?.otherDecisions ?? []].map((n) => <option value={n}>{n}</option>)}
        </select></label>
        {tab === 'compare' && <label>Starting case<select class="input" value={index} onChange={(e) => setIndex(Number(e.currentTarget.value))}>
          {s.tests.cases.map((c, i) => <option value={i}>{c.name}</option>)}
          <option value={-1}>New case</option>
        </select></label>}
        <div class="muted small">Same clock for both runs<br /><time>{now}</time></div>
      </div>}
      {tab === 'replay' ? <Replay /> : !decider || !info ? <p class="bad-text" role="alert">{made.problems?.join(' ') || 'Choose a decision that can run.'}</p>
        : tab === 'challenge' ? <Challenge key={selected} source={modelSource(model, info.name)} now={now} />
        : <TryCase key={index + ':' + selected} decider={decider} info={info} now={now} index={index} />}
    </div>
  </Dialog>;
}
