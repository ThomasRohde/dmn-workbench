# What is stable

This document says what DMN Workbench promises since version 1.0.0. What a later version added has the words "since version 1.1". A promise here means: a later version
1.x reads your files, runs your tests and answers your assistant in the same way. A change that breaks a
promise needs version 2.0.0, and the change log says so before.

What is not in this document is not a promise. It can change in any version, with a line in the
[change log](../CHANGELOG.md).

## Your files

| File | The promise |
|---|---|
| `<name>.dmn` | The workbench reads DMN 1.1 to 1.6 and writes DMN 1.6. It keeps what it does not edit: the extension elements, the boxed expressions that it cannot edit, Java and PMML functions, and the diagram of other tools. The ids of elements stay the same on a save. Since version 1.1 it edits the boxed conditional, filter, for, some and every of the standard shape: a save of a model that has them, with no change, writes them as they were. |
| `<name>.tests.yaml` | The format of [tests-file.md](tests-file.md): the keys `model`, `cases`, `name`, `description`, `inputs` and `expect`, and the rules for how a result is compared. A save keeps the comments and the layout of the file. |
| `<name>.wizard.yaml` | The format of [wizard-sidecar.md](wizard-sidecar.md) with `schemaVersion: 1`, in form mode and in guided mode. A new key can come in 1.x. A key of today keeps its meaning. New in 1.1: `language` and `results.fields`. |

Files with the ending `.yml` are read and written as the files with the ending `.yaml`.

## Marks in the text of a model

| Mark | Where | The promise |
|---|---|---|
| `Source: <reference>` | A description or a note. The reference goes to the end of the line. | Coverage and `get_coverage` show it as the source of the element. |
| `<reference>: <text>` | The note of a rule of a decision table. | The part before the first colon is the source of the rule. |
| `Assumption: <text>` | A description, a note or the note of a rule. | Coverage and `get_coverage` list it as an assumption. |

The source of a rule stays a mark in text in 1.x. It does not move to other data in the file.

### Source data (since version 1.1)

A model file can also say more about a source than the mark can hold: the document, a web address and a
quote. This data is an addition. The mark is still there, and it still decides.

| What | Where in the file | The promise |
|---|---|---|
| The namespace | `https://thomasrohde.github.io/dmn-workbench/ns/1`, declared on the root element, with the prefix `dmnwb` when it is free | It does not change in 1.x. |
| The sources of a decision or a BKM, and of the rules of its table | `<dmnwb:sources>` in the `extensionElements` of the decision or the BKM. Each `<dmnwb:source>` has `clause`, and can have `document` (`#` and the id of a knowledge source), `href` and a child `<dmnwb:quote>`. With `rule` (the id of the rule) it is a source of that rule. | These names keep their meaning. A new attribute can come in 1.x. |
| The document of a knowledge source | The web address is the standard attribute `locationURI`. The version is `<dmnwb:document version="..."/>` in its `extensionElements`. | The same. |

- A model with no source data is not changed by a save: the namespace is declared only when there is data.
- When the mark of a rule and its data name different clauses, the mark wins. The data is not used, and
  `get_coverage` says so with `sourceDataIgnored`.
- Version 1.0 keeps this data when it saves a model, because it keeps the extension elements of an element.
  It does not show it.

## The actions for an assistant

The ChatGPT desktop preview has the same actions. Each one takes the `editorId` of the open workbench, and the folder of the open model is the workspace.

The names of the actions, their fields and the names of the operations of `propose_change` are the list in
[copilot-actions.md](copilot-actions.md). The promise:

- An action or an operation of that list is not removed and not renamed.
- A field of today keeps its name and its meaning. A new field is optional.
- An answer can get new fields. A field of an answer of today keeps its name.
- A change of the model, the tests or the sidecar by an assistant is always a proposal. The user accepts or
  rejects it. No action writes without that step.
- Since version 1.1, the problems of `validate_model` and `get_state` cover the imported models too. Such a
  problem has `importedModel` (the name of the import), and its message starts with "In the imported model".
- Since version 1.1, `validate_model` has the list `typeWarnings`. A type warning stays a warning in 1.x: it
  does not become an error, and it never stops a save, a test case or a proposal. The text of a warning,
  and the places that get one, can change.

The same list is what the MCP server of the desktop app offers as tools ([mcp-server.md](mcp-server.md)).

## The built wizard

- A built wizard is one HTML file. It makes no network request, and it runs from a file, from a web
  server and in a frame (for example in Microsoft Teams or SharePoint).
