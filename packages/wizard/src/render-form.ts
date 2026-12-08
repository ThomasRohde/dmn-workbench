/**
 * The pages of a form wizard: a first screen, one step for each input of the model, then the
 * result with its reasons. Vanilla DOM. All state that matters lives in the FormWizard; this file
 * only keeps what is open on the screen.
 */
import {
  append,
  disclosure,
  h,
  icon,
  selectionOf,
  setSelection,
  uid,
} from "./dom";
import { exportParts } from "./export-ui";
import {
  FormWizard,
  type FormBlock,
  type FormField,
  type FormPart,
  type SectionField,
  type Segment,
} from "./form";
import {
  choiceIconNode,
  logoNode,
  textBlockNode,
  type ImageLookup,
} from "./blocks";
import { dragToMove } from "./drag";
import { fillWords, lowerFirst, withArticle } from "./format";
import { pageTexts } from "./glossary";
import { narrowButton, routeButton } from "./layout";
import { formRecord, recordFileName } from "./record";
import { formSubmitContent, newSubmitMemory, submitSettingOf } from "./submit";
import { layoutOf } from "./theme";
import { tip, tipWords } from "./tip";
import { labelsOf, languageOf, type WizardMeta } from "./types";
import {
  isStructured,
  plainText,
  valueView,
  type ValueViewOptions,
} from "./value-view";
import { watchWidth } from "./width";

export interface FormPageOptions {
  meta: WizardMeta;
  now: () => Date;
  /** The picture files of the sidecar (logo, pictures, file icons). */
  images?: ImageLookup;
}

/** The controls of a field: the one with the focus keeps it when the page is drawn again for a new width. */
const CONTROLS = "input, select, textarea";
/** A list of groups with a few plain fields is edited as rows of a table when the screen is wide enough. */
const ROW_FIELDS_MAX = 6;
/** A list with this many items or more has a search box. So has a choice list with this many choices. */
const SEARCH_FROM = 10;
/** The widths of the columns of `navigation.style: columns`: a step that is done, a step to come, a thin bar, and the gap. */
const COL = { done: 200, later: 128, thin: 52, gap: 12 } as const;
/** A tab of `navigation.style: tabs` is at least this wide. When the tabs have less room, they scroll sideways. */
const TAB_MIN = 110;
/** A done column of `navigation.style: columns` shows this many answers, then "3 more". */
const COL_ANSWERS = 5;
/** With `navigation.style: columns`, the card keeps this width or more. When the folded columns leave less, the steps are rows. */
const COL_CARD_MIN = 360;
/** With `look.fields: columns`, a one-line text field is next to another short field when the card is this wide or wider. */
const FIELD_COLUMNS_FROM = 700;

