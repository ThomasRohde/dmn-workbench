/**
 * Writes an APM package (Agent Package Manager, github.com/microsoft/apm) for a DMN model (Node only). The package
 * has one skill. The skill has a script that makes the decisions of the model with the engine, so an agent that
 * uses the skill gets the same result for the same inputs, with the rule that gave it.
 *
 *   <out>/apm.yml                                   the package: name, version, description (kept when it exists)
 *   <out>/README.md                                 for people (kept when it exists and is not written by dmn-wizard)
 *   <out>/.apm/instructions/<skill>.instructions.md tells the agent to use the skill for these decisions
 *   <out>/.apm/skills/<skill>/SKILL.md              how to use the script
 *   <out>/.apm/skills/<skill>/scripts/decide.mjs    the script: engine, decider, command line (no npm packages)
 *   <out>/.apm/skills/<skill>/assets/manifest.json  the names, the versions and the SHA-256 of each model file
 *   <out>/.apm/skills/<skill>/assets/<model>.dmn    the model, and its imports in assets/imports/
 *   <out>/.apm/skills/<skill>/assets/tests.json     the test cases of the model, for `decide.mjs check`
 *   <out>/.apm/skills/<skill>/references/decisions.md  the inputs and the results of each decision, in words
 *
 * The build owns the skill folder and the instructions file: it removes them and writes them again. The same
 * model and the same options give the same bytes, so the hashes in apm.lock.yaml change only when the model does.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { parseDmn } from '@dmn-workbench/engine';
import { findImportedFiles } from '../model-files';
import type { Problem } from '../types';
import { WIZARD_VERSION } from '../version';
import { createDecider, type CheckOutcome, type Decider, type DecisionInfo, type TestCaseLike } from './decider';
import type { SkillManifest } from './script';
import type { JsonSchema } from './schema';

export interface DecisionPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. Without it, the files next to the model (as for the wizard). */
  imports?: { path?: string; text: string }[];
  /** The folder of the package. Default: `<name of the model file>-apm` next to the model. */
  outDir?: string;
  /** The name of the package and of the skill: small letters, digits and hyphens. Default: from the file name. */
  name?: string;
  /** The version in apm.yml. Default: the version in the apm.yml that is there, else 1.0.0. */
  version?: string;
  /** The description in apm.yml. Default: from the model. */
  description?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. `false`: no test cases. */
  tests?: string | false;
  /**
   * The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file, else the
   * time of the build. The package keeps a time that is given, so that `decide.mjs check` runs the cases with the
   * same time. It does not keep the time of the build: then each build would give other bytes.
   */
  now?: string;
  /** The decisions that the skill offers, by name. Default: the decision services, else the top decisions. */
  decisions?: string[];
  /** The script. Default: from the build of dmn-wizard. A test can give it. */
  decideJs?: string;
}

export interface DecisionPackageFile {
  /** The path from the package folder, with "/". */
  path: string;
  bytes: number;
}

export interface DecisionPackageResult {
  ok: boolean;
  problems: Problem[];
  /** The full path of the package folder. */
  outDir?: string;
  name?: string;
  version?: string;
  /** The files that this build wrote. */
  files?: DecisionPackageFile[];
  /** The result of the test cases, when the model has them. */
  tests?: Pick<CheckOutcome, 'total' | 'passed' | 'failed'>;
  /** The decisions that the skill offers. */
  decisions?: string[];
}

const here = dirname(fileURLToPath(import.meta.url));
const MARK = '<!-- Written by dmn-wizard. It is written again at each build, unless you remove this line. -->';
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** The SHA-256 of a text with LF line ends: Git can change the line ends of a file, the model stays the same. */
export const textHash = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n'), 'utf8').digest('hex');

