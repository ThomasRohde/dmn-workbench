/**
 * Result types of the public engine API (see index.ts for the functions).
 */
import type { DmnImport, DmnModel, InputData, Issue, ItemDefinition } from './model';
import type { FeelValue } from './feel/values';

export interface ParseDmnResult {
  /** The model. Present when the XML could be read, even if there are issues. */
  model?: DmnModel;
  issues: Issue[];
}

/**
 * Input values by input data name (or id). Plain JSON is accepted and converted to the declared types.
 * A value for an input of an imported model is given under its qualified name (`{ "rates.Customer": ... }`),
 * nested under the import name (`{ rates: { Customer: ... } }`) or by namespace (`{ "<namespace>#Customer": ... }`).
 */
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
  /**
   * For each BKM or decision service that was called in this run (by its id): the number of calls, and the
   * rules of its table that matched and that gave the result in any call. This counts every call, also the
   * calls after the first 500 that `invocations` does not have.
   */
  functionRules?: Record<string, FunctionRules>;
  /**
   * For each decision with a decision table (by its id): the rules that matched and that gave the result in
   * any evaluation of this run. A decision can be evaluated more than one time: a decision service evaluates
   * its decisions with the arguments of each call, and those results are not in `decisions`.
   */
  decisionRules?: Record<string, { matchedRules: number[]; selectedRules: number[] }>;
}
export interface FunctionRules {
  calls: number;
  matchedRules: number[];
  selectedRules: number[];
}

export interface DecisionResult {
  /** The id of the decision. For a decision of an imported model it is written as `namespace#id`. */
  id: string;
  name: string;
  /** Only for a decision of an imported model: the name with the import name in front, for example `rates.Base rate`. */
  qualifiedName?: string;
  /** Only for a decision of an imported model: the import name (for a nested import `outer.inner`). */
  importName?: string;
  /** Only for a decision of an imported model: the namespace of that model. */
  modelNamespace?: string;
  /** The FEEL value. Use `toJson` or `formatValue` to show it. `null` when the decision failed. */
  value: FeelValue;
  /** The value as plain JSON (dates and durations as ISO strings). */
  json: unknown;
  issues: Issue[];
  /**
   * Present when the decision logic is a boxed context: the value of each entry, in order. Since version 1.1 also
   * for a boxed conditional (the names `if`, and `then` or `else`: the branch that ran), and for a boxed filter or
   * loop (the name `in`: the list).
   */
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
  /**
   * The time zone offset of `now()` and `today()`, in seconds east of UTC (since 1.17.5): `now()` has this offset,
   * and `today()` is the date at this offset. Without it, `now()` is in UTC and `today()` is the date in the time
   * zone of the computer. `parseClock` gives both from a text such as "2026-12-09T23:30:00+01:00".
   */
  nowOffset?: number;
  /**
   * More names that the text can use, in addition to the names in the context. A name with spaces (`credit score`)
   * is read as one name only when the engine knows it: give the fields of a value that is null or an empty list now.
   */
  names?: Iterable<string>;
}

/**
 * Where the engine finds the models that a model imports: a map by namespace, or a function that
 * returns the model for an import (or undefined when it does not have it). `from` is the model that has the import.
 */
export type ImportSource = Record<string, DmnModel> | ((imp: DmnImport, from: DmnModel) => DmnModel | undefined);

export interface EngineOptions extends EvaluateOptions {
  /** The imported models. Models that these import must be given too (see `resolveImports`). */
  imports?: ImportSource;
}

/** The result of `resolveImports`: the imported models by namespace (ready for the `imports` option) and the problems. */
export interface ResolvedImports {
  imports: Record<string, DmnModel>;
  issues: Issue[];
}

/**
 * Gives the file of an import: DMN XML text or a model that is already read. Return undefined when there is no such file.
 * `from` is the model that has the import, so that a relative `locationURI` can be followed.
 */
export type ImportLoader = (locationURI: string | undefined, namespace: string, context: { import: DmnImport; from: DmnModel }) => string | DmnModel | undefined | null;
export type AsyncImportLoader = (locationURI: string | undefined, namespace: string, context: { import: DmnImport; from: DmnModel }) => string | DmnModel | undefined | null | Promise<string | DmnModel | undefined | null>;

/**
 * An input data element as `engine.inputsOf` returns it. For an input of an imported model, `name` is the
 * qualified name (`rates.Customer`), `id` is `namespace#id` and the type is written so that `engine.findType` finds it.
 */
export type EngineInput = InputData & {
  /** Only for an input of an imported model: the name inside that model. */
  localName?: string;
  importName?: string;
  modelNamespace?: string;
};

/** A type as `engine.findType` returns it, with the model it comes from. */
export interface FoundType {
  type: ItemDefinition;
  /** '' for a type of the model itself. Pass it to `findType` to look up the types that this type refers to. */
  importName: string;
  modelNamespace: string;
}

