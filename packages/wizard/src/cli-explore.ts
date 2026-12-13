import type { CliIo } from './cli';
import { clock, oneDecision, readSource, readSuite, UsageError, type Options, type Source } from './cli-source';
import { decideCase } from './decision/case';
import { challenge } from './decision/challenge';
import { fieldOf, firstChange, replaceField, search, splitLine, type Facts, type Range } from './decision/explore';
import { isObject } from './decision/replay';

const numberText = /^[-+]?\d+(?:\.\d+)?$/;
function number(text: string) {
  if (!numberText.test(text) || !Number.isFinite(Number(text))) throw new UsageError(`Give a number, not "${text}".`);
  return Number(text);
}

function assignment(raw: string) {
  const at = raw.indexOf('=');
  if (at <= 0 || !raw.slice(at + 1).trim()) throw new UsageError('Give the name and the value. For example, --set "quantity=12".');
  return [raw.slice(0, at).trim(), raw.slice(at + 1).trim()];
}

function json(text: string): unknown {
  try { return JSON.parse(text); }
  catch { throw new UsageError(`Give a JSON value, for example 12, true or "Gold". Check ${text}.`); }
}

function range(text: string, step?: string): Range {
  const parts = text.split('..');
  if (parts.length !== 2) throw new UsageError('Give a range. For example, --vary "quantity=1..100".');
  const found = { from: number(parts[0]), to: number(parts[1]), step: number(step ?? '1') };
  if (found.step <= 0) throw new UsageError(`Give a positive step, not ${found.step}.`);
  if (found.from > found.to) throw new UsageError(`Give the smaller number first. For example, --vary "quantity=${found.to}..${found.from}".`);
  return found;
}

/**
 * The wanted results by name. With one result, a value is that result, also a context such as {"amount": 2}.
 * Only an object with just the name of that result is the named form.
 */
export function wanted(value: unknown, results: string[]): Facts | undefined {
  if (results.length === 1) {
    const [only] = results;
    return isObject(value) && Object.keys(value).length === 1 && Object.hasOwn(value, only) ? value : { [only]: value };
  }
  return isObject(value) ? value : undefined;
}

/** The field, split and range checks find a fault of the command line: exit code 2, not 1. */
function asUsage<T>(run: () => T): T {
  try { return run(); }
  catch (e) { throw e instanceof UsageError ? e : new UsageError((e as Error).message); }
}

/** A short form of a changed expression: the changed line, cut around the first different character. */
export function changedText(before: string, after: string, width = 120): string {
  const a = before.split('\n'), b = after.split('\n');
  if (a.length === 1 && before.length <= width) return `${before} → ${after}`;
  const line = Math.max(0, a.findIndex((text, i) => text !== b[i]));
  const [x, y] = [a[line] ?? '', b[line] ?? ''];
  let at = 0;
  while (at < x.length && x[at] === y[at]) at++;
  const start = Math.max(0, at - Math.floor(width / 2));
  const cut = (text: string) => {
    const part = text.slice(start, start + width).trim();
    return (start > 0 ? '…' : '') + part + (start + width < text.trimEnd().length ? '…' : '');
  };
  return `${a.length > 1 ? `line ${line + 1}: ` : ''}${cut(x)} → ${cut(y)}`;
}

