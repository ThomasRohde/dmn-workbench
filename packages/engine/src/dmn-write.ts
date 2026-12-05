/**
 * Writes the typed model as DMN 1.6 XML.
 */
import type {
  AuthorityRequirement,
  BoxedPart,
  DmnElementBase,
  DmnModel,
  DrgElement,
  Expression,
  ExpressionBase,
  FunctionDefinition,
  InformationItem,
  ItemDefinition,
  KnowledgeRequirement,
  LiteralExpression,
  UnaryTestsText,
  Artifact,
  Diagram,
} from './model';
import { XmlElement, XmlNode, el, textEl, writeXml } from './xml';

export const DMN16 = {
  model: 'https://www.omg.org/spec/DMN/20240513/MODEL/',
  dmndi: 'https://www.omg.org/spec/DMN/20230324/DMNDI/',
  dc: 'http://www.omg.org/spec/DMN/20180521/DC/',
  di: 'http://www.omg.org/spec/DMN/20180521/DI/',
};

const href = (id: string) => (id.includes('#') ? id : `#${id}`);
const num = (n: number) => String(Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);

function baseAttrs(b: DmnElementBase, more: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return { id: b.id, name: b.name, label: b.label, ...more, ...(b.otherAttributes ?? {}) };
}

function baseKids(b: { description?: string; extensionElements?: XmlElement }): (XmlNode | undefined)[] {
  return [b.description !== undefined ? textEl('description', b.description) : undefined, b.extensionElements];
}

function infoItem(name: string, v: InformationItem): XmlElement {
  return el('variable' === name ? 'variable' : name, { id: v.id, name: v.name, typeRef: v.typeRef }, [
    v.description !== undefined ? textEl('description', v.description) : undefined,
  ]);
}

function unary(name: string, u: UnaryTestsText | undefined): XmlElement | undefined {
  return u ? el(name, { id: u.id }, [textEl('text', u.text)]) : undefined;
}

function exprAttrs(x: ExpressionBase, more: Record<string, string | undefined> = {}) {
  return { id: x.id, label: x.label, typeRef: x.typeRef, ...more, ...(x.otherAttributes ?? {}) };
}

function literal(name: string, x: LiteralExpression): XmlElement {
  return el(name, exprAttrs(x, { expressionLanguage: x.expressionLanguage }), [...baseKids(x), textEl('text', x.text)]);
}

function functionDefinition(name: string, f: FunctionDefinition): XmlElement {
  return el(name, exprAttrs(f, { kind: f.functionKind }), [
    ...baseKids(f),
    ...f.parameters.map((p) => infoItem('formalParameter', p)),
    f.body ? expression(f.body) : undefined,
  ]);
}

/** One expression as an XML element, as `serializeDmn` writes it inside its element. */
export function expressionElement(x: Expression): XmlElement {
  return expression(x);
}

function expression(x: Expression): XmlElement {
  switch (x.kind) {
    case 'literal':
      return literal('literalExpression', x);
    case 'function':
      return functionDefinition('functionDefinition', x);
    case 'decisionTable':
      return el(
        'decisionTable',
        exprAttrs(x, {
          hitPolicy: x.hitPolicy,
          aggregation: x.hitPolicy === 'COLLECT' ? x.aggregation : undefined,
          preferredOrientation: x.preferredOrientation,
          outputLabel: x.outputLabel,
        }),
        [
          ...baseKids(x),
          ...x.inputs.map((i) =>
            el('input', { id: i.id, label: i.label }, [literal('inputExpression', i.expression), unary('inputValues', i.inputValues)]),
          ),
          ...x.outputs.map((o) =>
            el('output', { id: o.id, name: o.name, label: o.label, typeRef: o.typeRef }, [
              unary('outputValues', o.outputValues),
              o.defaultOutputEntry ? literal('defaultOutputEntry', o.defaultOutputEntry) : undefined,
            ]),
          ),
          ...x.annotations.map((a) => el('annotation', { name: a.name })),
          ...x.rules.map((r) =>
            el('rule', { id: r.id }, [
              r.description !== undefined ? textEl('description', r.description) : undefined,
              ...r.inputEntries.map((c) =>
                el('inputEntry', { id: c.id }, [c.description !== undefined ? textEl('description', c.description) : undefined, textEl('text', c.text)]),
              ),
              ...r.outputEntries.map((c) =>
                el('outputEntry', { id: c.id }, [c.description !== undefined ? textEl('description', c.description) : undefined, textEl('text', c.text)]),
              ),
              ...r.annotationEntries.map((t) => el('annotationEntry', {}, [textEl('text', t)])),
            ]),
          ),
        ],
      );
    case 'context':
      return el('context', exprAttrs(x), [
        ...baseKids(x),
        ...x.entries.map((e) =>
          el('contextEntry', { id: e.id }, [e.variable ? infoItem('variable', e.variable) : undefined, e.expression ? expression(e.expression) : undefined]),
        ),
      ]);
    case 'invocation':
      return el('invocation', exprAttrs(x), [
        ...baseKids(x),
        x.callee ? expression(x.callee) : undefined,
        ...x.bindings.map((b) => el('binding', {}, [infoItem('parameter', b.parameter), b.expression ? expression(b.expression) : undefined])),
      ]);
    case 'list':
      return el('list', exprAttrs(x), [...baseKids(x), ...x.items.map(expression)]);
    case 'relation':
      return el('relation', exprAttrs(x), [
        ...baseKids(x),
        ...x.columns.map((c) => infoItem('column', c)),
        ...x.rows.map((r) => el('row', { id: r.id }, r.cells.map(expression))),
      ]);
    case 'conditional':
      return el('conditional', exprAttrs(x), [...baseKids(x), boxedPart('if', x.if), boxedPart('then', x.then), boxedPart('else', x.else)]);
    case 'filter':
      return el('filter', exprAttrs(x), [...baseKids(x), boxedPart('in', x.in), boxedPart('match', x.match)]);
    case 'for':
    case 'some':
    case 'every':
      return el(x.kind, exprAttrs(x, { iteratorVariable: x.variable || undefined }), [
        ...baseKids(x),
        boxedPart('in', x.in),
        boxedPart(x.kind === 'for' ? 'return' : 'satisfies', x.body),
      ]);
    case 'unsupported':
      return x.xml;
  }
}

