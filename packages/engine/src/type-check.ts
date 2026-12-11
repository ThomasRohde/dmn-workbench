/**
 * Static types for a model: the type of each expression from the types that the model declares, and the
 * places where the types surely do not fit. Each finding is a warning. It never stops anything: the model
 * still runs, and FEEL gives null at such a place.
 */
import type { EngineImpl } from './engine';
import type { BusinessKnowledgeModel, Decision, DecisionTable, DrgElement, Expression, Issue, ItemDefinition } from './model';
import type { FeelMode } from './feel/index';
import { normalizeName } from './feel/parser';
import { ANY, checkTypes, fieldsOfType, isSimple, misfit, typeText, unify, type StaticType, type TypeResult } from './feel/types';

// no prototype: a type named `constructor` is a type of the model
const SIMPLE: Record<string, string> = Object.assign(Object.create(null) as Record<string, string>, {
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
});

const BOOLEAN: StaticType = { kind: 'boolean' };
const NUMBER: StaticType = { kind: 'number' };
const listOf = (of: StaticType): StaticType => ({ kind: 'list', of });
const known = (t: StaticType | undefined): t is StaticType => !!t && t.kind !== 'any' && t.kind !== 'null';

/** A name that FEEL text can use, with what is known about its type. */
export interface TypedName {
  name: string;
  typeRef?: string;
  /** For a function: its parameters. `typeRef` is then the type of the result. */
  parameters?: { name: string; typeRef?: string }[];
  /** The name is the name of an element of the model: its type is read from the model. `typeRef` is then for a name that the model does not have. */
  element?: boolean;
  /** For a name with no `typeRef`: the FEEL text of its value (an entry of a context). It can use the names before it. */
  valueText?: string;
  /** For a name with no `typeRef`: the FEEL text of the list that the name is one item of (the item of a loop). */
  itemOf?: string;
}

export interface FeelTypesOptions {
  mode?: FeelMode;
  /** The decision or BKM that has the text (id or name): the elements that it needs are then names with types. */
  element?: string;
  /** More names: parameters, context entries, the item of a loop. They win over the names of the element. */
  names?: TypedName[];
  /** For unary tests: the type of the value that is tested. */
  inputTypeRef?: string;
  /** For unary tests: the FEEL text of the value that is tested (the input expression of the column). */
  inputText?: string;
}

/** The types of one model. Make it one time for a model, and ask it many times. */
export interface ModelTypes {
  /** The type warnings of all decisions and BKMs of the model. */
  warnings(): Issue[];
  /** The types of one FEEL text. */
  feel(text: string, opts?: FeelTypesOptions): FeelTypes;
}

export interface FeelTypes {
  /** The type of the whole text. `{ kind: 'any' }` when it is not known, or when the text cannot be read. */
  type: StaticType;
  /** The places where the types surely do not fit. Each has the severity `warning` and the code `TYPE`. */
  warnings: Issue[];
  /** The type of the smallest part of the text around a position. */
  at(pos: number): { type: StaticType; span: { start: number; end: number } } | undefined;
}

interface Ctx {
  locals: Map<string, StaticType>;
  /** In the test of a boxed filter: the type of one item. */
  item?: StaticType;
  /** Inside a loop in the test of a filter: a name can be a field of the item or a name of the loop. Nothing is said. */
  blind?: boolean;
}

export class TypeChecker {
  private refs = new Map<string, StaticType>();
  private busyRefs = new Set<string>();
  private elements = new Map<string, StaticType>();
  private busy = new Set<string>();

  constructor(private cellLabel: (cell: Issue['cell'] | undefined) => string) {}

