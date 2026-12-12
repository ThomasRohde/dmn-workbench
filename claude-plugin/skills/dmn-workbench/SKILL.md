---
name: dmn-workbench
description: Use when a task is about a DMN decision model (.dmn file), a decision table, a FEEL expression, DMN test cases or a DMN wizard, and the tools of DMN Workbench are available. It says how to read the open model with the tools, and how to change the model with a proposal that the user accepts.
---

# Drive DMN Workbench

DMN Workbench is a program on the computer of the user. The user sees the model there: a map of the
decisions, an editor for the selected element, and the test cases. You work through the tools of
DMN Workbench (this text calls them actions). You do not edit the files of a model on disk while
DMN Workbench has that model open.

## The files of a model

A model is up to four files with the same name, next to each other:

| File | Content |
|---|---|
| `name.dmn` | The model (DMN 1.6 XML). |
| `name.tests.yaml` | The test cases. See the skill `dmn-tests`. |
| `name.wizard.yaml` | The wizard sidecar. See the skill `wizard-sidecar`. |
| `name.wizard.html` | The built wizard. Never edit it: `build_wizard` makes it. |

## Rules

1. **The user opens the folder.** The user starts DMN Workbench and opens a folder there. You see
   its models with `list_models`, and you open one with `open_file`.
2. **Start with `get_model_summary`.** It gives the open file, each element, the problems, the test
   results and the proposal that waits.
3. **Read with the actions, not from disk.** The workbench can have changes that are not saved. The
   actions give the model as the user sees it.
4. **Change only with `propose_change` or `propose_test_cases`.** You cannot change the model
   directly. You make a proposal, and the user accepts or rejects it in DMN Workbench.
5. **One proposal waits at a time.** A new proposal replaces a proposal that still waits. Put all
   parts of one change in one proposal. Do not send a second proposal before the user answered the
   first one, unless you want to replace it.
6. **Check your proposal.** The answer of `propose_change` has the problems of the proposed model,
   the gap and overlap check of each changed table, the test results with the change, and a `review`.
   The review compares with the test cases as they were: the results that change, the expected values
   that you changed or removed, and the errors. When you move a number limit in a table, `limitCases`
   has the cases just below, on and just above the limit. Check each one against the policy. A pass
   count alone can hide a limit that is one step off. When they show a fault, send a corrected proposal.
7. **Tell the user what waits.** After a proposal, say in one or two sentences what it changes, and
   that the user must accept it in DMN Workbench. Use `get_proposal_status` to see what the user did.

## The actions

Element names are the names in the workbench, for example `Credit risk category`. An element of an
imported model has a qualified name, for example `rates.Base rate`. Rule numbers and column numbers
start at 1.

### Read

| Action | Use it to |
|---|---|
| `get_model_summary` | Start. See all elements, problems and test results. |
| `get_selection` | See what the user selected. Use it when the user says "this decision" or "this case". In the Wizard view, `wizard` has the parts that the user picked in the preview, with their sidecar paths and lines, and the key at the cursor of the sidecar text: use it when the user says "this text" or "this question". |
| `get_element` | Read one element in full: its type, its connections, its table or FEEL. |
| `get_neighbourhood` | Read an element with the elements around it (`depth` 1 to 3). |
| `get_rule` | Read one rule of a decision table, with its problems and the test cases that match it. |
| `get_data_types` | Read the data types and the values that the tests and the tables use. |
| `get_model_xml` | Read the DMN XML, the tests YAML and the sidecar text as they are now. |
| `list_imports` | Read the imports, and the other models that can be imported. |
| `list_models` | List the `.dmn` files of the workspace. |
| `get_wizard_sidecar` | Read the sidecar, its problems, and the names that a sidecar can refer to. With `path` or `lines`, it gives only one key or some lines, with their numbers. A sidecar of more than 25,000 characters comes as a map of its keys with their lines. |

### Check and test

