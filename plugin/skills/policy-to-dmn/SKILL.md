---
name: policy-to-dmn
description: Use when the user gives a policy, a law, a standard or a set of written rules and wants a DMN model from it, or wants to check a model against such a text. It says how to read the full text, how to keep the link from each rule to its clause, what to do when the text is silent, how to test each clause, and how to report what the model covers.
---

# From a policy text to a DMN model

A policy model is good when a person can answer three questions for each rule: where in the text
does it come from, which test case proves it, and what did the text not say. This skill gives the
procedure. The skill `dmn-modeling` says how to build the model, `dmn-tests` how to test it.

## The seven steps

1. **Make the clause list.** Read the full text before you model anything.
2. **Say the scope.** Tell the user which clauses go into the model and which do not.
3. **Build the model** with the skill `dmn-modeling`: map and types, then logic.
4. **Give each rule its source.**
5. **Mark each assumption and ask each open question.** Never fill a hole in the text in silence.
6. **Write one test case for each clause**, and cases at each limit.
7. **Report the coverage.**

**Steps 1 and 2 come first, and the user must see them.** Your first answer is the clause list
and the scope, written out in the chat. Do not build anything before that answer: no file, no
`create_model`, no `propose_change`. "The clause list is set" is not enough: a list that the user
cannot read is a list that you did not make. Then wait for the user (see "The scope").

## 1. The clause list

Go through the text from start to end. Make one line for each point that can stand alone: a
paragraph, a lettered point, a table row, a step of a procedure, a footnote with a condition.
Use the reference of the text itself (`Art. 19(4), second subparagraph`, `Section 6.2, Step 2`,
`Matrix row 3`). When the text has no numbers, number the paragraphs yourself and say so.

Give each line one kind:

| Kind | What it is | In the model? |
|---|---|---|
| Rule | A condition with a result: a limit, a category, a permission, an exception. | Yes. |
| Definition | What a word means, or how a value is calculated. | Yes: a data type, an input description, a BKM or a decision. |
| Duty | Something a person or a process must do (keep a record, monitor, report). | No. Name it in the scope. |
| Not relevant | Dates of entry into force, powers of an authority, recitals. | No. |

Look for these words. They change other clauses, and they are the usual place of a fault:

- "by way of derogation from", "notwithstanding", "except", "unless": an exception.
- "regardless of any exemption or threshold", "in all cases": a rule that wins over the others.
- "in addition to": a second rule for the same case, not a replacement.
- "at least": a minimum. A stricter rule can still apply.
- "subject to", "provided that": a condition for all that follows.
- "or" and "and" in a list of points: read the last word before the last point.
- "single or linked", "cumulative", "since the last": a total over more than one event.

A picture, a table as an image, or an annex that you cannot read is a clause that you did not read.
Put it in the list as "not read" and ask the user for its content. Do not write it from memory.

## 2. The scope

Show the user the clause list as a table, in the chat, with each clause on its own line:
reference, kind, a few words, in the model or not.
Then say in two or three sentences what the model will decide and what it will not.

Then stop and ask: "Is this list right, and is this the scope you want?" Wait for the answer
before you build. Go on without an answer only when you cannot ask: the user said not to ask, or
the session has no user to answer. Then say in one line that you go on with the list as it is,
and keep the full list in your final answer.

## 3. Build the model

Follow the skill `dmn-modeling`. Three additions for a policy text:

- **One knowledge source for each document.** Add it with `add_element` (`kind: knowledgeSource`),
  with the full name of the document, its `address` (of the official text, when you have it) and
  its `version` (`consolidated text of 25 July 2023`). Link it to each decision that takes rules
  from it: `add_requirement` with `element` the decision and `requires` the knowledge source.
- **A decision for each step that has a name in the text.** "Compensating factor", "low-value
  exemption", "minimum decision credit score": each one is a decision, not a part of a long
  expression. Then each one has its own description, its own source and its own test results.
- **A Rule clause is a decision table**, not a long expression (see `dmn-modeling`).
- **Choose the hit policy from the words of the text.** See "Hit policy patterns" in `dmn-modeling`:
  "each exemption that applies" is a list (COLLECT), "the highest category applies" is a maximum,
  "one of the following combinations" is a list of alternatives.

## 4. The source of each rule

- **A table rule:** give it a `source` (in `add_rule`, in a rule of `set_table`, or with
  `set_source`): `{"clause": "Art. 16(a) to (c)", "document": "<name of the knowledge source>"}`.
  Add `quote` for the few words that decide the rule, and `href` only when you have an address of
  that clause. The clause goes to the start of the note. Add a note only when it helps: `"note": "second subparagraph: not where the cash limit is EUR 3 000 or less"`.
- **A decision with a FEEL expression:** `set_source` with no `rule`, one source for each clause.
  The workbench writes a line `Source: ...` for each in the description.
- **A clause that explains a decision as a whole**, or a clause that is left out on purpose near
  it: a note on the diagram (`add_annotation` with `attachTo`). Use `position: "below"` or leave the
  position out when the element has neighbours on both sides.