/** A name for a package from a file name: "PSD2 SCA exemptions.dmn" is "psd2-sca-exemptions". */
export function packageNameFor(file: string): string {
  const slug = basename(file).replace(/\.(dmn|xml)$/i, '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  return slug || 'decision';
}

/**
 * The decision script. Next to the compiled code (dist/, the extension) it is in assets.json. From the sources
 * (tests, development) it is bundled with esbuild, so it is never out of date.
 */
export async function loadDecisionScript(): Promise<string> {
  const prebuilt = resolve(here, 'assets.json');
  if (existsSync(prebuilt)) {
    const assets = JSON.parse(readFileSync(prebuilt, 'utf8')) as { decideJs?: unknown };
    if (typeof assets.decideJs === 'string') return assets.decideJs;
    throw new Error(`${prebuilt} has no decision script. Build dmn-wizard again ("npm run build -w @dmn-workbench/wizard").`);
  }
  const entry = resolve(here, 'script-main.ts');
  if (!existsSync(entry)) throw new Error('The decision script is not built. Run "npm run build -w @dmn-workbench/wizard" first.');
  const { bundleDecisionScript } = await import('./bundle-script');
  return bundleDecisionScript(entry);
}

/**
 * Writes the characters that a reader cannot see (control characters, zero-width and direction marks, the byte
 * order mark) as escapes. The minifier writes them as they are in strings, template literals and regular
 * expressions, where an escape means the same. `apm install` and `apm audit` warn about such characters.
 */
export const visibleScript = (js: string) =>
  js.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, (c) => `\\u${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

const yamlText = (value: string) => (/^[\w .,()/-]*$/.test(value) && !/^[\d.-]|: |^\s|\s$/.test(value) && value !== '' ? value : JSON.stringify(value));
const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);
// a sentence ends before a capital letter: "Art. 10a" is not the end of one
const firstSentence = (text: string) => (/^[\s\S]*?[.!?](?=\s+[A-Z"]|\s*$)/.exec(text.trim())?.[0] ?? text.trim()).replace(/\s+/g, ' ');
/** A text as a sentence: one end mark, also after a question ("…?" stays, never "…?."). */
const sentence = (text: string) => text.trim().replace(/[.]$/, '') + (/[?!]$/.test(text.trim()) ? '' : '.');
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const quoted = (names: string[]) => list(names.map((n) => `"${n}"`));

/** The allowed values of a schema in words, for the reference file. */
function allowedText(schema: JsonSchema): string {
  const items = schema.type === 'array' && schema.items && typeof schema.items === 'object' ? (schema.items as JsonSchema) : schema;
  const parts: string[] = [];
  if (Array.isArray(items.enum)) parts.push(`one of ${items.enum.map((v) => JSON.stringify(v)).join(', ')}`);
  if (items.minimum !== undefined) parts.push(`${items.minimum} or more`);
  if (items.exclusiveMinimum !== undefined) parts.push(`more than ${items.exclusiveMinimum}`);
  if (items.maximum !== undefined) parts.push(`${items.maximum} or less`);
  if (items.exclusiveMaximum !== undefined) parts.push(`less than ${items.exclusiveMaximum}`);
  return parts.join(', ');
}

function fieldLines(schema: JsonSchema, indent: string, depth = 0): string[] {
  const items = schema.type === 'array' && schema.items && typeof schema.items === 'object' ? (schema.items as JsonSchema) : schema;
  const props = items.properties as Record<string, JsonSchema> | undefined;
  if (!props || depth > 3) return [];
  return Object.entries(props).flatMap(([name, s]) => {
    const kind = s.type === 'array' ? `list${(s.items as JsonSchema | undefined)?.type ? ` of ${(s.items as JsonSchema).type}` : ''}` : (s.format as string | undefined) ?? (s.type as string | undefined) ?? 'any value';
    const allowed = allowedText(s);
    const about = typeof s.description === 'string' ? ` ${s.description}` : '';
    return [`${indent}- \`${name}\` (${kind}${allowed ? `; ${allowed}` : ''}).${about}`, ...fieldLines(s, indent + '  ', depth + 1)];
  });
}

