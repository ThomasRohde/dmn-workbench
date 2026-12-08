/**
 * Form mode: a wizard for an ordinary DMN model without an intake decision. No DOM.
 *
 * The model gives everything that matters: the steps are the input data elements that the decision
 * needs, the fields come from the item definitions, the engine checks the values and gives the
 * result with its reasons. The sidecar only adds words and look. Without a sidecar the wizard works
 * with the names from the model.
 */
import type {
  ChoiceDisplay,
  EngineApi,
  EngineDecisionResult,
  EngineDrgElement,
  EngineEvaluation,
  EngineInstance,
  EngineItemDefinition,
  EngineModel,
  FormFieldCopy,
  FormNumberFormat,
  BlockCopy,
  FormSidecar,
  FormStepCopy,
  Tone,
} from './types';
import { kindsOf, textBlockOf, type TextBlock } from './blocks';
import { choiceDisplay } from './choices';
import { labelsOf, languageOf } from './types';
import { countOf, fillTemplate, fillWords, formatDate, formatNumber, formatTypedNumber, isDateText, lowerFirst, rangeHint, sentenceList, singular } from './format';

export type FieldKind = 'number' | 'text' | 'boolean' | 'date' | 'time' | 'datetime' | 'duration' | 'choice' | 'group' | 'any';
export type Segment = string | number;

export interface FormField {
  /** Path inside the input, with dots: `address.city`. An input without fields has the one path `value`. */
  path: string;
  /** Field name in the model. Empty for the root of an input. */
  name: string;
  /** The type name that the model gives this field, when it gives one (`number`, `tApplicant`). */
  typeRef?: string;
  label: string;
  help?: string;
  /** A "?" tip next to the label, from the sidecar. */
  tip?: string;
  unit?: string;
  placeholder?: string;
  kind: FieldKind;
  /** `radio`, `select`, `toggle`, `textarea`, `number`, `text` or `date`. */
  widget: string;
  /** A choice field: how the choices show (`display` of the sidecar when it fits). With `dropdown` the widget is `select`, else `radio`. */
  display?: ChoiceDisplay;
  choices?: { value: string | number | boolean; label: string; description?: string; tip?: string; icon?: string }[];
  /** A choice of numbers: a value with more digits than a JavaScript number is a text here, and still a number. */
  numeric?: true;
  /** True when the model allows a list of these values. */
  list: boolean;
  /** The fields of a group. */
  children: FormField[];
  /** A short hint from the allowed values of the model, for example "From 0 to 12". */
  hint?: string;
  /** From the sidecar. True: the step waits for a value. False: the field is marked "optional". */
  required?: boolean;
  /** For a list: the word for one item ("vehicle"). Missing when no safe word is found. */
  itemName?: string;
  /** For a list of groups: the label template of one item, from the sidecar. */
  itemTemplate?: string;
  /** A FEEL condition from the sidecar: the field shows only when it is true. */
  showIf?: string;
}

/** One input on a page. */
export interface FormPart {
  /** Name of the input data element. */
  input: string;
  /** The title of the input: the label of the sidecar, the title of its page, its label in the model, or its name in plain words. */
  title: string;
  root: FormField;
  /** All field paths of this input (for checking a sidecar). */
  paths: string[];
  /** The fields of the input that the page shows (`only`), by name. Missing: all of them. */
  only?: string[];
}

/** A field of a section: a field of the first level of an input, or a whole input (`segments` is empty). */
export interface SectionField {
  input: string;
  field: FormField;
  segments: Segment[];
}

/** A block of a page: a section with fields, or a block that is only text. `showIf`: a FEEL condition; the block shows only when it is true. */
export type FormBlock = ({ kind: 'section'; title: string; fields: SectionField[] } | TextBlock) & { showIf?: string };

/** A page of the form. Most pages have one input; a page can have more (`inputs`), or a part of one (`only`). */
export interface FormStep {
  /** Name of the first input on the page. */
  input: string;
  title: string;
  intro?: string;
  /** A "?" tip next to the title, from the sidecar. */
  tip?: string;
  /** The fields of the first input on the page. */
  root: FormField;
  /** All field paths of the first input on the page. */
  paths: string[];
  /** The inputs on the page, in order. */
  parts: FormPart[];
  /** A name for the page in the HTML: `Applicant`, `Fleet: vehicles`, `Loan request + Applicant`. */
  key: string;
  /** The place of the page in the `steps` of the sidecar. Missing when the sidecar does not list it. */
  copyIndex?: number;
  /** Sections, notes, texts and quotes, in order. Fields that no section names follow after them. */
  blocks?: FormBlock[];
}

export interface FormPlan {
  decision: { id: string; name: string; question?: string };
  /** The name of the model. */
  modelName: string;
  steps: FormStep[];
  /** Each input of the decision once, with all its fields: for the values, the record and the Submit message. */
  inputs: FormPart[];
  /** Things the author should know, for example that a decision was chosen by default. */
  notes: string[];
}

const SIMPLE: Record<string, FieldKind> = {
  number: 'number',
  string: 'text',
  boolean: 'boolean',
  date: 'date',
  time: 'time',
  'date and time': 'datetime',
  dateTime: 'datetime',
  'days and time duration': 'duration',
  'years and months duration': 'duration',
  dayTimeDuration: 'duration',
  yearMonthDuration: 'duration',
};

const has = (o: object | undefined | null, k: string): boolean => !!o && Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const RESERVED = ['constructor', 'prototype', '__proto__'];

/** Reads allowed values such as `"Low", "Medium"` or `1, 2, 3`. Gives null when the text is not a plain list of values. */
export function parseAllowedValues(text: string | undefined): (string | number | boolean)[] | null {
  if (!text || !text.trim()) return null;
  const parts: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === '\\') {
      current += ch + (text[++i] ?? '');
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (ch === ',' && !quoted) {
      parts.push(current);
      current = '';
    } else current += ch;
  }
  parts.push(current);
  const out: (string | number | boolean)[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (/^"(?:[^"\\]|\\.)*"$/.test(p)) {
      try {
        out.push(JSON.parse(p) as string);
      } catch {
        return null;
      }
    } else if (/^-?\d+(\.\d+)?$/.test(p)) {
      // A number with more digits than a JavaScript number keeps stays text: the engine reads it as the exact number.
      const digits = p.replace(/[-.]/g, '').replace(/^0+/, '').replace(/0+$/, '');
      out.push(digits.length > 15 ? p : Number(p));
    }
    else if (p === 'true' || p === 'false') out.push(p === 'true');
    else return null;
  }
  return out.length ? out : null;
}

/** Picks the decision to answer: the one the sidecar names, else the top decision of the model. */
function pickDecision(model: EngineModel, sidecar: FormSidecar | null | undefined, notes: string[]): EngineDrgElement {
  const decisions = model.drgElements.filter((e) => e.kind === 'decision');
  const wanted = sidecar?.model?.decision;
  const named = wanted ? decisions.find((d) => d.name === wanted) ?? decisions.find((d) => d.id === wanted) : undefined;
  if (named) return named;
  const required = new Set<string>();
  for (const d of decisions) for (const r of d.informationRequirements ?? []) if (r.requiredDecision) required.add(r.requiredDecision);
  const tops = decisions.filter((d) => !required.has(d.id));
  const chosen = tops[0] ?? decisions[0];
  if (tops.length > 1) {
    notes.push(`The model has ${tops.length} top decisions (${tops.map((d) => `"${d.name}"`).join(', ')}). The wizard answers "${chosen.name}". Set "model.decision" in the sidecar to choose another one.`);
  }
  return chosen;
}

/** The types of a model by name. The types of imported models are there under their qualified names (rates.tCustomer); a type of the model itself wins. */
export function typeIndex(engine: EngineApi, model: EngineModel): Map<string, EngineItemDefinition> {
  const types = new Map<string, EngineItemDefinition>();
  for (const t of engine.importedTypes?.(model) ?? []) types.set(t.name, t);
  for (const t of model.itemDefinitions) types.set(t.name, t);
  return types;
}

export interface TypeSource { typeRef?: string; isCollection?: boolean; allowedValues?: { text: string }; typeConstraint?: { text: string }; components?: EngineItemDefinition[]; description?: string }

/** Follows type names (tEmployment -> string) and collects what they say on the way: the base type, a list, the allowed values, the fields. */
export function resolveType(types: Map<string, EngineItemDefinition>, def: TypeSource): { kind: FieldKind; typeRef?: string; list: boolean; allowed?: string; values: (string | number | boolean)[] | null; components: EngineItemDefinition[]; description?: string } {
  let list = !!def.isCollection;
  let allowed = def.allowedValues?.text ?? def.typeConstraint?.text;
  let components = def.components ?? [];
  let typeRef = def.typeRef;
  let description = def.description;
  for (let i = 0; i < 20 && typeRef && types.has(typeRef) && !components.length; i++) {
    const t = types.get(typeRef)!;
    list = list || t.isCollection;
    allowed = allowed ?? t.allowedValues?.text ?? t.typeConstraint?.text;
    components = t.components;
    description = description ?? t.description;
    typeRef = t.typeRef;
  }
  const values = parseAllowedValues(allowed);
  let kind: FieldKind = components.length ? 'group' : typeRef && has(SIMPLE, typeRef) ? SIMPLE[typeRef] : 'any';
  if (kind !== 'group' && values) kind = 'choice';
  return { kind, typeRef, list, allowed, values, components, description };
}

