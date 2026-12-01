/**
 * STUB ENGINE. Stand-in for `@dmn-workbench/engine` until the real package has an index.ts.
 * Same function signatures as the contract. It reads DMN XML roughly with DOMParser and knows
 * only a small part of FEEL (numbers, strings, comparison, arithmetic, if/then/else, paths,
 * BKM calls, simple unary tests). Do not rely on its results. It exists so that the UI can be
 * developed and tested. The UI never imports this file directly: see engine.ts.
 */
import { parser as feelParser } from 'lezer-feel';
import type {
  DmnModel, DrgElement, Decision, BusinessKnowledgeModel, ItemDefinition, Expression, DecisionTable,
  LiteralExpression, Issue, Diagram, InformationItem, FunctionDefinition, Artifact,
} from '../../engine/src/model';
import type { ParseDmnResult, EvaluationResult, DecisionResult, TableTrace, FeelResult, InputValues, EvaluateOptions } from '../../engine/src/api';

export const STUB = true;
type V = any;

const NS16 = 'https://www.omg.org/spec/DMN/20240513/MODEL/';
const VERSIONS: Record<string, string> = { '20151101': '1.1', '20180521': '1.2', '20191111': '1.3', '20211108': '1.4', '20230324': '1.5', '20240513': '1.6' };

// ------------------------------------------------------------------ XML reading