/** references/decisions.md: each decision with its inputs and its results, in words. */
function referenceText(decider: Decider, skill: string): string {
  const out = [`# The decisions of "${decider.model.name}"`, '', `The skill "${skill}" makes these decisions with \`scripts/decide.mjs\`. \`describe "<decision>"\` gives the same facts as JSON Schema.`, ''];
  for (const d of decider.decisions) {
    out.push(`## ${d.name}`, '', `A ${d.kind}.${d.question ? ` Question: ${d.question}` : ''}${d.description ? ` ${d.description}` : ''}`.trim(), '');
    out.push('Inputs:', '');
    for (const i of d.inputs) {
      const allowed = allowedText(i.schema);
      out.push(`- **${i.name}**${i.type ? ` (${i.type})` : ''}${allowed ? `: ${allowed}` : ''}.${i.description ? ` ${i.description}` : ''}`);
      out.push(...fieldLines(i.schema, '  '));
    }
    out.push('', 'Results:', '');
    for (const r of d.results) {
      const allowed = r.allowedAnswers ?? allowedText(r.schema);
      out.push(`- **${r.name}**${r.type ? ` (${r.type})` : ''}${allowed ? `: ${allowed}` : ''}.${r.question ? ` ${r.question}` : ''}`);
    }
    out.push('');
  }
  if (decider.otherDecisions.length) out.push('## Other decisions', '', `\`decide --decision "<name>"\` also makes these decisions of the model: ${quoted(decider.otherDecisions)}.`, '');
  return out.join('\n');
}

/** What a decision answers, in a few words: its question, else the questions of its results, else its names. */
function asksOf(d: DecisionInfo): string {
  const questions = d.question ? [d.question] : d.results.map((r) => r.question).filter((q): q is string => !!q);
  const text = questions.length ? questions.map((q) => firstSentence(q)).join(' ') : `${d.name}${d.results.length > 1 || d.results[0]?.name !== d.name ? ` (${d.results.map((r) => r.name).join(', ')})` : ''}`;
  return text.replace(/[.!]$/, '');
}

/** The description of the skill: what it decides and when the agent must use it. At most 1024 characters. */
function skillDescription(decider: Decider): string {
  const names = decider.decisions.map((d) => d.name);
  const about = decider.model.description?.trim() ? ` The model: ${decider.model.description.trim()}` : '';
  const text = `Makes the ${names.length === 1 ? 'decision' : 'decisions'} ${quoted(names)} of the DMN model "${decider.model.name}" with a script: the same inputs always give the same result, with the rule that gave it. Use this skill whenever a task needs ${list(decider.decisions.map(asksOf).map((a) => `"${a}"`))}. Do not make ${names.length === 1 ? 'this decision' : 'these decisions'} by your own reading of the rules.${about}`;
  return cut(text.replace(/\s+/g, ' '), 1024);
}

