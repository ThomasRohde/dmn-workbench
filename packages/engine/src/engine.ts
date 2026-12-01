/**
 * The decision engine: evaluates the decisions of a model for a set of input values.
 * It walks the decision requirements graph, evaluates decision tables, FEEL expressions,
 * BKMs and the other boxed expressions, and says why each result came out.
 */
import type {
  BusinessKnowledgeModel,
  Decision,
  DecisionService,
  DecisionTable,
  DmnModel,
  DrgElement,
  Expression,
  FunctionDefinition,
  InputData,
  Issue,
  ItemDefinition,
  TableOutput,
} from './model';
import type { DecisionResult, EvaluateOptions, EvaluationResult, InputValues, InvocationTrace, TableTrace } from './api';
import { Compiled, FeelMode, NameSet, compile, safely, warningToIssue } from './feel';
import { Runtime, Scope, Warning, evaluate, evaluateTests } from './feel/interp';
import { findUnknownNames } from './feel/names';
import { Num, isNum, numAdd, parseNum } from './feel/decimal';
import { parseDmn } from './dmn-read';
import { DMN16 } from './dmn-write';
import { XmlElement, el, isElement, writeXml } from './xml';
import { normalizeName } from './feel/parser';
import {
  FeelContext,
  FeelDate,
  FeelDateTime,
  FeelDTDuration,
  FeelFunction,
  FeelTime,
  FeelValue,
  FeelYMDuration,
  feelCompare,
  feelEquals,
  formatValue,
  fromJson,
  isContext,
  parseDate,
  parseDateTime,
  parseDuration,
  parseTime,
  roundNumber,
  toJson,
  typeOf,
} from './feel/values';

type Where = Pick<Issue, 'elementId' | 'elementName' | 'cell'>;
type StampedWarning = Warning & { where?: Where; source?: string };

const SIMPLE_TYPES: Record<string, string> = {
  number: 'number',
  string: 'string',
  boolean: 'boolean',
  date: 'date',
  time: 'time',
  'date and time': 'date and time',
  dateTime: 'date and time',
  'days and time duration': 'days and time duration',
  dayTimeDuration: 'days and time duration',
  'years and months duration': 'years and months duration',
  yearMonthDuration: 'years and months duration',
};

const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const ruleNumbers = (rules: number[]) => list(rules.map((r) => String(r + 1)));

export interface Engine {
  readonly model: DmnModel;
  /**
   * Evaluates decisions. `inputs` gives a value for each input data element, by name (or id).
   * `decisions` names the decisions to evaluate (name or id). Without it, all decisions are evaluated.
   */
  evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult;
  /** Checks the model without input values: syntax, links, names, table shape. */
  validate(): Issue[];
  /** The input data elements that a decision needs, directly or through other decisions. */
  inputsOf(decision?: string): InputData[];
  /**
   * Calls a BKM or decision service with arguments (a list, or values by parameter name).
   * `inputs` gives input data values, for a BKM that needs them through a decision service.
   */
  invoke(name: string, args: unknown[] | Record<string, unknown>, inputs?: InputValues): { value: FeelValue; json: unknown; issues: Issue[]; invocations: InvocationTrace[] };
}

export function createEngine(model: DmnModel, options: EvaluateOptions = {}): Engine {
  return new EngineImpl(model, options);
}

/**
 * All names of a model that FEEL text can use: elements, fields of types, parameters, and the keys of
 * context literals. Pass them as `names` to `checkFeel`, so that names with spaces are read correctly.
 */
export function modelNames(model: DmnModel): string[] {
  return new EngineImpl(model, {}).names.names;
}

export function validateModel(model: DmnModel): Issue[] {
  return new EngineImpl(model, {}).validate();
}

export class EngineImpl implements Engine {
  byId = new Map<string, DrgElement>();
  byName = new Map<string, DrgElement>();
  types = new Map<string, ItemDefinition>();
  names: NameSet;

  constructor(public model: DmnModel, public options: EvaluateOptions) {
    const names = new Set<string>();
    for (const e of model.drgElements) {
      this.byId.set(e.id, e);
      const name = normalizeName(e.name);
      if (!this.byName.has(name)) this.byName.set(name, e);
      names.add(name);
      if (e.kind === 'bkm' && e.encapsulatedLogic) collectExpressionNames(e.encapsulatedLogic, names);
      if (e.kind === 'decision' && e.expression) collectExpressionNames(e.expression, names);
    }
    const addType = (t: ItemDefinition) => {
      names.add(t.name);
      t.components.forEach(addType);
    };
    for (const t of model.itemDefinitions) {
      this.types.set(t.name, t);
      addType(t);
    }
    this.names = new NameSet(names);
  }

  compile(text: string, mode: FeelMode): Compiled {
    return compile(text, mode, this.names);
  }

  find(ref: string): DrgElement | undefined {
    return this.byId.get(ref) ?? this.byName.get(normalizeName(ref));
  }

  decisions(): Decision[] {
    return this.model.drgElements.filter((e): e is Decision => e.kind === 'decision');
  }

  evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined));
    const issues: Issue[] = [];
    run.loadInputs(inputs ?? {}, issues);
    let targets: Decision[];
    if (decisions === undefined) targets = this.decisions();
    else {
      targets = [];
      for (const ref of Array.isArray(decisions) ? decisions : [decisions]) {
        const e = this.find(ref);
        if (e && e.kind === 'decision') targets.push(e);
        else issues.push({ severity: 'error', code: 'UNKNOWN_DECISION', message: `There is no decision with the name or id "${ref}" in this model.` });
      }
    }
    for (const d of targets) run.decision(d.id);
    const out: EvaluationResult = { ok: true, decisions: {}, values: {}, issues, invocations: run.invocations };
    for (const [id, r] of run.results) {
      out.decisions[id] = r;
      out.values[r.name] = r.json;
      issues.push(...r.issues);
    }
    out.ok = !issues.some((i) => i.severity === 'error');
    return out;
  }

  invoke(name: string, args: unknown[] | Record<string, unknown>, inputs: InputValues = {}): { value: FeelValue; json: unknown; issues: Issue[]; invocations: InvocationTrace[] } {
    const e = this.find(name);
    if (!e || (e.kind !== 'bkm' && e.kind !== 'decisionService'))
      return { value: null, json: null, issues: [{ severity: 'error', code: 'UNKNOWN_FUNCTION', message: `There is no BKM or decision service with the name or id "${name}" in this model.` }], invocations: [] };
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now! : undefined));
    const issues: Issue[] = [];
    run.loadInputs(inputs, issues);
    const fn = run.callable(e) as FeelFunction;
    const report = (code: string, message: string, path?: string) => issues.push({ severity: 'error', code, message, elementId: e.id, elementName: e.name, ...(path ? { path } : {}) });
    const typeOfParam = (i: number) => (e.kind === 'bkm' ? e.encapsulatedLogic?.parameters[i]?.typeRef : undefined);
    const list = Array.isArray(args) ? args : fn.parameters.map((p) => (args as Record<string, unknown>)[p]);
    const values = fn.parameters.map((p, i) => this.coerce(list[i], typeOfParam(i), p, report, run.rt));
    const value = fn.invoke(values);
    issues.push(...run.issuesSince(0, e));
    return { value, json: toJson(value), issues, invocations: run.invocations };
  }

  inputsOf(decision?: string): InputData[] {
    const seen = new Set<string>();
    const found = new Set<string>();
    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const e = this.byId.get(id);
      if (!e) return;
      if (e.kind === 'inputData') found.add(id);
      if (e.kind === 'decision') {
        for (const r of e.informationRequirements) visit(r.requiredInput ?? r.requiredDecision ?? '');
      }
    };
    if (decision === undefined) return this.model.drgElements.filter((e): e is InputData => e.kind === 'inputData');
    const start = this.find(decision);
    if (start) visit(start.id);
    return this.model.drgElements.filter((e): e is InputData => e.kind === 'inputData' && found.has(e.id));
  }

  // ------------------------------------------------------------ types

  /** Converts a JSON input value to the declared type. Reports values that do not fit. */
  coerce(v: unknown, typeRef: string | undefined, label: string, report: (code: string, message: string, path?: string) => void, rt: Runtime, depth = 0): FeelValue {
    if (v === null || v === undefined) return null;
    if (!typeRef || typeRef === 'Any' || depth > 20) return fromJson(v);
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return this.coerceSimple(v, simple, label, report);
    const item = this.types.get(typeRef);
    return item ? this.coerceItem(v, item, label, report, rt, depth, false) : fromJson(v);
  }

  private coerceItem(v: unknown, item: ItemDefinition, label: string, report: (code: string, message: string, path?: string) => void, rt: Runtime, depth: number, element: boolean): FeelValue {
    if (v === null || v === undefined) return null;
    if (item.isCollection && !element) {
      if (!Array.isArray(v)) {
        report('INPUT_TYPE', `The input "${label}" must be a list, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      return v.map((x, i) => this.coerceItem(x, item, `${label}[${i + 1}]`, report, rt, depth + 1, true));
    }
    let value: FeelValue;
    if (item.components.length) {
      if (typeof v !== 'object' || Array.isArray(v)) {
        report('INPUT_TYPE', `The input "${label}" must have the fields ${list(item.components.map((c) => c.name))}, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const ctx: FeelContext = {};
      const src = v as Record<string, unknown>;
      for (const c of item.components) ctx[c.name] = this.coerceItem(src[c.name], c, `${label}.${c.name}`, report, rt, depth + 1, false);
      value = ctx;
    } else value = this.coerce(v, item.typeRef, label, report, rt, depth + 1);
    if (value !== null) {
      for (const tests of [item.allowedValues, item.typeConstraint]) {
        if (!tests || !tests.text.trim()) continue;
        const c = this.compile(tests.text, 'unaryTests');
        if (!c.node) continue;
        rt.muted++;
        const ok = evaluateTests(c.node, value, new Scope({}), rt);
        rt.muted--;
        if (ok !== true) report('INPUT_NOT_ALLOWED', `The value ${formatValue(value)} is not allowed for "${label}". Allowed values: ${tests.text}.`, label);
      }
    }
    return value;
  }

  private coerceSimple(v: unknown, type: string, label: string, report: (code: string, message: string, path?: string) => void): FeelValue {
    const value = fromJson(v);
    const actual = typeOf(value);
    if (actual === type) return value;
    if (typeof value === 'string') {
      const s = value.trim();
      let parsed: FeelValue = null;
      switch (type) {
        case 'number':
          parsed = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? parseNum(s) : null;
          break;
        case 'boolean':
          parsed = s === 'true' ? true : s === 'false' ? false : null;
          break;
        case 'date':
          parsed = parseDate(s);
          break;
        // A time without seconds ("13:45", as a browser time field gives it) is accepted for input values.
        case 'time':
          parsed = parseTime(/^\d{2}:\d{2}(?![:\d])/.test(s) ? s.slice(0, 5) + ':00' + s.slice(5) : s);
          break;
        case 'date and time':
          parsed = parseDateTime(s.replace(/(T\d{2}:\d{2})(?![:\d])/, '$1:00'));
          break;
        case 'days and time duration':
        case 'years and months duration': {
          const d = parseDuration(s);
          parsed = d && typeOf(d) === type ? d : null;
          break;
        }
      }
      if (parsed !== null) return parsed;
    }
    if (type === 'date' && value instanceof FeelDateTime) return new FeelDate(value.year, value.month, value.day);
    if (type === 'date and time' && value instanceof FeelDate) return new FeelDateTime(value.year, value.month, value.day);
    const hint: Record<string, string> = {
      date: ' Write a date as "2026-01-31".',
      time: ' Write a time as "13:45:00".',
      'date and time': ' Write it as "2026-01-31T13:45:00".',
      'days and time duration': ' Write it as "P1DT2H".',
      'years and months duration': ' Write it as "P2Y6M".',
    };
    report('INPUT_TYPE', `The input "${label}" must be of type ${type}, but the value is ${formatValue(value)}.${hint[type] ?? ''}`, label);
    return null;
  }

  /** Says why a value does not fit a type, or returns undefined when it fits. */
  mismatch(value: FeelValue, typeRef: string | undefined, rt: Runtime, depth = 0): string | undefined {
    if (value === null || !typeRef || typeRef === 'Any' || depth > 20) return undefined;
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return typeOf(value) === simple ? undefined : `${formatValue(value)} is of type ${typeOf(value)}, not ${simple}`;
    const item = this.types.get(typeRef);
    return item ? this.itemMismatch(value, item, rt, depth, false) : undefined;
  }

  private itemMismatch(value: FeelValue, item: ItemDefinition, rt: Runtime, depth: number, element: boolean): string | undefined {
    if (value === null) return undefined;
    if (item.isCollection && !element) {
      if (!Array.isArray(value)) return `${formatValue(value)} is not a list`;
      for (const x of value) {
        const m = this.itemMismatch(x, item, rt, depth + 1, true);
        if (m) return m;
      }
      return undefined;
    }
    if (item.components.length) {
      if (!isContext(value)) return `${formatValue(value)} does not have the fields of ${item.name}`;
      for (const c of item.components) {
        const m = this.itemMismatch(value[c.name] ?? null, c, rt, depth + 1, false);
        if (m) return `field "${c.name}": ${m}`;
      }
      // no return here: a structure can have allowed values of its own (for example `?.age >= 18`)
    } else {
      const m = this.mismatch(value, item.typeRef, rt, depth + 1);
      if (m) return m;
    }
    for (const tests of [item.allowedValues, item.typeConstraint]) {
      if (!tests || !tests.text.trim()) continue;
      const c = this.compile(tests.text, 'unaryTests');
      if (!c.node) continue;
      rt.muted++;
      const ok = evaluateTests(c.node, value, new Scope({}), rt);
      rt.muted--;
      if (ok !== true) return `${formatValue(value)} is not one of the allowed values (${tests.text})`;
    }
    return undefined;
  }

  isCollectionType(typeRef: string | undefined): boolean {
    return !!typeRef && !!this.types.get(typeRef)?.isCollection;
  }

  // ------------------------------------------------------------ model check

  validate(): Issue[] {
    const issues: Issue[] = [];
    const add = (severity: Issue['severity'], code: string, message: string, e?: { id: string; name: string }, more: Partial<Issue> = {}) =>
      issues.push({ severity, code, message, ...(e ? { elementId: e.id, elementName: e.name } : {}), ...more });

    const ids = new Map<string, number>();
    const names = new Map<string, DrgElement[]>();
    for (const e of this.model.drgElements) {
      ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
      if (e.kind === 'knowledgeSource') continue;
      if (!e.name.trim()) add('error', 'NO_NAME', `A ${kindWord(e)} has no name.`, e);
      else names.set(normalizeName(e.name), [...(names.get(normalizeName(e.name)) ?? []), e]);
    }
    for (const [id, n] of ids) if (n > 1) add('error', 'DUPLICATE_ID', `The id "${id}" is used ${n} times. Each element needs its own id.`);
    for (const [name, els] of names) {
      if (els.length > 1) for (const e of els) add('error', 'DUPLICATE_NAME', `The name "${name}" is used by ${els.length} elements. Names must be different, because expressions refer to elements by name.`, e);
    }

    // Types
    const checkType = (typeRef: string | undefined, what: string, e?: { id: string; name: string }) => {
      if (typeRef && typeRef !== 'Any' && !SIMPLE_TYPES[typeRef] && !this.types.has(typeRef) && !typeRef.includes('.') && !/^(list|context|function|range)</.test(typeRef))
        add('warning', 'UNKNOWN_TYPE', `The type "${typeRef}" of ${what} is not defined in this model.`, e);
    };
    const typeNames = new Set<string>();
    const visitType = (t: ItemDefinition, top: boolean, path: string) => {
      const ref = { id: t.id, name: path };
      if (top) {
        if (typeNames.has(t.name)) add('error', 'DUPLICATE_NAME', `The type name "${t.name}" is used more than once.`, ref);
        typeNames.add(t.name);
        if (SIMPLE_TYPES[t.name]) add('error', 'DUPLICATE_NAME', `"${t.name}" is a built-in type. Give the type another name.`, ref);
      }
      checkType(t.typeRef, `type "${path}"`, ref);
      for (const tests of [t.allowedValues, t.typeConstraint]) {
        if (tests?.text.trim()) {
          const c = this.compile(tests.text, 'unaryTests');
          if (c.error) issues.push({ ...c.error, message: `Allowed values of type "${path}": ${c.error.message}`, elementId: t.id, elementName: path });
        }
      }
      t.components.forEach((c) => visitType(c, false, `${path}.${c.name}`));
    };
    this.model.itemDefinitions.forEach((t) => visitType(t, true, t.name));

    // Links and logic
    for (const e of this.model.drgElements) {
      if (e.kind === 'inputData') checkType(e.variable.typeRef, `input "${e.name}"`, e);
      if (e.kind !== 'decision' && e.kind !== 'bkm') continue;
      checkType(e.variable.typeRef, `${kindWord(e)} "${e.name}"`, e);
      const scope = new Set<string>();
      const link = (ref: string | undefined, kinds: DrgElement['kind'][], what: string) => {
        if (ref === undefined) return;
        if (ref.includes('#')) return; // element of an imported model
        const target = this.byId.get(ref);
        if (!target) add('error', 'BROKEN_LINK', `"${e.name}" has a requirement line to "${ref}", but there is no element with this id.`, e);
        else if (!kinds.includes(target.kind)) add('error', 'BROKEN_LINK', `"${e.name}" has ${what} to "${target.name}", but that is a ${kindWord(target)}.`, e);
        else scope.add(normalizeName(target.name));
      };
      if (e.kind === 'decision') {
        for (const r of e.informationRequirements) {
          link(r.requiredInput, ['inputData'], 'an input line');
          link(r.requiredDecision, ['decision'], 'a decision line');
          if (r.requiredInput === undefined && r.requiredDecision === undefined) add('error', 'BROKEN_LINK', `"${e.name}" has a requirement line without a target.`, e);
        }
      } else scope.add(normalizeName(e.name));
      for (const k of e.knowledgeRequirements) link(k.requiredKnowledge, ['bkm', 'decisionService'], 'a knowledge line');
      const expr = e.kind === 'decision' ? e.expression : e.encapsulatedLogic;
      if (!expr || (expr.kind === 'function' && !expr.body)) {
        add('warning', 'NO_LOGIC', `The ${kindWord(e)} "${e.name}" has no logic yet.`, e);
        continue;
      }
      this.checkExpression(expr, scope, e, issues);
    }

    // Cycles
    const state = new Map<string, number>();
    const visit = (id: string, path: string[]) => {
      const e = this.byId.get(id);
      if (!e || e.kind !== 'decision') return;
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const loop = [...path.slice(path.indexOf(e.name)), e.name];
        add('error', 'CYCLE', `There is a loop in the requirements: ${loop.join(' → ')}. A decision cannot need itself.`, e);
        return;
      }
      state.set(id, 1);
      for (const r of e.informationRequirements) if (r.requiredDecision) visit(r.requiredDecision, [...path, e.name]);
      state.set(id, 2);
    };
    for (const d of this.decisions()) visit(d.id, []);
    return issues;
  }

  private checkExpression(expr: Expression, scope: Set<string>, e: DrgElement, issues: Issue[]) {
    const where = { elementId: e.id, elementName: e.name };
    const check = (text: string, mode: FeelMode, cell: Issue['cell'] | undefined, names: Set<string>, emptyOk = true) => {
      if (!text.trim()) {
        if (!emptyOk) issues.push({ severity: 'warning', code: 'EMPTY_EXPRESSION', message: `"${e.name}" has an empty expression.`, ...where, ...(cell ? { cell } : {}) });
        return;
      }
      const c = this.compile(text, mode);
      if (c.error) {
        issues.push({ ...c.error, ...where, ...(cell ? { cell } : {}), message: `${cellLabel(cell)}${c.error.message}` });
        return;
      }
      for (const u of findUnknownNames(c.node!, (n) => names.has(n) || isBuiltinName(n))) {
        const target = this.byName.get(u.name);
        const hint = target ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : '';
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_NAME',
          message: `${cellLabel(cell)}The name "${u.name}" is not known here.${hint}`,
          ...where,
          ...(cell ? { cell } : {}),
          span: u.span,
          source: text,
        });
      }
    };
    const visit = (x: Expression, names: Set<string>) => {
      switch (x.kind) {
        case 'literal':
          check(x.text, 'expression', undefined, names, false);
          break;
        case 'decisionTable': {
          if (!x.outputs.length) issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `The decision table of "${e.name}" has no output column.`, ...where });
          if (x.outputs.length > 1 && x.outputs.some((o) => !o.name?.trim()))
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `The decision table of "${e.name}" has more than one output, so each output column needs a name.`, ...where });
          if (x.hitPolicy === 'COLLECT' && x.aggregation && x.outputs.length > 1)
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `Hit policy COLLECT with ${x.aggregation} works only with one output column.`, ...where });
          if ((x.hitPolicy === 'PRIORITY' || x.hitPolicy === 'OUTPUT ORDER') && !x.outputs.some((o) => o.outputValues?.text.trim()))
            issues.push({ severity: 'error', code: 'TABLE_SHAPE', message: `Hit policy ${x.hitPolicy} needs a list of output values on an output column. The order of the list is the priority.`, ...where });
          x.inputs.forEach((i, column) => {
            check(i.expression.text, 'expression', { column, part: 'inputExpression' }, names, false);
            if (i.inputValues) check(i.inputValues.text, 'unaryTests', { column, part: 'inputExpression' }, names);
          });
          x.outputs.forEach((o, column) => {
            if (o.outputValues) check(o.outputValues.text, 'unaryTests', { column, part: 'defaultOutput' }, names);
            if (o.defaultOutputEntry) check(o.defaultOutputEntry.text, 'expression', { column, part: 'defaultOutput' }, names);
          });
          x.rules.forEach((r, rule) => {
            if (r.inputEntries.length !== x.inputs.length || r.outputEntries.length !== x.outputs.length)
              issues.push({
                severity: 'error',
                code: 'TABLE_SHAPE',
                message: `Rule ${rule + 1} has ${r.inputEntries.length} input cells and ${r.outputEntries.length} output cells, but the table has ${x.inputs.length} input columns and ${x.outputs.length} output columns.`,
                ...where,
                cell: { rule, part: 'input' },
              });
            r.inputEntries.forEach((c, column) => check(c.text, 'unaryTests', { rule, column, part: 'input' }, names));
            r.outputEntries.forEach((c, column) => check(c.text, 'expression', { rule, column, part: 'output' }, names));
          });
          break;
        }
        case 'function': {
          if (x.functionKind && x.functionKind !== 'FEEL')
            issues.push({ severity: 'warning', code: 'UNSUPPORTED', message: `"${e.name}" is a ${x.functionKind} function. Only FEEL functions can be evaluated.`, ...where });
          const inner = new Set(names);
          x.parameters.forEach((p) => inner.add(normalizeName(p.name)));
          if (x.body) visit(x.body, inner);
          break;
        }
        case 'context': {
          const inner = new Set(names);
          for (const entry of x.entries) {
            if (entry.expression) visit(entry.expression, inner);
            if (entry.variable) inner.add(normalizeName(entry.variable.name));
          }
          break;
        }
        case 'invocation':
          if (x.callee) visit(x.callee, names);
          x.bindings.forEach((b) => b.expression && visit(b.expression, names));
          break;
        case 'list':
          x.items.forEach((i) => visit(i, names));
          break;
        case 'relation':
          x.rows.forEach((r) => r.cells.forEach((c) => visit(c, names)));
          break;
        case 'unsupported':
          if (!BOXED_KINDS.includes(x.elementName))
            issues.push({ severity: 'warning', code: 'UNSUPPORTED', message: `"${e.name}" uses a boxed "${x.elementName}" expression. It is kept in the file, but it cannot be evaluated yet.`, ...where });
          break;
      }
    };
    visit(expr, scope);
  }
}

