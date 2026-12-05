/**
 * Reads DMN XML (versions 1.1 to 1.6) into the typed model.
 */
import type {
  Artifact,
  AuthorityRequirement,
  BoxedPart,
  Decision,
  DecisionTable,
  Diagram,
  DiagramEdge,
  DiagramShape,
  DmnElementBase,
  DmnImport,
  DmnModel,
  DmnVersion,
  DrgElement,
  Expression,
  ExpressionBase,
  FunctionDefinition,
  HitPolicy,
  InformationItem,
  Issue,
  ItemDefinition,
  LiteralExpression,
  RuleCell,
  UnaryTestsText,
} from './model';
import type { ParseDmnResult } from './api';
import { XmlElement, XmlError, childElements, isElement, isText, localName, parseXml, prefixOf, textOf } from './xml';

export const DMN_VERSIONS: Record<string, DmnVersion> = {
  '20151101': '1.1',
  '20180521': '1.2',
  '20191111': '1.3',
  '20211108': '1.4',
  '20230324': '1.5',
  '20240513': '1.6',
};

type NsKind = 'model' | 'dmndi' | 'dc' | 'di' | 'feel' | 'other';

export function classifyNamespace(uri: string): NsKind {
  if (/\/spec\/DMN\/\d{8}\/(MODEL\/?|dmn\.xsd)$/.test(uri)) return 'model';
  if (/\/spec\/DMN\/\d{8}\/DMNDI\/?$/.test(uri)) return 'dmndi';
  if (/\/spec\/DMN\/\d{8}\/DC\/?$/.test(uri)) return 'dc';
  if (/\/spec\/DMN\/\d{8}\/DI\/?$/.test(uri)) return 'di';
  if (/\/spec\/DMN\/\d{8}\/FEEL\/?$/.test(uri) || /\/spec\/FEEL\/\d{8}\/?$/.test(uri)) return 'feel';
  return 'other';
}

const EXPRESSION_NAMES = new Set([
  'literalExpression',
  'decisionTable',
  'functionDefinition',
  'context',
  'invocation',
  'list',
  'relation',
  'conditional',
  'for',
  'every',
  'some',
  'filter',
]);

const HIT_POLICIES: HitPolicy[] = ['UNIQUE', 'FIRST', 'PRIORITY', 'ANY', 'COLLECT', 'RULE ORDER', 'OUTPUT ORDER'];

class Reader {
  issues: Issue[] = [];
  /** Resolved namespace kind and prefix scope of every element. */
  kind = new WeakMap<XmlElement, NsKind>();
  scope = new WeakMap<XmlElement, Record<string, string>>();
  namespaces: Record<string, string> = {};
  modelNamespace = '';
  idCounter = 0;

  resolve(root: XmlElement) {
    const visit = (e: XmlElement, parentScope: Record<string, string>) => {
      let scope = parentScope;
      for (const key of Object.keys(e.attributes)) {
        if (key === 'xmlns' || key.startsWith('xmlns:')) {
          if (scope === parentScope) scope = { ...parentScope };
          const prefix = key === 'xmlns' ? '' : key.slice(6);
          const uri = e.attributes[key];
          scope[prefix] = uri;
          if (prefix !== '' && classifyNamespace(uri) === 'other' && !(prefix in this.namespaces)) this.namespaces[prefix] = uri;
        }
      }
      this.scope.set(e, scope);
      const uri = scope[prefixOf(e.name)];
      this.kind.set(e, uri === undefined ? (prefixOf(e.name) === '' ? 'model' : 'other') : classifyNamespace(uri));
      for (const c of e.children) if (isElement(c)) visit(c, scope);
    };
    visit(root, {});
  }

  is(e: XmlElement, kind: NsKind, name: string): boolean {
    return this.kind.get(e) === kind && localName(e.name) === name;
  }

  /** Child elements in the DMN model namespace with this name. */
  kids(e: XmlElement, name: string): XmlElement[] {
    return childElements(e).filter((c) => this.is(c, 'model', name));
  }

