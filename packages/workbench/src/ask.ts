/**
 * Ask Copilot: the ready-made requests for the current selection, and the text that goes to the
 * agent. The text has the request and the context the agent needs to start: the file, the selected
 * element as text, the table check, the selected test case and the problems. No UI here.
 */
import { chatHost, chatName } from './chat-name';
import type { State } from './store';
import { exprOf, findNode } from './model-ops';
import { elementText, show, whyText } from './describe';
import { tableCheck, checkLabel } from './insight';
import { checkWizard } from './store';
import { baseName, sidecarPathFor } from './wizard/files';
import { viewInUse } from './tiles';
import { keyLines, keyMap, numberedLines } from './wizard/key-lines';

export interface AskContext {
  /** The element the request is about. Default: the selected element. */
  elementId?: string | null;
  /** The test case the request is about. Default: the selected case. */
  caseIndex?: number;
  /** A problem text to fix (an engine issue, a cell error, a gap or an overlap). */
  issue?: string;
  /** The ready-made request to start with. */
  preset?: string;
  /** The request is about the wizard and its sidecar. Default: true while the Wizard view is open. */
  wizard?: boolean;
  /**
   * The request has the lines of its parts already (a request about parts picked in the preview): the context gives
   * only a map of the keys of the sidecar with their lines, not the whole text.
   */
  sidecarMap?: boolean;
}

/** A sidecar up to this length goes whole into the context of a request. A longer one goes as a map of its keys. */
export const WHOLE_SIDECAR = 12000;

export interface Preset {
  id: string;
  label: string;
  /** One line under the label that says what Copilot will do. */
  hint: string;
  /** The request text. The user can change it before it is sent. */
  request: string;
  /** This request needs a longer text from the user, for example the policy text. */
  paste?: { label: string; placeholder: string; /** The request can go without the pasted text. */ optional?: boolean };
}

export const HOW = [
  'How to work on this:',
  chatHost.howToRead,
  chatHost.readOnlyCompanions ? '- Propose only DMN changes with propose_change. Run the existing tests. Describe suggested changes to tests or the wizard in your answer.' : '- To change the model or the tests, call propose_change or propose_test_cases. For a small change use the small operations: set_cell for one cell, set_expression for one expression, update_rule for one rule. Do not edit the .dmn or .tests.yaml file yourself: the canvas has changes that are not in the file. The user accepts or rejects your proposal in the canvas.',
  '- Check a proposal before you answer: its result says what the engine finds and how the tests go with the change.',
  '- Answer in a few short sentences of plain English. Do not repeat this context.',
].join('\n');
export const HOW_WIZARD = chatHost.readOnlyCompanions ? 'The wizard sidecar is read-only. Explain or validate it.' : [
  'How to work on the wizard:',
  '- The wizard is made from the DMN model and a YAML sidecar next to it (<name>.wizard.yaml). The model has all the logic. The sidecar has only wording, order and look. Never put a business rule in the sidecar.',
  '- Call get_wizard_sidecar first: it gives the sidecar text, the mode (form or guided), the problems, the names in the model and a reference of the format. With {path} or {lines} it gives only one key or some lines, with their numbers.',
  '- To change the sidecar, call propose_change with "sidecar" (the full new YAML text) or with set_sidecar and remove_sidecar operations for small changes. Do not edit the .wizard.yaml file yourself. The user sees a diff and accepts or rejects it.',
  '- Check a draft with validate_wizard {sidecar: "<text>"} before you propose it. Propose only a sidecar without errors.',
  '- A long sidecar (more than 25,000 characters): get_wizard_sidecar gives a map of its keys, not the text. Read keys with {path} or {lines}, and change it with set_sidecar and remove_sidecar operations. Send a new full text in parts, one call each, with "sidecarPart": {"part": 1, "parts": n}: a host can refuse one large call. The answer of propose_change has the check of the proposed sidecar.',
  '- Write the texts for the person who fills in the wizard: short, plain, no jargon.',
].join('\n');
const isWizard = (s: State, ctx: AskContext) => ctx.wizard ?? viewInUse(s.view) === 'wizard';

