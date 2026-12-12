# The tests file

A tests file has the test cases of one DMN model. It is a YAML file next to the model.
The code is in `packages/workbench/src/tests-file.ts`. Samples are in `packages/workbench/samples/`.

## File name and place

| File | Name |
|---|---|
| Model | `<name>.dmn` |
| Tests | `<name>.tests.yaml`, in the same folder |

The workbench reads and writes only the name `<name>.tests.yaml`.

## Example

```yaml
# Test cases for the order price model.
model: order-price.dmn

cases:
  - name: Regular, large order
    description: A regular customer with a large order gets 10%.
    inputs:
      Order: { amount: 2000, customer: Regular }
    expect:
      Discount rate: 0.1
      Price: 2250
      Free shipping: true

  - name: Regular, in the gap
    inputs:
      Order:
        amount: 700
        customer: Regular
    expect: {}
```

## Keys of the file

| Key | Type | What it does |
|---|---|---|
| `model` | Text | The file name of the model. On save, the workbench sets it to the file name of the open model. |
| `cases` | List | The test cases. |
| `now` | Text | Since 1.17.1. The time for `now()` and `today()` in every case, as ISO text with a time zone offset, for example `2025-06-15T12:00:00Z` or `2025-06-15T12:00:00+02:00`. `now()` has that offset and `today()` is the date at it (since 1.17.5). A date alone is 00:00 UTC. The workbench, `dmn test`, the APM build and `decide.mjs check` all use it. Without it, a case runs with the time of the run. |

Other top-level keys are kept. The workbench does not use them, and it writes them back on save. `dmn test` gives a
warning for each of them (since 1.27.0): a key such as `tests:` in place of `cases:` tests nothing.

## Keys of a case

| Key | Type | What it does | Default |
|---|---|---|---|
| `name` | Text | The name of the case. | `Case 1`, `Case 2`, and so on, by position. |
| `description` | Text | Why the case exists. | None. |
| `inputs` | Map | A value for each input data element, by its name. | An empty map. |
| `expect` | Map | The expected result of each decision that the case checks, by decision name. | An empty map. |

You can write `expected` in place of `expect`. The workbench reads both words, and on save it keeps the word that the file uses.

Other keys of a case are kept. The workbench does not use them, and it writes them back on save. `dmn test` gives a
warning for each of them (since 1.27.0), for example `outputs:` in place of `expect:`.

### inputs

- Each key is the name of an input data element.
- A structure is a map with the field names of its type: `Applicant: { age: 34, credit score: 668 }`.
- A list is a YAML list.
- A date is ISO text: `2026-01-31`. The file reader keeps it as text, and the engine converts it to the declared type.
- An input of an imported model has a qualified name: `rates.Customer: { name: Ann, region: North }`.

### expect

- Each key is the name of a decision. A decision of an imported model has a qualified name: `rates.Base rate: 0.05`.
- Only the decisions in the map are checked. Other decisions are not checked.
- A name that is not a decision of the result makes the check fail.
- A case with an empty `expect` has no pass or fail. The workbench shows it as a case with no expectation.
  `dmn test`, the APM build and `decide.mjs check` count it as skipped.

## How a case runs

1. The engine evaluates all decisions of the model with the `inputs` of the case.
2. For each name in `expect`, the workbench compares the expected value with the plain JSON result of that decision.
3. The case passes when each check passes.
4. When the engine cannot evaluate the case, the case fails and shows the error.