  kid(e: XmlElement, name: string): XmlElement | undefined {
    return childElements(e).find((c) => this.is(c, 'model', name));
  }

  text(e: XmlElement, name: string): string | undefined {
    const k = this.kid(e, name);
    return k ? textOf(k) : undefined;
  }

  /** The text of the `<text>` child. */
  bodyText(e: XmlElement | undefined): string {
    if (!e) return '';
    const t = this.kid(e, 'text');
    return t ? textOf(t).trim() : '';
  }

  newId(kind: string): string {
    return `_${kind}_${++this.idCounter}`;
  }

  /**
   * Makes a kept raw element self-contained for the 1.6 output: DMN elements lose their prefix
   * (the output uses the default namespace), diagram elements get the standard prefixes.
   */
  raw(e: XmlElement): XmlElement {
    const kind = this.kind.get(e) ?? 'other';
    const local = localName(e.name);
    const name = kind === 'model' ? local : kind === 'dmndi' || kind === 'dc' || kind === 'di' ? `${kind}:${local}` : e.name;
    const attributes: Record<string, string> = {};
    for (const key of Object.keys(e.attributes)) {
      if (key === 'xmlns' || key.startsWith('xmlns:')) {
        if (classifyNamespace(e.attributes[key]) !== 'other') continue;
        // Prefixes are declared once on the root of the output.
        if (key !== 'xmlns' && this.namespaces[key.slice(6)] === e.attributes[key]) continue;
      }
      attributes[key] = e.attributes[key];
    }
    // White space between elements is layout only. It is dropped, so that the kept XML does not grow on each save.
    const hasElements = e.children.some(isElement);
    const children = e.children.filter((c) => isElement(c) || !hasElements || !('text' in c) || c.cdata || c.text.trim() !== '');
    return { name, attributes, children: children.map((c) => (isElement(c) ? this.raw(c) : c)) };
  }

  typeRef(e: XmlElement, value: string | undefined): string | undefined {
    if (value === undefined) return undefined;
    const v = value.trim();
    if (v === '') return undefined;
    const i = v.indexOf(':');
    if (i > 0) {
      const uri = (this.scope.get(e) ?? {})[v.slice(0, i)];
      if (uri !== undefined && (classifyNamespace(uri) === 'feel' || uri === this.modelNamespace)) return v.slice(i + 1);
    }
    return v;
  }

  href(e: XmlElement | undefined): string | undefined {
    const h = e?.attributes.href;
    if (h === undefined) return undefined;
    if (h.startsWith('#')) return h.slice(1);
    const at = h.indexOf('#');
    return at > 0 && h.slice(0, at) === this.modelNamespace ? h.slice(at + 1) : h;
  }

  /** Reads the fields shared by all named elements. `known` lists attribute and child names that the caller handles. */
  base(e: XmlElement, kindForId: string, knownAttrs: string[], knownKids: string[]): DmnElementBase {
    const a = e.attributes;
    const base: DmnElementBase = { id: a.id ?? this.newId(kindForId), name: a.name ?? '' };
    if (a.label !== undefined) base.label = a.label;
    const description = this.text(e, 'description');
    if (description !== undefined) base.description = description;
    const ext = this.kid(e, 'extensionElements');
    if (ext) base.extensionElements = this.raw(ext);
    const other: Record<string, string> = {};
    for (const key of Object.keys(a)) {
      if (key === 'id' || key === 'name' || key === 'label' || key === 'xmlns' || key.startsWith('xmlns:')) continue;
      if (knownAttrs.includes(key)) continue;
      other[key] = a[key];
    }
    if (Object.keys(other).length) base.otherAttributes = other;
    const extra: XmlElement[] = [];
    for (const c of childElements(e)) {
      const local = localName(c.name);
      if (this.kind.get(c) === 'model' && (local === 'description' || local === 'extensionElements' || knownKids.includes(local))) continue;
      extra.push(this.raw(c));
    }
    if (extra.length) base.extra = extra;
    return base;
  }

