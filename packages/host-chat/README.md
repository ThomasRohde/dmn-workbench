# DMN Workbench for ChatGPT desktop (preview)

This package also builds the extension for the Claude desktop app, from the same server and the same page. For Claude, see [docs/claude-desktop.md](../../docs/claude-desktop.md). The rest of this guide is about ChatGPT desktop; the functions are the same in both.

The preview plugin embeds the workbench in a local ChatGPT desktop chat. Select a decision, rule, cell or test case and use its **ChatGPT actions**, or press **Ctrl I** to write a request. The active chat receives the selection and its current values, including unsaved edits. ChatGPT can explain its answer in the Ask panel or propose a change. The workbench shows the diff and runs the model's tests. **Accept** applies the proposal to the editor. **Save** persists it.

## Install from GitHub

You need Node.js 22.12 or newer: the plugin server runs with `node`. The repository is a Codex plugin marketplace. Codex reads its catalog `.agents/plugins/marketplace.json` on the default branch. The catalog points to the folder `codex-plugin`, which holds the built plugin of the newest release. So you need no ZIP and no build.

**In the app.** Open **Customize**, then **Plugins**. Select **Add** and **Add a marketplace**. In **Source**, type `ThomasRohde/dmn-workbench`. Leave **Git ref** empty (the default branch) and select **Add marketplace**. On the tab **Personal**, the group **DMN Workbench** shows the plugin. Install it with **+** if it is not installed. Then select **Open plugin**, or **DMN Workbench** in the sidebar.

If the app says that the marketplace `dmn-workbench` "is already added from a different source" (for example from another Git ref), remove it first: **Settings**, **Plugins**, the tab **Marketplace**, the bin icon on **DMN Workbench**. Then add it again.

**With the Codex CLI:**

```sh
codex plugin marketplace add ThomasRohde/dmn-workbench
codex plugin add dmn-workbench@dmn-workbench
```

If the app is open, quit it (**File** > **Quit**) and start it again. Codex copies the plugin into its cache, `~/.codex/plugins/cache/dmn-workbench/dmn-workbench/<version>`, and runs it from there.

For a smaller download, add `--sparse .agents/plugins --sparse codex-plugin` to the first command, or type the two paths in **Sparse paths** in the app. Codex then gets only these folders and the files at the top of the repository.

## Update

**In the app.** Open **Settings**, **Plugins**, the tab **Marketplace**. Select **Upgrade** on **DMN Workbench**.

**With the Codex CLI:**

```sh
codex plugin marketplace upgrade dmn-workbench
```

Codex gets the newest default branch and installs its version of the plugin in the place of the old one. Then open the workbench again. If it still shows the old version, quit the app and start it again. The plugin in the repository changes only with a release, and each release has a new version number. The app keeps the page of a plugin for each version number, so a new number makes sure that you get the new page together with the new server.

## Switch from the ZIP to GitHub

A ZIP install and the GitHub repository have the same marketplace name, `dmn-workbench`. When you add the repository, it replaces the ZIP folder as the source of that marketplace.

