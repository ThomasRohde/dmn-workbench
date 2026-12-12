// DMN Workbench: a GitHub Copilot canvas extension.
//
// This file is built. Do not change it by hand. The source is in packages/host-canvas (the Copilot part)
// and packages/host-core (the server, the file rules and the actions).
// Build: npm run build -w @dmn-workbench/host-canvas
//
// Development without the Copilot app:
//   node plugin/extensions/dmn-workbench/extension.mjs --dev --port 5173 [--root <workspace folder>] [--watch poll]
//   then open http://127.0.0.1:5173/ .

// src/extension.ts
import { randomBytes as randomBytes2 } from "node:crypto";
import { homedir } from "node:os";
import { dirname as dirname4, join as join4, resolve as resolve4 } from "node:path";
import { fileURLToPath } from "node:url";

// src/answer.ts
async function askSession(session, prompt, timeout) {
  const heard = [];
  const textOf = (message) => typeof message?.data?.content === "string" ? message.data.content.trim() : "";
  let stop = void 0;
  try {
    stop = session.on?.("assistant.message", (event) => {
      if (!event?.data?.agentId && textOf(event)) heard.push({ turn: event.data?.originatingMessageId, text: textOf(event) });
    });
  } catch {
  }
  try {
    const reply = await session.sendAndWait({ prompt }, timeout);
    const turn = reply?.data?.originatingMessageId;
    const parts = turn === void 0 || turn === null ? [] : heard.filter((m) => m.turn === turn).map((m) => m.text);
    const last = textOf(reply);
    if (last && parts[parts.length - 1] !== last) parts.push(last);
    return parts.join("\n\n");
  } finally {
    try {
      stop?.();
    } catch {
    }
  }
}

// ../host-core/src/version.ts
var HOST_VERSION = "1.28.1";

// ../wizard/src/targets.ts
var WIZARD_TARGETS = ["standard", "confluence"];
function quotedList(names, word = "or") {
  const q = names.map((n) => `"${n}"`);
  return q.length <= 1 ? q.join("") : `${q.slice(0, -1).join(", ")} ${word} ${q[q.length - 1]}`;
}

