import { describe, expect, it } from 'vitest';
import { placeToolbar } from '../src/toolbar-place';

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
  it('takes the place that covers least when no place is free', () => {
    const others = [node(400, 372), node(400, 220), node(580, 300), node(220, 300)];
    const p = placeToolbar(node(400, 300), others, size, view);
    expect(['below', 'above', 'right', 'left']).toContain(p.side);
    // below covers 34 px of the height of the node under it, above covers 26 px of the node over it
    expect(p.side).toBe('above');
  });
});
