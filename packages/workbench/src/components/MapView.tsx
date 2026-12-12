/**
 * Map: the decision requirements diagram, drawn by us in SVG.
 * Nodes can be selected (one or many), moved, renamed, connected and deleted. Lines can get bends.
 * Positions and bends go to the model's diagram, so they are saved with the file.
 */
import { chatName } from '../chat-name';
import { comparisonValue, shown } from '../explore';
import { Sash } from './Sash';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { select as d3select } from 'd3-selection';
import type { Bounds, DmnModel, Point } from '../engine';
import { useStore, getState, update, select, selectMany, selectLink, openFocus, layoutNow, toast, currentResult, currentCase, openAsk, type State } from '../store';
import { edgeGeometry, shapeOf, diagramBox, snap, moveShape, setBends, nearestSegment, dividerY, fitService, serviceMembers, DEFAULT_SIZE } from '../diagram';
import {
  findNode, nodeLabel, createNode, connect, removeNode, removeLink, renameNode, nextKindsFor, neighbours, describeLogic, exprOf,
  KIND_LABEL, HIT_POLICIES, type AnyNode, type NodeKind, type LinkKind,
} from '../model-ops';
import { callsOf, tableCheck, checkLabel } from '../insight';
import { CopilotButton, CopilotItem } from '../copilot/CopilotUI';
import { hasChat, proposalFrom } from '../assistant';
import { actionById } from '../copilot/actions';
import { copilotHidden, isMenuKey, openMenu, runAction, type MenuItem } from '../copilot/ui';
import { IconFit, IconLayout, IconTrash, IconEdit, IconOpen, IconSelect, IconAssistant, KindGlyph } from './icons';
import { HelpLink } from '../help/nav';
import { idSeenFrom, importedInfo, importedOnDiagram } from '../imports/registry';
import { homeOf, openImportedModel, openImports, placeImported } from '../imports/state';
import { ImportedPalette, ImportedMark, ImportedFacts, IconImport, IMPORT_DRAG_TYPE } from '../imports/ImportsUI';
import { placeToolbar, withDecorations } from '../toolbar-place';
import { NODE_ICON_PATHS, nodeIcon, nodeIconPlace, nodeIconTransform } from '../node-icons';

/** The names of the output decisions of an imported decision service, for its box on the Map. */
function gives(model: DmnModel, n: AnyNode): string {
  if (n.kind !== 'decisionService') return '';
  return n.outputDecisions.map(id => { const x = findNode(model, idSeenFrom(n, id)); return x ? importedInfo(x)?.localName ?? nodeLabel(x) : ''; }).filter(Boolean).join(', ');
}
import { ValueInline, lineText } from './ValueView';
import { Markdown, NoteBody } from './Markdown';
import { isMarkdown } from '../markdown';
import { eachWindow } from '../windows';

interface T { x: number; y: number; k: number }
const snapHalf = (v: number) => Math.round(v / 5) * 5;

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string): number {
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) measureCtx.font = `12px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'}`;
  }
  return measureCtx ? measureCtx.measureText(text).width : text.length * 7.2;
}

function shapePath(kind: NodeKind, w: number, h: number, divider?: number) {
  if (kind === 'decision') return <rect class="shape" width={w} height={h} rx="4" />;
  if (kind === 'inputData') return <rect class="shape" width={w} height={h} rx={h / 2} />;
  if (kind === 'bkm') return <path class="shape" d={`M12 0H${w}V${h - 12}L${w - 12} ${h}H0V12Z`} />;
  if (kind === 'knowledgeSource') return <path class="shape" d={`M0 0H${w}V${h - 6}C${w * 0.8} ${h - 16} ${w * 0.7} ${h + 5} ${w / 2} ${h - 5}C${w * 0.3} ${h - 15} ${w * 0.2} ${h + 4} 0 ${h - 4}Z`} />;
  if (kind === 'decisionService') return <><rect class="shape service" width={w} height={h} rx="16" />{divider !== undefined && <path class="service-divider" d={`M0 ${divider}H${w}`} />}</>;
  return <><rect class="shape note-bg" width={w} height={h} /><path class="note-bracket" d={`M12 0H0V${h}H12`} /></>;
}

function chipFor(s: State, model: DmnModel, node: AnyNode): { text: string; tone: 'plain' | 'bad' } | null {
  if (s.comparison && node.kind !== 'textAnnotation') {
    const values = comparisonValue(s.comparison, node.name);
    if (!values) return null;
    const short = (v: unknown) => shown(v).length > 13 ? shown(v).slice(0, 12) + '…' : shown(v);
    return { text: values.changed ? `${short(values.a)} → ${short(values.b)}` : short(values.a), tone: 'plain' };
  }
  const result = currentResult(s), c = currentCase(s);
  if (!c) return null;
  if (node.kind === 'decision') {
    const r = result?.evaluation?.decisions[node.id];
    if (!r) return null;
    const check = result?.checks[node.name];
    return { text: lineText(r.value, 26), tone: check && !check.pass ? 'bad' : 'plain' };
  }
  if (node.kind === 'bkm') {
    // a function has a value each time it is called: show the first call, and how many there were
    const calls = callsOf(result?.evaluation, node.id);
    if (!calls.first) return null;
    return { text: lineText(calls.first.value, 22) + (calls.count > 1 ? ` ×${calls.count}` : ''), tone: 'plain' };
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
      const text = (used.length ? used : all).map(([k, x]) => k + ' ' + (typeof x === 'object' && x ? '…' : lineText(x))).join(', ');
      return { text: text.length > 40 ? text.slice(0, 39) + '…' : text, tone: 'plain' };
    }
    return { text: lineText(v, 26), tone: 'plain' };
  }
  return null;
}

/** The nodes that move when `ids` are dragged: a decision service takes its decisions along. */
function withMembers(model: DmnModel, ids: string[]): string[] {
  const out = new Set(ids);
  for (const id of ids) { const n = model.drgElements.find(e => e.id === id); if (n?.kind === 'decisionService') for (const m of serviceMembers(n)) out.add(m); }
  return [...out];
}

