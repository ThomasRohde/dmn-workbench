/**
 * The views of the workbench as tiles (dockview-core). Each view is a panel: it can be a tab, it can be
 * dragged to a side of another panel, it can be closed and opened again from "Views", and it can take all
 * the room (maximize). The layout is remembered.
 *
 * A view can also have a window of its own, for a second screen: the button at the right of the tabs opens
 * one for the view in front (see Popout.tsx). The view leaves the tiles while it has its window, and comes
 * back when the window closes. A layout never opens a window by itself.
 */
import { render, type ComponentChild } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { createDockview, themeDark, themeLight, type DockviewApi, type DockviewGroupPanel, type IContentRenderer, type IHeaderActionsRenderer } from 'dockview-core';
import { MapView } from './MapView';
import { FocusView } from './FocusView';
import { TestRail } from './TestRail';
import { WizardView } from './WizardView';
import { HelpView } from './HelpView';
import { IconFit, IconRestore, IconOpen } from './icons';
import { closeAllPopouts, closePopout, focusPopout, isPoppedOut, onPopoutChange, openPopout, popoutAllowed, poppedOut } from './Popout';
import { toast } from '../store';
import { onThemeChange, theme } from '../theme';
import { LAYOUT_KEY, onTileAsk, setActiveTile, setTileControl } from '../tiles';

type PanelId = 'map' | 'focus' | 'tests' | 'wizard' | 'help';
const PANELS: Record<PanelId, { title: string; view: (narrow: boolean) => ComponentChild }> = {
  map: { title: 'Map', view: narrow => <MapView narrow={narrow} withInspector={false} /> },
  focus: { title: 'Focus', view: narrow => <FocusView narrow={narrow} /> },
  tests: { title: 'Tests', view: narrow => <TestRail narrow={narrow} tile /> },
  wizard: { title: 'Wizard', view: narrow => <WizardView narrow={narrow} wide={false} /> },
  help: { title: 'Help', view: narrow => <HelpView narrow={narrow} /> },
};
const IDS = Object.keys(PANELS) as PanelId[];
const isPanel = (id: unknown): id is PanelId => IDS.includes(id as PanelId);
/**
 * The Wizard keeps its place in the page while another tab of its group is in front: its preview is a frame, and
 * a frame that leaves the page loads again and loses the answers. The other views are drawn only while they show.
 */
const rendererOf = (id: PanelId) => (id === 'wizard' ? 'always' as const : 'onlyWhenVisible' as const);
/** A tile that is less wide than this draws its view in the narrow form. */
const NARROW_TILE = 720;

/** One panel: a view of the workbench, drawn into the element that dockview gives a place. */
class ViewPanel implements IContentRenderer {
  readonly element = document.createElement('div');
  private narrow = false;
  private sizes: ResizeObserver | null = null;
  constructor(private id: PanelId) { this.element.className = `tile tile-${id}`; }
  private draw() { render(PANELS[this.id]?.view(this.narrow) ?? null, this.element); }
  init() {
    this.draw();
    this.sizes = new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      if (width < 50) return; // a hidden tab has no size
      const narrow = width < NARROW_TILE;
      if (narrow !== this.narrow) { this.narrow = narrow; this.draw(); }
    });
    this.sizes.observe(this.element);
  }
  dispose() { this.sizes?.disconnect(); render(null, this.element); }
}

/** The button at the right of the tabs of a group: maximize, or restore. */
class GroupActions implements IHeaderActionsRenderer {
  readonly element = document.createElement('div');
  private subs: { dispose(): void }[] = [];
  constructor(private group: DockviewGroupPanel, private dock: () => DockviewApi | null, private pop: (id: string) => void) { this.element.className = 'tile-actions'; }
  private draw = () => {
    const { group } = this;
    const inGrid = group.api.location.type === 'grid';
    const max = inGrid && group.api.isMaximized();
    const front = group.activePanel;
    render(inGrid ? (
      <>
        {popoutAllowed() && front && (
          <button class="tile-act" data-tile-window aria-label={`Open ${front.title ?? 'this view'} in a window of its own`} title="Open this view in a window of its own, for a second screen"
            onClick={() => { const now = group.activePanel; if (now) this.pop(now.id); }}><IconOpen /></button>
        )}
        <button class="tile-act" data-tile-max aria-pressed={max} aria-label={max ? 'Restore the size of this view' : 'Maximize this view'} title={max ? 'Restore: show the other views again' : 'Maximize: this view takes all the room'}
          onClick={() => (group.api.isMaximized() ? group.api.exitMaximized() : group.api.maximize())}>{max ? <IconRestore /> : <IconFit />}</button>
      </>
    ) : null, this.element);
  };
  init() {
    const dock = this.dock();
    this.subs.push(this.group.api.onDidLocationChange(this.draw));
    this.subs.push(this.group.api.onDidActivePanelChange(this.draw));
    if (dock) this.subs.push(dock.onDidMaximizedGroupChange(this.draw));
    // a host gave no second window: the button goes away
    this.subs.push({ dispose: onPopoutChange(this.draw) });
    this.draw();
  }
  dispose() { this.subs.forEach(s => s.dispose()); render(null, this.element); }
}

function defaultLayout(api: DockviewApi) {
  api.clear();
  api.addPanel({ id: 'map', component: 'map', title: PANELS.map.title });
  // the Map, the model as a whole, gets the larger part of the width
  api.addPanel({ id: 'focus', component: 'focus', title: PANELS.focus.title, position: { referencePanel: 'map', direction: 'right' }, ...(api.width > 700 ? { initialWidth: Math.round(api.width * 0.4) } : {}) });
  api.addPanel({ id: 'tests', component: 'tests', title: PANELS.tests.title, position: { direction: 'below' }, initialHeight: 280 });
}

