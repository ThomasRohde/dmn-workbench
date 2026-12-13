// The key of the built package of the model (node_modules/.cache/repo-rules/<key>).
// The key changes when the model, its tests or its service file change, and when any file of the built command dmn
// changes: cli.mjs loads compile.mjs, and the target js copies runtime.mjs. A new key builds the package again, and
// the build runs the test cases of the model again.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const MODEL_FILES = ['repo-rules.dmn', 'repo-rules.tests.yaml', 'repo-rules.service.yaml'];

/** modelDir: the folder of repo-rules.dmn. cliDir: the folder of the built command dmn (packages/wizard-cli/dist). */
export function packageKey(modelDir, cliDir) {
  const hash = createHash('sha256');
  const add = (label, file) => {
    hash.update(`${label}\0`);
    hash.update(readFileSync(file));
    hash.update('\0');
  };
  for (const name of MODEL_FILES) {
    if (existsSync(join(modelDir, name))) add(`model/${name}`, join(modelDir, name));
  }
  for (const name of readdirSync(cliDir).sort()) {
    const file = join(cliDir, name);
    if (statSync(file).isFile()) add(`dmn/${name}`, file);
  }
  return hash.digest('hex').slice(0, 16);
}
