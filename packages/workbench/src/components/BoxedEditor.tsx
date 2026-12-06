/**
 * The editor for boxed expressions: context, invocation, list, relation, function, conditional,
 * filter and the loops (for, some, every), nested to any depth. Every part is a FEEL editor or another boxed expression.
 *
 * To stay readable when the logic is deep, a nested part is not drawn as a box inside a box:
 * it sits under its name with a thin line at the left, and it can be closed to one line of text.
 */
import { useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { DecisionTable, DmnModel, Expression, InformationItem } from '../engine';
import { update, show, toast } from '../store';
import { eachFeelText, findNode, givesName, replaceName, typeNames, type AnyNode, type ScopeName } from '../model-ops';
import { KINDS, blank, boxesOf, convert, isLoop, itemName, kindLabel, localNames, pathKey, slotOf, summary, type BoxedKind, type Loop, type Path, type Slot } from '../boxed';
import { uid } from '../model-ops';
import { LiteralEditor } from './LiteralEditor';
import { DecisionTableGrid } from './DecisionTableGrid';
import { DraftInput } from './InputFields';
import { ValueCell } from './ValueView';
import { IconClose, IconDown, IconPlus, IconRight, IconTrash, IconUp } from './icons';

interface Ctx {
  model: DmnModel;
  id: string;
  root: Expression | undefined;
  readOnly: boolean;
  scope: ScopeName[];
  valueOf?: (path: string[]) => string | undefined;
  closed: Set<string>;
  toggle: (key: string) => void;
  /** Change the part at `path` as one undo step. */
  change: (label: string, path: Path, fn: (slot: Slot) => string | null | void, key?: string) => void;
}

const NONE = Symbol('no value');
type Live = unknown | typeof NONE;
const field = (live: Live, name: string): Live => (live !== NONE && live && typeof live === 'object' && !Array.isArray(live) && name in (live as object) ? (live as Record<string, unknown>)[name] : NONE);

function KindSelect({ ctx, path, expr, quiet }: { ctx: Ctx; path: Path; expr: Expression | undefined; quiet?: boolean }) {
  if (ctx.readOnly || expr?.kind === 'unsupported') return <span class="bx-kind fixed">{kindLabel(expr)}</span>;
  return (
    <select class={`bx-kind${quiet ? ' quiet' : ''}`} aria-label="Kind of expression" title="Change the kind of this expression" value={expr?.kind ?? 'literal'}
      onChange={e => { const kind = (e.target as HTMLSelectElement).value as BoxedKind; ctx.change('Change the kind of expression', path, slot => { slot.set(convert(slot.get(), kind)); }); }}>
      {KINDS.map(k => <option value={k.value} title={k.hint}>{k.value === 'literal' ? 'FEEL' : k.label}</option>)}
    </select>
  );
}

function Tools({ ctx, label, onUp, onDown, onRemove }: { ctx: Ctx; label: string; onUp?: () => void; onDown?: () => void; onRemove?: () => void }) {
  if (ctx.readOnly) return null;
  return (
    <span class="bx-tools">
      <button class="btn ghost sm icon" disabled={!onUp} aria-label={`Move ${label} up`} title="Move up" onClick={onUp}><IconUp /></button>
      <button class="btn ghost sm icon" disabled={!onDown} aria-label={`Move ${label} down`} title="Move down" onClick={onDown}><IconDown /></button>
      <button class="btn ghost sm icon" disabled={!onRemove} aria-label={`Delete ${label}`} title="Delete" onClick={onRemove}><IconTrash /></button>
    </span>
  );
}

/** In the test of a boxed filter, a name can be a field of the item: the types of the names of the scope say nothing there. */
const inFilterTest = (path: Path) => path.some(s => s.t === 'part' && s.name === 'match');

function Feel({ ctx, path, expr, label }: { ctx: Ctx; path: Path; expr: Extract<Expression, { kind: 'literal' }> | undefined; label: string }) {
  const local = localNames(ctx.root, path);
  const scope = useMemo<ScopeName[]>(() => [...ctx.scope, ...local.map(n => ({ name: n.name, kind: n.kind, typeRef: n.typeRef, valueText: n.valueText, itemOf: n.itemOf }))], [ctx.scope, local.map(n => `${n.name}\u0002${n.valueText ?? ''}\u0002${n.itemOf ?? ''}`).join('\u0001')]);
  return (
    <LiteralEditor compact label={label} untyped={inFilterTest(path)} typesKey={local.map(n => `${n.valueText ?? ''}\u0002${n.itemOf ?? ''}`).join('\u0001')} copilot={ctx.readOnly ? undefined : { elementId: ctx.id, where: label[0].toLowerCase() + label.slice(1), path: pathKey(path) }} editorKey={`${ctx.id}:${pathKey(path)}:${scope.map(x => x.name).join('|')}`} text={expr?.text ?? ''} scope={scope} readOnly={ctx.readOnly} valueOf={ctx.valueOf}
      onChange={text => ctx.change('Edit expression', path, slot => { const e = slot.get(); if (e?.kind === 'literal') { if (e.text === text) return null; e.text = text; } else if (!e) slot.set({ kind: 'literal', id: uid('expr'), text }); }, `bx:${ctx.id}:${pathKey(path)}`)} />
  );
}

/**
 * One named place that holds an expression: a context entry, a list item, a parameter of a call,
 * the body of a function. A FEEL expression sits on the same line as the name; anything else goes below.
 */
function Row({ ctx, path, expr, name, label, live = NONE, tools, depth, stateKey }: { ctx: Ctx; path: Path; expr: Expression | undefined; name: ComponentChildren; label: string; live?: Live; tools?: ComponentChildren; depth: number; /** Stays with the entry when it moves, so that a closed part stays closed. */ stateKey?: string }) {
  const key = pathKey(path);
  const openKey = stateKey ?? key;
  const simple = !expr || expr.kind === 'literal';
  const open = !ctx.closed.has(openKey);
  const value = live === NONE ? null : <span class="bx-live" title={`Value in the selected test case: ${show(live)}`}><ValueCell value={live} title={label} caption="Value in the selected test case" max={28} preview={false} cls="" /></span>;
  if (simple) {
    return (
      <div class="bx-row" data-path={key}>
        <div class="bx-name">{name}</div>
        <div class="bx-value"><Feel ctx={ctx} path={path} expr={expr as Extract<Expression, { kind: 'literal' }> | undefined} label={label} /></div>
        <div class="bx-side">{value}<KindSelect ctx={ctx} path={path} expr={expr} quiet />{tools}</div>
      </div>
    );
  }
  return (
    <div class={`bx-row nest${open ? '' : ' shut'}`} data-path={key}>
      <div class="bx-name">{name}</div>
      <div class="bx-value">
        <button class="bx-toggle" aria-expanded={open} title={open ? 'Close this part' : 'Open this part'} onClick={() => ctx.toggle(openKey)}>
          {open ? <IconDown /> : <IconRight />}<span>{open ? kindLabel(expr) : summary(expr)}</span>
        </button>
      </div>
      <div class="bx-side">{value}<KindSelect ctx={ctx} path={path} expr={expr} quiet />{tools}</div>
      {open && <div class="bx-nest"><Body ctx={ctx} path={path} expr={expr!} live={live} depth={depth + 1} /></div>}
    </div>
  );
}

function NameInput({ ctx, value, label, onName }: { ctx: Ctx; value: string; label: string; onName: (v: string) => void }) {
  if (ctx.readOnly) return <span class="bx-name-text">{value}</span>;
  return <DraftInput class="bx-name-input" aria-label={label} placeholder="name" value={value} onText={(v: string) => { if (v.trim()) onName(v.trim()); }} />;
}

function ParamChips({ ctx, params, onChange }: { ctx: Ctx; params: InformationItem[]; onChange: (label: string, fn: (list: InformationItem[]) => void) => void }) {
  const types = typeNames(ctx.model);
  return (
    <div class="params" role="group" aria-label="Parameters">
      <span class="cap">Parameters</span>
      {params.map((p, i) => (
        <span class="param" key={i + ':' + params.length}>
          <input class="param-name" aria-label={`Parameter ${i + 1} name`} disabled={ctx.readOnly} defaultValue={p.name} placeholder="name" size={Math.max(4, p.name.length)}
            onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); if (v) onChange('Rename parameter', list => { list[i].name = v; }); }} />
          <select aria-label={`Parameter ${i + 1} type`} disabled={ctx.readOnly} value={p.typeRef ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; onChange('Change parameter type', list => { list[i].typeRef = v || undefined; }); }}>
            <option value="">Any</option>{types.map(t => <option value={t}>{t}</option>)}
          </select>
          {!ctx.readOnly && <button class="x" aria-label={`Remove parameter ${p.name}`} onClick={() => onChange('Remove parameter', list => { list.splice(i, 1); })}><IconClose /></button>}
        </span>
      ))}
      {!params.length && ctx.readOnly && <span class="muted">none</span>}
      {!ctx.readOnly && <button class="btn ghost sm" onClick={() => onChange('Add parameter', list => { list.push({ name: 'p' + (list.length + 1), typeRef: 'number' }); })}><IconPlus />Parameter</button>}
    </div>
  );
}

