/**
 * The Help view: a reading page with a contents list, a search box and live FEEL examples.
 * The text is in `../help/sections.tsx`. Other views open it at a section with `openHelp(id)`.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import '../help/help.css';
import { useStore } from '../store';
import { assistantKind } from '../assistant';
import { helpSections } from '../help/sections';
import { leaveHelp, rememberSection, useHelpPlace } from '../help/nav';
import { IconClose, IconDown, IconRight, IconSearch } from './icons';

const VIEW_NAME: Record<string, string> = { map: 'Map', focus: 'Focus', split: 'Split', wizard: 'Wizard' };
/** Every place that the help can open at: the sections and their parts. */
const sectionOf = () => new Map<string, string>(helpSections().flatMap(s => [[s.id, s.id] as [string, string], ...s.subs.map(x => [x.id, s.id] as [string, string])]));
const titleOf = () => new Map<string, string>(helpSections().flatMap(s => [[s.id, s.title] as [string, string], ...s.subs.map(x => [x.id, x.title] as [string, string])]));

interface Found { counts: Record<string, number>; total: number }
type HighlightApi = { highlights?: { set(name: string, value: unknown): void; delete(name: string): void } };
/** The marks of a search belong to a window: the help in a window of its own marks there. */
const viewOf = (el: Element | null) => (el?.ownerDocument.defaultView ?? globalThis) as unknown as { CSS?: HighlightApi; Highlight?: new (...ranges: Range[]) => unknown };
const highlightApi = (el: Element | null) => viewOf(el).CSS?.highlights;
const HighlightCtor = (el: Element | null) => viewOf(el).Highlight;

/** The matches of the search words inside one section: ranges in the text, and example boxes whose text has a word. */
function findIn(section: HTMLElement, words: string[]): { ranges: Range[]; boxes: HTMLTextAreaElement[]; all: boolean } {
  const ranges: Range[] = [];
  const boxes: HTMLTextAreaElement[] = [];
  const seen = new Set<string>();
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
    acceptNode: node => (node.parentElement?.closest('svg, textarea, script, style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.nodeValue ?? '').toLowerCase();
    for (const word of words) {
      for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
        const range = section.ownerDocument.createRange();
        range.setStart(node, at); range.setEnd(node, at + word.length);
        ranges.push(range);
        seen.add(word);
      }
    }
  }
  for (const box of section.querySelectorAll('textarea')) {
    const text = box.value.toLowerCase();
    const hit = words.filter(w => text.includes(w));
    if (hit.length) { boxes.push(box); for (const w of hit) seen.add(w); }
  }
  return { ranges, boxes, all: words.every(w => seen.has(w)) };
}

