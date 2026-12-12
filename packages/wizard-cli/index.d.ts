/**
 * @trohde/dmn: the compiler of DMN Workbench.
 *
 * This file is the public interface, version 1 (`COMPILER_API_VERSION`). A later 1.x version of DMN Workbench
 * can add an optional field or a new function. What is here keeps its name and its meaning.
 * The reference is docs/wizard-compiler.md of https://github.com/ThomasRohde/dmn-workbench .
 */

/** The version of this interface. It goes up only when something here changes its meaning or goes away. */
export declare const COMPILER_API_VERSION: 1;
/**
 * The version of the code of this compiler, for example "1.6.0". In the npm package @trohde/dmn it is the version of
 * the package (its own version since 1.26.2); in the folder of the workbench extension, the version of DMN Workbench.
 */
export declare const WIZARD_VERSION: string;

export interface CompileInput {
  /** The path of the sidecar YAML file. Leave it out (and give `dmnPath`) for a form wizard without a sidecar. */
  sidecarPath?: string;
  /** The sidecar text, when it must not be read from `sidecarPath`. */
  sidecarText?: string;
  /** The path of the DMN file. Default: `model.file` of the sidecar, in the folder of the sidecar. */
  dmnPath?: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /**
   * The DMN XML texts of the models that the model imports (and that those import). Without it, and with
   * `dmnPath`, the compiler looks for them next to the model: the file that `locationURI` of the import names,
   * else a .dmn file in that folder with the namespace of the import.
   */
  imports?: string[];
  /** Where to write the HTML file. Without it, nothing is written: the result has the text. */
  outPath?: string;
  /**
   * The build time in the file. `inputs` (default): the newest change time of the model file and the sidecar
   * file that the compiler read, so the same files give the same bytes. `now`: the time of the build.
   * `none`: no build time. Another text: that text.
   */
  builtAt?: 'inputs' | 'now' | 'none' | (string & {});
  /**
   * `inline` (default): the two scripts are in the HTML file. `external`: they are two files of their own, for
   * a host that forbids inline scripts. The result then has `scripts`.
   */
  scripts?: 'inline' | 'external';
  /**
   * For `scripts: 'external'`: the address of the folder that will hold the two script files. A full address
   * (`https://…/`): the Content-Security-Policy of the HTML file allows exactly the two files. A placeholder
   * such as `__SCRIPT_BASE__`: written as it is. A path, or nothing: the policy allows scripts of the origin
   * of the HTML file.
   */
  scriptBaseUrl?: string;
  /**
   * Where the wizard will run. `standard` (default): a browser, a file, Teams, a SharePoint page. `confluence`: the
   * HTML macro "HTML Just Add+" in a Confluence Cloud page, with the whole file in the macro body. The file then has
   * no Content-Security-Policy tag, no Submit, no Print and no minimum height, and it has the button
   * "Copy for Confluence". Its scripts are inline. Since version 1.16.
   * An APM package (no wizard) is not a target of `compileWizard`: see `buildDecisionPackage`.
   */
  target?: 'standard' | 'confluence';
  /**
   * Values to put on the sidecar for this build, by the rules of a JSON Merge Patch (RFC 7396): a map is merged
   * key by key, `null` removes a key, every other value (also a list) replaces. The merged sidecar is checked.
   */
  sidecarOverrides?: Record<string, unknown>;
}

export interface Problem {
  severity: 'error' | 'warning';
  /** The place in the sidecar, for example `steps[0].title`. Empty when the problem has no place there. */
  path: string;
  /** What is wrong and what to do, in plain English. */
  message: string;
  /** The line in the sidecar file, from 1, when it is known. */
  line?: number;
  column?: number;
}

/** One script file of a build with `scripts: 'external'`. */
export interface WizardScriptFile {
  role: 'engine' | 'runtime';
  /** The file name: `dmn-wizard-<role>.<hash>.js`. The hash is the first 16 hex digits of the SHA-256 of the content. */
  name: string;
  /** The address in the HTML file: `scriptBaseUrl` and the name. */
  url: string;
  /** The JavaScript text. */
  text: string;
  /** The size of the text in bytes (UTF-8). */
  bytes: number;
  /** Set when the file was written (with `outPath`): next to the HTML file. */
  path?: string;
}

export interface CompileResult {
  /** False when the model or the sidecar has an error. Then there is no HTML. */
  ok: boolean;
  /** `form`: the steps come from the inputs of the model. `guided`: an intake decision of the model asks the questions. */
  mode: 'guided' | 'form';
  /** The errors and the warnings. */
  problems: Problem[];
  /** The text of the HTML file. */
  html?: string;
  /** The full path of the HTML file, when it was written. */
  outPath?: string;
  /** The size of the HTML text in bytes (UTF-8). */
  bytes?: number;
  /** For `scripts: 'external'`: the two script files, in the order in which the HTML file loads them. */
  scripts?: WizardScriptFile[];
}

