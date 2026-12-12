/**
 * Writes a batch export of a DMN model (Node only; since 1.21, issue 213): a folder with a runner that takes a file
 * of cases (JSON Lines, or CSV with a column map), and compares two exports at one time. It runs with Node 18 or
 * later, with no npm install, no network and no Workbench: for a replay of old cases, unattended.
 *
 *   <out>/batch.mjs               the runner, with the DMN engine
 *   <out>/model/manifest.json     the package, the model, the imports (SHA-256 of each), the service, the decisions
 *   <out>/model/<model>.dmn       the model, and model/imports/<file> for each model that it imports
 *   <out>/examples/map.json       a column map for a CSV file, with a column for each input and field
 *   <out>/examples/cases.jsonl    the test cases of the model as JSON Lines (when it has test cases)
 *   <out>/examples/cases.csv      the same cases as a table, for the map (a case that a table cannot hold exactly
 *                                 is in cases.jsonl only)
 *   <out>/README.md               for people (kept when it exists and is not written by @trohde/dmn)
 *
 * The same model and the same options give the same bytes. Other files in the folder stay.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDmn } from '@dmn-workbench/engine';
import { readModelText } from '../model-files';
import { runtimeBundler } from '../runtime-bundler';
import type { Problem } from '../types';
import { WIZARD_VERSION } from '../version';
import { casesFromCsv, cellValue, columnMapFor, factsOf, resolvePath, type BatchManifest, type ColumnMap } from './batch';
import { prepareDecisions, readServiceFile, serviceFileOf, emptyOut, writeOutputFolder, type ServiceFile } from './build-core';
import type { Decider, DecisionInfo, DecisionInputInfo, TestCaseLike } from './decider';
import { packageNameFor, textHash, visibleScript, type DecisionPackageResult } from './package';

export interface BatchPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. Without it, the files next to the model (as for the wizard). */
  imports?: { path?: string; text: string }[];
  /** The folder of the export. Default: `<name of the model file>-batch` next to the model. */
  outDir?: string;
  /** The name of the export (small letters, digits and - . _). Default: `targets.batch.name` of the service file, else from the file name. */
  name?: string;
  /** The version of the export. Default: `version` of the service file, else the version in the manifest that is there, else 1.0.0. */
  version?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. `false`: no test cases. All must pass. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions that the export makes, by name. Default: the decision services, else the top decisions. */
  decisions?: string[];
  /** The one decision service that the export makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read `<name>.service.yaml` next to the model. */
  serviceFile?: false;
  /** The runner. Default: batch.mjs of the build of @trohde/dmn. A test can give it. */
  batchJs?: string;
}

/** The result of `buildBatchPackage`: the same fields as the result of `buildDecisionPackage`. */
export type BatchPackageResult = DecisionPackageResult;

const here = dirname(fileURLToPath(import.meta.url));
const MARK = '<!-- Written by @trohde/dmn. It is written again at each build, unless you remove this line. -->';
const NAME = /^[a-z0-9][a-z0-9._-]*$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** The batch runner. Next to the compiled code it is the file batch.mjs. From the sources (tests) it is bundled. */
export async function loadBatchScript(): Promise<string> {
  const file = resolve(here, 'batch.mjs');
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const bundleRuntime = await runtimeBundler(resolve(here, '../../scripts/build.mjs'), 'The batch runner (batch.mjs) is not built.');
  return bundleRuntime('batchJs');
}

// ---------------------------------------------------------------------------------------------------------------
// The examples: the test cases as JSON Lines and as a table

/**
 * The value of a case at a path of the map, as the text of a cell (the reverse of `cellValue`). `undefined` when no
 * text gives the same value back, such as the text "#null" or an empty text: that case is not in the table.
 */
function cellText(inputs: Record<string, unknown>, info: DecisionInfo, facts: DecisionInputInfo[], path: string, separator: string | undefined): string | undefined {
  const target = resolvePath(path, info, facts);
  if (!target) return '';
  let value: unknown = inputs[target.input];
  for (const f of target.fields) {
    // a structure that is null: the cells of its fields would give a structure with null fields, not null
    if (value === null) return undefined;
    value = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>)[f] : undefined;
  }
  if (value === undefined) return '';
  if (value === null) return '#null';
  const same = (text: string) => JSON.stringify(cellValue(text, target.schema, separator ?? ';')) === JSON.stringify(value);
  const texts: string[] = [];
  if (Array.isArray(value) && separator && value.every((v) => v !== null && typeof v !== 'object')) texts.push(value.length ? value.map(String).join(separator) : '[]');
  texts.push(typeof value === 'object' ? JSON.stringify(value) : String(value));
  return texts.find(same);
}

