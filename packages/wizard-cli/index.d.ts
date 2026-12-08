/**
 * dmn-wizard: the wizard compiler of DMN Workbench.
 *
 * This file is the public interface, version 1 (`COMPILER_API_VERSION`). A later 1.x version of DMN Workbench
 * can add an optional field or a new function. What is here keeps its name and its meaning.
 * The reference is docs/wizard-compiler.md of https://github.com/ThomasRohde/dmn-workbench .
 */

/** The version of this interface. It goes up only when something here changes its meaning or goes away. */
export declare const COMPILER_API_VERSION: 1;
/** The version of DMN Workbench that this compiler belongs to, for example "1.6.0". */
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
