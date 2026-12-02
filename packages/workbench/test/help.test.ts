/**
 * The Help view says only what the engine does: every FEEL example gives the result that the help
 * shows, every built-in function of the engine is in the help, and the hit policy examples are right.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_NAMES } from '../src/engine';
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
