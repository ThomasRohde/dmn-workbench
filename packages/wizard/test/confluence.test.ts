/**
 * The build for Confluence (`target: 'confluence'`, the HTML macro "HTML Just Add+"), the escape of control
 * characters in every build, and the record table of "Copy for Confluence".
 * The button itself is tested in the browser test (test/browser/run.mjs).
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { compileWizard, forConfluence, loadWizardAssets, safeScript } from '../src/compile';
import { createFormWizard } from '../src/form';
import { parse } from 'yaml';
import { formRecordRows, guidedRecordRows, plainFromMarkdown, recordTable } from '../src/record-table';
import { loadSidecar } from '../src/sidecar';
import { labelsOf, type FormSidecar, type Sidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, SCOPE, answerAll, api, example, reportWizard } from './helpers';

const guidedPath = fileURLToPath(new URL('../examples/example-report-delivery.wizard.yaml', import.meta.url));
const loanPath = fileURLToPath(new URL('../examples/loan-pre-approval.wizard.yaml', import.meta.url));
const loanDmn = fileURLToPath(new URL('../examples/loan-pre-approval.dmn', import.meta.url));
const date = new Date('2026-12-08T10:00:00Z');
/** The characters that XML 1.0 does not allow. */
const XML_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const dataOf = (html: string) => JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(html)![1]);
const inlineScripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const hashOf = (text: string) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

describe('control characters in the built scripts', () => {
  it('the minified engine has them, and every built file has them only as escapes', async () => {
    const assets = await loadWizardAssets();
    // The reason for the escape: esbuild writes "\u0001" of a template literal as the character itself.
    expect(XML_FORBIDDEN.test(assets.engineIife + assets.runtimeJs)).toBe(true);
    for (const input of [{ sidecarPath: guidedPath }, { sidecarPath: loanPath }, { dmnPath: loanDmn }, { sidecarPath: loanPath, target: 'confluence' as const }]) {
      const r = await compileWizard({ ...input, builtAt: 'none' });
      expect(r.ok).toBe(true);
      expect(XML_FORBIDDEN.test(r.html!), JSON.stringify(input)).toBe(false);
    }
  }, 30_000);

  it('the escaped scripts still run, and the policy of the file names them by their hash', async () => {
    const assets = await loadWizardAssets();
    const sandbox: Record<string, unknown> = {};
    vm.runInNewContext(`${safeScript(assets.engineIife)}; this.E = DmnEngine;`, sandbox);
    const E = sandbox.E as { parseDmn: (xml: string) => { model?: unknown } };
    expect(E.parseDmn(LOAN_DMN).model).toBeTruthy();
    const html = (await compileWizard({ sidecarPath: loanPath, builtAt: 'none' })).html!;
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)![1];
    const scripts = inlineScripts(html);
    expect(scripts).toHaveLength(2);
    for (const s of scripts) expect(csp).toContain(hashOf(s));
  }, 30_000);

  it('the escape keeps the meaning: a string, a template literal and a regular expression', () => {
    const js = 'this.out = ["a\u0001b".length, `x\u0001y`.charCodeAt(1), /\u0002/.test("\u0002"), "</script>".length];';
    const sandbox: Record<string, unknown> = {};
    vm.runInNewContext(safeScript(js), sandbox);
    expect(sandbox.out).toEqual([3, 1, true, 9]);
    expect(XML_FORBIDDEN.test(safeScript(js))).toBe(false);
  });
});

