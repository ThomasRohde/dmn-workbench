# DMN Workbench plugin for Codex and ChatGPT desktop

The files in this folder are built. Do not change them by hand. They are the build of the last release:
`npm run build` makes them again from `packages/host-chat` when the version changes. To make them again
on purpose, run `npm run build -w @dmn-workbench/host-chat -- --codex-copy`.

Codex finds this folder through the catalog `.agents/plugins/marketplace.json` of the repository.
For the install, see [packages/host-chat/README.md](../packages/host-chat/README.md).
