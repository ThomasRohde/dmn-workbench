/** The build options of `build_wizard`, and a build for Confluence with the compiler in the extension folder. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildOptionsOf, createWizardBuilder } from '../src/wizard-build';

const repository = resolve(__dirname, '../../..');
const compiler = join(repository, 'plugin/extensions/dmn-workbench/wizard/compile.mjs');
const model = readFileSync(join(repository, 'packages/wizard/examples/loan-pre-approval.dmn'), 'utf8');

describe('the build options', () => {
  it('takes target "standard" or "confluence"', () => {
    expect(buildOptionsOf({ target: 'confluence' })).toEqual({ target: 'confluence' });
    expect(buildOptionsOf({ target: 'standard', scripts: 'external' })).toEqual({ target: 'standard', scripts: 'external' });
    expect(buildOptionsOf({})).toEqual({});
  });

  it('refuses another target, and Confluence with external scripts', () => {
    expect(() => buildOptionsOf({ target: 'teams' })).toThrow(/"target" must be "standard" or "confluence"/);
    expect(() => buildOptionsOf({ target: 'confluence', scripts: 'external' })).toThrow(/leave out "scripts": "external"/);
  });
});

describe.skipIf(!existsSync(compiler))('a build for Confluence', () => {
  const root = mkdtempSync(join(tmpdir(), 'dmnwb-confluence-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('writes a file with no policy tag and the button "Copy for Confluence"', async () => {
    writeFileSync(join(root, 'loan.dmn'), model);
    const builder = createWizardBuilder([compiler]);
    const built = new Map<string, string>();
    const result = await builder.build(root, 'loan.dmn', built, buildOptionsOf({ target: 'confluence' }));
    expect(result).toMatchObject({ ok: true, target: 'confluence' });
    const html = readFileSync(join(root, 'loan.wizard.html'), 'utf8');
    expect(html).not.toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain('copy-confluence');
    expect(html).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
    expect(built.has('loan.wizard.html')).toBe(true);
  });

  it('a standard build keeps the policy tag', async () => {
    writeFileSync(join(root, 'plain.dmn'), model);
    const result = await createWizardBuilder([compiler]).build(root, 'plain.dmn', new Map());
    expect(result).toMatchObject({ ok: true });
    expect(result).not.toHaveProperty('target');
    expect(readFileSync(join(root, 'plain.wizard.html'), 'utf8')).toContain('http-equiv="Content-Security-Policy"');
  });
});
