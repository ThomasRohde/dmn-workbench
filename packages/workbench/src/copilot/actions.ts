/**
 * The Copilot actions of the workbench: one list for every place where the user can ask Copilot for something
 * with one click. Each action says where it shows, what it asks, and what kind of answer it expects.
 * The request text is built here too: the request, what it is about (the rule, the cell, the gap, the case),
 * the context from the canvas, and how to answer. No UI here.
 */
import { chatHost, chatName } from '../chat-name';
import type { State } from '../store';
import { viewInUse } from '../tiles';
import type { DecisionTable, DmnModel, ItemDefinition } from '../engine';
import { exprOf, findNode, linksOf, neighbours, nodeLabel, inputsOf, decisionsOf, KIND_LABEL, HIT_POLICIES, type AnyNode } from '../model-ops';
import { elementText, show } from '../describe';
import { tableCheck, gapCells } from '../insight';
import { contextText, HOW, HOW_WIZARD } from '../ask';
import { keyLines, numberedLines, sidecarPathArg } from '../wizard/key-lines';

/** Where an action shows. */
export type Place =
  | 'node' | 'importedNode' | 'nodes' | 'canvas' | 'next' | 'link'
  | 'rule' | 'cell' | 'column' | 'table' | 'gap' | 'overlap'
  | 'feel' | 'case' | 'railColumn' | 'rail' | 'types' | 'type'
  | 'wizardProblem' | 'wizardPart' | 'wizard';

/** What an action is about. Only the fields of its place are set. */
export interface Target {
  place: Place;
  /** The element: a node, or the decision or function that has the table or the expression. */
  elementId?: string;
  /** Several nodes (place "nodes"). */
  elementIds?: string[];
  /** A line on the Map (place "link"). */
  linkId?: string;
  /** A rule of a decision table, from 0. */
  rule?: number;
  /** A column of a decision table. */
  column?: { part: 'input' | 'output' | 'annotation'; index: number };
  /** An error text: of a cell, of an expression or of the wizard. */
  issue?: string;
  /** The number of a gap or an overlap in the check of the table, from 0. */
  gap?: number;
  overlap?: number;
  /** A FEEL expression: its text, the selected part, and where it is. */
  feel?: { text: string; selection?: string; where: string; entry?: string; path?: string };
  caseIndex?: number;
  /** A data type (place "type"). */
  typeName?: string;
  /** A part of the wizard: what it is ("Label of age") and its path in the sidecar, when it has one. */
  part?: string;
  sidecarPath?: string;
  source?: string;
  line?: number;
  /**
   * The parts picked in the preview of the wizard: the path of each one in the sidecar (null for a text
   * that comes from the model) and its text on the screen. The request gets the lines of each path.
   */
  parts?: { path: string | null; text: string }[];
  /** How the preview got to the page of the parts: one line for each answer, or the step. */
  route?: string[];
}

/**
 * explanation: Copilot answers with text, nothing changes. proposal: one change comes back as a proposal.
 * choices: two or three changes come back, and the user picks one. either: text, and a proposal when something is wrong.
 */
export type Expects = 'explanation' | 'proposal' | 'choices' | 'either';

export interface Ctx {
  s: State; t: Target; model: DmnModel | null; el: AnyNode | undefined; table: DecisionTable | undefined;
  /** The name of the element in quotes, for a sentence. */
  q: string;
  caseIndex: number;
}

export interface CopilotAction {
  id: string;
  label: string | ((c: Ctx) => string);
  /** One line: what Copilot will do. */
  hint: string;
  places: Place[];
  expects: Expects;
  when?: (c: Ctx) => boolean;
  request: (c: Ctx) => string;
  /** The action needs a text from the user before it can go. */
  input?: { label: string; placeholder: string; optional?: boolean; long?: boolean };
}

function ctxOf(s: State, t: Target): Ctx {
  const model = s.model;
  const el = model && t.elementId ? findNode(model, t.elementId) : undefined;
  const expr = exprOf(el);
  return { s, t, model, el, table: expr?.kind === 'decisionTable' ? expr : undefined, q: el ? `"${nodeLabel(el)}"` : 'the model', caseIndex: t.caseIndex ?? s.caseIndex };
}

const hasLogic = (c: Ctx) => (c.el?.kind === 'decision' || c.el?.kind === 'bkm') && !!exprOf(c.el);
const canHaveLogic = (c: Ctx) => c.el?.kind === 'decision' || c.el?.kind === 'bkm';
const caseOf = (c: Ctx) => c.s.tests.cases[c.caseIndex];
const resultOf = (c: Ctx) => c.s.results[c.caseIndex];
const failed = (c: Ctx) => !!caseOf(c) && resultOf(c)?.pass === false;
const ruleNo = (c: Ctx) => (c.t.rule ?? 0) + 1;
const colName = (table: DecisionTable | undefined, col: Target['column']): string => {
  if (!table || !col) return '';
  if (col.part === 'input') return table.inputs[col.index]?.expression.text.trim() || `input ${col.index + 1}`;
  if (col.part === 'output') return table.outputs[col.index]?.name ?? table.outputs[col.index]?.label ?? `output ${col.index + 1}`;
  return table.annotations[col.index]?.name || 'note';
};
const thing = (c: Ctx) => (c.el?.kind === 'bkm' ? 'function' : c.el?.kind === 'decisionService' ? 'decision service' : c.el ? KIND_LABEL[c.el.kind].toLowerCase() : 'element');