/**
 * Checks the sidecar and the model, and builds the wizard.
 * It does not throw for a problem in the sidecar or the model: read `ok` and `problems`.
 */
export declare function compileWizard(input: CompileInput): Promise<CompileResult>;

/** One line for each problem, for a terminal or a log: `file:line:column  error  path: message`. */
export declare function formatProblems(problems: Problem[], fileName?: string): string;

// ------------------------------------------------------------------ an APM package with a decision skill (since 1.17)

export interface DecisionPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models: the text of each one, and its file for the name in the package. Default: the files next to the model. */
  imports?: { path?: string; text: string }[];
  /** The folder of the package. Default: `<name of the model file>-apm` next to the model. */
  outDir?: string;
  /** The name of the package and of the skill: small letters, digits and hyphens, at most 64. Default: from the file name. */
  name?: string;
  /** The version in apm.yml. Default: `version` of the service file, else the version in the apm.yml that is there, else 1.0.0. */
  version?: string;
  /** The description in apm.yml. Default: `targets.apm.description` of the service file, else the first sentence of the description of the model. */
  description?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. All cases must pass. `false`: no test cases. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text. Default: `now` of the test file, else the time of the build. The package keeps a given time (not the time of the build) for `decide.mjs check` (since 1.17.1). */
  now?: string;
  /** The decisions or decision services that the skill offers, by name. Default: the decision services of the model, else its top decisions. */
  decisions?: string[];
  /** The one decision service that the skill offers, instead of `decisions` (since 1.19). Default: `service` of the service file. */
  service?: string;
  /**
   * `false`: do not read the service file `<name>.service.yaml` next to the model (since 1.19). By default the build
   * reads it: `service`, `version` and `targets.apm` (`name`, `description`) are used where the input gives none.
   */
  serviceFile?: false;
}

export interface DecisionPackageResult {
  /** False when the model has an error or a test case fails. Then nothing is written. */
  ok: boolean;
  problems: Problem[];
  /** The full path of the package folder. */
  outDir?: string;
  name?: string;
  version?: string;
  /** The files that the build wrote, with paths from the package folder. */
  files?: { path: string; bytes: number }[];
  tests?: { total: number; passed: number; failed: number };
  /** The decisions that the skill offers. */
  decisions?: string[];
}

/**
 * Writes an APM package (Agent Package Manager) with one skill. The script of the skill makes the decisions of the
 * model with the engine of DMN Workbench, with no npm packages and no network. See docs/apm-package.md.
 * It does not throw for a problem in the model or the test cases: read `ok` and `problems`.
 */
export declare function buildDecisionPackage(input: DecisionPackageInput): Promise<DecisionPackageResult>;

// ------------------------------------------------------------------ a JavaScript package (since 1.20)

export interface JsPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. Default: the files next to the model. */
  imports?: { path?: string; text: string }[];
  /** The folder of the package. Default: `<name of the model file>-js` next to the model. */
  outDir?: string;
  /** The npm name of the package, also with a scope (`@team/price-check`). Default: `targets.js.name` of the service file, else from the file name. */
  name?: string;
  /** The version in package.json. Default: `version` of the service file, else the version in the package.json that is there, else 1.0.0. */
  version?: string;
  /** The description in package.json. Default: `targets.js.description` of the service file, else from the model. */
  description?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. All cases must pass. `false`: no test cases. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases, as ISO text with a time zone offset. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions or decision services that the package makes, by name. Default: the decision services of the model, else its top decisions. */
  decisions?: string[];
  /** The one decision service that the package makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read the service file `<name>.service.yaml` next to the model. */
  serviceFile?: false;
}

/** The result of `buildJsPackage`: the same fields as the result of `buildDecisionPackage`. */
export type JsPackageResult = DecisionPackageResult;

/**
 * Writes a JavaScript package (an npm package folder) that makes the decisions of the model in a browser or in Node,
 * with no server and no network: index.mjs, index.d.mts (TypeScript types from the types of the model), runtime.mjs,
 * README.md and two examples. See docs/js-package.md. It does not throw for a problem in the model or the test
 * cases: read `ok` and `problems`.
 */
export declare function buildJsPackage(input: JsPackageInput): Promise<JsPackageResult>;

// ------------------------------------------------------------------ a batch runner (since 1.21)

