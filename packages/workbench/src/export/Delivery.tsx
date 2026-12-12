/** One example, with the commands that make the files. */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createDecider, type Decider, type DecisionInfo, type DecisionOutcome } from '@dmn-workbench/wizard/decision/decider';
import { ValueField } from '../components/InputFields';
import { ValueView } from '../components/ValueView';
import { IconCopy } from '../components/icons';
import { modelSource, shown } from '../explore';
import { invent } from '../policy/questions';
import { checkWizard, isDirty, serviceChoice, toast, type State } from '../store';
import { activeWin, clipboard } from '../windows';
import { baseName } from '../wizard/files';
import { buildCommand } from './service';
import type { PreviewChoice } from './ServiceSection';
import { previewCase, type RowPreview } from './preview';
import { paperFor, printPage, type Paper } from './worksheet';

const tabs = { standard: 'Worksheet', js: 'JSON', excel: 'Excel row', batch: 'Batch' };
type Tab = keyof typeof tabs;

function Copy({ text, label }: { text: string; label: string }) {
  return <button class="btn sm" onClick={async () => {
    try { await clipboard()!.writeText(text); toast('Copied to the clipboard.'); }
    catch { toast('Select the text and copy it. The clipboard cannot be used here.', 'error'); }
  }}><IconCopy />{label}</button>;
}

function Command({ s, choice, target }: { s: State; choice: PreviewChoice; target: Tab }) {
  const saved = serviceChoice(s);
  const old = !s.filePath || isDirty(s) || s.diskChanged;
  const command = !old && (target === 'standard' || !saved.problems.some(p => p.severity === 'error'))
    ? buildCommand(baseName(s.filePath!), target, choice, saved.file ?? {}) : undefined;
  return <section class="delivery-build" data-preview-build>
    {command ? <>
      <p class="muted small">Run in the model folder. {target === 'standard' ? 'The wizard uses its own decision and sidecar.' : 'The build checks the saved tests.'}</p>
      <div><code>{command}</code><Copy label="Copy build command" text={command} /></div>
    </> : <p>{old ? 'Save or reload before you copy a command. A build reads the files on disk.' :
      'Check the file name and save the service and version before you copy a command.'}</p>}
  </section>;
}