export function MapView({ narrow, withInspector }: { narrow: boolean; withInspector: boolean }) {
  const s = useStore();
  const model = s.model!;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior | null>(null);
  const autoFit = useRef(true);
  const [t, setT] = useState<T>({ x: 0, y: 0, k: 1 });
  const tRef = useRef(t); tRef.current = t;
  const [drag, setDrag] = useState<{ ids: string[]; dx: number; dy: number } | null>(null);
  const dragRef = useRef<{ id: string; ids: string[]; sx: number; sy: number; moved: boolean } | null>(null);
  const byPointer = useRef(false);
  const [conn, setConn] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null);
  const [menu, setMenu] = useState<{ from: string; at: Point } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  /** The size of a note while its corner is dragged. */
  const [resize, setResize] = useState<{ id: string; width: number; height: number } | null>(null);
  const resizeRef = useRef<{ id: string; sx: number; sy: number; width: number; height: number } | null>(null);
  const [boxMode, setBoxMode] = useState(false);
  const boxModeRef = useRef(false); boxModeRef.current = boxMode;
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [bend, setBend] = useState<{ linkId: string; mids: Point[]; index: number } | null>(null);

  const nodes = useMemo(() => {
    // elements of imported models that are on this diagram come with the model's own nodes
    const all = [...model.drgElements, ...importedOnDiagram(model), ...model.artifacts.filter(a => a.kind === 'textAnnotation')] as AnyNode[];
    // frames first, so that the decisions inside a decision service are drawn on top of it
    return [...all.filter(n => n.kind === 'decisionService'), ...all.filter(n => n.kind !== 'decisionService')];
  }, [model, s.importsRev]);
  const [palette, setPalette] = useState(false);
  const override = useMemo(() => {
    if (!drag && !resize) return undefined;
    const map = new Map<string, Bounds>();
    if (drag) for (const id of drag.ids) { const b = shapeOf(model, id)?.bounds; if (b) map.set(id, { ...b, x: b.x + drag.dx, y: b.y + drag.dy }); }
    if (resize) { const b = shapeOf(model, resize.id)?.bounds; if (b) map.set(resize.id, { ...b, width: resize.width, height: resize.height }); }
    return map;
  }, [drag, resize, model]);
  const boundsOf = (id: string) => override?.get(id) ?? shapeOf(model, id)?.bounds;
  const edges = useMemo(() => {
    const list = edgeGeometry(model, override);
    void s.importsRev; // lines to imported nodes are worked out again when the imported models are loaded
    if (!bend) return list;
    return list.map(e => (e.link.id === bend.linkId ? { ...e, points: [e.points[0], ...bend.mids, e.points[e.points.length - 1]] } : e));
  }, [model, override, bend, s.importsRev]);

  // proposal: nodes and lines that would be new
  const ghost = useMemo(() => {
    const p = s.proposal?.model;
    if (!p) return null;
    const have = new Set(nodes.map(n => n.id));
    const newNodes = ([...p.drgElements, ...importedOnDiagram(p), ...p.artifacts.filter(a => a.kind === 'textAnnotation')] as AnyNode[]).filter(n => !have.has(n.id));
    const haveLinks = new Set(edges.map(e => e.link.source + '>' + e.link.target));
    const newEdges = edgeGeometry(p).filter(e => !haveLinks.has(e.link.source + '>' + e.link.target));
    const changed = new Set(s.proposal!.changes.filter(c => c.elementId && have.has(c.elementId) && findNode(p, c.elementId)).map(c => c.elementId!));
    const gone = new Set(nodes.filter(n => !findNode(p, n.id)).map(n => n.id));
    return { model: p, nodes: newNodes, edges: newEdges, changed, gone };
  }, [s.proposal, nodes, edges]);

  const toWorld = (clientX: number, clientY: number): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    const tt = tRef.current;
    return { x: (clientX - r.left - tt.x) / tt.k, y: (clientY - r.top - tt.y) / tt.k };
  };

  const fit = () => {
    const svg = svgRef.current, z = zoomRef.current;
    if (!svg || !z) return;
    const w = svg.clientWidth, h = svg.clientHeight;
    if (w < 40 || h < 40) return;
    let frame = diagramBox(model);
    if (ghost?.model) { const gb = diagramBox(ghost.model); if (gb && frame) { const x0 = Math.min(frame.x, gb.x), y0 = Math.min(frame.y, gb.y); frame = { x: x0, y: y0, width: Math.max(frame.x + frame.width, gb.x + gb.width) - x0, height: Math.max(frame.y + frame.height, gb.y + gb.height) - y0 }; } }
    if (!frame) { d3select(svg).call(z.transform, zoomIdentity.translate(w / 2, h / 2)); return; }
    const pad = narrow ? 28 : 48;
    const k = Math.min(1.15, Math.max(0.3, Math.min((w - pad * 2) / frame.width, (h - pad * 2 - 16) / frame.height)));
    const tx = (w - frame.width * k) / 2 - frame.x * k, ty = (h - frame.height * k) / 2 - frame.y * k + 6;
    d3select(svg).call(z.transform, zoomIdentity.translate(tx, ty).scale(k));
    autoFit.current = true;
  };
  const fitRef = useRef(fit); fitRef.current = fit;

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const z = d3zoom()
      .scaleExtent([0.25, 2.5])
      // a drag on the background moves the diagram, except when it draws the selection box (Shift, or the box tool)
      .filter((ev: any) => !ev.button && (ev.type === 'wheel' || (!ev.shiftKey && !boxModeRef.current && !(ev.target as Element).closest?.('[data-nozoom]'))))
      .on('zoom', (ev: any) => {
        if (ev.sourceEvent) autoFit.current = false;
        setT({ x: ev.transform.x, y: ev.transform.y, k: ev.transform.k });
      });
    zoomRef.current = z;
    d3select(svg).call(z).on('dblclick.zoom', null);
    const ro = new ResizeObserver(() => { if (autoFit.current) fitRef.current(); });
    ro.observe(wrapRef.current!);
    return () => { ro.disconnect(); d3select(svg).on('.zoom', null); };
  }, []);
  // fit again when another file is opened or a proposal adds nodes
  useLayoutEffect(() => { autoFit.current = true; fit(); }, [s.filePath, model.id, !!ghost?.nodes.length]);
  useEffect(() => { const up = () => setTimeout(() => { byPointer.current = false; }, 0); return eachWindow(win => { win.addEventListener('pointerup', up); return () => win.removeEventListener('pointerup', up); }); }, []);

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
    // a new decision service takes the selected decisions as its output decisions
    const chosen = kind === 'decisionService' ? s.selectedIds.filter(x => findNode(model, x)?.kind === 'decision') : [];
    const ok = update(`Add ${KIND_LABEL[kind].toLowerCase()}`, m => {
      const n = createNode(m, kind); id = n.id;
      if (n.kind === 'decisionService' && chosen.length) n.outputDecisions = chosen; else place[id] = at;
    }, { place });
    if (ok) nameNew(id, kind);
  };
  const addConnected = (from: string, kind: NodeKind, at: Point) => {
    const place: Record<string, Point> = {};
    let id = '';
    const ok = update(`Add ${KIND_LABEL[kind].toLowerCase()}`, m => { const n = createNode(m, kind); id = n.id; place[id] = at; return connect(m, from, id); }, { place });
    setMenu(null);
    if (ok) nameNew(id, kind);
  };
  const removeMany = (ids: string[]) => {
    const list = ids.map(id => findNode(model, id)).filter((n): n is AnyNode => !!n);
    if (!list.length) return;
    // an imported node is only taken off the diagram (with the lines to it): the element stays in its own model
    update(list.length === 1 ? (importedInfo(list[0]) ? `Remove ${nodeLabel(list[0])} from the Map` : `Delete "${nodeLabel(list[0])}"`) : `Delete ${list.length} nodes`, m => { for (const n of list) removeNode(m, n.id); });
  };
  const moveMany = (ids: string[], dx: number, dy: number, key?: string) => {
    const all = withMembers(model, ids);
    update(all.length === 1 ? 'Move node' : `Move ${all.length} nodes`, m => { for (const id of all) moveShape(m, id, dx, dy); }, { moved: new Map(all.map(id => [id, { x: dx, y: dy }])), key });
  };
  /** After a node is made: a note opens in its editor, another node gets its name on the Map. */
  const nameNew = (id: string, kind: NodeKind) => { if (kind === 'textAnnotation') openFocus(id, narrow); else { select(id); setRenaming(id); } };
  const commitRename = (id: string, value: string) => {
    setRenaming(null);
    // the model as it is now: after Enter, the box also loses the focus, and that must not be a second step
    const n = findNode(getState().model, id);
    if (!n || value.trim() === nodeLabel(n) || !value.trim()) return;
    update('Rename', (m, tests) => renameNode(m, tests, id, value));
  };

  // ---------------------------------------------------------------- context menus (right-click, the menu key, Shift F10)

  const menuAt = (e: MouseEvent | Element) => ('clientX' in e ? { x: e.clientX, y: e.clientY } : (() => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom + 4 }; })());
  const nodeMenu = (at: MouseEvent | Element, n: AnyNode, returnTo: Element | null) => {
    const group = s.selectedIds.includes(n.id) && s.selectedIds.length > 1 ? s.selectedIds : null;
    if (!group && !s.selectedIds.includes(n.id)) select(n.id);
    setMenu(null);
    const imported = importedInfo(n);
    const items: MenuItem[] = group
      ? [{ key: 'delete', label: `Delete ${group.length} nodes`, icon: <IconTrash />, kbd: 'Del', danger: true, run: () => removeMany(group) }]
      : imported ? [
        { key: 'open', label: 'Open in Focus (read only)', icon: <IconOpen />, kbd: 'Enter', disabled: !!imported.missing, run: () => openFocus(n.id, narrow) },
        { key: 'open-model', label: 'Open in its own model', icon: <IconImport />, disabled: !s.importPaths[imported.namespace], run: () => openImportedModel(imported.namespace) },
        { key: 'delete', label: 'Remove from the Map', icon: <IconTrash />, kbd: 'Del', danger: true, run: () => removeMany([n.id]) },
      ]
      : [
        ...(n.kind === 'textAnnotation'
          ? [{ key: 'open', label: 'Edit the text', icon: <IconEdit />, kbd: 'Enter', run: () => openFocus(n.id, narrow) }]
          : [{ key: 'open', label: 'Open in Focus', icon: <IconOpen />, kbd: 'Enter', run: () => openFocus(n.id, narrow) }, { key: 'rename', label: 'Rename', icon: <IconEdit />, kbd: 'F2', run: () => setRenaming(n.id) }]),
        ...(n.kind === 'decisionService' ? [{ key: 'fit', label: 'Fit around its decisions', icon: <IconFit />, run: () => { update('Fit the decision service', m => fitService(m, n.id)); } }] : []),
        { key: 'delete', label: 'Delete', icon: <IconTrash />, kbd: 'Del', danger: true, run: () => removeMany([n.id]) },
      ];
    return openMenu(menuAt(at), { label: group ? `Menu for ${group.length} selected nodes` : `Menu for ${nodeLabel(n)}`, title: group ? `${group.length} nodes selected` : nodeLabel(n), items, targets: group ? [{ place: 'nodes', elementIds: group }] : imported ? (imported.missing ? [] : [{ place: 'importedNode', elementId: n.id }]) : [{ place: 'node', elementId: n.id }], returnTo: returnTo as SVGGElement | null });
  };
  const linkMenu = (at: MouseEvent | Element, linkId: string, returnTo: Element | null) => {
    selectLink(linkId);
    const bends = bendsOf(linkId).length;
    return openMenu(menuAt(at), {
      label: 'Menu for the connection', title: 'Connection', returnTo: returnTo as SVGGElement | null, targets: [{ place: 'link', linkId }],
      items: [
        { key: 'bend', label: 'Add bend', run: () => addBendInMiddle(linkId) },
        ...(bends ? [{ key: 'straight', label: 'Make the line straight', run: () => { saveBends(linkId, [], 'Make the line straight'); } }] : []),
        { key: 'delete', label: 'Delete connection', icon: <IconTrash />, kbd: 'Del', danger: true, run: () => { update('Delete connection', m => removeLink(m, linkId)); } },
      ],
    });
  };
  const canvasMenu = (e: MouseEvent) => openMenu(menuAt(e), {
    label: 'Menu for the Map', returnTo: null, targets: [{ place: 'canvas' }],
    items: [
      { key: 'add-decision', label: 'Add decision', icon: <KindGlyph kind="decision" />, run: () => addFree('decision') },
      { key: 'add-input', label: 'Add input data', icon: <KindGlyph kind="inputData" />, run: () => addFree('inputData') },
      { key: 'all', label: 'Select all nodes', icon: <IconSelect />, kbd: 'Ctrl A', disabled: !nodes.length, run: () => selectMany(nodes.map(n => n.id)) },
      { key: 'layout', label: 'Auto layout', icon: <IconLayout />, disabled: !nodes.length, run: layoutNow },
      { key: 'fit', label: 'Show the whole diagram', icon: <IconFit />, run: () => fit() },
    ],
  });

  // ---------------------------------------------------------------- pointer handling: nodes

  const nodeAt = (p: Point, except?: string) => [...nodes].reverse().find(n => { const b = boundsOf(n.id); return n.id !== except && n.kind !== 'decisionService' && b && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height; })
    ?? nodes.find(n => { const b = boundsOf(n.id); return n.id !== except && b && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height; });

  const onNodeDown = (e: PointerEvent, id: string) => {
    if (e.button !== 0 || renaming === id) return;
    byPointer.current = true;
    setMenu(null);
    if (e.shiftKey || e.ctrlKey || e.metaKey) { e.stopPropagation(); select(id, true); return; }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const group = s.selectedIds.includes(id) && s.selectedIds.length > 1 ? s.selectedIds : [id];
    dragRef.current = { id, ids: withMembers(model, group), sx: e.clientX, sy: e.clientY, moved: false };
    if (!s.selectedIds.includes(id)) select(id);
  };
  const onNodeMove = (e: PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    d.moved = true;
    setDrag({ ids: d.ids, dx: snap(dx / tRef.current.k), dy: snap(dy / tRef.current.k) });
  };
  const onNodeUp = (e: PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (d?.moved && drag) {
      const { dx, dy } = drag;
      if (dx || dy) update(d.ids.length === 1 ? 'Move node' : `Move ${d.ids.length} nodes`, m => { for (const id of d.ids) moveShape(m, id, dx, dy); }, { moved: new Map(d.ids.map(id => [id, { x: dx, y: dy }])) });
    } else if (d && s.selectedIds.length > 1) select(d.id); // a plain click on one node of a group selects only that node
    setDrag(null);
  };

  // the corner of a selected note changes its size
  const onResizeDown = (e: PointerEvent, id: string) => {
    const b = shapeOf(model, id)?.bounds;
    if (e.button !== 0 || !b) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    resizeRef.current = { id, sx: e.clientX, sy: e.clientY, width: b.width, height: b.height };
  };
  const onResizeMove = (e: PointerEvent) => {
    const r = resizeRef.current;
    if (!r) return;
    const k = tRef.current.k;
    setResize({ id: r.id, width: Math.max(100, snap(r.width + (e.clientX - r.sx) / k)), height: Math.max(40, snap(r.height + (e.clientY - r.sy) / k)) });
  };
  const onResizeUp = (e: PointerEvent) => {
    const r = resizeRef.current;
    resizeRef.current = null;
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (r && resize && (resize.width !== r.width || resize.height !== r.height)) {
      const { width, height } = resize;
      update('Change the size of the note', m => { const shape = shapeOf(m, r.id); if (shape) { shape.bounds.width = width; shape.bounds.height = height; } });
    }
    setResize(null);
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

  // ---------------------------------------------------------------- pointer handling: the selection box

  const boxStart = useRef<Point | null>(null);
  const onStageDown = (e: PointerEvent) => {
    if (e.target !== svgRef.current || e.button !== 0) return;
    setMenu(null);
    if (e.shiftKey || boxMode) {
      const p = toWorld(e.clientX, e.clientY);
      boxStart.current = p;
      svgRef.current!.setPointerCapture(e.pointerId);
      setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      return;
    }
    if (s.selectedId || s.selectedLink || s.selectedIds.length) select(null);
  };
  const onStageMove = (e: PointerEvent) => {
    if (!boxStart.current) return;
    const p = toWorld(e.clientX, e.clientY);
    setBox({ x0: boxStart.current.x, y0: boxStart.current.y, x1: p.x, y1: p.y });
  };
  const onStageUp = (e: PointerEvent) => {
    if (!boxStart.current) return;
    boxStart.current = null;
    try { svgRef.current!.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    const b = box;
    setBox(null);
    if (!b) return;
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    if (x1 - x0 < 4 && y1 - y0 < 4) { select(null); return; }
    // a node is in the box when the box touches it; a decision service only when the box holds all of it
    const hit = nodes.filter(n => { const nb = boundsOf(n.id); if (!nb) return false; return n.kind === 'decisionService' ? nb.x >= x0 && nb.y >= y0 && nb.x + nb.width <= x1 && nb.y + nb.height <= y1 : nb.x < x1 && nb.x + nb.width > x0 && nb.y < y1 && nb.y + nb.height > y0; }).map(n => n.id);
    selectMany(e.shiftKey && !boxMode ? [...new Set([...s.selectedIds, ...hit])] : hit);
    if (boxMode) setBoxMode(false);
  };

  // ---------------------------------------------------------------- line bends

  const bendsOf = (linkId: string) => (edges.find(e => e.link.id === linkId)?.points ?? []).slice(1, -1);
  const saveBends = (linkId: string, mids: Point[], label: string, key?: string) => update(label, m => setBends(m, linkId, mids), { keepLink: true, key });
  const bendDrag = useRef<{ linkId: string; index: number; mids: Point[] } | null>(null);
  const onBendDown = (e: PointerEvent, linkId: string, index: number, insert?: Point) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const mids = bendsOf(linkId).map(p => ({ ...p }));
    if (insert) mids.splice(index, 0, { x: snapHalf(insert.x), y: snapHalf(insert.y) });
    bendDrag.current = { linkId, index, mids };
    setBend({ linkId, mids, index });
  };
  const onBendMove = (e: PointerEvent) => {
    const d = bendDrag.current;
    if (!d) return;
    const p = toWorld(e.clientX, e.clientY);
    d.mids = d.mids.map((m, i) => (i === d.index ? { x: snapHalf(p.x), y: snapHalf(p.y) } : m));
    setBend({ linkId: d.linkId, mids: d.mids, index: d.index });
  };
  const onBendUp = (e: PointerEvent) => {
    const d = bendDrag.current;
    bendDrag.current = null;
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (d) saveBends(d.linkId, d.mids, 'Bend the line');
    setBend(null);
  };
  const addBendAt = (linkId: string, p: Point) => {
    const points = edges.find(e => e.link.id === linkId)?.points;
    if (!points) return;
    const mids = points.slice(1, -1);
    mids.splice(nearestSegment(points, p), 0, { x: snapHalf(p.x), y: snapHalf(p.y) });
    saveBends(linkId, mids, 'Add a bend');
  };
  const addBendInMiddle = (linkId: string) => {
    const points = edges.find(e => e.link.id === linkId)?.points;
    if (!points) return;
    // on the longest part of the line, a little to the side, so that the bend shows at once
    let best = 0, len = -1;
    for (let i = 0; i + 1 < points.length; i++) { const l = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y); if (l > len) { len = l; best = i; } }
    const a = points[best], b = points[best + 1];
    const nx = len ? -(b.y - a.y) / len : 0, ny = len ? (b.x - a.x) / len : 0;
    const mids = points.slice(1, -1);
    mids.splice(best, 0, { x: snapHalf((a.x + b.x) / 2 + nx * 30), y: snapHalf((a.y + b.y) / 2 + ny * 30) });
    saveBends(linkId, mids, 'Add a bend');
  };
  const onBendKey = (e: KeyboardEvent, linkId: string, index: number) => {
    const mids = bendsOf(linkId);
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); mids.splice(index, 1); saveBends(linkId, mids, 'Remove a bend'); return; }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault(); e.stopPropagation();
    const step = e.shiftKey ? 50 : 10;
    mids[index] = { x: mids[index].x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0), y: mids[index].y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0) };
    saveBends(linkId, mids, 'Bend the line', `bend:${linkId}:${index}`);
  };

  // ---------------------------------------------------------------- keyboard

  const onNodeKey = (e: KeyboardEvent, n: AnyNode) => {
    if (renaming) return;
    const group = s.selectedIds.includes(n.id) ? s.selectedIds : [n.id];
    if (isMenuKey(e)) { e.preventDefault(); e.stopPropagation(); nodeMenu(e.currentTarget as Element, n, e.currentTarget as Element); return; }
    if (e.key === 'Enter') { e.preventDefault(); openFocus(n.id, narrow); }
    else if (e.key === ' ' && (e.shiftKey || e.ctrlKey || e.metaKey)) { e.preventDefault(); select(n.id, true); }
    else if (e.key === 'F2') { e.preventDefault(); if (importedInfo(n)) toast('This element is imported. Rename it in its own model.'); else if (n.kind === 'textAnnotation') openFocus(n.id, narrow); else setRenaming(n.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeMany(group); }
    else if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const step = e.shiftKey ? 50 : 10;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      moveMany(group, dx, dy, 'nudge:' + group.join(','));
    }
  };
  const onMapKey = (e: KeyboardEvent) => {
    const typing = (e.target as Element).closest('input, textarea, select');
    if (typing) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedLink) { e.preventDefault(); const id = s.selectedLink; update('Delete connection', m => removeLink(m, id)); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectMany(nodes.map(n => n.id)); }
    if (e.key === 'Escape') { setMenu(null); setConn(null); setBox(null); setBoxMode(false); if (s.selectedIds.length > 1) select(s.selectedId); }
  };

  // ---------------------------------------------------------------- render

  const hot = new Set(edges.filter(e => e.link.target === s.selectedId).map(e => e.link.id));
  const selected = findNode(model, s.selectedId);
  const many = s.selectedIds.length > 1;
  const selB = selected && boundsOf(selected.id);
  const screen = (p: Point) => ({ left: p.x * t.k + t.x, top: p.y * t.k + t.y });
  // The toolbar of the selection goes below it, or to another side when a node is below. Its size is measured.
  // The frame of a decision service of this model is not in the way: it is around its nodes. An imported one is a plain node.
  const [barSize, setBarSize] = useState({ width: 250, height: 38 });
  const measureBar = (el: HTMLDivElement | null) => {
    if (!el || !el.offsetWidth) return;
    if (Math.abs(el.offsetWidth - barSize.width) > 1 || Math.abs(el.offsetHeight - barSize.height) > 1) setBarSize({ width: el.offsetWidth, height: el.offsetHeight });
  };
  const barPlace = (box: Bounds) => {
    const onScreen = (b: Bounds) => ({ x: b.x * t.k + t.x, y: b.y * t.k + t.y, width: b.width * t.k, height: b.height * t.k });
    const others = nodes.filter(n => !(n.kind === 'decisionService' && !importedInfo(n)) && !s.selectedIds.includes(n.id) && n.id !== selected?.id)
      .map(n => boundsOf(n.id)).filter((b): b is Bounds => !!b).map(b => withDecorations(onScreen(b), t.k));
    const svg = svgRef.current;
    const place = placeToolbar(onScreen(box), others, barSize, { width: svg?.clientWidth || 4000, height: svg?.clientHeight || 4000 });
    return { style: { left: `${place.centerX}px`, top: `${place.top}px` }, side: place.side };
  };
  const marker = (kind: LinkKind, tone: string) => (kind === 'information' ? `url(#arrow-${tone})` : kind === 'knowledge' ? `url(#open-${tone})` : kind === 'authority' ? `url(#dot-${tone})` : undefined);
  const pathOf = (pts: Point[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');
  const nameOf = (id: string) => { const n = findNode(model, id); return n ? nodeLabel(n) : id; };

  const renderNode = (n: AnyNode, m: DmnModel, isGhost: boolean) => {
    const b = isGhost ? shapeOf(m, n.id)?.bounds : boundsOf(n.id);
    if (!b) return null;
    const isSel = !isGhost && s.selectedIds.includes(n.id);
    const isMain = isSel && s.selectedId === n.id;
    const chip = isGhost ? null : chipFor(s, model, n);
    const cw = chip ? textWidth(chip.text) + 20 : 0;
    const label = nodeLabel(n);
    const imported = importedInfo(n);
    // an imported decision service is a plain box: its decisions are not on this diagram
    const isService = n.kind === 'decisionService' && !imported;
    const shape = isService ? shapeOf(m, n.id) : undefined;
    // the icon of what is in the node: the kind of logic, the kind of data, or a document (node-icons.ts)
    const ico = n.kind === 'decisionService' ? null : nodeIcon(m, n);
    const icoAt = ico ? nodeIconPlace(n.kind, b.height, !!imported) : null;
    // for a screen reader: "Decision: Price, decision table, 3 rules". The shape already says "knowledge source".
    const icoText = ico && n.kind !== 'knowledgeSource' ? ', ' + (/^[A-Z][a-z]/.test(ico.title) ? ico.title.charAt(0).toLowerCase() + ico.title.slice(1) : ico.title) : '';
    const cls = `node kind-${n.kind}${ico ? ' has-icon' : ''}${imported ? ' imported' : ''}${imported?.missing ? ' missing' : ''}${isSel ? ' selected' : ''}${isMain ? ' main' : ''}${isGhost ? ' ghost' : ''}${!isGhost && ghost?.changed.has(n.id) ? ' changed' : ''}${!isGhost && ghost?.gone.has(n.id) ? ' gone' : ''}${conn?.over === n.id ? ' drop' : ''}${drag?.ids.includes(n.id) ? ' dragging' : ''}`;
    return (
      <g key={n.id} class={cls} transform={`translate(${b.x} ${b.y})`} data-nozoom data-node={n.id}
        data-compared={!isGhost && n.kind !== 'textAnnotation' && comparisonValue(s.comparison, n.name)?.changed ? 'changed' : undefined}
        tabindex={isGhost ? -1 : 0} role="button" aria-label={`${imported ? 'Imported ' + KIND_LABEL[n.kind].toLowerCase() : KIND_LABEL[n.kind]}: ${label}${imported?.missing ? ', not found' : icoText}${chip ? ', value ' + chip.text : ''}${ghost?.gone.has(n.id) ? ', the proposal removes it' : ''}`} aria-pressed={isSel}
        onPointerDown={isGhost ? undefined : (e: PointerEvent) => onNodeDown(e, n.id)} onPointerMove={onNodeMove} onPointerUp={onNodeUp} onPointerCancel={onNodeUp}
        onDblClick={isGhost ? undefined : () => openFocus(n.id, narrow)}
        onContextMenu={isGhost || renaming === n.id ? undefined : (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); nodeMenu(e, n, e.currentTarget as Element); }}
        onFocus={isGhost ? undefined : () => { if (!byPointer.current && !s.selectedIds.includes(n.id) && !dragRef.current) select(n.id); }}
        onKeyDown={isGhost ? undefined : (e: KeyboardEvent) => onNodeKey(e, n)}>
        {shapePath(n.kind, b.width, b.height, shape ? dividerY(shape) - shape.bounds.y : undefined)}
        <foreignObject x="0" y="0" width={b.width} height={isService ? 34 : n.kind === 'knowledgeSource' ? b.height - 8 : b.height}>
          {renaming === n.id
            ? <input class="node-rename" value={label} aria-label="Name" ref={el => { if (el && el.ownerDocument.activeElement !== el) { el.focus(); el.select(); } }}
                onPointerDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()}
                onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') commitRename(n.id, (e.target as HTMLInputElement).value); if (e.key === 'Escape') setRenaming(null); }}
                onBlur={e => { if (renaming === n.id) commitRename(n.id, (e.target as HTMLInputElement).value); }} />
            : n.kind === 'textAnnotation'
              ? <NoteBody text={n.text} markdown={isMarkdown(n)} size={`${b.width}x${b.height}`}>{isGhost && <small>{proposalFrom()}</small>}</NoteBody>
            : imported
              ? <div class="node-label" title={imported.alsoAs ? `${label}. Also: ${imported.alsoAs.join(', ')}` : undefined}>
                  <span>{imported.importName && <i class="imp-prefix">{imported.importName}.</i>}{imported.localName}</span>
                  {n.kind === 'decisionService' && gives(m, n) && <small class="imp-gives" data-service-gives>gives {gives(m, n)}</small>}
                  {imported.alsoAs && <small class="imp-also" data-also-as>also {imported.alsoAs.join(', ')}</small>}
                  {isGhost && <small>{proposalFrom()}</small>}
                </div>
              : <div class="node-label"><span>{label || 'No name'}</span>{isGhost && <small>{proposalFrom()}</small>}</div>}
        </foreignObject>
        {ico && icoAt && (
          <g class="node-icon" transform={nodeIconTransform(icoAt)} data-node-icon={ico.name}>
            <title>{ico.title}</title>
            <rect class="node-icon-hit" width="16" height="16" />
            {NODE_ICON_PATHS[ico.name].map(d => <path d={d} />)}
          </g>
        )}
        {imported && <ImportedMark missing={!!imported.missing} />}
        {chip && (
          <g class={`chip ${chip.tone === 'bad' ? 'bad' : isMain || n.kind === 'inputData' ? 'on' : ''}`} transform={n.kind === 'inputData' ? `translate(${(b.width - cw) / 2} ${b.height - 7})` : `translate(${b.width - cw + 12} ${-11})`}>
            <rect width={cw} height="22" rx="11" />
            <text x={cw / 2} y="15" text-anchor="middle">{chip.text}</text>
          </g>
        )}
        {!isGhost && isMain && n.kind === 'textAnnotation' && s.selectedIds.length === 1 && (
          <g class="note-resize" transform={`translate(${b.width} ${b.height})`} data-nozoom data-note-resize onPointerDown={(e: PointerEvent) => onResizeDown(e, n.id)} onPointerMove={onResizeMove} onPointerUp={onResizeUp} onPointerCancel={onResizeUp}>
            <title>Drag to change the size of the note</title>
            <rect x="-16" y="-16" width="22" height="22" class="note-resize-hit" />
            <path d="M-10 -2 -2 -10M-6 -2l4 -4" />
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
  const selEdge = s.selectedLink ? edges.find(x => x.link.id === s.selectedLink) : undefined;
  const hint = conn ? (conn.over ? 'Release to connect' : 'Release on a node to connect, or on empty space to make a new node')
    : box || boxMode ? 'Drag a box around the nodes that you want to select'
    : selEdge ? 'Drag a small circle to bend the line. Double-click a bend to remove it.'
    : many ? `${s.selectedIds.length} nodes selected. Drag one of them, or use the arrow keys, to move them all.` : '';

  return (
    <section class="map" aria-label="Map" onKeyDown={onMapKey}>
      <div class="map-toolbar" role="toolbar" aria-label="Map tools">
        <span class="tb-label">Add</span>
        {(['decision', 'inputData', 'bkm', 'knowledgeSource', 'decisionService', 'textAnnotation'] as NodeKind[]).map(k => (
          <button key={k} class="btn ghost sm" title={k === 'decisionService' ? 'Add decision service. Select its decisions first to put them inside.' : `Add ${KIND_LABEL[k].toLowerCase()}`} aria-label={`Add ${KIND_LABEL[k].toLowerCase()}`} onClick={() => addFree(k)}>
            <KindGlyph kind={k} /><span class="tb-text">{KIND_LABEL[k]}</span>
          </button>
        ))}
        <span class="grow" />
        <button class={`btn ghost sm imports-btn${s.imports.some(i => i.state !== 'loaded') ? ' warn' : ''}`} data-imports aria-expanded={palette} aria-label="Imports" title={s.imports.length ? 'Imported models: put their elements on the Map, or manage the imports' : 'Import another model, to use its decisions, inputs, functions and types'}
          onClick={() => (s.imports.length ? setPalette(!palette) : openImports())}><IconImport /><span class="tb-text">Imports{s.imports.length ? ` (${s.imports.length})` : ''}</span></button>
        <button class="btn ghost sm icon" aria-pressed={boxMode} aria-label="Select with a box" title="Select several nodes with a box (or hold Shift and drag)" onClick={() => setBoxMode(!boxMode)}><IconSelect /></button>
        <button class="btn ghost sm" onClick={layoutNow} title="Arrange all nodes in layers. Line bends are removed."><IconLayout /><span class="tb-text">Auto layout</span></button>
        <button class="btn ghost sm" onClick={() => fit()} title="Show the whole diagram"><IconFit /><span class="tb-text">Fit</span></button>
        <span class="zoom">
          <button class="btn ghost sm icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.25)}>−</button>
          <span class="zoom-pct" aria-live="off">{pct}%</span>
          <button class="btn ghost sm icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.25)}>+</button>
        </span>
        <HelpLink section="map" about="the Map" />
      </div>
      <div class="map-body">
        <div class="map-stage" ref={wrapRef} tabIndex={-1}
          onDragOver={(e: DragEvent) => { if (e.dataTransfer?.types.includes(IMPORT_DRAG_TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
          onDrop={(e: DragEvent) => { const id = e.dataTransfer?.getData(IMPORT_DRAG_TYPE); if (!id) return; e.preventDefault(); const p = toWorld(e.clientX, e.clientY); placeImported(id, { x: snap(p.x), y: snap(p.y) }); }}>
          {palette && s.imports.length > 0 && (
            <ImportedPalette s={s} onClose={() => setPalette(false)} onPlace={id => {
              // in the middle of what is shown, a little lower for each node that is there already
              const svg = svgRef.current!;
              const r = svg.getBoundingClientRect();
              const c = toWorld(r.left + svg.clientWidth / 2, r.top + svg.clientHeight / 2);
              let at = { x: snap(c.x), y: snap(c.y) };
              const taken = (p: Point) => (model.diagrams[0]?.shapes ?? []).some(sh => Math.abs(sh.bounds.x + sh.bounds.width / 2 - p.x) < 60 && Math.abs(sh.bounds.y + sh.bounds.height / 2 - p.y) < 40);
              for (let i = 0; i < 30 && taken(at); i++) at = { x: at.x + 40, y: at.y + 40 };
              placeImported(id, at);
            }} />
          )}
          <svg ref={svgRef} class={`map-svg${conn ? ' connecting' : ''}${boxMode || box ? ' boxing' : ''}`} onPointerDown={onStageDown} onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerCancel={onStageUp}
            onContextMenu={(e: MouseEvent) => { if (e.target === svgRef.current && canvasMenu(e)) e.preventDefault(); }}>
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
              <g class="nodes frames">{nodes.filter(n => n.kind === 'decisionService').map(n => renderNode(n, model, false))}</g>
              <g class="edges">
                {edges.map(e => {
                  const tone = s.selectedLink === e.link.id ? 'sel' : hot.has(e.link.id) ? 'hot' : 'base';
                  const d = pathOf(e.points);
                  // a line of an imported model: it shows how the imported elements depend on each other, and it cannot be changed
                  if (e.link.imported) return (
                    <g key={e.link.id} class={`edge ${e.link.kind} imported ${hot.has(e.link.id) ? 'hot' : 'base'}`} data-edge={e.link.id} role="img"
                      aria-label={`Connection from ${nameOf(e.link.source)} to ${nameOf(e.link.target)}, in the imported model`}>
                      <path class="edge-line" d={d} marker-end={marker(e.link.kind, hot.has(e.link.id) ? 'hot' : 'base')} />
                    </g>
                  );
                  return (
                    <g key={e.link.id} class={`edge ${e.link.kind} ${tone}`} data-nozoom data-edge={e.link.id} tabindex={0} role="button" aria-pressed={tone === 'sel'}
                      aria-label={`Connection from ${nameOf(e.link.source)} to ${nameOf(e.link.target)}`}
                      onPointerDown={ev => { ev.stopPropagation(); selectLink(e.link.id); }}
                      onDblClick={ev => { ev.stopPropagation(); addBendAt(e.link.id, toWorld(ev.clientX, ev.clientY)); }}
                      onContextMenu={(ev: MouseEvent) => { ev.preventDefault(); ev.stopPropagation(); linkMenu(ev, e.link.id, ev.currentTarget as Element); }}
                      onKeyDown={(ev: KeyboardEvent) => { if (ev.target !== ev.currentTarget) return; if (isMenuKey(ev)) { ev.preventDefault(); linkMenu(ev.currentTarget as Element, e.link.id, ev.currentTarget as Element); } else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectLink(e.link.id); } }}>
                      <path class="edge-hit" d={d} />
                      <path class="edge-line" d={d} marker-end={marker(e.link.kind, tone)} />
                    </g>
                  );
                })}
                {ghost?.edges.map(e => <path key={'g' + e.link.id} class={`edge-line ghost ${e.link.kind}`} d={pathOf(e.points)} marker-end={marker(e.link.kind, 'ghost')} />)}
                {conn && connFrom && <path class="edge-line rubber" d={`M${connFrom.x + connFrom.width / 2} ${connFrom.y}L${conn.x} ${conn.y}`} />}
              </g>
              <g class="nodes">
                {nodes.filter(n => n.kind !== 'decisionService').map(n => renderNode(n, model, false))}
                {ghost?.nodes.map(n => renderNode(n, ghost.model, true))}
              </g>
              {selEdge && (
                <g class="bends" data-nozoom>
                  {selEdge.points.slice(0, -1).map((a, i) => {
                    const b2 = selEdge.points[i + 1];
                    if (Math.hypot(b2.x - a.x, b2.y - a.y) < 36) return null;
                    const mid = { x: (a.x + b2.x) / 2, y: (a.y + b2.y) / 2 };
                    return <circle key={'a' + i} class="bend-add" cx={mid.x} cy={mid.y} r={5 / Math.max(t.k, 0.6)} onPointerDown={(e: PointerEvent) => onBendDown(e, selEdge.link.id, i, mid)} onPointerMove={onBendMove} onPointerUp={onBendUp}><title>Drag to bend the line here</title></circle>;
                  })}
                  {selEdge.points.slice(1, -1).map((p, i) => (
                    <circle key={'b' + i} class="bend" data-bend={i} cx={p.x} cy={p.y} r={6 / Math.max(t.k, 0.6)} tabindex={0} role="button" aria-label={`Bend ${i + 1} of the line. The arrow keys move it. Delete removes it.`}
                      onPointerDown={(e: PointerEvent) => onBendDown(e, selEdge.link.id, i)} onPointerMove={onBendMove} onPointerUp={onBendUp}
                      onDblClick={(e: MouseEvent) => { e.stopPropagation(); const mids = bendsOf(selEdge.link.id); mids.splice(i, 1); saveBends(selEdge.link.id, mids, 'Remove a bend'); }}
                      onKeyDown={(e: KeyboardEvent) => onBendKey(e, selEdge.link.id, i)}><title>Drag to move. Double-click to remove.</title></circle>
                  ))}
                </g>
              )}
              {box && <rect class="select-box" x={Math.min(box.x0, box.x1)} y={Math.min(box.y0, box.y1)} width={Math.abs(box.x1 - box.x0)} height={Math.abs(box.y1 - box.y0)} />}
            </g>
          </svg>
          {!nodes.length && !ghost?.nodes.length && (
            <div class="map-empty">
              <h2>This model is empty</h2>
              <p>Add the first node. Then drag from the small circle on a node to make the next one.{hasChat() && ` Or let ${chatName} build the model from a policy text.`}</p>
              <div class="row">
                <button class="btn primary" onClick={() => addFree('decision')}>Add a decision</button>
                <button class="btn" onClick={() => addFree('inputData')}>Add input data</button>
                {hasChat() && <button class="btn outline" data-action="build-model" title={`Paste the text of a policy. ${chatName} proposes the decisions, the tables and the tests.`} onClick={() => (copilotHidden() ? openAsk({ preset: 'build' }) : runAction(actionById('build-model')!, { place: 'canvas' }))}><IconAssistant />Build a model from a policy text</button>}
              </div>
            </div>
          )}
          {many && !drag && !conn && !box && (() => {
            const boxes = s.selectedIds.map(id => boundsOf(id)).filter((b): b is Bounds => !!b);
            if (!boxes.length) return null;
            const x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y));
            const place = barPlace({ x: x0, y: y0, width: Math.max(...boxes.map(b => b.x + b.width)) - x0, height: Math.max(...boxes.map(b => b.y + b.height)) - y0 });
            return (
              <div class="node-actions" ref={measureBar} data-side={place.side} style={place.style} role="toolbar" aria-label="Actions for the selected nodes">
                <span class="node-actions-text">{s.selectedIds.length} selected</span>
                <CopilotButton cls="btn sm" label={chatName} targets={[{ place: 'nodes', elementIds: s.selectedIds }]} />
                <button class="btn sm" onClick={() => removeMany(s.selectedIds)} title="Delete the selected nodes (Del)"><IconTrash />Delete</button>
              </div>
            );
          })()}
          {!many && selected && selB && !drag && !conn && !renaming && !menu && (place => (
            <div class="node-actions" ref={measureBar} data-side={place.side} style={place.style} role="toolbar" aria-label={`Actions for ${nodeLabel(selected)}`}>
              {s.view === 'map' && selected.kind !== 'textAnnotation' && <button class="btn sm" onClick={() => openFocus(selected.id, narrow)} title="Open in Focus (Enter)"><IconOpen />Open</button>}
              {selected.kind === 'textAnnotation' && <button class="btn sm" data-note-edit onClick={() => openFocus(selected.id, narrow)} title="Edit the text in Focus (Enter)"><IconEdit />Edit</button>}
              {!importedInfo(selected) && selected.kind !== 'textAnnotation' && <button class="btn sm" onClick={() => setRenaming(selected.id)} title="Rename (F2)"><IconEdit />Rename</button>}
              {importedInfo(selected) && s.importPaths[importedInfo(selected)!.namespace] && <button class="btn sm" data-open-own onClick={() => openImportedModel(importedInfo(selected)!.namespace)} title="Open the model that this element belongs to"><IconImport />Its own model</button>}
              {selected.kind === 'decisionService' && <button class="btn sm" onClick={() => update('Fit the decision service', m => fitService(m, selected.id))} title="Make the frame fit around its decisions"><IconFit />Fit</button>}
              {!importedInfo(selected)?.missing && <CopilotButton cls="btn sm" label={narrow ? undefined : chatName} targets={[{ place: importedInfo(selected) ? 'importedNode' : 'node', elementId: selected.id }]} />}
              <button class="btn sm icon" onClick={() => removeMany([selected.id])} aria-label={importedInfo(selected) ? 'Remove from the Map' : 'Delete'} title={importedInfo(selected) ? 'Remove from the Map (Del). The element stays in its own model.' : 'Delete (Del)'}><IconTrash /></button>
            </div>
          ))(barPlace(selB))}
          {selEdge && !bend && (() => {
            const pts = selEdge.points;
            const a = pts[Math.floor((pts.length - 1) / 2)], b = pts[Math.ceil((pts.length - 1) / 2)] ?? a;
            const pos = screen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            const id = selEdge.link.id;
            return (
              <div class="node-actions" style={{ left: `${pos.left}px`, top: `${pos.top + 14}px` }} role="toolbar" aria-label="Actions for the connection">
                <button class="btn sm" onClick={() => addBendInMiddle(id)} title="Add a bend to the line. You can also double-click the line.">Add bend</button>
                {pts.length > 2 && <button class="btn sm" onClick={() => saveBends(id, [], 'Make the line straight')} title="Remove all bends">Straight</button>}
                <CopilotButton cls="btn sm" targets={[{ place: 'link', linkId: id }]} />
                <button class="btn sm icon" onClick={() => update('Delete connection', m => removeLink(m, id))} aria-label="Delete connection" title="Delete connection (Del)"><IconTrash /></button>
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
                onKeyDown={e => { if (e.key === 'Escape') setMenu(null); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const items = [...(e.currentTarget as Element).querySelectorAll('button')]; const i = items.indexOf((e.currentTarget as Element).ownerDocument.activeElement as HTMLButtonElement); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus(); } }}>
                <div class="menu-title">Uses “{nodeLabel(from)}”</div>
                {kinds.map((k, i) => (
                  <button key={k} role="menuitem" ref={el => { const b = el as (HTMLButtonElement & { _f?: number }) | null; if (b && i === 0 && !b._f) { b._f = 1; b.focus(); } }} onClick={() => addConnected(menu.from, k, { x: snap(menu.at.x), y: snap(menu.at.y) })}>
                    <KindGlyph kind={k} />{KIND_LABEL[k]}
                  </button>
                ))}
                {from.kind !== 'textAnnotation' && hasChat() && <div class="cp-next" role="none"><CopilotItem action={actionById('suggest-next')!} target={{ place: 'next', elementId: from.id }} onDone={() => setMenu(null)} /></div>}
              </div>
            );
          })()}
          <div class="map-hint" aria-hidden="true">{hint}</div>
        </div>
        {withInspector && <Sash pane="inspector" sizes="after" min={240} rest={380} label="Width of the panel of the selected node" />}
        {withInspector && <Inspector s={s} narrow={narrow} />}
      </div>
    </section>
  );
}

function Inspector({ s, narrow }: { s: State; narrow: boolean }) {
  const model = s.model!;
  const node = findNode(model, s.selectedId);
  if (s.selectedIds.length > 1) {
    return (
      <aside class="inspector" aria-label="Selected nodes">
        <span class="cap">{s.selectedIds.length} nodes selected</span>
        <ul class="plain-list">{s.selectedIds.map(id => findNode(model, id)).filter((n): n is AnyNode => !!n).map(n => <li><button class="link" onClick={() => select(n.id)}>{nodeLabel(n)}</button> <span class="muted">{KIND_LABEL[n.kind]}</span></li>)}</ul>
        <p class="muted">Drag one of them to move them all. The arrow keys move them in small steps.</p>
      </aside>
    );
  }
  if (!node) {
    return (
      <aside class="inspector" aria-label="Selected node">
        <span class="cap">Nothing selected</span>
        <p class="muted">Select a node to see what it reads and where it is used. Double-click a node to open it in Focus.</p>
        <p class="muted">Hold Shift and click to select more nodes, or hold Shift and drag a box around them.</p>
      </aside>
    );
  }
  if (node.kind === 'textAnnotation') return <aside class="inspector" aria-label="Selected node"><span class="cap">Note</span>{isMarkdown(node) ? <Markdown text={node.text} links cls="note-inspect" /> : <p class="note-plain">{node.text}</p>}</aside>;
  const n = neighbours(model, node.id);
  const e = exprOf(node);
  const result = node.kind === 'decision' ? currentResult(s)?.evaluation?.decisions[node.id] : undefined;
  const calls = node.kind === 'bkm' ? callsOf(currentResult(s)?.evaluation, node.id) : null;
  const shownCase = currentCase(s);
  const caseCaption = shownCase ? `Test case “${shownCase.name}”` : undefined;
  // an imported element that is not on the Map has no node to select: its link opens it in Focus
  const links = (list: AnyNode[]) => (list.length ? list.map(x => <button class="link" onClick={() => (shapeOf(model, x.id) ? select(x.id) : openFocus(x.id))}>{nodeLabel(x)}</button>) : <span class="muted">None</span>);
  return (
    <aside class="inspector" aria-label="Selected node">
      <div class="stack-4"><span class="cap">{importedInfo(node) ? 'Imported ' + KIND_LABEL[node.kind].toLowerCase() : KIND_LABEL[node.kind]}</span><h2>{node.name}</h2></div>
      <ImportedFacts s={s} node={node} />
      {node.kind === 'decision' && node.question && <div class="stack-4"><span class="cap">Question</span><span>{node.question}</span></div>}
      {node.description && <div class="stack-4"><span class="cap">Description</span><span>{node.description}</span></div>}
      <dl class="facts">
        {'variable' in node && <><dt>{node.kind === 'inputData' ? 'Type' : 'Result type'}</dt><dd class="mono">{node.variable.typeRef ?? 'Any'}</dd></>}
        {(node.kind === 'decision' || node.kind === 'bkm') && <><dt>Logic</dt><dd>{describeLogic(node)}</dd></>}
        {e?.kind === 'decisionTable' && <><dt>Hit policy</dt><dd>{HIT_POLICIES.find(h => h.value === e.hitPolicy)?.label}</dd><dt>Check</dt><dd>{checkLabel(tableCheck(homeOf(model, node).model, homeOf(model, node).id))}</dd></>}
        {node.kind !== 'inputData' && node.kind !== 'decisionService' && <><dt>Reads</dt><dd class="links">{links(n.reads)}</dd></>}
        {n.calls.length > 0 && <><dt>Calls</dt><dd class="links">{links(n.calls)}</dd></>}
        {node.kind === 'decisionService' && <><dt>Outputs</dt><dd class="links">{links(node.outputDecisions.map(id => findNode(model, idSeenFrom(node, id))).filter((x): x is AnyNode => !!x))}</dd><dt>Inside</dt><dd class="links">{links(node.encapsulatedDecisions.map(id => findNode(model, idSeenFrom(node, id))).filter((x): x is AnyNode => !!x))}</dd></>}
        <dt>Used by</dt><dd class="links">{links(n.usedBy)}</dd>
        {n.authorities.length > 0 && <><dt>Authority</dt><dd class="links">{links(n.authorities)}</dd></>}
      </dl>
      {result && (
        <div class="stack-4 sep">
          <span class="cap">Result for the selected case</span>
          <div class="big-value"><ValueInline value={result.value} title={node.name} caption={caseCaption} max={60} maxRows={4} /></div>
          {result.table && <span class="muted">{result.table.selectedRules.length ? `Rule ${result.table.selectedRules.map(i => i + 1).join(', ')} matched.` : 'No rule matched.'}</span>}
        </div>
      )}
      {calls?.first && (
        <div class="stack-4 sep">
          <span class="cap">{calls.count === 1 ? 'Result of its call in the selected case' : `First of ${calls.count} calls in the selected case`}</span>
          <div class="big-value"><ValueInline value={calls.first.value} title={`${node.name}, first call`} caption={caseCaption} max={60} maxRows={4} /></div>
        </div>
      )}
      <button class="btn outline" onClick={() => openFocus(node.id, narrow)}>Open in Focus</button>
    </aside>
  );
}
export { DEFAULT_SIZE, toast };
