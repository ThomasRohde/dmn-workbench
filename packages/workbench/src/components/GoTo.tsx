/**
 * Go to (Ctrl K): one search box for nodes, data types, test cases, files and commands. The filters under the box
 * show one kind of item only: a click, or Tab and Shift Tab in the box. Each filter shows how many items match.
 */
import { chatName } from '../chat-name';
import { askTile, setTiles, tilesOn } from '../tiles';
import { useMemo, useRef, useState } from 'preact/hooks';
import { useStore, setState, type GoToGroup, openFocus, openTypes, selectCase, save, undo, redo, layoutNow, setView, requestOpen, requestNew, toast, runNow, openAsk, buildWizardFile, createSidecar } from '../store';
import { KIND_LABEL } from '../model-ops';
import { dmnImports, importedElements, importedTypeNames } from '../imports/registry';
import { openImports } from '../imports/state';
import { KindGlyph } from './icons';
import { paletteItems } from '../copilot/ui';
import { hasChat } from '../assistant';
import { openHelp } from '../help/nav';
import { helpSections } from '../help/sections';

interface Item { key: string; kind: string; label: string; hint: string; run: () => void }

/** The filter of an item. "New model…" is with the models, and the Help is a group of its own. */
export function groupOf(it: Pick<Item, 'key' | 'kind'>): Exclude<GoToGroup, 'all'> {
  if (it.key.startsWith('help:') || it.key === 'cmd:helpview') return 'help';
  if (it.key === 'cmd:new') return 'file';
  switch (it.kind) {
    case 'decision': case 'decisionService': return 'decision';
    case 'inputData': return 'input';
    case 'bkm': case 'knowledgeSource': return 'knowledge';
    case 'type': case 'case': case 'file': return it.kind;
    case 'copilot': return 'assistant';
    default: return 'command';
  }
}

/** The filters in their order: the name on the button, the text in the empty box and a tip. */
const GROUPS = (): { id: GoToGroup; label: string; placeholder: string; title: string }[] => [
  { id: 'all', label: 'All', placeholder: 'Go to a decision, a type, a test case, a model or a command', title: 'Show all kinds' },
  { id: 'decision', label: 'Decisions', placeholder: 'Go to a decision', title: 'Decisions and decision services' },
  { id: 'input', label: 'Input data', placeholder: 'Go to an input', title: 'Input data' },
  { id: 'knowledge', label: 'Knowledge', placeholder: 'Go to a business knowledge model or a knowledge source', title: 'Business knowledge models and knowledge sources' },
  { id: 'type', label: 'Types', placeholder: 'Go to a data type', title: 'Data types' },
  { id: 'case', label: 'Test cases', placeholder: 'Go to a test case', title: 'Test cases' },
  { id: 'file', label: 'Models', placeholder: 'Open a model, or make a new one', title: 'The other models in this workspace' },
  { id: 'assistant', label: chatName, placeholder: `Find an action of ${chatName}`, title: `The actions of ${chatName}` },
  { id: 'command', label: 'Commands', placeholder: 'Run a command', title: 'Commands and views' },
  { id: 'help', label: 'Help', placeholder: 'Open a part of the Help', title: 'The parts of the Help' },
];

