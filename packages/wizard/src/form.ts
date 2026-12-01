/**
 * Form mode: a wizard for an ordinary DMN model without an intake decision. No DOM.
 *
 * The model gives everything that matters: the steps are the input data elements that the decision
 * needs, the fields come from the item definitions, the engine checks the values and gives the
 * result with its reasons. The sidecar only adds words and look. Without a sidecar the wizard works
 * with the names from the model.
 */
import type {
  EngineApi,
  EngineDecisionResult,
  EngineDrgElement,
  EngineEvaluation,
  EngineInstance,
  EngineItemDefinition,
  EngineModel,
  FormFieldCopy,
  FormSidecar,
  Tone,
} from './types';

export type FieldKind = 'number' | 'text' | 'boolean' | 'date' | 'time' | 'datetime' | 'duration' | 'choice' | 'group' | 'any';
export type Segment = string | number;

export interface FormField {
  /** Path inside the input, with dots: `address.city`. An input without fields has the one path `value`. */
  path: string;
  /** Field name in the model. Empty for the root of an input. */
  name: string;
  label: string;
  help?: string;
  unit?: string;
  placeholder?: string;
  kind: FieldKind;
  /** `radio`, `select`, `toggle`, `textarea`, `number`, `text` or `date`. */
  widget: string;
  choices?: { value: string | number | boolean; label: string }[];
  /** True when the model allows a list of these values. */
  list: boolean;
  /** The fields of a group. */
  children: FormField[];
}

export interface FormStep {
  /** Name of the input data element. */
  input: string;
  title: string;
  intro?: string;
  root: FormField;
  /** All field paths of this input (for checking a sidecar). */
  paths: string[];
}

export interface FormPlan {
  decision: { id: string; name: string; question?: string };
  steps: FormStep[];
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
    } else if (/^-?\d+(\.\d+)?$/.test(p)) out.push(Number(p));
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

/** Builds the steps and fields of a form wizard from the model. The sidecar adds wording and order. */
export function buildFormPlan(engine: EngineApi, model: EngineModel, sidecar?: FormSidecar | null): FormPlan {
  const notes: string[] = [];
  const decision = pickDecision(model, sidecar, notes);
  const types = new Map<string, EngineItemDefinition>();
  for (const t of model.itemDefinitions) types.set(t.name, t);

  const field = (name: string, path: string, def: { typeRef?: string; isCollection?: boolean; allowedValues?: { text: string }; typeConstraint?: { text: string }; components?: EngineItemDefinition[]; label?: string; description?: string }, copies: Record<string, FormFieldCopy>, fallbackLabel: string, depth = 0): FormField => {
    // Follow type names (tEmployment -> string) and collect what they say on the way.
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
    const copy = has(copies, path) ? copies[path] : {};
    const values = parseAllowedValues(allowed);
    let kind: FieldKind = components.length ? 'group' : typeRef && has(SIMPLE, typeRef) ? SIMPLE[typeRef] : 'any';
    if (kind !== 'group' && values) kind = 'choice';
    const out: FormField = {
      path,
      name,
      label: copy.label ?? def.label ?? fallbackLabel,
      kind,
      widget: '',
      list,
      children: [],
      ...(copy.help ?? description ? { help: copy.help ?? description } : {}),
      ...(copy.unit ? { unit: copy.unit } : {}),
      ...(copy.placeholder ? { placeholder: copy.placeholder } : {}),
    };
    if (kind === 'choice') {
      out.choices = values!.map((value) => ({ value, label: has(copy.choices, String(value)) ? copy.choices![String(value)] : String(value) }));
    }
    if (kind === 'group' && depth < 12) {
      out.children = components.map((c) => field(c.name, path === 'value' ? c.name : `${path}.${c.name}`, c, copies, sentence(c.name), depth + 1));
    }
    const fallback = kind === 'choice' ? (out.choices!.length <= 5 ? 'radio' : 'select') : kind === 'boolean' ? 'toggle' : kind === 'number' ? 'number' : kind === 'date' ? 'date' : kind === 'any' ? 'textarea' : 'text';
    const wanted = copy.widget;
    const fits = wanted && ((kind === 'choice' && (wanted === 'radio' || wanted === 'select')) || (kind === 'boolean' && (wanted === 'toggle' || wanted === 'radio')) || (kind !== 'choice' && kind !== 'boolean' && kind !== 'group' && ['textarea', 'text', 'number', 'date'].includes(wanted)));
    out.widget = fits ? wanted! : fallback;
    return out;
  };

  const instance = engine.createEngine(model);
  const inputs = instance.inputsOf(decision.id);
  const copies = sidecar?.steps ?? [];
  // Steps the sidecar lists come first, in its order. Other inputs follow in model order.
  const ordered = [
    ...copies.map((c) => inputs.find((i) => i.name === c.input)).filter((i): i is EngineDrgElement => !!i),
    ...inputs.filter((i) => !copies.some((c) => c.input === i.name)),
  ];
  const steps = ordered.map((input): FormStep => {
    const copy = copies.find((c) => c.input === input.name);
    const title = copy?.title ?? input.label ?? sentence(input.name);
    const root = field('', 'value', { typeRef: input.variable?.typeRef, description: input.description }, copy?.fields ?? {}, title);
    const paths: string[] = [];
    const walk = (f: FormField) => {
      if (f.kind !== 'group' || f.path !== 'value') paths.push(f.path);
      f.children.forEach(walk);
    };
    walk(root);
    return { input: input.name, title, root, paths, ...(copy?.intro ? { intro: copy.intro } : {}) };
  });
  return { decision: { id: decision.id, name: decision.name, ...(decision.question ? { question: decision.question } : {}) }, steps, notes };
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
  /** The decision itself first, then the decisions behind it. */
  reasons: ReasonView[];
  inputs: { title: string; rows: { label: string; value: string; depth: number }[] }[];
  problems: string[];
}