describe('a build for Confluence', () => {
  it('has no policy tag and no minimum height, and its scripts are inline', async () => {
    const standard = (await compileWizard({ sidecarPath: guidedPath, builtAt: 'none' })).html!;
    const r = await compileWizard({ sidecarPath: guidedPath, builtAt: 'none', target: 'confluence' });
    expect(r).toMatchObject({ ok: true, mode: 'guided', problems: [] });
    const html = r.html!;
    expect(standard).toContain('http-equiv="Content-Security-Policy"');
    expect(html).not.toContain('Content-Security-Policy');
    expect(standard).toContain('body{min-height:100vh}');
    expect(html).not.toMatch(/min-height:100vh/);
    expect(inlineScripts(html)).toHaveLength(2);
    expect(html).not.toMatch(/<(script|link|img|iframe)[^>]+(src|href)=/i);
    // The same input, the same bytes.
    expect((await compileWizard({ sidecarPath: guidedPath, builtAt: 'none', target: 'confluence' })).html).toBe(html);
    // "standard" is the default.
    expect((await compileWizard({ sidecarPath: guidedPath, builtAt: 'none', target: 'standard' })).html).toBe(standard);
  }, 30_000);

  it('takes out Submit (with a warning) and Print, and adds "Copy for Confluence"', async () => {
    const sidecarOverrides = { export: { explicitActions: ['print', 'submit', 'download-markdown'], submit: { targetOrigin: '*' } } };
    const r = await compileWizard({ sidecarPath: loanPath, builtAt: 'none', target: 'confluence', sidecarOverrides });
    expect(r.ok).toBe(true);
    expect(r.problems.map((p) => [p.severity, p.path, p.message])).toEqual([
      ['warning', 'export.explicitActions', expect.stringMatching(/no Submit: no page listens/)],
    ]);
    expect(dataOf(r.html!).sidecar.export).toEqual({ explicitActions: ['download-markdown', 'copy-confluence'] });
    // A guided wizard and a wizard without a sidecar get the button too.
    expect(dataOf((await compileWizard({ sidecarPath: guidedPath, builtAt: 'none', target: 'confluence' })).html!).sidecar.export.explicitActions).toContain('copy-confluence');
    const bare = await compileWizard({ dmnPath: loanDmn, builtAt: 'none', target: 'confluence' });
    expect(bare).toMatchObject({ ok: true, mode: 'form', problems: [] });
    expect(dataOf(bare.html!).sidecar).toEqual({ export: { explicitActions: ['copy-confluence'] } });
  }, 30_000);

  it('does not change the checked sidecar, and adds the button once', () => {
    const sidecar = { export: { explicitActions: ['copy-confluence', 'print'] } } as unknown as Sidecar;
    const out = forConfluence(sidecar);
    expect((out.sidecar as FormSidecar).export).toEqual({ explicitActions: ['copy-confluence'] });
    expect((sidecar as FormSidecar).export).toEqual({ explicitActions: ['copy-confluence', 'print'] });
  });

  it('refuses a wrong target and external scripts', async () => {
    expect(await compileWizard({ sidecarPath: loanPath, target: 'jira' as 'standard' })).toMatchObject({ ok: false, problems: [{ path: 'target', message: expect.stringMatching(/"standard" or "confluence"/) }] });
    expect(await compileWizard({ sidecarPath: loanPath, target: 'confluence', scripts: 'external' })).toMatchObject({ ok: false, problems: [{ path: 'scripts', message: expect.stringMatching(/inline/) }] });
  });

  it('copy-confluence is a known export action of the sidecar', () => {
    const yaml = LOAN_YAML.replace('explicitActions: [print]', 'explicitActions: [print, copy-confluence]');
    expect(yaml).toContain('copy-confluence');
    expect(loadSidecar(yaml).problems).toEqual([]);
  });
});

describe('the command line with --target', () => {
  const run = async (...argv: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(argv, { out: (t) => out.push(t), err: (t) => err.push(t) });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };

  it('builds for Confluence, and refuses a wrong value', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wizard-cli-confluence-'));
    const ok = await run('build', loanPath, '--target', 'confluence', '--out', join(dir, 'loan.html'), '--json');
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.out)).toMatchObject({ ok: true, mode: 'form' });
    expect((await run('build', loanPath, '--target', 'jira')).err).toMatch(/--target must be "standard", "confluence", "apm", "js", "batch", "python" or "excel"/);
    expect((await run('build', loanPath, '--target', 'confluence', '--scripts', 'external')).code).toBe(2);
    expect((await run('--help')).out).toContain('--target <where>');
  }, 30_000);
});