/** Every Copilot action. The order is the order in the menus: the first ones of a place show first, the rest is under "More". */
export const ACTIONS: CopilotAction[] = [
  // ---------------------------------------------------------------- a node on the Map (also the Focus header)
  {
    id: 'explain', label: c => `Explain this ${thing(c)}`, hint: 'Says in plain words what it does and how.', places: ['node', 'importedNode'], expects: 'explanation',
    when: c => hasLogic(c) || c.el?.kind === 'decisionService',
    request: c => `Explain ${c.q} in plain words for a business reader: what it decides, what it reads, and how its ${c.table ? 'rules work' : 'logic works'}. Give one short example with the values of the selected test case.`,
  },
  {
    id: 'why-result', label: 'Why this result?', hint: 'Explains the result of this decision for the selected test case, step by step.', places: ['node', 'importedNode'], expects: 'explanation',
    when: c => c.el?.kind === 'decision' && !!caseOf(c) && !!resultOf(c)?.evaluation?.decisions[c.el.id],
    request: c => `Why is ${c.q} ${show(resultOf(c)!.evaluation!.decisions[c.el!.id].value, 60)} for the test case "${caseOf(c)!.name}"? Explain it step by step: the input values, the rule or the formula that gives the result, and the results of the decisions it reads.`,
  },
  {
    id: 'write-logic', label: 'Write the logic from a description', hint: `You describe what it must decide. ${chatName} writes the table or the FEEL.`, places: ['node'], expects: 'proposal', when: canHaveLogic,
    input: { label: 'What must it decide?', placeholder: 'For example: Refer the application when the score is below 620 or the applicant is under 21. Otherwise approve it.', long: true },
    request: c => `Write the logic of ${c.q} from the description below. Use a decision table when the description gives rules for ranges or lists of values, and a FEEL expression for a calculation. Use the names of the model. When the description needs an input or a data type that the model does not have, add it in the same proposal. ${chatHost.readOnlyCompanions ? "Run the existing tests and describe any missing cases." : "Add or change test cases so that the new logic is tested."}`,
  },
  {
    id: 'tests-limits', label: c => (c.t.place === 'railColumn' ? 'Add edge cases for this decision' : 'Add test cases for the limits'), hint: 'One case at each limit, one just below and one just above.', places: ['node', 'table', 'railColumn'], expects: 'proposal', when: hasLogic,
    request: c => `Write test cases for the limits of ${c.q}: one case exactly at each limit, one just below it and one just above it. Do not repeat a case that exists already. Use evaluate_case to see what the model gives, and say so when a result looks wrong for the business. Propose the cases with propose_test_cases.`,
  },
  {
    id: 'gaps', label: 'Find gaps and overlaps', hint: 'Checks the table and proposes rules that close the gaps.', places: ['node', 'table'], expects: 'proposal', when: c => !!c.table,
    request: c => `Find the gaps and overlaps in the decision table of ${c.q}. For each one, say which input values it is about, and propose a change that fixes it.`,
  },
  {
    id: 'simplify-table', label: 'Simplify the table', hint: 'Fewer rules with the same results.', places: ['node', 'table'], expects: 'proposal', when: c => !!c.table && c.table.rules.length > 1,
    request: c => `Simplify the decision table of ${c.q} without a change of any result: merge rules that give the same output, remove rules that can never match, and use "-" where a column does not matter. Check with analyze_table and run_tests that every test case gives the same result, then propose the new table.`,
  },
  {
    id: 'split-decision', label: 'Split into smaller decisions', hint: 'Proposes ways to divide a large decision into steps.', places: ['node'], expects: 'choices', when: c => c.el?.kind === 'decision' && !!exprOf(c.el),
    request: c => `${c.q} does a lot in one step. Propose how to split it into smaller decisions that each answer one question: new decisions with their own logic, and ${c.q} reads their results. Every test case must give the same result as now. Keep the name and the result of ${c.q}.`,
  },
  {
    id: 'convert-logic', label: c => (c.table ? 'Convert to a FEEL expression' : 'Convert to a decision table'), hint: 'Writes the same logic in the other form.', places: ['node'], expects: 'proposal',
    when: c => canHaveLogic(c) && (!!c.table || exprOf(c.el)?.kind === 'literal'),
    request: c => (c.table
      ? `Write the decision table of ${c.q} as one FEEL expression that gives the same result for every input (set_expression). Keep it readable: use if, then and else in the order of the rules.`
      : `Write the FEEL expression of ${c.q} as a decision table that gives the same result for every input (set_table): one input column for each value it tests, one rule for each branch, and a hit policy that fits.`) + ' Check with run_tests that every test case gives the same result.',
  },
  {
    id: 'document', label: 'Write the description', hint: 'A short description, and the question for a decision.', places: ['node'], expects: 'proposal', when: c => !!c.el && c.el.kind !== 'textAnnotation' && c.el.kind !== 'knowledgeSource',
    request: c => `Write a short description of ${c.q} for a business reader${c.el?.kind === 'decision' ? ', and the question that it answers' : ''}. Say what it is, not how it is built. Propose it with set_description.`,
  },
  {
    id: 'suggest-type', label: 'Suggest a data type and allowed values', hint: 'From how the decisions and the test cases use this input.', places: ['node'], expects: 'proposal', when: c => c.el?.kind === 'inputData',
    request: c => `Suggest a data type for the input data ${c.q} from how the model uses it. Look at the decisions that read it (get_neighbourhood), the values that their rules compare with, and the values in the test cases (get_data_types). Propose the type with add_type or update_type and set_type: fields for a structure, and allowed values where the rules use a fixed list or a range.`,
  },
  {
    id: 'write-examples', label: 'Write examples', hint: 'Test cases that call this function with typical values and the limits.', places: ['node'], expects: 'proposal', when: c => c.el?.kind === 'bkm' && !!exprOf(c.el),
    request: c => `Write examples for the function ${c.q}: test cases that call it through a decision with typical values, with the limits, and with one unusual value. Use evaluate_case to see the results, and say so when a result looks wrong. Propose the cases with propose_test_cases.`,
  },
  {
    id: 'policy-to-decisions', label: 'Summarise the policy text into candidate decisions', hint: 'Lists the decisions that the text asks for, and proposes them as new nodes.', places: ['node'], expects: 'proposal',
    when: c => c.el?.kind === 'knowledgeSource' || c.el?.kind === 'textAnnotation',
    input: { label: 'Policy text (optional)', placeholder: 'Paste the policy text here when the node has only its name or a link.', optional: true, long: true },
    request: c => `Read the policy text of this ${c.el?.kind === 'textAnnotation' ? 'note' : 'knowledge source'} and summarise it as candidate decisions. For each one give a name, the question it answers, the inputs it needs and its rules in one line. Then propose the decisions as new elements with add_element: with a description, the question and the inputs they need, and without logic yet.`,
  },

  // ---------------------------------------------------------------- several nodes
  {
    id: 'explain-together', label: 'Explain how they work together', hint: 'Says how the selected nodes pass their results to each other.', places: ['nodes'], expects: 'explanation',
    request: () => 'Explain how the selected elements work together: what each one does, which results go from one to the next, and what comes out at the end. Use the values of the selected test case as an example.',
  },
  {
    id: 'tidy-names', label: 'Tidy the names', hint: 'Clear names in one style. Renames go to FEEL, the tests and the wizard too.', places: ['nodes'], expects: 'proposal',
    request: () => 'Make the names of the selected elements clear and in one style: no short forms, a decision named after what it decides, an input named after what it holds. Propose the new names with rename_element (it renames them in FEEL, in the tests and in the wizard sidecar too). Leave a name that is good already.',
  },

  // ---------------------------------------------------------------- the canvas
  {
    id: 'build-model', label: 'Build a model from a policy text', hint: `Paste the text of a policy. ${chatName} proposes the decisions, tables and tests.`, places: ['canvas'], expects: 'proposal',
    input: { label: 'Policy text', placeholder: 'Paste the policy text here, or choose a file. For example: “A loan is approved when the credit score is 620 or more and the monthly instalment is at most 35% of the income …”', long: true },
    request: c => `Build a DMN model from the policy text that I give you${c.model?.drgElements.length ? ' and add it to the open model' : ''}. Make input data with data types (use allowed values where the text gives them), decisions with decision tables where the text gives rules, and FEEL expressions for calculations. Follow the skill policy-to-dmn: show the list of the clauses and the scope first, give each rule a note with its source, start the note of a rule of your own with "Assumption:", ${chatHost.readOnlyCompanions ? 'describe a test case for each clause and limit' : 'add a test case for each clause and for each limit'}, and end with the coverage report. Propose the map and the data types first, then the logic${chatHost.readOnlyCompanions ? '. Run the existing tests.' : ' with its test cases.'}`,
  },
  {
    id: 'check-coverage', label: 'Check the coverage of the policy', hint: 'Rules with no test, rules with no source, assumptions, and where each clause is in the model.', places: ['canvas', 'rail'], expects: 'explanation', when: c => !!c.model && decisionsOf(c.model).length > 0,
    request: () => 'Check the coverage of the policy in this model. Call get_coverage. Report in this order: how many rules have a source and a test case; each rule that no test case reaches; each rule with no source; each assumption; each decision with no expected result; the test cases with a warning; and a short table of the sources (clause, where it is in the model, its test cases). Say what you would do first. Do not propose a change yet.',
  },
  {
    id: 'check-model', label: 'Check the whole model', hint: 'Problems, gaps, overlaps, inputs that nothing reads, and missing tests.', places: ['canvas'], expects: 'either', when: c => !!c.model?.drgElements.length,
    request: () => 'Check the whole model with validate_model and run_tests. List what is wrong or missing, the most important first, and propose fixes.',
  },

  // ---------------------------------------------------------------- the "next node" menu and a line
  {
    id: 'suggest-next', label: `Let ${chatName} suggest the next decision`, hint: 'Proposes decisions that would use this node.', places: ['next'], expects: 'choices',
    request: c => `Suggest the next decision that uses ${c.q}. Think of what a business would decide with it, and what the model does not decide yet. Propose it with add_element {kind: "decision", requires: [...]}: a name, the question it answers, a result type and a first version of its logic.`,
  },
  {
    id: 'why-requirement', label: 'Why is this requirement needed?', hint: 'Says where the logic uses this connection.', places: ['link'], expects: 'explanation',
    request: () => 'Why is this requirement needed? Say where the logic of the element at the end of the line uses the element at the start, and what would change without the line. If the logic does not use it, say so.',
  },

  // ---------------------------------------------------------------- a decision table: rule, cell, column, table, gap, overlap
  {
    id: 'fix-cell', label: 'Fix this cell', hint: 'Corrects the error in this cell only.', places: ['cell'], expects: 'proposal', when: c => !!c.t.issue,
    request: c => `Fix the error in this cell of the decision table of ${c.q}: ${c.t.issue}\nSay what was wrong. Change only this cell (set_cell).`,
  },
  {
    id: 'explain-rule', label: 'Explain this rule', hint: 'Says in plain words when the rule matches and what it gives.', places: ['rule'], expects: 'explanation',
    request: c => `Explain rule ${ruleNo(c)} of the decision table of ${c.q} in plain words: when it matches, what it gives, and how it stands next to the other rules (the hit policy). Say if the selected test case matches it.`,
  },
  {
    id: 'rule-like', label: 'Add a rule like this for…', hint: `You say for which case. ${chatName} adds a rule next to this one.`, places: ['rule'], expects: 'proposal',
    input: { label: 'For which case?', placeholder: 'For example: the same for students, but with a limit of 500' },
    request: c => `Add a rule to the decision table of ${c.q} that is like rule ${ruleNo(c)}, for the case that is described below. Put it where the hit policy needs it (add_rule with index). The table must have no new gap or overlap after the change.`,
  },
  {
    id: 'rule-conflict', label: 'Find a rule that conflicts', hint: 'Looks for rules that match the same values and give another result.', places: ['rule'], expects: 'either',
    request: c => `Find the rules of the decision table of ${c.q} that conflict with rule ${ruleNo(c)}: rules that match some of the same input values and give another output, and rules that make rule ${ruleNo(c)} impossible to reach. Use analyze_table. For each one give the rule number, example input values and which rule wins with the hit policy.`,
  },
  {
    id: 'allowed-values', label: 'Suggest allowed values', hint: 'The values that this column can have, from the type and the rules.', places: ['column'], expects: 'proposal', when: c => c.t.column?.part !== 'annotation',
    request: c => `Suggest the allowed values of the ${c.t.column?.part} column "${colName(c.table, c.t.column)}" of the decision table of ${c.q}: from its data type, from the values that the rules use, and from the values in the test cases. Propose them with set_column {allowedValues}. For an output column, say which value should be the default when no rule matches.`,
  },
  {
    id: 'rename-columns', label: 'Rename columns for clarity', hint: 'Short, clear labels for the input columns and names for the outputs.', places: ['column', 'table'], expects: 'proposal', when: c => !!c.table,
    request: c => `Give the columns of the decision table of ${c.q} clear names: a short label for each input column (set_column {label}; the FEEL expression stays as it is) and a clear name for each output column and note column (set_column {name}).`,
  },
  {
    id: 'reorder-rules', label: 'Reorder for readability', hint: 'Puts the rules in an order that is easy to read, with the same results.', places: ['table'], expects: 'proposal', when: c => !!c.table && c.table.rules.length > 2,
    request: c => `Put the rules of the decision table of ${c.q} in an order that is easy to read: rules with the same first input next to each other, and ranges from low to high. With the hit policy ${c.table?.hitPolicy} ${['FIRST', 'PRIORITY', 'RULE ORDER'].includes(c.table?.hitPolicy ?? '') ? 'the order changes the result, so move only rules that do not overlap' : 'the order does not change the result'}. Propose the moves with move_rule, and check with run_tests that every test case gives the same result.`,
  },
  {
    id: 'check-hit-policy', label: 'Check the hit policy fits', hint: 'Says if the hit policy is right for these rules.', places: ['table'], expects: 'either', when: c => !!c.table,
    request: c => `Check that the hit policy ${c.table?.hitPolicy} fits the decision table of ${c.q}: do rules overlap, does the order of the rules matter, and is one result or a list wanted? Say in a few sentences if it fits. If another hit policy is better, propose it with set_hit_policy and the rule changes it needs.`,
  },
  {
    id: 'rules-for-gap', label: 'Propose rules for this gap', hint: 'Adds the rules that cover these input values, with a result.', places: ['gap'], expects: 'proposal',
    request: c => `Propose the rule or rules that close this gap in the decision table of ${c.q}, with the output that fits the other rules and the policy. Say why you chose that output. Check with analyze_table that the gap is gone and that there is no new overlap.`,
  },
  {
    id: 'resolve-overlap', label: 'Resolve this overlap', hint: 'Proposes ways to make the rules not overlap, for you to choose.', places: ['overlap'], expects: 'choices',
    request: c => `Resolve this overlap in the decision table of ${c.q}. There is often more than one way: narrow one of the rules, merge them, or change the hit policy. Say what each way means for the result.`,
  },

  // ---------------------------------------------------------------- a FEEL expression
  {
    id: 'fix-expression', label: 'Fix this error', hint: 'Corrects the error in this expression only.', places: ['feel'], expects: 'proposal', when: c => !!c.t.issue,
    request: c => `Fix this error in the FEEL expression of ${c.q}: ${c.t.issue}\nSay what was wrong. Change only this expression.`,
  },
  {
    id: 'explain-expression', label: c => (c.t.feel?.selection ? 'Explain the selected part' : 'Explain this expression'), hint: 'Says in plain words what the FEEL does.', places: ['feel'], expects: 'explanation', when: c => !!c.t.feel?.text.trim(),
    request: c => `Explain ${c.t.feel?.selection ? 'the selected part of this FEEL expression' : 'this FEEL expression'} of ${c.q} in plain words, step by step. Give its value for the selected test case.`,
  },
  {
    id: 'simplify-expression', label: 'Rewrite more simply', hint: 'The same result, written in a way that is easier to read.', places: ['feel'], expects: 'proposal', when: c => !!c.t.feel?.text.trim(),
    request: c => `Rewrite ${c.t.feel?.selection ? 'the selected part of this FEEL expression' : 'this FEEL expression'} of ${c.q} more simply, with the same result for every input. Change only this expression, and check with run_tests that every test case gives the same result.`,
  },

  {
    id: 'describe-to-feel', label: 'Turn a description into FEEL', hint: `You write a sentence. ${chatName} writes the FEEL for this place only.`, places: ['cell', 'feel'], expects: 'proposal',
    input: { label: 'Say it in your own words', placeholder: 'For example: at least 18 and under 65' },
    request: c => (c.t.place === 'cell'
      ? `Write the FEEL for this cell of the decision table of ${c.q} from the description below. ${c.t.column?.part === 'input' ? 'An input cell is a unary test (for example >= 18, [18..65) or "Gold", "Silver").' : 'An output cell is a FEEL expression.'} Change only this cell (set_cell).`
      : `Write the FEEL for this expression of ${c.q} from the description below. Use the names that the expression can read. Change only this expression (${c.t.feel?.entry ? `set_expression with entry "${c.t.feel.entry}"` : c.t.feel?.path ? `set_expression with path "${c.t.feel.path}"` : 'set_expression'}).`),
  },
  // ---------------------------------------------------------------- the test rail
  {
    id: 'why-fail', label: 'Why did it fail?', hint: 'Finds out if the model or the test case is wrong.', places: ['case'], expects: 'explanation', when: failed,
    request: c => `Why does the test case "${caseOf(c)!.name}" fail? Use evaluate_case. Find out if the model or the test case is wrong, and say which of the two you would change and why. Do not propose a change yet.`,
  },
  {
    id: 'why-case-result', label: 'Why this result?', hint: 'Explains the results of this case, step by step.', places: ['case'], expects: 'explanation', when: c => !!caseOf(c) && !failed(c),
    request: c => `Explain the results of the test case "${caseOf(c)!.name}" step by step: for each decision the input values and the rule or the formula that gives its result. Use evaluate_case.`,
  },
  {
    id: 'fix-model', label: 'Fix the model so this case passes', hint: 'Changes the logic. The expected results stay as they are.', places: ['case'], expects: 'proposal', when: failed,
    request: c => `The test case "${caseOf(c)!.name}" fails, and its expected results are right. Change the model so that the case passes, with the smallest change that does it. Do not change the test case. Every other test case must still pass.`,
  },
  {
    id: 'fix-expectation', label: 'Fix the expectation instead', hint: 'Changes the expected results of the case. The model stays as it is.', places: ['case'], expects: 'proposal', when: failed,
    request: c => `The test case "${caseOf(c)!.name}" fails, and the model is right. Change the expected results of the case to what the model gives (update_test_case). Do not change the model. Say in one sentence why the new expectation is right for the business, or say so when it looks wrong.`,
  },
  {
    id: 'cases-near', label: 'Add cases near this one', hint: 'The same case with one value changed at a time, around the limits.', places: ['case'], expects: 'proposal', when: c => !!caseOf(c),
    request: c => `Write test cases near the case "${caseOf(c)!.name}": the same inputs with one value changed at a time, to just below and just above each limit that the model has for that value. Use evaluate_case to see the results. Propose the cases with propose_test_cases.`,
  },
  {
    id: 'missing-cases', label: 'Find missing cases', hint: 'Looks for rules and limits that no test case reaches.', places: ['rail'], expects: 'proposal', when: c => !!c.model && decisionsOf(c.model).length > 0,
    request: () => 'Find what the test cases do not test: rules that no case matches, limits without a case just below and just above, and decisions without an expected result. Use evaluate_case to see which rules each case matches. Propose the missing cases with propose_test_cases, and say what each one covers.',
  },
  {
    id: 'test-plan', label: 'Write a test plan', hint: 'A short plan: what to test, with which values, and why.', places: ['rail'], expects: 'explanation', when: c => !!c.model && decisionsOf(c.model).length > 0,
    request: () => 'Write a short test plan for this model: for each decision the limits and the combinations that matter, the cases that exist for them already, and the cases that are missing. Keep it to a list that a tester can follow. Do not propose the cases yet.',
  },

  // ---------------------------------------------------------------- data types
  {
    id: 'suggest-types', label: 'Suggest types from the inputs and tests', hint: 'Types, fields and allowed values that fit how the model uses its inputs.', places: ['types'], expects: 'proposal',
    request: () => 'Suggest data types for this model from its inputs and its tests (get_data_types): a type for each input data element that has none, fields for the structures, and allowed values where the rules or the test cases use a fixed list or a range. Propose the types with add_type and update_type, and set them on the elements with set_type.',
  },
  {
    id: 'add-allowed-values', label: 'Add allowed values', hint: 'Fixed lists and ranges for the types, from the rules and the test cases.', places: ['types', 'type'], expects: 'proposal',
    request: c => `Add allowed values to ${c.t.typeName ? `the data type "${c.t.typeName}"${''} and its fields` : 'the data types of this model'} where the model treats a value as one of a fixed list or as a range: look at the cells of the decision tables and at the values in the test cases (get_data_types). Propose them with update_type {allowedValues}. Leave a type open when the model does not limit it.`,
  },

  // ---------------------------------------------------------------- the wizard
  {
    id: 'fix-sidecar-problem', label: 'Fix this in the sidecar', hint: 'Corrects the sidecar so that this problem goes away.', places: ['wizardProblem'], expects: 'proposal',
    request: c => `Fix this problem of the wizard sidecar: ${c.t.issue}\nSay in one sentence what was wrong. Propose the fix with set_sidecar or remove_sidecar, and check it with validate_wizard first.`,
  },
  {
    id: 'explain-sidecar-problem', label: 'Explain this problem', hint: 'Says what the check means and how to fix it.', places: ['wizardProblem'], expects: 'explanation',
    request: c => `Explain this problem of the wizard sidecar in plain words: what it means, why the check reports it, and how to fix it.\n${c.t.issue}`,
  },
  {
    id: 'improve-wording', label: c => (many(c) ? 'Improve the wording of these parts' : 'Improve this wording'), hint: 'A shorter, clearer text for this part of the wizard.', places: ['wizardPart'], expects: 'choices',
    request: c => `Improve the wording of ${aboutParts(c)}. Write it for a person who fills in the wizard and does not know the model: short, plain, no jargon. Keep the meaning. ${howToSet(c)}`,
  },
  {
    id: 'shorten-wording', label: c => (many(c) ? 'Make these texts shorter' : 'Make this text shorter'), hint: 'The same meaning in fewer words.', places: ['wizardPart'], expects: 'choices',
    request: c => `Make the text of ${aboutParts(c)} shorter: about half as long, with the same meaning and the same facts. Keep links, numbers and names from the model as they are. ${howToSet(c)}`,
  },
  {
    id: 'ask-wizard-part', label: c => (many(c) ? 'Ask about these parts…' : 'Ask about this part…'), hint: 'Your own request about the picked parts of the wizard.', places: ['wizardPart'], expects: 'either',
    input: { label: 'Your request', placeholder: 'For example: add a help text that says where the user finds the amount.', long: true },
    request: c => `My request below is about ${aboutParts(c)}, as the preview shows it. Do what it asks. When it needs a change of the sidecar, propose it with set_sidecar or remove_sidecar on the paths below, and check it with validate_wizard first. Do not change the model unless the request asks for that.`,
  },
  {
    id: 'improve-all-wording', label: 'Improve the wording of the whole wizard', hint: 'Shorter, clearer texts for the people who fill in the wizard.', places: ['wizard'], expects: 'proposal', when: c => c.s.sidecar !== null,
    request: () => 'Improve the wording of the wizard sidecar: short and clear titles, labels, help texts and result messages in plain English, for a person who does not know the model. Keep the meaning and keep every key that refers to the model. Propose the change, and say in one or two sentences what you changed.',
  },
  {
    id: 'first-sidecar', label: c => (c.s.sidecar === null ? 'Write a first sidecar' : 'Write the sidecar again'), hint: 'Titles, labels, help texts and result texts from the model and a policy text.', places: ['wizard'], expects: 'proposal',
    input: { label: 'Policy text (optional)', placeholder: 'Paste the policy text here, so that the wording of the wizard follows it.', optional: true, long: true },
    request: c => `Write ${c.s.sidecar === null ? 'a first sidecar' : 'a new, full sidecar'} for the wizard of this model. Use the names and types of the model and the policy text that I give you for the wording: a title and an intro, a title for each step, a label and a help text for each field (with units where the text gives them), and a title and a message for each result. Keep every rule in the model. Propose it with propose_change {sidecar}. A text of more than 25,000 characters goes in parts, one call each, with "sidecarPart".`,
  },
];

