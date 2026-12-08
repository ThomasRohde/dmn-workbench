/**
 * Turns the guided wizard state into plain view data: the question page, the answer trail, the
 * designs with their checks, and the result. No DOM. The renderer and the record export both use it,
 * so the page and the exported record always say the same.
 */
import { contractOf, isTypedControl, labelsOf, type BlockCopy, type ChoiceDisplay, type Control, type GateState, type GuidedSidecar, type QuestionDef, type TypedControl, type Why } from './types';
import { formatDate, formatNumber } from './format';
import { choiceDisplay } from './choices';
import { textBlockOf, type TextBlock } from './blocks';
import { candidateLabel, isTypedAnswer, resolveBinding, type Answer, type AnswerEvent, type CandidateFinding, type GuidedWizard, type Option, type Step } from './runtime';

const has = (o: object | undefined, k: string): boolean => !!o && Object.prototype.hasOwnProperty.call(o, k);

/** `CHECK_NOT_MET` becomes "Check not met". Used when the sidecar has no text for a code. */
export function humanize(code: string): string {
  const s = code.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return s ? s[0].toUpperCase() + s.slice(1) : code;
}

const DEFAULT_GATE_STATES: Record<GateState, string> = {
  met: 'Met as declared',
  mitigated: 'Change proposed, not proven',
  failed: 'Not met',
  unknown: 'Not sure',
  waiting: 'Not answered',
  skipped: 'Skipped',
};

export function gateStateLabel(sidecar: GuidedSidecar, state: GateState): string {
  return sidecar.trace?.gateStates?.[state] ?? DEFAULT_GATE_STATES[state];
}
export const reasonText = (sidecar: GuidedSidecar, code: string): string => {
  const m = sidecar.results.reasons as Record<string, string> | undefined;
  return has(m, code) ? m![code] : humanize(code);
};
export const openItemText = (sidecar: GuidedSidecar, code: string): string => {
  const m = sidecar.results.openItems as Record<string, string> | undefined;
  return has(m, code) ? m![code] : humanize(code);
};
export const gateLabel = (sidecar: GuidedSidecar, id: string): string => (has(sidecar.gateLabels, id) ? sidecar.gateLabels![id] : id);

/**
 * A question text with `{design}` and `{check}` filled in: the label of the design and the label of the
 * check that the question is about. When the model sends no design or no check, the word "Design" or
 * "Check" of the language takes its place.
 */
export function fillQuestionText(sidecar: GuidedSidecar, text: string, input: Record<string, unknown>, candidateId: string | null, gateId: string | null): string {
  if (!text.includes('{')) return text;
  const L = labelsOf(sidecar);
  // the contract basic has a loop item, `{item}`, in place of the design and the check
  if (contractOf(sidecar) === 'basic') return text.replace(/\{item\}/g, () => (candidateId ? candidateLabel(sidecar, input, candidateId) : L.item));
  return text.replace(/\{(design|check)\}/g, (_all, name: string) =>
    name === 'design' ? (candidateId ? candidateLabel(sidecar, input, candidateId) : L.design) : gateId ? gateLabel(sidecar, gateId) : L.check,
  );
}

/**
 * True when the text names the design (or the loop item of the contract `basic`) or the check with a
 * placeholder: then the page does not repeat it.
 */
export const namesInText = (text: string) => ({ design: text.includes('{design}') || text.includes('{item}'), check: text.includes('{check}') });

/** The stage names in the order they first appear in `questions`. */
export function stagesOf(sidecar: GuidedSidecar): string[] {
  const out: string[] = [];
  for (const q of Object.values(sidecar.questions)) if (!out.includes(q.stage)) out.push(q.stage);
  return out;
}

// ------------------------------------------------------------------ question page

export interface QuestionView {
  key: string;
  stage: string;
  stageIndex: number;
  stages: string[];
  /** The title with `{design}` and `{check}` filled in. */
  title: string;
  /** Which labels the title has, so that the page does not show them again. */
  names: { design: boolean; check: boolean };
  /** Label of the design the question is about, or null. */
  designLabel: string | null;
  /** Label of the check the question is about, or null. */
  gateLabel: string | null;
  /** Rationale and reference: from the check's guidance when the question names a check that has guidance. Null when the sidecar gives none. */
  why: Why | null;
  /** The reference, or an empty text. */
  source: string;
  /** The check text and its conditions (from the check's guidance). */
  check: { text: string; conditions: string[] } | null;
  /** The shared recovery instructions, when the check has `recovery: true`. */
  recovery: { check: string; evidence: string; source: string } | null;
  /** The help text, or an empty text. */
  help: string;
  /** The "?" tip of the question, with `{design}` and `{check}` filled in, or null. */
  tip: string | null;
  lenses: { label: string; guidance?: string }[];
  consider: string[];
  example: string | null;
  /** Evidence advice for the check. Shown in the disclosure. */
  evidence: string | null;
  control: Control;
  /** Contract `basic`: the reason that the model sent with the question (a code of `results.reasons`), shown above the answers. */
  reason: { code: string; text: string } | null;
  /** For `control: number`, `date` or `text`: the box where the user writes the answer. `options` are then the other answers. */
  typed: TypedBox | null;
  options: Option[];
  /**
   * How the choices show: `display` of the sidecar when it fits the options, else `list`. With more
   * answers it is the look of the options of the model; the other answers stay rows.
   */
  display: ChoiceDisplay;
  /** Notes, texts and quotes of the question, above the choices and below them. */
  blocks: { above: TextBlock[]; below: TextBlock[] };
  previousAnswer?: Answer;
}

