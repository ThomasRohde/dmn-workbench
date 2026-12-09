/**
 * Ready-made requests, as MCP prompts. A host with an MCP server has no request buttons of its own, so the
 * client offers these: the user picks one, fills in the name, and the assistant starts with a good request.
 * Each text names the actions to use, and keeps the rule that a change is a proposal.
 */
export interface PromptInfo {
  name: string;
  title: string;
  description: string;
  /** The arguments, each with what it means. All are text. */
  args: { name: string; description: string; required: boolean }[];
  text(args: Record<string, string>): string;
}

const RULE = 'A change of the model is always a proposal. The user accepts or rejects it in DMN Workbench. After a proposal, say in one line what you proposed, and wait.';
const named = (value: string | undefined, fallback: string) => (value?.trim() ? `"${value.trim()}"` : fallback);

export const PROMPTS: PromptInfo[] = [
  {
    name: 'explain_decision', title: 'Explain a decision', description: 'Explain one decision of the open model in plain words, with its inputs and its rules.',
    args: [{ name: 'element', description: 'The name of the decision or BKM. Without it: what is selected in the workbench.', required: false }],
    text: a => `Explain ${named(a.element, 'the element that is selected in DMN Workbench (get_selection)')} of the open DMN model. Use get_element (and get_neighbourhood when the context matters). Say in plain words what it decides, what it reads, and what each rule or expression means. Use select to show the element. Do not propose a change.`,
  },
  {
    name: 'find_gaps', title: 'Find gaps and overlaps', description: 'Check a decision table for cases with no rule and cases with more than one rule, and propose a correction.',
    args: [{ name: 'element', description: 'The name of the decision with the table. Without it: every decision table of the model.', required: false }],
    text: a => `Check ${named(a.element, 'every decision table of the open DMN model (get_model_summary lists them)')} with analyze_table. For each gap and each overlap, say which input values it is about. Then propose rules that close the gaps and resolve the overlaps, with a test case for each new rule. Do not change the hit policy to hide an overlap. ${RULE}`,
  },
  {
    name: 'why_failed', title: 'Why did a test case fail?', description: 'Find out if the model or the test case is wrong, for a test case that fails.',
    args: [{ name: 'case', description: 'The name of the test case. Without it: every case that fails.', required: false }],
    text: a => `Find out why ${named(a.case, 'each failed test case (get_test_cases)')} of the open DMN model fails. Use evaluate_case to see the matched rules and the reasons. Say whether the model or the expectation is wrong, and why you think so. When the business rule is not clear, ask the user: do not change an expectation only to make the case pass. ${RULE}`,
  },
  {
    name: 'add_limit_tests', title: 'Add test cases for the limits', description: 'Propose test cases at the limits of the rules of a decision.',
    args: [{ name: 'element', description: 'The name of the decision.', required: true }],
    text: a => `Propose test cases for the limits of ${named(a.element, 'the selected decision')} of the open DMN model. Read it with get_element and the existing cases with get_test_cases. For each limit in a rule (for example ">= 720"), add cases just below, at and just above it. Take each expected value from the rule, and check the inputs with evaluate_case first. Use propose_test_cases. ${RULE}`,
  },
  {
    name: 'build_model', title: 'Build a model from a policy text', description: 'Propose decisions, tables, data types and test cases from the text of a policy or a set of business rules.',
    args: [{ name: 'policy', description: 'The text of the policy.', required: true }],
    text: a => `Read and follow the skill policy-to-dmn. Build a DMN model in DMN Workbench from this policy text. First call get_model_summary to see what is open. Show the list of the clauses and the scope first. Then propose the map and the data types, then the logic of each decision with its test cases, in small proposals. Give each rule its source, and mark each assumption. Check each table with analyze_table, and end with the coverage report. ${RULE}\n\nThe policy text:\n\n${a.policy ?? ''}`,
  },
  {
    name: 'check_coverage', title: 'Check the coverage of the policy', description: 'Report the rules with no test case, the rules with no source, the assumptions, and where each clause is in the model.',
    args: [],
    text: () => `Check the coverage of the policy in the open DMN model. Call get_coverage. Report in this order: how many rules have a source and a test case; each rule that no test case reaches; each rule with no source; each assumption; each decision with no expected result; the test cases with a warning; and a short table of the sources (clause, where it is in the model, its test cases). Say what you would do first. Do not propose a change yet. ${RULE}`,
  },
  {
    name: 'write_wizard', title: 'Write the wizard of the model', description: 'Write or improve the wizard sidecar, so that the model becomes a questionnaire for people.',
    args: [],
    text: () => `Read and follow the skill wizard-sidecar: its table says which key gives what the user wants. Write or improve the wizard sidecar of the open DMN model. Call get_wizard_sidecar first: it gives the text, the mode, the problems, the names of the model and the format. Write for the person who answers. Check your text with validate_wizard before you propose it. A text of more than 25,000 characters goes in parts, one call each, with "sidecarPart". ${RULE}`,
  },
];