/** Builds the steps and fields of a form wizard from the model. The sidecar adds wording and order. */
export function buildFormPlan(engine: EngineApi, model: EngineModel, sidecar?: FormSidecar | null): FormPlan {
  const notes: string[] = [];
  const decision = pickDecision(model, sidecar, notes);
  const types = typeIndex(engine, model);

  // `required: true` on a step: each of its fields is needed, unless the field says something else
  let stepRequired = false;
  const field = (name: string, path: string, def: { typeRef?: string; isCollection?: boolean; allowedValues?: { text: string }; typeConstraint?: { text: string }; components?: EngineItemDefinition[]; label?: string; description?: string }, copies: Record<string, FormFieldCopy>, fallbackLabel: string, depth = 0): FormField => {
    const namedType = def.typeRef;
    const { kind, list, allowed, values, components, description, typeRef: base } = resolveType(types, def);
    const copy = has(copies, path) ? copies[path] : {};
    const out: FormField = {
      path,
      name,
      label: copy.label ?? def.label ?? fallbackLabel,
      kind,
      widget: '',
      list,
      children: [],
      ...(namedType ? { typeRef: namedType } : {}),
      ...(copy.help ?? description ? { help: copy.help ?? description } : {}),
      ...(copy.tip ? { tip: copy.tip } : {}),
      ...(copy.unit ? { unit: copy.unit } : {}),
      ...(copy.placeholder ? { placeholder: copy.placeholder } : {}),
      ...(typeof copy.required === 'boolean' ? { required: copy.required } : {}),
      ...(typeof copy.showIf === 'string' && copy.showIf.trim() ? { showIf: copy.showIf } : {}),
      ...(kind === 'choice' && base === 'number' ? { numeric: true as const } : {}),
    };
    if (kind === 'number' && !values) {
      const hint = rangeHint(allowed, labelsOf(sidecar));
      if (hint) out.hint = hint;
    }
    if (list) {
      const one = copy.itemName ?? singular(name || fallbackLabel, namedType);
      if (one) out.itemName = one;
      if (copy.item && kind === 'group') out.itemTemplate = copy.item;
    }
    if (kind === 'choice') {
      out.choices = values!.map((value) => {
        const own = has(copy.choices, String(value)) ? copy.choices![String(value)] : undefined;
        const label = typeof own === 'string' ? own : own && typeof own === 'object' && typeof own.label === 'string' ? own.label : String(value);
        const tip = own && typeof own === 'object' && typeof own.tip === 'string' && own.tip ? own.tip : undefined;
        const icon = own && typeof own === 'object' && typeof own.icon === 'string' && own.icon ? own.icon : undefined;
        const description = own && typeof own === 'object' && typeof own.description === 'string' && own.description.trim() ? own.description : undefined;
        return { value, label, ...(description ? { description } : {}), ...(tip ? { tip } : {}), ...(icon ? { icon } : {}) };
      });
    }
    if (kind === 'group' && depth < 12) {
      out.children = components.map((c) => field(c.name, path === 'value' ? c.name : `${path}.${c.name}`, c, copies, sentence(c.name), depth + 1));
    }
    const fallback = kind === 'choice' ? (out.choices!.length <= 5 ? 'radio' : 'select') : kind === 'boolean' ? 'toggle' : kind === 'number' ? 'number' : kind === 'date' ? 'date' : kind === 'any' ? 'textarea' : 'text';
    const wanted = copy.widget;
    const fits = wanted && ((kind === 'choice' && (wanted === 'radio' || wanted === 'select')) || (kind === 'boolean' && (wanted === 'toggle' || wanted === 'radio')) || (kind !== 'choice' && kind !== 'boolean' && kind !== 'group' && ['textarea', 'text', 'number', 'date'].includes(wanted)));
    out.widget = fits ? wanted! : fallback;
    // `display` wins over `widget` for a choice field that is not a list
    if (kind === 'choice' && !list && typeof copy.display === 'string') {
      out.display = choiceDisplay(copy.display, { labels: out.choices!.map((c) => c.label) });
      out.widget = out.display === 'dropdown' ? 'select' : 'radio';
    }
    // not a list (an empty list is often right) and not a switch (a switch that is off is an answer)
    if (stepRequired && out.required === undefined && kind !== 'group' && !list && out.widget !== 'toggle') out.required = true;
    return out;
  };

  const instance = engine.createEngine(model);
  const inputs = instance.inputsOf(decision.id);
  const copies = sidecar?.steps ?? [];
  const byName = new Map(inputs.map((i) => [i.name, i]));
  // an input of an imported model has the name "rates.Customer": its title is "Customer"
  const inputTitle = (input: EngineDrgElement) => input.label ?? sentence((input as { localName?: string }).localName ?? input.name);
  const pathsOf = (root: FormField) => {
    const paths: string[] = [];
    const walk = (f: FormField) => {
      if (f.kind !== 'group' || f.path !== 'value') paths.push(f.path);
      f.children.forEach(walk);
    };
    walk(root);
    return paths;
  };
  const partOf = (input: EngineDrgElement, fieldCopies: Record<string, FormFieldCopy>, label: string, only?: string[]): FormPart => {
    const root = field('', 'value', { typeRef: input.variable?.typeRef, description: input.description }, fieldCopies, label);
    return { input: input.name, title: root.label, root, paths: pathsOf(root), ...(only ? { only } : {}) };
  };
  /** The field copies of one input on a page. On a page with `inputs`, a key starts with the name of the input. */
  const copiesFor = (copy: FormStepCopy, input: string, names: string[] | null): Record<string, FormFieldCopy> => {
    const all = isObj(copy.fields) ? (copy.fields as Record<string, FormFieldCopy>) : {};
    if (!names) return all;
    const out: Record<string, FormFieldCopy> = {};
    for (const [key, value] of Object.entries(all)) {
      if (ownerOf(key, names) !== input) continue;
      Object.defineProperty(out, key === input ? 'value' : key.slice(input.length + 1), { value, enumerable: true, writable: true, configurable: true });
    }
    return out;
  };

  // The pages that the sidecar lists come first, in its order. Each other input follows on a page of its own, in model order.
  const whole = new Set<string>();
  const inParts = new Set<string>();
  const steps: FormStep[] = [];
  const fieldCopies = new Map<string, Record<string, FormFieldCopy>>();
  const page = (parts: FormPart[], title: string, copy: FormStepCopy | null, copyIndex?: number): FormStep => {
    const first = parts[0];
    const key = parts.length > 1 ? parts.map((p) => p.input).join(' + ') : first.only ? `${first.input}: ${first.only.join(', ')}` : first.input;
    return {
      input: first.input,
      title,
      root: first.root,
      paths: first.paths,
      parts,
      key,
      ...(copy?.intro ? { intro: copy.intro } : {}),
      ...(copy?.tip ? { tip: copy.tip } : {}),
      ...(copyIndex !== undefined ? { copyIndex } : {}),
      ...(copy && Array.isArray(copy.blocks) ? { blocks: blocksOf(copy.blocks, parts, Array.isArray(copy.inputs)) } : {}),
    };
  };
  copies.forEach((copy, copyIndex) => {
    if (!isObj(copy as unknown)) return;
    const several = Array.isArray(copy.inputs);
    const names = several ? [...new Set(copy.inputs!.filter((n): n is string => typeof n === 'string'))] : typeof copy.input === 'string' ? [copy.input] : [];
    const only = !several && Array.isArray(copy.only) ? [...new Set(copy.only.filter((n): n is string => typeof n === 'string'))] : undefined;
    // An input is on one page, or on pages that each show a part of it (`only`). The check reports the rest.
    const found = names.map((n) => byName.get(n)).filter((i): i is EngineDrgElement => !!i && !whole.has(i.name) && (only ? true : !inParts.has(i.name)));
    if (!found.length) return;
    stepRequired = copy.required === true;
    // Two inputs of one page with the same title (imports `a.Customer` and `b.Customer`) show their full names.
    const titles = found.map(inputTitle);
    const parts = found.map((input, i) => {
      const own = copiesFor(copy, input.name, several ? names : null);
      fieldCopies.set(input.name, { ...fieldCopies.get(input.name), ...own });
      const label = several ? (titles.indexOf(titles[i]) !== titles.lastIndexOf(titles[i]) ? input.name : titles[i]) : (copy.title ?? titles[i]);
      if (only) inParts.add(input.name);
      else whole.add(input.name);
      return partOf(input, own, label, only);
    });
    steps.push(page(parts, copy.title ?? parts.map((p) => p.title).join(' · '), copy, copyIndex));
  });
  for (const input of inputs) {
    if (whole.has(input.name) || inParts.has(input.name)) continue;
    stepRequired = false;
    const title = inputTitle(input);
    steps.push(page([partOf(input, {}, title)], title, null));
  }
  // Each input once, with the field copies of all its pages.
  stepRequired = false;
  const planInputs = inputs.map((input) => {
    const one = steps.find((st) => st.parts.length === 1 && !st.parts[0].only && st.input === input.name);
    return partOf(input, fieldCopies.get(input.name) ?? {}, one ? one.title : inputTitle(input));
  });
  return { decision: { id: decision.id, name: decision.name, ...(decision.question ? { question: decision.question } : {}) }, modelName: typeof model.name === 'string' ? model.name.trim() : '', steps, inputs: planInputs, notes };
}

