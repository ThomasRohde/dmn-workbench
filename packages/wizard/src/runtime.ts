/**
 * The guided runtime: no DOM and no dependencies. The DMN model decides what to ask and what the
 * result is; this code keeps the answer log, applies the bindings of the sidecar and replays.
 *
 * Replay rules (from the sidecar specification):
 *  1. Start from `replay.initial`. Before each event is applied, the model is evaluated; the question
 *     identity and the offered options must still fit the event.
 *  2. Resolve and apply the binding, then evaluate again. An invalid event or result is rejected and
 *     the accepted answers stay as they are.
 *  3. Back moves the cursor and keeps later answers. Confirming the same answer again keeps them too.
 *     Scalar answers are compared exactly, multi-select answers without regard to order.
 *  4. A changed answer discards the later answers. The model computes the new route.
 */
import { MAX_TEXT_ANSWER, RESULT_RESERVED_KEYS, contractOf, isTypedControl, labelsOf, type Bind, type Choice, type EngineApi, type EngineModel, type GuidedSidecar, type QuestionDef } from './types';

export const RESERVED_NAMES = ['constructor', 'prototype', '__proto__'];

// ------------------------------------------------------------------ data

export type Intake = Record<string, unknown> & { candidates: Candidate[] };
export type Candidate = Record<string, unknown> & { candidateId: string; kind: string };

export interface QuestionRef {
  key: string;
  /** The design that the question is about. With the contract `basic` it is the loop item (`question.item`). */
  candidateId: string | null;
  /** The check that the question is about. Always null with the contract `basic`. */
  gateId: string | null;
  optionIds: string[] | null;
}

export interface CandidateFinding {
  candidateId: string;
  kind: string;
  status: string;
  blockingReason: string | null;
  scenarioOptions: string[];
  failedGates: string[];
  unknownGates: string[];
  openItems: string[];
  mitigationGates: string[];
  evidenceRequiredFor: string[];
  skippedGates: string[];
}

export interface GuidedResult {
  action: string;
  question: QuestionRef | null;
  modelVersion: string;
  validation: string;
  placementApproval: string;
  candidateFindings: CandidateFinding[];
  provisionalCandidateIds: string[];
  basis: string | null;
  preferredCandidateId: string | null;
  comparisonLenses: string[];
  /** Optional: how many questions the model expects, with the one on the page. For `navigation.progress: model`. */
  progress?: { remaining: number } | null;
}

/** The value that the user wrote, for a question with `control: number`, `date` or `text`. */
export interface TypedAnswer {
  value: number | string;
}
/** The selected option ID, the list of selected IDs, or the value that the user wrote. Never a label. */
export type Answer = string | string[] | TypedAnswer;
export const isTypedAnswer = (a: unknown): a is TypedAnswer => typeof a === 'object' && a !== null && !Array.isArray(a) && Object.keys(a).length === 1 && Object.prototype.hasOwnProperty.call(a, 'value');

export interface AnswerEvent {
  /** `[key, candidateId, gateId]`, with null for a missing ID. */
  question: [string, string | null, string | null];
  answer: Answer;
}

export interface Option {
  id: string;
  label: string;
  description?: string;
  /** A "?" tip from the sidecar. */
  tip?: string;
  /** The name of a built-in icon, from the sidecar. */
  icon?: string;
  /** `choices` and `extraChoices` are fixed choices from the sidecar; `dynamic` options come from the model. */
  source: 'choices' | 'dynamic' | 'extraChoices';
}

/** The state after some answers: the model input, what the model said, and the options of the question. */
export interface Step {
  input: Intake;
  result: GuidedResult;
  options: Option[];
}

