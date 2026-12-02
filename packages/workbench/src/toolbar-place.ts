/**
 * Where the small toolbar of the selected node goes on the Map. The usual place is below the node. When another
 * node is there, the toolbar goes above the node, or to its right, or to its left: the first place that is free.
 */
export interface Rect { x: number; y: number; width: number; height: number }

const GAP = 10;
/** The least distance between the toolbar and the edge of the panel. */
const EDGE = 8;

/**
 * A node with the small things around it: the tag "imported" and the value at its top edge, and the line of input
 * values below it. They are not part of the box of the node, but the toolbar must not cover them. `k` is the zoom.
 */
export function withDecorations(node: Rect, k = 1): Rect {
  return { x: node.x - 4 * k, y: node.y - 14 * k, width: node.width + 8 * k, height: node.height + (14 + 24) * k };
}

const clamp = (value: number, low: number, high: number) => (high < low ? (low + high) / 2 : Math.min(Math.max(value, low), high));

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * All rectangles are in the pixels of the Map panel. `selected` is the selected node (or the box around the selected
 * nodes), `others` are the other nodes, `size` is the size of the toolbar, `view` is the size of the panel.
 * Gives the middle of the toolbar on the x axis, and its top. While the selected node is in the panel, the toolbar
 * is moved along the edge of the node so that it stays in the panel.
 */
export function placeToolbar(selected: Rect, others: Rect[], size: { width: number; height: number }, view: { width: number; height: number }): { centerX: number; top: number; side: 'below' | 'above' | 'right' | 'left' } {
  const cx = selected.x + selected.width / 2, cy = selected.y + selected.height / 2;
  type Place = { side: 'below' | 'above' | 'right' | 'left'; centerX: number; top: number };
  const places: Place[] = [
    { side: 'below', centerX: cx, top: selected.y + selected.height + GAP },
    { side: 'above', centerX: cx, top: selected.y - GAP - size.height },
    { side: 'right', centerX: selected.x + selected.width + GAP + size.width / 2, top: cy - size.height / 2 },
    { side: 'left', centerX: selected.x - GAP - size.width / 2, top: cy - size.height / 2 },
  ];
  // When none of the four is free (small nodes close together), the toolbar can also sit along an edge of the node,
  // not in the middle of it. A part of it (24 px) stays at the node, so that it is clear which node it belongs to.
  const alongX = Math.max(0, size.width / 2 + selected.width / 2 - 24), alongY = Math.max(0, size.height / 2 + selected.height / 2 - 8);
  for (const part of [0.5, -0.5, 1, -1]) {
    for (const place of places.slice(0, 2)) places.push({ ...place, centerX: place.centerX + part * alongX });
    for (const place of places.slice(2, 4)) places.push({ ...place, top: place.top + part * alongY });
  }
  const panel: Rect = { x: 0, y: 0, width: view.width, height: view.height };
  const visible = overlap(selected, panel) > 0;
  let best = places[0], bestCost = Infinity;
  for (const place of places) {
    if (visible) {
      place.centerX = clamp(place.centerX, EDGE + size.width / 2, view.width - EDGE - size.width / 2);
      place.top = clamp(place.top, EDGE, view.height - EDGE - size.height);
    }
    const box: Rect = { x: place.centerX - size.width / 2, y: place.top, width: size.width, height: size.height };
    let cost = 0;
    for (const other of others) cost += overlap(box, other);
    // The toolbar must not be moved onto the node that it belongs to. Such a place is taken only when every place
    // is on the node (a node that fills the panel).
    const onOwnNode = overlap(box, selected);
    if (onOwnNode > 0) cost += 1e9 + onOwnNode;
    // a toolbar that is partly outside the panel is as bad as one that covers a node
    const inside = overlap(box, panel);
    cost += box.width * box.height - inside;
    if (cost < bestCost) { best = place; bestCost = cost; }
    if (cost === 0) break;
  }
  return best;
}
