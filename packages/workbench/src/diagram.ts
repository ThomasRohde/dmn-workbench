/**
 * Diagram geometry: where nodes are, where lines touch them, and auto layout.
 * Positions live in `model.diagrams[0]` (DMNDI), so they are saved with the .dmn file.
 */
import dagre from '@dagrejs/dagre';
import type { DmnModel, Diagram, Bounds, Point, DiagramShape } from './engine';
import { ensureRequirementIds, linksOf, uid, type NodeKind, type Link } from './model-ops';

export const DEFAULT_SIZE: Record<NodeKind, { width: number; height: number }> = {
  decision: { width: 180, height: 52 },
  inputData: { width: 150, height: 40 },
  bkm: { width: 170, height: 46 },
  knowledgeSource: { width: 160, height: 50 },
  decisionService: { width: 320, height: 200 },
  textAnnotation: { width: 160, height: 46 },
};
export const GRID = 10;
export const snap = (v: number) => Math.round(v / GRID) * GRID;

export function mainDiagram(model: DmnModel): Diagram {
  if (!model.diagrams.length) model.diagrams.push({ id: uid('diagram'), name: 'DRD', shapes: [], edges: [] });
  return model.diagrams[0];
}
export function shapeOf(model: DmnModel, id: string): DiagramShape | undefined {
  return model.diagrams[0]?.shapes.find(s => s.dmnElementRef === id);
}
function allNodes(model: DmnModel): { id: string; kind: NodeKind }[] {
  return [
    ...model.drgElements.map(e => ({ id: e.id, kind: e.kind as NodeKind })),
    ...model.artifacts.filter(a => a.kind === 'textAnnotation').map(a => ({ id: a.id, kind: 'textAnnotation' as NodeKind })),
  ];
}

const centre = (b: Bounds): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** The point where a line from the middle of a node towards `toward` leaves the node outline. */
export function clipToNode(kind: NodeKind, b: Bounds, toward: Point): Point {
  const c = centre(b);
  const dx = toward.x - c.x, dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const hw = b.width / 2, hh = b.height / 2;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  const p = { x: c.x + dx * t, y: c.y + dy * t };
  if (kind === 'inputData') {
    const r = hh;
    const left = b.x + r, right = b.x + b.width - r;
    if (p.x < left || p.x > right) {
      const cc = { x: p.x < left ? left : right, y: c.y };
      const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const ox = c.x - cc.x, oy = c.y - cc.y;
      const bq = ox * ux + oy * uy, cq = ox * ox + oy * oy - r * r;
      const disc = bq * bq - cq;
      if (disc >= 0) { const tt = -bq + Math.sqrt(disc); return { x: c.x + ux * tt, y: c.y + uy * tt }; }
    }
  }
  if (kind === 'bkm') {
    const cut = 12;
    const corner = (p.x - b.x) + (p.y - b.y);                       // near the top-left cut
    const corner2 = (b.x + b.width - p.x) + (b.y + b.height - p.y); // near the bottom-right cut
    if (corner < cut || corner2 < cut) {
      // intersect with the diagonal x + y = k
      const k = corner < cut ? b.x + b.y + cut : b.x + b.width + b.y + b.height - cut;
      const tt = (k - c.x - c.y) / (dx + dy);
      if (isFinite(tt) && tt > 0) return { x: c.x + dx * tt, y: c.y + dy * tt };
    }
  }
  return p;
}

export interface EdgeGeometry { link: Link; points: Point[] }

/** Line geometry for every link, from the stored waypoints (if they have bends) or as a straight line. */
export function edgeGeometry(model: DmnModel, override?: Map<string, Bounds>): EdgeGeometry[] {
  const kinds = new Map(allNodes(model).map(n => [n.id, n.kind]));
  const bounds = (id: string) => override?.get(id) ?? shapeOf(model, id)?.bounds;
  const stored = new Map((model.diagrams[0]?.edges ?? []).map(e => [e.dmnElementRef, e]));
  const out: EdgeGeometry[] = [];
  for (const link of linksOf(model)) {
    const sb = bounds(link.source), tb = bounds(link.target);
    if (!sb || !tb) continue;
    const moved = override && (override.has(link.source) || override.has(link.target));
    const mid = moved ? [] : (stored.get(link.id)?.waypoints ?? []).slice(1, -1);
    const first = clipToNode(kinds.get(link.source)!, sb, mid[0] ?? centre(tb));
    const last = clipToNode(kinds.get(link.target)!, tb, mid[mid.length - 1] ?? centre(sb));
    out.push({ link, points: [first, ...mid, last] });
  }
  return out;
}

