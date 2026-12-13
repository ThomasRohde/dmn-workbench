# Architecture

DMN Workbench is a GitHub Copilot canvas extension. You use it to build, test and manage DMN decision models.
The repository has five packages and one extension folder.

| Part | Folder | What it is |
|---|---|---|
| Engine | `packages/engine` | The decision engine. TypeScript, no dependencies. |
| Wizard | `packages/wizard` | Makes a questionnaire from a DMN model and a YAML sidecar. |
| Workbench | `packages/workbench` | The user interface that runs in the canvas. |
| Host core | `packages/host-core` | The local server behind the page: file rules, file watch, the wizard build and the agent actions. It does not depend on Copilot. |
| ChatGPT desktop preview | `packages/host-chat` | An MCP Apps page with a sidebar chooser and an editor-scoped stdio server. |
| Claude desktop preview | `packages/host-chat` | The same server and page, packed as an `.mcpb` file. The page names Claude and uses only the MCP Apps standard. |
| Canvas host | `packages/host-canvas` | The Copilot part: it registers the canvas and talks to the Copilot session. |
| Extension | `plugin/extensions/dmn-workbench` | The built files that Copilot loads: the program (host core and canvas host in one file) and the page that it serves. |

The repository does not use dmn-js or KIE. All DMN and FEEL code is in `packages/engine`.


## How the parts fit

```mermaid
flowchart LR
  subgraph app[Copilot app]
    agent[Copilot agent]
    subgraph canvas[Canvas: the workbench page]
      ui[Workbench UI]
      engine[Engine]
      frame[Wizard preview frame]
    end
  end
  subgraph ext[Extension process: extension.mjs]
    http[HTTP server on 127.0.0.1]
    compiler[Wizard compiler]
  end
  disk[(Workspace files: .dmn, .tests.yaml, .wizard.yaml, .wizard.html)]

  agent -- agent actions --> ext
  ext -- sendAndWait: a request from the page --> agent
  ui -- fetch api/... --> http
  http -- server-sent events --> ui
  ui --> engine
  ui --> frame
  http --> disk
  compiler --> disk
```

The important rules are these:

- The engine runs in the page. The extension process does not evaluate models.
- The page does not touch files. It asks the extension process, and that process reads and writes the files.
- The agent does not edit the open model. It sends a proposal, and the user accepts or rejects it.

## packages/engine

The engine has no runtime dependencies. The same code runs in the workbench page and inside a built wizard file.

| File | What it does |
|---|---|
| `src/xml.ts` | A small XML reader and writer. |
| `src/model.ts` | The typed DMN model: plain data that can be cloned and compared. |
| `src/dmn-read.ts` | `parseDmn`: reads DMN XML, versions 1.1 to 1.6, into the model. |
| `src/dmn-write.ts` | `serializeDmn`: writes the model as DMN 1.6 XML. `createModel`: a new empty model. |
| `src/dmn-patch.ts` | `serializeDmnInPlace`: writes the model into the text of its file, and changes only what is different. |
| `src/feel/` | The FEEL parser, the interpreter, the built-in functions, the values and the decimal numbers. |
| `src/engine.ts` | `createEngine`, `validateModel`, `modelNames`: evaluation of decisions with traces, and the model check. |
| `src/analysis.ts` | `analyzeTable`: the gap and overlap check of one decision table. |
| `src/imports.ts` | `listImports`, `resolveImports`, `resolveImportsAsync`: models that import other models. |
| `src/api.ts` | The result types. |
| `src/index.ts` | The public entry. |

Numbers are exact decimals with 34 significant digits. XML that the engine does not know is kept and written back.
The public API is in [engine-api.md](engine-api.md).

## packages/wizard

The wizard turns a DMN model into a questionnaire. A YAML file next to the model, the sidecar, adds the wording.
The engine is always passed in. The wizard code does not import it.