export type Evaluate = (input: Intake) => { value?: unknown; problem?: string };
export type Outcome = { ok: true } | { ok: false; problem: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function terminalActions(sidecar: GuidedSidecar): string[] {
  return Object.keys(sidecar.results ?? {}).filter((k) => !RESULT_RESERVED_KEYS.includes(k));
}

// ------------------------------------------------------------------ model evaluation

/** Makes the function that evaluates the intake decision. `model` is the parsed model or the DMN XML text. */
export function createGuidedEvaluator(engine: EngineApi, model: EngineModel | string, sidecar: GuidedSidecar): Evaluate {
  let parsed: EngineModel | undefined;
  let broken: string | undefined;
  if (typeof model === 'string') {
    const read = engine.parseDmn(model);
    parsed = read.model;
    if (!parsed) broken = `The DMN model cannot be read: ${read.issues.map((i) => i.message).join(' ')}`;
  } else parsed = model;
  const instance = parsed ? engine.createEngine(parsed) : undefined;
  const { intakeDecision, intakeInput } = sidecar.model;
  return (input) => {
    if (!instance) return { problem: broken };
    try {
      const run = instance.evaluate({ [intakeInput]: input }, intakeDecision);
      const errors = run.issues.filter((i) => i.severity === 'error');
      if (errors.length) return { problem: errors.map((i) => i.message).join(' ') };
      const decision = Object.values(run.decisions).find((d) => d.name === intakeDecision);
      return { value: decision ? decision.json : run.values[intakeDecision] };
    } catch (e) {
      return { problem: `The model failed: ${e instanceof Error ? e.message : String(e)}` };
    }
  };
}

const FINDING_LISTS = ['scenarioOptions', 'failedGates', 'unknownGates', 'openItems', 'mitigationGates', 'evidenceRequiredFor', 'skippedGates'] as const;

/** Reads what the intake decision returned. Gives a typed result, or the reason why it does not fit the contract. */
export function readGuidedResult(value: unknown, sidecar: GuidedSidecar): { result?: GuidedResult; problem?: string } {
  const fail = (problem: string) => ({ problem });
  if (!isObj(value)) return fail(`the model must return a context with "action", but it returned ${value === null || value === undefined ? 'nothing (null)' : JSON.stringify(value)}.`);
  const v = value;
  if (typeof v.action !== 'string' || !v.action) return fail('the result has no "action" text.');
  const optionalText = (key: string) => v[key] === undefined || v[key] === null || typeof v[key] === 'string';
  const basic = contractOf(sidecar) === 'basic';

  let question: QuestionRef | null = null;
  if (v.action === 'ASK') {
    const q = v.question;
    if (!isObj(q) || typeof q.key !== 'string') return fail('the action is ASK, but "question" has no "key".');
    if (!has(sidecar.questions, q.key)) return fail(`the model asks the question "${q.key}", but "questions" in the sidecar has no such key. The keys are: ${Object.keys(sidecar.questions).join(', ')}.`);
    const ids = basic ? ['item'] : ['candidateId', 'gateId'];
    for (const k of ids) {
      if (q[k] !== undefined && q[k] !== null && typeof q[k] !== 'string') return fail(`"question.${k}" must be a text or null.`);
    }
    if (basic) {
      // a design or a check is the review contract: say where the loop item goes instead
      for (const k of ['candidateId', 'gateId']) {
        if (q[k] !== undefined && q[k] !== null) return fail(`"question.${k}" belongs to the contract review. With "contract: basic" the model sends the loop item in "question.item".`);
      }
    }
    if (q.optionIds !== undefined && q.optionIds !== null && !isTextList(q.optionIds)) return fail('"question.optionIds" must be a list of texts.');
    question = {
      key: q.key,
      candidateId: ((basic ? q.item : q.candidateId) as string | undefined) ?? null,
      gateId: basic ? null : ((q.gateId as string | undefined) ?? null),
      optionIds: (q.optionIds as string[] | undefined) ?? null,
    };
  } else {
    if (!terminalActions(sidecar).includes(v.action)) return fail(`the model returned the action "${v.action}", but "results" in the sidecar has no such entry. The entries are: ${terminalActions(sidecar).join(', ')}.`);
    if (v.question !== null && v.question !== undefined) return fail(`the terminal action "${v.action}" must have "question: null".`);
  }

  if (String(v.modelVersion) !== sidecar.model.version || typeof v.modelVersion !== 'string') {
    return fail(`the model says modelVersion ${JSON.stringify(v.modelVersion ?? null)}, but the sidecar is for version "${sidecar.model.version}" ("model.version").`);
  }
  const progress = readProgress(v.progress);
  if (progress === undefined) return fail('"progress" must be a context with "remaining": a number of 0 or more (the questions still to answer, with the one on the page).');
  if (basic) {
    if (!optionalText('reason')) return fail('"reason" must be a text (a code of "results.reasons") or null.');
    return {
      result: {
        action: v.action,
        question,
        modelVersion: v.modelVersion,
        // the review fields, empty: the contract basic has no designs and no approval
        validation: '',
        placementApproval: '',
        candidateFindings: [],
        provisionalCandidateIds: [],
        basis: (v.reason as string | undefined) || null,
        preferredCandidateId: null,
        comparisonLenses: [],
        progress,
      },
    };
  }
  if (v.validation !== 'SELF_REPORTED') return fail(`"validation" must be SELF_REPORTED, but it is ${JSON.stringify(v.validation ?? null)}.`);
  if (v.placementApproval !== 'OUTSIDE_MODEL') return fail(`"placementApproval" must be OUTSIDE_MODEL, but it is ${JSON.stringify(v.placementApproval ?? null)}.`);
  if (!Array.isArray(v.candidateFindings)) return fail('"candidateFindings" must be a list.');
  for (const [i, f] of v.candidateFindings.entries()) {
    const where = `"candidateFindings[${i + 1}]"`;
    if (!isObj(f)) return fail(`${where} must be a context.`);
    for (const k of ['candidateId', 'kind', 'status']) if (typeof f[k] !== 'string') return fail(`${where} needs a text "${k}".`);
    if (f.blockingReason !== undefined && f.blockingReason !== null && typeof f.blockingReason !== 'string') return fail(`${where}: "blockingReason" must be a text or null.`);
    for (const k of FINDING_LISTS) if (!isTextList(f[k])) return fail(`${where} needs the list "${k}" (it can be empty).`);
  }
  if (!isTextList(v.provisionalCandidateIds)) return fail('"provisionalCandidateIds" must be a list of texts.');
  if (!isTextList(v.comparisonLenses)) return fail('"comparisonLenses" must be a list of texts.');
  if (!optionalText('basis')) return fail('"basis" must be a text or null.');
  if (!optionalText('preferredCandidateId')) return fail('"preferredCandidateId" must be a text or null.');

  return {
    result: {
      action: v.action,
      question,
      modelVersion: v.modelVersion,
      validation: v.validation,
      placementApproval: v.placementApproval,
      candidateFindings: (v.candidateFindings as Record<string, unknown>[]).map((f) => ({
        candidateId: f.candidateId as string,
        kind: f.kind as string,
        status: f.status as string,
        blockingReason: (f.blockingReason as string | undefined) ?? null,
        scenarioOptions: [...(f.scenarioOptions as string[])],
        failedGates: [...(f.failedGates as string[])],
        unknownGates: [...(f.unknownGates as string[])],
        openItems: [...(f.openItems as string[])],
        mitigationGates: [...(f.mitigationGates as string[])],
        evidenceRequiredFor: [...(f.evidenceRequiredFor as string[])],
        skippedGates: [...(f.skippedGates as string[])],
      })),
      provisionalCandidateIds: [...v.provisionalCandidateIds],
      basis: (v.basis as string | undefined) ?? null,
      preferredCandidateId: (v.preferredCandidateId as string | undefined) ?? null,
      comparisonLenses: [...v.comparisonLenses],
      progress,
    },
  };
}

/** `progress` of a result: null when it is not there, undefined when it is not valid. */
function readProgress(value: unknown): GuidedResult['progress'] | undefined {
  if (value === undefined || value === null) return null;
  const raw = isObj(value) ? value.remaining : undefined;
  const remaining = typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
  if (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0) return undefined;
  return { remaining: Math.round(remaining) };
}

/**
 * The result as the contract of the sidecar has it, for a message to a tool: with the contract `basic`
 * only `action`, `question` (with `item`), `modelVersion`, `progress` and `reason`.
 */
export function contractResult(sidecar: GuidedSidecar, result: GuidedResult): Record<string, unknown> {
  if (contractOf(sidecar) !== 'basic') return { ...result };
  const q = result.question;
  return {
    action: result.action,
    question: q ? { key: q.key, item: q.candidateId, optionIds: q.optionIds } : null,
    modelVersion: result.modelVersion,
    ...(result.progress ? { progress: result.progress } : {}),
    ...(result.basis ? { reason: result.basis } : {}),
  };
}

// ------------------------------------------------------------------ options

const findCandidate = (input: Record<string, unknown>, id: string | null): Candidate | undefined =>
  Array.isArray(input.candidates) ? (input.candidates as Candidate[]).find((c) => isObj(c) && c.candidateId === id) : undefined;

/**
 * The label of a design: the label of its kind and its ID, for example "File export (c1)". The part with
 * `repeat.title` in `navigation.parts` can give another form, for example `{kind}` for "File export".
 */
export function candidateLabel(sidecar: GuidedSidecar, input: Record<string, unknown>, candidateId: string): string {
  // the contract basic: a loop item, with its label from "itemLabels"
  if (contractOf(sidecar) === 'basic') return itemLabel(sidecar, candidateId);
  const c = findCandidate(input, candidateId);
  const kind = c ? sidecar.candidateKinds?.[c.kind] ?? c.kind : undefined;
  if (!kind) return candidateId;
  const template = sidecar.navigation?.parts?.find((p) => p.repeat?.title)?.repeat?.title;
  return template ? template.replace(/\{(kind|id)\}/g, (_all, name: string) => (name === 'kind' ? kind : candidateId)) : `${kind} (${candidateId})`;
}

/** The label of a loop item or of an option of the model with the contract `basic`: from `itemLabels`, else the ID. */
export const itemLabel = (sidecar: GuidedSidecar, id: string): string => (sidecar.itemLabels && has(sidecar.itemLabels, id) ? sidecar.itemLabels[id] : id);

const choiceLabel = (c: Choice) => (typeof c === 'string' ? c : c.label);

/**
 * Assembles the options of a question in the order of the specification:
 * `choices`, then the options from the model, then `extraChoices`.
 */
export function assembleOptions(sidecar: GuidedSidecar, question: QuestionRef, input: Record<string, unknown>): { options: Option[]; problem?: string } {
  const def = sidecar.questions[question.key];
  const options: Option[] = [];
  const seen = new Set<string>();
  let problem: string | undefined;
  const push = (o: Option) => {
    if (seen.has(o.id)) problem ??= `the option ID "${o.id}" is offered twice for the question "${question.key}". Option IDs must be unique across "choices", the model's options and "extraChoices".`;
    seen.add(o.id);
    options.push(o);
  };
  const fixed = (source: 'choices' | 'extraChoices') => {
    const m = def[source] ?? {};
    for (const id of Object.keys(m)) {
      const c = m[id];
      push({
        id,
        label: choiceLabel(c),
        source,
        ...(typeof c === 'object' && c.description ? { description: c.description } : {}),
        ...(typeof c === 'object' && c.tip ? { tip: c.tip } : {}),
        ...(typeof c === 'object' && typeof c.icon === 'string' && c.icon ? { icon: c.icon } : {}),
      });
    }
  };
  if (def.control === 'yesno') {
    // the two answers of a yes-no question, in the language of the wizard; they bind true and false
    const L = labelsOf(sidecar);
    push({ id: 'yes', label: L.yes, source: 'choices' });
    push({ id: 'no', label: L.no, source: 'choices' });
  } else if (!isTypedControl(def.control)) fixed('choices');
  if (isTypedControl(def.control)) {
    // the user writes the answer: the options are only the other answers (extraChoices), for example "Not sure yet"
    if (question.optionIds?.length) problem ??= `the model sent "optionIds" for the question "${question.key}", but the user writes the answer of this question (control "${def.control}"). Make the model send no options for it.`;
  } else if (def.choicesFrom) {
    if (!question.optionIds) problem ??= `the question "${question.key}" takes options from the model ("choicesFrom"), but the model sent no "optionIds".`;
    for (const id of question.optionIds ?? []) {
      let label: string | undefined;
      if (def.labelsFrom === 'candidateKinds') label = sidecar.candidateKinds && has(sidecar.candidateKinds, id) ? sidecar.candidateKinds[id] : undefined;
      else if (def.labelsFrom === 'gateLabels') label = sidecar.gateLabels && has(sidecar.gateLabels, id) ? sidecar.gateLabels[id] : undefined;
      else if (def.labelsFrom === 'candidates') label = findCandidate(input, id) ? candidateLabel(sidecar, input, id) : undefined;
      // an item with no label shows its ID: the model can offer items that the sidecar does not know
      else if (def.labelsFrom === 'itemLabels') label = itemLabel(sidecar, id);
      if (label === undefined) {
        problem ??= def.labelsFrom === 'candidates'
          ? `the model offers the design "${id}" for the question "${question.key}", but there is no design with this ID.`
          : `the model offers the option "${id}" for the question "${question.key}", but "${def.labelsFrom}" in the sidecar has no label for it.`;
        label = id;
      }
      push({ id, label, source: 'dynamic' });
    }
  } else if (question.optionIds?.length) {
    // An empty list offers no options, so it is the same as no list. Only a list with options is refused.
    problem ??= `the model sent "optionIds" with ${question.optionIds.length === 1 ? 'an option' : 'options'} (${question.optionIds.map((id) => `"${id}"`).join(', ')}) for the question "${question.key}", but the sidecar does not take them. Add "choicesFrom: question.optionIds" and "labelsFrom" to the question, or make the model send no options for it.`;
  }
  fixed('extraChoices');
  if (!options.length && !isTypedControl(def.control)) problem ??= `the question "${question.key}" has no options to choose from.`;
  return { options, ...(problem ? { problem } : {}) };
}

/** Checks that an ASK result can be shown and answered with this sidecar and this input. Null when fine. */
export function checkAsk(result: GuidedResult, sidecar: GuidedSidecar, input: Record<string, unknown>): string | null {
  const q = result.question;
  if (!q) return null;
  const def = sidecar.questions[q.key];
  const binds: Bind[] = [def.bind];
  for (const source of [def.choices, def.extraChoices]) for (const c of Object.values(source ?? {})) if (typeof c === 'object' && c.bind) binds.push(c.bind);
  for (const b of binds) {
    if (b.op === 'setCandidate' || b.op === 'setCandidateMapValue') {
      if (!q.candidateId) return `the question "${q.key}" writes to a design ("${b.op}"), but the model sent no "candidateId".`;
      if (!findCandidate(input, q.candidateId)) return `the model asks about the design "${q.candidateId}", but there is no design with this ID.`;
    }
    if (b.op === 'setCandidateMapValue') {
      if (!q.gateId) return `the question "${q.key}" writes an answer for a check ("setCandidateMapValue"), but the model sent no "gateId".`;
      if (RESERVED_NAMES.includes(q.gateId)) return `the check ID "${q.gateId}" is a reserved object name and cannot be used.`;
    }
    if (b.op === 'setMapValue') {
      if (!q.candidateId) return `the question "${q.key}" writes an answer for a loop item ("setMapValue"), but the model sent no "question.item".`;
      if (RESERVED_NAMES.includes(q.candidateId)) return `the item "${q.candidateId}" is a reserved object name and cannot be used.`;
    }
  }
  return assembleOptions(sidecar, q, input).problem ?? null;
}

// ------------------------------------------------------------------ answers and bindings

/** What is wrong with a typed value: no value, not a number or a date, out of the limits, or too long. */
export type TypedProblem = 'empty' | 'number' | 'date' | 'min' | 'max' | 'long';

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/;
/** True for a real date written as YYYY-MM-DD. */
export function isDateValue(v: unknown): v is string {
  const m = typeof v === 'string' ? DATE_TEXT.exec(v) : null;
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/**
 * Checks the value of a typed answer against the control and the limits of the question (`min`, `max`).
 * A text is trimmed. The page and the answer log use the same rules.
 */
export function checkTypedValue(def: QuestionDef, value: unknown): { value?: number | string; problem?: TypedProblem } {
  if (def.control === 'number') {
    if (value === null || value === undefined || value === '') return { problem: 'empty' };
    if (typeof value !== 'number' || !Number.isFinite(value)) return { problem: 'number' };
    if (typeof def.min === 'number' && value < def.min) return { problem: 'min' };
    if (typeof def.max === 'number' && value > def.max) return { problem: 'max' };
    return { value };
  }
  if (def.control === 'date') {
    if (value === null || value === undefined || value === '') return { problem: 'empty' };
    if (!isDateValue(value)) return { problem: 'date' };
    if (isDateValue(def.min) && value < def.min) return { problem: 'min' };
    if (isDateValue(def.max) && value > def.max) return { problem: 'max' };
    return { value };
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return { problem: 'empty' };
  if (text.length > MAX_TEXT_ANSWER) return { problem: 'long' };
  return { value: text };
}

/** The problem of a typed value in plain English, for the answer log and the tools. The page uses the words of its language. */
function typedProblemText(def: QuestionDef, problem: TypedProblem): string {
  switch (problem) {
    case 'empty':
      return 'The answer is empty.';
    case 'number':
      return 'The answer must be a number.';
    case 'date':
      return 'The answer must be a date, written as YYYY-MM-DD.';
    case 'min':
      return `The answer must be ${String(def.min)} or ${def.control === 'date' ? 'later' : 'more'}.`;
    case 'max':
      return `The answer must be ${String(def.max)} or ${def.control === 'date' ? 'earlier' : 'less'}.`;
    case 'long':
      return `The answer is longer than ${MAX_TEXT_ANSWER} characters.`;
  }
}

/** True when two answers are the same: scalars exactly, lists without regard to order. */
export function sameAnswer(a: Answer, b: Answer): boolean {
  if (isTypedAnswer(a) || isTypedAnswer(b)) return isTypedAnswer(a) && isTypedAnswer(b) && a.value === b.value;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));
  }
  return a === b;
}