function freeSpot(d: Diagram, size: { width: number; height: number }, near?: Point): Bounds {
  let x = snap(near?.x ?? 40), y = snap(near?.y ?? 40);
  if (!near && d.shapes.length) {
    x = snap(Math.max(...d.shapes.map(s => s.bounds.x + s.bounds.width)) + 40);
    y = snap(Math.min(...d.shapes.map(s => s.bounds.y)));
  }
  const hit = (bx: number, by: number) => d.shapes.some(s => bx < s.bounds.x + s.bounds.width + 10 && bx + size.width + 10 > s.bounds.x && by < s.bounds.y + s.bounds.height + 10 && by + size.height + 10 > s.bounds.y);
  for (let i = 0; i < 40 && hit(x, y); i++) { x += 30; y += 30; }
  return { x, y, ...size };
}

/**
 * Keep the diagram in step with the model: one shape for each node, one edge for each requirement,
 * nothing for things that no longer exist. Call it after every change of the model.
 */
export function syncDiagram(model: DmnModel, opts: { moved?: Set<string>; place?: Record<string, Point> } = {}) {
  ensureRequirementIds(model);
  const d = mainDiagram(model);
  const nodes = allNodes(model);
  const ids = new Set(nodes.map(n => n.id));
  const hadShapes = d.shapes.some(s => ids.has(s.dmnElementRef));
  d.shapes = d.shapes.filter(s => ids.has(s.dmnElementRef));
  const missing = nodes.filter(n => !d.shapes.some(s => s.dmnElementRef === n.id));
  if (missing.length && !hadShapes && nodes.length > 1 && !opts.place) {
    for (const n of missing) d.shapes.push({ id: uid('shape'), dmnElementRef: n.id, bounds: { x: 0, y: 0, ...DEFAULT_SIZE[n.kind] } });
    autoLayout(model);
    return;
  }
  for (const n of missing) {
    const size = DEFAULT_SIZE[n.kind];
    const at = opts.place?.[n.id];
    d.shapes.push({ id: uid('shape'), dmnElementRef: n.id, bounds: at ? { x: snap(at.x - size.width / 2), y: snap(at.y - size.height / 2), ...size } : freeSpot(d, size) });
  }
  const links = linksOf(model);
  const linkIds = new Set(links.map(l => l.id));
  d.edges = d.edges.filter(e => linkIds.has(e.dmnElementRef));
  if (opts.moved) for (const e of d.edges) {
    const l = links.find(x => x.id === e.dmnElementRef)!;
    if (opts.moved.has(l.source) || opts.moved.has(l.target)) e.waypoints = [];
  }
  const geometry = new Map(edgeGeometry(model).map(g => [g.link.id, g.points]));
  for (const l of links) {
    const pts = (geometry.get(l.id) ?? []).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    const edge = d.edges.find(e => e.dmnElementRef === l.id);
    if (edge) { edge.waypoints = pts; edge.sourceElement = undefined; edge.targetElement = undefined; }
    else d.edges.push({ id: uid('edge'), dmnElementRef: l.id, waypoints: pts });
  }
}

/** Layered layout: inputs at the bottom, the final decision at the top (the usual DMN direction). */
export function autoLayout(model: DmnModel) {
  const d = mainDiagram(model);
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'BT', nodesep: 50, ranksep: 64, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of allNodes(model)) {
    const s = shapeOf(model, n.id);
    const size = s ? { width: s.bounds.width, height: s.bounds.height } : DEFAULT_SIZE[n.kind];
    g.setNode(n.id, { ...size });
  }
  for (const l of linksOf(model)) if (g.hasNode(l.source) && g.hasNode(l.target)) g.setEdge(l.source, l.target);
  dagre.layout(g);
  for (const id of g.nodes()) {
    const n = g.node(id);
    const s = shapeOf(model, id);
    const b = { x: snap(n.x - n.width / 2), y: snap(n.y - n.height / 2), width: n.width, height: n.height };
    if (s) s.bounds = b; else d.shapes.push({ id: uid('shape'), dmnElementRef: id, bounds: b });
  }
  d.edges = [];
  syncDiagram(model);
}

export function diagramBox(model: DmnModel): Bounds | null {
  const shapes = model.diagrams[0]?.shapes ?? [];
  if (!shapes.length) return null;
  const x0 = Math.min(...shapes.map(s => s.bounds.x)), y0 = Math.min(...shapes.map(s => s.bounds.y));
  const x1 = Math.max(...shapes.map(s => s.bounds.x + s.bounds.width)), y1 = Math.max(...shapes.map(s => s.bounds.y + s.bounds.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
