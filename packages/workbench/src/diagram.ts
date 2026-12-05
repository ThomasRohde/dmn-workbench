/**
 * Diagram geometry: where nodes are, where lines touch them, line bends, decision service frames
 * and auto layout. Positions live in `model.diagrams[0]` (DMNDI), so they are saved with the .dmn file.
 */
import { isMarkdown, markdownLines, parseMarkdown } from './markdown';
import dagre from '@dagrejs/dagre';
import type { DmnModel, Diagram, Bounds, Point, DiagramShape, DecisionService, XmlElement } from './engine';
import { ensureRequirementIds, importedLinks, linksOf, uid, type NodeKind, type Link } from './model-ops';
import { importedOnDiagram } from './imports/registry';

export const DEFAULT_SIZE: Record<NodeKind, { width: number; height: number }> = {
  decision: { width: 180, height: 52 },
  inputData: { width: 150, height: 40 },
  bkm: { width: 170, height: 46 },
  knowledgeSource: { width: 160, height: 50 },
  decisionService: { width: 320, height: 220 },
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
/** The size of a new shape. An imported decision service is a plain box: its decisions are not on this diagram. */
export const IMPORTED_SERVICE_SIZE = { width: 190, height: 52 };
const sizeOf = (n: { id: string; kind: NodeKind }) => (n.kind === 'decisionService' && n.id.includes('#') ? IMPORTED_SERVICE_SIZE : DEFAULT_SIZE[n.kind]);
function allNodes(model: DmnModel): { id: string; kind: NodeKind }[] {
  return [
    ...model.drgElements.map(e => ({ id: e.id, kind: e.kind as NodeKind })),
    // elements of imported models that are on this diagram (their id is namespace#id)
    ...importedOnDiagram(model).map(e => ({ id: e.id, kind: e.kind as NodeKind })),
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

/** The bends of a line (the waypoints between its two ends), moved along when both of its nodes moved the same way. */
function bendsOf(stored: Point[] | undefined, moveSource: Point | undefined, moveTarget: Point | undefined): Point[] {
  const mid = (stored ?? []).slice(1, -1);
  if (mid.length && moveSource && moveTarget && moveSource.x === moveTarget.x && moveSource.y === moveTarget.y) return mid.map(p => ({ x: p.x + moveSource.x, y: p.y + moveSource.y }));
  return mid;
}

/** Line geometry for every link: the stored bends, with ends that touch the outlines of the two nodes. */
export function edgeGeometry(model: DmnModel, override?: Map<string, Bounds>): EdgeGeometry[] {
  const kinds = new Map(allNodes(model).map(n => [n.id, n.kind]));
  const bounds = (id: string) => override?.get(id) ?? shapeOf(model, id)?.bounds;
  const delta = (id: string): Point | undefined => {
    const now = override?.get(id), was = shapeOf(model, id)?.bounds;
    return now && was ? { x: now.x - was.x, y: now.y - was.y } : undefined;
  };
  const stored = new Map((model.diagrams[0]?.edges ?? []).map(e => [e.dmnElementRef, e]));
  const out: EdgeGeometry[] = [];
  // the lines of the model, and the lines between two imported elements (shown only: they have no stored bends)
  for (const link of [...linksOf(model), ...importedLinks(model)]) {
    const sb = bounds(link.source), tb = bounds(link.target);
    if (!sb || !tb) continue;
    const mid = bendsOf(stored.get(link.id)?.waypoints, delta(link.source), delta(link.target));
    const first = clipToNode(kinds.get(link.source)!, sb, mid[0] ?? centre(tb));
    const last = clipToNode(kinds.get(link.target)!, tb, mid[mid.length - 1] ?? centre(sb));
    out.push({ link, points: [first, ...mid, last] });
  }
  return out;
}

/** Set the bends of one line. The ends are worked out again by `syncDiagram`. */
export function setBends(model: DmnModel, linkId: string, bends: Point[]) {
  const d = mainDiagram(model);
  let edge = d.edges.find(e => e.dmnElementRef === linkId);
  if (!edge) d.edges.push((edge = { id: uid('edge'), dmnElementRef: linkId, waypoints: [] }));
  const first = edge.waypoints[0] ?? { x: 0, y: 0 }, last = edge.waypoints[edge.waypoints.length - 1] ?? first;
  edge.waypoints = [first, ...bends.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })), last];
}

