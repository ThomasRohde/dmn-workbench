/**
 * Writes a JavaScript package for a DMN model (Node only; since 1.20, issue 215). It is an npm package (a folder)
 * that a browser form or a Node program imports to make the decisions of the model, also offline. It holds the
 * public runtime of @trohde/dmn (the engine and the decider, no Node), the model and its imports, and TypeScript
 * types made from the types of the model. No running workbench, agent or server is needed.
 *
 *   <out>/package.json           name, version, description, entry points (keys of your own are kept)
 *   <out>/index.mjs              the module: identity, decisions, describe, inputSchema, decide, decideJson, check
 *   <out>/index.d.mts            the types: the inputs and the results of each decision, the outcome, the options
 *   <out>/runtime.mjs            the runtime of @trohde/dmn (`@trohde/dmn/runtime`): engine and decider
 *   <out>/README.md              for people (kept when it exists and is not written by @trohde/dmn)
 *   <out>/examples/node.mjs      a run with Node
 *   <out>/examples/browser.html  a page that decides in the browser
 *
 * The same model and the same options give the same bytes. The build writes only these files: other files in the
 * folder (node_modules, files of your own) stay.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_VERSION, parseDmn } from '@dmn-workbench/engine';
import { readModelText } from '../model-files';
import { runtimeBundler } from '../runtime-bundler';
import type { Problem } from '../types';
import { WIZARD_VERSION } from '../version';
import { prepareDecisions, readServiceFile, serviceFileOf, emptyOut, writeOutputFolder, type ServiceFile } from './build-core';
import type { Decider, DecisionInfo, TestCaseLike } from './decider';
import { identityOf, type DecisionIdentity } from './identity';
import { firstSentence, packageNameFor, textHash, visibleScript, type DecisionPackageResult } from './package';
import { skeletonOf, type JsonSchema } from './schema';

export interface JsPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. Without it, the files next to the model (as for the wizard). */
  imports?: { path?: string; text: string }[];
  /** The folder of the package. Default: `<name of the model file>-js` next to the model. */
  outDir?: string;
  /**
   * The npm name of the package, also with a scope (`@team/price-check`). Default: `targets.js.name` of the service
   * file, else from the file name.
   */
  name?: string;
  /** The version in package.json. Default: `version` of the service file, else the version in the package.json that is there, else 1.0.0. */
  version?: string;
  /** The description in package.json. Default: `targets.js.description` of the service file, else from the model. */
  description?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. `false`: no test cases. All must pass. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions that the package makes, by name. Default: the decision services, else the top decisions. */
  decisions?: string[];
  /** The one decision service that the package makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read `<name>.service.yaml` next to the model. */
  serviceFile?: false;
  /** The runtime. Default: runtime.mjs of the build of @trohde/dmn. A test can give it. */
  runtimeJs?: string;
}

/** The result of `buildJsPackage`: the same fields as the result of `buildDecisionPackage`. */
export type JsPackageResult = DecisionPackageResult;

const here = dirname(fileURLToPath(import.meta.url));
const MARK = '<!-- Written by @trohde/dmn. It is written again at each build, unless you remove this line. -->';
// the rules of npm for a package name: small letters, digits and - . _ ~, an optional scope, at most 214 characters
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
// SemVer 2.0: no leading zero in a number
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/** The files that the build writes, from the package folder. */
export const JS_PACKAGE_FILES = ['package.json', 'index.mjs', 'index.d.mts', 'runtime.mjs', 'README.md', 'examples/node.mjs', 'examples/browser.html'];

/**
 * The runtime (`@trohde/dmn/runtime`). Next to the compiled code it is the file runtime.mjs. From the sources
 * (tests, development) it is bundled with the options of scripts/build.mjs, so it is never out of date.
 */
export async function loadRuntimeModule(): Promise<string> {
  const file = resolve(here, 'runtime.mjs');
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const bundleRuntime = await runtimeBundler(resolve(here, '../../scripts/build.mjs'), 'The runtime (runtime.mjs) is not built.');
  return bundleRuntime('moduleJs');
}

// ---------------------------------------------------------------------------------------------------------------
// The TypeScript types, from the JSON Schema of each input and result