// ../host-core/src/actions.ts
var text = { type: "string" };
var cellText = { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }] };
var cells = (description) => ({ description, anyOf: [{ type: "array", items: cellText }, { type: "object", additionalProperties: cellText }] });
var jsonValue = { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "array" }, { type: "object" }, { type: "null" }] };
var sidecarPath = { anyOf: [{ type: "string" }, { type: "array", items: { anyOf: [{ type: "string" }, { type: "integer" }] } }] };
var elementRef = { ...text, description: 'Name or id of a decision, BKM, input data or decision service, for example "Credit risk category". An element of an imported model has a qualified name, for example "rates.Base rate".' };
var caseShape = {
  type: "object",
  properties: {
    name: { ...text, description: 'A short name that says what the case tests, for example "Score at limit 620".' },
    description: { ...text, description: "Optional: why this case exists." },
    inputs: { type: "object", description: 'A value for each input data element, by its name. A structure is an object with the field names of its type, for example {"Applicant": {"age": 34, "credit score": 668}}. Dates are ISO text ("2026-01-31").' },
    expect: { type: "object", description: 'The expected result of each decision that the case checks, by decision name, for example {"Pre-approval": "Approved"}. Decisions that are not listed are not checked. A number is compared at the precision you write (1100.26 accepts 1100.2567).' }
  },
  required: ["name", "inputs"]
};
var sidecarPart = {
  type: "object",
  description: 'Only for a long sidecar text (more than about 25,000 characters): the text comes in parts, one call each, because a host can refuse a large input of one call. Give the number of this part and the number of all parts, for example {"part": 1, "parts": 4}, and the lines of this part in "sidecar". Each part has whole lines, in order; the workbench joins them. The answer to each part but the last says which part to send next. Nothing happens until the last part comes.',
  properties: { part: { type: "integer", minimum: 1, description: "The number of this part, from 1." }, parts: { type: "integer", minimum: 1, maximum: 50, description: "The number of all parts (at most 50)." } },
  required: ["part", "parts"]
};
var requestRef = { ...text, description: 'When the request from the workbench names a requestRef (for example "r4k2x9"), pass it here. The workbench then shows which request the proposal answers.' };
var OPERATIONS = 'add_rule {decision, when: [one unary test text for each input column, "-" for any] or {"<input expression>": text}, then: [one FEEL text for each output column], note?, source?, index? (1-based position)}; update_rule {decision, rule (1-based), when?, then?, note?, source?}; set_cell {decision, rule, column (number from 1 inside its part, or the input expression or output name), part?: input|output|annotation, text} changes ONE cell and nothing else; remove_rule {decision, rule}; duplicate_rule {decision, rule}; move_rule {decision, rule, to (new position, 1-based)}; set_column {decision, column, part?, expression? (input), label? (input: a short label shown for the column), name? (output or note column), typeRef?, allowedValues? (unary tests text, "" removes them), defaultOutput? (output)}; set_hit_policy {decision, hitPolicy?: UNIQUE|FIRST|PRIORITY|ANY|COLLECT|RULE ORDER|OUTPUT ORDER, aggregation?: SUM|MIN|MAX|COUNT (only with COLLECT: the table then gives one number and not a list; "" removes it)}; set_table {element, hitPolicy?, aggregation? (SUM|MIN|MAX|COUNT, only with COLLECT), inputs: [{expression (FEEL), label?, typeRef?}], outputs: [{name?, typeRef?}], rules: [{when: [...], then: [...], note?, source?}]} replaces the logic of a decision or BKM with a decision table; set_expression {element, text (FEEL), entry?, path?} replaces the logic with one FEEL expression. With "entry" (the name of an entry of a boxed context, "result" for the last one) or "path" (as in the request, for example "entry0/body") it changes only that one expression inside a boxed expression; add_element {kind: decision|inputData|bkm|knowledgeSource, name, typeRef?, description?, question? (decisions), requires?: [names of the elements it reads or calls], usedBy?: [names], expression?: FEEL text, parameters?: [{name, typeRef}] (BKM), source? (decision, BKM), address? and version? (knowledge source: the web address of the document and which version of it, for example "consolidated text of 25 July 2023")}; add_input {name, typeRef?, description?, usedBy?: [names of the decisions that read it]} adds an input data element with a type (make the type first with add_type when it is new); add_requirement {element, requires}; remove_element {element}; rename_element {element, name} (also renames it in FEEL and in the tests); set_type {element, typeRef}; set_description {element, description?, question?} sets the description of an element and the question of a decision: give at least one of the two ("" removes it); set_source {element, rule? (1-based), source or sources} sets where a rule (with "rule") or a decision or BKM (with no "rule") comes from. A source is a text (the clause, for example "Art. 16(b)") or {clause, document? (the name of a knowledge source of the model), href? (a web address that opens the clause), quote? (the words of the text)}; "sources" is a list of them, and an empty list removes the sources. The workbench writes the clause as the mark at the start of the note of the rule ("Art. 16(b): ...") or as a line "Source: ..." in the description, and keeps the document, the address and the quote as data in the file. The same "source" field works in add_rule, update_rule, the rules of set_table and add_element; set_boxed {element, kind (conditional, filter, for, some, every), path?, variable?, if?, then?, else?, in?, match?, return?, satisfies?} makes a boxed conditional, filter or loop the logic of the element, or the part at "path". Each box takes FEEL text: "if", "then" and "else" for a conditional; "in" and "match" for a filter (in "match", "item" is one item, and a field of an item is a name with nothing in front); "in" and "return" for a for; "in" and "satisfies" for a some or an every. "variable" is the name of one item in a loop. A box that is not named stays as it is. Change one box later with set_expression and "path": if, then, else, in, match, return or satisfies; set_document {element (a knowledge source), address?, version?} sets the web address and the version of the document that a knowledge source stands for ("" removes it); add_annotation {text, attachTo?: [names of the elements that the note is about], position?: right|left|above|below (side of the first element, default right) or {x, y}} adds a note (a DMN text annotation) to the diagram, with a line to each element; the text is Markdown (headings, **bold**, lists, links, `code`) and the Map shows it formatted, so keep it short; it explains something to the reader and changes no result; update_annotation {annotation (the id of the note, or its text), text}; remove_annotation {annotation}; add_type {name, typeRef? (base type: number, string, boolean, date, ...), allowedValues? (unary tests text, for example "\\"Low\\", \\"Medium\\", \\"High\\"" or ">= 18"), isCollection?, fields?: [{name, typeRef, allowedValues?}]}; update_type {name, typeRef?, allowedValues? ("" removes them), isCollection?, fields?: [{name, typeRef?, allowedValues?}] (adds a field or changes the field with that name), removeFields?: [names], renameFields?: [{from, to, allowUnsure?}] (the new name also goes to the FEEL text and the test cases that use the field; when a use cannot be changed for sure, the rename is refused with the names of the elements, unless allowUnsure is true)}; remove_type {name}; add_test_case {name, inputs: {inputName: value}, expect: {decisionName: value}, description?}; update_test_case {name, inputs?, expect?, description?, newName?}; remove_test_case {name}; set_sidecar {path, value} sets one value of the wizard sidecar, for example {path: ["steps", 0, "fields", "monthly income", "label"], value: "Income per month"} or {path: "presentation.title", value: "Loan check"} (a value can be text, a number, true, false, a list or a map); remove_sidecar {path} removes a key or a list entry of the sidecar; add_import {file (path of a .dmn file from the workspace root, see list_imports), name? (default: from the name of that model)} imports another model: its elements then have qualified names such as rates.Base rate, usable in the same proposal (add_requirement {element: "Price", requires: "rates.Base rate"}, then use rates.Base rate in the FEEL); rename_import {import, name} (also renames the qualified names in FEEL, in types and in the tests); remove_import {import, removeUses?: true} (refused while its elements are used, unless removeUses is true). An operation with a field that is not named here is refused, and so is the whole proposal: use only these fields.';
var ACTIONS = [
  // ---- read the state
  { name: "get_model_summary", group: "Explain", description: "Start here. Describes the DMN model that is open in the workbench: every decision, input data, BKM and data type, the notes on the diagram (kind textAnnotation, with the elements each one is attached to), the models it imports (with the qualified names of their elements), how they connect, the problems the engine found, and pass or fail of every test case. Includes changes that are not saved yet." },
  { name: "get_selection", group: "Explain", description: 'Returns what the user has selected in the workbench: the element (with its full decision table or FEEL expression) and the test case (inputs, expected results and the values the engine gave). Use it when the user says "this decision", "this table" or "this case". While the Wizard view is open, "wizard" says what it shows: the page of the preview, the parts that the user picked there (each with its sidecar path, its text on the screen, and its lines of the sidecar with their numbers), the answers that lead to the page, and the key at the cursor of the sidecar text. Use it when the user says "this text", "this question" or "this part of the wizard".' },
  { name: "get_element", group: "Explain", description: 'Returns one element in full: its type, what it reads, calls and is used by, the notes that are attached to it, and its logic both as readable text (a decision table with numbered rules, FEEL, or a boxed expression) and as data. For a boxed conditional, filter, for, some or every, "boxed" has each part with its role and its FEEL text (for example "in" and "match" of a filter, or "if", "then" and "else"), and "xml" has the XML of that expression only. Use it before you explain or change an element.', inputSchema: { type: "object", properties: { element: elementRef }, required: ["element"] } },
  { name: "get_neighbourhood", group: "Explain", description: "Returns one element with the elements around it: what it reads and calls (towards the inputs) and what uses it (towards the final decisions), each with its logic as text, plus its knowledge sources and notes. Use it before you explain how elements work together, split a decision, suggest a type for an input, or add the next decision.", inputSchema: { type: "object", properties: { element: elementRef, depth: { type: "integer", minimum: 1, maximum: 3, description: "How many steps to go in each direction. Default 1." } }, required: ["element"] } },
  { name: "get_rule", group: "Explain", description: "Returns one rule of a decision table: each input cell with its column expression and type, each output cell, the note, the problems of its cells, the overlaps that the rule is part of, and the test cases that match it (with the reason in plain English). Use it when the request is about one rule.", inputSchema: { type: "object", properties: { element: elementRef, rule: { type: "integer", minimum: 1, description: "Rule number, from 1." } }, required: ["element", "rule"] } },
  { name: "get_data_types", group: "Explain", description: "Returns the data types of the model (base type, allowed values, fields), the type of every element, the elements without a type, the values that the test cases give to each input and field, and the values that the decision tables compare with. Use it before you suggest types or allowed values." },
  { name: "get_test_cases", group: "Test", description: 'Returns the test cases with their inputs, their expected results, pass or fail, and the values that the model gives. Give "names" to get only some cases. Use it before you write a test plan, look for missing cases or change an expectation.', inputSchema: { type: "object", properties: { names: { type: "array", items: text, description: "Optional: names of the cases to return. Default: all." } } } },
  { name: "get_coverage", group: "Test", description: 'Returns the coverage of the model in one answer: for each rule of each decision table (also of a table in a BKM) its note, its source and the test cases that reach it; for each decision and BKM its source and the test cases that expect a value for it; "sources" on a rule or an element when the model has source data for it (each with clause, document, documentVersion, href and quote, as far as they are given); the short lists rulesWithNoTest, decisionsWithNoExpectation, rulesWithNoSource, assumptions (a note that starts with "Assumption:") and elementsWithNoSource; "sources": each reference with the rules, elements and test cases that carry it, and its document and web address when the source data has them; "documents": each knowledge source with its address and its version; and the count of the test cases with a warning. Give "element" for one decision or BKM. Use it for a coverage report, to find rules with no test, and to answer "where is this clause in the model?".', inputSchema: { type: "object", properties: { element: { ...text, description: "Optional: the name or id of one decision or BKM. Default: the whole model." } } } },
  { name: "get_model_xml", group: "Explain", description: "Returns the DMN 1.6 XML and the tests YAML of the open model as they are in the workbench now, including unsaved changes. Use it only when you need the raw files, for example to rewrite a boxed expression." },
  { name: "list_imports", group: "Explain", description: "Lists the models that the open model imports: the name of each import, its file and namespace, if it is loaded, its elements with their qualified names (for example rates.Base rate), its data types (rates.tCustomer), and where the model uses them. Also lists the other .dmn files of the workspace that could be imported. Imported elements are read only: to change one, open its own model with open_file. Use get_element with a qualified name to read an imported element." },
  { name: "list_models", group: "Build", description: "Lists the .dmn files in the workspace and says which have a tests file next to them." },
  { name: "create_model", group: "Build", description: "Makes a new, empty model in a new .dmn file of the workspace, and opens it. Give the path from the workspace root and the name of the model. The user sees a message with the name of the new file. A file that exists is never replaced: the action then fails and changes nothing. When the open model has unsaved changes, or a proposal waits for the user, the file is made but not opened, the open model stays as it is, and the answer says what to do (opened: false). The answer has the path, the name and the namespace of the new model. Then build the model with propose_change.", inputSchema: { type: "object", properties: { path: { ...text, description: 'Path of the new .dmn file, relative to the workspace root, for example "examples/workload-placement.dmn". Folders that do not exist are made. ".dmn" is added when it is missing.' }, name: { ...text, description: 'The name of the model. Left out: the file name without ".dmn".' }, open: { type: "boolean", description: "false: make the file but do not open it. Left out: open it." } }, required: ["path"] } },
  { name: "open_file", group: "Build", description: "Opens a .dmn file of the workspace in the workbench. Refused when the open model has unsaved changes: ask the user to save first.", inputSchema: { type: "object", properties: { path: { ...text, description: 'Path of the .dmn file, relative to the workspace root, for example "models/loan.dmn".' } }, required: ["path"] } },
  { name: "select", group: "Explain", description: 'Selects an element and/or a test case in the workbench, or shows a key of the wizard sidecar, so that the user sees what you talk about. It changes nothing in the model or the sidecar. With "sidecarPath" the Wizard view opens, shows the lines of the key, and picks its part in the preview when the page of the preview shows it. It never changes the answers of the user or the page: when the page does not show the key, a note offers the user to go there. The answer has the lines of the key and "shownInPreview".', inputSchema: { type: "object", properties: { element: elementRef, testCase: { ...text, description: "Name of a test case." }, sidecarPath: { ...sidecarPath, description: 'A key of the wizard sidecar, as a text ("questions.amount.title", "steps[0].fields.age.label") or as a list (["steps", 0, "title"]). get_selection and get_wizard_sidecar give the paths.' } } } },
  // ---- check
  { name: "validate_model", group: "Check", description: 'Checks the whole model: FEEL syntax, unknown names, broken links, loops, table shape, plus the gap and overlap check of every decision table, input data that no decision reads, and decisions without logic. Returns a list of problems in plain English with the element and table cell. The list covers the imported models too: such a problem has "importedModel" with the name of the import. "typeWarnings" lists the places where the types surely do not fit (a number that is compared with a string, a field that the type does not have): they are warnings, the model still runs, and FEEL gives null there.' },
  { name: "analyze_table", group: "Check", description: 'Gap and overlap check of one decision table. Returns status (complete, problems or unknown), a note when rules match together and the hit policy allows it (FIRST, PRIORITY, COLLECT, RULE ORDER, OUTPUT ORDER, and ANY when the rules give the same output: allowedOverlaps is the number of such groups of rules, and the summary is then "No gaps. Overlaps are allowed" and not "No gaps or overlaps"), each gap (input values that no rule covers) and each overlap (input values that more than one rule covers, with the rule numbers and whether the outputs differ), all with an example. An example gives one value for each column of the table. A count is never below 0 in an example. When a column is computed (for example count(Fleet.vehicles), or the result of another decision), the example is in exampleColumnValues, not exampleInputs: computedColumns names those columns, and their values are not inputs for evaluate_case. Find inputs that give these values, and check with evaluate_case that no rule matches. To fix a gap or overlap, call propose_change with add_rule or update_rule.', inputSchema: { type: "object", properties: { element: elementRef }, required: ["element"] } },
  // ---- test
  { name: "run_tests", group: "Test", description: "Runs all test cases of the open model on the engine. Returns pass or fail for each case, and expected and actual values for the failures." },
  {
    name: "evaluate_case",
    group: "Test",
    description: 'Evaluates the model for one set of input values and explains the result. Give "testCase" (the name of an existing case) or "inputs" (new values). For every decision it returns the value, the matched rules of its decision table with the reason in plain English, the BKM calls with arguments and results, and problems. Use it to answer "why this result?", to see why a case fails, and to find the expected values before you write a test case. It changes nothing.',
    inputSchema: { type: "object", properties: { testCase: { ...text, description: "Name of an existing test case." }, inputs: caseShape.properties.inputs, decisions: { type: "array", items: text, description: "Optional: names of the decisions to return. Default: all." } } }
  },
  {
    name: "evaluate_cases",
    group: "Test",
    description: 'Evaluates many rows of input values in one call and compares each row with its expected results. Use it to check the model against a data set, for example records of real decisions. It reads the open model with its unsaved changes, changes nothing, and does not touch the saved test cases. Each row has its own id; two rows with the same inputs are two results. The answer has the counts (evaluated, matches, mismatches, errors, rows with no expectation) and, for each row that does not match, the id with the expected and the actual value of each decision. For the rules behind one row, call evaluate_case with its inputs. At most 5000 rows in one call, and at most 500 rows in one answer: read the rest with "offset".',
    inputSchema: {
      type: "object",
      properties: {
        cases: {
          type: "array",
          minItems: 1,
          maxItems: 5e3,
          items: {
            type: "object",
            properties: {
              id: { anyOf: [{ type: "string" }, { type: "number" }], description: "Your id of the row, for example the row number of the data set. The answer names the row by it." },
              inputs: caseShape.properties.inputs,
              expect: { type: "object", description: 'Optional: the expected result by decision name, for example {"Pre-approval": "Approved"}. A number is compared at the precision you write. Without it the row is evaluated and counted as "no expectation".' }
            },
            required: ["id", "inputs"]
          }
        },
        decisions: { type: "array", items: text, description: 'Optional: names of the decisions whose values the answer gives for each listed row. A decision of an imported model has its qualified name, for example "rates.Base rate". Default: the decisions with an expectation in the row, or all decisions for a row with no expectation.' },
        include: { type: "string", enum: ["failures", "all"], description: '"failures" (default): list only the rows that do not match or that have an error. "all": list every row.' },
        offset: { type: "integer", minimum: 0, description: "Skip this many listed rows. Use it to read the next part of a long list." },
        limit: { type: "integer", minimum: 1, maximum: 500, description: "The most rows in the answer. Default 200." }
      },
      required: ["cases"]
    }
  },
  {
    name: "propose_test_cases",
    group: "Test",
    description: "Proposes new test cases, or new content for existing cases with the same name. The workbench shows them as a proposal; they are part of the tests only after the user accepts. The answer says what the model gives for each case now, so you see at once if a case would pass. Good cases test the limits: a value exactly at each limit of a rule, one just below and one just above.",
    inputSchema: { type: "object", properties: { title: { ...text, description: 'A few words, for example "Test cases for the score limits".' }, description: { ...text, description: "One or two plain sentences for the user." }, cases: { type: "array", items: caseShape, minItems: 1 }, requestRef }, required: ["cases"] }
  },
  // ---- build
  {
    name: "propose_change",
    group: "Build",
    description: 'The only way to change the model, the tests or the wizard sidecar. Never edit the .dmn, .tests.yaml or .wizard.yaml files yourself while the workbench is open. The workbench shows your change as a proposal in a different colour. The model does not change until the user accepts it. The answer lists the changes, the operations that changed nothing ("operationsWithoutEffect"), the problems of the proposed model, the gap and overlap status of each changed table, the test results with the change, and a review against the test cases as they were (results that change, expected values that change, errors, and cases just below, on and just above each number limit that the change moves: check them against the policy). Use small operations when you can, and the smallest one that does the job: set_cell for one cell, set_expression for one expression, update_rule for one rule. Use "dmn" (the full new DMN XML) only for large changes such as a new model from a policy text. When there is more than one good way to do what the user asks, give two to four in "alternatives": the user sees them as choices, looks at each one and accepts one. A new proposal replaces a proposal that is still waiting. Call get_proposal_status later to see if the user accepted.',
    inputSchema: {
      type: "object",
      properties: {
        title: { ...text, description: 'A few words: what the change is, for example "Refer scores of exactly 620".' },
        description: { ...text, description: "One or two plain sentences for the user: what changes and why." },
        operations: {
          type: "array",
          description: 'Operations, applied in order. Each is an object with "op" and its fields. All FEEL goes in as text: a string value needs its quotes ("\\"High\\""). ' + OPERATIONS,
          items: {
            type: "object",
            properties: {
              op: { type: "string", enum: ["add_rule", "update_rule", "set_cell", "remove_rule", "duplicate_rule", "move_rule", "set_column", "set_hit_policy", "set_table", "set_expression", "set_boxed", "add_element", "add_input", "add_requirement", "remove_element", "rename_element", "set_type", "set_description", "set_source", "set_document", "add_annotation", "update_annotation", "remove_annotation", "add_type", "update_type", "remove_type", "add_test_case", "update_test_case", "remove_test_case", "set_sidecar", "remove_sidecar", "add_import", "rename_import", "remove_import"] },
              decision: { ...text, description: "Name of the decision or BKM that has the decision table (rule operations)." },
              element: { ...text, description: "Name of the element to change." },
              rule: { type: "integer", minimum: 1, description: "Rule number, from 1." },
              when: cells("Input cells: an array in column order, or an object by input expression."),
              then: { ...cells("Output cells: an array in column order, or an object by output name. set_boxed with kind conditional: the result when the test is true, as FEEL text."), anyOf: [...cells("").anyOf, { type: "string" }] },
              column: { anyOf: [{ type: "integer", minimum: 1 }, { type: "string" }], description: "set_cell and set_column: the column, as its number from 1 inside its part, or as the input expression or the output name." },
              part: { type: "string", enum: ["input", "output", "annotation"], description: "set_cell and set_column: the part of the table that the column is in. Default: found by the column name." },
              attachTo: { type: "array", items: text, description: "add_annotation: the names of the elements that the note is about. The note goes next to the first one." },
              annotation: { ...text, description: "update_annotation and remove_annotation: the id of the note, or its text." },
              position: { anyOf: [{ type: "string", enum: ["right", "left", "above", "below"] }, { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] }], description: 'add_annotation: where the note goes: "right" (default), "left", "above" or "below" of the first element, or {x, y} on the diagram.' },
              to: { type: "integer", minimum: 1, description: "move_rule: the new position of the rule, from 1." },
              entry: { ...text, description: "set_expression: the name of one entry of a boxed context. Only that entry changes." },
              variable: { ...text, description: "set_boxed with kind for, some or every: the name of one item of the list. Default: item." },
              if: { ...text, description: "set_boxed with kind conditional: the test, as FEEL text." },
              else: { ...text, description: "set_boxed with kind conditional: the result when the test is not true, as FEEL text." },
              in: { ...text, description: "set_boxed with kind filter, for, some or every: the list, as FEEL text." },
              match: { ...text, description: "set_boxed with kind filter: the test for one item, as FEEL text." },
              return: { ...text, description: "set_boxed with kind for: the value for one item, as FEEL text." },
              satisfies: { ...text, description: "set_boxed with kind some or every: the test for one item, as FEEL text." },
              allowedValues: { ...text, description: 'Unary tests text, for example "\\"Low\\", \\"High\\"" or "[0..100]".' },
              note: text,
              name: text,
              kind: text,
              typeRef: text,
              hitPolicy: text,
              label: text,
              aggregation: { type: "string", enum: ["SUM", "MIN", "MAX", "COUNT", ""], description: 'set_table, set_hit_policy: only with the hit policy COLLECT. The table then gives one number and not a list. "" removes it.' },
              text: { ...text, description: 'set_expression, set_cell, add_annotation and update_annotation: the new text. Not for set_description: that one takes "description" and "question".' },
              description: { ...text, description: 'set_description, add_element, add_input: the description of the element ("" removes it). add_test_case, update_test_case: why the case exists.' },
              question: { ...text, description: 'set_description, add_element: the question that a decision answers ("" removes it).' },
              source: { anyOf: [{ type: "string" }, { type: "object" }, { type: "array", items: { anyOf: [{ type: "string" }, { type: "object" }] } }], description: 'set_source, add_rule, update_rule, add_element: where the rule or the element comes from. A text (the clause, for example "Art. 16(b)"), or {clause, document?, href?, quote?}, or a list of these. "document" is the name of a knowledge source of the model.' },
              sources: { type: "array", items: { anyOf: [{ type: "string" }, { type: "object" }] }, description: "set_source: a list of sources, each a text or {clause, document?, href?, quote?}. An empty list removes the sources." },
              address: { ...text, description: 'set_document, add_element with kind knowledgeSource: the web address of the document (http:// or https://). "" removes it.' },
              version: { ...text, description: 'set_document, add_element with kind knowledgeSource: which version of the document the model follows, for example "consolidated text of 25 July 2023". "" removes it.' },
              requires: { anyOf: [{ type: "string" }, { type: "array", items: text }], description: 'add_requirement: the name of the element that "element" reads or calls. add_element: a list of such names.' },
              usedBy: { type: "array", items: text, description: "add_element, add_input: the names of the elements that read or call the new element." },
              expression: { ...text, description: "add_element: the FEEL expression of the new decision or BKM. set_column: the new expression of an input column." },
              parameters: { type: "array", description: "add_element with kind bkm: the parameters, each {name, typeRef?}.", items: { type: "object", properties: { name: text, typeRef: text }, required: ["name"] } },
              index: { type: "integer", minimum: 1, description: "add_rule: the position of the new rule, from 1. Default: at the end." },
              inputs: { anyOf: [{ type: "array", items: { type: "object" } }, { type: "object" }], description: "set_table: the input columns, each {expression, label?, typeRef?}. add_test_case, update_test_case: a value for each input data element, by name." },
              outputs: { type: "array", items: { type: "object" }, description: "set_table: the output columns, each {name?, typeRef?}." },
              rules: { type: "array", items: { type: "object" }, description: "set_table: the rules, each {when: [...], then: [...], note?, source?}." },
              expect: { type: "object", description: "add_test_case, update_test_case: the expected result of each decision that the case checks, by decision name." },
              newName: { ...text, description: "update_test_case: a new name for the case." },
              defaultOutput: { ...text, description: "set_column: the default value of an output column, as FEEL text." },
              isCollection: { type: "boolean", description: "add_type, update_type: the type is a list of its base type." },
              fields: { type: "array", items: { type: "object" }, description: "add_type, update_type: the fields of a structure, each {name, typeRef?, allowedValues?}." },
              removeFields: { type: "array", items: text, description: "update_type: the names of the fields to remove." },
              renameFields: { type: "array", items: { type: "object" }, description: "update_type: fields to rename, each {from, to, allowUnsure?}. The new name also goes to the FEEL text and the test cases that use the field. A use that cannot be changed for sure refuses the rename, unless allowUnsure is true." },
              file: { ...text, description: "add_import: the path of the .dmn file to import, from the workspace root." },
              import: { ...text, description: "rename_import, remove_import: the name of the import." },
              removeUses: { type: "boolean", description: "remove_import: also remove the uses of its elements. Without it, an import that is used is refused." },
              path: { anyOf: [{ type: "string" }, { type: "array", items: { anyOf: [{ type: "string" }, { type: "integer" }] } }], description: 'Sidecar operations: where in the sidecar, as a list of keys and list positions (["steps", 0, "title"]) or as text ("steps[0].title"). set_expression and set_boxed: the place inside a boxed expression, as text, for example "entry0/body" or "then".' },
              value: { ...jsonValue, description: "Sidecar operations: the new value." }
            },
            required: ["op"]
          }
        },
        dmn: { ...text, description: "The full new DMN XML of the model. Keep the ids of elements that stay, so that the workbench can show what changed." },
        tests: { ...text, description: "The full new content of the tests YAML file (model, cases with name, inputs, expect)." },
        sidecar: { ...text, description: 'The full new text of the wizard sidecar (<name>.wizard.yaml). Use it for a first sidecar or a large rewrite; use the set_sidecar and remove_sidecar operations for small changes. The user sees the change as a diff. Read the format with get_wizard_sidecar first. A text of more than about 25,000 characters goes in parts: see "sidecarPart".' },
        sidecarPart: { ...sidecarPart, description: sidecarPart.description + ' The title, the description, the operations and the requestRef can come with any part. Not with "alternatives".' },
        requestRef,
        alternatives: {
          type: "array",
          minItems: 2,
          maxItems: 4,
          description: 'Two to four ways to do the same thing, instead of "operations", "dmn", "tests" and "sidecar" at the top. Each one is a full change of its own, made from the model as it is now (not on top of the one before it). The answer lists the changes, the problems and the test results of each one.',
          items: {
            type: "object",
            properties: {
              title: { ...text, description: 'A few words that say how this way differs, for example "Narrow rule 2" or "Change the hit policy to First".' },
              description: { ...text, description: "One or two plain sentences: what this way means for the user." },
              operations: { type: "array", items: { type: "object" }, description: 'The operations of this way, in the same form as "operations" at the top.' },
              dmn: text,
              tests: text,
              sidecar: text
            },
            required: ["title"]
          }
        }
      },
      required: ["title"]
    }
  },
  { name: "get_proposal_status", group: "Build", description: "Says if a proposal is still waiting for the user (with the titles of its alternatives, when it has them), and which proposals the user accepted or rejected." },
  // ---- wizards
  { name: "get_wizard_sidecar", group: "Explain", description: 'Returns the wizard of the open model: the text of its YAML sidecar (<name>.wizard.yaml, with unsaved changes), the mode (form: the steps come from the input data; guided: an intake decision of the model drives the questions), the problems of the check, the names in the model that a sidecar can refer to, and a short reference of the sidecar format. Call it before you write or change a sidecar. The skill wizard-sidecar says which key to use for what the user wants (route parts, tips, a glossary, displays and icons, blocks, showIf, the look, the language, Submit, the contract basic). A model without a sidecar still gives a form wizard. "lineCount" is the number of lines of the sidecar. Give "path" for one key only, or "lines" for some lines only: the answer then has the numbered lines and the problems on them, not the whole text. Use that for a long sidecar, and for a part that the user picked (get_selection gives its path). A sidecar of more than 25,000 characters comes as a map of its keys with their lines ("keys"), not as the whole text.', inputSchema: { type: "object", properties: { path: { ...sidecarPath, description: 'Optional: the path of one key, as a text ("questions.amount") or as a list (["steps", 0]). The answer has its lines with their numbers. A key that the sidecar does not have yet gets "inSidecar": false and the nearest key that it has.' }, lines: { anyOf: [{ type: "string" }, { type: "integer", minimum: 1 }], description: 'Optional: a line or a range of lines, for example "371-390" or 371. At most 400 lines in one answer.' }, whole: { type: "boolean", description: "Optional: true gives the whole text also of a long sidecar. Use it only when you must have all of it in one answer: a host can refuse a large answer." } } } },
  { name: "validate_wizard", group: "Check", description: 'Checks the wizard of the open model: the YAML, the shape of the sidecar and every name against the model. Returns the problems in plain English with path, line and column. Give "sidecar" (a full YAML text) to check a draft before you propose it; without it the sidecar in the workbench is checked. A long text (more than about 25,000 characters) goes in parts with "sidecarPart"; you can also skip this check for it, because the answer of propose_change has the problems of the proposed sidecar ("wizardWithThisChange").', inputSchema: { type: "object", properties: { sidecar: { ...text, description: 'Optional: a full sidecar text to check instead of the one in the workbench, or one part of it with "sidecarPart".' }, sidecarPart } } },
  { name: "build_wizard", group: "Build", description: 'Builds the wizard of the open model into one self-contained HTML file, <name>.wizard.html, next to the model. It builds from the saved files, so it is refused while the workbench has unsaved changes: ask the user to save first. Returns the path, the size and the problems, and "previewUrl": the address of the preview page of the built wizard, which the user can open in a browser on this computer. For a host page that forbids inline scripts (SharePoint Online), give "scripts": "external": the engine and the wizard script are then two .js files next to the HTML file, with a hash of the content in the name, and the answer lists them in "scripts". Give "scriptBaseUrl" with the address of the folder that will hold them. Give "sidecarOverrides" to change values of the sidecar for this build only (for example the Submit target of the place where the wizard is published), without a change of the sidecar file. For a Confluence Cloud page with the HTML macro "HTML Just Add+", give "target": "confluence": the user pastes the whole file into the macro body.', inputSchema: { type: "object", properties: { target: { type: "string", enum: [...WIZARD_TARGETS], description: 'Optional. "standard" (default): a browser, a file, Teams, a SharePoint page. "confluence": a file for the HTML macro "HTML Just Add+" of Confluence Cloud. It has no Content-Security-Policy tag (it would stop the macro from setting the height), no Submit and no Print, and the button "Copy for Confluence", which copies the record as a table. Its scripts are inline.' }, scripts: { type: "string", enum: ["inline", "external"], description: 'Optional. "inline" (default): one HTML file with everything in it. "external": the two scripts are separate .js files, and the HTML file has no inline script.' }, scriptBaseUrl: { ...text, description: 'Optional, with scripts "external": the address of the folder that will hold the two script files, for example https://example.sharepoint.com/sites/team/SiteAssets/wizard/ . The Content-Security-Policy of the HTML file then allows exactly these two files. A placeholder such as __SCRIPT_BASE__ is written as it is. Without it, the HTML file loads the scripts from its own folder.' }, sidecarOverrides: { type: "object", description: 'Optional: values to put on the sidecar for this build only, for what depends on where the wizard is published. A map that is merged into the sidecar: a map is merged key by key, null removes a key, every other value (also a list) replaces. Example: { "export": { "explicitActions": ["submit"], "submit": { "targetOrigin": "https://example.sharepoint.com" } } }. The sidecar file and the workbench are not changed, and the result is checked as a whole.' } } } },
  { name: "preview_wizard", group: "Build", description: "Opens the preview of the built wizard of the open model in the browser of the user. The preview shows the wizard inside a page that stands in for the real host page, the message that the wizard sends when the user presses Submit, and lets the user choose what the host answers. Use it after build_wizard, when the user wants to try the wizard or to see what it sends. It opens a window on the screen of the user, so call it only when the user asked to see or try the wizard. It is refused when the wizard was not built in this session, or when the built file changed: call build_wizard first. Returns the address and the Submit setting of the sidecar." }
];

