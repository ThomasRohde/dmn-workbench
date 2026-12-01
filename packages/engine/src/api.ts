/**
 * Result types of the public engine API (see index.ts for the functions).
 */
import type { DmnModel, Issue } from './model';
import type { FeelValue } from './feel/values';

export interface ParseDmnResult {
  /** The model. Present when the XML could be read, even if there are issues. */
  model?: DmnModel;
  issues: Issue[];
}

/** Input values by input data name (or id). Plain JSON is accepted and converted to the declared types. */
export type InputValues = Record<string, unknown>;

export interface EvaluationResult {
  /** True when no decision reported an error. */
  ok: boolean;
  /** Results by decision id, for the target decisions and every decision they need. */
  decisions: Record<string, DecisionResult>;
  /** The same results by decision name, as plain JSON values (handy for tests and wizards). */
  values: Record<string, unknown>;
  /** All issues of this run (input problems and decision problems). */
  issues: Issue[];
  /** Every call of a BKM or decision service in this run, in call order (at most 500). */
  invocations: InvocationTrace[];
}

export interface DecisionResult {
  id: string;
  name: string;
  /** The FEEL value. Use `toJson` or `formatValue` to show it. `null` when the decision failed. */
  value: FeelValue;
  /** The value as plain JSON (dates and durations as ISO strings). */
  json: unknown;
  issues: Issue[];
  /** Present when the decision logic is a boxed context: the value of each entry, in order. */
  entries?: { name: string; value: FeelValue; json: unknown }[];
  /** Present when the decision logic is a decision table: why this result came out. */
  table?: TableTrace;
}

export interface TableTrace {
  hitPolicy: string;
  /** The value of each input expression, in column order. */
  inputValues: FeelValue[];
  /** Indexes (from 0) of the rules where every input cell matched. */
  matchedRules: number[];
  /** The rules that give the result (for FIRST or PRIORITY this is one of the matched rules). */
  selectedRules: number[];
  /** For each rule and each input column: did the cell match? `null` if the cell had an error. */
  cellMatches: (boolean | null)[][];
  /** True when no rule matched and the default output was used (or the result is null). */
  usedDefault: boolean;
}

export interface FeelResult {
  value: FeelValue;
  json: unknown;
  /** Syntax errors (value is null) and evaluation warnings (for example a name that is not known). */
  issues: Issue[];
}

export interface EvaluateOptions {
  /** Fixed "now" for `now()` and `today()`, so that tests give the same result each time. */
  now?: Date;
}

/** One call of a BKM or decision service during an evaluation. */
export interface InvocationTrace {
  /** id and name of the BKM or decision service that was called. */
  elementId: string;
  elementName: string;
  /** id of the decision that (directly or through other BKMs) made the call. */
  callerId?: string;
  /** Argument values by parameter name, as plain JSON. */
  arguments: Record<string, unknown>;
  value: FeelValue;
  json: unknown;
}

/** Result of the gap and overlap check of one decision table. */
export interface TableAnalysis {
  /**
   * 'complete': no gaps and no overlaps that break the hit policy.
   * 'problems': see `gaps` and `overlaps`.
   * 'unknown': the table cannot be checked (see `reason`), for example because a cell uses a variable.
   */
  status: 'complete' | 'problems' | 'unknown';
  /** Plain-English text for the status, ready to show. */
  summary: string;
  reason?: string;
  /** Input combinations that no rule covers. */
  gaps: { description: string; example: Record<string, unknown>; cells: string[] }[];
  /** Input combinations that more than one rule covers. `conflict` is true when those rules give different outputs. */
  /** `cells` has one unary test text for each input column (`-` for any value): ready to use as the input cells of a new rule. */
  overlaps: { rules: number[]; conflict: boolean; description: string; example: Record<string, unknown>; cells: string[] }[];
}
