/**
 * Gap and overlap check of a decision table.
 *
 * The check takes the limits that the cells of each input column use (for example 620 and 720),
 * cuts each column into regions (below 620, exactly 620, between, exactly 720, above), and tries
 * one value from each region in every combination. Because the cells only compare with those
 * limits, all values inside one region give the same result, so the check is exact.
 * It works when the cells use fixed values. A cell that uses a variable cannot be checked.
 */
import type { BusinessKnowledgeModel, DecisionTable, DmnModel, Expression, ItemDefinition } from './model';
import type { EngineOptions, TableAnalysis, TableColumn, TableLimits } from './api';
import { EngineImpl } from './engine';
import { evaluateFeel } from './feel';
import { Runtime, Scope, evaluate, evaluateTests } from './feel/interp';
import type { Node } from './feel/parser';
import { normalizeName } from './feel/parser';
import { FeelDate, FeelValue, civilFromDays, daysFromCivil, feelCompare, feelEquals, formatValue, toJson, typeOf } from './feel/values';

interface Sample {
  value: FeelValue;
  /** For ordered columns: position on the line. 2k+1 is point k, 2k is the gap before point k. */
  slot: number;
  label: string;
}

interface Column {
  title: string;
  kind: 'ordered' | 'set' | 'any';
  samples: Sample[];
  points: FeelValue[];
  /** Regions (by slot) that hold no value, for a column of whole numbers: between 1 and 2 there is nothing. */
  hollow: Set<number>;
  /** 'input': the column reads input data, so an example value can be used as an input. 'computed': it is the result of other logic. */
  source: 'input' | 'computed';
  /** True for a column that is never below 0. Its lowest region is then the low end: "< 5", not "[0..5)". */
  min0: boolean;
}

/** What the check knows about the values of an input expression, without input values. */
interface Domain {
  /** Never below 0, for example a count. */
  min0: boolean;
  /** Always a whole number. */
  whole: boolean;
}
const NO_DOMAIN: Domain = { min0: false, whole: false };
const both = (list: Domain[]): Domain => (list.length ? { min0: list.every((d) => d.min0), whole: list.every((d) => d.whole) } : NO_DOMAIN);
const COUNTS = new Set(['count', 'string length']);
const KEEPS = new Set(['sum', 'max', 'min', 'product']);

/**
 * The domain of an expression such as `count(Fleet.vehicles)` or `sum(Driver profiles.recent claims)`.
 * It reads the logic that makes the value, a few steps deep. When it cannot be sure, it says nothing:
 * the check then tries values below 0 too.
 */
function domainOf(engine: EngineImpl, text: string, local: Iterable<string> = []): Domain {
  const c = engine.compile(text, 'expression');
  if (!c.node) return NO_DOMAIN;
  /**
   * `bound` has the names that mean something else here than an element of the model: a parameter, the item of a
   * loop, an entry of a context. Such a name hides a decision with the same name, so nothing is known about it.
   */
  type At = { node: Node; unit: EngineImpl; bound: Set<string> };
  const NONE = new Set<string>();
  const plus = (bound: Set<string>, names: string[]): Set<string> => (names.length ? new Set([...bound, ...names.map(normalizeName)]) : bound);
  const at = (from: At, node: Node, names: string[] = []): At => ({ node, unit: from.unit, bound: plus(from.bound, names) });
  /** The value of a boxed expression as FEEL nodes: one for each way the value can be made. */
  const boxed = (e: Expression | undefined, unit: EngineImpl, bound: Set<string>, field: string | undefined, depth: number): At[] | undefined => {
    if (!e || depth > 8) return undefined;
    if (e.kind === 'literal') {
      const x = unit.compile(e.text, 'expression');
      if (!x.node) return undefined;
      const here: At = { node: x.node, unit, bound };
      return field === undefined ? [here] : fieldOf(here, field, depth + 1);
    }
    if (e.kind === 'context') {
      // an entry can use the entries before it by name
      const inside = plus(bound, e.entries.map((x) => x.variable?.name ?? '').filter(Boolean));
      const result = e.entries.find((x) => !x.variable);
      if (result) return boxed(result.expression, unit, inside, field, depth + 1);
      if (field === undefined) return undefined;
      // a name that is there two times: the last one counts when the context is evaluated, so nothing is known here
      const named = e.entries.filter((x) => x.variable && normalizeName(x.variable.name) === field);
      const entry = named.length === 1 ? named[0] : undefined;
      return entry ? boxed(entry.expression, unit, inside, undefined, depth + 1) : undefined;
    }
    return undefined;
  };
  /** The decisions that are an input decision of a decision service, in all loaded models. */
  let inputDecisions: Set<unknown> | undefined;
  const given = () => {
    if (!inputDecisions) {
      inputDecisions = new Set();
      for (const unit of engine.units.values())
        for (const service of unit.model.drgElements)
          if (service.kind === 'decisionService') for (const ref of service.inputDecisions) inputDecisions.add(unit.resolve(ref)?.e);
    }
    return inputDecisions;
  };
  /** The logic behind a name of the model, with the names that its own logic binds (the parameters of a BKM). */
  const logicOf = (name: string, from: At): { logic: Expression | undefined; bound: Set<string> } | undefined => {
    if (from.bound.has(name)) return undefined;
    const e = from.unit.byName.get(name);
    // The caller of a decision service gives the value of an input decision: its own logic says nothing then.
    if (e?.kind === 'decision') return given().has(e) ? undefined : { logic: e.expression, bound: NONE };
    if (e?.kind === 'bkm') return { logic: e.encapsulatedLogic?.body, bound: plus(NONE, e.encapsulatedLogic?.parameters.map((p) => p.name) ?? []) };
    return undefined;
  };
  /** The expressions that make the field `name` of a value (or of each item, when the value is a list). */
  const fieldOf = (from: At, name: string, depth: number): At[] | undefined => {
    const n = from.node;
    if (depth > 8) return undefined;
    const all = (nodes: At[]): At[] | undefined => {
      const out: At[] = [];
      for (const x of nodes) {
        const got = fieldOf(x, name, depth + 1);
        if (!got) return undefined;
        out.push(...got);
      }
      return nodes.length ? out : undefined;
    };
    switch (n.type) {
      case 'context': {
        // {x: 1, x: -1}.x is -1: with a key that is there two times nothing is known
        const keyed = n.entries.filter((x) => normalizeName(x.key) === name);
        const entry = keyed.length === 1 ? keyed[0] : undefined;
        return entry ? [at(from, entry.value, n.entries.map((x) => x.key))] : undefined;
      }
      case 'for':
        return all([at(from, n.body, n.iterators.map((i) => i.name))]);
      case 'filter':
        return all([at(from, n.expr)]);
      case 'if':
        return all([at(from, n.then), at(from, n.else)]);
      case 'list':
        return all(n.items.map((x) => at(from, x)));
      case 'name': {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === 'decision' ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : undefined;
      }
      case 'call': {
        // a call of a business knowledge model: the value is what its body gives
        const logic = n.fn.type === 'name' ? logicOf(n.fn.name, from) : undefined;
        return logic && n.fn.type === 'name' && from.unit.byName.get(n.fn.name)?.kind === 'bkm' ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : undefined;
      }
      default:
        return undefined;
    }
  };
  const many = (list: At[] | undefined, depth: number): Domain => (list ? both(list.map((x) => of(x, depth + 1))) : NO_DOMAIN);
  /** The domain of each item of a list. */
  const items = (from: At, depth: number): Domain => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case 'list':
        return both(n.items.map((x) => of(at(from, x), depth + 1)));
      case 'path':
        return many(fieldOf(at(from, n.expr), n.name, depth + 1), depth);
      case 'filter':
        return items(at(from, n.expr), depth + 1);
      case 'for':
        return of(at(from, n.body, n.iterators.map((i) => i.name)), depth + 1);
      default:
        return NO_DOMAIN;
    }
  };
  const of = (from: At, depth: number): Domain => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case 'num':
        return typeof n.value === 'number' ? { min0: n.value >= 0, whole: Number.isInteger(n.value) } : NO_DOMAIN;
      case 'if':
        return both([of(at(from, n.then), depth + 1), of(at(from, n.else), depth + 1)]);
      case 'binary':
        return n.op === '+' || n.op === '*' ? both([of(at(from, n.left), depth + 1), of(at(from, n.right), depth + 1)]) : NO_DOMAIN;
      case 'path':
        return many(fieldOf(at(from, n.expr), n.name, depth + 1), depth);
      case 'name': {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === 'decision' ? many(boxed(logic.logic, from.unit, logic.bound, undefined, depth + 1), depth) : NO_DOMAIN;
      }
      case 'call': {
        if (n.fn.type !== 'name' || n.names) return NO_DOMAIN;
        // A local name or an element of the model with the name of a built-in function: then it is not the built-in.
        // An element of a model that is imported without a name is used by its own name too.
        const fn = n.fn.name;
        if (from.bound.has(fn) || from.unit.byName.has(fn) || from.unit.links.some((l) => l.name === '' && l.unit?.byName.has(fn))) return NO_DOMAIN;
        if (COUNTS.has(n.fn.name)) return { min0: true, whole: true };
        if (n.fn.name === 'abs' && n.args.length === 1) return { min0: true, whole: of(at(from, n.args[0]), depth + 1).whole };
        if (KEEPS.has(n.fn.name) && n.args.length) return n.args.length === 1 ? items(at(from, n.args[0]), depth + 1) : both(n.args.map((x) => of(at(from, x), depth + 1)));
        return NO_DOMAIN;
      }
      default:
        return NO_DOMAIN;
    }
  };
  return of({ node: c.node, unit: engine, bound: plus(NONE, [...local]) }, 0);
}

