# Repository rules

The standing decisions of the owner about this repository, as a DMN model that a hook runs. Each rule names who
decided it, when, and in which words. A push or a pull request that breaks a rule gets a finding with that source.

| File | What it is |
|---|---|
| `repo-rules.dmn` | The model: 35 rules in 6 decision tables (hit policy Collect), each with its source and the time it came into force. Open it in DMN Workbench. |
| `repo-rules.tests.yaml` | 45 test cases. 13 are real commits of main (PR 233, the releases 1.6.0, 1.12.0 and 1.27.1, and others). The others are made from the state of main at 1.28.0. |
| `repo-rules.service.yaml` | The decision service `Repository check` and the names of the built package. |
| `facts.mjs` | Reads Git: the changed files and their modes, the versions, the change logs, the built files, the packages, the added lines. It makes no decision. |
| `check.mjs` | Builds the model with `dmn build --target js`, gives it the facts, prints the findings. |
| `package-key.mjs` | The key of the built package in `node_modules/.cache/repo-rules/`. It changes with the model, its tests and each file of the built command `dmn`. |
| `check.test.mjs` | Tests of `facts.mjs` and `check.mjs` on a temporary Git repository: the facts, each mode, the exit codes and a real `git push` through the hook. Run `node --test scripts/repo-rules/check.test.mjs`. |

## Use it

Build the repository first (`npm ci`, `npm run build`): the check uses the command `dmn` of this repository.

```
node scripts/repo-rules/check.mjs install              # a pre-push hook in .git/hooks
node scripts/repo-rules/check.mjs range main HEAD      # the changes of a branch
node scripts/repo-rules/check.mjs range 46a04e0^ 46a04e0 --time 2026-12-12T08:13:00Z   # a past merge (PR 233)
```

The workflow `.github/workflows/rules.yml` runs the check on each pull request and each push to main. On a pull
request it also knows the title, the other open pull requests and the state of CI on main.

Before a push, the hook compares each branch with `main` of the remote, as its pull request will. So a later push
of a branch is checked as the whole branch. Run `git fetch` now and then: an old `origin/main` gives more findings.

The verdict is `Go` (no finding), `Check` (warnings only) or `Stop` (a finding blocks). `Stop` gives exit code 1: the
push or the check stops. A block needs the word of the owner. With his word, `git push --no-verify` skips the hook.

## The rules

