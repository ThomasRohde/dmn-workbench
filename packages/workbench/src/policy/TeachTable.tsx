import { useState } from 'preact/hooks';
import { useStore, reviewLocalChange } from '../store';
import { serializeDmn } from '../engine';
import { moreTests } from '../explore';
import { chatHost } from '../chat-name';
import { analyse, choice, teach, type Lesson } from './teach';

interface Draft { inputs: number[]; answer: string }
export function TeachTable() {
  const s = useStore();
  const [name, setName] = useState('Delivery route');
  const [fields, setFields] = useState([{ name: 'Destination zone', values: 'Local, Regional' }, { name: 'Express delivery', values: 'false, true' }]);
  const [rows, setRows] = useState<Draft[]>([{ inputs: [0, 0], answer: 'Standard' }, { inputs: [0, 1], answer: 'Courier' }]);
  const [failure, setFailure] = useState('');
  function example(inputs = fields.map(() => 0)) { setRows([...rows, { inputs, answer: '' }]); }
  const options = fields.map((f) => f.values.split(',').map((v) => v.trim()));
  const check = () => {
    try {
      const lesson: Lesson = { name: name.trim(), fields: fields.map((f, i) => ({ name: f.name.trim(), values: options[i].map(choice) })),
        examples: rows.map((r) => ({ inputs: r.inputs.map((v, i) => choice(options[i][v] ?? '')), answer: choice(r.answer) })) };
      return { lesson, report: analyse(lesson) };
    } catch (e) { return { error: (e as Error).message }; }
  };
  const { report, error, lesson } = check();
  const closest = report?.contrasts[0];
  const preview = () => {
    if (!lesson) return;
    try {
      const draft = teach(s.model!, lesson);
      reviewLocalChange({ title: `New decision · ${lesson.name}`, description: `One rule and one test per example. ${draft.report.missing.length} combinations still have no rule.`,
        dmn: serializeDmn(draft.model), tests: moreTests(s.tests, draft.cases) });
    } catch (e) { setFailure((e as Error).message); }
  };
  return <section class="policy-section" data-teach onInput={() => setFailure('')}>
    <h3>Teach a table by example</h3>
    <p>Start with the sample below or enter your own choices. Use a new result name. An existing input with the same name and type can be reused. Give the answers you expect.</p>
    <label>Result name<input class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
    {fields.map((f, i) => <div class="exp-line">
      <label>Input {i + 1}<input class="input" value={f.name} onInput={(e) => setFields(fields.map((col, j) => i === j ? { ...col, name: e.currentTarget.value } : col))} /></label>
      <label>Choices, separated by commas<input class="input" value={f.values} onInput={(e) => setFields(fields.map((col, j) => i === j ? { ...col, values: e.currentTarget.value } : col))} /></label>
      <button class="btn ghost sm" aria-label={`Remove input ${i + 1}`} disabled={fields.length <= 1} onClick={() => {
        setFields(fields.filter((_, n) => n !== i)); setRows(rows.map((r) => ({ ...r, inputs: r.inputs.filter((_, n) => n !== i) })));
      }}>Remove</button>
    </div>)}
    <button class="btn outline sm" disabled={fields.length >= 6} onClick={() => {
      setFields([...fields, { name: `Input ${fields.length + 1}`, values: 'false, true' }]);
      setRows(rows.map((r) => ({ ...r, inputs: [...r.inputs, 0] })));
    }}>Add input</button>
    <div class="policy-scroll">
      <table class="cov-table" data-teach-examples>
        <thead><tr><th>Rule</th>{fields.map((f) => <th>{f.name}</th>)}<th>{name}</th><th /></tr></thead>
        <tbody>
          {rows.map((row, i) => <tr>
            <th>{i + 1}</th>
            {fields.map((f, j) => <td class={closest && [closest.left, closest.right].includes(i + 1) && closest.changes.includes(f.name) ? 'contrast' : ''}>
              <select class="input" aria-label={`Example ${i + 1} · ${f.name}`} value={row.inputs[j]} onChange={(e) => setRows(rows.map((r, k) =>
                i === k ? { ...r, inputs: r.inputs.map((v, n) => n === j ? Number(e.currentTarget.value) : v) } : r))}>
                {options[j].map((v, n) => <option value={n}>{v}</option>)}
              </select>
            </td>)}
            <td><input class="input" aria-label={`Answer ${i + 1}`} value={row.answer} onInput={(e) => setRows(rows.map((r, k) => i === k ? { ...r, answer: e.currentTarget.value } : r))} /></td>
            <td><button class="link" aria-label={`Remove example ${i + 1}`} disabled={rows.length <= 2} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <button class="btn outline sm" disabled={rows.length >= 256} onClick={() => example()}>Add example</button>
    {error && <p class="warn-text" role="alert">{error}</p>}
    {report && lesson && <>
      {report.conflicts.map((m) => <p role="alert" class="bad-text">{m}</p>)}
      {!report.conflicts.length && !closest && <p class="warn-text">Give two different answers to compare the examples.</p>}
      {closest && <p class="exp-report" data-contrast>Examples {closest.left} and {closest.right} give different answers. Compare <b>{closest.changes.join(', ')}</b>.</p>}
      <details class="policy-missing">
        <summary>{report.missing.length} of {report.total} combinations have no rule</summary>
        <p>There is no default. Select a combination to give its answer.</p>
        {report.missing.map((combination) => <button class="link" onClick={() => example(combination.map((v, i) => lesson.fields[i].values.indexOf(v)))}>
          {combination.map((v, i) => `${fields[i].name} = ${String(v)}`).join(' · ')}
        </button>)}
      </details>
      <p>The new table uses the UNIQUE hit policy. Each example gives one rule and one test. No rule is made for a case without an answer.</p>
    </>}
    {chatHost.readOnlyCompanions ? <p>Tests are read-only in this host.</p> :
      <button class="btn primary" disabled={!closest || !!report?.conflicts.length || !!s.proposal} onClick={preview}>Review table and tests</button>}
    {failure && <p role="alert" class="bad-text">{failure}</p>}
  </section>;
}