  informationItem(e: XmlElement | undefined, fallbackName: string): InformationItem {
    if (!e) return { name: fallbackName };
    const item: InformationItem = { name: e.attributes.name ?? fallbackName };
    if (e.attributes.id !== undefined) item.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== undefined) item.typeRef = typeRef;
    const d = this.text(e, 'description');
    if (d !== undefined) item.description = d;
    return item;
  }

  unaryTests(e: XmlElement | undefined): UnaryTestsText | undefined {
    if (!e) return undefined;
    const u: UnaryTestsText = { text: this.bodyText(e) };
    if (e.attributes.id !== undefined) u.id = e.attributes.id;
    return u;
  }

  expressionBase(e: XmlElement): ExpressionBase {
    const b: ExpressionBase = {};
    if (e.attributes.id !== undefined) b.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== undefined) b.typeRef = typeRef;
    if (e.attributes.label !== undefined) b.label = e.attributes.label;
    const d = this.text(e, 'description');
    if (d !== undefined) b.description = d;
    // Vendor data on the expression itself is kept: an extension block, and attributes with a prefix.
    const ext = this.kid(e, 'extensionElements');
    if (ext) b.extensionElements = this.raw(ext);
    const other: Record<string, string> = {};
    for (const key of Object.keys(e.attributes)) if (key.includes(':') && !key.startsWith('xmlns:')) other[key] = e.attributes[key];
    if (Object.keys(other).length) b.otherAttributes = other;
    return b;
  }

  findExpression(e: XmlElement): Expression | undefined {
    const x = childElements(e).find((c) => this.kind.get(c) === 'model' && EXPRESSION_NAMES.has(localName(c.name)));
    return x ? this.expression(x) : undefined;
  }

  literal(e: XmlElement): LiteralExpression {
    const lit: LiteralExpression = { ...this.expressionBase(e), kind: 'literal', text: this.bodyText(e) };
    if (e.attributes.expressionLanguage !== undefined) lit.expressionLanguage = e.attributes.expressionLanguage;
    return lit;
  }

  cell(e: XmlElement): RuleCell {
    const c: RuleCell = { text: this.bodyText(e) };
    if (e.attributes.id !== undefined) c.id = e.attributes.id;
    const d = this.text(e, 'description');
    if (d !== undefined) c.description = d;
    return c;
  }

  expression(e: XmlElement): Expression {
    const local = localName(e.name);
    switch (local) {
      case 'literalExpression':
        return this.literal(e);
      case 'decisionTable':
        return this.decisionTable(e);
      case 'functionDefinition':
        return this.functionDefinition(e);
      case 'context':
        return {
          ...this.expressionBase(e),
          kind: 'context',
          entries: this.kids(e, 'contextEntry').map((entry) => {
            const v = this.kid(entry, 'variable');
            const out: { id?: string; variable?: InformationItem; expression?: Expression } = {};
            if (entry.attributes.id !== undefined) out.id = entry.attributes.id;
            if (v) out.variable = this.informationItem(v, '');
            const x = this.findExpression(entry);
            if (x) out.expression = x;
            return out;
          }),
        };
      case 'invocation': {
        const callee = this.findExpression(e);
        return {
          ...this.expressionBase(e),
          kind: 'invocation',
          ...(callee ? { callee } : {}),
          bindings: this.kids(e, 'binding').map((b) => {
            const x = this.findExpression(b);
            return { parameter: this.informationItem(this.kid(b, 'parameter'), ''), ...(x ? { expression: x } : {}) };
          }),
        };
      }
      case 'list':
        return {
          ...this.expressionBase(e),
          kind: 'list',
          items: childElements(e)
            .filter((c) => this.kind.get(c) === 'model' && EXPRESSION_NAMES.has(localName(c.name)))
            .map((c) => this.expression(c)),
        };
      case 'relation':
        return {
          ...this.expressionBase(e),
          kind: 'relation',
          columns: this.kids(e, 'column').map((c) => this.informationItem(c, '')),
          rows: this.kids(e, 'row').map((r) => ({
            ...(r.attributes.id !== undefined ? { id: r.attributes.id } : {}),
            cells: childElements(r)
              .filter((c) => this.kind.get(c) === 'model' && EXPRESSION_NAMES.has(localName(c.name)))
              .map((c) => this.expression(c)),
          })),
        };
      case 'conditional':
      case 'filter':
      case 'for':
      case 'some':
      case 'every':
        return this.boxed(e, local) ?? { ...this.expressionBase(e), kind: 'unsupported', elementName: local, xml: this.raw(e) };
      default:
        return { ...this.expressionBase(e), kind: 'unsupported', elementName: local, xml: this.raw(e) };
    }
  }

  /**
   * Reads a boxed conditional, filter or loop. The shape must be the shape of the standard and no more: each box
   * at most one time, in a box at most one expression, no attribute that is not known. Else the result is
   * undefined, and the expression is kept as raw XML, so that nothing of the file is lost.
   */
  boxed(e: XmlElement, local: 'conditional' | 'filter' | 'for' | 'some' | 'every'): Expression | undefined {
    const body = local === 'for' ? 'return' : 'satisfies';
    const names = local === 'conditional' ? ['if', 'then', 'else'] : local === 'filter' ? ['in', 'match'] : ['in', body];
    const loop = local !== 'conditional' && local !== 'filter';
    for (const key of Object.keys(e.attributes)) {
      if (key.includes(':') || key === 'xmlns') continue;
      if (!['id', 'typeRef', 'label'].includes(key) && !(loop && key === 'iteratorVariable')) return undefined;
    }
    const parts = new Map<string, BoxedPart>();
    for (const c of childElements(e)) {
      const name = localName(c.name);
      if (this.kind.get(c) !== 'model') return undefined;
      if (name === 'description' || name === 'extensionElements') continue;
      if (!names.includes(name) || parts.has(name)) return undefined;
      const part: BoxedPart = {};
      for (const key of Object.keys(c.attributes)) {
        if (key === 'id') part.id = c.attributes.id;
        else if (key === 'typeRef' && name === 'in') {
          const t = this.typeRef(c, c.attributes.typeRef);
          if (t !== undefined) part.typeRef = t;
        } else return undefined;
      }
      const inner = childElements(c);
      if (inner.length > 1) return undefined;
      if (inner.length) {
        if (this.kind.get(inner[0]) !== 'model' || !EXPRESSION_NAMES.has(localName(inner[0].name))) return undefined;
        part.expression = this.expression(inner[0]);
      }
      // text in a box, next to or in place of an expression, is not of the standard
      if (c.children.some((n) => isText(n) && n.text.trim() !== '')) return undefined;
      parts.set(name, part);
    }
    const part = (name: string) => parts.get(name) ?? {};
    const base = this.expressionBase(e);
    if (local === 'conditional') return { ...base, kind: 'conditional', if: part('if'), then: part('then'), else: part('else') };
    if (local === 'filter') return { ...base, kind: 'filter', in: part('in'), match: part('match') };
    return { ...base, kind: local, variable: e.attributes.iteratorVariable ?? '', in: part('in'), body: part(body) };
  }

  functionDefinition(e: XmlElement): FunctionDefinition {
    const f: FunctionDefinition = {
      ...this.expressionBase(e),
      kind: 'function',
      parameters: this.kids(e, 'formalParameter').map((p) => this.informationItem(p, '')),
    };
    if (e.attributes.kind !== undefined) f.functionKind = e.attributes.kind;
    const body = this.findExpression(e);
    if (body) f.body = body;
    return f;
  }

  decisionTable(e: XmlElement): DecisionTable {
    const a = e.attributes;
    let hitPolicy = (a.hitPolicy ?? 'UNIQUE').toUpperCase().replace(/_/g, ' ') as HitPolicy;
    if (!HIT_POLICIES.includes(hitPolicy)) {
      this.issues.push({ severity: 'warning', code: 'DMN_HIT_POLICY', message: `The hit policy "${a.hitPolicy}" is not known. UNIQUE is used.` });
      hitPolicy = 'UNIQUE';
    }
    const table: DecisionTable = {
      ...this.expressionBase(e),
      kind: 'decisionTable',
      hitPolicy,
      inputs: this.kids(e, 'input').map((i) => {
        const ie = this.kid(i, 'inputExpression');
        const expression: LiteralExpression = ie ? this.literal(ie) : { kind: 'literal', text: '' };
        const iv = this.unaryTests(this.kid(i, 'inputValues'));
        return {
          ...(i.attributes.id !== undefined ? { id: i.attributes.id } : {}),
          ...(i.attributes.label !== undefined ? { label: i.attributes.label } : {}),
          expression,
          ...(iv ? { inputValues: iv } : {}),
        };
      }),
      outputs: this.kids(e, 'output').map((o) => {
        const ov = this.unaryTests(this.kid(o, 'outputValues'));
        const def = this.kid(o, 'defaultOutputEntry');
        const typeRef = this.typeRef(o, o.attributes.typeRef);
        return {
          ...(o.attributes.id !== undefined ? { id: o.attributes.id } : {}),
          ...(o.attributes.name !== undefined ? { name: o.attributes.name } : {}),
          ...(o.attributes.label !== undefined ? { label: o.attributes.label } : {}),
          ...(typeRef !== undefined ? { typeRef } : {}),
          ...(ov ? { outputValues: ov } : {}),
          ...(def ? { defaultOutputEntry: this.literal(def) } : {}),
        };
      }),
      annotations: this.kids(e, 'annotation').map((n) => ({ name: n.attributes.name ?? '' })),
      rules: this.kids(e, 'rule').map((r) => {
        const d = this.text(r, 'description');
        return {
          ...(r.attributes.id !== undefined ? { id: r.attributes.id } : {}),
          ...(d !== undefined ? { description: d } : {}),
          inputEntries: this.kids(r, 'inputEntry').map((c) => this.cell(c)),
          outputEntries: this.kids(r, 'outputEntry').map((c) => this.cell(c)),
          annotationEntries: this.kids(r, 'annotationEntry').map((c) => this.bodyText(c)),
        };
      }),
    };
    if (a.aggregation !== undefined) table.aggregation = a.aggregation.toUpperCase() as DecisionTable['aggregation'];
    if (a.preferredOrientation !== undefined) table.preferredOrientation = a.preferredOrientation;
    if (a.outputLabel !== undefined) table.outputLabel = a.outputLabel;
    return table;
  }

  authority(e: XmlElement): AuthorityRequirement[] {
    return this.kids(e, 'authorityRequirement').map((r) => {
      const out: AuthorityRequirement = {};
      if (r.attributes.id !== undefined) out.id = r.attributes.id;
      const ra = this.href(this.kid(r, 'requiredAuthority'));
      const rd = this.href(this.kid(r, 'requiredDecision'));
      const ri = this.href(this.kid(r, 'requiredInput'));
      if (ra !== undefined) out.requiredAuthority = ra;
      if (rd !== undefined) out.requiredDecision = rd;
      if (ri !== undefined) out.requiredInput = ri;
      return out;
    });
  }

  knowledge(e: XmlElement) {
    return this.kids(e, 'knowledgeRequirement').map((r) => ({
      ...(r.attributes.id !== undefined ? { id: r.attributes.id } : {}),
      requiredKnowledge: this.href(this.kid(r, 'requiredKnowledge')) ?? '',
    }));
  }

  itemDefinition(e: XmlElement): ItemDefinition {
    const base = this.base(e, 'type', ['isCollection', 'typeLanguage'], ['typeRef', 'allowedValues', 'typeConstraint', 'itemComponent', 'functionItem']);
    const item: ItemDefinition = {
      ...base,
      isCollection: e.attributes.isCollection === 'true',
      components: this.kids(e, 'itemComponent').map((c) => this.itemDefinition(c)),
    };
    const tr = this.kid(e, 'typeRef');
    const typeRef = tr ? this.typeRef(tr, textOf(tr)) : undefined;
    if (typeRef !== undefined) item.typeRef = typeRef;
    const av = this.unaryTests(this.kid(e, 'allowedValues'));
    if (av) item.allowedValues = av;
    const tc = this.unaryTests(this.kid(e, 'typeConstraint'));
    if (tc) item.typeConstraint = tc;
    const fi = this.kid(e, 'functionItem');
    if (fi) item.functionItem = this.raw(fi);
    return item;
  }

  drgElement(e: XmlElement): DrgElement | undefined {
    const local = localName(e.name);
    switch (local) {
      case 'inputData': {
        const base = this.base(e, 'input', [], ['variable']);
        return { ...base, kind: 'inputData', variable: this.informationItem(this.kid(e, 'variable'), base.name) };
      }
      case 'decision': {
        const base = this.base(
          e,
          'decision',
          [],
          ['question', 'allowedAnswers', 'variable', 'informationRequirement', 'knowledgeRequirement', 'authorityRequirement', ...EXPRESSION_NAMES],
        );
        const d: Decision = {
          ...base,
          kind: 'decision',
          variable: this.informationItem(this.kid(e, 'variable'), base.name),
          informationRequirements: this.kids(e, 'informationRequirement').map((r) => {
            const ri = this.href(this.kid(r, 'requiredInput'));
            const rd = this.href(this.kid(r, 'requiredDecision'));
            return {
              ...(r.attributes.id !== undefined ? { id: r.attributes.id } : {}),
              ...(ri !== undefined ? { requiredInput: ri } : {}),
              ...(rd !== undefined ? { requiredDecision: rd } : {}),
            };
          }),
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e),
        };
        const q = this.text(e, 'question');
        if (q !== undefined) d.question = q;
        const aa = this.text(e, 'allowedAnswers');
        if (aa !== undefined) d.allowedAnswers = aa;
        const x = this.findExpression(e);
        if (x) d.expression = x;
        return d;
      }
      case 'businessKnowledgeModel': {
        const base = this.base(e, 'bkm', [], ['variable', 'encapsulatedLogic', 'knowledgeRequirement', 'authorityRequirement']);
        const logic = this.kid(e, 'encapsulatedLogic');
        return {
          ...base,
          kind: 'bkm',
          variable: this.informationItem(this.kid(e, 'variable'), base.name),
          ...(logic ? { encapsulatedLogic: this.functionDefinition(logic) } : {}),
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e),
        };
      }
      case 'decisionService': {
        const base = this.base(e, 'service', [], ['variable', 'outputDecision', 'encapsulatedDecision', 'inputDecision', 'inputData']);
        const refs = (name: string) => this.kids(e, name).map((r) => this.href(r) ?? '');
        return {
          ...base,
          kind: 'decisionService',
          variable: this.informationItem(this.kid(e, 'variable'), base.name),
          outputDecisions: refs('outputDecision'),
          encapsulatedDecisions: refs('encapsulatedDecision'),
          inputDecisions: refs('inputDecision'),
          inputData: refs('inputData'),
        };
      }
      case 'knowledgeSource': {
        const base = this.base(e, 'source', ['locationURI'], ['authorityRequirement', 'type']);
        const type = this.text(e, 'type');
        return {
          ...base,
          kind: 'knowledgeSource',
          ...(type !== undefined ? { type } : {}),
          ...(e.attributes.locationURI !== undefined ? { locationURI: e.attributes.locationURI } : {}),
          authorityRequirements: this.authority(e),
        };
      }
    }
    return undefined;
  }

  artifact(e: XmlElement): Artifact | undefined {
    const local = localName(e.name);
    if (local === 'textAnnotation') {
      const base = this.base(e, 'note', ['textFormat'], ['text']);
      return {
        ...base,
        kind: 'textAnnotation',
        text: this.text(e, 'text') ?? '',
        ...(e.attributes.textFormat !== undefined ? { textFormat: e.attributes.textFormat } : {}),
      };
    }
    if (local === 'association') {
      const base = this.base(e, 'assoc', ['associationDirection'], ['sourceRef', 'targetRef']);
      return {
        ...base,
        kind: 'association',
        sourceRef: this.href(this.kid(e, 'sourceRef')) ?? '',
        targetRef: this.href(this.kid(e, 'targetRef')) ?? '',
        ...(e.attributes.associationDirection !== undefined ? { associationDirection: e.attributes.associationDirection } : {}),
      };
    }
    if (local === 'group') return { ...this.base(e, 'group', [], []), kind: 'group' };
    return undefined;
  }

  diagram(e: XmlElement): Diagram {
    const d: Diagram = { shapes: [], edges: [] };
    const a = e.attributes;
    if (a.id !== undefined) d.id = a.id;
    if (a.name !== undefined) d.name = a.name;
    const other = otherAttrs(a, ['id', 'name']);
    if (other) d.otherAttributes = other;
    const extra: XmlElement[] = [];
    const num = (s: string | undefined) => {
      const n = Number(s);
      return Number.isFinite(n) ? n : 0;
    };
    for (const c of childElements(e)) {
      if (this.is(c, 'dmndi', 'Size')) {
        d.size = { width: num(c.attributes.width), height: num(c.attributes.height) };
      } else if (this.is(c, 'dmndi', 'DMNShape')) {
        const shape: DiagramShape = { dmnElementRef: c.attributes.dmnElementRef ?? '', bounds: { x: 0, y: 0, width: 0, height: 0 } };
        if (c.attributes.id !== undefined) shape.id = c.attributes.id;
        if (c.attributes.isCollapsed !== undefined) shape.isCollapsed = c.attributes.isCollapsed === 'true';
        const so = otherAttrs(c.attributes, ['id', 'dmnElementRef', 'isCollapsed']);
        if (so) shape.otherAttributes = so;
        const sx: XmlElement[] = [];
        for (const k of childElements(c)) {
          if (this.is(k, 'dc', 'Bounds')) {
            shape.bounds = { x: num(k.attributes.x), y: num(k.attributes.y), width: num(k.attributes.width), height: num(k.attributes.height) };
          } else sx.push(this.raw(k));
        }
        if (sx.length) shape.extra = sx;
        d.shapes.push(shape);
      } else if (this.is(c, 'dmndi', 'DMNEdge')) {
        const edge: DiagramEdge = { dmnElementRef: c.attributes.dmnElementRef ?? '', waypoints: [] };
        if (c.attributes.id !== undefined) edge.id = c.attributes.id;
        if (c.attributes.sourceElement !== undefined) edge.sourceElement = c.attributes.sourceElement;
        if (c.attributes.targetElement !== undefined) edge.targetElement = c.attributes.targetElement;
        const eo = otherAttrs(c.attributes, ['id', 'dmnElementRef', 'sourceElement', 'targetElement']);
        if (eo) edge.otherAttributes = eo;
        const ex: XmlElement[] = [];
        for (const k of childElements(c)) {
          if (this.is(k, 'di', 'waypoint')) edge.waypoints.push({ x: num(k.attributes.x), y: num(k.attributes.y) });
          else ex.push(this.raw(k));
        }
        if (ex.length) edge.extra = ex;
        d.edges.push(edge);
      } else extra.push(this.raw(c));
    }
    if (extra.length) d.extra = extra;
    return d;
  }
}

