/**
 * Writes a DMN model as an Excel workbook with Python in Excel (Node only; since 1.22, issue 214): one .xlsx file.
 * Each row of a sheet of cases is a case: the inputs in cells, and a =PY cell that makes the decision and fills
 * the status, the results, a message and the reason. No add-in and no macro.
 *
 *   sheet "Python"      (hidden) A1: the =PY cell that loads the program; A2 and down: the program, one line in
 *                       each cell (the FEEL runtime of DMN Workbench in Python, and the model as data)
 *   sheet "Cases"       one sheet for each decision ("Cases" when there is one): a header row, the test cases of the
 *                       model as examples, and empty rows to fill in
 *   sheet "Test cases"  each test case of the model: its inputs, the expected results, and the results in Excel,
 *                       with pass or fail
 *   sheet "About"       how to use it, where the data goes, and the identity of the model
 *
 * Python in Excel runs the code in the Microsoft cloud, and runs =PY cells row by row, sheet by sheet: so the sheet
 * "Python" is the first sheet. The code of one =PY cell has a limit of some thousand characters, so the program is
 * in cells and the first =PY cell runs it with exec(). The program is the module of `--target python`, and the
 * build compares it with the engine on the test cases. The same model and the same options give the same bytes.
 */
import { accessSync, constants, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { createEngine, parseDmn, type DmnModel } from '@dmn-workbench/engine';
import { WIZARD_VERSION } from '../version';
import { cellValue, columnMapFor, resolvePath } from './batch';
import type { DecisionInfo, TestCaseLike } from './decider';
import { textForm, type JsonSchema } from './schema';
import { checkTranslated, moduleNameFor, prepareTranslated, PYTHON_NAME, pyString, pythonModuleText, loadPythonRuntime, rebuildCommand, type PythonPackageInput, type PythonPackageResult, type TranslatedBuild } from './python-package';
import { emptyOut, outputProblem } from './build-core';
import { zipFiles } from './zip';

export interface ExcelWorkbookInput extends Omit<PythonPackageInput, 'outDir'> {
  /** The workbook. Default: `<name of the model file>.xlsx` next to the model. A folder: the file goes into it. */
  outFile?: string;
}

/** The result of `buildExcelWorkbook`: the fields of `buildPythonPackage`; `files` has the one workbook. */
export type ExcelWorkbookResult = PythonPackageResult;

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/** The test cases that the sheet of cases shows as examples, at most. */
const EXAMPLE_ROWS = 25;
/** The empty rows with a =PY cell under the examples. */
const EMPTY_ROWS = 10;
/** The rows of the sheet "Test cases", at most. */
const TEST_ROWS = 500;
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// ---------------------------------------------------------------------------------------------------------------
// Cells

type Cell = { kind: 'n'; value: number } | { kind: 'b'; value: boolean } | { kind: 's'; value: string };

/** Text for XML: the five characters escaped, and characters that XML does not allow left out. */
const xml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The letters of a column: 0 is A, 26 is AA. */
export function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function cellXml(ref: string, cell: Cell, style = 0): string {
  const s = style ? ` s="${style}"` : '';
  if (cell.kind === 'n') return `<c r="${ref}"${s}><v>${cell.value}</v></c>`;
  if (cell.kind === 'b') return `<c r="${ref}"${s} t="b"><v>${cell.value ? 1 : 0}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(cell.value)}</t></is></c>`;
}

const pyCell = (ref: string, script: number, ranges: string[], style = 0) => `<c r="${ref}"${style ? ` s="${style}"` : ''} cm="1"><f t="array" ref="${ref}">_xlfn._xlws.PY(${script},0,${ranges.join(',')})</f></c>`;

type Schema = Record<string, unknown>;

/** The same JSON text for the same value, whatever the order of the keys. */
const canonical = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : isMap(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v) ?? 'undefined');
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The type of a JSON Schema as runtime.py reads it (`_schema_type`). */
function kindOf(schema: Schema | undefined): string | undefined {
  if (!schema) return undefined;
  if (typeof schema.type === 'string') return schema.type;
  const e = schema.enum;
  if (Array.isArray(e) && e.length) return typeof e[0] === 'number' ? 'number' : 'string';
  return undefined;
}

const plainText = (s: string) => s !== '' && s === s.trim() && s.toLowerCase() !== '#null' && !/[\u0000-\u0008\u000b-\u001f]/.test(s);
const NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * The cell of a value, so that runtime.py reads the same value back (`_cell_value`): undefined for no value (a blank
 * cell), false when a cell cannot hold the value exactly.
 */
