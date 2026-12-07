# The MCP server

The package `packages/host-mcp` gives the agent actions of the workbench to an assistant over the
Model Context Protocol (MCP). It is for a host that has no assistant of its own: the desktop app.
The Copilot canvas does not use it.

An MCP client (an assistant that the user already has) connects to the server. It then works on the
model that is open in the workbench, with the same actions that Copilot has in the canvas.

The server is not in the Copilot extension: `extension.mjs` does not get larger.

## The protocol version

The server uses the 2026-07-28 revision of MCP, the newest one, with the official TypeScript
library (`@modelcontextprotocol/server` and `@modelcontextprotocol/node`, version 2).

In this revision each request stands alone. There is no handshake and no session. This fits the
workbench: all state is in the page, and the server keeps nothing for a client.

A client that only knows a 2025 revision is served too. It gets the same tools, resources and
prompts. It does not get change notes (see "Resources").

## What the server uses from MCP

| Feature | How it is used | Why |
|---|---|---|
| Tools | One tool for each agent action (see [copilot-actions.md](copilot-actions.md)). The name, the description and the input schema are the same as in the Copilot canvas. | One list of actions for all hosts. The skills name the same actions. |
| Tool annotations | Each tool says if it reads only. 18 tools read only. `open_file` and `select` change what the workbench shows. `create_model` makes a new file and never replaces one. `propose_change` and `propose_test_cases` make a proposal. `build_wizard` replaces the built wizard file. `preview_wizard` opens a page of the local server in the browser of the user. No tool reaches outside the computer. | A client can run the tools that read without a question to the user. |
| Structured results | The answer of an action is given as JSON text and as a structured value. | A client can read fields without parsing text. Older clients read the text. |
| Error results | An action that fails gives a tool result with `isError`, with the words of the action. | The assistant reads the reason and can correct its call. |
| Resources | Three: `dmn-workbench://open/model.dmn`, `dmn-workbench://open/tests.yaml` and `dmn-workbench://open/wizard.yaml`. They are the files of the open model as they are in the workbench now, with changes that are not saved. | A user can attach the model to a chat without a tool call. |
| Change notes | A client can listen (`subscriptions/listen`) for changes of a resource. The server sends a note when the page reports a change. Notes of a burst go out as one. | The client knows when its copy of the model is old. |
| Prompts | Six ready-made requests: `explain_decision`, `find_gaps`, `why_failed`, `add_limit_tests`, `build_model` and `write_wizard`. | The page has no request buttons with this host. The client offers the requests in their place. |
| Instructions | The rules for an assistant go with the description of the server: read first, a change is always a proposal, do not edit the files on disk. | The assistant knows the rules before its first call. |
| Skills | The seven skills (see below), with the Skills extension of MCP and with the tool `read_skill`. | The assistant gets the same guides as the Copilot agent gets from the plugin. |

## Skills

A skill is a guide for an assistant: a folder with a file `SKILL.md`. The server gives seven skills:
`dmn-workbench` (drive the workbench), `policy-to-dmn`, `dmn-modeling`, `feel`, `dmn-tests`,
`wizard-sidecar` and `executive-description` (describe the open model for executives).

- Six are the skills of the Copilot plugin, from `plugin/skills`. Their text fits every host.
- `dmn-workbench` has an edition for an MCP client, in `packages/host-mcp/skills`. The skill of the
  plugin says how to open the Copilot canvas. This edition says that the user opens a folder in the
  program, and it names the prompts and the resources. A test checks that the list of actions and
  the text about proposals are the same in the two editions.

A client gets the skills in two ways:

| Way | For | How |
|---|---|---|
| The Skills extension of MCP (`io.modelcontextprotocol/skills`) | A client that knows the extension | It lists the skills (`skills/list`) and loads the one that fits. Each file has a digest, and the client checks it. |
| The tool `read_skill` | Every other client | The rules of the server list each skill with the words that say when to use it. The assistant reads a skill with the tool before it does that kind of work. |

