/**
 * serializeDmnInPlace: a change of the model is a small change of the file.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDmn, serializeDmn, serializeDmnInPlace } from '../src';
import type { Decision, DecisionTable, DmnModel, LiteralExpression } from '../src';

const samples = new URL('../../workbench/samples/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, samples), 'utf8');
const open = (text: string) => parseDmn(text).model!;
const tableOf = (m: DmnModel, name: string) => (m.drgElements.find((e) => e.name === name) as Decision).expression as DecisionTable;

/** The lines that are only in one of the two texts. */
function changed(before: string, after: string): { gone: string[]; added: string[] } {
  const a = before.split('\n');
  const b = after.split('\n');
  const count = (lines: string[]) => lines.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map<string, number>());
  const only = (x: string[], y: string[]) => {
    const have = count(y);
    return x.filter((l) => { const n = have.get(l) ?? 0; if (n) have.set(l, n - 1); return !n; });
  };
  return { gone: only(a, b), added: only(b, a) };
}
const sorted = (c: { gone: string[]; added: string[] }) => ({ gone: [...c.gone].sort(), added: [...c.added].sort() });

const FILE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- A price table. This comment is at the top of the file. -->
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/"
             id="m" name="Prices"
             namespace="https://example.org/prices">

    <inputData id="i_amount" name="Amount">
        <variable name="Amount" typeRef="number"/>
    </inputData>

    <!-- The discount depends on the amount. -->
    <decision id="d_discount" name="Discount">
        <variable name="Discount" typeRef="number" />
        <informationRequirement>
            <requiredInput href="#i_amount"/>
        </informationRequirement>
        <decisionTable id="t" hitPolicy="UNIQUE">
            <input id="in1" label="Amount">
                <inputExpression typeRef="number"><text>Amount</text></inputExpression>
            </input>
            <output id="out1" name="Discount" typeRef="number"/>
            <rule id="r1">
                <inputEntry id="r1i"><text>&lt; 100</text></inputEntry>
                <outputEntry id="r1o"><text>0</text></outputEntry>
            </rule>
            <!-- large orders -->
            <rule id="r2">
                <inputEntry id="r2i">
                    <text>&gt;= 100</text>
                </inputEntry>
                <outputEntry id="r2o"><text>0.1</text></outputEntry>
            </rule>
        </decisionTable>
    </decision>

    <decision id="d_note" name="Note">
        <variable name="Note" typeRef="string"/>
        <literalExpression><text><![CDATA[if Discount > 0 then "discount" else "full price"]]></text></literalExpression>
    </decision>