const moveIn = <T,>(list: T[], from: number, to: number) => { list.splice(to, 0, list.splice(from, 1)[0]); };

/** What each box of a conditional, a filter or a loop is for. The key is the name of the box in the file. */
const BOX_HINT: Record<string, string> = {
  if: 'The test. It gives true or false.',
  then: 'The result when the test gives true.',
  else: 'The result when the test gives false, or no value.',
  in: 'The list.',
  match: 'The test for one item. An item that passes stays in the result.',
  return: 'The value for one item. The result is the list of these values.',
  satisfies: 'The test for one item.',
};

/** The inside of one boxed expression. */
function Body({ ctx, path, expr, live = NONE, depth }: { ctx: Ctx; path: Path; expr: Expression; live?: Live; depth: number }) {
  const edit = <E extends Expression>(label: string, fn: (e: E) => string | null | void, key?: string) => ctx.change(label, path, slot => { const e = slot.get(); return e && e.kind === expr.kind ? fn(e as E) : 'This part changed in the meantime.'; }, key);
  const at = (step: Path[number]): Path => [...path, step];
  type Of<K extends Expression['kind']> = Extract<Expression, { kind: K }>;

  if (expr.kind === 'literal') return <Feel ctx={ctx} path={path} expr={expr} label="FEEL expression" />;

  if (expr.kind === 'unsupported') {
    return <div class="notice"><b>This part is a boxed {expr.elementName} with a shape that the workbench does not know.</b> The workbench keeps it as it is in the file, but it cannot show or change it. You can write the same logic as a FEEL expression.</div>;
  }

  if (expr.kind === 'decisionTable') {
    const local = localNames(ctx.root, path);
    return (
      <DecisionTableGrid nested untyped={inFilterTest(path)} model={ctx.model} elementId={`${ctx.id}:${pathKey(path)}`} table={expr} scope={[...ctx.scope, ...local.map(n => ({ name: n.name, kind: n.kind, typeRef: n.typeRef }))]} issues={[]} readOnly={ctx.readOnly} valueOf={ctx.valueOf}
        mutate={(label, fn, key) => edit<DecisionTable>(label, fn, key)} />
    );
  }

  if (expr.kind === 'context') {
    const n = expr.entries.length;
    const hasResult = expr.entries.some(e => !e.variable);
    return (
      <div class="bx bx-context" role="group" aria-label="Context">
        {expr.entries.map((entry, i) => {
          const isResult = !entry.variable;
          const canUp = i > 0 && !isResult, canDown = i < n - 1 && !isResult && !!expr.entries[i + 1].variable;
          return (
            <Row key={entry.id ?? i} stateKey={entry.id} ctx={ctx} path={at({ t: 'entry', i })} expr={entry.expression} depth={depth} label={isResult ? 'Result' : entry.variable!.name}
              live={isResult ? NONE : field(live, entry.variable!.name)}
              name={isResult ? <span class="bx-result" title="The value of the whole context">Result</span>
                : <NameInput ctx={ctx} value={entry.variable!.name} label={`Name of entry ${i + 1}`} onName={v => edit<Of<'context'>>('Rename entry', c => { const x = c.entries[i]; if (x?.variable) x.variable.name = v; }, `bxn:${ctx.id}:${pathKey(path)}:${i}`)} />}
              tools={<Tools ctx={ctx} label={isResult ? 'the result' : `entry ${entry.variable!.name}`}
                onUp={canUp ? () => edit<Of<'context'>>('Move entry', c => moveIn(c.entries, i, i - 1)) : undefined}
                onDown={canDown ? () => edit<Of<'context'>>('Move entry', c => moveIn(c.entries, i, i + 1)) : undefined}
                onRemove={() => edit<Of<'context'>>('Delete entry', c => { c.entries.splice(i, 1); })} />} />
          );
        })}
        {!n && <p class="bx-empty">This context has no entries yet.</p>}
        {!ctx.readOnly && (
          <div class="bx-add">
            <button class="btn ghost sm" onClick={() => edit<Of<'context'>>('Add entry', c => { const names = new Set(c.entries.map(e => e.variable?.name)); let k = c.entries.filter(e => e.variable).length + 1; while (names.has(`Step ${k}`)) k++; const at2 = c.entries.findIndex(e => !e.variable); c.entries.splice(at2 < 0 ? c.entries.length : at2, 0, { id: uid('entry'), variable: { name: `Step ${k}` }, expression: blank('literal') }); })}><IconPlus />Entry</button>
            {!hasResult && <button class="btn ghost sm" title="Without a result, the value of the context is the set of its entries" onClick={() => edit<Of<'context'>>('Add result', c => { c.entries.push({ id: uid('entry'), expression: blank('literal') }); })}><IconPlus />Result</button>}
          </div>
        )}
      </div>
    );
  }

  if (expr.kind === 'list') {
    const n = expr.items.length;
    return (
      <div class="bx bx-list" role="group" aria-label="List">
        {expr.items.map((item, i) => (
          <Row key={(item as { id?: string }).id ?? i} ctx={ctx} path={at({ t: 'item', i })} expr={item} depth={depth} label={`Item ${i + 1}`} name={<span class="bx-index">{i + 1}</span>}
            live={live !== NONE && Array.isArray(live) && i < live.length ? live[i] : NONE}
            tools={<Tools ctx={ctx} label={`item ${i + 1}`}
              onUp={i > 0 ? () => edit<Of<'list'>>('Move item', l => moveIn(l.items, i, i - 1)) : undefined}
              onDown={i < n - 1 ? () => edit<Of<'list'>>('Move item', l => moveIn(l.items, i, i + 1)) : undefined}
              onRemove={() => edit<Of<'list'>>('Delete item', l => { l.items.splice(i, 1); })} />} />
        ))}
        {!n && <p class="bx-empty">This list is empty.</p>}
        {!ctx.readOnly && <div class="bx-add"><button class="btn ghost sm" onClick={() => edit<Of<'list'>>('Add item', l => { l.items.push(blank('literal')); })}><IconPlus />Item</button></div>}
      </div>
    );
  }

  if (expr.kind === 'invocation') {
    const n = expr.bindings.length;
    const calleeName = expr.callee?.kind === 'literal' ? expr.callee.text.trim() : '';
    const target = ctx.model.drgElements.find(e => e.kind === 'bkm' && e.name === calleeName);
    const missing = target?.kind === 'bkm' ? (target.encapsulatedLogic?.parameters ?? []).filter(p => !expr.bindings.some(b => b.parameter.name === p.name)) : [];
    return (
      <div class="bx bx-invocation" role="group" aria-label="Invocation">
        <Row ctx={ctx} path={at({ t: 'callee' })} expr={expr.callee} depth={depth} label="Function to call" name={<span class="bx-result">Call</span>} />
        {expr.bindings.map((b, i) => (
          <Row key={i + ':' + n} ctx={ctx} path={at({ t: 'binding', i })} expr={b.expression} depth={depth} label={`Value of ${b.parameter.name}`}
            name={<NameInput ctx={ctx} value={b.parameter.name} label={`Name of parameter ${i + 1}`} onName={v => edit<Of<'invocation'>>('Rename parameter', x => { if (x.bindings[i]) x.bindings[i].parameter.name = v; }, `bxn:${ctx.id}:${pathKey(path)}:${i}`)} />}
            tools={<Tools ctx={ctx} label={`parameter ${b.parameter.name}`}
              onUp={i > 0 ? () => edit<Of<'invocation'>>('Move parameter', x => moveIn(x.bindings, i, i - 1)) : undefined}
              onDown={i < n - 1 ? () => edit<Of<'invocation'>>('Move parameter', x => moveIn(x.bindings, i, i + 1)) : undefined}
              onRemove={() => edit<Of<'invocation'>>('Delete parameter', x => { x.bindings.splice(i, 1); })} />} />
        ))}
        {!ctx.readOnly && (
          <div class="bx-add">
            <button class="btn ghost sm" onClick={() => edit<Of<'invocation'>>('Add parameter', x => { x.bindings.push({ parameter: { name: `p${x.bindings.length + 1}` }, expression: blank('literal') }); })}><IconPlus />Parameter</button>
            {missing.length > 0 && <button class="btn ghost sm" title={`Add ${missing.map(p => p.name).join(', ')}`} onClick={() => edit<Of<'invocation'>>('Add the parameters of the function', x => { for (const p of missing) x.bindings.push({ parameter: { name: p.name, typeRef: p.typeRef }, expression: blank('literal') }); })}><IconPlus />The {missing.length === 1 ? 'parameter' : `${missing.length} parameters`} of “{calleeName}”</button>}
          </div>
        )}
      </div>
    );
  }

  if (expr.kind === 'function') {
    return (
      <div class="bx bx-function" role="group" aria-label="Function">
        {expr.functionKind && expr.functionKind !== 'FEEL' && <div class="notice"><b>This is a {expr.functionKind} function.</b> The engine evaluates FEEL functions only.</div>}
        <ParamChips ctx={ctx} params={expr.parameters} onChange={(label, fn) => edit<Of<'function'>>(label, f => { fn(f.parameters); })} />
        <Row ctx={ctx} path={at({ t: 'body' })} expr={expr.body} depth={depth} label="Body of the function" name={<span class="bx-result">Body</span>} />
      </div>
    );
  }

  if (expr.kind === 'conditional' || expr.kind === 'filter' || isLoop(expr)) {
    const word = expr.kind === 'conditional' ? 'if' : expr.kind;
    return (
      <div class={`bx bx-parts bx-${expr.kind}`} role="group" aria-label={kindLabel(expr)}>
        {isLoop(expr) && (
          <div class="params bx-item" role="group" aria-label="The name of one item">
            <span class="cap">One item has the name</span>
            <span class="param"><NameInput ctx={ctx} value={itemName(expr)} label="Name of one item of the list"
              onName={v => edit<Loop>('Rename the item of the loop', l => { const old = itemName(l); if (old === v) return null; if (givesName(l.body.expression, v)) { toast(`A part inside this loop gives the name “${v}” already. Choose another name, or the text would read the wrong value.`, 'error'); return null; } l.variable = v; eachFeelText(l.body.expression, t => replaceName(t, old, v), old); })} /></span>
            <span class="muted">Use this name in “{expr.kind === 'for' ? 'Return' : 'Satisfies'}”.</span>
          </div>
        )}
        {boxesOf(expr).map(b => (
          <Row key={b.file} ctx={ctx} path={at(b.step)} expr={b.box.expression} depth={depth} label={`“${b.label}” of the ${word}`} live={field(live, b.file)}
            name={<span class="bx-result" title={BOX_HINT[b.file]}>{b.label}</span>} />
        ))}
        {expr.kind === 'filter' && <p class="bx-hint">In “Match”, <code>item</code> is one item of the list. When an item has fields, the name of a field works too: <code>age &gt; 30</code>.</p>}
      </div>
    );
  }

  if (expr.kind !== 'relation') return null;
  const cols = expr.columns.length;
  return (
    <div class="bx bx-relation" role="group" aria-label="Relation">
      <div class="bx-rel-scroll">
        <div class="bx-rel" role="table" style={{ gridTemplateColumns: `36px repeat(${cols}, minmax(150px, 1fr)) 100px` }}>
          <div class="bx-rel-head corner" />
          {expr.columns.map((c, i) => (
            <div class="bx-rel-head" role="columnheader" key={i + ':' + cols}>
              <NameInput ctx={ctx} value={c.name} label={`Name of column ${i + 1}`} onName={v => edit<Of<'relation'>>('Rename column', r => { r.columns[i].name = v; }, `bxc:${ctx.id}:${pathKey(path)}:${i}`)} />
              {!ctx.readOnly && cols > 1 && <button class="btn ghost sm icon" aria-label={`Delete column ${c.name}`} title="Delete column" onClick={() => edit<Of<'relation'>>('Delete column', r => { r.columns.splice(i, 1); for (const row of r.rows) row.cells.splice(i, 1); })}><IconClose /></button>}
            </div>
          ))}
          <div class="bx-rel-head end">{!ctx.readOnly && <button class="btn ghost sm" onClick={() => edit<Of<'relation'>>('Add column', r => { r.columns.push({ name: `Column ${r.columns.length + 1}` }); for (const row of r.rows) row.cells.push(blank('literal')); })}><IconPlus />Column</button>}</div>
          {expr.rows.map((row, r) => (
            <div class="bx-rel-row" role="row" key={row.id ?? r}>
              <div class="bx-index">{r + 1}</div>
              {expr.columns.map((c, i) => {
                const cell = row.cells[i];
                const cellPath = at({ t: 'cell', r, c: i });
                return (
                  <div class="bx-rel-cell" role="cell" key={i}>
                    {!cell || cell.kind === 'literal'
                      ? <Feel ctx={ctx} path={cellPath} expr={cell as Of<'literal'> | undefined} label={`Row ${r + 1}, ${c.name}`} />
                      : <Body ctx={ctx} path={cellPath} expr={cell} depth={depth + 1} />}
                    <KindSelect ctx={ctx} path={cellPath} expr={cell} quiet />
                  </div>
                );
              })}
              <div class="bx-rel-tools"><Tools ctx={ctx} label={`row ${r + 1}`}
                onUp={r > 0 ? () => edit<Of<'relation'>>('Move row', x => moveIn(x.rows, r, r - 1)) : undefined}
                onDown={r < expr.rows.length - 1 ? () => edit<Of<'relation'>>('Move row', x => moveIn(x.rows, r, r + 1)) : undefined}
                onRemove={() => edit<Of<'relation'>>('Delete row', x => { x.rows.splice(r, 1); })} /></div>
            </div>
          ))}
        </div>
      </div>
      {!expr.rows.length && <p class="bx-empty">This relation has no rows yet.</p>}
      {!ctx.readOnly && <div class="bx-add"><button class="btn ghost sm" onClick={() => edit<Of<'relation'>>('Add row', x => { x.rows.push({ id: uid('row'), cells: x.columns.map(() => blank('literal')) }); })}><IconPlus />Row</button></div>}
    </div>
  );
}

