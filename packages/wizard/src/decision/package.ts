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
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { parseClock, parseDmn } from '@dmn-workbench/engine';
import { findImportedFiles, readModelText } from '../model-files';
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
  /** The result of the test cases, when the model has them. `skipped`: cases with no expected values. */
  tests?: Pick<CheckOutcome, 'total' | 'passed' | 'failed' | 'skipped'>;
  /** The decisions that the skill offers. */
  decisions?: string[];
}

const here = dirname(fileURLToPath(import.meta.url));
const MARK = '<!-- Written by dmn-wizard. It is written again at each build, unless you remove this line. -->';
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// SemVer 2.0: no leading zero in a number
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** The SHA-256 of a text with LF line ends: Git can change the line ends of a file (CRLF, CR), the model stays the same. */
export const textHash = (text: string) => createHash('sha256').update(text.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');

/** Letters that Unicode does not split into a letter and a mark. */
const LATIN: Record<string, string> = { æ: 'ae', ø: 'o', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/**
 * A name for a package from a file name: "PSD2 SCA exemptions.dmn" is "psd2-sca-exemptions", "Prisberegning æøå.dmn"
 * is "prisberegning-aeoa". A name with no Latin letter or digit ("定价.dmn") gives "decision": give --name then.
 */
export function packageNameFor(file: string): string {
  const slug = basename(file).replace(/\.(dmn|xml)$/i, '').toLowerCase().replace(/[æøœßłđðþı]/g, (c) => LATIN[c] ?? c).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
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

// a word that YAML reads as null or a boolean (null, true, yes, on, ~) gets quotes too
const yamlText = (value: string) => (/^[\w .,()/-]*$/.test(value) && !/^[\d.-]|: |^\s|\s$/.test(value) && !/^(null|true|false|yes|no|on|off|y|n)$/i.test(value) && value !== '' ? value : JSON.stringify(value));
const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);
// a sentence ends before a capital letter: "Art. 10a" is not the end of one, and nor is "Dr. Smith" or "e.g. Ann"
const firstSentence = (text: string) => (/^[\s\S]*?(?<!\b(?:Dr|Mr|Mrs|Ms|Prof|St|No|Nr|Art|Sec|Fig|Vol|Inc|Ltd|Co|vs|etc|e\.g|i\.e|[A-Z]))[.!?](?=\s+[A-Z"]|\s*$)/.exec(text.trim())?.[0] ?? text.trim()).replace(/\s+/g, ' ');
/** A text as a sentence: one end mark, also after a question ("…?" stays, never "…?."). */
const sentence = (text: string) => text.trim().replace(/[.]$/, '') + (/[?!]$/.test(text.trim()) ? '' : '.');
const list = (names: string[], word = 'and') => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} ${word} ${names[names.length - 1]}`);
const quoted = (names: string[]) => list(names.map((n) => `"${n}"`));
/** A name in a shell command: in double quotes, or in single quotes when it has a double quote (bash and PowerShell). */
const shellArg = (name: string) => (!name.includes('"') ? `"${name}"` : !name.includes("'") ? `'${name}'` : `"${name.replace(/"/g, '\\"')}"`);
/** A name in bold in Markdown; a name with spaces at an end in quotes, as bold does not work there. */
const bold = (name: string) => (name === name.trim() && name ? `**${name}**` : `"${name}"`);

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
    if (!d.inputs.length) out.push('Inputs: none.');
    else out.push('Inputs:', '');
    for (const i of d.inputs) {
      const allowed = allowedText(i.schema);
      out.push(`- ${bold(i.name)}${i.type ? ` (${i.type})` : ''}${allowed ? `: ${allowed}` : ''}.${i.description ? ` ${i.description}` : ''}`);
      out.push(...fieldLines(i.schema, '  '));
    }
    out.push('', 'Results:', '');
    for (const r of d.results) {
      const allowed = r.allowedAnswers ?? allowedText(r.schema);
      out.push(`- ${bold(r.name)}${r.type ? ` (${r.type})` : ''}${allowed ? `: ${allowed}` : ''}.${r.question ? ` ${r.question}` : ''}`);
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

/**
 * The description of the skill: what it decides and when the agent must use it. At most 1024 characters: a long
 * list of questions is cut, never the rule "Do not make these decisions by your own reading of the rules".
 */
function skillDescription(decider: Decider): string {
  const names = decider.decisions.map((d) => d.name);
  const flat = (t: string) => t.replace(/\s+/g, ' ');
  const head = flat(`Makes the ${names.length === 1 ? 'decision' : 'decisions'} ${quoted(names)} of the DMN model "${decider.model.name}" with a script: the same inputs always give the same result, with the rule that gave it.`);
  const rule = ` Do not make ${names.length === 1 ? 'this decision' : 'these decisions'} by your own reading of the rules.`;
  const about = decider.model.description?.trim() ? flat(` The model: ${decider.model.description.trim()}`) : '';
  const room = 1024 - head.length - rule.length;
  const uses = room > 40 ? cut(flat(` Use this skill whenever a task needs ${list(decider.decisions.map(asksOf).map((a) => `"${a}"`), 'or')}.`), room) : '';
  const left = 1024 - head.length - uses.length - rule.length;
  return cut(head, 1024 - rule.length) + uses + rule + (left > 20 ? cut(about, left) : '');
}

/** The inputs of a decision in the list of SKILL.md, with the way to get the value of an input decision. */
function inputsText(d: DecisionInfo): string {
  if (!d.inputs.length) return 'Inputs: none.';
  const made = d.inputs.filter((i) => i.fromDecision);
  return `Inputs: ${quoted(d.inputs.map((i) => i.name))}.${made
    .map((i) => ` "${i.name}" is the value of the decision "${i.fromDecision!.name}": make it first with \`--decision ${shellArg(i.fromDecision!.name)}\`${i.fromDecision!.inputs.length ? ` (inputs ${quoted(i.fromDecision!.inputs)})` : ''}, or give the value that the user gives.`)
    .join('')}`;
}

function skillText(decider: Decider, skill: string, description: string, manifest: SkillManifest, usesClock = false): string {
  const first = decider.decisions[0];
  const call = (d: DecisionInfo) => (decider.decisions.length > 1 ? ` --decision ${shellArg(d.name)}` : '');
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
    ...decider.decisions.map((d) => `- ${bold(d.name)} (${d.kind})${d.question ? `: ${sentence(d.question)}` : d.description ? `: ${sentence(firstSentence(d.description))}` : '.'} Result: ${quoted(d.results.map((r) => r.name))}. ${inputsText(d)}`),
    '',
    '## How to make a decision',
    '',
    `1. Get the form of the inputs: \`node scripts/decide.mjs describe ${shellArg(first.name)}\`. It gives each input as JSON Schema${manifest.tests ? ', and an example when a test case fits: `example.inputs` is a full set of inputs from a test case' : ''}. The output can be long: write it to a file and read the part that you need, or read [references/decisions.md](references/decisions.md).`,
    `2. Write the inputs as JSON in a file, for example \`inputs.json\`: one object with a value for each input, by input name, at the top level (not inside \`"inputs"\`). Give each field of a structure too. Use the values of the schema exactly (for example the texts in \`enum\`). Give \`null\` only for an input or a field that does not apply to the case (the user says so, or the facts of the case show it). When you do not know a value, leave it out: the script then answers \`needs-input\`, and you ask the user. Never give \`null\` for a value that is not known: the script reads \`null\` as "no value" and decides.${decider.decisions.length > 1 ? ' One file can have the inputs of all the decisions: a decision does not use an input that it does not need, and `problems` says so.' : ''}`,
    `3. Run \`node scripts/decide.mjs decide inputs.json${call(first)}\`. JSON text in place of the file name also works, and \`-\` reads standard input. In Windows PowerShell 5.1, always give a file: it changes letters such as ø and é in a pipe, and the quotes in JSON text.`,
    '4. Read the JSON output:',
    '   - `"status": "decided"`: `result` has the value of each result decision, and `why` has the rule that gave it and the notes of that rule. Give the result as the script gives it. Do not change it. `problems` can have warnings, for example a table with no rule for a value that is null: tell the user about a warning that is about the case. A note that an input is not used is not a fault.',
    '   - `"status": "needs-input"`: `needs` lists the inputs and the fields that have no value, with their form (a field by its path, for example `Request.amount`). Ask the user for them or find them, then run again. Do not guess a value. `problems` can name a value that is wrong, or that the script did not use, for example a misspelled name: correct it too.',
    '   - `"status": "error"`: `problems` says what is wrong: a value of the wrong type or not allowed, or a fault while the model ran (for example a division by zero, or a list that is null where the model goes through it). There is no result. Correct the inputs and run again, or tell the user what the problem is. Do not make a result yourself.',
    '',
    'Exit codes: 0 decided, 1 an error, 2 a wrong command line or input, 3 a package file was changed, 4 inputs are missing.',
    '',
    '## Options of `decide`',
    '',
    ...(decider.decisions.length > 1 ? ['- `--decision "<name>"`: the decision to make. It is necessary, because this skill has more than one.'] : []),
    '- `--explain full`: every step of the decision and every function call. `--explain none`: only the result.',
    '- A JSON list of cases (`[{...}, {...}]`) gives a list of results, one for each case.',
    '- `--record <file>`: adds one line for each case to that file (also for `needs-input` and `error`), with the inputs, the result, the reason, the package version and the SHA-256 of the model. Use it when the decision must be kept as a record. Give a file outside the folder of this skill, for example in the folder of the project: a new install or build of the skill replaces this folder. The folder of the file must exist.',
    `- \`--now 2026-12-09T10:00:00Z\`: the time for \`now()\` and \`today()\` in the model, with a time zone offset (\`Z\` for UTC, or for example \`+01:00\`): \`today()\` is the date at that offset. Use it when a decision must be made again later with the same result.${usesClock ? ' This model reads the clock: without `--now` it uses the time of the call, in the time zone of the computer. Give `--now` when the user names the day of the decision.' : ' This model does not read the clock.'}`,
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
  const one = names.length === 1;
  // the questions, when the decisions have them: else the names are already said
  const questions = decider.decisions.map((d) => d.question ?? d.results.map((r) => r.question).find((q) => !!q)).filter((q): q is string => !!q).map((q) => `"${firstSentence(q).replace(/[.!]$/, '')}"`);
  const answers = questions.length ? ` ${one ? 'It answers' : 'They answer'} ${list(questions)}.` : '';
  return [
    '---',
    `description: ${JSON.stringify(`Use the skill ${skill} for ${list(names.map((n) => n.trim()))}`)}`,
    'applyTo: "**"',
    '---',
    '',
    `For ${one ? 'the decision' : 'the decisions'} ${quoted(names)} (the DMN model "${decider.model.name}"), use the skill "${skill}".${answers} Its script makes ${one ? 'the decision' : 'these decisions'} by the rules of the model and gives the same result for the same inputs. Do not make ${one ? 'this decision' : 'these decisions'} by your own reading of rules or policy text.`,
    '',
  ].join('\n');
}

function readmeText(decider: Decider, name: string, version: string, skill: string, dmnFile: string, rebuild: string, hasTests: boolean): string {
  const names = decider.decisions.map((d) => d.name);
  const call = names.length > 1 ? ` --decision ${shellArg(names[0])}` : '';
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
    '`<owner>/<repository>` can also be a local path to this folder. `apm install` copies the skill to `.agents/skills/` (GitHub Copilot, Codex, Cursor) and to `.claude/skills/` (Claude Code), as the targets of the project say. `apm compile` puts the instruction "use the skill for these decisions" where each target reads it (for example AGENTS.md, `.github/instructions/` or `.claude/rules/`). `apm audit --ci` fails when an installed file was changed. After a new version, run `apm install` again; after `apm uninstall`, run `apm compile --clean`.',
    '',
    '## Use without an agent',
    '',
    '```',
    `node .apm/skills/${skill}/scripts/decide.mjs describe`,
    `node .apm/skills/${skill}/scripts/decide.mjs decide inputs.json${call}`,
    ...(hasTests ? [`node .apm/skills/${skill}/scripts/decide.mjs check`] : []),
    '```',
    '',
    '## Change the decision',
    '',
    `Change the model (${dmnFile}) in DMN Workbench, then build this folder again: in this folder, run \`${rebuild}\`. Do not change the files in \`.apm/\` by hand: the script refuses a model file whose SHA-256 is not the one in \`assets/manifest.json\`. Give a new version in \`apm.yml\` (or with \`--package-version\`) for each change.`,
    '',
  ].join('\n');
}

