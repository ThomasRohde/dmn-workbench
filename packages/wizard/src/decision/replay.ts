/** The source CLI and Workbench read records as data. A record never chooses a file to open. */
import type { DecisionIdentity } from './identity';
import type { DecisionOutcome } from './decider';

export const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Compare the whole result, including unexpected fields. In a test an expectation may omit a field. */
export function equalValues(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => equalValues(value, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key) && equalValues(a[key], b[key]));
}

export interface SavedRun {
  decision: string;
  inputs: Record<string, unknown>;
  status: DecisionOutcome['status'];
  result?: Record<string, unknown>;
  needs?: string[];
  now: string;
  clockKnown: boolean;
  sha256?: string;
  imports?: { namespace: string; sha256: string }[];
  engine?: string;
  service?: string;
  why?: string[];
  allowMissing: boolean;
}

const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

/** Read one decision record or a wizard Submit message. Nothing here executes text from the record. */
export function savedRun(raw: unknown): SavedRun | string {
  if (!isObject(raw)) return 'Give one decision record as a JSON object.';
  const wizard = raw.type === 'dmn-wizard:submit' && raw.version === 1;
  if (!wizard && !(raw.type === 'dmn-decision-record' && raw.recordVersion === 1)) return 'Give a version 1 decision record or a version 1 wizard Submit message.';
  const { decision, inputs } = raw;
  if (typeof decision !== 'string' || !decision.trim() || !isObject(inputs)) return 'The record needs a decision name and an inputs object.';
  if (raw.redacted || raw.redactedInputs) return 'This record omits inputs. Give the complete record to replay it.';
  const about = wizard ? raw.about : raw.model;
  const status = wizard ? 'decided' : raw.status;
  const when = wizard ? raw.completedAt : raw.now ?? raw.time;
  if (typeof when !== 'string' || !when.trim()) return 'The record has no time.';
  if (status !== 'decided' && status !== 'needs-input' && status !== 'error') return 'The record has no valid status.';
  if (!isObject(about)) return 'The record has no model information.';
  const sha256 = wizard ? about.modelSha256 : about.sha256;
  const engine = wizard ? about.engineVersion : raw.engine;
  const imports = about.imports;
  if (imports !== undefined && (!Array.isArray(imports) || !imports.every((i) => isObject(i) && typeof i.namespace === 'string' && typeof i.sha256 === 'string'))) return 'The list of imports is not valid.';
  if (status === 'decided' && (!Object.hasOwn(raw, 'result') || (!wizard && !isObject(raw.result)))) return 'The record gives no result.';
  if (status === 'needs-input' && !texts(raw.needs)) return 'The record does not list the missing inputs.';
  if (raw.allowMissing !== undefined && typeof raw.allowMissing !== 'boolean') return 'The setting allowMissing must be true or false.';
  return {
    decision, inputs, status, now: when, clockKnown: !wizard && typeof raw.now === 'string',
    ...(status === 'decided' ? { result: wizard ? { [decision]: raw.result } : raw.result as Record<string, unknown> } : {}),
    ...(texts(raw.needs) ? { needs: raw.needs } : {}),
    ...(texts(raw.why) ? { why: raw.why } : {}),
    ...(typeof sha256 === 'string' ? { sha256 } : {}),
    ...(typeof engine === 'string' ? { engine } : {}),
    ...(typeof raw.service === 'string' ? { service: raw.service } : {}),
    ...(imports ? { imports: imports as SavedRun['imports'] } : {}),
    allowMissing: !wizard && raw.allowMissing === true,
  };
}

export function compareRecord(record: SavedRun, identity: DecisionIdentity, outcome: DecisionOutcome) {
  const differences: string[] = [];
  if (record.sha256 !== identity.model.sha256) differences.push(record.sha256 ? 'The model file changed.' : 'The record has no model hash.');
  const hashes = (list: SavedRun['imports']) => (list ?? []).map((m) => JSON.stringify([m.namespace, m.sha256])).sort();
  if (!equalValues(hashes(record.imports), hashes(identity.model.imports))) differences.push('The imported models changed.');
  if (record.engine !== identity.engine) differences.push(record.engine ? 'The engine version changed.' : 'The record has no engine version.');
  if (record.service && record.service !== identity.service) differences.push('The decision service changed.');
  if (!record.clockKnown) differences.push('The record has no evaluation clock. This run uses the completion time.');
  const same = record.decision === outcome.decision && record.status === outcome.status && equalValues(record.result, outcome.result)
    && equalValues([...(record.needs ?? [])].sort(), (outcome.needs ?? []).map((i) => i.name).sort());
  return { differences, same };
}
