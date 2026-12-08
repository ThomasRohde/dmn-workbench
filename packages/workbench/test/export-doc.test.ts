// The export of a model: the documentation as blocks, as HTML and as Markdown.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import type { DecisionTable, DmnModel } from '../src/engine';
import { elementDoc, exprBlocks, logicText, modelDoc, tableBlocks, type Block } from '../src/export/doc';
import { htmlDocument, toClipboardHtml, toHtml } from '../src/export/doc-html';
import { plainText, toMarkdown } from '../src/export/doc-markdown';
import { diagramSvg } from '../src/export/diagram-svg';
import { setImportedModels } from '../src/imports/registry';
import { parseTests } from '../src/tests-file';
// the check of the server for a file that a browser draws
import { markupProblem } from '../../host-core/src/export-markup';

const dir = new URL('../samples/', import.meta.url);
const sample = (name: string) => readFileSync(new URL(name, dir), 'utf8').replace(/\r\n/g, '\n');
const parse = (xml: string) => engine.parseDmn(xml).model as DmnModel;
const loan = () => parse(sample('loan-pre-approval.dmn'));
const tests = () => parseTests(sample('loan-pre-approval.tests.yaml')).doc;
const headings = (blocks: Block[], level: number) => blocks.flatMap(b => (b.kind === 'heading' && b.level === level ? [b.text] : []));
const tablesOf = (blocks: Block[]) => blocks.filter((b): b is Extract<Block, { kind: 'table' }> => b.kind === 'table');

beforeEach(() => setImportedModels({}));

describe('the documentation of a model', () => {
  it('has a part for each kind of element, in a fixed order', () => {
    const blocks = modelDoc(loan(), { file: 'loan-pre-approval.dmn', date: '4 December 2026', diagram: true, tests: tests() });
    expect(blocks[0]).toEqual({ kind: 'heading', level: 1, text: 'Loan pre-approval' });
    expect(headings(blocks, 2)).toEqual(['Diagram', 'Inputs', 'Decisions', 'Business knowledge models', 'Knowledge sources', 'Data types', 'Test cases']);
    expect(headings(blocks, 3)).toEqual(['Affordability', 'Credit risk category', 'Pre-approval', 'Monthly instalment', 'Credit policy 4.2']);
    expect(blocks.find(b => b.kind === 'facts')).toEqual({ kind: 'facts', rows: [
      { label: 'File', value: 'loan-pre-approval.dmn', code: true },
      { label: 'Contents', value: '3 decisions, 2 inputs, 1 business knowledge model, 1 knowledge source' },
      { label: 'Exported', value: '4 December 2026' },
    ] });
  });
  it('leaves out what is not asked for', () => {
    const blocks = modelDoc(loan(), { types: false });
    expect(headings(blocks, 2)).toEqual(['Inputs', 'Decisions', 'Business knowledge models', 'Knowledge sources']);
    expect(blocks.some(b => b.kind === 'diagram')).toBe(false);
  });
  it('drops a column that is empty in every row', () => {
    const inputs = tablesOf(modelDoc(loan()))[0];
    expect(inputs.head[0].map(c => c.text)).toEqual(['Name', 'Type', 'Used by']);
    expect(inputs.rows[1].map(c => c.text)).toEqual(['Applicant', 'tApplicant', 'Affordability, Credit risk category']);
  });
  it('lists the fields of a data type with the name of the type in front', () => {
    const blocks = modelDoc(loan());
    const types = tablesOf(blocks.slice(blocks.findIndex(b => b.kind === 'heading' && b.text === 'Data types')))[0];
    expect(types.rows.map(r => r[0].text)).toContain('tApplicant.monthly income');
    expect(types.rows.find(r => r[0].text === 'tRisk')?.map(c => c.text)).toEqual(['tRisk', 'string', '"Low", "Medium", "High"']);
  });
  it('shows a test case with its inputs and what it expects', () => {
    const blocks = modelDoc(loan(), { tests: tests() });
    const cases = tablesOf(blocks).at(-1)!;
    expect(cases.rows).toHaveLength(8);
    expect(cases.rows[0][0].text).toBe('Medium risk, can pay');
    expect(cases.rows[0][1].text).toContain('Loan request = {"amount": 180000');
    expect(cases.rows[0][2].text.split('\n')).toContain('Pre-approval = "Approved"');
  });
  it('works for every sample model', () => {
    for (const name of readdirSync(dir).filter(f => f.endsWith('.dmn'))) {
      const model = parse(sample(name));
      const blocks = modelDoc(model, { diagram: true });
      const html = htmlDocument(model.name, blocks, diagramSvg(model, { measure: t => t.length * 7 })?.svg);
      expect(html.startsWith('<!doctype html>'), name).toBe(true);
      expect(markupProblem('html', html), name).toBeNull();
      expect(toMarkdown(blocks).startsWith('# '), name).toBe(true);
    }
  });
  it('makes a page that the host takes for every worked example, with its sources as links', () => {
    const examples = new URL('../../../examples/', import.meta.url);
    const models = readdirSync(examples, { withFileTypes: true }).filter(d => d.isDirectory())
      .flatMap(d => readdirSync(new URL(`${d.name}/`, examples)).filter(f => f.endsWith('.dmn')).map(f => `${d.name}/${f}`));
    expect(models).toContain('aws-disaster-recovery/disaster-recovery-plan.dmn');
    for (const name of models) {
      const model = parse(readFileSync(new URL(name, examples), 'utf8').replace(/\r\n/g, '\n'));
      const html = htmlDocument(model.name, modelDoc(model, { diagram: true }), diagramSvg(model, { measure: t => t.length * 7 })?.svg);
      expect(markupProblem('html', html), name).toBeNull();
      // a model with a tests file is the model of an example; a model that it imports (a module) can have no web source
      if (existsSync(new URL(name.replace(/\.dmn$/, '.tests.yaml'), examples))) expect(html, name).toMatch(/<a href="https:\/\/[^"]+">/);
    }
  });
});

