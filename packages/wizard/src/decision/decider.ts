/**
 * A DMN model as a decision that a program or an agent can call: give the inputs as JSON, get the result, the
 * reason and the inputs that are still missing. No files and no Node: the decision script of an APM package
 * (script.ts) and the tests use it, and a host could too.
 *
 *   const made = createDecider({ dmnXml, imports });
 *   if (made.decider) made.decider.decide({ Applicant: { age: 34 } }, { decision: 'Pre-approval', explain: 'brief' });
 *
 * The same model and the same inputs always give the same answer: the engine has no randomness, and a model
 * that asks for the time (`now()`, `today()`) gets the time that the caller gives in `now`.
 */
import * as engineModule from '@dmn-workbench/engine';
import type { Decision, DecisionService, DmnModel, Engine, EngineInput, EvaluationResult, InputData, Issue } from '@dmn-workbench/engine';
import { feelValueOf, matchesExpected } from './compare';
import { itemSchema, typeName, typeSchema, type JsonSchema } from './schema';
import { ruleNotes, shortNumber, whyText } from './why';

export interface DecisionModelSource {
  /** The DMN XML text of the model. */
  dmnXml: string;
  /** The DMN XML texts of the models that it imports, and that those import. */
  imports?: string[];
  /**
   * The decisions to offer, by name: decision services or decisions of the model. Default: the decision services
   * of the model; a model without one offers its top decisions (the decisions that no other decision needs).
   */
  decisions?: string[];
}

export interface DecisionInputInfo {
  name: string;
  /** The type as the model names it, for example "tApplicant". */
  type?: string;
  description?: string;
  schema: JsonSchema;
  /**
   * A parameter of a decision service that is an input decision (since 1.17.5): the caller gives the value of
   * that decision. `decide --decision "<name>"` makes it from `inputs`.
   */
  fromDecision?: { name: string; inputs: string[] };
}

export interface DecisionResultInfo {
  name: string;
  type?: string;
  question?: string;
  allowedAnswers?: string;
  schema: JsonSchema;
}

/** A decision that the model offers. */
export interface DecisionInfo {
  name: string;
  kind: 'decision service' | 'decision';
  /** The question of the decision, or the description of the decision service. */
  question?: string;
  description?: string;
  /** The decisions whose values make the result. One for a decision; the output decisions of a decision service. */
  results: DecisionResultInfo[];
  inputs: DecisionInputInfo[];
}

export type ExplainLevel = 'none' | 'brief' | 'full';

export interface DecideOptions {
  /** The name of the decision (or decision service). Not needed when the model offers one decision. */
  decision?: string;
  /** `brief` (default): one line for each decision that gave the result. `full`: every step. `none`: no reason. */
  explain?: ExplainLevel;
  /** Decide also when inputs are missing: they are read as null. Default: give `needs` and decide nothing. */
  allowMissing?: boolean;
  /** The time for `now()` and `today()` in the model, as ISO text. Default: the time of the call. */
  now?: string;
}

/** One step of a `full` reason: a decision, its value and why it has that value. */
export interface TraceStep {
  decision: string;
  value: unknown;
  logic: string;
  why?: string;
  /** The rules (from 1) that gave the value. */
  rules?: number[];
  notes?: string[];
  problems?: string[];
}

export interface DecisionOutcome {
  decision: string;
  /** `decided`: there is a result. `needs-input`: give the inputs in `needs` and call again. `error`: see `problems`. */
  status: 'decided' | 'needs-input' | 'error';
  /** The value of each result decision, by name. */
  result?: Record<string, unknown>;
  /** The reason in short lines: for each result decision, the rule that gave it and the notes of that rule. */
  why?: string[];
  /** With `explain: 'full'`: every decision that was evaluated, and every call of a function. */
  trace?: { decisions: TraceStep[]; calls: { function: string; calledBy?: string; arguments: Record<string, unknown>; result: unknown }[] };
  /**
   * With status `needs-input`: the inputs that have no value, and the fields of a structure that the inputs leave out
   * (since 1.17.3), by their path: `Request.amount`, `Data stores[2].name`.
   */
  needs?: DecisionInputInfo[];
  /** Errors, and warnings such as an input that the decision does not use. */
  problems?: string[];
}

export interface TestCaseLike {
  name: string;
  inputs: Record<string, unknown>;
  expect: Record<string, unknown>;
}

export interface CheckOutcome {
  total: number;
  passed: number;
  failed: number;
  /** The cases with no expected values (since 1.17.5): they neither pass nor fail. */
  skipped?: number;
  cases: { name: string; pass: boolean; skipped?: boolean; mismatches?: { decision: string; expected: unknown; actual: unknown }[]; problems?: string[] }[];
}

