/**
 * The batch runner of `dmn build --target batch` (since 1.21, issue 213): `batch.mjs` in the folder of the export.
 * It is this file, the decider and the engine in one ES module for Node (scripts/build.mjs bundles it). It needs
 * nothing else: no npm install, no network, no Workbench. It reads the model from `model/` and refuses to run when
 * a file there is not the file that was built.
 *
 *   node batch.mjs describe                           the decisions, their inputs and results, the identity
 *   node batch.mjs map [--decision <name>]            a column map to start from, for a CSV file
 *   node batch.mjs run <cases> [options]              run each case; a result for each case
 *   node batch.mjs compare <other export> <cases>     run the same cases in two exports at one time; what changed
 *
 * Cases: JSON Lines (one case on each line), a JSON list, or CSV with a column map. One bad case gives an error for
 * that case only. Exit codes: run 0 (all decided), 1 (a case needs inputs or has an error); compare 0 (nothing
 * changed), 1 (a case changed, or the inputs or results are not the same); 2 a wrong command line or file; 3 a
 * changed file of the export.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_VERSION, parseClock } from '@dmn-workbench/engine';
import { createDecider, type Decider, type DecisionInfo, type DecisionInputInfo, type DecisionOutcome, type ExplainLevel } from './decider';
import { identityOf, type DecisionIdentity } from './identity';
import type { JsonSchema } from './schema';
import { inputText } from './script';

/** The file `model/manifest.json` of a batch export. The build writes it; see batch-package.ts. */
export interface BatchManifest {
  format: 'dmn-batch';
  formatVersion: 1;
  package: { name: string; version: string };
  /** The version of @trohde/dmn that built the export. */
  builtWith: string;
  /** `version`: the version of the model, from `<name>.service.yaml`. `file`: in the folder `model/`. */
  model: { name: string; namespace: string; version?: string; file: string; sha256: string };
  imports: { name?: string; namespace: string; file: string; sha256: string }[];
  service?: string;
  /** The decisions that the export makes, by name. */
  decisions: string[];
}

/** One case of a file: where it is, its id, and its inputs (or why it cannot run). */
export interface BatchCase {
  /** The line of the case in the file (for a JSON list: its place in the list, from 1). */
  line: number;
  id?: string;
  inputs?: Record<string, unknown>;
  /** The case cannot run: the line is not JSON, the row has the wrong number of cells … */
  error?: string;
}

export interface BatchCaseResult {
  line: number;
  id?: string;
  status: DecisionOutcome['status'];
  result?: Record<string, unknown>;
  /** With `needs-input`: the inputs and the fields that have no value. */
  needs?: string[];
  why?: string[];
  trace?: DecisionOutcome['trace'];
  problems?: string[];
}

/** The names and types of the inputs and results of a decision: what `compare` compares between two exports. */
export interface BatchSignature {
  /** `schema`: the SHA-256 (first 16 hex digits) of the JSON Schema of the type, so that a changed type with the same name is seen. */
  inputs: { name: string; type?: string; schema: string; fromDecision?: string }[];
  results: { name: string; type?: string; schema: string }[];
}

export interface BatchRunResult {
  type: 'dmn-batch-result';
  formatVersion: 1;
  package: { name: string; version: string };
  identity: DecisionIdentity;
  decision: string;
  /** The time for now() and today() of every case. */
  now: string;
  source: { file: string; format: 'jsonl' | 'json' | 'csv'; map?: string };
  signature: BatchSignature;
  counts: { total: number; decided: number; needsInput: number; error: number };
  cases: BatchCaseResult[];
  /** Problems of the file or of the map that do not stop the run (a map entry that no input takes). */
  problems?: string[];
}

export interface BatchCompareResult {
  type: 'dmn-batch-compare';
  formatVersion: 1;
  now: string;
  source: BatchRunResult['source'];
  before: { package: BatchRunResult['package']; identity: DecisionIdentity; decision: string; counts: BatchRunResult['counts'] };
  after: { package: BatchRunResult['package']; identity: DecisionIdentity; decision: string; counts: BatchRunResult['counts'] };
  /** What is not the same in the inputs and the results. Empty lists: the two exports take and give the same. */
  compatibility: {
    same: boolean;
    decision?: { before: string; after: string };
    inputsAdded: string[];
    inputsRemoved: string[];
    /** `before` and `after`: the type names. Without a change of name, the type itself changed (fields, allowed values). */
    inputsChanged: { name: string; before?: string; after?: string }[];
    resultsAdded: string[];
    resultsRemoved: string[];
    resultsChanged: { name: string; before?: string; after?: string }[];
  };
  counts: { total: number; changed: number; unchanged: number };
  /** Each case whose status, results or missing inputs are not the same. */
  changed: {
    line: number;
    id?: string;
    status: { before: string; after: string };
    results?: Record<string, { before?: unknown; after?: unknown }>;
    needs?: { before?: string[]; after?: string[] };
    problems?: { before?: string[]; after?: string[] };
  }[];
  problems?: string[];
}

/** A column of the map: the column name, the separator of a list, and the value for a cell text. */
export interface ColumnSpec {
  column: string;
  separator?: string;
  /** The value for a cell text, for example `{"yes": true, "no": false}`. Upper and lower case do not matter. */
  values?: Record<string, unknown>;
}

/** A column map: which column of a CSV file gives which input, or which field of a structure. */
export interface ColumnMap {
  /** The column with the id of a case. */
  id?: string;
  /**
   * For each input (`Applicant`) or field of a structure (`Applicant.age`): the column, or the column with the
   * separator of a list and the value for a cell text (`"values": {"yes": true, "no": false}`).
   */
  inputs: Record<string, string | ColumnSpec>;
}

const HELP_HINT = 'Run "node batch.mjs --help" for the usage.';

