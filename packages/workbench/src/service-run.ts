/**
 * The test cases as a decision service runs them (since 1.19). The build of a decision package (`dmn build --target
 * apm`), `dmn test` and `decide.mjs check` run each case with the shared evaluator of the wizard package
 * (`createDecider`). The Workbench runs the whole model. The two can differ for a service with input decisions: the
 * service takes their values from the case, and the whole model works them out. So when a service is chosen for
 * the export (`<name>.service.yaml`), the test rail runs each case this way too, and a case that passes in the
 * rail passes in the build.
 */
import { createDecider, type CheckOutcome, type TestCaseLike } from '@dmn-workbench/wizard/decision/decider';
import * as engine from './engine';
import type { DmnModel } from './engine';
import { importedModels } from './imports/registry';
import type { TestsDoc } from './tests-file';

/** One case as the service runs it. `pass` null: the case expects nothing. `text`: why it fails, in one sentence. */
export interface ServiceCase {
  pass: boolean | null;
  text?: string;
  first?: { decision: string; expected: unknown; actual: unknown };
}

export type ServiceRun = { service: string; cases: ServiceCase[]; error?: undefined } | { service: string; cases?: undefined; error: string };

/** The text of a value in a sentence: JSON, cut when it is long. */
const shown = (value: unknown) => {
  const text = value === undefined ? 'nothing' : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};

/** Why a case of a service run failed, in one sentence. */
function failText(service: string, c: CheckOutcome['cases'][number]): string {
  const m = c.mismatches?.[0];
  const why = m ? `${m.decision} is ${shown(m.actual)}, and the test expects ${shown(m.expected)}` : c.problems?.[0] ?? 'it gives an error';
  return `As the decision service "${service}" runs it (as the package that a build makes runs it): ${why.replace(/\.$/, '')}.`;
}

/**
 * Runs the test cases with the decision service `service`, as the build runs them. Gives an error text when the
 * model cannot run (it has an error, or it has no decision service of that name).
 */
export function runService(model: DmnModel, tests: TestsDoc, service: string): ServiceRun {
  let dmnXml: string;
  let imports: string[];
  try {
    dmnXml = engine.serializeDmn(model);
    imports = Object.values(importedModels()).map(m => engine.serializeDmn(m));
  } catch (e) {
    return { service, error: `The model cannot be written as DMN for the run: ${(e as Error).message}` };
  }
  const made = createDecider({ dmnXml, imports, decisions: [service] });
  if (!made.decider) return { service, error: made.problems[0] ?? `The decision service "${service}" cannot run.` };
  if (made.decider.decisions[0]?.kind !== 'decision service') return { service, error: `"${service}" is not a decision service of the model.` };
  const now = typeof tests.extra?.now === 'string' ? tests.extra.now : undefined;
  const cases: TestCaseLike[] = tests.cases.map((c, i) => ({ name: c.name || `Case ${i + 1}`, inputs: c.inputs ?? {}, expect: c.expect ?? {} }));
  let outcome: CheckOutcome;
  try { outcome = made.decider.check(cases, now); } catch (e) { return { service, error: `The run stopped: ${(e as Error).message}` }; }
  return {
    service,
    cases: outcome.cases.map(c => (c.skipped ? { pass: null } : c.pass ? { pass: true } : {
      pass: false, text: failText(service, c), first: c.mismatches?.[0],
    })),
  };
}