A host reads the skills with `loadSkills([folder, ...])` and gives the result to `startMcpServer`
as `skills`. A skill of a later folder takes the place of a skill with the same name of a folder
before it. A skill with a fault stops the start.

## What the server does not use, on purpose

- **A question to the user through the client (elicitation) for Accept or Reject.** The user accepts
  or rejects a proposal in the workbench. Only there the change shows as a diff, with the problems
  and the test results of the proposed model. A dialog in the client would show none of this.
  The assistant reads the decision with `get_proposal_status`.
- **Sampling, roots and logging.** The 2026-07-28 revision marks them as old. The server does not
  need them.
- **Tasks.** No action runs for a long time.

## Security

- The server listens on `127.0.0.1` only. Another computer cannot reach it.
- Each request needs the secret token of the host: `Authorization: Bearer <token>`. A request
  without it gets the answer 401. The host makes the token and shows it to the user.
- A host can let its user switch the token off (`withoutToken`, in the desktop app the switch "Ask
  for the token"). Then a request without `Authorization` is served, when it does not come from a
  browser: a request with an `Origin` or a `Sec-Fetch-Site` header gets the answer 403, also from a
  page of this computer. A wrong token still gets 401. Each program that the user runs can then use
  the server, so the token is on by default.
- A request with an `Origin` that is not local gets the answer 403. So a web page in a browser
  cannot use the server, also when it knows the token.
- A request with a `Host` that is not local gets the answer 403 (this stops DNS rebinding).
- The server has its own port. It does not serve the page, and the page server does not answer MCP.
- No tool changes the model by itself. A change waits for the user in the workbench.

## For a host

```ts
import { startWorkbench } from '@dmn-workbench/host-core';
import { startMcpServer } from '@dmn-workbench/host-mcp';

const workbench = await startWorkbench({ root, uiDir, compilerPlaces, assistantKind: 'mcp' });
const mcp = await startMcpServer({ workbench, version, token });
// mcp.url is, for example, http://127.0.0.1:53124/mcp
```

`startMcpServer` takes these options:

| Option | What it is |
|---|---|
| `workbench` | The running workbench (its `actionList` and `onPageState`). |
| `version` | The version of the host. The client sees it. |
| `token` | The secret. It must have 16 characters or more. |
| `withoutToken` | A function. True: a request without a token is served, when it does not come from a browser. Asked for each request. |
| `port` | The port. Without it, a free port. |
| `instructions` | Other rules for the assistant. |
| `skills` | The skills, from `loadSkills`. Without it the server has no skills and no tool `read_skill`. |
| `extend` | A function that adds more to the server. |
| `onError` | Is called with an error of the transport. |

## The bridge

Some assistants start a command and speak MCP over its input and output (stdio). For them there is
the bridge: `serveBridge` in `packages/host-mcp/src/bridge.ts`. The desktop app builds it as a
program of its own (`packages/host-desktop/src/bridge.ts`).

- The bridge is an MCP server over stdio. It is made by the same function as the server of the app
  (`buildServer`), so it has the same tools, resources, prompts, rules and skills.
- Each action goes to the running app over HTTP. The bridge reads the address and the token from
  the connection file of the app (`connection.json`, see [desktop-app.md](desktop-app.md)), before
  each call. It uses an address only when it is `http://127.0.0.1`.
- When the app does not run, the bridge still starts and lists its tools. An action then answers
  "DMN Workbench does not run. Ask the user to start DMN Workbench". After a new start of the app,
  also on another port, the next action works again.
- The settings of the assistant have no address and no token. Only a program of the same user can
  read the connection file.
- The bridge sends no change notes for resources.

## Tests

`packages/host-mcp/test` asks the server with the client of the official library
(`@modelcontextprotocol/client`), over HTTP: once as a client of the newest revision and once as a
client of a 2025 revision. `with-workbench.test.ts` runs the server on a real workbench of the host
core. `skills.test.ts` reads the skills as a client with the Skills extension and as a client
with the tool only.
