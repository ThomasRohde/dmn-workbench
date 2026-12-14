# The wizard compiler

The wizard compiler makes a built wizard from a DMN file and its sidecar. The workbench uses it for
"Build HTML file". You can also use it without the workbench: in a build script, in a release pipeline or
on the command line.

This document is the reference of its public interface. The interface has a version:
`COMPILER_API_VERSION` is `1`, since DMN Workbench 1.6. [stability.md](stability.md) says what that promises.

- How to put the built wizard into another page: [wizard-embedding.md](wizard-embedding.md).
- How to run it in a Confluence page: [wizard-confluence.md](wizard-confluence.md).
- How to make an APM package whose skill makes the decisions of the model for an agent:
  [apm-package.md](apm-package.md).
- How to make a JavaScript package that makes the decisions of the model in a browser or in Node:
  [js-package.md](js-package.md).
- How to decide the cases of a file, and compare two versions of a model on them: [batch.md](batch.md).
- How to make the decisions in Python, or in an Excel workbook with Python in Excel: [python-excel.md](python-excel.md).
- The format of the sidecar: [wizard-sidecar.md](wizard-sidecar.md).

## Where to get it

| Way | How | Good for |
|---|---|---|
| The npm package `@trohde/dmn` | `npm install @trohde/dmn`, or `npx @trohde/dmn …` | A build script or a pipeline. |
| The file of a release | Each release of the package on GitHub (tag `dmn-v<version>`, since 1.26.2) has `trohde-dmn-<version>.tgz`. Until 1.26.1 the file was in the release of DMN Workbench with the same version. `npm install <address of the file>` installs it. | A network that cannot reach npm, or a fixed version without the npm registry. |
| The folder of the Copilot extension | `extensions/dmn-workbench/wizard/` has `cli.mjs` (the command) and `compile.mjs` (the function). | A computer that has the plugin already. The path of an installed plugin can change with the Copilot app. |

All three are the same code. Since 1.26.2 the npm package has its own version and its own release, so that a change of the
command can come out without a release of DMN Workbench. Its changes are in
[packages/wizard-cli/CHANGELOG.md](../packages/wizard-cli/CHANGELOG.md). The folder of the extension has the version of
DMN Workbench. The package has no dependencies and needs Node.js 20 or newer.

## The command `dmn`

See [Run a case](run-case.md) for the source commands `inspect`, `decide`, `explain`, `diff`, `replay`,
their options and exit codes, and `test --watch`. The build and test commands follow.

```
dmn build <model.dmn | sidecar.yaml> [options]   build the wizard
dmn check <model.dmn | sidecar.yaml> [options]   only check; write nothing
dmn build <model.dmn> --target apm [options]     build an APM package with a decision skill (since 1.17)
dmn build <model.dmn> --target js [options]      build a JavaScript package with types (since 1.20)
dmn build <model.dmn> --target batch [options]   build a batch runner that also compares versions (since 1.21)
dmn build <model.dmn> --target python [options]  build a Python module that makes the decisions (since 1.22)
dmn build <model.dmn> --target excel [options]   build an Excel workbook with Python in Excel (since 1.22)
dmn test <model.dmn> [options]                   run the test cases of the model (since 1.17)
dmn targets [--json]                             list the targets of "build" (since 1.19)
dmn prove <model.dmn> [options]                  prove the decision tables with Lean (since 1.31.0, see prove.md)
dmn help [<command or topic>]                    the help (topics since 1.27.0)
dmn --version
dmn --help
```

`dmn --help` is a short overview: the commands, the targets, the files next to a model and where to start.
`dmn help <command>` and `dmn <command> --help` give the options of one command (`build`, `check`, `test`,
`targets`). The topics give a format with an example that works: `sidecar` (the wizard sidecar), `tests` (the test
file), `service` (the service file) and `decide` (how to decide a case with a package that you built, and the
form of its answer). `dmn help <target>` (for example `dmn help excel`) says what a target writes, what it needs and
how to use it. `dmn help all` gives all of it. A wrong command line gives one line that says what is wrong, and the command that shows the help.

From the folder of the extension, the same command is `node <folder>/wizard/cli.mjs build …`.

| The input | What happens |
|---|---|
| `<model.dmn>` | The sidecar is `<name>.wizard.yaml` (or `.yml`) next to the model, when that file exists. Without a sidecar, the result is a form wizard with the names from the model. |
| `<sidecar.yaml>` | The DMN file is `model.file` of the sidecar, in the same folder. |

