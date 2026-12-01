/**
 * Map: the decision requirements diagram, drawn by us in SVG.
 * Nodes can be selected, moved, renamed, connected and deleted. Positions go to the model's diagram.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { select as d3select } from 'd3-selection';
import type { Bounds, DmnModel, Point } from '../engine';
import { useStore, update, select, selectLink, openFocus, layoutNow, show, toast, currentResult, currentCase, type State } from '../store';
import { edgeGeometry, shapeOf, diagramBox, snap, DEFAULT_SIZE } from '../diagram';
import {
  findNode, nodeLabel, createNode, connect, removeNode, removeLink, renameNode, nextKindsFor, neighbours, describeLogic, exprOf,
  KIND_LABEL, HIT_POLICIES, type AnyNode, type NodeKind, type LinkKind,
} from '../model-ops';
import { IconFit, IconLayout, IconTrash, IconEdit, IconOpen, KindGlyph } from './icons';

interface T { x: number; y: number; k: number }

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string): number {
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) measureCtx.font = `12px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'}`;
  }
  return measureCtx ? measureCtx.measureText(text).width : text.length * 7.2;
}

function shapePath(kind: NodeKind, w: number, h: number) {
  if (kind === 'decision') return <rect class="shape" width={w} height={h} rx="4" />;
  if (kind === 'inputData') return <rect class="shape" width={w} height={h} rx={h / 2} />;
  if (kind === 'bkm') return <path class="shape" d={`M12 0H${w}V${h - 12}L${w - 12} ${h}H0V12Z`} />;
  if (kind === 'knowledgeSource') return <path class="shape" d={`M0 0H${w}V${h - 6}C${w * 0.8} ${h - 16} ${w * 0.7} ${h + 5} ${w / 2} ${h - 5}C${w * 0.3} ${h - 15} ${w * 0.2} ${h + 4} 0 ${h - 4}Z`} />;
  if (kind === 'decisionService') return <rect class="shape" width={w} height={h} rx="12" />;
  return <><rect class="shape note-bg" width={w} height={h} /><path class="note-bracket" d={`M12 0H0V${h}H12`} /></>;
}

function chipFor(s: State, model: DmnModel, node: AnyNode): { text: string; tone: 'plain' | 'bad' } | null {
  const result = currentResult(s), c = currentCase(s);
  if (!c) return null;
  if (node.kind === 'decision') {
    const r = result?.evaluation?.decisions[node.id];
    if (!r) return null;
    const check = result?.checks[node.name];
    return { text: show(r.value, 26), tone: check && !check.pass ? 'bad' : 'plain' };
  }
  if (node.kind === 'inputData') {
    // inputs show their value when they are selected or when the selected node reads them
    const sel = findNode(model, s.selectedId);
    const reads = sel && sel.id !== node.id && sel.kind !== 'textAnnotation' && neighbours(model, sel.id).reads.some(r => r.id === node.id);
    if (!reads && sel?.id !== node.id) return null;
    const v = c.inputs?.[node.name];
    if (v === undefined) return null;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const logic = reads ? JSON.stringify(exprOf(sel) ?? '') : '';
      const all = Object.entries(v);
      const used = all.filter(([k]) => logic.includes(node.name + '.' + k));
      const text = (used.length ? used : all).map(([k, x]) => k + ' ' + (typeof x === 'object' && x ? '…' : show(x))).join(', ');
      return { text: text.length > 40 ? text.slice(0, 39) + '…' : text, tone: 'plain' };
    }
    return { text: show(v, 26), tone: 'plain' };
  }
  return null;
}

export function MapView({ narrow, withInspector }: { narrow: boolean; withInspector: boolean }) {
  const s = useStore();
  const model = s.model!;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<any>(null);
  const autoFit = useRef(true);
  const [t, setT] = useState<T>({ x: 0, y: 0, k: 1 });
  const tRef = useRef(t); tRef.current = t;
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: string; sx: number; sy: number; origin: Bounds; moved: boolean } | null>(null);
  const [conn, setConn] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null);
  const [menu, setMenu] = useState<{ from: string; at: Point } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const nodes = useMemo(() => [...model.drgElements, ...model.artifacts.filter(a => a.kind === 'textAnnotation')] as AnyNode[], [model]);
  const override = useMemo(() => {
    if (!drag) return undefined;
    const b = shapeOf(model, drag.id)?.bounds;
    return b ? new Map([[drag.id, { ...b, x: drag.x, y: drag.y }]]) : undefined;
  }, [drag, model]);
  const boundsOf = (id: string) => override?.get(id) ?? shapeOf(model, id)?.bounds;
  const edges = useMemo(() => edgeGeometry(model, override), [model, override]);

  // proposal: nodes and lines that would be new
  const ghost = useMemo(() => {
    const p = s.proposal?.model;
    if (!p) return null;
    const have = new Set(nodes.map(n => n.id));
    const newNodes = ([...p.drgElements, ...p.artifacts.filter(a => a.kind === 'textAnnotation')] as AnyNode[]).filter(n => !have.has(n.id));
    const haveLinks = new Set(edges.map(e => e.link.source + '>' + e.link.target));
    const newEdges = edgeGeometry(p).filter(e => !haveLinks.has(e.link.source + '>' + e.link.target));
    const changed = new Set(s.proposal!.changes.filter(c => c.elementId && have.has(c.elementId)).map(c => c.elementId!));
    return { model: p, nodes: newNodes, edges: newEdges, changed };
  }, [s.proposal, nodes, edges]);

  const toWorld = (clientX: number, clientY: number): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    const tt = tRef.current;
    return { x: (clientX - r.left - tt.x) / tt.k, y: (clientY - r.top - tt.y) / tt.k };
  };

  const fit = (animate = false) => {
    const svg = svgRef.current, z = zoomRef.current;
    if (!svg || !z) return;
    const w = svg.clientWidth, h = svg.clientHeight;
    if (w < 40 || h < 40) return;
    let box = diagramBox(model);
    if (ghost?.model) { const gb = diagramBox(ghost.model); if (gb && box) { const x0 = Math.min(box.x, gb.x), y0 = Math.min(box.y, gb.y); box = { x: x0, y: y0, width: Math.max(box.x + box.width, gb.x + gb.width) - x0, height: Math.max(box.y + box.height, gb.y + gb.height) - y0 }; } }
    if (!box) { d3select(svg).call(z.transform, zoomIdentity.translate(w / 2, h / 2)); return; }
    const pad = narrow ? 28 : 48;
    const k = Math.min(1.15, Math.max(0.3, Math.min((w - pad * 2) / box.width, (h - pad * 2 - 16) / box.height)));
    const tx = (w - box.width * k) / 2 - box.x * k, ty = (h - box.height * k) / 2 - box.y * k + 6;
    const target = zoomIdentity.translate(tx, ty).scale(k);
    void animate;
    d3select(svg).call(z.transform, target);
    autoFit.current = true;
  };
  const fitRef = useRef(fit); fitRef.current = fit;

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const z = d3zoom()
      .scaleExtent([0.25, 2.5])
      .filter((ev: any) => !ev.button && (ev.type === 'wheel' || !(ev.target as Element).closest?.('[data-nozoom]')))
      .on('zoom', (ev: any) => {
        if (ev.sourceEvent) autoFit.current = false;
        setT({ x: ev.transform.x, y: ev.transform.y, k: ev.transform.k });
      });
    zoomRef.current = z;
    d3select(svg).call(z as any).on('dblclick.zoom', null);
    const ro = new ResizeObserver(() => { if (autoFit.current) fitRef.current(); });
    ro.observe(wrapRef.current!);
    return () => { ro.disconnect(); d3select(svg).on('.zoom', null); };
  }, []);
  // fit again when another file is opened or a proposal adds nodes
  useLayoutEffect(() => { autoFit.current = true; fit(); }, [s.filePath, model.id, !!ghost?.nodes.length]);

  const zoomBy = (f: number) => { const svg = svgRef.current; if (svg && zoomRef.current) { d3select(svg).call(zoomRef.current.scaleBy, f); autoFit.current = false; } };

  // ---------------------------------------------------------------- actions

  const addFree = (kind: NodeKind) => {
    const svg = svgRef.current!;
    const c = toWorld(svg.getBoundingClientRect().left + svg.clientWidth / 2, svg.getBoundingClientRect().top + svg.clientHeight / 2);
    let at = { x: snap(c.x), y: snap(c.y) };
    const taken = (p: Point) => (model.diagrams[0]?.shapes ?? []).some(sh => Math.abs(sh.bounds.x + sh.bounds.width / 2 - p.x) < 60 && Math.abs(sh.bounds.y + sh.bounds.height / 2 - p.y) < 40);
    for (let i = 0; i < 30 && taken(at); i++) at = { x: at.x + 40, y: at.y + 40 };
    const place: Record<string, Point> = {};
    let id = '';
    if (update(`Add ${KIND_LABEL[kind].toLowerCase()}`, m => { const n = createNode(m, kind); id = n.id; place[id] = at; }, { place })) { select(id); setRenaming(id); }
  };
  const addConnected = (from: string, kind: NodeKind, at: Point) => {
    const place: Record<string, Point> = {};
    let id = '';
    const ok = update(`Add ${KIND_LABEL[kind].toLowerCase()}`, m => { const n = createNode(m, kind); id = n.id; place[id] = at; return connect(m, from, id); }, { place });
    setMenu(null);
    if (ok) { select(id); setRenaming(id); }
  };
  const remove = (id: string) => { const n = findNode(model, id); if (n) update(`Delete "${nodeLabel(n)}"`, m => removeNode(m, id)); };
  const commitRename = (id: string, value: string) => {
    setRenaming(null);
    const n = findNode(model, id);
    if (!n || value.trim() === nodeLabel(n) || !value.trim()) return;
    update('Rename', (m, tests) => renameNode(m, tests, id, value));
  };

  // ---------------------------------------------------------------- pointer handling

  const nodeAt = (p: Point, except?: string) => nodes.find(n => { const b = boundsOf(n.id); return n.id !== except && b && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height; });

  const onNodeDown = (e: PointerEvent, id: string) => {
    if (e.button !== 0 || renaming === id) return;
    const b = boundsOf(id);
    if (!b) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, origin: b, moved: false };
    setMenu(null);
    if (s.selectedId !== id) select(id);
  };
  const onNodeMove = (e: PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    d.moved = true;
    setDrag({ id: d.id, x: snap(d.origin.x + dx / tRef.current.k), y: snap(d.origin.y + dy / tRef.current.k) });
  };
  const onNodeUp = (e: PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (d?.moved && drag) {
      const { x, y } = drag;
      if (x !== d.origin.x || y !== d.origin.y) update('Move node', m => { const sh = shapeOf(m, d.id); if (sh) { sh.bounds.x = x; sh.bounds.y = y; } }, { moved: new Set([d.id]) });
    }
    setDrag(null);
  };

  const onHandleDown = (e: PointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = toWorld(e.clientX, e.clientY);
    setMenu(null);
    setConn({ from: id, x: p.x, y: p.y, over: null });
  };
  const onHandleMove = (e: PointerEvent) => {
    if (!conn) return;
    const p = toWorld(e.clientX, e.clientY);
    setConn({ ...conn, x: p.x, y: p.y, over: nodeAt(p, conn.from)?.id ?? null });
  };
  const onHandleUp = (e: PointerEvent) => {
    if (!conn) return;
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    const p = toWorld(e.clientX, e.clientY);
    const from = conn.from, over = nodeAt(p, from);
    setConn(null);
    if (over) { update('Connect', m => connect(m, from, over.id)); return; }
    const b = boundsOf(from)!;
    const far = Math.hypot(p.x - (b.x + b.width / 2), p.y - (b.y + b.height / 2)) > Math.max(b.width, b.height) / 2 + 20;
    setMenu({ from, at: far ? p : { x: b.x + b.width / 2, y: b.y - 90 } });
  };

  const onNodeKey = (e: KeyboardEvent, n: AnyNode) => {
    if (renaming) return;
    if (e.key === 'Enter') { e.preventDefault(); if (n.kind === 'textAnnotation') setRenaming(n.id); else openFocus(n.id, narrow); }
    else if (e.key === 'F2') { e.preventDefault(); setRenaming(n.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(n.id); }
    else if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const step = e.shiftKey ? 50 : 10;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      update('Move node', m => { const sh = shapeOf(m, n.id); if (sh) { sh.bounds.x += dx; sh.bounds.y += dy; } }, { moved: new Set([n.id]), key: 'nudge:' + n.id });
    }
  };
  const onMapKey = (e: KeyboardEvent) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedLink && !(e.target as Element).closest('input')) { e.preventDefault(); const id = s.selectedLink; update('Delete connection', m => removeLink(m, id)); }
    if (e.key === 'Escape') { setMenu(null); setConn(null); }
  };

  // ---------------------------------------------------------------- render

  const hot = new Set(edges.filter(e => e.link.target === s.selectedId).map(e => e.link.id));
  const selected = findNode(model, s.selectedId);
  const selB = selected && boundsOf(selected.id);
  const screen = (p: Point) => ({ left: p.x * t.k + t.x, top: p.y * t.k + t.y });
  const marker = (kind: LinkKind, tone: string) => (kind === 'information' ? `url(#arrow-${tone})` : kind === 'knowledge' ? `url(#open-${tone})` : kind === 'authority' ? `url(#dot-${tone})` : undefined);
  const pathOf = (pts: Point[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');

  const renderNode = (n: AnyNode, m: DmnModel, isGhost: boolean) => {
    const b = isGhost ? shapeOf(m, n.id)?.bounds : boundsOf(n.id);
    if (!b) return null;
    const isSel = !isGhost && s.selectedId === n.id;
    const chip = isGhost ? null : chipFor(s, model, n);
    const cw = chip ? textWidth(chip.text) + 20 : 0;
    const label = nodeLabel(n);
    const cls = `node kind-${n.kind}${isSel ? ' selected' : ''}${isGhost ? ' ghost' : ''}${!isGhost && ghost?.changed.has(n.id) ? ' changed' : ''}${conn?.over === n.id ? ' drop' : ''}${drag?.id === n.id ? ' dragging' : ''}`;
    return (
      <g key={n.id} class={cls} transform={`translate(${b.x} ${b.y})`} data-nozoom data-node={n.id}
        tabindex={isGhost ? -1 : 0} role="button" aria-label={`${KIND_LABEL[n.kind]}: ${label}${chip ? ', value ' + chip.text : ''}`} aria-pressed={isSel}
        onPointerDown={isGhost ? undefined : (e: PointerEvent) => onNodeDown(e, n.id)} onPointerMove={onNodeMove} onPointerUp={onNodeUp} onPointerCancel={onNodeUp}
        onDblClick={isGhost ? undefined : () => (n.kind === 'textAnnotation' ? setRenaming(n.id) : openFocus(n.id, narrow))}
        onFocus={isGhost ? undefined : () => { if (s.selectedId !== n.id && !dragRef.current) select(n.id); }}
        onKeyDown={isGhost ? undefined : (e: KeyboardEvent) => onNodeKey(e, n)}>
        {shapePath(n.kind, b.width, b.height)}
        <foreignObject x="0" y="0" width={b.width} height={n.kind === 'knowledgeSource' ? b.height - 8 : b.height}>
          {renaming === n.id
            ? <input class="node-rename" value={label} aria-label="Name" ref={el => { if (el && document.activeElement !== el) { el.focus(); el.select(); } }}
                onPointerDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()}
                onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') commitRename(n.id, (e.target as HTMLInputElement).value); if (e.key === 'Escape') setRenaming(null); }}
                onBlur={e => { if (renaming === n.id) commitRename(n.id, (e.target as HTMLInputElement).value); }} />
            : <div class="node-label"><span>{label || 'No name'}</span>{isGhost && <small>Proposal from Copilot</small>}</div>}
        </foreignObject>
        {chip && (
          <g class={`chip ${chip.tone === 'bad' ? 'bad' : isSel || n.kind === 'inputData' ? 'on' : ''}`} transform={n.kind === 'inputData' ? `translate(${(b.width - cw) / 2} ${b.height - 7})` : `translate(${b.width - cw + 12} ${-11})`}>
            <rect width={cw} height="22" rx="11" />
            <text x={cw / 2} y="15" text-anchor="middle">{chip.text}</text>
          </g>
        )}
        {!isGhost && !renaming && (
          <g class="handle" transform={`translate(${b.width / 2} 0)`} data-nozoom onPointerDown={(e: PointerEvent) => onHandleDown(e, n.id)} onPointerMove={onHandleMove} onPointerUp={onHandleUp}>
            <title>Drag to connect, or to make the next node</title>
            <circle r="12" class="handle-hit" />
            <circle r="7" /><path d="M-3.500 0h7M0-3.500v7" />
          </g>
        )}
      </g>
    );
  };

  const connFrom = conn && boundsOf(conn.from);
  const pct = Math.round(t.k * 100);

  return (
    <section class="map" aria-label="Map" onKeyDown={onMapKey}>
      <div class="map-toolbar" role="toolbar" aria-label="Map tools">
        <span class="tb-label">Add</span>
        {(['decision', 'inputData', 'bkm', 'knowledgeSource', 'textAnnotation'] as NodeKind[]).map(k => (
          <button key={k} class="btn ghost sm" title={`Add ${KIND_LABEL[k].toLowerCase()}`} aria-label={`Add ${KIND_LABEL[k].toLowerCase()}`} onClick={() => addFree(k)}>
            <KindGlyph kind={k} /><span class="tb-text">{KIND_LABEL[k]}</span>
          </button>
        ))}
        <span class="grow" />
        <button class="btn ghost sm" onClick={layoutNow} title="Arrange all nodes in layers"><IconLayout /><span class="tb-text">Auto layout</span></button>
        <button class="btn ghost sm" onClick={() => fit(true)} title="Show the whole diagram"><IconFit /><span class="tb-text">Fit</span></button>
        <span class="zoom">
          <button class="btn ghost sm icon" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)}>−</button>
          <span class="zoom-pct" aria-live="off">{pct}%</span>
          <button class="btn ghost sm icon" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>+</button>
        </span>
      </div>
      <div class="map-body">
        <div class="map-stage" ref={wrapRef} tabIndex={-1}>
          <svg ref={svgRef} class={`map-svg${conn ? ' connecting' : ''}`} onPointerDown={e => { if (e.target === svgRef.current) { setMenu(null); if (s.selectedId || s.selectedLink) select(null); } }}>
            <defs>
              {['base', 'hot', 'sel', 'ghost'].map(tone => (
                <>
                  <marker id={`arrow-${tone}`} class={`mk ${tone}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.500L10 5L0 9.500z" class="fill" /></marker>
                  <marker id={`open-${tone}`} class={`mk ${tone}`} viewBox="0 0 12 12" refX="10.500" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1.500 1.500L10.500 6L1.500 10.500" class="line" /></marker>
                  <marker id={`dot-${tone}`} class={`mk ${tone}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><circle cx="5" cy="5" r="4" class="fill" /></marker>
                </>
              ))}
            </defs>
            <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
              <g class="edges">
                {edges.map(e => {
                  const tone = s.selectedLink === e.link.id ? 'sel' : hot.has(e.link.id) ? 'hot' : 'base';
                  const d = pathOf(e.points);
                  return (
                    <g key={e.link.id} class={`edge ${e.link.kind} ${tone}`} data-nozoom onPointerDown={ev => { ev.stopPropagation(); selectLink(e.link.id); wrapRef.current?.focus(); }}>
                      <path class="edge-hit" d={d} />
                      <path class="edge-line" d={d} marker-end={marker(e.link.kind, tone)} />
                    </g>
                  );
                })}
                {ghost?.edges.map(e => <path key={'g' + e.link.id} class={`edge-line ghost ${e.link.kind}`} d={pathOf(e.points)} marker-end={marker(e.link.kind, 'ghost')} />)}
                {conn && connFrom && <path class="edge-line rubber" d={`M${connFrom.x + connFrom.width / 2} ${connFrom.y}L${conn.x} ${conn.y}`} />}
              </g>
              <g class="nodes">
                {nodes.map(n => renderNode(n, model, false))}
                {ghost?.nodes.map(n => renderNode(n, ghost.model, true))}
              </g>
            </g>
          </svg>
          {!nodes.length && (
            <div class="map-empty">
              <h2>This model is empty</h2>
              <p>Add the first node. Then drag from the small circle on a node to make the next one.</p>
              <div class="row">
                <button class="btn primary" onClick={() => addFree('decision')}>Add a decision</button>
                <button class="btn" onClick={() => addFree('inputData')}>Add input data</button>
              </div>
            </div>
          )}
          {selected && selB && !drag && !conn && !renaming && !menu && (
            <div class="node-actions" style={{ left: `${(selB.x + selB.width / 2) * t.k + t.x}px`, top: `${(selB.y + selB.height) * t.k + t.y + 10}px` }} role="toolbar" aria-label={`Actions for ${nodeLabel(selected)}`}>
              {s.view === 'map' && selected.kind !== 'textAnnotation' && <button class="btn sm" onClick={() => openFocus(selected.id, narrow)}><IconOpen />Open</button>}
              <button class="btn sm" onClick={() => setRenaming(selected.id)} title="Rename (F2)"><IconEdit />Rename</button>
              <button class="btn sm icon" onClick={() => remove(selected.id)} aria-label="Delete" title="Delete (Del)"><IconTrash /></button>
            </div>
          )}
          {s.selectedLink && (() => {
            const e = edges.find(x => x.link.id === s.selectedLink);
            if (!e) return null;
            const a = e.points[0], b = e.points[e.points.length - 1];
            const pos = screen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            return (
              <div class="node-actions" style={{ left: `${pos.left}px`, top: `${pos.top + 8}px` }}>
                <button class="btn sm" onClick={() => { const id = e.link.id; update('Delete connection', m => removeLink(m, id)); }}><IconTrash />Delete connection</button>
              </div>
            );
          })()}
          {menu && (() => {
            const from = findNode(model, menu.from);
            if (!from) return null;
            const pos = screen(menu.at);
            const kinds = nextKindsFor(from.kind);
            return (
              <div class="menu" style={{ left: `${pos.left}px`, top: `${pos.top}px` }} role="menu" aria-label="Make the next node"
                onKeyDown={e => { if (e.key === 'Escape') setMenu(null); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const items = [...(e.currentTarget as Element).querySelectorAll('button')]; const i = items.indexOf(document.activeElement as HTMLButtonElement); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus(); } }}>
                <div class="menu-title">Uses “{nodeLabel(from)}”</div>
                {kinds.map((k, i) => (
                  <button key={k} role="menuitem" ref={el => { if (el && i === 0 && !(el as any)._f) { (el as any)._f = 1; el.focus(); } }} onClick={() => addConnected(menu.from, k, { x: snap(menu.at.x), y: snap(menu.at.y) })}>
                    <KindGlyph kind={k} />{KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            );
          })()}
          <div class="map-hint" aria-hidden="true">{conn ? (conn.over ? 'Release to connect' : 'Release on a node to connect, or on empty space to make a new node') : ''}</div>
        </div>
        {withInspector && <Inspector s={s} narrow={narrow} />}
      </div>
    </section>
  );
}

function Inspector({ s, narrow }: { s: State; narrow: boolean }) {
  const model = s.model!;
  const node = findNode(model, s.selectedId);
  if (!node) {
    return (
      <aside class="inspector" aria-label="Selected node">
        <span class="cap">Nothing selected</span>
        <p class="muted">Select a node to see what it reads and where it is used. Double-click a node to open it in Focus.</p>
      </aside>
    );
  }
  if (node.kind === 'textAnnotation') return <aside class="inspector" aria-label="Selected node"><span class="cap">Note</span><p>{node.text}</p></aside>;
  const n = neighbours(model, node.id);
  const e = exprOf(node);
  const result = node.kind === 'decision' ? currentResult(s)?.evaluation?.decisions[node.id] : undefined;
  const links = (list: AnyNode[]) => (list.length ? list.map(x => <button class="link" onClick={() => select(x.id)}>{nodeLabel(x)}</button>) : <span class="muted">None</span>);
  return (
    <aside class="inspector" aria-label="Selected node">
      <div class="stack-4"><span class="cap">{KIND_LABEL[node.kind]}</span><h2>{node.name}</h2></div>
      {node.kind === 'decision' && node.question && <div class="stack-4"><span class="cap">Question</span><span>{node.question}</span></div>}
      {node.description && <div class="stack-4"><span class="cap">Description</span><span>{node.description}</span></div>}
      <dl class="facts">
        {'variable' in node && <><dt>{node.kind === 'inputData' ? 'Type' : 'Result type'}</dt><dd class="mono">{node.variable.typeRef ?? 'Any'}</dd></>}
        {(node.kind === 'decision' || node.kind === 'bkm') && <><dt>Logic</dt><dd>{describeLogic(node)}</dd></>}
        {e?.kind === 'decisionTable' && <><dt>Hit policy</dt><dd>{HIT_POLICIES.find(h => h.value === e.hitPolicy)?.label}</dd></>}
        {node.kind !== 'inputData' && <><dt>Reads</dt><dd class="links">{links(n.reads)}</dd></>}
        {n.calls.length > 0 && <><dt>Calls</dt><dd class="links">{links(n.calls)}</dd></>}
        <dt>Used by</dt><dd class="links">{links(n.usedBy)}</dd>
        {n.authorities.length > 0 && <><dt>Authority</dt><dd class="links">{links(n.authorities)}</dd></>}
      </dl>
      {result && (
        <div class="stack-4 sep">
          <span class="cap">Result for the selected case</span>
          <span class="big-value">{show(result.value, 60)}</span>
          {result.table && <span class="muted">{result.table.selectedRules.length ? `Rule ${result.table.selectedRules.map(i => i + 1).join(', ')} matched.` : 'No rule matched.'}</span>}
        </div>
      )}
      <button class="btn outline" onClick={() => openFocus(node.id, narrow)}>Open in Focus</button>
    </aside>
  );
}
export { DEFAULT_SIZE, toast };
