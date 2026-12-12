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
import { IconClose, IconDown, IconRight, IconSearch, IconUp } from './icons';

/** The views and the tiles that the help can go back to. */
const VIEW_NAME: Record<string, string> = { map: 'Map', focus: 'Focus', split: 'Split', wizard: 'Wizard', tests: 'Tests' };
/** Below this width the help shows its contents as a menu, so that a table in the text has room. */
const MENU_WIDTH = 900;
/** Every place that the help can open at: the sections and their parts. */
const sectionOf = () => new Map<string, string>(helpSections().flatMap(s => [[s.id, s.id] as [string, string], ...s.subs.map(x => [x.id, s.id] as [string, string])]));
const titleOf = () => new Map<string, string>(helpSections().flatMap(s => [[s.id, s.title] as [string, string], ...s.subs.map(x => [x.id, x.title] as [string, string])]));

interface Found { counts: Record<string, number>; total: number }
/** A match: a place in the text, or an example box whose text has the words. */
type Hit = Range | HTMLTextAreaElement;
const nodeOf = (hit: Hit): Node => (hit instanceof HTMLTextAreaElement ? hit : hit.startContainer);
const inHeading = (hit: Hit) => !(hit instanceof HTMLTextAreaElement) && !!hit.startContainer.parentElement?.closest('h2, h3, h4');
/** Headings first (a reader who knows the name of a topic finds it at once), then the order of reading. */
const byPlace = (a: Hit, b: Hit) => (inHeading(a) !== inHeading(b) ? (inHeading(a) ? -1 : 1) : nodeOf(a) === nodeOf(b) ? 0 : nodeOf(a).compareDocumentPosition(nodeOf(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
type HighlightApi = { highlights?: { set(name: string, value: unknown): void; delete(name: string): void } };
/** The marks of a search belong to a window: the help in a window of its own marks there. */
const viewOf = (el: Element | null) => (el?.ownerDocument.defaultView ?? globalThis) as unknown as { CSS?: HighlightApi; Highlight?: new (...ranges: Range[]) => unknown };
const highlightApi = (el: Element | null) => viewOf(el).CSS?.highlights;
const HighlightCtor = (el: Element | null) => viewOf(el).Highlight;

/**
 * The matches of the search inside one section: ranges in the text, and example boxes whose text has a word.
 * A search of more than one word looks for the words as one phrase first: a section with the phrase shows only
 * the phrase. Else each word is a match, and the section must have every word.
 */
function findIn(section: HTMLElement, words: string[]): { ranges: Range[]; boxes: HTMLTextAreaElement[]; all: boolean } {
  const texts: Text[] = [];
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
    acceptNode: node => (node.parentElement?.closest('svg, textarea, script, style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
  const scan = (terms: string[]) => {
    const ranges: Range[] = [];
    const boxes: HTMLTextAreaElement[] = [];
    const seen = new Set<string>();
    for (const node of texts) {
      const text = (node.nodeValue ?? '').toLowerCase();
      for (const term of terms) {
        for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length)) {
          const range = section.ownerDocument.createRange();
          range.setStart(node, at); range.setEnd(node, at + term.length);
          ranges.push(range);
          seen.add(term);
        }
      }
    }
    for (const box of section.querySelectorAll('textarea')) {
      const text = box.value.toLowerCase();
      const hit = terms.filter(w => text.includes(w));
      if (hit.length) { boxes.push(box); for (const w of hit) seen.add(w); }
    }
    return { ranges, boxes, all: terms.every(w => seen.has(w)) };
  };
  if (words.length > 1) { const phrase = scan([words.join(' ')]); if (phrase.all) return phrase; }
  return scan(words);
}

export function HelpView({ narrow: narrowPanel }: { narrow: boolean }) {
  const s = useStore();
  const place = useHelpPlace();
  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  /** The match that is shown now. -1: none yet. */
  const matchAt = useRef(-1);
  const [shownMatch, setShownMatch] = useState(-1);
  /** Goes up when an example box changed while a search is on: the matches are found again. */
  const [recheck, setRecheck] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  // the width of the help itself (a tile can be narrow in a wide window): the contents become a menu sooner
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = root.current!;
    const ro = new ResizeObserver(() => { if (el.clientWidth > 0) setWidth(el.clientWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = narrowPanel || (width > 0 && width < MENU_WIDTH);
  const [here, setHere] = useState<{ section: string; sub: string | null }>({ section: sectionOf().get(place.section) ?? 'introduction', sub: null });
  const marks = useRef<{ ranges: Range[]; boxes: HTMLTextAreaElement[]; hits: Hit[] }>({ ranges: [], boxes: [], hits: [] });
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
  const doc = useMemo(() => helpSections().map((sec, i, all) => (
    <section class="hp-section" id={`help-${sec.id}`} data-help-section={sec.id} key={sec.id} aria-labelledby={`help-title-${sec.id}`}>
      <h2 id={`help-title-${sec.id}`} tabIndex={-1}><span class="hp-num" aria-hidden="true">{i + 1}</span>{sec.title}</h2>
      {sec.body()}
      {all[i + 1] && <p class="hp-next" data-help-next><span>Next:</span> <a href={`#help-${all[i + 1].id}`} data-help-go={all[i + 1].id}>{i + 2}. {all[i + 1].title}</a></p>}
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

  // a wide table or a long line of code scrolls sideways: the keyboard can reach it and scroll it too
  useEffect(() => {
    for (const el of scroller.current!.querySelectorAll<HTMLElement>('.hp-table-scroll, .hp-code')) {
      el.tabIndex = 0;
      if (!el.hasAttribute('aria-label')) { el.setAttribute('role', 'region'); el.setAttribute('aria-label', el.matches('.hp-code') ? 'Example text. It can scroll sideways.' : 'Table. It can scroll sideways.'); }
    }
  }, [doc]);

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
  const lastWords = useRef('');
  useEffect(() => {
    const box = scroller.current!;
    const api = highlightApi(box), Highlight = HighlightCtor(box);
    // a new search starts at the top; a check after an edit of an example keeps the place and the match
    const again = lastWords.current === words.join(' ');
    lastWords.current = words.join(' ');
    for (const b of marks.current.boxes) b.classList.remove('hp-hit', 'hp-hit-current');
    const sections = [...box.querySelectorAll<HTMLElement>('[data-help-section]')];
    if (!words.length) {
      for (const el of sections) el.hidden = false;
      api?.delete('hp-search'); api?.delete('hp-search-current');
      marks.current = { ranges: [], boxes: [], hits: [] };
      setFound(null);
      matchAt.current = -1; setShownMatch(-1);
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
    const hits: Hit[] = [...ranges, ...boxes].sort(byPlace);
    marks.current = { ranges, boxes, hits };
    setFound({ counts, total: hits.length });
    if (again && matchAt.current >= 0 && hits.length) { const at = Math.min(matchAt.current, hits.length - 1); markMatch(at); }
    else { matchAt.current = -1; setShownMatch(-1); if (!again) box.scrollTop = 0; }
    return () => { api?.delete('hp-search'); api?.delete('hp-search-current'); };
  }, [words.join(' '), recheck]);

  /** Marks match number `at` as the current one, and says so in the count. It does not scroll. */
  const markMatch = (at: number) => {
    const { hits, boxes } = marks.current, box = scroller.current;
    if (!box || !hits[at]) return;
    matchAt.current = at; setShownMatch(at);
    const api = highlightApi(box), Highlight = HighlightCtor(box);
    for (const b of boxes) b.classList.remove('hp-hit-current');
    const hit = hits[at];
    if (hit instanceof HTMLTextAreaElement) { hit.classList.add('hp-hit-current'); api?.delete('hp-search-current'); }
    else if (api && Highlight) api.set('hp-search-current', new Highlight(hit));
  };
  /** Show match number `i`: headings first, then the text and the example boxes in the order of reading. */
  const showMatch = (i: number) => {
    const { hits } = marks.current, box = scroller.current;
    const total = hits.length;
    if (!total || !box) return;
    const at = ((i % total) + total) % total;
    markMatch(at);
    const hit = hits[at];
    const rect = hit.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    if (rect.top < view.top + 60 || rect.bottom > view.bottom - 40) { jumping.current = 0; box.scrollTop += rect.top - view.top - view.height / 3; }
  };
  const nextMatch = (back: boolean) => showMatch(matchAt.current < 0 ? (back ? -1 : 0) : matchAt.current + (back ? -1 : 1));

  // "/" goes to the search box; Esc outside a box goes back; a link inside the text goes to its section
  const onKeyDown = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement).closest('input, textarea, select');
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); searchBox.current?.focus(); searchBox.current?.select(); }
    else if (e.key === 'Escape' && !typing && !e.defaultPrevented) {
      e.preventDefault(); e.stopPropagation();
      // an open contents menu closes first
      if (tocOpen) { setTocOpen(false); menuButton.current?.focus(); } else leaveHelp();
    }
  };
  const onDocClick = (e: MouseEvent) => {
    // Reset of an example changes its text: the matches of a search are found again
    if (query && (e.target as HTMLElement).closest('.hp-ex-reset')) setTimeout(() => setRecheck(n => n + 1), 0);
    const link = (e.target as HTMLElement).closest<HTMLElement>('[data-help-go]');
    if (!link) return;
    e.preventDefault();
    goTo(link.dataset.helpGo!);
  };
  // an example box that the reader changed: when the reader leaves it, the matches of a search are found again
  const onDocFocusOut = (e: FocusEvent) => { if (query && (e.target as HTMLElement).matches('textarea')) setRecheck(n => n + 1); };

  /** Print the help alone, also from a tile: a copy of the text goes to the top of the page while it prints. */
  const print = (e: MouseEvent) => {
    const doc = (e.currentTarget as HTMLElement).ownerDocument;
    const win = doc.defaultView ?? window;
    const article = scroller.current?.querySelector('.hp-doc');
    if (!article) return;
    const copy = doc.createElement('div');
    copy.className = 'hp hp-print-copy';
    const scroll = doc.createElement('div');
    scroll.className = 'hp-scroll';
    scroll.appendChild(article.cloneNode(true));
    copy.appendChild(scroll);
    // every part shows on paper, also a part that the search hides
    for (const el of copy.querySelectorAll<HTMLElement>('[hidden]')) el.hidden = false;
    for (const el of copy.querySelectorAll<HTMLElement>('.hp-nothing')) el.remove();
    doc.body.appendChild(copy);
    doc.documentElement.classList.add('hp-printing');
    const title = doc.title;
    doc.title = 'DMN Workbench Help';
    const done = () => { copy.remove(); doc.documentElement.classList.remove('hp-printing'); doc.title = title; win.removeEventListener('afterprint', done); };
    win.addEventListener('afterprint', done);
    try { win.print(); } catch { /* printing can be blocked in a frame */ }
    // print() waits for the dialog in most browsers; where it does not, afterprint comes later
    setTimeout(() => { if (!doc.documentElement.classList.contains('hp-printing')) return; if (!win.matchMedia('print').matches) done(); }, 1000);
  };

  const hasModel = !!s.model;
  const from = place.cameFrom ?? 'split';
  // a narrow window has no Split: Back shows Focus there
  const back = hasModel ? `Back to ${VIEW_NAME[from === 'split' && narrowPanel ? 'focus' : from] ?? 'the model'}` : 'Close the help';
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
    <section ref={root} class={`hp${narrow ? ' narrow' : ''}`} aria-label="Help" onKeyDown={onKeyDown}>
      <header class="hp-bar">
        <h1>Help</h1>
        <div class={`hp-search${found && !found.total ? ' none' : ''}`} role="search">
          <IconSearch />
          <input ref={searchBox} type="text" class="hp-search-input" aria-label="Search the help" placeholder={narrow ? 'Search' : 'Search the help'} value={query} spellcheck={false} autocomplete="off"
            onInput={e => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); nextMatch(e.shiftKey); }
              else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (query) setQuery(''); else leaveHelp(); }
            }} />
          {found && <span class="hp-search-count" role="status" aria-live="polite" data-search-count>{!found.total ? 'No match' : shownMatch >= 0 ? `${shownMatch + 1} of ${found.total}` : narrow ? `${found.total} ${found.total === 1 ? 'match' : 'matches'}` : `${found.total} ${found.total === 1 ? 'match' : 'matches'} in ${shownSections.length} ${shownSections.length === 1 ? 'section' : 'sections'}`}</span>}
          {found && found.total > 0 && <>
            <button type="button" class="hp-search-step" data-search-prev aria-label="The match before" title="The match before (Shift Enter)" onClick={() => nextMatch(true)}><IconUp /></button>
            <button type="button" class="hp-search-step" data-search-next aria-label="The next match" title="The next match (Enter)" onClick={() => nextMatch(false)}><IconDown /></button>
          </>}
          {query && <button type="button" class="hp-search-clear" aria-label="Empty the search box" title="Empty the search box (Esc)" onClick={() => { setQuery(''); searchBox.current?.focus(); }}><IconClose /></button>}
        </div>
        <span class="grow" />
        <button type="button" class="btn ghost sm hp-print" data-help-print title="Print the help, or save it as a PDF file" onClick={print}>Print</button>
        <button type="button" class="btn sm hp-back" data-help-back onClick={leaveHelp} title={hasModel ? 'Leave the help' : 'Go to the start page'}>{back}</button>
      </header>
      {narrow && (
        <div class="hp-menu">
          <button ref={menuButton} type="button" class="hp-menu-btn" aria-expanded={tocOpen} aria-controls="hp-menu-list" onClick={() => setTocOpen(!tocOpen)}>
            {tocOpen ? <IconDown /> : <IconRight />}<span class="cap">Contents</span><span class="hp-menu-here">{titleOf().get(here.section)}{here.sub ? ` · ${titleOf().get(here.sub)}` : ''}</span>
          </button>
          {tocOpen && <nav class="hp-menu-list" id="hp-menu-list" aria-label="Contents" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTocOpen(false); menuButton.current?.focus(); } }}>{toc}</nav>}
        </div>
      )}
      <div class="hp-body">
        {!narrow && <nav class="hp-toc" aria-label="Contents"><span class="cap">Contents</span>{toc}</nav>}
        <div class="hp-scroll" ref={scroller} tabIndex={-1}>
          <article class="hp-doc" onClick={onDocClick} onFocusOut={onDocFocusOut}>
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
