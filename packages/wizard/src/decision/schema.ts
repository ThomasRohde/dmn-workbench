/**
 * DMN types as JSON Schema (draft 2020-12): the shape of the inputs and of the result of a decision, for an agent
 * that must write the inputs as JSON. A type that JSON Schema cannot say exactly (a FEEL test such as
 * `not("Closed")`) keeps its text in `description`. The schema helps the caller; the engine checks the values.
 */
import type { Engine, ItemDefinition } from '@dmn-workbench/engine';

export type JsonSchema = Record<string, unknown>;

/**
 * The forms of FEEL values as JSON text (since 1.17.5 as patterns, not as `format`: the formats of JSON Schema
 * need a time zone offset, and FEEL also takes a local time and a zone such as `@Europe/Paris`).
 */
const ZONE = '(Z|[+-]\\d{2}:\\d{2}|@[A-Za-z][A-Za-z0-9_+/-]*)?';
const TIME = `\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?${ZONE}`;
const DATE_TIME: JsonSchema = { type: 'string', pattern: `^-?\\d{4,9}-\\d{2}-\\d{2}T${TIME}$` };
const DAYS_TIME: JsonSchema = { type: 'string', pattern: '^-?P(?=\\d|T\\d)(\\d+D)?(T(?=\\d)(\\d+H)?(\\d+M)?(\\d+(\\.\\d+)?S)?)?$' };
const YEARS_MONTHS: JsonSchema = { type: 'string', pattern: '^-?P(?=\\d)(\\d+Y)?(\\d+M)?$' };
// no prototype: a type named `constructor` or `toString` is a type of the model
const BUILT_IN: Record<string, JsonSchema> = Object.assign(Object.create(null) as Record<string, JsonSchema>, {
  string: { type: 'string' },
  number: { type: 'number' },
  boolean: { type: 'boolean' },
  date: { type: 'string', format: 'date' },
  time: { type: 'string', pattern: `^${TIME}$` },
  'date and time': DATE_TIME,
  dateTime: DATE_TIME,
  'days and time duration': DAYS_TIME,
  dayTimeDuration: DAYS_TIME,
  'years and months duration': YEARS_MONTHS,
  yearMonthDuration: YEARS_MONTHS,
  context: { type: 'object' },
  list: { type: 'array' },
  // the column types of Camunda Modeler: the engine reads them as number
  integer: { type: 'number' },
  long: { type: 'number' },
  double: { type: 'number' },
  Any: {},
});

/** The FEEL kinds of value that a schema of text holds. */
export type TextForm = 'date' | 'date and time' | 'time' | 'days and time duration' | 'years and months duration';

/** The FEEL kind of value of a schema of text: a date, a time, a duration (since 1.25). Else undefined. */
export function textForm(schema: JsonSchema): TextForm | undefined {
  if (schema.format === 'date') return 'date';
  const p = schema.pattern;
  if (p === DATE_TIME.pattern) return 'date and time';
  if (p === `^${TIME}$`) return 'time';
  if (p === DAYS_TIME.pattern) return 'days and time duration';
  if (p === YEARS_MONTHS.pattern) return 'years and months duration';
  return undefined;
}

/** The name of a type without the `feel:` prefix that some tools write. */
const plain = (typeRef: string) => typeRef.trim().replace(/^feel:/, '');

const QUOTED = /^"(?:[^"\\]|\\.)*"$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