export const actionById = (id: string) => ACTIONS.find(a => a.id === id);
export const labelOf = (s: State, a: CopilotAction, t: Target) => (typeof a.label === 'string' ? a.label : a.label(ctxOf(s, t)));

const companionEditActions = new Set(['tests-limits', 'write-examples', 'fix-expectation', 'cases-near', 'missing-cases', 'fix-sidecar-problem', 'improve-wording', 'shorten-wording', 'improve-all-wording', 'first-sidecar']);

/** The actions that fit a target, in the order of the menu. */
export function actionsFor(s: State, t: Target): CopilotAction[] {
  const c = ctxOf(s, t);
  if (!s.model && t.place !== 'canvas') return [];
  if (t.elementId && !c.el) return [];
  return ACTIONS.filter(a => !(chatHost.readOnlyCompanions && companionEditActions.has(a.id)) && a.places.includes(t.place) && (!a.when || a.when(c)));
}

// ------------------------------------------------------------------ what a request is about, as text

const GETS: Record<Place, string> = {
  node: 'this element as text, with its table or FEEL, the check of its table and the selected test case',
  importedNode: 'this imported element as text, with its table or FEEL, and the selected test case',
  nodes: 'the selected elements as text and the selected test case',
  canvas: 'the list of elements, the test results and the problems of the model',
  next: 'this element as text and the decisions that use it already',
  link: 'the two elements of the line as text',
  rule: 'this rule, the whole table and the selected test case',
  cell: 'this cell, its rule, the whole table and the error',
  column: 'this column with its type, its allowed values and the cells of the rules',
  table: 'the whole table with numbered rules, its check and the selected test case',
  gap: 'this gap with example input values, and the whole table',
  overlap: 'this overlap with its rules and example input values, and the whole table',
  feel: 'this expression, the selected part, its error and the element it belongs to',
  case: 'this test case with its inputs, its expected results and the results that the model gives',
  railColumn: 'this decision as text and its result in every test case',
  rail: 'every test case with its inputs and its result',
  types: 'the data types, the inputs that use them and the values in the test cases',
  type: 'this data type, where it is used and the values in the test cases',
  wizardProblem: 'this problem, the lines of the sidecar around it and the whole sidecar',
  wizardPart: 'the picked parts of the wizard with their text on the screen, their lines of the sidecar, the answers that lead to the page, and the whole sidecar',
  wizard: 'the sidecar, its problems and the names in the model',
};
const ANSWER: Record<Expects, string> = {
  explanation: 'The answer is an explanation. Nothing changes.',
  proposal: 'The change comes back as a proposal that you accept or reject.',
  choices: `${chatName} can give two or three ways. They come back as proposals, and you choose one.`,
  either: `${chatName} explains, and proposes a change when something is wrong.`,
};
/** The tooltip of an action: what Copilot does, what it gets, and what comes back. */
export const tipOf = (a: CopilotAction, t: Target) => `${a.hint} ${chatName} gets ${GETS[t.place]}. ${ANSWER[a.expects]}`;
export const answerNote = (expects: Expects) => ANSWER[expects];

