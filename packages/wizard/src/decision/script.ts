/**
 * The decision script of an APM package: `scripts/decide.mjs` in the skill folder. It is this file, the decider
 * and the engine in one ES module for Node (scripts/build.mjs bundles it). It needs nothing else: no npm install,
 * no network. It reads the model from `../assets/` and refuses to run when a file there is not the file that
 * was built.
 *
 *   node scripts/decide.mjs describe ["<decision>"]
 *   node scripts/decide.mjs decide <inputs.json | JSON text | -> [--decision "<name>"] [--explain none|brief|full]
 *   node scripts/decide.mjs check
 *
 * The output is JSON on standard output. Exit codes: 0 decided, 1 an error, 2 a wrong command line or input
 * text, 3 a changed package file, 4 inputs are missing (see `needs`).
 */
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_VERSION, parseClock } from '@dmn-workbench/engine';
import { createDecider, type DecideOptions, type DecisionOutcome, type ExplainLevel, type TestCaseLike } from './decider';
import { identityOf } from './identity';

/** The file `assets/manifest.json` of a skill. The build writes it; see package.ts. */
export interface SkillManifest {
  format: 'dmn-decision-skill';
  formatVersion: 1;
  package: { name: string; version: string };
  skill: string;
  /** The version of @trohde/dmn that built the package. */
  builtWith: string;
  /** `version`: the version of the model, from `<name>.service.yaml` (since 1.19). */
  model: { name: string; namespace: string; version?: string; file: string; sha256: string };
  imports: { name?: string; namespace: string; file: string; sha256: string }[];
  /** The decision service that the skill offers, when one was selected (since 1.19). */
  service?: string;
  /** The decisions that the skill offers, by name. Empty: the default of the decider. */
  decisions: string[];
  /** `now`: the time for `now()` and `today()` in the test cases (since 1.17.1), as the build ran them. */
  tests?: { file: string; sha256: string; count: number; now?: string };
}

/** The last line of a message about a wrong command line or input: where the usage is. */
const HELP_HINT = 'Run "node scripts/decide.mjs --help" for the usage.';

export const SCRIPT_USAGE = `Usage:
  node scripts/decide.mjs describe                  what this skill decides: the decisions and their inputs
  node scripts/decide.mjs describe "<decision>"     the inputs of a decision as JSON Schema, its result, an example
  node scripts/decide.mjs decide <inputs> [options] decide; the result, the reason and the missing inputs as JSON
  node scripts/decide.mjs check [--now <time>]      run the test cases that came with the model
  node scripts/decide.mjs --version

<inputs> is a .json file, JSON text that starts with { (one case) or [ (a list of cases), or - (standard input).
A case is an object with a value for each input, by input name, and for each field of a structure. Give null only
for a value that does not apply. Leave out a value that is not known: the script then says that it is missing.

Options of decide:
  --decision "<name>"   the decision to make; needed when the skill offers more than one
  --explain <level>     brief (default): the rule and its notes for each result; full: every step; none
  --allow-missing       decide also when inputs are missing (they are read as null)
  --now <time>          the time for now() and today() in the model, as ISO text with a time zone offset, for
                        example 2026-12-09T10:00:00Z or 2026-12-09T10:00:00+01:00: today() is the date at that
                        offset (default: the time of the call, and the time zone of the computer)
  --record <file>       add one line for each case to this JSON Lines file: the record of the decision (also of
                        needs-input and error); the folder must exist. Keep it outside the skill folder.

Option of check:
  --now <time>          the time for now() and today() in the test cases (default: "now" of the test file,
                        else the time of the run)

Exit code: 0 decided, 1 an error, 2 a wrong command line or input, 3 a package file was changed, 4 inputs missing.`;

export interface ScriptIo {
  out: (text: string) => void;
  err: (text: string) => void;
  /** The text of standard input. */
  stdin: () => string;
}

/**
 * The text of an inputs file or of standard input. UTF-8, with or without a byte order mark, and UTF-16 with a
 * byte order mark: Windows PowerShell 5.1 writes UTF-16 with `>` and `Out-File`.
 */
export function inputText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}

