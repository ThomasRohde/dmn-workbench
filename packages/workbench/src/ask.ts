/**
 * Ask Copilot: the ready-made requests for the current selection, and the text that goes to the
 * agent. The text has the request and the context the agent needs to start: the file, the selected
 * element as text, the table check, the selected test case and the problems. No UI here.
 */
import type { State } from './store';
import { exprOf, findNode } from './model-ops';
import { elementText, show, whyText } from './describe';
import { tableCheck, checkLabel } from './insight';

export interface AskContext {
  /** The element the request is about. Default: the selected element. */
  elementId?: string | null;
  /** The test case the request is about. Default: the selected case. */
  caseIndex?: number;
  /** A problem text to fix (an engine issue, a cell error, a gap or an overlap). */
  issue?: string;
  /** The ready-made request to start with. */
  preset?: string;
}

export interface Preset {
  id: string;
  label: string;
  /** One line under the label that says what Copilot will do. */
  hint: string;
  /** The request text. The user can change it before it is sent. */
  request: string;
  /** This request needs a longer text from the user, for example the policy text. */
  paste?: { label: string; placeholder: string };
}

const HOW = [
  'How to work on this:',
  '- The model is open in the "dmn-workbench" canvas. Read more with its actions (invoke_canvas_action): get_model_summary, get_element, evaluate_case, analyze_table, validate_model, run_tests.',
  '- To change the model or the tests, call propose_change or propose_test_cases. Do not edit the .dmn or .tests.yaml file yourself: the canvas has changes that are not in the file. The user accepts or rejects your proposal in the canvas.',
  '- Check a proposal before you answer: its result says what the engine finds and how the tests go with the change.',
  '- Answer in a few short sentences of plain English. Do not repeat this context.',
].join('\n');

function target(s: State, ctx: AskContext) {
  const model = s.model;
  const el = model ? findNode(model, ctx.elementId === undefined ? s.selectedId : ctx.elementId) : undefined;
  const caseIndex = ctx.caseIndex ?? s.caseIndex;
  return { model, el: el && el.kind !== 'textAnnotation' ? el : undefined, caseIndex, testCase: s.tests.cases[caseIndex], result: s.results[caseIndex] };
}

export function presetsFor(s: State, ctx: AskContext = {}): Preset[] {
  const { model, el, testCase, result } = target(s, ctx);
  const out: Preset[] = [];
  const expr = exprOf(el);
  const issue = ctx.issue ?? (el ? s.issues.find(i => i.elementId === el.id && i.severity === 'error')?.message : undefined) ?? s.issues.find(i => i.severity === 'error')?.message;
  if (issue) out.push({ id: 'fix', label: 'Fix this problem', hint: issue.length > 110 ? issue.slice(0, 109) + '…' : issue, request: `Fix this problem${el ? ` in "${el.name}"` : ''}: ${issue}\nSay what was wrong and propose the fix.` });
  if (testCase && result?.pass === false) out.push({ id: 'why-fail', label: 'Why did this case fail?', hint: `Find out if the model or the test case “${testCase.name}” is wrong.`, request: `Why does the test case "${testCase.name}" fail? Find out if the model or the test case is wrong. Then propose the fix.` });
  if (el && (el.kind === 'decision' || el.kind === 'bkm') && expr) {
    out.push({ id: 'explain', label: `Explain this ${el.kind === 'bkm' ? 'function' : 'decision'}`, hint: `Say in plain words what “${el.name}” does and how.`, request: `Explain "${el.name}" in plain words: what it decides, what it reads, and how its ${expr.kind === 'decisionTable' ? 'rules work' : 'logic works'}.` });
    if (expr.kind === 'decisionTable') out.push({ id: 'gaps', label: 'Find gaps and overlaps', hint: 'Check the table and propose rules that close the gaps.', request: `Find the gaps and overlaps in the decision table of "${el.name}". For each one, say which input values it is about, and propose a change that fixes it.` });
    out.push({ id: 'tests', label: 'Write test cases for the limits', hint: 'One case at each limit, one just below and one just above.', request: `Write test cases for the limits of "${el.name}": one case exactly at each limit, one just below it and one just above it. Use evaluate_case to see what the model gives, and say so when a result looks wrong for the business. Propose the cases with propose_test_cases.` });
    if (el.kind === 'decision' && testCase && result?.evaluation?.decisions[el.id]) out.push({ id: 'why-result', label: 'Why this result?', hint: `Explain the result of “${el.name}” for the case “${testCase.name}”.`, request: `Why is "${el.name}" ${show(result.evaluation.decisions[el.id].value, 60)} for the test case "${testCase.name}"? Explain it step by step.` });
  }
  if (model) out.push({ id: 'check', label: 'Check the whole model', hint: 'Problems, gaps, overlaps, inputs that nothing reads, and missing tests.', request: 'Check the whole model with validate_model and run_tests. List what is wrong or missing, the most important first, and propose fixes.' });
  out.push({
    id: 'build', label: 'Build a model from a policy text', hint: 'Paste the text of a policy or a rule. Copilot proposes the decisions, tables and tests.',
    request: `Build a DMN model from the policy text below${model?.drgElements.length ? ' and add it to the open model' : ''}. Make input data with data types (use permitted values where the text gives them), decisions with decision tables where the text gives rules, and FEEL expressions for calculations. Add test cases for the limits. Propose everything as one change.`,
    paste: { label: 'Policy text', placeholder: 'Paste the policy text here. For example: “A loan is approved when the credit score is 620 or more and the monthly instalment is at most 35% of the income …”' },
  });
  return out;
}