const kids = (el: Element, name?: string) => Array.from(el.children).filter(c => !name || c.localName === name);
const kid = (el: Element, name: string) => kids(el, name)[0];
const attr = (el: Element, name: string) => (el.hasAttribute(name) ? el.getAttribute(name)! : undefined);
const textOf = (el: Element | undefined, name: string) => { const c = el && kid(el, name); return c ? (c.textContent ?? '') : undefined; };
const href = (el: Element | undefined) => (el?.getAttribute('href') ?? '').replace(/^.*#/, '');

function base(el: Element) {
  const o: any = { id: attr(el, 'id') ?? '', name: attr(el, 'name') ?? '' };
  if (attr(el, 'label') !== undefined) o.label = attr(el, 'label');
  const d = textOf(el, 'description');
  if (d !== undefined) o.description = d;
  return o;
}
function infoItem(el: Element | undefined, fallbackName: string): InformationItem {
  if (!el) return { name: fallbackName };
  const v: InformationItem = { name: attr(el, 'name') ?? fallbackName };
  if (attr(el, 'id')) v.id = attr(el, 'id');
  if (attr(el, 'typeRef')) v.typeRef = attr(el, 'typeRef');
  return v;
}
function unaryText(el: Element | undefined) {
  if (!el) return undefined;
  return { id: attr(el, 'id'), text: textOf(el, 'text') ?? '' };
}
function readItemDef(el: Element): ItemDefinition {
  return {
    ...base(el),
    typeRef: textOf(el, 'typeRef'),
    isCollection: attr(el, 'isCollection') === 'true',
    allowedValues: unaryText(kid(el, 'allowedValues')),
    typeConstraint: unaryText(kid(el, 'typeConstraint')),
    components: kids(el, 'itemComponent').map(readItemDef),
  };
}
const EXPR = ['literalExpression', 'decisionTable', 'functionDefinition', 'context', 'invocation', 'list', 'relation', 'conditional', 'for', 'every', 'some', 'filter'];
function findExpr(el: Element) { return kids(el).find(c => EXPR.includes(c.localName)); }
function readLiteral(el: Element): LiteralExpression {
  const e: LiteralExpression = { kind: 'literal', text: textOf(el, 'text') ?? '' };
  if (attr(el, 'id')) e.id = attr(el, 'id');
  if (attr(el, 'typeRef')) e.typeRef = attr(el, 'typeRef');
  return e;
}
function readExpr(el: Element | undefined): Expression | undefined {
  if (!el) return undefined;
  if (el.localName === 'literalExpression') return readLiteral(el);
  if (el.localName === 'functionDefinition') return readFunction(el);
  if (el.localName === 'decisionTable') {
    const t: DecisionTable = {
      kind: 'decisionTable', id: attr(el, 'id'), typeRef: attr(el, 'typeRef'),
      hitPolicy: (attr(el, 'hitPolicy') as any) ?? 'UNIQUE', aggregation: attr(el, 'aggregation') as any,
      outputLabel: attr(el, 'outputLabel'),
      inputs: kids(el, 'input').map(i => ({ id: attr(i, 'id'), label: attr(i, 'label'), expression: kid(i, 'inputExpression') ? readLiteral(kid(i, 'inputExpression')) : { kind: 'literal', text: '' }, inputValues: unaryText(kid(i, 'inputValues')) })),
      outputs: kids(el, 'output').map(o => ({ id: attr(o, 'id'), name: attr(o, 'name'), label: attr(o, 'label'), typeRef: attr(o, 'typeRef'), outputValues: unaryText(kid(o, 'outputValues')) })),
      annotations: kids(el, 'annotation').map(a => ({ name: attr(a, 'name') ?? '' })),
      rules: kids(el, 'rule').map(r => ({
        id: attr(r, 'id'),
        inputEntries: kids(r, 'inputEntry').map(c => ({ id: attr(c, 'id'), text: textOf(c, 'text') ?? '' })),
        outputEntries: kids(r, 'outputEntry').map(c => ({ id: attr(c, 'id'), text: textOf(c, 'text') ?? '' })),
        annotationEntries: kids(r, 'annotationEntry').map(c => textOf(c, 'text') ?? ''),
      })),
    };
    return t;
  }
  return { kind: 'unsupported', elementName: el.localName, xml: el.outerHTML as any, id: attr(el, 'id') };
}
function readFunction(el: Element): FunctionDefinition {
  return { kind: 'function', id: attr(el, 'id'), functionKind: attr(el, 'kind'), parameters: kids(el, 'formalParameter').map(p => infoItem(p, '')), body: readExpr(findExpr(el)) };
}
const knowledgeReqs = (el: Element) => kids(el, 'knowledgeRequirement').map(r => ({ id: attr(r, 'id'), requiredKnowledge: href(kid(r, 'requiredKnowledge')) }));
const authorityReqs = (el: Element) => kids(el, 'authorityRequirement').map(r => {
  const o: any = { id: attr(r, 'id') };
  if (kid(r, 'requiredAuthority')) o.requiredAuthority = href(kid(r, 'requiredAuthority'));
  if (kid(r, 'requiredDecision')) o.requiredDecision = href(kid(r, 'requiredDecision'));
  if (kid(r, 'requiredInput')) o.requiredInput = href(kid(r, 'requiredInput'));
  return o;
});

export function parseDmn(xml: string): ParseDmnResult {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const bad = doc.querySelector('parsererror');
  const root = doc.documentElement;
  if (bad || !root || root.localName !== 'definitions') {
    return { issues: [{ severity: 'error', code: 'XML', message: bad ? 'The file is not valid XML: ' + (bad.textContent ?? '').split('\n')[0] : 'The file has no <definitions> root element.' }] };
  }
  const stamp = (root.namespaceURI ?? '').match(/(\d{8})/)?.[1] ?? '';
  const model: DmnModel = {
    id: attr(root, 'id') ?? 'definitions', name: attr(root, 'name') ?? '', namespace: attr(root, 'namespace') ?? '',
    sourceVersion: (VERSIONS[stamp] ?? '1.6') as any, namespaces: {}, imports: [], itemDefinitions: [], drgElements: [], artifacts: [], diagrams: [],
  };
  for (const el of kids(root)) {
    switch (el.localName) {
      case 'itemDefinition': model.itemDefinitions.push(readItemDef(el)); break;
      case 'inputData': model.drgElements.push({ ...base(el), kind: 'inputData', variable: infoItem(kid(el, 'variable'), attr(el, 'name') ?? '') }); break;
      case 'decision': model.drgElements.push({
        ...base(el), kind: 'decision', question: textOf(el, 'question'), allowedAnswers: textOf(el, 'allowedAnswers'),
        variable: infoItem(kid(el, 'variable'), attr(el, 'name') ?? ''),
        informationRequirements: kids(el, 'informationRequirement').map(r => {
          const o: any = { id: attr(r, 'id') };
          if (kid(r, 'requiredInput')) o.requiredInput = href(kid(r, 'requiredInput'));
          if (kid(r, 'requiredDecision')) o.requiredDecision = href(kid(r, 'requiredDecision'));
          return o;
        }),
        knowledgeRequirements: knowledgeReqs(el), authorityRequirements: authorityReqs(el), expression: readExpr(findExpr(el)),
      }); break;
      case 'businessKnowledgeModel': model.drgElements.push({
        ...base(el), kind: 'bkm', variable: infoItem(kid(el, 'variable'), attr(el, 'name') ?? ''),
        encapsulatedLogic: kid(el, 'encapsulatedLogic') ? readFunction(kid(el, 'encapsulatedLogic')) : undefined,
        knowledgeRequirements: knowledgeReqs(el), authorityRequirements: authorityReqs(el),
      }); break;
      case 'knowledgeSource': model.drgElements.push({ ...base(el), kind: 'knowledgeSource', type: textOf(el, 'type'), locationURI: attr(el, 'locationURI'), authorityRequirements: authorityReqs(el) }); break;
      case 'decisionService': model.drgElements.push({
        ...base(el), kind: 'decisionService', variable: infoItem(kid(el, 'variable'), attr(el, 'name') ?? ''),
        outputDecisions: kids(el, 'outputDecision').map(href), encapsulatedDecisions: kids(el, 'encapsulatedDecision').map(href),
        inputDecisions: kids(el, 'inputDecision').map(href), inputData: kids(el, 'inputData').map(href),
      }); break;
      case 'textAnnotation': model.artifacts.push({ ...base(el), kind: 'textAnnotation', text: textOf(el, 'text') ?? '' }); break;
      case 'association': model.artifacts.push({ ...base(el), kind: 'association', sourceRef: href(kid(el, 'sourceRef')), targetRef: href(kid(el, 'targetRef')) }); break;
      case 'DMNDI':
        for (const d of kids(el, 'DMNDiagram')) {
          const diagram: Diagram = { id: attr(d, 'id'), name: attr(d, 'name'), shapes: [], edges: [] };
          for (const s of kids(d, 'DMNShape')) {
            const b = kid(s, 'Bounds');
            if (!b) continue;
            diagram.shapes.push({ id: attr(s, 'id'), dmnElementRef: (attr(s, 'dmnElementRef') ?? '').replace(/^.*:/, ''), bounds: { x: +attr(b, 'x')!, y: +attr(b, 'y')!, width: +attr(b, 'width')!, height: +attr(b, 'height')! } });
          }
          for (const e of kids(d, 'DMNEdge')) {
            diagram.edges.push({ id: attr(e, 'id'), dmnElementRef: (attr(e, 'dmnElementRef') ?? '').replace(/^.*:/, ''), waypoints: kids(e, 'waypoint').map(w => ({ x: +attr(w, 'x')!, y: +attr(w, 'y')! })) });
          }
          model.diagrams.push(diagram);
        }
        break;
      case 'description': model.description = el.textContent ?? ''; break;
      default: (model.extra ??= []).push(el.outerHTML as any);
    }
  }
  return { model, issues: [] };
}

// ------------------------------------------------------------------ XML writing

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function tag(name: string, attrs: Record<string, unknown>, children?: (string | undefined | false)[] | string, pad = ''): string {
  const a = Object.entries(attrs).filter(([, v]) => v !== undefined && v !== null && v !== false).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  if (children === undefined) return `${pad}<${name}${a}/>`;
  if (typeof children === 'string') return `${pad}<${name}${a}>${esc(children)}</${name}>`;
  const body = children.filter(Boolean) as string[];
  if (!body.length) return `${pad}<${name}${a}/>`;
  return `${pad}<${name}${a}>\n${body.join('\n')}\n${pad}</${name}>`;
}
function writeItemDef(d: ItemDefinition, pad: string, name = 'itemDefinition'): string {
  return tag(name, { id: d.id || undefined, name: d.name, isCollection: d.isCollection || undefined, label: d.label }, [
    d.typeRef && tag('typeRef', {}, d.typeRef, pad + '  '),
    d.allowedValues && tag('allowedValues', { id: d.allowedValues.id }, [tag('text', {}, d.allowedValues.text, pad + '    ')], pad + '  '),
    d.typeConstraint && tag('typeConstraint', { id: d.typeConstraint.id }, [tag('text', {}, d.typeConstraint.text, pad + '    ')], pad + '  '),
    ...d.components.map(c => writeItemDef(c, pad + '  ', 'itemComponent')),
  ], pad);
}
function writeExpr(e: Expression | undefined, pad: string): string | undefined {
  if (!e) return undefined;
  if (e.kind === 'literal') return tag('literalExpression', { id: e.id, typeRef: e.typeRef }, [tag('text', {}, e.text, pad + '  ')], pad);
  if (e.kind === 'function') return writeFunction(e, 'functionDefinition', pad);
  if (e.kind === 'decisionTable') {
    return tag('decisionTable', { id: e.id, hitPolicy: e.hitPolicy, aggregation: e.hitPolicy === 'COLLECT' ? e.aggregation : undefined, outputLabel: e.outputLabel, typeRef: e.typeRef }, [
      ...e.inputs.map(i => tag('input', { id: i.id, label: i.label }, [
        tag('inputExpression', { id: i.expression.id, typeRef: i.expression.typeRef }, [tag('text', {}, i.expression.text, pad + '      ')], pad + '    '),
        i.inputValues && tag('inputValues', {}, [tag('text', {}, i.inputValues.text, pad + '      ')], pad + '    '),
      ], pad + '  ')),
      ...e.outputs.map(o => tag('output', { id: o.id, name: o.name, label: o.label, typeRef: o.typeRef }, o.outputValues ? [tag('outputValues', {}, [tag('text', {}, o.outputValues.text, pad + '      ')], pad + '    ')] : undefined, pad + '  ')),
      ...e.annotations.map(a => tag('annotation', { name: a.name }, undefined, pad + '  ')),
      ...e.rules.map(r => tag('rule', { id: r.id }, [
        ...r.inputEntries.map(c => tag('inputEntry', { id: c.id }, [tag('text', {}, c.text, pad + '      ')], pad + '    ')),
        ...r.outputEntries.map(c => tag('outputEntry', { id: c.id }, [tag('text', {}, c.text, pad + '      ')], pad + '    ')),
        ...r.annotationEntries.map(c => tag('annotationEntry', {}, [tag('text', {}, c, pad + '      ')], pad + '    ')),
      ], pad + '  ')),
    ], pad);
  }
  if (e.kind === 'unsupported') return pad + String(e.xml);
  return undefined;
}
function writeFunction(f: FunctionDefinition, name: string, pad: string) {
  return tag(name, { id: f.id, kind: f.functionKind }, [
    ...f.parameters.map(p => tag('formalParameter', { id: p.id, name: p.name, typeRef: p.typeRef }, undefined, pad + '  ')),
    writeExpr(f.body, pad + '  '),
  ], pad);
}
const variable = (v: InformationItem, pad: string) => tag('variable', { id: v.id, name: v.name, typeRef: v.typeRef }, undefined, pad);
const desc = (e: { description?: string }, pad: string) => (e.description ? tag('description', {}, e.description, pad) : undefined);
const ref = (name: string, id: string | undefined, pad: string) => (id ? tag(name, { href: '#' + id }, undefined, pad) : undefined);

export function serializeDmn(model: DmnModel): string {
  const p = '  ', p2 = '    ', p3 = '      ';
  const out: (string | undefined)[] = [];
  if (model.description) out.push(tag('description', {}, model.description, p));
  for (const d of model.itemDefinitions) out.push(writeItemDef(d, p));
  for (const el of model.drgElements) {
    const common = { id: el.id, name: el.name, label: el.label };
    const k = (el as any).knowledgeRequirements?.map((r: any) => tag('knowledgeRequirement', { id: r.id }, [ref('requiredKnowledge', r.requiredKnowledge, p3)], p2)) ?? [];
    const a = (el as any).authorityRequirements?.map((r: any) => tag('authorityRequirement', { id: r.id }, [ref('requiredAuthority', r.requiredAuthority, p3), ref('requiredDecision', r.requiredDecision, p3), ref('requiredInput', r.requiredInput, p3)], p2)) ?? [];
    if (el.kind === 'inputData') out.push(tag('inputData', common, [desc(el, p2), variable(el.variable, p2)], p));
    else if (el.kind === 'decision') out.push(tag('decision', common, [
      desc(el, p2), el.question && tag('question', {}, el.question, p2), el.allowedAnswers && tag('allowedAnswers', {}, el.allowedAnswers, p2), variable(el.variable, p2),
      ...el.informationRequirements.map(r => tag('informationRequirement', { id: r.id }, [ref('requiredInput', r.requiredInput, p3), ref('requiredDecision', r.requiredDecision, p3)], p2)),
      ...k, ...a, writeExpr(el.expression, p2),
    ], p));
    else if (el.kind === 'bkm') out.push(tag('businessKnowledgeModel', common, [desc(el, p2), variable(el.variable, p2), el.encapsulatedLogic && writeFunction(el.encapsulatedLogic, 'encapsulatedLogic', p2), ...k, ...a], p));
    else if (el.kind === 'knowledgeSource') out.push(tag('knowledgeSource', { ...common, locationURI: el.locationURI }, [desc(el, p2), ...a, el.type && tag('type', {}, el.type, p2)], p));
    else if (el.kind === 'decisionService') out.push(tag('decisionService', common, [
      desc(el, p2), variable(el.variable, p2),
      ...el.outputDecisions.map(i => ref('outputDecision', i, p2)), ...el.encapsulatedDecisions.map(i => ref('encapsulatedDecision', i, p2)),
      ...el.inputDecisions.map(i => ref('inputDecision', i, p2)), ...el.inputData.map(i => ref('inputData', i, p2)),
    ], p));
  }
  for (const art of model.artifacts) {
    if (art.kind === 'textAnnotation') out.push(tag('textAnnotation', { id: art.id }, [tag('text', {}, art.text, p2)], p));
    else if (art.kind === 'association') out.push(tag('association', { id: art.id }, [ref('sourceRef', art.sourceRef, p2), ref('targetRef', art.targetRef, p2)], p));
  }
  for (const raw of model.extra ?? []) out.push(p + String(raw));
  if (model.diagrams.length) {
    out.push(tag('dmndi:DMNDI', {}, model.diagrams.map(d => tag('dmndi:DMNDiagram', { id: d.id, name: d.name }, [
      ...d.shapes.map(s => tag('dmndi:DMNShape', { id: s.id, dmnElementRef: s.dmnElementRef }, [tag('dc:Bounds', { x: s.bounds.x, y: s.bounds.y, width: s.bounds.width, height: s.bounds.height }, undefined, p3 + '  ')], p3)),
      ...d.edges.map(e => tag('dmndi:DMNEdge', { id: e.id, dmnElementRef: e.dmnElementRef }, e.waypoints.map(w => tag('di:waypoint', { x: w.x, y: w.y }, undefined, p3 + '  ')), p3)),
    ], p2)), p));
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + tag('definitions', {
    xmlns: NS16, 'xmlns:dmndi': 'https://www.omg.org/spec/DMN/20230324/DMNDI/', 'xmlns:dc': 'http://www.omg.org/spec/DMN/20180521/DC/', 'xmlns:di': 'http://www.omg.org/spec/DMN/20180521/DI/',
    id: model.id, name: model.name, namespace: model.namespace,
  }, out as string[]) + '\n';
}

export function createModel(name = 'New model'): DmnModel {
  const id = 'definitions_' + Math.random().toString(36).slice(2, 9);
  return { id, name, namespace: 'https://example.org/dmn/' + id, sourceVersion: '1.6', namespaces: {}, imports: [], itemDefinitions: [], drgElements: [], artifacts: [], diagrams: [] };
}

// ------------------------------------------------------------------ tiny FEEL

const BUILTINS: Record<string, (...a: V[]) => V> = {
  'string length': s => (typeof s === 'string' ? s.length : null),
  'upper case': s => (typeof s === 'string' ? s.toUpperCase() : null),
  'lower case': s => (typeof s === 'string' ? s.toLowerCase() : null),
  'starts with': (s, p) => (typeof s === 'string' ? s.startsWith(p) : null),
  'ends with': (s, p) => (typeof s === 'string' ? s.endsWith(p) : null),
  'list contains': (l, x) => (Array.isArray(l) ? l.includes(x) : null),
  contains: (s, p) => (typeof s === 'string' ? s.includes(p) : null),
  abs: n => (typeof n === 'number' ? Math.abs(n) : null),
  floor: n => (typeof n === 'number' ? Math.floor(n) : null),
  ceiling: n => (typeof n === 'number' ? Math.ceil(n) : null),
  decimal: (n, s) => (typeof n === 'number' ? +n.toFixed(s) : null),
  round: (n, s = 0) => (typeof n === 'number' ? +n.toFixed(s) : null),
  min: (...a) => Math.min(...a.flat()), max: (...a) => Math.max(...a.flat()),
  sum: (...a) => a.flat().reduce((x: number, y: number) => x + y, 0), count: l => (Array.isArray(l) ? l.length : null),
  not: b => (typeof b === 'boolean' ? !b : null), string: v => (typeof v === 'string' ? v : formatValue(v)), number: s => (isNaN(+s) ? null : +s),
};
export const BUILTIN_NAMES: string[] = Object.keys(BUILTINS);
const KEYWORDS = new Set(['if', 'then', 'else', 'and', 'or', 'true', 'false', 'null', 'in', 'not']);

interface Tok { t: 'num' | 'str' | 'name' | 'kw' | 'op' | 'end'; v: V; at: number; end: number }
class FeelError extends Error { constructor(msg: string, public at: number, public end: number) { super(msg); } }

function tokenize(text: string, names: string[]): Tok[] {
  const sorted = [...new Set([...names, ...Object.keys(BUILTINS)])].filter(n => /\s/.test(n)).sort((a, b) => b.length - a.length);
  const toks: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    if (text.startsWith('//', i)) { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; continue; }
    const multi = sorted.find(n => text.startsWith(n, i) && !/[\w]/.test(text[i + n.length] ?? ''));
    if (multi && (i === 0 || !/\w/.test(text[i - 1]))) { toks.push({ t: 'name', v: multi, at: i, end: i + multi.length }); i += multi.length; continue; }
    let m = /^\d+(\.\d+)?|^\.\d+/.exec(text.slice(i));
    if (m) {
      // "620..720": do not swallow the first dot of a range
      let numText = m[0];
      const range = /^\d+\.\./.exec(text.slice(i));
      if (range) numText = range[0].slice(0, -2);
      toks.push({ t: 'num', v: +numText, at: i, end: i + numText.length }); i += numText.length; continue;
    }
    if (c === '"') {
      let j = i + 1; let s = '';
      while (j < text.length && text[j] !== '"') { if (text[j] === '\\') { j++; s += text[j] === 'n' ? '\n' : text[j]; } else s += text[j]; j++; }
      if (j >= text.length) throw new FeelError('The text has no closing quote.', i, text.length);
      toks.push({ t: 'str', v: s, at: i, end: j + 1 }); i = j + 1; continue;
    }
    m = /^[A-Za-z_?][\w?]*/.exec(text.slice(i));
    if (m) { toks.push({ t: KEYWORDS.has(m[0]) ? 'kw' : 'name', v: m[0], at: i, end: i + m[0].length }); i += m[0].length; continue; }
    const op = ['**', '>=', '<=', '!=', '..'].find(o => text.startsWith(o, i)) ?? c;
    if (!'+-*/()[]{}<>=,.:'.includes(op[0]) && op.length === 1) throw new FeelError(`The character "${c}" is not expected here.`, i, i + 1);
    toks.push({ t: 'op', v: op, at: i, end: i + op.length }); i += op.length;
  }
  toks.push({ t: 'end', v: null, at: text.length, end: text.length });
  return toks;
}

type Node = any;
class Parser {
  i = 0;
  constructor(public toks: Tok[]) {}
  peek(o = 0) { return this.toks[this.i + o]; }
  is(v: string) { const t = this.peek(); return (t.t === 'op' || t.t === 'kw') && t.v === v; }
  eat(v: string) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v: string) { if (!this.eat(v)) { const t = this.peek(); throw new FeelError(`"${v}" is missing here.`, t.at, Math.max(t.end, t.at + 1)); } }
  expr(): Node {
    if (this.eat('if')) { const c = this.expr(); this.need('then'); const a = this.expr(); this.need('else'); const b = this.expr(); return ['if', c, a, b]; }
    return this.or();
  }
  or(): Node { let l = this.and(); while (this.eat('or')) l = ['or', l, this.and()]; return l; }
  and(): Node { let l = this.cmp(); while (this.eat('and')) l = ['and', l, this.cmp()]; return l; }
  cmp(): Node {
    const l = this.add();
    for (const op of ['>=', '<=', '!=', '=', '<', '>']) if (this.eat(op)) return ['cmp', op, l, this.add()];
    if (this.eat('in')) return ['in', l, this.unaryTest()];
    return l;
  }
  add(): Node { let l = this.mul(); for (;;) { if (this.eat('+')) l = ['bin', '+', l, this.mul()]; else if (this.eat('-')) l = ['bin', '-', l, this.mul()]; else return l; } }
  mul(): Node { let l = this.pow(); for (;;) { if (this.eat('*')) l = ['bin', '*', l, this.pow()]; else if (this.eat('/')) l = ['bin', '/', l, this.pow()]; else return l; } }
  pow(): Node { let l = this.unary(); while (this.eat('**')) l = ['bin', '**', l, this.unary()]; return l; }
  unary(): Node { if (this.eat('-')) return ['neg', this.unary()]; return this.postfix(); }
  postfix(): Node {
    let n = this.primary();
    for (;;) {
      if (this.eat('.')) { const t = this.peek(); if (t.t !== 'name' && t.t !== 'kw') throw new FeelError('A field name is missing after the dot.', t.at, Math.max(t.end, t.at + 1)); this.i++; n = ['path', n, t.v]; }
      else if (this.is('(')) { this.i++; const args: Node[] = []; if (!this.is(')')) do args.push(this.expr()); while (this.eat(',')); this.need(')'); n = ['call', n, args]; }
      else return n;
    }
  }
  primary(): Node {
    const t = this.peek();
    if (t.t === 'num' || t.t === 'str') { this.i++; return ['lit', t.v]; }
    if (t.t === 'kw' && ['true', 'false', 'null'].includes(t.v)) { this.i++; return ['lit', t.v === 'null' ? null : t.v === 'true']; }
    if (t.t === 'kw' && t.v === 'not') { this.i++; return ['name', 'not', t]; }
    if (t.t === 'name') { this.i++; return ['name', t.v, t]; }
    if (this.eat('(')) { const e = this.expr(); this.need(')'); return e; }
    if (this.eat('[')) { const items: Node[] = []; if (!this.is(']')) do items.push(this.expr()); while (this.eat(',')); this.need(']'); return ['list', items]; }
    if (this.eat('{')) {
      const entries: [string, Node][] = [];
      if (!this.is('}')) do { const k = this.peek(); this.i++; this.need(':'); entries.push([String(k.v), this.expr()]); } while (this.eat(','));
      this.need('}'); return ['ctx', entries];
    }
    throw new FeelError(t.t === 'end' ? 'The expression is not complete.' : `"${t.v}" is not expected here.`, t.at, Math.max(t.end, t.at + 1));
  }
  unaryTests(): Node {
    const tests: Node[] = [];
    do tests.push(this.unaryTest()); while (this.eat(','));
    return ['tests', tests];
  }
  unaryTest(): Node {
    const t = this.peek();
    if (this.is('-') && (this.peek(1).t === 'end' || this.peek(1).v === ',' || this.peek(1).v === ')')) { this.i++; return ['any']; }
    if (t.t === 'kw' && t.v === 'not' && this.peek(1).v === '(') { this.i += 2; const inner = this.unaryTests(); this.need(')'); return ['nott', inner]; }
    for (const op of ['>=', '<=', '!=', '=', '<', '>']) if (this.eat(op)) return ['op', op, this.add()];
    if ((this.is('[') || this.is('(') || this.is(']')) && this.looksLikeRange()) {
      const open = this.peek().v; this.i++; const lo = this.add(); this.need('..'); const hi = this.add(); const close = this.peek().v; this.i++;
      return ['range', open === '[', lo, hi, close === ']'];
    }
    return ['eq', this.expr()];
  }
  looksLikeRange() { let depth = 0; for (let j = this.i + 1; j < this.toks.length; j++) { const v = this.toks[j].v; if (this.toks[j].t !== 'op') continue; if (v === '(' || v === '[') depth++; if (v === '..' && depth === 0) return true; if (v === ')' || v === ']') { if (depth === 0) return false; depth--; } if (v === ',' && depth === 0) return false; } return false; }
  done() { const t = this.peek(); if (t.t !== 'end') throw new FeelError(`"${t.v}" is not expected here.`, t.at, t.end); }
}

