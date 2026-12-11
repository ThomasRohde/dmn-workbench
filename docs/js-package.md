# A DMN model as a JavaScript package

`dmn build <model.dmn> --target js` (since 1.20, issue 215) writes an npm package that makes the decisions of the
model in a browser or in Node. It needs no server, no network, no Workbench and no agent: the model and the DMN
engine are in the package. TypeScript types, made from the types of the model, tell a program which inputs a
decision takes and which results it gives.

Use it for a web form that decides as the user types, for a program that decides many cases, or for a service of
your own. The package gives the same result for the same inputs as the Workbench, the APM package
([apm-package.md](apm-package.md)) and `dmn test`: all run the same decider (`@trohde/dmn/runtime`).

## Build it

```
npx @trohde/dmn build psd2-sca-exemptions.dmn --target js --service "SCA check"
```

This writes the folder `psd2-sca-exemptions-js` next to the model. The build checks the model, and runs the test
cases of `<name>.tests.yaml` next to it: all must pass, or nothing is written.

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <folder>` | The package folder. | `<name>-js` next to the model |
| `--name <name>` | The npm name of the package, also with a scope: `@team/price-check`. Small letters, digits and `- . _ ~`. | `targets.js.name` of the service file, else from the file name |
| `--package-version <v>` | The version in `package.json`, a semantic version such as `1.2.0`. | `version` of the service file, else the version in the `package.json` that is there, else `1.0.0` |
| `--description <text>` | The description in `package.json`. | `targets.js.description` of the service file, else the first sentence of the description of the model |
| `--service <name>` | The one decision service that the package makes. | `service` of the service file |
| `--decision <name>` | A decision or decision service that the package makes. Give it again for more. | The decision services of the model, else its top decisions |
| `--tests <file>` | The test cases. | `<name>.tests.yaml` next to the model |
| `--no-tests` | Do not run test cases. | |
| `--now <time>` | The time for `now()` and `today()` in the test cases, ISO text with a time zone offset. | `now` of the test file, else the time of the build |
| `--json` | The result as JSON: `ok`, `target`, `problems`, `outDir`, `name`, `packageVersion`, `decisions`, `files`, `tests`. | |

The exit codes are those of `--target apm`: `0` it worked, `1` the model has an error or a test case fails, `2` a
wrong command line (also a wrong `--name`, `--package-version` or `--now`). The function is `buildJsPackage` of
`@trohde/dmn`, or `buildTarget({ target: 'js', ... })` ([wizard-compiler.md](wizard-compiler.md)).

The service file `<name>.service.yaml` ([targets.md](targets.md#the-service-file)) can keep the settings:

```yaml
service: SCA check
version: 2.3.0
targets:
  js: { name: "@team/psd2-sca", description: The SCA check of PSD2 }
```

## The package

| File | What it is |
|---|---|
| `package.json` | The name, version and description, `"type": "module"`, and the entry points (`exports`, `types`). |
| `index.mjs` | The module: the model, and the functions below. |
| `index.d.mts` | The TypeScript types: the inputs and the results of each decision, the outcome, the options. |
| `runtime.mjs` | The DMN engine of DMN Workbench and its decider (`@trohde/dmn/runtime`), with no Node. MIT licence. |
| `README.md` | For people: how to use the package and how to build it again. |
| `examples/node.mjs` | A run with Node: a decision, and a case with an input left out. |
| `examples/browser.html` | A page that decides in the browser: the inputs as JSON, and a Decide button. |

The build writes only these files. Other files in the folder stay: `node_modules`, a `.gitignore`, files of your
own. In `package.json` the keys of your own stay (`repository`, `publishConfig`, `scripts` …). The name, the
version and the description stay as you wrote them, unless an option or the service file gives them. A
`README.md` that you wrote stays too (the build warns). The same model and the same options give the same bytes.

Publish the folder to your registry with `npm publish`, or put it in a repository and install it from there.

## Use it

```js
import { decide, describe, identity } from 'psd2-sca-exemptions';