function WorksheetView({ paper, name, now }: { paper: Paper; name: string; now: string }) {
  const download = () => {
    const link = activeWin().document.createElement('a');
    link.href = URL.createObjectURL(new Blob([printPage(paper, name, now)], { type: 'text/html;charset=utf-8' }));
    link.download = 'case-worksheet.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  const display = (list: Paper['answers']) => <dl>{list.map(r => <><dt style={{ paddingLeft: 10 + r.depth * 14 }}>{r.label}</dt><dd>{r.value}</dd></>)}</dl>;
  return <>
    <article class="delivery-paper" data-preview-paper>
      <div class="muted small">{paper.source} · {now}</div>
      <h3>{paper.title}</h3>
      <p>{name}</p>
      {display(paper.answers)}
      {paper.message && <p>{paper.message}</p>}
      {paper.sections.map(section => <><h4>{section.title}</h4>{display(section.rows)}</>)}
    </article>
    <div class="ex-actions">
      <button class="btn sm" onClick={download} data-print-worksheet>Download for print</button>
      <span class="muted small">The HTML file includes the values shown above. Check them before sharing it.</span>
    </div>
  </>;
}

function Row({ row }: { row: RowPreview | string }) {
  if (typeof row === 'string') return <p role="status">{row}</p>;
  return <>
    <p>The workbook reads these cells. Workbench predicts the results from the values it reads back. It cannot run Python in Excel here.</p>
    <div class="delivery-table" tabIndex={0} role="region" aria-label="Excel row">
      <table data-preview-row>
        <thead><tr>{row.headers.map(name => <th scope="col">{name}</th>)}</tr></thead>
        <tbody><tr>{row.values.map(v => <td>{v === undefined || v === '' ? '' : shown(v)}</td>)}</tr></tbody>
      </table>
    </div>
    <p class="small muted">A blank input cell means a missing value. The text #null gives an explicit null. Check the results in the workbook after the build.</p>
  </>;
}

function Problems({ response }: { response: DecisionOutcome }) {
  return <>
    {response.needs?.length ? <p role="status">Give a value for {response.needs.map(n => n.name).join(', ')}.</p> : null}
    {response.problems?.map(problem => <p role="status">{problem}</p>)}
  </>;
}

function Example({ s, choice, decider, info }: { s: State; choice: PreviewChoice; decider: Decider; info: DecisionInfo }) {
  const cases = s.tests.cases;
  const [index, setIndex] = useState(cases[s.caseIndex] ? s.caseIndex : cases.length ? 0 : -1);
  const [inputs, setInputs] = useState(() => invent(info)[0].inputs);
  const [tab, setTab] = useState<Tab>('standard');
  const [clock] = useState(() => new Date().toISOString());
  const now = typeof s.tests.extra?.now === 'string' ? s.tests.extra.now : clock;
  const picker = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => { picker.current?.focus(); }, []);
  const c = useMemo(() => cases[index] ?? { name: 'Temporary example', inputs, expect: {} }, [cases, index, inputs]);
  const check = checkWizard(s.model!, s.sidecar, s.filePath);
  const run = useMemo(() => {
    try { return previewCase(decider, info, c, check, now); }
    catch (e) { return (e as Error).message; }
  }, [decider, info, c, check, now]);
  const pickerAndFields = <>
    <div class="delivery-pick">
      <h3>{info.name}</h3>
      <label class="ex-select">Case
        <select ref={picker} class="input" data-preview-case value={cases[index] ? index : -1} onChange={e => setIndex(Number(e.currentTarget.value))}>
          {cases.map((item, i) => <option value={i}>{item.name || `Case ${i + 1}`}</option>)}
          <option value={-1}>Temporary example</option>
        </select>
      </label>
    </div>
    {!cases[index] && <details open class="delivery-fields">
      <summary>Invented inputs · Changes stay here</summary>
      {info.inputs.map(p => <ValueField model={s.model!} typeRef={p.type} label={p.name} value={inputs[p.name]} onChange={v => setInputs({ ...inputs, [p.name]: v })} />)}
    </details>}
  </>;
  if (typeof run === 'string') return <>{pickerAndFields}<p role="alert">{run}</p></>;
  const { reference, sheet, json, excel, batch } = run;
  const paper = paperFor(sheet, reference, c.inputs);
  const response = tab === 'js' ? json : tab === 'batch' ? batch : tab === 'excel' && typeof excel !== 'string' ? excel.response : undefined;
  const values = response?.result ?? (tab === 'standard' && typeof sheet !== 'string' ? sheet.result : undefined);
  const formatted = JSON.stringify(json, null, 2);
  // The envelope keeps an input named "inputs" unambiguous in a JSON Lines file.
  const line = JSON.stringify({ id: c.name, inputs: c.inputs });
  return <>
    {pickerAndFields}
    <div class="delivery-tabs" role="group" aria-label="Preview">
      {(Object.keys(tabs) as Tab[]).map(t => <button class="btn sm" data-preview-tab={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{tabs[t]}</button>)}
    </div>
    <div class="delivery-check" data-preview-check aria-live="polite">
      <span class="muted small">Service test compared with {tab === 'excel' ? 'the forecast' : tab === 'standard' ? 'the wizard answer' : tab === 'js' ? 'the direct call' : 'the batch call'}</span>
      {tab !== 'standard' && <span class="muted small"> · {now}</span>}
      <Problems response={reference} />
      {run.checks[tab].map(r => <div data-match={r.status}>
        <strong>{r.name}</strong>
        {reference.result && Object.hasOwn(reference.result, r.name) && <ValueView json={reference.result[r.name]} maxRows={3} />}
        {r.status === 'Different' && <><span>→</span><ValueView json={values?.[r.name]} maxRows={3} /></>}
        <span class="delivery-status">{r.status}</span>
      </div>)}
    </div>
    {tab === 'standard' && <>
      {typeof sheet === 'string' && <p role="status">Wizard unavailable. {sheet} {paper && 'The worksheet shows the service instead.'}</p>}
      {typeof sheet !== 'string' && !info.results.some(r => r.name === sheet.view.decision) && <p role="status">The wizard shows “{sheet.view.decision}”. The service gives other results.</p>}
      {paper && <WorksheetView paper={paper} name={c.name} now={now} />}
    </>}
    {tab === 'js' && <>
      <p>The response from the JavaScript runtime for this service. A direct call needs the value of each input decision.</p>
      <pre data-preview-json>{formatted}</pre>
      <Copy text={formatted} label="Copy JSON" />
      <details class="delivery-fields"><summary>Inputs to the call</summary>
        <pre>{JSON.stringify(c.inputs, null, 2)}</pre>
        <Copy text={JSON.stringify(c.inputs, null, 2)} label="Copy inputs" />
      </details>
    </>}
    {tab === 'excel' && <Row row={excel} />}
    {tab === 'batch' && <>
      <p>One line of inputs for a batch. A batch can use the facts behind an input decision.</p>
      <pre data-preview-batch>{line}</pre>
      <Copy text={line} label="Copy input line" />
      <Problems response={batch} />
      {batch.why?.map(why => <p>{why}</p>)}
    </>}
    <Command s={s} choice={choice} target={tab} />
  </>;
}

export function Delivery({ s, choice }: { s: State; choice: PreviewChoice }) {
  const made = useMemo(() => {
    try { return createDecider(modelSource(s.model!, choice.service)); }
    catch (e) { return { problems: [(e as Error).message] }; }
  }, [s.model, s.importsRev, choice.service]);
  const info = made.decider?.info(choice.service);
  if (!made.decider || info?.kind !== 'decision service') return <p role="alert">{made.problems.join(' ') || 'Choose a decision service in this model.'}</p>;
  return <Example key={choice.service} s={s} choice={choice} decider={made.decider} info={info} />;
}
