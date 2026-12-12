/**
 * The views for imported models: the Imports panel, the list of imported elements on the Map, the mark
 * on an imported node, the notes in Focus and in the inspector, the line about load problems, and the
 * menu that adds results of imported decisions to the test rail.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DmnImport } from '../engine';
import { useStore, select, openFocus, type State } from '../store';
import { KIND_LABEL, type AnyNode } from '../model-ops';
import { Dialog } from '../components/Dialogs';
import { IconCheck, IconClose, IconOpen, IconPlus, IconTrash, IconWarn, KindGlyph } from '../components/icons';
import { HelpLink } from '../help/nav';
import { dmnImports, importedElements, importedInfo, modelOfImport } from './registry';
import { STATE_LABEL, type ImportEntry, type ModelIndexEntry } from './load';
import { importNameProblem, type ImportUse } from './ops';
import {
  addImportFromFile, chooseImportFile, closeImports, importUses, importableFiles, importedDecisions, openImportedModel, openImports,
  removeImportNow, renameImportTo, toggleRailImported,
} from './state';
import * as api from '../api';
import './imports.css';

/** The type of the data that is dragged from the list of imported elements to the Map. */
export const IMPORT_DRAG_TYPE = 'application/x-dmn-imported';

export const IconImport = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M9.500 2.500h4v11h-4" /><path d="M2 8h8.500M7.500 5l3 3-3 3" />
  </svg>
);

