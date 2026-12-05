/**
 * The documentation of a model, as a list of blocks: headings, paragraphs, facts, tables and code.
 *
 * The blocks are made once, from the model. Two renderers write them out: HTML (doc-html.ts), for a wiki page,
 * a document or a mail, and Markdown (doc-markdown.ts). So the two formats always say the same.
 */
import { isMarkdown, markdownLines, parseMarkdown } from '../markdown';
import type { DecisionTable, DmnModel, Expression, ItemDefinition } from '@dmn-workbench/engine';
import { exprText, policyLabel, toFeel } from '../describe';
import { KINDS, boxesOf, isLoop, itemName } from '../boxed';
import { HIT_POLICIES, KIND_LABEL, exprOf, neighbours, type AnyNode } from '../model-ops';
import { dmnImports } from '../imports/registry';
import type { TestsDoc } from '../tests-file';
import { documentVersion, elementSources, readSources, ruleSources, type SourceDetail } from '../sources';

export interface Cell {
  text: string;
  /** FEEL or another text where every character counts: shown in a fixed-width font. */
  code?: boolean;
  /** FEEL under the text, on its own line: the expression of a column that has a label. */
  detail?: string;
  /** How many columns the cell takes (a cell of the first head row). */
  span?: number;
  /** The part of a decision table that the column belongs to. */
  part?: 'when' | 'then' | 'note';
  /** A web address (http or https): the text is a link to it. */
  href?: string;
}
export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { kind: 'para'; text: string; soft?: boolean }
  | { kind: 'facts'; rows: { label: string; value: string; code?: boolean; href?: string }[] }
  /** `head`: one row with the columns, or two rows: the groups (with `span`) and the columns. */
  | { kind: 'table'; head: Cell[][]; rows: Cell[][] }
  | { kind: 'code'; text: string }
  /** The place of the diagram. A renderer puts the picture here, or nothing. */
  | { kind: 'diagram' };

export interface DocOptions {
  /** The file name of the model, for the first lines. */
  file?: string | null;
  /** The day of the export, as text. */
  date?: string;
  diagram?: boolean;
  types?: boolean;
  tests?: TestsDoc | null;
}

const h = (level: 1 | 2 | 3 | 4, text: string): Block => ({ kind: 'heading', level, text });
const p = (text: string, soft = false): Block => ({ kind: 'para', text, ...(soft ? { soft } : {}) });
const code = (text: string): Cell => ({ text, code: true });
const plain = (text: string): Cell => ({ text });
const clean = (text: string | undefined) => (text ?? '').trim();
const names = (list: { name: string }[]) => list.map(x => x.name).join(', ');

// ---------------------------------------------------------------- the logic

