/** The source commands share a model reader with the compiler and a case runner with batch. */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { CliIo } from './cli';
import type { DecisionInfo, DecisionOutcome } from './compile';
import { decideCase } from './decision/case';
import { inputText } from './decision/script';
import { compareRecord, isObject, savedRun } from './decision/replay';
import { clock, oneDecision, readSource, readSuite, requireFile, UsageError, writeNew, type Options, type Source } from './cli-source';
import { explore, defaultExample } from './cli-explore';
import { diffModels } from './cli-diff';

const selection = ['--decision', '--service', '--json'];
const caseOptions = [...selection, '--input', '--case', '--tests', '--now', '--allow-missing', '--record'];
const allowed: Record<string, string[]> = {
  inspect: [...selection, '--example', '--tests'],
  decide: [...caseOptions, '--explain'],
  explain: caseOptions,
  explore: [...selection, '--case', '--input', '--tests', '--now', '--set', '--split', '--vary', '--reverse', '--step', '--want'],
  replay: ['--record', '--json', '--original'],
  diff: [...selection, '--tests', '--now', '--html'],
};
export const SOURCE_COMMANDS = Object.keys(allowed);
const flags = ['--json', '--example', '--allow-missing'];

function parse(command: string, args: string[]) {
  const files: string[] = [];
  const options: Options = Object.create(null);
  let rest = false;
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (rest || !value.startsWith('-')) { files.push(value); continue; }
    if (value === '--') { rest = true; continue; }
    const at = value.indexOf('=');
    const key = at < 0 ? value : value.slice(0, at);
    if (!allowed[command].includes(key)) throw new UsageError(`Unknown option "${key}" for ${command}.`);
    if (Object.hasOwn(options, key)) throw new UsageError(`Give ${key} only once.`);
    if (flags.includes(key)) {
      if (at >= 0) throw new UsageError(`${key} takes no value.`);
      options[key] = 'true';
    } else {
      const arg = at < 0 ? args[++i] : value.slice(at + 1);
      if (!arg?.trim() || (at < 0 && /^--/.test(arg))) throw new UsageError(`${key} needs a value.`);
      options[key] = arg;
    }
  }
  if (command === 'diff') {
    if (files.length !== 2) throw new UsageError('Give the two models. Try "dmn diff before.dmn after.dmn".');
  } else if (files.length !== 1) {
    throw new UsageError(files.length ? 'Give one model. Put --input before the inputs file.' : 'Give a DMN file.');
  }
  if (options['--service'] && options['--decision']) throw new UsageError('Give --decision or --service, not both.');
  if (options['--tests'] && !options['--case'] && !['inspect', 'diff', 'explore'].includes(command)) throw new UsageError('Use --tests with --case.');
  return { files, options };
}

function readJson(path: string, io: CliIo, record = false): unknown {
  const text = path === '-' ? (io.stdin?.() ?? inputText(readFileSync(0))) : inputText(readFileSync(requireFile(path)));
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch {
    const help = record ? 'Give one record. From an APM file, select one line and pass it with --record -.' : 'Give one JSON object.';
    throw new UsageError(`Invalid JSON in ${path === '-' ? 'standard input' : path}. ${help}`);
  }
}

/** A real case when there is one. A template with explicit blanks otherwise. */
function example(source: Source, info: DecisionInfo, tests?: string) {
  const suite = readSuite(source.file, tests, true);
  source.warnings.push(...suite.warnings);
  const names = new Set(info.results.map((r) => r.name));
  const order = (c: typeof suite.cases[number]) => Number(Object.keys(c.expect).some((n) => names.has(n)));
  const now = clock(suite.now);
  for (const c of [...suite.cases].sort((a, b) => order(b) - order(a))) {
    if (decideCase(source.decider, info.name, c.inputs, { now, explain: 'none' }).status === 'decided') return { name: c.name, inputs: c.inputs };
  }
  return { inputs: Object.fromEntries(info.inputs.map((i) => [i.name, null])) };
}