describe('one element', () => {
  it('says what a decision reads and who uses it', () => {
    const model = loan();
    const blocks = elementDoc(model, model.drgElements.find(e => e.name === 'Affordability')!);
    expect(blocks[0]).toEqual({ kind: 'heading', level: 2, text: 'Affordability' });
    expect(blocks.find(b => b.kind === 'facts')).toEqual({ kind: 'facts', rows: [
      { label: 'Question', value: 'Can the applicant pay the monthly instalment?' },
      { label: 'Result type', value: 'boolean' },
      { label: 'Reads', value: 'Loan request, Applicant' },
      { label: 'Calls', value: 'Monthly instalment' },
      { label: 'Used by', value: 'Pre-approval' },
    ] });
    expect(blocks.at(-1)?.kind).toBe('code');
  });
  it('shows a decision table with the conditions and the results apart', () => {
    const model = loan();
    const [policy, table] = elementDoc(model, model.drgElements.find(e => e.name === 'Credit risk category')!).slice(-2);
    expect(policy).toMatchObject({ kind: 'para', soft: true });
    expect((policy as { text: string }).text).toMatch(/^Hit policy: Unique\./);
    if (table.kind !== 'table') throw new Error('no table');
    expect(table.head[0]).toEqual([{ text: '#' }, { text: 'When', span: 2, part: 'when' }, { text: 'Then', span: 1, part: 'then' }, { text: 'Note', span: 1, part: 'note' }]);
    expect(table.head[1].map(c => c.text)).toEqual(['', 'Credit score (number)', 'Age (number)', 'Credit risk category (tRisk)', 'Note']);
    expect(table.rows[2].map(c => c.text)).toEqual(['3', '[620..720)', '< 25', '"High"', 'Policy 4.2']);
    expect(table.rows[0][1].code).toBe(true);
    // the label is for a person, the expression is what the rules test
    expect(table.head[1][1]).toEqual({ text: 'Credit score (number)', detail: 'Applicant.credit score', part: 'when' });
    expect(toHtml([table])).toContain('Credit score (number)<br><span style="font-weight:400"><code');
  });
});

