/**
 * The command `dmn` of the npm package @trohde/dmn: builds or checks a wizard from a DMN file and its sidecar,
 * without the workbench.
 * It also builds an APM package with a decision skill, a JavaScript package, a batch runner, a Python module or an
 * Excel workbook with Python in Excel, and runs the test cases of a model.
 *
 *   dmn build model.dmn [--sidecar x.yaml] [--out x.html]
 *   dmn build model.dmn --target apm [--out folder]
 *   dmn build model.dmn --target js [--out folder]
 *   dmn build model.dmn --target batch [--out folder]
 *   dmn build model.dmn --target python [--out folder]
 *   dmn build model.dmn --target excel [--out file.xlsx]
 *   dmn check model.dmn
 *   dmn test model.dmn [--reporter junit]
 *   dmn prove model.dmn [--out folder] [--empty]
 *   dmn help [build | check | test | targets | sidecar | tests | service | decide | all]
 *
 * The help texts are in cli-help.ts.
 * The command and its options are a public interface: see docs/wizard-compiler.md.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { COMPILER_API_VERSION, buildBatchPackage, buildDecisionPackage, buildExcelWorkbook, buildJsPackage, buildPythonPackage, compileWizard, errorReport, formatProblems, junitReport, parseSidecarYaml, readOverrides, testClock, testModel, textReport, type CompileInput } from './compile';
import { BUILD_OPTIONS, DEFAULT_TARGET, findOption, findTarget, listTargets, optionFitsTarget, quotedList, targetNames, whereAllowed } from './targets';
import { HELP_NAMES, OVERVIEW, helpOf, wrap } from './cli-help';
import { WIZARD_VERSION } from './version';
import { isModelFileName, modelInputs, overwriteProblem, placeProblem } from './out-guard';
import { runSource, SOURCE_COMMANDS } from './cli-decide';
import { testLimits } from './cli-explore';
import { watchTests } from './cli-watch';
import { runProve } from './cli-prove';

/** The help of the commands, with their options (a test compares them with the list in targets.ts). */
export { USAGE } from './cli-help';

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
  stdin?: () => string;
  signal?: AbortSignal;
}

/** The options that take a value (also their short names), and the options that take none. The list is in targets.ts. */
const VALUE_OPTIONS = BUILD_OPTIONS.filter((o) => o.value).flatMap((o) => (o.alias ? [o.name, o.alias] : [o.name]));
const FLAGS = [...BUILD_OPTIONS.filter((o) => !o.value).map((o) => o.name), '-h', '--help'];
/** The problems of a build that come from the command line: the exit code is 2. */
const COMMAND_LINE = new Set(['name', 'version', 'now', 'decision', 'service', 'out']);

/** Runs the command with the arguments after the program name. Gives the exit code. Never throws for a wrong input. */
export async function runCli(argv: string[], io: CliIo = { out: (t) => console.log(t), err: (t) => console.error(t) }): Promise<number> {
  try {
    return await runCommand(argv, io);
  } catch (e) {
    // a fault of the file system (a folder where a file must be, no right to write): one line, no stack trace
    const message = `${(e as Error)?.message ?? String(e)}`.split('\n')[0];
    if (argv.includes('--json')) io.out(JSON.stringify({ ok: false, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, problems: [{ severity: 'error', path: '', message }] }, null, 2));
    else io.err(`dmn stopped: ${message}`);
    return 1;
  }
}

/** The commands of `dmn`. */
const COMMANDS = ['build', 'check', 'test', ...SOURCE_COMMANDS, 'prove', 'targets', 'help'];

/**
 * A word that is not a command, but that a user (or an agent) tries: what to do instead. The black box test of
 * 2026-12-12 tried `help sidecar`, `init` and `sidecar`; `decide` is the next try after a build.
 */
const DECIDE = 'Try "dmn decide model.dmn --input inputs.json". See "dmn help decide".';
const INSTEAD: Readonly<Record<string, string>> = {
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
  list: 'To list the targets of "build", use "dmn targets".',
};

/** The place of `--`: the arguments after it are files, not options. */
const optionsEnd = (argv: string[]) => (argv.includes('--') ? argv.indexOf('--') : argv.length);