/** A decision table as a table: the conditions under "When", the results under "Then". */
export function tableBlocks(t: DecisionTable): Block[] {
  const policy = HIT_POLICIES.find(x => x.value === t.hitPolicy);
  const out: Block[] = [p(`Hit policy: ${policyLabel(t.hitPolicy)}${t.aggregation ? ` (${t.aggregation.toLowerCase()})` : ''}. ${policy?.hint ?? ''}`.trim(), true)];
  const groups: Cell[] = [{ text: '#' }];
  if (t.inputs.length) groups.push({ text: 'When', span: t.inputs.length, part: 'when' });
  if (t.outputs.length) groups.push({ text: 'Then', span: t.outputs.length, part: 'then' });
  if (t.annotations.length) groups.push({ text: t.annotations.length > 1 ? 'Notes' : 'Note', span: t.annotations.length, part: 'note' });
  const typed = (text: string, type: string | undefined) => text + (type ? ` (${type})` : '');
  const columns: Cell[] = [
    { text: '' },
    // a label says what the column is for a person, the expression says what the rules test: both show
    ...t.inputs.map((i): Cell => {
      const label = clean(i.label), expression = clean(i.expression.text);
      return { text: typed(label || expression, i.expression.typeRef), ...(label ? (expression && expression !== label ? { detail: expression } : {}) : { code: true }), part: 'when' };
    }),
    // The result of a table with more outputs has a field for each output name. So the name shows under a label.
    ...t.outputs.map((o, i): Cell => {
      const label = clean(o.label), name = clean(o.name);
      return { text: typed(label || name || (t.outputs.length > 1 ? `Output ${i + 1}` : clean(t.outputLabel) || 'Result'), o.typeRef), ...(label && name && name !== label ? { detail: name } : {}), part: 'then' };
    }),
    ...t.annotations.map((a): Cell => ({ text: clean(a.name) || 'Note', part: 'note' })),
  ];
  const rows = t.rules.map((r, i): Cell[] => [
    plain(String(i + 1)),
    ...t.inputs.map((_, c) => code(clean(r.inputEntries[c]?.text) || '-')),
    ...t.outputs.map((_, c) => code(clean(r.outputEntries[c]?.text))),
    ...t.annotations.map((_, c) => plain(clean(r.annotationEntries[c]))),
  ]);
  out.push({ kind: 'table', head: [groups, columns], rows });
  if (!t.rules.length) out.push(p('The table has no rules yet.', true));
  const defaults = t.outputs.map((o, i) => (clean(o.defaultOutputEntry?.text) ? `${clean(o.name) || `Output ${i + 1}`} = ${clean(o.defaultOutputEntry?.text)}` : '')).filter(Boolean);
  // with these two hit policies the order of the allowed values of the output decides which rule wins
  if (t.hitPolicy === 'PRIORITY' || t.hitPolicy === 'OUTPUT ORDER') {
    const orders = t.outputs.map((o, i) => (clean(o.outputValues?.text) ? (t.outputs.length > 1 ? `${clean(o.name) || `Output ${i + 1}`}: ` : '') + clean(o.outputValues?.text) : '')).filter(Boolean);
    out.push({ kind: 'facts', rows: [{ label: 'Order of priority, highest first', value: orders.join('\n') || 'not set: the output has no list of allowed values', ...(orders.length ? { code: true } : {}) }] });
  }
  if (defaults.length) out.push({ kind: 'facts', rows: [{ label: 'When no rule matches', value: defaults.join(', '), code: true }] });
  return out;
}

/** The name of an entry or a column with its type. The engine makes a value that does not fit the type null, so the type is a part of the logic. */
const typedName = (v: { name?: string; typeRef?: string } | undefined, fallback = 'Result'): string => (v?.name || fallback) + (v?.typeRef ? ` (${v.typeRef})` : '');

/**
 * A boxed expression as indented text, with every expression inside it, at every depth. Nothing of the logic
 * is left out: a context inside a cell of a relation shows its entries too.
 */
export function logicText(e: Expression | undefined, pad = ''): string {
  const inner = pad + '  ';
  const lines = (text: string, at: string) => text.split(/\r?\n/).map(line => at + line).join('\n');
  /** One named part: on the same line when it is one line of FEEL, under the name when it is more. */
  const part = (name: string, x: Expression | undefined): string => {
    if (!x) return `${pad}${name}: (empty)`;
    // An expression can declare a type for itself. The engine makes a value that does not fit it null.
    const label = name + (x.typeRef && x.kind !== 'function' ? ` (as ${x.typeRef})` : '');
    if (x.kind === 'literal' && !/\n/.test(clean(x.text))) return `${pad}${label}: ${clean(x.text) || '(empty)'}`;
    return `${pad}${label}:\n${logicText(x, inner)}`;
  };
  if (!e) return pad + '(empty)';
  switch (e.kind) {
    case 'literal': return lines(clean(e.text) || '(empty)', pad);
    case 'context': return e.entries.length ? e.entries.map(x => part(typedName(x.variable), x.expression)).join('\n') : pad + '(empty context)';
    case 'list': return e.items.length ? e.items.map((x, i) => part(`Item ${i + 1}`, x)).join('\n') : pad + '(empty list)';
    case 'relation': return e.rows.length
      ? e.rows.map((r, i) => `${pad}Row ${i + 1}:\n` + e.columns.map((c, k) => logicText({ kind: 'context', entries: [{ variable: { name: c.name, typeRef: c.typeRef }, expression: r.cells[k] }] } as unknown as Expression, inner)).join('\n')).join('\n')
      : pad + '(empty relation)';
    case 'invocation': return [part('Call', e.callee), ...e.bindings.map(b => logicText({ kind: 'context', entries: [{ variable: { name: b.parameter.name }, expression: b.expression }] } as unknown as Expression, inner))].join('\n');
    case 'function': return [`${pad}Function (${e.parameters.map(x => x.name + (x.typeRef ? `: ${x.typeRef}` : '')).join(', ')}):`, logicText(e.body, inner)].join('\n');
    case 'conditional': case 'filter': case 'for': case 'some': case 'every': return boxesOf(e).map(b => part(b.label, b.box.expression)).join('\n');
    default: return lines(exprText(e), pad);
  }
}