describe('the logic', () => {
  const table = (): DecisionTable => ({
    kind: 'decisionTable', hitPolicy: 'COLLECT', aggregation: 'SUM',
    inputs: [{ id: 'i1', expression: { text: 'order.total' } }],
    outputs: [{ id: 'o1', name: 'discount', typeRef: 'number', defaultOutputEntry: { text: '0' } }],
    annotations: [],
    rules: [{ id: 'r1', inputEntries: [{ text: '' }], outputEntries: [{ text: '5' }], annotationEntries: [] }],
  } as unknown as DecisionTable);
  it('names the aggregation and the default, and shows an empty condition as "-"', () => {
    const blocks = tableBlocks(table());
    expect((blocks[0] as { text: string }).text).toMatch(/\(sum\)/);
    const t = tablesOf(blocks)[0];
    expect(t.head[1][1]).toEqual({ text: 'order.total', code: true, part: 'when' });
    expect(t.rows[0].map(c => c.text)).toEqual(['1', '-', '5']);
    expect(blocks.at(-1)).toEqual({ kind: 'facts', rows: [{ label: 'When no rule matches', value: 'discount = 0', code: true }] });
  });
  it('gives the order of priority for the hit policies that use it', () => {
    const model = parse(sample('fleet-insurance.dmn'));
    const blocks = elementDoc(model, model.drgElements.find(e => e.name === 'Quote decision')!);
    const facts = blocks.flatMap(b => (b.kind === 'facts' ? b.rows : []));
    expect(facts).toContainEqual({ label: 'Order of priority, highest first', value: '"Decline", "Refer", "Accept"', code: true });
    const head = tablesOf(blocks)[0].head[1];
    expect(head.some(c => c.detail === 'count(Referral reasons)')).toBe(true);
    const none = tableBlocks({ ...table(), hitPolicy: 'PRIORITY', aggregation: undefined } as DecisionTable);
    expect(none.flatMap(b => (b.kind === 'facts' ? b.rows : []))[0].value).toMatch(/^not set/);
    expect(tableBlocks(table()).flatMap(b => (b.kind === 'facts' ? b.rows : [])).some(r => r.label.startsWith('Order'))).toBe(false);
  });
  it('says so when there is no logic', () => {
    expect(exprBlocks(undefined)).toEqual([{ kind: 'para', text: 'No logic yet.', soft: true }]);
    expect(exprBlocks({ kind: 'literal', text: '  ' } as never)).toEqual([{ kind: 'para', text: 'No logic yet.', soft: true }]);
  });
  it('keeps every expression inside a boxed expression, at every depth', () => {
    const lit = (text: string) => ({ kind: 'literal', text });
    const deep = { kind: 'context', entries: [
      { variable: { name: 'rates' }, expression: { kind: 'relation', columns: [{ name: 'band' }, { name: 'rate' }], rows: [
        { cells: [lit('"A"'), { kind: 'context', entries: [{ variable: { name: 'base' }, expression: lit('40') }, { expression: lit('base + 2') }] }] },
        { cells: [lit('"B"'), { kind: 'list', items: [lit('7'), { kind: 'invocation', callee: lit('Monthly instalment'), bindings: [{ parameter: { name: 'amount' }, expression: lit('1000') }] }] }] },
      ] } },
      { expression: { kind: 'function', parameters: [{ name: 'x', typeRef: 'number' }], body: lit('x * 2') } },
    ] } as never;
    const text = logicText(deep);
    for (const part of ['band: "A"', 'base: 40', 'Result: base + 2', 'Item 1: 7', 'Call: Monthly instalment', 'amount: 1000', 'Function (x: number):', 'x * 2']) expect(text, part).toContain(part);
    expect(text).not.toMatch(/\((context|list|invocation|relation|function)\)/);
    // in the document: the inner parts are in the cell of the entry
    const cell = tablesOf(exprBlocks(deep))[0].rows[0][1];
    expect(cell.code).toBe(true);
    expect(cell.text).toContain('Result: base + 2');
    expect(toHtml(exprBlocks(deep))).toContain('Result: base + 2');
    expect(toMarkdown(exprBlocks(deep))).toContain('`Result: base + 2`');
  });
  it('shows a context as a table of names and expressions', () => {
    const blocks = exprBlocks({ kind: 'context', entries: [{ variable: { name: 'base' }, expression: { kind: 'literal', text: '10' } }, { expression: { kind: 'literal', text: 'base * 2' } }] } as never);
    expect(tablesOf(blocks)[0].rows.map(r => r.map(c => c.text))).toEqual([['base', '10'], ['Result', 'base * 2']]);
  });
});

