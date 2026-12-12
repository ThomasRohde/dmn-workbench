# Build targets

A build target is what `dmn build --target <name>` makes from a DMN model: a wizard for people, or an artifact
that makes the decisions for a program or an agent. This page is the contract that each target follows (since
1.19). The plan behind it is in issue 212 and its study.

## The targets

`dmn targets` lists them, and `listTargets()` of `@trohde/dmn` gives the same list
([wizard-compiler.md](wizard-compiler.md)). The list is in one file, `packages/wizard/src/targets.ts`: the command
line, the hosts, the Workbench and the docs take the names from it.

| Target | Built from | Writes | Evaluator | Guide |
|---|---|---|---|---|
| `standard` (default) | the model and its sidecar | one HTML file | engine | [wizard-sidecar.md](wizard-sidecar.md), [wizard-embedding.md](wizard-embedding.md) |
| `confluence` | the model and its sidecar | one HTML file | engine | [wizard-confluence.md](wizard-confluence.md) |
| `apm` | the decisions of the model | a folder (APM package) | engine | [apm-package.md](apm-package.md) |
| `js` (since 1.20) | the decisions of the model | a folder (npm package with TypeScript types) | engine | [js-package.md](js-package.md) |
| `batch` (since 1.21) | the decisions of the model | a folder (a script that decides each case of a file and compares two versions) | engine | [batch.md](batch.md) |
| `python` (since 1.22) | the decisions of the model | a folder (one Python module, standard library only) | translated | [python-excel.md](python-excel.md) |
| `excel` (since 1.22) | the decisions of the model | one Excel workbook (`.xlsx`) with Python in Excel | translated | [python-excel.md](python-excel.md) |

Planned: a DMN file for Camunda (issue 216).

There are two kinds of targets:

- **Engine targets** carry the decision engine of DMN Workbench. They give the results of the engine by design.
  `standard`, `confluence`, `apm`, `js` and `batch` are of this kind.