describe('the record table of "Copy for Confluence"', () => {
  it('a guided wizard: the result, where it comes from, then one row for each answer', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE]);
    const rows = guidedRecordRows(w, { meta: { modelFile: 'example-report-delivery.dmn' }, date });
    const keys = rows.map((r) => r.key);
    expect(keys.slice(0, 2)).toEqual(['Record', 'Status']);
    expect(rows.find((r) => r.key === 'Status')!.value).toBe('Proposed');
    expect(rows.find((r) => r.key === 'Date')!.value).toBe('2026-12-08');
    expect(rows.find((r) => r.key === 'Model file')!.value).toBe('example-report-delivery.dmn');
    // one row for each answer, after the rows about the record
    expect(rows.length).toBeGreaterThanOrEqual(SCOPE.length + 4);
    for (const r of rows) {
      expect(r.key.trim()).toBe(r.key);
      expect(r.value).not.toMatch(/\n|\*\*/);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('a form wizard: the result, the decision, and one row for each step', () => {
    const w = createFormWizard(api, LOAN_DMN, loadSidecar(LOAN_YAML).sidecar as FormSidecar);
    for (const [k, v] of Object.entries({ amount: '180000', rate: '0.041', months: '240' })) w.setValue('Loan request', [k], v);
    for (const [k, v] of Object.entries({ age: '34', 'monthly income': '5200', 'credit score': '668', employment: 'Employed' })) w.setValue('Applicant', [k], v);
    const rows = formRecordRows(w, { meta: { modelFile: 'loan-pre-approval.dmn' }, date });
    const value = (key: string) => rows.find((r) => r.key === key)?.value;
    expect(value('Record')).toBe('Loan pre-approval record');
    expect(value('Result')).toBe('The loan can be pre-approved (Approved)');
    expect(value('Decision')).toBe('Pre-approval');
    expect(value('Guidance version')).toBe('1.0');
    expect(rows.some((r) => /Employment: Employed/.test(r.value))).toBe(true);
  });

  it('a form wizard with lists of groups: each item keeps its fields', () => {
    const w = createFormWizard(api, example('fleet-insurance.dmn'), loadSidecar(example('fleet-insurance.wizard.yaml')).sidecar as FormSidecar);
    const inputs = (parse(example('fleet-insurance.tests.yaml')).cases as { inputs: { Fleet: { vehicles: { id: string; year: number }[] } } }[])[0].inputs;
    w.setExample({ name: 'case', values: inputs });
    expect(w.useExample()).toBe(true);
    const text = formRecordRows(w, { date }).map((r) => r.value).join('\n');
    for (const vehicle of inputs.Fleet.vehicles) {
      expect(text).toContain(vehicle.id);
      expect(text).toContain(String(vehicle.year));
    }
    expect(text).not.toMatch(/: \(\d+\)|\(\d+\), \(\d+\)/);
  });

  it('a result that is a group: its numbers have the unit and the decimals of the sidecar', () => {
    const file = (name: string) => readFileSync(fileURLToPath(new URL(`../../../examples/aws-disaster-recovery/${name}`, import.meta.url)), 'utf8');
    const w = createFormWizard(api, file('disaster-recovery-plan.dmn'), loadSidecar(file('disaster-recovery-plan.wizard.yaml')).sidecar as FormSidecar);
    w.setExample({ name: 'base', values: (parse(file('disaster-recovery-plan.tests.yaml')).cases as { inputs: Record<string, unknown> }[])[0].inputs });
    expect(w.useExample()).toBe(true);
    const result = formRecordRows(w, { date }).find((r) => r.key === labelsOf(w.sidecar).result)!.value;
    expect(result).toMatch(/: 6 months\b/);
    expect(result).toMatch(/: 3 months\b/);
  });

  it('is a table with the names in header cells, and the same rows as text with tabs', () => {
    const t = recordTable([
      { key: 'Result', value: 'A & B <b>' },
      { key: 'Answer\tone', value: 'x\ty' },
    ]);
    expect(t.html).toBe('<table><tbody><tr><th>Result</th><td>A &amp; B &lt;b&gt;</td></tr><tr><th>Answer\tone</th><td>x\ty</td></tr></tbody></table>');
    expect(t.text).toBe('Result\tA & B <b>\nAnswer one\tx y');
  });

  it('gives a help text without its marks', () => {
    expect(plainFromMarkdown('Art. **21**: see [the text](https://example.org).\n\n- one\n- *two*')).toBe('Art. 21: see the text. one; two');
  });
});