async function runCommand(argv: string[], io: CliIo): Promise<number> {
  const command = argv[0];
  // one line that says what is wrong, and where the help is: the full help would hide the line (black box test)
  const usage = (message: string) => {
    io.err(`${message}\n${COMMANDS.includes(command) && command !== 'help' ? `Run "dmn help ${command}" for the options of "${command}".` : 'Run "dmn help" for the commands.'}`);
    return 2;
  };
  if (command === 'help' || command === '--help' || command === '-h') {
    const name = argv[1];
    const text = helpOf(name);
    if (text === undefined) {
      io.err(`There is no help for "${name}". The help: dmn help ${HELP_NAMES.join(' | ')}, or a target: ${targetNames().join(', ')}.`);
      return 2;
    }
    io.out(text);
    return 0;
  }
  if (command === '--version' || command === '-v' || command === 'version') {
    io.out(`dmn ${WIZARD_VERSION} (compiler API ${COMPILER_API_VERSION})`);
    return 0;
  }
  if (command === undefined) {
    io.err(`Give a command.\n\n${OVERVIEW}`);
    return 2;
  }
  if (!COMMANDS.includes(command)) {
    const instead = INSTEAD[command.toLowerCase()];
    return usage(`There is no command "${command}". The commands: ${COMMANDS.join(', ')}.${instead ? ` ${instead}` : ''}`);
  }
  // `dmn build --help`: the help of that command, not a build
  if (argv.slice(1, optionsEnd(argv)).some((a) => a === '-h' || a === '--help')) {
    io.out(helpOf(command)!);
    return 0;
  }
  if (command === 'targets') return runTargets(argv.slice(1), io, usage);
  if (SOURCE_COMMANDS.includes(command)) return runSource(command, argv.slice(1), io);
  if (command === 'prove') return runProve(argv.slice(1), io);

  let input: string | undefined;
  const options: Record<string, string> = {};
  const given: string[] = [];
  const decisions: string[] = [];
  let noSidecar = false;
  let noTests = false;
  let json = false;
  let watch = false;
  let challenge = false;
  const isOption = (v: string) => VALUE_OPTIONS.includes(v) || FLAGS.includes(v) || /^--[a-z-]+=/.test(v);
  let rest = false;
  for (let i = 1; i < argv.length; i++) {
    let a = argv[i];
    let inline: string | undefined;
    // --option=value
    const eq = !rest && /^(--[a-z-]+)=([\s\S]*)$/.exec(a);
    if (eq) { a = eq[1]; inline = eq[2]; }
    if (!rest && a === '--') { rest = true; continue; }
    if (!rest && VALUE_OPTIONS.includes(a)) {
      const value = inline ?? argv[++i];
      // another option is not a value: `--out --json` would write a file with the name --json; "-x stays" is a value
      if (value === undefined || (inline === undefined && isOption(value))) return usage(`The option ${a} needs a value.`);
      // an empty path ("--out=", or a variable of a script that is empty) must not write to the current folder
      if (!value.trim() && (findOption(a)?.value === '<file>' || a === '--overrides')) return usage(`The option ${a} needs a value: it is empty.`);
      if (a === '--decision') decisions.push(value);
      else options[a === '-o' ? '--out' : a] = value;
      given.push(a === '-o' ? '--out' : a);
    } else if (!rest && inline !== undefined) return usage(`The option ${a} takes no value.`);
    else if (rest) {
      if (input === undefined) input = a;
      else return usage(`Give one input file. "${a}" is one too many.`);
    } else if (a === '--watch' && command === 'test') watch = true;
    else if (a === '--challenge' && command === 'test') challenge = true;
    else if (a === '--no-sidecar') { noSidecar = true; given.push(a); }
    else if (a === '--no-tests') { noTests = true; given.push(a); }
    else if (a === '--json') { json = true; given.push(a); }
    else if (a.startsWith('-')) return usage(`Unknown option "${a}".`);
    else if (input === undefined) input = a;
    else return usage(`Give one input file. "${a}" is one too many.`);
  }
  if (!input) return usage(command === 'test' ? 'Give the DMN file.' : 'Give the DMN file or the sidecar file.');
  if (!existsSync(input)) return usage(`The file "${input}" does not exist.`);
  if (command === 'test') {
    const wrong = given.find((o) => !findOption(o)?.test);
    if (wrong) return usage(`${wrong} is not an option of "test".`);
    if (json && options['--reporter'] !== undefined) return usage('Give --json or --reporter, not both: --json is --reporter json.');
    if (options['--out'] !== undefined && existsSync(options['--out']) && statSync(options['--out']).isDirectory()) return usage(`--out "${options['--out']}" is a folder. Give a file for the report.`);
    if (options['--service'] !== undefined && decisions.length) return usage('Give --service or --decision, not both: --service is one decision service.');
    if (challenge) {
      if (watch || options['--out'] || options['--reporter'] || decisions.length > 1) return usage('Use --challenge with one decision or service. Leave out --watch, --out and --reporter. Use --json for a script.');
      return testLimits(input, { ...options, '--decision': decisions[0] }, io, json);
    }
    if (watch) {
      if (json || options['--out'] || (options['--reporter'] && options['--reporter'] !== 'text')) return usage('--watch writes text to the terminal. Leave out --json, --out and other reporters.');
      if (!/\.(dmn|xml)$/i.test(input) || !statSync(input).isFile()) return usage('Give a DMN file to watch.');
      const time = testClock(options['--now'], '--now');
      if (time.error) return usage(time.error);
      return watchTests({ dmnPath: input, testsPath: options['--tests'], now: options['--now'], service: options['--service'], decisions }, io, io.signal);
    }
    return runTests(input, options, decisions, json, io, usage);
  }
  const target = findTarget(options['--target'] ?? DEFAULT_TARGET);
  if (!target) return usage(`--target must be ${quotedList(targetNames())}, not "${options['--target']}".`);
  const wrong = given.find((o) => !optionFitsTarget(findOption(o)!, target));
  if (wrong) {
    const option = findOption(wrong)!;
    const forAWizard = target.from !== 'wizard' && option.targets.includes('wizard');
    return usage(forAWizard ? `${wrong} is not for --target ${target.name}: the package has no wizard.` : `${wrong} is only for ${whereAllowed(option)}.`);
  }
  if (target.from === 'decisions') {
    if (command === 'check') return usage(`"check" is for a wizard. For --target ${target.name}, use "build" (it checks the model and runs the tests) or "test".`);
    if (noTests && options['--tests'] !== undefined) return usage('Give --tests or --no-tests, not both.');
    if (options['--service'] !== undefined && decisions.length) return usage('Give --service or --decision, not both: --service is one decision service.');
    return runDecisionTarget(target.name, input, options, decisions, noTests, json, io, usage);
  }
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (!isModel && (options['--sidecar'] || noSidecar)) return usage('The input is a sidecar already: --sidecar and --no-sidecar are for a DMN file.');
  if (isModel && options['--dmn']) return usage('The input is a DMN file already: --dmn is for a sidecar.');
  if (noSidecar && options['--sidecar']) return usage('Give --sidecar or --no-sidecar, not both.');
  if (options['--script-base'] !== undefined && options['--scripts'] !== 'external') return usage('--script-base is only for --scripts external.');
  if (options['--target'] === 'confluence' && options['--scripts'] === 'external') return usage('--target confluence has its scripts inline: leave out --scripts external.');

  const base = input.replace(/(\.wizard)?\.(ya?ml|dmn|xml)$/i, '');
  const files: CompileInput = {};
  if (isModel) {
    files.dmnPath = input;
    const sidecar = noSidecar ? undefined : options['--sidecar'] ?? [`${base}.wizard.yaml`, `${base}.wizard.yml`].find((p) => existsSync(p));
    if (sidecar !== undefined) {
      if (!existsSync(sidecar)) return usage(`The sidecar file "${sidecar}" does not exist.`);
      files.sidecarPath = sidecar;
    }
  } else {
    files.sidecarPath = input;
    if (options['--dmn'] !== undefined) files.dmnPath = options['--dmn'];
  }
  if (options['--overrides'] !== undefined) {
    const read = readOverrides(options['--overrides']);
    if (read.error) return usage(read.error);
    files.sidecarOverrides = read.overrides;
  }
  if (options['--scripts'] !== undefined) files.scripts = options['--scripts'] as CompileInput['scripts'];
  if (options['--script-base'] !== undefined) files.scriptBaseUrl = options['--script-base'];
  if (options['--target'] !== undefined) files.target = options['--target'] as CompileInput['target'];
  if (options['--built-at'] !== undefined) files.builtAt = options['--built-at'];
  const check = command === 'check';
  if (!check) files.outPath = options['--out'] ?? `${base}.wizard.html`;
  else if (options['--out'] !== undefined) return usage('"check" writes nothing: --out is for "build".');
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
      ...(result.outPath ? { outPath: result.outPath, bytes: result.bytes } : {}),
      ...(result.scripts && !check ? { scripts: result.scripts.map(({ role, name, url, path, bytes }) => ({ role, name, url, path, bytes })) } : {}),
    }, null, 2));
    return result.ok ? 0 : outPathFault(result.problems) ? 2 : 1;
  }
  // the same problem from two places (two decisions with one name) is said one time
  const problems = result.problems.filter((p, i) => result.problems.findIndex((q) => q.severity === p.severity && q.path === p.path && q.message === p.message) === i);
  if (problems.length) io.err(formatProblems(problems, shown));
  if (!result.ok) {
    const n = problems.filter((p) => p.severity === 'error').length;
    io.err(`\n${check ? 'Not valid' : 'Not built'}: ${n} error${n === 1 ? '' : 's'}.`);
    return outPathFault(problems) ? 2 : 1;
  }
  // what the mode means, and where the words come from: "form wizard" alone said nothing to a newcomer
  // (a second black box test: "a step for each input" was wrong for a sidecar with steps of its own)
  const kind = result.mode === 'guided' ? 'guided wizard (the model chooses each question)' : 'form wizard (it asks for the inputs, then shows the decision)';
  const plain = files.sidecarPath === undefined && !noSidecar ? `It has no sidecar, so it shows the names of the model. For your own words, order and look, write ${basename(base)}.wizard.yaml: see "dmn help sidecar".` : '';
  // a sidecar found next to the model: say that the build used it
  const found = isModel && files.sidecarPath !== undefined ? basename(files.sidecarPath) : undefined;
  if (check) io.out(`OK: ${shown}${found ? ` (the sidecar of ${basename(input)})` : ''} is a valid ${kind}.${plain ? ` ${plain}` : ''}`);
  else {
    io.out(`Wrote ${result.outPath} (${Math.round((result.bytes ?? 0) / 1024)} KB, ${result.mode} wizard${found ? `, with the sidecar ${found}` : ''}).${plain ? ` ${plain}` : ''}`);
    for (const file of result.scripts ?? []) io.out(`Wrote ${file.path} (${Math.round(file.bytes / 1024)} KB, the ${file.role} script). The HTML file loads it from ${file.url}`);
  }
  return 0;
}

