# DMN Workbench for ChatGPT desktop

This prototype embeds the workbench in a local ChatGPT desktop chat. Select a decision, rule, cell or test case and use its **ChatGPT actions**, or press **Ctrl I** to write a request. The active chat receives the selection and its current values, including unsaved edits. ChatGPT can explain its answer in the Ask panel or propose a change. The workbench shows the diff and runs the model's tests. **Accept** applies the proposal to the editor. **Save** persists it.

## Install from a checkout

Install Node.js 22.13 or newer and the Codex CLI. Run these commands from the repository root:

```sh
npm ci
npm run build -w @dmn-workbench/host-chatgpt
codex plugin marketplace add ./packages/host-chatgpt/dist/marketplace
codex plugin add dmn-workbench@dmn-workbench-prototype
```

Open a **new local chat** and mention **DMN Workbench**. Ask it to **open the loan pre-approval workbench**. The plugin also declares a conversation panel, sidebar app and a viewer for local `.dmn` files. If a file link opens the default text viewer, the conversation launcher is a separate way to open the practice model.

The editor requests enough inline height for the decision table and test cases. Choose **Open fullscreen** above the toolbar for the full editing area. ChatGPT also provides an expand control beside the plugin title.

| Entry point | What Save changes |
|---|---|
| Open the loan workbench from chat | The practice copy in `~/.dmn-workbench/chatgpt/loan.sqlite`. It starts with the bundled loan model and reloads the last saved XML. |
| Open a local file with the DMN viewer | That file, through the versioned file handle supplied by ChatGPT. A conflicting save keeps the edits in the editor. |

For local files the plugin reads matching `.tests.yaml` and `.wizard.yaml` companions, including the `.yml` spelling. This prototype saves the DMN model only. A change to a companion must be undone before saving. Workspace browsing, resolving imported models, wizard previews and desktop file exports require the standalone hosts.

## Verify the loan workflow

```sh
npm run build -w @dmn-workbench/host-chatgpt
npm run test:browser -w @dmn-workbench/host-chatgpt
```

The test uses Playwright, installed locally or globally as for the other workbench browser checks. It runs the packaged MCP server over stdio and renders the real UI in a browser iframe. Its parent implements the ChatGPT file and messaging protocol. It tests a rule edit, contextual Ask, a returned explanation, proposal review, explicit acceptance, save and reopen. It also checks rejection, a conflicting external save, and persistence through the conversation launcher.

For a **real model-generated proposal**, install the built plugin and run the following command while signed in to Codex. It sends two sample requests using an ephemeral local chat and the account's normal model usage. The browser supplies the file-viewer surface and the installed runtime routes the requests to the model and plugin.

```sh
node packages/host-chatgpt/test/loan.mjs --live
```

The loan sample begins with eight cases. Seven pass and “Score at limit 620” fails. The test changes the first credit-risk threshold from 720 to 721 without saving, then asks for a note on that rule. The note preserves the edited threshold and its test results. Reopening verifies the saved model against those results.

## How it works

The ChatGPT build bundles the shared Preact workbench and FEEL engine into an MCP Apps HTML resource. Its browser adapter uses the host bridge for files, chat messages and tool calls. Each open editor receives its own ID and a private connection key. Assistant tools run against that editor's live store, including the existing proposal, validation, acceptance and undo logic. The plugin works without starting the Electron app or a local HTTP listener.

Interactive host builds can supply an assistant name and a monochrome SVG for all Ask buttons, menus and search results. The ChatGPT host bundles the [ChatGPT button mark from OpenAI](https://github.com/openai/sign-in-with-chatgpt-devkit/blob/main/assets/brand/chatgpt-button-black-21.svg).

The marketplace build includes both the portable plugin manifest and the desktop compatibility manifest. Only the manifests and compiled runtime are copied into the installable package. The file write protocol, conversation entry points and active-chat messaging are described in the [OpenAI MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md).