function target(s: State, ctx: AskContext) {
  const model = s.model;
  const el = model ? findNode(model, ctx.elementId === undefined ? s.selectedId : ctx.elementId) : undefined;
  const caseIndex = ctx.caseIndex ?? s.caseIndex;
  return { model, el: el && el.kind !== 'textAnnotation' ? el : undefined, caseIndex, testCase: s.tests.cases[caseIndex], result: s.results[caseIndex] };
}

export function presetsFor(s: State, ctx: AskContext = {}): Preset[] {
  const { model, el, testCase, result } = target(s, ctx);
  const out: Preset[] = [];
  if (!chatHost.readOnlyCompanions && model && isWizard(s, ctx)) {
    const check = checkWizard(model, s.sidecar, s.filePath);
    const problem = ctx.issue ?? check.problems.find(p => p.severity === 'error')?.message ?? check.problems[0]?.message;
    const short = (t: string) => (t.length > 110 ? t.slice(0, 109) + '…' : t);
    if (problem) out.push({ id: 'sidecar-problem', label: 'Explain this validation problem', hint: short(problem), request: `Explain this problem of the wizard sidecar in plain words: what it means, why the check reports it, and how to fix it. Then propose the fix.\n${problem}` });
    out.push({
      id: 'sidecar-first', label: 'Write a first sidecar from the model and a policy text', hint: 'Titles, labels, help texts and result texts. Paste the policy text, or leave it out.',
      request: `Write ${s.sidecar === null ? 'a first sidecar' : 'a new, full sidecar'} for the wizard of this model. Use the names and types of the model and the policy text that I give you for the wording: a title and an intro, a title for each step, a label and a help text for each field (with units where the text gives them), and a title and a message for each result. Keep every rule in the model. Propose it with propose_change {sidecar}.`,
      paste: { label: 'Policy text (optional)', placeholder: 'Paste the policy text here, so that the wording of the wizard follows it.', optional: true },
    });
    if (s.sidecar !== null) out.push({ id: 'sidecar-wording', label: 'Improve the wording', hint: 'Shorter, clearer texts for the people who fill in the wizard.', request: 'Improve the wording of the wizard sidecar: short and clear titles, labels, help texts and result messages in plain English, for a person who does not know the model. Keep the meaning and keep every key that refers to the model. Propose the change, and say in one or two sentences what you changed.' });
  }
  const expr = exprOf(el);
  const issue = ctx.issue ?? (el ? s.issues.find(i => i.elementId === el.id && i.severity === 'error')?.message : undefined) ?? s.issues.find(i => i.severity === 'error' && i.modelNamespace === undefined)?.message;
  if (issue) out.push({ id: 'fix', label: 'Fix this problem', hint: issue.length > 110 ? issue.slice(0, 109) + '…' : issue, request: `Fix this problem${el ? ` in "${el.name}"` : ''}: ${issue}\nSay what was wrong and propose the fix.` });
  if (testCase && result?.pass === false) out.push({ id: 'why-fail', label: 'Why did this case fail?', hint: `Find out if the model or the test case “${testCase.name}” is wrong.`, request: `Why does the test case "${testCase.name}" fail? Find out if the model or the test case is wrong. Then propose the fix.` });
  if (el && (el.kind === 'decision' || el.kind === 'bkm') && expr) {
    out.push({ id: 'explain', label: `Explain this ${el.kind === 'bkm' ? 'function' : 'decision'}`, hint: `Say in plain words what “${el.name}” does and how.`, request: `Explain "${el.name}" in plain words: what it decides, what it reads, and how its ${expr.kind === 'decisionTable' ? 'rules work' : 'logic works'}.` });
    if (expr.kind === 'decisionTable') out.push({ id: 'gaps', label: 'Find gaps and overlaps', hint: 'Check the table and propose rules that close the gaps.', request: `Find the gaps and overlaps in the decision table of "${el.name}". For each one, say which input values it is about, and propose a change that fixes it.` });
    if (!chatHost.readOnlyCompanions) out.push({ id: 'tests', label: 'Write test cases for the limits', hint: 'One case at each limit, one just below and one just above.', request: `Write test cases for the limits of "${el.name}": one case exactly at each limit, one just below it and one just above it. Use evaluate_case to see what the model gives, and say so when a result looks wrong for the business. Propose the cases with propose_test_cases.` });
    if (el.kind === 'decision' && testCase && result?.evaluation?.decisions[el.id]) out.push({ id: 'why-result', label: 'Why this result?', hint: `Explain the result of “${el.name}” for the case “${testCase.name}”.`, request: `Why is "${el.name}" ${show(result.evaluation.decisions[el.id].value, 60)} for the test case "${testCase.name}"? Explain it step by step.` });
  }
  if (model) out.push({ id: 'check', label: 'Check the whole model', hint: 'Problems, gaps, overlaps, inputs that nothing reads, and missing tests.', request: 'Check the whole model with validate_model and run_tests. List what is wrong or missing, the most important first, and propose fixes.' });
  out.push({
    id: 'build', label: 'Build a model from a policy text', hint: `Paste the text of a policy or a rule. ${chatName} proposes the decisions, tables and tests.`,
    request: `Build a DMN model from the policy text that I give you${model?.drgElements.length ? ' and add it to the open model' : ''}. Make input data with data types (use permitted values where the text gives them), decisions with decision tables where the text gives rules, and FEEL expressions for calculations. Follow the skill policy-to-dmn: show the list of the clauses and the scope first, give each rule a note with its source, start the note of a rule of your own with "Assumption:", ${chatHost.readOnlyCompanions ? 'describe a test case for each clause and limit' : 'add a test case for each clause and for each limit'}, and end with the coverage report. Propose the map and the data types first, then the logic${chatHost.readOnlyCompanions ? '. Run the existing tests.' : ' with its test cases.'}`,
    paste: { label: 'Policy text', placeholder: 'Paste the policy text here, or choose a file. For example: “A loan is approved when the credit score is 620 or more and the monthly instalment is at most 35% of the income …”' },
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
      for (const g of (check.emptyResults ?? []).slice(0, 4)) lines.push(`  remark, not a gap: ${g.description}`);
      for (const o of check.overlaps.slice(0, 8)) lines.push(`  overlap: ${o.description}`);
    }
    const own = s.issues.filter(i => i.elementId === el.id);
    if (own.length) lines.push('Problems of this element:', ...own.slice(0, 8).map(i => `  ${i.severity}: ${i.message}${i.cell ? ` (rule ${(i.cell.rule ?? -1) + 1}, ${i.cell.part} column ${(i.cell.column ?? 0) + 1})` : ''}`));
  }
  if (ctx.issue) lines.push('', `The problem to fix: ${ctx.issue}`);
  if (model && isWizard(s, ctx)) {
    const check = checkWizard(model, s.sidecar, s.filePath);
    lines.push('', `Wizard: ${check.mode} mode. Sidecar file: ${s.filePath ? sidecarPathFor(s.filePath) : 'none'}${s.sidecar === null ? ' (it does not exist yet; the wizard works with the names from the model)' : ''}.`);
    if (check.problems.length) lines.push(`Problems of the wizard (${check.problems.length}):`, ...check.problems.slice(0, 10).map(p => `  ${p.severity}: ${p.line ? `line ${p.line}, ` : ''}${p.path ? p.path + ': ' : ''}${p.message}`));
    else lines.push('The wizard has no problems.');
    if (s.sidecar !== null) lines.push(...sidecarText(s, ctx));
    // a request about picked parts has them already; a model with no sidecar has picks too (its default texts)
    if (!ctx.sidecarMap) lines.push(...pickedText(s));
  }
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

const span = (from: number, to: number) => (from === to ? `line ${from}` : `lines ${from}-${to}`);

/**
 * The sidecar in the context: the whole text when it is short, else a map of its keys with their lines. Then the parts
 * that the user picked in the preview and the key at the cursor, with their lines, unless the request has them already.
 */
function sidecarText(s: State, ctx: AskContext): string[] {
  const text = s.sidecar!;
  const name = s.filePath ? baseName(sidecarPathFor(s.filePath)) : 'sidecar';
  const whole = !ctx.sidecarMap && text.length <= WHOLE_SIDECAR;
  const out: string[] = [];
  const map = whole ? null : keyMap(text, 2, 150);
  if (whole || !map) {
    // a text that is not YAML has no map: it goes whole, up to the limit
    const cut = text.length > WHOLE_SIDECAR ? text.slice(0, WHOLE_SIDECAR) + '\n… (cut here: get_wizard_sidecar gives the whole text)' : text;
    out.push(`The sidecar (${name}) as it is in the canvas now:`, '```yaml', cut.trimEnd(), '```');
  } else {
    const count = text.replace(/\n$/, '').split('\n').length;
    out.push(`The sidecar (${name}) has ${count} lines. Its keys, with their lines (get_wizard_sidecar {path} or {lines: "a-b"} gives the text of one key or of some lines, with their numbers):`);
    out.push(...map.keys.map(k => `  ${k.path}: ${span(k.from, k.to)}`));
    if (map.more) out.push(`  … and ${map.more} more keys.`);
  }
  return out;
}

/**
 * The parts that the user picked in the preview, with their lines (numbered when the context does not have the whole
 * sidecar), the route to the page, and the key at the cursor of the sidecar text.
 */
function pickedText(s: State): string[] {
  const w = s.wizardPlace;
  if (!w) return [];
  const text = s.sidecar;
  const whole = text !== null && text.length <= WHOLE_SIDECAR;
  const out: string[] = [];
  const partLines = (path: string) => {
    const l = text !== null ? keyLines(text, path) : null;
    if (!l?.exact) return [`   Not in the sidecar yet: the wizard shows its default text.${l ? ` The nearest key that it has: ${l.path}, line ${l.from}.` : text === null ? ' The model has no sidecar yet.' : ''}`];
    return whole ? [`   In the sidecar at ${span(l.from, l.to)}.`] : [`   In the sidecar at ${span(l.from, l.to)}:`, ...numberedLines(text!, l.from, l.to).map(x => '   ' + x)];
  };
  if (w.parts.length) {
    out.push(`Picked in the preview (on ${w.page}):`);
    w.parts.forEach((p, i) => {
      out.push(`${w.parts.length > 1 ? `${i + 1}. ` : ''}“${p.text.length > 200 ? p.text.slice(0, 199) + '…' : p.text}”${p.path ? ` (${p.path})` : ' (from a name in the model)'}`);
      if (p.path) out.push(...partLines(p.path));
    });
    if (w.route.length) out.push('How the preview got to this page:', ...w.route.map(r => `  ${r}`));
  }
  if (w.cursor && !w.parts.some(p => p.path === w.cursor)) out.push(`The cursor of the sidecar text is on ${w.cursor}.`, ...partLines(w.cursor));
  return out;
}

/** The whole text for the agent: the request, the pasted text (if any), the context and how to work. */
export function buildPrompt(s: State, request: string, ctx: AskContext = {}, pasted = ''): string {
  const parts = [request.trim()];
  if (pasted.trim()) parts.push('"""\n' + pasted.trim() + '\n"""');
  parts.push(contextText(s, ctx), HOW);
  if (s.model && isWizard(s, ctx)) parts.push(HOW_WIZARD);
  return parts.join('\n\n');
}
