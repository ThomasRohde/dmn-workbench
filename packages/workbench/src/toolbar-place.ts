/**
 * Where the small toolbar of the selected node goes on the Map. The usual place is below the node. When another
 * node is there, the toolbar goes above the node, or to its right, or to its left: the first place that is free.
 */
export interface Rect { x: number; y: number; width: number; height: number }

const GAP = 10;

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * All rectangles are in the pixels of the Map panel. `selected` is the selected node (or the box around the selected
 * nodes), `others` are the other nodes, `size` is the size of the toolbar, `view` is the size of the panel.
 * Gives the middle of the toolbar on the x axis, and its top.
 */
export function placeToolbar(selected: Rect, others: Rect[], size: { width: number; height: number }, view: { width: number; height: number }): { centerX: number; top: number; side: 'below' | 'above' | 'right' | 'left' } {
  const cx = selected.x + selected.width / 2, cy = selected.y + selected.height / 2;
  const places = [
    { side: 'below' as const, centerX: cx, top: selected.y + selected.height + GAP },
    { side: 'above' as const, centerX: cx, top: selected.y - GAP - size.height },
    { side: 'right' as const, centerX: selected.x + selected.width + GAP + size.width / 2, top: cy - size.height / 2 },
    { side: 'left' as const, centerX: selected.x - GAP - size.width / 2, top: cy - size.height / 2 },
  ];
  let best = places[0], bestCost = Infinity;
  for (const place of places) {
    const box: Rect = { x: place.centerX - size.width / 2, y: place.top, width: size.width, height: size.height };
    let cost = 0;
    for (const other of others) cost += overlap(box, other);
    // a toolbar that is partly outside the panel is as bad as one that covers a node
    const inside = overlap(box, { x: 0, y: 0, width: view.width, height: view.height });
    cost += box.width * box.height - inside;
    if (cost < bestCost) { best = place; bestCost = cost; }
    if (cost === 0) break;
  }
  return best;
}