import { BUILTINS } from './feel/builtins';
const isBuiltinName = (n: string) => Object.prototype.hasOwnProperty.call(BUILTINS, n);

const BOXED_KINDS = ['conditional', 'filter', 'for', 'some', 'every'];
const boxedCache = new WeakMap<XmlElement, Expression | null>();

/** Reads one part of a boxed conditional, filter or iterator (kept as raw XML in the model) as an expression. */
function boxedPart(xml: XmlElement, name: string): Expression | undefined {
  const holder = xml.children.find((c): c is XmlElement => isElement(c) && c.name === name);
  const inner = holder?.children.find(isElement);
  if (!inner) return undefined;
  if (!boxedCache.has(inner)) {
    const doc = el('definitions', { xmlns: DMN16.model, id: 'x', name: 'x', namespace: 'x' }, [el('decision', { id: 'd', name: 'd' }, [el('variable', { name: 'd' }), inner])]);
    const d = parseDmn(writeXml(doc)).model?.drgElements[0];
    boxedCache.set(inner, d && d.kind === 'decision' ? d.expression ?? null : null);
  }
  return boxedCache.get(inner) ?? undefined;
}

function kindWord(e: DrgElement): string {
  return { inputData: 'input data element', decision: 'decision', bkm: 'BKM', decisionService: 'decision service', knowledgeSource: 'knowledge source' }[e.kind];
}

