# Copilot in the workbench

This document describes what Copilot can do in DMN Workbench.

There are two directions:

- **Agent actions.** The Copilot agent calls an action of the canvas, to read the model or to propose a change. The actions are registered in `plugin/extensions/dmn-workbench/extension.mjs`.
- **Ready-made requests.** The user picks a request in the workbench. The workbench sends it to the agent with its context. The requests are in `packages/workbench/src/copilot/actions.ts`.

The agent cannot change the model directly. It makes a proposal, and the user accepts or rejects it.

The lists in this document are made from the code.

## Agent actions

The canvas has the id `dmn-workbench`. It registers 25 actions in four groups: Build, Check, Test and Explain.
The description that the agent sees starts with the group in brackets, for example `[Explain]`.

In the tables, "element" is the name or the id of a decision, a BKM, an input data element or a decision service.
An element of an imported model has a qualified name, for example `rates.Base rate`.
Rule numbers and column numbers in the input and the output of the actions start at 1.

### Explain

| Action | Input | What it returns |
|---|---|---|
| `get_model_summary` | None | The open file, unsaved changes or not, the name and the namespace of the model, each element with its kind, type and connections, the imports, the data types, the problems, the result of each test case, and the proposal that waits. The agent starts here. |
| `get_selection` | None | What the user selected: the element with its full table or FEEL, and the test case with its inputs, expected results and the values that the engine gave. |
| `get_element` | `element` | One element in full: type, what it reads, calls and is used by, and its logic as text and as data. For a boxed conditional, filter, for, some or every: `boxed` has the kind, the name of each item (`iteratorVariable`), and the `parts`, each with its role (`in` and `match` of a filter; `if`, `then` and `else`), what the role means, its `path`, and its FEEL text (`expression`), or the boxed expression in it. Change a part with `set_expression` and that `path`, or with `set_boxed`. When the shape is one that the workbench does not know (kept as XML, with no editor), the parts have no `path`. `xml` has the XML of that expression only. |
| `get_neighbourhood` | `element`, `depth` (1 to 3, default 1) | The element and the elements around it: what it reads and calls, and what uses it, each with its logic. Also its knowledge sources and notes. |
| `get_rule` | `element`, `rule` | One rule of a decision table: each input cell with its column expression and type, each output cell, the note, the problems, the overlaps of the rule, and the test cases that match it. |
| `get_data_types` | None | The data types, the type of each element, the elements with no type, the values that the test cases give to each input, and the values that the tables compare with. |
| `get_model_xml` | None | The DMN 1.6 XML, the tests YAML and the sidecar text as they are in the workbench now, with unsaved changes. |
| `list_imports` | None | The imports of the open model: name, file, namespace, loaded or not, the elements and types with their qualified names, and where the model uses them. Also the other `.dmn` files of the workspace that can be imported. |
| `select` | `element`, `testCase` (both optional) | Selects an element or a test case in the workbench, so that the user sees it. It changes nothing in the model. It returns the selection. |
| `get_wizard_sidecar` | `path`, `lines`, `whole` (all optional) | The text of the wizard sidecar, the mode (form or guided), the problems of the check, the names in the model that a sidecar can refer to, and a short reference of the sidecar format. With `path` (one key) or `lines` (for example `"371-390"`, at most 400 lines), only those lines, with their numbers. A sidecar of more than 25,000 characters comes as a map of its keys with their lines (`keys`), not as the whole text, because a host can refuse a large answer. `whole: true` gives the whole text also then. |

### Check

