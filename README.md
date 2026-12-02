# DMN Workbench

DMN Workbench is a GitHub Copilot canvas extension. With it you build, test and manage decision
models in DMN (Decision Model and Notation), with FEEL expressions and BKMs (business knowledge
models).

It is for people who write business decisions as DMN models: business analysts, rule authors and
developers. You change the model on the screen. The decision engine runs all test cases again after
every change. Copilot can read the model, check it and propose changes.

All parts are written for this project: the DMN reader and writer, the FEEL evaluator, the decision
table editor and the diagram. The project does not use dmn-js or KIE.

## Features

- **Five views.** Map, Focus, Split, Wizard and Help.
  - **Map** shows the decisions, the inputs, the BKMs and the lines between them. You build the
    structure here.
  - **Focus** is the editor for the selected node: its decision table or its FEEL expression, and
    why the result came out.
  - **Split** shows Map and Focus side by side. A narrow panel has no Split.
  - **Wizard** shows a questionnaire that is made from the model.
  - **Help** is the manual, with FEEL examples that you can change and run.
- **Decision tables in the standard DMN notation.** All hit policies: UNIQUE, FIRST, PRIORITY, ANY,
  COLLECT (with SUM, MIN, MAX, COUNT), RULE ORDER and OUTPUT ORDER.
- **FEEL editor.** Syntax colours, completion and problems while you type.
- **Test cases.** The test cases are in a YAML file next to the model. The test rail at the bottom
  of the screen shows pass or fail for each case. The selected case gives the values that you see
  on the Map and in Focus.
- **Gap and overlap check.** The check finds input values that no rule covers, and input values
  that more than one rule covers.
- **Imported models.** A model can use the decisions, inputs, BKMs and data types of another model
  of the workspace. Imported elements are read only.
- **Wizards.** A wizard is a questionnaire made from the model. A YAML file (the "sidecar") adds the
  wording. `Build HTML file` compiles the wizard to one HTML file that runs alone.
- **Copilot actions and proposals.** Most things on the screen have a Copilot menu with ready-made
  requests. Copilot does not change the model. It makes a proposal, and you accept or reject it.

A model is up to four files with the same name, next to each other:

| File | Content |
|---|---|
| `name.dmn` | The model. The workbench reads DMN 1.1 to 1.6 and writes DMN 1.6. |
| `name.tests.yaml` | The test cases. |
| `name.wizard.yaml` | The wizard sidecar. |
| `name.wizard.html` | The built wizard. |

## Install the extension in the GitHub Copilot app

The extension is the folder `.github/extensions/dmn-workbench`. The folder is complete: it has the
extension program (`extension.mjs`), the built user interface (`ui/`) and the wizard compiler
(`wizard/`). You do not have to build it.

This is what the repository confirms:

1. The folder must be at `.github/extensions/dmn-workbench` in the workspace that the Copilot
   session works in. When you open this repository as the workspace, the folder is in the correct
   place. To use the workbench with other models, copy the folder to the same path in that
   workspace.
2. The extension loads when a Copilot session starts. Start a new session after you add the folder,
   and after each rebuild.
3. The extension gives the session a canvas with the name `DMN Workbench`. The canvas has an
   optional input `file`: the path of a `.dmn` file, relative to the workspace root.
4. The workbench shows the `.dmn` files of the working folder of the session.

The repository has no written procedure for the Copilot app itself (which version of the app is
necessary, and how you open a canvas there). The extension imports `@microsoft/copilot-sdk/extension`.
This package is not a dependency of the repository, so the Copilot app must supply it.

## Run it in a browser for development

You do not need the Copilot app to work on the workbench. You need Node.js and npm. CI uses
Node.js 22.

```
npm ci
npm run build
npm run dev -w @dmn-workbench/workbench
```

Then open http://127.0.0.1:5173/ .

- `npm run build` is necessary one time, because the wizard and the workbench use the built engine.
- `npm run dev` builds the user interface and starts the extension program in development mode.
- The workspace is the folder `packages/workbench`, so the workbench shows the sample models in
  `packages/workbench/samples`.
- In development mode there is no Copilot. An "Ask Copilot" request is not sent. The panel shows
  the text that Copilot would get.