export interface BatchPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. Default: the files next to the model. */
  imports?: { path?: string; text: string }[];
  /** The folder of the export. Default: `<name of the model file>-batch` next to the model. */
  outDir?: string;
  /** The name of the export: small letters, digits and - . _. Default: `targets.batch.name` of the service file, else from the file name. */
  name?: string;
  /** The version of the export. Default: `version` of the service file, else the version of the export that is there, else 1.0.0. */
  version?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. All cases must pass. `false`: no test cases. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions or decision services that the export makes, by name. Default: the decision services of the model, else its top decisions. */
  decisions?: string[];
  /** The one decision service that the export makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read the service file `<name>.service.yaml` next to the model. */
  serviceFile?: false;
}

/** The result of `buildBatchPackage`: the same fields as the result of `buildDecisionPackage`. */
export type BatchPackageResult = DecisionPackageResult;

/**
 * Writes a batch export (a folder) with the runner `batch.mjs`: it makes the decisions for each case of a file (JSON
 * Lines, or CSV with a column map) and compares two exports on the same cases at one time, with Node and no install.
 * See docs/batch.md. It does not throw for a problem in the model or the test cases: read `ok` and `problems`.
 */
export declare function buildBatchPackage(input: BatchPackageInput): Promise<BatchPackageResult>;

// ------------------------------------------------------------------ a Python module and an Excel workbook (since 1.22)

export interface PythonPackageInput {
  /** The DMN file. */
  dmnPath: string;
  /** The DMN XML text, when it must not be read from `dmnPath`. */
  dmnText?: string;
  /** The imported models. The Python target does not take a model with DMN imports yet. */
  imports?: { path?: string; text: string }[];
  /** The folder of the module. Default: `<name of the model file>-python` next to the model. */
  outDir?: string;
  /** The name of the module: small letters, digits and _, not a digit first. Default: `targets.python.name` of the service file, else from the file name. */
  name?: string;
  /** The version of the module. Default: `version` of the service file, else the version of the module that is there, else 1.0.0. */
  version?: string;
  /** The test file. Default: `<name>.tests.yaml` next to the model, when it exists. All cases must pass, in the engine and in Python. `false`: no test cases, and no check. */
  tests?: string | false;
  /** The time for `now()` and `today()` in the test cases. Default: `now` of the test file, else the time of the build. */
  now?: string;
  /** The decisions or decision services that the module makes, by name. Default: the decision services of the model, else its top decisions. */
  decisions?: string[];
  /** The one decision service that the module makes, instead of `decisions`. Default: `service` of the service file. */
  service?: string;
  /** `false`: do not read the service file `<name>.service.yaml` next to the model. */
  serviceFile?: false;
}

/** The check of a translated target against the engine: the calls that ran in both, and the version of Python. */
export interface TranslationCheck {
  calls: number;
  python: string;
}

/** The result of `buildPythonPackage`: the fields of the result of `buildDecisionPackage`, and the check. */
export interface PythonPackageResult extends DecisionPackageResult {
  /** The check against the engine. Left out when there was none (no test cases, or no Python 3.9 or later: then a warning says so). */
  checked?: TranslationCheck;
}

/**
 * Writes a Python module (a folder with one .py file, Python 3.9 or later, standard library only) that makes the
 * decisions of the model, with README.md. The build runs the test cases in the module and in the engine, and stops
 * when a status, result, missing input or reason is not the same. See docs/python-excel.md. It does not throw for a
 * problem in the model or the test cases: read `ok` and `problems`.
 */
export declare function buildPythonPackage(input: PythonPackageInput): Promise<PythonPackageResult>;

export interface ExcelWorkbookInput extends Omit<PythonPackageInput, 'outDir'> {
  /** The workbook (.xlsx). Default: `<name of the model file>.xlsx` next to the model. A folder: the workbook goes into it. */
  outFile?: string;
}

/** The result of `buildExcelWorkbook`: `files` has the one workbook, `outDir` its folder. */
export type ExcelWorkbookResult = PythonPackageResult;

/**
 * Writes an Excel workbook with Python in Excel: a sheet of cases for each decision, where a =PY cell in each row
 * makes the decision, and a sheet that holds the Python code. No add-in. The build checks the code against the
 * engine as `buildPythonPackage` does. See docs/python-excel.md.
 */
export declare function buildExcelWorkbook(input: ExcelWorkbookInput): Promise<ExcelWorkbookResult>;

// ------------------------------------------------------------------ all targets (since 1.19)