export function renderForm(
  root: HTMLElement,
  wizard: FormWizard,
  options: FormPageOptions,
): () => void {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const words = tipWords(L);
  /** Help texts: Markdown, with the terms of the glossary marked once on each page. */
  const T = pageTexts(s, L);
  /** A title with its "?" tip at the end. The tip opens below the title. */
  const titleWithTip = (
    heading: HTMLElement,
    text: string | null | undefined,
  ) => {
    if (!text) return heading;
    const t = tip(text, words, { zone: () => heading });
    heading.append(t.button);
    return [heading, t.slot];
  };
  // look.help: tips puts the help text of a field, a group or a list into its "?" tip. A format hint stays.
  const inTips = s?.look?.help === "tips";
  const tipOf = (f: FormField) =>
    (inTips ? [f.help, f.tip].filter(Boolean).join("\n\n") : f.tip) || null;
  const helpOf = (f: FormField) => (inTips ? undefined : f.help);
  const disclaimer = s?.presentation?.disclaimer ?? L.proposedNote;
  const submitSetting = submitSettingOf(s);
  const submitMemory = newSubmitMemory();
  const steps = wizard.plan.steps;
  // look.layout: card (the step bar or the outline), focus (the outline behind a button) or document (all steps in the page)
  // the layout conversation is for guided wizards: a form shows as card
  const layout = ((l) => (l === "conversation" ? "card" : l))(
    layoutOf(s?.look),
  );
  const win = root.ownerDocument.defaultView ?? window;
  /**
   * The width class of the wizard (width.ts). A new class draws the page again: the field with the focus keeps it.
   * A change of the width in the same class only checks the lists (cards or rows) and the field columns.
   */
  const width = watchWidth(
    root,
    win,
    () => redrawKeep(),
    () => onResize(),
  );
  const title = () => wizard.intro().title;

  let showProblems = false;
  let first = true;
  let drawnPage = "";
  let redrawWanted = false;
  let drawnExample = wizard.example;
  /** Which item of each list is open, by the place of the list. */
  const openItems = new Map<string, number>();
  /** The search text of each long list, by the place of the list. */
  const listQuery = new Map<string, string>();
  const language = languageOf(s);
  /** A label in a sentence. A German noun keeps its capital letter. */
  const lower = (text: string) => (language === "de" ? text : lowerFirst(text));
  /** What to focus after the next redraw of the same page. */
  let focusNext: (() => HTMLElement | null | undefined) | null = null;
  /** Shown once after "Use example values". */
  let notice = "";
  /** Things on the page that follow the values while the user types: messages, item titles. */
  let refreshLive: () => void = () => {};
  /** The outline of the page that is drawn (navigation style outline), or null. */
  let rail: HTMLElement | null = null;
  /** The sections of the step on the page, for the outline behind the button of the focus layout. */
  let pageSections: { title: string; index: number; key?: string }[] = [];
  /** The outline is open on a wide screen. On a narrow screen it is above the card, and closed. */
  let railOpen = win.matchMedia?.("(min-width: 960px)").matches ?? true;

  /**
   * overview: the page with all steps as tiles is on after Start and after "All steps", until the user opens a step
   * (any change of the place of the user opens that place).
   */
  let tiles = true;
  let tilesAt = 0;
  /** overview: the steps that the user finished with Next. A step with values and no problems is done too. */
  const finished = new Set<number>();
  const showTiles = () => {
    showProblems = false;
    tiles = true;
    tilesAt = wizard.cursor;
    redrawWanted = true;
    draw();
  };
  const pageKey = () =>
    !wizard.started
      ? "start"
      : overview && tiles && wizard.cursor === tilesAt
        ? "tiles"
        : wizard.atResult
          ? "result"
          : `step-${wizard.cursor}`;
  /** The width decisions of the page that is drawn: a new width that changes one of them draws the page again. */
  let drawnShape = "";

  const draw = () => {
    const key = pageKey();
    // New example values from the host add or remove a button: the page is built again.
    if (drawnExample !== wizard.example) redrawWanted = true;
    drawnExample = wizard.example;
    // Typing changes the values but must not rebuild the page: the field would lose the cursor.
    if (
      key === drawnPage &&
      !redrawWanted &&
      !first &&
      key.startsWith("step-")
    ) {
      refreshLive();
      return;
    }
    const samePage = key === drawnPage;
    redrawWanted = false;
    drawnPage = key;
    T.reset();
    rail = null;
    pageSections = [];
    drawnShape = shape();
    const current = wizard.atResult ? steps.length : wizard.cursor;
    const card =
      key === "start"
        ? startPage()
        : key === "tiles"
          ? tilesPage()
          : key === "result"
            ? resultPage()
            : stepPage();
    // document: all the steps are in the page, and the step where the user is holds the card.
    // columns: each step is a column, and the step where the user is holds the card (rows in a narrower wizard).
    const page =
      key === "start" || key === "tiles"
        ? card
        : layout === "document" || (columnsOn() && !wideColumns())
          ? documentPage(current, card)
          : columnsOn()
            ? columnsPage(current, card)
            : card;
    // With navigation.style none, "Your answers so far" is under the card: each other style shows what was entered.
    const side =
      key.startsWith("step-") && layout === "card" && navStyle === "none"
        ? soFar()
        : null;
    // Above the card: one button in a narrow wizard, the tabs, or the bar of the overview.
    const nav =
      key === "start" || key === "tiles"
        ? null
        : narrow()
          ? narrowNav(current)
          : tabsOn()
            ? tabsNav(current)
            : overview
              ? overviewBar(current)
              : null;
    fieldColumns();
    const wide =
      columnsOn() && wideColumns() && key !== "start"
        ? " wz-body-cols"
        : cardMax() > 800 || key === "tiles"
          ? " wz-body-wide"
          : "";
    root.replaceChildren(
      ...[
        key === "start" ? null : header(),
        h(
          "div",
          { class: `wz-body${rail ? "" : " wz-body-single"}${wide}` },
          rail,
          h("main", { class: "wz-main" }, nav, page, side),
        ),
      ].filter((x): x is HTMLElement => !!x),
    );
    // tabs that scroll: the tab of the page is in view
    const strip = root.querySelector<HTMLElement>(".wz-tabs.is-strip");
    const here = strip?.querySelector<HTMLElement>("[aria-current]");
    if (strip && here) {
      // measured on the screen: the place of the tab in the strip does not depend on where a host puts the wizard
      const from = strip.getBoundingClientRect().left;
      const tab = here.getBoundingClientRect();
      strip.scrollLeft = Math.max(
        0,
        strip.scrollLeft +
          tab.left -
          from -
          (strip.clientWidth - tab.width) / 2,
      );
    }
    if (samePage) {
      const target = focusNext?.();
      if (target) target.focus();
    } else if (!first) {
      root
        .querySelector<HTMLElement>(".wz-title")
        ?.focus({ preventScroll: true });
      // document (and columns as rows): the steps that are done come before the card, so the card is brought into view
      const card = root.querySelector<HTMLElement>(".wz-doc-here");
      if (card) card.scrollIntoView({ block: "start" });
      else if (root.getBoundingClientRect().top < 0)
        root.scrollIntoView({ block: "start" });
    }
    focusNext = null;
    first = false;
  };
  const redraw = (focus?: () => HTMLElement | null | undefined) => {
    redrawWanted = true;
    if (focus) focusNext = focus;
  };
  /** Draws the page again for a new width. The field with the focus keeps it. */
  /** Draws the page again for a new width: the same control of the same field keeps the focus (the same radio button of a group), with its selected text. */
  const redrawKeep = () => {
    const active = root.ownerDocument.activeElement;
    const box =
      active && root.contains(active) ? active.closest("[data-field]") : null;
    const field = box?.getAttribute("data-field");
    if (field && active) {
      const at = Math.max(
        0,
        [...box!.querySelectorAll(CONTROLS)].indexOf(active),
      );
      const range = selectionOf(active);
      redraw(() => {
        const again =
          root
            .querySelector(`[data-field="${esc(field)}"]`)
            ?.querySelectorAll<HTMLElement>(CONTROLS)[at] ?? null;
        again?.focus();
        setSelection(again, range);
        return null;
      });
    } else redraw();
    draw();
  };
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector);
  const esc = (text: string) => text.replace(/["\\]/g, "\\$&");

  const restart = () => {
    showProblems = false;
    finished.clear();
    tiles = true;
    tilesAt = 0;
    openItems.clear();
    notice = "";
    redrawWanted = true;
    wizard.restart();
  };

  const header = () => {
    const current = wizard.atResult ? steps.length : wizard.cursor;
    return h(
      "header",
      { class: "wz-top" },
      h(
        "div",
        { class: "wz-top-text" },
        logoNode(s?.look, options.images),
        h("h1", { class: "wz-app-title" }, title()),
      ),
      h(
        "div",
        { class: "wz-top-tools" },
        // focus: the outline of the steps is behind a button (with the step bar or the outline as the style)
        layout === "focus" && navStyle !== "none"
          ? routeButton({
              label: L.route,
              count: progressText(current),
              close: L.close,
              content: () => outlineTree(current, pageSections),
            })
          : null,
        h(
          "button",
          {
            type: "button",
            class: "wz-btn wz-btn-ghost wz-btn-sm wz-restart",
            "data-action": "restart",
            onClick: restart,
          },
          icon("restart"),
          L.restart,
        ),
      ),
    );
  };

  // navigation: the step bar above the card (steps), the outline at the left (outline), or neither (none).
  // Without a style, a long form has the outline. "Step 2 of 3" (progress) can be left out.
  // Only the card layout has the step bar or the outline in the page. In the document layout, none takes away
  // the lines of the steps to come.
  const navStyle = s?.navigation?.style ?? "tabs";
  /** overview: the first page shows all steps as tiles, and the steps can be done in any order (not in the document layout). */
  const overview = navStyle === "overview" && layout !== "document";
  /**
   * A wizard less than 480 px wide (a phone, the Teams meeting panel): each style is one button above the card,
   * and the button opens the outline from the bottom. The focus layout has its button in the header, the
   * document layout has the steps in the page, and the overview has its own bar.
   */
  const narrow = () =>
    width.cls === "xs" && layout === "card" && navStyle !== "none" && !overview;
  const tabsOn = () => navStyle === "tabs" && layout === "card" && !narrow();
  const columnsOn = () =>
    navStyle === "columns" && layout === "card" && !narrow();
  /**
   * Columns need 720 px or more, and room for a card of 360 px or more when the columns are folded (a long form in
   * a narrow wizard has not). Else the steps are rows above and below the card.
   */
  const wideColumns = () =>
    (width.cls === "l" || width.cls === "m") &&
    columnsPlan(wizard.atResult ? steps.length : wizard.cursor).card >=
      COL_CARD_MIN;
  /** The tabs scroll sideways from 480 to 719 px, and when a tab would get less than 110 px. */
  const tabsStrip = () =>
    width.cls === "s" ||
    Math.min(width.inner(), 1120) / (steps.length + 0.6) < TAB_MIN;
  /**
   * columns: the room of the card. The card keeps 600 px or more (480 on the result page): first the steps to
   * come fold to thin bars, then the oldest steps that are done.
   */
  const columnsPlan = (current: number) => {
    const atResult = current >= steps.length;
    const total = Math.min(width.inner(), 1440);
    const done = Math.min(current, steps.length);
    // the steps to come and the result
    const later = atResult ? 0 : steps.length - current;
    const least = atResult ? 480 : 600;
    let laterThin = false;
    let folded = 0;
    const room = () =>
      total -
      (done - folded) * (COL.done + COL.gap) -
      folded * (COL.thin + COL.gap) -
      later * ((laterThin ? COL.thin : COL.later) + COL.gap);
    if (room() < least) laterThin = true;
    while (room() < least && folded < done) folded++;
    return { laterThin, folded, card: Math.max(room(), 0) };
  };
  const shape = () => {
    const current = wizard.atResult ? steps.length : wizard.cursor;
    if (tabsOn()) return `tabs:${tabsStrip()}`;
    if (columnsOn()) {
      if (!wideColumns()) return "columns:rows";
      const plan = columnsPlan(current);
      return `columns:${plan.laterThin}:${plan.folded}`;
    }
    return "";
  };
  const showProgress = s?.navigation?.progress !== "none";
  /** "Step 2 of 5", or "5 steps" on the result page. Empty with progress none. */
  const progressText = (current: number) =>
    !showProgress
      ? ""
      : current >= steps.length
        ? fillWords(L.steps, { count: steps.length })
        : `${L.step} ${current + 1} ${L.of} ${steps.length}`;

  /** The mark of a row of the outline: a check mark when the step is done. */
  const rowMark = (done: boolean) =>
    h(
      "span",
      { class: "wz-mk", "aria-hidden": "true" },
      done ? icon("check", 10) : null,
    );
  const rowText = (label: string, sub?: string) =>
    h(
      "span",
      { class: "wz-row-text" },
      h("span", { class: "wz-row-label" }, label),
      sub ? h("span", { class: "wz-row-sub" }, sub) : null,
    );
  const goBackTo = (i: number) => {
    showProblems = false;
    wizard.goTo(i);
  };

  /** Goes to a section of the page: the section is at the top, and its first field has the focus. */
  const goToSection = (blockIndex: number) => {
    const el = find(`.wz-step [data-block-index="${blockIndex}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    // the first field that shows: a field that a showIf hides stays in the page, hidden
    const controls = [
      ...el.querySelectorAll<HTMLElement>("input, select, textarea, button"),
    ];
    controls
      .find(
        (c) =>
          !c.closest("[hidden], [data-off]") &&
          !(c as HTMLInputElement).disabled,
      )
      ?.focus({ preventScroll: true });
  };

  /**
   * The outline of a long form: each step with what was entered, then the result. A step that is done is a button
   * back to it. The step on the page lists its sections; a section is a button to it.
   */
  const outlineTree = (
    current: number,
    sections: { title: string; index: number; key?: string }[] = [],
  ) => {
    const atResult = current >= steps.length;
    const mark = rowMark;
    const nowTag = () => h("span", { class: "wz-row-now" }, L.now);
    const stepItem = (title: string, i: number) => {
      const state = i < current ? "done" : i === current ? "now" : "later";
      const attrs = {
        class: `wz-route-part is-${state}`,
        "data-page": String(i),
      };
      if (state === "done") {
        const summary = wizard.stepSummary(i) || L.nothingEntered;
        return h(
          "li",
          attrs,
          h(
            "button",
            {
              type: "button",
              class: "wz-row",
              "data-goto": String(i),
              title: `${L.change}: ${title}`,
              onClick: () => goBackTo(i),
            },
            mark(true),
            rowText(title, summary),
          ),
        );
      }
      const row = h(
        "div",
        { class: "wz-row", "aria-current": state === "now" ? "step" : null },
        mark(false),
        rowText(title),
        state === "now" ? nowTag() : null,
      );
      if (state === "later" || !sections.length) return h("li", attrs, row);
      // a section that a showIf hides now is hidden here too: the outline in the dialog of the focus layout is made later than the page
      const off = wizard.hidden();
      const list = h(
        "ol",
        null,
        sections.map((sec) =>
          h(
            "li",
            {
              class: "wz-route-line",
              "data-if": sec.key ?? null,
              hidden: !!sec.key && off.has(sec.key),
            },
            h(
              "button",
              {
                type: "button",
                class: "wz-row",
                "data-to-block": String(sec.index),
                onClick: () => goToSection(sec.index),
              },
              mark(false),
              rowText(sec.title),
            ),
          ),
        ),
      );
      return h("li", attrs, row, list);
    };
    const resultItem = h(
      "li",
      {
        class: `wz-route-part is-${atResult ? "now" : "later"}`,
        "data-page": "result",
      },
      h(
        "div",
        { class: "wz-row", "aria-current": atResult ? "step" : null },
        mark(false),
        rowText(L.result),
        atResult ? nowTag() : null,
      ),
    );
    return h(
      "div",
      { class: "wz-route-body" },
      h(
        "ol",
        { class: "wz-tree" },
        steps.map((st, i) => stepItem(st.title, i)),
        resultItem,
      ),
    );
  };

  const outlineRail = (
    current: number,
    sections: { title: string; index: number; key?: string }[] = [],
  ) => {
    const count = progressText(current);
    const head = h(
      "span",
      { class: "wz-route-head" },
      h("span", { class: "wz-route-title" }, L.route),
      count ? h("span", { class: "wz-route-count" }, count) : null,
    );
    return h(
      "nav",
      { class: "wz-route wz-form-route", "aria-label": L.route },
      disclosure(head, outlineTree(current, sections), {
        open: railOpen,
        class: "wz-route-disclosure",
        onToggle: (v) => (railOpen = v),
      }),
    );
  };

  /** The button of a narrow wizard: the step on the page, "Step 2 of 5", and a small bar with the state of each step. */
  const narrowNav = (current: number) =>
    narrowButton({
      here: current >= steps.length ? L.result : steps[current].title,
      where: progressText(current),
      bar: steps.map((_, i) =>
        i < current ? "done" : i === current ? "now" : "later",
      ),
      label: L.route,
      count: progressText(current),
      close: L.close,
      content: () => outlineTree(current, pageSections),
    });

  /** Where a step is, from the step on the page: done, now, or later. */
  const stateOf = (i: number, current: number) =>
    i < current ? "done" : i === current ? "now" : "later";

  /**
   * navigation.style tabs: the steps as tabs across the width, above the card. A tab that is done shows what was
   * entered and goes back to its step. The last tab is the result.
   */
  const tabsNav = (current: number) => {
    const atResult = current >= steps.length;
    const tab = (title: string, i: number) => {
      const state = stateOf(i, current);
      const head = h(
        "span",
        { class: "wz-tab-head" },
        rowMark(state === "done"),
        `${L.step} ${i + 1}`,
      );
      const text = h("span", { class: "wz-tab-title" }, title);
      const sub =
        state === "done"
          ? h(
              "span",
              { class: "wz-tab-sub" },
              wizard.stepSummary(i) || L.nothingEntered,
            )
          : state === "now"
            ? h("span", { class: "wz-tab-sub" }, L.now)
            : null;
      const attrs = {
        class: `wz-tab is-${state}`,
        "data-page": String(i),
        "aria-current": state === "now" ? "step" : null,
      };
      return state === "done"
        ? h(
            "li",
            null,
            h(
              "button",
              {
                ...attrs,
                type: "button",
                "data-goto": String(i),
                title: `${L.change}: ${title}`,
                onClick: () => goBackTo(i),
              },
              head,
              text,
              sub,
            ),
          )
        : h("li", null, h("div", attrs, head, text, sub));
    };
    const result = h(
      "li",
      null,
      h(
        "div",
        {
          class: `wz-tab wz-tab-result is-${atResult ? "now" : "later"}`,
          "data-page": "result",
          "aria-current": atResult ? "step" : null,
        },
        h(
          "span",
          { class: "wz-tab-head" },
          h(
            "span",
            { class: "wz-mk", "aria-hidden": "true" },
            icon("star", 10),
          ),
        ),
        h("span", { class: "wz-tab-title" }, L.result),
        atResult ? h("span", { class: "wz-tab-sub" }, L.now) : null,
      ),
    );
    const nav = h(
      "nav",
      {
        class: `wz-tabs${tabsStrip() ? " is-strip" : ""}`,
        "aria-label": L.route,
      },
      h(
        "ol",
        null,
        steps.map((st, i) => tab(st.title, i)),
        result,
      ),
    );
    nav.style.setProperty("--wz-tab-count", String(steps.length));
    return nav;
  };

  /**
   * navigation.style columns: each step is a column, and the step on the page is the wide column with the card. A
   * step that is done shows what was entered and goes back to its step. When the card would get too little room,
   * the steps to come fold to thin bars, then the oldest steps that are done.
   */
  const columnsPage = (current: number, card: HTMLElement) => {
    const atResult = current >= steps.length;
    const plan = columnsPlan(current);
    const vertical = (text: string) => h("span", { class: "wz-col-vt" }, text);
    const head = (done: boolean, label: string) =>
      h("span", { class: "wz-col-head" }, rowMark(done), label);
    const column = (title: string, i: number) => {
      if (i === current)
        return h("div", { class: "wz-col-here", "data-page": String(i) }, card);
      if (i < current) {
        const summary = wizard.stepSummary(i) || L.nothingEntered;
        const attrs = {
          type: "button",
          "data-goto": String(i),
          "data-page": String(i),
          onClick: () => goBackTo(i),
        };
        if (i < plan.folded)
          return h(
            "button",
            {
              ...attrs,
              class: "wz-col is-done is-thin",
              title: `${title}: ${summary}`,
              "aria-label": `${L.change}: ${title}`,
            },
            rowMark(true),
            vertical(title),
          );
        const answers = wizard.stepAnswers(i);
        return h(
          "button",
          { ...attrs, class: "wz-col is-done", title: `${L.change}: ${title}` },
          head(true, `${L.step} ${i + 1}`),
          h("span", { class: "wz-col-title" }, title),
          answers.length
            ? h(
                "span",
                { class: "wz-col-answers" },
                answers
                  .slice(0, COL_ANSWERS)
                  .map((a) =>
                    h(
                      "span",
                      { class: "wz-col-answer" },
                      h("span", { class: "wz-col-key" }, a.label),
                      h("span", { class: "wz-col-value" }, a.value),
                    ),
                  ),
              )
            : h("span", { class: "wz-col-none" }, L.nothingEntered),
          answers.length > COL_ANSWERS
            ? h(
                "span",
                { class: "wz-col-more" },
                fillWords(L.more, { count: answers.length - COL_ANSWERS }),
              )
            : null,
          h("span", { class: "wz-col-change" }, L.change),
        );
      }
      return plan.laterThin
        ? h(
            "div",
            { class: "wz-col is-later is-thin", "data-page": String(i), title },
            rowMark(false),
            vertical(title),
          )
        : h(
            "div",
            { class: "wz-col is-later", "data-page": String(i) },
            head(false, `${L.step} ${i + 1}`),
            h("span", { class: "wz-col-title" }, title),
          );
    };
    const star = h(
      "span",
      { class: "wz-mk", "aria-hidden": "true" },
      icon("star", 10),
    );
    const result = atResult
      ? h("div", { class: "wz-col-here", "data-page": "result" }, card)
      : plan.laterThin
        ? h(
            "div",
            {
              class: "wz-col is-later is-thin",
              "data-page": "result",
              title: L.result,
            },
            star,
            vertical(L.result),
          )
        : h(
            "div",
            { class: "wz-col is-later", "data-page": "result" },
            h("span", { class: "wz-col-head" }, star),
            h("span", { class: "wz-col-title" }, L.result),
          );
    return h(
      "div",
      { class: "wz-cols-row" },
      steps.map((st, i) => column(st.title, i)),
      result,
    );
  };

  // ---------------------------------------------------------------- overview

  /**
   * overview: a step is done when it has no problems now, and the user finished it with Next or it has values. A
   * step that the user finished and then changed (a required field made empty) is open again.
   */
  const isDone = (i: number) => {
    const p = wizard.problemsOf(i);
    if (p.byLabel.size || p.other.length) return false;
    return finished.has(i) || !!wizard.stepSummary(i);
  };
  /** overview: the next step that is not done, after `from` and then from the start (not `from` itself). The result when all others are done. */
  const nextOpen = (from: number) => {
    for (let k = 1; k < steps.length; k++) {
      const i = (from + k) % steps.length;
      if (!isDone(i)) return i;
    }
    return steps.length;
  };

  /** overview: the first page. All steps as tiles, with their state and what was entered, then the result. */
  const tilesPage = () => {
    refreshLive = () => {};
    const done = steps.map((_, i) => isDone(i));
    const left = done.filter((d) => !d).length;
    const upNext = done.indexOf(false);
    const open = (i: number) => {
      showProblems = false;
      tiles = false;
      if (!wizard.goTo(i)) {
        redrawWanted = true;
        draw();
      }
    };
    const tile = (title: string, i: number) => {
      const d = done[i];
      const state = d
        ? L.stepDone
        : i === upNext
          ? L.stepUpNext
          : L.stepNotStarted;
      const sub = d
        ? wizard.stepSummary(i)
        : (wizard.intro().steps[i]?.needs ?? "");
      return h(
        "li",
        null,
        h(
          "button",
          {
            type: "button",
            class: `wz-tile-step is-${d ? "done" : i === upNext ? "next" : "open"}`,
            "data-open": String(i),
            onClick: () => open(i),
          },
          h(
            "span",
            { class: "wz-tile-head" },
            rowMark(d),
            `${L.step} ${i + 1}`,
            h("span", { class: `wz-pill${d ? " wz-pill-done" : ""}` }, state),
          ),
          h("span", { class: "wz-tile-title" }, title),
          sub ? h("span", { class: "wz-tile-sub" }, sub) : null,
          h(
            "span",
            { class: "wz-tile-go" },
            d ? L.change : L.fillIn,
            icon("chevron", 14),
          ),
        ),
      );
    };
    const result = h(
      "li",
      { class: "wz-tile-result" },
      h(
        "span",
        { class: "wz-tile-head" },
        h("span", { class: "wz-mk", "aria-hidden": "true" }, icon("star", 10)),
        L.result,
      ),
      h(
        "span",
        { class: "wz-tile-title" },
        s?.presentation?.showResult ?? L.showResult,
      ),
      h(
        "span",
        { class: "wz-tile-sub" },
        left === 0
          ? L.allStepsDone
          : left === 1
            ? L.oneStepToGo
            : fillWords(L.stepsToGo, { count: left }),
      ),
      h(
        "button",
        {
          type: "button",
          class: "wz-btn wz-btn-primary",
          "data-action": "show-result",
          disabled: left > 0,
          onClick: () => open(steps.length),
        },
        s?.presentation?.showResult ?? L.showResult,
        icon("chevron"),
      ),
    );
    return h(
      "section",
      { class: "wz-tiles-page", "data-tiles": "" },
      h(
        "div",
        { class: "wz-tiles-head" },
        h("h2", { class: "wz-title", tabindex: "-1" }, L.allSteps),
        h(
          "p",
          { class: "wz-tiles-lead" },
          fillWords(L.overviewLead, {
            done: steps.length - left,
            count: steps.length,
          }),
        ),
      ),
      h(
        "ol",
        { class: "wz-tiles" },
        steps.map((st, i) => tile(st.title, i)),
        result,
      ),
    );
  };

  /** overview: the bar above a step or the result: back to all steps, the place, and a dot for each step. */
  const overviewBar = (current: number) =>
    h(
      "div",
      { class: "wz-overview-bar" },
      h(
        "button",
        {
          type: "button",
          class: "wz-btn wz-btn-ghost wz-btn-sm",
          "data-action": "all-steps",
          onClick: showTiles,
        },
        icon("back"),
        L.allSteps,
      ),
      h(
        "span",
        { class: "wz-overview-where" },
        current >= steps.length
          ? L.result
          : `${progressText(current) || `${L.step} ${current + 1}`} · ${steps[current].title}`,
      ),
      h(
        "span",
        { class: "wz-overview-dots", "aria-hidden": "true" },
        steps.map((_, i) =>
          h("i", {
            class: i === current ? "is-now" : isDone(i) ? "is-done" : "",
          }),
        ),
      ),
    );

  /**
   * The document layout: every step in the page, one below the other, then the result. A step that is done is a
   * row with its title, what was entered and "Change"; a click goes back to it. A step to come is a row with its
   * title and what it needs. The step where the user is holds the card.
   * With `navigation.style: none`, the steps to come (and the result) have no row: the page ends with the card.
   */
  const documentPage = (current: number, card: HTMLElement) => {
    const here = (page: string) =>
      h(
        "li",
        { class: "wz-doc-step is-now wz-doc-here", "data-page": page },
        card,
      );
    const needs = wizard.intro().steps;
    const later = (page: string, label: string, sub?: string) =>
      navStyle === "none"
        ? null
        : h(
            "li",
            { class: "wz-doc-step is-later", "data-page": page },
            h(
              "div",
              { class: "wz-row wz-doc-row" },
              rowMark(false),
              rowText(label, sub),
            ),
          );
    return h(
      "ol",
      { class: "wz-doc wz-doc-steps" },
      steps.map((st, i) => {
        if (i === current) return here(String(i));
        if (i > current) return later(String(i), st.title, needs[i]?.needs);
        return h(
          "li",
          { class: "wz-doc-step is-done", "data-page": String(i) },
          h(
            "button",
            {
              type: "button",
              class: "wz-row wz-doc-row",
              "data-goto": String(i),
              title: `${L.change}: ${st.title}`,
              onClick: () => goBackTo(i),
            },
            rowMark(true),
            rowText(st.title, wizard.stepSummary(i) || L.nothingEntered),
            h("span", { class: "wz-doc-change" }, L.change),
          ),
        );
      }),
      current >= steps.length ? here("result") : later("result", L.result),
    );
  };

  const backButton = () =>
    overview
      ? h(
          "button",
          {
            type: "button",
            class: "wz-btn",
            "data-action": "all-steps",
            title: L.allSteps,
            onClick: showTiles,
          },
          icon("back"),
          h("span", { class: "wz-btn-label" }, L.allSteps),
        )
      : h(
          "button",
          {
            type: "button",
            class: "wz-btn",
            "data-action": "back",
            title: L.back,
            onClick: () => {
              showProblems = false;
              if (wizard.cursor === 0) {
                redrawWanted = true;
                wizard.showStart();
              } else wizard.back();
            },
          },
          icon("back"),
          h("span", { class: "wz-btn-label" }, L.back),
        );

  const exampleButton = (stepIndex?: number) =>
    wizard.hasExample(stepIndex)
      ? h(
          "button",
          {
            type: "button",
            class: "wz-btn wz-btn-ghost",
            "data-action": "example",
            title: wizard.example?.name ?? null,
            onClick: () => {
              showProblems = false;
              notice = L.exampleFilled;
              redrawWanted = true;
              wizard.useExample(stepIndex);
            },
          },
          icon("wand"),
          L.useExample,
        )
      : null;

  // ---------------------------------------------------------------- first screen

  const startPage = () => {
    refreshLive = () => {};
    const intro = wizard.intro();
    const go = () => {
      redrawWanted = true;
      tiles = true;
      tilesAt = wizard.cursor;
      wizard.start();
    };
    return h(
      "article",
      { class: "wz-card wz-start", "data-start": "" },
      h(
        "div",
        { class: "wz-card-body" },
        h(
          "div",
          { class: "wz-start-head" },
          logoNode(s?.look, options.images),
          h("p", { class: "wz-kicker" }, intro.answer),
          h(
            "h1",
            { class: "wz-title wz-title-xl", tabindex: "-1" },
            intro.title,
          ),
          T.block("p", { class: "wz-lead wz-intro" }, intro.lead),
        ),
        steps.length
          ? h(
              "section",
              { class: "wz-start-steps", "aria-label": L.youNeed },
              h("h2", { class: "wz-h3" }, L.youNeed),
              h(
                "ol",
                { class: "wz-plan" },
                intro.steps.map((st, i) =>
                  h(
                    "li",
                    { class: "wz-plan-item" },
                    h(
                      "span",
                      { class: "wz-plan-mark", "aria-hidden": "true" },
                      String(i + 1),
                    ),
                    h(
                      "span",
                      { class: "wz-plan-text" },
                      h("span", { class: "wz-plan-title" }, st.title),
                      st.needs
                        ? h(
                            "span",
                            { class: "wz-plan-needs" },
                            T.line(st.needs),
                          )
                        : null,
                    ),
                  ),
                ),
                h(
                  "li",
                  { class: "wz-plan-item wz-plan-result" },
                  h(
                    "span",
                    { class: "wz-plan-mark", "aria-hidden": "true" },
                    icon("star", 14),
                  ),
                  h(
                    "span",
                    { class: "wz-plan-text" },
                    h("span", { class: "wz-plan-title" }, L.result),
                    h("span", { class: "wz-plan-needs" }, intro.answer),
                  ),
                ),
              ),
            )
          : null,
        h(
          "div",
          { class: "wz-actions wz-start-actions" },
          h(
            "button",
            {
              type: "button",
              class: "wz-btn wz-btn-primary wz-btn-lg",
              "data-action": "start",
              onClick: go,
            },
            steps.length ? L.start : L.showResult,
            icon("chevron"),
          ),
          exampleButton(),
        ),
        h(
          "p",
          { class: "wz-disclaimer" },
          icon("info"),
          h("span", null, disclaimer),
        ),
      ),
    );
  };

  // ---------------------------------------------------------------- a step

  const stepPage = () => {
    const index = wizard.cursor;
    const step = steps[index];
    // overview: the last step that is not done goes to the result
    const last = overview
      ? nextOpen(index) === steps.length
      : index === steps.length - 1;
    const pathOf = (input: string, segments: Segment[]) =>
      FormWizard.engineLabel(input, segments);
    /** Places that can show a message, by the place of the field. */
    const slots = new Map<
      string,
      { el: HTMLElement; control: HTMLElement | null }
    >();
    /** Closed items: they show a mark when a field inside them has a problem. */
    const closed: { path: string; el: HTMLElement }[] = [];
    const live: (() => void)[] = [];
    const other = h("p", {
      class: "wz-alert",
      role: "alert",
      tabindex: "-1",
      hidden: true,
    });
    const inside = (path: string, parent: string) =>
      path.startsWith(`${parent}.`) || path.startsWith(`${parent}[`);

    refreshLive = () => {
      const problems = showProblems
        ? wizard.problemsOf(index)
        : { byLabel: new Map<string, string[]>(), other: [] };
      const rest: string[] = [...problems.other];
      let hidden = false;
      for (const [path, slot] of slots) {
        const messages = (problems.byLabel.get(path) ?? []).map((m) =>
          wizard.fieldMessage(index, path, m),
        );
        slot.el.textContent = messages.join(" ");
        slot.el.hidden = !messages.length;
        if (messages.length) slot.control?.setAttribute("aria-invalid", "true");
        else slot.control?.removeAttribute("aria-invalid");
      }
      for (const item of closed) item.el.classList.remove("has-problem");
      for (const [path, messages] of problems.byLabel) {
        if (slots.has(path)) continue;
        const holders = closed.filter((c) => inside(path, c.path));
        if (holders.length) {
          hidden = true;
          for (const c of holders) c.el.classList.add("has-problem");
        } else
          rest.push(
            ...messages.map((m) => wizard.fieldMessage(index, path, m)),
          );
      }
      other.textContent = [hidden ? L.fixFirst : "", ...rest]
        .filter(Boolean)
        .join(" ");
      other.hidden = !other.textContent;
      for (const fn of live) fn();
    };

    const labelRow = (
      f: FormField,
      text: string,
      id: string,
      forId: string | null,
    ) => {
      const mark =
        f.required === false
          ? h("span", { class: "wz-mark" }, L.optional)
          : f.required === true
            ? h(
                "span",
                { class: "wz-mark wz-mark-required", "aria-hidden": "true" },
                "*",
              )
            : null;
      return forId
        ? h("label", { class: "wz-label", for: forId, id }, text, mark)
        : h("span", { class: "wz-label", id }, text, mark);
    };

    /** Two or a few options side by side, one of them selected. Arrow keys move, as in any group of radio buttons. */
    const segmented = (
      id: string,
      choices: { label: string; value: unknown }[],
      value: unknown,
      set: (v: unknown) => void,
      attrs: Record<string, unknown>,
      display = false,
    ) =>
      h(
        "div",
        // display: segments: the bar is as wide as the field (560 pixels at most), with equal parts that wrap their words
        {
          class: display ? "wz-seg-group wz-display-segments" : "wz-seg-group",
          role: "radiogroup",
          ...attrs,
        },
        choices.map((c, i) => {
          const radio = h("input", {
            type: "radio",
            name: id,
            id: `${id}-${i}`,
            class: "wz-seg-input wz-sr",
            checked: value === c.value,
          });
          radio.addEventListener("change", () => set(c.value));
          return h(
            "label",
            { class: "wz-seg-option", for: `${id}-${i}` },
            radio,
            h("span", { class: "wz-seg-text" }, icon("check", 14), c.label),
          );
        }),
      );

    /**
     * One field. `cell` is for a row editor: no visible label, a select for allowed values, and the
     * message goes to `errors` (the line under the row) when that is given.
     */
    const control = (
      inputName: string,
      f: FormField,
      segments: Segment[],
      labelText: string,
      cell: {
        rowLabel: string;
        errors?: HTMLElement;
        role?: string;
      } | null = null,
    ): HTMLElement => {
      const compact = !!cell;
      const id = uid("wz-f");
      const path = pathOf(inputName, segments);
      const errorId = `${id}-e`;
      // a field without a type in the model: a hint in plain words, when the author gave no help text
      const help = [
        helpOf(f),
        f.hint ??
          (f.kind === "any" && !f.help && !f.placeholder ? L.anyHint : ""),
      ]
        .filter(Boolean)
        .join(" ");
      const helpId = help && !compact ? `${id}-h` : null;
      const value = wizard.getValue(inputName, segments);
      const set = (v: unknown) => wizard.setValue(inputName, segments, v);
      const error = h("p", {
        class: "wz-field-error",
        id: errorId,
        hidden: true,
      });
      const describedBy = [helpId, errorId].filter(Boolean).join(" ");
      const ariaName = cell
        ? cell.rowLabel
          ? `${labelText}, ${cell.rowLabel}`
          : labelText
        : null;
      const name = compact
        ? { "aria-label": ariaName, title: f.hint ?? null }
        : {};
      let input: HTMLElement;
      let grouped = false;
      let half = false;
      /** A one-line text: next to another short field when the card is wide (look.fields: columns). */
      let short = false;
      /** What stands over the control: the search box of a long choice list. */
      let over: HTMLElement | null = null;

      if (f.kind === "choice" && f.display === "segments" && !compact) {
        grouped = true;
        input = segmented(
          id,
          f.choices!,
          value,
          set,
          { "aria-labelledby": `${id}-l`, "aria-describedby": describedBy },
          true,
        );
      } else if (f.kind === "choice" && f.widget === "radio" && !compact) {
        grouped = true;
        // without a display: short choices side by side, else one below the other
        const layout =
          f.display && f.display !== "list"
            ? `wz-radios-${f.display} wz-display-${f.display}`
            : !f.display &&
                f.choices!.length <= 4 &&
                f.choices!.every((c) => c.label.length <= 22)
              ? "wz-radios-cards"
              : "wz-radios-stack";
        const size =
          f.display === "tiles"
            ? 32
            : f.display === "cards"
              ? 24
              : f.display === "chips"
                ? 16
                : 20;
        input = h(
          "div",
          {
            class: `wz-radios ${layout}`,
            role: "radiogroup",
            "aria-labelledby": `${id}-l`,
            "aria-describedby": describedBy,
          },
          f.choices!.map((c, i) => {
            const radio = h("input", {
              type: "radio",
              name: id,
              id: `${id}-${i}`,
              class: "wz-radio",
              checked: value === c.value,
            });
            radio.addEventListener("change", () => set(c.value));
            const mark =
              f.display === "chips" || f.display === "tiles"
                ? h("span", { class: "wz-choice-mark" }, icon("check", 14))
                : null;
            const pic = c.icon
              ? h(
                  "span",
                  { class: "wz-option-icon" },
                  choiceIconNode(c.icon, size, options.images),
                )
              : null;
            // chips are short: no description (as in guided mode)
            const text =
              c.description && f.display !== "chips"
                ? h(
                    "span",
                    { class: "wz-option-text" },
                    h("span", { class: "wz-radio-label" }, c.label),
                    h("span", { class: "wz-option-desc" }, c.description),
                  )
                : h("span", { class: "wz-radio-label" }, c.label);
            const row = h(
              "label",
              { class: "wz-radio-row", for: `${id}-${i}` },
              radio,
              mark,
              pic,
              text,
            );
            if (!c.tip) return row;
            const box = h("div", { class: "wz-choice-row" }, row);
            const t = tip(c.tip, words, {
              name: `${L.help}: ${c.label}`,
              zone: () => box,
            });
            box.append(t.button, t.slot);
            return box;
          }),
        );
      } else if (f.kind === "choice") {
        half = true;
        const select = h(
          "select",
          {
            id,
            class: "wz-input wz-select",
            "aria-describedby": describedBy,
            ...name,
          },
          h("option", { value: "" }, compact ? "" : `${L.choose}…`),
          f.choices!.map((c, i) =>
            h(
              "option",
              { value: String(i), selected: value === c.value },
              c.label,
            ),
          ),
        );
        select.addEventListener("change", () =>
          set(
            select.value === "" ? null : f.choices![Number(select.value)].value,
          ),
        );
        input = select;
        if (!compact && f.choices!.length >= SEARCH_FROM) {
          // a long choice list: a search box over it. The list shows the choices that match.
          const options = Array.from(select.options).slice(1);
          const status = h("span", {
            class: "wz-search-status",
            role: "status",
            hidden: true,
          });
          const box = h("input", {
            type: "search",
            class: "wz-input wz-search",
            placeholder: `${L.search}…`,
            "aria-label": `${L.search}: ${labelText}`,
            autocomplete: "off",
            "data-choice-search": path,
          });
          const hits = () => {
            const q = box.value.trim().toLowerCase();
            return options.filter(
              (o) => !q || o.text.toLowerCase().includes(q),
            );
          };
          box.addEventListener("input", () => {
            const found = hits();
            for (const o of options) {
              // the selected choice stays in the list, so the field does not change by a search
              const show = found.includes(o) || o.selected;
              o.hidden = !show;
              o.disabled = !show;
            }
            const q = box.value.trim();
            status.hidden = !q;
            status.textContent = !q
              ? ""
              : found.length
                ? fillWords(L.shownOf, {
                    count: found.length,
                    total: options.length,
                  })
                : L.noMatch;
          });
          box.addEventListener("keydown", (e: KeyboardEvent) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const found = hits();
            if (box.value.trim() && found.length === 1) {
              select.value = found[0].value;
              set(f.choices![Number(found[0].value)].value);
            }
            select.focus();
          });
          over = h("div", { class: "wz-choice-search" }, box, status);
        }
      } else if (f.kind === "boolean") {
        grouped = true;
        half = true;
        input = segmented(
          id,
          [
            { label: L.yes, value: true },
            { label: L.no, value: false },
          ],
          value === "true" ? true : value === "false" ? false : value,
          set,
          compact
            ? { "aria-label": ariaName }
            : { "aria-labelledby": `${id}-l`, "aria-describedby": describedBy },
        );
      } else if (f.widget === "textarea") {
        const area = h("textarea", {
          id,
          class: "wz-input wz-textarea",
          rows: "3",
          placeholder: f.placeholder,
          "aria-describedby": describedBy,
          ...name,
        });
        area.value =
          value === null || value === undefined
            ? ""
            : typeof value === "string"
              ? value
              : JSON.stringify(value);
        area.addEventListener("input", () => {
          // A field without a type: a number is a number, true and false are yes and no, a list or a map can be written as JSON, all else is text.
          const text = area.value.trim();
          let parsed: unknown = text;
          if (f.kind === "any" && text) {
            try {
              parsed = JSON.parse(text);
            } catch {
              parsed = text;
            }
          }
          set(parsed);
        });
        input = area;
      } else {
        const type =
          f.kind === "date" || f.widget === "date"
            ? "date"
            : f.kind === "time"
              ? "time"
              : f.kind === "datetime"
                ? "datetime-local"
                : "text";
        half = f.kind === "number" || type !== "text";
        short = !half;
        const box = h("input", {
          id,
          class: `wz-input wz-input-${f.kind === "number" ? "number" : type}`,
          type,
          inputmode: f.kind === "number" ? "decimal" : null,
          autocomplete: "off",
          placeholder: f.placeholder,
          "aria-describedby": describedBy,
          "aria-required": f.required ? "true" : null,
          ...name,
        });
        box.value = value === null || value === undefined ? "" : String(value);
        box.addEventListener("input", () => set(box.value));
        input = box;
      }
      slots.set(path, { el: error, control: grouped ? null : input });
      const boxed = f.unit
        ? h(
            "div",
            { class: "wz-input-unit" },
            input,
            h(
              "span",
              { class: "wz-unit", "aria-hidden": compact ? "true" : null },
              f.unit,
            ),
          )
        : input;
      if (cell) {
        if (cell.errors) cell.errors.appendChild(error);
        return h(
          "div",
          {
            class: `wz-cell wz-cell-${f.kind}`,
            role: cell.role ?? null,
            "data-field": path,
            "data-if": f.showIf ? path : null,
          },
          boxed,
          cell.errors ? null : error,
        );
      }
      const label = labelRow(f, labelText, `${id}-l`, grouped ? null : id);
      // the "?" is next to the label, not in it: a click on a label goes to its field
      const tipText = tipOf(f);
      const t = tipText
        ? tip(tipText, words, {
            name: `${L.help}: ${labelText}`,
            zone: (): Element | null => fieldBox,
            prefer: "above",
          })
        : null;
      const fieldBox: HTMLElement = h(
        "div",
        {
          class: `wz-field wz-field-${f.kind}${half ? " wz-field-half" : short ? " wz-field-short" : ""}`,
          "data-field": path,
          "data-if": f.showIf ? path : null,
        },
        t
          ? [h("div", { class: "wz-label-row" }, label, t.button), t.slot]
          : label,
        over,
        boxed,
        help && T.block("p", { class: "wz-field-help", id: helpId }, help),
        error,
      );
      return fieldBox;
    };

    /** The name of a column of a row editor, with the "?" tip of its field. */
    const columnHead = (c: FormField) => {
      const th = h(
        "span",
        {
          class: `wz-row-th wz-cell-${c.kind}`,
          role: "columnheader",
          title: c.hint ?? null,
        },
        c.label,
        c.unit ? h("span", { class: "wz-row-unit" }, c.unit) : null,
      );
      // A table head has no room for help text: the help of the field goes into the tip.
      const text = [c.help, c.tip].filter(Boolean).join("\n\n");
      if (!text) return th;
      const t = tip(text, words, {
        name: `${L.help}: ${c.label}`,
        zone: () => th,
      });
      th.append(t.button, t.slot);
      return th;
    };

    const iconButton = (
      name: string,
      label: string,
      action: string,
      onClick: () => void,
      disabled = false,
    ) =>
      h(
        "button",
        {
          type: "button",
          class: "wz-icon-btn",
          "data-action": action,
          "aria-label": label,
          title: label,
          disabled,
          onClick,
        },
        icon(name),
      );

    /** A list of values or of groups: an empty state, the items, and "Add". */
    const listNode = (
      input: string,
      f: FormField,
      segments: Segment[],
      labelText: string,
      depth: number,
    ): HTMLElement => {
      const path = pathOf(input, segments);
      const raw = wizard.getValue(input, segments);
      const items = Array.isArray(raw) ? raw : [];
      const one = { ...f, list: false };
      const noun = f.itemName ?? lower(L.item);
      const many = lower(labelText);
      // "Add a vehicle" in English. The other languages have no word before the noun here.
      const addText = L.addItem.replace(
        "{item}",
        language === "en" ? withArticle(noun) : noun,
      );
      const at = (i: number) => `${path}[${i + 1}]`;
      const sel = (i: number, rest = "") =>
        `[data-item="${esc(at(i))}"]${rest}`;
      const flat =
        f.kind === "group" &&
        f.children.length > 0 &&
        f.children.length <= ROW_FIELDS_MAX &&
        f.children.every(
          (c) =>
            !c.list &&
            c.kind !== "group" &&
            c.kind !== "any" &&
            c.widget !== "textarea",
        );
      const asRows = flat && rowsFit(rowWidth(f.children), depth);

      const add = () => {
        const i = items.length;
        openItems.set(path, i);
        redraw(
          () =>
            find(sel(i, " :is(input, select, textarea)")) ??
            find(sel(i, " button")),
        );
        wizard.addItem(input, segments);
      };
      const remove = (i: number) => {
        const open = openItems.get(path);
        if (open !== undefined)
          openItems.set(path, open === i ? -1 : open > i ? open - 1 : open);
        redraw(
          () =>
            find(
              sel(
                Math.min(i, items.length - 2),
                " :is(.wz-item-toggle, input, select)",
              ),
            ) ?? find(`[data-list="${esc(path)}"] [data-action="add"]`),
        );
        wizard.removeItem(input, segments, i);
      };
      const duplicate = (i: number) => {
        if (openItems.has(path)) openItems.set(path, i + 1);
        redraw(
          () =>
            find(sel(i + 1, " :is(input, select, textarea)")) ??
            find(sel(i + 1, " button")),
        );
        wizard.duplicateItem(input, segments, i);
      };
      const move = (i: number, to: number, action: string) => {
        if (to < 0 || to >= items.length) return;
        if (openItems.get(path) === i) openItems.set(path, to);
        else if (openItems.get(path) === to) openItems.set(path, i);
        redraw(() => {
          const button = find<HTMLButtonElement>(
            sel(to, ` [data-action="${action}"]`),
          );
          return button && !button.disabled
            ? button
            : find(sel(to, " :is(.wz-item-toggle, input, select)"));
        });
        wizard.moveItem(input, segments, i, to);
      };
      /** An item was dragged to a new place. The open item stays open. */
      const drop = (i: number, to: number) => {
        const open = openItems.get(path);
        if (open !== undefined && open >= 0)
          openItems.set(
            path,
            open === i
              ? to
              : i < open && to >= open
                ? open - 1
                : i > open && to <= open
                  ? open + 1
                  : open,
          );
        redraw(() => find(sel(to, " :is(.wz-item-toggle, input, select)")));
        wizard.moveItem(input, segments, i, to);
      };
      /** Alt+ArrowUp and Alt+ArrowDown move an item, also where there is no button for it. */
      const moveKeys = (i: number) => (e: KeyboardEvent) => {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        // the innermost list takes the keys: a claim moves, not the driver around it
        e.stopPropagation();
        e.preventDefault();
        const to = i + (e.key === "ArrowUp" ? -1 : 1);
        if (to < 0 || to >= items.length) return;
        if (openItems.get(path) === i) openItems.set(path, to);
        const focused = (e.target as HTMLElement | null)
          ?.closest<HTMLElement>("[data-field]")
          ?.getAttribute("data-field");
        const suffix =
          focused && focused.startsWith(at(i))
            ? focused.slice(at(i).length)
            : null;
        redraw(
          () =>
            (suffix !== null
              ? find(
                  `[data-field="${esc(at(to) + suffix)}"] :is(input, select, textarea)`,
                )
              : null) ?? find(sel(to, " :is(.wz-item-toggle, input, select)")),
        );
        wizard.moveItem(input, segments, i, to);
      };

      const listError = h("p", { class: "wz-field-error", hidden: true });
      slots.set(path, { el: listError, control: null });
      const count = h("span", { class: "wz-count" }, String(items.length));
      // a long list: a search box. It hides the items that do not match. The open item stays.
      const searchStatus = h("p", {
        class: "wz-search-status",
        role: "status",
        hidden: true,
      });
      const searchText = (i: number) => {
        const v = wizard.shownValue(input, [...segments, i]);
        const line = wizard.itemLine(f, v, i);
        const own =
          v && typeof v === "object"
            ? Object.values(v as object)
                .filter((x) => x !== null && typeof x !== "object")
                .join(" ")
            : String(v ?? "");
        return `${line.title} ${line.summary} ${own}`.toLowerCase();
      };
      const applySearch = () => {
        const q = (listQuery.get(path) ?? "").trim().toLowerCase();
        const els = Array.from(body.children).filter((el) =>
          el.hasAttribute("data-item"),
        ) as HTMLElement[];
        let shown = 0;
        els.forEach((el, i) => {
          const hit = !q || searchText(i).includes(q);
          el.hidden = !hit && openItems.get(path) !== i;
          if (hit) shown += 1;
        });
        searchStatus.hidden = !q;
        searchStatus.textContent = !q
          ? ""
          : shown
            ? fillWords(L.shownOf, { count: shown, total: els.length })
            : L.noMatch;
      };
      let searchBox: HTMLInputElement | null = null;
      if (items.length >= SEARCH_FROM) {
        searchBox = h("input", {
          type: "search",
          class: "wz-input wz-search",
          placeholder: `${L.search}…`,
          "aria-label": `${L.search}: ${labelText}`,
          autocomplete: "off",
          "data-list-search": path,
        });
        searchBox.value = listQuery.get(path) ?? "";
        searchBox.addEventListener("input", () => {
          listQuery.set(path, searchBox!.value);
          applySearch();
        });
      } else listQuery.delete(path);
      const addButton = (extra = "") =>
        h(
          "button",
          {
            type: "button",
            class: `wz-btn wz-btn-sm wz-add${extra}`,
            "data-action": "add",
            onClick: add,
          },
          icon("plus"),
          addText,
        );
      const listTitle = h(
        depth ? "h4" : "h3",
        { class: "wz-list-title" },
        labelText,
        items.length ? count : null,
        f.required === false
          ? h("span", { class: "wz-mark" }, L.optional)
          : null,
      );
      const listTipText = tipOf(f);
      const listTip = listTipText
        ? tip(listTipText, words, {
            name: `${L.help}: ${labelText}`,
            zone: () => listTitle,
          })
        : null;
      if (listTip) listTitle.append(listTip.button);
      const head = h(
        "div",
        { class: "wz-list-head" },
        listTitle,
        searchBox,
        items.length > 6 ? addButton(" wz-add-top") : null,
      );
      const listHelp = helpOf(f);
      const helpText =
        listHelp || listTip
          ? [
              listTip?.slot,
              listHelp
                ? T.block("p", { class: "wz-field-help" }, listHelp)
                : null,
            ]
          : null;

      let body: HTMLElement;
      if (!items.length) {
        body = h(
          "div",
          { class: "wz-empty" },
          h(
            "p",
            { class: "wz-empty-text" },
            L.noItems.replace("{items}", many),
          ),
          h(
            "button",
            {
              type: "button",
              class: "wz-btn wz-add",
              "data-action": "add",
              onClick: add,
            },
            icon("plus"),
            addText,
          ),
        );
      } else if (f.kind !== "group") {
        // a list of single values: one field for each, in a row with "Remove"
        body = h(
          "ol",
          { class: "wz-values" },
          items.map((_, i) =>
            h(
              "li",
              {
                class: "wz-value-item",
                "data-item": at(i),
                onKeydown: moveKeys(i),
              },
              items.length > 1
                ? h(
                    "span",
                    {
                      class: "wz-row-no wz-value-no",
                      "aria-hidden": "true",
                      "data-drag": "",
                    },
                    String(i + 1),
                  )
                : null,
              control(input, one, [...segments, i], `${labelText} ${i + 1}`, {
                rowLabel: "",
              }),
              iconButton(
                "trash",
                `${L.remove}: ${labelText} ${i + 1}`,
                "remove",
                () => remove(i),
              ),
            ),
          ),
        );
      } else if (asRows) {
        // a small flat group: every item is a row of fields under one row of column names
        const template = `28px ${f.children.map((c) => (c.kind === "boolean" ? "112px" : c.kind === "date" || c.kind === "datetime" ? "minmax(128px, 1.3fr)" : c.kind === "choice" ? `minmax(${c.widget === "select" ? cellWidth(c) : 0}px, 1.3fr)` : c.kind === "number" ? "minmax(0, 1fr)" : "minmax(0, 1.2fr)")).join(" ")} 76px`;
        // set through the style object, not a style attribute: this works under the strict policy of the HTML file
        const grid = <T extends HTMLElement>(el: T): T => {
          el.style.gridTemplateColumns = template;
          return el;
        };
        body = h(
          "div",
          { class: "wz-rows", role: "table", "aria-label": labelText },
          grid(
            h(
              "div",
              { class: "wz-row wz-row-head", role: "row" },
              h(
                "span",
                { class: "wz-row-no", role: "columnheader" },
                h("span", { class: "wz-sr" }, "#"),
              ),
              f.children.map((c) => columnHead(c)),
              h(
                "span",
                { class: "wz-row-tools", role: "columnheader" },
                h("span", { class: "wz-sr" }, L.edit),
              ),
            ),
          ),
          items.map((_, i) => {
            const rowLabel = wizard.itemLine(
              f,
              wizard.shownValue(input, [...segments, i]),
              i,
            ).title;
            const errors = h("div", { class: "wz-row-errors" });
            return grid(
              h(
                "div",
                {
                  class: "wz-row",
                  role: "row",
                  "data-item": at(i),
                  onKeydown: moveKeys(i),
                },
                h(
                  "span",
                  {
                    class: "wz-row-no",
                    role: "cell",
                    "aria-hidden": "true",
                    "data-drag": "",
                  },
                  String(i + 1),
                ),
                f.children.map((c) =>
                  control(
                    input,
                    { ...c, unit: undefined },
                    [...segments, i, c.name],
                    c.label,
                    { rowLabel, errors, role: "cell" },
                  ),
                ),
                h(
                  "span",
                  { class: "wz-row-tools", role: "cell" },
                  iconButton(
                    "copy",
                    `${L.duplicate}: ${rowLabel}`,
                    "duplicate",
                    () => duplicate(i),
                  ),
                  iconButton(
                    "trash",
                    `${L.remove}: ${rowLabel}`,
                    "remove",
                    () => remove(i),
                  ),
                ),
                errors,
              ),
            );
          }),
        );
      } else {
        // items as cards: one line when closed, the fields when open
        const open =
          openItems.get(path) ??
          (items.length === 1 &&
          wizard.itemLine(f, wizard.shownValue(input, [...segments, 0]), 0)
            .empty
            ? 0
            : -1);
        body = h(
          "ol",
          { class: "wz-items" },
          items.map((_, i) => {
            const isOpen = open === i;
            const titleEl = h("span", { class: "wz-item-title" });
            const summaryEl = h("span", { class: "wz-item-summary" });
            const update = () => {
              const line = wizard.itemLine(
                f,
                wizard.shownValue(input, [...segments, i]),
                i,
              );
              titleEl.textContent = line.title;
              summaryEl.textContent = line.summary;
              summaryEl.hidden = !line.summary;
            };
            update();
            const bodyId = uid("wz-item");
            const toggle = h(
              "button",
              {
                type: "button",
                class: "wz-item-toggle",
                "aria-expanded": String(isOpen),
                "aria-controls": isOpen ? bodyId : null,
                onClick: () => {
                  openItems.set(path, isOpen ? -1 : i);
                  redraw(
                    () =>
                      find(
                        sel(
                          i,
                          isOpen
                            ? " .wz-item-toggle"
                            : " .wz-item-body :is(input, select, textarea)",
                        ),
                      ) ?? find(sel(i, " .wz-item-toggle")),
                  );
                  draw();
                },
              },
              h(
                "span",
                { class: "wz-item-no", "aria-hidden": "true", "data-drag": "" },
                String(i + 1),
              ),
              h("span", { class: "wz-item-text" }, titleEl, summaryEl),
              h("span", { class: "wz-item-flag" }, L.hasProblem),
              icon("chevron"),
            );
            const li = h(
              "li",
              {
                class: `wz-item${isOpen ? " is-open" : ""}`,
                "data-item": at(i),
                onKeydown: moveKeys(i),
              },
              h("div", { class: "wz-item-head" }, toggle),
            );
            if (isOpen) {
              live.push(update);
              append(li, [
                h(
                  "div",
                  { class: "wz-item-body", id: bodyId },
                  fieldsNode(input, one, [...segments, i], depth + 1),
                  h(
                    "div",
                    { class: "wz-item-tools" },
                    h(
                      "button",
                      {
                        type: "button",
                        class: "wz-btn wz-btn-sm wz-btn-primary-soft",
                        "data-action": "done",
                        onClick: () => {
                          openItems.set(path, -1);
                          redraw(() => find(sel(i, " .wz-item-toggle")));
                          draw();
                        },
                      },
                      icon("check"),
                      L.done,
                    ),
                    h(
                      "span",
                      { class: "wz-item-tools-right" },
                      iconButton(
                        "up",
                        L.moveUp,
                        "up",
                        () => move(i, i - 1, "up"),
                        i === 0,
                      ),
                      iconButton(
                        "down",
                        L.moveDown,
                        "down",
                        () => move(i, i + 1, "down"),
                        i === items.length - 1,
                      ),
                      iconButton("copy", L.duplicate, "duplicate", () =>
                        duplicate(i),
                      ),
                      iconButton("trash", L.remove, "remove", () => remove(i)),
                    ),
                  ),
                ),
              ]);
            } else closed.push({ path: at(i), el: li });
            return li;
          }),
        );
      }
      if (items.length > 1)
        dragToMove(body, {
          title: L.dragToMove,
          enabled: () => !(listQuery.get(path) ?? "").trim(),
          onMove: drop,
        });
      if (searchBox) applySearch();
      return h(
        "section",
        {
          class: `wz-list-block${depth ? " wz-list-nested" : ""}`,
          "data-field": path,
          "data-list": path,
          "data-if": f.showIf ? path : null,
          "data-mode": !items.length
            ? "empty"
            : asRows
              ? "rows"
              : f.kind === "group"
                ? "cards"
                : "values",
          "data-flat": flat ? String(rowWidth(f.children)) : null,
          "data-depth": String(depth),
        },
        head,
        helpText,
        searchBox ? searchStatus : null,
        body,
        items.length ? addButton() : null,
        listError,
      );
    };

    /** The fields of a group, side by side where they are short. */
    const fieldsNode = (
      input: string,
      f: FormField,
      segments: Segment[],
      depth: number,
    ): HTMLElement => {
      if (f.kind !== "group")
        return h(
          "div",
          { class: "wz-fields" },
          control(input, f, segments, f.label),
        );
      return h(
        "div",
        { class: "wz-fields" },
        f.children.map((c) =>
          fieldNode(input, c, [...segments, c.name], c.label, depth),
        ),
      );
    };

    const fieldNode = (
      input: string,
      f: FormField,
      segments: Segment[],
      labelText: string,
      depth: number,
    ): HTMLElement => {
      if (f.list) return listNode(input, f, segments, labelText, depth);
      if (f.kind === "group") {
        const legend = h("legend", { class: "wz-label" }, labelText);
        const tipText = tipOf(f);
        const t = tipText
          ? tip(tipText, words, {
              name: `${L.help}: ${labelText}`,
              zone: () => legend,
            })
          : null;
        if (t) legend.append(t.button);
        const groupHelp = helpOf(f);
        return h(
          "fieldset",
          {
            class: "wz-group",
            "data-if": f.showIf ? pathOf(input, segments) : null,
          },
          legend,
          t?.slot,
          groupHelp && T.block("p", { class: "wz-field-help" }, groupHelp),
          fieldsNode(input, f, segments, depth + 1),
        );
      }
      return control(input, f, segments, labelText);
    };

    /** The fields that a section of the page shows, by input and name ("" for a whole input). */
    const placed = new Set<string>();
    for (const b of step.blocks ?? [])
      if (b.kind === "section")
        for (const f of b.fields)
          placed.add(`${f.input}\u0000${f.segments.join(".")}`);
    const isPlaced = (input: string, name: string) =>
      placed.has(`${input}\u0000${name}`);

    /**
     * One input of the page, without the fields that a section shows. On a page with more than one input,
     * each input is a part of its own, and an input with fields has a heading (a list or a single value
     * shows its label already). With `only`, the page shows those fields of the input.
     */
    const partNode = (part: FormPart, several: boolean): HTMLElement | null => {
      const r = part.root;
      if (isPlaced(part.input, "")) return null;
      const fields =
        r.kind === "group" && !r.list
          ? r.children.filter(
              (c) =>
                (!part.only || part.only.includes(c.name)) &&
                !isPlaced(part.input, c.name),
            )
          : null;
      if (fields && !fields.length) return null;
      const body = r.list
        ? listNode(part.input, r, [], r.label, 0)
        : !fields
          ? h(
              "div",
              { class: "wz-fields" },
              control(part.input, r, [], r.label),
            )
          : h(
              "div",
              {
                class: "wz-fields",
                "data-if": wizard.inputHasCondition(part.input)
                  ? part.input
                  : null,
              },
              fields.map((c) => fieldNode(part.input, c, [c.name], c.label, 0)),
            );
      if (!several) return body;
      return h(
        "section",
        {
          class: "wz-part",
          "data-input": part.input,
          "data-if":
            fields && wizard.inputHasCondition(part.input) ? part.input : null,
        },
        fields
          ? h("h3", { class: "wz-h3 wz-part-title" }, T.plain(r.label))
          : null,
        body,
      );
    };

    /** A block of the page: a section with its fields, a note, a text or a quote. A block with showIf shows only while its condition is true. */
    const blockNode = (b: FormBlock, blockIndex: number): HTMLElement => {
      const node = (() => {
        if (b.kind !== "section") return textBlockNode(b, T, options.images);
        const one = (f: SectionField) => {
          const el = f.segments.length
            ? fieldNode(f.input, f.field, f.segments, f.field.label, 0)
            : f.field.list
              ? listNode(f.input, f.field, [], f.field.label, 0)
              : control(f.input, f.field, [], f.field.label);
          // a field of an input with `value.showIf` hides with its input
          if (
            f.segments.length &&
            wizard.inputHasCondition(f.input) &&
            !el.hasAttribute("data-if")
          )
            el.setAttribute("data-if", pathOf(f.input, f.segments));
          return el;
        };
        return h(
          "section",
          { class: "wz-part wz-section", "data-section": b.title },
          h("h3", { class: "wz-h3 wz-part-title" }, T.plain(b.title)),
          b.fields.length
            ? h("div", { class: "wz-fields" }, b.fields.map(one))
            : null,
        );
      })();
      node.setAttribute("data-block-index", String(blockIndex));
      if (b.showIf)
        node.setAttribute("data-if", FormWizard.blockKey(index, blockIndex));
      return node;
    };

    /**
     * Fields and blocks with a showIf: hidden while the condition is not true. A cell of a row keeps its place in
     * the row (it is only not visible), so that the columns stay in line.
     */
    live.push(() => {
      const off = wizard.hidden();
      // the sections in the outline follow their sections on the page
      for (const el of [form, rail].flatMap((n) =>
        n ? [...n.querySelectorAll<HTMLElement>("[data-if]")] : [],
      )) {
        const hide = off.has(el.getAttribute("data-if") ?? "");
        if (el.classList.contains("wz-cell"))
          el.toggleAttribute("data-off", hide);
        else el.hidden = hide;
      }
    });

    /** Opens the items that hold the first problem, so that its field is on the page. */
    const openProblem = (): string | null => {
      const paths = [...wizard.problemsOf(index).byLabel.keys()];
      const firstPath = paths[0];
      if (!firstPath) return null;
      for (const m of firstPath.matchAll(/\[(\d+)\]/g))
        openItems.set(firstPath.slice(0, m.index), Number(m[1]) - 1);
      return firstPath;
    };

    const go = () => {
      // A step that is complete draws the next page at once (in wizard.next): that page starts without problems.
      showProblems = false;
      const out = wizard.next();
      if (out.ok) {
        notice = "";
        // overview: the step is done; go on to the next step that is not done, or to the result
        if (overview) {
          finished.add(index);
          wizard.goTo(nextOpen(index));
        }
        return;
      }
      showProblems = true;
      const path = openProblem();
      const target = () =>
        (path
          ? find(`[data-field="${esc(path)}"] :is(input, select, textarea)`)
          : null) ??
        find('[aria-invalid="true"]') ??
        other;
      redraw(target);
      draw();
    };
    const form = h("form", { class: "wz-form", novalidate: true });
    // "Next" does not use the submit of the form. A sandboxed frame without "allow-forms" (Microsoft Teams, some
    // SharePoint web parts) blocks every form submit, and the browser then sends no submit event at all.
    form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("keydown", (e) => {
      // Enter in a field goes to the next step, as a submit would.
      const el = e.target as HTMLElement | null;
      if (
        e.key !== "Enter" ||
        e.defaultPrevented ||
        e.isComposing ||
        e.shiftKey ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return;
      if (
        el?.tagName !== "INPUT" ||
        ["button", "submit", "reset", "file"].includes(
          (el as HTMLInputElement).type,
        )
      )
        return;
      e.preventDefault();
      go();
    });
    // The head before the fields: the glossary marks a term where the user reads it first.
    const head = h(
      "div",
      { class: "wz-step-head" },
      showProgress
        ? h(
            "p",
            { class: "wz-kicker" },
            `${L.step} ${index + 1} ${L.of} ${steps.length}`,
          )
        : null,
      titleWithTip(
        h("h2", { class: "wz-title", tabindex: "-1" }, T.plain(step.title)),
        step.tip,
      ),
      step.intro ? T.block("p", { class: "wz-help" }, step.intro) : null,
    );
    append(form, [
      notice
        ? h(
            "p",
            { class: "wz-notice", role: "status" },
            icon("check"),
            h("span", null, notice),
          )
        : null,
      other,
      // The blocks first, in their order. The fields that no section shows follow.
      (step.blocks ?? []).map(blockNode),
      step.parts.map((part) => partNode(part, step.parts.length > 1)),
      h(
        "div",
        { class: "wz-actions" },
        backButton(),
        h(
          "div",
          { class: "wz-actions-right" },
          exampleButton(index),
          h(
            "button",
            {
              type: "button",
              class: "wz-btn wz-btn-primary",
              "data-action": "next",
              onClick: go,
            },
            last ? L.showResult : L.next,
            icon("chevron"),
          ),
        ),
      ),
    ]);
    const card = h(
      "article",
      { class: "wz-card wz-step", "data-step": step.key },
      h("div", { class: "wz-card-body" }, head, form),
    );
    pageSections = (step.blocks ?? []).flatMap((b, i) =>
      b.kind === "section"
        ? [
            {
              title: b.title,
              index: i,
              key: b.showIf ? FormWizard.blockKey(index, i) : undefined,
            },
          ]
        : [],
    );
    if (navStyle === "outline" && layout === "card" && !narrow())
      rail = outlineRail(index, pageSections);
    refreshLive();
    return card;
  };

  /** The least width of one field in a row editor. A select needs room for its longest choice. */
  const cellWidth = (c: FormField) =>
    c.kind === "boolean"
      ? 112
      : c.widget === "select" && c.choices?.length
        ? Math.min(
            240,
            Math.max(
              88,
              Math.ceil(Math.max(...c.choices.map((o) => o.label.length)) * 7) +
                40,
            ),
          )
        : c.kind === "date" || c.kind === "datetime"
          ? 128
          : c.kind === "number"
            ? 80
            : 88;
  /**
   * True when a row editor with these fields fits the page. Lists inside items have less room.
   * A text and a choice need room for their content: when a row would cut them, each item is a card.
   */
  const rowWidth = (fields: FormField[]) =>
    116 + fields.reduce((sum, c) => sum + 8 + cellWidth(c), 0);
  const rowsFit = (width: number, depth: number) =>
    mainWidth() - 64 - depth * 34 >= width;
  /**
   * The widest card. The document layout, the tabs, the overview and the columns as rows have the card up to
   * 1120 px wide; the outline, none and the focus layout up to 800 px.
   */
  const cardMax = () =>
    layout === "document" ||
    (layout === "card" && ["tabs", "overview", "columns"].includes(navStyle))
      ? 1120
      : 800;
  /** The width of the card, from the width of the wizard. With the outline at the left (a wide screen) or the columns, the card has less room. */
  const mainWidth = () => {
    const inner = width.inner();
    if (
      navStyle === "outline" &&
      layout === "card" &&
      !narrow() &&
      win.innerWidth >= 960
    )
      return Math.min(inner, 1120) - 336;
    if (columnsOn() && wideColumns())
      return columnsPlan(wizard.atResult ? steps.length : wizard.cursor).card;
    return Math.min(inner, cardMax());
  };
  /** look.fields: columns (default) puts a one-line text next to another short field when the card is wide enough. */
  const fieldColumns = () =>
    root.classList.toggle(
      "wz-cols",
      s?.look?.fields !== "single" && mainWidth() >= FIELD_COLUMNS_FROM,
    );

  /** What was entered on the earlier steps, one line for each, with a way back. */
  const soFar = () => {
    if (wizard.cursor === 0) return null;
    return h(
      "aside",
      { class: "wz-sofar", "aria-label": L.soFar },
      h("h3", { class: "wz-h3" }, L.soFar),
      h(
        "ul",
        { class: "wz-sofar-list" },
        steps.slice(0, wizard.cursor).map((st, i) =>
          h(
            "li",
            { class: "wz-sofar-item" },
            h(
              "span",
              { class: "wz-sofar-text" },
              h("span", { class: "wz-sofar-title" }, st.title),
              h(
                "span",
                { class: "wz-sofar-summary" },
                wizard.stepSummary(i) || L.nothingEntered,
              ),
            ),
            h(
              "button",
              {
                type: "button",
                class: "wz-link",
                "data-edit": String(i),
                "aria-label": `${L.change}: ${st.title}`,
                onClick: () => {
                  showProblems = false;
                  wizard.goTo(i);
                },
              },
              L.change,
            ),
          ),
        ),
      ),
    );
  };

  // ---------------------------------------------------------------- result

  const resultPage = () => {
    refreshLive = () => {};
    if (navStyle === "outline" && layout === "card" && !narrow())
      rail = outlineRail(steps.length);
    const r = wizard.result();
    const none = r.value === null;
    const view = (
      path: string[],
      extra: ValueViewOptions = {},
    ): ValueViewOptions => ({
      none: "—",
      yes: L.yes,
      no: L.no,
      showAll: L.showAll,
      showFewer: L.showFewer,
      path,
      format: (p) => wizard.formatOf(p),
      label: (p) => wizard.labelAt(p),
      ...extra,
    });
    const text = (v: unknown, path: string[]) =>
      plainText(v, "—", L.yes, L.no, wizard.formatOf(path) ?? {});
    const decision = r.decision;

    // The answer first.
    const outcome = h(
      "section",
      { class: `wz-outcome wz-outcome-${r.tone}` },
      h(
        "p",
        { class: "wz-kicker" },
        h("span", { class: "wz-proposed" }, L.proposed),
        h("span", null, s?.results?.title ?? decision),
      ),
      titleWithTip(
        h(
          "h2",
          { class: "wz-title", tabindex: "-1" },
          none ? L.noResult : T.plain(r.title),
        ),
        r.tip,
      ),
      none
        ? h("p", { class: "wz-next" }, L.noResultMessage)
        : r.message
          ? T.block("p", { class: "wz-next" }, r.message)
          : null,
    );
    if (!none && r.headline) {
      if (r.headline.fields.length) {
        append(outcome, [
          h(
            "dl",
            { class: "wz-stats" },
            r.headline.fields.map((f, i) =>
              h(
                "div",
                {
                  class: `wz-stat${i === 0 ? " wz-stat-main" : ""}`,
                  "data-key": f.key,
                },
                h("dt", null, f.label),
                h("dd", null, text(f.value, [decision, f.key])),
              ),
            ),
          ),
        ]);
      }
      if (Object.keys(r.headline.rest).length)
        append(outcome, [
          h(
            "div",
            { class: "wz-outcome-more" },
            valueView(r.headline.rest, view([decision])),
          ),
        ]);
    } else if (!none && isStructured(r.value))
      append(outcome, [
        h(
          "div",
          { class: "wz-outcome-more" },
          valueView(r.value, view([decision])),
        ),
      ]);
    else if (!none && r.title !== r.valueText)
      append(outcome, [
        h(
          "p",
          { class: "wz-outcome-value" },
          `${decision}: `,
          h("strong", null, text(r.value, [decision])),
        ),
      ]);

    // Why: one line for each decision, opened on click.
    const openAll = r.why.length <= 4;
    const whyItems = r.why.map((reason) => {
      const structured = isStructured(reason.json);
      const pill = h(
        "span",
        { class: `wz-pill ${reason.valueText ? "wz-pill-value" : ""}` },
        reason.summary || L.noResult,
      );
      const head = [
        h("span", { class: "wz-reason-label" }, reason.label),
        pill,
      ];
      const body = h(
        "div",
        { class: "wz-reason-body" },
        structured && reason.name !== decision
          ? h(
              "div",
              { class: "wz-reason-value" },
              valueView(reason.json, view([reason.name])),
            )
          : null,
        reason.rules
          ? reason.rules.length
            ? h(
                "ul",
                { class: "wz-rules" },
                reason.rules.map((rule) =>
                  h(
                    "li",
                    { class: "wz-rule" },
                    h(
                      "span",
                      { class: "wz-rule-no" },
                      `${L.rule} ${rule.number}`,
                    ),
                    h(
                      "span",
                      { class: "wz-rule-text" },
                      rule.conditions.length
                        ? rule.conditions.flatMap((c, i) => [
                            i ? " · " : "",
                            `${c.label} `,
                            h("code", null, c.test),
                          ])
                        : "—",
                      " → ",
                      rule.outputs.map((o, i) => [
                        i ? ", " : "",
                        h("code", null, o),
                      ]),
                    ),
                    rule.notes.length
                      ? h("span", { class: "wz-muted" }, rule.notes.join(" · "))
                      : null,
                  ),
                ),
              )
            : h("p", { class: "wz-muted" }, L.noRule)
          : null,
        reason.problems.map((p) => h("p", { class: "wz-field-error" }, p)),
      );
      const el = body.childNodes.length
        ? disclosure(head, body, { open: openAll, class: "wz-reason" })
        : h(
            "div",
            { class: "wz-reason wz-reason-plain" },
            h("div", { class: "wz-reason-line" }, head),
          );
      el.setAttribute("data-decision", reason.name);
      return el;
    });

    // Your inputs: closed at first, one block for each step with a way back.
    const inputs = h(
      "div",
      { class: "wz-summary" },
      steps.map((st, i) =>
        h(
          "div",
          { class: "wz-summary-group" },
          h(
            "div",
            { class: "wz-summary-head" },
            h("h4", { class: "wz-h4" }, st.title),
            h(
              "button",
              {
                type: "button",
                class: "wz-link",
                "data-edit": String(i),
                "aria-label": `${L.change}: ${st.title}`,
                onClick: () => wizard.goTo(i),
              },
              L.change,
            ),
          ),
          valueView(wizard.inputDisplay(i), {
            none: L.notGiven,
            yes: L.yes,
            no: L.no,
            showAll: L.showAll,
            showFewer: L.showFewer,
          }),
        ),
      ),
    );

    const parts = exportParts({
      labels: L,
      record: () =>
        formRecord(wizard, { meta: options.meta, date: options.now() }),
      fileName: () =>
        recordFileName(s?.record?.title ?? title(), options.now()),
      print: (s?.export?.explicitActions ?? []).includes("print"),
      ...(submitSetting
        ? {
            submit: {
              setting: submitSetting,
              content: () =>
                formSubmitContent(wizard, {
                  meta: options.meta,
                  date: options.now(),
                }),
              memory: submitMemory,
              now: options.now,
            },
          }
        : {}),
    });

    return h(
      "article",
      {
        class: `wz-card wz-result wz-tone-${r.tone}`,
        "data-result": none ? "" : r.copyKey || r.valueText,
      },
      h(
        "div",
        { class: "wz-card-body" },
        outcome,
        h(
          "p",
          { class: "wz-callout" },
          icon("info"),
          h("span", null, disclaimer),
        ),
        r.problems.length
          ? h(
              "section",
              null,
              h("h3", { class: "wz-h3" }, L.problems),
              h(
                "ul",
                { class: "wz-list wz-problems" },
                r.problems.map((p) => h("li", null, p)),
              ),
            )
          : null,
        whyItems.length
          ? h(
              "section",
              { class: "wz-reasons" },
              h(
                "h3",
                { class: "wz-h3" },
                s?.results?.reasonsTitle ?? L.reasons,
              ),
              h("div", { class: "wz-reason-list" }, whyItems),
            )
          : null,
        steps.length
          ? h(
              "section",
              { class: "wz-inputs" },
              disclosure(
                h("span", { class: "wz-inputs-title" }, L.inputs),
                inputs,
                { class: "wz-inputs-disclosure" },
              ),
            )
          : null,
        h(
          "section",
          { class: "wz-export", "aria-label": L.record },
          parts.note,
          parts.status,
          parts.panel,
        ),
      ),
      h(
        "div",
        {
          class: "wz-result-bar",
          role: "group",
          "aria-label": L.recordActions,
        },
        backButton(),
        parts.buttons,
      ),
    );
  };

  const onResize = () => {
    fieldColumns();
    // the tabs start or stop to scroll, or a column folds: the page is drawn again, and the field keeps the focus
    if (shape() !== drawnShape) return redrawKeep();
    // A list changes between cards and rows when the width crosses its limit.
    for (const el of root.querySelectorAll<HTMLElement>(
      "[data-list][data-flat]",
    )) {
      const mode = el.getAttribute("data-mode");
      if (mode === "empty") continue;
      if (
        (mode === "rows") !==
        rowsFit(
          Number(el.getAttribute("data-flat")),
          Number(el.getAttribute("data-depth")),
        )
      ) {
        redraw();
        draw();
        return;
      }
    }
  };
  const stop = wizard.subscribe(draw);
  redrawWanted = true;
  draw();
  return () => {
    stop();
    width.stop();
    root.replaceChildren();
  };
}