function cmpValues(op: string, a: V, b: V): V {
  if (op === '=') return same(a, b);
  if (op === '!=') return !same(a, b);
  if (a === null || b === null || typeof a !== typeof b) return null;
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
}
function same(a: V, b: V): boolean { return JSON.stringify(a) === JSON.stringify(b); }

function run(n: Node, ctx: Record<string, V>, warn: (m: string, t?: Tok) => void): V {
  const ev = (x: Node) => run(x, ctx, warn);
  switch (n[0]) {
    case 'lit': return n[1];
    case 'name': {
      if (n[1] in ctx) return ctx[n[1]];
      if (n[1] in BUILTINS) return BUILTINS[n[1]];
      warn(`The name "${n[1]}" is not known here.`, n[2]); return null;
    }
    case 'path': { const o = ev(n[1]); if (o === null || typeof o !== 'object') return null; return n[2] in o ? o[n[2]] : null; }
    case 'call': { const f = ev(n[1]); if (typeof f !== 'function') return null; return f(...n[2].map(ev)); }
    case 'if': return ev(n[1]) === true ? ev(n[2]) : ev(n[3]);
    case 'or': { const a = ev(n[1]), b = ev(n[2]); return a === true || b === true ? true : a === false && b === false ? false : null; }
    case 'and': { const a = ev(n[1]), b = ev(n[2]); return a === false || b === false ? false : a === true && b === true ? true : null; }
    case 'cmp': return cmpValues(n[1], ev(n[2]), ev(n[3]));
    case 'neg': { const v = ev(n[1]); return typeof v === 'number' ? -v : null; }
    case 'bin': {
      const a = ev(n[2]), b = ev(n[3]);
      if (n[1] === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
      if (typeof a !== 'number' || typeof b !== 'number') return null;
      return n[1] === '+' ? a + b : n[1] === '-' ? a - b : n[1] === '*' ? a * b : n[1] === '/' ? (b === 0 ? null : a / b) : Math.pow(a, b);
    }
    case 'list': return n[1].map(ev);
    case 'ctx': { const o: Record<string, V> = {}; const inner = { ...ctx }; for (const [k, e] of n[1]) { o[k] = run(e, inner, warn); inner[k] = o[k]; } return o; }
    case 'in': return test(n[2], ev(n[1]), ctx, warn);
  }
  return null;
}
function test(n: Node, input: V, ctx: Record<string, V>, warn: (m: string, t?: Tok) => void): boolean | null {
  const ev = (x: Node) => run(x, { ...ctx, '?': input }, warn);
  switch (n[0]) {
    case 'tests': { let unknown = false; for (const t of n[1]) { const r = test(t, input, ctx, warn); if (r === true) return true; if (r === null) unknown = true; } return unknown ? null : false; }
    case 'any': return true;
    case 'nott': { const r = test(n[1], input, ctx, warn); return r === null ? null : !r; }
    case 'op': return cmpValues(n[1], input, ev(n[2]));
    case 'range': { const lo = ev(n[2]), hi = ev(n[3]); const a = cmpValues(n[1] ? '>=' : '>', input, lo), b = cmpValues(n[4] ? '<=' : '<', input, hi); return a === null || b === null ? null : a && b; }
    case 'eq': { const v = ev(n[1]); if (typeof v === 'boolean' && typeof input !== 'boolean') return v; if (Array.isArray(v) && !Array.isArray(input)) return v.some(x => same(x, input)); return same(v, input); }
  }
  return null;
}

function compile(text: string, mode: 'expression' | 'unaryTests', names: string[]): { node?: Node; issues: Issue[] } {
  try {
    if (mode === 'unaryTests' && text.trim() === '') return { node: ['any'], issues: [] };
    const p = new Parser(tokenize(text, names));
    const node = mode === 'unaryTests' ? p.unaryTests() : p.expr();
    p.done();
    return { node, issues: [] };
  } catch (e: any) {
    const at = e instanceof FeelError ? e.at : 0, end = e instanceof FeelError ? e.end : text.length;
    return { issues: [{ severity: 'error', code: 'FEEL_SYNTAX', message: e.message, span: { start: at, end: Math.min(Math.max(end, at + 1), Math.max(text.length, at + 1)) }, source: text }] };
  }
}

export function checkFeel(text: string, opts: { mode?: 'expression' | 'unaryTests'; names?: string[] } = {}): Issue[] {
  if (opts.mode !== 'unaryTests' && text.trim() === '') return [];
  void feelParser;
  return compile(text, opts.mode ?? 'expression', opts.names ?? []).issues;
}

export function evaluateFeel(text: string, context: Record<string, unknown> = {}, _options?: EvaluateOptions): FeelResult {
  const { node, issues } = compile(text, 'expression', Object.keys(context));
  if (!node) return { value: null, json: null, issues };
  const value = run(node, context as any, (m, t) => issues.push({ severity: 'warning', code: 'UNKNOWN_NAME', message: m, span: t && { start: t.at, end: t.end }, source: text }));
  return { value, json: toJson(value), issues };
}

export function evaluateUnaryTests(text: string, input: unknown, context: Record<string, unknown> = {}) {
  const { node, issues } = compile(text, 'unaryTests', Object.keys(context));
  if (!node) return { matches: null, issues };
  return { matches: test(node, input, context as any, m => issues.push({ severity: 'warning', code: 'UNKNOWN_NAME', message: m })), issues };
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(+value.toPrecision(12));
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'function') return 'function';
  if (Array.isArray(value)) return '[' + value.map(formatValue).join(', ') + ']';
  return '{' + Object.entries(value as object).map(([k, v]) => `${/^\w+$/.test(k) ? k : JSON.stringify(k)}: ${formatValue(v)}`).join(', ') + '}';
}
export function toJson(value: unknown): unknown { return typeof value === 'function' ? null : value === undefined ? null : JSON.parse(JSON.stringify(value)); }

