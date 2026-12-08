/**
 * Path marks for the live preview of the workbench: each text of a drawn wizard page gets the path of
 * its key in the sidecar (`data-src`), for example `questions.amount.help` or `steps[1].fields.age.label`.
 * The workbench uses them to go from a part of the preview to its line in the sidecar, and back.
 *
 * Only the preview of the workbench calls this, after each draw. The built HTML file never does, so it
 * has no marks. A path can name a key that the sidecar does not have yet (a built-in word, a help text
 * that is not written): the workbench then offers to add it. The renderers stay as they are: this file
 * reads their classes and data attributes, and the browser test of the workbench keeps the two in step.
 *
 * The paths have the form of the positions of `parseSidecarYaml`: keys joined with a dot, list places in
 * square brackets (`questions.amount.choices.yes.label`, `steps[0].blocks[2]`).
 */
import type { FormField, FormWizard } from './form';
import { labelsOf, type FormSidecar, type GuidedSidecar, type QuestionDef } from './types';
import { questionView, type QuestionView } from './view';
import { textBlockOf } from './blocks';
import type { GuidedWizard } from './runtime';

/** The attribute with the path of the key in the sidecar. */
export const SOURCE_ATTRIBUTE = 'data-src';
/** The text of the key, when the part shows more than that text (a help text with a hint that the wizard adds). */
export const SOURCE_TEXT_ATTRIBUTE = 'data-src-text';

const has = (o: unknown, k: string): boolean => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
/** `questions` + `amount` gives `questions.amount`; a number is a place in a list: `blocks[2]`. */
export const pathJoin = (base: string, ...keys: (string | number)[]) =>
  keys.reduce<string>((p, k) => (typeof k === 'number' ? `${p}[${k}]` : p ? `${p}.${k}` : k), base);

function mark(el: Element | null | undefined, path: string | null | undefined) {
  if (el && path) el.setAttribute(SOURCE_ATTRIBUTE, path);
}
const all = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];

/** Sets the path marks on the page that `root` shows now. Call it after each draw of the page. */
export function markPage(root: HTMLElement, wizard: GuidedWizard | FormWizard): void {
  try {
    if ('plan' in wizard) markForm(root, wizard);
    else markGuided(root, wizard);
  } catch {
    // the marks are extra: a page without them still works
  }
}

/** A built-in word: in `labels` when the sidecar has it there, else in `presentation` when it is one of its words, else in `labels`. */
function wordPath(sidecar: { labels?: unknown; presentation?: unknown } | null | undefined, key: string, presentation = false): string {
  if (has(sidecar?.labels, key)) return pathJoin('labels', key);
  if (presentation || has(sidecar?.presentation, key)) return pathJoin('presentation', key);
  return pathJoin('labels', key);
}

/** The part of `navigation.parts` with this title, or null. */
function partPath(sidecar: { navigation?: { parts?: { title?: string }[] } } | null | undefined, title: string | null | undefined): string | null {
  const parts = sidecar?.navigation?.parts;
  if (!title || !Array.isArray(parts)) return null;
  const i = parts.findIndex((p) => p?.title === title);
  return i < 0 ? null : `navigation.parts[${i}].title`;
}

/** The common parts of both modes: the title of the wizard, the note at the top, Back and Start again. */
function markFrame(root: HTMLElement, sidecar: GuidedSidecar | FormSidecar | null) {
  mark(root.querySelector('.wz-top .wz-app-title'), 'presentation.title');
  for (const el of all(root, '.wz-disclaimer')) mark(el, 'presentation.disclaimer');
  for (const el of all(root, '[data-action="restart"]')) mark(el, wordPath(sidecar, 'restart', true));
  for (const el of all(root, '[data-action="back"]')) mark(el, wordPath(sidecar, 'back', true));
  // the buttons that go forward: Next or Confirm (guided), Next or Show result (form), Start or Show result (start page of a form)
  for (const el of all(root, '[data-action="confirm"]')) markButton(el, sidecar, ['next', 'confirm']);
  for (const el of all(root, '[data-action="next"]')) markButton(el, sidecar, ['next', 'showResult']);
  for (const el of all(root, '[data-action="start"]')) markButton(el, sidecar, ['start', 'showResult']);
}

