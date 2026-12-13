/**
 * Values for people. A single value is text: no quotes, digit groups, a readable date, Yes and No.
 * A list or a group has four shapes (chips or lines, rows of name and value, a table), the same as in
 * the wizards. A tight place shows a summary such as "6 rows"; a click opens the value viewer.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { shapeOf, summarize, readable, readableText, differences, pathKey, pathLabel, type Difference, type ValuePath, type ValueShape, type ValueSummary } from '@dmn-workbench/wizard';
import { matchesExpected } from '../tests-file';
import { show } from '../describe';
import * as engine from '../engine';
import { toast } from '../store';
import { closeViewer, openViewer, setValueMode, useValues, valueMode, type ValueMode, type ViewerState } from '../value-viewer';
import { Dialog } from './Dialogs';
import { clipboard } from '../windows';
import { IconClose, IconCopy, IconGroup, IconList, IconTable } from './icons';

const SUMMARY_ICON = { table: IconTable, list: IconList, group: IconGroup } as const;

interface ShapeProps {
  shape: ValueShape;
  /** A longer table shows this many rows and a "Show all" link. */
  maxRows?: number;
  nested?: boolean;
  /** The place of this shape inside the whole value. */
  path?: ValuePath;
  /** The places that differ from the other value (see `pathKey`). A place inside a marked place is marked too. */
  marks?: Set<string>;
}

const marked = (marks: Set<string> | undefined, path: ValuePath): boolean => {
  if (!marks?.size) return false;
  for (let n = path.length; n >= 0; n--) if (marks.has(pathKey(path.slice(0, n)))) return true;
  return false;
};

/** Draws a shape. */
export function Shape({ shape, maxRows = 0, nested = false, path = [], marks }: ShapeProps) {
  const [all, setAll] = useState(false);
  const diff = (p: ValuePath) => (marked(marks, p) ? ' v-diff' : '');
  switch (shape.kind) {
    case 'text':
      return <span class={`v v-${shape.tone || 'text'}${nested ? '' : diff(path)}`}>{shape.text}</span>;
    case 'chips':
      return <ul class="v-chips">{shape.items.map((i, n) => <li class={`${i.tone ? `v-${i.tone}` : ''}${diff([...path, n])}` || undefined}>{i.text}</li>)}</ul>;
    case 'lines':
      return <ul class="v-lines">{shape.items.map((i, n) => <li class={diff([...path, n]).trim() || undefined}>{i.text}</li>)}</ul>;
    case 'stack':
      return <div class="v-stack">{shape.items.map((i, n) => <div class={`v-item${i.kind === 'text' ? diff([...path, n]) : ''}`}><Shape shape={i} maxRows={maxRows} nested path={[...path, n]} marks={marks} /></div>)}</div>;
    case 'group':
      return (
        <dl class={`v-group${nested ? ' v-nested' : ''}`}>
          {shape.rows.map(r => (
            <div class={`v-row${r.wide ? ' v-row-wide' : ''}${r.value.kind === 'text' ? diff([...path, r.key]) : ''}`} data-key={r.key}>
              <dt>{r.label}</dt>
              <dd><Shape shape={r.value} maxRows={maxRows} nested path={[...path, r.key]} marks={marks} /></dd>
            </div>
          ))}
        </dl>
      );
    case 'table': {
      const cut = maxRows > 0 && shape.rows.length > maxRows;
      const rows = cut && !all ? shape.rows.slice(0, maxRows) : shape.rows;
      return (
        <div class="v-block" data-rows={shape.rows.length}>
          <div class="v-scroll" tabIndex={0} role="group" aria-label={`Table with ${shape.rows.length} rows`}>
            <table class="v-table">
              <thead><tr>{shape.columns.map(c => <th scope="col" class={c.numeric ? 'v-num' : undefined}>{c.label}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, n) => <tr>{r.map((cell, i) => { const at = [...path, n, shape.columns[i].key]; return <td class={cell.kind === 'text' ? `v-${cell.tone || 'text'}${diff(at)}` : undefined} data-col={shape.columns[i].key}><Shape shape={cell} nested path={at} marks={marks} /></td>; })}</tr>)}
              </tbody>
            </table>
          </div>
          {cut && <button type="button" class="link v-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${shape.rows.length} rows`}</button>}
        </div>
      );
    }
  }
}

