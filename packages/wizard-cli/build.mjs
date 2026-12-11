// Makes the files of the npm package "@trohde/dmn" (before 1.18: "dmn-wizard") from the build of packages/wizard:
//   dist/compile.mjs   the compiler (compileWizard)
//   dist/cli.mjs       the command dmn (also under its old name dmn-wizard)
//   dist/assets.json   the engine script and the wizard script that go into every built wizard
//   dist/decide.mjs    the decision script that goes into the skill of an APM package
//   dist/runtime.mjs   the public runtime (@trohde/dmn/runtime): createDecider, for a browser or Node
//   LICENSE            a copy of the licence of the repository
// The root build runs packages/wizard first. When this script runs alone, it builds that package itself.
import { chmodSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const wizard = resolve(here, '../wizard');
// the list of the files is in packages/wizard/scripts/build.mjs: a new file of the compiler comes here by itself
const { PACKAGE_FILES: names, buildWizardPackage } = await import(pathToFileURL(resolve(wizard, 'scripts/build.mjs')).href);
if (!names.every((name) => existsSync(resolve(wizard, 'dist', name)))) await buildWizardPackage({ quiet: true });
mkdirSync(resolve(here, 'dist'), { recursive: true });
for (const name of names) copyFileSync(resolve(wizard, 'dist', name), resolve(here, 'dist', name));
chmodSync(resolve(here, 'dist/cli.mjs'), 0o755);
copyFileSync(resolve(here, '../../LICENSE'), resolve(here, 'LICENSE'));
console.log(`Built the npm package @trohde/dmn: ${names.map((name) => `dist/${name}`).join(', ')}`);
