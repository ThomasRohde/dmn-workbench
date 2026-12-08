/**
 * The route outline of a guided wizard: the parts of the route, the items of a loop (the designs) and
 * one line for each answer. No DOM. It replaces the stage bar, the flat answer list and the route map,
 * which did not work for long routes with loops.
 *
 * The outline is made from what the wizard knows. It never guesses a route:
 * - A part is a stage of the questions (`stage`), in the order of `questions`. A stage whose questions
 *   all write to a design joins the part where the designs are added.
 * - A group is a design (`candidateId`). Its lines are the answers about it, then its checks that the
 *   model or the user named and that have no answer yet.
 * - Each answer in the log is one line, also the answers after the page that is shown (kept after Back), and an
 *   answer that a later answer replaces (`replaced`), for example after the model asked the same question again.
 */
import { resolveBinding, type GuidedWizard } from './runtime';
import { candidateLabel } from './runtime';
import { contractOf, type GateState, type GuidedSidecar, type QuestionDef } from './types';
import { answerTrail, designViews, fillQuestionText, gateLabel, stagesOf, type TrailEntry } from './view';

/**
 * - `done`: answered before the page that is shown.
 * - `now`: the question on the page, or the part or design that it belongs to.
 * - `kept`: answered, but after the page that is shown (after Back). It comes back when the user gives the same answers.
 * - `later`: named, not answered yet.
 * - `skipped`: the route did not need it.
 */
export type OutlineState = 'done' | 'now' | 'kept' | 'later' | 'skipped';

export interface OutlineLine {
  /** The place of the answer in the log, or null for a line with no answer. */
  index: number | null;
  label: string;
  /** The labels of the selected options, or an empty text. */
  answer: string;
  state: OutlineState;
  /** For a check of a design: its ID and the state that the model gives it. */
  gate?: { id: string; state: GateState };
  /** Set when a later answer replaces this answer (see `TrailEntry.replaced`). The line stays, so that the user can go back to it. */
  replaced?: true;
}

export interface OutlineGroup {
  /** The design ID, for example `c1`. */
  id: string;
  label: string;
  /** What the model says about the design (its status), or null. */
  status: string | null;
  state: OutlineState;
  lines: OutlineLine[];
  /** The number of answers before the page that is shown. */
  answers: number;
}

/** A line of a part, or a design with its lines. */
export type OutlineItem = { kind: 'line'; line: OutlineLine } | { kind: 'group'; group: OutlineGroup };

export interface OutlinePart {
  title: string;
  /** The stages of the questions that belong to the part. */
  stages: string[];
  state: OutlineState;
  /** The answers that are not about one design and the designs, in the order of the log. */
  items: OutlineItem[];
  /** The number of answers before the page that is shown. */
  answers: number;
  /** True when the user is in this part and the part can add designs: the model can ask for more. */
  moreCanFollow: boolean;
}

export interface RouteOutline {
  parts: OutlinePart[];
  /** The number of answers before the page that is shown. */
  answers: number;
  /** Where the user is: the part and the design of the question on the page. Null on the result page. */
  here: { part: string; group: string | null } | null;
}

const ITEM_OPS = ['setCandidate', 'setCandidateMapValue', 'setMapValue'];

/** The operations a question can write with: its own binding and the bindings of its choices. */
function opsOf(def: QuestionDef): string[] {
  const ops = [def.bind.op];
  for (const m of [def.choices, def.extraChoices]) for (const c of Object.values(m ?? {})) if (typeof c === 'object' && c.bind) ops.push(c.bind.op);
  return ops;
}

/** True when a question can add a design. */
export const addsItem = (def: QuestionDef): boolean => opsOf(def).includes('addCandidate');

/**
 * The parts of the route, in order, with their stages: the parts of `navigation.parts`, or else one part
 * for each stage. Then a stage whose questions all write to a design (and none adds one) joins the
 * nearest earlier stage that adds designs.
 */
export function outlineParts(sidecar: GuidedSidecar): { title: string; stages: string[] }[] {
  const own = sidecar.navigation?.parts;
  if (own?.length) return own.map((p) => ({ title: p.title, stages: [...p.stages] }));
  const defs = Object.values(sidecar.questions);
  const parts: { title: string; stages: string[] }[] = [];
  let itemPart: { title: string; stages: string[] } | null = null;
  for (const stage of stagesOf(sidecar)) {
    const qs = defs.filter((d) => d.stage === stage);
    const aboutItems = qs.length > 0 && qs.every((d) => !addsItem(d) && opsOf(d).every((op) => ITEM_OPS.includes(op)));
    if (aboutItems && itemPart) {
      itemPart.stages.push(stage);
      continue;
    }
    const part = { title: stage, stages: [stage] };
    parts.push(part);
    if (qs.some(addsItem)) itemPart = part;
  }
  return parts;
}

/** The design that an answer added: the one in the state after the answer that was not there before. */
function addedItem(wizard: GuidedWizard, index: number): string | null {
  const before = wizard.steps[index]?.input.candidates ?? [];
  const after = wizard.steps[index + 1]?.input.candidates ?? [];
  const known = new Set(before.map((c) => c.candidateId));
  return after.find((c) => !known.has(c.candidateId))?.candidateId ?? null;
}

/**
 * True when the loop items of the contract `basic` are groups in the outline: when more than one question
 * writes an answer for an item. With one question for each item, each answer is a line of its own,
 * with the label of the item and the answer.
 */