const fileName = (path: string | undefined) => path?.replace(/^.*\//, '');
const entryOf = (s: State, imp: DmnImport): ImportEntry | undefined => s.imports.find(e => e.id === imp.id && e.namespace === imp.namespace) ?? s.imports.find(e => e.namespace === imp.namespace);
/** The state of an import. Between a change of the imports and the end of the load, the loaded model itself says it. */
const stateOf = (s: State, imp: DmnImport) => entryOf(s, imp)?.state ?? (modelOfImport(imp) ? 'loaded' : 'missing');

// ------------------------------------------------------------------ the mark on a node of the Map

/** The small "imported" mark at the top left of an imported node. */
export function ImportedMark({ missing }: { missing: boolean }) {
  const text = missing ? 'not found' : 'imported';
  const w = missing ? 58 : 56;
  return (
    <g class={`imp-mark${missing ? ' missing' : ''}`} transform="translate(10 -8)" aria-hidden="true">
      <rect width={w} height="16" rx="8" />
      <text x={w / 2} y="11.500" text-anchor="middle">{text}</text>
    </g>
  );
}

// ------------------------------------------------------------------ the list of imported elements on the Map

export function ImportedPalette({ s, onPlace, onClose }: { s: State; onPlace: (id: string) => void; onClose: () => void }) {
  const model = s.model!;
  const onMap = new Set((model.diagrams[0]?.shapes ?? []).map(sh => sh.dmnElementRef));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('button')?.focus(); }, []);
  return (
    <aside class="imp-palette" aria-label="Imported elements" ref={ref} data-nozoom onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <header class="imp-palette-head">
        <h2>Imported</h2>
        <span class="grow" />
        <button class="btn ghost sm" data-manage-imports onClick={() => { onClose(); openImports(); }}>Manage imports…</button>
        <button class="btn ghost sm icon" aria-label="Close the list" title="Close (Esc)" onClick={onClose}><IconClose /></button>
      </header>
      <p class="muted small">Click an element to put it on the Map, or drag it there. Then drag from its small circle to a decision of this model.</p>
      <div class="imp-palette-body">
        {dmnImports(model).map(imp => {
          const state = stateOf(s, imp);
          const elements = importedElements(model, imp);
          return (
            <section key={imp.id || imp.namespace} class="imp-group">
              <h3><span class="mono">{imp.name || '(no name)'}</span>{state !== 'loaded' ? <span class="pill bad"><IconWarn />{STATE_LABEL[state]}</span> : <span class="muted">{fileName(entryOf(s, imp)?.path) ?? modelOfImport(imp)?.name}</span>}</h3>
              {state !== 'loaded' && <p class="muted small">{entryOf(s, imp)?.message} <button class="link small" onClick={() => { onClose(); openImports(); }}>Choose the file…</button></p>}
              {state === 'loaded' && !elements.length && <p class="muted small">This model has no decisions, inputs or functions.</p>}
              <ul>
                {elements.map(el => {
                  const placed = onMap.has(el.id);
                  return (
                    <li key={el.id}>
                      <button class={`imp-item${placed ? ' placed' : ''}`} data-imported={el.name} draggable={!placed}
                        title={placed ? `${el.name} is on the Map. Click to select it.` : `Put ${el.name} on the Map`}
                        onDragStart={(e: DragEvent) => { e.dataTransfer?.setData(IMPORT_DRAG_TYPE, el.id); e.dataTransfer?.setData('text/plain', el.name); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'; }}
                        onClick={() => (placed ? select(el.id) : onPlace(el.id))}>
                        <KindGlyph kind={el.kind} /><span class="imp-item-name">{el.imported.localName}</span>
                        <small>{placed ? <><IconCheck />on the Map</> : KIND_LABEL[el.kind]}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </aside>
  );
}

// ------------------------------------------------------------------ notes about an imported element

/** For the inspector of the Map: where an imported element comes from. Nothing for an element of the model itself. */
export function ImportedFacts({ s, node }: { s: State; node: AnyNode }) {
  const info = importedInfo(node);
  if (!info) return null;
  const path = s.importPaths[info.namespace];
  return (
    <div class="imp-facts">
      {info.missing
        ? <p class="expect-fail"><b>This imported element was not found.</b> The model “{info.importName}” is not loaded, or it has no element with the id {info.localId}. <button class="link" onClick={openImports}>Open the imports</button></p>
        : <p class="muted">It belongs to the imported model <b class="strong">{info.importName || '(no name)'}</b>{path ? <> ({fileName(path)})</> : null}. It cannot be changed here.</p>}
      {path && <button class="btn sm" onClick={() => openImportedModel(info.namespace)}><IconImport />Open in its own model</button>}
    </div>
  );
}

/** For Focus: the line above an imported element that is shown read-only. */
export function ImportedBanner({ s, node, usedBy, narrow }: { s: State; node: AnyNode; usedBy: AnyNode[]; narrow: boolean }) {
  const info = importedInfo(node);
  if (!info) return null;
  const path = s.importPaths[info.namespace];
  return (
    <div class="imp-banner" role="note" data-imported-banner>
      <IconImport />
      <span>
        <b>Imported, read only.</b> “{info.localName}” belongs to the model <span class="mono">{info.importName || '(no name)'}</span>{path ? <> ({path})</> : null}. In this model its name is <span class="mono">{'name' in node ? node.name : ''}</span>.
        {usedBy.length > 0 && <> Used here by {usedBy.map((u, i) => <>{i > 0 && ', '}<button class="link" onClick={() => openFocus(u.id, narrow)}>{'name' in u ? u.name : ''}</button></>)}.</>}
      </span>
      {path && <button class="btn sm" data-open-own onClick={() => openImportedModel(info.namespace)}><IconOpen />Open in its own model</button>}
    </div>
  );
}

/** A line under the top bar when an imported model could not be loaded. */
export function ImportProblems({ s }: { s: State }) {
  const bad = s.imports.filter(i => i.state !== 'loaded');
  if (!bad.length || !s.model) return null;
  return (
    <div class="banner warn imp-problems" role="alert" data-import-problems>
      <span><b>{bad.length === 1 ? `The imported model “${bad[0].name}” is not loaded.` : `${bad.length} imported models are not loaded.`}</b> {bad[0].message}{bad.length > 1 ? ' …' : ''} Names that start with {bad.map(b => b.name + '.').join(', ')} do not work until this is fixed.</span>
      <button class="btn sm" onClick={openImports}>Choose the file…</button>
    </div>
  );
}

// ------------------------------------------------------------------ the Imports panel

function FilePicker({ label, files, onPick, onCancel, action }: { label: string; files: ModelIndexEntry[] | null; onPick: (path: string) => void; onCancel?: () => void; action: string }) {
  // The first file is chosen until the user chooses one. (Not with an effect: an effect that runs after the first
  // paint could put the first file in the place of a file that the user chose in that moment.)
  const [picked, setPath] = useState('');
  const path = files?.some(f => f.path === picked) ? picked : files?.[0]?.path ?? '';
  if (!files) return <p class="muted small">Reading the files of the workspace…</p>;
  if (!files.length) return <p class="muted small">The workspace has no other .dmn file that can be used here.{onCancel && <> <button class="link small" onClick={onCancel}>Cancel</button></>}</p>;
  return (
    <div class="imp-pick">
      <label class="field"><span>{label}</span>
        <select class="input" data-import-file value={path} onChange={e => setPath((e.target as HTMLSelectElement).value)}>
          {files.map(f => <option value={f.path}>{f.path}{f.name ? ` · ${f.name}` : ''}</option>)}
        </select>
      </label>
      <button class="btn primary" data-import-use disabled={!path} onClick={() => onPick(path)}>{action}</button>
      {onCancel && <button class="btn" onClick={onCancel}>Cancel</button>}
    </div>
  );
}

function ImportRow({ s, imp }: { s: State; imp: DmnImport }) {
  const model = s.model!;
  const key = imp.id || imp.name;
  const entry = entryOf(s, imp);
  const state = stateOf(s, imp);
  const [name, setName] = useState(imp.name);
  const [choosing, setChoosing] = useState<ModelIndexEntry[] | null | false>(false);
  const [uses, setUses] = useState<ImportUse[] | null>(null);
  /** A file that was chosen and that has another namespace than the import: the user says yes first. */
  const [other, setOther] = useState<ModelIndexEntry | null>(null);
  /** The problems that the imported model has itself. */
  const own = s.issues.filter(i => i.modelNamespace === imp.namespace);
  // when the import gets another name (a rename, an undo), the box shows it; what the user types is not touched otherwise
  const shownFor = useRef(imp.name);
  useEffect(() => { if (shownFor.current !== imp.name) { shownFor.current = imp.name; setName(imp.name); } }, [imp.name]);
  const problem = name.trim() !== imp.name.trim() ? importNameProblem(model, name, imp) : null;
  // a name with a problem stays in the box with its message: the user corrects it, or Esc brings the old name back
  const commit = () => { if (name.trim() === imp.name.trim() || problem) return; if (!renameImportTo(key, name)) setName(imp.name); };
  const startChoose = async () => {
    setChoosing(null);
    try { const all = await api.listModelIndex(); setChoosing(all.filter(f => f.path !== s.filePath && f.namespace !== model.namespace)); } catch { setChoosing([]); }
  };
  const elements = importedElements(model, imp).length;
  return (
    <li class={`imp-row state-${state}`} data-import={imp.name}>
      <div class="imp-row-main">
        <label class="field imp-name"><span>Name</span>
          <input class={`input mono${problem ? ' bad' : ''}`} value={name} aria-label={`Name of the import ${imp.name}`} aria-invalid={!!problem} spellcheck={false}
            onInput={e => setName((e.target as HTMLInputElement).value)} onBlur={commit}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } if (e.key === 'Escape' && name !== imp.name) { e.stopPropagation(); setName(imp.name); } }} />
        </label>
        <dl class="imp-facts-grid">
          <dt>File</dt><dd class="mono">{entry?.path ?? imp.locationURI ?? <span class="muted">none</span>}{entry?.foundByNamespace && <span class="muted"> (found by its namespace)</span>}</dd>
          <dt>Model</dt><dd>{entry?.modelName ?? modelOfImport(imp)?.name ?? <span class="muted">not loaded</span>}{state === 'loaded' && <span class="muted"> · {elements} {elements === 1 ? 'element' : 'elements'}</span>}</dd>
          <dt>Namespace</dt><dd class="mono imp-ns">{imp.namespace}</dd>
        </dl>
        <span class={`pill ${state === 'loaded' ? 'ok' : 'bad'}`} data-import-state={state}>{state === 'loaded' ? <IconCheck /> : <IconWarn />}{STATE_LABEL[state]}</span>
      </div>
      {problem && <p class="expect-fail" role="alert">{problem}</p>}
      {name.trim() !== imp.name.trim() && !problem && <p class="muted small">Press Enter to rename. Names such as <span class="mono">{imp.name}.Something</span> in FEEL, in types and in the test cases change with it, in one undo step.</p>}
      {state !== 'loaded' && <p class="expect-fail" role="alert" data-import-message>{entry?.message ?? 'The model of this import is not loaded.'}</p>}
      <div class="row imp-actions">
        <button class="btn sm" data-import-open disabled={state !== 'loaded' || !s.importPaths[imp.namespace]} title="Open the imported model in the workbench" onClick={() => openImportedModel(imp.namespace)}><IconOpen />Open</button>
        <button class={`btn sm${state !== 'loaded' ? ' primary' : ''}`} data-import-choose onClick={startChoose}>Choose the file…</button>
        <button class="btn sm danger-text" data-import-remove onClick={() => { const list = importUses(key); if (list.length) setUses(list); else removeImportNow(key, false); }}><IconTrash />Remove</button>
      </div>
      {choosing !== false && (
        <FilePicker label={`The file of the import “${imp.name}”`} files={choosing} action="Use this file" onCancel={() => setChoosing(false)}
          onPick={async path => {
            const file = (choosing || []).find(f => f.path === path);
            if (file?.namespace && file.namespace !== imp.namespace) { setOther(file); return; }
            if (await chooseImportFile(key, path)) setChoosing(false);
          }} />
      )}
      {other && (
        <div class="imp-uses" role="alertdialog" aria-label={`The file ${other.path} has another namespace`} data-import-namespace>
          <p><b>The file “{other.path}” has another namespace.</b></p>
          <p class="muted small">The import “{imp.name}” has the namespace <span class="mono">{imp.namespace}</span>. The file is the model “{other.name || fileName(other.path)}” with the namespace <span class="mono">{other.namespace}</span>. If you use this file, the import takes its namespace. The lines and the nodes on the Map then point to the elements of this file that have the same ids. An element that this file does not have shows as “not found”. Undo brings the old namespace back.</p>
          <div class="row">
            <button class="btn sm primary" data-import-take onClick={async () => { const path = other.path; if (await chooseImportFile(key, path)) { setOther(null); setChoosing(false); } }}>Use this file and its namespace</button>
            <button class="btn sm" data-import-keep onClick={() => setOther(null)}>Keep the namespace</button>
          </div>
        </div>
      )}
      {state === 'loaded' && own.length > 0 && (
        <div class="imp-own" data-import-own-problems>
          <p><b>This model has {own.length} {own.length === 1 ? 'problem' : 'problems'} of its own.</b> Open it to correct {own.length === 1 ? 'it' : 'them'}.</p>
          <ul class="issues">
            {own.slice(0, 4).map(i => <li class={i.severity}><IconWarn /><span>{i.elementName ? <b>{i.elementName}: </b> : null}{i.message}</span></li>)}
            {own.length > 4 && <li class="muted">and {own.length - 4} more</li>}
          </ul>
        </div>
      )}
      {uses && (
        <div class="imp-uses" role="alertdialog" aria-label={`The import ${imp.name} is still used`} data-import-uses>
          <p><b>The import “{imp.name}” is still used, so it was not removed.</b></p>
          <ul>{uses.slice(0, 12).map(u => <li>{u.text}</li>)}{uses.length > 12 && <li class="muted">and {uses.length - 12} more</li>}</ul>
          <p class="muted small">“Remove the uses too” takes away the lines, the nodes on the Map, the types (they become Any) and the values in the test cases. FEEL text is not changed: correct it yourself. Undo brings everything back.</p>
          <div class="row">
            <button class="btn sm danger-text" data-import-remove-uses onClick={() => { if (removeImportNow(key, true)) setUses(null); }}>Remove the uses too</button>
            <button class="btn sm" onClick={() => setUses(null)}>Keep the import</button>
          </div>
        </div>
      )}
    </li>
  );
}

export function ImportsPanel() {
  const s = useStore();
  const model = s.model;
  const [files, setFiles] = useState<ModelIndexEntry[] | null>(null);
  const signature = model ? dmnImports(model).map(i => i.namespace).join('|') : '';
  useEffect(() => { let on = true; setFiles(null); importableFiles().then(f => { if (on) setFiles(f); }, () => { if (on) setFiles([]); }); return () => { on = false; }; }, [signature, s.filePath, s.files.length]);
  if (!model) return null;
  const imports = dmnImports(model);
  const others = model.imports.length - imports.length;
  return (
    <Dialog label="Imports" cls="imports-dialog" onClose={closeImports}>
      <header class="dialog-head">
        <IconImport /><h2>Imports</h2>
        <HelpLink section="imports" about="imported models" leave={closeImports} back={openImports} />
        <span class="grow" />
        <button class="btn ghost sm icon" aria-label="Close" title="Close (Esc)" onClick={closeImports}><IconClose /></button>
      </header>
      <div class="dialog-body">
        <p class="muted">A model can use the decisions, inputs, functions and data types of another model. Each import has a name. That name comes first in the names of its elements, for example <span class="mono">rates.Base rate</span>. Imported elements are read only here.</p>
        {imports.length ? <ul class="imp-list">{imports.map(imp => <ImportRow key={imp.id || imp.namespace} s={s} imp={imp} />)}</ul> : <p class="imp-none">This model imports no other model yet.</p>}
        {others > 0 && <p class="muted small">{others} {others === 1 ? 'import of this file is' : 'imports of this file are'} not a DMN model (for example a PMML file). The workbench keeps {others === 1 ? 'it' : 'them'} in the file.</p>}
        <section class="imp-add" aria-label="Add an import">
          <h3><IconPlus />Add an import</h3>
          <FilePicker label="A .dmn file of this workspace" files={files} action="Add import" onPick={path => { void addImportFromFile(path); }} />
          <p class="muted small">The name of the import comes from the name of the model in the file. You can change it above after it is added.</p>
        </section>
      </div>
      <footer class="dialog-foot">
        <span class="muted small">Every change here is one undo step. The files of imported models are read again when they change on disk.</span>
        <span class="grow" />
        <button class="btn primary" data-autofocus onClick={closeImports}>Done</button>
      </footer>
    </Dialog>
  );
}

// ------------------------------------------------------------------ the test rail: results of imported decisions

/** A menu that adds the results of imported decisions to the test rail as columns. Nothing when the model uses none. */
export function RailImportedMenu({ s, narrow }: { s: State; narrow?: boolean }) {
  const [open, setOpen] = useState(false);
  const list = importedDecisions(s);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const win = ref.current?.ownerDocument.defaultView ?? window;
    win.addEventListener('mousedown', away);
    return () => win.removeEventListener('mousedown', away);
  }, [open]);
  if (!list.length) return null;
  const on = list.filter(d => s.railImported.includes(d.id)).length;
  return (
    <span class="imp-rail" ref={ref} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      <button class="btn ghost sm" data-rail-imported aria-expanded={open} aria-haspopup="true" aria-label={`Imported results${on ? `: ${on} shown` : ''}`} title="Show results of imported decisions as columns" onClick={() => setOpen(!open)}><IconImport />{narrow ? (on ? String(on) : '') : `Imported results${on ? ` (${on})` : ''}`}</button>
      {open && (
        <div class="imp-rail-menu" role="group" aria-label="Results of imported decisions">
          <p class="muted small">Show as a column:</p>
          {list.map(d => (
            <label key={d.id}><input type="checkbox" checked={s.railImported.includes(d.id)} onChange={() => toggleRailImported(d.id)} /><span class="mono">{d.name}</span></label>
          ))}
        </div>
      )}
    </span>
  );
}
