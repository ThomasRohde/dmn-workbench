/**
 * Submit: a wizard that runs inside another page (an iframe) sends its result to that page, and the page saves it.
 *
 * It is off unless the sidecar asks for it:
 *
 *     export:
 *       explicitActions: [submit]
 *       submit:
 *         targetOrigin: https://example.sharepoint.com   # or '*'
 *         label: Submit assessment
 *
 * Nothing is sent until the user clicks the button. The wizard posts a `dmn-wizard:submit` message to
 * `window.parent`, and the parent answers with `dmn-wizard:submitted`. It is `postMessage` only: no network
 * request, so the Content-Security-Policy of the built file stays as it is.
 */
import { resolveType, sentence, typeIndex, type FieldKind, type FormField, type FormWizard, type TypeSource } from './form';
import { formRecord, guidedRecord } from './record';
import { contractResult, type GuidedWizard } from './runtime';
import type { EngineApi, EngineDrgElement, EngineItemDefinition, EngineModel, Sidecar, WizardMeta } from './types';
import { WIZARD_VERSION } from './version';

/** The version of the message format. A parent page checks it before it reads the rest. */
export const SUBMIT_VERSION = 1;
export const SUBMIT_TYPE = 'dmn-wizard:submit';
export const SUBMITTED_TYPE = 'dmn-wizard:submitted';
/** How long the wizard waits for the answer of the parent page, when the sidecar does not say (`export.submit.timeoutMs`). */
export const SUBMIT_TIMEOUT_MS = 15_000;
/** The limits of `export.submit.timeoutMs`: one second to ten minutes. */
export const SUBMIT_TIMEOUT_MIN_MS = 1_000;
export const SUBMIT_TIMEOUT_MAX_MS = 600_000;

export interface SubmitSetting {
  /** The origin of the page that may get the result, or '*' for any page. */
  targetOrigin: string;
  /** The text of the button. */
  label?: string;
  /** How long the wizard waits for the answer of the parent page, in milliseconds. */
  timeoutMs?: number;
}

/** The kind of a value in the message. `choice` is a value with a fixed list of allowed values; `structure` has fields. */
export type SubmitFieldType = 'number' | 'string' | 'boolean' | 'date' | 'time' | 'dateTime' | 'duration' | 'choice' | 'structure' | 'any';

/** What an input, a decision or one of their fields is: for a host that makes a column or a form field for it. */
export interface SubmitField {
  /** The name for people: from the sidecar when it gives one, else from the model. */
  label: string;
  type: SubmitFieldType;
  /** True when the value is a list of such values. */
  list?: true;
  /** The type name in the model, when the model gives one (`number`, `tApplicant`). */
  typeRef?: string;
  /** For `choice`: the values that the model allows. */
  allowedValues?: (string | number | boolean)[];
  /** The unit from the sidecar (`EUR`, `months`). */
  unit?: string;
  /** For `structure`: the fields, by their names in the value. */
  fields?: Record<string, SubmitField>;
}

/** Where the result comes from: the model and the versions, for the record of the host. */
export interface SubmitAbout {
  /** The name of the model (`name` of `definitions`). */
  modelName: string | null;
  /** The namespace of the model. */
  modelNamespace: string | null;
  /** `model.version` of the sidecar. A DMN file has no version of its own. */
  modelVersion: string | null;
  /** The version of DMN Workbench that built the wizard. */
  workbenchVersion: string;
  /** The version of the decision engine in the wizard. */
  engineVersion: string | null;
  /** The build time of the file (`meta.builtAt`). */
  builtAt: string | null;
  /** The SHA-256 of the DMN text with LF line ends, as in the record of an APM package. Since version 1.19; left out by a build that has none. */
  modelSha256?: string;
  /** The name, namespace and SHA-256 of each imported model. Since version 1.19; left out when there are none. */
  imports?: { name?: string; namespace: string; sha256: string }[];
}

