/**
 * The engine must run inside one self-contained HTML file: one script, no imports, no Node.
 * This test bundles the engine and runs it in an empty sandbox.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildSync } from 'esbuild';
import { describe, expect, it } from 'vitest';

describe('the single-file bundle', () => {
  const entry = new URL('../src/index.ts', import.meta.url);
  const built = buildSync({
    entryPoints: [decodeURIComponent(entry.pathname).replace(/^\/([A-Za-z]:)/, '$1')],
    bundle: true,
    format: 'iife',
    globalName: 'DmnEngine',
    target: 'es2020',
    minify: true,
    write: false,
    metafile: true,
  });
  const code = built.outputFiles[0].text;

  it('has no dependencies', () => {
    const inputs = Object.keys(built.metafile!.inputs);
    expect(inputs.filter((f) => f.includes('node_modules'))).toEqual([]);
    expect(code).not.toMatch(/\brequire\(/);
  });

  it('stays small', () => {
    // raised from 160 000 when the table check learned the domain of a count (issue 59)
    // raised from 170 000 for version 1.1: patterns in the XPath dialect, and the types of FEEL expressions
    // raised from 200 000 for the static types of version 1.1: the reader of types and the warnings of a model
    expect(code.length).toBeLessThan(215_000);
  });

  it('runs in an empty sandbox and evaluates a model', () => {
    const xml = readFileSync(new URL('./fixtures/loan-pre-approval.dmn', import.meta.url), 'utf8');
    const sandbox: Record<string, unknown> = { xml };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    const json = vm.runInContext(
      `(function () {
        var parsed = DmnEngine.parseDmn(xml);
        var engine = DmnEngine.createEngine(parsed.model);
        var result = engine.evaluate({
          'Loan request': { amount: 100000, rate: 0.05, months: 120 },
          Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668 }
        });
        return JSON.stringify({ values: result.values, issues: result.issues, matched: result.decisions.d_risk.table.matchedRules, xml16: DmnEngine.serializeDmn(parsed.model).length > 0 });
      })()`,
      sandbox,
    );
    expect(JSON.parse(json)).toEqual({
      values: { Affordability: true, 'Credit risk category': 'Medium', 'Pre-approval': 'Approved' },
      issues: [],
      matched: [1],
      xml16: true,
    });
  });

  it('evaluates a model with an imported model in the sandbox', () => {
    const file = (name: string) => readFileSync(new URL(`./fixtures/imports/${name}`, import.meta.url), 'utf8');
    const sandbox: Record<string, unknown> = { files: { 'quote.dmn': file('quote.dmn'), 'rates.dmn': file('rates.dmn') } };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    const json = vm.runInContext(
      `(function () {
        var model = DmnEngine.parseDmn(files['quote.dmn']).model;
        var resolved = DmnEngine.resolveImports(model, function (uri) { return files[uri]; });
        var engine = DmnEngine.createEngine(model, { imports: resolved.imports });
        var result = engine.evaluate({ Amount: 1000, 'rates.Customer': { name: 'Ann', region: 'South', 'loyalty years': 6 } }, 'Quote');
        return JSON.stringify({
          imports: DmnEngine.listImports(model).map(function (i) { return i.name; }),
          problems: resolved.issues.concat(DmnEngine.validateModel(model, { imports: resolved.imports })),
          values: result.values,
          issues: result.issues,
          inputs: engine.inputsOf('Quote').map(function (i) { return i.name; })
        });
      })()`,
      sandbox,
    );
    expect(JSON.parse(json)).toEqual({ imports: ['rates'], problems: [], values: { 'rates.Base rate': 0.07, Quote: 63 }, issues: [], inputs: ['Amount', 'rates.Customer'] });
  });
});