// ../host-core/src/files.ts
import { randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, readdir, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
var ASSET_TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".otf": "font/otf", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".map": "application/json" };
var SKIP_DIRS = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "probe-output", ".claude"]);
var fail = (status, message) => Object.assign(new Error(message), { status });
var code = (error) => error?.code;
var isModelFile = (p) => /\.dmn$/i.test(p);
var isTestsFile = (p) => /\.tests\.ya?ml$/i.test(p);
var isSidecarFile = (p) => /\.wizard\.ya?ml$/i.test(p);
var isServiceFile = (p) => /\.service\.ya?ml$/i.test(p);
var isWizardHtml = (p) => /\.wizard\.html$/i.test(p);
var isTextFile = (p) => isModelFile(p) || isTestsFile(p) || isSidecarFile(p) || isServiceFile(p);
var cleanRoot = (p) => resolve(String(p).replace(/^\\\\\?\\/, ""));
async function insideRoot(root, relativePath, { mustExist = false, allow = isTextFile, kinds = ".dmn, .tests.yaml, .wizard.yaml and .service.yaml" } = {}) {
  if (typeof relativePath !== "string" || !relativePath || relativePath.includes("\0")) throw fail(400, "The path is missing.");
  const full = resolve(root, relativePath);
  if (full === root || !full.startsWith(root + sep)) throw fail(400, "The path is outside the workspace.");
  if (!allow(full)) throw fail(400, `Only ${kinds} files are allowed.`);
  if (relative(root, full).split(sep).some((part) => SKIP_DIRS.has(part))) throw fail(400, "This folder is not part of the workspace files.");
  let probe = mustExist ? full : dirname(full);
  for (; ; ) {
    try {
      const real = await realpath(probe);
      const realRoot = await realpath(root);
      if (real !== realRoot && !real.startsWith(realRoot + sep)) throw fail(400, "The path is outside the workspace.");
      break;
    } catch (error) {
      if (error.status) throw error;
      if (code(error) !== "ENOENT") throw error;
      if (mustExist) throw fail(404, "The file does not exist.");
      const up = dirname(probe);
      if (up === probe) break;
      probe = up;
    }
  }
  if (!mustExist) {
    let info = null;
    try {
      info = await lstat(full);
    } catch (error) {
      if (code(error) !== "ENOENT") throw error;
    }
    if (info?.isSymbolicLink()) throw fail(400, "This file is a link to another place. The workbench does not write through links.");
    if (info && !info.isFile()) throw fail(400, "This path is not a file.");
  }
  return full;
}
async function writeReplacing(full, content) {
  await mkdir(dirname(full), { recursive: true });
  const temp = full + "." + randomBytes(4).toString("hex") + ".tmp";
  try {
    await writeFile(temp, content, typeof content === "string" ? { encoding: "utf8", flag: "wx" } : { flag: "wx" });
    await rename(temp, full);
  } catch (error) {
    await unlink(temp).catch(() => {
    });
    throw error;
  }
}
async function writeNew(full, content) {
  await mkdir(dirname(full), { recursive: true });
  try {
    await writeFile(full, content, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (code(error) === "EEXIST") throw fail(409, "The file exists already. Nothing was changed.");
    throw error;
  }
}
async function walkFiles(root, dir = root, found = [], depth = 0, deepest = 8) {
  if (depth > deepest) return found;
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walkFiles(root, full, found, depth + 1, deepest);
    } else if (isTextFile(entry.name)) {
      const mtime = await stat(full).then((s) => s.mtimeMs, () => 0);
      found.push({ path: relative(root, full).split(sep).join("/"), mtime });
    }
  }
  return found;
}
async function listModels(root, { shallow = false } = {}) {
  const all = await walkFiles(root, root, [], 0, shallow ? 0 : 8);
  const paths = new Set(all.map((f) => f.path));
  return all.filter((f) => isModelFile(f.path)).map((f) => {
    const base = f.path.replace(/\.dmn$/i, "");
    const yml = (kind) => !paths.has(`${base}.${kind}.yaml`) && paths.has(`${base}.${kind}.yml`) ? `${base}.${kind}.yml` : void 0;
    const testsFile = yml("tests"), sidecarFile = yml("wizard"), serviceFile = yml("service");
    return {
      path: f.path,
      hasTests: paths.has(base + ".tests.yaml") || !!testsFile,
      hasSidecar: paths.has(base + ".wizard.yaml") || !!sidecarFile,
      // only when there is one (since 1.19): the list of a model with no service file stays as it was
      ...paths.has(base + ".service.yaml") || serviceFile ? { hasService: true } : {},
      ...testsFile ? { testsFile } : {},
      ...sidecarFile ? { sidecarFile } : {},
      ...serviceFile ? { serviceFile } : {}
    };
  }).sort((a, b) => a.path.localeCompare(b.path));
}
var unescapeXml = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-fA-F]+);/g, (_m, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10))).replace(/&amp;/g, "&");
function modelHead(xml) {
  const root = /<(?:[A-Za-z_][\w.-]*:)?definitions\b[^>]*>/.exec(xml.replace(/<!--[\s\S]*?-->/g, ""))?.[0] ?? "";
  const attr = (name) => {
    const m = new RegExp("\\s" + name + `\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(root);
    return m ? unescapeXml(m[1] ?? m[2] ?? "") : "";
  };
  return { namespace: attr("namespace"), name: attr("name") };
}
async function modelIndex(root, { shallow = false } = {}) {
  const out = [];
  for (const f of (await walkFiles(root, root, [], 0, shallow ? 0 : 8)).filter((x) => isModelFile(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const xml = await readFile(join(root, f.path), "utf8").catch(() => "");
    out.push({ path: f.path, ...modelHead(xml) });
  }
  return out;
}

// ../host-core/src/export-files.ts
import { createHash } from "node:crypto";
import { relative as relative2, sep as sep2 } from "node:path";

// ../host-core/src/export-markup.ts
var ELEMENTS = /* @__PURE__ */ new Set([
  "html",
  "head",
  "meta",
  "title",
  "style",
  "body",
  "div",
  "span",
  "p",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "colgroup",
  "col",
  "pre",
  "code",
  "b",
  "i",
  "em",
  "strong",
  "sub",
  "sup",
  "ul",
  "ol",
  "li",
  "svg",
  "g",
  "defs",
  "marker",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "desc"
]);
var LINK = { element: "a", attributes: /* @__PURE__ */ new Set(["href", "title", "style", "lang"]) };
var WEB_ADDRESS = /^https:\/\/[^\s"'<>\\`\u0000-\u001F\u007F]+$/i;
var REFUSED = /* @__PURE__ */ new Set(["href", "xlink:href", "src", "srcset", "srcdoc", "action", "formaction", "data", "background", "poster", "ping", "http-equiv", "manifest", "codebase", "is", "from", "to", "values", "attributename"]);
var WORDS = /* @__PURE__ */ new Set(["title", "alt", "aria-label", "content", "lang", "name", "charset"]);
var NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
var TAG = /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z][A-Za-z0-9:-]*(?:="[^"<]*")?)*)\s*(\/?)>/y;
var ATTRIBUTE = /\s+([A-Za-z][A-Za-z0-9:-]*)(?:="([^"<]*)")?/g;
var START = { svg: /^\s*(?:<\?xml version="1\.0"(?: encoding="[A-Za-z0-9-]+")?\s*\?>\s*)?(?=<svg[\s>])/, html: /^\s*<!doctype html>\s*/i };
function decoded(value) {
  let unknown = false;
  const text2 = value.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));?/g, (_, dec, hex, name) => {
    if (name !== void 0) {
      if (name in NAMED) return NAMED[name];
      unknown = true;
      return "";
    }
    const code2 = dec !== void 0 ? Number(dec) : parseInt(hex, 16);
    if (!(code2 > 0 && code2 <= 1114111) || code2 >= 55296 && code2 <= 57343) {
      unknown = true;
      return "";
    }
    return String.fromCodePoint(code2);
  });
  return unknown ? null : text2;
}
function activeStyle(css) {
  if (/\\|\/\*/.test(css)) return true;
  const text2 = css.toLowerCase().replace(/\s+/g, "");
  return /url\((?!#[a-z0-9_-]+\))|@import|@font-face|@namespace|expression\(|javascript:|vbscript:|behavior:|-moz-binding|image-set\(|image\(|src\(/.test(text2);
}
function markupProblem(kind, content) {
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(content)) return "a control character";
  const start = START[kind].exec(content);
  if (!start) return kind === "svg" ? "not an SVG picture" : "not an HTML document";
  let at = start[0].length;
  let first = true;
  while (at < content.length) {
    const next = content.indexOf("<", at);
    if (next < 0) break;
    TAG.lastIndex = next;
    const tag = TAG.exec(content);
    if (!tag) return `markup that is not a plain tag: "${content.slice(next, next + 24)}"`;
    const [whole, closing, rawName, attributes] = tag;
    const name = rawName.toLowerCase();
    const link = kind === "html" && name === LINK.element;
    if (!ELEMENTS.has(name) && !link) return `the element <${rawName}>`;
    if (first && name !== kind) return kind === "svg" ? "not an SVG picture" : "not an HTML document";
    first = false;
    if (closing && attributes.trim()) return `a closing tag with attributes: </${rawName}>`;
    for (const [, rawAttribute, rawValue = ""] of attributes.matchAll(ATTRIBUTE)) {
      const attribute = rawAttribute.toLowerCase();
      if (link && !LINK.attributes.has(attribute)) return `the attribute "${rawAttribute}" of a link`;
      if (attribute.startsWith("on") || REFUSED.has(attribute) && !(link && attribute === "href")) return `the attribute "${rawAttribute}"`;
      const value = decoded(rawValue);
      if (value === null) return `a character reference in the attribute "${rawAttribute}"`;
      if (link && attribute === "href") {
        if (!WEB_ADDRESS.test(value)) return `a link that is not to an https: address: "${rawValue.slice(0, 40)}"`;
      } else if (attribute === "xmlns" || attribute.startsWith("xmlns:")) {
        if (value !== "http://www.w3.org/2000/svg") return `the namespace "${rawValue.slice(0, 40)}"`;
      } else if (!WORDS.has(attribute) && activeStyle(value)) return `the value of the attribute "${rawAttribute}"`;
    }
    at = next + whole.length;
    if (name === "style" && !closing) {
      const end = content.toLowerCase().indexOf("</style>", at);
      if (end < 0) return "a style sheet without an end";
      const css = content.slice(at, end);
      if (css.includes("<") || css.includes("&") || activeStyle(css)) return "a style sheet that loads or runs something";
      at = end;
    }
  }
  return first ? kind === "svg" ? "not an SVG picture" : "not an HTML document" : null;
}

// ../host-core/src/export-files.ts
var EXPORT_KINDS = {
  svg: { suffix: ".diagram.svg", text: true },
  png: { suffix: ".diagram.png", text: false },
  html: { suffix: ".docs.html", text: true },
  md: { suffix: ".docs.md", text: true }
};
var isExportKind = (value) => typeof value === "string" && Object.prototype.hasOwnProperty.call(EXPORT_KINDS, value);
var isExportFile = (path) => Object.values(EXPORT_KINDS).some((kind) => path.toLowerCase().endsWith(kind.suffix));
var PNG_START = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function exportBytes(kind, content) {
  if (typeof content !== "string" || !content) throw fail(400, "The content is missing.");
  if (kind === "png") {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(content)) throw fail(400, "The picture is not base64 text.");
    const bytes = Buffer.from(content, "base64");
    if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_START)) throw fail(400, "The content is not a PNG picture.");
    return bytes;
  }
  if (kind !== "md") {
    const problem = markupProblem(kind, content);
    if (problem) throw fail(400, problem.startsWith("not a") ? `The content is ${problem}.` : `The content has a part that runs in a browser, or that is not plain markup: ${problem}. An export file is a picture or a text only.`);
  }
  return Buffer.from(content, "utf8");
}
async function writeExport(root, relativeModel, kind, content, written) {
  if (!isExportKind(kind)) throw fail(400, `The kind of the export must be one of: ${Object.keys(EXPORT_KINDS).join(", ")}.`);
  const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: ".dmn" });
  const { suffix } = EXPORT_KINDS[kind];
  const rel = (p) => relative2(root, p).split(sep2).join("/");
  const out = await insideRoot(root, rel(model.replace(/\.dmn$/i, "") + suffix), { allow: (p) => p.toLowerCase().endsWith(suffix), kinds: suffix });
  const bytes = exportBytes(kind, content);
  await writeReplacing(out, bytes);
  written.set(rel(out), createHash("sha256").update(bytes).digest("hex"));
  return { ok: true, kind, path: rel(out), fullPath: out, bytes: bytes.length };
}

