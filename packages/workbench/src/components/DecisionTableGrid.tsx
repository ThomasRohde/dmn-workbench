/**
 * The decision table grid, in the standard DMN notation ("rules as rows"): the table name in a title cell,
 * the hit indicator in the corner, input and output columns in two tints with a double line between them,
 * a row with the allowed values and the default output, rule numbers at the left and notes at the right.
 * Built for the keyboard: arrows move, Enter or F2 edits, Tab goes on, Esc cancels.
 * Only the active cell has a live CodeMirror editor; the other cells are plain text.
 *
 * Merged cells: equal input cells in rules that follow each other are shown once. This is a way to show the
 * table only. Every rule keeps its own cell in the grid (so the row marks and the large-table mode stay as
 * they are); the cells of one group have no line between them and act as one cell for the keyboard and for edits.
 */
import { chatName } from '../chat-name';
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DecisionTable, DmnModel, Issue, TableRule, TableTrace } from '../engine';
import { checkFeel } from '../engine';
import { createFeelEditor, highlightFeel, type FeelMode } from '../feel-editor';
import {
  addColumn, allowedLiterals, insertRule, moveColumn, moveItem, removeColumn, scopeNamesOnly, typeNames, typeOfExpression, uid,
  HIT_POLICIES, type ColumnPart, type ScopeName,
} from '../model-ops';
import { toast, openAsk, setState } from '../store';
import { readSources, ruleSources } from '../sources';
import { SourceChips } from './SourcesDialog';
import { lineText } from './ValueView';
import { hasChat } from '../assistant';
import { CopilotButton, CopilotInline } from '../copilot/CopilotUI';
import type { Target } from '../copilot/actions';
import { isMenuKey, openMenu as openContextMenu } from '../copilot/ui';
import { applyPaste, copyCell, copyRange, planPaste, readRange, rectangle } from '../table-range';
import { IconCheck, IconCopy, IconDown, IconLeft, IconPlus, IconQuote, IconRight, IconTrash, IconUp } from './icons';

interface Col { part: ColumnPart; i: number }
interface Pos { r: number; c: number }
interface Group { s: number; e: number }
type EditorKind = 'feel-expression' | 'feel-unary' | 'text' | 'type';
/** The rows above the rules: column head, type, allowed values, default output. The last two are drawn only when they are in use. */
const HEAD = -4, TYPE = -3, VALS = -2, DEF = -1;
/** The corner cell with the hit indicator is the column before the first one, in the head row. */
const CORNER = -1;
/** From this number of rules on, only the rules near the visible part are drawn. All rows then have one fixed height. */
const BIG = 80, ROW = 41;

type Policy = DecisionTable['hitPolicy'];
type Agg = DecisionTable['aggregation'];
const AGG_SIGN: Record<string, string> = { SUM: '+', MIN: '<', MAX: '>', COUNT: '#' };
const policy = (value: Policy) => HIT_POLICIES.find(h => h.value === value) ?? HIT_POLICIES[0];
const ONE = 'One rule gives the result', ALL = 'All matching rules give the result';
/** The choices of the hit policy menu, in the order of the DMN standard. Collect has one line for each way to combine the results. */
const HIT_CHOICES: { policy: Policy; agg?: Agg; letter: string; name: string; hint: string; group: string }[] = [
  ...(['UNIQUE', 'ANY', 'PRIORITY', 'FIRST'] as Policy[]).map(p => ({ policy: p, letter: policy(p).letter, name: policy(p).label, hint: policy(p).hint, group: ONE })),
  ...(['RULE ORDER', 'OUTPUT ORDER'] as Policy[]).map(p => ({ policy: p, letter: policy(p).letter, name: policy(p).label, hint: policy(p).hint, group: ALL })),
  { policy: 'COLLECT', letter: 'C', name: 'Collect', hint: 'The results of all matching rules, as a list.', group: ALL },
  { policy: 'COLLECT', agg: 'SUM', letter: 'C+', name: 'Collect, sum', hint: 'The sum of the results of all matching rules.', group: ALL },
  { policy: 'COLLECT', agg: 'MIN', letter: 'C<', name: 'Collect, minimum', hint: 'The smallest result of the matching rules.', group: ALL },
  { policy: 'COLLECT', agg: 'MAX', letter: 'C>', name: 'Collect, maximum', hint: 'The largest result of the matching rules.', group: ALL },
  { policy: 'COLLECT', agg: 'COUNT', letter: 'C#', name: 'Collect, count', hint: 'The number of matching rules.', group: ALL },
];
const hitChoice = (t: { hitPolicy: Policy; aggregation?: Agg }) => HIT_CHOICES.find(c => c.policy === t.hitPolicy && (t.hitPolicy !== 'COLLECT' || c.agg === (t.aggregation || undefined)))
  ?? HIT_CHOICES.find(c => c.policy === t.hitPolicy) ?? HIT_CHOICES[0];
/** The hit indicator of a table: one letter, and a sign for collect with an operator. For example U, F or C+. */
export const hitIndicator = (t: { hitPolicy: Policy; aggregation?: Agg }) => policy(t.hitPolicy).letter + (t.hitPolicy === 'COLLECT' && t.aggregation ? AGG_SIGN[t.aggregation] ?? '' : '');

/** "Merge equal cells" is one choice for all tables, kept while the workbench is open. */
let mergePref = true;
const range = (s: number, e: number) => (e === s + 1 ? `Rules ${s + 1} and ${e + 1}` : `Rules ${s + 1} to ${e + 1}`);
/** The parts of a list of values, such as `"Low", "High"`. A comma inside a text does not split. */
const listParts = (text: string) => text.match(/"(?:[^"\\]|\\.)*"|[^,]+/g)?.map(x => x.trim()).filter(Boolean) ?? [];

