# Changelog

This file lists the changes that a user can notice.

The form follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- Check the table, hit policy ANY: rules that match together and give the same fixed value, such as `1` and
  `1 + 0`, no longer count as a conflict. The check compares fixed outputs by value, as the engine does when it
  runs the table. It fits each value to the type of its output column first, as the engine does. A value that does
  not fit the type counts by its text. Other outputs count by their text, as before.
- Engine: `tableColumns` also gives the type of a calculated column when the engine surely gives that type: a
  comparison, a test or a quantifier gives a boolean, a count or a sum gives a number, a calculation on typed
  numbers gives a number, and a BKM gives the result type that the engine checks. The typeRef of the input
  expression does not give the type: the engine does not check it. The
  new `fixedOutputs(model, id)` gives the outputs of each rule that are fixed values, such as `1 + 0` or
  `date("2026-01-01")`. A name, a loop, the clock, another function and an output that gives a problem are not
  fixed. The check does not run an output that is not fixed.

### Added

- `docs/multi-host-blueprint.md`: a blueprint for other projects that run one app in the Copilot app, Codex and
  ChatGPT, the Claude desktop app and an Electron app. It gives the architecture, the MCP design, the package of
  each host, the tests, the release flow and the known host limits.
- Docs: the blueprint and `docs/claude-desktop.md` after a review by Spot: the diagram shows how each host gets
  the page, a listing in the Claude directory goes through the submission form of Anthropic, Node.js on `PATH` for
  Codex, a proposal in parts is tied to the session and the revision, and a Codex server gets only the variables
  that are set in `env` or forwarded with `env_vars`.
- Engine: `tableColumns(model, id)` gives what the gap check knows about each input column of a decision table:
  the simple type, the allowed values (also of a type from an imported model), and if the values are whole
  numbers or never below 0. The new command `dmn prove` (`@trohde/dmn` 1.31.0) uses it, so that its Lean proofs
  make the same assumptions as the gap check.

## [1.29.1] - 2026-12-13

### Added

- The web page has a video course: **A room for seven** (page Course). In 8 minutes it follows one workshop
  booking in DMN Workbench: the map, a test case, a rule at a limit, a mistake and its fix, Coverage, the review of
  a proposal, an imported function, the hit policies and the two kinds of wizard. The page has the chapters,
  subtitles, the full transcript, practice files and three exercises with their answers.
- A fourth worked example, `examples/workshop-booking`: the small model of the course, from a fictional workshop
  desk handbook. Three models show all seven hit policies, boxed expressions, an import, a decision service, a form
  wizard and a guided wizard. The page Examples shows it first, with its two wizards to try in the browser.

### Fixed

- **Challenge my tests** also tries the number ends of a range, for example `(1..20]` to `(1..20)`. Before, it
  tried only comparisons such as `<= 10`, so it missed a limit between two rules that a range gives.
- The questions page of **Policy tools** shows text that looks like a number, `true`, `false` or JSON in quotes.
  Then `"10"` and `10` look different.
- The course page, after a first test by a new user: the step to hide the test cases applies only when they are
  open, and the exercise with Undo says that an edit changes the file on disk only when you save. The README of
  the workshop example builds the APM skill with the command `dmn` (`@trohde/dmn`), not with an inside path.

## [1.29.0] - 2026-12-12

### Added

- **Explore** in Test cases. Try inputs without changing a file. Compare the steps on the Map and in Focus,
  find the first change in a range and review two tests with your own expected values. You can try
  another split of the quantity you found and copy the command that runs it.
- **Challenge my tests** tries a change at a number limit. Give your answer before you see the two results.
  **Replay** checks a saved decision against the open model and an optional original file.
- **Policy tools** in Coverage. Send examples on an offline page and review the returned answers as tests.
  The page checks the JSON of a list, group or quoted answer before it saves the file.
  Teach a table from examples. Follow a clause to its rules, assumptions, tests and decision services.
- Select and copy a range in a decision table. Review a paste before you apply it. One Undo reverses it.
  The column headings and rule names stay in view as you scroll.
- **Show the first difference** opens the field or list item that failed a test.
- **Saved layouts** keeps several arrangements of the views. **Present a case** shows one decision at a
  time. Try the five-minute lesson with a practice copy of Basket check.
- In Export, choose a decision service and **Preview one case**. Print a worksheet, copy the JSON response,
  check the Excel row or prepare a batch input. Compare the named results and copy the build commands.

## [1.28.1] - 2026-12-12

### Changed

- Accept asks again when an answer in the review disagrees with the change: "Accept anyway" or "Back to the review".
  The proposal bar also counts the answers that disagree. A proposal with no such answer is accepted as before.

## [1.28.0] - 2026-12-12

### Added

- Review a change before you accept it. A proposal has a new button **Review**. The review compares with the test
  cases as they were before the proposal, so a changed expected value cannot hide a changed result. It shows the
  results that change, the expected values that the proposal changes or removes, and the test cases and limit cases
  that give an error with the change. The proposal bar counts them.
- Questions at the limits. When a proposal moves a number limit in a decision table, the review makes cases just
  below, on and just above each limit that changes, from a test case. You choose the result that the policy gives
  (or "Unclear") before you see the result now and with the change, with the rule and its note. Each answer is a
  new test case of the proposal: when the change gives another result, that test case fails. For a table with one
  result (hit policy Unique, Any, First or Priority), a column that reads an input, and outputs that are fixed
  texts, numbers or true/false values.
- Assistants: the answer of `propose_change` has the `review` (the results and the expected values that change,
  the errors and the limit cases), and `get_proposal_status` has the answers of the user to the limit questions.
- Engine: `tableLimits` gives the number limits of each input column of a decision table.

### Changed

- The web page has pages of its own: Examples, Learn DMN, Tour, Wizards, Command line, Install and Desktop app.
  The command line page tells how to install the command `dmn`, each command and option, the seven build targets,
  how to decide a case with a package, the test file, the sidecar and the service file, the exit codes, and how to
  use the command in a pipeline and in code. The new page Wizards tells the two kinds of wizard, the sidecar, the
  layouts and where a wizard runs. Each command on the page has a Copy button. Links to the parts of the old page
  (for example `/#examples` in the Help) go to the new page.

### Fixed

- The command line page of the web page: a version in the service file has three numbers (`"1.0"` stops a package
  build, also in quotes). The examples of "Decide a case" link to the loan sample and show how to build its
  packages.
- Tests: a test file with `inputs`, `expect` or `expected` that is not a map (`inputs: [2]`, `expect: 99`) is an
  error, with the words of the command `dmn`. Before, the case ran with an empty map and could pass, and a save
  wrote an empty map over the values.
- Help: a rule with a dash in each input cell and the value 0 can change the minimum or the maximum of a table. The
  Help said that it changes each one. The maximum of 0 and 5 is still 5.

## [1.27.1] - 2026-12-12

### Changed

- Help: the advice and the facts are right again, after a review by another agent. What a table gives when no rule
  matches, for each hit policy. A sum, a minimum or a maximum with no rule: use the default output 0, not a rule that
  matches every case. A required step does not make its lists and switches required. The files of a model (with the
  service file and the ending `.yml`), the five package targets (also Python and Excel), what a build reads and
  tests, how a test compares numbers and groups, and the fixed time `now` of a tests file. Wizards: how to choose the
  decision, put inputs together on a step, show a field only when it applies, and send the result with Submit
  (`targetOrigin`). The languages, the layout Chat, the check of a guided wizard, the gap check and the standard
  test suite say what is true now.
- Help: the text follows the app. In Claude, Ask puts the request into the chat input, and you press Enter there. In
  ChatGPT the request goes to the chat that opened the workbench. In both, the workspace is the folder of the open
  model, so the Quick start uses `loan.dmn`. The desktop app keeps "Connect an assistant"; with no assistant, Help
  says so.
- Help: the tasks come first (Map, Focus, Tests, Wizards) and then the FEEL reference. Each section ends with a link
  to the next one, and each group of functions has its own place in the contents and in Go to, as has each part of a
  section.
- Help search: a phrase of two words or more is found as a phrase, a heading that matches comes first, the box says
  which match it shows ("3 of 41") with buttons for the next and the match before, and the count shows in a narrow
  panel too. An example that you change is searched again when you leave it.
- Help: the picture of the hit policies marks the rules that match the score that you type, and the score has Reset.
  Each example box has a name of its own for a screen reader, with its result.
- The web page: you choose the way to install first, and the Copilot plugin comes before the canvas alone. A new
  part tells how to get and use the command `dmn`, and the tour tells how a model becomes a package for other
  systems. The examples come nearer to the top, and each names the model to open. The steps for Linux, for the
  Windows warning and for the loan practice are correct now, and the pictures show the workbench of today. The page
  fits phones and tablets better and has more contrast. The points came from a review by another agent.

### Fixed

- Help: the question mark of the note editor opened the Introduction. It opens Notes now. The question mark of Focus
  opens the part for the node: decision services, data types for an input, sources for a knowledge source, and
  business knowledge models with the right name. The data types editor has a question mark too.
- Help: Print in a tile printed one page with no help text. Print now prints the whole help, from a tile too.
- Help: Back and Esc in a tile went to no view. They now bring the tile that you came from to the front, and give
  the focus back to the button that opened the help. Esc outside a box goes back too. Reset of an example and Esc in
  the contents menu keep the focus in the help.
- Help: the question mark of the Imports dialog left the dialog over the help. The dialog closes, and opens again
  when you go back.
- Help in a tile less than 900 pixels wide shows its contents as a menu, so that the tables of the text have room.
- A narrow window: the name of the model no longer runs under the buttons of the top bar.
- The example "Disaster recovery and backup plan": the wizard says that it has six steps, not three.
- The web page: the loan practice for ChatGPT says how to keep the note, and that Reject removes it.

## [1.27.0] - 2026-12-12

### Added

- Batch runner (`--target batch`): a column of the column map can have `values`, the value for a cell text, for
  example `{"column": "Receipt", "values": {"yes": true, "no": false}}` or a code for an allowed value.
- Wizard check: a warning for a key of `results.values` that the decision does not give (a typo), when the model gives
  all the texts of the decision.

### Changed

- The npm package `@trohde/dmn` (the command `dmn`) has its own version and its own release since its version 1.26.2
  (tag `dmn-v<version>`), so a change of the command can come out in about a minute. A release of DMN Workbench no
  longer publishes it and no longer has the file `trohde-dmn-<version>.tgz`: the release of the package has it. The
  changes of the package are in [packages/wizard-cli/CHANGELOG.md](packages/wizard-cli/CHANGELOG.md). Its version
  1.27.0 explains itself much better: see there.