const json = (v: unknown) => { try { return JSON.stringify(v); } catch { return String(v); } };
/** The example of a gap or an overlap. With a computed column it is not a set of inputs, and the lines say so. */
const exampleLines = (check: { exampleNote?: string }, example: unknown): string[] =>
  check.exampleNote ? [`  example values of the table columns: ${json(example)}`, `  ${check.exampleNote}`] : [`  example input values: ${json(example)}`];
const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
const policyHint = (t: DecisionTable) => { const h = HIT_POLICIES.find(x => x.value === t.hitPolicy); return h ? `${h.label}: ${h.hint}` : t.hitPolicy; };

/** One rule as lines: "when <input>: <cell>", "then <output>: <cell>". */
export function ruleLines(table: DecisionTable, r: number): string[] {
  const rule = table.rules[r];
  if (!rule) return [`  (rule ${r + 1} does not exist any more)`];
  const out: string[] = [];
  table.inputs.forEach((inp, i) => out.push(`  when ${inp.expression.text.trim() || `input ${i + 1}`}: ${rule.inputEntries[i]?.text.trim() || '-'}`));
  table.outputs.forEach((o, i) => out.push(`  then ${o.name ?? o.label ?? `output ${i + 1}`}: ${rule.outputEntries[i]?.text.trim() || '(empty)'}`));
  const note = rule.annotationEntries.filter(Boolean).join('; ');
  if (note) out.push(`  note: ${note}`);
  return out;
}