/** What the wizard sends to the parent page. */
export interface SubmitMessage {
  type: typeof SUBMIT_TYPE;
  version: typeof SUBMIT_VERSION;
  /** One id for one set of answers. A second try of the same answers has the same id. */
  id: string;
  /** File name of the DMN model. */
  model: string | null;
  /** `contentVersion` of the sidecar. */
  contentVersion: string | null;
  /** The name of the decision that the wizard answers. */
  decision: string;
  /** The value of that decision, as plain JSON. */
  result: unknown;
  /** Every decision that was evaluated, by name. */
  decisions: Record<string, unknown>;
  /** The answers, by the name of the input data element. */
  inputs: Record<string, unknown>;
  /** The record as Markdown: the same text as Copy and Download give. */
  record: string;
  /** The type and the label of each entry of `inputs` and of `decisions`, under the same names. Since version 1.6. */
  fields: { inputs: Record<string, SubmitField>; decisions: Record<string, SubmitField> };
  /** The model and the versions. Since version 1.6. */
  about: SubmitAbout;
  /** When the user clicked Submit (ISO text). */
  completedAt: string;
}

/** What the parent page answers. */
export interface SubmittedMessage {
  type: typeof SUBMITTED_TYPE;
  id: string;
  ok: boolean;
  /** For `ok: false`: a text for the user. */
  message?: string;
}

/** The part of a message that comes from the answers. The id and the time are added when the user clicks. */
export type SubmitContent = Pick<SubmitMessage, 'model' | 'contentVersion' | 'decision' | 'result' | 'decisions' | 'inputs' | 'record' | 'fields' | 'about'>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const plain = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

/** True for '*' and for an origin such as https://example.com or http://localhost:8080 (no path, no query). */
export function isTargetOrigin(text: string): boolean {
  return text === '*' || originOf(text) !== null;
}

/**
 * The origin in the form that the browser gives it: small letters, and no port when it is the normal one
 * (https://Example.com:443 is https://example.com). Null when the text is not an origin.
 * The answer of the parent page comes with its origin in this form, so the setting must have it too.
 */
