# TODO

Open work for DMN Workbench. Keep this file up to date: add an item when something is put off,
and remove it when it is done. The lists are in the order of priority: "Now" first.

Last update: 4 December 2026 (version 0.6.0: readable values for business users, tables in the test
case editor, numbers and dates in the language of the system, `create_model` and `evaluate_cases`
for the assistant, and the fixes for the issues that Codex found).

State: everything is merged into `main`. No pull request and no other branch is open. All packages
have version 0.6.0. Version 0.3.0 was the first release (tag `v0.3.0`). Versions 0.4.0 and 0.4.1
have their tags. Versions 0.5.0, 0.5.1, 0.5.2, 0.5.3 and 0.6.0 have their tags, each with the installer of the desktop app in the release.

## Now

The queue of Thomas for after release 0.6.0 (4 December 2026). One small pull request for each part.

- **4. Wizard host preview** (plan approved by Thomas on 4 December 2026; point 4 of the queue after 0.6.0;
  design, revision 2, at https://claude.ai/artifact/VY4Jd2jgZUiuXeGc25hQaZ). The "Open" button of a
  built wizard becomes "Preview" (main) and "Open the file" (as today). Preview opens the system
  browser on a new preview page of the host-core server. Left: the built wizard in a sandboxed frame
  (`allow-scripts allow-forms`, `srcdoc`) in a neutral stand-in host page. Right: "1 Message to the
  host" (readable values from `value-shape.ts`, the record, Technical details, a Readable / JSON
  switch, Copy JSON) and "2 Answer of the host": Saved (default, automatic), Error with a text, or
  No answer, and a switch "Ask me each time". One host only, and no product names in the preview.
  Six small pull requests: (1) the preview route in host-core, only for files that this process
  built; (2) the preview page and the message panel, plain TypeScript, new package
  `packages/preview`; (3) the answers of the host, where a second try with the same id is marked;
  (4) buttons, help and docs; (5) `build_wizard` returns the preview address, a new action
  `preview_wizard`, and the skill text; (6) browser tests in CI. Main risk: a sidecar with a
  `targetOrigin` other than `*` makes the browser drop the message for a local page. Fix: a preview
  copy in memory with only that setting changed (the file on disk stays, and Technical details shows
  the real address). A strict CSP on the preview page.
- **5. Export for publication, for example to Confluence.** Great export options: the diagram as SVG
  or PNG, decision tables and documentation as HTML or Markdown that pastes well. Thomas chose all
  four formats on 4 December 2026, and uses Confluence Cloud: (1) copy a table or the whole model as
  formatted content that pastes into Confluence, Word, Outlook and Teams, (2) the model
  documentation as one HTML file that prints well to PDF, (3) the diagram as SVG and PNG, to a file
  or to the clipboard, (4) Markdown for wikis. No direct upload to Confluence.
- **6. Policy text to DMN** (Thomas follows all recommendations, 4 December 2026, and wants it
  "really useful and awesome"; report at https://claude.ai/artifact/6pj6SUsJ6x6TH4pWXw1Jxy; the full
  handover is in the project files, folder `policy-trials/handover/`: start with `HANDOVER.md`, then
  `policy-to-dmn.SKILL.md` and `skill-changes.md`). Order: (1) skills: the new skill `policy-to-dmn`
  and the changes to the other skills, with the places that count five skills; (2) strict
  operations: `propose_change` refuses fields that it does not know, `set_table` and
  `set_hit_policy` take an aggregation (SUM, MIN, MAX, COUNT), and a warning when the type of a
  decision cannot be the result of its table; (3) a type check of test input (`propose_test_cases`,
  `evaluate_case`, `evaluate_cases`, `run_tests`, `validate_model`, and the test rail says
  "39 passed, 20 with warnings"); (4) a read action `get_coverage` and a Coverage view, with the
  source of each rule stored as real data in `extensionElements`. Then the second run of the four
  texts, then a check of 15 minutes in Copilot by Thomas. Further functions later, as `HANDOVER.md`
  says.
- **7. Tiled window layout with dockview** (asked by Thomas on 4 December 2026, after the six points
  before). Use `dockview-core` (plain TypeScript, MIT) in the desktop app and in the Copilot canvas
  (the canvas can be full screen in the Copilot app). Wanted: tabs, splits and drag to dock; pop out
  a view to another screen (the popout groups of dockview: check how they work in Electron, and if
  the canvas allows `window.open`); close a view and bring it back from a "Views" menu; the layout
  is remembered; the look follows the light and the dark theme. Start with a short trial and show it
  to Thomas before the full build.