export function GoTo({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [naming, setNaming] = useState(false);
  // the name of the model in the top bar opens Go to with the models
  const [group, setGroup] = useState<GoToGroup>(() => (typeof s.goTo === 'string' ? s.goTo : 'all'));
  const close = () => setState({ goTo: false });

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const m = s.model;
    if (m) {
      for (const e of m.drgElements) out.push({ key: e.id, kind: e.kind, label: e.name, hint: KIND_LABEL[e.kind], run: () => openFocus(e.id, narrow) });
      out.push({ key: 'types', kind: 'type', label: 'Data types', hint: `${m.itemDefinitions.length} ${m.itemDefinitions.length === 1 ? 'type' : 'types'}`, run: () => openTypes(narrow) });
      for (const d of m.itemDefinitions) out.push({ key: 'type:' + d.name, kind: 'type', label: d.name, hint: 'Data type', run: () => openTypes(narrow) });
      // the elements and types of imported models, by their qualified names
      for (const imp of dmnImports(m)) for (const e of importedElements(m, imp)) out.push({ key: e.id + '\u0001' + e.imported.importName, kind: e.kind, label: e.name, hint: 'Imported ' + KIND_LABEL[e.kind].toLowerCase(), run: () => openFocus(e.id, narrow) });
      for (const name of importedTypeNames(m)) out.push({ key: 'type:' + name, kind: 'type', label: name, hint: 'Imported data type', run: () => openTypes(narrow) });
      out.push({ key: 'cmd:imports', kind: 'command', label: 'Imports…', hint: s.imports.length ? `${s.imports.length} imported ${s.imports.length === 1 ? 'model' : 'models'}` : 'Import another model', run: openImports });
      s.tests.cases.forEach((c, i) => out.push({ key: 'case:' + i, kind: 'case', label: c.name, hint: s.results[i]?.pass === false ? 'Test case, fails' : 'Test case', run: () => { selectCase(i); setState({ railOpen: true }); askTile('tests'); } }));
    }
    for (const f of s.files) {
      if (f.path !== s.filePath) out.push({ key: 'file:' + f.path, kind: 'file', label: f.path, hint: 'Open model', run: () => requestOpen(f.path) });
    }
    out.push({ key: 'cmd:new', kind: 'command', label: 'New model…', hint: 'Command', run: () => setNaming(true) });
    if (hasChat()) out.push({ key: 'cmd:ask', kind: 'command', label: `Ask ${chatName}`, hint: 'Ctrl I', run: () => openAsk() });
    out.push(...paletteItems(s));
    out.push({ key: 'cmd:help', kind: 'command', label: 'Keyboard shortcuts', hint: '?', run: () => setState({ help: true }) });
    out.push({ key: 'cmd:helpview', kind: 'command', label: 'Show Help', hint: 'View', run: () => openHelp() });
    out.push({ key: 'cmd:lesson', kind: 'command', label: 'Five-minute lesson', hint: 'Try a shipping decision with a practice copy', run: () => setState({ walk: 'lesson', goTo: false }) });
    for (const sec of helpSections()) out.push({ key: 'help:' + sec.id, kind: 'command', label: 'Help: ' + sec.title, hint: sec.about, run: () => openHelp(sec.id) });
    // the parts of each section come after all sections, so that a section comes first when both match
    for (const sec of helpSections()) for (const sub of sec.subs) out.push({ key: 'help:' + sub.id, kind: 'command', label: 'Help: ' + sub.title, hint: sec.title, run: () => openHelp(sub.id) });
    if (m) {
      out.push({ key: 'cmd:save', kind: 'command', label: 'Save', hint: 'Ctrl S', run: () => { save(); } });
      if (s.asks.length && hasChat()) out.push({ key: 'cmd:answers', kind: 'command', label: `Show the answers from ${chatName}`, hint: 'Command', run: () => setState({ answerOpen: true }) });
      out.push({ key: 'cmd:run', kind: 'command', label: 'Run tests', hint: 'Command', run: () => { runNow(); toast('All test cases ran again.'); } });
      out.push({ key: 'cmd:undo', kind: 'command', label: 'Undo', hint: 'Ctrl Z', run: undo });
      out.push({ key: 'cmd:redo', kind: 'command', label: 'Redo', hint: 'Ctrl Y', run: redo });
      out.push({ key: 'cmd:layout', kind: 'command', label: 'Auto layout', hint: 'Arrange the Map', run: layoutNow });
      out.push({ key: 'cmd:map', kind: 'command', label: 'Show Map', hint: 'View', run: () => setView('map') });
      out.push({ key: 'cmd:focus', kind: 'command', label: 'Show Focus', hint: 'View', run: () => setView('focus') });
      if (!narrow) out.push({ key: 'cmd:split', kind: 'command', label: 'Show Split', hint: 'View', run: () => { setTiles(false); setView('split'); } }); // Split is a normal view: it has no tile
      out.push({ key: 'cmd:wizard', kind: 'command', label: 'Show Wizard', hint: 'View', run: () => setView('wizard') });
      if (!narrow) out.push({ key: 'cmd:tiles', kind: 'command', label: tilesOn() ? 'Layout: one view at a time' : 'Layout: tiles', hint: 'The views as tabs that you can drag, split and maximize', run: () => { setTiles(!tilesOn()); setState({ goTo: false }); } });
      out.push({ key: 'cmd:coverage', kind: 'command', label: 'Coverage: rules with no test or no source', hint: 'Which test cases reach each rule, and where each rule comes from', run: () => setState({ coverageOpen: true, goTo: false }) });
      out.push({ key: 'cmd:explore', kind: 'command', label: 'Explore a case', hint: 'Compare results, challenge tests or replay a record', run: () => setState({ exploreOpen: 'compare', goTo: false }) });
      out.push({ key: 'cmd:present', kind: 'command', label: 'Present a case', hint: 'Step through one case or a pinned comparison', run: () => setState({ walk: 'present', goTo: false }) });
      if (!narrow) out.push({ key: 'cmd:layouts', kind: 'command', label: 'Saved layouts', hint: 'Name this layout or use a saved layout', run: () => setState({ layoutsOpen: true, goTo: false }) });
      out.push({ key: 'cmd:questions', kind: 'command', label: 'Send policy questions', hint: 'Offline examples for a policy owner', run: () => setState({ policyOpen: 'ask', goTo: false }) });
      out.push({ key: 'cmd:policy-answers', kind: 'command', label: 'Read policy answers', hint: 'Review answers and propose tests', run: () => setState({ policyOpen: 'answers', goTo: false }) });
      out.push({ key: 'cmd:teach', kind: 'command', label: 'Teach a table by example', hint: 'Policy tools', run: () => setState({ policyOpen: 'teach', goTo: false }) });
      out.push({ key: 'cmd:clause', kind: 'command', label: 'Follow a revised clause', hint: 'Policy tools', run: () => setState({ policyOpen: 'clause', goTo: false }) });
      out.push({ key: 'cmd:export', kind: 'command', label: 'Export the diagram or the documentation', hint: 'Picture, formatted copy, HTML, Markdown', run: () => setState({ exportOpen: true, goTo: false }) });
      out.push({ key: 'cmd:build-wizard', kind: 'command', label: 'Build HTML file of the wizard', hint: 'Wizard', run: () => { setView('wizard'); buildWizardFile(); } });
      if (s.sidecar === null) out.push({ key: 'cmd:create-sidecar', kind: 'command', label: 'Create wizard sidecar', hint: 'Wizard', run: () => { setView('wizard'); createSidecar('form'); } });
    }
    return out;
  }, [s.model, s.importsRev, s.imports, s.tests, s.files, s.filePath, s.results, s.asks.length, s.sidecar === null, narrow, s.selectedId, s.selectedIds, s.selectedLink, s.caseIndex, s.view, s.showTypes]);

  const q = query.trim().toLowerCase();
  // the items that match the text, in all groups: the filters count them
  const matches = useMemo(() => {
    if (!q) return items;
    const words = q.split(/\s+/);
    return items.map(it => {
      const text = (it.label + ' ' + it.hint).toLowerCase();
      if (!words.every(w => text.includes(w))) return null;
      const score = it.label.toLowerCase().startsWith(q) ? 0 : it.label.toLowerCase().includes(q) ? 1 : 2;
      return { it, score };
    }).filter(Boolean).sort((a, b) => a!.score - b!.score).map(x => x!.it);
  }, [items, q]);
  // a filter is there when its group has items; "All" is always there
  const groups = useMemo(() => {
    const total = new Map<GoToGroup, number>(), found = new Map<GoToGroup, number>();
    for (const it of items) total.set(groupOf(it), (total.get(groupOf(it)) ?? 0) + 1);
    for (const it of matches) found.set(groupOf(it), (found.get(groupOf(it)) ?? 0) + 1);
    return GROUPS().filter(g => g.id === 'all' || total.get(g.id)).map(g => ({ ...g, count: g.id === 'all' ? matches.length : found.get(g.id) ?? 0 }));
  }, [items, matches]);
  const current = groups.find(g => g.id === group) ?? groups[0];
  const shown = useMemo(() => {
    const list = current.id === 'all' ? matches : matches.filter(it => groupOf(it) === current.id);
    return list.slice(0, current.id === 'all' ? 60 : 300);
  }, [matches, current.id]);
  const pickGroup = (g: GoToGroup) => { setGroup(g); setIndex(0); };
  /** Tab and Shift Tab in the box: the next or the previous filter. */
  const stepGroup = (by: number) => { const at = groups.indexOf(current); pickGroup(groups[(at + by + groups.length) % groups.length].id); };
  const newPath = useRef<HTMLInputElement | null>(null);
  const cur = Math.min(index, shown.length - 1);
  const pick = (it: Item | undefined) => { if (!it) return; if (it.key !== 'cmd:new') close(); it.run(); };

  if (naming) {
    // The input itself, not a search in `document`: in a view in a window of its own, the dialog is in another document.
    const make = () => { const v = newPath.current?.value.trim(); if (!v) return; close(); requestNew(v); };
    return (
      <div class="overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
        <div class="dialog goto" role="dialog" aria-modal="true" aria-label="New model" onKeyDown={e => { if (e.key === 'Escape') close(); }}>
        {/* Not a form: a chat host can show this page in a frame that drops the submit of a form. */}
        <div class="goto-form">
          <div class="dialog-body">
            <div class="field">
              <label for="new-path">File name of the new model, in this workspace</label>
              <input id="new-path" name="path" class="input mono" placeholder="models/my-decision.dmn" autocomplete="off" ref={el => { newPath.current = el; el?.focus(); }} onKeyDown={e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); make(); } }} />
            </div>
          </div>
          <footer class="dialog-foot"><span class="grow" /><button type="button" class="btn" onClick={close}>Cancel</button><button class="btn primary" type="button" onClick={make}>Make model</button></footer>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div class="overlay top" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div class="dialog goto" role="dialog" aria-modal="true" aria-label="Go to">
        <input class="goto-input" type="text" role="combobox" aria-expanded="true" aria-controls="goto-list" aria-activedescendant={shown[cur] ? 'goto-' + cur : undefined} aria-label="Go to"
          placeholder={current.placeholder} value={query} autocomplete="off" spellcheck={false}
          ref={el => { if (el && !(el as any)._f) { (el as any)._f = 1; el.focus(); } }}
          onInput={e => { setQuery((e.target as HTMLInputElement).value); setIndex(0); }}
          onKeyDown={e => {
            if (e.key === 'Escape') { e.preventDefault(); close(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(Math.min(cur + 1, shown.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(Math.max(cur - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); pick(shown[cur]); }
            else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); stepGroup(e.shiftKey ? -1 : 1); }
          }} />
        <div class="goto-filters" role="group" aria-label="Show">
          {groups.map(g => (
            <button key={g.id} type="button" tabIndex={-1} class="goto-filter" data-goto-filter={g.id} aria-pressed={g.id === current.id} title={g.title}
              onMouseDown={e => e.preventDefault()} onClick={() => pickGroup(g.id)}>
              {g.label}<span class="goto-count">{g.count}</span>
            </button>
          ))}
        </div>
        <span class="sr-only" aria-live="polite">{current.id === 'all' ? '' : `${current.label}: ${current.count} ${current.count === 1 ? 'item' : 'items'}`}</span>
        <ul class="goto-list" id="goto-list" role="listbox">
          {shown.map((it, i) => (
            <li key={it.key} id={'goto-' + i} data-kind={it.kind} role="option" aria-selected={i === cur} class={i === cur ? 'on' : ''} onMouseMove={() => { if (i !== cur) setIndex(i); }} onMouseDown={e => { e.preventDefault(); pick(it); }}
              ref={el => { if (el && i === cur) el.scrollIntoView({ block: 'nearest' }); }}>
              <KindGlyph kind={it.kind} /><span class="goto-label">{it.label}</span><span class="goto-hint">{it.hint}</span>
            </li>
          ))}
          {!shown.length && <li class="goto-none">{q ? <>Nothing matches “{query}”{current.id === 'all' ? '' : ` in ${current.label}`}.</> : `There are no ${current.label.toLowerCase()}.`}</li>}
        </ul>
        <div class="goto-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Tab</kbd> next filter</span><span><kbd>Esc</kbd> to close</span></div>
      </div>
    </div>
  );
}