/** The inputs of a decision in the list of SKILL.md, with the way to get the value of an input decision. */
function inputsText(d: DecisionInfo): string {
  if (!d.inputs.length) return 'Inputs: none.';
  const made = d.inputs.filter((i) => i.fromDecision);
  return `Inputs: ${quoted(d.inputs.map((i) => i.name))}.${made
    .map((i) => ` "${i.name}" is the value of the decision "${i.fromDecision!.name}": make it first with \`--decision "${i.fromDecision!.name}"\`${i.fromDecision!.inputs.length ? ` (inputs ${quoted(i.fromDecision!.inputs)})` : ''}, or give the value that the user gives.`)
    .join('')}`;
}

function skillText(decider: Decider, skill: string, description: string, manifest: SkillManifest, usesClock = false): string {
  const first = decider.decisions[0];
  const call = (d: DecisionInfo) => (decider.decisions.length > 1 ? ` --decision "${d.name}"` : '');
  const testsLine = manifest.tests ? `\`node scripts/decide.mjs check\` runs the ${manifest.tests.count} test cases that came with the model. All must pass.` : 'The package has no test cases.';
  const lines = [
    '---',
    `name: ${skill}`,
    `description: ${JSON.stringify(description)}`,
    '---',
    '',
    `# ${decider.model.name}`,
    '',
    ...(decider.model.description?.trim() ? [decider.model.description.trim().replace(/\s+/g, ' '), ''] : []),
    `This skill makes decisions with a script, not with your own judgement. The script \`scripts/decide.mjs\` runs the DMN model "${decider.model.name}" (\`assets/${manifest.model.file}\`) with a DMN engine. The same inputs always give the same result. The paths here are in the folder of this file.`,
    '',
    '## The decisions',
    '',
    ...decider.decisions.map((d) => `- **${d.name}** (${d.kind})${d.question ? `: ${sentence(d.question)}` : d.description ? `: ${sentence(firstSentence(d.description))}` : '.'} Result: ${quoted(d.results.map((r) => r.name))}. ${inputsText(d)}`),
    '',
    '## How to make a decision',
    '',
    `1. Get the form of the inputs: \`node scripts/decide.mjs describe "${first.name}"\`. It gives each input as JSON Schema${manifest.tests ? ', and an example when a test case fits: `example.inputs` is a full set of inputs from a test case' : ''}. The output can be long: write it to a file and read the part that you need, or read [references/decisions.md](references/decisions.md).`,
    `2. Write the inputs as JSON in a file, for example \`inputs.json\`: one object with a value for each input, by input name, at the top level (not inside \`"inputs"\`). Give each field of a structure too. Use the values of the schema exactly (for example the texts in \`enum\`). Give \`null\` only for an input or a field that does not apply to the case (the user says so, or the facts of the case show it). When you do not know a value, leave it out: the script then answers \`needs-input\`, and you ask the user. Never give \`null\` for a value that is not known: the script reads \`null\` as "no value" and decides.${decider.decisions.length > 1 ? ' One file can have the inputs of all the decisions: a decision does not use an input that it does not need, and `problems` says so.' : ''}`,
    `3. Run \`node scripts/decide.mjs decide inputs.json${call(first)}\`. JSON text in place of the file name also works, and \`-\` reads standard input.`,
    '4. Read the JSON output:',
    '   - `"status": "decided"`: `result` has the value of each result decision, and `why` has the rule that gave it and the notes of that rule. Give the result as the script gives it. Do not change it. `problems` can have warnings, for example a table with no rule for a value that is null: tell the user about a warning that is about the case.',
    '   - `"status": "needs-input"`: `needs` lists the inputs and the fields that have no value, with their form (a field by its path, for example `Request.amount`). Ask the user for them or find them, then run again. Do not guess a value. `problems` can name a value that is wrong, or that the script did not use, for example a misspelled name: correct it too.',
    '   - `"status": "error"`: `problems` says what is wrong. Correct the inputs and run again. Do not give the `result` of an error to the user: the script read the wrong value as null, so the result can be wrong.',
    '',
    'Exit codes: 0 decided, 1 an error, 2 a wrong command line or input, 3 a package file was changed, 4 inputs are missing.',
    '',
    '## Options of `decide`',
    '',
    ...(decider.decisions.length > 1 ? ['- `--decision "<name>"`: the decision to make. It is necessary, because this skill has more than one.'] : []),
    '- `--explain full`: every step of the decision and every function call. `--explain none`: only the result.',
    '- A JSON list of cases (`[{...}, {...}]`) gives a list of results, one for each case.',
    '- `--record decisions.jsonl`: adds one line for each case to that file, with the inputs, the result, the reason, the package version and the SHA-256 of the model. Use it when the decision must be kept as a record.',
    `- \`--now 2026-12-09T10:00:00Z\`: the time for \`now()\` and \`today()\` in the model, when a decision must be made again later with the same result.${usesClock ? ' This model reads the clock: without `--now` it uses the time of the call. Give `--now` when the user names the day of the decision.' : ' This model does not read the clock.'}`,
    '- `--allow-missing`: decide also when inputs are missing (they are read as null). Use it only when the user says so.',
    '',
    '## Rules',
    '',
    '- Use the script for each decision of this skill. Do not decide by reading the model or the policy yourself.',
    '- Tell the user the result, and the reason from `why`. Say that the decision comes from the model.',
    '- If the script says that a package file was changed (exit code 3), stop and tell the user. Do not change the files of this skill.',
    '- Node.js 18 or later is necessary. The script needs no network and no npm packages.',
    '',
    '## More',
    '',
    `- \`node scripts/decide.mjs describe\`: all decisions of the skill${decider.otherDecisions.length ? ', and the other decisions of the model' : ''}.`,
    '- [references/decisions.md](references/decisions.md): the inputs and the results of each decision, in words.',
    `- ${testsLine}`,
    '',
  ];
  return lines.join('\n');
}