function otherAttrs(a: Record<string, string>, known: string[]): Record<string, string> | undefined {
  const other: Record<string, string> = {};
  for (const key of Object.keys(a)) {
    if (known.includes(key) || key === 'xmlns' || key.startsWith('xmlns:')) continue;
    other[key] = a[key];
  }
  return Object.keys(other).length ? other : undefined;
}

/** Reads DMN XML text. Returns the model and a list of problems. Never throws. */
export function parseDmn(xml: string): ParseDmnResult {
  let root: XmlElement;
  try {
    root = parseXml(xml);
  } catch (e) {
    const message = e instanceof XmlError ? e.message : String(e);
    return { issues: [{ severity: 'error', code: 'XML_SYNTAX', message: `The file is not valid XML: ${message}.` }] };
  }
  const r = new Reader();
  r.resolve(root);
  if (localName(root.name) !== 'definitions' || r.kind.get(root) !== 'model') {
    return {
      issues: [
        {
          severity: 'error',
          code: 'DMN_ROOT',
          message: `This is not a DMN file. The root element must be <definitions> in a DMN namespace, but it is <${root.name}>.`,
        },
      ],
    };
  }
  const rootUri = (r.scope.get(root) ?? {})[prefixOf(root.name)] ?? '';
  const stamp = /\/DMN\/(\d{8})\//.exec(rootUri)?.[1] ?? '';
  let sourceVersion = DMN_VERSIONS[stamp];
  if (!sourceVersion) {
    sourceVersion = '1.6';
    r.issues.push({
      severity: 'warning',
      code: 'DMN_VERSION',
      message: rootUri
        ? `The DMN namespace "${rootUri}" is not a known version. The file is read as DMN 1.6.`
        : 'The file has no DMN namespace. It is read as DMN 1.6.',
    });
  }
  const a = root.attributes;
  r.modelNamespace = a.namespace ?? '';
  const base = r.base(
    root,
    'definitions',
    ['namespace', 'exporter', 'exporterVersion', 'expressionLanguage', 'typeLanguage'],
    ['import', 'itemDefinition', 'inputData', 'decision', 'businessKnowledgeModel', 'decisionService', 'knowledgeSource', 'textAnnotation', 'association', 'group'],
  );
  const model: DmnModel = {
    id: base.id,
    name: base.name,
    namespace: r.modelNamespace,
    sourceVersion,
    namespaces: r.namespaces,
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: [],
  };
  if (base.description !== undefined) model.description = base.description;
  if (a.exporter !== undefined) model.exporter = a.exporter;
  if (a.exporterVersion !== undefined) model.exporterVersion = a.exporterVersion;
  if (a.expressionLanguage !== undefined && classifyNamespace(a.expressionLanguage) !== 'feel') model.expressionLanguage = a.expressionLanguage;
  if (a.typeLanguage !== undefined && classifyNamespace(a.typeLanguage) !== 'feel') model.typeLanguage = a.typeLanguage;
  if (base.extensionElements) model.extensionElements = base.extensionElements;
  if (base.otherAttributes) model.otherAttributes = base.otherAttributes;

  const extra: XmlElement[] = [];
  for (const c of childElements(root)) {
    const kind = r.kind.get(c);
    const local = localName(c.name);
    if (kind === 'model') {
      if (local === 'description' || local === 'extensionElements') continue;
      if (local === 'import') {
        const b = r.base(c, 'import', ['namespace', 'importType', 'locationURI'], []);
        const imp: DmnImport = { ...b, namespace: c.attributes.namespace ?? '', importType: c.attributes.importType ?? '' };
        if (c.attributes.locationURI !== undefined) imp.locationURI = c.attributes.locationURI;
        model.imports.push(imp);
        continue;
      }
      if (local === 'itemDefinition') {
        model.itemDefinitions.push(r.itemDefinition(c));
        continue;
      }
      const drg = r.drgElement(c);
      if (drg) {
        model.drgElements.push(drg);
        continue;
      }
      const art = r.artifact(c);
      if (art) {
        model.artifacts.push(art);
        continue;
      }
    } else if (kind === 'dmndi' && local === 'DMNDI') {
      const dx: XmlElement[] = [];
      for (const d of childElements(c)) {
        if (r.is(d, 'dmndi', 'DMNDiagram')) model.diagrams.push(r.diagram(d));
        else dx.push(r.raw(d));
      }
      if (dx.length) model.diagramExtra = dx;
      continue;
    }
    extra.push(r.raw(c));
  }
  if (extra.length) model.extra = extra;
  return { model, issues: r.issues };
}
