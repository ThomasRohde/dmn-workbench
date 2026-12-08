/**
 * The skills of the plugin (the folder `plugin/skills`) tell an agent how to drive the canvas.
 * A skill that is wrong makes the agent wrong, so the examples in the skills are checked here against the real
 * parts: the list of actions, the operations of a proposal, the FEEL evaluator, the table check, the tests file
 * and the check of the wizard sidecar.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import { validateWizard, type EngineApi } from '@dmn-workbench/wizard';
import { ACTIONS } from '../../host-core/src/actions';
import type { DmnModel } from '../src/engine';
import { findByName } from '../src/model-ops';
import { applyOperations } from '../src/proposals';
import { matchesExpected, parseTests } from '../src/tests-file';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');
const sample = (name: string) => read('packages/workbench/samples/' + name);
const skillNames = readdirSync(resolve(root, 'plugin/skills'), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
const skill = (name: string) => read(`plugin/skills/${name}/SKILL.md`);
/** The fenced blocks of one language in a text. */
const blocks = (text: string, language: string) => [...text.matchAll(new RegExp('```' + language + '\\n([\\s\\S]*?)```', 'g'))].map(match => match[1]);
const loanModel = () => engine.parseDmn(sample('loan-pre-approval.dmn')).model as unknown as DmnModel;
const emptyTests = () => parseTests('cases: []\n').doc;

describe('the plugin file', () => {
  const plugin = JSON.parse(read('plugin/plugin.json'));
  it('has a name, a description and the version of the product', () => {
    expect(plugin.name).toBe('dmn-workbench');
    expect(plugin.description.length).toBeGreaterThan(40);
    expect(plugin.description.length).toBeLessThanOrEqual(1024);
    expect(plugin.version).toBe(JSON.parse(read('package.json')).version);
    expect(plugin.license).toBe('MIT');
  });
  it('points to the folder of the skills and to the folder of the one extension', () => {
    expect(readdirSync(resolve(root, 'plugin', plugin.skills)).sort()).toEqual(skillNames);
    expect(readdirSync(resolve(root, 'plugin', plugin.extensions))).toEqual(['dmn-workbench']);
    expect(readdirSync(resolve(root, 'plugin', plugin.extensions, 'dmn-workbench'))).toContain('extension.mjs');
  });
  it('the marketplace file of the repository offers this plugin, from the folder plugin', () => {
    const marketplace = JSON.parse(read('.github/plugin/marketplace.json'));
    expect(marketplace.name).toBe('dmn-workbench');
    expect(marketplace.plugins).toHaveLength(1);
    const offered = marketplace.plugins[0];
    expect(offered).toMatchObject({ name: plugin.name, source: './plugin', version: plugin.version });
    expect(readdirSync(resolve(root, offered.source))).toContain('plugin.json');
  });
});

describe('each skill', () => {
  it('there are the seven skills', () => {
    expect(skillNames).toEqual(['dmn-modeling', 'dmn-tests', 'dmn-workbench', 'executive-description', 'feel', 'policy-to-dmn', 'wizard-sidecar']);
  });
  it.each(skillNames)('%s has a name that is its folder, and a description that says when to use it', name => {
    const head = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skill(name));
    expect(head, 'the file starts with the name and the description').not.toBeNull();
    expect(head![1]).toBe(name);
    expect(head![2]).toMatch(/^Use when /);
    expect(head![2].length).toBeGreaterThan(80);
    expect(head![2].length).toBeLessThanOrEqual(1024);
  });
  it.each(skillNames)('%s names only actions and operations that exist', name => {
    // every word in code style that has the form of an action (get_element, add_rule, ...)
    const words = new Set([...skill(name).matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map(match => match[1]));
    const actions = new Set(ACTIONS.map(action => action.name));
    const sources = ['proposals.ts', 'copilot/ops.ts', 'imports/ops.ts', 'wizard/sidecar-edit.ts'].map(file => read('packages/workbench/src/' + file)).join('\n');
    const unknown = [...words].filter(word => !actions.has(word) && !sources.includes(`'${word}'`));
    expect(unknown).toEqual([]);
  });
});

describe('the skill dmn-workbench', () => {
  const text = skill('dmn-workbench');
  it('names every action of the canvas', () => {
    expect(ACTIONS.map(action => action.name).filter(name => !text.includes('`' + name + '`'))).toEqual([]);
  });
  it('its example proposal can be applied, and gives the gap that the text speaks of', () => {
    const proposal = JSON.parse(blocks(text, 'json')[0]);
    const model = loanModel();
    const tests = emptyTests();
    applyOperations(model, tests, proposal.operations);
    const table = findByName(model, 'Credit risk category')!;
    const check = engine.analyzeTable(model as never, table.id);
    expect(check.status).toBe('problems');
    expect(check.gaps.length).toBeGreaterThan(0);
    expect(tests.cases.map(c => c.name)).toEqual(['Score of 745']);
    const added = tests.cases[0];
    const result = engine.createEngine(model as never).evaluate(added.inputs as never);
    for (const [decision, expected] of Object.entries(added.expect)) expect(matchesExpected(expected, result.values[decision])).toBe(true);
  });
});

describe('the skill dmn-modeling', () => {
  it('its example table can be applied and has no gaps and no overlaps', () => {
    const operation = JSON.parse(blocks(skill('dmn-modeling'), 'json')[0]);
    const model = loanModel();
    applyOperations(model, emptyTests(), [operation]);
    const check = engine.analyzeTable(model as never, findByName(model, 'Credit risk category')!.id);
    expect(check).toMatchObject({ status: 'complete', gaps: [], overlaps: [] });
  });
});