/** A text in a comment: one line, and no end of the comment in it. */
const commentText = (text: string) => text.replace(/\*\//g, '* /').replace(/\s+/g, ' ').trim();

/** What a schema says in words that its TypeScript type does not: the form of a date, the allowed range. */
function schemaNote(schema: JsonSchema): string {
  const notes: string[] = [];
  const pattern = typeof schema.pattern === 'string' ? schema.pattern : '';
  if (schema.format === 'date') notes.push('A date as text, for example "2026-12-11".');
  else if (pattern.includes('T') && pattern.includes('\\d{4,9}')) notes.push('A date and time as text, for example "2026-12-11T10:00:00+01:00".');
  else if (pattern.startsWith('^-?P(?=\\d)(\\d+Y)')) notes.push('A years and months duration as text, for example "P1Y6M".');
  else if (pattern.startsWith('^-?P')) notes.push('A days and time duration as text, for example "P2DT3H".');
  else if (pattern.startsWith('^\\d{2}:')) notes.push('A time as text, for example "10:00:00".');
  const range = [
    schema.minimum !== undefined ? `${schema.minimum} or more` : '',
    schema.exclusiveMinimum !== undefined ? `more than ${schema.exclusiveMinimum}` : '',
    schema.maximum !== undefined ? `${schema.maximum} or less` : '',
    schema.exclusiveMaximum !== undefined ? `less than ${schema.exclusiveMaximum}` : '',
  ].filter(Boolean);
  if (range.length) notes.push(`Allowed: ${range.join(', ')}.`);
  if (typeof schema.description === 'string' && schema.description.trim()) notes.push(schema.description.trim());
  return notes.join(' ');
}

/** A comment of documentation before a line, or nothing. */
function docComment(lines: string[], indent: string): string {
  const text = lines.map(commentText).filter(Boolean);
  if (!text.length) return '';
  if (text.length === 1 && text[0].length < 100) return `${indent}/** ${text[0]} */\n`;
  return `${indent}/**\n${text.map((l) => `${indent} * ${l}`).join('\n')}\n${indent} */\n`;
}

/** The TypeScript type of a JSON Schema. A field of a structure and an item of a list can be null too: null says "does not apply". */
export function tsType(schema: JsonSchema, indent = '', depth = 0): string {
  if (depth > 8) return 'unknown';
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  switch (schema.type) {
    case 'string':
      return 'string';
    case 'number':
    case 'integer':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'array': {
      const items = schema.items && typeof schema.items === 'object' ? (schema.items as JsonSchema) : {};
      return `Array<${orNull(tsType(items, indent, depth + 1))}>`;
    }
    case 'object': {
      const props = schema.properties as Record<string, JsonSchema> | undefined;
      if (!props || !Object.keys(props).length) return 'Record<string, unknown>';
      const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
      const inner = indent + '  ';
      const lines = Object.entries(props).map(([key, s]) => `${docComment([schemaNote(s)], inner)}${inner}${JSON.stringify(key)}${required.has(key) ? '' : '?'}: ${orNull(tsType(s, inner, depth + 1))};`);
      return `{\n${lines.join('\n')}\n${indent}}`;
    }
    default:
      return 'unknown';
  }
}

const orNull = (type: string) => (type === 'unknown' ? type : `${type} | null`);

/** A name for the types of a decision: "SCA check" gives "SCACheck". Each name once. */
function typeBase(name: string, used: Set<string>): string {
  let base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'Decision';
  if (/^\d/.test(base)) base = `D${base}`;
  let out = base;
  for (let n = 2; used.has(out); n++) out = `${base}${n}`;
  used.add(out);
  return out;
}

/** The interfaces of the inputs and of the result of one decision. */
function decisionTypes(info: DecisionInfo, base: string): string {
  const inputs = info.inputs.map((i) => {
    const lines = [
      i.description ?? '',
      i.fromDecision ? `An input decision: give the result of the decision "${i.fromDecision.name}". Make it first with decideJson(inputs, { decision: ${JSON.stringify(i.fromDecision.name)} })${i.fromDecision.inputs.length ? `, from ${i.fromDecision.inputs.map((n) => `"${n}"`).join(', ')}` : ''}.` : '',
      i.type ? `Type: ${i.type}.` : '',
      schemaNote({ ...i.schema, description: undefined }),
    ];
    return `${docComment(lines, '  ')}  ${JSON.stringify(i.name)}?: ${orNull(tsType(i.schema, '  '))};`;
  });
  const results = info.results.map((r) => {
    const lines = [r.question ?? '', r.allowedAnswers ? `Allowed answers: ${r.allowedAnswers}` : '', r.type ? `Type: ${r.type}.` : '', schemaNote({ ...r.schema, description: undefined })];
    return `${docComment(lines, '  ')}  ${JSON.stringify(r.name)}: ${orNull(tsType(r.schema, '  '))};`;
  });
  const about = info.question ?? info.description;
  return [
    docComment([`The inputs of the ${info.kind} "${info.name}".${about ? ` ${about}` : ''}`, 'An input that is left out gives the status "needs-input", with the input in "needs". null is a value: "does not apply".'], ''),
    `export interface ${base}Inputs {${inputs.length ? `\n${inputs.join('\n')}\n` : ''}}\n\n`,
    docComment([`The result of the ${info.kind} "${info.name}": a value for each result decision, by its name (null: no value).`], ''),
    `export interface ${base}Result {${results.length ? `\n${results.join('\n')}\n` : ''}}\n`,
  ].join('');
}

function typesText(decider: Decider, name: string, version: string): string {
  const used = new Set<string>();
  const offered = decider.decisions.map((d) => ({ info: d, base: typeBase(d.name, used) }));
  const names = offered.map((d) => JSON.stringify(d.info.name));
  const defaultName = names.length === 1 ? names[0] : 'DecisionName';
  return `// The types of the JavaScript package ${name} ${version}: the decisions of the DMN model "${commentText(decider.model.name)}".
// Written by @trohde/dmn ${WIZARD_VERSION}. Do not change it: build the package again.

/** A JSON Schema (draft 2020-12) of a value. */
export type JsonSchema = Record<string, unknown>;

/**
 * Where the package comes from: the model and each model that it imports (SHA-256 of the text with LF line ends),
 * the decision service, and the versions of the engine and of @trohde/dmn that built it.
 */
export interface Identity {
  model: { name: string; namespace: string; version?: string; sha256: string; imports?: { name?: string; namespace: string; sha256: string }[] };
  service?: string;
  engine: string;
  builtWith: string;
}

/** The identity of this package. Keep it with each decision that you record. */
export declare const identity: Identity;
export declare const packageName: ${JSON.stringify(name)};
export declare const packageVersion: ${JSON.stringify(version)};

/** The decisions that the package makes. */
export type DecisionName = ${names.join(' | ')};
/** The decisions that the package makes, in the order of the model. */
export declare const decisions: readonly DecisionName[];

${offered.map((d) => decisionTypes(d.info, d.base)).join('\n')}
/** The inputs of each decision, by its name. */
export interface Inputs {
${offered.map((d) => `  ${JSON.stringify(d.info.name)}: ${d.base}Inputs;`).join('\n')}
}

/** The result of each decision, by its name. */
export interface Results {
${offered.map((d) => `  ${JSON.stringify(d.info.name)}: ${d.base}Result;`).join('\n')}
}

/** \`decided\`: \`result\` has a value for each result. \`needs-input\`: give the inputs in \`needs\` and call again. \`error\`: see \`problems\`; there is no result. */
export type Status = 'decided' | 'needs-input' | 'error';

/** An input of a decision; in \`needs\`, an input or a field of a structure that has no value (\`Request.amount\`). */
export interface InputInfo {
  name: string;
  /** The type as the model names it, for example "tApplicant". */
  type?: string;
  description?: string;
  schema: JsonSchema;
  /** An input decision of a decision service: the caller gives the value of that decision. */
  fromDecision?: { name: string; inputs: string[] };
}

export interface ResultInfo {
  name: string;
  type?: string;
  question?: string;
  allowedAnswers?: string;
  schema: JsonSchema;
}

/** A decision: what it takes and what it gives. */
export interface DecisionInfo {
  name: string;
  kind: 'decision service' | 'decision';
  question?: string;
  description?: string;
  results: ResultInfo[];
  inputs: InputInfo[];
}

/** One step of a \`full\` reason: a decision, its value and why it has that value. */
export interface TraceStep {
  decision: string;
  value: unknown;
  logic: string;
  why?: string;
  /** The rules (from 1) that gave the value. */
  rules?: number[];
  notes?: string[];
  problems?: string[];
}

export interface Outcome<R = Record<string, unknown>> {
  decision: string;
  status: Status;
  /** With status \`decided\`: the value of each result decision, by its name. */
  result?: R;
  /** The reason in short lines: for each result decision, the rule that gave it. */
  why?: string[];
  /** With \`explain: 'full'\`: every decision that was evaluated, and every call of a function. */
  trace?: { decisions: TraceStep[]; calls: { function: string; calledBy?: string; arguments: Record<string, unknown>; result: unknown }[] };
  /** With status \`needs-input\`: the inputs and the fields that have no value. */
  needs?: InputInfo[];
  problems?: string[];
}

export interface DecideOptions<D extends string = DecisionName> {
  /** The decision to make. Not needed when the package makes one decision. */
  decision?: D;
  /** \`brief\` (default): one line for each result. \`full\`: every step, in \`trace\`. \`none\`: no reason. */
  explain?: 'none' | 'brief' | 'full';
  /** Decide also when inputs are missing: they are read as null. Default: status \`needs-input\` and no decision. */
  allowMissing?: boolean;
  /** The time for now() and today() in the model, as ISO text with a time zone offset (2026-12-11T10:00:00+01:00). Default: the time of the call. */
  now?: string;
}

/** Makes a decision with the rules of the model. The same inputs and the same \`now\` give the same outcome. */
export declare function decide<D extends DecisionName = ${defaultName}>(inputs: Inputs[D], options?: DecideOptions<D>): Outcome<Results[D]>;
/**
 * Makes a decision from inputs that TypeScript does not check, for example the JSON of a form or a request; also a
 * decision of the model that the package does not offer, by its name (an input decision that the caller makes first).
 */
export declare function decideJson(inputs: unknown, options?: DecideOptions<string>): Outcome;
/** What the decisions take and give. With a name: that decision (undefined when the model has none of that name). */
export declare function describe(): DecisionInfo[];
export declare function describe(decision: string): DecisionInfo | undefined;
/** The inputs of a decision as one JSON Schema object. Default: the first decision. */
export declare function inputSchema(decision?: string): JsonSchema | undefined;

export interface TestCase {
  name: string;
  inputs: Record<string, unknown>;
  expect: Record<string, unknown>;
}

export interface CheckOutcome {
  total: number;
  passed: number;
  failed: number;
  skipped?: number;
  cases: { name: string; pass: boolean; skipped?: boolean; mismatches?: { decision: string; expected: unknown; actual: unknown }[]; problems?: string[] }[];
}

/** Runs test cases as \`decide\` runs them: a case passes only when \`decide\` gives each expected value. */
export declare function check(cases: TestCase[], now?: string): CheckOutcome;
`;
}

// ---------------------------------------------------------------------------------------------------------------
// The module, the examples and the readme

function moduleText(decider: Decider, name: string, version: string, identity: DecisionIdentity, dmnXml: string, imports: string[]): string {
  const offered = decider.decisions.map((d) => d.name);
  return `// The decisions of the DMN model "${commentText(decider.model.name)}" as a JavaScript module: the package ${name} ${version}.
// Written by @trohde/dmn ${WIZARD_VERSION}. Do not change it: build the package again. It runs in a browser and in
// Node, with no network: the model is in this file, and runtime.mjs is the DMN engine of DMN Workbench (MIT licence,
// https://github.com/ThomasRohde/dmn-workbench).
import { createDecider } from './runtime.mjs';

/** Where the package comes from. Keep it with each decision that you record. */
export const identity = ${JSON.stringify(identity, null, 2)};
export const packageName = ${JSON.stringify(name)};
export const packageVersion = ${JSON.stringify(version)};

const model = ${JSON.stringify(dmnXml.replace(/\r\n?/g, '\n'))};
const imports = ${JSON.stringify(imports.map((t) => t.replace(/\r\n?/g, '\n')))};
const made = createDecider({ dmnXml: model, imports, decisions: ${JSON.stringify(offered)} });
if (!made.decider) throw new Error(\`The package \${packageName} cannot read its model: \${made.problems.join(' ')}\`);
const decider = made.decider;

/** The decisions that the package makes, in the order of the model. */
export const decisions = Object.freeze(decider.decisions.map((d) => d.name));

/** What the decisions take and give. With a name: that decision (undefined when the model has none of that name). */
export function describe(decision) {
  return decision === undefined ? decider.decisions : decider.info(decision);
}

/** The inputs of a decision as one JSON Schema object. Default: the first decision. */
export function inputSchema(decision) {
  return decider.inputSchema(decision ?? decisions[0]);
}

/**
 * Makes a decision with the rules of the model. options: decision (not needed when the package makes one),
 * explain ('none', 'brief' or 'full'), allowMissing, now (the time for now() and today(), ISO text with an offset).
 */
export function decide(inputs, options) {
  return decider.decide(inputs, options);
}

/** The same as decide, for inputs that TypeScript does not check (the JSON of a form or a request). */
export function decideJson(inputs, options) {
  return decider.decide(inputs, options);
}

/** Runs test cases as decide runs them: [{ name, inputs, expect }]. */
export function check(cases, now) {
  return decider.check(cases, now);
}
`;
}

/** Example inputs of a decision: the first test case that gives each of its inputs; input decisions made from the case. */
function exampleOf(decider: Decider, info: DecisionInfo, cases: TestCaseLike[], now: string | undefined): { name: string; inputs: Record<string, unknown> } | undefined {
  const results = info.results.map((r) => r.name);
  const expects = (c: TestCaseLike) => results.some((r) => c.expect && r in c.expect);
  // each input is in the case; an input decision is in it, or the inputs of that decision are
  const gives = (c: TestCaseLike) => info.inputs.every((i) => i.name in c.inputs || (!!i.fromDecision && i.fromDecision.inputs.every((n) => n in c.inputs)));
  for (const c of [...cases.filter(expects), ...cases.filter((c) => !expects(c))].filter((c) => c.inputs && gives(c))) {
    const values: Record<string, unknown> = {};
    let ok = true;
    for (const i of info.inputs) {
      if (!i.fromDecision || i.name in c.inputs) { values[i.name] = c.inputs[i.name]; continue; }
      const out = decider.decide(c.inputs, { decision: i.fromDecision.name, explain: 'none', ...(now ? { now } : {}) });
      if (out.status !== 'decided' || !out.result) { ok = false; break; }
      values[i.name] = out.result[i.fromDecision.name] ?? null;
    }
    if (ok) return { name: c.name, inputs: values };
  }
  return undefined;
}

function nodeExample(decider: Decider, cases: TestCaseLike[], now: string | undefined): string {
  const info = decider.decisions[0];
  const example = exampleOf(decider, info, cases, now);
  const inputs = example?.inputs ?? Object.fromEntries(info.inputs.map((i) => [i.name, skeletonOf(i.schema)]));
  const one = decider.decisions.length === 1;
  const opts = (extra: string) => `{ ${one ? '' : `decision: ${JSON.stringify(info.name)}, `}${extra} }`;
  const firstInput = info.inputs[0]?.name;
  return `// Run it with Node 18 or later, in the folder of the package: node examples/node.mjs
import { decide, describe, identity } from '../index.mjs';

// ${example ? `The inputs of the test case "${commentText(example.name)}".` : 'No test case gives an example: put a value in place of each null. The types are in index.d.mts.\n// A null says "does not apply": with these nulls, the decision is not the decision of a real case.'}
const inputs = ${JSON.stringify(inputs, null, 2)};

const outcome = decide(inputs, ${opts(`now: ${JSON.stringify(now ?? '2026-12-11T10:00:00Z')}`)});
console.log(outcome.status, outcome.result);
for (const line of outcome.why ?? []) console.log('  ', line);
${
  firstInput
    ? `
// An input that is left out: no decision, and the input is in "needs".
const { [${JSON.stringify(firstInput)}]: _left, ...fewer } = inputs;
const incomplete = decide(fewer, ${opts('explain: \'none\'')});
console.log(incomplete.status, (incomplete.needs ?? []).map((n) => n.name));
`
    : ''
}
console.log('Inputs of ${commentText(info.name).replace(/'/g, "\\'")}:', describe(${JSON.stringify(info.name)}).inputs.map((i) => i.name).join(', '));
console.log('Model', identity.model.name, identity.model.version ?? '', identity.model.sha256.slice(0, 12));
`;
}

function browserExample(decider: Decider, name: string, cases: TestCaseLike[], now: string | undefined): string {
  const info = decider.decisions[0];
  const example = exampleOf(decider, info, cases, now);
  const inputs = example?.inputs ?? Object.fromEntries(info.inputs.map((i) => [i.name, skeletonOf(i.schema)]));
  const html = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<!-- A page that makes the decision in the browser, with no server call. A browser does not load modules from a
     file:// page: serve the package folder, for example with "npx http-server" or "python -m http.server", then
     open http://localhost:8080/examples/browser.html -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${html(name)}</title>
  <style>body { font: 15px/1.5 system-ui, sans-serif; max-width: 52rem; margin: 2rem auto; padding: 0 1rem } textarea { width: 100%; height: 16rem; font: 13px ui-monospace, monospace } pre { background: #f4f4f4; padding: 1rem; overflow: auto }</style>
</head>
<body>
  <h1>${html(info.name)}</h1>
  <p>The inputs as JSON${decider.decisions.length > 1 ? ` (the decision "${html(info.name)}"; the package also makes ${decider.decisions.slice(1).map((d) => `"${html(d.name)}"`).join(', ')})` : ''}. Change them and press Decide.</p>
  <textarea id="inputs" spellcheck="false">${html(JSON.stringify(inputs, null, 2))}</textarea>
  <p><button id="decide" type="button">Decide</button></p>
  <pre id="outcome"></pre>
  <script type="module">
    import { decideJson } from '../index.mjs';
    const show = (value) => { document.getElementById('outcome').textContent = JSON.stringify(value, null, 2); };
    document.getElementById('decide').addEventListener('click', () => {
      let inputs;
      try { inputs = JSON.parse(document.getElementById('inputs').value); } catch (e) { show({ error: 'The inputs are not JSON: ' + e.message }); return; }
      show(decideJson(inputs, { decision: ${JSON.stringify(info.name)} }));
    });
  </script>
</body>
</html>
`;
}

function readmeText(decider: Decider, name: string, version: string, identity: DecisionIdentity, rebuild: string): string {
  const info = decider.decisions[0];
  const names = decider.decisions.map((d) => `"${d.name}"`);
  const one = decider.decisions.length === 1;
  return `${MARK}
# ${name}

The ${one ? 'decision' : 'decisions'} ${names.join(', ')} of the DMN model "${decider.model.name}"${identity.model.version ? ` (version ${identity.model.version})` : ''} as a JavaScript package. Version ${version}.

It runs in a browser and in Node 18 or later, with no network and no server: the model and the DMN engine are in the package. The same inputs give the same result as DMN Workbench, the APM package and \`npx @trohde/dmn test\`.

## Use

\`\`\`js
import { decide, describe, identity } from '${name}';

const outcome = decide({ /* the inputs, by name */ }${one ? '' : `, { decision: ${JSON.stringify(info.name)} }`});
if (outcome.status === 'decided') console.log(outcome.result, outcome.why);
else if (outcome.status === 'needs-input') console.log('Give:', outcome.needs.map((n) => n.name));
else console.log(outcome.problems);
\`\`\`

The package is a folder. Install it in your project with \`npm install ./<folder>\` to import it by its name, as above, or import its file: \`import { decide } from './<folder>/index.mjs'\`. \`index.d.mts\` has the types of the inputs, with the names of the fields.

| Export | What it does |
|---|---|
| \`decide(inputs, options)\` | Makes a decision. \`options\`: \`decision\`${one ? ' (not needed: the package makes one)' : ' (needed: the package makes more than one)'}, \`explain\` (\`none\`, \`brief\` or \`full\`), \`allowMissing\`, \`now\` (the time for \`now()\` and \`today()\`, ISO text with an offset). |
| \`decideJson(inputs, options)\` | The same, for inputs that TypeScript does not check (the JSON of a form), and for any decision of the model by name. |
| \`describe(name?)\` | The inputs (with a JSON Schema each, and the input decisions that the caller gives) and the results of a decision. |
| \`inputSchema(name?)\` | The inputs of a decision as one JSON Schema object. |
| \`check(cases, now?)\` | Runs test cases (\`{ name, inputs, expect }\`) as \`decide\` runs them. |
| \`identity\`, \`decisions\`, \`packageName\`, \`packageVersion\` | Where the package comes from: the model, its version and SHA-256, each import, the service, the engine. Keep \`identity\` with each decision that you record. |

The outcome has \`status\`: \`decided\` (\`result\` has a value for each result decision, by its name), \`needs-input\` (\`needs\` lists the inputs and the fields that have no value; nothing is decided) or \`error\` (\`problems\`; there is no result). An input that is left out is missing; \`null\` is a value ("does not apply").

TypeScript: \`index.d.mts\` has the inputs and the results of each decision (\`Inputs\`, \`Results\`), with the allowed values of the model as types.

## Examples

- \`node examples/node.mjs\`
- \`examples/browser.html\`: serve this folder (for example \`npx http-server\`), then open \`/examples/browser.html\`. A browser does not load modules from a \`file://\` page.

## Change the decision

Change the model in DMN Workbench, then build this folder again: in this folder, run \`${rebuild}\`. Do not change \`index.mjs\` or \`runtime.mjs\` by hand. Give a new version (\`version\` of the service file, or \`--package-version\`) for each change.

The runtime (\`runtime.mjs\`) is the DMN engine of [DMN Workbench](https://github.com/ThomasRohde/dmn-workbench), MIT licence.
`;
}

// ---------------------------------------------------------------------------------------------------------------

/** Builds the JavaScript package. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildJsPackage(input: JsPackageInput): Promise<JsPackageResult> {
  const fail = (message: string, path = ''): JsPackageResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.dmnText === undefined && !existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const dmnXml = input.dmnText ?? readModelText(dmnPath);
  const problems: Problem[] = [];
  // the service file: what to export, the version of the model, the settings of this target
  let serviceFile: ServiceFile | undefined;
  const servicePath = input.serviceFile === false ? undefined : serviceFileOf(dmnPath);
  if (servicePath) {
    const read = readServiceFile(servicePath);
    if (!read.file) return { ok: false, problems: read.problems };
    problems.push(...read.problems);
    serviceFile = read.file;
  }
  const fromFile = serviceFile?.targets?.js ?? {};
  const name = input.name ?? fromFile.name ?? packageNameFor(dmnPath);
  if (!NPM_NAME.test(name) || name.length > 214) {
    const ofFile = input.name === undefined && fromFile.name !== undefined;
    return fail(`${ofFile ? `${servicePath}: "targets.js.name": ` : ''}The name "${name}" is not a valid npm package name: use small letters (a to z), digits and - . _ ~, with an optional scope, for example "price-check" or "@team/price-check".`, ofFile ? 'service.yaml/targets.js.name' : 'name');
  }
  const noOut = emptyOut(input.outDir);
  if (noOut) return { ok: false, problems: [noOut] };
  const outDir = resolve(input.outDir ?? resolve(dirname(dmnPath), `${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}-js`));
  if (existsSync(outDir) && !statSync(outDir).isDirectory()) return fail(`The package folder "${outDir}" is a file. Give a folder with --out.`, 'out');

  // the command line wins: --service or --decision, else the service of the file
  const serviceOfFile = input.service === undefined && !input.decisions?.length ? serviceFile?.service : undefined;
  const service = input.service ?? serviceOfFile;
  const ready = prepareDecisions({ dmnPath, dmnXml, ...(input.imports ? { imports: input.imports } : {}), ...(input.decisions ? { decisions: input.decisions } : {}), ...(service !== undefined ? { service } : {}), ...(input.tests !== undefined ? { tests: input.tests } : {}), ...(input.now !== undefined ? { now: input.now } : {}) });
  if (!ready.prepared) {
    // a wrong service in the file is a fault of the file, not of the command line
    const failed = serviceOfFile === undefined ? ready.failed.problems : ready.failed.problems.map((p) => (p.path === 'service' ? { ...p, path: 'service.yaml/service', message: `${servicePath}: ${p.message}` } : p));
    return { ok: false, ...(ready.failed.tests ? { tests: ready.failed.tests } : {}), problems: [...problems, ...failed] };
  }
  const { decider, imports, cases, now, tests } = ready.prepared;
  problems.push(...ready.prepared.problems);

  // package.json: a file that is there keeps the keys of its owner (repository, publishConfig, scripts …)
  const packageJson = resolve(outDir, 'package.json');
  let kept: Record<string, unknown> | undefined;
  if (existsSync(packageJson)) {
    try {
      const parsed = JSON.parse(readFileSync(packageJson, 'utf8')) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
      kept = parsed as Record<string, unknown>;
    } catch (e) {
      return fail(`${packageJson} is not valid JSON (${(e as Error).message.split('\n')[0]}). Correct it or remove it.`, 'package.json');
    }
  }
  let version = input.version ?? serviceFile?.version ?? (typeof kept?.version === 'string' ? kept.version : undefined) ?? '1.0.0';
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0 (three numbers with no leading zero).`, 'version');
  version = version.trim();

  let runtimeJs: string;
  try { runtimeJs = input.runtimeJs ?? (await loadRuntimeModule()); } catch (e) { return fail((e as Error).message); }

  const importTexts = imports.map((i) => i.text);
  const identity = identityOf({
    model: { name: decider.model.name, namespace: decider.model.namespace, ...(serviceFile?.version ? { version: serviceFile.version } : {}), sha256: textHash(dmnXml) },
    imports: imports.map((imp) => {
      const parsed = parseDmn(imp.text).model;
      return { ...(parsed?.name ? { name: parsed.name } : {}), namespace: (imp as { namespace?: string }).namespace ?? parsed?.namespace ?? '', sha256: textHash(imp.text) };
    }),
    ...(service !== undefined ? { service } : {}),
    engine: ENGINE_VERSION,
    builtWith: WIZARD_VERSION,
  });

  const givenDescription = input.description ?? fromFile.description;
  const description = (givenDescription ?? (decider.model.description?.trim() ? firstSentence(decider.model.description) : `The decisions of the DMN model "${decider.model.name}" as a JavaScript module.`)).replace(/\s+/g, ' ').trim();
  const managed: Record<string, unknown> = {
    name,
    version,
    description,
    type: 'module',
    main: './index.mjs',
    types: './index.d.mts',
    exports: { '.': { types: './index.d.mts', default: './index.mjs' }, './package.json': './package.json' },
    files: ['index.mjs', 'index.d.mts', 'runtime.mjs', 'README.md', 'examples/'],
    sideEffects: false,
  };
  let pkg: Record<string, unknown>;
  if (!kept) pkg = managed;
  else {
    // the keys of the build are always written; name, version and description only when given (or missing)
    pkg = { ...kept };
    for (const [key, value] of Object.entries(managed)) {
      const given = key === 'name' ? input.name !== undefined || fromFile.name !== undefined : key === 'version' ? input.version !== undefined || serviceFile?.version !== undefined : key === 'description' ? givenDescription !== undefined : true;
      if (given || !(key in pkg)) pkg[key] = value;
    }
  }
  const pkgName = typeof pkg.name === 'string' ? pkg.name : name;
  const pkgVersion = typeof pkg.version === 'string' ? pkg.version : version;

  const rel = (path: string) => relative(outDir, path).split('\\').join('/') || basename(path);
  const arg = (text: string) => (/^[\w./@:-]+$/.test(text) ? text : `"${text.replace(/"/g, '\\"')}"`);
  const rebuild = [
    'npx @trohde/dmn build',
    arg(rel(dmnPath)),
    '--target js --out .',
    ...(input.name !== undefined ? [`--name ${arg(input.name)}`] : []),
    ...(input.service !== undefined ? [`--service ${arg(input.service)}`] : []),
    ...[...new Set(input.decisions ?? [])].map((d) => `--decision ${arg(d)}`),
    ...(input.tests === false ? ['--no-tests'] : input.tests !== undefined ? [`--tests ${arg(rel(resolve(input.tests)))}`] : []),
    ...(input.now ? [`--now ${input.now}`] : []),
  ].join(' ');

  const files: { path: string; text: string }[] = [];
  const put = (path: string, text: string) => files.push({ path: resolve(outDir, path), text: text.replace(/\r\n/g, '\n') });
  put('package.json', JSON.stringify(pkg, null, 2) + '\n');
  put('index.mjs', visibleScript(moduleText(decider, pkgName, pkgVersion, identity, dmnXml, importTexts)));
  put('index.d.mts', typesText(decider, pkgName, pkgVersion));
  put('runtime.mjs', `// The runtime of @trohde/dmn ${WIZARD_VERSION} (@trohde/dmn/runtime): the DMN engine of DMN Workbench and its decider, with no Node.\n// MIT licence, https://github.com/ThomasRohde/dmn-workbench. Do not change it: build the package again.\n${visibleScript(runtimeJs)}`);
  put('examples/node.mjs', nodeExample(decider, cases, now));
  put('examples/browser.html', browserExample(decider, pkgName, cases, now));
  const readme = resolve(outDir, 'README.md');
  if (!existsSync(readme) || readFileSync(readme, 'utf8').startsWith(MARK)) put('README.md', readmeText(decider, pkgName, pkgVersion, identity, rebuild));
  else problems.push({ severity: 'warning', path: 'README.md', message: 'README.md was kept: it was not written by @trohde/dmn.' });

  const done = writeOutputFolder(outDir, files, [], ready.prepared.reads);
  if (!done.files) return { ok: false, problems: [done.problem] };
  return { ok: true, problems, outDir, name: pkgName, version: pkgVersion, files: done.files, decisions: decider.decisions.map((d) => d.name), ...(tests ? { tests } : {}) };
}
