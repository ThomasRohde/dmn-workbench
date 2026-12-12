/**
 * The Help view says only what the engine does: every FEEL example gives the result that the help
 * shows, every built-in function of the engine is in the help, and the hit policy examples are right.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BUILTIN_NAMES, checkFeel, createEngine, parseDmn } from '../src/engine';
import { typeNames } from '../src/model-ops';
import { importedByName, setImportedModels } from '../src/imports/registry';
import { BUILTIN_GROUPS, EXAMPLE_CONTEXT, EXAMPLE_CONTEXT_TEXT, FEEL_GROUPS, HIT_DEMO, HIT_POLICY_DEMOS, PROBLEM_EXAMPLES } from '../src/help/feel-data';
import { runFeel, runHitDemo } from '../src/help/run';

describe('the FEEL examples of the help', () => {
  const examples = FEEL_GROUPS.flatMap(g => g.examples.map(e => ({ group: g.title, ...e })));

  it('has the groups that the help promises, each with examples', () => {
    expect(FEEL_GROUPS.map(g => g.id)).toEqual(['feel-values', 'feel-names', 'feel-arithmetic', 'feel-comparison', 'feel-ranges', 'feel-if', 'feel-for', 'feel-some-every', 'feel-lists', 'feel-contexts', 'feel-dates']);
    for (const g of FEEL_GROUPS) { expect(g.examples.length, g.title).toBeGreaterThanOrEqual(2); expect(g.intro.length, g.title).toBeGreaterThan(20); }
  });

  it.each(examples)('$group: $feel', ({ feel, result }) => {
    const out = runFeel(feel);
    expect(out.problems, `problems of ${feel}`).toEqual([]);
    expect(out.text).toBe(result);
  });

  it('has no example twice (an example is found by its text)', () => {
    const texts = examples.map(e => e.feel);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('shows the example values as they are', () => {
    // the lines that the help prints are FEEL too: they must give the values that the examples use
    for (const line of EXAMPLE_CONTEXT_TEXT) {
      const [name, value] = [line.slice(0, line.indexOf(' = ')), line.slice(line.indexOf(' = ') + 3)];
      const out = runFeel(value, {});
      expect(out.problems, line).toEqual([]);
      expect(out.text).toBe(runFeel(name).text);
      expect(Object.keys(EXAMPLE_CONTEXT)).toContain(name);
    }
  });
});

describe('the built-in functions in the help', () => {
  const shown = BUILTIN_GROUPS.flatMap(g => g.functions);

  it('has every name of BUILTIN_NAMES', () => {
    const names = new Set(shown.map(f => f.name));
    expect(BUILTIN_NAMES.filter(n => !names.has(n))).toEqual([]);
  });

  it('has no name that the engine does not have, and no name twice', () => {
    expect(shown.map(f => f.name).filter(n => !BUILTIN_NAMES.includes(n))).toEqual([]);
    expect(new Set(shown.map(f => f.name)).size).toBe(shown.length);
  });

  it('says in one line what the common functions do', () => {
    expect(shown.filter(f => f.use).length).toBeGreaterThan(70);
  });

  it.each(shown.filter(f => f.example))('$name: $example', ({ name, example, result }) => {
    expect(example).toContain(name + '(');
    const out = runFeel(example!);
    expect(out.problems, `problems of ${example}`).toEqual([]);
    expect(out.text).toBe(result);
  });
});

describe('the problem examples of the help', () => {
  it.each(PROBLEM_EXAMPLES)('$feel gives $code', ({ feel, code }) => {
    const out = runFeel(feel);
    expect(out.ok).toBe(false);
    expect(out.problems[0].code).toBe(code);
    expect(out.problems[0].message.length).toBeGreaterThan(10);
  });
});

describe('the hit policy examples of the help', () => {
  it.each(HIT_POLICY_DEMOS)('$label gives $result', demo => {
    const out = runHitDemo(demo);
    expect(out.text).toBe(demo.result);
    if (demo.problem) expect(out.problems.map(p => p.code)).toContain(demo.problem);
    else expect(out.problems).toEqual([]);
  });

  it('covers all seven hit policies', () => {
    expect(new Set(HIT_POLICY_DEMOS.map(d => d.policy)).size).toBe(7);
  });

  it('gives the rule that matches alone when only one matches', () => {
    for (const demo of HIT_POLICY_DEMOS.filter(d => !d.aggregation)) {
      const out = runHitDemo(demo, 600);
      expect(out.problems, demo.label).toEqual([]);
      expect(out.text.replace(/[[\]]/g, ''), demo.label).toBe('"Low"');
    }
    expect(HIT_DEMO.rules.length).toBe(3);
  });
});

describe('the help about imported models', () => {
  // the text is read as source: the section must say what the samples and the engine really do
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const source = read('../src/help/sections.tsx');
  const section = source.slice(source.indexOf("id: 'imports'"), source.indexOf("id: 'problems'"));

  it('is a section of its own, with its parts', () => {
    expect(section.length).toBeGreaterThan(2000);
    for (const id of ['imports-what', 'imports-panel', 'imports-map', 'imports-names', 'imports-tests', 'imports-problems']) {
      expect(section, id).toContain(`{ id: '${id}'`);
      expect(section, id).toContain(`<Sub id="${id}">`);
    }
  });

  it('names sample files that exist', () => {
    const files = [...section.matchAll(/<File>([\w.-]+\.dmn)<\/File>/g)].map(m => m[1]);
    expect(files).toEqual(expect.arrayContaining(['quote-with-rates.dmn', 'rates.dmn']));
    for (const f of files) expect(existsSync(new URL('../samples/' + f, import.meta.url)), f).toBe(true);
  });

  it('shows qualified names that work on the sample', () => {
    const quote = parseDmn(read('../samples/quote-with-rates.dmn')).model!;
    const rates = parseDmn(read('../samples/rates.dmn')).model!;
    setImportedModels({ [rates.namespace]: rates });
    try {
      createEngine(quote); // the checks of FEEL text then know the names of the model and of its imports
      const names = [...section.matchAll(/<Code>(rates\.[^<]+)<\/Code>/g)].map(m => m[1]);
      expect(names).toEqual(expect.arrayContaining(['rates.Base rate', 'rates.Customer.region', 'rates.Loyalty discount(3)', 'rates.tCustomer']));
      for (const name of names.filter(n => n !== 'rates.tCustomer')) expect(checkFeel(name).filter(i => i.severity === 'error'), name).toEqual([]);
      expect(typeNames(quote)).toContain('rates.tCustomer');
      expect(importedByName(quote, 'rates.Base rate')?.kind).toBe('decision');
    } finally { setImportedModels({}); }
  });

  it('is linked from "Files", and "Limits" says what is true now', () => {
    const files = source.slice(source.indexOf("id: 'files'"), source.indexOf("id: 'imports'"));
    expect(files).toContain('data-help-go="imports"');
    expect(files).toContain('Saving never writes to an imported file');
    const limits = source.slice(source.indexOf("id: 'limits'"));
    expect(limits).toContain('<dt>Imported models</dt>');
    expect(limits).toContain('Imported elements are read only');
    expect(source).not.toContain('are being built');
    expect(source).not.toContain('does not load the imported models');
  });
});

describe('the help after the review of 12 December 2026', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const source = read('../src/help/sections.tsx');
  const part = (id: string, next: string) => source.slice(source.indexOf(`id: '${id}'`), source.indexOf(`id: '${next}'`));
  /** Every place that the help can open at: the sections, their parts, and the groups of functions. */
  const places = new Set([
    ...[...source.matchAll(/\bid: '([\w-]+)'/g)].map(m => m[1]),
    ...[...source.matchAll(/<Sub id="([\w-]+)">/g)].map(m => m[1]),
    ...FEEL_GROUPS.map(g => g.id), ...BUILTIN_GROUPS.map(g => g.id),
  ]);

  it('has a place for every help link of the views', async () => {
    const { readdirSync } = await import('node:fs');
    const dirs = ['../src/components/', '../src/imports/', '../src/export/'];
    const links = dirs.flatMap(dir => readdirSync(new URL(dir, import.meta.url)).filter(f => f.endsWith('.tsx')).flatMap(f => [...read(dir + f).matchAll(/<HelpLink section="([\w-]+)"|openHelp\('([\w-]+)'\)/g)].map(m => `${f}: ${m[1] ?? m[2]}`)));
    expect(links.length).toBeGreaterThan(5);
    for (const link of links) expect(places.has(link.split(': ')[1]), link).toBe(true);
    // the Notes editor opens the part about notes (it opened the Introduction before)
    expect(links).toContain('NoteEditor.tsx: map-notes');
    expect(links).toContain('TypesEditor.tsx: focus-types');
  });

  it('opens Focus help at the part for the kind of node, with a label that fits', async () => {
    const { focusHelpAbout, focusHelpSection } = await import('../src/help/nav');
    const cases: [string | undefined, string | undefined, string, string][] = [
      ['decision', 'decisionTable', 'focus-tables', 'decision tables'], ['decision', 'literal', 'focus-feel', 'FEEL expressions'],
      ['decision', 'context', 'focus-boxed', 'boxed expressions'], ['bkm', 'decisionTable', 'focus-bkm', 'business knowledge models'],
      ['decisionService', undefined, 'map-services', 'decision services'], ['inputData', undefined, 'focus-types', 'data types'],
      ['knowledgeSource', undefined, 'tests-sources', 'sources'], ['decision', undefined, 'focus', 'Focus'],
    ];
    for (const [node, logic, section, about] of cases) {
      expect(focusHelpSection(node, logic), `${node} ${logic}`).toBe(section);
      expect(focusHelpAbout(section)).toBe(about);
      expect(places.has(section), section).toBe(true);
    }
  });

  it('gives advice that keeps the results of a table right', () => {
    const limits = source.slice(source.indexOf("id: 'limits'"));
    // a catch-all rule with 0 can change a minimum or a maximum: the default output is the way
    expect(limits).not.toContain('Add a first rule with the value 0');
    // it can change them, but not always: the maximum of 0 and 5 stays 5
    expect(limits).not.toContain('so it changes each minimum and maximum');
    expect(limits).toContain('so it can change the minimum or the maximum');
    expect(limits).toContain('the default output 0');
    // a required step does not make lists and switches required
    expect(limits).toMatch(/a list \(an empty list is often right\) and a yes or no switch/);
    expect(limits).toContain('<Code>required: false</Code> stays optional');
    // the numbers of the standard test suite, and median is exact
    expect(limits).toContain('3,377 of 3,397');
    expect(limits).not.toMatch(/<Code>median<\/Code>, and powers/);
    expect(read('../../engine/README.md')).not.toMatch(/`median` and powers/);
    // what a table gives when no rule matches, for each hit policy
    expect(part('focus', 'tests')).toMatch(/<dt>Collect with count<\/dt><dd>Always 0\./);
  });

  it('names the files, the targets and the companion files that are there', () => {
    const files = part('files', 'imports');
    for (const name of ['name.tests.yaml', 'name.wizard.yaml', 'name.service.yaml', '.yml']) expect(files, name).toContain(`<File>${name}</File>`);
    for (const target of ['apm', 'js', 'batch', 'python', 'excel']) expect(files, target).toContain(`<dt>${target}</dt>`);
    // the first exercise works in every host: a chat app writes only in the folder of the model
    expect(part('quick-start', 'map')).toContain('<File>loan.dmn</File>');
    expect(source).not.toContain('models/loan.dmn</File>. The Map');
    // a wizard that submits needs the origin of the page that gets the result
    expect(part('wizards', 'feel')).toContain('targetOrigin: https://example.sharepoint.com');
  });

  it('marks the rules of the hit policy picture that match the score', async () => {
    const { hitDemoMatches } = await import('../src/help/run');
    expect(hitDemoMatches(710)).toEqual([0, 1]);
    expect(hitDemoMatches(700)).toEqual([0, 1]);
    expect(hitDemoMatches(620)).toEqual([0]);
    expect(hitDemoMatches(600)).toEqual([2]);
  });
});