  /** The type that a `typeRef` of a model names. */
  ofRef(unit: EngineImpl, typeRef: string | undefined, depth = 0): StaticType {
    const ref = typeRef?.trim();
    if (!ref || ref === 'Any' || depth > 12) return ANY;
    if (SIMPLE[ref]) return { kind: SIMPLE[ref] } as StaticType;
    const list = /^list<(.*)>$/.exec(ref);
    if (list) return listOf(this.ofRef(unit, list[1], depth + 1));
    if (/^(context|function|range)</.test(ref)) return ANY;
    const found = unit.lookupType(ref);
    if (!found) return ANY;
    const key = `${found.unit.model.namespace}\u0001${found.item.id ?? ''}\u0001${found.item.name}`;
    const done = this.refs.get(key);
    if (done) return done;
    // a type that has itself in a field: not known at that place
    if (this.busyRefs.has(key)) return ANY;
    this.busyRefs.add(key);
    const t = this.ofItem(found.unit, found.item, found.item.name, depth);
    this.busyRefs.delete(key);
    this.refs.set(key, t);
    return t;
  }

  private ofItem(unit: EngineImpl, item: ItemDefinition, name: string | undefined, depth: number): StaticType {
    if (item.functionItem) return ANY;
    let t: StaticType;
    if (item.components.length) {
      const fields: Record<string, StaticType> = {};
      for (const c of item.components) fields[normalizeName(c.name)] = this.ofItem(unit, c, undefined, depth + 1);
      t = { kind: 'context', fields, ...(name ? { name } : {}) };
    } else if (item.typeRef) {
      const base = this.ofRef(unit, item.typeRef, depth + 1);
      t = name && isSimple(base) ? { ...base, name } : base;
    } else return ANY;
    return item.isCollection ? listOf(t) : t;
  }

  /** The type of the value that an element gives to the logic that uses it. */
  elementType(unit: EngineImpl, e: DrgElement): StaticType {
    const key = unit.key(e.id);
    const done = this.elements.get(key);
    if (done) return done;
    if (this.busy.has(key)) return e.kind === 'bkm' ? this.bkmType(unit, e, ANY) : ANY;
    this.busy.add(key);
    let t: StaticType = ANY;
    if (e.kind === 'inputData') t = this.ofRef(unit, e.variable.typeRef);
    else if (e.kind === 'decision') {
      // the engine makes the result fit the declared type, so a declared type is sure
      const declared = this.ofRef(unit, e.variable.typeRef);
      t = known(declared) ? declared : e.expression ? this.check(unit, e) : ANY;
    } else if (e.kind === 'bkm') {
      const logic = e.encapsulatedLogic;
      const declared = logic ? [this.ofRef(unit, logic.typeRef), this.ofRef(unit, logic.body?.typeRef)].find(known) : undefined;
      const feel = !logic?.functionKind || logic.functionKind === 'FEEL';
      const made = declared ?? (logic?.body && feel ? this.check(unit, e) : ANY);
      t = this.bkmType(unit, e, made.kind === 'function' ? made.result : made);
    } else if (e.kind === 'decisionService') {
      const params = [...e.inputData, ...e.inputDecisions].map((ref) => {
        const target = unit.resolve(ref);
        const typed = target && (target.e.kind === 'inputData' || target.e.kind === 'decision') ? this.ofRef(target.unit, target.e.variable.typeRef) : ANY;
        return { name: normalizeName(target?.e.name ?? ref), type: typed };
      });
      const outs = e.outputDecisions.map((ref) => unit.resolve(ref));
      let result: StaticType = ANY;
      if (outs.length === 1 && outs[0]) result = this.elementType(outs[0].unit, outs[0].e);
      else if (outs.length > 1 && outs.every((o) => o && o.e.name === normalizeName(o.e.name))) {
        const fields: Record<string, StaticType> = {};
        for (const o of outs) fields[o!.e.name] = this.elementType(o!.unit, o!.e);
        result = { kind: 'context', fields };
      }
      t = { kind: 'function', params, result, name: e.name };
    }
    this.busy.delete(key);
    this.elements.set(key, t);
    return t;
  }

  private bkmType(unit: EngineImpl, e: BusinessKnowledgeModel, result: StaticType): StaticType {
    const params = (e.encapsulatedLogic?.parameters ?? []).map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
    return { kind: 'function', params, result, name: e.name };
  }