export function originOf(text: string): string | null {
  if (!/^https?:\/\/[^\s/?#@]+$/i.test(text)) return null;
  try {
    const origin = new URL(text).origin;
    return /^https?:\/\//.test(origin) ? origin : null;
  } catch {
    return null;
  }
}

/** The submit setting of a sidecar, or null when the sidecar does not ask for Submit (or asks for it in a wrong way). */
export function submitSettingOf(sidecar: Sidecar | null | undefined): SubmitSetting | null {
  const exp = sidecar?.export as { explicitActions?: unknown; submit?: unknown } | undefined;
  if (!exp || !Array.isArray(exp.explicitActions) || !exp.explicitActions.includes('submit') || !isObj(exp.submit)) return null;
  const { targetOrigin, label, timeoutMs } = exp.submit;
  if (typeof targetOrigin !== 'string') return null;
  const origin = targetOrigin.trim() === '*' ? '*' : originOf(targetOrigin.trim());
  if (!origin) return null;
  return { targetOrigin: origin, ...(typeof label === 'string' && label.trim() ? { label: label.trim() } : {}), ...(isTimeout(timeoutMs) ? { timeoutMs } : {}) };
}

/** True for a whole number of milliseconds inside the limits. */
export const isTimeout = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= SUBMIT_TIMEOUT_MIN_MS && value <= SUBMIT_TIMEOUT_MAX_MS;

// ------------------------------------------------------------------ the types and labels in the message

const TYPE_OF: Record<FieldKind, SubmitFieldType> = { number: 'number', text: 'string', boolean: 'boolean', date: 'date', time: 'time', datetime: 'dateTime', duration: 'duration', choice: 'choice', group: 'structure', any: 'any' };
/** Sets a key as a normal own key: a name such as __proto__ cannot change the prototype. */
const put = <T>(map: Record<string, T>, key: string, value: T) => void Object.defineProperty(map, key, { value, enumerable: true, writable: true, configurable: true });

/** A field of a form wizard (an input or a part of it), with the label and the unit of the sidecar. */
function fieldOfFormField(f: FormField): SubmitField {
  const out: SubmitField = { label: f.label, type: TYPE_OF[f.kind], ...(f.list ? { list: true as const } : {}), ...(f.typeRef ? { typeRef: f.typeRef } : {}) };
  if (f.kind === 'choice' && f.choices) out.allowedValues = f.choices.map((c) => c.value);
  if (f.unit) out.unit = f.unit;
  if (f.kind === 'group') {
    out.fields = {};
    for (const c of f.children) put(out.fields, c.name, fieldOfFormField(c));
  }
  return out;
}

/**
 * A value of the model by its type. `labelAt` gives the label of a field by the names that lead to it; without one,
 * the label comes from the model. `unitAt` gives the unit that the sidecar sets for the value at those names.
 */
function fieldOfType(types: Map<string, EngineItemDefinition>, def: TypeSource, label: string, labelAt: (names: string[]) => string | undefined, unitAt: (names: string[]) => string | undefined = () => undefined, names: string[] = [], depth = 0): SubmitField {
  const t = resolveType(types, def);
  const out: SubmitField = { label, type: TYPE_OF[t.kind], ...(t.list ? { list: true as const } : {}), ...(def.typeRef ? { typeRef: def.typeRef } : {}) };
  if (t.kind === 'choice' && t.values) out.allowedValues = t.values;
  const unit = unitAt(names);
  if (unit) out.unit = unit;
  if (t.kind === 'group' && depth < 12) {
    out.fields = {};
    for (const c of t.components) put(out.fields, c.name, fieldOfType(types, c, labelAt([...names, c.name]) ?? c.label ?? sentence(c.name), labelAt, unitAt, [...names, c.name], depth + 1));
  }
  return out;
}

/** The hit policies that give a list of the values of the rules that match. */
const COLLECTS = new Set(['RULE ORDER', 'OUTPUT ORDER']);

/**
 * The type that the model gives a decision or an input: of its variable, else of the one output of its decision table.
 * The type of an output column is the type of the value of one rule. A table that collects gives a list of them.
 */
function typeSourceOf(element: Pick<EngineDrgElement, 'variable' | 'expression'> | undefined): TypeSource {
  if (element?.variable?.typeRef) return { typeRef: element.variable.typeRef };
  const table = element?.expression;
  const typeRef = table?.outputs?.length === 1 ? table.outputs[0].typeRef : undefined;
  // a count is a number, whatever the type of the output column is
  if (table?.hitPolicy === 'COLLECT' && table.aggregation === 'COUNT') return { typeRef: 'number' };
  if (!typeRef) return {};
  const list = COLLECTS.has(table?.hitPolicy ?? '') || (table?.hitPolicy === 'COLLECT' && !table.aggregation);
  return { typeRef, ...(list ? { isCollection: true } : {}) };
}

/**
 * The element of a decision result, and its type. A decision of an imported model is looked up in that model,
 * and the names of its types get the name of the import in front (`rates.tCustomer`), as they are in the type list.
 */
function decisionSource(wizard: FormWizard, types: Map<string, EngineItemDefinition>, d: { id: string; name: string; qualifiedName?: string; modelNamespace?: string }): { element?: EngineDrgElement; source: TypeSource } {
  if (d.modelNamespace === undefined) {
    const element = wizard.model.drgElements.find((e) => e.id === d.id);
    return { element, source: typeSourceOf(element) };
  }
  const owner = wizard.engine.importedModel?.(d.modelNamespace);
  const element = owner?.drgElements.find((e) => e.kind === 'decision' && e.name === d.name);
  const source = typeSourceOf(element);
  const prefix = d.qualifiedName && d.qualifiedName.endsWith('.' + d.name) ? d.qualifiedName.slice(0, -d.name.length - 1) : '';
  if (source.typeRef && prefix && types.has(`${prefix}.${source.typeRef}`)) source.typeRef = `${prefix}.${source.typeRef}`;
  return { element, source };
}

function aboutOf(model: EngineModel | undefined, engine: EngineApi | undefined, sidecar: Sidecar | null | undefined, meta: WizardMeta | undefined): SubmitAbout {
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  return {
    modelName: text(model?.name),
    modelNamespace: text((model as { namespace?: unknown } | undefined)?.namespace),
    modelVersion: text((sidecar?.model as { version?: unknown } | undefined)?.version) ?? text(meta?.modelVersion),
    workbenchVersion: WIZARD_VERSION,
    engineVersion: text((engine as { ENGINE_VERSION?: unknown } | undefined)?.ENGINE_VERSION),
    builtAt: text(meta?.builtAt),
    ...(text(meta?.modelSha256) ? { modelSha256: meta!.modelSha256 } : {}),
    ...(Array.isArray(meta?.imports) && meta!.imports.length ? { imports: meta!.imports.map((i) => ({ ...(i.name ? { name: i.name } : {}), namespace: i.namespace, sha256: i.sha256 })) } : {}),
  };
}

/** The content of a form wizard at its result page. */
export function formSubmitContent(wizard: FormWizard, options: { meta?: WizardMeta; date?: Date } = {}): SubmitContent {
  const s = wizard.sidecar;
  const r = wizard.result();
  const decisions: Record<string, unknown> = {};
  const types = typeIndex(wizard.engine, wizard.model);
  const fields: SubmitMessage['fields'] = { inputs: {}, decisions: {} };
  for (const d of Object.values(wizard.evaluation.decisions)) {
    const name = (d as { qualifiedName?: string }).qualifiedName ?? d.name;
    put(decisions, name, d.json ?? null);
    const { element, source } = decisionSource(wizard, types, d as { id: string; name: string; qualifiedName?: string; modelNamespace?: string });
    const copy = s?.results?.decisions;
    const label = (copy && Object.prototype.hasOwnProperty.call(copy, d.name) ? copy[d.name].label : undefined) ?? element?.label ?? d.name;
    put(fields.decisions, name, fieldOfType(types, source, label, (names) => wizard.labelAt([d.name, ...names]), (names) => wizard.formatOf([d.name, ...names])?.unit));
  }
  for (const part of wizard.plan.inputs) put(fields.inputs, part.input, { ...fieldOfFormField(part.root), label: part.title });
  return {
    model: options.meta?.modelFile ?? s?.model?.file ?? null,
    contentVersion: s?.contentVersion ?? null,
    decision: r.decision,
    result: plain(r.value ?? null),
    decisions: plain(decisions),
    inputs: plain(wizard.engineValues()),
    record: formRecord(wizard, options),
    fields,
    about: aboutOf(wizard.model, wizard.engine, s, options.meta),
  };
}

/** The content of a guided wizard at its result page: the answer of the intake decision and the intake that gave it. */
export function guidedSubmitContent(wizard: GuidedWizard, options: { meta?: WizardMeta; date?: Date; /** The engine and the parsed model, for the types and the versions in the message. */ engine?: EngineApi; model?: EngineModel } = {}): SubmitContent {
  const s = wizard.sidecar;
  const step = wizard.current;
  const { engine, model } = options;
  const types = engine && model ? typeIndex(engine, model) : new Map<string, EngineItemDefinition>();
  const element = (name: string, kind: string) => model?.drgElements.find((e) => e.kind === kind && e.name === name);
  const field = (name: string, kind: string): SubmitField => {
    const found = element(name, kind);
    return fieldOfType(types, typeSourceOf(found), found?.label ?? name, () => undefined);
  };
  const fields: SubmitMessage['fields'] = { inputs: {}, decisions: {} };
  put(fields.inputs, s.model.intakeInput, field(s.model.intakeInput, 'inputData'));
  put(fields.decisions, s.model.intakeDecision, field(s.model.intakeDecision, 'decision'));
  return {
    model: options.meta?.modelFile ?? s.model.file ?? null,
    contentVersion: s.contentVersion ?? null,
    decision: s.model.intakeDecision,
    result: step?.result.action ?? null,
    // with the contract basic: only the fields of that contract
    decisions: plain({ [s.model.intakeDecision]: step ? contractResult(s, step.result) : null }),
    inputs: plain({ [s.model.intakeInput]: step?.input ?? null }),
    record: guidedRecord(wizard, options),
    fields,
    about: aboutOf(model, engine, s, options.meta),
  };
}

/** A new id that no other submission has. */
export function newSubmitId(win: Window = window): string {
  const c = win.crypto as Crypto | undefined;
  try {
    if (c?.randomUUID) return c.randomUUID();
  } catch {
    /* not a secure context: use the random numbers below */
  }
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** What the wizard remembers about the answers that it sent, for as long as the page is open. */
export interface SubmitMemory {
  /** The id of each set of answers that was sent or tried, and if the parent page took it. */
  sent: Map<string, SubmitEntry>;
}
export interface SubmitEntry {
  id: string;
  done: boolean;
  /** Sent, and the parent page did not answer yet. */
  pending?: boolean;
  /** The result page that is on screen now. It is told when the answer comes, also when the page was drawn again after the click. */
  watch?: (ok: boolean, why: string) => void;
}
export const newSubmitMemory = (): SubmitMemory => ({ sent: new Map() });

/** The same answers give the same key, so they are not sent twice. */
export const submitKey = (content: SubmitContent): string => JSON.stringify([content.decisions, content.inputs]);

/** Reads the answer of the parent page. Null when the message is not an answer to this submission. */
export function readSubmitted(data: unknown, id: string): { ok: boolean; message: string } | null {
  if (!isObj(data) || data.type !== SUBMITTED_TYPE || data.id !== id) return null;
  const message = typeof data.message === 'string' ? data.message.trim().slice(0, 300) : '';
  return { ok: data.ok === true, message };
}