export interface BoxedProps {
  model: DmnModel;
  node: AnyNode;
  expr: Expression;
  scope: ScopeName[];
  readOnly?: boolean;
  valueOf?: (path: string[]) => string | undefined;
  /**
   * For a context at the top: the value of each entry in the selected test case, by entry name. For a
   * conditional, a filter or a loop at the top: the values of its boxes, by the name of the box in the file.
   */
  entryValues?: Record<string, unknown> | null;
}

/** The boxed logic of a decision or BKM. */
export function BoxedEditor({ model, node, expr, scope, readOnly, valueOf, entryValues }: BoxedProps) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const id = node.id;
  const ctx: Ctx = {
    model, id, root: expr, readOnly: !!readOnly, scope, valueOf, closed,
    toggle: key => setClosed(old => { const next = new Set(old); if (next.has(key)) next.delete(key); else next.add(key); return next; }),
    change: (label, path, fn, key) => {
      update(label, m => {
        const el = findNode(m, id);
        const slot = el ? slotOf(el, path) : null;
        return slot ? fn(slot) : 'This part does not exist any more.';
      }, { key });
    },
  };
  return (
    <div class={`boxed${readOnly ? ' read-only' : ''}`}>
      <Body ctx={ctx} path={[]} expr={expr} live={entryValues ?? NONE} depth={0} />
    </div>
  );
}
