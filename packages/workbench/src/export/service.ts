/**
 * The decision service as the unit of export (since 1.19): which services the model has, what each one takes and
 * gives, a new service from the top decisions for a model that has none, and the command that builds a target.
 */
import type { DecisionService, DmnModel } from '../engine';
import { fitService, syncDiagram } from '../diagram';
import { createNode, decisionsOf, neighbours } from '../model-ops';

/** The decision services of the model itself (not of an imported model). */
export const servicesOf = (model: DmnModel): DecisionService[] => model.drgElements.filter((e): e is DecisionService => e.kind === 'decisionService');

/** What a service takes and gives, by name: its input data, the input decisions that the caller gives, its outputs. */
export function serviceFacts(model: DmnModel, service: DecisionService): { inputs: string[]; given: string[]; outputs: string[]; inside: number } {
  const name = (id: string) => model.drgElements.find(e => e.id === id)?.name ?? id.replace(/^.*#/, '');
  return {
    inputs: service.inputData.map(name),
    given: service.inputDecisions.map(name),
    outputs: service.outputDecisions.map(name),
    inside: service.encapsulatedDecisions.filter(id => !service.outputDecisions.includes(id)).length,
  };
}

/**
 * A copy of the model with a new decision service: its outputs are the top decisions (no other decision uses
 * them), the decisions that they need are inside it, and the input data that those read are its inputs. For the
 * proposal "Make a decision service". Undefined when the model has no decision.
 */
export function withNewService(model: DmnModel): { model: DmnModel; name: string; outputs: string[] } | undefined {
  const tops = decisionsOf(model).filter(d => !neighbours(model, d.id).usedBy.some(u => u.kind === 'decision'));
  if (!tops.length) return undefined;
  const copy = structuredClone(model);
  const own = new Set(copy.drgElements.filter(e => e.kind === 'decision').map(e => e.id));
  const inside = new Set<string>();
  const walk = (id: string) => {
    for (const r of neighbours(copy, id).reads) if (r.kind === 'decision' && own.has(r.id) && !inside.has(r.id)) { inside.add(r.id); walk(r.id); }
  };
  const outputs = tops.map(d => d.id);
  outputs.forEach(walk);
  const service = createNode(copy, 'decisionService', `${copy.name?.trim() || 'Model'} service`) as DecisionService;
  service.outputDecisions = outputs;
  service.encapsulatedDecisions = [...inside].filter(id => !outputs.includes(id));
  const members = new Set([...outputs, ...inside]);
  const needs = [...members].flatMap(d => neighbours(copy, d).reads).filter(x => !members.has(x.id));
  service.inputData = [...new Set(needs.filter(x => x.kind === 'inputData').map(x => x.id))];
  service.inputDecisions = [...new Set(needs.filter(x => x.kind === 'decision').map(x => x.id))];
  syncDiagram(copy);
  fitService(copy, service.id);
  return { model: copy, name: service.name, outputs: tops.map(d => d.name) };
}

/** Keep commands usable in PowerShell and POSIX shells. Some names have no common quoting. */
const arg = (text: string) => (/^[\w./:+-]+$/.test(text) ? text : `"${text}"`);
const unsafe = (text: string) => !text.trim() || /^-/.test(text) || /["$%!\x60\\\x00-\x1f\u201c-\u201f]/.test(text);

/**
 * The command that builds the target from the folder of the model. The saved service file gives the service and the
 * version. A service that is not saved yet goes on the command line (`--service` does what the file does). The
 * version of the model has no option: `--package-version` is only the version in apm.yml, and the identity of the
 * model takes its version from the file. So a changed version, or a cleared service (a missing option lets the file
 * win), gives no command until the choice is saved.
 */
export function buildCommand(file: string, target: string, choice: { service?: string; version?: string }, saved: { service?: string; version?: string }): string | undefined {
  if (unsafe(file) || !/^[a-z]+$/.test(target)) return undefined;
  if (target === 'standard' || target === 'confluence') return `npx @trohde/dmn build ${arg(file)} --target ${target}`;
  if (choice.service && choice.service !== saved.service && unsafe(choice.service)) return undefined;
  if ((saved.service && !choice.service) || (choice.version ?? '') !== (saved.version ?? '')) return undefined;
  return [
    'npx @trohde/dmn build',
    arg(file),
    `--target ${target}`,
    ...(choice.service && choice.service !== saved.service ? [`--service ${arg(choice.service)}`] : []),
  ].join(' ');
}
