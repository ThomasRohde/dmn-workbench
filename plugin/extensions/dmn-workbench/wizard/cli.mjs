#!/usr/bin/env node

// ../wizard/src/cli.ts
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { COMPILER_API_VERSION, buildBatchPackage, buildDecisionPackage, buildExcelWorkbook, buildJsPackage, buildPythonPackage, compileWizard, errorReport, formatProblems, junitReport, parseSidecarYaml, readOverrides, testModel, textReport } from "./compile.mjs";

// ../wizard/src/targets.ts
var TARGETS = [
  {
    name: "standard",
    from: "wizard",
    output: "file",
    evaluator: "engine",
    short: "a wizard: one HTML file for a browser, Teams or a SharePoint page",
    summary: "A wizard for a browser, a file, Teams, a SharePoint page."
  },
  {
    name: "confluence",
    from: "wizard",
    output: "file",
    evaluator: "engine",
    short: "a wizard for a Confluence Cloud page (the macro HTML Just Add+)",
    summary: 'A wizard for the HTML macro "HTML Just Add+" in a Confluence Cloud page (paste the whole file into the macro body). No Submit, no Print, but the button "Copy for Confluence".'
  },
  {
    name: "apm",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    short: "an APM package: a skill for an agent, with a script that decides",
    summary: "Not a wizard but an APM package (a folder) with one skill. The skill has a script that makes the decisions of the model with the engine: the same inputs give the same result."
  },
  {
    name: "js",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    short: "a JavaScript package with TypeScript types, for a program or a web page",
    summary: "Not a wizard but a JavaScript package (a folder) for a program or a web page: the decisions of the model with the engine, with TypeScript types. No server and no network."
  },
  {
    name: "batch",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    short: "a batch runner: decides each row of a CSV or JSON Lines file, compares versions",
    summary: "Not a wizard but a batch runner (a folder) for Node: it makes the decisions for each case of a file (JSON Lines, or CSV with a column map), and compares two versions of the model on the same cases."
  },
  {
    name: "python",
    from: "decisions",
    output: "folder",
    evaluator: "translated",
    short: "a Python module: one .py file, standard library only",
    summary: "Not a wizard but a Python module (a folder with one .py file, standard library only) that makes the decisions of the model. The build compares it with the engine on the test cases."
  },
  {
    name: "excel",
    from: "decisions",
    output: "file",
    evaluator: "translated",
    short: "an Excel workbook that decides each row with Python in Excel",
    summary: "Not a wizard but an Excel workbook (.xlsx) with Python in Excel: type the inputs of a case in a row, and a =PY cell gives the decision and the reason. No add-in. The build compares the Python code with the engine on the test cases."
  }
];
var DEFAULT_TARGET = "standard";
var targetNames = () => TARGETS.map((t) => t.name);
var findTarget = (name) => TARGETS.find((t) => t.name === name);
function quotedList(names, word = "or") {
  const q = names.map((n) => `"${n}"`);
  return q.length <= 1 ? q.join("") : `${q.slice(0, -1).join(", ")} ${word} ${q[q.length - 1]}`;
}
var BUILD_OPTIONS = [
  { name: "--out", alias: "-o", value: "<file>", targets: ["all"], test: true },
  { name: "--json", targets: ["all"], test: true },
  { name: "--target", value: "<where>", targets: ["all"] },
  { name: "--dmn", value: "<file>", targets: ["all"] },
  { name: "--sidecar", value: "<file>", targets: ["wizard"] },
  { name: "--no-sidecar", targets: ["wizard"] },
  { name: "--scripts", value: "<where>", targets: ["wizard"] },
  { name: "--script-base", value: "<addr>", targets: ["wizard"] },
  { name: "--built-at", value: "<value>", targets: ["wizard"] },
  { name: "--overrides", value: "<value>", targets: ["wizard"] },
  { name: "--name", value: "<name>", targets: ["decisions"] },
  { name: "--package-version", value: "<v>", targets: ["decisions"] },
  { name: "--description", value: "<text>", targets: ["apm", "js"] },
  { name: "--service", value: "<name>", targets: ["decisions"], test: true },
  { name: "--decision", value: "<name>", repeat: true, targets: ["decisions"], test: true },
  { name: "--tests", value: "<file>", targets: ["decisions"], test: true },
  { name: "--no-tests", targets: ["decisions"] },
  { name: "--now", value: "<time>", targets: ["decisions"], test: true },
  { name: "--reporter", value: "<form>", targets: [], test: true }
];
var findOption = (name) => BUILD_OPTIONS.find((o) => o.name === name || o.alias === name);
function optionFitsTarget(option, target) {
  return option.targets.some((t) => t === "all" || t === target.name || t === target.from);
}
function listTargets() {
  return TARGETS.map((t) => ({
    name: t.name,
    summary: t.summary,
    from: t.from,
    output: t.output,
    evaluator: t.evaluator,
    default: t.name === DEFAULT_TARGET,
    options: BUILD_OPTIONS.filter((o) => o.name !== "--target" && optionFitsTarget(o, t)).map((o) => o.name)
  }));
}
function whereAllowed(option) {
  const targets = TARGETS.filter((t) => optionFitsTarget(option, t)).map((t) => `--target ${t.name}`);
  const all = [...option.test ? ['"test"'] : [], ...targets];
  return all.length <= 1 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`;
}

// ../wizard/src/cli-help.ts
function wrap(text, width) {
  const lines = [];
  for (const word of text.split(" ")) {
    if (lines.length && lines[lines.length - 1].length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}
var TARGET_HELP = TARGETS.flatMap((t) => wrap(`"${t.name}"${t.name === DEFAULT_TARGET ? " (default)" : ""}: ${t.summary.charAt(0).toLowerCase()}${t.summary.slice(1)}`, 88)).map((line, i) => `${i === 0 ? "  --target <where>       " : " ".repeat(25)}${line}`).join("\n");
var REFERENCE = "https://github.com/ThomasRohde/dmn-workbench/blob/main/docs";
var OVERVIEW = `dmn makes a DMN decision model (.dmn) into a wizard for people (one HTML file), or into a package that makes
the decisions for a program or an agent (APM skill, JavaScript, batch runner, Python, Excel). It also checks a
model and runs its test cases. The npm package is @trohde/dmn.

Usage: dmn <command> <model.dmn> [options]

Commands:
  build <model.dmn>      Build a wizard (default) or, with --target <where>, a package. See "dmn help build".
  check <model.dmn>      Check the model and the sidecar of its wizard. Write nothing.
  test <model.dmn>       Run the test cases of the model (<name>.tests.yaml).
  targets                List the targets of "build", with their options.
  help [<topic>]         Show the help of a command or a topic.

Targets of build (--target <where>):
${TARGETS.map((t) => `  ${(t.name + (t.name === DEFAULT_TARGET ? " (default)" : "")).padEnd(21)}${t.short}`).join("\n")}

Files next to the model (all optional, all YAML):
  <name>.wizard.yaml     The sidecar: the words, the order and the look of the wizard.    dmn help sidecar
  <name>.tests.yaml      The test cases: inputs and expected results.                     dmn help tests
  <name>.service.yaml    What a package offers, its version and names.                    dmn help service

Start here:
  dmn check model.dmn                        Is the model valid? Which wizard does it give?
  dmn build model.dmn                        Write model.wizard.html. Open it in a browser.
  dmn test model.dmn                         Run the test cases in model.tests.yaml.
  dmn build model.dmn --target apm           Write model-apm/, a skill for an agent with a script that decides.

There is no "decide" command: a package decides. To decide one case, see "dmn help decide".

Help: dmn help build | check | test | targets | sidecar | tests | service | decide | all, or a target: dmn help excel
Exit code: 0 it worked; 1 the model, a file or a test case has an error; 2 a wrong command line or no such file.`;
var BUILD_HELP = `Usage: dmn build <model.dmn | sidecar.yaml> [options]

Builds from a DMN model. With no --target, it builds a wizard: one HTML file that asks for the inputs of the model
and shows the decision with the reasons. With --target, it builds a package that makes the decisions for a program
or an agent. A build checks the model first. A package build also runs the test cases (<name>.tests.yaml): each
case must pass, or the build writes nothing. A test file with no cases also stops the build (use --no-tests).

Examples:
  dmn build model.dmn                         model.wizard.html; it uses model.wizard.yaml when that file is there
  dmn build model.dmn --scripts external --script-base https://example.sharepoint.com/sites/team/SiteAssets/wizard/
                                              for SharePoint Online: upload model.wizard.html and the two .js files
                                              to that folder, with their names (each build gives new .js names)
  dmn build model.dmn --target confluence     for the Confluence macro "HTML Just Add+"
  dmn build model.dmn --target apm --service "Price check" --name price-check --package-version 1.2.0
  dmn build model.dmn --target python --now 2026-12-12T10:00:00Z
  dmn build model.dmn --target excel -o price-check.xlsx

The input:
  <model.dmn>      The DMN file. Its sidecar is <name>.wizard.yaml (or .yml) next to it, when that file exists.
                   With no sidecar, the wizard has a step for each input of the model, with the names of the model.
  <sidecar.yaml>   The sidecar. Its DMN file is "model.file" of the sidecar, in the same folder.

Options of a wizard (--target standard or confluence):
  --sidecar <file>       The sidecar, when it is not next to the model under the usual name.
  --no-sidecar           Do not use a sidecar, also when one is next to the model.
  --dmn <file>           The DMN file, when the input is a sidecar and the model is not next to it.
  -o, --out <file>       The HTML file to write. Default: <name>.wizard.html next to the input.
  --scripts <where>      "inline" (default): the scripts are in the HTML file. "external": the engine and the wizard
                         are two .js files next to the HTML file, for a host that forbids inline scripts. Their
                         names have a hash: dmn-wizard-engine.<hash>.js and dmn-wizard-runtime.<hash>.js.
  --script-base <addr>   With --scripts external: the address of the folder that will hold the two .js files, for
                         example https://example.sharepoint.com/sites/team/SiteAssets/wizard/ , or a placeholder
                         such as __SCRIPT_BASE__.
${TARGET_HELP}
  --built-at <value>     The build time in the file. "inputs" (default): the newest change time of the model and
                         the sidecar, so the same files give the same bytes. "now", "none", or a text of your own.
  --overrides <value>    Values to put on the sidecar for this build: a JSON or YAML file, or JSON text that starts
                         with "{". A map is merged key by key, null removes a key, every other value replaces.
  --json                 Print the result as JSON (for a script). A wizard: ok, mode, problems, outPath, bytes,
                         scripts. --target apm, js, batch, python and excel: ok, target, problems, outDir, name,
                         packageVersion, decisions, files, tests (python and excel: also checked, the check against
                         the engine).

Options of a package (--target apm, js, batch, python and excel):
  -o, --out <folder>     The package folder. Default: <file>-apm, <file>-js, <file>-batch or <file>-python next to
                         the model, where <file> is the file name of the model (not --name). excel: the workbook
                         (.xlsx), default <file>.xlsx next to the model.
  --name <name>          The name of the package. apm: the name of the package and of the skill (small letters,
                         digits, hyphens). js: the npm name, also with a scope (@team/price-check). batch: small
                         letters, digits and - . _. python and excel: the name of the module (small letters, digits
                         and _, for example price_check). Default: from the service file, else from the file name of the model
                         (loan-check.dmn gives loan-check; python and excel: loan_check).
  --package-version <v>  The version in apm.yml, package.json, model/manifest.json or the module. Default: "version"
                         of the service file, else the version in the file that is there, else 1.0.0.
  --description <text>   The description in apm.yml or package.json. Default: from the service file, else from
                         the model.
  --service <name>       The decision service that the package offers (one). Default: "service" of the service file.
  --decision <name>      A decision or decision service that the package offers. Give it again for more. Default:
                         the decision services of the model, else its top decisions.
  --tests <file>         The test cases. Default: <name>.tests.yaml next to the model. All must pass. python and
                         excel: the build also runs them in Python (python3, python or py; or DMN_PYTHON) and
                         stops when a result is not the result of the engine.
  --no-tests             No test cases in the package (python and excel: no check against the engine).
  --now <time>           The time for now() and today() in the test cases, as ISO text with a time zone offset
                         (2026-12-09T10:00:00Z or 2026-12-09T10:00:00+01:00; today() is the date at that offset).
                         Default: "now" in the test file, else the time of the build. The APM package keeps a given
                         time for "decide.mjs check".

The service file <name>.service.yaml keeps --service, --package-version and the names: "dmn help service".
The format of the test cases: "dmn help tests". Decide with a package that you built: "dmn help decide".
More about one target (what it writes, what it needs, how to use it): "dmn help <target>", for example
"dmn help batch" (a CSV file needs a column map) or "dmn help excel" (it needs Python in Excel).

An option value can also be given as --option=value. After --, every argument is the input file.
Exit code: 0 it worked; 1 the model or the sidecar has an error, a test case fails, or the test file has no test
cases; 2 a wrong command line or a file that does not exist.`;
var CHECK_HELP = `Usage: dmn check <model.dmn | sidecar.yaml> [options]

Checks the model and the sidecar of its wizard, and writes nothing. Each problem has the file, the line, the key
and what is wrong. A key that the sidecar does not know is a warning that lists the keys that are known there.

"check" is for the wizard. For a package, "dmn build --target <where>" checks the model and runs its test cases,
and "dmn test" runs the test cases alone.

Options: --sidecar <file>, --no-sidecar, --dmn <file>, --target standard or confluence, --scripts, --script-base,
--overrides and --json, as for a wizard in "dmn help build".

Examples:
  dmn check model.dmn                  the model, and model.wizard.yaml when it is there
  dmn check model.wizard.yaml          the sidecar and its model ("model.file")
  dmn check model.dmn --json           ok, mode and problems as JSON

Exit code: 0 valid (warnings can be there); 1 an error; 2 a wrong command line or a file that does not exist.`;
var TEST_HELP = `Usage: dmn test <model.dmn> [options]

Runs the test cases of the model: <name>.tests.yaml next to it. Each case gives its inputs to the model and
compares the results with its expected values. The format of the file: "dmn help tests".

Options of test:
  --tests <file>         The test cases. Default: <name>.tests.yaml next to the model.
  --reporter <form>      "text" (default), "json", or "junit" (JUnit XML, for a CI system).
  --json                 The same as --reporter json. The fields: ok, model, tests, total, passed, failed, skipped,
                         cases.
  -o, --out <file>       Write the report to this file, not to the screen.
  --now <time>           The time for now() and today() in the model, as ISO text with a time zone offset
                         (2026-12-12T10:00:00Z). It wins over "now" in the test file. Default: "now" in the test
                         file, else the time of the run.
  --service <name>       Run the cases as this decision service. Default: "service" of the service file.
  --decision <name>      Run the cases as these decisions. Give it again for more.
  The cases run as the packages of --target apm, js and batch run them, with the same service or decisions: a case
  where the script gives an error fails, and a case with no expected values is skipped.

Examples:
  dmn test model.dmn
  dmn test model.dmn --reporter junit -o reports/junit.xml
  dmn test model.dmn --now 2026-12-12T10:00:00Z

Exit code: 0 each case passes; 1 a case fails, or the test file has an error or no test cases; 2 there is no test
file, or a wrong command line.`;
var TARGETS_HELP = `Usage: dmn targets [--json]

Lists the targets of "dmn build --target <where>": what each one builds, and the options that it takes.
--json: ok, apiVersion, version, and targets with name, summary, from, output, evaluator, default and options.`;
var SIDECAR_HELP = `The sidecar: <name>.wizard.yaml next to the model (YAML). It sets the words, the order and the look of the
wizard. It has no rules: the model has all the logic. Each key is optional. With no sidecar, the wizard has a step
for each input of the model, with the names of the model.

An example, for a model with the inputs "Claim" (a structure with the fields amount, category, receipt attached and
expense date) and "Employee level" (a text). "dmn check" gives a problem for a name that is not in the model.

  model:
    file: expense-approval.dmn        # the DMN file, in the same folder
    decision: Expense decision        # the decision that the wizard answers (default: the top decision)
  presentation:
    title: Expense check              # the title of the page (default: the name of the model)
    intro: Check your claim before you send it.
  steps:                              # the pages, in this order; an input that is not here comes after them
    - input: Claim                    # an input data element of the model, by its name
      title: Your expense
      only: [amount]                  # the fields of the input on this page (default: all of them)
      fields:                         # by field name: label, help, tip, unit, placeholder, widget, choices
        amount: {label: How much did you spend?, unit: EUR}
    - input: Claim
      title: The details
      only: [category, receipt attached, expense date]
      fields:
        receipt attached: {label: Do you have a receipt?}
    - input: Employee level
      title: Your job
      fields:
        value: {label: What is your job level?}   # an input with no fields has the one field "value"
  look:
    layout: focus                     # one step at a time, large; others: card (default), document
  results:
    title: Your answer
    values:                           # by result value, as the decision gives it; tone: positive, caution,
                                      # negative or neutral. "dmn check" warns of a value that it does not give.
      Approved: {tone: positive, title: The claim can be paid}
      Rejected: {tone: negative, title: The claim cannot be paid}
      Manager review: {tone: caution, title: A manager must approve the claim}
  export:
    explicitActions: [print]          # a Print button on the result page

The keys of a form wizard:
  model                 file, decision, version
  presentation          title, intro, disclaimer, start, next, back, showResult, restart
  steps (a list)        input or inputs (a list), only, title, intro, tip, required, fields, blocks
  steps[].fields        by field path (address.city; "value" for an input with no fields): label, help, tip,
                        unit, placeholder, widget, display, choices, required, showIf. "help" is a text under
                        the field; "tip" is a "?" button next to the label that opens a short text.
  results               title, reasonsTitle, values, default, why, decisions, headline, format, fields
  record                title, sections (result, reasons, inputs, problems), note
  export                explicitActions (print, download-markdown, copy, submit, copy-confluence), submit
  navigation            style (tabs, columns, overview, outline, none), progress (steps, none)
  look                  layout (card, focus, document), help (inline, tips), theme, density, fields, logo, buttons
  labels, language, glossary, contentVersion, schemaVersion (1)

One question at a time: give each field a step of its own ("input" with "only: [<field>]") and set
"look: {layout: focus}".

Two modes. A form wizard ("mode: form", the default) works with each model: the steps are the inputs. A guided
wizard ("mode: guided") is only for a model with an intake decision that returns the next question; it has other
keys (model.intakeDecision, model.intakeInput, questions, results). Use form mode unless the model was made for it.

Check it: dmn check model.dmn. Then build it: dmn build model.dmn.
The full format: ${REFERENCE}/wizard-sidecar.md
JSON Schema for an editor: https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json`;
var TESTS_HELP = `The test file: <name>.tests.yaml next to the model (YAML). "dmn test <model.dmn>" runs it. A package build
("dmn build --target ...") runs it too: each case must pass, and a file with no cases stops the build.

An example, for a model with the inputs "Claim" (a structure) and "Employee level" (a text):

  model: expense-approval.dmn         # the DMN file (optional)
  now: 2026-12-12T10:00:00Z           # the time for now() and today() (optional; default: the time of the run)
  cases:
    - name: Junior, travel in the limit
      description: Why the case is there (optional).
      inputs:                         # a value for each input data element, by its name in the model
        Employee level: Junior
        Claim:                        # a structure: a map with the field names of its type
          amount: 120
          category: Travel
          receipt attached: true
          expense date: 2026-12-01    # a date as ISO text
      expect:                         # the expected result of each decision that the case checks, by name
        Expense decision: Approved
        Approval limit: 500
    - name: No receipt above 25
      inputs:
        Employee level: Senior
        Claim: {amount: 80, category: Meals, receipt attached: false, expense date: 2026-12-10}
      expect:
        Expense decision: Rejected

Rules:
  - The file has "cases", a list. A case has name, description, inputs and expect ("expected" is read too).
  - The names in inputs are the names of the input data elements; in expect, the names of the decisions.
  - An input that a case leaves out has no value (null). A name that is not an input of the model fails the case.
  - Only the decisions in expect are checked. A case with no expected values is skipped.
  - A number is compared at the decimals that you write: 1100.26 passes for 1100.2567; 1100 fails for 1100.4.
  - A text must be equal, with upper and lower case. Put a text that looks like a number, a date or true/false in
    quotes: "2026", "yes".
  - A list is a YAML list. An input or a decision of an imported model has a qualified name: rates.Customer.
  - "now" is ISO text with a time zone offset. "dmn test --now <time>" wins over it.

Run it:
  dmn test model.dmn                                       PASS or FAIL for each case, then the count
  dmn test model.dmn --reporter junit -o reports/junit.xml JUnit XML for a CI system

The full format: ${REFERENCE}/tests-file.md`;
var SERVICE_HELP = `The service file: <name>.service.yaml next to the model (YAML, optional). It keeps what a package build offers,
so that "dmn build model.dmn --target <where>" needs no other options. An option of the command line wins over it.

  service: Expense check              # the decision service that a package offers (as --service)
  version: 2.1.0                      # the version of the model (x.y.z): in the identity of each package,
                                      # in apm.yml and package.json, and in the record of a wizard
  targets:                            # the names of the packages (as --name and --description)
    apm: {name: expense-check, description: Decides if an expense claim is paid}
    js: {name: "@finance/expense-check", description: Decides if an expense claim is paid}
    batch: {name: expense-check}
    python: {name: expense_check}     # also the name of the module in the workbook of --target excel

It is read by: dmn build --target apm, js, batch, python and excel; dmn test ("service"); a wizard ("version" only).
A key that a build does not know gives a warning.
More: ${REFERENCE}/targets.md`;
var DECIDE_HELP = `There is no "dmn decide" command. To make a decision, build a package, then run it. Each package takes the
inputs as JSON, by the names of the input data elements of the model: a structure is an object with the field
names of its type, a date is "2026-12-01", a boolean is true or false.

  {"Employee level": "Senior", "Claim": {"amount": 1800, "category": "Travel", "receipt attached": true,
   "expense date": "2026-12-01"}}

  apm      dmn build model.dmn --target apm
           node model-apm/.apm/skills/<name>/scripts/decide.mjs decide inputs.json [--decision <name>] [--now <time>]
  python   dmn build model.dmn --target python
           python model-python/<name>.py decide inputs.json [--decision <name>] [--now <time>]
  js       dmn build model.dmn --target js
           import { decide } from './model-js/index.mjs'; decide(inputs, { decision, now })
  batch    dmn build model.dmn --target batch
           node model-batch/batch.mjs run cases.csv --map map.json --now <time>    (each row is a case)
  excel    dmn build model.dmn --target excel; open the workbook in Excel with Python in Excel (Microsoft 365),
           and type the inputs of a case in a row

The answer (apm and python print it as JSON; js returns it as an object; python's decide() gives it as a dict):

  {"decision": "Expense check", "status": "decided", "result": {"Expense decision": "Approved", "Approval limit": 1500},
   "why": ["Expense decision is \\"Approved\\". Rule 4 matched. ..."]}

  status "decided": "result" has a value for each result of the decision, "why" the reasons.
  status "needs-input": "needs" lists the missing inputs (name and JSON Schema): the agent asks for them.
  status "error": "problems" says what is wrong, for example a text for a number.
  Exit code of decide: apm 0 decided, 1 error, 4 needs input; python 0 decided, 1 needs input or error.

The script of each package has --help, and "describe" gives its inputs as JSON Schema. Leave out an input that
is not known: "decide" then does not decide. --allow-missing decides with the missing inputs as null: the status
is "decided" then, and a missing input can lead to a result that looks final. Use it only when a person says so.
--now <time> sets now() and today(): ISO text with a time zone offset, 2026-12-12T10:00:00Z. Give it when the
model uses the date of today.`;
var TARGET_NOTES = {
  standard: [
    "It writes <name>.wizard.html: one HTML file that asks for the inputs and shows the decision with the reasons. Open it in a browser, send it as a file, or put it on a Teams tab or a SharePoint page.",
    "For a host that forbids inline scripts (SharePoint Online): --scripts external --script-base <the address of the folder>. Upload the HTML file and the two .js files to that folder, with their names: each build gives the .js files new names.",
    'The words, the order and the look: "dmn help sidecar". Check it first: dmn check model.dmn.'
  ],
  confluence: [
    'It writes <name>.wizard.html. Paste the whole file into the body of the macro "HTML Just Add+" on a Confluence Cloud page. The user keeps the result with the button "Copy for Confluence".',
    'The words, the order and the look: "dmn help sidecar".'
  ],
  apm: [
    "It writes the folder <file>-apm: apm.yml, and a skill in .apm/skills/<name>/ with SKILL.md and scripts/decide.mjs (Node 18 or later). SKILL.md tells an agent how to use the script.",
    'Decide a case: node <folder>/.apm/skills/<name>/scripts/decide.mjs decide inputs.json. "describe" gives the inputs as JSON Schema, with an example. See "dmn help decide".'
  ],
  js: [
    "It writes the folder <file>-js: index.mjs, index.d.mts (the types, with the names of the inputs and their fields), README.md and examples/. Node 18 or later, or a browser. No network.",
    'Use it: npm install ./<file>-js and import { decide } from "<name>"; or import the file: import { decide } from "./<file>-js/index.mjs". See "dmn help decide".'
  ],
  batch: [
    'It writes the folder <file>-batch with batch.mjs (Node 18 or later). "node <folder>/batch.mjs --help" gives all of it.',
    'run <cases>: decides each case of a JSON Lines file (.jsonl) or a CSV file. A CSV file needs a column map (--map): "node <folder>/batch.mjs map" gives one to start from, with the names of the model; change them to your columns. A cell text that is not the value of the model (yes, no, a code) takes "values" in the map, for example {"column": "Job", "values": {"EMP": "Employed"}}.',
    "compare <other folder> <cases>: runs the cases with two versions of the model and shows each case that changed. Exit code 1 means that a result changed."
  ],
  python: [
    'It writes the folder <file>-python with one file, <name>.py: Python 3.9 or later, standard library only. The name: --name, else "targets.python.name" of the service file, else the file name of the model with _ (loan-check.dmn gives loan_check).',
    'Use it: python <name>.py decide inputs.json; or import it and call decide(inputs), which gives a dict with status, result and why. See "dmn help decide".',
    "The build runs the test cases in Python and in the engine, and stops when a result is not the same. It needs Python on the computer of the build (python3, python or py; or DMN_PYTHON)."
  ],
  excel: [
    "It writes <file>.xlsx. On the sheet of cases, type the inputs of a case in a row: a =PY cell in the column Status gives the decision, and the next columns the results and the reason. The sheet About tells the user how to use it.",
    "It needs Excel with Python in Excel (Microsoft 365). No add-in. Python in Excel calculates in the Microsoft cloud: use it only for data that your organisation allows there. Where sensitivity labels are used, Excel calculates =PY cells only when the workbook has a label.",
    "The build runs the test cases in Python and in the engine, and stops when a result is not the same. It needs Python on the computer of the build (python3, python or py; or DMN_PYTHON)."
  ]
};
function targetHelp(t) {
  const options = BUILD_OPTIONS.filter((o) => o.targets.includes("all") || o.targets.includes(t.from === "wizard" ? "wizard" : "decisions") || o.targets.includes(t.name)).map((o) => o.name).filter((n) => n !== "--target");
  const build = t.name === DEFAULT_TARGET ? "dmn build model.dmn" : `dmn build model.dmn --target ${t.name}`;
  return [
    ...wrap(`--target ${t.name}${t.name === DEFAULT_TARGET ? " (the default)" : ""}: ${t.summary}`, 112),
    "",
    `Build: ${build}`,
    "",
    ...(TARGET_NOTES[t.name] ?? []).flatMap((note) => [...wrap(note, 112), ""]),
    ...wrap(`The options: ${options.join(", ")}. What each one does: "dmn help build".`, 112)
  ].join("\n");
}
var COMMAND_HELP = { build: BUILD_HELP, check: CHECK_HELP, test: TEST_HELP, targets: TARGETS_HELP };
var TOPIC_HELP = { sidecar: SIDECAR_HELP, tests: TESTS_HELP, service: SERVICE_HELP, decide: DECIDE_HELP };
var SAME_AS = { wizard: "sidecar", "wizard.yaml": "sidecar", yaml: "sidecar", "tests.yaml": "tests", "test-cases": "tests", cases: "tests", "service.yaml": "service", run: "decide", package: "decide", packages: "decide" };
var ALL_HELP = [OVERVIEW, ...Object.values(COMMAND_HELP), ...Object.values(TOPIC_HELP), ...TARGETS.map(targetHelp)].join(`

${"-".repeat(100)}

`);
var USAGE = [BUILD_HELP, CHECK_HELP, TEST_HELP, TARGETS_HELP].join("\n\n");
var HELP_NAMES = ["build", "check", "test", "targets", "sidecar", "tests", "service", "decide", "all"];
function helpOf(name) {
  if (name === void 0) return OVERVIEW;
  const key = name.toLowerCase();
  if (key === "all") return ALL_HELP;
  const target = findTarget(key);
  return COMMAND_HELP[key] ?? TOPIC_HELP[key] ?? (SAME_AS[key] ? TOPIC_HELP[SAME_AS[key]] : void 0) ?? (target ? targetHelp(target) : void 0);
}

// ../wizard/src/version.ts
var WIZARD_VERSION = "1.27.1";

// ../wizard/src/cli.ts
var VALUE_OPTIONS = BUILD_OPTIONS.filter((o) => o.value).flatMap((o) => o.alias ? [o.name, o.alias] : [o.name]);
var FLAGS = [...BUILD_OPTIONS.filter((o) => !o.value).map((o) => o.name), "-h", "--help"];
var COMMAND_LINE = /* @__PURE__ */ new Set(["name", "version", "now", "decision", "service", "out"]);
async function runCli(argv, io = { out: (t) => console.log(t), err: (t) => console.error(t) }) {
  try {
    return await runCommand(argv, io);
  } catch (e) {
    const message = `${e?.message ?? String(e)}`.split("\n")[0];
    if (argv.includes("--json")) io.out(JSON.stringify({ ok: false, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, problems: [{ severity: "error", path: "", message }] }, null, 2));
    else io.err(`dmn stopped: ${message}`);
    return 1;
  }
}
var COMMANDS = ["build", "check", "test", "targets", "help"];
var DECIDE = 'A package that you build makes the decisions: see "dmn help decide".';
var INSTEAD = {
  decide: DECIDE,
  run: DECIDE,
  eval: DECIDE,
  evaluate: DECIDE,
  validate: 'To check a model and its sidecar, use "dmn check <model.dmn>".',
  lint: 'To check a model and its sidecar, use "dmn check <model.dmn>".',
  verify: 'To check a model and its sidecar, use "dmn check <model.dmn>". To run its test cases, use "dmn test <model.dmn>".',
  compile: 'To build a wizard or a package, use "dmn build <model.dmn>" (with --target <where> for a package).',
  export: 'To build a package, use "dmn build <model.dmn> --target <where>". "dmn targets" lists the targets.',
  init: 'dmn does not write a first sidecar or test file. "dmn help sidecar" and "dmn help tests" give the formats with an example to copy.',
  new: 'dmn does not write a first sidecar or test file. "dmn help sidecar" and "dmn help tests" give the formats with an example to copy.',
  sidecar: 'The format of the sidecar (<name>.wizard.yaml), with an example: "dmn help sidecar".',
  wizard: 'To build the wizard, use "dmn build <model.dmn>". The format of its sidecar: "dmn help sidecar".',
  tests: 'To run the test cases, use "dmn test <model.dmn>". The format of the test file: "dmn help tests".',
  service: 'The format of the service file (<name>.service.yaml): "dmn help service".',
  list: 'To list the targets of "build", use "dmn targets".'
};
var optionsEnd = (argv) => argv.includes("--") ? argv.indexOf("--") : argv.length;
async function runCommand(argv, io) {
  const command = argv[0];
  const usage = (message) => {
    io.err(`${message}
${COMMANDS.includes(command) && command !== "help" ? `Run "dmn help ${command}" for the options of "${command}".` : 'Run "dmn help" for the commands.'}`);
    return 2;
  };
  if (command === "help" || command === "--help" || command === "-h") {
    const name = argv[1];
    const text = helpOf(name);
    if (text === void 0) {
      io.err(`There is no help for "${name}". The help: dmn help ${HELP_NAMES.join(" | ")}, or a target: ${targetNames().join(", ")}.`);
      return 2;
    }
    io.out(text);
    return 0;
  }
  if (command === "--version" || command === "-v" || command === "version") {
    io.out(`dmn ${WIZARD_VERSION} (compiler API ${COMPILER_API_VERSION})`);
    return 0;
  }
  if (command === void 0) {
    io.err(`Give a command.

${OVERVIEW}`);
    return 2;
  }
  if (!COMMANDS.includes(command)) {
    const instead = INSTEAD[command.toLowerCase()];
    return usage(`There is no command "${command}". The commands: build, check, test, targets and help.${instead ? ` ${instead}` : ""}`);
  }
  if (argv.slice(1, optionsEnd(argv)).some((a) => a === "-h" || a === "--help")) {
    io.out(helpOf(command));
    return 0;
  }
  if (command === "targets") return runTargets(argv.slice(1), io, usage);
  let input;
  const options = {};
  const given = [];
  const decisions = [];
  let noSidecar = false;
  let noTests = false;
  let json = false;
  const isOption = (v) => VALUE_OPTIONS.includes(v) || FLAGS.includes(v) || /^--[a-z-]+=/.test(v);
  let rest = false;
  for (let i = 1; i < argv.length; i++) {
    let a = argv[i];
    let inline;
    const eq = !rest && /^(--[a-z-]+)=([\s\S]*)$/.exec(a);
    if (eq) {
      a = eq[1];
      inline = eq[2];
    }
    if (!rest && a === "--") {
      rest = true;
      continue;
    }
    if (!rest && VALUE_OPTIONS.includes(a)) {
      const value = inline ?? argv[++i];
      if (value === void 0 || inline === void 0 && isOption(value)) return usage(`The option ${a} needs a value.`);
      if (a === "--decision") decisions.push(value);
      else options[a === "-o" ? "--out" : a] = value;
      given.push(a === "-o" ? "--out" : a);
    } else if (!rest && inline !== void 0) return usage(`The option ${a} takes no value.`);
    else if (rest) {
      if (input === void 0) input = a;
      else return usage(`Give one input file. "${a}" is one too many.`);
    } else if (a === "--no-sidecar") {
      noSidecar = true;
      given.push(a);
    } else if (a === "--no-tests") {
      noTests = true;
      given.push(a);
    } else if (a === "--json") {
      json = true;
      given.push(a);
    } else if (a.startsWith("-")) return usage(`Unknown option "${a}".`);
    else if (input === void 0) input = a;
    else return usage(`Give one input file. "${a}" is one too many.`);
  }
  if (!input) return usage(command === "test" ? "Give the DMN file." : "Give the DMN file or the sidecar file.");
  if (!existsSync(input)) return usage(`The file "${input}" does not exist.`);
  if (command === "test") {
    const wrong2 = given.find((o) => !findOption(o)?.test);
    if (wrong2) return usage(`${wrong2} is not an option of "test".`);
    if (json && options["--reporter"] !== void 0) return usage("Give --json or --reporter, not both: --json is --reporter json.");
    if (options["--out"] !== void 0 && existsSync(options["--out"]) && statSync(options["--out"]).isDirectory()) return usage(`--out "${options["--out"]}" is a folder. Give a file for the report.`);
    if (options["--service"] !== void 0 && decisions.length) return usage("Give --service or --decision, not both: --service is one decision service.");
    return runTests(input, options, decisions, json, io, usage);
  }
  const target = findTarget(options["--target"] ?? DEFAULT_TARGET);
  if (!target) return usage(`--target must be ${quotedList(targetNames())}, not "${options["--target"]}".`);
  const wrong = given.find((o) => !optionFitsTarget(findOption(o), target));
  if (wrong) {
    const option = findOption(wrong);
    const forAWizard = target.from !== "wizard" && option.targets.includes("wizard");
    return usage(forAWizard ? `${wrong} is not for --target ${target.name}: the package has no wizard.` : `${wrong} is only for ${whereAllowed(option)}.`);
  }
  if (target.from === "decisions") {
    if (command === "check") return usage(`"check" is for a wizard. For --target ${target.name}, use "build" (it checks the model and runs the tests) or "test".`);
    if (noTests && options["--tests"] !== void 0) return usage("Give --tests or --no-tests, not both.");
    if (options["--service"] !== void 0 && decisions.length) return usage("Give --service or --decision, not both: --service is one decision service.");
    return runDecisionTarget(target.name, input, options, decisions, noTests, json, io, usage);
  }
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (!isModel && (options["--sidecar"] || noSidecar)) return usage("The input is a sidecar already: --sidecar and --no-sidecar are for a DMN file.");
  if (isModel && options["--dmn"]) return usage("The input is a DMN file already: --dmn is for a sidecar.");
  if (noSidecar && options["--sidecar"]) return usage("Give --sidecar or --no-sidecar, not both.");
  if (options["--script-base"] !== void 0 && options["--scripts"] !== "external") return usage("--script-base is only for --scripts external.");
  if (options["--target"] === "confluence" && options["--scripts"] === "external") return usage("--target confluence has its scripts inline: leave out --scripts external.");
  const base = input.replace(/(\.wizard)?\.(ya?ml|dmn|xml)$/i, "");
  const files = {};
  if (isModel) {
    files.dmnPath = input;
    const sidecar = noSidecar ? void 0 : options["--sidecar"] ?? [`${base}.wizard.yaml`, `${base}.wizard.yml`].find((p) => existsSync(p));
    if (sidecar !== void 0) {
      if (!existsSync(sidecar)) return usage(`The sidecar file "${sidecar}" does not exist.`);
      files.sidecarPath = sidecar;
    }
  } else {
    files.sidecarPath = input;
    if (options["--dmn"] !== void 0) files.dmnPath = options["--dmn"];
  }
  if (options["--overrides"] !== void 0) {
    const read = readOverrides(options["--overrides"]);
    if (read.error) return usage(read.error);
    files.sidecarOverrides = read.overrides;
  }
  if (options["--scripts"] !== void 0) files.scripts = options["--scripts"];
  if (options["--script-base"] !== void 0) files.scriptBaseUrl = options["--script-base"];
  if (options["--target"] !== void 0) files.target = options["--target"];
  if (options["--built-at"] !== void 0) files.builtAt = options["--built-at"];
  const check = command === "check";
  if (!check) files.outPath = options["--out"] ?? `${base}.wizard.html`;
  else if (options["--out"] !== void 0) return usage('"check" writes nothing: --out is for "build".');
  if (files.outPath && existsSync(files.outPath) && statSync(files.outPath).isDirectory()) return usage(`--out "${files.outPath}" is a folder. Give a file for the wizard, for example ${basename(base)}.wizard.html.`);
  const result = await compileWizard(files);
  const shown = basename(files.sidecarPath ?? input);
  if (json) {
    io.out(JSON.stringify({
      ok: result.ok,
      apiVersion: COMPILER_API_VERSION,
      version: WIZARD_VERSION,
      mode: result.mode,
      problems: result.problems,
      ...result.outPath ? { outPath: result.outPath, bytes: result.bytes } : {},
      ...result.scripts && !check ? { scripts: result.scripts.map(({ role, name, url, path, bytes }) => ({ role, name, url, path, bytes })) } : {}
    }, null, 2));
    return result.ok ? 0 : 1;
  }
  const problems = result.problems.filter((p, i) => result.problems.findIndex((q) => q.severity === p.severity && q.path === p.path && q.message === p.message) === i);
  if (problems.length) io.err(formatProblems(problems, shown));
  if (!result.ok) {
    const n = problems.filter((p) => p.severity === "error").length;
    io.err(`
${check ? "Not valid" : "Not built"}: ${n} error${n === 1 ? "" : "s"}.`);
    return 1;
  }
  const kind = result.mode === "guided" ? "guided wizard (the model chooses each question)" : "form wizard (it asks for the inputs, then shows the decision)";
  const plain = files.sidecarPath === void 0 && !noSidecar ? `It has no sidecar, so it shows the names of the model. For your own words, order and look, write ${basename(base)}.wizard.yaml: see "dmn help sidecar".` : "";
  const found = isModel && files.sidecarPath !== void 0 ? basename(files.sidecarPath) : void 0;
  if (check) io.out(`OK: ${shown}${found ? ` (the sidecar of ${basename(input)})` : ""} is a valid ${kind}.${plain ? ` ${plain}` : ""}`);
  else {
    io.out(`Wrote ${result.outPath} (${Math.round((result.bytes ?? 0) / 1024)} KB, ${result.mode} wizard${found ? `, with the sidecar ${found}` : ""}).${plain ? ` ${plain}` : ""}`);
    for (const file of result.scripts ?? []) io.out(`Wrote ${file.path} (${Math.round(file.bytes / 1024)} KB, the ${file.role} script). The HTML file loads it from ${file.url}`);
  }
  return 0;
}
function modelOfSidecar(sidecar, dmn) {
  if (dmn !== void 0) return dmn;
  const data = parseSidecarYaml(readFileSync(sidecar, "utf8")).data;
  const named = typeof data?.model?.file === "string" ? data.model.file : void 0;
  if (!named) return { error: `The sidecar "${sidecar}" does not name its DMN file ("model.file"). Give the DMN file.` };
  return resolve(dirname(sidecar), basename(named.trim()));
}
async function runDecisionTarget(target, input, options, decisions, noTests, json, io, usage) {
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (isModel && options["--dmn"]) return usage("The input is a DMN file already: --dmn is for a sidecar.");
  const dmnPath = isModel ? input : modelOfSidecar(input, options["--dmn"]);
  if (typeof dmnPath !== "string") return usage(dmnPath.error);
  if (!existsSync(dmnPath)) return usage(`The DMN file "${dmnPath}" does not exist.`);
  if (options["--tests"] !== void 0 && !existsSync(options["--tests"])) return usage(`The test file "${options["--tests"]}" does not exist.`);
  const build = target === "js" ? buildJsPackage : target === "batch" ? buildBatchPackage : target === "python" ? buildPythonPackage : target === "excel" ? buildExcelWorkbook : buildDecisionPackage;
  const result = await build({
    dmnPath,
    ...options["--out"] !== void 0 ? target === "excel" ? { outFile: options["--out"] } : { outDir: options["--out"] } : {},
    ...options["--name"] !== void 0 ? { name: options["--name"] } : {},
    ...options["--package-version"] !== void 0 ? { version: options["--package-version"] } : {},
    ...options["--description"] !== void 0 ? { description: options["--description"] } : {},
    ...noTests ? { tests: false } : options["--tests"] !== void 0 ? { tests: options["--tests"] } : {},
    ...options["--now"] !== void 0 ? { now: options["--now"] } : {},
    ...decisions.length ? { decisions } : {},
    ...options["--service"] !== void 0 ? { service: options["--service"] } : {}
  });
  const code = result.ok ? 0 : result.problems.some((p) => p.severity === "error" && COMMAND_LINE.has(p.path)) ? 2 : 1;
  if (json) {
    io.out(JSON.stringify({ ok: result.ok, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, target, problems: result.problems, ...result.ok ? { outDir: result.outDir, name: result.name, packageVersion: result.version, decisions: result.decisions, files: result.files } : {}, ...result.tests ? { tests: result.tests } : {}, ...result.checked ? { checked: result.checked } : {} }, null, 2));
    return code;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, basename(dmnPath)));
  if (!result.ok) {
    io.err("\nNot built.");
    return code;
  }
  const skipped = result.tests?.skipped ? ` (${result.tests.skipped} with no expected values)` : "";
  const tests = result.tests ? `, ${result.tests.passed} of ${result.tests.total} test cases pass${skipped}` : noTests ? ", no test cases: --no-tests" : `, no test cases: add ${basename(dmnPath).replace(/\.(dmn|xml)$/i, "")}.tests.yaml to check the decisions, see "dmn help tests"`;
  const made = (result.decisions ?? []).map((d) => `"${d}"`).join(", ");
  if (target === "js") {
    io.out(`Wrote the JavaScript package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve(result.outDir ?? "", "examples", "node.mjs")}"`);
    return 0;
  }
  const checked = result.checked ? ` The build compared it with the engine: ${result.checked.calls} calls in Python ${result.checked.python}, all the same.` : "";
  if (target === "python") {
    io.out(`Wrote the Python module ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).${checked}`);
    io.out(`It makes: ${made}. Try it: python "${resolve(result.outDir ?? "", `${result.name}.py`)}" --help`);
    io.out(`Decide a case: python "${resolve(result.outDir ?? "", `${result.name}.py`)}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
    return 0;
  }
  if (target === "excel") {
    io.out(`Wrote the Excel workbook ${resolve(result.outDir ?? "", result.files?.[0]?.path ?? "")} (${Math.round((result.files?.[0]?.bytes ?? 0) / 1024)} KB${tests}).${checked}`);
    io.out(`It makes: ${made}. Open it in Excel with Python in Excel: a =PY cell in the column Status of each row makes the decision.`);
    return 0;
  }
  if (target === "batch") {
    io.out(`Wrote the batch runner ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve(result.outDir ?? "", "batch.mjs")}" --help`);
    return 0;
  }
  io.out(`Wrote the APM package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
  const script = resolve(result.outDir ?? "", ".apm", "skills", result.name ?? "", "scripts", "decide.mjs");
  io.out(`The skill makes: ${made}. Try it: node "${script}" describe`);
  io.out(`Decide a case: node "${script}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
  return 0;
}
function runTargets(args, io, usage) {
  const wrong = args.find((a) => a !== "--json");
  if (wrong) return usage(`"targets" takes only --json, not "${wrong}".`);
  const list = listTargets();
  if (args.includes("--json")) {
    io.out(JSON.stringify({ ok: true, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, targets: list }, null, 2));
    return 0;
  }
  const lines = list.flatMap((t) => [
    `${t.name}${t.name === DEFAULT_TARGET ? " (default)" : ""}: from the ${t.from === "wizard" ? "model and its sidecar" : "decisions of the model"}, writes a ${t.output}`,
    ...wrap(t.summary, 100).map((l) => `  ${l}`),
    ...t.options.length ? wrap(`Options: ${t.options.join(", ")}`, 100).map((l) => `  ${l}`) : []
  ]);
  io.out(lines.join("\n"));
  return 0;
}
function runTests(input, options, decisions, json, io, usage) {
  if (!/\.(dmn|xml)$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn).`);
  const reporter = json ? "json" : options["--reporter"] ?? "text";
  if (reporter !== "text" && reporter !== "json" && reporter !== "junit") return usage(`--reporter must be "text", "json" or "junit", not "${reporter}".`);
  if (options["--tests"] !== void 0 && !existsSync(options["--tests"])) return usage(`The test file "${options["--tests"]}" does not exist.`);
  const result = testModel({
    dmnPath: input,
    ...options["--tests"] !== void 0 ? { testsPath: options["--tests"] } : {},
    ...options["--now"] !== void 0 ? { now: options["--now"] } : {},
    ...options["--service"] !== void 0 ? { service: options["--service"] } : {},
    ...decisions.length ? { decisions } : {}
  });
  const code = result.problems.some((p) => p.severity === "error" && (p.path === "now" || p.path === "service" || p.path === "decision" || /^There is no test file/.test(p.message))) ? 2 : 1;
  if (!result.outcome) {
    if (options["--out"] !== void 0) {
      mkdirSync(dirname(resolve(options["--out"])), { recursive: true });
      writeFileSync(options["--out"], errorReport(reporter, result.problems, basename(input)), "utf8");
    }
    if (reporter === "json" && options["--out"] === void 0) io.out(JSON.stringify({ ok: false, problems: result.problems }, null, 2));
    else io.err(`${formatProblems(result.problems, basename(input))}

The tests did not run.${options["--out"] !== void 0 ? ` Wrote the error to ${resolve(options["--out"])}.` : ""}`);
    return code;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, basename(input)));
  const report = reporter === "junit" ? junitReport(result, basename(input)) : reporter === "json" ? JSON.stringify({ ok: result.ok, model: result.model, ...result.service !== void 0 ? { service: result.service } : {}, tests: result.testsPath, ...result.now ? { now: result.now } : {}, ...result.outcome }, null, 2) : textReport(result);
  if (options["--out"] !== void 0) {
    mkdirSync(dirname(resolve(options["--out"])), { recursive: true });
    writeFileSync(options["--out"], report.endsWith("\n") ? report : report + "\n", "utf8");
    io.out(`${result.outcome.passed} of ${result.outcome.total} test cases pass${result.outcome.skipped ? ` (${result.outcome.skipped} with no expected values)` : ""}. Wrote ${resolve(options["--out"])}.`);
  } else io.out(report.replace(/\n$/, ""));
  return result.ok ? 0 : 1;
}

// ../wizard/src/cli-main.ts
process.exitCode = await runCli(process.argv.slice(2));