/** How a column gets its value: straight from input data, or computed. */
function sourceOf(engine: EngineImpl, text: string, parameters: Map<string, string | undefined>): 'input' | 'computed' {
  const c = engine.compile(text, 'expression');
  let n: Node | undefined = c.node;
  while (n?.type === 'path') n = n.expr;
  if (n?.type !== 'name') return 'computed';
  if (parameters.has(n.name)) return 'input';
  const e = engine.byName.get(n.name);
  if (e) return e.kind === 'inputData' ? 'input' : 'computed';
  // an element of an imported model
  let inner: Node | undefined = c.node;
  const path: string[] = [];
  while (inner?.type === 'path') {
    path.unshift(inner.name);
    inner = inner.expr;
  }
  for (const l of engine.links) {
    const found = l.unit && (l.name === '' ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : undefined);
    if (found) return found.kind === 'inputData' ? 'input' : 'computed';
  }
  return 'computed';
}

const MAX_COMBINATIONS = 60000;
const MAX_REPORTED = 25;
const SAFE_CALLS = new Set(['date', 'time', 'date and time', 'duration', 'number', 'string']);

function unknown(reason: string): TableAnalysis {
  return { status: 'unknown', summary: 'Cannot be checked', reason, gaps: [], overlaps: [] };
}

/** True when the expression has a fixed value: only literals, ranges, lists and date or duration constructors. */
function isStatic(n: Node): boolean {
  switch (n.type) {
    case 'num':
    case 'str':
    case 'bool':
    case 'null':
    case 'temporal':
    case 'any':
      return true;
    case 'neg':
    case 'unaryCmp':
      return isStatic(n.expr);
    case 'list':
      return n.items.every(isStatic);
    case 'range':
      return isStatic(n.low) && isStatic(n.high);
    case 'unaryTests':
      return n.tests.every(isStatic);
    case 'call':
      return n.fn.type === 'name' && SAFE_CALLS.has(n.fn.name) && n.args.every(isStatic);
    case 'binary':
      return ['+', '-', '*', '/'].includes(n.op) && isStatic(n.left) && isStatic(n.right);
    default:
      return false;
  }
}

/** Collects the limit values that a test compares with. */
function limits(n: Node, rt: Runtime, into: FeelValue[]) {
  const value = (x: Node) => {
    const v = evaluate(x, new Scope({}), rt);
    if (v !== null) into.push(v);
  };
  switch (n.type) {
    case 'any':
    case 'null':
      return;
    case 'unaryTests':
      n.tests.forEach((t) => limits(t, rt, into));
      return;
    case 'unaryCmp':
      value(n.expr);
      return;
    case 'range':
      value(n.low);
      value(n.high);
      return;
    case 'list':
      n.items.forEach((t) => limits(t, rt, into));
      return;
    default:
      value(n);
  }
}