/** The SHA-256 of a text with LF line ends, as the build counts it: Git can change the line ends of a file (CRLF, CR). */
const sha256 = (text: string) => createHash('sha256').update(text.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
const json = (value: unknown) => JSON.stringify(value, null, 2);

/** Runs the script with the arguments after the script name. `assets`: the folder with manifest.json. */
export function runDecisionScript(argv: string[], assets: string, io: ScriptIo): number {
  // a wrong command or option gets the whole usage; a wrong value or input only the message
  const usage = (message: string, full = false) => {
    io.err(full ? `${message}\n\n${SCRIPT_USAGE}` : `${message}\n${HELP_HINT}`);
    return 2;
  };
  if (argv.length === 0) return usage('Give a command.', true);
  if (argv.includes('-h') || argv.includes('--help') || argv[0] === 'help') {
    io.out(SCRIPT_USAGE);
    return 0;
  }
  const manifestPath = resolve(assets, 'manifest.json');
  // the path in a message is in the skill folder: an agent log must not show the folders of the user
  if (!existsSync(manifestPath)) {
    io.err('The file assets/manifest.json is missing. The skill is not complete: install the package again.');
    return 3;
  }
  let manifest: SkillManifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as SkillManifest; } catch (e) {
    io.err(`The file assets/manifest.json is not valid JSON (${(e as Error).message}). The skill is not complete: install the package again.`);
    return 3;
  }
  if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
    const model = `model "${manifest.model.name}"${manifest.model.version ? ` version ${manifest.model.version}` : ''} (sha256 ${manifest.model.sha256.slice(0, 12)})${manifest.service ? `, service "${manifest.service}"` : ''}`;
    io.out(`${manifest.package.name} ${manifest.package.version}: ${model}, built with @trohde/dmn ${manifest.builtWith}, engine ${ENGINE_VERSION}`);
    return 0;
  }

  // The files must be the files that were built: the hash of each one is in the manifest.
  const read = (file: string, expected: string, refused = 'A decision from a changed model is not made.'): string | undefined => {
    const path = resolve(assets, file);
    if (!existsSync(path)) { io.err(`The file assets/${file} is missing. Install the package again.`); return undefined; }
    const text = readFileSync(path, 'utf8');
    if (sha256(text) !== expected) {
      io.err(`The file assets/${file} is not the file that was built: its SHA-256 is not the one in assets/manifest.json. ${refused} Build the package again with @trohde/dmn, or install it again.`);
      return undefined;
    }
    return text;
  };
  const dmnXml = read(manifest.model.file, manifest.model.sha256);
  if (dmnXml === undefined) return 3;
  const imports: string[] = [];
  for (const imp of manifest.imports ?? []) {
    const text = read(imp.file, imp.sha256);
    if (text === undefined) return 3;
    imports.push(text);
  }
  const cases = (): TestCaseLike[] | undefined => {
    if (!manifest.tests) return [];
    const text = read(manifest.tests.file, manifest.tests.sha256, 'The test cases of a changed file are not used.');
    return text === undefined ? undefined : (JSON.parse(text) as TestCaseLike[]);
  };

  const made = createDecider({ dmnXml, imports, ...(manifest.decisions?.length ? { decisions: manifest.decisions } : {}) });
  if (!made.decider) {
    io.err(`The model "${manifest.model.name}" has errors:\n${made.problems.map((p) => `  ${p}`).join('\n')}`);
    return 1;
  }
  const decider = made.decider;
  const command = argv[0];
  // "--now=<time>" is "--now <time>" (since 1.17.5), as in the command dmn
  const rest = argv.slice(1).flatMap((a) => {
    const m = /^(--(?:decision|explain|now|record))=([\s\S]*)$/.exec(a);
    return m ? [m[1], m[2]] : [a];
  });
  const unknownDecision = (name: string) =>
    `"${name}" is not a decision of this model. The decisions of the skill: ${decider.decisions.map((d) => `"${d.name}"`).join(', ')}.${decider.otherDecisions.length ? ` Other decisions of the model: ${decider.otherDecisions.map((n) => `"${n}"`).join(', ')}.` : ''}`;
  const clockError = (text: string) => parseClock(text, '--now').error;

  if (command === 'describe') {
    if (rest.length > 1) return usage('Give one decision name. Put quotes around a name with spaces.');
    if (!rest.length) {
      io.out(json({
        skill: manifest.skill,
        package: `${manifest.package.name}@${manifest.package.version}`,
        model: { name: decider.model.name, ...(decider.model.description?.trim() ? { description: decider.model.description.trim() } : {}) },
        decisions: decider.decisions.map((d) => ({
          name: d.name,
          kind: d.kind,
          ...(d.question ? { question: d.question } : {}),
          ...(d.description ? { description: d.description } : {}),
          results: d.results.map((r) => r.name),
          inputs: d.inputs.map((i) => i.name),
        })),
        ...(decider.otherDecisions.length ? { otherDecisions: decider.otherDecisions } : {}),
        next: 'describe "<decision>" gives the inputs as JSON Schema and an example. decide <inputs> --decision "<decision>" decides.',
      }));
      return 0;
    }
    const info = decider.info(rest[0]);
    if (!info) return usage(unknownDecision(rest[0]));
    const all = cases();
    if (all === undefined) return 3;
    // an example: the inputs of the first test case of this decision (it expects one of its results) that gives a
    // value for every input of the decision; else of the first test case that gives a value for every input
    const names = info.inputs.map((i) => i.name);
    const results = info.results.map((r) => r.name);
    const full = (c: TestCaseLike) => names.every((n) => c.inputs && n in c.inputs);
    const expects = (c: TestCaseLike) => results.some((r) => c.expect && r in c.expect);
    const sample = all.find((c) => full(c) && expects(c)) ?? all.find(full);
    let example: { name: string; inputs: Record<string, unknown>; note?: string } | undefined = sample
      ? { name: sample.name, inputs: Object.fromEntries(names.map((n) => [n, sample.inputs[n]])) }
      : undefined;
    // A decision service with input decisions: a test case gives the inputs of those decisions, not their values.
    // The script makes the values from the first test case that it can, as a caller would.
    const made = info.inputs.filter((i) => i.fromDecision);
    if (!example && made.length) {
      const gives = (c: TestCaseLike) => info.inputs.every((i) => (i.fromDecision ? i.fromDecision.inputs : [i.name]).every((n) => c.inputs && n in c.inputs));
      for (const c of [...all.filter(expects), ...all.filter((c) => !expects(c))].filter(gives)) {
        const values: Record<string, unknown> = {};
        for (const i of info.inputs) {
          if (!i.fromDecision) { values[i.name] = c.inputs[i.name]; continue; }
          const out = decider.decide(c.inputs, { decision: i.fromDecision.name, explain: 'none', ...(manifest.tests?.now ? { now: manifest.tests.now } : {}) });
          if (out.status !== 'decided' || !out.result) break;
          values[i.name] = out.result[i.fromDecision.name] ?? null;
        }
        if (Object.keys(values).length < info.inputs.length) continue;
        example = { name: c.name, inputs: values, note: `The values of ${made.map((i) => `"${i.name}"`).join(', ')} come from decide --decision "<that decision>" with the inputs of this test case.` };
        break;
      }
    }
    io.out(json({ ...info, inputSchema: decider.inputSchema(info.name), ...(example ? { example } : {}) }));
    return 0;
  }

  if (command === 'check') {
    let now = manifest.tests?.now;
    if (rest[0] === '--now') {
      if (rest.length < 2) return usage('--now needs a time, for example 2026-12-09T10:00:00Z.');
      now = rest[1];
    }
    if (rest.length && (rest[0] !== '--now' || rest.length > 2)) return usage('"check" takes no arguments, only --now <time>.', true);
    const all = cases();
    if (all === undefined) return 3;
    if (!all.length) {
      io.out(json({ total: 0, passed: 0, failed: 0, note: 'The package has no test cases.' }));
      return 0;
    }
    const wrongNow = now !== undefined ? clockError(now) : undefined;
    if (wrongNow) return usage(wrongNow);
    const outcome = decider.check(all, now);
    io.out(json({ ...outcome, ...(now ? { now } : {}), cases: outcome.cases.filter((c) => !c.pass) }));
    return outcome.failed ? 1 : 0;
  }

  if (command !== 'decide') return usage(`Unknown command "${command}".`, true);
  const options: DecideOptions = {};
  let source: string | undefined;
  let record: string | undefined;
  const given = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    // an option given two times: the agent meant one of them, and the script does not guess which
    if (a.startsWith('--')) {
      if (given.has(a)) return usage(`Give ${a} one time.`);
      given.add(a);
    }
    const value = () => {
      const v = rest[++i];
      return v === undefined || /^--[a-z]/i.test(v) ? undefined : v;
    };
    if (a === '--decision') { const v = value(); if (v === undefined) return usage('--decision needs a name.'); options.decision = v; }
    else if (a === '--explain') {
      const v = value();
      if (v !== 'none' && v !== 'brief' && v !== 'full') return usage('--explain must be none, brief or full.');
      options.explain = v as ExplainLevel;
    } else if (a === '--allow-missing') options.allowMissing = true;
    else if (a === '--now') {
      const v = value();
      if (v === undefined) return usage('--now needs a time, for example 2026-12-09T10:00:00Z.');
      const wrong = clockError(v);
      if (wrong) return usage(wrong);
      options.now = v;
    }
    else if (a === '--record') { const v = value(); if (v === undefined) return usage('--record needs a file name.'); record = v; }
    else if (a.startsWith('--')) return usage(`Unknown option "${a}".`, true);
    else if (source === undefined) source = a;
    else return usage(`Give the inputs one time. "${a}" is one too many. Put quotes around a decision name with spaces.`);
  }
  if (source === undefined) return usage('Give the inputs: a .json file, JSON text, or - for standard input.', true);
  // the decision: a wrong name, or no name where the skill has more than one, is a wrong command line (since 1.17.5)
  if (options.decision !== undefined && !decider.info(options.decision)) return usage(unknownDecision(options.decision));
  if (options.decision === undefined && decider.decisions.length > 1)
    return usage(`Name the decision with --decision: ${decider.decisions.map((d) => `"${d.name}"`).join(', ')}.`);
  let text: string;
  if (source === '-') text = io.stdin();
  else if (/^\s*[[{]/.test(source)) text = source;
  else if (existsSync(source)) {
    if (statSync(source).isDirectory()) return usage(`The inputs "${source}" are a folder. Give a .json file, JSON text, or - for standard input.`);
    text = inputText(readFileSync(source));
  } else return usage(`The inputs "${source}" are not a file, and not JSON text that starts with { (one case) or [ (a list of cases).`);
  let parsed: unknown;
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) {
    if (e instanceof RangeError) return usage('The inputs are nested too deeply (more than about 1000 levels).');
    return usage(`The inputs are not valid JSON: ${(e as Error).message}`);
  }

  if (parsed === null || typeof parsed !== 'object') return usage(`The inputs must be a JSON object (one case) or a list of cases, not ${JSON.stringify(parsed)}.`);
  const many = Array.isArray(parsed);
  const list = many ? (parsed as unknown[]) : [parsed];
  // the record keeps the reason, also when the output has none
  const keepWhy = record !== undefined && options.explain === 'none';
  let decided: DecisionOutcome[];
  try { decided = list.map((inputs) => decider.decide(inputs, keepWhy ? { ...options, explain: 'brief' } : options)); } catch (e) {
    if (e instanceof RangeError) return usage('The inputs are nested too deeply (more than about 1000 levels).');
    throw e;
  }
  const outcomes = keepWhy ? decided.map(({ why: _why, ...rest }) => rest) : decided;
  if (record && outcomes.length) {
    const time = new Date().toISOString();
    const identity = identityOf({ model: manifest.model, imports: manifest.imports, ...(manifest.service ? { service: manifest.service } : {}), engine: ENGINE_VERSION, builtWith: manifest.builtWith });
    const lines = outcomes.map((o, i) => JSON.stringify({
      type: 'dmn-decision-record',
      recordVersion: 1,
      id: randomUUID(),
      time,
      package: manifest.package,
      // the identity: the hash of each file that the engine read (the model and each model that it imports), the
      // version of the model, the service, and the versions of the engine and of the builder
      ...identity,
      decision: o.decision,
      status: o.status,
      ...(options.now ? { now: options.now } : {}),
      inputs: list[i],
      // a replay must read missing inputs as this run did (since @trohde/dmn 1.29.1)
      allowMissing: options.allowMissing === true,
      ...(o.result ? { result: o.result } : {}),
      ...(decided[i].why ? { why: decided[i].why } : {}),
      ...(o.needs ? { needs: o.needs.map((n) => n.name) } : {}),
      ...(o.problems ? { problems: o.problems } : {}),
    }));
    try { appendFileSync(record, lines.join('\n') + '\n', 'utf8'); } catch (e) { io.err(`The record was not written to "${record}": ${(e as Error).message}`); return 1; }
  }
  io.out(json(many ? outcomes : outcomes[0]));
  if (outcomes.some((o) => o.status === 'error')) return 1;
  if (outcomes.some((o) => o.status === 'needs-input')) return 4;
  return 0;
}

/** The entry of scripts/decide.mjs. Only when this file is run: a test imports `runDecisionScript`. */
export function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  // a reader that closes the pipe early (`| head`): the decisions are made and recorded, so no stack trace
  process.stdout.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    throw e;
  });
  try {
    process.exitCode = runDecisionScript(process.argv.slice(2), resolve(here, '../assets'), {
      out: (t) => process.stdout.write(t + '\n'),
      err: (t) => process.stderr.write(t + '\n'),
      stdin: () => inputText(readFileSync(0)),
    });
  } catch (e) {
    // one line, not a stack trace with the program text
    process.stderr.write(`The script stopped: ${(e as Error)?.message ?? String(e)}\n`);
    process.exitCode = 1;
  }
}