/** Checks an answer against the control and the offered options. Gives the answer in the offered order. */
export function validateAnswer(def: QuestionDef, options: Option[], answer: unknown): { answer?: Answer; problem?: string } {
  const offered = (id: unknown) => options.find((o) => o.id === id);
  if (isTypedControl(def.control)) {
    if (isTypedAnswer(answer)) {
      const checked = checkTypedValue(def, answer.value);
      return checked.problem ? { problem: typedProblemText(def, checked.problem) } : { answer: { value: checked.value! } };
    }
    if (typeof answer === 'string' && offered(answer)) return { answer };
    return { problem: `Write the answer as { value: ... }${options.length ? `, or choose one of the other answers (${options.map((o) => `"${o.id}"`).join(', ')})` : ''}.` };
  }
  if (isTypedAnswer(answer)) return { problem: 'This question has options. The answer must be an option ID.' };
  if (typeof answer === 'string') {
    const o = offered(answer);
    if (!o) return { problem: `"${answer}" is not one of the offered options.` };
    if (def.control === 'multiple-or-exclusive' && o.source === 'dynamic') return { problem: 'Select the options that apply and confirm, or choose one of the other answers.' };
    return { answer };
  }
  if (Array.isArray(answer)) {
    if (def.control !== 'multiple-or-exclusive') return { problem: 'Choose one option.' };
    if (!answer.length) return { problem: 'Nothing is selected. Select at least one option, or choose one of the other answers.' };
    if (new Set(answer).size !== answer.length) return { problem: 'An option is selected twice.' };
    for (const id of answer) {
      const o = typeof id === 'string' ? offered(id) : undefined;
      if (!o) return { problem: `"${String(id)}" is not one of the offered options.` };
      if (o.source !== 'dynamic') return { problem: `"${o.label}" cannot be combined with other options. Choose it on its own.` };
    }
    return { answer: options.filter((o) => answer.includes(o.id)).map((o) => o.id) };
  }
  return { problem: 'The answer must be an option ID or a list of option IDs.' };
}