// ../host-core/src/watch.ts
import { watch } from "node:fs";
import { sep as sep3 } from "node:path";
var POLL_MS = 1500;
function watchFiles(root, mode, onChange) {
  const timers = /* @__PURE__ */ new Map();
  const later = (rel) => {
    clearTimeout(timers.get(rel));
    timers.set(rel, setTimeout(() => {
      timers.delete(rel);
      onChange(rel);
    }, 150));
  };
  let watcher = null, poll = null, closed = false;
  const startPolling = () => {
    if (poll || closed) return;
    let known = null, busy = false;
    const scan = async () => {
      if (busy) return;
      busy = true;
      try {
        const now = new Map((await walkFiles(root)).map((f) => [f.path, f.mtime]));
        if (known) {
          for (const [rel, mtime] of now) if (known.get(rel) !== mtime) onChange(rel);
          for (const rel of known.keys()) if (!now.has(rel)) onChange(rel);
        }
        known = now;
      } finally {
        busy = false;
      }
    };
    scan();
    poll = setInterval(scan, POLL_MS);
    poll.unref?.();
  };
  if (mode === "poll" || mode !== "watch" && process.platform === "linux") startPolling();
  else {
    try {
      watcher = watch(root, { recursive: true }, (_type, name) => {
        if (!name) return;
        const rel = String(name).split(sep3).join("/");
        if (!isTextFile(rel) || rel.split("/").some((part) => SKIP_DIRS.has(part))) return;
        later(rel);
      });
      watcher.on("error", () => {
        try {
          watcher?.close();
        } catch {
        }
        watcher = null;
        startPolling();
      });
    } catch {
      startPolling();
    }
  }
  return {
    mode: () => poll ? "poll" : watcher ? "watch" : "off",
    close() {
      closed = true;
      try {
        watcher?.close();
      } catch {
      }
      if (poll) clearInterval(poll);
      for (const t of timers.values()) clearTimeout(t);
    }
  };
}

