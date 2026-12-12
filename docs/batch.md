# A DMN model as a batch runner

`dmn build <model.dmn> --target batch` (since 1.21, issue 213) writes a folder with one script, `batch.mjs`, and
the model files. The script makes a decision for each case of a file (CSV or JSON Lines), and compares two
versions of a model on the same cases. It needs Node 18 or later, and no npm install, no network and no
Workbench.

Use it to:

- decide a list of cases at one time, for example all the applications of last month;
- see what a change of the model does before you release it: build the old and the new version, run the same
  cases in both, and read the cases whose result changed;
- keep a record of which model made which result: each result names the model, its version and its SHA-256.

The runner gives the same result for the same inputs as the Workbench, the APM package
([apm-package.md](apm-package.md)), the JavaScript package ([js-package.md](js-package.md)) and `dmn test`: all
run the same decider (`@trohde/dmn/runtime`).

## Build it

```
npx @trohde/dmn build credit-limit.dmn --target batch
```

This writes the folder `credit-limit-batch` next to the model. The build checks the model, and runs the test cases
of `<name>.tests.yaml` next to it: all must pass, or nothing is written.

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <folder>` | The folder of the export. | `<name>-batch` next to the model |
| `--name <name>` | The name of the export. Small letters, digits and `- . _`. | `targets.batch.name` of the service file, else from the file name |
| `--package-version <v>` | The version of the export, a semantic version such as `1.2.0`. | `version` of the service file, else the version of the export that is there, else `1.0.0` |
| `--service <name>` | The one decision service that the runner makes. | `service` of the service file |
| `--decision <name>` | A decision or decision service that the runner makes. Give it again for more. | The decision services of the model, else its top decisions |
| `--tests <file>` | The test cases. | `<name>.tests.yaml` next to the model |
| `--no-tests` | Do not run test cases. | |
| `--now <time>` | The time for `now()` and `today()` in the test cases, ISO text with a time zone offset. | `now` of the test file, else the time of the build |
| `--json` | The result as JSON: `ok`, `target`, `problems`, `outDir`, `name`, `packageVersion`, `decisions`, `files`, `tests`. | |

The exit codes are those of `--target apm`: `0` it worked, `1` the model has an error or a test case fails, `2` a
wrong command line. The function is `buildBatchPackage` of `@trohde/dmn`, or
`buildTarget({ target: 'batch', ... })` ([wizard-compiler.md](wizard-compiler.md)).

The service file `<name>.service.yaml` ([targets.md](targets.md#the-service-file)) can keep the settings:

```yaml
service: Credit check
version: 1.1.0
targets:
  batch: { name: credit-limit }
```

## The folder

| File | What it is |
|---|---|
| `batch.mjs` | The runner: the DMN engine of DMN Workbench and the commands below. MIT licence. |
| `model/manifest.json` | The name and version of the export, the identity of the model (name, namespace, version, SHA-256), the imports, the service and the decisions. |
| `model/<name>.dmn` | The model. `model/imports/` has the imported models, when there are any. |
| `examples/map.json` | A column map for a CSV file, to start from. |
| `examples/cases.jsonl` | The test cases of the model as JSON Lines, when there are test cases. |
| `examples/cases.csv` | The same cases as a CSV file, for the map above. A case that a cell cannot hold exactly (for example the text `#null`, an empty text, or an empty structure) is in `cases.jsonl` only. |
| `README.md` | For people: how to run it and how to build it again. |

The build writes only these files; other files in the folder stay. A build with no test cases (`--no-tests`)
removes `examples/cases.jsonl` and `examples/cases.csv` of an earlier build, with a warning: they held its test
cases (since `@trohde/dmn` 1.27.2). `README.md` is written again at each build,
unless you remove its first line. Do not change `batch.mjs` or the files in `model/`: the runner checks the SHA-256
of each model file, and stops with exit code 3 when one changed.

## Run cases

```
node credit-limit-batch/batch.mjs run cases.jsonl
node credit-limit-batch/batch.mjs run cases.csv --map map.json --now 2026-12-11T10:00:00Z --format json --out results.json
```

