import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import * as e from '@dmn-workbench/engine';
import { parse } from 'yaml';
const read = (n: string) => readFileSync(new URL('../samples/' + n, import.meta.url), 'utf8');
test('probe', () => {
  const { model } = e.parseDmn(read('quote-with-rates.dmn'));
  const { imports, issues } = e.resolveImports(model!, uri => read(uri!));
  console.log(issues, e.validateModel(model!, { imports }));
  const eng = e.createEngine(model!, { imports });
  console.log(eng.inputsOf().map(i => [i.id, i.name, i.variable.typeRef, (i as any).importName]));
  console.log(eng.inputsOf('d_band').map(i => i.name));
  const t = parse(read('quote-with-rates.tests.yaml'));
  for (const c of t.cases) { const r = eng.evaluate(c.inputs); console.log(r.values, Object.keys(r.decisions), r.issues.map(i => i.message), r.invocations.map(i => [i.elementId, i.callerId])); }
  console.log(e.modelNames(model!, { imports }));
  console.log(e.validateModel(model!, {}).map(i => [i.code, i.elementId, i.message]));
  const s = e.serializeDmn({ ...model!, namespaces: { rates: 'https://example.org/dmn/rates' }, diagrams: [{ id: 'd', name: 'x', shapes: [{ id: 's', dmnElementRef: 'rates:in_customer', bounds: { x: 1, y: 2, width: 3, height: 4 } }], edges: [] }] } as any);
  const back = e.parseDmn(s).model!;
  console.log(back.namespaces, back.diagrams[0].shapes, s.split('\n').slice(0, 4));
});