/** The layout of the last visit. Only the tiles in the page are taken: a layout never opens a window. */
function restore(api: DockviewApi, snapshot?: string): boolean {
  try {
    const saved = snapshot ?? localStorage.getItem(LAYOUT_KEY);
    if (!saved) return false;
    const layout = JSON.parse(saved);
    delete layout.popoutGroups;
    delete layout.floatingGroups;
    if (snapshot && !Object.keys(layout.panels).every(isPanel)) return false;
    api.fromJSON(layout);
    for (const panel of [...api.panels]) if (!isPanel(panel.id)) api.removePanel(panel); else panel.api.setRenderer(rendererOf(panel.id));
    return api.panels.length > 0;
  } catch { return false; }
}

export function TilesView() {
  const host = useRef<HTMLDivElement>(null);
  const apiRef = useRef<DockviewApi | null>(null);
  const toggleRef = useRef<(id: PanelId) => void>(() => {});
  const popRef = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    let api: DockviewApi | null = null;
    api = createDockview(host.current!, {
      theme: theme() === 'dark' ? themeDark : themeLight,
      createComponent: options => new ViewPanel(options.name as PanelId),
      createRightHeaderActionComponent: group => new GroupActions(group, () => api, id => popRef.current(id)),
      // only tiles in the grid: no group that floats over the others (Shift and drag), which the layout would not keep
      disableFloatingGroups: true,
    });
    apiRef.current = api;
    if (!restore(api)) defaultLayout(api);
    const dock = api;
    // the layout menu of the top bar shows the open views, and opens, closes and resets them
    const sync = () => setTileControl({
      // a view in a window of its own counts as open
      all: IDS.map(id => ({ id, title: PANELS[id].title })), open: [...dock.panels.map(p => p.id), ...poppedOut()],
      toggle: id => { if (isPanel(id)) toggleRef.current(id); }, reset: () => { closeAllPopouts(false); defaultLayout(dock); },
      snapshot: () => JSON.stringify(dock.toJSON()),
      restore: saved => {
        const previous = JSON.stringify(dock.toJSON());
        closeAllPopouts(false);
        if (restore(dock, saved)) return true;
        if (!restore(dock, previous)) defaultLayout(dock);
        return false;
      },
    });
    sync();
    const offPopouts = onPopoutChange(sync);
    // the tile in use: the requests for Copilot are about the Wizard only while its tile is the active one
    const active = () => setActiveTile(dock.activePanel?.id ?? 'none');
    active();
    const subs = [
      dock.onDidActivePanelChange(active),
      dock.onDidLayoutChange(() => {
        sync();
        try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(dock.toJSON())); } catch { /* the layout lasts for this page only */ }
      }),
    ];
    const offTheme = onThemeChange(() => dock.updateOptions({ theme: theme() === 'dark' ? themeDark : themeLight }));
    // a double click on a tab: maximize its group, or restore it
    const onDouble = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.dv-tab')) return;
      const group = dock.activeGroup;
      if (!group || group.api.location.type !== 'grid') return;
      if (group.api.isMaximized()) group.api.exitMaximized(); else group.api.maximize();
    };
    const el = host.current!;
    el.addEventListener('dblclick', onDouble);
    return () => { el.removeEventListener('dblclick', onDouble); offPopouts(); offTheme(); subs.forEach(sub => sub.dispose()); dock.dispose(); apiRef.current = null; closeAllPopouts(false); setActiveTile(null); setTileControl(null); };
  }, []);

  /** Show a view: open it when it is closed, and bring it to the front. */
  const show = (id: PanelId) => {
    const api = apiRef.current;
    if (!api) return;
    // the view has a window of its own: that window comes to the front
    if (focusPopout(id)) return;
    const panel = api.getPanel(id);
    if (panel) {
      if (api.hasMaximizedGroup() && !panel.api.isMaximized() && panel.api.location.type === 'grid') api.exitMaximizedGroup();
      panel.api.setActive();
    } else api.addPanel({ id, component: id, title: PANELS[id].title, renderer: rendererOf(id), ...(api.activePanel ? { position: { referencePanel: api.activePanel.id, direction: 'within' as const } } : {}) });
  };
  // another part of the workbench asks for a view ("Go to" a decision, a help link, a proposal for the wizard)
  const showRef = useRef(show); showRef.current = show;
  useEffect(() => onTileAsk(view => { if (isPanel(view)) showRef.current(view); }), []);

  const toggle = (id: PanelId) => {
    const api = apiRef.current;
    if (!api) return;
    if (isPoppedOut(id)) { closePopout(id, false); return; }
    const panel = api.getPanel(id);
    if (panel) api.removePanel(panel); else show(id);
  };
  toggleRef.current = toggle;

  /** Give a view a window of its own. The view leaves the tiles, and comes back when the window closes. */
  popRef.current = (id: string) => {
    if (!isPanel(id)) return;
    void openPopout(id, PANELS[id].title, PANELS[id].view, dock => { if (dock && apiRef.current) showRef.current(id); }).then(opened => {
      if (!opened) { toast('This app gave no second window, so the view stays here. The button is not shown again.', 'error'); return; }
      const api = apiRef.current;
      const panel = api?.getPanel(id);
      if (api && panel) api.removePanel(panel);
    });
  };

  return (
    <main class="tiles">
      <div class="tiles-host" ref={host} />
    </main>
  );
}
