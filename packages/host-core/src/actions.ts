/**
 * The actions that an assistant sees. A host gives this list to its assistant (the Copilot canvas, an MCP server).
 * The work of each action is done by the workbench server: see `Workbench.actions` in server.ts.
 */
import { WIZARD_TARGETS } from '@dmn-workbench/wizard/targets';

/** What an assistant must know about an action. */
export interface ActionInfo {
  name: string;
  /** Build, Check, Test or Explain. */
  group: string;
  description: string;
  /** JSON Schema of the input. An action without it takes no input. */
  inputSchema?: Record<string, unknown>;
}

/** An action that a host can run. */
export interface Action extends ActionInfo {
  run(input?: unknown): Promise<unknown>;
}

export const text = { type: 'string' };
// Each part of a schema says its type, and one type only: a value with more than one form is an "anyOf" of the
// forms. Some clients do not read a list of types or a part with no type (a test keeps this).
const cellText = { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }] };
const cells = (description: string) => ({ description, anyOf: [{ type: 'array', items: cellText }, { type: 'object', additionalProperties: cellText }] });
const jsonValue = { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'array' }, { type: 'object' }, { type: 'null' }] };
const sidecarPath = { anyOf: [{ type: 'string' }, { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'integer' }] } }] };
const elementRef = { ...text, description: 'Name or id of a decision, BKM, input data or decision service, for example "Credit risk category". An element of an imported model has a qualified name, for example "rates.Base rate".' };
const caseShape = {
  type: 'object',
  properties: {
    name: { ...text, description: 'A short name that says what the case tests, for example "Score at limit 620".' },
    description: { ...text, description: 'Optional: why this case exists.' },
    inputs: { type: 'object', description: 'A value for each input data element, by its name. A structure is an object with the field names of its type, for example {"Applicant": {"age": 34, "credit score": 668}}. Dates are ISO text ("2026-01-31").' },
    expect: { type: 'object', description: 'The expected result of each decision that the case checks, by decision name, for example {"Pre-approval": "Approved"}. Decisions that are not listed are not checked. A number is compared at the precision you write (1100.26 accepts 1100.2567).' },
  },
  required: ['name', 'inputs'],
};
const sidecarPart = {
  type: 'object',
  description: 'Only for a long sidecar text (more than about 25,000 characters): the text comes in parts, one call each, because a host can refuse a large input of one call. Give the number of this part and the number of all parts, for example {"part": 1, "parts": 4}, and the lines of this part in "sidecar". Each part has whole lines, in order; the workbench joins them. The answer to each part but the last says which part to send next. Nothing happens until the last part comes.',
  properties: { part: { type: 'integer', minimum: 1, description: 'The number of this part, from 1.' }, parts: { type: 'integer', minimum: 1, maximum: 50, description: 'The number of all parts (at most 50).' } },
  required: ['part', 'parts'],
};
const requestRef = { ...text, description: 'When the request from the workbench names a requestRef (for example "r4k2x9"), pass it here. The workbench then shows which request the proposal answers.' };
const OPERATIONS =
  'add_rule {decision, when: [one unary test text for each input column, "-" for any] or {"<input expression>": text}, then: [one FEEL text for each output column], note?, source?, index? (1-based position)}; ' +
  'update_rule {decision, rule (1-based), when?, then?, note?, source?}; set_cell {decision, rule, column (number from 1 inside its part, or the input expression or output name), part?: input|output|annotation, text} changes ONE cell and nothing else; ' +
  'remove_rule {decision, rule}; duplicate_rule {decision, rule}; move_rule {decision, rule, to (new position, 1-based)}; ' +
  'set_column {decision, column, part?, expression? (input), label? (input: a short label shown for the column), name? (output or note column), typeRef?, allowedValues? (unary tests text, "" removes them), defaultOutput? (output)}; set_hit_policy {decision, hitPolicy?: UNIQUE|FIRST|PRIORITY|ANY|COLLECT|RULE ORDER|OUTPUT ORDER, aggregation?: SUM|MIN|MAX|COUNT (only with COLLECT: the table then gives one number and not a list; "" removes it)}; ' +
  'set_table {element, hitPolicy?, aggregation? (SUM|MIN|MAX|COUNT, only with COLLECT), inputs: [{expression (FEEL), label?, typeRef?}], outputs: [{name?, typeRef?}], rules: [{when: [...], then: [...], note?, source?}]} replaces the logic of a decision or BKM with a decision table; ' +
  'set_expression {element, text (FEEL), entry?, path?} replaces the logic with one FEEL expression. With "entry" (the name of an entry of a boxed context, "result" for the last one) or "path" (as in the request, for example "entry0/body") it changes only that one expression inside a boxed expression; ' +
  'add_element {kind: decision|inputData|bkm|knowledgeSource, name, typeRef?, description?, question? (decisions), requires?: [names of the elements it reads or calls], usedBy?: [names], expression?: FEEL text, parameters?: [{name, typeRef}] (BKM), source? (decision, BKM), address? and version? (knowledge source: the web address of the document and which version of it, for example "consolidated text of 25 July 2023")}; ' +
  'add_input {name, typeRef?, description?, usedBy?: [names of the decisions that read it]} adds an input data element with a type (make the type first with add_type when it is new); ' +
  'add_requirement {element, requires}; remove_element {element}; rename_element {element, name} (also renames it in FEEL and in the tests); set_type {element, typeRef}; set_description {element, description?, question?} sets the description of an element and the question of a decision: give at least one of the two ("" removes it); ' +
  'set_source {element, rule? (1-based), source or sources} sets where a rule (with "rule") or a decision or BKM (with no "rule") comes from. A source is a text (the clause, for example "Art. 16(b)") or {clause, document? (the name of a knowledge source of the model), href? (a web address that opens the clause), quote? (the words of the text)}; "sources" is a list of them, and an empty list removes the sources. The workbench writes the clause as the mark at the start of the note of the rule ("Art. 16(b): ...") or as a line "Source: ..." in the description, and keeps the document, the address and the quote as data in the file. The same "source" field works in add_rule, update_rule, the rules of set_table and add_element; ' +
  'set_boxed {element, kind (conditional, filter, for, some, every), path?, variable?, if?, then?, else?, in?, match?, return?, satisfies?} makes a boxed conditional, filter or loop the logic of the element, or the part at "path". Each box takes FEEL text: "if", "then" and "else" for a conditional; "in" and "match" for a filter (in "match", "item" is one item, and a field of an item is a name with nothing in front); "in" and "return" for a for; "in" and "satisfies" for a some or an every. "variable" is the name of one item in a loop. A box that is not named stays as it is. Change one box later with set_expression and "path": if, then, else, in, match, return or satisfies; ' +
  'set_document {element (a knowledge source), address?, version?} sets the web address and the version of the document that a knowledge source stands for ("" removes it); ' +
  'add_annotation {text, attachTo?: [names of the elements that the note is about], position?: right|left|above|below (side of the first element, default right) or {x, y}} adds a note (a DMN text annotation) to the diagram, with a line to each element; the text is Markdown (headings, **bold**, lists, links, `code`) and the Map shows it formatted, so keep it short; it explains something to the reader and changes no result; update_annotation {annotation (the id of the note, or its text), text}; remove_annotation {annotation}; ' +
  'add_type {name, typeRef? (base type: number, string, boolean, date, ...), allowedValues? (unary tests text, for example "\\"Low\\", \\"Medium\\", \\"High\\"" or ">= 18"), isCollection?, fields?: [{name, typeRef, allowedValues?}]}; update_type {name, typeRef?, allowedValues? ("" removes them), isCollection?, fields?: [{name, typeRef?, allowedValues?}] (adds a field or changes the field with that name), removeFields?: [names], renameFields?: [{from, to, allowUnsure?}] (the new name also goes to the FEEL text and the test cases that use the field; when a use cannot be changed for sure, the rename is refused with the names of the elements, unless allowUnsure is true)}; remove_type {name}; ' +
  'add_test_case {name, inputs: {inputName: value}, expect: {decisionName: value}, description?}; update_test_case {name, inputs?, expect?, description?, newName?}; remove_test_case {name}; ' +
  'set_sidecar {path, value} sets one value of the wizard sidecar, for example {path: ["steps", 0, "fields", "monthly income", "label"], value: "Income per month"} or {path: "presentation.title", value: "Loan check"} (a value can be text, a number, true, false, a list or a map); remove_sidecar {path} removes a key or a list entry of the sidecar; ' +
  'add_import {file (path of a .dmn file from the workspace root, see list_imports), name? (default: from the name of that model)} imports another model: its elements then have qualified names such as rates.Base rate, usable in the same proposal (add_requirement {element: "Price", requires: "rates.Base rate"}, then use rates.Base rate in the FEEL); ' +
  'rename_import {import, name} (also renames the qualified names in FEEL, in types and in the tests); remove_import {import, removeUses?: true} (refused while its elements are used, unless removeUses is true). ' +
  'An operation with a field that is not named here is refused, and so is the whole proposal: use only these fields.';