function between(a: FeelValue, b: FeelValue): FeelValue | undefined {
  if (typeof a === 'number' && typeof b === 'number') return (a + b) / 2;
  if (a instanceof FeelDate && b instanceof FeelDate) {
    const da = daysFromCivil(a.year, a.month, a.day);
    const db = daysFromCivil(b.year, b.month, b.day);
    if (db - da < 2) return undefined;
    const c = civilFromDays(Math.floor((da + db) / 2));
    return new FeelDate(c.year, c.month, c.day);
  }
  return undefined;
}

function beyond(a: FeelValue, step: number): FeelValue | undefined {
  if (typeof a === 'number') return a + step;
  if (a instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(a.year, a.month, a.day) + step);
    return new FeelDate(c.year, c.month, c.day);
  }
  return undefined;
}

/** Finds the type definition behind an input expression such as `Applicant.age`. */
/**
 * The result is a type definition with the engine of the model it belongs to (a type can come from an imported model), or a type name.
 * `list` is true when the path goes through a list type (`Rows.amount` of a list of rows): the value is then a list.
 */
function typeOfPath(engine: EngineImpl, text: string, parameters: Map<string, string | undefined>): { item: ItemDefinition; unit: EngineImpl; list: boolean } | string | undefined {
  const c = engine.compile(text, 'expression');
  if (!c.node) return undefined;
  const path: string[] = [];
  let n: Node = c.node;
  while (n.type === 'path') {
    path.unshift(n.name);
    n = n.expr;
  }
  if (n.type !== 'name') return undefined;
  let typeRef: string | undefined;
  let unit = engine;
  if (parameters.has(n.name)) typeRef = parameters.get(n.name);
  else {
    let e = engine.byName.get(n.name);
    if (!e) {
      // `rates.Customer.age`: an element of an imported model. Without an import name the element is used by its own name.
      for (const l of engine.links) {
        if (!l.unit) continue;
        const inner = l.name === '' ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : undefined;
        if (!inner) continue;
        e = inner;
        unit = l.unit;
        if (l.name !== '') path.shift();
        break;
      }
    }
    if (e && (e.kind === 'inputData' || e.kind === 'decision')) typeRef = e.variable.typeRef;
  }
  let found = unit.lookupType(typeRef);
  if (!found) return path.length ? undefined : typeRef;
  let list = found.item.isCollection;
  for (const step of path) {
    // Follow references to named types.
    for (let guard = 0; guard < 10 && !found.item.components.length && found.item.typeRef; guard++) {
      const next: { item: ItemDefinition; unit: EngineImpl } | undefined = found.unit.lookupType(found.item.typeRef);
      if (!next) break;
      found = next;
      list ||= found.item.isCollection;
    }
    const field: ItemDefinition | undefined = found.item.components.find((x) => normalizeName(x.name) === step);
    if (!field) return undefined;
    found = { item: field, unit: found.unit };
    list ||= field.isCollection;
  }
  return { ...found, list };
}

/**
 * The allowed values of an input column, from the column itself and from its type, and the simple type behind it:
 * `list` when the column reads a list (a list type, or a path through one).
 */
function allowedOf(engine: EngineImpl, input: DecisionTable['inputs'][number], parameters: Map<string, string | undefined>): { allowedTexts: string[]; baseType?: string } {
  const allowedTexts: string[] = [];
  if (input.inputValues?.text.trim()) allowedTexts.push(input.inputValues.text);
  const type = typeOfPath(engine, input.expression.text, parameters);
  let baseType = typeof type === 'string' ? type : undefined;
  if (type && typeof type !== 'string') {
    let list = type.list;
    let t: { item: ItemDefinition; unit: EngineImpl } | undefined = type;
    for (let guard = 0; t && guard < 10; guard++) {
      if (t.item.allowedValues?.text.trim()) allowedTexts.push(t.item.allowedValues.text);
      if (t.item.typeConstraint?.text.trim()) allowedTexts.push(t.item.typeConstraint.text);
      list ||= t.item.isCollection;
      baseType = t.item.typeRef;
      t = t.unit.lookupType(t.item.typeRef);
    }
    if (list) baseType = 'list';
  }
  return { allowedTexts, baseType };
}

/** The functions of FEEL that always give a number (or null), and the ones that always give true or false (or null). */
const NUMBER_CALLS = new Set(['count', 'string length', 'sum', 'mean', 'median', 'stddev', 'product', 'floor', 'ceiling', 'decimal', 'modulo', 'sqrt', 'log', 'exp', 'number']);
const BOOLEAN_CALLS = new Set(['not', 'list contains', 'contains', 'starts with', 'ends with', 'matches', 'all', 'any', 'odd', 'even']);
/** The column types of Camunda Modeler are numbers in FEEL (see SIMPLE_TYPES of the engine). */
const NUMBERS = new Set(['number', 'integer', 'long', 'double']);

/** The simple type behind a type name, after named types. Undefined for a list or a structure. */
function plainTypeOf(engine: EngineImpl, typeRef: string | undefined): string | undefined {
  let name = typeRef?.trim() || undefined;
  let t = engine.lookupType(name);
  for (let guard = 0; t && guard < 10; guard++) {
    if (t.item.isCollection || t.item.components.length) return undefined;
    name = t.item.typeRef;
    t = t.unit.lookupType(name);
  }
  return t ? undefined : name;
}

/**
 * The type of the result of a BKM that the engine checks when it runs the BKM: the type of the function, else of
 * its body, else of the one output of a decision table that gives one value (UNIQUE, ANY, FIRST, PRIORITY). The
 * engine makes a result that does not fit that type null. Else undefined: the type of the variable of the BKM alone
 * is not checked.
 */
function resultTypeOf(engine: EngineImpl, bkm: BusinessKnowledgeModel): string | undefined {
  const logic = bkm.encapsulatedLogic;
  const body = logic?.body;
  if (!logic || !body || (logic.functionKind && logic.functionKind !== 'FEEL')) return undefined;
  if (logic.typeRef?.trim()) return plainTypeOf(engine, logic.typeRef);
  if (body.typeRef?.trim()) return plainTypeOf(engine, body.typeRef);
  const oneValue = body.kind === 'decisionTable' && body.outputs.length === 1 && ['UNIQUE', 'ANY', 'FIRST', 'PRIORITY'].includes(body.hitPolicy);
  return oneValue ? plainTypeOf(engine, body.outputs[0].typeRef) : undefined;
}