**In the app.** Add the marketplace `ThomasRohde/dmn-workbench` as in [Install from GitHub](#install-from-github). The app replaces the ZIP folder and installs the version from GitHub at once.

**With the Codex CLI:**

```sh
codex plugin marketplace add ThomasRohde/dmn-workbench
codex plugin add dmn-workbench@dmn-workbench
```

Do the second command too: `marketplace add` alone changes the source, but the old version stays installed and runs until you install again. `codex plugin marketplace remove dmn-workbench` does not remove the installed plugin either.

Your models stay where they are. **Recent models** and the practice copy of the loan example also stay: they are in `~/.dmn-workbench/chatgpt`, not in the plugin. After the switch, updates come from GitHub, and you can delete the folder of the ZIP. `codex plugin list` shows the source of the installed plugin: after the switch it is in `~/.codex/.tmp/marketplaces/dmn-workbench/codex-plugin`.

## Remove the plugin

**In the app.** Open **Settings**, **Plugins**, the tab **Marketplace**. Select the bin icon on **DMN Workbench**, then **Uninstall & remove**. Your models, **Recent models** and the practice copy of the loan example stay.

**Windows, version 1.12.0 or older:** while the plugin runs, the app cannot remove its folder. Then **Uninstall** and the removal of the marketplace fail ("Failed to uninstall plugin"), and an **Upgrade** keeps the folder of the old version in the Codex cache. Quit the app, start it again, and remove the plugin before you open the workbench. From version 1.12.1 the plugin does not keep its folder.

## Install from a release ZIP

Use this way when the computer cannot reach GitHub, or when you want to keep one version. Download the `dmn-workbench-chatgpt-v<VERSION>.zip` asset from [GitHub Releases](https://github.com/ThomasRohde/dmn-workbench/releases). Extract it into a persistent folder. From the extracted directory containing `.agents` and `plugins`, run:

```sh
codex plugin marketplace add .
codex plugin add dmn-workbench@dmn-workbench
```

Reopen the app and select **DMN Workbench** from the sidebar. To update, extract the newer archive in the same marketplace location and run `codex plugin add dmn-workbench@dmn-workbench` again.

## Opening and saving

| Sidebar choice | Where Save writes |
|---|---|
| **Open model** | Browse a folder or enter the absolute path to a local `.dmn`. Save replaces that file. |
| **Recent models** | Choose from the last ten opened project files. Each entry shows its full path. Opening it reads the current contents from disk. |
| **Loan pre-approval** | Edit the bundled example in a persistent practice copy. Save writes its XML into `~/.dmn-workbench/chatgpt/loan-pre-approval.dmn`. |

The bar above the editor shows the full save destination. **Models** brings back the chooser. When switching with unsaved edits, choose to save, discard or stay. A conflicting save keeps the draft open. Opening a local file through ChatGPT’s DMN file viewer also supports saving through its versioned file handle. If the desktop client opens a file link as plain text, use **Open model** from the sidebar.

The folder of the model is its workspace. The plugin reads and saves the tests file and the wizard sidecar of the model there (`<name>.tests.yaml` and `<name>.wizard.yaml`, also with `.yml`). You can add, change and remove test cases, save the values of a wizard run as a test case, and edit, make or remove the sidecar. **Save** writes the model, the tests and the sidecar. A file that another program changed since the editor read it is not replaced: Save tells you, and your changes stay open. For the loan example, the tests and the sidecar are written one time next to the practice copy.

**Go to** (Ctrl K) lists the other models of the folder and has **New model**. A model can import the models that are in its folder. The plugin does not go into the folders below it. **Export** writes the diagram (PNG or SVG) and the documentation (HTML or Markdown) next to the model.

The Wizard view shows the live wizard next to the sidecar: it runs on the model as it is in the editor, also with changes that are not saved. If the app does not permit the frame of the wizard, the view says so. **Build HTML file** writes `<name>.wizard.html` next to the model, from the saved model and sidecar, and **Open the file** opens it in your browser. **Preview** opens the built wizard in a stand-in host page in your browser: you see the message that the wizard sends on Submit, and you answer as the host. A small server of the plugin gives that page to the browser. It listens on this computer only (127.0.0.1), at an address with a random part, and it serves only the preview page and wizard files that the plugin built.

When another program changes the model, the tests or the sidecar, the editor reads the file again. If you have changes of your own, it asks first: **Load the file from disk** takes the file, **Keep my version** lets the next Save replace it. Only the folder of the model is watched. When a client offers an inline card, **Open fullscreen** expands it.

## Assistant actions in the preview

The MCP server exposes the shared guides through the Skills extension and `read_skill`. Each editor supplies its own ID for tools and model resources. `list_imports` gives the imports of the open model and the models of its folder. A proposal (`propose_change`, `propose_test_cases`) can change the model, its test cases and its wizard sidecar. The user accepts or rejects it, and only the user saves.

The assistant works in the folder of the open model: `list_models` gives its models, `open_file` opens one of them, and `create_model` makes a new model there (it never replaces a file). The editor keeps its ID when it changes to another model of the folder. `build_wizard` builds the HTML file from the saved files, and the Wizard view shows the result.

`preview_wizard` opens the built wizard in a stand-in host page, in the browser of the user. No action of the shared list is left out.

## Build and package from source

From the repository root:

```sh
npm ci
npm run pack:release -w @dmn-workbench/host-chat
npm run test:browser -w @dmn-workbench/host-chat -- --release
```

The archive is in `packages/host-chat/dist/`. The GitHub release workflow attaches it alongside the Copilot extension and desktop installers when a reviewed version is tagged.

The build also writes the plugin that Codex installs from the repository: the folder `codex-plugin` and the catalog `.agents/plugins/marketplace.json`, with the same files as the ZIP. These files are committed. They are the build of the last release: `npm run build` writes them again only when the version changes (in the version pull request). To write them on purpose, run `npm run build -w @dmn-workbench/host-chat -- --codex-copy`. `npm run check:codex-marketplace` fails when a catalog points to a plugin folder that is not there, or to a plugin that misses a file. To install the plugin with the real Codex CLI in a profile of its own, start its server and open a model, run:

```sh
npm run test:codex -w @dmn-workbench/host-chat                                   # from this checkout
npm run test:codex -w @dmn-workbench/host-chat -- --release                      # from the folder of the ZIP
npm run test:codex -w @dmn-workbench/host-chat -- --source ThomasRohde/dmn-workbench   # from GitHub
```

The test needs no sign-in. It uses the app server of Codex, as the desktop app does. To run the browser test below on the files that Codex installed, give their folder: `node packages/host-chat/test/loan.mjs --plugin <folder>`. To test before the next release, install the locally built archive with the same commands as above. Give a test build a version number of its own first (for example `1.2.4-test.1` in `plugin.json` and `.codex-plugin/plugin.json` of the extracted folder): the app keeps the page of a plugin for each version number, so a second build with the same number shows the old page. Close the app before `codex plugin add`, because the running plugin server locks the cache folder. For an existing prototype checkout install, `node packages/host-chat/build.mjs --preview` updates its development marketplace at `dist/marketplace`.

## Verify the loan workflow

```sh
npm run build -w @dmn-workbench/host-chat
npm run test:browser -w @dmn-workbench/host-chat
```

The test uses Playwright, installed locally or globally as for the other workbench browser checks. It runs the packaged MCP server over stdio and renders the real UI in a browser iframe. Its parent implements the ChatGPT file and messaging protocol. It tests a rule edit, contextual Ask, a returned explanation, proposal review, explicit acceptance, save and reopen. It also checks the sidebar folder picker, Recent models, save destinations, an unsaved switch, rejection, a conflicting external save, and persistence of the loan example. With --release it runs the server extracted from the distributable archive.

For a **real model-generated proposal**, install the built plugin and run the following command while signed in to Codex. It sends two sample requests using an ephemeral local chat and the account's normal model usage. The browser supplies the file-viewer surface and the installed runtime routes the requests to the model and plugin.

```sh
node packages/host-chat/test/loan.mjs --live
```

Use `--release --live` after packaging to exercise the extracted server and sidebar flow with the signed-in model. This mode gives the test its own temporary practice folder and recent-file list.

The loan sample begins with eight cases. Seven pass and “Score at limit 620” fails. The test changes the first credit-risk threshold from 720 to 721 without saving, then asks for a note on that rule. The note preserves the edited threshold and its test results. Reopening verifies the saved model against those results.

## How it works

The ChatGPT build bundles the shared Preact workbench and FEEL engine into an MCP Apps HTML resource. Its browser adapter uses the host bridge for files, chat messages and tool calls. Each open editor receives its own ID and a private connection key. Assistant tools run against that editor's live store, including the existing proposal, validation, acceptance and undo logic. The plugin works without starting the Electron app or a local HTTP listener.

The ChatGPT preview uses a neutral chat bubble with ChatGPT labels.

The marketplace build includes both the portable plugin manifest and the desktop compatibility manifest. The installable package contains the manifests, compiled runtime, icon and shared skill guides. The file write protocol, conversation entry points and active-chat messaging are described in the [OpenAI MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md).