/** A part of a boxed expression in one cell: FEEL text as it is, everything else as indented text. */
const inCell = (e: Expression | undefined): Cell => code(!e ? '' : logicText(e) + (e.typeRef && e.kind !== 'function' ? `\n(as ${e.typeRef})` : ''));

/**
 * The logic of a decision or a BKM. `known`: the type that the page says already (the result type of the
 * decision). Another type that the expression declares for itself shows as a fact.
 */
export function exprBlocks(e: Expression | undefined, known?: string): Block[] {
  const blocks = logicBlocks(e);
  const own = e && e.kind !== 'function' ? clean(e.typeRef) : '';
  if (own && own !== clean(known)) blocks.unshift({ kind: 'facts', rows: [{ label: 'Type of the expression', value: own }] });
  return blocks;
}
function logicBlocks(e: Expression | undefined): Block[] {
  if (!e) return [p('No logic yet.', true)];
  switch (e.kind) {
    case 'literal': return clean(e.text) ? [{ kind: 'code', text: clean(e.text) }] : [p('No logic yet.', true)];
    case 'decisionTable': return tableBlocks(e);
    case 'context': return [{ kind: 'table', head: [[plain('Name'), plain('Expression')]], rows: e.entries.map(x => [plain(typedName(x.variable)), inCell(x.expression)]) }];
    case 'list': return [{ kind: 'table', head: [[plain('#'), plain('Item')]], rows: e.items.map((x, i) => [plain(String(i + 1)), inCell(x)]) }];
    case 'relation': return [{ kind: 'table', head: [[plain('#'), ...e.columns.map(c => plain(c.name + (c.typeRef ? ` (${c.typeRef})` : '')))]], rows: e.rows.map((r, i) => [plain(String(i + 1)), ...e.columns.map((_, c) => inCell(r.cells[c]))]) }];
    case 'invocation': return [
      { kind: 'facts', rows: [{ label: 'Calls', value: e.callee?.kind === 'literal' ? clean(e.callee.text) : e.callee ? logicText(e.callee) : '(nothing yet)', code: true }] },
      ...(e.bindings.length ? [{ kind: 'table', head: [[plain('Parameter'), plain('Value')]], rows: e.bindings.map(b => [plain(b.parameter.name), inCell(b.expression)]) } as Block] : []),
    ];
    case 'function': return [
      { kind: 'facts', rows: [{ label: 'Parameters', value: e.parameters.map(x => x.name + (x.typeRef ? `: ${x.typeRef}` : '')).join(', ') || 'none' }] },
      ...exprBlocks(e.body),
    ];
    case 'conditional': case 'filter': case 'for': case 'some': case 'every': return [
      ...(isLoop(e) ? [{ kind: 'facts', rows: [{ label: 'Name of one item', value: itemName(e), code: true }] } as Block] : []),
      { kind: 'table', head: [[plain(KINDS.find(k => k.value === e.kind)?.label ?? e.kind), plain('Expression')]], rows: boxesOf(e).map(b => [plain(b.label), inCell(b.box.expression)]) },
    ];
    default: return [{ kind: 'code', text: logicText(e) }];
  }
}

// ---------------------------------------------------------------- one element

const isWeb = (s: string | undefined): s is string => /^https?:\/\//i.test(s ?? '');