/** A value in full, with the four shapes. `marks`: the places to mark as different. */
export function ValueView({ json, maxRows, marks }: { json: unknown; maxRows?: number; marks?: Set<string> }) {
  return <Shape shape={shapeOf(json)} maxRows={maxRows} marks={marks} />;
}

/** The places where the result of a test case is not what the case expects, by the rule of the tests. */
export const testDifferences = (expected: unknown, actual: unknown): Difference[] => differences(expected, actual, matchesExpected);

/** One difference as a sentence: "Row 2, Premium: the result is 8 001.28. The test case expects 7 950." */
export function differenceText(d: Difference): string {
  // a row of a table that only one side has
  const row = d.only && summarize(d.only === 'expected' ? d.expected : d.actual)?.icon === 'group';
  const label = pathLabel(d.path, row ? { value: 'Row' } : {});
  const at = label ? `${label}: ` : '';
  const say = (v: unknown) => summarize(v)?.count ?? readable(v);
  const text = row ? (d.only === 'expected' ? `${at}the test case expects this row. The result does not have it.` : `${at}the result has this row. The test case does not expect it.`)
    : d.only === 'expected' ? `${at}the test case expects ${say(d.expected)}. The result has no value here.`
    : d.only === 'actual' ? `${at}the result has ${say(d.actual)}. The test case expects no value here.`
    : `${at}the result is ${d.actual === undefined ? 'missing' : say(d.actual)}. The test case expects ${say(d.expected)}.`;
  return text[0].toUpperCase() + text.slice(1);
}

/** The exact FEEL text of a value. */
export const feelOf = (value: unknown): string => show(value, 0, true);

/** The text of a single value: for people, or as FEEL when the user chose that. */
export function valueText(json: unknown, feel: string, mode: 'readable' | 'feel'): string {
  return mode === 'feel' ? feel : readable(json);
}

/** A value of the engine as plain JSON. A value that is JSON already stays as it is. */
export const jsonOf = (value: unknown): unknown => {
  if (value === undefined) return undefined;
  try { return engine.toJson(value as never); } catch { return value; }
};

const cutAt = (text: string, max: number) => (max > 0 && text.length > max ? text.slice(0, max - 1) + '…' : text);

/** A value in one line of text, for a sentence or a label: a single value as text, a list or a group as its count ("6 rows"). */
export function lineText(value: unknown, max = 0, mode: ValueMode = valueMode()): string {
  const json = jsonOf(value);
  return summarize(json)?.count ?? cutAt(valueText(json, show(value), mode), max);
}

/** True for a list or a group: a value that does not fit in a sentence. */
export const isStructured = (value: unknown): boolean => summarize(jsonOf(value)) !== null;

interface InlineProps {
  /** The value of the engine, or a JSON value. */
  value: unknown;
  title: string;
  caption?: string;
  /** Cut the text of a single value after this many characters. */
  max?: number;
  /** Rows of a table to show before "Show all". */
  maxRows?: number;
  /** For a failed check of a test case: the expected value. The viewer then shows what differs. */
  expected?: unknown;
}

/**
 * A value in a place with room. A single value is text. A list or a group shows in full with its shape,
 * and a link opens it in the value viewer (with what differs, when the test case expects another value).
 */
export function ValueInline({ value, title, caption, max = 0, maxRows = 4, expected }: InlineProps) {
  const { mode } = useValues();
  const json = jsonOf(value);
  if (!summarize(json)) {
    const feel = show(value);
    const text = valueText(json, feel, mode);
    return <span class="v-one" title={mode === 'feel' && text.length <= (max || Infinity) ? undefined : feel}>{cutAt(text, max)}</span>;
  }
  const marks = expected === undefined ? undefined : new Set(testDifferences(expected, json).map(d => pathKey(d.path)));
  const open = (e: Event) => openViewer({ title, caption, json, feel: feelOf(value), ...(expected === undefined ? {} : { expected: { json: expected, feel: feelOf(expected) } }), returnTo: e.currentTarget as HTMLElement });
  return (
    <div class="v-inline">
      {mode === 'readable' ? <ValueView json={json} maxRows={maxRows} marks={marks} /> : <span class="v-feel">{cutAt(show(value), 240)}</span>}
      <button type="button" class="link small v-open" onClick={open}>{expected === undefined ? 'Open in the viewer' : 'Show what differs'}</button>
    </div>
  );
}