/** Finds the binding and the value to bind for a valid answer. */
export function resolveBinding(def: QuestionDef, answer: Answer): { bind: Bind; value: unknown } {
  if (isTypedAnswer(answer)) return { bind: def.bind, value: answer.value };
  // Yes and No of a yes-no question bind true and false. Other answers (extraChoices) bind as usual.
  if (def.control === 'yesno' && (answer === 'yes' || answer === 'no') && !(def.extraChoices && has(def.extraChoices, answer))) return { bind: def.bind, value: answer === 'yes' };
  if (typeof answer === 'string') {
    const choice = (def.choices && has(def.choices, answer) ? def.choices[answer] : undefined) ?? (def.extraChoices && has(def.extraChoices, answer) ? def.extraChoices[answer] : undefined);
    if (choice !== undefined) {
      if (typeof choice === 'object') {
        // An explicit `false` (or null) is a value. Only a missing key means "bind the choice ID".
        return { bind: choice.bind ?? def.bind, value: has(choice, 'value') ? choice.value : answer };
      }
      return { bind: def.bind, value: answer };
    }
  }
  return { bind: def.bind, value: answer };
}

function setOwn(target: Record<string, unknown>, key: string, value: unknown) {
  if (typeof key !== 'string' || RESERVED_NAMES.includes(key)) throw new Error(`"${key}" is a reserved object name and cannot be written.`);
  // defineProperty always makes an own data property. It never reaches a setter on the prototype.
  Object.defineProperty(target, key, { value: clone(value), enumerable: true, writable: true, configurable: true });
}