/**
 * The type that a calculation surely gives (or null), as the engine runs it: boolean for a comparison, a test
 * (between, in, instance of) or a quantifier (every, some), number for a count, and the checked result type of a
 * BKM of the model (see resultTypeOf). Else undefined. The typeRef of the input expression does not tell it: the
 * engine does not check that type, so a calculation can give another type.
 */
function sureTypeOf(engine: EngineImpl, text: string, parameters: Map<string, string | undefined>): string | undefined {
  const root = engine.compile(text, 'expression').node;
  // 'null': the part gives only null. It fits each type, because null is not a value of a type in the proof.
  const sure = (n: Node): string | undefined => {
    switch (n.type) {
      case 'num':
        return 'number';
      case 'str':
        return 'string';
      case 'bool':
      case 'between':
      case 'in':
      case 'instanceOf':
      case 'quantified':
        return 'boolean';
      case 'null':
        return 'null';
      case 'name':
      case 'path': {
        // a value of the model whose type the engine checks: input data, a decision, a parameter or a field of them
        const type = typeOfPath(engine, text.slice(n.start, n.end), parameters);
        if (typeof type === 'string' || !type) return type;
        if (type.list) return 'list';
        return type.item.components.length ? undefined : plainTypeOf(type.unit, type.item.typeRef);
      }
      case 'neg':
        return NUMBERS.has(sure(n.expr) ?? '') ? 'number' : undefined;
      case 'binary': {
        if (['=', '!=', '<', '<=', '>', '>=', 'and', 'or'].includes(n.op)) return 'boolean';
        const sides = [sure(n.left), sure(n.right)];
        if (sides.every((t) => t === 'null' || NUMBERS.has(t ?? ''))) return 'number';
        return n.op === '+' && sides.every((t) => t === 'null' || t === 'string') ? 'string' : undefined;
      }
      case 'if': {
        const [a, b] = [sure(n.then), sure(n.else)];
        if (a === 'null') return b;
        if (b === 'null' || a === b) return a;
        return NUMBERS.has(a ?? '') && NUMBERS.has(b ?? '') ? 'number' : undefined;
      }
      case 'call': {
        if (n.fn.type !== 'name') return undefined;
        const key = normalizeName(n.fn.name);
        if (parameters.has(key)) return undefined;
        const e = engine.byName.get(key);
        if (e) return e.kind === 'bkm' ? resultTypeOf(engine, e) : undefined;
        if (modelHas(engine, n.fn.name, parameters)) return undefined;
        return NUMBER_CALLS.has(n.fn.name) ? 'number' : BOOLEAN_CALLS.has(n.fn.name) ? 'boolean' : undefined;
      }
      default:
        return undefined;
    }
  };
  const type = root && sure(root);
  return type === 'null' ? undefined : type;
}

const NOT_FIXED = Symbol('not fixed');

/** The functions that give a fixed value when they get fixed text, for example date("2026-01-01"). */
const FIXED_CALLS = new Set(['date', 'time', 'date and time', 'duration']);

/**
 * True when the name can mean something else than the function of FEEL: a parameter of the BKM of the table, or an
 * element of the model (or of a model that it imports with no import name).
 */
function modelHas(engine: EngineImpl, name: string, parameters: Map<string, unknown>): boolean {
  const key = normalizeName(name);
  return parameters.has(key) || engine.byName.has(key) || engine.links.some((l) => l.name === '' && !!l.unit?.byName.has(key));
}

/**
 * True for a FEEL expression that gives the same value each time, with no input: literals, lists and contexts of
 * them, calculations on them (1 + 0), and date, time and duration of fixed text. Not a name, a loop, the clock
 * (today(), now()) or a function that the model can give another meaning (a BKM or a parameter named date).
 */
function isFixed(engine: EngineImpl, n: Node, parameters: Map<string, unknown>): boolean {
  switch (n.type) {
    case 'num':
    case 'str':
    case 'bool':
    case 'null':
    case 'temporal':
      return true;
    case 'neg':
      return isFixed(engine, n.expr, parameters);
    case 'list':
      return n.items.every((x) => isFixed(engine, x, parameters));
    case 'context':
      return n.entries.every((e) => isFixed(engine, e.value, parameters));
    case 'binary':
      return isFixed(engine, n.left, parameters) && isFixed(engine, n.right, parameters);
    case 'call':
      return n.fn.type === 'name' && FIXED_CALLS.has(n.fn.name) && !modelHas(engine, n.fn.name, parameters) && !n.names && n.args.every((a) => a.type === 'str');
    default:
      return false;
  }
}

/**
 * The value of an output cell that is a fixed value (see isFixed) and gives no problem, such as 1 or "high", fitted
 * to the type of its output column as the engine does when it runs the table ([1] for a number is 1). Else
 * NOT_FIXED: also when the value does not fit the type (the engine makes it null), or when the check of the type
 * reads the clock (such as allowed values >= today()).
 */
function fixedValue(engine: EngineImpl, text: string, parameters: Map<string, unknown>, typeRef: string | undefined): FeelValue | typeof NOT_FIXED {
  const c = engine.compile(text, 'expression');
  if (!c.node || !isFixed(engine, c.node, parameters)) return NOT_FIXED;
  const r = evaluateFeel(text);
  if (r.issues.length) return NOT_FIXED;
  let clock = false;
  const rt = new Runtime(() => {
    clock = true;
    return new Date();
  });
  rt.resolveType = (name) => (engine.lookupType(name) ? (v) => engine.mismatch(v, name, rt, 0, true) === undefined : undefined);
  const fit = engine.fitValue(r.value, typeRef, rt);
  return 'value' in fit && !clock ? fit.value : NOT_FIXED;
}

/**
 * The outputs of each rule of the decision table of a decision or a BKM that are fixed values, such as 1, 1 + 0,
 * "high" or date("2026-01-01"): `{ value }`, or undefined for an output that needs an input, reads the clock or
 * gives a problem. The gap check and `dmn prove` compare the outputs of hit policy ANY with it, by value, as the
 * engine does when it runs the table. Undefined when the element has no decision table.
 */
export function fixedOutputs(model: DmnModel, elementId: string, options: EngineOptions = {}): ({ value: FeelValue } | undefined)[][] | undefined {
  const engine = new EngineImpl(model, options);
  const found = tableOf(engine, elementId);
  if (!found) return undefined;
  return found.table.rules.map((rule) =>
    rule.outputEntries.map((o, k) => {
      const v = fixedValue(engine, o.text, found.parameters, found.table.outputs[k]?.typeRef);
      return v === NOT_FIXED ? undefined : { value: v };
    }),
  );
}