function boxedPart(name: string, p: BoxedPart): XmlElement {
  return el(name, { id: p.id, typeRef: p.typeRef }, [p.expression ? expression(p.expression) : undefined]);
}

function knowledge(list: KnowledgeRequirement[]): XmlElement[] {
  return list.map((k) => el('knowledgeRequirement', { id: k.id }, [el('requiredKnowledge', { href: href(k.requiredKnowledge) })]));
}

function authority(list: AuthorityRequirement[]): XmlElement[] {
  return list.map((a) =>
    el('authorityRequirement', { id: a.id }, [
      a.requiredDecision !== undefined ? el('requiredDecision', { href: href(a.requiredDecision) }) : undefined,
      a.requiredInput !== undefined ? el('requiredInput', { href: href(a.requiredInput) }) : undefined,
      a.requiredAuthority !== undefined ? el('requiredAuthority', { href: href(a.requiredAuthority) }) : undefined,
    ]),
  );
}

function itemDefinition(name: string, t: ItemDefinition): XmlElement {
  return el(name, baseAttrs(t, { isCollection: t.isCollection ? 'true' : undefined }), [
    ...baseKids(t),
    t.typeRef !== undefined ? textEl('typeRef', t.typeRef) : undefined,
    unary('allowedValues', t.allowedValues),
    unary('typeConstraint', t.typeConstraint),
    ...t.components.map((c) => itemDefinition('itemComponent', c)),
    t.functionItem,
    ...(t.extra ?? []),
  ]);
}

function drgElement(d: DrgElement): XmlElement {
  switch (d.kind) {
    case 'inputData':
      return el('inputData', baseAttrs(d), [...baseKids(d), infoItem('variable', d.variable), ...(d.extra ?? [])]);
    case 'decision':
      return el('decision', baseAttrs(d), [
        ...baseKids(d),
        d.question !== undefined ? textEl('question', d.question) : undefined,
        d.allowedAnswers !== undefined ? textEl('allowedAnswers', d.allowedAnswers) : undefined,
        infoItem('variable', d.variable),
        ...d.informationRequirements.map((r) =>
          el('informationRequirement', { id: r.id }, [
            r.requiredDecision !== undefined ? el('requiredDecision', { href: href(r.requiredDecision) }) : undefined,
            r.requiredInput !== undefined ? el('requiredInput', { href: href(r.requiredInput) }) : undefined,
          ]),
        ),
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...(d.extra ?? []),
        d.expression ? expression(d.expression) : undefined,
      ]);
    case 'bkm':
      return el('businessKnowledgeModel', baseAttrs(d), [
        ...baseKids(d),
        infoItem('variable', d.variable),
        d.encapsulatedLogic ? functionDefinition('encapsulatedLogic', d.encapsulatedLogic) : undefined,
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...(d.extra ?? []),
      ]);
    case 'decisionService':
      return el('decisionService', baseAttrs(d), [
        ...baseKids(d),
        infoItem('variable', d.variable),
        ...d.outputDecisions.map((r) => el('outputDecision', { href: href(r) })),
        ...d.encapsulatedDecisions.map((r) => el('encapsulatedDecision', { href: href(r) })),
        ...d.inputDecisions.map((r) => el('inputDecision', { href: href(r) })),
        ...d.inputData.map((r) => el('inputData', { href: href(r) })),
        ...(d.extra ?? []),
      ]);
    case 'knowledgeSource':
      return el('knowledgeSource', baseAttrs(d, { locationURI: d.locationURI }), [
        ...baseKids(d),
        ...authority(d.authorityRequirements),
        d.type !== undefined ? textEl('type', d.type) : undefined,
        ...(d.extra ?? []),
      ]);
  }
}