- A wrong number or boolean input says what to write ("Write a number such as 1250.5, with no unit.", "Write true or
  false."), in the engine, the wizard, the packages and the Python module.
- Batch runner: a key of the column map that it does not know is an error, not ignored.
- JavaScript package with no test cases: `examples/node.mjs` shows the fields of each input, and the README says how to
  import the package folder.
- Python module: a file of inputs that cannot be read says so, not "not a JSON object". Excel workbook with no test
  cases: the sheet About no longer says that the first rows are test cases.

## [1.26.1] - 2026-12-12

### Fixed

- Excel workbook (`--target excel`): a printed sheet of cases or of test cases no longer splits into many bands across.
  It is made smaller to fit the width of the page (one page across for columns of up to 300 characters, one more page
  for each 300 more), and each page repeats the first column (the name of the case), so a page with only results still
  names its cases.

## [1.26.0] - 2026-12-12

### Removed

- The old name `dmn-wizard`: the npm package `@trohde/dmn` has only the command `dmn`, and the releases no longer
  publish the npm package `dmn-wizard` (its last version is 1.25.0, and it is marked as deprecated on npm). Its
  only user agreed. The README of the package on npm no longer names it. The message types of the Submit button
  (`dmn-wizard:submit`) and the names of the script files of a build (`dmn-wizard-engine.<hash>.js`) stay.

### Changed

- The description of `@trohde/dmn` on npm names all its targets (also Python and Excel).

## [1.25.0] - 2026-12-12

### Added

- Excel workbook (`--target excel`): help in each input cell. A drop-down list for allowed values and for `TRUE` and
  `FALSE`, a check of numbers (also the range of the type), and a note with what to type and the description from the
  model when a cell is selected. A value that is not allowed gives a warning; the user can keep it (`#null`). The
  sheet `About` lists each input column and what it takes. The values of the lists are on the hidden sheet `Lists`.
- Excel workbook: the sheets of cases and of test cases print across the page, repeat the header row on each page,
  and have the sheet name and the page number at the foot.

## [1.24.0] - 2026-12-12

### Added

- **The Python module and the Excel workbook take a model that imports other models** (`--target python`,
  `--target excel`). The build reads the imported models from the files that the imports name, next to the model,
  and puts them into the program as data: the program needs no other file. An input of an imported model has its
  qualified name (`rates.Customer`), and a case can give its value under that name, nested under the import name or
  by namespace, as for the engine. Nested imports, a model imported under two names, an import without a name and
  models that import each other work as in the engine. Each build still compares the program with the engine on
  every test case; the worked example EU bank workload placement (five imported models) gives the same results,
  reasons and traces in all 1,166 calls. `IDENTITY` and the sheet About name each imported model with the SHA-256 of
  its file. Guide: `docs/python-excel.md`.

### Fixed

- **`sort` with a function in Python** called the function in another order than the engine, so the full trace
  (`--explain full`) of a model that sorts with a business knowledge model was not the same, and the build stopped.
  Now the Python runtime sorts as JavaScript does (the TimSort of V8): the same calls in the same order, and the same
  list also for a function that is not consistent.
- **Excel: a test case that gives an input by its id** (or, with imports, nested under the import name) had blank
  cells in its row, so it failed in Excel. Now the row has the values as the engine reads them.
- **Excel: a result that two decision services give** was tested with each of them on the sheet "Test cases". Now it
  is tested with the first one, as `dmn test` does.
- **Names with unusual white space** (such as U+001C or a no-break space) are read in Python as in the engine.

## [1.23.1] - 2026-12-11

### Fixed

- **Print on a phone.** On a result page less than 480 pixels wide, the bar left out Print, also when the sidecar
  asked for it. Since 1.23.0 a guided wizard uses the same bar, so its Print was gone too (found by Spot). Now each
  action of the sidecar stays: the actions flow after Back and go on in a second line when they do not fit in one.
- **A type named `constructor`, `toString` or `hasOwnProperty`** was taken as a built-in type of FEEL. The model check
  said "is a built-in type", so `dmn test` and the builds of the packages stopped (found by Spot). Now such a name is
  a type of the model, in the check, in the evaluation and in `instance of`.

## [1.23.0] - 2026-12-11

### Added

- **Icons in the nodes of the Map.** A small icon at the left of a node tells what is in it: the kind of logic of a
  decision or a business knowledge model (a decision table, a FEEL expression, a boxed context, list, relation,
  invocation, function, if, filter, for, some or every, or no logic yet), the kind of data type of an input (a
  number, a text, yes or no, a date, a time, a duration, a structure, a list, or any value), and a document for a
  knowledge source. Point at an icon to read it, for example "Decision table, 4 rules". A screen reader hears it
  with the name of the node. The exported picture of the diagram has the same icons. The shapes do not change.
  Help: "The icons in the nodes".
- **Filters in Go to (Ctrl K).** Buttons under the search box show one kind of item: decisions, input data,
  knowledge (functions and knowledge sources), types, test cases, models, the actions of the assistant, commands
  or the Help. Each button shows how many items match the text. Tab and Shift Tab go to the next and the previous
  filter. A click on the name of the model in the top bar opens Go to with the models.
- **The place of the buttons of the result page in a wizard** (`look.buttons`): `bar` (default) keeps Back, Copy,
  Download, Print and Submit in a bar at the bottom of the window, `top` puts them under the result, and `end` at
  the end of the page. The Look tab of the Wizard view has the choice "Buttons" in the group "Result page".

### Changed

- The workbench is an app, not a page: a drag, a double-click or Ctrl A no longer selects the text of buttons, tabs,
  labels, headings and lists. Fields, the code editors, notes and descriptions, the Help, the answers of the
  assistant, the value viewer and problem messages keep the selection. The pages of the desktop app do the same.
- The result page of a guided wizard has its buttons in the bar at the bottom of the window, as a form has. Use
  `look.buttons: end` for the place of before.
- Go to says "1 type", not "1 types".

## [1.22.1] - 2026-12-11

### Fixed

- The Python module (`--target python`, `--target excel`) rounds the result of a binary calculation (`sqrt`, `log`,
  `exp`, seconds of a duration) to 15 digits as the engine does: a value just between two goes away from zero, as
  `toPrecision(15)` of JavaScript gives it (`sqrt(1.000061036087572574615478515625)` is `1.00003051757813`).
  Before, Python took the even digit (`1.00003051757812`).

## [1.22.0] - 2026-12-11

### Added

- **A DMN model as a Python module** (issue 214). `dmn build <model.dmn> --target python` writes a folder with one
  module, `<name>.py`: the FEEL runtime of DMN Workbench in Python (standard library only, Python 3.9 or later) and
  the model as data. `decide`, `describe`, `IDENTITY` and `json_text` in a program, and
  `python <name>.py decide inputs.json` from the command line. Numbers are exact (`Decimal`).
- **A DMN model in Excel, with Python in Excel.** `dmn build <model.dmn> --target excel` writes a workbook
  (`.xlsx`). On a sheet of cases, a user types the inputs of a case in a row, and a `=PY` cell gives the status,
  the results, a message and the reason. The program is on the sheet `Python`, one readable line in each cell,
  and its first cell runs it with `exec()`, because a formula of Excel has at most 8,192 characters; the sheet is
  hidden. No add-in and no macro. The sheet `Test cases` runs each test case of the model in Excel, with its
  inputs, the expected results and the results in Excel, and `pass` (green) or `fail` (red); its second row counts
  the cases that pass (a test case of a decision inside the service is on the sheet `Test cases inside`). The
  sheet `About` says that the inputs go to the Microsoft cloud, and what a sensitivity
  label does. Tested in Excel on Windows: the results stay the same after a save and a new open.
- **A check against the engine.** The Python code is a port of the engine, so each build runs every test case in
  Python and in the engine (each decision, with and without missing inputs allowed) and stops when a status,
  result, missing input, reason or step of the full trace (`--explain full`: each decision and each call of a
  function) is not the same. With no Python on the computer of the build, a warning says
  that there was no check. `--json` gives the check as `checked`. The functions are `buildPythonPackage` and
  `buildExcelWorkbook` (also `buildTarget({ target: 'python' })` and `'excel'`); the service file takes
  `targets.python.name`. Guide: `docs/python-excel.md`. A model with DMN imports cannot be built for Python yet.
  The patterns of `matches`, `replace` and `split` match as the JavaScript patterns of the engine (ASCII `\w`,
  the line ends and the case folding of JavaScript); a test compares 2,000 random patterns with the engine.
  Python needs one length for a look-behind (`(?<=a+)` does not work): the build stops when the model writes such
  a pattern as text. A back reference with the flag `i` on a text with a pair such as `i` and `İ` gives null with
  a message in Python, and so does a use of the text of a group inside a repeated group (`(b)` in `(a|(b))+`)
  or of a repeated group inside a look-behind (`(a|b)` in `(?<=(a|b){2})c`).
  Python has no data of the Unicode scripts and binary properties (`\p{Script=Greek}`, `\p{Emoji}`; `\p{ASCII}`,
  `\p{Any}` and `\p{Assigned}` work): such a pattern stops the build, or gives null with a message.
  The module carries the Unicode data of the Node.js that built it (Python can know an older Unicode):
  `\p{...}` takes its categories, and `upper case`, `lower case` and the flag `i` give null with a message for a
  character whose case letters Python gives in another way. The first line of the module sets UTF-8, so a model
  name with `coding: ascii` cannot choose the encoding of the file. Time zone names are found in any case of
  letters, and offsets of zones beyond the years 1 to 9999 follow the rules of the zone, as in the engine; Python
  reads the zone data of its own computer (see the limits in the guide).

### Fixed

- A number in FEEL text beyond about `1e6000` or `1e-6000` (for example `1e6001`) is now a syntax error
  ("The number 1e6001 is too large or too small"). Before, it became Infinity or 0 with no word.
- A duration of more than 2^53 - 1 months or seconds (for example `duration("P1Y") * 1e400`) is now null with a
  problem. Before, it was `PInfinityY` or lost digits. "Division by zero." is now only for a division by zero.
  A date beyond the year 999,999,999 after a sum is null too. `exp()` of more than about 709.78 is null with the
  problem "the result is too large for a number" (before, it was Infinity, which no result can hold).
- Fractions of a second stay exact in date and time sums: `date and time("2026-12-11T12:00:00.1") -
  date and time("2026-12-11T12:00:00")` is `PT0.1S` (before: `PT0.0999999046325684S`), and `+ duration("PT0.1S")`
  gives `12:00:00.1` (before: `12:00:00.099999905`). A duration such as `-P1DT23H59M59.85S` no longer shows
  binary noise (`59.8500000000058S`), and a time of `12:00:00.000000001` is no longer written as `12:00:00e-9`.

## [1.21.0] - 2026-12-11

### Added

- **A DMN model as a batch runner** (issue 213). `dmn build <model.dmn> --target batch` writes a folder with the
  script `batch.mjs` and the model files. `node batch.mjs run cases.csv --map map.json` makes the decision for each
  case of a CSV or JSON Lines file, with one time for `now()` for all cases, and gives a summary, one JSON document
  or one JSON line for each case. Each result names the model, its version and its SHA-256. A case that cannot be
  read is an error for that case only. In a CSV cell, empty is a missing value, `#null` is null, and `0` and
  `FALSE` are values. `node batch.mjs map` writes a column map to start from.
- **Compare two versions of a model.** `node v1/batch.mjs compare v2 cases.csv --map map.json` runs the same cases
  in two exports at the same time, and shows the cases whose status or results changed, with the values before
  and after, and the inputs and results that were added, removed or have another type. The exit code is 1 when a
  case changed, so a pipeline can stop a release. The function is `buildBatchPackage` (also
  `buildTarget({ target: 'batch' })`); the service file takes `targets.batch.name`. Guide: `docs/batch.md`.

### Fixed

- **A decision service with two output decisions of the same name** (a decision of the model and a decision of an
  imported model, both named `Out`) gave null for both, with the status `decided` (found by Spot). Now the output
  of the imported model has the name with the import name (`other.Out`) in the result of the call, also in FEEL,
  and `decide`, `check`, the APM and JS packages and the batch runner give both values. A service with no two
  outputs of the same name gives its result as before.
- The APM guide said that a table with no matching rule and no default is an error. It is not: the status is
  `decided`, the result is null, and `problems` says that no rule matched (found by Spot).
- The guide to move from `dmn-wizard` to `@trohde/dmn` now says to remove a global install of `dmn-wizard` first:
  both packages have the command `dmn-wizard`, so npm stops with `EEXIST` (found by Spot).

## [1.20.0] - 2026-12-11

### Added

- **A DMN model as a JavaScript package** (issue 215). `dmn build <model.dmn> --target js` writes an npm package
  (a folder) that makes the decisions of the model in a browser or in Node, with no server and no network:
  `decide`, `decideJson`, `describe`, `inputSchema`, `check`, `decisions` and `identity` (the model, its version
  and SHA-256, each import, the service, the engine). `index.d.mts` has TypeScript types made from the types of the
  model: the inputs and the result of each decision, with the allowed values as union types and the descriptions
  as comments. The package has two short examples (Node, and a page for a browser). It takes the options of
  `--target apm` (`--service`, `--decision`, `--name` with an npm scope, `--package-version`, `--description`,
  `--tests`, `--now`) and `targets.js` of the service file. The test cases must pass, and the build keeps the keys
  of your own in `package.json`, a README of your own and other files in the folder. The function is
  `buildJsPackage` (also `buildTarget({ target: 'js' })`). Guide: `docs/js-package.md`.

### Changed

- The release stages a version on npm when the trusted publisher of the package allows only "stage publish",
  whatever the words of the refusal of npm.

## [1.19.0] - 2026-12-11

### Added

- **A decision service as the unit of export** (issue 212). `dmn build --target apm --service "<name>"` offers one
  decision service. The new file `<name>.service.yaml` next to the model keeps the choice (`service`), the version
  of the model (`version`) and the settings of a target (`targets.apm.name`, `targets.apm.description`), so that a
  build on the command line or in CI makes the same as the Workbench. The options of the command line win. Guide:
  `docs/targets.md`. `dmn test` reads the file too, and takes `--service` and `--decision`, so that it runs the
  cases as the same service as the build.
- **The Export dialog has a part "Decision service"**: choose the service, see its inputs, the input decisions
  that the caller gives and its results, set the version of the model, save the choice, choose the target and copy
  the command that builds it. A model with no decision service gets "Make a decision service": a proposal with the
  top decisions as its results.
- **One test runner.** When the service file chooses a service, the test rail runs each case also as that service,
  as the build does, and its verdict is the verdict of the rail: a case that a build stops at fails, with the
  reason, and a case that gives the value of an input decision passes as it does in the build.
- **One identity block** in every target: the name, namespace, version and SHA-256 of the model and of each import,
  the service, and the versions of the engine and of the builder. The record of `decide.mjs` gets `model.version`
  and `service`, `decide.mjs --version` names them, and the Submit message of a wizard gets `about.modelSha256` and
  `about.imports`. A wizard takes `about.modelVersion` from the service file when its sidecar has none.
- **`@trohde/dmn/runtime`**: the evaluator of the targets (`createDecider`) for a browser, Node or a worker, with
  its types.
- `dmn targets [--json]`, and the functions `listTargets` and `buildTarget` of `@trohde/dmn`.

### Changed

- The reasons of a decision service with input decisions name the rules of the decisions inside it, as for a
  decision (`why` and `--explain full`). The result of a decision service is in the type of the service: a value
  of another type gives null and an error, as for a decision. A decision service with a type runs as one call in
  `decide.mjs` and the runtime too, so they give the same result as the engine. The engine gives the decisions inside a call in
  `invoke(...).decisions`.
- The host lets the page read and write `<name>.service.yaml` files, and the file list says which model has one.

## [1.18.0] - 2026-12-11

### Changed

- **The npm package is now `@trohde/dmn`, with the command `dmn`** (issue 217). `npx @trohde/dmn build model.dmn`,
  `npm install --global @trohde/dmn` and `import { compileWizard } from '@trohde/dmn'`. The commands, the options,
  the exit codes and the functions are the same. `dmn-wizard` stays a second name of the command. In 1.x each
  version also goes to npm as the package `dmn-wizard`, with the same files, and each release also has
  `dmn-wizard-<version>.tgz`. The move: "Move from dmn-wizard" in the README of the package.
- The help, `--version` (`dmn 1.18.0 (compiler API 1)`), the message "dmn stopped: …" and the name of the JUnit
  report (`dmn test`) use the new name. A new APM package names `npx @trohde/dmn build` as the command that builds
  it again. A `README.md` of a package that `dmn-wizard` wrote is still written again by a new build.
- The release packs `trohde-dmn-<version>.tgz` and `dmn-wizard-<version>.tgz`. A package that is not on npm yet is
  skipped with a warning, and the release goes on.

### Internal

- One list of the build targets (`packages/wizard/src/targets.ts`): the command line, its help, the hosts and the
  action `build_wizard` take the target names and the options from it. A shared build core
  (`src/decision/build-core.ts`) for the targets built from the decisions of a model. The decision script of an
  APM package is a file of its own in the build (`decide.mjs`), so `assets.json` is smaller. `build-wizard.mjs`
  runs the same command line. Every built file is the same as in 1.17.5.

## [1.17.5] - 2026-12-11

### Fixed

These came from a last round of black box tests of the APM package: 17 models (the three examples, seven policy
trials, the sample models and a new model with a decision service) built from the npm package, 1,255 expected
values compared, 5,900 cases with a field left out, null, of a wrong type or unknown (no fault), the same output
on each run, records, Node.js 18, 20 and 22, paths with spaces, APM CLI 0.40.0 install, update and audit of all 17
packages, and two agents (Sonnet and Haiku) with `SKILL.md` alone.

- **An input decision of a decision service.** For "Price service" (inputs "Customer" and "Total", where "Total"
  is a decision), an agent with the amount and the rate gave the amount as "Total" and got a wrong price. Now the
  input has `fromDecision` (the decision and its inputs) in `describe` and in `needs`, `SKILL.md` says to make
  that decision first with `--decision "Total"`, `problems` says the same when a case gives "Amount" and "Rate"
  to the service, and `describe` makes an example from a test case.
- **A new `--name` left the old skill.** A build into an existing package with another `--name` kept the skill of
  the old name, so the package had two skills for the same decisions. Now the build removes the skill of the same
  model (with a warning) and writes the new name into `apm.yml`.
- **The `README.md` of the package gives the right command.** The command to build again wrote the package next
  to the model, not into the folder, and left out the options of the build (for example `--no-tests`, so the
  build failed). It now has `--out .` and those options, `--decision` in the example for a skill with more than one
  decision, and "the decision" for one.
- **`SKILL.md`: `null` only for a value that does not apply.** An agent gave `null` for values that the user had
  not given yet, and the script decided with them (exit code 0). `SKILL.md` and the help of the script now say to
  leave out a value that is not known, so that the script answers `needs-input`, and to give `null` only for a
  value that does not apply.
- **`SKILL.md`:** no `example.inputs` when the package has no test cases; "Inputs: none." for a decision with no
  inputs (was "Inputs: ."); `problems` of a decided case are warnings to tell the user; it says if the model reads
  the clock (`now()`, `today()`), so the agent knows when `--now` matters.
- **The command line of `decide.mjs`.** An option given two times (`--decision a --decision b`) is refused (it
  used the last one); a folder in place of the inputs file gave a stack trace; `5` or `null` as inputs said "not
  JSON text"; no command printed the help on standard output. All are now exit code 2 with a clear message on
  standard error.

A second part of the round ran on Windows with the package 1.17.4 from npm (Windows PowerShell, APM CLI 0.40.0).
It found no wrong decision for right inputs, and these faults:

- **`--now` and `today()`.** `--now 2026-12-09T23:30:00+01:00` gave `today()` the date in the time zone of the
  computer, so the same call gave another date on another computer. Now `now()` has the offset of `--now`, and
  `today()` is the date at that offset, in `decide.mjs`, `dmn-wizard test`, the build gate and the workbench. A
  time with no offset is refused (exit code 2): it is another instant on each computer. A date alone is 00:00 UTC.
  The engine has the option `nowOffset` for this ([engine-api.md](docs/engine-api.md)).
- **An error has no result.** A case with a value of a wrong type and no missing input ran the model with null and
  gave a result with `status: "error"`; an agent could still use it. A fault while the model ran (no rule matched,
  a wrong operand, a result of a wrong type) gave `decided`. Now all of these are `error` with no `result` and no
  `why`, and the model does not run with a wrong value. A result too large for JSON is an error too.
- **The test cases run as `decide` runs them.** `decide.mjs check`, `dmn-wizard test` and the build gate evaluated
  the whole model at once, so a case could pass while `decide` gave another result (for example a decision service
  with input decisions). Now each expected value comes from `decide` of its decision. A case fails when an input
  value is not an input of the model or a field is not a field of its type. A case with an empty `expect` is
  skipped (counted as `skipped`, `<skipped>` in JUnit), not passed.
- **A value for a decision.** A key with the name of a decision (for example `"Total": 120`) was not used, with
  no word. Now `problems` says that the model makes that value.
- **The build.** It removed a file of your own in the skill folder with no word; now it stops and writes nothing
  (keep your files outside the skill folder). It also stops before it writes when a file cannot be written (a
  read-only file), when `--out` is a file, and when the `apm.yml` that is there is not a map or has a version that
  is not a version; an empty `apm.yml` counts as none. A model in UTF-16 is read. Letters such as æ, ø and ß give
  ae, o and ss in the name. A new `--name` removes the old skill only for the same model and the same decisions.
  A type that the model names and does not define gives a warning: the script does not check its values.
- **Types and schemas.** The types `integer`, `long` and `double` of Camunda models are numbers (they were not
  checked). A list type with a constraint checks the whole list. A number larger than about 1.8e308 is an error,
  not `null`. The JSON Schema of `describe` has patterns for times, dates and times and durations, `required` for
  the fields of a structure, and the types of the output columns of a table with no type.
- **Compare of test values.** A result that is a duration is compared by its value (`PT90M` is `PT1H30M`), and
  `+00:00` is `Z` for a time; a text result must still be equal. In the workbench, a `now:` with an offset or a date
  alone gives `today()` the same date as `dmn-wizard test`, on each computer.
- **The command lines.** `decide.mjs` gives exit code 2 for a decision name that the model does not have and for
  no `--decision` when the skill offers more than one, takes `--now=<time>` and the like, gives one line and the
  command for the help (not the whole help) for a wrong command line, has no stack trace for inputs nested very
  deep or a closed pipe, and normalizes all line ends of the model files for the hash check. `dmn-wizard` takes
  `--out=<file>`, `--` and values that start with `-`, gives exit code 2 for a wrong `--name`, version, `--now`,
  `--decision` or `--out` and for a missing test file, and one line, not a stack trace, for a program fault.
- **Texts.** `SKILL.md` says what to do with an error ("Do not make a result yourself"), that a note about an unused
  input is not a fault, that Windows PowerShell 5.1 needs a file for the inputs, and where a record goes (outside
  the skill folder, a folder that exists; also `needs-input` and `error`). The package `README.md` says how to
  install from a local path, update and uninstall (`apm compile --clean`). `why` keeps small numbers (`0.00004`).
  The guide [apm-package.md](docs/apm-package.md) has the JSON form of each FEEL type, the rules of `error`, of
  the check of test cases and of the clock.

## [1.17.4] - 2026-12-09

### Added

- **Engine: `readInputs(inputs)` gives `issues`**: the problems of the given values (a wrong type, a value that is
  not allowed, a field that the type does not have), as `evaluate` reports them, without evaluating
  ([engine-api.md](docs/engine-api.md)).

### Fixed

These came from a second black box test of the APM package: three other models (AML Article 19, the HUD letter
2014-02 and NIST 800-63-3 section 6) built from the npm package, 268 expected values compared (no difference), bad
inputs, a changed model, an install with APM CLI 0.40.0, and an agent that used the skills from `SKILL.md` alone.

- **`needs-input` also names the wrong values.** A case with a missing field and a misspelled one
  (`"personal saftey"`) got `needs-input` for `personal safety` and no word about the misspelled name, so an agent
  asked the user again for a value that the user gave. Now `problems` names the given values that are wrong or not
  used, for the inputs of the decision, so that one answer of the user corrects all.
- **The example of `describe` is a case of that decision.** The example was the first test case with a value for
  each input, also a case that tests another decision (for "Federation assurance level" a case with
  `federating: false`). Now it is the first such case that expects a result of the decision.
- **`SKILL.md`: the result of an error, and one file for all decisions.** An output with `"status": "error"` has a
  `result`, made with the wrong value read as null (an amount given as `"EUR 10 000"` gave "None from Article 19").
  `SKILL.md` and the guide now say not to give it. A skill with more than one decision says that one inputs file
  can serve all of them.

## [1.17.3] - 2026-12-09

### Added

- **Engine: `readInputs(inputs)`** gives the value of each input as the engine reads it (by name, id, namespace or
  nested under an import name), by the name of `inputsOf`, and the keys that no input reads
  ([engine-api.md](docs/engine-api.md)). The decision script uses it, so that a missing field is found in each form.

### Fixed

These came from a black box test of the APM package (`dmn-wizard build --target apm`): the three worked examples
built from the npm package, 635 expected values compared, bad inputs, changed files, an install with APM CLI 0.40.0,
and an agent that used the skill from `SKILL.md` alone.

- **A missing field no longer gives a decision.** A case that left out a field of a structure (for example
  `"Request": {...}` with no `amount`) was decided as if the field was null, with exit code 0, and the result could
  be another one with no word: the low-value payment of the PSD2 example was "Required" in place of "Not required".
  Now `decide.mjs` answers `needs-input`, and `needs` names the field by its path (`Request.amount`, a list item as
  `Data stores[2].name`). `null` is still a value: give it for a field that does not apply. `--allow-missing` still
  decides, and `problems` names the fields that were read as null.
- **The example of `describe` gives a clear answer.** `example` has `name` and `inputs`. An agent that gave the whole
  `example` to `decide` got `needs-input` for all inputs and no reason. Now `problems` says that `inputs` is not an
  input and that the values go at the top level. A name that no input has is now named also with `needs-input`.
  `SKILL.md` says to use `example.inputs`, to give each field, and to give `null` for a value that does not apply.
- **An inputs file in UTF-16 works.** Windows PowerShell 5.1 writes UTF-16 with `>` and `Out-File`; the script
  said "not valid JSON". It now reads UTF-16 with a byte order mark, and UTF-8 with or without one.
- **The record names each imported model.** `model.imports[].name` was missing for most imported models (a model
  of types only, or one that needs its own imports). The manifest now has the name of each one.
- **The record keeps the reason with `--explain none`.** The output has no `why` then, but the record has it.
- **The reason goes down to the tables.** A result that is a FEEL expression showed the FEEL text of the decisions
  that it reads, but not the rules of the tables under them ("Recovery strategy is Warm standby" with no RTO rule).
  The `why` lines now follow the decisions down to the tables, at most 16 lines.
- **Small faults of the script.** `decide --now <not a time>` is a wrong command line (exit code 2), as for
  `check`. A `manifest.json` that is not JSON stops the script with exit code 3 and a message, not a stack trace.
  The message for a changed `tests.json` no longer speaks of a changed model.
- **Better words for the agent.** The instruction in `AGENTS.md` says which questions the skill answers, not only
  the name of the decision. `SKILL.md` no longer writes "?." after a question, and says that the output of
  `describe` can be long.

## [1.17.2] - 2026-12-09

### Fixed

- **A long wizard sidecar no longer fails in the Copilot app.** The app refused an action call with a sidecar of
  about 100 KB ("failed upload"). Now a sidecar text of more than 25,000 characters goes in parts, one call each:
  `propose_change` and `validate_wizard` take `sidecarPart: {part, parts}` (at most 50 parts), and the workbench
  joins the parts and shows one proposal when the last part came. When the user changes the model, the tests or
  the sidecar between the parts, or the file is opened again, the proposal is refused, so that it cannot take the
  change back. `get_wizard_sidecar` gives a map of the keys
  of such a sidecar with their lines, not the whole text (`whole: true` still gives it). The skill
  `wizard-sidecar` tells the assistant to read a long sidecar by key or by lines, to change it with
  `set_sidecar` operations, and to send a new full text in parts.

## [1.17.1] - 2026-12-09

### Fixed

- **One test clock for the test cases.** A test file can have `now:` at the top: the time for `now()` and
  `today()` in all its cases. The workbench, `dmn-wizard test`, the APM build and `decide.mjs check` use it, so a
  case that passes in one passes in all. `dmn-wizard build --target apm` takes `--now` too, and the package keeps
  that time for `check` (`check --now` gives another time). Decisions of the skill do not use it. Before, the build
  and `check` used the time of the run and refused `--now`. A model that uses `now()` or `today()` with no test
  time gets a warning at the build.
- **No old report after an error.** When `dmn-wizard test` cannot run the tests (the test file is not valid, for
  example), `--out` now gets an error report (JUnit: one `<error>`). Before, the file of an earlier green run
  stayed, and a CI step could publish it.
- **The record names the imported models.** A decision record of a model with imports has the SHA-256 of each
  imported model (`model.imports`), not only of the main model.

## [1.17.0] - 2026-12-09

### Added

- **A DMN model as an APM package.** `dmn-wizard build model.dmn --target apm` writes an APM package (Agent
  Package Manager) with one skill. The script of the skill (`scripts/decide.mjs`) holds the engine and makes the
  decisions of the model: an agent such as GitHub Copilot, Claude Code or Codex gives the inputs as JSON and gets
  the result, the rule that gave it with the notes of that rule, and the inputs that are still missing. The same
  inputs give the same result. The script needs Node.js and nothing more, and it refuses a model file that was
  changed after the build. `--record` keeps each decision as a JSON line with the SHA-256 of the model. The build
  runs the test cases of the model and writes nothing when one fails. The guide is `docs/apm-package.md`.
- **`dmn-wizard test`** runs the test cases of a model without the workbench, with a report as text, JSON or
  JUnit XML for a CI system.

### Changed

- The file `compile.mjs` of `dmn-wizard` has no spaces and line breaks of the sources (720 KB, was 870 KB), so
  that each file of the Copilot extension stays well below the limit of the Copilot app.

## [1.16.1] - 2026-12-08

### Changed

- **The Look tab says where the wide navigation styles are.** In the layouts Focus and Document, the row Steps (or
  Route outline) now says that Tabs, Columns, Overview and At the left (or Board, Band and At the left) are choices
  of the layout Card. Before, these styles were not in the list there, with no word why.

## [1.16.0] - 2026-12-08

### Added

- **Wizards for Confluence Cloud.** A build with `target: "confluence"` (`dmn-wizard build --target confluence`,
  or `build_wizard` with `target`) runs in the Confluence macro HTML Just Add+, with the source "Type your own".
  The file has no security policy tag (the macro must add its own script that sets the height of the frame), no
  Submit and no Print, and the page does not take the full height of the window. The guide
  `docs/wizard-confluence.md` tells how to put the wizard in a page and how to keep the results.
- **The button "Copy for Confluence"** (`export.explicitActions: [copy-confluence]`). It copies the record as a
  table with two columns. Paste it into the Content properties macro (Page Properties) of a Confluence page,
  and a Content properties report collects the records of all pages. A build for Confluence adds the button. It
  works in other builds too.

### Fixed

- **No raw control characters in a built wizard.** Some texts of the engine had the character U+0001 in the
  scripts. A browser does not mind, but a page store in XML (Confluence) refused the file. The characters are
  now written as `\u0001`. The wizard works as before.

## [1.15.0] - 2026-12-08

### Added

- **Narrow wizards get one button for the navigation.** The wizard now measures its own width (in a frame, the
  width of the frame), not the width of the screen. In a wizard less than 480 pixels wide (Teams on a phone, the
  Teams meeting panel, a narrow SharePoint column), the step bar or the outline is one button above the card. It
  shows where the user is ("Amount · Step 1 of 6", or the part and the number of answers) and opens the outline
  from the bottom; a form with more than 10 steps shows one line that fills up in place of a dot for each step.
  The route dialog of the focus layout also comes from the bottom there.
- **`look.fields`** (form mode): `columns` (default) puts short fields two in a row when the card is wide enough;
  a one-line text joins them from a card of 700 pixels. `single` gives each field a row of its own. The Look tab
  has it in the group Page.
- **Three new styles for the steps of a form** (`navigation.style`). `tabs` (the new default) shows each step as
  a tab above the card, with what was entered; when the tabs do not fit, they scroll and the tab on the page stays
  in view. `columns` shows the steps that are done as narrow columns at the left of the card, with their answers
  and "Change", and the steps to come as narrow bars at the right; when the card would get less than 600 pixels,
  the oldest columns become thin bars. Below 720 pixels, or when the thin bars leave less than 360 pixels for the
  card, columns show as the rows of the document layout.
  `overview` starts with a page of tiles: the user fills in the steps in any order, and the result opens when all
  steps are done. The Look tab has the new styles. The check warns about `columns` in a form with 8 steps or more.
- **Two new styles for the route of a guided wizard** (`navigation.style`). `board` (the new default) shows the
  parts of the route as columns above the question, each with its state and its answers (4, then "2 more"); a
  design is a group in its column, and a click on an answer goes back to it. The question gets the full width,
  and with `look.help: panel` the help is at its right from 1080 pixels. Below 1080 pixels the board is the band.
  `band` shows the parts as one row above the question, and the answers of one part as chips under it; a click on
  a part shows its answers. Below 720 pixels the parts scroll sideways. The board and the band show the answer
  that the model uses when it asked the same question again. The Look tab has the new styles.

### Changed

- **`navigation.style: steps` of a form is now `tabs`**, and a long form no longer gets the outline by itself.
  The check says to use `tabs` in place of `steps`. Use `outline` to keep the outline.
- **The worked examples use the new styles:** the EU bank workload placement uses `columns`, and the AWS
  disaster recovery plan uses `overview`. Both use the card layout now. PSD2 and the travel claim use the route
  board (the default). The report delivery example keeps the outline (`style: outline`): it suits many designs
  and the hub.
- **A guided wizard shows the route board by default**, not the outline at the left. Use `style: outline` to
  keep the outline.
- **The document layout of a form uses the width.** The card and the rows are up to 1120 pixels wide (before:
  800). A step that is done is a row with its title, what was entered and "Change" in one line; in a narrow
  wizard what was entered is under the title. A step to come shows what it needs, in two lines at most.
- **The help panel of a guided wizard follows the width of the wizard**, not the width of the screen (1280
  pixels or more, as before).

## [1.14.1] - 2026-12-08

### Fixed

- **The route outline of a guided wizard shows the answer that the model uses.** When the model asks the same
  question again after an answer (for example, the travel claim example asks for the total again after 0 EUR),
  the line of a closed part showed the first answer. Now it shows the later answer. The open part still has both
  answers in their order: the first one is struck through, and a click on it goes back to it, as before. Answers
  to the same question about different loop items or designs never replace each other.
- **"Show it" in a narrow Wizard view.** When the preview and the sidecar take turns (a narrow view), a key of
  another page (from the cursor of the sidecar, or from `select {sidecarPath}` of the assistant) gave its note
  with *Show it* in the hidden preview. Now the note is in the pane on the screen. *Show it* (and "Show in the
  preview" of the right-click menu) shows the preview first and then goes to the place. The cursor on a key of
  the page that the preview shows no longer gives the wrong note about a condition (showIf) there.

## [1.14.0] - 2026-12-08

### Added

- **More settings in the Look tab of the Wizard view.** The new group "Navigation" sets where the steps of a
  form or the route of a guided wizard show (`navigation.style`), and the text above the title
  (`navigation.progress`). Its choices fit the mode and the layout: for example, in the focus layout the steps
  are behind a button or not there at all. The group "Page" sets the language of the built-in words
  (`language`), and the new group "Result page" turns the Print button on or off (`print` in
  `export.explicitActions`; Submit and its setting stay). A key that the tab adds at the top of the sidecar
  gets an empty line before it, as the other keys have.

### Changed

- **`navigation.style: none` in the document layout of a form** takes away the lines of the steps to come
  under the card. The page then shows the steps that are done and the step that is open. Before, a style had
  no effect in the document layout. The check still warns about `steps` and `outline` there, and about any
  style in the document layout of a guided wizard.

## [1.13.1] - 2026-12-08

### Added

- **A third worked example: EU bank workload placement** (`examples/eu-bank-workload-placement`). Where each
  component of one workload runs (AWS, Azure, the private cloud of the bank or the mainframe), with which
  recovery pattern, and the full recovery time and data loss of each business service. The policy of the bank is
  fictional; real texts (BRRD, DORA, recovery guides of AWS, Azure and IBM) give terminology only. The root model
  imports five models of its folder (types, recovery policy, catalogue, eligibility, planning). It searches every
  complete plan, up to 20 000, and ranks the plans by fixed rules. 53 test cases, a form wizard with five steps
  that works with no network, the documentation export and a clause list.
- The web page shows the new example in the part "Examples", with its wizard, its document and its download.
- The test of the worked examples loads the imported models of an example, checks each imported model, and
  empties the list of imported models after each example. The browser test of the wizard runs the new example.

### Changed

- The link check of the examples (`npm run check:links`) shows an address of a site that first asks for a check
  for persons (Cloudflare) as "not checked", as it does for EUR-Lex.

### Fixed

- **"Save as HTML file" works for a model whose sources link to the web.** The Export dialog did not save
  the documentation of such a model, for example the AWS disaster recovery example: the host refused the
  page with "the element <a>". Now the saved page keeps the links of the sources. The host takes a link
  only to an `https:` address, with no attribute that acts. In the page and in "Copy formatted", another
  address (for example `http:`) is shown as text under the source, not as a link.

## [1.13.0] - 2026-12-08

### Added

- **Find a part of the wizard preview in the sidecar, and back.** Click a text in the preview of the
  Wizard view: the sidecar marks the lines of its key, and a small tool bar opens above the text. Hold Alt
  to pick an answer or a button (a plain click still answers), and Shift to pick more than one part. The
  tool bar shows the line and the key, and has **Improve**, **Shorter** and **Ask…** for the assistant: the
  request gets the text on the screen, the key and the lines of each part, and the answers that lead to the
  page. **⋯** has **Copy reference** and **Add to the sidecar** (for a text that has no key yet). A right
  click opens the same tools, in the preview and in the sidecar text.
- **The preview follows the cursor of the sidecar.** With "Follow the cursor" on (the default), the preview
  marks the part of the key at the cursor. It never changes your answers or the page: a test of the wizard
  in the preview goes on as before. When the page does not show the key, **Show it** goes to a page that
  shows it, on your route or on an example route that the workbench finds. "Back to my answers" brings your
  answers back.
- **The assistant knows what you picked in the Wizard view.** `get_selection` gives the page of the
  preview, the picked parts (each with its sidecar path, its text on the screen and its numbered lines),
  the answers that lead to the page, and the key at the cursor of the sidecar text. In ChatGPT and Claude,
  the picked parts go into the context of the chat, so "this text" in your next message points to them.
- **`select {sidecarPath}`** lets the assistant show you a key of the sidecar: the Wizard view marks its
  lines and picks its part in the preview. It never changes your answers or the page; when the page does
  not show the key, the note with **Show it** appears.
- **`get_wizard_sidecar {path}` or `{lines}`** gives only one key or some lines, with their numbers and the
  problems on them, and the answer has `lineCount`.

### Changed

- A request about the wizard no longer cuts a long sidecar at 12,000 characters. A long sidecar goes as a
  map of its keys with their lines, with the numbered lines of the picked parts and of the key at the
  cursor. A request about picked parts always gets the map, because it has the lines of its parts.

### Not changed

- The built HTML file is the same as before: the marks are only in the preview of the workbench.

### Fixed

- **Windows: the workbench keeps the layout when another program reads its file.** The desktop app and the
  Copilot canvas keep the layout of the tiles in a file of the user. On Windows, a virus scanner can hold that file
  for a moment after each write, and the next write then failed with an error (status 500 in the page). The write
  now tries again for a short time. The settings file of the desktop app gets the same fix.
- **The assistant sees a click of the user at once.** The page sends its state to the host 0.2 seconds after a
  change. An action of the assistant in that time (for example `create_model` right after a click on Accept)
  could answer before it, and the next `get_model_summary` then said "no unsaved changes". The page now sends a
  waiting change before it answers an action.

## [1.12.2] - 2026-12-08

### Changed

- **Official marks for Copilot and ChatGPT.** The buttons and menus that ask the assistant show GitHub's
  own Copilot icon (Octicons) in the Copilot app, and the OpenAI Blossom in the ChatGPT and Codex app, in
  place of our own drawings. The Blossom is black in the light theme and white in the dark theme, as
  OpenAI's guidelines ask. Claude keeps the neutral chat mark: Anthropic lets others use its marks only
  with its written approval. [docs/brand-marks.md](docs/brand-marks.md) gives the sources and the terms.

## [1.12.1] - 2026-12-08

### Fixed

- **Windows: the ChatGPT desktop app can uninstall and upgrade the plugin while it runs.** Codex starts the
  plugin server in the plugin folder, and Windows does not remove a folder that a process uses as its working
  folder. So "Uninstall" and the removal of the marketplace failed ("Failed to uninstall plugin"), and an
  Upgrade left the folder of the old version in the Codex cache. The server now leaves that folder when it
  starts. The Claude extension (.mcpb) has the same server and gets the same fix.

## [1.12.0] - 2026-12-08

Codex and the ChatGPT desktop app install the plugin from GitHub, as Copilot and Claude do.

### Added

- **Install the Codex plugin from GitHub.** The repository is now a Codex plugin marketplace too:
  `.agents/plugins/marketplace.json` points to the built plugin in `codex-plugin`. Run
  `codex plugin marketplace add ThomasRohde/dmn-workbench` and `codex plugin add dmn-workbench@dmn-workbench`,
  or add the marketplace `ThomasRohde/dmn-workbench` in the app (Customize, Plugins, Add, "Add a
  marketplace"). You need no ZIP and no build. `codex plugin marketplace upgrade dmn-workbench`, or Upgrade
  in the app, gets the next release. The plugin guide says how to switch an install from the ZIP to GitHub:
  your models and Recent models stay. Copilot, Claude and Codex all use the default branch. Before, Codex
  read the Claude catalog of the repository and gave only the skills.
- **A check of the Codex catalog** (`npm run check:codex-marketplace`): it fails when the catalog points to a
  missing plugin folder or to a plugin that misses a file. CI also installs the plugin with the real Codex CLI
  from the checkout and from the release ZIP, starts its server and opens a model.

## [1.11.0] - 2026-12-08

This is the fifth and last part of the richer wizard look and sidecar: guided wizards for any model.

### Added

- **The layout `conversation`** (`look.layout: conversation`) for guided wizards: the questions and the
  answers so far are a log, as in a chat, and the question card comes after it. "Change" at an answer
  goes back to its question. The Look tab of the Wizard view has it as "Chat". A form shows as with
  `card`, and the check gives a warning.
- **The hub of the designs**: `navigation.parts[].repeat.display: hub` on the part that adds the designs. The
  question that adds a design shows the designs so far as cards (status, answers, checks met, and Change),
  the options of the model as cards to add one more, and "No further designs" as the main button. With a
  hub, the page asks before a changed answer removes later answers ("This change removes the 5 later
  answers. It also removes File export (c1).") in the language of the wizard. The report example uses it.
- **Typed answers in a guided wizard**: four new values of `control`. `yesno` gives the answers Yes and No in
  the language of the wizard and binds `true` or `false`. `number`, `date` and `text` give a box where the
  user writes the answer: a number (with `unit`, `min` and `max`; the user can write `1250.50` or
  `1250,50`), a date (with `min` and `max`) or a text (one line, or more with `multiline: true`). The
  page checks the value before it goes on and says what is wrong in the language of the wizard. Other
  answers such as "Not sure yet" go in `extraChoices`. The outline, the record and the Submit message
  show the value. The check knows the new keys, and the route walk tries sample values. With the contract
  `basic`, the model can ask a question again with a `reason`: the page shows its text above the answers.
  The travel claim example asks for the first day of the trip, the total and the purpose.
- **Guided wizards for any model**: the new key `model.contract: basic`. The intake decision returns only
  `action`, `question` and `modelVersion` (and, if it wants, `progress` and a `reason` code for the
  result page). It needs no designs, checks, `validation` or `placementApproval`. A question that the
  model asks for each item of a list (for example each cost of a trip) gets the item in `question.item`:
  the title shows it with `{item}`, `itemLabels` gives its label, and the binding `setMapValue` writes the
  answer into a map by item. The new example `travel-claim` shows it. The check explains the keys and
  bindings that belong to the other contract (`review`, the default).
- **A description on a form choice**: a choice of a form field can have `description`, a second line under
  the label, as a guided choice has. It shows with radio buttons and the displays `list`, `cards` and
  `tiles`. Before, the cards of a form showed only the label.
- **JSON Schema of the sidecar**: `docs/schemas/wizard-sidecar.schema.json`, also on the web page at
  `https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json`. An editor with a YAML
  extension (for example VS Code with the YAML extension of Red Hat) gives completion, help on hover and
  marks wrong values for both modes. "Create sidecar" puts the line
  `# yaml-language-server: $schema=…` at the top of a new sidecar. The workbench makes the schema from the
  same description of the format as its own completion, and a test keeps the file up to date.
- **Examples with the new keys**: the examples use the keys of the richer wizard look. The PSD2 example
  has parts in its route outline and quotes of the regulation, word for word. The AWS example is one page
  (layout `document`) with sections, notes, tips, `showIf`, a glossary and cards with icons. The loan
  example has descriptions on choices, the report example has segments and cards with icons, the fleet
  example has sections, segments and a glossary. Each example starts with the line of the JSON Schema.
- **Which key for which need**: the skill `wizard-sidecar` and `docs/wizard-sidecar.md` start with a table
  that gives, for each need of a user, the key and a short example: route parts, tips, a glossary,
  displays with icons and descriptions, blocks, `showIf`, the look, the language, Submit, the contract
  `basic` and the line of the JSON Schema. The skill also says the values of `navigation.progress`, the key
  `language`, the `picture` block and the `description` of a form choice. The prompt "Write the wizard of
  the model" and the action `get_wizard_sidecar` tell the assistant to use the skill. This is the same in
  each host (Copilot, the Claude and ChatGPT apps, the desktop app), because they share the skills.
- `export.submit.timeoutMs` is in the completion of the workbench, the reference of `get_wizard_sidecar`
  and the JSON Schema. A test now checks that each key that the wizard check knows is in that description.

### Changed

- A guided sidecar needs only `presentation.title`. The other texts (`intro`, `disclaimer`, `whyTitle`,
  `sourceLabel`, `conditionsTitle`, `helpDisclosure`, `back`, `restart`) are optional: the defaults come
  from the language of the wizard. `why`, `source` and `help` of a question are optional too.

### Fixed

- The completion and the help of the sidecar editor did not know where the cursor was in a list entry that
  is a one-line map, for example `- {title: Scope, stages: [Scope]}`.
- A form step showed "Fill in this field" at each empty required field as soon as the user came to it with
  Next. Now a step shows its problems only after Next on that step.
- **A numbered list keeps its first number**: a text that starts with "2." (for example a quote of
  paragraph 2 of an article) showed "1." in the wizard and in the record. Now it shows "2.".
- The Wizard view in the ChatGPT and Claude apps shows the logo, the pictures and the picture icons of
  the sidecar. Before, it showed only their file names (the built file had the pictures).

## [1.10.0] - 2026-12-08

This is the fourth part of the richer wizard look and sidecar: look and choices.

### Added

- **Theme of a wizard**: the new key `look.theme` sets `mode` (`light`, `dark`, or `auto` to follow the
  system of the user), `accent` (the colour of the main button, the links and the selected option; the
  check refuses a colour that white text cannot be read on, below 4.5 to 1), `surface` (`sand` or
  `white`), `corners` (0 to 16 pixels) and `font` (font names before the default fonts). A printed record
  stays light. The check says why `accent: #0077A4` without quotes is empty (in YAML, `#` starts a comment).
- **Density**: `look.density: compact` gives less room around the questions and the fields, for long forms.
- **More ways to show choices**: the new key `display` on a guided question or a form field shows the
  choices as `cards`, `tiles`, `chips`, `segments` or a `dropdown` (default `list`). A display that does
  not fit the choices (for example tiles for more than 8 choices) shows as a list, and the check warns.
  A question with more answers shows the options of the model as chips, cards or tiles.
- **Icons**: a choice can have `icon`, the name of one of 76 built-in line icons (for example `globe`,
  `card`, `contactless`, `bank`, `team`). The icons are drawn in the wizard file: no files, no network.
- **Pictures and a logo**: `look.logo` shows a logo above the title, the new block `picture` shows a
  picture on a page (with `alt`, which is necessary, and `caption`), and an `icon` can be a picture file.
  The files are next to the sidecar (PNG, SVG, JPEG, WebP or GIF, at most 512 KB each and 2 MB together).
  The build checks that the content fits the extension, refuses a link out of the folder, and puts each
  file into the HTML file, so the wizard still needs no network. The compiler has a new input `images`.
- **Layouts**: the new key `look.layout` sets `card` (default), `focus` or `document`. `focus` shows one
  question or step, large, in the middle, with the route behind a button in the header (a dialog; Escape
  closes it): for phones and kiosks. `document` shows all parts on one long page: a part that is done is
  one line, and a click goes back to it; the question card is in its part: for forms that people print.
- **Look tab** in the Wizard view: above the sidecar, `Text` or `Look`. Look sets the layout, the place of
  the help, the density, the mode, the accent colour (with the contrast of white text on it), the surface,
  the corners, the font names and the logo with buttons and fields. Each change goes into the sidecar
  text, and the preview shows it with the answers it had. A default value is not written.

### Fixed

- A choice label such as "Self-employed" no longer breaks inside the word on a narrow screen.

## [1.9.0] - 2026-12-08

This is the third part of the richer wizard look and sidecar: pages for forms.

### Added

- **Pages of a form**: a step of the sidecar can show more than one input with the new key `inputs`
  (for example `[Loan request, Applicant]`), each with a heading. A field key of such a step starts with
  the name of the input: `Applicant.employment`. With the new key `only`, a step shows some fields of an
  input, so a large input can be on more steps (`only: [vehicles]`, then `only: [drivers]`). The check
  warns about a field that is on no step, and the editor completes the names.
- **Blocks on a page**: the new key `blocks` puts sections, notes, texts and quotes on a step of a form,
  in order. A `section` is a heading with the fields in its `fields`; the fields that no section names
  come after the blocks. A `note` is a short text in a box, with `tone` `info`, `caution` or `positive`.
  A `quote` shows the words of a policy with its `source`. A guided question can have notes, texts and
  quotes too, above its options or below them (`place`). The texts can use Markdown and the glossary.
  The check reports a field that is not on the step, a nested field and a field in two sections; the
  editor completes the keys and the field names, and a rename in the model changes them.
- **Show a field only when it applies**: the new key `showIf` on a field or a block of a form step is a
  FEEL condition on the answers, for example `employment = "Self-employed"`. The field or block shows
  only while it is true, and it shows or hides at once when the user changes an answer. A hidden field
  sends null to the model, is not in the record or the Submit message, and is not required. The check
  reads each condition with the engine, and a rename in the model changes the names in it.
- **Engine**: `evaluateFeel` and `evaluateUnaryTests` take `options.names`, more names that the text can
  use. A name with spaces of a value that is null now (`Applicant.credit score`) is then one name. The new
  function `unknownNamesInFeel` finds the names that are not known without a run, also in a branch that a
  run skips; the check of a `showIf` uses it.
- **The outline of a long form**: a form with more than 5 steps shows its steps at the left of the card,
  as a guided wizard does (`navigation.style: outline`; `steps` keeps the bar). A step that is done shows
  what was entered and goes back to it; the step on the page lists its sections, and a click goes to the
  section. On a narrow screen the outline is a closed button above the card.

### Fixed

- The rows of the route outline in a guided wizard had the spacing of the rows of a table in a form.

## [1.8.0] - 2026-12-07

This is the second part of the richer wizard look and sidecar: help where the user needs it.

### Added

- **"?" tips** in a wizard: the new key `tip` puts a "?" button next to a guided question, a choice or a
  result, and next to a form step, a field, a choice with radio buttons or a result value. A click, a
  tap, Enter or Space opens the tip; Escape, a click outside or × closes it. The tip floats next to the
  "?" and does not cover what it explains. A screen reader reads it.
- A tip can use a small part of Markdown: bold, italic, lists, line breaks and links. A link opens in a
  new tab. In a sandboxed frame that cannot open one (Teams, SharePoint), the tip shows the address and a
  Copy button. A link that does not start with `https://`, `http://` or `mailto:` gives a warning.
- **A glossary**: the new key `glossary` (both modes) gives terms and their meaning, with a source and
  other forms (`also`). The page marks a term with a dotted line the first time it is on a page, and a
  click shows the meaning in a tip.
- The help texts can use the same small part of Markdown as a tip: the intro, "Why we ask", the help, the
  conditions and details of a guided question, the next step of a result, and the intro of a form step,
  the help of a field and the message of a result.
- **Where the help goes**: the new key `look.help`. `inline` (default) keeps the help in the page. `tips`
  puts "Why we ask" of a guided question into the tip of its title, and the help of a form field into
  the tip of the field. `panel` (guided mode) shows "Why we ask", "Before you answer" and the details
  in a panel at the right of the question on a screen that is 1280 pixels wide or more. The PSD2
  example uses the panel.
- The column of a row editor shows the help of its field in its "?" tip.

## [1.7.1] - 2026-12-07

### Changed

- **The command and package `dmn-wizard` is on npm**: `npm install dmn-wizard`, or `npx dmn-wizard build model.dmn`.
  Version 1.7.0 was published by hand. From this version on, the release publishes it with npm trusted
  publishing (no token). When the trusted publisher of the package allows only staged publishing, the
  release stages the version, and the owner approves it on npmjs.com.
- The web page is built again after a release also when the npm step fails, so it links the files of the
  newest release.

## [1.7.0] - 2026-12-07

This is the first part of the richer wizard look and sidecar: navigation for long routes and loops.

### Changed

- **A route outline in place of the step bar.** A guided wizard showed "Step 4 of 5" when 18 of 24
  answers were given, because the bar counted the `stage` names, not the questions. A list of answers
  and a route map with fixed nodes were below. Now a route outline at the left of the question shows the
  parts of the route, a group for each design with its checks, and a line for each answer. Each line
  shows its state: done, the question on the page, not needed, or later. A group shows when a design
  failed a check. You can open and close a part, and go back to an answer from its line. On a narrow
  screen, the outline is a button above the question. In print, the outline comes after the record.
- **`routeMap.title`, `routeMap.boundary`, `routeMap.nodes` and `mapSection` are not used now.** The
  check gives a warning for them. The outline takes its parts from `stage` and its notes from `trace`.

### Added

- **A question title can name the design and the check.** In a loop, the report example showed the
  same title "Can this design meet the check?" 12 times. A `title` or `mapLabel` of a guided question
  can now have `{design}` and `{check}`: "Can the {design} meet the check “{check}”?" shows "Can the
  File export (c1) meet the check “Delivery window”?". When the title names the design or the check, the
  page does not show it again below the title, and the record does not add it in brackets. The check
  gives a warning for another name in braces, and for `{design}` or `{check}` in a question that has no
  design or check.
- **The key `navigation` in a guided sidecar.** All its keys are optional:
  - `style`: `outline` (default) or `none` (the question in one column, with no outline).
  - `progress`, the text above the question: `parts` (default, "Designs · File export (c1)"),
    `answers` ("14 answers so far"), `model` ("About 9 questions left", from the model) or `none`.
  - `parts`: your own parts of the outline, each with a `title` and its `stages`.
  - `repeat.title` on the part that adds the designs: the name of each design, with `{kind}` and
    `{id}`. The name shows in the outline, above the question, in `{design}`, in the options and in the
    record.
- **Progress from the model.** With `navigation.progress: model`, the intake decision can return
  `progress: {remaining: 9}`. The wizard shows "About 9 questions left", and "Probably the last
  question" for 1.
- **The key `navigation` in a form sidecar**: `style: steps | none` (the step bar) and
  `progress: steps | none` (the text "Step 2 of 3").
- New built-in words for these texts in English, Danish, Swedish, Norwegian and German.

## [1.6.0] - 2026-12-07

### Changed

- **The same files give the same wizard file.** The build time in a built wizard (`meta.builtAt`) was the
  time of the build, so each build gave another file. It is now the newest change time of the model file
  and the sidecar file. "Build HTML file", `build_wizard` and `compileWizard` all do this. To get the old
  behaviour, give `builtAt: 'now'` to `compileWizard` (`--built-at now` on the command line). `none` gives
  a file with no build time.

### Added

- **A proposal that waits stays when the workbench closes.** When you close the canvas or the app while a
  proposal waits, the proposal is there again when the model opens. This works when the files of the model
  are the same as when the proposal was made. If they changed, the workbench says so and asks you to ask
  for the change again. A proposal is not kept when the model had unsaved changes, or when it is larger
  than about 150 KB.
- **"Accepted" is not "saved", and the workbench says so.** After Accept, a bar says "Accepted, not saved
  yet" with a Save button, until you save. The new button **Accept and save** does the two steps in one.
  `get_proposal_status` has `unsavedChanges`, and a note for the assistant when an accepted proposal is
  not in the files yet (`build_wizard` reads the saved files).
- **A document for the page that embeds a wizard**: [docs/wizard-embedding.md](docs/wizard-embedding.md).
  It says which sandbox flags the frame needs (`allow-scripts` only), what the wizard turns off in a
  sandboxed frame (print, download, the clipboard), how the parent page gets the result (check
  `event.source`, because the origin of the frame is "null"), and how the two Content-Security-Policies
  work together.

- **The wizard compiler is a public interface, with a command and an npm package.** `compileWizard` builds a
  wizard from a DMN file and its sidecar without the workbench. Its input and its result are now a promise
  of version 1.x, with a version of their own (`COMPILER_API_VERSION` is 1). The new command `dmn-wizard`
  does the same on the command line: `dmn-wizard build model.dmn [--sidecar x.yaml] [--out x.html]`, and
  `dmn-wizard check`. Both are in the npm package `dmn-wizard`, in the file `dmn-wizard-<version>.tgz` of
  each release, and in the folder of the Copilot extension (`wizard/cli.mjs`, `wizard/compile.mjs`). The
  reference is [docs/wizard-compiler.md](docs/wizard-compiler.md), and
  [docs/stability.md](docs/stability.md) says what is promised.

- **More in the Submit message of a wizard.** The message has two new parts. `fields` gives the type and the
  label of each input and each decision: `number`, `string`, `boolean`, a date or time, `choice` with the
  allowed values, `structure` with its fields, or a list of these, and the label of the sidecar. So the page
  that saves the result can make the right columns with the right titles. `about` gives the name and the
  namespace of the model, `model.version` of the sidecar, the DMN Workbench version, the engine version and
  the build time. The fields of before did not change, and `version` is still 1.
- **A JSON Schema of the Submit message and of its answer**: `docs/schemas/wizard-submit.schema.json` and
  `wizard-submitted.schema.json`. The web page serves them at their `$id`.
- **`export.submit.timeoutMs`** in the sidecar: how long the wizard waits for the answer of the parent page
  (1000 to 600000 milliseconds, default 15000). Before, the wait was always 15 seconds.

- **Sidecar values for one build.** The Submit target of a wizard depends on where it is published.
  `compileWizard` takes `sidecarOverrides`, a map that is merged into the sidecar before the check
  (`--overrides` on the command line, `sidecarOverrides` of `build_wizard`). A map is merged key by key, a
  list replaces, and `null` removes a key. The sidecar file does not change.

- **A wizard build without inline scripts.** SharePoint Online blocks every inline script, also in a frame
  that gets its content from `srcdoc`. `build_wizard` with `scripts: "external"` (and `compileWizard`, and
  `--scripts external` on the command line) writes the engine and the wizard program as two files next to
  the HTML file: `dmn-wizard-engine.<hash>.js` and `dmn-wizard-runtime.<hash>.js`. The name has a hash of
  the content. `scriptBaseUrl` is the address of the folder that will hold them: the HTML file loads the
  scripts from there, and its Content-Security-Policy allows exactly these two files. A placeholder such
  as `__SCRIPT_BASE__` is written as it is, for a later replace. The data of the wizard stays in the HTML
  file. The new document [docs/wizard-embedding.md](docs/wizard-embedding.md) describes it. The preview of
  the workbench shows such a build with inline scripts.

## [1.5.1] - 2026-12-07

A guided wizard does not stop on an empty list of options.

### Fixed

- **Guided wizard: `optionIds: []` with a question that has fixed choices.** When the model sent an empty
  `optionIds` list for a question with `choices` and no `choicesFrom`, the wizard stopped with "the model sent
  optionIds ... but the sidecar does not take them". An empty list offers no options, so the wizard now
  shows the fixed choices, as it does when there is no list. A list with options is still refused for such a
  question, and the message now names the options.

### Changed

- **The wizard check finds questions that do not fit before a user does.** `validate_wizard`, `build_wizard`
  and the Wizard view checked only the first question. Now the check also walks the routes: it gives each
  option as the answer, one at a time, up to 100 evaluations of the model. A later question that does not fit
  the sidecar gives a warning that names the answers that lead to it. The warning does not stop the build.
- `docs/wizard-sidecar.md` states the rule for `optionIds` and `choicesFrom`.

## [1.5.0] - 2026-12-07

The assistant can describe a model for executives.

### Added

- **A skill that describes the open model for executives: `executive-description`.** Ask the assistant to
  describe the model for the board or for senior managers. It reads the full model with the actions and writes
  complete prose in British English, in the style of ASD-STE100 Simplified Technical English: what the model
  decides, what it must know, how it decides, where the rules come from, the assumptions, how the model is
  checked, and the points that need an owner. It uses no DMN words and changes nothing in the model. The
  Copilot plugin, the Claude plugin and the MCP server (thus the desktop app, the ChatGPT plugin and the
  Claude extension) have it. A sample is in `examples/psd2-sca-exemptions/executive-description.md`.

## [1.4.0] - 2026-12-07

The workbench now supports the Claude desktop app, as a preview (see `docs/stability.md` and
`docs/claude-desktop.md`).

### Added

- Claude desktop preview: an extension for the Claude desktop app, as one `.mcpb` file in each release. A
  double-click installs it. The workbench opens in the chat (ask Claude to open DMN Workbench), also in full
  screen, with the same functions as the ChatGPT plugin: open a model from a folder, change and save the model,
  the tests and the wizard sidecar, Export, the live wizard, "Build HTML file", Preview, Ask, and proposals of
  Claude that you accept or reject. It is a preview, as the ChatGPT plugin is.
- Claude desktop preview: the page asks for full screen when it opens, because the Claude desktop app shows a
  page as a small card first. The Claude desktop app puts a request of "Ask Claude" into the chat input and
  does not send it: the workbench says so, and you press Enter there.
- A Claude plugin with the six skills. The repository is a plugin marketplace for Claude too
  (`.claude-plugin/marketplace.json`, folder `claude-plugin`).

### Changed

- The package of the chat hosts has the name `packages/host-chat` (before: `packages/host-chatgpt`). It builds
  the ChatGPT plugin and the Claude extension from the same server and the same page.

## [1.3.0] - 2026-12-06

The plugin for the ChatGPT desktop app now has the functions of the Copilot canvas and the desktop app. It
stays a preview (see `docs/stability.md`). Version 1.2.3 got no release of its own: its changes are in
this release.

### Added

- ChatGPT desktop preview: the tests and the wizard sidecar of a model can be changed and are saved, as in the
  Copilot canvas and the desktop app. This includes "Save as test case" in the Wizard view, a new or removed
  sidecar, and proposals of the assistant that change test cases or the sidecar (`propose_test_cases`, and
  `propose_change` with test or sidecar operations). A file that another program changed is not replaced.
- ChatGPT desktop preview: a model can import the models that are in its folder.
- ChatGPT desktop preview: Export writes the diagram and the documentation next to the model.
- ChatGPT desktop preview: "Go to" lists the other models of the folder and makes a new model there. The
  assistant can list, open and make models of that folder (`list_models`, `open_file`, `create_model`) and
  build the HTML file of the wizard (`build_wizard`).
- ChatGPT desktop preview: "Preview" of a built wizard. It opens the wizard in a stand-in host page in your
  browser, as in the other hosts. The assistant can open it too (`preview_wizard`). A small server of the
  plugin gives the page to the browser, on this computer only.
- ChatGPT desktop preview: when another program changes the model, the tests or the sidecar, the editor reads
  the file again. With changes of your own it asks first. After "Keep my version", Save replaces the file.

### Fixed

- "New model" (in "Go to" and on the start page) did nothing in a chat app that shows the page in a frame
  without forms. The button and the Enter key work there now.

## [1.2.3] - 2026-12-06

Version 1.2.2 was not released. A test build had that number, and the ChatGPT app keeps the page of a
plugin for each version number, so the release got the next number.

### Added

- ChatGPT desktop preview: the Wizard view shows the live wizard next to the sidecar, as the Copilot canvas
  and the desktop app do. Before, it showed only the YAML of the sidecar, because the plugin is one HTML
  file and the wizard needs a page of its own. That page is now inside the one file. The sidecar stays
  read-only there. If the app does not permit the frame of the wizard, the view says so.
- ChatGPT desktop preview: "Build HTML file" in the Wizard view. The plugin writes `<name>.wizard.html`
  next to the model, from the saved model and sidecar, and "Open the file" opens it in your browser. A
  model that the model imports must be in the same folder. The plugin has no "Preview" in a stand-in
  host page: use the Copilot canvas or the desktop app for that.

### Fixed

- The AWS disaster recovery example: AWS changed the addresses of the pages of its framework, so links to
  the best practices did not open the page. Each link now goes to the new address of the page in the AWS
  Well-Architected Framework. A new check opens each web address of the examples when an example changes,
  and one time each week.

## [1.2.1] - 2026-12-06

### Fixed

- ChatGPT desktop preview: the button "Open" of "Open model" did nothing in the ChatGPT app, so a folder or a
  file that you typed could not be opened. The app shows the page in a frame that does not permit a form.
  The button and the Enter key work there now.

## [1.2.0] - 2026-12-06

### Added

- A plugin for the ChatGPT desktop app, as a preview. It opens a local DMN file in the workbench inside the
  app. ChatGPT can read the model with the changes that are not saved, explain a selection and propose a
  change. You accept or reject the proposal, and then you save. In this host the tests file and the wizard
  sidecar are read-only, and it has no wizard build, no imports from the workspace and no export. The
  preview is not part of the promise of [stability.md](docs/stability.md): a later version can change it
  or remove it. The release has the file `dmn-workbench-chatgpt-v1.2.0.zip`.

## [1.1.1] - 2026-12-06

### Fixed

- A rename on the Map or in the title of Focus, ended with Enter, was two undo steps. It is one step now.
- A box of a boxed "for", "some" or "every" now has the yellow line of a type warning for the item: the
  editor reads the type of the item from the list in "In". An entry of a context with no declared type
  gets its type from its own FEEL text in the same way. Before, the warning only showed in the list below.
- A change from a boxed if, filter, for, some or every to "FEEL" keeps the logic as one FEEL text, when
  each box holds FEEL text. Before, the result was an empty expression. (Where FEEL text would not say the same, the result stays empty: a filter whose test is not a comparison, a for that uses the name `partial`, and a loop over a range:
  FEEL text goes through the numbers of a range, and a boxed loop takes the range as one item.)
- A small box of a boxed expression that holds a text of more than one line (from the file, or after a
  change of the kind) could not be changed at all. It can be changed now. It still takes no new line.
- The Help keeps its place when its tab was behind another tab, or when another view of its group got a
  window of its own. Before, it jumped to the top.
- Three Danish words of the wizard: "Duplikér", "{count} flere" and "Designs".

### Changed

- For an assistant and for code that uses the engine: a name in `feelTypes(model, text, { names })` can
  have `itemOf` (the FEEL text of the list that the name is one item of) or `valueText` (the FEEL text of
  its value), for a name with no `typeRef`.

## [1.1.0] - 2026-12-05

### Added

- **Sources with a link.** A source of a rule or of a decision can now say more than its clause: the
  document (a knowledge source of the model), a web address and a quote. The clause shows as a small label
  in the decision table and under the logic of a decision. Point at it to read the quote, and click it to
  open the text. A small editor changes the sources: right-click a rule and choose "Sources of this rule",
  or use "Add a source" in Focus. A knowledge source has a field for the version of its document.
  Coverage can group the clauses by document, and the documentation export has a table of the sources
  with the links.
- For an assistant: the operations `set_source` and `set_document` of `propose_change`, the optional field
  `source` in `add_rule`, `update_rule`, the rules of `set_table` and `add_element`, and the fields
  `address` and `version` in `add_element` for a knowledge source. `get_coverage` and `get_rule` give the
  source data, and `get_coverage` lists the documents. The skill `policy-to-dmn` writes this data.
- The two worked examples have this data: each rule and each decision names its document, and the link
  opens the official text.

- **The desktop app updates itself.** It looks at the releases on GitHub when it starts, at most one
  time each day. When a new version is there, it gets the file and says "Version ... is ready", with
  "Restart now" and "Later". It never installs while you work. The menu Help has "Check for updates..."
  and the setting "Check for updates at the start". When a proxy stops the check, the app says nothing
  and works as before. The release signs its update list with a key of the repository, and the app
  checks the signature and the hash of the file. Version 1.0.0 does not update itself: install 1.1.0
  by hand one time.
- **The desktop app for Linux.** Each release has an AppImage and a deb package for x64. The AppImage
  updates itself. The deb package does not. CI starts the app on Linux and runs the same test as on
  Windows. No person has looked at the app on a Linux computer yet.
- A page "Code signing policy" (`docs/code-signing-policy.md`): where the release files come from, who
  can change them, what is signed, and what the app sends. The installer for Windows is not signed
  yet. The page is what the SignPath Foundation asks for before it signs for an open source project.
- **Imported models show more.** The Map draws the line between two imported elements when one needs the
  other in its own model. An imported function has its calls and "Try it" in Focus. An imported decision
  service names its output decisions on the Map, and Focus lists its output decisions, its hidden steps and
  what it needs. A model that is imported under two names gives its elements under each name. The list of
  problems, `validate_model` and the Imports panel now cover the problems that an imported model has itself,
  each with the name of its model and its file.
- "Create sidecar" writes a step for each input of an imported model that the model needs, with the fields
  of its type. A rename of an import changes every qualified name in the sidecar, also the name of an input
  of a model that the imported model imports.
- **Type warnings for FEEL.** The engine now reads the type of each part of an expression from the types of
  the model, before a test case runs. Where the types surely do not fit, the editor shows a yellow line: a
  number plus a string, a number that is compared with a string, a field that the type does not have, a
  text in a column of numbers, a wrong type for a parameter of a function or a BKM, a result that does not
  fit its declared type. Point at a name to see its type. After a dot, the completion shows the fields of
  the value, also for the result of a function. A type warning is a warning only: it never stops a save, a
  test or a proposal, and the engine says nothing where it cannot know the type. The two worked examples
  and the samples have no warning. On the models of the DMN TCK there are 387 warnings: 383 are on a
  decision for which the suite expects null, 3 say a true thing about a result that is not null (a test
  that never matches, a field that a context does not have), and 1 is on a function with no test.
- For an assistant: `validate_model` has the new list `typeWarnings`. The answer of `propose_change` has the
  type warnings of the proposal in `issues`, as warnings.
- The rename of a field of a type uses the static types: it now finds a value that comes out of another
  value, such as the result of a decision with no declared type, or an entry of a context.
- The engine has `typeWarnings(model)`, `feelTypes(model, text, options)` and `modelTypes(model)`, with
  `typeText` and `fieldsOfType` for a type. `validateModel` does not have the type warnings.
- **Editors for the boxed if, filter, for, some and every.** Before, the workbench kept these five kinds as
  they were in the file, and showed a notice. Now Focus has an editor for each: three boxes for an if (If,
  Then, Else), two for a filter (In, Match), and a name for one item with two boxes for a for (In, Return),
  a some and an every (In, Satisfies). Each box holds any expression, as an entry of a context does. The
  menu of the kinds has them, and a change from one kind to another keeps what makes sense. For the
  selected test case, a box shows its value. The documentation export, the description for an assistant
  and the rename of a name know the boxes. The new sample `basket-check.dmn` has one decision of each kind.
- The operation `set_boxed` for `propose_change`: an assistant makes a boxed if, filter or loop, with the
  FEEL text of each box. `set_expression` with `path` changes one box (`if`, `then`, `else`, `in`, `match`,
  `return`, `satisfies`). `get_element` gives each part with its `path`.
- The engine model has the boxed conditional, filter and loops as typed parts (`ConditionalExpression`,
  `FilterExpression`, `IteratorExpression`, `boxedParts`). `validate_model` and the list of problems now
  read the FEEL text in their boxes: a name that is not known, or a syntax error, shows before a test
  case runs. A decision result has `entries` for these kinds too: the values of the boxes.
- **The wizard in Danish, Swedish, Norwegian and German.** The new key `language` of the sidecar (`da`,
  `sv`, `nb`, `de`; `en` is the default) sets the built-in words: the buttons, the headings, the hints and
  the sentences of the first screen. A word in `labels` still wins. Dates and numbers follow the system of
  the user, as before. Each language is one small file in `packages/wizard/src/words`, so one more language
  is a small change. The check warns for a language that has no word list.
- **Lists in the wizard: drag and search.** The number of a row or an item is a handle: drag it with the
  mouse or a finger to move the row. The keys (Alt and the arrow keys) and the buttons stay. A list with 10
  items or more has a search box, and so has a choice list with 10 choices or more.
- **Labels for the fields of a result.** `results.fields` in the sidecar gives a field of a group result, or
  a column of a list of groups, another label: by field name (`amount`) or by decision name and field
  (`Payment schedule.amount`). The page and the record use it.
- **A view in a window of its own.** With the tiles, each group of views has a new button at the right of
  its tabs. It opens the view in front in a second window, for a second screen. The view leaves the tiles
  while it has its window. Both windows work on the same model, with the same undo history: a change in
  one shows in the other. The keys (Ctrl S, Ctrl K, Ctrl Z) work in each window, and a menu, a dialog, the
  value viewer or a message shows in the window where you work. "Back to the workbench", or closing the
  window, makes the view a tile again. The desktop app allows this one window and still no other. An app
  that gives no second window says so one time, and the button is then not shown.
- **A heading or a note of a guided wizard can be left out.** An empty text in `labels` (for example
  `noChecks: ''`) leaves that line out. It works for the headings and the notes, not for the buttons.
- **A table in a Markdown note.** A note on the Map reads the table of Markdown (`| A | B |` with a line of
  `---` under the head, and `:` for the side of a column).

### Changed

- "Choose the file…" in the Imports panel asks before an import takes another namespace. Before, the
  import took the namespace of the chosen file at once.
- A boxed conditional, filter, for, some or every of the standard shape is not `kind: 'unsupported'` in the
  engine model any more. It has its own kind (`conditional`, `filter`, `for`, `some`, `every`). A program
  that reads the model and looks for `unsupported` with one of these element names must look for the new
  kinds. A shape that is not of the standard stays `unsupported`, with its XML, and is evaluated as before.
  The file that is written is the same as before. The answer of `get_element` has `boxed` and `xml`
  as before, and each part now has a `path`. The text of an element says "boxed filter" and the parts, as
  before, without the words "has no editor for it".
- The rename of a field of a type now changes the boxes of a boxed filter and of a boxed loop, when the
  model says the type of the list. Before, it only named the element.
- The mark in text stays the truth for a source, as "What is stable" promises: the clause at the start of
  the note of a rule, and a line "Source:" in a description. The new data is an addition in the model file
  (in the extension elements of the decision or the BKM). A model with no such data is not changed by a
  save. Version 1.0 keeps the data when it saves the file, but it does not show it.
- The gap check knows the tables that collect. With the hit policy Collect (with no aggregation, or with
  a count), Rule order or Output order, input values with no rule are not gaps: the table gives an empty
  list (or 0) there. The check lists them as remarks, and the summary is "No gaps that matter".
  `analyze_table` gives them in `emptyResults`.

- **FEEL follows the DMN test suite more closely.** 3377 of the 3397 tests of level 3 pass now (3273
  before). 14 of the 20 that fail need Java functions. Some expressions give another result than in
  version 1.0. A model that uses one of these should be checked:
  - A table with the hit policy Collect and Sum, Min or Max gives its default output when no rule
    matches. Before, it gave null.
  - A call of a decision service by position takes the input data first and then the input decisions.
    Before, the input decisions were first. A call with too many or too few values gives null.
  - A date where the type asks for a date and time (a typed expression, a context entry, a parameter)
    becomes midnight in UTC on that date. Before, the result was null.
  - A date and time with a time zone minus one with no time zone gives null, and so does a date (which
    counts as midnight in UTC) minus a date and time with no time zone. Before, both gave a duration.
  - `years and months duration` of two values with a time of day uses the dates only.
  - A time and a date and time are equal when they are the same to the millisecond.
  - `matches`, `replace` and `split` read the pattern in the XPath dialect: with the flag `x` a space
    counts inside `[ ]` only, `[A-Z-[OI]]` takes letters away, `\p{IsBasicLatin}` names a block, and a
    pattern with a wrong reference to a group (`(.)\2`) gives null.
  - These give null now: a rounding function with a scale that is null (`floor(1.5, null)`; a scale
    that is left out is still 0), `number` with a wrong separator or two equal separators, `all()`,
    `any()` and `mode()` with no value, `range` with a text such as `">= 10"` or with a start after the
    end, a context with the same key two times, `context put` with two values, `list replace` with a
    function that has not two parameters or does not give true or false, a year with a zero in front
    of five digits (`date("01211-12-31")`), a loop over a range that is not of whole numbers or that
    goes down (`for i in [2..1]`), and a boxed "if", filter, "some" or "every" with a test that is not
    true or false.
  - A range that is written with null as an end (`[1..null]`) has an end that is not known: `5 in
    [1..null]` is null, and the range is not equal to `>= 1`.
  - `instance of` with a type of the model looks at the shape only: a structure must have each field
    of the type, and the allowed values are not checked. `{a: null} instance of context<a: string>`
    is true.
  - The scale of the rounding functions can go up to 6176, `list replace(1, 1, 5)` gives `[5]`, and
    `(!= 10)` can be used as a value.
  - A name with a dot that is the name of a parameter in another place of the model (a BKM with the
    parameter `Person.Name`) is read as a field where no value has that name.

### Fixed

- The example "Disaster recovery plan": the links to the AWS best practices in the note of the model gave
  "page not found". They now go to the pages of the Reliability pillar.

## [1.0.0] - 2026-12-05

Version 1.0.0 is the first stable version. It has no change of behaviour after version 0.10.0. For a new
user, this is what DMN Workbench is:

- **A workbench for decision models** in DMN 1.6, with FEEL and BKMs: the Map, the decision table in the
  standard notation with all hit policies, a FEEL editor that knows the names of the model, and notes with
  Markdown. The views are tiles that you place and size.
- **Tests that run after every change.** The test cases are in a YAML file next to the model. Coverage shows
  the test cases and the source of each rule.
- **An assistant proposes, and you decide.** GitHub Copilot in the canvas, or an assistant of your choice
  through MCP in the desktop app, reads the model and makes proposals. You see the change and its test
  results before you accept it. It can build a model from a policy text, with a link from each rule to its
  clause.
- **Wizards.** A questionnaire made from the model, as one HTML file that runs alone.
- **Two forms:** a canvas extension for the GitHub Copilot app, and a desktop app for Windows.
- **Two worked examples**, from banking and from IT, in the folder `examples/` and on the web page.
- **Its own engine**, which passes all 126 DMN TCK tests of compliance level 2 and 96 % of level 3.

`docs/stability.md` says what a version 1.x promises to keep: the files, the marks for sources and
assumptions, the actions for an assistant, the built wizard and the hosts.

## [0.10.0] - 2026-12-05

### Fixed

- **Wizard: a list of items does not cut its text.** A long column name takes a second line. When a choice
  with long names does not fit a row, each item is a card, with the help text of each field.
- **Wizard: a short word in a result table stays whole.** Before, a narrow column could break "Medium" into
  two lines.
- **Wizard: the bar of the result keeps one line with a Submit button.** The less used actions show their icon
  only. Before, the buttons took three lines.
- **`build-wizard` writes `<name>.wizard.html`** when no output name is given, as the workbench does. Before,
  it wrote `<name>.html`.
- **Escape closes Export and Coverage** also when the focus is not inside the dialog, for example right after
  "Go to" opened it.
- **A dialog that closes does not take the focus from the next window.** When "Go to" opened right after a dialog
  closed, the focus could go back to the page, and the typed text was lost.
- **A tests file or a sidecar that ends in `.yml`** is now found as the tests or the sidecar of its model, and a
  save writes that file. A new file gets the ending `.yaml`, as before.
- **The rename of a field of a data type** now also changes the FEEL text, the output columns and the test
  cases that use the field. Before, the model broke with no message. When a use cannot be read for sure,
  the workbench names the element to check.

### Changed

- **The built wizard names no company font.** Its font list starts with Inter and then the font of the
  system. Before, it started with "Danske Text", so each built wizard file had that name in it.

### Added

- **The web page has a part "Examples".** It shows the two worked examples with their numbers and pictures. You can
  open each wizard in the browser, read each model as a document, and download each example as a zip file with
  the built wizard in it.
- **A link "Examples"** on the start page of the desktop app and at the start of the Help. It opens the
  part "Examples" of the web page.
- **A new document, "What is stable"** (`docs/stability.md`): what a version 1.x promises to keep, and what
  it does not promise.
- **Two worked examples**, in the new folder `examples/`: the exemptions from strong customer authentication
  of PSD2 (banking, 22 decisions, 139 test cases, a guided wizard) and a disaster recovery and backup plan
  from the AWS Well-Architected Framework (IT, 15 decisions, 79 test cases, a form wizard). Each one has its
  sources, its assumptions and a list of clauses. `npm run examples` builds the two wizards.
- **Wizard: `required: true` on a step.** Each field of the step is then needed, and the step waits while
  one is empty. A field with `required: false` stays optional. Lists and yes/no switches are not included.
- `update_type` takes `renameFields` (each `{from, to}`), so that an assistant can rename a field in the
  same safe way.

## [0.9.0] - 2026-12-05

### Added

- **Notes with Markdown.** A note opens in Focus in a Markdown editor (CodeMirror), with a small toolbar for
  bold, italic, heading, lists, quote, link and code. You can see the editor, the formatted text, or both
  side by side.
- **The Map shows a note as formatted text.** Headings, bold, italic, lists, quotes, links and code. Text
  that is longer than the note fades out at the end.
- **Change the size of a note.** Select the note on the Map and drag its lower right corner.

### Changed

- A double-click, Enter or F2 on a note opens the editor in Focus. The one-line edit on the Map is gone
  for notes. A new note opens in the editor at once.
- A new note is saved with the format `text/markdown`. A note that was plain text stays plain text until
  you change it in the editor. A note has no pictures and no HTML: such text shows as it is written.
- The exports (the picture of the diagram and the document) show a Markdown note without its marks.

## [0.8.4] - 2026-12-05

### Changed

- **The window "Connect an assistant" is wider.** The settings are on the left. The steps, the address,
  the token and the check box "Ask for the token" are on the right. You see all of it with no scroll.
- **The settings text is in a code view.** It has the colours of JSON. You can select text in it, but
  you cannot change it.
- **Copy is an icon.** The settings, the address and the token each have a copy icon. The icon turns
  into a check mark for a moment when the text is on the clipboard.

## [0.8.3] - 2026-12-05

### Added

- **Choose a file for the policy text.** Under the box for a policy text there is "Choose a file…".
  It puts the text of a text file or a Markdown file (`.txt`, `.md`) in the box. A PDF or a Word file
  is not read: the workbench says so.

### Fixed

- The desktop app: Help, "DMN Workbench on the web" opens the web page, not the source on GitHub.
- The request "Build a model from a policy text" no longer says "the policy text below" when the
  box is above it.

### Changed

- **The web page shows the app as it is now.** New pictures with the tiles and the icon buttons, a
  picture of the desktop app, a part about Coverage, and six skills in the list.

## [0.8.2] - 2026-12-05

### Fixed

- **The help matches the app again.** The picture of the screen shows the tiles and the icon buttons
  of the top bar, and its numbers fit the list under it. The help says that the test cases are the
  view "Tests" with tiles, and it names the Copilot icon in place of a "spark".

## [0.8.1] - 2026-12-05

### Changed

- **The workbench starts with the tiles.** A new user gets the Map, Focus and the tests as tiles.
  The top bar has one layout button in place of the bar "Views" and "Reset layout": its menu has
  "Tiles" and "One view at a time", the list of the views, and "Reset layout". With the tiles, the
  names of the views are not in the top bar, because the tabs do that work. A narrow panel has one
  view at a time, as before.
- **The view is kept for the next start.** The desktop app and the Copilot canvas give the page a
  new address at each start, so the layout was lost each time. The layout of the tiles, the choice
  for tiles or one view, the sizes of the panes and the last model of a folder are now kept in a
  file of the user: `~\AppData\Roaming\DMN Workbench\view.json` for the desktop app, and
  `~/.dmn-workbench/view.json` for the canvas.
- **Split gives the Map the larger part.** The Map has 60% of the width (before: 41%), and in the
  first layout of the tiles too. The divider still changes it.
- **The desktop app: the bar at the top looks like the app.** The bar has the colour of the page
  below it, in the light and in the dark theme, and the menus have square corners and the full
  height of the bar, as in an editor for code.
- **New icons.** The actions of Copilot have a Copilot head in place of the star. The button for
  the keyboard shortcuts shows a keyboard in place of a question mark.
- **The top bar needs less width.** Save, Go to, Ask Copilot and Run tests are icons, with the
  name in the tooltip. Save and Go to have no frame.

## [0.8.0] - 2026-12-05

### Fixed

- **The input schemas of the actions are right for every MCP client.** MCP Inspector gave warnings for two tools: `evaluate_cases` had a list of types for the id of a row, and eight fields of an operation of `propose_change` (`when`, `then`, `column`, `position`, `requires`, `inputs`, `path`, `value`) had no type. Each part of a schema now says its type, and a value with more than one form is an "anyOf" of the forms. A test keeps this for all actions.

### Added

- **Tiles: place the views yourself.** "Tiles" in the top bar (Alt 6, or "Layout: tiles" in Go to)
  shows the Map, Focus, the tests, the Wizard and the Help as tabs. Drag a tab to a side of a view
  to split it, or onto other tabs to stack it. The button at the right of the tabs maximizes a
  view, and a double click on a tab does the same. "Views" closes a view and brings it back, and
  "Reset layout" gives the first layout again. The workbench remembers the layout, and the tiles
  follow the light and the dark theme. The normal views work as before. The tiles need a wide
  panel. The layout is made with `dockview-core`. A view in a window of its own (for a second
  screen) is not in this version.

### Changed

- **The skills say when a decision is a table and when it is a FEEL expression.** A decision table is now the first choice: for a rule with two or more conditions, with a limit or a band, or with more than two answers. A FEEL expression is for a calculation, for one short condition, or to put results of other decisions together. An expression with three or more `and` or `or` is to be written as a table. Names of elements and fields have no word of FEEL in them (`and`, `or`, `not` and others), so that no `get value(...)` is needed. (Skills `dmn-modeling` and `policy-to-dmn`.)

- **The skill `policy-to-dmn` is firmer about its first step and about assumptions.** The assistant
  must write the clause list and the scope in the chat as its first answer, and wait for the user
  before it builds. Each assumption must have a mark `Assumption:` in the model: on the rule, in
  the description of a decision with a FEEL expression, or in the description of an input that the
  text does not name. A first check in Copilot showed that the assistant skipped the list and left
  assumptions without a mark.
- **`get_coverage` and the Coverage view count the assumptions in descriptions.** Before, only a
  rule note that starts with `Assumption:` was counted. Now a line `Assumption: ...` in the
  description of a decision, a function or an input, or in a note on the diagram, is in the list
  `assumptions` too. Such an entry has the element and the text, and no rule number. The
  Coverage view shows a row with the mark "Assumption" for each of them.

## [0.7.0] - 2026-12-05

### Changed

- **`propose_change` refuses a field that an operation does not know.** Before, a wrong field
  (for example `aggregation` in a place where it did nothing, or `rule` in place of `index`) was
  dropped without a word, and the assistant believed that the change was made. Now the proposal
  is refused, and the message names the operation, the field and the fields that the operation
  has. A name of an operation that does not exist is refused in the same way. Nothing changes
  for a proposal that is right.
- **The desktop app: the title bar and the menus have the look of the app.** The window has no title
  bar of Windows any more. The top of the window is one bar in the colours of the app: the menus
  File, Edit, View, Assistant and Help on the left, the name of the open folder, and the three
  window buttons on the right. A menu opens as a panel in the style of the app, with the keys of
  each entry. The recent folders are a part of the File menu. The keys work as before
  (Ctrl+Shift+O, F11), and Alt with the letter of a menu (Alt+F) or F10 opens a menu.

### Added

- **A Coverage view: what did nobody test, and where does each rule come from?** The button
  "Coverage" in the test rail (and "Go to") opens it. It has one row for each rule of each decision
  table and for each decision: the source, the count of the test cases that reach it, and a mark
  for "No test", "No source", "Assumption" and "No expected result". "Show only what needs
  attention" hides the rest. A click on a rule opens its table and marks the rule. A second table
  lists each source with the rules, the elements and the test cases that carry it. The source of a
  rule is the first part of its note, up to the first colon ("Art. 16(b): ..."). A note that starts
  with "Assumption:" marks a rule that the text does not have.
- **A decision table marks a rule that no test case reaches.** The rule has a small orange dot
  beside its number. A table in a BKM is counted through the calls of the function.
- **A new read action for an assistant: `get_coverage`.** One answer has, for each rule (also in a
  BKM), its note, its source and the test cases that reach it, and the short lists
  `rulesWithNoTest`, `decisionsWithNoExpectation`, `rulesWithNoSource`, `assumptions` and
  `elementsWithNoSource`. `sources` says where each clause is in the model. `validate_model` has
  the first three lists too. The new request "Check the coverage of the policy" (on the canvas, in
  the test rail and as MCP prompt `check_coverage`) uses it. Before, an assistant needed one call
  of `get_rule` for each rule.
- **A test case with input in a wrong form shows a warning.** A case can pass for a wrong reason:
  when an input value does not fit the model, the model reads "no value", and a rule for "no value"
  can still give the expected result. Now each case is checked: a wrong kind of value (text where a
  number is expected), a list where one value is expected and the other way, an item of a list in a
  wrong form, a field or an input name that the model does not have, a value that is not allowed,
  and an input with no value. The test rail says "39 passed · 20 with warnings", the case has a
  small "!" beside its result, and the dialog of the case lists the warnings. A field of a
  structure with no value is a remark, not a warning. A warning does not make a case fail.
- **An assistant cannot miss these warnings.** `propose_test_cases` and `run_tests` count the cases
  with a warning at the top of the answer (`casesWithWarnings`, `withWarnings`), and each such case
  has `inputWarnings` or `problems` (a problem of the evaluation, for example a name that is not
  known). `get_test_cases` and `evaluate_case` have them too, `validate_model` has the list
  `testCasesWithWarnings`, and `evaluate_cases` has the count `rowsWithWarnings`.
- **An assistant can set the aggregation of a COLLECT table.** The operations `set_table` and
  `set_hit_policy` of `propose_change` take `aggregation`: SUM, MIN, MAX or COUNT. The table then
  gives one number and not a list. An empty text removes it. It is only allowed with the hit
  policy COLLECT. The summary of the proposal says it, for example "hit policy changes to COLLECT
  MAX (one number)".
- **A warning when the type of a decision cannot be the result of its table.** A table with
  COLLECT, RULE ORDER or OUTPUT ORDER gives a list. When the decision has the type of one value
  (for example `number`), the check now says so.
- **A skill for the way from a policy text to a model: `policy-to-dmn`.** The plugin and the MCP
  server now have six skills. The new one tells an assistant how to turn a policy, a law or a
  standard into a DMN model that a person can trust: read the full text and list its clauses
  first, say what goes into the model and what does not, give each rule a note with its source,
  start the note of a rule that the text does not have with "Assumption:", write a test case for
  each clause and for each limit, and end with a coverage report. The request "Build a model from
  a policy text" (on the canvas and as MCP prompt) follows it. The other skills learned from a
  trial with four real texts: `dmn-modeling` has patterns for the hit policy from the words of a
  text, `dmn-tests` has "A second reading" and a warning about input in a wrong form, and `feel`
  has more examples.

- **Export the documentation of a model.** The Export dialog has the new part "Documentation": the
  model in words and tables, with the inputs, each decision with its question and its logic, the
  business knowledge models, the data types and the test cases. A decision table stays a real table,
  with the conditions under "When" and the results under "Then". "Copy formatted" puts it on the
  clipboard with headings and tables, to paste into Confluence, Word, Outlook or Teams. "Save as
  HTML file" writes `<name>.docs.html`: one page with the diagram in it, which prints well to paper
  or to a PDF file. "Save as Markdown file" writes `<name>.docs.md` for a wiki or a repository, and
  "Copy as Markdown" copies the same text. You export the whole model or one element, for example
  one decision table.

- **Export the diagram as a picture.** The new button "Export" in the top bar (and the command
  "Export the diagram or the documentation" in "Go to") gives the Map as a picture for a wiki page such as
  Confluence, a document, a mail or a chat. "Copy as picture" puts it on the clipboard. "Save as
  PNG" and "Save as SVG" write `<name>.diagram.png` or `<name>.diagram.svg` next to the model, with
  "Open" and "Copy path". You choose the size of the PNG picture, and a white or a see-through
  background. The SVG picture stands alone: it needs no font and no style sheet, so it looks the
  same everywhere.

- **Preview of a built wizard in a host page.** After "Build HTML file", the Wizard view has the
  button "Preview". It opens a page in your browser that stands in for the page that will hold the
  wizard, for example a SharePoint page. The wizard runs on the left, in a frame, as it does in a
  real host. On the right you see the message that the wizard sends when the user presses Submit:
  the result, the answers and the record, as readable values or as JSON, with "Copy JSON". Below
  that you choose what the host answers: Saved, Error with your text, or no answer. "Ask me each
  time" lets you answer each message by hand. A second try with the same answers is marked, because
  a real host must not save it twice. The preview also works when the sidecar names the address of
  the real host: the preview gets the message, and the built file is not changed. Nothing leaves
  the computer. "Open the file" opens the built file alone, as "Open" did.
- **The assistant can open the preview.** The new action `preview_wizard` opens the preview of the
  built wizard in your browser, and `build_wizard` returns the address of the preview page. The
  skills tell the assistant to use it only when you want to see or try the wizard.

- **A dark theme.** The workbench has a light and a dark theme. At first it follows the system. In
  the extension, the button with the sun or the moon in the top bar changes it: as the system,
  light, dark. In the desktop app, the menu View has "Theme", and the bar at the top, the menus,
  the window buttons, the start page and the dialog "Connect an assistant" follow. The preview of a
  wizard and a built wizard stay light: they show what the user of the wizard sees.

- **The desktop app: connect an assistant without a token.** The dialog "Connect an assistant" has
  the switch "Ask for the token". It is on at first. Switched off, a program on this computer
  connects to the address of the MCP server without a token, and the settings text "By address" has
  the address only. A web page and another computer still cannot connect, and a wrong token is
  still refused. The app asks before it switches the token off.

## [0.6.0] - 2026-12-04

### Added

- **Readable values in the test cases table.** A result that is a list or a group of values no longer
  shows as cut FEEL text such as `[{id: "t1", ki…`. It shows as a summary, for example "6 rows", and a
  click opens the value viewer: a list of groups is a table, a group is rows of name and value, a list
  is chips or lines. A single value reads as text for people: no quotes, digit groups, "1 Mar 2026",
  Yes and No. The switch "Readable / FEEL" in the viewer shows the exact FEEL text; the workbench
  remembers the choice, and with FEEL the single values in the table are FEEL text as before. The
  viewer copies the value as text (a table pastes into a sheet), as FEEL or as JSON. This is the first
  part of "Readable values"; the other views follow.
- **A failed test shows what differs.** When a test case expects a list or a group and the result is
  not the same, the cell says "expected 6 rows · what differs?". A click opens the value viewer with the
  result beside the expected value. The cells that differ are marked, and a line says where:
  "Row 2, Premium: the result is 8 001.28. The test case expects 7 950." The one line of the hidden
  test rail says the same, in place of two cut FEEL texts.
- **Readable values in Live values, on the Map and in Focus.** The live values show a single value as
  text for people and a list or a group as a summary that opens the value viewer. The result of the
  decision in view shows in full: a group as rows of name and value, a table with its first rows and
  "Show all". The nodes of the Map show "6 rows" or "8 values" and not cut FEEL text; the detail panel
  shows the full value. In Focus, "Why …?" reads "Why this result?" for a list or a group, the result
  of a boxed expression shows with its shape, and a failed check says where the value differs, with
  "Show what differs". The calls of a function, "Try it", the value pills of a decision table and of a
  boxed expression follow the same rule. With FEEL chosen in the viewer, single values are FEEL text.
- **Tables in the test case editor, in place of JSON.** An input that is a list is a table with a row
  for each group of values, with "Add row" and a cross to remove a row. A list of single values is a
  row of fields with "Add value". "Edit as FEEL" shows the same list as FEEL text. An expected result
  that is a list or a group shows as people read it, with "Use the result", "Edit", "Do not check"
  and, when the check fails, "What differs?". A value without a type in the model gets its fields from
  the value. An input without a type has a hint in plain words. Yes or no fields say "Yes" and "No".
- **Readable values in the wizard and its record.** The wizard and the workbench now draw a value from
  the same rules (`value-shape.ts`), so a value reads the same in both. A question without a type in
  the model has the hint "Write a number or a text." (label `anyHint`). In the record of a guided
  wizard, the answer log is the last part, under the heading "Technical details".
- **Numbers and dates follow the language of the system.** A value for people shows as the system of
  the user writes it: 362.000 and 1. mar. 2026 on a Danish system, 362,000 and Mar 1, 2026 on an
  American one. This holds for the workbench and for a wizard, also a built HTML file. FEEL text,
  the fields to type in and the numbers of a record keep the plain form. A host page can choose the
  language with `window.DMN_WORKBENCH_LOCALE` (a tag such as `da-DK`, or `neutral` for the fixed
  format `362 000` and `1 Mar 2026`).
- **The assistant can evaluate many rows in one call.** The new action `evaluate_cases` takes a list of
  rows, each with an id, input values and the expected results. The answer has the number of matches
  and mismatches, and for each row that does not match its id with the expected and the actual value.
  It uses the open model with its unsaved changes, changes nothing, and leaves the saved test cases as
  they are. Up to 5000 rows in one call. (Issue 61)
- **The assistant can make a new model.** The new action `create_model` takes a path in the workspace and
  a name. It makes an empty model in a new `.dmn` file, shows a message with the file name, and opens the
  model. A file that exists is never replaced. When the open model has unsaved changes, or a proposal
  waits, the file is made but not opened, and the answer says what to do. `get_model_summary` now gives
  the namespace of the model. (Issue 60)
- `get_element` shows what is inside a boxed conditional, filter, for, some or every. The answer has
  `boxed` (each part with its role and its FEEL text, for example the list and the condition of a
  filter) and `xml` (the XML of that expression only). The text of the element shows the parts too.
  Before, the answer said only "Boxed filter", and the assistant had to read the whole model. (Issue 63)
- **A built wizard can send its result to the page that embeds it.** With `export.submit` in the sidecar
  (and `submit` in `explicitActions`), the result page has a Submit button. A click posts the result to
  the parent page: the decision, its result, all decisions, the inputs and the Markdown record. The
  parent page answers, and the wizard shows "Submitted" or the error. The same answers are not sent
  twice. Nothing is sent before the click, and without the setting the wizard is as before. See
  "Submit" in `docs/wizard-sidecar.md`.

### Fixed

- The example of a gap or an overlap has no impossible count any more, such as -1 claims or 2.5
  vehicles. The table check knows that `count(...)`, `string length(...)`, and sums of them (also
  through a decision or a business knowledge model) are whole numbers from 0 up. A table on a count
  with the rules 0, 1 and "> 1" is now complete without a list of allowed values.
- `analyze_table` and `validate_model` say when an example is not a set of inputs. When a column of
  the table is computed, the example is in `exampleColumnValues`, and `computedColumns` and
  `exampleNote` name the computed columns. (Issue 59)
- A form wizard in a sandboxed frame without `allow-forms` (Microsoft Teams, some SharePoint web parts)
  could not go to the next step: "Next" did nothing. It works now, with a click and with Enter.
- `propose_change`: a typed assistant can now send every field of every operation. The schema did not
  have `description` and `question` of `set_description`, and 20 more fields of other operations.
- `set_description` with nothing to set is an error that names the operation and the element. Before, it
  passed without a word. In a list of operations, an error says which operation failed, and the answer
  of a proposal names the operations that changed nothing (`operationsWithoutEffect`).
- The table check does not say "No gaps or overlaps" for a table where rules match together and the
  hit policy allows it (First, Priority, Collect, Rule order, Output order, and Any with the same
  output). It says "No gaps. Overlaps are allowed". The pill shows why when the pointer is on it, and
  `analyze_table` gives `allowedOverlaps` and a `note` that says how the hit policy decides. The status
  stays "complete", and a Unique table is checked as before. (Issue 58)

## [0.5.3] - 2026-12-03

### Fixed

- "Open" on a built wizard opens the HTML file in the browser of the user. The host opens the file
  now. Before, the page tried to open a new window, and in the Copilot canvas nothing happened.
- The names of the steps at the top of a form wizard are not cut to a few letters. When the names do
  not fit in one line, the step where the user is shows its name in full, and the other steps show
  their number. The name of each step is also its tooltip.

### Added

- **Notes on the diagram, for the assistant.** `propose_change` has three new operations: `add_annotation`
  (a text, the elements that the note is about, and where it goes), `update_annotation` and
  `remove_annotation`. The note gets a line to each element and a place next to the first one.
  `get_model_summary` lists the notes with the elements they are attached to, and `get_element` gives the
  notes of an element. A note on the Map now shows all of its text that has room, not two lines only.
- The dividers between the panes can be dragged: between the Map and Focus in Split, beside the panel
  of the selected node in the Map, between the preview and the sidecar in the Wizard, and above the
  test cases. A double click takes the normal size back. With the keyboard: Tab to the divider, then
  the arrow keys, Home, End and Enter. Each pane keeps a smallest size, and the workbench remembers
  the sizes.

## [0.5.2] - 2026-12-03

### Fixed

- Actions of the assistant run one at a time, in the order they come. Before, an assistant that sent
  `open_file` and another action at the same moment (for example `analyze_table`) got the answer of
  the second action for the model that was open before. `get_model_summary` right after `open_file`
  could also tell about the old model for a moment.

## [0.5.1] - 2026-12-03

### Fixed

- Save changes a model file only where the model changed. Before, a change of one cell wrote the
  whole `.dmn` file new: another layout, no comments, and a diagram that the user did not make.
  Now one cell is one line. Comments, the layout, the order of attributes and the line ends of the
  file stay. A diagram is written only when the user changed it, or when an element was added or
  removed. A file that is older than DMN 1.6 is still written new, as DMN 1.6.
- Save keeps the spacing of the tests file. A case that did not change is copied as it is, and a
  file with no changed case is not changed at all. Before, a one-line map such as `{"a":1}` got
  new spaces in every case.
- The gap and overlap check does not report a gap when it cannot read the allowed values of a
  column (they use other values, or have a syntax error). It says "Cannot be checked", with the
  reason. Before, it left such allowed values out and could report a gap for values that are not
  allowed. A list of allowed numbers such as `0, >= 1` has tests now.

### Changed

- A new icon: a decision table with one chosen cell and a check mark. It is used by the desktop app,
  the installer and the Copilot canvas.
- The skills `dmn-tests` and `wizard-sidecar` say that the files are YAML 1.2, and that `yes` and
  `no` need quotes for a tool that reads YAML 1.1.

## [0.5.0] - 2026-12-03

### Added

- A host can tell the page which assistant it has: `copilot`, `mcp` or `none` (`assistant` in
  `api/info`). With `mcp` or `none` the page has no request buttons and shows the word "Copilot"
  nowhere. A proposal still shows with Accept and Reject, with neutral words. The Copilot canvas
  does not change. This is the first step to the desktop app.
- The package `host-mcp`: the agent actions as an MCP server, for the desktop app. It uses the
  2026-07-28 revision of MCP and serves clients of the 2025 revisions too. It has a tool for each
  action (with annotations and structured results), the files of the open model as resources with
  change notes, six ready-made requests as prompts, and the rules for an assistant. It listens on
  the local address only and needs a secret token. No host starts it yet. See
  `docs/mcp-server.md`.
- The MCP server gives the five skills to an assistant: with the Skills extension of MCP, and with
  the tool `read_skill` for a client that does not know the extension. The skill `dmn-workbench`
  has an edition for an MCP client.
- The desktop app (`packages/host-desktop`, Electron): `npm run desktop` starts DMN Workbench as a
  program of its own. It has a start page with "Open folder" and the recent folders, a menu, and
  the dialog "Connect an assistant" with the settings for an MCP client. It asks before changes
  that are not saved are lost. It does not name Copilot. See `docs/desktop-app.md`.
- An installer of the desktop app for Windows: `DMN-Workbench-Setup-<version>.exe`, with each
  release. It installs for one user and needs no administrator. It is not signed.
- The bridge: a program that comes with the desktop app, for an assistant that starts a command
  (MCP over stdio). The dialog "Connect an assistant" gives the settings text in three forms: for
  VS Code, for other programs, and by address. The first two start the bridge and have no address
  and no token in them.

### Changed

- The skills `dmn-tests`, `feel` and `wizard-sidecar` say "the workbench" where they said "the
  canvas", so that the same text fits the desktop app.
- When the page has not loaded, a host without Copilot tells the assistant to ask for the window
  of DMN Workbench, not for a canvas tab.

## [0.4.1] - 2026-12-03

### Fixed

- The extension starts in a Copilot app before 1.5 again (found in app 1.1.30). Such an app has the
  SDK under the name `@github/copilot-sdk` and takes the canvases as a plain list. The extension
  now tries the new name first and then the old one, and gives the canvases in the form that fits.
  A Copilot app from 1.5 on works as before.

## [0.4.0] - 2026-12-03

### Added

- The folder `plugin` is a Copilot plugin. It has the extension and five skills for the Copilot
  agent: `dmn-workbench` (drive the canvas), `dmn-modeling`, `feel`, `dmn-tests` and
  `wizard-sidecar`.
- The repository is a plugin marketplace with this plugin. Install it with
  `copilot plugin marketplace add ThomasRohde/dmn-workbench` and then
  `copilot plugin install dmn-workbench@dmn-workbench`.

### Changed

- The extension is now in the folder `plugin/extensions/dmn-workbench` of the repository (before:
  `.github/extensions/dmn-workbench`). The zip file of a release is the same as before. For the
  dialog "Install canvas extension", use the address of the new folder: the short address of the
  repository does not work there any more. A clone of the repository no longer has a copy of the
  canvas for the project.

## [0.3.2] - 2026-12-03

### Fixed

- The Copilot app can install the extension from its GitHub address ("Install canvas extension"). Before, the
  app refused it, because the file `ui/app.js` was larger than 1 000 000 bytes. The libraries and the decision
  engine are now in files of their own (`ui/lib-*.js`), and no file of the extension is larger than 900 000 bytes.

## [0.3.1] - 2026-12-03

### Added

- The extension folder has an `extension.json` file. With it the Copilot app knows the canvas and its actions
  before the extension program runs, and starts the program only when the canvas or an action is used.
- The extension folder has a `README.md` (what the extension is, how to install it, first steps), so the
  release zip explains itself.
- The canvas has an icon (`icon.png` in the extension folder).

### Changed

- The extension program `extension.mjs` is now built from two packages: `host-core` (the local server, the
  file rules and the agent actions) and `host-canvas` (the Copilot part). A user sees no difference.
- The agent action `open_file` opens a `.dmn` file only.

### Fixed

- An agent action that comes just after the canvas opened waits up to 10 seconds for the page to load. When the
  page does not load, the message says what to do: show the canvas tab, and close an older one.
- The toolbar of a selected node on the Map stays inside the panel, and it does not cover the tag or the values of
  another node.
- The answer panel of Ask Copilot shows every message that the agent wrote for the request, not only the last one.

## [0.3.0] - 2026-12-02

The first version. It contains all work up to now.

### Added

#### Engine

- Reads DMN XML, versions 1.1 to 1.6, and writes DMN 1.6. XML that the engine does not know is kept
  and written back.
- Evaluates FEEL, with more than 80 built-in functions.
- Calculates with exact decimal numbers of 34 significant digits.
- Evaluates decision tables with all hit policies.
- Evaluates BKMs, boxed expressions (context, invocation, list, relation, conditional, filter and
  loops) and decision services.
- Says why each result came out: the matched rules and each BKM call.
- Checks a decision table for gaps and overlaps.
- Checks a model: FEEL syntax, unknown names, broken links, loops, the shape of tables, and types.
- Gives each problem with a code, a plain text, the element and the table cell.
- Can run against the DMN TCK, the official test suite. The suite is not in the repository.

#### Imported models

- A model can import other models of the workspace. It can use their inputs, decisions, BKMs,
  decision services and data types with qualified names, for example `rates.Base rate`.
- The workbench has an Imports panel. It shows imported nodes on the Map and in Focus. Imported
  elements are read only.
- Test cases and wizards work with imported models. A built wizard file contains the imported
  models.

#### Workbench

- The Map, Focus, Split, Wizard and Help views.
- The Map: add, connect, move and select nodes, bend lines, automatic layout, decision services,
  and the values of the selected test case on the nodes.
- Decision tables in the standard DMN notation, with an editor that works with the keyboard.
- Allowed values in a table cell are offered as the FEEL literals of the model.
- A FEEL editor with syntax colours, completion and problems while you type.
- Editors for boxed expressions, BKMs (with "Try it") and data types.
- Test cases in a YAML file next to the model, and a test rail that shows pass or fail after each
  change.
- Long numbers in allowed values and in test inputs stay exact.
- Undo and redo for each change, one Save for the model, the tests and the sidecar, and a warning
  for unsaved changes.
- The workbench loads a file again when it changes on disk.
- "Go to" (Ctrl K) finds a decision, a data type, a test case, a model, a command or a part of the
  help.
- A Help view with an introduction, FEEL examples that you can run, a search and links to each
  part.
- Sample models: loan pre-approval, order price, fleet insurance, report delivery, and a quote
  model that imports a rates model.

#### Wizard

- A wizard is a questionnaire made from a DMN model. A YAML sidecar adds the wording.
- Form mode works with each model, also without a sidecar. Guided mode uses an intake decision of
  the model to select the questions.
- The Wizard view of the workbench has a live preview and a sidecar editor.
- "Build HTML file" compiles the wizard to one HTML file that runs alone, without a network.
- A command-line tool, `build-wizard`, builds and checks a wizard.

#### Copilot

- "Ask Copilot" sends a request with the context of the selection: the file, the selected node,
  the check results, the selected test case and the problems.
- Copilot menus on nodes, lines, rules, cells, columns, FEEL expressions, test cases, data types
  and the wizard, with ready-made requests.
- Copilot actions in four groups: Build, Check, Test and Explain.
- Copilot makes proposals. A proposal shows what changes and how the tests go with the change. The
  model changes only when the user accepts. A proposal can give two to four choices.

#### CI

- A workflow builds the project, runs the type check and runs the unit tests on each pull request
  and on each push to `main`.
- The workflow checks that the committed extension bundle is the build of the source.

### Security

- The extension reads and writes only `.dmn`, `.tests.yaml` and `.wizard.yaml` files inside the
  workspace.
- The extension does not write through links.
- An imported model must be a file of the workspace. A sidecar that links outside the workspace is
  not built.
- A built wizard file has a Content Security Policy that permits only its own inline blocks.