interface CellProps {
  /** The value as plain JSON. Left out: it is made from `value`. */
  json?: unknown;
  /** The FEEL value of the engine when there is one, else the JSON value. For the FEEL text. */
  value?: unknown;
  /** The name of the value, for the viewer. */
  title: string;
  caption?: string;
  /** Show the first values after the count when there is room. */
  preview?: boolean;
  /** Cut the text of a single value after this many characters. The full text is in the tooltip. */
  max?: number;
  cls?: string;
  /** For a failed check of a test case: the expected value. The viewer then shows what differs. */
  expected?: unknown;
}

/**
 * A value in a tight place. A single value is text. A list or a group is a button with a summary
 * ("6 rows") that opens the value viewer.
 */
export function ValueCell({ json, value, title, caption, preview = true, cls = 'val', max = 0, expected }: CellProps) {
  const { mode } = useValues();
  if (json === undefined) json = jsonOf(value);
  const summary = summarize(json);
  const raw = value === undefined ? json : value;
  if (!summary) {
    const feel = show(raw);
    const text = valueText(json, feel, mode);
    const cut = max > 0 && text.length > max;
    // the tooltip has the other form of the value, and the full text when the cell cuts it
    return <span class={cls} title={cut ? (mode === 'feel' ? feel : `${text}\n${feel}`) : mode === 'feel' ? undefined : feel}>{cut ? text.slice(0, max - 1) + '…' : text}</span>;
  }
  return <SummaryButton summary={summary} preview={preview} viewer={() => ({ title, caption, json, feel: feelOf(raw), ...(expected === undefined ? {} : { expected: { json: expected, feel: feelOf(expected) } }) })} />;
}

export function SummaryButton({ summary, viewer, preview = true }: { summary: ValueSummary; viewer: () => ViewerState; preview?: boolean }) {
  const Icon = SUMMARY_ICON[summary.icon];
  const open = (e: Event) => { e.stopPropagation(); openViewer({ ...viewer(), returnTo: e.currentTarget as HTMLElement }); };
  return (
    <button type="button" class="vsum" data-shape={summary.icon} title="Show the full value" onClick={open}
      onDblClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}>
      <Icon />
      <span class="n">{summary.count}</span>
      {preview && summary.preview && <span class="pv">{summary.preview}</span>}
    </button>
  );
}

/** The switch between the view for people and the FEEL text. The browser keeps the choice. */
export function ModeSwitch() {
  const { mode } = useValues();
  return (
    <span class="seg" role="group" aria-label="How to show values">
      <button type="button" aria-pressed={mode === 'readable'} onClick={() => setValueMode('readable')}>Readable</button>
      <button type="button" aria-pressed={mode === 'feel'} onClick={() => setValueMode('feel')}>FEEL</button>
    </span>
  );
}

async function copy(text: string, done: string) {
  try {
    const board = clipboard();
    if (!board) throw new Error('no clipboard');
    await board.writeText(text);
    toast(done);
  } catch {
    toast('The clipboard cannot be used here. Select the text and copy it.', 'error');
  }
}

/** Keep common fields in the same order. Do not invent expectations for omitted fields. */
function orderLike(expected: unknown, actual: unknown): unknown {
  if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object') return expected;
  if (Array.isArray(expected)) return Array.isArray(actual) ? expected.map((v, i) => orderLike(v, actual[i])) : expected;
  if (Array.isArray(actual)) return expected;
  const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
  return Object.fromEntries([...keys].filter(k => Object.hasOwn(expected, k)).map(k =>
    [k, orderLike((expected as Record<string, unknown>)[k], (actual as Record<string, unknown>)[k])]));
}