/** Applies a binding to a copy of the input and returns the copy. Throws an Error with a plain text when it cannot. */
export function applyBinding(input: Intake, bind: Bind, value: unknown, question: QuestionRef): Intake {
  const next = clone(input);
  const candidate = () => {
    const c = findCandidate(next, question.candidateId);
    if (!question.candidateId || !c) throw new Error(`The binding "${bind.op}" needs a design, but the question names ${question.candidateId ? `the unknown design "${question.candidateId}"` : 'no design'}.`);
    return c;
  };
  switch (bind.op) {
    case 'set':
      setOwn(next, bind.field, value);
      break;
    case 'setConstant':
      setOwn(next, bind.field, bind.value);
      break;
    case 'addCandidate': {
      if (typeof value !== 'string') throw new Error('The binding "addCandidate" needs one selected kind.');
      if (!Array.isArray(next.candidates)) throw new Error('The input has no "candidates" list.');
      let n = next.candidates.length + 1;
      while (next.candidates.some((c) => c.candidateId === `c${n}`)) n++;
      const design = {} as Candidate;
      setOwn(design, 'candidateId', `c${n}`);
      setOwn(design, 'kind', value);
      next.candidates.push(design);
      break;
    }
    case 'setCandidate':
      setOwn(candidate(), bind.field, value);
      break;
    case 'setCandidateMapValue': {
      const c = candidate();
      if (!question.gateId) throw new Error('The binding "setCandidateMapValue" needs a check ID, but the question names no check.');
      if (!has(c, bind.field) || !isObj(c[bind.field])) setOwn(c, bind.field, {});
      setOwn(c[bind.field] as Record<string, unknown>, question.gateId, value);
      break;
    }
    case 'setMapValue': {
      if (!question.candidateId) throw new Error('The binding "setMapValue" needs a loop item, but the model sent no "question.item".');
      if (!has(next, bind.field) || !isObj(next[bind.field])) setOwn(next, bind.field, {});
      setOwn(next[bind.field] as Record<string, unknown>, question.candidateId, value);
      break;
    }
    default:
      throw new Error(`"${(bind as { op: string }).op}" is not a binding operation.`);
  }
  return next;
}

