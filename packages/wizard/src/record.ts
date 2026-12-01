/**
 * The exported record, as Markdown text. No DOM.
 *
 * The record is always marked Proposed. It keeps the answer trail and says where the result came
 * from (model file and version, guidance version, date). For checks it keeps unanswered, uncertain,
 * skipped and failed apart, and it keeps a proposed change apart from evidence that the change works.
 */
import { labelsOf, type GuidedSidecar, type WizardMeta } from './types';
import type { GuidedWizard } from './runtime';
import { answerTrail, designViews, resultView, type DesignView } from './view';
import type { FormWizard } from './form';

export interface RecordOptions {
  meta?: WizardMeta;
  /** The date of the record. Default: now. */
  date?: Date;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
/** Keeps user-facing text on one line and stops it from starting Markdown structure. */
const md = (text: string) => String(text).replace(/\s*\n\s*/g, ' ').replace(/([\\`*_|<>])/g, '\\$1');
const code = (text: string) => `\`${String(text).replace(/`/g, "'")}\``;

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

  line(`# ${md(s.presentation.title)}`, '', `**Status: ${L.proposed}.** ${md(L.proposedNote)}`, '', `> ${md(s.presentation.disclaimer)}`, '');
  line(
    ...provenance([
      ['Date', day(date)],
      ['Model file', meta.modelFile ?? s.model.file],
      ['Model version', step?.result.modelVersion ?? s.model.version],
      ['Specification', s.model.specification],
      ['Guidance file', meta.sidecarFile],
      ['Guidance version', s.contentVersion],
      ['Intake decision', s.model.intakeDecision],
      ['Answers are', step ? `${step.result.validation} (declared by the user, not verified)` : undefined],
      ['Approval', step ? `${step.result.placementApproval} (this guide does not approve anything)` : undefined],
    ]),
    '',
  );

  // Result
  line(`## ${L.result}`, '');
  if (result) {
    line(`**${md(result.title)}** (${code(result.action)})`, '', md(result.next), '');
    if (result.routeReason) line(md(result.routeReason), '');
    if (result.basis) line(`- ${L.reasons}: ${md(result.basis.text)} (${code(result.basis.code)})`);
    line(
      result.preferred
        ? `- ${L.preferredDesign}: ${md(result.preferred.label)}. ${md(s.routeMap?.notApproved ?? L.notAnApproval)}`
        : `- ${L.preferredDesign}: none.`,
    );
    if (result.lenses.length) line(`- ${L.lenses}: ${result.lenses.map(md).join('; ')}`);
    line('');
  } else if (wizard.fatal) {
    line(`${L.modelProblem}: ${md(wizard.fatal)}`, '');
  } else {
    line(`No result yet. The guide stopped at the question "${md(s.questions[step!.result.question!.key].title)}".`, '');
  }

  // Designs
  line(`## ${L.designs}`, '');
  if (!designs.length) line(md(s.routeMap?.empty ?? 'No design was entered.'), '');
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
      for (const e of d.evidence) line(`  - ${md(e.label)}: ${md(e.text)}`);
      if (s.recoveryGuidance && d.evidence.some((e) => s.gateGuidance?.[e.gateId]?.recovery === true)) line(`  - ${md(s.recoveryGuidance.evidence)}`);
    }
    line('');
  }

  // Answer trail
  line(`## ${L.answers}`, '');
  const trail = answerTrail(wizard).filter((t) => !t.kept);
  if (!trail.length) line(L.noAnswers, '');
  trail.forEach((t, i) => {
    const about = [t.designLabel, t.gateLabel].filter(Boolean).map((x) => md(x!)).join(', ');
    const ids = Array.isArray(t.answer) ? t.answer : [t.answer];
    line(`${i + 1}. ${md(t.stage)}: ${md(t.title)}${about ? ` (${about})` : ''}  `, `   Answer: **${t.answerLabels.map(md).join('; ')}** (${ids.map(code).join(', ')})`);
  });
  if (trail.length) line('');
  line('Answer log, for replay:', '', '```json', JSON.stringify(wizard.events.slice(0, wizard.cursor)), '```', '');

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
  for (const section of sections) {
    if (section === 'result') {
      line(`## ${L.result}`, '');
      if (r.value === null) line(`**${L.noResult}.** ${L.noResultMessage}`, '');
      else {
        line(`**${md(r.title)}**${r.title !== r.valueText ? ` (${md(r.decision)}: ${code(r.valueText)})` : ` (${md(r.decision)})`}`, '');
        if (r.message) line(md(r.message), '');
      }
    }
    if (section === 'reasons') {
      line(`## ${md(s?.results?.reasonsTitle ?? L.reasons)}`, '');
      for (const reason of r.reasons) {
        line(`- ${md(reason.label)}: **${reason.valueText ? md(reason.valueText) : L.noResult}**`);
        for (const rule of reason.rules ?? []) {
          const when = rule.conditions.map((c) => `${md(c.label)} ${code(c.test)}`).join(' and ');
          line(`  - ${L.rule} ${rule.number}${when ? `: ${when}` : ''} → ${rule.outputs.map(code).join(', ')}${rule.notes.length ? ` (${rule.notes.map(md).join('; ')})` : ''}`);
        }
        if (reason.rules && !reason.rules.length) line(`  - ${L.noRule}`);
        for (const p of reason.problems) line(`  - ${md(p)}`);
      }
      line('');
    }
    if (section === 'inputs') {
      line(`## ${L.inputs}`, '');
      for (const group of r.inputs) {
        line(`### ${md(group.title)}`, '');
        for (const row of group.rows) line(`${'  '.repeat(row.depth)}- ${md(row.label)}${row.value || !isHeading(group.rows, row) ? `: ${row.value ? md(row.value) : `_${L.notGiven}_`}` : ''}`);
        line('');
      }
    }
    if (section === 'problems' && r.problems.length) {
      line(`## ${L.problems}`, '', ...r.problems.map((p) => `- ${md(p)}`), '');
    }
  }
  if (s?.record?.note) line('---', '', md(s.record.note), '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** A row without a value that is followed by deeper rows is a heading of a group. */
function isHeading(rows: { depth: number }[], row: { depth: number }): boolean {
  const next = rows[rows.indexOf(row) + 1];
  return !!next && next.depth > row.depth;
}

/** A safe file name for the record: `report-delivery-guide-2026-12-01.md`. */
export function recordFileName(title: string, date = new Date()): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'record';
  return `${slug}-proposed-${day(date)}.md`;
}
