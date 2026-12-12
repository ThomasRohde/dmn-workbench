/**
 * The targets of a build, in one list: what `dmn build --target <name>` makes. No files and no Node, so a
 * host and the workbench can read the list too.
 *
 * Each place that names the targets takes them from here: the check and the help of the command line, the check
 * of the build options of a host, the input schema of the action `build_wizard`, the check of `compileWizard`.
 * A test compares the list with `index.d.ts` and with docs/wizard-compiler.md. A new target is a new entry here,
 * its options in `BUILD_OPTIONS`, and its build function in the command line.
 */

/** The targets that make a wizard (one HTML file). `compileWizard` takes them as `target`. */
export const WIZARD_TARGETS = ['standard', 'confluence'] as const;
/** Where a built wizard will run. See `CompileInput.target`. */
export type WizardTarget = (typeof WIZARD_TARGETS)[number];

export interface TargetInfo {
  name: string;
  /**
   * What the target is built from. `wizard`: the model and its sidecar, as a questionnaire for people.
   * `decisions`: the decisions (or decision services) of the model, for a program or an agent.
   */
  from: 'wizard' | 'decisions';
  /** What the build writes: one file, or a folder. */
  output: 'file' | 'folder';
  /**
   * `engine`: the artifact carries the decision engine, so it gives the results of the engine by design.
   * `translated`: the artifact has a second evaluator made from the model (for example code in another language);
   * its build must then compare it with the engine on the test cases.
   */
  evaluator: 'engine' | 'translated';
  /** What the target makes, in one or two sentences: for the help, `dmn targets` and the Workbench. */
  summary: string;
  /** What the target makes, in a few words: for the list of targets in `dmn --help`. */
  short: string;
}

export const TARGETS: readonly TargetInfo[] = [
  {
    name: 'standard',
    from: 'wizard',
    output: 'file',
    evaluator: 'engine',
    short: 'a wizard: one HTML file for a browser, Teams or a SharePoint page',
    summary: 'A wizard for a browser, a file, Teams, a SharePoint page.',
  },
  {
    name: 'confluence',
    from: 'wizard',
    output: 'file',
    evaluator: 'engine',
    short: 'a wizard for a Confluence Cloud page (the macro HTML Just Add+)',
    summary: 'A wizard for the HTML macro "HTML Just Add+" in a Confluence Cloud page (paste the whole file into the macro body). No Submit, no Print, but the button "Copy for Confluence".',
  },
  {
    name: 'apm',
    from: 'decisions',
    output: 'folder',
    evaluator: 'engine',
    short: 'an APM package: a skill for an agent, with a script that decides',
    summary: 'Not a wizard but an APM package (a folder) with one skill. The skill has a script that makes the decisions of the model with the engine: the same inputs give the same result.',
  },
  {
    name: 'js',
    from: 'decisions',
    output: 'folder',
    evaluator: 'engine',
    short: 'a JavaScript package with TypeScript types, for a program or a web page',
    summary: 'Not a wizard but a JavaScript package (a folder) for a program or a web page: the decisions of the model with the engine, with TypeScript types. No server and no network.',
  },
  {
    name: 'batch',
    from: 'decisions',
    output: 'folder',
    evaluator: 'engine',
    short: 'a batch runner: decides each row of a CSV or JSON Lines file, compares versions',
    summary: 'Not a wizard but a batch runner (a folder) for Node: it makes the decisions for each case of a file (JSON Lines, or CSV with a column map), and compares two versions of the model on the same cases.',
  },
  {
    name: 'python',
    from: 'decisions',
    output: 'folder',
    evaluator: 'translated',
    short: 'a Python module: one .py file, standard library only',
    summary: 'Not a wizard but a Python module (a folder with one .py file, standard library only) that makes the decisions of the model. The build compares it with the engine on the test cases.',
  },
  {
    name: 'excel',
    from: 'decisions',
    output: 'file',
    evaluator: 'translated',
    short: 'an Excel workbook that decides each row with Python in Excel',
    summary: 'Not a wizard but an Excel workbook (.xlsx) with Python in Excel: type the inputs of a case in a row, and a =PY cell gives the decision and the reason. No add-in. The build compares the Python code with the engine on the test cases.',
  },
];

/** The default target of `build` and `check`. */
export const DEFAULT_TARGET = 'standard';