  /** The names that the logic of an element can use, with their types. */
  scopeOf(unit: EngineImpl, e: DrgElement): Map<string, StaticType> {
    const names = new Map<string, StaticType>();
    const imported = new Map<string, Record<string, StaticType>>();
    const bind = (ref: string | undefined) => {
      const found = ref === undefined ? undefined : unit.resolve(ref);
      if (!found) return;
      const name = normalizeName(found.e.name);
      const t = this.elementType(found.unit, found.e);
      if (found.unit === unit) {
        names.set(name, t);
        return;
      }
      for (const alias of unit.aliasesOf(found.unit)) {
        if (alias === '') {
          if (!unit.byName.has(name)) names.set(name, t);
        } else {
          if (!imported.has(alias)) imported.set(alias, {});
          imported.get(alias)![name] = t;
        }
      }
    };
    if (e.kind === 'decision') {
      for (const r of e.informationRequirements) {
        bind(r.requiredInput);
        bind(r.requiredDecision);
      }
    }
    if (e.kind === 'decision' || e.kind === 'bkm') for (const k of e.knowledgeRequirements) bind(k.requiredKnowledge);
    // a BKM can call itself. Its result is not known while it is read.
    if (e.kind === 'bkm') names.set(normalizeName(e.name), this.busy.has(unit.key(e.id)) ? this.bkmType(unit, e, ANY) : this.elementType(unit, e));
    // `rates.Base rate`: the import name holds the elements. A name that is not here is the business of the model check.
    for (const [alias, fields] of imported) names.set(alias, { kind: 'context', fields, open: true });
    return names;
  }

  /** Reads one FEEL text with the names given. */
  text(unit: EngineImpl, text: string, mode: FeelMode, names: (name: string) => StaticType | undefined, more: { input?: StaticType; item?: StaticType } = {}): TypeResult | undefined {
    if (!text.trim()) return undefined;
    // text that uses an imported model that is not loaded cannot be read: the names of that model are not known
    if (unit.links.some((l) => !l.unit && (l.name === '' || text.includes(l.name)))) return undefined;
    const c = unit.compile(text, mode);
    if (c.error || !c.node) return undefined;
    return checkTypes(c.node, { name: (n) => (n.startsWith('\u0000type ') ? this.ofRef(unit, n.slice(6)) : names(n)), ...more });
  }