function inspect(source: Source, options: Options, io: CliIo) {
  const { identity, decider } = source;
  const sample = options['--example'] ? example(source, oneDecision(source), options['--tests']) : undefined;
  const data = { ...identity, decisions: decider.decisions, otherDecisions: decider.otherDecisions, example: sample, warnings: source.warnings };
  if (options['--json']) io.out(JSON.stringify(data, null, 2));
  else {
    const fields = (items: DecisionInfo['inputs']) => items.map((i) => `${i.name}${i.type ? ` (${i.type})` : ''}`).join(', ') || 'none';
    const lines = [`${identity.model.name}  ·  ${identity.model.sha256.slice(0, 12)}`];
    for (const d of decider.decisions) {
      lines.push('', `${d.name} (${d.kind})`, `  Inputs: ${fields(d.inputs)}`, `  Results: ${fields(d.results)}`);
      for (const i of d.inputs) if (i.fromDecision) lines.push(`  ${i.name} can come from ${i.fromDecision.inputs.join(', ')}.`);
    }
    if (decider.otherDecisions.length) lines.push('', `Other decisions: ${decider.otherDecisions.join(', ')}.`);
    if (sample) lines.push('', sample.name ? `Example from "${sample.name}"` : 'Template. Replace the null values with your inputs.', JSON.stringify(sample.inputs, null, 2));
    io.out(lines.join('\n'));
    for (const warning of source.warnings) io.err(warning);
  }
  return 0;
}

export function outcomeLines(outcome: DecisionOutcome): string[] {
  const lines = [`${outcome.decision} · ${outcome.status}`];
  for (const [k, v] of Object.entries(outcome.result ?? {})) lines.push(`  ${k} = ${JSON.stringify(v)}`);
  if (outcome.needs?.length) lines.push(`Give a value for ${outcome.needs.map((n) => n.name).join(', ')}.`);
  if (outcome.why?.length) lines.push('', ...outcome.why);
  if (outcome.trace) {
    lines.push('', 'Steps');
    for (const d of outcome.trace.decisions) {
      lines.push(`  ${d.decision} = ${JSON.stringify(d.value)}${d.rules?.length ? ` (rules ${d.rules.join(', ')})` : ''}`);
      for (const note of d.notes ?? []) lines.push(`    ${note}`);
    }
    for (const c of outcome.trace.calls) lines.push(`  ${c.function}(${JSON.stringify(c.arguments)}) = ${JSON.stringify(c.result)}`);
  }
  return [...lines, ...(outcome.problems ?? [])];
}

export function inputCase(source: Source, options: Options, io: CliIo) {
  const name = options['--case'], path = options['--input'];
  if (name && path) throw new UsageError('Give --input or --case, not both.');
  if (name) {
    const tests = readSuite(source.file, options['--tests']);
    const found = tests.cases.filter((c) => c.name === name);
    if (found.length > 1) {
      const rows = tests.cases.flatMap((c, i) => c.name === name ? [i + 1] : []);
      throw new UsageError(`Cases ${rows.join(', ')} are named "${name}". Give each case a different name.`);
    }
    if (!found.length) throw new UsageError(`No case named "${name}". Cases include ${tests.cases.slice(0, 6).map((c) => JSON.stringify(c.name)).join(', ')}.`);
    source.warnings.push(...tests.warnings);
    return { inputs: found[0].inputs, now: clock(options['--now'] ?? tests.now) };
  }
  if (!path) throw new UsageError(`Give --input inputs.json, --input - or --case "name". Try "dmn inspect ${basename(source.file)}".`);
  const inputs = readJson(path, io);
  if (!isObject(inputs)) throw new UsageError('Give one JSON object with the input names and values.');
  return { inputs, now: clock(options['--now']) };
}

