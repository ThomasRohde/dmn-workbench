// The FEEL runtime in Python of --target python and --target excel (since 1.22, issue 214): it must give the results
// of the engine. Each model of the repository with test cases runs in Python and in the decider: each case, for each
// decision of the model, with and without missing inputs allowed, and (for the first cases) with inputs that are
// missing, null, of the wrong type or with an unknown field. Status, results, missing inputs and reasons must be the
// same. Python 3.9 or later must be on the computer (in CI it must be).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readTestCases } from '../src/decision/build-core';
import { createDecider, type TestCaseLike } from '../src/decision/decider';
import { checkPythonModule, findPython, loadPythonRuntime, pythonModuleText } from '../src/decision/python-package';
import { pythonModelData } from '../src/decision/python-model';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const python = findPython();
if (!python && process.env.CI) throw new Error('The tests of the Python runtime need Python 3.9 or later in CI.');

const MODELS = [
  '../../../examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn',
  '../../../examples/aws-disaster-recovery/disaster-recovery-plan.dmn',
  '../examples/fleet-insurance.dmn',
  '../examples/loan-pre-approval.dmn',
  '../examples/travel-claim.dmn',
  '../examples/example-report-delivery.dmn',
  '../examples/rates.dmn',
  '../../workbench/samples/basket-check.dmn',
  '../../workbench/samples/order-price.dmn',
  '../../workbench/samples/rates.dmn',
];
const NOW = '2026-12-11T10:00:00Z';

/** The inputs of a case with one change at a time: missing, null, a text, a number, true, a list, an unknown field. */
function variants(inputs: Record<string, unknown>): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const [k, v] of Object.entries(inputs)) {
    const { [k]: _, ...rest } = inputs;
    out.push(rest, { ...inputs, [k]: null }, { ...inputs, [k]: 'abc' }, { ...inputs, [k]: 7 }, { ...inputs, [k]: true }, { ...inputs, [k]: [v] });
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const f of Object.keys(v)) {
        const { [f]: __, ...fields } = v as Record<string, unknown>;
        out.push({ ...inputs, [k]: fields }, { ...inputs, [k]: { ...(v as object), [f]: null } }, { ...inputs, [k]: { ...(v as object), [f]: 'zzz' } }, { ...inputs, [k]: { ...(v as object), [f]: -1 } });
      }
      out.push({ ...inputs, [k]: { ...(v as object), extra: 1 } });
    }
    if (Array.isArray(v)) out.push({ ...inputs, [k]: [] }, { ...inputs, [k]: [...v, null] });
  }
  out.push({ ...inputs, 'unknown input': 1 });
  return out;
}

describe.skipIf(!python)('the Python runtime gives the results of the engine', () => {
  const runtimePy = loadPythonRuntime();
  for (const model of MODELS) {
    it(model.split('/').pop()!, () => {
      const dmnPath = here(model);
      const made = createDecider({ dmnXml: readFileSync(dmnPath, 'utf8') });
      if (!made.decider) throw new Error(made.problems.join('; '));
      const decider = made.decider;
      const data = pythonModelData(decider.model, decider);
      expect(data.problems).toEqual([]);
      const testsPath = dmnPath.replace(/\.dmn$/, '.tests.yaml');
      const cases = existsSync(testsPath) ? readTestCases(readFileSync(testsPath, 'utf8')).cases : [];
      // a model with no test file: one case with no inputs (needs-input for each decision)
      const used: TestCaseLike[] = cases.length ? cases : [{ name: 'no inputs', inputs: {}, expect: {} }];
      const all = [...used, ...used.slice(0, 3).flatMap((c, i) => variants(c.inputs).map((inputs, j) => ({ name: `${c.name} (variant ${i + 1}.${j + 1})`, inputs, expect: {} })))];
      const text = pythonModuleText(data.data!, { name: 'checked_model', version: '1.0.0', identity: { model: { name: decider.model.name, namespace: decider.model.namespace, sha256: '' }, engine: '', builtWith: '' }, runtimePy, commandLine: true, header: [] });
      const outcome = checkPythonModule(text, decider, all, NOW);
      expect(outcome.problem?.message).toBeUndefined();
      expect(outcome.checked?.calls).toBeGreaterThan(0);
    }, 300_000);
  }
});