// ../host-core/src/wizard-build.ts
import { createHash as createHash2 } from "node:crypto";
import { readFile as readFile2, readdir as readdir2, realpath as realpath2 } from "node:fs/promises";
import { existsSync, realpathSync, statSync } from "node:fs";
import { dirname as dirname2, join as join2, relative as relative3, resolve as resolve2, sep as sep4 } from "node:path";
import { pathToFileURL } from "node:url";
var MAX_PREVIEW_IMAGES = 64;
var isWizardScript = (p) => /(^|[\\/])dmn-wizard-(engine|runtime)\.[0-9a-f]{16}\.js$/.test(p);
var hashOf = (text2) => createHash2("sha256").update(text2).digest("hex");
function buildOptionsOf(input) {
  const { scripts, scriptBaseUrl, sidecarOverrides, target } = input ?? {};
  if (sidecarOverrides !== void 0 && (typeof sidecarOverrides !== "object" || sidecarOverrides === null || Array.isArray(sidecarOverrides))) throw fail(400, '"sidecarOverrides" must be a map, for example { "export": { "submit": { "targetOrigin": "https://example.sharepoint.com" } } }.');
  if (scripts !== void 0 && scripts !== "inline" && scripts !== "external") throw fail(400, '"scripts" must be "inline" or "external".');
  if (scriptBaseUrl !== void 0 && (typeof scriptBaseUrl !== "string" || scriptBaseUrl.length > 2e3)) throw fail(400, '"scriptBaseUrl" must be a text of at most 2000 characters.');
  if (target !== void 0 && !WIZARD_TARGETS.includes(target)) throw fail(400, `"target" must be ${quotedList(WIZARD_TARGETS)}.`);
  if (target === "confluence" && scripts === "external") throw fail(400, 'A build for Confluence has its scripts inline: leave out "scripts": "external".');
  return { ...scripts !== void 0 ? { scripts } : {}, ...scriptBaseUrl !== void 0 ? { scriptBaseUrl } : {}, ...sidecarOverrides !== void 0 ? { sidecarOverrides } : {}, ...target !== void 0 ? { target } : {} };
}
function createWizardBuilder(places) {
  let compiler = null;
  const compilerPath = () => places.filter((p) => existsSync(p) && existsSync(join2(dirname2(p), "assets.json"))).map((p) => ({ p, at: statSync(p).mtimeMs })).sort((a, b) => b.at - a.at)[0]?.p;
  async function loadCompiler() {
    const found = compilerPath();
    if (!found) throw fail(503, 'The wizard compiler is not built. Run "npm run build -w @dmn-workbench/workbench" in the repository. It builds the wizard package and copies the compiler into the extension folder.');
    const at = statSync(found).mtimeMs;
    if (compiler?.path !== found || compiler.at !== at) compiler = { path: found, at, module: await import(pathToFileURL(found).href + "?t=" + at) };
    return compiler.module;
  }
  const inlineCopies = /* @__PURE__ */ new Map();
  const inlineCopy = (fullPath, html) => {
    const copy = inlineCopies.get(fullPath);
    return copy && copy.hash === hashOf(html) ? copy.html : void 0;
  };
  async function build(root, relativeModel, built, { shallow = false, scripts, scriptBaseUrl, sidecarOverrides, target } = {}) {
    const external = scripts === "external";
    const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: ".dmn" });
    const base = model.replace(/\.dmn$/i, "");
    const rel = (p) => relative3(root, p).split(sep4).join("/");
    const sidecar = [base + ".wizard.yaml", base + ".wizard.yml"].find((p) => existsSync(p));
    if (sidecar) await insideRoot(root, rel(sidecar), { mustExist: true, allow: (p) => /\.wizard\.ya?ml$/i.test(p), kinds: ".wizard.yaml" });
    const out = await insideRoot(root, rel(base + ".wizard.html"), { allow: isWizardHtml, kinds: ".wizard.html" });
    const { compileWizard, findImportedModels } = await loadCompiler();
    const found = shallow ? (await readdir2(root, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => ({ path: e.name })) : await walkFiles(root);
    const others = found.filter((f) => isModelFile(f.path)).map((f) => join2(root, f.path));
    const realRoot = await realpath2(root);
    const inWorkspace = (path) => {
      try {
        const full = resolve2(path);
        if (!full.startsWith(root + sep4) || !isModelFile(full)) return false;
        if (relative3(root, full).split(sep4).some((part) => SKIP_DIRS.has(part))) return false;
        return realpathSync(full).startsWith(realRoot + sep4);
      } catch {
        return false;
      }
    };
    const imports = typeof findImportedModels === "function" ? findImportedModels(await readFile2(model, "utf8"), model, others, inWorkspace) : [];
    const input = { dmnPath: model, ...sidecar ? { sidecarPath: sidecar } : {}, ...imports ? { imports } : {}, ...sidecarOverrides !== void 0 ? { sidecarOverrides } : {} };
    const result = await compileWizard({ ...input, ...scripts !== void 0 ? { scripts } : {}, ...scriptBaseUrl !== void 0 ? { scriptBaseUrl } : {}, ...target !== void 0 ? { target } : {} });
    const written = [];
    if (result.ok && result.html) {
      if (target === "confluence" && result.html.includes('http-equiv="Content-Security-Policy"')) throw fail(503, 'The wizard compiler of this installation is too old for target: "confluence". Update DMN Workbench.');
      if (external) {
        if (!Array.isArray(result.scripts) || result.scripts.length !== 2) throw fail(503, 'The wizard compiler of this installation is too old for scripts: "external". Update DMN Workbench.');
        for (const file of result.scripts) {
          const target2 = await insideRoot(root, rel(join2(dirname2(out), file.name)), { allow: isWizardScript, kinds: "the script files of a wizard" });
          await writeReplacing(target2, file.text);
          written.push({ role: file.role, name: file.name, path: rel(target2), url: file.url, bytes: file.bytes });
        }
      }
      await writeReplacing(out, result.html);
      built.set(rel(out), hashOf(result.html));
      inlineCopies.delete(out);
      if (external) {
        const builtAt = /"builtAt":"([^"]*)"/.exec(result.html)?.[1];
        const inline = await compileWizard({ ...input, ...builtAt ? { builtAt } : {} });
        if (inline.ok && inline.html) inlineCopies.set(out, { hash: hashOf(result.html), html: inline.html });
      }
    }
    return {
      ok: result.ok,
      mode: result.mode,
      problems: result.problems,
      model: rel(model),
      sidecar: sidecar ? rel(sidecar) : null,
      importedModels: imports?.length ?? 0,
      ...result.ok ? { path: rel(out), fullPath: out, bytes: result.bytes ?? Buffer.byteLength(result.html ?? "", "utf8") } : {},
      ...result.ok && external ? { scripts: written } : {},
      ...sidecarOverrides !== void 0 ? { sidecarOverrides: true } : {},
      ...target === "confluence" ? { target } : {}
    };
  }
  async function images(root, relativeModel, files) {
    if (!Array.isArray(files) || files.length > MAX_PREVIEW_IMAGES || files.some((f) => typeof f !== "string" || f.length > 300)) throw fail(400, `"files" must be a list of at most ${MAX_PREVIEW_IMAGES} file names.`);
    const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: ".dmn" });
    const { readImageFiles } = await loadCompiler();
    if (typeof readImageFiles !== "function") return { images: {} };
    const names = [...new Set(files)];
    const read = readImageFiles(names.map((file) => ({ path: file, file })), { folder: dirname2(model) });
    return { images: read.images };
  }
  return { compilerPath, build, inlineCopy, images };
}