| Option | What it does | Default |
|---|---|---|
| `--sidecar <file>` | The sidecar, when it is not next to the model under the usual name. | `<name>.wizard.yaml` next to the model |
| `--no-sidecar` | Use no sidecar, also when one is next to the model. | |
| `--dmn <file>` | The DMN file, when the input is a sidecar and the model is not next to it. | `model.file` of the sidecar |
| `-o`, `--out <file>` | The HTML file to write. | `<name>.wizard.html` next to the input |
| `--scripts <inline or external>` | `external`: the engine and the wizard program are two `.js` files next to the HTML file. See [wizard-embedding.md](wizard-embedding.md). | `inline` |
| `--script-base <address>` | With `--scripts external`: the address of the folder that will hold the two script files, or a placeholder such as `__SCRIPT_BASE__`. | The folder of the HTML file |
| `--target <standard, confluence, apm, js, batch, python or excel>` | `confluence`: a file for the HTML macro "HTML Just Add+" of Confluence Cloud. See [wizard-confluence.md](wizard-confluence.md). `apm`: not a wizard but an APM package (a folder), with its own options. See [apm-package.md](apm-package.md). `js` (since 1.20): not a wizard but a JavaScript package (a folder) with TypeScript types, with the options of `apm`. See [js-package.md](js-package.md). `batch` (since 1.21): not a wizard but a folder with a script that decides each case of a CSV or JSON Lines file and compares two versions of the model, with the options of `apm` but `--description`. See [batch.md](batch.md). `python` and `excel` (since 1.22): not a wizard but a Python module (a folder) or an Excel workbook with Python in Excel (one `.xlsx` file; `--out` is the file), with the options of `batch`. The build checks the Python code against the engine. See [python-excel.md](python-excel.md). | `standard` |
| `--built-at <value>` | The build time in the file: `inputs`, `now`, `none`, or a text of your own. | `inputs` |
| `--overrides <file or JSON>` | Values to put on the sidecar for this build: a JSON or YAML file, or JSON text that starts with `{`. | |
| `--json` | Print the result as JSON. | |

An option with a value can also be written as `--out=<file>`. After `--`, each word is an input, also a word that
starts with `-`. A value can start with `-` (for example `--description "-"`), unless it is an option of the
command (since 1.17.5).

The exit code:

| Code | Meaning |
|---|---|
| `0` | It worked. Warnings do not change the code. |
| `1` | The model or the sidecar has an error, or (for `--target apm`, `--target js`, `--target batch`, `--target python`, `--target excel` and `test`) a test case fails, or (for `test`, since 1.27.0, and for the five package targets, since `@trohde/dmn` 1.27.1) the test file has no test cases (before, "0 of 0 test cases pass" was `0`), or (for `--target python` and `--target excel`) the Python code does not give the result of the engine. Nothing was written. Also a program fault: one line "dmn stopped: …" (since 1.17.5; with `--json`, a JSON value with `ok: false`). |
| `2` | The command line is wrong, or a file does not exist. Since 1.17.5 also: an option that takes no value given one (`--no-tests=yes`), `--out` that is a folder where a file is needed (or a file where `--target apm`, `js` or `batch` needs a folder), a wrong `--name`, `--package-version` or `--now`, a `--decision` that the model does not have, and for `test` a missing test file or `--json` together with `--reporter`. |

Since `@trohde/dmn` 1.27.2 the command protects its own input. These are a wrong command line (`2`), and nothing is
written:

- an empty path for `--out`, `--tests`, `--sidecar` or `--dmn` (`--out=`, or a variable of a script that is empty).
  Before, the wizard wrote no file and said "Wrote undefined", and a package was written to the current folder;
- `--out` with the name of a model file (`.dmn`, `.tests.yaml`, `.wizard.yaml`, `.service.yaml`, also `.yml`), for
  a wizard and for the report of `test`. A report can be `.xml` (JUnit);
- an output that is a file that the command reads: the model, an imported model, the test file, the sidecar, the
  service file or a picture, also by another path (another case on Windows, a link). The same for a package folder
  that the build replaces and that holds the model.

A build also checks each place before it writes the first file: a folder where a file must go, or a file where a
folder must be, stops the build with `1`, and no file is half new. A wizard with `--scripts external` writes its
two script files first and the HTML file last.

Without `--json`, the problems go to the error output, one on each line:
`file:line:column  error  path: message`. With `--json`, the output is one JSON value:

```json
{
  "ok": true,
  "apiVersion": 1,
  "version": "1.6.0",
  "mode": "form",
  "problems": [],
  "outPath": "/work/loan.wizard.html",
  "bytes": 395210,
  "scripts": [
    { "role": "engine", "name": "dmn-wizard-engine.3faef79071d62a92.js", "url": "…", "path": "/work/dmn-wizard-engine.3faef79071d62a92.js", "bytes": 203114 },
    { "role": "runtime", "name": "dmn-wizard-runtime.99fed84f2b956e73.js", "url": "…", "path": "/work/dmn-wizard-runtime.99fed84f2b956e73.js", "bytes": 125532 }
  ]
}
```

