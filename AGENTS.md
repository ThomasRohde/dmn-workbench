# AGENTS.md

Instructions for coding agents (Codex, Claude Code, Copilot and others) that work in this repository.
Read this file first. [CONTRIBUTING.md](CONTRIBUTING.md), [README.md](README.md) and
[docs/architecture.md](docs/architecture.md) have more detail. Where this file and those files are different,
tell the owner and follow this file.

DMN Workbench is a tool to build, test and manage DMN 1.6 decision models. It runs as a GitHub Copilot canvas
extension, a desktop app (Electron), a plugin for Codex / ChatGPT and an extension for the Claude desktop app. It
also compiles a model to a wizard (one HTML file) and to other targets (APM package, JavaScript, batch, Python,
Excel). The owner is Thomas Rohde (GitHub `ThomasRohde`). Version 1.x is stable: see
[docs/stability.md](docs/stability.md).

## Set up and check

Node.js 22.12 or newer and npm. CI uses Node.js 22. Use an LTS version (22 or 24): with Node.js 25, `npm ci` warns
that vitest does not support it. Run all commands in the repository root, but the commands of the web page (see
below).

```
npm ci
npm run build        # necessary before the type check and the tests: they use the built engine and bundles
npm run typecheck
npm test             # vitest in each package; one package: npm test -w @dmn-workbench/engine
```

The install and the build take seconds. The type check takes seconds, and the unit tests take about 2 minutes
(about 2,200 tests).

The build prints one known warning: `Import "readsDropped" will always be undefined` in
`packages/workbench/src/store.ts`. It is on purpose. Only the chat host build (`packages/host-chat/src/api.ts`)
gives that function. Do not change it.

Some unit tests need more than Node.js:

- Python 3.9 or newer (`python3`, `python` or `py`, or the path in `DMN_PYTHON`) for the Python and Excel targets.
  Without it, about 26 tests are skipped.
- A writable npm cache. Some tests run `npm pack` and `npm install --offline`. In a sandbox that cannot write to
  the normal cache, set `npm_config_cache` to a folder that it can write.

Before you push, run what the first CI job runs:

```
npm run check:versions
npm run check:format
npm run check:claude-plugin
npm run check:codex-marketplace
npm run build && npm run typecheck && npm test
git diff --exit-code -- plugin/extensions/dmn-workbench
```

Then check the rules of the owner on your branch (the workflow `rules.yml` runs the same check on the pull request):

```
node scripts/repo-rules/check.mjs range main HEAD
```

A rule that changes goes into `scripts/repo-rules/repo-rules.dmn`, with its source and a test case. A change of
`facts.mjs` or `check.mjs` also needs `node --test scripts/repo-rules/check.test.mjs` (`rules.yml` runs it).

Browser tests need a global Playwright (`npm i -g playwright@1.65.2`, then `playwright install chromium`).
On Windows they use Microsoft Edge when it is there.

- `npm run check` is the smoke test of the workbench. Run only some parts with `PARTS=core,wizard npm run check`
  (PowerShell: `$env:PARTS='core,wizard'; npm run check`).
  The parts: `core`, `wizard`, `copilot`, `imports`, `help`, `neutral`, `export`, `coverage`, `tiles`, `notes`,
  `types`, `warnings`, `preview`.
- `npm run test:browser -w @dmn-workbench/wizard` tests the built wizards.
- The desktop app tests (`npm run check:desktop`) need Electron and a screen. Let CI run them.
- If you cannot run a browser test, say so in the pull request. CI runs all of them.
- `node scripts/prove-examples.mjs` runs `dmn prove` with Lean on the examples and on
  `packages/wizard/test/prove/seeded.dmn` (the CI job "prove"). It needs Lean (elan, see `docs/prove.md`). Run it
  when you change `packages/wizard/src/prove.ts`, `cli-prove.ts` or the gap check (`packages/engine/src/analysis.ts`).

The web page (`site/`) is not a workspace. It needs its own install and Node.js 22.23.4 or newer (Astro needs it):