const json = (v: unknown) => { try { return JSON.stringify(v); } catch { return String(v); } };

/** The context block that goes to the agent with every request. */
export function contextText(s: State, ctx: AskContext = {}): string {
  const { model, el, testCase, result } = target(s, ctx);
  const dirty = s.rev !== s.savedRev;
  const lines: string[] = ['Context from the DMN Workbench canvas:'];
  lines.push(s.filePath ? `Model file: ${s.filePath}${dirty ? ' (the canvas has changes that are not saved to the file)' : ''}` : 'No model is open.');
  if (model && el) {
    lines.push('', 'Selected element:', elementText(model, el));
    if (exprOf(el)?.kind === 'decisionTable') {
      const check = tableCheck(model, el.id);
      lines.push(`Gap and overlap check: ${checkLabel(check)}${check.reason ? ' (' + check.reason + ')' : ''}`);
      for (const g of check.gaps.slice(0, 8)) lines.push(`  gap: ${g.description}`);
      for (const o of check.overlaps.slice(0, 8)) lines.push(`  overlap: ${o.description}`);
    }
    const own = s.issues.filter(i => i.elementId === el.id);
    if (own.length) lines.push('Problems of this element:', ...own.slice(0, 8).map(i => `  ${i.severity}: ${i.message}${i.cell ? ` (rule ${(i.cell.rule ?? -1) + 1}, ${i.cell.part} column ${(i.cell.column ?? 0) + 1})` : ''}`));
  }
  if (ctx.issue) lines.push('', `The problem to fix: ${ctx.issue}`);
  if (testCase) {
    lines.push('', `Selected test case: "${testCase.name}" (${result?.pass === true ? 'passes' : result?.pass === false ? 'FAILS' : 'has no expected results'})`);
    if (testCase.description) lines.push(`  description: ${testCase.description}`);
    lines.push(`  inputs: ${json(testCase.inputs)}`, `  expected: ${json(testCase.expect)}`);
    if (result?.error) lines.push(`  error: ${result.error}`);
    if (result?.evaluation) {
      lines.push(`  actual results: ${json(result.evaluation.values)}`);
      for (const [name, k] of Object.entries(result.checks)) if (!k.pass) lines.push(`  failed check: "${name}" is ${k.actual === undefined ? 'missing' : show(k.actual, 80)}, expected ${show(k.expected, 80)}`);
      const d = el?.kind === 'decision' ? result.evaluation.decisions[el.id] : undefined;
      const table = exprOf(el);
      if (d?.table && table?.kind === 'decisionTable') lines.push(`  why "${el!.name}" is ${show(d.value, 60)}: ${whyText(table, d.table, d.value)}`);
      const calls = result.evaluation.invocations ?? [];
      if (calls.length) lines.push(`  function calls: ${calls.slice(0, 6).map(c => `${c.elementName}(${Object.entries(c.arguments).map(([k, v]) => `${k}: ${show(v, 20)}`).join(', ')}) = ${show(c.value, 30)}`).join('; ')}`);
    }
  }
  if (model) {
    const passed = s.results.filter(r => r.pass === true).length, failed = s.results.filter(r => r.pass === false).length;
    lines.push('', `Tests: ${s.results.length} cases, ${passed} passed, ${failed} failed.${failed ? ' Failed: ' + s.tests.cases.filter((_c, i) => s.results[i]?.pass === false).map(c => `"${c.name}"`).slice(0, 10).join(', ') + '.' : ''}`);
    const others = s.issues.filter(i => !el || i.elementId !== el.id);
    if (others.length) lines.push(`Other problems in the model (${others.length}):`, ...others.slice(0, 6).map(i => `  ${i.severity}: ${i.elementName ? i.elementName + ': ' : ''}${i.message}`));
    if (s.proposal) lines.push(`A proposal is waiting for the user: "${s.proposal.title}". A new proposal replaces it.`);
  }
  return lines.join('\n');
}

/** The whole text for the agent: the request, the pasted text (if any), the context and how to work. */
export function buildPrompt(s: State, request: string, ctx: AskContext = {}, pasted = ''): string {
  const parts = [request.trim()];
  if (pasted.trim()) parts.push('"""\n' + pasted.trim() + '\n"""');
  parts.push(contextText(s, ctx), HOW);
  return parts.join('\n\n');
}