export const BATCH_USAGE = `Usage:
  node batch.mjs describe                       the decisions, their inputs and results, and the identity (JSON)
  node batch.mjs map [--decision <name>]        a column map for a CSV file, to start from (JSON)
  node batch.mjs run <cases> [options]          run each case of the file
  node batch.mjs compare <other> <cases> [options]
                                                run the cases in this export (before) and in the export <other>
                                                (after, a folder or its batch.mjs) at the same time; show what changed
  node batch.mjs --version

<cases> is a file:
  .jsonl, .ndjson   one case on each line: {"id": "A-17", "inputs": {...}}, or the inputs alone (see --id)
  .json             a list of such cases
  .csv, .tsv        a table with a header row; it needs a column map (--map). In a cell: empty = the value is
                    missing, #null = null ("does not apply"), TRUE and FALSE are booleans, 0 is a number.
                    Other words (yes, no) need "values" in the column map.

Options of run and compare:
  --map <file>          the column map of a CSV file: {"id": "<column>", "inputs": {"<input or input.field>":
                        "<column>", "<list input>": {"column": "<column>", "separator": ";"}, "<input.field>":
                        {"column": "<column>", "values": {"yes": true, "no": false}}}}. "map" gives one to start
                        from, with the names of the model as the column names: change them to your columns.
  --id <name>           the column (CSV) or the key (JSON) with the id of a case; it wins over "id" of the map
  --delimiter <char>    the delimiter of a CSV file: , ; or tab (default: found from the header row)
  --decision <name>     the decision to make; needed when the export makes more than one
  --now <time>          the time for now() and today() of every case, as ISO text with a time zone offset, for
                        example 2026-12-11T10:00:00Z (default: the time when the run starts, the same for all)
  --allow-missing       decide also when inputs are missing (they are read as null)
  --explain <level>     none (default), brief (one line for each result) or full (every step)
  --format <form>       text (default: a summary), json (one JSON document), or jsonl (run: one line per case)
  --out <file>          write the result to this file, not to the screen

Exit code: run 0 all cases decided, 1 a case needs inputs or has an error; compare 0 nothing changed, 1 a case
changed or the inputs or results are not the same; 2 a wrong command line or file; 3 a file of the export changed.`;

export interface BatchIo {
  out: (text: string) => void;
  err: (text: string) => void;
}

const sha256 = (text: string) => createHash('sha256').update(text.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const quoted = (names: readonly string[]) => names.map((n) => `"${n}"`).join(', ');

// ---------------------------------------------------------------------------------------------------------------
// Reading the cases

/** Guesses the delimiter from the first record: a tab, else the more frequent of ";" and ",". Text in quotes does not count. */
function guessDelimiter(text: string): string {
  const seen: Record<string, number> = { '\t': 0, ';': 0, ',': 0 };
  let inQuotes = false;
  for (const c of text) {
    if (c === '"') inQuotes = !inQuotes;
    else if (inQuotes) continue;
    else if (c === '\n' || c === '\r') break;
    else if (c in seen) seen[c]++;
  }
  return seen['\t'] > 0 ? '\t' : seen[';'] > seen[','] ? ';' : ',';
}

/** Reads CSV text (RFC 4180: quotes, a quote as two quotes, line breaks in quotes). Each row has the line where it starts. */
export function parseCsv(text: string, delimiter?: string): { delimiter: string; rows: { line: number; cells: string[]; open?: boolean }[] } {
  const d = delimiter ?? guessDelimiter(text);
  const rows: { line: number; cells: string[]; open?: boolean }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quotedCell = false;
  let wasQuoted = false;
  // a row with a quoted cell is a row, also when its one cell is empty ("")
  let rowQuoted = false;
  const blank = new Set<number>();
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quotedCell) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quotedCell = false;
      } else {
        if (c === '\n') line++;
        cell += c;
      }
      continue;
    }
    if (c === '"' && cell === '' && !wasQuoted) { quotedCell = true; wasQuoted = true; rowQuoted = true; continue; }
    if (c === d) { cells.push(cell); cell = ''; wasQuoted = false; continue; }
    if (c === '\r' && text[i + 1] === '\n') continue;
    if (c === '\n' || c === '\r') {
      cells.push(cell);
      if (!rowQuoted && cells.length === 1 && cells[0].trim() === '') blank.add(rows.length);
      rows.push({ line: rowLine, cells });
      cells = [];
      cell = '';
      wasQuoted = false;
      rowQuoted = false;
      line++;
      rowLine = line;
      continue;
    }
    cell += c;
  }
  if (cell !== '' || cells.length || rowQuoted) {
    if (!rowQuoted && !cells.length && cell.trim() === '') blank.add(rows.length);
    rows.push({ line: rowLine, cells: [...cells, cell], ...(quotedCell ? { open: true } : {}) });
  }
  // an empty line is not a row (a line with spaces only neither); a quoted empty cell is
  return { delimiter: d, rows: rows.filter((_, n) => !blank.has(n)) };
}

/**
 * Where a path of a column map goes: an input and the fields under it. A name of an input or a field can have a dot
 * (`net.income`): the path is read against the names of the inputs and the fields of their types, the longest
 * name first. `facts`: the inputs of the input decisions of a service (`factsOf`), which a case may give in place of
 * the value of that decision.
 */
export function resolvePath(path: string, info: DecisionInfo, facts: DecisionInputInfo[] = []): { input: string; fields: string[]; schema: JsonSchema } | undefined {
  const fieldsOf = (rest: string, schema: JsonSchema, depth: number): { fields: string[]; schema: JsonSchema } | undefined => {
    if (rest === '') return { fields: [], schema };
    const props = schema.properties as Record<string, JsonSchema> | undefined;
    if (!props || depth > 30) return undefined;
    for (const f of Object.keys(props).sort((a, b) => b.length - a.length)) {
      if (rest !== f && !rest.startsWith(`${f}.`)) continue;
      const below = fieldsOf(rest.slice(f.length + 1), props[f], depth + 1);
      if (below) return { fields: [f, ...below.fields], schema: below.schema };
    }
    return undefined;
  };
  for (const input of [...info.inputs, ...facts].sort((a, b) => b.name.length - a.name.length)) {
    if (path !== input.name && !path.startsWith(`${input.name}.`)) continue;
    const found = fieldsOf(path.slice(input.name.length + 1), input.schema, 0);
    if (found) return { input: input.name, ...found };
  }
  return undefined;
}

const typeOf = (schema: JsonSchema): string | undefined => {
  if (typeof schema.type === 'string') return schema.type;
  if (Array.isArray(schema.enum)) return typeof schema.enum[0] === 'number' ? 'number' : 'string';
  return undefined;
};

