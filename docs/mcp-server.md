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
| Tool annotations | Each tool says if it reads only. 17 tools read only. `open_file` and `select` change what the workbench shows. `propose_change` and `propose_test_cases` make a proposal. `build_wizard` replaces the built wizard file. No tool reaches outside the computer. | A client can run the tools that read without a question to the user. |
| Structured results | The answer of an action is given as JSON text and as a structured value. | A client can read fields without parsing text. Older clients read the text. |
| Error results | An action that fails gives a tool result with `isError`, with the words of the action. | The assistant reads the reason and can correct its call. |
| Resources | Three: `dmn-workbench://open/model.dmn`, `dmn-workbench://open/tests.yaml` and `dmn-workbench://open/wizard.yaml`. They are the files of the open model as they are in the workbench now, with changes that are not saved. | A user can attach the model to a chat without a tool call. |
| Change notes | A client can listen (`subscriptions/listen`) for changes of a resource. The server sends a note when the page reports a change. Notes of a burst go out as one. | The client knows when its copy of the model is old. |
| Prompts | Six ready-made requests: `explain_decision`, `find_gaps`, `why_failed`, `add_limit_tests`, `build_model` and `write_wizard`. | The page has no request buttons with this host. The client offers the requests in their place. |
| Instructions | The rules for an assistant go with the description of the server: read first, a change is always a proposal, do not edit the files on disk. | The assistant knows the rules before its first call. |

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
| `port` | The port. Without it, a free port. |
| `instructions` | Other rules for the assistant. |
| `extend` | A function that adds more to the server, for example skills. |
| `onError` | Is called with an error of the transport. |

## Tests

`packages/host-mcp/test` asks the server with the client of the official library
(`@modelcontextprotocol/client`), over HTTP: once as a client of the newest revision and once as a
client of a 2025 revision. `with-workbench.test.ts` runs the server on a real workbench of the host
core.