/**
 * The field of a section that a name gives. On a page with `inputs`, the name starts with the name of the
 * input; the name of an input alone is the whole input. Else the name is a field of the first level of the
 * input (`value` for the whole input). Null when the page has no such field.
 */
export function sectionFieldOf(name: string, parts: FormPart[], several: boolean): SectionField | null {
  const owner = several ? ownerOf(name, parts.map((p) => p.input)) : parts[0]?.input;
  const part = parts.find((p) => p.input === owner);
  if (!part) return null;
  const rest = several ? name.slice(part.input.length + 1) : name;
  // An input with fields: a field of the first level (also a field named "value").
  if (part.root.kind === 'group' && !part.root.list) {
    const field = part.root.children.find((c) => c.name === rest);
    if (!field || (part.only && !part.only.includes(field.name))) return null;
    return { input: part.input, field, segments: [field.name] };
  }
  // An input without fields, or a list: the whole input.
  const whole = rest === 'value' || (several && !rest);
  return whole ? { input: part.input, field: part.root, segments: [] } : null;
}

const showIfOf = (copy: BlockCopy) => (typeof copy.showIf === 'string' && copy.showIf.trim() ? { showIf: copy.showIf } : {});

/** The blocks of a page. A field is in one section only; a name that fits no field is left out (the check reports it). */
function blocksOf(copies: BlockCopy[], parts: FormPart[], several: boolean): FormBlock[] {
  const used = new Set<string>();
  const out: FormBlock[] = [];
  for (const copy of copies) {
    if (!isObj(copy as unknown)) continue;
    const kinds = kindsOf(copy);
    if (kinds.length === 1 && kinds[0] === 'section' && typeof copy.section === 'string') {
      const fields: SectionField[] = [];
      for (const name of Array.isArray(copy.fields) ? copy.fields : []) {
        const f = typeof name === 'string' ? sectionFieldOf(name, parts, several) : null;
        const key = f ? `${f.input}\u0000${f.segments.join('.')}` : '';
        if (!f || used.has(key)) continue;
        used.add(key);
        fields.push(f);
      }
      out.push({ kind: 'section', title: copy.section, fields, ...showIfOf(copy) });
      continue;
    }
    const text = textBlockOf(copy);
    if (text) out.push({ ...text, ...showIfOf(copy) });
  }
  return out;
}

/**
 * The input that a field key of a page with `inputs` names: `Applicant.address.city` is in "Applicant".
 * The longest name wins, so that "Loan" and "Loan request" can both be on the page. Null when no input fits.
 */
export function ownerOf(key: string, names: string[]): string | null {
  let best: string | null = null;
  for (const name of names) if ((key === name || key.startsWith(`${name}.`)) && (!best || name.length > best.length)) best = name;
  return best;
}

/** `monthly income` becomes "Monthly income"; `creditScore` becomes "Credit score". */
export function sentence(name: string): string {
  const s = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim();
  if (!s) return name;
  return s[0].toUpperCase() + (s === s.toUpperCase() ? s.slice(1) : s.slice(1).replace(/ ([A-Z])(?=[a-z])/g, (_, c: string) => ` ${c.toLowerCase()}`));
}

// ------------------------------------------------------------------ result view

export interface RuleView {
  /** Rule number as shown to people (1 is the first rule). */
  number: number;
  conditions: { label: string; test: string }[];
  outputs: string[];
  notes: string[];
}

export interface ReasonView {
  name: string;
  label: string;
  valueText: string;
  /** One line for a closed row: the value, or "6 rows" for a list and "8 values" for a group. */
  summary: string;
  /** The value as plain JSON, for a view of lists and groups of values. */
  json: unknown;
  /** Present when the decision is a decision table. */
  rules?: RuleView[];
  hitPolicy?: string;
  usedDefault?: boolean;
  problems: string[];
}

export interface FormResultView {
  decision: string;
  /** The value as plain JSON. Null when the model gave no value. */
  value: unknown;
  valueText: string;
  tone: Tone;
  title: string;
  message: string | null;
  /** The "?" tip next to the title, from the sidecar, or null. */
  tip: string | null;
  /** The decision itself first, then the decisions behind it. */
  reasons: ReasonView[];
  inputs: { title: string; rows: { label: string; value: string; depth: number }[] }[];
  problems: string[];
  /** The decisions to show under "Why", in order. The answered decision is in the list only when it has matched rules to show. */
  why: ReasonView[];
  /** For a result that is a group of values: what to show first. Null for any other result. */
  headline: HeadlineView | null;
  /** The text that picked the entry of `results.values`: the value, or the answer field of a group. */
  copyKey: string;
}

export interface HeadlineField {
  key: string;
  label: string;
  value: unknown;
}

export interface HeadlineView {
  /** The fields to show large. The first one is the answer. */
  fields: HeadlineField[];
  /** All other fields of the group, in the order of the model. */
  rest: Record<string, unknown>;
}

/** What the first screen says. Made from the model; the sidecar can replace the lead text. */
export interface IntroView {
  title: string;
  lead: string;
  /** The decision that is answered. */
  answer: string;
  steps: { title: string; needs: string }[];
}

/** One item of a list of groups, as a line: a title and the rest of its values. */
export interface ItemLine {
  title: string;
  summary: string;
  /** True when no field of the item has a value. */
  empty: boolean;
}

export interface ExampleValues {
  /** A name to show, for example the name of a test case. */
  name?: string;
  /** Values by input name, as plain JSON. */
  values: Record<string, unknown>;
}

const ANSWER_KEYS = ['decision', 'result', 'outcome', 'status', 'answer', 'verdict', 'recommendation'];
const TITLE_KEYS = ['title', 'name', 'headline', 'label'];
const AMOUNT_KEY = /(^|\b)(total|amount|premium|price|cost|sum|fee|payment)(\b|$)/i;
const isScalar = (v: unknown) => v !== null && v !== undefined && typeof v !== 'object';

// ------------------------------------------------------------------ the wizard

export class FormWizard {
  readonly plan: FormPlan;
  /** The values by input name, as plain JSON. Text typed into a number or date field stays text: the engine reads it. */
  values: Record<string, unknown> = {};
  /** The step that is shown. `plan.steps.length` is the result page. */
  cursor = 0;
  /** False while the first screen is shown. */
  started = false;
  /**
   * navigation.style overview: the keys of the steps that the user finished with Next. A step with only optional
   * fields is done without values, so this is part of the state of the wizard.
   */
  finished = new Set<string>();
  /** Example values from the host, for "Use example values". */
  example: ExampleValues | null = null;
  /** The latest evaluation with the current values. */
  evaluation: EngineEvaluation;
  private instance: EngineInstance;
  /** The parsed model. */
  readonly model: EngineModel;
  private listeners = new Set<() => void>();

