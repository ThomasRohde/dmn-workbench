# Changelog of @trohde/dmn

This file lists the changes of the npm package `@trohde/dmn` (the command `dmn`) that a user can notice.

The form follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Since 1.26.2 the package has its own version and its own release (the Git tag `dmn-v<version>`). Before, it had the
version of DMN Workbench, and each release of DMN Workbench published it: its changes up to 1.26.1 are in the
[change log of DMN Workbench](https://github.com/ThomasRohde/dmn-workbench/blob/main/CHANGELOG.md).

## [Unreleased]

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