- Use the same form of reference everywhere, exactly as in the clause list. A person or a tool must
  be able to search for it.
- Do not write a reference on a rule that the clause does not say. That is an assumption (step 5).

## 5. Assumptions and open questions

The text will be silent or unclear about some cases. The table check will then show a gap. Do not
close the gap with a rule of your own and a reference that looks right.

- When no result is the honest answer, leave the gap and tell the user about it.
- When the model needs a rule to be usable, add it, and start its note with `Assumption:` and the
  reason. `Assumption: the text has no limit for other entities; the general limit of Art. 19(1)(b) is used.`
- When a clause can be read in two ways, choose the stricter reading, mark it as an assumption, and
  put the question in your list. `Does the total of Art. 11(b) include the payment itself?`
- When you make a clause simpler (six indicators become one count, a table becomes one yes/no
  input), say so in a note on the diagram.

Each assumption has a mark in the model that starts with the word `Assumption:`. A sentence in the
chat is not a mark. Where the mark goes:

- **A table rule:** at the start of the note of the rule.
- **A decision with a FEEL expression:** a line of its own in the description, after the source:
  `Assumption: "5 payments" counts the payments before this one.`
- **An input that the text does not name** (for example one yes/no input "General requirements are
  met" for a whole article that you left out): in the description of the input.

`get_coverage` gives all these marks back in `assumptions`. When that list is empty for a policy
text, read the model again: a text with no hole is rare.

Keep one list of open questions for the user and give it with each summary. An assumption is not a
fault. An assumption that the user cannot see is a fault.

## 6. Test cases from the text

Follow the skill `dmn-tests`. For a policy text also:

- **One case for each clause of kind Rule**, with the reference at the start of its name:
  `19(3)(b) Crypto transaction of 999.99`. Take the expected value from the words of the clause.
- **Three cases at each limit:** at the limit, just below and just above. Read "or more",
  "exceeds", "does not exceed", "less than" again before you write the value.
- **A case for each pair of clauses that meet:** an exception and its main rule, a rule that "wins
  in all cases" and the limit it wins over, two exemptions at one time.
- **A case for each assumption**, with `Assumption` in its name, so that the user sees what it does.
- **Look at one normal case with `evaluate_case` before you propose the cases**, and read `problems`
  in its answer. An input in a wrong form does not fail: it becomes "no value", and a rule for "no
  value" can give the expected result. Give lists as lists of the right items and structures with
  the exact field names of the type.
- **Do not trust "all pass" alone.** You wrote the rule and the test from the same reading. For a
  model that matters, make a second reading (see `dmn-tests`, "A second reading").

## 7. The coverage report

When the model is ready, check and report. Call `get_coverage`: one answer has the test cases that
reach each rule, the source of each rule and element, and the lists `rulesWithNoTest`,
`rulesWithNoSource`, `assumptions` and `decisionsWithNoExpectation`. Its `sources` say where each
clause is in the model. Use `validate_model` for the problems, and read the count of the test cases
with a warning: it must be 0, or you say why not.

Give the user this, in this order:

1. **Covered:** how many clauses of kind Rule and Definition are in the model, of how many.
2. **Left out:** each clause that is not in the model, with the reason.
3. **Assumptions:** each rule or reading that is yours and not the text's.
4. **Open questions** for the owner of the policy.
5. **Tests:** the count, and each rule or clause that no test case reaches.
6. **Not read:** pictures, annexes or linked documents that you did not have.

A short table helps:

| Clause | In the model as | Test cases |
|---|---|---|
| Art. 16(a) | Low-value exemption, condition 1 | 16(a) Remote payment of 30; 16(a) Remote payment of 30.01 |
| Art. 18(3) | Left out: a duty of the provider | none |

## When the policy changes

Ask for the new text and compare it with the clause list, clause by clause. Find each rule, description
and test case that carries the reference of a changed clause (`get_model_summary`, `get_element`,
`get_test_cases`). Propose the change of the rule and of its test cases in one proposal, and say
which clauses are new, changed and removed.

## The usual mistakes

| Mistake | Do this |
|---|---|
| Model the first table of the text and stop. | Make the clause list first. |
| "No gaps" by a rule that the text does not have. | Leave the gap, or mark the rule `Assumption:`. |
| Build first, and give the clause list at the end or not at all. | The clause list and the scope are the first answer. Then wait. |
| A reference on a rule that the clause does not say. | Only the clause that says it. If none does, it is an assumption. |
| An exception as a new row that overlaps the main rule, then FIRST to hide it. | Make the main rule narrower, or put the exception in its own decision that wins. |
| A rule that "applies in all cases" inside the big table. | Its own decision, read first by the top decision. |
| "At least X" as "exactly X". | The stricter rule still applies above its own limit: test that pair. |
| A value from memory for an annex that you could not read. | Mark it "not read" and ask. |
| One test per table rule, named `Test 1`. | One per clause, with the reference in the name. |