  constructor(readonly engine: EngineApi, model: EngineModel | string, readonly sidecar: FormSidecar | null = null) {
    const parsed = typeof model === 'string' ? (engine.parseDmn(model).model as EngineModel | undefined) : model;
    if (!parsed) throw new Error('The DMN model cannot be read.');
    this.model = parsed;
    this.plan = buildFormPlan(engine, parsed, sidecar);
    this.instance = engine.createEngine(parsed);
    this.evaluation = this.run();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed() {
    for (const l of [...this.listeners]) l();
  }
  private run(): EngineEvaluation {
    return this.instance.evaluate(this.engineValues(), this.plan.decision.id);
  }

  /**
   * The values as the engine gets them: empty texts are "not given", and a list that the page shows
   * as empty ("No claims yet") is an empty list, not a missing value.
   */
  engineValues(): Record<string, unknown> {
    // A field that a showIf hides is not given: the model gets null for it.
    const out = prune(this.masked(false)) as Record<string, unknown>;
    const fill = (f: FormField, v: unknown): unknown => {
      if (v === HIDDEN) return HIDDEN;
      if (f.list) return Array.isArray(v) ? v.map((item) => fill({ ...f, list: false }, item)) : v === null || v === undefined ? [] : v;
      if (f.kind === 'group' && isObj(v)) {
        for (const c of f.children) {
          const next = fill(c, has(v, c.name) ? v[c.name] : undefined);
          if (next === HIDDEN) delete v[c.name];
          else if (next !== undefined && !RESERVED.includes(c.name)) Object.defineProperty(v, c.name, { value: next, enumerable: true, writable: true, configurable: true });
        }
      }
      return v;
    };
    for (const part of this.plan.inputs) {
      if (!has(out, part.input) && !part.root.list) continue;
      const value = fill(part.root, has(out, part.input) ? out[part.input] : undefined);
      if (value === HIDDEN) delete out[part.input];
      else Object.defineProperty(out, part.input, { value, enumerable: true, writable: true, configurable: true });
    }
    return out;
  }

  // ------------------------------------------------------------------ showIf

  /** The fields and blocks that a showIf hides, for the values of `values`. */
  private hiddenFor: { values: Record<string, unknown>; fields: { input: string; segments: Segment[] }[]; keys: Set<string> } | null = null;

  /**
   * The places that a `showIf` hides now: the engine names of the fields (`Applicant.years in business`,
   * `Fleet.vehicles[2].trailer`) and `FormWizard.blockKey(step, block)` for blocks. The conditions are read
   * in the order of the pages; a field that is hidden reads as null for the conditions after it.
   */
  hidden(): Set<string> {
    return this.findHidden().keys;
  }

  /** True when an input with fields has `value.showIf` on one of its pages: then each of its pages hides with it. */
  inputHasCondition(input: string): boolean {
    return this.plan.steps.some((st) => st.parts.some((p) => p.input === input && p.root.kind === 'group' && !p.root.list && !!p.root.showIf));
  }

  /** The key of a block of a page in `hidden()`. */
  static blockKey(stepIndex: number, blockIndex: number): string {
    return `#block ${stepIndex} ${blockIndex}`;
  }

  /**
   * A copy of the values in which each hidden field is `HIDDEN`. For the engine (`display` false) only where
   * the field has a place; for the views (`display` true) the groups around it are made, so that a view can skip it.
   */
  private masked(display: boolean): Record<string, unknown> {
    const { fields } = this.findHidden();
    if (!fields.length) return this.values;
    const out = JSON.parse(JSON.stringify(this.values)) as Record<string, unknown>;
    for (const { input, segments } of fields) {
      let node: unknown = out;
      const path: Segment[] = [input, ...segments];
      for (let i = 0; i < path.length - 1 && node !== undefined; i++) {
        const key = path[i];
        let next = Array.isArray(node) && typeof key === 'number' ? node[key] : isObj(node) && typeof key === 'string' && has(node, key) ? node[key] : undefined;
        // a field inside a hidden place is hidden with it
        if (next === HIDDEN) {
          node = undefined;
          break;
        }
        if (!isObj(next) && !Array.isArray(next) && display && typeof path[i + 1] === 'string') {
          // the group around the field: also an item of a list with no answer yet (null)
          if (isObj(node) && typeof key === 'string') {
            next = {};
            Object.defineProperty(node, key, { value: next, enumerable: true, writable: true, configurable: true });
          } else if (Array.isArray(node) && typeof key === 'number' && key >= 0 && key < node.length) {
            next = {};
            node[key] = next;
          }
        }
        node = isObj(next) || Array.isArray(next) ? next : undefined;
      }
      const last = path[path.length - 1];
      if (Array.isArray(node) && typeof last === 'number') node[last] = HIDDEN;
      else if (isObj(node) && node !== HIDDEN && typeof last === 'string') Object.defineProperty(node, last, { value: HIDDEN, enumerable: true, writable: true, configurable: true });
    }
    return out;
  }

  private findHidden(): { fields: { input: string; segments: Segment[] }[]; keys: Set<string> } {
    if (this.hiddenFor?.values === this.values) return this.hiddenFor;
    type Found = { fields: { input: string; segments: Segment[] }[]; keys: Set<string> };
    let found: Found = { fields: [], keys: new Set<string>() };
    const evaluate = this.engine.evaluateFeel;
    if (evaluate && hasConditions(this.plan)) {
      const put = (target: Record<string, unknown>, key: string, value: unknown) => Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
      // the field names, also of an input that is hidden (null) or a list with no items: a name with spaces is one name
      const names = fieldNames(this.plan);
      // a number text as the engine reads it: exact, also a number with more digits than a JavaScript number has
      const numbers = new Map<string, unknown>();
      const num: NumberReader = (text) => {
        if (!numbers.has(text)) {
          let value: unknown = null;
          try {
            value = evaluate.call(this.engine, 'number(n)', { n: text }).value;
          } catch {
            value = null;
          }
          numbers.set(text, value);
        }
        return numbers.get(text);
      };
      /** One pass over all conditions. It reads the answers with each place that the last pass hid as null. */
      const pass = (last: Found): Found => {
        const fields: Found['fields'] = [];
        const keys = new Set<string>();
        const view = JSON.parse(JSON.stringify(this.values)) as Record<string, unknown>;
        for (const { input, segments } of last.fields) markGone(view, [input, ...segments]);
        const at = (input: string, segments: Segment[]) => {
          let v: unknown = has(view, input) ? view[input] : undefined;
          for (const x of segments) v = Array.isArray(v) && typeof x === 'number' ? v[x] : isObj(v) && typeof x === 'string' && has(v, x) ? v[x] : undefined;
          return v;
        };
        const hide = (input: string, segments: Segment[]) => {
          const label = FormWizard.engineLabel(input, segments);
          if (keys.has(label)) return;
          fields.push({ input, segments });
          keys.add(label);
        };
        /** A place whose fields are names in a condition: the input of the field, and the item of a list. */
        type Scope = { field: FormField; input: string; segments: Segment[] };
        const shows = (text: string, scopes: Scope[]): boolean => {
          const context: Record<string, unknown> = {};
          for (const p of this.plan.inputs) {
            const value = conditionValue(p.root, view[p.input], num);
            // an input of an imported model: `rates.Customer` is the field Customer of rates
            const dot = p.input.indexOf('.');
            if (dot > 0) {
              const ns = p.input.slice(0, dot);
              const box = isObj(context[ns]) ? (context[ns] as Record<string, unknown>) : {};
              put(box, p.input.slice(dot + 1), value);
              put(context, ns, box);
            } else put(context, p.input, value);
          }
          // the fields of the input and of the item are names too; the nearest wins
          for (const sc of scopes) {
            const raw = at(sc.input, sc.segments);
            const v = conditionValue(sc.field, raw === GONE ? null : raw, num);
            if (isObj(v)) for (const k of Object.keys(v)) put(context, k, v[k]);
          }
          try {
            return evaluate.call(this.engine, text, context, { names }).value === true;
          } catch {
            return false;
          }
        };
        const walk = (input: string, f: FormField, segments: Segment[], scopes: Scope[]) => {
          if (keys.has(FormWizard.engineLabel(input, segments))) return;
          if (f.showIf && !shows(f.showIf, scopes)) return hide(input, segments);
          if (f.list) {
            const items = at(input, segments);
            if (!Array.isArray(items) || f.kind !== 'group') return;
            const item: FormField = { ...f, list: false };
            items.forEach((_, i) => {
              const own = [...scopes, { field: item, input, segments: [...segments, i] }];
              for (const c of f.children) walk(input, c, [...segments, i, c.name], own);
            });
          } else if (f.kind === 'group') for (const c of f.children) walk(input, c, [...segments, c.name], scopes);
        };
        const inputScope = (part: FormPart): Scope[] => (part.root.kind === 'group' && !part.root.list ? [{ field: part.root, input: part.input, segments: [] }] : []);
        // the showIf of an input with fields (`value.showIf`) first: it hides the input on each of its pages, also
        // the fields in sections
        for (const step of this.plan.steps)
          for (const part of step.parts) {
            const r = part.root;
            if (r.kind === 'group' && !r.list && r.showIf && !keys.has(part.input) && !shows(r.showIf, [])) hide(part.input, []);
          }
        this.plan.steps.forEach((step, si) => {
          const placed = new Set<string>();
          const one = step.parts.length === 1 ? step.parts[0] : null;
          (step.blocks ?? []).forEach((b, bi) => {
            const key = FormWizard.blockKey(si, bi);
            const off = !!b.showIf && !shows(b.showIf, one ? inputScope(one) : []);
            if (off) keys.add(key);
            if (b.kind !== 'section') return;
            for (const sf of b.fields) {
              placed.add(`${sf.input}\u0000${sf.segments.join('.')}`);
              const part = step.parts.find((p) => p.input === sf.input);
              // a field of a hidden input: its place in the section is hidden too (the input is masked as a whole)
              if (sf.segments.length && keys.has(sf.input)) keys.add(FormWizard.engineLabel(sf.input, sf.segments));
              else if (off) hide(sf.input, sf.segments);
              else if (part) walk(sf.input, sf.field, sf.segments, inputScope(part));
            }
          });
          for (const part of step.parts) {
            if (placed.has(`${part.input}\u0000`)) continue;
            const r = part.root;
            if (r.kind === 'group' && !r.list) {
              if (keys.has(part.input)) continue;
              for (const c of r.children) if ((!part.only || part.only.includes(c.name)) && !placed.has(`${part.input}\u0000${c.name}`)) walk(part.input, c, [c.name], inputScope(part));
            } else walk(part.input, r, [], []);
          }
        });
        return { fields, keys };
      };
      // A hidden field reads as null for each condition, also for one before it on the page. Each pass reads the
      // places that the pass before hid, until two passes hide the same places. The order of the fields does not
      // matter. Conditions that read each other in a loop can go on changing: then both sets of places are hidden.
      let before: Found = found;
      for (let n = 0; n < 20; n++) {
        const next = pass(before);
        if (next.keys.size === before.keys.size && [...next.keys].every((k) => before.keys.has(k))) {
          found = next;
          break;
        }
        if (n === 19) {
          const keys = new Set([...before.keys, ...next.keys]);
          const labels = new Set<string>();
          const fields = [...before.fields, ...next.fields].filter(({ input, segments }) => {
            const label = FormWizard.engineLabel(input, segments);
            return labels.has(label) ? false : (labels.add(label), true);
          });
          found = { fields, keys };
        }
        before = next;
      }
    }
    this.hiddenFor = { values: this.values, ...found };
    return this.hiddenFor;
  }

  get atResult(): boolean {
    return this.cursor >= this.plan.steps.length;
  }
  get step(): FormStep | undefined {
    return this.plan.steps[this.cursor];
  }

  /** Reads a value. `segments` is the place inside the input, for example `['address', 'city']` or `['items', 0]`. */
  /** The value at a place as the views show it: a field that a showIf hides is left out. */
  shownValue(input: string, segments: Segment[]): unknown {
    let v: unknown = this.masked(true)[input];
    for (const s of segments) {
      if (Array.isArray(v) && typeof s === 'number') v = v[s];
      else if (isObj(v) && v !== HIDDEN && typeof s === 'string' && has(v, s)) v = v[s];
      else return undefined;
    }
    return v === HIDDEN ? undefined : v;
  }

  getValue(input: string, segments: Segment[]): unknown {
    let v: unknown = has(this.values, input) ? this.values[input] : undefined;
    for (const s of segments) {
      if (Array.isArray(v) && typeof s === 'number') v = v[s];
      else if (isObj(v) && typeof s === 'string' && has(v, s)) v = v[s];
      else return undefined;
    }
    return v;
  }

  /** Writes a value and evaluates the model again. An empty text counts as "not given". */
  setValue(input: string, segments: Segment[], value: unknown, notify = true) {
    const v = value === '' || value === undefined ? null : value;
    const write = (target: unknown, key: Segment, val: unknown) => {
      if (typeof key === 'number' && Array.isArray(target)) target[key] = val;
      else if (typeof key === 'string' && isObj(target) && !RESERVED.includes(key)) Object.defineProperty(target, key, { value: val, enumerable: true, writable: true, configurable: true });
    };
    const root: Record<string, unknown> = { ...this.values };
    let node: unknown = root;
    const path: Segment[] = [input, ...segments];
    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      const existing = Array.isArray(node) ? node[key as number] : isObj(node) && has(node, key as string) ? node[key as string] : undefined;
      const fresh = Array.isArray(existing) ? [...existing] : isObj(existing) ? { ...existing } : typeof path[i + 1] === 'number' ? [] : {};
      write(node, key, fresh);
      node = fresh;
    }
    write(node, path[path.length - 1], v);
    this.values = root;
    this.evaluation = this.run();
    if (notify) this.changed();
  }