function typeLine(d: ItemDefinition, indent = '  '): string[] {
  const head = `${indent}${d.name}: ${d.components.length ? 'structure' : d.typeRef ?? 'Any'}${d.isCollection ? ' (a list)' : ''}${d.allowedValues?.text ? `, allowed values ${d.allowedValues.text}` : ''}`;
  return [head, ...d.components.flatMap(f => typeLine(f, indent + '  '))];
}
/** The values that the test cases give to each input, by path: "Applicant.age: 17, 18, 34". */
export function testValues(s: State, max = 8): string[] {
  const seen = new Map<string, Set<string>>();
  const walk = (path: string, v: unknown, depth: number) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 4) { for (const [k, x] of Object.entries(v)) walk(path + '.' + k, x, depth + 1); return; }
    if (!seen.has(path)) seen.set(path, new Set());
    seen.get(path)!.add(json(v));
  };
  for (const c of s.tests.cases) for (const [k, v] of Object.entries(c.inputs ?? {})) walk(k, v, 0);
  return [...seen].map(([path, values]) => `  ${path}: ${[...values].slice(0, max).join(', ')}${values.size > max ? `, … (${values.size} different values)` : ''}`);
}
function typesText(s: State, only?: string): string[] {
  const model = s.model!;
  const defs = model.itemDefinitions.filter(d => !only || d.name === only);
  const out: string[] = [defs.length ? (only ? 'The data type:' : 'Data types of the model:') : 'The model has no data types yet.', ...defs.flatMap(d => typeLine(d))];
  const users = model.drgElements.filter(e => 'variable' in e && (!only || e.variable.typeRef === only));
  if (users.length) out.push(only ? 'Used by:' : 'Elements and their types:', ...users.map(e => `  ${KIND_LABEL[e.kind].toLowerCase()} "${e.name}": ${('variable' in e && e.variable.typeRef) || 'no type'}`));
  const values = testValues(s);
  if (values.length) out.push('Values in the test cases:', ...values);
  return out;
}