| Action | Input | What it returns |
|---|---|---|
| `validate_model` | None | The problems of the whole model and of the models that it imports (a problem of an imported model has `importedModel`, and its message says the model and the file), `typeWarnings` (the places where the types surely do not fit: a number that is compared with a string, a field that the type does not have; warnings only, with the element and the table cell, and they never stop a save or a proposal), the gap and overlap check of each decision table, the input data that no decision reads, the elements with no logic, the test counts, `testCasesWithWarnings` (the test cases with an input value that does not fit the model, or with a problem in the evaluation), and the short lists of `get_coverage`: `rulesWithNoTest`, `decisionsWithNoExpectation` and `rulesWithNoSource`. |
| `analyze_table` | `element` | The gap and overlap check of one decision table: the status (complete, problems or unknown), each gap and each overlap with an example. An example gives one value for each column of the table (`exampleInputs`). When a column is computed, such as `count(Fleet.vehicles)` or the result of another decision, its value is not an input of the model: the example is then in `exampleColumnValues`, and `computedColumns` and `exampleNote` say which columns are computed. The check knows that a count is never below 0 and is a whole number, so an example has no -1 claims. For an overlap: the rule numbers, and whether the outputs differ. When rules match together and the hit policy allows it (First, Priority, Collect and the others that are not Unique), that is not a problem: the answer has `allowedOverlaps` (how many groups of rules) and a `note` that says how the hit policy decides, and the summary is "No gaps. Overlaps are allowed". In a table that collects (Collect with no aggregation, Rule order, Output order), input values with no rule are not gaps, because the table gives an empty list there (with COUNT it gives 0): they are in `emptyResults`, `emptyNote` says what the table gives, and the summary is "No gaps that matter". |
| `validate_wizard` | `sidecar` (optional: a full YAML text), `sidecarPart` | The check of the wizard: mode, ok or not, and the problems with path, line and column. With `sidecar`, the given text is checked. Without it, the sidecar in the workbench is checked. A long text can come in parts, as for `propose_change`. |

### Test

| Action | Input | What it returns |
|---|---|---|
| `get_test_cases` | `names` (optional list) | The test cases with their inputs, expected results, pass or fail, and the values that the model gives. |
| `get_coverage` | `element` (optional) | The coverage in one answer: for each rule of each decision table (also in a BKM) its note, its source and the test cases that reach it; for each decision and BKM its source and the test cases that expect a value for it; the short lists `rulesWithNoTest`, `decisionsWithNoExpectation`, `rulesWithNoSource`, `assumptions` and `elementsWithNoSource`; `sources` (each reference with the rules, elements and test cases that carry it, and its `document` and `href` when the source data has them); `documents` (each knowledge source with its `address` and its `version`); and the count of the test cases with a warning. A rule or an element with source data also has `sources`: each clause with `document`, `documentVersion`, `href` and `quote`, as far as they are given. `sourceDataIgnored: true` on a rule says that its note names another clause than its data: the text wins, and the data is not used. |
| `run_tests` | None | Runs all test cases. Returns the counts, pass or fail for each case, and the expected and actual values of each failure. `withWarnings` at the top counts the cases with a warning. Such a case has `inputWarnings` (an input value does not fit the model) or `problems` (of the evaluation). A warning does not make a case fail. |
| `evaluate_case` | `testCase` or `inputs`; `decisions` (optional list) | Evaluates the model for one set of input values. For each decision: the value, the matched rules, the rules that give the result, the reason in plain English, and the problems. Also the BKM calls with arguments and results. It changes nothing. |
| `evaluate_cases` | `cases` (a list of `id`, `inputs`, `expect?`); `decisions?`, `include?`, `offset?`, `limit?` | Evaluates many rows in one call, for a check of the model against a data set. It uses the open model with its unsaved changes, changes nothing, and does not touch the saved test cases. The answer has the counts (`evaluated`, `matches`, `mismatches`, `errors`, `noExpectation`) and `rows`: for each row that does not match, its `id` and the `expected` and `actual` value of each decision. Two rows with the same inputs are two results. A row that the engine cannot evaluate (a wrong input value, for example) is an `error`, whatever was expected. `decisions` takes the decisions of imported models by their qualified name (`rates.Base rate`). `include: "all"` lists every row. At most 5000 rows in one call and 500 rows in one answer; `offset` reads the next part. For the rules behind one row, call `evaluate_case` with its inputs. |
| `propose_test_cases` | `cases` (necessary), `title`, `description`, `requestRef` | Proposes new test cases. A case with the name of an existing case replaces that case. The answer is the answer of `propose_change`, and for each case: would it pass, and what the model gives. `casesWithWarnings` at the top counts the cases with a warning. Such a case has `inputWarnings` (a wrong kind of value, a wrong form, a field or an input name that the model does not have, a value that is not allowed, an input with no value) or `problems` (of the evaluation). `remarks` lists the fields of a structure with no value. |

A case in `propose_test_cases` has `name` and `inputs` (both necessary), `expect` and `description`.

### Build

