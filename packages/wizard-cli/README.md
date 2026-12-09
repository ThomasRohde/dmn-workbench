# dmn-wizard

Builds a wizard from a DMN decision model: one self-contained HTML file with a guided questionnaire, the
decision engine and the result. A YAML file next to the model (the "sidecar") adds the wording.

It also builds an APM package (Agent Package Manager) from a model: a skill whose script makes the decisions of
the model for an agent, with the same result for the same inputs. And it runs the test cases of a model.

This is the wizard compiler of [DMN Workbench](https://thomasrohde.github.io/dmn-workbench/), as a command
and as a function. Use it in a build script or a release pipeline, without the workbench.

## The command

```
npm install --global dmn-wizard

dmn-wizard build model.dmn                         # writes model.wizard.html, with model.wizard.yaml when it is there
dmn-wizard build model.dmn --sidecar other.yaml --out public/wizard.html
dmn-wizard check model.dmn                         # only check; exit code 1 when there is an error
dmn-wizard build model.dmn --scripts external --script-base https://example.sharepoint.com/sites/team/SiteAssets/wizard/
dmn-wizard build model.dmn --overrides '{"export":{"explicitActions":["submit"],"submit":{"targetOrigin":"https://example.sharepoint.com"}}}'
dmn-wizard build model.dmn --target confluence     # for the Confluence macro HTML Just Add+ (docs/wizard-confluence.md)
dmn-wizard build model.dmn --json                  # the result as JSON, for a script
dmn-wizard build model.dmn --target apm            # an APM package: a skill whose script makes the decisions
dmn-wizard test model.dmn --reporter junit         # run model.tests.yaml; JUnit XML for a CI system
```

`dmn-wizard --help` lists all options. The exit code is 0 when it worked, 1 when the model or the sidecar
has an error, and 2 for a wrong command line.

Without an install: `npx dmn-wizard build model.dmn`.

## The function

```js
import { compileWizard, formatProblems } from 'dmn-wizard';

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
The same files give the same bytes on each build.

## What is stable

The interface has a version: `COMPILER_API_VERSION` is `1`. The types are in `index.d.ts`. A later 1.x
version can add an optional field or option. What is there keeps its name and its meaning.

The full reference:

- [The wizard compiler](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-compiler.md): the function, the command, the result.
- [Embed a built wizard in another page](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-embedding.md): SharePoint, Teams, the sandbox, the scripts.
- [The sidecar format](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/wizard-sidecar.md), with the Submit message.
- [A DMN model as an APM package](https://github.com/ThomasRohde/dmn-workbench/blob/main/docs/apm-package.md): the skill, its script, the record, the install with APM.

The package has no dependencies. It needs Node.js 20 or newer. Licence: MIT.