`outPath` and `bytes` are there after a build. `scripts` is there after a build with `--scripts external`.

The options of `--target apm` (also `--service` and the service file `<name>.service.yaml`, since 1.19) and of
`test`, and their output, are in [apm-package.md](apm-package.md). `--target js` takes the same options; see
[js-package.md](js-package.md). `--target batch` takes them too, but not `--description`; see [batch.md](batch.md). `--target python` and
`--target excel` take the options of `batch`; with `--json`, the output also has `checked` (the check against the
engine: `calls` and `python`); see [python-excel.md](python-excel.md).

`dmn targets` (since 1.19) lists the targets of `build`, with the options that each one takes. With `--json`, the
output is `{ "ok": true, "apiVersion": 1, "version": "…", "targets": [ … ] }`, each target as `listTargets` gives
it (below). The list, the contract of a target and the plan for more targets are in [targets.md](targets.md).

## The function `compileWizard`

```js
import { compileWizard, formatProblems, COMPILER_API_VERSION, WIZARD_VERSION } from '@trohde/dmn';
// from the folder of the extension: import { compileWizard } from '<folder>/wizard/compile.mjs';

const result = await compileWizard({ dmnPath: 'loan.dmn', sidecarPath: 'loan.wizard.yaml', outPath: 'dist/loan.wizard.html' });
if (!result.ok) console.error(formatProblems(result.problems, 'loan.wizard.yaml'));
```

`compileWizard(input)` gives a promise of the result. It does not throw for a problem in the model or the
sidecar: read `ok` and `problems`. The TypeScript types are in the package (`index.d.ts`).

### The input

Give at least a sidecar or a DMN file.

