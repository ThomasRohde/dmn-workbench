# TODO

Open work for DMN Workbench. Keep this file up to date: add an item when something is put off,
and remove it when it is done. The lists are in the order of priority: "Now" first.

Last update: 16 December 2026 (`@trohde/dmn` 1.31.3: `dmn prove --empty` compares the outputs of ANY by value also when every input is empty; `@trohde/dmn` 1.31.2: in `dmn prove`, a calculated column has a type only when the engine surely gives it, not from its declared typeRef; `@trohde/dmn` 1.31.1: no false "proved" from `dmn prove` for a column with no type, the outputs of ANY by value, a rule check in each Lean file and a Windows run in CI; `@trohde/dmn` 1.31.0: `dmn prove` proves with Lean 4 that each decision table does what its hit policy asks, for all inputs, also with empty inputs (`--empty`), and checks each gap and overlap of the gap check; Workbench 1.29.1 and `@trohde/dmn` 1.30.1: Challenge my tests and `dmn test --challenge` also try the number ends of a range, such as `(1..20]`, and the Policy tools page shows text that looks like a number in quotes; the web page has the video course "A room for seven", and `examples/workshop-booking` is its practice model; the rules of the owner as a check in `scripts/repo-rules/`; Workbench 1.29.0 adds table ranges, layouts, first difference, the lesson, presentation, service preview, Policy tools, Explore, test challenges and replay. `@trohde/dmn` 1.30.0 adds `dmn explore` and `dmn test --challenge`. Earlier work includes `@trohde/dmn` 1.29.1: an APM record keeps `allowMissing`, so `dmn replay` reads missing inputs as that run did, and the guide says which records a replay can verify; `@trohde/dmn` 1.29.0: `dmn inspect`, `decide`, `explain`, `diff` and `replay` run, explain, compare and replay a case from the DMN file, and `dmn test --watch` runs the tests again after a save; version 1.28.1: Accept asks again when an answer in the review disagrees with the change; version 1.28.0: review a change before you accept it: the results and the expected values that change against the old test cases, the errors, and questions just below, on and just above each number limit that the change moves, where the answer of the user becomes a test case; `@trohde/dmn` 1.28.0: the new look of the Excel workbook with links that stay with their row, and the Python module reads and writes UTF-8 on Windows too; the Help: a rule that matches every case can change a minimum or a maximum, not each one; the DMN TCK test runs again on a new clone; `@trohde/dmn` 1.27.2: the high points of a review of the command by an agent: no output over the model or another file that the command reads, no empty output path, an APM rebuild keeps files of the user, a failed imported decision does not pass as null, all digits of a number in a batch CSV, a test file of the wrong shape is an error, a rebuild with no tests removes old examples, and each place is checked before the first write; `@trohde/dmn` 1.27.1: a package build stops when the test file has no cases, as `dmn test` does; version 1.27.1: the Help after a review by an agent: correct advice for a table with no match, the files, the build targets and the tests, text for each host, Print in a tile, search with next and back, focus after Back and Esc, a question mark in the Imports dialog, the notes and the types; version 1.27.0 and `@trohde/dmn` 1.27.0: the command `dmn` explains itself (a short overview, the help of each command, topics for the sidecar, the test file, the service file, deciding and each target), one-line errors, a test file with no cases is an error, `values` in the batch column map, a warning for a typo in `results.values`, after two black box tests with agents; `@trohde/dmn` 1.26.3: the printed text of the sheets of the Excel workbook is at least about 8 points; `@trohde/dmn` 1.26.2: the npm package has its own version and release, tag `dmn-v<version>`; version 1.26.1: the printed sheets of the Excel workbook fit the width of the page; version 1.26.0: the old name `dmn-wizard` is gone; version 1.25.0: help in each input cell of the Excel workbook; version 1.24.0: Python and Excel for models with imports; version 1.23.1: Print stays in the bar of a result page on a phone, and a type named `constructor` or `toString` is a type of the model, not a built-in type; version 1.23.0: four points from work use: icons in the nodes of the Map that tell the kind of logic or of data type, filters in Go to (Ctrl K) with Tab, no selection of the text of buttons, tabs and labels, and `look.buttons` for the place of the buttons of the result page of a wizard; version 1.22.1: the Python module rounds a number to 15 digits as the engine does; version 1.22.0: a DMN model as a Python module, `dmn build --target python`, and as an Excel workbook with Python in Excel, `dmn build --target excel`, with a sheet of all test cases (pass or fail) and the program on a hidden sheet, checked against the engine at each build, with the guide `docs/python-excel.md`, issue 214; version 1.21.0: a DMN model as a batch runner, `dmn build --target batch`, that decides each case of a CSV or JSON Lines file and compares two versions of a model on the same cases, with the guide `docs/batch.md`, issue 213; version 1.20.0: a DMN model as a JavaScript package, `dmn build --target js`, with TypeScript types from the types of the model, examples for Node and a browser, and the guide `docs/js-package.md`, issue 215; version 1.19.0: a decision service as the unit of export, issue 212: `--service` and the service file `<name>.service.yaml`, one identity block in every target, the test rail runs the chosen service as the build does, the part "Decision service" of the Export dialog, the runtime `@trohde/dmn/runtime`, `dmn targets`, and the reasons and the typed result of a decision service; version 1.18.0: the npm package is now `@trohde/dmn` with the command `dmn`, issue 217; one list of the build targets and a shared build core, with no change of behaviour, the first step of issue 212; version 1.17.5: fixes from a last round of black box tests of the APM package: the input decisions of a decision service (`fromDecision`, an example, a hint), a new `--name` removes the old skill of the same model, the right rebuild command in the package README, better `SKILL.md` texts, clear messages for a wrong command line of `decide.mjs` and `dmn-wizard`, `--now` with a time zone offset (`today()` is the date at that offset), no result for an error, the test cases run as `decide` runs them, the build stops when the skill folder has a file of its own, models in UTF-16, the Camunda types `integer`, `long` and `double`, and better JSON Schemas; version 1.17.4: fixes from a second black box test of the APM package: `needs-input` also names the given values that are wrong, the example of `describe` is a test case of that decision, and `SKILL.md` says not to use the result of an error and that one inputs file can serve all decisions; version 1.17.3: fixes from a black box test of the APM package: a field that a case leaves out gives `needs-input` with its path, not a decision with null, a clear message for the example of `describe` given whole, inputs files in UTF-16, the name of each imported model in the record, the reason in the record with `--explain none`, `why` lines down to the tables, and better words in `SKILL.md` and `AGENTS.md`; version 1.17.2: a long wizard sidecar (more than 25,000 characters) goes to the workbench in parts (`sidecarPart` of `propose_change` and `validate_wizard`), and `get_wizard_sidecar` gives a map of its keys, so that the Copilot app does not refuse a large call; version 1.17.1: one test clock (`now:` in the test file) for the workbench, `dmn-wizard test`, the APM build and `decide.mjs check`, an error report with `--out` when the tests cannot run, and the hashes of the imported models in the decision record; version 1.17.0: a DMN model as an APM package (`dmn-wizard build --target apm`), with one skill whose script `decide.mjs` holds the engine and makes the decisions of the model for an agent, and the command `dmn-wizard test` with reports as text, JSON or JUnit XML; version 1.16.1: in the layouts Focus and Document, the Look tab says that the wide navigation styles are choices of the layout Card; version 1.16.0, wizards for Confluence Cloud: a build with `target: "confluence"` for the macro HTML Just Add+, the button "Copy for Confluence" that copies the record as a table for the Content properties macro, the guide `docs/wizard-confluence.md`, and no raw control characters in any built wizard; version 1.15.0, wider navigation styles for wizards: a form shows its steps as `tabs` (the new default), `columns` or an `overview` of tiles, a guided wizard shows its route as a `board` (the new default) or a `band` above the question, the wizard measures its own width and has one navigation button when it is less than 480 pixels wide, `look.fields` puts short fields two in a row, and the document layout of a form shows a row for each step; version 1.14.1: the route outline of a guided wizard shows the answer that the model uses when the model asked the same question again, and *Show it* in a narrow Wizard view is in the pane on the screen; version 1.14.0: more settings in the Look tab of the Wizard view: the group Navigation (`navigation.style` and `navigation.progress`, with choices that fit the mode and the layout), the language of the built-in words and the Print button, and `navigation.style: none` takes away the lines of the steps to come in the document layout of a form; version 1.13.1: "Save as HTML file" works for a model whose sources link to the web (the host takes a link to an `https:` address), and a third worked example, EU bank workload placement, on the web page; version 1.13.0: the Wizard view links the preview and the sidecar text both ways: a click in the preview marks the lines of the key, the preview marks the part at the cursor of the sidecar and never changes the answers, a tool bar on the picked parts asks the assistant (Improve, Shorter, Ask…), and the assistant gets the picked parts with `get_selection`, shows a key with `select {sidecarPath}` and reads one key or some lines with `get_wizard_sidecar`; version 1.12.2: official marks for Copilot (GitHub's Octicon) and ChatGPT (the OpenAI Blossom) next to the name of the assistant, Claude keeps the neutral mark, sources and terms in `docs/brand-marks.md`; version 1.12.1: the ChatGPT desktop app on Windows can uninstall and upgrade the plugin while it runs; version 1.12.0: Codex and the ChatGPT desktop app install the plugin from GitHub (`.agents/plugins/marketplace.json` and the built plugin in `codex-plugin`), with a check of the Codex catalog; version 1.11.0, guided wizards for any model: the contract `basic` (`model.contract`), typed answers (`control`: yesno, number, date, text), the hub of the designs (`repeat.display: hub`) with a warning before a change removes later answers, and the layout `conversation`; version 1.10.0, look and choices: a theme (`look.theme`: mode, accent colour, surface, corners, font names) and `look.density`, more ways to show choices (`display`: cards, tiles, chips, segments, dropdown) with built-in `icon`s, a logo, the `picture` block and picture icons, the layouts `focus` and `document` (`look.layout`), and a Look tab in the Wizard view; version 1.9.0, pages for forms: more inputs on one step (`inputs`), a part of an input on a step (`only`), sections, notes, texts and quotes on a page (`blocks`), a field or block that shows only when it applies (`showIf`), and the outline of a long form; version 1.8.0, help in a wizard: "?" tips with the key `tip`, a glossary that marks terms, a small part of Markdown in the help texts, and the key `look.help` that puts the help in the page, in the tips or in a panel; version 1.7.1: `dmn-wizard` on npm, published by the release with trusted publishing; version 1.7.0, navigation for long routes and loops in a guided wizard: the route outline, question titles that name the design and the check, and the sidecar key `navigation` for guided wizards and forms; version 1.6.0, for wizards that run in a page of another system such as SharePoint: a wizard build without inline scripts, the same files give the same wizard file, sidecar overrides for one build, types, labels and versions in the Submit message, the wizard compiler as a public interface with the command `dmn-wizard`, a document for the page that embeds a wizard, a proposal that waits stays when the workbench closes, and "Accept and save"; version 1.5.1: a guided wizard does not stop on an empty `optionIds` list, and the wizard check walks the routes and warns of a later question that does not fit; version 1.5.0: the skill `executive-description`, which describes the open model for executives in British English and the style of ASD-STE100; version 1.4.0: an extension for the Claude desktop app (one `.mcpb` file) and a Claude plugin with the skills, as a preview; version 1.3.0: the ChatGPT plugin has the functions of the Copilot canvas and the desktop app: tests and sidecar are saved, imports, Export, new models, Preview, reload after a change on disk; version 1.2.3: the live wizard and "Build HTML file" in the Wizard view of the ChatGPT app; version 1.2.1: the Open button of the model chooser in the ChatGPT app; version 1.2.0: a plugin for the ChatGPT desktop app, as a preview; version 1.1.1: five small faults that the checks of 1.1.0 found, and three Danish words of the wizard; 1.1.0: sources with a link, the gap check for tables that collect, more of the DMN test suite, a desktop app that updates itself and runs on Linux, editors for the boxed if, filter and loops, type warnings for FEEL, more for imported models, the wizard in four more languages, and a view in a window of its own; 1.0.0: the first stable version, with no change of behaviour after 0.10.0; 0.10.0: the release candidate for 1.0.0: two worked examples with a part on the web page, the wizard fixes that they found, the document What is stable, checks of format and unused code in CI; 0.9.0: notes with Markdown: an editor in Focus, formatted text on the Map and a size handle; 0.8.4: The window Connect an assistant is wider, shows the settings in a code view, and has copy icons.; 0.8.3: a file for the policy text, and the Help link of the desktop app opens the web page; 0.8.2: the help matches the app again; 0.8.1: the tiles are the default, with a layout menu in the top
bar, and the view is kept in a file of the user; version 0.8.0: the tiled layout, a firmer skill `policy-to-dmn`,
assumptions in descriptions and notes in `get_coverage` and the Coverage view, and the rule for
"decision table or FEEL expression" in the skill `dmn-modeling`).

State: the version is in `package.json`. Each version from 0.3.0 has its tag and its release on GitHub, except
1.2.3: its changes came out with 1.3.0. The open pull requests are on GitHub. Coding agents: read `AGENTS.md`.

Release of the npm package `@trohde/dmn` alone (since its version 1.26.2, 12 December 2026): change only `packages/wizard-cli/package.json`, its entry in `package-lock.json` (`npm install --package-lock-only`) and `packages/wizard-cli/CHANGELOG.md`; the merge makes the tag `dmn-v<version>`, and the release tests the package, publishes it on npm and makes a GitHub release that is not the latest. See CONTRIBUTING.md, Releases.

Release from 1.3.0 on: merge a version pull request. The workflow "Tag a new version" (`.github/workflows/tag.yml`) makes the tag and starts the release: at once after the merge when the pull request had the same files as `main` now and its CI passed (from 1.10.0 on), else when the checks of `main` pass. No command by hand is necessary. The first release after 1.3.0 is the first real use of that workflow: watch it.

## Claude desktop preview

Thomas (7 December 2026): support the Claude desktop app, as the Copilot app and the ChatGPT app. Study:
https://claude.ai/artifact/LXchejV6z9jX4rXJeS6zbM (project file `design/claude-desktop-host-study.html`). Done:
`packages/host-chatgpt` is `packages/host-chat` and builds both hosts; the release has
`dmn-workbench-claude-v<VERSION>.mcpb`; the repository is a Claude plugin marketplace with the seven skills
(`claude-plugin`, a checked copy); docs in `docs/claude-desktop.md`.

- Thomas checked a test build in the real Claude desktop app on Windows (7 December 2026): the page shows, the
  loan example opens, Save works with no permission question, the live wizard shows, Ask works. His notes led
  to two changes: the page asks for full screen itself (the app shows a small card first), and Ask says that
  the request is in the chat input (the app does not send a message of a page; the user presses Enter).
  Not checked in the real app: the build with these two changes. If more than one workbench card is in a chat,
  each one asks for full screen when the chat opens: look at this.
- Computer use cannot control the Claude desktop app. A check in the real app needs Thomas. The automatic test
  (`npm run test:claude -w @dmn-workbench/host-chat`) uses a host of the MCP Apps standard only.
- The Claude desktop app shows only the tools for the assistant to a chat; the tools of the page
  (`visibility: app`) are hidden, as they must be (seen on 7 December 2026 with a test build).
- The Claude plugin has no server. To add one (for Cowork and Claude Code), the built server must be in the
  repository or on npm.
- The `.mcpb` file has no signature (`mcpb sign`). An organization can demand one.
- The data folder is `~/.dmn-workbench/chatgpt` for both chat hosts. A neutral name needs a move of the files.
- The icon of the manifest is the icon of the desktop app (512 pixels).
- The page shows the neutral chat mark next to "Claude", not the Claude mark. Anthropic lets others use its marks
  only "as specifically permitted by us and only in materials we approve beforehand" (8 December 2026). With
  written approval from Anthropic, add the mark as `docs/brand-marks.md` says.

## ChatGPT desktop preview

Thomas (6 December 2026): the plugin gets the same functions as the Copilot canvas and the desktop app. That is
version 1.3.0. It stays a preview in `docs/stability.md`. Done in 1.3.0: the folder of the model is the workspace (tests and
sidecar are saved, imports from the folder, Export), a new model from the page, the assistant actions
`list_models`, `open_file`, `create_model`, `build_wizard` and `preview_wizard` work, "Preview" opens the stand-in
host page from a small server of the plugin, and the page follows changes of the files on disk.

- Checked in the real ChatGPT app on Windows (6 December 2026, test build of 1.3.0): add a test case and Save, Export (HTML; PNG needed a data address), Build HTML file, Preview in the browser, New model in "Go to". Not checked there: the assistant actions in a real chat. "Ask ChatGPT" from a workbench that was opened on the plugin page fails, because that window has no chat (the app says "MCP app messages require an available composer"): the page says to open the workbench from a chat.
- An open page of the plugin stays the old build after an install, also with a new version number, until the app is closed and started again and the plugin is opened anew. Check that the page is the new build before a test in the real app.
- No bundled host sets `readOnlyCompanions` any more. It stays as an option for a host that can save the model only.
- Models in the folders below the folder of the model are not found as imports (the other hosts search the whole workspace).
- The model file still has its own save rules in `local-models.ts`. Use the tagged write of host-core (`folder-files.ts`) there too, and extract the queue and timeout rules where both transports can reuse them.
- The ChatGPT app keeps the page of a plugin for each version number, also after a restart. A test build must have a version number of its own (for example `1.2.4-test.1`: change it in `plugin.json` and `.codex-plugin/plugin.json` of the marketplace folder before `codex plugin add`), and the release after a test must have a higher number. A page address with a hash of the content would make this safe.
- The live wizard of the Wizard view (1.2.3) is a frame in the page, and the page reads the window of that frame. It works in the real ChatGPT app on Windows (checked on 6 December 2026 with a build of pull request 124: the wizard shows and goes to step 1). If a later app version or another chat host shows the page without `allow-same-origin`, the read fails and the view says that the preview could not load; then the frame needs messages (`postMessage`) in place of direct calls.
- Check app-only tool visibility in desktop and CLI, and pinned page restoration when tool input is delayed or absent.
- Review the launcher name and existing pins, newer MCP Apps SDK dependencies, and a startup diagnostic for unsupported Node versions.
- Keep the neutral chat icon pending a decision on the OpenAI mark. Verify the pinned icon and the updated chooser on future desktop versions.
- Install from GitHub (8 December 2026): `.agents/plugins/marketplace.json` and the built plugin in `codex-plugin`, the build of the last release. Checked with the Codex CLI 0.174.0 (fresh install, update, switch from the ZIP) and in the real app on Windows (switch from the ZIP, model opens). CI installs the plugin with `@openai/codex@0.174.0`: update the fixed version by hand now and then (Dependabot does not see it).
- Codex gives the MCP server only some variables of the environment (HOME, PATH and others). A setting of the plugin by an environment variable (for example `DMN_WORKBENCH_SAMPLE_DIR`) does not reach the server when Codex starts it.
- Each release adds a new build of about 6 MB to the history of the repository (about 1.5 MB packed). A Codex user who adds the marketplace gets the whole history, unless they give sparse paths. If the repository gets too large, publish the plugin as an npm package and use the `npm` source of the catalog.

## Now

**Decision services and more targets** (11 December 2026, issues 212 to 217): Thomas approved the study
https://claude.ai/artifact/Cx97xnEef3qLtWJ94bNxed with all its recommendations, and chose Python in Excel
(`=PY`) for issue 214, not custom functions (they need an add-in store). The order: 1 one list of the targets and
a shared build core, with no change of behaviour (done: `src/targets.ts`, one file per runtime script with
`dist/decide.mjs`, `RUNTIMES` and `COMPILER_FILES` in `scripts/build.mjs`, `src/decision/build-core.ts`,
`bin/build-wizard.mjs` runs `dmn-wizard`; released in 1.18.0); 2 the npm package `@trohde/dmn` with the command `dmn` (issue 217,
release 1.18.0; done: `dmn-wizard` stays a second name of the command, and in 1.x each release also publishes
the same files as the npm package `dmn-wizard` (`packages/wizard-cli/pack-old-name.mjs`), as
docs/stability.md promises; Thomas made `@trohde/dmn` on npm with 1.18.0 by hand and added the trusted
publisher (user ThomasRohde, repository dmn-workbench, workflow release.yml) on 11 December; on 12 December
Thomas, its only user, dropped the old name: since 1.26.0 no command `dmn-wizard` and no publish of `dmn-wizard`
(the last is 1.25.0), and `npm deprecate dmn-wizard` with his npm login); 3 the groundwork of issue 212
(done in 1.19.0: the public runtime `@trohde/dmn/runtime`, reasons and typed results of a decision service
(engine `InvokeResult.decisions`), one identity block (`src/decision/identity.ts`), `--service` and
`<name>.service.yaml`, `dmn targets`, `listTargets` and `buildTarget`, the test rail runs the chosen service as
the build does with a parity test over the examples, the part "Decision service" of the Export dialog, and
`docs/targets.md`); 4 issue 215 (done in 1.20.0: `--target js`, `buildJsPackage` in
`src/decision/js-package.ts`, an npm package with `index.mjs`, `index.d.mts`, `runtime.mjs` (the runtime, now in
`COMPILER_FILES`), README and examples; the test `test/js-package.test.ts` compares every PSD2 case with the
Workbench and the engine, and installs the package in a clean project that TypeScript checks); 5 issue 213
(done in 1.21.0: `--target batch`, `buildBatchPackage` in `src/decision/batch-package.ts`, the runner
`dist/batch.mjs` from `src/decision/batch.ts` (in `COMPILER_FILES`) with `describe`, `map`, `run` and `compare`,
CSV with a column map and JSON Lines; the test `test/batch.test.ts` with two versions of a credit model in
`test/batch/`); 6 issue 214 (done in 1.22.0: `--target python` and `--target excel`, the FEEL runtime ported to
Python in `src/decision/python/runtime.py` (`dist/python-runtime.py`, in `COMPILER_FILES`), the model as data from
`src/decision/python-model.ts`, `buildPythonPackage` (`python-package.ts`, with the check of every test case in
Python against the engine) and `buildExcelWorkbook` (`excel-workbook.ts`, `zip.ts`: a hidden sheet Python with one
code line in each cell and a loader `=PY` cell that runs it with `exec()`, a sheet of cases for each decision, a
sheet of all test cases with pass or fail, a sheet About); the stand-in `test/python/excel_sim.py` runs the `=PY`
cells as Excel does; workbooks checked in Excel on Windows, also after a save and a new open; models with DMN
imports done in 1.24.0: all loaded models go into the data as `units`, an element of an imported model is keyed
`namespace#id`, and `sort` with a function calls it in the order of the TimSort of V8). 216 (Camunda) later. Open: load the code of a target
only when it is used, when a file of the extension gets near 900 000 bytes (now `compile.mjs` is about 864 000 bytes and `ui/app.js` about 824 000); the
action `build_wizard` and a button of the Workbench build only wizards (the APM and JavaScript builds are the
command line and the function); the service file has settings for `apm`, `js`, `batch` and `python` (also for `excel`), more come with each target. The batch runner reads the
whole file into memory; a stream for very large files can come later.
`@trohde/dmn` on npm: 1.18.0 went public at 13:47 UTC on 11 December (Thomas published it by hand); Thomas
chose to keep it public. Releases of DMN Workbench published it up to 1.26.1 (trusted publishing; until 1.25.0
also `dmn-wizard`); since 1.26.2 only its own releases (tag `dmn-v<version>`) publish it.

**A DMN model as an APM package** (9 December 2026): Thomas asked for other targets of the compiler, for agents
that use the models, and later chose an APM package (his company has standardized on APM): "No mcp. Skills can
contain scripts!" Study page: https://claude.ai/artifact/CiJ4K4MWij5xiWztTRSBfi. Done in PR 205 (1.17.0):
`dmn-wizard build --target apm` (`buildDecisionPackage`): one skill whose script `decide.mjs` holds the engine
and makes the decisions (describe, decide with brief or full reason and missing inputs, check, `--record`), the
SHA-256 check of the model files, the instruction for AGENTS.md, the test cases must pass; `dmn-wizard test` with
a JUnit report; the "why" text and the test compare rule are shared with the workbench; a CI step installs the
example packages with the real APM CLI (0.40.0). Guide `docs/apm-package.md`. Open (later): a button in the
Wizard view or an assistant action for the APM build (now only the command line and the function); the phases 2
and 3 of the study (an HTTP API, a service sidecar); a test in the APM setup of the company by Thomas.
Black box test (9 December 2026, 1.17.3): the examples from the npm package, 635 expected values, bad inputs,
changed files, APM CLI 0.40.0 and an agent with `SKILL.md` alone; the faults are fixed in 1.17.3. Open (later):
the output of `describe "<decision>"` of a large model is long (86 KB for the EU bank example: the result schema
is most of it), more than an agent shows of a command; `SKILL.md` tells the agent to write it to a file. A
`describe` option for a part only (inputs, results) could help.
Second black box test (9 December 2026, 1.17.4): three other models (the policy trials AML Article 19, HUD letter
2014-02 and NIST 800-63-3 section 6), 268 expected values, no difference; the findings are fixed in 1.17.4. Open
(later): (1) `needs-input` asks for every field of an input, also a field that the decision does not read (for
example `Borrowers[1].name` of the HUD model, or all facts of a loan that the letter does not cover): the engine
could note which values the evaluation reads, and ask only for those. (2) The `why` of a FEEL expression is its
text, cut at a length; it does not say which branch of an `if` gave the result, and a table input that names
another decision ("Occasional transaction limit or more") does not show the value of that decision. An agent then
needs `--explain full`.
Last round (9 December 2026, 1.17.5): 17 models, 1,255 expected values, 5,900 changed cases (each field left out,
null, of a wrong type, unknown), the same output on each run, records, Node.js 18/20/22, APM install, update and
audit, two agents; the faults are fixed in 1.17.5. A second part on Windows (1.17.4 from npm, Windows PowerShell, APM
CLI 0.40.0) found 59 points (no wrong decision for right inputs);
the faults are fixed in 1.17.5 too. Still open (later): (1) and (2) above, also for `some`, `every` and a
conditional; (3) and (4) are done in 1.19.0 (the `why` of a decision service with input decisions has the rules of
the decisions inside it, and its result is in the type of the service); (5) a decision or a
business knowledge model of an imported model cannot be offered by itself; (6) a key given two times in the
inputs JSON: the last one counts, with no warning; (7) the CI runs the scripts with Node.js 20 only (a step with
Node.js 18 would keep the promise of `SKILL.md`); (8) `dmn check` of a wizard does not warn of a type that
the model does not define (the APM build does).

**Wizards in Confluence Cloud** (8 December 2026): Thomas asked how a wizard can run in Confluence Cloud and keep
its result. Forge is out (the admins of the bank do not install apps); the bank has the Marketplace macro HTML
Just Add+. A test on his own site showed that Just Add+ runs the whole wizard from the macro body ("Type your
own") when the file has no policy tag and no raw control characters. Done in PR 200 (1.16.0): `target:
"confluence"` (`--target confluence`, `build_wizard`), control characters escaped in every build, the button
"Copy for Confluence" (`copy-confluence`), and the guide `docs/wizard-confluence.md`. Open: a choice of the
target in the Wizard view (now only the assistant and the command line can make such a build); a test in the
Confluence of the bank by Thomas.

**Wider navigation styles for wizards** (8 December 2026): Thomas asked for `navigation.style` options that use
more of the horizontal space. Design page: https://claude.ai/artifact/LnppDVHcjVfNLtLQ8YQ3Mi. Thomas approved all
five (14:22 UTC): forms `tabs` (new default, replaces `steps`), `columns`, `overview`; guided `board` (new default)
and `band`; `outline` and `none` stay. Released in 1.15.0, in three PRs:

1. Done in PR 196 (base): width classes from the width of the wizard (`data-w`: l, m, s, xs), one button that
   opens the outline from the bottom in a wizard less than 480 px wide, `look.fields` (columns, single), document
   rows of a form (title, answers and Change in one row; a step to come shows what it needs; up to 1120 px).
2. Done in PR 198 (forms): `tabs`, `columns`, `overview`; `steps` and the automatic outline of a long form go.
   Examples: workload placement gets `columns`, disaster recovery gets `overview`. Columns warns from 8 steps.
3. Done in PR 199 (guided): `board` and `band` (the board is the band below 1080 px; the parts scroll below
   720 px). The report delivery example keeps `outline`.

**More settings in the Look tab** (8 December 2026): Thomas wanted `navigation.style` in the Look tab (his
screenshot: the steps to come of the EU bank example, a line each under the card in the document layout), and
asked which other settings are missing there. Done in 1.14.0 (PR 192): the group Navigation (`navigation.style` and
`navigation.progress`, with choices that fit the mode and the layout), the language (`language`), the Print
button (`export.explicitActions`), and `navigation.style: none` in the document layout of a form (no lines
for the steps to come). Not in the tab, on purpose: the words of `presentation` and `labels` (wording, in the
Text tab), `record`, Submit (it needs the address of the parent page), and the look of each field or
question (`display`, `icon`). Open, if Thomas wants it: a default `display` for all choices of a wizard (a
new key).

**Example EU bank workload placement** (8 December 2026), from a handoff: six models in
`examples/eu-bank-workload-placement`, 53 test cases, a form wizard, the docs, the clause list, and the tests of
the imported models (`packages/workbench/test/eu-bank-placement.test.ts`). It is on the web page as the third
example. Open points that it found:

- The search runs in FEEL: about 1 second for each 1 000 complete plans (22 seconds at the bound of 20 000).

**Wizard preview and sidecar text find each other** (8 December 2026): Thomas approved option B of
https://claude.ai/artifact/67iYcyRswxJ3qwGXWe6hAu with changes (no top bar, no "What Copilot gets" panel;
a tool bar on the selection; 2 PRs, then version 1.13.0). Thomas: the selection and a test of the wizard
must not conflict, so the cursor of the sidecar only marks the part and never changes the answers.

1. Done (PR 185): path marks in the preview (`@dmn-workbench/wizard/marks`), click and Alt/Shift click,
   the tool bar (Improve, Shorter, Ask…, Copy reference, Add to the sidecar), right click menus,
   "Follow the cursor" with "Show it" and example routes (`findRoutes`), "Back to my answers".
2. Done in this PR: `get_selection` gives the picked parts with their lines, `select {sidecarPath}`
   (marks only, never a change of the answers), `get_wizard_sidecar {path, lines}`, the Ask context as a
   map of keys instead of the cut of a long sidecar, the chat hosts put the picks into the context of the
   chat (`updateModelContext`).
3. Then: version 1.13.0.
4. Later: the form result page from the cursor (a test case with that result); the choices of a form field
   (`fields.<key>.choices.<value>`) as parts of their own.


**Richer wizard look and sidecar** (7 December 2026): Thomas approved the design (option B, "building
blocks": https://claude.ai/artifact/YUr4RUQs6y51Nn5WrEtUf5) with all recommendations. Greenfield: an
old key may change or go when the new design is cleaner. Five phases, one minor release for each.

Phase 1, navigation for long routes and loops (all in version 1.7.0):

1. Done: the route outline of a guided wizard. It replaces the step bar, the answer
   list and the route map. Parts from `stage`, a group for each design, a line for each answer; on a
   narrow screen a closed button above the card. `routeMap.title`, `routeMap.boundary`,
   `routeMap.nodes` and `mapSection` give a warning (not used).
2. Done: question titles with `{design}` and `{check}`, so that the 12 check questions do not have the
   same title. A label that the title names is not shown again below it, nor in brackets in the record.
3. Done: the key `navigation` for guided wizards: `style` (outline, none), `progress` (parts, answers,
   none), `parts` with titles and stages, and `repeat.title` (`{kind}`, `{id}`) for the name of a design.
   Not yet: `repeat.display: hub` (phase 5).
4. Done: progress from the model (`navigation.progress: model`, `progress.remaining` of the intake
   decision), and `navigation` for forms (`style: steps | none`, `progress: steps | none`).
   Moved to phase 3: the outline for long forms. No form today has more than 5 steps; the pages of
   phase 3 (`inputs`, `only`, `blocks`) make long forms, and the outline comes with them.

Phase 2, help (all in version 1.8.0):

1. Done: the key `tip` ("?" tips) on a guided question, choice and result, and on a form step, field,
   choice (radio buttons) and result value. The small part of Markdown (bold, italic, lists, line
   breaks, links). A link opens in a new tab; in a sandboxed frame the tip shows the address and Copy.
2. Done: `glossary` (terms marked once on each page, a tip for each, `source`, `also`) and Markdown in
   the other help texts. Not marked: the words of a choice, a label, a link or a tip.
3. Done: `look.help: inline | tips | panel`. Guided `tips`: "Why we ask" and its source go into the
   tip of the title. Guided `panel`: the help is in a panel at the side at 1280 px or more (narrower:
   as `inline`). Form `tips`: the help of a field, a group or a list goes into its tip. A form with
   `panel` gets a warning. The PSD2 example uses `panel`.

Phase 3, pages for forms (all in version 1.9.0):

1. Done: `inputs` (more inputs on one step, field keys start with the name of the input) and `only`
   (some fields of an input on a step; an input on more steps). The check, completion and renames in the
   editor know both keys.
2. Done: `blocks` on a form step (`section` with `fields`, `note` with `tone`, `text`, `quote` with
   `source`) and on a guided question (`note`, `text`, `quote`, with `place: above|below`). Moved to
   phase 4: the `picture` block, with the logo (both need the same rules for images in a sandboxed frame).
3. Done: `showIf` on a field or a block of a form step (FEEL on the answers; a hidden field sends null,
   is not required and is not in the record). A rename in the model changes the names in a condition,
   also the fields of a list item. Not done: a rename of a field in a path such as `Applicant.income`
   inside a condition (the check reports it); `showIf` on a whole step.
4. Done: the outline for long forms (moved from phase 1): `navigation.style: outline`, the default for a
   form with more than 5 steps; done steps show what was entered, the step on the page lists its sections.
   Not done: a jump forward to a step that was visited before (the outline goes back only, as the bar does).

Phase 4, look and choices (all in version 1.10.0):

1. Done: `look.theme` (`mode` light, dark or auto; `accent` with a contrast check of 4.5 to 1 for white
   text, tints and a dark mode text colour made from it; `surface` sand or white; `corners` 0 to 16;
   `font` names) and `look.density` (comfortable or compact). The colours are CSS variables on the root
   element (no style text at run time, so the content security policy stays as it is). A printed record is light.
2. Done: `display` of choices (list, cards, tiles, chips, segments, dropdown) on a guided question and a
   form field, and `icon` on a choice (76 built-in line icons). Moved to the logo PR: an icon from an SVG
   file next to the sidecar (the same rules as the logo and the picture block).
3. Done: `look.logo` (a file, or `file` and `alt`), the `picture` block (`alt` is necessary, `caption`)
   and an `icon` that is a picture file. PNG, SVG, JPEG, WebP or GIF next to the sidecar, at most 512 KB
   each and 2 MB together; the build checks the content and puts each file into the HTML file as a data
   address. The Wizard view reads the files from the folder of the model, also in the chat apps (ChatGPT,
   Claude; done after 1.10.0: before, they showed the file names).
4. Done: `look.layout: card | focus | document`. Focus: one question or step, large, with the route in a
   dialog behind a button in the header (guided: the help goes into the closed section under the choices).
   Document: all parts on one page, done parts are one line, the card is in its part. `conversation` came in phase 5.
5. Done: a Look tab in the Wizard view (`Text` | `Look` above the sidecar). Each control writes its key of
   `look` into the sidecar text (a default value takes the key out); the preview shows it with the answers.
   An accent that fails the contrast check stays in the field with the reason and is not written.

Gaps of phases 1 to 4, closed after 1.10.0:

1. Done: the JSON Schema of the sidecar that the design named for each phase
   (`docs/schemas/wizard-sidecar.schema.json`, made from `packages/workbench/src/wizard/schema.ts`; a test
   keeps it up to date and checks every sidecar of the repository against it).

Phase 5, guided wizards for any model (done in version 1.11.0):

1. Done: `model.contract: basic`. The intake decision returns only `action`, `question` (`key`, the loop
   `item`, `optionIds`), `modelVersion`, and optional `progress` and `reason`. `setMapValue` writes an
   answer by loop item, `{item}` and `itemLabels` name it, `formalDecision` is optional, only
   `presentation.title` is necessary (the other texts come from the built-in words), `why`, `source` and
   `help` of a question are optional. Example: `travel-claim`. Not done: the record and the outline do
   not show a loop item that has no answer yet.
2. Done: typed answers in guided mode (`control: yesno | number | date | text`, with `unit`, `min`, `max`,
   `placeholder`, `multiline`). Not done: a time or a date with a time; the route walk tries only
   sample values (the limits, or 0, a fixed date, a short text).
3. Done: hub for the loop of the designs (`navigation.parts[].repeat.display: hub`), with a warning before
   a changed answer removes the later answers. Not done: a hub for the loop items of the contract `basic`
   (the model chooses their order, so there is no question that adds one).
4. Done: `look.layout: conversation` (guided only; a form shows as `card`). The answers so far are a chat
   log with "Change"; the question card comes after it.

Done after 1.10.0: the examples use the keys of phases 1 to 4 (PSD2: parts and quotes of the regulation;
AWS: layout `document`, sections, notes, tips, `showIf`; loan, report, fleet and travel claim: displays,
descriptions, sections, a glossary and a logo). Each example starts with the line of the JSON Schema.

Done after 1.10.0: the agents have the information for each key of phases 1 to 5 (skill table "Which key
for which need", the same table in `docs/wizard-sidecar.md`, the prompt `write_wizard`, the text of
`get_wizard_sidecar`). A test checks that the description of the format (completion, reference, JSON
Schema) has each key of the check. Add each new key of phase 5 to the table.

**Wizards in SharePoint** (7 December 2026): a team at work runs a wizard in a SharePoint Online web
part and sent seven requests. One small pull request for each. All seven are in version 1.6.0.

1. Done: a build without inline scripts (`scripts: "external"`, `scriptBaseUrl`).
2. Done: a public compiler API with a version (`docs/wizard-compiler.md`), the npm package (`packages/wizard-cli`,
   since 1.18 `@trohde/dmn` with the command `dmn`) on npm (see below).
3. Done: builds that give the same bytes for the same input (`builtAt`: `inputs`, `now`, `none`).
4. Done: sidecar overrides at compile time (`sidecarOverrides`, `--overrides`).
5. Done: more in the Submit message (`fields`: types and labels; `about`: versions), its JSON Schema
   (`docs/schemas/`), and `export.submit.timeoutMs`.
6. Done: the document for an embedding host, `docs/wizard-embedding.md` (sandbox flags, what is off,
   `event.source`, the two policies).
7. Done: a waiting proposal stays after the workbench opens again (when the files are the same); the
   bar "Accepted, not saved yet" and the button "Accept and save".

The npm package `@trohde/dmn` (the command `dmn`): since its version 1.26.2 it has its own version and its own
release (CONTRIBUTING.md, part Releases). The merge of a pull request that changes the version in
`packages/wizard-cli/package.json` makes the tag `dmn-v<version>`. The job `npm` of `release.yml` then tests and
packs the package, makes a release on GitHub (not the latest) with `trohde-dmn-<version>.tgz`, and publishes the
package on npm by trusted publishing, with no token. The trusted publisher of `@trohde/dmn` (npmjs.com, the
package, Settings, Trusted publishing, GitHub Actions): user `ThomasRohde`, repository `dmn-workbench`, workflow
filename `release.yml`, no environment; it allows `npm publish`. The repository has the variable
`NPM_TRUSTED_PUBLISHING` with the value `true` and no secret `NPM_TOKEN`. `tag.yml` does not need
`id-token: write`: it starts `release.yml` as a run of its own (`gh workflow run`, not `workflow_call`), so npm
sees `release.yml`. The job does not publish a version that is on npm already. When the trusted publisher allows
only `npm stage publish`, `npm publish` fails and the job stages the version (`npm stage publish`); then the owner
approves it on npmjs.com (Staged Packages, with 2FA). npm can add a trusted publisher only to a package that
exists, so a new package goes to npm the first time by hand (`npm publish <address of the .tgz of a release>`).

Not done, from point 1: the Wizard view has no control for external scripts (the button always builds
one file). The preview does not load the script files from disk: it shows a copy with inline scripts.

**Version 1.1.0 is done** (Thomas, 5 December 2026: "Implement in 1 pr"). The plan was at
https://claude.ai/artifact/RGTgxoZSmKFpUxg33LHvB9 (project file `design/release-1.1-plan.html`). All of
it came in ONE pull request (115): the gap check for tables that collect,
sources as data, the TCK groups, the automatic update and Linux for the desktop app, the page "Code
signing policy", the editors for the boxed if, filter, for, some and every, type warnings for FEEL, the
five points for imported models, the wizard (drag, search, `language` with four more languages,
`results.fields`), and a view in a window of its own. What is left are the checks below.

Checks by Thomas after 1.1.0, each one time: (1) the application to the SignPath Foundation, with
`docs/code-signing-policy.md` and sign-in with two factors on GitHub; (2) the desktop app 1.1.0 finds the
next version by itself; (3) a boxed "for" and a type warning in the Copilot app; (4) a Danish wizard in
Teams; (5) a person who knows the language reads each word list of the wizard one time
(`packages/wizard/src/words`); (6) a view in a window of its own on a second screen, in the desktop app
and in the Copilot app; (7) a look at the Linux app.

**Version 1.0.0** (Thomas, 5 December 2026: "Proceed to implement. When all done and lights are green
cut 1.0.0"). The plan is at https://claude.ai/artifact/W7EnkuasxeafXHqrT77Ewu: about 20 small pull
requests (faults, quality gates, documents, two worked examples in `examples/`, the part "Examples" of
the web page), a release candidate, the checks by Thomas, then the tag. Done so far: the rename of a
type field, `required` on a step of a wizard, test files and sidecars that end in `.yml`, Escape in Export and Coverage,
the quality gates in CI, the two examples in `examples/` (they are tests too),
the wizard faults that the examples found, the document "What is stable" and the link "Examples".

The queue of Thomas for after release 0.6.0 (4 December 2026). One small pull request for each part.

- **6. Policy text to DMN** (Thomas follows all recommendations, 4 December 2026, and wants it
  "really useful and awesome"; report at https://claude.ai/artifact/6pj6SUsJ6x6TH4pWXw1Jxy; the full
  handover is in the project files, folder `policy-trials/handover/`: start with `HANDOVER.md`, then
  `policy-to-dmn.SKILL.md` and `skill-changes.md`). Part (1), the skills, is done: the new skill
  `policy-to-dmn` and the changes to the other skills. Each next part also changes skill text, as `skill-changes.md` says ("after function
  ..."). Part (2) is done too: `propose_change` refuses a field that an operation does not know,
  `set_table` and `set_hit_policy` take an aggregation (SUM, MIN, MAX, COUNT), and the check gives
  a warning when the type of a decision cannot be the result of its table. Part (3) is done: a
  check of the input of each test case, in the test rail ("39 passed, 20 with warnings") and in the
  answers of `propose_test_cases`, `run_tests`, `get_test_cases`, `evaluate_case`, `evaluate_cases`
  and `validate_model`. Part (4) is done: the read action `get_coverage`, the Coverage view (the
  button "Coverage" in the test rail), and a mark in a decision table on a rule that no test case
  reaches. The source of a rule is read from its note for now. Left: the second run of the four
  texts, then a check of 15 minutes in Copilot by Thomas. Later, as `HANDOVER.md` says: (D) the
  source of a rule and of an element as real data in `extensionElements`, and (E) a gap check that
  knows COLLECT. Version 0.7.0 has the parts (1) to (4). The check was done on 5 December 2026 with version 0.7.0:
the Copilot command line with the MCP server of the desktop app, on the PSD2 text (Articles 10 to
18). The skills loaded, each decision had its source, the assumptions were marked as notes on the
diagram, and the report came at the end. Two faults: the assistant did not show the clause list
and did not wait, and it wrote all 11 decisions as FEEL expressions. Version 0.8.0 has firmer
skill text for both. Left: the same check with version 0.8.0.
- **7. Tiled window layout.** The tiled layout is built and is the default (the layout button of the top
  bar, `packages/workbench/src/components/TilesView.tsx`, test part `ONLY=tiles`), with a maximize button
  on each group. The view is kept in a file of the user (`packages/host-core/src/view-store.ts`). Not seen
  by a person yet: the new bar of the desktop app, and that the canvas in the Copilot app gets its layout
  back after a new start.
  A view in a window of its own is built too (version 1.1): `components/Popout.tsx` draws the view again
  in the page `popout.html`, `windows.ts` knows the windows (the window where the user is, a listener on
  each window), `components/Overlays.tsx` shows the menus, the dialogs and the messages in the window
  where the user is, and `guard` in `packages/host-desktop/src/main.ts` allows that one page. Its limits:
  a window holds one view; a window is not opened again at the next start; a tab cannot be dragged from
  one window to the other; when the app gives no window (the Copilot app may do so: not seen yet), the
  button hides after the first try, and the mark `dmnwb.popout` in the kept view holds that.

- **The desktop app: checks by Thomas.** The desktop app is built
  (`packages/host-desktop`, `packages/host-mcp`, `docs/desktop-app.md`, `docs/mcp-server.md`; the
  plan was at https://claude.ai/artifact/CvsYJ6JoE2W1dU6ug9fPWM). The tests run the app and the
  packed app. Not seen by a person yet: (1) the app from the clone (`npm run desktop`), (2) a real
  assistant (for example Copilot in VS Code) with the settings from "Connect an assistant": it
  reads the model, and a proposal shows with Accept and Reject, (3) the installer on a PC.
- **Twelve warnings of `npm audit` (5 December 2026; seven on 3 December).** All come with `electron-builder`,
  the tool that builds the installer (`tar`, `minimatch` and others under `app-builder-lib`). They are not in
  the extension and not in the installed app. `npm audit fix` changes nothing, and there is no newer
  `electron-builder` than 26.18.1 (looked on 5 December 2026). Take a newer one when it comes. CI checks the
  packages that run (`npm audit --omit=dev`): they have no warning. The warning "Unsupported engine" of `npm ci` comes from `vitest` on Node 25: it supports Node
  22, 24 and 26.
- **The desktop app: later.** Sign the installer (Windows shows a warning now): Thomas applies to
  the SignPath Foundation with `docs/code-signing-policy.md`, and when it says yes, the release
  workflow gets a signing step. macOS waits for the Apple Developer Program. A person must look at
  the Linux app one time (CI starts it, no person has seen it). The key for the update list is made
  (`scripts/update-key.mjs`; the secret `UPDATE_SIGNING_KEY`, the public part in `update-keys.json`).

- **Copilot in the app: one check left** (Thomas). Confirmed in the Copilot app on 2 December
  2026: "Explain this decision", a proposal for "Add test cases for the limits", "Simplify the
  table" (answered with no change) and "Fix this cell". Still to see with the real agent: a
  proposal with several choices (`alternatives`).

**The help of the command `dmn`** (12 December 2026, Thomas: "I suspect it will have a hard time, because the help
is not very instructive"): a black box test with six fresh agents (three Sonnet, three Haiku) that had only the
installed command 1.26.0 and real tasks (a wizard with own words and SharePoint scripts, test cases with JUnit, an
APM skill and a decision with it, a JavaScript package, a batch run of a CSV with other column names and a compare
of two versions, a service file, a Python module and an Excel workbook). All finished, but they guessed the format
of the sidecar and of the test file, a test file with `tests:` or no cases gave "0 of 0 test cases pass" and exit
code 0, and each one-line error came with the full help. Done (1.27.0): a short `dmn --help`, the help of each
command (`dmn help build`, `dmn build --help`), the topics `sidecar`, `tests`, `service` and `decide` with examples
that a test keeps valid, one-line errors that name the help, hints for `decide`, `init` and other words that are not
commands, a check message that says what the mode means and that names the sidecar, a test file with no cases is
exit code 1 and keys that a run does not use give a warning, `values` in a column of the batch map (`yes` → true)
and an error for a key that the map does not know, a hint in the engine for a wrong boolean or number, the decide
command line after an APM or Python build, no "add test cases" warning with `--no-tests`, the Python module names a
file that it cannot read, and the About sheet of a workbook with no test cases. A second round with six new agents
on the new build and another model (a loan check with a decision service and a CSV with job codes) finished each
task with no failed attempt (the first round needed about 12 probes for the formats). Its points, also done: `dmn
help <target>` (what a target writes, what it needs, how to use it: the column map of a CSV, Python in Excel and the
Microsoft cloud), the form of the answer of `decide` and its exit codes in `dmn help decide`, a warning for a key of
`results.values` that the decision does not give (a typo), the sidecar that a build found is named in its output,
"help" and "tip" explained, the default module name, and the fields of each input in `examples/node.mjs` of a
JavaScript package with no test cases. Open (later): `dmn init` (a first sidecar and test file from the model); `dmn
decide` (one decision with no package); `batch.mjs map --csv <file>` (a map from the header row); a CSV output of
`batch.mjs run`; the exit code of `needs-input` is 4 in `decide.mjs` and 1 in the Python module and the batch runner
(each is promised, so it stays; the help says it); `--allow-missing` gives the status `decided` (promised; the help
warns); a sidecar with a wrong `model.decision` gives its other name errors only after that fix; a DMN error has no
line number; `dmn test` does not say which service or decisions it ran. compile.mjs is 877 KB of the 900 KB limit of
the extension files.

## Next

- **More for `dmn prove`** (14 December 2026, study https://claude.ai/artifact/CavAAibQyod3uD2miSzsMZ, first step
  in `@trohde/dmn` 1.31.0, see `docs/prove.md`). Next steps of the study, each one after a go of Thomas:
  - Rule-change proofs: for a proposed change, prove that only the inputs in the changed regions get a new answer
    (old table, new table and `tableLimits`). About 2 to 3 hours.
  - A FEEL reference engine in Lean for the part of FEEL that tables use, to compare with the TypeScript engine.
  - Not translated yet: cells that use a name (`> Limit`), dates and times, times, durations, text compared with
    `<`, and decision tables inside other expressions (also not in the gap check).
  - Policy facts in the sidecar, such as "a higher fraud rate never gives a higher threshold", proved by
    `dmn prove`.
  - A button in the workbench that runs the proofs, when the host can run Lean.
  - From Spot's check of 1.31.0: an option such as `--strict` (exit code 1 when a table is not translated), and
    for ANY with calculated outputs, a proof of `Complete` alone. With `--empty`, show one example input first,
    and say "missing intermediate result" for an empty calculated column.
  - Since 1.31.2, 8 tables of the examples are not translated, because a column reads a value with no type that
    the engine checks: the BKM parameter `facts` in eu-bank-workload-placement (component-eligibility 5 tables,
    placement-planning 1), a field of a call result in "Rejection", and the decision "Room options" in
    workshop-booking. Give these values a type in the models (and check that the tests still pass), so that Lean
    checks the tables again.
  - The examples have two gaps that both checks find: "Plan check" (placement-planning, a code that no rule names)
    and "Link row" (platform-catalogue, a pair of platforms in the other order). Look at them with the owner of
    the examples: maybe the caller never gives such values, and the column needs allowed values.

- **Challenge: move a shared range end between two rules** (13 December 2026, from the check of the agent Spot in
  Slack #workbench). The challenge changes one range end at a time. At a limit between two rules, such as
  `(1..20]` and `(20..240)`, one change makes an overlap or a gap, so the search often finds only incomplete runs.
  Also try to move the shared end in both rules at once, with no overlap and no gap. List the range ends that no
  test sits on in the report and in `docs/explore.md`.

- **The rules of the owner as a check** (12 December 2026, `scripts/repo-rules/`, workflow `rules.yml`). A replay
  on the 225 merges of main found 3 real faults (PR 233, the releases 1.6.0 and 1.12.0). Open points:
  - The rule "release only when no pull request is open" was broken 9 times in 62 releases, mostly by pull requests
    that were merged minutes later. It is a warning until Thomas decides its words (for example "no pull request of
    the same work"). The check on a pull request sees the state when it runs, not when the pull request is merged:
    `tag.yml` is the better place.
  - A word of the owner (a block that he lets through) has no place in the facts yet, for example a label on the
    pull request.
  - An APM build of the same model would let an agent ask the rules before it pushes or merges.
  - The check sends at most 4,000 added lines; five merges of main had more.

- **Policy tools: keep the returns after a review** (12 December 2026, from the review of #249). A review of selected
  answers closes Policy tools, and closing clears the answer files that were read. To select more answers, the author
  must read the files again. Keep the returns until the model file changes.

- **A rule change that is safe to review: the next two parts** (12 December 2026, a suggestion of the agent Spot in
  Slack #workbench, from two reviews of the project). Thomas chose to build part 1 first: the review of a proposal
  (version 1.28.0). Then:
  - Part 2, release a decision once, with two ways to use it: a pilot by hand on one example. One tag with the
    built wizard, the APM skill, a short review report (from the review of 1.28.0) and synthetic acceptance cases.
    Pin the model and its imports, the wizard settings, the engine version and the named outcome, and record the
    clock for a replay. A person who did not build it tests the files with only the release instructions. Compare
    the declared outcome. No registry and no MCP. Add a command only when the pilot shows the need.
  - Part 3, an agent hands a case to a person: the fictional travel claim (`packages/wizard/examples/`). An optional
    local script of the APM package runs the guided runtime: the agent asks only the next question. The person
    opens the case in the wizard, corrects a fact and finishes with no new input of the valid answers. The handoff
    is a small answer log with the release identity and the original answers. A range such as "50 EUR or less" is
    not an observed amount of 50 EUR. Refuse an answer log of another release, visibly. It needs a "continue from
    an answer log" screen in the built wizard (see Later, Wizard).
  - Spot's go/no-go checks: for the review, six paired comparisons with seeded faults against the old flow (catch
    at least 5 of 6, at least two more than before, at most one correct change refused, at most two minutes more);
    for the handoff, 12 synthetic cases that a fresh person finishes alone, with a bad log, a changed answer and a
    release that does not match.
- **The review of a change (1.28.0): what is not there yet.** Questions only at number limits: not at dates, text
  values or a limit that is a name. Only for a decision table with one result (hit policy Unique, Any, First or
  Priority; not Collect or the other hit policies with more results) and outputs that are fixed texts, numbers or
  true/false values. The command `dmn` has no review yet (`batch compare` compares two versions on a
  file of cases).
- **`dmn diff` shows only what changed** (Spot, 12 December 2026, on PR 246). A faulty change that leaves the
  result of a probe the same is not in the report: for the AWS limit moved to 20 minutes, the correct and the faulty
  change looked the same. Show each explicit review probe with its expected, old and new result. Until then, use the
  Review of the workbench for a number limit.

- **Copilot apps before 1.5.** The extension has a second way to start, for an app that has the SDK
  as `@github/copilot-sdk` (`packages/host-canvas/src/extension.ts`, test `sdk-shapes.test.ts`).
  Checked by Thomas in app 1.1.30: the canvas registers, a model opens, `get_model_summary` reads
  it. Not checked there yet: Accept and Reject of a proposal, `build_wizard`, and the requests from
  the canvas (`sendAndWait`). Remove the second way, and the note in the README, when 1.5 is the
  oldest app that is supported.
- **The web page: screenshots from the Copilot app.** The web page (`site/`, on GitHub Pages) shows
  the workbench from the development server. Add a screenshot of the canvas in the Copilot app when
  there is one without a personal path and without a font that is not free. Make the screenshots
  again when the look of the workbench changes (see `site/README.md`).
- **The web page: the video course is from version 1.28.1.** The course "A room for seven" (`site/src/pages/course.astro`,
  13 December 2026) shows the workbench of version 1.28.1. Make the video again when the parts that it shows
  change much (the layout, the test cases, Coverage, the review of a proposal, the Wizard view). The steps are in
  `site/README.md`, part "The course". The video has an English voice made by a computer. A course in Danish, or
  a version with a person's voice, is not planned.
- **The web page: the small points of the review of 12 December 2026.** An agent reviewed the page (correctness
  and use). The high and medium points are done, and since the web page has pages of its own (12 December 2026)
  each command has a Copy button. Still open: a short visible caption under each picture that says what it shows,
  and a shorter name of the link to the large picture; a larger picture for the small diagram of DMN and FEEL on
  a phone (it scrolls sideways on the page Learn DMN).
- **The command `dmn`: the medium and low points of the review of 12 December 2026.** An agent reviewed the
  command (report in the project files, `reviews/astra-2026-12-12/cli-review.md`). The high points are done in
  `@trohde/dmn` 1.27.2, and some others in 1.27.0 and 1.27.1. Still open (as the report says; not all checked again): a JUnit or JSON report of an earlier run stays
  when `test` stops with exit 2 (a missing test file or model); a text result `"003"` passes against the number 3; a
  case that gives the value of a decision as an input passes with no warning; a CSV cell `"2"0` and two columns with
  one name are read with no warning; `values` of the column map for a number column is not used; Excel rounds and
  reads durations in its test sheet another way than the engine (2.675, `P12M`); a repeated `--tests`, `--target` or
  `--out` takes the last one with no warning; a model named `x.wizard.dmn` finds the sidecar of `x`; a missing file
  and a wrong decision give different error formats with `--json`; exit 1 for a wrong option of a package build; the
  Excel rebuild forgets `--package-version`; a version such as `1.0.0-01` passes the build and fails in npm;
  `--out --jsno` writes a file named `--jsno`; a warning of a passing `--json` run is only on the error output; a
  build with no Python says less than it could; `decide.mjs` says "not a JSON object" for a missing file.
- **The Excel workbook: a repair prompt in one copy (12 December 2026).** When Codex tested the new look of the
  workbook (PR 239), Excel repaired four sheets of one downloaded copy of the PSD2 workbook and removed the Python part
  and the `=PY` cells. The same file in its folder, and a copy from a ZIP file, opened with no repair and with all 175
  `=PY` cells. The four sheets are the sheets with `=PY` cells, and their XML is correct (checked in the review). Find
  out if a workbook from before the new look (1.27.1) gives the same prompt when it is opened in the same way, and what
  in the download causes it.
- **The Help: the small points of the review of 12 December 2026.** An agent read the Help against the
  product (correctness and use). The high and medium points are done in 1.27.1. Still open: in Focus, the copy
  commands of a rule and of a column, and the limit of 20 calls of a BKM; the words of the FEEL rounding
  functions ("away from zero"), `floor(2)` and `meets`; the setting Buttons of the result page, the warning for
  `results.values` and the correction "Write a number"; JSON Lines of the batch target, `dmn help batch`,
  `dmn help service` and `dmn help confluence`, and the Confluence build against the copied documents; the
  Help keys in the sheet of shortcuts, and the keys Ctrl K and Ctrl I in the note editor; the arrow of a FEEL
  row in a narrow Help; the contrast of the border of an input and of the numbers; the words "pill" and
  "rail", APM in full at its first use, a shorter paragraph on results; a mark that a table scrolls sideways.
- **Print from the Help in the chat hosts.** The test frames of the ChatGPT and Claude hosts block the print
  dialog: their sandbox has no `allow-modals` (Spot, 12 December 2026). Print from the Help in a tile works in the
  browser. Check Print in the real ChatGPT and Claude apps. If they block it too, hide the Print button there or
  say why it does not work.
- **More quality gates.** CI has a small set since 5 December 2026: `npm run check:format` (the rules of
  `.editorconfig`, no `debugger`, no test with `.only`), TypeScript with `noUnusedLocals` and
  `noFallthroughCasesInSwitch`, `npm audit` for the packages that run, and the browser tests of the wizard.
  Open: a real linter (ESLint or oxlint) and a number for test coverage. No tool was added for 1.0.0, so
  that no file had to be formatted again.
- **Watch the browser tests on Linux.** Three timing faults showed in CI on 2 December 2026 and are
  corrected. If a check fails now and then, find the cause; do not only run it again. On Windows, three
  local runs of 2 December 2026 stopped at a different place each time (the Copilot actions of the
  Wizard view, an import that did not load, the status of the sidecar after typing). The cause of the
  second was a race in the file picker of the Imports panel, now corrected. The other two are open.
  In CI, the check "the tests file keeps comments and formatting on save" failed one time on
  2 December 2026, on a change of TODO.md only. The cause is open.
  On 5 December 2026, three local runs on a busy machine stopped in the Coverage part: after two
  letters in the box of "Go to", the focus went to a button of the page (class `btn ghost sm`), the
  other keys went to that button, and "Go to" stayed open. The test now writes into the box itself.
  The cause was found on 5 December 2026 with a record of each call of `focus()`: a dialog that closed gave
  the focus back to its button a moment later, when "Go to" was open already. Corrected in
  `useDialogFocus` (`packages/workbench/src/components/Dialogs.tsx`).
- **The plugin in other places.** The plugin was checked in the Copilot app on 3 December 2026 (the
  canvas opens, the five skills are listed, the agent uses them). Open: add it to the marketplace
  repository of Thomas, if he wants that.
- **New major versions of the libraries.** Dependabot proposes minor and patch versions only, once
  a month. Look for new major versions by hand from time to time (`npm outdated`).

## Later

Known limits and gaps, by part. None of them stops the use of the product.

### Engine

- DMN TCK, level 3: 20 results still fail (14 need Java functions; 4 ask that a context with a
  missing field does not fit its type, and the engine takes a missing field as null on purpose; 1
  gives a value as input for an imported decision; 1 expects `exp(-1)` with 8 digits). 18 are
  skipped because they call a BKM or decision service directly.
- The gap and overlap check answers "cannot be checked" for: text compared with `<` or a range,
  numbers with more than 15 digits or beyond 2^53, a column that only tests for null, and tables with
  very many different limits. It could sample these cases.
- Imports: a model imported twice shares one set of input values (as DMN 1.6 and the TCK do).
  `validateModel` checks the main model only. An input value cannot replace the result of an
  imported decision (TCK `1162-import-same-name`, test 02).
- `sqrt`, `log`, `exp` and powers that are not whole numbers work in binary with 15 digits. For a
  number that is too large or too small for a binary number (beyond about 1e308, or nearer to 0
  than about 1e-308) they give null with a clear problem. A decimal-aware version would give a result.
- Java and PMML functions are kept in the file but not evaluated.
- A boxed conditional, filter, for, some or every with a shape that is not of the standard (two
  expressions in one box, an attribute that is not known) is kept as XML and evaluated, but the workbench
  cannot edit it. The test of a boxed filter is checked for its grammar only: a name that is not known
  there can be a field of an item.
- The static types for FEEL (version 1.1) say nothing where the type is not known: an input or a decision
  with a type that is not declared and cannot be read from the logic, a list with values of more than one
  type, the test of a boxed filter in an editor, an element of an imported model with an import of two
  levels. A type written as `context<...>`, `function<...>` or `range<...>` counts as not known.

### Workbench

- From the two worked examples (5 December 2026), not done: a guided question is a choice only; the
  exports (documentation, diagram) have no command line and no action, only the Export dialog.
- A table in a Markdown note has no cells that span, and the picture of the diagram and the documentation
  show each row as one line of text.
- Two copies of the extension (for the computer, in the project folder, or in the plugin): the app says that
  the canvas "dmn-workbench" is provided by multiple extensions, and the canvas does not open. The program
  cannot tell the user: the extension starts only when its canvas opens, and in this case it never opens. The
  README, the README of the extension and the web page say what to do (looked at on 5 December 2026).
- The rename of a type field changes the uses that it can read for sure, and names the other elements. It does
  not see a value of the type that FEEL text builds inside another value (a context in a context, an argument
  of a boxed invocation). In the test of a boxed filter a field is changed when the model says the type of the
  list; else the element is named. A full answer needs static FEEL types.
- Imported models, what is missing or weak:
  - Imported elements are read only. The Map shows the line between two imported elements (version 1.1), and
    it cannot be changed here.
  - Only files of the workspace are loaded. A web address in `locationURI` is not.
  - Removing an import does not touch FEEL text; a rename of an import is a text replace with rules (as element renames).
  - An imported decision service is one box on the Map with the names of its output decisions. Its decisions are
    listed in Focus. The Map does not draw the frame with the decisions inside it.
  - A model that is imported under two names: its elements are in the lists under each name. On the Map an
    element is one node with the first name, and the node says the other name under it.
  - Imported models are not part of undo: a change of an imported file on disk is loaded at once.
  - Columns for imported results in the test rail are kept with the view of the user: in the view file in the
    Copilot app and the desktop app, in the store of the browser for the dev server. They are not in the
    workspace, so another user does not get them.
- Decision table: the text of a merged cell sits at the top of the group, not in the middle. A split
  cell is forgotten when another table opens. No sticky header for large tables.
- Decision service frames on the Map cannot be resized by hand; auto layout can put other nodes
  inside a frame.
- Values of context entries show only for a decision, not for a BKM body or for lists.
- Renaming a context entry does not rename its uses in later entries.
- The answer panel of Ask Copilot shows only simple Markdown.
- The Copilot app loads the page of the canvas only when the session shows in its panel. An agent action for
  a canvas that does not show waits 10 seconds and then says what to do. An older canvas tab that the app keeps
  after a restart must be closed by hand.
- Copilot actions: none inside nested tables of boxed expressions; a cell that is being edited has
  no button of its own; the test rail column action has no visible button (right-click or
  Shift F10 only); the agent cannot move nodes, so "tidy the layout" is renames only.
- A sidecar that was created, saved and then undone is removed on save; there is no general
  "delete file" in the workbench.
- The line of an element that needs itself (a recursive BKM, such as "Compound" in the fleet sample) is saved
  with two equal points. The sample file has a small loop written by hand; a save from the workbench writes
  the two equal points again.

### Wizard

- Lists: a drag moves an item inside its own list only, and not while a search hides items. The search of
  a long choice list is a box over the list; a choice list in a row of a table has none.
- Without a sidecar the item line and the headline of the result are guesses from field names.
- No saving between visits. The record carries the answer log, but there is no "paste a log" screen
  in the built HTML file.
- In a sandboxed frame, Download shows the text instead, and Print is off.
- Built-in words: English, Danish, Swedish, Norwegian and German (`language`). A person who knows the
  language should read each word list once. What stays English in every language: the messages of the
  engine about a wrong value, the names from the model, a few technical lines of the record (the lines with
  the model and the versions), and the fallback texts of a guided wizard that the sidecar must give anyway.
  The word for one item of a list comes from the English name of the list; in another language set
  `itemName`. Dates and numbers follow the system of the user, not the language of the sidecar.
- More export targets from the first plan: Microsoft Power Platform. A wizard in a frame can now send its
  result to the parent page (`export.submit`), and that page can save it to a SharePoint list.

## Postponed

- **Model functions (Copilot as the engine behind a BKM).** Postponed by Thomas on 2 December 2026
  to a later project, if needed. The study and design are in
  `docs/background/copilot-model-functions-study.md`; a test extension that shows which Copilot SDK routes work
  is in `docs/background/model-probe-extension.mjs.txt` (not installed, not run).
- **Import of decision logs from Excel or CSV** (GitHub issue 62). Postponed by Thomas on 4 December 2026:
  "Skip excel for now".
- **Real PMML scoring** (scorecards, trees, regression from `.pmml` files). Not asked for yet; noted
  in the study as a separate, smaller feature.

## Decided (not open)

- **Links in a saved documentation page.** Thomas decided on 8 December 2026 that the host takes a link
  (`<a>`) in a saved HTML page, only with an `https:` address and with no attribute that acts
  (`packages/host-core/src/export-markup.ts`). The page shows another address as text. Nothing is left to do.

- **Danske fonts.** Thomas decided on 1 December 2026 not to include the font files. The UI uses the
  font when it is installed, and the system font when it is not. Nothing is left to do.
- **Metadata of the extension.** Checked in the Copilot app on 3 December 2026 (SDK 1.0.115-7). An
  extension has no description, version or icon of its own: the app shows the name of its folder.
  With `extension.json` the extension is dormant until the canvas is used, and then it starts. The
  icon of a canvas must be a `.png` file, or the extension does not load. The app shows the icon
  nowhere that we could find. Nothing is left to do.
