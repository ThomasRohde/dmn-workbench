# DMN Workbench for ChatGPT desktop

The plugin embeds the workbench in a local ChatGPT desktop chat. Select a decision, rule, cell or test case and use its **ChatGPT actions**, or press **Ctrl I** to write a request. The active chat receives the selection and its current values, including unsaved edits. ChatGPT can explain its answer in the Ask panel or propose a change. The workbench shows the diff and runs the model's tests. **Accept** applies the proposal to the editor. **Save** persists it.

## Install from GitHub Releases

Install Node.js 22.13 or newer and the Codex CLI. Download the `dmn-workbench-chatgpt-v<VERSION>.zip` asset from [GitHub Releases](https://github.com/ThomasRohde/dmn-workbench/releases). Extract it into a persistent folder. From the extracted directory containing `.agents` and `plugins`, run:

```sh
codex plugin marketplace add .
codex plugin add dmn-workbench@dmn-workbench
```

Reopen ChatGPT desktop and select **DMN Workbench** from the sidebar. To update, extract the newer archive in the same marketplace location and upgrade the installed plugin. For a first installation from the prototype, save any open edits, disable the old development plugin and pin the release entry. Both installations use the same local practice database.

## Opening and saving

| Sidebar choice | Where Save writes |
|---|---|
| **Open model** | Browse a folder or enter the absolute path to a local `.dmn`. Save replaces that file. |
| **Recent models** | Choose from the last ten opened project files. Each entry shows its full path. Opening it reads the current contents from disk. |
| **Loan pre-approval** | Edit the bundled example in a persistent practice copy. Save writes its XML into `~/.dmn-workbench/chatgpt/loan.sqlite`. |

The bar above the editor shows the full save destination. **Models** brings back the chooser. When switching with unsaved edits, choose to save, discard or stay. A conflicting save keeps the draft open. Opening a local file through ChatGPT’s DMN file viewer also supports saving through its versioned file handle. If the desktop client opens a file link as plain text, use **Open model** from the sidebar.

The plugin reads matching tests and wizard YAML companions (`.yaml` or `.yml`). These are read-only here. Use the standalone workbench for resolving model imports, wizard previews and exports. When a client offers an inline card, **Open fullscreen** expands it.

## Build and package from source

From the repository root:

```sh
npm ci
npm run pack:release -w @dmn-workbench/host-chatgpt
npm run test:browser -w @dmn-workbench/host-chatgpt -- --release
```

The archive is in `packages/host-chatgpt/dist/`. The GitHub release workflow attaches it alongside the Copilot extension and desktop installers when a reviewed version is tagged. To test before the next release, install the locally built archive with the same commands as above. For an existing prototype checkout install, `node packages/host-chatgpt/build.mjs --preview` updates its development marketplace at `dist/marketplace`.

## Verify the loan workflow

```sh
npm run build -w @dmn-workbench/host-chatgpt
npm run test:browser -w @dmn-workbench/host-chatgpt
```

The test uses Playwright, installed locally or globally as for the other workbench browser checks. It runs the packaged MCP server over stdio and renders the real UI in a browser iframe. Its parent implements the ChatGPT file and messaging protocol. It tests a rule edit, contextual Ask, a returned explanation, proposal review, explicit acceptance, save and reopen. It also checks the sidebar folder picker, Recent models, save destinations, an unsaved switch, rejection, a conflicting external save, and persistence of the loan example. With --release it runs the server extracted from the distributable archive.

For a **real model-generated proposal**, install the built plugin and run the following command while signed in to Codex. It sends two sample requests using an ephemeral local chat and the account's normal model usage. The browser supplies the file-viewer surface and the installed runtime routes the requests to the model and plugin.

```sh
node packages/host-chatgpt/test/loan.mjs --live
```

Use `--release --live` after packaging to exercise the extracted server and sidebar flow with the signed-in model. This mode gives the test its own temporary practice database and recent-file list.

The loan sample begins with eight cases. Seven pass and “Score at limit 620” fails. The test changes the first credit-risk threshold from 720 to 721 without saving, then asks for a note on that rule. The note preserves the edited threshold and its test results. Reopening verifies the saved model against those results.

## How it works

The ChatGPT build bundles the shared Preact workbench and FEEL engine into an MCP Apps HTML resource. Its browser adapter uses the host bridge for files, chat messages and tool calls. Each open editor receives its own ID and a private connection key. Assistant tools run against that editor's live store, including the existing proposal, validation, acceptance and undo logic. The plugin works without starting the Electron app or a local HTTP listener.

Interactive host builds can supply an assistant name and a monochrome SVG for all Ask buttons, menus and search results. The ChatGPT host bundles the [ChatGPT button mark from OpenAI](https://github.com/openai/sign-in-with-chatgpt-devkit/blob/main/assets/brand/chatgpt-button-black-21.svg).

The marketplace build includes both the portable plugin manifest and the desktop compatibility manifest. Only the manifests and compiled runtime are copied into the installable package. The file write protocol, conversation entry points and active-chat messaging are described in the [OpenAI MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md).