/** The sources of an element and of the rules of its table, when the model has source data: the clause as a link, the document and the quote. */
export function sourceBlocks(model: DmnModel, el: AnyNode): Block[] {
  if (el.kind !== 'decision' && el.kind !== 'bkm') return [];
  const data = readSources(model, el);
  const rows: Cell[][] = [];
  const add = (where: string, list: SourceDetail[]) => {
    for (const d of list) {
      if (!d.document && !d.href && !d.quote) continue;
      rows.push([plain(where), { text: d.clause, ...(isWeb(d.href) ? { href: d.href } : {}) }, plain([d.document, d.documentVersion].filter(Boolean).join(', ')), plain(d.quote ? `“${d.quote}”` : '')]);
    }
  };
  add(el.kind === 'bkm' ? 'The function' : 'The decision', elementSources(model, el, data).sources);
  const t = exprOf(el);
  if (t?.kind === 'decisionTable') t.rules.forEach((rule, i) => add(`Rule ${i + 1}`, ruleSources(model, el, rule, data).sources));
  if (!rows.length) return [];
  return [h(4, 'Sources'), { kind: 'table', head: [[plain('Where'), plain('Source'), plain('Document'), plain('Quote')]], rows }];
}

/** Everything about one element: what it is, what it reads and its logic. Without a heading. */
export function elementBlocks(model: DmnModel, el: AnyNode): Block[] {
  if (el.kind === 'textAnnotation') {
    if (!isMarkdown(el)) return [p(el.text)];
    // a note with Markdown: a heading stays a heading, code stays code, and each other line is a paragraph
    return parseMarkdown(el.text).flatMap((b): Block[] => (b.t === 'code' ? [{ kind: 'code', text: b.text }]
      : b.t === 'h' ? [h(4, markdownLines([b])[0]?.text ?? '')]
      : markdownLines([b]).map(l => p('\u00a0\u00a0'.repeat(l.indent) + l.text))));
  }
  const n = neighbours(model, el.id);
  const facts: { label: string; value: string; code?: boolean; href?: string }[] = [];
  const add = (label: string, value: string | undefined, isCode = false) => { if (clean(value)) facts.push({ label, value: clean(value), ...(isCode ? { code: true } : {}) }); };
  if (el.kind === 'decision') { add('Question', el.question); add('Allowed answers', el.allowedAnswers); }
  if ('variable' in el) add(el.kind === 'inputData' ? 'Type' : 'Result type', el.variable.typeRef);
  if (el.kind === 'bkm') add('Parameters', (el.encapsulatedLogic?.parameters ?? []).map(x => x.name + (x.typeRef ? `: ${x.typeRef}` : '')).join(', ') || 'none');
  if (el.kind === 'knowledgeSource') {
    add('Kind of source', el.type);
    if (clean(el.locationURI)) facts.push({ label: 'Where', value: clean(el.locationURI), ...(isWeb(clean(el.locationURI)) ? { href: clean(el.locationURI) } : {}) });
    add('Version', documentVersion(model, el));
  }
  if (el.kind !== 'inputData') { add('Reads', names(n.reads)); add('Calls', names(n.calls)); add('Follows', names(n.authorities)); }
  if (el.kind === 'decisionService') {
    const name = (id: string) => model.drgElements.find(e => e.id === id)?.name ?? id;
    add('Output decisions', el.outputDecisions.map(name).join(', '));
    add('Decisions inside', el.encapsulatedDecisions.map(name).join(', '));
    add('Input decisions', el.inputDecisions.map(name).join(', '));
    add('Input data', el.inputData.map(name).join(', '));
  }
  add('Used by', names(n.usedBy));
  const out: Block[] = [];
  if (clean(el.description)) out.push(p(clean(el.description)));
  if (facts.length) out.push({ kind: 'facts', rows: facts });
  if (el.kind === 'decision' || el.kind === 'bkm') out.push(...exprBlocks(el.kind === 'bkm' ? el.encapsulatedLogic?.body : exprOf(el), el.kind === 'decision' ? el.variable.typeRef : undefined));
  out.push(...sourceBlocks(model, el));
  return out;
}

/** One element with its name as the heading: for "copy this element". */
export const elementDoc = (model: DmnModel, el: AnyNode): Block[] => [h(2, el.kind === 'textAnnotation' ? 'Note' : el.name || 'No name'), ...(el.kind === 'textAnnotation' ? [] : [p(KIND_LABEL[el.kind], true)]), ...elementBlocks(model, el)];

// ---------------------------------------------------------------- the whole model