| Action | Use it to |
|---|---|
| `validate_model` | Check the whole model: problems, gaps and overlaps, unused inputs. |
| `analyze_table` | Check one decision table for gaps and overlaps, with example values. |
| `validate_wizard` | Check the sidecar. With `sidecar`, it checks a text that you give, before you propose it. A long text goes in parts with `sidecarPart`. |
| `get_test_cases` | Read the test cases with their results. |
| `get_coverage` | Read the coverage in one answer: the test cases that reach each rule, the source of each rule and element, and the lists of what has no test, no source or is an assumption. |
| `run_tests` | Run all test cases. |
| `evaluate_case` | Evaluate the model for one set of input values, with the reason for each result. It changes nothing. Use it to try values before you write a test case. |
| `evaluate_cases` | Evaluate many rows of input values in one call and compare each with its expected results. Each row has an `id`. The answer has the counts and the rows that do not match. It changes nothing and does not touch the saved test cases. Use it to check a model against a data set. |

### Change and build

| Action | Use it to |
|---|---|
| `propose_change` | Propose a change of the model, the tests or the sidecar. |
| `propose_test_cases` | Propose new test cases. The answer says if each case would pass. |
| `get_proposal_status` | See the proposal that waits, and what the user accepted or rejected. Just after a new proposal it can still show the one before for a moment. The answer of `propose_change` has the id of the new one. It also has the answers of the user to the limit questions of the review: where `agrees` is false, the user expects another result. |
| `open_file` | Open another `.dmn` file. Give `path`, from the workspace root. It is refused when the open model has unsaved changes. Wait for its answer before the next action: do not send it together with other actions. |
| `create_model` | Make a new, empty model in a new `.dmn` file (`path`, `name`) and open it. A file that exists is never replaced. With unsaved changes or a waiting proposal the file is made but not opened: read `opened` and `note` in the answer. |
| `select` | Select an element or a test case, so that the user sees it. With `sidecarPath`, show a key of the wizard sidecar: the Wizard view marks its lines and its part in the preview. It never changes the answers of the user. |
| `build_wizard` | Build `name.wizard.html`. It is refused when the workbench has unsaved changes. The answer has `previewUrl`. With `scripts: "external"` the scripts are two `.js` files next to it, for a page that forbids inline scripts. |
| `preview_wizard` | Open the preview of the built wizard in the browser of the user: the wizard in a stand-in host page, with the message that it sends on Submit. Only when the user wants to see or try the wizard. |

## propose_change

Give a `title` (a few words) and a `description` (one or two sentences for the user). Then give one
or more of these parts:

- `operations`: a list of small operations. Use this for most changes. Use only the fields of the
  table below: an operation with another field is refused, and the proposal with it.
- `dmn`: the full new DMN XML. Use it only for a large change. Elements that stay must keep their ids.
- `tests`: the full new text of the tests file.
- `sidecar`: the full new text of the wizard sidecar.
- `alternatives`: 2 to 4 different ways to do the same thing, each with its own `title` and parts.
  Use it when the user must choose. Each alternative starts from the model as it is now.

All FEEL goes in as text. A text value needs its quotes inside the text: `"\"High\""`.

The most used operations:

| `op` | Fields |
|---|---|
| `add_element` | `kind` (`decision`, `inputData`, `bkm`, `knowledgeSource`), `name`, `typeRef?`, `requires?`, `usedBy?`, `expression?`, `parameters?` |
| `add_requirement` | `element`, `requires` |
| `rename_element` | `element`, `name` (the name also changes in FEEL, tests and sidecar) |
| `remove_element` | `element` |
| `add_annotation` | `text`, `attachTo?` (names of elements), `position?` (`right`, `left`, `above`, `below` or `{x, y}`) |
| `update_annotation` | `annotation` (the id of the note, or its text), `text` |
| `remove_annotation` | `annotation` |
| `set_type` | `element`, `typeRef` |
| `set_description` | `element`, `description?`, `question?` (at least one of the two; `""` removes it) |
| `set_source` | `element`, `rule?`, `source` or `sources`: a clause as text, or `{clause, document?, href?, quote?}`; an empty list removes the sources |
| `set_document` | `element` (a knowledge source), `address?`, `version?` |
| `set_expression` | `element`, `text` |
| `set_boxed` | `element`, `kind` (`conditional`, `filter`, `for`, `some`, `every`), then the FEEL text of each box: `if`, `then`, `else`; or `in`, `match`; or `variable`, `in`, `return`; or `variable`, `in`, `satisfies` |
| `set_table` | `element`, `hitPolicy?`, `aggregation?`, `inputs` (`{expression, label?, typeRef?}`), `outputs` (`{name?, typeRef?}`), `rules` (`{when, then, note?, source?}`) |
| `add_rule` | `decision`, `when`, `then`, `note?`, `source?`, `index?` |
| `update_rule` | `decision`, `rule`, `when?`, `then?`, `note?` |
| `set_cell` | `decision`, `rule`, `column`, `part?` (`input`, `output`, `annotation`), `text` |
| `remove_rule` | `decision`, `rule` |
| `set_hit_policy` | `decision`, `hitPolicy?`, `aggregation?` (`SUM`, `MIN`, `MAX`, `COUNT`: only with `COLLECT`, `""` removes it) |
| `add_type` | `name`, `typeRef?`, `allowedValues?`, `isCollection?`, `fields?` |
| `add_test_case` | `name`, `inputs`, `expect`, `description?` |
| `set_sidecar` | `path`, `value` |
| `add_import` | `file`, `name?` |

A note on the diagram (a DMN text annotation) explains something to the reader, for example where a rule
comes from. It changes no result. `add_annotation` puts the note next to the first element of `attachTo`
and draws a line to each element. `get_model_summary` lists the notes with `kind: textAnnotation` and
`attachedTo`, and `get_element` gives the `notes` of an element.

Example: change one cell, add a note and add a test case in one proposal. The model is the sample
`loan-pre-approval.dmn`. Its table `Credit risk category` has two input columns and one output column.

```json
{
  "title": "Low risk starts at a score of 740",
  "description": "Rule 1 now needs a credit score of 740 or more. A new test case checks a score of 745.",
  "operations": [
    { "op": "set_cell", "decision": "Credit risk category", "rule": 1, "part": "input", "column": 1, "text": ">= 740" },
    { "op": "set_cell", "decision": "Credit risk category", "rule": 1, "part": "annotation", "column": 1, "text": "Raised from 720" },
    { "op": "add_test_case", "name": "Score of 745",
      "inputs": { "Applicant": { "age": 40, "monthly income": 6000, "credit score": 745, "employment": "Employed" },
                  "Loan request": { "amount": 100000, "rate": 0.04, "months": 120 } },
      "expect": { "Credit risk category": "Low" } }
  ]
}
```

The answer of this proposal reports a gap in the table (scores from 720 to 740 have no rule now).
That is the check of rule 6 at work: correct the proposal before the user accepts it.

For `add_rule` and `update_rule`: the number of entries in `when` must be the number of input
columns, and the number in `then` must be the number of output columns. Read the table with
`get_element` first.

## Ready-made requests

The server has ready-made requests (MCP prompts), for example "Explain a decision" and
"Find gaps and overlaps". The user picks one in your program. Answer as the request says.

The files of the open model are also resources: `dmn-workbench://open/model.dmn`,
`dmn-workbench://open/tests.yaml` and `dmn-workbench://open/wizard.yaml`. They are the same texts
that `get_model_xml` gives.

## When an action fails

| Message | What to do |
|---|---|
| The connection is refused | DMN Workbench does not run, or it was started again and has a new address. Ask the user to start it and to connect your program again. |
| The page has not loaded | Ask the user to bring the window of DMN Workbench to the front. |
| No model is open | Use `list_models`, then `open_file`. |
| The user wants a new model | Use `create_model` with a path and a name. Then build it with `propose_change`. |
| The open model has unsaved changes | Ask the user to save or to undo. Do not work around it. |

## Other skills

Read a skill with the tool `read_skill` before you do that kind of work.

- `policy-to-dmn`: from a policy text to a model with a source on each rule.
- `dmn-modeling`: how to build a good model.
- `feel`: the FEEL language in this workbench.
- `dmn-tests`: test cases.
- `wizard-sidecar`: the wizard and its sidecar file.
- `executive-description`: describe the open model for executives, in plain British English.
