/** Compare the same facts at the same instant, even if the second model has new tests. */
import type { CliIo } from './cli';
import type { DecisionInfo, DecisionOutcome } from './compile';
import { compareSignatures, signatureOf } from './decision/batch';
import { decideCase } from './decision/case';
import { equalValues } from './decision/replay';
import { clock, readSource, readSuite, writeNew, type Options, type Suite } from './cli-source';

function changedTests(before: Suite, after: Suite) {
  const changes: string[] = [];
  if (before.now !== after.now) changes.push('The test clock changed.');
  const group = (suite: Suite, key: string) => suite.cases.filter((c) => c.name === key);
  for (const name of new Set([...before.cases, ...after.cases].map((c) => c.name))) {
    const a = group(before, name), b = group(after, name);
    if (!a.length) changes.push(`${name} was added.`);
    else if (!b.length) changes.push(`${name} was removed.`);
    else {
      if (!equalValues(a.map((c) => c.inputs), b.map((c) => c.inputs))) changes.push(`${name} has different inputs.`);
      if (!equalValues(a.map((c) => c.expect), b.map((c) => c.expect))) changes.push(`${name} has different expectations.`);
    }
  }
  return changes;
}

function firstDifference(a: DecisionOutcome, b: DecisionOutcome) {
  if (a.status !== b.status) return `${a.status} → ${b.status}`;
  const before = a.trace?.decisions ?? [];
  const after = b.trace?.decisions ?? [];
  const step = after.find((d) => !equalValues(d.value, before.find((x) => x.decision === d.decision)?.value));
  return step ? `${step.decision}${step.rules?.length ? ` (rules ${step.rules.join(', ')})` : ''}` : b.decision;
}

function summary(outcome: DecisionOutcome) {
  return { status: outcome.status, result: outcome.result, needs: outcome.needs?.map((n) => n.name).sort() };
}

function compare(before: string, after: string, options: Options) {
  const left = readSource(before, options), right = readSource(after, options);
  const old = readSuite(left.file, options['--tests']);
  // With one explicit suite, the test file next to the new model plays no part: do not read it.
  const next = options['--tests'] ? undefined : readSuite(right.file, undefined, true);
  const now = clock(options['--now'] ?? old.now);
  const tests = next ? changedTests(old, next) : [];
  const original = left.decider.decisions, proposed = right.decider.decisions;
  const removed = original.filter((d) => !proposed.some((e) => d.name === e.name)).map((d) => d.name);
  const added = proposed.filter((d) => !original.some((e) => d.name === e.name)).map((d) => d.name);
  const contract = (d: DecisionInfo) => ({ decision: d.name, signature: signatureOf(d) });
  const compared = original.flatMap((d) => {
    const match = proposed.find((other) => other.name === d.name) ?? (original.length === 1 && proposed.length === 1 ? proposed[0] : undefined);
    if (!match) return [];
    const signature = compareSignatures(contract(d), contract(match));
    const changes = [];
    const incomplete = [];
    for (const [index, c] of old.cases.entries()) {
      // These are test cases. The test runner reads an omitted input as null on both sides.
      const run = { now, explain: 'full' as const, allowMissing: true };
      const a = decideCase(left.decider, d.name, c.inputs, run);
      const b = decideCase(right.decider, match.name, c.inputs, run);
      const place = { name: c.name, number: index + 1 };
      if (a.status !== 'decided' || b.status !== 'decided') incomplete.push({ ...place,
        before: { ...summary(a), problems: a.problems }, after: { ...summary(b), problems: b.problems } });
      if (!equalValues(summary(a), summary(b))) changes.push({ ...place, step: firstDifference(a, b), before: summary(a), after: summary(b) });
    }
    return [{ decision: d.name, signature, changes, incomplete }];
  });
  const ok = !removed.length && !added.length && !tests.length && compared.length > 0
    && compared.every((r) => r.signature.same && !r.changes.length && !r.incomplete.length);
  return { ok, now, before: left.identity, after: right.identity, cases: old.cases.length, removed, added, tests, compared,
    warnings: [...left.warnings, ...right.warnings, ...old.warnings, ...(next?.warnings ?? [])] };
}

type Report = ReturnType<typeof compare>;
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function sections(r: Report) {
  const parts: { title: string; lines: string[] }[] = [
    { title: 'Models', lines: [`Before  ${r.before.model.name} · ${r.before.model.sha256}`,
      `After   ${r.after.model.name} · ${r.after.model.sha256}`, `${r.cases} original cases at ${r.now}`,
      ...r.added.map((s) => `Added ${s}`), ...r.removed.map((s) => `Removed ${s}`)] },
  ];
  if (r.tests.length) parts.push({ title: 'Changes to the test file', lines: r.tests });
  if (r.warnings.length) parts.push({ title: 'Warnings', lines: r.warnings });
  for (const d of r.compared) {
    const lines = [`${d.changes.length} changed · ${d.incomplete.length} incomplete`];
    if (!d.signature.same) lines.push(`Service interface: ${JSON.stringify(d.signature)}`);
    const groups = new Map<string, typeof d.changes>();
    for (const c of d.changes) {
      if (!groups.has(c.step)) groups.set(c.step, []);
      groups.get(c.step)!.push(c);
    }
    for (const [step, list] of groups) {
      lines.push('', `${step} · ${list.length} changed`);
      for (const c of list) lines.push(`${c.number}. ${c.name}\n   ${JSON.stringify(c.before.result ?? c.before)} → ${JSON.stringify(c.after.result ?? c.after)}`);
    }
    for (const c of d.incomplete) lines.push(`Incomplete: ${c.name}\n   ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`);
    parts.push({ title: d.decision, lines });
  }
  return parts;
}

/** All model and test text goes into text nodes. No scripts or external resources. */
function html(r: Report) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Decision changes</title><style>
body{max-width:64rem;margin:3rem auto;padding:0 1rem;font:16px/1.5 system-ui;color:#182f43;overflow-wrap:anywhere}
h1{font-size:1.75rem}h2{font-size:1.1rem;border-top:1px solid #c0ccd6;padding-top:1rem;break-after:avoid}
pre{font:14px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
</style><h1>${r.ok ? 'No differences in the cases checked' : 'Review the differences and incomplete cases'}</h1>
${sections(r).map((s) => `<h2>${escape(s.title)}</h2><pre>${escape(s.lines.join('\n'))}</pre>`).join('\n')}</html>\n`;
}

export function diffModels(before: string, after: string, options: Options, io: CliIo): number {
  const report = compare(before, after, options);
  if (options['--html']) writeNew(options['--html'], html(report), '.html');
  io.out(options['--json'] ? JSON.stringify(report, null, 2) : sections(report).map((s) => [s.title, ...s.lines].join('\n')).join('\n\n'));
  return report.ok ? 0 : 1;
}
