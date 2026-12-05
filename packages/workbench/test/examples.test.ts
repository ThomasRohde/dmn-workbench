/**
 * The worked examples of the folder examples/ are tests too. For each example: the model has no error, each
 * test case passes with no input warning, and Coverage finds no rule without a test or without a source.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import { evaluateAll, testCounts } from '../src/store';
import { parseTests } from '../src/tests-file';
import { coverage } from '../src/coverage';

const root = fileURLToPath(new URL('../../../examples/', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const folders = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [];

describe('the worked examples', () => {
  it('are there', () => {
    expect(folders).toEqual(expect.arrayContaining(['aws-disaster-recovery', 'psd2-sca-exemptions']));
  });

  for (const folder of folders) {
    const dir = join(root, folder);
    for (const file of readdirSync(dir).filter(f => f.endsWith('.dmn'))) {
      const name = file.slice(0, -4);
      it(`${folder}: ${name} passes its tests, and each rule has a test and a source`, () => {
        const parsed = engine.parseDmn(read(join(dir, file)));
        expect(parsed.model, 'the model can be read').toBeTruthy();
        const model = parsed.model!;
        const tests = parseTests(read(join(dir, name + '.tests.yaml'))).doc;
        expect(tests.cases.length).toBeGreaterThan(20);
        const { results, issues } = evaluateAll(model, tests);
        expect(issues.filter(i => i.severity === 'error').map(i => i.message)).toEqual([]);
        const failed = tests.cases.filter((_c, i) => results[i].pass !== true).map(c => c.name);
        expect(failed, 'test cases that do not pass').toEqual([]);
        expect(testCounts(results).withWarnings, 'test cases with an input warning').toBe(0);
        const c = coverage(model, tests, results);
        const noTest = c.tables.flatMap(t => t.rules.filter(r => r.testCases === 0).map(r => `${t.element}, rule ${r.rule}`));
        expect(noTest, 'rules that no test case reaches').toEqual([]);
        expect(c.summary.rulesWithNoSource, 'rules with no source').toBe(0);
        expect(c.summary.elementsWithNoSource, 'elements with no source').toBe(0);
        expect(c.summary.decisionsWithNoExpectation, 'decisions with no expected value').toBe(0);
      });
    }
  }
});
