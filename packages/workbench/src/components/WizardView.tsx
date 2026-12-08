/**
 * The Wizard view: a live preview of the wizard next to the editor of its YAML sidecar.
 *
 * The preview runs the real wizard (`@dmn-workbench/wizard`, the code that goes into the built HTML
 * file) in a frame of its own, on the model and the sidecar as they are in the workbench now, also
 * when they are not saved. A model without a sidecar gives a form wizard with the names from the
 * model. Wide panel: preview and sidecar side by side. Narrow panel: one of them and a switch.
 */
import { chatHost, chatName } from '../chat-name';
import { Sash } from './Sash';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FormField, FormWizard, GuidedWizard, FormSidecar, GuidedSidecar, WizardHandle, WizardState } from '@dmn-workbench/wizard';
import { imagesOf } from '@dmn-workbench/wizard';
import * as engine from '../engine';
import * as api from '../api';
import {
  useStore, getState, setState, checkWizard, editSidecar, createSidecar, jumpToSidecar, buildWizardFile, saveWizardRun, undo, redo, toast, openAsk, openFocus, openTypes, currentCase, isDirty,
  type State, type WizardCheck,
} from '../store';
import { createSidecarEditor, type SidecarEditor } from '../sidecar-editor';
import { helpAt, looseData, suggestionsAt, type KeyHelp } from '../wizard/complete';
import { baseName, sidecarPathFor } from '../wizard/files';
import { modelFacts } from '../wizard/facts';
import { lineDiff } from '../wizard/sidecar-edit';
import { formSources, guidedSources, modelLinks, type SourceRow } from '../wizard/sources';
import type { WizardFrameApi } from '../wizard-frame';
import { wizardFrameDoc } from '../wizard-frame-doc';
import { Dialog } from './Dialogs';
import { WizardLook } from './WizardLook';
import { IconCheck, IconClose, IconCopy, IconOpen, IconPlus, IconAssistant, IconWarn } from './icons';
import { CopilotButton, CopilotInline } from '../copilot/CopilotUI';
import { hasChat, who, Who } from '../assistant';
import { HelpLink } from '../help/nav';
import { clipboard } from '../windows';

type Pane = 'preview' | 'sidecar';
/** The sidecar as text, or the keys of `look` as controls. */
type SideTab = 'text' | 'look';
type InfoTab = 'problems' | 'help' | 'sources';
type Problem = WizardCheck['problems'][number];

/** The value after it stopped changing for `ms`. The first value comes at once. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
async function copyText(text: string, done: string): Promise<boolean> {
  try { await clipboard()!.writeText(text); toast(done); return true; } catch { return false; }
}

// ------------------------------------------------------------------ the preview

interface PreviewState {
  handle: WizardHandle | null;
  /** Says that some answers could not be kept. */
  note: string | null;
  failure: string | null;
  /** Start the wizard again with these answers. */
  restart?: (state: WizardState) => void;
}

/**
 * The frame with the running wizard. When the checked model or sidecar changes, the wizard starts
 * again with the answers it had (`state()` and `restore` of the wizard package), as far as they still fit.
 */