function itemGroups(sidecar: GuidedSidecar): boolean {
  if (contractOf(sidecar) !== 'basic') return true;
  return Object.values(sidecar.questions).filter((q) => opsOf(q).includes('setMapValue')).length > 1;
}

export function routeOutline(wizard: GuidedWizard): RouteOutline {
  const s = wizard.sidecar;
  const groupsOn = itemGroups(s);
  const parts: OutlinePart[] = outlineParts(s).map((p) => ({ ...p, state: 'later', items: [], answers: 0, moreCanFollow: false }));
  const partOf = (stage: string) => parts.find((p) => p.stages.includes(stage)) ?? parts[0];
  const groups = new Map<string, OutlineGroup>();
  const designs = designViews(wizard);
  const gateOf = (candidateId: string, gateId: string) => designs.find((d) => d.candidateId === candidateId)?.gates.find((g) => g.id === gateId);
  const step = wizard.current;
  const question = wizard.atResult ? null : step?.result.question ?? null;

  const group = (part: OutlinePart, id: string, input: Record<string, unknown>): OutlineGroup => {
    let g = groups.get(id);
    if (!g) {
      g = { id, label: candidateLabel(s, input, id), status: null, state: 'done', lines: [], answers: 0 };
      groups.set(id, g);
      part.items.push({ kind: 'group', group: g });
    }
    return g;
  };

  const stateOf = (index: number): OutlineState => (index < wizard.cursor ? 'done' : index === wizard.cursor && question ? 'now' : 'kept');

  const lineOf = (t: TrailEntry): OutlineLine => {
    const line: OutlineLine = { index: t.index, label: t.gateLabel ?? t.mapLabel, answer: t.answerLabels.join(', '), state: stateOf(t.index) };
    if (t.replaced) line.replaced = true;
    if (t.candidateId && t.gateId) {
      const g = gateOf(t.candidateId, t.gateId);
      if (g) line.gate = { id: g.id, state: g.state };
    }
    return line;
  };

  for (const t of answerTrail(wizard)) {
    const part = partOf(t.stage);
    const def = s.questions[t.key];
    const line = lineOf(t);
    const added = resolveBinding(def, t.answer).bind.op === 'addCandidate' ? addedItem(wizard, t.index) : null;
    // A line about a design goes to the group of the design, in the part where the design was added.
    const id = groupsOn ? added ?? t.candidateId : null;
    if (id) {
      const known = groups.get(id);
      (known ?? group(part, id, wizard.steps[t.index + 1]?.input ?? {})).lines.push(line);
    } else part.items.push({ kind: 'line', line });
  }

  // The question on the page, when it is not an answer of the log yet (no answer kept for it).
  let here: RouteOutline['here'] = null;
  if (question && step) {
    const def = s.questions[question.key];
    const target = question.candidateId && groupsOn ? group(partOf(def.stage), question.candidateId, step.input) : null;
    // A question about a design belongs to the part where the design is.
    const part = (target && parts.find((p) => p.items.some((it) => it.kind === 'group' && it.group === target))) || partOf(def.stage);
    if (!wizard.events[wizard.cursor]) {
      const line: OutlineLine = { index: null, label: question.gateId ? gateLabel(s, question.gateId) : fillQuestionText(s, def.mapLabel ?? def.title, step.input, question.candidateId, question.gateId), answer: '', state: 'now' };
      if (question.candidateId && question.gateId) line.gate = { id: question.gateId, state: gateOf(question.candidateId, question.gateId)?.state ?? 'waiting' };
      if (target) target.lines.push(line);
      else part.items.push({ kind: 'line', line });
    }
    here = { part: part.title, group: target?.id ?? null };
    // In a part that adds designs, the model can ask for one more design until the user says that there are no more.
    part.moreCanFollow = Object.values(s.questions).some((q) => part.stages.includes(q.stage) && addsItem(q));
  }

  // The checks of each design that have no line yet: named by the model, or selected by the user.
  for (const d of designs) {
    const g = groups.get(d.candidateId);
    if (!g) continue;
    g.status = d.statusLabel;
    for (const gate of d.gates) {
      if (g.lines.some((l) => l.gate?.id === gate.id)) continue;
      g.lines.push({ index: null, label: gate.label, answer: '', state: gate.state === 'waiting' ? 'later' : 'skipped', gate: { id: gate.id, state: gate.state } });
    }
  }

  const fold = (lines: OutlineLine[]): OutlineState | null => {
    if (lines.some((l) => l.state === 'now')) return 'now';
    if (lines.some((l) => l.state === 'done')) return 'done';
    if (lines.some((l) => l.state === 'kept')) return 'kept';
    return null;
  };
  for (const g of groups.values()) {
    g.answers = g.lines.filter((l) => l.state === 'done').length;
    g.state = fold(g.lines) ?? 'later';
  }
  const herePart = here ? parts.findIndex((p) => p.title === here!.part) : parts.length;
  parts.forEach((p, i) => {
    p.answers = p.items.reduce((n, it) => n + (it.kind === 'group' ? it.group.answers : it.line.state === 'done' ? 1 : 0), 0);
    const own = fold(p.items.flatMap((it) => (it.kind === 'group' ? it.group.lines : [it.line])));
    p.state = i === herePart ? 'now' : own ?? (i < herePart ? 'skipped' : 'later');
  });
  return { parts, answers: wizard.cursor, here };
}