function instructionsText(decider: Decider, skill: string): string {
  const names = decider.decisions.map((d) => d.name);
  return [
    '---',
    `description: ${JSON.stringify(`Use the skill ${skill} for ${list(names)}`)}`,
    'applyTo: "**"',
    '---',
    '',
    `For ${names.length === 1 ? 'the decision' : 'the decisions'} ${quoted(names)} (the DMN model "${decider.model.name}"), use the skill "${skill}". ${names.length === 1 ? 'It answers' : 'They answer'} ${list(decider.decisions.map(asksOf).map((a) => `"${a}"`))}. Its script makes the decision by the rules of the model and gives the same result for the same inputs. Do not make ${names.length === 1 ? 'this decision' : 'these decisions'} by your own reading of rules or policy text.`,
    '',
  ].join('\n');
}

function readmeText(decider: Decider, name: string, version: string, skill: string, dmnFile: string, rebuild: string): string {
  const names = decider.decisions.map((d) => d.name);
  const call = names.length > 1 ? ` --decision "${names[0]}"` : '';
  return [
    MARK,
    `# ${name}`,
    '',
    `An APM package with the skill "${skill}": the ${names.length === 1 ? 'decision' : 'decisions'} ${quoted(names)} of the DMN model "${decider.model.name}", as a script that an agent runs. Version ${version}.`,
    '',
    '## Install',
    '',
    'With the [Agent Package Manager](https://github.com/microsoft/apm), in the project of the agent:',
    '',
    '```',
    'apm install <owner>/<repository>[/<path to this folder>]',
    'apm compile',
    '```',
    '',
    '`apm install` copies the skill to `.agents/skills/` (GitHub Copilot, Codex, Cursor) and to `.claude/skills/` (Claude Code), as the targets of the project say. `apm compile` puts the instruction "use the skill for these decisions" into AGENTS.md and CLAUDE.md. `apm audit --ci` fails when an installed file was changed.',
    '',
    '## Use without an agent',
    '',
    '```',
    `node .apm/skills/${skill}/scripts/decide.mjs describe`,
    `node .apm/skills/${skill}/scripts/decide.mjs decide inputs.json${call}`,
    `node .apm/skills/${skill}/scripts/decide.mjs check`,
    '```',
    '',
    '## Change the decision',
    '',
    `Change the model (${dmnFile}) in DMN Workbench, then build this folder again: in this folder, run \`${rebuild}\`. Do not change the files in \`.apm/\` by hand: the script refuses a model file whose SHA-256 is not the one in \`assets/manifest.json\`. Give a new version in \`apm.yml\` (or with \`--package-version\`) for each change.`,
    '',
  ].join('\n');
}

/** A time as ISO text, or a problem. A YAML time without quotes can come as a Date. */
export function testClock(value: unknown, where: string): { now?: string; error?: string } {
  if (value === undefined || value === null) return {};
  const text = value instanceof Date ? value.toISOString() : typeof value === 'string' ? value.trim() : undefined;
  if (!text || Number.isNaN(new Date(text).getTime())) return { error: `${where} must be a time as ISO text, for example 2026-12-09T10:00:00Z, not ${JSON.stringify(value)}.` };
  return { now: text };
}

/**
 * Reads a tests.yaml file into cases. A file that is not in the right form gives a problem. `now` at the top is
 * the time for `now()` and `today()` in all cases (the same in the workbench, `dmn-wizard test` and the package).
 */