| Action | Input | What it returns |
|---|---|---|
| `list_models` | None | The workspace path and the `.dmn` files of the workspace. For each: has it a tests file, has it a sidecar. |
| `open_file` | `path` (from the workspace root) | Opens a `.dmn` file in the workbench and returns its summary. It is refused when the open model has unsaved changes. |
| `create_model` | `path` (from the workspace root), `name?`, `open?` | Makes a new, empty model in a new `.dmn` file and opens it. The user sees a message with the name of the file. The answer has `created` (the path), `name`, `namespace` and `opened`. A file that exists is never replaced: the action fails and changes nothing. When the open model has unsaved changes, or a proposal waits, the file is made but not opened (`opened: false`), the open model stays as it is, and `note` says what to do. With `open: false` the file is only made. |
| `propose_change` | See [propose_change](#propose_change) | The only way to change the model, the tests or the wizard sidecar. |
| `get_proposal_status` | None | The proposal that waits for the user (with the titles of its alternatives), and the proposals that the user accepted or rejected. `unsavedChanges` says if the model has changes that are not in the files. An accepted proposal is in the files only after the user saves, and the answer has a `note` that says so. Since 1.28.0 a proposal also has the answers of the user to the limit questions of the review (`review.answers`, `reviewAnswers` for a decided one): the value that the user expects, the result with the change, and `agrees`. |
| `build_wizard` | `scripts?` (`inline` or `external`), `scriptBaseUrl?`, `sidecarOverrides?`, `target?` (`standard` or `confluence`) | Builds the wizard of the open model into `<name>.wizard.html`, next to the model. Returns the path, the size and the problems, and `previewUrl`: the address of the preview page. It is refused when the workbench has unsaved changes. With `scripts: "external"` (since version 1.6) the engine and the wizard program are two `.js` files next to the HTML file, for a host that forbids inline scripts. The answer then has `scripts`: for each file `role`, `name`, `path`, `url` and `bytes`. `scriptBaseUrl` is the address of the folder that will hold them. `sidecarOverrides` (since version 1.6) is a map that is merged into the sidecar for this build only; the sidecar file does not change, and the answer has `sidecarOverrides: true`. `target: "confluence"` (since version 1.16) builds a file for the HTML macro "HTML Just Add+" of Confluence Cloud; the answer then has `target: "confluence"`. See [wizard-embedding.md](wizard-embedding.md) and [wizard-confluence.md](wizard-confluence.md). |
| `preview_wizard` | None | Opens the preview of the built wizard of the open model in the browser of the user: the wizard in a stand-in host page, the message that it sends on Submit, and the answer of the host. Returns the address and the Submit setting of the sidecar. It is refused when the wizard was not built in this session, or when the built file changed. |

### Where an action runs

The extension process answers these actions itself: `get_model_summary`, `get_selection` and `get_proposal_status` (from the last state that the page sent), `list_models`, `build_wizard` and `preview_wizard`.
For `open_file` and `create_model` it checks the path, and then the page opens or makes the file. The write of a new file refuses a path that is taken, so a file is never replaced.
The actions run one at a time, in the order they come. So an action that is sent together with `open_file` waits until the file is loaded.
The page answers all other actions, because the model and the engine are there.

An action that comes just after the canvas opened waits up to 10 seconds for the page to load. An action fails with a clear message when the page has not loaded (the message says how to show it), when no model is open, or when the page does not answer in 20 seconds.

## propose_change

### Input

| Field | Type | What it does |
|---|---|---|
| `title` | Text, necessary | A few words: what the change is. |
| `description` | Text | One or two sentences for the user: what changes and why. |
| `operations` | List | Small operations, applied in order. See the tables below. |
| `dmn` | Text | The full new DMN XML of the model. For large changes. Elements that stay must keep their ids. |
| `tests` | Text | The full new content of the tests YAML file. |
| `sidecar` | Text | The full new text of the wizard sidecar, or one part of it with `sidecarPart`. |
| `sidecarPart` | `{part, parts}` | Only for a long sidecar text: this call has part `part` of `parts` (at most 50). See [A long sidecar in parts](#a-long-sidecar-in-parts). |
| `requestRef` | Text | The reference of the request from the canvas that this proposal answers. |
| `alternatives` | List of 2 to 4 | Different ways to do the same thing. Each has `title` (necessary), `description`, and its own `operations`, `dmn`, `tests` and `sidecar`. |

Each alternative is made from the model as it is now. It is not made on top of the alternative before it.
The parts are applied in this order: `sidecar` text, `dmn`, `tests`, then `operations`.
A proposal that changes nothing is refused.

### A long sidecar in parts

A host can refuse a large input of one action call: in the Copilot app, a sidecar of about 100 KB
gave a "failed upload". So a sidecar text of more than about 25,000 characters goes in parts, one call each:

1. `propose_change {sidecar: "<lines of part 1>", sidecarPart: {part: 1, parts: 4}, title: "…"}`.
   The answer is `status: "part received"` and says which part to send next. Nothing shows yet.
2. Parts 2, 3 and 4 the same way. Each part has whole lines, in order. The workbench adds a line end
   to a part that does not end with one, and joins the parts.
3. With the last part, the workbench makes the proposal from the whole text. The answer is the
   usual answer of `propose_change`, with `wizardWithThisChange`.

`title`, `description`, `operations` and `requestRef` can come with any part. A later part wins.
Part 1 always starts again. A part that came already can come again: it replaces that part, and the
parts after it go, with their fields. A part out of order is refused with the number of the part that must come next.
Not with `alternatives`. `validate_wizard` takes parts in the same way, and its parts are kept apart
from those of `propose_change`.

A proposal in parts is made from the text that the assistant read before part 1. When the model, the
tests or the sidecar change in the workbench after part 1 (the user makes a change, or the file is opened
again), the next part is refused: nothing shows, nothing changes, and the parts that came are gone. The
assistant reads the sidecar again and sends the text again from part 1. This is checked again just before
the proposal shows.

### What it returns

For one proposal:

| Field | What it has |
|---|---|
| `proposalId`, `status` | The id, and the text that the proposal waits for the user. |
| `changes` | The list of changes, as text. |
| `issues` | The problems of the proposed model. |
| `operationsWithoutEffect` | Only when there are some: the operations that ran but changed nothing, each with its place in the list, its name and its element. For example a type that the element has already. |
| `tableChecks` | The gap and overlap check of each changed decision table. |
| `testsWithThisChange` | The number of passed and failed cases with the change, and the names of the failed cases. |
| `review` | Since 1.28.0. The review of the change against the test cases as they were before the proposal: `resultsThatChange` (each old test case with the result now and with the change, and the value that the old case expects), `expectedValuesThatChange` (old and new expected values, removed cases), `errors`, and `limitCases`: for each number limit that the change moves in a decision table, cases just below, on and just above the limit, made from a test case, with the result now and with the change. At most 25 of each, with a count of the rest. |
| `wizardWithThisChange` | Only when the change can affect the wizard: mode, ok or not, and the problems. |

With `alternatives`, the answer has the same fields for each alternative.

### Operations

Each operation is an object with `op` and its fields. All FEEL goes in as text. A string value needs its quotes: `"\"High\""`.
A `?` after a field means that the field is optional.

#### Decision tables

In these operations, `decision` is the name of the decision or BKM that has the table.

| `op` | Fields | What it does |
|---|---|---|
| `add_rule` | `decision`, `when`, `then`, `note?`, `source?`, `index?` | Adds a rule. `source` says where the rule comes from (see `set_source`). `when` has one unary test text for each input column (`-` for any), as a list or as a map by input expression. `then` has one FEEL text for each output column. `index` is the position, from 1. Default: at the end. |
| `update_rule` | `decision`, `rule`, `when?`, `then?`, `note?`, `source?` | Changes the cells of one rule. `source` sets where the rule comes from (see `set_source`). |
| `set_cell` | `decision`, `rule`, `column`, `part?`, `text` | Changes one cell and nothing else. `column` is its number from 1 inside its part, or the input expression or the output name. `part` is `input`, `output` or `annotation`. |
| `remove_rule` | `decision`, `rule` | Removes one rule. |
| `duplicate_rule` | `decision`, `rule` | Adds a copy of the rule after it. |
| `move_rule` | `decision`, `rule`, `to` | Moves the rule to a new position, from 1. |
| `set_column` | `decision`, `column`, `part?`, `expression?`, `label?`, `name?`, `typeRef?`, `allowedValues?`, `defaultOutput?` | Changes one column. `expression` and `label` are for an input column. `name` is for an output column or a note column. `defaultOutput` is for an output column. An empty `allowedValues` removes the allowed values. |
| `set_hit_policy` | `decision`, `hitPolicy?`, `aggregation?` | Sets the hit policy: `UNIQUE`, `FIRST`, `PRIORITY`, `ANY`, `COLLECT`, `RULE ORDER` or `OUTPUT ORDER`. With `COLLECT`, `aggregation` (`SUM`, `MIN`, `MAX`, `COUNT`) makes the table give one number; `""` removes it. An aggregation with another hit policy is refused. |
| `set_table` | `element`, `hitPolicy?`, `aggregation?`, `inputs`, `outputs`, `rules` | Replaces the logic of a decision or BKM with a decision table. A rule can have `source` (see `set_source`). `aggregation` is as for `set_hit_policy`. `inputs` is a list of `{expression, label?, typeRef?}`. `outputs` is a list of `{name?, typeRef?}`. `rules` is a list of `{when, then, note?}`. |

#### Expressions

| `op` | Fields | What it does |
|---|---|---|
| `set_expression` | `element`, `text`, `entry?`, `path?` | Replaces the logic with one FEEL expression. With `entry` (the name of an entry of a boxed context, `result` for the last one) or `path` (for example `entry0/body`), it changes only that one expression inside a boxed expression. |

#### Elements

| `op` | Fields | What it does |
|---|---|---|
| `add_element` | `kind`, `name`, `typeRef?`, `description?`, `question?`, `requires?`, `usedBy?`, `expression?`, `parameters?`, `source?`, `address?`, `version?` | Adds an element. `kind` is `decision`, `inputData`, `bkm` or `knowledgeSource`. `requires` is a list of the names that it reads or calls. `usedBy` is a list of the names that use it. `question` is for a decision. `parameters` is a list of `{name, typeRef}` for a BKM. |
| `add_input` | `name`, `typeRef?`, `description?`, `usedBy?` | Adds an input data element. It is the same as `add_element` with the kind `inputData`. |
| `add_requirement` | `element`, `requires` | Adds a requirement: `element` reads or calls `requires`. `requires` can be an element of an imported model. |
| `remove_element` | `element` | Removes an element. |
| `rename_element` | `element`, `name` | Renames an element. The name also changes in FEEL, in the tests and in the wizard sidecar. |
| `set_type` | `element`, `typeRef` | Sets the type of an element. |
| `set_description` | `element`, `description?`, `question?` | Sets the description, and the question of a decision. Give at least one of the two: without them the operation is an error. An empty text (`""`) removes the description or the question. |
| `set_source` | `element`, `rule?`, `source` or `sources` | Sets where a rule (with `rule`, from 1) or a decision or BKM (with no `rule`) comes from. A source is a text (the clause, for example `"Art. 16(b)"`) or an object `{clause, document?, href?, quote?}`: `document` is the name of a knowledge source of the model, `href` is a web address that opens the clause, `quote` is the words of the text. `sources` is a list of them, and an empty list removes the sources. The workbench writes the clause as text, as before: at the start of the note of the rule (`Art. 16(b): ...`), or as a line `Source: ...` in the description. It keeps the document, the address and the quote as data in the model file. A clause has no colon and at most 60 characters. |
| `set_boxed` | `element`, `kind`, `path?`, `variable?`, `if?`, `then?`, `else?`, `in?`, `match?`, `return?`, `satisfies?` | Makes a boxed conditional, filter or loop the logic of the element, or the part at `path` of its boxed logic. `kind` is `conditional` (boxes `if`, `then`, `else`), `filter` (`in`, `match`), `for` (`in`, `return`), `some` or `every` (`in`, `satisfies`). Each box takes FEEL text. `variable` is the name of one item in a loop (default `item`). In `match` of a filter, `item` is one item, and a field of an item is a name with nothing in front. A box that the operation does not name stays as it is when the place has an expression of that kind already. To change one box later, use `set_expression` with `path`: `if`, `then`, `else`, `in`, `match`, `return` or `satisfies`. Since version 1.1. |
| `set_document` | `element`, `address?`, `version?` | For a knowledge source: the web address of the document (`http://` or `https://`) and which version of it the model follows, for example `consolidated text of 25 July 2023`. An empty text (`""`) removes it. |

#### Notes on the diagram

A note (a DMN text annotation) explains something to the reader, right on the diagram: where a rule comes from, or
what is special about it. A note changes no result.

| `op` | Fields | What it does |
|---|---|---|
| `add_annotation` | `text`, `attachTo?`, `position?` | Adds a note. `attachTo` is a list of element names: the note gets a line to each one, and it goes next to the first one. `position` is `right` (the default), `left`, `above` or `below` of that element, or `{x, y}` on the diagram. Without `attachTo` the note goes to the right of the diagram. The note is as high as its text needs. |
| `update_annotation` | `annotation`, `text` | Changes the text of a note. `annotation` is the id of the note, or its text (the whole text, or the start of it when only one note starts so). |
| `remove_annotation` | `annotation` | Removes a note and its lines. |

`get_model_summary` lists each note in `elements` with `kind: "textAnnotation"`, its `id`, its `text` and
`attachedTo` (the names of the elements). `get_element` gives the `notes` of an element (`id` and `text`),
and it takes the id of a note too. A note cannot be attached to an element of an imported model.

#### Data types

| `op` | Fields | What it does |
|---|---|---|
| `add_type` | `name`, `typeRef?`, `allowedValues?`, `isCollection?`, `fields?` | Adds a data type. `typeRef` is the base type, for example `number` or `string`. `allowedValues` is unary tests text, for example `"Low", "High"` or `>= 18`. `fields` is a list of `{name, typeRef, allowedValues?}`. |
| `update_type` | `name`, `typeRef?`, `allowedValues?`, `isCollection?`, `fields?`, `removeFields?`, `renameFields?` | Changes a data type. An entry of `fields` adds a field, or changes the field with that name. `removeFields` is a list of field names. An entry of `renameFields` is `{from, to, allowUnsure?}`: the new name also goes to the FEEL text, the test cases and the wizard sidecar that use the field. When a use cannot be changed for sure, the rename is refused and the answer names the elements. With `allowUnsure: true` the rename is done, and the same proposal must then correct those elements. An empty `allowedValues` removes the allowed values. |
| `remove_type` | `name` | Removes a data type. |

#### Test cases

| `op` | Fields | What it does |
|---|---|---|
| `add_test_case` | `name`, `inputs`, `expect`, `description?` | Adds a test case. |
| `update_test_case` | `name`, `inputs?`, `expect?`, `description?`, `newName?` | Changes a test case. |
| `remove_test_case` | `name` | Removes a test case. |

The format of a test case is in [tests-file.md](tests-file.md).

#### Wizard sidecar

| `op` | Fields | What it does |
|---|---|---|
| `set_sidecar` | `path`, `value` | Sets one value of the sidecar. `path` is a list of keys and list positions (`["steps", 0, "title"]`) or text (`steps[0].title`). The maps and lists on the way are made when they are missing. Comments in the file stay. |
| `remove_sidecar` | `path` | Removes a key or a list entry of the sidecar. |

The operations need a sidecar that is valid YAML. For a first sidecar or a large change, use the field `sidecar` of `propose_change` (a long text in parts, with `sidecarPart`).
The sidecar format is in [wizard-sidecar.md](wizard-sidecar.md).

#### Imports

| `op` | Fields | What it does |
|---|---|---|
| `add_import` | `file`, `name?` | Imports another model. `file` is the path of a `.dmn` file from the workspace root. The default name comes from the name of that model. The elements of the import can be used in the same proposal, with their qualified names. |
| `rename_import` | `import`, `name` | Renames an import. The qualified names also change in FEEL, in types and in the tests. |
| `remove_import` | `import`, `removeUses?` | Removes an import. It is refused while its elements are used, unless `removeUses` is `true`. |

## How a proposal is shown and accepted

1. The page makes a copy of the model, the tests and the sidecar text, and applies the change to the copy. The live model does not change.
2. The page checks the copy and runs all test cases on it.
3. The page shows a bar at the top of the canvas: "Copilot proposes: *title*", the description, the number of changes, and the test results with the change next to the results now. The bar also shows the number of errors in the proposed model.
4. The user can open the list of changes. A change of an element selects that element. A change of the sidecar opens the Wizard view, which shows the sidecar change as a diff.
5. The page selects the first element that the proposal changes. A proposal that changes only the sidecar opens the Wizard view.
6. When the proposal has alternatives, the bar shows them as choices. The user looks at each one. The one that is shown is the one that Accept takes.
7. **Accept** makes the copy the model, as one undo step. Undo takes the change out again.
8. **Reject** drops the proposal. With alternatives, the button is "Reject all".

Other rules:

- Only one proposal waits at a time. A new proposal replaces a proposal that still waits.
- A proposal belongs to the state of the model at the time it was made. If the user changes the model after that, Accept does not apply the proposal. The user's changes are kept, the proposal counts as rejected, and the page asks the user to request the change again.
- While a proposal waits, the "Build HTML file" button of the Wizard view is off.
- The page keeps the last proposals that the user accepted or rejected. `get_proposal_status` returns them.
- A proposal that waits is kept when the workbench closes (in the store of the page, as the input that the assistant sent). When the model opens again and its three files are the same, the proposal is made again with the same id. If the files changed, it is dropped and the user is told. It is not kept when the model had unsaved changes or when the input is larger than about 150 KB.
- The bar shows which request of the canvas the proposal answers, when the page knows it: the request with the same `requestRef`, else the request that Copilot works on now.

## Requests from the workbench to Copilot

The page sends a request with `POST api/ask`. The extension passes the text to the agent with `session.sendAndWait` of the Copilot SDK.
The request shows in the chat as a user message. The agent can then call the agent actions.

A request text has these parts, in this order:

1. The request.
2. The text that the user typed, when the request needs one.
3. What the request is about: the rule, the cell, the gap, the test case, and so on.
4. The context from the canvas: the model file, the selected element as text, the check of its table, the selected test case with its results, the test counts and the problems.
5. How to answer, with the `requestRef` to pass back.
6. How to work: read with the agent actions, and change only with `propose_change` or `propose_test_cases`.

The answer comes back to the page as an event. The Copilot panel of the page shows it.
The status of a request is one of these:

| Status | Meaning |
|---|---|
| `waiting` | The agent works. |
| `answered` | The agent answered. The panel shows the text. |
| `chat` | The answer is in the chat. This is the status after 10 minutes with no answer, or when the agent gave no text. |
| `error` | The request failed. |
| `offline` | The page is not connected to Copilot (the dev server). |

The page keeps the last 10 requests.

### Kinds of answer

Each ready-made request says what kind of answer it expects:

| Kind | Meaning |
|---|---|
| Explanation | Copilot answers with text. Nothing changes. |
| Proposal | One change comes back as a proposal. |
| Choices | Copilot can give two or three ways in one proposal with `alternatives`. The user chooses one. |
| Either | Copilot explains, and proposes a change only when something is wrong. |

### Where the requests show

The requests show in the context menus of the workbench and behind the Copilot buttons. A menu shows the first requests of a place, and the others are under "More".
The "Go to" palette lists the requests for the current selection.
A request that needs a text from the user opens a box first. The user can also open that box to read the full text before it is sent.

The setting "show Copilot actions in menus" hides the requests in the menus. The browser keeps the setting. The "Ask Copilot" button of the top bar always stays.

### Ready-made requests by place

There are 46 ready-made requests. A request shows only when its condition is true.
"Text" means that the user types a text before the request is sent.

#### A node on the Map, and the header of Focus

| Request | Answer | Shows when |
|---|---|---|
| Explain this decision / function / decision service | Explanation | The element is a decision or BKM with logic, or a decision service. Also for an imported element. |
| Why this result? | Explanation | The element is a decision, and the selected test case has a result for it. Also for an imported element. |
| Write the logic from a description (text: "What must it decide?") | Proposal | The element is a decision or a BKM. |
| Add test cases for the limits | Proposal | The element is a decision or BKM with logic. |
| Find gaps and overlaps | Proposal | The element has a decision table. |
| Simplify the table | Proposal | The table has more than one rule. |
| Split into smaller decisions | Choices | The element is a decision with logic. |
| Convert to a FEEL expression / Convert to a decision table | Proposal | The logic is a decision table or a FEEL expression. |
| Write the description | Proposal | The element is not a note and not a knowledge source. |
| Suggest a data type and allowed values | Proposal | The element is input data. |
| Write examples | Proposal | The element is a BKM with logic. |
| Summarise the policy text into candidate decisions (text: optional policy text) | Proposal | The element is a knowledge source or a note. |

An imported element is read only. Only the two explanation requests show for it.

#### Several selected nodes

| Request | Answer |
|---|---|
| Explain how they work together | Explanation |
| Tidy the names | Proposal |

#### The canvas of the Map

| Request | Answer | Shows when |
|---|---|---|
| Build a model from a policy text (text: the policy text) | Proposal | Always. |
| Check the whole model | Either | The model has elements. |

#### The "next node" menu

The user drags a line out of a node to make the next one.

| Request | Answer |
|---|---|
| Let Copilot suggest the next decision | Choices |

#### A line on the Map

| Request | Answer |
|---|---|
| Why is this requirement needed? | Explanation |

#### A rule of a decision table

| Request | Answer |
|---|---|
| Explain this rule | Explanation |
| Add a rule like this for… (text: "For which case?") | Proposal |
| Find a rule that conflicts | Either |

#### A cell of a decision table

| Request | Answer | Shows when |
|---|---|---|
| Fix this cell | Proposal | The cell has an error. |
| Turn a description into FEEL (text: "Say it in your own words") | Proposal | Always. |

#### A column of a decision table

| Request | Answer | Shows when |
|---|---|---|
| Suggest allowed values | Proposal | The column is not a note column. |
| Rename columns for clarity | Proposal | Always. |

#### A whole decision table

| Request | Answer | Shows when |
|---|---|---|
| Add test cases for the limits | Proposal | Always. |
| Find gaps and overlaps | Proposal | Always. |
| Simplify the table | Proposal | The table has more than one rule. |
| Rename columns for clarity | Proposal | Always. |
| Reorder for readability | Proposal | The table has more than two rules. |
| Check the hit policy fits | Either | Always. |

#### A gap or an overlap of the table check

| Request | Place | Answer |
|---|---|---|
| Propose rules for this gap | A gap | Proposal |
| Resolve this overlap | An overlap | Choices |

#### A FEEL expression

| Request | Answer | Shows when |
|---|---|---|
| Fix this error | Proposal | The expression has an error. |
| Explain this expression / Explain the selected part | Explanation | The expression is not empty. |
| Rewrite more simply | Proposal | The expression is not empty. |
| Turn a description into FEEL (text: "Say it in your own words") | Proposal | Always. |

#### A test case in the test rail

| Request | Answer | Shows when |
|---|---|---|
| Why did it fail? | Explanation | The case fails. |
| Why this result? | Explanation | The case does not fail. |
| Fix the model so this case passes | Proposal | The case fails. |
| Fix the expectation instead | Proposal | The case fails. |
| Add cases near this one | Proposal | Always. |

#### The test rail

| Request | Place | Answer | Shows when |
|---|---|---|---|
| Add edge cases for this decision | The column of one decision | Proposal | The decision has logic. |
| Find missing cases | The whole rail | Proposal | The model has a decision. |
| Write a test plan | The whole rail | Explanation | The model has a decision. |

#### Data types

| Request | Place | Answer |
|---|---|---|
| Suggest types from the inputs and tests | All data types | Proposal |
| Add allowed values | All data types, or one data type | Proposal |

#### The Wizard view

| Request | Place | Answer | Shows when |
|---|---|---|---|
| Fix this in the sidecar | A problem of the wizard | Proposal | Always. |
| Explain this problem | A problem of the wizard | Explanation | Always. |
| Improve this wording | One part of the wizard | Choices | Always. |
| Improve the wording of the whole wizard | The wizard | Proposal | The model has a sidecar. |
| Write a first sidecar / Write the sidecar again (text: optional policy text) | The wizard | Proposal | Always. |

### The Ask Copilot box

The "Ask Copilot" button of the top bar opens a box. The shortcut is Ctrl+I.
In the box the user types a request, or starts from one of these requests. The user can change the text before it is sent.
The list comes from `presetsFor` in `packages/workbench/src/ask.ts`.

| Request | Shows when |
|---|---|
| Explain this validation problem | The Wizard view is open, and the wizard has a problem. |
| Write a first sidecar from the model and a policy text | The Wizard view is open. |
| Improve the wording | The Wizard view is open, and the model has a sidecar. |
| Fix this problem | The selected element or the model has an error. |
| Why did this case fail? | The selected test case fails. |
| Explain this decision / function | The selected element is a decision or BKM with logic. |
| Find gaps and overlaps | The selected element has a decision table. |
| Write test cases for the limits | The selected element is a decision or BKM with logic. |
| Why this result? | The selected element is a decision, and the selected test case has a result for it. |
| Check the whole model | A model is open. |
| Build a model from a policy text | Always. |

## Dev mode

In dev mode there is no Copilot session. The requests of the page go nowhere, and their status is `offline`.
You can run an agent action with `POST dev/action/<name>`, and answer a request with `POST dev/answer`. See [architecture.md](architecture.md#dev-mode).