| File | What it does |
|---|---|
| `src/sidecar.ts` | Reads the sidecar YAML with a safe loader. `loadSidecar`, `validateWizard`, `formatProblems`. |
| `src/validate.ts` | Checks the shape of the sidecar, and checks the sidecar against the model. |
| `src/types.ts` | The types of the sidecar, the problems, and the part of the engine API that the wizard uses. |
| `src/runtime.ts` | The state machine of guided mode. |
| `src/form.ts` | The state machine of form mode. |
| `src/render.ts`, `src/mount.ts`, `src/render-guided.ts`, `src/render-form.ts`, `src/styles.ts` | The renderer: `mountWizard` puts a wizard into an HTML element. |
| `src/record.ts` | The record of a run, as Markdown. |
| `src/compile.ts` | `compileWizard`: checks the files and makes one HTML file. Node only. |
| `src/targets.ts` | The list of targets of a build (`standard`, `confluence`, `apm`) and the options of each. The command line, the hosts and the action `build_wizard` take the target names from here. No Node. |
| `src/cli.ts` | The command `dmn` (`build`, `check`, `test`). It checks the options and writes its help from `src/targets.ts`. |
| `src/decision/build-core.ts` | The parts that each target built from the decisions of a model shares: the decider, the test cases as a gate, and a folder that is written completely or not at all. |
| `src/decision/package.ts` | `buildDecisionPackage`: the APM package (`--target apm`). |
| `src/standalone.ts` | The script that starts the wizard inside the built HTML file. |
| `scripts/build.mjs` | Builds `dist/`: `assets.json`, `decide.mjs`, `compile.mjs`, `cli.mjs` and `index.mjs`. |
| `bin/build-wizard.mjs` | An older command line tool that builds or checks a wizard. It runs `dmn build` or `check` (a DMN file with no sidecar). |

`scripts/build.mjs` makes these files with esbuild:

- `dist/assets.json` has two scripts as text: the engine (global name `DmnEngine`) and the wizard runtime (`src/standalone.ts`). They go into each built HTML file.
- `dist/decide.mjs` is the decision script that goes into the skill of an APM package. Each runtime script is a file of its own, so that no file gets near the limit of 1 000 000 bytes of the Copilot app.
- `dist/compile.mjs` is the compiler for plain Node.
- `dist/cli.mjs` is the command `dmn`. It loads `compile.mjs` from its own folder.
- `dist/index.mjs` is the browser-safe API as one module.

`RUNTIMES` in `scripts/build.mjs` is the one place for the bundle options of the runtime scripts: the compiler uses it too when it runs from the sources (tests). `COMPILER_FILES` is the list of the files that the compiler needs next to it: the npm package and the extension copy that list.

The sidecar format is in [wizard-sidecar.md](wizard-sidecar.md).

## packages/workbench

The workbench is a Preact application. `build.mjs` bundles it into the extension folder.

| File or folder | What it does |
|---|---|
| `src/main.tsx`, `src/components/` | The views: Map (`MapView`), Focus (`FocusView`, `DecisionTableGrid`, `LiteralEditor`, `BoxedEditor`, `TypesEditor`), the test rail (`TestRail`), the Wizard view (`WizardView`) and Help (`HelpView`). |
| `src/store.ts` | The one place that holds the state: the open file, the model, the tests, the sidecar text, the selection, undo and redo, the test results and the proposal. |
| `src/api.ts` | All calls to the extension process, and the event stream from it. |
| `src/engine.ts` | The only door to the engine. It adds the imported models to each engine call. |
| `src/feel-editor.ts`, `src/sidecar-editor.ts` | The CodeMirror editors for FEEL and for the sidecar YAML. |
| `src/tests-file.ts` | Reads and writes `<model>.tests.yaml`, and compares expected values with results. |
| `src/proposals.ts`, `src/copilot/ops.ts`, `src/imports/ops.ts`, `src/wizard/sidecar-edit.ts` | The change operations of a proposal. |
| `src/copilot/` | The ready-made Copilot requests (`actions.ts`), the read actions for the agent (`agent.ts`) and their user interface. |
| `src/imports/` | Loads the imported models and keeps them for the engine calls. |
| `src/wizard/` | Starter sidecars, the facts of the model for the sidecar editor, and sidecar edits. |
| `src/help/` | The Help view. |
| `src/wizard-frame.ts` | The script of the preview frame of the Wizard view. |
| `samples/` | Sample models with their tests files and sidecars. |

The views are `map`, `focus`, `split`, `wizard` and `help`. The start view is `split`.

`build.mjs` does this:

1. It bundles `src/main.tsx` to `ui/app.js` (ES module). The stylesheet goes to `ui/app.css`. The libraries and the decision engine go to files of their own, `ui/lib-<hash>.js`, which `app.js` imports. The reason: the Copilot app installs an extension from GitHub only when each file is not larger than 1 000 000 bytes. The files `src/lib-editor.ts`, `src/lib-engine.ts` and `src/lib-other.ts` say which libraries go there. A test (`packages/host-canvas/test/extension-files.test.ts`) fails when a file of the extension folder is larger than 900 000 bytes.
2. It bundles `src/wizard-frame.ts` to `ui/wizard-frame.js` (one script). This file has the wizard renderer only. The page hands its engine to the frame.
3. It copies `src/index.html` and `src/wizard-frame.html` to `ui/`.
4. It runs the build of the wizard package and copies the compiler files (`compile.mjs`, `cli.mjs`, `assets.json`, `decide.mjs`) to the `wizard/` folder of the extension.

The import `@dmn-workbench/engine` points to `packages/engine/src/index.ts`. With `--engine=stub` it points to `src/engine-stub.ts`.
With `--watch` the bundles are built again on each change.

### Embedding the editor

The page normally calls the HTTP adapter in `workbench/src/api.ts`. A host build can replace that module. The ChatGPT adapter satisfies the exported `HostApi` type and uses the public `@dmn-workbench/workbench/host` entry to open a model, leave a dirty document, read its snapshot and deliver Ask results. The engine and the review surface remain in the page.

Interactive hosts provide one build-time descriptor for the assistant name, icon, prompt instructions and companion-editing capability. Menus and request text are constructed when their modules load. Runtime capability discovery governs whether the page can send to the active chat.

## plugin/extensions/dmn-workbench

| Item | What it is |
|---|---|
| `extension.mjs` | The program that Copilot loads. It runs in its own Node process. Built from `packages/host-canvas` and `packages/host-core`. Committed. |
| `extension.json` | The declaration of the canvas (name, description, icon, input, actions). The Copilot app reads it before the program runs, and starts the program when the canvas or an action is used. Built from `packages/host-canvas/src/declaration.ts`, the same source that the program registers. Committed. |
| `ui/` | The built workbench: `index.html`, `app.js`, `lib-<hash>.js` (the libraries and the engine), `app.css`, `wizard-frame.html`, `wizard-frame.js`. Committed. |
| `wizard/` | The built wizard compiler: `compile.mjs`, `cli.mjs`, `assets.json` and `decide.mjs`. Committed. |

The built files are committed. Thus the extension works when only this folder is present.

### What extension.mjs does