// ../host-core/src/wizard-preview.ts
var DATA = /(<script type="application\/json" id="wizard-data">)([\s\S]*?)(<\/script>)/;
var isObj = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function dataOf(html) {
  const found = DATA.exec(html);
  if (!found) return null;
  try {
    const data = JSON.parse(found[2]);
    return isObj(data) ? data : null;
  } catch {
    return null;
  }
}
function submitOf(data) {
  const sidecar = data.sidecar;
  const exp = isObj(sidecar) ? sidecar.export : null;
  if (!isObj(exp) || !Array.isArray(exp.explicitActions) || !exp.explicitActions.includes("submit") || !isObj(exp.submit)) return null;
  return typeof exp.submit.targetOrigin === "string" ? exp.submit : null;
}
function previewInfo(html) {
  const data = dataOf(html);
  if (!data) return null;
  const sidecar = isObj(data.sidecar) ? data.sidecar : null;
  const meta = isObj(data.meta) ? data.meta : {};
  const presentation = sidecar && isObj(sidecar.presentation) ? sidecar.presentation : {};
  const model = typeof meta.modelFile === "string" ? meta.modelFile : null;
  const submit = submitOf(data);
  return {
    title: typeof presentation.title === "string" && presentation.title.trim() ? presentation.title.trim() : model ?? "Wizard",
    mode: typeof data.mode === "string" ? data.mode : "form",
    model,
    submit: submit ? { targetOrigin: String(submit.targetOrigin).trim(), label: typeof submit.label === "string" && submit.label.trim() ? submit.label.trim() : null } : null
  };
}
function previewCopy(html) {
  const data = dataOf(html);
  if (!data) return null;
  const submit = submitOf(data);
  if (!submit || submit.targetOrigin === "*") return html;
  submit.targetOrigin = "*";
  const text2 = JSON.stringify(data).replace(/</g, "\\u003c");
  return html.replace(DATA, (_all, open, _old, close) => open + text2 + close);
}

// ../host-core/src/snapshot.ts
function snapshotAnswer(action, state) {
  switch (action) {
    case "get_model_summary":
      return {
        file: state.file,
        unsavedChanges: state.unsavedChanges,
        engine: state.engine,
        ...state.summary,
        tests: state.tests,
        proposal: state.proposal,
        decidedProposals: state.decidedProposals
      };
    case "get_selection":
      return { file: state.file, view: state.view, ...state.selection };
    case "get_proposal_status": {
      const accepted = Array.isArray(state.decidedProposals) && state.decidedProposals.some((d) => d?.status === "accepted");
      return {
        waiting: state.proposal,
        decided: state.decidedProposals,
        unsavedChanges: state.unsavedChanges,
        ...state.unsavedChanges && accepted ? { note: 'The model in the workbench has changes that are not saved. An accepted proposal is in the files only after the user saves (Ctrl S, or "Accept and save"). build_wizard and each tool that reads the files use the saved files. Ask the user to save before you build.' } : {}
      };
    }
    default:
      throw new Error("Unknown snapshot action: " + action);
  }
}

// ../host-core/src/server.ts
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHash as createHash3 } from "node:crypto";
import { readFile as readFile3, stat as stat2, unlink as unlink2 } from "node:fs/promises";
import { extname, join as join3, relative as relative4, resolve as resolve3, sep as sep5 } from "node:path";

