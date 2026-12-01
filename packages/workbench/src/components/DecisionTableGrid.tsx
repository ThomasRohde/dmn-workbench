/**
 * The decision table grid. Built for the keyboard: arrows move, Enter or F2 edits, Tab goes on,
 * Esc cancels. Only the active cell has a live CodeMirror editor; the other cells are plain text.
 */
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DecisionTable, DmnModel, Issue, TableRule, TableTrace } from '../engine';
import { checkFeel } from '../engine';
import { createFeelEditor, highlightFeel, type FeelMode } from '../feel-editor';
import {
  addColumn, allowedList, insertRule, moveColumn, moveItem, removeColumn, scopeNamesOnly, typeNames, typeOfExpression,
  type ColumnPart, type ScopeName,
} from '../model-ops';
import { show, toast, openAsk } from '../store';
import { IconCheck, IconCopy, IconDown, IconLeft, IconPlus, IconRight, IconTrash, IconUp } from './icons';

interface Col { part: ColumnPart; i: number }
interface Pos { r: number; c: number }
type EditorKind = 'feel-expression' | 'feel-unary' | 'text' | 'type';
const HEAD = -2, TYPE = -1;
/** From this number of rules on, only the rules near the visible part are drawn. All rows then have one fixed height. */
const BIG = 80, ROW = 41;

export interface GridProps {
  model: DmnModel;
  elementId: string;
  table: DecisionTable;
  scope: ScopeName[];
  issues: Issue[];
  trace?: TableTrace;
  readOnly?: boolean;
  /** Rows that a proposal adds or changes. */
  marks?: Map<number, 'added' | 'changed'>;
  /** Rules that a proposal removes, by the row number that they stand before (the number of rules = at the end). */
  removed?: Map<number, TableRule[]>;
  /** Rules to point out, for example the rules of an overlap. */
  flagged?: Set<number>;
  /** A nested table inside a boxed expression: no "ask Copilot" link, and it scrolls with the page it is in. */
  nested?: boolean;
  valueOf?: (path: string[]) => string | undefined;
  /** Change the table as one undo step. Return a text to stop with an error. */
  mutate: (label: string, fn: (t: DecisionTable) => string | null | void, key?: string) => void;
}

