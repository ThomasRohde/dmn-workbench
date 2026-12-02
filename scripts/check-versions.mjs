// Checks that every part of the product has the same version number.
// Run: node scripts/check-versions.mjs [expected]   (for example the tag of a release, v0.3.0)
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path)).version;
// const NAME = '1.2.3' with any quotes and any spaces around the equals sign
const QUOTE = '[\'"`]';
const escapeForPattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const inSource = (path, name) =>
  new RegExp(String.raw`\b${escapeForPattern(name)}\s*=\s*${QUOTE}([^'"\`]+)${QUOTE}`).exec(read(path))?.[1];

const found = {
  'package.json': json('package.json'),
  'packages/engine/package.json': json('packages/engine/package.json'),
  'packages/wizard/package.json': json('packages/wizard/package.json'),
  'packages/workbench/package.json': json('packages/workbench/package.json'),
  'packages/engine/src/index.ts (ENGINE_VERSION)': inSource('packages/engine/src/index.ts', 'ENGINE_VERSION'),
  'packages/wizard/src/index.ts (WIZARD_VERSION)': inSource('packages/wizard/src/index.ts', 'WIZARD_VERSION'),
  '.github/extensions/dmn-workbench/extension.mjs (VERSION)': inSource('.github/extensions/dmn-workbench/extension.mjs', 'VERSION'),
};
const expected = (process.argv[2] ?? found['package.json'] ?? '').replace(/^v/, '');
const wrong = Object.entries(found).filter(([, version]) => version !== expected);
if (wrong.length) {
  console.error(`The version must be ${expected} in every part. These are different:`);
  for (const [where, version] of wrong) console.error(`  ${where}: ${version ?? '(not found)'}`);
  process.exit(1);
}
console.log(`Every part has version ${expected}.`);