/** The decision table of a decision or a BKM, with the parameters of the BKM and their types. */
function tableOf(engine: EngineImpl, elementId: string): { table: DecisionTable; parameters: Map<string, string | undefined> } | undefined {
  const element = engine.find(elementId);
  const parameters = new Map<string, string | undefined>();
  if (element?.kind === 'decision' && element.expression?.kind === 'decisionTable') return { table: element.expression, parameters };
  if (element?.kind === 'bkm' && element.encapsulatedLogic?.body?.kind === 'decisionTable') {
    element.encapsulatedLogic.parameters.forEach((p) => parameters.set(normalizeName(p.name), p.typeRef));
    return { table: element.encapsulatedLogic.body, parameters };
  }
  return undefined;
}

/**
 * What the gap check knows about the input columns of the decision table of a decision or a BKM: the simple type,
 * the allowed values (of the column and of its type, also from an imported model), and if the values are whole
 * numbers or never below 0. `dmn prove` uses it, so that its proofs make the same assumptions as the check.
 * Undefined when the element has no decision table.
 */
export function tableColumns(model: DmnModel, elementId: string, options: EngineOptions = {}): TableColumn[] | undefined {
  const engine = new EngineImpl(model, options);
  const found = tableOf(engine, elementId);
  if (!found) return undefined;
  return found.table.inputs.map((input, c) => {
    const text = input.expression.text.trim();
    const allowed = allowedOf(engine, input, found.parameters);
    // A calculation, such as count(Items), has no type of its own. The typeRef of the input expression does not
    // give it: the engine does not check that type. Only a calculation whose type is sure gets one.
    const baseType = allowed.baseType ?? sureTypeOf(engine, input.expression.text, found.parameters);
    const domain = domainOf(engine, input.expression.text, found.parameters.keys());
    return {
      title: text || input.label || `Input ${c + 1}`,
      text,
      ...(baseType ? { baseType } : {}),
      allowed: allowed.allowedTexts,
      min0: domain.min0,
      whole: domain.whole,
      source: sourceOf(engine, input.expression.text, found.parameters),
    };
  });
}