/** The same JSON value, with the keys of each structure in any order. */
function sameValue(a: unknown, b: unknown): boolean {
  const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v);
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}

const csvCell = (text: string) => (/[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** The cases that give the inputs of the decision: the test cases, with each input decision made from the case. */
function exampleCases(info: DecisionInfo, cases: TestCaseLike[]): TestCaseLike[] {
  const names = new Set([...info.inputs.map((i) => i.name), ...info.inputs.flatMap((i) => i.fromDecision?.inputs ?? [])]);
  return cases.filter((c) => c.inputs && Object.keys(c.inputs).some((k) => names.has(k)));
}

function examples(decider: Decider, cases: TestCaseLike[]): { map: ColumnMap; jsonl?: string; csv?: string } {
  const info = decider.decisions[0];
  // the facts of the input decisions have columns too: a row may give them in place of the value of the decision
  const facts = factsOf(decider, info);
  const map = columnMapFor(info, facts);
  const used = exampleCases(info, cases);
  if (!used.length) return { map };
  const jsonl = used.map((c) => JSON.stringify({ id: c.name, inputs: c.inputs })).join('\n') + '\n';
  const paths = Object.entries(map.inputs).map(([path, spec]) => ({ path, column: typeof spec === 'string' ? spec : spec.column, separator: typeof spec === 'string' ? undefined : spec.separator }));
  const lines = [[map.id ?? 'id', ...paths.map((p) => p.column)].map(csvCell).join(',')];
  const header = lines[0];
  const own = new Set([...info.inputs, ...facts].map((i) => i.name));
  for (const c of used) {
    const cells = paths.map((p) => cellText(c.inputs, info, facts, p.path, p.separator));
    // a value that no cell text gives back (such as the text "#null"): the case is in the JSON Lines only
    if (!cells.every((t) => t !== undefined)) continue;
    const line = [c.name, ...(cells as string[])].map(csvCell).join(',');
    // the row must give the inputs of the case back exactly (an empty structure, for example, has no cells)
    const back = casesFromCsv(`${header}\n${line}\n`, map, info, { facts }).cases[0]?.inputs;
    const given = Object.fromEntries(Object.entries(c.inputs).filter(([k]) => own.has(k)));
    if (back && sameValue(back, given)) lines.push(line);
  }
  if (lines.length === 1) return { map, jsonl };
  return { map, jsonl, csv: lines.join('\n') + '\n' };
}

function readmeText(decider: Decider, name: string, version: string, manifest: BatchManifest, rebuild: string, files: { csv: boolean; jsonl: boolean }): string {
  const info = decider.decisions[0];
  const one = decider.decisions.length === 1;
  const decision = one ? '' : ` --decision "${info.name}"`;
  return `${MARK}
# ${name}

A batch export of the DMN model "${decider.model.name}"${manifest.model.version ? ` (version ${manifest.model.version})` : ''}. The version of this export is ${version}. It makes ${one ? 'the decision' : 'the decisions'} ${decider.decisions.map((d) => `"${d.name}"`).join(', ')} for each case of a file, and compares two versions of the model on the same cases.

It runs with Node 18 or later, with no npm install, no network and no Workbench. The same inputs give the same result as DMN Workbench, the APM package and \`npx @trohde/dmn test\`.

## Run cases

\`\`\`
node batch.mjs run cases.jsonl${decision}
node batch.mjs run cases.csv --map map.json${decision} --now 2026-12-11T10:00:00Z --format json --out results.json
\`\`\`

- JSON Lines: one case on each line, \`{"id": "A-17", "inputs": {...}}\`, or the inputs alone (\`--id <key>\` names the key of the id).
- CSV: a header row, and a column map that says which column gives which input or field: \`node batch.mjs map > map.json\` writes one to start from. In a cell: empty = the value is missing, \`#null\` = null ("does not apply"), \`TRUE\` and \`FALSE\` are booleans, \`0\` is a number, a list is \`a;b;c\` (the separator of the map), and a structure or a list of structures is JSON text.
- A case that cannot run (a line that is not JSON, a row with the wrong number of cells) gets the status \`error\`. The other cases run.
- \`--format text\` (default) gives a summary, \`json\` one document with the identity and a result for each case, \`jsonl\` one line for each case.

## Compare two versions

Build the new version of the model into another folder, then run the same cases in the two exports at the same time:

\`\`\`
node batch.mjs compare ../new-version-batch cases.csv --map map.json --now 2026-12-11T10:00:00Z
\`\`\`

This export is "before", the other one is "after". The result names the two versions (the model, its version and SHA-256), the cases that changed (status, and the results before and after, by name), the cases that did not change, and the inputs and results that are not the same in the two versions.

${files.jsonl || files.csv ? `## Examples

The folder \`examples/\` has the test cases of the model${files.csv ? ` as \`cases.jsonl\` and as \`cases.csv\` with \`map.json\`` : ' as `cases.jsonl`, and `map.json`'}:

\`\`\`
node batch.mjs run examples/cases.jsonl${decision}
${files.csv ? `node batch.mjs run examples/cases.csv --map examples/map.json${decision}\n` : ''}\`\`\`

` : ''}## Exit codes

\`run\`: 0 all cases decided, 1 a case needs inputs or has an error. \`compare\`: 0 nothing changed, 1 a case changed or the inputs or results are not the same. Both: 2 a wrong command line or file, 3 a file of the export was changed.

## Change the decision

Change the model in DMN Workbench, then build this folder again: in this folder, run \`${rebuild}\`. Do not change \`batch.mjs\` or the files in \`model/\`: the runner refuses a changed model file.

The runner holds the DMN engine of [DMN Workbench](https://github.com/ThomasRohde/dmn-workbench), MIT licence.
`;
}