  addItem(input: string, segments: Segment[]) {
    const list = this.getValue(input, segments);
    this.setValue(input, [...segments, Array.isArray(list) ? list.length : 0], null);
  }
  removeItem(input: string, segments: Segment[], index: number) {
    const list = this.getValue(input, segments);
    if (Array.isArray(list)) this.setValue(input, segments, list.filter((_, i) => i !== index));
  }
  /** Puts a copy of an item right after it. */
  duplicateItem(input: string, segments: Segment[], index: number) {
    const list = this.getValue(input, segments);
    if (!Array.isArray(list) || index < 0 || index >= list.length) return;
    const copy = JSON.parse(JSON.stringify(list[index] ?? null)) as unknown;
    this.setValue(input, segments, [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
  }
  /** Moves an item to another place in its list. */
  moveItem(input: string, segments: Segment[], from: number, to: number): boolean {
    const list = this.getValue(input, segments);
    if (!Array.isArray(list) || from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return false;
    const next = [...list];
    next.splice(to, 0, next.splice(from, 1)[0]);
    this.setValue(input, segments, next);
    return true;
  }

  /** Leaves the first screen. */
  start() {
    if (this.started) return;
    this.started = true;
    this.changed();
  }

  /** Goes back to the first screen. The values stay. */
  showStart() {
    if (!this.started) return;
    this.started = false;
    this.cursor = 0;
    this.changed();
  }

  /** Sets the example values that "Use example values" fills in. Null removes them. */
  setExample(example: ExampleValues | null | undefined) {
    const ok = !!example && isObj(example.values) && this.plan.inputs.some((p) => has(example.values, p.input));
    this.example = ok ? { values: example!.values, ...(typeof example!.name === 'string' && example!.name ? { name: example!.name } : {}) } : null;
    this.changed();
  }
  /** True when there are example values for a step (or, without a step, for any step). */
  hasExample(stepIndex?: number): boolean {
    if (!this.example) return false;
    if (stepIndex === undefined) return true;
    const step = this.plan.steps[stepIndex];
    return !!step && step.parts.some((p) => this.exampleFits(p));
  }
  /** True when the example has a value for the part. A page with `only` takes its fields from a map; another value would change the fields of the other pages. */
  private exampleFits(part: FormPart): boolean {
    const values = this.example?.values;
    return !!values && has(values, part.input) && (!part.only || isObj(values[part.input]));
  }
  /** Fills in the example values: for one step, or for all steps. Values of other inputs stay. */
  useExample(stepIndex?: number): boolean {
    if (!this.example) return false;
    const values = this.example.values;
    const copy = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));
    // All steps: each input. One step: its inputs, and of an input with `only` the fields of that page.
    const parts = stepIndex === undefined ? this.plan.inputs : (this.plan.steps[stepIndex]?.parts ?? []);
    let any = false;
    for (const part of parts) {
      if (!this.exampleFits(part)) continue;
      const value = values[part.input];
      if (part.only) {
        for (const name of part.only) if (has(value as Record<string, unknown>, name)) this.setValue(part.input, [name], copy((value as Record<string, unknown>)[name]), false);
      } else this.setValue(part.input, [], copy(value), false);
      any = true;
    }
    if (any) {
      this.started = true;
      this.changed();
    }
    return any;
  }

  /** The place in an input that an engine path names: `Fleet.vehicles[3].kind` gives `['vehicles', 2, 'kind']`. Null when the path is not in this input. */
  static segmentsOf(input: string, path: string): Segment[] | null {
    if (path !== input && !path.startsWith(`${input}.`) && !path.startsWith(`${input}[`)) return null;
    const out: Segment[] = [];
    let rest = path.slice(input.length);
    while (rest) {
      const index = /^\[(\d+)\]/.exec(rest);
      if (index) {
        out.push(Number(index[1]) - 1);
        rest = rest.slice(index[0].length);
        continue;
      }
      if (rest[0] !== '.') return null;
      const end = rest.slice(1).search(/[.[]/);
      const name = end < 0 ? rest.slice(1) : rest.slice(1, end + 1);
      if (!name) return null;
      out.push(name);
      rest = rest.slice(1 + name.length);
    }
    return out;
  }

  /** The input of a step that an engine path names (`Fleet.vehicles[3].kind`). The longest name wins. */
  partAt(stepIndex: number, path: string): FormPart | undefined {
    let best: FormPart | undefined;
    for (const part of this.plan.steps[stepIndex]?.parts ?? []) {
      if (FormWizard.segmentsOf(part.input, path) && (!best || part.input.length > best.input.length)) best = part;
    }
    return best;
  }

  /** The field at a place in an input of a step (default: its first input). List indexes are skipped. A field name with a dot is found too. */
  fieldAt(stepIndex: number, segments: Segment[], input?: string): FormField | undefined {
    const step = this.plan.steps[stepIndex];
    let f: FormField | undefined = (input === undefined ? step?.parts[0] : step?.parts.find((p) => p.input === input))?.root;
    const names = segments.filter((x): x is string => typeof x === 'string');
    for (let i = 0; f && i < names.length; ) {
      // the engine path splits at every dot, so a field `a.b` arrives as two names
      let hit: FormField | undefined;
      let used = 0;
      for (let n = names.length - i; n >= 1 && !hit; n--) {
        const name = names.slice(i, i + n).join('.');
        hit = f.children.find((c) => c.name === name);
        used = n;
      }
      f = hit;
      i += used || 1;
    }
    return f;
  }

  /** An engine message for a field, with the label of the field in place of its path in the model. */
  fieldMessage(stepIndex: number, path: string, message: string): string {
    const part = this.partAt(stepIndex, path);
    const segments = part ? FormWizard.segmentsOf(part.input, path) : null;
    const field = part && segments ? this.fieldAt(stepIndex, segments, part.input) : undefined;
    if (!field || !field.label) return message;
    return message.split(`The input "${path}"`).join(`"${field.label}"`).split(`"${path}"`).join(`"${field.label}"`);
  }

  /** The engine's name for a place in an input, as it appears in its messages: `Applicant.monthly income`, `Items[2].price`. */
  static engineLabel(input: string, segments: Segment[]): string {
    return input + segments.map((s) => (typeof s === 'number' ? `[${s + 1}]` : `.${s}`)).join('');
  }

  /**
   * The input problems of a step, from the engine. `byLabel` has the messages by the place of the
   * field, as the engine names it in `path` (`Fleet.vehicles[3].kind`); `other` has the messages
   * that name no field. A field that the sidecar marks as required and that is empty is in the list too.
   */
  problemsOf(stepIndex: number): { byLabel: Map<string, string[]>; other: string[] } {
    const step = this.plan.steps[stepIndex];
    const byLabel = new Map<string, string[]>();
    const other: string[] = [];
    if (!step) return { byLabel, other };
    /**
     * A field of an input that is on more than one page (`only`) belongs to the page that shows it. The engine
     * path splits at every dot, so a field `age.years` arrives as two names: the longest name of a field wins.
     */
    const shows = (part: FormPart, segments: Segment[] | null) => {
      if (!part.only) return true;
      const names: string[] = [];
      for (const x of segments ?? []) {
        if (typeof x !== 'string') break;
        names.push(x);
      }
      for (let n = names.length; n >= 1; n--) {
        const name = names.slice(0, n).join('.');
        if (part.root.children.some((c) => c.name === name)) return part.only.includes(name);
      }
      return false;
    };
    /**
     * A problem of a whole input with `only` pages goes to its last page: a rule of the type can name fields of a
     * later page, and the user must be able to fill them in first.
     */
    const lastPage = (input: string) => {
      let last = -1;
      this.plan.steps.forEach((st, i) => {
        if (st.parts.some((p) => p.input === input)) last = i;
      });
      return last === stepIndex;
    };
    for (const issue of this.evaluation.issues) {
      if (issue.severity !== 'error' || !issue.code.startsWith('INPUT')) continue;
      // For an input of an imported model the engine gives the name inside that model and the name of the import apart.
      const importName = (issue as { importName?: string }).importName;
      const local = issue.elementName ?? '';
      const qualified = importName ? `${importName}.${local}` : local;
      const part = step.parts.find((p) => p.input === qualified) ?? step.parts.find((p) => p.input === local);
      if (!part) continue;
      // The engine says where the problem is. The message text is not searched.
      const path = issue.path && importName && qualified === part.input && (issue.path === local || issue.path.startsWith(local + '.') || issue.path.startsWith(local + '[')) ? importName + '.' + issue.path : issue.path;
      const segments = path ? FormWizard.segmentsOf(part.input, path) : null;
      if (part.only && (segments && segments.length ? !shows(part, segments) : !lastPage(part.input))) continue;
      if (path) byLabel.set(path, [...(byLabel.get(path) ?? []), issue.message]);
      else other.push(issue.message);
    }
    // Fields that the sidecar marks as required and that have no value. A field that a showIf hides is not needed.
    const text = labelsOf(this.sidecar).required;
    const shown = this.masked(true);
    for (const part of step.parts) {
      const add = (segments: Segment[]) => {
        const label = FormWizard.engineLabel(part.input, segments);
        if (!byLabel.has(label)) byLabel.set(label, [text]);
      };
      const walk = (f: FormField, value: unknown, segments: Segment[]) => {
        if (value === HIDDEN) return;
        if (f.list) {
          const items = Array.isArray(value) ? value : [];
          if (f.required && !items.length) add(segments);
          items.forEach((item, i) => walk({ ...f, list: false, required: undefined }, item, [...segments, i]));
        } else if (f.kind === 'group') {
          for (const c of f.children) {
            if (!segments.length && !shows(part, [c.name])) continue;
            walk(c, isObj(value) && has(value, c.name) ? value[c.name] : undefined, [...segments, c.name]);
          }
        } else if (f.required && (value === null || value === undefined || (typeof value === 'string' && !value.trim()))) add(segments);
      };
      walk(part.root, has(shown, part.input) ? shown[part.input] : undefined, []);
    }
    return { byLabel, other };
  }

  /** Goes to the next step, or to the result after the last step. Stops when the engine reports a problem with this step's values. */
  next(): { ok: true } | { ok: false; problem: string } {
    if (this.atResult) return { ok: false, problem: 'This is the result page.' };
    const p = this.problemsOf(this.cursor);
    if (p.byLabel.size || p.other.length) return { ok: false, problem: [...p.byLabel.values()].flat().concat(p.other).join(' ') };
    this.started = true;
    this.cursor++;
    this.changed();
    return { ok: true };
  }
  get canGoBack(): boolean {
    return this.cursor > 0;
  }
  back(): boolean {
    return this.goTo(this.cursor - 1);
  }
  goTo(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index > this.plan.steps.length || index === this.cursor) return false;
    this.cursor = index;
    this.started = true;
    this.changed();
    return true;
  }
  restart() {
    this.values = {};
    this.finished.clear();
    this.started = false;
    this.cursor = 0;
    this.evaluation = this.run();
    this.changed();
  }

  /**
   * A label in a sentence. English and the Nordic languages write it with a small first letter.
   * German does not: a noun keeps its capital letter.
   */
  private lower(text: string): string {
    return languageOf(this.sidecar) === 'de' ? text : lowerFirst(text);
  }

  /**
   * The label of a field of a result, from `results.fields` of the sidecar. The place is the name of the
   * decision and then the names of the fields. A key with the whole place wins (`Offer.price.net`), then
   * the place without the decision (`price.net`), then the name of the field alone (`net`).
   */
  labelAt(path: string[]): string | undefined {
    const map = this.sidecar?.results?.fields;
    if (!map || path.length < 2) return undefined;
    for (const key of [path.join('.'), path.slice(1).join('.'), path[path.length - 1]]) {
      if (has(map, key) && typeof map[key] === 'string' && map[key]) return map[key];
    }
    return undefined;
  }

  /**
   * How a value reads for people: text without quotes, other values in FEEL form. True and false are
   * "Yes" and "No" in English here, because this text is also the key in `results.values`.
   */
  private show(decision: EngineDecisionResult | undefined): string {
    if (!decision || decision.json === null || decision.json === undefined) return '';
    if (typeof decision.json === 'boolean') return decision.json ? 'Yes' : 'No';
    return typeof decision.json === 'string' ? decision.json : this.engine.formatValue(decision.value);
  }

  /** The result so far, with the reasons from the engine. */
  result(): FormResultView {
    const s = this.sidecar;
    const all = Object.values(this.evaluation.decisions);
    const main = all.find((d) => d.id === this.plan.decision.id);
    const valueText = this.show(main);
    const headline = main ? this.headlineOf(main.json, main.name) : null;
    // A group of values has no short text: its answer field picks the entry of `results.values`.
    const copyKey = headline?.fields.length && isScalar(headline.fields[0].value) ? this.plainValue(headline.fields[0].value) : valueText;
    const copy = (main && main.json !== null && has(s?.results?.values, copyKey) ? s!.results!.values![copyKey] : undefined) ?? (valueText ? s?.results?.default : undefined) ?? {};
    const others = all.filter((d) => d.id !== this.plan.decision.id).reverse();
    const reasons = (main ? [main, ...others] : others)
      .filter((d) => !s?.results?.decisions?.[d.name]?.hide)
      .map((d): ReasonView => {
        const element = this.model.drgElements.find((e) => e.id === d.id);
        const table = element?.expression?.kind === 'decisionTable' ? element.expression : undefined;
        const out: ReasonView = {
          name: d.name,
          label: (has(s?.results?.decisions, d.name) ? s!.results!.decisions![d.name].label : undefined) ?? element?.label ?? d.name,
          valueText: this.show(d),
          summary: this.summaryOf(d.name, d.json),
          json: d.json,
          problems: d.issues.filter((i) => i.severity === 'error').map((i) => i.message),
        };
        if (table && d.table) {
          const picked = d.table.selectedRules.length ? d.table.selectedRules : d.table.matchedRules;
          out.hitPolicy = d.table.hitPolicy;
          out.usedDefault = d.table.usedDefault;
          out.rules = picked.map((index) => {
            const rule = table.rules?.[index];
            return {
              number: index + 1,
              conditions: (rule?.inputEntries ?? [])
                .map((cell, i) => ({ label: table.inputs?.[i]?.label ?? table.inputs?.[i]?.expression.text ?? `Input ${i + 1}`, test: cell.text.trim() }))
                .filter((c) => c.test && c.test !== '-'),
              outputs: (rule?.outputEntries ?? []).map((cell) => cell.text.trim()),
              notes: (rule?.annotationEntries ?? []).map((t) => t.trim()).filter(Boolean),
            };
          });
        }
        return out;
      });

    // A field that a showIf hides is not in the list.
    const shown = this.masked(true);
    const inputs = this.plan.steps.map((step) => {
      const rows: { label: string; value: string; depth: number }[] = [];
      const walk = (f: FormField, value: unknown, depth: number, label = f.label, only?: string[]) => {
        if (value === HIDDEN) return;
        if (f.list && Array.isArray(value)) {
          rows.push({ label, value: value.length ? '' : '—', depth });
          value.forEach((item, i) => walk({ ...f, list: false }, item, depth + 1, `${i + 1}`));
        } else if (f.kind === 'group') {
          if (f.path !== 'value' || label !== f.label) rows.push({ label, value: '', depth });
          const d = f.path === 'value' && label === f.label ? depth : depth + 1;
          for (const c of f.children) if (!only || only.includes(c.name)) walk(c, isObj(value) && has(value, c.name) ? value[c.name] : undefined, d);
        } else rows.push({ label, value: this.showValue(f, value), depth });
      };
      // A page with more than one input: a line with the title of each input, and its fields below it.
      const several = step.parts.length > 1;
      for (const part of step.parts) {
        const value = has(shown, part.input) ? shown[part.input] : undefined;
        if (value === HIDDEN) continue;
        if (several && part.root.kind === 'group' && !part.root.list) {
          rows.push({ label: part.title, value: '', depth: 0 });
          walk(part.root, value, 1, part.root.label, part.only);
        } else walk(part.root, value, 0, several ? part.title : part.root.label, part.only);
      }
      return { title: step.title, rows };
    });

    const problems = [...new Set(this.evaluation.issues.filter((i) => i.severity === 'error').map((i) => i.message))];
    const none = !main || main.json === null || main.json === undefined;
    // "Why": the decisions the sidecar lists, in its order; else all of them. The answer itself is at
    // the top of the page, so it is in this list only when it has matched rules to show.
    const wanted = s?.results?.why;
    const why = Array.isArray(wanted)
      ? wanted.map((name) => reasons.find((x) => x.name === name)).filter((x): x is ReasonView => !!x)
      : reasons.filter((x) => x.name !== this.plan.decision.name || (x.rules?.length ?? 0) > 0 || x.problems.length > 0);
    const titleKey = headline ? TITLE_KEYS.find((k) => typeof headline.rest[k] === 'string' && (headline.rest[k] as string).trim()) : undefined;
    return {
      decision: this.plan.decision.name,
      value: none ? null : main!.json,
      valueText,
      tone: none ? 'caution' : copy.tone ?? 'neutral',
      // A list or a group of values has no short text: the name of the decision is the title, and the page shows the values.
      title: none ? '' : copy.title ?? (titleKey ? (headline!.rest[titleKey] as string) : main!.json !== null && typeof main!.json === 'object' ? this.plan.decision.name : typeof main!.json === 'boolean' ? this.plainValue(main!.json) : valueText),
      message: none ? null : copy.message ?? null,
      tip: none || typeof copy.tip !== 'string' || !copy.tip ? null : copy.tip,
      reasons,
      inputs,
      problems,
      why,
      headline: none || !headline ? null : titleKey && !copy.title ? { fields: headline.fields, rest: without(headline.rest, titleKey) } : headline,
      copyKey: none ? '' : copyKey,
    };
  }

  /** A field value as text for the summary and the record. Empty when nothing is given. */
  showValue(field: FormField, value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (field.kind === 'choice') {
      const c = field.choices?.find((x) => x.value === value || String(x.value) === String(value));
      return c ? c.label : String(value);
    }
    if (typeof value === 'boolean') return value ? labelsOf(this.sidecar).yes : labelsOf(this.sidecar).no;
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return field.unit ? `${text} ${field.unit}` : text;
  }

  /** A field value as people read it on the page: digit groups in numbers, dates as "1 Mar 2026". Empty when nothing is given. */
  prettyValue(field: FormField, value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (field.kind === 'choice' || typeof value === 'boolean') return this.showValue(field, value);
    let text: string;
    if (typeof value === 'number') text = formatNumber(value);
    else if (typeof value === 'string') text = field.kind === 'number' ? formatTypedNumber(value) : isDateText(value) ? formatDate(value) : value;
    else text = JSON.stringify(value);
    return field.unit ? `${text}\u00A0${field.unit}` : text;
  }

  // ------------------------------------------------------------------ words for the page

  /** What the first screen says: the name of the model, what the wizard answers and what each step needs. */
  intro(): IntroView {
    const s = this.sidecar;
    const L = labelsOf(s);
    const steps = this.plan.steps.map((step) => {
      const names = step.parts.flatMap((part) => {
        const fields = part.root.kind === 'group' && !part.root.list ? part.root.children.filter((f) => !part.only || part.only.includes(f.name)) : null;
        return fields ? fields.map((f) => this.lower(f.label)) : step.parts.length > 1 ? [this.lower(part.title)] : [];
      });
      const shown = names.length > 5 ? [...names.slice(0, 4), fillWords(L.more, { count: names.length - 4 })] : names;
      return { title: step.title, needs: step.intro ?? (shown.length ? upperFirst(sentenceList(shown, L.and)) : '') };
    });
    const answer = s?.results?.title ?? this.plan.decision.name;
    const n = steps.length;
    // The question of the decision, when the model has one, says what is answered.
    const question = this.plan.decision.question?.trim();
    const count = n === 1 ? L.oneStep : fillWords(L.steps, { count: n });
    const lead =
      s?.presentation?.intro ??
      (n === 0
        ? `${question ? `${question} ` : ''}${fillWords(L.introNoInput, { answer })}`
        : question
          ? `${question} ${fillWords(L.introQuestion, { steps: count })}`
          : fillWords(L.introAnswer, { steps: count, answer }));
    return { title: s?.presentation?.title ?? (this.plan.modelName || this.plan.decision.name), lead, answer, steps };
  }

  /** One item of a list of groups as a line: "t1 · truck" and the rest of its values. */
  itemLine(field: FormField, item: unknown, index: number): ItemLine {
    const one = field.itemName ? upperFirst(field.itemName) : labelsOf(this.sidecar).item;
    const fallback = `${one} ${index + 1}`;
    if (field.kind !== 'group') {
      const text = this.prettyValue({ ...field, list: false }, item);
      return { title: text || fallback, summary: '', empty: !text };
    }
    const value = isObj(item) ? item : {};
    const of = (c: FormField) => (has(value, c.name) && value[c.name] !== HIDDEN ? value[c.name] : undefined);
    const part = (c: FormField): string => {
      const v = of(c);
      if (c.list) return Array.isArray(v) && v.length ? countOf(v.length, c.itemName ?? this.lower(c.label), this.lower(c.label)) : '';
      if (c.kind === 'group') return '';
      if (typeof v === 'boolean') return v ? this.lower(c.label) : fillWords(labelsOf(this.sidecar).notNamed, { name: this.lower(c.label) });
      const text = this.prettyValue(c, v);
      // a bare number or date says little: "points 3", "birth date 20 May 1980"
      return text && named && (c.kind === 'number' || c.kind === 'date' || c.kind === 'datetime' || c.kind === 'time') ? `${this.lower(c.label)} ${text}` : text;
    };
    let named = false;
    const used = new Set<string>();
    let title = '';
    if (field.itemTemplate) {
      title = fillTemplate(field.itemTemplate, (name) => {
        const c = field.children.find((x) => x.name === name);
        if (!c) return '';
        used.add(c.name);
        return c.list || c.kind === 'group' ? part(c) : this.prettyValue(c, of(c));
      });
    } else {
      // the first text field names the item; an allowed value right after it says what kind it is
      const name = field.children.find((c) => !c.list && c.kind === 'text' && part(c));
      const kind = field.children.find((c) => !c.list && c.kind === 'choice' && part(c));
      for (const c of [name, name ? kind : undefined]) {
        if (!c) continue;
        used.add(c.name);
        title = title ? `${title} · ${part(c)}` : part(c);
      }
    }
    named = true;
    const rest = field.children.filter((c) => !used.has(c.name)).map(part).filter(Boolean);
    return { title: title || fallback, summary: rest.join(' · '), empty: !title && !rest.length };
  }

  /** One line for a step: what was entered. Empty when nothing was entered. */
  stepSummary(stepIndex: number): string {
    const step = this.plan.steps[stepIndex];
    if (!step) return '';
    const shown = this.masked(true);
    const line = (f: FormField, v: unknown, only?: string[]): string => {
      if (v === HIDDEN) return '';
      if (f.list) return Array.isArray(v) && v.length ? countOf(v.length, f.itemName ?? this.lower(f.label), this.lower(f.label)) : '';
      if (f.kind === 'group') return f.children.filter((c) => !only || only.includes(c.name)).map((c) => line(c, isObj(v) && has(v, c.name) ? v[c.name] : undefined)).filter(Boolean).join(' · ');
      return this.prettyValue(f, v);
    };
    return step.parts.map((part) => line(part.root, has(shown, part.input) ? shown[part.input] : undefined, part.only)).filter(Boolean).join(' · ');
  }

  /**
   * What was entered on a step, one entry for each field with a value: the label and the value as text. A list
   * is one entry with the number of items. For the columns of `navigation.style: columns`.
   */
  stepAnswers(stepIndex: number): { label: string; value: string }[] {
    const step = this.plan.steps[stepIndex];
    if (!step) return [];
    const shown = this.masked(true);
    const out: { label: string; value: string }[] = [];
    const walk = (f: FormField, v: unknown, only?: string[]) => {
      if (v === HIDDEN) return;
      if (f.list) {
        if (Array.isArray(v) && v.length) out.push({ label: f.label, value: countOf(v.length, f.itemName ?? this.lower(f.label), this.lower(f.label)) });
        return;
      }
      if (f.kind === 'group') {
        for (const c of f.children) if (!only || only.includes(c.name)) walk(c, isObj(v) && has(v, c.name) ? v[c.name] : undefined);
        return;
      }
      const text = this.prettyValue(f, v);
      if (text) out.push({ label: f.label, value: text });
    };
    for (const part of step.parts) walk(part.root, has(shown, part.input) ? shown[part.input] : undefined, part.only);
    return out;
  }

  /**
   * The values of a step with the labels of the fields, as plain data for a view or for the record:
   * a group is a map by label, a list is a list, a value is its text. `pretty` gives numbers with
   * digit groups and readable dates; without it the text is as typed. Null means "not given".
   */
  inputDisplay(stepIndex: number, pretty = true): unknown {
    const step = this.plan.steps[stepIndex];
    if (!step) return null;
    const put = (out: Record<string, unknown>, key: string, value: unknown) => Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
    // A field that a showIf hides is left out.
    const shown = this.masked(true);
    const walk = (f: FormField, v: unknown, only?: string[]): unknown => {
      if (v === HIDDEN) return null;
      if (f.list) return Array.isArray(v) ? v.map((item) => walk({ ...f, list: false }, item)) : [];
      if (f.kind === 'group') {
        const out: Record<string, unknown> = {};
        for (const c of f.children) {
          const cv = isObj(v) && has(v, c.name) ? v[c.name] : undefined;
          if ((!only || only.includes(c.name)) && cv !== HIDDEN) put(out, c.label, walk(c, cv));
        }
        return out;
      }
      const text = pretty ? this.prettyValue(f, v) : this.showValue(f, v);
      return text === '' ? null : text;
    };
    const valueOf = (part: FormPart) => walk(part.root, has(shown, part.input) ? shown[part.input] : undefined, part.only);
    if (step.parts.length === 1) return valueOf(step.parts[0]);
    // More than one input: a group by the title of each input.
    const out: Record<string, unknown> = {};
    for (const part of step.parts) {
      // Each input keeps its own entry, also when two titles are the same.
      let key = part.title;
      for (let n = 2; Object.prototype.hasOwnProperty.call(out, key); n++) key = `${part.title} (${n})`;
      put(out, key, valueOf(part));
    }
    return out;
  }

  // ------------------------------------------------------------------ numbers of results

  /** The number format the sidecar gives for a place in a result: `['Payment schedule', 'amount']`. List items have no name of their own. */
  formatOf(path: string[]): FormNumberFormat | undefined {
    const map = this.sidecar?.results?.format;
    const key = path.join('.');
    return has(map, key) ? map![key] : undefined;
  }

  /** One value of a result as text for people. */
  private plainValue(v: unknown, path: string[] = []): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? labelsOf(this.sidecar).yes : labelsOf(this.sidecar).no;
    if (typeof v === 'number') return formatNumber(v, this.formatOf(path) ?? {});
    if (typeof v === 'string') return isDateText(v) ? formatDate(v) : v;
    return '';
  }

