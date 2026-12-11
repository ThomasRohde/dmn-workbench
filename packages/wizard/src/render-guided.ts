/**
 * The page of a guided wizard: one question at a time, the route outline and the result.
 * Vanilla DOM. All state lives in the GuidedWizard; this file only draws it.
 */
import { append, disclosure, h, icon, selectionOf, setSelection, uid } from './dom';
import { choiceIconNode, logoNode, textBlockNode, type ImageLookup } from './blocks';
import { exportParts } from './export-ui';
import { fillWords, formatDate, formatNumber, numberInputText, readNumberText, sentenceList } from './format';
import { pageTexts } from './glossary';
import { narrowButton, routeButton } from './layout';
import { watchWidth } from './width';
import { addsItem, routeOutline, type OutlineGroup, type OutlineLine, type OutlinePart, type OutlineState, type RouteOutline } from './outline';
import { guidedRecord, recordFileName } from './record';
import { guidedRecordRows } from './record-table';
import { checkTypedValue, isTypedAnswer, type GuidedWizard, type Option, type TypedProblem } from './runtime';
import { guidedSubmitContent, newSubmitMemory, submitSettingOf } from './submit';
import { buttonsOf, layoutOf } from './theme';
import { tip, tipWords } from './tip';
import { MAX_TEXT_ANSWER, contractOf, labelsOf, presentationOf, type ChoiceDisplay, type EngineApi, type EngineModel, type GateState, type WizardMeta } from './types';
import { answerTrail, designViews, gateStateLabel, questionView, resultView, type DesignView, type QuestionView, type TypedBox } from './view';

const STATE_ICON: Record<GateState, string> = { met: 'check', mitigated: 'wrench', failed: 'cross', unknown: 'question', waiting: 'clock', skipped: 'dash' };
const MARK_ICON: Partial<Record<OutlineState, string>> = { done: 'check', skipped: 'dash' };
/** A column of the route board shows this many answers, then "2 more". */
const BOARD_LINES = 4;

export interface GuidedPageOptions {
  meta: WizardMeta;
  now: () => Date;
  /** The engine and the parsed model, for the types and the versions in the Submit message. */
  engine?: EngineApi;
  model?: EngineModel;
  /** The picture files of the sidecar (logo, pictures, file icons). */
  images?: ImageLookup;
}