/** The picked parts of a target: `parts`, or the one part of the older form (part, sidecarPath). */
function partsOf(t: Target): { path: string | null; text: string }[] {
  if (t.parts?.length) return t.parts;
  return [{ path: t.sidecarPath ?? null, text: t.part ?? '' }];
}
const many = (c: Ctx) => partsOf(c.t).length > 1;
/** "this part of the wizard: “How much?” (questions.amount.title)", or "these 3 parts of the wizard (listed below)". */
function aboutParts(c: Ctx): string {
  const parts = partsOf(c.t);
  if (parts.length > 1) return `these ${parts.length} parts of the wizard (listed below)`;
  const p = parts[0];
  return `this part of the wizard: ${c.t.parts ? `“${cut(p.text, 120)}”` : c.t.part}${p.path ? ` (${p.path})` : ''}`;
}
/** How to give the new text: on the path of each part, or as a new key for a text from the model. */
function howToSet(c: Ctx): string {
  const parts = partsOf(c.t);
  // a part that is a whole map (a block, a field, a question): its words are keys inside it, and its other keys stay
  const maps = c.s.sidecar !== null ? parts.filter(p => p.path && keyLines(c.s.sidecar!, p.path)?.map).map(p => p.path!) : [];
  if (maps.length) return `${maps.length > 1 ? 'Some parts are' : `“${maps[0]}” is`} a map of the sidecar, not one text: set only the text keys inside it (for example note, text, quote, caption, label, description, title or help) with set_sidecar on their own paths, and keep its other keys.`;
  if (parts.every(p => p.path)) {
    // a key of `fields` with a dot in it goes as a list, so that it stays one key
    const lists = parts.map(p => sidecarPathArg(p.path!)).filter(Array.isArray);
    const asList = lists.length ? ` Give the path of ${lists.map(l => `“${l[3]}”`).join(', ')} as a list, because the key has a dot in it: ${lists.map(l => JSON.stringify(l)).join(', ')}.` : '';
    return (parts.length > 1 ? 'Propose the new texts with set_sidecar on the path of each part, in one proposal.' : `Propose the new text with set_sidecar {path: ${JSON.stringify(sidecarPathArg(parts[0].path!))}}.`) + (parts.length > 1 ? asList : '');
  }
  return 'A text without a path comes from a name in the model now: add a text for it to the sidecar with set_sidecar (get_wizard_sidecar says where it goes), and do not rename anything in the model.';
}

/** What the request is about, for picked parts: each part with its text on the screen and its lines of the sidecar, then the route to the page. */
function partsText(s: State, t: Target): string[] {
  const parts = partsOf(t);
  const picked = !!t.parts?.length;
  const out: string[] = [!picked ? `One part of the wizard: ${t.part ?? ''}` : parts.length > 1 ? `${parts.length} parts of the wizard, picked in the preview:` : 'One part of the wizard, picked in the preview:'];
  parts.forEach((p, i) => {
    const n = parts.length > 1 ? `${i + 1}. ` : '';
    if (picked) out.push(`${n}Text on the screen: “${cut(p.text, 400)}”`);
    if (!p.path) { out.push(`   It comes from the model: ${t.source ?? 'a name in the model'}. The sidecar has no text for it yet.`); return; }
    const lines = s.sidecar !== null ? keyLines(s.sidecar, p.path) : null;
    if (lines?.exact) {
      out.push(`   Sidecar path: ${p.path}, ${lines.from === lines.to ? `line ${lines.from}` : `lines ${lines.from} to ${lines.to}`}:`, ...numberedLines(s.sidecar!, lines.from, lines.to).map(l => '   ' + l));
    } else {
      out.push(`   Sidecar path: ${p.path}. The sidecar does not have this key yet: the text on the screen is the default. Add the key to change the text.`);
      if (lines) out.push(`   The nearest key that it has: ${lines.path}, line ${lines.from}.`);
    }
  });
  if (t.route?.length) out.push('How the preview got to this page:', ...t.route.map(r => `  ${r}`));
  return out;
}

/** A few words for what a target is: "rule 3 of “Credit risk category”". Shown in the menu and in the answer panel. */
export function targetLabel(s: State, t: Target): string {
  const c = ctxOf(s, t);
  const name = c.el ? `“${nodeLabel(c.el)}”` : '';
  switch (t.place) {
    case 'importedNode':
    case 'node': return c.el ? `${thing(c)} ${name}` : 'the model';
    case 'nodes': return `${t.elementIds?.length ?? 0} selected nodes`;
    case 'canvas': return 'the whole model';
    case 'next': return `a new decision after ${name}`;
    case 'link': { const l = s.model ? linksOf(s.model).find(x => x.id === t.linkId) : undefined; const n = (id?: string) => { const x = findNode(s.model, id); return x ? `“${nodeLabel(x)}”` : 'a node'; }; return `the line from ${n(l?.source)} to ${n(l?.target)}`; }
    case 'rule': return `rule ${ruleNo(c)} of ${name}`;
    case 'cell': return `${t.rule !== undefined ? `rule ${ruleNo(c)}, ` : ''}column “${cut(colName(c.table, t.column), 30)}” of ${name}`;
    case 'column': return `column “${cut(colName(c.table, t.column), 30)}” of ${name}`;
    case 'table': return `the table of ${name}`;
    case 'gap': return `a gap in the table of ${name}`;
    case 'overlap': return `an overlap in the table of ${name}`;
    case 'feel': return `${t.feel?.selection ? 'the selected part of ' : ''}${t.feel?.where ?? 'the expression'} of ${name}`;
    case 'case': return `test case “${caseOf(c)?.name ?? ''}”`;
    case 'railColumn': return `the test results of ${name}`;
    case 'rail': return 'all test cases';
    case 'types': return 'the data types';
    case 'type': return `data type “${t.typeName}”`;
    case 'wizardProblem': return 'a problem of the wizard';
    case 'wizardPart': return (t.parts?.length ?? 0) > 1 ? `${t.parts!.length} parts of the wizard` : `the wizard: ${cut(t.part ?? '', 40)}`;
    case 'wizard': return 'the wizard';
  }
}