export function explore(source: Source, options: Options, given: { inputs: Facts; now: string; name?: string }, io: CliIo) {
  const info = oneDecision(source);
  const vary = options['--vary'], split = options['--split'], reverse = options['--reverse'];
  const { now } = given;
  let inputs = given.inputs;
  if (options['--set']) {
    const [key, raw] = assignment(options['--set']);
    inputs = asUsage(() => replaceField(inputs, fieldOf(inputs, key).path, json(raw)));
  }
  if (!vary && !split && !reverse && !options['--set']) throw new UsageError('Select a change with --vary, --set, --split or --reverse.');
  if (!vary && (options['--step'] || options['--want'])) throw new UsageError('Use --step and --want with --vary.');
  if (reverse && (vary || split)) throw new UsageError('Use --reverse on its own or with --set.');
  const metadata = { decision: info.name, now, case: given.name, warnings: source.warnings };
  if (!options['--json']) for (const warning of source.warnings) io.err(warning);
  if (vary) {
    const [name, values] = assignment(vary);
    if (split && split !== name) throw new UsageError('For a range of splits give the name of the varied field after --split, with no values.');
    const expected = options['--want'];
    const value = expected ? json(expected) : undefined;
    const want = !expected ? undefined : wanted(value, info.results.map((r) => r.name));
    if (expected && !want) throw new UsageError('This service has more than one result. Give a JSON object with the result names.');
    const report = asUsage(() => search(source.decider, info.name, inputs, now, { name, ...range(values, options['--step']), split: !!split, want }));
    if (options['--json']) io.out(JSON.stringify({ ...metadata, report }, null, 2));
    else {
      const first = report.first;
      io.out([`${info.name} · ${given.name ?? 'inputs'} · ${now}`,
        `${name} = ${report.from}..${report.to}, step ${report.step}${split ? ' · all ordered splits' : ''}. Other fields stay fixed.`,
        `${report.tried} tried, ${report.changed} changed, ${report.errors} errors, ${report.skipped} skipped.`,
        ...(want ? [`${report.matches} gave ${JSON.stringify(want)}.`] : []),
        ...(first ? [`First match in the cases checked: ${name} = ${first.value}${first.parts ? ' → ' + first.parts.join(' + ') : ''}`,
          `${JSON.stringify(first.before.result)} → ${JSON.stringify(first.after.result)}`] : ['No match in the cases checked.']),
        ...(report.exampleProblem ? [report.exampleProblem] : [])].join('\n'));
    }
    return report.errors || report.skipped ? 1 : 0;
  }
  const from = split || reverse ? inputs : given.inputs;
  if (split) {
    const [key, parts] = assignment(split);
    const numbers = parts.split('+').map(number);
    if (numbers.length !== 2) throw new UsageError('Give a split in two parts. For example, --split "Basket[1].quantity=6+6".');
    inputs = asUsage(() => splitLine(inputs, fieldOf(inputs, key), numbers[0], numbers[1]));
  } else if (reverse) {
    const field = asUsage(() => fieldOf(inputs, reverse));
    if (!Array.isArray(field.value)) throw new UsageError(`"${reverse}" must be a list.`);
    inputs = replaceField(inputs, field.path, field.value.slice().reverse());
  }
  const run = (facts: Facts) => decideCase(source.decider, info.name, facts, { now, explain: 'full' });
  const before = run(from), after = run(inputs);
  const difference = firstChange(before.result, after.result);
  const ok = before.status === 'decided' && after.status === 'decided';
  if (options['--json']) io.out(JSON.stringify({ ...metadata, from, to: inputs, before, after, difference }, null, 2));
  else io.out([`${info.name} · ${given.name ?? 'inputs'} · ${now}`,
    !ok ? 'Incomplete comparison' : difference ? `First difference: ${difference.name}` : 'Same result',
    ...[before, after].flatMap((run, i) => [`${i ? 'After' : 'Before'}  ${JSON.stringify(run.result ?? run.needs ?? run.status)}`, ...(run.why ?? []), ...(run.problems ?? [])]),
  ].join('\n'));
  return ok ? 0 : 1;
}

export function defaultExample(source: Source, options: Options) {
  const suite = readSuite(source.file, options['--tests'], true);
  const info = oneDecision(source);
  const now = clock(options['--now'] ?? suite.now);
  source.warnings.push(...suite.warnings);
  const example = suite.cases.find((c) => decideCase(source.decider, info.name, c.inputs, { now, explain: 'none' }).status === 'decided');
  if (example) return { inputs: example.inputs, now, name: example.name };
  if (info.inputs.length === 1 && options['--vary']) {
    const [key, values] = assignment(options['--vary']);
    if (info.inputs[0].name === key) return { inputs: { [key]: range(values).from }, now };
  }
  throw new UsageError('Give a starting case with --case or --input.');
}

export function testLimits(file: string, options: Options, io: CliIo, asJson: boolean) {
  try {
    const source = readSource(file, options);
    const tests = readSuite(source.file, options['--tests']);
    // With --decision or --service, change only the logic that the selection uses.
    const scope = options['--decision'] || options['--service'] ? source.modelSource.decisions : undefined;
    const result = challenge(source.modelSource, tests.cases, clock(options['--now'] ?? tests.now), scope);
    const warnings = [...source.warnings, ...tests.warnings];
    const ok = !result.questions && !result.omitted && !result.trials.some((t) => t.status === 'invalid');
    if (asJson) io.out(JSON.stringify({ ok, ...result, warnings }, null, 2));
    else {
      warnings.forEach((s) => io.err(s));
      const lines = [`${result.passed} tests passed, ${result.skipped} skipped. ${result.trials.length} changes tried, ${result.omitted} omitted.`];
      for (const t of result.trials) {
        const q = t.question;
        lines.push(`${t.status.toUpperCase()}  ${t.decision}${t.rule ? ' rule ' + t.rule : ''}: ${changedText(t.before, t.after)}`);
        if (q) lines.push(`  In "${q.caseName}", set ${q.field} to ${t.limit}. What should ${q.result} be?`);
        else if (t.caughtBy) lines.push(`  Caught by ${t.caughtBy.join(', ')}.`);
        else lines.push('  ' + (t.reason ?? `No example found in ${t.tried} attempts (${t.errors} incomplete).`));
      }
      lines.push(`${result.questions} questions. A change without an example can still matter.`);
      io.out(lines.join('\n'));
    }
    return ok ? 0 : 1;
  } catch (e) {
    const message = (e as Error).message;
    if (asJson) io.out(JSON.stringify({ ok: false, problems: [message] }));
    else io.err(message);
    return e instanceof UsageError ? 2 : 1;
  }
}
