/**
 * The views of the workbench as tiles (dockview-core). Each view is a panel: it can be a tab, it can be
 * dragged to a side of another panel, it can be closed and opened again from "Views", it can take all the
 * room (maximize), and its group can go to a window of its own. The layout is remembered.
 */
import { render, type ComponentChild } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createDockview, themeDark, themeLight, type DockviewApi, type DockviewGroupPanel, type IContentRenderer, type IHeaderActionsRenderer } from 'dockview-core';
import { MapView } from './MapView';
import { FocusView } from './FocusView';
import { TestRail } from './TestRail';
import { WizardView } from './WizardView';
import { HelpView } from './HelpView';
import { IconFit, IconOpen, IconRestore } from './icons';
import { onThemeChange, theme } from '../theme';
import { LAYOUT_KEY } from '../tiles';
import { toast, useStore } from '../store';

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
/** A tile that is less wide than this draws its view in the narrow form. */
const NARROW_TILE = 720;
const NO_WINDOW = 'The window could not open. The browser or the host stops new windows.';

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

/** The buttons at the right of the tabs of a group: maximize (or restore), and a window of its own. */
class GroupActions implements IHeaderActionsRenderer {
  readonly element = document.createElement('div');
  private subs: { dispose(): void }[] = [];
  constructor(private group: DockviewGroupPanel, private dock: () => DockviewApi | null, private popOut: (group: DockviewGroupPanel) => void) { this.element.className = 'tile-actions'; }
  private draw = () => {
    const { group } = this;
    const inGrid = group.api.location.type === 'grid';
    const max = inGrid && group.api.isMaximized();
    render(inGrid ? (
      <>
        <button class="tile-act" data-tile-max aria-pressed={max} aria-label={max ? 'Restore the size of this view' : 'Maximize this view'} title={max ? 'Restore: show the other views again' : 'Maximize: this view takes all the room'}
          onClick={() => (group.api.isMaximized() ? group.api.exitMaximized() : group.api.maximize())}>{max ? <IconRestore /> : <IconFit />}</button>
        <button class="tile-act" data-tile-popout aria-label="Open this view in a window of its own" title="Open in a window of its own. Close the window to bring the view back." onClick={() => this.popOut(group)}><IconOpen /></button>
      </>
    ) : null, this.element);
  };
  init() {
    const dock = this.dock();
    this.subs.push(this.group.api.onDidLocationChange(this.draw));
    if (dock) this.subs.push(dock.onDidMaximizedGroupChange(this.draw));
    this.draw();
  }
  dispose() { this.subs.forEach(s => s.dispose()); render(null, this.element); }
}

function defaultLayout(api: DockviewApi) {
  api.clear();
  api.addPanel({ id: 'map', component: 'map', title: PANELS.map.title });
  api.addPanel({ id: 'focus', component: 'focus', title: PANELS.focus.title, position: { referencePanel: 'map', direction: 'right' } });
  api.addPanel({ id: 'tests', component: 'tests', title: PANELS.tests.title, position: { direction: 'below' }, initialHeight: 280 });
}

/**
 * The layout of the last visit. A view that was in a window of its own comes back as a tab: a page may not
 * open a window when it loads.
 */
function restore(api: DockviewApi): boolean {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    if (!saved) return false;
    const layout = JSON.parse(saved);
    const away: string[] = (layout.popoutGroups ?? []).flatMap((g: any) => g?.data?.views ?? []);
    delete layout.popoutGroups;
    api.fromJSON(layout);
    for (const id of away) if (isPanel(id) && !api.getPanel(id)) api.addPanel({ id, component: id, title: PANELS[id].title });
    for (const panel of [...api.panels]) if (!isPanel(panel.id)) api.removePanel(panel);
    return api.panels.length > 0;
  } catch { return false; }
}