function Preview({ check, meta, images, onChange }: { check: WizardCheck; meta: { modelFile?: string; sidecarFile?: string }; images: Record<string, string>; onChange: (state: PreviewState) => void }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  // each load of the frame: a frame that moves in the page loads again, and then it needs its wizard again
  const [loads, setLoads] = useState(0);
  const ready = loads > 0;
  const [round, setRound] = useState(0);
  const live = useRef<{ handle: WizardHandle | null; stop?: () => void; kept: WizardState | null; forced: WizardState | null }>({ handle: null, kept: null, forced: null });
  const restart = (state: WizardState) => { live.current.forced = state; setRound(n => n + 1); };

  useEffect(() => {
    if (!ready) return;
    // A host can block the frame. Then the read of its window fails, or the script of the frame did not run.
    let frame: WizardFrameApi | undefined;
    try { frame = (frameRef.current?.contentWindow as unknown as { DmnWizardFrame?: WizardFrameApi } | null)?.DmnWizardFrame; } catch { /* no frame */ }
    if (!frame) { onChange({ handle: null, note: null, failure: wizardFrameDoc === null ? 'The preview could not load. Build the workbench again (wizard-frame.js is missing).' : 'The preview could not load: this app does not permit the frame of the preview. Open the model in the standalone workbench to see the wizard.' }); return; }
    const state = live.current;
    // With an error in the sidecar or the model, the last wizard that worked stays on screen.
    if (!check.ok) { onChange({ handle: state.handle, note: null, failure: null, restart }); return; }
    try { if (state.handle) state.kept = state.handle.state(); } catch { /* keep what was kept before */ }
    const from = state.forced ?? state.kept;
    state.forced = null;
    state.stop?.();
    try {
      const handle = frame.mount({ sidecar: check.sidecar ?? null, dmnXml: check.xml, engine: engine.wizardEngine, meta, restore: from, images, ...(check.imports.length ? { imports: check.imports as never } : {}) });
      const dropped = handle.restored.dropped;
      const note = !dropped ? null : handle.mode === 'form' ? 'Some inputs are gone from the model. Their values were dropped.'
        : `${handle.restored.kept ? `Only the first ${count(handle.restored.kept, 'answer')} still fit` : 'The answers no longer fit'} the model and the sidecar. The later answers were dropped.`;
      state.handle = handle;
      const tell = () => onChange({ handle, note, failure: null, restart });
      state.stop = handle.wizard.subscribe(tell);
      tell();
    } catch (e) {
      frame.clear();
      state.handle = null;
      state.stop = undefined;
      onChange({ handle: null, note: null, failure: 'The wizard cannot start: ' + String((e as Error)?.message ?? e) });
    }
  }, [loads, check, round, images]);
  useEffect(() => () => { live.current.stop?.(); }, []);

  // One page or two: a host that is one HTML file has the page of the frame as text.
  const page = wizardFrameDoc === null ? { src: 'wizard-frame.html' } : { srcdoc: wizardFrameDoc };
  return <iframe ref={frameRef} class="wv-frame" title="Wizard preview" {...page} onLoad={() => setLoads(n => n + 1)} />;
}

// ------------------------------------------------------------------ the sidecar editor