// ------------------------------------------------------------------ model checks and evaluation

const exprOf = (el: DrgElement): Expression | undefined => (el.kind === 'decision' ? el.expression : el.kind === 'bkm' ? el.encapsulatedLogic?.body : undefined);

function scopeNames(model: DmnModel, el: DrgElement): string[] {
  const names = model.drgElements.filter(e => e.kind !== 'knowledgeSource').map(e => e.name);
  if (el.kind === 'bkm') names.push(...(el.encapsulatedLogic?.parameters ?? []).map(p => p.name));
  return names;
}

export function validateModel(model: DmnModel): Issue[] {
  const issues: Issue[] = [];
  const seen = new Map<string, string>();
  for (const el of model.drgElements) {
    if (!el.name.trim()) issues.push({ severity: 'error', code: 'NO_NAME', message: 'An element has no name.', elementId: el.id });
    else if (seen.has(el.name)) issues.push({ severity: 'error', code: 'DUPLICATE_NAME', message: `The name "${el.name}" is used more than once.`, elementId: el.id, elementName: el.name });
    seen.set(el.name, el.id);
    const where = { elementId: el.id, elementName: el.name };
    const names = scopeNames(model, el);
    const e = exprOf(el);
    if (el.kind === 'decision' && !e) issues.push({ severity: 'warning', code: 'NO_LOGIC', message: `The decision "${el.name}" has no logic yet.`, ...where });
    if (e?.kind === 'literal') for (const i of checkFeel(e.text, { names })) issues.push({ ...i, ...where });
    if (e?.kind === 'decisionTable') {
      e.inputs.forEach((inp, c) => { for (const i of checkFeel(inp.expression.text, { names })) issues.push({ ...i, ...where, cell: { column: c, part: 'inputExpression' } }); });
      e.rules.forEach((r, ri) => {
        r.inputEntries.forEach((cell, c) => { for (const i of checkFeel(cell.text, { mode: 'unaryTests', names })) issues.push({ ...i, ...where, cell: { rule: ri, column: c, part: 'input' } }); });
        r.outputEntries.forEach((cell, c) => { for (const i of checkFeel(cell.text, { names })) issues.push({ ...i, ...where, cell: { rule: ri, column: c, part: 'output' } }); });
      });
    }
  }
  return issues;
}

