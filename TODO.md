# TODO

Open work for DMN Workbench. Keep this file up to date: add an item when something is put off,
and remove it when it is done. Newest decisions are at the top of each list.

Last update: 2 December 2026.

## In work now

- **Imported models in the workbench.** Load imports, an imports panel, imported nodes on the Map,
  qualified names in editors and tests, wizards for models with imports. The engine part is done.

## Next

- **Copilot in the app: two checks left.** Confirmed by Thomas in the Copilot app on 2 December
  2026: "Explain this decision" works, and "Add test cases for the limits" comes back as a proposal
  linked to the request, with Accept and Reject. Still to check with the real agent: it uses
  `alternatives` when asked for choices, and makes a small change (`set_cell`) for "Fix this cell".
- **Help: describe the Copilot menus.** The help text does not cover them yet (only the Shift F10
  line in the shortcuts).
- **CI.** The repository has no automatic test run. All tests were run by hand on Windows.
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