/** Builds the batch export. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildBatchPackage(input: BatchPackageInput): Promise<BatchPackageResult> {
  const fail = (message: string, path = ''): BatchPackageResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.dmnText === undefined && !existsSync(dmnPath)) return fail(`The DMN file "${input.dmnPath}" does not exist.`);
  const dmnXml = input.dmnText ?? readModelText(dmnPath);
  const problems: Problem[] = [];
  let serviceFile: ServiceFile | undefined;
  const servicePath = input.serviceFile === false ? undefined : serviceFileOf(dmnPath);
  if (servicePath) {
    const read = readServiceFile(servicePath);
    if (!read.file) return { ok: false, problems: read.problems };
    problems.push(...read.problems);
    serviceFile = read.file;
  }
  const fromFile = serviceFile?.targets?.batch ?? {};
  const name = input.name ?? fromFile.name ?? packageNameFor(dmnPath);
  if (!NAME.test(name) || name.length > 64) {
    const ofFile = input.name === undefined && fromFile.name !== undefined;
    return fail(`${ofFile ? `${servicePath}: "targets.batch.name": ` : ''}The name "${name}" is not valid: use small letters (a to z), digits and - . _, at most 64 characters, for example "price-check".`, ofFile ? 'service.yaml/targets.batch.name' : 'name');
  }
  const noOut = emptyOut(input.outDir);
  if (noOut) return { ok: false, problems: [noOut] };
  const outDir = resolve(input.outDir ?? resolve(dirname(dmnPath), `${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}-batch`));
  if (existsSync(outDir) && !statSync(outDir).isDirectory()) return fail(`The folder "${outDir}" is a file. Give a folder with --out.`, 'out');

  const serviceOfFile = input.service === undefined && !input.decisions?.length ? serviceFile?.service : undefined;
  const service = input.service ?? serviceOfFile;
  const ready = prepareDecisions({ dmnPath, dmnXml, ...(input.imports ? { imports: input.imports } : {}), ...(input.decisions ? { decisions: input.decisions } : {}), ...(service !== undefined ? { service } : {}), ...(input.tests !== undefined ? { tests: input.tests } : {}), ...(input.now !== undefined ? { now: input.now } : {}) });
  if (!ready.prepared) {
    const failed = serviceOfFile === undefined ? ready.failed.problems : ready.failed.problems.map((p) => (p.path === 'service' ? { ...p, path: 'service.yaml/service', message: `${servicePath}: ${p.message}` } : p));
    return { ok: false, ...(ready.failed.tests ? { tests: ready.failed.tests } : {}), problems: [...problems, ...failed] };
  }
  const { decider, imports, cases, tests } = ready.prepared;
  problems.push(...ready.prepared.problems);

  // the version: given, else of the service file, else of the export that is there
  let old: Partial<BatchManifest> | undefined;
  const manifestPath = resolve(outDir, 'model', 'manifest.json');
  if (existsSync(manifestPath)) {
    try { old = JSON.parse(readFileSync(manifestPath, 'utf8')) as Partial<BatchManifest>; } catch { old = undefined; }
  }
  const version = (input.version ?? serviceFile?.version ?? (typeof old?.package?.version === 'string' ? old.package.version : undefined) ?? '1.0.0').trim();
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0 (three numbers with no leading zero).`, 'version');

  let batchJs: string;
  try { batchJs = input.batchJs ?? (await loadBatchScript()); } catch (e) { return fail((e as Error).message); }

  const files: { path: string; text: string }[] = [];
  const put = (path: string, text: string) => files.push({ path: resolve(outDir, path), text: text.replace(/\r\n/g, '\n') });
  const modelFile = basename(dmnPath).replace(/[^\w.-]+/g, '-');
  const importFiles: BatchManifest['imports'] = [];
  const usedNames = new Set([modelFile.toLowerCase(), 'manifest.json']);
  for (const [i, imp] of imports.entries()) {
    const parsed = parseDmn(imp.text).model;
    const first = imp.path ? basename(imp.path).replace(/[^\w.-]+/g, '-') : `import-${i + 1}.dmn`;
    const [, stem, ext] = /^(.*?)(\.[^.]*)?$/.exec(first) ?? ['', first, ''];
    let file = first;
    for (let n = 2; usedNames.has(`imports/${file}`.toLowerCase()); n++) file = `${stem}-${n}${ext ?? ''}`;
    usedNames.add(`imports/${file}`.toLowerCase());
    importFiles.push({ ...(parsed?.name ? { name: parsed.name } : {}), namespace: (imp as { namespace?: string }).namespace ?? parsed?.namespace ?? '', file: `imports/${file}`, sha256: textHash(imp.text) });
    put(`model/imports/${file}`, imp.text);
  }
  put(`model/${modelFile}`, dmnXml);
  const manifest: BatchManifest = {
    format: 'dmn-batch',
    formatVersion: 1,
    package: { name, version },
    builtWith: WIZARD_VERSION,
    model: { name: decider.model.name, namespace: decider.model.namespace, ...(serviceFile?.version ? { version: serviceFile.version } : {}), file: modelFile, sha256: textHash(dmnXml) },
    imports: importFiles,
    ...(service !== undefined ? { service } : {}),
    decisions: decider.decisions.map((d) => d.name),
  };
  put('model/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  const header = `#!/usr/bin/env node\n// The batch runner of ${name} ${version}, written by @trohde/dmn ${WIZARD_VERSION}. Run it with Node 18 or later: node batch.mjs --help\n// It holds the DMN engine of DMN Workbench (MIT licence, https://github.com/ThomasRohde/dmn-workbench). Do not change it: build the export again.\n`;
  put('batch.mjs', header + visibleScript(batchJs.replace(/^#!.*\n/, '')));
  const ex = examples(decider, cases);
  put('examples/map.json', JSON.stringify(ex.map, null, 2) + '\n');
  if (ex.jsonl) put('examples/cases.jsonl', ex.jsonl);
  if (ex.csv) put('examples/cases.csv', ex.csv);

  const rel = (path: string) => relative(outDir, path).split('\\').join('/') || basename(path);
  const arg = (text: string) => (/^[\w./@:-]+$/.test(text) ? text : `"${text.replace(/"/g, '\\"')}"`);
  const rebuild = [
    'npx @trohde/dmn build',
    arg(rel(dmnPath)),
    '--target batch --out .',
    ...(input.name !== undefined ? [`--name ${arg(input.name)}`] : []),
    ...(input.service !== undefined ? [`--service ${arg(input.service)}`] : []),
    ...[...new Set(input.decisions ?? [])].map((d) => `--decision ${arg(d)}`),
    ...(input.tests === false ? ['--no-tests'] : input.tests !== undefined ? [`--tests ${arg(rel(resolve(input.tests)))}`] : []),
    ...(input.now ? [`--now ${input.now}`] : []),
  ].join(' ');
  const readme = resolve(outDir, 'README.md');
  if (!existsSync(readme) || readFileSync(readme, 'utf8').startsWith(MARK)) put('README.md', readmeText(decider, name, version, manifest, rebuild, { csv: !!ex.csv, jsonl: !!ex.jsonl }));
  else problems.push({ severity: 'warning', path: 'README.md', message: 'README.md was kept: it was not written by @trohde/dmn.' });

  // the examples of an earlier build hold its test cases: when this build does not write them (--no-tests), they must not stay (since 1.27.2)
  const isFile = (p: string) => existsSync(p) && statSync(p).isFile();
  const stale = ['examples/cases.jsonl', 'examples/cases.csv'].filter((f) => !files.some((w) => w.path === resolve(outDir, f)) && isFile(resolve(outDir, f)));
  if (stale.length) problems.push({ severity: 'warning', path: 'examples', message: `The build removed ${stale.join(' and ')} of an earlier build: this build does not write ${stale.length === 1 ? 'it' : 'them'}, and ${stale.length === 1 ? 'it held' : 'they held'} the test cases of that build.` });
  const done = writeOutputFolder(outDir, files, stale.map((f) => resolve(outDir, f)), ready.prepared.reads);
  if (!done.files) return { ok: false, problems: [done.problem] };
  return { ok: true, problems, outDir, name, version, files: done.files, decisions: decider.decisions.map((d) => d.name), ...(tests ? { tests } : {}) };
}