function cellLabel(cell: Issue['cell'] | undefined): string {
  if (!cell) return '';
  const col = cell.column !== undefined ? `column ${cell.column + 1}` : '';
  switch (cell.part) {
    case 'input':
      return `Rule ${(cell.rule ?? 0) + 1}, input ${col}: `;
    case 'output':
      return `Rule ${(cell.rule ?? 0) + 1}, output ${col}: `;
    case 'inputExpression':
      return `Input ${col}: `;
    default:
      return `Output ${col}: `;
  }
}

/** Names that boxed expressions define (parameters, context entries, columns), so that the parser knows them. */
/**
 * Finds the keys of context literals in FEEL text, such as `{"recent claims": 1}` or `{net amount: 2}`.
 * Another expression can read such a key (`Profile.recent claims`), and the parser can only read a
 * name with spaces when it knows the name. So the keys of all expressions of the model are collected.
 */
function collectContextKeys(text: string, into: Set<string>) {
  if (!text.includes(':')) return;
  for (const m of text.matchAll(/"((?:[^"\\\n]|\\.)+)"\s*:/g)) into.add(m[1].replace(/\\(.)/g, '$1'));
  for (const m of text.matchAll(/[{,]\s*([\p{L}_][\p{L}\p{N}_]*(?:[ \t]+[\p{L}\p{N}_]+)+)\s*:/gu)) into.add(m[1]);
}