/** A target of `build`, as `listTargets` and `dmn targets --json` give it. */
export interface TargetDescription {
  /** The name for `--target` and `buildTarget`. */
  name: string;
  /** What the target makes, in one or two sentences. */
  summary: string;
  /** `wizard`: built from the model and its sidecar. `decisions`: built from the decisions (or a decision service) of the model. */
  from: 'wizard' | 'decisions';
  /** What the build writes. */
  output: 'file' | 'folder';
  /** `engine`: the artifact carries the decision engine. `translated`: it has a second evaluator, checked against the engine at each build. */
  evaluator: 'engine' | 'translated';
  /** True for the target of a build that names none. */
  default: boolean;
  /** The options of `dmn build` that the target takes. */
  options: string[];
}

/** The targets of `dmn build`, in the order of the help. */
export declare function listTargets(): TargetDescription[];

/**
 * The input of `buildTarget`: the input of `compileWizard` for a wizard target, of `buildDecisionPackage` with
 * `target: 'apm'`, of `buildJsPackage` with `target: 'js'` (since 1.20), of `buildBatchPackage` with `target: 'batch'`
 * (since 1.21), of `buildPythonPackage` with `target: 'python'` or of `buildExcelWorkbook` with `target: 'excel'`
 * (since 1.22).
 */
export type BuildTargetInput =
  | CompileInput
  | (DecisionPackageInput & { target: 'apm' })
  | (JsPackageInput & { target: 'js' })
  | (BatchPackageInput & { target: 'batch' })
  | (PythonPackageInput & { target: 'python' })
  | (ExcelWorkbookInput & { target: 'excel' });
/** The result of the build function of the target (`compileWizard`, `buildDecisionPackage`, `buildJsPackage`, `buildBatchPackage`, `buildPythonPackage`, `buildExcelWorkbook`), with the target. */
export type BuildTargetResult =
  | (CompileResult & { target: 'standard' | 'confluence' })
  | (DecisionPackageResult & { target: 'apm' })
  | (JsPackageResult & { target: 'js' })
  | (BatchPackageResult & { target: 'batch' })
  | (PythonPackageResult & { target: 'python' })
  | (ExcelWorkbookResult & { target: 'excel' });

/** Builds any target of `listTargets` by its name. Default target: `standard`. It does not throw for a problem in the model: read `ok` and `problems`. */
export declare function buildTarget(input: BuildTargetInput): Promise<BuildTargetResult>;

/**
 * The identity of a built artifact: the model (name, namespace, version, SHA-256 of the text with LF line ends), each
 * model that it imports, the decision service, and the versions of the engine and of the builder. The record of
 * `decide.mjs` has these keys at its top level; the Submit message of a wizard has the hashes in `about`.
 */
export interface DecisionIdentity {
  model: {
    name: string;
    namespace: string;
    /** `version` of the service file. */
    version?: string;
    sha256: string;
    imports?: { name?: string; namespace: string; sha256: string }[];
  };
  service?: string;
  engine: string;
  builtWith: string;
}

export interface ModelTestResult {
  /** True when every test case passes. */
  ok: boolean;
  /** Problems that stopped the run (no test file, an error in the model or the service file), or warnings of a run. */
  problems: Problem[];
  /** The name of the model. */
  model?: string;
  testsPath?: string;
  outcome?: {
    total: number;
    passed: number;
    failed: number;
    cases: { name: string; pass: boolean; mismatches?: { decision: string; expected: unknown; actual: unknown }[]; problems?: string[] }[];
  };
  ms?: number;
  /** The time for `now()` and `today()` of the run, when the option or the test file (`now:`) gave one. */
  now?: string;
  /** The decision service that the cases ran as (since 1.19): `service`, else `service` of the service file. */
  service?: string;
}

/**
 * Runs the test cases of a model (`<name>.tests.yaml` next to it, or `testsPath`): the same rule as the workbench. `now` wins over `now:` of the test file.
 * Since 1.19 the cases run as a build of `--target apm` runs them: as `service`, or as `decisions`, else as `service` of `<name>.service.yaml`
 * next to the model (`serviceFile: false`: do not read it).
 */
export declare function testModel(input: { dmnPath: string; testsPath?: string; now?: string; service?: string; decisions?: string[]; serviceFile?: false }): ModelTestResult;
/** The result of `testModel` as JUnit XML, for a CI system. */
export declare function junitReport(result: ModelTestResult, fileName: string): string;
/** The result of `testModel` as text: one line for each case, then the count. */
export declare function textReport(result: ModelTestResult): string;
/** The report when the tests did not run (`outcome` is missing): JUnit XML with one error, JSON or text (since 1.17.1). */
export declare function errorReport(reporter: 'text' | 'json' | 'junit', problems: Problem[], fileName: string): string;