describe('HTML', () => {
  const blocks: Block[] = [
    { kind: 'heading', level: 2, text: 'A < B' },
    { kind: 'para', text: 'line one\nline <two>' },
    { kind: 'table', head: [[{ text: '#' }, { text: 'When', span: 2, part: 'when' }], [{ text: '' }, { text: 'x', code: true, part: 'when' }, { text: 'y', part: 'when' }]], rows: [[{ text: '1' }, { text: '< 5', code: true }, { text: '<script>alert(1)</script>' }]] },
    { kind: 'code', text: 'if a < b then "x" else "y"' },
    { kind: 'diagram' },
  ];
  it('escapes every text', () => {
    const html = toHtml(blocks);
    expect(html).toContain('A &lt; B</h2>');
    expect(html).toContain('line one<br>line &lt;two&gt;');
    expect(html).toContain('&lt; 5</code>');
    expect(html).not.toContain('<script');
    expect(markupProblem('html', htmlDocument('x', blocks))).toBeNull();
  });
  it('writes the styles on the elements, so that a paste keeps them', () => {
    const html = toClipboardHtml(blocks);
    expect(html).toMatch(/^<div style="font-family:/);
    expect(html).toMatch(/<th colspan="2" style="[^"]*background:#e4eefb/);
    expect(html).toMatch(/<td style="border:1px solid/);
    expect(html).not.toMatch(/<style|class=/);
  });
  it('puts the diagram in the page, and nothing when there is none', () => {
    expect(toHtml(blocks, '<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toContain('<div class="diagram" style="margin:8px 0 14px"><svg');
    expect(toHtml([{ kind: 'diagram' }])).toBe('');
  });
  it('links a source only to an https: address, and shows another address as text', () => {
    const sources: Block[] = [
      { kind: 'table', head: [[{ text: 'Source' }]], rows: [
        [{ text: 'REL13-BP02', href: 'https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp02.html' }],
        [{ text: 'Article 18', href: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32018R0389&from=EN' }],
        [{ text: 'Old page', href: 'http://example.org/old' }],
        [{ text: 'Odd', href: 'https://example.org/a b"c' }],
      ] },
      { kind: 'facts', rows: [{ label: 'Where', value: 'http://example.org/policy', href: 'http://example.org/policy' }] },
    ];
    const html = toHtml(sources);
    expect(html).toContain('<a href="https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp02.html">REL13-BP02</a>');
    expect(html).toContain('<a href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32018R0389&amp;from=EN">Article 18</a>');
    expect(html.match(/<a /g)).toHaveLength(2);
    // the address of a source is not lost: it is shown under the source, once
    expect(html).toContain('Old page<br><span style="color:#5b6775">http://example.org/old</span>');
    expect(html).toContain('Odd<br><span style="color:#5b6775">https://example.org/a b&quot;c</span>');
    expect(html.split('http://example.org/policy')).toHaveLength(2);
    expect(markupProblem('html', htmlDocument('Sources', sources))).toBeNull();
  });
  it('makes a page that stands alone and has rules for print', () => {
    const html = htmlDocument('Risk & <price>', blocks);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>Risk &amp; &lt;price&gt;</title>');
    expect(html).toContain('@media print');
    expect(html).toContain('break-inside: avoid');
    expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  });
});

describe('Markdown', () => {
  it('writes headings, facts and code', () => {
    const text = toMarkdown([
      { kind: 'heading', level: 3, text: 'Price' },
      { kind: 'para', text: 'Soft words', soft: true },
      { kind: 'facts', rows: [{ label: 'Type', value: 'number', code: true }, { label: 'Reads', value: 'Order' }] },
      { kind: 'code', text: 'a ``` b' },
    ]);
    expect(text).toBe('### Price\n\n_Soft words_\n\n- **Type:** `number`\n- **Reads:** Order\n\n````\na ``` b\n````\n');
  });
  it('shows the words of the model as they are, not as markup', () => {
    expect(plainText('Use <manual> for *required* cases, see [1] & `x`')).toBe('Use \\<manual\\> for \\*required\\* cases, see \\[1\\] & \\`x\\`');
    expect(plainText('a_b &amp; c')).toBe('a\\_b &amp;amp; c');
    expect(plainText('- first\n2. second\n# third')).toBe('\\- first\n2\\. second\n\\# third');
    expect(plainText('Loan pre-approval, 3 decisions (old): 40% + 2')).toBe('Loan pre-approval, 3 decisions (old): 40% + 2');
    const text = toMarkdown([
      { kind: 'heading', level: 2, text: 'Price <new>' },
      { kind: 'para', text: 'Use <manual> for *approval*' },
      { kind: 'facts', rows: [{ label: 'Question', value: 'Is it <b>bold</b>?' }] },
      { kind: 'table', head: [[{ text: 'Note' }]], rows: [[{ text: '*required* <x>' }]] },
    ]);
    expect(text).toBe('## Price \\<new\\>\n\nUse \\<manual\\> for \\*approval\\*\n\n- **Question:** Is it \\<b\\>bold\\</b\\>?\n\n| Note |\n| --- |\n| \\*required\\* \\<x\\> |\n');
  });
  it('puts the part of a decision table in front of the column', () => {
    const model = loan();
    const text = toMarkdown(elementDoc(model, model.drgElements.find(e => e.name === 'Credit risk category')!));
    expect(text).toContain('| # | When: Credit score (number)<br>`Applicant.credit score` | When: Age (number)<br>`Applicant.age` | Then: Credit risk category (tRisk) | Note |\n| --- | --- | --- | --- | --- |\n| 1 | `>= 720` | `-` | `"Low"` |  |');
  });
  it('keeps a bar, a backtick and a new line inside a cell', () => {
    const text = toMarkdown([{ kind: 'table', head: [[{ text: 'a|b' }, { text: 'c' }]], rows: [[{ text: 'x | y\nz' }, { text: 'a | `b`\n  c', code: true }]] }]);
    expect(text).toBe('| a\\|b | c |\n| --- | --- |\n| x \\| y<br>z | `` a \\| `b` ``<br>&nbsp;&nbsp;`c` |\n');
  });
  it('points to the picture of the diagram, or leaves the part out', () => {
    const blocks: Block[] = [{ kind: 'heading', level: 2, text: 'Diagram' }, { kind: 'diagram' }, { kind: 'heading', level: 2, text: 'Inputs' }];
    expect(toMarkdown(blocks, 'my model.diagram.svg')).toBe('## Diagram\n\n![Diagram](my%20model.diagram.svg)\n\n## Inputs\n');
    expect(toMarkdown(blocks)).toBe('## Inputs\n');
    expect(toMarkdown([{ kind: 'diagram' }], 'risk#1 (old)?.diagram.svg')).toBe('![Diagram](risk%231%20%28old%29%3F.diagram.svg)\n');
  });
});

describe('white space and backticks in FEEL', () => {
  const blocks: Block[] = [{ kind: 'table', head: [[{ text: 'x', code: true }]], rows: [[{ text: '"a  b"\n  c', code: true }], [{ text: '"a `` b ``` c"', code: true }]] }];
  it('HTML keeps two spaces and an indent in code', () => {
    const html = toHtml(blocks);
    expect(html).toContain('white-space:pre-wrap');
    expect(html).toContain('&quot;a  b&quot;<br>  c');
    expect(markupProblem('html', htmlDocument('t', blocks))).toBeNull();
  });
  it('Markdown takes more backticks than the longest run in the text', () => {
    const text = toMarkdown(blocks);
    expect(text).toContain('```` "a `` b ``` c" ````');
    expect(toMarkdown([{ kind: 'table', head: [[{ text: 'x' }]], rows: [[{ text: 'a ` b', code: true }]] }])).toContain('`` a ` b ``');
  });
});

describe('names and restrictions that must not get lost', () => {
  it('an output with a label shows its name too: the result has a field of that name', () => {
    const model = loan();
    const t = (model.drgElements.find(e => e.name === "Credit risk category") as unknown as { expression: DecisionTable }).expression;
    t.outputs = [{ ...t.outputs[0], name: 'net', label: 'Amount' }, { ...t.outputs[0], id: 'o2', name: 'tax', label: 'Amount' }];
    const table = tablesOf(tableBlocks(t))[0];
    const then = table.head[1].filter(c => c.part === 'then');
    expect(then.map(c => c.detail)).toEqual(['net', 'tax']);
    expect(toMarkdown([table])).toContain('`net`');
    expect(toHtml([table])).toContain('net</code>');
    // a name alone, or a label that is the name, shows one time
    t.outputs = [{ ...t.outputs[0], name: 'net', label: 'net' }, { ...t.outputs[1], label: undefined }];
    expect(tablesOf(tableBlocks(t))[0].head[1].filter(c => c.part === 'then').map(c => [c.text.replace(/ \(.*/, ''), c.detail])).toEqual([['net', undefined], ['tax', undefined]]);
  });
  it('a type with allowed values and a constraint shows both', () => {
    const model = loan();
    model.itemDefinitions.push({ id: 't_small', name: 'tSmall', typeRef: 'number', isCollection: false, components: [], allowedValues: { text: '> 0' }, typeConstraint: { text: '< 10' } } as never);
    const text = toMarkdown(modelDoc(model));
    expect(text).toContain('`> 0`<br>`and also: < 10`');
  });
});

describe('code in a list of facts', () => {
  it('keeps a bar and the text "<br>" of a FEEL value as they are', () => {
    const text = toMarkdown([{ kind: 'facts', rows: [{ label: 'Default', value: '"a|b<br>c"', code: true }, { label: 'Two lines', value: '1\n2', code: true }] }]);
    expect(text.trim()).toBe('- **Default:** `"a|b<br>c"`\n- **Two lines:** `1`; `2`');
    // in a table the bar still needs its backslash
    expect(toMarkdown([{ kind: 'table', head: [[{ text: 'x' }]], rows: [[{ text: '"a|b"', code: true }]] }])).toContain('`"a\\|b"`');
  });
});

describe('the type of a context entry', () => {
  it('shows in the table and in a nested context: a value that does not fit it is null', () => {
    const inner = { kind: 'context', entries: [{ variable: { name: 'amount', typeRef: 'tSmall' }, expression: { kind: 'literal', text: '12' } }, { expression: { kind: 'literal', text: 'amount' } }] };
    const outer = { kind: 'context', entries: [{ variable: { name: 'part', typeRef: 'tPart' }, expression: inner }, { variable: { name: 'plain' }, expression: { kind: 'literal', text: '1' } }] };
    const table = tablesOf(exprBlocks(outer as never))[0];
    expect(table.rows.map(r => r[0].text)).toEqual(['part (tPart)', 'plain']);
    expect(table.rows[0][1].text).toBe('amount (tSmall): 12\nResult: amount');
    expect(logicText({ kind: 'relation', columns: [{ name: 'n', typeRef: 'number' }], rows: [{ cells: [{ kind: 'literal', text: '1' }] }] } as never)).toBe('Row 1:\n  n (number): 1');
  });
});

describe('the type that an expression declares for itself', () => {
  const list = { kind: 'list', items: [{ kind: 'literal', text: '"oops"', typeRef: 'number' }, { kind: 'literal', text: '2' }] };
  it('shows on an item of a list, in the table and in the nested text', () => {
    const table = tablesOf(exprBlocks(list as never))[0];
    expect(table.rows.map(r => r[1].text)).toEqual(['"oops"\n(as number)', '2']);
    expect(logicText(list as never)).toBe('Item 1 (as number): "oops"\nItem 2: 2');
    expect(logicText({ kind: 'context', entries: [{ variable: { name: 'a', typeRef: 'tA' }, expression: { ...list, typeRef: 'tList' } }] } as never)).toBe('a (tA) (as tList):\n  Item 1 (as number): "oops"\n  Item 2: 2');
  });
  it('shows as a fact at the top, unless it is the result type that the page says already', () => {
    const typed = { ...list, typeRef: 'tNumbers' };
    expect(exprBlocks(typed as never)[0]).toEqual({ kind: 'facts', rows: [{ label: 'Type of the expression', value: 'tNumbers' }] });
    expect(exprBlocks(typed as never, 'tNumbers')[0].kind).toBe('table');
    expect(exprBlocks(list as never)[0].kind).toBe('table');
  });
});

describe('a call of a function that is written in place', () => {
  it('shows the whole body of the function, not a placeholder', () => {
    const callee = { kind: 'function', parameters: [], body: { kind: 'relation', columns: [{ name: 'a' }], rows: [{ cells: [{ kind: 'context', entries: [{ expression: { kind: 'literal', text: '42' } }] }] }] } };
    const blocks = exprBlocks({ kind: 'invocation', callee, bindings: [] } as never);
    const facts = blocks.find(b => b.kind === 'facts') as { rows: { label: string; value: string }[] };
    const calls = facts.rows.find(r => r.label === 'Calls')!.value;
    expect(calls).toContain('42');
    expect(calls).toBe(logicText(callee as never));
  });
});