- **Translated targets** make a second evaluator from the model, for example Python code. The build then runs
  every test case through the artifact and compares each result with the engine. A difference stops the build.
  `python` and `excel` are of this kind: their program is a port of the engine to Python. The check needs Python
  3.9 or later on the computer of the build; without it the build gives a warning
  ([python-excel.md](python-excel.md#a-translated-target-the-check-against-the-engine)).

## The unit of export: a decision service

A target that is built from the decisions of a model offers a decision service. The build selects it in this
order:

1. `--service <name>` on the command line (or `--decision` for decisions and services by name);
2. `service` of the service file `<name>.service.yaml` next to the model;
3. the default of the target. For `apm`, `js`, `batch`, `python` and `excel`: the decision services of the model, else its top decisions (the
   decisions that no other decision needs).

A name that is a decision and not a decision service is refused, with the list of the decision services of the
model. A model with no decision service gets a proposal of one in the Workbench (below).

## The service file

`<name>.service.yaml` (or `.yml`) next to the model keeps the choice, so that a build on the command line or in CI
makes what the author chose in the Workbench. All keys are optional. The options of the command line win.

```yaml
service: SCA check        # the decision service to offer
version: 2.3.0            # the version of the model
targets:
  apm: { name: psd2-sca, description: The SCA check of PSD2 }
  js: { name: "@team/psd2-sca" }
  batch: { name: psd2-sca }
```

| Key | Value | Used by |
|---|---|---|
| `service` | The name of a decision service of the model. | `apm`, `js`, `batch`, `dmn test`, the test rail of the Workbench |
| `version` | A semantic version with three numbers, such as `2.3.0`. `1.0` is not a version, also in quotes (`"1.0"`): a package build stops with exit code 1. | The identity of each target, `apm.yml` of `apm`, `package.json` of `js` and the version of the `batch` export |
| `targets.apm.name` | The name of the package and of the skill. | `apm` (as `--name`) |
| `targets.apm.description` | The description in `apm.yml`. | `apm` (as `--description`) |
| `targets.js.name` | The npm name of the package, also with a scope (`@team/psd2-sca`). | `js` (as `--name`) |
| `targets.js.description` | The description in `package.json`. | `js` (as `--description`) |
| `targets.batch.name` | The name of the batch export. | `batch` (as `--name`) |

A fault in the form stops a build from the decisions (exit 1): text that is not YAML, a version that is not a
semantic version, a `service` that is not a decision service. A key that is not known is a warning. A wizard
build reads only `version`, and a fault there is a warning: a wizard does not need the file.

## The identity

Every target gives the same identity block, so that a record of a decision leads to the exact model files:

```json
{
  "model": {
    "name": "PSD2: exemptions from strong customer authentication",
    "namespace": "https://example.org/dmn/psd2-sca-exemptions",
    "version": "2.3.0",
    "sha256": "e0b40e10…",
    "imports": [{ "name": "rates", "namespace": "https://example.org/dmn/rates", "sha256": "9c1b…" }]
  },
  "service": "SCA check",
  "engine": "1.19.0",
  "builtWith": "1.19.0"
}
```

- `sha256` is the SHA-256 of the text of the file with LF line ends. A copy with CRLF line ends has the same hash.
- `version` is `version` of the service file. A DMN file has no version of its own. A wizard uses `model.version`
  of its sidecar first.
- `imports`, `version` and `service` are left out when there is none.

Where it is: the record of `decide.mjs --record` has these keys at its top level
([apm-package.md](apm-package.md#the-record)), and `assets/manifest.json` of the skill has the model (with
`version`), the imports, the service and `builtWith`. The JavaScript package exports it as `identity`
([js-package.md](js-package.md)). The batch runner has it in `model/manifest.json` and in each result of `run`
([batch.md](batch.md)). The Python module has it as `IDENTITY` and in `describe()`, and the Excel workbook on its
sheet `About` ([python-excel.md](python-excel.md)). The Submit message of a wizard has `modelSha256` and
`imports` in `about` ([wizard-sidecar.md](wizard-sidecar.md)). `identityOf` in
`packages/wizard/src/decision/identity.ts` makes the block.

## One test runner

The test cases run in one way everywhere: as the decision script runs them (`createDecider().check`). This is the
rule of `dmn test`, of the gate of `dmn build --target apm`, `--target js`, `--target batch`, `--target python` and
`--target excel`, of `decide.mjs check`, of `check`
of the JavaScript package and of the test rail of the Workbench:

- each expected value of a result of the selected service comes from a call of that service;
- an input decision of the service comes from the case when the case gives it; else it is made first, as an agent
  makes it, and an error there fails the case;
- the name of a service in `expect` fails the case (it is not one of its results);
- a case with an empty `expect` is skipped;
- an error, or an input value that no input reads, fails the case.

The Workbench runs the whole model, which works out the input decisions itself. So when the service file chooses
a service, the test rail runs each case also as that service, and its verdict is the verdict of the rail: a case
that a build stops at fails in the rail, with the reason, and a case that a build accepts passes. The test
`packages/workbench/test/service-run.test.ts` runs every worked example through both runners, also as each of its
decision services, and expects the same verdict for each case.

## The names of results

The results keep the keys of `decide`: the name of a decision as the main model names it, and `import.Decision`
(the import name, a dot, the name) for a decision of an imported model. Types, columns and reports of every target
use these keys.

## Blanks, null and false in a table

For a target that reads cases from a table (the CSV files of `batch`, later Excel):

- an empty cell is a value that is not there: the case is `needs-input`;
- the text `#null` is an explicit null ("does not apply");
- `0` and `FALSE` are values, not blanks.

## The runtime

`@trohde/dmn/runtime` is the evaluator of the targets, for a browser, Node or a worker, with no file access:

```js
import { createDecider } from '@trohde/dmn/runtime';

const { decider, problems } = createDecider({ dmnXml, imports: [ratesXml] });
if (!decider) throw new Error(problems.join('\n'));
const outcome = decider.decide({ 'Loan request': { amount: 180000 } }, { decision: 'Pre-approval', now: '2026-12-11T10:00:00Z' });
// outcome.status: 'decided', 'needs-input' or 'error'; outcome.result, outcome.why, outcome.needs
const report = decider.check(cases, '2026-12-11T10:00:00Z');
```

The types are in `runtime.d.ts` of the package. The fields of `decide` are the fields of the output of
`decide.mjs` ([apm-package.md](apm-package.md#the-output-of-decide)).

## In the Workbench

Export, part "Decision service":

- **Service**: the decision services of the model, and what the chosen one takes (inputs, the input decisions that
  the caller gives) and gives (results).
- **Version of the model** and **Save the choice**: write the service file next to the model.
- **Target**: the targets built from the decisions, from the list of targets.
- **Copy command**: the command that builds the target from the folder of the model, for example
  `npx @trohde/dmn build psd2-sca-exemptions.dmn --target apm`. A changed version, or a service that was cleared,
  must be saved first: a build reads them from the service file only.
- **Make a decision service**: a proposal of a service with the top decisions as its results and the decisions
  that they need inside it. Accept it or reject it, as any proposal.
- How many test cases pass as the chosen service runs them.

## Add a target

1. Add an entry to `TARGETS` in `packages/wizard/src/targets.ts` (`name`, `from`, `output`, `evaluator`,
   `summary`), and its options to `BUILD_OPTIONS`.
2. Build from the shared core (`packages/wizard/src/decision/build-core.ts`): `prepareDecisions` reads the model
   and its imports, selects the service, makes the decider and runs the test cases as a gate;
   `writeOutputFolder` writes a folder so that a build that fails leaves nothing half new.
3. Put the identity block into the artifact.
4. A translated target compares every test case with the engine, and stops at a difference.
5. Add the build to `runCommand` in `cli.ts` and to `buildTarget` in `compile.ts`. The test
   `packages/wizard/test/targets.test.ts` checks that the help, the types and the docs name the same targets.