/** The digits of a decimal number in text with no zeros at the start or the end, and its exponent: "0.0120" is 12e-3. */
function decimalParts(text: string): { negative: boolean; digits: string; exponent: number } {
  const [, sign = '', whole = '', part = '', exp = '0'] = /^([-+]?)(\d*)\.?(\d*)(?:[eE]([-+]?\d+))?$/.exec(text) ?? [];
  const all = (whole + part).replace(/^0+/, '');
  const digits = all.replace(/0+$/, '');
  return { negative: sign === '-' && digits !== '', digits, exponent: Number(exp) - part.length + (all.length - digits.length) };
}

/** Whether a JavaScript number made from the text has other digits than the text (a number with more than 15 digits). */
export function losesDigits(text: string): boolean {
  const n = Number(text);
  // too large for a number: the engine says so for the number, as before
  if (!Number.isFinite(n)) return false;
  const [a, b] = [decimalParts(text), decimalParts(String(n))];
  return a.negative !== b.negative || a.digits !== b.digits || (a.digits !== '' && a.exponent !== b.exponent);
}

/** The value of a cell, by the type of its input: empty is missing (undefined), #null is null. */
export function cellValue(text: string, schema: JsonSchema, separator = ';'): unknown {
  const t = text.trim();
  if (t === '') return undefined;
  if (t.toLowerCase() === '#null') return null;
  const type = typeOf(schema);
  if ((type === 'array' || type === 'object' || type === undefined) && /^[[{]/.test(t)) {
    try { return JSON.parse(t); } catch { return t; }
  }
  // a number with more digits than a JavaScript number holds (9007199254740993) stays text: the engine reads the text
  // with all its digits, as it does for JSON Lines (since 1.27.2)
  if (type === 'number' || type === 'integer') return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? (losesDigits(t) ? t : Number(t)) : t;
  if (type === 'boolean') return /^true$/i.test(t) ? true : /^false$/i.test(t) ? false : t;
  if (type === 'array') {
    const items = isMap(schema.items) ? (schema.items as JsonSchema) : {};
    return t.split(separator).map((s) => s.trim()).filter((s) => s !== '').map((s) => cellValue(s, items, separator));
  }
  return t;
}

/** The value that "values" of the map gives a cell (`yes` → true), with upper and lower case as one; else none. */
function mappedValue(text: string, values: Record<string, unknown>): { value: unknown } | undefined {
  const t = text.trim();
  if (Object.prototype.hasOwnProperty.call(values, t)) return { value: values[t] };
  const key = Object.keys(values).find((k) => k.trim().toLowerCase() === t.toLowerCase());
  return key === undefined ? undefined : { value: values[key] };
}

/** The cases of a CSV file, with a column map. A problem of the map or of the header stops the run (`error`). */
export function casesFromCsv(text: string, map: ColumnMap, info: DecisionInfo, options: { delimiter?: string; idColumn?: string; facts?: DecisionInputInfo[] } = {}): { cases: BatchCase[]; problems: string[]; error?: string } {
  const { rows } = parseCsv(text, options.delimiter);
  if (!rows.length) return { cases: [], problems: [], error: 'The CSV file has no header row.' };
  const header = rows[0].cells.map((c) => c.trim());
  const at = (column: string) => header.indexOf(column.trim());
  const problems: string[] = [];
  const idColumn = options.idColumn ?? map.id;
  if (idColumn !== undefined && at(idColumn) < 0) return { cases: [], problems, error: `The id column "${idColumn}" is not in the header row of the CSV file. The columns: ${quoted(header)}.` };
  const columns: { path: string; index: number; separator: string; values?: Record<string, unknown>; target: ReturnType<typeof resolvePath> }[] = [];
  for (const [path, spec] of Object.entries(map.inputs)) {
    const column = typeof spec === 'string' ? spec : spec.column;
    const index = at(column);
    if (index < 0) return { cases: [], problems, error: `The map gives "${path}" the column "${column}", which is not in the header row of the CSV file. The columns: ${quoted(header)}.` };
    const target = resolvePath(path, info, options.facts);
    if (!target) {
      problems.push(`The map names "${path}", which is not an input of "${info.name}" or a field of one: the column "${column}" is not read.`);
      continue;
    }
    columns.push({ path, index, separator: typeof spec === 'string' ? ';' : spec.separator ?? ';', ...(typeof spec !== 'string' && spec.values ? { values: spec.values } : {}), target });
  }
  const cases: BatchCase[] = [];
  for (const row of rows.slice(1)) {
    const id = idColumn !== undefined ? row.cells[at(idColumn)]?.trim() || undefined : undefined;
    const base = { line: row.line, ...(id !== undefined ? { id } : {}) };
    if (row.open) { cases.push({ ...base, error: 'A quote of a cell is not closed: the rest of the file is in this cell.' }); continue; }
    if (row.cells.length !== header.length) { cases.push({ ...base, error: `The row has ${row.cells.length} cells, the header row has ${header.length}.` }); continue; }
    const inputs: Record<string, unknown> = {};
    for (const c of columns) {
      const mapped = c.values ? mappedValue(row.cells[c.index], c.values) : undefined;
      const value = mapped ? mapped.value : cellValue(row.cells[c.index], c.target!.schema, c.separator);
      if (value === undefined) continue;
      if (!c.target!.fields.length) { inputs[c.target!.input] = value; continue; }
      let into = inputs[c.target!.input];
      if (!isMap(into)) into = inputs[c.target!.input] = {};
      let node = into as Record<string, unknown>;
      for (const f of c.target!.fields.slice(0, -1)) {
        if (!isMap(node[f])) node[f] = {};
        node = node[f] as Record<string, unknown>;
      }
      node[c.target!.fields[c.target!.fields.length - 1]] = value;
    }
    cases.push({ ...base, inputs });
  }
  return { cases, problems };
}

/** One case of a JSON value: `{ id, inputs }`, or the inputs alone (with the id under `idKey`). */
function jsonCase(value: unknown, line: number, idKey: string | undefined): BatchCase {
  if (!isMap(value)) {
    // a deep value can stop JSON.stringify: name only its kind then
    let text: string;
    try { text = String(JSON.stringify(value)).slice(0, 60); } catch { text = Array.isArray(value) ? 'a list' : typeof value; }
    return { line, error: `The case is not a JSON object: ${text}.` };
  }
  const idText = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
  if (idKey === undefined && isMap(value.inputs)) {
    const id = idText(value.id ?? value.name);
    return { line, ...(id !== undefined ? { id } : {}), inputs: value.inputs };
  }
  const inputs = { ...value };
  let id: string | undefined;
  if (idKey !== undefined) {
    id = idText(inputs[idKey]);
    delete inputs[idKey];
  }
  return { line, ...(id !== undefined ? { id } : {}), inputs };
}

export function casesFromJsonLines(text: string, idKey?: string): BatchCase[] {
  const cases: BatchCase[] = [];
  text.split(/\r\n|\n|\r/).forEach((raw, i) => {
    if (!raw.trim()) return;
    let value: unknown;
    try { value = JSON.parse(raw); } catch (e) {
      cases.push({ line: i + 1, error: `The line is not valid JSON: ${(e as Error).message}` });
      return;
    }
    cases.push(jsonCase(value, i + 1, idKey));
  });
  return cases;
}

export function casesFromJsonList(text: string, idKey?: string): { cases: BatchCase[]; error?: string } {
  let value: unknown;
  try { value = JSON.parse(text); } catch (e) { return { cases: [], error: `The file is not valid JSON: ${(e as Error).message}` }; }
  const list = Array.isArray(value) ? value : isMap(value) && Array.isArray(value.cases) ? value.cases : undefined;
  if (!list) return { cases: [], error: 'A .json file must be a list of cases (or an object with "cases").' };
  return { cases: list.map((v, i) => jsonCase(v, i + 1, idKey)) };
}

/** Reads a column map. A fault in its form stops the run. */
export function parseColumnMap(text: string): { map?: ColumnMap; error?: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch (e) { return { error: `The column map is not valid JSON: ${(e as Error).message}` }; }
  if (!isMap(raw) || !isMap(raw.inputs)) return { error: 'The column map must be a JSON object with "inputs": {"<input or input.field>": "<column>"}.' };
  if (raw.id !== undefined && typeof raw.id !== 'string') return { error: '"id" of the column map must be the name of a column.' };
  // a key that the map does not know must not be read as if it worked (black box test: "values" was ignored)
  const other = Object.keys(raw).find((k) => k !== 'id' && k !== 'inputs');
  if (other !== undefined) return { error: `The column map has the key "${other}", which it does not know. A map has "id" and "inputs".` };
  for (const [path, spec] of Object.entries(raw.inputs)) {
    const ok = typeof spec === 'string' || (isMap(spec) && typeof spec.column === 'string' && (spec.separator === undefined || (typeof spec.separator === 'string' && spec.separator !== '')) && (spec.values === undefined || isMap(spec.values)));
    if (!ok) return { error: `The column map gives "${path}" a wrong value: give the column name, or {"column": "<name>", "separator": ";", "values": {"<cell text>": <value>}}.` };
    const unknown = isMap(spec) ? Object.keys(spec).find((k) => k !== 'column' && k !== 'separator' && k !== 'values') : undefined;
    if (unknown !== undefined) return { error: `The column map gives "${path}" the key "${unknown}", which it does not know. A column has "column", "separator" (for a list) and "values" (the value for a cell text, for example {"yes": true, "no": false}).` };
  }
  return { map: raw as unknown as ColumnMap };
}

/**
 * A column map with a column for each input and each field of a structure, named as the path. `facts`
 * (`factsOf`): the inputs of the input decisions of a service get columns too, after the inputs of the service.
 */
export function columnMapFor(info: DecisionInfo, facts: DecisionInputInfo[] = []): ColumnMap {
  const inputs: ColumnMap['inputs'] = {};
  const walk = (path: string, schema: JsonSchema, depth: number) => {
    const props = schema.properties as Record<string, JsonSchema> | undefined;
    if (typeOf(schema) === 'object' && props && Object.keys(props).length && depth < 6) {
      for (const [key, s] of Object.entries(props)) walk(`${path}.${key}`, s, depth + 1);
      return;
    }
    const items = isMap(schema.items) ? (schema.items as JsonSchema) : undefined;
    // a list of simple values: one cell, with a separator; a list of structures: JSON text in the cell
    inputs[path] = typeOf(schema) === 'array' && items && typeOf(items) !== 'object' && typeOf(items) !== 'array' ? { column: path, separator: ';' } : path;
  };
  for (const i of [...info.inputs, ...facts]) walk(i.name, i.schema, 0);
  // the column of the case id must not be the column of an input (an input named "id")
  const columns = new Set(Object.values(inputs).map((spec) => (typeof spec === 'string' ? spec : spec.column).toLowerCase()));
  let id = 'id';
  for (let n = 2; columns.has(id.toLowerCase()); n++) id = n === 2 ? 'case id' : `case id ${n - 1}`;
  return { id, inputs };
}

/**
 * The inputs of the input decisions of a decision service that the service does not have itself. A case may give
 * these facts in place of the value of the input decision: the runner makes that decision first.
 */
export function factsOf(decider: Pick<Decider, 'info'>, info: DecisionInfo): DecisionInputInfo[] {
  const own = new Set(info.inputs.map((i) => i.name));
  const facts = new Map<string, DecisionInputInfo>();
  for (const i of info.inputs) {
    if (!i.fromDecision) continue;
    for (const fact of decider.info(i.fromDecision.name)?.inputs ?? []) if (!own.has(fact.name) && !facts.has(fact.name)) facts.set(fact.name, fact);
  }
  return [...facts.values()];
}

// ---------------------------------------------------------------------------------------------------------------
// Running and comparing

/**
 * Runs each case. An input decision of a decision service that the case does not give is made first from the inputs
 * of the case, as `check` does: a historical case has the facts, not the value of that decision.
 */
export function runBatchCases(decider: Decider, decision: string, cases: BatchCase[], options: { now: string; explain?: ExplainLevel; allowMissing?: boolean }): BatchCaseResult[] {
  const info = decider.info(decision)!;
  const explain = options.explain ?? 'none';
  const base = { now: options.now, ...(options.allowMissing ? { allowMissing: true } : {}) };
  /** One case: its input decisions first, then the decision. */
  const runCase = (head: Pick<BatchCaseResult, 'line' | 'id'>, facts: Record<string, unknown>): BatchCaseResult => {
    // each input decision is made from the facts of the case; the facts that only an input decision reads are
    // removed after all of them are made (two input decisions can read the same fact)
    let given = facts;
    const used: string[] = [];
    for (const i of info.inputs) {
      if (!i.fromDecision || facts[i.name] !== undefined) continue;
      // a decision that reads no input (a constant) is made too; with missing inputs allowed, also one whose facts
      // are all missing (they are read as null, as for every other input)
      if (i.fromDecision.inputs.length && !options.allowMissing && !i.fromDecision.inputs.some((n) => facts[n] !== undefined)) continue;
      const made = decider.decide(facts, { ...base, decision: i.fromDecision.name, explain: 'none' });
      if (made.status !== 'decided' || !made.result) {
        return { ...head, status: made.status, ...(made.needs ? { needs: made.needs.map((n) => n.name) } : {}), problems: (made.problems ?? [`decide gives the status "${made.status}".`]).map((p) => `${i.fromDecision!.name}: ${p}`) };
      }
      if (given === facts) given = { ...facts };
      given[i.name] = made.result[i.fromDecision.name] ?? null;
      used.push(...i.fromDecision.inputs);
    }
    if (used.length) {
      const own = new Set(info.inputs.map((x) => x.name));
      for (const n of used) if (!own.has(n)) delete given[n];
    }
    const out: DecisionOutcome = decider.decide(given, { ...base, decision, explain });
    return {
      ...head,
      status: out.status,
      ...(out.result ? { result: out.result } : {}),
      ...(out.needs ? { needs: out.needs.map((n) => n.name) } : {}),
      ...(explain !== 'none' && out.why ? { why: out.why } : {}),
      ...(explain === 'full' && out.trace ? { trace: out.trace } : {}),
      ...(out.problems?.length ? { problems: out.problems } : {}),
    };
  };
  return cases.map((c) => {
    const head = { line: c.line, ...(c.id !== undefined ? { id: c.id } : {}) };
    if (c.error !== undefined || !c.inputs) return { ...head, status: 'error' as const, problems: [c.error ?? 'The case has no inputs.'] };
    // a case that stops the engine (for example JSON that is nested too deeply) is an error of that case only
    try {
      return runCase(head, c.inputs);
    } catch (e) {
      return { ...head, status: 'error' as const, problems: [e instanceof RangeError ? 'The inputs are nested too deeply.' : `The case stopped the engine: ${(e as Error).message}`] };
    }
  });
}

export const countsOf = (cases: BatchCaseResult[]): BatchRunResult['counts'] => ({
  total: cases.length,
  decided: cases.filter((c) => c.status === 'decided').length,
  needsInput: cases.filter((c) => c.status === 'needs-input').length,
  error: cases.filter((c) => c.status === 'error').length,
});

export const signatureOf = (info: DecisionInfo): BatchSignature => ({
  inputs: info.inputs.map((i) => ({ name: i.name, ...(i.type ? { type: i.type } : {}), schema: schemaHash(i.schema), ...(i.fromDecision ? { fromDecision: i.fromDecision.name } : {}) })),
  results: info.results.map((r) => ({ name: r.name, ...(r.type ? { type: r.type } : {}), schema: schemaHash(r.schema) })),
});

/** The notes of a description that are rules, not words: FEEL allowed values and constraints (see schema.ts). */
const FEEL_RULE = /(?:Allowed values|Constraint): .*? \(FEEL unary tests\)\./g;

/**
 * A JSON Schema without the words for people (description, title, examples): a new text is not a new type. A FEEL
 * rule that the schema keeps in its description stays, as the key `feel`. The lists `required` and `enum` are sets:
 * their order does not count.
 */
function shapeOf(schema: unknown, depth = 0): unknown {
  if (depth > 30) return null;
  if (Array.isArray(schema)) return schema.map((x) => shapeOf(x, depth + 1));
  if (!isMap(schema)) return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'description') {
      const rules = typeof v === 'string' ? (v.match(FEEL_RULE) ?? []) : [];
      if (rules.length) out.feel = rules;
    } else if (k === 'required' || k === 'enum') out[k] = Array.isArray(v) ? v.map((x) => canonical(x)).sort() : v;
    else if (k !== 'title' && k !== 'examples' && k !== '$comment') out[k] = k === 'properties' && isMap(v) ? Object.fromEntries(Object.entries(v).map(([f, x]) => [f, shapeOf(x, depth + 1)])) : shapeOf(v, depth + 1);
  }
  return out;
}