/** The built-in words that `presentation` can also hold (see `labelsOf`). */
const PRESENTATION_WORDS = new Set(['back', 'restart', 'next', 'showResult', 'start']);

/** A button with one of some built-in words: the key whose word is the text of the button, else the first key. */
function markButton(el: HTMLElement, sidecar: GuidedSidecar | FormSidecar | null, keys: string[]) {
  const words = labelsOf(sidecar) as unknown as Record<string, string>;
  const text = el.textContent?.trim();
  const key = keys.find((k) => words[k]?.trim() === text) ?? keys[0]!;
  mark(el, wordPath(sidecar, key, PRESENTATION_WORDS.has(key)));
}

/** The text blocks of a sidecar list that the page shows, with their place in the list: a block that cannot show is left out. */
function shownBlocks(list: unknown): { index: number; below: boolean }[] {
  if (!Array.isArray(list)) return [];
  const out: { index: number; below: boolean }[] = [];
  list.forEach((b, index) => {
    if (b && typeof b === 'object' && textBlockOf(b as never)) out.push({ index, below: (b as { place?: unknown }).place === 'below' });
  });
  return out;
}

// ------------------------------------------------------------------ guided mode

function markGuided(root: HTMLElement, wizard: GuidedWizard) {
  const s = wizard.sidecar;
  markFrame(root, s);
  markOutline(root, wizard);
  if (wizard.fatal) return;
  if (wizard.atResult) return markGuidedResult(root, wizard);
  const step = wizard.current;
  const q = step?.result.question;
  if (!step || !q) return;
  const card = root.querySelector<HTMLElement>(`.wz-question[data-question="${CSS.escape(q.key)}"]`);
  if (!card || !s.questions[q.key]) return;
  const v = questionView(s, step, wizard.previousAnswer);
  const def = s.questions[q.key];
  const base = pathJoin('questions', q.key);
  // the guidance of the check, when the question names a check that has guidance
  const gate = q.gateId && has(s.gateGuidance, q.gateId) ? pathJoin('gateGuidance', q.gateId) : null;
  mark(card, base);
  // the help panel of the layout "card" with `look.help: panel` is next to the card, not in it
  const scope = card.closest('.wz-with-panel') ?? card;
  mark(root.querySelector('.wz-intro'), 'presentation.intro');
  // the line above the title: the part of the route (or the stage), or a count from `labels` (navigation.progress)
  const kicker = root.querySelector('.wz-kicker[data-progress]');
  if (kicker) {
    const mode = kicker.getAttribute('data-progress');
    const left = mode === 'model' ? step.result.progress?.remaining ?? null : null;
    const label = mode === 'answers' ? (wizard.cursor === 0 ? 'firstQuestion' : wizard.cursor === 1 ? 'oneAnswerSoFar' : 'answersSoFar')
      : left !== null ? (left <= 1 ? 'lastQuestion' : 'questionsLeft') : null;
    mark(kicker, label ? pathJoin('labels', label) : partPath(s, kicker.textContent?.split(' · ')[0]) ?? pathJoin(base, 'stage'));
  }
  const title = card.querySelector('.wz-title');
  mark(title, pathJoin(base, 'title'));
  markTitleTip(openTip(title?.nextElementSibling), s, v, base, gate);
  markGuidedHelp(scope, s, v, def, base, gate, q.gateId);
  markBlocks(card, def.blocks, base);
  markOptions(card, v, def, base);
}

/**
 * The open "?" tip of the title of a question: its `tip`. With `look.help: tips` the tip also holds "Why we ask"
 * (the heading, why it matters, the strategy) and the source: each part gets its own key, when the parts can be told apart.
 */