`extension.mjs` is one built file with two parts. `packages/host-canvas` is the part that knows Copilot: it registers the canvas, and it gives the requests of the page to the Copilot session. `packages/host-core` is all the rest: the HTTP server, the file rules, the file watch, the wizard build and the list of agent actions. The host core does not know which program is around it. A second host (a desktop app) can use it without change: see [Hosts](#hosts).

`extension.mjs` registers one canvas with the Copilot SDK. The canvas has the id `dmn-workbench`.
When Copilot opens the canvas, the extension starts an HTTP server for that canvas instance.
When Copilot closes the canvas, the extension stops the server.

The workspace root is the working directory of the Copilot session.
The canvas takes one optional input, `file`: the path of a `.dmn` file to open.

Each server:

- listens on `127.0.0.1`, on a free port;
- serves all paths below a random path prefix (24 random bytes as hex);
- refuses a request when the `Host` header is not `127.0.0.1` or `localhost`;
- refuses a request with an `Origin` header from another host.

### File rules

The server reads and writes only these files: `.dmn`, `.tests.yaml` or `.tests.yml`, `.wizard.yaml` or `.wizard.yml`, and `.service.yaml` or `.service.yml`.
Each path must be inside the workspace root. A link that leads out of the workspace is refused.
The server does not write through a symbolic link. It writes a temporary file and then renames it.
Some folders are not part of the workspace files, for example `node_modules`, `.git`, `dist` and `probe-output`. The full list is `SKIP_DIRS` in `packages/host-core/src/files.ts`.
The file search goes at most 8 folders deep, and a request body can have at most 8 MB.

### Endpoints

All paths are relative to the path prefix.

| Method and path | What it does |
|---|---|
| `GET api/info` | The workspace path, the version, dev mode or not, Copilot connected or not, the kind of assistant (`assistant`: `copilot`, `mcp` or `none`), the watch mode, and wizard compiler present or not. |
| `GET api/files` | The `.dmn` files of the workspace. For each: has it a tests file, has it a sidecar. |
| `GET api/models` | Each `.dmn` file with the namespace and the name of its model. The page uses it to find imported models. |
| `GET api/file?path=` | The content and the change time of one file. |
| `POST api/file` | Writes one file. Body: `{path, content}`. |
| `POST api/file/remove` | Removes one file. Only a wizard sidecar can be removed. |
| `POST api/wizard/build` | Builds `<name>.wizard.html` from the saved model. Body: `{path}`. |
| `GET api/wizard/html?path=` | Serves a built wizard file. Only a file that this process built, and that did not change after the build. |
| `GET preview.html?path=` | The preview page of a built wizard: the wizard in a frame inside a stand-in host page, the message that it sends, and the answer of the host (`packages/preview`). |
| `GET api/wizard/preview-info?path=` | What the preview page shows about a built wizard: the title, the mode, the model and the Submit setting. |
| `GET api/wizard/preview-frame?path=` | The copy of a built wizard for the frame of the preview. Only the origin that may get the result differs: it is `*`. The answer has a `Content-Security-Policy: sandbox` header, so the copy never runs on the origin of the server. |
| `POST api/wizard/preview` | The host opens the preview page in the browser of the user. Body: `{path}`. Returns the address. |
| `POST api/export` | Writes one export file next to the model. Body: `{path, kind, content}`. `kind` is `svg` or `png` (the diagram: `<name>.diagram.svg`, `<name>.diagram.png`), `html` or `md` (the documentation: `<name>.docs.html`, `<name>.docs.md`). `content` is text, or base64 for a PNG picture. |
| `POST api/export/open` | The host opens an export file with the program of the computer for it. Only a file that this process wrote, and that did not change after that. |
| `GET api/events` | The event stream to the page (server-sent events). |
| `POST api/state` | The page sends its state. The extension keeps the last one. |
| `POST api/reply` | The page answers a request from the agent. Body: `{id, result}` or `{id, error}`. |
| `POST api/ask` | The page sends a request to the Copilot agent. Body: `{prompt, title}`. The prompt can have at most 60000 characters. |
| `GET` any other path | A file from `ui/`. |

### Events to the page

| Event | When | Data |
|---|---|---|
| `request` | The agent called an action that the page must answer. | `{id, action, input}` |
| `file-changed` | A model, tests or sidecar file changed on disk, and the page did not write it. | `{path, mtime}` |
| `ask-update` | Copilot answered a request of the page, or the request failed. | `{id, status, text}` with status `answered`, `chat` or `error` |
| `wizard-built` | The agent action `build_wizard` built a wizard. | The result of the build. |

The extension watches the workspace with `fs.watch`. Where that is not possible, it compares the change times every 1.5 seconds.

### Agent actions

The extension gives the agent 25 actions in four groups: Build, Check, Test and Explain.
The extension answers eight of them itself: `get_model_summary`, `get_selection` and `get_proposal_status` (from the last state that the page sent), `list_models`, `build_wizard`, `preview_wizard`, and `open_file` and `create_model` (it checks the path and then asks the page).
All other actions go to the page as a `request` event, because the model and the engine are there.
The page must answer in 20 seconds. Only the newest page gets the request.
The actions run one at a time, in the order they come: an action that comes while `open_file` loads a file waits for it.
The full list is in [copilot-actions.md](copilot-actions.md).

### Dev mode

You can run the extension without the Copilot app:

```
node plugin/extensions/dmn-workbench/extension.mjs --dev --port 5173 [--root <workspace folder>] [--watch poll] [--assistant copilot|mcp|none]
```

Then open `http://127.0.0.1:5173/`. In dev mode there is no path prefix and no Copilot session. The server has four more endpoints:

| Method and path | What it does |
|---|---|
| `POST dev/action/<name>` | Runs an agent action. The body is the input of the action. |
| `GET dev/actions` | Lists the agent actions. |
| `GET dev/asks` | Lists the requests that the page sent to Copilot. In dev mode they go nowhere. |
| `POST dev/answer` | Answers one of them, as Copilot would. Body: `{id, text}`. |

`npm run dev -w @dmn-workbench/workbench` builds the workbench and starts this server.

## Hosts

A host is the program around the workbench. It gives the page a place to run, and it can give an assistant. [multi-host-blueprint.md](multi-host-blueprint.md) is a generic version of this design, for other projects. There are two hosts: the Copilot canvas and the desktop app. The code is split so that a second host needs no change of the page and no copy of the server.

| Package | What it has |
|---|---|
| `packages/host-core` | `startWorkbench`: the HTTP server with all endpoints and events of this document. `insideRoot` and the other file rules. `watchFiles`. `createWizardBuilder`. `ACTIONS`: the list of agent actions. `startDevServer`: dev mode. |
| `packages/host-canvas` | `src/extension.ts`: the canvas definition for the Copilot SDK, and the `AssistantPort` that sends a request to the Copilot session with `sendAndWait`. |
| `packages/host-mcp` | `startMcpServer`: the agent actions as an MCP server, for a host without an assistant of its own (the desktop app). It is not part of the Copilot extension. See [mcp-server.md](mcp-server.md). |
| `packages/host-chat` | Adapts the shared editor to a chat host of the MCP Apps standard, with the local-file and messaging methods of ChatGPT where the host has them, using the common MCP server, actions, skills and answer formats. It builds the ChatGPT plugin and the Claude extension (`.mcpb`). |
| `claude-plugin` | The Claude plugin: the seven skills, as a checked copy of `plugin/skills` and `packages/host-mcp/skills`. `.claude-plugin/marketplace.json` makes the repository a marketplace for Claude. |
| `packages/host-desktop` | The desktop app for Windows and Linux (Electron): one main window with the workbench, a window for a view when the user asks for one, a start page, a menu, the automatic update, and the MCP server for an assistant. See [desktop-app.md](desktop-app.md). |

A host calls `startWorkbench` with these options:

| Option | What it is |
|---|---|
| `root` | The workspace folder. |
| `uiDir` | The folder with the built page (`ui/`). |
| `compilerPlaces` | Where the built wizard compiler can be. |
| `assistant` | An `AssistantPort` with `name`, `connected()` and `ask(prompt, {title})`. Without it, the requests of the page are kept and not sent (dev mode). |
| `assistantKind` | What the page is told about the assistant: `copilot` (the default), `mcp` or `none`. With `mcp` or `none` the page sends no requests, has no request buttons and does not show the word "Copilot" (`packages/workbench/src/assistant.ts`). The browser test `smoke-neutral.mjs` guards this. |
| `base`, `port`, `watchMode`, `dev` | The path prefix, the port, how files are watched, and dev mode. |

It gets back the address of the page, `actions` (each agent action as a function, by name), `actionList` (the same with name, group, description and input schema) and `close()`.

`packages/host-canvas/build.mjs` bundles the two packages into `extension.mjs`. The Copilot SDK is not in the bundle: the Copilot app gives it to the extension. The bundle is not minified, so that a change of it can be read.

## Data flows

### Open a model

1. The page calls `GET api/info` and `GET api/files`.
2. The page picks a file: the `file` parameter of the URL, else the last file of this workspace (kept in the browser), else the first model that has a tests file, else the first model.
3. The page calls `GET api/file` for the `.dmn` file. The engine reads it with `parseDmn`.
4. The page reads `<name>.tests.yaml` and `<name>.wizard.yaml`, when the file list says that they are there.
5. The page loads the models that the model imports. It finds them with `GET api/models`.
6. The store takes the model, the tests and the sidecar text. Undo and redo start empty.
7. The engine checks the model and runs each test case.
8. The page sends its state to `POST api/state`.

### Edit and save

1. Each edit goes through `update` in the store. The store changes a copy of the model and the tests, and keeps the old ones as one undo step. At most 200 undo steps are kept.
2. A rename in the model also changes the names in the sidecar text, in the same step.
3. After 120 milliseconds the engine checks the model and runs the tests again.
4. After 200 milliseconds the page sends its new state to `POST api/state`.
5. On save, the page writes the model with `serializeDmnInPlace` and `POST api/file`: the text of the file changes only where the model changed, and comments and layout stay. The diagram is written only when it is not the one from the opening (the page makes a layout by itself for a file without a diagram). A file that is older than DMN 1.6 is written new, as DMN 1.6.
6. The page writes the tests file when the model has test cases, or when a tests file was there before. A tests file that could not be read is not written.
7. The page writes the sidecar when its text changed. When the sidecar was removed in the page, the page removes the file with `POST api/file/remove`.
8. The extension remembers its own writes. It does not send `file-changed` for them.

When a file of the open model changes on disk, the page loads it again, if the page has no unsaved changes.
If the page has unsaved changes, it shows a warning and keeps them.

### Run tests

The tests run in the page. No request goes to the extension.

1. The store calls `validateModel` and makes one engine with `createEngine`.
2. For each test case it calls `evaluate` with the `inputs` of the case.
3. For each name in `expect` it compares the expected value with the result of that decision. See [tests-file.md](tests-file.md).
4. A case passes when all its checks pass. A case with no expected value has no result: it is "open".

The agent action `run_tests` does the same and returns the results.

### A Copilot proposal, from request to Accept

```mermaid
sequenceDiagram
  participant U as User
  participant P as Page
  participant X as extension.mjs
  participant A as Copilot agent
  U->>P: picks a ready-made request
  P->>X: POST api/ask {prompt, title}
  X->>A: session.sendAndWait(prompt)
  A->>X: action get_element, evaluate_case, ...
  X->>P: event "request"
  P->>X: POST api/reply {result}
  A->>X: action propose_change {operations, requestRef}
  X->>P: event "request"
  P->>P: apply the operations to a copy, check it, run the tests
  P->>X: POST api/reply {changes, issues, test results}
  A->>X: the last message of the agent
  X->>P: event "ask-update"
  U->>P: Accept
  P->>P: the copy becomes the model, as one undo step
```

1. The user picks a ready-made request, or types one. The page builds the request text: the request, what it is about, the context from the canvas, and how to answer. The text has a short `requestRef`.
2. The page sends the text to `POST api/ask`. The extension calls `session.sendAndWait` of the Copilot SDK. The request shows in the chat as a user message.
3. The agent reads the model with the read actions.
4. The agent calls `propose_change`. The page applies the change to a copy of the model, the tests and the sidecar. The live model does not change.
5. The page checks the copy and runs the tests on it. It answers the agent with the list of changes, the problems, the table checks and the test results.
6. The page shows the proposal in a bar at the top of the canvas, with Accept and Reject.
7. On Accept, the copy becomes the model, as one undo step. On Reject, the copy is dropped.
8. The agent can call `get_proposal_status` to see what the user did.

If `sendAndWait` takes longer than 10 minutes, the agent goes on. The page then shows that the answer is in the chat.
More detail is in [copilot-actions.md](copilot-actions.md).

### Build a wizard HTML file

1. The user selects "Build HTML file" in the Wizard view, or the agent calls `build_wizard`.
2. The build uses the saved files. If the page has unsaved changes, the page asks the user to save first. The agent action is refused in that case.
3. The extension finds `<name>.dmn` and, when it is there, `<name>.wizard.yaml` or `<name>.wizard.yml`.
4. The extension loads the compiler. There are two places: `wizard/compile.mjs` in the extension folder, and `packages/wizard/dist/compile.mjs` in the repository. It uses the newer one.
5. The extension finds the imported models. Each one must be a `.dmn` file of the workspace.
6. `compileWizard` checks the sidecar and the model. If there is an error, no file is written and the problems go back to the page.
7. The compiler returns the HTML text. The extension writes it to `<name>.wizard.html`, next to the model. With `scripts: "external"` it also writes the two script files there, and keeps a copy with inline scripts in memory for the preview.
8. The extension keeps the hash of the file. `GET api/wizard/html` serves the file only while the hash is the same.

The HTML file has everything inline: the style, the engine script, the wizard script, the DMN XML and the checked sidecar as JSON.
It needs no network.

The preview in the Wizard view does not use the built file. It runs `mountWizard` in a frame (`wizard-frame.html`) with the model and the sidecar text of the page, also when they are not saved.