/** Keep the path in view while both long values scroll to the changed field. */
function FailedValue({ viewer, diffs }: { viewer: ViewerState; diffs: Difference[] }) {
  const [index, setIndex] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const expected = useMemo(() => orderLike(viewer.expected!.json, viewer.json), [viewer]);
  const current = diffs[index] ?? diffs[0];
  const marks = new Set([pathKey(current.path)]);
  useLayoutEffect(() => {
    for (const section of panel.current?.querySelectorAll('section') ?? []) {
      const field = section.querySelector<HTMLElement>('.v-diff');
      if (field) field.scrollIntoView({ block: 'center', inline: 'nearest' });
      else section.scrollTop = 0;
    }
  }, [index, viewer]);
  return <Dialog label={`Difference in ${viewer.title}`} cls="value-viewer vv-failed" onClose={closeViewer}>
    <div class="dialog-head">
      <div class="vv-title"><h2>{viewer.title}</h2><p class="muted">{viewer.caption}</p></div>
      <span class="spacer" />
      <button class="btn ghost icon" aria-label="Close" onClick={closeViewer}><IconClose /></button>
    </div>
    <div class="vv-location" role="status">
      <b>Difference {index + 1} of {diffs.length}</b> · {differenceText(current)}
    </div>
    <div class="dialog-body vv-pair" ref={panel}>
      <section aria-label="Result"><h3 class="vv-part">Result</h3>
        {viewer.json === undefined ? 'Missing' : <ValueView json={viewer.json} marks={marks} />}
      </section>
      <section aria-label="The test case expects"><h3 class="vv-part">The test case expects</h3>
        <ValueView json={expected} marks={marks} />
      </section>
    </div>
    <div class="dialog-foot">
      {diffs.length > 1 && <>
        <button class="btn sm" disabled={!index} onClick={() => setIndex(index - 1)}>Previous difference</button>
        <button class="btn sm" disabled={index === diffs.length - 1} onClick={() => setIndex(index + 1)}>Next difference</button>
      </>}
      <span class="spacer" />
      <button class="btn sm outline" onClick={() => openViewer({ ...viewer, firstDifference: false })}>Full comparison</button>
      <button class="btn sm primary" data-autofocus onClick={closeViewer}>Close</button>
    </div>
  </Dialog>;
}

/** The window with the full value. One for the whole app. */
export function ValueViewer() {
  const { viewer, mode } = useValues();
  if (!viewer) return null;
  const summary = summarize(viewer.json);
  const exp = viewer.expected;
  const diffs = exp ? testDifferences(exp.json, viewer.json) : [];
  if (exp && viewer.firstDifference) {
    // A missing decision can fail even when the expected value is null.
    return <FailedValue viewer={viewer} diffs={diffs.length ? diffs : [{ path: [], expected: exp.json, actual: viewer.json }]} />;
  }
  const marks = new Set(diffs.map(d => pathKey(d.path)));
  return (
    <Dialog label={`Value of ${viewer.title}`} cls="value-viewer" onClose={closeViewer}>
      <div class="dialog-head">
        <div class="vv-title">
          <h2>{viewer.title}</h2>
          {(summary || viewer.caption) && <p class="muted">{[summary?.count, viewer.caption].filter(Boolean).join(' · ')}</p>}
        </div>
        {exp && <span class={`pill ${diffs.length ? 'bad' : 'ok'}`}>{diffs.length === 0 ? 'As expected' : diffs.length === 1 ? '1 value differs' : `${diffs.length} values differ`}</span>}
        <span class="spacer" />
        <ModeSwitch />
        <button class="btn ghost icon" aria-label="Close" title="Close (Esc)" onClick={closeViewer}><IconClose /></button>
      </div>
      <div class="dialog-body" data-mode={mode}>
        {!exp ? (mode === 'readable' ? <ValueView json={viewer.json} /> : <pre class="v-raw" tabIndex={0}>{viewer.feel}</pre>) : <>
          <div class="vv-pair">
            <section aria-label="Result">
              <h3 class="vv-part">Result</h3>
              {mode === 'readable' ? <ValueView json={viewer.json} marks={marks} /> : <pre class="v-raw" tabIndex={0}>{viewer.feel}</pre>}
            </section>
            <section aria-label="The test case expects">
              <h3 class="vv-part">The test case expects</h3>
              {mode === 'readable' ? <ValueView json={exp.json} marks={marks} /> : <pre class="v-raw" tabIndex={0}>{exp.feel}</pre>}
            </section>
          </div>
          {diffs.length > 0 && <ul class="vv-diffs">{diffs.slice(0, 6).map(d => <li>{differenceText(d)}</li>)}{diffs.length > 6 && <li class="muted">And {diffs.length - 6} more.</li>}</ul>}
        </>}
      </div>
      <div class="dialog-foot">
        <button class="btn sm" data-autofocus onClick={() => copy(mode === 'readable' ? readableText(viewer.json) : viewer.feel, mode === 'readable' ? 'The value is on the clipboard, as text.' : 'The value is on the clipboard, as FEEL.')}><IconCopy /> {mode === 'readable' ? 'Copy as text' : 'Copy as FEEL'}</button>
        <button class="btn sm" onClick={() => copy(JSON.stringify(viewer.json, null, 2), 'The value is on the clipboard, as JSON.')}>Copy as JSON</button>
        <span class="spacer" />
        <button class="btn sm primary" onClick={closeViewer}>Close</button>
      </div>
    </Dialog>
  );
}