- A wizard that was built with one version keeps working: the file has its own copy of the engine.
- The codes of `language` (`en`, `da`, `sv`, `nb`, `de`) keep their meaning, and a word in `labels` always
  wins. The exact words of a word list are not a promise: a later version can choose a better word.
- The message of the Submit button is the one in [wizard-sidecar.md](wizard-sidecar.md), part "Submit":
  `type: 'dmn-wizard:submit'` with `version: 1`, and the answer `type: 'dmn-wizard:submitted'`. A new
  field can come. A field of today keeps its name. A change of the shape gets a new `version`.
  Since version 1.6 the message has `fields` (the type and the label of each input and decision) and
  `about` (the model and the versions), and both messages have a JSON Schema in
  [docs/schemas](schemas/). The values of `type` in `fields` keep their meaning; a new value can come.

## The wizard compiler (since version 1.6)

The compiler that makes a built wizard is a public interface, version 1 (`COMPILER_API_VERSION`).
[wizard-compiler.md](wizard-compiler.md) is its reference. The promise:

- **The function `compileWizard`.** The fields of its input (`sidecarPath`, `sidecarText`, `dmnPath`,
  `dmnText`, `imports`, `outPath`, `builtAt`, `scripts`, `scriptBaseUrl`, `sidecarOverrides`, `target`) and of its
  result (`ok`, `mode`, `problems`, `html`, `outPath`, `bytes`, `scripts`) keep their names and their
  meaning. A new field is optional. It does not throw for a problem in the model or the sidecar.
- **`formatProblems`, `COMPILER_API_VERSION` and `WIZARD_VERSION`** stay. Since 1.19 also `listTargets` and
  `buildTarget`, and the command `dmn targets` with the fields of its `--json` output.
- **The command `dmn`**: the commands
  `build` and `check`, the options of the reference, the exit codes 0, 1 and 2, and the fields of the output of
  `--json`. A new option can come.
- **Where it is**: the npm package `@trohde/dmn` (its main entry and its command `dmn`), the file
  `trohde-dmn-<version>.tgz` of each release of the package (since 1.26.2 the package has its own version and its
  own release on GitHub, tag `dmn-v<version>`; until 1.26.1 the file was in each release of DMN Workbench), and
  the files `wizard/compile.mjs` and `wizard/cli.mjs` in the folder of the Copilot extension. The old name `dmn-wizard` (the npm package until 1.17, then a second name of
  the package and the command) is gone since 1.26: its only user agreed. The last version of `dmn-wizard` on npm is
  1.25.0.
- **The names of the script files** of a build with external scripts: `dmn-wizard-engine.<hash>.js` and
  `dmn-wizard-runtime.<hash>.js`, with the hash of the content.
- `COMPILER_API_VERSION` goes up only when a part of this changes its meaning or goes away. That needs
  version 2.0.0 of DMN Workbench, and of the npm package.

The other functions of `compile.mjs` are internal. The text of a problem is not a promise.

## Run a case from the source

From their first release, `dmn inspect`, `decide`, `explain`, `diff`, `replay` and `test --watch` are
part of the 1.x promise. [Run one case](run-case.md) lists their options, the fields of the JSON output
and exit codes 0, 1, 2 and 4. Code 4 means that the decision needs inputs.

`dmn decide --record` writes a version 1 decision record as for the APM package. Its boolean field
`allowMissing` says whether the run read missing inputs as null. It is optional in a record from an
earlier writer. A reader must accept a record without it. A replay without an evaluation clock can
show an answer but cannot verify the original run.

The commands `dmn explore` and `dmn test --challenge` have the same 1.x promise from their first release.
[Explore a decision](explore.md) lists the options, exit codes and reports. The set of comparisons that
the challenge can check and the search limits can grow.

`dmn prove` (since `@trohde/dmn` 1.31.0) has the same 1.x promise from its first release:
[Prove the decision tables](prove.md) lists the options, the statuses, the fields of the JSON output and the exit
codes. The text of the Lean files is not a promise, and a minor version can move to a newer Lean version. More
tables can be translated in a later version.

## The APM package (since version 1.17)

[apm-package.md](apm-package.md) is the reference. The promise:

- **The functions** `buildDecisionPackage`, `testModel`, `junitReport` and `textReport` of `@trohde/dmn`: the
  fields of their input and of their result keep their names and their meaning. A new field is optional.
