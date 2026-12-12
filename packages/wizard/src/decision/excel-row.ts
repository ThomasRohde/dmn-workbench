/** Encode a case for the Excel workbook. The export preview reads the same cells back before it runs a case. */
import { cellValue, columnMapFor, resolvePath } from './columns';
import type { DecisionInfo, TestCaseLike } from './decider';

export type Cell = { kind: 'n'; value: number } | { kind: 'b'; value: boolean } | { kind: 's'; value: string };

export type Schema = Record<string, unknown>;

/** The same JSON text for the same value, whatever the order of the keys. */
export const canonical = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : isMap(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v) ?? 'undefined');
export const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The type of a JSON Schema as runtime.py reads it (`_schema_type`). */
export function kindOf(schema: Schema | undefined): string | undefined {
  if (!schema) return undefined;
  if (typeof schema.type === 'string') return schema.type;
  const e = schema.enum;
  if (Array.isArray(e) && e.length) return typeof e[0] === 'number' ? 'number' : 'string';
  return undefined;
}

export const plainText = (s: string) => s !== '' && s === s.trim() && s.toLowerCase() !== '#null' && !/[\u0000-\u0008\u000b-\u001f]/.test(s);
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
  let value: unknown = Object.hasOwn(inputs, target.input) ? inputs[target.input] : undefined;
  for (const f of target.fields) {
    // a structure that is null or missing: its fields have no value of their own
    if (!isMap(value)) return value === null ? { value: undefined, underNull: true } : { value: undefined };
    value = Object.hasOwn(value, f) ? value[f] : undefined;
  }
  return { value, schema: target.schema as Schema };
}

export type Columns = { path: string; separator?: string }[];

export const columnsOf = (info: DecisionInfo): Columns => Object.entries(columnMapFor(info).inputs).map(([path, spec]) => ({ path, ...(typeof spec === 'string' ? {} : { separator: spec.separator }) }));

/**
 * The input values of a case by input name, as the program reads them: undefined when a row cannot hold them. For a
 * decision, the values as the engine reads them (since 1.24): an input can come by its id, and an input of an imported
 * model also nested under the import name (`{"rates": {"Customer": …}}`) or by namespace; a case that gives one input
 * in two ways has no row. For a decision service that runs as one call, the values by the names of its parameters.
 */
export type CaseInputs = (c: TestCaseLike, info: DecisionInfo) => Record<string, unknown> | undefined;

/**
 * The input cells of a case: undefined when a row cannot hold its inputs exactly (a value that no cell gives back,
 * the facts of an input decision in place of its value, an empty structure).
 */
export function inputCells(c: TestCaseLike, info: DecisionInfo, columns: Columns, read: CaseInputs): (Cell | undefined)[] | undefined {
  const names = new Set(info.inputs.map((i) => i.name));
  const inputs = read(c, info);
  if (!inputs) return undefined;
  // a row has the value of each input decision, not the facts that make it
  if (info.inputs.some((i) => i.fromDecision && (!Object.hasOwn(inputs, i.name) || inputs[i.name] === undefined))) return undefined;
  const cells: (Cell | undefined)[] = [];
  for (const col of columns) {
    const at = atPath(inputs, info, col.path);
    // a field of a structure that is null: a row cannot say that the structure is null
    const cell = at.underNull ? false : cellOf(at.value, at.schema, col.separator);
    if (cell === false) return undefined;
    cells.push(cell);
  }
  // the row must give the inputs of the case back exactly (an empty structure, for example, has no cells)
  const given = Object.fromEntries(Object.entries(inputs).filter(([k]) => names.has(k)));
  return canonical(readCells(cells, info, columns)) === canonical(given) ? cells : undefined;
}

export function readCells(cells: (Cell | undefined)[], info: DecisionInfo, columns: Columns): Record<string, unknown> {
  const back: Record<string, unknown> = Object.create(null);
  columns.forEach((col, i) => {
    const cell = cells[i];
    const target = resolvePath(col.path, info);
    if (!cell || !target) return;
    const value = cell.kind === 's' ? cellValue(cell.value, target.schema, col.separator ?? ';') : cell.value;
    if (value === undefined) return;
    if (!target.fields.length) { back[target.input] = value; return; }
    let node = (back[target.input] ??= Object.create(null)) as Record<string, unknown>;
    for (const f of target.fields.slice(0, -1)) node = (node[f] ??= Object.create(null)) as Record<string, unknown>;
    node[target.fields[target.fields.length - 1]] = value;
  });
  return back;
}