/** `options.imports` gives the imported models, for a table that reads values or types of an imported model. */
export function analyzeTable(model: DmnModel, elementId: string, options: EngineOptions = {}): TableAnalysis {
  const engine = new EngineImpl(model, options);
  const found = tableOf(engine, elementId);
  if (!found) return unknown('This element has no decision table.');
  const { table, parameters } = found;
  if (!table.rules.length) return { status: 'problems', summary: 'The table has no rules', gaps: [{ description: 'The table has no rules, so no input gives a result.', example: {}, cells: table.inputs.map(() => '-') }], overlaps: [] };

  const rt = new Runtime();
  rt.muted++;
  const empty = new Scope({});

  // Parse every input cell.
  const cells: (Node | undefined)[][] = [];
  for (let r = 0; r < table.rules.length; r++) {
    const row: (Node | undefined)[] = [];
    for (let c = 0; c < table.inputs.length; c++) {
      const text = table.rules[r].inputEntries[c]?.text ?? '';
      const compiled = engine.compile(text, 'unaryTests');
      if (!compiled.node) return unknown(`Rule ${r + 1}, input column ${c + 1} has a syntax error.`);
      if (!isStatic(compiled.node)) return unknown(`Rule ${r + 1}, input column ${c + 1} ("${text.trim()}") uses other values, so the check cannot know when it matches.`);
      row.push(compiled.node.type === 'any' ? undefined : compiled.node);
    }
    cells.push(row);
  }

  // Build the regions of each column.
  const columns: Column[] = [];
  // Allowed values that the check cannot use. A gap or an overlap can then be outside of what is allowed.
  const notUsed: string[] = [];
  for (let c = 0; c < table.inputs.length; c++) {
    const input = table.inputs[c];
    const title = input.expression.text.trim() || input.label || `Input ${c + 1}`;
    const points: FeelValue[] = [];
    for (const row of cells) if (row[c]) limits(row[c]!, rt, points);

    const { allowedTexts, baseType } = allowedOf(engine, input, parameters);
    const allowed: Node[] = [];
    const allowedPoints: FeelValue[] = [];
    for (const text of allowedTexts) {
      const compiled = engine.compile(text, 'unaryTests');
      if (compiled.node && isStatic(compiled.node)) {
        allowed.push(compiled.node);
        limits(compiled.node, rt, allowedPoints);
      } else if (!notUsed.length) {
        notUsed.push(`The allowed values of input column ${c + 1} ("${title}") are "${text.trim().replace(/\s+/g, ' ')}". ${compiled.node ? 'They use other values' : 'They have a syntax error'}, so the check cannot tell if a gap or an overlap is inside the allowed values.`);
      }
    }
    // A count is never below 0 and is a whole number: the check then does not try -1 or 7.5.
    const domain = domainOf(engine, input.expression.text, parameters.keys());
    const numbers = points.length > 0 && points.every((p) => typeof p === 'number');
    const min0 = domain.min0 && numbers;
    const whole = domain.whole && numbers;
    const all = [...points, ...allowedPoints, ...(min0 ? [0 as FeelValue] : [])];
    const kinds = new Set(all.map((p) => typeOf(p)));
    if (kinds.size > 1) return unknown(`Input column ${c + 1} ("${title}") mixes values of different types (${[...kinds].join(', ')}).`);
    const kind = kinds.size ? [...kinds][0] : baseType === 'boolean' ? 'boolean' : undefined;

    let samples: Sample[] = [];
    const hollow = new Set<number>();
    let columnKind: Column['kind'] = 'any';
    const distinct: FeelValue[] = [];
    for (const p of all) if (!distinct.some((d) => feelEquals(d, p) === true)) distinct.push(p);

    if (kind === undefined) {
      // No cell gives a value to make regions from. That is fine when every cell is "-" (any value).
      // A cell that tests only for null leaves all other values untested, so the check cannot answer.
      if (cells.some((row) => row[c]))
        return unknown(`Input column ${c + 1} ("${title}") has a test with no fixed value to compare with (for example null). The check cannot make test values for it.`);
      samples = [{ value: null, slot: 0, label: 'any value' }];
    } else if (kind === 'boolean') {
      columnKind = 'set';
      samples = [true, false].map((value, slot) => ({ value, slot, label: String(value) }));
    } else if (kind === 'string') {
      // Texts are checked as a set of separate values. A test that puts texts in order (< "m", ["a".."f"])
      // cuts the texts into regions that this check does not sample, so it must not say that the table is complete.
      const ordered = (n: Node): boolean =>
        n.type === 'range' || (n.type === 'unaryCmp' && n.op !== '=' && n.op !== '!=') || (n.type === 'unaryTests' && n.tests.some(ordered)) || (n.type === 'list' && n.items.some(ordered));
      if (cells.some((row) => row[c] && ordered(row[c]!)) || allowed.some(ordered))
        return unknown(`Input column ${c + 1} ("${title}") compares text with <, > or a range. The check works with text only as separate values.`);
      columnKind = 'set';
      samples = distinct.map((value, slot) => ({ value, slot, label: formatValue(value) }));
      // Other text is possible too, unless the allowed values are a plain list of texts ("a", "b").
      // A constraint such as not("x") allows many texts that are not written anywhere.
      const plainList = (n: Node): boolean => n.type === 'str' || (n.type === 'list' && n.items.every(plainList)) || (n.type === 'unaryTests' && !n.negate && n.tests.every(plainList));
      if (!allowed.length || !allowed.some(plainList)) {
        let other = '(other)';
        while (distinct.includes(other)) other += '*';
        samples.push({ value: other, slot: samples.length, label: 'any other value' });
      }
    } else if (kind === 'number' || kind === 'date') {
      // The values between the limits are made with ordinary numbers. A limit with more than 15 digits
      // cannot be sampled that way, so the check does not say that such a table is complete.
      if (kind === 'number' && distinct.some((p) => typeof p !== 'number'))
        return unknown(`Input column ${c + 1} ("${title}") uses a number with more than 15 digits. The check cannot make test values around it.`);
      // The same for a very large number: there, the number plus 1 is the number itself.
      if (kind === 'number' && distinct.some((p) => typeof p === 'number' && (p + 1 === p || p - 1 === p)))
        return unknown(`Input column ${c + 1} ("${title}") uses a very large number. The check cannot make test values around it.`);
      columnKind = 'ordered';
      distinct.sort((a, b) => feelCompare(a, b) ?? 0);
      // For whole numbers: the next whole number above or below a limit, and a region with no whole number in it is left out.
      const up = (p: FeelValue) => (whole && typeof p === 'number' ? Math.floor(p) + 1 : beyond(p, 1));
      const down = (p: FeelValue) => (whole && typeof p === 'number' ? Math.ceil(p) - 1 : beyond(p, -1));
      const inside = (p: FeelValue, q: FeelValue): FeelValue | undefined => {
        if (!(whole && typeof p === 'number' && typeof q === 'number')) return between(p, q);
        const mid = Math.max(Math.floor((p + q) / 2), Math.floor(p) + 1);
        return mid < q ? mid : undefined;
      };
      const below = down(distinct[0]);
      if (below !== undefined) samples.push({ value: below, slot: 0, label: `< ${formatValue(distinct[0])}` });
      distinct.forEach((p, k) => {
        if (whole && typeof p === 'number' && !Number.isInteger(p)) hollow.add(2 * k + 1);
        else samples.push({ value: p, slot: 2 * k + 1, label: formatValue(p) });
        const next = k + 1 < distinct.length ? inside(p, distinct[k + 1]) : up(p);
        if (next !== undefined)
          samples.push({ value: next, slot: 2 * k + 2, label: k + 1 < distinct.length ? `(${formatValue(p)}..${formatValue(distinct[k + 1])})` : `> ${formatValue(p)}` });
        else if (whole) hollow.add(2 * k + 2);
      });
      if (min0) samples = samples.filter((s) => typeof s.value === 'number' && s.value >= 0);
    } else {
      return unknown(`Input column ${c + 1} ("${title}") uses values of type ${kind}. The check works with numbers, dates, text and true or false.`);
    }
    if (allowed.length) samples = samples.filter((s) => allowed.every((a) => evaluateTests(a, s.value, empty, rt) === true));
    if (!samples.length) return unknown(`Input column ${c + 1} ("${title}") has no value that its type allows.`);
    columns.push({ title, kind: columnKind, samples, points: distinct, hollow, source: sourceOf(engine, input.expression.text, parameters), min0: min0 && columnKind === 'ordered' });
  }

  let total = 1;
  for (const col of columns) total *= col.samples.length;
  if (total > MAX_COMBINATIONS) return unknown(`The table has too many combinations of input regions to check (${total}).`);

  // Which rule matches which region of each column?
  const hit: boolean[][][] = cells.map((row) =>
    row.map((cell, c) => columns[c].samples.map((s) => (cell ? evaluateTests(cell, s.value, empty, rt) === true : true))),
  );

  type Box = { sets: Set<number>[]; first: number[] };
  const gapBoxes: Box[] = [];
  const overlapBoxes = new Map<string, { rules: number[]; boxes: Box[] }>();
  const index = columns.map(() => 0);
  for (let n = 0; n < total; n++) {
    const matched: number[] = [];
    for (let r = 0; r < cells.length; r++) {
      let ok = true;
      for (let c = 0; c < columns.length && ok; c++) ok = hit[r][c][index[c]];
      if (ok) matched.push(r);
    }
    if (matched.length !== 1) {
      const box: Box = { sets: index.map((i) => new Set([i])), first: [...index] };
      if (matched.length === 0) gapBoxes.push(box);
      else {
        const key = matched.join(',');
        if (!overlapBoxes.has(key)) overlapBoxes.set(key, { rules: matched, boxes: [] });
        overlapBoxes.get(key)!.boxes.push(box);
      }
    }
    for (let c = columns.length - 1; c >= 0; c--) {
      if (++index[c] < columns[c].samples.length) break;
      index[c] = 0;
    }
  }

  /** The slot of the next region that holds a value: a region with no whole number in it does not break a range. */
  const next = (col: Column, slot: number): number => {
    let n = slot + 1;
    while (col.hollow.has(n)) n++;
    return n;
  };

  /** The lowest region of a column. For a column that is never below 0 that is the region of 0 itself. */
  const lowSlot = (col: Column): number => (col.min0 && col.samples.length ? col.samples[0].slot : 0);

  /** Joins boxes that differ in one column only, so that the report is short. */
  const merge = (boxes: Box[]): Box[] => {
    let list = boxes;
    for (let c = 0; c < columns.length; c++) {
      const groups = new Map<string, Box>();
      for (const b of list) {
        const key = b.sets.map((s, i) => (i === c ? '' : [...s].sort((x, y) => x - y).join('.'))).join('|');
        const g = groups.get(key);
        if (g) b.sets[c].forEach((x) => g.sets[c].add(x));
        else groups.set(key, b);
      }
      list = [...groups.values()];
    }
    return list;
  };

  const describeColumn = (col: Column, set: Set<number>): string | undefined => {
    if (set.size === col.samples.length) return undefined;
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== 'ordered') return `${col.title} = ${picked.map((s) => s.label).join(' or ')}`;
    // Join neighbouring regions into ranges.
    const runs: Sample[][] = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k: number) => formatValue(col.points[k]);
    const text = runs.map((run) => {
      const a = run[0].slot;
      const b = run[run.length - 1].slot;
      if (a === b && a % 2) return `= ${point((a - 1) / 2)}`;
      const noLow = a <= lowSlot(col);
      const noHigh = b === lastSlot;
      const low = a % 2 ? { op: '>=', open: '[', k: (a - 1) / 2 } : { op: '>', open: '(', k: a / 2 - 1 };
      const high = b % 2 ? { op: '<=', close: ']', k: (b - 1) / 2 } : { op: '<', close: ')', k: b / 2 };
      if (noLow && noHigh) return 'any value';
      if (noLow) return `${high.op} ${point(high.k)}`;
      if (noHigh) return `${low.op} ${point(low.k)}`;
      return `in ${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
    });
    return `${col.title} ${text.join(' or ')}`;
  };

  /** The region of one column as the text of a table cell. */
  const cellOf = (col: Column, set: Set<number>): string => {
    if (set.size === col.samples.length) return '-';
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== 'ordered') {
      const named = picked.filter((s) => s.label !== 'any other value').map((s) => s.label);
      if (named.length === picked.length) return named.join(', ');
      const others = col.samples.filter((s) => s.label !== 'any other value' && !picked.includes(s)).map((s) => s.label);
      return others.length ? `not(${others.join(', ')})` : '-';
    }
    const runs: Sample[][] = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k: number) => formatValue(col.points[k]);
    return runs
      .map((run) => {
        const a = run[0].slot;
        const b = run[run.length - 1].slot;
        if (a === b && a % 2) return point((a - 1) / 2);
        const low = a % 2 ? { op: '>=', open: '[', k: (a - 1) / 2 } : { op: '>', open: '(', k: a / 2 - 1 };
        const high = b % 2 ? { op: '<=', close: ']', k: (b - 1) / 2 } : { op: '<', close: ')', k: b / 2 };
        if (a <= lowSlot(col) && b === lastSlot) return '-';
        if (a <= lowSlot(col)) return `${high.op} ${point(high.k)}`;
        if (b === lastSlot) return `${low.op} ${point(low.k)}`;
        return `${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
      })
      .join(', ');
  };
  const cellsOf = (box: Box): string[] => columns.map((col, c) => cellOf(col, box.sets[c]));

  const describe = (box: Box): string => {
    const parts = columns.map((col, c) => describeColumn(col, box.sets[c])).filter((p): p is string => !!p);
    return parts.length ? parts.join(' and ') : 'any input';
  };
  const example = (box: Box): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    columns.forEach((col, c) => {
      let s = col.samples[box.first[c]];
      // For a count, a value above 0 is the better example when the region has one: "2 vehicles", not "0 vehicles".
      if (col.min0) s = [...box.sets[c]].sort((x, y) => x - y).map((i) => col.samples[i]).find((x) => typeof x.value === 'number' && x.value > 0) ?? s;
      if (col.kind !== 'any' && s.label !== 'any other value') out[col.title] = toJson(s.value);
    });
    return out;
  };

  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  // A table that collects (COLLECT with no aggregation, RULE ORDER, OUTPUT ORDER) gives an empty list when no rule
  // matches, and COLLECT with COUNT gives 0. That is a result, not a missing one: such a place is a remark, not a gap.
  const collects = table.hitPolicy === 'RULE ORDER' || table.hitPolicy === 'OUTPUT ORDER' || (table.hitPolicy === 'COLLECT' && !table.aggregation);
  const counts = table.hitPolicy === 'COLLECT' && table.aggregation === 'COUNT';
  const emptyGives = collects ? 'an empty list' : counts ? '0' : '';
  const noMatch = hasDefault ? [] : merge(gapBoxes);
  const gaps = emptyGives ? [] : noMatch.map((b) => ({ description: `No rule matches when ${describe(b)}.`, example: example(b), cells: cellsOf(b) }));
  const emptyResults = emptyGives ? noMatch.map((b) => ({ description: `No rule matches when ${describe(b)}. The table gives ${emptyGives}.`, example: example(b), cells: cellsOf(b) })) : [];

  // Hit policy ANY: do the rules give the same output? A fixed output (such as 1, 1 + 0 or "high") counts by its
  // value, as the engine compares them when it runs the table. Other outputs count by their text.
  // Only the rules of a place where rules match together need it, so the values are made when they are needed.
  const outputValues = new Map<number, (FeelValue | typeof NOT_FIXED)[]>();
  const valuesOf = (r: number) => {
    if (!outputValues.has(r)) outputValues.set(r, table!.rules[r].outputEntries.map((o, k) => fixedValue(engine, o.text, parameters, table!.outputs[k]?.typeRef)));
    return outputValues.get(r)!;
  };
  const sameOutputs = (a: number, b: number) =>
    table!.rules[a].outputEntries.every((o, k) => {
      const x = valuesOf(a)[k];
      const y = valuesOf(b)[k];
      if (x !== NOT_FIXED && y !== NOT_FIXED) return feelEquals(x, y) === true;
      return o.text.trim() === (table!.rules[b].outputEntries[k]?.text.trim() ?? '');
    });
  const differ = (rules: number[]) => rules.some((r) => !sameOutputs(rules[0], r));
  const overlaps: TableAnalysis['overlaps'] = [];
  const policy = table.hitPolicy;
  if (policy === 'UNIQUE' || policy === 'ANY') {
    for (const group of overlapBoxes.values()) {
      const conflict = differ(group.rules);
      if (policy === 'ANY' && !conflict) continue;
      for (const b of merge(group.boxes)) {
        const rules = group.rules.map((r) => r + 1);
        const names = rules.length === 2 ? `Rules ${rules[0]} and ${rules[1]} both match` : `Rules ${rules.slice(0, -1).join(', ')} and ${rules[rules.length - 1]} all match`;
        overlaps.push({ rules: group.rules, conflict, description: `${names} when ${describe(b)}${conflict ? ', and they give different outputs' : ''}.`, example: example(b), cells: cellsOf(b) });
      }
    }
  }

  // Overlaps that the hit policy allows: more than one rule matches, and the policy says what the result is.
  // They are not problems, but "no overlaps" would be wrong: the check says that they are there.
  const allowed = policy === 'UNIQUE' ? 0 : [...overlapBoxes.values()].filter((g) => policy !== 'ANY' || !differ(g.rules)).length;
  const how: Record<string, string> = {
    ANY: 'the rules that match together give the same output',
    FIRST: 'the first rule that matches gives the result',
    PRIORITY: 'the output that comes first in the list of output values gives the result',
    COLLECT: 'the outputs of all rules that match are collected',
    'RULE ORDER': 'the outputs of all rules that match come in the order of the rules',
    'OUTPUT ORDER': 'the outputs of all rules that match come in the order of the output values',
  };
  const decides = how[policy] ?? 'the hit policy says what the result is';
  // When the allowed values of a column could not be used, a place where rules match together can be outside of them:
  // then the check does not give a count, and the note says that it is not sure.
  const allowedPart = !allowed
    ? {}
    : notUsed.length
      ? { note: `More than one rule can match the same input values. Hit policy ${policy} allows that: ${decides}. ${notUsed[0].replace(/, so the check cannot tell.*$/, '')}, so the check does not know if such input values are allowed.` }
      : { allowedOverlaps: allowed, note: `For some input values more than one rule matches. Hit policy ${policy} allows that: ${decides}.` };

  // Without the allowed values a place with no rule could be about values that are not allowed: then the remarks are left out.
  const emptyPart = emptyResults.length && !notUsed.length
    ? { emptyResults: emptyResults.slice(0, MAX_REPORTED), emptyNote: `For some input values no rule matches. Hit policy ${policy}${counts ? ' with COUNT' : ''} then gives ${emptyGives}, which is a result. Add a rule only when such input values need an output.` }
    : {};
  // An example has a value for each column. A value of a computed column is not an input of the model, and the check
  // does not know if the logic behind it can give every combination: say so, and do not call it an input.
  const computed = columns.filter((c) => c.kind !== 'any' && c.source === 'computed').map((c) => c.title);
  const examplePart = computed.length
    ? {
        computedColumns: computed,
        exampleNote: `Each example gives one value for each column of the table. ${computed.length === 1 ? 'This column is' : 'These columns are'} computed from other values, not read from input data: ${computed.map((t) => `"${t}"`).join(', ')}. A value of a computed column is not an input of the model: to test an example, find input values that give it. The check looks at the table only, so it does not know if every such combination can happen.`,
      }
    : {};
  if (!gaps.length && !overlaps.length) {
    const remarks = 'emptyResults' in emptyPart;
    const first = remarks ? 'No gaps that matter' : 'No gaps';
    // the remarks have examples too: they say which columns are computed
    return { status: 'complete', summary: allowed ? `${first}. Overlaps are allowed` : first === 'No gaps' ? 'No gaps or overlaps' : first, ...allowedPart, ...emptyPart, ...(remarks ? examplePart : {}), gaps: [], overlaps: [] };
  }
  // Without the allowed values every problem here could be about values that are not allowed.
  if (notUsed.length) return unknown(notUsed[0]);
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const summary = [gaps.length ? count(gaps.length, 'gap') : '', overlaps.length ? count(overlaps.length, 'overlap') : ''].filter(Boolean).join(', ');
  return { status: 'problems', summary, ...allowedPart, ...emptyPart, ...examplePart, gaps: gaps.slice(0, MAX_REPORTED), overlaps: overlaps.slice(0, MAX_REPORTED) };
}