export function TilesView() {
  const s = useStore();
  const host = useRef<HTMLDivElement>(null);
  const apiRef = useRef<DockviewApi | null>(null);
  const [open, setOpen] = useState<PanelId[]>([]);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let api: DockviewApi | null = null;
    /** The windows of the groups that are out of the main window take the theme of the page. */
    const paintWindows = () => {
      for (const group of api?.groups ?? []) {
        if (group.api.location.type !== 'popout') continue;
        try { const doc = group.api.getWindow().document; doc.documentElement.dataset.theme = theme(); doc.title = `${group.panels.map(p => p.title).join(', ')} - DMN Workbench`; } catch { /* the window is closing */ }
      }
    };
    const popOut = (group: DockviewGroupPanel) => {
      void api!.addPopoutGroup(group, { popoutUrl: new URL('popout.html', document.baseURI).pathname })
        .then(ok => { if (ok) paintWindows(); else toast(NO_WINDOW, 'error'); });
    };
    api = createDockview(host.current!, {
      theme: theme() === 'dark' ? themeDark : themeLight,
      createComponent: options => new ViewPanel(options.name as PanelId),
      createRightHeaderActionComponent: group => new GroupActions(group, () => api, popOut),
    });
    apiRef.current = api;
    if (!restore(api)) defaultLayout(api);
    const dock = api;
    const sync = () => setOpen(dock.panels.map(p => p.id as PanelId));
    sync();
    const subs = [
      dock.onDidLayoutChange(() => {
        sync();
        paintWindows();
        try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(dock.toJSON())); } catch { /* the layout lasts for this page only */ }
      }),
      dock.onDidOpenPopoutWindowFail(() => toast(NO_WINDOW, 'error')),
    ];
    const offTheme = onThemeChange(() => { dock.updateOptions({ theme: theme() === 'dark' ? themeDark : themeLight }); paintWindows(); });
    // a double click on a tab: maximize its group, or restore it
    const onDouble = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.dv-tab')) return;
      const group = dock.activeGroup;
      if (!group || group.api.location.type !== 'grid') return;
      if (group.api.isMaximized()) group.api.exitMaximized(); else group.api.maximize();
    };
    const el = host.current!;
    el.addEventListener('dblclick', onDouble);
    return () => { el.removeEventListener('dblclick', onDouble); offTheme(); subs.forEach(sub => sub.dispose()); dock.dispose(); apiRef.current = null; };
  }, []);

  /** Show a view: open it when it is closed, and bring it to the front. */
  const show = (id: PanelId) => {
    const api = apiRef.current;
    if (!api) return;
    const panel = api.getPanel(id);
    if (panel) {
      if (api.hasMaximizedGroup() && !panel.api.isMaximized() && panel.api.location.type === 'grid') api.exitMaximizedGroup();
      panel.api.setActive();
    } else api.addPanel({ id, component: id, title: PANELS[id].title, ...(api.activePanel ? { position: { referencePanel: api.activePanel.id, direction: 'within' as const } } : {}) });
  };
  // another part of the workbench asks for a view ("Go to" a decision, a help link, a proposal for the wizard)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (isPanel(s.view)) show(s.view);
  }, [s.view]);

  const toggle = (id: PanelId) => {
    const api = apiRef.current!;
    const panel = api.getPanel(id);
    if (panel) api.removePanel(panel); else show(id);
  };

  return (
    <main class="tiles">
      <div class="tiles-bar">
        <div class="tiles-menu" onKeyDown={e => { if (e.key === 'Escape' && menu) { e.stopPropagation(); setMenu(false); } }}>
          <button class="btn sm" aria-expanded={menu} title="Close a view, or bring a view back" onClick={() => setMenu(!menu)}>Views</button>
          {menu && (
            <div class="tiles-list" role="group" aria-label="Views" onMouseLeave={() => setMenu(false)}>
              {IDS.map(id => (
                <label key={id}>
                  <input type="checkbox" checked={open.includes(id)} onChange={() => toggle(id)} /> {PANELS[id].title}
                </label>
              ))}
            </div>
          )}
        </div>
        <button class="btn sm" title="Map and Focus side by side, Tests below" onClick={() => defaultLayout(apiRef.current!)}>Reset layout</button>
        <span class="grow" />
        <span class="muted tiles-hint">Drag a tab to a side of a view to split it. Double click a tab to maximize.</span>
      </div>
      <div class="tiles-host" ref={host} />
    </main>
  );
}
