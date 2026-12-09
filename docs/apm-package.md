# A DMN model as an APM package

`dmn-wizard build <model.dmn> --target apm` makes an [APM](https://github.com/microsoft/apm) package (Agent
Package Manager) from a DMN model. The package has one skill. The skill has a script that makes the decisions of
the model with the engine of DMN Workbench. An agent (GitHub Copilot, Claude Code, Codex, Cursor and others) that
uses the skill does not decide by its own reading of the rules: it runs the script, and the script gives the
result, the rule that gave it and the inputs that are still missing.

- **The same inputs give the same result.** The engine has no randomness. A model that reads the time gets the
  time that the caller gives (`--now`).
- **Easy to install.** One `apm install` puts the skill where each agent looks for it. The script needs Node.js
  18 or newer, and nothing more: no npm packages, no network, no server.
- **The model is what was built.** The script refuses a model file that was changed after the build. `apm audit
  --ci` finds a changed file too.

Since DMN Workbench 1.17. This document is the reference. [stability.md](stability.md) says what is promised.

## Build the package

```
npx dmn-wizard build psd2-sca-exemptions.dmn --target apm
```

The command checks the model, runs its test cases (`<name>.tests.yaml` next to the model) and writes the folder
`psd2-sca-exemptions-apm` next to the model. When a test case fails, it writes nothing: a package must not make
decisions that its tests say are wrong.

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <folder>` | The package folder. It can be the folder of the model. | `<name>-apm` next to the model |
| `--name <name>` | The name of the package and of the skill: small letters, digits and hyphens, at most 64. | From the file name |
| `--package-version <version>` | The version in `apm.yml`, for example `1.2.0`. | The version in the `apm.yml` that is there, else `1.0.0` |
| `--description <text>` | The description in `apm.yml`. | The first sentence of the description of the model |
| `--decision <name>` | A decision or a decision service that the skill offers. Give it again for more. | The decision services of the model; a model without one offers its top decisions (the decisions that no other decision needs) |
| `--tests <file>` | The test cases. All must pass. | `<name>.tests.yaml` next to the model, when it exists |
| `--no-tests` | No test cases in the package. | |
| `--now <time>` | Since 1.17.1. The time for `now()` and `today()` in the test cases, as ISO text. The package keeps it, so `decide.mjs check` runs the cases with the same time. Decisions do not use it. | `now` of the test file ([tests-file.md](tests-file.md)), else the time of the build (not kept: see below) |
| `--json` | Print the result as JSON: `ok`, `target`, `problems`, `outDir`, `name`, `packageVersion`, `decisions`, `files`, `tests`. | |

The input can also be a sidecar (`<name>.wizard.yaml`): the package then uses the model that the sidecar names.
The package has no wizard. The models that the model imports go into the package too.

The function is `buildDecisionPackage` of the npm package `dmn-wizard`, with the same choices
([wizard-compiler.md](wizard-compiler.md)).

## What is in the package

```
apm.yml                                        name, version, description
README.md                                      for people
.apm/instructions/<skill>.instructions.md      "for these decisions, use the skill <skill>"
.apm/skills/<skill>/SKILL.md                   how the agent uses the script
.apm/skills/<skill>/scripts/decide.mjs         the script: the engine and the command line, one file
.apm/skills/<skill>/assets/manifest.json       the names, the versions and the SHA-256 of each model file
.apm/skills/<skill>/assets/<model>.dmn         the model
.apm/skills/<skill>/assets/imports/*.dmn       the models that it imports
.apm/skills/<skill>/assets/tests.json          the test cases, for `decide.mjs check`
.apm/skills/<skill>/references/decisions.md    the inputs and the results of each decision, in words
```

The build owns the skill folder and the instructions file: it removes them and writes them again. It keeps
`apm.yml` (it changes only the name, the version or the description, when you give them) and a `README.md` that it
did not write. Since 1.17.5 a build with another `--name` removes the skill of the same model under its old name
(with a warning), so that the package does not have two skills for the same decisions; a skill of another model
in the same package stays. The `README.md` that the build writes has the command that builds the folder again,
with `--out .` and the options that made it (`--name`, `--decision`, `--tests`, `--no-tests`, `--now`). The same model and the same options give the same bytes, so the hashes in `apm.lock.yaml` change only when
the model changes.

Put the folder in a Git repository (one package for each repository, or one folder for each package). Give a new
version for each change of the model, and make a Git tag: APM installs a version by its tag.

## Install the package

In the project of the agent:

```
apm install <owner>/<repository>[/<path to the package folder>]
apm compile
```

`apm install` copies the skill to `.agents/skills/<skill>/` (GitHub Copilot, Codex, Cursor) and to
`.claude/skills/<skill>/` (Claude Code), as the `targets` of the project say. `apm compile` puts the instruction
into `AGENTS.md` and `CLAUDE.md`, so that the agent knows that these decisions belong to the skill. The lock file
`apm.lock.yaml` has the SHA-256 of each installed file. `apm audit --ci` ends with code 1 when an installed file
was changed.

The CI of DMN Workbench installs the packages of the examples with APM CLI 0.40.0 for the targets copilot,
claude and codex, and runs the installed scripts (`npm run test:apm -w @dmn-workbench/wizard`).

## The script

The agent runs the script from the skill folder. The output is JSON on standard output.

```
node scripts/decide.mjs describe                    the decisions of the skill and their inputs
node scripts/decide.mjs describe "<decision>"       the inputs as JSON Schema, the results, an example
node scripts/decide.mjs decide <inputs> [options]   make the decision
node scripts/decide.mjs check [--now <time>]        run the test cases of the package
node scripts/decide.mjs --version
```

`<inputs>` is a `.json` file, JSON text that starts with `{` (one case) or `[` (a list of cases), or `-` (standard
input). A file can be UTF-8 or UTF-16 with a byte order mark (Windows PowerShell 5.1 writes UTF-16 with `>` and
`Out-File`). A case is an object with a value for each input, by the name of the input, at the top level.

Give each field of a structure too. `null` is a value: it says that there is no value, for example for an input or
a field that does not apply to the case. A value that is not there is missing. Do not give `null` for a value that
is not known yet: the script decides with it. Leave such a value out, and the script answers `needs-input` (since
1.17.5 `SKILL.md` says this to the agent). Since 1.17.3 this is also true for a
field: a case with `"Request": {"action": "Payment"}` and no `amount` gets `needs-input` with `Request.amount`.
Before, the engine read such a field as null and could give another result with no word.

`describe "<decision>"` gives `inputs` (each input with its JSON Schema), `inputSchema` (all inputs as one JSON
Schema), `results`, and `example`: a test case that has a value for each input, as `name` and `inputs`. Since
1.17.4 it is the first such case that expects a result of this decision, and else the first such case of the
file. Give `example.inputs` to `decide`, not `example` itself. A package with no test cases has no example.

A decision service with input decisions takes the value of each input decision as an input. Since 1.17.5 such an
input has `fromDecision` (`name`, and the `inputs` of that decision): make that decision first with
`decide --decision "<name>"`, or give the value that the user gives. Its `example` takes the inputs of a test
case and makes the values of the input decisions from them (`note` says so). When a case gives the inputs of an
input decision to the service, `problems` says to make that decision first.

One file of inputs can serve all the decisions of a skill: a decision does not use an input that it does not need,
and `problems` says so ("… is an input of the model, but … does not use it").

| Option of `decide` | What it does |
|---|---|
| `--decision "<name>"` | The decision to make. Necessary when the skill offers more than one. Another decision of the model can be made by its name too. |
| `--explain <level>` | `brief` (default): for each result, the rule that gave it and the notes of that rule. `full`: also every decision that was evaluated and every function call. `none`: only the result. |
| `--allow-missing` | Decide also when inputs or fields are missing. They are read as null, and `problems` names them. |
| `--now <time>` | The time for `now()` and `today()` in the model, as ISO text, for example `2026-12-09T10:00:00Z`. A text that is not a time is a wrong command line (exit code 2, since 1.17.3). |
| `--record <file>` | Add one line for each case to this JSON Lines file. |

`check` runs the test cases with the time that the build used for them (the `now` of the test file or of
`--now`), so it gives the result of the build gate again. `check --now <time>` runs them with another time.
Without such a time, the build and `check` use the time of the run. The package does not keep the time of the
build: then the same model would give other bytes (and other hashes in `apm.lock.yaml`) at each build. When the
model uses `now()` or `today()` and the test file has no `now`, the build gives a warning.

### The output of `decide`

```json
{
  "decision": "SCA check",
  "status": "decided",
  "result": {
    "Strong customer authentication": "Not required",
    "Exemptions that apply": ["Art. 10"],
    "Access through an account information service provider": "Does not apply"
  },
  "why": [
    "Strong customer authentication is \"Not required\". Rule 5 matched. … Notes: Chapter III: one exemption or more applies, so the provider is allowed not to apply SCA",
    "Exemptions that apply is [\"Art. 10\"]. Rule 1 matched. Direct account access exemption true is true. Notes: Art. 10(1), (2): direct access to payment account information",
    "…"
  ]
}
```

| Field | What it is |
|---|---|
| `decision` | The name of the decision or decision service. |
| `status` | `decided`; `needs-input` (some inputs have no value: see `needs`); or `error` (see `problems`). With `error`, do not use `result`: the script read the wrong value as null, so the result can be wrong (for example "None from Article 19" for an amount given as `"EUR 10 000"`). |
| `result` | The value of each result decision, by name. A decision service has one result for each output decision. |
| `why` | The reason in short lines: the rule of each result and the notes (annotations) of that rule. A result that is not a decision table gets its FEEL text and the reasons of the decisions that it reads, and so on down to the decision tables (since 1.17.3), at most 16 lines. |
| `trace` | With `--explain full`: `decisions` (each one with `value`, `logic`, `why`, `rules`, `notes`) and `calls` (each call of a business knowledge model or decision service). |
| `needs` | With `needs-input`: the inputs with no value, each with `name`, `type`, `description` and `schema`. Since 1.17.3 also the fields of a structure that the case leaves out, by their path (`Request.amount`, a list item as `Data stores[2].name`), with `name`, `description` and `schema`. |
| `problems` | Errors, and warnings such as an input value that the decision does not use. Since 1.17.4 `needs-input` also names the given values that are wrong (a wrong type, a value that is not allowed, a field that the type does not have), so that one answer of the user can correct all. |

A list of cases gives a list of outputs, in the same order.

The exit code:

| Code | Meaning |
|---|---|
| `0` | Decided (all cases). For `check`: all test cases pass. |
| `1` | An error in a case or in the model, or a test case fails. |
| `2` | The command line or the input text is wrong: also an option given two times, a folder in place of a file, and JSON that is not an object or a list (since 1.17.5). |
| `3` | A file of the package was changed after the build. The script decides nothing. |
| `4` | Inputs are missing (and no case has an error). |

### The record

With `--record decisions.jsonl`, the script adds one JSON line for each case:

```json
{"type":"dmn-decision-record","recordVersion":1,"id":"<UUID>","time":"2026-12-09T10:00:00.000Z",
 "package":{"name":"psd2-sca-exemptions","version":"1.0.0"},
 "model":{"name":"PSD2: exemptions from strong customer authentication","namespace":"https://example.org/dmn/psd2-sca-exemptions","sha256":"e0b40e10…"},
 "engine":"1.17.0","builtWith":"1.17.0","decision":"SCA check","status":"decided",
 "inputs":{…},"result":{…},"why":[…]}
```

`model.sha256` is the SHA-256 of the model file, with LF line ends. For a file that Git did not change, it is
the hash that `apm.lock.yaml` has for the installed model file. Since 1.17.1, a model that imports other models
has `model.imports` too: the name, the namespace and the SHA-256 of each imported model (also the hash in
`apm.lock.yaml`). So a record says, without other files, which models made the decision: a change of an imported
model alone gives other hashes. (Version 1.17.1 and 1.17.2 wrote the name only for some imported models.) `now` is
in the record when it was given. `needs` and `problems` are there when the case has them. Since 1.17.3 the record
has the `why` lines also with `--explain none`: the output then has none, the record keeps the reason.

### The check of the files

`assets/manifest.json` has the SHA-256 of the model, of each imported model and of `tests.json`. Before each
command, the script reads the model and each imported model and compares. `describe "<decision>"` and `check`
read `tests.json` too, and compare it. Line ends do not count: Git can change LF to CRLF on Windows,
and the model stays the same. Any other change stops the script with exit code 3. To change the decision, change
the model and build the package again.

## Test cases in a pipeline

`dmn-wizard test <model.dmn>` runs the test cases of a model with the same rule as the workbench, without a
package:

```
npx dmn-wizard test psd2-sca-exemptions.dmn --reporter junit --out test-results/psd2.xml
```

| Option | What it does | Default |
|---|---|---|
| `--tests <file>` | The test cases. | `<name>.tests.yaml` next to the model |
| `--reporter <form>` | `text`: one line for each case; `json`; `junit`: JUnit XML, which most CI systems show. | `text` |
| `-o`, `--out <file>` | Write the report to this file. | The screen |
| `--now <time>` | The time for `now()` and `today()`. | `now` of the test file, else the time of the run |

The exit code is 0 when all cases pass, 1 when a case fails or the model has an error, and 2 for a wrong command
line. When the tests do not run (the model or the test file has an error), `--out` gets an error report (for
`junit`: one test case with an `<error>`), so that a CI step that always publishes the file does not show the
report of an earlier run.

## Limits

- The script needs Node.js 18 or newer on the computer of the agent.
- The agent must still find the input values. The script tells which inputs are missing and gives their JSON
  Schema, but it does not ask the user itself.
- A decision service with input decisions runs as one call: the caller gives the values of its input decisions
  (its inputs are its input data, then its input decisions; one of an imported model has the import name in
  front, as `rates.Customer`), and the `why` lines do not have the rules of the decisions inside it.
- APM installs files. It does not reach Microsoft 365 Copilot Chat or Copilot Studio.
- The text of the `why` lines and of `SKILL.md` can change in a later version.
