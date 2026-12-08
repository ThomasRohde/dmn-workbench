/**
 * What the sidecar can refer to in a model: decision names, input data names, the field paths of
 * each input, the values a decision can give, and (for guided mode) the question keys, terminal
 * actions and check IDs that can be found in the FEEL text. No engine calls.
 */
import type { DmnModel, ItemDefinition } from '../engine';
import { decisionsOf, eachFeelText, exprOf, findType, linksOf } from '../model-ops';
import * as engine from '../engine';
import { importsVersion } from '../imports/registry';

/** The inputs of the model and the inputs of imported models that its decisions need (`rates.Customer`). */
const inputsOf = (model: DmnModel) => engine.inputsFor(model);

/**
 * A field of a type. `whole`: the type has no fields, and this is the one value (path `value`), not a field named "value".
 * `list`: a list of records; the fields of one item are names in the conditions of the fields in the item.
 */
export interface FieldFact { path: string; typeRef?: string; group: boolean; allowed: string[]; whole?: true; list?: true }
export interface IntakeFact { decision: string; input: string; version?: string }
export interface ModelFacts {
  decisions: string[];
  inputs: string[];
  /** The decision a form wizard answers when the sidecar names none. */
  topDecision?: string;
  questionKeys: string[];
  actions: string[];
  gateIds: string[];
  /** Set when a decision looks like the intake decision of a guided wizard. */
  intake?: IntakeFact;
}

const unique = (list: string[]) => [...new Set(list)];

/** Plain values out of a permitted-values text such as `"Low", "Medium"`. Empty when it is not a plain list. */
export function plainValues(text: string | undefined): string[] {
  if (!text?.trim()) return [];
  const parts = text.match(/"(?:[^"\\]|\\.)*"|[^,]+/g)?.map(s => s.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  for (const p of parts) {
    if (/^".*"$/.test(p)) { try { out.push(String(JSON.parse(p))); } catch { return []; } }
    else if (/^-?\d+(\.\d+)?$/.test(p) || p === 'true' || p === 'false') out.push(p);
    else return [];
  }
  return out;
}

type TypeLike = { typeRef?: string; isCollection?: boolean; allowedValues?: { text: string }; typeConstraint?: { text: string }; components?: ItemDefinition[] };

/** The field paths of a type, as the form wizard names them: `age`, `address.city`, or `value` for a type without fields. */
export function fieldsOfType(model: DmnModel, typeRef: string | undefined): FieldFact[] {
  // a type of the model, or a type of an imported model (`rates.tCustomer`)
  const types = { has: (name: string) => !!findType(model, name), get: (name: string) => findType(model, name) };
  const resolve = (def: TypeLike) => {
    let components = def.components ?? [];
    let ref = def.typeRef;
    let allowed = def.allowedValues?.text ?? def.typeConstraint?.text;
    let list = !!def.isCollection;
    for (let i = 0; i < 20 && ref && types.has(ref) && !components.length; i++) {
      const t = types.get(ref)!;
      allowed = allowed ?? t.allowedValues?.text ?? t.typeConstraint?.text;
      list = list || !!t.isCollection;
      components = t.components;
      ref = t.typeRef;
    }
    return { components, allowed, list };
  };
  const out: FieldFact[] = [];
  const walk = (def: TypeLike, path: string, depth: number) => {
    const r = resolve(def);
    const group = r.components.length > 0;
    if (!group || path !== 'value') out.push({ path, typeRef: def.typeRef, group, allowed: group ? [] : plainValues(r.allowed), ...(depth === 0 ? { whole: true as const } : {}), ...(group && r.list && depth > 0 ? { list: true as const } : {}) });
    if (group && depth < 12) for (const c of r.components) walk(c, path === 'value' ? c.name : `${path}.${c.name}`, depth + 1);
  };
  walk({ typeRef }, 'value', 0);
  return out;
}
export function fieldsOfInput(model: DmnModel, inputName: string): FieldFact[] {
  const input = inputsOf(model).find(i => i.name === inputName);
  return input ? fieldsOfType(model, input.variable.typeRef) : [];
}