  /**
   * Reads the logic of a decision or a BKM. It gives the type of the result, and it puts the places where the
   * types do not fit into `issues`.
   */
  check(unit: EngineImpl, e: Decision | BusinessKnowledgeModel, issues?: Issue[]): StaticType {
    const expr = e.kind === 'decision' ? e.expression : e.encapsulatedLogic;
    if (!expr) return ANY;
    const scope = this.scopeOf(unit, e);
    const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const warn = (message: string, cell?: Issue['cell'], at?: { text: string; start: number; end: number }) => {
      if (!issues) return;
      const label = this.cellLabel(cell);
      issues.push({ severity: 'warning', code: 'TYPE', message: label + message, ...where, ...(cell ? { cell } : {}), ...(at ? { span: { start: at.start, end: at.end }, source: at.text } : {}) });
    };
    const feel = (text: string, mode: FeelMode, cell: Issue['cell'] | undefined, ctx: Ctx, input?: StaticType): StaticType => {
      if (ctx.blind) return ANY;
      const r = this.text(unit, text, mode, (n) => ctx.locals.get(n) ?? scope.get(n), { input, item: ctx.item });
      if (!r) return ANY;
      for (const w of r.warnings) warn(w.message, cell, { text, ...w.span });
      return r.type;
    };
    /** Says so when a value surely does not fit the type that is declared for it. */
    const fit = (got: StaticType, want: StaticType | undefined, what: string, x: Expression | undefined, cell?: Issue['cell']) => {
      const fault = want && misfit(got, want);
      if (!fault) return;
      const at = x?.kind === 'literal' ? { text: x.text, start: x.text.length - x.text.trimStart().length, end: x.text.trimEnd().length } : undefined;
      warn(`The value is ${fault}, but ${what} is ${typeText(want!)}. A value that does not fit its type becomes null.`, cell, at);
    };

    const table = (x: DecisionTable, ctx: Ctx, want: StaticType | undefined): StaticType => {
      const inputs = x.inputs.map((i, column) => feel(i.expression.text, 'expression', { column, part: 'inputExpression' }, ctx));
      x.inputs.forEach((i, column) => i.inputValues && feel(i.inputValues.text, 'unaryTests', { column, part: 'inputExpression' }, ctx, inputs[column]));
      const many = x.hitPolicy === 'RULE ORDER' || x.hitPolicy === 'OUTPUT ORDER' || (x.hitPolicy === 'COLLECT' && !x.aggregation);
      const one = want?.kind === 'list' ? want.of : want;
      const wants = x.outputs.map((o) => {
        const own = this.ofRef(unit, o.typeRef);
        if (known(own)) return { type: own, what: 'the type of the column' };
        if (!one || (x.hitPolicy === 'COLLECT' && x.aggregation)) return undefined;
        if (x.outputs.length === 1) return { type: one, what: `the type of "${e.name}"` };
        const field = one.kind === 'context' ? one.fields[normalizeName(o.name ?? '')] : undefined;
        return field ? { type: field, what: `the type of the field "${o.name}"` } : undefined;
      });
      const columns: StaticType[][] = x.outputs.map(() => []);
      x.outputs.forEach((o, column) => {
        if (o.outputValues) feel(o.outputValues.text, 'unaryTests', { column, part: 'defaultOutput' }, ctx, wants[column]?.type);
        if (o.defaultOutputEntry?.text.trim()) {
          const t = feel(o.defaultOutputEntry.text, 'expression', { column, part: 'defaultOutput' }, ctx);
          fit(t, wants[column]?.type, wants[column]?.what ?? '', o.defaultOutputEntry, { column, part: 'defaultOutput' });
          columns[column].push(t);
        }
      });
      x.rules.forEach((r, rule) => {
        r.inputEntries.forEach((c, column) => column < inputs.length && feel(c.text, 'unaryTests', { rule, column, part: 'input' }, ctx, inputs[column]));
        r.outputEntries.forEach((c, column) => {
          if (column >= x.outputs.length) return;
          const t = feel(c.text, 'expression', { rule, column, part: 'output' }, ctx);
          fit(t, wants[column]?.type, wants[column]?.what ?? '', { kind: 'literal', text: c.text }, { rule, column, part: 'output' });
          columns[column].push(c.text.trim() ? t : ANY);
        });
      });
      const column = (i: number): StaticType => {
        const own = this.ofRef(unit, x.outputs[i].typeRef);
        return known(own) ? own : columns[i].length ? columns[i].reduce(unify) : ANY;
      };
      if (!x.outputs.length) return ANY;
      if (x.hitPolicy === 'COLLECT' && x.aggregation) {
        if (x.aggregation === 'COUNT') return NUMBER;
        const t = column(0);
        return x.aggregation === 'SUM' ? (t.kind === 'number' ? t : ANY) : isSimple(t) ? t : ANY;
      }
      let row: StaticType;
      if (x.outputs.length === 1) row = column(0);
      else if (x.outputs.some((o) => !o.name?.trim())) row = ANY;
      else {
        const fields: Record<string, StaticType> = {};
        x.outputs.forEach((o, i) => (fields[normalizeName(o.name!)] = column(i)));
        row = { kind: 'context', fields };
      }
      return many ? listOf(row) : row;
    };

    const visit = (x: Expression, ctx: Ctx, want?: StaticType): StaticType => {
      const declared = x.kind === 'function' ? undefined : this.ofRef(unit, x.typeRef);
      const got = value(x, ctx, known(declared) ? declared : want);
      if (x.kind !== 'decisionTable') fit(got, declared, 'the type of the expression', x);
      return known(declared) ? declared : got;
    };
    /** Inside a loop, a context or a function in the test of a filter, a name can be a field of the item: nothing is said there. */
    const deeper = (ctx: Ctx): Ctx => ({ locals: new Map(ctx.locals), ...(ctx.item || ctx.blind ? { blind: true } : {}) });
    const value = (x: Expression, ctx: Ctx, want: StaticType | undefined): StaticType => {
      switch (x.kind) {
        case 'literal':
          return feel(x.text, 'expression', undefined, ctx);
        case 'decisionTable':
          return table(x, ctx, want);
        case 'function': {
          const inner = deeper(ctx);
          const params = x.parameters.map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
          for (const p of params) inner.locals.set(p.name, p.type);
          const declared = this.ofRef(unit, x.typeRef);
          const feelKind = !x.functionKind || x.functionKind === 'FEEL';
          const body = x.body && feelKind ? visit(x.body, inner, known(declared) ? declared : undefined) : ANY;
          if (x.body && feelKind && x.body.kind !== 'decisionTable') fit(body, declared, 'the type of the result of the function', x.body);
          return { kind: 'function', params, result: known(declared) ? declared : body };
        }
        case 'context': {
          const inner = deeper(ctx);
          const fields: Record<string, StaticType> = {};
          for (const entry of x.entries) {
            const declared = entry.variable ? this.ofRef(unit, entry.variable.typeRef) : undefined;
            const t = entry.expression ? visit(entry.expression, inner, entry.variable ? (known(declared) ? declared : undefined) : want) : ANY;
            if (!entry.variable) return t;
            if (entry.expression?.kind !== 'decisionTable') fit(t, declared, `the type of the entry "${entry.variable.name}"`, entry.expression);
            const name = normalizeName(entry.variable.name);
            const type = known(declared) ? declared : t;
            inner.locals.set(name, type);
            fields[name] = type;
          }
          return { kind: 'context', fields };
        }
        case 'invocation': {
          const callee = x.callee ? visit(x.callee, ctx) : ANY;
          for (const b of x.bindings) {
            if (!b.expression) continue;
            const t = visit(b.expression, ctx);
            const p = callee.kind === 'function' ? callee.params?.find((q) => q.name === normalizeName(b.parameter.name)) : undefined;
            if (p && callee.kind === 'function') fit(t, p.type, `the type of the parameter "${p.name}"${callee.name ? ` of "${callee.name}"` : ''}`, b.expression);
          }
          return callee.kind === 'function' ? callee.result : ANY;
        }
        case 'list':
          return listOf(x.items.length ? x.items.map((i) => visit(i, ctx)).reduce(unify) : ANY);
        case 'relation': {
          const columns = x.columns.map((c) => ({ name: normalizeName(c.name), declared: this.ofRef(unit, c.typeRef), seen: [] as StaticType[] }));
          for (const r of x.rows) {
            r.cells.forEach((cell, i) => {
              const t = visit(cell, ctx);
              if (!columns[i]) return;
              fit(t, columns[i].declared, `the type of the column "${columns[i].name}"`, cell);
              columns[i].seen.push(t);
            });
          }
          const fields: Record<string, StaticType> = {};
          for (const c of columns) fields[c.name] = known(c.declared) ? c.declared : c.seen.length ? c.seen.reduce(unify) : ANY;
          return listOf({ kind: 'context', fields });
        }
        case 'conditional': {
          const c = x.if.expression ? visit(x.if.expression, ctx) : ANY;
          if (isSimple(c) && c.kind !== 'boolean') {
            const t = x.if.expression?.kind === 'literal' ? x.if.expression.text : undefined;
            warn(`The box "if" gives ${typeText(c)}, not true or false. So the result is null.`, undefined, t === undefined ? undefined : { text: t, start: t.length - t.trimStart().length, end: t.trimEnd().length });
          }
          const a = x.then.expression ? visit(x.then.expression, ctx, want) : ANY;
          const b = x.else.expression ? visit(x.else.expression, ctx, want) : ANY;
          return unify(a, b);
        }
        case 'filter': {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const item = base.kind === 'list' ? base.of : base.kind === 'null' ? ANY : base;
          const m = x.match.expression ? visit(x.match.expression, ctx.blind || ctx.item ? deeper(ctx) : { locals: ctx.locals, item }) : ANY;
          return m.kind === 'number' ? item : m.kind === 'boolean' ? listOf(item) : ANY;
        }
        case 'for':
        case 'some':
        case 'every': {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const inner = deeper(ctx);
          inner.locals.set(normalizeName(x.variable || 'item'), base.kind === 'list' || base.kind === 'range' ? base.of : base.kind === 'null' ? ANY : base);
          const body = x.body.expression ? visit(x.body.expression, inner) : ANY;
          return x.kind === 'for' ? listOf(body) : BOOLEAN;
        }
        case 'unsupported':
          return ANY;
      }
    };

    const want = e.kind === 'decision' ? this.ofRef(unit, e.variable.typeRef) : undefined;
    const got = visit(expr, { locals: new Map() }, known(want) ? want : undefined);
    if (e.kind === 'decision' && expr.kind !== 'decisionTable' && expr.kind !== 'function') fit(got, want, `the type of "${e.name}"`, expr);
    return got;
  }
}