function artifact(a: Artifact): XmlElement {
  switch (a.kind) {
    case 'textAnnotation':
      return el('textAnnotation', baseAttrs(a, { textFormat: a.textFormat }), [...baseKids(a), textEl('text', a.text), ...(a.extra ?? [])]);
    case 'association':
      return el('association', baseAttrs(a, { associationDirection: a.associationDirection }), [
        ...baseKids(a),
        el('sourceRef', { href: href(a.sourceRef) }),
        el('targetRef', { href: href(a.targetRef) }),
        ...(a.extra ?? []),
      ]);
    case 'group':
      return el('group', baseAttrs(a), [...baseKids(a), ...(a.extra ?? [])]);
  }
}

function diagram(d: Diagram): XmlElement {
  return el('dmndi:DMNDiagram', { id: d.id, name: d.name, ...(d.otherAttributes ?? {}) }, [
    d.size ? el('dmndi:Size', { width: num(d.size.width), height: num(d.size.height) }) : undefined,
    ...d.shapes.map((s) =>
      el(
        'dmndi:DMNShape',
        { id: s.id, dmnElementRef: s.dmnElementRef, isCollapsed: s.isCollapsed === undefined ? undefined : String(s.isCollapsed), ...(s.otherAttributes ?? {}) },
        [el('dc:Bounds', { x: num(s.bounds.x), y: num(s.bounds.y), width: num(s.bounds.width), height: num(s.bounds.height) }), ...(s.extra ?? [])],
      ),
    ),
    ...d.edges.map((e) =>
      el(
        'dmndi:DMNEdge',
        { id: e.id, dmnElementRef: e.dmnElementRef, sourceElement: e.sourceElement, targetElement: e.targetElement, ...(e.otherAttributes ?? {}) },
        [...e.waypoints.map((p) => el('di:waypoint', { x: num(p.x), y: num(p.y) })), ...(e.extra ?? [])],
      ),
    ),
    ...(d.extra ?? []),
  ]);
}

/** Builds the XML tree of a model (DMN 1.6). */
export function modelToXml(model: DmnModel): XmlElement {
  const ns: Record<string, string | undefined> = { xmlns: DMN16.model };
  const hasDiagram = model.diagrams.length > 0 || (model.diagramExtra?.length ?? 0) > 0;
  ns['xmlns:dmndi'] = DMN16.dmndi;
  ns['xmlns:dc'] = DMN16.dc;
  ns['xmlns:di'] = DMN16.di;
  for (const prefix of Object.keys(model.namespaces ?? {})) {
    if (prefix === 'dmndi' || prefix === 'dc' || prefix === 'di' || prefix === '') continue;
    ns[`xmlns:${prefix}`] = model.namespaces[prefix];
  }
  return el(
    'definitions',
    {
      ...ns,
      id: model.id,
      name: model.name,
      namespace: model.namespace,
      exporter: model.exporter,
      exporterVersion: model.exporterVersion,
      expressionLanguage: model.expressionLanguage,
      typeLanguage: model.typeLanguage,
      ...(model.otherAttributes ?? {}),
    },
    [
      ...baseKids(model),
      ...model.imports.map((i) =>
        el('import', baseAttrs(i, { namespace: i.namespace, locationURI: i.locationURI, importType: i.importType }), [...baseKids(i), ...(i.extra ?? [])]),
      ),
      ...model.itemDefinitions.map((t) => itemDefinition('itemDefinition', t)),
      ...model.drgElements.map(drgElement),
      ...model.artifacts.map(artifact),
      ...(model.extra ?? []),
      hasDiagram ? el('dmndi:DMNDI', {}, [...model.diagrams.map(diagram), ...(model.diagramExtra ?? [])]) : undefined,
    ],
  );
}

/** Writes a model as DMN 1.6 XML text. Unknown XML and diagram positions are kept. */
export function serializeDmn(model: DmnModel): string {
  return writeXml(modelToXml(model));
}

let counter = 0;
/** Makes a new empty DMN 1.6 model. */
export function createModel(name = 'New model'): DmnModel {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model';
  return {
    id: `definitions_${Date.now().toString(36)}${(counter++).toString(36)}`,
    name,
    namespace: `https://example.org/dmn/${slug}`,
    sourceVersion: '1.6',
    namespaces: {},
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: [],
  };
}
