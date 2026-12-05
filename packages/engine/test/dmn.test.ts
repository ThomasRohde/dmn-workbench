import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEngine, createModel, DMN16, parseDmn, serializeDmn } from '../src';
import type { Decision, DecisionTable, DmnModel } from '../src';
import { parseXml, writeXml } from '../src/xml';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

function read(name: string): DmnModel {
  const r = parseDmn(fixture(name));
  expect(r.issues).toEqual([]);
  return r.model!;
}

describe('XML', () => {
  it('reads elements, attributes, entities, CDATA and comments', () => {
    const root = parseXml('<?xml version="1.0"?>\n<!-- top --><a x="1 &lt; 2" y=\'&#65;&quot;\'><b/>text &amp; more<![CDATA[<raw>]]><!-- c --><ns:c d="e"></ns:c></a>');
    expect(root.name).toBe('a');
    expect(root.attributes).toEqual({ x: '1 < 2', y: 'A"' });
    expect(root.children).toHaveLength(5);
    expect(writeXml(root, { declaration: false }).trim()).toBe('<a x="1 &lt; 2" y="A&quot;"><b/>text &amp; more<![CDATA[<raw>]]><!-- c --><ns:c d="e"/></a>');
  });

  it('gives Windows line ends (CR LF) as one line feed, as the XML standard says', () => {
    const root = parseXml('<a>\r\n  <text>one\r\ntwo\rthree</text>\r\n</a>');
    const text = root.children.find((c) => 'name' in c && c.name === 'text') as any;
    expect(text.children[0].text).toBe('one\ntwo\nthree');
    const model = parseDmn(fixture('loan-pre-approval.dmn').replace(/\r?\n/g, '\r\n')).model!;
    expect(JSON.stringify(model)).not.toContain('\\r');
  });

  it('says where the XML is broken', () => {
    expect(() => parseXml('<a>\n  <b>\n</a>')).toThrow('The closing tag </a> does not match <b> (line 3, column 4)');
    expect(() => parseXml('<a x=1/>')).toThrow('must be in quotes');
    expect(() => parseXml('<a>')).toThrow('The element <a> is not closed');
    expect(() => parseXml('hello')).toThrow('does not start with an XML element');
  });
});

describe('reading DMN', () => {
  it('reads a DMN 1.3 file with prefixes', () => {
    const m = read('loan-pre-approval.dmn');
    expect(m.sourceVersion).toBe('1.3');
    expect(m.name).toBe('Loan pre-approval');
    expect(m.description).toBe('Decides if a loan can be approved at once.');
    expect(m.exporter).toBe('Some Tool');
    expect(m.namespaces).toEqual({ vendor: 'https://example.org/vendor' });
    expect(m.otherAttributes).toEqual({ 'vendor:theme': 'blue' });
    expect(m.itemDefinitions.map((t) => t.name)).toEqual(['tApplicant', 'tLoan', 'tRisk']);
    expect(m.itemDefinitions[0].components[0]).toMatchObject({ name: 'age', typeRef: 'number', allowedValues: { text: '>= 18' } });
    expect(m.drgElements.map((e) => `${e.kind}:${e.name}`)).toEqual([
      'inputData:Loan request',
      'inputData:Applicant',
      'bkm:Monthly instalment',
      'decision:Affordability',
      'decision:Credit risk category',
      'decision:Pre-approval',
    ]);
    const risk = m.drgElements[4] as Decision;
    expect(risk.informationRequirements).toEqual([{ id: 'ir_3', requiredInput: 'in_applicant' }]);
    const table = risk.expression as DecisionTable;
    expect(table.kind).toBe('decisionTable');
    expect(table.hitPolicy).toBe('UNIQUE');
    expect(table.inputs.map((i) => i.expression.text)).toEqual(['Applicant.credit score', 'Applicant.age']);
    expect(table.rules).toHaveLength(4);
    expect(table.rules[2]).toMatchObject({
      id: 'r3',
      inputEntries: [{ text: '[620..720)' }, { text: '< 25' }],
      outputEntries: [{ text: '"High"' }],
      annotationEntries: ['Policy 4.2'],
    });
    const pre = m.drgElements[5] as Decision;
    expect(pre.question).toBe('Can the loan be approved at once?');
    expect(pre.expression).toMatchObject({ kind: 'literal', text: 'if Affordability and Credit risk category != "High" then "Approved" else "Referred"' });
    expect(m.artifacts.map((a) => a.kind)).toEqual(['textAnnotation', 'association']);
    expect(m.diagrams[0].shapes).toHaveLength(6);
    expect(m.diagrams[0].shapes[5]).toMatchObject({ dmnElementRef: 'in_applicant', bounds: { x: 380, y: 400.5, width: 150, height: 40 } });
    expect(m.diagrams[0].edges[0].waypoints).toEqual([{ x: 165, y: 150 }, { x: 420, y: 78 }]);
  });

  it('reads a DMN 1.1 file and removes the old type prefixes', () => {
    const m = read('dish-1.1.dmn');
    expect(m.sourceVersion).toBe('1.1');
    expect(m.itemDefinitions[0].typeRef).toBe('string');
    expect(m.drgElements[0]).toMatchObject({ kind: 'inputData', variable: { typeRef: 'tSeason' } });
    expect(m.drgElements[1]).toMatchObject({ kind: 'inputData', variable: { typeRef: 'number' } });
    const result = createEngine(m).evaluate({ Season: 'Winter', 'Guest count': 12 });
    expect(result.issues).toEqual([]);
    expect(result.values.Dish).toBe('Stew');
    expect(createEngine(m).evaluate({ Season: 'Summer', 'Guest count': 2 }).values.Dish).toBe('Salad');
  });

  it('gives clear errors for files that are not DMN', () => {
    expect(parseDmn('<a><b></a>').issues[0]).toMatchObject({ severity: 'error', code: 'XML_SYNTAX' });
    expect(parseDmn('<a><b></a>').issues[0].message).toContain('line 1');
    const notDmn = parseDmn('<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"/>');
    expect(notDmn.model).toBeUndefined();
    expect(notDmn.issues[0].message).toBe('This is not a DMN file. The root element must be <definitions> in a DMN namespace, but it is <bpmn:definitions>.');
    const future = parseDmn('<definitions xmlns="https://www.omg.org/spec/DMN/20990101/MODEL/" id="x" name="X" namespace="n"/>');
    expect(future.model).toBeDefined();
    expect(future.issues[0]).toMatchObject({ severity: 'warning', code: 'DMN_VERSION' });
  });
});