export function readTestCases(text: string): { cases: TestCaseLike[]; now?: string; error?: string } {
  let raw: unknown;
  try { raw = YAML.parse(text); } catch (e) { return { cases: [], error: `The test file is not valid YAML: ${String((e as Error).message).split('\n')[0]}` }; }
  if (raw === null || raw === undefined) return { cases: [] };
  const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  // a list or a text at the top is a fault, as in the workbench: it must not pass the gate as "no cases"
  if (!isMap(raw)) return { cases: [], error: 'The test file must start with "cases:".' };
  const clock = testClock(raw.now, 'The test file is not in the right form: "now"');
  if (clock.error) return { cases: [], error: clock.error };
  const now = clock.now ? { now: clock.now } : {};
  const cases = raw.cases;
  if (cases === undefined || cases === null) return { cases: [], ...now };
  if (!Array.isArray(cases)) return { cases: [], error: 'The test file is not in the right form: "cases:" must be a list.' };
  // a case that is not a map is a fault of the file, as in the workbench: it must not pass the gate by going away
  const wrong = cases.findIndex((c) => !isMap(c));
  if (wrong >= 0) return { cases: [], error: `The test file is not in the right form: case ${wrong + 1} must have a name, inputs and expected values.` };
  return {
    ...now,
    cases: (cases as Record<string, unknown>[]).map((c, i) => ({
      name: String(c.name ?? `Case ${i + 1}`),
      inputs: isMap(c.inputs) ? c.inputs : {},
      expect: isMap(c.expect) ? c.expect : isMap(c.expected) ? c.expected : {},
    })),
  };
}