/** The block of the request that says exactly what it is about. The general context comes after it. */
export function focusText(s: State, t: Target): string {
  const c = ctxOf(s, t);
  const { model, el, table } = c;
  const out: string[] = ['This request is about:'];
  if (!model) return out.concat('No model is open.').join('\n');
  const name = (id?: string) => { const x = findNode(model, id); return x ? `"${nodeLabel(x)}"` : 'a node that does not exist any more'; };
  switch (t.place) {
    case 'importedNode':
    case 'node': {
      if (!el) break;
      out.push(`The ${thing(c)} ${c.q}. Its text is in the context below.`);
      if (t.place === 'importedNode') out.push('It belongs to an imported model and is read only in this model: explain it, but do not propose a change of it.');
      if (el.kind === 'textAnnotation') out.push('The note:', '"""', el.text, '"""');
      if (el.kind === 'knowledgeSource') out.push(`Knowledge source "${el.name}"${el.locationURI ? `, location ${el.locationURI}` : ''}${el.description ? `. Description: ${el.description}` : ''}`);
      if (el.kind === 'inputData') {
        const n = neighbours(model, el.id);
        out.push(`Read by: ${n.usedBy.map(x => `"${x.name}"`).join(', ') || 'nothing yet'}.`);
        const values = testValues(s).filter(l => l.trimStart().startsWith(el.name));
        if (values.length) out.push('Its values in the test cases:', ...values);
      }
      break;
    }
    case 'nodes': {
      const list = (t.elementIds ?? []).map(id => findNode(model, id)).filter((x): x is AnyNode => !!x);
      out.push(`${list.length} elements that the user selected on the Map: ${list.map(x => `"${nodeLabel(x)}"`).join(', ')}.`);
      for (const x of list.slice(0, 8)) out.push('', elementText(model, x));
      if (list.length > 8) out.push('', `(${list.length - 8} more: read them with get_element)`);
      break;
    }
    case 'canvas': {
      const by = (kind: string) => model.drgElements.filter(e => e.kind === kind).map(e => `"${e.name}"`).join(', ') || 'none';
      out.push(model.drgElements.length ? `The whole model "${model.name}".` : `The model "${model.name}". It is empty.`);
      if (model.drgElements.length) out.push(`Decisions: ${by('decision')}`, `Input data: ${by('inputData')}`, `Functions (BKM): ${by('bkm')}`, `Data types: ${model.itemDefinitions.map(d => d.name).join(', ') || 'none'}`);
      break;
    }
    case 'next': {
      if (!el) break;
      const n = neighbours(model, el.id);
      out.push(`A new decision that uses the ${thing(c)} ${c.q}. The user dragged a line out of this node to make the next one.`, `Used already by: ${n.usedBy.map(x => `"${x.name}"`).join(', ') || 'nothing'}.`);
      break;
    }
    case 'link': {
      const l = linksOf(model).find(x => x.id === t.linkId);
      if (!l) { out.push('A line that does not exist any more.'); break; }
      const kind = l.kind === 'information' ? 'information requirement (the end reads the result of the start)' : l.kind === 'knowledge' ? 'knowledge requirement (the end calls the start as a function)' : l.kind === 'authority' ? 'authority requirement (the start is the source of the rules of the end)' : 'association (a note)';
      out.push(`The line from ${name(l.source)} to ${name(l.target)} on the Map: an ${kind}.`);
      for (const id of [l.source, l.target]) { const x = findNode(model, id); if (x) out.push('', elementText(model, x)); }
      break;
    }
    case 'rule': case 'cell': {
      if (!table) break;
      if (t.rule !== undefined && t.rule >= 0) {
        out.push(`Rule ${ruleNo(c)} of the decision table of ${c.q} (${table.rules.length} rules, hit policy ${policyHint(table)}):`, ...ruleLines(table, t.rule));
        const trace = el ? resultOf(c)?.evaluation?.decisions[el.id]?.table : undefined;
        const tc = caseOf(c);
        if (trace && tc) out.push(`The selected test case "${tc.name}" ${trace.selectedRules.includes(t.rule) ? 'matches this rule, and the rule gives the result' : trace.matchedRules.includes(t.rule) ? 'matches this rule, but another rule gives the result' : 'does not match this rule'}.`);
        const overlaps = el ? tableCheck(model, el.id).overlaps.filter(o => o.rules.includes(t.rule!)) : [];
        for (const o of overlaps.slice(0, 4)) out.push(`The check of the table says: ${o.description}`);
      }
      if (t.place === 'cell' && t.column) {
        const cellText = t.rule !== undefined && t.rule >= 0 ? (t.column.part === 'input' ? table.rules[t.rule]?.inputEntries[t.column.index]?.text : t.column.part === 'output' ? table.rules[t.rule]?.outputEntries[t.column.index]?.text : table.rules[t.rule]?.annotationEntries[t.column.index]) : undefined;
        out.push(`The cell: ${t.rule !== undefined && t.rule >= 0 ? `rule ${ruleNo(c)}, ` : 'the head of '}${t.column.part} column ${t.column.index + 1} ("${colName(table, t.column)}")${cellText !== undefined ? `. Its text now: ${cellText.trim() || '(empty)'}` : ''}`);
        if (t.issue) out.push(`The error of the cell: ${t.issue}`);
      }
      break;
    }
    case 'column': {
      if (!table || !t.column) break;
      const { part, index } = t.column;
      const col = part === 'input' ? table.inputs[index] : part === 'output' ? table.outputs[index] : undefined;
      out.push(`The ${part} column ${index + 1} of the decision table of ${c.q}: "${colName(table, t.column)}"`);
      if (part === 'input' && table.inputs[index]) out.push(`  expression: ${table.inputs[index].expression.text.trim()}`, `  label: ${table.inputs[index].label ?? '(none)'}`, `  type: ${table.inputs[index].expression.typeRef ?? '(not set)'}`, `  allowed values: ${table.inputs[index].inputValues?.text ?? '(not set)'}`);
      if (part === 'output' && table.outputs[index]) out.push(`  type: ${table.outputs[index].typeRef ?? '(not set)'}`, `  allowed values: ${table.outputs[index].outputValues?.text ?? '(not set)'}`, `  default output: ${table.outputs[index].defaultOutputEntry?.text ?? '(none)'}`);
      if (col) out.push(`  cells of the rules: ${[...new Set(table.rules.map(r => (part === 'input' ? r.inputEntries[index]?.text : r.outputEntries[index]?.text)?.trim() || '-'))].slice(0, 30).join(' | ')}`);
      break;
    }
    case 'table':
      if (table) out.push(`The whole decision table of ${c.q}: ${table.rules.length} rules, ${table.inputs.length} input ${table.inputs.length === 1 ? 'column' : 'columns'}, hit policy ${policyHint(table)} The table with numbered rules is in the context below.`);
      break;
    case 'gap': {
      const check = el ? tableCheck(model, el.id) : undefined;
      const g = check?.gaps[t.gap ?? 0];
      if (!g || !table) { out.push('A gap that the check does not report any more.'); break; }
      out.push(`A gap in the decision table of ${c.q}: ${g.description}`, ...exampleLines(check!, g.example), `  input cells of one rule that covers it: ${gapCells(table, g).join(' | ')}`);
      break;
    }
    case 'overlap': {
      const check = el ? tableCheck(model, el.id) : undefined;
      const o = check?.overlaps[t.overlap ?? 0];
      if (!o || !table) { out.push('An overlap that the check does not report any more.'); break; }
      out.push(`An overlap in the decision table of ${c.q} (hit policy ${policyHint(table)}): ${o.description}`, `  the outputs of the rules ${o.conflict ? 'differ' : 'are the same'}`, ...exampleLines(check!, o.example));
      for (const r of o.rules) out.push(`Rule ${r + 1}:`, ...ruleLines(table, r));
      break;
    }
    case 'feel': {
      const f = t.feel;
      if (!f) break;
      out.push(`${f.where[0].toUpperCase()}${f.where.slice(1)} of ${c.q}:`, '```', f.text.trim() || '(empty)', '```');
      if (f.selection?.trim()) out.push('The part that the user selected:', '```', f.selection.trim(), '```');
      if (t.issue) out.push(`The error: ${t.issue}`);
      break;
    }
    case 'case': {
      const tc = caseOf(c), r = resultOf(c);
      if (!tc) { out.push('A test case that does not exist any more.'); break; }
      out.push(`The test case "${tc.name}" (${r?.pass === true ? 'passes' : r?.pass === false ? 'FAILS' : 'has no expected results'}). Its inputs, expected results and actual results are in the context below.`);
      break;
    }
    case 'railColumn': {
      if (!el) break;
      out.push(`The test results of the decision ${c.q}, case by case:`);
      s.tests.cases.slice(0, 40).forEach((tc, i) => {
        const r = s.results[i];
        const v = r?.evaluation?.decisions[el.id];
        const k = r?.checks[nodeLabel(el)];
        out.push(`  "${tc.name}": ${v ? show(v.value, 40) : r?.error ? 'error' : 'no result'}${k ? (k.pass ? ' (as expected)' : ` (expected ${show(k.expected, 40)})`) : ' (not checked)'}; inputs ${cut(json(tc.inputs), 200)}`);
      });
      if (!s.tests.cases.length) out.push('  There are no test cases yet.');
      break;
    }
    case 'rail': {
      out.push(`All ${s.tests.cases.length} test cases of the model:`);
      s.tests.cases.slice(0, 40).forEach((tc, i) => {
        const r = s.results[i];
        out.push(`  "${tc.name}": ${r?.pass === true ? 'passes' : r?.pass === false ? 'FAILS' : 'no expected results'}; inputs ${cut(json(tc.inputs), 200)}; expected ${cut(json(tc.expect), 160)}`);
      });
      if (s.tests.cases.length > 40) out.push(`  (${s.tests.cases.length - 40} more: get_model_xml gives the whole tests file)`);
      out.push(`Decisions: ${decisionsOf(model).map(d => `"${d.name}"`).join(', ') || 'none'}. Input data: ${inputsOf(model).map(i => `"${i.name}"`).join(', ') || 'none'}.`);
      break;
    }
    case 'types': out.push(...typesText(s)); break;
    case 'type': out.push(...typesText(s, t.typeName)); break;
    case 'wizardProblem': {
      out.push(`A problem that the check of the wizard reports: ${t.issue}`);
      if (t.line && s.sidecar) {
        const lines = s.sidecar.split('\n');
        const from = Math.max(0, t.line - 3), to = Math.min(lines.length, t.line + 2);
        out.push(`The sidecar around line ${t.line}:`, ...lines.slice(from, to).map((l, i) => `  ${from + i + 1}${from + i + 1 === t.line ? ' >' : '  '} ${l}`));
      }
      break;
    }
    case 'wizardPart': out.push(...partsText(s, t)); break;
    case 'wizard': out.push('The wizard of this model and its sidecar. They are in the context below.'); break;
  }
  if (out.length === 1) out.push('An element that does not exist any more.');
  return out.join('\n');
}

