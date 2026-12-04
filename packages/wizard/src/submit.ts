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
import type { FormWizard } from './form';
import { formRecord, guidedRecord } from './record';
import type { GuidedWizard } from './runtime';
import type { Sidecar, WizardMeta } from './types';

/** The version of the message format. A parent page checks it before it reads the rest. */
export const SUBMIT_VERSION = 1;
export const SUBMIT_TYPE = 'dmn-wizard:submit';
export const SUBMITTED_TYPE = 'dmn-wizard:submitted';
/** How long the wizard waits for the answer of the parent page. */
export const SUBMIT_TIMEOUT_MS = 15_000;

export interface SubmitSetting {
  /** The origin of the page that may get the result, or '*' for any page. */
  targetOrigin: string;
  /** The text of the button. */
  label?: string;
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
export type SubmitContent = Pick<SubmitMessage, 'model' | 'contentVersion' | 'decision' | 'result' | 'decisions' | 'inputs' | 'record'>;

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
  const { targetOrigin, label } = exp.submit;
  if (typeof targetOrigin !== 'string') return null;
  const origin = targetOrigin.trim() === '*' ? '*' : originOf(targetOrigin.trim());
  if (!origin) return null;
  return { targetOrigin: origin, ...(typeof label === 'string' && label.trim() ? { label: label.trim() } : {}) };
}

/** The content of a form wizard at its result page. */
export function formSubmitContent(wizard: FormWizard, options: { meta?: WizardMeta; date?: Date } = {}): SubmitContent {
  const s = wizard.sidecar;
  const r = wizard.result();
  const decisions: Record<string, unknown> = {};
  for (const d of Object.values(wizard.evaluation.decisions)) decisions[(d as { qualifiedName?: string }).qualifiedName ?? d.name] = d.json ?? null;
  return {
    model: options.meta?.modelFile ?? s?.model?.file ?? null,
    contentVersion: s?.contentVersion ?? null,
    decision: r.decision,
    result: plain(r.value ?? null),
    decisions: plain(decisions),
    inputs: plain(wizard.engineValues()),
    record: formRecord(wizard, options),
  };
}

/** The content of a guided wizard at its result page: the answer of the intake decision and the intake that gave it. */
export function guidedSubmitContent(wizard: GuidedWizard, options: { meta?: WizardMeta; date?: Date } = {}): SubmitContent {
  const s = wizard.sidecar;
  const step = wizard.current;
  return {
    model: options.meta?.modelFile ?? s.model.file ?? null,
    contentVersion: s.contentVersion ?? null,
    decision: s.model.intakeDecision,
    result: step?.result.action ?? null,
    decisions: plain({ [s.model.intakeDecision]: step?.result ?? null }),
    inputs: plain({ [s.model.intakeInput]: step?.input ?? null }),
    record: guidedRecord(wizard, options),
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