  /** One line for a decision value: the value, "6 rows" for a list of groups, "3 values" for other lists and for groups. */
  summaryOf(name: string, json: unknown): string {
    const L = labelsOf(this.sidecar);
    if (json === null || json === undefined) return '';
    if (Array.isArray(json)) {
      const rows = json.length > 0 && json.every(isObj);
      return countOf(json.length, rows ? L.row : L.value, rows ? L.rows : L.values);
    }
    if (isObj(json)) return countOf(Object.keys(json).length, L.value, L.values);
    return this.plainValue(json, [name]);
  }

  /** For a result that is a group of values: the fields to show large, and the rest. */
  private headlineOf(json: unknown, decision: string): HeadlineView | null {
    if (!isObj(json)) return null;
    const keys = Object.keys(json);
    const wanted = this.sidecar?.results?.headline;
    let picked: string[];
    if (Array.isArray(wanted)) picked = wanted.filter((k) => has(json, k) && (isScalar(json[k]) || json[k] === null));
    else {
      // Without a sidecar: a field with a name such as "decision" is the answer; totals and amounts follow.
      const answer = ANSWER_KEYS.map((k) => keys.find((x) => x.toLowerCase() === k)).find((k) => k && isScalar(json[k]));
      const amounts = keys.filter((k) => k !== answer && typeof json[k] === 'number' && AMOUNT_KEY.test(k)).slice(0, 3);
      picked = [...(answer ? [answer] : []), ...amounts];
    }
    const rest: Record<string, unknown> = {};
    for (const k of keys) if (!picked.includes(k)) Object.defineProperty(rest, k, { value: json[k], enumerable: true, writable: true, configurable: true });
    return { fields: picked.map((key) => ({ key, label: this.labelAt([decision, key]) ?? upperFirst(key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_+/g, ' ')), value: json[key] })), rest };
  }
}