```
npm ci && npm run build   # in the root first: the page builds the wizards of the examples
cd site
npm ci
npm run build             # writes site/dist; npm run dev serves the page
npm test                  # links, old links and Copy buttons of site/dist in a browser (global Playwright)
```

The pages are in `site/src/pages/`. Add a new page to the list in `site/src/data/site.ts`: the top bar, the foot and
the sitemap use it. The command page (`site/src/pages/cli.astro`) shows the options and the output of `dmn`:
update it when the command changes.

The workflow `pages.yml` sets `RELEASE_TAG`, `CHATGPT_RELEASE_ASSET` and `CLAUDE_RELEASE_ASSET` from the newest
release. Without them, the page links to the releases page in place of the ChatGPT and Claude files, and says that
the Claude file is still to come. The screenshots and how
to make them again are in `site/README.md`.

## Layout

| Path | What it is |
|---|---|
| `packages/engine` | The DMN and FEEL engine. TypeScript, **no runtime dependencies**. The same code runs in the workbench and in each built wizard. |
| `packages/wizard` | Sidecar check, wizard runtime and renderer, and the compiler of all build targets (`src/targets.ts`, `src/decision/`). |
| `packages/wizard-cli` | The npm package `@trohde/dmn` (command `dmn`). The only package that is published to npm. |
| `packages/workbench` | The user interface (Preact), the sample models, the Help text (`src/help/sections.tsx`) and the browser smoke test. |
| `packages/host-core` | The local server behind the page: file rules, file watch, wizard build, agent actions. |
| `packages/host-canvas` | The Copilot canvas part. Bundled with host-core into `plugin/extensions/dmn-workbench/extension.mjs`. |
| `packages/host-mcp` | The MCP server and the MCP edition of the skills (`skills/`). |
| `packages/host-chat` | The ChatGPT / Codex plugin and the Claude desktop extension (`.mcpb`). Both are previews. |
| `packages/host-desktop` | The Electron desktop app for Windows and Linux. |
| `packages/preview` | The stand-in host page for the wizard preview. |
| `plugin/` | The Copilot plugin. `plugin/skills/` holds the product skills, for example DMN modelling, FEEL, tests and policy-to-DMN. They are text for the users' assistants, not instructions for you. |
| `examples/` | Four worked examples: three full models and the small model of the video course on the web page. They are also tests (`packages/workbench/test/examples.test.ts`). |
| `site/` | The public web page (Astro). Not a workspace: it has its own `package-lock.json`. |
| `docs/` | Reference documents. `docs/background/` holds old studies: do not use them as a reference. |
| `scripts/` | The checks of CI and small tools. `scripts/repo-rules/` holds the rules of the owner as a DMN model, and the check that runs them (see its README). |

## Built files that are in Git

Some built files are committed, because the apps install the plugins straight from GitHub. Never change them by
hand. Make them with the command in the table and commit them with the source.

| Files | Made by | Commit them |
|---|---|---|
| `plugin/extensions/dmn-workbench/` (`extension.mjs`, `extension.json`, `ui/`, `wizard/`) | `npm run build` | With each change of the source. CI fails when they are not the build of the source. |
| `codex-plugin/` and `.agents/plugins/marketplace.json` | `npm run build` when the version of DMN Workbench changes, or `npm run build -w @dmn-workbench/host-chat -- --codex-copy` | Only in a pull request that changes the version of DMN Workbench (not for a version of the npm package alone). They are the build of the last release. |
| `claude-plugin/skills/` | `node scripts/sync-claude-plugin.mjs` | When `plugin/skills/` or `packages/host-mcp/skills/` change. |

- The Copilot app refuses a file larger than 1 000 000 bytes. A test fails at 900 000 bytes
  (`packages/host-canvas/test/extension-files.test.ts`). `wizard/compile.mjs` and `ui/app.js` are already above
  800 000 bytes, so watch their size when you add code.
- A merge of `main` can give conflicts in the built files. Take the version of `main`, run `npm run build` (it
  removes old `ui/lib-*.js` files), then `git add -A plugin/extensions`. Do not merge built files line by line.
- The bundles are minified, with very long lines. Search with `git grep` or `rg`, and leave out `dist/`,
  `plugin/extensions/`, `codex-plugin/` and `node_modules/`.