export const ACTIONS: ActionInfo[] = [
  // ---- read the state
  { name: 'get_model_summary', group: 'Explain', description: 'Start here. Describes the DMN model that is open in the workbench: every decision, input data, BKM and data type, the notes on the diagram (kind textAnnotation, with the elements each one is attached to), the models it imports (with the qualified names of their elements), how they connect, the problems the engine found, and pass or fail of every test case. Includes changes that are not saved yet.' },
  { name: 'get_selection', group: 'Explain', description: 'Returns what the user has selected in the workbench: the element (with its full decision table or FEEL expression) and the test case (inputs, expected results and the values the engine gave). Use it when the user says "this decision", "this table" or "this case". While the Wizard view is open, "wizard" says what it shows: the page of the preview, the parts that the user picked there (each with its sidecar path, its text on the screen, and its lines of the sidecar with their numbers), the answers that lead to the page, and the key at the cursor of the sidecar text. Use it when the user says "this text", "this question" or "this part of the wizard".' },
  { name: 'get_element', group: 'Explain', description: 'Returns one element in full: its type, what it reads, calls and is used by, the notes that are attached to it, and its logic both as readable text (a decision table with numbered rules, FEEL, or a boxed expression) and as data. For a boxed conditional, filter, for, some or every, "boxed" has each part with its role and its FEEL text (for example "in" and "match" of a filter, or "if", "then" and "else"), and "xml" has the XML of that expression only. Use it before you explain or change an element.', inputSchema: { type: 'object', properties: { element: elementRef }, required: ['element'] } },
  { name: 'get_neighbourhood', group: 'Explain', description: 'Returns one element with the elements around it: what it reads and calls (towards the inputs) and what uses it (towards the final decisions), each with its logic as text, plus its knowledge sources and notes. Use it before you explain how elements work together, split a decision, suggest a type for an input, or add the next decision.', inputSchema: { type: 'object', properties: { element: elementRef, depth: { type: 'integer', minimum: 1, maximum: 3, description: 'How many steps to go in each direction. Default 1.' } }, required: ['element'] } },
  { name: 'get_rule', group: 'Explain', description: 'Returns one rule of a decision table: each input cell with its column expression and type, each output cell, the note, the problems of its cells, the overlaps that the rule is part of, and the test cases that match it (with the reason in plain English). Use it when the request is about one rule.', inputSchema: { type: 'object', properties: { element: elementRef, rule: { type: 'integer', minimum: 1, description: 'Rule number, from 1.' } }, required: ['element', 'rule'] } },
  { name: 'get_data_types', group: 'Explain', description: 'Returns the data types of the model (base type, allowed values, fields), the type of every element, the elements without a type, the values that the test cases give to each input and field, and the values that the decision tables compare with. Use it before you suggest types or allowed values.' },
  { name: 'get_test_cases', group: 'Test', description: 'Returns the test cases with their inputs, their expected results, pass or fail, and the values that the model gives. Give "names" to get only some cases. Use it before you write a test plan, look for missing cases or change an expectation.', inputSchema: { type: 'object', properties: { names: { type: 'array', items: text, description: 'Optional: names of the cases to return. Default: all.' } } } },
  { name: 'get_coverage', group: 'Test', description: 'Returns the coverage of the model in one answer: for each rule of each decision table (also of a table in a BKM) its note, its source and the test cases that reach it; for each decision and BKM its source and the test cases that expect a value for it; "sources" on a rule or an element when the model has source data for it (each with clause, document, documentVersion, href and quote, as far as they are given); the short lists rulesWithNoTest, decisionsWithNoExpectation, rulesWithNoSource, assumptions (a note that starts with "Assumption:") and elementsWithNoSource; "sources": each reference with the rules, elements and test cases that carry it, and its document and web address when the source data has them; "documents": each knowledge source with its address and its version; and the count of the test cases with a warning. Give "element" for one decision or BKM. Use it for a coverage report, to find rules with no test, and to answer "where is this clause in the model?".', inputSchema: { type: 'object', properties: { element: { ...text, description: 'Optional: the name or id of one decision or BKM. Default: the whole model.' } } } },
  { name: 'get_model_xml', group: 'Explain', description: 'Returns the DMN 1.6 XML and the tests YAML of the open model as they are in the workbench now, including unsaved changes. Use it only when you need the raw files, for example to rewrite a boxed expression.' },
  { name: 'list_imports', group: 'Explain', description: 'Lists the models that the open model imports: the name of each import, its file and namespace, if it is loaded, its elements with their qualified names (for example rates.Base rate), its data types (rates.tCustomer), and where the model uses them. Also lists the other .dmn files of the workspace that could be imported. Imported elements are read only: to change one, open its own model with open_file. Use get_element with a qualified name to read an imported element.' },
  { name: 'list_models', group: 'Build', description: 'Lists the .dmn files in the workspace and says which have a tests file next to them.' },
  { name: 'create_model', group: 'Build', description: 'Makes a new, empty model in a new .dmn file of the workspace, and opens it. Give the path from the workspace root and the name of the model. The user sees a message with the name of the new file. A file that exists is never replaced: the action then fails and changes nothing. When the open model has unsaved changes, or a proposal waits for the user, the file is made but not opened, the open model stays as it is, and the answer says what to do (opened: false). The answer has the path, the name and the namespace of the new model. Then build the model with propose_change.', inputSchema: { type: 'object', properties: { path: { ...text, description: 'Path of the new .dmn file, relative to the workspace root, for example "examples/workload-placement.dmn". Folders that do not exist are made. ".dmn" is added when it is missing.' }, name: { ...text, description: 'The name of the model. Left out: the file name without ".dmn".' }, open: { type: 'boolean', description: 'false: make the file but do not open it. Left out: open it.' } }, required: ['path'] } },
  { name: 'open_file', group: 'Build', description: 'Opens a .dmn file of the workspace in the workbench. Refused when the open model has unsaved changes: ask the user to save first.', inputSchema: { type: 'object', properties: { path: { ...text, description: 'Path of the .dmn file, relative to the workspace root, for example "models/loan.dmn".' } }, required: ['path'] } },
  { name: 'select', group: 'Explain', description: 'Selects an element and/or a test case in the workbench, or shows a key of the wizard sidecar, so that the user sees what you talk about. It changes nothing in the model or the sidecar. With "sidecarPath" the Wizard view opens, shows the lines of the key, and picks its part in the preview when the page of the preview shows it. It never changes the answers of the user or the page: when the page does not show the key, a note offers the user to go there. The answer has the lines of the key and "shownInPreview".', inputSchema: { type: 'object', properties: { element: elementRef, testCase: { ...text, description: 'Name of a test case.' }, sidecarPath: { ...sidecarPath, description: 'A key of the wizard sidecar, as a text ("questions.amount.title", "steps[0].fields.age.label") or as a list (["steps", 0, "title"]). get_selection and get_wizard_sidecar give the paths.' } } } },

  // ---- check
  { name: 'validate_model', group: 'Check', description: 'Checks the whole model: FEEL syntax, unknown names, broken links, loops, table shape, plus the gap and overlap check of every decision table, input data that no decision reads, and decisions without logic. Returns a list of problems in plain English with the element and table cell. The list covers the imported models too: such a problem has "importedModel" with the name of the import. "typeWarnings" lists the places where the types surely do not fit (a number that is compared with a string, a field that the type does not have): they are warnings, the model still runs, and FEEL gives null there.' },
  { name: 'analyze_table', group: 'Check', description: 'Gap and overlap check of one decision table. Returns status (complete, problems or unknown), a note when rules match together and the hit policy allows it (FIRST, PRIORITY, COLLECT, RULE ORDER, OUTPUT ORDER, and ANY when the rules give the same output: allowedOverlaps is the number of such groups of rules, and the summary is then "No gaps. Overlaps are allowed" and not "No gaps or overlaps"), each gap (input values that no rule covers) and each overlap (input values that more than one rule covers, with the rule numbers and whether the outputs differ), all with an example. An example gives one value for each column of the table. A count is never below 0 in an example. When a column is computed (for example count(Fleet.vehicles), or the result of another decision), the example is in exampleColumnValues, not exampleInputs: computedColumns names those columns, and their values are not inputs for evaluate_case. Find inputs that give these values, and check with evaluate_case that no rule matches. To fix a gap or overlap, call propose_change with add_rule or update_rule.', inputSchema: { type: 'object', properties: { element: elementRef }, required: ['element'] } },

  // ---- test
  { name: 'run_tests', group: 'Test', description: 'Runs all test cases of the open model on the engine. Returns pass or fail for each case, and expected and actual values for the failures.' },
  {
    name: 'evaluate_case', group: 'Test',
    description: 'Evaluates the model for one set of input values and explains the result. Give "testCase" (the name of an existing case) or "inputs" (new values). For every decision it returns the value, the matched rules of its decision table with the reason in plain English, the BKM calls with arguments and results, and problems. Use it to answer "why this result?", to see why a case fails, and to find the expected values before you write a test case. It changes nothing.',
    inputSchema: { type: 'object', properties: { testCase: { ...text, description: 'Name of an existing test case.' }, inputs: caseShape.properties.inputs, decisions: { type: 'array', items: text, description: 'Optional: names of the decisions to return. Default: all.' } } },
  },
  {
    name: 'evaluate_cases', group: 'Test',
    description: 'Evaluates many rows of input values in one call and compares each row with its expected results. Use it to check the model against a data set, for example records of real decisions. It reads the open model with its unsaved changes, changes nothing, and does not touch the saved test cases. Each row has its own id; two rows with the same inputs are two results. The answer has the counts (evaluated, matches, mismatches, errors, rows with no expectation) and, for each row that does not match, the id with the expected and the actual value of each decision. For the rules behind one row, call evaluate_case with its inputs. At most 5000 rows in one call, and at most 500 rows in one answer: read the rest with "offset".',
    inputSchema: {
      type: 'object',
      properties: {
        cases: {
          type: 'array', minItems: 1, maxItems: 5000,
          items: {
            type: 'object',
            properties: {
              id: { anyOf: [{ type: 'string' }, { type: 'number' }], description: 'Your id of the row, for example the row number of the data set. The answer names the row by it.' },
              inputs: caseShape.properties.inputs,
              expect: { type: 'object', description: 'Optional: the expected result by decision name, for example {"Pre-approval": "Approved"}. A number is compared at the precision you write. Without it the row is evaluated and counted as "no expectation".' },
            },
            required: ['id', 'inputs'],
          },
        },
        decisions: { type: 'array', items: text, description: 'Optional: names of the decisions whose values the answer gives for each listed row. A decision of an imported model has its qualified name, for example "rates.Base rate". Default: the decisions with an expectation in the row, or all decisions for a row with no expectation.' },
        include: { type: 'string', enum: ['failures', 'all'], description: '"failures" (default): list only the rows that do not match or that have an error. "all": list every row.' },
        offset: { type: 'integer', minimum: 0, description: 'Skip this many listed rows. Use it to read the next part of a long list.' },
        limit: { type: 'integer', minimum: 1, maximum: 500, description: 'The most rows in the answer. Default 200.' },
      },
      required: ['cases'],
    },
  },
  {
    name: 'propose_test_cases', group: 'Test',
    description: 'Proposes new test cases, or new content for existing cases with the same name. The workbench shows them as a proposal; they are part of the tests only after the user accepts. The answer says what the model gives for each case now, so you see at once if a case would pass. Good cases test the limits: a value exactly at each limit of a rule, one just below and one just above.',
    inputSchema: { type: 'object', properties: { title: { ...text, description: 'A few words, for example "Test cases for the score limits".' }, description: { ...text, description: 'One or two plain sentences for the user.' }, cases: { type: 'array', items: caseShape, minItems: 1 }, requestRef }, required: ['cases'] },
  },

  // ---- build
  {
    name: 'propose_change', group: 'Build',
    description: 'The only way to change the model, the tests or the wizard sidecar. Never edit the .dmn, .tests.yaml or .wizard.yaml files yourself while the workbench is open. The workbench shows your change as a proposal in a different colour. The model does not change until the user accepts it. The answer lists the changes, the operations that changed nothing ("operationsWithoutEffect"), the problems of the proposed model, the gap and overlap status of each changed table, the test results with the change, and a review against the test cases as they were (results that change, expected values that change, errors, and cases just below, on and just above each number limit that the change moves: check them against the policy). Use small operations when you can, and the smallest one that does the job: set_cell for one cell, set_expression for one expression, update_rule for one rule. Use "dmn" (the full new DMN XML) only for large changes such as a new model from a policy text. When there is more than one good way to do what the user asks, give two to four in "alternatives": the user sees them as choices, looks at each one and accepts one. A new proposal replaces a proposal that is still waiting. Call get_proposal_status later to see if the user accepted.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { ...text, description: 'A few words: what the change is, for example "Refer scores of exactly 620".' },
        description: { ...text, description: 'One or two plain sentences for the user: what changes and why.' },
        operations: {
          type: 'array',
          description: 'Operations, applied in order. Each is an object with "op" and its fields. All FEEL goes in as text: a string value needs its quotes ("\\"High\\""). ' + OPERATIONS,
          items: {
            type: 'object',
            properties: {
              op: { type: 'string', enum: ['add_rule', 'update_rule', 'set_cell', 'remove_rule', 'duplicate_rule', 'move_rule', 'set_column', 'set_hit_policy', 'set_table', 'set_expression', 'set_boxed', 'add_element', 'add_input', 'add_requirement', 'remove_element', 'rename_element', 'set_type', 'set_description', 'set_source', 'set_document', 'add_annotation', 'update_annotation', 'remove_annotation', 'add_type', 'update_type', 'remove_type', 'add_test_case', 'update_test_case', 'remove_test_case', 'set_sidecar', 'remove_sidecar', 'add_import', 'rename_import', 'remove_import'] },
              decision: { ...text, description: 'Name of the decision or BKM that has the decision table (rule operations).' },
              element: { ...text, description: 'Name of the element to change.' },
              rule: { type: 'integer', minimum: 1, description: 'Rule number, from 1.' },
              when: cells('Input cells: an array in column order, or an object by input expression.'),
              then: { ...cells('Output cells: an array in column order, or an object by output name. set_boxed with kind conditional: the result when the test is true, as FEEL text.'), anyOf: [...cells('').anyOf, { type: 'string' }] },
              column: { anyOf: [{ type: 'integer', minimum: 1 }, { type: 'string' }], description: 'set_cell and set_column: the column, as its number from 1 inside its part, or as the input expression or the output name.' },
              part: { type: 'string', enum: ['input', 'output', 'annotation'], description: 'set_cell and set_column: the part of the table that the column is in. Default: found by the column name.' },
              attachTo: { type: 'array', items: text, description: 'add_annotation: the names of the elements that the note is about. The note goes next to the first one.' },
              annotation: { ...text, description: 'update_annotation and remove_annotation: the id of the note, or its text.' },
              position: { anyOf: [{ type: 'string', enum: ['right', 'left', 'above', 'below'] }, { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] }], description: 'add_annotation: where the note goes: "right" (default), "left", "above" or "below" of the first element, or {x, y} on the diagram.' },
              to: { type: 'integer', minimum: 1, description: 'move_rule: the new position of the rule, from 1.' },
              entry: { ...text, description: 'set_expression: the name of one entry of a boxed context. Only that entry changes.' },
              variable: { ...text, description: 'set_boxed with kind for, some or every: the name of one item of the list. Default: item.' },
              if: { ...text, description: 'set_boxed with kind conditional: the test, as FEEL text.' },
              else: { ...text, description: 'set_boxed with kind conditional: the result when the test is not true, as FEEL text.' },
              in: { ...text, description: 'set_boxed with kind filter, for, some or every: the list, as FEEL text.' },
              match: { ...text, description: 'set_boxed with kind filter: the test for one item, as FEEL text.' },
              return: { ...text, description: 'set_boxed with kind for: the value for one item, as FEEL text.' },
              satisfies: { ...text, description: 'set_boxed with kind some or every: the test for one item, as FEEL text.' },
              allowedValues: { ...text, description: 'Unary tests text, for example "\\"Low\\", \\"High\\"" or "[0..100]".' },
              note: text, name: text, kind: text, typeRef: text, hitPolicy: text, label: text,
              aggregation: { type: 'string', enum: ['SUM', 'MIN', 'MAX', 'COUNT', ''], description: 'set_table, set_hit_policy: only with the hit policy COLLECT. The table then gives one number and not a list. "" removes it.' },
              text: { ...text, description: 'set_expression, set_cell, add_annotation and update_annotation: the new text. Not for set_description: that one takes "description" and "question".' },
              description: { ...text, description: 'set_description, add_element, add_input: the description of the element ("" removes it). add_test_case, update_test_case: why the case exists.' },
              question: { ...text, description: 'set_description, add_element: the question that a decision answers ("" removes it).' },
              source: { anyOf: [{ type: 'string' }, { type: 'object' }, { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'object' }] } }], description: 'set_source, add_rule, update_rule, add_element: where the rule or the element comes from. A text (the clause, for example "Art. 16(b)"), or {clause, document?, href?, quote?}, or a list of these. "document" is the name of a knowledge source of the model.' },
              sources: { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'object' }] }, description: 'set_source: a list of sources, each a text or {clause, document?, href?, quote?}. An empty list removes the sources.' },
              address: { ...text, description: 'set_document, add_element with kind knowledgeSource: the web address of the document (http:// or https://). "" removes it.' },
              version: { ...text, description: 'set_document, add_element with kind knowledgeSource: which version of the document the model follows, for example "consolidated text of 25 July 2023". "" removes it.' },
              requires: { anyOf: [{ type: 'string' }, { type: 'array', items: text }], description: 'add_requirement: the name of the element that "element" reads or calls. add_element: a list of such names.' },
              usedBy: { type: 'array', items: text, description: 'add_element, add_input: the names of the elements that read or call the new element.' },
              expression: { ...text, description: 'add_element: the FEEL expression of the new decision or BKM. set_column: the new expression of an input column.' },
              parameters: { type: 'array', description: 'add_element with kind bkm: the parameters, each {name, typeRef?}.', items: { type: 'object', properties: { name: text, typeRef: text }, required: ['name'] } },
              index: { type: 'integer', minimum: 1, description: 'add_rule: the position of the new rule, from 1. Default: at the end.' },
              inputs: { anyOf: [{ type: 'array', items: { type: 'object' } }, { type: 'object' }], description: 'set_table: the input columns, each {expression, label?, typeRef?}. add_test_case, update_test_case: a value for each input data element, by name.' },
              outputs: { type: 'array', items: { type: 'object' }, description: 'set_table: the output columns, each {name?, typeRef?}.' },
              rules: { type: 'array', items: { type: 'object' }, description: 'set_table: the rules, each {when: [...], then: [...], note?, source?}.' },
              expect: { type: 'object', description: 'add_test_case, update_test_case: the expected result of each decision that the case checks, by decision name.' },
              newName: { ...text, description: 'update_test_case: a new name for the case.' },
              defaultOutput: { ...text, description: 'set_column: the default value of an output column, as FEEL text.' },
              isCollection: { type: 'boolean', description: 'add_type, update_type: the type is a list of its base type.' },
              fields: { type: 'array', items: { type: 'object' }, description: 'add_type, update_type: the fields of a structure, each {name, typeRef?, allowedValues?}.' },
              removeFields: { type: 'array', items: text, description: 'update_type: the names of the fields to remove.' },
              renameFields: { type: 'array', items: { type: 'object' }, description: 'update_type: fields to rename, each {from, to, allowUnsure?}. The new name also goes to the FEEL text and the test cases that use the field. A use that cannot be changed for sure refuses the rename, unless allowUnsure is true.' },
              file: { ...text, description: 'add_import: the path of the .dmn file to import, from the workspace root.' },
              import: { ...text, description: 'rename_import, remove_import: the name of the import.' },
              removeUses: { type: 'boolean', description: 'remove_import: also remove the uses of its elements. Without it, an import that is used is refused.' },
              path: { anyOf: [{ type: 'string' }, { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'integer' }] } }], description: 'Sidecar operations: where in the sidecar, as a list of keys and list positions (["steps", 0, "title"]) or as text ("steps[0].title"). set_expression and set_boxed: the place inside a boxed expression, as text, for example "entry0/body" or "then".' },
              value: { ...jsonValue, description: 'Sidecar operations: the new value.' },
            },
            required: ['op'],
          },
        },
        dmn: { ...text, description: 'The full new DMN XML of the model. Keep the ids of elements that stay, so that the workbench can show what changed.' },
        tests: { ...text, description: 'The full new content of the tests YAML file (model, cases with name, inputs, expect).' },
        sidecar: { ...text, description: 'The full new text of the wizard sidecar (<name>.wizard.yaml). Use it for a first sidecar or a large rewrite; use the set_sidecar and remove_sidecar operations for small changes. The user sees the change as a diff. Read the format with get_wizard_sidecar first. A text of more than about 25,000 characters goes in parts: see "sidecarPart".' },
        sidecarPart: { ...sidecarPart, description: sidecarPart.description + ' The title, the description, the operations and the requestRef can come with any part. Not with "alternatives".' },
        requestRef,
        alternatives: {
          type: 'array', minItems: 2, maxItems: 4,
          description: 'Two to four ways to do the same thing, instead of "operations", "dmn", "tests" and "sidecar" at the top. Each one is a full change of its own, made from the model as it is now (not on top of the one before it). The answer lists the changes, the problems and the test results of each one.',
          items: {
            type: 'object',
            properties: {
              title: { ...text, description: 'A few words that say how this way differs, for example "Narrow rule 2" or "Change the hit policy to First".' },
              description: { ...text, description: 'One or two plain sentences: what this way means for the user.' },
              operations: { type: 'array', items: { type: 'object' }, description: 'The operations of this way, in the same form as "operations" at the top.' },
              dmn: text, tests: text, sidecar: text,
            },
            required: ['title'],
          },
        },
      },
      required: ['title'],
    },
  },
  { name: 'get_proposal_status', group: 'Build', description: 'Says if a proposal is still waiting for the user (with the titles of its alternatives, when it has them), and which proposals the user accepted or rejected.' },

  // ---- wizards
  { name: 'get_wizard_sidecar', group: 'Explain', description: 'Returns the wizard of the open model: the text of its YAML sidecar (<name>.wizard.yaml, with unsaved changes), the mode (form: the steps come from the input data; guided: an intake decision of the model drives the questions), the problems of the check, the names in the model that a sidecar can refer to, and a short reference of the sidecar format. Call it before you write or change a sidecar. The skill wizard-sidecar says which key to use for what the user wants (route parts, tips, a glossary, displays and icons, blocks, showIf, the look, the language, Submit, the contract basic). A model without a sidecar still gives a form wizard. "lineCount" is the number of lines of the sidecar. Give "path" for one key only, or "lines" for some lines only: the answer then has the numbered lines and the problems on them, not the whole text. Use that for a long sidecar, and for a part that the user picked (get_selection gives its path). A sidecar of more than 25,000 characters comes as a map of its keys with their lines ("keys"), not as the whole text.', inputSchema: { type: 'object', properties: { path: { ...sidecarPath, description: 'Optional: the path of one key, as a text ("questions.amount") or as a list (["steps", 0]). The answer has its lines with their numbers. A key that the sidecar does not have yet gets "inSidecar": false and the nearest key that it has.' }, lines: { anyOf: [{ type: 'string' }, { type: 'integer', minimum: 1 }], description: 'Optional: a line or a range of lines, for example "371-390" or 371. At most 400 lines in one answer.' }, whole: { type: 'boolean', description: 'Optional: true gives the whole text also of a long sidecar. Use it only when you must have all of it in one answer: a host can refuse a large answer.' } } } },
  { name: 'validate_wizard', group: 'Check', description: 'Checks the wizard of the open model: the YAML, the shape of the sidecar and every name against the model. Returns the problems in plain English with path, line and column. Give "sidecar" (a full YAML text) to check a draft before you propose it; without it the sidecar in the workbench is checked. A long text (more than about 25,000 characters) goes in parts with "sidecarPart"; you can also skip this check for it, because the answer of propose_change has the problems of the proposed sidecar ("wizardWithThisChange").', inputSchema: { type: 'object', properties: { sidecar: { ...text, description: 'Optional: a full sidecar text to check instead of the one in the workbench, or one part of it with "sidecarPart".' }, sidecarPart } } },
  { name: 'build_wizard', group: 'Build', description: 'Builds the wizard of the open model into one self-contained HTML file, <name>.wizard.html, next to the model. It builds from the saved files, so it is refused while the workbench has unsaved changes: ask the user to save first. Returns the path, the size and the problems, and "previewUrl": the address of the preview page of the built wizard, which the user can open in a browser on this computer. For a host page that forbids inline scripts (SharePoint Online), give "scripts": "external": the engine and the wizard script are then two .js files next to the HTML file, with a hash of the content in the name, and the answer lists them in "scripts". Give "scriptBaseUrl" with the address of the folder that will hold them. Give "sidecarOverrides" to change values of the sidecar for this build only (for example the Submit target of the place where the wizard is published), without a change of the sidecar file. For a Confluence Cloud page with the HTML macro "HTML Just Add+", give "target": "confluence": the user pastes the whole file into the macro body.', inputSchema: { type: 'object', properties: { target: { type: 'string', enum: [...WIZARD_TARGETS], description: 'Optional. "standard" (default): a browser, a file, Teams, a SharePoint page. "confluence": a file for the HTML macro "HTML Just Add+" of Confluence Cloud. It has no Content-Security-Policy tag (it would stop the macro from setting the height), no Submit and no Print, and the button "Copy for Confluence", which copies the record as a table. Its scripts are inline.' }, scripts: { type: 'string', enum: ['inline', 'external'], description: 'Optional. "inline" (default): one HTML file with everything in it. "external": the two scripts are separate .js files, and the HTML file has no inline script.' }, scriptBaseUrl: { ...text, description: 'Optional, with scripts "external": the address of the folder that will hold the two script files, for example https://example.sharepoint.com/sites/team/SiteAssets/wizard/ . The Content-Security-Policy of the HTML file then allows exactly these two files. A placeholder such as __SCRIPT_BASE__ is written as it is. Without it, the HTML file loads the scripts from its own folder.' }, sidecarOverrides: { type: 'object', description: 'Optional: values to put on the sidecar for this build only, for what depends on where the wizard is published. A map that is merged into the sidecar: a map is merged key by key, null removes a key, every other value (also a list) replaces. Example: { "export": { "explicitActions": ["submit"], "submit": { "targetOrigin": "https://example.sharepoint.com" } } }. The sidecar file and the workbench are not changed, and the result is checked as a whole.' } } } },
  { name: 'preview_wizard', group: 'Build', description: 'Opens the preview of the built wizard of the open model in the browser of the user. The preview shows the wizard inside a page that stands in for the real host page, the message that the wizard sends when the user presses Submit, and lets the user choose what the host answers. Use it after build_wizard, when the user wants to try the wizard or to see what it sends. It opens a window on the screen of the user, so call it only when the user asked to see or try the wizard. It is refused when the wizard was not built in this session, or when the built file changed: call build_wizard first. Returns the address and the Submit setting of the sidecar.' },
];