/** The text blocks of a question: `place: below` goes below the choices, the rest above them. */
function questionBlocks(copies: BlockCopy[] | undefined): { above: TextBlock[]; below: TextBlock[] } {
  const out = { above: [] as TextBlock[], below: [] as TextBlock[] };
  for (const copy of Array.isArray(copies) ? copies : []) {
    const block = copy && typeof copy === 'object' ? textBlockOf(copy) : null;
    if (block) out[copy.place === 'below' ? 'below' : 'above'].push(block);
  }
  return out;
}

/** The box of a typed answer. */
export interface TypedBox {
  kind: TypedControl;
  unit?: string;
  placeholder?: string;
  /** The limits from the sidecar: numbers for `number`, dates (YYYY-MM-DD) for `date`. */
  min?: number | string;
  max?: number | string;
  multiline?: boolean;
}

function typedBox(def: QuestionDef): TypedBox | null {
  if (!isTypedControl(def.control)) return null;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  const limit = (v: unknown) => (def.control === 'number' ? (typeof v === 'number' && Number.isFinite(v) ? v : undefined) : def.control === 'date' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const out: TypedBox = { kind: def.control };
  if (def.control === 'number' && text(def.unit)) out.unit = def.unit;
  if (text(def.placeholder)) out.placeholder = def.placeholder;
  if (limit(def.min) !== undefined) out.min = limit(def.min);
  if (limit(def.max) !== undefined) out.max = limit(def.max);
  if (def.control === 'text' && def.multiline === true) out.multiline = true;
  return out;
}

/** The words of a typed answer: a number with digit groups and the unit, a date in words, or the text. */
export function typedAnswerText(def: QuestionDef, value: number | string): string {
  if (def.control === 'number' && typeof value === 'number') return formatNumber(value, typeof def.unit === 'string' && def.unit.trim() ? { unit: def.unit } : {});
  if (def.control === 'date' && typeof value === 'string') return formatDate(value);
  return String(value);
}

export function questionView(sidecar: GuidedSidecar, step: Step, previousAnswer?: Answer): QuestionView {
  const q = step.result.question!;
  const def = sidecar.questions[q.key];
  const stages = stagesOf(sidecar);
  const guidance = q.gateId && has(sidecar.gateGuidance, q.gateId) ? sidecar.gateGuidance![q.gateId] : null;
  const lenses = (def.displayContext ?? []).includes('comparisonLenses')
    ? step.result.comparisonLenses.map((label) => ({ label, ...(has(def.comparisonGuidance, label) ? { guidance: def.comparisonGuidance![label] } : {}) }))
    : [];
  return {
    key: q.key,
    stage: def.stage,
    stageIndex: stages.indexOf(def.stage),
    stages,
    title: fillQuestionText(sidecar, def.title, step.input, q.candidateId, q.gateId),
    names: namesInText(def.title),
    designLabel: q.candidateId ? candidateLabel(sidecar, step.input, q.candidateId) : null,
    gateLabel: q.gateId ? gateLabel(sidecar, q.gateId) : null,
    why: guidance ? guidance.why : def.why && (def.why.matters || def.why.strategy) ? def.why : null,
    source: (guidance ? guidance.source : def.source) ?? '',
    check: guidance ? { text: guidance.check, conditions: guidance.conditions ?? [] } : null,
    recovery: guidance?.recovery === true && sidecar.recoveryGuidance ? sidecar.recoveryGuidance : null,
    help: (q.gateId && has(def.helpByGate, q.gateId) ? def.helpByGate![q.gateId] : def.help) ?? '',
    tip: typeof def.tip === 'string' && def.tip ? fillQuestionText(sidecar, def.tip, step.input, q.candidateId, q.gateId) : null,
    lenses,
    consider: def.guidance?.consider ?? [],
    example: def.guidance?.example ?? null,
    evidence: guidance ? guidance.evidence : null,
    control: def.control,
    typed: typedBox(def),
    options: step.options,
    display: def.control === 'multiple-or-exclusive'
      ? choiceDisplay(def.display, { labels: step.options.filter((o) => o.source === 'dynamic').map((o) => o.label), multiple: true })
      : isTypedControl(def.control)
        ? 'list'
        : choiceDisplay(def.display ?? (def.control === 'yesno' ? 'segments' : undefined), { labels: step.options.map((o) => o.label) }),
    blocks: questionBlocks(def.blocks),
    // contract basic: the model asks again with a reason, for example after a value that does not fit
    reason: contractOf(sidecar) === 'basic' && step.result.basis ? { code: step.result.basis, text: reasonText(sidecar, step.result.basis) } : null,
    ...(previousAnswer !== undefined ? { previousAnswer } : {}),
  };
}

// ------------------------------------------------------------------ answer trail

export interface TrailEntry {
  /** Index of the event in the log (0 is the first answer). */
  index: number;
  stage: string;
  key: string;
  /** The title with `{design}` and `{check}` filled in. */
  title: string;
  /** Which labels the title has. */
  names: { design: boolean; check: boolean };
  mapLabel: string;
  candidateId: string | null;
  designLabel: string | null;
  gateId: string | null;
  gateLabel: string | null;
  answer: Answer;
  /** The labels of the selected options, in the offered order. */
  answerLabels: string[];
  /** True for answers after the cursor: given before, kept, and not part of the page that is shown. */
  kept: boolean;
  /**
   * True for an answer before the cursor that a later answer before the cursor replaces: the later answer writes
   * to the same place of the input (for example, the model asked the same question again after a value that
   * does not fit). The answer stays in the log, for Back and for replay. Answers to the same question about
   * different loop items or designs write to different places: they never replace each other.
   */
  replaced: boolean;
}

/**
 * The place in the input that an answer writes to, as a path. A later answer whose path is the same, or the start of
 * this path, replaces the answer in the data that the model reads. Null for an answer that adds a design: each one adds a new design.
 */
function writePath(def: QuestionDef, answer: Answer, [, candidateId, gateId]: AnswerEvent['question']): (string | null)[] | null {
  const { bind } = resolveBinding(def, answer);
  switch (bind.op) {
    case 'set':
    case 'setConstant':
      return ['input', bind.field];
    case 'setMapValue':
      return ['input', bind.field, candidateId];
    case 'setCandidate':
      return ['design', candidateId, bind.field];
    case 'setCandidateMapValue':
      return ['design', candidateId, bind.field, gateId];
    default:
      return null;
  }
}

/** True when the path `later` is the same as `earlier`, or the start of it. */
const covers = (later: (string | null)[], earlier: (string | null)[]) => later.length <= earlier.length && later.every((x, i) => x === earlier[i]);

/** All accepted answers with their labels. Entries after the cursor have `kept: true`. */
export function answerTrail(wizard: GuidedWizard): TrailEntry[] {
  const s = wizard.sidecar;
  // only the answers before the cursor are in the data that the page shows
  const paths = wizard.events.slice(0, wizard.cursor).map((e) => (s.questions[e.question[0]] ? writePath(s.questions[e.question[0]], e.answer, e.question) : null));
  const replaced = (index: number) => {
    const own = paths[index];
    return !!own && paths.some((p, j) => j > index && !!p && covers(p, own));
  };
  return wizard.events.map((e, index) => {
    const step = wizard.steps[index];
    const [key, candidateId, gateId] = e.question;
    const def = s.questions[key];
    const ids = isTypedAnswer(e.answer) ? [] : Array.isArray(e.answer) ? e.answer : [e.answer];
    // After addCandidate the design exists only in the next state, so look there for its label.
    const designLabel = candidateId ? candidateLabel(s, step.input, candidateId) : null;
    return {
      index,
      stage: def.stage,
      key,
      title: fillQuestionText(s, def.title, step.input, candidateId, gateId),
      names: namesInText(def.title),
      mapLabel: fillQuestionText(s, def.mapLabel ?? def.title, step.input, candidateId, gateId),
      candidateId,
      designLabel,
      gateId,
      gateLabel: gateId ? gateLabel(s, gateId) : null,
      answer: e.answer,
      answerLabels: isTypedAnswer(e.answer) ? [typedAnswerText(def, e.answer.value)] : ids.map((id) => step.options.find((o) => o.id === id)?.label ?? id),
      kept: index >= wizard.cursor,
      replaced: replaced(index),
    };
  });
}

// ------------------------------------------------------------------ designs and checks

export interface GateView {
  id: string;
  label: string;
  state: GateState;
  stateLabel: string;
}

export interface DesignView {
  candidateId: string;
  label: string;
  status: string;
  statusLabel: string;
  blockingReason: string | null;
  gates: GateView[];
  openItems: { code: string; text: string }[];
  /** Evidence advice for the checks the model wants evidence for. */
  evidence: { gateId: string; label: string; text: string }[];
  /** The model offers this design for comparison. */
  compared: boolean;
  preferred: boolean;
  /** The design relies on a proposed change that is not proven. */
  mitigation: boolean;
  finding: CandidateFinding;
}

function gateState(f: CandidateFinding, id: string): GateState {
  if (f.failedGates.includes(id)) return 'failed';
  if (f.unknownGates.includes(id)) return 'unknown';
  if (f.skippedGates.includes(id)) return 'skipped';
  if (f.mitigationGates.includes(id)) return 'mitigated';
  if (f.evidenceRequiredFor.includes(id)) return 'met';
  return 'waiting';
}

/**
 * The designs with the state of each check, read from the model's findings on the page that is shown.
 * A check is "waiting" when the user selected it or the model asks about it, and the model has no
 * finding for it yet.
 */
export function designViews(wizard: GuidedWizard): DesignView[] {
  const s = wizard.sidecar;
  const step = wizard.current;
  if (!step) return [];
  const result = step.result;
  return result.candidateFindings.map((f) => {
    const ids: string[] = [];
    const selected: string[] = [];
    const add = (id: string | null) => {
      if (id && !ids.includes(id)) ids.push(id);
    };
    wizard.events.slice(0, wizard.cursor).forEach((e) => {
      const [key, candidateId, gateId] = e.question;
      if (candidateId !== f.candidateId) return;
      add(gateId);
      // Checks the user selected for this design in a multi-select question.
      if (s.questions[key].labelsFrom === 'gateLabels' && Array.isArray(e.answer)) selected.push(...e.answer);
    });
    if (result.question?.candidateId === f.candidateId) add(result.question.gateId);
    for (const list of [f.evidenceRequiredFor, f.mitigationGates, f.failedGates, f.unknownGates, f.skippedGates]) list.forEach(add);
    // Selected checks that the model has not asked about yet come last.
    selected.forEach(add);
    const gates = ids.map((id) => {
      const state = gateState(f, id);
      return { id, label: gateLabel(s, id), state, stateLabel: gateStateLabel(s, state) };
    });
    return {
      candidateId: f.candidateId,
      label: candidateLabel(s, step.input, f.candidateId),
      status: f.status,
      statusLabel: reasonText(s, f.status),
      blockingReason: f.blockingReason ? reasonText(s, f.blockingReason) : null,
      gates,
      openItems: f.openItems.map((code) => ({ code, text: openItemText(s, code) })),
      evidence: f.evidenceRequiredFor.filter((id) => has(s.gateGuidance, id)).map((id) => ({ gateId: id, label: gateLabel(s, id), text: s.gateGuidance![id].evidence })),
      compared: result.provisionalCandidateIds.includes(f.candidateId),
      preferred: result.preferredCandidateId === f.candidateId,
      mitigation: f.mitigationGates.length > 0,
      finding: f,
    };
  });
}

// ------------------------------------------------------------------ result

export interface ResultView {
  action: string;
  title: string;
  next: string;
  /** The "?" tip of the result, or null. */
  tip: string | null;
  /** `trace.routeReasons` text for this action, if any. */
  routeReason: string | null;
  basis: { code: string; text: string } | null;
  designs: DesignView[];
  preferred: DesignView | null;
  lenses: string[];
  /** Next steps from `adr.routeActions` for this action. */
  routeActions: string[];
}

export function resultView(wizard: GuidedWizard): ResultView | null {
  const step = wizard.current;
  if (!step || step.result.question) return null;
  const s = wizard.sidecar;
  const r = step.result;
  const copy = s.results[r.action] as { title: string; next: string; tip?: unknown };
  const designs = designViews(wizard);
  return {
    action: r.action,
    title: copy.title,
    next: copy.next,
    tip: typeof copy.tip === 'string' && copy.tip ? copy.tip : null,
    routeReason: has(s.trace?.routeReasons, r.action) ? s.trace!.routeReasons![r.action] : null,
    basis: r.basis ? { code: r.basis, text: reasonText(s, r.basis) } : null,
    designs,
    preferred: designs.find((d) => d.preferred) ?? null,
    lenses: r.comparisonLenses,
    routeActions: has(s.adr?.routeActions, r.action) ? s.adr!.routeActions![r.action] : [],
  };
}