describe('writing DMN 1.6', () => {
  it('writes the 1.6 namespaces and keeps everything else', () => {
    const m = read('loan-pre-approval.dmn');
    const xml = serializeDmn(m);
    expect(xml).toContain(`<definitions xmlns="${DMN16.model}"`);
    expect(xml).toContain(`xmlns:dmndi="${DMN16.dmndi}"`);
    expect(xml).not.toContain('20191111');
    expect(xml).not.toContain('<dmn:');
    // vendor content survives
    expect(xml).toContain('xmlns:vendor="https://example.org/vendor"');
    expect(xml).toContain('vendor:theme="blue"');
    expect(xml).toContain('<vendor:note colour="green">Checked by Ann</vendor:note>');
    // diagram survives, with unknown children
    expect(xml).toContain('<dc:Bounds x="380" y="400.5" width="150" height="40"/>');
    expect(xml).toContain('<dmndi:DMNLabel/>');
    expect(xml).toContain('<di:waypoint x="420" y="78"/>');
    // FEEL text is escaped
    expect(xml).toContain('<text>&gt;= 720</text>');
  });

  it('reads back exactly the same model', () => {
    for (const name of ['loan-pre-approval.dmn', 'dish-1.1.dmn']) {
      const first = read(name);
      const second = parseDmn(serializeDmn(first));
      expect(second.issues).toEqual([]);
      expect(second.model!.sourceVersion).toBe('1.6');
      expect({ ...second.model!, sourceVersion: first.sourceVersion }).toEqual(first);
      // and the text is stable
      expect(serializeDmn(second.model!)).toBe(serializeDmn(first));
    }
  });

  it('keeps boxed expressions that it cannot evaluate yet', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/" id="m" name="M" namespace="n">
      <decision id="d" name="D"><variable name="D"/>
        <conditional id="c1"><if><literalExpression><text>true</text></literalExpression></if><then><literalExpression><text>1</text></literalExpression></then><else><literalExpression><text>2</text></literalExpression></else></conditional>
      </decision>
      <decisionService id="ds" name="Service"><variable name="Service"/><outputDecision href="#d"/></decisionService>
      <elementCollection id="ec" name="Group"><drgElement href="#d"/></elementCollection>
    </definitions>`;
    const m = parseDmn(xml).model!;
    expect(m.sourceVersion).toBe('1.5');
    // since version 1.1 a conditional of the standard shape is a part of the model (see boxed.test.ts)
    expect((m.drgElements[0] as Decision).expression).toMatchObject({ kind: 'conditional', id: 'c1' });
    expect(createEngine(m).evaluate({}).values.D).toBe(1);
    const out = serializeDmn(m);
    expect(out).toContain('<conditional id="c1">');
    expect(out).toContain('<then>');
    expect(out).toContain('<outputDecision href="#d"/>');
    expect(out).toContain('<elementCollection id="ec" name="Group">');
    expect(parseDmn(out).model!.drgElements).toEqual(m.drgElements);
  });

  it('keeps vendor data on an expression', () => {
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" xmlns:v="https://example.org/v" id="m" name="M" namespace="n">
      <decision id="d" name="D"><variable name="D"/>
        <literalExpression id="e" v:colour="red"><extensionElements><v:setting value="keep me"/></extensionElements><text>1</text></literalExpression>
      </decision>
    </definitions>`;
    const m = parseDmn(xml).model!;
    const out = serializeDmn(m);
    expect(out).toContain('<v:setting value="keep me"/>');
    expect(out).toContain('v:colour="red"');
    expect(parseDmn(out).model!.drgElements).toEqual(m.drgElements);
    expect(createEngine(m).evaluate({}).values.D).toBe(1);
  });

  it('makes a new empty model', () => {
    const m = createModel('My model');
    const again = parseDmn(serializeDmn(m));
    expect(again.issues).toEqual([]);
    expect(again.model).toMatchObject({ name: 'My model', sourceVersion: '1.6', namespace: 'https://example.org/dmn/my-model' });
  });
});
