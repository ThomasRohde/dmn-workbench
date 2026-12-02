import { describe, expect, it } from 'vitest';
import { placeToolbar, withDecorations } from '../src/toolbar-place';

const size = { width: 240, height: 36 };
const view = { width: 1000, height: 800 };
const node = (x: number, y: number) => ({ x, y, width: 160, height: 60 });

describe('the place of the toolbar of the selected node', () => {
  it('is below the node when nothing is there', () => {
    const p = placeToolbar(node(400, 300), [node(100, 100)], size, view);
    expect(p).toEqual({ side: 'below', centerX: 480, top: 370 });
  });
  it('is above the node when a node is below', () => {
    const p = placeToolbar(node(400, 300), [node(400, 380)], size, view);
    expect(p.side).toBe('above');
    expect(p.top).toBe(300 - 10 - 36);
  });
  it('is at the right when nodes are below and above', () => {
    const p = placeToolbar(node(400, 300), [node(400, 380), node(400, 220)], size, view);
    expect(p.side).toBe('right');
    expect(p.centerX).toBe(400 + 160 + 10 + 120);
  });
  it('is at the left when only that side is free', () => {
    const p = placeToolbar(node(400, 300), [node(400, 380), node(400, 220), node(580, 300)], size, view);
    expect(p.side).toBe('left');
  });
  it('does not go outside the panel when another place is free', () => {
    // the node is at the bottom edge: below is outside the panel
    expect(placeToolbar(node(400, 730), [], size, view).side).toBe('above');
    // at the top edge with a node below: above is outside, so right
    expect(placeToolbar(node(400, 5), [node(400, 80)], size, view).side).toBe('right');
  });
  it('stays inside the panel: it moves along the edge of a node that is near the side of the panel', () => {
    // seen in the Copilot app: an input at the left edge, with a node at its right
    const p = placeToolbar(node(10, 300), [node(200, 300)], size, view);
    expect(p).toEqual({ side: 'below', centerX: 8 + 120, top: 370 });
    const q = placeToolbar(node(830, 300), [], size, view);
    expect(q).toEqual({ side: 'below', centerX: 1000 - 8 - 120, top: 370 });
  });
  it('is not put on its own node, also when all free places cover other nodes', () => {
    // a large node in a corner of the panel: below and right are outside, and nodes are above and at the left
    const big = { x: 700, y: 500, width: 300, height: 300 };
    const others = [{ x: 380, y: 400, width: 620, height: 90 }, { x: 380, y: 500, width: 310, height: 300 }];
    const p = placeToolbar(big, others, size, view);
    const onNode = p.centerX + 120 > big.x && p.centerX - 120 < big.x + big.width && p.top + 36 > big.y && p.top < big.y + big.height;
    expect(onNode).toBe(false);
  });
  it('is not moved when the selected node is outside the panel', () => {
    // the place nearest to the panel is at the right of the node; it is not pulled into the panel
    expect(placeToolbar(node(-400, 300), [], size, view)).toMatchObject({ side: 'right', centerX: -400 + 160 + 10 + 120 });
  });
  it('does not cover the tag and the values of the node below', () => {
    // seen in the Copilot app: the box of the node below starts 12 px under the toolbar, but its tag is higher
    const below = node(400, 300 + 60 + 10 + 36 + 12);
    expect(placeToolbar(node(400, 300), [below], size, view).side).toBe('below');
    expect(placeToolbar(node(400, 300), [withDecorations(below)], size, view).side).toBe('above');
    expect(withDecorations(node(100, 100), 0.5)).toEqual({ x: 98, y: 93, width: 164, height: 79 });
  });
  it('sits along an edge of the node when the four middle places are taken', () => {
    // small nodes close together: one below at the left, one above at the left, one at each side
    const small = (x: number, y: number) => ({ x, y, width: 100, height: 40 });
    const others = [small(330, 350), small(330, 230), small(520, 300), small(280, 300)];
    const p = placeToolbar(small(400, 300), others, size, view);
    // below, moved to the right: free of the node below
    expect(p.side).toBe('below');
    expect(p.centerX).toBeGreaterThan(450);
    expect(p.centerX - 120).toBeLessThan(500 - 24 + 1);   // a part of it is still under the node
  });
  it('takes the place that covers least when no place is free', () => {
    const others = [node(400, 372), node(400, 220), node(580, 300), node(220, 300)];
    const p = placeToolbar(node(400, 300), others, size, view);
    expect(['below', 'above', 'right', 'left']).toContain(p.side);
    // below covers 34 px of the height of the node under it, above covers 26 px of the node over it
    expect(p.side).toBe('above');
  });
});