export interface Decider {
  readonly model: DmnModel;
  /** The decisions that the model offers. */
  readonly decisions: DecisionInfo[];
  /** The other decisions of the model: `decide` takes them by name too. */
  readonly otherDecisions: string[];
  /** One offered decision, or any decision of the model, by name. */
  info(name: string): DecisionInfo | undefined;
  /** The inputs as one JSON Schema object, for the `inputs` of `decide`. */
  inputSchema(name: string): JsonSchema | undefined;
  decide(inputs: unknown, options?: DecideOptions): DecisionOutcome;
  /**
   * Runs test cases as `decide` would (since 1.17.5): each expected value of an offered decision comes from
   * `decide` with that decision, so a case passes only when the script gives that value. A case where `decide`
   * gives an error fails. Missing inputs are read as null, as in the workbench.
   */
  check(cases: TestCaseLike[], now?: string): CheckOutcome;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A hint for a case in the form of a test case, or of the example of `describe`: { "inputs": { … } }. */
const wrapHint = (key: string, inputs: Record<string, unknown>) =>
  key === 'inputs' && isRecord(inputs.inputs) ? ' Give the input values at the top level of the case ({"<input name>": <value>, …}), not inside "inputs". The "example" of describe has them in its "inputs".' : '';
/** A typeRef without the `feel:` prefix of the built-in types. */
const plain = (typeRef: string) => typeRef.trim().replace(/^feel:/, '');
const issueText = (i: Issue) => (i.elementName && !i.message.includes(i.elementName) ? `${i.elementName}: ${i.message}` : i.message);

/**
 * The problems of an evaluation that make its result wrong, so the status is `error` (since 1.17.5): an error of
 * the engine, and a fault while the model runs, for example a division by zero, a loop through a list that is
 * null, a value of the wrong type for an operator or a test. A table with no rule for the inputs is a warning.
 */
const FAULTS = new Set(['NO_RESULT', 'BAD_OPERAND', 'BAD_COMPARE', 'BAD_ITERATION', 'BAD_ARGUMENT', 'BAD_TEST', 'BAD_RANGE', 'BAD_INDEX', 'BAD_CONDITION', 'TYPE_MISMATCH', 'UNKNOWN_FIELD']);
const isFault = (i: Issue) => i.severity === 'error' || FAULTS.has(i.code);

/** The paths of the numbers in a JSON value that JSON cannot hold (Infinity): the engine can hold them, JSON not. */
function infinitePaths(value: unknown, path: string, out: string[], depth = 0): void {
  if (depth > 20 || out.length > 5) return;
  if (typeof value === 'number' && !Number.isFinite(value)) out.push(path);
  else if (Array.isArray(value)) value.forEach((v, i) => infinitePaths(v, `${path}[${i + 1}]`, out, depth + 1));
  else if (isRecord(value)) for (const [k, v] of Object.entries(value)) infinitePaths(v, `${path}.${k}`, out, depth + 1);
}

/** The most reason lines of `brief`: the results, then the decisions under a result that is not a table. */
const MAX_WHY = 16;

/**
 * The fields of a structure that a value leaves out, by path: `Request.amount`, a list item as `Data stores[2].name`.
 * A field with the value null is given: null says "no value" on purpose. A field that is not there is missing, as an
 * input that is not there: the engine reads it as null, and a rule can then give another result without a word.
 */
function absentFields(schema: JsonSchema, value: unknown, path: string, out: DecisionInputInfo[], depth = 0): void {
  if (value === null || value === undefined || depth > 8) return;
  const props = schema.properties as Record<string, JsonSchema> | undefined;
  if (props && isRecord(value)) {
    for (const [field, s] of Object.entries(props)) {
      const at = `${path}.${field}`;
      if (value[field] === undefined) out.push({ name: at, ...(typeof s.description === 'string' ? { description: s.description } : {}), schema: s });
      else absentFields(s, value[field], at, out, depth + 1);
    }
  } else if (schema.type === 'array' && isRecord(schema.items) && Array.isArray(value)) {
    value.forEach((item, i) => absentFields(schema.items as JsonSchema, item, `${path}[${i + 1}]`, out, depth + 1));
  }
}

/** A value as FEEL text, for the reason lines. Long decimals are cut; long texts end with "…". */
function show(value: unknown, max = 0): string {
  let text: string;
  try {
    text = value === undefined ? '' : engineModule.formatValue(value as never);
    if (engineModule.typeOf(value as never) === 'number') text = shortNumber(text);
  } catch { text = String(value); }
  return max && text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/** Reads the model and its imports, and checks them. A model with an error gives `problems` and no decider. */
export function createDecider(source: DecisionModelSource): { decider?: Decider; problems: string[]; warnings?: string[] } {
  const parsed = engineModule.parseDmn(source.dmnXml);
  const problems = parsed.issues.filter((i) => i.severity === 'error').map(issueText);
  const model = parsed.model;
  if (!model) return { problems: problems.length ? problems : ['The text is not a DMN model.'] };
  const imports: Record<string, DmnModel> = {};
  for (const text of source.imports ?? []) {
    const m = engineModule.parseDmn(text).model;
    if (m?.namespace && !imports[m.namespace]) imports[m.namespace] = m;
  }
  const engine = engineModule.createEngine(model, { imports });
  problems.push(...engine.importIssues.filter((i) => i.severity === 'error').map(issueText));
  const checked = engine.validate();
  problems.push(...checked.filter((i) => i.severity === 'error').map(issueText));
  if (problems.length) return { problems: [...new Set(problems)] };
  // a type that the model does not define: any value passes it, so the caller must know (since 1.17.5)
  const warnings = [...new Set(checked.filter((i) => i.code === 'UNKNOWN_TYPE').map((i) => `${issueText(i)} A value of this type is not checked: any value passes. Define the type, or use a FEEL type (number, string, boolean, date, ...).`))];

  const decisionsOfModel = model.drgElements.filter((e): e is Decision => e.kind === 'decision');
  const services = model.drgElements.filter((e): e is DecisionService => e.kind === 'decisionService');
  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const modelInputs = new Set(model.drgElements.filter((e) => e.kind === 'inputData').map((e) => e.name));
  const byName = (name: string) => services.find((s) => s.name === name) ?? decisionsOfModel.find((d) => d.name === name);

  let offered: (Decision | DecisionService)[];
  if (source.decisions?.length) {
    offered = [];
    for (const name of [...new Set(source.decisions)]) {
      const found = byName(name);
      if (found) offered.push(found);
      else problems.push(`"${name}" is not a decision or a decision service of the model "${model.name}".`);
    }
  } else if (services.length) offered = services;
  else {
    const needed = new Set(decisionsOfModel.flatMap((d) => d.informationRequirements.map((r) => r.requiredDecision).filter(Boolean)));
    offered = decisionsOfModel.filter((d) => !needed.has(d.id));
    if (!offered.length) offered = decisionsOfModel;
  }
  if (!offered.length && !problems.length) problems.push(`The model "${model.name}" has no decision.`);
  if (problems.length) return { problems };

  /**
   * A decision in the graph: one of the model, or one of an imported model. `key` is the key of its result in
   * an evaluation: its id, or `namespace#id` for a decision of an imported model. `name` is the name that the
   * main model gives it: `rates.Base rate` for a decision of the import "rates".
   */
  interface Node { d: Decision; key: string; ns: string; name: string }
  const modelOf = (ns: string): DmnModel | undefined => (ns === '' ? model : imports[ns]);
  /** The name of the import of a model: '' for the main model (and for a model that it does not import itself). */
  const importNameOf = (ns: string) => (ns === '' ? '' : model.imports.find((i) => i.namespace === ns)?.name ?? '');
  const nodeOf = (d: Decision): Node => ({ d, key: d.id, ns: '', name: d.name });
  /** The decision that a requirement in the model `fromNs` points to: an id of that model, or `namespace#id`. */
  const resolveRef = (ref: string, fromNs: string): Node | undefined => {
    const at = ref.lastIndexOf('#');
    const local = modelOf(fromNs)?.drgElements.find((e) => e.id === ref);
    const ns = local ? fromNs : at < 0 ? undefined : ref.slice(0, at) === model.namespace ? '' : ref.slice(0, at);
    if (ns === undefined) return undefined;
    const id = local ? ref : ref.slice(at + 1);
    const e = local ?? modelOf(ns)?.drgElements.find((x) => x.id === id);
    if (e?.kind !== 'decision') return undefined;
    const importName = importNameOf(ns);
    return { d: e, ns, key: ns ? `${ns}#${id}` : id, name: importName ? `${importName}.${e.name}` : e.name };
  };
  /** A typeRef of an imported model, written so that the main model finds the type: `rates.tCustomer`. */
  const qualifiedType = (typeRef: string | undefined, importName: string) =>
    typeRef && importName && engine.findType(plain(typeRef), importName) ? `${importName}.${plain(typeRef)}` : typeRef;

  /** The result decisions: the decision itself, or the output decisions of a service (also of an imported model). */
  const targetsOf = (e: Decision | DecisionService): Node[] =>
    e.kind === 'decision' ? [nodeOf(e)] : e.outputDecisions.map((ref) => resolveRef(ref, '')).filter((n): n is Node => !!n);
  const inputsOf = (targets: Node[]): EngineInput[] => {
    const seen = new Set<string>();
    const out: EngineInput[] = [];
    for (const n of targets) for (const inp of engine.inputsOf(n.key)) if (!seen.has(inp.name)) { seen.add(inp.name); out.push(inp); }
    return out;
  };
  const inputInfo = (inp: EngineInput): DecisionInputInfo => {
    const typeRef = inp.variable?.typeRef;
    const description = inp.description?.trim() || inp.label?.trim() || undefined;
    // `inputsOf` writes the type of an input of an imported model as the main model names it (`rates.tCustomer`)
    const type = typeName(engine, typeRef);
    return { name: inp.name, ...(type ? { type } : {}), ...(description ? { description } : {}), schema: typeSchema(engine, typeRef) };
  };
  /**
   * A decision service with input decisions is a function: the caller gives the values of its input decisions,
   * and the service does not evaluate them. Its parameters are its input data, then its input decisions. A decision
   * service with a type runs as one call too (since 1.19), so that its result has that type, as an engine call
   * gives it.
   */
  const asFunction = (e: Decision | DecisionService): e is DecisionService => e.kind === 'decisionService' && (e.inputDecisions.length > 0 || !!e.variable?.typeRef?.trim());
  /**
   * The input data or decision that a link of the main model points to: an id of the model, or `namespace#id` for
   * an element of an imported model. `name` is the name that the main model gives it: `other.Base` for an element
   * of the import "other", as for the inputs of a decision.
   */
  const elementOf = (ref: string): { el: InputData | Decision; name: string; importName: string } | undefined => {
    const at = ref.lastIndexOf('#');
    const ns = at < 0 || ref.slice(0, at) === model.namespace ? '' : ref.slice(0, at);
    const id = at < 0 ? ref : ref.slice(at + 1);
    const el = ns === '' ? byId.get(id) : imports[ns]?.drgElements.find((x) => x.id === id);
    if (el?.kind !== 'inputData' && el?.kind !== 'decision') return undefined;
    const importName = importNameOf(ns);
    return { el, name: importName ? `${importName}.${el.name}` : el.name, importName };
  };
  /** The parameters of a decision service: its input data, then its input decisions (the order of the standard). */
  const parametersOf = (ds: DecisionService): DecisionInputInfo[] =>
    [...ds.inputData, ...ds.inputDecisions]
      .map((ref) => ({ ref, found: elementOf(ref) }))
      .filter((x): x is { ref: string; found: NonNullable<ReturnType<typeof elementOf>> } => !!x.found)
      .map(({ ref, found: { el, name, importName } }) => {
        // a type of an imported model, as the main model names it: `other.tAmount`
        const typeRef = qualifiedType(el.variable.typeRef, importName);
        const type = typeName(engine, typeRef);
        const description = el.description?.trim() || (el.kind === 'decision' ? el.question?.trim() : undefined) || el.label?.trim() || undefined;
        // an input decision: the value of a decision, that the caller gives or makes with that decision first
        // (only a decision of the main model: `decide --decision` does not make a decision of an imported model)
        const node = el.kind === 'decision' && !importName ? resolveRef(ref, '') : undefined;
        const fromDecision = node ? { name, inputs: inputsOf([node]).map((i) => i.name) } : undefined;
        return { name, ...(type ? { type } : {}), ...(description ? { description } : {}), schema: typeSchema(engine, typeRef), ...(fromDecision ? { fromDecision } : {}) };
      });
  /**
   * The type and the schema of a result of a decision service with a type (since 1.19): the service gives its
   * results in that type, as an engine call does. One result has the type of the service; more have the component
   * of the service type (or of its item, for a list) with the name of the decision, with its list flag and fields.
   * Undefined: the result has the type of its decision.
   */
  const serviceResultOf = (e: Decision | DecisionService, count: number, d: Decision): { type?: string; schema: JsonSchema } | undefined => {
    const service = e.kind === 'decisionService' ? e.variable.typeRef?.trim() : undefined;
    if (!service) return undefined;
    if (count === 1) {
      const type = typeName(engine, service);
      return { ...(type ? { type } : {}), schema: typeSchema(engine, service) };
    }
    let found = engine.findType(plain(service));
    // a list of a structure type: the fields of that type (each output is one field of the one item)
    if (found && !found.type.components.length && found.type.typeRef?.trim()) found = engine.findType(plain(found.type.typeRef), found.importName) ?? found;
    const part = found?.type.components.find((c) => c.name === d.name);
    if (!found || !part) return undefined;
    const base = part.typeRef?.trim() ? typeName(engine, qualifiedType(part.typeRef, found.importName)) : undefined;
    const type = base && part.isCollection && !base.endsWith(' (a list)') ? `${base} (a list)` : base;
    return { ...(type ? { type } : {}), schema: itemSchema(engine, part, found.importName) };
  };
  /**
   * The schema of the result of a decision: its type; for a decision table with no type, the types of its output
   * columns (since 1.17.5): one column gives its type, more give an object with a field for each column.
   */
  const resultSchema = (d: Decision, typeRef: string | undefined, importName: string): JsonSchema => {
    if (typeRef?.trim() || d.expression?.kind !== 'decisionTable') return typeSchema(engine, typeRef);
    const outputs = d.expression.outputs;
    // COLLECT with COUNT gives the number of rules, and SUM a number, whatever the output column holds; MIN and MAX
    // give a value of the column
    const aggregation = d.expression.hitPolicy === 'COLLECT' ? String(d.expression.aggregation ?? '').toUpperCase() : '';
    if (aggregation === 'COUNT' || aggregation === 'SUM') return { type: 'number' };
    const column = (o: (typeof outputs)[number]) => (o.typeRef?.trim() ? typeSchema(engine, qualifiedType(o.typeRef, importName)) : {});
    const one: JsonSchema = outputs.length === 1 ? column(outputs[0]) : { type: 'object', properties: Object.fromEntries(outputs.filter((o) => o.name).map((o) => [o.name!, column(o)])) };
    // a table that gives a list: COLLECT without an aggregation, RULE ORDER, OUTPUT ORDER
    const multi = ['COLLECT', 'RULE ORDER', 'OUTPUT ORDER'].includes(d.expression.hitPolicy) && !(d.expression.hitPolicy === 'COLLECT' && d.expression.aggregation);
    return multi ? { type: 'array', items: one } : one;
  };
  const infoOf = (e: Decision | DecisionService): DecisionInfo => {
    const targets = targetsOf(e);
    const question = e.kind === 'decision' ? e.question?.trim() : undefined;
    const description = e.description?.trim();
    return {
      name: e.name,
      kind: e.kind === 'decision' ? 'decision' : 'decision service',
      ...(question ? { question } : {}),
      ...(description ? { description } : {}),
      results: targets.map(({ d, ns, name }) => {
        const typeRef = qualifiedType(d.variable.typeRef, importNameOf(ns));
        const fromService = serviceResultOf(e, targets.length, d);
        const type = fromService ? fromService.type : typeName(engine, typeRef);
        return {
          name,
          ...(type ? { type } : {}),
          ...(d.question?.trim() ? { question: d.question.trim() } : {}),
          ...(d.allowedAnswers?.trim() ? { allowedAnswers: d.allowedAnswers.trim() } : {}),
          schema: fromService?.schema ?? resultSchema(d, typeRef, importNameOf(ns)),
        };
      }),
      inputs: asFunction(e) ? parametersOf(e) : inputsOf(targets).map(inputInfo),
    };
  };
  const decisions = offered.map(infoOf);
  const offeredNames = new Set(offered.map((e) => e.name));
  const otherDecisions = [...services, ...decisionsOfModel].filter((e) => !offeredNames.has(e.name)).map((e) => e.name);

  const find = (name: string | undefined): Decision | DecisionService | string => {
    if (name === undefined || name === '') {
      if (offered.length === 1) return offered[0];
      return `Name the decision: ${offered.map((e) => `"${e.name}"`).join(', ')}.`;
    }
    const others = otherDecisions.length ? ` Other decisions of the model: ${otherDecisions.map((n) => `"${n}"`).join(', ')}.` : '';
    return byName(name) ?? `"${name}" is not a decision of this model. The decisions of the skill: ${offered.map((e) => `"${e.name}"`).join(', ')}.${others}`;
  };
  /** The engine with the clock of `now`: today() is the date at the offset of the text (since 1.17.5). */
  const engineAt = (now: string | undefined): Engine | string => {
    if (now === undefined) return engine;
    const clock = engineModule.parseClock(now);
    if (clock.error !== undefined) return clock.error;
    return engineModule.createEngine(model, { imports, now: clock.now, nowOffset: clock.nowOffset });
  };
  /** The names of the decisions, the services and the functions of the model, also of imported models (`rates.Base rate`). */
  const elementNames = new Set<string>(model.drgElements.filter((e) => e.kind !== 'inputData' && e.kind !== 'knowledgeSource').map((e) => e.name));
  for (const imp of model.imports) {
    const m = imports[imp.namespace];
    if (m && imp.name) for (const e of m.drgElements) if (e.kind !== 'inputData' && e.kind !== 'knowledgeSource') elementNames.add(`${imp.name}.${e.name}`);
  }

  /** The decisions under the targets, from the targets down, each one time, also those of imported models. */
  const closure = (targets: Node[]): Node[] => {
    const out: Node[] = [];
    const seen = new Set<string>();
    const queue = [...targets];
    for (let n = queue.shift(); n; n = queue.shift()) {
      if (seen.has(n.key)) continue;
      seen.add(n.key);
      out.push(n);
      for (const r of n.d.informationRequirements) {
        const next = r.requiredDecision ? resolveRef(r.requiredDecision, n.ns) : undefined;
        if (next) queue.push(next);
      }
    }
    return out;
  };
  /** The name of a decision in a reason: `rates.Base rate` for a decision of an imported model. */
  const labelOf = (n: Node, evaluation: EvaluationResult) => evaluation.decisions[n.key]?.qualifiedName ?? n.d.name;
  const stepOf = (n: Node, evaluation: EvaluationResult): TraceStep | undefined => {
    const r = evaluation.decisions[n.key];
    if (!r) return undefined;
    const expr = n.d.expression;
    const step: TraceStep = { decision: labelOf(n, evaluation), value: r.json ?? null, logic: expr?.kind === 'decisionTable' ? 'decision table' : expr?.kind === 'literal' ? 'FEEL' : expr?.kind ?? 'none' };
    if (expr?.kind === 'decisionTable' && r.table) {
      step.why = whyText(expr, r.table, r.value, show);
      const rules = r.table.selectedRules.length ? r.table.selectedRules : r.table.matchedRules;
      if (rules.length) step.rules = rules.map((x) => x + 1);
      const notes = ruleNotes(expr, r.table);
      if (notes.length) step.notes = notes;
    } else if (expr?.kind === 'literal') step.why = `FEEL: ${expr.text.trim()}`;
    if (r.issues.length) step.problems = r.issues.map(issueText);
    return step;
  };
  /** One reason line: the value, the rule that gave it and the notes of that rule (or the FEEL text). */
  const reasonLine = (n: Node, evaluation: EvaluationResult): string | undefined => {
    const step = stepOf(n, evaluation);
    if (!step) return undefined;
    const notes = step.notes?.length ? ` Notes: ${step.notes.join(' | ')}` : '';
    const logic = step.logic === 'decision table' ? step.why ?? '' : step.why ? (step.why.length > 200 ? step.why.slice(0, 199) + '…' : step.why) : '';
    return `${step.decision} is ${show(evaluation.decisions[n.key].value, 200)}. ${logic}${notes}`.trim();
  };
  /**
   * The short reason: for each result decision, its value, the rule that gave it and the notes of that rule. A
   * result that is not a table gets its FEEL text and the reasons of the decisions that it reads, and so on down
   * to the tables (their rules are the reason), at most MAX_WHY lines.
   */
  const briefWhy = (targets: Node[], evaluation: EvaluationResult): string[] => {
    const lines: string[] = [];
    const seen = new Set<string>();
    const add = (n: Node | undefined): boolean => {
      const line = n && !seen.has(n.key) && lines.length < MAX_WHY ? reasonLine(n, evaluation) : undefined;
      if (n && line) { seen.add(n.key); lines.push(line); return true; }
      return false;
    };
    for (const n of targets) add(n);
    const isTable = (n: Node) => n.d.expression?.kind === 'decisionTable';
    const queue = targets.filter((n) => !isTable(n));
    for (let n = queue.shift(); n && lines.length < MAX_WHY; n = queue.shift()) {
      for (const r of n.d.informationRequirements) {
        const next = r.requiredDecision ? resolveRef(r.requiredDecision, n.ns) : undefined;
        if (next && add(next) && !isTable(next)) queue.push(next);
      }
    }
    return lines;
  };

  /**
   * The end of a decision: an error has no `result` and no `why` (since 1.17.5): a result made with a wrong value,
   * or with a fault while the model ran, can look right and still be wrong. `--explain full` keeps the trace.
   */
  /** The FEEL value of each result, by the result object of an outcome: the compare of a test case needs the type. */
  const feelOf = new WeakMap<object, Record<string, unknown>>();
  const finish = (out: DecisionOutcome, failed: boolean, problems: string[]): DecisionOutcome => {
    // a number that JSON cannot hold: the result would show null
    const huge: string[] = [];
    for (const [k, v] of Object.entries(out.result ?? {})) infinitePaths(v, k, huge);
    if (huge.length) problems.push(`The result ${huge.map((h) => `"${h}"`).join(', ')} is a number that is too large for JSON (more than about 1.8e308).`);
    if (failed || huge.length) {
      out.status = 'error';
      delete out.result;
      delete out.why;
    }
    if (problems.length) out.problems = problems;
    return out;
  };
  /** The keys of the input data of a decision service, as the engine names an input in a problem. */
  const inputKeysOf = (ds: DecisionService) =>
    new Set(ds.inputData.map((ref) => {
      const at = ref.lastIndexOf('#');
      const ns = at < 0 || ref.slice(0, at) === model.namespace ? '' : ref.slice(0, at);
      const id = at < 0 ? ref : ref.slice(at + 1);
      return ns ? `${ns}#${id}` : id;
    }));

  /** Decides with a decision service that has input decisions: one call, with the values that the caller gives. */
  const callService = (ds: DecisionService, inputs: Record<string, unknown>, options: DecideOptions, eng: Engine, explain: ExplainLevel): DecisionOutcome => {
    const params = parametersOf(ds);
    const problems: string[] = [];
    const names = new Set(params.map((p) => p.name));
    for (const key of Object.keys(inputs)) {
      if (names.has(key)) continue;
      // an input of an input decision: the caller makes that decision first
      const via = params.filter((p) => p.fromDecision?.inputs.includes(key)).map((p) => p.fromDecision!.name);
      const hint = via.length ? ` It is an input of ${via.map((v) => `"${v}"`).join(' and ')}: make ${via.length > 1 ? 'these decisions' : 'that decision'} first with decide --decision "${via[0]}", and give the result as the value of "${via[0]}".` : wrapHint(key, inputs);
      problems.push(`"${key}" is not a parameter of "${ds.name}": it is not used.${hint}`);
    }
    // the values that are given and wrong (type, allowed values): with the missing ones, so that one answer corrects all
    const inputKeys = inputKeysOf(ds);
    const wrong = eng.readInputs(inputs).issues.filter((i) => i.severity === 'error' && i.elementId !== undefined && inputKeys.has(i.elementId)).map(issueText);
    const missing = params.filter((p) => inputs[p.name] === undefined);
    for (const p of params) absentFields(p.schema, inputs[p.name], p.name, missing);
    if (missing.length && !options.allowMissing) {
      const all = [...problems, ...wrong.filter((t, n) => wrong.indexOf(t) === n)];
      return { decision: ds.name, status: 'needs-input', needs: missing, ...(all.length ? { problems: all } : {}) };
    }
    if (missing.length) problems.push(`No value for ${missing.map((m) => `"${m.name}"`).join(', ')}: read as null.`);
    // by position: the engine names a parameter of an imported element without the import name
    const called = eng.invoke(ds.name, params.map((p) => inputs[p.name] ?? null));
    const targets = targetsOf(ds);
    const result: Record<string, unknown> = {};
    // one output decision: the call gives its value; more: a context with a value for each one
    // (the engine names each output by the name of the decision in its own model, and an output of an imported
    // model with the name of another output by its name with the import name, since 1.21). A service whose type is
    // a list gives that context as the one item of a list (a value becomes a list of one): the outputs are in that item.
    const one = (v: unknown): unknown => (targets.length > 1 && Array.isArray(v) && v.length === 1 ? v[0] : v);
    const json = one(called.json);
    const feel = one(called.value);
    const keyOf = (n: Node) => (n.name !== n.d.name && targets.filter((t) => t.d.name === n.d.name).length > 1 ? n.name : n.d.name);
    if (targets.length === 1) result[targets[0].name] = called.json ?? null;
    else for (const n of targets) result[n.name] = isRecord(json) ? json[keyOf(n)] ?? null : null;
    // the FEEL values next to the JSON, for the compare of a test case
    const context = feel && typeof feel === 'object' && !Array.isArray(feel) ? (feel as Record<string, unknown>) : undefined;
    feelOf.set(result, Object.fromEntries(targets.map((n) => [n.name, targets.length === 1 ? called.value : context?.[keyOf(n)]])));
    for (const text of [...wrong, ...called.issues.map(issueText)]) if (!problems.includes(text)) problems.push(text);
    const failed = wrong.length > 0 || called.issues.some(isFault);
    const out: DecisionOutcome = { decision: ds.name, status: 'decided', result };
    // the decisions that ran inside the call (since 1.19): their reasons, as for a decision of the model
    const inside = { decisions: called.decisions ?? {} } as EvaluationResult;
    if (explain !== 'none') {
      const given = ds.inputDecisions.map((id) => elementOf(id)?.name ?? id);
      const reasons = briefWhy(targets, inside);
      out.why = [
        `"${ds.name}" is a decision service: it ran as one call${given.length ? `, with the values given for ${given.map((n) => `"${n}"`).join(', ')}` : ''}.`,
        ...(reasons.length ? reasons : targets.map((n) => `${n.name} is ${show(engineModule.fromJson(result[n.name]), 200)}.`)),
      ];
    }
    if (explain === 'full')
      out.trace = {
        decisions: closure(targets).map((d) => stepOf(d, inside)).filter((x): x is TraceStep => !!x).reverse(),
        calls: called.invocations.map((c) => ({ function: c.elementName, ...(c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId)!.name } : {}), arguments: c.arguments, result: c.json ?? null })),
      };
    return finish(out, failed, problems);
  };