export function HelpView({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const place = useHelpPlace();
  const scroller = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  /** The match that is shown now. -1: none yet. */
  const matchAt = useRef(-1);
  const [tocOpen, setTocOpen] = useState(false);
  const [here, setHere] = useState<{ section: string; sub: string | null }>({ section: sectionOf().get(place.section) ?? 'introduction', sub: null });
  const marks = useRef<{ ranges: Range[]; boxes: HTMLTextAreaElement[] }>({ ranges: [], boxes: [] });
  const jumping = useRef(0);
  /** The place of the page while it shows. A tab that is behind another tab has no place of its own. */
  const lastTop = useRef(0);
  const hereRef = useRef(here);
  hereRef.current = here;

  const anchor = (id: string) => scroller.current?.querySelector<HTMLElement>(`#help-${CSS.escape(id)}`) ?? null;
  const scrollTo = (id: string, focus: boolean) => {
    const el = anchor(id), box = scroller.current;
    if (!el || !box) return;
    jumping.current = Date.now();
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
    const section = sectionOf().get(id) ?? id;
    setHere({ section, sub: section === id ? null : id });
    if (focus) (el.matches('h3') ? el : el.querySelector<HTMLElement>('h2') ?? el).focus({ preventScroll: true });
  };
  const goTo = (id: string) => {
    if (!sectionOf().has(id)) return;
    setTocOpen(false);
    rememberSection(id);
    // a section that the search hides must show first
    if (query && anchor(sectionOf().get(id)!)?.hidden) { setQuery(''); setTimeout(() => scrollTo(id, true), 0); } else scrollTo(id, true);
  };

  // the text of the help is made once: a change of the search or of the place does not draw it again
  const doc = useMemo(() => helpSections().map((sec, i) => (
    <section class="hp-section" id={`help-${sec.id}`} data-help-section={sec.id} key={sec.id} aria-labelledby={`help-title-${sec.id}`}>
      <h2 id={`help-title-${sec.id}`} tabIndex={-1}><span class="hp-num" aria-hidden="true">{i + 1}</span>{sec.title}</h2>
      {sec.body()}
    </section>
  )), [assistantKind()]);

  // open at the section that was asked for (a help link in another view, Go to), or at the place of the last visit
  useLayoutEffect(() => {
    const id = sectionOf().has(place.section) ? place.section : 'introduction';
    if (query) setQuery('');
    // wait one frame: the text must have its size before the place is right
    const frame = requestAnimationFrame(() => scrollTo(id, place.jump > 0));
    return () => cancelAnimationFrame(frame);
  }, [place.jump]);

  // follow the reading place: the last heading above the top of the page
  useEffect(() => {
    const box = scroller.current!;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (Date.now() - jumping.current < 250) return;
      const top = box.getBoundingClientRect().top + 96;
      let section = '', sub: string | null = null;
      for (const el of box.querySelectorAll<HTMLElement>('[data-help-section]:not([hidden]), [data-help-section]:not([hidden]) [data-help-anchor]')) {
        if (el.getBoundingClientRect().top > top) break;
        if (el.dataset.helpSection) { section = el.dataset.helpSection; sub = null; } else sub = el.dataset.helpAnchor ?? null;
      }
      if (!section) section = box.querySelector<HTMLElement>('[data-help-section]:not([hidden])')?.dataset.helpSection ?? 'introduction';
      setHere(h => (h.section === section && h.sub === sub ? h : { section, sub }));
      rememberSection(sub ?? section);
    };
    const onScroll = () => { if (box.clientWidth > 0) lastTop.current = box.scrollTop; if (!frame) frame = requestAnimationFrame(read); };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => { box.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);

  // when the panel gets another width, the text flows again: keep the part that the reader is at
  useEffect(() => {
    const box = scroller.current!;
    let width = box.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(box.clientWidth - width) < 2) return;
      const back = width === 0;
      width = box.clientWidth;
      if (width === 0) return;
      // the tab was behind another tab: the page forgot its place, so put it back
      if (back && box.scrollTop === 0 && lastTop.current > 0) { jumping.current = Date.now(); box.scrollTop = lastTop.current; return; }
      const h = hereRef.current;
      if (box.scrollTop > 0) scrollTo(h.sub ?? h.section, false);
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  // search: hide the sections without a match, mark the matches
  const words = useMemo(() => [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))], [query]);
  useEffect(() => {
    const box = scroller.current!;
    const api = highlightApi(box), Highlight = HighlightCtor(box);
    for (const b of marks.current.boxes) b.classList.remove('hp-hit', 'hp-hit-current');
    const sections = [...box.querySelectorAll<HTMLElement>('[data-help-section]')];
    if (!words.length) {
      for (const el of sections) el.hidden = false;
      api?.delete('hp-search'); api?.delete('hp-search-current');
      marks.current = { ranges: [], boxes: [] };
      setFound(null);
      return;
    }
    const counts: Record<string, number> = {};
    const ranges: Range[] = [], boxes: HTMLTextAreaElement[] = [];
    for (const el of sections) {
      const f = findIn(el, words);
      el.hidden = !f.all;
      if (!f.all) continue;
      counts[el.dataset.helpSection!] = f.ranges.length + f.boxes.length;
      ranges.push(...f.ranges); boxes.push(...f.boxes);
    }
    for (const b of boxes) b.classList.add('hp-hit');
    if (api && Highlight) { if (ranges.length) api.set('hp-search', new Highlight(...ranges)); else api.delete('hp-search'); api.delete('hp-search-current'); }
    marks.current = { ranges, boxes };
    setFound({ counts, total: ranges.length + boxes.length });
    matchAt.current = -1;
    box.scrollTop = 0;
    return () => { api?.delete('hp-search'); api?.delete('hp-search-current'); };
  }, [words.join(' ')]);

  /** Show match number `i` (text matches first, then example boxes). */
  const showMatch = (i: number) => {
    const { ranges, boxes } = marks.current, box = scroller.current;
    const total = ranges.length + boxes.length;
    if (!total || !box) return;
    const at = ((i % total) + total) % total;
    matchAt.current = at;
    const api = highlightApi(box), Highlight = HighlightCtor(box);
    for (const b of boxes) b.classList.remove('hp-hit-current');
    let rect: DOMRect;
    if (at < ranges.length) { rect = ranges[at].getBoundingClientRect(); if (api && Highlight) api.set('hp-search-current', new Highlight(ranges[at])); }
    else { const b = boxes[at - ranges.length]; b.classList.add('hp-hit-current'); rect = b.getBoundingClientRect(); api?.delete('hp-search-current'); }
    const view = box.getBoundingClientRect();
    if (rect.top < view.top + 60 || rect.bottom > view.bottom - 40) { jumping.current = 0; box.scrollTop += rect.top - view.top - view.height / 3; }
  };

  // "/" goes to the search box; a link inside the text goes to its section
  const onKeyDown = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement).closest('input, textarea, select');
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); searchBox.current?.focus(); searchBox.current?.select(); }
  };
  const onDocClick = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest<HTMLElement>('[data-help-go]');
    if (!link) return;
    e.preventDefault();
    goTo(link.dataset.helpGo!);
  };

  const hasModel = !!s.model;
  const back = hasModel ? `Back to ${VIEW_NAME[place.cameFrom ?? 'split'] ?? 'the model'}` : 'Close the help';
  const shownSections = helpSections().filter(sec => !found || found.counts[sec.id] !== undefined);
  const toc = (
    <ol class="hp-toc-list">
      {helpSections().map((sec, i) => {
        const on = here.section === sec.id;
        const count = found?.counts[sec.id];
        if (found && count === undefined) return null;
        return (
          <li key={sec.id} class={on ? 'on' : ''}>
            <button type="button" class="hp-toc-item" data-toc={sec.id} aria-current={on ? 'true' : undefined} onClick={() => goTo(sec.id)}>
              <span class="hp-toc-num" aria-hidden="true">{i + 1}</span><span class="hp-toc-title">{sec.title}</span>
              {count !== undefined && <span class="hp-toc-count" aria-label={`${count} ${count === 1 ? 'match' : 'matches'}`}>{count}</span>}
            </button>
            {on && sec.subs.length > 0 && (
              <ol class="hp-toc-subs">
                {sec.subs.map(sub => <li key={sub.id}><button type="button" class={`hp-toc-sub${here.sub === sub.id ? ' on' : ''}`} data-toc={sub.id} aria-current={here.sub === sub.id ? 'location' : undefined} onClick={() => goTo(sub.id)}>{sub.title}</button></li>)}
              </ol>
            )}
          </li>
        );
      })}
    </ol>
  );

  return (
    <section class={`hp${narrow ? ' narrow' : ''}`} aria-label="Help" onKeyDown={onKeyDown}>
      <header class="hp-bar">
        <h1>Help</h1>
        <div class={`hp-search${found && !found.total ? ' none' : ''}`} role="search">
          <IconSearch />
          <input ref={searchBox} type="text" class="hp-search-input" aria-label="Search the help" placeholder={narrow ? 'Search' : 'Search the help'} value={query} spellcheck={false} autocomplete="off"
            onInput={e => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); showMatch(matchAt.current < 0 ? (e.shiftKey ? -1 : 0) : matchAt.current + (e.shiftKey ? -1 : 1)); }
              else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (query) setQuery(''); else leaveHelp(); }
            }} />
          {found && <span class="hp-search-count" role="status" aria-live="polite" data-search-count>{found.total ? `${found.total} ${found.total === 1 ? 'match' : 'matches'} in ${shownSections.length} ${shownSections.length === 1 ? 'section' : 'sections'}` : 'No match'}</span>}
          {query && <button type="button" class="hp-search-clear" aria-label="Empty the search box" title="Empty the search box (Esc)" onClick={() => { setQuery(''); searchBox.current?.focus(); }}><IconClose /></button>}
        </div>
        <span class="grow" />
        <button type="button" class="btn ghost sm hp-print" title="Print the help, or save it as a PDF file" onClick={e => { try { ((e.currentTarget as HTMLElement).ownerDocument.defaultView ?? window).print(); } catch { /* printing can be blocked in a frame */ } }}>Print</button>
        <button type="button" class="btn sm hp-back" data-help-back onClick={leaveHelp} title={hasModel ? 'Leave the help' : 'Go to the start page'}>{back}</button>
      </header>
      {narrow && (
        <div class="hp-menu">
          <button type="button" class="hp-menu-btn" aria-expanded={tocOpen} aria-controls="hp-menu-list" onClick={() => setTocOpen(!tocOpen)}>
            {tocOpen ? <IconDown /> : <IconRight />}<span class="cap">Contents</span><span class="hp-menu-here">{titleOf().get(here.section)}{here.sub ? ` · ${titleOf().get(here.sub)}` : ''}</span>
          </button>
          {tocOpen && <nav class="hp-menu-list" id="hp-menu-list" aria-label="Contents" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setTocOpen(false); } }}>{toc}</nav>}
        </div>
      )}
      <div class="hp-body">
        {!narrow && <nav class="hp-toc" aria-label="Contents"><span class="cap">Contents</span>{toc}</nav>}
        <div class="hp-scroll" ref={scroller} tabIndex={-1}>
          <article class="hp-doc" onClick={onDocClick}>
            {doc}
            {found && !shownSections.length && (
              <div class="hp-nothing" role="status">
                <h2>Nothing matches “{query}”</h2>
                <p>The search looks for every word that you type. Try one word, or a shorter word.</p>
                <button type="button" class="btn" onClick={() => setQuery('')}>Show the whole help</button>
              </div>
            )}
            <footer class="hp-foot">DMN Workbench. The examples on this page are computed by the decision engine of this workbench{s.engine === 'stub' ? ' (the stub engine is in use: the results are rough)' : ''}.</footer>
          </article>
        </div>
      </div>
    </section>
  );
}
