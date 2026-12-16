# Changelog of @trohde/dmn

This file lists the changes of the npm package `@trohde/dmn` (the command `dmn`) that a user can notice.

The form follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Since 1.26.2 the package has its own version and its own release (the Git tag `dmn-v<version>`). Before, it had the
version of DMN Workbench, and each release of DMN Workbench published it: its changes up to 1.26.1 are in the
[change log of DMN Workbench](https://github.com/ThomasRohde/dmn-workbench/blob/main/CHANGELOG.md).

## [Unreleased]

## [1.31.3] - 2026-12-16

### Fixed

- `dmn prove --empty` no longer gives an error for hit policy ANY when every input is empty and the rules that
  match give the same value in two ways, such as `1` and `1 + 0`. The check compares these outputs by value, as
  the engine does and as the other checks of `dmn prove` already do.
- `docs/prove.md` says that a type does not make a calculation give a value: `1 / X` gives null when `X` is 0. Run
  the proof with `--empty` too, and test the calculation with test cases.

## [1.31.2] - 2026-12-15

### Fixed

- `dmn prove` no longer says "proved" for a calculated column whose type is only declared. The engine does not
  check the typeRef of an input expression, so a calculation such as `if X = 1 then "text" else X` can give a text
  in a column of numbers. A calculation now has a type only when the engine surely gives it: a comparison, a test
  or a quantifier gives true or false, a count or a sum gives a number, a calculation on typed numbers gives a
  number, and a BKM gives the result type that the engine checks. Another calculation is not translated, and the
  reason says to make it a decision with a type. Also a field with no type, such as a field of a BKM parameter
  with no type, is not translated.
- `dmn prove` no longer says "proved" for a column that reads a list, such as `Rows.amount` of a list of rows. The
  type of the field is a number, but the column holds a list of numbers, so no number test matches. Such a column
  is not translated.
- The reason of a column with no type is clearer: "Input column 1 ("X") tests numbers, but its input has no type,
  so it can hold values of other types. Set the type of the input to number."

## [1.31.1] - 2026-12-14

### Fixed

- `dmn prove` no longer says "proved" for a column with no type (or the type Any). Such a column can hold any
  value, also a text in a column of numbers, so the table is not translated, and the reason says to give the input
  a type. A column whose type does not fit its cells is not translated either. A calculation, such as
  `count(Items)`, takes the type of its input expression, and a count is always a number. The types `integer`,
  `long` and `double` of Camunda Modeler are numbers, as in the engine.
- Hit policy ANY: `dmn prove` and the gap check compare fixed outputs by value, as the engine does when it runs
  the table. So `1` and `1 + 0` are the same output, and a date is not the same as a text with the same digits.
  Each value is fitted to the type of its output column first, as the engine does. An output that does not fit
  its type is not a fixed value.
  `dmn prove` does not translate an ANY table whose output is not a fixed value, such as `Score * 2`, `today()`
  or `1 / 0`.
- Each Lean file has a rule check: on inputs at the edge of each rule, the same rules match in Lean as in the FEEL
  engine. It checks the rules that the proofs use, so a cell in the wrong rule or column fails the check.
- The help and the report say that a table that is not translated was not checked by Lean, and that exit code 0
  does not say that each table is proved.

## [1.31.0] - 2026-12-14

### Added

- `dmn prove model.dmn` proves with Lean 4 that each decision table does what its hit policy asks, for all input
  values, not only for the test cases: UNIQUE exactly one rule, FIRST and PRIORITY at least one rule, ANY the same
  output for rules that match together. It writes a Lean project (one file for each table), runs Lean when it is
  installed, and says for each table if Lean and the gap check of the workbench agree. When the gap check finds a
  gap or an overlap, Lean checks its example. `--empty` also proves the tables for empty inputs. `--out` keeps the
  Lean project. See `docs/prove.md`.
- The proofs use only the core library of Lean. The npm package gets no new dependency. Lean is needed only to run
  the proofs: `--out <folder> --no-run` writes the project without it.

## [1.30.1] - 2026-12-13

### Fixed

- `dmn test --challenge` also changes the number ends of a range, for example `(1..20]` to `(1..20)`. Before, it
  changed only comparisons such as `<= 10`, so it missed a limit between two rules that a range gives.

## [1.30.0] - 2026-12-12

### Added

- `dmn explore` varies one input, splits a line or reverses a list. A search reports the first match,
  the number of cases tried and any incomplete runs.
- `dmn test --challenge` checks which changes at number limits the tests detect. It gives a case for each
  different result it finds after all tests still pass.
  With `--decision` or `--service` it changes only the logic that the selection uses. A command line fault
  of `dmn explore`, such as an unknown field or a range that ends before it starts, gives exit code 2.

## [1.29.1] - 2026-12-12

### Fixed

- A record of an APM skill (`decide.mjs --record`) now has `allowMissing`. So `dmn replay` reads a missing input
  as that run did. Before, a case decided with `--allow-missing` gave `needs-input` in the replay.
- `docs/run-case.md` shows how to give one line of an APM record file to `dmn replay`, and which records a replay
  can verify.

## [1.29.0] - 2026-12-12

### Added

- Inspect a model with `dmn inspect`, run a case with `dmn decide` and see its steps with `dmn explain`.
  Give a saved case, a JSON file or standard input. No package build is necessary.
- Save a decision with `--record` and check it with `dmn replay`. Compare two models on the same cases
  with `dmn diff`. The report can be text, JSON or an HTML page.
- `dmn test --watch` runs the cases again when a model, import, test file or service file changes.

## [1.28.0] - 2026-12-12

### Added

- A new look for the Excel workbook (`--target excel`). Blue cells show inputs, grey cells show expected values and
  green cells show results. The sheet `About` starts with a list of the sheets, with a link to each. Select
  **Open guide** at the top left of a case or test sheet to go to `About`. Select the name of a case to go to its
  result, or the name of a test to go to its check. The link stays with its row when you sort the rows or insert a
  row. The test count stays at the top as you scroll, and turns green when all tests pass.

### Fixed

- The Python module (`--target python`) reads and writes UTF-8 on Windows too. Before, when the output went to a
  file or another program, a character such as `→` or `≥` in a result stopped `decide` with an error, and an input
  with a character such as `Ł` could not be read. A byte order mark at the start of the input is not part of the
  JSON.

## [1.27.2] - 2026-12-12

### Fixed

These are the high points of a review of the command by another agent (12 December 2026).

- A wrong output path no longer replaces the source. `dmn test --json -o fee.tests.yaml` wrote the report over the
  test cases, and `dmn build -o fee.dmn` wrote the wizard over the model, with exit code 0. Now `--out` with the name
  of a model file (`.dmn`, `.tests.yaml`, `.wizard.yaml`, `.service.yaml`, also `.yml`), or a file that the command
  reads (also by another path or another case), is a wrong command line: exit code 2, and nothing is written. A
  package build also stops when the folder that it replaces holds the model.
- An empty path (`--out=`, or a variable of a script that is empty) is a wrong command line. Before, a wizard said
  "Wrote undefined", and a package was written into the current folder over the files there.
- An APM rebuild no longer removes a file of yours in `assets/` of the skill. Only the files that
  `assets/manifest.json` names are of the build. For another file the build stops and says which file to move.
- A test of a decision of an imported model no longer passes with `null` when the decision fails (for example a
  division by zero). It fails, as `decide` gives no result. A decision that gives `null` with no fault still passes.
- The batch runner keeps all digits of a number in a CSV cell. `9007199254740993` became `9007199254740992` before
  the engine saw it, so the CSV result was not the JSON Lines result.
- A test file with `inputs`, `expect` or `expected` that is not a map (`inputs: [2]`, `expect: 99`) is an error.
  Before, the case ran with no inputs or no expected values, and could pass.
- A rebuild with `--no-tests` removes the examples of the earlier build that held its test cases
  (`examples/cases.csv` and `examples/cases.jsonl` of the batch runner, `examples/inputs.json` of the Python module),
  with a warning.
- A build checks each place before it writes the first file. A file where a folder must be (or the reverse) stopped
  the JavaScript package after it had written `index.mjs`, and a wizard with `--scripts external` after it had
  written the HTML file. Now nothing is written, and a wizard writes its HTML file last.

## [1.27.1] - 2026-12-12

### Fixed

- A package build (`--target apm`, `js`, `batch`, `python` or `excel`) with a test file that has no cases (for example
  `tests: []` in place of `cases:`) stops with an error (exit code 1) and writes nothing, as `dmn test` does since
  1.27.0. Before, the build wrote the package with "0 of 0 test cases pass". A key of the test file or of a case that
  a run does not use now gives a warning in a build too. To build with no test cases, give `--no-tests`.

## [1.27.0] - 2026-12-12

### Added

- The command `dmn` explains itself. A black box test gave six agents only the command: they had to guess the formats
  of the sidecar and of the test file. Now `dmn --help` is a short overview (the commands, the targets, the files next
  to a model, where to start), and `dmn help <command>` or `dmn <command> --help` gives the options of one command.
  New help topics, each with an example that works: `dmn help sidecar`, `dmn help tests`, `dmn help service` and
  `dmn help decide` (how to decide a case with a package, the form of its answer and its exit codes). `dmn help
  <target>`, for example `dmn help excel`, says what a target writes, what it needs and how to use it.
- Batch runner (`--target batch`): a column of the column map can have `values`, the value for a cell text, for
  example `{"column": "Receipt", "values": {"yes": true, "no": false}}` or a code for an allowed value.
- `dmn check` and `dmn build`: a warning for a key of `results.values` that the decision does not give (a typo), when
  the model gives all the texts of the decision.

### Changed

- A wrong command line gives one line that says what is wrong and which help to read, not the full help. A word that
  is not a command (`decide`, `validate`, `init`) gives a hint. The output of `check` and `build` says what the mode of
  the wizard means and which sidecar it used, or how to add one. A package build with no test file says how to add
  one, and says nothing with `--no-tests`. An APM or Python build prints the command that decides a case.
- `dmn test` with a test file that has no cases (for example `tests:` in place of `cases:`) is an error (exit code 1),
  not "0 of 0 test cases pass". A key of the test file or of a case that a run does not use gives a warning.
- A wrong number or boolean input says what to write ("Write a number such as 1250.5, with no unit.", "Write true or
  false."), in the packages and in the Python module.
- Batch runner: a key of the column map that it does not know is an error, not ignored.
- JavaScript package with no test cases: `examples/node.mjs` shows the fields of each input, and the README says how to
  import the package folder.
- Python module: a file of inputs that cannot be read says so, not "not a JSON object". Excel workbook with no test
  cases: the sheet About no longer says that the first rows are test cases.

## [1.26.3] - 2026-12-12

### Fixed

- Excel workbook (`--target excel`): the text of a printed sheet of cases or of test cases is at least about 8 points.
  In 1.26.1 a wide sheet was made so small to fit one to three pages across that its text was about 5 points. Now a
  sheet is never smaller than three quarters of full size, and a wide sheet takes more pages across (each page still
  repeats the header row and the name of the case).

## [1.26.2] - 2026-12-12

### Changed

- The package has its own version and its own release, so a change of the command can come out without a release
  of DMN Workbench. `dmn --version`, `WIZARD_VERSION`, the `version` of `--json`, and the files that `dmn` writes
  (for example `builtWith` and "written by @trohde/dmn") name the version of this package. The engine in the
  files has the same version. Each release on GitHub (tag `dmn-v<version>`) has the file
  `trohde-dmn-<version>.tgz`.