/** Where a new bend at `p` goes in the list of points of a line: the index of the segment that is nearest to `p`. */
export function nearestSegment(points: Point[], p: Point): number {
  let best = 0, bestDistance = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2)) : 0;
    const d = Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
    if (d < bestDistance) { bestDistance = d; best = i; }
  }
  return best;
}

export function freeSpot(d: Diagram, size: { width: number; height: number }, near?: Point): Bounds {
  let x = snap(near?.x ?? 40), y = snap(near?.y ?? 40);
  if (!near && d.shapes.length) {
    x = snap(Math.max(...d.shapes.map(s => s.bounds.x + s.bounds.width)) + 40);
    y = snap(Math.min(...d.shapes.map(s => s.bounds.y)));
  }
  const hit = (bx: number, by: number) => d.shapes.some(s => bx < s.bounds.x + s.bounds.width + 10 && bx + size.width + 10 > s.bounds.x && by < s.bounds.y + s.bounds.height + 10 && by + size.height + 10 > s.bounds.y);
  for (let i = 0; i < 40 && hit(x, y); i++) { x += 30; y += 30; }
  return { x, y, ...size };
}

/** The size of a note that shows the whole of its text: as wide as given, and as high as its lines need. */
/** Wide characters: Chinese, Japanese and Korean text, full-width forms and emoji. Each takes a full square of the font. */
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;
/** About how wide a text is in the 13px font of a note. */
const textWidth = (text: string) => [...text].reduce((w, ch) => w + (WIDE.test(ch) ? 13 : 6.6), 0);
/** A note with Markdown does not grow past this height by itself. The Map lets the rest of the text fade out. */
export const NOTE_MAX_HEIGHT = 320;
export function noteSize(text: string, width = 220, markdown = false): { width: number; height: number } {
  // the label has 28px of padding; lines break between words, so a line is seldom full
  const room = Math.max(60, (width - 28) * 0.94);
  if (markdown) {
    // each block has a small gap above it, a heading is a little wider, and a line of a list starts further in.
    // The fonts of a computer differ, so the text gets a little more room than it seems to need: a note that
    // is too high shows all of its text, and a note that is too low hides the end.
    const lines = markdownLines(parseMarkdown(text));
    const height = lines.reduce((h, l) => h + Math.max(1, Math.ceil(textWidth(l.text) * (l.bold ? 1.2 : 1.08) / Math.max(60, room - 8 - l.indent * 18))) * 18 + (l.gap ? 6 : 0), 24);
    return { width, height: Math.min(NOTE_MAX_HEIGHT, Math.max(DEFAULT_SIZE.textAnnotation.height, Math.ceil(height / GRID) * GRID)) };
  }
  const lines = text.split(/\r?\n/).reduce((n, line) => n + Math.max(1, Math.ceil(textWidth(line) / room)), 0);
  return { width, height: Math.max(DEFAULT_SIZE.textAnnotation.height, Math.ceil((lines * 18 + 12) / GRID) * GRID) };
}
const markdownNote = (model: DmnModel, noteId: string) => { const a = model.artifacts.find(x => x.id === noteId); return !!a && a.kind === 'textAnnotation' && isMarkdown(a); };

export type NoteSide = 'right' | 'left' | 'above' | 'below';
export const NOTE_SIDES: NoteSide[] = ['right', 'left', 'above', 'below'];

/**
 * Give a new note its shape. `at` is a point (the top left corner of the note) or a side of the element `besideId`.
 * Without `at` the note goes to the right of that element, in a spot where nothing else is. Without an element it
 * goes to the right of the diagram.
 */