// ------------------------------------------------------------------ the wizard

export const questionIdentity = (q: QuestionRef): AnswerEvent['question'] => [q.key, q.candidateId, q.gateId];
const sameIdentity = (a: AnswerEvent['question'], b: AnswerEvent['question']) => a[0] === b[0] && (a[1] ?? null) === (b[1] ?? null) && (a[2] ?? null) === (b[2] ?? null);

export class GuidedWizard {
  /** The accepted answers, in order. */
  events: AnswerEvent[] = [];
  /** How many answers are applied on the page that is shown. Smaller than `events.length` after Back. */
  cursor = 0;
  /** `steps[i]` is the state after `i` answers. It has `events.length + 1` entries. */
  steps: Step[] = [];
  /** Set when the model cannot give a first question. */
  fatal: string | null = null;
  private listeners = new Set<() => void>();

  constructor(readonly sidecar: GuidedSidecar, private evaluate: Evaluate) {
    const first = this.stepFor(clone(sidecar.replay.initial) as Intake);
    if (first.step) this.steps = [first.step];
    else this.fatal = first.problem ?? 'The model gave no result.';
  }

  /** The state that is shown: a question, or a result when `result.question` is null. */
  get current(): Step | undefined {
    return this.steps[this.cursor];
  }
  get atResult(): boolean {
    return !!this.current && this.current.result.question === null;
  }
  /** The answer that was given before on the current page (after Back), if any. */
  get previousAnswer(): Answer | undefined {
    return this.events[this.cursor]?.answer;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed() {
    for (const l of [...this.listeners]) l();
  }

  /** Evaluates the model for an input and checks the result. */
  private stepFor(input: Intake): { step?: Step; problem?: string } {
    const out = this.evaluate(input);
    if (out.problem) return { problem: out.problem };
    const read = readGuidedResult(out.value, this.sidecar);
    if (!read.result) return { problem: `The model's answer does not fit the sidecar: ${read.problem}` };
    if (!read.result.question) return { step: { input, result: read.result, options: [] } };
    const bad = checkAsk(read.result, this.sidecar, input);
    if (bad) return { problem: `The model's question does not fit the sidecar: ${bad}` };
    return { step: { input, result: read.result, options: assembleOptions(this.sidecar, read.result.question, input).options } };
  }

  /** Applies one answer to a step. Changes nothing in the wizard. */
  private advance(step: Step, answer: unknown): { step?: Step; event?: AnswerEvent; problem?: string } {
    const q = step.result.question;
    if (!q) return { problem: 'The guide has a result. There is no question to answer.' };
    const def = this.sidecar.questions[q.key];
    const valid = validateAnswer(def, step.options, answer);
    if (valid.answer === undefined) return { problem: valid.problem };
    let input: Intake;
    try {
      const { bind, value } = resolveBinding(def, valid.answer);
      input = applyBinding(step.input, bind, value, q);
    } catch (e) {
      return { problem: e instanceof Error ? e.message : String(e) };
    }
    const next = this.stepFor(input);
    if (!next.step) return { problem: next.problem };
    return { step: next.step, event: { question: questionIdentity(q), answer: valid.answer } };
  }

  /**
   * Answers the current question. The same answer as before keeps the later answers;
   * a changed answer discards them. An invalid answer changes nothing.
   */
  answer(answer: unknown): Outcome {
    const step = this.current;
    if (!step) return { ok: false, problem: this.fatal ?? 'The guide is not ready.' };
    const q = step.result.question;
    if (!q) return { ok: false, problem: 'The guide has a result. There is no question to answer.' };
    const valid = validateAnswer(this.sidecar.questions[q.key], step.options, answer);
    if (valid.answer === undefined) return { ok: false, problem: valid.problem ?? 'The answer is not valid.' };
    const before = this.events[this.cursor];
    if (before && sameAnswer(before.answer, valid.answer)) {
      this.cursor++;
      this.changed();
      return { ok: true };
    }
    const next = this.advance(step, valid.answer);
    if (!next.step || !next.event) return { ok: false, problem: next.problem ?? 'The answer cannot be used.' };
    this.events = [...this.events.slice(0, this.cursor), next.event];
    this.steps = [...this.steps.slice(0, this.cursor + 1), next.step];
    this.cursor++;
    this.changed();
    return { ok: true };
  }

  /**
   * The number of later answers that this answer would remove (rule 4): 0 when the answer is the same as
   * before, when there are no later answers, or when the answer is not valid. Changes nothing.
   */
  removes(answer: unknown): number {
    const step = this.current;
    const q = step?.result.question;
    const before = this.events[this.cursor];
    if (!step || !q || !before) return 0;
    const valid = validateAnswer(this.sidecar.questions[q.key], step.options, answer);
    if (valid.answer === undefined || sameAnswer(before.answer, valid.answer)) return 0;
    return this.events.length - this.cursor - 1;
  }

  get canGoBack(): boolean {
    return this.cursor > 0;
  }
  /** Moves to the earlier question. Later answers are kept. */
  back(): boolean {
    return this.goTo(this.cursor - 1);
  }
  /** Moves to the question of answer `index` (0 is the first), or to the page after the last answer. Later answers are kept. */
  goTo(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index > this.events.length || index === this.cursor || this.fatal) return false;
    this.cursor = index;
    this.changed();
    return true;
  }
  /** Discards all answers. */
  restart() {
    if (this.fatal) return;
    this.events = [];
    this.steps = [this.steps[0]];
    this.cursor = 0;
    this.changed();
  }