/** The SHA-256 of the shape of a JSON Schema, whatever the order of its keys (16 hex digits). */
const schemaHash = (schema: unknown) => createHash('sha256').update(canonical(shapeOf(schema))).digest('hex').slice(0, 16);

/** The same JSON text for the same value, whatever the order of the keys. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isMap(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'undefined';
}
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** What is not the same between two runs of the same cases. */
export function compareRuns(before: BatchRunResult, after: BatchRunResult): BatchCompareResult {
  const diff = <T extends { name: string; type?: string; schema?: string }>(a: T[], b: T[]) => ({
    added: b.filter((x) => !a.some((y) => y.name === x.name)).map((x) => x.name),
    removed: a.filter((x) => !b.some((y) => y.name === x.name)).map((x) => x.name),
    // a changed type: another name, or the same name with other fields or allowed values (another schema)
    changed: a.flatMap((x) => {
      const y = b.find((z) => z.name === x.name);
      return y && ((y.type ?? '') !== (x.type ?? '') || (y.schema ?? '') !== (x.schema ?? '')) ? [{ name: x.name, ...(x.type ? { before: x.type } : {}), ...(y.type ? { after: y.type } : {}) }] : [];
    }),
  });
  const inputs = diff(before.signature.inputs, after.signature.inputs);
  const results = diff(before.signature.results, after.signature.results);
  const compatibility = {
    same: false,
    ...(before.decision !== after.decision ? { decision: { before: before.decision, after: after.decision } } : {}),
    inputsAdded: inputs.added,
    inputsRemoved: inputs.removed,
    inputsChanged: inputs.changed,
    resultsAdded: results.added,
    resultsRemoved: results.removed,
    resultsChanged: results.changed,
  };
  compatibility.same = !compatibility.decision && ![inputs.added, inputs.removed, inputs.changed, results.added, results.removed, results.changed].some((l) => l.length);
  const changed: BatchCompareResult['changed'] = [];
  const problems: string[] = [];
  if (before.cases.length !== after.cases.length) problems.push(`The two runs read ${before.cases.length} and ${after.cases.length} cases from the file: only the cases at the same place are compared.`);
  const n = Math.min(before.cases.length, after.cases.length);
  for (let i = 0; i < n; i++) {
    const b = before.cases[i];
    const a = after.cases[i];
    const names = [...new Set([...Object.keys(b.result ?? {}), ...Object.keys(a.result ?? {})])];
    const results: Record<string, { before?: unknown; after?: unknown }> = {};
    for (const name of names) {
      const x = b.result?.[name];
      const y = a.result?.[name];
      if (!same(x, y)) results[name] = { ...(x !== undefined ? { before: x } : {}), ...(y !== undefined ? { after: y } : {}) };
    }
    // the missing inputs are a set: a new order of the fields of a type gives them in another order
    const needsDiffer = !same([...(b.needs ?? [])].sort(), [...(a.needs ?? [])].sort());
    if (b.status === a.status && !Object.keys(results).length && !needsDiffer) continue;
    changed.push({
      line: b.line,
      ...(b.id !== undefined ? { id: b.id } : {}),
      status: { before: b.status, after: a.status },
      ...(Object.keys(results).length ? { results } : {}),
      ...(needsDiffer ? { needs: { ...(b.needs ? { before: b.needs } : {}), ...(a.needs ? { after: a.needs } : {}) } } : {}),
      ...(b.status === 'error' || a.status === 'error' ? { problems: { ...(b.problems ? { before: b.problems } : {}), ...(a.problems ? { after: a.problems } : {}) } } : {}),
    });
  }
  const side = (r: BatchRunResult) => ({ package: r.package, identity: r.identity, decision: r.decision, counts: r.counts });
  return {
    type: 'dmn-batch-compare',
    formatVersion: 1,
    now: before.now,
    source: before.source,
    before: side(before),
    after: side(after),
    compatibility,
    counts: { total: n, changed: changed.length, unchanged: n - changed.length },
    changed,
    ...(problems.length ? { problems } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Text for people

const shortValue = (v: unknown) => {
  const text = v === undefined ? '(none)' : typeof v === 'string' ? `"${v}"` : JSON.stringify(v);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};
const who = (c: { line: number; id?: string }) => `Line ${c.line}${c.id !== undefined ? ` (id ${c.id})` : ''}`;
export const identityText = (pkg: { name: string; version: string }, identity: DecisionIdentity) =>
  `${pkg.name} ${pkg.version}: model "${identity.model.name}"${identity.model.version ? ` version ${identity.model.version}` : ''} (sha256 ${identity.model.sha256.slice(0, 12)})${identity.service ? `, service "${identity.service}"` : ''}, engine ${identity.engine}`;
const countsText = (c: BatchRunResult['counts']) => `${c.decided} decided, ${c.needsInput} ${c.needsInput === 1 ? 'needs' : 'need'} inputs, ${c.error} with an error`;

export function runText(r: BatchRunResult): string {
  const lines = [
    identityText(r.package, r.identity),
    `Decision "${r.decision}" at ${r.now}. ${r.counts.total} cases from ${r.source.file}: ${countsText(r.counts)}.`,
    ...(r.problems ?? []).map((p) => `Warning: ${p}`),
    '',
  ];
  const all = r.cases.length <= 20;
  for (const c of r.cases) {
    if (c.status === 'decided') {
      if (all) lines.push(`${who(c)}: decided. ${Object.entries(c.result ?? {}).map(([k, v]) => `${k} = ${shortValue(v)}`).join('; ')}`);
      continue;
    }
    if (c.status === 'needs-input') lines.push(`${who(c)}: needs inputs: ${(c.needs ?? []).join(', ')}.`);
    else lines.push(`${who(c)}: error. ${(c.problems ?? []).join(' ')}`);
  }
  if (!all && r.counts.decided) lines.push(`The results of the ${r.counts.decided} decided cases are in --format json or jsonl.`);
  return lines.join('\n').trimEnd();
}

const typeChange = (what: string, x: { name: string; before?: string; after?: string }) =>
  (x.before ?? '') === (x.after ?? '')
    ? `  The ${what} "${x.name}" has a changed type${x.before ? ` ${x.before}` : ''}: other fields, list form or allowed values.`
    : `  The ${what} "${x.name}" has another type: ${x.before ?? '(none)'} before, ${x.after ?? '(none)'} after.`;

export function compareText(r: BatchCompareResult): string {
  const c = r.compatibility;
  const lines = [
    `Before: ${identityText(r.before.package, r.before.identity)}`,
    `After:  ${identityText(r.after.package, r.after.identity)}`,
    `Decision "${r.before.decision}"${c.decision ? ` before, "${c.decision.after}" after` : ''}, at ${r.now}, ${r.counts.total} cases from ${r.source.file}.`,
  ];
  if (c.same) lines.push('Inputs and results: the same in the two versions.');
  else {
    lines.push('Inputs and results: NOT the same in the two versions.');
    if (c.inputsAdded.length) lines.push(`  New inputs: ${quoted(c.inputsAdded)}.`);
    if (c.inputsRemoved.length) lines.push(`  Inputs that are gone: ${quoted(c.inputsRemoved)}.`);
    for (const x of c.inputsChanged) lines.push(typeChange('input', x));
    if (c.resultsAdded.length) lines.push(`  New results: ${quoted(c.resultsAdded)}.`);
    if (c.resultsRemoved.length) lines.push(`  Results that are gone: ${quoted(c.resultsRemoved)}.`);
    for (const x of c.resultsChanged) lines.push(typeChange('result', x));
  }
  lines.push(`Changed: ${r.counts.changed}. Unchanged: ${r.counts.unchanged}.`);
  lines.push(`Before: ${countsText(r.before.counts)}. After: ${countsText(r.after.counts)}.`);
  for (const p of r.problems ?? []) lines.push(`Warning: ${p}`);
  if (r.changed.length) lines.push('', 'Changed cases:');
  for (const x of r.changed) {
    lines.push(`${who(x)}: ${x.status.before === x.status.after ? x.status.before : `${x.status.before} before, ${x.status.after} after`}.`);
    for (const [name, v] of Object.entries(x.results ?? {})) lines.push(`  ${name}: ${shortValue(v.before)} before, ${shortValue(v.after)} after.`);
    if (x.needs) lines.push(`  Missing inputs: ${(x.needs.before ?? []).join(', ') || 'none'} before, ${(x.needs.after ?? []).join(', ') || 'none'} after.`);
    if (x.problems?.after && x.status.after === 'error') lines.push(`  Error after: ${x.problems.after.join(' ')}`);
    if (x.problems?.before && x.status.before === 'error') lines.push(`  Error before: ${x.problems.before.join(' ')}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
// The command

/** Runs the batch runner with the arguments after the script name. `folder`: the folder of the export. */
export function runBatchScript(argv: string[], folder: string, io: BatchIo): number {
  const usage = (message: string, full = false) => {
    io.err(full ? `${message}\n\n${BATCH_USAGE}` : `${message}\n${HELP_HINT}`);
    return 2;
  };
  if (argv.length === 0) return usage('Give a command.', true);
  if (argv.includes('-h') || argv.includes('--help') || argv[0] === 'help') {
    io.out(BATCH_USAGE);
    return 0;
  }
  const modelDir = resolve(folder, 'model');
  const manifestPath = resolve(modelDir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    io.err('The file model/manifest.json is missing. The export is not complete: build it again.');
    return 3;
  }
  let manifest: BatchManifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BatchManifest; } catch (e) {
    io.err(`The file model/manifest.json is not valid JSON (${(e as Error).message}). Build the export again.`);
    return 3;
  }
  const identity = identityOf({ model: manifest.model, imports: manifest.imports, ...(manifest.service ? { service: manifest.service } : {}), engine: ENGINE_VERSION, builtWith: manifest.builtWith });
  if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
    io.out(`${identityText(manifest.package, identity)}, built with @trohde/dmn ${manifest.builtWith}`);
    return 0;
  }
  const read = (file: string, expected: string): string | undefined => {
    const path = resolve(modelDir, file);
    if (!existsSync(path)) { io.err(`The file model/${file} is missing. Build the export again.`); return undefined; }
    const text = readFileSync(path, 'utf8');
    if (sha256(text) !== expected) {
      io.err(`The file model/${file} is not the file that was built: its SHA-256 is not the one in model/manifest.json. A run of a changed model is not made. Build the export again with @trohde/dmn.`);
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
  const made = createDecider({ dmnXml, imports, ...(manifest.decisions?.length ? { decisions: manifest.decisions } : {}) });
  if (!made.decider) {
    io.err(`The model "${manifest.model.name}" has errors:\n${made.problems.map((p) => `  ${p}`).join('\n')}`);
    return 1;
  }
  const decider = made.decider;
  const command = argv[0];
  // "--now=<time>" is "--now <time>"
  const rest = argv.slice(1).flatMap((a) => {
    const m = /^(--[a-z-]+)=([\s\S]*)$/.exec(a);
    return m ? [m[1], m[2]] : [a];
  });
  const VALUE = new Set(['--map', '--id', '--delimiter', '--decision', '--now', '--explain', '--format', '--out']);
  const FLAGS = new Set(['--allow-missing']);
  const options: Record<string, string> = {};
  const args: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (VALUE.has(a)) {
      if (a in options) return usage(`Give ${a} one time.`);
      const v = rest[++i];
      if (v === undefined || (VALUE.has(v) || FLAGS.has(v))) return usage(`${a} needs a value.`);
      options[a] = v;
    } else if (FLAGS.has(a)) options[a] = 'true';
    else if (a.startsWith('--')) return usage(`Unknown option "${a}".`, true);
    else args.push(a);
  }
  const decisionName = options['--decision'] ?? (decider.decisions.length === 1 ? decider.decisions[0].name : undefined);
  const chooseDecision = (): DecisionInfo | string => {
    if (decisionName === undefined) return `Name the decision with --decision: ${quoted(decider.decisions.map((d) => d.name))}.`;
    const info = decider.decisions.find((d) => d.name === decisionName) ?? decider.info(decisionName);
    return info ?? `"${decisionName}" is not a decision of this export. Its decisions: ${quoted(decider.decisions.map((d) => d.name))}.`;
  };
  const write = (text: string) => {
    if (options['--out'] === undefined) { io.out(text); return true; }
    try { writeFileSync(options['--out'], text.endsWith('\n') ? text : `${text}\n`, 'utf8'); return true; } catch (e) {
      io.err(`The result was not written to "${options['--out']}": ${(e as Error).message}`);
      return false;
    }
  };

  if (command === 'describe' || command === 'map') {
    if (args.length) return usage(`"${command}" takes no file.`);
    const other = Object.keys(options).filter((o) => o !== '--decision' && o !== '--out');
    if (other.length) return usage(`"${command}" takes only --decision and --out, not ${other[0]}.`);
    if (command === 'describe') {
      const decisions = options['--decision'] !== undefined ? [chooseDecision()] : decider.decisions;
      if (typeof decisions[0] === 'string') return usage(decisions[0]);
      return write(JSON.stringify({ package: manifest.package, identity, decisions: (decisions as DecisionInfo[]).map((d) => ({ name: d.name, kind: d.kind, ...signatureOf(d) })) }, null, 2)) ? 0 : 1;
    }
    const info = chooseDecision();
    if (typeof info === 'string') return usage(info);
    return write(JSON.stringify(columnMapFor(info, factsOf(decider, info)), null, 2)) ? 0 : 1;
  }
  if (command !== 'run' && command !== 'compare') return usage(`Unknown command "${command}".`, true);
  const want = command === 'run' ? 1 : 2;
  if (args.length !== want) return usage(command === 'run' ? 'Give one file of cases.' : 'Give the other export (a folder or its batch.mjs) and one file of cases.');
  const casesPath = args[want - 1];
  if (!existsSync(casesPath) || statSync(casesPath).isDirectory()) return usage(`The file of cases "${casesPath}" does not exist.`);
  const explain = options['--explain'] ?? 'none';
  if (!['none', 'brief', 'full'].includes(explain)) return usage('--explain must be none, brief or full.');
  const format = options['--format'] ?? 'text';
  if (!['text', 'json', 'jsonl'].includes(format) || (command === 'compare' && format === 'jsonl')) return usage(command === 'compare' ? '--format of compare must be text or json.' : '--format must be text, json or jsonl.');
  const delimiter = options['--delimiter'] === 'tab' || options['--delimiter'] === '\\t' ? '\t' : options['--delimiter'];
  if (delimiter !== undefined && ![',', ';', '\t', '|'].includes(delimiter)) return usage('--delimiter must be , ; | or tab.');
  const now = options['--now'] ?? new Date().toISOString();
  const wrongNow = parseClock(now, '--now').error;
  if (wrongNow) return usage(wrongNow);
  const info = chooseDecision();
  if (typeof info === 'string') return usage(info);

  // the cases
  const text = inputText(readFileSync(casesPath));
  const lower = casesPath.toLowerCase();
  const kind: 'jsonl' | 'json' | 'csv' = /\.(jsonl|ndjson)$/.test(lower) ? 'jsonl' : lower.endsWith('.json') ? 'json' : /\.(csv|tsv|txt)$/.test(lower) ? 'csv' : /^\s*\[/.test(text) ? 'json' : /^\s*\{/.test(text) ? 'jsonl' : 'csv';
  let map: ColumnMap | undefined;
  if (options['--map'] !== undefined) {
    if (!existsSync(options['--map'])) return usage(`The column map "${options['--map']}" does not exist.`);
    const parsed = parseColumnMap(inputText(readFileSync(options['--map'])));
    if (!parsed.map) return usage(parsed.error!);
    map = parsed.map;
  }
  if (kind !== 'csv' && map) return usage('--map is for a CSV file. A JSON case has the inputs by name.');
  let cases: BatchCase[];
  const problems: string[] = [];
  if (kind === 'csv') {
    if (!map) return usage('A CSV file needs a column map: --map <map.json>. "node batch.mjs map > map.json" writes one to start from.');
    const read = casesFromCsv(text, map, info, { ...(delimiter ? { delimiter } : {}), ...(options['--id'] !== undefined ? { idColumn: options['--id'] } : {}), facts: factsOf(decider, info) });
    if (read.error) return usage(read.error);
    cases = read.cases;
    problems.push(...read.problems);
  } else if (kind === 'json') {
    const read = casesFromJsonList(text, options['--id']);
    if (read.error) return usage(read.error);
    cases = read.cases;
  } else cases = casesFromJsonLines(text, options['--id']);

  const results = runBatchCases(decider, info.name, cases, { now, explain: explain as ExplainLevel, allowMissing: options['--allow-missing'] === 'true' });
  const run: BatchRunResult = {
    type: 'dmn-batch-result',
    formatVersion: 1,
    package: manifest.package,
    identity,
    decision: info.name,
    now,
    source: { file: basename(casesPath), format: kind, ...(options['--map'] !== undefined ? { map: basename(options['--map']) } : {}) },
    signature: signatureOf(info),
    counts: countsOf(results),
    cases: results,
    ...(problems.length ? { problems } : {}),
  };

  if (command === 'run') {
    const out = format === 'json' ? JSON.stringify(run, null, 2) : format === 'jsonl' ? run.cases.map((c) => JSON.stringify({ ...c, decision: run.decision })).join('\n') : runText(run);
    if (!write(out)) return 2;
    if (options['--out'] !== undefined) io.out(`Wrote ${options['--out']}: ${run.counts.total} cases, ${countsText(run.counts)}.`);
    return run.counts.decided === run.counts.total ? 0 : 1;
  }

  // compare: the other export runs the same file with the same options and the same time, in its own process
  const otherPath = resolve(args[0]);
  const otherScript = existsSync(otherPath) && statSync(otherPath).isDirectory() ? resolve(otherPath, 'batch.mjs') : otherPath;
  if (!existsSync(otherScript)) return usage(`"${args[0]}" is not an export of the batch target: it has no batch.mjs.`);
  const passOn = ['--map', '--id', '--delimiter', '--decision', '--explain'].flatMap((o) => (options[o] !== undefined ? [o, o === '--map' ? resolve(options[o]) : options[o]] : []));
  const other = spawnSync(process.execPath, [otherScript, 'run', resolve(casesPath), '--format', 'json', '--now', now, ...passOn, ...(options['--allow-missing'] ? ['--allow-missing'] : [])], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
  if (other.status !== 0 && other.status !== 1) {
    io.err(`The other export (${basename(dirname(otherScript))}) did not run the cases:\n${(other.stderr || other.error?.message || '').trim()}`);
    return other.status === 3 ? 3 : 2;
  }
  let after: BatchRunResult;
  try {
    after = JSON.parse(other.stdout) as BatchRunResult;
    if (after.type !== 'dmn-batch-result') throw new Error('not a result of a batch run');
  } catch (e) {
    io.err(`The other export gave no result that compare can read (${(e as Error).message}).`);
    return 2;
  }
  const compared = compareRuns(run, after);
  if (!write(format === 'json' ? JSON.stringify(compared, null, 2) : compareText(compared))) return 2;
  if (options['--out'] !== undefined) io.out(`Wrote ${options['--out']}: ${compared.counts.changed} of ${compared.counts.total} cases changed.`);
  return compared.counts.changed || !compared.compatibility.same ? 1 : 0;
}

/** The entry of batch.mjs. Only when this file is run: a test imports `runBatchScript`. */
export function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  process.stdout.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    throw e;
  });
  try {
    process.exitCode = runBatchScript(process.argv.slice(2), here, { out: (t) => process.stdout.write(t + '\n'), err: (t) => process.stderr.write(t + '\n') });
  } catch (e) {
    process.stderr.write(`The batch runner stopped: ${(e as Error)?.message ?? String(e)}\n`);
    process.exitCode = 1;
  }
}