function markTitleTip(bubble: Element | null, s: GuidedSidecar, v: QuestionView, base: string, gate: string | null) {
  if (!bubble) return;
  if (!(s.look?.help === 'tips' && v.why)) return mark(bubble, pathJoin(base, 'tip'));
  const own = gate ?? base;
  const parts = [v.tip && pathJoin(base, 'tip'), wordPath(s, 'whyTitle', true), v.why.matters && pathJoin(own, 'why', 'matters'), v.why.strategy && pathJoin(own, 'why', 'strategy')]
    .filter((p): p is string => !!p);
  const blocks = all(bubble, ':scope > :not(.wz-tip-title):not(.wz-tip-note):not(.wz-tip-close)');
  if (blocks.length === parts.length) blocks.forEach((b, i) => mark(b, parts[i]));
  mark(bubble.querySelector(':scope > .wz-tip-note'), pathJoin(own, 'source'));
}

function markGuidedHelp(scope: Element, s: GuidedSidecar, v: QuestionView, def: QuestionDef, base: string, gate: string | null, gateId: string | null) {
  const own = gate ?? base;
  const why = scope.querySelector('.wz-why');
  if (why) {
    mark(why.querySelector(':scope > h3'), wordPath(s, 'whyTitle', true));
    // "why it matters" and "the strategy", in this order (an empty text still has its place)
    if (v.why) all(why, ':scope > :not(h3):not(.wz-source)').forEach((p, i) => i < 2 && mark(p, pathJoin(own, 'why', i === 0 ? 'matters' : 'strategy')));
    const source = why.querySelector('.wz-source');
    mark(source, pathJoin(own, 'source'));
    mark(source?.querySelector('.wz-source-label'), wordPath(s, 'sourceLabel', true));
  }
  const before = scope.querySelector('.wz-before');
  if (before) {
    mark(before.querySelector(':scope > h3'), wordPath(s, 'conditionsTitle', true));
    if (gate) {
      mark(before.querySelector('.wz-check-text'), pathJoin(gate, 'check'));
      all(before, ':scope > ul > li').forEach((li, i) => mark(li, pathJoin(gate, 'conditions', i)));
    }
    mark(before.querySelector('.wz-recovery'), 'recoveryGuidance.check');
    mark(before.querySelector('.wz-help'), gateId && has(def.helpByGate, gateId) ? pathJoin(base, 'helpByGate', gateId) : pathJoin(base, 'help'));
  }
  const lenses = scope.querySelector('.wz-lenses');
  if (lenses) {
    mark(lenses.querySelector(':scope > h3'), wordPath(s, 'lenses'));
    // the name of a lens comes from the model: only its guidance has a key in the sidecar
    all(lenses, '.wz-lens').forEach((el, i) => { const l = v.lenses[i]; if (l) mark(el.querySelector(':scope > dd'), pathJoin(base, 'comparisonGuidance', l.label)); });
  }
  const details = scope.querySelector('.wz-details, .wz-panel-more');
  if (details) {
    mark(details.querySelector(':scope > summary, :scope > .wz-disclosure-button > span'), wordPath(s, 'helpDisclosure', true));
    mark(details.querySelector(':scope > h3'), wordPath(s, 'helpDisclosure', true));
    // the headings come in this order, each one only when it has a text
    const kinds = [v.consider.length && 'consider', v.example && 'example', v.evidence && 'evidence'].filter(Boolean) as ('consider' | 'example' | 'evidence')[];
    all(details, 'h4.wz-h4').forEach((h4, i) => {
      const kind = kinds[i];
      if (!kind) return;
      mark(h4, wordPath(s, kind));
      const next = h4.nextElementSibling;
      if (kind === 'consider') { if (next) all(next, ':scope > li').forEach((li, n) => mark(li, pathJoin(base, 'guidance', 'consider', n))); }
      else if (kind === 'example') mark(next, pathJoin(base, 'guidance', 'example'));
      else if (gate) mark(next, pathJoin(gate, 'evidence'));
    });
  }
}

