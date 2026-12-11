#!/usr/bin/env node
// Builds one self-contained HTML wizard from a sidecar (and its DMN model), or from a DMN file alone.
//
//   node bin/build-wizard.mjs <sidecar.yaml> [-o out.html]
//   node bin/build-wizard.mjs <model.dmn>    [-o out.html]     form wizard without a sidecar
//   node bin/build-wizard.mjs <sidecar.yaml> --check           only check, write nothing
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const usage = `Usage: build-wizard <sidecar.yaml | model.dmn> [-o out.html] [--dmn model.dmn] [--scripts external [--script-base <address>]] [--built-at <inputs|now|none|time>] [--overrides <file | JSON>] [--check]

  <sidecar.yaml>   the wizard sidecar. Its DMN file is "model.file", in the same folder.
  <model.dmn>      a DMN file without a sidecar: gives a form wizard with the names from the model.
  -o, --out        the HTML file to write. Default: <name>.wizard.html next to the input, as the workbench writes it.
  --dmn            the DMN file, when it is not next to the sidecar.
  --scripts        "inline" (default): the scripts are in the HTML file. "external": the engine and the wizard are
                   two .js files next to the HTML file, for a host that forbids inline scripts (SharePoint Online).
  --script-base    with --scripts external: the address of the folder that will hold the two .js files, for example
                   https://example.sharepoint.com/sites/team/SiteAssets/wizard/ , or a placeholder such as __SCRIPT_BASE__.
  --built-at       the build time in the file. "inputs" (default): the newest change time of the model and the sidecar,
                   so the same files give the same bytes. "now": the time of the build. "none": no time. Or a time of your own.
  --overrides      values to put on the sidecar for this build: a JSON or YAML file, or JSON text that starts with "{".
                   A map is merged key by key, null removes a key, every other value replaces. The sidecar file is not changed.
  --target         "standard" (default) or "confluence": a wizard for the Confluence macro HTML Just Add+ ("Type your own").
                   No security policy tag, no Submit and no Print, and a "Copy for Confluence" button. Not with --scripts external.
  --check          only check the sidecar and the model. Nothing is written.`;

// One command line: this tool runs `dmn-wizard build` (or `check`) of dist/cli.mjs with the same options. A DMN
// file is built without a sidecar here, as before (dmn-wizard takes the sidecar next to it).
let input;
let check = false;
const passed = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') {
    console.log(usage);
    process.exit(0);
  } else if (['-o', '--out', '--dmn', '--scripts', '--script-base', '--built-at', '--overrides', '--target'].includes(a)) {
    if (args[i + 1] === undefined) {
      console.error(`The option ${a} needs a value.\n\n${usage}`);
      process.exit(2);
    }
    passed.push(a, args[++i]);
  }
  else if (a === '--check') check = true;
  else if (!input && !a.startsWith('-')) input = a;
  else {
    console.error(`Unknown argument "${a}".\n\n${usage}`);
    process.exit(2);
  }
}
if (!input) {
  console.error(usage);
  process.exit(2);
}
if (!existsSync(input)) {
  console.error(`The file "${input}" does not exist.`);
  process.exit(2);
}

// Use the built compiler. Build it first when it is missing or older than the sources.
const compiled = resolve(root, 'dist/compile.mjs');
// the command line too: a change of the options is a change of the build
const sources = ['src/cli.ts', 'src/targets.ts', 'src/compile.ts', 'src/submit.ts', 'src/export-ui.ts', 'src/types.ts', 'src/standalone.ts', 'src/styles.ts', 'src/render-guided.ts', 'src/render-form.ts', 'src/runtime.ts', 'src/form.ts', 'src/validate.ts', 'src/sidecar.ts', 'src/record.ts', 'src/record-table.ts', 'src/view.ts', '../engine/src/engine.ts'];
const newest = Math.max(...sources.map((f) => (existsSync(resolve(root, f)) ? statSync(resolve(root, f)).mtimeMs : 0)));
if (!existsSync(compiled) || statSync(compiled).mtimeMs < newest) {
  const { buildWizardPackage } = await import(pathToFileURL(resolve(root, 'scripts/build.mjs')).href);
  await buildWizardPackage({ quiet: true });
}
const isDmn = /\.(dmn|xml)$/i.test(input);
const run = spawnSync(process.execPath, [resolve(root, 'dist/cli.mjs'), check ? 'check' : 'build', ...(isDmn ? ['--no-sidecar'] : []), ...passed, '--', input], { stdio: 'inherit' });
process.exit(run.status ?? 1);