function howToAnswer(expects: Expects, ref: string): string {
  const withRef = `Pass requestRef "${ref}" in the call, so that the canvas can show which request the proposal answers.`;
  const lines = ['How to answer this request:'];
  if (expects === 'explanation') lines.push('- Answer with an explanation in a few short sentences or a short list. Do not propose a change for this request.');
  if (expects === 'proposal') lines.push('- Answer with one change: call propose_change' + (chatHost.readOnlyCompanions ? '' : ' (or propose_test_cases for test cases)') + '. Keep the change as small as the request asks. ' + withRef, '- Then say in one or two sentences what the proposal does.');
  if (expects === 'choices') lines.push('- When there is more than one good way, give two or three in ONE propose_change call: put them in "alternatives", each with a title, a description that says what it means for the user, and its own operations. The user sees them as choices and accepts one. With only one good way, propose that one. ' + withRef, '- Then say in one or two sentences how the choices differ.');
  if (expects === 'either') lines.push('- First say what you found, in a few short sentences or a short list.', '- Propose a change with propose_change only when something is wrong. ' + withRef);
  return lines.join('\n');
}

const isWizardPlace = (p: Place) => p === 'wizard' || p === 'wizardProblem' || p === 'wizardPart';
const noElement = (p: Place) => ['nodes', 'canvas', 'link', 'rail', 'types', 'type', 'wizard', 'wizardProblem', 'wizardPart'].includes(p);

/** A short random name for one request. The agent passes it back with its proposal. */
export const newRef = () => 'r' + Math.random().toString(36).slice(2, 8);

/**
 * The whole text for the agent: the request, the text that the user typed, what the request is about,
 * the context from the canvas, and how to answer. `request` replaces the ready-made request text when the user changed it.
 */
export function actionPrompt(s: State, a: CopilotAction, t: Target, typed = '', ref = 'r0', request?: string): string {
  const c = ctxOf(s, t);
  const parts = [(request ?? a.request(c)).trim()];
  if (typed.trim()) parts.push('"""\n' + typed.trim() + '\n"""');
  parts.push(focusText(s, t));
  const wizard = isWizardPlace(t.place);
  parts.push(contextText(s, { elementId: noElement(t.place) ? null : t.elementId, caseIndex: t.caseIndex, wizard, sidecarMap: t.place === 'wizardPart' }));
  parts.push(howToAnswer(a.expects, ref), HOW);
  if (wizard) parts.push(HOW_WIZARD);
  return parts.join('\n\n');
}
export const requestOf = (s: State, a: CopilotAction, t: Target) => a.request(ctxOf(s, t));

/** The targets of the current selection, for the Go to palette: what the user looks at now. */
export function selectionTargets(s: State): Target[] {
  const model = s.model;
  if (!model) return [];
  const out: Target[] = [];
  if (viewInUse(s.view) === 'wizard') { out.push({ place: 'wizard' }); return out; }
  if (s.showTypes) out.push({ place: 'types' });
  if (s.selectedLink) out.push({ place: 'link', linkId: s.selectedLink });
  if (s.selectedIds.length > 1) out.push({ place: 'nodes', elementIds: s.selectedIds });
  else if (s.selectedId && findNode(model, s.selectedId)) {
    out.push({ place: 'node', elementId: s.selectedId });
    if (exprOf(findNode(model, s.selectedId))?.kind === 'decisionTable') out.push({ place: 'table', elementId: s.selectedId });
  }
  if (s.tests.cases[s.caseIndex]) out.push({ place: 'case', caseIndex: s.caseIndex });
  out.push({ place: 'rail' }, { place: 'canvas' });
  if (!s.showTypes) out.push({ place: 'types' });
  return out;
}

/** Every action of a list of targets, without the same action twice. */
export function actionsForAll(s: State, targets: Target[]): { action: CopilotAction; target: Target }[] {
  const seen = new Set<string>();
  const out: { action: CopilotAction; target: Target }[] = [];
  for (const target of targets) for (const action of actionsFor(s, target)) {
    if (seen.has(action.id)) continue;
    seen.add(action.id);
    out.push({ action, target });
  }
  return out;
}
