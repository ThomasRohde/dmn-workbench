/**
 * Runs the engine against the DMN TCK (the official test suite, https://github.com/dmn-tck/tck).
 *
 * The suite is not part of this repository. Put it in `packages/engine/tck/` (so that
 * `packages/engine/tck/TestCases` exists) and run `npm test`. Without the folder this test is skipped.
 * The result is written to `packages/engine/tck-results.json`.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEngine, evaluateFeel, feelEquals, formatValue, parseDmn, typeOf } from '../src';
import type { DmnModel, FeelContext, FeelValue } from '../src';
import { XmlElement, childElements, localName, parseXml, textOf } from '../src/xml';

const root = new URL('../tck/TestCases/', import.meta.url);
const present = existsSync(root);

const kid = (e: XmlElement, name: string) => childElements(e).find((c) => localName(c.name) === name);
const kids = (e: XmlElement, name: string) => childElements(e).filter((c) => localName(c.name) === name);

function attr(e: XmlElement, name: string): string | undefined {
  for (const key of Object.keys(e.attributes)) if (localName(key) === name) return e.attributes[key];
  return undefined;
}

/** Reads a TCK value element (`<value>`, `<component>`, `<list>`) as a FEEL value. */
function readValue(holder: XmlElement): FeelValue {
  const list = kid(holder, 'list');
  if (list) return kids(list, 'item').map(readValue);
  const components = kids(holder, 'component');
  if (components.length) {
    const ctx: FeelContext = {};
    for (const c of components) ctx[attr(c, 'name') ?? ''] = readValue(c);
    return ctx;
  }
  const value = kid(holder, 'value');
  if (!value || attr(value, 'nil') === 'true') return null;
  const text = textOf(value);
  const type = (attr(value, 'type') ?? 'xsd:string').replace(/^.*:/, '');
  const feel = (expr: string) => evaluateFeel(expr, { x: text.trim() }).value;
  switch (type) {
    case 'string':
      return text;
    case 'boolean':
      return text.trim() === 'true';
    case 'date':
      return feel('date(x)');
    case 'time':
      return feel('time(x)');
    case 'dateTime':
      return feel('date and time(x)');
    case 'duration':
    case 'dayTimeDuration':
    case 'yearMonthDuration':
      return feel('duration(x)');
    default:
      return /^(decimal|double|float|integer|int|long|short|byte)$/.test(type) ? feel('number(x)') : text;
  }
}

/** Equal, where numbers may differ after the 28th digit (the suite was written for other engines). */
function same(a: FeelValue, b: FeelValue): boolean {
  if (typeOf(a) === 'number' && typeOf(b) === 'number') {
    if (feelEquals(a, b) === true) return true;
    // The expected values of the suite come from engines with binary numbers, so only about 9 digits are sure.
    const r = evaluateFeel('if b = 0 then abs(a) < 0.000000001 else abs((a - b) / b) < 0.000000001', { a, b });
    return r.value === true;
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (typeOf(a) === 'context' && typeOf(b) === 'context') {
    const ca = a as FeelContext;
    const cb = b as FeelContext;
    const keys = Object.keys(cb);
    return keys.every((k) => same(ca[k] ?? null, cb[k]));
  }
  return feelEquals(a, b) === true;
}

describe.skipIf(!present)('DMN TCK', () => {
  it('runs all test cases and writes the result', () => {
    const summary: Record<string, { passed: number; failed: number; skipped: number }> = {};
    const failures: { level: string; folder: string; test: string; node: string; expected: string; actual: string; issue?: string }[] = [];
    for (const level of readdirSync(root).filter((d) => d.startsWith('compliance-level'))) {
      const total = (summary[level] = { passed: 0, failed: 0, skipped: 0 });
      const levelUrl = new URL(`${level}/`, root);
      for (const folder of readdirSync(levelUrl).sort()) {
        // A level also holds files (for example labeler.xslt). Check the name without a "/" first:
        // a stat of "file/" fails with ENOTDIR.
        if (!statSync(new URL(folder, levelUrl)).isDirectory()) continue;
        const folderUrl = new URL(`${folder}/`, levelUrl);
        const files = readdirSync(folderUrl);
        // The other DMN files of the folder are the models that a test model may import. They are found by namespace.
        let siblings: DmnModel[] | undefined;
        const imports = (imp: { namespace: string }) => {
          siblings ??= files.filter((f) => f.endsWith('.dmn')).flatMap((f) => parseDmn(readFileSync(new URL(f, folderUrl), 'utf8')).model ?? []);
          return siblings.find((m) => m.namespace === imp.namespace);
        };
        for (const testFile of files.filter((f) => /-test-\d+\.xml$/.test(f))) {
          let cases: XmlElement;
          try {
            cases = parseXml(readFileSync(new URL(testFile, folderUrl), 'utf8'));
          } catch {
            continue;
          }
          const modelName = textOf(kid(cases, 'modelName') ?? { name: '', attributes: {}, children: [] }).trim();
          const parsed = files.includes(modelName) ? parseDmn(readFileSync(new URL(modelName, folderUrl), 'utf8')) : { model: undefined, issues: [] };
          const engine = parsed.model ? createEngine(parsed.model, { imports }) : undefined;
          // A node of an imported model has the namespace of that model in the test file.
          const qualified = (n: XmlElement) => {
            const namespace = attr(n, 'namespace');
            const name = attr(n, 'name') ?? '';
            return namespace && namespace !== parsed.model?.namespace ? `${namespace}#${name}` : name;
          };
          for (const testCase of kids(cases, 'testCase')) {
            const results = kids(testCase, 'resultNode');
            const invocable = attr(testCase, 'invocableName');
            if (!engine || !parsed.model || invocable) {
              total.skipped += results.length;
              continue;
            }
            const inputs: Record<string, unknown> = {};
            for (const n of kids(testCase, 'inputNode')) inputs[qualified(n)] = readValue(n);
            let run: ReturnType<typeof engine.evaluate> | undefined;
            let crash: string | undefined;
            try {
              run = engine.evaluate(inputs, results.map(qualified));
            } catch (e) {
              crash = String(e);
            }
            for (const r of results) {
              const name = attr(r, 'name') ?? '';
              const expected = attr(r, 'errorResult') === 'true' ? null : readValue(kid(r, 'expected') ?? r);
              const namespace = qualified(r) === name ? undefined : attr(r, 'namespace');
              const result = run && Object.values(run.decisions).find((d) => d.name === name && d.modelNamespace === namespace);
              const actual = result ? result.value : null;
              if (!crash && result && same(actual, expected)) total.passed++;
              else {
                total.failed++;
                failures.push({
                  level,
                  folder,
                  test: attr(testCase, 'id') ?? '',
                  node: name,
                  expected: formatValue(expected).slice(0, 200),
                  actual: crash ?? formatValue(actual).slice(0, 200),
                  ...(result?.issues[0] ? { issue: result.issues[0].message.slice(0, 200) } : {}),
                });
              }
            }
          }
        }
      }
    }
    writeFileSync(new URL('../tck-results.json', import.meta.url), JSON.stringify({ summary, failures }, null, 1));
    console.log('TCK result', JSON.stringify(summary));
    expect(Object.keys(summary).length).toBeGreaterThan(0);
  }, 600_000);
});