/** The menu of the corner cell: every hit policy with its letter, its name and what it means. */
function HitMenu({ table, top, onPick, onClose }: { table: DecisionTable; top: number; onPick: (p: Policy, agg: Agg) => void; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const current = HIT_CHOICES.indexOf(hitChoice(table));
  const items = () => [...(host.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
  useLayoutEffect(() => {
    items()[current]?.focus({ preventScroll: true });
    host.current?.scrollIntoView({ block: 'nearest' });
    const away = (e: MouseEvent) => { const t = e.target as Element; if (!host.current?.contains(t) && !t.closest?.('.dt-corner')) onClose(); };
    const doc = host.current?.ownerDocument ?? document;
    doc.addEventListener('mousedown', away);
    return () => doc.removeEventListener('mousedown', away);
  }, []);
  const onKey = (e: KeyboardEvent) => {
    const all = items();
    const at = all.indexOf((host.current?.ownerDocument ?? document).activeElement as HTMLButtonElement);
    const to = e.key === 'ArrowDown' ? (at + 1) % all.length : e.key === 'ArrowUp' ? (at + all.length - 1) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); all[to]?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // a letter goes to the policy with that letter
      const k = HIT_CHOICES.findIndex(c => c.letter.toLowerCase() === e.key.toLowerCase());
      if (k >= 0) { e.preventDefault(); all[k]?.focus(); }
    } else return;
    e.stopPropagation();
  };
  let group = '';
  return (
    <div class="hit-menu" role="menu" aria-label="Hit policy" ref={host} style={{ top: `${top}px` }} onKeyDown={onKey}>
      {HIT_CHOICES.map((c, i) => {
        const title = c.group !== group ? (group = c.group) : '';
        return (
          <Fragment key={c.letter}>
            {title && <div class="hit-group" role="presentation">{title}</div>}
            <button role="menuitemradio" aria-checked={i === current} class={`hit-item${i === current ? ' on' : ''}`} data-hit={c.letter} onClick={() => onPick(c.policy, c.agg)}>
              <span class="hit-letter" aria-hidden="true">{c.letter}</span>
              <span class="hit-text"><b>{c.name}</b><span>{c.hint}</span></span>
              {i === current && <IconCheck />}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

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
  /** Rules that no test case reaches. */
  untested?: Set<number>;
  /** A nested table inside a boxed expression: no "ask Copilot" link, and it scrolls with the page it is in. */
  nested?: boolean;
  /** No type warnings in the editors of the cells (a table in the test of a boxed filter). */
  untyped?: boolean;
  /** The name of the table for the title cell: the name of the decision or the function. */
  name?: string;
  valueOf?: (path: string[]) => string | undefined;
  /** Change the table as one undo step. Return a text to stop with an error. */
  mutate: (label: string, fn: (t: DecisionTable) => string | null | void, key?: string) => void;
}

function CellEditor(props: {
  kind: EditorKind; initial: string; selectAll: boolean; scope: ScopeName[]; names: string[]; literals: string[]; types: string[];
  valueOf?: (path: string[]) => string | undefined; label: string;
  /** For a cell with tests: the FEEL text of the value that is tested. */
  inputText?: string; untyped?: boolean;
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
      types: props.untyped ? false : { inputText: () => props.inputText },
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

export function DecisionTableGrid({ model, elementId, table, scope, issues, trace, readOnly, marks, removed, flagged, untested, nested, untyped, name, valueOf, mutate }: GridProps) {
  const cols = useMemo<Col[]>(() => [
    ...table.inputs.map((_, i) => ({ part: 'input' as const, i })),
    ...table.outputs.map((_, i) => ({ part: 'output' as const, i })),
    ...table.annotations.map((_, i) => ({ part: 'annotation' as const, i })),
  ], [table.inputs.length, table.outputs.length, table.annotations.length]);
  const names = useMemo(() => scopeNamesOnly(scope), [scope]);
  const [active, moveActive] = useState<Pos>({ r: 0, c: 0 });
  const [anchor, setAnchor] = useState<Pos | null>(null);
  const setActive = (p: Pos) => { setAnchor(null); moveActive(p); };
  const [editing, setEditing] = useState<(Pos & { initial?: string }) | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rows = table.rules.length;
  /** The hit policy menu, with its place under the corner cell. */
  const [menu, setMenu] = useState<{ top: number } | null>(null);
  const [merge, setMerge] = useState(mergePref);
  /** Cells that the user split: "column:rule id" of a cell that must not join the cell above it. */
  const [splits, setSplits] = useState<Set<string>>(new Set());
  const [valsOpen, setValsOpen] = useState(false);
  const lastCol = useRef(0);

  // the rows with the allowed values and the default output show when a column has one, or when the user opened them
  const hasVals = table.inputs.some(i => i.inputValues?.text.trim()) || table.outputs.some(o => o.outputValues?.text.trim() || o.defaultOutputEntry?.text.trim());
  const showVals = hasVals || (valsOpen && !readOnly);

  // keep the active cell inside the table when rows or columns go away, or another table is shown
  const clampRow = Math.min(Math.max(active.r, HEAD), rows - 1);
  const a: Pos = active.c === CORNER ? { r: HEAD, c: CORNER }
    : { r: !showVals && (clampRow === VALS || clampRow === DEF) ? TYPE : clampRow, c: Math.min(Math.max(active.c, 0), Math.max(cols.length - 1, 0)) };
  const selected = anchor && a.r >= 0 && anchor.r < rows && anchor.c < cols.length ? rectangle(anchor, a) : null;
  const extend = (p: Pos) => {
    if (p.r < 0 || p.c < 0 || p.r >= rows || p.c >= cols.length) return;
    setAnchor(anchor ?? a);
    moveActive(p);
  };
  useEffect(() => setAnchor(null), [table]);
  useEffect(() => { setEditing(null); setMenu(null); setSplits(new Set()); setValsOpen(false); setActive({ r: rows ? 0 : HEAD, c: 0 }); }, [elementId]);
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

  // The Focus pane scrolls vertically. The table scrolls horizontally. Move the column heads as one
  // block, without changing the height or the scroll position used by the large table.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const pane = grid?.closest('.focus');
    const head = grid?.querySelector<HTMLElement>('.dt-corner');
    if (!grid || !pane || !head || nested) return;
    const pin = () => {
      const top = pane.getBoundingClientRect().top - grid.getBoundingClientRect().top;
      const h = head.offsetHeight;
      const space = pane.clientHeight - h;
      const enabled = space >= 2 * ROW;
      const shift = enabled ? Math.max(0, Math.min(top, grid.offsetHeight - h)) : 0;
      grid.style.setProperty('--pin-head', `${shift}px`);
      grid.style.setProperty('--pin-height', enabled ? `${h}px` : '0px');
    };
    pin();
    const observer = new ResizeObserver(pin);
    for (const el of [pane, grid, head]) observer.observe(el);
    pane.addEventListener('scroll', pin, { passive: true });
    return () => { observer.disconnect(); pane.removeEventListener('scroll', pin); };
  }, [nested, elementId]);

  // ---------------------------------------------------------------- merged cells
  // Input cells merge when the rules follow each other, the text is the same (and not "-"), and the cells in
  // all columns to the left are merged over the same rules. This is the rule of the DMN standard.
  // Rules that a proposal adds, changes or removes stay on their own, so that the change is easy to see.
  const splitKey = (c: number, r: number) => `${c}:${table.rules[r].id ?? r}`;
  const groups = (() => {
    if (!merge || rows < 2) return null;
    const starts: Int32Array[] = [], ends: Int32Array[] = [];
    for (let c = 0; c < table.inputs.length; c++) {
      const s = new Int32Array(rows), e = new Int32Array(rows);
      const left = starts[c - 1];
      let any = false;
      for (let r = 0; r < rows;) {
        const v = table.rules[r].inputEntries[c]?.text.trim() ?? '';
        let k = r;
        if (v !== '' && v !== '-') {
          while (k + 1 < rows && table.rules[k + 1].inputEntries[c]?.text.trim() === v && (!left || left[k + 1] === left[k])
            && !splits.has(splitKey(c, k + 1)) && !marks?.has(k) && !marks?.has(k + 1) && !removed?.has(k + 1)) k++;
        }
        for (let i = r; i <= k; i++) { s[i] = r; e[i] = k; }
        if (k > r) any = true;
        r = k + 1;
      }
      if (!any) break; // then nothing can merge in the columns to the right
      starts.push(s); ends.push(e);
    }
    return starts.length ? { starts, ends } : null;
  })();
  /** The merged cell that a cell is a part of: its first and last rule. Input columns come first, so the column number is the input number. */
  const groupOf = (r: number, c: number): Group | null => {
    if (!groups || r < 0 || r >= rows || c < 0 || c >= groups.starts.length) return null;
    const s = groups.starts[c][r], e = groups.ends[c][r];
    return e > s ? { s, e } : null;
  };
  /** The cell of a group that shows the text: the first one, or the first one that is drawn in a large table. */
  const leadOf = (g: Group) => Math.max(g.s, Math.min(from, g.e));

  const text = (r: number, col: Col): string | null => {
    if (r === VALS) return col.part === 'input' ? (table.inputs[col.i].inputValues?.text ?? '') : col.part === 'output' ? (table.outputs[col.i].outputValues?.text ?? '') : null;
    if (r === DEF) return col.part === 'output' ? (table.outputs[col.i].defaultOutputEntry?.text ?? '') : null;
    if (r === HEAD) return col.part === 'input' ? table.inputs[col.i].expression.text : col.part === 'output' ? (table.outputs[col.i].name ?? table.outputs[col.i].label ?? '') : table.annotations[col.i].name;
    if (r === TYPE) return col.part === 'input' ? (table.inputs[col.i].expression.typeRef ?? '') : col.part === 'output' ? (table.outputs[col.i].typeRef ?? '') : null;
    const rule = table.rules[r];
    return col.part === 'input' ? (rule.inputEntries[col.i]?.text ?? '') : col.part === 'output' ? (rule.outputEntries[col.i]?.text ?? '') : (rule.annotationEntries[col.i] ?? '');
  };
  const kindOf = (r: number, col: Col): EditorKind => (r === VALS ? 'feel-unary' : r === DEF ? 'feel-expression' : r === TYPE ? 'type' : r === HEAD ? (col.part === 'input' ? 'feel-expression' : 'text') : col.part === 'input' ? 'feel-unary' : col.part === 'output' ? 'feel-expression' : 'text');
  const write = (r: number, col: Col, value: string) => {
    if (text(r, col) === value) return;
    const g = col.part === 'input' ? groupOf(r, col.i) : null;
    mutate('Edit cell', t => {
      if (r === VALS) {
        const v = value.trim();
        if (col.part === 'input') t.inputs[col.i].inputValues = v ? { ...t.inputs[col.i].inputValues, text: v } : undefined;
        else if (col.part === 'output') t.outputs[col.i].outputValues = v ? { ...t.outputs[col.i].outputValues, text: v } : undefined;
      } else if (r === DEF) {
        const v = value.trim();
        if (col.part === 'output') t.outputs[col.i].defaultOutputEntry = v ? { ...(t.outputs[col.i].defaultOutputEntry ?? { kind: 'literal' as const, id: uid('expr') }), text: v } : undefined;
      } else if (r === HEAD) {
        if (col.part === 'input') t.inputs[col.i].expression.text = value;
        else if (col.part === 'output') { t.outputs[col.i].name = value || undefined; }
        else t.annotations[col.i].name = value;
      } else if (r === TYPE) {
        if (col.part === 'input') t.inputs[col.i].expression.typeRef = value.trim() || undefined;
        else if (col.part === 'output') t.outputs[col.i].typeRef = value.trim() || undefined;
      } else if (g) {
        // a merged cell: all its rules get the new text
        for (let k = g.s; k <= g.e; k++) t.rules[k].inputEntries[col.i].text = value.trim() === '' ? '-' : value;
      } else {
        const rule = t.rules[r];
        if (col.part === 'input') rule.inputEntries[col.i].text = value.trim() === '' ? '-' : value;
        else if (col.part === 'output') rule.outputEntries[col.i].text = value;
        else { while (rule.annotationEntries.length <= col.i) rule.annotationEntries.push(''); rule.annotationEntries[col.i] = value; }
      }
    });
  };
  const selectable = (r: number, c: number) => r >= HEAD && r < rows && c >= 0 && c < cols.length && (showVals || (r !== VALS && r !== DEF)) && text(r, cols[c]) !== null;
  const move = (dr: number, dc: number, from: Pos = a): Pos => {
    let r = from.r + dr, c = from.c + dc;
    // up and down leave a merged cell in one step
    const g = dr && !dc ? groupOf(from.r, from.c) : null;
    if (g) r = dr > 0 ? g.e + 1 : g.s - 1;
    if (dc && (c < 0 || c >= cols.length)) { // wrap to the next or previous row
      c = c < 0 ? cols.length - 1 : 0; r += dc > 0 ? 1 : -1;
    }
    while (r >= HEAD && r < rows && !selectable(r, c)) r += dr || (dc > 0 ? 1 : -1);
    return selectable(r, c) ? { r, c } : from;
  };
  const focusGrid = () => gridRef.current?.focus({ preventScroll: true });
  const startEdit = (at: Pos, initial?: string) => {
    if (readOnly || !selectable(at.r, at.c)) return;
    // the editor of a merged cell stands in the cell that shows the text
    const g = groupOf(at.r, at.c);
    const pos = g ? { r: leadOf(g), c: at.c } : at;
    setActive(pos); setEditing({ ...pos, initial });
  };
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
  const col: Col | undefined = cols[a.c];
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

  // ---------------------------------------------------------------- hit policy, allowed values, merged cells

  const choice = hitChoice(table);
  const openMenu = () => {
    setEditing(null); setActive({ r: HEAD, c: CORNER });
    if (readOnly) { focusGrid(); return; }
    if (menu) { setMenu(null); focusGrid(); return; }
    const corner = gridRef.current?.querySelector('.dt-corner'), wrap = wrapRef.current;
    setMenu({ top: corner && wrap ? corner.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top + 4 : 0 });
  };
  const closeMenu = () => { setMenu(null); focusGrid(); };
  const pickHit = (p: Policy, agg: Agg) => {
    closeMenu();
    if (p === table.hitPolicy && (agg || undefined) === (table.aggregation || undefined)) return;
    mutate('Change hit policy', t => { t.hitPolicy = p; t.aggregation = p === 'COLLECT' ? agg : undefined; });
  };
  const toggleVals = () => {
    if (showVals) { setValsOpen(false); focusGrid(); return; }
    const c = col && col.part !== 'annotation' ? a.c : 0;
    setValsOpen(true); setActive({ r: VALS, c });
    setTimeout(() => setEditing({ r: VALS, c }), 0);
  };
  const activeGroup = col?.part === 'input' ? groupOf(a.r, a.c) : null;
  const mergeTip = (g: Group) => `${range(g.s, g.e)} have the same value here, so it is shown once.${readOnly ? '' : ' An edit changes all of these rules. To change one rule alone, split the cell first (Alt M).'}`;
  const splitCell = () => {
    if (!activeGroup) return;
    const next = new Set(splits);
    for (let k = activeGroup.s + 1; k <= activeGroup.e; k++) next.add(splitKey(a.c, k));
    setSplits(next); focusGrid();
  };
  const mergeAgain = () => { setSplits(new Set()); focusGrid(); };
  const setMergeAll = (on: boolean) => { mergePref = on; setMerge(on); setSplits(new Set()); };

  // ---------------------------------------------------------------- Copilot: what the actions are about, and the context menu

  /** The targets of the Copilot actions for a cell: the cell and its rule, or its column, and always the table. */
  const copilotTargets = (pos: Pos = a): Target[] => {
    if (nested) return [];
    const column = pos.c >= 0 ? cols[pos.c] : undefined;
    const issue = column && pos.r >= HEAD ? issueAt(pos.r, column) : undefined;
    const cellTarget: Target[] = column && pos.r >= 0 ? [{ place: 'cell', elementId, rule: pos.r, column: { part: column.part, index: column.i }, issue: issue ? `${labelFor(pos.r, column)}: ${issue.message}` : undefined }] : [];
    const ruleTarget: Target[] = pos.r >= 0 ? [{ place: 'rule', elementId, rule: pos.r }] : [];
    const columnTarget: Target[] = column && pos.r < 0 ? [{ place: 'column', elementId, column: { part: column.part, index: column.i } }] : [];
    return [...(issue ? [...cellTarget, ...ruleTarget] : [...ruleTarget, ...cellTarget]), ...columnTarget, { place: 'table', elementId }];
  };
  const cellMenu = (at: { x: number; y: number } | Element, pos: Pos) => openContextMenu(at, {
    label: pos.r >= 0 ? `Menu for rule ${pos.r + 1}` : 'Menu for the table', title: pos.r >= 0 ? `Rule ${pos.r + 1}` : undefined, returnTo: gridRef.current, targets: copilotTargets(pos),
    items: readOnly || pos.r < 0 ? [] : [
      { key: 'add', label: 'Add a rule below', icon: <IconPlus />, kbd: 'Ctrl Enter', run: () => ruleCmd.add(true) },
      { key: 'copy', label: 'Copy rule', icon: <IconCopy />, kbd: 'Ctrl D', run: ruleCmd.copy },
      ...(owner ? [{ key: 'sources', label: 'Sources of this rule…', icon: <IconQuote />, run: () => setState({ sourcesEdit: { elementId, rule: pos.r } }) }] : []),
      { key: 'delete', label: 'Delete rule', icon: <IconTrash />, kbd: 'Alt Del', danger: true, run: ruleCmd.remove },
    ],
  });

  const transfer = (e: ClipboardEvent) => {
    if (editing || e.target !== gridRef.current || !e.clipboardData || a.c === CORNER) return;
    if (readOnly && e.type !== 'copy') return;
    e.preventDefault();
    try {
      if (e.type !== 'paste') {
        if (selected && e.type === 'cut') throw new Error('Use Copy for a range. Cut changes one cell at a time.');
        const value = selected ? copyRange(table, selected) : text(a.r, cols[a.c]);
        if (value === null) return;
        e.clipboardData.setData('text/plain', selected ? value : copyCell(value));
        if (e.type === 'cut') write(a.r, cols[a.c], '');
        return;
      }
      if (!e.clipboardData.types.includes('text/plain')) throw new Error('Paste a range as text with tabs between columns.');
      const values = readRange(e.clipboardData.getData('text/plain'));
      if (!selected && values.length === 1 && values[0].length === 1) {
        write(a.r, cols[a.c], values[0][0]);
        return;
      }
      const plan = planPaste(table, selected ?? rectangle(a), values);
      if (!plan.changes.length) { toast('These cells already have the same values.'); return; }
      setState({ tablePaste: { plan, apply: () => {
        mutate('Paste a range', t => applyPaste(t, plan));
        setActive({ r: plan.top, c: plan.left });
      } } });
    } catch (error) { toast((error as Error).message, 'error'); }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing || e.target !== gridRef.current) return;
    if (isMenuKey(e)) { e.preventDefault(); const el = gridRef.current?.querySelector(`[data-r="${a.r}"][data-c="${a.c}"]`); cellMenu(el ?? gridRef.current!, a); return; }
    const mod = e.ctrlKey || e.metaKey;
    const go = (p: Pos) => { e.preventDefault(); setActive(p); };
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); if (!readOnly) ruleCmd.move(e.key === 'ArrowUp' ? -1 : 1); return; }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); if (!readOnly) colCmd.move(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.altKey && e.key === 'Delete') { e.preventDefault(); if (!readOnly) ruleCmd.remove(); return; }
    if (e.altKey && e.key.toLowerCase() === 'm') { e.preventDefault(); if (activeGroup) splitCell(); else if (splits.size) mergeAgain(); return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); if (!readOnly) ruleCmd.add(!e.shiftKey); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (!readOnly) ruleCmd.copy(); return; }
    if (a.c === CORNER) { // the corner cell with the hit indicator
      if (mod || e.altKey) return;
      if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) go({ r: HEAD, c: 0 });
      else if (e.key === 'ArrowDown') go({ r: HEAD, c: Math.min(lastCol.current, cols.length - 1) });
      else if (e.key === 'PageDown') go({ r: rows ? rows - 1 : HEAD, c: 0 });
      else if (e.key === 'Enter' || e.key === 'F2' || e.key === ' ') { e.preventDefault(); openMenu(); }
      return;
    }
    const toCorner = () => { lastCol.current = a.c; go({ r: HEAD, c: CORNER }); };
    if (mod || e.altKey) return;
    if (e.shiftKey && a.r >= 0 && e.key.startsWith('Arrow')) {
      e.preventDefault();
      extend({ r: a.r + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'),
        c: a.c + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft') });
      return;
    }
    if (selected && e.key === 'Escape') { e.preventDefault(); setAnchor(null); return; }
    switch (e.key) {
      case 'ArrowUp': return a.r === HEAD ? toCorner() : go(move(-1, 0));
      case 'ArrowDown': return go(move(1, 0));
      case 'ArrowLeft': return a.c === 0 && a.r < 0 ? toCorner() : go(a.c > 0 ? move(0, -1) : a);
      case 'ArrowRight': return go(a.c < cols.length - 1 ? move(0, 1) : a);
      case 'Home': return go({ r: a.r, c: 0 });
      case 'End': return go(selectable(a.r, cols.length - 1) ? { r: a.r, c: cols.length - 1 } : a);
      case 'PageUp': return go({ r: rows ? 0 : HEAD, c: a.c });
      case 'PageDown': return go({ r: rows ? rows - 1 : HEAD, c: a.c });
      case 'Tab': { const next = move(0, e.shiftKey ? -1 : 1); if (next.r === a.r && next.c === a.c) return; return go(next); }
      case 'Enter': case 'F2': e.preventDefault(); return startEdit(a);
      case 'Delete': case 'Backspace': e.preventDefault(); if (!readOnly) write(a.r, cols[a.c], ''); return;
      default:
        if (e.key.length === 1 && !readOnly) { e.preventDefault(); startEdit(a, e.key); }
    }
  };

  // ---------------------------------------------------------------- render

  // an error first: a cell with an error and a warning shows the error
  const bySeverity = useMemo(() => [...issues.filter(i => i.severity === 'error'), ...issues.filter(i => i.severity !== 'error')], [issues]);
  const issueAt = (r: number, c: Col) => bySeverity.find(i => i.cell && i.cell.column === c.i && (
    (r === HEAD && c.part === 'input' && i.cell.part === 'inputExpression') || ((r === VALS || r === DEF) && c.part === 'output' && i.cell.part === 'defaultOutput' && !!text(r, c))
    || (r >= 0 && i.cell.rule === r && i.cell.part === c.part)));
  const literalsFor = (c: Col): string[] => {
    const type = c.part === 'input' ? (table.inputs[c.i].expression.typeRef ?? typeOfExpression(scope, table.inputs[c.i].expression.text)) : c.part === 'output' ? (table.outputs[c.i].typeRef ?? (table.outputs.length === 1 ? (model.drgElements.find(e => e.id === elementId) as any)?.variable?.typeRef : undefined)) : undefined;
    const own = c.part === 'input' ? table.inputs[c.i].inputValues?.text : c.part === 'output' ? table.outputs[c.i].outputValues?.text : undefined;
    return allowedLiterals(model, type, own);
  };
  const labelFor = (r: number, c: Col) => {
    const head = c.part === 'input' ? table.inputs[c.i].expression.text || `input ${c.i + 1}` : c.part === 'output' ? (table.outputs[c.i].name ?? `output ${c.i + 1}`) : table.annotations[c.i].name || 'note';
    return r === HEAD ? `Column ${head}` : r === TYPE ? `Type of ${head}` : r === VALS ? `Allowed values of ${head}` : r === DEF ? `Default of ${head}` : `Rule ${r + 1}, ${head}`;
  };
  // where each rule comes from: the data of the model, used only where the text mark of the rule agrees with it
  const owner = useMemo(() => (nested ? undefined : model.drgElements.find(e => e.id === elementId)), [model, elementId, nested]);
  const sourceData = useMemo(() => (owner ? readSources(model, owner) : null), [model, owner]);
  const hasSourceData = !!sourceData && Object.keys(sourceData.rules).length > 0;
  const nameColumn = table.annotations.findIndex((column) => /^(?:rule )?name$/i.test(column.name.trim()));
  const rowName = (rule: TableRule) => rule.description?.trim() || rule.annotationEntries[nameColumn]?.trim();
  const named = table.rules.some(rowName);
  const template = `${named ? 150 : 44}px ${table.inputs.map(() => 'minmax(132px, 1.3fr)').join(' ')} ${table.outputs.map(() => 'minmax(120px, 1fr)').join(' ')} ${table.annotations.map(() => 'minmax(120px, 1.1fr)').join(' ')}`;
  const types = useMemo(() => typeNames(model), [model.itemDefinitions]);
  const activeIssue = a.r >= HEAD && cols[a.c] ? issueAt(a.r, cols[a.c]) : undefined;
  /** The last row above the rules: it gets the double line. Input columns have no default, so their cell for the allowed values is two rows high. */
  const lastHead = (r: number, column: Col) => (showVals ? (column.part === 'input' ? r === VALS : r === DEF) : r === TYPE);

  const cell = (r: number, c: number) => {
    const column = cols[c];
    const value = text(r, column);
    const g = column.part === 'input' ? groupOf(r, c) : null;
    const shown = !g || r === leadOf(g); // the other cells of a merged cell are empty
    const inRange = !!selected && r >= selected.top && r < selected.top + selected.height && c >= selected.left && c < selected.left + selected.width;
    const isActive = a.c === c && (g && !selected ? a.r >= g.s && a.r <= g.e : a.r === r);
    const isEditing = editing?.r === r && editing?.c === c;
    const kind = kindOf(r, column);
    const issue = issueAt(r, column);
    const inferred = r === TYPE && !value ? (column.part === 'input' ? typeOfExpression(scope, table.inputs[column.i].expression.text) : column.part === 'output' && table.outputs.length === 1 ? (model.drgElements.find(e => e.id === elementId) as any)?.variable?.typeRef : undefined) : undefined;
    const cls = ['cell', 'p-' + column.part, r === HEAD ? 'head' : r === TYPE ? 'type' : r === VALS ? 'vals' : r === DEF ? 'def' : 'body', r < 0 && lastHead(r, column) ? 'head-last' : '',
      g ? `mg${r > g.s ? ' mg-in' : ''}${r < g.e ? ' mg-open' : ''}` : '', isActive ? 'active' : '', isEditing ? 'editing' : '', issue ? (issue.severity === 'warning' ? 'warn' : 'err') : '', column.i === 0 ? 'first' : ''].filter(Boolean).join(' ');
    let content;
    if (isEditing) {
      content = <CellEditor kind={kind} initial={editing!.initial ?? value ?? ''} selectAll={editing!.initial === undefined} scope={scope} names={names} literals={r >= 0 || r === DEF ? literalsFor(column) : []} types={types} valueOf={valueOf} label={labelFor(r, column)} inputText={column.part === 'input' && r !== HEAD ? table.inputs[column.i].expression.text : undefined} untyped={untyped} onDone={finishEdit} />;
    } else if (value === null) {
      content = null;
    } else if (!shown) {
      // the last cell of an active merged cell says which rules an edit changes
      content = isActive && !readOnly && r === g!.e ? <span class="mg-tag">{range(g!.s, g!.e)} change together</span> : null;
    } else if (r === VALS) {
      const def = column.part === 'output' ? table.outputs[column.i].defaultOutputEntry?.text.trim() : undefined;
      content = !value ? <span class="placeholder">Any value</span>
        : <span class="vals-text">{def ? listParts(value).map((p, k) => <>{k > 0 && ', '}{p === def ? <u title="The default output">{p}</u> : p}</>) : value}</span>;
    } else if (r === DEF) {
      content = <><span class="def-label">Default</span>{value ? <u class="def-value">{value}</u> : <span class="placeholder">none</span>}</>;
    } else if (r === TYPE) {
      const live = trace && column.part === 'input' ? lineText(trace.inputValues[column.i], 22) : undefined;
      content = <><span class={value ? '' : 'inferred'}>{value || inferred || 'Any'}</span>{live !== undefined && <span class="live-val" title="Value in the selected test case">{live}</span>}</>;
    } else if (kind === 'text') {
      // the note that has the mark of the rule: the clause is a label with the quote, and a link when the source has an address
      const rule = r >= 0 && column.part === 'annotation' && hasSourceData && value ? table.rules[r] : undefined;
      const own = rule && owner && rule.annotationEntries.findIndex(Boolean) === column.i ? ruleSources(model, owner, rule, sourceData!) : undefined;
      const marked = own && !own.ignored && own.mark && own.sources.some(d => d.document || d.href || d.quote) ? /^\s*[^:]{1,60}:/.exec(value) : null;
      content = marked ? <span class="plain"><span><SourceChips sources={own!.sources} />{value.slice(marked[0].length - 1)}</span></span>
        : value ? <span class="plain">{value}</span> : r === HEAD ? <span class="placeholder">Name</span> : null;
    } else if (r >= 0 && column.part === 'input' && (value.trim() === '-' || value.trim() === '')) {
      content = <span class="any" title="Any value">-</span>;
    } else if (!value) {
      content = <span class="placeholder">{r === HEAD ? 'Expression' : ''}</span>;
    } else {
      content = highlightFeel(value, kind === 'feel-unary' ? 'unaryTests' : 'expression', names).map(p => (p.cls ? <span class={p.cls}>{p.text}</span> : p.text));
    }
    const tip = issue?.message ?? (g ? mergeTip(g) : value === null ? undefined
      : r === VALS ? `The values that ${column.part === 'input' ? 'this input can have' : 'this output can give'}, as a FEEL list. For example "Low", "High" or [0..100].${column.part === 'output' ? ' The default output is underlined.' : ''}`
      : r === DEF ? 'The default output: the result when no rule matches.' : undefined);
    return (
      <div key={`${r}:${c}`} role={r < 0 ? 'columnheader' : 'gridcell'} class={cls} data-r={r} data-c={c} data-merge={g ? `${g.s + 1}-${g.e + 1}` : undefined} aria-selected={inRange || isActive} data-range={inRange || undefined} title={tip}
        style={r === VALS && column.part === 'input' ? { gridRow: 'span 2' } : undefined}
        aria-label={isEditing ? undefined : `${g ? `${range(g.s, g.e)}, merged cell, ${labelFor(HEAD, column).replace(/^Column /, '')}` : labelFor(r, column)}: ${value || 'empty'}${issue ? '. Error: ' + issue.message : ''}`}
        onMouseDown={e => {
          if (isEditing || value === null) return;
          e.preventDefault();
          setEditing(null);
          if (e.shiftKey && a.r >= 0 && r >= 0) extend({ r, c });
          else setActive({ r, c });
          focusGrid();
        }}
        onContextMenu={e => { if (isEditing || value === null || nested) return; if (cellMenu({ x: e.clientX, y: e.clientY }, { r, c })) e.preventDefault(); }}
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
  const title = name ?? table.outputLabel;
  const onCorner = a.c === CORNER;

  return (
    <div class={`dt-wrap${readOnly ? ' read-only' : ''}`} ref={wrapRef}>
      {!readOnly && (
        <div class="dt-toolbar" role="toolbar" aria-label="Table tools">
          <span class="tb-group">
          <button class="btn ghost sm" onClick={() => ruleCmd.add(true)} title="Add a rule below (Ctrl Enter)"><IconPlus />Rule</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('input')} title="Add an input column"><IconPlus />Input</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('output')} title="Add an output column"><IconPlus />Output</button>
          <button class="btn ghost sm" onClick={() => colCmd.add('annotation')} title="Add a note column"><IconPlus />Note</button>
          {!hasVals && (showVals
            ? <button class="btn ghost sm" data-vals="hide" onClick={toggleVals} title="Hide the empty rows for the allowed values and the default output">Hide allowed values</button>
            : <button class="btn ghost sm" data-vals="add" onClick={toggleVals} title="Add rows under the column heads for the allowed values of each column and for the default output"><IconPlus />Allowed values</button>)}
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
          <span class="tb-group">
          <label class="check dt-merge" title="Show equal input cells in rules that follow each other as one cell. An edit of such a cell changes all its rules.">
            <input type="checkbox" checked={merge} onChange={e => setMergeAll((e.target as HTMLInputElement).checked)} />Merge equal cells
          </label>
          {activeGroup && <button class="btn ghost sm" data-split onClick={splitCell} title={`Give ${range(activeGroup.s, activeGroup.e).toLowerCase()} their own cells again, so that you can change one of them (Alt M)`}>Split cell</button>}
          {!activeGroup && splits.size > 0 && <button class="btn ghost sm" data-merge-again onClick={mergeAgain} title="Merge the cells that you split, where they are still equal (Alt M)">Merge again</button>}
          </span>
          {!nested && <span class="tb-group"><CopilotButton label={chatName} targets={() => copilotTargets()} about={a.r >= 0 ? `rule ${a.r + 1} and the table` : 'the table'} title={`${chatName} actions for the selected rule, cell or column, and for the whole table (Shift F10)`} /></span>}
        </div>
      )}
      <div class="dt-box">
        {selected && <div class="dt-selection" role="status">{selected.height} × {selected.width} cells · Ctrl C to copy · Esc to clear the selection</div>}
        {title && <div class="dt-name" title="The name of this table"><span>{title}</span></div>}
        <div class="dt-scroll">
          <div class={`dt${big ? ' big' : ''}${named ? ' named' : ''}`} role="grid" aria-label={title ? `Decision table ${title}` : 'Decision table'} aria-rowcount={rows + (showVals ? 4 : 2)} aria-multiselectable="true" tabIndex={0} ref={gridRef}
            onKeyDown={onKeyDown} onCopy={transfer} onCut={transfer} onPaste={transfer} style={{ gridTemplateColumns: template }}>
            <div class={`dt-corner${onCorner ? ' active' : ''}${readOnly ? '' : ' can-edit'}`} role="columnheader" data-r={HEAD} data-c={CORNER} data-hit={choice.letter} aria-selected={onCorner}
              aria-haspopup={readOnly ? undefined : 'menu'} aria-expanded={readOnly ? undefined : !!menu} style={{ gridRow: `span ${showVals ? 5 : 3}` }}
              aria-label={`Hit policy: ${choice.name} (${choice.letter}). ${choice.hint}`} title={`Hit policy: ${choice.name}. ${choice.hint}${readOnly ? '' : ' Click or press Enter to change it.'}`}
              onMouseDown={e => { e.preventDefault(); openMenu(); }}>
              <span class="hit">{choice.letter}</span>
              {!readOnly && <IconDown />}
            </div>
            {groupHead(table.inputs.length === 1 ? 'Input' : 'Inputs', 'input', table.inputs.length)}
            {groupHead(table.outputs.length === 1 ? 'Output' : 'Outputs', 'output', table.outputs.length)}
            {groupHead('Notes', 'annotation', table.annotations.length)}
            {cols.map((_, c) => cell(HEAD, c))}
            {cols.map((_, c) => cell(TYPE, c))}
            {showVals && cols.map((_, c) => cell(VALS, c))}
            {showVals && cols.map((column, c) => (column.part === 'input' ? null : cell(DEF, c)))}
            {big && <div class="dt-gap" ref={startRef} style={{ height: `${from * ROW}px` }} aria-hidden="true" />}
            {table.rules.slice(from, to).map((rule, k) => {
              const r = from + k;
              const hit = trace?.selectedRules.includes(r) ? 'hit' : trace?.matchedRules.includes(r) ? 'hit-other' : '';
              const mark = marks?.get(r);
              const flag = flagged?.has(r);
              const noTest = !!untested?.has(r) && !mark;
              return (
                <Fragment key={rule.id ?? r}>
                  {removed?.get(r)?.map(gone => removedRow(gone))}
                  <div role="row" aria-rowindex={r + (showVals ? 5 : 3)} class={`dt-row ${hit} ${mark ? 'prop-' + mark : ''}${flag ? ' flag' : ''}${a.r === r ? ' current' : ''}`}>
                    <div class="idx" onMouseDown={e => { e.preventDefault(); setEditing(null); setActive({ r, c: Math.max(a.c, 0) }); focusGrid(); }} title={hit === 'hit' ? 'This rule gives the result for the selected test case' : hit ? 'This rule matches too' : mark ? 'Proposed' : noTest ? 'No test case reaches this rule' : flag ? 'One of the rules that are pointed out' : undefined}>
                      {hit === 'hit' && <IconCheck />}{mark === 'added' ? '+' : r + 1}
                      {named && <span class="dt-rule-name" title={rowName(rule)}>{rowName(rule)}</span>}
                      {noTest && <i class="no-test" data-no-test role="img" aria-label="No test case reaches this rule" />}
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
      </div>
      {menu && !readOnly && <HitMenu table={table} top={menu.top} onPick={pickHit} onClose={closeMenu} />}
      {!rows && <p class="dt-empty">This table has no rules. {!readOnly && <button class="link" onClick={() => ruleCmd.add(true)}>Add the first rule</button>}</p>}
      {activeIssue && (
        <p class={`dt-issue${activeIssue.severity === 'warning' ? ' warning' : ''}`} role="status">
          <span><b>{labelFor(a.r, cols[a.c])}.</b> {activeIssue.message}</span>
          {!nested && !readOnly && (a.r >= 0
            ? <CopilotInline variant="link" actionId="fix-cell" target={copilotTargets()[0]} />
            : hasChat() && <button class="link" onClick={() => openAsk({ elementId, issue: `${labelFor(a.r, cols[a.c])}: ${activeIssue.message}`, preset: 'fix' })}>Ask {chatName} to fix this</button>)}
        </p>
      )}
    </div>
  );
}