/**
 * A time as ISO text with a time zone offset, or a problem (since 1.17.5 also for a time with no offset, or a date
 * that does not exist). A YAML time without quotes can come as a Date.
 */
export function testClock(value: unknown, where: string): { now?: string; error?: string } {
  if (value === undefined || value === null) return {};
  const text = value instanceof Date ? value.toISOString() : typeof value === 'string' ? value.trim() : JSON.stringify(value);
  const clock = parseClock(text, where);
  if (clock.error !== undefined) return { error: clock.error.replace(`not ${JSON.stringify(text)}`, `not ${JSON.stringify(value)}`) };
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

/** The files that a build writes in the skill folder: a file there that is not one of them is not of the build. */
const isBuildFile = (path: string) => /^(SKILL\.md|scripts\/decide\.mjs|references\/decisions\.md|assets\/.+)$/.test(path);

/** The files in a folder, by their path from that folder with "/". */
function filesIn(dir: string, prefix = ''): string[] {
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch { return []; }
  return entries.flatMap((n) => {
    const full = resolve(dir, n);
    let folder = false;
    try { folder = statSync(full).isDirectory(); } catch { /* gone */ }
    return folder ? filesIn(full, `${prefix}${n}/`) : [`${prefix}${n}`];
  });
}

/** Builds the APM package. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildDecisionPackage(input: DecisionPackageInput): Promise<DecisionPackageResult> {
  const fail = (message: string, path = ''): DecisionPackageResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.dmnText === undefined && !existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const dmnXml = input.dmnText ?? readModelText(dmnPath);
  const problems: Problem[] = [];
  const name = input.name ?? packageNameFor(dmnPath);
  if (!NAME.test(name) || name.length > 64)
    return fail(`The name "${name}" is not a valid skill name: use small letters (a to z), digits and hyphens, at most 64 characters; it must start and end with a letter or a digit, and have no two hyphens in a row. For example "loan-pre-approval".`, 'name');
  // a file name with no Latin letter or digit gives the name "decision": two such skills would clash on install
  if (input.name === undefined && name === 'decision' && !/^decision\.(dmn|xml)$/i.test(basename(dmnPath)))
    problems.push({ severity: 'warning', path: 'name', message: `The file name "${basename(dmnPath)}" gives no skill name, so the name is "decision". Give a name with --name, for example --name price-check.` });
  const outDir = resolve(input.outDir ?? resolve(dirname(dmnPath), `${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}-apm`));
  if (existsSync(outDir) && !statSync(outDir).isDirectory()) return fail(`The package folder "${outDir}" is a file. Give a folder with --out.`, 'out');

  const imports = input.imports ?? findImportedFiles(dmnXml, dmnPath);
  const made = createDecider({ dmnXml, imports: imports.map((i) => i.text), ...(input.decisions?.length ? { decisions: input.decisions } : {}) });
  if (!made.decider) {
    // a decision that the model does not have is a fault of the command line
    const named = new Set((input.decisions ?? []).map((d) => `"${d}" is not a decision`));
    return { ok: false, problems: made.problems.map((message) => ({ severity: 'error', path: [...named].some((n) => message.startsWith(n)) ? 'decision' : '', message })) };
  }
  const decider = made.decider;
  for (const message of made.warnings ?? []) problems.push({ severity: 'warning', path: '', message });

  // a model that reads the clock gives other results on another day
  const usesClock = [dmnXml, ...imports.map((i) => i.text)].some((t) => /\b(now|today)\s*\(/.test(t));

  // the test cases: all must pass, or there is no package
  let cases: TestCaseLike[] = [];
  let tests: DecisionPackageResult['tests'];
  const given = testClock(input.now, '--now');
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
    tests = { total: outcome.total, passed: outcome.passed, failed: outcome.failed, ...(outcome.skipped ? { skipped: outcome.skipped } : {}) };
    if (outcome.failed) {
      const shown = outcome.cases.filter((c) => !c.pass).slice(0, 10).map((c) => {
        const why = [...(c.mismatches ?? []).map((m) => `${m.decision}: expected ${JSON.stringify(m.expected)}, got ${JSON.stringify(m.actual)}`), ...(c.problems ?? []).slice(0, 2)];
        return `"${c.name}"${why.length ? ` (${why.join('; ')})` : ''}`;
      });
      return { ok: false, tests, problems: [{ severity: 'error', path: 'tests', message: `${outcome.failed} of ${outcome.total} test cases fail: ${shown.join(', ')}${outcome.failed > 10 ? ', …' : ''}. The cases run as decide.mjs runs them. A package must not make decisions that its tests say are wrong. Correct the model or the test cases, or build with no tests.` }] };
    }
    if (outcome.skipped) problems.push({ severity: 'warning', path: 'tests', message: `${outcome.skipped} of ${outcome.total} test cases have no expected values: they do not test anything.` });
  }

  const apmYml = resolve(outDir, 'apm.yml');
  let version = input.version;
  let keptYml: string | undefined;
  let keptDoc: YAML.Document | undefined;
  if (existsSync(apmYml)) {
    const text = readFileSync(apmYml, 'utf8');
    // an empty file is no file: the build writes it
    if (text.trim()) {
      keptYml = text;
      keptDoc = YAML.parseDocument(text);
      if (keptDoc.errors.length) return fail(`${apmYml} is not valid YAML (${keptDoc.errors[0].message.split('\n')[0]}). Correct it or remove it.`, 'apm.yml');
      if (!YAML.isMap(keptDoc.contents)) return fail(`${apmYml} must be a YAML map with name, version and description, as APM reads it. Correct it or remove it.`, 'apm.yml');
      const node = keptDoc.get('version', true) as YAML.Scalar | undefined;
      // the text as it is in the file: `version: 1.0` is the number 1 in YAML
      const raw = node?.range ? text.slice(node.range[0], node.range[1]).trim() : undefined;
      if (version === undefined && node !== undefined && node !== null) {
        version = typeof node.value === 'string' ? node.value : raw ?? String(node.value);
        if (!VERSION.test(version)) return fail(`The version ${raw ?? JSON.stringify(version)} in ${apmYml} is not a semantic version such as 1.0.0. Correct it, or give one with --package-version.`, 'apm.yml');
      }
    }
  }
  version ??= '1.0.0';
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0 (three numbers with no leading zero).`, 'version');

  let decideJs: string;
  try { decideJs = input.decideJs ?? (await loadDecisionScript()); } catch (e) { return fail((e as Error).message); }

  // the files of the skill
  const skill = name;
  const skillDir = resolve(outDir, '.apm', 'skills', skill);
  // a file in the skill folder that the build did not write (for example a record of decisions): the build would
  // remove it with the folder, so it stops (since 1.17.5)
  const foreign = filesIn(skillDir).filter((f) => !isBuildFile(f));
  if (foreign.length)
    return fail(`The skill folder ${relative(outDir, skillDir).split('\\').join('/')} has files that the build did not write: ${foreign.slice(0, 5).join(', ')}${foreign.length > 5 ? ', …' : ''}. The build replaces this folder. Move them out of it, then build again.`, 'skill');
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

  // apm.yml, README.md and the instructions file: what to write
  const others: { path: string; text: string }[] = [{ path: resolve(outDir, '.apm', 'instructions', `${skill}.instructions.md`), text: instructionsText(decider, skill) }];
  const fullSummary = input.description ?? (decider.model.description?.trim() ? firstSentence(decider.model.description) : `The decisions of the DMN model "${decider.model.name}" as a skill with a script.`);
  const summary = cut(fullSummary.replace(/\s+/g, ' ').trim(), 300);
  if (input.description !== undefined && summary !== input.description.replace(/\s+/g, ' ').trim())
    problems.push({ severity: 'warning', path: 'description', message: `The description has more than 300 characters, so apm.yml has the first 299 and "…".` });
  if (keptYml === undefined) others.push({ path: apmYml, text: `name: ${name}\nversion: ${version}\ndescription: ${yamlText(summary)}\n` });
  else {
    // APM needs a name and a version: a kept file without them gets them
    const doc = keptDoc!;
    const set = (key: string, value: string, given: boolean) => { if (given || !doc.has(key)) { doc.set(key, value); return true; } return false; };
    const changed = [set('name', name, input.name !== undefined), set('version', version, input.version !== undefined), set('description', summary, input.description !== undefined)].some(Boolean);
    if (changed) others.push({ path: apmYml, text: doc.toString() });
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
    ...[...new Set(input.decisions ?? [])].map((d) => `--decision ${shellArg(d)}`),
    ...(input.tests === false ? ['--no-tests'] : input.tests !== undefined ? [`--tests ${arg(rel(resolve(input.tests)))}`] : []),
    ...(input.now ? [`--now ${input.now}`] : []),
  ].join(' ');
  if (!existsSync(readme) || readFileSync(readme, 'utf8').startsWith(MARK)) others.push({ path: readme, text: readmeText(decider, name, version, skill, rel(dmnPath), rebuild, !!testsJson) });
  else problems.push({ severity: 'warning', path: 'README.md', message: 'README.md was kept: it was not written by dmn-wizard.' });

  // A skill of the same model and the same decisions under another name: the package was built before with another
  // --name. It would stay as a second skill that makes the same decisions. A skill of another model, or of other
  // decisions of the same model, stays.
  const skillsDir = resolve(outDir, '.apm', 'skills');
  const same = (a: string[] = [], b: string[] = []) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
  const renamed: string[] = [];
  for (const other of existsSync(skillsDir) ? readdirSync(skillsDir) : []) {
    if (other === skill) continue;
    let old: Partial<SkillManifest> | undefined;
    try { old = JSON.parse(readFileSync(resolve(skillsDir, other, 'assets', 'manifest.json'), 'utf8')) as Partial<SkillManifest>; } catch { continue; }
    // the same model: the same namespace, name and file (two models can share a namespace); the same decisions
    if (old?.format !== 'dmn-decision-skill' || old.model?.namespace !== decider.model.namespace || old.model?.name !== decider.model.name || old.model?.file !== modelFile || !same(old.decisions, manifest.decisions)) continue;
    // its files must all be of the build too
    const strange = filesIn(resolve(skillsDir, other)).filter((f) => !isBuildFile(f));
    if (strange.length) return fail(`The skill folder .apm/skills/${other} (the same model and decisions, built before under another name) has files that the build did not write: ${strange.slice(0, 5).join(', ')}. Move them out of it, then build again.`, 'skill');
    renamed.push(other);
  }

  // Before anything is written: every file and folder that the build writes to must be writable, so that a build
  // that fails does not leave a package that is half new.
  const targets = [...written.map((f) => resolve(skillDir, f.path)), ...others.map((f) => f.path)];
  for (const path of [outDir, ...targets, ...renamed.map((o) => resolve(skillsDir, o))]) {
    let at = path;
    while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
    try { accessSync(at, constants.W_OK); } catch { return fail(`The build cannot write to "${at}": it is read-only or not yours. Nothing was written.`, 'write'); }
  }

  const files: DecisionPackageFile[] = [];
  try {
    // write: the skill folder and the instructions file are of the build; apm.yml and README.md are kept
    rmSync(skillDir, { recursive: true, force: true });
    for (const other of renamed) {
      rmSync(resolve(skillsDir, other), { recursive: true, force: true });
      rmSync(resolve(outDir, '.apm', 'instructions', `${other}.instructions.md`), { force: true });
      problems.push({ severity: 'warning', path: 'name', message: `The skill "${other}" of the same model and decisions was removed: the skill of this model is now "${skill}".` });
    }
    const write = (path: string, text: string) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text, 'utf8');
      files.push({ path: relative(outDir, path).split('\\').join('/'), bytes: Buffer.byteLength(text, 'utf8') });
    };
    for (const f of written) write(resolve(skillDir, f.path), f.text);
    for (const f of others) write(f.path, f.text);
  } catch (e) {
    return fail(`The package was not written completely: ${(e as Error).message}. Correct the cause and build again.`, 'write');
  }

  return { ok: true, problems, outDir, name, version, files, decisions: manifest.decisions, ...(tests ? { tests } : {}) };
}