const upperFirst = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);
function without(o: Record<string, unknown>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(o)) if (k !== key) Object.defineProperty(out, k, { value: o[k], enumerable: true, writable: true, configurable: true });
  return out;
}


/** The mark of a field that a showIf hides, in a copy of the values. */
const HIDDEN: Readonly<Record<string, never>> = Object.freeze({});
/** The mark of a hidden place in the answers that a condition reads: it reads as null. */
const GONE: Readonly<Record<string, never>> = Object.freeze({});

/** True when a field or a block of the plan has a showIf. */
function hasConditions(plan: FormPlan): boolean {
  const field = (f: FormField): boolean => !!f.showIf || f.children.some(field);
  return plan.steps.some((st) => (st.blocks ?? []).some((b) => !!b.showIf) || st.parts.some((p) => field(p.root)));
}

/** The names of all the fields of the inputs of the form: a condition can use them also while a value is null or an empty list. */
export function fieldNames(plan: FormPlan): string[] {
  const out = new Set<string>();
  const walk = (f: FormField) => {
    if (f.name) out.add(f.name);
    f.children.forEach(walk);
  };
  for (const p of plan.inputs) walk(p.root);
  return [...out];
}

/** Reads a number text as the engine does (exact, also beyond 15 digits), or null. */
type NumberReader = (text: string) => unknown;

