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
import { matchesExpected } from './compare';
import { typeName, typeSchema, type JsonSchema } from './schema';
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
  cases: { name: string; pass: boolean; mismatches?: { decision: string; expected: unknown; actual: unknown }[]; problems?: string[] }[];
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
  /** Runs test cases: all decisions, then each expected value by decision name. */
  check(cases: TestCaseLike[], now?: string): CheckOutcome;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A hint for a case in the form of a test case, or of the example of `describe`: { "inputs": { … } }. */
const wrapHint = (key: string, inputs: Record<string, unknown>) =>
  key === 'inputs' && isRecord(inputs.inputs) ? ' Give the input values at the top level of the case ({"<input name>": <value>, …}), not inside "inputs". The "example" of describe has them in its "inputs".' : '';
/** A typeRef without the `feel:` prefix of the built-in types. */
const plain = (typeRef: string) => typeRef.trim().replace(/^feel:/, '');
const issueText = (i: Issue) => (i.elementName && !i.message.includes(i.elementName) ? `${i.elementName}: ${i.message}` : i.message);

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
export function createDecider(source: DecisionModelSource): { decider?: Decider; problems: string[] } {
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
  problems.push(...engine.validate().filter((i) => i.severity === 'error').map(issueText));
  if (problems.length) return { problems: [...new Set(problems)] };

  const decisionsOfModel = model.drgElements.filter((e): e is Decision => e.kind === 'decision');
  const services = model.drgElements.filter((e): e is DecisionService => e.kind === 'decisionService');
  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const modelInputs = new Set(model.drgElements.filter((e) => e.kind === 'inputData').map((e) => e.name));
  const byName = (name: string) => services.find((s) => s.name === name) ?? decisionsOfModel.find((d) => d.name === name);

  let offered: (Decision | DecisionService)[];
  if (source.decisions?.length) {
    offered = [];
    for (const name of source.decisions) {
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
   * and the service does not evaluate them. Its parameters are its input data, then its input decisions.
   */
  const asFunction = (e: Decision | DecisionService): e is DecisionService => e.kind === 'decisionService' && e.inputDecisions.length > 0;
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
        const type = typeName(engine, typeRef);
        return {
          name,
          ...(type ? { type } : {}),
          ...(d.question?.trim() ? { question: d.question.trim() } : {}),
          ...(d.allowedAnswers?.trim() ? { allowedAnswers: d.allowedAnswers.trim() } : {}),
          schema: typeSchema(engine, typeRef),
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
    return byName(name) ?? `"${name}" is not a decision of this model. The decisions: ${offered.map((e) => `"${e.name}"`).join(', ')}.`;
  };
  const engineAt = (now: string | undefined): Engine | string => {
    if (now === undefined) return engine;
    const time = new Date(now);
    if (Number.isNaN(time.getTime())) return `"now" must be a time as ISO text, for example 2026-12-09T10:00:00Z, not ${JSON.stringify(now)}.`;
    return engineModule.createEngine(model, { imports, now: time });
  };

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
    const missing = params.filter((p) => inputs[p.name] === undefined);
    for (const p of params) absentFields(p.schema, inputs[p.name], p.name, missing);
    if (missing.length && !options.allowMissing) return { decision: ds.name, status: 'needs-input', needs: missing, ...(problems.length ? { problems } : {}) };
    if (missing.length) problems.push(`No value for ${missing.map((m) => `"${m.name}"`).join(', ')}: read as null.`);
    // by position: the engine names a parameter of an imported element without the import name
    const called = eng.invoke(ds.name, params.map((p) => inputs[p.name] ?? null));
    const targets = targetsOf(ds);
    const result: Record<string, unknown> = {};
    // one output decision: the call gives its value; more: a context with a value for each one
    // (the engine names each output by the name of the decision in its own model)
    if (targets.length === 1) result[targets[0].name] = called.json ?? null;
    else for (const n of targets) result[n.name] = isRecord(called.json) ? called.json[n.d.name] ?? null : null;
    for (const issue of called.issues) {
      const text = issueText(issue);
      if (!problems.includes(text)) problems.push(text);
    }
    const failed = called.issues.some((i) => i.severity === 'error');
    const out: DecisionOutcome = { decision: ds.name, status: failed ? 'error' : 'decided', result };
    if (explain !== 'none') {
      out.why = [
        `"${ds.name}" is a decision service with input decisions: it ran as one call, with the values given for ${ds.inputDecisions.map((id) => elementOf(id)?.name ?? id).map((n) => `"${n}"`).join(', ')}. The rules of the decisions inside the service are not reported for such a call.`,
        ...targets.map((n) => `${n.name} is ${show(engineModule.fromJson(result[n.name]), 200)}.`),
      ];
    }
    if (explain === 'full') out.trace = { decisions: [], calls: called.invocations.map((c) => ({ function: c.elementName, ...(c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId)!.name } : {}), arguments: c.arguments, result: c.json ?? null })) };
    if (problems.length) out.problems = problems;
    return out;
  };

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
      const target = find(options.decision);
      const name = typeof target === 'string' ? options.decision ?? '' : target.name;
      if (typeof target === 'string') return { decision: name, status: 'error', problems: [target] };
      if (!isRecord(inputs)) return { decision: name, status: 'error', problems: ['The inputs must be a JSON object with a value for each input, by input name.'] };
      const explain = options.explain ?? 'brief';
      if (!['none', 'brief', 'full'].includes(explain)) return { decision: name, status: 'error', problems: [`"explain" must be none, brief or full, not ${JSON.stringify(explain)}.`] };
      const eng = engineAt(options.now);
      if (typeof eng === 'string') return { decision: name, status: 'error', problems: [eng] };
      const targets = targetsOf(target);
      if (asFunction(target)) return callService(target, inputs, options, eng, explain);
      const ids = targets.map((n) => n.key);
      const known = inputsOf(targets);
      const problems: string[] = [];
      // an input of the model that this decision does not read (the engine reports a name that the model does not have)
      const knownNames = new Set(known.map((i) => i.name));
      for (const key of Object.keys(inputs)) {
        if (!knownNames.has(key) && modelInputs.has(key)) problems.push(`"${key}" is an input of the model, but "${name}" does not use it.`);
      }
      const missing = new Set(eng.missingInputs(inputs, ids));
      // the values as the engine reads them: an input can come by id, by namespace or nested under an import name
      const read = eng.readInputs(inputs);
      // a name that no input reads: the engine says so when it decides; with missing inputs it does not decide
      const unknown = read.unknown.map((key) => `The input value "${key}" is not used: the model has no input data element with this name.${wrapHint(key, inputs)}`);
      const absent: DecisionInputInfo[] = [];
      for (const i of known) if (!missing.has(i.name)) absentFields(inputInfo(i).schema, read.values[i.name], i.name, absent);
      if ((missing.size || absent.length) && !options.allowMissing) {
        // the problems of the given values (wrong type, a field with a typing fault): correct them with the missing ones
        const inputIds = new Set(known.map((i) => i.id));
        const wrong = read.issues.filter((i) => i.elementId !== undefined && inputIds.has(i.elementId)).map(issueText);
        const all = [...problems, ...unknown, ...wrong.filter((t, n) => wrong.indexOf(t) === n)];
        return { decision: name, status: 'needs-input', needs: [...known.filter((i) => missing.has(i.name)).map(inputInfo), ...absent], ...(all.length ? { problems: all } : {}) };
      }
      const empty = [...missing, ...absent.map((a) => a.name)];
      if (empty.length) problems.push(`No value for ${empty.map((m) => `"${m}"`).join(', ')}: read as null.`);
      const evaluation = eng.evaluate(inputs, ids);
      const result: Record<string, unknown> = {};
      for (const n of targets) result[n.name] = evaluation.decisions[n.key]?.json ?? null;
      for (const issue of evaluation.issues) {
        const text = issueText(issue);
        if (!problems.includes(text)) problems.push(text);
      }
      const failed = evaluation.issues.some((i) => i.severity === 'error');
      const out: DecisionOutcome = { decision: name, status: failed ? 'error' : 'decided', result };
      if (explain === 'brief') out.why = briefWhy(targets, evaluation);
      if (explain === 'full') {
        out.why = briefWhy(targets, evaluation);
        out.trace = {
          decisions: closure(targets).map((d) => stepOf(d, evaluation)).filter((s): s is TraceStep => !!s).reverse(),
          calls: evaluation.invocations.map((c) => ({ function: c.elementName, ...(c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId)!.name } : {}), arguments: c.arguments, result: c.json ?? null })),
        };
      }
      if (problems.length) out.problems = problems;
      return out;
    },
    check: (cases, now) => {
      const eng = engineAt(now);
      const out: CheckOutcome = { total: cases.length, passed: 0, failed: 0, cases: [] };
      for (const c of cases) {
        if (typeof eng === 'string') { out.failed++; out.cases.push({ name: c.name, pass: false, problems: [eng] }); continue; }
        const evaluation = eng.evaluate(c.inputs ?? {});
        const mismatches = Object.entries(c.expect ?? {})
          .filter(([decision, expected]) => !(decision in evaluation.values) || !matchesExpected(expected, evaluation.values[decision]))
          .map(([decision, expected]) => ({ decision, expected, actual: decision in evaluation.values ? evaluation.values[decision] : 'no such decision' }));
        const errors = evaluation.issues.filter((i) => i.severity === 'error').map(issueText);
        const pass = mismatches.length === 0;
        if (pass) out.passed++; else out.failed++;
        out.cases.push({ name: c.name, pass, ...(mismatches.length ? { mismatches } : {}), ...(!pass && errors.length ? { problems: errors } : {}) });
      }
      return out;
    },
  };
  return { decider, problems: [] };
}