function coerce(model: DmnModel, typeRef: string | undefined, v: V): V {
  return v === undefined ? null : v;
}

export function createEngine(model: DmnModel, _options?: EvaluateOptions) {
  const byId = new Map(model.drgElements.map(e => [e.id, e]));
  const byName = new Map(model.drgElements.map(e => [e.name, e]));
  const bkmFn = (bkm: BusinessKnowledgeModel, stack: string[]): V => (...args: V[]) => {
    const f = bkm.encapsulatedLogic;
    if (!f?.body || stack.includes(bkm.id)) return null;
    const ctx: Record<string, V> = bkms([...stack, bkm.id]);
    f.parameters.forEach((p, i) => { ctx[p.name] = args[i] ?? null; });
    return evalExpr(f.body, ctx, scopeNames(model, bkm), []).value;
  };
  const bkms = (stack: string[]) => Object.fromEntries(model.drgElements.filter(e => e.kind === 'bkm').map(b => [b.name, bkmFn(b as BusinessKnowledgeModel, stack)]));

  function evalExpr(e: Expression, ctx: Record<string, V>, names: string[], issues: Issue[]): { value: V; table?: TableTrace } {
    const warn = (source: string) => (m: string, t?: Tok) => { issues.push({ severity: 'warning', code: 'UNKNOWN_NAME', message: m, span: t && { start: t.at, end: t.end }, source }); };
    const feel = (text: string) => { const c = compile(text, 'expression', [...names, ...Object.keys(ctx)]); issues.push(...c.issues); return c.node ? run(c.node, ctx, warn(text)) : null; };
    if (e.kind === 'literal') return { value: feel(e.text) };
    if (e.kind === 'decisionTable') {
      const inputValues = e.inputs.map(i => feel(i.expression.text));
      const cellMatches = e.rules.map(r => r.inputEntries.map((cell, c) => {
        const comp = compile(cell.text, 'unaryTests', [...names, ...Object.keys(ctx)]);
        if (!comp.node) { issues.push(...comp.issues); return null; }
        return test(comp.node, inputValues[c], ctx, warn(cell.text));
      }));
      const matchedRules = cellMatches.map((cells, i) => (cells.every(m => m === true) ? i : -1)).filter(i => i >= 0);
      const out = (ri: number) => {
        const vals = e.rules[ri].outputEntries.map(c => feel(c.text));
        return e.outputs.length === 1 ? vals[0] : Object.fromEntries(e.outputs.map((o, i) => [o.name ?? 'output' + (i + 1), vals[i]]));
      };
      let value: V = null; let selectedRules = matchedRules.slice(0, 1);
      const multi = ['COLLECT', 'RULE ORDER', 'OUTPUT ORDER'].includes(e.hitPolicy);
      if (multi) {
        selectedRules = matchedRules; const all = matchedRules.map(out);
        value = e.hitPolicy === 'COLLECT' && e.aggregation ? (e.aggregation === 'COUNT' ? all.length : all.length ? (e.aggregation === 'SUM' ? all.reduce((a, b) => a + b, 0) : e.aggregation === 'MIN' ? Math.min(...all) : Math.max(...all)) : null) : all;
      } else if (matchedRules.length) {
        value = out(matchedRules[0]);
        if (e.hitPolicy === 'UNIQUE' && matchedRules.length > 1) { issues.push({ severity: 'error', code: 'HIT_POLICY_UNIQUE', message: `Rules ${matchedRules.map(i => i + 1).join(' and ')} match at the same time, but the hit policy is Unique.` }); value = null; selectedRules = []; }
      }
      return { value, table: { hitPolicy: e.hitPolicy, inputValues, matchedRules, selectedRules, cellMatches, usedDefault: matchedRules.length === 0 } };
    }
    issues.push({ severity: 'warning', code: 'UNSUPPORTED', message: 'The stub engine cannot evaluate this kind of expression.' });
    return { value: null };
  }

  return {
    evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult {
      const results: Record<string, DecisionResult> = {};
      const issues: Issue[] = [];
      const evalDecision = (d: Decision, stack: string[]): DecisionResult => {
        if (results[d.id]) return results[d.id];
        const own: Issue[] = [];
        const ctx: Record<string, V> = bkms([]);
        if (stack.includes(d.id)) own.push({ severity: 'error', code: 'CYCLE', message: `The decision "${d.name}" needs itself.` });
        else for (const r of d.informationRequirements) {
          const dep = byId.get(r.requiredInput ?? r.requiredDecision ?? '');
          if (!dep) continue;
          if (dep.kind === 'inputData') ctx[dep.name] = coerce(model, dep.variable.typeRef, inputs[dep.name] ?? inputs[dep.id]);
          else if (dep.kind === 'decision') ctx[dep.name] = evalDecision(dep, [...stack, d.id]).value;
        }
        let value: V = null; let table: TableTrace | undefined;
        if (d.expression && !own.length) ({ value, table } = evalExpr(d.expression, ctx, scopeNames(model, d), own));
        own.forEach(i => { i.elementId = d.id; i.elementName = d.name; });
        issues.push(...own);
        return (results[d.id] = { id: d.id, name: d.name, value, json: toJson(value), issues: own, table });
      };
      const wanted = decisions === undefined ? model.drgElements.filter(e => e.kind === 'decision') : (Array.isArray(decisions) ? decisions : [decisions]).map(n => byName.get(n) ?? byId.get(n)).filter(Boolean);
      for (const d of wanted) evalDecision(d as Decision, []);
      return { ok: !issues.some(i => i.severity === 'error'), decisions: results, values: Object.fromEntries(Object.values(results).map(r => [r.name, r.json])), issues };
    },
  };
}