/** The types of one model: the warnings, and the types of a text. One reader is used for all questions. */
export function modelTypesOf(unit: EngineImpl, cellLabel: (cell: Issue['cell'] | undefined) => string): ModelTypes {
  const checker = new TypeChecker(cellLabel);
  let warnings: Issue[] | undefined;
  return { warnings: () => (warnings ??= typeWarningsOf(unit, checker)), feel: (text, opts = {}) => feelTypesOf(unit, checker, text, opts) };
}

function typeWarningsOf(unit: EngineImpl, checker: TypeChecker): Issue[] {
  const issues: Issue[] = [];
  for (const e of unit.model.drgElements) if (e.kind === 'decision' || e.kind === 'bkm') checker.check(unit, e, issues);
  // one place, one warning: the same cell can be reached two times (a value and its declared type)
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.elementId}\u0001${JSON.stringify(i.cell ?? null)}\u0001${i.span?.start}\u0001${i.span?.end}\u0001${i.source ?? ''}\u0001${i.message}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

function feelTypesOf(unit: EngineImpl, checker: TypeChecker, text: string, opts: FeelTypesOptions): FeelTypes {
  const element = opts.element === undefined ? undefined : unit.byId.get(opts.element) ?? unit.byName.get(normalizeName(opts.element));
  const scope = element ? checker.scopeOf(unit, element) : new Map<string, StaticType>();
  // the names of elements first: a parameter or an entry with the same name wins over them
  const named = opts.names ?? [];
  for (const n of [...named.filter((x) => x.element), ...named.filter((x) => !x.element)]) {
    const name = normalizeName(n.name);
    const e = n.element ? unit.byName.get(name) : undefined;
    let t = e ? checker.elementType(unit, e) : checker.ofRef(unit, n.typeRef);
    const from = n.itemOf ?? n.valueText;
    if (!e && !n.element && !known(t) && from?.trim()) {
      const base = checker.text(unit, from, 'expression', (x) => scope.get(x))?.type ?? ANY;
      t = n.itemOf === undefined ? base : base.kind === 'list' || base.kind === 'range' ? base.of : base.kind === 'null' ? ANY : base;
    }
    if (e || !n.element) scope.set(name, n.parameters && !e ? { kind: 'function', params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name } : t);
    else if (n.parameters) scope.set(name, { kind: 'function', params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name });
    else if (known(t) || !scope.has(name)) scope.set(name, t);
  }
  let input = checker.ofRef(unit, opts.inputTypeRef);
  if (!known(input) && opts.inputText) input = checker.text(unit, opts.inputText, 'expression', (n) => scope.get(n))?.type ?? ANY;
  const r = checker.text(unit, text, opts.mode ?? 'expression', (n) => scope.get(n), { input });
  if (!r) return { type: ANY, warnings: [], at: () => undefined };
  return {
    type: r.type,
    warnings: r.warnings.map((w) => ({ severity: 'warning' as const, code: 'TYPE', message: w.message, span: w.span, source: text })),
    at: (pos) => r.at(pos),
  };
}

export { fieldsOfType, typeText };
