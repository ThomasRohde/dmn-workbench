/**
 * The command `dmn-wizard`: builds or checks a wizard from a DMN file and its sidecar, without the workbench.
 *
 *   dmn-wizard build model.dmn [--sidecar x.yaml] [--out x.html]
 *   dmn-wizard check model.dmn
 *
 * The command and its options are a public interface: see docs/wizard-compiler.md.
 */
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { COMPILER_API_VERSION, compileWizard, formatProblems, readOverrides, type CompileInput } from './compile';
import { WIZARD_VERSION } from './version';

export const USAGE = `Usage:
  dmn-wizard build <model.dmn | sidecar.yaml> [options]   build the wizard: one HTML file
  dmn-wizard check <model.dmn | sidecar.yaml> [options]   only check the model and the sidecar; write nothing
  dmn-wizard --version
  dmn-wizard --help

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
  --target <where>       "standard" (default): a browser, a file, Teams, a SharePoint page. "confluence": the HTML
                         macro "HTML Just Add+" in a Confluence Cloud page (paste the whole file into the macro body).
                         No Submit, no Print, but the button "Copy for Confluence".
  --built-at <value>     The build time in the file. "inputs" (default): the newest change time of the model and
                         the sidecar, so the same files give the same bytes. "now", "none", or a text of your own.
  --overrides <value>    Values to put on the sidecar for this build: a JSON or YAML file, or JSON text that starts
                         with "{". A map is merged key by key, null removes a key, every other value replaces.
  --json                 Print the result as JSON (for a script): ok, mode, problems, outPath, bytes, scripts.

Exit code: 0 when it worked, 1 when the model or the sidecar has an error, 2 for a wrong command line.`;

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
}

const VALUE_OPTIONS = ['--sidecar', '--dmn', '-o', '--out', '--scripts', '--script-base', '--target', '--built-at', '--overrides'];

/** Runs the command with the arguments after the program name. Gives the exit code. Never throws for a wrong input. */
export async function runCli(argv: string[], io: CliIo = { out: (t) => console.log(t), err: (t) => console.error(t) }): Promise<number> {
  const usage = (message: string) => {
    io.err(`${message}\n\n${USAGE}`);
    return 2;
  };
  if (argv.includes('-h') || argv.includes('--help') || argv[0] === 'help') {
    io.out(USAGE);
    return 0;
  }
  if (argv[0] === '--version' || argv[0] === '-v' || argv[0] === 'version') {
    io.out(`dmn-wizard ${WIZARD_VERSION} (compiler API ${COMPILER_API_VERSION})`);
    return 0;
  }
  const command = argv[0];
  if (command !== 'build' && command !== 'check') return usage(command ? `Unknown command "${command}".` : 'Give a command: build or check.');

  let input: string | undefined;
  const options: Record<string, string> = {};
  let noSidecar = false;
  let json = false;
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (VALUE_OPTIONS.includes(a)) {
      const value = argv[++i];
      // another option is not a value: `--out --json` would write a file with the name --json
      if (value === undefined || /^--?[a-z]/i.test(value)) return usage(`The option ${a} needs a value.`);
      options[a === '-o' ? '--out' : a] = value;
    } else if (a === '--no-sidecar') noSidecar = true;
    else if (a === '--json') json = true;
    else if (a.startsWith('-')) return usage(`Unknown option "${a}".`);
    else if (input === undefined) input = a;
    else return usage(`Give one input file. "${a}" is one too many.`);
  }
  if (!input) return usage('Give the DMN file or the sidecar file.');
  if (!existsSync(input)) return usage(`The file "${input}" does not exist.`);
  const isModel = /\.(dmn|xml)$/i.test(input);
  if (!isModel && !/\.ya?ml$/i.test(input)) return usage(`"${input}" must be a DMN file (.dmn) or a sidecar (.yaml).`);
  if (!isModel && (options['--sidecar'] || noSidecar)) return usage('The input is a sidecar already: --sidecar and --no-sidecar are for a DMN file.');
  if (isModel && options['--dmn']) return usage('The input is a DMN file already: --dmn is for a sidecar.');
  if (noSidecar && options['--sidecar']) return usage('Give --sidecar or --no-sidecar, not both.');
  if (options['--script-base'] !== undefined && options['--scripts'] !== 'external') return usage('--script-base is only for --scripts external.');
  if (options['--target'] !== undefined && options['--target'] !== 'standard' && options['--target'] !== 'confluence') return usage(`--target must be "standard" or "confluence", not "${options['--target']}".`);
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
    return result.ok ? 0 : 1;
  }
  if (result.problems.length) io.err(formatProblems(result.problems, shown));
  if (!result.ok) {
    const n = result.problems.filter((p) => p.severity === 'error').length;
    io.err(`\nNot built: ${n} error${n === 1 ? '' : 's'}.`);
    return 1;
  }
  if (check) io.out(`OK: ${shown} is a valid ${result.mode} wizard.`);
  else {
    io.out(`Wrote ${result.outPath} (${Math.round((result.bytes ?? 0) / 1024)} KB, ${result.mode} wizard).`);
    for (const file of result.scripts ?? []) io.out(`Wrote ${file.path} (${Math.round(file.bytes / 1024)} KB, the ${file.role} script). The HTML file loads it from ${file.url}`);
  }
  return 0;
}