/** Builds the APM package. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildDecisionPackage(input: DecisionPackageInput): Promise<DecisionPackageResult> {
  const fail = (message: string, path = ''): DecisionPackageResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.dmnText === undefined && !existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const dmnXml = input.dmnText ?? readFileSync(dmnPath, 'utf8');
  const name = input.name ?? packageNameFor(dmnPath);
  if (!NAME.test(name) || name.length > 64) return fail(`The name "${name}" is not a valid skill name: use small letters, digits and hyphens (at most 64), for example "loan-pre-approval".`, 'name');
  const outDir = resolve(input.outDir ?? resolve(dirname(dmnPath), `${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}-apm`));

  const imports = input.imports ?? findImportedFiles(dmnXml, dmnPath);
  const made = createDecider({ dmnXml, imports: imports.map((i) => i.text), ...(input.decisions?.length ? { decisions: input.decisions } : {}) });
  if (!made.decider) return { ok: false, problems: made.problems.map((message) => ({ severity: 'error', path: '', message })) };
  const decider = made.decider;
  const problems: Problem[] = [];

  // a model that reads the clock gives other results on another day
  const usesClock = [dmnXml, ...imports.map((i) => i.text)].some((t) => /\b(now|today)\s*\(/.test(t));

  // the test cases: all must pass, or there is no package
  let cases: TestCaseLike[] = [];
  let tests: DecisionPackageResult['tests'];
  const given = testClock(input.now, '"now"');
  if (given.error) return fail(given.error, 'now');
  let now = given.now;
  const testsPath = input.tests === false ? undefined : input.tests !== undefined ? resolve(input.tests) : [`${dmnPath.replace(/\.(dmn|xml)$/i, '')}.tests.yaml`, `${dmnPath.replace(/\.(dmn|xml)$/i, '')}.tests.yml`].find((p) => existsSync(p));
  if (testsPath) {
    if (!existsSync(testsPath)) return fail(`The test file "${input.tests}" does not exist.`, 'tests');
    const read = readTestCases(readFileSync(testsPath, 'utf8'));
    if (read.error) return fail(read.error, 'tests');
    cases = read.cases;
    now ??= read.now;
    // a model that reads the clock gives other results later: with no test time, `check` can fail one day
    if (!now && cases.length && usesClock)
      problems.push({ severity: 'warning', path: 'now', message: 'The model uses now() or today(), and the test file has no "now". The tests ran with the time of the build, and the package does not keep that time, so "decide.mjs check" can give another result later. Put "now: <time>" at the top of the test file, or build with --now.' });
    const outcome = decider.check(cases, now);
    tests = { total: outcome.total, passed: outcome.passed, failed: outcome.failed };
    if (outcome.failed) {
      const shown = outcome.cases.filter((c) => !c.pass).slice(0, 10).map((c) => `"${c.name}"${c.mismatches?.length ? ` (${c.mismatches.map((m) => `${m.decision}: expected ${JSON.stringify(m.expected)}, got ${JSON.stringify(m.actual)}`).join('; ')})` : ''}`);
      return { ok: false, tests, problems: [{ severity: 'error', path: 'tests', message: `${outcome.failed} of ${outcome.total} test cases fail: ${shown.join(', ')}${outcome.failed > 10 ? ', …' : ''}. A package must not make decisions that its tests say are wrong. Correct the model or the test cases, or build with no tests.` }] };
    }
  }

  const apmYml = resolve(outDir, 'apm.yml');
  let version = input.version;
  let keptYml: string | undefined;
  if (existsSync(apmYml)) {
    keptYml = readFileSync(apmYml, 'utf8');
    let current: unknown;
    try { current = (YAML.parse(keptYml) as { version?: unknown } | null)?.version; } catch { return fail(`${apmYml} is not valid YAML. Correct it or remove it.`, 'version'); }
    if (version === undefined && current !== undefined) version = String(current);
  }
  version ??= '1.0.0';
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0.`, 'version');

  let decideJs: string;
  try { decideJs = input.decideJs ?? (await loadDecisionScript()); } catch (e) { return fail((e as Error).message); }

  // the files of the skill
  const skill = name;
  const skillDir = resolve(outDir, '.apm', 'skills', skill);
  const written: { path: string; text: string }[] = [];
  const put = (path: string, text: string) => written.push({ path, text: text.replace(/\r\n/g, '\n') });
  const modelFile = basename(dmnPath).replace(/[^\w.-]+/g, '-');
  const importFiles: SkillManifest['imports'] = [];
  const usedNames = new Set([modelFile.toLowerCase(), 'manifest.json', 'tests.json']);
  for (const [i, imp] of imports.entries()) {
    // the name from the model itself: a model of types only, or one that needs its own imports, has no decider
    const parsed = parseDmn(imp.text).model;
    const first = imp.path ? basename(imp.path).replace(/[^\w.-]+/g, '-') : `import-${i + 1}.dmn`;
    // two imports with the same file name (from two folders): a number before the extension, for any extension
    const [, stem, ext] = /^(.*?)(\.[^.]*)?$/.exec(first) ?? ['', first, ''];
    let file = first;
    for (let n = 2; usedNames.has(`imports/${file}`.toLowerCase()); n++) file = `${stem}-${n}${ext ?? ''}`;
    usedNames.add(`imports/${file}`.toLowerCase());
    importFiles.push({ ...(parsed?.name ? { name: parsed.name } : {}), namespace: (imp as { namespace?: string }).namespace ?? parsed?.namespace ?? '', file: `imports/${file}`, sha256: textHash(imp.text) });
    put(`assets/imports/${file}`, imp.text);
  }
  put(`assets/${modelFile}`, dmnXml);
  // one case on each line: a diff shows which case changed, and the file stays small
  const testsJson = cases.length ? `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n` : undefined;
  if (testsJson) put('assets/tests.json', testsJson);
  const manifest: SkillManifest = {
    format: 'dmn-decision-skill',
    formatVersion: 1,
    package: { name, version },
    skill,
    builtWith: WIZARD_VERSION,
    model: { name: decider.model.name, namespace: decider.model.namespace, file: modelFile, sha256: textHash(dmnXml) },
    imports: importFiles,
    decisions: decider.decisions.map((d) => d.name),
    ...(testsJson ? { tests: { file: 'tests.json', sha256: textHash(testsJson), count: cases.length, ...(now ? { now } : {}) } } : {}),
  };
  put('assets/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  const header = `#!/usr/bin/env node\n// The decision script of the skill "${skill}" (package ${name} ${version}), written by dmn-wizard ${WIZARD_VERSION}.\n// It holds the DMN engine of DMN Workbench (MIT licence, https://github.com/ThomasRohde/dmn-workbench). Do not change it: build the package again.\n`;
  put('scripts/decide.mjs', header + visibleScript(decideJs.replace(/^#!.*\n/, '')));
  const description = skillDescription(decider);
  put('SKILL.md', skillText(decider, skill, description, manifest, usesClock));
  put('references/decisions.md', referenceText(decider, skill));

  // write: the skill folder and the instructions file are of the build; apm.yml and README.md are kept
  rmSync(skillDir, { recursive: true, force: true });
  // A skill of the same model under another name: the package was built before with another --name. It would
  // stay as a second skill that makes the same decisions. A skill of another model stays.
  const skillsDir = resolve(outDir, '.apm', 'skills');
  for (const other of existsSync(skillsDir) ? readdirSync(skillsDir) : []) {
    if (other === skill) continue;
    let old: Partial<SkillManifest> | undefined;
    try { old = JSON.parse(readFileSync(resolve(skillsDir, other, 'assets', 'manifest.json'), 'utf8')) as Partial<SkillManifest>; } catch { continue; }
    // the same model: the same namespace, name and file (two models can share a namespace)
    if (old?.format !== 'dmn-decision-skill' || old.model?.namespace !== decider.model.namespace || old.model?.name !== decider.model.name || old.model?.file !== modelFile) continue;
    rmSync(resolve(skillsDir, other), { recursive: true, force: true });
    rmSync(resolve(outDir, '.apm', 'instructions', `${other}.instructions.md`), { force: true });
    problems.push({ severity: 'warning', path: 'name', message: `The skill "${other}" of the same model was removed: the skill of this model is now "${skill}".` });
  }
  const files: DecisionPackageFile[] = [];
  const write = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, 'utf8');
    files.push({ path: relative(outDir, path).split('\\').join('/'), bytes: Buffer.byteLength(text, 'utf8') });
  };
  for (const f of written) write(resolve(skillDir, f.path), f.text);
  write(resolve(outDir, '.apm', 'instructions', `${skill}.instructions.md`), instructionsText(decider, skill));
  const summary = cut(input.description ?? (decider.model.description?.trim() ? firstSentence(decider.model.description) : `The decisions of the DMN model "${decider.model.name}" as a skill with a script.`), 300);
  if (keptYml === undefined) write(apmYml, `name: ${name}\nversion: ${version}\ndescription: ${yamlText(summary)}\n`);
  else if (input.name !== undefined || input.version !== undefined || input.description !== undefined) {
    const doc = YAML.parseDocument(keptYml);
    if (input.name !== undefined) doc.set('name', name);
    if (input.version !== undefined) doc.set('version', version);
    if (input.description !== undefined) doc.set('description', summary);
    write(apmYml, doc.toString());
  }
  const readme = resolve(outDir, 'README.md');
  // the command that builds this folder again, from this folder, with the options that made it
  const rel = (path: string) => relative(outDir, path).split('\\').join('/') || basename(path);
  const arg = (text: string) => (/^[\w./@:-]+$/.test(text) ? text : `"${text}"`);
  const rebuild = [
    'npx dmn-wizard build',
    arg(rel(dmnPath)),
    '--target apm --out .',
    ...(input.name !== undefined && input.name !== packageNameFor(dmnPath) ? [`--name ${name}`] : []),
    ...(input.decisions ?? []).map((d) => `--decision "${d}"`),
    ...(input.tests === false ? ['--no-tests'] : input.tests !== undefined ? [`--tests ${arg(rel(resolve(input.tests)))}`] : []),
    ...(input.now ? [`--now ${input.now}`] : []),
  ].join(' ');
  if (!existsSync(readme) || readFileSync(readme, 'utf8').startsWith(MARK)) write(readme, readmeText(decider, name, version, skill, rel(dmnPath), rebuild));
  else problems.push({ severity: 'warning', path: 'README.md', message: 'README.md was kept: it was not written by dmn-wizard.' });

  return { ok: true, problems, outDir, name, version, files, decisions: manifest.decisions, ...(tests ? { tests } : {}) };
}
