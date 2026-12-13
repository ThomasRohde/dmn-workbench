# DMN Workbench

With DMN Workbench you build, test and manage decision models in DMN (Decision Model and
Notation), with FEEL expressions and BKMs (business knowledge models). It comes in two forms:

- a **GitHub Copilot canvas extension**, for the GitHub Copilot app;
- a **desktop app for Windows and Linux**, to which you connect an AI assistant of your choice.

The two forms have the same workbench, the same decision engine and the same files.

The [Codex and ChatGPT desktop plugin (preview)](packages/host-chat/README.md) opens local DMN files and recent models from the sidebar, with contextual Ask actions and proposal review. Codex installs it from this repository: see [Install the plugin in Codex](#install-the-plugin-in-codex-and-the-chatgpt-desktop-app-preview).

The [Claude desktop extension (preview)](docs/claude-desktop.md) shows the same workbench in a chat of the Claude desktop app. It is one `.mcpb` file: a double-click installs it.

It is for people who write business decisions as DMN models: business analysts, rule authors and
developers. You change the model on the screen. The decision engine runs all test cases again after
every change. An AI assistant can read the model, check it and propose changes.

![The Split view: the Map at the left, a decision table at the right, and the test cases below](docs/images/workbench-split.png)

All parts are written for this project: the DMN reader and writer, the FEEL evaluator, the decision
table editor and the diagram. The project does not use dmn-js or KIE.

## Features

- **Five views.** Map, Focus, Split, Wizard and Help. The workbench starts with **tiles**: the
  views as tabs that you place yourself (drag to split, stack as tabs, maximize a view). The layout
  button of the top bar has the list of views, "Reset layout" and "One view at a time". The
  layout is kept for the next start. A view can also have a window of its own, for a second screen.
  - **Map** shows the decisions, the inputs, the BKMs and the lines between them. You build the
    structure here.
  - **Focus** is the editor for the selected node: its decision table or its FEEL expression, and
    why the result came out.
  - **Split** shows Map and Focus side by side. A narrow panel has no Split.
  - **Wizard** shows a questionnaire that is made from the model.
  - **Help** is the manual, with FEEL examples that you can change and run.
- **Decision tables in the standard DMN notation.** All hit policies: UNIQUE, FIRST, PRIORITY, ANY,
  COLLECT (with SUM, MIN, MAX, COUNT), RULE ORDER and OUTPUT ORDER.
- **FEEL editor.** Syntax colours, completion and problems while you type. A yellow line is a type
  warning: the types surely do not fit, for example a number plus a text.
- **Boxed expressions.** Editors for the context, list, relation, function and invocation, and for
  the boxed if, filter, for, some and every.
- **Test cases.** The test cases are in a YAML file next to the model. The test rail at the bottom
  of the screen shows pass or fail for each case. The selected case gives the values that you see
  on the Map and in Focus.
- **Gap and overlap check.** The check finds input values that no rule covers, and input values
  that more than one rule covers.
- **Sources.** A rule or a decision can name where it comes from: the document, the clause, a web
  address and a quote. Coverage shows the sources, the assumptions and the rules with no test case.
- **[Policy tools](docs/policy-tools.md).** Send up to five examples as one offline page. Review the
  answers as tests, teach a table from examples or follow a revised clause to the rules that use it.
- **Imported models.** A model can use the decisions, inputs, BKMs and data types of another model
  of the workspace. Imported elements are read only.
- **Wizards.** A wizard is a questionnaire made from the model. A YAML file (the "sidecar") adds the
  wording. `Build HTML file` compiles the wizard to one HTML file that runs alone. `Preview` runs the built
  file in a stand-in host page, and shows what the wizard sends to the page around it. The built-in
  words are in English, Danish, Swedish, Norwegian or German.
- **Copilot actions and proposals.** In the Copilot canvas, most things on the screen have a
  Copilot menu with ready-made requests. Copilot does not change the model. It makes a proposal,
  and you accept or reject it.
- **Any assistant, over MCP.** The desktop app has an MCP server. An assistant that speaks MCP
  (the Model Context Protocol) gets the same actions, the skills and ready-made requests. Its
  changes are proposals too.

A model is a group of files with the same name, next to each other. Only the model is necessary:

| File | Content |
|---|---|
| `name.dmn` | The model. The workbench reads DMN 1.1 to 1.6 and writes DMN 1.6. |
| `name.tests.yaml` | The test cases. |
| `name.wizard.yaml` | The wizard sidecar. |
| `name.service.yaml` | The service file: what a build of a package exports from the model, and its version. |
| `name.wizard.html` | The built wizard. |
| `name.diagram.png`, `name.diagram.svg` | The diagram as a picture, written by Export. |
| `name.docs.html`, `name.docs.md` | The documentation of the model, written by Export: a page that prints well, and Markdown. |

## Examples

The folder [`examples`](examples/README.md) has three full models and a small model to learn with. Each one has
its test cases, the source of each rule, its assumptions, a wizard and the documentation export.

| Example | What it decides |
|---|---|
| [`workshop-booking`](examples/workshop-booking/README.md) | Start here. Which room fits a workshop, and how early must the host arrive? Three small models from a fictional handbook show all seven hit policies, boxed expressions, an import, a decision service and the two kinds of wizard. 22 test cases for the booking and 4 for the setup lab. The video course [A room for seven](https://thomasrohde.github.io/dmn-workbench/course/) follows this example. |
| [`psd2-sca-exemptions`](examples/psd2-sca-exemptions/README.md) | Banking. Must a payment service provider apply strong customer authentication, or does an exemption apply? From Commission Delegated Regulation (EU) 2018/389. 22 decisions, 139 test cases, a guided wizard. |
| [`aws-disaster-recovery`](examples/aws-disaster-recovery/README.md) | IT. A disaster recovery and backup plan for one workload, from the Reliability pillar of the AWS Well-Architected Framework. 15 decisions, 79 test cases, a form wizard. |
| [`eu-bank-workload-placement`](examples/eu-bank-workload-placement/README.md) | Banking IT. Where each component of a workload runs (AWS, Azure, private cloud or mainframe), with which recovery pattern, and the full recovery time of each business service. A fictional bank policy; six models, of which five are imported. 12 decisions, 53 test cases, a form wizard. |

The examples are tests too: `npm test` runs their test cases and builds their wizards.

## Install the desktop app (Windows, Linux)

1. Get `DMN-Workbench-Setup-<version>.exe` from the newest
   [release](https://github.com/ThomasRohde/dmn-workbench/releases/latest) and run it. It installs
   for your user only and needs no administrator.
2. The installer is not signed. Windows shows "Windows protected your PC" at the first start:
   choose "More info" and then "Run anyway".
3. Start DMN Workbench and choose **Open folder**: the folder with your `.dmn` files, or a new one.
4. To use an AI assistant, open **Assistant > Connect an assistant**, copy the settings and put
   them in your assistant (for example GitHub Copilot in VS Code, or GitHub Copilot CLI).

For Linux (x64) the release has `DMN-Workbench-<version>-x86_64.AppImage` (one file that runs as
it is) and `DMN-Workbench-<version>-amd64.deb`.

The app looks for a new version at the start, at most one time each day. It asks before it
installs: "Restart now" or "Later". **Help > Check for updates at the start** turns the check off.
The deb package does not update itself.

The installer for Windows is not signed yet. [docs/code-signing-policy.md](docs/code-signing-policy.md)
is the code signing policy of the project.

The desktop app has no assistant of its own, and it works without one.
[docs/desktop-app.md](docs/desktop-app.md) has the details, and
[docs/mcp-server.md](docs/mcp-server.md) says what an assistant gets.

To run the desktop app from the repository: `npm ci`, then `npm run desktop`.

## Install the extension in the GitHub Copilot app

The extension is the folder `plugin/extensions/dmn-workbench`. The folder is complete: it has the
extension program (`extension.mjs`), the built user interface (`ui/`) and the wizard compiler
(`wizard/`). You do not have to build it.

The [web page of DMN Workbench](https://thomasrohde.github.io/dmn-workbench/) has this folder as a
zip file, always of the newest release, with an introduction to DMN and FEEL. Each
[release](https://github.com/ThomasRohde/dmn-workbench/releases) has the same zip file. The folder
has its own `README.md` with the install steps and the first steps.

The Copilot app can also install the extension from the address of this repository: open the
dialog "Install canvas extension" in the app and paste the address of the folder,
`https://github.com/ThomasRohde/dmn-workbench/tree/main/plugin/extensions/dmn-workbench`.
The short address of the repository does not work there.
The app takes no file that is larger than 1 000 000 bytes, so the build keeps every file of the
folder below that.

Install the extension in one way only. A copy for the computer and a copy in the project folder
give two canvases with the same id (`dmn-workbench`), and then the canvas does not open in that
project.

This is what the repository confirms:

1. For an install by hand, the folder must be at `.github/extensions/dmn-workbench` in the
   workspace that the Copilot session works in. Copy the folder `plugin/extensions/dmn-workbench`
   to that path. A clone of this repository has no copy at that path, so install the extension or
   the plugin to use the canvas in a clone.
2. The extension loads when a Copilot session starts. Start a new session after you add the folder,
   and after each rebuild.
3. The extension gives the session a canvas with the name `DMN Workbench`. The canvas has an
   optional input `file`: the path of a `.dmn` file, relative to the workspace root.
4. The workbench shows the `.dmn` files of the working folder of the session.

**Which Copilot app.** The oldest app that the extension is known to start in is Copilot app
1.1.30 (CLI runtime 1.0.99-2). The Copilot app supplies the SDK to the extension: it is not a
dependency of the repository. From app 1.5 on, the SDK has the name
`@microsoft/copilot-sdk/extension`. Before 1.5 it has the name `@github/copilot-sdk/extension`
and takes the canvases in another form. The extension works with both. In an app before 1.5,
these parts are not checked yet: Accept and Reject of a proposal, the wizard build, and the
ready-made requests from the canvas.

## Install it as a Copilot plugin, with the skills

The folder `plugin` is a Copilot plugin. It has the extension (the canvas) and seven skills. A skill
is a text that tells the Copilot agent how to do one kind of work. With the skills, the agent knows
how to drive the canvas and how to write each kind of file.

| Skill | What it teaches the agent |
|---|---|
| `dmn-workbench` | To drive the canvas: read first, propose a change, and wait for the user. All actions. |
| `policy-to-dmn` | To turn a policy, a law or a standard into a model: a list of the clauses first, a source on each rule, a mark on each assumption, a test case for each clause, and a coverage report. |
| `dmn-modeling` | To build and review a DMN model: the elements, the order of work, tables with no gaps. |
| `feel` | To write FEEL: expressions, the cells of a decision table, the usual mistakes. |
| `dmn-tests` | To write test cases in `name.tests.yaml`. |
| `wizard-sidecar` | To write the wizard sidecar `name.wizard.yaml` and to build the wizard. |
| `executive-description` | To describe the open model for executives and other readers who do not know DMN: complete prose in British English, in the style of ASD-STE100 Simplified Technical English. See the [sample](examples/psd2-sca-exemptions/executive-description.md). |

The repository is also a plugin marketplace with this one plugin (`.github/plugin/marketplace.json`).
To install the plugin, use the Copilot command line:

```
copilot plugin marketplace add ThomasRohde/dmn-workbench
```

```
copilot plugin install dmn-workbench@dmn-workbench
```

In the Copilot app, the dialog "Install plugin" takes the same name: `dmn-workbench@dmn-workbench`,
after the marketplace is added.

The plugin has the extension in it. So the rule above holds here too: install the extension in one
way only, as the plugin or alone. With both, the app says that the canvas "dmn-workbench" is
provided by multiple extensions, and the canvas does not open. Then remove one of the two, or
switch one of them off in the app.

The tests of the project check the examples in the skills against the engine, the list of actions
and the sidecar check.

## Install the plugin in Codex and the ChatGPT desktop app (preview)

The repository is also a Codex plugin marketplace (`.agents/plugins/marketplace.json`). Its plugin is the
built workbench of the newest release, in the folder `codex-plugin`. You need Node.js 22.12 or newer.

```
codex plugin marketplace add ThomasRohde/dmn-workbench
```

```
codex plugin add dmn-workbench@dmn-workbench
```

In the app, open Customize, Plugins, Add, "Add a marketplace", and type the source
`ThomasRohde/dmn-workbench`. Leave the Git ref empty: the three hosts (Copilot, Claude and Codex) all use
the default branch. To update, run `codex plugin marketplace upgrade dmn-workbench`, or select Upgrade in
Settings, Plugins, Marketplace. The [plugin guide](packages/host-chat/README.md) also says how to switch an
install from the release ZIP to GitHub.

Each host reads its own catalog: Copilot `.github/plugin/marketplace.json`, Claude
`.claude-plugin/marketplace.json`, Codex `.agents/plugins/marketplace.json`. Codex can also read the Claude
catalog, but it takes its own catalog first, so Codex users get the workbench and not only the skills.

## Run it in a browser for development

You do not need the Copilot app to work on the workbench. You need Node.js 22.12 or newer and npm. CI uses
Node.js 22.

```
npm ci
npm run build
npm run dev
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
node plugin/extensions/dmn-workbench/extension.mjs --dev --port 5173 --root <workspace folder>
```

## Build and test

Run these commands in the repository root.

| Command | What it does |
|---|---|
| `npm ci` | Installs the dependencies. |
| `npm run build` | Builds the engine, the wizard, the workbench, the extension program and the program of the desktop app. It writes the extension bundle to `plugin/extensions/dmn-workbench`. |
| `npm test` | Runs the unit tests of all packages (vitest). |
| `npm run typecheck` | Runs the TypeScript type check of all packages. |
| `npm run typecheck -w @dmn-workbench/engine` | Runs the type check of one package. Use the package name that you need. |
| `npm run check` | Runs the browser smoke tests of the workbench. |
| `npm run test:browser -w @dmn-workbench/wizard` | Runs the browser tests of the wizard. |
| `npm run desktop` | Builds all, and starts the desktop app. |
| `npm run check:desktop` | Starts the desktop app for real and tests it (Playwright drives Electron). |
| `npm run dist -w @dmn-workbench/host-desktop` | Builds the Windows installer, to `packages/host-desktop/release`. `dist:linux` builds the AppImage and the deb package (on Linux). |

Build before you test. Some tests use the built files.

**Browser tests.** The browser tests use Playwright with Microsoft Edge, or with Chromium when
Edge is not there. Playwright is not a dependency of the project. Install it outside the project,
for example with `npm i -g playwright`. CI runs the browser smoke tests of the workbench on every
pull request.

**DMN TCK (optional).** The DMN TCK is the official test suite for DMN. It is not in the
repository. To run it, clone https://github.com/dmn-tck/tck into `packages/engine/tck`, so that
`packages/engine/tck/TestCases` exists. Then run `npm test`. Without this folder the TCK test is
skipped. The result is written to `packages/engine/tck-results.json`. Git ignores the folder and
the result file.

**CI.** `.github/workflows/ci.yml` runs on each pull request and on each push to `main`. It
builds, runs the type check and runs the unit tests. Then it checks that the committed extension
bundle is the build of the source. A job on Windows starts the desktop app, packs it, and tests
both.

## Layout of the repository

| Path | Content |
|---|---|
| `packages/engine` | The decision engine: DMN reader and writer, FEEL, decision tables, BKMs, imports, and the gap and overlap check. TypeScript without dependencies. |
| `packages/wizard` | The wizard: the sidecar check, the runtime, the renderer, and the compiler that writes one HTML file. |
| `packages/workbench` | The user interface of the workbench (Preact), the sample models and the browser smoke tests. |
| `packages/host-core` | The part of the extension program that does not depend on Copilot: the local server, the file rules, the file watch, the wizard build and the list of agent actions. |
| `packages/host-canvas` | The Copilot part of the extension program: it registers the canvas and talks to the Copilot session. |
| `packages/host-mcp` | The MCP server: the agent actions, the skills and ready-made requests for an assistant that speaks MCP. Also the bridge for an assistant that starts a command. |
| `packages/host-desktop` | The desktop app for Windows and Linux (Electron), and the settings of its installer and packages. |
| `plugin/extensions/dmn-workbench` | The extension that the Copilot app loads. `extension.mjs`, `extension.json`, `ui/` and `wizard/` are built files. They are committed, and CI checks that they agree with the source. |
| `.github/plugin/marketplace.json` | The marketplace file. It lets the Copilot app and the command line install the plugin by name. |
| `.agents/plugins/marketplace.json` | The marketplace file for Codex. It points to `codex-plugin`. |
| `codex-plugin` | The plugin for Codex and the ChatGPT desktop app: the build of `packages/host-chat` for the last release. It is committed, so that Codex can install it from GitHub. `npm run check:codex-marketplace` checks that it is complete. |
| `plugin/plugin.json` | The plugin file. It makes the folder `plugin` a Copilot plugin with the extension and the skills. |
| `examples` | Four worked examples: three full models from banking and from IT, and the small model of the course. `npm run examples` builds their wizards. They are tests too. |
| `plugin/skills` | The skills of the plugin: one folder with a `SKILL.md` for each skill. `packages/workbench/test/skills.test.ts` checks their examples. |
| `.github/workflows/ci.yml` | The CI workflow. |
| `site` | The public web page (Astro). `.github/workflows/pages.yml` publishes it on GitHub Pages, with the zip file of the newest release. See `site/README.md`. |
| `docs` | The reference documents (architecture, engine API, wizard sidecar, tests file, Copilot actions, desktop app, MCP server) and background papers. Start at `docs/README.md`. |
| `TODO.md` | The open work, the known limits and the postponed work. |

## Status

Version 1.0.0 was the first stable version. [docs/stability.md](docs/stability.md) says what a
version 1.x keeps, and the [change log](CHANGELOG.md) says what each version added. Each release has the extension as a zip file on the Releases page of the
repository, and the installer of the desktop app.

- **DMN TCK, compliance level 2:** 126 of 126 tests pass.
- **DMN TCK, compliance level 3:** 3377 of 3397 tests pass (99 %). 14 of the 20 that fail need Java
  functions. 18 more tests are skipped, because they call a BKM or a decision service directly.
- These TCK numbers are from the run on 5 December 2026. They are in the
  [engine README](packages/engine/README.md).
- The engine does not evaluate Java functions and PMML functions. It keeps them in the file.

[docs/stability.md](docs/stability.md) says what a version 1.x promises to keep: the files, the
marks for sources and assumptions, the actions for an assistant, the built wizard and the hosts.
[TODO.md](TODO.md) has the full list of open work and known limits. See also
[CHANGELOG.md](CHANGELOG.md).

## More documents

- [packages/engine/README.md](packages/engine/README.md): the engine, its API and its limits.
- [packages/wizard/README.md](packages/wizard/README.md): the wizard, the sidecar and the HTML file.
- [docs/stability.md](docs/stability.md): what is stable in version 1.x, and what is not promised.
- [docs/README.md](docs/README.md): the reference documents. They cover the architecture, the
  engine API, the wizard sidecar, the tests file, the Copilot actions, the desktop app and the MCP
  server.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to work on the project.
- [SECURITY.md](SECURITY.md): how to report a problem, and the safety model of the extension and of the desktop app.
- The Help view of the workbench is the user manual. Its text is in
  `packages/workbench/src/help/sections.tsx`.

## Licence

MIT. See [LICENSE](LICENSE).

The marks of the assistants (the Copilot icon of GitHub and the OpenAI Blossom) are not under the MIT
licence. They belong to their owners. [docs/brand-marks.md](docs/brand-marks.md) gives their sources and terms.