function cellOf(value: unknown, schema: Schema | undefined, separator: string | undefined): Cell | undefined | false {
  const kind = kindOf(schema);
  if (value === undefined) return undefined;
  if (value === null) return { kind: 's', value: '#null' };
  if (typeof value === 'number') return Number.isFinite(value) && (kind === 'number' || kind === 'integer' || kind === undefined) ? { kind: 'n', value } : false;
  if (typeof value === 'boolean') return kind === 'boolean' || kind === undefined ? { kind: 'b', value } : false;
  if (typeof value === 'string') return kind === 'string' && plainText(value) ? { kind: 's', value } : false;
  if (Array.isArray(value) && kind === 'array') {
    const items = isMap(schema?.items) ? (schema!.items as Schema) : undefined;
    const itemKind = kindOf(items);
    const simple =
      separator &&
      value.length > 0 &&
      value.every((v) =>
        typeof v === 'string' ? itemKind === 'string' && plainText(v) && !v.includes(separator) && !/^[[{]/.test(v) : typeof v === 'number' ? (itemKind === 'number' || itemKind === 'integer') && NUMBER.test(String(v)) : typeof v === 'boolean' ? itemKind === 'boolean' : false,
      );
    return { kind: 's', value: simple ? value.map(String).join(separator) : JSON.stringify(value) };
  }
  if (isMap(value) && (kind === 'object' || kind === undefined)) return { kind: 's', value: JSON.stringify(value) };
  return false;
}

/** The value and the schema at a path of a column (`Request.amount`), read as the runtime reads it (`resolvePath`). */
function atPath(inputs: Record<string, unknown>, info: DecisionInfo, path: string): { value: unknown; schema?: Schema; underNull?: true } {
  const target = resolvePath(path, info);
  if (!target) return { value: undefined };
  let value: unknown = inputs[target.input];
  for (const f of target.fields) {
    // a structure that is null or missing: its fields have no value of their own
    if (!isMap(value)) return value === null ? { value: undefined, underNull: true } : { value: undefined };
    value = value[f];
  }
  return { value, schema: target.schema as Schema };
}

interface CaseSheet {
  name: string;
  decision: string;
  info: DecisionInfo;
  columns: { path: string; separator?: string }[];
  rows: { name: string; cells: (Cell | undefined)[] }[];
}

type Columns = CaseSheet['columns'];

const columnsOf = (info: DecisionInfo): Columns => Object.entries(columnMapFor(info).inputs).map(([path, spec]) => ({ path, ...(typeof spec === 'string' ? {} : { separator: spec.separator }) }));

/**
 * The input values of a case by input name, as the program reads them: undefined when a row cannot hold them. For a
 * decision, the values as the engine reads them (since 1.24): an input can come by its id, and an input of an imported
 * model also nested under the import name (`{"rates": {"Customer": …}}`) or by namespace; a case that gives one input
 * in two ways has no row. For a decision service that runs as one call, the values by the names of its parameters.
 */
type CaseInputs = (c: TestCaseLike, info: DecisionInfo) => Record<string, unknown> | undefined;

function caseInputsOf(build: TranslatedBuild): CaseInputs {
  const imports: Record<string, DmnModel> = {};
  for (const imp of build.prepared.imports) {
    const m = parseDmn(imp.text).model;
    if (m?.namespace && !imports[m.namespace]) imports[m.namespace] = m;
  }
  const engine = createEngine(build.decider.model, { imports });
  const items = ((build.data.decide as { items?: Record<string, { service?: string | null }> } | undefined)?.items ?? {}) as Record<string, { service?: string | null }>;
  return (c, info) => {
    if (!c.inputs) return undefined;
    if (items[info.name]?.service) return c.inputs;
    const read = engine.readInputs(c.inputs);
    return read.issues.some((i) => i.code === 'INPUT_CONFLICT') ? undefined : read.values;
  };
}

/**
 * The input cells of a case: undefined when a row cannot hold its inputs exactly (a value that no cell gives back,
 * the facts of an input decision in place of its value, an empty structure).
 */
function inputCells(c: TestCaseLike, info: DecisionInfo, columns: Columns, read: CaseInputs): (Cell | undefined)[] | undefined {
  const names = new Set(info.inputs.map((i) => i.name));
  const inputs = read(c, info);
  if (!inputs) return undefined;
  // a row has the value of each input decision, not the facts that make it
  if (info.inputs.some((i) => i.fromDecision && inputs[i.name] === undefined)) return undefined;
  const cells: (Cell | undefined)[] = [];
  for (const col of columns) {
    const at = atPath(inputs, info, col.path);
    // a field of a structure that is null: a row cannot say that the structure is null
    const cell = at.underNull ? false : cellOf(at.value, at.schema, col.separator);
    if (cell === false) return undefined;
    cells.push(cell);
  }
  // the row must give the inputs of the case back exactly (an empty structure, for example, has no cells)
  const back: Record<string, unknown> = {};
  columns.forEach((col, i) => {
    const cell = cells[i];
    const target = resolvePath(col.path, info);
    if (!cell || !target) return;
    const value = cell.kind === 's' ? cellValue(cell.value, target.schema, col.separator ?? ';') : cell.value;
    if (value === undefined) return;
    if (!target.fields.length) { back[target.input] = value; return; }
    let node = (back[target.input] ??= {}) as Record<string, unknown>;
    for (const f of target.fields.slice(0, -1)) node = (node[f] ??= {}) as Record<string, unknown>;
    node[target.fields[target.fields.length - 1]] = value;
  });
  const given = Object.fromEntries(Object.entries(inputs).filter(([k]) => names.has(k)));
  return canonical(back) === canonical(given) ? cells : undefined;
}

/** The sheet of one decision: a column for each input or field, and the test cases that a row can hold exactly. */
function caseSheet(info: DecisionInfo, cases: TestCaseLike[], name: string, read: CaseInputs): CaseSheet {
  const columns = columnsOf(info);
  const names = new Set(info.inputs.map((i) => i.name));
  const rows: CaseSheet['rows'] = [];
  for (const c of cases) {
    if (rows.length >= EXAMPLE_ROWS) break;
    const inputs = read(c, info);
    if (!inputs || !Object.keys(inputs).some((k) => names.has(k))) continue;
    const cells = inputCells(c, info, columns, read);
    if (cells?.some((x) => x !== undefined)) rows.push({ name: c.name, cells });
  }
  return { name, decision: info.name, info, columns, rows };
}

/**
 * The cell of an expected result, so that runtime.py reads the same value back: a list or a structure as JSON text
 * (as the results in Excel are written). False when a cell cannot hold the value exactly.
 */
function expectedCell(value: unknown, schema: Schema | undefined): Cell | undefined | false {
  const kind = kindOf(schema);
  if (value === undefined) return undefined;
  if (value === null) return { kind: 's', value: '#null' };
  let cell: Cell | false;
  if (typeof value === 'number') {
    // Excel keeps 15 digits of a number
    const digits = String(Math.abs(value)).replace(/e.*$/i, '').replace('.', '').replace(/^0+/, '').length;
    cell = Number.isFinite(value) && digits <= 15 && kind !== 'string' ? { kind: 'n', value } : false;
  } else if (typeof value === 'boolean') cell = kind === undefined || kind === 'boolean' ? { kind: 'b', value } : false;
  else if (typeof value === 'string') cell = (kind === undefined || kind === 'string') && plainText(value) && !/^[[{]/.test(value) ? { kind: 's', value } : false;
  else if (Array.isArray(value) || isMap(value)) cell = kind === undefined || kind === (Array.isArray(value) ? 'array' : 'object') ? { kind: 's', value: JSON.stringify(value) } : false;
  else cell = false;
  if (!cell || cell.kind !== 's') return cell;
  return canonical(cellValue(cell.value, (schema ?? {}) as JsonSchema, ';')) === canonical(value) ? cell : false;
}

interface TestSection {
  decision: string;
  info: DecisionInfo;
  columns: Columns;
  /** The results with an expected value in a row. */
  expected: string[];
  rows: { name: string; cells: (Cell | undefined)[]; expected: (Cell | undefined)[] }[];
}

/**
 * The test cases of one decision: each case with an expected value of one of its results. `owner` gives the decision
 * that tests an expected value: for an offered decision, the first offered decision with a result of that name, as
 * `dmn test` does (since 1.24), so a result that two offered decisions have is tested with the first one only.
 */
function testSection(info: DecisionInfo, cases: TestCaseLike[], room: number, used: Set<TestCaseLike>, read: CaseInputs, owner: (key: string) => string): TestSection {
  const columns = columnsOf(info);
  const results = info.results.map((r) => r.name).filter((r) => owner(r) === info.name);
  const rows: TestSection['rows'] = [];
  const kept: TestCaseLike[] = [];
  for (const c of cases) {
    if (rows.length >= room) break;
    const keys = Object.keys(c.expect ?? {}).filter((k) => results.includes(k));
    if (!keys.length) continue;
    const cells = inputCells(c, info, columns, read);
    if (!cells) continue;
    const expected = info.results.map((r) => (results.includes(r.name) ? expectedCell(c.expect[r.name], r.schema as Schema) : undefined));
    if (expected.some((e) => e === false)) continue;
    rows.push({ name: c.name, cells, expected: expected as (Cell | undefined)[] });
    kept.push(c);
  }
  // only the results that a row expects get a column
  const names = info.results.map((r) => r.name);
  const expectedNames = names.filter((_, i) => rows.some((r) => r.expected[i] !== undefined));
  for (const r of rows) r.expected = names.map((_, i) => i).filter((i) => expectedNames.includes(names[i])).map((i) => r.expected[i]);
  for (const c of kept) used.add(c);
  return { decision: info.name, info, columns, expected: expectedNames, rows };
}

/** A name of a sheet: at most 31 characters, none of : \ / ? * [ ], and not the name of another sheet. */
function sheetNames(decisions: string[]): string[] {
  if (decisions.length === 1) return ['Cases'];
  const used = new Set(['python', 'about', 'test cases', 'test cases inside', 'lists']);
  return decisions.map((d) => {
    const base = d.replace(/[:\\/?*[\]]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Cases';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Help and checks of the input cells (since 1.25): a drop-down list for allowed values and for true or false, a check
// of a number, and a note that says what to type when a cell is selected. A value that is not allowed gives a warning
// only: a user can keep it (#null, a number as text, a value that the model refuses with a message).

/** What a column of inputs takes. */
interface InputRule {
  /** What to type: the note of the cell, and a line of the sheet "About". */
  help: string;
  /** The values of a drop-down list. */
  list?: (string | number | boolean)[];
  /** A check by a formula; `{cell}` is the first cell of the range. */
  check?: string;
  /** The text of the warning when the value is not in the list or the check is false. */
  warning?: string;
}

/** A drop-down list has at most so many values; a longer list is in the note only. */
const LIST_MAX = 500;
const KEEP = 'Choose Yes to keep it (#null is null), or No to type it again.';
const numberText = (n: number) => String(n);
const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The range of a number: "from 0 to 150", "more than 0", and the tests of a formula. A type with a range and a bound
 * of its own (a base type [0..100], then > 0) has both kinds of bound: the stricter one counts on each side.
 */
function rangeOf(schema: Schema): { text: string; tests: string[] } {
  const n = (k: string) => (typeof schema[k] === 'number' && Number.isFinite(schema[k]) ? (schema[k] as number) : undefined);
  const [min, xmin, max, xmax] = [n('minimum'), n('exclusiveMinimum'), n('maximum'), n('exclusiveMaximum')];
  const low = xmin !== undefined && (min === undefined || xmin >= min) ? { at: xmin, open: true } : min !== undefined ? { at: min, open: false } : undefined;
  const high = xmax !== undefined && (max === undefined || xmax <= max) ? { at: xmax, open: true } : max !== undefined ? { at: max, open: false } : undefined;
  const tests = [...(low ? [`{cell}${low.open ? '>' : '>='}${numberText(low.at)}`] : []), ...(high ? [`{cell}${high.open ? '<' : '<='}${numberText(high.at)}`] : [])];
  if (low && high && !low.open && !high.open) return { text: `from ${numberText(low.at)} to ${numberText(high.at)}`, tests };
  const parts = [...(low ? [`${low.open ? 'more than' : 'at least'} ${numberText(low.at)}`] : []), ...(high ? [`${high.open ? 'less than' : 'at most'} ${numberText(high.at)}`] : [])];
  return { text: parts.join(' and '), tests };
}

/**
 * A text that Excel keeps as text when it is typed or chosen: it has a letter, and it is not a formula, TRUE or FALSE,
 * JSON or #null. (A text such as 12 or 1/2 becomes a number or a date.)
 */
const typedAsText = (v: string) => plainText(v) && /\p{L}/u.test(v) && !/^[=+\-@[{#]/.test(v) && !/^(true|false)$/i.test(v);

/** The values of a drop-down list: allowed values that a cell gives back as they are (texts and finite numbers). */
function listOf(schema: Schema | undefined): (string | number)[] | undefined {
  const e = schema?.enum;
  if (!Array.isArray(e) || !e.length || e.length > LIST_MAX) return undefined;
  return e.every((v) => (typeof v === 'string' ? typedAsText(v) : typeof v === 'number' && Number.isFinite(v))) ? (e as (string | number)[]) : undefined;
}

/** The JSON text of a structure with its field names: [{"plate": …, "value": …}], or {"name": "value"} with no fields. */
function shapeOf(schema: Schema | undefined, list = true): string {
  const props = isMap(schema?.properties) ? Object.keys(schema!.properties as Schema) : [];
  const one = props.length ? `{${props.map((p) => `${JSON.stringify(p)}: …`).join(', ')}}` : '{"name": "value"}';
  return list ? `[${one}, …]` : one;
}

/** What a column of inputs takes, by the schema of its input or field, and the description from the model. */
function inputRule(schema: Schema | undefined, description: string | undefined): InputRule {
  const s = schema ?? {};
  const kind = kindOf(s);
  const list = kind === 'array' ? undefined : listOf(s);
  const allowed = Array.isArray(s.enum) && s.enum.length ? (s.enum as unknown[]) : undefined;
  const form = textForm(s);
  let rule: InputRule;
  if (list) rule = { help: `Choose a value from the list: ${list.map(String).join(', ')}.`, list, warning: `The value is not in the list. ${KEEP}` };
  else if (allowed && kind !== 'array') rule = { help: `One of: ${allowed.map((v) => JSON.stringify(v)).join(', ')}.` };
  else if (kind === 'boolean') rule = { help: 'Choose TRUE or FALSE from the list.', list: [true, false], warning: `The value is not TRUE or FALSE. ${KEEP}` };
  else if (kind === 'number' || kind === 'integer') {
    const range = rangeOf(s);
    rule = {
      help: `A number${range.text ? ` ${range.text}` : ''}.`,
      check: range.tests.length ? `AND(ISNUMBER({cell}),${range.tests.join(',')})` : 'ISNUMBER({cell})',
      warning: `The value is not a number${range.text ? ` ${range.text}` : ''}. ${KEEP}`,
    };
  } else if (form === 'date') rule = { help: 'A date, such as 2026-12-11.' };
  else if (form === 'date and time') rule = { help: 'A date and time as text, such as 2026-12-11T09:30:00, or with a time zone: 2026-12-11T09:30:00+01:00.' };
  else if (form === 'time') rule = { help: 'A time as text, such as 09:30:00, or with a time zone: 09:30:00Z.' };
  else if (form === 'days and time duration') rule = { help: 'A duration as text, such as P2DT3H (2 days and 3 hours) or PT30M (30 minutes).' };
  else if (form === 'years and months duration') rule = { help: 'A duration as text, such as P1Y6M (1 year and 6 months).' };
  else if (kind === 'array') {
    const items = isMap(s.items) ? (s.items as Schema) : undefined;
    const values = Array.isArray(items?.enum) && items.enum.length ? (items.enum as unknown[]) : undefined;
    const itemKind = kindOf(items);
    rule = {
      help:
        itemKind === 'object'
          ? `A list of structures as JSON text: ${shapeOf(items)}.`
          : itemKind === 'array'
            ? 'A list of lists as JSON text, such as [[1, 2], [3]].'
            : `A list: the values with ; between them${values ? `, from: ${values.map(String).join(', ')}` : ', such as a;b;c'}. Or JSON text.`,
    };
  } else if (kind === 'object') rule = { help: `A structure as JSON text: ${shapeOf(s, false)}.` };
  else if (kind === 'string') rule = { help: 'Text.' };
  else rule = { help: 'Any value: a number, text, TRUE or FALSE, or JSON text.' };
  const more = description ? words(description) : '';
  return more ? { ...rule, help: `${rule.help} ${more}` } : rule;
}

/** The rule of each column of a decision: the description of an input from the model, else of its type or field. */
function rulesOf(info: DecisionInfo, columns: Columns): InputRule[] {
  return columns.map((c) => {
    const target = resolvePath(c.path, info);
    const input = info.inputs.find((i) => i.name === target?.input);
    const own = target && !target.fields.length ? input?.description : undefined;
    const schema = target?.schema as Schema | undefined;
    return inputRule(schema, own ?? (typeof schema?.description === 'string' ? schema.description : undefined));
  });
}

/** The lists of the drop-downs, on the hidden sheet "Lists": a column for each list, with a name for its range. */
class DropDownLists {
  readonly columns: { head: string; values: (string | number | boolean)[] }[] = [];
  private readonly byValues = new Map<string, number>();
  /** The name of the range of a list (the same list has one column). */
  name(values: (string | number | boolean)[], head: string): string {
    const key = JSON.stringify(values);
    let i = this.byValues.get(key);
    if (i === undefined) {
      i = this.columns.length;
      this.columns.push({ head, values });
      this.byValues.set(key, i);
    }
    return `DMN_list_${i + 1}`;
  }
}

/** A text cut to a length of Excel (a note has at most 255 characters, its title 32). */
const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\ud800-\udbff]$/, '')}…`);

/** The checks and notes of the input cells of a column. */
interface Validation {
  range: string;
  title: string;
  rule: InputRule;
}

function validationXml(v: Validation, lists: DropDownLists): string {
  const first = v.range.split(':')[0];
  const { rule } = v;
  const formula = rule.list ? lists.name(rule.list, v.title) : rule.check?.replace(/\{cell\}/g, first);
  const type = rule.list ? 'list' : rule.check ? 'custom' : undefined;
  const warn = type && rule.warning ? ` showErrorMessage="1" errorTitle="${xml(clip(rule.list ? 'Not in the list' : 'Not allowed', 32))}" error="${xml(clip(rule.warning, 225))}"` : '';
  return `<dataValidation${type ? ` type="${type}" errorStyle="warning"` : ''} allowBlank="1" showInputMessage="1"${warn} promptTitle="${xml(clip(v.title, 32))}" prompt="${xml(clip(rule.help, 255))}" sqref="${v.range}">${formula ? `<formula1>${xml(formula)}</formula1>` : ''}</dataValidation>`;
}

/** A sheet name in a formula: in quotes, a quote doubled. */
const sheetRef = (name: string) => `'${name.replace(/'/g, "''")}'`;

// ---------------------------------------------------------------------------------------------------------------
// The parts of the workbook

interface SheetPart {
  name: string;
  xml: string;
  hidden?: boolean;
  /** The rows that each printed page repeats at the top, such as `$1:$1`. */
  printRows?: string;
  /** The columns that each printed page repeats at the left, such as `$A:$A` (since 1.26.1). */
  printColumns?: string;
}

/** The cell styles of styles.xml (the index in cellXfs). */
const BOLD = 1;
/** The program: a code font. */
const CODE = 2;
/** A header: white bold text on dark blue, with a border. */
const HEAD = 3;
/** A cell to type an input into: light blue, with a border. */
const INPUT = 4;
/** A cell of a result, with a border, at the top. */
const CELL = 5;
/** The reason (Why): wrapped text, with a border. */
const WRAP = 6;
/** The title of a sheet. */
const TITLE = 7;
/** A note under a title: small grey text. */
const NOTE = 8;
/** An expected result: light grey, with a border. */
const EXPECT = 9;
/** A group of columns over the header: white bold text on blue. */
const GROUP = 10;
const INPUT_HEAD = 11;
const RESULT_HEAD = 12;
const RESULT = 13;
const STATUS = 14;
const LINK = 15;
const NAV = 16;
const KEY = 17;
const EXPECT_HEAD = 18;
const SUMMARY = 19;
const DETAIL = 20;
const LONG_INPUT = 21;
/** The differential styles of conditional formats (dxfs): green, red, amber. */
const GOOD = 0;
const BAD = 1;
const WAIT = 2;

interface ConditionalFormat {
  range: string;
  rules: { text: string; style: number }[];
}

const link = (ref: string, sheet: string, target: string, tip: string) =>
  `<hyperlink ref="${ref}" location="${xml(sheetRef(sheet))}!${target}" tooltip="${xml(tip)}"/>`;

/** A text in a formula of Excel: in quotes, with at most 255 characters in each part, the parts joined with &. */
export function formulaText(text: string): string {
  const parts: string[] = [];
  let at = 0;
  do {
    let end = Math.min(text.length, at + 250);
    // do not cut a character in two (a surrogate pair)
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    parts.push(`"${text.slice(at, end).replace(/"/g, '""')}"`);
    at = end;
  } while (at < text.length);
  return parts.join('&');
}

/**
 * The name of a row that goes to a cell of the same row when a user selects it. A link of the sheet (`<hyperlink>`)
 * keeps its target when the rows move, so after a sort it went to another row. The formula HYPERLINK has a relative
 * reference, and Excel moves it with the row when a user sorts, inserts or deletes rows.
 */
function rowLink(ref: string, name: string, target: string): string {
  const formula = `HYPERLINK("#"&ADDRESS(ROW(${target}),COLUMN(${target})),${formulaText(name)})`;
  return `<c r="${ref}" s="${LINK}" t="str"><f>${xml(formula)}</f><v>${xml(name)}</v></c>`;
}

function sheetXml(
  rows: string[],
  options: {
    widths?: number[];
    styles?: Record<number, number>;
    freeze?: { rows: number; columns?: number };
    selected?: boolean;
    protect?: boolean;
    filter?: string;
    merges?: string[];
    links?: string[];
    formats?: ConditionalFormat[];
    /** The checks and notes of input cells (`validationXml`). */
    validations?: string[];
    /** Print across the page (landscape), as wide as the page, with the name of the sheet and the page number at the foot of each page. */
    print?: boolean;
    portrait?: boolean;
  },
): string {
  const f = options.freeze;
  const cols = f?.columns ?? 0;
  const pane = f ? `<pane${cols ? ` xSplit="${cols}"` : ''}${f.rows ? ` ySplit="${f.rows}"` : ''} topLeftCell="${columnName(cols)}${f.rows + 1}" activePane="${cols ? (f.rows ? 'bottomRight' : 'topRight') : 'bottomLeft'}" state="frozen"/>` : '';
  const view = `<sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="90"${options.selected ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews>`;
  const widths = options.widths?.length ? `<cols>${options.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}"${options.styles?.[i] ? ` style="${options.styles[i]}"` : ''} customWidth="1"/>`).join('')}</cols>` : '';
  let priority = 0;
  const formats = (options.formats ?? []).map((c) => `<conditionalFormatting sqref="${c.range}">${c.rules.map((r) => `<cfRule type="cellIs" dxfId="${r.style}" priority="${++priority}" operator="equal"><formula>${xml(JSON.stringify(r.text))}</formula></cfRule>`).join('')}</conditionalFormatting>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${MAIN}" xmlns:r="${REL}">${options.print ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}${view}<sheetFormatPr defaultRowHeight="15"/>${widths}<sheetData>${rows.join('')}</sheetData>${options.protect ? '<sheetProtection sheet="1" objects="1" scenarios="1"/>' : ''}${options.filter ? `<autoFilter ref="${options.filter}"/>` : ''}${options.merges?.length ? `<mergeCells count="${options.merges.length}">${options.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${formats}${options.validations?.length ? `<dataValidations count="${options.validations.length}">${options.validations.join('')}</dataValidations>` : ''}${options.links?.length ? `<hyperlinks>${options.links.join('')}</hyperlinks>` : ''}${options.print ? printXml(options.widths ?? []) : options.portrait ? '<pageMargins left="0.35" right="0.35" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' : ''}</worksheet>`;
}

/**
 * The width that a landscape page has for the columns, in pixels at full size: A4 (11.69 inches) less the margins
 * of 0.5 inches, at 96 pixels an inch.
 */
const PAGE_PIXELS = Math.floor((11.69 - 1) * 96);
/**
 * The smallest size of a printed sheet: three quarters, so that the text (11 points) is at least about 8 points. A
 * sheet that is wider takes more pages across (since 1.26.3; before, a wide sheet printed at about 5 points).
 */
const PRINT_SCALE = 0.75;

/** The width of a column in pixels, as Excel shows a width in characters of the default font. */
const columnPixels = (width: number) => Math.floor(width * 7 + 5);

/**
 * The number of pages across that a sheet takes at the size `PRINT_SCALE`: the columns go on a page in order until
 * the next one does not fit, and each page repeats the first column. Excel then makes the sheet as large as that
 * number of pages lets it be (never larger than full size).
 */
function pagesAcross(widths: number[]): number {
  if (!widths.length) return 1;
  const room = PAGE_PIXELS / PRINT_SCALE;
  const first = columnPixels(widths[0]);
  let pages = 1;
  let used = first;
  for (const w of widths.slice(1)) {
    const px = columnPixels(w);
    if (used + px > room && used > first) {
      pages++;
      used = first;
    }
    used += px;
  }
  return pages;
}

/**
 * Print setup (since 1.25; as wide as the page since 1.26.1): across the page (landscape), made smaller to fit the
 * width of the pages across (`pagesAcross`, so the text is at least about 8 points), as many pages down as it takes,
 * the sheet name and the page number at the foot. Each page repeats the header row and the first column (the name of
 * the case), so a page that holds only the results of a wide sheet still names its cases.
 */
function printXml(widths: number[]): string {
  return `<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="${pagesAcross(widths)}" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;A&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter>`;
}

const row = (r: number, cells: string[], height?: number) => `<row r="${r}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`;
/**
 * The height of a row of a case: three lines of the reason. A fixed height, as Excel makes a row with wrapped text as
 * high as all its text when it saves the workbook (up to 409 points).
 */
const CASE_ROW = 45;
/** The width of a column: at least the longest word of its header (bold, a little wider), so that no word breaks. */
const fit = (header: string, base: number) => Math.max(base, Math.min(48, Math.ceil(Math.max(...header.split(/\s+/).map((w) => w.length)) * 1.15) + 2));
/** The width for the values of a column: the longest text in three lines (a row is 45 points high), at most 48. */
const fitValues = (cells: (Cell | undefined)[], base: number) =>
  Math.max(base, Math.min(48, Math.ceil(Math.max(0, ...cells.map((c) => (c ? String(c.value).length : 0))) / 3) + 2));

// Allow space for word breaks. Excel cannot fit the height of merged text.
function textHeight(text: string, width: number, minimum = 30): number {
  const capacity = Math.max(1, Math.floor((width - 4) * 0.88));
  let lines = 0;
  for (const paragraph of text.split('\n')) {
    let used = 0;
    lines++;
    for (const word of paragraph.split(/\s+/)) {
      if (used && used + word.length + 1 > capacity) {
        lines++;
        used = 0;
      }
      used += word.length + (used ? 1 : 0);
      while (used > capacity) {
        lines++;
        used -= capacity;
      }
    }
  }
  return Math.min(405, Math.max(minimum, lines * 16 + 10));
}

const LOADER = (name: string) =>
  [
    'def _dmn_line(r):',
    '    v = r[0] if isinstance(r, (list, tuple)) else r',
    "    blank = v is None or (isinstance(v, float) and v != v) or type(v).__name__ in ('NAType', 'NaTType')",
    "    return '' if blank else str(v)",
    '_dmn = xl(%P2%)',
    "_dmn = _dmn.values.tolist() if hasattr(_dmn, 'values') else (_dmn if isinstance(_dmn, list) else [_dmn])",
    "exec('\\n'.join(_dmn_line(r) for r in _dmn), globals())",
    'del _dmn, _dmn_line',
    `${pyString(`${name} `)} + PACKAGE["version"] + ": ready"`,
  ].join('\n');

const font = (inner: string) => `<font>${inner}<name val="Calibri"/><family val="2"/></font>`;
const solid = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
const LINE = '<left/><right style="thin"><color rgb="FFFFFFFF"/></right><top/><bottom style="thin"><color rgb="FFD7E2EA"/></bottom><diagonal/>';
const xf = (fontId: number, fillId: number, borderId: number, alignment = '') =>
  `<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${alignment ? ` applyAlignment="1"><alignment ${alignment}/></xf>` : '/>'}`;
const dxf = (text: string, fill: string) => `<dxf><font><color rgb="${text}"/></font><fill><patternFill><bgColor rgb="${fill}"/></patternFill></fill></dxf>`;
const topAligned = 'vertical="top" wrapText="1"';
const middle = 'vertical="center" wrapText="1"';
const inset = `horizontal="left" indent="1" ${middle}`;
const CELL_XFS = [
  xf(0, 0, 0),
  xf(3, 5, 0, inset), // BOLD
  xf(2, 0, 0), // CODE
  xf(3, 2, 1, middle), // HEAD
  xf(6, 3, 1, middle), // INPUT
  xf(0, 0, 1, topAligned), // CELL
  xf(5, 0, 1, topAligned), // WRAP
  xf(4, 2, 0, inset), // TITLE
  xf(5, 4, 0, inset), // NOTE
  xf(0, 4, 1, topAligned), // EXPECT
  xf(3, 5, 1, inset), // GROUP
  xf(3, 6, 1, middle), // INPUT_HEAD
  xf(3, 7, 1, middle), // RESULT_HEAD
  xf(7, 8, 1, topAligned), // RESULT
  xf(1, 4, 1, 'horizontal="center" vertical="center" wrapText="1"'), // STATUS
  xf(8, 9, 1, inset), // LINK
  xf(9, 2, 0, inset), // NAV
  xf(1, 4, 1, inset), // KEY
  xf(3, 10, 1, middle), // EXPECT_HEAD
  xf(7, 8, 0, inset), // SUMMARY
  xf(0, 0, 1, inset), // DETAIL
  xf(6, 3, 1, topAligned), // LONG_INPUT
];
const ink = (colour: string, face = '', size = 11) => font(`${face}<sz val="${size}"/><color rgb="FF${colour}"/>`);
const fonts = [
  ink('21364A'), ink('19344C', '<b/>'),
  '<font><sz val="10"/><color rgb="FF334F65"/><name val="Consolas"/><family val="3"/></font>',
  ink('FFFFFF', '<b/>'), ink('FFFFFF', '<b/>', 18), ink('42596D'), ink('114F91'),
  ink('075E56', '<b/>'), ink('12558D', '<u/>'), ink('AEF2E0', '<b/><u/>'),
];
const colours = ['142D45', 'E3F1FF', 'EFF3F7', '294962', '205C9B', '096C63', 'E1F5EF', 'F5F9FC', '526679'];
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${MAIN}"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${colours.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${colours.map((c) => solid('FF' + c)).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${LINE}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${CELL_XFS.length}">${CELL_XFS.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="3">${dxf('FF075847', 'FFB6E9D7')}${dxf('FF93223D', 'FFFFD9DF')}${dxf('FF804408', 'FFFFE8B4')}</dxfs></styleSheet>`;

const METADATA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<metadata xmlns="${MAIN}" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>`;

/** The environment of Python in Excel as Excel writes it: the imports of each workbook. */
const ENVIRONMENT = [
  'import numpy as np',
  'import pandas as pd',
  'import matplotlib.pyplot as plt',
  'import seaborn as sns',
  'import statsmodels as sm',
  'import excel',
  'import warnings',
  '',
  "warnings.simplefilter('ignore')",
  '',
  'excel.set_xl_scalar_conversion(excel.convert_to_scalar)',
  'excel.set_xl_array_conversion(excel.convert_to_dataframe)',
  '',
].join('\n');

function pythonXml(scripts: string[]): string {
  const code = (text: string) => `<code xml:space="preserve">${xml(text)}</code>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<python xmlns="http://schemas.microsoft.com/office/spreadsheetml/2023/python"><environmentDefinition id="{882DD1B0-6546-4DFA-8A08-902A380B44EA}"><initialization>${code(ENVIRONMENT)}</initialization></environmentDefinition><pythonScripts>${scripts.map((s) => `<pythonScript>${code(s)}</pythonScript>`).join('')}</pythonScripts></python>`;
}

function workbookFiles(sheets: SheetPart[], scripts: string[], active: number, lists: DropDownLists): { name: string; data: string }[] {
  const first = sheets.findIndex((s) => !s.hidden);
  // the names of the ranges of the drop-down lists (hidden in the list of names), and the rows that a page repeats
  const named = [
    ...lists.columns.map((c, i) => `<definedName name="DMN_list_${i + 1}" hidden="1">${sheetRef('Lists')}!$${columnName(i)}$2:$${columnName(i)}$${c.values.length + 1}</definedName>`),
    ...sheets.flatMap((s, i) => {
      const titles = [s.printColumns, s.printRows].filter((t) => t).map((t) => `${sheetRef(s.name)}!${t}`);
      return titles.length ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(titles.join(','))}</definedName>`] : [];
    }),
  ];
  const definedNames = named.length ? `<definedNames>${named.join('')}</definedNames>` : '';
  const sheetFile = (i: number) => `worksheets/sheet${i + 1}.xml`;
  const n = sheets.length;
  return [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/${sheetFile(i)}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/metadata.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml"/><Override PartName="/xl/python.xml" ContentType="application/vnd.ms-excel.python+xml"/></Types>`,
    },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView${first > 0 ? ` firstSheet="${first}"` : ''} activeTab="${active}"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="${sheetFile(i)}"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="${REL}/sheetMetadata" Target="metadata.xml"/><Relationship Id="rId${n + 3}" Type="http://schemas.microsoft.com/office/2023/09/relationships/Python" Target="python.xml"/></Relationships>`,
    },
    ...sheets.map((s, i) => ({ name: `xl/${sheetFile(i)}`, data: s.xml })),
    { name: 'xl/styles.xml', data: STYLES },
    { name: 'xl/metadata.xml', data: METADATA },
    { name: 'xl/python.xml', data: pythonXml(scripts) },
  ];
}

const str = (value: string): Cell => ({ kind: 's', value });

// ---------------------------------------------------------------------------------------------------------------
// The build

/** Builds the workbook. It does not throw for a problem in the model or the tests: read `ok` and `problems`. */
export async function buildExcelWorkbook(input: ExcelWorkbookInput): Promise<ExcelWorkbookResult> {
  const fail = (message: string, path = ''): ExcelWorkbookResult => ({ ok: false, problems: [{ severity: 'error', path, message }] });
  if (!input.dmnPath) return fail('Give the DMN file.');
  const dmnPath = resolve(input.dmnPath);
  if (input.name !== undefined && (!PYTHON_NAME.test(input.name) || input.name.length > 64)) return fail(`The name "${input.name}" is not valid: use small letters (a to z), digits and _, not a digit first, at most 64 characters, for example "price_check".`, 'name');
  const stem = basename(dmnPath).replace(/\.(dmn|xml)$/i, '');
  const noOut = emptyOut(input.outFile, 'outFile');
  if (noOut) return { ok: false, problems: [noOut] };
  let outFile = resolve(input.outFile ?? resolve(dirname(dmnPath), `${stem}.xlsx`));
  if (existsSync(outFile) && statSync(outFile).isDirectory()) outFile = resolve(outFile, `${stem}.xlsx`);
  if (!/\.xlsx$/i.test(outFile)) return fail(`The workbook "${outFile}" must have the extension .xlsx.`, 'out');

  const ready = prepareTranslated(input);
  if (!ready.build) return { ok: false, ...ready.failed! };
  const build = ready.build;
  const { decider, prepared, identity } = build;
  // the name of the program: given, else the name of the Python module in the service file, else from the file name
  const ofFile = build.serviceFile?.targets?.python?.name;
  const name = input.name ?? ofFile ?? moduleNameFor(dmnPath);
  if (!PYTHON_NAME.test(name) || name.length > 64) return fail(`${build.servicePath}: "targets.python.name": The name "${name}" is not valid: use small letters (a to z), digits and _, not a digit first, at most 64 characters, for example "price_check".`, 'service.yaml/targets.python.name');
  const version = (input.version ?? build.serviceFile?.version ?? '1.0.0').trim();
  if (!VERSION.test(version)) return fail(`The version "${version}" is not a semantic version such as 1.0.0 (three numbers with no leading zero).`, 'version');

  let runtimePy: string;
  try { runtimePy = input.runtimePy ?? loadPythonRuntime(); } catch (e) { return fail((e as Error).message); }
  const decisions = decider.decisions.map((d) => d.name);
  const header = [
    `${name} ${version}: the ${decisions.length === 1 ? 'decision' : 'decisions'} ${decisions.map((d) => `"${d}"`).join(', ')} of the DMN model "${decider.model.name}", for Python in Excel.`,
    `Written by @trohde/dmn ${WIZARD_VERSION}. Do not change this sheet: build the workbook again.`,
    '',
  ];
  const text = pythonModuleText(build.data, { name, version, identity, runtimePy, commandLine: false, header });
  // the check runs the program of the workbook, with the command line that the check needs
  const check = checkTranslated(build, `${text}\nif __name__ == '__main__':\n    raise SystemExit(main())\n`);
  if (check.problem) return { ok: false, problems: [...build.problems, check.problem] };

  const scripts: string[] = [];
  const sheets: SheetPart[] = [];

  // the sheet "Python": the loader, then the program
  const lines = text.replace(/\n$/, '').split('\n');
  scripts.push(LOADER(name));
  const pyRows = [row(1, [pyCell('A1', 0, [`A2:A${lines.length + 1}`], SUMMARY), cellXml('B1', str('The program of the decisions (protected, with no password): do not change it. Build the workbook again when the model changes.'), NOTE)], 54)];
  lines.forEach((l, i) => pyRows.push(row(i + 2, l ? [cellXml(`A${i + 2}`, str(l), CODE)] : [])));
  // protected (with no password): a line typed by mistake must not change the program
  // hidden, as the users of the workbook need the cases, not the code (Unhide shows it)
  sheets.push({ name: 'Python', xml: sheetXml(pyRows, { widths: [120, 56], freeze: { rows: 1 }, styles: { 0: CODE }, protect: true }), hidden: true });

  // a sheet of cases for each decision
  const names = sheetNames(decisions);
  const read = caseInputsOf(build);
  const caseSheets = decider.decisions.map((info, i) => caseSheet(info, prepared.cases, names[i], read));
  const lists = new DropDownLists();
  const statusFormats = (range: string): ConditionalFormat => ({ range, rules: [{ text: 'decided', style: GOOD }, { text: 'needs input', style: WAIT }, { text: 'error', style: BAD }] });
  for (const sheet of caseSheets) {
    const n = sheet.columns.length;
    // a decision with no inputs reads the column Case (no input), so that its =PY cell does not read itself
    const first = n ? 1 : 0;
    const last = n ? n : 0;
    const results = sheet.info.results.map((r) => r.name);
    const statusCol = n + 1;
    const whyCol = statusCol + results.length + 2;
    const links = [link('A1', 'About', 'A1', 'Open the guide and sheet index')];
    const head = [cellXml('A1', str('Case    /    Open guide ↗'), NAV), ...sheet.columns.map((c, i) => cellXml(`${columnName(first + i)}1`, str(c.path), INPUT_HEAD)), ...['Status', ...results, 'Message', 'Why'].map((t, i) => cellXml(`${columnName(statusCol + i)}1`, str(t), i <= results.length ? RESULT_HEAD : HEAD))];
    const rows: string[] = [];
    const call = decisions.length === 1 ? 'assess(xl(%P2%), xl(%P3%))' : `assess(xl(%P2%), xl(%P3%), ${pyString(sheet.decision)})`;
    // a decision with no inputs has one result: one row
    const all = n ? [...sheet.rows, ...Array.from({ length: EMPTY_ROWS }, () => undefined)] : [undefined];
    all.forEach((r, k) => {
      const at = k + 2;
      // the name of a case goes to its result (Status)
      const cells: string[] = [r ? rowLink(`A${at}`, r.name, `${columnName(statusCol)}${at}`) : `<c r="A${at}" s="${CELL}"/>`];
      // the cells of the inputs are blue, also when empty: there a user types a case
      sheet.columns.forEach((_, i) => {
        const ref = `${columnName(first + i)}${at}`;
        const c = r?.cells[i];
        cells.push(c ? cellXml(ref, c, String(c.value).length > 45 ? LONG_INPUT : INPUT) : `<c r="${ref}" s="${INPUT}"/>`);
      });
      const range = (rr: string) => `${columnName(first)}${rr}:${columnName(last)}${rr}`;
      cells.push(pyCell(`${columnName(statusCol)}${at}`, scripts.length, [`$${columnName(first)}$1:$${columnName(last)}$1`, range(String(at))], STATUS));
      // the cells that the =PY cell fills: a border, and the reason wraps
      for (let col = statusCol + 1; col <= whyCol; col++) cells.push(`<c r="${columnName(col)}${at}" s="${col === whyCol ? WRAP : col === whyCol - 1 ? CELL : RESULT}"/>`);
      scripts.push(call);
      rows.push(row(at, cells, CASE_ROW));
    });
    const widths = [36, ...sheet.columns.map((c, i) => fitValues(sheet.rows.map((r) => r.cells[i]), fit(c.path, 16))), 13, ...results.map((r) => fit(r, 24)), 32, 80];
    const labels = ['Case', ...sheet.columns.map((c) => c.path), 'Status', ...results, 'Message', 'Why'];
    rows.unshift(row(1, head, Math.max(...labels.map((t, i) => textHeight(t, widths[i], 42)))));
    const lastRow = all.length + 1;
    // a drop-down list, a check and a note for the input cells of each column
    const rules = rulesOf(sheet.info, sheet.columns);
    const validations = sheet.columns.map((c, i) => validationXml({ range: `${columnName(first + i)}2:${columnName(first + i)}${lastRow}`, title: c.path, rule: rules[i] }, lists));
    sheets.push({
      name: sheet.name,
      xml: sheetXml(rows, { widths, links, freeze: { rows: 1, columns: 1 }, selected: sheet === caseSheets[0], formats: [statusFormats(`${columnName(statusCol)}2:${columnName(statusCol)}${lastRow}`)], validations, print: true }),
      printRows: '$1:$1',
      printColumns: '$A:$A',
    });
  }

  // the sheet "Test cases": each test case, its expected results and the results in Excel, with pass or fail
  const used = new Set<TestCaseLike>();
  const sections: TestSection[] = [];
  const room = () => TEST_ROWS - sections.reduce((t, x) => t + x.rows.length, 0);
  const owner = (key: string) => decider.decisions.find((d) => d.results.some((r) => r.name === key))?.name ?? key;
  for (const info of decider.decisions) {
    const section = testSection(info, prepared.cases, room(), used, read, owner);
    if (section.rows.length) sections.push(section);
  }
  const offered = sections.length;
  // a test case that expects only decisions inside a service: a part of such a decision (the program makes it too)
  for (const other of decider.otherDecisions) {
    const info = decider.info(other);
    const section = info ? testSection(info, prepared.cases.filter((c) => !used.has(c)), room(), used, read, () => other) : undefined;
    if (section?.rows.length) sections.push(section);
  }
  const withExpect = prepared.cases.filter((c) => Object.keys(c.expect ?? {}).length).length;
  const left = withExpect - used.size;

  /** A sheet of test cases: a part for each decision, with the results in Excel in the same columns in each part. */
  const testSheet = (sheetName: string, parts: TestSection[], note: string): SheetPart => {
    const rows: string[] = [];
    const merges: string[] = [];
    const formats: ConditionalFormat[] = [];
    const links = [link('A1', 'About', 'A1', 'Open the guide and sheet index')];
    const checks: string[] = [];
    const validations: string[] = [];
    const total = parts.reduce((t, x) => t + x.rows.length, 0);
    // the =PY cell gives blank cells after the results of a part with fewer results, so the message and the reason
    // of each part are in one column
    const checkCol = Math.max(...parts.map((x) => 1 + x.columns.length + x.expected.length));
    const slots = Math.max(...parts.map((x) => x.info.results.length));
    const messageCol = checkCol + 2 + slots;
    const whyCol = messageCol + 1;
    const widths: number[] = Array.from({ length: whyCol + 1 }, () => 0);
    const widen = (col: number, w: number) => {
      widths[col] = Math.max(widths[col], w);
    };
    widen(0, 36);
    widen(checkCol, 9);
    widen(checkCol + 1, 13);
    widen(messageCol, 40);
    widen(whyCol, 80);
    let at = 5;
    let headRow = 0;
    for (const sec of parts) {
      const n = sec.columns.length;
      const first = n ? 1 : 0;
      const last = n ? n : 0;
      const e0 = n + 1;
      const e1 = e0 + sec.expected.length - 1;
      const results = sec.info.results.map((r) => r.name);
      if (parts.length > 1) {
        rows.push(row(at, [cellXml(`A${at}`, str(sec.decision), BOLD)], textHeight(sec.decision, 36)));
        at++;
      }
      // the groups over the columns: the inputs, the expected results, the results in Excel (one blue band)
      const groups: [number, number, string][] = [[0, 0, '']];
      if (n) groups.push([1, n, 'Inputs']);
      groups.push([e0, e1, 'Expected']);
      if (e1 + 1 < checkCol) groups.push([e1 + 1, checkCol - 1, '']);
      groups.push([checkCol, whyCol, 'In Excel']);
      const groupCells: string[] = [];
      for (const [a, b, text] of groups) {
        for (let col = a; col <= b; col++) groupCells.push(col === a && text ? cellXml(`${columnName(col)}${at}`, str(text), GROUP) : `<c r="${columnName(col)}${at}" s="${GROUP}"/>`);
        if (b > a && text) merges.push(`${columnName(a)}${at}:${columnName(b)}${at}`);
      }
      rows.push(row(at++, groupCells, 25));
      headRow = at;
      const heads: string[] = Array.from({ length: whyCol + 1 }, () => '');
      heads[0] = 'Test case';
      sec.columns.forEach((c, i) => {
        heads[first + i] = c.path;
        widen(first + i, fitValues(sec.rows.map((r) => r.cells[i]), fit(c.path, 16)));
      });
      sec.expected.forEach((r, i) => {
        heads[e0 + i] = r;
        widen(e0 + i, fitValues(sec.rows.map((x) => x.expected[i]), fit(r, 24)));
      });
      heads[checkCol] = 'Check';
      heads[checkCol + 1] = 'Status';
      results.forEach((r, i) => {
        heads[checkCol + 2 + i] = r;
        widen(checkCol + 2 + i, fit(r, 24));
      });
      heads[messageCol] = 'Message';
      heads[whyCol] = 'Why';
      const headers = heads.map((t, i) => {
        const style = i >= first && i <= last && n ? INPUT_HEAD : i >= e0 && i <= e1 ? EXPECT_HEAD : i >= checkCol && i < messageCol ? RESULT_HEAD : HEAD;
        return cellXml(`${columnName(i)}${headRow}`, str(t), style);
      });
      rows.push(row(at++, headers, Math.max(...heads.map((t, i) => textHeight(t, widths[i], 36)))));
      const decision = decisions.length === 1 && sec.decision === decisions[0] ? 'None' : pyString(sec.decision);
      // the test clock of the build (now of the test file, or --now): the sheet gives the results of the build's tests
      const clock = prepared.now ? `, ${pyString(prepared.now)}` : '';
      const call = `test(xl(%P2%), xl(%P3%), xl(%P4%), xl(%P5%), ${decision}, ${slots}${clock})`;
      const firstRow = at;
      for (const r of sec.rows) {
        // the name of a test goes to its check
        const cells: string[] = [rowLink(`A${at}`, r.name, `${columnName(checkCol)}${at}`)];
        sec.columns.forEach((_, i) => {
          const ref = `${columnName(first + i)}${at}`;
          cells.push(r.cells[i] ? cellXml(ref, r.cells[i]!, LONG_INPUT) : `<c r="${ref}" s="${INPUT}"/>`);
        });
        r.expected.forEach((c, i) => {
          const ref = `${columnName(e0 + i)}${at}`;
          cells.push(c ? cellXml(ref, c, EXPECT) : `<c r="${ref}" s="${EXPECT}"/>`);
        });
        const inputs = [`$${columnName(first)}$${headRow}:$${columnName(last)}$${headRow}`, `${columnName(first)}${at}:${columnName(last)}${at}`];
        const expected = [`$${columnName(e0)}$${headRow}:$${columnName(e1)}$${headRow}`, `${columnName(e0)}${at}:${columnName(e1)}${at}`];
        cells.push(pyCell(`${columnName(checkCol)}${at}`, scripts.length, [...inputs, ...expected], STATUS));
        scripts.push(call);
        for (let col = checkCol + 1; col <= whyCol; col++) {
          const style = col === checkCol + 1 ? STATUS : col === whyCol ? WRAP : col === messageCol ? CELL : RESULT;
          cells.push(`<c r="${columnName(col)}${at}" s="${style}"/>`);
        }
        // Give structured values more space. Keep a very large record within one screen.
        const heights = [str(r.name), ...r.cells, ...r.expected].map((c, i) => textHeight(String(c?.value ?? ''), widths[i]));
        r.expected.forEach((c, i) => {
          if (c) heights.push(textHeight(String(c.value), widths[checkCol + 2 + i] ?? 24));
        });
        rows.push(row(at++, cells, Math.min(202, Math.max(CASE_ROW, ...heights))));
      }
      const lastRow = at - 1;
      // the input cells of a test case: the same lists, checks and notes as on the sheet of the decision
      const rules = rulesOf(sec.info, sec.columns);
      sec.columns.forEach((c, i) => validations.push(validationXml({ range: `${columnName(first + i)}${firstRow}:${columnName(first + i)}${lastRow}`, title: c.path, rule: rules[i] }, lists)));
      const checkRange = `${columnName(checkCol)}${firstRow}:${columnName(checkCol)}${lastRow}`;
      checks.push(checkRange);
      formats.push({ range: checkRange, rules: [{ text: 'pass', style: GOOD }, { text: 'fail', style: BAD }] }, statusFormats(`${columnName(checkCol + 1)}${firstRow}:${columnName(checkCol + 1)}${lastRow}`));
      at++;
    }
    for (let i = 0; i < widths.length; i++) if (!widths[i]) widths[i] = 16;
    // Keep the summary in the frozen column. The note fits in the first screen of a wide sheet.
    let span = 1;
    let width = widths[1];
    while (width < 68 && span < whyCol) width += widths[++span];
    for (const r of [1, 2, 3]) merges.push(`B${r}:${columnName(span)}${r}`);
    // The total turns green only after all checks pass.
    formats.push({ range: 'A2', rules: [{ text: `${total} of ${total} test cases pass in Excel.`, style: GOOD }] });
    const top = [
      row(1, [cellXml('A1', str('Open guide ↗'), NAV), cellXml('B1', str(sheetName), TITLE)], 40),
      // the count of the rows that pass: Excel counts them when the =PY cells are done
      row(2, [`<c r="A2" s="${KEY}" t="str"><f>${xml(`SUM(${checks.map((c) => `COUNTIF(${c},"pass")`).join(',')})&" of ${total} test cases pass in Excel."`)}</f></c>`, cellXml('B2', str('Select a test name to see its check and results.'), NOTE)], 42),
      row(3, [cellXml('A3', str('How to read the tests'), KEY), cellXml('B3', str(note), NOTE)], textHeight(note, width)),
    ];
    // one part: its header stays at the top, with a filter on each column
    const one = parts.length === 1;
    // a filter button takes the room of about two letters at the right of each header
    const shown = one ? widths.map((w) => Math.min(50, w + 2)) : widths;
    return {
      name: sheetName,
      xml: sheetXml([...top, ...rows], { widths: shown, links, ...(one ? { freeze: { rows: headRow, columns: 1 }, filter: `A${headRow}:${columnName(whyCol)}${at - 2}` } : { freeze: { rows: 2, columns: 1 } }), merges, formats, validations, print: true }),
      // one part: each page repeats the groups and the header of the columns
      ...(one ? { printRows: `$${headRow - 1}:$${headRow}` } : {}),
      printColumns: '$A:$A',
    };
  };

  const notOn = left > 0 ? ` ${left} test case${left === 1 ? ' is' : 's are'} not on a sheet: a row cannot hold its inputs or results exactly, it gives the facts of an input decision, or the sheets have their ${TEST_ROWS} rows.` : '';
  const inside = sections.length > offered;
  if (offered)
    sheets.push(
      testSheet(
        'Test cases',
        sections.slice(0, offered),
        `A blank input means null. Check shows pass if every result matches the expected value in grey. The build compared Python with the DMN engine.${inside ? ' See "Test cases inside" for decisions inside the service.' : ''}${notOn}`,
      ),
    );
  if (inside)
    sheets.push(
      testSheet(
        'Test cases inside',
        sections.slice(offered),
        `The test cases that expect only the results of a decision inside the service. The program makes that decision with its own inputs, as "dmn test" does: a blank input is read as null.${offered ? '' : notOn}`,
      ),
    );

  // the sheet "About"
  const rebuild = rebuildCommand('excel', dirname(outFile), dmnPath, input, basename(outFile));
  const first = names[0];
  const directory = sheets.filter((sheet) => !sheet.hidden);
  const about: [string, string?][] = [
    [`${name} ${version}`],
    [`The ${decisions.length === 1 ? 'decision' : 'decisions'} ${decisions.map((d) => `"${d}"`).join(', ')} of the DMN model "${decider.model.name}", made with Python in Excel.`],
    [''],
    ['Open a sheet'],
    ...directory.map((sheet, i): [string, string] => [sheet.name, caseSheets[i]?.decision ?? (sheet.name === 'Test cases' ? 'Compare results with the expected values.' : 'Check decisions inside the service.')]),
    [''],
    ['How to use it'],
    ['Select a case name to go to its result. On a test sheet, select a test name to go to its check. Select Open guide to return here.'],
    [`On the sheet "${first}"${names.length > 1 ? ' (and each sheet of a decision)' : ''}, type the inputs of a case in a row, in the blue cells: one column for each input, or for each field of an input structure. The cell in the column Status then shows the decision, and the cells next to it the results, a message and the reason (Why).`],
    ['Select an input cell to see what to type in it. A cell with allowed values, or TRUE and FALSE, has a drop-down list: click the arrow at the right of the cell and choose a value. A value that is not allowed gives a warning: choose Yes to keep it, No to type it again.'],
    ['A blank cell: the value is missing. #null: null ("does not apply"). TRUE and FALSE: true and false. A list: a;b;c, or JSON text. A structure, or a list of structures: JSON text. A date: an Excel date, or ISO text such as 2026-12-11.'],
    ['For more rows, copy the last row down: the =PY cell in the column Status goes with it. A row shows the first lines of the reason: make the row higher to see all of it.'],
    ['A saved workbook opens with the results of its last calculation. A result that uses the date of today is calculated again with Ctrl+Alt+F9 (calculate all), or when you change an input of its row.'],
    // with no test cases the rows are empty: the line must not say that they hold cases
    ...(prepared.cases.length ? ([[`The first rows are test cases of the model${prepared.cases.length > EXAMPLE_ROWS ? ` (the first ${EXAMPLE_ROWS} that a row can hold)` : ''}.`]] as [string][]) : []),
    ...(sections.length ? ([[`The sheet "Test cases" runs each test case of the model in Excel and compares the results with the expected results (grey): Check is pass or fail. Its second row counts the test cases that pass.${inside ? ' The sheet "Test cases inside" does the same for the test cases of the decisions inside the service.' : ''}${prepared.now ? ` The test cases use the time ${prepared.now} for now() and today(), as the build did.` : ''}`]] as [string][]) : []),
    [''],
    // what each input column takes: the same text as the note of its cells
    ['The inputs'],
    ...caseSheets.flatMap((sheet) => {
      const rules = rulesOf(sheet.info, sheet.columns);
      const title: [string][] = caseSheets.length > 1 ? [[`Sheet "${sheet.name}"${sheet.name === sheet.decision ? '' : ` (${sheet.decision})`}`]] : [];
      return [...title, ...(sheet.columns.length ? sheet.columns.map((c, i) => [c.path, rules[i].help] as [string, string]) : ([['(no inputs)']] as [string][]))];
    }),
    [''],
    ['Where the data goes'],
    ['Python in Excel runs the Python code of this workbook in the Microsoft cloud. So the inputs of each case go to the Microsoft cloud to be calculated. Use it only for data that your organisation allows there.'],
    ['If your organisation uses sensitivity labels, Excel does not calculate =PY cells until the workbook has a label: apply a label and save the workbook.'],
    [''],
    ['The program'],
    ['The hidden sheet "Python" holds the program: the FEEL runtime of DMN Workbench in Python, and the model as data. To see it, right-click a sheet tab and choose Unhide. Its first cell loads the program. Do not change the sheet, and keep it as the first sheet: Excel runs =PY cells sheet by sheet.'],
    ['The runtime is a port of the DMN engine of DMN Workbench. Each build runs the test cases of the model in the program and in the engine (when the computer of the build has Python), and stops when a result is not the same.'],
    [`When the model changes, build the workbook again. In the folder of this workbook, run: ${rebuild}`],
    [''],
    ['Identity of the model'],
    ['Model', identity.model.name],
    ['Namespace', identity.model.namespace],
    ...(identity.model.version ? ([['Model version', identity.model.version]] as [string, string][]) : []),
    ['SHA-256', identity.model.sha256],
    // each model that it imports: its name (or namespace) and the SHA-256 of its file (since 1.24)
    ...(identity.model.imports ?? []).map((i) => [`Imports ${i.name ?? i.namespace}`, `${i.namespace}, SHA-256 ${i.sha256}`] as [string, string]),
    ...(identity.service ? ([['Decision service', identity.service]] as [string, string][]) : []),
    ['Engine', identity.engine],
    ['Built with', `@trohde/dmn ${identity.builtWith}`],
  ];
  const headings = new Set(['Open a sheet', 'How to use it', 'The inputs', 'Where the data goes', 'The program', 'Identity of the model']);
  const sheetTitles = new Set(caseSheets.length > 1 ? caseSheets.map((sheet) => `Sheet "${sheet.name}"${sheet.name === sheet.decision ? '' : ` (${sheet.decision})`}`) : []);
  const directoryStart = about.findIndex(([title]) => title === 'Open a sheet') + 1;
  const keyWidth = Math.max(28, ...about.filter(([, b]) => b !== undefined).map(([a]) => Math.min(32, a.length + 4)));
  const guideWidth = 88;
  const valueWidth = guideWidth - keyWidth;
  const merges: string[] = [];
  const links: string[] = [];
  const aboutRows = about.map(([a, b], i) => {
    const r = i + 1;
    if (b !== undefined) {
      const entry = directory[i - directoryStart];
      if (entry) links.push(link(`A${r}`, entry.name, 'A1', `Open ${entry.name}`));
      return row(r, [cellXml(`A${r}`, str(a), entry ? LINK : KEY), cellXml(`B${r}`, str(b), DETAIL)], Math.max(textHeight(a, keyWidth), textHeight(b, valueWidth)));
    }
    if (!a) return row(r, [], 12);
    merges.push(`A${r}:B${r}`);
    const style = i === 0 ? TITLE : headings.has(a) ? BOLD : sheetTitles.has(a) ? SUMMARY : NOTE;
    return row(r, [cellXml(`A${r}`, str(a), style)], i === 0 ? textHeight(a, 50, 48) : textHeight(a, guideWidth, 34));
  });
  sheets.push({ name: 'About', xml: sheetXml(aboutRows, { portrait: true, widths: [keyWidth, valueWidth], merges, links, freeze: { rows: 1 } }) });

  // the hidden sheet "Lists": the values of the drop-down lists, a column for each list
  if (lists.columns.length) {
    const height = Math.max(...lists.columns.map((c) => c.values.length));
    const widths = lists.columns.map((c) => Math.max(fit(c.head, 18), ...c.values.map((v) => Math.min(54, String(v).length + 5))));
    const styles = Object.fromEntries(widths.map((_, i) => [i, DETAIL]));
    const listRows = [row(1, lists.columns.map((c, i) => cellXml(`${columnName(i)}1`, str(c.head), HEAD)), Math.max(...lists.columns.map((c, i) => textHeight(c.head, widths[i], 36))))];
    for (let r = 0; r < height; r++) {
      const cells: string[] = [];
      lists.columns.forEach((c, i) => {
        const v = c.values[r];
        if (v !== undefined) cells.push(cellXml(`${columnName(i)}${r + 2}`, typeof v === 'number' ? { kind: 'n', value: v } : typeof v === 'boolean' ? { kind: 'b', value: v } : str(v)));
      });
      const heights = lists.columns.map((c, i) => textHeight(String(c.values[r] ?? ''), widths[i]));
      listRows.push(row(r + 2, cells, Math.max(...heights)));
    }
    sheets.push({ name: 'Lists', xml: sheetXml(listRows, { freeze: { rows: 1 }, widths, styles, protect: true }), hidden: true });
  }

  const bytes = zipFiles(workbookFiles(sheets, scripts, 1, lists));
  // the workbook must not replace a file that the build reads, and its folder must be a folder (since 1.27.2)
  const wrong = outputProblem([outFile], prepared.reads);
  if (wrong) return { ok: false, problems: [...build.problems, wrong] };
  try {
    let at = outFile;
    while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
    accessSync(at, constants.W_OK);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, bytes);
  } catch (e) {
    return fail(`The build cannot write "${outFile}": ${(e as Error).message}. Is the workbook open in Excel? Close it and build again.`, 'write');
  }
  return { ok: true, problems: build.problems, outDir: dirname(outFile), name, version, files: [{ path: basename(outFile), bytes: bytes.length }], decisions, ...(prepared.tests ? { tests: prepared.tests } : {}), ...(check.checked ? { checked: check.checked } : {}) };
}
