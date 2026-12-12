/** Evaluate a case with its facts. An input decision can also be supplied by the caller. */
import type { Decider, DecideOptions, DecisionOutcome } from './decider';

export function decideCase(decider: Decider, decision: string, facts: Record<string, unknown>, options: DecideOptions): DecisionOutcome {
  const info = decider.info(decision);
  if (!info) return { decision, status: 'error', problems: [`There is no decision "${decision}".`] };
  const explain = options.explain ?? 'brief';
  let given = facts;
  const used = new Set<string>();
  // The input decisions that ran on the facts. Their reasons and steps come before those of the decision.
  const made: DecisionOutcome[] = [];
  for (const input of info.inputs) {
    const source = input.fromDecision;
    if (!source || Object.hasOwn(facts, input.name)) continue;
    if (!options.allowMissing && source.inputs.length && !source.inputs.some((name) => Object.hasOwn(facts, name))) continue;
    const step = decider.decide(facts, { ...options, decision: source.name, explain });
    if (step.status !== 'decided' || !step.result) {
      return { decision, status: step.status, ...(step.needs ? { needs: step.needs } : {}),
        problems: (step.problems ?? [`decide gives the status "${step.status}".`]).map((p) => `${source.name}: ${p}`) };
    }
    if (given === facts) given = { ...facts };
    Object.defineProperty(given, input.name, { value: step.result[source.name] ?? null, enumerable: true, configurable: true, writable: true });
    source.inputs.forEach((name) => used.add(name));
    made.push(step);
  }
  // Two input decisions can share a fact. Keep it until both have run.
  for (const name of used) if (!info.inputs.some((p) => p.name === name)) delete given[name];
  const out = decider.decide(given, { ...options, decision });
  return explain === 'none' || !made.length ? out : withSteps(out, made);
}

/** Put the reasons and the steps of the input decisions that ran first in front of those of the decision. */
function withSteps(out: DecisionOutcome, made: DecisionOutcome[]): DecisionOutcome {
  const why = made.flatMap((m) => m.why ?? []);
  const decisions = made.flatMap((m) => m.trace?.decisions ?? []);
  const calls = made.flatMap((m) => m.trace?.calls ?? []);
  return {
    ...out,
    ...(out.why ? { why: [...why, ...out.why] } : {}),
    ...(out.trace ? { trace: { decisions: [...decisions, ...out.trace.decisions], calls: [...calls, ...out.trace.calls] } } : {}),
  };
}