| Rule | Level | In force since (UTC) | Source |
|---|---|---|---|
| `no-major-version` | block | 5 Dec, after 1.0.0 | Thomas, 5 December 2026: never a major version (1.x keeps `docs/stability.md`). |
| `version-goes-up` | block | 5 Dec | AGENTS.md, Versions and releases. |
| `change-log-part` | block | 6 Dec 16:12 (dmn: 12 Dec 06:38) | AGENTS.md: `tag.yml` stops without the part. Thomas, 12 December 2026: "yes. this would make it quicker to iterate on dmn" (own change log of `@trohde/dmn`). |
| `patch-for-fixes`, `minor-for-features` | warn | 5 Dec | Thomas, 5 December 2026: a patch version for fixes, a minor version for a feature. |
| `no-open-pull-requests` | warn | 5 Dec | Thomas, 5 December 2026: release only when no pull request is open. A warning until Thomas decides the words of the rule (TODO.md). |
| `main-is-green` | block | 5 Dec | Thomas, 5 December 2026: release only when main is green. |
| `version-in-title` | warn | 12 Dec 06:28 | AGENTS.md, Pull requests. |
| `search-console-file` | block | 6 Dec 04:41 | Thomas, 6 December 2026: never remove the Google Search Console file (PR 119). |
| `no-font-files` | block | 1 Dec | Thomas, 1 December 2026: no font files in the repository (TODO.md). |
| `no-local-files` | block | 12 Dec 06:28 | AGENTS.md, Do not. |
| `mit-licence` | block | 2 Dec | Thomas, 2 December 2026: the licence is MIT. |
| `executable-mode` | block | 12 Dec 06:28 | Lesson: PR 233 took away the mode of `build-wizard.mjs`, PR 237 put it back. |
| `no-claude-mark` | block | 8 Dec 08:20 | AGENTS.md and `docs/brand-marks.md`. |
| `engine-no-dependencies` | block | 1 Dec | CONTRIBUTING.md, Code rules. |
| `no-dmn-editors` | block | 1 Dec | Thomas, 1 December 2026: build the workbench from the ground up, with no existing DMN editor. |
| `build-with-source` | warn | 3 Dec 06:13 | CONTRIBUTING.md, The built extension bundle. CI compares the build; the hook can only guess. |
| `codex-copy-with-version` | block | 8 Dec 07:42 | AGENTS.md, Built files that are in Git (PR 180). |
| `claude-skills-in-step` | warn | 7 Dec 03:49 | AGENTS.md, Built files that are in Git. |
| `copilot-file-size` | block over 1,000,000 bytes, warn over 900,000 | 3 Dec 05:31 | Lesson: the Copilot app refuses a larger file. |
| `change-log-line` | warn | 2 Dec 15:21 | AGENTS.md, Pull requests. |
| `danske-only-fonts` | warn | 2 Dec 20:27 | Thomas, 2 December 2026: "no Danske Bank assets are present except references to fonts". |
| `british-spelling` | warn | 12 Dec 06:28 | AGENTS.md, Writing. |
| `fixed-tool-versions` | warn | 12 Dec 06:28 | AGENTS.md, Do not. |
| `node-lts` | warn | 12 Dec 06:28 | AGENTS.md, Set up and check. |
| `no-tag-push` | block | 6 Dec 16:12 | Thomas, 6 December 2026, 16:12 UTC: "i want you to do as much as possible" (no tag commands; `tag.yml`, PR 131). |
| `no-push-to-main` | block | 2 Dec | Thomas, 2 December 2026: a pull request for each task; CONTRIBUTING.md, Workflow. |

"In the chat" means a decision that Thomas gave to his agents. Where the words are not quoted, the source is the
note that the agent kept of it, with its date.

## What the hook cannot check

These decisions need a person or a review. They are not in the model:

- Few pull requests, one for each task. The hook sees one change, not the plan of the work.
- Merge only when CI is green and the owner lets you merge.
- No business rules outside the model; an assistant action makes a proposal. This needs a review of the code.
- Plain, simple English (STE). The hook checks only a list of American spellings.
- No Danske Bank names or logos in a screenshot. The hook cannot read a picture.
- Keep the promises of `docs/stability.md`. A new promise is a normal change; a weaker promise needs a review.
- Update `TODO.md`. Only the author knows what was put off.
- A change of the command `dmn` alone changes only the version of `@trohde/dmn`. The code of the command is in
  `packages/wizard`, which the workbench uses too, so the files do not tell which product a change reaches.

## Change a rule

1. Open `repo-rules.dmn` in DMN Workbench. Change the row of the rule, or add a row. Give the source and the time.
2. Add a test case to `repo-rules.tests.yaml`, and run `node packages/wizard-cli/dist/cli.mjs test scripts/repo-rules/repo-rules.dmn`.
3. Commit the model and the tests together. The check builds the model again, and the build runs the test cases:
   a model that fails its tests does not run.
4. When you change `facts.mjs` or `check.mjs`, run `node --test scripts/repo-rules/check.test.mjs` too. The option
   `--repo <folder>` runs the check on another Git work tree; the tests use it.

## Limits

- The check sends at most 4,000 added lines to the model, and no line longer than 300 characters. It does not read
  built files and lock files.
- Before a push, the hook does not know the open pull requests, the title or CI on main. Those rules run in CI.
- On a pull request, the release rules see the state when the check runs, not when the pull request is merged.