</definitions>
`;

describe('a save into the text of the file', () => {
  it('gives the file back, character for character, when nothing changed', () => {
    expect(serializeDmnInPlace(open(FILE), FILE)).toBe(FILE);
    for (const name of readdirSync(samples).filter((n) => n.endsWith('.dmn'))) expect(serializeDmnInPlace(open(read(name)), read(name)), name).toBe(read(name));
  });

  it('changes one line for one cell', () => {
    const m = open(FILE);
    tableOf(m, 'Discount').rules[0].outputEntries[0].text = '0.02';
    const out = serializeDmnInPlace(m, FILE);
    expect(changed(FILE, out)).toEqual({ gone: ['                <outputEntry id="r1o"><text>0</text></outputEntry>'], added: ['                <outputEntry id="r1o"><text>0.02</text></outputEntry>'] });
    // the normal writer would have changed almost every line
    expect(changed(FILE, serializeDmn(m)).gone.length).toBeGreaterThan(20);
  });

  it('keeps a text that is on lines of its own, and CDATA', () => {
    const m = open(FILE);
    tableOf(m, 'Discount').rules[1].inputEntries[0].text = '>= 250';
    ((m.drgElements[2] as Decision).expression as LiteralExpression).text = 'if Discount > 0 then "with discount" else "full price"';
    const out = serializeDmnInPlace(m, FILE);
    expect(changed(FILE, out)).toEqual({
      gone: ['                    <text>&gt;= 100</text>', '        <literalExpression><text><![CDATA[if Discount > 0 then "discount" else "full price"]]></text></literalExpression>'],
      added: ['                    <text>&gt;= 250</text>', '        <literalExpression><text><![CDATA[if Discount > 0 then "with discount" else "full price"]]></text></literalExpression>'],
    });
  });

  it('changes an attribute in its place, adds one, and takes one away', () => {
    const m = open(FILE);
    const table = tableOf(m, 'Discount');
    table.hitPolicy = 'FIRST';
    table.inputs[0].label = undefined;
    table.outputs[0].label = 'The "discount" <rate>';
    m.name = 'Price list';
    const out = serializeDmnInPlace(m, FILE);
    expect(changed(FILE, out)).toEqual({
      gone: ['             id="m" name="Prices"', '        <decisionTable id="t" hitPolicy="UNIQUE">', '            <input id="in1" label="Amount">', '            <output id="out1" name="Discount" typeRef="number"/>'],
      added: ['             id="m" name="Price list"', '        <decisionTable id="t" hitPolicy="FIRST">', '            <input id="in1">', '            <output id="out1" name="Discount" typeRef="number" label="The &quot;discount&quot; &lt;rate&gt;"/>'],
    });
    expect(open(out).name).toBe('Price list');
  });

  it('adds a rule with the indent of the file, and the other rules stay', () => {
    const m = open(FILE);
    tableOf(m, 'Discount').rules.splice(1, 0, { id: 'r_new', inputEntries: [{ id: 'r_new_i', text: '[100..500)' }], outputEntries: [{ id: 'r_new_o', text: '0.05' }], annotationEntries: [] });
    const out = serializeDmnInPlace(m, FILE);
    expect(sorted(changed(FILE, out))).toEqual(sorted({
      gone: [],
      added: ['            <rule id="r_new">', '                <inputEntry id="r_new_i">', '                    <text>[100..500)</text>', '                </inputEntry>', '                <outputEntry id="r_new_o">', '                    <text>0.05</text>', '                </outputEntry>', '            </rule>'],
    }));
    expect(out).toContain('            <rule id="r_new">\n                <inputEntry id="r_new_i">\n                    <text>[100..500)</text>\n                </inputEntry>\n                <outputEntry');
    expect(out.indexOf('r_new')).toBeGreaterThan(out.indexOf('"r1"'));
    expect(out.indexOf('r_new')).toBeLessThan(out.indexOf('<!-- large orders -->'));
    expect(tableOf(open(out), 'Discount').rules.map((r) => r.id)).toEqual(['r1', 'r_new', 'r2']);
  });

  it('takes a rule away, and moves a rule', () => {
    const m = open(FILE);
    tableOf(m, 'Discount').rules.shift();
    const out = serializeDmnInPlace(m, FILE);
    expect(changed(FILE, out)).toEqual({ gone: ['            <rule id="r1">', '                <inputEntry id="r1i"><text>&lt; 100</text></inputEntry>', '                <outputEntry id="r1o"><text>0</text></outputEntry>', '            </rule>'], added: [] });
    expect(out).toContain('<!-- large orders -->');
    const moved = open(FILE);
    tableOf(moved, 'Discount').rules.reverse();
    expect(tableOf(open(serializeDmnInPlace(moved, FILE)), 'Discount').rules.map((r) => r.id)).toEqual(['r2', 'r1']);
  });

  it('adds a decision and takes one away; the comments stay', () => {
    const m = open(FILE);
    m.drgElements.push({ kind: 'decision', id: 'd_new', name: 'New', variable: { name: 'New', typeRef: 'number' }, informationRequirements: [{ requiredDecision: 'd_discount' }], knowledgeRequirements: [], authorityRequirements: [], expression: { kind: 'literal', text: 'Discount * 2' } });
    m.drgElements.splice(2, 1);
    const out = serializeDmnInPlace(m, FILE);
    expect(out).toContain('<!-- A price table. This comment is at the top of the file. -->');
    expect(out).toContain('<!-- The discount depends on the amount. -->');
    expect(out).toContain('\n    <decision id="d_new" name="New">\n        <variable name="New" typeRef="number"/>');
    expect(open(out).drgElements.map((e) => e.id)).toEqual(['i_amount', 'd_discount', 'd_new']);
    expect(changed(FILE, out).gone.every((line) => /d_note|Note|literalExpression|^ {4}<\/decision>$|^$/.test(line))).toBe(true);
  });

  it('does not write a diagram, or ids that were made in memory, when the user did not touch the diagram', () => {
    const m = open(FILE);
    // what a program does when it opens the file: it gives each requirement an id, and it makes a layout
    (m.drgElements[1] as Decision).informationRequirements[0].id = 'req_made_here';
    m.diagrams = [{ id: 'dia', shapes: [{ id: 's1', dmnElementRef: 'i_amount', bounds: { x: 0, y: 0, width: 100, height: 50 } }], edges: [{ id: 'e1', dmnElementRef: 'req_made_here', waypoints: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }] }];
    expect(serializeDmnInPlace(m, FILE, { keepDiagram: true })).toBe(FILE);
    tableOf(m, 'Discount').rules[0].outputEntries[0].text = '0.02';
    const out = serializeDmnInPlace(m, FILE, { keepDiagram: true });
    expect(changed(FILE, out).added).toEqual(['                <outputEntry id="r1o"><text>0.02</text></outputEntry>']);
    // the user moved a shape: now the diagram is written, with the id that it points to
    const withDiagram = serializeDmnInPlace(m, FILE);
    expect(withDiagram).toContain('<informationRequirement id="req_made_here">');
    expect(withDiagram).toContain('xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"');
    expect(withDiagram).toContain('    <dmndi:DMNDI>\n        <dmndi:DMNDiagram id="dia">');
    expect(withDiagram).toContain('<!-- large orders -->');
    expect(open(withDiagram).diagrams[0].edges[0].dmnElementRef).toBe('req_made_here');
    // and a later save changes the diagram in its place
    const later = open(withDiagram);
    later.diagrams[0].shapes[0].bounds.x = 40;
    expect(changed(withDiagram, serializeDmnInPlace(later, withDiagram))).toEqual({ gone: ['                <dc:Bounds x="0" y="0" width="100" height="50"/>'], added: ['                <dc:Bounds x="40" y="0" width="100" height="50"/>'] });
  });

  it('keeps the line ends of a file from Windows', () => {
    const windows = FILE.replace(/\n/g, '\r\n');
    const m = open(windows);
    tableOf(m, 'Discount').rules[0].outputEntries[0].text = '0.02';
    const out = serializeDmnInPlace(m, windows);
    expect(out).toBe(windows.replace('<text>0</text>', '<text>0.02</text>'));
  });

  it('reads back as the model that was saved, for many changes at once', () => {
    for (const name of readdirSync(samples).filter((n) => n.endsWith('.dmn'))) {
      const m = open(read(name));
      m.name += ' (changed)';
      for (const e of m.drgElements) {
        e.description = 'About ' + e.name;
        if (e.kind === 'decision' && e.expression?.kind === 'decisionTable') {
          const t = e.expression;
          t.rules = [...t.rules.slice(1), structuredClone(t.rules[0])].map((r, i) => ({ ...r, id: `moved_${i}` }));
          if (t.rules[0]?.inputEntries[0]) t.rules[0].inputEntries[0].text = '-';
        }
      }
      m.itemDefinitions.push({ id: 't_new', name: 'tNew', typeRef: 'string', components: [], allowedValues: { text: '"a", "b"' } } as never);
      const out = serializeDmnInPlace(m, read(name));
      expect(serializeDmn(open(out)), name).toBe(serializeDmn(m));
      // and it is the file with changes, not a new file: most of its lines are lines of the file
      const kept = out.split('\n').length - changed(read(name), out).added.length;
      expect(kept / read(name).split('\n').length, name).toBeGreaterThan(0.5);
    }
  });

  it('writes the whole file new when the file is older than DMN 1.6, or is not XML', () => {
    const old = readFileSync(new URL('./fixtures/dish-1.1.dmn', import.meta.url), 'utf8');
    const m = open(old);
    expect(serializeDmnInPlace(m, old)).toBe(serializeDmn(m));
    expect(serializeDmnInPlace(open(FILE), 'not a file')).toBe(serializeDmn(open(FILE)));
  });

  it('saves one changed cell of a table with 10,000 rules fast, as one line', () => {
    const m = open(FILE);
    const table = m.drgElements.map((e) => (e as Decision).expression).find((x) => x?.kind === 'decisionTable') as DecisionTable;
    const first = table.rules[0];
    table.rules = Array.from({ length: 10000 }, (_, i) => ({ ...structuredClone(first), id: `big_${i}` }));
    const big = serializeDmn(m);
    const again = open(big);
    const t = again.drgElements.map((e) => (e as Decision).expression).find((x) => x?.kind === 'decisionTable') as DecisionTable;
    t.rules[5000].outputEntries[0].text = '"changed"';
    t.rules.splice(7000, 1);
    const start = Date.now();
    const out = serializeDmnInPlace(again, big);
    expect(Date.now() - start).toBeLessThan(2500);
    expect(serializeDmn(open(out))).toBe(serializeDmn(again));
    expect(changed(big, out).added.length).toBe(1);
  });

  it('keeps the diagram of the file also when the whole file is written new', () => {
    const old = readFileSync(new URL('./fixtures/dish-1.1.dmn', import.meta.url), 'utf8');
    const m = open(old);
    expect(m.diagrams).toEqual([]);
    // a layout that the app made by itself, in memory only
    const first = m.drgElements[0];
    m.diagrams = [{ id: 'made', shapes: [{ id: 's1', dmnElementRef: first.id, bounds: { x: 0, y: 0, width: 100, height: 50 } }], edges: [] }];
    expect(serializeDmn(m)).toContain('<dmndi:DMNDI');
    const out = serializeDmnInPlace(m, old, { keepDiagram: true });
    expect(out).not.toContain('<dmndi:DMNDI');
    expect(out).toBe(serializeDmn(open(old)));
    // without the option the diagram is written
    expect(serializeDmnInPlace(m, old)).toContain('<dmndi:DMNDI');
  });
});