## Versions and releases

There are two versions, each with its own tag and release. The table is in `CONTRIBUTING.md`, part Releases.

- DMN Workbench: all parts but the npm package have the same version. `scripts/check-versions.mjs` lists each
  file that holds it. Tag `v<version>`, change log `CHANGELOG.md`.
- The npm package `@trohde/dmn` (`packages/wizard-cli`, the command `dmn`) has its own version since 1.26.2: only
  in `packages/wizard-cli/package.json` (and its entry in `package-lock.json`). Tag `dmn-v<version>`, change log
  `packages/wizard-cli/CHANGELOG.md`. Its build writes that version into `WIZARD_VERSION` and `ENGINE_VERSION`
  of its files. The two versions do not follow each other.
- Use a patch version for fixes and a minor version for new features. Never make a major version: version 1.x
  keeps what `docs/stability.md` promises.
- To change the version of DMN Workbench:
  1. Change it in each source file of the list in `scripts/check-versions.mjs`. Do not change
     `codex-plugin/` or `extension.mjs`: the build writes them.
  2. In `package-lock.json`, change only the version of the root package and of each `packages/*` entry but
     `packages/wizard-cli`. Find them with `git grep -n '"version": "<old>"' package-lock.json`.
  3. Move the notes under `## [Unreleased]` in `CHANGELOG.md` to `## [<new>] - <yyyy-mm-dd>`.
  4. Run `npm run build`, then `npm run check:versions`. Commit all changed files, also `codex-plugin/` and
     `.agents/`.
- To release the npm package alone (a change of the command `dmn` or of its targets): in the same pull request,
  change the version in `packages/wizard-cli/package.json`, run `npm install --package-lock-only` (not
  `npm version`: it formats `package.json` again), and move the notes under `## [Unreleased]` in
  `packages/wizard-cli/CHANGELOG.md` to `## [<new>] - <yyyy-mm-dd>`. No release of DMN Workbench is necessary.
  A change that the workbench shows too comes out in the next release of DMN Workbench; change the version of
  the npm package as well when the command should have it at once.
- A fix and its version change can be in the same pull request.
- A release needs no command. When a pull request that changes a version is merged into `main`, the workflow
  `tag.yml` makes the tag and starts `release.yml`. For `v<version>`, that workflow makes the GitHub release
  (the extension zip, the ChatGPT zip, the Claude `.mcpb`, the Windows installer, the Linux packages, the latest
  release) and builds the web page again. For `dmn-v<version>`, it only tests the npm package, publishes it to
  npm (trusted publishing, no token) and makes a GitHub release with `trohde-dmn-<version>.tgz` that is not the
  latest release (the web page and the update of the desktop app use the latest release).
- Do not push tags and do not make releases by hand. `tag.yml` fails when the change log has no part for the
  version.

## Pull requests

- Make a branch from `main`. One pull request for each task: the owner prefers few pull requests.
- The title is one plain sentence that says what changed for the user. Start with the part when it helps
  (`Engine:`, `Wizard:`, `Workbench:`, `CI:`). Add the version when the pull request changes it, for example
  `Excel workbook: print to the page width (1.26.1)`. Pull requests are squash merged.
- In the same pull request:
  - add a line to `CHANGELOG.md` for each change that a user can notice; a change of the command `dmn` goes in
    `packages/wizard-cli/CHANGELOG.md` (in both, when the workbench shows it too);
  - update `TODO.md` (see below);
  - update the Help text (`packages/workbench/src/help/sections.tsx`) when the user interface changes;
  - update the documents in `docs/` when a format, a command or an interface changes;
  - add a test for each change of behaviour. For a fix, add a test that fails without the fix.
- CI (`.github/workflows/ci.yml`) must pass: build, checks and unit tests; three browser jobs; the desktop app on
  Windows and on Linux; the real Codex CLI and APM CLI; the Lean proofs of the examples (on Linux and on Windows). A full run takes about 8 minutes, sometimes up to 30
  minutes when the install of the browser is slow.