/** A wrong output path of a wizard (the name of a model file, a file that the build reads): a wrong command line. */
const outPathFault = (problems: { severity: string; path: string }[]) => problems.some((p) => p.severity === 'error' && p.path === 'outPath');

/** The DMN file of a sidecar: --dmn, else "model.file" of the sidecar, next to it. */
function modelOfSidecar(sidecar: string, dmn: string | undefined): string | { error: string } {
  if (dmn !== undefined) return dmn;
  const data = parseSidecarYaml(readFileSync(sidecar, 'utf8')).data as { model?: { file?: unknown } } | null;
  const named = typeof data?.model?.file === 'string' ? data.model.file : undefined;
  if (!named) return { error: `The sidecar "${sidecar}" does not name its DMN file ("model.file"). Give the DMN file.` };
  return resolve(dirname(sidecar), basename(named.trim()));
}

async function runDecisionTarget(target: string, input: string, options: Record<string, string>, decisions: string[], noTests: boolean, json: boolean, io: CliIo, usage: (m: string) => number): Promise<number> {
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (isModel && options['--dmn']) return usage('The input is a DMN file already: --dmn is for a sidecar.');
  const dmnPath = isModel ? input : modelOfSidecar(input, options['--dmn']);
  if (typeof dmnPath !== 'string') return usage(dmnPath.error);
  if (!existsSync(dmnPath)) return usage(`The DMN file "${dmnPath}" does not exist.`);
  if (options['--tests'] !== undefined && !existsSync(options['--tests'])) return usage(`The test file "${options['--tests']}" does not exist.`);
  const build = (target === 'js' ? buildJsPackage : target === 'batch' ? buildBatchPackage : target === 'python' ? buildPythonPackage : target === 'excel' ? buildExcelWorkbook : buildDecisionPackage) as typeof buildDecisionPackage;
  const result: Awaited<ReturnType<typeof buildPythonPackage>> = await build({
    dmnPath,
    ...(options['--out'] !== undefined ? (target === 'excel' ? { outFile: options['--out'] } : { outDir: options['--out'] }) : {}),
    ...(options['--name'] !== undefined ? { name: options['--name'] } : {}),
    ...(options['--package-version'] !== undefined ? { version: options['--package-version'] } : {}),
    ...(options['--description'] !== undefined ? { description: options['--description'] } : {}),
    ...(noTests ? { tests: false as const } : options['--tests'] !== undefined ? { tests: options['--tests'] } : {}),
    ...(options['--now'] !== undefined ? { now: options['--now'] } : {}),
    ...(decisions.length ? { decisions } : {}),
    ...(options['--service'] !== undefined ? { service: options['--service'] } : {}),
  });
  // a wrong option value (name, version, time, decision, a file as the folder) is a wrong command line
  const code = result.ok ? 0 : result.problems.some((p) => p.severity === 'error' && COMMAND_LINE.has(p.path)) ? 2 : 1;
  if (json) {
    io.out(JSON.stringify({ ok: result.ok, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, target, problems: result.problems, ...(result.ok ? { outDir: result.outDir, name: result.name, packageVersion: result.version, decisions: result.decisions, files: result.files } : {}), ...(result.tests ? { tests: result.tests } : {}), ...(result.checked ? { checked: result.checked } : {}) }, null, 2));
    return code;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, basename(dmnPath)));
  if (!result.ok) {
    io.err('\nNot built.');
    return code;
  }
  const skipped = result.tests?.skipped ? ` (${result.tests.skipped} with no expected values)` : '';
  // no test file: say what a test file gives, and where its format is (black box test: the format was a guess)
  const tests = result.tests ? `, ${result.tests.passed} of ${result.tests.total} test cases pass${skipped}` : noTests ? ', no test cases: --no-tests' : `, no test cases: add ${basename(dmnPath).replace(/\.(dmn|xml)$/i, '')}.tests.yaml to check the decisions, see "dmn help tests"`;
  const made = (result.decisions ?? []).map((d) => `"${d}"`).join(', ');
  if (target === 'js') {
    io.out(`Wrote the JavaScript package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve(result.outDir ?? '', 'examples', 'node.mjs')}"`);
    return 0;
  }
  const checked = result.checked ? ` The build compared it with the engine: ${result.checked.calls} calls in Python ${result.checked.python}, all the same.` : '';
  if (target === 'python') {
    io.out(`Wrote the Python module ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).${checked}`);
    io.out(`It makes: ${made}. Try it: python "${resolve(result.outDir ?? '', `${result.name}.py`)}" --help`);
    io.out(`Decide a case: python "${resolve(result.outDir ?? '', `${result.name}.py`)}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
    return 0;
  }
  if (target === 'excel') {
    io.out(`Wrote the Excel workbook ${resolve(result.outDir ?? '', result.files?.[0]?.path ?? '')} (${Math.round((result.files?.[0]?.bytes ?? 0) / 1024)} KB${tests}).${checked}`);
    io.out(`It makes: ${made}. Open it in Excel with Python in Excel: a =PY cell in the column Status of each row makes the decision.`);
    return 0;
  }
  if (target === 'batch') {
    io.out(`Wrote the batch runner ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
    io.out(`It makes: ${made}. Try it: node "${resolve(result.outDir ?? '', 'batch.mjs')}" --help`);
    return 0;
  }
  io.out(`Wrote the APM package ${result.name} ${result.version} in ${result.outDir} (${result.files?.length ?? 0} files${tests}).`);
  const script = resolve(result.outDir ?? '', '.apm', 'skills', result.name ?? '', 'scripts', 'decide.mjs');
  io.out(`The skill makes: ${made}. Try it: node "${script}" describe`);
  io.out(`Decide a case: node "${script}" decide inputs.json (the inputs as JSON, see "dmn help decide")`);
  return 0;
}

