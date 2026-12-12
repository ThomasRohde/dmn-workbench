/** Evaluate a case with its facts. An input decision can also be supplied by the caller. */
import type { Decider, DecideOptions, DecisionOutcome } from './decider';

export function decideCase(decider: Decider, decision: string, facts: Record<string, unknown>, options: DecideOptions): DecisionOutcome {
  const info = decider.info(decision);
  if (!info) return { decision, status: 'error', problems: [`There is no decision "${decision}".`] };
  let given = facts;
  const used = new Set<string>();
  for (const input of info.inputs) {
    const source = input.fromDecision;
    if (!source || Object.hasOwn(facts, input.name)) continue;
    if (!options.allowMissing && source.inputs.length && !source.inputs.some((name) => Object.hasOwn(facts, name))) continue;
    const made = decider.decide(facts, { ...options, decision: source.name, explain: 'none' });
    if (made.status !== 'decided' || !made.result) {
      return { decision, status: made.status, ...(made.needs ? { needs: made.needs } : {}),
        problems: (made.problems ?? [`decide gives the status "${made.status}".`]).map((p) => `${source.name}: ${p}`) };
    }
    if (given === facts) given = { ...facts };
    Object.defineProperty(given, input.name, { value: made.result[source.name] ?? null, enumerable: true, configurable: true, writable: true });
    source.inputs.forEach((name) => used.add(name));
  }
  // Two input decisions can share a fact. Keep it until both have run.
  for (const name of used) if (!info.inputs.some((p) => p.name === name)) delete given[name];
  return decider.decide(given, { ...options, decision });
}
