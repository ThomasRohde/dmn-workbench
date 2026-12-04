/**
 * Values for people. A single value is text: no quotes, digit groups, a readable date, Yes and No.
 * A list or a group has four shapes (chips or lines, rows of name and value, a table), the same as in
 * the wizards. A tight place shows a summary such as "6 rows"; a click opens the value viewer.
 */
import { useState } from 'preact/hooks';
import { shapeOf, summarize, readable, readableText, type ValueShape, type ValueSummary } from '@dmn-workbench/wizard';
import { show } from '../describe';
import { toast } from '../store';
import { closeViewer, openViewer, setValueMode, useValues, type ViewerState } from '../value-viewer';
import { Dialog } from './Dialogs';
import { IconClose, IconCopy, IconGroup, IconList, IconTable } from './icons';

const SUMMARY_ICON = { table: IconTable, list: IconList, group: IconGroup } as const;

/** Draws a shape. `maxRows`: a longer table shows this many rows and a "Show all" link. */
export function Shape({ shape, maxRows = 0, nested = false }: { shape: ValueShape; maxRows?: number; nested?: boolean }) {
  const [all, setAll] = useState(false);
  switch (shape.kind) {
    case 'text':
      return <span class={`v v-${shape.tone || 'text'}`}>{shape.text}</span>;
    case 'chips':
      return <ul class="v-chips">{shape.items.map(i => <li class={i.tone ? `v-${i.tone}` : undefined}>{i.text}</li>)}</ul>;
    case 'lines':
      return <ul class="v-lines">{shape.items.map(i => <li>{i.text}</li>)}</ul>;
    case 'stack':
      return <div class="v-stack">{shape.items.map(i => <Shape shape={i} maxRows={maxRows} nested />)}</div>;
    case 'group':
      return (
        <dl class={`v-group${nested ? ' v-nested' : ''}`}>
          {shape.rows.map(r => (
            <div class={`v-row${r.wide ? ' v-row-wide' : ''}`} data-key={r.key}>
              <dt>{r.label}</dt>
              <dd><Shape shape={r.value} maxRows={maxRows} nested /></dd>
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
                {rows.map(r => <tr>{r.map((cell, i) => <td class={cell.kind === 'text' ? `v-${cell.tone || 'text'}` : undefined} data-col={shape.columns[i].key}><Shape shape={cell} nested /></td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {cut && <button type="button" class="link v-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${shape.rows.length} rows`}</button>}
        </div>
      );
    }
  }
}

/** A value in full, with the four shapes. */
export function ValueView({ json, maxRows }: { json: unknown; maxRows?: number }) {
  return <Shape shape={shapeOf(json)} maxRows={maxRows} />;
}

/** The exact FEEL text of a value. */
export const feelOf = (value: unknown): string => show(value, 0, true);

/** The text of a single value: for people, or as FEEL when the user chose that. */
export function valueText(json: unknown, feel: string, mode: 'readable' | 'feel'): string {
  return mode === 'feel' ? feel : readable(json);
}

interface CellProps {
  /** The value as plain JSON. */
  json: unknown;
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
}

/**
 * A value in a tight place. A single value is text. A list or a group is a button with a summary
 * ("6 rows") that opens the value viewer.
 */
export function ValueCell({ json, value, title, caption, preview = true, cls = 'val', max = 0 }: CellProps) {
  const { mode } = useValues();
  const summary = summarize(json);
  const raw = value === undefined ? json : value;
  if (!summary) {
    const feel = show(raw);
    const text = valueText(json, feel, mode);
    const cut = max > 0 && text.length > max;
    // the tooltip has the other form of the value, and the full text when the cell cuts it
    return <span class={cls} title={cut ? (mode === 'feel' ? feel : `${text}\n${feel}`) : mode === 'feel' ? undefined : feel}>{cut ? text.slice(0, max - 1) + '…' : text}</span>;
  }
  return <SummaryButton summary={summary} preview={preview} viewer={() => ({ title, caption, json, feel: feelOf(raw) })} />;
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
    if (!navigator.clipboard) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast('The clipboard cannot be used here. Select the text and copy it.', 'error');
  }
}

/** The window with the full value. One for the whole app. */
export function ValueViewer() {
  const { viewer, mode } = useValues();
  if (!viewer) return null;
  const summary = summarize(viewer.json);
  return (
    <Dialog label={`Value of ${viewer.title}`} cls="value-viewer" onClose={closeViewer}>
      <div class="dialog-head">
        <div class="vv-title">
          <h2>{viewer.title}</h2>
          {(summary || viewer.caption) && <p class="muted">{[summary?.count, viewer.caption].filter(Boolean).join(' · ')}</p>}
        </div>
        <span class="spacer" />
        <ModeSwitch />
        <button class="btn ghost icon" aria-label="Close" title="Close (Esc)" onClick={closeViewer}><IconClose /></button>
      </div>
      <div class="dialog-body" data-mode={mode}>
        {mode === 'readable' ? <ValueView json={viewer.json} /> : <pre class="v-raw" tabIndex={0}>{viewer.feel}</pre>}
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
