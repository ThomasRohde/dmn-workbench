# Run a case

The command `dmn` can run a DMN file directly. It loads the local imports and uses the same engine as the
workbench. A failed test does not stop you from investigating the case. A build of a package still runs the
tests as a gate.

## First run

Run these commands from `packages/workbench/samples` in a checkout. Or copy `basket-check.dmn` and
`basket-check.tests.yaml` to an empty folder.

```
dmn inspect basket-check.dmn
dmn inspect basket-check.dmn --decision Shipping --example
dmn decide basket-check.dmn --decision Shipping --case "Many pieces of one product"
dmn explain basket-check.dmn --decision Shipping --case "Many pieces of one product"
```

Shipping is 25. The steps show a line total of 48. The one line has 12 cups, so the decision
"Each line is small" gives false.

- `inspect` lists the decisions, inputs and results. `--json` includes their schemas and the model identity.
  `--example` looks for a case that can run. When it cannot find one, it shows a template with null values.
  Fill them in before use. `--tests <file>` selects a test file for the example.
- `--service <name>` selects one decision service. `--decision <name>` selects a decision or a service.
  Give only one. The default comes from the service file. Without a selection the command offers the
  services in the model, else the top decisions. Choose one when there is more than one.
- `decide` takes `--case "name"` for one saved case or `--input <file.json>` for one JSON object. Use
  `--input -` for standard input. A case name must be unique. For a different test file, add `--tests <file>`
  with `--case`. A saved case supplies inputs. The command does not check its expectations.
- `--now <time>` fixes the clock. Give a time with an offset such as `2026-12-12T10:00:00+01:00`.
  Without it, a saved case uses the test clock if present. Otherwise the command uses the time of the run.
- `--explain none` gives the answer alone. The default is `brief`. `--explain full` gives the steps too.
  An input decision that runs on the facts of the case shows its reasons and steps first.
  `dmn explain` is the same as `dmn decide --explain full`.
- `--json` gives one JSON object. A decision has a `status`, the `decision` name, the time `now` and
  any `warnings`. A decided case has `result` with all the named results. `why` gives the reasons and
  `trace` gives the steps. `needs` lists missing inputs with their schemas. `problems` lists faults.

Give the inputs by name. An input decision can take a supplied value or run first on the facts of the case.
A missing input can give `needs-input`. An explicit `null` is a value. The test runner allows missing inputs
as null. To do the same for a direct run, add `--allow-missing` only when the policy permits it.

## Replay a decision

```
dmn decide basket-check.dmn --case "Large basket" --decision Shipping --record run.json
dmn replay basket-check.dmn --record run.json
dmn replay new.dmn --original basket-check.dmn --record run.json --json
```

`--record` writes a new JSON file. It keeps the inputs, the time used for evaluation, the results and reasons,
the decision and the hashes of the model and its imports. Keep it private. A replay reads one record. It can
also read one line from an [APM record](apm-package.md#the-record) or a wizard
[Submit message](wizard-sidecar.md) with `--record -`. A printed or Markdown summary is not a JSON record.

An APM skill writes one record on each line of its file. Give one line to the command. Use the line number
of the record that you want (here, the first line):

```
node -e "process.stdout.write(require('fs').readFileSync('records.jsonl','utf8').split('\\n')[0])" | dmn replay model.dmn --record -
```

In PowerShell, `Get-Content records.jsonl -TotalCount 1 | dmn replay model.dmn --record -` does the same.

Which records can a replay verify?

| Record | Replay |
|---|---|
| `dmn decide --record` | Verifies the run. The record keeps the clock and `allowMissing`. |
| An APM record made with `--now` | Verifies the run. Since `@trohde/dmn` 1.29.1 the record keeps `allowMissing` too. |
| An APM record made without `--now` | Compares the answer only. The record has no clock. Exit code 1. |
| A wizard Submit message | Compares the answer only. It has the completion time, not the clock. Exit code 1. |

Replay uses the supplied model files and the installed engine. It names differences in the model, imports,
engine and clock information. A completion time is only an estimate of the clock. The command cannot confirm
an exact replay with this time. The record does not choose file paths. A hash comparison does not authenticate
the author of the record.

With `--original` the command checks that the original model and its answer agree with the record. It then
compares the answer of the current model with the recorded answer. The current model may be a new version.
`--json` includes the stored answer, each new answer and the differences.

## Compare two models

```
dmn diff old.dmn new.dmn --html review.html
dmn diff old.dmn new.dmn --tests cases.tests.yaml --now 2026-12-12T10:00:00Z --json
```

The original test inputs run on **both** models at one time. As in `dmn test`, a missing input is null.
The command reports changed answers and
incomplete cases separately. It compares all result fields. It groups changes by the first different step
in the trace. That step is a place to investigate. The report also shows changes to the service interface
and to the test files. Use `--tests <file>` for one common test file. In that case the command does not
read or compare the test files next to the models. `--service` or `--decision` selects the same name on both sides.

`--html <new.html>` writes a page with no scripts. Its case names and results can contain personal data.
`--json` includes both model identities, the clock and the changes. A clean comparison applies only to
the cases checked. Use `dmn test` as well to check the expected values.

## Watch a model

```
dmn test quote-with-rates.dmn --watch
```

The first run lists every case. After a save, the terminal shows the rows that changed status and the new
counts. The command also watches imports and the test and service files. It keeps watching after an error in
a file. Only the text reporter to the terminal is available. Press Ctrl+C to stop.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Success. For a replay with `--original` the original decision was verified and today's result agrees. |
| 1 | A model or file error, a change in a comparison, an incomplete comparison or an unverified replay. |
| 2 | A wrong command line, missing file or invalid JSON input. Use `dmn help <command>` for examples. |
| 4 | `decide` or `explain` needs inputs. No answer is available. |

A watch returns the status of the last test run. A new HTML report or JSON record never replaces a file.
