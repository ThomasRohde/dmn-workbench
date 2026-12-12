/** The column names and the cell values used by batch files and Excel. Also runs in the browser. */
import type { DecisionInfo, DecisionInputInfo } from './decider';
import type { JsonSchema } from './schema';

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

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

/**
 * A column map with a column for each input and each field of a structure, named as the path. `facts`
 * (`factsOf`): the inputs of the input decisions of a service get columns too, after the inputs of the service.
 */
export function columnMapFor(info: DecisionInfo, facts: DecisionInputInfo[] = []): ColumnMap {
  const inputs: ColumnMap['inputs'] = Object.create(null);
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
