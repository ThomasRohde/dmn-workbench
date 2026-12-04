/**
 * The notes of one test case: what is wrong with its input values, and the problems of its evaluation.
 *
 * A test case with an input in a wrong form can pass for a wrong reason: the model reads "no value", and a rule
 * for "no value" gives the expected result. So a warning never makes a case fail, but every answer and the
 * test rail show it.
 */
import { createEngine } from './engine';
import type { DmnModel, EvaluationResult, ItemDefinition } from './engine';

export interface CaseNotes {
  /** An input value does not fit the model: a wrong kind, a wrong form, an unknown name or field, no value. */
  inputWarnings: string[];
  /** The problems of the evaluation itself, for example a name that is not known. */
  problems: string[];
  /** A field of a structure with no value. A case can leave a field out on purpose, so this is not a warning. */
  remarks: string[];
}

/** The codes of the engine for a problem with an input value. */
const INPUT_CODES = new Set(['INPUT_TYPE', 'INPUT_NOT_ALLOWED', 'INPUT_FIELD', 'UNKNOWN_INPUT', 'INPUT_CONFLICT']);
/** Problems of the model, not of the case. The check of the model says them one time. */
const OF_THE_MODEL = new Set(['UNKNOWN_DECISION', 'NO_LOGIC', 'CYCLE', 'BROKEN_LINK', 'UNSUPPORTED', 'EMPTY_EXPRESSION']);
const MAX_REMARKS = 12;

const own = (o: unknown, key: string): o is Record<string, unknown> => typeof o === 'object' && o !== null && Object.prototype.hasOwnProperty.call(o, key);

function missingFields(model: DmnModel, v: unknown, typeRef: string | undefined, label: string, out: string[], depth: number): void {
  if (v === null || v === undefined || !typeRef || depth > 20) return;
  const item = model.itemDefinitions.find(t => t.name === typeRef);
  if (item) missingInItem(model, v, item, label, out, depth, false);
}
function missingInItem(model: DmnModel, v: unknown, item: ItemDefinition, label: string, out: string[], depth: number, element: boolean): void {
  if (v === null || v === undefined || depth > 20) return;
  if (item.isCollection && !element) {
    if (Array.isArray(v)) v.forEach((x, i) => missingInItem(model, x, item, `${label}[${i + 1}]`, out, depth + 1, true));
    return;
  }
  if (item.components.length) {
    if (typeof v !== 'object' || Array.isArray(v)) return;
    for (const c of item.components) {
      if (!own(v, c.name)) out.push(`"${label}" has no value for the field "${c.name}".`);
      else missingInItem(model, (v as Record<string, unknown>)[c.name], c, `${label}.${c.name}`, out, depth + 1, false);
    }
    return;
  }
  missingFields(model, v, item.typeRef, label, out, depth + 1);
}

type MissingInputs = { missingInputs(inputs: Record<string, unknown>, decisions?: string | string[]): string[] };
const engineOf = (model: DmnModel): MissingInputs | null => { try { return createEngine(model) as unknown as MissingInputs; } catch { return null; } };

/** A warning for each input that a decision (one of `decisions`, or any) reads and that has no value. */
export function missingInputWarnings(runner: MissingInputs | null, inputs: Record<string, unknown>, decisions?: string[]): string[] {
  try {
    return (runner?.missingInputs(inputs, decisions) ?? []).map(name => `The input "${name}" has no value. A decision reads it, and gets null.`);
  } catch {
    return [];
  }
}

/**
 * The notes of a case. `evaluation`: what the engine gave for these inputs. `modelProblems`: the messages of the
 * check of the model, so that a problem of the model is not said again for each case. `runner`: the engine of
 * the model, when the caller has one already.
 */
export function caseNotes(model: DmnModel, inputs: Record<string, unknown> | undefined, evaluation: EvaluationResult | null | undefined, modelProblems: Set<string> = new Set(), runner?: MissingInputs): CaseNotes {
  const inputWarnings: string[] = [], problems: string[] = [], remarks: string[] = [];
  const add = (list: string[], text: string) => { if (!list.includes(text)) list.push(text); };
  for (const i of evaluation?.issues ?? []) {
    if (INPUT_CODES.has(i.code)) add(inputWarnings, i.message);
    else if (!OF_THE_MODEL.has(i.code) && !i.code.startsWith('IMPORT_') && !modelProblems.has(i.message)) add(problems, i.message);
  }
  const values = inputs ?? {};
  // The inputs that a decision reads and that have no value: of this model and of imported models. The engine
  // knows under which names it takes a value, so it says which inputs got none.
  for (const text of missingInputWarnings(runner ?? engineOf(model), values)) add(inputWarnings, text);
  for (const e of model.drgElements) {
    if (e.kind !== 'inputData') continue;
    const key = own(values, e.name) ? e.name : own(values, e.id) ? e.id : undefined;
    if (key !== undefined) missingFields(model, values[key], e.variable.typeRef, e.name, remarks, 0);
  }
  if (remarks.length > MAX_REMARKS) {
    const more = remarks.length - MAX_REMARKS;
    remarks.length = MAX_REMARKS;
    remarks.push(`And ${more} more ${more === 1 ? 'field' : 'fields'} with no value.`);
  }
  return { inputWarnings, problems, remarks };
}

/** The warnings of a result: of the input and of the evaluation. Remarks are not warnings. */
export const warningsOf = (r?: { notes?: CaseNotes } | null): string[] => [...(r?.notes?.inputWarnings ?? []), ...(r?.notes?.problems ?? [])];

/** The notes as fields of an answer: only the lists that have something. */
export function noteFields(r?: { notes?: CaseNotes } | null): { inputWarnings?: string[]; problems?: string[]; remarks?: string[] } {
  const n = r?.notes;
  return {
    ...(n?.inputWarnings.length ? { inputWarnings: n.inputWarnings } : {}),
    ...(n?.problems.length ? { problems: n.problems } : {}),
    ...(n?.remarks.length ? { remarks: n.remarks } : {}),
  };
}

/** One sentence for the top of an answer, so that an assistant cannot miss the warnings. */
export const warningNote = (n: number, what = 'test case', plural = 'test cases'): string =>
  `${n} ${n === 1 ? `${what} has` : `${plural} have`} a warning: an input value does not fit the model, or the evaluation had a problem. Such a case can pass for a wrong reason. Read "inputWarnings" and "problems", and fix the input or the model.`;
