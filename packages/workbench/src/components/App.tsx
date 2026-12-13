/**
 * The app shell (Studio layout): top bar, Map and Focus, and the test rail at the bottom.
 * Wide panel: Map and Focus side by side (Split). Narrow panel: one view and a switch.
 */
import { chatName } from '../chat-name';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  useStore, getState, setState, setView, save, undo, redo, runNow, isDirty, testCounts, acceptProposal, acceptProposalAndSave, rejectProposal, openFileKeepingPlace, toast, newModel, openFile, openAsk, disagreements,
  type State, type View,
} from '../store';
import { MapView } from './MapView';
import { FocusView } from './FocusView';
import { TestRail } from './TestRail';
import { ComparisonStrip } from './Comparison';
import { ImportProblems, IconImport } from '../imports/ImportsUI';
import { openImports } from '../imports/state';
import { Sash } from './Sash';
import { WizardView } from './WizardView';
import { HelpView } from './HelpView';
import { openHelp } from '../help/nav';
import { Overlays } from './Overlays';
import { activeDoc, eachWindow } from '../windows';
import { TilesView } from './TilesView';
import { setTiles, tilesOn, useTileControl, useTiles } from '../tiles';
import { closeViewer, useValues, viewerOpen } from '../value-viewer';
import { reviewCounts } from '../review';
import { ProposalChoices, ProposalSource } from '../copilot/CopilotUI';
import { hasChat, proposalFrom, Who } from '../assistant';
import { IconChat, IconCheck, IconExport, IconKeyboard, IconMoon, IconPlay, IconRedo, IconSave, IconSearch, IconAssistant, IconSun, IconThemeAuto, IconTiles, IconUndo, KindGlyph } from './icons';
import { hasThemeSelector, nextThemeChoice, setThemeChoice, themeChoice, themeLabel } from '../theme';

const NARROW = 900;

/**
 * The layout menu of the top bar: the tiled layout or one view at a time, and with tiles the views that are open
 * and "Reset layout". One small button, so that it fits the narrow panel of the canvas as well as a wide window.
 */