```
credit-limit 1.0.0: model "Credit limit" version 1.0.0 (sha256 4a0192c3404c), service "Credit check", engine 1.21.0
Decision "Credit check" at 2026-12-11T10:00:00Z. 6 cases from cases.csv: 3 decided, 1 needs inputs, 2 with an error.

Line 2 (id A-1): decided. Approved = false; Limit = 30000
Line 3 (id A-2): decided. Approved = true; Limit = 30000
Line 4 (id A-3): error. The input "Requested amount" must be of type number, but the value is "lots".
Line 5 (id A-4): needs inputs: Applicant.income.
Line 6 (id A-5): error. The row has 4 cells, the header row has 6.
Line 7 (id A-6): decided. Approved = false; Limit = 30000
```

Each case gets a status: `decided`, `needs-input` (an input is missing; `needs` names it) or `error`. A case that
cannot be read (a line that is not JSON, a row with the wrong number of cells, a value of the wrong type) is an
`error` for that case only: the other cases run. `Line` is the line of the file where the case starts.

All cases use one time for `now()` and `today()`: `--now`, or the time when the run starts. The result says which
time it used, so a second run with the same `--now` gives the same results.

| Option | What it does | Default |
|---|---|---|
| `--map <file>` | The column map of a CSV file (below). | needed for CSV |
| `--id <name>` | The column (CSV) or the key (JSON) with the id of a case. It wins over `id` of the map. | `id` of the map; for JSON the key `id` or `name` |
| `--delimiter <char>` | The delimiter of a CSV file: `,` `;` or tab. | found from the header row |
| `--decision <name>` | The decision to make. Needed when the export makes more than one. | the one decision of the export |
| `--now <time>` | The time for `now()` and `today()` of every case, ISO text with a time zone offset. | the time when the run starts |
| `--allow-missing` | Decide also when inputs are missing: they are read as null. | |
| `--explain <level>` | `none`, `brief` (one line for each result) or `full` (every step). | `none` |
| `--format <form>` | `text` (a summary), `json` (one JSON document) or `jsonl` (one line for each case). | `text` |
| `--out <file>` | Write the result to this file, not to the screen. | |

Exit code of `run`: `0` all cases are decided, `1` a case needs inputs or has an error, `2` a wrong command line or
file, `3` a file of the export changed.

### JSON Lines and JSON

A `.jsonl` (or `.ndjson`) file has one case on each line; a `.json` file has a list of such cases:

```json
{"id": "J-1", "inputs": {"Applicant": {"income": 100000, "score": 630, "segment": "Retail"}, "Requested amount": 20000, "Flags": []}}
```

A line can also be the inputs alone. Then `--id <key>` names the key of the id, and that key is not an input.

### CSV and the column map

A CSV file (or `.tsv`) has a header row. The column map says which column gives which input, and which field of
a structure:

```json
{
  "id": "Case",
  "inputs": {
    "Applicant.income": "Income",
    "Applicant.score": "Score",
    "Applicant.segment": "Segment",
    "Requested amount": "Amount",
    "Flags": { "column": "Flags", "separator": ";" }
  }
}
```

A column is the name of a column, or a map with `column`, `separator` (the separator of a list) and `values`
(since 1.27.0). `values` gives the value for a cell text, for example `yes` and `no` for a boolean, or a code for
a text. Upper and lower case do not matter:

```json
"Applicant.segment": { "column": "Segment", "values": { "R": "Retail", "B": "Business" } },
"Receipt attached": { "column": "Receipt", "values": { "yes": true, "no": false, "n/a": null } }
```

A cell text that is not in `values` is read by the rules below. A key that the map does not know stops the run
(since 1.27.0): before, it was not used, and a run gave errors for each row.

`node batch.mjs map > map.json` writes a map to start from: one column for each input and for each field of a
structure, with the same name. A decision service with an input decision also gets a column for each input of that
decision (its facts): a row gives the value of the input decision, or its facts, and the runner makes the decision
first. A column that is not in the header row stops the run. A name in the map that is not an input of the decision
(or a fact of one of its input decisions) is a warning.

In a cell:

- empty: the value is missing, so the case is `needs-input` (unless `--allow-missing`);
- `#null`: null, "does not apply";
- `TRUE` and `FALSE`: booleans; `0` is a number, not a blank;
- a number with more digits than a JavaScript number holds (`9007199254740993`, or a long fraction): the runner gives
  the engine the text, so that no digit is lost (since `@trohde/dmn` 1.27.2; before, the CSV result could be
  different from the JSON Lines result);
