/** A policy discussion stays local until the author downloads questions or asks to review a change. */
import { useMemo, useRef, useState } from 'preact/hooks';
import { createDecider } from '@dmn-workbench/wizard/decision/decider';
import { useStore, serviceChoice, setState } from '../store';
import { modelSource } from '../explore';
import { Dialog } from '../components/Dialogs';
import { IconClose } from '../components/icons';
import { Questions, Answers } from './AskOwner';
import { TeachTable } from './TeachTable';
import { FollowClause } from './FollowClause';

const tabs = [
  ['ask', 'Send questions'], ['answers', 'Read answers'], ['teach', 'Teach a table'], ['clause', 'Follow a clause'],
] as const;
const close = () => setState({ policyOpen: undefined });

function Ask({ answers }: { answers?: boolean }) {
  const s = useStore(), model = s.model!;
  const [clock] = useState(() => typeof s.tests.extra?.now === 'string' ? s.tests.extra.now : new Date().toISOString());
  const made = useMemo(() => {
    try { return createDecider(modelSource(model)); }
    catch (e) { return { problems: [(e as Error).message] }; }
  }, [model, s.importsRev]);
  const decider = made.decider;
  const offered = [...decider?.decisions.map((d) => d.name) ?? [], ...decider?.otherDecisions ?? []];
  const service = serviceChoice(s).file?.service;
  const [selected, setSelected] = useState(service && offered.includes(service) ? service : offered[0] ?? '');
  const info = decider?.info(selected);
  if (!decider) return <p role="alert" class="bad-text">{made.problems?.join(' ') || 'Choose a decision that can run.'}</p>;
  if (answers) return <Answers decider={decider} />;
  return <>
    <div class="exp-toolbar">
      <label>Decision or service<select class="input" value={selected} onChange={(e) => setSelected(e.currentTarget.value)}>
        {offered.map((n) => <option value={n}>{n}</option>)}
      </select></label>
      <div class="muted small">A different decision starts new questions.<br /><time>{clock}</time></div>
    </div>
    {info ? <Questions key={selected} decider={decider} info={info} clock={clock} /> : <p>Choose a decision that can run.</p>}
  </>;
}

export function PolicyDialog() {
  const s = useStore();
  const body = useRef<HTMLDivElement>(null);
  const tab = s.policyOpen!;
  // Keep work on each page while the dialog is open. Do not prepare unused pages for a large model.
  const [visited, setVisited] = useState([tab]);
  return <Dialog label="Policy tools" cls="explore policy" onClose={close}>
    <div class="dialog-head"><h2>Policy tools</h2><span class="grow" />
      <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
    </div>
    <div class="exp-nav">
      {tabs.map(([mode, label]) => <button class="btn ghost sm" aria-pressed={tab === mode} onClick={() => {
        if (!visited.includes(mode)) setVisited([...visited, mode]);
        setState({ policyOpen: mode });
        body.current?.scrollTo(0, 0);
      }}>{label}</button>)}
    </div>
    <div class="dialog-body" ref={body}>
      {s.proposal && <p class="warn-text">Finish the waiting review before you propose another change.</p>}
      {visited.map((mode) => <div key={mode} hidden={tab !== mode}>
        {mode === 'ask' ? <Ask /> : mode === 'answers' ? <Ask answers /> : mode === 'teach' ? <TeachTable /> : <FollowClause />}
      </div>)}
      <p class="muted small">Closing Policy tools clears the work on these pages. Only accepted changes go into the editor.</p>
    </div>
  </Dialog>;
}