const outcome = decide(inputs, { now: '2026-12-11T10:00:00+01:00' });
if (outcome.status === 'decided') show(outcome.result, outcome.why);
else if (outcome.status === 'needs-input') ask(outcome.needs);
else fail(outcome.problems);
```

| Export | What it does |
|---|---|
| `decide(inputs, options)` | Makes a decision. TypeScript checks the inputs and gives the type of the result. |
| `decideJson(inputs, options)` | The same, for inputs that TypeScript does not check (the JSON of a form or a request), and for any decision of the model by its name, for example an input decision that the caller makes first. |
| `describe(name?)` | What a decision takes and gives: each input with its type, description and JSON Schema; the input decisions that the caller gives (`fromDecision`); each result with its question and allowed answers. Without a name: all decisions of the package. |
| `inputSchema(name?)` | The inputs of a decision as one JSON Schema object, for a form or a validator. |
| `check(cases, now?)` | Runs test cases (`{ name, inputs, expect }`) as `decide` runs them, and gives `total`, `passed`, `failed` and each case. |
| `decisions` | The decisions that the package makes. |
| `identity` | Where the package comes from: the model (name, namespace, version, SHA-256), each import, the service, the version of the engine and of `@trohde/dmn`. Keep it with each decision that you record. |
| `packageName`, `packageVersion` | The name and the version of the package. |

The options of `decide`:

| Option | What it does | Default |
|---|---|---|
| `decision` | The decision to make. | Needed only when the package makes more than one |
| `explain` | `none`: no reason. `brief`: one line for each result (`why`). `full`: every decision and every call (`trace`). | `brief` |
| `now` | The time for `now()` and `today()` in the model, ISO text with a time zone offset. `today()` is the date at that offset. Give it for a result that you must repeat later. | The time of the call |
| `allowMissing` | Decide also when inputs are missing: they are read as null. | `false` |

The outcome:

| Field | What it is |
|---|---|
| `decision` | The name of the decision. |
| `status` | `decided`, `needs-input` or `error`. |
| `result` | With `decided`: the value of each result decision, by its name. A decision of an imported model has the import name in front: `rates.Base rate`. |
| `why` | The reason in short lines: for each result, the rule that gave it and the notes of that rule. |
| `trace` | With `explain: 'full'`: every decision that was evaluated, and every call of a function. |
| `needs` | With `needs-input`: the inputs, and the fields of a structure, that have no value (`Request.amount`). Nothing is decided. |
| `problems` | Errors, and warnings such as an input that the decision does not use. An `error` has no `result`. |

An input that is left out is missing. `null` is a value: "does not apply". A value of the wrong type (`"yes"` for a
boolean) is an error. Text `"true"`, `"false"` and numeric text are taken for a boolean and a number, as in the
APM package.

### An input decision

A decision service can take the value of a decision of the model as an input (an input decision). The caller
gives that value. `describe` names the decision and its inputs in `fromDecision`, and the types say how to make
it:

```js
const total = decideJson({ Amount: 100, Rate: 2 }, { decision: 'Total' });
const price = decide({ Total: total.result.Total, Tier: 'Gold' });
```

## TypeScript

`index.d.mts` has an interface for the inputs and for the result of each decision, named after the decision:
"SCA check" gives `SCACheckInputs` and `SCACheckResult`. `Inputs` and `Results` map each decision name to them.

- An allowed value list of the model is a union type: `"Required" | "Not required" | "Must not be applied"`.
- A structure is an object type, a list is an `Array`, a date or a duration is text (the comment says the form).
- Each input is optional and can be `null`. Each field of a structure must be there, and can be `null`. Each item of a
  list can be `null` too: a model can give `[1, null]`.
- The description, the question and the allowed answers of the model are in the comments, so an editor shows them.

```ts
import { decide, type SCACheckInputs } from 'psd2-sca-exemptions';

const inputs: SCACheckInputs = { /* ... */ };
const out = decide(inputs);                 // out.result?.['Strong customer authentication'] is a union of the answers
decide(inputs, { decision: 'Nope' });       // error: the package does not make "Nope"
```

The types work with `"moduleResolution": "node16"`, `"nodenext"` and `"bundler"`.

## In a browser

`index.mjs` and `runtime.mjs` are ES modules with no Node and no network. A bundler (Vite, esbuild, webpack) takes
the package as any other. Without a bundler, load `index.mjs` with `<script type="module">` from a web server: a
browser does not load modules from a `file://` page. `examples/browser.html` shows it: serve the package folder
(`npx http-server`, or `python -m http.server`), then open `/examples/browser.html`.

`runtime.mjs` is about 210 KB (about 60 KB with gzip). `index.mjs` holds the model, so its size is the size of the
DMN file: for the PSD2 example about 215 KB (about 27 KB with gzip).

## Change the decision

Change the model in DMN Workbench, then build the folder again, with a new version. The README of the package has
the command, for example `npx @trohde/dmn build ../psd2-sca-exemptions.dmn --target js --out .`. Do not change
`index.mjs` or `runtime.mjs` by hand: the next build writes them again.