describe('the skill feel', () => {
  const text = skill('feel');
  const part = text.slice(text.indexOf('<!-- feel examples: start -->'), text.indexOf('<!-- feel examples: end -->'));
  const rows = [...part.matchAll(/^\| `(.+?)` \| `(.+?)` \|$/gm)].map(match => [match[1], match[2]]);
  it('has a table of examples', () => {
    expect(rows.length).toBeGreaterThan(40);
  });
  it.each(rows)('%s gives %s', (expression, expected) => {
    const actual = engine.evaluateFeel(expression);
    expect(actual.issues.filter(issue => issue.severity === 'error')).toEqual([]);
    expect(engine.formatValue(actual.value)).toBe(engine.formatValue(engine.evaluateFeel(expected).value));
  });
  it('the cells of the unary test table are valid unary tests', () => {
    const cells = text.slice(text.indexOf('## Unary tests'), text.indexOf('## The usual mistakes'));
    const tests = [...cells.matchAll(/^\| `(.+?)` \| /gm)].map(match => match[1]);
    expect(tests.length).toBeGreaterThan(6);
    for (const test of tests) expect(engine.checkFeel(test, { mode: 'unaryTests' }), test).toEqual([]);
  });
});

describe('the skill dmn-tests', () => {
  it('its example file is a tests file, and each case passes for the sample model', () => {
    const { doc, error } = parseTests(blocks(skill('dmn-tests'), 'yaml')[0]);
    expect(error).toBeUndefined();
    expect(doc.cases.length).toBeGreaterThan(0);
    const run = engine.createEngine(loanModel() as never);
    for (const testCase of doc.cases) {
      const result = run.evaluate(testCase.inputs as never);
      expect(Object.keys(testCase.expect).length).toBeGreaterThan(0);
      for (const [decision, expected] of Object.entries(testCase.expect)) expect(matchesExpected(expected, result.values[decision]), `${testCase.name}: ${decision}`).toBe(true);
    }
  });
});

describe('the skill wizard-sidecar', () => {
  it('its example sidecar has no problems for the sample model', () => {
    // the full form example (the skill has short guided examples too)
    const sidecarText = blocks(skill('wizard-sidecar'), 'yaml').find((b) => b.includes('mode: form'));
    if (!sidecarText) throw new Error('The skill wizard-sidecar has no YAML example with "mode: form".');
    const checked = validateWizard({ sidecarText, xml: sample('loan-pre-approval.dmn'), fileName: 'loan-pre-approval.dmn' }, engine as unknown as EngineApi);
    expect(checked.problems).toEqual([]);
  });
});

describe('the skill executive-description', () => {
  const text = skill('executive-description');
  it('has the nine parts of the description, and the rules of the language', () => {
    for (const part of ['In brief', 'What the model decides', 'What the model must know', 'How the model decides', 'Where the rules come from', 'Assumptions and limits', 'How the model is checked', 'Points for your attention', 'Words used']) expect(text).toContain(`**${part}.**`);
    expect(text).toContain('British English');
    expect(text).toContain('ASD-STE100');
  });
  it('reads the model with the actions and changes nothing', () => {
    for (const action of ['get_model_summary', 'get_neighbourhood', 'get_element', 'get_data_types', 'get_coverage', 'validate_model']) expect(text).toContain('`' + action + '`');
    expect(text).toContain('no `propose_change`');
  });
  it('the skill dmn-workbench points to it, and the sample has its nine parts', () => {
    expect(skill('dmn-workbench')).toContain('`executive-description`');
    const sample = read('examples/psd2-sca-exemptions/executive-description.md');
    const parts = [...sample.matchAll(/^## (.+)$/gm)].map(match => match[1]);
    expect(parts).toEqual(['In brief', 'What the model decides', 'What the model must know', 'How the model decides', 'Where the rules come from', 'Assumptions and limits', 'How the model is checked', 'Points for your attention', 'Words used']);
  });
});

describe('the skill policy-to-dmn', () => {
  const text = skill('policy-to-dmn');
  it('has the seven steps, each with its part', () => {
    const steps = [...text.matchAll(/^(\d)\. \*\*/gm)].map(match => match[1]);
    expect(steps.slice(0, 7)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    for (const part of ['## 1. The clause list', '## 2. The scope', '## 3. Build the model', '## 4. The source of each rule', '## 5. Assumptions and open questions', '## 6. Test cases from the text', '## 7. The coverage report']) expect(text).toContain(part);
  });
  it('is not longer than the skill dmn-workbench', () => {
    expect(text.length).toBeLessThan(skill('dmn-workbench').length);
  });
  it('the other skills point to it, and it points to them', () => {
    for (const name of ['dmn-modeling', 'dmn-workbench']) expect(skill(name), name).toContain('`policy-to-dmn`');
    for (const name of ['dmn-modeling', 'dmn-tests']) expect(text).toContain('`' + name + '`');
    expect(skill('dmn-modeling')).toContain('## Hit policy patterns');
    expect(skill('dmn-tests')).toContain('## A second reading');
  });
  it('a knowledge source is linked to a decision the way the skill says', () => {
    const model = loanModel();
    applyOperations(model, emptyTests(), [
      { op: 'add_element', kind: 'knowledgeSource', name: 'Lending policy 2026' },
      { op: 'add_requirement', element: 'Pre-approval', requires: 'Lending policy 2026' },
      { op: 'set_description', element: 'Pre-approval', description: 'Source: Section 2(a) risk, (b) affordability' },
    ] as never);
    const source = findByName(model, 'Lending policy 2026')!;
    const decision = findByName(model, 'Pre-approval') as unknown as { description?: string; authorityRequirements?: unknown[] };
    expect(source.kind).toBe('knowledgeSource');
    expect(decision.description).toMatch(/^Source: /);
    expect(JSON.stringify(decision)).toContain(source.id);
  });
});
