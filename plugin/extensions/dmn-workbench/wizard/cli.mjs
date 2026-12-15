#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../wizard/src/cli.ts
import { existsSync as existsSync5, mkdirSync as mkdirSync3, readFileSync as readFileSync5, statSync as statSync5, writeFileSync as writeFileSync3 } from "node:fs";
import { basename as basename5, dirname as dirname5, resolve as resolve6 } from "node:path";
import { COMPILER_API_VERSION, buildBatchPackage, buildDecisionPackage, buildExcelWorkbook, buildJsPackage, buildPythonPackage, compileWizard, errorReport, formatProblems, junitReport, parseSidecarYaml, readOverrides, testClock as testClock2, testModel as testModel2, textReport as textReport3 } from "./compile.mjs";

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
  { name: "--reporter", value: "<form>", targets: [], test: true },
  { name: "--watch", targets: [], test: true },
  { name: "--challenge", targets: [], test: true }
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
  inspect <model.dmn>    List decisions, inputs and results. Add --example for a case.
  decide <model.dmn>     Run one case from --input inputs.json or --case "name".
  explain <model.dmn>    Show the steps of the decision.
  explore <model.dmn>    Compare two cases, find a change or look for a wanted result.
  diff <old.dmn> <new.dmn>   Compare the models on the original test cases.
  replay <model.dmn>     Check a saved decision with --record file.json.
  build <model.dmn>      Build a wizard (default) or, with --target <where>, a package. See "dmn help build".
  check <model.dmn>      Check the model and the sidecar of its wizard. Write nothing.
  test <model.dmn>       Run the test cases of the model (<name>.tests.yaml).
  prove <model.dmn>      Prove with Lean that each decision table has no gap or overlap, for all inputs.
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

To decide one case directly or from a package, see "dmn help decide". For a target, try "dmn help excel".

Help: dmn help inspect | decide | explain | explore | diff | replay | build | check | test | prove | targets | sidecar | tests | service | all
Exit code: 0 it worked, 1 an error or difference, 2 a wrong command or file, 4 more inputs needed to decide.`;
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
  --challenge            Try a change to each number limit. Ask which answer is right. Use --json for a script.
  --watch                Run again after a save. Show the cases that changed. Text only. Ctrl+C stops the watch.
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
var PROVE_HELP = `Usage: dmn prove <model.dmn> [options]

Proves with Lean 4 that each decision table does what its hit policy asks, for all input values, not only for the
test cases. UNIQUE: exactly one rule matches each input. FIRST and PRIORITY: one rule or more matches. ANY: rules
that match together give the same output. COLLECT, RULE ORDER, OUTPUT ORDER and a default output need no proof.
The proof uses the allowed values of the columns and their types, as the gap check of the workbench does. When the
gap check finds a gap or an overlap, Lean checks its example. Each result says if Lean and the gap check agree.

It writes a Lean project (one file for each table) and runs Lean on it. Install Lean with elan:
https://lean-lang.org/install. The first run installs the Lean version of the project (lean-toolchain).

Options of prove:
  --out <folder>         Keep the Lean project in this folder (new, empty, or made by dmn prove before).
                         Default: a temporary folder that is removed after the run.
  --no-run               Write the project to --out, and do not run Lean.
  --empty                Each input can also be empty (null). A test on an empty value matches as the FEEL engine
                         says: most tests do not match, "-" does.
  --decision <name>      Only the table of this decision or BKM (name or id). Give it again for more.
  --lake <path>          The program lake of Lean. Default: lake on the PATH, else ~/.elan/bin/lake.
  --timeout <seconds>    The time limit of Lean for each table. Default: 300.
  --json                 ok, model, lean, tables (with status, workbench, agrees, examples) and nested.

Examples:
  dmn prove model.dmn
  dmn prove model.dmn --out model-lean          then open the files in VS Code with the Lean 4 extension
  dmn prove model.dmn --empty --decision "Risk level"

Status of a table: proved, gap, overlap (Lean confirms the example), not-proved, no-duty (the hit policy asks for
no proof), not-translated (Lean did not check the table: the reason says why, for example a cell that uses another
value, or a column with no type that the engine checks), not-run, timeout, error.
Exit code: 0 no table has a problem: each table is proved, has nothing to prove or is not translated; 1 a gap, an
overlap, a table that is not proved, Lean and the gap check do not agree, or Lean is not installed; 2 a wrong
command line or a file that does not exist. In CI, also read the status of each table (--json): exit code 0 does
not say that each table is proved.
More: ${REFERENCE}/prove.md`;
var INSPECT_HELP = `Usage: dmn inspect <model.dmn> [--service <name> | --decision <name>] [--example] [--tests <file>] [--json]

Show the decisions, inputs, results and model identity. --json includes their schemas.
--example shows inputs from a test case that can run, else a template. Select one decision for an example.
  dmn inspect model.dmn --decision "Price" --example`;
var EXPLORE_HELP = `Usage: dmn explore <model.dmn> [options]
Start with --case <name> [--tests <file>] or --input <file.json | ->. Without either, the first complete test
case is used. Select --decision <name> or --service <name> as in "dmn decide". --now fixes the time.
Use --json for both answers and their steps. An incomplete comparison gives exit code 1.

  --set <field=value>       Change one field. Give the new value as JSON.
  --vary <field=from..to>   Try the numbers in the range. Other fields stay fixed.
  --step <number>           Use this positive step in the range (default 1).
  --want <json>             Find the first result in the range with this value. Use names for several results.
  --split <field=a+b>       Replace a list item with two parts. With --vary give just the field for all splits.
  --reverse <field>         Reverse a list. A list position starts at 1.

Examples
  dmn explore model.dmn --vary "quantity=1..100" --want 0
  dmn explore basket-check.dmn --decision Shipping --case "Many pieces of one product" --split "Basket[1].quantity=6+6"`;
var REPLAY_HELP = `Usage: dmn replay <model.dmn> --record <file.json | -> [--original <old.dmn>] [--json]

Read one record from dmn decide, an APM skill or a wizard Submit message. Compare the answer, model hashes,
engine and clock. With --original, verify that model first. A completion time alone cannot verify the clock.
Exit 0 for a verified decision with the same answer today, 1 for a difference or an unverified run, 2 for usage.`;
var DIFF_HELP = `Usage: dmn diff <before.dmn> <after.dmn> [--tests <file>] [--now <time>] [--html <new.html>] [--json]
       [--service <name> | --decision <name>]

Compare the two models with the original cases at one time. Show changes to inputs and results, changes to
the test file, and incomplete cases. --tests uses one explicit suite and leaves out changes to test files.
  dmn diff old.dmn new.dmn --html review.html
Exit 0 when all comparisons ran and agree, 1 for changes or incomplete comparisons, 2 for usage.`;
var DIRECT_HELP = `Give --input <inputs.json | -> for a JSON file or standard input, or --case "name" for a saved case.
  --service <name>       Run this decision service. The default comes from the service file.
  --decision <name>      Select a decision or service instead. Use "dmn inspect model.dmn" for the choices.
  --tests <file>         Use this file with --case.
  --now <time>           ISO time with offset. Default: the test clock for --case, else the time of this run.
  --allow-missing        Treat missing inputs as null. Use only if this is the intended policy.
  --record <new.json>    Save the inputs, result and identity. The file can hold personal data.
  --json                 Print the structured answer.
Exit 0 for a decision, 1 for an error, 2 for usage and 4 for missing inputs.`;
var EXPLAIN_HELP = `Usage: dmn explain <model.dmn> [options]

Show every step, as with "dmn decide --explain full".
  dmn explain model.dmn --case "Large order"
${DIRECT_HELP}`;
var DECIDE_HELP = `Usage: dmn decide <model.dmn> [options]

Run the model directly. No package is needed.
  dmn decide model.dmn --input inputs.json --explain full
  dmn decide model.dmn --case "Large order" --record order.json
  --explain <level>      none, brief (default) or full.
${DIRECT_HELP}

You can also build a package and run it. Both forms take the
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
var COMMAND_HELP = { build: BUILD_HELP, check: CHECK_HELP, test: TEST_HELP, targets: TARGETS_HELP, inspect: INSPECT_HELP, explore: EXPLORE_HELP, explain: EXPLAIN_HELP, replay: REPLAY_HELP, diff: DIFF_HELP, prove: PROVE_HELP };
var TOPIC_HELP = { sidecar: SIDECAR_HELP, tests: TESTS_HELP, service: SERVICE_HELP, decide: DECIDE_HELP };
var SAME_AS = { wizard: "sidecar", "wizard.yaml": "sidecar", yaml: "sidecar", "tests.yaml": "tests", "test-cases": "tests", cases: "tests", "service.yaml": "service", run: "decide", package: "decide", packages: "decide" };
var ALL_HELP = [OVERVIEW, ...Object.values(COMMAND_HELP), ...Object.values(TOPIC_HELP), ...TARGETS.map(targetHelp)].join(`

${"-".repeat(100)}

`);
var USAGE = [BUILD_HELP, CHECK_HELP, TEST_HELP, TARGETS_HELP].join("\n\n");
var HELP_NAMES = [...Object.keys(COMMAND_HELP), ...Object.keys(TOPIC_HELP), "all"];
function helpOf(name) {
  if (name === void 0) return OVERVIEW;
  const key = name.toLowerCase();
  if (key === "all") return ALL_HELP;
  const target = findTarget(key);
  return COMMAND_HELP[key] ?? TOPIC_HELP[key] ?? (SAME_AS[key] ? TOPIC_HELP[SAME_AS[key]] : void 0) ?? (target ? targetHelp(target) : void 0);
}

// ../wizard/src/version.ts
var WIZARD_VERSION = "1.29.1";

// ../wizard/src/out-guard.ts
import { existsSync as existsSync2, realpathSync, statSync } from "node:fs";
import { basename, dirname as dirname2, isAbsolute, relative, resolve as resolve2 } from "node:path";

// ../wizard/src/model-files.ts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

// ../engine/src/index.ts
var src_exports = {};
__export(src_exports, {
  BUILTIN_NAMES: () => BUILTIN_NAMES,
  DMN16: () => DMN16,
  ENGINE_VERSION: () => ENGINE_VERSION,
  FeelDTDuration: () => FeelDTDuration,
  FeelDate: () => FeelDate,
  FeelDateTime: () => FeelDateTime,
  FeelFunction: () => FeelFunction,
  FeelRange: () => FeelRange,
  FeelTime: () => FeelTime,
  FeelYMDuration: () => FeelYMDuration,
  analyzeTable: () => analyzeTable,
  boxedParts: () => boxedParts,
  checkFeel: () => checkFeel,
  createEngine: () => createEngine,
  createModel: () => createModel,
  engineUnits: () => engineUnits,
  evaluateFeel: () => evaluateFeel,
  evaluateUnaryTests: () => evaluateUnaryTests,
  expressionElement: () => expressionElement,
  feelEquals: () => feelEquals,
  feelTree: () => feelTree,
  feelTypes: () => feelTypes,
  fieldsOfType: () => fieldsOfType,
  fixedOutputs: () => fixedOutputs,
  formatValue: () => formatValue,
  fromJson: () => fromJson,
  listImports: () => listImports,
  modelNames: () => modelNames,
  modelTypes: () => modelTypes,
  parseClock: () => parseClock,
  parseDmn: () => parseDmn,
  renameFieldInFeel: () => renameFieldInFeel,
  renameInFeel: () => renameInFeel,
  resolveImports: () => resolveImports,
  resolveImportsAsync: () => resolveImportsAsync,
  serializeDmn: () => serializeDmn,
  serializeDmnInPlace: () => serializeDmnInPlace,
  tableColumns: () => tableColumns,
  tableLimits: () => tableLimits,
  toJson: () => toJson,
  typeOf: () => typeOf,
  typeText: () => typeText,
  typeWarnings: () => typeWarnings,
  unknownNamesInFeel: () => unknownNamesInFeel,
  validateModel: () => validateModel
});

// ../engine/src/model.ts
function boxedParts(x) {
  switch (x.kind) {
    case "conditional":
      return [
        { name: "if", part: x.if },
        { name: "then", part: x.then },
        { name: "else", part: x.else }
      ];
    case "filter":
      return [
        { name: "in", part: x.in },
        { name: "match", part: x.match }
      ];
    case "for":
    case "some":
    case "every":
      return [
        { name: "in", part: x.in },
        { name: "body", part: x.body }
      ];
    default:
      return [];
  }
}

// ../engine/src/xml.ts
var XmlError = class extends Error {
  constructor(message, offset, line, column) {
    super(`${message} (line ${line}, column ${column})`);
    this.offset = offset;
    this.line = line;
    this.column = column;
    this.name = "XmlError";
  }
};
function isElement(n) {
  return n.name !== void 0;
}
function isText(n) {
  return n.text !== void 0;
}
var ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
function decodeEntities(s) {
  if (s.indexOf("&") < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[body] ?? m;
  });
}
function escapeText(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttribute(s) {
  return escapeText(s).replace(/"/g, "&quot;").replace(/\n/g, "&#10;").replace(/\r/g, "&#13;").replace(/\t/g, "&#9;");
}
function lineFeedsOnly(input) {
  return input.indexOf("\r") < 0 ? input : input.replace(/\r\n?/g, "\n");
}
function parseXml(input, spans) {
  const source = lineFeedsOnly(input);
  let pos = 0;
  const len = source.length;
  const fail = (message, at = pos) => {
    let line = 1;
    let col = 1;
    for (let i = 0; i < at && i < len; i++) {
      if (source.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else col++;
    }
    throw new XmlError(message, at, line, col);
  };
  const isNameChar = (c) => c >= 97 && c <= 122 || c >= 65 && c <= 90 || c >= 48 && c <= 57 || c === 95 || c === 58 || c === 45 || c === 46 || c > 127;
  const skipSpace = () => {
    while (pos < len) {
      const c = source.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
      else break;
    }
  };
  const readName = () => {
    const start = pos;
    while (pos < len && isNameChar(source.charCodeAt(pos))) pos++;
    if (pos === start) fail("An XML name is expected here");
    return source.slice(start, pos);
  };
  const skipMisc = () => {
    for (; ; ) {
      skipSpace();
      if (source.startsWith("<?", pos)) {
        const end = source.indexOf("?>", pos);
        if (end < 0) fail("The processing instruction is not closed");
        pos = end + 2;
      } else if (source.startsWith("<!--", pos)) {
        const end = source.indexOf("-->", pos);
        if (end < 0) fail("The comment is not closed");
        pos = end + 3;
      } else if (source.startsWith("<!DOCTYPE", pos)) {
        const end = source.indexOf(">", pos);
        if (end < 0) fail("The DOCTYPE is not closed");
        pos = end + 1;
      } else break;
    }
  };
  const parseElement = () => {
    const open = pos;
    pos++;
    const name = readName();
    const attributes = {};
    const places = {};
    const done = (element, openEnd2, closeStart, selfClosing) => {
      spans?.set(element, { start: open, openEnd: openEnd2, closeStart, end: pos, selfClosing, attributes: places });
      return element;
    };
    for (; ; ) {
      const from = pos;
      skipSpace();
      if (pos >= len) fail(`The tag <${name}> is not closed`, open);
      const c = source[pos];
      if (c === "/") {
        if (source[pos + 1] !== ">") fail("'>' is expected after '/'");
        pos += 2;
        return done({ name, attributes, children: [] }, pos, pos, true);
      }
      if (c === ">") {
        pos++;
        break;
      }
      const attr = readName();
      skipSpace();
      if (source[pos] !== "=") fail(`'=' is expected after the attribute name "${attr}"`);
      pos++;
      skipSpace();
      const q = source[pos];
      if (q !== '"' && q !== "'") fail(`The value of attribute "${attr}" must be in quotes`);
      const end = source.indexOf(q, pos + 1);
      if (end < 0) fail(`The value of attribute "${attr}" is not closed`);
      attributes[attr] = decodeEntities(source.slice(pos + 1, end));
      places[attr] = { from, valueStart: pos + 1, valueEnd: end, quote: q };
      pos = end + 1;
    }
    const openEnd = pos;
    const children = [];
    for (; ; ) {
      if (pos >= len) fail(`The element <${name}> is not closed`, open);
      const lt = source.indexOf("<", pos);
      if (lt < 0) fail(`The element <${name}> is not closed`, open);
      if (lt > pos) children.push({ text: decodeEntities(source.slice(pos, lt)) });
      pos = lt;
      if (source.startsWith("</", pos)) {
        const closeStart = pos;
        pos += 2;
        const closeName = readName();
        if (closeName !== name) fail(`The closing tag </${closeName}> does not match <${name}>`);
        skipSpace();
        if (source[pos] !== ">") fail("'>' is expected");
        pos++;
        return done({ name, attributes, children }, openEnd, closeStart, false);
      }
      if (source.startsWith("<!--", pos)) {
        const end = source.indexOf("-->", pos);
        if (end < 0) fail("The comment is not closed");
        children.push({ comment: source.slice(pos + 4, end) });
        pos = end + 3;
      } else if (source.startsWith("<![CDATA[", pos)) {
        const end = source.indexOf("]]>", pos);
        if (end < 0) fail("The CDATA section is not closed");
        children.push({ text: source.slice(pos + 9, end), cdata: true });
        pos = end + 3;
      } else if (source.startsWith("<?", pos)) {
        const end = source.indexOf("?>", pos);
        if (end < 0) fail("The processing instruction is not closed");
        pos = end + 2;
      } else {
        children.push(parseElement());
      }
    }
  };
  if (source.charCodeAt(0) === 65279) pos = 1;
  skipMisc();
  if (source[pos] !== "<") fail("The file does not start with an XML element");
  const root = parseElement();
  skipMisc();
  if (pos < len) fail("There is text after the end of the root element");
  return root;
}
function writeXml(root, options = {}) {
  const indent = options.indent ?? "  ";
  const prefix = options.prefix ?? "";
  const out = [];
  if (options.declaration !== false) out.push('<?xml version="1.0" encoding="UTF-8"?>\n');
  const writeEl = (el2, depth, pretty) => {
    const pad = pretty ? prefix + indent.repeat(depth) : "";
    let tag = `${pad}<${el2.name}`;
    for (const key of Object.keys(el2.attributes)) tag += ` ${key}="${escapeAttribute(el2.attributes[key])}"`;
    const kids = el2.children.filter((c) => !(isText(c) && !c.cdata && c.text.trim() === "" && hasElementSibling(el2)));
    if (kids.length === 0) {
      out.push(tag + "/>" + (pretty ? "\n" : ""));
      return;
    }
    const hasText = kids.some((c) => isText(c));
    if (hasText) {
      out.push(tag + ">");
      for (const c of kids) {
        if (isElement(c)) writeEl(c, 0, false);
        else if (isText(c)) out.push(c.cdata ? `<![CDATA[${c.text}]]>` : escapeText(c.text));
        else out.push(`<!--${c.comment}-->`);
      }
      out.push(`</${el2.name}>` + (pretty ? "\n" : ""));
      return;
    }
    out.push(tag + ">" + (pretty ? "\n" : ""));
    for (const c of kids) {
      if (isElement(c)) writeEl(c, depth + 1, pretty);
      else if (!isText(c)) out.push(`${pretty ? prefix + indent.repeat(depth + 1) : ""}<!--${c.comment}-->${pretty ? "\n" : ""}`);
    }
    out.push(`${pad}</${el2.name}>` + (pretty ? "\n" : ""));
  };
  writeEl(root, 0, true);
  return out.join("");
}
function hasElementSibling(el2) {
  return el2.children.some((c) => isElement(c));
}
function localName(name) {
  const i = name.indexOf(":");
  return i < 0 ? name : name.slice(i + 1);
}
function prefixOf(name) {
  const i = name.indexOf(":");
  return i < 0 ? "" : name.slice(0, i);
}
function textOf(el2) {
  let s = "";
  for (const c of el2.children) if (isText(c)) s += c.text;
  return s;
}
function childElements(el2) {
  return el2.children.filter(isElement);
}
function el(name, attributes = {}, children = []) {
  const attrs = {};
  for (const k of Object.keys(attributes)) {
    const v = attributes[k];
    if (v !== void 0) attrs[k] = v;
  }
  return { name, attributes: attrs, children: children.filter((c) => c !== void 0) };
}
function textEl(name, text, attributes = {}) {
  return el(name, attributes, text === "" ? [] : [{ text }]);
}

// ../engine/src/dmn-read.ts
var DMN_VERSIONS = {
  "20151101": "1.1",
  "20180521": "1.2",
  "20191111": "1.3",
  "20211108": "1.4",
  "20230324": "1.5",
  "20240513": "1.6"
};
function classifyNamespace(uri) {
  if (/\/spec\/DMN\/\d{8}\/(MODEL\/?|dmn\.xsd)$/.test(uri)) return "model";
  if (/\/spec\/DMN\/\d{8}\/DMNDI\/?$/.test(uri)) return "dmndi";
  if (/\/spec\/DMN\/\d{8}\/DC\/?$/.test(uri)) return "dc";
  if (/\/spec\/DMN\/\d{8}\/DI\/?$/.test(uri)) return "di";
  if (/\/spec\/DMN\/\d{8}\/FEEL\/?$/.test(uri) || /\/spec\/FEEL\/\d{8}\/?$/.test(uri)) return "feel";
  return "other";
}
var EXPRESSION_NAMES = /* @__PURE__ */ new Set([
  "literalExpression",
  "decisionTable",
  "functionDefinition",
  "context",
  "invocation",
  "list",
  "relation",
  "conditional",
  "for",
  "every",
  "some",
  "filter"
]);
var HIT_POLICIES = ["UNIQUE", "FIRST", "PRIORITY", "ANY", "COLLECT", "RULE ORDER", "OUTPUT ORDER"];
var Reader = class {
  constructor() {
    this.issues = [];
    /** Resolved namespace kind and prefix scope of every element. */
    this.kind = /* @__PURE__ */ new WeakMap();
    this.scope = /* @__PURE__ */ new WeakMap();
    this.namespaces = {};
    this.modelNamespace = "";
    this.idCounter = 0;
  }
  resolve(root) {
    const visit = (e, parentScope) => {
      let scope = parentScope;
      for (const key of Object.keys(e.attributes)) {
        if (key === "xmlns" || key.startsWith("xmlns:")) {
          if (scope === parentScope) scope = { ...parentScope };
          const prefix = key === "xmlns" ? "" : key.slice(6);
          const uri2 = e.attributes[key];
          scope[prefix] = uri2;
          if (prefix !== "" && classifyNamespace(uri2) === "other" && !(prefix in this.namespaces)) this.namespaces[prefix] = uri2;
        }
      }
      this.scope.set(e, scope);
      const uri = scope[prefixOf(e.name)];
      this.kind.set(e, uri === void 0 ? prefixOf(e.name) === "" ? "model" : "other" : classifyNamespace(uri));
      for (const c of e.children) if (isElement(c)) visit(c, scope);
    };
    visit(root, {});
  }
  is(e, kind, name) {
    return this.kind.get(e) === kind && localName(e.name) === name;
  }
  /** Child elements in the DMN model namespace with this name. */
  kids(e, name) {
    return childElements(e).filter((c) => this.is(c, "model", name));
  }
  kid(e, name) {
    return childElements(e).find((c) => this.is(c, "model", name));
  }
  text(e, name) {
    const k = this.kid(e, name);
    return k ? textOf(k) : void 0;
  }
  /** The text of the `<text>` child. */
  bodyText(e) {
    if (!e) return "";
    const t = this.kid(e, "text");
    return t ? textOf(t).trim() : "";
  }
  newId(kind) {
    return `_${kind}_${++this.idCounter}`;
  }
  /**
   * Makes a kept raw element self-contained for the 1.6 output: DMN elements lose their prefix
   * (the output uses the default namespace), diagram elements get the standard prefixes.
   */
  raw(e) {
    const kind = this.kind.get(e) ?? "other";
    const local = localName(e.name);
    const name = kind === "model" ? local : kind === "dmndi" || kind === "dc" || kind === "di" ? `${kind}:${local}` : e.name;
    const attributes = {};
    for (const key of Object.keys(e.attributes)) {
      if (key === "xmlns" || key.startsWith("xmlns:")) {
        if (classifyNamespace(e.attributes[key]) !== "other") continue;
        if (key !== "xmlns" && this.namespaces[key.slice(6)] === e.attributes[key]) continue;
      }
      attributes[key] = e.attributes[key];
    }
    const hasElements = e.children.some(isElement);
    const children = e.children.filter((c) => isElement(c) || !hasElements || !("text" in c) || c.cdata || c.text.trim() !== "");
    return { name, attributes, children: children.map((c) => isElement(c) ? this.raw(c) : c) };
  }
  typeRef(e, value) {
    if (value === void 0) return void 0;
    const v = value.trim();
    if (v === "") return void 0;
    const i = v.indexOf(":");
    if (i > 0) {
      const uri = (this.scope.get(e) ?? {})[v.slice(0, i)];
      if (uri !== void 0 && (classifyNamespace(uri) === "feel" || uri === this.modelNamespace)) return v.slice(i + 1);
    }
    return v;
  }
  href(e) {
    const h = e?.attributes.href;
    if (h === void 0) return void 0;
    if (h.startsWith("#")) return h.slice(1);
    const at = h.indexOf("#");
    return at > 0 && h.slice(0, at) === this.modelNamespace ? h.slice(at + 1) : h;
  }
  /** Reads the fields shared by all named elements. `known` lists attribute and child names that the caller handles. */
  base(e, kindForId, knownAttrs, knownKids) {
    const a = e.attributes;
    const base = { id: a.id ?? this.newId(kindForId), name: a.name ?? "" };
    if (a.label !== void 0) base.label = a.label;
    const description = this.text(e, "description");
    if (description !== void 0) base.description = description;
    const ext = this.kid(e, "extensionElements");
    if (ext) base.extensionElements = this.raw(ext);
    const other = {};
    for (const key of Object.keys(a)) {
      if (key === "id" || key === "name" || key === "label" || key === "xmlns" || key.startsWith("xmlns:")) continue;
      if (knownAttrs.includes(key)) continue;
      other[key] = a[key];
    }
    if (Object.keys(other).length) base.otherAttributes = other;
    const extra = [];
    for (const c of childElements(e)) {
      const local = localName(c.name);
      if (this.kind.get(c) === "model" && (local === "description" || local === "extensionElements" || knownKids.includes(local))) continue;
      extra.push(this.raw(c));
    }
    if (extra.length) base.extra = extra;
    return base;
  }
  informationItem(e, fallbackName) {
    if (!e) return { name: fallbackName };
    const item = { name: e.attributes.name ?? fallbackName };
    if (e.attributes.id !== void 0) item.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== void 0) item.typeRef = typeRef;
    const d = this.text(e, "description");
    if (d !== void 0) item.description = d;
    return item;
  }
  unaryTests(e) {
    if (!e) return void 0;
    const u = { text: this.bodyText(e) };
    if (e.attributes.id !== void 0) u.id = e.attributes.id;
    return u;
  }
  expressionBase(e) {
    const b = {};
    if (e.attributes.id !== void 0) b.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== void 0) b.typeRef = typeRef;
    if (e.attributes.label !== void 0) b.label = e.attributes.label;
    const d = this.text(e, "description");
    if (d !== void 0) b.description = d;
    const ext = this.kid(e, "extensionElements");
    if (ext) b.extensionElements = this.raw(ext);
    const other = {};
    for (const key of Object.keys(e.attributes)) if (key.includes(":") && !key.startsWith("xmlns:")) other[key] = e.attributes[key];
    if (Object.keys(other).length) b.otherAttributes = other;
    return b;
  }
  findExpression(e) {
    const x = childElements(e).find((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name)));
    return x ? this.expression(x) : void 0;
  }
  literal(e) {
    const lit = { ...this.expressionBase(e), kind: "literal", text: this.bodyText(e) };
    if (e.attributes.expressionLanguage !== void 0) lit.expressionLanguage = e.attributes.expressionLanguage;
    return lit;
  }
  cell(e) {
    const c = { text: this.bodyText(e) };
    if (e.attributes.id !== void 0) c.id = e.attributes.id;
    const d = this.text(e, "description");
    if (d !== void 0) c.description = d;
    return c;
  }
  expression(e) {
    const local = localName(e.name);
    switch (local) {
      case "literalExpression":
        return this.literal(e);
      case "decisionTable":
        return this.decisionTable(e);
      case "functionDefinition":
        return this.functionDefinition(e);
      case "context":
        return {
          ...this.expressionBase(e),
          kind: "context",
          entries: this.kids(e, "contextEntry").map((entry) => {
            const v = this.kid(entry, "variable");
            const out = {};
            if (entry.attributes.id !== void 0) out.id = entry.attributes.id;
            if (v) out.variable = this.informationItem(v, "");
            const x = this.findExpression(entry);
            if (x) out.expression = x;
            return out;
          })
        };
      case "invocation": {
        const callee = this.findExpression(e);
        return {
          ...this.expressionBase(e),
          kind: "invocation",
          ...callee ? { callee } : {},
          bindings: this.kids(e, "binding").map((b) => {
            const x = this.findExpression(b);
            return { parameter: this.informationItem(this.kid(b, "parameter"), ""), ...x ? { expression: x } : {} };
          })
        };
      }
      case "list":
        return {
          ...this.expressionBase(e),
          kind: "list",
          items: childElements(e).filter((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name))).map((c) => this.expression(c))
        };
      case "relation":
        return {
          ...this.expressionBase(e),
          kind: "relation",
          columns: this.kids(e, "column").map((c) => this.informationItem(c, "")),
          rows: this.kids(e, "row").map((r) => ({
            ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
            cells: childElements(r).filter((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name))).map((c) => this.expression(c))
          }))
        };
      case "conditional":
      case "filter":
      case "for":
      case "some":
      case "every":
        return this.boxed(e, local) ?? { ...this.expressionBase(e), kind: "unsupported", elementName: local, xml: this.raw(e) };
      default:
        return { ...this.expressionBase(e), kind: "unsupported", elementName: local, xml: this.raw(e) };
    }
  }
  /**
   * Reads a boxed conditional, filter or loop. The shape must be the shape of the standard and no more: each box
   * at most one time, in a box at most one expression, no attribute that is not known. Else the result is
   * undefined, and the expression is kept as raw XML, so that nothing of the file is lost.
   */
  boxed(e, local) {
    const body = local === "for" ? "return" : "satisfies";
    const names = local === "conditional" ? ["if", "then", "else"] : local === "filter" ? ["in", "match"] : ["in", body];
    const loop = local !== "conditional" && local !== "filter";
    for (const key of Object.keys(e.attributes)) {
      if (key.includes(":") || key === "xmlns") continue;
      if (!["id", "typeRef", "label"].includes(key) && !(loop && key === "iteratorVariable")) return void 0;
    }
    const parts2 = /* @__PURE__ */ new Map();
    for (const c of childElements(e)) {
      const name = localName(c.name);
      if (this.kind.get(c) !== "model") return void 0;
      if (name === "description" || name === "extensionElements") continue;
      if (!names.includes(name) || parts2.has(name)) return void 0;
      const part2 = {};
      for (const key of Object.keys(c.attributes)) {
        if (key === "id") part2.id = c.attributes.id;
        else if (key === "typeRef" && name === "in") {
          const t = this.typeRef(c, c.attributes.typeRef);
          if (t !== void 0) part2.typeRef = t;
        } else return void 0;
      }
      const inner = childElements(c);
      if (inner.length > 1) return void 0;
      if (inner.length) {
        if (this.kind.get(inner[0]) !== "model" || !EXPRESSION_NAMES.has(localName(inner[0].name))) return void 0;
        part2.expression = this.expression(inner[0]);
      }
      if (c.children.some((n) => isText(n) && n.text.trim() !== "")) return void 0;
      parts2.set(name, part2);
    }
    const part = (name) => parts2.get(name) ?? {};
    const base = this.expressionBase(e);
    if (local === "conditional") return { ...base, kind: "conditional", if: part("if"), then: part("then"), else: part("else") };
    if (local === "filter") return { ...base, kind: "filter", in: part("in"), match: part("match") };
    return { ...base, kind: local, variable: e.attributes.iteratorVariable ?? "", in: part("in"), body: part(body) };
  }
  functionDefinition(e) {
    const f = {
      ...this.expressionBase(e),
      kind: "function",
      parameters: this.kids(e, "formalParameter").map((p) => this.informationItem(p, ""))
    };
    if (e.attributes.kind !== void 0) f.functionKind = e.attributes.kind;
    const body = this.findExpression(e);
    if (body) f.body = body;
    return f;
  }
  decisionTable(e) {
    const a = e.attributes;
    let hitPolicy = (a.hitPolicy ?? "UNIQUE").toUpperCase().replace(/_/g, " ");
    if (!HIT_POLICIES.includes(hitPolicy)) {
      this.issues.push({ severity: "warning", code: "DMN_HIT_POLICY", message: `The hit policy "${a.hitPolicy}" is not known. UNIQUE is used.` });
      hitPolicy = "UNIQUE";
    }
    const table = {
      ...this.expressionBase(e),
      kind: "decisionTable",
      hitPolicy,
      inputs: this.kids(e, "input").map((i) => {
        const ie = this.kid(i, "inputExpression");
        const expression2 = ie ? this.literal(ie) : { kind: "literal", text: "" };
        const iv = this.unaryTests(this.kid(i, "inputValues"));
        return {
          ...i.attributes.id !== void 0 ? { id: i.attributes.id } : {},
          ...i.attributes.label !== void 0 ? { label: i.attributes.label } : {},
          expression: expression2,
          ...iv ? { inputValues: iv } : {}
        };
      }),
      outputs: this.kids(e, "output").map((o) => {
        const ov = this.unaryTests(this.kid(o, "outputValues"));
        const def = this.kid(o, "defaultOutputEntry");
        const typeRef = this.typeRef(o, o.attributes.typeRef);
        return {
          ...o.attributes.id !== void 0 ? { id: o.attributes.id } : {},
          ...o.attributes.name !== void 0 ? { name: o.attributes.name } : {},
          ...o.attributes.label !== void 0 ? { label: o.attributes.label } : {},
          ...typeRef !== void 0 ? { typeRef } : {},
          ...ov ? { outputValues: ov } : {},
          ...def ? { defaultOutputEntry: this.literal(def) } : {}
        };
      }),
      annotations: this.kids(e, "annotation").map((n) => ({ name: n.attributes.name ?? "" })),
      rules: this.kids(e, "rule").map((r) => {
        const d = this.text(r, "description");
        return {
          ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
          ...d !== void 0 ? { description: d } : {},
          inputEntries: this.kids(r, "inputEntry").map((c) => this.cell(c)),
          outputEntries: this.kids(r, "outputEntry").map((c) => this.cell(c)),
          annotationEntries: this.kids(r, "annotationEntry").map((c) => this.bodyText(c))
        };
      })
    };
    if (a.aggregation !== void 0) table.aggregation = a.aggregation.toUpperCase();
    if (a.preferredOrientation !== void 0) table.preferredOrientation = a.preferredOrientation;
    if (a.outputLabel !== void 0) table.outputLabel = a.outputLabel;
    return table;
  }
  authority(e) {
    return this.kids(e, "authorityRequirement").map((r) => {
      const out = {};
      if (r.attributes.id !== void 0) out.id = r.attributes.id;
      const ra = this.href(this.kid(r, "requiredAuthority"));
      const rd = this.href(this.kid(r, "requiredDecision"));
      const ri = this.href(this.kid(r, "requiredInput"));
      if (ra !== void 0) out.requiredAuthority = ra;
      if (rd !== void 0) out.requiredDecision = rd;
      if (ri !== void 0) out.requiredInput = ri;
      return out;
    });
  }
  knowledge(e) {
    return this.kids(e, "knowledgeRequirement").map((r) => ({
      ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
      requiredKnowledge: this.href(this.kid(r, "requiredKnowledge")) ?? ""
    }));
  }
  itemDefinition(e) {
    const base = this.base(e, "type", ["isCollection", "typeLanguage"], ["typeRef", "allowedValues", "typeConstraint", "itemComponent", "functionItem"]);
    const item = {
      ...base,
      isCollection: e.attributes.isCollection === "true",
      components: this.kids(e, "itemComponent").map((c) => this.itemDefinition(c))
    };
    const tr = this.kid(e, "typeRef");
    const typeRef = tr ? this.typeRef(tr, textOf(tr)) : void 0;
    if (typeRef !== void 0) item.typeRef = typeRef;
    const av = this.unaryTests(this.kid(e, "allowedValues"));
    if (av) item.allowedValues = av;
    const tc = this.unaryTests(this.kid(e, "typeConstraint"));
    if (tc) item.typeConstraint = tc;
    const fi = this.kid(e, "functionItem");
    if (fi) item.functionItem = this.raw(fi);
    return item;
  }
  drgElement(e) {
    const local = localName(e.name);
    switch (local) {
      case "inputData": {
        const base = this.base(e, "input", [], ["variable"]);
        return { ...base, kind: "inputData", variable: this.informationItem(this.kid(e, "variable"), base.name) };
      }
      case "decision": {
        const base = this.base(
          e,
          "decision",
          [],
          ["question", "allowedAnswers", "variable", "informationRequirement", "knowledgeRequirement", "authorityRequirement", ...EXPRESSION_NAMES]
        );
        const d = {
          ...base,
          kind: "decision",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          informationRequirements: this.kids(e, "informationRequirement").map((r) => {
            const ri = this.href(this.kid(r, "requiredInput"));
            const rd = this.href(this.kid(r, "requiredDecision"));
            return {
              ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
              ...ri !== void 0 ? { requiredInput: ri } : {},
              ...rd !== void 0 ? { requiredDecision: rd } : {}
            };
          }),
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e)
        };
        const q = this.text(e, "question");
        if (q !== void 0) d.question = q;
        const aa = this.text(e, "allowedAnswers");
        if (aa !== void 0) d.allowedAnswers = aa;
        const x = this.findExpression(e);
        if (x) d.expression = x;
        return d;
      }
      case "businessKnowledgeModel": {
        const base = this.base(e, "bkm", [], ["variable", "encapsulatedLogic", "knowledgeRequirement", "authorityRequirement"]);
        const logic = this.kid(e, "encapsulatedLogic");
        return {
          ...base,
          kind: "bkm",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          ...logic ? { encapsulatedLogic: this.functionDefinition(logic) } : {},
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e)
        };
      }
      case "decisionService": {
        const base = this.base(e, "service", [], ["variable", "outputDecision", "encapsulatedDecision", "inputDecision", "inputData"]);
        const refs = (name) => this.kids(e, name).map((r) => this.href(r) ?? "");
        return {
          ...base,
          kind: "decisionService",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          outputDecisions: refs("outputDecision"),
          encapsulatedDecisions: refs("encapsulatedDecision"),
          inputDecisions: refs("inputDecision"),
          inputData: refs("inputData")
        };
      }
      case "knowledgeSource": {
        const base = this.base(e, "source", ["locationURI"], ["authorityRequirement", "type"]);
        const type = this.text(e, "type");
        return {
          ...base,
          kind: "knowledgeSource",
          ...type !== void 0 ? { type } : {},
          ...e.attributes.locationURI !== void 0 ? { locationURI: e.attributes.locationURI } : {},
          authorityRequirements: this.authority(e)
        };
      }
    }
    return void 0;
  }
  artifact(e) {
    const local = localName(e.name);
    if (local === "textAnnotation") {
      const base = this.base(e, "note", ["textFormat"], ["text"]);
      return {
        ...base,
        kind: "textAnnotation",
        text: this.text(e, "text") ?? "",
        ...e.attributes.textFormat !== void 0 ? { textFormat: e.attributes.textFormat } : {}
      };
    }
    if (local === "association") {
      const base = this.base(e, "assoc", ["associationDirection"], ["sourceRef", "targetRef"]);
      return {
        ...base,
        kind: "association",
        sourceRef: this.href(this.kid(e, "sourceRef")) ?? "",
        targetRef: this.href(this.kid(e, "targetRef")) ?? "",
        ...e.attributes.associationDirection !== void 0 ? { associationDirection: e.attributes.associationDirection } : {}
      };
    }
    if (local === "group") return { ...this.base(e, "group", [], []), kind: "group" };
    return void 0;
  }
  diagram(e) {
    const d = { shapes: [], edges: [] };
    const a = e.attributes;
    if (a.id !== void 0) d.id = a.id;
    if (a.name !== void 0) d.name = a.name;
    const other = otherAttrs(a, ["id", "name"]);
    if (other) d.otherAttributes = other;
    const extra = [];
    const num2 = (s) => {
      const n = Number(s);
      return Number.isFinite(n) ? n : 0;
    };
    for (const c of childElements(e)) {
      if (this.is(c, "dmndi", "Size")) {
        d.size = { width: num2(c.attributes.width), height: num2(c.attributes.height) };
      } else if (this.is(c, "dmndi", "DMNShape")) {
        const shape = { dmnElementRef: c.attributes.dmnElementRef ?? "", bounds: { x: 0, y: 0, width: 0, height: 0 } };
        if (c.attributes.id !== void 0) shape.id = c.attributes.id;
        if (c.attributes.isCollapsed !== void 0) shape.isCollapsed = c.attributes.isCollapsed === "true";
        const so = otherAttrs(c.attributes, ["id", "dmnElementRef", "isCollapsed"]);
        if (so) shape.otherAttributes = so;
        const sx = [];
        for (const k of childElements(c)) {
          if (this.is(k, "dc", "Bounds")) {
            shape.bounds = { x: num2(k.attributes.x), y: num2(k.attributes.y), width: num2(k.attributes.width), height: num2(k.attributes.height) };
          } else sx.push(this.raw(k));
        }
        if (sx.length) shape.extra = sx;
        d.shapes.push(shape);
      } else if (this.is(c, "dmndi", "DMNEdge")) {
        const edge = { dmnElementRef: c.attributes.dmnElementRef ?? "", waypoints: [] };
        if (c.attributes.id !== void 0) edge.id = c.attributes.id;
        if (c.attributes.sourceElement !== void 0) edge.sourceElement = c.attributes.sourceElement;
        if (c.attributes.targetElement !== void 0) edge.targetElement = c.attributes.targetElement;
        const eo = otherAttrs(c.attributes, ["id", "dmnElementRef", "sourceElement", "targetElement"]);
        if (eo) edge.otherAttributes = eo;
        const ex = [];
        for (const k of childElements(c)) {
          if (this.is(k, "di", "waypoint")) edge.waypoints.push({ x: num2(k.attributes.x), y: num2(k.attributes.y) });
          else ex.push(this.raw(k));
        }
        if (ex.length) edge.extra = ex;
        d.edges.push(edge);
      } else extra.push(this.raw(c));
    }
    if (extra.length) d.extra = extra;
    return d;
  }
};
function otherAttrs(a, known2) {
  const other = {};
  for (const key of Object.keys(a)) {
    if (known2.includes(key) || key === "xmlns" || key.startsWith("xmlns:")) continue;
    other[key] = a[key];
  }
  return Object.keys(other).length ? other : void 0;
}
function parseDmn(xml) {
  let root;
  try {
    root = parseXml(xml);
  } catch (e) {
    const message = e instanceof XmlError ? e.message : String(e);
    return { issues: [{ severity: "error", code: "XML_SYNTAX", message: `The file is not valid XML: ${message}.` }] };
  }
  const r = new Reader();
  r.resolve(root);
  if (localName(root.name) !== "definitions" || r.kind.get(root) !== "model") {
    return {
      issues: [
        {
          severity: "error",
          code: "DMN_ROOT",
          message: `This is not a DMN file. The root element must be <definitions> in a DMN namespace, but it is <${root.name}>.`
        }
      ]
    };
  }
  const rootUri = (r.scope.get(root) ?? {})[prefixOf(root.name)] ?? "";
  const stamp = /\/DMN\/(\d{8})\//.exec(rootUri)?.[1] ?? "";
  let sourceVersion = DMN_VERSIONS[stamp];
  if (!sourceVersion) {
    sourceVersion = "1.6";
    r.issues.push({
      severity: "warning",
      code: "DMN_VERSION",
      message: rootUri ? `The DMN namespace "${rootUri}" is not a known version. The file is read as DMN 1.6.` : "The file has no DMN namespace. It is read as DMN 1.6."
    });
  }
  const a = root.attributes;
  r.modelNamespace = a.namespace ?? "";
  const base = r.base(
    root,
    "definitions",
    ["namespace", "exporter", "exporterVersion", "expressionLanguage", "typeLanguage"],
    ["import", "itemDefinition", "inputData", "decision", "businessKnowledgeModel", "decisionService", "knowledgeSource", "textAnnotation", "association", "group"]
  );
  const model = {
    id: base.id,
    name: base.name,
    namespace: r.modelNamespace,
    sourceVersion,
    namespaces: r.namespaces,
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: []
  };
  if (base.description !== void 0) model.description = base.description;
  if (a.exporter !== void 0) model.exporter = a.exporter;
  if (a.exporterVersion !== void 0) model.exporterVersion = a.exporterVersion;
  if (a.expressionLanguage !== void 0 && classifyNamespace(a.expressionLanguage) !== "feel") model.expressionLanguage = a.expressionLanguage;
  if (a.typeLanguage !== void 0 && classifyNamespace(a.typeLanguage) !== "feel") model.typeLanguage = a.typeLanguage;
  if (base.extensionElements) model.extensionElements = base.extensionElements;
  if (base.otherAttributes) model.otherAttributes = base.otherAttributes;
  const extra = [];
  for (const c of childElements(root)) {
    const kind = r.kind.get(c);
    const local = localName(c.name);
    if (kind === "model") {
      if (local === "description" || local === "extensionElements") continue;
      if (local === "import") {
        const b = r.base(c, "import", ["namespace", "importType", "locationURI"], []);
        const imp = { ...b, namespace: c.attributes.namespace ?? "", importType: c.attributes.importType ?? "" };
        if (c.attributes.locationURI !== void 0) imp.locationURI = c.attributes.locationURI;
        model.imports.push(imp);
        continue;
      }
      if (local === "itemDefinition") {
        model.itemDefinitions.push(r.itemDefinition(c));
        continue;
      }
      const drg = r.drgElement(c);
      if (drg) {
        model.drgElements.push(drg);
        continue;
      }
      const art = r.artifact(c);
      if (art) {
        model.artifacts.push(art);
        continue;
      }
    } else if (kind === "dmndi" && local === "DMNDI") {
      const dx = [];
      for (const d of childElements(c)) {
        if (r.is(d, "dmndi", "DMNDiagram")) model.diagrams.push(r.diagram(d));
        else dx.push(r.raw(d));
      }
      if (dx.length) model.diagramExtra = dx;
      continue;
    }
    extra.push(r.raw(c));
  }
  if (extra.length) model.extra = extra;
  return { model, issues: r.issues };
}

// ../engine/src/dmn-write.ts
var DMN16 = {
  model: "https://www.omg.org/spec/DMN/20240513/MODEL/",
  dmndi: "https://www.omg.org/spec/DMN/20230324/DMNDI/",
  dc: "http://www.omg.org/spec/DMN/20180521/DC/",
  di: "http://www.omg.org/spec/DMN/20180521/DI/"
};
var href = (id) => id.includes("#") ? id : `#${id}`;
var num = (n) => String(Number.isFinite(n) ? Math.round(n * 1e3) / 1e3 : 0);
function baseAttrs(b, more = {}) {
  return { id: b.id, name: b.name, label: b.label, ...more, ...b.otherAttributes ?? {} };
}
function baseKids(b) {
  return [b.description !== void 0 ? textEl("description", b.description) : void 0, b.extensionElements];
}
function infoItem(name, v) {
  return el("variable" === name ? "variable" : name, { id: v.id, name: v.name, typeRef: v.typeRef }, [
    v.description !== void 0 ? textEl("description", v.description) : void 0
  ]);
}
function unary(name, u) {
  return u ? el(name, { id: u.id }, [textEl("text", u.text)]) : void 0;
}
function exprAttrs(x, more = {}) {
  return { id: x.id, label: x.label, typeRef: x.typeRef, ...more, ...x.otherAttributes ?? {} };
}
function literal(name, x) {
  return el(name, exprAttrs(x, { expressionLanguage: x.expressionLanguage }), [...baseKids(x), textEl("text", x.text)]);
}
function functionDefinition(name, f) {
  return el(name, exprAttrs(f, { kind: f.functionKind }), [
    ...baseKids(f),
    ...f.parameters.map((p) => infoItem("formalParameter", p)),
    f.body ? expression(f.body) : void 0
  ]);
}
function expressionElement(x) {
  return expression(x);
}
function expression(x) {
  switch (x.kind) {
    case "literal":
      return literal("literalExpression", x);
    case "function":
      return functionDefinition("functionDefinition", x);
    case "decisionTable":
      return el(
        "decisionTable",
        exprAttrs(x, {
          hitPolicy: x.hitPolicy,
          aggregation: x.hitPolicy === "COLLECT" ? x.aggregation : void 0,
          preferredOrientation: x.preferredOrientation,
          outputLabel: x.outputLabel
        }),
        [
          ...baseKids(x),
          ...x.inputs.map(
            (i) => el("input", { id: i.id, label: i.label }, [literal("inputExpression", i.expression), unary("inputValues", i.inputValues)])
          ),
          ...x.outputs.map(
            (o) => el("output", { id: o.id, name: o.name, label: o.label, typeRef: o.typeRef }, [
              unary("outputValues", o.outputValues),
              o.defaultOutputEntry ? literal("defaultOutputEntry", o.defaultOutputEntry) : void 0
            ])
          ),
          ...x.annotations.map((a) => el("annotation", { name: a.name })),
          ...x.rules.map(
            (r) => el("rule", { id: r.id }, [
              r.description !== void 0 ? textEl("description", r.description) : void 0,
              ...r.inputEntries.map(
                (c) => el("inputEntry", { id: c.id }, [c.description !== void 0 ? textEl("description", c.description) : void 0, textEl("text", c.text)])
              ),
              ...r.outputEntries.map(
                (c) => el("outputEntry", { id: c.id }, [c.description !== void 0 ? textEl("description", c.description) : void 0, textEl("text", c.text)])
              ),
              ...r.annotationEntries.map((t) => el("annotationEntry", {}, [textEl("text", t)]))
            ])
          )
        ]
      );
    case "context":
      return el("context", exprAttrs(x), [
        ...baseKids(x),
        ...x.entries.map(
          (e) => el("contextEntry", { id: e.id }, [e.variable ? infoItem("variable", e.variable) : void 0, e.expression ? expression(e.expression) : void 0])
        )
      ]);
    case "invocation":
      return el("invocation", exprAttrs(x), [
        ...baseKids(x),
        x.callee ? expression(x.callee) : void 0,
        ...x.bindings.map((b) => el("binding", {}, [infoItem("parameter", b.parameter), b.expression ? expression(b.expression) : void 0]))
      ]);
    case "list":
      return el("list", exprAttrs(x), [...baseKids(x), ...x.items.map(expression)]);
    case "relation":
      return el("relation", exprAttrs(x), [
        ...baseKids(x),
        ...x.columns.map((c) => infoItem("column", c)),
        ...x.rows.map((r) => el("row", { id: r.id }, r.cells.map(expression)))
      ]);
    case "conditional":
      return el("conditional", exprAttrs(x), [...baseKids(x), boxedPart("if", x.if), boxedPart("then", x.then), boxedPart("else", x.else)]);
    case "filter":
      return el("filter", exprAttrs(x), [...baseKids(x), boxedPart("in", x.in), boxedPart("match", x.match)]);
    case "for":
    case "some":
    case "every":
      return el(x.kind, exprAttrs(x, { iteratorVariable: x.variable || void 0 }), [
        ...baseKids(x),
        boxedPart("in", x.in),
        boxedPart(x.kind === "for" ? "return" : "satisfies", x.body)
      ]);
    case "unsupported":
      return x.xml;
  }
}
function boxedPart(name, p) {
  return el(name, { id: p.id, typeRef: p.typeRef }, [p.expression ? expression(p.expression) : void 0]);
}
function knowledge(list2) {
  return list2.map((k) => el("knowledgeRequirement", { id: k.id }, [el("requiredKnowledge", { href: href(k.requiredKnowledge) })]));
}
function authority(list2) {
  return list2.map(
    (a) => el("authorityRequirement", { id: a.id }, [
      a.requiredDecision !== void 0 ? el("requiredDecision", { href: href(a.requiredDecision) }) : void 0,
      a.requiredInput !== void 0 ? el("requiredInput", { href: href(a.requiredInput) }) : void 0,
      a.requiredAuthority !== void 0 ? el("requiredAuthority", { href: href(a.requiredAuthority) }) : void 0
    ])
  );
}
function itemDefinition(name, t) {
  return el(name, baseAttrs(t, { isCollection: t.isCollection ? "true" : void 0 }), [
    ...baseKids(t),
    t.typeRef !== void 0 ? textEl("typeRef", t.typeRef) : void 0,
    unary("allowedValues", t.allowedValues),
    unary("typeConstraint", t.typeConstraint),
    ...t.components.map((c) => itemDefinition("itemComponent", c)),
    t.functionItem,
    ...t.extra ?? []
  ]);
}
function drgElement(d) {
  switch (d.kind) {
    case "inputData":
      return el("inputData", baseAttrs(d), [...baseKids(d), infoItem("variable", d.variable), ...d.extra ?? []]);
    case "decision":
      return el("decision", baseAttrs(d), [
        ...baseKids(d),
        d.question !== void 0 ? textEl("question", d.question) : void 0,
        d.allowedAnswers !== void 0 ? textEl("allowedAnswers", d.allowedAnswers) : void 0,
        infoItem("variable", d.variable),
        ...d.informationRequirements.map(
          (r) => el("informationRequirement", { id: r.id }, [
            r.requiredDecision !== void 0 ? el("requiredDecision", { href: href(r.requiredDecision) }) : void 0,
            r.requiredInput !== void 0 ? el("requiredInput", { href: href(r.requiredInput) }) : void 0
          ])
        ),
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...d.extra ?? [],
        d.expression ? expression(d.expression) : void 0
      ]);
    case "bkm":
      return el("businessKnowledgeModel", baseAttrs(d), [
        ...baseKids(d),
        infoItem("variable", d.variable),
        d.encapsulatedLogic ? functionDefinition("encapsulatedLogic", d.encapsulatedLogic) : void 0,
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...d.extra ?? []
      ]);
    case "decisionService":
      return el("decisionService", baseAttrs(d), [
        ...baseKids(d),
        infoItem("variable", d.variable),
        ...d.outputDecisions.map((r) => el("outputDecision", { href: href(r) })),
        ...d.encapsulatedDecisions.map((r) => el("encapsulatedDecision", { href: href(r) })),
        ...d.inputDecisions.map((r) => el("inputDecision", { href: href(r) })),
        ...d.inputData.map((r) => el("inputData", { href: href(r) })),
        ...d.extra ?? []
      ]);
    case "knowledgeSource":
      return el("knowledgeSource", baseAttrs(d, { locationURI: d.locationURI }), [
        ...baseKids(d),
        ...authority(d.authorityRequirements),
        d.type !== void 0 ? textEl("type", d.type) : void 0,
        ...d.extra ?? []
      ]);
  }
}
function artifact(a) {
  switch (a.kind) {
    case "textAnnotation":
      return el("textAnnotation", baseAttrs(a, { textFormat: a.textFormat }), [...baseKids(a), textEl("text", a.text), ...a.extra ?? []]);
    case "association":
      return el("association", baseAttrs(a, { associationDirection: a.associationDirection }), [
        ...baseKids(a),
        el("sourceRef", { href: href(a.sourceRef) }),
        el("targetRef", { href: href(a.targetRef) }),
        ...a.extra ?? []
      ]);
    case "group":
      return el("group", baseAttrs(a), [...baseKids(a), ...a.extra ?? []]);
  }
}
function diagram(d) {
  return el("dmndi:DMNDiagram", { id: d.id, name: d.name, ...d.otherAttributes ?? {} }, [
    d.size ? el("dmndi:Size", { width: num(d.size.width), height: num(d.size.height) }) : void 0,
    ...d.shapes.map(
      (s) => el(
        "dmndi:DMNShape",
        { id: s.id, dmnElementRef: s.dmnElementRef, isCollapsed: s.isCollapsed === void 0 ? void 0 : String(s.isCollapsed), ...s.otherAttributes ?? {} },
        [el("dc:Bounds", { x: num(s.bounds.x), y: num(s.bounds.y), width: num(s.bounds.width), height: num(s.bounds.height) }), ...s.extra ?? []]
      )
    ),
    ...d.edges.map(
      (e) => el(
        "dmndi:DMNEdge",
        { id: e.id, dmnElementRef: e.dmnElementRef, sourceElement: e.sourceElement, targetElement: e.targetElement, ...e.otherAttributes ?? {} },
        [...e.waypoints.map((p) => el("di:waypoint", { x: num(p.x), y: num(p.y) })), ...e.extra ?? []]
      )
    ),
    ...d.extra ?? []
  ]);
}
function modelToXml(model) {
  const ns = { xmlns: DMN16.model };
  const hasDiagram = model.diagrams.length > 0 || (model.diagramExtra?.length ?? 0) > 0;
  ns["xmlns:dmndi"] = DMN16.dmndi;
  ns["xmlns:dc"] = DMN16.dc;
  ns["xmlns:di"] = DMN16.di;
  for (const prefix of Object.keys(model.namespaces ?? {})) {
    if (prefix === "dmndi" || prefix === "dc" || prefix === "di" || prefix === "") continue;
    ns[`xmlns:${prefix}`] = model.namespaces[prefix];
  }
  return el(
    "definitions",
    {
      ...ns,
      id: model.id,
      name: model.name,
      namespace: model.namespace,
      exporter: model.exporter,
      exporterVersion: model.exporterVersion,
      expressionLanguage: model.expressionLanguage,
      typeLanguage: model.typeLanguage,
      ...model.otherAttributes ?? {}
    },
    [
      ...baseKids(model),
      ...model.imports.map(
        (i) => el("import", baseAttrs(i, { namespace: i.namespace, locationURI: i.locationURI, importType: i.importType }), [...baseKids(i), ...i.extra ?? []])
      ),
      ...model.itemDefinitions.map((t) => itemDefinition("itemDefinition", t)),
      ...model.drgElements.map(drgElement),
      ...model.artifacts.map(artifact),
      ...model.extra ?? [],
      hasDiagram ? el("dmndi:DMNDI", {}, [...model.diagrams.map(diagram), ...model.diagramExtra ?? []]) : void 0
    ]
  );
}
function serializeDmn(model) {
  return writeXml(modelToXml(model));
}
var counter = 0;
function createModel(name = "New model") {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "model";
  return {
    id: `definitions_${Date.now().toString(36)}${(counter++).toString(36)}`,
    name,
    namespace: `https://example.org/dmn/${slug}`,
    sourceVersion: "1.6",
    namespaces: {},
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: []
  };
}

// ../engine/src/dmn-patch.ts
var NotInPlace = class extends Error {
};
var giveUp = (why) => {
  throw new NotInPlace(why);
};
var DIAGRAM = "DMNDI";
var REQUIREMENTS = /* @__PURE__ */ new Set(["informationRequirement", "knowledgeRequirement", "authorityRequirement"]);
function parts(el2) {
  const hasElement = el2.children.some(isElement);
  return el2.children.filter((c) => isElement(c) || isText(c) && (c.cdata || !hasElement || c.text.trim() !== ""));
}
function kindOf(el2) {
  const p = parts(el2);
  if (!p.length) return "empty";
  const elements = p.filter(isElement).length;
  return elements === p.length ? "elements" : elements === 0 ? "text" : "mixed";
}
var textIn = (el2) => el2.children.map((c) => isText(c) ? c.text : "").join("");
function sameAttributes(a, b) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
function same(a, b) {
  if (a.name !== b.name || !sameAttributes(a.attributes, b.attributes)) return false;
  const ka = kindOf(a);
  if (ka !== kindOf(b)) return false;
  if (ka === "text") return textIn(a) === textIn(b);
  const pa = parts(a);
  const pb = parts(b);
  if (pa.length !== pb.length) return false;
  return pa.every((x, i) => {
    const y = pb[i];
    return isElement(x) ? isElement(y) && same(x, y) : isText(x) && isText(y) && x.text === y.text;
  });
}
function print(el2) {
  const attrs = Object.keys(el2.attributes).sort().map((k) => `${k}=${JSON.stringify(el2.attributes[k])}`).join(" ");
  const kids = kindOf(el2) === "text" ? JSON.stringify(textIn(el2)) : parts(el2).map((c) => isElement(c) ? print(c) : JSON.stringify(c.text)).join("");
  return `<${el2.name} ${attrs}>${kids}</>`;
}
var token = (el2) => el2.attributes.id !== void 0 ? `${el2.name}#${el2.attributes.id}` : `${el2.name}=${print(el2)}`;
var MAX_COMPARE = 4e6;
function steps(old, now) {
  const a = old.map(token);
  const b = now.map(token);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n * m > MAX_COMPARE) giveUp("too many children changed places");
  const out = [];
  let i = 0;
  let j = 0;
  for (; i < head; i++, j++) out.push({ old: i, now: j });
  const table = [];
  for (let r = 0; r <= n; r++) table.push(new Uint32Array(m + 1));
  for (let r = n - 1; r >= 0; r--) for (let c = m - 1; c >= 0; c--) table[r][c] = a[head + r] === b[head + c] ? table[r + 1][c + 1] + 1 : Math.max(table[r + 1][c], table[r][c + 1]);
  const between2 = (toI, toJ) => {
    while (i < toI && j < toJ && old[i].name === now[j].name) out.push({ old: i++, now: j++ });
    while (i < toI) out.push({ old: i++ });
    while (j < toJ) out.push({ now: j++ });
  };
  let x = 0;
  let y = 0;
  while (x < n && y < m) {
    if (a[head + x] === b[head + y]) {
      between2(head + x, head + y);
      out.push({ old: i++, now: j++ });
      x++;
      y++;
    } else if (table[x + 1][y] >= table[x][y + 1]) x++;
    else y++;
  }
  between2(head + n, head + m);
  for (let k = 0; k < tail; k++) out.push({ old: i++, now: j++ });
  return out;
}
function indentAt(source, at) {
  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(source.slice(lineStart, at))[0];
}
function inPlace(original, model, options) {
  const source = lineFeedsOnly(original);
  const spans = /* @__PURE__ */ new Map();
  const fileRoot = parseXml(source, spans);
  const read = parseDmn(source);
  if (!read.model) return giveUp("the file cannot be read");
  if (fileRoot.name !== "definitions" || fileRoot.attributes.xmlns !== DMN16.model) return giveUp("not a plain DMN 1.6 file");
  const canon = modelToXml(read.model);
  let next = modelToXml(model);
  if (options.keepDiagram) {
    const diagram2 = canon.children.find((c) => isElement(c) && localName(c.name) === DIAGRAM);
    const others = next.children.filter((c) => !(isElement(c) && localName(c.name) === DIAGRAM));
    next = { ...next, children: diagram2 ? [...others, diagram2] : others };
  }
  if (same(next, canon)) return original;
  const pointedAt = /* @__PURE__ */ new Set();
  const collect = (el2) => {
    const ref = el2.attributes.dmnElementRef;
    if (ref !== void 0) pointedAt.add(ref.replace(/^#/, ""));
    el2.children.forEach((c) => isElement(c) && collect(c));
  };
  next.children.forEach((c) => isElement(c) && localName(c.name) === DIAGRAM && collect(c));
  const unit = /\n([ \t]+)</.exec(source.slice(spans.get(fileRoot).openEnd))?.[1] ?? "  ";
  const prefixes = /* @__PURE__ */ new Set();
  const notePrefixes = (el2) => {
    for (const name of [el2.name, ...Object.keys(el2.attributes)]) {
      const at = name.indexOf(":");
      if (at > 0 && !name.startsWith("xmlns:") && !name.startsWith("xml:")) prefixes.add(name.slice(0, at));
    }
    el2.children.forEach((c) => isElement(c) && notePrefixes(c));
  };
  const fresh = (el2, indent) => {
    notePrefixes(el2);
    return writeXml(el2, { declaration: false, indent: unit, prefix: indent }).slice(indent.length).replace(/\n$/, "");
  };
  const startTag = (span, changes, selfClosing) => {
    let tagEnd = span.openEnd - (span.selfClosing ? 2 : 1);
    while (/\s/.test(source[tagEnd - 1])) tagEnd--;
    const edits2 = [];
    let added = "";
    for (const key of Object.keys(changes)) {
      const value = changes[key];
      const place = span.attributes[key];
      if (value === void 0) {
        if (place) edits2.push({ from: place.from, to: place.valueEnd + 1, text: "" });
      } else {
        const text2 = place?.quote === "'" ? escapeAttribute(value).replace(/'/g, "&apos;") : escapeAttribute(value);
        if (place) edits2.push({ from: place.valueStart, to: place.valueEnd, text: text2 });
        else added += ` ${key}="${text2}"`;
      }
    }
    edits2.sort((a, b) => b.from - a.from);
    let tag = source.slice(span.start, tagEnd);
    for (const e of edits2) tag = tag.slice(0, e.from - span.start) + e.text + tag.slice(e.to - span.start);
    return tag + added + (selfClosing ? "/>" : ">");
  };
  let rootChanges = {};
  const write = (now, old, file) => {
    const span = spans.get(file);
    if (same(now, old)) return { text: source.slice(span.start, span.end), element: old };
    const whole = () => ({ text: fresh(now, indentAt(source, span.start)), element: now });
    if (localName(file.name) !== localName(now.name) || now.name !== old.name) return whole();
    const changes = {};
    const attributes = {};
    for (const key of Object.keys(old.attributes)) {
      if (now.attributes[key] === void 0) changes[key] = void 0;
      else attributes[key] = now.attributes[key];
    }
    for (const key of Object.keys(now.attributes)) {
      const value = now.attributes[key];
      if (old.attributes[key] === value) continue;
      if (key === "id" && old.attributes.id === void 0 && REQUIREMENTS.has(now.name) && !pointedAt.has(value)) continue;
      changes[key] = value;
      attributes[key] = value;
    }
    for (const key of Object.keys(changes)) {
      const inFile = file.attributes[key];
      if (inFile !== old.attributes[key] && !(key.startsWith("xmlns:") && inFile === void 0)) return whole();
    }
    const isRoot = file === fileRoot;
    if (isRoot) rootChanges = changes;
    const tag = (selfClosing) => isRoot ? "\0" : startTag(span, changes, selfClosing);
    const element = (children2) => ({ name: now.name, attributes, children: children2 });
    const kinds = [kindOf(now), kindOf(old), kindOf(file)];
    if (kinds.includes("mixed")) return whole();
    if (kinds.every((k) => k === "text" || k === "empty")) {
      const text2 = textIn(now);
      if (text2 === textIn(old)) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element(now.children) };
      if (text2 === "") return { text: span.selfClosing ? tag(true) : tag(false) + source.slice(span.closeStart, span.end), element: element([]) };
      const first = file.children.find(isText);
      const cdata = first?.cdata === true && !text2.includes("]]>");
      const body2 = cdata ? `<![CDATA[${text2}]]>` : escapeText(text2);
      return { text: tag(false) + body2 + (span.selfClosing ? `</${file.name}>` : source.slice(span.closeStart, span.end)), element: element([{ text: text2 }]) };
    }
    if (!kinds.every((k) => k === "elements" || k === "empty")) return whole();
    const nowKids = parts(now);
    const oldKids = parts(old);
    const fileKids = parts(file);
    if (fileKids.length !== oldKids.length || fileKids.some((f, i) => localName(f.name) !== localName(oldKids[i].name))) return whole();
    const gaps = [];
    let at = span.openEnd;
    for (const f of fileKids) {
      const s = spans.get(f);
      gaps.push(source.slice(at, s.start));
      at = s.end;
    }
    const tail = source.slice(at, span.closeStart);
    const ownIndent = indentAt(source, span.start);
    const onLines = fileKids.length ? gaps[0].includes("\n") : true;
    const childIndent = fileKids.length ? onLines ? /[ \t]*$/.exec(gaps[0])[0] : "" : ownIndent + unit;
    const before2 = onLines ? "\n" + childIndent : "";
    const out = [];
    const children = [];
    for (const step of steps(oldKids, nowKids)) {
      if (step.old !== void 0 && step.now !== void 0) {
        const made2 = write(nowKids[step.now], oldKids[step.old], fileKids[step.old]);
        out.push(gaps[step.old], made2.text);
        children.push(made2.element);
      } else if (step.old !== void 0) {
        if (gaps[step.old].trim() !== "") out.push(gaps[step.old].replace(/\s+$/, ""));
      } else {
        out.push(before2, fresh(nowKids[step.now], childIndent));
        children.push(nowKids[step.now]);
      }
    }
    if (!fileKids.length) {
      if (!children.length) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element([]) };
      return { text: tag(false) + out.join("") + "\n" + ownIndent + `</${file.name}>`, element: element(children) };
    }
    return { text: tag(false) + out.join("") + tail + source.slice(span.closeStart, span.end), element: element(children) };
  };
  const made = write(next, canon, fileRoot);
  const rootSpan = spans.get(fileRoot);
  let body = made.text;
  if (body.startsWith("\0")) {
    const changes = { ...rootChanges };
    for (const prefix of prefixes) {
      const key = "xmlns:" + prefix;
      const wanted2 = next.attributes[key];
      if (wanted2 === void 0) return giveUp(`the prefix "${prefix}" has no namespace`);
      if (fileRoot.attributes[key] === void 0) changes[key] = wanted2;
      else if (fileRoot.attributes[key] !== wanted2) return giveUp(`the prefix "${prefix}" means something else in the file`);
    }
    body = startTag(rootSpan, changes, rootSpan.selfClosing && body.length === 1) + body.slice(1);
  }
  const text = source.slice(0, rootSpan.start) + body + source.slice(rootSpan.end);
  const again = parseDmn(text);
  if (!again.model || !same(modelToXml(again.model), made.element)) return giveUp("the new text does not read as the model");
  return original.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
}
function serializeDmnInPlace(model, original, options = {}) {
  try {
    return inPlace(original, model, options);
  } catch {
    if (options.keepDiagram) {
      let onDisk;
      try {
        onDisk = parseDmn(original).model ?? void 0;
      } catch {
        onDisk = void 0;
      }
      if (onDisk) return serializeDmn({ ...model, diagrams: onDisk.diagrams, diagramExtra: onDisk.diagramExtra });
    }
    return serializeDmn(model);
  }
}

// ../engine/src/imports.ts
function isDmnImport(imp) {
  return imp.importType.trim() === "" || classifyNamespace(imp.importType.trim()) === "model";
}
function listImports(model) {
  return model.imports.filter(isDmnImport);
}
function describeImport(imp) {
  const name = imp.name.trim() ? `"${imp.name.trim()}"` : "without a name";
  return `${name} (namespace ${imp.namespace || "(empty)"}${imp.locationURI ? `, file ${imp.locationURI}` : ""})`;
}
function importIssue(severity, code, message, imp) {
  return { severity, code, message, elementId: imp.id, elementName: imp.name };
}
function accept(loaded, imp, from, issues) {
  if (loaded === void 0 || loaded === null) {
    issues.push(
      importIssue("error", "IMPORT_MISSING", `The model "${from.name}" imports the model ${describeImport(imp)}, but that model was not found. Add the file, or correct the import.`, imp)
    );
    return void 0;
  }
  let model;
  if (typeof loaded === "string") {
    const parsed = parseDmn(loaded);
    model = parsed.model;
    if (!model) {
      const why = parsed.issues[0]?.message ?? "It is not a DMN file.";
      issues.push(importIssue("error", "IMPORT_UNREADABLE", `The file of the import ${describeImport(imp)} cannot be read: ${why}`, imp));
      return void 0;
    }
  } else model = loaded;
  if (model.namespace !== imp.namespace) {
    issues.push(
      importIssue(
        "error",
        "IMPORT_NAMESPACE_MISMATCH",
        `The import ${describeImport(imp)} of the model "${from.name}" points to a model with another namespace: "${model.name}" has the namespace ${model.namespace || "(empty)"}. Correct the namespace of the import, or choose the right file.`,
        imp
      )
    );
    return void 0;
  }
  return model;
}
function resolveImports(model, load) {
  const imports = {};
  const issues = [];
  const failed = /* @__PURE__ */ new Set();
  const queue = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded;
      try {
        loaded = load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue("error", "IMPORT_MISSING", `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before2 = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before2; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}
async function resolveImportsAsync(model, load) {
  const imports = {};
  const issues = [];
  const failed = /* @__PURE__ */ new Set();
  const queue = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded;
      try {
        loaded = await load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue("error", "IMPORT_MISSING", `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before2 = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before2; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}

// ../engine/src/feel/decimal.ts
var PRECISION = 34;
var SAFE_DIGITS = 15;
var FeelDecimal = class {
  constructor(coefficient, exponent) {
    this.coefficient = coefficient;
    this.exponent = exponent;
  }
  toString() {
    return plain(this.coefficient, this.exponent);
  }
  toNumber() {
    return Number(`${this.coefficient}e${this.exponent}`);
  }
};
var TEN = BigInt(10);
var ZERO = BigInt(0);
var ONE = BigInt(1);
var TWO = BigInt(2);
var pow10cache = [ONE];
function pow10(n) {
  for (let i = pow10cache.length; i <= n; i++) pow10cache.push(pow10cache[i - 1] * TEN);
  return pow10cache[n];
}
var abs = (c) => c < ZERO ? -c : c;
var digitCount = (c) => c === ZERO ? 1 : abs(c).toString().length;
function plain(c, e) {
  const neg = c < ZERO;
  let s = abs(c).toString();
  if (e >= 0) s += "0".repeat(e);
  else {
    const at = s.length + e;
    s = at > 0 ? `${s.slice(0, at)}.${s.slice(at)}` : `0.${"0".repeat(-at)}${s}`;
    s = s.replace(/0+$/, "").replace(/\.$/, "");
  }
  return (neg && s !== "0" ? "-" : "") + s;
}
function shiftRound(c, drop, mode, sticky = false) {
  if (drop <= 0) return c;
  const neg = c < ZERO;
  const a = abs(c);
  const unit = pow10(drop);
  let q = a / unit;
  const r = a % unit;
  const half = unit / TWO;
  const more = r > half || r === half && sticky;
  const tie = r === half && !sticky;
  const some = r !== ZERO || sticky;
  let up = false;
  switch (mode) {
    case "even":
      up = more || tie && q % TWO === ONE;
      break;
    case "halfUp":
      up = more || tie;
      break;
    case "halfDown":
      up = more;
      break;
    case "up":
      up = some;
      break;
    case "down":
      up = false;
      break;
    case "floor":
      up = neg && some;
      break;
    case "ceiling":
      up = !neg && some;
      break;
  }
  if (up) q += ONE;
  return neg ? -q : q;
}
function fit(d, sticky = false) {
  let { c, e } = d;
  const n = digitCount(c);
  if (n > PRECISION) {
    c = shiftRound(c, n - PRECISION, "even", sticky);
    e += n - PRECISION;
  }
  if (c === ZERO) return { c, e: 0 };
  while (c % TEN === ZERO) {
    c /= TEN;
    e++;
  }
  return { c, e };
}
function toNum(d, sticky = false) {
  const f = fit(d, sticky);
  if (f.c === ZERO) return 0;
  if (digitCount(f.c) <= SAFE_DIGITS) {
    const n = Number(`${f.c}e${f.e}`);
    const size = Math.abs(n);
    if (Number.isFinite(n) && size >= 1e-290 && size <= 1e290) return n;
  }
  if (f.e > 6e3 || f.e < -6e3) return null;
  return new FeelDecimal(f.c, f.e);
}
function parseDec(text) {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!m || !m[2] && !m[3]) return null;
  const frac = m[3] ?? "";
  const c = BigInt((m[2] || "0") + frac);
  return { c: m[1] === "-" ? -c : c, e: Number(m[4] ?? 0) - frac.length };
}
function toDec(n) {
  if (n instanceof FeelDecimal) return { c: n.coefficient, e: n.exponent };
  if (Number.isSafeInteger(n)) return { c: BigInt(n), e: 0 };
  return parseDec(String(n)) ?? { c: ZERO, e: 0 };
}
function align(a, b) {
  if (a.e === b.e) return [a.c, b.c, a.e];
  if (a.c === ZERO) return [ZERO, b.c, b.e];
  if (b.c === ZERO) return [a.c, ZERO, a.e];
  if (Math.abs(a.e - b.e) > 5e3) return a.e > b.e ? [a.c * pow10(80), b.c === ZERO ? ZERO : b.c < ZERO ? -ONE : ONE, a.e - 80] : [a.c === ZERO ? ZERO : a.c < ZERO ? -ONE : ONE, b.c * pow10(80), b.e - 80];
  return a.e > b.e ? [a.c * pow10(a.e - b.e), b.c, b.e] : [a.c, b.c * pow10(b.e - a.e), a.e];
}
function isNum(v) {
  return typeof v === "number" || v instanceof FeelDecimal;
}
function parseNum(text) {
  const d = parseDec(text);
  return d ? toNum(d) : null;
}
function numToNumber(n) {
  return typeof n === "number" ? n : n.toNumber();
}
function numToString(n) {
  if (n instanceof FeelDecimal) return n.toString();
  const d = toDec(n);
  return Number.isFinite(n) ? plain(d.c, d.e) : String(n);
}
function numCompare(a, b) {
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  const [x, y] = align(toDec(a), toDec(b));
  return x < y ? -1 : x > y ? 1 : 0;
}
function numNegate(a) {
  return typeof a === "number" ? -a : new FeelDecimal(-a.coefficient, a.exponent);
}
function numAbs(a) {
  return typeof a === "number" ? Math.abs(a) : new FeelDecimal(abs(a.coefficient), a.exponent);
}
function numIsInteger(a) {
  if (typeof a === "number") return Number.isInteger(a);
  return a.exponent >= 0;
}
function numAdd(a, b) {
  if (typeof a === "number" && typeof b === "number" && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const s = a + b;
    if (Number.isSafeInteger(s) && Math.abs(s) < 1e15) return s;
  }
  const [x, y, e] = align(toDec(a), toDec(b));
  return toNum({ c: x + y, e });
}
function numSubtract(a, b) {
  return numAdd(a, numNegate(b));
}
function numMultiply(a, b) {
  if (typeof a === "number" && typeof b === "number" && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const p = a * b;
    if (Number.isSafeInteger(p) && Math.abs(p) < 1e15) return p;
  }
  const x = toDec(a);
  const y = toDec(b);
  return toNum({ c: x.c * y.c, e: x.e + y.e });
}
function numDivide(a, b) {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  const shift = Math.max(0, PRECISION + 3 + digitCount(y.c) - digitCount(x.c));
  const neg = x.c < ZERO !== y.c < ZERO;
  const top = abs(x.c) * pow10(shift);
  const bottom = abs(y.c);
  const q = top / bottom;
  const sticky = top % bottom !== ZERO;
  return toNum({ c: neg ? -q : q, e: x.e - y.e - shift }, sticky);
}
function numPower(a, b) {
  if (numIsInteger(b) && Math.abs(numToNumber(b)) <= 1e5) {
    let n = Math.abs(numToNumber(b));
    let result = 1;
    let base = a;
    while (n > 0 && result !== null && base !== null) {
      if (n % 2 === 1) result = numMultiply(result, base);
      n = Math.floor(n / 2);
      if (n > 0) base = numMultiply(base, base);
    }
    if (result === null || base === null) return null;
    return numToNumber(b) < 0 ? numDivide(1, result) : result;
  }
  const x = numToNumber(a);
  const y = numToNumber(b);
  const lost = (exact, binary2) => exact instanceof FeelDecimal && (!Number.isFinite(binary2) || binary2 === 0);
  if (lost(a, x) || lost(b, y)) return null;
  const v = Math.pow(x, y);
  return Number.isFinite(v) ? Number(v.toPrecision(SAFE_DIGITS)) : null;
}
function numRound(a, scale, mode) {
  const d = toDec(a);
  if (d.e >= -scale) return a;
  return toNum({ c: shiftRound(d.c, -scale - d.e, mode), e: -scale });
}
function numModulo(a, b) {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  if (Math.abs(x.e - y.e) > 12e3) return null;
  const e = Math.min(x.e, y.e);
  const top = x.c * pow10(x.e - e);
  const bottom = y.c * pow10(y.e - e);
  let rest = top % bottom;
  if (rest !== ZERO && rest < ZERO !== bottom < ZERO) rest += bottom;
  return toNum({ c: rest, e });
}

// ../engine/src/feel/parser.ts
var FeelSyntaxError = class extends Error {
  constructor(message, start, end) {
    super(message);
    this.start = start;
    this.end = end;
    this.name = "FeelSyntaxError";
  }
};
var NAME_START = /[\p{L}_?\p{Extended_Pictographic}\u{D800}-\u{DBFF}]/u;
var NAME_PART = /[\p{L}\p{N}_?\p{Extended_Pictographic}\u{D800}-\u{DFFF}\u{FE0F}\u{200D}]/u;
var OPS = ["**", "<=", ">=", "!=", "..", "->", "+", "-", "*", "/", "(", ")", "[", "]", "{", "}", ",", ":", ".", "<", ">", "=", "@"];
var BUILTIN_MEMBERS = ["start included", "end included", "time offset"];
var BUILTIN_TYPES = ["date and time", "days and time duration", "years and months duration"];
function firstWord(name) {
  return /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*/u.exec(name)?.[0];
}
function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ");
}
var SIMPLE_NAME = /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*$/u;
function buildNameIndex(names) {
  const index = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  for (const name of [...BUILTIN_MEMBERS, ...BUILTIN_TYPES, ...names]) {
    const norm = normalizeName(name);
    if (seen.has(norm) || SIMPLE_NAME.test(norm)) continue;
    seen.add(norm);
    const first = firstWord(norm);
    if (!first) continue;
    const list2 = index.get(first);
    if (list2) list2.push(norm.split(" "));
    else index.set(first, [norm.split(" ")]);
  }
  for (const list2 of index.values()) list2.sort((a, b) => b.join(" ").length - a.join(" ").length);
  return index;
}
var MAX_DEPTH = 250;
var Parser = class {
  constructor(src, options = {}) {
    this.src = src;
    this.pos = 0;
    /** Names that the expression itself defines (context keys, loop variables, parameters). */
    this.known = /* @__PURE__ */ new Map();
    this.noFilter = false;
    this.depth = 0;
    this.base = options.index ?? buildNameIndex(options.names ?? []);
    this.advance();
  }
  // ------------------------------------------------------------ names with spaces
  addName(name) {
    const norm = normalizeName(name);
    if (SIMPLE_NAME.test(norm)) return false;
    const first = firstWord(norm);
    if (!first) return false;
    if (this.base.get(first)?.some((p) => p.join(" ") === norm)) return false;
    const list2 = this.known.get(first) ?? [];
    if (list2.some((p) => p.join(" ") === norm)) return false;
    list2.push(norm.split(" "));
    list2.sort((a, b) => b.join(" ").length - a.join(" ").length);
    this.known.set(first, list2);
    return true;
  }
  removeName(name) {
    const norm = normalizeName(name);
    const first = firstWord(norm);
    if (!first) return;
    const list2 = this.known.get(first);
    if (!list2) return;
    const i = list2.findIndex((p) => p.join(" ") === norm);
    if (i >= 0) list2.splice(i, 1);
  }
  /** Runs `fn` with extra names in scope. */
  withNames(names, fn) {
    const added = names.filter((n) => this.addName(n));
    try {
      return fn();
    } finally {
      for (const n of added) this.removeName(n);
    }
  }
  /** If a known name with spaces starts at the current token, returns it and where it ends. */
  matchKnown() {
    if (this.tok.type !== "name") return void 0;
    const local = this.known.get(this.tok.text);
    const shared = this.base.get(this.tok.text);
    if (!local && !shared) return void 0;
    const a = local ? this.matchIn(local) : void 0;
    const b = shared ? this.matchIn(shared) : void 0;
    return a && b ? a.end >= b.end ? a : b : a ?? b;
  }
  matchIn(list2) {
    const src = this.src;
    outer: for (const parts2 of list2) {
      let p = this.tok.start;
      for (let i = 0; i < parts2.length; i++) {
        if (i > 0) {
          const ws = p;
          while (p < src.length && /\s/.test(src[p])) p++;
          if (p === ws) continue outer;
        }
        if (!src.startsWith(parts2[i], p)) continue outer;
        p += parts2[i].length;
      }
      const last = parts2[parts2.length - 1];
      if (p < src.length && NAME_PART.test(src[p]) && NAME_PART.test(last[last.length - 1])) continue;
      return { name: parts2.join(" "), end: p };
    }
    return void 0;
  }
  // ------------------------------------------------------------ lexer
  fail(message, start = this.tok.start, end = this.tok.end) {
    throw new FeelSyntaxError(message, start, Math.max(end, start));
  }
  lex(from) {
    const src = this.src;
    let p = from;
    for (; ; ) {
      while (p < src.length && /\s/.test(src[p])) p++;
      if (src.startsWith("//", p)) {
        while (p < src.length && src[p] !== "\n") p++;
      } else if (src.startsWith("/*", p)) {
        const end = src.indexOf("*/", p + 2);
        if (end < 0) this.fail("The comment is not closed with */", p, src.length);
        p = end + 2;
      } else break;
    }
    if (p >= src.length) return { type: "eof", text: "", start: src.length, end: src.length };
    const c = src[p];
    if (c >= "0" && c <= "9" || c === "." && src[p + 1] >= "0" && src[p + 1] <= "9") {
      const m = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p, p + 400));
      const value = parseNum(m[0]);
      if (value === null) this.fail(`The number ${m[0]} is too large or too small (the limits are about 1e6000 and 1e-6000)`, p, p + m[0].length);
      return { type: "num", text: m[0], value, start: p, end: p + m[0].length };
    }
    if (c === '"') return this.lexString(p, p);
    if (c === "@" && src[p + 1] === '"') {
      const s = this.lexString(p + 1, p);
      return { ...s, type: "temporal" };
    }
    if (NAME_START.test(c)) {
      let e = p + 1;
      while (e < src.length && NAME_PART.test(src[e])) e++;
      return { type: "name", text: src.slice(p, e), start: p, end: e };
    }
    for (const op of OPS) if (src.startsWith(op, p)) return { type: "op", text: op, start: p, end: p + op.length };
    return this.fail(`The character '${c}' is not allowed here`, p, p + 1);
  }
  lexString(quote, start) {
    const src = this.src;
    let p = quote + 1;
    let value = "";
    for (; ; ) {
      if (p >= src.length) this.fail('The text is not closed with a quote (")', start, src.length);
      const c = src[p];
      if (c === '"') break;
      if (c === "\\") {
        const n = src[p + 1];
        const simple = { n: "\n", t: "	", r: "\r", '"': '"', "'": "'", "\\": "\\", "/": "/", b: "\b", f: "\f" };
        if (n in simple) {
          value += simple[n];
          p += 2;
        } else if (n === "u" && /^[0-9a-fA-F]{4}/.test(src.slice(p + 2, p + 6))) {
          value += String.fromCharCode(parseInt(src.slice(p + 2, p + 6), 16));
          p += 6;
        } else if (n === "U" && /^[0-9a-fA-F]{6}/.test(src.slice(p + 2, p + 8))) {
          value += String.fromCodePoint(parseInt(src.slice(p + 2, p + 8), 16));
          p += 8;
        } else {
          value += c;
          p++;
        }
      } else {
        value += c;
        p++;
      }
    }
    return { type: "str", text: src.slice(start, p + 1), value, start, end: p + 1 };
  }
  advance() {
    const prev = this.tok;
    this.tok = this.lex(this.pos);
    this.pos = this.tok.end;
    return prev;
  }
  reset(pos) {
    this.pos = pos;
    this.advance();
  }
  atEnd() {
    return this.tok.type === "eof";
  }
  isOp(text) {
    return this.tok.type === "op" && this.tok.text === text;
  }
  isKw(text) {
    return this.tok.type === "name" && this.tok.text === text;
  }
  eatOp(text) {
    if (this.isOp(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  eatKw(text) {
    if (this.isKw(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  describe() {
    return this.atEnd() ? "the end of the text" : `'${this.tok.text}'`;
  }
  expectOp(text, context) {
    if (!this.eatOp(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }
  expectKw(text, context) {
    if (!this.eatKw(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }
  // ------------------------------------------------------------ entry points
  parseExpression() {
    if (this.atEnd()) this.fail("The expression is empty");
    const n = this.expression();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the expression`);
    return n;
  }
  /** Unary tests: the content of a decision table input cell or of allowed values. */
  parseUnaryTests() {
    const start = this.tok.start;
    if (this.atEnd()) return { type: "any", start: 0, end: this.src.length };
    if (this.isOp("-")) {
      const save = this.tok.start;
      this.advance();
      if (this.atEnd()) return { type: "any", start, end: this.src.length };
      this.reset(save);
    }
    if (this.isKw("not")) {
      const save = this.tok.start;
      this.advance();
      if (this.isOp("(")) {
        this.advance();
        try {
          const tests2 = this.unaryTestList();
          if (this.isOp(")")) {
            this.advance();
            if (this.atEnd()) return { type: "unaryTests", tests: tests2, negate: true, start, end: this.src.length };
          }
        } catch (e) {
          if (!(e instanceof FeelSyntaxError)) throw e;
        }
      }
      this.reset(save);
    }
    const tests = this.unaryTestList();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the test`);
    return { type: "unaryTests", tests, negate: false, start, end: this.src.length };
  }
  unaryTestList() {
    const tests = [this.unaryTest()];
    while (this.eatOp(",")) tests.push(this.unaryTest());
    return tests;
  }
  unaryTest(narrow = false) {
    const t = this.tok;
    if (narrow && !(t.type === "op" && ["=", "!="].includes(t.text))) return this.additive();
    if (t.type === "op" && ["<", "<=", ">", ">=", "=", "!="].includes(t.text)) {
      this.advance();
      const expr = this.additive();
      return { type: "unaryCmp", op: t.text, expr, start: t.start, end: expr.end };
    }
    return this.expression();
  }
  // ------------------------------------------------------------ expressions
  expression() {
    if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
    try {
      return this.orExpr();
    } finally {
      this.depth--;
    }
  }
  orExpr() {
    let left = this.andExpr();
    while (this.isKw("or")) {
      this.advance();
      const right = this.andExpr();
      left = { type: "binary", op: "or", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  andExpr() {
    let left = this.comparison();
    while (this.isKw("and")) {
      this.advance();
      const right = this.comparison();
      left = { type: "binary", op: "and", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  comparison() {
    let left = this.additive();
    for (; ; ) {
      const t = this.tok;
      if (t.type === "op" && ["=", "!=", "<", "<=", ">", ">="].includes(t.text)) {
        this.advance();
        const right = this.additive();
        left = { type: "binary", op: t.text, left, right, start: left.start, end: right.end };
      } else if (this.isKw("between")) {
        this.advance();
        const low = this.additive();
        this.expectKw("and", "after the first value of 'between'");
        const high = this.additive();
        left = { type: "between", expr: left, low, high, start: left.start, end: high.end };
      } else if (this.isKw("in")) {
        this.advance();
        const tests = this.inTests();
        left = { type: "in", expr: left, tests, start: left.start, end: tests[tests.length - 1].end };
      } else if (this.isKw("instance")) {
        this.advance();
        this.expectKw("of", "after 'instance'");
        const of = this.typeNode();
        left = { type: "instanceOf", expr: left, of, start: left.start, end: this.tok.start };
      } else return left;
    }
  }
  inTests() {
    if (this.isOp("(")) {
      const save = this.tok.start;
      try {
        this.advance();
        const tests = this.unaryTestList();
        if (this.eatOp(")")) return tests;
      } catch (e) {
        if (!(e instanceof FeelSyntaxError)) throw e;
      }
      this.reset(save);
    }
    return [this.unaryTest(true)];
  }
  additive() {
    let left = this.multiplicative();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.advance().text;
      const right = this.multiplicative();
      left = { type: "binary", op, left, right, start: left.start, end: right.end };
    }
    return left;
  }
  multiplicative() {
    let left = this.exponent();
    while (this.isOp("*") || this.isOp("/")) {
      const op = this.advance().text;
      const right = this.exponent();
      left = { type: "binary", op, left, right, start: left.start, end: right.end };
    }
    return left;
  }
  exponent() {
    let left = this.unary();
    while (this.isOp("**")) {
      this.advance();
      const right = this.unary();
      left = { type: "binary", op: "**", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  unary() {
    if (this.isOp("-")) {
      const t = this.advance();
      if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
      try {
        const expr = this.unary();
        return { type: "neg", expr, start: t.start, end: expr.end };
      } finally {
        this.depth--;
      }
    }
    return this.postfix();
  }
  postfix() {
    const noFilter = this.noFilter;
    this.noFilter = false;
    let node = this.primary();
    for (; ; ) {
      if (this.isOp(".")) {
        this.advance();
        const m = this.matchKnown();
        let name;
        let end;
        if (m) {
          name = m.name;
          end = m.end;
          this.reset(m.end);
        } else if (this.tok.type === "name") {
          name = this.tok.text;
          end = this.tok.end;
          this.advance();
        } else return this.fail(`A name is expected after '.', but found ${this.describe()}`);
        node = { type: "path", expr: node, name, start: node.start, end };
      } else if (this.isOp("[") && !noFilter) {
        this.advance();
        const filter2 = this.expression();
        const end = this.tok.end;
        this.expectOp("]", "to close the filter");
        node = { type: "filter", expr: node, filter: filter2, start: node.start, end };
      } else if (this.isOp("(")) {
        node = this.call(node);
      } else break;
    }
    this.noFilter = noFilter;
    return node;
  }
  call(fn) {
    this.advance();
    const args = [];
    let names;
    if (!this.isOp(")")) {
      for (; ; ) {
        const named = this.namedArgument();
        if (named !== void 0) {
          if (!names) {
            if (args.length) this.fail("Do not mix arguments with a name and arguments without a name");
            names = [];
          }
          names.push(named);
        } else if (names) this.fail("Do not mix arguments with a name and arguments without a name");
        args.push(this.expression());
        if (!this.eatOp(",")) break;
      }
    }
    const end = this.tok.end;
    this.expectOp(")", "to close the argument list");
    return { type: "call", fn, args, ...names ? { names } : {}, start: fn.start, end };
  }
  /** Reads `name :` in front of an argument, if it is there. */
  namedArgument() {
    if (this.tok.type !== "name") return void 0;
    const save = this.tok.start;
    const words = [];
    while (this.tok.type === "name") words.push(this.advance().text);
    if (this.isOp(":") && words.length) {
      this.advance();
      return words.join(" ");
    }
    this.reset(save);
    return void 0;
  }
  /** Reads a new name (it may have spaces) up to one of the stop tokens. */
  newName(stop, what) {
    if (this.tok.type === "str") return String(this.advance().value);
    const words = [];
    const start = this.tok.start;
    let end = start;
    while (!this.atEnd() && !stop(this)) {
      if (this.tok.type !== "name" && this.tok.type !== "num" && !(this.tok.type === "op" && ["+", "-", "*", "/", "."].includes(this.tok.text)))
        this.fail(`${this.describe()} is not allowed in ${what}`);
      end = this.tok.end;
      words.push(this.advance().text);
    }
    if (!words.length) this.fail(`${what[0].toUpperCase()}${what.slice(1)} is expected here, but found ${this.describe()}`);
    return normalizeName(this.src.slice(start, end));
  }
  primary() {
    const t = this.tok;
    switch (t.type) {
      case "eof":
        return this.fail("A value is expected here, but the text ends");
      case "num":
        this.advance();
        return { type: "num", value: t.value, start: t.start, end: t.end };
      case "str":
        this.advance();
        return { type: "str", value: t.value, start: t.start, end: t.end };
      case "temporal":
        this.advance();
        return { type: "temporal", value: t.value, start: t.start, end: t.end };
      case "name": {
        const m = this.matchKnown();
        if (m) {
          this.reset(m.end);
          return { type: "name", name: m.name, start: t.start, end: m.end };
        }
        switch (t.text) {
          case "true":
          case "false":
            this.advance();
            return { type: "bool", value: t.text === "true", start: t.start, end: t.end };
          case "null":
            this.advance();
            return { type: "null", start: t.start, end: t.end };
          case "if":
            return this.ifExpr();
          case "for":
            return this.forExpr();
          case "some":
          case "every":
            return this.quantified();
          case "function":
            return this.functionLiteral();
          case "then":
          case "else":
          case "in":
          case "return":
          case "satisfies":
          case "and":
          case "or":
          case "between":
          case "instance":
          case "of":
          case "external":
            return this.fail(`A value is expected here, but found the keyword '${t.text}'`);
        }
        this.advance();
        return { type: "name", name: t.text, start: t.start, end: t.end };
      }
    }
    switch (t.text) {
      case "(": {
        this.advance();
        const first = this.expression();
        if (this.isOp("..")) return this.rangeRest(t.start, first, false);
        this.expectOp(")", "to close '('");
        return first;
      }
      case "[": {
        this.advance();
        if (this.isOp("]")) {
          const end2 = this.advance().end;
          return { type: "list", items: [], start: t.start, end: end2 };
        }
        const first = this.expression();
        if (this.isOp("..")) return this.rangeRest(t.start, first, true);
        const items = [first];
        while (this.eatOp(",")) items.push(this.expression());
        const end = this.tok.end;
        this.expectOp("]", "to close the list");
        return { type: "list", items, start: t.start, end };
      }
      case "]": {
        this.advance();
        const first = this.expression();
        if (!this.isOp("..")) this.fail(`'..' is expected in the range, but found ${this.describe()}`);
        return this.rangeRest(t.start, first, false);
      }
      case "{":
        return this.contextLiteral();
      case "=":
      case "!=":
      case "<":
      case "<=":
      case ">":
      case ">=": {
        this.advance();
        const expr = this.additive();
        return { type: "unaryCmp", op: t.text, expr, start: t.start, end: expr.end };
      }
    }
    return this.fail(`A value is expected here, but found ${this.describe()}`);
  }
  rangeRest(start, low, lowInclusive) {
    this.advance();
    this.noFilter = true;
    const high = this.additive();
    this.noFilter = false;
    const t = this.tok;
    let highInclusive;
    if (this.isOp("]")) highInclusive = true;
    else if (this.isOp(")") || this.isOp("[")) highInclusive = false;
    else return this.fail(`']' or ')' is expected to close the range, but found ${this.describe()}`);
    this.advance();
    return { type: "range", low, high, lowInclusive, highInclusive, start, end: t.end };
  }
  contextLiteral() {
    const start = this.advance().start;
    const entries = [];
    const added = [];
    try {
      if (!this.isOp("}")) {
        for (; ; ) {
          const key = this.newName((p) => p.isOp(":"), "a context key");
          this.expectOp(":", "after the context key");
          const value = this.expression();
          entries.push({ key, value });
          if (this.addName(key)) added.push(key);
          if (!this.eatOp(",")) break;
        }
      }
      const end = this.tok.end;
      this.expectOp("}", "to close the context");
      return { type: "context", entries, start, end };
    } finally {
      for (const n of added) this.removeName(n);
    }
  }
  ifExpr() {
    const start = this.advance().start;
    const cond = this.expression();
    this.expectKw("then", "after the condition of 'if'");
    const then = this.expression();
    this.expectKw("else", "('if' always needs an 'else' part)");
    const els = this.expression();
    return { type: "if", cond, then, else: els, start, end: els.end };
  }
  iterators() {
    const list2 = [];
    const added = [];
    try {
      for (; ; ) {
        const name = this.newName((p) => p.isKw("in"), "a variable name");
        this.expectKw("in", "after the variable name");
        const first = this.expression();
        const it = { name, in: first };
        if (this.eatOp("..")) it.to = this.expression();
        list2.push(it);
        if (this.addName(name)) added.push(name);
        if (!this.eatOp(",")) break;
      }
    } finally {
      for (const n of added) this.removeName(n);
    }
    return list2;
  }
  forExpr() {
    const start = this.advance().start;
    const iterators = this.iterators();
    this.expectKw("return", "after the list of 'for'");
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: "for", iterators, body, start, end: body.end };
  }
  quantified() {
    const t = this.advance();
    const iterators = this.iterators();
    this.expectKw("satisfies", `after the list of '${t.text}'`);
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: "quantified", every: t.text === "every", iterators, body, start: t.start, end: body.end };
  }
  functionLiteral() {
    const start = this.advance().start;
    this.expectOp("(", "after 'function'");
    const params = [];
    if (!this.isOp(")")) {
      for (; ; ) {
        const name = this.newName((p) => p.isOp(":") || p.isOp(",") || p.isOp(")"), "a parameter name");
        const param = { name };
        if (this.eatOp(":")) param.type = this.typeNode();
        params.push(param);
        if (!this.eatOp(",")) break;
      }
    }
    this.expectOp(")", "to close the parameter list");
    const external = this.eatKw("external");
    const body = this.withNames(params.map((p) => p.name), () => this.expression());
    return { type: "function", params, body, external, start, end: body.end };
  }
  typeNode() {
    const m = this.matchKnown();
    if (m) {
      this.reset(m.end);
      return { kind: "named", name: m.name };
    }
    if (this.tok.type !== "name") this.fail(`A type name is expected here, but found ${this.describe()}`);
    const name = this.advance().text;
    if (this.isOp("<") && (name === "list" || name === "range" || name === "context" || name === "function")) {
      this.advance();
      if (name === "list" || name === "range") {
        const of = this.typeNode();
        this.expectOp(">", `to close ${name}<`);
        return { kind: name, of };
      }
      if (name === "context") {
        const fields = [];
        for (; ; ) {
          const field = this.newName((p) => p.isOp(":"), "a field name");
          this.expectOp(":", "after the field name");
          fields.push({ name: field, type: this.typeNode() });
          if (!this.eatOp(",")) break;
        }
        this.expectOp(">", "to close context<");
        return { kind: "context", fields };
      }
      const params = [];
      if (!this.isOp(">")) {
        for (; ; ) {
          params.push(this.typeNode());
          if (!this.eatOp(",")) break;
        }
      }
      this.expectOp(">", "to close function<");
      this.expectOp("->", "after the parameter types");
      return { kind: "function", params, result: this.typeNode() };
    }
    let full = name;
    while (this.isOp(".")) {
      this.advance();
      if (this.tok.type !== "name") this.fail(`A type name is expected after '.', but found ${this.describe()}`);
      full += "." + this.advance().text;
    }
    return { kind: "named", name: full };
  }
};

// ../engine/src/feel/values.ts
var FeelDate = class {
  constructor(year, month, day) {
    this.year = year;
    this.month = month;
    this.day = day;
  }
  toString() {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}`;
  }
};
var FeelTime = class {
  /** offset: seconds east of UTC, or null for a local time. zone: IANA zone name, or null. */
  constructor(hour, minute, second, offset = null, zone = null) {
    this.hour = hour;
    this.minute = minute;
    this.second = second;
    this.offset = offset;
    this.zone = zone;
  }
  toString() {
    return formatClock(this.hour, this.minute, this.second) + formatZone(this.offset, this.zone);
  }
};
var FeelDateTime = class {
  constructor(year, month, day, hour = 0, minute = 0, second = 0, offset = null, zone = null) {
    this.year = year;
    this.month = month;
    this.day = day;
    this.hour = hour;
    this.minute = minute;
    this.second = second;
    this.offset = offset;
    this.zone = zone;
  }
  toString() {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}T${formatClock(this.hour, this.minute, this.second)}${formatZone(this.offset, this.zone)}`;
  }
};
var FeelYMDuration = class {
  constructor(months) {
    this.months = months;
  }
  toString() {
    const m = Math.abs(this.months);
    const y = Math.floor(m / 12);
    const r = m % 12;
    return (this.months < 0 ? "-" : "") + "P" + (y ? `${y}Y` : "") + (r || !y ? `${r}M` : "");
  }
};
var FeelDTDuration = class {
  constructor(seconds) {
    this.seconds = seconds;
  }
  toString() {
    const [w, f = ""] = numToString(roundNumber(Math.abs(this.seconds))).split(".");
    let whole = Number(w);
    const d = Math.floor(whole / 86400);
    whole -= d * 86400;
    const h = Math.floor(whole / 3600);
    whole -= h * 3600;
    const mi = Math.floor(whole / 60);
    whole -= mi * 60;
    const s = f ? `${whole}.${f}` : String(whole);
    let out = (this.seconds < 0 ? "-" : "") + "P" + (d ? `${d}D` : "");
    if (h || mi || s !== "0" || !d) out += "T" + (h ? `${h}H` : "") + (mi ? `${mi}M` : "") + (s !== "0" || !h && !mi && !d ? `${s}S` : "");
    return out;
  }
};
var FeelRange = class {
  /**
   * A null end means "no limit on this side" (for example `> 5` has no high end).
   * `form` tells how the range was written when that changes what it means: '=' and '!=' for the tests
   * `= 5` and `!= 5` used as a value, and 'null' for a range written with null as an end, such as
   * `[1..null]`. Such a range has an end that is not known, so no value is known to be inside it.
   */
  constructor(low, lowInclusive, high, highInclusive, form = "") {
    this.low = low;
    this.lowInclusive = lowInclusive;
    this.high = high;
    this.highInclusive = highInclusive;
    this.form = form;
  }
  toString() {
    if (this.form === "=" || this.form === "!=") return `${this.form} ${formatValue(this.low)}`;
    if (this.form === "null") return `${this.lowInclusive ? "[" : "("}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? "]" : ")"}`;
    if (this.low === null && this.high !== null) return `${this.highInclusive ? "<=" : "<"} ${formatValue(this.high)}`;
    if (this.high === null && this.low !== null) return `${this.lowInclusive ? ">=" : ">"} ${formatValue(this.low)}`;
    return `${this.lowInclusive ? "[" : "("}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? "]" : ")"}`;
  }
};
var FeelFunction = class {
  constructor(name, parameters, invoke) {
    this.name = name;
    this.parameters = parameters;
    this.invoke = invoke;
  }
  toString() {
    return `function ${this.name}(${this.parameters.join(", ")})`;
  }
};
function roundNumber(x) {
  if (!Number.isFinite(x)) return x;
  if (Number.isInteger(x) && Math.abs(x) < 9007199254740992) return x;
  return Number(x.toPrecision(15));
}
function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}
function padYear(y) {
  const a = Math.abs(y);
  return (y < 0 ? "-" : "") + (a < 1e3 ? String(a).padStart(4, "0") : String(a));
}
function formatClock(h, m, s) {
  const whole = Math.floor(s);
  let frac = (s - whole).toFixed(9);
  if (frac.startsWith("1")) frac = "0.999999999";
  frac = frac.replace(/\.?0+$/, "");
  return `${pad2(h)}:${pad2(m)}:${pad2(whole)}${frac === "0" ? "" : frac.slice(1)}`;
}
function formatOffset(offset) {
  if (offset === 0) return "Z";
  const a = Math.abs(offset);
  const h = Math.floor(a / 3600);
  const m = Math.floor(a % 3600 / 60);
  const s = a % 60;
  return `${offset < 0 ? "-" : "+"}${pad2(h)}:${pad2(m)}${s ? ":" + pad2(s) : ""}`;
}
function formatZone(offset, zone) {
  if (zone) return `@${zone}`;
  return offset === null ? "" : formatOffset(offset);
}
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function civilFromDays(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}
function isLeapYear(y) {
  return y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
}
function daysInMonth(y, m) {
  return m === 2 ? isLeapYear(y) ? 29 : 28 : [4, 6, 9, 11].includes(m) ? 30 : 31;
}
function isValidDate(y, m, d) {
  return Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}
function zoneOffset(zone, localSeconds2, atInstant = false) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric"
    });
    const offsetAt = (utcSeconds) => {
      const parts2 = {};
      let beforeChrist = false;
      for (const p of fmt.formatToParts(new Date(utcSeconds * 1e3))) {
        if (p.type === "era") beforeChrist = p.value.startsWith("B");
        else if (p.type !== "literal") parts2[p.type] = Number(p.value);
      }
      if (beforeChrist) parts2.year = 1 - parts2.year;
      const local = daysFromCivil(parts2.year, parts2.month, parts2.day) * 86400 + parts2.hour % 24 * 3600 + parts2.minute * 60 + parts2.second;
      return local - Math.floor(utcSeconds);
    };
    if (atInstant) return offsetAt(localSeconds2);
    let offset = offsetAt(localSeconds2);
    offset = offsetAt(localSeconds2 - offset);
    return offset;
  } catch {
    return null;
  }
}
function localSeconds(v) {
  const days = daysFromCivil(v.year, v.month, v.day);
  return v instanceof FeelDateTime ? days * 86400 + v.hour * 3600 + v.minute * 60 + v.second : days * 86400;
}
function offsetOf(v) {
  if (v.zone) {
    const local = v instanceof FeelDateTime ? localSeconds(v) : v.hour * 3600 + v.minute * 60 + v.second + 86400 * 365 * 30;
    return zoneOffset(v.zone, Math.floor(local)) ?? 0;
  }
  return v.offset ?? 0;
}
function epochSeconds(v) {
  return v instanceof FeelDateTime ? localSeconds(v) - offsetOf(v) : localSeconds(v);
}
function secondParts(whole, second, offset) {
  const s = Math.floor(second);
  const o = Math.floor(offset);
  return [whole + s - o, second - s - (offset - o)];
}
function epochParts(v) {
  const days = daysFromCivil(v.year, v.month, v.day) * 86400;
  return v instanceof FeelDateTime ? secondParts(days + v.hour * 3600 + v.minute * 60, v.second, offsetOf(v)) : [days, 0];
}
function timeParts(t) {
  return secondParts(t.hour * 3600 + t.minute * 60, t.second, offsetOf(t));
}
function secondsBetween(a, b) {
  return a[0] - b[0] + (a[1] - b[1]);
}
function millis(p) {
  return p[0] * 1e3 + Math.floor(p[1] * 1e3 + 1e-3);
}
function dateTimeFromLocalParts(whole, fraction, offset, zone) {
  const carry = Math.floor(fraction);
  const total = whole + carry;
  const days = Math.floor(total / 86400);
  let rest = total - days * 86400;
  const c = civilFromDays(days);
  const h = Math.floor(rest / 3600);
  rest -= h * 3600;
  const mi = Math.floor(rest / 60);
  return new FeelDateTime(c.year, c.month, c.day, h, mi, roundNumber(rest - mi * 60 + (fraction - carry)), offset, zone);
}
function dateTimeFromLocalSeconds(total, offset, zone) {
  const whole = Math.floor(total);
  return dateTimeFromLocalParts(whole, total - whole, offset, zone);
}
function timeFromParts(whole, fraction, offset, zone) {
  const carry = Math.floor(fraction);
  let s = ((whole + carry) % 86400 + 86400) % 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const mi = Math.floor(s / 60);
  return new FeelTime(h, mi, roundNumber(s - mi * 60 + (fraction - carry)), offset, zone);
}
var DATE_RE = /^(-?(?:\d{4}|[1-9]\d{4,8}))-(\d{2})-(\d{2})$/;
var TIME_RE = /^(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2}(?::\d{2})?|@[A-Za-z0-9_+\-/]+)?$/;
var DURATION_RE = /^(-)?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d*)?)S)?)?$/;
function parseDate(s) {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return isValidDate(y, mo, d) && Math.abs(y) <= 999999999 ? new FeelDate(y, mo, d) : null;
}
function parseTime(s) {
  const m = TIME_RE.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  const sec = Number(m[3]) + (m[4] ? Number(m[4]) : 0);
  if (h > 23 || mi > 59 || sec >= 60) return null;
  let offset = null;
  let zone = null;
  const z = m[5];
  if (z) {
    if (z === "Z") offset = 0;
    else if (z[0] === "@") {
      zone = z.slice(1);
      if (zoneOffset(zone, 0) === null) return null;
    } else {
      const p = z.slice(1).split(":").map(Number);
      if (p[0] > 18 || p[1] > 59) return null;
      offset = (z[0] === "-" ? -1 : 1) * (p[0] * 3600 + p[1] * 60 + (p[2] ?? 0));
    }
  }
  return new FeelTime(h, mi, sec, offset, zone);
}
function parseDateTime(s) {
  const i = s.indexOf("T");
  if (i < 0) {
    const d2 = parseDate(s);
    return d2 ? new FeelDateTime(d2.year, d2.month, d2.day) : null;
  }
  let d = parseDate(s.slice(0, i));
  let rest = s.slice(i + 1);
  if (d && /^24:00:00(\.0+)?/.test(rest)) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + 1);
    d = new FeelDate(c.year, c.month, c.day);
    rest = "00" + rest.slice(2);
  }
  const t = parseTime(rest);
  return d && t ? new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone) : null;
}
function parseDuration(s) {
  const m = DURATION_RE.exec(s);
  if (!m || s === "P" || s === "-P" || s.endsWith("T")) return null;
  const sign = m[1] ? -1 : 1;
  const hasYM = m[2] !== void 0 || m[3] !== void 0;
  const hasDT = m[4] !== void 0 || m[5] !== void 0 || m[6] !== void 0 || m[7] !== void 0;
  if (hasYM && hasDT) return null;
  if (hasYM) return fitDuration(new FeelYMDuration(sign * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0))));
  if (hasDT) return fitDuration(new FeelDTDuration(sign * (Number(m[4] ?? 0) * 86400 + Number(m[5] ?? 0) * 3600 + Number(m[6] ?? 0) * 60 + Number(m[7] ?? 0))));
  return null;
}
function fitDuration(d) {
  const n = d instanceof FeelYMDuration ? d.months : d.seconds;
  if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) return null;
  return d instanceof FeelYMDuration && !Number.isInteger(n) ? null : d;
}
function typeOf(v) {
  if (v === null || v === void 0) return "null";
  switch (typeof v) {
    case "boolean":
      return "boolean";
    case "number":
      return "number";
    case "string":
      return "string";
  }
  if (Array.isArray(v)) return "list";
  if (v instanceof FeelDecimal) return "number";
  if (v instanceof FeelDate) return "date";
  if (v instanceof FeelTime) return "time";
  if (v instanceof FeelDateTime) return "date and time";
  if (v instanceof FeelYMDuration) return "years and months duration";
  if (v instanceof FeelDTDuration) return "days and time duration";
  if (v instanceof FeelRange) return "range";
  if (v instanceof FeelFunction) return "function";
  return "context";
}
function isContext(v) {
  return typeOf(v) === "context";
}
function feelEquals(a, b) {
  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta === "null" || tb === "null") return ta === tb;
  if (ta !== tb) return null;
  switch (ta) {
    case "number":
      return numCompare(a, b) === 0;
    case "boolean":
    case "string":
      return a === b;
    case "list": {
      const la = a;
      const lb = b;
      if (la.length !== lb.length) return false;
      for (let i = 0; i < la.length; i++) if (feelEquals(la[i], lb[i]) !== true) return false;
      return true;
    }
    case "context": {
      const ca = a;
      const cb = b;
      const ka = Object.keys(ca);
      if (ka.length !== Object.keys(cb).length) return false;
      for (const k of ka) if (!(k in cb) || feelEquals(ca[k], cb[k]) !== true) return false;
      return true;
    }
    case "range": {
      const ra = a;
      const rb = b;
      return ra.form === rb.form && ra.lowInclusive === rb.lowInclusive && ra.highInclusive === rb.highInclusive && feelEquals(ra.low, rb.low) === true && feelEquals(ra.high, rb.high) === true;
    }
    case "function":
      return a === b;
    case "time":
    case "date and time": {
      const c = feelCompare(a, b);
      if (c === null || c === 0) return c === null ? null : true;
      const ms = (v) => millis(v instanceof FeelDateTime ? epochParts(v) : timeParts(v));
      return Math.abs(c) < 1e-3 && ms(a) === ms(b);
    }
    default: {
      const c = feelCompare(a, b);
      return c === null ? null : c === 0;
    }
  }
}
function feelCompare(a, b) {
  const ta = typeOf(a);
  if (ta !== typeOf(b)) return null;
  switch (ta) {
    case "number":
      return numCompare(a, b);
    case "string":
      return a === b ? 0 : a < b ? -1 : 1;
    case "boolean":
      return null;
    case "date":
      return epochSeconds(a) - epochSeconds(b);
    case "date and time":
      return secondsBetween(epochParts(a), epochParts(b));
    case "time":
      return secondsBetween(timeParts(a), timeParts(b));
    case "years and months duration":
      return a.months - b.months;
    case "days and time duration":
      return a.seconds - b.seconds;
  }
  return null;
}
function rangeIncludes(r, v) {
  if (v === null || r.form === "null") return null;
  if (r.form === "!=") {
    const eq = feelEquals(v, r.low);
    return eq === null ? null : !eq;
  }
  if (r.low !== null) {
    const c = feelCompare(v, r.low);
    if (c === null) return null;
    if (c < 0 || c === 0 && !r.lowInclusive) return false;
  }
  if (r.high !== null) {
    const c = feelCompare(v, r.high);
    if (c === null) return null;
    if (c > 0 || c === 0 && !r.highInclusive) return false;
  }
  return true;
}
var NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
function formatNumber(n) {
  if (typeof n === "number" && !Number.isFinite(n)) return String(n);
  return numToString(n);
}
function formatValue(v) {
  switch (typeOf(v)) {
    case "null":
      return "null";
    case "boolean":
      return String(v);
    case "number":
      return formatNumber(v);
    case "string":
      return JSON.stringify(v);
    case "list":
      return `[${v.map(formatValue).join(", ")}]`;
    case "context": {
      const c = v;
      return `{${Object.keys(c).map((k) => `${NAME_RE.test(k) ? k : JSON.stringify(k)}: ${formatValue(c[k])}`).join(", ")}}`;
    }
    case "date":
      return `date("${v}")`;
    case "time":
      return `time("${v}")`;
    case "date and time":
      return `date and time("${v}")`;
    case "years and months duration":
    case "days and time duration":
      return `duration("${v}")`;
    default:
      return String(v);
  }
}
function valueToString(v) {
  const t = typeOf(v);
  if (t === "string") return v;
  if (t === "date" || t === "time" || t === "date and time" || t === "years and months duration" || t === "days and time duration") return String(v);
  return formatValue(v);
}
function toJson(v) {
  switch (typeOf(v)) {
    case "null":
      return null;
    case "number":
      return v instanceof FeelDecimal ? v.toNumber() : v;
    case "boolean":
    case "string":
      return v;
    case "list":
      return v.map(toJson);
    case "context": {
      const out = {};
      const c = v;
      for (const k of Object.keys(c)) out[k] = toJson(c[k]);
      return out;
    }
    default:
      return String(v);
  }
}
function fromJson(v) {
  if (v === null || v === void 0) return null;
  switch (typeof v) {
    case "boolean":
    case "string":
      return v;
    case "number":
      return Number.isFinite(v) ? v : null;
    case "bigint":
      return Number(v);
    case "function":
      return null;
  }
  if (Array.isArray(v)) return v.map(fromJson);
  if (v instanceof FeelDecimal || v instanceof FeelDate || v instanceof FeelTime || v instanceof FeelDateTime || v instanceof FeelYMDuration || v instanceof FeelDTDuration || v instanceof FeelRange || v instanceof FeelFunction)
    return v;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    const whole = Math.floor(v.getTime() / 1e3);
    return dateTimeFromLocalParts(whole, (v.getTime() - whole * 1e3) / 1e3, 0, null);
  }
  const out = {};
  for (const k of Object.keys(v)) out[k] = fromJson(v[k]);
  return out;
}

// ../engine/src/feel/builtins.ts
var isNum2 = (v) => typeof v === "number";
var isStr = (v) => typeof v === "string";
var isInt = (v) => typeof v === "number" && Number.isInteger(v);
var show = (v) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;
function bad(rt, name, message) {
  return rt.warn("BAD_ARGUMENT", `${name}: ${message}`);
}
function typed(name, kinds, fn, min = kinds.length) {
  return (a, rt) => {
    if (a.length < min) return bad(rt, name, `needs ${min} argument${min === 1 ? "" : "s"}, but got ${a.length}.`);
    for (let i = 0; i < kinds.length && i < a.length; i++) {
      const want = kinds[i];
      if (!want) continue;
      const v = a[i];
      if (v === null) {
        if (i < min) return null;
        continue;
      }
      let t = typeOf(v);
      if (want !== "list" && want !== "any" && Array.isArray(v) && v.length === 1) {
        a = a.slice();
        a[i] = v[0];
        t = typeOf(a[i]);
      } else if (want === "list" && t !== "list") {
        a = a.slice();
        a[i] = [v];
        t = "list";
      }
      if (want === "integer" && t === "number" && !isInt(a[i])) {
        a = a.slice();
        a[i] = Math.trunc(numToNumber(a[i]));
      }
      const x = a[i];
      const ok = want === "integer" ? isInt(x) : want === "date" ? t === "date" || t === "date and time" : want === "any" ? true : t === want;
      if (!ok) return bad(rt, name, `argument ${i + 1} must be ${want === "integer" ? "a whole number" : `of type ${want}`}, but it is ${show(v)}.`);
    }
    const plain4 = a.map((v, i) => v instanceof FeelDecimal && kinds[i] === "number" ? v.toNumber() : v);
    for (let i = 0; i < plain4.length; i++) {
      const p = plain4[i];
      if (a[i] instanceof FeelDecimal && typeof p === "number" && (!Number.isFinite(p) || p === 0))
        return bad(rt, name, `argument ${i + 1} (${show(a[i])}) is too large or too small for this function.`);
    }
    return fn(plain4, rt);
  };
}
var listArg = (a) => a.length === 1 && Array.isArray(a[0]) ? a[0] : a;
function numbers(name, a, rt) {
  const list2 = listArg(a);
  for (const v of list2) {
    if (!isNum(v)) {
      if (v !== null) bad(rt, name, `all items must be numbers, but one is ${show(v)}.`);
      else bad(rt, name, "one item of the list is null.");
      return null;
    }
  }
  return list2;
}
function fold(list2, start, step) {
  let total = start;
  for (const n of list2) {
    if (total === null) return null;
    total = step(total, n);
  }
  return total;
}
var rounding = (name, mode, scaleOptional) => ({
  params: [["n", "scale"]],
  fn: (a, rt) => {
    const n = a[0] ?? null;
    const scale = a[1] ?? null;
    if (n === null || scale === null && !scaleOptional) return a.length < (scaleOptional ? 1 : 2) ? bad(rt, name, `needs ${scaleOptional ? 1 : 2} argument${scaleOptional ? "" : "s"}, but got ${a.length}.`) : null;
    if (a.length >= 2 && scale === null) return null;
    if (!isNum(n)) return bad(rt, name, `argument 1 must be of type number, but it is ${show(n)}.`);
    if (scale !== null && (!isNum(scale) || numToNumber(scale) < -6111 || numToNumber(scale) > 6176)) return bad(rt, name, `argument 2 must be a whole number between -6111 and 6176, but it is ${show(scale)}.`);
    return numRound(n, scale === null ? 0 : Math.trunc(numToNumber(scale)), mode);
  }
});
function toRegExp(rt, name, pattern, flags2, global) {
  let f = global ? "gu" : "u";
  let free = false;
  if (isStr(flags2)) {
    for (const c of flags2) {
      if (c === "i" || c === "s" || c === "m") f += c;
      else if (c === "x") free = true;
      else if (c !== "q") return bad(rt, name, `the flag "${c}" is not known. Use i, s, m or x.`);
    }
  }
  const p = isStr(flags2) && flags2.includes("q") ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : fromXPath(pattern, free);
  if (p === null) return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
  try {
    return new RegExp(p, f);
  } catch {
    try {
      return new RegExp(p, f.replace("u", ""));
    } catch (e) {
      return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
    }
  }
}
var BLOCKS = {
  BasicLatin: "\\u0000-\\u007F",
  "Latin-1Supplement": "\\u0080-\\u00FF",
  "LatinExtended-A": "\\u0100-\\u017F",
  "LatinExtended-B": "\\u0180-\\u024F",
  IPAExtensions: "\\u0250-\\u02AF",
  Greek: "\\u0370-\\u03FF",
  GreekandCoptic: "\\u0370-\\u03FF",
  Cyrillic: "\\u0400-\\u04FF",
  Armenian: "\\u0530-\\u058F",
  Hebrew: "\\u0590-\\u05FF",
  Arabic: "\\u0600-\\u06FF",
  Devanagari: "\\u0900-\\u097F",
  Thai: "\\u0E00-\\u0E7F",
  GeneralPunctuation: "\\u2000-\\u206F",
  CurrencySymbols: "\\u20A0-\\u20CF",
  Hiragana: "\\u3040-\\u309F",
  Katakana: "\\u30A0-\\u30FF",
  CJKUnifiedIdeographs: "\\u4E00-\\u9FFF"
};
function fromXPath(pattern, free) {
  const s = Array.from(pattern);
  let i = 0;
  let out = "";
  const open = [];
  let groups = 0;
  const closed = /* @__PURE__ */ new Set();
  const digit = (c) => c !== void 0 && c >= "0" && c <= "9";
  const escape2 = (inClass) => {
    if (free && !inClass) while (s[i + 1] !== void 0 && /\s/.test(s[i + 1])) s.splice(i + 1, 1);
    const c = s[i + 1];
    if (c === void 0) return null;
    if (digit(c)) {
      if (inClass || c === "0") return null;
      let n = Number(c);
      i += 2;
      while (digit(s[i]) && closed.has(n * 10 + Number(s[i]))) n = n * 10 + Number(s[i++]);
      return closed.has(n) ? `(?:\\${n})` : null;
    }
    if (c === "p" || c === "P") {
      if (s[i + 2] !== "{") return null;
      const end = s.indexOf("}", i);
      if (end < 0) return null;
      let prop = s.slice(i + 3, end).join("");
      if (free) prop = prop.replace(/\s+/g, "");
      if (/\s/.test(prop)) return null;
      i = end + 1;
      if (prop.startsWith("Is")) {
        const block = BLOCKS[prop.slice(2)];
        if (!block) return null;
        if (inClass) return c === "p" ? block : null;
        return `[${c === "P" ? "^" : ""}${block}]`;
      }
      return `\\${c}{${prop}}`;
    }
    i += 2;
    const nameChars = c === "i" || c === "I" ? "\\p{L}_:" : "\\p{L}\\p{N}._:\\-";
    if (c === "i" || c === "c") return inClass ? nameChars : `[${nameChars}]`;
    if (c === "I" || c === "C") return inClass ? null : `[^${nameChars}]`;
    if (c === "-") return inClass ? "\\-" : "-";
    return "\\" + c;
  };
  const charClass = () => {
    i++;
    let body = "";
    if (s[i] === "^") {
      body = "^";
      i++;
    }
    for (; ; ) {
      const c = s[i];
      if (c === void 0) return null;
      if (c === "]") {
        i++;
        return `[${body}]`;
      }
      if (c === "-" && s[i + 1] === "[") {
        i++;
        const away = charClass();
        if (away === null || s[i] !== "]") return null;
        i++;
        return `(?:(?!${away})[${body}])`;
      }
      if (c === "\\") {
        const e = escape2(true);
        if (e === null) return null;
        body += e;
      } else {
        body += c === "[" ? "\\[" : c;
        i++;
      }
    }
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const e = escape2(false);
      if (e === null) return null;
      out += e;
    } else if (c === "[") {
      const k = charClass();
      if (k === null) return null;
      out += k;
    } else if (c === "(") {
      open.push(s[i + 1] === "?" ? 0 : ++groups);
      out += c;
      i++;
    } else if (c === ")") {
      const g = open.pop();
      if (g) closed.add(g);
      out += c;
      i++;
    } else if (free && /\s/.test(c)) {
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}
var chars = (s) => Array.from(s);
function toDate(v) {
  if (v instanceof FeelDate) return v;
  if (v instanceof FeelDateTime) return new FeelDate(v.year, v.month, v.day);
  return null;
}
var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var weekday = (d) => ((daysFromCivil(d.year, d.month, d.day) + 3) % 7 + 7) % 7 + 1;
var dayOfYear = (d) => daysFromCivil(d.year, d.month, d.day) - daysFromCivil(d.year, 1, 1) + 1;
function weekOfYear(d) {
  const days = daysFromCivil(d.year, d.month, d.day);
  const thursday = days - (weekday(d) - 1) + 3;
  const y = civilFromDays(thursday).year;
  return Math.floor((thursday - daysFromCivil(y, 1, 1)) / 7) + 1;
}
var R = (v) => v instanceof FeelRange;
function rangeFn(name, fn) {
  return {
    params: [["a", "b"], ["point", "range"], ["range", "point"], ["range1", "range2"], ["point1", "point2"]],
    fn: (a, rt) => {
      if (a.length < 2 || a[0] === null || a[1] === null) return null;
      class Incomparable extends Error {
      }
      const cmp = (x, y) => {
        const c = feelCompare(x, y);
        if (c === null) throw new Incomparable();
        return c;
      };
      try {
        const r = fn(a[0], a[1], (x, y) => cmp(x, y) < 0, (x, y) => cmp(x, y) === 0);
        if (r === void 0) return bad(rt, name, `cannot be used on ${show(a[0])} and ${show(a[1])}.`);
        return r;
      } catch (e) {
        if (e instanceof Incomparable) return bad(rt, name, `cannot compare ${show(a[0])} with ${show(a[1])}.`);
        throw e;
      }
    }
  };
}
var before = (a, b, lt, eq) => {
  if (R(a) && R(b)) return lt(a.high, b.low) || eq(a.high, b.low) && (!a.highInclusive || !b.lowInclusive);
  if (R(a)) return lt(a.high, b) || eq(a.high, b) && !a.highInclusive;
  if (R(b)) return lt(a, b.low) || eq(a, b.low) && !b.lowInclusive;
  return lt(a, b);
};
var flip = (fn) => (a, b, lt, eq) => fn(b, a, lt, eq);
var meets = (a, b, _lt, eq) => R(a) && R(b) ? a.highInclusive && b.lowInclusive && eq(a.high, b.low) : void 0;
var overlapsBefore = (a, b, lt, eq) => R(a) && R(b) ? (lt(a.low, b.low) || eq(a.low, b.low) && a.lowInclusive && !b.lowInclusive) && (lt(b.low, a.high) || eq(a.high, b.low) && a.highInclusive && b.lowInclusive) && (lt(a.high, b.high) || eq(a.high, b.high) && (!a.highInclusive || b.highInclusive)) : void 0;
var finishes = (a, b, lt, eq) => {
  if (!R(b)) return void 0;
  if (!R(a)) return b.highInclusive && eq(a, b.high);
  return a.highInclusive === b.highInclusive && eq(a.high, b.high) && (lt(b.low, a.low) || eq(a.low, b.low) && (!a.lowInclusive || b.lowInclusive));
};
var includes = (a, b, lt, eq) => {
  if (!R(a)) return void 0;
  if (!R(b)) return rangeIncludes(a, b) === true;
  return (lt(a.low, b.low) || eq(a.low, b.low) && (a.lowInclusive || !b.lowInclusive)) && (lt(b.high, a.high) || eq(a.high, b.high) && (a.highInclusive || !b.highInclusive));
};
var starts = (a, b, lt, eq) => {
  if (!R(b)) return void 0;
  if (!R(a)) return b.lowInclusive && eq(a, b.low);
  return a.lowInclusive === b.lowInclusive && eq(a.low, b.low) && (lt(a.high, b.high) || eq(a.high, b.high) && (!a.highInclusive || b.highInclusive));
};
var B = {
  // ---- conversion
  date: {
    params: [["from"], ["year", "month", "day"]],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isInt(a[2]) || !isValidDate(a[0], a[1], a[2]) || Math.abs(a[0]) > 999999999)
          return bad(rt, "date", `${a.map((x) => formatValue(x)).join(", ")} is not a valid year, month and day.`);
        return new FeelDate(a[0], a[1], a[2]);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDate(v) ?? bad(rt, "date", `"${v}" is not a valid date. Write it as "2026-01-31".`);
      return toDate(v) ?? bad(rt, "date", `cannot make a date from ${show(v)}.`);
    }
  },
  time: {
    params: [["from"], ["hour", "minute", "second", "offset"]],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        const off = a[3] ?? null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isNum2(a[2]) || a[0] < 0 || a[0] > 23 || a[1] < 0 || a[1] > 59 || a[2] < 0 || a[2] >= 60 || off !== null && !(off instanceof FeelDTDuration))
          return bad(rt, "time", `${a.map((x) => formatValue(x)).join(", ")} is not a valid hour, minute, second and offset.`);
        return new FeelTime(a[0], a[1], a[2], off ? off.seconds : null);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseTime(v) ?? bad(rt, "time", `"${v}" is not a valid time. Write it as "13:45:00".`);
      if (v instanceof FeelTime) return v;
      if (v instanceof FeelDateTime) return new FeelTime(v.hour, v.minute, v.second, v.offset, v.zone);
      if (v instanceof FeelDate) return new FeelTime(0, 0, 0, 0);
      return bad(rt, "time", `cannot make a time from ${show(v)}.`);
    }
  },
  "date and time": {
    params: [["from"], ["date", "time"]],
    fn: (a, rt) => {
      if (a.length >= 2) {
        const d = toDate(a[0]);
        const t = a[1];
        if (a[0] === null || t === null) return null;
        if (!d || !(t instanceof FeelTime)) return bad(rt, "date and time", `needs a date and a time, but got ${show(a[0])} and ${show(t)}.`);
        return new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDateTime(v) ?? bad(rt, "date and time", `"${v}" is not a valid date and time. Write it as "2026-01-31T13:45:00".`);
      if (v instanceof FeelDateTime) return v;
      if (v instanceof FeelDate) return new FeelDateTime(v.year, v.month, v.day);
      return bad(rt, "date and time", `cannot make a date and time from ${show(v)}.`);
    }
  },
  duration: {
    params: [["from"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (v instanceof FeelYMDuration || v instanceof FeelDTDuration) return v;
      if (!isStr(v)) return bad(rt, "duration", `needs a text such as "P1D" or "P2Y6M", but got ${show(v)}.`);
      return parseDuration(v) ?? bad(rt, "duration", `"${v}" is not a valid duration. Write it as "P1DT2H" (days and time) or "P2Y6M" (years and months).`);
    }
  },
  "years and months duration": {
    params: [["from", "to"]],
    fn: typed("years and months duration", ["date", "date"], (a) => {
      const from = a[0];
      const to = a[1];
      let months = (to.year - from.year) * 12 + (to.month - from.month);
      const cmp = to.day - from.day;
      if (months > 0 && cmp < 0) months--;
      else if (months < 0 && cmp > 0) months++;
      return new FeelYMDuration(months);
    })
  },
  number: {
    params: [["from", "grouping separator", "decimal separator"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      const group = a[1] ?? null;
      const dec = a[2] ?? null;
      if (group !== null && (!isStr(group) || !["", " ", ",", "."].includes(group))) return bad(rt, "number", `the grouping separator must be a space, a comma or a period, but it is ${show(group)}.`);
      if (dec !== null && (!isStr(dec) || ![".", ","].includes(dec))) return bad(rt, "number", `the decimal separator must be a period or a comma, but it is ${show(dec)}.`);
      if (group !== null && group === dec) return bad(rt, "number", "the grouping separator and the decimal separator must be different.");
      if (isNum(v)) return v;
      if (!isStr(v)) return bad(rt, "number", `cannot make a number from ${show(v)}.`);
      let s = v.trim();
      if (isStr(group) && group !== "") s = s.split(group).join("");
      if (isStr(dec) && dec !== ".") s = s.replace(dec, ".");
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return bad(rt, "number", `"${v}" is not a number.`);
      return parseNum(s);
    }
  },
  string: { params: [["from"]], fn: (a) => a[0] === null || a[0] === void 0 ? null : valueToString(a[0]) },
  context: {
    params: [["entries"]],
    fn: (a, rt) => {
      const list2 = a[0];
      if (list2 === null || list2 === void 0) return null;
      const out = {};
      for (const e of Array.isArray(list2) ? list2 : [list2]) {
        if (!isContext(e) || !isStr(e.key) || !("value" in e)) return bad(rt, "context", 'each entry must be a context with "key" and "value".');
        if (Object.prototype.hasOwnProperty.call(out, e.key)) return bad(rt, "context", `the key "${e.key}" is there two times.`);
        out[e.key] = e.value;
      }
      return out;
    }
  },
  // ---- boolean
  not: { params: [["negand"]], fn: (a) => typeof a[0] === "boolean" ? !a[0] : null },
  // ---- string
  substring: {
    params: [["string", "start position", "length"]],
    fn: typed(
      "substring",
      ["string", "integer", "integer"],
      (a, rt) => {
        const c = chars(a[0]);
        const start = a[1];
        if (start === 0) return bad(rt, "substring", "the start position cannot be 0. Positions start at 1.");
        const from = start > 0 ? start - 1 : Math.max(0, c.length + start);
        const len = a[2] ?? null;
        if (isNum2(len) && len < 0) return bad(rt, "substring", "the length cannot be negative.");
        return c.slice(from, len === null ? void 0 : from + len).join("");
      },
      2
    )
  },
  "string length": { params: [["string"]], fn: typed("string length", ["string"], (a) => chars(a[0]).length) },
  "upper case": { params: [["string"]], fn: typed("upper case", ["string"], (a) => a[0].toUpperCase()) },
  "lower case": { params: [["string"]], fn: typed("lower case", ["string"], (a) => a[0].toLowerCase()) },
  "substring before": {
    params: [["string", "match"]],
    fn: typed("substring before", ["string", "string"], (a) => {
      const i = a[0].indexOf(a[1]);
      return i < 0 ? "" : a[0].slice(0, i);
    })
  },
  "substring after": {
    params: [["string", "match"]],
    fn: typed("substring after", ["string", "string"], (a) => {
      const i = a[0].indexOf(a[1]);
      return i < 0 ? "" : a[0].slice(i + a[1].length);
    })
  },
  replace: {
    params: [["input", "pattern", "replacement", "flags"]],
    fn: typed(
      "replace",
      ["string", "string", "string", "string"],
      (a, rt) => {
        const re = toRegExp(rt, "replace", a[1], a[3] ?? null, true);
        return re ? a[0].replace(re, a[2].replace(/\$0/g, "$$&")) : null;
      },
      3
    )
  },
  contains: { params: [["string", "match"]], fn: typed("contains", ["string", "string"], (a) => a[0].includes(a[1])) },
  "starts with": { params: [["string", "match"]], fn: typed("starts with", ["string", "string"], (a) => a[0].startsWith(a[1])) },
  "ends with": { params: [["string", "match"]], fn: typed("ends with", ["string", "string"], (a) => a[0].endsWith(a[1])) },
  matches: {
    params: [["input", "pattern", "flags"]],
    fn: typed(
      "matches",
      ["string", "string", "string"],
      (a, rt) => {
        const re = toRegExp(rt, "matches", a[1], a[2] ?? null, false);
        return re ? re.test(a[0]) : null;
      },
      2
    )
  },
  split: {
    params: [["string", "delimiter"]],
    fn: typed("split", ["string", "string"], (a, rt) => {
      const re = toRegExp(rt, "split", a[1], null, true);
      return re ? a[0].split(re) : null;
    })
  },
  "string join": {
    params: [["list", "delimiter"]],
    fn: typed(
      "string join",
      ["list", "string", "string", "string"],
      (a, rt) => {
        const items = a[0].filter((x) => x !== null);
        if (!items.every(isStr)) return bad(rt, "string join", "all items of the list must be text.");
        return (a[2] ?? "") + items.join(a[1] ?? "") + (a[3] ?? "");
      },
      1
    )
  },
  // ---- list
  "list contains": {
    params: [["list", "element"]],
    fn: typed("list contains", ["list", "any"], (a) => a[0].some((x) => feelEquals(x, a[1] ?? null) === true), 1)
  },
  count: { params: [["list"]], fn: typed("count", ["list"], (a) => a[0].length) },
  min: { params: [["list"], ["c1", "cs..."]], fn: (a, rt) => extreme("min", a, rt, -1) },
  max: { params: [["list"], ["c1", "cs..."]], fn: (a, rt) => extreme("max", a, rt, 1) },
  sum: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("sum", a, rt);
      return n === null || n.length === 0 ? null : fold(n, 0, numAdd);
    }
  },
  mean: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("mean", a, rt);
      if (n === null || n.length === 0) return null;
      const total = fold(n, 0, numAdd);
      return total === null ? null : numDivide(total, n.length);
    }
  },
  product: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("product", a, rt);
      return n === null || n.length === 0 ? null : fold(n, 1, numMultiply);
    }
  },
  median: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const exact = numbers("median", a, rt);
      if (exact === null || exact.length === 0) return null;
      const s = [...exact].sort(numCompare);
      const mid = s.length >> 1;
      if (s.length % 2) return s[mid];
      const sum = numAdd(s[mid - 1], s[mid]);
      return sum === null ? null : numDivide(sum, 2);
    }
  },
  stddev: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const exact = numbers("stddev", a, rt);
      if (exact === null) return null;
      if (exact.length < 2) return bad(rt, "stddev", "needs two numbers or more.");
      const total = fold(exact, 0, numAdd);
      const mean = total === null ? null : numDivide(total, exact.length);
      if (mean === null) return null;
      let squares = 0;
      const distances = [];
      for (const x of exact) {
        const d = numSubtract(x, mean);
        if (d !== null) distances.push(Math.abs(numToNumber(d)));
        const sq = d === null ? null : numMultiply(d, d);
        squares = squares === null || sq === null ? null : numAdd(squares, sq);
      }
      const variance = squares === null ? null : numDivide(squares, exact.length - 1);
      const v = variance === null ? NaN : numToNumber(variance);
      if (v > 1e-280 && v < 1e280) return roundNumber(Math.sqrt(v));
      const largest = Math.max(...distances);
      if (distances.length !== exact.length || !Number.isFinite(largest)) return bad(rt, "stddev", "the numbers are too large or too small for this function.");
      if (largest === 0) return exact.every((x) => numCompare(x, mean) === 0) ? 0 : bad(rt, "stddev", "the numbers are too large or too small for this function.");
      const scaled = distances.reduce((sum, d) => sum + d / largest * (d / largest), 0);
      const result = largest * Math.sqrt(scaled / (exact.length - 1));
      return Number.isFinite(result) ? roundNumber(result) : bad(rt, "stddev", "the result is too large for a number.");
    }
  },
  mode: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      if (a.length === 0) return bad(rt, "mode", "needs a list or one or more numbers.");
      const exact = numbers("mode", a, rt);
      if (exact === null) return null;
      const sorted = [...exact].sort(numCompare);
      const groups = [];
      for (const x of sorted) {
        const last = groups[groups.length - 1];
        if (last && numCompare(last.value, x) === 0) last.count++;
        else groups.push({ value: x, count: 1 });
      }
      const top = Math.max(0, ...groups.map((g) => g.count));
      return groups.filter((g) => g.count === top).map((g) => g.value);
    }
  },
  all: { params: [["list"], ["b1", "bs..."]], fn: (a, rt) => a.length === 0 ? bad(rt, "all", "needs a list or one or more values.") : allAny(listArg(a), true) },
  any: { params: [["list"], ["b1", "bs..."]], fn: (a, rt) => a.length === 0 ? bad(rt, "any", "needs a list or one or more values.") : allAny(listArg(a), false) },
  sublist: {
    params: [["list", "start position", "length"]],
    fn: typed(
      "sublist",
      ["list", "integer", "integer"],
      (a, rt) => {
        const list2 = a[0];
        const start = a[1];
        if (start === 0 || Math.abs(start) > list2.length) return bad(rt, "sublist", `the start position ${start} is outside the list (${list2.length} items).`);
        const from = start > 0 ? start - 1 : list2.length + start;
        const len = a[2] ?? null;
        return list2.slice(from, len === null ? void 0 : from + len);
      },
      2
    )
  },
  append: { params: [["list", "item..."]], fn: (a) => a[0] === null ? null : [...Array.isArray(a[0]) ? a[0] : [a[0]], ...a.slice(1)] },
  concatenate: {
    params: [["list..."]],
    fn: (a) => {
      const out = [];
      for (const l of a) {
        if (l === null) return null;
        if (Array.isArray(l)) out.push(...l);
        else out.push(l);
      }
      return out;
    }
  },
  "insert before": {
    params: [["list", "position", "newItem"]],
    fn: typed("insert before", ["list", "integer", "any"], (a, rt) => {
      const list2 = a[0];
      const pos = a[1];
      if (pos === 0 || Math.abs(pos) > list2.length) return bad(rt, "insert before", `the position ${pos} is outside the list (${list2.length} items).`);
      const i = pos > 0 ? pos - 1 : list2.length + pos;
      return [...list2.slice(0, i), a[2] ?? null, ...list2.slice(i)];
    }, 2)
  },
  remove: {
    params: [["list", "position"]],
    fn: typed("remove", ["list", "integer"], (a, rt) => {
      const list2 = a[0];
      const pos = a[1];
      if (pos === 0 || Math.abs(pos) > list2.length) return bad(rt, "remove", `the position ${pos} is outside the list (${list2.length} items).`);
      const i = pos > 0 ? pos - 1 : list2.length + pos;
      return [...list2.slice(0, i), ...list2.slice(i + 1)];
    })
  },
  "list replace": {
    params: [["list", "position", "newItem"], ["list", "match", "newItem"]],
    fn: (a, rt) => {
      const first = a[0] ?? null;
      const where = a[1] ?? null;
      if (first === null || where === null) return null;
      const list2 = Array.isArray(first) ? first : [first];
      if (where instanceof FeelFunction) {
        if (where.parameters.length !== 2) return bad(rt, "list replace", `the match function must have 2 parameters (the item and the new item), but it has ${where.parameters.length}.`);
        const out = [];
        for (const item of list2) {
          const hit = where.invoke([item, a[2] ?? null]);
          if (typeof hit !== "boolean") return bad(rt, "list replace", `the match function must give true or false, but it gave ${show(hit)}.`);
          out.push(hit ? a[2] ?? null : item);
        }
        return out;
      }
      if (!isNum(where)) return bad(rt, "list replace", `the position must be a number or a function, but it is ${show(where)}.`);
      const at = Math.trunc(numToNumber(where));
      if (at === 0 || Math.abs(at) > list2.length) return bad(rt, "list replace", `the position ${formatValue(where)} is outside the list (${list2.length} items).`);
      const i = at > 0 ? at - 1 : list2.length + at;
      return list2.map((item, n) => n === i ? a[2] ?? null : item);
    }
  },
  reverse: { params: [["list"]], fn: typed("reverse", ["list"], (a) => [...a[0]].reverse()) },
  "index of": {
    params: [["list", "match"]],
    fn: typed("index of", ["list", "any"], (a) => {
      const out = [];
      a[0].forEach((x, i) => {
        if (feelEquals(x, a[1] ?? null) === true) out.push(i + 1);
      });
      return out;
    }, 1)
  },
  union: { params: [["list..."]], fn: (a) => a.some((l) => l === null) ? null : distinct(a.flatMap((l) => Array.isArray(l) ? l : [l])) },
  "distinct values": { params: [["list"]], fn: typed("distinct values", ["list"], (a) => distinct(a[0])) },
  flatten: {
    params: [["list"]],
    fn: typed("flatten", ["list"], (a) => {
      const out = [];
      const walk = (l) => l.forEach((x) => Array.isArray(x) ? walk(x) : out.push(x));
      walk(a[0]);
      return out;
    })
  },
  sort: {
    params: [["list", "precedes"]],
    fn: typed(
      "sort",
      ["list", "function"],
      (a, rt) => {
        const list2 = [...a[0]];
        const precedes = a[1];
        let failed = false;
        list2.sort((x, y) => {
          if (precedes) return precedes.invoke([x, y]) === true ? -1 : precedes.invoke([y, x]) === true ? 1 : 0;
          const c = feelCompare(x, y);
          if (c === null) failed = true;
          return c ?? 0;
        });
        return failed ? bad(rt, "sort", "the items of the list cannot be compared with each other.") : list2;
      },
      1
    )
  },
  // ---- numbers
  decimal: rounding("decimal", "even", false),
  floor: rounding("floor", "floor", true),
  ceiling: rounding("ceiling", "ceiling", true),
  "round up": rounding("round up", "up", true),
  "round down": rounding("round down", "down", true),
  "round half up": rounding("round half up", "halfUp", true),
  "round half down": rounding("round half down", "halfDown", true),
  abs: {
    params: [["n"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isNum(v)) return numAbs(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(Math.abs(v.months));
      if (v instanceof FeelDTDuration) return new FeelDTDuration(Math.abs(v.seconds));
      return bad(rt, "abs", `needs a number or a duration, but got ${show(v)}.`);
    }
  },
  modulo: {
    params: [["dividend", "divisor"]],
    fn: (a, rt) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (x === null || y === null) return null;
      if (!isNum(x) || !isNum(y)) return bad(rt, "modulo", `needs two numbers, but got ${show(x)} and ${show(y)}.`);
      const r = numModulo(x, y);
      return r === null ? bad(rt, "modulo", "the divisor cannot be 0.") : r;
    }
  },
  sqrt: {
    params: [["number"]],
    fn: typed("sqrt", ["number"], (a, rt) => a[0] < 0 ? bad(rt, "sqrt", "the number cannot be negative.") : roundNumber(Math.sqrt(a[0])))
  },
  log: {
    params: [["number"]],
    fn: typed("log", ["number"], (a, rt) => a[0] <= 0 ? bad(rt, "log", "the number must be more than 0.") : roundNumber(Math.log(a[0])))
  },
  exp: {
    params: [["number"]],
    // Math.exp gives Infinity beyond about exp(709.78): not a number of FEEL (and not of JSON), so no value
    fn: typed("exp", ["number"], (a, rt) => {
      const v = Math.exp(a[0]);
      return Number.isFinite(v) ? roundNumber(v) : bad(rt, "exp", "the result is too large for a number.");
    })
  },
  odd: { params: [["number"]], fn: (a, rt) => parity("odd", a, rt, 1) },
  even: { params: [["number"]], fn: (a, rt) => parity("even", a, rt, 0) },
  // ---- date and time
  now: {
    params: [[]],
    fn: (_a, rt) => {
      const offset = rt.nowOffset ?? 0;
      return dateTimeFromLocalSeconds(Math.floor(rt.now().getTime() / 1e3) + offset, offset, null);
    }
  },
  today: {
    params: [[]],
    fn: (_a, rt) => {
      const d = rt.now();
      if (rt.nowOffset === void 0) return new FeelDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      const at = new Date(d.getTime() + rt.nowOffset * 1e3);
      return new FeelDate(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate());
    }
  },
  "day of week": { params: [["date"]], fn: typed("day of week", ["date"], (a) => DAYS[weekday(a[0]) - 1]) },
  "day of year": { params: [["date"]], fn: typed("day of year", ["date"], (a) => dayOfYear(a[0])) },
  "week of year": { params: [["date"]], fn: typed("week of year", ["date"], (a) => weekOfYear(a[0])) },
  "month of year": { params: [["date"]], fn: typed("month of year", ["date"], (a) => MONTHS[a[0].month - 1]) },
  is: {
    params: [["value1", "value2"]],
    fn: (a) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (typeOf(x) !== typeOf(y)) return false;
      if (x instanceof FeelTime && y instanceof FeelTime) return String(x) === String(y);
      if (x instanceof FeelDateTime && y instanceof FeelDateTime) return String(x) === String(y);
      return feelEquals(x, y) === true;
    }
  },
  // ---- ranges
  range: {
    params: [["from"]],
    fn: (a, rt) => {
      const text = a[0] ?? null;
      if (text === null) return null;
      if (!isStr(text)) return bad(rt, "range", `needs a text such as "[1..5)", but got ${show(text)}.`);
      const made = /^\s*[[(\]]/.test(text) ? rt.parseRange(text) : null;
      if (!R(made)) return bad(rt, "range", `"${text}" is not a valid range. Write it as "[1..5)" with fixed values.`);
      if (made.low !== null && made.high !== null && (feelCompare(made.low, made.high) ?? 0) > 0) return bad(rt, "range", `"${text}" starts after its end.`);
      return made;
    }
  },
  before: rangeFn("before", before),
  after: rangeFn("after", flip(before)),
  meets: rangeFn("meets", meets),
  "met by": rangeFn("met by", flip(meets)),
  overlaps: rangeFn(
    "overlaps",
    (a, b, lt, eq) => R(a) && R(b) ? (lt(b.low, a.high) || eq(a.high, b.low) && a.highInclusive && b.lowInclusive) && (lt(a.low, b.high) || eq(a.low, b.high) && a.lowInclusive && b.highInclusive) : void 0
  ),
  "overlaps before": rangeFn("overlaps before", overlapsBefore),
  "overlaps after": rangeFn("overlaps after", flip(overlapsBefore)),
  finishes: rangeFn("finishes", finishes),
  "finished by": rangeFn("finished by", flip(finishes)),
  includes: rangeFn("includes", includes),
  during: rangeFn("during", flip(includes)),
  starts: rangeFn("starts", starts),
  "started by": rangeFn("started by", flip(starts)),
  coincides: rangeFn("coincides", (a, b) => R(a) === R(b) ? feelEquals(a, b) === true : void 0),
  // ---- context
  "get value": {
    params: [["m", "key"]],
    fn: (a, rt) => {
      const m = a[0] ?? null;
      const key = a[1] ?? null;
      if (m === null || key === null) return null;
      if (!isContext(m)) return bad(rt, "get value", `the first argument must be a context, but it is ${show(m)}.`);
      let cur = m;
      for (const k of Array.isArray(key) ? key : [key]) {
        if (!isStr(k) || cur === null || !isContext(cur)) return null;
        cur = Object.prototype.hasOwnProperty.call(cur, k) ? cur[k] : null;
      }
      return cur;
    }
  },
  "get entries": {
    params: [["m"]],
    fn: typed("get entries", ["context"], (a) => Object.keys(a[0]).map((key) => ({ key, value: a[0][key] })))
  },
  "context put": {
    params: [["context", "key", "value"], ["context", "keys", "value"]],
    fn: (a, rt) => {
      const ctx = a[0] ?? null;
      const key = a[1] ?? null;
      if (ctx === null || key === null) return null;
      if (a.length < 3) return bad(rt, "context put", `needs 3 arguments (the context, the key and the value), but got ${a.length}.`);
      const named = a.names;
      if (named?.includes("key") && Array.isArray(key)) return bad(rt, "context put", 'the argument "key" must be one text. Use "keys" for a list of keys.');
      if (!isContext(ctx)) return bad(rt, "context put", `the first argument must be a context, but it is ${show(ctx)}.`);
      const put = (c, keys2) => {
        const k = keys2[0];
        if (!isStr(k)) return bad(rt, "context put", "a key must be text.");
        if (keys2.length === 1) return { ...c, [k]: a[2] ?? null };
        const inner = c[k];
        if (inner === null || inner === void 0 || !isContext(inner)) return bad(rt, "context put", `"${k}" is not a context.`);
        const next = put(inner, keys2.slice(1));
        return next === null ? null : { ...c, [k]: next };
      };
      const keys = Array.isArray(key) ? key : [key];
      return keys.length ? put(ctx, keys) : bad(rt, "context put", "the list of keys is empty.");
    }
  },
  "context merge": {
    params: [["contexts"]],
    fn: typed("context merge", ["list"], (a, rt) => {
      const out = {};
      for (const c of a[0]) {
        if (c === null || !isContext(c)) return bad(rt, "context merge", "all items of the list must be contexts.");
        Object.assign(out, c);
      }
      return out;
    })
  }
};
function parity(name, a, rt, want) {
  const v = a[0] ?? null;
  if (v === null) return null;
  if (!isNum(v) || !numIsInteger(v)) return bad(rt, name, `needs a whole number, but got ${show(v)}.`);
  const rest = numModulo(numAbs(v), 2);
  return rest === null ? null : numCompare(rest, want) === 0;
}
function extreme(name, a, rt, sign) {
  const list2 = listArg(a);
  if (list2.length === 0) return null;
  let best = list2[0];
  for (const v of list2) {
    if (v === null) return bad(rt, name, "one item of the list is null.");
    const c = feelCompare(v, best);
    if (c === null) return bad(rt, name, `cannot compare ${show(v)} with ${show(best)}.`);
    if (c * sign > 0) best = v;
  }
  return best;
}
function allAny(list2, all) {
  let sawOther = false;
  for (const v of list2) {
    if (v === !all) return !all;
    if (v !== all) sawOther = true;
  }
  return sawOther ? null : all;
}
function distinct(list2) {
  const out = [];
  for (const v of list2) if (!out.some((x) => feelEquals(x, v) === true)) out.push(v);
  return out;
}
var BUILTINS = B;
var BUILTIN_NAMES = Object.keys(B);

// ../engine/src/feel/interp.ts
var Runtime = class {
  /**
   * `now`: the time for now() and today(). `nowOffset`: their time zone offset in seconds east of UTC; without it,
   * now() is in UTC and today() is the date in the time zone of the computer.
   */
  constructor(now = () => /* @__PURE__ */ new Date(), nowOffset) {
    this.now = now;
    this.nowOffset = nowOffset;
    this.warnings = [];
    /** While > 0, warnings are dropped (used for trial evaluation). */
    this.muted = 0;
    this.builtinCache = /* @__PURE__ */ new Map();
  }
  /** Reads a range from text, for the function range(). Only fixed values are allowed. */
  parseRange(text) {
    try {
      const node = new Parser(text).parseExpression();
      if (node.type !== "range" && node.type !== "unaryCmp") return null;
      const ends = node.type === "range" ? [node.low, node.high] : [node.expr];
      const fixed = (n) => ["num", "str", "temporal"].includes(n.type) || n.type === "neg" && n.expr.type === "num" || n.type === "call" && n.fn.type === "name" && ["date", "time", "date and time", "duration"].includes(n.fn.name) && n.args.every((x) => x.type === "str");
      if (!ends.every(fixed)) return null;
      this.muted++;
      try {
        return evaluate(node, new Scope({}), this);
      } finally {
        this.muted--;
      }
    } catch {
      return null;
    }
  }
  warn(code, message, span) {
    if (this.muted === 0) this.warnings.push({ code, message, span: span ?? this.span });
    return null;
  }
  builtin(name) {
    let f = this.builtinCache.get(name);
    if (f) return f;
    const b = BUILTINS[name];
    if (!b || !Object.prototype.hasOwnProperty.call(BUILTINS, name)) return void 0;
    const open = b.params.some((sig) => sig.some((p) => p.endsWith("...")));
    const most = Math.max(...b.params.map((sig) => sig.length));
    f = new FeelFunction(name, b.params[0] ?? [], (args) => {
      if (!open && args.length > most) return this.warn("BAD_ARGUMENT", `${name}: takes ${most} argument${most === 1 ? "" : "s"} at most, but got ${args.length}.`);
      return b.fn(args, this);
    });
    f.signatures = b.params;
    this.builtinCache.set(name, f);
    return f;
  }
};
var Scope = class {
  constructor(vars, parent) {
    this.vars = vars;
    this.parent = parent;
  }
  lookup(name) {
    for (let s = this; s; s = s.parent) {
      if (Object.prototype.hasOwnProperty.call(s.vars, name)) return s.vars[name];
    }
    return void 0;
  }
};
var describe = (v) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;
function evaluate(node, scope, rt) {
  switch (node.type) {
    case "num":
    case "str":
    case "bool":
      return node.value;
    case "null":
      return null;
    case "name": {
      const v = scope.lookup(node.name);
      if (v !== void 0) return v;
      const b = rt.builtin(node.name);
      if (b) return b;
      if (node.name.includes(".")) {
        const parts2 = node.name.split(".").map((p) => p.trim());
        for (let k = parts2.length - 1; k >= 1; k--) {
          const head = scope.lookup(parts2.slice(0, k).join("."));
          if (head === void 0) continue;
          return parts2.slice(k).reduce((at, p) => member(at, p, rt, node), head);
        }
      }
      return rt.warn("UNKNOWN_NAME", node.name === "?" ? "'?' can only be used in a test of an input value." : `The name "${node.name}" is not known here.`, node);
    }
    case "temporal": {
      const v = parseDate(node.value) ?? parseDateTime(node.value) ?? parseTime(node.value) ?? parseDuration(node.value);
      return v ?? rt.warn("BAD_LITERAL", `@"${node.value}" is not a valid date, time or duration.`, node);
    }
    case "list":
      return node.items.map((i) => evaluate(i, scope, rt));
    case "context": {
      const ctx = {};
      const inner = new Scope(ctx, scope);
      for (const e of node.entries) {
        if (Object.prototype.hasOwnProperty.call(ctx, e.key)) return rt.warn("DUPLICATE_KEY", `The key "${e.key}" is in the context two times.`, node);
        ctx[e.key] = evaluate(e.value, inner, rt);
      }
      return ctx;
    }
    case "range": {
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (low !== null && high !== null && feelCompare(low, high) === null)
        return rt.warn("BAD_RANGE", `The two ends of the range are of different kinds: ${describe(low)} and ${describe(high)}.`, node);
      return new FeelRange(low, node.lowInclusive, high, node.highInclusive, low === null || high === null ? "null" : "");
    }
    case "unaryCmp": {
      const v = evaluate(node.expr, scope, rt);
      switch (node.op) {
        case "<":
          return new FeelRange(null, false, v, false);
        case "<=":
          return new FeelRange(null, false, v, true);
        case ">":
          return new FeelRange(v, false, null, false);
        case ">=":
          return new FeelRange(v, true, null, false);
        default:
          return new FeelRange(v, true, v, true, node.op === "=" ? "=" : "!=");
      }
    }
    case "neg": {
      const v = evaluate(node.expr, scope, rt);
      if (v === null) return null;
      if (isNum(v)) return numNegate(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(-v.months);
      if (v instanceof FeelDTDuration) return new FeelDTDuration(-v.seconds);
      return rt.warn("BAD_OPERAND", `'-' needs a number or a duration, but got ${describe(v)}.`, node);
    }
    case "binary":
      return binary(node, scope, rt);
    case "between": {
      const v = evaluate(node.expr, scope, rt);
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (v === null || low === null || high === null) return null;
      const a = feelCompare(v, low);
      const b = feelCompare(v, high);
      if (a === null || b === null) return rt.warn("BAD_OPERAND", `'between' cannot compare ${describe(v)} with ${describe(low)} and ${describe(high)}.`, node);
      return a >= 0 && b <= 0;
    }
    case "in": {
      const v = evaluate(node.expr, scope, rt);
      return matchTests(node.tests, v, scope, rt);
    }
    case "instanceOf":
      return instanceOf(evaluate(node.expr, scope, rt), node.of, rt, node);
    case "path":
      return member(evaluate(node.expr, scope, rt), node.name, rt, node);
    case "filter":
      return filter(node, scope, rt);
    case "call":
      return call(node, scope, rt);
    case "if": {
      const c = evaluate(node.cond, scope, rt);
      if (c !== null && typeof c !== "boolean") rt.warn("BAD_CONDITION", `The condition of 'if' must be true or false, but it is ${describe(c)}.`, node.cond);
      return evaluate(c === true ? node.then : node.else, scope, rt);
    }
    case "for": {
      const results = [];
      const ok = iterate(node.iterators, 0, scope, rt, { partial: results }, (inner) => {
        results.push(evaluate(node.body, inner, rt));
        return true;
      });
      return ok ? results : null;
    }
    case "quantified": {
      let sawNull = false;
      let decided = null;
      const ok = iterate(node.iterators, 0, scope, rt, {}, (inner) => {
        const r = evaluate(node.body, inner, rt);
        if (r === !node.every) {
          decided = !node.every;
          return false;
        }
        if (r !== node.every) sawNull = true;
        return true;
      });
      if (!ok) return null;
      if (decided !== null) return decided;
      return sawNull ? null : node.every;
    }
    case "function": {
      if (node.external) return rt.warn("UNSUPPORTED", "External functions (Java, PMML) are not supported.", node);
      const params = node.params.map((p) => p.name);
      return new FeelFunction("function", params, (args) => {
        const vars = {};
        for (let i = 0; i < params.length; i++) {
          let value = args[i] ?? null;
          const type = node.params[i].type;
          if (value !== null && type) {
            if (Array.isArray(value) && value.length === 1 && type.kind !== "list" && conformsTo(value, type, rt) === false && conformsTo(value[0], type, rt) === true) value = value[0];
            else if (!Array.isArray(value) && type.kind === "list" && conformsTo([value], type, rt) === true) value = [value];
            if (conformsTo(value, type, rt) === false)
              return rt.warn("BAD_ARGUMENT", `The function was called with ${describe(value)} for the parameter "${params[i]}", which does not fit its declared type. So the call gives null.`, node);
          }
          vars[params[i]] = value;
        }
        return evaluate(node.body, new Scope(vars, scope), rt);
      });
    }
    case "unaryTests":
    case "any":
      return rt.warn("BAD_EXPRESSION", "A test of an input value cannot be used as an expression.", node);
  }
}
function binary(node, scope, rt) {
  const chain = [];
  let first = node;
  while (first.type === "binary") {
    chain.push(first);
    first = first.left;
  }
  let value = evaluate(first, scope, rt);
  for (let i = chain.length - 1; i >= 0; i--) value = applyBinary(chain[i], value, scope, rt);
  return value;
}
function applyBinary(node, l, scope, rt) {
  const op = node.op;
  if (op === "and" || op === "or") {
    const stop = op === "or";
    if (l === stop) return stop;
    const r2 = evaluate(node.right, scope, rt);
    if (r2 === stop) return stop;
    return typeof l === "boolean" && typeof r2 === "boolean" ? !stop : null;
  }
  const r = evaluate(node.right, scope, rt);
  if (op === "=" || op === "!=") {
    const eq = feelEquals(l, r);
    if (eq === null) return rt.warn("BAD_COMPARE", `'${op}' cannot compare ${describe(l)} with ${describe(r)}: they are of different kinds.`, node);
    return op === "=" ? eq : !eq;
  }
  if (l === null || r === null) return null;
  if (op === "<" || op === "<=" || op === ">" || op === ">=") {
    const c = feelCompare(l, r);
    if (c === null) return rt.warn("BAD_COMPARE", `'${op}' cannot compare ${describe(l)} with ${describe(r)}.`, node);
    return compareResult(op, c);
  }
  let v = arithmetic(op, l, r);
  if (v instanceof FeelYMDuration || v instanceof FeelDTDuration) v = fitDuration(v);
  if ((v instanceof FeelDate || v instanceof FeelDateTime) && Math.abs(v.year) > 999999999) v = null;
  if (v === void 0) {
    const word = { "+": "add", "-": "subtract", "*": "multiply", "/": "divide", "**": "raise to a power" }[op];
    return rt.warn("BAD_OPERAND", `'${op}' cannot ${word} ${describe(l)} and ${describe(r)}.`, node);
  }
  const zero = r === 0 || r instanceof FeelYMDuration && r.months === 0 || r instanceof FeelDTDuration && r.seconds === 0;
  if (v === null) return rt.warn("NO_RESULT", op === "/" && zero ? "Division by zero." : `'${op}' has no valid result for ${describe(l)} and ${describe(r)}.`, node);
  return v;
}
function compareResult(op, c) {
  switch (op) {
    case "<":
      return c < 0;
    case "<=":
      return c <= 0;
    case ">":
      return c > 0;
    case ">=":
      return c >= 0;
    case "=":
      return c === 0;
    default:
      return c !== 0;
  }
}
function addMonths(d, months) {
  const total = d.year * 12 + (d.month - 1) + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  const day = Math.min(d.day, daysInMonth(y, m));
  if (d instanceof FeelDateTime) return new FeelDateTime(y, m, day, d.hour, d.minute, d.second, d.offset, d.zone);
  return new FeelDate(y, m, day);
}
function addSeconds(d, seconds) {
  if (d instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + Math.floor(seconds / 86400));
    return new FeelDate(c.year, c.month, c.day);
  }
  const ws = Math.floor(seconds);
  const s0 = Math.floor(d.second);
  const fraction = d.second - s0 + (seconds - ws);
  if (d instanceof FeelTime) return timeFromParts(d.hour * 3600 + d.minute * 60 + s0 + ws, fraction, d.offset, d.zone);
  const local = daysFromCivil(d.year, d.month, d.day) * 86400 + d.hour * 3600 + d.minute * 60 + s0;
  if (d.zone) {
    const instant = local - offsetOf(d) + ws;
    const offset = zoneOffset(d.zone, instant + Math.floor(fraction), true);
    if (offset !== null) return dateTimeFromLocalParts(instant + offset, fraction, d.offset, d.zone);
  }
  return dateTimeFromLocalParts(local + ws, fraction, d.offset, d.zone);
}
function arithmetic(op, l, r) {
  if (isNum(l) && isNum(r)) {
    switch (op) {
      case "+":
        return numAdd(l, r);
      case "-":
        return numSubtract(l, r);
      case "*":
        return numMultiply(l, r);
      case "/":
        return numDivide(l, r);
      default:
        return numPower(l, r);
    }
  }
  if (l instanceof FeelDecimal) l = l.toNumber();
  if (r instanceof FeelDecimal) r = r.toNumber();
  const isDate = (v) => v instanceof FeelDate || v instanceof FeelDateTime;
  if (op === "+") {
    if (typeof l === "string" && typeof r === "string") return l + r;
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months + r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds + r.seconds));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, r.months);
    if (isDate(r) && l instanceof FeelYMDuration) return addMonths(r, l.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, r.seconds);
    if ((isDate(r) || r instanceof FeelTime) && l instanceof FeelDTDuration) return addSeconds(r, l.seconds);
    return void 0;
  }
  if (op === "-") {
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months - r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds - r.seconds));
    if (isDate(l) && isDate(r)) {
      const zoned = (v) => !(v instanceof FeelDateTime) || v.offset !== null || v.zone !== null;
      if (l instanceof FeelDateTime || r instanceof FeelDateTime) {
        if (zoned(l) !== zoned(r)) return null;
      }
      return new FeelDTDuration(roundNumber(secondsBetween(epochParts(l), epochParts(r))));
    }
    if (l instanceof FeelTime && r instanceof FeelTime) return new FeelDTDuration(roundNumber(secondsBetween(timeParts(l), timeParts(r))));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, -r.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, -r.seconds);
    return void 0;
  }
  if (op === "*") {
    if (l instanceof FeelYMDuration && typeof r === "number") return new FeelYMDuration(Math.trunc(l.months * r));
    if (r instanceof FeelYMDuration && typeof l === "number") return new FeelYMDuration(Math.trunc(r.months * l));
    if (l instanceof FeelDTDuration && typeof r === "number") return new FeelDTDuration(roundNumber(l.seconds * r));
    if (r instanceof FeelDTDuration && typeof l === "number") return new FeelDTDuration(roundNumber(r.seconds * l));
    return void 0;
  }
  if (op === "/") {
    if (l instanceof FeelYMDuration && typeof r === "number") return r === 0 ? null : new FeelYMDuration(Math.trunc(l.months / r));
    if (l instanceof FeelDTDuration && typeof r === "number") return r === 0 ? null : new FeelDTDuration(roundNumber(l.seconds / r));
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return r.months === 0 ? null : roundNumber(l.months / r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return r.seconds === 0 ? null : roundNumber(l.seconds / r.seconds);
    return void 0;
  }
  return void 0;
}
function member(base, name, rt, span) {
  if (base === null) return null;
  if (Array.isArray(base)) return base.map((item) => member(item, name, rt, span));
  if (isContext(base)) {
    if (Object.prototype.hasOwnProperty.call(base, name)) return base[name];
    return rt.warn("UNKNOWN_FIELD", `There is no field "${name}" here. The fields are: ${Object.keys(base).join(", ") || "(none)"}.`, span);
  }
  const offset = (v) => v.offset === null && !v.zone ? null : new FeelDTDuration(offsetOf(v));
  if (base instanceof FeelDate || base instanceof FeelDateTime) {
    switch (name) {
      case "year":
        return base.year;
      case "month":
        return base.month;
      case "day":
        return base.day;
      case "weekday":
        return ((daysFromCivil(base.year, base.month, base.day) + 3) % 7 + 7) % 7 + 1;
    }
  }
  if (base instanceof FeelTime || base instanceof FeelDateTime) {
    switch (name) {
      case "hour":
        return base.hour;
      case "minute":
        return base.minute;
      case "second":
        return base.second;
      case "time offset":
        return offset(base);
      case "timezone":
        return base.zone;
    }
  }
  if (base instanceof FeelYMDuration) {
    if (name === "years") return Math.trunc(base.months / 12);
    if (name === "months") return base.months % 12;
  }
  if (base instanceof FeelDTDuration) {
    const s = base.seconds;
    switch (name) {
      case "days":
        return Math.trunc(s / 86400);
      case "hours":
        return Math.trunc(s % 86400 / 3600);
      case "minutes":
        return Math.trunc(s % 3600 / 60);
      case "seconds":
        return roundNumber(s % 60);
    }
  }
  if (base instanceof FeelRange) {
    switch (name) {
      case "start":
        return base.low;
      case "end":
        return base.high;
      case "start included":
        return base.lowInclusive;
      case "end included":
        return base.highInclusive;
    }
  }
  return rt.warn("UNKNOWN_FIELD", `A value of type ${typeOf(base)} has no field "${name}".`, span);
}
function filter(node, scope, rt) {
  const base = evaluate(node.expr, scope, rt);
  if (base === null) return null;
  const list2 = Array.isArray(base) ? base : [base];
  rt.muted++;
  let index;
  try {
    index = evaluate(node.filter, scope, rt);
  } finally {
    rt.muted--;
  }
  if (typeof index === "number") {
    if (!Number.isInteger(index) || index === 0) return rt.warn("BAD_INDEX", `A list position must be a whole number and not 0, but it is ${index}.`, node.filter);
    const i = index > 0 ? index - 1 : list2.length + index;
    return i >= 0 && i < list2.length ? list2[i] : null;
  }
  const out = [];
  for (const item of list2) {
    const vars = isContext(item) ? { item, ...item } : { item };
    const r = evaluate(node.filter, new Scope(vars, scope), rt);
    if (typeof r === "number" && Number.isInteger(r) && r !== 0) {
      const i = r > 0 ? r - 1 : list2.length + r;
      return i >= 0 && i < list2.length ? list2[i] : null;
    }
    if (r === true) out.push(item);
  }
  return out;
}
function call(node, scope, rt) {
  const fnName = node.fn.type === "name" ? node.fn.name : node.fn.type === "path" ? node.fn.name : "the function";
  let fn = evaluate(node.fn, scope, rt);
  if (!(fn instanceof FeelFunction) && fn !== null && node.fn.type === "name") fn = rt.builtin(node.fn.name) ?? fn;
  const args = node.args.map((a) => evaluate(a, scope, rt));
  if (!(fn instanceof FeelFunction)) {
    if (fn !== null) rt.warn("NOT_A_FUNCTION", `"${fnName}" is not a function, it is ${describe(fn)}.`, node.fn);
    return null;
  }
  let positional = args;
  if (node.names) {
    const signatures = fn.signatures ?? [fn.parameters];
    const names = node.names;
    const sig = signatures.find((s) => names.every((n) => s.includes(n) || s.includes(n + "...")));
    if (!sig) {
      const known2 = signatures.map((s) => `(${s.join(", ")})`).join(" or ");
      return rt.warn("BAD_ARGUMENT", `"${fnName}" has no parameter with one of these names: ${names.join(", ")}. Its parameters are ${known2}.`, node);
    }
    const places = names.map((n) => sig.indexOf(n) >= 0 ? sig.indexOf(n) : sig.indexOf(n + "..."));
    positional = Array.from({ length: Math.max(...places) + 1 }, () => null);
    names.forEach((_n, i) => positional[places[i]] = args[i]);
    positional.names = names;
  }
  const before2 = rt.span;
  rt.span = node;
  try {
    return fn.invoke(positional);
  } finally {
    rt.span = before2;
  }
}
function iterate(iterators, index, scope, rt, extra, body) {
  let stopped = false;
  const step = (i, s) => {
    if (i === iterators.length) {
      if (!body(s)) stopped = true;
      return true;
    }
    const it = iterators[i];
    let values;
    const first = evaluate(it.in, s, rt);
    if (it.to) {
      const last = evaluate(it.to, s, rt);
      if (first instanceof FeelDate && last instanceof FeelDate) {
        const from = daysFromCivil(first.year, first.month, first.day);
        const to = daysFromCivil(last.year, last.month, last.day);
        if (Math.abs(to - from) > 1e6) {
          rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
          return false;
        }
        const days = [];
        for (let n = from; from <= to ? n <= to : n >= to; n += from <= to ? 1 : -1) {
          const c = civilFromDays(n);
          days.push(new FeelDate(c.year, c.month, c.day));
        }
        for (const v of days) {
          if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
          if (stopped) return true;
        }
        return true;
      }
      if (typeof first !== "number" || typeof last !== "number" || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)) {
        rt.warn("BAD_ITERATION", `A range in a loop needs two whole numbers, but got ${describe(first)} and ${describe(last)}.`, it.in);
        return false;
      }
      if (Math.abs(last - first) > 1e6) {
        rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
        return false;
      }
      values = [];
      if (first <= last) for (let n = first; n <= last; n++) values.push(n);
      else for (let n = first; n >= last; n--) values.push(n);
    } else if (Array.isArray(first)) values = first;
    else if (first instanceof FeelRange && typeof first.low === "number" && typeof first.high === "number") {
      if (!Number.isSafeInteger(Math.floor(first.low)) || !Number.isSafeInteger(Math.ceil(first.high))) {
        rt.warn("BAD_ITERATION", `A range in a loop needs numbers that are not larger than 9007199254740991, but got ${describe(first.low)} and ${describe(first.high)}.`, it.in);
        return false;
      }
      if (first.high - first.low > 1e6) {
        rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
        return false;
      }
      if (first.low > first.high) {
        rt.warn("BAD_ITERATION", `The range ${first} starts after its end, so a loop cannot go through it.`, it.in);
        return false;
      }
      values = [];
      for (let n = first.lowInclusive ? first.low : first.low + 1; first.highInclusive ? n <= first.high : n < first.high; n++) values.push(n);
    } else if (first instanceof FeelRange) {
      rt.warn("BAD_ITERATION", `A loop can go through a range of whole numbers only, but the range is ${first}.`, it.in);
      return false;
    } else if (first === null) {
      rt.warn("BAD_ITERATION", `"${it.name}" cannot go through the list, because the list is null.`, it.in);
      return false;
    } else values = [first];
    for (const v of values) {
      if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
      if (stopped) return true;
    }
    return true;
  };
  return step(index, new Scope(extra, scope));
}
function instanceOf(v, t, rt, span) {
  const r = conformsTo(v, t, rt);
  if (r === null) return rt.warn("UNKNOWN_TYPE", `The type "${t.kind === "named" ? t.name : t.kind}" is not known.`, span);
  return r;
}
var TYPE_ALIASES = Object.assign(/* @__PURE__ */ Object.create(null), {
  dateTime: "date and time",
  dayTimeDuration: "days and time duration",
  yearMonthDuration: "years and months duration",
  "days and time duration": "days and time duration",
  "years and months duration": "years and months duration"
});
function conformsTo(v, t, rt) {
  const kind = typeOf(v);
  switch (t.kind) {
    case "named": {
      const name = TYPE_ALIASES[t.name] ?? t.name;
      if (name === "Null") return v === null;
      if (name === "Any") return v !== null;
      if (["number", "string", "boolean", "date", "time", "date and time", "days and time duration", "years and months duration", "context", "list", "function", "range"].includes(name))
        return kind === name;
      if (name === "duration") return kind === "days and time duration" || kind === "years and months duration";
      const check = rt.resolveType?.(name);
      return check ? check(v) : null;
    }
    case "list":
      if (!Array.isArray(v)) return false;
      for (const item of v) {
        const r = conformsTo(item, t.of, rt);
        if (r !== true) return r;
      }
      return true;
    case "range":
      if (!(v instanceof FeelRange)) return false;
      return conformsTo(v.low ?? v.high, t.of, rt);
    case "context":
      if (!isContext(v)) return false;
      for (const f of t.fields) {
        if (!Object.prototype.hasOwnProperty.call(v, f.name)) return false;
        if (v[f.name] === null) continue;
        const r = conformsTo(v[f.name], f.type, rt);
        if (r !== true) return r;
      }
      return true;
    case "function":
      return v instanceof FeelFunction;
  }
}
function usesInput(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(usesInput);
  const n = node;
  if (n.type === "name" && n.name === "?") return true;
  for (const key of Object.keys(n)) if (key !== "start" && key !== "end" && typeof n[key] === "object" && usesInput(n[key])) return true;
  return false;
}
function matchTests(tests, value, scope, rt) {
  let sawNull = false;
  for (const t of tests) {
    const r = matchTest(t, value, scope, rt);
    if (r === true) return true;
    if (r === null) sawNull = true;
  }
  return sawNull ? null : false;
}
function matchTest(test, value, scope, rt) {
  if (test.type === "any") return true;
  if (test.type === "unaryTests") {
    const r = matchTests(test.tests, value, scope, rt);
    return test.negate ? r === null ? null : !r : r;
  }
  if (test.type === "unaryCmp") {
    const limit = evaluate(test.expr, scope, rt);
    if (test.op === "=" || test.op === "!=") {
      const eq2 = feelEquals(value, limit);
      return eq2 === null ? null : test.op === "=" ? eq2 : !eq2;
    }
    if (value === null || limit === null) return null;
    const c = feelCompare(value, limit);
    if (c === null) return rt.warn("BAD_COMPARE", `The test '${test.op} ${formatValue(limit)}' cannot be used on ${describe(value)}.`, test);
    return compareResult(test.op, c);
  }
  const inner = new Scope({ "?": value }, scope);
  const v = evaluate(test, inner, rt);
  if (usesInput(test)) {
    if (v === null || typeof v === "boolean") return v;
    return rt.warn("BAD_TEST", `A test with '?' must give true or false, but it gives ${describe(v)}.`, test);
  }
  if (v instanceof FeelRange) {
    const r = rangeIncludes(v, value);
    if (r === null && value !== null && v.form !== "null") rt.warn("BAD_COMPARE", `The range ${v} cannot be used on ${describe(value)}.`, test);
    return r;
  }
  if (Array.isArray(v)) {
    if (Array.isArray(value) && feelEquals(value, v) === true) return true;
    for (const item of v) {
      if (item instanceof FeelRange ? rangeIncludes(item, value) === true : feelEquals(value, item) === true) return true;
    }
    return false;
  }
  if (typeof v === "boolean" && typeof value !== "boolean" && value !== null) return v;
  const eq = feelEquals(value, v);
  if (eq === null) return rt.warn("BAD_COMPARE", `The test value ${describe(v)} cannot be compared with the input ${describe(value)}.`, test);
  return eq;
}
function evaluateTests(node, value, scope, rt) {
  return matchTest(node, value, scope, rt);
}

// ../engine/src/feel/names.ts
function findUnknownNames(root, isKnown, isKnownMember, intoFilters = false) {
  const found = [];
  const walk = (node, locals) => {
    switch (node.type) {
      case "name":
        if (node.name !== "?" && !locals.has(node.name) && !isKnown(node.name)) found.push({ name: node.name, span: { start: node.start, end: node.end } });
        return;
      case "context": {
        const inner = new Set(locals);
        for (const e of node.entries) {
          walk(e.value, inner);
          inner.add(e.key);
        }
        return;
      }
      case "for":
      case "quantified": {
        const inner = new Set(locals);
        if (node.type === "for") inner.add("partial");
        for (const it of node.iterators) {
          walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          inner.add(it.name);
        }
        walk(node.body, inner);
        return;
      }
      case "function": {
        const inner = new Set(locals);
        for (const p of node.params) inner.add(p.name);
        walk(node.body, inner);
        return;
      }
      case "filter":
        walk(node.expr, locals);
        if (intoFilters) walk(node.filter, /* @__PURE__ */ new Set([...locals, "item"]));
        return;
      case "path":
        if (isKnownMember && node.expr.type === "name" && !locals.has(node.expr.name) && isKnown(node.expr.name) && !isKnownMember(node.expr.name, node.name)) {
          found.push({ name: `${node.expr.name}.${node.name}`, span: { start: node.start, end: node.end } });
          return;
        }
        walk(node.expr, locals);
        return;
      case "call":
        walk(node.fn, locals);
        node.args.forEach((a) => walk(a, locals));
        return;
      case "list":
        node.items.forEach((a) => walk(a, locals));
        return;
      case "range":
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case "unaryCmp":
      case "neg":
      case "instanceOf":
        walk(node.expr, locals);
        return;
      case "binary":
        walk(node.left, locals);
        walk(node.right, locals);
        return;
      case "between":
        walk(node.expr, locals);
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case "in":
        walk(node.expr, locals);
        node.tests.forEach((a) => walk(a, locals));
        return;
      case "if":
        walk(node.cond, locals);
        walk(node.then, locals);
        walk(node.else, locals);
        return;
      case "unaryTests":
        node.tests.forEach((a) => walk(a, locals));
        return;
    }
  };
  walk(root, /* @__PURE__ */ new Set());
  return found;
}

// ../engine/src/feel/index.ts
var NameSet = class _NameSet {
  static {
    this.ids = /* @__PURE__ */ new Map();
  }
  /** The names with spaces as an index for the parser. Built once. */
  get index() {
    return this.built ??= buildNameIndex(this.names);
  }
  constructor(names) {
    const set = new Set(BUILTIN_NAMES);
    for (const n of names) {
      const t = n.trim().replace(/\s+/g, " ");
      if (t) set.add(t);
    }
    this.names = [...set].sort();
    const key = this.names.join("");
    let id = _NameSet.ids.get(key);
    if (id === void 0) {
      if (_NameSet.ids.size > 200) _NameSet.ids.clear();
      id = nextNameSetId++;
      _NameSet.ids.set(key, id);
    }
    this.id = id;
  }
};
var nextNameSetId = 1;
var cache = /* @__PURE__ */ new Map();
function compile(source, mode, names) {
  const key = `${names.id}${mode}${source}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = { mode, source };
  try {
    const p = new Parser(source, { index: names.index });
    out.node = mode === "expression" ? p.parseExpression() : p.parseUnaryTests();
  } catch (e) {
    if (e instanceof RangeError) {
      out.error = { severity: "error", code: "FEEL_SYNTAX", message: "The expression is nested too deeply.", span: { start: 0, end: source.length }, source };
    } else if (!(e instanceof FeelSyntaxError)) throw e;
    else
      out.error = {
        severity: "error",
        code: "FEEL_SYNTAX",
        message: e.message.endsWith(".") ? e.message : e.message + ".",
        span: { start: e.start, end: e.end },
        source
      };
  }
  if (cache.size > 2e4) cache.clear();
  cache.set(key, out);
  return out;
}
var ERROR_CODES = /* @__PURE__ */ new Set([
  "FEEL_SYNTAX",
  "UNKNOWN_NAME",
  "NOT_A_FUNCTION",
  "UNKNOWN_TYPE",
  "UNSUPPORTED",
  "BAD_EXPRESSION",
  "CYCLE",
  "BROKEN_LINK",
  "IMPORT_MISSING",
  "IMPORT_NAMESPACE_MISMATCH",
  "IMPORT_ELEMENT_MISSING",
  "NO_LOGIC",
  "RECURSION",
  "TOO_DEEP",
  "HIT_POLICY_UNIQUE",
  "HIT_POLICY_ANY",
  "HIT_POLICY_PRIORITY",
  "HIT_POLICY_COLLECT"
]);
function warningToIssue(w, extra = {}) {
  return {
    severity: ERROR_CODES.has(w.code) ? "error" : "warning",
    code: w.code,
    message: w.message,
    ...w.span ? { span: { start: w.span.start, end: w.span.end } } : {},
    ...w.source !== void 0 ? { source: w.source } : {},
    ...extra
  };
}
function collectNames(v, into, depth = 0) {
  if (depth > 6 || v === null) return;
  if (Array.isArray(v)) {
    for (const item of v.slice(0, 20)) collectNames(item, into, depth + 1);
  } else if (isContext(v)) {
    for (const k of Object.keys(v)) {
      into.add(k);
      collectNames(v[k], into, depth + 1);
    }
  }
}
function prepare(context, extraNames) {
  const vars = fromJson(context ?? {});
  const set = new Set(extraNames ?? []);
  collectNames(vars, set);
  return { vars, names: new NameSet(set) };
}
function runtime(options) {
  const now = options?.now;
  return new Runtime(now ? () => now : void 0, now ? options?.nowOffset : void 0);
}
function safely(run2, rt) {
  try {
    return run2();
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return rt.warn("TOO_DEEP", "The expression is nested too deeply, or a function calls itself too many times. The result is null.");
  }
}
function evaluateFeel(text, context, options) {
  const { vars, names } = prepare(context, options?.names);
  const c = compile(text, "expression", names);
  if (!c.node) return { value: null, json: null, issues: [c.error] };
  const rt = runtime(options);
  const value = safely(() => evaluate(c.node, new Scope(vars), rt), rt);
  return { value, json: toJson(value), issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}
function evaluateUnaryTests(text, input, context, options) {
  const { vars, names } = prepare(context, options?.names);
  const c = compile(text, "unaryTests", names);
  if (!c.node) return { matches: null, issues: [c.error] };
  const rt = runtime(options);
  const matches = safely(() => evaluateTests(c.node, fromJson(input), new Scope(vars), rt), rt);
  return { matches, issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}
function renameInFeel(text, from, to, opts = {}) {
  const name = from.trim().replace(/\s+/g, " ");
  if (!name || !text.trim()) return text;
  const c = compile(text, opts.mode ?? "expression", new NameSet([...opts.names ?? [], name]));
  if (!c.node) return null;
  const spans = findUnknownNames(c.node, (n) => n !== name, void 0, true).map((u) => u.span).sort((a, b) => b.start - a.start);
  let out = text;
  for (const s of spans) out = out.slice(0, s.start) + to + out.slice(s.end);
  return out;
}
function renameFieldInFeel(text, from, to, types, opts = {}) {
  if (!text.trim()) return { text, unsure: 0 };
  const c = compile(text, opts.mode ?? "expression", new NameSet([...opts.names ?? [], from]));
  if (!c.node) return null;
  const spans = [];
  let unsure = 0;
  const hit = (start, end) => spans.push({ start, end });
  const memberStart = (from2) => {
    let p = from2;
    const skip = (brackets) => {
      for (; ; ) {
        if (/\s/.test(text[p] ?? "")) p++;
        else if (text.startsWith("/*", p)) {
          const end = text.indexOf("*/", p + 2);
          p = end < 0 ? text.length : end + 2;
        } else if (text.startsWith("//", p)) {
          const end = text.indexOf("\n", p);
          p = end < 0 ? text.length : end + 1;
        } else if (brackets && text[p] === ")") p++;
        else return;
      }
    };
    skip(true);
    if (text[p] === ".") p++;
    skip(false);
    return p;
  };
  const nameType = (node, frames) => {
    if (node.name === "?") return opts.input;
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ("locals" in f) {
        if (f.locals.has(node.name)) return f.locals.get(node.name);
        continue;
      }
      if (node.name === "item" && !(f.item !== void 0 && types.has?.(f.item, "item"))) return f.item;
      if (f.item === void 0) {
        if (node.name === from && types.ofName(from) === void 0) {
          unsure++;
          return void 0;
        }
        continue;
      }
      if (node.name === from && types.isOwner(f.item)) {
        const outside = types.isName?.(from) || frames.slice(0, i).some((o) => "locals" in o && o.locals.has(from));
        if (outside) unsure++;
        else hit(node.start, node.end);
        return types.field(f.item, from);
      }
      if (node.name === to && types.isOwner(f.item)) unsure++;
      const t = types.field(f.item, node.name);
      if (t !== void 0 || types.has?.(f.item, node.name)) return t;
    }
    return types.ofName(node.name);
  };
  const walk = (node, frames) => {
    switch (node.type) {
      case "name":
        return nameType(node, frames);
      case "path": {
        const base = walk(node.expr, frames);
        if (base === void 0) {
          if (node.name === from) unsure++;
          return void 0;
        }
        if (node.name === from && types.isOwner(base)) {
          hit(memberStart(node.expr.end), node.end);
        }
        return types.field(base, node.name);
      }
      case "filter": {
        const base = walk(node.expr, frames);
        walk(node.filter, [...frames, { item: base }]);
        return base;
      }
      case "context": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        for (const e of node.entries) locals.set(e.key, walk(e.value, inner));
        return void 0;
      }
      case "for":
      case "quantified": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        if (node.type === "for") locals.set("partial", void 0);
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          locals.set(it.name, it.to ? void 0 : t);
        }
        const body = walk(node.body, inner);
        return node.type === "for" ? body : void 0;
      }
      case "function": {
        const locals = /* @__PURE__ */ new Map();
        for (const p of node.params) locals.set(p.name, void 0);
        walk(node.body, [...frames, { locals }]);
        return void 0;
      }
      case "call": {
        node.args.forEach((a) => walk(a, frames));
        const fn = node.fn;
        if (fn.type === "name") {
          const local = frames.some((f) => "locals" in f && f.locals.has(fn.name));
          return local ? void 0 : types.resultOf?.(fn.name);
        }
        walk(fn, frames);
        return void 0;
      }
      case "list": {
        const all = node.items.map((a) => walk(a, frames));
        return all.every((t) => t === all[0]) ? all[0] : void 0;
      }
      case "if": {
        walk(node.cond, frames);
        const a = walk(node.then, frames);
        const b = walk(node.else, frames);
        return a === b ? a : void 0;
      }
      case "range":
        walk(node.low, frames);
        walk(node.high, frames);
        return void 0;
      case "unaryCmp":
      case "neg":
      case "instanceOf":
        walk(node.expr, frames);
        return void 0;
      case "binary":
        walk(node.left, frames);
        walk(node.right, frames);
        return void 0;
      case "between":
        walk(node.expr, frames);
        walk(node.low, frames);
        walk(node.high, frames);
        return void 0;
      case "in":
        walk(node.expr, frames);
        node.tests.forEach((a) => walk(a, frames));
        return void 0;
      case "unaryTests":
        node.tests.forEach((a) => walk(a, frames));
        return void 0;
      default:
        return void 0;
    }
  };
  const type = walk(c.node, opts.item ? [{ item: opts.item.type }, ...opts.inside?.size ? [{ locals: opts.inside }] : []] : []);
  let out = text;
  for (const s of spans.sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + to + out.slice(s.end);
  return { text: out, unsure, type };
}
function checkFeel(text, opts = {}) {
  const c = compile(text, opts.mode ?? "expression", new NameSet(opts.names ?? []));
  return c.error ? [c.error] : [];
}
var BUILTIN_SET = new Set(BUILTIN_NAMES);
function unknownNamesInFeel(text, opts) {
  const known2 = new Set(opts.names);
  const c = compile(text, opts.mode ?? "expression", new NameSet([.../* @__PURE__ */ new Set([...known2, ...opts.fields ?? []])]));
  if (!c.node) return [c.error];
  const member2 = opts.members ? (base, name) => {
    const list2 = opts.members(base);
    return list2 === void 0 || new Set(list2).has(name);
  } : void 0;
  return findUnknownNames(c.node, (n) => known2.has(n) || BUILTIN_SET.has(n), member2).map((u) => {
    const dot = u.name.indexOf(".");
    const field = dot > 0 && member2 && known2.has(u.name.slice(0, dot));
    return {
      severity: "error",
      code: field ? "UNKNOWN_FIELD" : "UNKNOWN_NAME",
      message: field ? `There is no field "${u.name.slice(dot + 1)}" in "${u.name.slice(0, dot)}".` : `The name "${u.name}" is not known here.`,
      span: u.span,
      source: text
    };
  });
}

// ../engine/src/feel/types.ts
var ANY = { kind: "any" };
var NULL = { kind: "null" };
var NUMBER = { kind: "number" };
var STRING = { kind: "string" };
var BOOLEAN = { kind: "boolean" };
var SIMPLE = /* @__PURE__ */ new Set(["number", "string", "boolean", "date", "time", "date and time", "days and time duration", "years and months duration"]);
var listOf = (of) => ({ kind: "list", of });
var isSimple = (t) => SIMPLE.has(t.kind);
var PROPERTIES = {
  date: { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER },
  time: { hour: NUMBER, minute: NUMBER, second: NUMBER, "time offset": { kind: "days and time duration" }, timezone: STRING },
  "date and time": { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER, hour: NUMBER, minute: NUMBER, second: NUMBER, "time offset": { kind: "days and time duration" }, timezone: STRING },
  "years and months duration": { years: NUMBER, months: NUMBER },
  "days and time duration": { days: NUMBER, hours: NUMBER, minutes: NUMBER, seconds: NUMBER }
};
var WORDS = {
  number: "a number",
  string: "a string",
  boolean: "a boolean",
  date: "a date",
  time: "a time",
  "date and time": "a date and time",
  "days and time duration": "a days and time duration",
  "years and months duration": "a years and months duration"
};
function typeText(t, depth = 0) {
  switch (t.kind) {
    case "any":
      return "not known";
    case "null":
      return "null";
    case "list":
      return t.name ?? `list of ${t.of.kind === "any" ? "values" : typeText(t.of, depth + 1)}`;
    case "context": {
      if (t.name) return t.name;
      const names = Object.keys(t.fields);
      if (depth > 0 || !names.length) return "context";
      return `context with ${names.length === 1 ? "the field" : "the fields"} ${names.slice(0, 6).join(", ")}${names.length > 6 ? ", ..." : ""}`;
    }
    case "range":
      return `range of ${t.of.kind === "any" ? "values" : typeText(t.of, depth + 1)}`;
    case "function":
      return t.params ? `function (${t.params.map((p) => p.name).join(", ")})${t.result.kind === "any" ? "" : ` that gives ${typeText(t.result, depth + 1)}`}` : "function";
    default:
      return t.name && t.name !== t.kind ? `${t.name} (${t.kind})` : t.kind;
  }
}
function aType(t) {
  if (isSimple(t)) return WORDS[t.kind];
  if (t.kind === "list") return "a list";
  if (t.kind === "context") return t.name ? `a value of the type ${t.name}` : "a context";
  if (t.kind === "range") return "a range";
  if (t.kind === "function") return "a function";
  return t.kind === "null" ? "null" : "a value";
}
function fieldsOfType(t) {
  if (t.kind === "list") return fieldsOfType(t.of).map((f) => ({ name: f.name, type: listOf(f.type) }));
  if (t.kind === "context") return Object.keys(t.fields).map((name) => ({ name, type: t.fields[name] }));
  if (t.kind === "range") return [{ name: "start", type: t.of }, { name: "end", type: t.of }, { name: "start included", type: BOOLEAN }, { name: "end included", type: BOOLEAN }];
  const p = PROPERTIES[t.kind];
  return p ? Object.keys(p).map((name) => ({ name, type: p[name] })) : [];
}
function same2(a, b, depth = 0) {
  if (a.kind !== b.kind || depth > 12) return false;
  if (a.kind === "list" && b.kind === "list") return same2(a.of, b.of, depth + 1);
  if (a.kind === "range" && b.kind === "range") return same2(a.of, b.of, depth + 1);
  if (a.kind === "context" && b.kind === "context") {
    const ka = Object.keys(a.fields);
    return ka.length === Object.keys(b.fields).length && ka.every((k) => b.fields[k] !== void 0 && same2(a.fields[k], b.fields[k], depth + 1));
  }
  return a.kind !== "function";
}
function unify(a, b) {
  if (a.kind === "null") return b;
  if (b.kind === "null") return a;
  if (a.kind === "any" || b.kind === "any") return ANY;
  if (a.kind === "list" && b.kind === "list") return listOf(unify(a.of, b.of));
  return same2(a, b) ? oneOf(a, b) : ANY;
}
function oneOf(a, b, depth = 0) {
  if (depth > 12) return a;
  if (a.kind === "list" && b.kind === "list") return listOf(oneOf(a.of, b.of, depth + 1));
  if (a.kind === "range" && b.kind === "range") return { ...a, of: oneOf(a.of, b.of, depth + 1) };
  if (a.kind !== "context" || b.kind !== "context") return a;
  const fields = {};
  for (const k of Object.keys(a.fields)) fields[k] = oneOf(a.fields[k], b.fields[k] ?? a.fields[k], depth + 1);
  const { name: _name, ...rest } = a;
  return { ...rest, fields, ...a.name !== void 0 && a.name === b.name ? { name: a.name } : {} };
}
function clash(a, b) {
  return isSimple(a) && isSimple(b) && a.kind !== b.kind;
}
var DTD = "days and time duration";
var YMD = "years and months duration";
var DT = "date and time";
function arithmetic2(op, a, b) {
  const duration = (t) => t === DTD || t === YMD;
  switch (op) {
    case "+":
      if (a === b && (a === "number" || a === "string" || duration(a))) return a;
      if ((a === "date" || a === DT) && duration(b)) return a;
      if (duration(a) && (b === "date" || b === DT)) return b;
      if (a === "time" && b === DTD) return "time";
      if (a === DTD && b === "time") return "time";
      return void 0;
    case "-":
      if (a === b && (a === "number" || duration(a))) return a;
      if (a === b && (a === "date" || a === DT || a === "time")) return DTD;
      if (a === "date" && b === DT || a === DT && b === "date") return DTD;
      if ((a === "date" || a === DT) && duration(b)) return a;
      if (a === "time" && b === DTD) return "time";
      return void 0;
    case "*":
      if (a === "number" && b === "number") return "number";
      if (duration(a) && b === "number") return a;
      if (a === "number" && duration(b)) return b;
      return void 0;
    case "/":
      if (a === "number" && b === "number") return "number";
      if (duration(a) && b === "number") return a;
      if (duration(a) && a === b) return "number";
      return void 0;
    case "**":
      return a === "number" && b === "number" ? "number" : void 0;
    default:
      return void 0;
  }
}
var OP_WORD = { "+": "add", "-": "subtract", "*": "multiply", "/": "divide", "**": "raise" };
var SIGNATURES = {
  date: [["s", "date"], ["date", "date"], ["n n n", "date"]],
  time: [["s", "time"], ["time", "time"], ["date", "time"], ["n n n dur?", "time"]],
  "date and time": [["s", DT], ["date", DT], ["date time", DT]],
  duration: [["s", "any"]],
  "years and months duration": [["date date", YMD]],
  number: [["any any? any?", "number"]],
  string: [["any", "string"]],
  context: [["any", "any"]],
  not: [["b", "boolean"]],
  substring: [["s n n?", "string"]],
  "string length": [["s", "number"]],
  "upper case": [["s", "string"]],
  "lower case": [["s", "string"]],
  "substring before": [["s s", "string"]],
  "substring after": [["s s", "string"]],
  replace: [["s s s s?", "string"]],
  contains: [["s s", "boolean"]],
  "starts with": [["s s", "boolean"]],
  "ends with": [["s s", "boolean"]],
  matches: [["s s s?", "boolean"]],
  split: [["s s", "list:string"]],
  "string join": [["list s? s?", "string"]],
  "list contains": [["list any", "boolean"]],
  count: [["any*", "number"]],
  min: [["any*", "elem"]],
  max: [["any*", "elem"]],
  sum: [["nums*", "number"]],
  mean: [["nums*", "number"]],
  product: [["nums*", "number"]],
  median: [["nums*", "number"]],
  stddev: [["nums*", "number"]],
  mode: [["nums*", "list:number"]],
  all: [["any*", "boolean"]],
  any: [["any*", "boolean"]],
  sublist: [["list n n?", "list0"]],
  append: [["list any*", "lists"]],
  concatenate: [["list*", "lists"]],
  "insert before": [["list n any", "any"]],
  remove: [["list n", "list0"]],
  "list replace": [["list any any", "any"]],
  reverse: [["list", "list0"]],
  "index of": [["list any", "list:number"]],
  union: [["list*", "lists"]],
  "distinct values": [["list", "list0"]],
  flatten: [["list", "list:any"]],
  sort: [["list fn?", "list0"]],
  decimal: [["n n", "number"]],
  floor: [["n n?", "number"]],
  ceiling: [["n n?", "number"]],
  "round up": [["n n?", "number"]],
  "round down": [["n n?", "number"]],
  "round half up": [["n n?", "number"]],
  "round half down": [["n n?", "number"]],
  abs: [["numdur", "arg0"]],
  modulo: [["n n", "number"]],
  sqrt: [["n", "number"]],
  log: [["n", "number"]],
  exp: [["n", "number"]],
  odd: [["n", "boolean"]],
  even: [["n", "boolean"]],
  now: [["", DT]],
  today: [["", "date"]],
  "day of week": [["date", "string"]],
  "month of year": [["date", "string"]],
  "day of year": [["date", "number"]],
  "week of year": [["date", "number"]],
  is: [["any any", "boolean"]],
  range: [["s", "any"]],
  "get value": [["any any", "any"]],
  "get entries": [["any", "list:any"]],
  "context put": [["any*", "any"]],
  "context merge": [["any*", "any"]]
};
for (const name of ["before", "after", "meets", "met by", "overlaps", "overlaps before", "overlaps after", "finishes", "finished by", "includes", "during", "starts", "started by", "coincides"]) SIGNATURES[name] = [["any any", "boolean"]];
var paramCache = /* @__PURE__ */ new Map();
function paramsOf(text) {
  let p = paramCache.get(text);
  if (!p) {
    p = text.split(" ").filter(Boolean).map((t) => ({ token: t.replace(/[?*]$/, ""), optional: t.endsWith("?"), rest: t.endsWith("*") }));
    paramCache.set(text, p);
  }
  return p;
}
var PARAM_WORD = { n: "a number", s: "a string", b: "a boolean", date: "a date", time: "a time", dur: "a duration", numdur: "a number or a duration", nums: "a number" };
function accepts(token2, arg) {
  if (token2 === "nums") return arg.kind === "list" ? !isSimple(arg.of) || arg.of.kind === "number" : !isSimple(arg) || arg.kind === "number";
  if (!isSimple(arg)) return true;
  switch (token2) {
    case "n":
      return arg.kind === "number";
    case "s":
      return arg.kind === "string";
    case "b":
      return arg.kind === "boolean";
    case "date":
      return arg.kind === "date" || arg.kind === DT;
    case "time":
      return arg.kind === "time" || arg.kind === DT;
    case "dur":
      return arg.kind === DTD || arg.kind === YMD;
    case "numdur":
      return arg.kind === "number" || arg.kind === DTD || arg.kind === YMD;
    default:
      return true;
  }
}
function resultOf(token2, args) {
  const items = (t) => t.kind === "list" ? t.of : t;
  switch (token2) {
    case "any":
      return ANY;
    case "arg0":
      return args[0] && isSimple(args[0]) ? args[0] : ANY;
    case "elem":
      return args.length ? args.map(items).reduce(unify) : ANY;
    case "list0":
      return !args[0] || args[0].kind === "any" || args[0].kind === "null" ? listOf(ANY) : args[0].kind === "list" ? args[0] : listOf(args[0]);
    case "lists":
      return listOf(args.length ? args.map(items).reduce((a, b) => a.kind === "any" || b.kind === "any" ? ANY : unify(a, b)) : ANY);
    default:
      if (token2.startsWith("list:")) return listOf(resultOf(token2.slice(5), args));
      return SIMPLE.has(token2) ? { kind: token2 } : ANY;
  }
}
function fromTypeNode(t, scope) {
  if (!t) return ANY;
  switch (t.kind) {
    case "named": {
      if (SIMPLE.has(t.name)) return { kind: t.name };
      return scope.name(`\0type ${t.name}`) ?? ANY;
    }
    case "list":
      return listOf(fromTypeNode(t.of, scope));
    case "range":
      return { kind: "range", of: fromTypeNode(t.of, scope) };
    case "context": {
      const fields = {};
      for (const f of t.fields) fields[f.name] = fromTypeNode(f.type, scope);
      return { kind: "context", fields };
    }
    case "function":
      return { kind: "function", result: fromTypeNode(t.result, scope) };
  }
}
function checkTypes(root, scope, isBuiltin = (n) => SIGNATURES[n] !== void 0) {
  const warnings = [];
  const seen = [];
  const warn = (node, message) => {
    if (!warnings.some((w) => w.span.start === node.start && w.span.end === node.end)) warnings.push({ message, span: { start: node.start, end: node.end } });
  };
  const nameType = (name, frames) => {
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ("locals" in f) {
        if (f.locals.has(name)) return f.locals.get(name);
        continue;
      }
      const item = f.item;
      if (item.kind === "context") {
        if (item.fields[name] !== void 0) return item.fields[name];
        if (name === "item") return item;
        if (item.open) return ANY;
        continue;
      }
      if (name === "item") return item;
      if (!isSimple(item)) return ANY;
    }
    return scope.name(name) ?? ANY;
  };
  const member2 = (base, name, node) => {
    switch (base.kind) {
      case "any":
      case "null":
        return ANY;
      case "list":
        return listOf(member2(base.of, name, node));
      case "context": {
        const t = base.fields[name];
        if (t !== void 0) return t;
        if (base.open) return ANY;
        const names = Object.keys(base.fields);
        warn(node, `${base.name ? `The type ${base.name}` : "This context"} has no field "${name}". ${names.length ? `Its fields are: ${names.join(", ")}.` : "It has no fields."}`);
        return ANY;
      }
      case "range": {
        if (name === "start" || name === "end") return base.of;
        if (name === "start included" || name === "end included") return BOOLEAN;
        warn(node, `A range has no field "${name}". Its fields are: start, end, start included, end included. The result is null.`);
        return ANY;
      }
      case "function":
        return ANY;
      default: {
        const p = PROPERTIES[base.kind];
        if (p?.[name]) return p[name];
        warn(node, p ? `${cap(WORDS[base.kind])} has no field "${name}". Its fields are: ${Object.keys(p).join(", ")}. The result is null.` : `${cap(WORDS[base.kind])} has no fields, so ".${name}" gives null.`);
        return ANY;
      }
    }
  };
  const test = (input, node, frames) => {
    switch (node.type) {
      case "any":
        return;
      case "unaryTests":
        node.tests.forEach((t) => test(input, t, frames));
        return;
      case "unaryCmp": {
        const t = walk(node.expr, frames);
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
        return;
      }
      case "range": {
        const of = walk(node, frames);
        if (of.kind === "range" && clash(input, of.of)) warn(node, `The value is ${aType(input)}, and the range is of ${typeText(of.of)} values. This test never matches.`);
        return;
      }
      case "list":
        if (input.kind !== "list") {
          node.items.forEach((t) => test(input, t, frames));
          seen.push({ node, type: listOf(ANY) });
          return;
        }
        walk(node, frames);
        return;
      default: {
        const t = walk(node, frames);
        if (t.kind === "boolean" && input.kind !== "boolean") return;
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
      }
    }
  };
  const call2 = (node, frames) => {
    const args = node.args.map((a) => walk(a, frames));
    const fn = node.fn;
    let callee;
    let builtin;
    if (fn.type === "name") {
      const local = frames.some((f) => "locals" in f && f.locals.has(fn.name));
      const known2 = local ? nameType(fn.name, frames) : scope.name(fn.name);
      if (known2) callee = known2;
      else if (isBuiltin(fn.name) && SIGNATURES[fn.name]) builtin = fn.name;
      seen.push({ node: fn, type: callee ?? (builtin ? { kind: "function", result: ANY } : ANY) });
    } else callee = walk(fn, frames);
    if (builtin) {
      const sigs = SIGNATURES[builtin];
      if (node.names) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], []) : ANY;
      const fitting = sigs.filter(([text2]) => {
        const p = paramsOf(text2);
        const min = p.filter((x) => !x.optional && !x.rest).length;
        return args.length >= min && (p.some((x) => x.rest) || args.length <= p.length);
      });
      if (!fitting.length) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], args) : ANY;
      const paramAt = (text2, i2) => {
        const p = paramsOf(text2);
        return p[Math.min(i2, p.length - 1)];
      };
      const good = fitting.find(([text2]) => args.every((a, i2) => accepts(paramAt(text2, i2).token, a)));
      if (good) return resultOf(good[1], args);
      const [text, result] = fitting[0];
      const i = args.findIndex((a, k) => !accepts(paramAt(text, k).token, a));
      const token2 = paramAt(text, i).token;
      const what = token2 === "nums" && args[i].kind === "list" ? "a list of numbers" : PARAM_WORD[token2];
      warn(node.args[i], `Parameter ${i + 1} of "${builtin}" must be ${what}, but it gets ${args[i].kind === "list" ? `a list of ${typeText(args[i].of)} values` : aType(args[i])}. The result is null.`);
      return resultOf(result, args);
    }
    if (callee?.kind !== "function") return ANY;
    if (callee.params) {
      const params = callee.params;
      node.args.forEach((arg, i) => {
        const p = node.names ? params.find((x) => x.name === node.names[i]) : params[i];
        if (!p) return;
        const fault = misfit(args[i], p.type);
        if (fault) warn(arg, `The parameter "${p.name}"${callee.name ? ` of "${callee.name}"` : ""} has the type ${typeText(p.type)}, but it gets ${fault}. The call then gives null.`);
      });
    }
    return callee.result;
  };
  const walk = (node, frames) => {
    const type2 = typeOf2(node, frames);
    seen.push({ node, type: type2 });
    return type2;
  };
  const typeOf2 = (node, frames) => {
    switch (node.type) {
      case "num":
        return NUMBER;
      case "str":
        return STRING;
      case "bool":
        return BOOLEAN;
      case "null":
        return NULL;
      case "any":
        return ANY;
      case "temporal": {
        const v = node.value.trim();
        if (/^-?P/.test(v)) return { kind: /[DT]/.test(v.replace(/^-?P/, "")) ? DTD : YMD };
        if (/^-?\d{4,}-\d\d-\d\dT/.test(v)) return { kind: DT };
        if (/^-?\d{4,}-\d\d-\d\d$/.test(v)) return { kind: "date" };
        if (/^\d\d:\d\d/.test(v)) return { kind: "time" };
        return ANY;
      }
      case "name":
        return node.name === "?" ? scope.input ?? ANY : nameType(node.name, frames);
      case "list":
        return listOf(node.items.length ? node.items.map((i) => walk(i, frames)).reduce(unify) : ANY);
      case "context": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        const fields = {};
        for (const e of node.entries) {
          const t = walk(e.value, inner);
          locals.set(e.key, t);
          fields[e.key] = t;
        }
        return { kind: "context", fields };
      }
      case "range": {
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        return { kind: "range", of: unify(low, high) };
      }
      case "unaryCmp":
        return { kind: "range", of: walk(node.expr, frames) };
      case "neg": {
        const t = walk(node.expr, frames);
        if (t.kind === "number" || t.kind === DTD || t.kind === YMD) return t;
        if (isSimple(t)) warn(node, `A minus sign does not work in front of ${aType(t)}. The result is null.`);
        return ANY;
      }
      case "binary": {
        const a = walk(node.left, frames);
        const b = walk(node.right, frames);
        if (node.op === "and" || node.op === "or") {
          const decides = (n) => n.type === "bool" && n.value === (node.op === "or");
          if (isSimple(a) && a.kind !== "boolean" && !decides(node.right)) warn(node.left, `"${node.op}" needs true or false on each side, but the left side is ${aType(a)}.`);
          if (isSimple(b) && b.kind !== "boolean" && !decides(node.left)) warn(node.right, `"${node.op}" needs true or false on each side, but the right side is ${aType(b)}.`);
          return BOOLEAN;
        }
        if (["=", "!=", "<", "<=", ">", ">="].includes(node.op)) {
          if (clash(a, b)) warn(node, `${cap(aType(a))} is compared with ${aType(b)}. The result is null, so the comparison is never true.`);
          else if (a.kind === "boolean" && b.kind === "boolean" && node.op !== "=" && node.op !== "!=") warn(node, `"${node.op}" does not work with true and false. The result is null.`);
          return BOOLEAN;
        }
        if (!isSimple(a) || !isSimple(b)) return ANY;
        const r = arithmetic2(node.op, a.kind, b.kind);
        if (r) return { kind: r };
        warn(node, a.kind === b.kind ? `"${node.op}" does not work with two ${typeText(a)} values. The result is null.` : `"${node.op}" cannot ${OP_WORD[node.op]} ${aType(a)} and ${aType(b)}. The result is null.`);
        return ANY;
      }
      case "between": {
        const t = walk(node.expr, frames);
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        if (clash(t, low)) warn(node.low, `${cap(aType(t))} is compared with ${aType(low)}. The result is null.`);
        else if (clash(t, high)) warn(node.high, `${cap(aType(t))} is compared with ${aType(high)}. The result is null.`);
        return BOOLEAN;
      }
      case "in": {
        const t = walk(node.expr, frames);
        node.tests.forEach((x) => test(t, x, frames));
        return BOOLEAN;
      }
      case "instanceOf":
        walk(node.expr, frames);
        return BOOLEAN;
      case "path":
        return member2(walk(node.expr, frames), node.name, node);
      case "filter": {
        const base = walk(node.expr, frames);
        const item = base.kind === "list" ? base.of : base.kind === "null" ? ANY : base;
        const f = walk(node.filter, [...frames, { item }]);
        if (f.kind === "number") return item;
        if (f.kind === "boolean") return listOf(item);
        return ANY;
      }
      case "call":
        return call2(node, frames);
      case "if": {
        const c = walk(node.cond, frames);
        if (isSimple(c) && c.kind !== "boolean") warn(node.cond, `The condition of "if" is ${aType(c)}, not true or false. So the result is always the "else" part.`);
        return unify(walk(node.then, frames), walk(node.else, frames));
      }
      case "for":
      case "quantified": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) {
            walk(it.to, inner);
            locals.set(it.name, NUMBER);
          } else locals.set(it.name, t.kind === "list" ? t.of : t.kind === "range" ? t.of : t.kind === "null" ? ANY : t);
        }
        if (node.type === "quantified") {
          walk(node.body, inner);
          return BOOLEAN;
        }
        locals.set("partial", listOf(ANY));
        return listOf(walk(node.body, inner));
      }
      case "function": {
        const locals = /* @__PURE__ */ new Map();
        const params = node.params.map((p) => ({ name: p.name, type: fromTypeNode(p.type, scope) }));
        for (const p of params) locals.set(p.name, p.type);
        const result = node.external ? ANY : walk(node.body, [...frames, { locals }]);
        return { kind: "function", params, result };
      }
      case "unaryTests":
        node.tests.forEach((t) => test(scope.input ?? ANY, t, frames));
        return BOOLEAN;
    }
  };
  const type = walk(root, scope.item ? [{ item: scope.item }] : []);
  return {
    type,
    warnings,
    at(pos) {
      let best;
      for (const s of seen) {
        if (s.node.start > pos || s.node.end < pos) continue;
        if (!best || s.node.end - s.node.start < best.node.end - best.node.start) best = s;
      }
      return best ? { type: best.type, span: { start: best.node.start, end: best.node.end } } : void 0;
    }
  };
}
var cap = (s) => s[0].toUpperCase() + s.slice(1);
function misfit(got, want, depth = 0) {
  if (depth > 12 || got.kind === "any" || got.kind === "null" || want.kind === "any" || want.kind === "null") return void 0;
  if (isSimple(want)) {
    if (isSimple(got)) return got.kind === want.kind || got.kind === "date" && want.kind === DT ? void 0 : aType(got);
    return got.kind === "context" ? aType(got) : void 0;
  }
  if (want.kind === "list") {
    const item = got.kind === "list" ? got.of : got;
    const inner = misfit(item, want.of, depth + 1);
    return inner && (got.kind === "list" ? `a list of ${typeText(item)} values` : inner);
  }
  if (want.kind === "context") {
    if (isSimple(got)) return aType(got);
    if (got.kind !== "context") return void 0;
    for (const name of Object.keys(want.fields)) {
      if (got.fields[name] === void 0) continue;
      const inner = misfit(got.fields[name], want.fields[name], depth + 1);
      if (inner) return `${inner} for the field "${name}"`;
    }
  }
  return void 0;
}

// ../engine/src/type-check.ts
var SIMPLE2 = Object.assign(/* @__PURE__ */ Object.create(null), {
  number: "number",
  string: "string",
  boolean: "boolean",
  date: "date",
  time: "time",
  "date and time": "date and time",
  dateTime: "date and time",
  "days and time duration": "days and time duration",
  dayTimeDuration: "days and time duration",
  "years and months duration": "years and months duration",
  yearMonthDuration: "years and months duration"
});
var BOOLEAN2 = { kind: "boolean" };
var NUMBER2 = { kind: "number" };
var listOf2 = (of) => ({ kind: "list", of });
var known = (t) => !!t && t.kind !== "any" && t.kind !== "null";
var TypeChecker = class {
  constructor(cellLabel2) {
    this.cellLabel = cellLabel2;
    this.refs = /* @__PURE__ */ new Map();
    this.busyRefs = /* @__PURE__ */ new Set();
    this.elements = /* @__PURE__ */ new Map();
    this.busy = /* @__PURE__ */ new Set();
  }
  /** The type that a `typeRef` of a model names. */
  ofRef(unit, typeRef, depth = 0) {
    const ref = typeRef?.trim();
    if (!ref || ref === "Any" || depth > 12) return ANY;
    if (SIMPLE2[ref]) return { kind: SIMPLE2[ref] };
    const list2 = /^list<(.*)>$/.exec(ref);
    if (list2) return listOf2(this.ofRef(unit, list2[1], depth + 1));
    if (/^(context|function|range)</.test(ref)) return ANY;
    const found = unit.lookupType(ref);
    if (!found) return ANY;
    const key = `${found.unit.model.namespace}${found.item.id ?? ""}${found.item.name}`;
    const done = this.refs.get(key);
    if (done) return done;
    if (this.busyRefs.has(key)) return ANY;
    this.busyRefs.add(key);
    const t = this.ofItem(found.unit, found.item, found.item.name, depth);
    this.busyRefs.delete(key);
    this.refs.set(key, t);
    return t;
  }
  ofItem(unit, item, name, depth) {
    if (item.functionItem) return ANY;
    let t;
    if (item.components.length) {
      const fields = {};
      for (const c of item.components) fields[normalizeName(c.name)] = this.ofItem(unit, c, void 0, depth + 1);
      t = { kind: "context", fields, ...name ? { name } : {} };
    } else if (item.typeRef) {
      const base = this.ofRef(unit, item.typeRef, depth + 1);
      t = name && isSimple(base) ? { ...base, name } : base;
    } else return ANY;
    return item.isCollection ? listOf2(t) : t;
  }
  /** The type of the value that an element gives to the logic that uses it. */
  elementType(unit, e) {
    const key = unit.key(e.id);
    const done = this.elements.get(key);
    if (done) return done;
    if (this.busy.has(key)) return e.kind === "bkm" ? this.bkmType(unit, e, ANY) : ANY;
    this.busy.add(key);
    let t = ANY;
    if (e.kind === "inputData") t = this.ofRef(unit, e.variable.typeRef);
    else if (e.kind === "decision") {
      const declared = this.ofRef(unit, e.variable.typeRef);
      t = known(declared) ? declared : e.expression ? this.check(unit, e) : ANY;
    } else if (e.kind === "bkm") {
      const logic = e.encapsulatedLogic;
      const declared = logic ? [this.ofRef(unit, logic.typeRef), this.ofRef(unit, logic.body?.typeRef)].find(known) : void 0;
      const feel = !logic?.functionKind || logic.functionKind === "FEEL";
      const made = declared ?? (logic?.body && feel ? this.check(unit, e) : ANY);
      t = this.bkmType(unit, e, made.kind === "function" ? made.result : made);
    } else if (e.kind === "decisionService") {
      const params = [...e.inputData, ...e.inputDecisions].map((ref) => {
        const target = unit.resolve(ref);
        const typed2 = target && (target.e.kind === "inputData" || target.e.kind === "decision") ? this.ofRef(target.unit, target.e.variable.typeRef) : ANY;
        return { name: normalizeName(target?.e.name ?? ref), type: typed2 };
      });
      const outs = e.outputDecisions.map((ref) => unit.resolve(ref));
      let result = ANY;
      if (outs.length === 1 && outs[0]) result = this.elementType(outs[0].unit, outs[0].e);
      else if (outs.length > 1 && outs.every((o) => o && o.e.name === normalizeName(o.e.name))) {
        const fields = {};
        for (const o of outs) fields[o.e.name] = this.elementType(o.unit, o.e);
        result = { kind: "context", fields };
      }
      t = { kind: "function", params, result, name: e.name };
    }
    this.busy.delete(key);
    this.elements.set(key, t);
    return t;
  }
  bkmType(unit, e, result) {
    const params = (e.encapsulatedLogic?.parameters ?? []).map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
    return { kind: "function", params, result, name: e.name };
  }
  /** The names that the logic of an element can use, with their types. */
  scopeOf(unit, e) {
    const names = /* @__PURE__ */ new Map();
    const imported = /* @__PURE__ */ new Map();
    const bind = (ref) => {
      const found = ref === void 0 ? void 0 : unit.resolve(ref);
      if (!found) return;
      const name = normalizeName(found.e.name);
      const t = this.elementType(found.unit, found.e);
      if (found.unit === unit) {
        names.set(name, t);
        return;
      }
      for (const alias of unit.aliasesOf(found.unit)) {
        if (alias === "") {
          if (!unit.byName.has(name)) names.set(name, t);
        } else {
          if (!imported.has(alias)) imported.set(alias, {});
          imported.get(alias)[name] = t;
        }
      }
    };
    if (e.kind === "decision") {
      for (const r of e.informationRequirements) {
        bind(r.requiredInput);
        bind(r.requiredDecision);
      }
    }
    if (e.kind === "decision" || e.kind === "bkm") for (const k of e.knowledgeRequirements) bind(k.requiredKnowledge);
    if (e.kind === "bkm") names.set(normalizeName(e.name), this.busy.has(unit.key(e.id)) ? this.bkmType(unit, e, ANY) : this.elementType(unit, e));
    for (const [alias, fields] of imported) names.set(alias, { kind: "context", fields, open: true });
    return names;
  }
  /** Reads one FEEL text with the names given. */
  text(unit, text, mode, names, more = {}) {
    if (!text.trim()) return void 0;
    if (unit.links.some((l) => !l.unit && (l.name === "" || text.includes(l.name)))) return void 0;
    const c = unit.compile(text, mode);
    if (c.error || !c.node) return void 0;
    return checkTypes(c.node, { name: (n) => n.startsWith("\0type ") ? this.ofRef(unit, n.slice(6)) : names(n), ...more });
  }
  /**
   * Reads the logic of a decision or a BKM. It gives the type of the result, and it puts the places where the
   * types do not fit into `issues`.
   */
  check(unit, e, issues) {
    const expr = e.kind === "decision" ? e.expression : e.encapsulatedLogic;
    if (!expr) return ANY;
    const scope = this.scopeOf(unit, e);
    const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const warn = (message, cell, at) => {
      if (!issues) return;
      const label = this.cellLabel(cell);
      issues.push({ severity: "warning", code: "TYPE", message: label + message, ...where, ...cell ? { cell } : {}, ...at ? { span: { start: at.start, end: at.end }, source: at.text } : {} });
    };
    const feel = (text, mode, cell, ctx, input) => {
      if (ctx.blind) return ANY;
      const r = this.text(unit, text, mode, (n) => ctx.locals.get(n) ?? scope.get(n), { input, item: ctx.item });
      if (!r) return ANY;
      for (const w of r.warnings) warn(w.message, cell, { text, ...w.span });
      return r.type;
    };
    const fit2 = (got2, want2, what, x, cell) => {
      const fault = want2 && misfit(got2, want2);
      if (!fault) return;
      const at = x?.kind === "literal" ? { text: x.text, start: x.text.length - x.text.trimStart().length, end: x.text.trimEnd().length } : void 0;
      warn(`The value is ${fault}, but ${what} is ${typeText(want2)}. A value that does not fit its type becomes null.`, cell, at);
    };
    const table = (x, ctx, want2) => {
      const inputs = x.inputs.map((i, column2) => feel(i.expression.text, "expression", { column: column2, part: "inputExpression" }, ctx));
      x.inputs.forEach((i, column2) => i.inputValues && feel(i.inputValues.text, "unaryTests", { column: column2, part: "inputExpression" }, ctx, inputs[column2]));
      const many = x.hitPolicy === "RULE ORDER" || x.hitPolicy === "OUTPUT ORDER" || x.hitPolicy === "COLLECT" && !x.aggregation;
      const one = want2?.kind === "list" ? want2.of : want2;
      const wants = x.outputs.map((o) => {
        const own2 = this.ofRef(unit, o.typeRef);
        if (known(own2)) return { type: own2, what: "the type of the column" };
        if (!one || x.hitPolicy === "COLLECT" && x.aggregation) return void 0;
        if (x.outputs.length === 1) return { type: one, what: `the type of "${e.name}"` };
        const field = one.kind === "context" ? one.fields[normalizeName(o.name ?? "")] : void 0;
        return field ? { type: field, what: `the type of the field "${o.name}"` } : void 0;
      });
      const columns = x.outputs.map(() => []);
      x.outputs.forEach((o, column2) => {
        if (o.outputValues) feel(o.outputValues.text, "unaryTests", { column: column2, part: "defaultOutput" }, ctx, wants[column2]?.type);
        if (o.defaultOutputEntry?.text.trim()) {
          const t = feel(o.defaultOutputEntry.text, "expression", { column: column2, part: "defaultOutput" }, ctx);
          fit2(t, wants[column2]?.type, wants[column2]?.what ?? "", o.defaultOutputEntry, { column: column2, part: "defaultOutput" });
          columns[column2].push(t);
        }
      });
      x.rules.forEach((r, rule) => {
        r.inputEntries.forEach((c, column2) => column2 < inputs.length && feel(c.text, "unaryTests", { rule, column: column2, part: "input" }, ctx, inputs[column2]));
        r.outputEntries.forEach((c, column2) => {
          if (column2 >= x.outputs.length) return;
          const t = feel(c.text, "expression", { rule, column: column2, part: "output" }, ctx);
          fit2(t, wants[column2]?.type, wants[column2]?.what ?? "", { kind: "literal", text: c.text }, { rule, column: column2, part: "output" });
          columns[column2].push(c.text.trim() ? t : ANY);
        });
      });
      const column = (i) => {
        const own2 = this.ofRef(unit, x.outputs[i].typeRef);
        return known(own2) ? own2 : columns[i].length ? columns[i].reduce(unify) : ANY;
      };
      if (!x.outputs.length) return ANY;
      if (x.hitPolicy === "COLLECT" && x.aggregation) {
        if (x.aggregation === "COUNT") return NUMBER2;
        const t = column(0);
        return x.aggregation === "SUM" ? t.kind === "number" ? t : ANY : isSimple(t) ? t : ANY;
      }
      let row;
      if (x.outputs.length === 1) row = column(0);
      else if (x.outputs.some((o) => !o.name?.trim())) row = ANY;
      else {
        const fields = {};
        x.outputs.forEach((o, i) => fields[normalizeName(o.name)] = column(i));
        row = { kind: "context", fields };
      }
      return many ? listOf2(row) : row;
    };
    const visit = (x, ctx, want2) => {
      const declared = x.kind === "function" ? void 0 : this.ofRef(unit, x.typeRef);
      const got2 = value(x, ctx, known(declared) ? declared : want2);
      if (x.kind !== "decisionTable") fit2(got2, declared, "the type of the expression", x);
      return known(declared) ? declared : got2;
    };
    const deeper = (ctx) => ({ locals: new Map(ctx.locals), ...ctx.item || ctx.blind ? { blind: true } : {} });
    const value = (x, ctx, want2) => {
      switch (x.kind) {
        case "literal":
          return feel(x.text, "expression", void 0, ctx);
        case "decisionTable":
          return table(x, ctx, want2);
        case "function": {
          const inner = deeper(ctx);
          const params = x.parameters.map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
          for (const p of params) inner.locals.set(p.name, p.type);
          const declared = this.ofRef(unit, x.typeRef);
          const feelKind = !x.functionKind || x.functionKind === "FEEL";
          const body = x.body && feelKind ? visit(x.body, inner, known(declared) ? declared : void 0) : ANY;
          if (x.body && feelKind && x.body.kind !== "decisionTable") fit2(body, declared, "the type of the result of the function", x.body);
          return { kind: "function", params, result: known(declared) ? declared : body };
        }
        case "context": {
          const inner = deeper(ctx);
          const fields = {};
          for (const entry of x.entries) {
            const declared = entry.variable ? this.ofRef(unit, entry.variable.typeRef) : void 0;
            const t = entry.expression ? visit(entry.expression, inner, entry.variable ? known(declared) ? declared : void 0 : want2) : ANY;
            if (!entry.variable) return t;
            if (entry.expression?.kind !== "decisionTable") fit2(t, declared, `the type of the entry "${entry.variable.name}"`, entry.expression);
            const name = normalizeName(entry.variable.name);
            const type = known(declared) ? declared : t;
            inner.locals.set(name, type);
            fields[name] = type;
          }
          return { kind: "context", fields };
        }
        case "invocation": {
          const callee = x.callee ? visit(x.callee, ctx) : ANY;
          for (const b of x.bindings) {
            if (!b.expression) continue;
            const t = visit(b.expression, ctx);
            const p = callee.kind === "function" ? callee.params?.find((q) => q.name === normalizeName(b.parameter.name)) : void 0;
            if (p && callee.kind === "function") fit2(t, p.type, `the type of the parameter "${p.name}"${callee.name ? ` of "${callee.name}"` : ""}`, b.expression);
          }
          return callee.kind === "function" ? callee.result : ANY;
        }
        case "list":
          return listOf2(x.items.length ? x.items.map((i) => visit(i, ctx)).reduce(unify) : ANY);
        case "relation": {
          const columns = x.columns.map((c) => ({ name: normalizeName(c.name), declared: this.ofRef(unit, c.typeRef), seen: [] }));
          for (const r of x.rows) {
            r.cells.forEach((cell, i) => {
              const t = visit(cell, ctx);
              if (!columns[i]) return;
              fit2(t, columns[i].declared, `the type of the column "${columns[i].name}"`, cell);
              columns[i].seen.push(t);
            });
          }
          const fields = {};
          for (const c of columns) fields[c.name] = known(c.declared) ? c.declared : c.seen.length ? c.seen.reduce(unify) : ANY;
          return listOf2({ kind: "context", fields });
        }
        case "conditional": {
          const c = x.if.expression ? visit(x.if.expression, ctx) : ANY;
          if (isSimple(c) && c.kind !== "boolean") {
            const t = x.if.expression?.kind === "literal" ? x.if.expression.text : void 0;
            warn(`The box "if" gives ${typeText(c)}, not true or false. So the result is null.`, void 0, t === void 0 ? void 0 : { text: t, start: t.length - t.trimStart().length, end: t.trimEnd().length });
          }
          const a = x.then.expression ? visit(x.then.expression, ctx, want2) : ANY;
          const b = x.else.expression ? visit(x.else.expression, ctx, want2) : ANY;
          return unify(a, b);
        }
        case "filter": {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const item = base.kind === "list" ? base.of : base.kind === "null" ? ANY : base;
          const m = x.match.expression ? visit(x.match.expression, ctx.blind || ctx.item ? deeper(ctx) : { locals: ctx.locals, item }) : ANY;
          return m.kind === "number" ? item : m.kind === "boolean" ? listOf2(item) : ANY;
        }
        case "for":
        case "some":
        case "every": {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const inner = deeper(ctx);
          inner.locals.set(normalizeName(x.variable || "item"), base.kind === "list" || base.kind === "range" ? base.of : base.kind === "null" ? ANY : base);
          const body = x.body.expression ? visit(x.body.expression, inner) : ANY;
          return x.kind === "for" ? listOf2(body) : BOOLEAN2;
        }
        case "unsupported":
          return ANY;
      }
    };
    const want = e.kind === "decision" ? this.ofRef(unit, e.variable.typeRef) : void 0;
    const got = visit(expr, { locals: /* @__PURE__ */ new Map() }, known(want) ? want : void 0);
    if (e.kind === "decision" && expr.kind !== "decisionTable" && expr.kind !== "function") fit2(got, want, `the type of "${e.name}"`, expr);
    return got;
  }
};
function modelTypesOf(unit, cellLabel2) {
  const checker = new TypeChecker(cellLabel2);
  let warnings;
  return { warnings: () => warnings ??= typeWarningsOf(unit, checker), feel: (text, opts = {}) => feelTypesOf(unit, checker, text, opts) };
}
function typeWarningsOf(unit, checker) {
  const issues = [];
  for (const e of unit.model.drgElements) if (e.kind === "decision" || e.kind === "bkm") checker.check(unit, e, issues);
  const seen = /* @__PURE__ */ new Set();
  return issues.filter((i) => {
    const key = `${i.elementId}${JSON.stringify(i.cell ?? null)}${i.span?.start}${i.span?.end}${i.source ?? ""}${i.message}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
function feelTypesOf(unit, checker, text, opts) {
  const element = opts.element === void 0 ? void 0 : unit.byId.get(opts.element) ?? unit.byName.get(normalizeName(opts.element));
  const scope = element ? checker.scopeOf(unit, element) : /* @__PURE__ */ new Map();
  const named = opts.names ?? [];
  for (const n of [...named.filter((x) => x.element), ...named.filter((x) => !x.element)]) {
    const name = normalizeName(n.name);
    const e = n.element ? unit.byName.get(name) : void 0;
    let t = e ? checker.elementType(unit, e) : checker.ofRef(unit, n.typeRef);
    const from = n.itemOf ?? n.valueText;
    if (!e && !n.element && !known(t) && from?.trim()) {
      const base = checker.text(unit, from, "expression", (x) => scope.get(x))?.type ?? ANY;
      t = n.itemOf === void 0 ? base : base.kind === "list" || base.kind === "range" ? base.of : base.kind === "null" ? ANY : base;
    }
    if (e || !n.element) scope.set(name, n.parameters && !e ? { kind: "function", params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name } : t);
    else if (n.parameters) scope.set(name, { kind: "function", params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name });
    else if (known(t) || !scope.has(name)) scope.set(name, t);
  }
  let input = checker.ofRef(unit, opts.inputTypeRef);
  if (!known(input) && opts.inputText) input = checker.text(unit, opts.inputText, "expression", (n) => scope.get(n))?.type ?? ANY;
  const r = checker.text(unit, text, opts.mode ?? "expression", (n) => scope.get(n), { input });
  if (!r) return { type: ANY, warnings: [], at: () => void 0 };
  return {
    type: r.type,
    warnings: r.warnings.map((w) => ({ severity: "warning", code: "TYPE", message: w.message, span: w.span, source: text })),
    at: (pos) => r.at(pos)
  };
}

// ../engine/src/engine.ts
var own = (o, key) => typeof o === "object" && o !== null && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, key);
function dateAsDateTime(value, typeRef) {
  return value instanceof FeelDate && SIMPLE_TYPES[typeRef] === "date and time" ? new FeelDateTime(value.year, value.month, value.day, 0, 0, 0, 0) : value;
}
var SIMPLE_TYPES = Object.assign(/* @__PURE__ */ Object.create(null), {
  number: "number",
  string: "string",
  boolean: "boolean",
  date: "date",
  time: "time",
  "date and time": "date and time",
  dateTime: "date and time",
  "days and time duration": "days and time duration",
  dayTimeDuration: "days and time duration",
  "years and months duration": "years and months duration",
  yearMonthDuration: "years and months duration",
  // the column types of Camunda Modeler (since 1.17.5): FEEL has one number type
  integer: "number",
  long: "number",
  double: "number"
});
var list = (items) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
var ruleNumbers = (rules) => list(rules.map((r) => String(r + 1)));
function createEngine(model, options = {}) {
  return new EngineImpl(model, options);
}
function modelNames(model, options = {}) {
  return new EngineImpl(model, options).names.names;
}
function validateModel(model, options = {}) {
  return new EngineImpl(model, options).validate();
}
function typeWarnings(model, options = {}) {
  return modelTypes(model, options).warnings();
}
function feelTypes(model, text, opts = {}, options = {}) {
  return modelTypes(model, options).feel(text, opts);
}
function modelTypes(model, options = {}) {
  return modelTypesOf(new EngineImpl(model, options), cellLabel);
}
function feelTree(engine2, text, mode) {
  const c = engine2.compile(text, mode);
  return c.error ? { error: c.error.message } : { node: c.node };
}
function engineUnits(engine2) {
  const units = [...engine2.root.units.values()];
  return units.map((u) => ({
    model: u.model,
    importName: u.importName,
    paths: u.paths.map((p) => [...p]),
    links: u.links.filter((l) => l.unit).map((l) => ({ name: l.name, unit: units.indexOf(l.unit) }))
  }));
}
var EngineImpl = class _EngineImpl {
  constructor(model, options, root) {
    this.model = model;
    this.options = options;
    this.byId = /* @__PURE__ */ new Map();
    this.byName = /* @__PURE__ */ new Map();
    this.types = /* @__PURE__ */ new Map();
    /** All loaded models by namespace: the main model and every model it imports, directly or through other models. */
    this.units = /* @__PURE__ */ new Map();
    /** The DMN imports of this model, each with the engine of the imported model when that model was supplied. */
    this.links = [];
    /** The ways from the main model to this model, as lists of import names. The shortest way is first. */
    this.paths = [];
    /** The import name of this model as the main model sees it: '' for the main model, `outer.inner` for a nested import. */
    this.importName = "";
    /** Problems with the imports of all loaded models (kept on the main engine). */
    this.importIssues = [];
    this.ownNames = /* @__PURE__ */ new Set();
    const names = this.ownNames;
    for (const e of model.drgElements) {
      this.byId.set(e.id, e);
      const name = normalizeName(e.name);
      if (!this.byName.has(name)) this.byName.set(name, e);
      names.add(name);
      if (e.kind === "bkm" && e.encapsulatedLogic) collectExpressionNames(e.encapsulatedLogic, names);
      if (e.kind === "decision" && e.expression) collectExpressionNames(e.expression, names);
    }
    const addType = (t) => {
      names.add(t.name);
      t.components.forEach(addType);
    };
    for (const t of model.itemDefinitions) {
      this.types.set(t.name, t);
      addType(t);
    }
    this.root = root ?? this;
    if (root) this.units = root.units;
    else this.link();
  }
  /** The names that FEEL text can use. All loaded models share one set, so that `rates.Base rate` can be read everywhere. */
  get names() {
    const root = this.root;
    if (!root.sharedNames) {
      const all = /* @__PURE__ */ new Set();
      for (const unit of root.units.values()) {
        unit.ownNames.forEach((n) => all.add(n));
        unit.links.forEach((l) => l.name && all.add(l.name));
      }
      root.sharedNames = new NameSet(all);
    }
    return root.sharedNames;
  }
  // ------------------------------------------------------------ imported models
  /** Loads the imported models (also the models that those import) and notes the problems. Only for the main model. */
  link() {
    this.units.set(this.model.namespace, this);
    const source = this.options.imports;
    const supply = (imp, from) => {
      if (!source) return void 0;
      if (typeof source === "function") {
        try {
          return source(imp, from) ?? void 0;
        } catch {
          return void 0;
        }
      }
      if (Object.prototype.hasOwnProperty.call(source, imp.namespace)) return source[imp.namespace] ?? void 0;
      return Object.values(source).find((m) => m && m.namespace === imp.namespace);
    };
    const pending = [];
    const queue = [this];
    for (let unit = queue.shift(); unit; unit = queue.shift()) {
      for (const imp of unit.model.imports) {
        if (!isDmnImport(imp)) continue;
        let target = this.units.get(imp.namespace);
        if (!target) {
          const found = supply(imp, unit.model);
          if (!found)
            pending.push({
              unit,
              issue: importIssue("error", "IMPORT_MISSING", `The model "${unit.model.name}" imports the model ${describeImport(imp)}, but that model is not loaded. Add the file of that model.`, imp)
            });
          else if (found.namespace !== imp.namespace)
            pending.push({
              unit,
              issue: importIssue(
                "error",
                "IMPORT_NAMESPACE_MISMATCH",
                `The import ${describeImport(imp)} of the model "${unit.model.name}" got a model with another namespace: "${found.name}" has the namespace ${found.namespace || "(empty)"}. Correct the namespace of the import, or choose the right file.`,
                imp
              )
            });
          else {
            target = new _EngineImpl(found, {}, this);
            this.units.set(imp.namespace, target);
            queue.push(target);
          }
        }
        unit.links.push({ imp, name: normalizeName(imp.name), ...target ? { unit: target } : {} });
      }
    }
    this.paths = [[]];
    let count = 1;
    const walk = (unit, path, on) => {
      for (const l of unit.links) {
        if (!l.unit || on.has(l.unit) || count >= 500) continue;
        const next = [...path, l.name];
        l.unit.paths.push(next);
        count++;
        on.add(l.unit);
        walk(l.unit, next, on);
        on.delete(l.unit);
      }
    };
    walk(this, [], /* @__PURE__ */ new Set([this]));
    for (const unit of this.units.values()) {
      unit.paths.sort((a, b) => a.length - b.length);
      unit.importName = (unit.paths[0] ?? []).filter((p) => p !== "").join(".");
    }
    const state = /* @__PURE__ */ new Map();
    const visit = (unit, trail) => {
      state.set(unit, 1);
      for (const l of unit.links) {
        if (!l.unit) continue;
        if (state.get(l.unit) === 1) {
          const loop = [...trail.slice(trail.indexOf(l.unit)), unit, l.unit].map((x) => `"${x.model.name}"`);
          pending.push({
            unit,
            issue: importIssue(
              "warning",
              "IMPORT_CYCLE",
              l.unit === unit ? `The model "${unit.model.name}" imports itself.` : `The models import each other in a loop: ${loop.join(" \u2192 ")}. Take one of these imports away.`,
              l.imp
            )
          });
        } else if (!state.has(l.unit)) visit(l.unit, [...trail, unit]);
      }
      state.set(unit, 2);
    };
    visit(this, []);
    for (const unit of this.units.values()) {
      const byImportName = /* @__PURE__ */ new Map();
      const fromNameless = /* @__PURE__ */ new Map();
      for (const l of unit.links) {
        if (l.name !== "") {
          const other = byImportName.get(l.name);
          if (other !== void 0 && other !== l.imp.namespace)
            pending.push({ unit, issue: importIssue("error", "IMPORT_NAME_CLASH", `The model "${unit.model.name}" has two imports with the name "${l.name}" for two different models. Give one of them another name.`, l.imp) });
          byImportName.set(l.name, l.imp.namespace);
          const clash2 = unit.byName.get(l.name);
          if (clash2)
            pending.push({
              unit,
              issue: importIssue("error", "IMPORT_NAME_CLASH", `The import "${l.name}" of the model "${unit.model.name}" has the same name as the ${kindWord(clash2)} "${clash2.name}". Give one of them another name.`, l.imp)
            });
          continue;
        }
        if (!l.unit || l.unit === unit) continue;
        for (const e of l.unit.model.drgElements) {
          if (e.kind === "knowledgeSource" || !e.name.trim()) continue;
          const name = normalizeName(e.name);
          const first = fromNameless.get(name);
          if (unit.byName.has(name))
            pending.push({
              unit,
              issue: importIssue("warning", "IMPORT_NAME_CLASH", `The model "${unit.model.name}" and the model "${l.unit.model.name}", which it imports without a name, both have an element "${e.name}". The name means the element of "${unit.model.name}".`, l.imp)
            });
          else if (first && first !== l.unit)
            pending.push({
              unit,
              issue: importIssue("warning", "IMPORT_NAME_CLASH", `The models "${first.model.name}" and "${l.unit.model.name}" are both imported without a name, and both have an element "${e.name}". The name means the element of "${first.model.name}".`, l.imp)
            });
          else fromNameless.set(name, l.unit);
        }
      }
    }
    this.importIssues = pending.map(({ unit, issue }) => ({ ...issue, ...unit.tag }));
  }
  /** The fields that say which model an element belongs to. Empty for the main model. */
  get tag() {
    return this === this.root ? {} : { importName: this.importName, modelNamespace: this.model.namespace };
  }
  /** The id of an element of this model as results show it: the plain id for the main model, `namespace#id` for an imported model. */
  key(id) {
    return this === this.root ? id : `${this.model.namespace}#${id}`;
  }
  /** The name of an element of this model as the main model sees it: `rates.Base rate`. */
  qualify(name) {
    return this.importName ? `${this.importName}.${name}` : name;
  }
  /** A typeRef of this model, written so that the main model finds the type. */
  qualifyType(typeRef) {
    if (!this.importName || typeRef === "Any" || SIMPLE_TYPES[typeRef] || !this.lookupType(typeRef)) return typeRef;
    return `${this.importName}.${typeRef}`;
  }
  /** Finds the element that a requirement points to: an id of this model, or `namespace#id` for another model. */
  resolve(ref) {
    const local = this.byId.get(ref);
    if (local) return { unit: this, e: local };
    const at = ref.lastIndexOf("#");
    if (at < 0) return void 0;
    const unit = this.units.get(ref.slice(0, at));
    const e = unit?.byId.get(ref.slice(at + 1));
    return unit && e ? { unit, e } : void 0;
  }
  /** The import names under which this model sees another model ('' for an import without a name). */
  aliasesOf(target) {
    const out = [];
    for (const l of this.links) if (l.unit === target && !out.includes(l.name)) out.push(l.name);
    return out;
  }
  /** Says why a reference to another model (`namespace#id`) leads nowhere. */
  missingRef(ref, owner) {
    const at = ref.lastIndexOf("#");
    const namespace = ref.slice(0, at);
    const id = ref.slice(at + 1);
    const link = this.links.find((l) => l.imp.namespace === namespace);
    const unit = this.units.get(namespace);
    if (unit)
      return {
        code: "IMPORT_ELEMENT_MISSING",
        message: `"${owner}" needs the element with the id "${id}" of the imported model "${link?.imp.name.trim() || unit.model.name}", but that model has no element with this id.`
      };
    if (link) {
      const cause = this.root.importIssues.find((i) => i.elementId === link.imp.id && (i.code === "IMPORT_MISSING" || i.code === "IMPORT_NAMESPACE_MISMATCH") && i.modelNamespace === this.tag.modelNamespace);
      return {
        code: cause?.code ?? "IMPORT_MISSING",
        message: `"${owner}" needs an element of an imported model, so it has no result. ${cause?.message ?? `The model ${describeImport(link.imp)} is not loaded. Add the file of that model.`}`
      };
    }
    return { code: "BROKEN_LINK", message: `"${owner}" has a requirement line to "${ref}", but this model has no import for the namespace ${namespace || "(empty)"}.` };
  }
  /**
   * Finds an element by id or name, also in an imported model: by its qualified name (`rates.Base rate`),
   * as `namespace#id` or as `namespace#name`.
   */
  findQualified(ref, seen = /* @__PURE__ */ new Set()) {
    if (seen.has(this)) return void 0;
    seen.add(this);
    const local = this.find(ref);
    if (local) return { unit: this, e: local };
    const byHref = this.resolve(ref);
    if (byHref) return byHref;
    const at = ref.lastIndexOf("#");
    if (at > 0) {
      const unit = this.units.get(ref.slice(0, at));
      const e = unit?.byName.get(normalizeName(ref.slice(at + 1)));
      if (unit && e) return { unit, e };
    }
    const name = normalizeName(ref);
    for (const l of this.links) {
      if (!l.unit) continue;
      const found = l.name === "" ? l.unit.findQualified(ref, seen) : name.startsWith(l.name + ".") ? l.unit.findQualified(name.slice(l.name.length + 1).trim()) : void 0;
      if (found) return found;
    }
    return void 0;
  }
  /** Finds a type by the name in a typeRef: a type of this model, or `importName.typeName` for a type of an imported model. */
  /** Whether a type is a list or one value. Undefined when the type is open (none, `Any`) or not known. */
  shapeOfType(typeRef) {
    let ref = typeRef?.trim();
    let unit = this;
    for (let depth = 0; ref && depth < 20; depth++) {
      if (ref === "Any") return void 0;
      if (/^list</.test(ref)) return "list";
      if (SIMPLE_TYPES[ref] || /^(context|function|range)</.test(ref)) return "single";
      const found = unit.lookupType(ref);
      if (!found) return void 0;
      if (found.item.isCollection) return "list";
      if (found.item.components.length || !found.item.typeRef) return found.item.components.length ? "single" : void 0;
      ref = found.item.typeRef.trim();
      unit = found.unit;
    }
    return void 0;
  }
  lookupType(typeRef, seen) {
    if (!typeRef) return void 0;
    const mine = this.types.get(typeRef);
    if (mine) return { item: mine, unit: this };
    if (!this.links.length || seen?.has(this)) return void 0;
    for (const l of this.links) {
      if (!l.unit) continue;
      let found;
      if (l.name === "") found = l.unit.lookupType(typeRef, /* @__PURE__ */ new Set([...seen ?? [], this]));
      else if (typeRef.startsWith(l.name + ".")) found = l.unit.lookupType(typeRef.slice(l.name.length + 1).trim());
      if (found) return found;
    }
    return void 0;
  }
  findType(typeRef, importName = "") {
    let unit;
    for (const u of this.units.values()) if (!unit && u.paths.some((p) => p.filter((x) => x !== "").join(".") === importName)) unit = u;
    const found = (unit ?? this).lookupType(typeRef);
    return found ? { type: found.item, importName: found.unit.importName, modelNamespace: found.unit.model.namespace } : void 0;
  }
  compile(text, mode) {
    return compile(text, mode, this.names);
  }
  find(ref) {
    return this.byId.get(ref) ?? this.byName.get(normalizeName(ref));
  }
  decisions() {
    return this.model.drgElements.filter((e) => e.kind === "decision");
  }
  evaluate(inputs, decisions) {
    const run2 = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0, this.options.now ? this.options.nowOffset : void 0));
    const issues = [];
    run2.loadInputs(inputs ?? {}, issues);
    let targets;
    if (decisions === void 0) targets = this.decisions().map((e) => ({ unit: this, e }));
    else {
      targets = [];
      for (const ref of Array.isArray(decisions) ? decisions : [decisions]) {
        const found = this.findQualified(ref);
        if (found && found.e.kind === "decision") targets.push({ unit: found.unit, e: found.e });
        else issues.push({ severity: "error", code: "UNKNOWN_DECISION", message: `There is no decision with the name or id "${ref}" in this model.` });
      }
    }
    for (const d of targets) run2.decision(d.unit, d.e);
    const functionRules = {};
    for (const [id, h] of run2.functionRules) functionRules[id] = { calls: h.calls, matchedRules: [...h.matched].sort((a, b) => a - b), selectedRules: [...h.selected].sort((a, b) => a - b) };
    const decisionRules = {};
    const sorted = (s) => [...s].sort((a, b) => a - b);
    for (const [id, h] of run2.decisionRules) decisionRules[id] = { matchedRules: sorted(h.matched), selectedRules: sorted(h.selected) };
    const out = { ok: true, decisions: {}, values: {}, issues, invocations: run2.invocations, functionRules, decisionRules };
    for (const [id, r] of run2.results) {
      out.decisions[id] = r;
      if (r.modelNamespace === void 0 || !this.byName.has(normalizeName(r.qualifiedName ?? r.name))) out.values[r.qualifiedName ?? r.name] = r.json;
      issues.push(...r.issues);
    }
    out.ok = !issues.some((i) => i.severity === "error");
    return out;
  }
  invoke(name, args, inputs = {}) {
    const found = this.findQualified(name);
    const e = found?.e;
    if (!found || !e || e.kind !== "bkm" && e.kind !== "decisionService")
      return { value: null, json: null, issues: [{ severity: "error", code: "UNKNOWN_FUNCTION", message: `There is no BKM or decision service with the name or id "${name}" in this model.` }], invocations: [] };
    const unit = found.unit;
    const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const run2 = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0, this.options.now ? this.options.nowOffset : void 0));
    const issues = [];
    run2.loadInputs(inputs, issues);
    const fn = run2.callable(unit, e);
    const report = (code, message, path) => issues.push({ severity: code === "INPUT_FIELD" ? "warning" : "error", code, message, ...where, ...path ? { path } : {} });
    const serviceRefs = e.kind === "decisionService" ? [...e.inputData, ...e.inputDecisions] : [];
    const typeOfParam = (i) => {
      if (e.kind === "bkm") return { owner: unit, typeRef: e.encapsulatedLogic?.parameters[i]?.typeRef };
      const ref = serviceRefs[i];
      const target = ref === void 0 ? void 0 : unit.resolve(ref);
      return target && (target.e.kind === "inputData" || target.e.kind === "decision") ? { owner: target.unit, typeRef: target.e.variable.typeRef } : { owner: unit };
    };
    const list2 = Array.isArray(args) ? args : fn.parameters.map((p) => args[p]);
    const values = fn.parameters.map((p, i) => {
      const t = typeOfParam(i);
      return t.owner.coerce(list2[i], t.typeRef, p, report, run2.rt);
    });
    const value = fn.invoke(values);
    issues.push(...run2.graphIssues.get(unit.key(e.id)) ?? [], ...run2.issuesSince(0, where, unit));
    const out = { value, json: toJson(value), issues, invocations: run2.invocations };
    if (e.kind === "decisionService" && run2.lastService) out.decisions = Object.fromEntries(run2.lastService);
    return out;
  }
  readInputs(inputs) {
    const run2 = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0, this.options.now ? this.options.nowOffset : void 0));
    const issues = [];
    run2.loadInputs(inputs ?? {}, issues);
    return { values: Object.fromEntries(run2.given), unknown: run2.unknownKeys, issues: issues.filter((i) => i.elementId !== void 0) };
  }
  missingInputs(inputs, decisions) {
    const run2 = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0, this.options.now ? this.options.nowOffset : void 0));
    run2.loadInputs(inputs ?? {}, []);
    const targets = decisions === void 0 ? this.decisions().map((d) => d.id) : Array.isArray(decisions) ? decisions : [decisions];
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const t of targets) {
      for (const i of this.inputsOf(t)) {
        if (seen.has(i.id)) continue;
        seen.add(i.id);
        if (run2.missing.has(i.id)) out.push(i.name);
      }
    }
    return out;
  }
  inputsOf(decision) {
    const seen = /* @__PURE__ */ new Set();
    const found = /* @__PURE__ */ new Set();
    const imported = [];
    const visit = (from, ref) => {
      const target = from.resolve(ref);
      if (!target) return;
      const { unit, e } = target;
      const key = unit.key(e.id);
      if (seen.has(key)) return;
      seen.add(key);
      if (e.kind === "inputData") {
        if (unit === this) found.add(e.id);
        else {
          const name = unit.qualify(e.name);
          imported.push({
            ...e,
            id: key,
            name,
            variable: { ...e.variable, name, ...e.variable.typeRef ? { typeRef: unit.qualifyType(e.variable.typeRef) } : {} },
            localName: e.name,
            ...unit.tag
          });
        }
      }
      if (e.kind === "decision") {
        for (const r of e.informationRequirements) visit(unit, r.requiredInput ?? r.requiredDecision ?? "");
      }
    };
    if (decision === void 0) {
      for (const d of this.decisions()) visit(this, d.id);
      return [...this.model.drgElements.filter((e) => e.kind === "inputData"), ...imported];
    }
    const start = this.findQualified(decision);
    if (start) visit(start.unit, start.e.id);
    return [...this.model.drgElements.filter((e) => e.kind === "inputData" && found.has(e.id)), ...imported];
  }
  // ------------------------------------------------------------ types
  /** Converts a JSON input value to the declared type. Reports values that do not fit. */
  coerce(v, typeRef, label, report, rt, depth = 0) {
    if (v === null || v === void 0) return null;
    if (!typeRef || typeRef === "Any" || depth > 20) return fromJson(v);
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return this.coerceSimple(v, simple, label, report);
    const t = this.lookupType(typeRef);
    return t ? t.unit.coerceItem(v, t.item, label, report, rt, depth, false) : fromJson(v);
  }
  coerceItem(v, item, label, report, rt, depth, element) {
    if (v === null || v === void 0) return null;
    if (item.isCollection && !element) {
      if (!Array.isArray(v)) {
        report("INPUT_TYPE", `The input "${label}" must be a list, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const items = v.map((x, i) => this.coerceItem(x, item, `${label}[${i + 1}]`, report, rt, depth + 1, true));
      const tests = item.typeConstraint;
      if (tests?.text.trim()) {
        const c = this.compile(tests.text, "unaryTests");
        if (c.node) {
          rt.muted++;
          const ok = evaluateTests(c.node, items, new Scope({}), rt);
          rt.muted--;
          if (ok !== true) report("INPUT_NOT_ALLOWED", `The list ${formatValue(items)} does not meet the constraint of "${label}": ${tests.text}.`, label);
        }
      }
      return items;
    }
    let value;
    if (item.components.length) {
      if (typeof v !== "object" || Array.isArray(v)) {
        report("INPUT_TYPE", `The input "${label}" must have the fields ${list(item.components.map((c) => c.name))}, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const ctx = {};
      const src = v;
      for (const c of item.components) ctx[c.name] = this.coerceItem(src[c.name], c, `${label}.${c.name}`, report, rt, depth + 1, false);
      for (const key of Object.keys(src)) {
        if (!item.components.some((c) => c.name === key))
          report("INPUT_FIELD", `The input "${label}" has the field "${key}", but its type has no field with this name, so the value is not used. The fields are ${list(item.components.map((c) => c.name))}.`, `${label}.${key}`);
      }
      value = ctx;
    } else value = this.coerce(v, item.typeRef, label, report, rt, depth + 1);
    if (value !== null) {
      const checks = [[item.allowedValues, "Allowed values"], [element && item.isCollection ? void 0 : item.typeConstraint, "Constraint"]];
      for (const [tests, word] of checks) {
        if (!tests || !tests.text.trim()) continue;
        const c = this.compile(tests.text, "unaryTests");
        if (!c.node) continue;
        rt.muted++;
        const ok = evaluateTests(c.node, value, new Scope({}), rt);
        rt.muted--;
        if (ok !== true) report("INPUT_NOT_ALLOWED", `The value ${formatValue(value)} is not allowed for "${label}". ${word}: ${tests.text}.`, label);
      }
    }
    return value;
  }
  coerceSimple(v, type, label, report) {
    if (typeof v === "number" && !Number.isFinite(v)) {
      report("INPUT_TYPE", `The input "${label}" is a number that is too large: a number can be at most about 1.8e308.`, label);
      return null;
    }
    const value = fromJson(v);
    const actual = typeOf(value);
    if (actual === type) return value;
    if (typeof value === "string") {
      const s = value.trim();
      let parsed = null;
      switch (type) {
        case "number":
          parsed = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? parseNum(s) : null;
          break;
        case "boolean":
          parsed = s === "true" ? true : s === "false" ? false : null;
          break;
        case "date":
          parsed = parseDate(s);
          break;
        // A time without seconds ("13:45", as a browser time field gives it) is accepted for input values.
        case "time":
          parsed = parseTime(/^\d{2}:\d{2}(?![:\d])/.test(s) ? s.slice(0, 5) + ":00" + s.slice(5) : s);
          break;
        case "date and time":
          parsed = parseDateTime(s.replace(/(T\d{2}:\d{2})(?![:\d])/, "$1:00"));
          break;
        case "days and time duration":
        case "years and months duration": {
          const d = parseDuration(s);
          parsed = d && typeOf(d) === type ? d : null;
          break;
        }
      }
      if (parsed !== null) return parsed;
    }
    if (type === "date" && value instanceof FeelDateTime) return new FeelDate(value.year, value.month, value.day);
    if (type === "date and time" && value instanceof FeelDate) return new FeelDateTime(value.year, value.month, value.day);
    const hint = {
      number: " Write a number such as 1250.5, with no unit.",
      boolean: " Write true or false.",
      date: ' Write a date as "2026-01-31".',
      time: ' Write a time as "13:45:00".',
      "date and time": ' Write it as "2026-01-31T13:45:00".',
      "days and time duration": ' Write it as "P1DT2H".',
      "years and months duration": ' Write it as "P2Y6M".'
    };
    report("INPUT_TYPE", `The input "${label}" must be of type ${type}, but the value is ${formatValue(value)}.${hint[type] ?? ""}`, label);
    return null;
  }
  /**
   * The value as the type asks for it: a date becomes a date and time, a list of one item becomes the item, and an
   * item becomes a list of one. `mismatch` says why the value does not fit; the engine then makes it null.
   */
  fitValue(value, typeRef, rt) {
    if (value === null || !typeRef) return { value };
    value = dateAsDateTime(value, typeRef);
    if (Array.isArray(value) && value.length === 1 && !this.isCollectionType(typeRef) && (SIMPLE_TYPES[typeRef] || this.lookupType(typeRef))) {
      if (this.mismatch(value[0], typeRef, rt) === void 0) return { value: value[0] };
    }
    const m = this.mismatch(value, typeRef, rt);
    if (!m) return { value };
    if (this.isCollectionType(typeRef) && !Array.isArray(value) && this.mismatch([value], typeRef, rt) === void 0) return { value: [value] };
    return { mismatch: m };
  }
  /** Says why a value does not fit a type, or returns undefined when it fits. */
  /**
   * `exact` is the check of `instance of`: the question there is the shape of the value, so a structure
   * must have each field, and the allowed values of the type are not looked at.
   */
  mismatch(value, typeRef, rt, depth = 0, exact = false) {
    if (value === null || !typeRef || typeRef === "Any" || depth > 20) return void 0;
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return typeOf(value) === simple ? void 0 : `${formatValue(value)} is of type ${typeOf(value)}, not ${simple}`;
    const t = this.lookupType(typeRef);
    return t ? t.unit.itemMismatch(value, t.item, rt, depth, false, exact) : void 0;
  }
  itemMismatch(value, item, rt, depth, element, exact = false) {
    if (value === null) return void 0;
    if (item.isCollection && !element) {
      if (!Array.isArray(value)) return `${formatValue(value)} is not a list`;
      for (const x of value) {
        const m = this.itemMismatch(x, item, rt, depth + 1, true, exact);
        if (m) return m;
      }
      if (!exact && item.typeConstraint?.text.trim()) {
        const c = this.compile(item.typeConstraint.text, "unaryTests");
        if (c.node) {
          rt.muted++;
          const ok = evaluateTests(c.node, value, new Scope({}), rt);
          rt.muted--;
          if (ok !== true) return `${formatValue(value)} does not meet the constraint ${item.typeConstraint.text}`;
        }
      }
      return void 0;
    }
    if (item.components.length) {
      if (!isContext(value)) return `${formatValue(value)} does not have the fields of ${item.name}`;
      for (const c of item.components) {
        if (exact && !Object.prototype.hasOwnProperty.call(value, c.name)) return `the field "${c.name}" is missing`;
        const m = this.itemMismatch(value[c.name] ?? null, c, rt, depth + 1, false, exact);
        if (m) return `field "${c.name}": ${m}`;
      }
    } else {
      const m = this.mismatch(value, item.typeRef, rt, depth + 1, exact);
      if (m) return m;
    }
    if (exact) return void 0;
    for (const tests of [item.allowedValues, element && item.isCollection ? void 0 : item.typeConstraint]) {
      if (!tests || !tests.text.trim()) continue;
      const c = this.compile(tests.text, "unaryTests");
      if (!c.node) continue;
      rt.muted++;
      const ok = evaluateTests(c.node, value, new Scope({}), rt);
      rt.muted--;
      if (ok !== true) return `${formatValue(value)} is not one of the allowed values (${tests.text})`;
    }
    return void 0;
  }
  isCollectionType(typeRef) {
    let found = this.lookupType(typeRef);
    for (let i = 0; found && i < 20; i++) {
      if (found.item.isCollection) return true;
      found = found.item.components.length || !found.item.typeRef ? void 0 : found.unit.lookupType(found.item.typeRef);
    }
    return false;
  }
  // ------------------------------------------------------------ model check
  validate() {
    const issues = [];
    const add = (severity, code, message, e, more = {}) => issues.push({ severity, code, message, ...e ? { elementId: e.id, elementName: e.name } : {}, ...more });
    issues.push(...this.importIssues);
    const imports = {
      members: /* @__PURE__ */ new Map(),
      open: new Set(this.links.filter((l) => !l.unit && l.name !== "").map((l) => l.name)),
      blind: this.links.some((l) => !l.unit && l.name === "")
    };
    const ids = /* @__PURE__ */ new Map();
    const names = /* @__PURE__ */ new Map();
    for (const e of this.model.drgElements) {
      ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
      if (e.kind === "knowledgeSource") continue;
      if (!e.name.trim()) add("error", "NO_NAME", `A ${kindWord(e)} has no name.`, e);
      else names.set(normalizeName(e.name), [...names.get(normalizeName(e.name)) ?? [], e]);
    }
    for (const [id, n] of ids) if (n > 1) add("error", "DUPLICATE_ID", `The id "${id}" is used ${n} times. Each element needs its own id.`);
    for (const [name, els] of names) {
      if (els.length > 1) for (const e of els) add("error", "DUPLICATE_NAME", `The name "${name}" is used by ${els.length} elements. Names must be different, because expressions refer to elements by name.`, e);
    }
    const checkType = (typeRef, what, e) => {
      if (!typeRef || typeRef === "Any" || SIMPLE_TYPES[typeRef] || /^(list|context|function|range)</.test(typeRef) || this.lookupType(typeRef)) return;
      if (typeRef.includes(".")) {
        const link = this.links.find((l) => l.name !== "" && typeRef.startsWith(l.name + "."));
        if (link?.unit) add("warning", "UNKNOWN_TYPE", `The type "${typeRef}" of ${what} is not defined in the imported model "${link.name}".`, e);
        return;
      }
      if (!imports.blind) add("warning", "UNKNOWN_TYPE", `The type "${typeRef}" of ${what} is not defined in this model.`, e);
    };
    const typeNames = /* @__PURE__ */ new Set();
    const visitType = (t, top, path) => {
      const ref = { id: t.id, name: path };
      if (top) {
        if (typeNames.has(t.name)) add("error", "DUPLICATE_NAME", `The type name "${t.name}" is used more than once.`, ref);
        typeNames.add(t.name);
        if (SIMPLE_TYPES[t.name]) add("error", "DUPLICATE_NAME", `"${t.name}" is a built-in type. Give the type another name.`, ref);
      }
      checkType(t.typeRef, `type "${path}"`, ref);
      for (const tests of [t.allowedValues, t.typeConstraint]) {
        if (tests?.text.trim()) {
          const c = this.compile(tests.text, "unaryTests");
          if (c.error) issues.push({ ...c.error, message: `Allowed values of type "${path}": ${c.error.message}`, elementId: t.id, elementName: path });
        }
      }
      t.components.forEach((c) => visitType(c, false, `${path}.${c.name}`));
    };
    this.model.itemDefinitions.forEach((t) => visitType(t, true, t.name));
    for (const e of this.model.drgElements) {
      if (e.kind === "inputData") checkType(e.variable.typeRef, `input "${e.name}"`, e);
      if (e.kind !== "decision" && e.kind !== "bkm") continue;
      checkType(e.variable.typeRef, `${kindWord(e)} "${e.name}"`, e);
      const scope = new Set(imports.open);
      imports.members = /* @__PURE__ */ new Map();
      const link = (ref, kinds, what) => {
        if (ref === void 0) return;
        const found = this.resolve(ref);
        if (!found) {
          if (!ref.includes("#")) add("error", "BROKEN_LINK", `"${e.name}" has a requirement line to "${ref}", but there is no element with this id.`, e);
          else {
            const missing = this.missingRef(ref, e.name);
            if (missing.code !== "IMPORT_MISSING" && missing.code !== "IMPORT_NAMESPACE_MISMATCH") add("error", missing.code, missing.message, e);
          }
          return;
        }
        const target = found.e;
        if (!kinds.includes(target.kind)) add("error", "BROKEN_LINK", `"${e.name}" has ${what} to "${target.name}", but that is a ${kindWord(target)}.`, e);
        else if (found.unit === this) scope.add(normalizeName(target.name));
        else {
          const aliases = this.aliasesOf(found.unit);
          if (!aliases.length)
            add("error", "BROKEN_LINK", `"${e.name}" has ${what} to "${target.name}" of the model "${found.unit.model.name}", but this model does not import that model (namespace ${found.unit.model.namespace}).`, e);
          for (const alias of aliases) {
            if (alias === "") scope.add(normalizeName(target.name));
            else {
              scope.add(alias);
              if (!imports.members.has(alias)) imports.members.set(alias, /* @__PURE__ */ new Set());
              imports.members.get(alias).add(normalizeName(target.name));
            }
          }
        }
      };
      if (e.kind === "decision") {
        for (const r of e.informationRequirements) {
          link(r.requiredInput, ["inputData"], "an input line");
          link(r.requiredDecision, ["decision"], "a decision line");
          if (r.requiredInput === void 0 && r.requiredDecision === void 0) add("error", "BROKEN_LINK", `"${e.name}" has a requirement line without a target.`, e);
        }
      } else scope.add(normalizeName(e.name));
      for (const k of e.knowledgeRequirements) link(k.requiredKnowledge, ["bkm", "decisionService"], "a knowledge line");
      const expr = e.kind === "decision" ? e.expression : e.encapsulatedLogic;
      if (!expr || expr.kind === "function" && !expr.body) {
        add("warning", "NO_LOGIC", `The ${kindWord(e)} "${e.name}" has no logic yet.`, e);
        continue;
      }
      this.checkExpression(expr, scope, e, issues, imports);
      if (e.kind === "decision" && expr.kind === "decisionTable") {
        const type = e.variable.typeRef;
        const shape = this.shapeOfType(type);
        const manyRules = expr.hitPolicy === "RULE ORDER" || expr.hitPolicy === "OUTPUT ORDER" || expr.hitPolicy === "COLLECT" && !expr.aggregation;
        if (manyRules && shape === "single")
          add("warning", "RESULT_TYPE", `The table of "${e.name}" gives a list (hit policy ${expr.hitPolicy}${expr.hitPolicy === "COLLECT" ? " with no aggregation" : ""}), but the type "${type}" of "${e.name}" is one value. When more than one rule matches, the result does not fit the type, and a decision that reads "${e.name}" then gets no value.${expr.hitPolicy === "COLLECT" ? " Set an aggregation (SUM, MIN, MAX or COUNT), or" : " Change the hit policy, or"} give "${e.name}" a type that is a list.`, e);
      }
    }
    const state = /* @__PURE__ */ new Map();
    const visit = (from, ref, path) => {
      const found = from.resolve(ref);
      if (!found || found.e.kind !== "decision") return;
      const { unit, e } = found;
      const id = unit.key(e.id);
      const name = unit.qualify(e.name);
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const loop = [...path.slice(path.indexOf(name)), name];
        add("error", "CYCLE", `There is a loop in the requirements: ${loop.join(" \u2192 ")}. A decision cannot need itself.`, { id, name: e.name }, unit.tag);
        return;
      }
      state.set(id, 1);
      for (const r of e.informationRequirements) if (r.requiredDecision) visit(unit, r.requiredDecision, [...path, name]);
      state.set(id, 2);
    };
    for (const d of this.decisions()) visit(this, d.id, []);
    return issues;
  }
  checkExpression(expr, scope, e, issues, imports) {
    const where = { elementId: e.id, elementName: e.name };
    const check = (text, mode, cell, names, emptyOk = true) => {
      if (!text.trim()) {
        if (!emptyOk) issues.push({ severity: "warning", code: "EMPTY_EXPRESSION", message: `"${e.name}" has an empty expression.`, ...where, ...cell ? { cell } : {} });
        return;
      }
      if (imports.blind || [...imports.open].some((n) => text.includes(n))) return;
      const c = this.compile(text, mode);
      if (c.error) {
        issues.push({ ...c.error, ...where, ...cell ? { cell } : {}, message: `${cellLabel(cell)}${c.error.message}` });
        return;
      }
      const memberKnown = (base, member2) => {
        if (this.byName.has(base) || !this.links.some((l) => l.name === base && l.name !== "")) return true;
        return imports.open.has(base) || !!imports.members.get(base)?.has(member2);
      };
      if (open) return;
      for (const u of findUnknownNames(c.node, (n) => names.has(n) || isBuiltinName(n), memberKnown)) {
        const target = this.byName.get(u.name);
        let hint = target ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : "";
        const link = target ? void 0 : this.links.find((l) => l.name !== "" && (u.name === l.name || u.name.startsWith(l.name + ".")));
        if (link && u.name === link.name) hint = ` "${link.name}" is an imported model. Draw a requirement line from the element of "${link.name}" that is needed to "${e.name}".`;
        else if (link?.unit)
          hint = link.unit.byName.has(u.name.slice(link.name.length + 1)) ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : ` The imported model "${link.name}" has no element with this name.`;
        issues.push({
          severity: "error",
          code: "UNKNOWN_NAME",
          message: `${cellLabel(cell)}The name "${u.name}" is not known here.${hint}`,
          ...where,
          ...cell ? { cell } : {},
          span: u.span,
          source: text
        });
      }
    };
    let open = 0;
    const visit = (x, names) => {
      switch (x.kind) {
        case "literal":
          check(x.text, "expression", void 0, names, false);
          break;
        case "decisionTable": {
          if (!x.outputs.length) issues.push({ severity: "error", code: "TABLE_SHAPE", message: `The decision table of "${e.name}" has no output column.`, ...where });
          if (x.outputs.length > 1 && x.outputs.some((o) => !o.name?.trim()))
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `The decision table of "${e.name}" has more than one output, so each output column needs a name.`, ...where });
          if (x.hitPolicy === "COLLECT" && x.aggregation && x.outputs.length > 1)
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `Hit policy COLLECT with ${x.aggregation} works only with one output column.`, ...where });
          if ((x.hitPolicy === "PRIORITY" || x.hitPolicy === "OUTPUT ORDER") && !x.outputs.some((o) => o.outputValues?.text.trim()))
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `Hit policy ${x.hitPolicy} needs a list of output values on an output column. The order of the list is the priority.`, ...where });
          x.inputs.forEach((i, column) => {
            check(i.expression.text, "expression", { column, part: "inputExpression" }, names, false);
            if (i.inputValues) check(i.inputValues.text, "unaryTests", { column, part: "inputExpression" }, names);
          });
          x.outputs.forEach((o, column) => {
            if (o.outputValues) check(o.outputValues.text, "unaryTests", { column, part: "defaultOutput" }, names);
            if (o.defaultOutputEntry) check(o.defaultOutputEntry.text, "expression", { column, part: "defaultOutput" }, names);
          });
          x.rules.forEach((r, rule) => {
            if (r.inputEntries.length !== x.inputs.length || r.outputEntries.length !== x.outputs.length)
              issues.push({
                severity: "error",
                code: "TABLE_SHAPE",
                message: `Rule ${rule + 1} has ${r.inputEntries.length} input cells and ${r.outputEntries.length} output cells, but the table has ${x.inputs.length} input columns and ${x.outputs.length} output columns.`,
                ...where,
                cell: { rule, part: "input" }
              });
            r.inputEntries.forEach((c, column) => check(c.text, "unaryTests", { rule, column, part: "input" }, names));
            r.outputEntries.forEach((c, column) => check(c.text, "expression", { rule, column, part: "output" }, names));
          });
          break;
        }
        case "function": {
          if (x.functionKind && x.functionKind !== "FEEL")
            issues.push({ severity: "warning", code: "UNSUPPORTED", message: `"${e.name}" is a ${x.functionKind} function. Only FEEL functions can be evaluated.`, ...where });
          const inner = new Set(names);
          x.parameters.forEach((p) => inner.add(normalizeName(p.name)));
          if (x.body) visit(x.body, inner);
          break;
        }
        case "context": {
          const inner = new Set(names);
          for (const entry of x.entries) {
            if (entry.expression) visit(entry.expression, inner);
            if (entry.variable) inner.add(normalizeName(entry.variable.name));
          }
          break;
        }
        case "invocation":
          if (x.callee) visit(x.callee, names);
          x.bindings.forEach((b) => b.expression && visit(b.expression, names));
          break;
        case "list":
          x.items.forEach((i) => visit(i, names));
          break;
        case "relation":
          x.rows.forEach((r) => r.cells.forEach((c) => visit(c, names)));
          break;
        case "conditional":
          for (const p of [x.if, x.then, x.else]) if (p.expression) visit(p.expression, names);
          break;
        case "filter": {
          if (x.in.expression) visit(x.in.expression, names);
          const inner = new Set(names);
          inner.add("item");
          open++;
          if (x.match.expression) visit(x.match.expression, inner);
          open--;
          break;
        }
        case "for":
        case "some":
        case "every": {
          if (x.in.expression) visit(x.in.expression, names);
          const inner = new Set(names);
          inner.add(normalizeName(x.variable || "item"));
          if (x.body.expression) visit(x.body.expression, inner);
          break;
        }
        case "unsupported":
          if (!BOXED_KINDS.includes(x.elementName))
            issues.push({ severity: "warning", code: "UNSUPPORTED", message: `"${e.name}" uses a boxed "${x.elementName}" expression. It is kept in the file, but it cannot be evaluated yet.`, ...where });
          break;
      }
    };
    visit(expr, scope);
  }
};
var isBuiltinName = (n) => Object.prototype.hasOwnProperty.call(BUILTINS, n);
var BOXED_KINDS = ["conditional", "filter", "for", "some", "every"];
var boxedCache = /* @__PURE__ */ new WeakMap();
function boxedPart2(xml, name) {
  const holder = xml.children.find((c) => isElement(c) && c.name === name);
  const inner = holder?.children.find(isElement);
  if (!inner) return void 0;
  if (!boxedCache.has(inner)) {
    const doc = el("definitions", { xmlns: DMN16.model, id: "x", name: "x", namespace: "x" }, [el("decision", { id: "d", name: "d" }, [el("variable", { name: "d" }), inner])]);
    const d = parseDmn(writeXml(doc)).model?.drgElements[0];
    boxedCache.set(inner, d && d.kind === "decision" ? d.expression ?? null : null);
  }
  return boxedCache.get(inner) ?? void 0;
}
function kindWord(e) {
  return { inputData: "input data element", decision: "decision", bkm: "BKM", decisionService: "decision service", knowledgeSource: "knowledge source" }[e.kind];
}
function cellLabel(cell) {
  if (!cell) return "";
  const col = cell.column !== void 0 ? `column ${cell.column + 1}` : "";
  switch (cell.part) {
    case "input":
      return `Rule ${(cell.rule ?? 0) + 1}, input ${col}: `;
    case "output":
      return `Rule ${(cell.rule ?? 0) + 1}, output ${col}: `;
    case "inputExpression":
      return `Input ${col}: `;
    default:
      return `Output ${col}: `;
  }
}
function collectContextKeys(text, into) {
  if (!text.includes(":")) return;
  for (const m of text.matchAll(/"((?:[^"\\\n]|\\.)+)"\s*:/g)) into.add(m[1].replace(/\\(.)/g, "$1"));
  for (const m of text.matchAll(/[{,]\s*([\p{L}_][\p{L}\p{N}_]*(?:[ \t]+[\p{L}\p{N}_]+)+)\s*:/gu)) into.add(m[1]);
}
function collectExpressionNames(x, into) {
  switch (x.kind) {
    case "literal":
      collectContextKeys(x.text, into);
      break;
    case "function":
      x.parameters.forEach((p) => into.add(p.name));
      if (x.body) collectExpressionNames(x.body, into);
      break;
    case "context":
      for (const e of x.entries) {
        if (e.variable) into.add(e.variable.name);
        if (e.expression) collectExpressionNames(e.expression, into);
      }
      break;
    case "invocation":
      if (x.callee) collectExpressionNames(x.callee, into);
      for (const b of x.bindings) {
        into.add(b.parameter.name);
        if (b.expression) collectExpressionNames(b.expression, into);
      }
      break;
    case "list":
      x.items.forEach((i) => collectExpressionNames(i, into));
      break;
    case "relation":
      x.columns.forEach((c) => into.add(c.name));
      x.rows.forEach((r) => r.cells.forEach((c) => collectExpressionNames(c, into)));
      break;
    case "decisionTable":
      x.outputs.forEach((o) => {
        if (o.name) into.add(o.name);
        if (o.defaultOutputEntry) collectContextKeys(o.defaultOutputEntry.text, into);
      });
      x.inputs.forEach((i) => collectContextKeys(i.expression.text, into));
      x.rules.forEach((r) => [...r.inputEntries, ...r.outputEntries].forEach((c) => collectContextKeys(c.text, into)));
      break;
    case "conditional":
    case "filter":
    case "for":
    case "some":
    case "every":
      if (x.kind !== "conditional" && x.kind !== "filter" && x.variable) into.add(x.variable);
      for (const p of boxedParts(x)) if (p.part.expression) collectExpressionNames(p.part.expression, into);
      break;
    case "unsupported": {
      const walk = (n) => {
        if (n.attributes.iteratorVariable) into.add(n.attributes.iteratorVariable);
        if (n.attributes.name) into.add(n.attributes.name);
        n.children.forEach((c) => isElement(c) ? walk(c) : "text" in c && collectContextKeys(c.text, into));
      };
      walk(x.xml);
      break;
    }
  }
}
var Run = class _Run {
  constructor(engine2, rt, parent) {
    this.rt = rt;
    this.inputs = /* @__PURE__ */ new Map();
    /** The inputs that got no value: the id for an input of the main model, the key for an imported one. */
    this.missing = /* @__PURE__ */ new Set();
    /** The value of each input that got one, as given, by its name in `inputsOf` (see `readInputs`). */
    this.given = /* @__PURE__ */ new Map();
    /** The keys of the input values that no input reads. */
    this.unknownKeys = [];
    this.overrides = /* @__PURE__ */ new Map();
    this.results = /* @__PURE__ */ new Map();
    this.visiting = [];
    this.visitingNames = [];
    this.invocations = [];
    /** The calls and the rules of the table of each function, over all calls of the run. A run inside a decision service shares it. */
    this.functionRules = /* @__PURE__ */ new Map();
    /** The rules of the table of each decision that matched and that gave the result, over every evaluation of the run. A run inside a decision service shares it. */
    this.decisionRules = /* @__PURE__ */ new Map();
    /** Problems of the graph itself (a broken link, a loop, a decision without logic), with the element they belong to. */
    this.structural = [];
    this.functions = /* @__PURE__ */ new Map();
    /** Graph problems of each BKM (a broken knowledge line of its own or of a BKM it needs), by its key. */
    this.graphIssues = /* @__PURE__ */ new Map();
    this.depth = 0;
    if (parent) this.current = parent.current;
    else {
      const current = this.current = { engine: engine2 };
      rt.resolveType = (name) => current.engine.lookupType(name) ? (v) => current.engine.mismatch(v, name, rt, 0, true) === void 0 : void 0;
    }
  }
  get engine() {
    return this.current.engine;
  }
  /** Runs `fn` as logic of the model of `unit`. */
  within(unit, fn) {
    const before2 = this.current.engine;
    this.current.engine = unit;
    try {
      return fn();
    } finally {
      this.current.engine = before2;
    }
  }
  loadInputs(values, issues) {
    const root = this.engine.root;
    const used = /* @__PURE__ */ new Set();
    for (const unit of root.units.values()) {
      for (const e of unit.model.drgElements) {
        if (e.kind !== "inputData") continue;
        let raw;
        let found = false;
        let conflict = false;
        const take = (v, topKey) => {
          used.add(topKey);
          if (!found) {
            raw = v;
            found = true;
          } else if (!conflict) {
            try {
              conflict = JSON.stringify(v) !== JSON.stringify(raw);
            } catch {
              conflict = false;
            }
          }
        };
        if (unit === root) {
          used.add(e.name);
          used.add(e.id);
          raw = Object.prototype.hasOwnProperty.call(values, e.name) ? values[e.name] : values[e.id];
          found = own(values, e.name) || own(values, e.id);
        } else {
          const namespace = unit.model.namespace;
          for (const key of [`${namespace}#${e.id}`, `${namespace}#${e.name}`]) if (own(values, key)) take(values[key], key);
          for (const path of unit.paths) {
            const parts2 = path.filter((p) => p !== "");
            if (!parts2.length) {
              if (!root.byName.has(normalizeName(e.name)) && own(values, e.name)) take(values[e.name], e.name);
              continue;
            }
            const flat = [...parts2, e.name].join(".");
            if (own(values, flat)) take(values[flat], flat);
            let node = values;
            for (const p of parts2) node = own(node, p) ? node[p] : void 0;
            if (own(node, e.name)) take(node[e.name], parts2[0]);
          }
        }
        if (!found) this.missing.add(unit === root ? e.id : unit.key(e.id));
        const label = unit.qualify(e.name);
        if (found && !this.given.has(label)) this.given.set(label, raw);
        const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
        if (conflict)
          issues.push({ severity: "warning", code: "INPUT_CONFLICT", message: `The input "${label}" got different values under different names. It is one input, so the first value is used.`, ...where });
        const value = unit.coerce(raw, e.variable.typeRef, label, (code, message, path) => issues.push({ severity: code === "INPUT_FIELD" ? "warning" : "error", code, message, ...where, ...path ? { path } : {} }), this.rt);
        this.inputs.set(unit.key(e.id), value);
      }
    }
    for (const l of root.links) if (l.name !== "") used.add(l.name);
    for (const key of Object.keys(values)) {
      if (!used.has(key) && !root.findQualified(key)) {
        this.unknownKeys.push(key);
        issues.push({ severity: "warning", code: "UNKNOWN_INPUT", message: `The input value "${key}" is not used: the model has no input data element with this name.` });
      }
    }
  }
  /** Runs `fn` and marks the warnings it adds with the place they come from. */
  at(where, source, fn) {
    const start = this.rt.warnings.length;
    try {
      return fn();
    } finally {
      for (let i = start; i < this.rt.warnings.length; i++) {
        const w = this.rt.warnings[i];
        if (!w.where) {
          w.where = where;
          if (source !== void 0) w.source = source;
        }
      }
    }
  }
  issuesSince(start, self, unit) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const w of this.rt.warnings.slice(start)) {
      const where = w.where ?? self;
      let message = w.message;
      if (w.code === "UNKNOWN_NAME") {
        const m = /^The name "(.*)" is not known here\.$/.exec(message);
        const home = where.modelNamespace === void 0 ? unit.root : unit.units.get(where.modelNamespace) ?? unit;
        if (m && home.byName.has(m[1])) message += ` Draw a requirement line from "${m[1]}" to "${where.elementName}".`;
      }
      if (where.cell) message = cellLabel(where.cell) + message;
      const issue = warningToIssue({ ...w, message }, where);
      const key = JSON.stringify([issue.code, issue.message, issue.elementId, issue.cell, issue.span]);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(issue);
      }
    }
    return out;
  }
  feel(text, mode, where) {
    const c = this.engine.compile(text, mode);
    if (c.error) this.at(where, text, () => this.rt.warn(c.error.code, c.error.message, c.error.span));
    return c;
  }
  expr(text, scope, where) {
    if (!text.trim()) return null;
    const c = this.feel(text, "expression", where);
    return c.node ? this.at(where, text, () => safely(() => evaluate(c.node, scope, this.rt), this.rt)) : null;
  }
  // ------------------------------------------------------------ DRG
  /** Puts the value of a required element into `vars` under the name that the logic of `from` uses for it. */
  bind(vars, from, target, value) {
    const name = normalizeName(target.e.name);
    if (target.unit === from) {
      vars[name] = value;
      return;
    }
    for (const alias of from.aliasesOf(target.unit)) {
      if (alias === "") {
        if (!from.byName.has(name)) vars[name] = value;
        continue;
      }
      const holder = vars[alias];
      const ctx = isContext(holder) ? holder : vars[alias] = {};
      ctx[name] = value;
    }
  }
  decision(unit, d) {
    const id = unit.key(d.id);
    if (this.overrides.has(id)) return this.overrides.get(id);
    const done = this.results.get(id);
    if (done) return done.value;
    const where = { elementId: id, elementName: d.name, ...unit.tag };
    const result = { id, name: d.name, ...unit === unit.root ? {} : { qualifiedName: unit.qualify(d.name), ...unit.tag }, value: null, json: null, issues: [] };
    if (this.visiting.includes(id)) return null;
    this.visiting.push(id);
    this.visitingNames.push(unit.qualify(d.name));
    const structural = [];
    const vars = {};
    const before2 = this.current.engine;
    this.current.engine = unit;
    try {
      for (const r of d.informationRequirements) {
        const ref = r.requiredInput ?? r.requiredDecision;
        if (ref === void 0) continue;
        const target = unit.resolve(ref);
        if (!target || target.e.kind !== "inputData" && target.e.kind !== "decision") {
          const problem = !target && ref.includes("#") ? unit.missingRef(ref, d.name) : { code: "BROKEN_LINK", message: `"${d.name}" has a requirement line to "${ref}", but there is no input or decision with this id.` };
          if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: "error", ...problem, ...where });
          continue;
        }
        const key = target.unit.key(target.e.id);
        if (target.e.kind === "decision" && this.visiting.includes(key)) {
          const loop = [...this.visitingNames.slice(this.visiting.indexOf(key)), target.unit.qualify(target.e.name)];
          structural.push({ severity: "error", code: "CYCLE", message: `There is a loop in the requirements: ${loop.join(" \u2192 ")}. A decision cannot need itself.`, ...where });
          this.bind(vars, unit, target, null);
          continue;
        }
        this.bind(vars, unit, target, target.e.kind === "inputData" ? this.overrides.has(key) ? this.overrides.get(key) : this.inputs.get(key) ?? null : this.decision(target.unit, target.e));
      }
      this.knowledge(unit, d, vars, structural);
      const start = this.rt.warnings.length;
      let value = null;
      if (!d.expression) structural.push({ severity: "error", code: "NO_LOGIC", message: `The decision "${d.name}" has no logic yet, so it has no result.`, ...where });
      else if (structural.some((s) => s.code === "IMPORT_MISSING" || s.code === "IMPORT_NAMESPACE_MISMATCH")) {
      } else {
        const trace = {};
        const outer = this.caller;
        this.caller = id;
        try {
          value = this.at(where, void 0, () => this.expression(d.expression, new Scope(vars), where, trace));
        } finally {
          this.caller = outer;
        }
        if (trace.table) {
          result.table = trace.table;
          let hits = this.decisionRules.get(id);
          if (!hits) this.decisionRules.set(id, hits = { matched: /* @__PURE__ */ new Set(), selected: /* @__PURE__ */ new Set() });
          for (const r of trace.table.matchedRules) hits.matched.add(r);
          for (const r of trace.table.selectedRules) hits.selected.add(r);
        }
        if (trace.entries) result.entries = trace.entries;
        value = this.fitType(value, d.variable.typeRef ?? expressionType(d.expression), `The result of "${d.name}"`, where);
      }
      result.value = value;
      result.json = toJson(value);
      result.issues = [...structural, ...this.issuesSince(start, where, unit)];
      this.structural.push(...structural);
    } finally {
      this.visiting.pop();
      this.visitingNames.pop();
      this.current.engine = before2;
    }
    this.results.set(id, result);
    return result.value;
  }
  fitType(value, typeRef, what, where) {
    const fit2 = this.engine.fitValue(value, typeRef, this.rt);
    if ("value" in fit2) return fit2.value;
    return this.at(where, void 0, () => this.rt.warn("TYPE_MISMATCH", `${what} does not fit its type ${typeRef}: ${fit2.mismatch}. So the result is null.`, void 0));
  }
  /** Puts the functions that an element may call (BKMs, decision services) into `vars`. */
  knowledge(unit, e, vars, structural) {
    for (const k of e.knowledgeRequirements) {
      const target = unit.resolve(k.requiredKnowledge);
      if (!target || target.e.kind !== "bkm" && target.e.kind !== "decisionService") {
        const problem = !target && k.requiredKnowledge.includes("#") ? unit.missingRef(k.requiredKnowledge, e.name) : { code: "BROKEN_LINK", message: `"${e.name}" has a knowledge line to "${k.requiredKnowledge}", but there is no BKM or decision service with this id.` };
        if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: "error", ...problem, elementId: unit.key(e.id), elementName: e.name, ...unit.tag });
        continue;
      }
      this.bind(vars, unit, target, this.callable(target.unit, target.e));
      for (const s of this.graphIssues.get(target.unit.key(target.e.id)) ?? []) {
        if (!structural.some((x) => x.code === s.code && x.message === s.message)) structural.push(s);
      }
    }
  }
  /** Wraps a BKM or decision service function so that each call is written to the trace. */
  recorded(unit, e, params, invoke) {
    return new FeelFunction(e.name, params, (args) => {
      this.lastTable = void 0;
      const value = invoke(args);
      const table = this.lastTable;
      this.lastTable = void 0;
      const key = unit.key(e.id);
      let hits = this.functionRules.get(key);
      if (!hits) this.functionRules.set(key, hits = { calls: 0, matched: /* @__PURE__ */ new Set(), selected: /* @__PURE__ */ new Set() });
      hits.calls++;
      if (table) {
        for (const r of table.matchedRules) hits.matched.add(r);
        for (const r of table.selectedRules) hits.selected.add(r);
      }
      if (this.invocations.length < 500) {
        const named = {};
        params.forEach((p, i) => named[p] = toJson(args[i] ?? null));
        this.invocations.push({ elementId: unit.key(e.id), elementName: e.name, ...unit.tag, ...this.caller ? { callerId: this.caller } : {}, arguments: named, value, json: toJson(value), ...table ? { table } : {} });
      }
      return value;
    });
  }
  callable(unit, e) {
    const id = unit.key(e.id);
    const cached = this.functions.get(id);
    if (cached !== void 0) return cached;
    const where = { elementId: id, elementName: e.name, ...unit.tag };
    let fn;
    if (e.kind === "bkm") {
      const logic = e.encapsulatedLogic;
      if (!logic || !logic.body) {
        fn = this.recorded(unit, e, [], () => this.at(where, void 0, () => this.rt.warn("NO_LOGIC", `The BKM "${e.name}" has no logic yet, so a call gives null.`, void 0)));
      } else {
        const vars = {};
        const structural = [];
        const holder = {};
        const self = this.recorded(unit, e, logic.parameters.map((p) => normalizeName(p.name)), (args) => holder.fn.invoke(args));
        this.functions.set(id, self);
        vars[normalizeName(e.name)] = self;
        this.knowledge(unit, e, vars, structural);
        this.graphIssues.set(id, structural);
        holder.fn = this.within(unit, () => this.functionValue(e.name, logic, new Scope(vars), where));
        return self;
      }
    } else {
      const ids = [...e.inputData, ...e.inputDecisions];
      const targets = ids.map((ref) => unit.resolve(ref));
      const params = ids.map((ref, i) => normalizeName(targets[i]?.e.name ?? ref));
      fn = this.recorded(
        unit,
        e,
        params,
        (args) => this.within(unit, () => {
          const inner = new _Run(unit, this.rt, this);
          inner.inputs = this.inputs;
          inner.invocations = this.invocations;
          inner.functionRules = this.functionRules;
          inner.decisionRules = this.decisionRules;
          inner.caller = this.caller;
          const byName = args.names !== void 0;
          if (args.length > ids.length || args.length < ids.length && !byName)
            return this.at(
              where,
              void 0,
              () => this.rt.warn("BAD_ARGUMENT", `"${e.name}" takes ${ids.length} value${ids.length === 1 ? "" : "s"} (${params.join(", ") || "none"}), but the call gives ${args.length}. So the call gives null.`, void 0)
            );
          for (let i = 0; i < ids.length; i++) {
            let value = args[i] ?? null;
            const target = targets[i];
            const owner = target?.unit ?? unit;
            const typeRef = target && (target.e.kind === "inputData" || target.e.kind === "decision") ? target.e.variable.typeRef : void 0;
            if (value !== null && typeRef) {
              if (Array.isArray(value) && value.length === 1 && !owner.isCollectionType(typeRef) && owner.mismatch(value[0], typeRef, this.rt) === void 0) value = value[0];
              else if (!Array.isArray(value) && owner.isCollectionType(typeRef) && owner.mismatch([value], typeRef, this.rt) === void 0) value = [value];
              const m = owner.mismatch(value, typeRef, this.rt);
              if (m)
                return this.at(
                  where,
                  void 0,
                  () => this.rt.warn("BAD_ARGUMENT", `"${e.name}" was called with a value that does not fit "${params[i]}" of type ${typeRef}: ${m}. So the call gives null.`, void 0)
                );
            }
            inner.overrides.set(target ? target.unit.key(target.e.id) : ids[i], value);
          }
          const out = {};
          const outputs = e.outputDecisions.map((ref) => ({ ref, target: unit.resolve(ref) }));
          const count = /* @__PURE__ */ new Map();
          for (const { target } of outputs) if (target?.e.kind === "decision") count.set(target.e.name, (count.get(target.e.name) ?? 0) + 1);
          for (const { ref, target } of outputs) {
            if (!target || target.e.kind !== "decision") {
              this.at(where, void 0, () => this.rt.warn("BROKEN_LINK", `The decision service "${e.name}" has an output decision "${ref}" that does not exist.`, void 0));
              continue;
            }
            const alias = target.unit === unit ? "" : unit.aliasesOf(target.unit).find((a) => a !== "") ?? "";
            const key = (count.get(target.e.name) ?? 0) > 1 && alias ? `${alias}.${target.e.name}` : target.e.name;
            out[key] = inner.decision(target.unit, target.e);
          }
          for (const s of inner.structural)
            this.at(
              { elementId: s.elementId, elementName: s.elementName, ...s.modelNamespace !== void 0 ? { importName: s.importName, modelNamespace: s.modelNamespace } : {} },
              void 0,
              () => this.rt.warn(s.code, s.message, void 0)
            );
          this.lastService = inner.results;
          const keys = Object.keys(out);
          return this.fitType(keys.length === 1 ? out[keys[0]] : out, e.variable?.typeRef, `The result of the decision service "${e.name}"`, where);
        })
      );
    }
    this.functions.set(id, fn);
    return fn;
  }
  functionValue(name, def, scope, where) {
    const params = def.parameters.map((p) => normalizeName(p.name));
    const home = this.engine;
    const call2 = (args) => {
      if (def.functionKind && def.functionKind !== "FEEL")
        return this.at(where, void 0, () => this.rt.warn("UNSUPPORTED", `"${name}" is a ${def.functionKind} function. Only FEEL functions can be evaluated.`, void 0));
      if (!def.body) return null;
      if (this.depth > 150) return this.at(where, void 0, () => this.rt.warn("RECURSION", `"${name}" calls itself too many times (more than 150 levels).`, void 0));
      const vars = {};
      for (let i = 0; i < params.length; i++) {
        let value = args[i] ?? null;
        const typeRef = def.parameters[i].typeRef;
        if (value !== null && typeRef) {
          if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && this.engine.mismatch(value[0], typeRef, this.rt) === void 0) value = value[0];
          else if (!Array.isArray(value) && this.engine.isCollectionType(typeRef) && this.engine.mismatch([value], typeRef, this.rt) === void 0) value = [value];
          value = dateAsDateTime(value, typeRef);
          const m = this.engine.mismatch(value, typeRef, this.rt);
          if (m)
            return this.at(
              where,
              void 0,
              () => this.rt.warn("BAD_ARGUMENT", `"${name}" was called with a value that does not fit the parameter "${def.parameters[i].name}" of type ${typeRef}: ${m}. So the call gives null.`, void 0)
            );
        }
        vars[params[i]] = value;
      }
      this.depth++;
      try {
        const trace = {};
        const result = this.at(where, void 0, () => this.expression(def.body, new Scope(vars, scope), where, trace));
        this.lastTable = trace.table;
        return this.fitType(this.fitType(result, def.body.typeRef, `The result of "${name}"`, where), def.typeRef, `The result of "${name}"`, where);
      } finally {
        this.depth--;
      }
    };
    return new FeelFunction(name, params, (args) => this.engine === home ? call2(args) : this.within(home, () => call2(args)));
  }
  // ------------------------------------------------------------ boxed expressions
  /** Evaluates an expression and checks the result against the type that the expression declares for itself. */
  expression(x, scope, where, trace) {
    const value = this.expressionValue(x, scope, where, trace);
    return x.typeRef && x.kind !== "function" ? this.fitType(value, x.typeRef, `The value of an expression in "${where.elementName}"`, where) : value;
  }
  expressionValue(x, scope, where, trace) {
    switch (x.kind) {
      case "literal":
        if (!x.text.trim()) return this.at(where, void 0, () => this.rt.warn("EMPTY_EXPRESSION", `"${where.elementName}" has an empty expression, so the result is null.`, void 0));
        return this.expr(x.text, scope, where);
      case "decisionTable":
        return this.table(x, scope, where, trace);
      case "function":
        return this.functionValue(where.elementName ?? "function", x, scope, where);
      case "context": {
        const ctx = {};
        const inner = new Scope(ctx, scope);
        const entries = trace.entries = [];
        for (const entry of x.entries) {
          const v = entry.expression ? this.expression(entry.expression, inner, where, {}) : null;
          if (!entry.variable) {
            entries.push({ name: "", value: v, json: toJson(v) });
            return v;
          }
          const fitted = this.fitType(v, entry.variable.typeRef, `The context entry "${entry.variable.name}"`, where);
          ctx[normalizeName(entry.variable.name)] = fitted;
          entries.push({ name: entry.variable.name, value: fitted, json: toJson(fitted) });
        }
        return ctx;
      }
      case "invocation": {
        const fn = x.callee ? this.expression(x.callee, scope, where, {}) : null;
        if (!(fn instanceof FeelFunction)) {
          const name = x.callee?.kind === "literal" ? x.callee.text : "the function";
          return this.at(where, void 0, () => this.rt.warn("NOT_A_FUNCTION", `The invocation in "${where.elementName}" calls "${name}", but that is not a function that is known here.`, void 0));
        }
        const signatures = fn.signatures ?? [fn.parameters];
        const names = x.bindings.map((b) => normalizeName(b.parameter.name));
        const parameters = signatures.find((s) => names.every((n) => s.includes(n))) ?? fn.parameters;
        const args = parameters.map(() => null);
        let last = -1;
        for (const b of x.bindings) {
          const at = parameters.indexOf(normalizeName(b.parameter.name));
          const v = b.expression ? this.expression(b.expression, scope, where, {}) : null;
          if (at < 0)
            this.at(where, void 0, () => this.rt.warn("BAD_ARGUMENT", `"${fn.name}" has no parameter "${b.parameter.name}". Its parameters are: ${signatures.map((s) => s.join(", ") || "(none)").join(" or ")}.`, void 0));
          else {
            args[at] = v;
            last = Math.max(last, at);
          }
        }
        if (fn.signatures) args.length = last + 1;
        return fn.invoke(args);
      }
      case "list":
        return x.items.map((i) => this.expression(i, scope, where, {}));
      case "relation":
        return x.rows.map((r) => {
          const row = {};
          x.columns.forEach((c, i) => {
            const v = r.cells[i] ? this.expression(r.cells[i], scope, where, {}) : null;
            row[normalizeName(c.name)] = this.fitType(v, c.typeRef, `The value in the relation column "${c.name}"`, where);
          });
          return row;
        });
      case "conditional":
      case "filter":
      case "for":
      case "some":
      case "every": {
        const parts2 = boxedParts(x);
        const variable = x.kind === "conditional" || x.kind === "filter" ? "" : x.variable;
        return this.boxed(x.kind, variable, (name) => parts2.find((p) => p.name === (name === "return" || name === "satisfies" ? "body" : name))?.part.expression, scope, where, trace);
      }
      case "unsupported":
        return this.boxed(x.elementName, x.xml.attributes.iteratorVariable ?? "", (name) => boxedPart2(x.xml, name), scope, where, {});
    }
  }
  /**
   * A boxed conditional, filter or loop. `part` gives the expression of a box by its name in the file
   * (if, then, else, in, match, return, satisfies). The trace gets the values of the boxes that give one value:
   * the test of an `if` and the branch that ran, and the list of a filter or a loop.
   */
  boxed(kind, iterator, part, scope, where, trace) {
    const entries = trace.entries = [];
    const seen = (name, v) => {
      entries.push({ name, value: v, json: toJson(v) });
      return v;
    };
    const x = { elementName: kind };
    const run2 = (e, s) => e ? this.expression(e, s, where, {}) : null;
    const variable = normalizeName(iterator || "item");
    const notBoolean = (what, v) => this.at(where, void 0, () => this.rt.warn("BAD_CONDITION", `${what} must give true or false, but it gave ${formatValue(v)}. So the result is null.`, void 0));
    const items = () => {
      const v = seen("in", run2(part("in"), scope));
      return v === null ? null : Array.isArray(v) ? v : [v];
    };
    switch (x.elementName) {
      case "conditional": {
        const c = seen("if", run2(part("if"), scope));
        if (c !== null && typeof c !== "boolean") return notBoolean('The condition of the boxed "if"', c);
        return seen(c === true ? "then" : "else", run2(c === true ? part("then") : part("else"), scope));
      }
      case "filter": {
        const list2 = items();
        if (!list2) return null;
        const kept = [];
        for (const item of list2) {
          const m = run2(part("match"), new Scope(isContext(item) ? { item, ...item } : { item }, scope));
          if (m !== null && typeof m !== "boolean") return notBoolean("The test of the boxed filter", m);
          if (m === true) kept.push(item);
        }
        return kept;
      }
      case "for": {
        const list2 = items();
        return list2 && list2.map((item) => run2(part("return"), new Scope({ [variable]: item }, scope)));
      }
      case "some":
      case "every": {
        const list2 = items();
        if (!list2) return null;
        const results = list2.map((item) => run2(part("satisfies"), new Scope({ [variable]: item }, scope)));
        const odd = results.find((r) => r !== null && typeof r !== "boolean");
        if (odd !== void 0) return notBoolean(`The test of the boxed "${x.elementName}"`, odd);
        const want = x.elementName === "every";
        if (results.some((r) => r === !want)) return !want;
        return results.every((r) => r === want) ? want : null;
      }
    }
    return this.at(where, void 0, () => this.rt.warn("UNSUPPORTED", `"${where.elementName}" uses a boxed "${x.elementName}" expression. It cannot be evaluated yet.`, void 0));
  }
  // ------------------------------------------------------------ decision tables
  table(t, scope, where, trace) {
    const rt = this.rt;
    const cell = (c) => ({ ...where, cell: c });
    const inputValues = t.inputs.map((i, column) => this.expr(i.expression.text, scope, cell({ column, part: "inputExpression" })));
    const cellMatches = [];
    const matched = [];
    t.rules.forEach((rule, r) => {
      const row = [];
      let all = true;
      for (let column = 0; column < t.inputs.length; column++) {
        const text = rule.inputEntries[column]?.text ?? "";
        let m = true;
        if (text.trim() !== "" && text.trim() !== "-") {
          const w = cell({ rule: r, column, part: "input" });
          const c = this.feel(text, "unaryTests", w);
          m = c.node ? this.at(w, text, () => evaluateTests(c.node, inputValues[column], scope, rt)) : null;
        }
        row.push(m);
        if (m !== true) all = false;
      }
      cellMatches.push(row);
      if (all) matched.push(r);
    });
    const outputOf = (r) => {
      const values = t.outputs.map((o, column) => {
        const w = cell({ rule: r, column, part: "output" });
        const v = this.expr(t.rules[r].outputEntries[column]?.text ?? "", scope, w);
        return this.fitType(v, o.typeRef, "The output", w);
      });
      return this.combine(t.outputs, values);
    };
    const info = { hitPolicy: t.hitPolicy + (t.hitPolicy === "COLLECT" && t.aggregation ? ` ${t.aggregation}` : ""), inputValues, matchedRules: matched, selectedRules: matched, cellMatches, usedDefault: false };
    trace.table = info;
    const fail = (code, message) => {
      info.selectedRules = [];
      return this.at(where, void 0, () => rt.warn(code, message, void 0));
    };
    const multi = t.hitPolicy === "COLLECT" || t.hitPolicy === "RULE ORDER" || t.hitPolicy === "OUTPUT ORDER";
    if (matched.length === 0) {
      info.usedDefault = true;
      if (t.hitPolicy === "COLLECT" && t.aggregation === "COUNT") return 0;
      const defaults = t.outputs.map((o, column) => {
        if (!o.defaultOutputEntry) return null;
        const w = cell({ column, part: "defaultOutput" });
        return this.fitType(this.expr(o.defaultOutputEntry.text, scope, w), o.typeRef, "The default output", w);
      });
      const hasDefault = t.outputs.some((o) => o.defaultOutputEntry?.text.trim());
      if (multi) return t.aggregation ? hasDefault ? this.combine(t.outputs, defaults) : null : hasDefault ? [this.combine(t.outputs, defaults)] : [];
      if (hasDefault) return this.combine(t.outputs, defaults);
      this.at(
        where,
        void 0,
        () => rt.warn(
          "NO_RULE_MATCHED",
          `No rule of "${where.elementName}" matches these inputs (${t.inputs.map((i, n) => `${i.expression.text} = ${formatValue(inputValues[n])}`).join(", ")}), so the result is null.`,
          void 0
        )
      );
      return null;
    }
    switch (t.hitPolicy) {
      case "UNIQUE":
        if (matched.length > 1)
          return fail("HIT_POLICY_UNIQUE", `Rules ${ruleNumbers(matched)} of "${where.elementName}" all match. With hit policy UNIQUE only one rule may match, so the result is null.`);
        return outputOf(matched[0]);
      case "FIRST":
        info.selectedRules = [matched[0]];
        return outputOf(matched[0]);
      case "ANY": {
        const outputs = matched.map(outputOf);
        if (outputs.some((o) => feelEquals(o, outputs[0]) !== true))
          return fail("HIT_POLICY_ANY", `Rules ${ruleNumbers(matched)} of "${where.elementName}" match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.`);
        return outputs[0];
      }
      case "PRIORITY":
      case "OUTPUT ORDER": {
        const order = this.priorityOrder(t, matched, scope, where, outputOf);
        if (!order) return fail("HIT_POLICY_PRIORITY", `Hit policy ${t.hitPolicy} of "${where.elementName}" needs a list of output values. The order of the list is the priority.`);
        if (t.hitPolicy === "PRIORITY") {
          info.selectedRules = [order[0].rule];
          return order[0].value;
        }
        info.selectedRules = order.map((o) => o.rule);
        return order.map((o) => o.value);
      }
      case "RULE ORDER":
        return matched.map(outputOf);
      case "COLLECT": {
        const outputs = matched.map(outputOf);
        if (!t.aggregation) return outputs;
        if (t.aggregation === "COUNT") return outputs.length;
        if (t.outputs.length > 1) return fail("HIT_POLICY_COLLECT", `Hit policy COLLECT with ${t.aggregation} works only with one output column.`);
        if (t.aggregation === "SUM") {
          if (!outputs.every((o) => isNum(o))) return fail("HIT_POLICY_COLLECT", `COLLECT with SUM needs numbers, but the matching rules of "${where.elementName}" give ${formatValue(outputs)}.`);
          return outputs.reduce((a, b) => a === null ? null : numAdd(a, b), 0);
        }
        let best = outputs[0];
        for (const o of outputs) {
          const c = o === null || best === null ? null : feelCompare(o, best);
          if (c === null) return fail("HIT_POLICY_COLLECT", `COLLECT with ${t.aggregation} cannot compare the outputs ${formatValue(outputs)} of "${where.elementName}".`);
          if (t.aggregation === "MIN" ? c < 0 : c > 0) best = o;
        }
        return best;
      }
    }
  }
  combine(outputs, values) {
    if (outputs.length === 1) return values[0];
    const ctx = {};
    outputs.forEach((o, i) => ctx[normalizeName(o.name ?? `output ${i + 1}`)] = values[i]);
    return ctx;
  }
  /** Sorts the matching rules by the priority of their outputs (the order of the output values lists). */
  priorityOrder(t, matched, scope, where, outputOf) {
    const lists = t.outputs.map((o, column) => {
      const text = o.outputValues?.text ?? "";
      if (!text.trim()) return void 0;
      const w = { ...where, cell: { column, part: "defaultOutput" } };
      const c = this.feel(text, "unaryTests", w);
      if (!c.node || c.node.type !== "unaryTests") return void 0;
      const tests = c.node.tests;
      return this.at(w, text, () => tests.map((n) => evaluate(n, scope, this.rt)));
    });
    if (!lists.some((l) => l)) return void 0;
    const rank = (value) => lists.map((l, i) => {
      if (!l) return 0;
      const v = t.outputs.length === 1 ? value : isContext(value) ? value[normalizeName(t.outputs[i].name ?? `output ${i + 1}`)] ?? null : null;
      const at = l.findIndex((x) => feelEquals(x, v) === true);
      return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    });
    return matched.map((rule) => {
      const value = outputOf(rule);
      return { rule, value, rank: rank(value) };
    }).sort((a, b) => {
      for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
      return a.rule - b.rule;
    });
  }
};
function expressionType(x) {
  return x.typeRef;
}

// ../engine/src/clock.ts
var DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
var leap = (y) => y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
function parseClock(text, label = '"now"') {
  const t = String(text).trim();
  const example2 = "for example 2026-12-09T10:00:00Z (UTC) or 2026-12-09T10:00:00+01:00";
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/i.exec(t);
  if (!m) return { error: `${label} must be a date and time as ISO text with a time zone offset, ${example2}, not ${JSON.stringify(text)}.` };
  const [, y, mo, d, h, mi, s, frac, zone] = m;
  if (h !== void 0 && zone === void 0) return { error: `${label} ${JSON.stringify(t)} has no time zone offset: add Z for UTC, or the offset of the place, ${example2}.` };
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h ?? 0);
  const minute = Number(mi ?? 0);
  const second = Number(s ?? 0);
  const inMonth = month === 2 && leap(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (month < 1 || month > 12 || day < 1 || day > inMonth || hour > 23 || minute > 59 || second > 59)
    return { error: `${label} ${JSON.stringify(t)} is not a real date and time.` };
  let offset = 0;
  if (zone && zone.toUpperCase() !== "Z") {
    const oh = Number(zone.slice(1, 3));
    const om = Number(zone.slice(4, 6));
    if (oh > 14 || om > 59) return { error: `${label} ${JSON.stringify(t)} has a time zone offset that does not exist.` };
    offset = (zone[0] === "-" ? -1 : 1) * (oh * 3600 + om * 60);
  }
  const at = /* @__PURE__ */ new Date(0);
  at.setUTCFullYear(year, month - 1, day);
  at.setUTCHours(hour, minute, second, frac ? Math.floor(Number(frac) * 1e3) : 0);
  return { now: new Date(at.getTime() - offset * 1e3), nowOffset: offset };
}

// ../engine/src/analysis.ts
var NO_DOMAIN = { min0: false, whole: false };
var both = (list2) => list2.length ? { min0: list2.every((d) => d.min0), whole: list2.every((d) => d.whole) } : NO_DOMAIN;
var COUNTS = /* @__PURE__ */ new Set(["count", "string length"]);
var KEEPS = /* @__PURE__ */ new Set(["sum", "max", "min", "product"]);
function domainOf(engine2, text, local = []) {
  const c = engine2.compile(text, "expression");
  if (!c.node) return NO_DOMAIN;
  const NONE = /* @__PURE__ */ new Set();
  const plus = (bound, names) => names.length ? /* @__PURE__ */ new Set([...bound, ...names.map(normalizeName)]) : bound;
  const at = (from, node, names = []) => ({ node, unit: from.unit, bound: plus(from.bound, names) });
  const boxed = (e, unit, bound, field, depth) => {
    if (!e || depth > 8) return void 0;
    if (e.kind === "literal") {
      const x = unit.compile(e.text, "expression");
      if (!x.node) return void 0;
      const here = { node: x.node, unit, bound };
      return field === void 0 ? [here] : fieldOf2(here, field, depth + 1);
    }
    if (e.kind === "context") {
      const inside = plus(bound, e.entries.map((x) => x.variable?.name ?? "").filter(Boolean));
      const result = e.entries.find((x) => !x.variable);
      if (result) return boxed(result.expression, unit, inside, field, depth + 1);
      if (field === void 0) return void 0;
      const named = e.entries.filter((x) => x.variable && normalizeName(x.variable.name) === field);
      const entry = named.length === 1 ? named[0] : void 0;
      return entry ? boxed(entry.expression, unit, inside, void 0, depth + 1) : void 0;
    }
    return void 0;
  };
  let inputDecisions;
  const given = () => {
    if (!inputDecisions) {
      inputDecisions = /* @__PURE__ */ new Set();
      for (const unit of engine2.units.values())
        for (const service of unit.model.drgElements)
          if (service.kind === "decisionService") for (const ref of service.inputDecisions) inputDecisions.add(unit.resolve(ref)?.e);
    }
    return inputDecisions;
  };
  const logicOf = (name, from) => {
    if (from.bound.has(name)) return void 0;
    const e = from.unit.byName.get(name);
    if (e?.kind === "decision") return given().has(e) ? void 0 : { logic: e.expression, bound: NONE };
    if (e?.kind === "bkm") return { logic: e.encapsulatedLogic?.body, bound: plus(NONE, e.encapsulatedLogic?.parameters.map((p) => p.name) ?? []) };
    return void 0;
  };
  const fieldOf2 = (from, name, depth) => {
    const n = from.node;
    if (depth > 8) return void 0;
    const all = (nodes) => {
      const out = [];
      for (const x of nodes) {
        const got = fieldOf2(x, name, depth + 1);
        if (!got) return void 0;
        out.push(...got);
      }
      return nodes.length ? out : void 0;
    };
    switch (n.type) {
      case "context": {
        const keyed = n.entries.filter((x) => normalizeName(x.key) === name);
        const entry = keyed.length === 1 ? keyed[0] : void 0;
        return entry ? [at(from, entry.value, n.entries.map((x) => x.key))] : void 0;
      }
      case "for":
        return all([at(from, n.body, n.iterators.map((i) => i.name))]);
      case "filter":
        return all([at(from, n.expr)]);
      case "if":
        return all([at(from, n.then), at(from, n.else)]);
      case "list":
        return all(n.items.map((x) => at(from, x)));
      case "name": {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === "decision" ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : void 0;
      }
      case "call": {
        const logic = n.fn.type === "name" ? logicOf(n.fn.name, from) : void 0;
        return logic && n.fn.type === "name" && from.unit.byName.get(n.fn.name)?.kind === "bkm" ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : void 0;
      }
      default:
        return void 0;
    }
  };
  const many = (list2, depth) => list2 ? both(list2.map((x) => of(x, depth + 1))) : NO_DOMAIN;
  const items = (from, depth) => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case "list":
        return both(n.items.map((x) => of(at(from, x), depth + 1)));
      case "path":
        return many(fieldOf2(at(from, n.expr), n.name, depth + 1), depth);
      case "filter":
        return items(at(from, n.expr), depth + 1);
      case "for":
        return of(at(from, n.body, n.iterators.map((i) => i.name)), depth + 1);
      default:
        return NO_DOMAIN;
    }
  };
  const of = (from, depth) => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case "num":
        return typeof n.value === "number" ? { min0: n.value >= 0, whole: Number.isInteger(n.value) } : NO_DOMAIN;
      case "if":
        return both([of(at(from, n.then), depth + 1), of(at(from, n.else), depth + 1)]);
      case "binary":
        return n.op === "+" || n.op === "*" ? both([of(at(from, n.left), depth + 1), of(at(from, n.right), depth + 1)]) : NO_DOMAIN;
      case "path":
        return many(fieldOf2(at(from, n.expr), n.name, depth + 1), depth);
      case "name": {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === "decision" ? many(boxed(logic.logic, from.unit, logic.bound, void 0, depth + 1), depth) : NO_DOMAIN;
      }
      case "call": {
        if (n.fn.type !== "name" || n.names) return NO_DOMAIN;
        const fn = n.fn.name;
        if (from.bound.has(fn) || from.unit.byName.has(fn) || from.unit.links.some((l) => l.name === "" && l.unit?.byName.has(fn))) return NO_DOMAIN;
        if (COUNTS.has(n.fn.name)) return { min0: true, whole: true };
        if (n.fn.name === "abs" && n.args.length === 1) return { min0: true, whole: of(at(from, n.args[0]), depth + 1).whole };
        if (KEEPS.has(n.fn.name) && n.args.length) return n.args.length === 1 ? items(at(from, n.args[0]), depth + 1) : both(n.args.map((x) => of(at(from, x), depth + 1)));
        return NO_DOMAIN;
      }
      default:
        return NO_DOMAIN;
    }
  };
  return of({ node: c.node, unit: engine2, bound: plus(NONE, [...local]) }, 0);
}
function sourceOf(engine2, text, parameters) {
  const c = engine2.compile(text, "expression");
  let n = c.node;
  while (n?.type === "path") n = n.expr;
  if (n?.type !== "name") return "computed";
  if (parameters.has(n.name)) return "input";
  const e = engine2.byName.get(n.name);
  if (e) return e.kind === "inputData" ? "input" : "computed";
  let inner = c.node;
  const path = [];
  while (inner?.type === "path") {
    path.unshift(inner.name);
    inner = inner.expr;
  }
  for (const l of engine2.links) {
    const found = l.unit && (l.name === "" ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : void 0);
    if (found) return found.kind === "inputData" ? "input" : "computed";
  }
  return "computed";
}
var MAX_COMBINATIONS = 6e4;
var MAX_REPORTED = 25;
var SAFE_CALLS = /* @__PURE__ */ new Set(["date", "time", "date and time", "duration", "number", "string"]);
function unknown(reason) {
  return { status: "unknown", summary: "Cannot be checked", reason, gaps: [], overlaps: [] };
}
function isStatic(n) {
  switch (n.type) {
    case "num":
    case "str":
    case "bool":
    case "null":
    case "temporal":
    case "any":
      return true;
    case "neg":
    case "unaryCmp":
      return isStatic(n.expr);
    case "list":
      return n.items.every(isStatic);
    case "range":
      return isStatic(n.low) && isStatic(n.high);
    case "unaryTests":
      return n.tests.every(isStatic);
    case "call":
      return n.fn.type === "name" && SAFE_CALLS.has(n.fn.name) && n.args.every(isStatic);
    case "binary":
      return ["+", "-", "*", "/"].includes(n.op) && isStatic(n.left) && isStatic(n.right);
    default:
      return false;
  }
}
function limits(n, rt, into) {
  const value = (x) => {
    const v = evaluate(x, new Scope({}), rt);
    if (v !== null) into.push(v);
  };
  switch (n.type) {
    case "any":
    case "null":
      return;
    case "unaryTests":
      n.tests.forEach((t) => limits(t, rt, into));
      return;
    case "unaryCmp":
      value(n.expr);
      return;
    case "range":
      value(n.low);
      value(n.high);
      return;
    case "list":
      n.items.forEach((t) => limits(t, rt, into));
      return;
    default:
      value(n);
  }
}
function between(a, b) {
  if (typeof a === "number" && typeof b === "number") return (a + b) / 2;
  if (a instanceof FeelDate && b instanceof FeelDate) {
    const da = daysFromCivil(a.year, a.month, a.day);
    const db = daysFromCivil(b.year, b.month, b.day);
    if (db - da < 2) return void 0;
    const c = civilFromDays(Math.floor((da + db) / 2));
    return new FeelDate(c.year, c.month, c.day);
  }
  return void 0;
}
function beyond(a, step) {
  if (typeof a === "number") return a + step;
  if (a instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(a.year, a.month, a.day) + step);
    return new FeelDate(c.year, c.month, c.day);
  }
  return void 0;
}
function typeOfPath(engine2, text, parameters) {
  const c = engine2.compile(text, "expression");
  if (!c.node) return void 0;
  const path = [];
  let n = c.node;
  while (n.type === "path") {
    path.unshift(n.name);
    n = n.expr;
  }
  if (n.type !== "name") return void 0;
  let typeRef;
  let unit = engine2;
  if (parameters.has(n.name)) typeRef = parameters.get(n.name);
  else {
    let e = engine2.byName.get(n.name);
    if (!e) {
      for (const l of engine2.links) {
        if (!l.unit) continue;
        const inner = l.name === "" ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : void 0;
        if (!inner) continue;
        e = inner;
        unit = l.unit;
        if (l.name !== "") path.shift();
        break;
      }
    }
    if (e && (e.kind === "inputData" || e.kind === "decision")) typeRef = e.variable.typeRef;
  }
  let found = unit.lookupType(typeRef);
  if (!found) return path.length ? void 0 : typeRef;
  let list2 = found.item.isCollection;
  for (const step of path) {
    for (let guard = 0; guard < 10 && !found.item.components.length && found.item.typeRef; guard++) {
      const next = found.unit.lookupType(found.item.typeRef);
      if (!next) break;
      found = next;
      list2 ||= found.item.isCollection;
    }
    const field = found.item.components.find((x) => normalizeName(x.name) === step);
    if (!field) return void 0;
    found = { item: field, unit: found.unit };
    list2 ||= field.isCollection;
  }
  return { ...found, list: list2 };
}
function allowedOf(engine2, input, parameters) {
  const allowedTexts = [];
  if (input.inputValues?.text.trim()) allowedTexts.push(input.inputValues.text);
  const type = typeOfPath(engine2, input.expression.text, parameters);
  let baseType = typeof type === "string" ? type : void 0;
  if (type && typeof type !== "string") {
    let list2 = type.list;
    let t = type;
    for (let guard = 0; t && guard < 10; guard++) {
      if (t.item.allowedValues?.text.trim()) allowedTexts.push(t.item.allowedValues.text);
      if (t.item.typeConstraint?.text.trim()) allowedTexts.push(t.item.typeConstraint.text);
      list2 ||= t.item.isCollection;
      baseType = t.item.typeRef;
      t = t.unit.lookupType(t.item.typeRef);
    }
    if (list2) baseType = "list";
  }
  return { allowedTexts, baseType };
}
var NUMBER_CALLS = /* @__PURE__ */ new Set(["count", "string length", "sum", "mean", "median", "stddev", "product", "floor", "ceiling", "decimal", "modulo", "sqrt", "log", "exp", "number"]);
var BOOLEAN_CALLS = /* @__PURE__ */ new Set(["not", "list contains", "contains", "starts with", "ends with", "matches", "all", "any", "odd", "even"]);
var NUMBERS = /* @__PURE__ */ new Set(["number", "integer", "long", "double"]);
function plainTypeOf(engine2, typeRef) {
  let name = typeRef?.trim() || void 0;
  let t = engine2.lookupType(name);
  for (let guard = 0; t && guard < 10; guard++) {
    if (t.item.isCollection || t.item.components.length) return void 0;
    name = t.item.typeRef;
    t = t.unit.lookupType(name);
  }
  return t ? void 0 : name;
}
function resultTypeOf(engine2, bkm) {
  const logic = bkm.encapsulatedLogic;
  const body = logic?.body;
  if (!logic || !body || logic.functionKind && logic.functionKind !== "FEEL") return void 0;
  if (logic.typeRef?.trim()) return plainTypeOf(engine2, logic.typeRef);
  if (body.typeRef?.trim()) return plainTypeOf(engine2, body.typeRef);
  const oneValue = body.kind === "decisionTable" && body.outputs.length === 1 && ["UNIQUE", "ANY", "FIRST", "PRIORITY"].includes(body.hitPolicy);
  return oneValue ? plainTypeOf(engine2, body.outputs[0].typeRef) : void 0;
}
function sureTypeOf(engine2, text, parameters) {
  const root = engine2.compile(text, "expression").node;
  const sure = (n) => {
    switch (n.type) {
      case "num":
        return "number";
      case "str":
        return "string";
      case "bool":
      case "between":
      case "in":
      case "instanceOf":
      case "quantified":
        return "boolean";
      case "null":
        return "null";
      case "name":
      case "path": {
        const type2 = typeOfPath(engine2, text.slice(n.start, n.end), parameters);
        if (typeof type2 === "string" || !type2) return type2;
        if (type2.list) return "list";
        return type2.item.components.length ? void 0 : plainTypeOf(type2.unit, type2.item.typeRef);
      }
      case "neg":
        return NUMBERS.has(sure(n.expr) ?? "") ? "number" : void 0;
      case "binary": {
        if (["=", "!=", "<", "<=", ">", ">=", "and", "or"].includes(n.op)) return "boolean";
        const sides = [sure(n.left), sure(n.right)];
        if (sides.every((t) => t === "null" || NUMBERS.has(t ?? ""))) return "number";
        return n.op === "+" && sides.every((t) => t === "null" || t === "string") ? "string" : void 0;
      }
      case "if": {
        const [a, b] = [sure(n.then), sure(n.else)];
        if (a === "null") return b;
        if (b === "null" || a === b) return a;
        return NUMBERS.has(a ?? "") && NUMBERS.has(b ?? "") ? "number" : void 0;
      }
      case "call": {
        if (n.fn.type !== "name") return void 0;
        const key = normalizeName(n.fn.name);
        if (parameters.has(key)) return void 0;
        const e = engine2.byName.get(key);
        if (e) return e.kind === "bkm" ? resultTypeOf(engine2, e) : void 0;
        if (modelHas(engine2, n.fn.name, parameters)) return void 0;
        return NUMBER_CALLS.has(n.fn.name) ? "number" : BOOLEAN_CALLS.has(n.fn.name) ? "boolean" : void 0;
      }
      default:
        return void 0;
    }
  };
  const type = root && sure(root);
  return type === "null" ? void 0 : type;
}
var NOT_FIXED = /* @__PURE__ */ Symbol("not fixed");
var FIXED_CALLS = /* @__PURE__ */ new Set(["date", "time", "date and time", "duration"]);
function modelHas(engine2, name, parameters) {
  const key = normalizeName(name);
  return parameters.has(key) || engine2.byName.has(key) || engine2.links.some((l) => l.name === "" && !!l.unit?.byName.has(key));
}
function isFixed(engine2, n, parameters) {
  switch (n.type) {
    case "num":
    case "str":
    case "bool":
    case "null":
    case "temporal":
      return true;
    case "neg":
      return isFixed(engine2, n.expr, parameters);
    case "list":
      return n.items.every((x) => isFixed(engine2, x, parameters));
    case "context":
      return n.entries.every((e) => isFixed(engine2, e.value, parameters));
    case "binary":
      return isFixed(engine2, n.left, parameters) && isFixed(engine2, n.right, parameters);
    case "call":
      return n.fn.type === "name" && FIXED_CALLS.has(n.fn.name) && !modelHas(engine2, n.fn.name, parameters) && !n.names && n.args.every((a) => a.type === "str");
    default:
      return false;
  }
}
function fixedValue(engine2, text, parameters, typeRef) {
  const c = engine2.compile(text, "expression");
  if (!c.node || !isFixed(engine2, c.node, parameters)) return NOT_FIXED;
  const r = evaluateFeel(text);
  if (r.issues.length) return NOT_FIXED;
  let clock2 = false;
  const rt = new Runtime(() => {
    clock2 = true;
    return /* @__PURE__ */ new Date();
  });
  rt.resolveType = (name) => engine2.lookupType(name) ? (v) => engine2.mismatch(v, name, rt, 0, true) === void 0 : void 0;
  const fit2 = engine2.fitValue(r.value, typeRef, rt);
  return "value" in fit2 && !clock2 ? fit2.value : NOT_FIXED;
}
function fixedOutputs(model, elementId, options = {}) {
  const engine2 = new EngineImpl(model, options);
  const found = tableOf(engine2, elementId);
  if (!found) return void 0;
  return found.table.rules.map(
    (rule) => rule.outputEntries.map((o, k) => {
      const v = fixedValue(engine2, o.text, found.parameters, found.table.outputs[k]?.typeRef);
      return v === NOT_FIXED ? void 0 : { value: v };
    })
  );
}
function tableOf(engine2, elementId) {
  const element = engine2.find(elementId);
  const parameters = /* @__PURE__ */ new Map();
  if (element?.kind === "decision" && element.expression?.kind === "decisionTable") return { table: element.expression, parameters };
  if (element?.kind === "bkm" && element.encapsulatedLogic?.body?.kind === "decisionTable") {
    element.encapsulatedLogic.parameters.forEach((p) => parameters.set(normalizeName(p.name), p.typeRef));
    return { table: element.encapsulatedLogic.body, parameters };
  }
  return void 0;
}
function tableColumns(model, elementId, options = {}) {
  const engine2 = new EngineImpl(model, options);
  const found = tableOf(engine2, elementId);
  if (!found) return void 0;
  return found.table.inputs.map((input, c) => {
    const text = input.expression.text.trim();
    const allowed2 = allowedOf(engine2, input, found.parameters);
    const baseType = allowed2.baseType ?? sureTypeOf(engine2, input.expression.text, found.parameters);
    const domain = domainOf(engine2, input.expression.text, found.parameters.keys());
    return {
      title: text || input.label || `Input ${c + 1}`,
      text,
      ...baseType ? { baseType } : {},
      allowed: allowed2.allowedTexts,
      min0: domain.min0,
      whole: domain.whole,
      source: sourceOf(engine2, input.expression.text, found.parameters)
    };
  });
}
function analyzeTable(model, elementId, options = {}) {
  const engine2 = new EngineImpl(model, options);
  const found = tableOf(engine2, elementId);
  if (!found) return unknown("This element has no decision table.");
  const { table, parameters } = found;
  if (!table.rules.length) return { status: "problems", summary: "The table has no rules", gaps: [{ description: "The table has no rules, so no input gives a result.", example: {}, cells: table.inputs.map(() => "-") }], overlaps: [] };
  const rt = new Runtime();
  rt.muted++;
  const empty = new Scope({});
  const cells = [];
  for (let r = 0; r < table.rules.length; r++) {
    const row = [];
    for (let c = 0; c < table.inputs.length; c++) {
      const text = table.rules[r].inputEntries[c]?.text ?? "";
      const compiled = engine2.compile(text, "unaryTests");
      if (!compiled.node) return unknown(`Rule ${r + 1}, input column ${c + 1} has a syntax error.`);
      if (!isStatic(compiled.node)) return unknown(`Rule ${r + 1}, input column ${c + 1} ("${text.trim()}") uses other values, so the check cannot know when it matches.`);
      row.push(compiled.node.type === "any" ? void 0 : compiled.node);
    }
    cells.push(row);
  }
  const columns = [];
  const notUsed = [];
  for (let c = 0; c < table.inputs.length; c++) {
    const input = table.inputs[c];
    const title = input.expression.text.trim() || input.label || `Input ${c + 1}`;
    const points = [];
    for (const row of cells) if (row[c]) limits(row[c], rt, points);
    const { allowedTexts, baseType } = allowedOf(engine2, input, parameters);
    const allowed3 = [];
    const allowedPoints = [];
    for (const text of allowedTexts) {
      const compiled = engine2.compile(text, "unaryTests");
      if (compiled.node && isStatic(compiled.node)) {
        allowed3.push(compiled.node);
        limits(compiled.node, rt, allowedPoints);
      } else if (!notUsed.length) {
        notUsed.push(`The allowed values of input column ${c + 1} ("${title}") are "${text.trim().replace(/\s+/g, " ")}". ${compiled.node ? "They use other values" : "They have a syntax error"}, so the check cannot tell if a gap or an overlap is inside the allowed values.`);
      }
    }
    const domain = domainOf(engine2, input.expression.text, parameters.keys());
    const numbers2 = points.length > 0 && points.every((p) => typeof p === "number");
    const min0 = domain.min0 && numbers2;
    const whole = domain.whole && numbers2;
    const all = [...points, ...allowedPoints, ...min0 ? [0] : []];
    const kinds = new Set(all.map((p) => typeOf(p)));
    if (kinds.size > 1) return unknown(`Input column ${c + 1} ("${title}") mixes values of different types (${[...kinds].join(", ")}).`);
    const kind = kinds.size ? [...kinds][0] : baseType === "boolean" ? "boolean" : void 0;
    let samples = [];
    const hollow = /* @__PURE__ */ new Set();
    let columnKind = "any";
    const distinct2 = [];
    for (const p of all) if (!distinct2.some((d) => feelEquals(d, p) === true)) distinct2.push(p);
    if (kind === void 0) {
      if (cells.some((row) => row[c]))
        return unknown(`Input column ${c + 1} ("${title}") has a test with no fixed value to compare with (for example null). The check cannot make test values for it.`);
      samples = [{ value: null, slot: 0, label: "any value" }];
    } else if (kind === "boolean") {
      columnKind = "set";
      samples = [true, false].map((value, slot) => ({ value, slot, label: String(value) }));
    } else if (kind === "string") {
      const ordered = (n) => n.type === "range" || n.type === "unaryCmp" && n.op !== "=" && n.op !== "!=" || n.type === "unaryTests" && n.tests.some(ordered) || n.type === "list" && n.items.some(ordered);
      if (cells.some((row) => row[c] && ordered(row[c])) || allowed3.some(ordered))
        return unknown(`Input column ${c + 1} ("${title}") compares text with <, > or a range. The check works with text only as separate values.`);
      columnKind = "set";
      samples = distinct2.map((value, slot) => ({ value, slot, label: formatValue(value) }));
      const plainList = (n) => n.type === "str" || n.type === "list" && n.items.every(plainList) || n.type === "unaryTests" && !n.negate && n.tests.every(plainList);
      if (!allowed3.length || !allowed3.some(plainList)) {
        let other = "(other)";
        while (distinct2.includes(other)) other += "*";
        samples.push({ value: other, slot: samples.length, label: "any other value" });
      }
    } else if (kind === "number" || kind === "date") {
      if (kind === "number" && distinct2.some((p) => typeof p !== "number"))
        return unknown(`Input column ${c + 1} ("${title}") uses a number with more than 15 digits. The check cannot make test values around it.`);
      if (kind === "number" && distinct2.some((p) => typeof p === "number" && (p + 1 === p || p - 1 === p)))
        return unknown(`Input column ${c + 1} ("${title}") uses a very large number. The check cannot make test values around it.`);
      columnKind = "ordered";
      distinct2.sort((a, b) => feelCompare(a, b) ?? 0);
      const up = (p) => whole && typeof p === "number" ? Math.floor(p) + 1 : beyond(p, 1);
      const down = (p) => whole && typeof p === "number" ? Math.ceil(p) - 1 : beyond(p, -1);
      const inside = (p, q) => {
        if (!(whole && typeof p === "number" && typeof q === "number")) return between(p, q);
        const mid = Math.max(Math.floor((p + q) / 2), Math.floor(p) + 1);
        return mid < q ? mid : void 0;
      };
      const below = down(distinct2[0]);
      if (below !== void 0) samples.push({ value: below, slot: 0, label: `< ${formatValue(distinct2[0])}` });
      distinct2.forEach((p, k) => {
        if (whole && typeof p === "number" && !Number.isInteger(p)) hollow.add(2 * k + 1);
        else samples.push({ value: p, slot: 2 * k + 1, label: formatValue(p) });
        const next2 = k + 1 < distinct2.length ? inside(p, distinct2[k + 1]) : up(p);
        if (next2 !== void 0)
          samples.push({ value: next2, slot: 2 * k + 2, label: k + 1 < distinct2.length ? `(${formatValue(p)}..${formatValue(distinct2[k + 1])})` : `> ${formatValue(p)}` });
        else if (whole) hollow.add(2 * k + 2);
      });
      if (min0) samples = samples.filter((s) => typeof s.value === "number" && s.value >= 0);
    } else {
      return unknown(`Input column ${c + 1} ("${title}") uses values of type ${kind}. The check works with numbers, dates, text and true or false.`);
    }
    if (allowed3.length) samples = samples.filter((s) => allowed3.every((a) => evaluateTests(a, s.value, empty, rt) === true));
    if (!samples.length) return unknown(`Input column ${c + 1} ("${title}") has no value that its type allows.`);
    columns.push({ title, kind: columnKind, samples, points: distinct2, hollow, source: sourceOf(engine2, input.expression.text, parameters), min0: min0 && columnKind === "ordered" });
  }
  let total = 1;
  for (const col of columns) total *= col.samples.length;
  if (total > MAX_COMBINATIONS) return unknown(`The table has too many combinations of input regions to check (${total}).`);
  const hit = cells.map(
    (row) => row.map((cell, c) => columns[c].samples.map((s) => cell ? evaluateTests(cell, s.value, empty, rt) === true : true))
  );
  const gapBoxes = [];
  const overlapBoxes = /* @__PURE__ */ new Map();
  const index = columns.map(() => 0);
  for (let n = 0; n < total; n++) {
    const matched = [];
    for (let r = 0; r < cells.length; r++) {
      let ok = true;
      for (let c = 0; c < columns.length && ok; c++) ok = hit[r][c][index[c]];
      if (ok) matched.push(r);
    }
    if (matched.length !== 1) {
      const box = { sets: index.map((i) => /* @__PURE__ */ new Set([i])), first: [...index] };
      if (matched.length === 0) gapBoxes.push(box);
      else {
        const key = matched.join(",");
        if (!overlapBoxes.has(key)) overlapBoxes.set(key, { rules: matched, boxes: [] });
        overlapBoxes.get(key).boxes.push(box);
      }
    }
    for (let c = columns.length - 1; c >= 0; c--) {
      if (++index[c] < columns[c].samples.length) break;
      index[c] = 0;
    }
  }
  const next = (col, slot) => {
    let n = slot + 1;
    while (col.hollow.has(n)) n++;
    return n;
  };
  const lowSlot = (col) => col.min0 && col.samples.length ? col.samples[0].slot : 0;
  const merge = (boxes) => {
    let list2 = boxes;
    for (let c = 0; c < columns.length; c++) {
      const groups = /* @__PURE__ */ new Map();
      for (const b of list2) {
        const key = b.sets.map((s, i) => i === c ? "" : [...s].sort((x, y) => x - y).join(".")).join("|");
        const g = groups.get(key);
        if (g) b.sets[c].forEach((x) => g.sets[c].add(x));
        else groups.set(key, b);
      }
      list2 = [...groups.values()];
    }
    return list2;
  };
  const describeColumn = (col, set) => {
    if (set.size === col.samples.length) return void 0;
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== "ordered") return `${col.title} = ${picked.map((s) => s.label).join(" or ")}`;
    const runs = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k) => formatValue(col.points[k]);
    const text = runs.map((run2) => {
      const a = run2[0].slot;
      const b = run2[run2.length - 1].slot;
      if (a === b && a % 2) return `= ${point((a - 1) / 2)}`;
      const noLow = a <= lowSlot(col);
      const noHigh = b === lastSlot;
      const low = a % 2 ? { op: ">=", open: "[", k: (a - 1) / 2 } : { op: ">", open: "(", k: a / 2 - 1 };
      const high = b % 2 ? { op: "<=", close: "]", k: (b - 1) / 2 } : { op: "<", close: ")", k: b / 2 };
      if (noLow && noHigh) return "any value";
      if (noLow) return `${high.op} ${point(high.k)}`;
      if (noHigh) return `${low.op} ${point(low.k)}`;
      return `in ${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
    });
    return `${col.title} ${text.join(" or ")}`;
  };
  const cellOf = (col, set) => {
    if (set.size === col.samples.length) return "-";
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== "ordered") {
      const named = picked.filter((s) => s.label !== "any other value").map((s) => s.label);
      if (named.length === picked.length) return named.join(", ");
      const others = col.samples.filter((s) => s.label !== "any other value" && !picked.includes(s)).map((s) => s.label);
      return others.length ? `not(${others.join(", ")})` : "-";
    }
    const runs = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k) => formatValue(col.points[k]);
    return runs.map((run2) => {
      const a = run2[0].slot;
      const b = run2[run2.length - 1].slot;
      if (a === b && a % 2) return point((a - 1) / 2);
      const low = a % 2 ? { op: ">=", open: "[", k: (a - 1) / 2 } : { op: ">", open: "(", k: a / 2 - 1 };
      const high = b % 2 ? { op: "<=", close: "]", k: (b - 1) / 2 } : { op: "<", close: ")", k: b / 2 };
      if (a <= lowSlot(col) && b === lastSlot) return "-";
      if (a <= lowSlot(col)) return `${high.op} ${point(high.k)}`;
      if (b === lastSlot) return `${low.op} ${point(low.k)}`;
      return `${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
    }).join(", ");
  };
  const cellsOf = (box) => columns.map((col, c) => cellOf(col, box.sets[c]));
  const describe2 = (box) => {
    const parts2 = columns.map((col, c) => describeColumn(col, box.sets[c])).filter((p) => !!p);
    return parts2.length ? parts2.join(" and ") : "any input";
  };
  const example2 = (box) => {
    const out = {};
    columns.forEach((col, c) => {
      let s = col.samples[box.first[c]];
      if (col.min0) s = [...box.sets[c]].sort((x, y) => x - y).map((i) => col.samples[i]).find((x) => typeof x.value === "number" && x.value > 0) ?? s;
      if (col.kind !== "any" && s.label !== "any other value") out[col.title] = toJson(s.value);
    });
    return out;
  };
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  const collects = table.hitPolicy === "RULE ORDER" || table.hitPolicy === "OUTPUT ORDER" || table.hitPolicy === "COLLECT" && !table.aggregation;
  const counts = table.hitPolicy === "COLLECT" && table.aggregation === "COUNT";
  const emptyGives = collects ? "an empty list" : counts ? "0" : "";
  const noMatch = hasDefault ? [] : merge(gapBoxes);
  const gaps = emptyGives ? [] : noMatch.map((b) => ({ description: `No rule matches when ${describe2(b)}.`, example: example2(b), cells: cellsOf(b) }));
  const emptyResults = emptyGives ? noMatch.map((b) => ({ description: `No rule matches when ${describe2(b)}. The table gives ${emptyGives}.`, example: example2(b), cells: cellsOf(b) })) : [];
  const outputValues = /* @__PURE__ */ new Map();
  const valuesOf = (r) => {
    if (!outputValues.has(r)) outputValues.set(r, table.rules[r].outputEntries.map((o, k) => fixedValue(engine2, o.text, parameters, table.outputs[k]?.typeRef)));
    return outputValues.get(r);
  };
  const sameOutputs = (a, b) => table.rules[a].outputEntries.every((o, k) => {
    const x = valuesOf(a)[k];
    const y = valuesOf(b)[k];
    if (x !== NOT_FIXED && y !== NOT_FIXED) return feelEquals(x, y) === true;
    return o.text.trim() === (table.rules[b].outputEntries[k]?.text.trim() ?? "");
  });
  const differ = (rules) => rules.some((r) => !sameOutputs(rules[0], r));
  const overlaps = [];
  const policy = table.hitPolicy;
  if (policy === "UNIQUE" || policy === "ANY") {
    for (const group of overlapBoxes.values()) {
      const conflict = differ(group.rules);
      if (policy === "ANY" && !conflict) continue;
      for (const b of merge(group.boxes)) {
        const rules = group.rules.map((r) => r + 1);
        const names = rules.length === 2 ? `Rules ${rules[0]} and ${rules[1]} both match` : `Rules ${rules.slice(0, -1).join(", ")} and ${rules[rules.length - 1]} all match`;
        overlaps.push({ rules: group.rules, conflict, description: `${names} when ${describe2(b)}${conflict ? ", and they give different outputs" : ""}.`, example: example2(b), cells: cellsOf(b) });
      }
    }
  }
  const allowed2 = policy === "UNIQUE" ? 0 : [...overlapBoxes.values()].filter((g) => policy !== "ANY" || !differ(g.rules)).length;
  const how = {
    ANY: "the rules that match together give the same output",
    FIRST: "the first rule that matches gives the result",
    PRIORITY: "the output that comes first in the list of output values gives the result",
    COLLECT: "the outputs of all rules that match are collected",
    "RULE ORDER": "the outputs of all rules that match come in the order of the rules",
    "OUTPUT ORDER": "the outputs of all rules that match come in the order of the output values"
  };
  const decides = how[policy] ?? "the hit policy says what the result is";
  const allowedPart = !allowed2 ? {} : notUsed.length ? { note: `More than one rule can match the same input values. Hit policy ${policy} allows that: ${decides}. ${notUsed[0].replace(/, so the check cannot tell.*$/, "")}, so the check does not know if such input values are allowed.` } : { allowedOverlaps: allowed2, note: `For some input values more than one rule matches. Hit policy ${policy} allows that: ${decides}.` };
  const emptyPart = emptyResults.length && !notUsed.length ? { emptyResults: emptyResults.slice(0, MAX_REPORTED), emptyNote: `For some input values no rule matches. Hit policy ${policy}${counts ? " with COUNT" : ""} then gives ${emptyGives}, which is a result. Add a rule only when such input values need an output.` } : {};
  const computed = columns.filter((c) => c.kind !== "any" && c.source === "computed").map((c) => c.title);
  const examplePart = computed.length ? {
    computedColumns: computed,
    exampleNote: `Each example gives one value for each column of the table. ${computed.length === 1 ? "This column is" : "These columns are"} computed from other values, not read from input data: ${computed.map((t) => `"${t}"`).join(", ")}. A value of a computed column is not an input of the model: to test an example, find input values that give it. The check looks at the table only, so it does not know if every such combination can happen.`
  } : {};
  if (!gaps.length && !overlaps.length) {
    const remarks = "emptyResults" in emptyPart;
    const first = remarks ? "No gaps that matter" : "No gaps";
    return { status: "complete", summary: allowed2 ? `${first}. Overlaps are allowed` : first === "No gaps" ? "No gaps or overlaps" : first, ...allowedPart, ...emptyPart, ...remarks ? examplePart : {}, gaps: [], overlaps: [] };
  }
  if (notUsed.length) return unknown(notUsed[0]);
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const summary2 = [gaps.length ? count(gaps.length, "gap") : "", overlaps.length ? count(overlaps.length, "overlap") : ""].filter(Boolean).join(", ");
  return { status: "problems", summary: summary2, ...allowedPart, ...emptyPart, ...examplePart, gaps: gaps.slice(0, MAX_REPORTED), overlaps: overlaps.slice(0, MAX_REPORTED) };
}
function tableLimits(model, elementId, options = {}) {
  const engine2 = new EngineImpl(model, options);
  const element = engine2.find(elementId);
  if (element?.kind !== "decision" || element.expression?.kind !== "decisionTable") return void 0;
  const table = element.expression;
  const rt = new Runtime();
  rt.muted++;
  const none = /* @__PURE__ */ new Map();
  const columns = table.inputs.map((input, c) => {
    const text = input.expression.text.trim();
    const points = [];
    let fixed = true;
    for (const rule of table.rules) {
      const compiled2 = engine2.compile(rule.inputEntries[c]?.text ?? "", "unaryTests");
      if (!compiled2.node || !isStatic(compiled2.node)) fixed = false;
      else if (compiled2.node.type !== "any") limits(compiled2.node, rt, points);
    }
    const numbers2 = fixed && points.every((p) => typeof p === "number") ? [...new Set(points)].sort((a, b) => a - b) : [];
    let path;
    const compiled = engine2.compile(text, "expression");
    let n = compiled.node;
    const fields = [];
    while (n?.type === "path") {
      fields.unshift(n.name);
      n = n.expr;
    }
    const head = n?.type === "name" ? engine2.byName.get(n.name) : void 0;
    if (head?.kind === "inputData" && model.drgElements.some((e) => e.id === head.id)) path = [head.name, ...fields];
    return { text, ...input.label ? { label: input.label } : {}, numbers: numbers2, whole: domainOf(engine2, text).whole, ...path ? { path } : {}, source: sourceOf(engine2, text, none) };
  });
  return { hitPolicy: table.hitPolicy, columns };
}

// ../engine/src/index.ts
var ENGINE_VERSION = "1.29.1";

// ../wizard/src/model-files.ts
var engine = src_exports;
function readModelText(path) {
  const bytes = readFileSync(path);
  let text;
  if (bytes[0] === 255 && bytes[1] === 254) text = new TextDecoder("utf-16le").decode(bytes.subarray(2));
  else if (bytes[0] === 254 && bytes[1] === 255) text = new TextDecoder("utf-16be").decode(bytes.subarray(2));
  else return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  return text.replace(/^(<\?xml[^>]*?encoding\s*=\s*["'])UTF-16(?:LE|BE)?(["'])/i, "$1UTF-8$2");
}
function findImportedFiles(dmnText, dmnPath, otherFiles = [], allow = () => true) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const parse3 = (text) => {
    try {
      return engine.parseDmn(text).model;
    } catch {
      return void 0;
    }
  };
  const main = parse3(dmnText);
  if (!main) return out;
  seen.add(main.namespace ?? "");
  const byNamespace = (folder, namespace) => {
    let names = [];
    try {
      names = readdirSync(folder).filter((n) => /\.dmn$/i.test(n)).sort();
    } catch {
    }
    for (const path of [...names.map((n) => resolve(folder, n)), ...otherFiles.map((f) => resolve(f))]) {
      try {
        if (!allow(path)) continue;
        const text = readModelText(path);
        if (parse3(text)?.namespace === namespace) return { path, text };
      } catch {
      }
    }
    return void 0;
  };
  const queue = [{ model: main, path: resolve(dmnPath) }];
  for (let item = queue.shift(); item; item = queue.shift()) {
    for (const imp of item.model.imports ?? []) {
      const ns = imp.namespace ?? "";
      if (!ns || seen.has(ns)) continue;
      const folder = dirname(item.path);
      let found;
      const uri = (imp.locationURI ?? "").trim();
      if (uri && !/^[a-z][a-z0-9+.-]*:/i.test(uri)) {
        const path = resolve(folder, uri);
        try {
          if (allow(path) && existsSync(path)) {
            const text = readModelText(path);
            if (parse3(text)?.namespace === ns) found = { path, text };
          }
        } catch {
        }
      }
      found ??= byNamespace(folder, ns);
      if (!found) continue;
      seen.add(ns);
      out.push({ path: found.path, text: found.text, namespace: ns, ...imp.name ? { name: imp.name } : {} });
      const model = parse3(found.text);
      if (model) queue.push({ model, path: found.path });
    }
  }
  return out;
}

// ../wizard/src/out-guard.ts
var MODEL_FILE = /\.(dmn|tests\.ya?ml|wizard\.ya?ml|service\.ya?ml)$/i;
var isModelFileName = (path) => MODEL_FILE.test(basename(path));
function companionFiles(dmnPath) {
  const base = dmnPath.replace(/\.(dmn|xml)$/i, "");
  return ["tests", "wizard", "service"].flatMap((kind) => [`${base}.${kind}.yaml`, `${base}.${kind}.yml`]).filter((p) => existsSync2(p));
}
function modelInputs(dmnPath) {
  const out = [dmnPath, ...companionFiles(dmnPath)];
  try {
    out.push(...findImportedFiles(readModelText(dmnPath), dmnPath).map((f) => f.path));
  } catch {
  }
  return out;
}
var realPath = (path) => {
  try {
    return realpathSync.native(path);
  } catch {
    return resolve2(path);
  }
};
function sameFile(a, b) {
  try {
    const x = statSync(a, { bigint: true });
    const y = statSync(b, { bigint: true });
    if (x.ino !== 0n || y.ino !== 0n) return x.dev === y.dev && x.ino === y.ino;
  } catch {
    return false;
  }
  const [p, q] = [realPath(a), realPath(b)];
  return process.platform === "win32" || process.platform === "darwin" ? p.toLowerCase() === q.toLowerCase() : p === q;
}
function isInside(inner, outer) {
  const rel = relative(realPath(outer), realPath(inner));
  return rel === "" || !/^\.\.([\\/]|$)/.test(rel) && !isAbsolute(rel);
}
function overwriteProblem(writes, reads, removes = []) {
  const read = [...new Set(reads.filter((p) => !!p && existsSync2(p)).map((p) => resolve2(p)))];
  for (const w of writes) {
    const same3 = read.find((r) => sameFile(w, r));
    if (same3) return `${resolve2(w) === same3 ? `The output "${same3}" is` : `The output "${resolve2(w)}" is the file "${same3}",`} a file that the command reads. It would be lost. Give another path for the output.`;
  }
  for (const d of removes) {
    const held = existsSync2(d) ? read.find((r) => isInside(r, d)) : void 0;
    if (held) return `The build replaces the folder "${resolve2(d)}", which holds "${held}", a file that the command reads. Build from the model outside this folder, or give another output folder.`;
  }
  return void 0;
}
function placeProblem(path) {
  const full = resolve2(path);
  if (existsSync2(full) && statSync(full).isDirectory()) return `"${full}" is a folder, but the build writes a file there. Move the folder, or give another output path.`;
  for (let at = dirname2(full); dirname2(at) !== at; at = dirname2(at)) {
    if (!existsSync2(at)) continue;
    if (!statSync(at).isDirectory()) return `"${at}" is a file, but the build needs a folder there for "${full}". Move the file, or give another output path.`;
    break;
  }
  return void 0;
}

// ../wizard/src/cli-decide.ts
import { randomUUID } from "node:crypto";
import { readFileSync as readFileSync3 } from "node:fs";
import { basename as basename3 } from "node:path";

// ../wizard/src/decision/case.ts
function decideCase(decider, decision, facts, options) {
  const info = decider.info(decision);
  if (!info) return { decision, status: "error", problems: [`There is no decision "${decision}".`] };
  const explain = options.explain ?? "brief";
  let given = facts;
  const used = /* @__PURE__ */ new Set();
  const made = [];
  for (const input of info.inputs) {
    const source = input.fromDecision;
    if (!source || Object.hasOwn(facts, input.name)) continue;
    if (!options.allowMissing && source.inputs.length && !source.inputs.some((name) => Object.hasOwn(facts, name))) continue;
    const step = decider.decide(facts, { ...options, decision: source.name, explain });
    if (step.status !== "decided" || !step.result) {
      return {
        decision,
        status: step.status,
        ...step.needs ? { needs: step.needs } : {},
        problems: (step.problems ?? [`decide gives the status "${step.status}".`]).map((p) => `${source.name}: ${p}`)
      };
    }
    if (given === facts) given = { ...facts };
    Object.defineProperty(given, input.name, { value: step.result[source.name] ?? null, enumerable: true, configurable: true, writable: true });
    source.inputs.forEach((name) => used.add(name));
    made.push(step);
  }
  for (const name of used) if (!info.inputs.some((p) => p.name === name)) delete given[name];
  const out = decider.decide(given, { ...options, decision });
  return explain === "none" || !made.length ? out : withSteps(out, made);
}
function withSteps(out, made) {
  const why = made.flatMap((m) => m.why ?? []);
  const decisions = made.flatMap((m) => m.trace?.decisions ?? []);
  const calls = made.flatMap((m) => m.trace?.calls ?? []);
  return {
    ...out,
    ...out.why ? { why: [...why, ...out.why] } : {},
    ...out.trace ? { trace: { decisions: [...decisions, ...out.trace.decisions], calls: [...calls, ...out.trace.calls] } } : {}
  };
}

// ../wizard/src/decision/compare.ts
var isRecord = (v) => !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
function asNumber(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v)) return Number(v);
  return null;
}
var decimals = (n) => {
  const s = String(n);
  const i = s.indexOf(".");
  return i < 0 || s.includes("e") ? 0 : s.length - i - 1;
};
function temporalKind(feel) {
  if (!feel || typeof feel !== "object" || Array.isArray(feel)) return void 0;
  const o = feel;
  if (Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null) return void 0;
  if (typeof o.months === "number") return "ym";
  if (typeof o.seconds === "number") return "dt";
  if (typeof o.hour === "number" && "offset" in o) return "clock";
  return void 0;
}
function sameText(expected, actual, kind) {
  if (expected === actual) return true;
  if (!kind) return false;
  const ym = (t) => {
    const m = /^(-?)P(?:(\d+)Y)?(?:(\d+)M)?$/.exec(t);
    return m && (m[2] || m[3]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0)) : null;
  };
  const dt = (t) => {
    const m = /^(-?)P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(t);
    return m && (m[2] || m[3] || m[4] || m[5]) ? (m[1] ? -1 : 1) * (Number(m[2] ?? 0) * 86400 + Number(m[3] ?? 0) * 3600 + Number(m[4] ?? 0) * 60 + Number(m[5] ?? 0)) : null;
  };
  if (kind === "ym") {
    const a = ym(expected);
    return a !== null && a === ym(actual);
  }
  if (kind === "dt") {
    const b = dt(expected);
    return b !== null && b === dt(actual);
  }
  const utc = (t) => /\d{2}:\d{2}(:\d{2}(\.\d+)?)?[+-]00:00$/.test(t) ? t.slice(0, -6) + "Z" : t;
  return utc(expected) === utc(actual);
}
function feelValueOf(evaluation, name) {
  let found;
  for (const d of Object.values(evaluation.decisions)) {
    if ((d.qualifiedName ?? d.name) !== name) continue;
    if (d.modelNamespace === void 0) return d.value;
    if (found === void 0) found = d.value;
  }
  return found;
}
function matchesExpected(expected, actual, feel) {
  if (typeof expected === "number") {
    const n = asNumber(actual);
    if (n === null) return false;
    const d = decimals(expected);
    return n === expected || Math.abs(n - expected) <= 1e-9 * Math.abs(expected) || d > 0 && Number(n.toFixed(d)) === expected;
  }
  const list2 = Array.isArray(feel) ? feel : void 0;
  const context = isRecord(feel) && [Object.prototype, null].includes(Object.getPrototypeOf(feel)) ? feel : void 0;
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => matchesExpected(e, actual[i], list2?.[i]));
  if (isRecord(expected)) return isRecord(actual) && Object.keys(expected).every((k) => matchesExpected(expected[k], actual[k], context?.[k]));
  if (expected instanceof Date) return String(actual).startsWith(expected.toISOString().slice(0, 10));
  if (typeof expected === "string" && typeof actual === "string") return sameText(expected, actual, temporalKind(feel));
  return expected === actual || expected === null && actual === void 0;
}

// ../wizard/src/decision/schema.ts
var ZONE = "(Z|[+-]\\d{2}:\\d{2}|@[A-Za-z][A-Za-z0-9_+/-]*)?";
var TIME = `\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?${ZONE}`;
var DATE_TIME = { type: "string", pattern: `^-?\\d{4,9}-\\d{2}-\\d{2}T${TIME}$` };
var DAYS_TIME = { type: "string", pattern: "^-?P(?=\\d|T\\d)(\\d+D)?(T(?=\\d)(\\d+H)?(\\d+M)?(\\d+(\\.\\d+)?S)?)?$" };
var YEARS_MONTHS = { type: "string", pattern: "^-?P(?=\\d)(\\d+Y)?(\\d+M)?$" };
var BUILT_IN = Object.assign(/* @__PURE__ */ Object.create(null), {
  string: { type: "string" },
  number: { type: "number" },
  boolean: { type: "boolean" },
  date: { type: "string", format: "date" },
  time: { type: "string", pattern: `^${TIME}$` },
  "date and time": DATE_TIME,
  dateTime: DATE_TIME,
  "days and time duration": DAYS_TIME,
  dayTimeDuration: DAYS_TIME,
  "years and months duration": YEARS_MONTHS,
  yearMonthDuration: YEARS_MONTHS,
  context: { type: "object" },
  list: { type: "array" },
  // the column types of Camunda Modeler: the engine reads them as number
  integer: { type: "number" },
  long: { type: "number" },
  double: { type: "number" },
  Any: {}
});
var plain2 = (typeRef) => typeRef.trim().replace(/^feel:/, "");
var QUOTED = /^"(?:[^"\\]|\\.)*"$/;
var NUMBER3 = /^-?\d+(\.\d+)?$/;
function splitTests(text) {
  const out = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "(" || c === "[") depth++;
    else if ((c === ")" || c === "]") && depth > 0) depth--;
    else if (c === "," && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}
function allowedValuesSchema(text) {
  const tests = splitTests(text.trim());
  if (!tests.length) return void 0;
  if (tests.every((t2) => QUOTED.test(t2))) {
    try {
      return { enum: tests.map((t2) => JSON.parse(t2)) };
    } catch {
      return void 0;
    }
  }
  if (tests.every((t2) => NUMBER3.test(t2))) return { enum: tests.map(Number) };
  if (tests.length !== 1) return void 0;
  const t = tests[0];
  let m = /^([[(\]])\s*(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)\s*([\])[])$/.exec(t);
  if (m) {
    const low = Number(m[2]);
    const high = Number(m[3]);
    return { ...m[1] === "[" ? { minimum: low } : { exclusiveMinimum: low }, ...m[4] === "]" ? { maximum: high } : { exclusiveMaximum: high } };
  }
  m = /^(>=|>|<=|<)\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (m) {
    const n = Number(m[2]);
    return m[1] === ">=" ? { minimum: n } : m[1] === ">" ? { exclusiveMinimum: n } : m[1] === "<=" ? { maximum: n } : { exclusiveMaximum: n };
  }
  return void 0;
}
function withAllowed(schema, text, label) {
  const t = text?.trim();
  if (!t) return schema;
  const exact = allowedValuesSchema(t);
  if (exact) return { ...schema, ...exact };
  const note = `${label}: ${t} (FEEL unary tests).`;
  return { ...schema, description: schema.description ? `${schema.description} ${note}` : note };
}
function typeSchema(engine2, typeRef, importName = "", depth = 0) {
  if (!typeRef || !typeRef.trim()) return {};
  const name = plain2(typeRef);
  const found = engine2.findType(name, importName);
  if (!found) return { ...BUILT_IN[name] ?? {} };
  if (depth > 8) return {};
  return itemSchema(engine2, found.type, found.importName, depth + 1);
}
function itemSchema(engine2, item, importName, depth = 0) {
  let one;
  if (item.components.length) {
    const properties = {};
    for (const field of item.components) properties[field.name] = depth > 8 ? {} : itemSchema(engine2, field, importName, depth + 1);
    one = { type: "object", properties, required: Object.keys(properties) };
  } else one = typeSchema(engine2, item.typeRef, importName, depth);
  if (item.description?.trim()) one = { ...one, description: item.description.trim() };
  one = withAllowed(one, item.allowedValues?.text, "Allowed values");
  if (!item.isCollection) return withAllowed(one, item.typeConstraint?.text, "Constraint");
  return withAllowed({ type: "array", items: one }, item.typeConstraint?.text, "Constraint");
}
function typeName(engine2, typeRef, importName = "") {
  if (!typeRef || !typeRef.trim()) return void 0;
  return plain2(typeRef) + (engine2.findType(plain2(typeRef), importName)?.type.isCollection ? " (a list)" : "");
}

// ../wizard/src/decision/why.ts
function shortNumber(text, places = 4) {
  const m = /^(-?)(\d+)\.(\d+)$/.exec(text);
  if (m && /^0+$/.test(m[2])) places += /^0*/.exec(m[3])[0].length;
  if (!m || m[3].length <= places) return text;
  const digits = (m[2] + m[3].slice(0, places)).split("").map(Number);
  if (m[3].charCodeAt(places) >= 53) {
    let i = digits.length - 1;
    for (; i >= 0 && digits[i] === 9; i--) digits[i] = 0;
    if (i >= 0) digits[i]++;
    else digits.unshift(1);
  }
  const whole = digits.slice(0, digits.length - places).join("") || "0";
  const frac = digits.slice(digits.length - places).join("").replace(/0+$/, "");
  const out = frac ? `${whole}.${frac}` : whole;
  return (m[1] && /[1-9]/.test(out) ? "-" : "") + out;
}
function phrase(entry) {
  const e = entry.trim();
  let m;
  if (m = /^>=\s*(.+)$/.exec(e)) return `is ${m[1]} or more`;
  if (m = /^<=\s*(.+)$/.exec(e)) return `is ${m[1]} or less`;
  if (m = /^>\s*(.+)$/.exec(e)) return `is more than ${m[1]}`;
  if (m = /^<\s*(.+)$/.exec(e)) return `is below ${m[1]}`;
  if (/^[\[\(\]].*\.\..*[\]\)\[]$/.test(e)) return `is in ${e}`;
  if (m = /^not\s*\((.+)\)$/.exec(e)) return `is not ${m[1]}`;
  if (/^"(?:[^"\\]|\\.)*"(\s*,\s*"(?:[^"\\]|\\.)*")+$/.test(e) || /^-?[\d.]+(\s*,\s*-?[\d.]+)+$/.test(e)) return `is one of ${e}`;
  if (/^(true|false|null|-?[\d.]+|"(?:[^"\\]|\\.)*")$/.test(e)) return `is ${e}`;
  return `matches ${e}`;
}
var POLICY_LABELS = {
  UNIQUE: "Unique",
  FIRST: "First",
  PRIORITY: "Priority",
  ANY: "Any",
  COLLECT: "Collect",
  "RULE ORDER": "Rule order",
  "OUTPUT ORDER": "Output order"
};
var policyLabel = (hitPolicy) => POLICY_LABELS[hitPolicy] ?? hitPolicy;
var shortName = (text, label) => label || text.trim().split(".").pop() || text;
function whyText(table, trace, value, show3) {
  const rules = trace.selectedRules.length ? trace.selectedRules : trace.matchedRules;
  const inputs = () => table.inputs.map((inp, i) => `${shortName(inp.expression.text, inp.label)} ${show3(trace.inputValues[i], 30)}`).join(", ");
  if (!rules.length) return "No rule matched." + (trace.usedDefault && value !== null ? " The default output was used." : "") + (table.inputs.length ? ` Inputs: ${inputs()}.` : "");
  const reasons = (r) => table.inputs.map((inp, i) => ({ entry: table.rules[r]?.inputEntries[i]?.text ?? "-", inp, i })).filter((x) => x.entry.trim() && x.entry.trim() !== "-").map((x) => `${shortName(x.inp.expression.text, x.inp.label)} ${show3(trace.inputValues[x.i], 30)} ${phrase(x.entry)}`);
  if (rules.length === 1) {
    const rs = reasons(rules[0]);
    const sentence = rs.length ? rs.join(" and ") + "." : "It accepts every input.";
    const others = trace.matchedRules.filter((r) => r !== rules[0]);
    return `Rule ${rules[0] + 1} matched. ${sentence[0].toUpperCase()}${sentence.slice(1)}` + (others.length ? ` ${others.length === 1 ? `Rule ${others[0] + 1} matched too` : `Rules ${others.slice(0, -1).map((r) => r + 1).join(", ")} and ${others[others.length - 1] + 1} matched too`}; hit policy ${policyLabel(table.hitPolicy)} chose rule ${rules[0] + 1}.` : "");
  }
  return `Rules ${rules.slice(0, -1).map((r) => r + 1).join(", ")} and ${rules[rules.length - 1] + 1} matched (hit policy ${policyLabel(table.hitPolicy)}).`;
}
function ruleNotes(table, trace) {
  const rules = trace.selectedRules.length ? trace.selectedRules : trace.matchedRules;
  const out = [];
  for (const r of rules) {
    for (const [c, text] of (table.rules[r]?.annotationEntries ?? []).entries()) {
      const t = (text ?? "").trim();
      if (!t || t === "-") continue;
      const name = table.annotations[c]?.name?.trim();
      const line = table.annotations.length > 1 && name ? `${name}: ${t}` : t;
      if (!out.includes(line)) out.push(line);
    }
  }
  return out;
}

// ../wizard/src/decision/decider.ts
var isRecord2 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var wrapHint = (key, inputs) => key === "inputs" && isRecord2(inputs.inputs) ? ' Give the input values at the top level of the case ({"<input name>": <value>, \u2026}), not inside "inputs". The "example" of describe has them in its "inputs".' : "";
var plain3 = (typeRef) => typeRef.trim().replace(/^feel:/, "");
var issueText = (i) => i.elementName && !i.message.includes(i.elementName) ? `${i.elementName}: ${i.message}` : i.message;
var FAULTS = /* @__PURE__ */ new Set(["NO_RESULT", "BAD_OPERAND", "BAD_COMPARE", "BAD_ITERATION", "BAD_ARGUMENT", "BAD_TEST", "BAD_RANGE", "BAD_INDEX", "BAD_CONDITION", "TYPE_MISMATCH", "UNKNOWN_FIELD"]);
var isFault = (i) => i.severity === "error" || FAULTS.has(i.code);
function infinitePaths(value, path, out, depth = 0) {
  if (depth > 20 || out.length > 5) return;
  if (typeof value === "number" && !Number.isFinite(value)) out.push(path);
  else if (Array.isArray(value)) value.forEach((v, i) => infinitePaths(v, `${path}[${i + 1}]`, out, depth + 1));
  else if (isRecord2(value)) for (const [k, v] of Object.entries(value)) infinitePaths(v, `${path}.${k}`, out, depth + 1);
}
var MAX_WHY = 16;
function absentFields(schema, value, path, out, depth = 0) {
  if (value === null || value === void 0 || depth > 8) return;
  const props = schema.properties;
  if (props && isRecord2(value)) {
    for (const [field, s] of Object.entries(props)) {
      const at = `${path}.${field}`;
      if (value[field] === void 0) out.push({ name: at, ...typeof s.description === "string" ? { description: s.description } : {}, schema: s });
      else absentFields(s, value[field], at, out, depth + 1);
    }
  } else if (schema.type === "array" && isRecord2(schema.items) && Array.isArray(value)) {
    value.forEach((item, i) => absentFields(schema.items, item, `${path}[${i + 1}]`, out, depth + 1));
  }
}
function show2(value, max = 0) {
  let text;
  try {
    text = value === void 0 ? "" : formatValue(value);
    if (typeOf(value) === "number") text = shortNumber(text);
  } catch {
    text = String(value);
  }
  return max && text.length > max ? text.slice(0, max - 1) + "\u2026" : text;
}
function createDecider(source) {
  const parsed = parseDmn(source.dmnXml);
  const problems = parsed.issues.filter((i) => i.severity === "error").map(issueText);
  const model = parsed.model;
  if (!model) return { problems: problems.length ? problems : ["The text is not a DMN model."] };
  const imports = {};
  for (const text of source.imports ?? []) {
    const m = parseDmn(text).model;
    if (m?.namespace && !imports[m.namespace]) imports[m.namespace] = m;
  }
  const engine2 = createEngine(model, { imports });
  problems.push(...engine2.importIssues.filter((i) => i.severity === "error").map(issueText));
  const checked = engine2.validate();
  problems.push(...checked.filter((i) => i.severity === "error").map(issueText));
  if (problems.length) return { problems: [...new Set(problems)] };
  const warnings = [...new Set(checked.filter((i) => i.code === "UNKNOWN_TYPE").map((i) => `${issueText(i)} A value of this type is not checked: any value passes. Define the type, or use a FEEL type (number, string, boolean, date, ...).`))];
  const decisionsOfModel = model.drgElements.filter((e) => e.kind === "decision");
  const services = model.drgElements.filter((e) => e.kind === "decisionService");
  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const modelInputs2 = new Set(model.drgElements.filter((e) => e.kind === "inputData").map((e) => e.name));
  const byName = (name) => services.find((s) => s.name === name) ?? decisionsOfModel.find((d) => d.name === name);
  let offered;
  if (source.decisions?.length) {
    offered = [];
    for (const name of [...new Set(source.decisions)]) {
      const found = byName(name);
      if (found) offered.push(found);
      else problems.push(`"${name}" is not a decision or a decision service of the model "${model.name}".`);
    }
  } else if (services.length) offered = services;
  else {
    const needed = new Set(decisionsOfModel.flatMap((d) => d.informationRequirements.map((r) => r.requiredDecision).filter(Boolean)));
    offered = decisionsOfModel.filter((d) => !needed.has(d.id));
    if (!offered.length) offered = decisionsOfModel;
  }
  if (!offered.length && !problems.length) problems.push(`The model "${model.name}" has no decision.`);
  if (problems.length) return { problems };
  const modelOf = (ns) => ns === "" ? model : imports[ns];
  const importNameOf = (ns) => ns === "" ? "" : model.imports.find((i) => i.namespace === ns)?.name ?? "";
  const nodeOf = (d) => ({ d, key: d.id, ns: "", name: d.name });
  const resolveRef = (ref, fromNs) => {
    const at = ref.lastIndexOf("#");
    const local = modelOf(fromNs)?.drgElements.find((e2) => e2.id === ref);
    const ns = local ? fromNs : at < 0 ? void 0 : ref.slice(0, at) === model.namespace ? "" : ref.slice(0, at);
    if (ns === void 0) return void 0;
    const id = local ? ref : ref.slice(at + 1);
    const e = local ?? modelOf(ns)?.drgElements.find((x) => x.id === id);
    if (e?.kind !== "decision") return void 0;
    const importName = importNameOf(ns);
    return { d: e, ns, key: ns ? `${ns}#${id}` : id, name: importName ? `${importName}.${e.name}` : e.name };
  };
  const qualifiedType = (typeRef, importName) => typeRef && importName && engine2.findType(plain3(typeRef), importName) ? `${importName}.${plain3(typeRef)}` : typeRef;
  const targetsOf = (e) => e.kind === "decision" ? [nodeOf(e)] : e.outputDecisions.map((ref) => resolveRef(ref, "")).filter((n) => !!n);
  const inputsOf = (targets) => {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const n of targets) for (const inp of engine2.inputsOf(n.key)) if (!seen.has(inp.name)) {
      seen.add(inp.name);
      out.push(inp);
    }
    return out;
  };
  const inputInfo = (inp) => {
    const typeRef = inp.variable?.typeRef;
    const description = inp.description?.trim() || inp.label?.trim() || void 0;
    const type = typeName(engine2, typeRef);
    return { name: inp.name, ...type ? { type } : {}, ...description ? { description } : {}, schema: typeSchema(engine2, typeRef) };
  };
  const asFunction = (e) => e.kind === "decisionService" && (e.inputDecisions.length > 0 || !!e.variable?.typeRef?.trim());
  const elementOf = (ref) => {
    const at = ref.lastIndexOf("#");
    const ns = at < 0 || ref.slice(0, at) === model.namespace ? "" : ref.slice(0, at);
    const id = at < 0 ? ref : ref.slice(at + 1);
    const el2 = ns === "" ? byId.get(id) : imports[ns]?.drgElements.find((x) => x.id === id);
    if (el2?.kind !== "inputData" && el2?.kind !== "decision") return void 0;
    const importName = importNameOf(ns);
    return { el: el2, name: importName ? `${importName}.${el2.name}` : el2.name, importName };
  };
  const parametersOf = (ds) => [...ds.inputData, ...ds.inputDecisions].map((ref) => ({ ref, found: elementOf(ref) })).filter((x) => !!x.found).map(({ ref, found: { el: el2, name, importName } }) => {
    const typeRef = qualifiedType(el2.variable.typeRef, importName);
    const type = typeName(engine2, typeRef);
    const description = el2.description?.trim() || (el2.kind === "decision" ? el2.question?.trim() : void 0) || el2.label?.trim() || void 0;
    const node = el2.kind === "decision" && !importName ? resolveRef(ref, "") : void 0;
    const fromDecision = node ? { name, inputs: inputsOf([node]).map((i) => i.name) } : void 0;
    return { name, ...type ? { type } : {}, ...description ? { description } : {}, schema: typeSchema(engine2, typeRef), ...fromDecision ? { fromDecision } : {} };
  });
  const serviceResultOf = (e, count, d) => {
    const service = e.kind === "decisionService" ? e.variable.typeRef?.trim() : void 0;
    if (!service) return void 0;
    if (count === 1) {
      const type2 = typeName(engine2, service);
      return { ...type2 ? { type: type2 } : {}, schema: typeSchema(engine2, service) };
    }
    let found = engine2.findType(plain3(service));
    if (found && !found.type.components.length && found.type.typeRef?.trim()) found = engine2.findType(plain3(found.type.typeRef), found.importName) ?? found;
    const part = found?.type.components.find((c) => c.name === d.name);
    if (!found || !part) return void 0;
    const base = part.typeRef?.trim() ? typeName(engine2, qualifiedType(part.typeRef, found.importName)) : void 0;
    const type = base && part.isCollection && !base.endsWith(" (a list)") ? `${base} (a list)` : base;
    return { ...type ? { type } : {}, schema: itemSchema(engine2, part, found.importName) };
  };
  const resultSchema = (d, typeRef, importName) => {
    if (typeRef?.trim() || d.expression?.kind !== "decisionTable") return typeSchema(engine2, typeRef);
    const outputs = d.expression.outputs;
    const aggregation = d.expression.hitPolicy === "COLLECT" ? String(d.expression.aggregation ?? "").toUpperCase() : "";
    if (aggregation === "COUNT" || aggregation === "SUM") return { type: "number" };
    const column = (o) => o.typeRef?.trim() ? typeSchema(engine2, qualifiedType(o.typeRef, importName)) : {};
    const one = outputs.length === 1 ? column(outputs[0]) : { type: "object", properties: Object.fromEntries(outputs.filter((o) => o.name).map((o) => [o.name, column(o)])) };
    const multi = ["COLLECT", "RULE ORDER", "OUTPUT ORDER"].includes(d.expression.hitPolicy) && !(d.expression.hitPolicy === "COLLECT" && d.expression.aggregation);
    return multi ? { type: "array", items: one } : one;
  };
  const infoOf = (e) => {
    const targets = targetsOf(e);
    const question = e.kind === "decision" ? e.question?.trim() : void 0;
    const description = e.description?.trim();
    return {
      name: e.name,
      kind: e.kind === "decision" ? "decision" : "decision service",
      ...question ? { question } : {},
      ...description ? { description } : {},
      results: targets.map(({ d, ns, name }) => {
        const typeRef = qualifiedType(d.variable.typeRef, importNameOf(ns));
        const fromService = serviceResultOf(e, targets.length, d);
        const type = fromService ? fromService.type : typeName(engine2, typeRef);
        return {
          name,
          ...type ? { type } : {},
          ...d.question?.trim() ? { question: d.question.trim() } : {},
          ...d.allowedAnswers?.trim() ? { allowedAnswers: d.allowedAnswers.trim() } : {},
          schema: fromService?.schema ?? resultSchema(d, typeRef, importNameOf(ns))
        };
      }),
      inputs: asFunction(e) ? parametersOf(e) : inputsOf(targets).map(inputInfo)
    };
  };
  const decisions = offered.map(infoOf);
  const offeredNames = new Set(offered.map((e) => e.name));
  const otherDecisions = [...services, ...decisionsOfModel].filter((e) => !offeredNames.has(e.name)).map((e) => e.name);
  const find = (name) => {
    if (name === void 0 || name === "") {
      if (offered.length === 1) return offered[0];
      return `Name the decision: ${offered.map((e) => `"${e.name}"`).join(", ")}.`;
    }
    const others = otherDecisions.length ? ` Other decisions of the model: ${otherDecisions.map((n) => `"${n}"`).join(", ")}.` : "";
    return byName(name) ?? `"${name}" is not a decision of this model. The decisions of the skill: ${offered.map((e) => `"${e.name}"`).join(", ")}.${others}`;
  };
  const engineAt = (now) => {
    if (now === void 0) return engine2;
    const clock2 = parseClock(now);
    if (clock2.error !== void 0) return clock2.error;
    return createEngine(model, { imports, now: clock2.now, nowOffset: clock2.nowOffset });
  };
  const elementNames = new Set(model.drgElements.filter((e) => e.kind !== "inputData" && e.kind !== "knowledgeSource").map((e) => e.name));
  for (const imp of model.imports) {
    const m = imports[imp.namespace];
    if (m && imp.name) {
      for (const e of m.drgElements) if (e.kind !== "inputData" && e.kind !== "knowledgeSource") elementNames.add(`${imp.name}.${e.name}`);
    }
  }
  const closure = (targets) => {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    const queue = [...targets];
    for (let n = queue.shift(); n; n = queue.shift()) {
      if (seen.has(n.key)) continue;
      seen.add(n.key);
      out.push(n);
      for (const r of n.d.informationRequirements) {
        const next = r.requiredDecision ? resolveRef(r.requiredDecision, n.ns) : void 0;
        if (next) queue.push(next);
      }
    }
    return out;
  };
  const labelOf = (n, evaluation) => evaluation.decisions[n.key]?.qualifiedName ?? n.d.name;
  const stepOf = (n, evaluation) => {
    const r = evaluation.decisions[n.key];
    if (!r) return void 0;
    const expr = n.d.expression;
    const step = { decision: labelOf(n, evaluation), value: r.json ?? null, logic: expr?.kind === "decisionTable" ? "decision table" : expr?.kind === "literal" ? "FEEL" : expr?.kind ?? "none" };
    if (expr?.kind === "decisionTable" && r.table) {
      step.why = whyText(expr, r.table, r.value, show2);
      const rules = r.table.selectedRules.length ? r.table.selectedRules : r.table.matchedRules;
      if (rules.length) step.rules = rules.map((x) => x + 1);
      const notes = ruleNotes(expr, r.table);
      if (notes.length) step.notes = notes;
    } else if (expr?.kind === "literal") step.why = `FEEL: ${expr.text.trim()}`;
    if (r.issues.length) step.problems = r.issues.map(issueText);
    return step;
  };
  const reasonLine = (n, evaluation) => {
    const step = stepOf(n, evaluation);
    if (!step) return void 0;
    const notes = step.notes?.length ? ` Notes: ${step.notes.join(" | ")}` : "";
    const logic = step.logic === "decision table" ? step.why ?? "" : step.why ? step.why.length > 200 ? step.why.slice(0, 199) + "\u2026" : step.why : "";
    return `${step.decision} is ${show2(evaluation.decisions[n.key].value, 200)}. ${logic}${notes}`.trim();
  };
  const briefWhy = (targets, evaluation) => {
    const lines = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (n) => {
      const line = n && !seen.has(n.key) && lines.length < MAX_WHY ? reasonLine(n, evaluation) : void 0;
      if (n && line) {
        seen.add(n.key);
        lines.push(line);
        return true;
      }
      return false;
    };
    for (const n of targets) add(n);
    const isTable = (n) => n.d.expression?.kind === "decisionTable";
    const queue = targets.filter((n) => !isTable(n));
    for (let n = queue.shift(); n && lines.length < MAX_WHY; n = queue.shift()) {
      for (const r of n.d.informationRequirements) {
        const next = r.requiredDecision ? resolveRef(r.requiredDecision, n.ns) : void 0;
        if (next && add(next) && !isTable(next)) queue.push(next);
      }
    }
    return lines;
  };
  const feelOf = /* @__PURE__ */ new WeakMap();
  const finish = (out, failed, problems2) => {
    const huge = [];
    for (const [k, v] of Object.entries(out.result ?? {})) infinitePaths(v, k, huge);
    if (huge.length) problems2.push(`The result ${huge.map((h) => `"${h}"`).join(", ")} is a number that is too large for JSON (more than about 1.8e308).`);
    if (failed || huge.length) {
      out.status = "error";
      delete out.result;
      delete out.why;
    }
    if (problems2.length) out.problems = problems2;
    return out;
  };
  const inputKeysOf = (ds) => new Set(ds.inputData.map((ref) => {
    const at = ref.lastIndexOf("#");
    const ns = at < 0 || ref.slice(0, at) === model.namespace ? "" : ref.slice(0, at);
    const id = at < 0 ? ref : ref.slice(at + 1);
    return ns ? `${ns}#${id}` : id;
  }));
  const callService = (ds, inputs, options, eng, explain) => {
    const params2 = parametersOf(ds);
    const problems2 = [];
    const names = new Set(params2.map((p) => p.name));
    for (const key of Object.keys(inputs)) {
      if (names.has(key)) continue;
      const via = params2.filter((p) => p.fromDecision?.inputs.includes(key)).map((p) => p.fromDecision.name);
      const hint = via.length ? ` It is an input of ${via.map((v) => `"${v}"`).join(" and ")}: make ${via.length > 1 ? "these decisions" : "that decision"} first with decide --decision "${via[0]}", and give the result as the value of "${via[0]}".` : wrapHint(key, inputs);
      problems2.push(`"${key}" is not a parameter of "${ds.name}": it is not used.${hint}`);
    }
    const inputKeys = inputKeysOf(ds);
    const wrong = eng.readInputs(inputs).issues.filter((i) => i.severity === "error" && i.elementId !== void 0 && inputKeys.has(i.elementId)).map(issueText);
    const missing = params2.filter((p) => inputs[p.name] === void 0);
    for (const p of params2) absentFields(p.schema, inputs[p.name], p.name, missing);
    if (missing.length && !options.allowMissing) {
      const all = [...problems2, ...wrong.filter((t, n) => wrong.indexOf(t) === n)];
      return { decision: ds.name, status: "needs-input", needs: missing, ...all.length ? { problems: all } : {} };
    }
    if (missing.length) problems2.push(`No value for ${missing.map((m) => `"${m.name}"`).join(", ")}: read as null.`);
    const called = eng.invoke(ds.name, params2.map((p) => inputs[p.name] ?? null));
    const targets = targetsOf(ds);
    const result = {};
    const one = (v) => targets.length > 1 && Array.isArray(v) && v.length === 1 ? v[0] : v;
    const json2 = one(called.json);
    const feel = one(called.value);
    const keyOf = (n) => n.name !== n.d.name && targets.filter((t) => t.d.name === n.d.name).length > 1 ? n.name : n.d.name;
    if (targets.length === 1) result[targets[0].name] = called.json ?? null;
    else for (const n of targets) result[n.name] = isRecord2(json2) ? json2[keyOf(n)] ?? null : null;
    const context = feel && typeof feel === "object" && !Array.isArray(feel) ? feel : void 0;
    feelOf.set(result, Object.fromEntries(targets.map((n) => [n.name, targets.length === 1 ? called.value : context?.[keyOf(n)]])));
    for (const text of [...wrong, ...called.issues.map(issueText)]) if (!problems2.includes(text)) problems2.push(text);
    const failed = wrong.length > 0 || called.issues.some(isFault);
    const out = { decision: ds.name, status: "decided", result };
    const inside = { decisions: called.decisions ?? {} };
    if (explain !== "none") {
      const given = ds.inputDecisions.map((id) => elementOf(id)?.name ?? id);
      const reasons = briefWhy(targets, inside);
      out.why = [
        `"${ds.name}" is a decision service: it ran as one call${given.length ? `, with the values given for ${given.map((n) => `"${n}"`).join(", ")}` : ""}.`,
        ...reasons.length ? reasons : targets.map((n) => `${n.name} is ${show2(fromJson(result[n.name]), 200)}.`)
      ];
    }
    if (explain === "full")
      out.trace = {
        decisions: closure(targets).map((d) => stepOf(d, inside)).filter((x) => !!x).reverse(),
        calls: called.invocations.map((c) => ({ function: c.elementName, ...c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId).name } : {}, arguments: c.arguments, result: c.json ?? null }))
      };
    return finish(out, failed, problems2);
  };
  const decideWith = (eng, inputs, options) => {
    const target = find(options.decision);
    const name = typeof target === "string" ? options.decision ?? "" : target.name;
    if (typeof target === "string") return { decision: name, status: "error", problems: [target] };
    if (!isRecord2(inputs)) return { decision: name, status: "error", problems: ["The inputs must be a JSON object with a value for each input, by input name."] };
    const explain = options.explain ?? "brief";
    if (!["none", "brief", "full"].includes(explain)) return { decision: name, status: "error", problems: [`"explain" must be none, brief or full, not ${JSON.stringify(explain)}.`] };
    const targets = targetsOf(target);
    if (asFunction(target)) return callService(target, inputs, options, eng, explain);
    const ids = targets.map((n) => n.key);
    const known2 = inputsOf(targets);
    const problems2 = [];
    const knownNames = new Set(known2.map((i) => i.name));
    for (const key of Object.keys(inputs)) {
      if (knownNames.has(key)) continue;
      if (modelInputs2.has(key)) problems2.push(`"${key}" is an input of the model, but "${name}" does not use it.`);
      else if (elementNames.has(key)) problems2.push(`"${key}" is a decision of the model, not an input: the model makes its value, so the value given for it is not used.`);
    }
    const missing = new Set(eng.missingInputs(inputs, ids));
    const read = eng.readInputs(inputs);
    const unknown2 = read.unknown.map((key) => `The input value "${key}" is not used: the model has no input data element with this name.${wrapHint(key, inputs)}`);
    const absent = [];
    for (const i of known2) if (!missing.has(i.name)) absentFields(inputInfo(i).schema, read.values[i.name], i.name, absent);
    const inputIds = new Set(known2.map((i) => i.id));
    const wrongAll = read.issues.filter((i) => i.elementId !== void 0 && inputIds.has(i.elementId)).map(issueText);
    const wrong = wrongAll.filter((t, n) => wrongAll.indexOf(t) === n);
    if ((missing.size || absent.length) && !options.allowMissing) {
      const all = [...problems2, ...unknown2, ...wrong];
      return { decision: name, status: "needs-input", needs: [...known2.filter((i) => missing.has(i.name)).map(inputInfo), ...absent], ...all.length ? { problems: all } : {} };
    }
    const refused = read.issues.filter((i) => i.severity === "error").map(issueText);
    if (refused.length) {
      const all = [...problems2, ...unknown2, ...refused.filter((t, n) => refused.indexOf(t) === n)];
      return { decision: name, status: "error", problems: all };
    }
    const empty = [...missing, ...absent.map((a) => a.name)];
    if (empty.length) problems2.push(`No value for ${empty.map((m) => `"${m}"`).join(", ")}: read as null.`);
    const evaluation = eng.evaluate(inputs, ids);
    const result = {};
    for (const n of targets) result[n.name] = evaluation.decisions[n.key]?.json ?? null;
    feelOf.set(result, Object.fromEntries(targets.map((n) => [n.name, evaluation.decisions[n.key]?.value])));
    for (const issue of evaluation.issues) {
      const text = issueText(issue);
      if (!problems2.includes(text)) problems2.push(text);
    }
    const failed = evaluation.issues.some(isFault);
    const out = { decision: name, status: "decided", result };
    if (explain === "brief") out.why = briefWhy(targets, evaluation);
    if (explain === "full") {
      out.why = briefWhy(targets, evaluation);
      out.trace = {
        decisions: closure(targets).map((d) => stepOf(d, evaluation)).filter((s) => !!s).reverse(),
        calls: evaluation.invocations.map((c) => ({ function: c.elementName, ...c.callerId && byId.get(c.callerId) ? { calledBy: byId.get(c.callerId).name } : {}, arguments: c.arguments, result: c.json ?? null }))
      };
    }
    return finish(out, failed, problems2);
  };
  const checkCase = (eng, c) => {
    const expect = isRecord2(c.expect) ? c.expect : {};
    const inputs = isRecord2(c.inputs) ? c.inputs : {};
    const keys = Object.keys(expect);
    if (!keys.length) return { name: c.name, pass: true, skipped: true };
    const mismatches = [];
    const problems2 = [];
    const compare2 = (key, actual, feel) => {
      if (!matchesExpected(expect[key], actual, feel)) mismatches.push({ decision: key, expected: expect[key], actual });
    };
    const read = eng.readInputs(inputs);
    for (const key of read.unknown) if (!elementNames.has(key)) problems2.push(`The input value "${key}" is not used: the model has no input data element with this name.`);
    for (const i of read.issues) if (i.code === "INPUT_FIELD") problems2.push(issueText(i));
    const groups = /* @__PURE__ */ new Map();
    const rest = [];
    for (const key of keys) {
      const by = decisions.find((d) => d.results.some((r) => r.name === key))?.name ?? (byName(key) ? key : void 0);
      if (by === void 0) rest.push(key);
      else groups.set(by, [...groups.get(by) ?? [], key]);
    }
    const opts = { explain: "none", allowMissing: true };
    const failWith = (decision, out, wanted2) => {
      problems2.push(...(out.problems ?? []).map((p) => `${decision}: ${p}`));
      if (!out.problems?.length) problems2.push(`${decision}: decide gives the status "${out.status}".`);
      for (const k of wanted2) mismatches.push({ decision: k, expected: expect[k], actual: `no result (${decision}: ${out.status})` });
    };
    groups: for (const [decision, wanted2] of groups) {
      const target = byName(decision);
      let given = inputs;
      if (target && asFunction(target)) {
        given = { ...inputs };
        for (const p of parametersOf(target)) {
          if (given[p.name] !== void 0 || !p.fromDecision) continue;
          const made = decideWith(eng, inputs, { ...opts, decision: p.fromDecision.name });
          if (made.status !== "decided" || !made.result) {
            failWith(p.fromDecision.name, made, wanted2);
            continue groups;
          }
          given[p.name] = made.result[p.fromDecision.name] ?? null;
          for (const k of p.fromDecision.inputs) if (!params(target).has(k)) delete given[k];
        }
      }
      const out = decideWith(eng, given, { ...opts, decision });
      if (out.status !== "decided") {
        failWith(decision, out, wanted2);
        continue;
      }
      const feel = out.result ? feelOf.get(out.result) : void 0;
      const names = Object.keys(out.result ?? {});
      for (const k of wanted2) {
        if (!names.includes(k)) mismatches.push({ decision: k, expected: expect[k], actual: `not a result of "${decision}": its results are ${names.map((n) => `"${n}"`).join(", ")}` });
        else compare2(k, out.result[k], feel?.[k]);
      }
    }
    if (rest.length) {
      const evaluation = eng.evaluate(inputs);
      for (const key of rest) {
        const own2 = eng.evaluate(inputs, [key]);
        const found = !own2.issues.some((i) => i.code === "UNKNOWN_DECISION") && key in own2.values;
        if (found) {
          const faults = own2.issues.filter(isFault).map(issueText);
          if (faults.length) {
            problems2.push(...faults.map((f) => `${key}: ${f}`));
            mismatches.push({ decision: key, expected: expect[key], actual: `no result (${key}: error)` });
          } else compare2(key, own2.values[key], feelValueOf(own2, key));
        } else if (!(key in evaluation.values)) mismatches.push({ decision: key, expected: expect[key], actual: "no such decision" });
        else compare2(key, evaluation.values[key], feelValueOf(evaluation, key));
      }
      if (mismatches.length) problems2.push(...evaluation.issues.filter((i) => i.severity === "error").map(issueText));
    }
    const pass = mismatches.length === 0 && problems2.length === 0;
    return { name: c.name, pass, ...mismatches.length ? { mismatches } : {}, ...!pass && problems2.length ? { problems: [...new Set(problems2)] } : {} };
  };
  const params = (ds) => new Set(parametersOf(ds).map((p) => p.name));
  const decider = {
    model,
    decisions,
    otherDecisions,
    info: (name) => {
      const e = byName(name);
      return e ? decisions.find((d) => d.name === e.name) ?? infoOf(e) : void 0;
    },
    inputSchema: (name) => {
      const info = decider.info(name);
      if (!info) return void 0;
      return {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        title: `The inputs of "${info.name}"`,
        type: "object",
        properties: Object.fromEntries(info.inputs.map((i) => [i.name, { ...i.schema, ...i.description && !i.schema.description ? { description: i.description } : {} }])),
        required: info.inputs.map((i) => i.name)
      };
    },
    decide: (inputs, options = {}) => {
      const eng = engineAt(options.now);
      if (typeof eng === "string") return { decision: options.decision ?? "", status: "error", problems: [eng] };
      return decideWith(eng, inputs, options);
    },
    check: (cases, now) => {
      const eng = engineAt(now);
      const out = { total: cases.length, passed: 0, failed: 0, skipped: 0, cases: [] };
      for (const c of cases) {
        const one = typeof eng === "string" ? { name: c.name, pass: false, problems: [eng] } : checkCase(eng, c);
        if (one.skipped) out.skipped++;
        else if (one.pass) out.passed++;
        else out.failed++;
        out.cases.push(one);
      }
      return out;
    }
  };
  return { decider, problems: [], ...warnings.length ? { warnings } : {} };
}

// ../wizard/src/decision/script.ts
function inputText(bytes) {
  if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}

// ../wizard/src/decision/replay.ts
var isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function equalValues(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => equalValues(value, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key) && equalValues(a[key], b[key]));
}
var texts = (v) => Array.isArray(v) && v.every((s) => typeof s === "string");
function savedRun(raw) {
  if (!isObject(raw)) return "Give one decision record as a JSON object.";
  const wizard = raw.type === "dmn-wizard:submit" && raw.version === 1;
  if (!wizard && !(raw.type === "dmn-decision-record" && raw.recordVersion === 1)) return "Give a version 1 decision record or a version 1 wizard Submit message.";
  const { decision, inputs } = raw;
  if (typeof decision !== "string" || !decision.trim() || !isObject(inputs)) return "The record needs a decision name and an inputs object.";
  if (raw.redacted || raw.redactedInputs) return "This record omits inputs. Give the complete record to replay it.";
  const about = wizard ? raw.about : raw.model;
  const status2 = wizard ? "decided" : raw.status;
  const when = wizard ? raw.completedAt : raw.now ?? raw.time;
  if (typeof when !== "string" || !when.trim()) return "The record has no time.";
  if (status2 !== "decided" && status2 !== "needs-input" && status2 !== "error") return "The record has no valid status.";
  if (!isObject(about)) return "The record has no model information.";
  const sha256 = wizard ? about.modelSha256 : about.sha256;
  const engine2 = wizard ? about.engineVersion : raw.engine;
  const imports = about.imports;
  if (imports !== void 0 && (!Array.isArray(imports) || !imports.every((i) => isObject(i) && typeof i.namespace === "string" && typeof i.sha256 === "string"))) return "The list of imports is not valid.";
  if (status2 === "decided" && (!Object.hasOwn(raw, "result") || !wizard && !isObject(raw.result))) return "The record gives no result.";
  if (status2 === "needs-input" && !texts(raw.needs)) return "The record does not list the missing inputs.";
  if (raw.allowMissing !== void 0 && typeof raw.allowMissing !== "boolean") return "The setting allowMissing must be true or false.";
  return {
    decision,
    inputs,
    status: status2,
    now: when,
    clockKnown: !wizard && typeof raw.now === "string",
    ...status2 === "decided" ? { result: wizard ? { [decision]: raw.result } : raw.result } : {},
    ...texts(raw.needs) ? { needs: raw.needs } : {},
    ...texts(raw.why) ? { why: raw.why } : {},
    ...typeof sha256 === "string" ? { sha256 } : {},
    ...typeof engine2 === "string" ? { engine: engine2 } : {},
    ...typeof raw.service === "string" ? { service: raw.service } : {},
    ...imports ? { imports } : {},
    allowMissing: !wizard && raw.allowMissing === true
  };
}
function compareRecord(record, identity, outcome) {
  const differences = [];
  if (record.sha256 !== identity.model.sha256) differences.push(record.sha256 ? "The model file changed." : "The record has no model hash.");
  const hashes = (list2) => (list2 ?? []).map((m) => JSON.stringify([m.namespace, m.sha256])).sort();
  if (!equalValues(hashes(record.imports), hashes(identity.model.imports))) differences.push("The imported models changed.");
  if (record.engine !== identity.engine) differences.push(record.engine ? "The engine version changed." : "The record has no engine version.");
  if (record.service && record.service !== identity.service) differences.push("The decision service changed.");
  if (!record.clockKnown) differences.push("The record has no evaluation clock. This run uses the completion time.");
  const same3 = record.decision === outcome.decision && record.status === outcome.status && equalValues(record.result, outcome.result) && equalValues([...record.needs ?? []].sort(), (outcome.needs ?? []).map((i) => i.name).sort());
  return { differences, same: same3 };
}

// ../wizard/src/cli-source.ts
import { existsSync as existsSync3, mkdirSync, readFileSync as readFileSync2, statSync as statSync2, writeFileSync } from "node:fs";
import { basename as basename2, dirname as dirname3, resolve as resolve3 } from "node:path";
import { deciderFor, findImportedFiles as findImportedFiles2, identityOf as identityOf2, readModelText as readModelText2, readServiceFile, readTestCases, serviceFileOf, testClock, textHash } from "./compile.mjs";
var UsageError = class extends Error {
};
function requireFile(path) {
  if (!existsSync3(path)) throw new UsageError(`The file "${path}" does not exist.`);
  if (!statSync2(path).isFile()) throw new UsageError(`"${path}" is not a file.`);
  return resolve3(path);
}
function readSource(path, options) {
  const file = requireFile(path);
  if (!/\.(dmn|xml)$/i.test(file)) throw new UsageError(`"${path}" must be a DMN file (.dmn).`);
  const dmnXml = readModelText2(file);
  const imports = findImportedFiles2(dmnXml, file);
  const sidecar = serviceFileOf(file);
  const config = sidecar ? readServiceFile(sidecar) : void 0;
  if (config && !config.file) throw new Error(config.problems.map((p) => p.message).join(" "));
  const decision = options["--decision"];
  const service = options["--service"] ?? (decision ? void 0 : config?.file?.service);
  const made = deciderFor({ dmnXml, imports, service, decisions: decision ? [decision] : void 0 });
  if (!made.decider) {
    const message = made.problems.map((p) => p.message).join(" ");
    if (made.problems.some((p) => decision && p.path === "decision" || options["--service"] && p.path === "service")) throw new UsageError(message);
    throw new Error(message);
  }
  const { model } = made.decider;
  const identity = identityOf2({
    model: { name: model.name, namespace: model.namespace, version: config?.file?.version, sha256: textHash(dmnXml) },
    imports: imports.map((i) => ({ name: i.name, namespace: i.namespace, sha256: textHash(i.text) })),
    service: service ?? (made.decider.decisions.length === 1 && made.decider.decisions[0].kind === "decision service" ? made.decider.decisions[0].name : void 0),
    engine: WIZARD_VERSION,
    builtWith: WIZARD_VERSION
  });
  const modelSource = { dmnXml, imports: imports.map((i) => i.text), decisions: made.decider.decisions.map((d) => d.name) };
  return { file, identity, modelSource, decider: made.decider, warnings: [...config?.problems ?? [], ...made.warnings].map((p) => p.message) };
}
function oneDecision(source) {
  const choices = source.decider.decisions;
  if (choices.length !== 1) throw new UsageError(`Select one decision with --decision. The choices are ${choices.map((d) => JSON.stringify(d.name)).join(", ")}.`);
  return choices[0];
}
function readSuite(file, path, optional = false) {
  const base = file.replace(/\.(dmn|xml)$/i, "");
  const tests = path ? requireFile(path) : [`${base}.tests.yaml`, `${base}.tests.yml`].find((f) => existsSync3(f));
  if (!tests && optional) return { cases: [], warnings: [] };
  if (!tests) throw new UsageError(`No tests for ${basename2(file)}. Give a test file with --tests.`);
  const read = readTestCases(readFileSync2(tests, "utf8"));
  if (read.error) throw new Error(`${tests}: ${read.error}`);
  if (!read.cases.length && !optional) throw new Error(`${tests} has no test cases.`);
  return { path: tests, cases: read.cases, now: read.now, warnings: read.warnings ?? [] };
}
function clock(value) {
  if (value === void 0) return (/* @__PURE__ */ new Date()).toISOString();
  const clock2 = testClock(value, "The evaluation time");
  if (clock2.error || !clock2.now) throw new UsageError(clock2.error ?? "Give a time with an offset.");
  return clock2.now;
}
function writeNew(path, text, end) {
  if (!path.toLowerCase().endsWith(end)) throw new UsageError(`Give a file name ending in ${end}.`);
  if (existsSync3(path)) throw new UsageError(`The output "${path}" already exists. Choose a new file.`);
  mkdirSync(dirname3(resolve3(path)), { recursive: true });
  writeFileSync(path, text, { flag: "wx", mode: 384 });
}

// ../wizard/src/decision/explore.ts
function fieldName(path) {
  return path.map((key, i) => typeof key === "number" ? `[${key + 1}]` : (i ? "." : "") + key).join("");
}
function fieldsOf(facts) {
  const fields = [];
  function visit(value, path) {
    if (path.length > 32) return;
    if (path.length) fields.push({ name: fieldName(path), path, value });
    if (Array.isArray(value)) value.forEach((v, i) => visit(v, [...path, i]));
    else if (isObject(value)) for (const [k, v] of Object.entries(value)) visit(v, [...path, k]);
  }
  visit(facts, []);
  return fields;
}
function fieldOf(facts, name) {
  const found = fieldsOf(facts).filter((f) => f.name === name);
  if (!found.length) throw new Error(`The case has no field "${name}".`);
  if (found.length > 1) throw new Error(`Two fields have the path "${name}". Select a different field.`);
  return found[0];
}
function replaceField(facts, path, value) {
  function replace(current, at) {
    if (at === path.length) return value;
    const key = path[at];
    if (Array.isArray(current) && typeof key === "number" && Object.hasOwn(current, key)) {
      const copy = current.slice();
      copy[key] = replace(current[key], at + 1);
      return copy;
    }
    if (isObject(current) && typeof key === "string" && Object.hasOwn(current, key)) {
      return { ...current, [key]: replace(current[key], at + 1) };
    }
    throw new Error(`Check the path "${fieldName(path)}".`);
  }
  if (!path.length) throw new Error("Select one field.");
  return replace(facts, 0);
}
function firstChange(before2, after, partial = false, path = []) {
  if (before2 === after) return;
  if (Array.isArray(before2) && Array.isArray(after) || isObject(before2) && isObject(after)) {
    const keys = /* @__PURE__ */ new Set([...Object.keys(before2), ...partial && !Array.isArray(before2) ? [] : Object.keys(after)]);
    for (const k of keys) {
      const key = Array.isArray(before2) ? Number(k) : k;
      const a = Object.hasOwn(before2, k) ? before2[k] : void 0;
      const b = Object.hasOwn(after, k) ? after[k] : void 0;
      const change = firstChange(a, b, partial, [...path, key]);
      if (change) return change;
    }
    return;
  }
  return { name: fieldName(path), path, value: before2, after };
}
function canSplit(field) {
  return typeof field.value === "number" && Number.isSafeInteger(field.value) && field.value >= 2 && (typeof field.path.at(-1) === "number" || typeof field.path.at(-2) === "number");
}
function splitLine(facts, field, a, b) {
  if (!canSplit(field) || !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < 1 || a + b !== field.value) {
    throw new Error(`Give two positive whole numbers that add up to ${field.value} for "${field.name}".`);
  }
  const pos = typeof field.path.at(-1) === "number" ? field.path.length - 1 : field.path.length - 2;
  const path = field.path.slice(0, pos), index = field.path[pos];
  const rows = fieldOf(facts, fieldName(path)).value;
  const row = rows[index], column = field.path[pos + 1];
  const item = (n) => typeof column === "string" ? { ...row, [column]: n } : n;
  return replaceField(facts, path, [...rows.slice(0, index), item(a), item(b), ...rows.slice(index + 1)]);
}
var MAX_TRIALS = 5e3;
function grid(range2) {
  const { from, to, step } = range2;
  if (![from, to, step].every(Number.isFinite) || step <= 0 || from > to) throw new Error("Give a start, an end at least as large and a positive step.");
  const places = (value) => {
    const [digits, exponent = "0"] = String(value).split("e");
    return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(exponent));
  };
  const scale = 10 ** Math.max(places(from), places(to), places(step));
  const [a, b, delta] = [from, to, step].map((n) => Math.round(n * scale));
  if (![a, b, delta, b - a].every(Number.isSafeInteger) || !delta) throw new Error("Use smaller numbers or fewer decimal places.");
  const count = Math.floor((b - a) / delta) + 1;
  if (count > MAX_TRIALS) throw new Error(`Use at most ${MAX_TRIALS} trials. Increase the step or reduce the range.`);
  return Array.from({ length: count }, (_, i) => (a + i * delta) / scale);
}
function search(decider, decision, facts, now, options) {
  const { name, split, want } = options;
  const field = fieldOf(facts, name);
  if (typeof field.value !== "number") throw new Error(`"${name}" must be a number in this case.`);
  const values = grid(options);
  if (split) {
    if (!values.every((n) => canSplit({ ...field, value: n }))) throw new Error("Select a whole number in a list. Start at 2 or more.");
    if (values.reduce((sum, n) => sum + n - 1, 0) > MAX_TRIALS) throw new Error(`Use a smaller range. The limit is ${MAX_TRIALS} splits.`);
  }
  const expected = Object.keys(want ?? {});
  const results = decider.info(decision)?.results ?? [];
  if (want && (!expected.length || expected.some((n) => !results.some((r) => r.name === n)))) throw new Error(`Give a wanted result for ${results.map((r) => r.name).join(", ")}.`);
  const report = { ...options, tried: 0, changed: 0, matches: 0, errors: 0, skipped: 0 };
  const run2 = (inputs, full = false) => decideCase(decider, decision, inputs, { now, explain: full ? "full" : "none" });
  const base = split ? void 0 : run2(facts);
  for (const value of values) {
    const varied = replaceField(facts, field.path, value);
    const from = split ? varied : facts, before2 = base ?? run2(from);
    for (let a = 1; a < (split ? value : 2); a++) {
      const parts2 = split ? [a, value - a] : void 0;
      const to = parts2 ? splitLine(from, { ...field, value }, ...parts2) : varied;
      const after = run2(to);
      report.tried++;
      if (before2.status !== "decided" || after.status !== "decided") {
        if (before2.status === "error" || after.status === "error") report.errors++;
        else report.skipped++;
        const issue = before2.status === "decided" ? after : before2;
        report.exampleProblem ??= issue.problems?.[0] ?? `Missing ${issue.needs?.map((n) => n.name).join(", ")}.`;
        continue;
      }
      const changed = !equalValues(before2.result, after.result);
      if (changed) report.changed++;
      if (want ? expected.every((key) => equalValues(want[key], after.result?.[key])) : changed) {
        report.matches++;
        report.first ??= { from, to, value, parts: parts2, before: run2(from, true), after: run2(to, true) };
      }
    }
  }
  return report;
}

// ../wizard/src/decision/challenge.ts
var MAX_CHANGES = 32;
var MAX_INPUTS = 100;
function usedBy(model, names) {
  const byId = new Map(model.drgElements.map((e) => [e.id, e]));
  const ids = /* @__PURE__ */ new Set();
  const visit = (id) => {
    const e = id === void 0 ? void 0 : byId.get(id);
    if (!e || ids.has(e.id)) return;
    ids.add(e.id);
    if (e.kind === "decision") {
      e.informationRequirements.forEach((r) => visit(r.requiredDecision));
      e.knowledgeRequirements.forEach((r) => visit(r.requiredKnowledge));
    } else if (e.kind === "bkm") e.knowledgeRequirements.forEach((r) => visit(r.requiredKnowledge));
    else if (e.kind === "decisionService") [...e.outputDecisions, ...e.encapsulatedDecisions, ...e.inputDecisions].forEach(visit);
  };
  for (const e of model.drgElements) if ((e.kind === "decision" || e.kind === "decisionService") && names.includes(e.name)) visit(e.id);
  return ids;
}
function edits(model, scope) {
  const engine2 = createEngine(model);
  const changes = [];
  let decision = "";
  function inspect2(cell, rule, unary2 = false) {
    const { text } = cell;
    const tree = feelTree(engine2, text, unary2 ? "unaryTests" : "expression").node;
    function visit2(value) {
      if (Array.isArray(value)) {
        value.forEach(visit2);
        return;
      }
      if (!isObject(value)) return;
      const node = value;
      if ((node.type === "binary" || node.type === "unaryCmp") && ["<", "<=", ">", ">="].includes(node.op)) {
        const right = node.type === "binary" ? node.right : node.expr;
        const left = node.type === "binary" ? node.left : void 0;
        const number2 = (v) => v?.type === "num" || v?.type === "neg" && v.expr.type === "num";
        const constant = number2(right) ? right : number2(left) ? left : void 0;
        const start = left?.end ?? node.start;
        if (constant && text.slice(start, right.start).trim() === node.op) {
          const limit = Number(text.slice(constant.start, constant.end).replace(/\s+/g, ""));
          if (Number.isFinite(limit)) {
            const offset = text.indexOf(node.op, start);
            const opposite = node.op.length === 2 ? node.op[0] : node.op + "=";
            changes.push({ decision, rule, cell, after: text.slice(0, offset) + opposite + text.slice(offset + node.op.length), limit });
          }
        }
      }
      if (node.type === "range") {
        const number2 = (v) => v.type === "num" || v.type === "neg" && v.expr.type === "num";
        const at = (v) => Number(text.slice(v.start, v.end).replace(/\s+/g, ""));
        const open = text[node.start], close = text[node.end - 1];
        if (number2(node.low) && "[(]".includes(open) && Number.isFinite(at(node.low))) {
          const flipped = node.lowInclusive ? "(" : "[";
          changes.push({ decision, rule, cell, after: text.slice(0, node.start) + flipped + text.slice(node.start + 1), limit: at(node.low) });
        }
        if (number2(node.high) && "])[".includes(close) && Number.isFinite(at(node.high))) {
          const flipped = node.highInclusive ? ")" : "]";
          changes.push({ decision, rule, cell, after: text.slice(0, node.end - 1) + flipped + text.slice(node.end), limit: at(node.high) });
        }
      }
      for (const child of Object.values(value)) visit2(child);
    }
    visit2(tree);
  }
  function visit(x) {
    if (!x) return;
    if (x.kind === "literal") inspect2(x);
    else if (x.kind === "decisionTable") {
      x.inputs.forEach((i) => visit(i.expression));
      x.rules.forEach((r, i) => {
        r.inputEntries.forEach((cell) => inspect2(cell, i + 1, true));
        r.outputEntries.forEach((cell) => inspect2(cell, i + 1));
      });
    } else if (x.kind === "function") visit(x.body);
    else if (x.kind === "context") x.entries.forEach((e) => visit(e.expression));
    else if (x.kind === "invocation") {
      visit(x.callee);
      x.bindings.forEach((b) => visit(b.expression));
    } else if (x.kind === "list") x.items.forEach(visit);
    else if (x.kind === "relation") x.rows.forEach((r) => r.cells.forEach(visit));
    else boxedParts(x).forEach(({ part }) => visit(part.expression));
  }
  for (const e of model.drgElements) {
    if (scope && !scope.has(e.id)) continue;
    decision = e.name;
    if (e.kind === "decision") visit(e.expression);
    if (e.kind === "bkm") visit(e.encapsulatedLogic);
  }
  return changes;
}
function ask(trial, original, alternative, cases, now) {
  const examples = cases.map((c) => ({ c, fields: fieldsOf(c.inputs) })).sort((a, b) => a.fields.length - b.fields.length);
  for (const { c, fields } of examples) for (const field of fields) {
    if (typeof field.value !== "number" || field.value === trial.limit) continue;
    const inputs = replaceField(c.inputs, field.path, trial.limit);
    for (const { name, results } of original.decisions) {
      if (trial.tried >= MAX_INPUTS) return;
      trial.tried++;
      const run2 = (model) => decideCase(model, name, inputs, { now, explain: "none" });
      const a = run2(original), b = run2(alternative);
      if (a.status !== "decided" || b.status !== "decided") {
        trial.errors++;
        continue;
      }
      const result = results.find((r) => !equalValues(a.result?.[r.name], b.result?.[r.name]))?.name;
      if (!result) continue;
      trial.status = "question";
      trial.question = {
        caseName: c.name,
        field: field.name,
        inputs,
        decision: name,
        result,
        original: a.result?.[result],
        alternative: b.result?.[result]
      };
      return;
    }
  }
}
function challenge(source, cases, now, scope) {
  const made = createDecider(source);
  if (!made.decider) throw new Error(made.problems.join(" "));
  const baseline = made.decider.check(cases, now);
  if (baseline.failed || !baseline.passed) throw new Error("Run the tests and fix any failures first. At least one case needs an expected value.");
  const copy = createDecider(source).decider.model;
  const changes = edits(copy, scope?.length ? usedBy(copy, scope) : void 0);
  const trials = [];
  for (const change of changes.slice(0, MAX_CHANGES)) {
    const { decision, rule, cell, after, limit } = change;
    const before2 = cell.text;
    const trial = { decision, rule, before: before2, after, limit, status: "unknown", tried: 0, errors: 0 };
    trials.push(trial);
    try {
      cell.text = after;
      const other = createDecider({ ...source, dmnXml: serializeDmn(copy) });
      if (!other.decider) {
        trial.status = "invalid";
        trial.reason = other.problems.join(" ");
        continue;
      }
      const outcome = other.decider.check(cases, now);
      if (outcome.failed) {
        trial.status = "caught";
        trial.caughtBy = outcome.cases.filter((c) => !c.pass && !c.skipped).map((c) => c.name);
      } else ask(trial, made.decider, other.decider, cases, now);
    } catch (e) {
      trial.status = "invalid";
      trial.reason = e.message;
    } finally {
      cell.text = before2;
    }
  }
  const questions = trials.filter((t) => t.status === "question").length;
  return { now, passed: baseline.passed, skipped: baseline.skipped ?? 0, trials, questions, omitted: changes.length - trials.length };
}

// ../wizard/src/cli-explore.ts
var numberText = /^[-+]?\d+(?:\.\d+)?$/;
function number(text) {
  if (!numberText.test(text) || !Number.isFinite(Number(text))) throw new UsageError(`Give a number, not "${text}".`);
  return Number(text);
}
function assignment(raw) {
  const at = raw.indexOf("=");
  if (at <= 0 || !raw.slice(at + 1).trim()) throw new UsageError('Give the name and the value. For example, --set "quantity=12".');
  return [raw.slice(0, at).trim(), raw.slice(at + 1).trim()];
}
function json(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new UsageError(`Give a JSON value, for example 12, true or "Gold". Check ${text}.`);
  }
}
function range(text, step) {
  const parts2 = text.split("..");
  if (parts2.length !== 2) throw new UsageError('Give a range. For example, --vary "quantity=1..100".');
  const found = { from: number(parts2[0]), to: number(parts2[1]), step: number(step ?? "1") };
  if (found.step <= 0) throw new UsageError(`Give a positive step, not ${found.step}.`);
  if (found.from > found.to) throw new UsageError(`Give the smaller number first. For example, --vary "quantity=${found.to}..${found.from}".`);
  return found;
}
function wanted(value, results) {
  if (results.length === 1) {
    const [only] = results;
    return isObject(value) && Object.keys(value).length === 1 && Object.hasOwn(value, only) ? value : { [only]: value };
  }
  return isObject(value) ? value : void 0;
}
function asUsage(run2) {
  try {
    return run2();
  } catch (e) {
    throw e instanceof UsageError ? e : new UsageError(e.message);
  }
}
function changedText(before2, after, width = 120) {
  const a = before2.split("\n"), b = after.split("\n");
  if (a.length === 1 && before2.length <= width) return `${before2} \u2192 ${after}`;
  const line = Math.max(0, a.findIndex((text, i) => text !== b[i]));
  const [x, y] = [a[line] ?? "", b[line] ?? ""];
  let at = 0;
  while (at < x.length && x[at] === y[at]) at++;
  const start = Math.max(0, at - Math.floor(width / 2));
  const cut = (text) => {
    const part = text.slice(start, start + width).trim();
    return (start > 0 ? "\u2026" : "") + part + (start + width < text.trimEnd().length ? "\u2026" : "");
  };
  return `${a.length > 1 ? `line ${line + 1}: ` : ""}${cut(x)} \u2192 ${cut(y)}`;
}
function explore(source, options, given, io) {
  const info = oneDecision(source);
  const vary = options["--vary"], split = options["--split"], reverse = options["--reverse"];
  const { now } = given;
  let inputs = given.inputs;
  if (options["--set"]) {
    const [key, raw] = assignment(options["--set"]);
    inputs = asUsage(() => replaceField(inputs, fieldOf(inputs, key).path, json(raw)));
  }
  if (!vary && !split && !reverse && !options["--set"]) throw new UsageError("Select a change with --vary, --set, --split or --reverse.");
  if (!vary && (options["--step"] || options["--want"])) throw new UsageError("Use --step and --want with --vary.");
  if (reverse && (vary || split)) throw new UsageError("Use --reverse on its own or with --set.");
  const metadata = { decision: info.name, now, case: given.name, warnings: source.warnings };
  if (!options["--json"]) for (const warning of source.warnings) io.err(warning);
  if (vary) {
    const [name, values] = assignment(vary);
    if (split && split !== name) throw new UsageError("For a range of splits give the name of the varied field after --split, with no values.");
    const expected = options["--want"];
    const value = expected ? json(expected) : void 0;
    const want = !expected ? void 0 : wanted(value, info.results.map((r) => r.name));
    if (expected && !want) throw new UsageError("This service has more than one result. Give a JSON object with the result names.");
    const report = asUsage(() => search(source.decider, info.name, inputs, now, { name, ...range(values, options["--step"]), split: !!split, want }));
    if (options["--json"]) io.out(JSON.stringify({ ...metadata, report }, null, 2));
    else {
      const first = report.first;
      io.out([
        `${info.name} \xB7 ${given.name ?? "inputs"} \xB7 ${now}`,
        `${name} = ${report.from}..${report.to}, step ${report.step}${split ? " \xB7 all ordered splits" : ""}. Other fields stay fixed.`,
        `${report.tried} tried, ${report.changed} changed, ${report.errors} errors, ${report.skipped} skipped.`,
        ...want ? [`${report.matches} gave ${JSON.stringify(want)}.`] : [],
        ...first ? [
          `First match in the cases checked: ${name} = ${first.value}${first.parts ? " \u2192 " + first.parts.join(" + ") : ""}`,
          `${JSON.stringify(first.before.result)} \u2192 ${JSON.stringify(first.after.result)}`
        ] : ["No match in the cases checked."],
        ...report.exampleProblem ? [report.exampleProblem] : []
      ].join("\n"));
    }
    return report.errors || report.skipped ? 1 : 0;
  }
  const from = split || reverse ? inputs : given.inputs;
  if (split) {
    const [key, parts2] = assignment(split);
    const numbers2 = parts2.split("+").map(number);
    if (numbers2.length !== 2) throw new UsageError('Give a split in two parts. For example, --split "Basket[1].quantity=6+6".');
    inputs = asUsage(() => splitLine(inputs, fieldOf(inputs, key), numbers2[0], numbers2[1]));
  } else if (reverse) {
    const field = asUsage(() => fieldOf(inputs, reverse));
    if (!Array.isArray(field.value)) throw new UsageError(`"${reverse}" must be a list.`);
    inputs = replaceField(inputs, field.path, field.value.slice().reverse());
  }
  const run2 = (facts) => decideCase(source.decider, info.name, facts, { now, explain: "full" });
  const before2 = run2(from), after = run2(inputs);
  const difference = firstChange(before2.result, after.result);
  const ok = before2.status === "decided" && after.status === "decided";
  if (options["--json"]) io.out(JSON.stringify({ ...metadata, from, to: inputs, before: before2, after, difference }, null, 2));
  else io.out([
    `${info.name} \xB7 ${given.name ?? "inputs"} \xB7 ${now}`,
    !ok ? "Incomplete comparison" : difference ? `First difference: ${difference.name}` : "Same result",
    ...[before2, after].flatMap((run3, i) => [`${i ? "After" : "Before"}  ${JSON.stringify(run3.result ?? run3.needs ?? run3.status)}`, ...run3.why ?? [], ...run3.problems ?? []])
  ].join("\n"));
  return ok ? 0 : 1;
}
function defaultExample(source, options) {
  const suite = readSuite(source.file, options["--tests"], true);
  const info = oneDecision(source);
  const now = clock(options["--now"] ?? suite.now);
  source.warnings.push(...suite.warnings);
  const example2 = suite.cases.find((c) => decideCase(source.decider, info.name, c.inputs, { now, explain: "none" }).status === "decided");
  if (example2) return { inputs: example2.inputs, now, name: example2.name };
  if (info.inputs.length === 1 && options["--vary"]) {
    const [key, values] = assignment(options["--vary"]);
    if (info.inputs[0].name === key) return { inputs: { [key]: range(values).from }, now };
  }
  throw new UsageError("Give a starting case with --case or --input.");
}
function testLimits(file, options, io, asJson) {
  try {
    const source = readSource(file, options);
    const tests = readSuite(source.file, options["--tests"]);
    const scope = options["--decision"] || options["--service"] ? source.modelSource.decisions : void 0;
    const result = challenge(source.modelSource, tests.cases, clock(options["--now"] ?? tests.now), scope);
    const warnings = [...source.warnings, ...tests.warnings];
    const ok = !result.questions && !result.omitted && !result.trials.some((t) => t.status === "invalid");
    if (asJson) io.out(JSON.stringify({ ok, ...result, warnings }, null, 2));
    else {
      warnings.forEach((s) => io.err(s));
      const lines = [`${result.passed} tests passed, ${result.skipped} skipped. ${result.trials.length} changes tried, ${result.omitted} omitted.`];
      for (const t of result.trials) {
        const q = t.question;
        lines.push(`${t.status.toUpperCase()}  ${t.decision}${t.rule ? " rule " + t.rule : ""}: ${changedText(t.before, t.after)}`);
        if (q) lines.push(`  In "${q.caseName}", set ${q.field} to ${t.limit}. What should ${q.result} be?`);
        else if (t.caughtBy) lines.push(`  Caught by ${t.caughtBy.join(", ")}.`);
        else lines.push("  " + (t.reason ?? `No example found in ${t.tried} attempts (${t.errors} incomplete).`));
      }
      lines.push(`${result.questions} questions. A change without an example can still matter.`);
      io.out(lines.join("\n"));
    }
    return ok ? 0 : 1;
  } catch (e) {
    const message = e.message;
    if (asJson) io.out(JSON.stringify({ ok: false, problems: [message] }));
    else io.err(message);
    return e instanceof UsageError ? 2 : 1;
  }
}

// ../wizard/src/decision/batch.ts
import { createHash } from "node:crypto";
var isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var signatureOf = (info) => ({
  inputs: info.inputs.map((i) => ({ name: i.name, ...i.type ? { type: i.type } : {}, schema: schemaHash(i.schema), ...i.fromDecision ? { fromDecision: i.fromDecision.name } : {} })),
  results: info.results.map((r) => ({ name: r.name, ...r.type ? { type: r.type } : {}, schema: schemaHash(r.schema) }))
});
var FEEL_RULE = /(?:Allowed values|Constraint): .*? \(FEEL unary tests\)\./g;
function shapeOf(schema, depth = 0) {
  if (depth > 30) return null;
  if (Array.isArray(schema)) return schema.map((x) => shapeOf(x, depth + 1));
  if (!isMap(schema)) return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "description") {
      const rules = typeof v === "string" ? v.match(FEEL_RULE) ?? [] : [];
      if (rules.length) out.feel = rules;
    } else if (k === "required" || k === "enum") out[k] = Array.isArray(v) ? v.map((x) => canonical(x)).sort() : v;
    else if (k !== "title" && k !== "examples" && k !== "$comment") out[k] = k === "properties" && isMap(v) ? Object.fromEntries(Object.entries(v).map(([f, x]) => [f, shapeOf(x, depth + 1)])) : shapeOf(v, depth + 1);
  }
  return out;
}
var schemaHash = (schema) => createHash("sha256").update(canonical(shapeOf(schema))).digest("hex").slice(0, 16);
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isMap(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}
function compareSignatures(before2, after) {
  const diff = (a, b) => ({
    added: b.filter((x) => !a.some((y) => y.name === x.name)).map((x) => x.name),
    removed: a.filter((x) => !b.some((y) => y.name === x.name)).map((x) => x.name),
    // a changed type: another name, or the same name with other fields or allowed values (another schema)
    changed: a.flatMap((x) => {
      const y = b.find((z) => z.name === x.name);
      return y && ((y.type ?? "") !== (x.type ?? "") || (y.schema ?? "") !== (x.schema ?? "")) ? [{ name: x.name, ...x.type ? { before: x.type } : {}, ...y.type ? { after: y.type } : {} }] : [];
    })
  });
  const inputs = diff(before2.signature.inputs, after.signature.inputs);
  const results = diff(before2.signature.results, after.signature.results);
  const compatibility = {
    same: false,
    ...before2.decision !== after.decision ? { decision: { before: before2.decision, after: after.decision } } : {},
    inputsAdded: inputs.added,
    inputsRemoved: inputs.removed,
    inputsChanged: inputs.changed,
    resultsAdded: results.added,
    resultsRemoved: results.removed,
    resultsChanged: results.changed
  };
  compatibility.same = !compatibility.decision && ![inputs.added, inputs.removed, inputs.changed, results.added, results.removed, results.changed].some((l) => l.length);
  return compatibility;
}

// ../wizard/src/cli-diff.ts
function changedTests(before2, after) {
  const changes = [];
  if (before2.now !== after.now) changes.push("The test clock changed.");
  const group = (suite, key) => suite.cases.filter((c) => c.name === key);
  for (const name of new Set([...before2.cases, ...after.cases].map((c) => c.name))) {
    const a = group(before2, name), b = group(after, name);
    if (!a.length) changes.push(`${name} was added.`);
    else if (!b.length) changes.push(`${name} was removed.`);
    else {
      if (!equalValues(a.map((c) => c.inputs), b.map((c) => c.inputs))) changes.push(`${name} has different inputs.`);
      if (!equalValues(a.map((c) => c.expect), b.map((c) => c.expect))) changes.push(`${name} has different expectations.`);
    }
  }
  return changes;
}
function firstDifference(a, b) {
  if (a.status !== b.status) return `${a.status} \u2192 ${b.status}`;
  const before2 = a.trace?.decisions ?? [];
  const after = b.trace?.decisions ?? [];
  const step = after.find((d) => !equalValues(d.value, before2.find((x) => x.decision === d.decision)?.value));
  return step ? `${step.decision}${step.rules?.length ? ` (rules ${step.rules.join(", ")})` : ""}` : b.decision;
}
function summary(outcome) {
  return { status: outcome.status, result: outcome.result, needs: outcome.needs?.map((n) => n.name).sort() };
}
function compare(before2, after, options) {
  const left = readSource(before2, options), right = readSource(after, options);
  const old = readSuite(left.file, options["--tests"]);
  const next = options["--tests"] ? void 0 : readSuite(right.file, void 0, true);
  const now = clock(options["--now"] ?? old.now);
  const tests = next ? changedTests(old, next) : [];
  const original = left.decider.decisions, proposed = right.decider.decisions;
  const removed = original.filter((d) => !proposed.some((e) => d.name === e.name)).map((d) => d.name);
  const added = proposed.filter((d) => !original.some((e) => d.name === e.name)).map((d) => d.name);
  const contract = (d) => ({ decision: d.name, signature: signatureOf(d) });
  const compared = original.flatMap((d) => {
    const match = proposed.find((other) => other.name === d.name) ?? (original.length === 1 && proposed.length === 1 ? proposed[0] : void 0);
    if (!match) return [];
    const signature = compareSignatures(contract(d), contract(match));
    const changes = [];
    const incomplete = [];
    for (const [index, c] of old.cases.entries()) {
      const run2 = { now, explain: "full", allowMissing: true };
      const a = decideCase(left.decider, d.name, c.inputs, run2);
      const b = decideCase(right.decider, match.name, c.inputs, run2);
      const place = { name: c.name, number: index + 1 };
      if (a.status !== "decided" || b.status !== "decided") incomplete.push({
        ...place,
        before: { ...summary(a), problems: a.problems },
        after: { ...summary(b), problems: b.problems }
      });
      if (!equalValues(summary(a), summary(b))) changes.push({ ...place, step: firstDifference(a, b), before: summary(a), after: summary(b) });
    }
    return [{ decision: d.name, signature, changes, incomplete }];
  });
  const ok = !removed.length && !added.length && !tests.length && compared.length > 0 && compared.every((r) => r.signature.same && !r.changes.length && !r.incomplete.length);
  return {
    ok,
    now,
    before: left.identity,
    after: right.identity,
    cases: old.cases.length,
    removed,
    added,
    tests,
    compared,
    warnings: [...left.warnings, ...right.warnings, ...old.warnings, ...next?.warnings ?? []]
  };
}
var escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function sections(r) {
  const parts2 = [
    { title: "Models", lines: [
      `Before  ${r.before.model.name} \xB7 ${r.before.model.sha256}`,
      `After   ${r.after.model.name} \xB7 ${r.after.model.sha256}`,
      `${r.cases} original cases at ${r.now}`,
      ...r.added.map((s) => `Added ${s}`),
      ...r.removed.map((s) => `Removed ${s}`)
    ] }
  ];
  if (r.tests.length) parts2.push({ title: "Changes to the test file", lines: r.tests });
  if (r.warnings.length) parts2.push({ title: "Warnings", lines: r.warnings });
  for (const d of r.compared) {
    const lines = [`${d.changes.length} changed \xB7 ${d.incomplete.length} incomplete`];
    if (!d.signature.same) lines.push(`Service interface: ${JSON.stringify(d.signature)}`);
    const groups = /* @__PURE__ */ new Map();
    for (const c of d.changes) {
      if (!groups.has(c.step)) groups.set(c.step, []);
      groups.get(c.step).push(c);
    }
    for (const [step, list2] of groups) {
      lines.push("", `${step} \xB7 ${list2.length} changed`);
      for (const c of list2) lines.push(`${c.number}. ${c.name}
   ${JSON.stringify(c.before.result ?? c.before)} \u2192 ${JSON.stringify(c.after.result ?? c.after)}`);
    }
    for (const c of d.incomplete) lines.push(`Incomplete: ${c.name}
   ${JSON.stringify(c.before)} \u2192 ${JSON.stringify(c.after)}`);
    parts2.push({ title: d.decision, lines });
  }
  return parts2;
}
function html(r) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Decision changes</title><style>
body{max-width:64rem;margin:3rem auto;padding:0 1rem;font:16px/1.5 system-ui;color:#182f43;overflow-wrap:anywhere}
h1{font-size:1.75rem}h2{font-size:1.1rem;border-top:1px solid #c0ccd6;padding-top:1rem;break-after:avoid}
pre{font:14px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
</style><h1>${r.ok ? "No differences in the cases checked" : "Review the differences and incomplete cases"}</h1>
${sections(r).map((s) => `<h2>${escape(s.title)}</h2><pre>${escape(s.lines.join("\n"))}</pre>`).join("\n")}</html>
`;
}
function diffModels(before2, after, options, io) {
  const report = compare(before2, after, options);
  if (options["--html"]) writeNew(options["--html"], html(report), ".html");
  io.out(options["--json"] ? JSON.stringify(report, null, 2) : sections(report).map((s) => [s.title, ...s.lines].join("\n")).join("\n\n"));
  return report.ok ? 0 : 1;
}

// ../wizard/src/cli-decide.ts
var selection = ["--decision", "--service", "--json"];
var caseOptions = [...selection, "--input", "--case", "--tests", "--now", "--allow-missing", "--record"];
var allowed = {
  inspect: [...selection, "--example", "--tests"],
  decide: [...caseOptions, "--explain"],
  explain: caseOptions,
  explore: [...selection, "--case", "--input", "--tests", "--now", "--set", "--split", "--vary", "--reverse", "--step", "--want"],
  replay: ["--record", "--json", "--original"],
  diff: [...selection, "--tests", "--now", "--html"]
};
var SOURCE_COMMANDS = Object.keys(allowed);
var flags = ["--json", "--example", "--allow-missing"];
function parse(command, args) {
  const files = [];
  const options = /* @__PURE__ */ Object.create(null);
  let rest = false;
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (rest || !value.startsWith("-")) {
      files.push(value);
      continue;
    }
    if (value === "--") {
      rest = true;
      continue;
    }
    const at = value.indexOf("=");
    const key = at < 0 ? value : value.slice(0, at);
    if (!allowed[command].includes(key)) throw new UsageError(`Unknown option "${key}" for ${command}.`);
    if (Object.hasOwn(options, key)) throw new UsageError(`Give ${key} only once.`);
    if (flags.includes(key)) {
      if (at >= 0) throw new UsageError(`${key} takes no value.`);
      options[key] = "true";
    } else {
      const arg = at < 0 ? args[++i] : value.slice(at + 1);
      if (!arg?.trim() || at < 0 && /^--/.test(arg)) throw new UsageError(`${key} needs a value.`);
      options[key] = arg;
    }
  }
  if (command === "diff") {
    if (files.length !== 2) throw new UsageError('Give the two models. Try "dmn diff before.dmn after.dmn".');
  } else if (files.length !== 1) {
    throw new UsageError(files.length ? "Give one model. Put --input before the inputs file." : "Give a DMN file.");
  }
  if (options["--service"] && options["--decision"]) throw new UsageError("Give --decision or --service, not both.");
  if (options["--tests"] && !options["--case"] && !["inspect", "diff", "explore"].includes(command)) throw new UsageError("Use --tests with --case.");
  return { files, options };
}
function readJson(path, io, record = false) {
  const text = path === "-" ? io.stdin?.() ?? inputText(readFileSync3(0)) : inputText(readFileSync3(requireFile(path)));
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    const help = record ? "Give one record. From an APM file, select one line and pass it with --record -." : "Give one JSON object.";
    throw new UsageError(`Invalid JSON in ${path === "-" ? "standard input" : path}. ${help}`);
  }
}
function example(source, info, tests) {
  const suite = readSuite(source.file, tests, true);
  source.warnings.push(...suite.warnings);
  const names = new Set(info.results.map((r) => r.name));
  const order = (c) => Number(Object.keys(c.expect).some((n) => names.has(n)));
  const now = clock(suite.now);
  for (const c of [...suite.cases].sort((a, b) => order(b) - order(a))) {
    if (decideCase(source.decider, info.name, c.inputs, { now, explain: "none" }).status === "decided") return { name: c.name, inputs: c.inputs };
  }
  return { inputs: Object.fromEntries(info.inputs.map((i) => [i.name, null])) };
}
function inspect(source, options, io) {
  const { identity, decider } = source;
  const sample = options["--example"] ? example(source, oneDecision(source), options["--tests"]) : void 0;
  const data = { ...identity, decisions: decider.decisions, otherDecisions: decider.otherDecisions, example: sample, warnings: source.warnings };
  if (options["--json"]) io.out(JSON.stringify(data, null, 2));
  else {
    const fields = (items) => items.map((i) => `${i.name}${i.type ? ` (${i.type})` : ""}`).join(", ") || "none";
    const lines = [`${identity.model.name}  \xB7  ${identity.model.sha256.slice(0, 12)}`];
    for (const d of decider.decisions) {
      lines.push("", `${d.name} (${d.kind})`, `  Inputs: ${fields(d.inputs)}`, `  Results: ${fields(d.results)}`);
      for (const i of d.inputs) if (i.fromDecision) lines.push(`  ${i.name} can come from ${i.fromDecision.inputs.join(", ")}.`);
    }
    if (decider.otherDecisions.length) lines.push("", `Other decisions: ${decider.otherDecisions.join(", ")}.`);
    if (sample) lines.push("", sample.name ? `Example from "${sample.name}"` : "Template. Replace the null values with your inputs.", JSON.stringify(sample.inputs, null, 2));
    io.out(lines.join("\n"));
    for (const warning of source.warnings) io.err(warning);
  }
  return 0;
}
function outcomeLines(outcome) {
  const lines = [`${outcome.decision} \xB7 ${outcome.status}`];
  for (const [k, v] of Object.entries(outcome.result ?? {})) lines.push(`  ${k} = ${JSON.stringify(v)}`);
  if (outcome.needs?.length) lines.push(`Give a value for ${outcome.needs.map((n) => n.name).join(", ")}.`);
  if (outcome.why?.length) lines.push("", ...outcome.why);
  if (outcome.trace) {
    lines.push("", "Steps");
    for (const d of outcome.trace.decisions) {
      lines.push(`  ${d.decision} = ${JSON.stringify(d.value)}${d.rules?.length ? ` (rules ${d.rules.join(", ")})` : ""}`);
      for (const note of d.notes ?? []) lines.push(`    ${note}`);
    }
    for (const c of outcome.trace.calls) lines.push(`  ${c.function}(${JSON.stringify(c.arguments)}) = ${JSON.stringify(c.result)}`);
  }
  return [...lines, ...outcome.problems ?? []];
}
function inputCase(source, options, io) {
  const name = options["--case"], path = options["--input"];
  if (name && path) throw new UsageError("Give --input or --case, not both.");
  if (name) {
    const tests = readSuite(source.file, options["--tests"]);
    const found = tests.cases.filter((c) => c.name === name);
    if (found.length > 1) {
      const rows = tests.cases.flatMap((c, i) => c.name === name ? [i + 1] : []);
      throw new UsageError(`Cases ${rows.join(", ")} are named "${name}". Give each case a different name.`);
    }
    if (!found.length) throw new UsageError(`No case named "${name}". Cases include ${tests.cases.slice(0, 6).map((c) => JSON.stringify(c.name)).join(", ")}.`);
    source.warnings.push(...tests.warnings);
    return { inputs: found[0].inputs, now: clock(options["--now"] ?? tests.now) };
  }
  if (!path) throw new UsageError(`Give --input inputs.json, --input - or --case "name". Try "dmn inspect ${basename3(source.file)}".`);
  const inputs = readJson(path, io);
  if (!isObject(inputs)) throw new UsageError("Give one JSON object with the input names and values.");
  return { inputs, now: clock(options["--now"]) };
}
function decide(command, source, options, io) {
  const info = oneDecision(source);
  const explain = command === "explain" ? "full" : options["--explain"] ?? "brief";
  if (explain !== "none" && explain !== "brief" && explain !== "full") throw new UsageError("--explain takes none, brief or full.");
  const { inputs, now } = inputCase(source, options, io);
  const allowMissing = !!options["--allow-missing"];
  const record = options["--record"];
  const result = decideCase(source.decider, info.name, inputs, { now, allowMissing, explain: record && explain === "none" ? "brief" : explain });
  if (record) {
    const data = {
      type: "dmn-decision-record",
      recordVersion: 1,
      id: randomUUID(),
      time: (/* @__PURE__ */ new Date()).toISOString(),
      ...source.identity,
      now,
      inputs,
      allowMissing,
      ...result,
      needs: result.needs?.map((n) => n.name)
    };
    writeNew(record, JSON.stringify(data, null, 2) + "\n", ".json");
  }
  if (explain === "none") delete result.why;
  if (options["--json"]) io.out(JSON.stringify({ ...result, now, warnings: source.warnings }, null, 2));
  else {
    for (const warning of source.warnings) io.err(warning);
    io.out(outcomeLines(result).join("\n"));
  }
  return result.status === "decided" ? 0 : result.status === "needs-input" ? 4 : 1;
}
function replay(file, options, io) {
  const path = options["--record"];
  if (!path) throw new UsageError("Give --record and the file with the decision record.");
  const saved = savedRun(readJson(path, io, true));
  if (typeof saved === "string") throw new UsageError(saved);
  const now = clock(saved.now);
  const run2 = (model) => {
    const source = readSource(model, { "--decision": saved.decision });
    const answer = decideCase(source.decider, saved.decision, saved.inputs, { now, allowMissing: saved.allowMissing, explain: "full" });
    return { ...compareRecord(saved, source.identity, answer), identity: source.identity, answer, warnings: source.warnings };
  };
  const original = options["--original"] ? run2(options["--original"]) : void 0;
  const current = run2(file);
  const verified = (r) => r.same && !r.differences.length && r.answer.status === "decided";
  const ok = original ? verified(original) && current.same && current.answer.status === "decided" : verified(current);
  const previous = { decision: saved.decision, status: saved.status, result: saved.result, needs: saved.needs, why: saved.why };
  if (options["--json"]) io.out(JSON.stringify({ ok, now, previous, original, current }, null, 2));
  else {
    const describe2 = (name, r) => [
      "",
      `${name} \xB7 ${r.same ? "same answer" : "different answer"}`,
      ...r.differences,
      ...r.warnings,
      ...outcomeLines(r.answer)
    ];
    io.out([
      `Recorded at ${now} \xB7 ${saved.status}`,
      JSON.stringify(previous.result ?? previous.needs ?? null),
      ...saved.why ?? [],
      ...original ? describe2("Original", original) : [],
      ...describe2("Current", current)
    ].join("\n"));
  }
  return ok ? 0 : 1;
}
function runSource(command, args, io) {
  try {
    const { files, options } = parse(command, args);
    if (command === "diff") return diffModels(files[0], files[1], options, io);
    if (command === "replay") return replay(files[0], options, io);
    const source = readSource(files[0], options);
    if (command === "inspect") return inspect(source, options, io);
    if (command === "explore") {
      const given = options["--case"] || options["--input"] ? { ...inputCase(source, options, io), name: options["--case"] } : defaultExample(source, options);
      return explore(source, options, given, io);
    }
    return decide(command, source, options, io);
  } catch (e) {
    const message = e.message.split("\n")[0];
    const examples = {
      inspect: "inspect model.dmn",
      decide: "decide model.dmn --input case.json",
      explain: 'explain model.dmn --case "Large order"',
      replay: "replay model.dmn --record decision.json",
      diff: "diff before.dmn after.dmn",
      explore: 'explore model.dmn --vary "quantity=1..100"'
    };
    const hint = `Try 'dmn ${examples[command]}'. Run "dmn help ${command}" for the options.`;
    if (args.slice(0, args.includes("--") ? args.indexOf("--") : args.length).includes("--json")) io.out(JSON.stringify({ status: "error", problems: [message], hint }));
    else io.err(`${message}
${hint}`);
    return e instanceof UsageError ? 2 : 1;
  }
}

// ../wizard/src/cli-watch.ts
import { statSync as statSync3 } from "node:fs";
import { resolve as resolve4 } from "node:path";
import { testModel, textReport } from "./compile.mjs";
function fingerprint(files) {
  return files.map((name) => {
    try {
      const s = statSync3(name, { bigint: true });
      return `${s.ino}:${s.mtimeNs}:${s.ctimeNs}:${s.size}`;
    } catch {
      return "-";
    }
  }).join("|");
}
function status(result) {
  return new Map((result.outcome?.cases ?? []).map((c, i) => [`${i + 1}. ${c.name}`, c.skipped ? "SKIP" : c.pass ? "PASS" : "FAIL"]));
}
function watchTests(input, io, signal, delay = 400) {
  const base = input.dmnPath.replace(/\.(dmn|xml)$/i, "");
  const fixed = [input.dmnPath, ...[".tests.yaml", ".tests.yml", ".service.yaml", ".service.yml"].map((suffix) => base + suffix)];
  if (input.testsPath) fixed.push(input.testsPath);
  let files = fixed, previous = "", last, code = 1;
  let missing = false;
  function refresh() {
    files = [.../* @__PURE__ */ new Set([...fixed, ...modelInputs(resolve4(input.dmnPath))])];
    previous = fingerprint(files);
  }
  function run2() {
    refresh();
    let result;
    try {
      result = testModel(input);
    } catch (e) {
      result = { ok: false, problems: [{ severity: "error", path: "", message: e.message }] };
    }
    code = result.ok ? 0 : 1;
    for (const p of result.problems) io.err(p.message);
    if (!result.outcome) {
      io.err("The tests did not run. Waiting for a change.");
      missing = true;
      return;
    }
    missing = false;
    const before2 = status(last ?? { ok: false, problems: [] }), after = status(result);
    if (!last) io.out(textReport(result));
    else {
      const lines = [...after].filter(([name, value]) => before2.get(name) !== value).map(([name, value]) => `${value}  ${name}`);
      for (const name of before2.keys()) if (!after.has(name)) lines.push(`REMOVED  ${name}`);
      io.out([...lines, `${result.outcome.passed} passed, ${result.outcome.failed} failed, ${result.outcome.skipped ?? 0} skipped.`].join("\n"));
    }
    last = result;
  }
  return new Promise((done) => {
    run2();
    io.err("Watching the model, imports, service and tests. Press Ctrl+C to stop.");
    const timer = setInterval(() => {
      if (previous !== fingerprint(files)) run2();
      else if (missing) {
        const dependencies = modelInputs(resolve4(input.dmnPath));
        if (dependencies.some((name) => !files.includes(name))) run2();
      }
    }, delay);
    function stop() {
      clearInterval(timer);
      process.removeListener("SIGINT", stop);
      process.removeListener("SIGTERM", stop);
      signal?.removeEventListener("abort", stop);
      done(code);
    }
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
  });
}

// ../wizard/src/cli-prove.ts
import { spawn, spawnSync } from "node:child_process";
import { existsSync as existsSync4, mkdirSync as mkdirSync2, mkdtempSync, readdirSync as readdirSync2, readFileSync as readFileSync4, rmSync, statSync as statSync4, writeFileSync as writeFileSync2 } from "node:fs";
import { availableParallelism, homedir, tmpdir } from "node:os";
import { basename as basename4, dirname as dirname4, isAbsolute as isAbsolute2, join, relative as relative2, resolve as resolve5 } from "node:path";

// ../wizard/src/prove.ts
var LEAN_TOOLCHAIN = "leanprover/lean4:v4.36.0";
var Unsupported = class extends Error {
};
var KEYWORDS = /* @__PURE__ */ new Set(["def", "theorem", "end", "open", "in", "fun", "if", "then", "else", "do", "let", "match", "with", "where", "at", "by", "have", "show", "from", "structure", "inductive", "namespace", "section", "import", "example", "instance", "class", "deriving", "abbrev", "true", "false", "none", "some", "Type", "Prop", "Sort"]);
function leanString(s) {
  let out = '"';
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "	") out += "\\t";
    else if (ch === "\r") out += "\\r";
    else if (code < 32 || code === 127) out += `\\x${code.toString(16).padStart(2, "0")}`;
    else out += ch;
  }
  return out + '"';
}
function quotedName(s) {
  const clean = s.replace(/[«»\n\r\t]/g, " ").trim() || "_";
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(clean) && !KEYWORDS.has(clean) ? clean : `\xAB${clean}\xBB`;
}
function moduleName(id, used) {
  let base = id.replace(/[^A-Za-z0-9_]/g, "_");
  if (!/^[A-Za-z]/.test(base) || KEYWORDS.has(base)) base = `T_${base}`;
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}_${n}`;
  used.add(name.toLowerCase());
  return name;
}
var docText = (s) => s.replace(/-\//g, "- /").replace(/\/-/g, "/ -").replace(/\s+/g, " ").trim();
function decimalText(n) {
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return s.startsWith("-") ? `-${withoutExponent(s.slice(1))}` : withoutExponent(s);
}
function withoutExponent(t) {
  const m = /^(\d*)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(t);
  if (!m) return t;
  const digits = m[1] + (m[2] ?? "");
  const point = m[1].length + Number(m[3]);
  let out;
  if (point <= 0) out = `0.${"0".repeat(-point)}${digits}`;
  else if (point >= digits.length) out = digits + "0".repeat(point - digits.length);
  else out = `${digits.slice(0, point)}.${digits.slice(point)}`;
  out = out.replace(/^0+(?=\d)/, "");
  if (out.includes(".")) out = out.replace(/0+$/, "").replace(/\.$/, "");
  return out || "0";
}
function literalText(s) {
  let t = s.trim();
  const neg = t.startsWith("-");
  if (neg) t = t.slice(1).trim();
  if (t.startsWith(".")) t = `0${t}`;
  if (t.endsWith(".")) t = t.slice(0, -1);
  t = withoutExponent(t);
  return (neg ? "-" : "") + t;
}
function roundDecimal(text, up) {
  const neg = text.startsWith("-");
  const [whole, frac = ""] = text.replace(/^-/, "").split(".");
  const w = BigInt(whole || "0");
  const exact = !/[1-9]/.test(frac);
  if (exact) return neg ? -w : w;
  if (neg) return up ? -w : -(w + 1n);
  return up ? w + 1n : w;
}
var isWholeText = (text) => !/[1-9]/.test(text.split(".")[1] ?? "");
function daysFromCivil2(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function civilFromDays2(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}
function dateDays(text) {
  const m = /^(-?\d{4,})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return void 0;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return void 0;
  const days = daysFromCivil2(y, mo, d);
  const back = civilFromDays2(days);
  return back.month === mo && back.day === d ? days : void 0;
}
var dateText = (days) => {
  const c = civilFromDays2(days);
  return `${String(c.year).padStart(4, "0")}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
};
function literal2(n, text) {
  switch (n.type) {
    case "num":
      return { kind: "number", text: literalText(text.slice(n.start, n.end)) };
    case "neg":
      if (n.expr.type === "num") return { kind: "number", text: literalText(`-${text.slice(n.expr.start, n.expr.end)}`) };
      break;
    case "str":
      return { kind: "string", value: n.value };
    case "bool":
      return { kind: "boolean", value: n.value };
    case "null":
      return { kind: "null" };
    case "temporal": {
      const days = dateDays(n.value);
      if (days !== void 0) return { kind: "date", days };
      throw new Unsupported(`uses @"${n.value}". The proof works with dates, not with times or durations`);
    }
    case "call":
      if (n.fn.type === "name" && n.fn.name === "date" && n.args.length === 1 && n.args[0].type === "str") {
        const days = dateDays(n.args[0].value);
        if (days !== void 0) return { kind: "date", days };
      }
      break;
  }
  throw new Unsupported("uses other values or a calculation");
}
function testsOf(n) {
  if (n.type === "any") return void 0;
  if (n.type === "unaryTests") return { tests: n.tests, negate: n.negate };
  return { tests: [n], negate: false };
}
function literalsOf(n, text) {
  const t = testsOf(n);
  if (!t) return [];
  const out = [];
  for (const test of t.tests) {
    if (test.type === "unaryCmp") out.push(literal2(test.expr, text));
    else if (test.type === "range") out.push(literal2(test.low, text), literal2(test.high, text));
    else out.push(literal2(test, text));
  }
  return out;
}
var literalKind = (l) => l.kind === "number" ? "number" : l.kind === "string" ? "string" : l.kind === "boolean" ? "boolean" : l.kind === "date" ? "date" : void 0;
function leanValue(col, l, round) {
  switch (col.kind) {
    case "rat":
      if (l.kind === "number") return `(${l.text} : Rat)`;
      break;
    case "int":
      if (l.kind === "number") return `(${round ? roundDecimal(l.text, round === "up") : BigInt(l.text.split(".")[0])} : Int)`;
      break;
    case "date":
      if (l.kind === "date") return `(${l.days} : Int)`;
      break;
    case "string":
      if (l.kind === "string") return leanString(l.value);
      break;
    case "enum":
      if (l.kind === "string") return `.${col.ctor.get(l.value)}`;
      break;
    case "bool":
      if (l.kind === "boolean") return String(l.value);
      break;
  }
  throw new Unsupported("mixes values of different types");
}
var UNKNOWN = "<unknown>";
function oneTest(col, t, text, v) {
  const ordered = col.kind === "int" || col.kind === "rat" || col.kind === "date";
  const whole = col.kind === "int" || col.kind === "date";
  const eq = (l) => {
    if (l.kind === "null") return "false";
    if (col.kind === "enum" && l.kind === "string" && !col.ctor.has(l.value)) return "false";
    if (col.kind === "int" && l.kind === "number" && !isWholeText(l.text)) return "false";
    if (col.kind === "bool" && l.kind === "boolean") return l.value ? v : `!${v}`;
    return ordered ? `decide (${v} = ${leanValue(col, l)})` : `${v} == ${leanValue(col, l)}`;
  };
  const cmp = (op, l) => {
    if (l.kind === "null") return op === "=" ? "false" : op === "!=" ? "true" : UNKNOWN;
    if (!ordered) throw new Unsupported(`compares ${col.kind === "bool" ? "true or false" : "text"} with <, > or a range. The proof works with text only as separate values`);
    const r = (dir) => whole && l.kind === "number" ? leanValue(col, l, dir) : leanValue(col, l);
    switch (op) {
      case "<":
        return `decide (${v} < ${r("up")})`;
      case "<=":
        return `decide (${v} \u2264 ${r("down")})`;
      case ">":
        return `decide (${r("down")} < ${v})`;
      case ">=":
        return `decide (${r("up")} \u2264 ${v})`;
      case "=":
        return eq(l);
      case "!=": {
        const e = eq(l);
        return e === "false" ? "true" : `!(${e})`;
      }
    }
    throw new Unsupported(`uses the comparison ${op}`);
  };
  if (t.type === "unaryCmp") return cmp(t.op, literal2(t.expr, text));
  if (t.type === "range") {
    const low = cmp(t.lowInclusive ? ">=" : ">", literal2(t.low, text));
    const high = cmp(t.highInclusive ? "<=" : "<", literal2(t.high, text));
    if (low === UNKNOWN || high === UNKNOWN) return UNKNOWN;
    return low === "false" || high === "false" ? "false" : `(${low} && ${high})`;
  }
  return eq(literal2(t, text));
}
function cellTest(col, node, text, v) {
  const t = testsOf(node);
  if (!t) return "true";
  const all = t.tests.map((x) => oneTest(col, x, text, v));
  const parts2 = all.filter((p) => p !== "false" && p !== UNKNOWN);
  if (parts2.includes("true")) return t.negate ? "false" : "true";
  if (t.negate && all.includes(UNKNOWN)) return "false";
  const any = parts2.length === 0 ? "false" : parts2.length === 1 ? parts2[0] : `(${parts2.join(" || ")})`;
  if (!t.negate) return any;
  return any === "false" ? "true" : `!${any.startsWith("(") ? any : `(${any})`}`;
}
function onEmpty(text) {
  return evaluateUnaryTests(text, null).matches === true;
}
var KINDS_OF_TYPE = { number: ["int", "rat"], string: ["string", "enum"], boolean: ["bool"], date: ["date"] };
var NUMBER_TYPES = /* @__PURE__ */ new Set(["integer", "long", "double"]);
function typeFits(info, index, kind, calculation) {
  if (kind === "unit") return;
  const given = info.baseType?.replace(/^feel:/, "");
  const type = given && NUMBER_TYPES.has(given) ? "number" : given;
  const word = { bool: "true or false", enum: "texts", string: "texts", int: "numbers", rat: "numbers", date: "dates" }[kind];
  const name = `input column ${index + 1} ("${info.title}")`;
  if (!type || type === "Any") {
    if (info.whole && (kind === "int" || kind === "rat")) return;
    const like = { bool: "boolean", enum: "string", string: "string", int: "number", rat: "number", date: "date" }[kind];
    if (calculation)
      throw new Unsupported(
        `Input column ${index + 1} ("${info.title}") is a calculation that tests ${word}. The engine does not check the type of a calculation, so it can give values of other types. Make the calculation a decision of the type ${like}, and use that decision in the column.`
      );
    throw new Unsupported(`Input column ${index + 1} ("${info.title}") tests ${word}, but its input has no type, so it can hold values of other types. Set the type of the input to ${like}.`);
  }
  if (type === "list") throw new Unsupported(`Input column ${index + 1} ("${info.title}") holds a list. The proof works with one value in each column: a number, a text, true or false, or a date.`);
  if (!KINDS_OF_TYPE[type]) throw new Unsupported(`The type of ${name} is ${given}. The proof works with the types number, string, boolean and date.`);
  if (!KINDS_OF_TYPE[type].includes(kind)) throw new Unsupported(`The cells of ${name} test ${word}, but its type is ${given}.`);
}
function columnOf(ctx, info, index, cells) {
  const notes = [];
  const kinds = /* @__PURE__ */ new Set();
  for (const c of cells) {
    try {
      for (const l of literalsOf(c.node, c.text)) {
        const k = literalKind(l);
        if (k) kinds.add(k);
      }
    } catch (e) {
      if (e instanceof Unsupported) throw new Unsupported(`The cell "${c.text.trim()}" of input column ${index + 1} ("${info.title}") ${e.message}.`);
      throw e;
    }
  }
  const cellKinds = kinds.size;
  const plainLists = [];
  const allowedTests = [];
  const allowedTexts = [];
  for (const text of info.allowed) {
    const tree = feelTree(ctx, text, "unaryTests");
    const node = tree.node;
    const t = node && testsOf(node);
    if (!node || !t) continue;
    if (!cellKinds) continue;
    if (!t.negate && t.tests.every((x) => x.type === "str")) {
      plainLists.push(t.tests.map((x) => x.value));
      kinds.add("string");
      continue;
    }
    try {
      for (const l of literalsOf(node, text)) {
        const k = literalKind(l);
        if (k) kinds.add(k);
      }
      allowedTests.push(node);
      allowedTexts.push(text);
    } catch {
      notes.push(`The allowed values "${text.trim()}" of input column ${index + 1} ("${info.title}") are not in the proof: it is then about more values than the model allows.`);
    }
  }
  if (kinds.size > 1) throw new Unsupported(`Input column ${index + 1} ("${info.title}") mixes values of different types (${[...kinds].join(", ")}).`);
  const kindName = [...kinds][0];
  let kind;
  const col = { title: info.title, text: info.text, kind: "unit", lean: "Unit", allowedTests, allowedTexts, min0: false };
  if (kindName === void 0) kind = "unit";
  else if (kindName === "boolean") kind = "bool";
  else if (kindName === "string") kind = plainLists.length ? "enum" : "string";
  else if (kindName === "date") kind = "date";
  else kind = info.whole ? "int" : "rat";
  col.kind = kind;
  let read = feelTree(ctx, info.text, "expression").node;
  while (read?.type === "path") read = read.expr;
  typeFits(info, index, kind, read?.type !== "name");
  if (kind === "enum") {
    let values = plainLists[0];
    for (const list2 of plainLists.slice(1)) values = values.filter((v) => list2.includes(v));
    values = [...new Set(values)];
    if (!values.length) throw new Unsupported(`Input column ${index + 1} ("${info.title}") has no value that its type allows.`);
    const used = /* @__PURE__ */ new Set();
    col.ctor = /* @__PURE__ */ new Map();
    for (const v of values) {
      let name = quotedName(v);
      for (let n = 2; used.has(name); n++) name = quotedName(`${v} ${n}`);
      used.add(name);
      col.ctor.set(v, name);
    }
    col.values = values;
    col.typeName = `V${index + 1}`;
    col.lean = col.typeName;
  } else {
    col.lean = { unit: "Unit", bool: "Bool", string: "String", int: "Int", rat: "Rat", date: "Int" }[kind];
  }
  col.min0 = info.min0 && (kind === "int" || kind === "rat");
  return { col, notes };
}
function otherText(col, others) {
  let other = "(other)";
  for (let n = 0; n < 50; n++, other += "*") {
    if (others.includes(other)) continue;
    if (col.allowedTexts.every((t) => evaluateUnaryTests(t, other).matches === true)) return other;
  }
  return void 0;
}
function leanOf(col, value, empty, others) {
  const wrap2 = (s) => empty ? `some ${s.startsWith("(") ? s : `(${s})`}` : s;
  if (value === null) return empty ? "none" : col.kind === "unit" ? "()" : void 0;
  if (value === void 0) {
    if (col.kind === "unit") return wrap2("()");
    if (col.kind === "string") {
      const other = otherText(col, others);
      return other === void 0 ? void 0 : wrap2(leanString(other));
    }
    return empty ? "none" : void 0;
  }
  switch (col.kind) {
    case "unit":
      return wrap2("()");
    case "bool":
      return typeof value === "boolean" ? wrap2(String(value)) : void 0;
    case "enum":
      return typeof value === "string" && col.ctor.has(value) ? wrap2(`.${col.ctor.get(value)}`) : void 0;
    case "string":
      return typeof value === "string" ? wrap2(leanString(value)) : void 0;
    case "int":
      return typeof value === "number" && Number.isInteger(value) ? wrap2(`(${decimalText(value)} : Int)`) : void 0;
    case "rat":
      return typeof value === "number" && Number.isFinite(value) ? wrap2(`(${decimalText(value)} : Rat)`) : void 0;
    case "date": {
      const days = typeof value === "string" ? dateDays(value.slice(0, 10)) : void 0;
      return days === void 0 ? void 0 : wrap2(`(${days} : Int)`);
    }
  }
}
function samplesOf(col, literals) {
  const out = [];
  switch (col.kind) {
    case "unit":
      return [0, "x", true].map((x) => ({ lean: "()", feel: x, label: JSON.stringify(x) }));
    case "bool":
      return [true, false].map((b) => ({ lean: String(b), feel: b, label: String(b) }));
    case "enum":
      return col.values.map((v) => ({ lean: `.${col.ctor.get(v)}`, feel: v, label: JSON.stringify(v) }));
    case "string": {
      const texts2 = [...new Set(literals.flatMap((l) => l.kind === "string" ? [l.value] : []))];
      let other = "(other)";
      while (texts2.includes(other)) other += "*";
      return [...texts2, other].map((t) => ({ lean: leanString(t), feel: t, label: JSON.stringify(t) }));
    }
    case "int":
    case "date": {
      const points = /* @__PURE__ */ new Set();
      for (const l of literals) {
        if (l.kind === "number") points.add(roundDecimal(l.text, false)).add(roundDecimal(l.text, true));
        if (l.kind === "date") points.add(BigInt(l.days));
      }
      const all = /* @__PURE__ */ new Set();
      for (const p of points) [p - 1n, p, p + 1n].forEach((q) => all.add(q));
      for (const p of [...all].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)) {
        if (col.kind === "date") {
          const c = civilFromDays2(Number(p));
          out.push({ lean: `(${p} : Int)`, feel: new FeelDate(c.year, c.month, c.day), label: dateText(Number(p)) });
        } else if (p >= BigInt(Number.MIN_SAFE_INTEGER) && p <= BigInt(Number.MAX_SAFE_INTEGER)) {
          out.push({ lean: `(${p} : Int)`, feel: Number(p), label: String(p) });
        }
      }
      return out;
    }
    case "rat": {
      const texts2 = [...new Set(literals.flatMap((l) => l.kind === "number" && l.text.replace(/[-.]/g, "").replace(/^0+/, "").length <= 15 ? [l.text] : []))];
      const points = texts2.map(Number).sort((a, b) => a - b);
      const values = [];
      points.forEach((p, i) => {
        if (i === 0) values.push(p - 1);
        values.push(p);
        values.push(i + 1 < points.length ? (p + points[i + 1]) / 2 : p + 1);
      });
      for (const v of [...new Set(values)]) {
        const text = decimalText(v);
        out.push({ lean: `(${text} : Rat)`, feel: Number(text), label: text });
      }
      return out;
    }
    default:
      return out;
  }
}
var MAX_RULE_CHECKS = 200;
function anyValue(col) {
  switch (col.kind) {
    case "bool":
      return { lean: "true", feel: true, label: "true" };
    case "enum":
      return { lean: `.${col.ctor.get(col.values[0])}`, feel: col.values[0], label: JSON.stringify(col.values[0]) };
    case "string":
      return { lean: leanString("(other)"), feel: "(other)", label: '"(other)"' };
    case "date":
      return { lean: "(0 : Int)", feel: new FeelDate(1970, 1, 1), label: "1970-01-01" };
    case "int":
      return { lean: "(0 : Int)", feel: 0, label: "0" };
    case "rat":
      return { lean: "(0 : Rat)", feel: 0, label: "0" };
    default:
      return { lean: "()", feel: 0, label: "0" };
  }
}
function ruleChecks(columns, cells, samplesByColumn, empty) {
  const some = (s) => ({ ...s, lean: `some ${s.lean.startsWith("(") ? s.lean : `(${s.lean})`}` });
  const none = { lean: "none", feel: null, label: "empty" };
  const pools = columns.map((col, c) => {
    const pool = samplesByColumn[c].length ? samplesByColumn[c] : [anyValue(col)];
    return empty ? [...pool.map(some), none] : pool;
  });
  const matches = (text, value) => evaluateUnaryTests(text, value).matches === true;
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  const push = (values) => {
    const key = values.map((v) => v.lean).join("");
    if (seen.has(key) || out.length >= MAX_RULE_CHECKS) return;
    seen.add(key);
    const names = cells.flatMap((row, r) => row.every((cell, c) => matches(cell.text, values[c].feel)) ? [`R${r + 1}`] : []);
    const label = `the rules that match ${values.map((v, c) => `${columns[c].title} = ${v.label}`).join(", ")}`;
    out.push({ lean: values.map((v) => v.lean), names, label });
  };
  cells.forEach((row) => {
    const base = row.map((cell, c) => pools[c].find((s) => matches(cell.text, s.feel)) ?? pools[c][0]);
    push(base);
    row.forEach((cell, c) => {
      const miss = pools[c].find((s) => s.feel !== null && !matches(cell.text, s.feel));
      if (miss) push(base.map((v, i) => i === c ? miss : v));
      if (empty && base[c] !== none) push(base.map((v, i) => i === c ? none : v));
    });
  });
  return out;
}
function fromAnalysis(a, map = (r) => r, extra = {}) {
  const examples = [
    ...a.gaps.map((g) => ({ kind: "gap", description: g.description, input: { ...g.example, ...extra } })),
    ...a.overlaps.map((o) => ({ kind: "overlap", description: o.description, input: { ...o.example, ...extra }, rules: o.rules.map((r) => `R${map(r) + 1}`) }))
  ];
  return { status: a.status, summary: a.summary, ...a.reason ? { reason: a.reason } : {}, examples };
}
var MAX_EMPTY_SETS = 64;
function analyseWithEmpty(model, id, table, columns, options, base) {
  if (base.status === "unknown") return base;
  const n = table.inputs.length;
  const matter = columns.map((_, c) => table.rules.some((r) => (r.inputEntries[c]?.text ?? "").trim() !== "-" && (r.inputEntries[c]?.text ?? "").trim() !== ""));
  const columnsThatMatter = matter.flatMap((m, c) => m ? [c] : []);
  if (2 ** columnsThatMatter.length > MAX_EMPTY_SETS) return { status: "unknown", summary: "Cannot be checked", reason: `The check with empty values tries at most ${MAX_EMPTY_SETS} sets of empty inputs. This table needs ${2 ** columnsThatMatter.length}.`, examples: [] };
  const examples = [...base.examples];
  let unknown2;
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  const policy = table.hitPolicy;
  for (let mask = 1; mask < 2 ** columnsThatMatter.length; mask++) {
    const emptyCols = columnsThatMatter.filter((_, i) => mask & 1 << i);
    const kept = table.rules.flatMap((r, i) => emptyCols.every((c) => onEmpty(r.inputEntries[c]?.text ?? "-")) ? [i] : []);
    const extra = Object.fromEntries(emptyCols.map((c) => [columns[c].title, null]));
    if (emptyCols.length === n) {
      const outputs = new Set(kept.map((r) => table.rules[r].outputEntries.map((o) => o.text.trim()).join("")));
      if (!kept.length && !hasDefault && ["UNIQUE", "FIRST", "PRIORITY", "ANY"].includes(policy)) examples.push({ kind: "gap", description: "No rule matches when every input is empty.", input: extra });
      else if (kept.length > 1 && (policy === "UNIQUE" || policy === "ANY" && outputs.size > 1)) examples.push({ kind: "overlap", description: `Rules ${kept.map((r) => r + 1).join(", ")} match when every input is empty.`, input: extra, rules: kept.map((r) => `R${r + 1}`) });
      continue;
    }
    const copy = structuredClone(model);
    const element = copy.drgElements.find((e) => e.id === id);
    const t = element.kind === "decision" ? element.expression : element.kind === "bkm" ? element.encapsulatedLogic?.body : void 0;
    t.inputs = t.inputs.filter((_, c) => !emptyCols.includes(c));
    t.rules = kept.map((r) => ({ ...t.rules[r], inputEntries: t.rules[r].inputEntries.filter((_, c) => !emptyCols.includes(c)) }));
    if (!t.rules.length) {
      if (!hasDefault && ["UNIQUE", "FIRST", "PRIORITY", "ANY"].includes(policy)) examples.push({ kind: "gap", description: `No rule matches when ${emptyCols.map((c) => `"${columns[c].title}"`).join(" and ")} ${emptyCols.length > 1 ? "are" : "is"} empty.`, input: extra });
      continue;
    }
    const a = analyzeTable(copy, id, options);
    if (a.status === "unknown") unknown2 ??= a.reason;
    else if (a.status === "problems") {
      const part = fromAnalysis(a, (r) => kept[r], extra);
      for (const e of part.examples) examples.push({ ...e, description: `${e.description.replace(/\.$/, "")}, and ${emptyCols.map((c) => `"${columns[c].title}"`).join(" and ")} ${emptyCols.length > 1 ? "are" : "is"} empty.` });
    }
  }
  if (examples.length) {
    const gaps = examples.filter((e) => e.kind === "gap").length;
    const overlaps = examples.length - gaps;
    const count = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
    return { status: "problems", summary: [gaps ? count(gaps, "gap") : "", overlaps ? count(overlaps, "overlap") : ""].filter(Boolean).join(", ") + " with empty values", examples };
  }
  if (unknown2) return { status: "unknown", summary: "Cannot be checked", reason: unknown2, examples: [] };
  return { status: "complete", summary: `${base.summary}, also with empty values`, examples: [] };
}
function dutyOf(table) {
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  switch (table.hitPolicy) {
    case "UNIQUE":
      return hasDefault ? ["noOverlap"] : ["unique"];
    case "FIRST":
    case "PRIORITY":
      return hasDefault ? [] : ["complete"];
    case "ANY":
      return hasDefault ? ["sameOutput"] : ["complete", "sameOutput"];
    default:
      return [];
  }
}
var DUTY_TEXT = {
  unique: { prop: "Unique allowed rules", doc: "Hit policy UNIQUE: for each allowed input, exactly one rule matches." },
  complete: { prop: "Complete allowed rules", doc: "No allowed input falls through: for each allowed input, one rule or more matches." },
  noOverlap: { prop: "NoOverlap allowed rules", doc: "Hit policy UNIQUE with a default output: for each allowed input, at most one rule matches." },
  sameOutput: { prop: "NoOverlap allowed (byOutput rules outputs)", doc: "Hit policy ANY: rules that match together give the same output. (At most one output matches.)" }
};
function sameValueTexts(model, id, table, options) {
  const fixed = fixedOutputs(model, id, options) ?? [];
  const seen = [];
  const out = [];
  for (let r = 0; r < table.rules.length; r++) {
    const row = [];
    for (let k = 0; k < table.rules[r].outputEntries.length; k++) {
      const text = table.rules[r].outputEntries[k].text.trim();
      const f = fixed[r]?.[k];
      if (!f) return `Rule ${r + 1} gives the output "${text}", which is not a fixed value. For hit policy ANY, the proof compares only fixed outputs, such as 1 or "high".`;
      seen[k] ??= [];
      const same3 = seen[k].find((s) => feelEquals(s.value, f.value) === true);
      if (!same3) seen[k].push({ value: f.value, text });
      row.push(same3 ? same3.text : text);
    }
    out.push(row);
  }
  return out;
}
function tableProof(model, id, table, options, input, module) {
  const empty = !!input.empty;
  const duty = dutyOf(table);
  const head = { hitPolicy: table.hitPolicy, ...table.aggregation ? { aggregation: table.aggregation } : {}, rules: table.rules.length, columns: table.inputs.length, duty };
  const base = fromAnalysis(analyzeTable(model, id, options));
  const notTranslated = (reason, workbench2 = base) => ({ ...head, workbench: { status: workbench2.status, summary: workbench2.summary, ...workbench2.reason ? { reason: workbench2.reason } : {} }, reason, examples: [], parts: [], notes: [] });
  if (!table.inputs.length) return notTranslated("The table has no input columns.");
  if (!table.rules.length) return notTranslated("The table has no rules.");
  const outputTexts = duty.includes("sameOutput") ? sameValueTexts(model, id, table, options) : table.rules.map((rule) => rule.outputEntries.map((o) => o.text.trim()));
  if (typeof outputTexts === "string") return notTranslated(outputTexts);
  const infos = tableColumns(model, id, options);
  const ctx = createEngine(model, options);
  const cells = [];
  try {
    for (let r = 0; r < table.rules.length; r++) {
      const row = [];
      for (let c = 0; c < table.inputs.length; c++) {
        const text = table.rules[r].inputEntries[c]?.text ?? "-";
        const tree = feelTree(ctx, text, "unaryTests");
        if (!tree.node) throw new Unsupported(`Rule ${r + 1}, input column ${c + 1} has a syntax error.`);
        row.push({ node: tree.node, text });
      }
      cells.push(row);
    }
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message);
    throw e;
  }
  const columns = [];
  const notes = [];
  try {
    for (let c = 0; c < table.inputs.length; c++) {
      const made = columnOf(ctx, infos[c], c, cells.map((row) => row[c]));
      columns.push(made.col);
      notes.push(...made.notes);
    }
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message);
    throw e;
  }
  const workbench = empty ? analyseWithEmpty(model, id, table, columns, options, base) : base;
  const v = (c) => `x.c${c + 1}`;
  const test = (c, node, text) => {
    const col = columns[c];
    const plain4 = cellTest(col, node, text, empty ? "v" : v(c));
    if (!empty) return plain4;
    if (plain4 === "true" && onEmpty(text)) return "true";
    return `Feel.orNull ${onEmpty(text)} (fun ${/\bv\b/.test(plain4) ? "v" : "_"} => ${plain4}) ${v(c)}`;
  };
  let rules;
  let allowedParts;
  try {
    rules = table.rules.map((rule, r) => {
      const parts3 = cells[r].map((cell, c) => test(c, cell.node, cell.text)).filter((p) => p !== "true");
      const body = parts3.includes("false") ? "false" : parts3.join(" && ") || "true";
      const outputs = `[${outputTexts[r].map(leanString).join(", ")}]`;
      return `  \u27E8"R${r + 1}", fun ${body.includes("x.") ? "x" : "_"} => ${body}, ${outputs}\u27E9`;
    });
    allowedParts = columns.flatMap((col, c) => {
      const tests = col.allowedTests.map((node, i) => cellTest(col, node, col.allowedTexts[i], empty ? "v" : v(c)));
      if (col.min0) tests.push(`decide (${col.kind === "int" ? "(0 : Int)" : "(0 : Rat)"} \u2264 ${empty ? "v" : v(c)})`);
      const all = tests.filter((t) => t !== "true");
      if (!all.length) return [];
      return [empty ? `Feel.orNull true (fun v => ${all.join(" && ")}) ${v(c)}` : all.join(" && ")];
    });
  } catch (e) {
    if (e instanceof Unsupported) return notTranslated(e.message, workbench);
    throw e;
  }
  const lines = [];
  const parts2 = [];
  const add = (...more) => lines.push(...more.flatMap((m) => m.split("\n")));
  const element = model.drgElements.find((e) => e.id === id);
  add("import Dmn", "", "/-!");
  add(`# ${docText(element.name)}`, "");
  add(`Made by \`dmn prove\`${input.source ? ` from \`${docText(input.source)}\`` : ""}. Do not edit this file: run \`dmn prove\` again.`, "");
  add(`${element.kind === "bkm" ? "BKM" : "Decision"} "${docText(element.name)}" (\`${docText(id)}\`), hit policy ${table.hitPolicy}${table.aggregation ? ` ${table.aggregation}` : ""}, ${table.rules.length} rules.`);
  add(`The gap check of the workbench says: ${docText(workbench.summary)}${workbench.reason ? ` (${docText(workbench.reason)})` : ""}.`);
  if (empty) add("Each input can be empty (`none`): a test on an empty value matches only as the FEEL engine says.");
  add("-/", "", `namespace Proofs.${module}`, "", "open Dmn", "");
  for (const col of columns) {
    if (col.kind !== "enum") continue;
    add(`/-- The allowed values of \`${docText(col.title)}\`. -/`, `inductive ${col.typeName} where`);
    for (const value of col.values) add(`  | ${col.ctor.get(value)}`);
    add("  deriving DecidableEq, Repr", "");
  }
  add("/-- One value for each input column. -/", "structure Input where");
  columns.forEach((col, c) => {
    const kind = { unit: 'any value: every cell is "-"', bool: "true or false", enum: "one of the allowed values", string: "text", int: "a whole number", rat: "a number (exact, as a fraction)", date: "a date, as days since 1970-01-01" }[col.kind];
    add(`  /-- \`${docText(col.title)}\`: ${kind}${empty ? ", or empty" : ""} -/`, `  c${c + 1} : ${empty ? `Option ${col.lean}` : col.lean}`);
  });
  add("", "/-- The values that the model allows (the allowed values of the columns and their types). -/");
  add(allowedParts.length ? `def allowed (x : Input) : Bool :=
  ${allowedParts.join(" &&\n  ")}` : "def allowed (_ : Input) : Bool := true", "");
  add("/-- The rules: a name, the test of the input cells and the output cells (as text). -/", "def rules : List (Rule Input (List String)) := [", rules.join(",\n"), "]", "");
  if (duty.includes("sameOutput")) {
    const outputs = [...new Set(outputTexts.map((texts2) => `[${texts2.map(leanString).join(", ")}]`))];
    add("/-- The different outputs of the rules. -/", `def outputs : List (List String) := [${outputs.join(", ")}]`, "");
  }
  const finite = columns.every((col) => col.kind === "unit" || col.kind === "bool" || col.kind === "enum");
  const pattern = (col, c) => {
    const inner = col.kind === "bool" ? "_ | _" : col.kind === "enum" ? col.values.map(() => "_").join(" | ") : col.kind === "unit" ? "\u27E8\u27E9" : void 0;
    if (empty) return `_ | ${inner ? inner.includes("|") ? `(${inner})` : inner : `c${c + 1}`}`;
    return inner;
  };
  const splits = columns.flatMap((col, c) => {
    const p = pattern(col, c);
    return p ? [`rcases c${c + 1} with ${p}`] : [];
  });
  let cases = 1;
  for (const col of columns) cases *= (col.kind === "bool" ? 2 : col.kind === "enum" ? col.values.length : 1) + (empty ? 1 : 0);
  const intro = `intro \u27E8${columns.map((_, c) => `c${c + 1}`).join(", ")}\u27E9 h`;
  const examples = [];
  const startOf = () => lines.length + 1;
  if (workbench.status === "problems" && workbench.examples.length) {
    add("/-! The gaps and overlaps that the gap check found. Lean checks that each example really is one. -/", "");
    const literalsByColumn = columns.map((_, c) => cells.flatMap((row) => {
      try {
        return literalsOf(row[c].node, row[c].text);
      } catch {
        return [];
      }
    }));
    let n = 0;
    for (const ex of workbench.examples.slice(0, 6)) {
      const others = (c) => literalsByColumn[c].flatMap((l) => l.kind === "string" ? [l.value] : []);
      const values = columns.map((col, c) => leanOf(col, Object.hasOwn(ex.input, col.title) ? ex.input[col.title] : void 0, empty, others(c)));
      if (values.some((x) => x === void 0)) continue;
      n++;
      const name = `${ex.kind}_${n}`;
      const from2 = startOf();
      add(`/-- ${docText(ex.description)} -/`, `def ${name}_input : Input := \u27E8${values.join(", ")}\u27E9`);
      const claim = ex.kind === "gap" ? `hitCount rules ${name}_input = 0` : duty.includes("sameOutput") && !duty.includes("unique") ? `hitNames rules ${name}_input = [${ex.rules.map((r) => `"${r}"`).join(", ")}] \u2227 2 \u2264 hitCount (byOutput rules outputs) ${name}_input` : `hitNames rules ${name}_input = [${ex.rules.map((r) => `"${r}"`).join(", ")}]`;
      add(`theorem ${name} : allowed ${name}_input = true \u2227 ${claim} := by`, "  decide +kernel", "");
      parts2.push({ name, kind: "example", from: from2, to: lines.length });
      examples.push({ ...ex, theorem: name });
    }
  }
  if (!examples.length) {
    for (const d of duty) {
      const from2 = startOf();
      const names = `${d === "sameOutput" ? "allowed, hitCount, byOutput, rules, outputs, List.countP_cons" : "allowed, hitCount, rules, List.countP_cons"}${empty ? ", Feel.orNull" : ""}`;
      const tactic = finite ? `${splits.length ? `${splits.join(" <;> ")} <;> ` : ""}revert h <;> decide` : `${splits.length ? `${splits.join(" <;> ")} <;> ` : ""}(try simp_all [${names}]) <;> grind (splits := 100)`;
      add(`/-- ${DUTY_TEXT[d].doc} -/`, `theorem ${d} : ${DUTY_TEXT[d].prop} := by`, `  ${intro}`, `  ${tactic}`, "");
      parts2.push({ name: d, kind: "duty", from: from2, to: lines.length });
    }
  }
  const from = startOf();
  add("/-! Translation check: for each cell, Lean gives the same answer as the FEEL engine of the workbench. -/");
  let checks = 0;
  const samplesByColumn = columns.map((col, c) => samplesOf(col, cells.flatMap((row) => {
    try {
      return literalsOf(row[c].node, row[c].text);
    } catch {
      return [];
    }
  })));
  columns.forEach((col, c) => {
    const texts2 = [...new Set(cells.map((row) => row[c].text).filter((t) => t.trim() !== "-" && t.trim() !== ""))];
    const samples = samplesByColumn[c];
    for (const text of texts2) {
      const node = cells.find((row) => row[c].text === text)[c].node;
      const lean = cellTest(col, node, text, "v");
      for (const s of samples) {
        const answer = evaluateUnaryTests(text, s.feel).matches === true;
        add(`#guard (fun (${/\bv\b/.test(lean) ? "v" : "_"} : ${col.lean}) => ${lean}) ${s.lean} == ${answer}  -- ${docText(text)} on ${docText(s.label)}`);
        checks++;
      }
    }
  });
  if (!checks) add("-- No cell has a value to compare with.");
  add("", "/-! Rule check: on these inputs, the same rules match in Lean as in the FEEL engine of the workbench. -/");
  for (const check of ruleChecks(columns, cells, samplesByColumn, empty)) {
    add(`#guard hitNames rules (\u27E8${check.lean.join(", ")}\u27E9 : Input) == [${check.names.map((n) => `"${n}"`).join(", ")}]  -- ${docText(check.label)}`);
  }
  parts2.push({ name: "translation check", kind: "check", from, to: lines.length });
  add("", `end Proofs.${module}`, "");
  return {
    ...head,
    workbench: { status: workbench.status, summary: workbench.summary, ...workbench.reason ? { reason: workbench.reason } : {} },
    module: `Proofs.${module}`,
    file: `Proofs/${module}.lean`,
    text: lines.join("\n"),
    examples,
    parts: parts2,
    cases,
    notes
  };
}
var DMN_LEAN = `/-!
# Decision tables: the part of DMN that the proofs need

Made by \`dmn prove\`. A DMN decision table has rules. Each rule has one test for each input column and one
or more outputs. Here a rule is one Boolean test on the whole input, and its outputs. That is enough to say the
facts that a hit policy asks for:

* \`Complete\`: for each allowed input, one rule or more matches. No input falls through.
* \`NoOverlap\`: for each allowed input, one rule or fewer matches.
* \`Unique\`: both facts together: for each allowed input, exactly one rule matches (hit policy UNIQUE).

\`allowed\` says which inputs the model allows (the allowed values of the columns and of their types).
-/

namespace Dmn

/-- One rule of a decision table: a name (to read the results), a test and an output. -/
structure Rule (Input Output : Type) where
  name   : String
  test   : Input \u2192 Bool
  output : Output

variable {Input Output : Type}

/-- The number of rules that match the input \`x\`. -/
def hitCount (rules : List (Rule Input Output)) (x : Input) : Nat :=
  rules.countP (fun r => r.test x)

/-- The names of the rules that match the input \`x\`, in the order of the table. -/
def hitNames (rules : List (Rule Input Output)) (x : Input) : List String :=
  (rules.filter (fun r => r.test x)).map (\xB7.name)

/-- No allowed input falls through: for each allowed input, one rule or more matches. -/
def Complete (allowed : Input \u2192 Bool) (rules : List (Rule Input Output)) : Prop :=
  \u2200 x, allowed x = true \u2192 1 \u2264 hitCount rules x

/-- No two rules match the same allowed input. -/
def NoOverlap (allowed : Input \u2192 Bool) (rules : List (Rule Input Output)) : Prop :=
  \u2200 x, allowed x = true \u2192 hitCount rules x \u2264 1

/-- Hit policy UNIQUE: for each allowed input, exactly one rule matches. -/
def Unique (allowed : Input \u2192 Bool) (rules : List (Rule Input Output)) : Prop :=
  \u2200 x, allowed x = true \u2192 hitCount rules x = 1

/-- For hit policy ANY: one rule for each output, that matches when a rule with that output matches.
When at most one of them matches, the rules that match together give the same output. -/
def byOutput [BEq Output] (rules : List (Rule Input Output)) (outputs : List Output) : List (Rule Input Output) :=
  outputs.map fun o => \u27E8"", fun x => (rules.filter (\xB7.output == o)).any (\xB7.test x), o\u27E9

end Dmn

namespace Feel

/-- A FEEL value can be empty (\`null\`). \`orNull e test\` is the test of a cell on a value that can be empty:
\`e\` is the answer of the FEEL engine for an empty value. For most tests it is \`false\`; for "-" and for
\`null\` it is \`true\`. -/
def orNull {\u03B1 : Type} (e : Bool) (test : \u03B1 \u2192 Bool) : Option \u03B1 \u2192 Bool
  | none   => e
  | some v => test v

end Feel
`;
var LAKEFILE = `name = "dmn-proofs"
defaultTargets = ["Proofs"]

[[lean_lib]]
name = "Dmn"

[[lean_lib]]
name = "Proofs"
`;
function readme(source, empty) {
  return `# Lean proofs of the decision tables${source ? ` of ${source}` : ""}

Made by \`dmn prove\`${empty ? " --empty" : ""}. Do not edit the files: run the command again.

- \`Dmn.lean\`: the rules, the hit count and the facts that a hit policy asks for.
- \`Proofs/<id>.lean\`: one file for each decision table, with its theorem.

To check the proofs yourself, install Lean (https://lean-lang.org/install) and run \`lake build\` in this folder.
The file \`lean-toolchain\` gives the Lean version. In VS Code with the Lean 4 extension, open a file and put the
cursor after \`by\` to see each step of a proof.
`;
}
function nestedTables(model) {
  const out = [];
  const walk = (v, top, owner) => {
    if (!v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      v.forEach((x) => walk(x, false, owner));
      return;
    }
    const o = v;
    if (o.kind === "decisionTable" && !top) {
      out.push(owner);
      return;
    }
    for (const [k, x] of Object.entries(o)) if (k !== "extensionElements" && k !== "otherAttributes") walk(x, false, owner);
  };
  for (const e of model.drgElements) {
    if (e.kind === "decision" && e.expression) walk(e.expression, true, e);
    if (e.kind === "bkm" && e.encapsulatedLogic?.body) {
      const body = e.encapsulatedLogic.body;
      if (body.kind === "decisionTable") continue;
      walk(body, true, e);
    }
  }
  return [...new Map(out.map((x) => [x.id, { id: x.id, name: x.name }])).values()];
}
function leanProject(input) {
  const parsed = parseDmn(input.dmnXml);
  if (!parsed.model) throw new Error(parsed.issues.map((i) => i.message).join(" ") || "The model cannot be read.");
  const model = parsed.model;
  const imports = {};
  for (const text of input.imports ?? []) {
    const m = parseDmn(text).model;
    if (m?.namespace && !imports[m.namespace]) imports[m.namespace] = m;
  }
  const options = { imports };
  const wanted2 = input.decisions?.length ? new Set(input.decisions) : void 0;
  const used = /* @__PURE__ */ new Set();
  const tables = [];
  for (const e of model.drgElements) {
    const table = e.kind === "decision" && e.expression?.kind === "decisionTable" ? e.expression : e.kind === "bkm" && e.encapsulatedLogic?.body?.kind === "decisionTable" ? e.encapsulatedLogic.body : void 0;
    if (!table) continue;
    if (wanted2 && !wanted2.has(e.name) && !wanted2.has(e.id)) continue;
    const module = moduleName(e.id, used);
    tables.push({ id: e.id, name: e.name, element: e.kind === "bkm" ? "bkm" : "decision", ...tableProof(model, e.id, table, options, input, module) });
  }
  const files = {
    "lean-toolchain": `${LEAN_TOOLCHAIN}
`,
    "lakefile.toml": LAKEFILE,
    "Dmn.lean": DMN_LEAN,
    "README.md": readme(input.source, !!input.empty),
    "Proofs.lean": `${tables.filter((t) => t.module).map((t) => `import ${t.module}`).join("\n")}
`
  };
  for (const t of tables) if (t.file && t.text) files[t.file] = t.text;
  return { files, tables, nested: nestedTables(model).filter((n) => !wanted2 || wanted2.has(n.name) || wanted2.has(n.id)) };
}

// ../wizard/src/cli-prove.ts
var VALUE_OPTIONS = ["--out", "--decision", "--lake", "--timeout"];
var FLAGS = ["--json", "--empty", "--no-run"];
function parse2(args) {
  const files = [];
  const options = /* @__PURE__ */ Object.create(null);
  const decisions = [];
  let rest = false;
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (rest || !value.startsWith("-") || value === "-") {
      files.push(value);
      continue;
    }
    if (value === "--") {
      rest = true;
      continue;
    }
    const at = value.indexOf("=");
    const key = at < 0 ? value : value.slice(0, at);
    if (FLAGS.includes(key)) {
      if (at >= 0) throw new UsageError(`${key} takes no value.`);
      options[key] = "true";
      continue;
    }
    if (!VALUE_OPTIONS.includes(key)) throw new UsageError(`Unknown option "${key}" for prove.`);
    const arg = at < 0 ? args[++i] : value.slice(at + 1);
    if (!arg?.trim() || at < 0 && /^--/.test(arg)) throw new UsageError(`${key} needs a value.`);
    if (key === "--decision") {
      decisions.push(arg);
      continue;
    }
    if (Object.hasOwn(options, key)) throw new UsageError(`Give ${key} only once.`);
    options[key] = arg;
  }
  if (files.length !== 1) throw new UsageError(files.length ? "Give one model." : "Give a DMN file.");
  if (options["--no-run"] && !options["--out"]) throw new UsageError("--no-run needs --out <folder>: without Lean, the project is the only result.");
  if (options["--timeout"] !== void 0 && !(/^\d+$/.test(options["--timeout"]) && Number(options["--timeout"]) > 0)) throw new UsageError("--timeout takes a whole number of seconds above 0.");
  return { file: files[0], options, decisions };
}
var MARK = DMN_LEAN.split("\n").slice(0, 3).join("\n");
function prepareFolder(folder, model) {
  const full = resolve5(folder);
  const way = relative2(full, model);
  if (way && !way.startsWith("..") && !isAbsolute2(way)) throw new UsageError(`The folder "${full}" holds the model. Give another folder for the Lean project.`);
  if (existsSync4(full)) {
    if (!statSync4(full).isDirectory()) throw new UsageError(`"${full}" is a file. Give a folder for the Lean project.`);
    const names = readdirSync2(full);
    const ours = names.includes("Dmn.lean") && readFileSync4(join(full, "Dmn.lean"), "utf8").startsWith(MARK);
    if (names.length && !ours) throw new UsageError(`The folder "${full}" has other files. Give a new or an empty folder: dmn prove replaces the files in it.`);
    rmSync(join(full, "Proofs"), { recursive: true, force: true });
  }
  mkdirSync2(full, { recursive: true });
}
function findLake(option, cwd) {
  const exe = process.platform === "win32" ? "lake.exe" : "lake";
  const tries = option ? [option] : ["lake", join(homedir(), ".elan", "bin", exe)];
  for (const lake of tries) {
    const run2 = spawnSync(lake, ["--version"], { cwd, encoding: "utf8", windowsHide: true, timeout: 30 * 60 * 1e3 });
    if (run2.error || run2.status !== 0) continue;
    const version = /Lean version v?(\d+\.\d+\.\d+[^\s)]*)/i.exec(`${run2.stdout}${run2.stderr}`)?.[1] ?? `${run2.stdout}`.trim();
    return { lake, version };
  }
  return { problem: option ? `The program "${option}" does not run as lake.` : 'Lean is not installed (no "lake" program). Install it from https://lean-lang.org/install, or give --lake <path>.' };
}
function run(program, args, cwd, seconds) {
  const started = Date.now();
  return new Promise((done) => {
    let output = "";
    let timedOut = false;
    const child = spawn(program, args, { cwd, windowsHide: true });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, seconds * 1e3);
    child.stdout.on("data", (d) => {
      output += d;
    });
    child.stderr.on("data", (d) => {
      output += d;
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      done({ code: null, output: `${output}${e.message}`, timedOut, seconds: (Date.now() - started) / 1e3 });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code, output, timedOut, seconds: (Date.now() - started) / 1e3 });
    });
  });
}
function errorsOf(output) {
  const out = [];
  const lines = output.split(/\r?\n/);
  lines.forEach((text, i) => {
    const m = /^(?:.*[\\/])?[^\\/]+\.lean:(\d+):\d+: error: ?(.*)$/.exec(text);
    if (m) out.push({ line: Number(m[1]), text: (m[2].trim() || lines[i + 1] || "").trim() });
  });
  return out;
}
function resultOf2(t, ran) {
  const base = {
    id: t.id,
    name: t.name,
    element: t.element,
    hitPolicy: t.hitPolicy,
    ...t.aggregation ? { aggregation: t.aggregation } : {},
    rules: t.rules,
    duty: t.duty,
    status: "not-run",
    workbench: t.workbench,
    ...t.file ? { file: t.file } : {},
    ...t.notes.length ? { notes: t.notes } : {}
  };
  if (t.reason) return { ...base, status: "not-translated", reason: t.reason };
  const examples = t.examples.map((e) => ({ ...e }));
  if (!ran) return { ...base, status: t.duty.length ? "not-run" : "no-duty", ...examples.length ? { examples } : {} };
  base.seconds = Math.round(ran.seconds * 100) / 100;
  if (ran.timedOut) return { ...base, status: "timeout", error: "Lean did not end in the time limit (--timeout)." };
  const errors = errorsOf(ran.output);
  if (ran.code !== 0 && !errors.length) return { ...base, status: "error", error: ran.output.trim().split("\n").slice(0, 3).join(" ") || `Lean stopped with code ${ran.code}.` };
  const failed = (from, to) => errors.find((e) => e.line >= from && e.line <= to);
  const inParts = (e) => t.parts.some((p) => e.line >= p.from && e.line <= p.to);
  const outside = errors.find((e) => !inParts(e));
  const check = t.parts.find((p) => p.kind === "check");
  const checkError = check && failed(check.from, check.to);
  if (outside || checkError) {
    const e = outside ?? checkError;
    if (checkError && !outside) {
      const cell = /--\s*(.*)$/.exec(t.text?.split("\n")[checkError.line - 1] ?? "")?.[1];
      return { ...base, status: "error", error: `The translation check failed: Lean and the FEEL engine give different answers${cell ? ` for ${cell}` : " for a cell"} (line ${checkError.line}). Please report it.` };
    }
    return { ...base, status: "error", error: `Line ${e.line}: ${e.text}` };
  }
  if (!t.duty.length) return { ...base, status: "no-duty" };
  if (examples.length) {
    for (const e of examples) {
      const part = t.parts.find((p) => p.name === e.theorem);
      e.confirmed = !failed(part.from, part.to);
    }
    const all = examples.every((e) => e.confirmed);
    const kind = examples.some((e) => e.kind === "gap") ? "gap" : "overlap";
    return { ...base, status: all ? kind : "error", examples, agrees: all, ...all ? {} : { error: `Lean does not confirm the example of the gap check: ${examples.find((e) => !e.confirmed).description}` } };
  }
  const duties = t.parts.filter((p) => p.kind === "duty");
  const proved = duties.filter((p) => !failed(p.from, p.to)).map((p) => p.name);
  const agrees = t.workbench.status === "unknown" ? void 0 : proved.length === duties.length === (t.workbench.status === "complete");
  if (proved.length === duties.length) return { ...base, status: "proved", theorems: proved, ...agrees === void 0 ? {} : { agrees } };
  const first = duties.map((p) => failed(p.from, p.to)).find(Boolean);
  return { ...base, status: "not-proved", ...proved.length ? { theorems: proved } : {}, ...agrees === void 0 ? {} : { agrees }, error: `Line ${first.line}: ${first.text}` };
}
var DUTY_WORDS = {
  unique: "exactly one rule matches each input",
  complete: "one rule or more matches each input",
  noOverlap: "at most one rule matches each input",
  sameOutput: "rules that match together give the same output"
};
function textReport2(model, lean, results, options) {
  const lines = [`${model}${lean ? ` \xB7 Lean ${lean.version}` : ""}${options.empty ? " \xB7 inputs can be empty" : ""} \xB7 ${results.length} decision table${results.length === 1 ? "" : "s"}`];
  const label = { proved: "proved", gap: "gap", overlap: "overlap", "not-proved": "NOT PROVED", "no-duty": "no proof", "not-translated": "not done", "not-run": "not run", timeout: "TIME OUT", error: "ERROR" };
  for (const r of results) {
    const head = `  ${label[r.status].padEnd(11)} ${r.name} (${r.hitPolicy}${r.aggregation ? ` ${r.aggregation}` : ""})`;
    switch (r.status) {
      case "proved":
        lines.push(`${head}: ${r.duty.map((d) => DUTY_WORDS[d]).join(", and ")}.${r.agrees === void 0 ? ` The gap check cannot check it: ${r.workbench.reason ?? r.workbench.summary}.` : ""}`);
        break;
      case "gap":
      case "overlap":
        lines.push(`${head}: ${r.examples.length === 1 ? "Lean confirms the example of the gap check" : `Lean confirms the ${r.examples.length} examples of the gap check`}.`);
        for (const e of r.examples) lines.push(`              ${e.description}`);
        break;
      case "not-proved":
        lines.push(`${head}: Lean found no proof that ${r.duty.map((d) => DUTY_WORDS[d]).join(", and ")}.${r.agrees === false ? ` The gap check says "${r.workbench.summary}": they do not agree.` : r.workbench.status === "problems" ? ` The gap check says "${r.workbench.summary}".` : ""}`);
        lines.push(`              ${r.error}`);
        break;
      case "no-duty":
        lines.push(`${head}: the hit policy${r.duty.length ? "" : ` ${r.hitPolicy === "UNIQUE" || r.hitPolicy === "FIRST" || r.hitPolicy === "PRIORITY" || r.hitPolicy === "ANY" ? "and the default output allow gaps" : "allows gaps and overlaps"}`}. Nothing to prove.`);
        break;
      case "not-translated":
        lines.push(`${head}: ${r.reason}`);
        break;
      case "not-run":
        lines.push(`${head}: written, not run.`);
        break;
      default:
        lines.push(`${head}: ${r.error}`);
    }
    for (const note of r.notes ?? []) lines.push(`              Note: ${note}`);
  }
  for (const n of options.nested) lines.push(`  ${"not done".padEnd(11)} ${n.name}: the decision table is inside another expression. The gap check does not check it either.`);
  const count = (s) => results.filter((r) => r.status === s).length;
  const parts2 = [["proved", "proved"], ["gap", "with a gap"], ["overlap", "with an overlap"], ["not-proved", "not proved"], ["no-duty", "with nothing to prove"], ["not-translated", "not translated"], ["not-run", "not run"], ["timeout", "out of time"], ["error", "with an error"]].filter(([s]) => count(s)).map(([s, w]) => `${count(s)} ${w}`);
  lines.push("", `${parts2.join(", ") || "No decision tables"}.`);
  const skipped = count("not-translated");
  if (skipped) lines.push(`Lean did not check the ${skipped === 1 ? "table that is" : `${skipped} tables that are`} not translated.`);
  const disagree = results.filter((r) => r.agrees === false);
  if (disagree.length) lines.push(`Lean and the gap check of the workbench do not agree on ${disagree.map((r) => `"${r.name}"`).join(", ")}.`);
  else if (results.some((r) => r.agrees)) lines.push("Lean and the gap check of the workbench agree on each table that both can check.");
  if (options.problem) lines.push(options.problem);
  if (options.out) lines.push(`The Lean project is in ${options.out}. Run "lake build" there to check it again.`);
  return lines.join("\n");
}
async function runProve(args, io) {
  const json2 = args.slice(0, args.includes("--") ? args.indexOf("--") : args.length).includes("--json");
  try {
    const { file, options, decisions } = parse2(args);
    const model = requireFile(file);
    if (!/\.(dmn|xml)$/i.test(model)) throw new UsageError(`"${file}" must be a DMN file (.dmn).`);
    const dmnXml = readModelText(model);
    const imports = findImportedFiles(dmnXml, model).map((i) => i.text);
    const empty = !!options["--empty"];
    const project = leanProject({ dmnXml, imports, empty, decisions, source: basename4(model) });
    if (decisions.length) {
      const known2 = new Set(project.tables.flatMap((t) => [t.name, t.id]).concat(project.nested.flatMap((n) => [n.name, n.id])));
      const missing = decisions.filter((d) => !known2.has(d));
      if (missing.length) throw new UsageError(`No decision table for ${missing.map((d) => `"${d}"`).join(", ")}. Run "dmn inspect ${basename4(file)}" for the decisions.`);
    }
    const keep = options["--out"];
    if (keep) prepareFolder(keep, model);
    const folder = keep ? resolve5(keep) : mkdtempSync(join(tmpdir(), "dmn-prove-"));
    try {
      for (const [path, text] of Object.entries(project.files)) {
        const target = join(folder, ...path.split("/"));
        mkdirSync2(dirname4(target), { recursive: true });
        writeFileSync2(target, text);
      }
      let lean;
      let problem;
      const ran = /* @__PURE__ */ new Map();
      if (!options["--no-run"] && project.tables.some((t) => t.module)) {
        if (!json2) io.err("Starting Lean. The first run can install the Lean version of the project.");
        const found = findLake(options["--lake"], folder);
        if ("problem" in found) problem = found.problem;
        else {
          lean = found;
          const library = await run(found.lake, ["build", "Dmn"], folder, 30 * 60);
          if (library.code !== 0) problem = `Lean could not build the library Dmn.lean: ${library.output.trim().split("\n").slice(-3).join(" ")}`;
          else {
            const seconds = Number(options["--timeout"] ?? 300);
            const queue = project.tables.filter((t) => t.file);
            const workers = Math.max(1, Math.min(queue.length, availableParallelism()));
            await Promise.all(Array.from({ length: workers }, async () => {
              for (let t = queue.shift(); t; t = queue.shift()) ran.set(t.id, await run(found.lake, ["env", "lean", t.file], folder, seconds));
            }));
          }
        }
      }
      const results = project.tables.map((t) => resultOf2(t, ran.get(t.id)));
      const bad2 = results.some((r) => ["gap", "overlap", "not-proved", "timeout", "error"].includes(r.status) || r.agrees === false);
      const ok = !bad2 && !problem;
      if (json2) {
        io.out(JSON.stringify({
          ok,
          model: basename4(model),
          version: WIZARD_VERSION,
          toolchain: LEAN_TOOLCHAIN,
          empty,
          lean: lean ? { version: lean.version } : null,
          ...keep ? { out: folder } : {},
          ...problem ? { problem } : {},
          tables: results,
          nested: project.nested
        }, null, 2));
      } else {
        io.out(textReport2(basename4(model), lean, results, { empty, out: keep ? folder : void 0, nested: project.nested, problem }));
      }
      if (options["--no-run"]) return 0;
      return ok ? 0 : 1;
    } finally {
      if (!keep) rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    }
  } catch (e) {
    const message = e.message.split("\n")[0];
    const hint = `Try 'dmn prove model.dmn'. Run "dmn help prove" for the options.`;
    if (json2) io.out(JSON.stringify({ ok: false, problems: [message], hint }));
    else io.err(`${message}
${hint}`);
    return e instanceof UsageError ? 2 : 1;
  }
}

// ../wizard/src/cli.ts
var VALUE_OPTIONS2 = BUILD_OPTIONS.filter((o) => o.value).flatMap((o) => o.alias ? [o.name, o.alias] : [o.name]);
var FLAGS2 = [...BUILD_OPTIONS.filter((o) => !o.value).map((o) => o.name), "-h", "--help"];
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
var COMMANDS = ["build", "check", "test", ...SOURCE_COMMANDS, "prove", "targets", "help"];
var DECIDE = 'Try "dmn decide model.dmn --input inputs.json". See "dmn help decide".';
var INSTEAD = {
  run: DECIDE,
  eval: DECIDE,
  evaluate: DECIDE,
  validate: 'To check a model and its sidecar, use "dmn check <model.dmn>".',
  lint: 'To check a model and its sidecar, use "dmn check <model.dmn>".',
  verify: 'To check a model and its sidecar, use "dmn check <model.dmn>". To run its test cases, use "dmn test <model.dmn>". To prove its decision tables with Lean, use "dmn prove <model.dmn>".',
  lean: 'To prove the decision tables of a model with Lean, use "dmn prove <model.dmn>".',
  proof: 'To prove the decision tables of a model with Lean, use "dmn prove <model.dmn>".',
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
    return usage(`There is no command "${command}". The commands: ${COMMANDS.join(", ")}.${instead ? ` ${instead}` : ""}`);
  }
  if (argv.slice(1, optionsEnd(argv)).some((a) => a === "-h" || a === "--help")) {
    io.out(helpOf(command));
    return 0;
  }
  if (command === "targets") return runTargets(argv.slice(1), io, usage);
  if (SOURCE_COMMANDS.includes(command)) return runSource(command, argv.slice(1), io);
  if (command === "prove") return runProve(argv.slice(1), io);
  let input;
  const options = {};
  const given = [];
  const decisions = [];
  let noSidecar = false;
  let noTests = false;
  let json2 = false;
  let watch = false;
  let challenge2 = false;
  const isOption = (v) => VALUE_OPTIONS2.includes(v) || FLAGS2.includes(v) || /^--[a-z-]+=/.test(v);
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
    if (!rest && VALUE_OPTIONS2.includes(a)) {
      const value = inline ?? argv[++i];
      if (value === void 0 || inline === void 0 && isOption(value)) return usage(`The option ${a} needs a value.`);
      if (!value.trim() && (findOption(a)?.value === "<file>" || a === "--overrides")) return usage(`The option ${a} needs a value: it is empty.`);
      if (a === "--decision") decisions.push(value);
      else options[a === "-o" ? "--out" : a] = value;
      given.push(a === "-o" ? "--out" : a);
    } else if (!rest && inline !== void 0) return usage(`The option ${a} takes no value.`);
    else if (rest) {
      if (input === void 0) input = a;
      else return usage(`Give one input file. "${a}" is one too many.`);
    } else if (a === "--watch" && command === "test") watch = true;
    else if (a === "--challenge" && command === "test") challenge2 = true;
    else if (a === "--no-sidecar") {
      noSidecar = true;
      given.push(a);
    } else if (a === "--no-tests") {
      noTests = true;
      given.push(a);
    } else if (a === "--json") {
      json2 = true;
      given.push(a);
    } else if (a.startsWith("-")) return usage(`Unknown option "${a}".`);
    else if (input === void 0) input = a;
    else return usage(`Give one input file. "${a}" is one too many.`);
  }
  if (!input) return usage(command === "test" ? "Give the DMN file." : "Give the DMN file or the sidecar file.");
  if (!existsSync5(input)) return usage(`The file "${input}" does not exist.`);
  if (command === "test") {
    const wrong2 = given.find((o) => !findOption(o)?.test);
    if (wrong2) return usage(`${wrong2} is not an option of "test".`);
    if (json2 && options["--reporter"] !== void 0) return usage("Give --json or --reporter, not both: --json is --reporter json.");
    if (options["--out"] !== void 0 && existsSync5(options["--out"]) && statSync5(options["--out"]).isDirectory()) return usage(`--out "${options["--out"]}" is a folder. Give a file for the report.`);
    if (options["--service"] !== void 0 && decisions.length) return usage("Give --service or --decision, not both: --service is one decision service.");
    if (challenge2) {
      if (watch || options["--out"] || options["--reporter"] || decisions.length > 1) return usage("Use --challenge with one decision or service. Leave out --watch, --out and --reporter. Use --json for a script.");
      return testLimits(input, { ...options, "--decision": decisions[0] }, io, json2);
    }
    if (watch) {
      if (json2 || options["--out"] || options["--reporter"] && options["--reporter"] !== "text") return usage("--watch writes text to the terminal. Leave out --json, --out and other reporters.");
      if (!/\.(dmn|xml)$/i.test(input) || !statSync5(input).isFile()) return usage("Give a DMN file to watch.");
      const time = testClock2(options["--now"], "--now");
      if (time.error) return usage(time.error);
      return watchTests({ dmnPath: input, testsPath: options["--tests"], now: options["--now"], service: options["--service"], decisions }, io, io.signal);
    }
    return runTests(input, options, decisions, json2, io, usage);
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
    return runDecisionTarget(target.name, input, options, decisions, noTests, json2, io, usage);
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
    const sidecar = noSidecar ? void 0 : options["--sidecar"] ?? [`${base}.wizard.yaml`, `${base}.wizard.yml`].find((p) => existsSync5(p));
    if (sidecar !== void 0) {
      if (!existsSync5(sidecar)) return usage(`The sidecar file "${sidecar}" does not exist.`);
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
  if (files.outPath && existsSync5(files.outPath) && statSync5(files.outPath).isDirectory()) return usage(`--out "${files.outPath}" is a folder. Give a file for the wizard, for example ${basename5(base)}.wizard.html.`);
  const result = await compileWizard(files);
  const shown = basename5(files.sidecarPath ?? input);
  if (json2) {
    io.out(JSON.stringify({
      ok: result.ok,
      apiVersion: COMPILER_API_VERSION,
      version: WIZARD_VERSION,
      mode: result.mode,
      problems: result.problems,
      ...result.outPath ? { outPath: result.outPath, bytes: result.bytes } : {},
      ...result.scripts && !check ? { scripts: result.scripts.map(({ role, name, url, path, bytes }) => ({ role, name, url, path, bytes })) } : {}
    }, null, 2));
    return result.ok ? 0 : outPathFault(result.problems) ? 2 : 1;
  }
  const problems = result.problems.filter((p, i) => result.problems.findIndex((q) => q.severity === p.severity && q.path === p.path && q.message === p.message) === i);
  if (problems.length) io.err(formatProblems(problems, shown));
  if (!result.ok) {
    const n = problems.filter((p) => p.severity === "error").length;
    io.err(`
${check ? "Not valid" : "Not built"}: ${n} error${n === 1 ? "" : "s"}.`);
    return outPathFault(problems) ? 2 : 1;
  }
  const kind = result.mode === "guided" ? "guided wizard (the model chooses each question)" : "form wizard (it asks for the inputs, then shows the decision)";
  const plain4 = files.sidecarPath === void 0 && !noSidecar ? `It has no sidecar, so it shows the names of the model. For your own words, order and look, write ${basename5(base)}.wizard.yaml: see "dmn help sidecar".` : "";
  const found = isModel && files.sidecarPath !== void 0 ? basename5(files.sidecarPath) : void 0;
  if (check) io.out(`OK: ${shown}${found ? ` (the sidecar of ${basename5(input)})` : ""} is a valid ${kind}.${plain4 ? ` ${plain4}` : ""}`);
  else {
    io.out(`Wrote ${result.outPath} (${Math.round((result.bytes ?? 0) / 1024)} KB, ${result.mode} wizard${found ? `, with the sidecar ${found}` : ""}).${plain4 ? ` ${plain4}` : ""}`);
    for (const file of result.scripts ?? []) io.out(`Wrote ${file.path} (${Math.round(file.bytes / 1024)} KB, the ${file.role} script). The HTML file loads it from ${file.url}`);
  }
  return 0;
}
var outPathFault = (problems) => problems.some((p) => p.severity === "error" && p.path === "outPath");
function modelOfSidecar(sidecar, dmn) {
  if (dmn !== void 0) return dmn;
  const data = parseSidecarYaml(readFileSync5(sidecar, "utf8")).data;
  const named = typeof data?.model?.file === "string" ? data.model.file : void 0;
  if (!named) return { error: `The sidecar "${sidecar}" does not name its DMN file ("model.file"). Give the DMN file.` };
  return resolve6(dirname5(sidecar), basename5(named.trim()));
}
async function runDecisionTarget(target, input, options, decisions, noTests, json2, io, usage) {
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (isModel && options["--dmn"]) return usage("The input is a DMN file already: --dmn is for a sidecar.");
  const dmnPath = isModel ? input : modelOfSidecar(input, options["--dmn"]);
  if (typeof dmnPath !== "string") return usage(dmnPath.error);
  if (!existsSync5(dmnPath)) return usage(`The DMN file "${dmnPath}" does not exist.`);
  if (options["--tests"] !== void 0 && !existsSync5(options["--tests"])) return usage(`The test file "${options["--tests"]}" does not exist.`);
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
  if (json2) {
    io.out(JSON.stringify({ ok: result.ok, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, target, problems: result.problems, ...result.ok ? { outDir: result.outDir, name: result.name, packageVersion: result.version, decisions: result.decisions, files: result.files } : {}, ...result.tests ? { tests: result.tests } : {}, ...result.checked ? { checked: result.checked } : {} }, null, 2));
    return code;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, basename5(dmnPath)));
  if (!result.ok) {
    io.err("\nNot built.");
    return code;
  }
  const skipped = result.tests?.skipped ? ` (${result.tests.skipped} with no expected values)` : "";
  const tests = result.tests ? `, ${result.tests.passed} of ${result.tests.total} test cases pass${skipped}` : noTests ? ", no test cases: --no-tests" : `, no test cases: add ${basename5(dmnPath).replace(/\.(dmn|xml)$/i, "")}.tests.yaml to check the decisions, see "dmn help tests"`;
  const made = (result.decisions ?? []).map((d) => `"${d}"`).join(", ");
  if (target === "js") {
    io.out(`Wrote the JavaScript package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve6(result.outDir ?? "", "examples", "node.mjs")}"`);
    return 0;
  }
  const checked = result.checked ? ` The build compared it with the engine: ${result.checked.calls} calls in Python ${result.checked.python}, all the same.` : "";
  if (target === "python") {
    io.out(`Wrote the Python module ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).${checked}`);
    io.out(`It makes: ${made}. Try it: python "${resolve6(result.outDir ?? "", `${result.name}.py`)}" --help`);
    io.out(`Decide a case: python "${resolve6(result.outDir ?? "", `${result.name}.py`)}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
    return 0;
  }
  if (target === "excel") {
    io.out(`Wrote the Excel workbook ${resolve6(result.outDir ?? "", result.files?.[0]?.path ?? "")} (${Math.round((result.files?.[0]?.bytes ?? 0) / 1024)} KB${tests}).${checked}`);
    io.out(`It makes: ${made}. Open it in Excel with Python in Excel: a =PY cell in the column Status of each row makes the decision.`);
    return 0;
  }
  if (target === "batch") {
    io.out(`Wrote the batch runner ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve6(result.outDir ?? "", "batch.mjs")}" --help`);
    return 0;
  }
  io.out(`Wrote the APM package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
  const script = resolve6(result.outDir ?? "", ".apm", "skills", result.name ?? "", "scripts", "decide.mjs");
  io.out(`The skill makes: ${made}. Try it: node "${script}" describe`);
  io.out(`Decide a case: node "${script}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
  return 0;
}
function runTargets(args, io, usage) {
  const wrong = args.find((a) => a !== "--json");
  if (wrong) return usage(`"targets" takes only --json, not "${wrong}".`);
  const list2 = listTargets();
  if (args.includes("--json")) {
    io.out(JSON.stringify({ ok: true, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, targets: list2 }, null, 2));
    return 0;
  }
  const lines = list2.flatMap((t) => [
    `${t.name}${t.name === DEFAULT_TARGET ? " (default)" : ""}: from the ${t.from === "wizard" ? "model and its sidecar" : "decisions of the model"}, writes a ${t.output}`,
    ...wrap(t.summary, 100).map((l) => `  ${l}`),
    ...t.options.length ? wrap(`Options: ${t.options.join(", ")}`, 100).map((l) => `  ${l}`) : []
  ]);
  io.out(lines.join("\n"));
  return 0;
}
function runTests(input, options, decisions, json2, io, usage) {
  if (!/\.(dmn|xml)$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn).`);
  const reporter = json2 ? "json" : options["--reporter"] ?? "text";
  if (reporter !== "text" && reporter !== "json" && reporter !== "junit") return usage(`--reporter must be "text", "json" or "junit", not "${reporter}".`);
  if (options["--tests"] !== void 0 && !existsSync5(options["--tests"])) return usage(`The test file "${options["--tests"]}" does not exist.`);
  const out = options["--out"];
  if (out !== void 0) {
    if (isModelFileName(out)) return usage(`--out "${out}" has the name of a model file (.dmn, .tests.yaml, .wizard.yaml or .service.yaml). Give a file for the report, for example report.json or junit.xml.`);
    const stop = overwriteProblem([out], [...modelInputs(input), ...options["--tests"] !== void 0 ? [options["--tests"]] : []]) ?? placeProblem(out);
    if (stop) return usage(stop);
  }
  const result = testModel2({
    dmnPath: input,
    ...options["--tests"] !== void 0 ? { testsPath: options["--tests"] } : {},
    ...options["--now"] !== void 0 ? { now: options["--now"] } : {},
    ...options["--service"] !== void 0 ? { service: options["--service"] } : {},
    ...decisions.length ? { decisions } : {}
  });
  const code = result.problems.some((p) => p.severity === "error" && (p.path === "now" || p.path === "service" || p.path === "decision" || /^There is no test file/.test(p.message))) ? 2 : 1;
  if (!result.outcome) {
    if (options["--out"] !== void 0) {
      mkdirSync3(dirname5(resolve6(options["--out"])), { recursive: true });
      writeFileSync3(options["--out"], errorReport(reporter, result.problems, basename5(input)), "utf8");
    }
    if (reporter === "json" && options["--out"] === void 0) io.out(JSON.stringify({ ok: false, problems: result.problems }, null, 2));
    else io.err(`${formatProblems(result.problems, basename5(input))}

The tests did not run.${options["--out"] !== void 0 ? ` Wrote the error to ${resolve6(options["--out"])}.` : ""}`);
    return code;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, basename5(input)));
  const report = reporter === "junit" ? junitReport(result, basename5(input)) : reporter === "json" ? JSON.stringify({ ok: result.ok, model: result.model, ...result.service !== void 0 ? { service: result.service } : {}, tests: result.testsPath, ...result.now ? { now: result.now } : {}, ...result.outcome }, null, 2) : textReport3(result);
  if (options["--out"] !== void 0) {
    mkdirSync3(dirname5(resolve6(options["--out"])), { recursive: true });
    writeFileSync3(options["--out"], report.endsWith("\n") ? report : report + "\n", "utf8");
    io.out(`${result.outcome.passed} of ${result.outcome.total} test cases pass${result.outcome.skipped ? ` (${result.outcome.skipped} with no expected values)` : ""}. Wrote ${resolve6(options["--out"])}.`);
  } else io.out(report.replace(/\n$/, ""));
  return result.ok ? 0 : 1;
}

// ../wizard/src/cli-main.ts
process.exitCode = await runCli(process.argv.slice(2));