  /** `decide` with an engine that is ready (the clock of `now` is in it). */
  const decideWith = (eng: Engine, inputs: unknown, options: DecideOptions): DecisionOutcome => {
    const target = find(options.decision);
    const name = typeof target === 'string' ? options.decision ?? '' : target.name;
    if (typeof target === 'string') return { decision: name, status: 'error', problems: [target] };
    if (!isRecord(inputs)) return { decision: name, status: 'error', problems: ['The inputs must be a JSON object with a value for each input, by input name.'] };
    const explain = options.explain ?? 'brief';
    if (!['none', 'brief', 'full'].includes(explain)) return { decision: name, status: 'error', problems: [`"explain" must be none, brief or full, not ${JSON.stringify(explain)}.`] };
    const targets = targetsOf(target);
    if (asFunction(target)) return callService(target, inputs, options, eng, explain);
    const ids = targets.map((n) => n.key);
    const known = inputsOf(targets);
    const problems: string[] = [];
    const knownNames = new Set(known.map((i) => i.name));
    for (const key of Object.keys(inputs)) {
      if (knownNames.has(key)) continue;
      // an input of the model that this decision does not read (the engine reports a name that the model does not have)
      if (modelInputs.has(key)) problems.push(`"${key}" is an input of the model, but "${name}" does not use it.`);
      // the name of a decision: the model makes its value, the engine does not read a value for it (since 1.17.5)
      else if (elementNames.has(key)) problems.push(`"${key}" is a decision of the model, not an input: the model makes its value, so the value given for it is not used.`);
    }
    const missing = new Set(eng.missingInputs(inputs, ids));
    // the values as the engine reads them: an input can come by id, by namespace or nested under an import name
    const read = eng.readInputs(inputs);
    // a name that no input reads: the engine says so when it decides; with missing inputs it does not decide
    const unknown = read.unknown.map((key) => `The input value "${key}" is not used: the model has no input data element with this name.${wrapHint(key, inputs)}`);
    const absent: DecisionInputInfo[] = [];
    for (const i of known) if (!missing.has(i.name)) absentFields(inputInfo(i).schema, read.values[i.name], i.name, absent);
    // the problems of the given values (wrong type, a value that is not allowed, a field with a typing fault)
    const inputIds = new Set(known.map((i) => i.id));
    const wrongAll = read.issues.filter((i) => i.elementId !== undefined && inputIds.has(i.elementId)).map(issueText);
    const wrong = wrongAll.filter((t, n) => wrongAll.indexOf(t) === n);
    if ((missing.size || absent.length) && !options.allowMissing) {
      // correct them with the missing ones
      const all = [...problems, ...unknown, ...wrong];
      return { decision: name, status: 'needs-input', needs: [...known.filter((i) => missing.has(i.name)).map(inputInfo), ...absent], ...(all.length ? { problems: all } : {}) };
    }
    // a value of the wrong type or not allowed: no decision, as the engine would read it as null (since 1.17.5)
    const refused = read.issues.filter((i) => i.severity === 'error').map(issueText);
    if (refused.length) {
      const all = [...problems, ...unknown, ...refused.filter((t, n) => refused.indexOf(t) === n)];
      return { decision: name, status: 'error', problems: all };
    }
    const empty = [...missing, ...absent.map((a) => a.name)];
    if (empty.length) problems.push(`No value for ${empty.map((m) => `"${m}"`).join(', ')}: read as null.`);
    const evaluation = eng.evaluate(inputs, ids);
    const result: Record<string, unknown> = {};
    for (const n of targets) result[n.name] = evaluation.decisions[n.key]?.json ?? null;
    feelOf.set(result, Object.fromEntries(targets.map((n) => [n.name, evaluation.decisions[n.key]?.value])));
    for (const issue of evaluation.issues) {
      const text = issueText(issue);
      if (!problems.includes(text)) problems.push(text);
    }
    const failed = evaluation.issues.some(isFault);
    const out: DecisionOutcome = { decision: name, status: 'decided', result };
    if (explain === 'brief') out.why = briefWhy(targets, evaluation);
    if (explain === 'full') {
      out.why = briefWhy(targets, evaluation);
      out.trace = {
        decisions: closure(targets).map((d) => stepOf(d, evaluation)).filter((s): s is TraceStep => !!s).reverse(),
        calls: evaluation.invocations.map((c) => ({ function: c.elementName, ...(c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId)!.name } : {}), arguments: c.arguments, result: c.json ?? null })),
      };
    }
    return finish(out, failed, problems);
  };

  /**
   * One test case as `decide` runs it. Each expected value of a result of an offered decision comes from `decide`
   * with that decision; a decision service with input decisions gets the values of those decisions as an agent
   * makes them (`decide --decision` with the inputs of the case), unless the case gives them. Another decision of
   * the model comes from `decide` with its own name; a decision of an imported model from the whole model.
   */
  const checkCase = (eng: Engine, c: TestCaseLike): CheckOutcome['cases'][number] => {
    const expect = isRecord(c.expect) ? c.expect : {};
    const inputs = isRecord(c.inputs) ? c.inputs : {};
    const keys = Object.keys(expect);
    if (!keys.length) return { name: c.name, pass: true, skipped: true };
    const mismatches: { decision: string; expected: unknown; actual: unknown }[] = [];
    const problems: string[] = [];
    const compare = (key: string, actual: unknown, feel: unknown) => {
      if (!matchesExpected(expect[key], actual, feel)) mismatches.push({ decision: key, expected: expect[key], actual });
    };
    // a value that no input reads, or a field with a typing fault: the case does not test what it says
    const read = eng.readInputs(inputs);
    for (const key of read.unknown) if (!elementNames.has(key)) problems.push(`The input value "${key}" is not used: the model has no input data element with this name.`);
    for (const i of read.issues) if (i.code === 'INPUT_FIELD') problems.push(issueText(i));
    // the keys by the decision that `decide` makes for them
    const groups = new Map<string, string[]>();
    const rest: string[] = [];
    for (const key of keys) {
      const by = decisions.find((d) => d.results.some((r) => r.name === key))?.name ?? (byName(key) ? key : undefined);
      if (by === undefined) rest.push(key);
      else groups.set(by, [...(groups.get(by) ?? []), key]);
    }
    const opts: DecideOptions = { explain: 'none', allowMissing: true };
    /** A decision with no result: the case fails with its problems, as an agent would get no result. */
    const failWith = (decision: string, out: DecisionOutcome, wanted: string[]) => {
      problems.push(...(out.problems ?? []).map((p) => `${decision}: ${p}`));
      if (!out.problems?.length) problems.push(`${decision}: decide gives the status "${out.status}".`);
      for (const k of wanted) mismatches.push({ decision: k, expected: expect[k], actual: `no result (${decision}: ${out.status})` });
    };
    groups: for (const [decision, wanted] of groups) {
      const target = byName(decision);
      let given = inputs;
      if (target && asFunction(target)) {
        given = { ...inputs };
        for (const p of parametersOf(target)) {
          if (given[p.name] !== undefined || !p.fromDecision) continue;
          const made = decideWith(eng, inputs, { ...opts, decision: p.fromDecision.name });
          // an input decision with an error: the service must not run with that value missing (read as null)
          if (made.status !== 'decided' || !made.result) {
            failWith(p.fromDecision.name, made, wanted);
            continue groups;
          }
          given[p.name] = made.result[p.fromDecision.name] ?? null;
          for (const k of p.fromDecision.inputs) if (!params(target).has(k)) delete given[k];
        }
      }
      const out = decideWith(eng, given, { ...opts, decision });
      if (out.status !== 'decided') {
        failWith(decision, out, wanted);
        continue;
      }
      const feel = out.result ? feelOf.get(out.result) : undefined;
      const names = Object.keys(out.result ?? {});
      for (const k of wanted) {
        // the name of a decision service is not one of its results: the case must name an output decision
        if (!names.includes(k)) mismatches.push({ decision: k, expected: expect[k], actual: `not a result of "${decision}": its results are ${names.map((n) => `"${n}"`).join(', ')}` });
        else compare(k, out.result![k], feel?.[k]);
      }
    }
    if (rest.length) {
      const evaluation = eng.evaluate(inputs);
      for (const key of rest) {
        // a decision of an imported model by itself, with the same rule as `decide`: a fault in it or in a decision
        // that it needs (a division by zero) gives no result, not a null that a case can expect (since 1.27.2)
        const own = eng.evaluate(inputs, [key]);
        const found = !own.issues.some((i) => i.code === 'UNKNOWN_DECISION') && key in own.values;
        if (found) {
          const faults = own.issues.filter(isFault).map(issueText);
          if (faults.length) {
            problems.push(...faults.map((f) => `${key}: ${f}`));
            mismatches.push({ decision: key, expected: expect[key], actual: `no result (${key}: error)` });
          } else compare(key, own.values[key], feelValueOf(own, key));
        } else if (!(key in evaluation.values)) mismatches.push({ decision: key, expected: expect[key], actual: 'no such decision' });
        else compare(key, evaluation.values[key], feelValueOf(evaluation, key));
      }
      if (mismatches.length) problems.push(...evaluation.issues.filter((i) => i.severity === 'error').map(issueText));
    }
    const pass = mismatches.length === 0 && problems.length === 0;
    return { name: c.name, pass, ...(mismatches.length ? { mismatches } : {}), ...(!pass && problems.length ? { problems: [...new Set(problems)] } : {}) };
  };
  const params = (ds: DecisionService) => new Set(parametersOf(ds).map((p) => p.name));

  const decider: Decider = {
    model,
    decisions,
    otherDecisions,
    info: (name) => {
      const e = byName(name);
      return e ? decisions.find((d) => d.name === e.name) ?? infoOf(e) : undefined;
    },
    inputSchema: (name) => {
      const info = decider.info(name);
      if (!info) return undefined;
      return {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        title: `The inputs of "${info.name}"`,
        type: 'object',
        properties: Object.fromEntries(info.inputs.map((i) => [i.name, { ...i.schema, ...(i.description && !i.schema.description ? { description: i.description } : {}) }])),
        required: info.inputs.map((i) => i.name),
      };
    },
    decide: (inputs, options = {}) => {
      const eng = engineAt(options.now);
      if (typeof eng === 'string') return { decision: options.decision ?? '', status: 'error', problems: [eng] };
      return decideWith(eng, inputs, options);
    },
    check: (cases, now) => {
      const eng = engineAt(now);
      const out: CheckOutcome = { total: cases.length, passed: 0, failed: 0, skipped: 0, cases: [] };
      for (const c of cases) {
        const one = typeof eng === 'string' ? { name: c.name, pass: false, problems: [eng] } : checkCase(eng, c);
        if (one.skipped) out.skipped!++;
        else if (one.pass) out.passed++;
        else out.failed++;
        out.cases.push(one);
      }
      return out;
    },
  };
  return { decider, problems: [], ...(warnings.length ? { warnings } : {}) };
}