/** True when the type of the input is a list (also a list of records): the form wizard shows it as one whole value. */
export function inputIsList(model: DmnModel, inputName: string): boolean {
  const input = inputsOf(model).find(i => i.name === inputName);
  let ref = input?.variable.typeRef;
  for (let i = 0; i < 20 && ref; i++) {
    const t = findType(model, ref);
    if (!t) return false;
    if (t.isCollection) return true;
    if (t.components.length) return false;
    ref = t.typeRef;
  }
  return false;
}

/** The values a decision can give, as the form wizard writes them (text without quotes, Yes and No for true and false). */
export function resultValues(model: DmnModel, decisionName: string | undefined): string[] {
  const d = decisionsOf(model).find(x => x.name === decisionName);
  if (!d) return [];
  const out = [...(fieldsOfType(model, d.variable.typeRef).find(f => f.path === 'value')?.allowed ?? [])];
  const e = exprOf(d);
  if (e?.kind === 'decisionTable' && e.outputs.length === 1) for (const r of e.rules) out.push(...plainValues(r.outputEntries[0]?.text));
  if (e?.kind === 'literal') for (const m of e.text.matchAll(/\b(?:then|else)\s+("(?:[^"\\]|\\.)*"|true|false)/g)) out.push(...plainValues(m[1]));
  return unique(out.map(v => (v === 'true' ? 'Yes' : v === 'false' ? 'No' : v)));
}

export function topDecisionOf(model: DmnModel): string | undefined {
  const decisions = decisionsOf(model);
  const required = new Set<string>();
  for (const d of decisions) for (const r of d.informationRequirements) if (r.requiredDecision) required.add(r.requiredDecision);
  return (decisions.find(d => !required.has(d.id)) ?? decisions[0])?.name;
}

const cache = new WeakMap<DmnModel, ModelFacts>();
const cacheVersion = new WeakMap<DmnModel, number>();

export function modelFacts(model: DmnModel): ModelFacts {
  const known = cache.get(model);
  if (known && cacheVersion.get(model) === importsVersion()) return known;
  const texts: string[] = [];
  for (const el of model.drgElements) eachFeelText(exprOf(el), t => { texts.push(t); return t; });
  const all = texts.join('\n');
  const find = (re: RegExp) => unique([...all.matchAll(re)].map(m => m[1]));
  const questionKeys = unique([...find(/\bkey\s*:\s*"([^"\\]+)"/g), ...find(/"([a-z][a-z0-9]*(?:-[a-z0-9]+)+)"/g)]);
  const actions = unique([...find(/\baction\s*:\s*"([^"\\]+)"/g), ...find(/"([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)"/g)]).filter(a => a !== 'ASK' && a !== 'SELF_REPORTED' && a !== 'OUTSIDE_MODEL');
  const gateIds = find(/"([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)"/g).filter(g => !/^UTF-\d+$/.test(g));

  let intake: IntakeFact | undefined;
  if (/"ASK"/.test(all)) {
    const links = linksOf(model);
    for (const d of decisionsOf(model)) {
      const e = exprOf(d);
      if (e?.kind !== 'literal' || !/\baction\b/.test(e.text)) continue;
      const direct = links.filter(l => l.target === d.id && l.kind === 'information').map(l => model.drgElements.find(x => x.id === l.source)).filter(x => x?.kind === 'inputData');
      if (direct.length !== 1) continue;
      intake = { decision: d.name, input: direct[0]!.name, version: /\bmodelVersion\s*:\s*"([^"\\]+)"/.exec(all)?.[1] };
      break;
    }
  }
  const facts: ModelFacts = { decisions: decisionsOf(model).map(d => d.name), inputs: inputsOf(model).map(i => i.name), topDecision: topDecisionOf(model), questionKeys, actions, gateIds, intake };
  cache.set(model, facts);
  cacheVersion.set(model, importsVersion());
  return facts;
}