function collectExpressionNames(x: Expression, into: Set<string>) {
  switch (x.kind) {
    case 'literal':
      collectContextKeys(x.text, into);
      break;
    case 'function':
      x.parameters.forEach((p) => into.add(p.name));
      if (x.body) collectExpressionNames(x.body, into);
      break;
    case 'context':
      for (const e of x.entries) {
        if (e.variable) into.add(e.variable.name);
        if (e.expression) collectExpressionNames(e.expression, into);
      }
      break;
    case 'invocation':
      if (x.callee) collectExpressionNames(x.callee, into);
      for (const b of x.bindings) {
        into.add(b.parameter.name);
        if (b.expression) collectExpressionNames(b.expression, into);
      }
      break;
    case 'list':
      x.items.forEach((i) => collectExpressionNames(i, into));
      break;
    case 'relation':
      x.columns.forEach((c) => into.add(c.name));
      x.rows.forEach((r) => r.cells.forEach((c) => collectExpressionNames(c, into)));
      break;
    case 'decisionTable':
      x.outputs.forEach((o) => {
        if (o.name) into.add(o.name);
        if (o.defaultOutputEntry) collectContextKeys(o.defaultOutputEntry.text, into);
      });
      x.inputs.forEach((i) => collectContextKeys(i.expression.text, into));
      x.rules.forEach((r) => [...r.inputEntries, ...r.outputEntries].forEach((c) => collectContextKeys(c.text, into)));
      break;
    case 'unsupported': {
      const walk = (n: XmlElement) => {
        if (n.attributes.iteratorVariable) into.add(n.attributes.iteratorVariable);
        if (n.attributes.name) into.add(n.attributes.name);
        n.children.forEach((c) => (isElement(c) ? walk(c) : 'text' in c && collectContextKeys(c.text, into)));
      };
      walk(x.xml);
      break;
    }
  }
}

// ---------------------------------------------------------------- one evaluation run

class Run {
  inputs = new Map<string, FeelValue>();
  overrides = new Map<string, FeelValue>();
  results = new Map<string, DecisionResult>();
  private visiting: string[] = [];
  invocations: InvocationTrace[] = [];
  /** Problems of the graph itself (a broken link, a loop, a decision without logic), with the element they belong to. */
  structural: Issue[] = [];
  private caller: string | undefined;
  private functions = new Map<string, FeelValue>();
  private depth = 0;

  constructor(private engine: EngineImpl, public rt: Runtime) {
    rt.resolveType = (name) => (engine.types.has(name) ? (v) => engine.mismatch(v, name, rt) === undefined : undefined);
  }

  loadInputs(values: InputValues, issues: Issue[]) {
    const known = new Set<string>();
    for (const e of this.engine.model.drgElements) {
      if (e.kind !== 'inputData') continue;
      known.add(e.name);
      known.add(e.id);
      const raw = Object.prototype.hasOwnProperty.call(values, e.name) ? values[e.name] : values[e.id];
      const value = this.engine.coerce(
        raw,
        e.variable.typeRef,
        e.name,
        (code, message, path) => issues.push({ severity: 'error', code, message, elementId: e.id, elementName: e.name, ...(path ? { path } : {}) }),
        this.rt,
      );
      this.inputs.set(e.id, value);
    }
    for (const key of Object.keys(values)) {
      if (!known.has(key) && !this.engine.find(key))
        issues.push({ severity: 'warning', code: 'UNKNOWN_INPUT', message: `The input value "${key}" is not used: the model has no input data element with this name.` });
    }
  }

  /** Runs `fn` and marks the warnings it adds with the place they come from. */
  private at<T>(where: Where, source: string | undefined, fn: () => T): T {
    const start = this.rt.warnings.length;
    try {
      return fn();
    } finally {
      for (let i = start; i < this.rt.warnings.length; i++) {
        const w = this.rt.warnings[i] as StampedWarning;
        if (!w.where) {
          w.where = where;
          if (source !== undefined) w.source = source;
        }
      }
    }
  }