- `npm run watch -w @dmn-workbench/workbench` builds the user interface again after each change.

To use another workspace folder, start the extension program directly:

```
node .github/extensions/dmn-workbench/extension.mjs --dev --port 5173 --root <workspace folder>
```

## Build and test

Run these commands in the repository root.

| Command | What it does |
|---|---|
| `npm ci` | Installs the dependencies. |
| `npm run build` | Builds the engine, the wizard and the workbench. It writes the extension bundle to `.github/extensions/dmn-workbench`. |
| `npm test` | Runs the unit tests of all packages (vitest). |
| `npm run typecheck --workspaces --if-present` | Runs the TypeScript type check of all packages. |
| `npm run typecheck -w @dmn-workbench/engine` | Runs the type check of one package. Use the package name that you need. |
| `npm run check -w @dmn-workbench/workbench` | Runs the browser smoke tests of the workbench. |
| `npm run test:browser -w @dmn-workbench/wizard` | Runs the browser tests of the wizard. |

Build before you test. Some tests use the built files.

**Browser tests.** The browser tests use Playwright with Microsoft Edge. Playwright is not a
dependency of the project. Install it outside the project, for example with
`npm i -g playwright`. CI does not run the browser tests.

**DMN TCK (optional).** The DMN TCK is the official test suite for DMN. It is not in the
repository. To run it, clone https://github.com/dmn-tck/tck into `packages/engine/tck`, so that
`packages/engine/tck/TestCases` exists. Then run `npm test`. Without this folder the TCK test is
skipped. The result is written to `packages/engine/tck-results.json`. Git ignores the folder and
the result file.

**CI.** `.github/workflows/ci.yml` runs on each pull request and on each push to `main`. It
builds, runs the type check and runs the unit tests. Then it checks that the committed extension
bundle is the build of the source.

## Layout of the repository

| Path | Content |
|---|---|
| `packages/engine` | The decision engine: DMN reader and writer, FEEL, decision tables, BKMs, imports, and the gap and overlap check. TypeScript without dependencies. |
| `packages/wizard` | The wizard: the sidecar check, the runtime, the renderer, and the compiler that writes one HTML file. |
| `packages/workbench` | The user interface of the workbench (Preact), the sample models and the browser smoke tests. |
| `.github/extensions/dmn-workbench` | The extension that the Copilot app loads. `extension.mjs` is source. `ui/` and `wizard/` are built files. They are committed, and CI checks that they agree with the source. |
| `.github/workflows/ci.yml` | The CI workflow. |
| `docs` | The wizard sidecar specification, and a study of Copilot-backed model functions (postponed). |
| `TODO.md` | The open work, the known limits and the postponed work. |
| `.github/extensions/canvas-probe`, `probe-src`, `probe-samples` | A test extension from the start of the project. `TODO.md` lists it for removal. |

## Status

The product is in development. The version of the workbench package is 0.2.0. No release is
published.

- **DMN TCK, compliance level 2:** 126 of 126 tests pass.
- **DMN TCK, compliance level 3:** 3273 of 3397 tests pass (96 %). 18 more tests are skipped,
  because they call a BKM or a decision service directly.
- These TCK numbers are from the run on 1 December 2026. They are in the
  [engine README](packages/engine/README.md).
- The engine does not evaluate Java functions and PMML functions. It keeps them in the file.
- The browser tests do not run in CI.

[TODO.md](TODO.md) has the full list of open work and known limits. See also
[CHANGELOG.md](CHANGELOG.md).

## More documents

- [packages/engine/README.md](packages/engine/README.md): the engine, its API and its limits.
- [packages/wizard/README.md](packages/wizard/README.md): the wizard, the sidecar and the HTML file.
- [docs/wizard-sidecar-spec-external.md](docs/wizard-sidecar-spec-external.md): the specification of
  the wizard sidecar.
- [docs/copilot-model-functions-study.md](docs/copilot-model-functions-study.md): a study of
  Copilot-backed model functions. This work is postponed.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to work on the project.
- [SECURITY.md](SECURITY.md): how to report a problem, and the safety model of the extension.
- The Help view of the workbench is the user manual. Its text is in
  `packages/workbench/src/help/sections.tsx`.

## Licence

No licence has been chosen yet.