function CellEditor(props: {
  kind: EditorKind; initial: string; selectAll: boolean; scope: ScopeName[]; names: string[]; literals: string[]; types: string[];
  valueOf?: (path: string[]) => string | undefined; label: string;
  onDone: (text: string | null, how: 'enter' | 'tab' | 'shift-tab' | 'blur') => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const finish = (text: string | null, how: 'enter' | 'tab' | 'shift-tab' | 'blur') => { if (done.current) return; done.current = true; props.onDone(text, how); };
  const isFeel = props.kind === 'feel-expression' || props.kind === 'feel-unary';
  useLayoutEffect(() => {
    if (!isFeel) return;
    const mode: FeelMode = props.kind === 'feel-unary' ? 'unaryTests' : 'expression';
    const view = createFeelEditor({
      parent: host.current!, doc: props.initial, mode, multiline: false, selectAll: props.selectAll, ariaLabel: props.label,
      scope: () => props.scope, valueOf: props.valueOf, literals: () => props.literals,
      lint: text => (mode === 'unaryTests' && (text.trim() === '' || text.trim() === '-') ? [] : checkFeel(text, { mode, names: props.names })),
      onCommit: finish, onCancel: () => finish(null, 'enter'),
    });
    view.focus();
    return () => { done.current = true; view.destroy(); };
  }, []);
  if (isFeel) return <div class="cell-editor" ref={host} />;
  const listId = props.kind === 'type' ? 'dt-types' : undefined;
  return (
    <>
      <input class="cell-input" aria-label={props.label} list={listId} defaultValue={props.initial}
        ref={el => { if (el && !(el as any)._f) { (el as any)._f = 1; el.focus(); if (props.selectAll) el.select(); else el.setSelectionRange(el.value.length, el.value.length); } }}
        onKeyDown={e => {
          const v = (e.target as HTMLInputElement).value;
          if (e.key === 'Enter') { e.preventDefault(); finish(v, 'enter'); }
          else if (e.key === 'Tab') { e.preventDefault(); finish(v, e.shiftKey ? 'shift-tab' : 'tab'); }
          else if (e.key === 'Escape') { e.preventDefault(); finish(null, 'enter'); }
          e.stopPropagation();
        }}
        onBlur={e => finish((e.target as HTMLInputElement).value, 'blur')} />
      {listId && <datalist id={listId}>{props.types.map(t => <option value={t} />)}</datalist>}
    </>
  );
}

export function DecisionTableGrid({ model, elementId, table, scope, issues, trace, readOnly, marks, removed, flagged, nested, valueOf, mutate }: GridProps) {
  const cols = useMemo<Col[]>(() => [
    ...table.inputs.map((_, i) => ({ part: 'input' as const, i })),
    ...table.outputs.map((_, i) => ({ part: 'output' as const, i })),
    ...table.annotations.map((_, i) => ({ part: 'annotation' as const, i })),
  ], [table.inputs.length, table.outputs.length, table.annotations.length]);
  const names = useMemo(() => scopeNamesOnly(scope), [scope]);
  const [active, setActive] = useState<Pos>({ r: 0, c: 0 });
  const [editing, setEditing] = useState<(Pos & { initial?: string }) | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const rows = table.rules.length;

  // keep the active cell inside the table when rows or columns go away, or another table is shown
  const a: Pos = { r: Math.min(Math.max(active.r, HEAD), rows - 1), c: Math.min(Math.max(active.c, 0), Math.max(cols.length - 1, 0)) };
  useEffect(() => { setEditing(null); setActive({ r: rows ? 0 : HEAD, c: 0 }); }, [elementId]);
  // a large table draws only the rules near the visible part
  const big = rows > BIG && !removed?.size;
  const [win, setWin] = useState<[number, number]>([0, 60]);
  const startRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!big) return;
    const scroller = gridRef.current?.closest('.focus') as HTMLElement | null;
    if (!scroller) return;
    const calc = () => {
      const anchor = startRef.current;
      if (!anchor) return;
      const top = anchor.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const from = Math.max(0, Math.floor(-top / ROW) - 12);
      const to = Math.min(rows, Math.max(from + 20, Math.ceil((scroller.clientHeight - top) / ROW) + 12));
      setWin(w => (w[0] === from && w[1] === to ? w : [from, to]));
    };
    calc();
    scroller.addEventListener('scroll', calc, { passive: true });
    const ro = new ResizeObserver(calc);
    ro.observe(scroller);
    return () => { scroller.removeEventListener('scroll', calc); ro.disconnect(); };
  }, [big, rows]);
  const [from, to] = big ? [Math.min(win[0], Math.max(0, rows - 1)), Math.min(win[1], rows)] : [0, rows];

  useEffect(() => {
    const cellEl = gridRef.current?.querySelector(`[data-r="${a.r}"][data-c="${a.c}"]`);
    if (cellEl) { cellEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; }
    // the active rule is outside the part that is drawn: scroll there, the rows follow
    const scroller = gridRef.current?.closest('.focus') as HTMLElement | null;
    if (big && a.r >= 0 && scroller && startRef.current) {
      const top = startRef.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top + a.r * ROW;
      scroller.scrollTop += top - scroller.clientHeight / 2;
    }
  }, [a.r, a.c]);

  const text = (r: number, col: Col): string | null => {
    if (r === HEAD) return col.part === 'input' ? table.inputs[col.i].expression.text : col.part === 'output' ? (table.outputs[col.i].name ?? table.outputs[col.i].label ?? '') : table.annotations[col.i].name;
    if (r === TYPE) return col.part === 'input' ? (table.inputs[col.i].expression.typeRef ?? '') : col.part === 'output' ? (table.outputs[col.i].typeRef ?? '') : null;
    const rule = table.rules[r];
    return col.part === 'input' ? (rule.inputEntries[col.i]?.text ?? '') : col.part === 'output' ? (rule.outputEntries[col.i]?.text ?? '') : (rule.annotationEntries[col.i] ?? '');
  };
  const kindOf = (r: number, col: Col): EditorKind => (r === TYPE ? 'type' : r === HEAD ? (col.part === 'input' ? 'feel-expression' : 'text') : col.part === 'input' ? 'feel-unary' : col.part === 'output' ? 'feel-expression' : 'text');
  const write = (r: number, col: Col, value: string) => {
    if (text(r, col) === value) return;
    mutate('Edit cell', t => {
      if (r === HEAD) {
        if (col.part === 'input') t.inputs[col.i].expression.text = value;
        else if (col.part === 'output') { t.outputs[col.i].name = value || undefined; }
        else t.annotations[col.i].name = value;
      } else if (r === TYPE) {
        if (col.part === 'input') t.inputs[col.i].expression.typeRef = value.trim() || undefined;
        else if (col.part === 'output') t.outputs[col.i].typeRef = value.trim() || undefined;
      } else {
        const rule = t.rules[r];
        if (col.part === 'input') rule.inputEntries[col.i].text = value.trim() === '' ? '-' : value;
        else if (col.part === 'output') rule.outputEntries[col.i].text = value;
        else { while (rule.annotationEntries.length <= col.i) rule.annotationEntries.push(''); rule.annotationEntries[col.i] = value; }
      }
    });
  };
  const selectable = (r: number, c: number) => r >= HEAD && r < rows && c >= 0 && c < cols.length && text(r, cols[c]) !== null;
  const move = (dr: number, dc: number, from: Pos = a): Pos => {
    let r = from.r + dr, c = from.c + dc;
    if (dc && (c < 0 || c >= cols.length)) { // wrap to the next or previous row
      c = c < 0 ? cols.length - 1 : 0; r += dc > 0 ? 1 : -1;
    }
    while (r >= HEAD && r < rows && !selectable(r, c)) r += dr || (dc > 0 ? 1 : -1);
    return selectable(r, c) ? { r, c } : from;
  };
  const focusGrid = () => gridRef.current?.focus({ preventScroll: true });
  const startEdit = (pos: Pos, initial?: string) => { if (!readOnly && selectable(pos.r, pos.c)) { setActive(pos); setEditing({ ...pos, initial }); } };
  const finishEdit = (value: string | null, how: 'enter' | 'tab' | 'shift-tab' | 'blur') => {
    const pos = editing;
    if (!pos) return;
    setEditing(null);
    if (value !== null) write(pos.r, cols[pos.c], value);
    if (how === 'blur') return;
    if (value !== null) setActive(how === 'tab' ? move(0, 1, pos) : how === 'shift-tab' ? move(0, -1, pos) : move(1, 0, pos));
    focusGrid();
  };

  // ---------------------------------------------------------------- rule and column commands

  const ruleCmd = {
    add: (below = true) => { const at = a.r >= 0 ? a.r + (below ? 1 : 0) : rows; mutate('Add rule', t => insertRule(t, at)); setActive({ r: at, c: a.r >= 0 ? a.c : 0 }); focusGrid(); },
    copy: () => { if (a.r < 0) return; mutate('Copy rule', t => insertRule(t, a.r + 1, a.r)); setActive({ r: a.r + 1, c: a.c }); },
    remove: () => { if (a.r < 0) return; mutate('Delete rule', t => { t.rules.splice(a.r, 1); }); setActive({ r: Math.min(a.r, rows - 2) < 0 ? HEAD : Math.min(a.r, rows - 2), c: a.c }); },
    move: (d: number) => { if (a.r < 0 || a.r + d < 0 || a.r + d >= rows) return; mutate('Move rule', t => { moveItem(t.rules, a.r, a.r + d); }); setActive({ r: a.r + d, c: a.c }); },
  };
  const col = cols[a.c];
  const colCmd = {
    add: (part: ColumnPart) => {
      const at = col?.part === part ? col.i + 1 : undefined;
      mutate(`Add ${part === 'annotation' ? 'note' : part} column`, t => addColumn(t, part, at));
      const newIndex = (part === 'input' ? 0 : part === 'output' ? table.inputs.length : table.inputs.length + table.outputs.length) + (at ?? (part === 'input' ? table.inputs.length : part === 'output' ? table.outputs.length : table.annotations.length));
      setActive({ r: HEAD, c: newIndex });
      setTimeout(() => setEditing({ r: HEAD, c: newIndex }), 0);
    },
    remove: () => { if (col) mutate('Delete column', t => removeColumn(t, col.part, col.i)); },
    move: (d: number) => { if (!col) return; const n = col.part === 'input' ? table.inputs.length : col.part === 'output' ? table.outputs.length : table.annotations.length; if (col.i + d < 0 || col.i + d >= n) return; mutate('Move column', t => { moveColumn(t, col.part, col.i, col.i + d); }); setActive({ r: a.r, c: a.c + d }); },
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing || e.target !== gridRef.current) return;
    const mod = e.ctrlKey || e.metaKey;
    const go = (p: Pos) => { e.preventDefault(); setActive(p); };
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); if (!readOnly) ruleCmd.move(e.key === 'ArrowUp' ? -1 : 1); return; }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); if (!readOnly) colCmd.move(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.altKey && e.key === 'Delete') { e.preventDefault(); if (!readOnly) ruleCmd.remove(); return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); if (!readOnly) ruleCmd.add(!e.shiftKey); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (!readOnly) ruleCmd.copy(); return; }
    if (mod && e.key.toLowerCase() === 'c') { const v = text(a.r, cols[a.c]); if (v !== null) navigator.clipboard?.writeText(v).catch(() => {}); return; }
    if (mod && e.key.toLowerCase() === 'x' && !readOnly) { const v = text(a.r, cols[a.c]); if (v !== null) { navigator.clipboard?.writeText(v).catch(() => {}); write(a.r, cols[a.c], ''); } return; }
    if (mod && e.key.toLowerCase() === 'v' && !readOnly) { e.preventDefault(); navigator.clipboard?.readText().then(v => write(a.r, cols[a.c], v.replace(/\r?\n/g, ' ').trim())).catch(() => toast('The clipboard cannot be read here. Press Enter and paste in the cell.', 'error')); return; }
    if (mod || e.altKey) return;
    switch (e.key) {
      case 'ArrowUp': return go(move(-1, 0));
      case 'ArrowDown': return go(move(1, 0));
      case 'ArrowLeft': return go(a.c > 0 ? move(0, -1) : a);
      case 'ArrowRight': return go(a.c < cols.length - 1 ? move(0, 1) : a);
      case 'Home': return go({ r: a.r, c: 0 });
      case 'End': return go(selectable(a.r, cols.length - 1) ? { r: a.r, c: cols.length - 1 } : a);
      case 'PageUp': return go({ r: rows ? 0 : HEAD, c: a.c });
      case 'PageDown': return go({ r: rows ? rows - 1 : HEAD, c: a.c });
      case 'Tab': { const next = move(0, e.shiftKey ? -1 : 1); if (next.r === a.r && next.c === a.c) return; return go(next); }
      case 'Enter': case 'F2': e.preventDefault(); return startEdit(a);
      case 'Delete': case 'Backspace': e.preventDefault(); if (!readOnly && a.r !== TYPE) write(a.r, cols[a.c], ''); else if (!readOnly) write(a.r, cols[a.c], ''); return;
      default:
        if (e.key.length === 1 && !readOnly) { e.preventDefault(); startEdit(a, e.key); }
    }
  };

  // ---------------------------------------------------------------- render

  const issueAt = (r: number, c: Col) => issues.find(i => i.cell && i.cell.column === c.i && (
    (r === HEAD && c.part === 'input' && i.cell.part === 'inputExpression') || (r >= 0 && i.cell.rule === r && i.cell.part === c.part)));
  const literalsFor = (c: Col): string[] => {
    const type = c.part === 'input' ? (table.inputs[c.i].expression.typeRef ?? typeOfExpression(scope, table.inputs[c.i].expression.text)) : c.part === 'output' ? (table.outputs[c.i].typeRef ?? (table.outputs.length === 1 ? (model.drgElements.find(e => e.id === elementId) as any)?.variable?.typeRef : undefined)) : undefined;
    const own = c.part === 'input' ? table.inputs[c.i].inputValues?.text : c.part === 'output' ? table.outputs[c.i].outputValues?.text : undefined;
    return (allowedList(model, type, own) ?? []).map(v => (typeof v === 'string' ? JSON.stringify(v) : String(v)));
  };
  const labelFor = (r: number, c: Col) => {
    const head = c.part === 'input' ? table.inputs[c.i].expression.text || `input ${c.i + 1}` : c.part === 'output' ? (table.outputs[c.i].name ?? `output ${c.i + 1}`) : table.annotations[c.i].name || 'note';
    return r === HEAD ? `Column ${head}` : r === TYPE ? `Type of ${head}` : `Rule ${r + 1}, ${head}`;
  };
  const template = `44px ${table.inputs.map(() => 'minmax(132px, 1.3fr)').join(' ')} ${table.outputs.map(() => 'minmax(120px, 1fr)').join(' ')} ${table.annotations.map(() => 'minmax(120px, 1.1fr)').join(' ')}`;
  const types = useMemo(() => typeNames(model), [model.itemDefinitions]);
  const activeIssue = a.r >= HEAD && cols[a.c] ? issueAt(a.r, cols[a.c]) : undefined;

  const cell = (r: number, c: number) => {
    const column = cols[c];
    const value = text(r, column);
    const isActive = a.r === r && a.c === c;
    const isEditing = editing?.r === r && editing?.c === c;
    const kind = kindOf(r, column);
    const issue = issueAt(r, column);
    const inferred = r === TYPE && !value ? (column.part === 'input' ? typeOfExpression(scope, table.inputs[column.i].expression.text) : column.part === 'output' && table.outputs.length === 1 ? (model.drgElements.find(e => e.id === elementId) as any)?.variable?.typeRef : undefined) : undefined;
    const cls = ['cell', 'p-' + column.part, r === HEAD ? 'head' : r === TYPE ? 'type' : 'body', isActive ? 'active' : '', isEditing ? 'editing' : '', issue ? 'err' : '', column.i === 0 ? 'first' : ''].join(' ');
    let content;
    if (isEditing) {
      content = <CellEditor kind={kind} initial={editing!.initial ?? value ?? ''} selectAll={editing!.initial === undefined} scope={scope} names={names} literals={r >= 0 ? literalsFor(column) : []} types={types} valueOf={valueOf} label={labelFor(r, column)} onDone={finishEdit} />;
    } else if (value === null) {
      content = null;
    } else if (r === TYPE) {
      const live = trace && column.part === 'input' ? show(trace.inputValues[column.i], 22) : undefined;
      content = <><span class={value ? '' : 'inferred'}>{value || inferred || 'Any'}</span>{live !== undefined && <span class="live-val" title="Value in the selected test case">{live}</span>}</>;
    } else if (kind === 'text') {
      content = value ? <span class="plain">{value}</span> : r === HEAD ? <span class="placeholder">Name</span> : null;
    } else if (r >= 0 && column.part === 'input' && (value.trim() === '-' || value.trim() === '')) {
      content = <span class="any" title="Any value">-</span>;
    } else if (!value) {
      content = <span class="placeholder">{r === HEAD ? 'Expression' : ''}</span>;
    } else {
      content = highlightFeel(value, kind === 'feel-unary' ? 'unaryTests' : 'expression', names).map(p => (p.cls ? <span class={p.cls}>{p.text}</span> : p.text));
    }
    return (
      <div key={`${r}:${c}`} role={r < 0 ? 'columnheader' : 'gridcell'} class={cls} data-r={r} data-c={c} aria-selected={isActive} title={issue?.message}
        aria-label={isEditing ? undefined : `${labelFor(r, column)}: ${value || 'empty'}${issue ? '. Error: ' + issue.message : ''}`}
        onMouseDown={e => { if (isEditing) return; if (value === null) return; e.preventDefault(); setEditing(null); setActive({ r, c }); focusGrid(); }}
        onDblClick={() => { if (!isEditing) startEdit({ r, c }); }}>
        {content}
      </div>
    );
  };

  /** A rule that the open proposal takes out: shown struck through, in the proposal colour. It cannot be selected. */
  const removedRow = (gone: TableRule) => (
    <div role="row" class="dt-row prop-removed" key={'gone:' + (gone.id ?? gone.inputEntries.map(c => c.text).join('|'))} aria-label="Rule that the proposal removes">
      <div class="idx" title="The proposal removes this rule">−</div>
      {cols.map((column, c) => {
        const value = column.part === 'input' ? gone.inputEntries[column.i]?.text : column.part === 'output' ? gone.outputEntries[column.i]?.text : gone.annotationEntries[column.i];
        return <div key={c} role="gridcell" class={`cell body gone p-${column.part}${column.i === 0 ? ' first' : ''}`}><span>{value || (column.part === 'input' ? '-' : '')}</span></div>;
      })}
    </div>
  );

  const groupHead = (label: string, part: ColumnPart, span: number) => span > 0 && <div class={`group p-${part}`} style={{ gridColumn: `span ${span}` }}>{label}</div>;

  return (
    <div class={`dt-wrap${readOnly ? ' read-only' : ''}`}>
      {!readOnly && (
        <div class="dt-toolbar" role="toolbar" aria-label="Table tools">
          <span class="tb-group">
          <button class="btn ghost sm" onClick={() => ruleCmd.add(true)} title="Add a rule below (Ctrl Enter)"><IconPlus />Rule</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('input')} title="Add an input column"><IconPlus />Input</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('output')} title="Add an output column"><IconPlus />Output</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('annotation')} title="Add a note column"><IconPlus />Note</button>
          </span>
          <span class="tb-group"><span class="tb-label">Rule</span>
          <button class="btn ghost sm icon" disabled={a.r <= 0} onClick={() => ruleCmd.move(-1)} aria-label="Move rule up" title="Move rule up (Alt ↑)"><IconUp /></button>
          <button class="btn ghost sm icon" disabled={a.r < 0 || a.r >= rows - 1} onClick={() => ruleCmd.move(1)} aria-label="Move rule down" title="Move rule down (Alt ↓)"><IconDown /></button>
          <button class="btn ghost sm icon" disabled={a.r < 0} onClick={ruleCmd.copy} aria-label="Copy rule" title="Copy rule (Ctrl D)"><IconCopy /></button>
          <button class="btn ghost sm icon" disabled={a.r < 0} onClick={ruleCmd.remove} aria-label="Delete rule" title="Delete rule (Alt Del)"><IconTrash /></button>
          </span>
          <span class="tb-group"><span class="tb-label">Column</span>
          <button class="btn ghost sm icon" disabled={!col || col.i === 0} onClick={() => colCmd.move(-1)} aria-label="Move column left" title="Move column left (Alt ←)"><IconLeft /></button>
          <button class="btn ghost sm icon" disabled={!col} onClick={() => colCmd.move(1)} aria-label="Move column right" title="Move column right (Alt →)"><IconRight /></button>
          <button class="btn ghost sm icon" disabled={!col || (col.part === 'output' && table.outputs.length === 1)} onClick={colCmd.remove} aria-label="Delete column" title="Delete column"><IconTrash /></button>
          </span>
        </div>
      )}
      <div class="dt-scroll">
        <div class={`dt${big ? ' big' : ''}`} role="grid" aria-label="Decision table" aria-rowcount={rows + 2} tabIndex={0} ref={gridRef} onKeyDown={onKeyDown} style={{ gridTemplateColumns: template }}>
          <div class="group corner" />
          {groupHead('When', 'input', table.inputs.length)}
          {groupHead(table.inputs.length ? 'Then' : 'Result', 'output', table.outputs.length)}
          {groupHead('Notes', 'annotation', table.annotations.length)}
          <div class="idx head" />
          {cols.map((_, c) => cell(HEAD, c))}
          <div class="idx type" />
          {cols.map((_, c) => cell(TYPE, c))}
          {big && <div class="dt-gap" ref={startRef} style={{ height: `${from * ROW}px` }} aria-hidden="true" />}
          {table.rules.slice(from, to).map((rule, k) => {
            const r = from + k;
            const hit = trace?.selectedRules.includes(r) ? 'hit' : trace?.matchedRules.includes(r) ? 'hit-other' : '';
            const mark = marks?.get(r);
            const flag = flagged?.has(r);
            return (
              <Fragment key={rule.id ?? r}>
                {removed?.get(r)?.map(gone => removedRow(gone))}
                <div role="row" aria-rowindex={r + 3} class={`dt-row ${hit} ${mark ? 'prop-' + mark : ''}${flag ? ' flag' : ''}${a.r === r ? ' current' : ''}`}>
                  <div class="idx" onMouseDown={e => { e.preventDefault(); setEditing(null); setActive({ r, c: a.c }); focusGrid(); }} title={hit === 'hit' ? 'This rule gives the result for the selected test case' : hit ? 'This rule matches too' : mark ? 'Proposed' : flag ? 'One of the rules that overlap' : undefined}>
                    {hit === 'hit' ? <IconCheck /> : mark === 'added' ? '+' : r + 1}
                  </div>
                  {cols.map((_, c) => cell(r, c))}
                </div>
              </Fragment>
            );
          })}
          {removed?.get(rows)?.map(gone => removedRow(gone))}
          {big && <div class="dt-gap" style={{ height: `${(rows - to) * ROW}px` }} aria-hidden="true" />}
        </div>
      </div>
      {!rows && <p class="dt-empty">This table has no rules. {!readOnly && <button class="link" onClick={() => ruleCmd.add(true)}>Add the first rule</button>}</p>}
      {activeIssue && (
        <p class="dt-issue" role="status">
          <span><b>{labelFor(a.r, cols[a.c])}.</b> {activeIssue.message}</span>
          {!nested && !readOnly && <button class="link" onClick={() => openAsk({ elementId, issue: `${labelFor(a.r, cols[a.c])}: ${activeIssue.message}`, preset: 'fix' })}>Ask Copilot to fix this</button>}
        </p>
      )}
    </div>
  );
}
