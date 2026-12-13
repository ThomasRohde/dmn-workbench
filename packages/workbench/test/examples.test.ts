/**
 * The worked examples of the folder examples/ are tests too. For each example: the model has no error, each
 * test case passes with no input warning, and Coverage finds no rule without a test or without a source.
 *
 * An example can import other models of its folder. A model that another model of the folder imports is a module
 * of that example. Each module must have no error, and each of its elements and rules must have a source. A module
 * can also have a tests file of its own (the setup lab of workshop-booking has one). Then its test cases must pass
 * too, as for a model. For each example its imports are loaded into the registry, as the workbench does, and the
 * registry is emptied after the test, so that no example sees the imports of another one.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { evaluateAll, testCounts } from '../src/store';
import { parseTests } from '../src/tests-file';
import { coverage } from '../src/coverage';
import { importedModels, setImportedModels } from '../src/imports/registry';
import type { DmnModel } from '../../engine/src/model';

const root = fileURLToPath(new URL('../../../examples/', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const folders = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [];

/** Loads the models that a model imports from its own folder, and puts them in the registry. */
async function loadImports(dir: string, model: DmnModel) {
  const { imports, issues } = await engine.resolveImports(model, async (uri: string) => {
    const path = join(dir, uri);
    return existsSync(path) ? read(path) : undefined;
  });
  setImportedModels(imports);
  return issues;
}

describe('the worked examples', () => {
  afterEach(() => setImportedModels({}));

  it('are there', () => {
    expect(folders).toEqual(expect.arrayContaining(['aws-disaster-recovery', 'psd2-sca-exemptions', 'eu-bank-workload-placement', 'workshop-booking']));
  });

  for (const folder of folders) {
    const dir = join(root, folder);
    const files = readdirSync(dir).filter(f => f.endsWith('.dmn'));
    const parsed = new Map(files.map(f => [f, engine.parseDmn(read(join(dir, f))).model]));
    const modules = new Set(files.flatMap(f => { const m = parsed.get(f); return m ? engine.listImports(m).map(i => i.locationURI ?? '') : []; }));

    for (const file of files) {
      const name = file.slice(0, -4);
      if (modules.has(file)) {
        it(`${folder}: module ${name} has no error, and each element and rule has a source`, async () => {
          const model = parsed.get(file);
          expect(model, 'the model can be read').toBeTruthy();
          expect(await loadImports(dir, model!), 'problems with the imports').toEqual([]);
          expect(engine.validateModel(model!).filter(i => i.severity === 'error').map(i => i.message)).toEqual([]);
          const c = coverage(model!, { cases: [] }, []);
          expect(c.summary.rulesWithNoSource, 'rules with no source').toBe(0);
          expect(c.summary.elementsWithNoSource, 'elements with no source').toBe(0);
        });
        if (!existsSync(join(dir, name + '.tests.yaml'))) continue;
      }
      it(`${folder}: ${name} passes its tests, and each rule has a test and a source`, async () => {
        const model = parsed.get(file);
        expect(model, 'the model can be read').toBeTruthy();
        expect(await loadImports(dir, model!), 'problems with the imports').toEqual([]);
        const tests = parseTests(read(join(dir, name + '.tests.yaml'))).doc;
        expect(tests.cases.length).toBeGreaterThan(modules.has(file) ? 0 : 20);
        const { results, issues } = evaluateAll(model!, tests);
        expect(issues.filter(i => i.severity === 'error').map(i => i.message)).toEqual([]);
        const failed = tests.cases.filter((_c, i) => results[i].pass !== true).map(c => c.name);
        expect(failed, 'test cases that do not pass').toEqual([]);
        expect(testCounts(results).withWarnings, 'test cases with an input warning').toBe(0);
        const c = coverage(model!, tests, results);
        const noTest = c.tables.flatMap(t => t.rules.filter(r => r.testCases === 0).map(r => `${t.element}, rule ${r.rule}`));
        expect(noTest, 'rules that no test case reaches').toEqual([]);
        expect(c.summary.rulesWithNoSource, 'rules with no source').toBe(0);
        expect(c.summary.elementsWithNoSource, 'elements with no source').toBe(0);
        expect(c.summary.decisionsWithNoExpectation, 'decisions with no expected value').toBe(0);
      });
    }
  }

  it('leave no imported model in the registry', () => {
    expect(importedModels()).toEqual({});
  });
});