/**
 * The number limits of each input column of a decision of the model (since 1.28.0). The review of a change uses
 * them: it makes cases just below, on and just above a limit that the change moves. `numbers` is empty when a
 * cell of the column uses other values (a name) or compares with something that is not a number. `path` is set
 * when the column reads input data of the model itself: the name of the input data and its fields.
 */
export function tableLimits(model: DmnModel, elementId: string, options: EngineOptions = {}): TableLimits | undefined {
  const engine = new EngineImpl(model, options);
  const element = engine.find(elementId);
  if (element?.kind !== 'decision' || element.expression?.kind !== 'decisionTable') return undefined;
  const table = element.expression;
  const rt = new Runtime();
  rt.muted++;
  const none = new Map<string, string | undefined>();
  const columns = table.inputs.map((input, c) => {
    const text = input.expression.text.trim();
    const points: FeelValue[] = [];
    let fixed = true;
    for (const rule of table.rules) {
      const compiled = engine.compile(rule.inputEntries[c]?.text ?? '', 'unaryTests');
      if (!compiled.node || !isStatic(compiled.node)) fixed = false;
      else if (compiled.node.type !== 'any') limits(compiled.node, rt, points);
    }
    const numbers = fixed && points.every((p) => typeof p === 'number') ? [...new Set(points as number[])].sort((a, b) => a - b) : [];
    // the path of input data of this model: `Workload.RTO minutes` gives ["Workload", "RTO minutes"]
    let path: string[] | undefined;
    const compiled = engine.compile(text, 'expression');
    let n: Node | undefined = compiled.node;
    const fields: string[] = [];
    while (n?.type === 'path') {
      fields.unshift(n.name);
      n = n.expr;
    }
    const head = n?.type === 'name' ? engine.byName.get(n.name) : undefined;
    if (head?.kind === 'inputData' && model.drgElements.some((e) => e.id === head.id)) path = [head.name, ...fields];
    return { text, ...(input.label ? { label: input.label } : {}), numbers, whole: domainOf(engine, text).whole, ...(path ? { path } : {}), source: sourceOf(engine, text, none) };
  });
  return { hitPolicy: table.hitPolicy, columns };
}
