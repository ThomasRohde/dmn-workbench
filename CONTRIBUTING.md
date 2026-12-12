# Contributing

This document says how to work on DMN Workbench. A coding agent reads [AGENTS.md](AGENTS.md) first: it has the
short form of these rules and the traps of this repository.

## Set up

You need Git, Node.js 22.12 or newer, and npm. CI uses Node.js 22.

```
git clone https://github.com/ThomasRohde/dmn-workbench.git
cd dmn-workbench
npm ci
npm run build
npm test
```

To see the workbench in a browser:

```
npm run dev -w @dmn-workbench/workbench
```

Then open http://127.0.0.1:5173/ . The [README](README.md) says more.

## Workflow

1. Make a branch from `main`.
2. Make one pull request for each task. A correction and its version change can be in the same pull request.
3. Run the build, the type check and the tests before you push.
4. Commit the built extension bundle together with the source (see below).
5. Open a pull request to `main`.
6. Automated reviewers (Codex and Copilot, set up on GitHub for this repository) comment on each
   push. Correct each finding, or say in the pull request why it does not apply.
7. CI must pass before the merge.
8. Update `TODO.md` in the same pull request.

### The built extension bundle

The folder `plugin/extensions/dmn-workbench` contains built files: `extension.mjs`, `extension.json`, `ui/` and `wizard/` (the wizard compiler: `compile.mjs`, `cli.mjs`, `assets.json` and `decide.mjs`). They are
in the repository, so that the extension works without a build. They must be the build of the
source in the same commit.

After each change of the source:

```
npm run build
git add plugin/extensions/dmn-workbench
```

CI builds the project again and runs `git diff --exit-code -- plugin/extensions/dmn-workbench`.
The check fails when the committed bundle is different from the build.

Do not change the files in `ui/` and `wizard/`, or `extension.mjs` in the same folder, by hand.
The source of `extension.mjs` is in `packages/host-canvas` (the Copilot part) and
`packages/host-core` (the server, the file rules and the agent actions).

### The built Codex plugin

The folder `codex-plugin` and the file `.agents/plugins/marketplace.json` are built too. Codex installs
the plugin from them when a user adds the repository as a marketplace (`codex plugin marketplace add
ThomasRohde/dmn-workbench`). `packages/host-chat/build.mjs` makes them with the same files as the ZIP of
the release.

They are the build of the last release, not of each change. `npm run build` writes them again only when
the version changes. So the version pull request holds the new build: commit `codex-plugin` and `.agents`
with it. Codex keeps an installed plugin by its version number, and the desktop app keeps the page of a
version. A new build with an old number can give a user a new server with an old page.

To write them again on purpose:

```
npm run build -w @dmn-workbench/host-chat -- --codex-copy
```

Run it with `npm run -w` as shown. CI and the release workflow do the same, and the built wizard compiler
has paths that depend on the folder where the build runs.

CI runs `npm run check:codex-marketplace`. It fails when the catalog points to a folder that is not there,
or to a plugin that misses a manifest, the server, the page, the wizard compiler, the preview page or a
skill guide. CI also installs the plugin with the real Codex CLI (`npm run test:codex -w
@dmn-workbench/host-chat`), from the checkout and from the folder of the ZIP. When the pull request changes
the version, CI builds the Codex plugin again and fails if the committed files are different.

### TODO.md

`TODO.md` is the list of open work, known limits and postponed work. Keep it up to date:

- Add an item when you put something off.
- Remove an item when it is done.
- Change the date in the line "Last update".

### Commit messages

Write one plain sentence that says what changed for the user. Start with the part when it helps,
for example `Engine:`, `Wizard:`, `Workbench:` or `CI:`. `git log --oneline` shows examples.

### Releases

There are two versions, each with its own release. A release needs no command by hand: merge a pull
request that changes the version. The workflow "Tag a new version" (`.github/workflows/tag.yml`) makes
the tag and starts the workflow Release (`.github/workflows/release.yml`).

| | DMN Workbench | The npm package `@trohde/dmn` (the command `dmn`) |
|---|---|---|
| Version | `package.json` and every part that `npm run check:versions` checks | `packages/wizard-cli/package.json` only (since 1.26.2), then `npm install --package-lock-only` for its line in `package-lock.json` |
| Change log | `CHANGELOG.md` | `packages/wizard-cli/CHANGELOG.md` |
| Tag | `v1.27.0` | `dmn-v1.26.2` |
| What the release does | Builds and tests everything, then publishes the extension, the desktop app, the ChatGPT and Claude previews, and the web page. It is the latest release on GitHub. | Tests the package only, then publishes it on npm and makes a release on GitHub with `trohde-dmn-<version>.tgz`. It is not the latest release. It takes about a minute. |