  /**
   * Replays a saved answer log from the start. Every event must fit the question the model asks at
   * that point. If one does not, nothing is changed and the problem says which event failed.
   */
  load(events: unknown): Outcome {
    if (this.fatal) return { ok: false, problem: this.fatal };
    if (!Array.isArray(events)) return { ok: false, problem: 'The answer log must be a list of events.' };
    const steps: Step[] = [this.steps[0]];
    const accepted: AnswerEvent[] = [];
    for (const [i, e] of events.entries()) {
      const where = `Event ${i + 1}`;
      if (!isObj(e) || !Array.isArray(e.question) || e.question.length !== 3 || typeof e.question[0] !== 'string') {
        return { ok: false, problem: `${where} must have the shape { question: [key, candidateId, gateId], answer }.` };
      }
      const step = steps[i];
      const q = step.result.question;
      if (!q) return { ok: false, problem: `${where} cannot be applied: the guide already has the result "${step.result.action}".` };
      if (!sameIdentity(questionIdentity(q), e.question as AnswerEvent['question'])) {
        return { ok: false, problem: `${where} answers ${JSON.stringify(e.question)}, but the model now asks ${JSON.stringify(questionIdentity(q))}.` };
      }
      const next = this.advance(step, e.answer);
      if (!next.step || !next.event) return { ok: false, problem: `${where} cannot be applied: ${next.problem}` };
      steps.push(next.step);
      accepted.push(next.event);
    }
    this.events = accepted;
    this.steps = steps;
    this.cursor = accepted.length;
    this.changed();
    return { ok: true };
  }
}

/** Creates the guided wizard. `evaluate` comes from `createGuidedEvaluator`. */
export function createGuidedWizard(sidecar: GuidedSidecar, evaluate: Evaluate): GuidedWizard {
  return new GuidedWizard(sidecar, evaluate);
}