export function placeNote(model: DmnModel, noteId: string, text: string, besideId?: string, at?: Point | NoteSide) {
  const d = mainDiagram(model);
  const size = noteSize(text, undefined, markdownNote(model, noteId));
  d.shapes = d.shapes.filter(s => s.dmnElementRef !== noteId);
  let bounds: Bounds;
  if (at && typeof at === 'object') bounds = { x: snap(at.x), y: snap(at.y), ...size };
  else {
    const b = besideId ? shapeOf(model, besideId)?.bounds : undefined;
    const side = at ?? 'right';
    const gap = 40;
    const near: Point | undefined = !b ? undefined
      : side === 'left' ? { x: b.x - gap - size.width, y: b.y + b.height / 2 - size.height / 2 }
      : side === 'above' ? { x: b.x + b.width / 2 - size.width / 2, y: b.y - gap - size.height }
      : side === 'below' ? { x: b.x + b.width / 2 - size.width / 2, y: b.y + b.height + gap }
      : { x: b.x + b.width + gap, y: b.y + b.height / 2 - size.height / 2 };
    bounds = freeSpot(d, size, near);
  }
  d.shapes.push({ id: uid('shape'), dmnElementRef: noteId, bounds });
}

/** A note with a new text gets more height when the text needs it. It never gets smaller: the user may have set its size. */
export function growNote(model: DmnModel, noteId: string, text: string) {
  const shape = shapeOf(model, noteId);
  if (shape) shape.bounds.height = Math.max(shape.bounds.height, noteSize(text, shape.bounds.width, markdownNote(model, noteId)).height);
}

// ------------------------------------------------------------------ decision services

const isDivider = (x: XmlElement) => /(^|:)DMNDecisionServiceDividerLine$/.test(x.name);
const SERVICE_PAD = 24, SERVICE_HEAD = 36;

export const serviceMembers = (s: DecisionService) => [...new Set([...s.outputDecisions, ...s.encapsulatedDecisions])];

/** The frame that holds all decisions of a service, or `null` when none of them is on the diagram. */
export function serviceFrame(model: DmnModel, service: DecisionService): Bounds | null {
  const boxes = serviceMembers(service).map(id => shapeOf(model, id)?.bounds).filter((b): b is Bounds => !!b);
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map(b => b.x)) - SERVICE_PAD, y0 = Math.min(...boxes.map(b => b.y)) - SERVICE_PAD - SERVICE_HEAD;
  const x1 = Math.max(...boxes.map(b => b.x + b.width)) + SERVICE_PAD, y1 = Math.max(...boxes.map(b => b.y + b.height)) + SERVICE_PAD;
  return { x: snap(x0), y: snap(y0), width: snap(x1 - x0), height: snap(y1 - y0) };
}

/** Where the line between the output decisions (above) and the decisions inside (below) should be. */
function naturalDivider(model: DmnModel, service: DecisionService, b: Bounds): number {
  const boxes = (ids: string[]) => ids.map(id => shapeOf(model, id)?.bounds).filter((x): x is Bounds => !!x);
  const out = boxes(service.outputDecisions), inside = boxes(service.encapsulatedDecisions.filter(id => !service.outputDecisions.includes(id)));
  const bottomOfOutputs = out.length ? Math.max(...out.map(x => x.y + x.height)) : undefined;
  const topOfInside = inside.length ? Math.min(...inside.map(x => x.y)) : undefined;
  if (bottomOfOutputs !== undefined && topOfInside !== undefined && bottomOfOutputs < topOfInside) return Math.round((bottomOfOutputs + topOfInside) / 2);
  if (bottomOfOutputs !== undefined && topOfInside === undefined && bottomOfOutputs + 12 < b.y + b.height) return Math.round(Math.min(bottomOfOutputs + SERVICE_PAD / 2, b.y + b.height - 8));
  return Math.round(b.y + b.height * 0.45);
}