/** A single value as a condition reads it: a number typed as text is a number, an empty text is null. */
function scalarValue(f: FormField, v: unknown, num: NumberReader): unknown {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (!t) return null;
  // the numbers that the engine takes as text: `10000`, `10000.`, `.5`, `1e4`
  if ((f.kind === 'number' || f.numeric) && /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t)) return num(t) ?? Number(t);
  return t;
}

/**
 * A value as a condition reads it: typed, with each field of its type (null where there is no answer; a list with no
 * answer is an empty list, as in the check). A place that a showIf hides (`GONE`) is null.
 */
function conditionValue(f: FormField, v: unknown, num: NumberReader): unknown {
  if (v === GONE) return null;
  if (f.list) return Array.isArray(v) ? v.map((item) => conditionValue({ ...f, list: false }, item, num)) : v === undefined || v === null ? [] : v;
  if (f.kind !== 'group') return scalarValue(f, v, num);
  if (v !== undefined && v !== null && !isObj(v)) return v;
  const src = isObj(v) ? v : {};
  const out: Record<string, unknown> = {};
  const put = (k: string, value: unknown) => Object.defineProperty(out, k, { value, enumerable: true, writable: true, configurable: true });
  for (const k of Object.keys(src)) {
    const c = f.children.find((x) => x.name === k);
    put(k, c ? conditionValue(c, src[k], num) : src[k]);
  }
  for (const c of f.children) if (!has(out, c.name)) put(c.name, conditionValue(c, null, num));
  return out;
}

/** Puts `GONE` at a place of the values: a field that a showIf hides. The groups on the way are made. */
function markGone(view: Record<string, unknown>, path: Segment[]): void {
  let node: unknown = view;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    let next = Array.isArray(node) && typeof k === 'number' ? node[k] : isObj(node) && typeof k === 'string' && has(node, k) ? node[k] : undefined;
    // a place inside a hidden place is hidden with it
    if (next === GONE) return;
    // a group with no answer yet, also a new item of a list (null): it gets the mark in a new record
    if ((next === undefined || next === null) && typeof path[i + 1] === 'string') {
      if (isObj(node) && typeof k === 'string') {
        next = {};
        Object.defineProperty(node, k, { value: next, enumerable: true, writable: true, configurable: true });
      } else if (Array.isArray(node) && typeof k === 'number' && k < node.length) node[k] = next = {};
    }
    if (!isObj(next) && !Array.isArray(next)) return;
    node = next;
  }
  const last = path[path.length - 1];
  if (Array.isArray(node) && typeof last === 'number') node[last] = GONE;
  else if (isObj(node) && typeof last === 'string') Object.defineProperty(node, last, { value: GONE, enumerable: true, writable: true, configurable: true });
}

/** Removes empty values, so that the engine sees "not given" as null and not as an empty text. */
function prune(v: unknown): unknown {
  if (v === HIDDEN) return HIDDEN;
  if (Array.isArray(v)) return v.map(prune).filter((x) => x !== null);
  if (isObj(v)) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v)) {
      const p = prune(v[k]);
      if (p !== null && p !== undefined) Object.defineProperty(out, k, { value: p, enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  if (typeof v === 'string') {
    const t = v.trim();
    return t === '' ? null : t;
  }
  return v === undefined ? null : v;
}

export function createFormWizard(engine: EngineApi, model: EngineModel | string, sidecar?: FormSidecar | null): FormWizard {
  return new FormWizard(engine, model, sidecar ?? null);
}
