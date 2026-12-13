import { useState } from 'preact/hooks';
import { type Layout, savedLayouts, saveLayout, tileList } from '../layouts';
import { getState, setState, setView, toast } from '../store';
import { LAYOUT_KEY, setTiles, useTileControl } from '../tiles';
import { hasOtherWindows } from '../windows';
import { applyPaneSizes, paneSizes } from './Sash';
import { Dialog } from './Dialogs';
import { IconClose } from './icons';

const close = () => setState({ layoutsOpen: false });
const title = (layout: Layout) => layout.tiles ? 'Tiles · ' + tileList(layout.tiles).join(', ')
  : layout.view[0].toUpperCase() + layout.view.slice(1) + (layout.rail ? ' · tests open' : ' · tests closed');

export function LayoutsDialog() {
  const control = useTileControl();
  const [name, setName] = useState('');
  const [removing, setRemoving] = useState('');
  const [error, setError] = useState('');
  const [layouts, setLayouts] = useState(() => {
    try { return savedLayouts(); }
    catch { return null; }
  });
  const run = (action: () => void) => {
    setError('');
    try { action(); } catch (e) { setError((e as Error).message); }
  };
  const save = () => run(() => {
    const s = getState();
    const layout: Layout = { name: name.trim(), view: s.view, rail: s.railOpen, sizes: paneSizes(), tiles: control?.snapshot() };
    setLayouts(saveLayout(layout));
    setName('');
    setRemoving('');
  });
  const restore = (layout: Layout) => run(() => {
    if (layout.tiles) {
      if (control) {
        if (!control.restore(layout.tiles)) throw new Error('This arrangement cannot be opened here.');
      } else {
        localStorage.setItem(LAYOUT_KEY, layout.tiles);
        setTiles(true);
      }
    } else {
      setTiles(false);
      setView(layout.view);
    }
    applyPaneSizes(layout.sizes);
    setState({ railOpen: layout.rail });
    close();
    toast(`Layout “${layout.name}” is in use.`);
  });
  return <Dialog label="Saved layouts" cls="saved-layouts" onClose={close}>
    <div class="dialog-head"><h2>Saved layouts</h2><span class="grow" />
      <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
    </div>
    <div class="dialog-body">
      <p>Save the views and pane sizes in this browser. A layout works with any model. It leaves out your data and edits.</p>
      {hasOtherWindows() && <p class="warn-text">Only views in this window are saved. Opening a layout closes the other view windows.</p>}
      {!layouts ? <p role="alert">This browser cannot read the saved layouts.</p> : <>
        <div class="exp-line">
          <label>Layout name<input class="input" data-autofocus value={name} maxLength={60} placeholder="For example, Review rules"
            onInput={(e) => { setName(e.currentTarget.value); setError(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && name.trim()) { e.preventDefault(); save(); } }} /></label>
          <button class="btn primary" disabled={!name.trim()} onClick={save}>Save current layout</button>
        </div>
        {error && <p role="alert" class="bad-text">{error}</p>}
        {layouts.map((layout) => <div key={layout.name} class="saved-layout">
          <div class="grow"><b>{layout.name}</b><p class="small muted">{title(layout)}</p></div>
          {removing === layout.name ? <>
            <button class="btn sm danger-text" onClick={() => run(() => { setLayouts(saveLayout(layout.name)); setRemoving(''); })}>Remove layout</button>
            <button class="btn sm" onClick={() => setRemoving('')}>Cancel</button>
          </> : <>
            <button class="btn sm outline" onClick={() => restore(layout)}>Use layout</button>
            <button class="btn sm ghost" onClick={() => setRemoving(layout.name)}>Remove</button>
          </>}
        </div>)}
      </>}
    </div>
  </Dialog>;
}
