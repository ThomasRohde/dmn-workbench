---
name: dmn-modeling
description: Use when you design, build, extend or review a DMN decision model in DMN Workbench, for example from a policy text or a set of business rules. It says how to split a decision into decisions, inputs, BKMs and data types, how to choose a hit policy, how to write a decision table with no gaps or overlaps, and in which order to propose the parts.
---

# Build a DMN model

A DMN model answers a business question from input values. It has two levels: the **map** (which
decision needs what) and the **logic** of each element (a decision table or a FEEL expression).
Build the map first, then the logic, then the test cases.

## The elements

| Element | What it is | When to use it |
|---|---|---|
| Decision | A question with an answer, made from its inputs. | Each step of the reasoning that has a name in the business. |
| Input data | A value that comes from outside. | Each fact that the user must give. |
| BKM (business knowledge model) | A function with parameters. | Logic that more than one decision uses, or a calculation with a name (`Monthly instalment`). |
| Knowledge source | The policy, law or person behind a decision. | To show where a rule comes from. It has no logic. Link it with `add_requirement`: `element` is the decision, `requires` is the knowledge source. |
| Data type | The form of a value: a base type, allowed values, or a structure with fields. | For each input, and for each decision with a small set of answers. |

A line from A to B means "B needs A". A decision can read only the elements that it requires.

## Order of work

1. **Read first.** `get_model_summary`, then `get_element` or `get_neighbourhood` for the part that
   you change. For a model from a policy, a law or a standard, follow the skill `policy-to-dmn`: it
   starts with a list of the clauses of the text.
2. **Name the top decision** as the business names it: `Pre-approval`, `Discount rate`. Give it a
   `question` and a type.
3. **Split it.** When the answer needs a step that has a name of its own (`Credit risk category`,
   `Affordability`), make that a decision. A decision table with more than about five input columns
   is a sign that a step is missing.
4. **Define the data types before the tables.** One structure for each business object
   (`tApplicant` with `age`, `monthly income`), and a type with allowed values for each answer that
   has a fixed set (`tRisk`: `"Low", "Medium", "High"`).
5. **Write the logic** of each decision, from the inputs up to the top decision.
6. **Look at one normal case.** After each proposal of logic, run `evaluate_case` with usual input
   values and read `problems`. A wrong type or an unknown name gives an empty value there. It does
   not show in the answer of `propose_change`.
7. **Add test cases** (see the skill `dmn-tests`): one for each rule, and cases at the limits.
8. **Check**: `validate_model`, and `analyze_table` for each table. Correct what they find.

Put one clear step in one proposal: for example the map and the types, then the logic of one
decision with its test cases. A small proposal is easy for the user to read and to accept. Only one
proposal waits at a time, so wait for the user between proposals (`get_proposal_status`).

## Names

- Use the words of the business, with spaces: `Credit risk category`, not `creditRiskCat`.
- A name must be unique in the model.
- To rename, use `rename_element`. It also changes the name in FEEL, in the tests and in the sidecar.
- Type names start with `t` in the samples: `tApplicant`. Field names are lower case: `monthly income`.

## Decision table or FEEL expression

- **Decision table**: the answer depends on cases of the inputs (bands, categories, combinations).
- **FEEL expression**: the answer is a calculation or one condition:
  `if Affordability and Credit risk category != "High" then "Approved" else "Referred"`.
- **BKM**: a calculation with parameters that a decision calls: `Monthly instalment(amount, rate, months)`.

## A decision table

A table has input columns (each with an expression, for example `Applicant.credit score`), output
columns, and rules. A rule has one unary test for each input column and one value for each output
column. See the skill `feel` for the cells.

With `set_table`:

```json
{ "op": "set_table", "element": "Credit risk category", "hitPolicy": "UNIQUE",
  "inputs": [ { "expression": "Applicant.credit score", "typeRef": "number" } ],
  "outputs": [ { "name": "Credit risk category", "typeRef": "tRisk" } ],
  "rules": [
    { "when": [">= 720"], "then": ["\"Low\""] },
    { "when": ["[620..720)"], "then": ["\"Medium\""] },
    { "when": ["< 620"], "then": ["\"High\""], "note": "Policy 4.2" }
  ] }
```

Rules for a good table:

1. **No gaps.** Each possible value of the inputs matches a rule. Look at each limit: `>= 720`,
   `[620..720)` and `< 620` cover all numbers. `> 720` and `< 720` leave 720 out. When the policy
   text is silent about a case, do not invent a rule to close the gap: see the skill
   `policy-to-dmn`, step 5.
2. **No overlaps**, unless the hit policy allows them.
3. **One column for each fact.** Do not put two facts in one expression.
4. **`-` for "any"**. Do not leave a cell empty.
5. **Rows from the most specific to the most general**, or by the order of the bands. It reads better.
6. **A type on each column.** The gap and overlap check needs it. A column with allowed values is
   checked against those values.
7. **A note with the source** on each rule that comes from a text: the reference first
   (`Art. 16(a)`). A rule of your own starts with `Assumption:`.

Always run `analyze_table` on a table that you wrote or changed. The answer of `propose_change`
gives the same check for the proposed model.

## Hit policy

| Hit policy | Meaning | Use it when |
|---|---|---|
| `UNIQUE` | Exactly one rule matches. An overlap is an error. | The default. Use it for most tables. |
| `FIRST` | The first rule that matches gives the result. | Rules have a priority by order, with a last "else" rule. |
| `ANY` | More than one rule can match, but all give the same result. | Rarely. |
| `PRIORITY` | The matching rule with the highest output priority wins. The order is the order of the allowed values of the output. | "The worst category wins." |
| `COLLECT` | All matching rules give a list. With `SUM`, `MIN`, `MAX` or `COUNT`, one number. | Points, fees, lists of reasons. |
| `RULE ORDER` | A list of the outputs of all matching rules, in rule order. | Lists where the order matters. |
| `OUTPUT ORDER` | A list in the priority order of the output values. | Rarely. |

Prefer `UNIQUE`. It is the only policy where the table check proves that each case has exactly one
answer. Do not change `UNIQUE` to `FIRST` to hide an overlap: correct the rules, or ask the user.

## Hit policy patterns

The words of a policy tell you the hit policy.

| The text says | Model it as | Then |
|---|---|---|
| "exactly one category", bands of a value | `UNIQUE` | Nothing more. |
| "the first that applies", an order of priority | `FIRST`, with a last rule for "else" | Say in the note of each rule why it is before the next one. |
| "each exemption (reason, fee) that applies" | `COLLECT`, one rule for each item | The result is a list. No match gives an empty list `[]`, and that is a correct answer ("no exemption"). The top decision reads it: `count(Exemptions that apply) = 0`. |
| "the highest (worst) category applies" | `COLLECT` with numbers as output and `"aggregation": "MAX"` | The result is one number. Give the table a first rule with `-` in each column and the lowest level, so that there is always a result. The type of the decision is `number`. |
| "points", "fees" or "surcharges" that add up | `COLLECT` with `"aggregation": "SUM"` | The result is one number. No match gives no value: add a first rule with `-` and `0` when the total must be 0 then. |
| "how many of the conditions apply" | `COLLECT` with `"aggregation": "COUNT"` | The result is the number of rules that match. |
| "one of the following combinations" (alternatives in a matrix) | `COLLECT` with one output column for each limit; each rule is one allowed combination | The result is a list of structures. Test it with `some l in Allowed limits satisfies Front ratio <= l.front and Back ratio <= l.back`. |

For a `COLLECT` table, `analyze_table` can report gaps: input values with no rule. Read each one. When
an empty list is right for those values, it is not a fault: say so to the user and do not add a rule
only to remove the message.

A `COLLECT` table with no aggregation gives a list. The type of its decision must then be a list.
`validate_model` and the answer of `propose_change` warn when the table and the type do not fit.

A table that is the logic of a BKM works the same way. Call it as a function:
`max(Level for impacts(Authentication failure impacts))`.

## Imports

A model can use the decisions, inputs, BKMs and types of another model of the workspace.
`list_imports` shows the imports and the models that can be imported. `add_import` adds one; its
elements then have a qualified name (`rates.Base rate`) and are read only. Use an import for shared
tables such as rates. Do not copy them.

## Review a model

When the user asks for a review, use `validate_model`, then for each table `analyze_table`, then
`get_test_cases`. Report, in this order: errors, gaps and overlaps, decisions with no test case,
elements with no type, inputs that no decision reads, and names that are not clear. Propose a
correction only for what the user wants corrected.
