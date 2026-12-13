# DMN Workbench in the Claude desktop app (preview)

The extension for the Claude desktop app shows the workbench in a chat. Claude reads the open model,
explains it, and proposes changes. You accept or reject each proposal, and only you save.

This host is a **preview**. [stability.md](stability.md) makes no promise for it in 1.x. It uses the same
server and the same page as the ChatGPT desktop plugin (`packages/host-chat`), so the two have the same
functions. The [host guide](../packages/host-chat/README.md) describes them in full.

## Install

There are two parts. The first part is complete without the second part.

### 1. The extension (the workbench and the tools)

1. Download `dmn-workbench-claude-v<VERSION>.mcpb` from
   [GitHub Releases](https://github.com/ThomasRohde/dmn-workbench/releases).
2. Double-click the file, or drag it into the window of the Claude desktop app. You can also use
   **Settings**, **Extensions**, **Advanced settings**, **Install Extension**.
3. Choose **Install**.

Node.js comes with the Claude desktop app for Windows and macOS. Nothing else is necessary.

To get a new version, install the newer file in the same way. Then close the Claude desktop app fully and
start it again, and open the workbench in a new chat: an old chat keeps the page that it has.

### 2. The skills (optional)

The extension gives its seven guides to Claude through the tool `read_skill`. To have them as Claude skills
too, also in Cowork and Claude Code:

1. Open **Customize**, **Plugins**.
2. Add the marketplace `ThomasRohde/dmn-workbench`.
3. Install the plugin **dmn-workbench**.

The plugin has the skills only. In a chat, Claude does not start a local server from a plugin, so the
workbench comes with the extension.

### Without the extension file

Extract the `.mcpb` file (it is a zip file) to a folder that you keep. In the Claude desktop app, open
**Settings**, **Developer**, **Edit Config**, and add the server:

```json
{
  "mcpServers": {
    "dmn-workbench": {
      "command": "node",
      "args": ["C:\\path\\to\\the\\folder\\dist\\server.mjs"]
    }
  }
}
```

This way needs Node.js 22.12 or newer on your computer.

## Use

Start a chat and write: **Open DMN Workbench**. Claude asks if it can use the tool. Choose
**Always allow**: the page calls its own tools often (to read and save files, and to wait for requests of
Claude), and a question for each call stops the work.

- The page shows in the chat and asks for full screen at once, so that the workbench has the whole window.
  The chat input stays in view. Close the full screen with the button of the Claude app. A chat that you
  open again shows the page in full screen again.
- **Open model** opens a `.dmn` file from a folder of your computer. **Recent models** lists the last ten.
  **Loan pre-approval** is the example, in a practice copy of your own
  (`~/.dmn-workbench/chatgpt/loan-pre-approval.dmn`; the ChatGPT plugin uses the same copy).
- The folder of the model is the workspace. **Save** (Ctrl S) writes the model, its test cases
  (`<name>.tests.yaml`) and its wizard sidecar (`<name>.wizard.yaml`) there.
- **Ask Claude** (Ctrl I) puts a request with the selection into the chat input. Press **Enter** there to
  send it: the Claude desktop app does not send a message of a page by itself. Claude answers in the chat or in
  the Ask panel, or makes a proposal. The proposal shows at the top of the workbench with its changes and
  the test results. Choose **Accept** or **Reject**.
- The Wizard view shows the live wizard. **Build HTML file** writes `<name>.wizard.html` next to the model,
  and **Preview** opens it in a stand-in host page in your browser.

The assistant actions are the same as in the other hosts. See [copilot-actions.md](copilot-actions.md) and
[mcp-server.md](mcp-server.md). Each action takes the `editorId` of the open workbench. Claude gets it
after you open a model in the page.

## What the extension does on your computer

- The Claude desktop app starts the server (`dist/server.mjs`) as a program on your computer. It speaks to
  Claude through standard input and output. It opens no network port for this.
- It reads and writes the files of the folder of the model that you open: `.dmn` files, their tests and
  wizard files, and the export files. It keeps the list of recent models and the practice copy in
  `~/.dmn-workbench/chatgpt`.
- **Preview** starts a small web server on your computer only (address 127.0.0.1) and opens your browser.
- The page runs in a closed frame of the Claude desktop app. It loads nothing from the internet.
- What you ask Claude, and what Claude reads of the model, goes to Anthropic as in each chat.

## Limits

- **Preview.** A later version can change or remove this host.
- **Checked in the real app one time.** A test build was checked in the Claude desktop app for Windows on
  7 December 2026: the page, the loan example, Save, the live wizard and Ask work. The automatic test shows
  the page in a host that has only the MCP Apps standard. A later version of the app can differ.
- **No file viewer entry.** In the ChatGPT app a `.dmn` file opens the workbench from the file viewer. The
  Claude desktop app has no such entry. Open a model from the page, or let Claude open it.
- **An organization can switch off local extensions.** On a Team or Enterprise plan, an owner decides if
  `.mcpb` files and local servers are permitted.
- **No listing in the directory of Claude.** Install from the release. A listing needs the
  [desktop extension submission form](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) of Anthropic.
- **Claude Code shows no page.** With the server in Claude Code, Claude uses the tools as text, and no
  workbench shows.

## Build and test from source

```
npm ci
npm run pack:release -w @dmn-workbench/host-chat
npm run test:claude -w @dmn-workbench/host-chat
```

The file is `packages/host-chat/dist/dmn-workbench-claude-v<VERSION>.mcpb`. Its manifest is
`packages/host-chat/claude/manifest.json`. The test extracts the file, starts the server with the command
of the manifest, and shows the page in a browser frame with a host of the MCP Apps standard.

The skills of the plugin (`claude-plugin/skills`) are a copy of the shared skills. After a change of a
skill, run `node scripts/sync-claude-plugin.mjs`. The check `npm run check:claude-plugin` fails when the
copy is old.