/** Splits unary tests at the commas that are not inside quotes, brackets or parentheses. */
function splitTests(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (c === ',' && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

/**
 * The JSON Schema words for the allowed values of a type, when JSON Schema can say them exactly: a list of texts
 * or numbers (`enum`), a range of numbers or one bound. Else undefined.
 */
export function allowedValuesSchema(text: string): JsonSchema | undefined {
  const tests = splitTests(text.trim());
  if (!tests.length) return undefined;
  if (tests.every((t) => QUOTED.test(t))) {
    try { return { enum: tests.map((t) => JSON.parse(t) as string) }; } catch { return undefined; }
  }
  if (tests.every((t) => NUMBER.test(t))) return { enum: tests.map(Number) };
  if (tests.length !== 1) return undefined;
  const t = tests[0];
  let m = /^([[(\]])\s*(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)\s*([\])[])$/.exec(t);
  if (m) {
    const low = Number(m[2]);
    const high = Number(m[3]);
    return { ...(m[1] === '[' ? { minimum: low } : { exclusiveMinimum: low }), ...(m[4] === ']' ? { maximum: high } : { exclusiveMaximum: high }) };
  }
  m = /^(>=|>|<=|<)\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (m) {
    const n = Number(m[2]);
    return m[1] === '>=' ? { minimum: n } : m[1] === '>' ? { exclusiveMinimum: n } : m[1] === '<=' ? { maximum: n } : { exclusiveMaximum: n };
  }
  return undefined;
}

/** Puts the allowed values of a type on its schema: as schema words when they fit, else as words in the description. */
function withAllowed(schema: JsonSchema, text: string | undefined, label: string): JsonSchema {
  const t = text?.trim();
  if (!t) return schema;
  const exact = allowedValuesSchema(t);
  if (exact) return { ...schema, ...exact };
  const note = `${label}: ${t} (FEEL unary tests).`;
  return { ...schema, description: schema.description ? `${schema.description} ${note}` : note };
}

/**
 * The schema of a type, by the name that a `typeRef` has. `importName` says in which model the name is written
 * ('' for the main model). A type that is not found is any value. A type that holds itself stops at 8 levels.
 */
export function typeSchema(engine: Pick<Engine, 'findType'>, typeRef: string | undefined, importName = '', depth = 0): JsonSchema {
  if (!typeRef || !typeRef.trim()) return {};
  const name = plain(typeRef);
  const found = engine.findType(name, importName);
  if (!found) return { ...(BUILT_IN[name] ?? {}) };
  if (depth > 8) return {};
  return itemSchema(engine, found.type, found.importName, depth + 1);
}

/** The schema of an item definition: its fields, its base type, its allowed values, a list of it. */
export function itemSchema(engine: Pick<Engine, 'findType'>, item: ItemDefinition, importName: string, depth = 0): JsonSchema {
  let one: JsonSchema;
  if (item.components.length) {
    const properties: Record<string, JsonSchema> = {};
    for (const field of item.components) properties[field.name] = depth > 8 ? {} : itemSchema(engine, field, importName, depth + 1);
    // each field is needed, as for decide: a field that is left out is missing (null says "does not apply")
    one = { type: 'object', properties, required: Object.keys(properties) };
  } else one = typeSchema(engine, item.typeRef, importName, depth);
  // the description of a field wins over the description of its type
  if (item.description?.trim()) one = { ...one, description: item.description.trim() };
  one = withAllowed(one, item.allowedValues?.text, 'Allowed values');
  // DMN 1.5+: the constraint of the type itself (for a list: of the list, not of an item)
  if (!item.isCollection) return withAllowed(one, item.typeConstraint?.text, 'Constraint');
  return withAllowed({ type: 'array', items: one }, item.typeConstraint?.text, 'Constraint');
}

/** A short name of a type for people: "tApplicant", "list of tVehicle", "number". */
export function typeName(engine: Pick<Engine, 'findType'>, typeRef: string | undefined, importName = ''): string | undefined {
  if (!typeRef || !typeRef.trim()) return undefined;
  return plain(typeRef) + (engine.findType(plain(typeRef), importName)?.type.isCollection ? ' (a list)' : '');
}

/**
 * The form of a value with no values in it: a structure is a map of its fields, each other value is null. For the
 * example of a package when the model has no test case: it shows the field names (black box test, 2026-12-12).
 */
export function skeletonOf(schema: JsonSchema, depth = 0): unknown {
  const parts = [schema, ...(['allOf', 'anyOf', 'oneOf'] as const).flatMap((k) => (Array.isArray(schema[k]) ? (schema[k] as JsonSchema[]) : []))];
  const withFields = parts.find((p) => p && typeof p.properties === 'object' && p.properties !== null);
  if (!withFields || depth > 8) return null;
  return Object.fromEntries(Object.entries(withFields.properties as Record<string, JsonSchema>).map(([k, v]) => [k, skeletonOf(v, depth + 1)]));
}