  issuesSince(start: number, self: DrgElement): Issue[] {
    const out: Issue[] = [];
    const seen = new Set<string>();
    for (const w of this.rt.warnings.slice(start) as StampedWarning[]) {
      const where = w.where ?? { elementId: self.id, elementName: self.name };
      let message = w.message;
      if (w.code === 'UNKNOWN_NAME') {
        const m = /^The name "(.*)" is not known here\.$/.exec(message);
        if (m && this.engine.byName.has(m[1])) message += ` Draw a requirement line from "${m[1]}" to "${where.elementName}".`;
      }
      if (where.cell) message = cellLabel(where.cell) + message;
      const issue = warningToIssue({ ...w, message }, where);
      const key = JSON.stringify([issue.code, issue.message, issue.elementId, issue.cell, issue.span]);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(issue);
      }
    }
    return out;
  }

  private feel(text: string, mode: FeelMode, where: Where): Compiled {
    const c = this.engine.compile(text, mode);
    if (c.error) this.at(where, text, () => this.rt.warn(c.error!.code, c.error!.message, c.error!.span));
    return c;
  }

  private expr(text: string, scope: Scope, where: Where): FeelValue {
    if (!text.trim()) return null;
    const c = this.feel(text, 'expression', where);
    return c.node ? this.at(where, text, () => safely(() => evaluate(c.node!, scope, this.rt), this.rt)) : null;
  }

  // ------------------------------------------------------------ DRG

  decision(id: string): FeelValue {
    if (this.overrides.has(id)) return this.overrides.get(id)!;
    const done = this.results.get(id);
    if (done) return done.value;
    const d = this.engine.byId.get(id) as Decision;
    const where: Where = { elementId: d.id, elementName: d.name };
    const result: DecisionResult = { id: d.id, name: d.name, value: null, json: null, issues: [] };
    if (this.visiting.includes(id)) return null;
    this.visiting.push(id);
    const structural: Issue[] = [];
    const vars: Record<string, FeelValue> = {};
    try {
      for (const r of d.informationRequirements) {
        const ref = r.requiredInput ?? r.requiredDecision;
        if (ref === undefined) continue;
        const target = this.engine.byId.get(ref);
        if (!target || (target.kind !== 'inputData' && target.kind !== 'decision')) {
          structural.push({
            severity: 'error',
            code: 'BROKEN_LINK',
            message: ref.includes('#')
              ? `"${d.name}" needs "${ref}" from another model. Imported models are not supported yet.`
              : `"${d.name}" has a requirement line to "${ref}", but there is no input or decision with this id.`,
            ...where,
          });
          continue;
        }
        if (target.kind === 'decision' && this.visiting.includes(ref)) {
          const loop = [...this.visiting.slice(this.visiting.indexOf(ref)), ref].map((x) => this.engine.byId.get(x)?.name ?? x);
          structural.push({ severity: 'error', code: 'CYCLE', message: `There is a loop in the requirements: ${loop.join(' → ')}. A decision cannot need itself.`, ...where });
          vars[normalizeName(target.name)] = null;
          continue;
        }
        vars[normalizeName(target.name)] = target.kind === 'inputData' ? (this.overrides.has(ref) ? this.overrides.get(ref)! : this.inputs.get(ref) ?? null) : this.decision(ref);
      }
      this.knowledge(d, vars, structural);
      const start = this.rt.warnings.length;
      let value: FeelValue = null;
      if (!d.expression) structural.push({ severity: 'error', code: 'NO_LOGIC', message: `The decision "${d.name}" has no logic yet, so it has no result.`, ...where });
      else {
        const trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] } = {};
        const outer = this.caller;
        this.caller = d.id;
        try {
          value = this.at(where, undefined, () => this.expression(d.expression!, new Scope(vars), where, trace));
        } finally {
          this.caller = outer;
        }
        if (trace.table) result.table = trace.table;
        if (trace.entries) result.entries = trace.entries;
        value = this.fitType(value, d.variable.typeRef ?? expressionType(d.expression), `The result of "${d.name}"`, where);
      }
      result.value = value;
      result.json = toJson(value);
      result.issues = [...structural, ...this.issuesSince(start, d)];
      this.structural.push(...structural);
    } finally {
      this.visiting.pop();
    }
    this.results.set(id, result);
    return result.value;
  }

  private fitType(value: FeelValue, typeRef: string | undefined, what: string, where: Where): FeelValue {
    if (value === null || !typeRef) return value;
    // A list with one item counts as that item when the type is not a list.
    if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && (SIMPLE_TYPES[typeRef] || this.engine.types.has(typeRef))) {
      if (this.engine.mismatch(value[0], typeRef, this.rt) === undefined) return value[0];
    }
    const m = this.engine.mismatch(value, typeRef, this.rt);
    if (!m) return value;
    // One item counts as a list of one when the type is a list.
    if (this.engine.isCollectionType(typeRef) && !Array.isArray(value) && this.engine.mismatch([value], typeRef, this.rt) === undefined) return [value];
    // The DMN standard says: a value that does not fit its type becomes null.
    return this.at(where, undefined, () => this.rt.warn('TYPE_MISMATCH', `${what} does not fit its type ${typeRef}: ${m}. So the result is null.`, undefined));
  }

  /** Puts the functions that an element may call (BKMs, decision services) into `vars`. */
  private knowledge(e: Decision | BusinessKnowledgeModel, vars: Record<string, FeelValue>, structural: Issue[]) {
    for (const k of e.knowledgeRequirements) {
      const target = this.engine.byId.get(k.requiredKnowledge);
      if (!target || (target.kind !== 'bkm' && target.kind !== 'decisionService')) {
        structural.push({
          severity: 'error',
          code: 'BROKEN_LINK',
          message: k.requiredKnowledge.includes('#')
            ? `"${e.name}" needs "${k.requiredKnowledge}" from another model. Imported models are not supported yet.`
            : `"${e.name}" has a knowledge line to "${k.requiredKnowledge}", but there is no BKM or decision service with this id.`,
          elementId: e.id,
          elementName: e.name,
        });
        continue;
      }
      vars[normalizeName(target.name)] = this.callable(target);
    }
  }

  /** Wraps a BKM or decision service function so that each call is written to the trace. */
  private recorded(e: BusinessKnowledgeModel | DecisionService, params: string[], invoke: (args: FeelValue[]) => FeelValue): FeelFunction {
    return new FeelFunction(e.name, params, (args) => {
      const value = invoke(args);
      if (this.invocations.length < 500) {
        const named: Record<string, unknown> = {};
        params.forEach((p, i) => (named[p] = toJson(args[i] ?? null)));
        this.invocations.push({ elementId: e.id, elementName: e.name, ...(this.caller ? { callerId: this.caller } : {}), arguments: named, value, json: toJson(value) });
      }
      return value;
    });
  }

  callable(e: BusinessKnowledgeModel | DecisionService): FeelValue {
    const cached = this.functions.get(e.id);
    if (cached !== undefined) return cached;
    const where: Where = { elementId: e.id, elementName: e.name };
    let fn: FeelValue;
    if (e.kind === 'bkm') {
      const logic = e.encapsulatedLogic;
      if (!logic || !logic.body) {
        fn = this.recorded(e, [], () => this.at(where, undefined, () => this.rt.warn('NO_LOGIC', `The BKM "${e.name}" has no logic yet, so a call gives null.`, undefined)));
      } else {
        const vars: Record<string, FeelValue> = {};
        const structural: Issue[] = [];
        // Register first, so that a BKM can call itself.
        const holder: { fn?: FeelFunction } = {};
        const self = this.recorded(e, logic.parameters.map((p) => normalizeName(p.name)), (args) => holder.fn!.invoke(args));
        this.functions.set(e.id, self);
        vars[normalizeName(e.name)] = self;
        this.knowledge(e, vars, structural);
        for (const s of structural) this.at(where, undefined, () => this.rt.warn(s.code, s.message, undefined));
        holder.fn = this.functionValue(e.name, logic, new Scope(vars), where);
        return self;
      }
    } else {
      const params = [...e.inputDecisions, ...e.inputData].map((id) => normalizeName(this.engine.byId.get(id)?.name ?? id));
      const ids = [...e.inputDecisions, ...e.inputData];
      fn = this.recorded(e, params, (args) => {
        const inner = new Run(this.engine, this.rt);
        inner.inputs = this.inputs;
        inner.invocations = this.invocations;
        inner.caller = this.caller;
        for (let i = 0; i < ids.length; i++) {
          let value = args[i] ?? null;
          const target = this.engine.byId.get(ids[i]);
          const typeRef = target && (target.kind === 'inputData' || target.kind === 'decision') ? target.variable.typeRef : undefined;
          if (value !== null && typeRef) {
            // The same check as for the parameters of a BKM: a value that does not fit makes the call give null.
            if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && this.engine.mismatch(value[0], typeRef, this.rt) === undefined) value = value[0];
            else if (!Array.isArray(value) && this.engine.isCollectionType(typeRef) && this.engine.mismatch([value], typeRef, this.rt) === undefined) value = [value];
            const m = this.engine.mismatch(value, typeRef, this.rt);
            if (m)
              return this.at(where, undefined, () =>
                this.rt.warn('BAD_ARGUMENT', `"${e.name}" was called with a value that does not fit "${params[i]}" of type ${typeRef}: ${m}. So the call gives null.`, undefined),
              );
          }
          inner.overrides.set(ids[i], value);
        }
        const out: FeelContext = {};
        for (const id of e.outputDecisions) {
          const target = this.engine.byId.get(id);
          if (!target || target.kind !== 'decision') {
            this.at(where, undefined, () => this.rt.warn('BROKEN_LINK', `The decision service "${e.name}" has an output decision "${id}" that does not exist.`, undefined));
            continue;
          }
          out[target.name] = inner.decision(id);
        }
        // The decisions inside the service ran in a run of their own. Their graph problems must reach the caller,
        // or a service with a broken link would look fine.
        for (const s of inner.structural) this.at({ elementId: s.elementId, elementName: s.elementName }, undefined, () => this.rt.warn(s.code, s.message, undefined));
        const keys = Object.keys(out);
        return keys.length === 1 ? out[keys[0]] : out;
      });
    }
    this.functions.set(e.id, fn);
    return fn;
  }

  private functionValue(name: string, def: FunctionDefinition, scope: Scope, where: Where): FeelFunction {
    const params = def.parameters.map((p) => normalizeName(p.name));
    return new FeelFunction(name, params, (args) => {
      if (def.functionKind && def.functionKind !== 'FEEL')
        return this.at(where, undefined, () => this.rt.warn('UNSUPPORTED', `"${name}" is a ${def.functionKind} function. Only FEEL functions can be evaluated.`, undefined));
      if (!def.body) return null;
      if (this.depth > 150) return this.at(where, undefined, () => this.rt.warn('RECURSION', `"${name}" calls itself too many times (more than 150 levels).`, undefined));
      const vars: Record<string, FeelValue> = {};
      for (let i = 0; i < params.length; i++) {
        let value = args[i] ?? null;
        const typeRef = def.parameters[i].typeRef;
        if (value !== null && typeRef) {
          // The same conversions as for a result: one item for a list of one, and a list of one for one item.
          if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && this.engine.mismatch(value[0], typeRef, this.rt) === undefined) value = value[0];
          else if (!Array.isArray(value) && this.engine.isCollectionType(typeRef) && this.engine.mismatch([value], typeRef, this.rt) === undefined) value = [value];
          const m = this.engine.mismatch(value, typeRef, this.rt);
          // The DMN standard says: a call with an argument that does not fit its parameter type gives null.
          if (m)
            return this.at(where, undefined, () =>
              this.rt.warn('BAD_ARGUMENT', `"${name}" was called with a value that does not fit the parameter "${def.parameters[i].name}" of type ${typeRef}: ${m}. So the call gives null.`, undefined),
            );
        }
        vars[params[i]] = value;
      }
      this.depth++;
      try {
        const result = this.at(where, undefined, () => this.expression(def.body!, new Scope(vars, scope), where, {}));
        // A function body with a declared type: the result must fit it, as for a decision.
        // The type can be written on the body or on the function itself.
        return this.fitType(this.fitType(result, def.body!.typeRef, `The result of "${name}"`, where), def.typeRef, `The result of "${name}"`, where);
      } finally {
        this.depth--;
      }
    });
  }

  // ------------------------------------------------------------ boxed expressions

  /** Evaluates an expression and checks the result against the type that the expression declares for itself. */
  private expression(x: Expression, scope: Scope, where: Where, trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] }): FeelValue {
    const value = this.expressionValue(x, scope, where, trace);
    // For a function the declared type is the type of its result, which is checked when it is called.
    return x.typeRef && x.kind !== 'function' ? this.fitType(value, x.typeRef, `The value of an expression in "${where.elementName}"`, where) : value;
  }

  private expressionValue(x: Expression, scope: Scope, where: Where, trace: { table?: TableTrace; entries?: { name: string; value: FeelValue; json: unknown }[] }): FeelValue {
    switch (x.kind) {
      case 'literal':
        if (!x.text.trim()) return this.at(where, undefined, () => this.rt.warn('EMPTY_EXPRESSION', `"${where.elementName}" has an empty expression, so the result is null.`, undefined));
        return this.expr(x.text, scope, where);
      case 'decisionTable':
        return this.table(x, scope, where, trace);
      case 'function':
        return this.functionValue(where.elementName ?? 'function', x, scope, where);
      case 'context': {
        const ctx: FeelContext = {};
        const inner = new Scope(ctx, scope);
        const entries: { name: string; value: FeelValue; json: unknown }[] = (trace.entries = []);
        for (const entry of x.entries) {
          const v = entry.expression ? this.expression(entry.expression, inner, where, {}) : null;
          if (!entry.variable) {
            entries.push({ name: '', value: v, json: toJson(v) });
            return v;
          }
          const fitted = this.fitType(v, entry.variable.typeRef, `The context entry "${entry.variable.name}"`, where);
          ctx[normalizeName(entry.variable.name)] = fitted;
          entries.push({ name: entry.variable.name, value: fitted, json: toJson(fitted) });
        }
        return ctx;
      }
      case 'invocation': {
        const fn = x.callee ? this.expression(x.callee, scope, where, {}) : null;
        if (!(fn instanceof FeelFunction)) {
          const name = x.callee?.kind === 'literal' ? x.callee.text : 'the function';
          return this.at(where, undefined, () => this.rt.warn('NOT_A_FUNCTION', `The invocation in "${where.elementName}" calls "${name}", but that is not a function that is known here.`, undefined));
        }
        const args = fn.parameters.map(() => null as FeelValue);
        for (const b of x.bindings) {
          const at = fn.parameters.indexOf(normalizeName(b.parameter.name));
          const v = b.expression ? this.expression(b.expression, scope, where, {}) : null;
          if (at < 0)
            this.at(where, undefined, () => this.rt.warn('BAD_ARGUMENT', `"${fn.name}" has no parameter "${b.parameter.name}". Its parameters are: ${fn.parameters.join(', ') || '(none)'}.`, undefined));
          else args[at] = v;
        }
        return fn.invoke(args);
      }
      case 'list':
        return x.items.map((i) => this.expression(i, scope, where, {}));
      case 'relation':
        return x.rows.map((r) => {
          const row: FeelContext = {};
          x.columns.forEach((c, i) => {
            const v = r.cells[i] ? this.expression(r.cells[i], scope, where, {}) : null;
            row[normalizeName(c.name)] = this.fitType(v, c.typeRef, `The value in the relation column "${c.name}"`, where);
          });
          return row;
        });
      case 'unsupported': {
        const part = (name: string) => boxedPart(x.xml, name);
        const run = (e: Expression | undefined, s: Scope) => (e ? this.expression(e, s, where, {}) : null);
        const variable = normalizeName(x.xml.attributes.iteratorVariable ?? 'item');
        const items = (): FeelValue[] | null => {
          const v = run(part('in'), scope);
          return v === null ? null : Array.isArray(v) ? v : [v];
        };
        switch (x.elementName) {
          case 'conditional':
            return run(run(part('if'), scope) === true ? part('then') : part('else'), scope);
          case 'filter': {
            const list = items();
            return list && list.filter((item) => run(part('match'), new Scope(isContext(item) ? { item, ...item } : { item }, scope)) === true);
          }
          case 'for': {
            const list = items();
            return list && list.map((item) => run(part('return'), new Scope({ [variable]: item }, scope)));
          }
          case 'some':
          case 'every': {
            const list = items();
            if (!list) return null;
            const results = list.map((item) => run(part('satisfies'), new Scope({ [variable]: item }, scope)));
            const want = x.elementName === 'every';
            if (results.some((r) => r === !want)) return !want;
            return results.every((r) => r === want) ? want : null;
          }
        }
        return this.at(where, undefined, () => this.rt.warn('UNSUPPORTED', `"${where.elementName}" uses a boxed "${x.elementName}" expression. It cannot be evaluated yet.`, undefined));
      }
    }
  }

  // ------------------------------------------------------------ decision tables

  private table(t: DecisionTable, scope: Scope, where: Where, trace: { table?: TableTrace }): FeelValue {
    const rt = this.rt;
    const cell = (c: Issue['cell']): Where => ({ ...where, cell: c });
    const inputValues = t.inputs.map((i, column) => this.expr(i.expression.text, scope, cell({ column, part: 'inputExpression' })));
    const cellMatches: (boolean | null)[][] = [];
    const matched: number[] = [];
    t.rules.forEach((rule, r) => {
      const row: (boolean | null)[] = [];
      let all = true;
      for (let column = 0; column < t.inputs.length; column++) {
        const text = rule.inputEntries[column]?.text ?? '';
        let m: boolean | null = true;
        if (text.trim() !== '' && text.trim() !== '-') {
          const w = cell({ rule: r, column, part: 'input' });
          const c = this.feel(text, 'unaryTests', w);
          m = c.node ? this.at(w, text, () => evaluateTests(c.node!, inputValues[column], scope, rt)) : null;
        }
        row.push(m);
        if (m !== true) all = false;
      }
      cellMatches.push(row);
      if (all) matched.push(r);
    });

    const outputOf = (r: number): FeelValue => {
      const values = t.outputs.map((o, column) => {
        const w = cell({ rule: r, column, part: 'output' });
        const v = this.expr(t.rules[r].outputEntries[column]?.text ?? '', scope, w);
        return this.fitType(v, o.typeRef, 'The output', w);
      });
      return this.combine(t.outputs, values);
    };
    const info: TableTrace = { hitPolicy: t.hitPolicy + (t.hitPolicy === 'COLLECT' && t.aggregation ? ` ${t.aggregation}` : ''), inputValues, matchedRules: matched, selectedRules: matched, cellMatches, usedDefault: false };
    trace.table = info;
    const fail = (code: string, message: string): null => {
      info.selectedRules = [];
      return this.at(where, undefined, () => rt.warn(code, message, undefined));
    };

    const multi = t.hitPolicy === 'COLLECT' || t.hitPolicy === 'RULE ORDER' || t.hitPolicy === 'OUTPUT ORDER';
    if (matched.length === 0) {
      info.usedDefault = true;
      if (t.hitPolicy === 'COLLECT' && t.aggregation === 'COUNT') return 0;
      const defaults = t.outputs.map((o, column) => {
        if (!o.defaultOutputEntry) return null;
        const w = cell({ column, part: 'defaultOutput' });
        return this.fitType(this.expr(o.defaultOutputEntry.text, scope, w), o.typeRef, 'The default output', w);
      });
      const hasDefault = t.outputs.some((o) => o.defaultOutputEntry?.text.trim());
      if (multi) return t.aggregation ? null : hasDefault ? [this.combine(t.outputs, defaults)] : [];
      if (hasDefault) return this.combine(t.outputs, defaults);
      this.at(where, undefined, () =>
        rt.warn(
          'NO_RULE_MATCHED',
          `No rule of "${where.elementName}" matches these inputs (${t.inputs.map((i, n) => `${i.expression.text} = ${formatValue(inputValues[n])}`).join(', ')}), so the result is null.`,
          undefined,
        ),
      );
      return null;
    }

    switch (t.hitPolicy) {
      case 'UNIQUE':
        if (matched.length > 1)
          return fail('HIT_POLICY_UNIQUE', `Rules ${ruleNumbers(matched)} of "${where.elementName}" all match. With hit policy UNIQUE only one rule may match, so the result is null.`);
        return outputOf(matched[0]);
      case 'FIRST':
        info.selectedRules = [matched[0]];
        return outputOf(matched[0]);
      case 'ANY': {
        const outputs = matched.map(outputOf);
        if (outputs.some((o) => feelEquals(o, outputs[0]) !== true))
          return fail('HIT_POLICY_ANY', `Rules ${ruleNumbers(matched)} of "${where.elementName}" match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.`);
        return outputs[0];
      }
      case 'PRIORITY':
      case 'OUTPUT ORDER': {
        const order = this.priorityOrder(t, matched, scope, where, outputOf);
        if (!order) return fail('HIT_POLICY_PRIORITY', `Hit policy ${t.hitPolicy} of "${where.elementName}" needs a list of output values. The order of the list is the priority.`);
        if (t.hitPolicy === 'PRIORITY') {
          info.selectedRules = [order[0].rule];
          return order[0].value;
        }
        info.selectedRules = order.map((o) => o.rule);
        return order.map((o) => o.value);
      }
      case 'RULE ORDER':
        return matched.map(outputOf);
      case 'COLLECT': {
        const outputs = matched.map(outputOf);
        if (!t.aggregation) return outputs;
        if (t.aggregation === 'COUNT') return outputs.length;
        if (t.outputs.length > 1) return fail('HIT_POLICY_COLLECT', `Hit policy COLLECT with ${t.aggregation} works only with one output column.`);
        if (t.aggregation === 'SUM') {
          if (!outputs.every((o) => isNum(o))) return fail('HIT_POLICY_COLLECT', `COLLECT with SUM needs numbers, but the matching rules of "${where.elementName}" give ${formatValue(outputs)}.`);
          return (outputs as Num[]).reduce<Num | null>((a, b) => (a === null ? null : numAdd(a, b)), 0);
        }
        let best = outputs[0];
        for (const o of outputs) {
          const c = o === null || best === null ? null : feelCompare(o, best);
          if (c === null) return fail('HIT_POLICY_COLLECT', `COLLECT with ${t.aggregation} cannot compare the outputs ${formatValue(outputs)} of "${where.elementName}".`);
          if (t.aggregation === 'MIN' ? c < 0 : c > 0) best = o;
        }
        return best;
      }
    }
  }

  private combine(outputs: TableOutput[], values: FeelValue[]): FeelValue {
    if (outputs.length === 1) return values[0];
    const ctx: FeelContext = {};
    outputs.forEach((o, i) => (ctx[normalizeName(o.name ?? `output ${i + 1}`)] = values[i]));
    return ctx;
  }

  /** Sorts the matching rules by the priority of their outputs (the order of the output values lists). */
  private priorityOrder(t: DecisionTable, matched: number[], scope: Scope, where: Where, outputOf: (r: number) => FeelValue) {
    const lists = t.outputs.map((o, column) => {
      const text = o.outputValues?.text ?? '';
      if (!text.trim()) return undefined;
      const w: Where = { ...where, cell: { column, part: 'defaultOutput' } };
      const c = this.feel(text, 'unaryTests', w);
      if (!c.node || c.node.type !== 'unaryTests') return undefined;
      const tests = c.node.tests;
      return this.at(w, text, () => tests.map((n) => evaluate(n, scope, this.rt)));
    });
    if (!lists.some((l) => l)) return undefined;
    const rank = (value: FeelValue): number[] =>
      lists.map((l, i) => {
        if (!l) return 0;
        const v = t.outputs.length === 1 ? value : isContext(value) ? value[normalizeName(t.outputs[i].name ?? `output ${i + 1}`)] ?? null : null;
        const at = l.findIndex((x) => feelEquals(x, v) === true);
        return at < 0 ? Number.MAX_SAFE_INTEGER : at;
      });
    return matched
      .map((rule) => {
        const value = outputOf(rule);
        return { rule, value, rank: rank(value) };
      })
      .sort((a, b) => {
        for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
        return a.rule - b.rule;
      });
  }
}

function expressionType(x: Expression): string | undefined {
  return x.typeRef;
}

// Re-exported so that hosts can make values without reaching into the FEEL folder.
export { FeelDate, FeelDateTime, FeelTime, FeelDTDuration, FeelYMDuration };