| Field | Type | What it is | Default |
|---|---|---|---|
| `sidecarPath` | Text | The path of the sidecar file. | No sidecar: a form wizard from the model alone. |
| `sidecarText` | Text | The sidecar text, when it must not be read from `sidecarPath`. | The file of `sidecarPath` |
| `dmnPath` | Text | The path of the DMN file. | `model.file` of the sidecar, in the folder of the sidecar |
| `dmnText` | Text | The DMN XML text, when it must not be read from `dmnPath`. | The file of `dmnPath` |
| `imports` | List of texts | The DMN XML texts of the models that the model imports, and of those that they import. | With `dmnPath`: the files next to the model (the file that `locationURI` names, else a `.dmn` file with the namespace of the import) |
| `outPath` | Text | Where to write the HTML file. The folder is made when it is not there. | Nothing is written |
| `builtAt` | Text | The build time in the file: `inputs` (the newest change time of the files that were read, also the picture files), `now`, `none`, or a text of your own. See [the same input gives the same output](wizard-embedding.md#the-same-input-gives-the-same-output). | `inputs` |
| `scripts` | `inline` or `external` | Where the two scripts go. See [a build without inline scripts](wizard-embedding.md#a-build-without-inline-scripts). | `inline` |
| `scriptBaseUrl` | Text | With `scripts: 'external'`: the address of the folder that will hold the script files. | The folder of the HTML file |
| `target` | `standard` or `confluence` | Where the wizard will run. `confluence`: the HTML macro "HTML Just Add+" in a Confluence Cloud page. The file has no Content-Security-Policy tag, no Submit, no Print and no minimum height, and it has the button "Copy for Confluence". Its scripts are inline. See [wizard-confluence.md](wizard-confluence.md). Since version 1.16. | `standard` |
| `sidecarOverrides` | Map | Values to put on the sidecar for this build. See [change sidecar values at build time](wizard-embedding.md#change-sidecar-values-at-build-time). | |
| `images` | Map | The picture files that the sidecar names (`look.logo`, `picture` blocks, an `icon` that is a file), by the name in the sidecar: the bytes (`Uint8Array`), or a data address. See [pictures and a logo](wizard-sidecar.md#pictures-and-a-logo-picture-looklogo-and-icon-files). | Each file is read from the folder of `sidecarPath`, else of `dmnPath` |

### The result

| Field | Type | What it is |
|---|---|---|
| `ok` | True or false | False when there is an error. Then there is no HTML, and nothing was written. |
| `mode` | `form` or `guided` | The kind of the wizard. |
| `problems` | List | The errors and the warnings. Each one has `severity` (`error` or `warning`), `path` (the place in the sidecar), `message`, and `line` and `column` when the place in the file is known. |
| `html` | Text | The HTML file as text. |
| `outPath` | Text | The full path of the file that was written. |
| `bytes` | Number | The size of `html` in bytes. |
| `scripts` | List | With `scripts: 'external'`: the two script files, in the order in which the HTML file loads them. Each one has `role` (`engine` or `runtime`), `name`, `url`, `text`, `bytes`, and `path` when it was written. |

### The other parts

| Name | What it is |
|---|---|
| `formatProblems(problems, fileName?)` | One line of text for each problem, for a terminal or a log. |
| `COMPILER_API_VERSION` | `1`. It goes up only when a part of this interface changes its meaning or goes away. |
| `WIZARD_VERSION` | The version of the code of the compiler, for example `1.6.0`: in the npm package the version of the package (since 1.26.2 its own version), in the folder of the extension the version of DMN Workbench. `dmn --version`, `version` of `--json` and the files that the compiler writes name it. |
| `buildDecisionPackage(input)` | Since 1.17. Writes an APM package with a decision skill: the function of `--target apm`. See [apm-package.md](apm-package.md). |
| `buildJsPackage(input)` | Since 1.20. Writes a JavaScript package with TypeScript types: the function of `--target js`. The input has the fields of `buildDecisionPackage`, and the result too. See [js-package.md](js-package.md). |
| `buildPythonPackage(input)`, `buildExcelWorkbook(input)` | Since 1.22. Write a Python module (a folder) or an Excel workbook with Python in Excel: the functions of `--target python` and `--target excel`. The input has the fields of `buildBatchPackage` (`buildExcelWorkbook`: `outFile` instead of `outDir`); the result has its fields and `checked`. See [python-excel.md](python-excel.md). |
| `buildBatchPackage(input)` | Since 1.21. Writes a batch export with the runner `batch.mjs`: the function of `--target batch`. The input has the fields of `buildDecisionPackage` but `description`; the result has its fields. See [batch.md](batch.md). |
| `testModel({ dmnPath, testsPath?, now?, service?, decisions?, serviceFile? })` | Since 1.17. Runs the test cases of a model: the function of `dmn test`. Since 1.19 it runs them as the service of the service file (or `service`, or `decisions`), as a build does. |
| `junitReport(result, fileName)`, `textReport(result)` | Since 1.17. The result of `testModel` as JUnit XML or as text. |
| `errorReport(reporter, problems, fileName)` | Since 1.17.1. The report when the tests did not run: JUnit XML with one error, JSON or text. |
| `listTargets()` | Since 1.19. The targets of `build`: `name`, `summary`, `from` (`wizard` or `decisions`), `output` (`file` or `folder`), `evaluator` (`engine` or `translated`), `default`, and `options` (the options of `dmn build` that the target takes). |
| `buildTarget(input)` | Since 1.19. Builds any target by its name: `compileWizard(input)` for `standard` and `confluence`, `buildDecisionPackage(input)` for `target: 'apm'`, `buildJsPackage(input)` for `target: 'js'` (since 1.20), `buildBatchPackage(input)` for `target: 'batch'` (since 1.21), `buildPythonPackage(input)` for `target: 'python'` and `buildExcelWorkbook(input)` for `target: 'excel'` (since 1.22). The result is that of the function, with `target`. |
| `@trohde/dmn/runtime` | Since 1.19. A second entry of the package, for a browser and for Node: `createDecider` (the evaluator of the APM script and of the build gate), its types and `VERSION`. No file access. See [targets.md](targets.md#the-runtime). |

The file `compile.mjs` has more functions than these. They are internal: the hosts of the workbench use
them, and they can change in any version.

## An example: a package for SharePoint

```js
import { compileWizard, formatProblems } from '@trohde/dmn';
import { readFileSync, existsSync } from 'node:fs';

const site = 'https://example.sharepoint.com';
const result = await compileWizard({
  dmnPath: 'models/assessment.dmn',
  sidecarPath: 'models/assessment.wizard.yaml',
  outPath: 'package/assessment.wizard.html',
  scripts: 'external',
  scriptBaseUrl: `${site}/sites/architecture/SiteAssets/wizard/`,
  sidecarOverrides: { export: { explicitActions: ['print', 'submit'], submit: { targetOrigin: site } } },
});
if (!result.ok) {
  console.error(formatProblems(result.problems, 'assessment.wizard.yaml'));
  process.exit(1);
}
// The same files give the same bytes: publish only when the file is new.
const published = existsSync('published/assessment.wizard.html') ? readFileSync('published/assessment.wizard.html', 'utf8') : '';
console.log(result.html === published ? 'No change.' : `Publish ${result.outPath} and ${result.scripts.map((f) => f.name).join(', ')}.`);
```