function Editor({ text, problems, links, positions, onCursor, hidden }: { text: string; problems: Problem[] | null; links: { path: string; value?: boolean }[]; positions: WizardCheck['positions']; onCursor: (pos: number) => void; hidden?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<SidecarEditor | null>(null);
  const s = useStore();
  useEffect(() => {
    const model = () => getState().model!;
    const e = createSidecarEditor({
      parent: host.current!, doc: text, readOnly: chatHost.readOnlyCompanions,
      onChange: value => editSidecar(value),
      onCursor,
      suggest: (doc, pos) => suggestionsAt(doc, pos, model()),
      help: (doc, pos) => helpAt(doc, pos),
      onUndo: undo, onRedo: redo,
    });
    editor.current = e;
    return () => { e.destroy(); editor.current = null; };
  }, []);
  // The store has the text. A text that the editor sent itself is in the store at once, so the newest text of the store
  // is put in, not the text of this (maybe older) paint: else fast typing would be undone for a moment.
  useEffect(() => { const now = getState().sidecar; if (now !== null) editor.current?.setDoc(now); }, [text]);
  // the problems and the links belong to a checked text: show them only when that text is in the editor
  useEffect(() => { if (problems) editor.current?.setProblems(problems); }, [problems]);
  useEffect(() => {
    if (!problems) return;
    const marks: { line: number; column: number; value?: boolean }[] = [];
    for (const l of links) { const place = positions.get(l.path); if (place) marks.push({ ...place, value: l.value }); }
    editor.current?.setRefs(marks);
  }, [links, positions, problems]);
  useEffect(() => { if (s.sidecarJump) editor.current?.jump(s.sidecarJump.line, s.sidecarJump.column); }, [s.sidecarJump?.at]);
  // hidden while the Look tab is open: the editor keeps its place and its history
  return <div class="sc-editor" ref={host} hidden={hidden} id="wv-side-text" role="tabpanel" aria-labelledby="wv-side-tab-text" />;
}

function Diff({ before, after }: { before: string; after: string }) {
  const lines = useMemo(() => lineDiff(before, after), [before, after]);
  // show the changed lines with three lines around them
  const near = new Set<number>();
  lines.forEach((l, i) => { if (l.kind !== 'same') for (let k = i - 3; k <= i + 3; k++) near.add(k); });
  const out: preact.ComponentChildren[] = [];
  let skipped = 0;
  lines.forEach((l, i) => {
    if (!near.has(i)) { skipped++; return; }
    if (skipped) { out.push(<div class="sc-diff-skip" key={'s' + i}>{count(skipped, 'line')} without changes</div>); skipped = 0; }
    out.push(
      <div class={`sc-diff-line ${l.kind}`} key={i}>
        <span class="sc-diff-no">{l.oldLine ?? ''}</span><span class="sc-diff-no">{l.newLine ?? ''}</span>
        <span class="sc-diff-mark" aria-hidden="true">{l.kind === 'add' ? '+' : l.kind === 'remove' ? '−' : ''}</span>
        <span class="sc-diff-text">{l.kind !== 'same' && <span class="sr-only">{l.kind === 'add' ? 'Added: ' : 'Removed: '}</span>}{l.text || ' '}</span>
      </div>,
    );
  });
  if (skipped) out.push(<div class="sc-diff-skip" key="end">{count(skipped, 'line')} without changes</div>);
  return <div class="sc-diff" role="region" aria-label="Proposed changes of the sidecar" tabIndex={0}>{out}</div>;
}

// ------------------------------------------------------------------ problems, help, sources

function ProblemList({ problems, jump }: { problems: Problem[]; jump: (p: Problem) => void }) {
  if (!problems.length) return <p class="wv-empty"><IconCheck /> No problems. Every name in the sidecar matches the model.</p>;
  return (
    <ul class="wv-problems">
      {problems.map((p, i) => (
        <li key={i} class={p.severity} data-problem={i}>
          <button class="wv-problem" onClick={() => jump(p)} title={p.line ? 'Show this place in the sidecar' : undefined}>
            <span class={`wv-sev ${p.severity}`}>{p.severity === 'error' ? 'Error' : 'Warning'}</span>
            <span class="wv-problem-text">{p.message}</span>
            <span class="wv-where">{p.line ? `Line ${p.line}` : 'Model'}{p.path ? ` · ${p.path}` : ''}</span>
          </button>
          {hasChat() && <button class="btn ghost sm icon" aria-label={`Ask ${chatName} to explain this problem`} title={`Ask ${chatName} to explain this problem`} onClick={() => openAsk({ wizard: true, issue: `${p.path ? p.path + ': ' : ''}${p.message}${p.line ? ` (line ${p.line})` : ''}`, preset: 'sidecar-problem' })}><IconAssistant /></button>}
          <CopilotInline variant="link" actionId="fix-sidecar-problem" target={{ place: 'wizardProblem', issue: `${p.path ? p.path + ': ' : ''}${p.message}${p.line ? ` (line ${p.line})` : ''}`, line: p.line }} />
        </li>
      ))}
    </ul>
  );
}

function HelpCard({ help, mode }: { help: KeyHelp | null; mode: 'form' | 'guided' }) {
  if (!help) {
    return (
      <div class="wv-help">
        <p class="muted">Put the cursor on a key to see what it does. Ctrl Space lists the keys and the names from the model that fit at the cursor.</p>
        <p class="muted small">{mode === 'form' ? 'Form mode: the model gives the steps (its input data), the fields (its data types) and the result. The sidecar adds wording and look. Every key is optional.' : 'Guided mode: the intake decision of the model decides what to ask and what the result is. The sidecar has the wording, the controls, the answer bindings and the result texts.'}</p>
      </div>
    );
  }
  return (
    <div class="wv-help" data-help={help.path}>
      <p class="wv-help-path mono">{help.path}{help.required && <span class="pill">needed</span>}</p>
      <p>{help.doc}</p>
      {help.values && <p class="muted">Values: {help.values.map((v, i) => <>{i > 0 && ', '}<code>{v}</code></>)}</p>}
      {help.ref && <p class="muted">{help.ref}</p>}
    </div>
  );
}

function Sources({ rows, page, onSidecar }: { rows: SourceRow[]; page: string; onSidecar: (path: string) => void }) {
  if (!rows.length) return <p class="wv-empty muted">The preview is not running, so there is nothing to show here.</p>;
  const group = (from: SourceRow['from'], title: string) => {
    const list = rows.filter(r => r.from === from);
    return (
      <section class="wv-src" data-from={from}>
        <h3>{title}</h3>
        {!list.length ? <p class="muted small">{from === 'sidecar' ? 'Nothing on this page. The words come from the names in the model.' : 'Nothing on this page.'}</p> : (
          <ul>
            {list.map((r, i) => (
              <li key={i}>
                <span class={`wv-dot ${from}`} aria-hidden="true" />
                <span class="wv-src-part">{r.part}</span>
                {r.path ? <button class="link mono" onClick={() => onSidecar(r.path!)} title="Show in the sidecar">{r.source}</button>
                  : r.elementId ? <button class="link" onClick={() => openFocus(r.elementId!)} title="Open in Focus">{r.source}</button>
                  : r.types ? <button class="link" onClick={() => openTypes()} title="Open the data types">{r.source}</button>
                  : <span class="muted">{r.source}</span>}
                <CopilotInline variant="icon" actionId="improve-wording" label={`Improve this wording: ${r.part}`} target={{ place: 'wizardPart', part: r.part, sidecarPath: r.path, source: r.source }} />
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };
  return (
    <div class="wv-sources">
      <p class="muted small">For the page in the preview: {page}</p>
      {group('model', 'From the model')}
      {group('sidecar', 'From the sidecar')}
    </div>
  );
}

// ------------------------------------------------------------------ answer log (guided mode)

function LogDialog({ wizard, onClose }: { wizard: GuidedWizard; onClose: () => void }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const load = () => {
    let events: unknown;
    try { events = JSON.parse(text); } catch { setProblem('The text is not JSON. Paste the answer log as it was copied: a list that starts with [ and ends with ].'); return; }
    if (events && typeof events === 'object' && !Array.isArray(events) && Array.isArray((events as { events?: unknown }).events)) events = (events as { events: unknown }).events;
    const out = wizard.load(events);
    if (!out.ok) { setProblem(out.problem); return; }
    toast(`The log is loaded: ${count((events as unknown[]).length, 'answer')}.`);
    onClose();
  };
  return (
    <Dialog label="Load answer log" cls="log-dialog" onClose={onClose}>
      <header class="dialog-head"><h2>Load answer log</h2><span class="grow" /><button class="btn ghost sm icon" aria-label="Close" title="Close (Esc)" onClick={onClose}><IconClose /></button></header>
      <div class="dialog-body">
        <p class="muted">An answer log is the list of answers of one route through the guide. Paste a log here to play that route again. If one answer does not fit the question that the model asks, nothing changes.</p>
        <div class="field">
          <label for="log-text">Answer log (JSON)</label>
          <textarea id="log-text" class="input mono" rows={9} data-autofocus value={text} placeholder='[{"question": ["schedule-needed", null, null], "answer": "yes"}]' onInput={e => { setText((e.target as HTMLTextAreaElement).value); setProblem(null); }} />
        </div>
        {problem && <p class="expect-fail" role="alert">{problem}</p>}
      </div>
      <footer class="dialog-foot"><span class="grow" /><button class="btn" onClick={onClose}>Cancel</button><button class="btn primary" disabled={!text.trim()} onClick={load}>Load</button></footer>
    </Dialog>
  );
}

// ------------------------------------------------------------------ the result of "Build HTML file"

/**
 * Opens the built HTML file. The host opens it in the browser of the user, because the page cannot always open a
 * new window (the Copilot canvas is a frame inside another app). If the host cannot, the page tries a new window.
 */
async function openBuilt(path: string, preview = false) {
  try {
    if (preview) await api.openWizardPreview(path); else await api.openWizardHtml(path);
    toast(preview ? 'The preview opens in your browser.' : 'The HTML file opens in your browser.');
  } catch (error) {
    window.open(preview ? api.wizardPreviewUrl(path) : api.wizardHtmlUrl(path), '_blank', 'noopener');
    toast(`The host could not open the file (${String((error as Error)?.message ?? error)}). If no window opened, copy the path and open the file in a browser.`, 'error');
  }
}

function BuildResult({ s }: { s: State }) {
  const b = s.wizardBuild;
  if (!b) return null;
  const close = <button class="btn ghost sm icon" aria-label="Close the build result" onClick={() => setState({ wizardBuild: null })}><IconClose /></button>;
  if ('error' in b) return <div class="wv-build bad" role="alert" data-build="error"><IconWarn /><span><b>The HTML file was not built.</b> {b.error}</span><span class="grow" />{close}</div>;
  const errors = b.problems.filter(p => p.severity === 'error'), warnings = b.problems.filter(p => p.severity === 'warning');
  if (!b.ok || !b.path) {
    return (
      <div class="wv-build bad" role="alert" data-build="failed">
        <IconWarn />
        <div class="wv-build-text">
          <span><b>The HTML file was not built: {count(errors.length, 'error')} in the saved files.</b></span>
          <ul>{errors.slice(0, 6).map(p => <li>{p.line ? `Line ${p.line}: ` : ''}{p.message}</li>)}</ul>
        </div>
        <span class="grow" />{close}
      </div>
    );
  }
  const stale = isDirty(s);
  return (
    <div class="wv-build ok" role="status" data-build="ok">
      <IconCheck />
      <div class="wv-build-text">
        <span><b>Built {baseName(b.path)}</b> · {kb(b.bytes ?? 0)} · {b.mode} wizard · {new Date(b.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{warnings.length > 0 && <> · {count(warnings.length, 'warning')}</>}</span>
        <span class="mono small wv-build-path" title={b.fullPath}>{b.fullPath}</span>
        {stale && <span class="small muted">You changed the model or the sidecar after this build. Build again to get the changes into the file.</span>}
      </div>
      <span class="grow" />
      <a class="btn sm primary" href={api.wizardPreviewUrl(b.path)} target="_blank" rel="noopener" data-preview-built title="Try the built wizard in a stand-in host page: see what it sends, and answer as the host" onClick={e => { e.preventDefault(); void openBuilt(b.path!, true); }}>Preview</a>
      <a class="btn sm" href={api.wizardHtmlUrl(b.path)} target="_blank" rel="noopener" data-open-built title="Open the HTML file in your browser" onClick={e => { e.preventDefault(); void openBuilt(b.path!); }}><IconOpen />Open the file</a>
      <button class="btn sm" onClick={async () => { if (!(await copyText(b.fullPath ?? b.path!, 'The path is on the clipboard.'))) toast('The clipboard cannot be used here. Select the path and copy it.', 'error'); }}><IconCopy />Copy path</button>
      {close}
    </div>
  );
}

// ------------------------------------------------------------------ the view

/** The values of a finished form wizard as test case inputs: numbers as numbers, nothing for empty fields. */
function caseInputs(wizard: FormWizard): Record<string, unknown> {
  const tidy = (f: FormField, v: unknown): unknown => {
    if (v === null || v === undefined) return undefined;
    if (f.list && Array.isArray(v)) return v.map(x => tidy({ ...f, list: false }, x)).filter(x => x !== undefined);
    if (f.kind === 'group') {
      if (typeof v !== 'object' || Array.isArray(v)) return undefined;
      const out: Record<string, unknown> = {};
      for (const c of f.children) { const x = tidy(c, (v as Record<string, unknown>)[c.name]); if (x !== undefined) out[c.name] = x; }
      return out;
    }
    if (typeof v === 'string') {
      const t = v.trim();
      if (!t) return undefined;
      // a number that a test file can hold exactly becomes a number; anything else stays as typed
      return f.kind === 'number' && /^-?\d+(\.\d+)?$/.test(t) && t.replace(/[-.]/g, '').length <= 15 ? Number(t) : t;
    }
    return v;
  };
  const out: Record<string, unknown> = {};
  for (const part of wizard.plan.inputs) { const v = tidy(part.root, wizard.values[part.input]); if (v !== undefined) out[part.input] = v; }
  return out;
}

export function WizardView({ narrow, wide }: { narrow: boolean; wide: boolean }) {
  const s = useStore();
  const model = s.model!;
  const filePath = s.filePath ?? '';
  const proposal = s.proposal;
  const proposedSidecar = !!proposal && proposal.sidecar !== s.sidecar;
  const viewModel = proposal ? proposal.model : model;
  const viewSidecar = proposal ? proposal.sidecar : s.sidecar;
  const [pane, setPane] = useState<Pane>('preview');
  const [sideTab, setSideTab] = useState<SideTab>('text');
  const [tab, setTab] = useState<InfoTab>('sources');
  const [cursor, setCursor] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ handle: null, note: null, failure: null });
  const [, setTick] = useState(0);
  const [logOpen, setLogOpen] = useState(false);

  // check the wizard a moment after the last change of the model or the sidecar
  const input = useMemo(() => ({ model: viewModel, sidecar: viewSidecar }), [viewModel, viewSidecar]);
  const settled = useSettled(input, 250);
  const check = useMemo(() => checkWizard(settled.model, settled.sidecar, filePath), [settled, filePath]);
  const current = settled === input;
  const errors = check.problems.filter(p => p.severity === 'error'), warnings = check.problems.filter(p => p.severity === 'warning');
  const facts = useMemo(() => modelFacts(model), [model]);
  const links = useMemo(() => modelLinks(check.sidecar, check.ok ? null : looseData(settled.sidecar ?? ''), settled.model), [check, settled]);
  const meta = useMemo(() => ({ modelFile: baseName(filePath), ...(viewSidecar !== null ? { sidecarFile: baseName(sidecarPathFor(filePath)) } : {}) }), [filePath, viewSidecar === null]);
  // the picture files of the sidecar (logo, pictures, icons): the host reads them, next to the model, for the preview
  const imageNames = useMemo(() => (check.sidecar ? imagesOf(check.sidecar).map(r => r.file) : []), [check]);
  const imageKey = imageNames.join('\n');
  const [images, setImages] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!imageNames.length) { setImages(was => (Object.keys(was).length ? {} : was)); return; }
    let live = true;
    api.wizardImages(filePath, imageNames).then(r => { if (live) setImages(r.images ?? {}); }, () => { if (live) setImages({}); });
    return () => { live = false; };
  }, [filePath, imageKey]);

  // a new problem shows the problems; they go away again when it is solved
  const hadErrors = useRef(false);
  useEffect(() => {
    if (errors.length && !hadErrors.current) setTab('problems');
    if (!check.problems.length && tab === 'problems') setTab('sources');
    hadErrors.current = errors.length > 0;
  }, [check]);
  useEffect(() => { if (proposedSidecar) setPane('sidecar'); }, [proposedSidecar]);

  const showSidecarPath = (path: string) => {
    let p = path, place = check.positions.get(p);
    while (!place && /[.[]/.test(p)) { p = p.replace(/(\.[^.[\]]+|\[\d+\])$/, ''); place = check.positions.get(p); }
    setPane('sidecar');
    setSideTab('text');
    if (place) jumpToSidecar(place.line, place.column);
  };
  const jumpProblem = (p: Problem) => {
    if (s.sidecar === null || proposedSidecar) return;
    setPane('sidecar');
    setSideTab('text');
    jumpToSidecar(p.line ?? 1, p.column ?? 1);
  };

  const handle = preview.handle;
  const form = handle?.mode === 'form' ? (handle.wizard as FormWizard) : null;
  const guided = handle?.mode === 'guided' ? (handle.wizard as GuidedWizard) : null;
  const rows = useMemo<SourceRow[]>(() => {
    try {
      if (form) return formSources(form, (form.sidecar ?? null) as FormSidecar | null, settled.model);
      if (guided) return guidedSources(guided, guided.sidecar as GuidedSidecar, settled.model);
    } catch { /* the list is extra: the preview goes on without it */ }
    return [];
  }, [preview, settled]);
  const page = form ? (!form.started ? 'the first screen' : form.atResult ? 'the result' : `step ${form.cursor + 1} of ${form.plan.steps.length}, “${form.step?.title ?? ''}”`) : guided ? (guided.atResult ? 'the result' : `question “${guided.current?.result.question?.key ?? ''}”`) : '';

  const testCase = currentCase(s);
  // The wizard has its own button "Use example values", on the first screen and on each step: the
  // example is the selected test case. That button is the one way to fill in test case values.
  useEffect(() => {
    try { preview.handle?.setExample?.(testCase?.inputs ? { name: testCase.name, values: structuredClone(testCase.inputs) } : null); } catch { /* the example is extra */ }
  }, [preview.handle, testCase]);
  const canSaveRun = !!form && form.started && form.atResult && !proposal && check.ok && current && (() => { try { return form.result().value !== null; } catch { return false; } })();
  const saveRun = () => {
    if (!form) return;
    const expect = Object.fromEntries(Object.values(form.evaluation.decisions).map(d => [d.name, d.json]));
    saveWizardRun(caseInputs(form), expect);
  };
  const copyLog = async () => {
    if (!guided) return;
    const text = JSON.stringify(guided.events, null, 2);
    if (!(await copyText(text, `The answer log is on the clipboard: ${count(guided.events.length, 'answer')}.`))) toast('The clipboard cannot be used here. Use "Copy record" in the preview: the record has the log.', 'error');
  };

  const help = cursor !== null && s.sidecar !== null && !proposedSidecar ? helpAt(s.sidecar, cursor) : null;
  const sidecarFile = baseName(sidecarPathFor(filePath));
  const statusPill = !current ? <span class="pill" data-wizard-status="checking">Checking</span>
    : errors.length ? <button class="pill bad" data-wizard-status="errors" onClick={() => { setTab('problems'); setPane('sidecar'); }}>{count(errors.length, 'error')}</button>
    : warnings.length ? <button class="pill warn" data-wizard-status="warnings" onClick={() => { setTab('problems'); setPane('sidecar'); }}>{count(warnings.length, 'warning')}</button>
    : <span class="pill ok" data-wizard-status="ok">{s.sidecar === null && !proposedSidecar ? 'Works without a sidecar' : 'All names match the model'}</span>;

  const info = (which: InfoTab) => which === 'problems' ? <ProblemList problems={check.problems} jump={jumpProblem} />
    : which === 'help' ? <HelpCard help={help} mode={check.mode} />
    : <Sources rows={rows} page={page} onSidecar={showSidecarPath} />;
  const tabs: [InfoTab, string][] = [['sources', 'Where each part comes from'], ['problems', check.problems.length ? `Problems (${check.problems.length})` : 'Problems'], ['help', 'Help']];

  const previewPane = (
    <section class="wv-preview" aria-label="Wizard preview" hidden={narrow && pane !== 'preview'}>
      <div class="wv-preview-head">
        <span class="muted small">Preview. This is what the user sees in the HTML file. It runs on the model and the sidecar as they are now{isDirty(s) ? ', with the changes that are not saved' : ''}.</span>
      </div>
      {proposal && <p class="banner prop" role="status">The preview shows the wizard with the proposal from {who()}.</p>}
      {!check.ok && current && (
        <div class="wv-stale" role="alert" data-preview-stale>
          <IconWarn />
          <span><b>{handle ? 'The preview shows the last version that worked.' : 'The wizard cannot start.'}</b> {errors[0]?.message}{errors.length > 1 ? ` (and ${count(errors.length - 1, 'more error')})` : ''}</span>
          <button class="btn sm" onClick={() => { setTab('problems'); setPane('sidecar'); }}>Show {count(errors.length, 'problem')}</button>
        </div>
      )}
      {preview.failure && <p class="expect-fail" role="alert">{preview.failure}</p>}
      {preview.note && check.ok && <p class="banner warn" role="status">{preview.note}</p>}
      <Preview key={filePath} check={check} meta={meta} images={images} onChange={state => { setPreview(state); setTick(n => n + 1); }} />
    </section>
  );

  const sidecarPane = (
    <section class={`wv-side${wide ? ' with-info' : ''}`} aria-label="Sidecar" hidden={narrow && pane !== 'sidecar'}>
      <div class="wv-side-main">
        <header class="wv-side-head">
          <h2>Sidecar</h2>
          {chatHost.readOnlyCompanions && <span class="muted small">Read-only</span>}
          <span class="mono muted wv-file" title={sidecarPathFor(filePath)}>{sidecarFile}</span>
          {s.sidecar !== null && s.sidecar !== s.sidecarSaved && <span class="dirty" aria-label="Changes not saved" title="The sidecar has changes that are not saved (Ctrl S)" />}
          {s.sidecar !== null && !proposedSidecar && (
            <div class="wv-switch wv-side-tabs" role="tablist" aria-label="Edit the sidecar as">
              <button role="tab" id="wv-side-tab-text" aria-controls="wv-side-text" aria-selected={sideTab === 'text'} class={sideTab === 'text' ? 'on' : ''} data-side-tab="text" onClick={() => setSideTab('text')}>Text</button>
              <button role="tab" id="wv-side-tab-look" aria-controls="wv-side-look" aria-selected={sideTab === 'look'} class={sideTab === 'look' ? 'on' : ''} data-side-tab="look" onClick={() => setSideTab('look')}>Look</button>
            </div>
          )}
          <span class="grow" />
          {(s.sidecar !== null || proposedSidecar) && statusPill}
        </header>
        {proposedSidecar ? (
          <>
            <p class="banner prop" role="status"><b>{Who()} proposes {s.sidecar === null ? 'this sidecar' : 'these changes of the sidecar'}.</b> Accept or reject the proposal at the top of the canvas.</p>
            <Diff before={s.sidecar ?? ''} after={proposal!.sidecar ?? ''} />
          </>
        ) : s.sidecar === null ? (
          <div class="wv-none" data-no-sidecar>
            <h3>This model has no sidecar</h3>
            <p>The wizard works without one: the steps, the fields and the labels come from the names in the model. A sidecar ({sidecarFile}, next to the model) adds titles, labels, help texts, units and a text for each result.</p>
            {facts.intake && <p class="banner prop">The decision “{facts.intake.decision}” looks like an intake decision: it returns an action and the next question. A guided sidecar lets that decision drive the questions.</p>}
            {!chatHost.readOnlyCompanions && <>
              <div class="row">
                {facts.intake && <button class="btn primary" data-create="guided" onClick={() => createSidecar('guided')}><IconPlus />Create guided sidecar</button>}
                <button class={`btn${facts.intake ? '' : ' primary'}`} data-create="form" onClick={() => createSidecar('form')}><IconPlus />{facts.intake ? 'Create form sidecar' : 'Create sidecar'}</button>
                {hasChat() && <button class="btn outline" onClick={() => openAsk({ wizard: true, preset: 'sidecar-first' })}><IconAssistant />Ask {chatName} to write it</button>}
              </div>
              <p class="muted small">The starter has a step for each input and a label for each field, with hints as comments. Nothing is written to disk until you save.</p>
            </>}
          </div>
        ) : (
          <>
            <Editor key={filePath} text={s.sidecar} problems={current && settled.sidecar === s.sidecar ? check.problems : null} links={links} positions={check.positions} onCursor={setCursor} hidden={sideTab === 'look'} />
            {sideTab === 'look' && <div class="wv-look" id="wv-side-look" role="tabpanel" aria-labelledby="wv-side-tab-look"><WizardLook text={s.sidecar} mode={check.mode} readOnly={!!chatHost.readOnlyCompanions} onEdit={(next, label, key) => editSidecar(next, label, key)} /></div>}
          </>
        )}
        {!wide && (
          <div class="wv-info">
            <div class="wv-tabs" role="tablist" aria-label="About the sidecar">
              {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} data-tab={id} onClick={() => setTab(id)}>{label}</button>)}
            </div>
            <div class="wv-info-body" role="tabpanel">{info(tab)}</div>
          </div>
        )}
      </div>
      {wide && (
        <aside class="wv-info-col" aria-label="About the sidecar">
          {tabs.map(([id, label]) => <section key={id} class="wv-info-part" data-tab={id}><h3 class="wv-info-title">{label}</h3>{info(id)}</section>)}
        </aside>
      )}
    </section>
  );

  return (
    <section class="wv" aria-label="Wizard">
      <header class="wv-bar">
        <h1>Wizard</h1>
        <HelpLink section="wizards" about="wizards" />
        <span class="pill" data-wizard-mode={check.mode} title={check.mode === 'guided' ? 'Guided: an intake decision of the model decides what to ask.' : 'Form: one step for each input data element of the model.'}>{check.mode === 'guided' ? 'Guided mode' : 'Form mode'}</span>
        {s.sidecar === null && !proposedSidecar && statusPill}
        {narrow && (
          <div class="wv-switch" role="tablist" aria-label="Show">
            <button role="tab" aria-selected={pane === 'preview'} class={pane === 'preview' ? 'on' : ''} onClick={() => setPane('preview')}>Preview</button>
            <button role="tab" aria-selected={pane === 'sidecar'} class={pane === 'sidecar' ? 'on' : ''} onClick={() => setPane('sidecar')}>Sidecar{errors.length > 0 && <span class="wv-count bad">{errors.length}</span>}</button>
          </div>
        )}
        <span class="grow" />
        {check.mode === 'form' ? (
          <>
            {!chatHost.readOnlyCompanions && <button class="btn" data-save-run disabled={!canSaveRun} title={canSaveRun ? 'Make a test case from the values and the results of this run' : 'Go to the result page of the wizard first. Then the run can become a test case.'} onClick={saveRun}>Save as test case</button>}
          </>
        ) : (
          <>
            <button class="btn" disabled={!guided || !guided.events.length} title="Copy the answers of this route as JSON. You can load them again later." onClick={copyLog}><IconCopy />Copy answer log</button>
            <button class="btn" disabled={!guided} title="Play a route again from a copied answer log" onClick={() => setLogOpen(true)}>Load answer log</button>
          </>
        )}
        <CopilotButton cls="btn" label={narrow ? undefined : chatName} targets={[{ place: 'wizard' }]} />
        <button class="btn primary" data-build disabled={s.building || !!proposal} title={proposal ? 'Accept or reject the proposal first' : s.info?.wizardCompiler === false ? 'The wizard compiler is not built yet. The button says how to build it.' : 'Write one HTML file with the wizard next to the model'} onClick={buildWizardFile}>{s.building ? 'Building' : 'Build HTML file'}</button>
      </header>
      <BuildResult s={s} />
      <div class={`wv-cols${narrow ? ' narrow' : ''}${wide ? ' wide' : ''}`}>
        {previewPane}
        {!narrow && <Sash pane="wizard" sizes="before" min={280} rest={320} label="Width of the wizard preview" />}
        {sidecarPane}
      </div>
      {logOpen && guided && <LogDialog wizard={guided} onClose={() => setLogOpen(false)} />}
    </section>
  );
}
