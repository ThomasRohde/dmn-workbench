# @trohde/dmn

Builds a wizard from a DMN decision model: one self-contained HTML file with a guided questionnaire, the
decision engine and the result. A YAML file next to the model (the "sidecar") adds the wording.

It also builds an APM package (Agent Package Manager) from a model: a skill whose script makes the decisions of
the model for an agent, with the same result for the same inputs. It builds a JavaScript package with TypeScript
types that makes the decisions in a browser or in Node. It builds a batch runner that decides each case of a CSV
or JSON Lines file and compares two versions of a model. It builds a Python module, and an Excel workbook that
makes the decisions with Python in Excel. And it runs the test cases of a model.

This is the compiler of [DMN Workbench](https://thomasrohde.github.io/dmn-workbench/), as a command (`dmn`)
and as a function. Use it in a build script or a release pipeline, without the workbench.

## The command

```
npm install --global @trohde/dmn

dmn inspect model.dmn                       # the decisions, inputs and results
dmn decide model.dmn --input inputs.json    # one decision, without a build
dmn explain model.dmn --case "Large order"  # the steps of a saved case
dmn explore model.dmn --vary "quantity=1..100"  # change one number at a time
dmn test model.dmn --challenge              # look for a limit the tests miss
dmn test model.dmn --watch                  # test again after a save
dmn diff old.dmn new.dmn --html review.html # original cases with both models
dmn replay model.dmn --record record.json   # a record from dmn decide --record
dmn prove model.dmn                         # prove with Lean that each decision table has no gap or overlap

dmn build model.dmn                         # writes model.wizard.html, with model.wizard.yaml when it is there
dmn build model.dmn --sidecar other.yaml --out public/wizard.html
dmn check model.dmn                         # only check; exit code 1 when there is an error
dmn build model.dmn --scripts external --script-base https://example.sharepoint.com/sites/team/SiteAssets/wizard/
dmn build model.dmn --overrides '{"export":{"explicitActions":["submit"],"submit":{"targetOrigin":"https://example.sharepoint.com"}}}'
dmn build model.dmn --target confluence     # for the Confluence macro HTML Just Add+ (docs/wizard-confluence.md)
dmn build model.dmn --json                  # the result as JSON, for a script
dmn build model.dmn --target apm            # an APM package: a skill whose script makes the decisions
dmn build model.dmn --target apm --service "SCA check"   # offer one decision service (or: model.service.yaml)
dmn build model.dmn --target js             # a JavaScript package (npm) with TypeScript types
dmn build model.dmn --target batch          # a batch runner: decides each case of a CSV file, compares versions
dmn build model.dmn --target python         # a Python module (one .py file, no install), checked against the engine
dmn build model.dmn --target excel          # an Excel workbook: a =PY cell decides each row (Python in Excel)
dmn test model.dmn --reporter junit         # run model.tests.yaml; JUnit XML for a CI system
dmn targets                                 # the targets of "build", with their options
```

Select a service with `--service` or a decision with `--decision`. Use `--input -` to read JSON from standard
input. `dmn decide` and `dmn explain` give exit code 4 when inputs are missing. `diff` and `replay` give 1
for differences or an incomplete check. See [Run a case](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/run-case.md).

`dmn --help` gives a short overview. `dmn help <command>` (or `dmn <command> --help`) gives the options of one
command. `dmn help sidecar`, `dmn help tests` and `dmn help service` give the format of each file next to a model,
with an example, and `dmn help decide` says how to decide a case with a package that you built. The exit code is 0
when it worked, 1 when the model, a file or a test case has an error, and 2 for a wrong command line.

Without an install: `npx @trohde/dmn build model.dmn`.

## The function

```js
import { compileWizard, formatProblems } from '@trohde/dmn';

const result = await compileWizard({
  dmnPath: 'model.dmn',
  sidecarPath: 'model.wizard.yaml',
  outPath: 'dist/model.wizard.html',
  scripts: 'external',                                   // no inline scripts, for SharePoint Online
  scriptBaseUrl: 'https://example.sharepoint.com/sites/team/SiteAssets/wizard/',
  sidecarOverrides: { export: { explicitActions: ['submit'], submit: { targetOrigin: 'https://example.sharepoint.com' } } },
});
if (!result.ok) {
  console.error(formatProblems(result.problems, 'model.wizard.yaml'));
  process.exit(1);
}
```

`compileWizard` does not throw for a problem in the model or the sidecar: read `ok` and `problems`.
The same files give the same bytes on each build. `buildTarget` builds any target by its name, and `listTargets`
gives the list.

## The runtime

`@trohde/dmn/runtime` runs a model in a browser, Node or a worker, with no file access: the same evaluator as the
script of an APM package and the test gate of a build.

```js
import { createDecider } from '@trohde/dmn/runtime';

const { decider, problems } = createDecider({ dmnXml });
if (!decider) throw new Error(problems.join('\n'));
const outcome = decider.decide({ Applicant: { age: 34 } }, { decision: 'Pre-approval' });
// outcome.status is 'decided', 'needs-input' or 'error'; outcome.result and outcome.why say what and why
```

## What is stable

The interface has a version: `COMPILER_API_VERSION` is `1`. The types are in `index.d.ts`. A later 1.x
version can add an optional field or option. What is there keeps its name and its meaning.

Since 1.26.2 the package has its own version and its own release. Its changes are in
[CHANGELOG.md](https://github.com/ThomasRohde/dmn-workbench/blob/main/packages/wizard-cli/CHANGELOG.md).

The full reference:

- [The wizard compiler](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-compiler.md): the function, the command, the result.
- [Embed a built wizard in another page](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-embedding.md): SharePoint, Teams, the sandbox, the scripts.
- [The sidecar format](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-sidecar.md), with the Submit message.
- [A DMN model as an APM package](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/apm-package.md): the skill, its script, the record, the install with APM.
- [A DMN model as a JavaScript package](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/js-package.md): `decide`, `describe`, the types, a browser and Node.
- [A DMN model as a batch runner](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/batch.md): run the cases of a CSV or JSON Lines file, compare two versions.
- [A DMN model as Python, and in Excel](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/python-excel.md): a Python module, and a workbook with Python in Excel.
- [Build targets](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/targets.md): the decision service as the unit of export, the service file, the identity, the runtime.

The package has no dependencies. It needs Node.js 20 or newer. Licence: MIT.