- A change of the command `dmn` or of its targets only: change the version of the npm package and its
  change log in the same pull request. No release of DMN Workbench is necessary.
- A change that the workbench shows too (the engine, the wizard): the next release of DMN Workbench
  takes it. When the command should have it at once, change the version of the npm package too.
- The version of the npm package does not follow the version of DMN Workbench. Its build writes its own
  version into `WIZARD_VERSION` and `ENGINE_VERSION` of its files (`packages/wizard-cli/build.mjs`), so
  `dmn --version` and the files that `dmn` writes name the version of the package.
- The trusted publisher of the package on npmjs.com names the file `release.yml`. So the release of the
  npm package is a job of that file, not a workflow of its own.

## Tests

Build before you test. Some tests use the built files.

| Kind of test | Command |
|---|---|
| All unit tests | `npm test` |
| Unit tests of one package | `npm test -w @dmn-workbench/engine` (or `wizard`, `workbench`) |
| Type check of all packages | `npm run typecheck` |
| Type check of one package | `npm run typecheck -w @dmn-workbench/engine` (or `wizard`, `workbench`) |
| Browser smoke tests of the workbench | `npm run check` |
| Browser tests of the wizard | `npm run test:browser -w @dmn-workbench/wizard` |
| DMN TCK | Clone https://github.com/dmn-tck/tck into `packages/engine/tck`, then run `npm test` |

Notes:

- The unit tests use vitest. The test files are in the `test` folder of each package.
- The browser tests use Playwright with Microsoft Edge, or with Chromium when Edge is not there.
  Playwright is not a dependency of the project. Install it outside the project, for example with
  `npm i -g playwright`.
- CI runs the browser smoke tests of the workbench (`npm run check`), the browser tests of the
  wizard and of the chat apps on every pull request, in three jobs at the same time.
- The browser smoke test of the workbench has parts: `core`, `wizard`, `copilot`, `imports`, `help`,
  `neutral`, `export`, `coverage`, `tiles`, `notes`, `types`, `warnings` and `preview`. To run some
  parts, set the environment variable `PARTS` to a list, for example `PARTS=core,wizard` (or `ONLY`
  to one part). Each part prints the seconds it took. Set `PORT` to use another port. Set `SHOTS` to
  a folder to get screenshots.
- The TCK test is skipped when `packages/engine/tck` does not exist. Git ignores this folder.
- Add a test with each change of behaviour. For a correction, add a test that fails without the
  correction.

## Code rules

The code base follows these rules.

- **The engine has no dependencies.** `packages/engine` is TypeScript with development
  dependencies only. Do not add a runtime dependency to the engine. The same engine code runs in
  the workbench and inside a built wizard file.
- **No business rules outside the model.** The wizard package and the sidecar contain wording and
  layout only. The DMN model makes the decisions.
- **Plain, simple English.** Write the comments, the messages to the user, the Help text and the
  documents in short sentences with common words. One idea for each sentence. Use the active voice.
- **Problems are data.** The engine gives a problem with a code, a plain text and the place in the
  model. `parseDmn` does not throw for a file with errors.
- **Keep what you do not know.** The DMN reader keeps XML that it does not know, and the writer
  writes it back.
- **Line ends are LF.** `.gitattributes` makes Git store and check out all text files with LF line
  ends. Do not change this.
- **Files stay inside the workspace.** The extension reads and writes only `.dmn`, `.tests.yaml`,
  `.wizard.yaml` and `.service.yaml` files (also `.yml` for the last three) inside the workspace. Keep the checks of `packages/host-core` (`insideRoot` in `src/files.ts`) when you add an
  endpoint. [SECURITY.md](SECURITY.md) describes the safety model.
- **Copilot proposes, the user accepts.** A new Copilot action that changes the model, the tests or
  the sidecar must make a proposal. It must not change them directly.
- **Update the Help text.** When a feature changes what the user sees, change
  `packages/workbench/src/help/sections.tsx` too.

## Security problems

Do not open a public issue for a security problem. [SECURITY.md](SECURITY.md) says how to report
it.

## Licence

The project has the MIT licence. See [LICENSE](LICENSE). Your contribution gets the same licence.
