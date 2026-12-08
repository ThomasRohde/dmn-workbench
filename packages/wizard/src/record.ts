/**
 * The exported record, as Markdown text. No DOM.
 *
 * The record is always marked Proposed. It keeps the answer trail and says where the result came
 * from (model file and version, guidance version, date). For checks it keeps unanswered, uncertain,
 * skipped and failed apart, and it keeps a proposed change apart from evidence that the change works.
 */
import { contractOf, labelsOf, presentationOf, type GuidedSidecar, type WizardMeta } from './types';
import { isTypedAnswer, type GuidedWizard } from './runtime';
import { answerTrail, designViews, fillQuestionText, resultView, type DesignView } from './view';
import type { FormWizard } from './form';
import { countOf, formatNumber, labelOf, numberFormatFor, type NumberFormat, type NumberTextOptions } from './format';
import { parseMarkdown, type Inline } from './md';

export interface RecordOptions {
  meta?: WizardMeta;
  /** The date of the record. Default: now. */
  date?: Date;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
/** Keeps user-facing text on one line and stops it from starting Markdown structure. */
const md = (text: string) => String(text).replace(/\s*\n\s*/g, ' ').replace(/([\\`*_|<>])/g, '\\$1');
/** A raw value as inline code. A line break shows as the two signs \\n, so that a text answer with lines cannot add Markdown structure. */
const code = (text: string) => `\`${String(text).replace(/`/g, "'").replace(/\r?\n/g, '\\n')}\``;
/**
 * A help text with the small part of Markdown (a result message, the next step, evidence): bold, italic,
 * links, lists and paragraphs stay Markdown, and all other signs are escaped as with `md`. `oneLine` is for
 * a text in a list item of the record: paragraphs and list items go on one line.
 */
const rich = (text: string, oneLine = false): string => {
  const inline = (nodes: Inline[]): string =>
    nodes
      .map((n) =>
        n.t === 'text' ? md(n.v)
        : n.t === 'br' ? (oneLine ? ' ' : '  \n')
        : n.t === 'b' ? `**${inline(n.c)}**`
        : n.t === 'i' ? `*${inline(n.c)}*`
        : `[${inline(n.c)}](${n.href.replace(/[()<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)})`,
      )
      .join('');
  const blocks = parseMarkdown(String(text));
  if (oneLine) return blocks.map((b) => (b.t === 'p' ? inline(b.c) : b.items.map(inline).join('; '))).join(' ');
  return blocks.map((b) => (b.t === 'p' ? inline(b.c) : b.items.map((item, i) => `${b.t === 'ol' ? `${(b.start ?? 1) + i}.` : '-'} ${inline(item)}`).join('\n'))).join('\n\n');
};

function provenance(rows: [string, string | undefined | null][]): string[] {
  return ['| | |', '|---|---|', ...rows.filter(([, v]) => v).map(([k, v]) => `| ${k} | ${md(v!)} |`)];
}

/** The groups of checks of one design, in the words of the record. */
export function checkGroups(sidecar: GuidedSidecar, d: DesignView) {
  const of = (state: string) => d.gates.filter((g) => g.state === state);
  return {
    met: of('met'),
    mitigated: of('mitigated'),
    failed: of('failed'),
    uncertain: of('unknown'),
    skipped: of('skipped'),
    unanswered: of('waiting'),
  };
}

/** The proposed record of a guided wizard. Works on a result and also part-way (then it says so). */
export function guidedRecord(wizard: GuidedWizard, options: RecordOptions = {}): string {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const meta = options.meta ?? {};
  const date = options.date ?? new Date();
  const step = wizard.current;
  const result = resultView(wizard);
  const designs = designViews(wizard);
  const out: string[] = [];
  const line = (...l: string[]) => out.push(...l);
  const P = presentationOf(s);
  // the contract basic has no designs and no approval: the record leaves those parts out
  const basic = contractOf(s) === 'basic';

  line(`# ${md(P.title)}`, '', `**Status: ${L.proposed}.** ${md(L.proposedNote)}`, '');
  if (P.disclaimer) line(`> ${md(P.disclaimer)}`, '');
  line(
    ...provenance([
      ['Date', day(date)],
      ['Model file', meta.modelFile ?? s.model.file],
      ['Model version', step?.result.modelVersion ?? s.model.version],
      ['Specification', s.model.specification],
      ['Guidance file', meta.sidecarFile],
      ['Guidance version', s.contentVersion],
      ['Intake decision', s.model.intakeDecision],
      ['Answers are', step ? (basic ? 'declared by the user, not verified' : `${step.result.validation} (declared by the user, not verified)`) : undefined],
      ['Approval', step && !basic ? `${step.result.placementApproval} (this guide does not approve anything)` : undefined],
    ]),
    '',
  );

  // Result
  line(`## ${L.result}`, '');
  if (result) {
    line(`**${md(result.title)}** (${code(result.action)})`, '', rich(result.next), '');
    if (result.routeReason) line(rich(result.routeReason), '');
    if (result.basis) line(`- ${L.reasons}: ${rich(result.basis.text, true)} (${code(result.basis.code)})`);
    if (!basic) {
      line(
        result.preferred
          ? `- ${L.preferredDesign}: ${md(result.preferred.label)}. ${md(s.routeMap?.notApproved ?? L.notAnApproval)}`
          : `- ${L.preferredDesign}: none.`,
      );
    }
    if (result.lenses.length) line(`- ${L.lenses}: ${result.lenses.map(md).join('; ')}`);
    line('');
  } else if (wizard.fatal) {
    line(`${L.modelProblem}: ${md(wizard.fatal)}`, '');
  } else {
    const q = step!.result.question!;
    line(`No result yet. The guide stopped at the question "${md(fillQuestionText(s, s.questions[q.key].title, step!.input, q.candidateId, q.gateId))}".`, '');
  }

  // Designs (the contract review)
  if (!basic) line(`## ${L.designs}`, '');
  if (!basic && !designs.length) line(md(s.routeMap?.empty ?? 'No design was entered.'), '');
  for (const d of designs) {
    const g = checkGroups(s, d);
    const tags = [d.statusLabel, d.compared ? s.routeMap?.compared ?? 'Offered for comparison' : null, d.preferred ? s.routeMap?.preferred ?? 'Preferred' : null].filter(Boolean);
    line(`### ${md(d.label)}`, '', `- Status: ${tags.map((t) => md(t!)).join(' · ')} (${code(d.status)})`);
    if (d.blockingReason) line(`- Blocked because: ${md(d.blockingReason)}`);
    const list = (title: string, items: { label: string; id: string }[]) => {
      if (items.length) line(`- ${title}: ${items.map((i) => `${md(i.label)} (${code(i.id)})`).join('; ')}`);
    };
    list(`${md(gateLabelFor(s, 'met'))} (declared, evidence still needed)`, g.met);
    list(`${md(gateLabelFor(s, 'mitigated'))} (a proposed change, with no evidence yet that it works)`, g.mitigated);
    list(`${md(gateLabelFor(s, 'failed'))} (failed)`, g.failed);
    list(`${md(gateLabelFor(s, 'unknown'))} (uncertain)`, g.uncertain);
    list(`${md(gateLabelFor(s, 'skipped'))} (skipped, not assessed)`, g.skipped);
    list(`${md(gateLabelFor(s, 'waiting'))} (unanswered)`, g.unanswered);
    if (!d.gates.length) line(`- ${L.checks}: none recorded.`);
    if (d.openItems.length) {
      line(`- ${L.openItems}:`);
      for (const o of d.openItems) line(`  - ${md(o.text)} (${code(o.code)})`);
    }
    if (d.evidence.length) {
      line(`- ${L.evidence}:`);
      for (const e of d.evidence) line(`  - ${md(e.label)}: ${rich(e.text, true)}`);
      if (s.recoveryGuidance && d.evidence.some((e) => s.gateGuidance?.[e.gateId]?.recovery === true)) line(`  - ${rich(s.recoveryGuidance.evidence, true)}`);
    }
    line('');
  }

  // Answer trail
  line(`## ${L.answers}`, '');
  const trail = answerTrail(wizard).filter((t) => !t.kept);
  if (!trail.length) line(L.noAnswers, '');
  trail.forEach((t, i) => {
    // The design and the check, when the title does not already name them.
    const about = [!t.names.design && t.designLabel, !t.names.check && t.gateLabel].filter(Boolean).map((x) => md(x as string)).join(', ');
    // a typed answer shows its value as it went to the model
    const ids = isTypedAnswer(t.answer) ? [String(t.answer.value)] : Array.isArray(t.answer) ? t.answer : [t.answer];
    line(`${i + 1}. ${md(t.stage)}: ${md(t.title)}${about ? ` (${about})` : ''}  `, `   Answer: **${t.answerLabels.map(md).join('; ')}** (${ids.map(code).join(', ')})`);
  });
  if (trail.length) line('');

  // ADR guidance
  if (s.adr) {
    const a = s.adr;
    line('## Notes for the Architecture Decision Record', '', md(a.scopeBoundary), '');
    const section = (title: string, items: string[]) => {
      if (items.length) line(`### ${title}`, '', ...items.map((x) => `- ${md(x)}`), '');
    };
    section('Decision context', a.decisionContext);
    section('Trade-off review', a.tradeOffReview);
    section('Delivery review', a.deliveryReview);
    section('Governance review', a.governanceReview);
    if (result) section('Next steps for this result', result.routeActions);
    section('Sources', a.sources);
  }

  // for a tool, not for the reader: the last part of the record
  line('## Technical details', '', 'Answer log, for replay. A tool reads it to play the same route again.', '', '```json', JSON.stringify(wizard.events.slice(0, wizard.cursor)), '```', '');

  if (s.trace?.boundary) line('---', '', md(s.trace.boundary), '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

function gateLabelFor(s: GuidedSidecar, state: 'met' | 'mitigated' | 'failed' | 'unknown' | 'waiting' | 'skipped'): string {
  const fallback = { met: 'Met as declared', mitigated: 'Change proposed, not proven', failed: 'Not met', unknown: 'Not sure', waiting: 'Not answered', skipped: 'Skipped' };
  return s.trace?.gateStates?.[state] ?? fallback[state];
}

/** The proposed record of a form wizard. */
export function formRecord(wizard: FormWizard, options: RecordOptions = {}): string {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const meta = options.meta ?? {};
  const date = options.date ?? new Date();
  const r = wizard.result();
  const sections = s?.record?.sections ?? ['result', 'reasons', 'inputs', 'problems'];
  const out: string[] = [];
  const line = (...l: string[]) => out.push(...l);

  line(`# ${md(s?.record?.title ?? s?.presentation?.title ?? r.decision)}`, '', `**Status: ${L.proposed}.** ${md(s?.presentation?.disclaimer ?? L.proposedNote)}`, '');
  line(
    ...provenance([
      ['Date', day(date)],
      ['Model file', meta.modelFile ?? s?.model?.file],
      ['Model version', s?.model?.version],
      ['Guidance file', meta.sidecarFile],
      ['Guidance version', s?.contentVersion],
      ['Decision', r.decision],
    ]),
    '',
  );
  const words: MdWords = { none: `_${L.noResult}_`, yes: L.yes, no: L.no, row: L.row, rows: L.rows, value: L.value, values: L.values };
  const format = (path: string[]) => wizard.formatOf(path);
  const label = (path: string[]) => wizard.labelAt(path);
  for (const section of sections) {
    if (section === 'result') {
      line(`## ${L.result}`, '');
      if (r.value === null) line(`**${L.noResult}.** ${L.noResultMessage}`, '');
      else if (isStructured(r.value)) {
        // A list or a group of values: the title, then the values as a list or a table.
        line(`**${md(r.title)}**${r.title !== r.decision ? ` (${md(r.decision)})` : ''}`, '');
        if (r.message) line(rich(r.message), '');
        line(...mdValue(r.value, { path: [r.decision], format, label, words }), '');
      } else {
        line(`**${md(r.title)}**${r.title !== r.valueText ? ` (${md(r.decision)}: ${code(r.valueText)})` : ` (${md(r.decision)})`}`, '');
        if (r.message) line(rich(r.message), '');
      }
    }
    if (section === 'reasons' && r.why.length) {
      line(`## ${md(s?.results?.reasonsTitle ?? L.reasons)}`, '');
      const rules = (reason: (typeof r.why)[number]) => {
        for (const rule of reason.rules ?? []) {
          const when = rule.conditions.map((c) => `${md(c.label)} ${code(c.test)}`).join(' and ');
          line(`  - ${L.rule} ${rule.number}${when ? `: ${when}` : ''} → ${rule.outputs.map(code).join(', ')}${rule.notes.length ? ` (${rule.notes.map(md).join('; ')})` : ''}`);
        }
        if (reason.rules && !reason.rules.length) line(`  - ${L.noRule}`);
        for (const p of reason.problems) line(`  - ${md(p)}`);
      };
      // Single values first, as one list. Then each list or group of values under its own heading.
      const big = r.why.filter((x) => isStructured(x.json) && x.name !== r.decision);
      for (const reason of r.why.filter((x) => !big.includes(x))) {
        const value = isStructured(reason.json) ? '' : scalar(reason.json, format([reason.name]) ?? {}, words);
        line(`- ${md(reason.label)}${isStructured(reason.json) ? '' : `: **${reason.json === null || reason.json === undefined ? L.noResult : md(value)}**`}`);
        rules(reason);
      }
      line('');
      for (const reason of big) {
        line(`### ${md(reason.label)}`, '', ...mdValue(reason.json, { path: [reason.name], format, label, words }), '');
        if (reason.rules || reason.problems.length) {
          line(`- ${L.rule}:`);
          rules(reason);
          line('');
        }
      }
    }
    if (section === 'inputs') {
      line(`## ${L.inputs}`, '');
      const inputWords = { ...words, none: `_${L.notGiven}_` };
      wizard.plan.steps.forEach((step, i) => {
        const shown = wizard.inputDisplay(i, false);
        line(`### ${md(step.title)}`, '');
        // an input that is one value: a line with its label
        if (!isStructured(shown)) line(`- ${md(step.root.label)}: ${scalar(shown, {}, inputWords)}`, '');
        else line(...mdValue(shown, { path: [], format: () => undefined, words: inputWords, keepKeys: true }), '');
      });
    }
    if (section === 'problems' && r.problems.length) {
      line(`## ${L.problems}`, '', ...r.problems.map((p) => `- ${md(p)}`), '');
    }
  }
  if (s?.record?.note) line('---', '', md(s.record.note), '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// ------------------------------------------------------------------ values as Markdown

interface MdWords {
  none: string;
  yes: string;
  no: string;
  row: string;
  rows: string;
  value: string;
  values: string;
}

interface MdContext {
  /** Where the value is in the result: the decision name first, then field names. */
  path: string[];
  format: (path: string[]) => NumberFormat | undefined;
  /** The label of a field at a place, from the sidecar. */
  label?: (path: string[]) => string | undefined;
  words: MdWords;
  /** Keys are labels already: do not change them. */
  keepKeys?: boolean;
}

const isGroup = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStructured = (v: unknown): boolean => Array.isArray(v) || isGroup(v);

/** One value as record text: exact, no digit groups, dates as the model gives them. */
function scalar(v: unknown, format: NumberTextOptions, words: MdWords): string {
  if (v === null || v === undefined || v === '') return words.none;
  if (typeof v === 'boolean') return v ? words.yes : words.no;
  if (typeof v === 'number') return formatNumber(v, { ...format, group: false }).replace(/\u00A0/g, ' ');
  return md(String(v));
}

const numbersOf = (list: unknown[]) => list.filter((x): x is number => typeof x === 'number');
function formatFor(ctx: MdContext, path: string[], numbers: number[]): NumberTextOptions {
  return numberFormatFor(ctx.format(path), numbers);
}

/**
 * A value of the model as Markdown lines: a list of single values as a list, a group of values as
 * a list of "name: value", a list of groups as a table. Values inside values follow under a line
 * that says where they belong. No FEEL text.
 */
export function mdValue(value: unknown, ctx: MdContext, title = ''): string[] {
  const { words } = ctx;
  const key = (k: string) => md(ctx.keepKeys ? k : ctx.label?.([...ctx.path, k]) ?? labelOf(k));
  const short = (v: unknown) => (Array.isArray(v) ? (v.length && v.every(isGroup) ? countOf(v.length, words.row, words.rows) : countOf(v.length, words.value, words.values)) : countOf(Object.keys(v as object).length, words.value, words.values));
  const under = (name: string) => (title ? `${title}, ${name}` : name);

  if (!isStructured(value)) return [scalar(value, typeof value === 'number' ? formatFor(ctx, ctx.path, [value]) : {}, words)];

  if (Array.isArray(value)) {
    if (!value.length) return [words.none];
    if (value.every(isGroup)) {
      const rows = value as Record<string, unknown>[];
      const columns: string[] = [];
      for (const row of rows) for (const k of Object.keys(row)) if (!columns.includes(k)) columns.push(k);
      const formats = new Map(columns.map((c) => [c, formatFor(ctx, [...ctx.path, c], numbersOf(rows.map((r) => r[c])))]));
      const numeric = (c: string) => rows.some((r) => typeof r[c] === 'number') && rows.every((r) => typeof r[c] === 'number' || r[c] === null || r[c] === undefined);
      const cell = (v: unknown, c: string) => (isStructured(v) ? short(v) : v === null || v === undefined || v === '' ? '' : scalar(v, formats.get(c) ?? {}, words));
      const out = [`| # | ${columns.map(key).join(' | ')} |`, `|---:|${columns.map((c) => (numeric(c) ? '---:' : '---')).join('|')}|`, ...rows.map((row, i) => `| ${i + 1} | ${columns.map((c) => cell(row[c], c)).join(' | ')} |`)];
      // values inside a row follow the table
      rows.forEach((row, i) => {
        for (const c of columns) {
          const v = row[c];
          if (!isStructured(v) || (Array.isArray(v) && !v.length)) continue;
          const name = under(`${key(c)} of row ${i + 1}`);
          out.push('', `**${name}**`, '', ...mdValue(v, { ...ctx, path: [...ctx.path, c] }, name));
        }
      });
      return out;
    }
    if (value.every((v) => !isStructured(v))) {
      const format = formatFor(ctx, ctx.path, numbersOf(value));
      return value.map((v) => `- ${scalar(v, format, words)}`);
    }
    return value.flatMap((v, i) => [`**${under(`${i + 1}`)}**`, '', ...mdValue(v, ctx, under(`${i + 1}`)), '']);
  }

  const group = value as Record<string, unknown>;
  const keys = Object.keys(group);
  if (!keys.length) return [words.none];
  const out: string[] = [];
  const later: string[] = [];
  for (const k of keys) {
    const v = group[k];
    const path = [...ctx.path, k];
    if (!isStructured(v)) out.push(`- ${key(k)}: ${scalar(v, typeof v === 'number' ? formatFor(ctx, path, [v]) : {}, words)}`);
    else if (Array.isArray(v) && !v.length) out.push(`- ${key(k)}: ${words.none}`);
    else if (Array.isArray(v) && v.every((x) => !isStructured(x)) && v.every((x) => String(x ?? '').length <= 28)) out.push(`- ${key(k)}: ${v.map((x) => scalar(x, formatFor(ctx, path, numbersOf(v)), words)).join(', ')}`);
    else {
      out.push(`- ${key(k)}: ${short(v)} (below)`);
      later.push('', `**${under(key(k))}**`, '', ...mdValue(v, { ...ctx, path }, under(key(k))));
    }
  }
  return [...out, ...later];
}

/** A safe file name for the record: `report-delivery-guide-2026-12-01.md`. */
export function recordFileName(title: string, date = new Date()): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'record';
  return `${slug}-proposed-${day(date)}.md`;
}