- a list: the items with the separator of the map (`a;b;c`), or JSON text (`["a","b"]`, `[]` for an empty list);
- a structure, or a list of structures: JSON text.

### The result as JSON

`--format json` gives one document:

| Key | What it is |
|---|---|
| `type`, `formatVersion` | `"dmn-batch-result"` and `1`. |
| `package` | The name and version of the export. |
| `identity` | The model (name, namespace, version, SHA-256), the imports, the service, the engine and `builtWith`, as in [targets.md](targets.md#the-identity). |
| `decision`, `now` | The decision that was made, and the time for `now()`. |
| `source` | The file of the cases, its format, and the map. |
| `signature` | The inputs and the results of the decision, with their types and `schema`: the SHA-256 of the JSON Schema of the type, without its descriptions (but with the FEEL rules of allowed values and constraints), and with `required` and `enum` in any order. |
| `counts` | `total`, `decided`, `needsInput`, `error`. |
| `cases` | For each case: `line`, `id`, `status`, `result`, `why` (with `--explain`), `needs`, `problems`. |

`--format jsonl` gives the cases alone, one line for each case, with the key `decision`.

## Compare two versions

Build the new version of the model into another folder. Then run the same cases in the two exports:

```
npx @trohde/dmn build v1/credit-limit.dmn --target batch --out credit-v1
npx @trohde/dmn build v2/credit-limit.dmn --target batch --out credit-v2
node credit-v1/batch.mjs compare credit-v2 cases.csv --map map.json --now 2026-12-11T10:00:00Z
```

```
Before: credit-limit 1.0.0: model "Credit limit" version 1.0.0 (sha256 4a0192c3404c), service "Credit check", engine 1.21.0
After:  credit-limit 1.1.0: model "Credit limit" version 1.1.0 (sha256 5666b521fdfb), service "Credit check", engine 1.21.0
Decision "Credit check", at 2026-12-11T10:00:00Z, 6 cases from cases.csv.
Inputs and results: the same in the two versions.
Changed: 1. Unchanged: 5.
Before: 3 decided, 1 needs inputs, 2 with an error. After: 3 decided, 1 needs inputs, 2 with an error.

Changed cases:
Line 2 (id A-1): decided.
  Approved: false before, true after.
```

The export where you run `compare` is "before"; the other one (a folder, or its `batch.mjs`) is "after". Each
export runs the cases with its own engine and model, at the same time (`--now`, else the time of the start), with
the same options. A case changed when its status, a result or `needs` is not the same. When the case is an
`error` in one version, the result shows the problems of both.

The two versions can take other inputs or give other results. The compare says which inputs and results were
added, removed or have another type. A type that keeps its name but gets other fields, another list form or other
allowed values (also a FEEL rule such as `not("Closed")`) is a changed type too; a new description, or the same fields in another order, is not. A case is compared by its results with the same name; a result that is only
in one version is shown as missing in the other.

`--format json` gives one document: `type` `"dmn-batch-compare"`, `before` and `after` (the export, the identity,
the decision, the counts), `compatibility` (`same`, and `inputsAdded`, `inputsRemoved`, `inputsChanged`,
`resultsAdded`, `resultsRemoved`, `resultsChanged`), `counts` (`total`, `changed`, `unchanged`) and `changed`
(for each changed case: `line`, `id`, `status`, and `results`, `needs` and `problems` with `before` and `after`).

Exit code of `compare`: `0` nothing changed, `1` a case changed or the inputs or results are not the same, `2` a
wrong command line or file, `3` a file of an export changed. So a pipeline can stop a release when a case changes
that should not.

## Describe

`node batch.mjs describe` gives, as JSON, the identity of the export and, for each decision, its inputs (with type,
schema and the input decision they come from) and its results. `node batch.mjs --version` gives the name and the
version of the export.

## Change the decision

Change the model in DMN Workbench, then build the folder again with the same command. The runner of an old build
keeps working with its own model: keep the folder of a released version to compare it with the next one.

## Limits

- One decision for each run. An export with more than one decision needs `--decision`.
- An input decision of the service that a case does not give is made first from the facts of the case, as the test
  runner does ([targets.md](targets.md#one-test-runner)). A decision that reads no input (a constant) is made too.
- The runner reads the whole file into memory. A file of some hundred thousand cases is fine.