/** The y position of the divider line of a decision service shape. */
export function dividerY(shape: DiagramShape): number {
  const line = shape.extra?.find(isDivider);
  const first = line?.children.find((c): c is XmlElement => 'name' in c && /(^|:)waypoint$/.test(c.name));
  const y = Number(first?.attributes.y);
  const b = shape.bounds;
  return Number.isFinite(y) && y > b.y + 8 && y < b.y + b.height - 8 ? y : Math.round(b.y + b.height * 0.45);
}

function writeDivider(shape: DiagramShape, y: number) {
  const b = shape.bounds;
  const yy = String(Math.round(Math.max(b.y + 10, Math.min(b.y + b.height - 10, y))));
  const old = shape.extra?.find(isDivider);
  const prefix = old ? old.name.slice(0, old.name.indexOf('DMNDecisionServiceDividerLine')) : 'dmndi:';
  const oldPoint = old?.children.find((c): c is XmlElement => 'name' in c);
  const pointName = oldPoint?.name ?? 'di:waypoint';
  const line: XmlElement = {
    name: prefix + 'DMNDecisionServiceDividerLine', attributes: old?.attributes ?? {},
    children: [{ name: pointName, attributes: { x: String(Math.round(b.x)), y: yy }, children: [] }, { name: pointName, attributes: { x: String(Math.round(b.x + b.width)), y: yy }, children: [] }],
  };
  shape.extra = [...(shape.extra ?? []).filter(x => !isDivider(x)), line];
}

/** Make the frame of a decision service fit around its decisions, and put the divider line between the two groups. */
export function fitService(model: DmnModel, serviceId: string) {
  const service = model.drgElements.find(e => e.id === serviceId);
  const shape = shapeOf(model, serviceId);
  if (!service || service.kind !== 'decisionService' || !shape) return;
  const frame = serviceFrame(model, service);
  if (frame) shape.bounds = frame;
  writeDivider(shape, naturalDivider(model, service, shape.bounds));
}

// ------------------------------------------------------------------ keeping the diagram in step

export interface SyncOptions {
  /** Nodes that moved in this change, with how far. Bends move along when both ends of a line moved the same way. */
  moved?: Map<string, Point>;
  /** Where to put new nodes (their centre), by id. */
  place?: Record<string, Point>;
}

/**
 * Keep the diagram in step with the model: one shape for each node, one edge for each requirement,
 * nothing for things that no longer exist. Call it after every change of the model.
 */