- **The desktop app: checks by Thomas.** The desktop app is built
  (`packages/host-desktop`, `packages/host-mcp`, `docs/desktop-app.md`, `docs/mcp-server.md`; the
  plan was at https://claude.ai/artifact/CvsYJ6JoE2W1dU6ug9fPWM). The tests run the app and the
  packed app. Not seen by a person yet: (1) the app from the clone (`npm run desktop`), (2) a real
  assistant (for example Copilot in VS Code) with the settings from "Connect an assistant": it
  reads the model, and a proposal shows with Accept and Reject, (3) the installer on a PC.
- **Seven warnings of `npm audit` (3 December 2026).** All come with `electron-builder`, the tool that builds
  the installer (`tar`, `minimatch` and others under `app-builder-lib`). They are not in the extension and not
  in the installed app. `npm audit fix` changes nothing; the fix needs a newer `electron-builder`. Take it when
  there is one. The warning "Unsupported engine" of `npm ci` comes from `vitest` on Node 25: it supports Node
  22, 24 and 26.
- **The desktop app: later.** Sign the installer (Windows shows a warning now). Automatic update.
  macOS and Linux.

- **Copilot in the app: one check left** (Thomas). Confirmed in the Copilot app on 2 December
  2026: "Explain this decision", a proposal for "Add test cases for the limits", "Simplify the
  table" (answered with no change) and "Fix this cell". Still to see with the real agent: a
  proposal with several choices (`alternatives`).

## Next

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
- **Help text review.** Much of the help was written from the code. Read it against the product and
  correct it; add "Help without an open model" to the browser test.
- **More quality gates.** Lint and format rules and test coverage. (The size of the files of the
  extension has a test since 0.3.2: no file is larger than 900 000 bytes, because the Copilot app
  installs no file that is larger than 1 000 000 bytes.)
- **The browser tests of the wizard in CI.** CI runs the browser smoke tests of the workbench. The
  wizard tests (`npm run test:browser -w @dmn-workbench/wizard`) still run by hand.
- **Tests and sidecars that end in `.yml`.** The server reads and writes `<name>.tests.yml` and
  `<name>.wizard.yml`, but the page uses only the `.yaml` names, so such a file is not found as the
  tests or the sidecar of its model. Support both names, or refuse `.yml`.
- **Watch the browser tests on Linux.** Three timing faults showed in CI on 2 December 2026 and are
  corrected. If a check fails now and then, find the cause; do not only run it again. On Windows, three
  local runs of 2 December 2026 stopped at a different place each time (the Copilot actions of the
  Wizard view, an import that did not load, the status of the sidecar after typing). The cause of the
  second was a race in the file picker of the Imports panel, now corrected. The other two are open.
  In CI, the check "the tests file keeps comments and formatting on save" failed one time on
  2 December 2026, on a change of TODO.md only. The cause is open.
- **Two copies of the extension.** Seen in the Copilot app on 3 December 2026: with two copies of
  the extension (for the computer, in the project folder, or in the plugin), the app says that the
  canvas "dmn-workbench" is provided by multiple extensions, and the canvas does not open. The
  READMEs warn about it. Open: find out if the program can see the other copy and tell the user.
- **The plugin in other places.** The plugin was checked in the Copilot app on 3 December 2026 (the
  canvas opens, the five skills are listed, the agent uses them). Open: add it to the marketplace
  repository of Thomas, if he wants that.
- **Rename of a type field** does not update FEEL text or test files. (The largest gap in the
  renames: the model can break without a message at the place of the change.)
- **Wizard: required fields.** Without `required` in the sidecar no field is marked, and an empty
  field does not stop a step.
- **New major versions of the libraries.** Dependabot proposes minor and patch versions only, once
  a month. Look for new major versions by hand from time to time (`npm outdated`).

## Later

Known limits and gaps, by part. None of them stops the use of the product.

### Engine

- DMN TCK, level 3: 124 results still fail (the largest groups: regular-expression flags in
  `matches`, Java functions, some type conversions, time zone equality). 18 are skipped because
  they call a BKM or decision service directly.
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
- The boxed expressions conditional, filter, for, some and every are evaluated, but the model keeps
  them as XML and the workbench cannot edit them. `get_element` shows their parts and their XML.
- Static types for FEEL expressions (to show type errors while typing) do not exist.

### Workbench

- Imported models, what is missing or weak:
  - Imported elements are read only, and lines between two imported elements are not drawn on the Map.
  - Only files of the workspace are loaded. A web address in `locationURI` is not.
  - The list of problems covers the open model. An imported model shows its own problems only when it is opened.
  - Removing an import does not touch FEEL text; a rename of an import is a text replace with rules (as element renames).
  - "Try it" and the list of calls do not show for an imported BKM in Focus; an imported decision service shows as a
    plain box without its decisions.
  - The wizard starter (`Create sidecar`) makes steps for the inputs of the model only; the wizard still asks for
    imported inputs. A rename of an import updates input and decision names in the sidecar, not field paths.
  - A model that is imported under two names shows its elements under the first name on the Map.
  - Imported models are not part of undo: a change of an imported file on disk is loaded at once.
  - When "Choose the file…" picks a file with another namespace, the import takes that namespace without asking.
  - Columns for imported results in the test rail are kept in the browser (local storage), not in a file.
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

- Lists: rows move with the keyboard only (Alt+Arrow); no drag and drop; no search in long lists.
- Without a sidecar the item line and the headline of the result are guesses from field names.
- No saving between visits. The record carries the answer log, but there is no "paste a log" screen
  in the built HTML file.
- In a sandboxed frame, Download shows the text instead, and Print is off.
- Built-in words are English only (the sidecar can replace them).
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

- **Danske fonts.** Thomas decided on 1 December 2026 not to include the font files. The UI uses the
  font when it is installed, and the system font when it is not. Nothing is left to do.
- **Metadata of the extension.** Checked in the Copilot app on 3 December 2026 (SDK 1.0.115-7). An
  extension has no description, version or icon of its own: the app shows the name of its folder.
  With `extension.json` the extension is dormant until the canvas is used, and then it starts. The
  icon of a canvas must be a `.png` file, or the extension does not load. The app shows the icon
  nowhere that we could find. Nothing is left to do.
