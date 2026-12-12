# A DMN model as an APM package

`dmn build <model.dmn> --target apm` makes an [APM](https://github.com/microsoft/apm) package (Agent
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
npx @trohde/dmn build psd2-sca-exemptions.dmn --target apm
```

The command checks the model, runs its test cases (`<name>.tests.yaml` next to the model) and writes the folder
`psd2-sca-exemptions-apm` next to the model. When a test case fails, it writes nothing: a package must not make
decisions that its tests say are wrong.

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <folder>` | The package folder. It can be the folder of the model. | `<name>-apm` next to the model |
| `--name <name>` | The name of the package and of the skill: small letters, digits and hyphens, at most 64. | From the file name |
| `--package-version <version>` | The version in `apm.yml`, for example `1.2.0`. | `version` of the service file, else the version in the `apm.yml` that is there, else `1.0.0` |
| `--description <text>` | The description in `apm.yml`. | The first sentence of the description of the model |
| `--service <name>` | Since 1.19. The one decision service that the skill offers. A decision is refused, with the list of the decision services. Not with `--decision`. | `service` of the service file |
| `--decision <name>` | A decision or a decision service that the skill offers. Give it again for more. | The decision services of the model; a model without one offers its top decisions (the decisions that no other decision needs) |
| `--tests <file>` | The test cases. All must pass. | `<name>.tests.yaml` next to the model, when it exists |
| `--no-tests` | No test cases in the package. | |
| `--now <time>` | Since 1.17.1. The time for `now()` and `today()` in the test cases, as ISO text with a time zone offset (`2026-12-09T10:00:00Z`, `2026-12-09T10:00:00+01:00`; a date alone is 00:00 UTC). The package keeps it, so `decide.mjs check` runs the cases with the same time. Decisions do not use it. | `now` of the test file ([tests-file.md](tests-file.md)), else the time of the build (not kept: see below) |
| `--json` | Print the result as JSON: `ok`, `target`, `problems`, `outDir`, `name`, `packageVersion`, `decisions`, `files`, `tests` (`total`, `passed`, `failed`, `skipped`). | |

### The service file

Since 1.19 the build reads `<name>.service.yaml` next to the model, when it is there. It keeps what a build
exports, so that a build on the command line or in CI makes what the author chose in the Workbench (Export,
"Decision service"). All keys are optional, and the options of the command line win:

```yaml
service: SCA check        # the decision service to offer (as --service)
version: 2.3.0            # the version of the model: in the manifest, the record and apm.yml
targets:
  apm: { name: psd2-sca, description: The SCA check of PSD2 }   # as --name and --description
```

A fault in the form of the file (not YAML, a version that is not a semantic version, a `service` that is not a
decision service of the model) stops the build with exit 1. A key that the build does not know is a warning. With
`--service` or `--decision`, the build does not use `service` of the file. The full format is in
[targets.md](targets.md#the-service-file).

### More

The input can also be a sidecar (`<name>.wizard.yaml`): the package then uses the model that the sidecar names.
The package has no wizard. The models that the model imports go into the package too. A model file can be UTF-8
or UTF-16 with a byte order mark (since 1.17.5).

The name that the build makes from the file name has small letters, digits and hyphens only. Since 1.17.5 a
letter such as æ, ø, é or ß becomes ae, o, e or ss (`Ærø-lån.dmn` gives `aero-lan`). When no letter is left, the
name is `decision`, with a warning: give `--name`.

The test cases run as `decide.mjs` runs them (since 1.17.5): see [The check of the test cases](#the-check-of-the-test-cases).
A case with an empty `expect` is skipped (a warning). A type that the model names and does not define (for
example `tPlace` with no item definition) gives a warning: the script does not check a value of such a type.

The function is `buildDecisionPackage` of the npm package `@trohde/dmn`, with the same choices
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
did not write. Since 1.17.5 a build with another `--name` removes the skill of the same model and the same
decisions under its old name (with a warning), so that the package does not have two skills for the same
decisions; a skill of another model, or of other decisions of the same model, stays.

Since 1.17.5 the build stops, and writes nothing, when:

- the skill folder has a file that the build did not write (for example notes of your own: keep them outside
  `.apm/skills/<skill>/`, because the build removes that folder). Since `@trohde/dmn` 1.27.2 this is also a file
  in `assets/` that `assets/manifest.json` does not name; before, the build removed such a file;
- it cannot write a file of the package (a read-only file, or a file that a program keeps open);
- the `apm.yml` that is there is not a map, or its `version` is not a version (`1.2`, `v1.2.0`). An empty
  `apm.yml` counts as none, and a missing `name` or `version` is added;
- `--out` is a file. The `README.md` that the build writes has the command that builds the folder again,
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

`<owner>/<repository>` can also be a local path to the package folder. `apm install` copies the skill to
`.agents/skills/<skill>/` (GitHub Copilot, Codex, Cursor) and to `.claude/skills/<skill>/` (Claude Code), as the
`targets` of the project say (APM CLI 0.40.0 needs `targets:` in the `apm.yml` of the project). `apm compile`
puts the instruction where each target reads it (for example `AGENTS.md`, `.github/instructions/` or
`.claude/rules/`), so that the agent knows that these decisions belong to the skill. The lock file
`apm.lock.yaml` has the SHA-256 of each installed file. `apm audit --ci` ends with code 1 when an installed file
was changed.

After a new version of the package, run `apm install` again. After `apm uninstall`, run `apm compile --clean`, so
that the instruction goes too. Two packages with the same skill name clash: build one of them with `--name`.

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
`Out-File`). In Windows PowerShell 5.1, give a file: it changes letters such as ø and é in a pipe, and the quotes
in JSON text on the command line. A case is an object with a value for each input, by the name of the input, at
the top level. An option can also be given as `--decision=<name>` (since 1.17.5).

A value of a FEEL type that JSON does not have is text:

| FEEL type | JSON | Example |
|---|---|---|
| `date` | ISO date | `"2026-12-09"` |
| `time` | ISO time, with or without an offset or a zone | `"10:00:00"`, `"10:00:00+01:00"`, `"10:00:00@Europe/Copenhagen"` |
| `date and time` | ISO date and time | `"2026-12-09T10:00:00Z"` |
| `days and time duration` | ISO duration | `"PT1H30M"`, `"P2D"` |
| `years and months duration` | ISO duration | `"P1Y6M"` |
| `number` | number (text with digits only, such as `"150000"`, is read too) | `150000`, `0.05` |

The types `integer`, `long` and `double` of Camunda models are numbers (since 1.17.5). A number larger than about
1.8e308 is an error. A type that the model does not define is not checked: any value passes. A list item in a
path counts from 1, as in FEEL: `Data stores[1]` is the first item.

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

The JSON Schema says the form of a value. It is not the check: the script checks the values itself, with the
types of the model, and it allows `null` for each input and field (a value that does not apply). Since 1.17.5 the
schema has a `pattern` for a time, a date and time and a duration, `required` for the fields of a structure, and,
for a decision table with no type, the types of its output columns.

A decision service with input decisions takes the value of each input decision as an input. Since 1.17.5 such an
input has `fromDecision` (`name`, and the `inputs` of that decision): make that decision first with
`decide --decision "<name>"`, or give the value that the user gives. Its `example` takes the inputs of a test
case and makes the values of the input decisions from them (`note` says so). When a case gives the inputs of an
input decision to the service, `problems` says to make that decision first.

One file of inputs can serve all the decisions of a skill: a decision does not use an input that it does not need,
and `problems` says so ("… is an input of the model, but … does not use it"). A value given for a decision of
the model is not used either: the model makes that value (`problems` says so, since 1.17.5).

| Option of `decide` | What it does |
|---|---|
| `--decision "<name>"` | The decision to make. Necessary when the skill offers more than one: without it, exit code 2 (since 1.17.5). Another decision of the model can be made by its name too. A name that the model does not have is exit code 2, with the names that it has. |
| `--explain <level>` | `brief` (default): for each result, the rule that gave it and the notes of that rule. `full`: also every decision that was evaluated and every function call. `none`: only the result. |
| `--allow-missing` | Decide also when inputs or fields are missing. They are read as null, and `problems` names them. |
| `--now <time>` | The time for `now()` and `today()` in the model, as ISO text with a time zone offset, for example `2026-12-09T10:00:00Z` or `2026-12-09T10:00:00+01:00`. `now()` has that offset, and `today()` is the date at that offset (since 1.17.5). A date alone is 00:00 UTC. A text that is not a time, or a time with no offset, is a wrong command line (exit code 2). Without `--now`, `now()` is the time of the call in UTC, and `today()` the date in the time zone of the computer. |
| `--record <file>` | Add one line for each case to this JSON Lines file, also for `needs-input` and `error`. The folder must exist. A relative path is from the current folder. Keep the file outside the skill folder: a new install of the package replaces that folder. |

`check` runs the test cases as `decide` runs them (see [The check of the test cases](#the-check-of-the-test-cases)), with the time that the build used for them (the `now` of the test file or of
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
| `status` | `decided`; `needs-input` (some inputs have no value: see `needs`); or `error` (see `problems`). |
| `result` | The value of each result decision, by name. A decision service has one result for each output decision. An `error` has no `result` and no `why` (since 1.17.5). |
| `why` | The reason in short lines: the rule of each result and the notes (annotations) of that rule. A result that is not a decision table gets its FEEL text and the reasons of the decisions that it reads, and so on down to the decision tables (since 1.17.3), at most 16 lines. |
| `trace` | With `--explain full`: `decisions` (each one with `value`, `logic`, `why`, `rules`, `notes`) and `calls` (each call of a business knowledge model or decision service). |
| `needs` | With `needs-input`: the inputs with no value, each with `name`, `type`, `description` and `schema`. Since 1.17.3 also the fields of a structure that the case leaves out, by their path (`Request.amount`, a list item as `Data stores[2].name`), with `name`, `description` and `schema`. |
| `problems` | Errors, and warnings such as an input value that the decision does not use. Since 1.17.4 `needs-input` also names the given values that are wrong (a wrong type, a value that is not allowed, a field that the type does not have), so that one answer of the user can correct all. |

A list of cases gives a list of outputs, in the same order.

Since 1.17.5 the status is `error`, with no result, when:

- a given value is wrong (a wrong type, a value that is not allowed, a list that does not meet its constraint) and
  no input is missing: the model does not run, because the engine would read the value as null and could give a
  result that looks right (before, "None from Article 19" for an amount given as `"EUR 10 000"`);
- the model has a fault while it runs: more than one rule matches in a UNIQUE table, the matching rules of an ANY
  table give different outputs, a wrong operand, a compare of values of other types, a function with a wrong
  argument, a result that does not meet its type;
- a result is a number too large for JSON.

A decision does not have an error for a note only, for example an input value that it does not use. A table with no
rule for the inputs is not an error either: with a default output the result is the default; with no default the
status is `decided`, the result of that decision is null, and `problems` says that no rule matched.

The exit code:

| Code | Meaning |
|---|---|
| `0` | Decided (all cases). For `check`: all test cases pass. |
| `1` | An error in a case or in the model, or a test case fails. |
| `2` | The command line or the input text is wrong: also an option given two times, a folder in place of a file, JSON that is not an object or a list, a decision name that the model does not have, no `--decision` when the skill offers more than one, and inputs nested more than about 1000 levels (since 1.17.5). The message is one line on standard error, with the command for the help. |
| `3` | A file of the package was changed after the build. The script decides nothing. |
| `4` | Inputs are missing (and no case has an error). |

### The record

With `--record decisions.jsonl`, the script adds one JSON line for each case:

```json
{"type":"dmn-decision-record","recordVersion":1,"id":"<UUID>","time":"2026-12-09T10:00:00.000Z",
 "package":{"name":"psd2-sca-exemptions","version":"1.0.0"},
 "model":{"name":"PSD2: exemptions from strong customer authentication","namespace":"https://example.org/dmn/psd2-sca-exemptions","version":"2.3.0","sha256":"e0b40e10…"},
 "service":"SCA check","engine":"1.19.0","builtWith":"1.19.0","decision":"SCA check","status":"decided",
 "inputs":{…},"allowMissing":false,"result":{…},"why":[…]}
```

`model.sha256` is the SHA-256 of the model file, with LF line ends. For a file that Git did not change, it is
the hash that `apm.lock.yaml` has for the installed model file. Since 1.17.1, a model that imports other models
has `model.imports` too: the name, the namespace and the SHA-256 of each imported model (also the hash in
`apm.lock.yaml`). So a record says, without other files, which models made the decision: a change of an imported
model alone gives other hashes. (Version 1.17.1 and 1.17.2 wrote the name only for some imported models.) `now` is
in the record when it was given. `needs` and `problems` are there when the case has them. Since 1.17.3 the record
has the `why` lines also with `--explain none`: the output then has none, the record keeps the reason.
Since `@trohde/dmn` 1.29.1 the record has `allowMissing`: true when the case ran with `--allow-missing`. So
`dmn replay` reads a missing input as that run did (see [Run a case](run-case.md#replay-a-decision)).

Since 1.19 `model`, `service`, `engine` and `builtWith` are the identity block that every target gives
([targets.md](targets.md#the-identity)). `model.version` is `version` of the service file, and `service` is the
decision service that the build selected (`--service` or the service file). Both are left out when there is none.
`node scripts/decide.mjs --version` says them too.

### The check of the test cases

`decide.mjs check`, `dmn test` and the build gate run a test case as an agent runs `decide` (since 1.17.5;
before, they evaluated the whole model at once, so a case could pass and `decide` give another result):

- Each expected value of a result of an offered decision comes from `decide --decision "<that decision>"`.
  Another decision of the model comes from `decide` with its own name; a decision of an imported model from the
  whole model.
- A decision service with input decisions gets the values of those decisions as an agent makes them: `decide`
  of each input decision with the inputs of the case, unless the case gives the value. When such a decision has
  an `error`, the case fails: the service does not run with that value missing.
- Missing inputs are read as null (as `--allow-missing`), as in the workbench.
- A case fails when it has an `error`, a name in `expect` that is not a result (the name of a decision service
  is not a result: name its output decisions), an input value that no input reads, or a field that the type does
  not have.
- A case with an empty `expect` is skipped. The output counts it (`skipped`).

### The check of the files

`assets/manifest.json` has the SHA-256 of the model, of each imported model and of `tests.json`. Before each
command, the script reads the model and each imported model and compares. `describe "<decision>"` and `check`
read `tests.json` too, and compare it. Line ends do not count: Git can change LF to CRLF on Windows,
and the model stays the same. Any other change stops the script with exit code 3. To change the decision, change
the model and build the package again.

## Test cases in a pipeline

`dmn test <model.dmn>` runs the test cases of a model as `decide.mjs check` runs them (see
[The check of the test cases](#the-check-of-the-test-cases)), without a package:

```
npx @trohde/dmn test psd2-sca-exemptions.dmn --reporter junit --out test-results/psd2.xml
```

| Option | What it does | Default |
|---|---|---|
| `--tests <file>` | The test cases. | `<name>.tests.yaml` next to the model |
| `--reporter <form>` | `text`: one line for each case; `json` (also `--json`); `junit`: JUnit XML, which most CI systems show. A skipped case (empty `expect`) is `SKIP` in the text and `<skipped>` in JUnit. | `text` |
| `-o`, `--out <file>` | Write the report to this file. | The screen |
| `--now <time>` | The time for `now()` and `today()`, with a time zone offset. | `now` of the test file, else the time of the run |
| `--service <name>` | Run the cases as this decision service, as `--service` of a build (since 1.19). | `service` of the service file |
| `--decision <name>` | Run the cases as these decisions, as `--decision` of a build. Give it again for more. | The decision services, else the top decisions |

`dmn test` reads the service file as a build does, so it runs the cases as the same service as the package of the
same folder.

The exit code is 0 when all cases pass, 1 when a case fails or the model or the service file has an error, and 2
for a wrong command line (also a missing test file, a `--now` that is not a time and a `--service` that is not a
decision service of the model). When the tests do not run (the model or the test file has an error), `--out` gets an error report (for
`junit`: one test case with an `<error>`), so that a CI step that always publishes the file does not show the
report of an earlier run.

## Limits

- The script needs Node.js 18 or newer on the computer of the agent.
- The skill offers the decisions and the decision services of the model, not the decisions or the business
  knowledge models of an imported model by themselves.
- The result of a decision service is not converted to the type of the service (the engine gives the values of its
  output decisions).
- The agent must still find the input values. The script tells which inputs are missing and gives their JSON
  Schema, but it does not ask the user itself.
- A decision service with input decisions runs as one call: the caller gives the values of its input decisions
  (its inputs are its input data, then its input decisions; one of an imported model has the import name in
  front, as `rates.Customer`), and the `why` lines do not have the rules of the decisions inside it.
- APM installs files. It does not reach Microsoft 365 Copilot Chat or Copilot Studio.
- The text of the `why` lines and of `SKILL.md` can change in a later version.
