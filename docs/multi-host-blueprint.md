# Multi-host app blueprint

Facts checked on 13 December 2026. [architecture.md](architecture.md) describes the design of this repository; this document is the generic version, for other projects.

## Purpose and scope

Build the app once and ship it to four AI hosts: the GitHub Copilot app, Codex and the ChatGPT desktop app, the Claude desktop app, and a desktop app of your own. This blueprint gives the architecture, the package for each host, the MCP design, the tests, the release flow and the host limits that cost time to find.

All facts come from [DMN Workbench](https://github.com/ThomasRohde/dmn-workbench). It ships to the four hosts from one repository (versions 1.0 to 1.29, December 2026). The blueprint is generic: replace "the document" with what your app edits.

Host apps change each month. Check a host fact before you depend on it, and write down the date of the check.

| Host | What the user installs | Where the page shows | How the assistant reaches the app | Status in the reference app |
| --- | --- | --- | --- | --- |
| GitHub Copilot app | A plugin from a GitHub marketplace: a canvas extension and skills | A canvas panel next to the chat | Canvas actions; the page asks the agent through the SDK session | Stable |
| Codex and the ChatGPT desktop app | A plugin from a GitHub marketplace (Codex catalogue) | An MCP Apps page in the chat, inline or full screen | MCP tools over stdio | Preview |
| Claude desktop app | One `.mcpb` file; the skills as an optional Claude plugin | An MCP Apps page in the chat, inline or full screen | MCP tools over stdio | Preview |
| Own desktop app (Electron) | An installer or an AppImage that updates itself | A window of the app | An MCP server on 127.0.0.1, and a stdio bridge for any MCP client | Stable |

Read this if you start a new app of this kind, as an engineer or as a coding agent. Read the architecture and the host limits first. Then follow the checklist at the end.

## Architecture

Put the logic, the page and the server rules in shared packages. Give each host a thin adapter that only connects the shared parts to that host. In the reference app, the adapter for both chat hosts is about 1,450 lines of TypeScript (`packages/host-chat/src`).

```mermaid
flowchart TB
  subgraph hosts[Hosts]
    copilot[GitHub Copilot app<br/>canvas panel]
    chatgpt[ChatGPT and Codex<br/>MCP Apps page in chat]
    claude[Claude desktop app<br/>MCP Apps page in chat]
    desktop[Own desktop app<br/>window and MCP clients]
  end
  subgraph adapters[Host adapters]
    canvas[host-canvas<br/>Copilot SDK canvas]
    chat[host-chat<br/>one MCP server, two page builds]
    electron[host-desktop<br/>Electron and bridge]
  end
  subgraph shared[Shared parts: written once, used by every host]
    core[host-core<br/>local server, file rules, action list]
    mcp[host-mcp<br/>tools, resources, prompts, skills]
    page[UI page<br/>one source, host API swapped at build time]
    domain[Domain core<br/>no runtime dependencies]
  end
  copilot --> canvas
  chatgpt --> chat
  claude --> chat
  desktop --> electron
  canvas --> core
  electron --> core
  electron --> mcp
  chat --> mcp
  chat -- action list, file rules --> core
  mcp -- actions --> core
  core -- serves over HTTP --> page
  chat -- gives as an MCP resource --> page
  page -- calls --> domain
```

Read it from the top. A host loads its adapter. The Copilot and desktop adapters start `host-core`, and `host-core` serves the page over HTTP. The desktop app also starts `host-mcp`. The chat adapter uses the action list and the file rules of `host-core`, but it does not serve the page over HTTP: it gives the page as an MCP resource. Only a preview in the browser starts a small server on 127.0.0.1, when the user asks for it. The skills, the version and the icons have one source each, and the build copies them into each host package.

Six rules keep the hosts thin:

1. **One page source.** Each host build swaps one module of the page, the host API, at build time. A small build-time descriptor gives the assistant name, the icon and what the host can do.
2. **One domain core with no runtime dependencies.** The same code runs in the page, in the server, in a command line tool and in each exported file.
3. **The page never touches files.** It asks its server. The server applies the file rules.
4. **The assistant never edits the document.** It sends a proposal. The user accepts or rejects it in the page.
5. **One list of assistant actions.** Every host and every skill uses the same names, descriptions and input schemas.
6. **Built files come from the build.** Each host package is a release asset or a committed folder that the build makes. Nobody edits a built file by hand.

## Shared core

The shared core is four packages, and none of them knows a host. Write them first, and test them with one host before you add the next host.

| Package | What it holds | Rules |
| --- | --- | --- |
| `core` (domain logic) | The document model, the reader and writer, the evaluator, the checks | No runtime dependencies. A problem is data (a code, a plain text, a place), so a function does not throw on bad input. Keep input that you do not know, and write it back. |
| `ui` (the page) | All views, the store (the one place for state, undo and proposals), the editors | It talks to the outside only through one module, `api.ts`. A host build replaces that module. A build-time descriptor sets the assistant name, the icon and the abilities. |
| `host-core` (local server) | The HTTP server for the page, the file rules, the file watch, the builds, the list of assistant actions, a dev mode | It imports no host SDK. A host starts it with options and gets back the address, the actions and `close()`. |
| `host-mcp` (MCP server) | Tools, resources, prompts, instructions, skills, the stdio bridge | One function (`buildServer`) makes the MCP server of every host, from the action list of `host-core`. |

### The host contract

A host calls `startApp` of `host-core` with these options:

| Option | What it is |
| --- | --- |
| `root` | The workspace folder. |
| `uiDir` | The folder of the built page. |
| `assistant` | An assistant port: `name`, `connected()` and `ask(prompt, {title})`. Without it, the requests of the page wait (dev mode). |
| `assistantKind` | `copilot`, `mcp` or `none`. With `mcp` or `none`, the page shows no request buttons and no brand name of a host. |
| `base`, `port` | A random path prefix (24 random bytes as hex) and a free port. |

It gets back `url`, `actions` (each action as a function), `actionList` (name, group, description, input schema) and `close()`.

### The page API

Give the page one typed interface (`HostApi`). The HTTP version calls the local server: info, file list, read, write, events, reply, ask, export and build. The chat version calls MCP Apps methods: `callServerTool`, `sendMessage`, `updateModelContext` and `readServerResource`. A type check makes sure that each version satisfies the same interface.

### State lives in the page

- The page holds the open document, the unsaved changes, undo and the evaluator.
- The server keeps only the last state snapshot that the page sent. Quick read actions answer from it.
- An action that needs the live document goes to the page as a request event. The page must answer in 20 seconds.
- Only the newest page gets a request. Actions run one at a time, in the order they come.

### File rules

Put these in `host-core`, so that every host has them:

- Read and write only the file types of the app, and only inside the workspace (`insideRoot` with real paths). Refuse a link that leads out.
- Write a temporary file, then rename it. Never write through a symbolic link.
- Use tagged writes. Each read gives a content hash (SHA-256). A write gives the tag back, and the server replaces the file only when it still has that content. Else it answers "conflict" (409), and the page keeps the draft.
- Skip folders such as `node_modules`, `.git` and `dist`. Search at most 8 folders deep. Accept a request body of at most 8 MB.
- Remember your own writes, so that the file watch does not report them to the page.
- Watch with `fs.watch`. Where it does not work, compare the change times every 1.5 seconds.

### Dev mode

Run `host-core` without a host: `node extension.mjs --dev --port 5173 --root <folder>`. Dev mode adds endpoints that run an action (`POST dev/action/<name>`), list the actions, list the requests of the page and answer them as the assistant would. The browser tests use this mode.

## MCP server design

Give every assistant the same tools from one action list, and keep each change behind a proposal that the user accepts. Use the newest MCP revision with the official TypeScript SDK. The reference app uses revision 2026-07-28 with `@modelcontextprotocol/server` and `@modelcontextprotocol/node` (version 2), and it still serves clients of a 2025 revision.

| MCP feature | How to use it | Why |
| --- | --- | --- |
| Tools | One tool for each action, with the same name, description and input schema as the canvas actions. Start each description with its group, for example `[Explain]` or `[Build]`. | One action list for all hosts and all skills. |
| Tool annotations | Mark read-only tools (`readOnlyHint`). Say which tools change what the user sees, make a file or make a proposal. | A client can run the read tools without a question to the user. |
| Structured results | Give each answer as a structured value and as JSON text. | New clients read fields. Old clients read the text. |
| Error results | Give `isError` with plain words that say what to do next. | The assistant reads the reason and corrects its call. |
| Resources | The open document, its tests and its settings, as they are in the page now, with unsaved changes. Send change notes, and join the notes of a burst. | The user can attach the document to a chat with no tool call. |
| Prompts | Ready-made requests, for example "explain this", "find gaps", "why did this test fail". | A host without request buttons in the page offers these in their place. |
| Instructions | The rules: read first, a change is always a proposal, do not edit the files on disk. | The assistant knows the rules before its first call. |
| Skills | The Skills extension (`io.modelcontextprotocol/skills`), and a `read_skill` tool for other clients. | Every host gets the same guides. |
| MCP Apps | A `ui://` resource of type `text/html;profile=mcp-app` (chat hosts only). | The page shows in the chat. |

Do not use these, on purpose:

- **Elicitation for Accept or Reject.** Only the page can show the diff, the problems and the test results of a proposal. The assistant reads the decision with `get_proposal_status`.
- **Sampling, roots and logging.** The 2026-07-28 revision marks them as old.
- **Tasks.** No action runs for a long time.

### Proposals, not edits

An action that changes the document makes a proposal. The page applies it to a copy, checks the copy and runs the tests on it. The page answers the assistant with the changes, the problems and the test results, and it shows a bar with Accept and Reject. Accept makes the copy the document, as one undo step. A proposal keeps a short `requestRef`, so that the page can link it to the request of the user.

### Ids and keys in a chat

A chat can show more than one page. Each page gets an `editorId`, which the assistant sees, and a private `key`, which only the page knows. Every assistant tool takes the `editorId`. Every page-only tool also needs the `key`. The assistant gets the `editorId` only after the user opens a document in the page.

- Hide page-only tools with `_meta.ui.visibility: ["app"]`: save, read the folder, wait for a request, reply.
- Keep file content out of the context of the model. A page-only tool gives its data in `_meta` and an empty `content`.
- Use a long poll for requests. The page calls `next_request`, and the server answers when an assistant action needs the page. The page answers with `reply`.
- Expire a page that has not called for 60 seconds, and fail its open requests with a clear message.

### Size limits

Do not send large text in one call. The Copilot app refused tool calls of about 100 KB one time, also when the server accepted 8 MB. That is an observed refusal: the real limit is not known. Add `part` and `parts` fields for a long text, and keep the parts per action until the last part comes. Tie the parts to the editor session and the document revision of part 1. Refuse a part when either one changed, and check again just before the page shows the proposal. Else a correct upload can land on the wrong draft. Above 25,000 characters, a read action gives a map of the keys, and the whole text only on request.

### Security of the HTTP server

- Listen on 127.0.0.1 only, on a port of its own. The page server does not answer MCP.
- Ask for a bearer token of 16 characters or more. The host makes it and shows it to the user.
- Refuse a request with an `Origin` or a `Host` that is not local (this stops DNS rebinding).
- If the user switches the token off, still refuse a request from a browser (it has an `Origin` or a `Sec-Fetch-Site` header).

### The stdio bridge

Many assistants start a command and speak MCP over its input and output. Give them a bridge: a small program that `buildServer` makes with the same tools, prompts and skills. It sends each call to the running app over HTTP. Before each call, it reads the address and the token from the connection file of the app (`connection.json`). It uses only an address on 127.0.0.1. When the app does not run, the bridge still lists its tools, and an action answers "Start the app".

## Agent skills

Write each skill once. The build copies it into each host package, and a check fails when a copy is old.

- A skill is a folder with a `SKILL.md` file. Its front matter has `name` and a `description` that says when to use the skill.
- Keep the shared skills in one folder (`plugin/skills/`). Their text must fit every host.
- The skill that drives the app is different in each kind of host, because the user opens the app in a different way. Keep a second edition for MCP hosts (`host-mcp/skills/`). A later folder replaces a skill of the same name. A test checks that the two editions have the same action list and the same text about proposals.
- Test the skills: run their examples against the domain core, and check that each action name is in the action list.
- Say in `AGENTS.md` that the product skills are text for the assistants of the users, not instructions for a coding agent.

| Host | How the skills get to the assistant |
| --- | --- |
| Copilot app | The plugin: `plugin.json` has `"skills": "skills/"`. |
| Codex and the ChatGPT desktop app | The build copies them into the plugin (`dist/skills`). The MCP server gives them through the Skills extension and `read_skill`. |
| Claude desktop app | The `.mcpb` server gives them through `read_skill`. An optional Claude plugin (`.claude-plugin/marketplace.json` to `claude-plugin/`) holds a synced copy, so that they are Claude skills too. |
| Own desktop app and other MCP clients | `host-mcp` gives them through the Skills extension and `read_skill`. |

## Host 1: GitHub Copilot app

The Copilot app runs an extension program in a Node process of its own. The program registers a canvas, serves the page from a local HTTP server, and gets the agent actions through the SDK. The repository is a plugin marketplace, so the app installs the plugin straight from GitHub.

```text
plugin/
  plugin.json                  name, version, "skills": "skills/", "extensions": "extensions/"
  skills/<name>/SKILL.md
  extensions/<app>/            built and committed
    extension.mjs              host-canvas and host-core in one bundle (not minified)
    extension.json             the canvas: id, name, description, icon, input schema, actions
    icon.png                   must be PNG
    ui/                        the built page: index.html, app.js, lib-<hash>.js, app.css
.github/plugin/marketplace.json  the catalogue: "source": "./plugin"
```

### How it works

1. The app reads `extension.json` before the program runs. It starts the program when the user opens the canvas or the agent calls an action.
2. `extension.mjs` imports the SDK that the app gives it. Do not bundle the SDK.
3. On `open(ctx)`, start `host-core` for that canvas instance. The workspace is the working folder of the session. Return `{url, title}`.
4. On `onClose`, stop that server.
5. Each canvas action calls the action of the same name on that instance.
6. A request from the page goes to the agent with `session.sendAndWait(prompt)`. The request shows in the chat as a user message. After 10 minutes, stop waiting: the answer is then in the chat only.

### Support two SDK names

Copilot apps before 1.5 give `@github/copilot-sdk` and want the canvases as a list. Version 1.5 and later give `@microsoft/copilot-sdk` and want `{definitions: [...]}`. Choose by the import that works, not by a version number:

```ts
let oldSdk = false;
const sdk = await import('@microsoft/copilot-sdk/extension').catch(() => {
  oldSdk = true;
  return import('@github/copilot-sdk/extension');
});
const canvas = sdk.createCanvas({ ...declaration, open, onClose, actions });
await sdk.joinSession({ canvases: oldSdk ? [canvas] : { definitions: [canvas] } });
```

### Rules for this host

- Keep each file below 1,000,000 bytes. The app refuses a larger file when it installs from GitHub. Split the page into `lib-<hash>.js` chunks, and add a test that fails at 900,000 bytes.
- Make `extension.json` and the registered canvas from one source file, so that they cannot differ.
- Commit the built extension folder. CI runs the build and fails when `git diff` shows a change.
- Tell the user to install only one copy of the extension. With the plugin and a personal copy, the canvas does not open and the app gives no clear message.

### Install

```sh
copilot plugin marketplace add <owner>/<repo>
copilot plugin install <plugin>@<marketplace>
```

In the app, the dialog "Install plugin" takes the same name, `<plugin>@<marketplace>`, after the marketplace is added.

## Host 2: Codex and the ChatGPT desktop app

Codex and the ChatGPT desktop app load a plugin that starts a stdio MCP server. The server gives an MCP Apps page, and the page shows in the chat. The repository is a Codex marketplace that points to a committed build of the last release.

```text
.agents/plugins/marketplace.json  the catalogue: source {source: local, path: ./codex-plugin}, policy, category
codex-plugin/                     built and committed: the build of the LAST RELEASE
  plugin.json                     name, version, extensions.com.openai.interface (displayName, logo, composerIcon)
  .codex-plugin/plugin.json       the desktop manifest: interface, "mcpServers": "./.mcp.json"
  .mcp.json, mcp.json             stdio server: node dist/server.mjs (mcp.json: ${PLUGIN_ROOT}/dist/server.mjs)
  assets/icon.png
  dist/server.mjs                 the whole server in one bundle (Node 22 or newer)
  dist/editor.html                the whole page in one HTML file, CSS and JS inline (3.9 MB works)
  dist/skills/                    the shared skills
```

### How it works

1. The server registers the page as the resource `ui://<app>/editor.html`, type `text/html;profile=mcp-app`.
2. An entry tool has `_meta.ui.resourceUri` set to that address. The host shows the page when the tool runs. ChatGPT also reads `openai/ui`: entry points (`thread`, `global`, or `file` with extensions) and the display mode (`fullscreen`).
3. The page uses `App` from `@modelcontextprotocol/ext-apps`. ChatGPT adds two methods: `openai/message` sends a message to the active chat, and `openai/resources/write` saves a file of its file viewer. Find them with `getHostCapabilities()`, and work without them.
4. The workspace is the folder of the document that the user opens. Keep the recent files and a practice copy in `~/.<app>/`.
5. For a page that must open in the browser (a preview), start a small server on 127.0.0.1 with a random token in the path.

### Rules for this host

- Call `process.chdir(homedir())` when the server starts. Codex starts it in the plugin folder, and on Windows the app then cannot uninstall or upgrade the plugin while it runs.
- Use no `<form>` element. The frame has no `allow-forms`, so a submit is dropped with no message. Use buttons and key handlers.
- Draw images from `data:` addresses. The frame refuses `blob:` addresses.
- Do not expect that the server gets the variables of the shell. Codex gives the server only a small default set, such as `HOME` and `PATH`. Set each variable that the server needs in `env`, or forward it by name with `env_vars`.
- Write `codex-plugin/` again only when the version changes. Codex keeps a plugin by version, and the app keeps the page by version.

### Install and update

The user needs Node.js 22.12 or newer on `PATH`, because the plugin server runs with `node`.

```sh
codex plugin marketplace add <owner>/<repo>
codex plugin add <plugin>@<marketplace>
codex plugin marketplace upgrade <marketplace>
```

In the app: **Customize**, **Plugins**, **Add**, **Add a marketplace**. Leave the Git ref empty to follow the default branch. Update with **Settings**, **Plugins**, tab **Marketplace**, **Upgrade**. For a small download, give the sparse paths `.agents/plugins` and `codex-plugin`.

## Host 3: Claude desktop app

The Claude desktop app runs the same MCP Apps server from one `.mcpb` file. Build it in the same package as the ChatGPT plugin. The only differences are a manifest and a second page build that names Claude.

```text
packages/host-chat/claude/manifest.json   the .mcpb manifest (manifest_version 0.3)
dist/<app>-claude-v<version>.mcpb         a zip: manifest.json, icon.png, dist/server.mjs, dist/editor.html, skills
.claude-plugin/marketplace.json           the catalogue for the optional skills plugin: "source": "./claude-plugin"
claude-plugin/skills/                     a synced copy of the shared skills; a check fails when it is old
```

The important parts of the manifest:

```json
{
  "manifest_version": "0.3",
  "server": {
    "type": "node",
    "entry_point": "dist/server.mjs",
    "mcp_config": { "command": "node", "args": ["${__dirname}/dist/server.mjs"] }
  },
  "tools_generated": true,
  "prompts_generated": true,
  "compatibility": { "platforms": ["win32", "darwin"], "runtimes": { "node": ">=22.12.0" } }
}
```

### How it works

1. The user double-clicks the `.mcpb` file or drags it into the app. Node comes with the app.
2. The user writes "Open <app>" in a chat. Claude asks to use the tool. Tell the user to choose **Always allow**, because the page calls its own tools often.
3. The page shows in the chat, inline or full screen. Let the page ask for full screen when it opens: the app first shows a small card.
4. `sendMessage` puts the text in the chat input and does not send it. Tell the user to press Enter.
5. Claude does not see the page-only tools (`visibility: ["app"]`).

### Rules for this host

- Put the page in the `.mcpb` file. A Claude plugin in a chat loads only its skills. The local server of a plugin loads only in Cowork and Claude Code, and Claude Code shows no page.
- Give the `.mcpb` file with each GitHub release: that is the direct install. For a listing in the Claude directory, use the [desktop extension submission form](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) of Anthropic.
- Use a neutral chat icon. Anthropic permits its marks only in materials that it approves in writing.
- Tell the user to quit the app fully after an update, and to open a new chat. An old chat keeps its old page.
- Say in the docs that an organisation on a Team or Enterprise plan can switch off local extensions. Some also demand a signed `.mcpb` file (`mcpb sign`).

## Host 4: Own desktop app (Electron)

The desktop app shows the page in a window of its own and runs an MCP server, so the user can connect the assistant that they already have. It has no assistant of its own and shows no brand of an assistant.

### How it works

1. For each folder that the user opens, the main process starts `host-core` with `assistantKind: 'mcp'` and loads its address in the window. The address has a random path prefix.
2. The MCP server starts once, with the app, and runs until the app closes. With no folder open, an action answers "No folder is open". So an assistant keeps its connection when the user changes the folder.
3. While the app runs, it writes `connection.json` in its user data folder: the address, the token, the version, the process and the open folder. It removes the file when it closes.
4. The dialog **Connect an assistant** gives the settings text in three forms: VS Code (top key `servers`), other programs (top key `mcpServers`), and the address with the token.

The first two forms start the stdio bridge with the program of the app itself. `ELECTRON_RUN_AS_NODE` makes it run as Node, with no window, so the user needs no Node.js:

```json
{
  "servers": {
    "<app>": {
      "type": "stdio",
      "command": "C:\\Users\\you\\AppData\\Local\\Programs\\<App>\\<App>.exe",
      "args": ["C:\\Users\\you\\AppData\\Local\\Programs\\<App>\\resources\\app.asar\\dist\\bridge.cjs"],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}
```

### Security of the window

- Run each page in a sandbox, with context isolation and no Node.js.
- Give the app page no preload bridge. Only the pages that are files of the app get the bridge, and the main process checks the sender of each call.
- Let a page open no window and go to no other site. Open a web link in the browser of the user.
- Give a page no permission but to write to the clipboard. Give the pages of the app a content security policy with no inline script.

### Updates and packages

- Build a Windows installer (NSIS), a Linux AppImage and a deb package. The installer and the AppImage update themselves; the deb package does not.
- Use electron-updater with GitHub Releases. The update lists (`latest.yml`, `latest-linux.yml`) name each file and its SHA-512 hash.
- Sign the update list with an Ed25519 key. The private key is a secret of the repository, and the app has the public key built in. The app installs only when the signature is good, and only after it asks the user.
- Plan the code signing of the Windows installer early. Without it, Windows shows "Windows protected your PC" at the first start. Free signing for open source can ask that the project page is findable in Google first.

## Repository layout

Use one repository for all hosts, with npm workspaces. The repository is also the marketplace of three hosts: each host reads its own catalogue on the default branch.

```text
.github/plugin/marketplace.json    Copilot catalogue -> ./plugin
.github/workflows/                 ci.yml, tag.yml, release.yml, pages.yml
.agents/plugins/marketplace.json   Codex catalogue -> ./codex-plugin
.claude-plugin/marketplace.json    Claude catalogue -> ./claude-plugin
packages/
  core/          domain logic, no runtime dependencies
  ui/            the page, one source; api.ts is the host port
  host-core/     local server, file rules, action list, dev mode
  host-mcp/      MCP server, prompts, skills, stdio bridge
  host-canvas/   Copilot canvas adapter
  host-chat/     MCP Apps server and page builds for ChatGPT and Claude; claude/manifest.json
  host-desktop/  Electron app
plugin/          Copilot plugin: plugin.json, skills/, extensions/<app>/ (built)
codex-plugin/    Codex plugin (built, last release only)
claude-plugin/   skills/ (synced copy)
scripts/         check-versions, sync of the skills, check of the Codex catalogue, format check
docs/            architecture, MCP server, one page for each host, stability promise
AGENTS.md        rules for coding agents; CLAUDE.md holds only "@AGENTS.md"
```

Codex can also read the Claude catalogue. When both are present, it takes `.agents/plugins/marketplace.json`, so Codex users get the full plugin and not only the skills.

### Built files in Git

The apps install from GitHub, so some built files must be in Git.

| Files | Made by | Commit them |
| --- | --- | --- |
| `plugin/extensions/<app>/` | `npm run build` | With each change of the source. CI fails when they are not the build of the source. |
| `codex-plugin/` and `.agents/plugins/marketplace.json` | `npm run build`, when the version changes | Only in a pull request that changes the version. They are the build of the last release. |
| `claude-plugin/skills/` | The sync script | When a skill changes. A check fails when the copy is old. |

- Never change a built file by hand.
- A merge can give conflicts in built files. Take the version of `main`, build again, and add the result. Do not merge built files line by line.
- Bundles are minified, with very long lines. Search with `git grep` or `rg`, and leave out `dist/`, the plugin folders and `node_modules/`.

## Testing

Test each layer where it is cheap, test each host package from its real archive in CI, and check each host in the real app once for each release. A full CI run of the reference app takes about 8 minutes.

| Layer | What to test | How |
| --- | --- | --- |
| Domain core | Unit tests, and a public conformance suite if one exists | vitest |
| Page | A smoke test against dev mode, in parts that run in parallel (`PARTS=core,export`) | Playwright, a fixed version |
| No assistant | With `assistantKind: mcp` or `none`, the page shows no request button and no brand name of a host | Playwright |
| `host-core` | File rules, tagged writes, the file watch | vitest |
| `host-mcp` | The official MCP client over HTTP, once as a client of the newest revision and once as a 2025 client; skills through the extension and through the tool | `@modelcontextprotocol/client` |
| Copilot extension | Each file below 900,000 bytes; the committed folder is the build of the source; both SDK shapes | vitest and `git diff --exit-code` |
| ChatGPT and Codex plugin | The page in a sandboxed frame with no `allow-forms`, in a test host that has the ChatGPT file and message methods; install with the real Codex CLI in a profile of its own; the catalogue points to a complete plugin | Playwright, Codex CLI with a fixed version |
| Claude extension | Extract the `.mcpb`, start the server with the command of the manifest, show the page in a host of the MCP Apps standard | Playwright |
| Desktop app | The app on Windows and on Linux; the update rules and the signature check without a window | Electron and Playwright in CI |
| Windows folder lock | Uninstall while the server runs | The Windows CI job |

### Checks in the real apps

1. Give each test build a version of its own, for example `1.3.0-test.1`. The tag workflow ignores such versions, and the next release must be higher.
2. Quit the host app before you install. A running server locks the cache folder.
3. Before you trust a result, make sure that the page is the new build, for example by a new text or the version in About. The ChatGPT app keeps an open page old until a restart.
4. Check the installed files with a read-only script (hashes), to know which build the app has.
5. Keep a list of checks for each host, and write down what you checked, where and when, in `TODO.md` or the host page of `docs/`.

An agent can do the checks with computer use in the Copilot app and the ChatGPT app. In the reference test setup, computer use could not control the Claude desktop app, so a person checked it. To test a real assistant answer, add a live mode that sends sample requests through a signed-in account.

## Release and versioning

A release needs no command: merge a pull request that changes the version, and two workflows tag, build, test and publish the package of every host. In the reference app, the tag comes 15 seconds after the merge and the release is complete in about 3.5 minutes.

1. **The version pull request** changes the version in each file of the list in `scripts/check-versions.mjs`. It moves the notes under `[Unreleased]` in the change log to the new version, and it commits the built files, `codex-plugin/` too.
2. **`tag.yml`** runs on a push to `main` that changes a `package.json`, and again after CI on `main`. It tags only a plain version (`1.2.3`, not `1.2.3-test.1`), only the newest commit of `main`, and only when the change log has a part for the version. When the merged pull request had the same files and its CI passed, it tags at once. Else it waits for CI on `main`.
3. **`tag.yml` starts `release.yml`** with `gh workflow run`. A tag that a workflow makes with `GITHUB_TOKEN` does not start other workflows.
4. **`release.yml`** checks that the committed builds are the build of the source. It makes the GitHub release with the Copilot extension zip, then tests and adds the ChatGPT zip, the Claude `.mcpb`, the Windows installer and the Linux packages with their signed update lists.
5. **The web page** is built again, so that its links name the new files.

### Rules

- One version in all parts of the app. A check script lists each file that holds it.
- A patch version for fixes, a minor version for features. Do not make a major version while a stability promise is in force. Write the promise in `docs/stability.md`, and name the hosts that are previews with no promise.
- A second release line (for example an npm package) gets its own version, tag prefix and change log. Use a matrix in `tag.yml`. Publish to npm with trusted publishing (`id-token: write`), with no token.
- Do not push tags by hand. Cloud agents cannot push tags, and local safety checks refuse it. The workflow removes this step.
- Users of Codex follow the default branch. Because `codex-plugin/` is the build of the last release, `main` can always be installed.
- Each release adds the committed builds to the history (about 6 MB, 1.5 MB packed). Tell users about sparse paths. If the repository gets too large, publish the plugin as an npm package and use the `npm` source of the catalogue.

## Known host limits and pitfalls

Each row cost real time to find in the reference app. Many of them fail with no message, so design for them before the first build. The dates are the dates of the checks, in December 2026.

| Host | Limit or pitfall | What to do |
| --- | --- | --- |
| Copilot app | A file larger than 1,000,000 bytes is refused when the plugin installs from GitHub. | Split the bundles. Add a test that fails at 900,000 bytes. |
| Copilot app | Apps before 1.5 and apps from 1.5 have different SDK names and canvas shapes. | Choose by the import that works (see Host 1). |
| Copilot app | Two copies of the extension (personal and plugin): the canvas does not open. The extension never starts, so it cannot tell the user. | Say "one copy only" in the install text. |
| Copilot app | The canvas icon must be a PNG file. | Use `icon.png`. |
| Copilot app | The page loads only when the session shows in the panel. | An action for a hidden canvas waits 10 seconds, then says what to do. |
| Copilot app | A tool call of about 100 KB was refused one time (9 December 2026). The real limit is not known. | Send long text in parts, tied to the session and the revision. Give a key map above 25,000 characters. |
| ChatGPT app | The frame has no `allow-forms`: a form submit is dropped with no message. | Use no `<form>` element. |
| ChatGPT app | An image from a `blob:` address is refused. | Use `data:` addresses. |
| ChatGPT app | The app keeps the page of a plugin for each version number, also after a restart. An open page stays old until the app restarts and the page opens again. | Give each test build its own version. |
| ChatGPT app | A page opened from the plugin page, not from a chat, has no composer: messages fail. | Find this, and tell the user to open the page from a chat. |
| ChatGPT app | The preview reads the window of its nested frame directly. That works only while the frame of the app has `allow-same-origin`. | Put the nested page in `srcdoc`. Change to `postMessage` if the app takes `allow-same-origin` away. |
| Codex on Windows | The server runs in the plugin folder, so uninstall and upgrade fail (EBUSY). | `process.chdir(homedir())` at the start. |
| Codex | The server gets only some environment variables. | Do not expect the variables of the shell. Set the variables that the server needs in `env`, or forward them with `env_vars`. |
| Codex | A marketplace of the same name from another Git ref is refused. `marketplace add` with the CLI changes the source but does not install again. | Remove the marketplace first. Run `codex plugin add` after `marketplace add`. |
| Claude desktop app | `sendMessage` fills the chat input but does not send it. | Tell the user to press Enter. |
| Claude desktop app | Each tool call can ask for permission, and the page calls its tools often. | Tell the user to choose Always allow. |
| Claude desktop app | A plugin in a chat loads only skills. An organisation can switch off local extensions. | Ship the page in the `.mcpb` file, on GitHub Releases. A listing in the directory goes through the desktop extension submission form. Say the limits in the docs. |
| Claude desktop app | In the reference test setup (computer use through the Claude desktop app on the same computer), computer use could not control the Claude desktop app. | A person checks the real app. |
| Claude desktop app | An old chat keeps its old page after an update. | Tell the user to quit the app and open a new chat. |
| Chat hosts | The test frames have no `allow-modals`, so print is blocked. Not yet checked in the real apps. | Check print in each app. Hide the button where it does not work. |
| Electron | An unsigned Windows installer gives the warning "Windows protected your PC". The deb package does not update itself. | Plan code signing early. Say it in the install text. |
| All hosts | Brand marks: GitHub lets you show an integration with the Copilot Octicon. OpenAI permits its mark only as supplied, in black or white, less prominent than your name. Anthropic permits its marks only with written approval. | Keep the rules and sources in `docs/brand-marks.md`. Use a neutral icon where you have no permission. |

## Checklist for a new project

Build in this order: the shared core and one host first, then the MCP server, then the chat hosts. Merge and test each phase before the next phase starts.

### Phase 1: shared core

- [ ] Domain core with no runtime dependencies. Problems are data.
- [ ] Page with one host port (`api.ts`) and a build-time host descriptor.
- [ ] `host-core`: local server, file rules, tagged writes, file watch, action list, dev mode.
- [ ] The proposal flow: a copy, its checks and tests, Accept and Reject, `get_proposal_status`.
- [ ] One source for the skills, with tests of their examples and action names.

### Phase 2: hosts

- [ ] Copilot: `host-canvas`, `extension.json` from the same source as the canvas, PNG icon, `plugin/`, `.github/plugin/marketplace.json`, the file size test, both SDK names.
- [ ] `host-mcp`: `buildServer`, tools from the action list, annotations, resources, prompts, instructions, skills, token and origin checks.
- [ ] Desktop app: window, MCP server, the dialog Connect an assistant, stdio bridge with `ELECTRON_RUN_AS_NODE`, `connection.json`, signed updates.
- [ ] Chat hosts: MCP Apps resource, entry tool, hidden page-only tools, `editorId` and `key`, long poll, one page build for each host name.
- [ ] Codex: `codex-plugin/`, `.agents/plugins/marketplace.json`, `chdir` at the start, the catalogue check, a test with the real Codex CLI.
- [ ] Claude: `manifest.json`, the `.mcpb` in each release, `.claude-plugin/marketplace.json`, the check of the skills copy.

### Phase 3: release and documents

- [ ] One version in all files, a check script, a change log, `tag.yml` and `release.yml`. Test versions (`-test.N`) never get a tag.
- [ ] `AGENTS.md` with the commands, the built files, the release steps and the do-nots. `CLAUDE.md` holds only `@AGENTS.md`.
- [ ] `docs/stability.md`: what is stable, and which hosts are previews.
- [ ] A page in `docs/` for each host: install, update, remove, what it does on the computer, limits.
- [ ] A list of checks in the real app for each host, with the date of the last check.

## Sources

The reference app, read on 13 December 2026:

- [Repository](https://github.com/ThomasRohde/dmn-workbench)
- [AGENTS.md](https://github.com/ThomasRohde/dmn-workbench/blob/main/AGENTS.md)
- [Architecture](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/architecture.md)
- [MCP server](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/mcp-server.md)
- [Claude desktop app](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/claude-desktop.md)
- [Desktop app](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/desktop-app.md)
- [ChatGPT and Codex plugin guide](https://github.com/ThomasRohde/dmn-workbench/blob/main/packages/host-chat/README.md)
- [Copilot canvas host](https://github.com/ThomasRohde/dmn-workbench/blob/main/packages/host-canvas/src/extension.ts)
- [Chat host server](https://github.com/ThomasRohde/dmn-workbench/blob/main/packages/host-chat/src/server.ts)
- [tag.yml](https://github.com/ThomasRohde/dmn-workbench/blob/main/.github/workflows/tag.yml) and [release.yml](https://github.com/ThomasRohde/dmn-workbench/blob/main/.github/workflows/release.yml)
- [TODO.md](https://github.com/ThomasRohde/dmn-workbench/blob/main/TODO.md): the open host limits
- [Getting started with local MCP servers on Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop): the submission routes of Anthropic

The checks in the real apps were made from 2 to 12 December 2026. `TODO.md` keeps the open points of each host.