/** Draws the wizard into `root` and keeps it up to date. Returns a function that stops it. */
export function renderGuided(root: HTMLElement, wizard: GuidedWizard, options: GuidedPageOptions): () => void {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  /** The texts of `presentation`, with the built-in words for those that the sidecar does not give. */
  const P = presentationOf(s);
  const basic = contractOf(s) === 'basic';
  const submitSetting = submitSettingOf(s);
  const submitMemory = newSubmitMemory();
  const words = tipWords(L);
  /** Help texts: Markdown, with the terms of the glossary marked once on each page. */
  const T = pageTexts(s, L);
  // navigation.style: board (default), band, outline or none. The board is the band in a wizard less than 1080 px wide.
  const style = s.navigation?.style ?? 'board';
  const progress = s.navigation?.progress ?? 'parts';
  // look.layout: card (the route at the side), focus (the route behind a button) or document (the route is the page)
  const layout = layoutOf(s.look);
  // The help panel is for the card layout. In the other layouts the help is in the page, as with `inline`.
  const helpPlace = layout !== 'card' && s.look?.help === 'panel' ? 'inline' : s.look?.help ?? 'inline';
  // The help panel needs a wide wizard: 1280 px with the outline at the left, else 1080 px (the width class l).
  // In a narrower one the help is in the page, as with `inline`.
  const railed = style === 'outline' && layout === 'card';
  const place = () => (helpPlace === 'panel' && (railed ? width.outer() < 1280 : width.cls !== 'l') ? 'inline' : helpPlace);
  /** The place of the help on the page that is drawn: a new width that changes it draws the page again. */
  let drawnPlace = '';
  // What the user opened or closed stays that way between pages.
  const open = { help: false, route: window.matchMedia?.('(min-width: 960px)').matches ?? true };
  const openParts = new Map<string, boolean>();
  const openGroups = new Map<string, boolean>();
  let notice: string | null = null;
  /** A changed answer that would remove later answers: it waits for the user to say yes (only with a hub). */
  let removal: { answer: unknown; count: number; items: string[] } | null = null;
  /** The hub: a part of the outline with `repeat.display: hub`. With it, the page warns before a changed answer removes later answers. */
  const hubPartDef = s.navigation?.parts?.find((p) => p.repeat?.display === 'hub') ?? null;
  let first = true;
  /** The route board shows all answers of each part ("2 more" was clicked), until "Show less". */
  let boardAll = false;
  /** The part of the band whose answers show as chips, when the user picked one; else the part of the question. */
  let bandPart: string | null = null;
  /** Boxes that the user ticked, or a list box choice, not confirmed yet: they stay when the page is drawn again for a new width. */
  let pending: { key: string; ids: string[] } | null = null;

  const act = (fn: () => { ok: boolean; problem?: string } | boolean | void) => {
    notice = null;
    pending = null;
    removal = null;
    bandPart = null;
    const out = fn();
    if (out && typeof out === 'object' && !out.ok) {
      notice = out.problem ?? L.rejected;
      draw();
    }
  };

  const draw = () => {
    T.reset();
    drawnPlace = place();
    const outline = wizard.fatal ? null : routeOutline(wizard);
    const card = !outline ? fatalPage() : wizard.atResult ? resultPage() : questionPage(outline);
    // document: the parts of the route are the page, and the question is in its part
    // conversation: the answers so far are a log, as in a chat, and the question comes after them
    const page = outline && layout === 'document' ? documentPage(outline, card) : outline && layout === 'conversation' ? conversationPage(card) : card;
    // a narrow wizard (less than 480 px): one button above the card, with the part and the number of answers.
    // It opens the route from the bottom.
    const narrow = !!outline && style !== 'none' && layout === 'card' && width.cls === 'xs';
    const rail = outline && style === 'outline' && layout === 'card' && !narrow ? routeRail(outline) : null;
    // board and band: the route across the width, above the question. The board needs 1080 px; below it is the band.
    const across = outline && layout === 'card' && !narrow && (style === 'board' || style === 'band') ? (style === 'board' && width.cls === 'l' ? routeBoard(outline) : routeBand(outline)) : null;
    const nav = narrow && outline ? narrowNav(outline) : across;
    const panel = page.classList.contains('wz-with-panel');
    root.replaceChildren(header(outline), h('div', { class: `wz-body${rail ? '' : ' wz-body-single'}${across ? ' wz-body-board' : ''}${panel ? ' wz-wide' : ''}` }, rail, h('main', { class: 'wz-main' }, nav, page)));
    // the parts band in a narrow wizard scrolls sideways: the part with the chips is in view
    const strip = root.querySelector<HTMLElement>('.wz-band.is-strip .wz-band-parts');
    const focusPart = strip?.querySelector<HTMLElement>('.is-focus');
    if (strip && focusPart) strip.scrollLeft = Math.max(0, strip.scrollLeft + focusPart.getBoundingClientRect().left - strip.getBoundingClientRect().left - 16);
    if (!first) root.querySelector<HTMLElement>(notice || removal ? '.wz-alert' : '.wz-title')?.focus({ preventScroll: false });
    first = false;
  };

  /**
   * Gives an answer. With a hub, a changed answer that removes later answers first asks the user (rule 4 of the
   * replay: a changed answer discards the later answers). The warning names the designs that go too.
   */
  const answerWith = (answer: unknown) => {
    const count = hubPartDef ? wizard.removes(answer) : 0;
    if (!count) return act(() => wizard.answer(answer));
    const trail = answerTrail(wizard);
    const at = wizard.cursor;
    // the designs that the later answers added: they go with them
    const added = new Map<string, string>();
    for (const t of trail) if (t.index > at && t.candidateId && !trail.some((x) => x.index <= at && x.candidateId === t.candidateId)) added.set(t.candidateId, t.designLabel ?? t.candidateId);
    notice = null;
    removal = { answer, count, items: [...added.values()] };
    draw();
  };

  /**
   * The user changes the answer while the warning is on the page: the warning was for the answer before, so it
   * goes. The next Next or Confirm checks the new answer.
   */
  const dropRemoval = () => {
    if (!removal) return;
    removal = null;
    root.querySelector('.wz-removal')?.remove();
  };

  /** The warning before a changed answer removes later answers, with its two buttons. */
  const removalWarning = (r: { answer: unknown; count: number; items: string[] }) =>
    h(
      'div',
      { class: 'wz-alert wz-removal', role: 'alert', tabindex: '-1', 'data-removes': String(r.count) },
      h('p', null, r.count === 1 ? L.removesOne : fillWords(L.removesMany, { count: r.count }), r.items.length ? ` ${fillWords(L.removesItems, { items: sentenceList(r.items, L.and) })}` : ''),
      h(
        'div',
        { class: 'wz-removal-actions' },
        h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'remove-later', onClick: () => act(() => wizard.answer(r.answer)) }, L.removeGoOn),
        h('button', { type: 'button', class: 'wz-btn', 'data-action': 'keep-later', onClick: () => { removal = null; draw(); } }, L.removeKeep),
      ),
    );

  // ---------------------------------------------------------------- header

  const header = (outline: RouteOutline | null) =>
    h(
      'header',
      { class: 'wz-top' },
      h('div', { class: 'wz-top-text' }, logoNode(s.look, options.images), h('h1', { class: 'wz-app-title' }, P.title), P.disclaimer ? h('p', { class: 'wz-disclaimer' }, icon('info'), h('span', null, P.disclaimer)) : null),
      h(
        'div',
        { class: 'wz-top-tools' },
        // focus: the route is behind a button
        outline && layout === 'focus' && style !== 'none' ? routeButton({ label: routeTitle(), count: answerCount(outline), close: L.close, content: () => routeTree(outline) }) : null,
        wizard.cursor > 0 && h('button', { type: 'button', class: 'wz-btn wz-btn-ghost wz-restart', 'data-action': 'restart', onClick: () => act(() => wizard.restart()) }, icon('restart'), L.restart),
      ),
    );

  const footer = (...right: (Node | null | false)[]) =>
    h(
      'div',
      { class: 'wz-actions' },
      wizard.canGoBack ? h('button', { type: 'button', class: 'wz-btn', 'data-action': 'back', onClick: () => act(() => wizard.back()) }, icon('back'), P.back) : h('span'),
      h('div', { class: 'wz-actions-right' }, right),
    );

  // ---------------------------------------------------------------- question page

  const questionPage = (outline: RouteOutline) => {
    const step = wizard.current!;
    const v = questionView(s, step, wizard.previousAnswer);
    // The design and the check, when the title does not already name them.
    const about = [!v.names.design && v.designLabel && [L.design, v.designLabel], !v.names.check && v.gateLabel && [L.check, v.gateLabel]].filter(Boolean) as [string, string][];
    // The part of the route, and the design when the question is about one: "Designs · File export (c1)".
    // Or the number of answers so far, or what the model expects, or nothing (navigation.progress).
    const n = wizard.cursor;
    // a question that adds a design, in the part with `repeat.display: hub`: the hub
    const hub = hubOf(v, outline);
    const left = progress === 'model' ? step.result.progress?.remaining ?? null : null;
    const kicker =
      progress === 'none' ? ''
      : progress === 'answers' ? (n === 0 ? L.firstQuestion : n === 1 ? L.oneAnswerSoFar : fillWords(L.answersSoFar, { count: n }))
      : left !== null ? (left <= 1 ? L.lastQuestion : fillWords(L.questionsLeft, { count: left }))
      : [outline.here?.part ?? v.stage, v.designLabel].filter(Boolean).join(' · ');
    const where = place();
    const sourceLine = v.source ? `${P.sourceLabel}: ${v.source}` : undefined;
    // look.help: tips puts "Why we ask" and its source into the "?" tip of the title.
    const titleTip = where === 'tips' && v.why ? [v.tip, `**${P.whyTitle}**`, v.why.matters, v.why.strategy].filter(Boolean).join('\n\n') : v.tip;
    const head = [
      wizard.cursor === 0 && P.intro && T.block('p', { class: 'wz-intro' }, P.intro),
      kicker ? h('p', { class: 'wz-kicker', 'data-progress': progress }, kicker) : null,
      titleWithTip(v.title, titleTip, where === 'tips' ? sourceLine : undefined),
      about.length ? h('dl', { class: 'wz-about' }, about.map(([k, val]) => h('div', { class: 'wz-about-item' }, h('dt', null, k), h('dd', null, val)))) : null,
    ];
    const help = [
      // 1. Rationale and reference (a sidecar can leave them out)
      where !== 'tips' &&
        !!(v.why || v.source) &&
        h(
          'section',
          { class: 'wz-why' },
          v.why && [h('h3', { class: 'wz-h3' }, P.whyTitle), T.block('p', null, v.why.matters), T.block('p', null, v.why.strategy)],
          v.source && h('p', { class: 'wz-source' }, h('span', { class: 'wz-source-label' }, `${P.sourceLabel}: `), v.source),
        ),

      // 2. Conditions to answer: the check and its conditions come before the help
      !!(v.check || v.recovery || v.help) &&
      h(
        'section',
        { class: 'wz-before' },
        h('h3', { class: 'wz-h3' }, P.conditionsTitle),
        v.check && T.block('p', { class: 'wz-check-text' }, v.check.text),
        v.check?.conditions.length ? h('ul', { class: 'wz-list' }, v.check.conditions.map((c) => h('li', null, T.line(c)))) : null,
        v.recovery && h('div', { class: 'wz-recovery' }, h('strong', null, `${L.recovery}: `), T.block('span', null, v.recovery.check)),
        v.help && T.block('p', { class: 'wz-help' }, v.help),
      ),

      v.lenses.length
        ? h(
            'section',
            { class: 'wz-lenses' },
            h('h3', { class: 'wz-h3' }, L.lenses),
            h('dl', { class: 'wz-lens-list' }, v.lenses.map((l) => h('div', { class: 'wz-lens' }, h('dt', null, l.label), l.guidance ? h('dd', null, T.block('span', null, l.guidance)) : null))),
          )
        : null,
    ];
    const answer = [
      // notes, texts and quotes of the sidecar: above the choices, or below them
      v.blocks.above.map((b) => textBlockNode(b, T, options.images)),
      // the model asks again, with the reason: "A claim needs a total of more than 0 EUR."
      v.reason && reasonNote(v.reason),
      notice && h('p', { class: 'wz-alert', role: 'alert', tabindex: '-1' }, notice),
      removal && removalWarning(removal),
      // 3. The choices
      hub ? hubChoices(v, hub) : v.typed ? typedChoice(v) : v.control === 'multiple-or-exclusive' ? multipleChoices(v) : singleChoices(v),
      v.blocks.below.map((b) => textBlockNode(b, T, options.images)),
    ];
    const card = h('article', { class: 'wz-card wz-question', 'data-question': v.key, 'data-candidate': step.result.question!.candidateId, 'data-gate': step.result.question!.gateId });
    if (where === 'panel') {
      // The card keeps the question and the answers. The help is in a panel at the side.
      const more = detailsBody(v);
      append(card, [h('div', { class: 'wz-card-body' }, head, answer, !hub && oneClick(v) ? footer() : null)]);
      const panel = h('aside', { class: 'wz-help-panel', 'aria-label': L.help }, help, more && h('section', { class: 'wz-panel-more' }, h('h3', { class: 'wz-h3' }, P.helpDisclosure), more));
      return h('div', { class: 'wz-with-panel' }, card, panel);
    }
    append(card, [
      h(
        'div',
        { class: 'wz-card-body' },
        head,
        // focus: the question and its answers first. The help is with the details, under the answers.
        layout === 'focus' ? null : help,
        answer,
        // 4. Details and evidence
        layout === 'focus' ? details(v, help) : details(v),
        !hub && oneClick(v) ? footer() : null,
      ),
    ]);
    return card;
  };

  /** The reason of the model for a question, as a caution note. */
  const reasonNote = (reason: { code: string; text: string }) => {
    const note = textBlockNode({ kind: 'note', text: reason.text, tone: 'caution' }, T);
    note.setAttribute('data-reason', reason.code);
    return note;
  };

  /** A question where one click on an answer goes on: the page has only the Back button under the answers. */
  const oneClick = (v: QuestionView) => !v.typed && v.control !== 'multiple-or-exclusive' && v.display !== 'dropdown';

  /** Up and Down (and Left and Right, for cards, tiles, chips and segments) move between the answers, as in a menu. Tab still works as usual. */
  const arrowKeys = (list: HTMLElement) =>
    list.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const items = [...list.querySelectorAll<HTMLElement>('button.wz-option, input.wz-check')];
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      items[(i + step + items.length) % items.length].focus();
    });

  /** The title of a question or a result, with its "?" tip at the end. The tip opens below the title. */
  const titleWithTip = (title: string, text: string | null | undefined, note?: string) => {
    const heading = h('h2', { class: 'wz-title', tabindex: '-1' }, T.plain(title));
    if (!text) return heading;
    const t = tip(text, words, { zone: () => heading, note });
    heading.append(t.button);
    return [heading, t.slot];
  };

  /** An answer with a "?" tip: the tip button is next to the answer, not in it (a button cannot hold a button). */
  const withTip = (row: HTMLElement, o: { tip?: string; label: string }) => {
    if (!o.tip) return row;
    const box = h('div', { class: 'wz-option-row' }, row);
    const t = tip(o.tip, words, { name: `${L.help}: ${o.label}`, zone: () => box });
    box.append(t.button);
    return [box, t.slot];
  };

  /** The icon of a choice: larger in a card and a tile. None in segments. */
  const ICON_SIZE: Record<ChoiceDisplay, number> = { list: 20, cards: 24, tiles: 32, chips: 16, segments: 0, dropdown: 0 };
  const choiceIcon = (o: Option, display: ChoiceDisplay) => (o.icon && ICON_SIZE[display] ? h('span', { class: 'wz-option-icon' }, choiceIconNode(o.icon, ICON_SIZE[display], options.images)) : null);
  /** The text of a choice. Chips and segments are short: no description (the tip is still there). */
  const choiceText = (o: Option, display: ChoiceDisplay) =>
    h('span', { class: 'wz-option-text' }, h('span', { class: 'wz-option-label' }, o.label), o.description && display !== 'chips' && display !== 'segments' ? h('span', { class: 'wz-option-desc' }, o.description) : null);

  const optionButton = (o: Option, before: boolean, display: ChoiceDisplay = 'list') => {
    const button = h(
      'button',
      { type: 'button', class: `wz-option ${before ? 'is-before' : ''}`, 'data-option': o.id, 'aria-current': before ? 'true' : null, onClick: () => answerWith(o.id) },
      choiceIcon(o, display),
      choiceText(o, display),
      before && L.kept && (display === 'list' || display === 'cards') ? h('span', { class: 'wz-tag' }, L.kept) : null,
      display === 'list' ? icon('chevron') : null,
    );
    // segments are one bar: a "?" would break it (the check says so)
    return display === 'segments' ? button : withTip(button, o);
  };

  const singleChoices = (v: QuestionView) => {
    if (v.display === 'dropdown') return dropdownChoice(v);
    const list = h('div', { class: `wz-options wz-display-${v.display}`, role: 'group', 'aria-label': v.title }, v.options.map((o) => optionButton(o, v.previousAnswer === o.id, v.display)));
    arrowKeys(list);
    return list;
  };

  /** One answer from a list box, with a Next button. */
  const dropdownChoice = (v: QuestionView) => {
    const id = uid('wz-q');
    // a choice not confirmed yet stays when the page is drawn again for a new width
    const key = `${wizard.cursor}:${v.key}`;
    const chosen = pending?.key === key ? (pending.ids[0] ?? '') : typeof v.previousAnswer === 'string' ? v.previousAnswer : '';
    const select = h(
      'select',
      { id, class: 'wz-input wz-select', 'aria-label': v.title, 'data-choice-select': v.key },
      h('option', { value: '' }, `${L.choose}…`),
      v.options.map((o) => h('option', { value: o.id, selected: chosen === o.id }, o.label)),
    );
    const next = h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'confirm', disabled: !select.value }, L.next, icon('chevron'));
    select.addEventListener('change', () => {
      pending = { key, ids: select.value ? [select.value] : [] };
      dropRemoval();
      next.disabled = !select.value;
    });
    next.addEventListener('click', () => select.value && answerWith(select.value));
    return h('div', null, h('div', { class: 'wz-options wz-display-dropdown' }, select), footer(next));
  };

  /** The limits of a typed answer in words: "From 0 to 10 000", "1 Jan 2026 or later". */
  const limitHint = (box: TypedBox): string | null => {
    const show = (x: number | string) => (typeof x === 'number' ? formatNumber(x) : formatDate(x));
    const date = box.kind === 'date';
    if (box.min !== undefined && box.max !== undefined) return fillWords(L.hintFromTo, { min: show(box.min), max: show(box.max) });
    if (box.min !== undefined) return fillWords(date ? L.hintOrLater : L.hintOrMore, { value: show(box.min) });
    if (box.max !== undefined) return fillWords(date ? L.hintOrEarlier : L.hintOrLess, { value: show(box.max) });
    return null;
  };

  /** What is wrong with a typed value, in the words of the page. */
  const typedProblemWords = (box: TypedBox, problem: TypedProblem): string => {
    const show = (x: number | string | undefined) => (typeof x === 'number' ? formatNumber(x) : typeof x === 'string' ? formatDate(x) : '');
    switch (problem) {
      case 'empty':
        return L.answerEmpty;
      case 'number':
        return L.answerNotNumber;
      case 'date':
        return L.answerNotDate;
      case 'min':
        return fillWords(box.kind === 'date' ? L.dateAtLeast : L.answerAtLeast, { value: show(box.min) });
      case 'max':
        return fillWords(box.kind === 'date' ? L.dateAtMost : L.answerAtMost, { value: show(box.max) });
      case 'long':
        return fillWords(L.answerTooLong, { count: MAX_TEXT_ANSWER });
    }
  };

  /**
   * A typed answer: a box for a number, a date or a text, with a Next button. Enter in a one-line box is Next too.
   * The other answers of the question (extraChoices) are buttons under the box.
   */
  const typedChoice = (v: QuestionView) => {
    const box = v.typed!;
    const def = s.questions[v.key];
    const id = uid('wz-q');
    const errorId = `${id}-e`;
    const hintId = `${id}-h`;
    const key = `${wizard.cursor}:${v.key}`;
    const before = isTypedAnswer(v.previousAnswer) ? v.previousAnswer.value : null;
    // a text not confirmed yet stays when the page is drawn again for a new width
    const startText = pending?.key === key ? (pending.ids[0] ?? '') : before === null ? '' : typeof before === 'number' ? numberInputText(before) : before;
    const hint = limitHint(box);
    const error = h('p', { class: 'wz-field-error', id: errorId, hidden: true });
    const common = { id, 'aria-label': v.title, 'aria-describedby': [hint ? hintId : '', errorId].filter(Boolean).join(' '), 'data-answer-box': box.kind, placeholder: box.placeholder ?? null };
    const input: HTMLInputElement | HTMLTextAreaElement =
      box.kind === 'text' && box.multiline
        ? h('textarea', { ...common, class: 'wz-input wz-textarea', rows: '4', maxlength: String(MAX_TEXT_ANSWER) })
        : h('input', {
            ...common,
            class: `wz-input wz-input-${box.kind === 'number' ? 'number' : box.kind}`,
            type: box.kind === 'date' ? 'date' : 'text',
            inputmode: box.kind === 'number' ? 'decimal' : null,
            autocomplete: 'off',
            maxlength: box.kind === 'text' ? String(MAX_TEXT_ANSWER) : null,
            min: box.kind === 'date' && typeof box.min === 'string' ? box.min : null,
            max: box.kind === 'date' && typeof box.max === 'string' ? box.max : null,
          });
    input.value = startText;
    const next = h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'confirm' }, L.next, icon('chevron'));
    const showProblem = (text: string | null) => {
      error.textContent = text ?? '';
      error.hidden = !text;
      if (text) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    };
    const submit = () => {
      const raw = input.value;
      // a number is read in the form of the language in use; a date box gives YYYY-MM-DD
      const value = box.kind === 'number' ? (raw.trim() ? (readNumberText(raw) ?? NaN) : '') : raw;
      const checked = checkTypedValue(def, value);
      if (checked.problem) {
        showProblem(typedProblemWords(box, checked.problem));
        input.focus();
        return;
      }
      answerWith({ value: checked.value! });
    };
    input.addEventListener('input', () => {
      pending = { key, ids: [input.value] };
      dropRemoval();
      if (!error.hidden) showProblem(null);
    });
    if (input instanceof HTMLInputElement) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          submit();
        }
      });
    }
    next.addEventListener('click', submit);
    const field = box.unit ? h('div', { class: 'wz-input-unit' }, input, h('span', { class: 'wz-unit' }, box.unit)) : input;
    const others = v.options.length
      ? h('div', { class: 'wz-or', role: 'group', 'aria-label': L.or }, h('p', { class: 'wz-or-label' }, h('span', null, L.or)), v.options.map((o) => optionButton(o, v.previousAnswer === o.id)))
      : null;
    return h(
      'div',
      null,
      h('div', { class: `wz-options wz-answer-box wz-answer-${box.kind}`, 'data-typed': box.kind }, field, hint ? h('p', { class: 'wz-field-help', id: hintId }, hint) : null, error, others),
      footer(next),
    );
  };

  /** The part of the outline for the hub, when the question on the page adds a design and its part has `repeat.display: hub`. */
  const hubOf = (v: QuestionView, outline: RouteOutline): OutlinePart | null => {
    const def = s.questions[v.key];
    if (!hubPartDef || v.control !== 'single' || !addsItem(def) || !hubPartDef.stages.includes(def.stage)) return null;
    return outline.parts.find((p) => p.title === hubPartDef.title) ?? null;
  };

  /**
   * The hub: the designs so far as cards (with their status, answers and checks, and Change), the options of the
   * model as cards to add one more, and the other answers (for example "No further designs") as the main buttons.
   */
  const hubChoices = (v: QuestionView, part: OutlinePart) => {
    const designs = designViews(wizard);
    const groups = part.items.flatMap((i) => (i.kind === 'group' && i.group.state === 'done' ? [i.group] : []));
    const answersText = (n: number) => (n === 1 ? L.hubOneAnswer : fillWords(L.hubAnswers, { count: n }));
    const cards = groups.map((g) => {
      const d = designs.find((x) => x.candidateId === g.id);
      const first = g.lines.find((l) => l.index !== null)?.index ?? null;
      const met = d ? d.gates.filter((x) => x.state === 'met').length : 0;
      const facts = [answersText(g.answers), d?.gates.length ? fillWords(L.hubChecks, { met, total: d.gates.length }) : null].filter(Boolean).join(' · ');
      return h(
        'li',
        { class: 'wz-hub-item', 'data-hub-item': g.id },
        h('div', { class: 'wz-hub-head' }, h('h4', { class: 'wz-hub-title' }, g.label), d ? statusPill(d) : null),
        h('p', { class: 'wz-hub-facts' }, facts),
        first !== null ? h('button', { type: 'button', class: 'wz-link', 'data-hub-change': g.id, 'aria-label': `${L.change}: ${g.label}`, onClick: () => act(() => wizard.goTo(first)) }, L.change) : null,
      );
    });
    const dynamic = v.options.filter((o) => o.source === 'dynamic');
    const fixed = v.options.filter((o) => o.source !== 'dynamic');
    const display: ChoiceDisplay = v.display === 'tiles' ? 'tiles' : 'cards';
    const add = h('div', { class: `wz-options wz-display-${display}`, role: 'group', 'aria-label': groups.length ? L.hubAdd : L.hubAddFirst }, dynamic.map((o) => optionButton(o, v.previousAnswer === o.id, display)));
    arrowKeys(add);
    const buttons = fixed.map((o, i) =>
      h('button', { type: 'button', class: `wz-btn${i === 0 ? ' wz-btn-primary' : ''}`, 'data-option': o.id, 'aria-current': v.previousAnswer === o.id ? 'true' : null, onClick: () => answerWith(o.id) }, o.label, i === 0 ? icon('chevron') : null),
    );
    return h(
      'div',
      { class: 'wz-hub', 'data-hub': part.title },
      groups.length ? [h('h3', { class: 'wz-h3' }, L.hubAdded), h('ul', { class: 'wz-hub-items' }, cards)] : null,
      dynamic.length ? [h('h3', { class: 'wz-h3' }, groups.length ? L.hubAdd : L.hubAddFirst), add] : null,
      footer(...buttons),
    );
  };

  const multipleChoices = (v: QuestionView) => {
    const dynamic = v.options.filter((o) => o.source === 'dynamic');
    const fixed = v.options.filter((o) => o.source !== 'dynamic');
    const key = `${wizard.cursor}:${v.key}`;
    const before = pending?.key === key ? pending.ids : Array.isArray(v.previousAnswer) ? v.previousAnswer : [];
    const confirm = h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'confirm', disabled: !before.length }, L.confirm, icon('chevron'));
    const boxes = dynamic.map((o) => {
      const input = h('input', { type: 'checkbox', class: 'wz-check', value: o.id, checked: before.includes(o.id) });
      input.addEventListener('change', () => {
        const ids = boxes.filter((b) => b.input.checked).map((b) => b.input.value);
        pending = { key, ids };
        dropRemoval();
        confirm.disabled = !ids.length;
      });
      const mark = v.display === 'chips' || v.display === 'tiles' ? h('span', { class: 'wz-choice-mark' }, icon('check', 14)) : null;
      return { input, row: withTip(h('label', { class: 'wz-option wz-option-check', 'data-option': o.id }, input, mark, choiceIcon(o, v.display), choiceText(o, v.display)), o) };
    });
    confirm.addEventListener('click', () => answerWith(boxes.filter((b) => b.input.checked).map((b) => b.input.value)));
    const list = h(
      'div',
      { class: 'wz-options' },
      h('fieldset', { class: `wz-fieldset wz-display-${v.display}` }, (L.selectHint ? h('legend', { class: 'wz-hint' }, L.selectHint) : null), boxes.map((b) => b.row)),
      fixed.length ? h('div', { class: 'wz-or', role: 'group', 'aria-label': L.or }, h('p', { class: 'wz-or-label' }, h('span', null, L.or)), fixed.map((o) => optionButton(o, v.previousAnswer === o.id))) : null,
    );
    arrowKeys(list);
    return h('div', null, list, footer(confirm));
  };

  /** What to consider, an example, the evidence: under the choices, or in the help panel. `before`: the help of the focus layout. */
  const detailsBody = (v: QuestionView, before: (Node | null | false)[] = []) => {
    const help = before.filter((n): n is Node => !!n);
    if (!help.length && !v.consider.length && !v.example && !v.evidence && !v.recovery) return null;
    return h(
      'div',
      null,
      help,
      v.consider.length ? [h('h4', { class: 'wz-h4' }, L.consider), h('ul', { class: 'wz-list' }, v.consider.map((c) => h('li', null, T.line(c))))] : null,
      v.example ? [h('h4', { class: 'wz-h4' }, L.example), T.block('p', null, v.example)] : null,
      v.evidence ? [h('h4', { class: 'wz-h4' }, L.evidence), T.block('p', null, v.evidence)] : null,
      v.recovery ? [T.block('p', null, v.recovery.evidence), h('p', { class: 'wz-source' }, h('span', { class: 'wz-source-label' }, `${P.sourceLabel}: `), v.recovery.source)] : null,
    );
  };

  const details = (v: QuestionView, before: (Node | null | false)[] = []) => {
    const body = detailsBody(v, before);
    if (!body) return null;
    return disclosure(P.helpDisclosure, body, { open: open.help, class: 'wz-details', onToggle: (o) => (open.help = o) });
  };

  // ---------------------------------------------------------------- shared pieces

  const stateChip = (state: GateState, label: string) => h('span', { class: `wz-state wz-state-${state}`, 'data-state': state }, icon(STATE_ICON[state], 14), label);

  const gateList = (d: DesignView) =>
    d.gates.length
      ? h('ul', { class: 'wz-gates' }, d.gates.map((g) => h('li', { class: 'wz-gate', 'data-gate': g.id }, h('span', { class: 'wz-gate-label' }, g.label), stateChip(g.state, g.stateLabel))))
      : L.noChecks ? h('p', { class: 'wz-muted' }, L.noChecks) : null;

  const statusPill = (d: DesignView) => h('span', { class: `wz-pill wz-status-${d.status.toLowerCase()}` }, d.statusLabel);

  const designBadges = (d: DesignView) => [
    d.preferred && h('span', { class: 'wz-pill wz-pill-preferred' }, icon('star', 12), s.routeMap?.preferred ?? L.preferredDesign),
    d.compared && h('span', { class: 'wz-pill wz-pill-compared' }, s.routeMap?.compared ?? 'Compared'),
    d.mitigation && h('span', { class: 'wz-pill wz-pill-mitigation' }, s.routeMap?.mitigation ?? 'Planned change'),
  ];

  // ---------------------------------------------------------------- result page

  const resultPage = () => {
    const r = resultView(wizard)!;
    const openItems = new Map<string, { text: string; designs: string[] }>();
    for (const d of r.designs) for (const o of d.openItems) openItems.set(o.code, { text: o.text, designs: [...(openItems.get(o.code)?.designs ?? []), d.label] });

    // look.buttons: a bar at the bottom of the window (default), under the result, or at the end of the page
    const place = buttonsOf(s.look);
    const parts = exportParts({
      labels: L,
      record: () => guidedRecord(wizard, { meta: options.meta, date: options.now() }),
      fileName: () => recordFileName(P.title, options.now()),
      print: (s.export?.explicitActions ?? []).includes('print'),
      ...(submitSetting ? { submit: { setting: submitSetting, content: () => guidedSubmitContent(wizard, { meta: options.meta, date: options.now(), engine: options.engine, model: options.model }), memory: submitMemory, now: options.now } } : {}),
      ...((s.export?.explicitActions ?? []).includes('copy-confluence') ? { confluence: { rows: () => guidedRecordRows(wizard, { meta: options.meta, date: options.now() }) } } : {}),
    });
    const back = wizard.canGoBack ? h('button', { type: 'button', class: 'wz-btn', 'data-action': 'back', title: P.back, onClick: () => act(() => wizard.back()) }, icon('back'), h('span', { class: 'wz-btn-label' }, P.back)) : h('span');
    const bar = h('div', { class: `wz-result-bar wz-buttons-${place}`, role: 'group', 'aria-label': L.recordActions, 'data-buttons': place }, back, parts.buttons);
    const exportInfo = h('section', { class: 'wz-export', 'aria-label': L.record }, parts.note, parts.status, parts.panel);

    return h(
      'article',
      { class: 'wz-card wz-result', 'data-result': r.action },
      h(
        'div',
        { class: 'wz-card-body' },
        h('p', { class: 'wz-kicker' }, h('span', { class: 'wz-proposed' }, L.proposed), ` ${L.result}`),
        titleWithTip(r.title, r.tip),
        place === 'top' ? [bar, exportInfo] : null,
        h('p', { class: 'wz-callout' }, icon('info'), h('span', null, `${L.proposedNote} ${P.disclaimer}`.trim())),

        h('section', null, (L.nextStep ? h('h3', { class: 'wz-h3' }, L.nextStep) : null), T.block('p', { class: 'wz-next' }, r.next), r.routeActions.length ? h('ul', { class: 'wz-list' }, r.routeActions.map((a) => h('li', null, a))) : null),

        r.basis || r.routeReason
          ? h('section', null, (L.reasons ? h('h3', { class: 'wz-h3' }, L.reasons) : null), r.routeReason && T.block('p', null, r.routeReason), r.basis && T.block('p', { 'data-basis': r.basis.code }, r.basis.text))
          : null,

        // the contract basic has no designs, so no preferred design
        !basic &&
        h(
          'section',
          { class: 'wz-preferred' },
          h('h3', { class: 'wz-h3' }, L.preferredDesign),
          r.preferred
            ? h('p', { 'data-preferred': r.preferred.candidateId }, h('strong', null, r.preferred.label), h('span', { class: 'wz-pill wz-pill-warn' }, s.routeMap?.notApproved ?? L.notAnApproval))
            : L.noPreferred ? h('p', { class: 'wz-muted' }, L.noPreferred) : null,
        ),

        openItems.size
          ? h(
              'section',
              null,
              (L.openItems ? h('h3', { class: 'wz-h3' }, L.openItems) : null),
              h('ul', { class: 'wz-list wz-open-items' }, [...openItems].map(([codeId, o]) => h('li', { 'data-open-item': codeId }, o.text, r.designs.length > 1 ? h('span', { class: 'wz-muted' }, ` (${o.designs.join(', ')})`) : null))),
            )
          : null,

        r.designs.length
          ? h(
              'section',
              null,
              (L.designs ? h('h3', { class: 'wz-h3' }, L.designs) : null),
              h(
                'div',
                { class: 'wz-designs' },
                r.designs.map((d) =>
                  h(
                    'div',
                    { class: `wz-design ${d.compared ? 'is-compared' : ''}`, 'data-design': d.candidateId },
                    h('div', { class: 'wz-design-head' }, h('h4', { class: 'wz-design-title' }, d.label), h('div', { class: 'wz-pills' }, statusPill(d), designBadges(d))),
                    d.blockingReason && h('p', { class: 'wz-blocked' }, d.blockingReason),
                    gateList(d),
                    d.evidence.length
                      ? disclosure(L.evidence, h('ul', { class: 'wz-list' }, d.evidence.map((e) => h('li', null, h('strong', null, `${e.label}: `), T.block('span', null, e.text)))), { class: 'wz-details' })
                      : null,
                  ),
                ),
              ),
            )
          : null,

        r.lenses.length ? h('section', null, h('h3', { class: 'wz-h3' }, L.lenses), h('ul', { class: 'wz-list' }, r.lenses.map((l) => h('li', null, l)))) : null,

        place === 'top' ? null : exportInfo,
      ),
      place === 'top' ? null : bar,
    );
  };

  const fatalPage = () =>
    h(
      'article',
      { class: 'wz-card' },
      h('div', { class: 'wz-card-body' }, h('h2', { class: 'wz-title', tabindex: '-1' }, L.modelProblem), h('p', { class: 'wz-alert', role: 'alert' }, wizard.fatal ?? '')),
    );

  // ---------------------------------------------------------------- route outline

  /** A list that opens and closes in place: the page is not drawn again, so the focus stays on the button. */
  const toggle = (row: HTMLButtonElement, list: HTMLElement, isOpen: boolean, remember: (open: boolean) => void) => {
    list.id = uid('wz-r');
    list.hidden = !isOpen;
    row.setAttribute('aria-expanded', String(isOpen));
    row.setAttribute('aria-controls', list.id);
    row.addEventListener('click', () => {
      list.hidden = !list.hidden;
      row.setAttribute('aria-expanded', String(!list.hidden));
      remember(!list.hidden);
    });
  };

  /** The mark of a row. A line shows the state of its check once it is answered; a design shows a failed check at once. */
  const mark = (state: OutlineState, gate?: GateState, always = false) => {
    const name = gate && (state === 'done' || always) ? STATE_ICON[gate] : MARK_ICON[state];
    return h('span', { class: 'wz-mk', 'aria-hidden': 'true' }, name ? icon(name, 10) : null);
  };

  const rowText = (label: string, sub: (Node | string | null | false)[]) =>
    h('span', { class: 'wz-row-text' }, h('span', { class: 'wz-row-label' }, label), sub.filter(Boolean).length ? h('span', { class: 'wz-row-sub' }, sub) : null);

  const nowTag = () => h('span', { class: 'wz-row-now' }, s.routeMap?.here ?? L.now);

  /** One answer, or a question with no answer yet. An answer is a button: it goes back to that question. */
  const lineItem = (l: OutlineLine) => {
    const attrs = { class: `wz-route-line is-${l.state}${l.replaced ? ' is-replaced' : ''}`, 'data-line': l.index === null ? null : String(l.index), 'data-gate': l.gate?.id ?? null, 'data-state': l.gate?.state ?? null };
    // The state of a check: as the text of a line with no answer, and for a screen reader after an answer.
    const stateText = l.gate ? gateStateLabel(s, l.gate.state) : null;
    const sub = [
      l.answer || (l.state === 'now' ? null : stateText),
      l.answer && stateText ? h('span', { class: 'wz-sr' }, ` (${stateText})`) : null,
      l.state === 'kept' && L.kept ? h('span', { class: 'wz-tag' }, L.kept) : null,
    ];
    if (l.state === 'now' && docCard) {
      const card = docCard;
      docCard = null;
      return h('li', { ...attrs, class: `${attrs.class} wz-doc-here` }, card);
    }
    const parts = [mark(l.state, l.gate?.state), rowText(l.label, sub), l.state === 'now' ? nowTag() : null];
    if (l.index === null || l.state === 'now') return h('li', attrs, h('div', { class: 'wz-row', 'aria-current': l.state === 'now' ? 'step' : null }, parts));
    const index = l.index;
    return h('li', attrs, h('button', { type: 'button', class: 'wz-row', title: L.changeAnswer, onClick: () => act(() => wizard.goTo(index)) }, parts));
  };

  /** A design: a row that opens its lines. A design that is done closes by itself. */
  const groupItem = (g: OutlineGroup) => {
    // A design with a check that it cannot meet has the mark of a failed check.
    const failed = g.lines.some((l) => l.gate?.state === 'failed') ? ('failed' as const) : undefined;
    const attrs = { class: `wz-route-group is-${g.state}`, 'data-group': g.id, 'data-state': failed ?? null };
    const parts = [mark(g.state, failed, true), rowText(g.label, [g.status]), h('span', { class: 'wz-row-end' }, g.answers ? String(g.answers) : '')];
    // document: the design of the question on the page is always open, as its card is in it
    if (layout === 'document' && g.state === 'now') return h('li', attrs, h('div', { class: 'wz-row' }, parts), h('ol', null, g.lines.map(lineItem)));
    const row = h('button', { type: 'button', class: 'wz-row' }, parts);
    const list = h('ol', null, g.lines.map(lineItem));
    toggle(row, list, openGroups.get(g.id) ?? g.state === 'now', (o) => openGroups.set(g.id, o));
    return h('li', attrs, row, list);
  };

  /**
   * What a closed part holds, in one line: "Schedule: Yes · Readers: External". An answer that a later answer replaced
   * (the model asked again) is not in it: the line has the answer that the model uses. The open part still shows both.
   */
  const summary = (p: OutlinePart): string => {
    const items = p.items.filter((it) => it.kind === 'group' || !it.line.replaced);
    const bits = items.map((it) => (it.kind === 'group' ? it.group.label : it.line.answer ? `${it.line.label}: ${it.line.answer}` : it.line.label));
    return (bits.length > 3 ? [...bits.slice(0, 2), fillWords(L.more, { count: bits.length - 2 })] : bits).join(' · ');
  };

  const partItem = (p: OutlinePart) => {
    const attrs = { class: `wz-route-part is-${p.state}`, 'data-part': p.title };
    const end = h('span', { class: 'wz-row-end' }, p.answers ? String(p.answers) : '');
    if (!p.items.length) {
      const sub = p.state === 'skipped' ? L.notNeeded : null;
      return h('li', attrs, h('div', { class: 'wz-row' }, mark(p.state), rowText(p.title, [sub]), end));
    }
    const isOpen = openParts.get(p.title) ?? p.state === 'now';
    const sub = h('span', { class: 'wz-row-summary' }, summary(p));
    const list = h(
      'ol',
      null,
      p.items.map((it) => (it.kind === 'group' ? groupItem(it.group) : lineItem(it.line))),
      p.moreCanFollow && L.moreCanFollow ? h('li', { class: 'wz-route-line is-maybe' }, h('div', { class: 'wz-row' }, mark('later'), rowText(L.moreCanFollow, []))) : null,
    );
    // document: the part of the question on the page is always open, as its card is in it
    if (layout === 'document' && p.state === 'now') return h('li', attrs, h('div', { class: 'wz-row', 'aria-current': 'step' }, mark(p.state), rowText(p.title, []), end), list);
    const row = h('button', { type: 'button', class: 'wz-row', 'aria-current': p.state === 'now' ? 'step' : null }, mark(p.state), rowText(p.title, [sub]), end);
    toggle(row, list, isOpen, (o) => openParts.set(p.title, o));
    return h('li', attrs, row, list);
  };

  const routeTitle = () => (wizard.atResult ? s.trace?.resultTitle ?? L.route : s.trace?.inProgressTitle ?? L.route);
  const answerCount = (o: RouteOutline) => (o.answers === 1 ? L.oneAnswer : fillWords(L.answerCount, { count: o.answers }));
  /** The parts of the route with their lines. */
  const routeTree = (o: RouteOutline) => h('div', { class: 'wz-route-body' }, h('ol', { class: 'wz-tree' }, o.parts.map(partItem)), s.trace?.boundary ? h('p', { class: 'wz-boundary' }, s.trace.boundary) : null);

  /** The button of a narrow wizard: the part of the question (or the result) and the number of answers. */
  const narrowNav = (o: RouteOutline) =>
    narrowButton({
      here: wizard.atResult ? routeTitle() : o.here?.part ?? routeTitle(),
      where: answerCount(o),
      label: routeTitle(),
      count: answerCount(o),
      close: L.close,
      content: () => routeTree(o),
    });

  const routeRail = (o: RouteOutline) => {
    const title = routeTitle();
    const head = h('span', { class: 'wz-route-head' }, h('span', { class: 'wz-route-title' }, title), h('span', { class: 'wz-route-count' }, answerCount(o)));
    return h('nav', { class: 'wz-route', 'aria-label': title }, disclosure(head, routeTree(o), { open: open.route, class: 'wz-route-disclosure', onToggle: (v) => (open.route = v) }));
  };

  // ---------------------------------------------------------------- route board and parts band

  /**
   * The answers of a part for the board and the band, in the order of the log, each with its design. An answer
   * that a later answer replaced is not there (the model asked again): the board shows the answer that the model
   * uses. Lines with no answer (the checks to come) are not there either.
   */
  const answersOf = (p: OutlinePart) => {
    const out: { line: OutlineLine & { index: number }; group: OutlineGroup | null }[] = [];
    const add = (l: OutlineLine, group: OutlineGroup | null) => {
      if (l.index !== null && l.state !== 'now' && !l.replaced) out.push({ line: l as OutlineLine & { index: number }, group });
    };
    for (const it of p.items) {
      if (it.kind === 'line') add(it.line, null);
      else for (const l of it.group.lines) add(l, it.group);
    }
    return out;
  };

  /** The question on the page, when it is in this part, with its design. */
  const nowOf = (p: OutlinePart): { line: OutlineLine; group: OutlineGroup | null } | null => {
    for (const it of p.items) {
      if (it.kind === 'line' && it.line.state === 'now') return { line: it.line, group: null };
      if (it.kind === 'group') for (const l of it.group.lines) if (l.state === 'now') return { line: l, group: it.group };
    }
    return null;
  };

  /** Under the title of a part: "3 answers", "Not needed" or "Later". */
  const partCount = (p: OutlinePart, answers: number) => (p.state === 'skipped' ? L.notNeeded : p.state === 'later' && !answers ? L.partLater : answers === 1 ? L.oneAnswer : fillWords(L.answerCount, { count: answers }));

  /** The answer of a line: the labels of the options, or the state of its check. */
  const answerText = (l: OutlineLine) => l.answer || (l.gate ? gateStateLabel(s, l.gate.state) : '');

  /** An answer of the board or the band: a button that goes back to its question. */
  const answerButton = (l: OutlineLine & { index: number }, kind: 'board-line' | 'band-chip', design: string | null) =>
    h(
      'button',
      { type: 'button', class: `wz-${kind} is-${l.state}`, 'data-line': String(l.index), 'data-gate': l.gate?.id ?? null, title: L.changeAnswer, onClick: () => act(() => wizard.goTo(l.index)) },
      h('span', { class: 'wz-nav-label' }, design && kind === 'band-chip' ? `${design} · ${l.label}` : l.label),
      h('span', { class: 'wz-nav-value' }, answerText(l)),
      l.state === 'kept' && L.kept ? h('span', { class: 'wz-tag' }, L.kept) : null,
    );

  /** The question on the page, as the last line of its part: its label and "Now". */
  const nowItem = (now: { line: OutlineLine; group: OutlineGroup | null }, kind: 'board-line' | 'band-chip') =>
    h(
      'span',
      { class: `wz-${kind} is-now`, 'aria-current': 'step' },
      h('span', { class: 'wz-nav-label' }, now.group ? `${now.group.label} · ${now.line.label}` : now.line.label),
      h('span', { class: 'wz-nav-value' }, s.routeMap?.here ?? L.now),
    );

  /**
   * The route board: the parts of the route as columns above the question. Each column lists its answers (4, then
   * "2 more"); a design is a group in its column. A click on an answer goes back to that question.
   */
  const routeBoard = (o: RouteOutline) => {
    const title = routeTitle();
    let hidden = 0;
    const cols = o.parts.map((p) => {
      const list = answersOf(p);
      const shown = boardAll ? list : list.slice(0, BOARD_LINES);
      hidden += list.length - shown.length;
      const lines: HTMLElement[] = [];
      let group: OutlineGroup | null = null;
      for (const a of shown) {
        if (a.group && a.group !== group) lines.push(h('p', { class: 'wz-board-group', 'data-group': a.group.id }, a.group.label, a.group.status ? h('span', { class: 'wz-board-status' }, ` · ${a.group.status}`) : null));
        group = a.group;
        lines.push(answerButton(a.line, 'board-line', null));
      }
      const extra = list.length - shown.length;
      const now = nowOf(p);
      return h(
        'li',
        { class: `wz-board-col is-${p.state}`, 'data-part': p.title, 'aria-current': p.state === 'now' ? 'step' : null },
        h('div', { class: 'wz-board-head' }, mark(p.state), h('span', { class: 'wz-nav-title' }, p.title), h('span', { class: 'wz-nav-count' }, partCount(p, list.length))),
        lines,
        extra ? h('button', { type: 'button', class: 'wz-board-more', 'data-action': 'board-more', onClick: () => showAll(true) }, fillWords(L.more, { count: extra })) : null,
        now ? nowItem(now, 'board-line') : null,
        p.moreCanFollow && L.moreCanFollow ? h('p', { class: 'wz-board-maybe' }, L.moreCanFollow) : null,
      );
    });
    return h(
      'nav',
      { class: 'wz-board', 'aria-label': title },
      h('div', { class: 'wz-board-top' }, h('span', { class: 'wz-route-title' }, title), h('span', { class: 'wz-route-count' }, answerCount(o)), s.trace?.boundary ? h('span', { class: 'wz-board-boundary' }, s.trace.boundary) : null),
      h('ol', { class: 'wz-board-cols' }, cols),
      boardAll && !hidden && o.parts.some((p) => answersOf(p).length > BOARD_LINES) ? h('button', { type: 'button', class: 'wz-board-more', 'data-action': 'board-less', onClick: () => showAll(false) }, L.showLess) : null,
    );
  };

  /** "2 more" and "Show less" of the board: all answers of each part, or 4. The focus goes to the other button. */
  const showAll = (all: boolean) => {
    boardAll = all;
    const old = root.querySelector('.wz-board');
    const outline = wizard.fatal ? null : routeOutline(wizard);
    if (!old || !outline) return;
    const board = routeBoard(outline);
    old.replaceWith(board);
    board.querySelector<HTMLElement>(all ? '[data-action="board-less"]' : '[data-action="board-more"]')?.focus();
  };

  /**
   * The parts band: the parts of the route as one row above the question, each with its state. Under the row, the
   * answers of one part are chips. A click on a part shows its answers; a click on a chip goes back to that
   * question. In a wizard less than 720 px wide, the parts scroll sideways.
   */
  const routeBand = (o: RouteOutline): HTMLElement => {
    const title = routeTitle();
    const here = o.parts.find((p) => p.state === 'now') ?? null;
    const focus = o.parts.find((p) => p.title === bandPart) ?? here ?? [...o.parts].reverse().find((p) => answersOf(p).length) ?? o.parts[0];
    const strip = width.cls === 's' || width.cls === 'xs';
    const parts = o.parts.map((p) => {
      const count = answersOf(p).length;
      const isFocus = p === focus;
      return h(
        'li',
        { class: `wz-band-part is-${p.state}${isFocus ? ' is-focus' : ''}`, 'data-part': p.title },
        h(
          'button',
          { type: 'button', class: 'wz-band-button', 'aria-pressed': String(isFocus), 'aria-current': p.state === 'now' ? 'step' : null, onClick: () => pickBandPart(p.title) },
          mark(p.state),
          h('span', { class: 'wz-nav-title' }, p.title),
          h('span', { class: 'wz-nav-count' }, partCount(p, count)),
        ),
      );
    });
    const list = answersOf(focus);
    const now = nowOf(focus);
    const chips =
      focus.state === 'skipped'
        ? [h('span', { class: 'wz-band-none' }, L.partNotNeeded)]
        : [
            ...list.map((a) => answerButton(a.line, 'band-chip', a.group?.label ?? null)),
            now ? nowItem(now, 'band-chip') : null,
            focus.state === 'later' && !list.length ? h('span', { class: 'wz-band-none' }, L.partLaterNote) : null,
          ];
    const nav = h(
      'nav',
      { class: `wz-band${strip ? ' is-strip' : ''}`, 'aria-label': title },
      h('ol', { class: 'wz-band-parts' }, parts),
      h('div', { class: 'wz-band-chips', 'data-part': focus.title, 'aria-label': focus.title, role: 'group' }, chips),
    );
    return nav;
  };

  /** A click on a part of the band: its answers show as chips. Only the band is drawn again; the focus stays on the part. */
  const pickBandPart = (title: string) => {
    bandPart = title;
    const old = root.querySelector('.wz-band');
    const outline = wizard.fatal ? null : routeOutline(wizard);
    if (!old || !outline) return;
    const band = routeBand(outline);
    old.replaceWith(band);
    [...band.querySelectorAll<HTMLElement>('.wz-band-part')].find((el) => el.dataset.part === title)?.querySelector<HTMLElement>('button')?.focus();
  };

  /** The card that the line of the question on the page holds, in the document layout. */
  let docCard: HTMLElement | null = null;

  /**
   * The document layout: the parts of the route, one below the other, in the page. A part that is done is one
   * line, and opens on a click. The part of the question is open, and its line of the question holds the card.
   * The result comes after the last part.
   */
  const documentPage = (o: RouteOutline, card: HTMLElement) => {
    docCard = wizard.atResult ? null : card;
    const tree = h('ol', { class: 'wz-tree wz-doc-tree' }, o.parts.map(partItem));
    // the card is in its line; when the route has no line for it, it comes after the parts
    const rest = docCard || wizard.atResult ? card : null;
    docCard = null;
    return h('div', { class: 'wz-doc' }, h('div', { class: 'wz-doc-parts' }, tree, s.trace?.boundary && wizard.atResult ? h('p', { class: 'wz-boundary' }, s.trace.boundary) : null), rest);
  };

  /**
   * The conversation layout: each answer so far is a turn of a chat, the question on the left and the answer on the
   * right, with Change. The question or the result on the page comes after them. Kept answers (after Back) are not
   * in the log: they come back when the user gives the same answers.
   */
  const conversationPage = (card: HTMLElement) => {
    const turns = answerTrail(wizard)
      .filter((t) => !t.kept)
      .map((t) =>
        h(
          'li',
          { class: 'wz-convo-turn', 'data-line': String(t.index) },
          // the part, then the design and the check when the title does not name them (as in the outline)
          h('div', { class: 'wz-convo-ask' }, h('p', { class: 'wz-convo-stage' }, [t.stage, !t.names.design && t.designLabel, !t.names.check && t.gateLabel].filter(Boolean).join(' · ')), h('p', { class: 'wz-convo-question' }, T.plain(t.title))),
          h(
            'div',
            { class: 'wz-convo-answer' },
            h('p', { class: 'wz-convo-said' }, t.answerLabels.join(', ')),
            h('button', { type: 'button', class: 'wz-link', 'data-goto': String(t.index), 'aria-label': `${L.changeAnswer}: ${t.title}`, onClick: () => act(() => wizard.goTo(t.index)) }, L.change),
          ),
        ),
      );
    return h('div', { class: 'wz-convo' }, turns.length ? h('ol', { class: 'wz-convo-log', 'aria-label': L.soFar }, turns) : null, h('div', { class: 'wz-convo-now' }, card));
  };

  // The wizard became wider or narrower than the panel needs, or it has a new width class: draw the page again.
  // The ticked boxes stay, and the focus stays on the same answer.
  const onWide = () => {
    const active = root.ownerDocument.activeElement;
    const inside = active && root.contains(active) ? active : null;
    const option = inside?.closest<HTMLElement>('[data-option]')?.dataset.option;
    // a typed answer or a list box: the new control gets the focus, and a typed answer keeps its selected text
    const control = inside?.matches('[data-answer-box], [data-choice-select]') ? (inside as HTMLElement) : null;
    const box = control?.hasAttribute('data-answer-box') ? control : null;
    const range = selectionOf(box);
    first = true;
    draw();
    if (control) {
      const again = root.querySelector<HTMLElement>(box ? '[data-answer-box]' : '[data-choice-select]');
      again?.focus();
      setSelection(again, range);
      return;
    }
    if (option === undefined) return;
    const again = [...root.querySelectorAll<HTMLElement>('[data-option]')].find((el) => el.dataset.option === option);
    (again?.querySelector<HTMLElement>('input') ?? again)?.focus();
  };
  const width = watchWidth(root, root.ownerDocument.defaultView ?? window, () => onWide(), () => {
    if (place() !== drawnPlace) onWide();
  });
  const stop = wizard.subscribe(draw);
  draw();
  return () => {
    stop();
    width.stop();
    root.replaceChildren();
  };
}
