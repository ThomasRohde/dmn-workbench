# TODO

Open work for DMN Workbench. Keep this file up to date: add an item when something is put off,
and remove it when it is done. Newest decisions are at the top of each list.

Last update: 2 December 2026.

## In work now

- Nothing at the moment. (Imported models in the workbench are done: see the list under "Workbench"
  for what is missing or weak.)

## Next

- **Make the repository production grade.** Asked for by Thomas on 2 December 2026; not started.
  - A root `README.md`: what the product is, a picture, how to install the extension in Copilot,
    how to build and test, the layout of the repository.
  - Documents: an architecture overview, the engine API, the wizard sidecar format, the Copilot
    actions, and how the extension talks to the page. Tidy the `docs` folder (plans and studies
    apart from reference).
  - `LICENSE`, `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md`, and versions for the packages.
  - Releases: a tagged build of the extension to download, with release notes.
  - Quality gates: lint and format rules, the browser tests in CI, test coverage, dependency
    updates, and a check of the size of the bundle.
  - Clean-up: remove the canvas-probe test extension and other left-overs, and review the names of
    the packages and scripts.
- **Copilot in the app: one check left.** Confirmed by Thomas in the Copilot app on 2 December
  2026: "Explain this decision", a proposal for "Add test cases for the limits", "Simplify the
  table" (answered with no change) and "Fix this cell". Still to see with the real agent: a
  proposal with several choices (`alternatives`).
- **CI: browser tests.** `.github/workflows/ci.yml` builds, type checks and runs the unit tests on
  every pull request. The browser smoke tests (`npm run check`) still run by hand: they need
  Playwright, which is not a dependency of the project.
- **Help text review.** Much of the help was written from the code. Read it against the product and
  correct it; add "Help without an open model" to the browser test.
- **Top bar at normal width.** With five views the file name is cut short at 1360 px.

## Engine

- Rename of a type field does not update FEEL text or test files.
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
  them as XML and the workbench cannot edit them.
- Static types for FEEL expressions (to show type errors while typing) do not exist.

## Workbench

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
- Copilot actions: none inside nested tables of boxed expressions; a cell that is being edited has
  no button of its own; the test rail column action has no visible button (right-click or
  Shift F10 only); the agent cannot move nodes, so "tidy the layout" is renames only.
- A sidecar that was created, saved and then undone is removed on save; there is no general
  "delete file" in the workbench.
- The fleet insurance sample has no diagram positions, so the Map uses auto layout and is crowded.

## Wizard

- Without `required` in the sidecar no field is marked, and an empty field does not stop a step.
- Lists: rows move with the keyboard only (Alt+Arrow); no drag and drop; no search in long lists.
- Without a sidecar the item line and the headline of the result are guesses from field names.
- No saving between visits. The record carries the answer log, but there is no "paste a log" screen
  in the built HTML file.
- In a sandboxed frame, Download shows the text instead, and Print is off.
- Built-in words are English only (the sidecar can replace them).
- More export targets from the first plan: Microsoft Power Platform, with results in SharePoint Lists.

## Postponed

- **Model functions (Copilot as the engine behind a BKM).** Postponed by Thomas on 2 December 2026
  to a later project, if needed. The study and design are in
  `docs/copilot-model-functions-study.md`; a test extension that shows which Copilot SDK routes work
  is in `docs/model-probe-extension.mjs.txt` (not installed, not run).
- **Real PMML scoring** (scorecards, trees, regression from `.pmml` files). Not asked for yet; noted
  in the study as a separate, smaller feature.

## Decided (not open)

- **Danske fonts.** Thomas decided on 1 December 2026 not to include the font files. The UI uses the
  font when it is installed, and the system font when it is not. Nothing is left to do.