export function syncDiagram(model: DmnModel, opts: SyncOptions = {}) {
  ensureRequirementIds(model);
  const d = mainDiagram(model);
  const nodes = allNodes(model);
  const ids = new Set(nodes.map(n => n.id));
  const hadShapes = d.shapes.some(s => ids.has(s.dmnElementRef));
  d.shapes = d.shapes.filter(s => ids.has(s.dmnElementRef));
  const missing = nodes.filter(n => !d.shapes.some(s => s.dmnElementRef === n.id));
  if (missing.length && !hadShapes && nodes.length > 1 && !opts.place) {
    for (const n of missing) d.shapes.push({ id: uid('shape'), dmnElementRef: n.id, bounds: { x: 0, y: 0, ...sizeOf(n) } });
    autoLayout(model);
    return;
  }
  // services last, so that a new service can take its place around decisions that were placed just now
  for (const n of [...missing.filter(m => m.kind !== 'decisionService'), ...missing.filter(m => m.kind === 'decisionService')]) {
    const size = sizeOf(n);
    const at = opts.place?.[n.id];
    d.shapes.push({ id: uid('shape'), dmnElementRef: n.id, bounds: at ? { x: snap(at.x - size.width / 2), y: snap(at.y - size.height / 2), ...size } : freeSpot(d, size) });
    if (n.kind === 'decisionService') fitService(model, n.id);
  }
  for (const el of model.drgElements) {
    if (el.kind !== 'decisionService') continue;
    const shape = shapeOf(model, el.id);
    if (!shape) continue;
    // keep the line that the file has; make one for a service that has none
    writeDivider(shape, shape.extra?.some(isDivider) ? dividerY(shape) : naturalDivider(model, el, shape.bounds));
  }
  const links = linksOf(model);
  const linkIds = new Set(links.map(l => l.id));
  d.edges = d.edges.filter(e => linkIds.has(e.dmnElementRef));
  const geometry = new Map<string, Point[]>();
  {
    const kinds = new Map(nodes.map(n => [n.id, n.kind]));
    const stored = new Map(d.edges.map(e => [e.dmnElementRef, e]));
    for (const l of links) {
      const sb = shapeOf(model, l.source)?.bounds, tb = shapeOf(model, l.target)?.bounds;
      if (!sb || !tb) continue;
      const mid = bendsOf(stored.get(l.id)?.waypoints, opts.moved?.get(l.source), opts.moved?.get(l.target));
      const first = clipToNode(kinds.get(l.source)!, sb, mid[0] ?? centre(tb));
      const last = clipToNode(kinds.get(l.target)!, tb, mid[mid.length - 1] ?? centre(sb));
      geometry.set(l.id, [first, ...mid, last]);
    }
  }
  for (const l of links) {
    const pts = (geometry.get(l.id) ?? []).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    const edge = d.edges.find(e => e.dmnElementRef === l.id);
    if (edge) { edge.waypoints = pts; edge.sourceElement = undefined; edge.targetElement = undefined; }
    else d.edges.push({ id: uid('edge'), dmnElementRef: l.id, waypoints: pts });
  }
}

/** Move a shape. The divider line of a decision service moves with its frame. */
export function moveShape(model: DmnModel, id: string, dx: number, dy: number) {
  const shape = shapeOf(model, id);
  if (!shape) return;
  const y = shape.extra?.some(isDivider) ? dividerY(shape) : undefined;
  shape.bounds.x += dx;
  shape.bounds.y += dy;
  if (y !== undefined) writeDivider(shape, y + dy);
}

/** Layered layout: inputs at the bottom, the final decision at the top (the usual DMN direction). */
export function autoLayout(model: DmnModel) {
  const d = mainDiagram(model);
  const g = new dagre.graphlib.Graph();
  const framed = new Set(model.drgElements.filter(e => e.kind === 'decisionService' && serviceMembers(e).length).map(e => e.id));
  // more room between the layers when a decision service needs space for its frame and its name
  g.setGraph({ rankdir: 'BT', nodesep: framed.size ? 70 : 50, ranksep: framed.size ? 110 : 64, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of allNodes(model)) {
    if (framed.has(n.id)) continue;
    const s = shapeOf(model, n.id);
    const size = s && (n.kind !== 'decisionService' || n.id.includes('#')) ? { width: s.bounds.width, height: s.bounds.height } : sizeOf(n);
    g.setNode(n.id, { ...size });
  }
  for (const l of [...linksOf(model), ...importedLinks(model)]) if (g.hasNode(l.source) && g.hasNode(l.target)) g.setEdge(l.source, l.target);
  dagre.layout(g);
  for (const id of g.nodes()) {
    const n = g.node(id);
    const s = shapeOf(model, id);
    const b = { x: snap(n.x - n.width / 2), y: snap(n.y - n.height / 2), width: n.width, height: n.height };
    if (s) s.bounds = b; else d.shapes.push({ id: uid('shape'), dmnElementRef: id, bounds: b });
  }
  for (const id of framed) {
    if (!shapeOf(model, id)) d.shapes.push({ id: uid('shape'), dmnElementRef: id, bounds: { x: 0, y: 0, ...DEFAULT_SIZE.decisionService } });
    const shape = shapeOf(model, id)!;
    shape.extra = shape.extra?.filter(x => !isDivider(x));
    fitService(model, id);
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