function typeRows(types: ItemDefinition[], prefix = ''): Cell[][] {
  return types.flatMap(t => {
    const base = t.components.length ? 'structure' : clean(t.typeRef) || (t.functionItem ? 'function' : 'Any');
    // A value must pass both the allowed values and the constraint of the type, so both show.
    const values = clean(t.allowedValues?.text), constraint = clean(t.typeConstraint?.text);
    const allowed = values && constraint && values !== constraint ? `${values}\nand also: ${constraint}` : values || constraint;
    return [[code(prefix + t.name), plain(t.isCollection ? `list of ${base}` : base), code(allowed), plain(clean(t.description))], ...typeRows(t.components, prefix + t.name + '.')];
  });
}

/** A table with one head row, without the columns that are empty in every row. The first column always stays. */
function compact(head: string[], rows: Cell[][]): Block {
  const keep = head.map((_, c) => c === 0 || rows.some(r => r[c]?.text));
  return { kind: 'table', head: [head.filter((_, c) => keep[c]).map(plain)], rows: rows.map(r => r.filter((_, c) => keep[c])) };
}

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** The documentation of the whole model. */
export function modelDoc(model: DmnModel, { file, date, diagram = false, types = true, tests = null }: DocOptions = {}): Block[] {
  const of = <K extends AnyNode['kind']>(kind: K) => model.drgElements.filter(e => e.kind === kind) as Extract<AnyNode, { kind: K }>[];
  const inputs = of('inputData'), decisions = of('decision'), bkms = of('bkm'), services = of('decisionService'), sources = of('knowledgeSource');
  const out: Block[] = [h(1, model.name || 'Decision model')];
  if (clean(model.description)) out.push(p(clean(model.description)));
  const contents = [decisions.length && count(decisions.length, 'decision'), inputs.length && count(inputs.length, 'input', 'inputs'), bkms.length && count(bkms.length, 'business knowledge model'),
    services.length && count(services.length, 'decision service'), sources.length && count(sources.length, 'knowledge source')].filter(Boolean).join(', ');
  out.push({ kind: 'facts', rows: [
    ...(file ? [{ label: 'File', value: file, code: true }] : []),
    { label: 'Contents', value: contents || 'nothing yet' },
    ...(date ? [{ label: 'Exported', value: date }] : []),
  ] });

  if (diagram) out.push(h(2, 'Diagram'), { kind: 'diagram' });

  if (inputs.length) {
    out.push(h(2, 'Inputs'), compact(['Name', 'Type', 'Description', 'Used by'],
      inputs.map(i => [plain(i.name), code(clean(i.variable.typeRef)), plain(clean(i.description)), plain(names(neighbours(model, i.id).usedBy))])));
  }
  const section = (title: string, list: AnyNode[]) => {
    if (!list.length) return;
    out.push(h(2, title));
    for (const el of list) out.push(h(3, (el as { name: string }).name || 'No name'), ...elementBlocks(model, el));
  };
  section('Decisions', decisions);
  section('Business knowledge models', bkms);
  section('Decision services', services);
  section('Knowledge sources', sources);

  const imports = dmnImports(model);
  if (imports.length) {
    out.push(h(2, 'Imported models'), { kind: 'table', head: [[plain('Name'), plain('Namespace'), plain('File')]],
      rows: imports.map(i => [code(i.name || '(no name)'), code(i.namespace), code(clean(i.locationURI))]) });
  }
  if (types && model.itemDefinitions.length) {
    out.push(h(2, 'Data types'), compact(['Name', 'Type', 'Allowed values', 'Description'], typeRows(model.itemDefinitions)));
  }
  if (tests?.cases.length) {
    const pairs = (record: Record<string, unknown>) => Object.entries(record ?? {}).map(([name, value]) => `${name} = ${toFeel(value)}`).join('\n');
    out.push(h(2, 'Test cases'), p(`${count(tests.cases.length, 'test case')}. Each one gives values to the inputs, and says what the decisions must answer.`, true),
      { kind: 'table', head: [[plain('Case'), plain('Inputs'), plain('Expected')]], rows: tests.cases.map(c => [plain(c.name + (clean(c.description) ? `\n${clean(c.description)}` : '')), code(pairs(c.inputs)), code(pairs(c.expect))]) });
  }
  return out;
}