export const targetNames = (): string[] => TARGETS.map((t) => t.name);
export const findTarget = (name: string): TargetInfo | undefined => TARGETS.find((t) => t.name === name);

/** Names in a list for a message: `"a", "b" or "c"`. */
export function quotedList(names: readonly string[], word = 'or'): string {
  const q = names.map((n) => `"${n}"`);
  return q.length <= 1 ? q.join('') : `${q.slice(0, -1).join(', ')} ${word} ${q[q.length - 1]}`;
}

/** An option of the command line, and where it is allowed. */
export interface BuildOption {
  /** The option, for example `--out`. */
  name: string;
  /** Another name, for example `-o`. */
  alias?: string;
  /** The name of the value in the help (`<file>`). Without it, the option is a flag. */
  value?: string;
  /** May be given more than one time (each value is kept). */
  repeat?: boolean;
  /**
   * The targets of `build` that take it: target names, or `wizard` / `decisions` for every target built from that.
   * `all`: every target. Empty: no target (an option of `test` only).
   */
  targets: readonly string[];
  /** Taken by `test`. */
  test?: boolean;
}

/** The options of `build`, `check` and `test`. The help text of each option stays in the usage of the command line. */
export const BUILD_OPTIONS: readonly BuildOption[] = [
  { name: '--out', alias: '-o', value: '<file>', targets: ['all'], test: true },
  { name: '--json', targets: ['all'], test: true },
  { name: '--target', value: '<where>', targets: ['all'] },
  { name: '--dmn', value: '<file>', targets: ['all'] },
  { name: '--sidecar', value: '<file>', targets: ['wizard'] },
  { name: '--no-sidecar', targets: ['wizard'] },
  { name: '--scripts', value: '<where>', targets: ['wizard'] },
  { name: '--script-base', value: '<addr>', targets: ['wizard'] },
  { name: '--built-at', value: '<value>', targets: ['wizard'] },
  { name: '--overrides', value: '<value>', targets: ['wizard'] },
  { name: '--name', value: '<name>', targets: ['decisions'] },
  { name: '--package-version', value: '<v>', targets: ['decisions'] },
  { name: '--description', value: '<text>', targets: ['apm', 'js'] },
  { name: '--service', value: '<name>', targets: ['decisions'], test: true },
  { name: '--decision', value: '<name>', repeat: true, targets: ['decisions'], test: true },
  { name: '--tests', value: '<file>', targets: ['decisions'], test: true },
  { name: '--no-tests', targets: ['decisions'] },
  { name: '--now', value: '<time>', targets: ['decisions'], test: true },
  { name: '--reporter', value: '<form>', targets: [], test: true },
  { name: '--watch', targets: [], test: true },
  { name: '--challenge', targets: [], test: true },
];

export const findOption = (name: string): BuildOption | undefined => BUILD_OPTIONS.find((o) => o.name === name || o.alias === name);

/** True when `build --target <target>` takes the option. */
export function optionFitsTarget(option: BuildOption, target: TargetInfo): boolean {
  return option.targets.some((t) => t === 'all' || t === target.name || t === target.from);
}

/** A target as `listTargets` and `dmn targets --json` give it (since 1.19). */
export interface TargetDescription {
  name: string;
  summary: string;
  from: TargetInfo['from'];
  output: TargetInfo['output'];
  evaluator: TargetInfo['evaluator'];
  /** True for the target of a build that names none. */
  default: boolean;
  /** The options of `build` that this target takes. */
  options: string[];
}

/** The targets of `build`, with the options of each: for a host, the Workbench and `dmn targets`. */
export function listTargets(): TargetDescription[] {
  return TARGETS.map((t) => ({
    name: t.name,
    summary: t.summary,
    from: t.from,
    output: t.output,
    evaluator: t.evaluator,
    default: t.name === DEFAULT_TARGET,
    options: BUILD_OPTIONS.filter((o) => o.name !== '--target' && optionFitsTarget(o, t)).map((o) => o.name),
  }));
}

/** Where an option is allowed, in words: `"test" and --target apm`, `--target apm`, `"test"`. */
export function whereAllowed(option: BuildOption): string {
  const targets = TARGETS.filter((t) => optionFitsTarget(option, t)).map((t) => `--target ${t.name}`);
  const all = [...(option.test ? ['"test"'] : []), ...targets];
  return all.length <= 1 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
}
