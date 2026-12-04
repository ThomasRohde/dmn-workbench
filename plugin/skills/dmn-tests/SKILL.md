---
name: dmn-tests
description: Use when you write, change or explain test cases for a DMN model in DMN Workbench, or when you read the file name.tests.yaml. It gives the format of the tests file, how values are compared, and how to propose and run test cases through the workbench.
---

# Test cases for a DMN model

The test cases of `name.dmn` are in `name.tests.yaml`, in the same folder. The workbench runs all cases
again after every change of the model. Each case passes, fails, or has no expectation.

## Work through the workbench

- Read the cases and their results with `get_test_cases`. Run them with `run_tests`.
- Try input values with `evaluate_case` before you write a case. It gives the value of each decision
  and the reason, and it changes nothing.
- Add cases with `propose_test_cases`. The answer says for each case if it would pass, and what the
  model gives. A case with the name of an existing case replaces that case.
- Change or remove a case with the operations `update_test_case` and `remove_test_case` of
  `propose_change`. To replace the whole file, give its full text in `tests` of `propose_change`.
- Do not edit the tests file on disk while the workbench has the model open. The user accepts each
  change in the workbench.

## The file

```yaml
# Test cases for the loan model.
model: loan-pre-approval.dmn

cases:
  - name: Medium risk, can pay
    description: A normal applicant gets the loan at once.
    inputs:
      Loan request: { amount: 180000, rate: 0.041, months: 240 }
      Applicant:
        age: 34
        monthly income: 5200
        credit score: 668
        employment: Employed
    expect:
      Affordability: true
      Credit risk category: Medium
      Pre-approval: Approved
```

| Key of a case | What it is |
|---|---|
| `name` | The name of the case. Make it say what the case shows. |
| `description` | Why the case exists. Optional. |
| `inputs` | A value for each input data element, by its name. |
| `expect` | The expected result of each decision that the case checks, by decision name. |

Rules for `inputs`:

- Each key is the name of an input data element, exactly as in the model, with its spaces.
- A structure is a map with the field names of its type.
- A list is a YAML list.
- A date is ISO text: `2026-01-31`.
- An input of an imported model has a qualified name: `rates.Customer`.

Rules for `expect`:

- Each key is the name of a decision. Only these decisions are checked.
- A name that is not a decision makes the case fail.
- A case with an empty `expect` has no pass or fail. Give each case at least one expected value.
- You can expect a part of a structure: keys that are only in the result are not checked.

## How values are compared

- **Numbers** are compared at the precision that you write. `1100.26` passes for a result of
  `1100.2567`. A whole number must match almost exactly: `1100` fails for `1100.4`. So write the
  decimals that you want to check.
- **Text** must be equal, with upper and lower case: `Approved` is not `approved`.
- **`true` and `false`** must be equal.
- **Lists** must have the same length, and each item is compared in its position.
- **`null`** passes when the result is `null` or has no value.

In YAML, write a text that looks like another type in quotes: `"yes"`, `"2026"`, `"1.10"`.

The file is YAML 1.2. There, `yes` and `no` without quotes are text. A tool that reads YAML 1.1
(for example PyYAML) reads them as true and false. So put `"yes"` and `"no"` in quotes when you
mean the words.

## Good test cases

1. **One case for each rule** of each decision table. `get_coverage` lists the rules that no test
   case reaches (`rulesWithNoTest`), also for a table in a BKM. `get_rule` shows the cases of one
   rule.
2. **Cases at the limits.** For a rule `>= 720`, test 719, 720 and 721. Most faults are at a limit.
3. **Cases for the gaps and overlaps** that `analyze_table` reports, after the table is corrected.
4. **Take the expected value from the business rule, not from the model.** A case that only repeats
   what the model gives now does not find a fault. When the model and the rule differ, tell the user:
   do not change the expectation to make the case pass.
5. **Small, clear names**: `Score at the limit of Low (720)`, not `Test 7`.
6. **Give the input in the form of its type, and read the warnings.** A list is a list of the right
   items, a structure has the exact field names. An input in a wrong form does not fail: the model
   reads "no value", and a rule for "no value" can still give the expected result. So
   `propose_test_cases` and `run_tests` count the cases with a warning at the top of the answer
   (`casesWithWarnings`, `withWarnings`), and each such case has `inputWarnings` or `problems`.
   `validate_model` lists them in `testCasesWithWarnings`. A warning does not make a case fail. Do
   not end with a warning that you did not read: fix the input, or say why it is right.
7. **A rule with too many or too few cases is a sign.** `get_coverage` gives the count of the test
   cases that reach each rule. A rule that all cases reach, or that no case reaches, is often a
   fault in the input of the cases.

To check the model against many records at once (a data set of real decisions), use `evaluate_cases`:
it gives the rows that do not match and does not change the saved cases.

When a case fails, find the cause first with `evaluate_case` (it gives the matched rules). Then
propose a change of the model, or of the expectation, and say which one you chose and why.

## A second reading

You wrote the rules and the test cases from the same reading of the text. A wrong reading gives a
wrong rule and a test case that agrees with it. For a model that matters, check it against a second
reading:

1. Write the rules again in another form: one line of plain logic for each clause, from the text and
   not from the model. Or ask the user for a table of real cases with their known results.
2. Make many rows of input values: each value of each category, and each limit with the value just
   below and just above.
3. Run them with `evaluate_cases` and the result of the second reading as `expect`.
4. Read each row that differs. It is a fault in the model, a fault in the second reading, or a place
   where the text can be read in two ways. Report the third kind to the user as an open question.

Look first at the rules that are marked `Assumption:`. In a trial, each row that differed was there.
