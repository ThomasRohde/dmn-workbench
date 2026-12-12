// Makes the files of the npm package "@trohde/dmn" from the sources of packages/wizard and packages/engine:
//   dist/compile.mjs   the compiler (compileWizard)
//   dist/cli.mjs       the command dmn
//   dist/assets.json   the engine script and the wizard script that go into every built wizard
//   dist/decide.mjs    the decision script that goes into the skill of an APM package
//   dist/runtime.mjs   the public runtime (@trohde/dmn/runtime): createDecider, for a browser or Node
//   dist/batch.mjs     the batch runner of --target batch
//   dist/python-runtime.py  the FEEL runtime in Python of --target python and --target excel
//   LICENSE            a copy of the licence of the repository
// Since 1.26.2 the package has its own version (the version in package.json), not the version of DMN Workbench.
// So this script builds its own copy of the files, with the version of the package in WIZARD_VERSION and
// ENGINE_VERSION: `dmn --version` and the files that dmn writes name the version of the package.
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const wizard = resolve(here, '../wizard');
const { version } = JSON.parse(readFileSync(resolve(here, 'package.json'), 'utf8'));
// the list of the files is in packages/wizard/scripts/build.mjs: a new file of the compiler comes here by itself
const { PACKAGE_FILES: names, buildWizardPackage } = await import(pathToFileURL(resolve(wizard, 'scripts/build.mjs')).href);
const dist = resolve(here, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
await buildWizardPackage({ quiet: true, outDir: dist, version });
chmodSync(resolve(dist, 'cli.mjs'), 0o755);
copyFileSync(resolve(here, '../../LICENSE'), resolve(here, 'LICENSE'));
console.log(`Built the npm package @trohde/dmn ${version}: ${names.map((name) => `dist/${name}`).join(', ')}`);