function LayoutMenu({ tiles }: { tiles: boolean }) {
  const control = useTileControl();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  const mark = (on: boolean) => <span class="lm-mark">{on && <IconCheck />}</span>;
  const close = () => { setOpen(false); ref.current?.querySelector<HTMLElement>('[data-layout-menu]')?.focus(); };
  return (
    <div class="layout-menu" ref={ref} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); e.preventDefault(); close(); } }}>
      <button class="btn ghost icon" data-layout-menu aria-haspopup="menu" aria-expanded={open} aria-label="Layout" title="Layout: tiles or one view at a time, and the views that are open" onClick={() => setOpen(!open)}><IconTiles /></button>
      {open && (
        <div class="layout-list" role="menu" aria-label="Layout">
          <div class="lm-head">Layout</div>
          <button role="menuitemradio" aria-checked={tiles} data-layout="tiles" title="The views as tabs that you can drag, split and maximize" onClick={() => setTiles(true)}>{mark(tiles)}Tiles<kbd>Alt 6</kbd></button>
          <button role="menuitemradio" aria-checked={!tiles} data-layout="single" title="Map, Focus, Split, Wizard or Help: one at a time, with the names in the top bar" onClick={() => setTiles(false)}>{mark(!tiles)}One view at a time</button>
          <button role="menuitem" data-layout-saved onClick={() => { close(); setState({ layoutsOpen: true }); }}><span class="lm-mark" />Saved layouts…</button>
          <button role="menuitem" data-present onClick={() => { close(); setState({ walk: 'present' }); }}><span class="lm-mark" />Present a case</button>
          <button role="menuitem" data-lesson onClick={() => { close(); setState({ walk: 'lesson' }); }}><span class="lm-mark" />Five-minute lesson</button>
          {tiles && control && (
            <>
              <hr />
              <div class="lm-head">Views</div>
              {control.all.map(p => <button key={p.id} role="menuitemcheckbox" aria-checked={control.open.includes(p.id)} data-tile-view={p.id} onClick={() => control.toggle(p.id)}>{mark(control.open.includes(p.id))}{p.title}</button>)}
              <hr />
              <button role="menuitem" data-layout-reset title="Map and Focus side by side, Tests below" onClick={() => { control.reset(); close(); }}><span class="lm-mark" />Reset layout</button>
              <p class="lm-note">Drag a tab to a side of a view to split it. Double click a tab to maximize it.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TopBar({ s, narrow, view, tiles }: { s: State; narrow: boolean; view: View; tiles: boolean }) {
  const counts = testCounts(s.results);
  const dirty = isDirty(s);
  const file = s.filePath?.replace(/^.*\//, '') ?? 'No model';
  const tabs: [View, string][] = narrow ? [['map', 'Map'], ['focus', 'Focus'], ['wizard', 'Wizard'], ['help', 'Help']] : [['map', 'Map'], ['focus', 'Focus'], ['split', 'Split'], ['wizard', 'Wizard'], ['help', 'Help']];
  const altKey: Record<View, number> = { map: 1, focus: 2, split: 3, wizard: 4, help: 5 };
  const nav = (
    <nav class="views" aria-label="View">
      {tabs.map(([v, label]) => <button key={v} aria-current={view === v && !tiles ? 'page' : undefined} disabled={!s.model && v !== 'help'} title={`${label} (Alt ${altKey[v]})`} onClick={() => { if (tiles) setTiles(false); if (v === 'help') openHelp(); else setView(v); }}>{label}</button>)}
    </nav>
  );
  const waiting = s.asks.some(a => a.status === 'waiting');
  return (
    <>
      <header class="topbar">
        <div class="brand">
          <span class="brand-name">DMN Workbench</span>
          <button class="file" title={`${s.filePath ?? 'No model is open'}${dirty ? ' (changes not saved)' : ''}. Click to open another model.`} onClick={() => setState({ goTo: 'file' })}>
            <span class="file-name">{file}</span>{dirty && <span class="dirty" aria-label="Changes not saved" />}
          </button>
          {s.model && (s.imports.length > 0 || !narrow) && (
            <button class={`btn ghost sm imports-top${s.imports.some(i => i.state !== 'loaded') ? ' warn' : ''}`} data-imports-top aria-label={`Imports: ${s.imports.length}`}
              title={s.imports.length ? `This model imports ${s.imports.map(i => i.name || '(no name)').join(', ')}. Click to see and change the imports.` : 'This model imports no other model. Click to add an import.'} onClick={openImports}>
              <IconImport />{s.imports.length > 0 && <span>{s.imports.length}</span>}
            </button>
          )}
        </div>
        {/* with tiles, the tabs of the tiles are the way to a view */}
        {!narrow && !tiles && nav}
        <span class="grow" />
        {s.model && !narrow && s.results.length > 0 && (
          <span class="counts" aria-live="polite"><b class="ok-text">{counts.passed} passed</b>{counts.failed > 0 && <> · <b class="bad-text">{counts.failed} failed</b></>}</span>
        )}
        {s.model && (
          <div class="tools">
            <button class="btn ghost icon" aria-label="Undo" title={s.undo.length ? `Undo: ${s.undo[s.undo.length - 1].label} (Ctrl Z)` : 'Nothing to undo'} disabled={!s.undo.length} onClick={undo}><IconUndo /></button>
            <button class="btn ghost icon" aria-label="Redo" title={s.redo.length ? `Redo: ${s.redo[s.redo.length - 1].label} (Ctrl Y)` : 'Nothing to redo'} disabled={!s.redo.length} onClick={redo}><IconRedo /></button>
            <button class="btn ghost tb" aria-label="Save" title={dirty ? 'Save the model, the tests and the wizard sidecar (Ctrl S)' : 'Everything is saved'} disabled={!dirty || s.saving} onClick={() => save()}><IconSave /><span class="tb-label">{s.saving ? 'Saving' : 'Save'}</span></button>
            {!narrow && <button class="btn ghost icon" data-export-open aria-label="Export" title="Export: the diagram as a picture, and the documentation" onClick={() => setState({ exportOpen: true })}><IconExport /></button>}
          </div>
        )}
        {!narrow && s.model && <LayoutMenu tiles={tiles} />}
        {!narrow && hasThemeSelector() && (
          <button class="btn ghost icon" data-theme-choice={themeChoice()} aria-label={`Theme: ${themeLabel[themeChoice()]}`} title={`The theme is ${themeLabel[themeChoice()]}. Click for the theme ${themeLabel[nextThemeChoice()]}.`} onClick={() => setThemeChoice(nextThemeChoice())}>
            {themeChoice() === 'system' ? <IconThemeAuto /> : themeChoice() === 'light' ? <IconSun /> : <IconMoon />}
          </button>
        )}
        {!narrow && <button class="btn ghost icon" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setState({ help: true })}><IconKeyboard /></button>}
        <button class="btn ghost tb" aria-label="Go to" title="Go to a decision, a type, a test case, a model or a command (Ctrl K)" onClick={() => setState({ goTo: true })}><IconSearch /><span class="tb-label">Go to<kbd>Ctrl K</kbd></span></button>
        {s.asks.length > 0 && !s.answerOpen && <button class={`btn ghost icon${waiting ? ' busy' : ''}`} aria-label={`Show the answers from ${chatName}`} title={waiting ? `${chatName} is working. Show the panel.` : `Show the answers from ${chatName}`} onClick={() => setState({ answerOpen: true })}><IconChat /></button>}
        {hasChat() && <button class="btn outline ask-btn tb" aria-label={`Ask ${chatName}`} title={`Ask ${chatName} about the selection (Ctrl I)`} onClick={() => openAsk()}><IconAssistant /><span class="tb-label">Ask {chatName}</span></button>}
        {s.model && <button class="btn primary tb" aria-label="Run tests" title="Run tests: run all test cases again" onClick={() => { runNow(); const c = testCounts(); toast(c.total ? `${c.passed} passed, ${c.failed} failed${c.withWarnings ? `, ${c.withWarnings} with warnings` : ''}.` : 'There are no test cases yet.', c.failed ? 'error' : 'info'); }}><IconPlay /><span class="tb-label">Run tests</span></button>}
      </header>
      {narrow && nav}
    </>
  );
}

function ProposalBar({ s }: { s: State }) {
  const p = s.proposal!;
  const [open, setOpen] = useState(false);
  const before = testCounts(s.results), after = testCounts(p.results);
  const errors = p.issues.filter(i => i.severity === 'error').length;
  const rc = p.review ? reviewCounts(p.review) : null;
  // the limit cases that have no answer yet
  const unanswered = p.review ? p.review.limits.reduce((n, q, qi) => n + q.cases.filter((_c, ci) => p.answers?.[`${qi}:${ci}`] === undefined).length, 0) : 0;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  // Accept asks again when an answer of the review says that the change is wrong (since 1.28.1)
  const against = disagreements(p);
  const [confirm, setConfirm] = useState<{ id: string; save: boolean } | null>(null);
  const asking = confirm?.id === p.id && against > 0 ? confirm : null;
  const take = (andSave: boolean) => {
    if (against > 0 && !asking) { setConfirm({ id: p.id, save: andSave }); return; }
    setConfirm(null);
    if (andSave) void acceptProposalAndSave(); else acceptProposal();
  };
  return (
    <section class="proposal" aria-label={proposalFrom()}>
      <div class="proposal-text">
        <ProposalSource s={s} />
        <span><b>{Who()} proposes: {p.title}.</b> {p.description}</span>
        <span class="proposal-facts">
          <button class="link" aria-expanded={open} onClick={() => setOpen(!open)}>{p.changes.length} {p.changes.length === 1 ? 'change' : 'changes'}</button>
          {rc && <span data-review-facts>· {plural(rc.results, 'result changes', 'results change')} · {plural(rc.expectations, 'expected value changes', 'expected values change')}{rc.errors > 0 && <> · <b class="bad-text">{plural(rc.errors, 'new error', 'new errors')}</b></>}{against > 0 && <> · <b class="bad-text" data-review-against>{plural(against, 'answer disagrees', 'answers disagree')}</b></>}</span>}
          <span>· Tests with this change: <b class="ok-text">{after.passed} passed</b>{after.failed > 0 && <>, <b class="bad-text">{after.failed} failed</b></>} (now {before.passed} passed{before.failed ? `, ${before.failed} failed` : ''})</span>
          {errors > 0 && <span class="bad-text">· {errors} {errors === 1 ? 'error' : 'errors'} in the proposed model</span>}
        </span>
        {open && <ul class="proposal-list">{p.changes.map(c => <li class={c.kind}>{c.sidecar ? <button class="link" onClick={() => setView('wizard')}>{c.text}</button> : c.elementId ? <button class="link" onClick={() => setState({ selectedId: c.elementId!, selectedIds: [c.elementId!], showTypes: false })}>{c.text}</button> : c.text}</li>)}</ul>}
      </div>
      {rc && <button class={`btn${unanswered ? ' primary' : ''}`} data-review-open onClick={() => setState({ reviewOpen: true })} title="Compare with the test cases as they were, and check the limits that the change moves.">{unanswered ? `Review (${plural(unanswered, 'question', 'questions')})` : 'Review'}</button>}
      {asking ? (
        <div class="proposal-confirm" role="alert" data-review-confirm>
          <span class="bad-text">{against === 1 ? 'Your answer in the review disagrees' : `${against} of your answers in the review disagree`} with this change. {against === 1 ? 'Its test case fails' : 'Their test cases fail'}.</span>
          <button class="btn dark" onClick={() => take(asking.save)}>{asking.save ? 'Accept and save anyway' : 'Accept anyway'}</button>
          <button class="btn" onClick={() => { setConfirm(null); setState({ reviewOpen: true }); }}>Back to the review</button>
        </div>
      ) : (
        <>
          <button class="btn dark" onClick={() => take(false)} title={(s.proposalOptions.length > 1 ? 'Take the way that is shown into the model.' : 'Take the proposal into the model.') + ' The files do not change until you save. Undo takes it out again.'}>Accept</button>
          <button class="btn" onClick={() => take(true)} title="Take it into the model and save the model, the tests and the wizard sidecar in one step.">Accept and save</button>
        </>
      )}
      <button class="btn" onClick={rejectProposal}>{s.proposalOptions.length > 1 ? 'Reject all' : 'Reject'}</button>
      <ProposalChoices s={s} />
    </section>
  );
}

function Welcome({ s }: { s: State }) {
  const [name, setName] = useState('');
  return (
    <main class="welcome">
      <h1>{s.loadError ? 'The model could not be opened' : 'Open a model'}</h1>
      {s.loadError && <p class="expect-fail" role="alert">{s.loadError}</p>}
      {s.files.length > 0 && (
        <div class="pick-list">
          {s.files.map(f => <button class="pick" onClick={() => openFile(f.path)}><KindGlyph kind="file" /><span>{f.path}</span><small>{f.hasTests ? 'with tests' : ''}</small></button>)}
        </div>
      )}
      {!s.files.length && !s.loadError && <p class="muted">This workspace has no .dmn files yet. Make the first model here.</p>}
      {/* Not a form: a chat host can show this page in a frame that drops the submit of a form. */}
      <div class="row">
        <input class="input mono" aria-label="File name of a new model" placeholder="models/my-decision.dmn" value={name} onInput={e => setName((e.target as HTMLInputElement).value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.isComposing && name.trim()) { e.preventDefault(); newModel(name, ''); } }} />
        <button class="btn primary" type="button" disabled={!name.trim()} onClick={() => newModel(name, '')}>Make a new model</button>
      </div>
      <button class="btn outline" data-lesson onClick={() => setState({ walk: 'lesson' })}>Try the five-minute lesson</button>
      <p class="hp-welcome-help">New here? <button class="link" onClick={() => openHelp('introduction')}>Read the introduction</button> or the <button class="link" onClick={() => openHelp('quick-start')}>quick start</button>.</p>
    </main>
  );
}

export function App() {
  const s = useStore();
  useValues(); // a change of "Readable or FEEL" draws all values again
  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const ro = new ResizeObserver(entries => { const w = entries[0].contentRect.width; if (w > 50) setWidth(w); });
    ro.observe(rootRef.current!);
    return () => ro.disconnect();
  }, []);
  const narrow = width < NARROW;
  const view: View = narrow && s.view === 'split' ? 'focus' : s.view;
  const tiles = useTiles() && !narrow && !!s.model;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = getState(); // the state of this moment, not of the last paint
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      // Esc closes the window on top, also when the focus is not inside it (yet)
      if (viewerOpen()) {
        if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeViewer(); }
        return;
      }
      if (e.key === 'Escape' && !e.defaultPrevented && !s.confirm && !s.help && !s.ask && !s.goTo && s.importsPanel) { e.preventDefault(); setState({ importsPanel: false }); return; }
      if (e.key === 'Escape' && !e.defaultPrevented && (s.confirm || s.help || s.ask || s.goTo)) {
        e.preventDefault();
        setState(s.confirm ? { confirm: null } : s.help ? { help: false } : s.ask ? { ask: null } : { goTo: false });
        return;
      }
      // Export and Coverage close themselves when they have the focus. After "Go to" opens one, the focus can be outside it.
      if (s.exploreOpen || s.policyOpen || s.tablePaste || s.layoutsOpen || s.walk) {
        if (e.key === 'Escape') { e.preventDefault(); setState({ exploreOpen: undefined, policyOpen: undefined, tablePaste: undefined, layoutsOpen: false, walk: undefined }); }
        return;
      }
      // A key from inside the window does not come here. So this key is from the page below, and what the page did with it does not count.
      if (e.key === 'Escape' && (s.exportOpen || s.coverageOpen || s.reviewOpen || s.sourcesEdit)) { e.preventDefault(); setState(s.sourcesEdit ? { sourcesEdit: null } : { exportOpen: false, coverageOpen: false, reviewOpen: false }); return; }
      // in the editor of a note, Ctrl K makes a link and Ctrl I makes italic text: the editor took the key already
      if (mod && key === 'k' && !e.defaultPrevented) { e.preventDefault(); setState({ goTo: !s.goTo, ask: null, help: false }); return; }
      if (mod && key === 's') { e.preventDefault(); (activeDoc().activeElement as HTMLElement | null)?.blur?.(); setTimeout(save, 0); return; }
      if (mod && key === 'i' && !e.shiftKey && !e.defaultPrevented) { e.preventDefault(); if (s.ask) setState({ ask: null }); else openAsk(); return; }
      if (mod && key === '/') { e.preventDefault(); setState({ help: !s.help }); return; }
      if (e.altKey && !mod && ['1', '2', '3', '4', '5'].includes(e.key) && (s.model || e.key === '5')) {
        e.preventDefault();
        const v = (['map', 'focus', 'split', 'wizard', 'help'] as View[])[Number(e.key) - 1];
        if (tilesOn()) setTiles(false);
        if (v === 'help') openHelp(); else setView(v === 'split' && narrow ? 'focus' : v);
        return;
      }
      if (e.altKey && !mod && e.key === '6' && s.model && !narrow) { e.preventDefault(); setTiles(true); return; }
      const t = e.target as HTMLElement;
      const typing = t.closest?.('input, textarea, select, .cm-editor, [contenteditable="true"]');
      if (typing) return;
      if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && key === 'y') { e.preventDefault(); redo(); }
      else if (e.key === '?' && !mod && !e.altKey && !t.closest?.('.dt')) { e.preventDefault(); setState({ help: true }); }
    };
    // the keys work in every window of the workbench, also in a view that has a window of its own
    return eachWindow(win => { win.addEventListener('keydown', onKey); return () => win.removeEventListener('keydown', onKey); });
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => { document.title = `${isDirty(s) ? '• ' : ''}${s.filePath?.replace(/^.*\//, '') ?? 'DMN Workbench'}`; }, [s.filePath, s.rev, s.savedRev]);

  return (
    <div class={`app${narrow ? ' narrow' : ''} view-${tiles ? 'tiles' : view}${width >= 1800 ? ' wide' : ''}`} ref={rootRef}>
      <TopBar s={s} narrow={narrow} view={view} tiles={tiles} />
      {!s.ready ? <main class="welcome loading" aria-busy="true"><span class="spinner" aria-hidden="true" /><p class="muted">Loading the workbench…</p></main> : !s.model ? (view === 'help' ? <HelpView narrow={narrow} /> : <Welcome s={s} />) : (
        <>
          {s.engine === 'stub' && <div class="banner warn">The stub engine is in use. Results are rough. Build with the real engine before you trust them.</div>}
          <ImportProblems s={s} />
          {s.diskChanged && (
            <div class="banner warn" role="alert">
              <span>The file changed on disk while you have changes that are not saved.</span>
              <button class="btn sm" onClick={() => openFileKeepingPlace(s.filePath!)}>Load the file from disk</button>
              <button class="btn sm" onClick={() => setState({ diskChanged: false })}>Keep my version</button>
            </div>
          )}
          {s.proposal && <ProposalBar s={s} />}
          {!s.proposal && s.acceptedNote && s.acceptedNote.rev === s.rev && isDirty(s) && (
            <div class="banner note" role="status">
              <span><b>Accepted, not saved yet.</b> "{s.acceptedNote.title}" is in the model here, but the files do not have it. A wizard is built from the saved files.</span>
              <button class="btn sm dark" disabled={s.saving} onClick={() => { void save(); }}>Save</button>
              <button class="btn sm" onClick={undo}>Undo</button>
              <button class="btn sm" onClick={() => setState({ acceptedNote: null })}>Close</button>
            </div>
          )}
          {s.comparison && <ComparisonStrip />}
          {tiles ? <TilesView /> : view === 'help' ? <HelpView narrow={narrow} /> : <>
          <main class="workspace">
            {view === 'wizard' ? <WizardView narrow={narrow} wide={width >= 1800} /> : (
              <>
                {(view === 'map' || view === 'split') && <MapView narrow={narrow} withInspector={view === 'map' && width >= 1100} />}
                {view === 'split' && <Sash pane="split" sizes="before" min={380} rest={420} label="Width of the map" />}
                {(view === 'focus' || view === 'split') && <FocusView narrow={narrow} />}
              </>
            )}
          </main>
          <TestRail narrow={narrow} />
          </>}
        </>
      )}
      <Overlays narrow={narrow} />
    </div>
  );
}