// ../host-core/src/view-store.ts
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname as dirname3 } from "node:path";
var MAX_VIEW_BYTES = 512 * 1024;
var MAX_VIEW_KEYS = 400;
function parseView(text2) {
  const view = {};
  if (!text2 || text2.length > MAX_VIEW_BYTES) return view;
  let raw;
  try {
    raw = JSON.parse(text2);
  } catch {
    return view;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return view;
  for (const [key, value] of Object.entries(raw).slice(0, MAX_VIEW_KEYS)) if (key.length <= 300 && typeof value === "string") view[key] = value;
  return view;
}
function readView(file) {
  try {
    return parseView(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}
function writeView(file, view) {
  mkdirSync(dirname3(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  writeFileSync(part, JSON.stringify(view, null, 2) + "\n", { mode: 384 });
  replaceWith(part, file);
}
var BUSY = /* @__PURE__ */ new Set(["EPERM", "EACCES", "EBUSY"]);
var waitCell = null;
var pause = (ms) => Atomics.wait(waitCell ??= new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function replaceWith(part, file, rename2 = renameSync, tries = process.platform === "win32" ? 10 : 1) {
  for (let i = 1; ; i++) {
    try {
      rename2(part, file);
      return;
    } catch (error) {
      if (i >= tries || !BUSY.has(error.code ?? "")) {
        try {
          unlinkSync(part);
        } catch {
        }
        throw error;
      }
      pause(10 * i);
    }
  }
}
function mergeView(view, set, remove) {
  const merged = { ...view, ...parseView(JSON.stringify(set ?? null) ?? null) };
  if (Array.isArray(remove)) {
    for (const key of remove) if (typeof key === "string") delete merged[key];
  }
  return merged;
}
function viewScript(entries) {
  if (!entries) return "/* this host does not keep the view: the store of the browser is enough */\n";
  const saved = JSON.stringify(entries).replace(/[<>\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  return `(function () {
  try {
    var store = localStorage, saved = ${saved}, key;
    // what the file has, as far as this page knows: only the entries that differ from it are sent
    var known = Object.create(null);
    for (key in saved) { store.setItem(key, saved[key]); known[key] = saved[key]; }
    var read = function () { var all = Object.create(null); for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k !== null) all[k] = store.getItem(k) || ''; } return all; };
    var busy = false;
    var send = function (leaving) {
      try {
        if (busy && leaving !== true) return;
        var now = read(), set = {}, remove = [], changes = 0, k;
        for (k in now) if (known[k] !== now[k]) { set[k] = now[k]; changes++; }
        for (k in known) if (!(k in now)) { remove.push(k); changes++; }
        if (!changes) return;
        var body = JSON.stringify({ set: set, remove: remove });
        busy = true;
        // The entries count as kept only when the host says so. After a fault they are sent again at the next turn.
        // "Too large" is final: the same entries would be too large again.
        fetch('api/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: leaving === true && body.length < 60000 }).then(function (answer) {
          busy = false;
          if (!answer.ok && answer.status !== 413) return;
          for (var k in set) known[k] = set[k];
          for (var i = 0; i < remove.length; i++) delete known[remove[i]];
        }, function () { busy = false; });
      } catch (e) { busy = false; }
    };
    setInterval(send, 1500);
    addEventListener('pagehide', function () { send(true); });
  } catch (e) { /* a page without a store: nothing to keep */ }
})();
`;
}

// ../host-core/src/server.ts
var RPC_TIMEOUT_MS = 2e4;
var MAX_PROMPT = 6e4;
var PAGE_WAIT_MS = 1e4;
var ASSISTANT_KINDS = ["copilot", "mcp", "none"];
async function readBody(req, limit = 8 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw fail(413, "The request is too large.");
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw fail(400, "The request body is not JSON.");
  }
}
var PREVIEW_SANDBOX = "allow-scripts allow-forms allow-downloads";
function openWithSystem(fullPath) {
  const [command, args] = process.platform === "win32" ? ["rundll32.exe", ["url.dll,FileProtocolHandler", fullPath]] : process.platform === "darwin" ? ["open", [fullPath]] : ["xdg-open", [fullPath]];
  return new Promise((done, reject) => {
    const child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      done();
    });
  });
}
async function startWorkbench({ root, uiDir: uiDir2, compilerPlaces: compilerPlaces2, port = 0, base = "/", assistant = null, assistantKind = "copilot", hostTheme = false, viewFile: viewFile2, watchMode = "auto", dev = false, pageWaitMs = PAGE_WAIT_MS, openUrl = openWithSystem, openFile = openWithSystem }) {
  const clients = /* @__PURE__ */ new Set();
  const pending = /* @__PURE__ */ new Map();
  const ownWrites = /* @__PURE__ */ new Map();
  const devAsks = [];
  const devOpened = [];
  const built = /* @__PURE__ */ new Map();
  const exported = /* @__PURE__ */ new Map();
  const wizard = createWizardBuilder(compilerPlaces2);
  let pageState = null;
  let nextId = 1;
  const send = (event, data) => {
    for (const res of clients) res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
  };
  const waiters = /* @__PURE__ */ new Set();
  function waitForPage(ready) {
    if (ready()) return Promise.resolve(true);
    return new Promise((done) => {
      const end = (ok) => {
        clearTimeout(timer);
        waiters.delete(waiter);
        done(ok);
      };
      const waiter = { check: () => {
        if (ready()) end(true);
      }, stop: () => end(false) };
      const timer = setTimeout(waiter.stop, pageWaitMs);
      waiters.add(waiter);
    });
  }
  const stateListeners = /* @__PURE__ */ new Set();
  const pageChanged = () => {
    for (const waiter of [...waiters]) waiter.check();
  };
  const waited = pageWaitMs >= 1e3 ? Math.round(pageWaitMs / 100) / 10 + " seconds" : pageWaitMs + " ms";
  const NOT_LOADED = assistantKind === "copilot" ? `The page of the DMN Workbench canvas has not loaded (waited ${waited}). The page loads when its tab shows: ask the user to bring the DMN Workbench canvas to the front, and to close an older DMN Workbench tab if there is one. Then call the action again.` : `The page of DMN Workbench has not loaded (waited ${waited}). Ask the user to bring the window of DMN Workbench to the front. Then call the action again.`;
  async function builtWizard(rel) {
    const full = await insideRoot(root, rel, { mustExist: true, allow: isWizardHtml, kinds: ".wizard.html" });
    const data = await readFile3(full);
    const key = relative4(root, full).split(sep5).join("/");
    if (built.get(key) !== createHash3("sha256").update(data).digest("hex")) throw fail(409, "This file was not built by the workbench in this session, or it changed since. Build the HTML file again.");
    const inline = wizard.inlineCopy(full, data);
    return { full, key, data, show: inline === void 0 ? data : Buffer.from(inline, "utf8") };
  }
  const previewUrl = (key) => `http://127.0.0.1:${server.address().port}${base}preview.html?path=${encodeURIComponent(key)}`;
  async function openPreview(key) {
    const address = previewUrl(key);
    if (dev) {
      devOpened.push("preview:" + key);
      if (devOpened.length > 50) devOpened.shift();
    } else await openUrl(address);
    return address;
  }
  async function askPage(action, input) {
    if (!await waitForPage(() => clients.size > 0)) throw new Error(NOT_LOADED);
    const id = String(nextId++);
    return new Promise((done, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("The workbench did not answer in time."));
      }, RPC_TIMEOUT_MS);
      pending.set(id, { done, reject, timer });
      const target = [...clients].pop();
      target.write(`event: request
data: ${JSON.stringify({ id, action, input: input ?? {} })}

`);
    });
  }
  const watcher = watchFiles(root, watchMode, async (rel) => {
    const mtime = await stat2(join3(root, rel)).then((s) => s.mtimeMs, () => 0);
    const own = ownWrites.get(rel);
    if (own && Math.abs(own - mtime) < 5) return;
    send("file-changed", { path: rel, mtime });
  });
  const needState = async () => {
    if (!await waitForPage(() => !!pageState)) throw new Error(clients.size ? `${assistantKind === "copilot" ? "The DMN Workbench canvas" : "DMN Workbench"} has not loaded a model yet. Try again in a moment.` : NOT_LOADED);
    return pageState;
  };
  const actions = {
    async get_model_summary() {
      return snapshotAnswer("get_model_summary", await needState());
    },
    async get_selection() {
      return snapshotAnswer("get_selection", await needState());
    },
    async get_proposal_status() {
      return snapshotAnswer("get_proposal_status", await needState());
    },
    async list_models() {
      return { workspace: root, models: await listModels(root) };
    },
    async build_wizard(input) {
      const options = buildOptionsOf(input);
      const s = await needState();
      if (!s.file) throw new Error("No model is open in the workbench.");
      if (s.unsavedChanges) throw new Error("The workbench has unsaved changes, and the wizard is built from the saved files. Ask the user to save first (Ctrl S).");
      const result = await wizard.build(root, s.file, built, options);
      send("wizard-built", result);
      return result.ok && typeof result.path === "string" ? { ...result, previewUrl: previewUrl(result.path) } : result;
    },
    async preview_wizard() {
      const s = await needState();
      if (!s.file) throw new Error("No model is open in the workbench.");
      const path = s.file.replace(/\.dmn$/i, "") + ".wizard.html";
      let file;
      try {
        file = await builtWizard(path);
      } catch {
        throw new Error(`The wizard of "${s.file}" was not built in this session, or the built file changed since. Call build_wizard first.`);
      }
      const info = previewInfo(file.data.toString("utf8"));
      if (!info) throw new Error(`"${file.key}" is not a built wizard. Call build_wizard first.`);
      const url = await openPreview(file.key);
      return { ok: true, path: file.key, url, opened: true, submit: info.submit, note: info.submit ? "The preview page is open in the browser of the user. It shows the message that the wizard sends on Submit, and the user chooses what the host answers." : 'The preview page is open in the browser of the user. This wizard has no Submit button, so it sends nothing to a host page. To add one, put "submit" in export.explicitActions of the sidecar, with export.submit.targetOrigin.' };
    },
    async create_model(input) {
      const asked = typeof input?.path === "string" ? input.path.trim().replace(/\\/g, "/") : "";
      if (!asked) throw new Error('Give the path of the new model in "path", from the workspace root, for example "models/my-decision.dmn".');
      if (input?.name !== void 0 && (typeof input.name !== "string" || input.name.length > 200)) throw new Error('"name" must be a text of at most 200 characters.');
      const full = await insideRoot(root, /\.dmn$/i.test(asked) ? asked : asked + ".dmn", { allow: isModelFile, kinds: ".dmn" });
      const path = relative4(root, full).split(sep5).join("/");
      if (await stat2(full).then(() => true, () => false)) throw new Error(`The file "${path}" exists already. Nothing was changed. Open it with open_file, or give another path.`);
      return askPage("create_model", { path, name: typeof input?.name === "string" ? input.name.trim() : "", open: input?.open !== false });
    },
    async open_file(input) {
      const full = await insideRoot(root, String(input?.path ?? ""), { mustExist: true, allow: isModelFile, kinds: ".dmn" });
      return askPage("open_file", { path: relative4(root, full).split(sep5).join("/") });
    }
  };
  for (const a of ACTIONS) if (!actions[a.name]) actions[a.name] = (input) => askPage(a.name, input);
  let last = Promise.resolve();
  for (const name of Object.keys(actions)) {
    const run = actions[name];
    actions[name] = (input) => {
      const mine = last.then(() => run(input));
      last = mine.catch(() => {
      });
      return mine;
    };
  }
  function startAsk(prompt, title) {
    const id = "ask" + nextId++;
    if (!assistant) {
      devAsks.push({ id, title, prompt, at: Date.now() });
      if (devAsks.length > 50) devAsks.shift();
      return { id, connected: false };
    }
    Promise.resolve().then(() => assistant.ask(prompt, { title })).then((answer) => send("ask-update", { id, status: answer ? "answered" : "chat", text: answer || "" })).catch((error) => {
      const message = String(error?.message ?? error);
      if (/time(d)? ?out/i.test(message)) send("ask-update", { id, status: "chat", text: "" });
      else send("ask-update", { id, status: "error", text: message });
    });
    return { id, connected: true };
  }
  const server = createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(JSON.stringify(body));
    };
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
      if (host !== "127.0.0.1" && host !== "localhost") return json(403, { error: "Forbidden." });
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return json(403, { error: "Forbidden." });
      if (!url.pathname.startsWith(base)) return json(404, { error: "Not found." });
      const resource = url.pathname.slice(base.length);
      if (req.method === "GET" && resource === "api/info") return json(200, { workspace: root, dev, version: HOST_VERSION, copilot: !!assistant, assistant: assistantKind, ...hostTheme ? { hostTheme: true } : {}, watching: watcher.mode(), wizardCompiler: !!wizard.compilerPath() });
      if (req.method === "GET" && resource === "view.js") {
        res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
        return res.end(viewScript(viewFile2 ? readView(viewFile2) : null));
      }
      if (req.method === "POST" && resource === "api/view") {
        if (!viewFile2) return json(404, { error: "Not found." });
        const body = await readBody(req, MAX_VIEW_BYTES + 1024);
        const view = mergeView(readView(viewFile2), body.set, body.remove);
        if ((JSON.stringify(body.set ?? null) ?? "").length > MAX_VIEW_BYTES || JSON.stringify(view).length > MAX_VIEW_BYTES) throw fail(413, "The view is too large.");
        writeView(viewFile2, view);
        return json(200, { ok: true });
      }
      if (req.method === "GET" && resource === "api/files") return json(200, { files: await listModels(root) });
      if (req.method === "GET" && resource === "api/models") return json(200, { models: await modelIndex(root) });
      if (req.method === "GET" && resource === "api/file") {
        const rel = url.searchParams.get("path") ?? "";
        const full = await insideRoot(root, rel, { mustExist: true });
        const [content, info] = await Promise.all([readFile3(full, "utf8"), stat2(full)]);
        return json(200, { path: rel, content, mtime: info.mtimeMs });
      }
      if (req.method === "POST" && resource === "api/file") {
        const body = await readBody(req);
        if (typeof body.content !== "string") throw fail(400, "The content is missing.");
        const full = await insideRoot(root, body.path);
        if (body.create === true) await writeNew(full, body.content);
        else await writeReplacing(full, body.content);
        const info = await stat2(full);
        ownWrites.set(relative4(root, full).split(sep5).join("/"), info.mtimeMs);
        return json(200, { path: body.path, mtime: info.mtimeMs });
      }
      if (req.method === "POST" && resource === "api/file/remove") {
        const body = await readBody(req);
        const full = await insideRoot(root, body.path, { allow: isSidecarFile, kinds: ".wizard.yaml" });
        let removed = true;
        try {
          await unlink2(full);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          removed = false;
        }
        ownWrites.delete(relative4(root, full).split(sep5).join("/"));
        return json(200, { path: body.path, removed });
      }
      if (req.method === "POST" && resource === "api/wizard/build") {
        const body = await readBody(req);
        return json(200, await wizard.build(root, body.path, built, buildOptionsOf(body)));
      }
      if (req.method === "POST" && resource === "api/wizard/images") {
        const body = await readBody(req);
        return json(200, await wizard.images(root, body.path, body.files));
      }
      if (req.method === "GET" && resource === "api/wizard/html") {
        const { show } = await builtWizard(url.searchParams.get("path") ?? "");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
        return res.end(show);
      }
      if (req.method === "GET" && resource === "api/wizard/preview-info") {
        const { data, key } = await builtWizard(url.searchParams.get("path") ?? "");
        const info = previewInfo(data.toString("utf8"));
        if (!info) throw fail(409, "This file is not a built wizard. Build the HTML file again.");
        return json(200, { path: key, ...info });
      }
      if (req.method === "GET" && resource === "api/wizard/preview-frame") {
        const { show } = await builtWizard(url.searchParams.get("path") ?? "");
        const copy = previewCopy(show.toString("utf8"));
        if (copy === null) throw fail(409, "This file is not a built wizard. Build the HTML file again.");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": `sandbox ${PREVIEW_SANDBOX}` });
        return res.end(copy);
      }
      if (req.method === "POST" && resource === "api/wizard/preview") {
        const { key } = await builtWizard(String((await readBody(req)).path ?? ""));
        return json(200, { ok: true, path: key, url: await openPreview(key) });
      }
      if (req.method === "POST" && resource === "api/wizard/open") {
        const { full, key } = await builtWizard(String((await readBody(req)).path ?? ""));
        if (dev) {
          devOpened.push(key);
          if (devOpened.length > 50) devOpened.shift();
        } else await openFile(full);
        return json(200, { ok: true, path: key });
      }
      if (req.method === "POST" && resource === "api/export") {
        const body = await readBody(req, 24 * 1024 * 1024);
        return json(200, await writeExport(root, body.path, body.kind, body.content, exported));
      }
      if (req.method === "POST" && resource === "api/export/open") {
        const full = await insideRoot(root, String((await readBody(req)).path ?? ""), { mustExist: true, allow: isExportFile, kinds: "export" });
        const key = relative4(root, full).split(sep5).join("/");
        if (exported.get(key) !== createHash3("sha256").update(await readFile3(full)).digest("hex")) throw fail(409, "This file was not exported by the workbench in this session, or it changed since. Export it again.");
        if (dev) {
          devOpened.push("export:" + key);
          if (devOpened.length > 50) devOpened.shift();
        } else await openFile(full);
        return json(200, { ok: true, path: key });
      }
      if (req.method === "GET" && resource === "api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
        res.write("retry: 1000\n\n");
        clients.add(res);
        pageChanged();
        const beat = setInterval(() => res.write(": keep-alive\n\n"), 25e3);
        req.on("close", () => {
          clearInterval(beat);
          clients.delete(res);
        });
        return;
      }
      if (req.method === "POST" && resource === "api/state") {
        pageState = await readBody(req);
        pageChanged();
        for (const listener of [...stateListeners]) {
          try {
            listener();
          } catch {
          }
        }
        return json(200, { ok: true });
      }
      if (req.method === "POST" && resource === "api/reply") {
        const body = await readBody(req);
        const waiting = pending.get(String(body.id));
        if (waiting) {
          pending.delete(String(body.id));
          clearTimeout(waiting.timer);
          if (body.error) waiting.reject(new Error(body.error));
          else waiting.done(body.result);
        }
        return json(200, { ok: true });
      }
      if (req.method === "POST" && resource === "api/ask") {
        const body = await readBody(req, 512 * 1024);
        const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
        if (!prompt) throw fail(400, "The request for Copilot is empty.");
        if (prompt.length > MAX_PROMPT) throw fail(413, "The request for Copilot is too long.");
        return json(200, startAsk(prompt, String(body.title ?? "").slice(0, 200)));
      }
      if (dev && req.method === "POST" && resource.startsWith("dev/action/")) {
        const action = actions[resource.slice("dev/action/".length)];
        if (!action) return json(404, { error: "There is no such action." });
        try {
          return json(200, { result: await action(await readBody(req)) });
        } catch (error) {
          return json(200, { error: error.message });
        }
      }
      if (dev && req.method === "GET" && resource === "dev/asks") return json(200, { asks: devAsks });
      if (dev && req.method === "GET" && resource === "dev/opened") return json(200, { opened: devOpened });
      if (dev && req.method === "GET" && resource === "dev/actions") return json(200, { actions: ACTIONS });
      if (dev && req.method === "POST" && resource === "dev/answer") {
        const body = await readBody(req);
        send("ask-update", { id: String(body.id), status: body.status ?? "answered", text: String(body.text ?? "") });
        return json(200, { ok: true });
      }
      if (req.method === "GET") {
        const name = resource === "" ? "index.html" : resource;
        const full = resolve3(uiDir2, name);
        const type = ASSET_TYPES[extname(full).toLowerCase()];
        if (!full.startsWith(uiDir2 + sep5) || !type) return json(404, { error: "Not found." });
        const data = await readFile3(full).catch(() => null);
        if (!data) return json(404, { error: "Not found." });
        res.writeHead(200, { "Content-Type": type + (type.startsWith("text/") ? "; charset=utf-8" : ""), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
        return res.end(data);
      }
      json(404, { error: "Not found." });
    } catch (error) {
      if (!res.headersSent) json(error.status || 500, { error: error.message });
      else res.end();
    }
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", done);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}${base}`,
    actions,
    actionList: ACTIONS.map((a) => ({ ...a, run: (input) => actions[a.name](input ?? {}) })),
    onPageState(listener) {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
    close() {
      watcher.close();
      for (const waiter of [...waiters]) waiter.stop();
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error("The workbench was closed."));
      }
      for (const res of clients) res.end();
      server.close();
      server.closeAllConnections?.();
    }
  };
}