- A pull request with a merge conflict gets no CI run. Merge `main` into it first.
- Codex and Copilot review each push automatically. Fix each finding, or say in the pull request why it does not
  apply.
- Merge only when CI is green and the owner lets you merge.

## Code rules

The full list is in [CONTRIBUTING.md](CONTRIBUTING.md#code-rules). The most important:

- Build the DMN editor yourself. Do not use dmn-js, the KIE editors or other DMN editors.
- Add no runtime dependency to `packages/engine`.
- No business rules outside the model. The wizard and its sidecar hold only words and layout.
- Problems are data: the engine gives a problem with a code, a plain text and a place. `parseDmn` does not throw.
- The DMN reader keeps XML that it does not know, and the writer writes it back.
- The hosts read and write only `.dmn`, `.tests.yaml`, `.wizard.yaml` and `.service.yaml` files (also `.yml` for
  the last three) inside the workspace. They also write the files that a user or an assistant asks for: the
  exports (`.diagram.svg`, `.diagram.png`, `.docs.html`, `.docs.md`) and the built wizard (`.wizard.html`, and its
  two script files when the scripts are external). Keep the `insideRoot` checks of `packages/host-core/src/files.ts`. See
  [SECURITY.md](SECURITY.md).
- An assistant action that changes the model, the tests or the sidecar makes a proposal. The user accepts it.
- Keep the 1.x promises of `docs/stability.md`: the file formats, the assistant actions, the command `dmn`, the
  compiler interface (`COMPILER_API_VERSION`) and the built wizard.
- Line ends are LF (`.gitattributes`). Code must also work on Windows: the owner uses Windows, and CI has a
  Windows job. Write scripts in Node.js, not in a shell language.

## Writing

All text is plain, simple English in the style of ASD-STE100: code comments, messages to the user, the Help text,
documents, the change log, commit messages and pull requests.

- Short sentences. One idea in each sentence. Active voice. Common words.
- British spelling: behaviour, colour, licence, organisation.
- Write for a business user when the text is in the user interface.

## TODO.md

`TODO.md` is the list of open work, known limits and postponed work, in the order of priority. Start at the part
`## Now`. Add an item when you put something off. Remove an item when it is done. Change the date in the line
"Last update". The history of each version is in `CHANGELOG.md`, not in `TODO.md`.

## Do not

- Do not run `npx prettier --write` or another formatter on the repository. It rewrites whole files. The only
  format check is `npm run check:format` (the rules of `.editorconfig`).
- Do not change built files by hand (see above).
- Do not add font files or brand assets of Danske Bank, and do not add the Claude mark. See
  `docs/brand-marks.md` for the marks that are allowed.
- Do not change the fixed tool versions in the workflows (Playwright, Codex CLI, APM CLI) without a reason: they
  keep the runs repeatable.
- Do not skip, remove or weaken a test to make CI pass.
- Do not commit local files: `.claude/settings.local.json`, `probe-output/`, `scratchpad/`, `course/`,
  `debug.log`, or anything with a secret.

## Review guidelines

For automated reviews of pull requests. Flag these:

- A source change without the new build in `plugin/extensions/dmn-workbench/`.
- A version of DMN Workbench that is not the same in all files of `scripts/check-versions.mjs`.
- A version change with no part in its change log: `CHANGELOG.md` for DMN Workbench,
  `packages/wizard-cli/CHANGELOG.md` for the npm package `@trohde/dmn`.
- A runtime dependency in `packages/engine`.
- A host endpoint or file action without the `insideRoot` check.
- An assistant action that changes a file directly, without a proposal.
- A change that breaks a promise of `docs/stability.md`.
- A change of behaviour without a test.

Do not flag these:

- The content of built files (`plugin/extensions/`, `codex-plugin/`, `claude-plugin/skills/`).
- `codex-plugin/` that is older than the source in a pull request that does not change the version of DMN
  Workbench. That is by design.
- A version of `@trohde/dmn` (`packages/wizard-cli`) that is different from the version of DMN Workbench. The two
  versions do not follow each other.
- Short, plain sentences, British spelling or repeated words in the text. That is the house style.
