#!/usr/bin/env node

// ../wizard/src/cli.ts
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { COMPILER_API_VERSION, buildBatchPackage, buildDecisionPackage, buildExcelWorkbook, buildJsPackage, buildPythonPackage, compileWizard, errorReport, formatProblems, junitReport, parseSidecarYaml, readOverrides, testModel, textReport } from "./compile.mjs";

// ../wizard/src/targets.ts
var TARGETS = [
  { name: "standard", from: "wizard", output: "file", evaluator: "engine", summary: "A wizard for a browser, a file, Teams, a SharePoint page." },
  {
    name: "confluence",
    from: "wizard",
    output: "file",
    evaluator: "engine",
    summary: 'A wizard for the HTML macro "HTML Just Add+" in a Confluence Cloud page (paste the whole file into the macro body). No Submit, no Print, but the button "Copy for Confluence".'
  },
  {
    name: "apm",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    summary: "Not a wizard but an APM package (a folder) with one skill. The skill has a script that makes the decisions of the model with the engine: the same inputs give the same result."
  },
  {
    name: "js",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    summary: "Not a wizard but a JavaScript package (a folder) for a program or a web page: the decisions of the model with the engine, with TypeScript types. No server and no network."
  },
  {
    name: "batch",
    from: "decisions",
    output: "folder",
    evaluator: "engine",
    summary: "Not a wizard but a batch runner (a folder) for Node: it makes the decisions for each case of a file (JSON Lines, or CSV with a column map), and compares two versions of the model on the same cases."
  },
  {
    name: "python",
    from: "decisions",
    output: "folder",
    evaluator: "translated",
    summary: "Not a wizard but a Python module (a folder with one .py file, standard library only) that makes the decisions of the model. The build compares it with the engine on the test cases."
  },
  {
    name: "excel",
    from: "decisions",
    output: "file",
    evaluator: "translated",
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

// ../wizard/src/version.ts
var WIZARD_VERSION = "1.21.0";

// ../wizard/src/cli.ts
function wrap(text, width) {
  const lines = [];
  for (const word of text.split(" ")) {
    if (lines.length && lines[lines.length - 1].length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}
var TARGET_HELP = TARGETS.flatMap((t) => wrap(`"${t.name}"${t.name === DEFAULT_TARGET ? " (default)" : ""}: ${t.summary.charAt(0).toLowerCase()}${t.summary.slice(1)}`, 92)).map((line, i) => `${i === 0 ? "  --target <where>       " : " ".repeat(25)}${line}`).join("\n");
var USAGE = `Usage:
  dmn build <model.dmn | sidecar.yaml> [options]   build the wizard: one HTML file
  dmn check <model.dmn | sidecar.yaml> [options]   only check the model and the sidecar; write nothing
  dmn build <model.dmn> --target apm [options]     build an APM package: a skill whose script makes the decisions
  dmn build <model.dmn> --target js [options]      build a JavaScript package (with types) that makes the decisions
  dmn build <model.dmn> --target batch [options]   build a batch runner: decides each case of a file, compares versions
  dmn build <model.dmn> --target python [options]  build a Python module (one .py file) that makes the decisions
  dmn build <model.dmn> --target excel [options]   build an Excel workbook: a =PY cell decides each row of cases
  dmn test <model.dmn> [options]                   run the test cases of the model (<name>.tests.yaml)
  dmn targets [--json]                             list the targets of "build"
  dmn --version
  dmn --help

The command is in the npm package @trohde/dmn. Its old name dmn-wizard is the same command.

The input:
  <model.dmn>      The DMN file. Its sidecar is <name>.wizard.yaml (or .yml) next to it, when that file exists.
                   Without a sidecar, the result is a form wizard with the names from the model.
  <sidecar.yaml>   The sidecar. Its DMN file is "model.file" of the sidecar, in the same folder.

Options:
  --sidecar <file>       The sidecar, when it is not next to the model under the usual name.
  --no-sidecar           Do not use a sidecar, also when one is next to the model.
  --dmn <file>           The DMN file, when the input is a sidecar and the model is not next to it.
  -o, --out <file>       The HTML file to write. Default: <name>.wizard.html next to the input.
  --scripts <where>      "inline" (default): the scripts are in the HTML file. "external": the engine and the wizard
                         are two .js files next to the HTML file, for a host that forbids inline scripts.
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
                         the engine). test: ok, model, tests, total, passed, failed, skipped, cases.

Options of --target apm, js, batch, python and excel:
  -o, --out <folder>     The package folder. Default: <name>-apm, <name>-js, <name>-batch or <name>-python next to
                         the model. excel: the workbook (.xlsx), default <name>.xlsx next to the model.
  --name <name>          The name of the package. apm: the name of the package and of the skill (small letters,
                         digits, hyphens). js: the npm name, also with a scope (@team/price-check). batch: small
                         letters, digits and - . _. python and excel: the name of the module (small letters, digits
                         and _, for example price_check). Default: from the service file, else from the file name.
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

The service file <name>.service.yaml next to the model (optional) keeps what a build exports:
  service: <name>                  the decision service to offer, as --service
  version: <x.y.z>                 the version of the model: in the identity of each target, in apm.yml and
                                   in package.json
  targets:
    apm: { name: <name>, description: <text> }
    js: { name: <npm name>, description: <text> }
    batch: { name: <name> }
    python: { name: <name> }
  The options of the command line win over the file.

Options of test:
  --tests <file>         The test cases. Default: <name>.tests.yaml next to the model.
  --reporter <form>      "text" (default), "json", or "junit" (JUnit XML, for a CI system).
  --json                 The same as --reporter json.
  -o, --out <file>       Write the report to this file, not to the screen.
  --now <time>           The time for now() and today() in the model, as ISO text with a time zone offset.
                         Default: "now" in the test file, else the time of the run.
  --service <name>       Run the cases as this decision service. Default: "service" of the service file.
  --decision <name>      Run the cases as these decisions. Give it again for more.
  The cases run as the packages of --target apm, js and batch run them, with the same service or decisions: a case
  where the script gives an error fails, and a case with no expected values is skipped.

An option value can also be given as --option=value. After --, every argument is the input file.

Exit code: 0 when it worked, 1 when the model or the sidecar has an error (or a test case fails), 2 for a wrong
command line or a file that does not exist.`;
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
async function runCommand(argv, io) {
  const usage = (message) => {
    io.err(`${message}

${USAGE}`);
    return 2;
  };
  if (argv.includes("-h") || argv.includes("--help") || argv[0] === "help") {
    io.out(USAGE);
    return 0;
  }
  if (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "version") {
    io.out(`dmn ${WIZARD_VERSION} (compiler API ${COMPILER_API_VERSION})`);
    return 0;
  }
  const command = argv[0];
  if (command === "targets") return runTargets(argv.slice(1), io, usage);
  if (command !== "build" && command !== "check" && command !== "test") return usage(command ? `Unknown command "${command}".` : "Give a command: build, check, test or targets.");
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
Not built: ${n} error${n === 1 ? "" : "s"}.`);
    return 1;
  }
  if (check) io.out(`OK: ${shown} is a valid ${result.mode} wizard.`);
  else {
    io.out(`Wrote ${result.outPath} (${Math.round((result.bytes ?? 0) / 1024)} KB, ${result.mode} wizard).`);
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
  const tests = result.tests ? `, ${result.tests.passed} of ${result.tests.total} test cases pass${skipped}` : ", no test cases";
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
  io.out(`The skill makes: ${made}. Try it: node "${resolve(result.outDir ?? "", ".apm", "skills", result.name ?? "", "scripts", "decide.mjs")}" describe`);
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