// ../host-core/src/dev.ts
async function startDevServer({ argv: argv2, uiDir: uiDir2, compilerPlaces: compilerPlaces2 }) {
  const argValue = (name) => {
    const i = argv2.indexOf(name);
    return i >= 0 ? argv2[i + 1] : void 0;
  };
  const root = cleanRoot(argValue("--root") ?? process.cwd());
  const asked = argValue("--assistant") ?? "copilot";
  if (!ASSISTANT_KINDS.includes(asked)) throw new Error(`--assistant must be one of ${ASSISTANT_KINDS.join(", ")}.`);
  const instance = await startWorkbench({ root, uiDir: uiDir2, compilerPlaces: compilerPlaces2, assistantKind: asked, port: Number(argValue("--port") ?? 5173), base: "/", watchMode: argValue("--watch") ?? "auto", dev: true });
  console.log(`DMN Workbench dev server: ${instance.url}  (workspace: ${root})`);
  return instance;
}

// src/declaration.ts
var canvasDeclaration = {
  id: "dmn-workbench",
  displayName: "DMN Workbench",
  description: "Build, check, test and explain DMN decision models (decision tables, FEEL, BKMs) with a diagram, editors and live test results. Read with get_model_summary, get_element, get_neighbourhood and get_rule; change only with propose_change. The user can send ready-made requests from the canvas: answer them as the request says.",
  // The path is from the folder of extension.mjs. The Copilot app takes a .png file only: with another kind of
  // file the extension does not load ("canvas dmn-workbench icon must be a .png").
  icon: "icon.png",
  inputSchema: { type: "object", properties: { file: { ...text, description: "Optional: path of a .dmn file to open, relative to the workspace root." } } },
  actions: ACTIONS.map(({ group, description, ...action }) => ({ ...action, description: `[${group}] ${description}` }))
};

// src/extension.ts
var here = dirname4(fileURLToPath(import.meta.url));
var uiDir = join4(here, "ui");
var compilerPlaces = [join4(here, "wizard", "compile.mjs"), resolve4(here, "..", "..", "..", "packages", "wizard", "dist", "compile.mjs")];
var argv = process.argv.slice(2);
var viewFile = join4(homedir(), ".dmn-workbench", "view.json");
var ASK_TIMEOUT_MS = 10 * 60 * 1e3;
if (argv.includes("--dev")) {
  await startDevServer({ argv, uiDir, compilerPlaces });
} else {
  let oldSdk = false;
  const sdk = await import("@microsoft/copilot-sdk/extension").catch(() => {
    oldSdk = true;
    return import("@github/copilot-sdk/extension");
  });
  const { createCanvas, joinSession } = sdk;
  const instances = /* @__PURE__ */ new Map();
  const rootFromLocation = resolve4(here, "..", "..", "..");
  let session = null;
  const assistant = {
    name: "GitHub Copilot",
    connected: () => !!session,
    async ask(prompt) {
      if (!session) throw new Error("The workbench is not connected to a Copilot session yet. Try again in a moment.");
      return askSession(session, prompt, ASK_TIMEOUT_MS);
    }
  };
  const find = async (ctx) => {
    const pending = instances.get(ctx?.instanceId) ?? [...instances.values()].pop();
    if (!pending) throw new Error("The DMN Workbench canvas is not open. Open the canvas first.");
    return pending;
  };
  const canvas = createCanvas({
    ...canvasDeclaration,
    async open(ctx) {
      const { instanceId } = ctx;
      if (!instances.has(instanceId)) {
        const root = cleanRoot(ctx.session?.workingDirectory ?? rootFromLocation);
        const base = "/" + randomBytes2(24).toString("hex") + "/";
        instances.set(instanceId, startWorkbench({ root, uiDir, compilerPlaces, base, assistant, viewFile }).catch((error) => {
          instances.delete(instanceId);
          throw error;
        }));
      }
      const instance = await instances.get(instanceId);
      const file = typeof ctx.input?.file === "string" && ctx.input.file ? "?file=" + encodeURIComponent(ctx.input.file.replace(/\\/g, "/")) : "";
      return { url: instance.url + file, title: "DMN Workbench" };
    },
    async onClose({ instanceId }) {
      const pending = instances.get(instanceId);
      instances.delete(instanceId);
      if (pending) (await pending).close();
    },
    actions: canvasDeclaration.actions.map((a) => ({ ...a, handler: async (ctx) => (await find(ctx)).actions[a.name](ctx.input ?? {}) }))
  });
  session = await joinSession({ canvases: oldSdk ? [canvas] : { definitions: [canvas] } });
}