- **The commands** `dmn build --target apm` and `dmn test`: the options of the reference, the exit
  codes, and the fields of the output of `--json`.
- **The layout of the package**: `apm.yml`, `.apm/instructions/<skill>.instructions.md` and the skill folder
  `.apm/skills/<skill>/` with `SKILL.md`, `scripts/decide.mjs`, `assets/manifest.json` (`formatVersion: 1`) and
  `references/`.
- **The script `decide.mjs`**: the commands `describe`, `decide` and `check`, the options of the reference, the
  exit codes 0 to 4, and the fields of its JSON output (`decision`, `status`, `result`, `why`, `trace`, `needs`,
  `problems`). A new field can come.
- **The record** of `--record`: `type: "dmn-decision-record"` with `recordVersion: 1` and its fields. Since 1.19
  the fields `model.version` and `service` too (the identity block of [targets.md](targets.md#the-identity)).
- **The service file** `<name>.service.yaml` (since 1.19): its keys `service`, `version` and `targets.apm`
  (`name`, `description`), and the rule that the options of the command line win.

## The JavaScript package (since version 1.20)

[js-package.md](js-package.md) is the reference. The promise:

- **The function** `buildJsPackage` of `@trohde/dmn` and the command `dmn build --target js`: the fields of the
  input and of the result, the options, the exit codes and the fields of `--json`.
- **The layout of the package**: `package.json` (with `"type": "module"` and the entry points), `index.mjs`,
  `index.d.mts`, `runtime.mjs`, `README.md` and `examples/`. The keys of your own in `package.json` stay.
- **The exports of `index.mjs`**: `decide`, `decideJson`, `describe`, `inputSchema`, `check`, `decisions`,
  `identity`, `packageName` and `packageVersion`, with the fields of the outcome of the runtime (below), and the
  names of the types in `index.d.mts` (`<Name>Inputs`, `<Name>Result`, `Inputs`, `Results`, `DecisionName`,
  `Outcome`, `DecideOptions`). A new export or field can come.
- **The service file** keys `targets.js` (`name`, `description`).

Not promised: the content of `runtime.mjs` (it changes with each version of the engine), the text of the
comments, of `README.md` and of the examples.

## The batch runner (since version 1.21)

[batch.md](batch.md) is the reference. The promise:

- **The function** `buildBatchPackage` of `@trohde/dmn` and the command `dmn build --target batch`: the fields of
  the input and of the result, the options, the exit codes and the fields of `--json`.
- **The layout of the export**: `batch.mjs`, `model/manifest.json` (`format: "dmn-batch"`, `formatVersion: 1`),
  the model files in `model/`, `README.md` and `examples/`.
- **The commands of `batch.mjs`**: `describe`, `map`, `run` and `compare`, their options and exit codes, the
  column map, the rules for a cell (empty, `#null`, `TRUE`, `FALSE`, a list, JSON), and the fields of the JSON
  results (`dmn-batch-result` and `dmn-batch-compare`, `formatVersion: 1`). A new field can come.
- **The service file** key `targets.batch.name`.

Not promised: the text output of `run` and `compare` (read `--format json` in a program), the text of the problems
and of `README.md`, and the content of `batch.mjs` (it changes with each version of the engine).

## The Python module and the Excel workbook (since version 1.22)

[python-excel.md](python-excel.md) is the reference. The promise:

- **The functions** `buildPythonPackage` and `buildExcelWorkbook` of `@trohde/dmn` and the commands
  `dmn build --target python` and `--target excel`: the fields of the input and of the result (with `checked`), the
  options, the exit codes and the fields of `--json`.
- **The check**: a build with test cases and Python 3.9 or later compares the Python code with the engine, and
  stops when a status, result, missing input or reason is not the same.
- **The module**: the names `decide`, `describe`, `json_text`, `IDENTITY` and `PACKAGE`, the fields of the outcome
  of `decide` (those of the JavaScript package), and the commands `decide` and `describe` with their exit codes.
- **The workbook**: the sheets `Python` (first), one sheet of cases for each decision, and `About`; the columns of a
  sheet of cases (an input or a field by its path, then `Status`, the results, `Message`, `Why`); the rules for a
  cell (blank, `#null`, `TRUE`, `FALSE`, a list with `;`, JSON).
- **The service file** key `targets.python.name`.

Not promised: the text of the problems, of the messages in the workbook and of `README.md`, the lines of the
program (they change with each version), the number of example rows, and the layout of a sheet beyond its columns.

## The runtime (since version 1.19)

The entry `@trohde/dmn/runtime` of the npm package (`dist/runtime.mjs`, types in `runtime.d.ts`) runs in a
browser and in Node, with no file access. The promise: `createDecider`, the fields of its input and of its
result, the methods of the decider (`decisions`, `otherDecisions`, `info`, `inputSchema`, `decide`, `check`), the
fields of `decide` (`decision`, `status`, `result`, `why`, `trace`, `needs`, `problems`) and of `check`, and
`VERSION`. A new field can come. Not promised: the text of the `why` lines and of the problems.

Not promised: the text of the `why` lines, of `SKILL.md`, of the instructions and of `README.md`; the content
of `decide.mjs` (it changes with each version of the engine).

## Where it runs

| Host | The promise |
|---|---|
| GitHub Copilot app, version 1.5 and later | The canvas extension, with all functions. |
| GitHub Copilot app, version 1.1.30 | The canvas extension starts in a second way for this version. It stays until a 1.x version says in the change log that 1.5 is the oldest app. |
| Desktop app for Windows | The installer of each release, with the MCP server for an assistant. The installer is not signed: Windows shows a warning. Since version 1.1 the app updates itself: each release has the update list `latest.yml` and the installer under the name `DMN-Workbench-Setup-<version>.exe`, so that an app of an older 1.x version finds it. |
| Desktop app for Linux (x64), since version 1.1 | The AppImage and the deb package of each release. The AppImage updates itself, with the update list `latest-linux.yml`. Tests start the app on Linux, but the project has no Linux computer where a person looks at it. |
| ChatGPT desktop plugin, since version 1.2 | Preview outside the 1.x stability promise. Any version may change or remove this host with an entry in the changelog. |
| Claude desktop extension and Claude plugin, since version 1.4 | Preview outside the 1.x stability promise. Any version may change or remove this host with an entry in the changelog. |
| A browser, Microsoft Teams, SharePoint | The built wizard (see above). |

## What is not promised

- **The TypeScript functions of the packages** (`packages/engine`, `packages/wizard` and the others). They
  are internal. [engine-api.md](engine-api.md) describes them for people who work on the code, and they can
  change in any version. The one exception is the wizard compiler (see above), which is also the one
  package on npm: `@trohde/dmn`.
- **The look of the workbench**: the place of a button, a colour, a key, the text of a message.
- **The text of the skills** for the assistant, and the text that the help shows.
- **The exact bytes of a built wizard file or of an export.** Two versions can write different files from the
  same model.

## Known limits

These are the limits that a new user meets first. The full list is in [TODO.md](../TODO.md), part "Later".

- **ChatGPT desktop preview.** The folder of the model is its workspace: Save writes the model, its tests and
  its wizard sidecar, a model can import the models of that folder (not of the folders below it), and Export
  writes its files there. The assistant lists, opens and makes models in that folder only. It is a preview:
  this document makes no promise for it in 1.x. See the [host guide](../packages/host-chat/README.md).
- **Claude desktop preview.** The same functions and limits as the ChatGPT desktop preview, without the
  entry from a file viewer. It is a preview: this document makes no promise for it in 1.x. See
  [claude-desktop.md](claude-desktop.md).
- **FEEL and DMN.** The engine passes the DMN TCK at level 3 except for 20 results. 14 of them need Java
  functions. Java and PMML functions are kept in the file but not evaluated. A structure with a missing
  field fits its type (the field counts as null), where the standard asks for null.
- **Static types for FEEL are warnings, and they are not complete.** The engine warns where the types surely
  do not fit. It says nothing where it cannot know the type (an input with no type, the test of a boxed
  filter), so a text with no warning can still have a type fault.
- **The gap and overlap check** of a decision table answers "cannot be checked" for some tables (text that is
  compared with `<`, very large numbers).
- **Imported models** are read only in the model that imports them, and only files of the workspace load.
  An imported decision service is one box on the Map: its decisions are listed in Focus.
- **The wizard** saves nothing between visits. Its built-in words are in English, Danish, Swedish,
  Norwegian and German; the messages of the engine about a wrong value are in English.
- **A view in a window of its own** (since version 1.1) works in the desktop app and in a browser. The
  Copilot app can refuse a second window: then the view stays in the workbench and the button is not shown.
  A window holds one view. It is not opened again at the next start, and a tab cannot be dragged from one
  window to the other.
- **Two copies of the extension** (for the computer and in the project folder): the Copilot app then does
  not open the canvas. Remove one copy.
