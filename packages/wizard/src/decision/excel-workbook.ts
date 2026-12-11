/**
 * Writes a DMN model as an Excel workbook with Python in Excel (Node only; since 1.22, issue 214): one .xlsx file.
 * Each row of a sheet of cases is a case: the inputs in cells, and a =PY cell that makes the decision and fills
 * the status, the results, a message and the reason. No add-in and no macro.
 *
 *   sheet "Python"    A1: the =PY cell that loads the program; A2 and down: the program, one line in each cell
 *                     (the FEEL runtime of DMN Workbench in Python, and the model as data)
 *   sheet "Cases"     one sheet for each decision ("Cases" when there is one): a header row, the test cases of the
 *                     model as examples, and empty rows to fill in
 *   sheet "About"     how to use it, where the data goes, and the identity of the model
 *
 * Python in Excel runs the code in the Microsoft cloud, and runs =PY cells row by row, sheet by sheet: so the sheet
 * "Python" is the first sheet. The code of one =PY cell has a limit of some thousand characters, so the program is
 * in cells and the first =PY cell runs it with exec(). The program is the module of `--target python`, and the
 * build compares it with the engine on the test cases. The same model and the same options give the same bytes.
 */
import { accessSync, constants, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { WIZARD_VERSION } from '../version';
import { cellValue, columnMapFor, resolvePath } from './batch';
import type { DecisionInfo, TestCaseLike } from './decider';
import { checkTranslated, moduleNameFor, prepareTranslated, PYTHON_NAME, pyString, pythonModuleText, loadPythonRuntime, rebuildCommand, type PythonPackageInput, type PythonPackageResult } from './python-package';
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

const pyCell = (ref: string, script: number, ranges: string[]) => `<c r="${ref}" cm="1"><f t="array" ref="${ref}">_xlfn._xlws.PY(${script},0,${ranges.join(',')})</f></c>`;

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

/** The sheet of one decision: a column for each input or field, and the test cases that a row can hold exactly. */
function caseSheet(info: DecisionInfo, cases: TestCaseLike[], name: string): CaseSheet {
  const map = columnMapFor(info);
  const columns = Object.entries(map.inputs).map(([path, spec]) => ({ path, ...(typeof spec === 'string' ? {} : { separator: spec.separator }) }));
  const names = new Set([...info.inputs.map((i) => i.name)]);
  const rows: CaseSheet['rows'] = [];
  for (const c of cases) {
    if (rows.length >= EXAMPLE_ROWS) break;
    if (!c.inputs || !Object.keys(c.inputs).some((k) => names.has(k))) continue;
    // a row has the value of each input decision, not the facts that make it
    if (info.inputs.some((i) => i.fromDecision && c.inputs[i.name] === undefined)) continue;
    const cells: (Cell | undefined)[] = [];
    let fits = true;
    for (const col of columns) {
      const at = atPath(c.inputs, info, col.path);
      // a field of a structure that is null: a row cannot say that the structure is null
      const cell = at.underNull ? false : cellOf(at.value, at.schema, col.separator);
      if (cell === false) { fits = false; break; }
      cells.push(cell);
    }
    if (!fits || !cells.some((x) => x !== undefined)) continue;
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
    const given = Object.fromEntries(Object.entries(c.inputs).filter(([k]) => names.has(k)));
    if (canonical(back) === canonical(given)) rows.push({ name: c.name, cells });
  }
  return { name, decision: info.name, info, columns, rows };
}

/** A name of a sheet: at most 31 characters, none of : \ / ? * [ ], and not the name of another sheet. */
function sheetNames(decisions: string[]): string[] {
  if (decisions.length === 1) return ['Cases'];
  const used = new Set(['python', 'about']);
  return decisions.map((d) => {
    const base = d.replace(/[:\\/?*[\]]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Cases';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The parts of the workbook

interface SheetPart {
  name: string;
  xml: string;
}

/** The styles of styles.xml: 1 bold (a header), 2 a code font (the program), 3 wrapped text at the top (Why). */
const BOLD = 1;
const CODE = 2;
const WRAP = 3;

function sheetXml(rows: string[], options: { widths?: number[]; styles?: Record<number, number>; freeze?: boolean; selected?: boolean; protect?: boolean }): string {
  const view = `<sheetViews><sheetView workbookViewId="0"${options.selected ? ' tabSelected="1"' : ''}>${options.freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews>`;
  const cols = options.widths?.length ? `<cols>${options.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}"${options.styles?.[i] ? ` style="${options.styles[i]}"` : ''} customWidth="1"/>`).join('')}</cols>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${MAIN}" xmlns:r="${REL}">${view}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows.join('')}</sheetData>${options.protect ? '<sheetProtection sheet="1" objects="1" scenarios="1"/>' : ''}</worksheet>`;
}

const row = (r: number, cells: string[]) => `<row r="${r}">${cells.join('')}</row>`;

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

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${MAIN}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><sz val="10"/><name val="Consolas"/><family val="3"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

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

function workbookFiles(sheets: SheetPart[], scripts: string[], active: number): { name: string; data: string }[] {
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
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView activeTab="${active}"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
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
  const pyRows = [row(1, [pyCell('A1', 0, [`A2:A${lines.length + 1}`]), cellXml('B1', str('The program of the decisions (protected, with no password): do not change it. Build the workbook again when the model changes.'))])];
  lines.forEach((l, i) => pyRows.push(row(i + 2, l ? [cellXml(`A${i + 2}`, str(l), CODE)] : [])));
  // protected (with no password): a line typed by mistake must not change the program
  sheets.push({ name: 'Python', xml: sheetXml(pyRows, { widths: [120], styles: { 0: CODE }, protect: true }) });

  // a sheet of cases for each decision
  const names = sheetNames(decisions);
  const caseSheets = decider.decisions.map((info, i) => caseSheet(info, prepared.cases, names[i]));
  for (const sheet of caseSheets) {
    const n = sheet.columns.length;
    // a decision with no inputs reads the column Case (no input), so that its =PY cell does not read itself
    const first = n ? 1 : 0;
    const last = n ? n : 0;
    const results = sheet.info.results.map((r) => r.name);
    const statusCol = n + 1;
    const head = [cellXml('A1', str('Case'), BOLD), ...sheet.columns.map((c, i) => cellXml(`${columnName(first + i)}1`, str(c.path), BOLD)), ...['Status', ...results, 'Message', 'Why'].map((t, i) => cellXml(`${columnName(statusCol + i)}1`, str(t), BOLD))];
    const rows = [row(1, head)];
    const call = decisions.length === 1 ? 'assess(xl(%P2%), xl(%P3%))' : `assess(xl(%P2%), xl(%P3%), ${pyString(sheet.decision)})`;
    // a decision with no inputs has one result: one row
    const all = n ? [...sheet.rows, ...Array.from({ length: EMPTY_ROWS }, () => undefined)] : [undefined];
    all.forEach((r, k) => {
      const at = k + 2;
      const cells: string[] = [];
      if (r) {
        cells.push(cellXml(`A${at}`, str(r.name)));
        r.cells.forEach((c, i) => { if (c) cells.push(cellXml(`${columnName(first + i)}${at}`, c)); });
      }
      const range = (rr: string) => `${columnName(first)}${rr}:${columnName(last)}${rr}`;
      cells.push(pyCell(`${columnName(statusCol)}${at}`, scripts.length, [`$${columnName(first)}$1:$${columnName(last)}$1`, range(String(at))]));
      scripts.push(call);
      rows.push(row(at, cells));
    });
    const widths = [18, ...sheet.columns.map(() => 16), 13, ...results.map(() => 20), 32, 80];
    // the reason has a line for each step: the column Why wraps its text
    sheets.push({ name: sheet.name, xml: sheetXml(rows, { widths, styles: { [widths.length - 1]: WRAP }, freeze: true, selected: sheet === caseSheets[0] }) });
  }

  // the sheet "About"
  const rebuild = rebuildCommand('excel', dirname(outFile), dmnPath, input, basename(outFile));
  const first = names[0];
  const about: [string, string?][] = [
    [`${name} ${version}`],
    [`The ${decisions.length === 1 ? 'decision' : 'decisions'} ${decisions.map((d) => `"${d}"`).join(', ')} of the DMN model "${decider.model.name}", made with Python in Excel.`],
    [''],
    ['How to use it'],
    [`On the sheet "${first}"${names.length > 1 ? ' (and each sheet of a decision)' : ''}, type the inputs of a case in a row: one column for each input, or for each field of an input structure. The cell in the column Status then shows the decision, and the cells next to it the results, a message and the reason (Why).`],
    ['A blank cell: the value is missing. #null: null ("does not apply"). TRUE and FALSE: true and false. A list: a;b;c, or JSON text. A structure, or a list of structures: JSON text. A date: an Excel date, or ISO text such as 2026-12-11.'],
    ['For more rows, copy the last row down: the =PY cell in the column Status goes with it.'],
    [`The first rows are test cases of the model${prepared.cases.length > EXAMPLE_ROWS ? ` (the first ${EXAMPLE_ROWS} that a row can hold)` : ''}.`],
    [''],
    ['Where the data goes'],
    ['Python in Excel runs the Python code of this workbook in the Microsoft cloud. So the inputs of each case go to the Microsoft cloud to be calculated. Use it only for data that your organisation allows there.'],
    ['If your organisation uses sensitivity labels, Excel does not calculate =PY cells until the workbook has a label: apply a label and save the workbook.'],
    [''],
    ['The program'],
    ['The sheet "Python" holds the program: the FEEL runtime of DMN Workbench in Python, and the model as data. Its first cell loads the program. Do not change the sheet, and keep it as the first sheet: Excel runs =PY cells sheet by sheet.'],
    ['The runtime is a port of the DMN engine of DMN Workbench. Each build runs the test cases of the model in the program and in the engine (when the computer of the build has Python), and stops when a result is not the same.'],
    [`When the model changes, build the workbook again. In the folder of this workbook, run: ${rebuild}`],
    [''],
    ['Identity of the model'],
    ['Model', identity.model.name],
    ['Namespace', identity.model.namespace],
    ...(identity.model.version ? ([['Model version', identity.model.version]] as [string, string][]) : []),
    ['SHA-256', identity.model.sha256],
    ...(identity.service ? ([['Decision service', identity.service]] as [string, string][]) : []),
    ['Engine', identity.engine],
    ['Built with', `@trohde/dmn ${identity.builtWith}`],
  ];
  const headings = new Set(['How to use it', 'Where the data goes', 'The program', 'Identity of the model']);
  const aboutRows = about.map(([a, b], i) => row(i + 1, [...(a ? [cellXml(`A${i + 1}`, str(a), i === 0 || headings.has(a) ? BOLD : 0)] : []), ...(b ? [cellXml(`B${i + 1}`, str(b))] : [])]));
  sheets.push({ name: 'About', xml: sheetXml(aboutRows, { widths: [18, 100] }) });

  const bytes = zipFiles(workbookFiles(sheets, scripts, 1));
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