/** One call of a BKM or decision service during an evaluation. */
export interface InvocationTrace {
  /** id and name of the BKM or decision service that was called. For an element of an imported model the id is `namespace#id`. */
  elementId: string;
  elementName: string;
  /** Only for an element of an imported model: the import name and the namespace of that model. */
  importName?: string;
  modelNamespace?: string;
  /** id of the decision that (directly or through other BKMs) made the call. */
  callerId?: string;
  /** Argument values by parameter name, as plain JSON. */
  arguments: Record<string, unknown>;
  value: FeelValue;
  json: unknown;
  /** Present when the logic of the BKM is a decision table: the rules that matched in this call. */
  table?: TableTrace;
}

/** The number limits of the input columns of a decision table: the result of `tableLimits` (since 1.28.0). */
export interface TableLimits {
  hitPolicy: string;
  columns: {
    /** The input expression of the column, for example `Workload.RTO minutes`. */
    text: string;
    label?: string;
    /** The numbers that the cells compare with, from low to high. Empty when a cell uses other values or no number. */
    numbers: number[];
    /** True when the value of the column is always a whole number (for example a count). */
    whole: boolean;
    /** For a column that reads input data of this model: the name of the input data and the names of its fields. */
    path?: string[];
    /** 'input': the column reads input data (or a parameter). 'computed': it is the result of other logic. */
    source: 'input' | 'computed';
  }[];
}

/** One input column of a decision table, as the gap check sees it: the result of `tableColumns`. */
export interface TableColumn {
  /** The name of the column in the examples of the gap check: the input expression, else the label. */
  title: string;
  /** The input expression of the column, for example `Payment.amount`. */
  text: string;
  /**
   * The simple type behind the column after named types, for example `number`, `string` or `Any`: the type of the
   * input data, decision, parameter or field that the column reads, else the type that a calculation surely gives
   * (boolean for a comparison or a quantifier, number for a count). Not the typeRef of the input expression: the
   * engine does not check it. `list` when the column reads a list, also through a path (`Rows.amount` of a list of
   * rows). Left out when it is not known.
   */
  baseType?: string;
  /** The allowed values as unary tests texts: the input values of the column, then the allowed values and constraints of its type. */
  allowed: string[];
  /** True when the value is never below 0 (for example a count). */
  min0: boolean;
  /** True when the value is always a whole number (for example a count). */
  whole: boolean;
  /** 'input': the column reads input data (or a parameter). 'computed': it is the result of other logic. */
  source: 'input' | 'computed';
}

/** Result of the gap and overlap check of one decision table. */
export interface TableAnalysis {
  /**
   * 'complete': no gaps and no overlaps that break the hit policy. Rules can still match together: see `allowedOverlaps`.
   * 'problems': see `gaps` and `overlaps`.
   * 'unknown': the table cannot be checked (see `reason`), for example because a cell uses a variable.
   */
  status: 'complete' | 'problems' | 'unknown';
  /** Plain-English text for the status, ready to show. */
  summary: string;
  reason?: string;
  /**
   * How many groups of rules match together where the hit policy allows it (FIRST, PRIORITY, COLLECT and the like,
   * or ANY with the same output). They are not problems and not in `overlaps`. Left out when there are none,
   * and when the check is not sure that such input values are allowed (the `note` then says why).
   */
  allowedOverlaps?: number;
  /** A sentence about the allowed overlaps: that they are there, and how the hit policy picks the result. */
  note?: string;
  /**
   * The input columns that are computed (for example `count(Fleet.vehicles)` or the result of another decision),
   * when there are gaps or overlaps. The value of such a column in an `example` is not an input of the model.
   */
  computedColumns?: string[];
  /** Says in words what `computedColumns` means for the examples. */
  exampleNote?: string;
  /**
   * Input combinations that no rule covers in a table that collects: COLLECT with no aggregation, RULE ORDER and
   * OUTPUT ORDER give an empty list there, and COLLECT with COUNT gives 0. They are remarks, not problems, and
   * not in `gaps`. Left out when there are none.
   */
  emptyResults?: { description: string; example: Record<string, unknown>; cells: string[] }[];
  /** A sentence about `emptyResults`: what the table gives there. */
  emptyNote?: string;
  /** Input combinations that no rule covers. `example` has one value for each column, with the text of the column as its name. */
  gaps: { description: string; example: Record<string, unknown>; cells: string[] }[];
  /** Input combinations that more than one rule covers. `conflict` is true when those rules give different outputs. */
  /** `cells` has one unary test text for each input column (`-` for any value): ready to use as the input cells of a new rule. */
  overlaps: { rules: number[]; conflict: boolean; description: string; example: Record<string, unknown>; cells: string[] }[];
}
