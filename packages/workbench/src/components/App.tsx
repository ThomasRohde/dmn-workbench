/**
 * The app shell (Studio layout): top bar, Map and Focus, and the test rail at the bottom.
 * Wide panel: Map and Focus side by side (Split). Narrow panel: one view and a switch.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  useStore, setState, setView, save, undo, redo, runNow, isDirty, testCounts, acceptProposal, rejectProposal, openFileKeepingPlace, toast, newModel, openFile,
  type State, type View,
} from '../store';
import { MapView } from './MapView';
import { FocusView } from './FocusView';
import { TestRail, CaseDialog } from './TestRail';
import { GoTo } from './GoTo';
import { Wizard } from './Wizard';
import { IconRedo, IconSave, IconSearch, IconUndo, KindGlyph } from './icons';

const NARROW = 900;

function TopBar({ s, narrow, view }: { s: State; narrow: boolean; view: View }) {
  const counts = testCounts(s.results);
  const dirty = isDirty(s);
  const file = s.filePath?.replace(/^.*\//, '') ?? 'No model';
  const tabs: [View, string][] = narrow ? [['map', 'Map'], ['focus', 'Focus'], ['wizard', 'Wizard']] : [['map', 'Map'], ['focus', 'Focus'], ['split', 'Split'], ['wizard', 'Wizard']];
  const nav = (
    <nav class="views" aria-label="View">
      {tabs.map(([v, label]) => <button key={v} aria-current={view === v ? 'page' : undefined} disabled={!s.model} onClick={() => setView(v)}>{label}</button>)}
    </nav>
  );
  return (
    <>
      <header class="topbar">
        <div class="brand">
          <span class="brand-name">DMN Workbench</span>
          <button class="file" title={`${s.filePath ?? ''}${dirty ? ' (changes not saved)' : ''}. Click to open another model.`} onClick={() => setState({ goTo: true })}>
            <span class="file-name">{file}</span>{dirty && <span class="dirty" aria-label="Changes not saved" />}
          </button>
        </div>
        {!narrow && nav}
        <span class="grow" />
        {s.model && !narrow && s.results.length > 0 && (
          <span class="counts" aria-live="polite"><b class="ok-text">{counts.passed} passed</b>{counts.failed > 0 && <> · <b class="bad-text">{counts.failed} failed</b></>}</span>
        )}
        {s.model && (
          <div class="tools">
            <button class="btn ghost icon" aria-label="Undo" title={s.undo.length ? `Undo: ${s.undo[s.undo.length - 1].label} (Ctrl Z)` : 'Nothing to undo'} disabled={!s.undo.length} onClick={undo}><IconUndo /></button>
            <button class="btn ghost icon" aria-label="Redo" title="Redo (Ctrl Y)" disabled={!s.redo.length} onClick={redo}><IconRedo /></button>
            <button class={`btn ${narrow ? 'icon' : ''}`} aria-label="Save" title="Save the model and the tests (Ctrl S)" disabled={!dirty || s.saving} onClick={save}><IconSave />{!narrow && (s.saving ? 'Saving' : 'Save')}</button>
          </div>
        )}
        <button class={`btn ${narrow ? 'icon' : ''}`} aria-label="Go to" title="Go to (Ctrl K)" onClick={() => setState({ goTo: true })}>{narrow ? <IconSearch /> : <>Go to<kbd>Ctrl K</kbd></>}</button>
        {s.model && <button class="btn primary" onClick={() => { runNow(); const c = testCounts(); toast(c.total ? `${c.passed} passed, ${c.failed} failed.` : 'There are no test cases yet.', c.failed ? 'error' : 'info'); }}>Run tests</button>}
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
  return (
    <section class="proposal" aria-label="Proposal from Copilot">
      <div class="proposal-text">
        <span><b>Copilot proposes: {p.title}.</b> {p.description}</span>
        <span class="proposal-facts">
          <button class="link" aria-expanded={open} onClick={() => setOpen(!open)}>{p.changes.length} {p.changes.length === 1 ? 'change' : 'changes'}</button>
          <span>· Tests with this change: <b class="ok-text">{after.passed} passed</b>{after.failed > 0 && <>, <b class="bad-text">{after.failed} failed</b></>} (now {before.passed} passed{before.failed ? `, ${before.failed} failed` : ''})</span>
          {errors > 0 && <span class="bad-text">· {errors} {errors === 1 ? 'error' : 'errors'} in the proposed model</span>}
        </span>
        {open && <ul class="proposal-list">{p.changes.map(c => <li class={c.kind}>{c.elementId ? <button class="link" onClick={() => setState({ selectedId: c.elementId!, showTypes: false })}>{c.text}</button> : c.text}</li>)}</ul>}
      </div>
      <button class="btn dark" onClick={acceptProposal}>Accept</button>
      <button class="btn" onClick={rejectProposal}>Reject</button>
    </section>
  );
}

function Welcome({ s }: { s: State }) {
  const [name, setName] = useState('');
  return (
    <main class="welcome">
      <h1>{s.loadError ? 'The model could not be opened' : 'Open a model'}</h1>
      {s.loadError && <p class="expect-fail">{s.loadError}</p>}
      {s.files.length > 0 && (
        <div class="pick-list">
          {s.files.map(f => <button class="pick" onClick={() => openFile(f.path)}><KindGlyph kind="file" /><span>{f.path}</span><small>{f.hasTests ? 'with tests' : ''}</small></button>)}
        </div>
      )}
      {!s.files.length && !s.loadError && <p class="muted">This workspace has no .dmn files yet.</p>}
      <form class="row" onSubmit={e => { e.preventDefault(); if (name.trim()) newModel(name, ''); }}>
        <input class="input mono" aria-label="File name of a new model" placeholder="models/my-decision.dmn" value={name} onInput={e => setName((e.target as HTMLInputElement).value)} />
        <button class="btn primary" type="submit">Make a new model</button>
      </form>
    </main>
  );
}

export function App() {
  const s = useStore();
  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const ro = new ResizeObserver(entries => { const w = entries[0].contentRect.width; if (w > 50) setWidth(w); });
    ro.observe(rootRef.current!);
    return () => ro.disconnect();
  }, []);
  const narrow = width < NARROW;
  const view: View = narrow && s.view === 'split' ? 'focus' : s.view;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'k') { e.preventDefault(); setState({ goTo: !s.goTo }); return; }
      if (mod && key === 's') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); setTimeout(save, 0); return; }
      const t = e.target as HTMLElement;
      const typing = t.closest?.('input, textarea, select, .cm-editor, [contenteditable="true"]');
      if (typing) return;
      if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && key === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => { document.title = `${isDirty(s) ? '• ' : ''}${s.filePath?.replace(/^.*\//, '') ?? 'DMN Workbench'}`; }, [s.filePath, s.rev, s.savedRev]);

  return (
    <div class={`app${narrow ? ' narrow' : ''} view-${view}`} ref={rootRef}>
      <TopBar s={s} narrow={narrow} view={view} />
      {!s.ready ? <main class="welcome"><p class="muted">Loading…</p></main> : !s.model ? <Welcome s={s} /> : (
        <>
          {s.engine === 'stub' && <div class="banner warn">The stub engine is in use. Results are rough. Build with the real engine before you trust them.</div>}
          {s.diskChanged && (
            <div class="banner warn">
              <span>The file changed on disk while you have changes that are not saved.</span>
              <button class="btn sm" onClick={() => openFileKeepingPlace(s.filePath!)}>Load the file from disk</button>
              <button class="btn sm" onClick={() => setState({ diskChanged: false })}>Keep my version</button>
            </div>
          )}
          {s.proposal && <ProposalBar s={s} />}
          <main class="workspace">
            {view === 'wizard' ? <Wizard /> : (
              <>
                {(view === 'map' || view === 'split') && <MapView narrow={narrow} withInspector={view === 'map' && width >= 1100} />}
                {(view === 'focus' || view === 'split') && <FocusView narrow={narrow} />}
              </>
            )}
          </main>
          <TestRail narrow={narrow} />
          {s.editCase !== null && <CaseDialog />}
        </>
      )}
      {s.goTo && <GoTo narrow={narrow} />}
      {s.toast && <div class={`toast ${s.toast.kind}`} role="status">{s.toast.text}</div>}
    </div>
  );
}
