/**
 * The list of targets (src/targets.ts) is the one place that names them. These tests stop a copy that does not
 * follow it: the help and the options of the command line, the types of the npm package, and the docs.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { USAGE } from '../src/cli';
import { compileWizard } from '../src/compile';
import { BUILD_OPTIONS, TARGETS, WIZARD_TARGETS, findOption, optionFitsTarget, quotedList, whereAllowed } from '../src/targets';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (path: string) => readFileSync(resolve(repo, path), 'utf8');

describe('the list of targets', () => {
  it('has each name one time, and the targets of a wizard are the targets built from a wizard', () => {
    const names = TARGETS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(TARGETS.filter((t) => t.from === 'wizard').map((t) => t.name)).toEqual([...WIZARD_TARGETS]);
    for (const t of TARGETS) expect(t.name).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  it('gives each option targets that exist', () => {
    const known = new Set(['all', 'wizard', 'decisions', ...TARGETS.map((t) => t.name)]);
    for (const option of BUILD_OPTIONS) for (const t of option.targets) expect(known.has(t), `${option.name}: ${t}`).toBe(true);
    expect(findOption('-o')?.name).toBe('--out');
    expect(whereAllowed(findOption('--now')!)).toBe('"test", --target apm, --target js, --target batch, --target python and --target excel');
    expect(whereAllowed(findOption('--no-tests')!)).toBe('--target apm, --target js, --target batch, --target python and --target excel');
    expect(whereAllowed(findOption('--description')!)).toBe('--target apm and --target js');
    expect(whereAllowed(findOption('--reporter')!)).toBe('"test"');
    expect(optionFitsTarget(findOption('--sidecar')!, TARGETS.find((t) => t.name === 'confluence')!)).toBe(true);
    expect(optionFitsTarget(findOption('--sidecar')!, TARGETS.find((t) => t.name === 'apm')!)).toBe(false);
    expect(quotedList(['a', 'b', 'c'])).toBe('"a", "b" or "c"');
  });

  it('has the same options as the help of the command line', () => {
    const inHelp = new Set([...USAGE.matchAll(/^ {2}(?:-[a-z], )?(--[a-z-]+)/gm)].map((m) => m[1]));
    expect([...inHelp].sort()).toEqual([...new Set(BUILD_OPTIONS.map((o) => o.name))].sort());
    for (const t of TARGETS) expect(USAGE).toContain(`"${t.name}"`);
  });

  it('is the same list as the types of the npm package and the docs', () => {
    const types = /target\?: ([^;]+);/.exec(read('packages/wizard-cli/index.d.ts'))![1];
    expect(types.split('|').map((t) => t.trim().replace(/'/g, ''))).toEqual([...WIZARD_TARGETS]);
    const docs = read('docs/wizard-compiler.md');
    expect(docs).toContain(`\`--target <${TARGETS.map((t) => t.name).join(', ').replace(/, ([^,]+)$/, ' or $1')}>\``);
    expect(docs).toContain(`| \`target\` | ${WIZARD_TARGETS.map((t) => `\`${t}\``).join(' or ')} |`);
  });

  it('is the list that compileWizard takes', async () => {
    const result = await compileWizard({ dmnText: '<definitions/>', target: 'jira' as never });
    expect(result.problems[0].message).toBe(`"target" must be ${quotedList(WIZARD_TARGETS)}, but it is "jira".`);
  });
});