`dmn test`, the APM build and `decide.mjs check` run a case as an agent runs `decide.mjs decide`: each
decision by itself, with the inputs of the case (since 1.17.5). For most models the result is the same. A case
also fails there when an input value is not an input of the model, or a field is not a field of its type
([apm-package.md](apm-package.md#the-check-of-the-test-cases)).

## How values are compared

The function is `matchesExpected(expected, actual)`.

### Numbers

A number is compared at the precision that you write in the file.
The check passes when one of these is true:

- The result is equal to the expected number.
- The difference is at most one billionth (1e-9) of the expected number. This allows for rounding in the last digits.
- The expected number has decimals, and the result is equal to it after the result is rounded to that number of decimals.

| Expected | Result | Passes | Why |
|---|---|---|---|
| `1100.26` | `1100.2567` | Yes | The result rounds to 1100.26 at two decimals. |
| `1100.26` | `1100.2649` | Yes | The result rounds to 1100.26 at two decimals. |
| `1100.26` | `1100.27` | No | |
| `1100.3` | `1100.26` | Yes | The result rounds to 1100.3 at one decimal. |
| `1100` | `1100.4` | No | An expected number with no decimals is not rounded. |
| `18` | `18.0000000001` | Yes | The difference is less than one billionth of 18. |

Thus a whole number in the file must match the result almost exactly. Write the decimals that you want to check.

YAML does not keep zeros at the end of a number: `1.10` is the number 1.1, and it is compared at one decimal.

The engine can give a long decimal as text. Such a text is read as a number before the comparison.
When the result is not a number, the check fails.

### Lists

The result must be a list of the same length. Each item is compared with the item at the same position, with the rules of this section.

### Maps

The result must be a map. Each key of the expected map is compared with the same key of the result, with the rules of this section.
Keys that are only in the result are not checked. Thus you can expect a part of a structure.

### Other values

Text, `true` and `false` must be equal to the result. Text is compared with upper and lower case: `Approved` is not `approved`.
Since 1.17.5 a result that is a duration is compared by its value: `PT90M` is `PT1H30M`, and `P12M` is `P1Y`. A
result that is a time or a date and time with `+00:00` or `-00:00` is the same as with `Z`. A result that is text
must be equal, also when it looks like a duration: the text `"P1Y"` is not `P12M`.
An expected `null` passes when the result is `null`, and also when the result has no value for that key.

## Errors in the file

The workbench reports these errors when it opens the file:

| Problem | Message |
|---|---|
| The text is not valid YAML. | "The test file is not valid YAML: ..." |
| The file is not a map. | "The test file must start with "cases:"." |
| `cases` is not a list. | "The test file is not in the right form: "cases:" must be a list, and each case starts with "- name:"." |
| A case is not a map. | "The test file is not in the right form: case N must have a name, inputs and expected values." |
| `inputs`, `expect` or `expected` of a case is there, but not a map (a list, a number, a text). Empty is an empty map. | "The test file is not in the right form: "inputs" of case N ("name") is a list. It must be a map of the input names and their values, …" (since 1.27.2; before, the case ran with an empty map and could pass) |
| `now` is not a time, or has no time zone offset. | "The test file is not in the right form: "now" must be a date and time as ISO text with a time zone offset, ..." (`dmn` only; the workbench then uses the time of the run) |

An empty file is a file with no cases. It is not an error for the workbench. For `dmn test` it is an error (since
1.27.0): the run tested nothing, so the exit code is 1 and a JUnit report has the error. For the build of a package
(`--target apm`, `js`, `batch`, `python` and `excel`) it is an error too (since `@trohde/dmn` 1.27.1; before, the
build passed it as "0 of 0 test cases pass"): the build writes nothing. To build a package with no test cases, give
`--no-tests`. A key of the file or of a case that a run does not use gives a warning in `dmn test` and in a build.

When the file has an error, the workbench opens the model with no test cases.
On save, the workbench then does not write the tests file. This prevents the loss of your cases. Correct the file, then open the model again.

## What stays when the workbench saves

The workbench changes the text of the file in place. These things stay:

- comments and blank lines;
- the order of the keys;
- the one-line style `{ a: 1 }`, with the spacing of the file (`{"a":1}` stays `{"a":1}`);
- keys that the workbench does not know.

A case that did not change is copied from the file as it is, with its indent and its spacing.
In a case that changed, only the lines with new values are written again.
When no case changed, the file is not changed at all.
When the model had no tests file, the workbench writes a new file with `model` first and then `cases`.
The workbench writes a tests file only when the model has test cases, or when a tests file was there before.

## Tests and Copilot

Copilot does not edit the tests file. It proposes test cases with the action `propose_test_cases`, or with the operations `add_test_case`, `update_test_case` and `remove_test_case`.
It can also send the full text of a new tests file in `tests` of `propose_change`. See [copilot-actions.md](copilot-actions.md).

When you rename an element of the model, the workbench also renames it in the test cases.