function decide(command: string, source: Source, options: Options, io: CliIo) {
  const info = oneDecision(source);
  const explain = command === 'explain' ? 'full' : options['--explain'] ?? 'brief';
  if (explain !== 'none' && explain !== 'brief' && explain !== 'full') throw new UsageError('--explain takes none, brief or full.');
  const { inputs, now } = inputCase(source, options, io);
  const allowMissing = !!options['--allow-missing'];
  const record = options['--record'];
  const result = decideCase(source.decider, info.name, inputs, { now, allowMissing, explain: record && explain === 'none' ? 'brief' : explain });
  if (record) {
    const data = {
      type: 'dmn-decision-record', recordVersion: 1, id: randomUUID(), time: new Date().toISOString(),
      ...source.identity, now, inputs, allowMissing, ...result, needs: result.needs?.map((n) => n.name),
    };
    writeNew(record, JSON.stringify(data, null, 2) + '\n', '.json');
  }
  if (explain === 'none') delete result.why;
  if (options['--json']) io.out(JSON.stringify({ ...result, now, warnings: source.warnings }, null, 2));
  else {
    for (const warning of source.warnings) io.err(warning);
    io.out(outcomeLines(result).join('\n'));
  }
  return result.status === 'decided' ? 0 : result.status === 'needs-input' ? 4 : 1;
}

function replay(file: string, options: Options, io: CliIo) {
  const path = options['--record'];
  if (!path) throw new UsageError('Give --record and the file with the decision record.');
  const saved = savedRun(readJson(path, io, true));
  if (typeof saved === 'string') throw new UsageError(saved);
  const now = clock(saved.now);
  const run = (model: string) => {
    const source = readSource(model, { '--decision': saved.decision });
    const answer = decideCase(source.decider, saved.decision, saved.inputs, { now, allowMissing: saved.allowMissing, explain: 'full' });
    return { ...compareRecord(saved, source.identity, answer), identity: source.identity, answer, warnings: source.warnings };
  };
  const original = options['--original'] ? run(options['--original']) : undefined;
  const current = run(file);
  const verified = (r: typeof current) => r.same && !r.differences.length && r.answer.status === 'decided';
  const ok = original ? verified(original) && current.same && current.answer.status === 'decided' : verified(current);
  const previous = { decision: saved.decision, status: saved.status, result: saved.result, needs: saved.needs, why: saved.why };
  if (options['--json']) io.out(JSON.stringify({ ok, now, previous, original, current }, null, 2));
  else {
    const describe = (name: string, r: typeof current) => [
      '', `${name} · ${r.same ? 'same answer' : 'different answer'}`, ...r.differences, ...r.warnings, ...outcomeLines(r.answer),
    ];
    io.out([`Recorded at ${now} · ${saved.status}`, JSON.stringify(previous.result ?? previous.needs ?? null), ...(saved.why ?? []),
      ...(original ? describe('Original', original) : []), ...describe('Current', current)].join('\n'));
  }
  return ok ? 0 : 1;
}

export function runSource(command: string, args: string[], io: CliIo): number {
  try {
    const { files, options } = parse(command, args);
    if (command === 'diff') return diffModels(files[0], files[1], options, io);
    if (command === 'replay') return replay(files[0], options, io);
    const source = readSource(files[0], options);
    if (command === 'inspect') return inspect(source, options, io);
    if (command === 'explore') {
      const given = options['--case'] || options['--input'] ? { ...inputCase(source, options, io), name: options['--case'] } : defaultExample(source, options);
      return explore(source, options, given, io);
    }
    return decide(command, source, options, io);
  } catch (e) {
    const message = (e as Error).message.split('\n')[0];
    const examples: Record<string, string> = {
      inspect: 'inspect model.dmn', decide: 'decide model.dmn --input case.json',
      explain: 'explain model.dmn --case "Large order"', replay: 'replay model.dmn --record decision.json',
      diff: 'diff before.dmn after.dmn', explore: 'explore model.dmn --vary "quantity=1..100"',
    };
    const hint = `Try 'dmn ${examples[command]}'. Run "dmn help ${command}" for the options.`;
    if (args.slice(0, args.includes('--') ? args.indexOf('--') : args.length).includes('--json')) io.out(JSON.stringify({ status: 'error', problems: [message], hint }));
    else io.err(`${message}\n${hint}`);
    return e instanceof UsageError ? 2 : 1;
  }
}