/** `dmn targets`: the targets of `build`, from the registry, as text or as JSON. */
function runTargets(args: string[], io: CliIo, usage: (m: string) => number): number {
  const wrong = args.find((a) => a !== '--json');
  if (wrong) return usage(`"targets" takes only --json, not "${wrong}".`);
  const list = listTargets();
  if (args.includes('--json')) {
    io.out(JSON.stringify({ ok: true, apiVersion: COMPILER_API_VERSION, version: WIZARD_VERSION, targets: list }, null, 2));
    return 0;
  }
  const lines = list.flatMap((t) => [
    `${t.name}${t.name === DEFAULT_TARGET ? ' (default)' : ''}: from the ${t.from === 'wizard' ? 'model and its sidecar' : 'decisions of the model'}, writes a ${t.output}`,
    ...wrap(t.summary, 100).map((l) => `  ${l}`),
    ...(t.options.length ? wrap(`Options: ${t.options.join(', ')}`, 100).map((l) => `  ${l}`) : []),
  ]);
  io.out(lines.join('\n'));
  return 0;
}

function runTests(input: string, options: Record<string, string>, decisions: string[], json: boolean, io: CliIo, usage: (m: string) => number): number {
  if (!/\.(dmn|xml)$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn).`);
  const reporter = json ? 'json' : options['--reporter'] ?? 'text';
  if (reporter !== 'text' && reporter !== 'json' && reporter !== 'junit') return usage(`--reporter must be "text", "json" or "junit", not "${reporter}".`);
  if (options['--tests'] !== undefined && !existsSync(options['--tests'])) return usage(`The test file "${options['--tests']}" does not exist.`);
  // a wrong report path must not replace the model, its test file or another file of the model (since 1.27.2)
  const out = options['--out'];
  if (out !== undefined) {
    if (isModelFileName(out)) return usage(`--out "${out}" has the name of a model file (.dmn, .tests.yaml, .wizard.yaml or .service.yaml). Give a file for the report, for example report.json or junit.xml.`);
    const stop = overwriteProblem([out], [...modelInputs(input), ...(options['--tests'] !== undefined ? [options['--tests']] : [])]) ?? placeProblem(out);
    if (stop) return usage(stop);
  }
  const result = testModel({
    dmnPath: input,
    ...(options['--tests'] !== undefined ? { testsPath: options['--tests'] } : {}),
    ...(options['--now'] !== undefined ? { now: options['--now'] } : {}),
    ...(options['--service'] !== undefined ? { service: options['--service'] } : {}),
    ...(decisions.length ? { decisions } : {}),
  });
  // a wrong --now, --service or --decision, or no test file: a wrong command line
  const code = result.problems.some((p) => p.severity === 'error' && (p.path === 'now' || p.path === 'service' || p.path === 'decision' || /^There is no test file/.test(p.message))) ? 2 : 1;
  if (!result.outcome) {
    // the report file of an earlier run must not stay: a CI step that always publishes it would show it as green
    if (options['--out'] !== undefined) {
      mkdirSync(dirname(resolve(options['--out'])), { recursive: true });
      writeFileSync(options['--out'], errorReport(reporter, result.problems, basename(input)), 'utf8');
    }
    if (reporter === 'json' && options['--out'] === undefined) io.out(JSON.stringify({ ok: false, problems: result.problems }, null, 2));
    else io.err(`${formatProblems(result.problems, basename(input))}\n\nThe tests did not run.${options['--out'] !== undefined ? ` Wrote the error to ${resolve(options['--out'])}.` : ''}`);
    return code;
  }
  // warnings (of the service file, of the model) go to stderr: the report stays as it is
  if (result.problems.length) io.err(formatProblems(result.problems, basename(input)));
  const report = reporter === 'junit' ? junitReport(result, basename(input)) : reporter === 'json' ? JSON.stringify({ ok: result.ok, model: result.model, ...(result.service !== undefined ? { service: result.service } : {}), tests: result.testsPath, ...(result.now ? { now: result.now } : {}), ...result.outcome }, null, 2) : textReport(result);
  if (options['--out'] !== undefined) {
    mkdirSync(dirname(resolve(options['--out'])), { recursive: true });
    writeFileSync(options['--out'], report.endsWith('\n') ? report : report + '\n', 'utf8');
    io.out(`${result.outcome.passed} of ${result.outcome.total} test cases pass${result.outcome.skipped ? ` (${result.outcome.skipped} with no expected values)` : ''}. Wrote ${resolve(options['--out'])}.`);
  } else io.out(report.replace(/\n$/, ''));
  return result.ok ? 0 : 1;
}
