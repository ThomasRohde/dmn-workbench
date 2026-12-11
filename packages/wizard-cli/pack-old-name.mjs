// Makes the npm package "dmn-wizard" (the name of the package until 1.17) from the packed @trohde/dmn: the same
// files, with the old name and a note at the top of the README. In 1.x each release publishes both names, so that
// `npx dmn-wizard` and `import ... from 'dmn-wizard'` keep getting the new versions (docs/stability.md).
//
//   node pack-old-name.mjs <trohde-dmn-<version>.tgz> [folder for dmn-wizard-<version>.tgz]
//
// It prints the name of the file that it wrote.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [tgz, out = '.'] = process.argv.slice(2);
if (!tgz) {
  console.error('Give the .tgz file of @trohde/dmn.');
  process.exit(2);
}
const dir = mkdtempSync(join(tmpdir(), 'dmn-wizard-pack-'));
try {
  execFileSync('tar', ['-xzf', resolve(tgz), '-C', dir]);
  const folder = join(dir, 'package');
  const pack = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  if (pack.name !== '@trohde/dmn') throw new Error(`${tgz} is not the package @trohde/dmn, but ${pack.name}.`);
  pack.name = 'dmn-wizard';
  pack.description = `The old name of the npm package @trohde/dmn: the same files. Use @trohde/dmn. ${pack.description}`;
  writeFileSync(join(folder, 'package.json'), JSON.stringify(pack, null, 2) + '\n');
  const readme = readFileSync(join(folder, 'README.md'), 'utf8').replace(/^# .*\n/, '');
  const note = '> **This package is now [@trohde/dmn](https://www.npmjs.com/package/@trohde/dmn).** `dmn-wizard` gets the same\n> versions until 2.0. Use `npm install @trohde/dmn` and the command `dmn`: see "Move from dmn-wizard" below.\n';
  writeFileSync(join(folder, 'README.md'), `# dmn-wizard\n\n${note}${readme}`);
  const packed = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', resolve(out)], { cwd: folder, encoding: 'utf8', shell: process.platform === 'win32' }));
  console.log(packed[0].filename);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