/** The notes, texts, quotes and pictures of a question or a step: their place in `blocks`, above and below the answers. */
function markBlocks(card: Element, blocks: unknown, base: string) {
  const shown = shownBlocks(blocks);
  const above = shown.filter((b) => !b.below).map((b) => b.index);
  const below = shown.filter((b) => b.below).map((b) => b.index);
  const answers = card.querySelector('.wz-options, .wz-hub');
  const isBelow = (el: Element) => !!answers && !!(answers.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && !answers.contains(el);
  let a = 0, b = 0;
  for (const el of all(card, '[data-block]:not([data-reason])')) {
    const i = isBelow(el) ? below[b++] : above[a++];
    if (i !== undefined) markBlock(el, pathJoin(base, 'blocks', i));
  }
}

/**
 * A note, a text, a quote or a picture: the whole block is its entry of `blocks`, and its words are the keys in that
 * entry, so that a change of the words keeps the other keys of the block (tone, source, alt).
 */
function markBlock(el: Element, path: string) {
  mark(el, path);
  const kind = el.getAttribute('data-block');
  if (kind === 'note') mark(el.querySelector('.wz-note-text'), pathJoin(path, 'note'));
  else if (kind === 'text') mark(el, pathJoin(path, 'text'));
  else if (kind === 'quote') {
    mark(el.querySelector(':scope > blockquote'), pathJoin(path, 'quote'));
    mark(el.querySelector(':scope > figcaption'), pathJoin(path, 'source'));
  } else if (kind === 'picture') mark(el.querySelector(':scope > figcaption'), pathJoin(path, 'caption'));
}

function markOptions(card: Element, v: QuestionView, def: QuestionDef, base: string) {
  for (const el of all(card, '[data-option]')) {
    const id = el.getAttribute('data-option') ?? '';
    const o = v.options.find((x) => x.id === id);
    if (!o) continue;
    let path: string;
    let object = false;
    if (def.control === 'yesno' && o.source === 'choices' && (id === 'yes' || id === 'no')) {
      // the built-in answers of a yes-no question: their words are in `labels`, not in `choices`
      path = pathJoin('labels', id);
    } else if (o.source === 'choices' || o.source === 'extraChoices') {
      const map = (o.source === 'choices' ? def.choices : def.extraChoices) as Record<string, unknown> | undefined;
      path = pathJoin(base, o.source, id);
      object = has(map, id) && typeof map![id] === 'object' && map![id] !== null;
    } else if (def.labelsFrom === 'candidateKinds' || def.labelsFrom === 'gateLabels' || def.labelsFrom === 'itemLabels') {
      path = pathJoin(def.labelsFrom, id);
    } else continue;
    // the whole answer is the choice; its words are the label and the description
    mark(el, path);
    if (object) {
      mark(el.querySelector('.wz-option-label'), pathJoin(path, 'label'));
      mark(el.querySelector('.wz-option-desc'), pathJoin(path, 'description'));
      // an open "?" tip of the answer is next to the row of the answer
      if (o.tip) mark(openTip(el.closest('.wz-option-row')?.nextElementSibling), pathJoin(path, 'tip'));
    }
  }
}

/** The bubble of an open "?" tip in this slot, or null (the bubble is there only while the tip is open). */
function openTip(slot: Element | null | undefined): Element | null {
  return slot?.matches('.wz-tip-slot') ? slot.querySelector(':scope > .wz-tip') : null;
}

/**
 * The route outline, the route board, the parts band and the log of the conversation: the label of each answer
 * line and the title of each part.
 * The label of a line is the `mapLabel` of its question, or, for a question about a check, the label of the check (`gateLabels`).
 */
function markOutline(root: HTMLElement, wizard: GuidedWizard) {
  const s = wizard.sidecar;
  const questionOf = (el: Element): { key: string; gateId: string | null } | undefined => {
    const index = el.getAttribute('data-line');
    if (index !== null) {
      const q = wizard.events[Number(index)]?.question;
      return q ? { key: q[0], gateId: q[2] } : undefined;
    }
    const q = el.classList.contains('is-now') ? wizard.current?.result.question : undefined;
    return q ? { key: q.key, gateId: q.gateId } : undefined;
  };
  for (const li of all(root, '.wz-route-line')) {
    const q = questionOf(li);
    if (q) mark(li.querySelector('.wz-row-label'), q.gateId ? pathJoin('gateLabels', q.gateId) : pathJoin('questions', q.key, 'mapLabel'));
  }
  for (const part of all(root, '.wz-route-part[data-part]')) mark(part.querySelector('.wz-row-label'), partPath(s, part.getAttribute('data-part')));
  // the route board and the parts band: the label of each answer and the title of each part
  for (const el of all(root, ':is(.wz-board-line, .wz-band-chip):is([data-line], .is-now)')) {
    const q = questionOf(el);
    if (q) mark(el.querySelector('.wz-nav-label'), q.gateId ? pathJoin('gateLabels', q.gateId) : pathJoin('questions', q.key, 'mapLabel'));
  }
  for (const part of all(root, ':is(.wz-board-col, .wz-band-part)[data-part]')) mark(part.querySelector('.wz-nav-title'), partPath(s, part.getAttribute('data-part')));
  for (const turn of all(root, '.wz-convo-turn[data-line]')) {
    const q = questionOf(turn);
    if (q) mark(turn.querySelector('.wz-convo-question'), pathJoin('questions', q.key, 'title'));
  }
}

function markGuidedResult(root: HTMLElement, wizard: GuidedWizard) {
  const card = root.querySelector<HTMLElement>('.wz-result[data-result]');
  const action = card?.getAttribute('data-result');
  if (!card || !action || !has(wizard.sidecar.results, action)) return;
  const base = pathJoin('results', action);
  mark(card, base);
  const title = card.querySelector('.wz-title');
  mark(title, pathJoin(base, 'title'));
  mark(openTip(title?.nextElementSibling), pathJoin(base, 'tip'));
  mark(card.querySelector('.wz-next'), pathJoin(base, 'next'));
  for (const el of all(card, '[data-basis]')) mark(el, pathJoin('results', 'reasons', el.getAttribute('data-basis')!));
  for (const el of all(card, '[data-open-item]')) mark(el, pathJoin('results', 'openItems', el.getAttribute('data-open-item')!));
}

// ------------------------------------------------------------------ form mode

function markForm(root: HTMLElement, wizard: FormWizard) {
  const s = (wizard.sidecar ?? null) as FormSidecar | null;
  markFrame(root, s);
  // the outline of the steps: the title of each step that the sidecar has
  for (const el of all(root, '[data-page]')) {
    const i = Number(el.getAttribute('data-page'));
    const ci = Number.isInteger(i) ? wizard.plan.steps[i]?.copyIndex : undefined;
    if (ci !== undefined) mark(el.querySelector('.wz-row-label'), `steps[${ci}].title`);
  }
  const start = root.querySelector<HTMLElement>('[data-start]');
  if (start) {
    mark(start.querySelector('.wz-start-head .wz-title'), 'presentation.title');
    mark(start.querySelector('.wz-start-head .wz-intro'), 'presentation.intro');
    all(start, '.wz-plan-item:not(.wz-plan-result)').forEach((li, i) => {
      const ci = wizard.plan.steps[i]?.copyIndex;
      if (ci !== undefined) {
        mark(li.querySelector('.wz-plan-title'), `steps[${ci}].title`);
        mark(li.querySelector('.wz-plan-needs'), `steps[${ci}].intro`);
      }
    });
    return;
  }
  const result = root.querySelector<HTMLElement>('.wz-result[data-result]');
  if (result) return markFormResult(result, wizard, s);
  const page = root.querySelector<HTMLElement>('.wz-step[data-step]');
  const step = wizard.step;
  if (!page || !step || step.copyIndex === undefined) return;
  const base = `steps[${step.copyIndex}]`;
  const copy = s?.steps?.[step.copyIndex];
  mark(page, base);
  mark(page.querySelector('.wz-step-head .wz-title'), pathJoin(base, 'title'));
  mark(page.querySelector('.wz-step-head .wz-help'), pathJoin(base, 'intro'));
  for (const el of all(page, '[data-block-index]')) {
    const path = pathJoin(base, 'blocks', Number(el.getAttribute('data-block-index')));
    if (el.matches('.wz-section')) {
      mark(el, path);
      mark(el.querySelector(':scope > .wz-part-title'), pathJoin(path, 'section'));
    } else markBlock(el, path);
  }
  // a page with `inputs`: each key of `fields` starts with the name of its input
  const several = Array.isArray(copy?.inputs);
  if (several) for (const el of all(page, '.wz-part[data-input]')) mark(el.querySelector(':scope > .wz-part-title'), pathJoin(base, 'fields', el.getAttribute('data-input')!, 'label'));
  /** The name in `fields` of a field of the engine: `Fleet.vehicles[3].kind` is the field `vehicles.kind` of the input `Fleet`. */
  const fieldName = (label: string): string | null => {
    const part = step.parts.find((p) => label === p.input || label.startsWith(`${p.input}.`) || label.startsWith(`${p.input}[`));
    if (!part) return null;
    const inner = label.slice(part.input.length).replace(/\[\d+\]/g, '').replace(/^\./, '');
    return several ? (inner ? `${part.input}.${inner}` : part.input) : inner || 'value';
  };
  const fieldKey = (label: string): string | null => {
    const name = fieldName(label);
    return name === null ? null : pathJoin(base, 'fields', name);
  };
  const stepIndex = wizard.plan.steps.indexOf(step);
  /** The field of the plan behind a field of the page, for its choices and its help. */
  const fieldOf = (label: string): FormField | undefined => {
    const part = wizard.partAt(stepIndex, label);
    const segments = part ? (wizard.constructor as typeof FormWizard).segmentsOf(part.input, label) : null;
    return part && segments ? wizard.fieldAt(stepIndex, segments, part.input) : undefined;
  };
  const inTips = s?.look?.help === 'tips';
  for (const el of all(page, '[data-field]')) {
    const label = el.getAttribute('data-field') ?? '';
    const name = fieldName(label);
    if (name === null) continue;
    const path = pathJoin(base, 'fields', name);
    mark(el, path);
    const own = (sel: string) => all(el, sel).filter((x) => x.closest('[data-field]') === el);
    for (const x of own('.wz-label, .wz-list-title')) mark(x, pathJoin(path, 'label'));
    for (const x of own('.wz-unit')) mark(x, pathJoin(path, 'unit'));
    const f = fieldOf(label);
    const fieldCopy = (copy?.fields as Record<string, unknown> | undefined)?.[name] as { choices?: Record<string, unknown> } | undefined;
    // the help line: the help of the sidecar, then a hint that the wizard makes (the range of the model, or "Write a number or a text")
    const authored = f?.help && !inTips ? f.help : '';
    for (const x of own('.wz-field-help')) {
      if (authored) {
        mark(x, pathJoin(path, 'help'));
        if (f?.hint) x.setAttribute(SOURCE_TEXT_ATTRIBUTE, authored);
      } else if (f?.kind === 'any' && !f.hint && !f.help && !f.placeholder) mark(x, wordPath(s, 'anyHint'));
      // else: only the range of the model, which has no key in the sidecar
    }
    // the "?" tip of the field, when it is open; with look.help: tips it holds the help first
    const bubble = openTip(own('.wz-label-row')[0]?.nextElementSibling);
    if (bubble && f) {
      const parts = [inTips && f.help ? pathJoin(path, 'help') : null, f.tip ? pathJoin(path, 'tip') : null].filter((p): p is string => !!p);
      const blocks = all(bubble, ':scope > :not(.wz-tip-title):not(.wz-tip-note):not(.wz-tip-close)');
      if (parts.length === 1) mark(bubble, parts[0]);
      else if (blocks.length === parts.length) blocks.forEach((b, i) => mark(b, parts[i]));
    }
    // the answers of a choice: each one has its key in `choices` (a text, or an object with label, description and tip)
    const indexOf = (x: Element) => Number(/-(\d+)$/.exec(x.getAttribute('for') ?? '')?.[1]);
    if (f?.kind === 'choice' && f.choices) {
      for (const x of own('.wz-radio-row, .wz-seg-option')) {
        const c: NonNullable<FormField["choices"]>[number] | undefined = f.choices[indexOf(x)];
        if (!c) continue;
        const key = String(c.value);
        const cp = pathJoin(path, 'choices', key);
        const one = fieldCopy?.choices?.[key];
        mark(x, cp);
        if (one && typeof one === 'object') {
          mark(x.querySelector('.wz-radio-label, .wz-seg-text'), pathJoin(cp, 'label'));
          mark(x.querySelector('.wz-option-desc'), pathJoin(cp, 'description'));
          if (c.tip) mark(openTip(x.closest('.wz-choice-row')?.querySelector(':scope > .wz-tip-slot')), pathJoin(cp, 'tip'));
        }
      }
    }
    // Yes and No of a yes-no field are built-in words
    if (f?.kind === 'boolean') for (const x of own('.wz-seg-option')) { const i = indexOf(x); if (i === 0 || i === 1) mark(x, wordPath(s, i === 0 ? 'yes' : 'no')); }
  }
  // A group of fields (not a list) has no field of the engine: its key is the key of its fields without the last name.
  // It comes after the fields, because its legend and help are inside the field of a list around it.
  const parentOf = (label: string) => label.replace(/(\.[^.[\]]+|\[\d+\])$/, '');
  const groupLabel = (group: Element): string | null => {
    const field = all(group, '[data-field]').find((x) => x.closest('fieldset.wz-group') === group);
    if (field) return parentOf(field.getAttribute('data-field') ?? '') || null;
    const inner = all(group, 'fieldset.wz-group').find((x) => x.parentElement?.closest('fieldset.wz-group') === group);
    const label = inner ? groupLabel(inner) : null;
    return label ? parentOf(label) || null : null;
  };
  for (const group of all(page, 'fieldset.wz-group')) {
    const label = groupLabel(group);
    const path = label ? fieldKey(label) : null;
    if (!path) continue;
    mark(group, path);
    mark(group.querySelector(':scope > legend'), pathJoin(path, 'label'));
    mark(group.querySelector(':scope > .wz-field-help'), pathJoin(path, 'help'));
  }
}

function markFormResult(card: HTMLElement, wizard: FormWizard, s: FormSidecar | null) {
  let key = '';
  try {
    const r = wizard.result();
    key = r.copyKey || r.valueText || '';
  } catch {
    // no result: the card stays without a mark
  }
  const values = s?.results?.values;
  const base = key && has(values, key) ? pathJoin('results', 'values', key) : has(s?.results, 'default') ? 'results.default' : key ? pathJoin('results', 'values', key) : null;
  if (!base) return;
  mark(card, base);
  mark(card.querySelector('.wz-outcome .wz-title'), pathJoin(base, 'title'));
  mark(card.querySelector('.wz-outcome .wz-next'), pathJoin(base, 'message'));
  mark(card.querySelector('.wz-outcome .wz-kicker > span:last-child'), 'results.title');
}