// ------------------------------------------------------------------ the wizard

export class FormWizard {
  readonly plan: FormPlan;
  /** The values by input name, as plain JSON. Text typed into a number or date field stays text: the engine reads it. */
  values: Record<string, unknown> = {};
  /** The step that is shown. `plan.steps.length` is the result page. */
  cursor = 0;
  /** The latest evaluation with the current values. */
  evaluation: EngineEvaluation;
  private instance: EngineInstance;
  private model: EngineModel;
  private listeners = new Set<() => void>();

  constructor(private engine: EngineApi, model: EngineModel | string, readonly sidecar: FormSidecar | null = null) {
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
    return this.instance.evaluate(prune(this.values) as Record<string, unknown>, this.plan.decision.id);
  }

  get atResult(): boolean {
    return this.cursor >= this.plan.steps.length;
  }
  get step(): FormStep | undefined {
    return this.plan.steps[this.cursor];
  }

  /** Reads a value. `segments` is the place inside the input, for example `['address', 'city']` or `['items', 0]`. */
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

  /** The engine's name for a place in an input, as it appears in its messages: `Applicant.monthly income`, `Items[2].price`. */
  static engineLabel(input: string, segments: Segment[]): string {
    return input + segments.map((s) => (typeof s === 'number' ? `[${s + 1}]` : `.${s}`)).join('');
  }

  /**
   * The input problems of a step, from the engine. `byLabel` has the messages by the engine's name
   * of the field; `other` has the messages that name no field.
   */
  problemsOf(stepIndex: number): { byLabel: Map<string, string[]>; other: string[] } {
    const step = this.plan.steps[stepIndex];
    const byLabel = new Map<string, string[]>();
    const other: string[] = [];
    if (!step) return { byLabel, other };
    for (const issue of this.evaluation.issues) {
      if (issue.severity !== 'error' || issue.elementName !== step.input || !issue.code.startsWith('INPUT')) continue;
      const quoted = [...issue.message.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((q) => q === step.input || q.startsWith(`${step.input}.`) || q.startsWith(`${step.input}[`));
      const label = quoted.sort((a, b) => b.length - a.length)[0];
      if (label) byLabel.set(label, [...(byLabel.get(label) ?? []), issue.message]);
      else other.push(issue.message);
    }
    return { byLabel, other };
  }

  /** Goes to the next step, or to the result after the last step. Stops when the engine reports a problem with this step's values. */
  next(): { ok: true } | { ok: false; problem: string } {
    if (this.atResult) return { ok: false, problem: 'This is the result page.' };
    const p = this.problemsOf(this.cursor);
    if (p.byLabel.size || p.other.length) return { ok: false, problem: [...p.byLabel.values()].flat().concat(p.other).join(' ') };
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
    this.changed();
    return true;
  }
  restart() {
    this.values = {};
    this.cursor = 0;
    this.evaluation = this.run();
    this.changed();
  }

  /** How a value reads for people: text without quotes, other values in FEEL form. */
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
    const copy = (main && main.json !== null && has(s?.results?.values, valueText) ? s!.results!.values![valueText] : undefined) ?? (valueText ? s?.results?.default : undefined) ?? {};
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

    const inputs = this.plan.steps.map((step) => {
      const rows: { label: string; value: string; depth: number }[] = [];
      const walk = (f: FormField, value: unknown, depth: number, label = f.label) => {
        if (f.list && Array.isArray(value)) {
          rows.push({ label, value: value.length ? '' : '—', depth });
          value.forEach((item, i) => walk({ ...f, list: false }, item, depth + 1, `${i + 1}`));
        } else if (f.kind === 'group') {
          if (f.path !== 'value' || label !== f.label) rows.push({ label, value: '', depth });
          const d = f.path === 'value' && label === f.label ? depth : depth + 1;
          for (const c of f.children) walk(c, isObj(value) && has(value, c.name) ? value[c.name] : undefined, d);
        } else rows.push({ label, value: this.showValue(f, value), depth });
      };
      walk(step.root, has(this.values, step.input) ? this.values[step.input] : undefined, 0);
      return { title: step.title, rows };
    });

    const problems = [...new Set(this.evaluation.issues.filter((i) => i.severity === 'error').map((i) => i.message))];
    const none = !main || main.json === null || main.json === undefined;
    return {
      decision: this.plan.decision.name,
      value: none ? null : main!.json,
      valueText,
      tone: none ? 'caution' : copy.tone ?? 'neutral',
      // A list or a group of values has no short text: the name of the decision is the title, and the page shows the values.
      title: none ? '' : copy.title ?? (main!.json !== null && typeof main!.json === 'object' ? this.plan.decision.name : valueText),
      message: none ? null : copy.message ?? null,
      reasons,
      inputs,
      problems,
    };
  }

  /** A field value as text for the summary and the record. Empty when nothing is given. */
  showValue(field: FormField, value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (field.kind === 'choice') {
      const c = field.choices?.find((x) => x.value === value || String(x.value) === String(value));
      return c ? c.label : String(value);
    }
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return field.unit ? `${text} ${field.unit}` : text;
  }
}

/** Removes empty values, so that the engine sees "not given" as null and not as an empty text. */
function prune(v: unknown): unknown {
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
