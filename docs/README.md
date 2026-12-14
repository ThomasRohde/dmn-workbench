# Documents

This folder has two groups of documents.

## Reference

These documents describe the code as it is. They are written from the source.

| Document | What it tells you |
|---|---|
| [stability.md](stability.md) | What a version 1.x promises: the files, the marks for sources and assumptions, the actions for an assistant, the built wizard and the hosts. And what it does not promise. |
| [architecture.md](architecture.md) | The three packages and the extension, how they fit, and how data moves between them. |
| [engine-api.md](engine-api.md) | The public functions and types of the decision engine, with examples. |
| [wizard-sidecar.md](wizard-sidecar.md) | The format of the wizard sidecar file, `<model>.wizard.yaml`, and the Submit message of a built wizard. The JSON Schemas of the sidecar (for completion in an editor) and of the Submit message are in [schemas/](schemas/). |
| [wizard-compiler.md](wizard-compiler.md) | The wizard compiler without the workbench: the command `dmn`, the function `compileWizard`, and the npm package. A public interface with a version. |
| [apm-package.md](apm-package.md) | A DMN model as an APM package (Agent Package Manager): a skill whose script makes the decisions of the model for an agent, the record of a decision, the install with APM, and `dmn test` for a pipeline. |
| [js-package.md](js-package.md) | A DMN model as a JavaScript package (`--target js`): an npm package that makes the decisions of the model in a browser or in Node, with TypeScript types from the types of the model, and examples. |
| [batch.md](batch.md) | A DMN model as a batch runner (`--target batch`): a script that decides each case of a CSV or JSON Lines file, and compares two versions of a model on the same cases. |
| [python-excel.md](python-excel.md) | A DMN model as a Python module (`--target python`) and as an Excel workbook with Python in Excel (`--target excel`): checked against the engine at each build. |
| [wizard-embedding.md](wizard-embedding.md) | How to put a built wizard into a page of another system (SharePoint, Teams): the sandbox flags, what is off in a sandboxed frame, Submit, a build without inline scripts, builds that give the same bytes, and sidecar values at build time. |
| [targets.md](targets.md) | The build targets (`dmn targets`): the decision service as the unit of export, the service file `<name>.service.yaml`, the identity block, one test runner, the runtime `@trohde/dmn/runtime`, and how to add a target. |
| [prove.md](prove.md) | `dmn prove`: proofs with Lean 4 that each decision table does what its hit policy asks, for all inputs. What it proves, how, the result, and what a proof does not show. |
| [tests-file.md](tests-file.md) | The format of the tests file, `<model>.tests.yaml`, and how results are compared. |
| [copilot-actions.md](copilot-actions.md) | What Copilot can do in the workbench: agent actions, change operations, proposals and ready-made requests. |
| [desktop-app.md](desktop-app.md) | The desktop app for Windows and Linux: what the user sees, new versions, how it is built, its files and its security. |
| [code-signing-policy.md](code-signing-policy.md) | The code signing policy: where the release files come from, who can change them, what is signed, and what the app sends. |
| [claude-desktop.md](claude-desktop.md) | The extension for the Claude desktop app (preview): install, use, what it does on your computer, its limits. |
| [mcp-server.md](mcp-server.md) | The MCP server for a host without Copilot (the desktop app): the protocol version, what it uses from MCP and why, and its security. |
| [brand-marks.md](brand-marks.md) | The marks of the assistants (Copilot, ChatGPT, Claude) next to their names: the source of each mark, the terms of its owner, and how the workbench obeys them. |
| [multi-host-blueprint.md](multi-host-blueprint.md) | A blueprint for other projects: how to build one app for the Copilot app, Codex and ChatGPT, the Claude desktop app and an Electron app, with one shared core. The MCP design, the package of each host, the tests, the release and the known host limits. |

Each package also has its own README:

- [packages/engine/README.md](../packages/engine/README.md)
- [packages/wizard/README.md](../packages/wizard/README.md)

## Background

These documents are studies and source material. They do not describe the code. Do not use them as a reference.

| Document | What it is |
|---|---|
| [background/copilot-model-functions-study.md](background/copilot-model-functions-study.md) | A study and a design: Copilot as the function behind a BKM. The work is postponed. Nothing of it is built. |
| [background/model-probe-extension.mjs.txt](background/model-probe-extension.mjs.txt) | A test extension that belongs to the study. It is not installed. The `.txt` ending prevents a load by accident. |
| [background/wizard-sidecar-spec-external.md](background/wizard-sidecar-spec-external.md) | An external specification of a wizard sidecar. It was the starting point for guided mode. It is not the format that the code reads: see [wizard-sidecar.md](wizard-sidecar.md). |
