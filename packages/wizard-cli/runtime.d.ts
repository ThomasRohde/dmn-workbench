/**
 * @trohde/dmn/runtime (since 1.19): the evaluator of DMN Workbench, for a browser, Node or a worker. No files and no
 * Node. Give the DMN XML of a model (and of the models that it imports), then decide with JSON inputs. The same
 * model and the same inputs always give the same answer: a model that reads the clock (`now()`, `today()`) gets the
 * time that you give in `now`.
 *
 *   import { createDecider } from '@trohde/dmn/runtime';
 *   const made = createDecider({ dmnXml });
 *   if (made.decider) made.decider.decide({ Applicant: { age: 34 } }, { decision: 'Pre-approval' });
 *
 * The reference: docs/targets.md of DMN Workbench.
 */

/** A JSON Schema (2020-12) of an input or a result. */
export type JsonSchema = Record<string, unknown>;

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
  /** A parameter of a decision service that is an input decision: the caller gives the value of that decision. */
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
  /** The time for `now()` and `today()` in the model, as ISO text with a time zone offset. Default: the time of the call. */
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
  /** The value of each result decision, by name. An error has no result. */
  result?: Record<string, unknown>;
  /** The reason in short lines: for each result decision, the rule that gave it and the notes of that rule. */
  why?: string[];
  /** With `explain: 'full'`: every decision that was evaluated, and every call of a function. */
  trace?: { decisions: TraceStep[]; calls: { function: string; calledBy?: string; arguments: Record<string, unknown>; result: unknown }[] };
  /** With status `needs-input`: the inputs that have no value, and the fields that the inputs leave out, by path. */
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
  /** The cases with no expected values: they neither pass nor fail. */
  skipped?: number;
  cases: { name: string; pass: boolean; skipped?: boolean; mismatches?: { decision: string; expected: unknown; actual: unknown }[]; problems?: string[] }[];
}

export interface Decider {
  /** The model: its name, namespace and description, and more that is not part of this interface. */
  readonly model: { name: string; namespace: string; description?: string };
  /** The decisions that the model offers. */
  readonly decisions: DecisionInfo[];
  /** The other decisions of the model: `decide` takes them by name too. */
  readonly otherDecisions: string[];
  /** One offered decision, or any decision of the model, by name. */
  info(name: string): DecisionInfo | undefined;
  /** The inputs as one JSON Schema object, for the `inputs` of `decide`. */
  inputSchema(name: string): JsonSchema | undefined;
  decide(inputs: unknown, options?: DecideOptions): DecisionOutcome;
  /** Runs test cases as `decide` would. A case where `decide` gives an error fails. */
  check(cases: TestCaseLike[], now?: string): CheckOutcome;
}

/** Reads the model and makes its decider. With an error in the model there is no decider: read `problems`. */
export function createDecider(source: DecisionModelSource): { decider?: Decider; problems: string[]; warnings?: string[] };

/** The version of the package. */
export const VERSION: string;
