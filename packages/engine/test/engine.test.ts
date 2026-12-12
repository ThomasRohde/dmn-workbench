import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEngine, createModel, parseDmn, validateModel } from '../src';
import type { Aggregation, Decision, DecisionTable, DmnModel, Expression, HitPolicy, InputData } from '../src';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const loan = () => parseDmn(fixture('loan-pre-approval.dmn')).model!;

const goodCase = {
  'Loan request': { amount: 100000, rate: 0.05, months: 120 },
  Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668 },
};

// ---- small builders for test models

function input(name: string, typeRef?: string): InputData {
  return { kind: 'inputData', id: `in_${name}`, name, variable: { name, typeRef } };
}

function decision(name: string, expression: Expression | string | undefined, needs: string[] = [], typeRef?: string): Decision {
  return {
    kind: 'decision',
    id: `d_${name}`,
    name,
    variable: { name, typeRef },
    informationRequirements: needs.map((n) => (n.startsWith('in_') ? { requiredInput: n } : { requiredDecision: n })),
    knowledgeRequirements: [],
    authorityRequirements: [],
    ...(expression === undefined ? {} : { expression: typeof expression === 'string' ? { kind: 'literal', text: expression } : expression }),
  };
}

function table(hitPolicy: HitPolicy, inputs: string[], outputs: (string | { name: string; values?: string; default?: string })[], rules: string[][], aggregation?: Aggregation): DecisionTable {
  return {
    kind: 'decisionTable',
    hitPolicy,
    ...(aggregation ? { aggregation } : {}),
    inputs: inputs.map((text) => ({ expression: { kind: 'literal', text } })),
    outputs: outputs.map((o) =>
      typeof o === 'string'
        ? { name: o }
        : { name: o.name, ...(o.values ? { outputValues: { text: o.values } } : {}), ...(o.default ? { defaultOutputEntry: { kind: 'literal' as const, text: o.default } } : {}) },
    ),
    annotations: [],
    rules: rules.map((cells) => ({
      inputEntries: cells.slice(0, inputs.length).map((text) => ({ text })),
      outputEntries: cells.slice(inputs.length).map((text) => ({ text })),
      annotationEntries: [],
    })),
  };
}

function model(...elements: DmnModel['drgElements']): DmnModel {
  const m = createModel('Test');
  m.drgElements = elements;
  return m;
}

function scoreTable(hitPolicy: HitPolicy, rules: string[][], aggregation?: Aggregation, outputs: Parameters<typeof table>[2] = ['Result']) {
  return model(input('Score', 'number'), decision('Result', table(hitPolicy, ['Score'], outputs, rules, aggregation), ['in_Score']));
}

const run = (m: DmnModel, inputs: Record<string, unknown>) => createEngine(m).evaluate(inputs);

// ---- tests

describe('the loan model', () => {
  it('evaluates all decisions through the graph', () => {
    const r = createEngine(loan()).evaluate(goodCase);
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.values).toEqual({ Affordability: true, 'Credit risk category': 'Medium', 'Pre-approval': 'Approved' });
    expect(r.invocations).toHaveLength(1);
    expect(r.invocations[0]).toMatchObject({ elementId: 'bkm_instalment', elementName: 'Monthly instalment', callerId: 'd_affordability', arguments: { amount: 100000, rate: 0.05, months: 120 } });
    expect(r.invocations[0].json).toBeCloseTo(1060.66, 2);
  });

  it('says why a table gave its result', () => {
    const r = createEngine(loan()).evaluate(goodCase, 'Credit risk category');
    expect(Object.keys(r.decisions)).toEqual(['d_risk']);
    expect(r.decisions.d_risk.table).toEqual({
      hitPolicy: 'UNIQUE',
      inputValues: [668, 34],
      matchedRules: [1],
      selectedRules: [1],
      cellMatches: [
        [false, true],
        [true, true],
        [true, false],
        [false, true],
      ],
      usedDefault: false,
    });
  });

  it('follows the rules for other cases', () => {
    const e = createEngine(loan());
    const young = e.evaluate({ ...goodCase, Applicant: { age: 22, 'monthly income': 5200, 'credit score': 668 } });
    expect(young.values).toMatchObject({ 'Credit risk category': 'High', 'Pre-approval': 'Referred' });
    const poor = e.evaluate({ ...goodCase, Applicant: { age: 40, 'monthly income': 2000, 'credit score': 800 } });
    expect(poor.values).toMatchObject({ Affordability: false, 'Credit risk category': 'Low', 'Pre-approval': 'Referred' });
  });

  it('evaluates only what a decision needs', () => {
    const e = createEngine(loan());
    const r = e.evaluate({ Applicant: goodCase.Applicant }, 'd_risk');
    expect(r.values).toEqual({ 'Credit risk category': 'Medium' });
    expect(e.inputsOf('Credit risk category').map((i) => i.name)).toEqual(['Applicant']);
    expect(e.inputsOf('Pre-approval').map((i) => i.name)).toEqual(['Loan request', 'Applicant']);
  });

  it('converts input text to the declared types and checks allowed values', () => {
    const e = createEngine(loan());
    const fromText = e.evaluate({ ...goodCase, Applicant: { age: '34', 'monthly income': '5200', 'credit score': '668' } });
    expect(fromText.issues).toEqual([]);
    expect(fromText.values['Pre-approval']).toBe('Approved');

    const bad = e.evaluate({ ...goodCase, Applicant: { age: 'old', 'monthly income': 5200, 'credit score': 668 } });
    expect(bad.ok).toBe(false);
    expect(bad.issues[0]).toMatchObject({ severity: 'error', code: 'INPUT_TYPE', elementId: 'in_applicant' });
    expect(bad.issues[0].message).toBe('The input "Applicant.age" must be of type number, but the value is "old". Write a number such as 1250.5, with no unit.');

    const child = e.evaluate({ ...goodCase, Applicant: { age: 12, 'monthly income': 5200, 'credit score': 668 } });
    expect(child.issues[0].message).toBe('The value 12 is not allowed for "Applicant.age". Allowed values: >= 18.');

    const extra = e.evaluate({ ...goodCase, Aplicant: {} });
    expect(extra.issues.map((i) => i.code)).toContain('UNKNOWN_INPUT');
  });

  it('gives null and no crash when inputs are missing', () => {
    const r = createEngine(loan()).evaluate({});
    expect(r.values['Affordability']).toBe(null);
    expect(r.values['Credit risk category']).toBe(null);
    expect(r.values['Pre-approval']).toBe('Referred');
    expect(r.issues.find((i) => i.code === 'NO_RULE_MATCHED')?.message).toBe(
      'No rule of "Credit risk category" matches these inputs (Applicant.credit score = null, Applicant.age = null), so the result is null.',
    );
  });

  it('has no problems in the model check', () => {
    expect(validateModel(loan())).toEqual([]);
  });
});

describe('hit policies', () => {
  const overlap = [
    ['>= 10', '"a"'],
    ['>= 20', '"b"'],
    ['>= 30', '"a"'],
  ];

  it('UNIQUE: one match is fine, two matches are an error', () => {
    expect(run(scoreTable('UNIQUE', overlap), { Score: 15 }).values.Result).toBe('a');
    const r = run(scoreTable('UNIQUE', overlap), { Score: 25 });
    expect(r.values.Result).toBe(null);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ severity: 'error', code: 'HIT_POLICY_UNIQUE', elementId: 'd_Result' });
    expect(r.issues[0].message).toBe('Rules 1 and 2 of "Result" all match. With hit policy UNIQUE only one rule may match, so the result is null.');
    expect(r.decisions.d_Result.table).toMatchObject({ matchedRules: [0, 1], selectedRules: [] });
  });

  it('FIRST: the first matching rule wins', () => {
    const r = run(scoreTable('FIRST', overlap), { Score: 35 });
    expect(r.values.Result).toBe('a');
    expect(r.decisions.d_Result.table).toMatchObject({ matchedRules: [0, 1, 2], selectedRules: [0] });
  });

  it('ANY: all matches must agree', () => {
    const same = [
      ['>= 10', '"a"'],
      ['>= 20', '"a"'],
    ];
    expect(run(scoreTable('ANY', same), { Score: 25 }).values.Result).toBe('a');
    const r = run(scoreTable('ANY', overlap), { Score: 25 });
    expect(r.values.Result).toBe(null);
    expect(r.issues[0].code).toBe('HIT_POLICY_ANY');
  });

  it('PRIORITY and OUTPUT ORDER use the order of the output values', () => {
    const outputs = [{ name: 'Result', values: '"b", "a"' }];
    const p = run(scoreTable('PRIORITY', overlap, undefined, outputs), { Score: 35 });
    expect(p.values.Result).toBe('b');
    expect(p.decisions.d_Result.table?.selectedRules).toEqual([1]);
    const o = run(scoreTable('OUTPUT ORDER', overlap, undefined, outputs), { Score: 35 });
    expect(o.values.Result).toEqual(['b', 'a', 'a']);
    expect(o.decisions.d_Result.table?.selectedRules).toEqual([1, 0, 2]);
    const missing = run(scoreTable('PRIORITY', overlap), { Score: 35 });
    expect(missing.issues[0].code).toBe('HIT_POLICY_PRIORITY');
  });

  it('RULE ORDER and COLLECT give lists', () => {
    expect(run(scoreTable('RULE ORDER', overlap), { Score: 35 }).values.Result).toEqual(['a', 'b', 'a']);
    expect(run(scoreTable('COLLECT', overlap), { Score: 25 }).values.Result).toEqual(['a', 'b']);
    expect(run(scoreTable('COLLECT', overlap), { Score: 5 }).values.Result).toEqual([]);
  });

  it('COLLECT with SUM, MIN, MAX and COUNT', () => {
    const points = [
      ['>= 10', '5'],
      ['>= 20', '0.1'],
      ['>= 30', '0.2'],
    ];
    expect(run(scoreTable('COLLECT', points, 'SUM'), { Score: 35 }).values.Result).toBe(5.3);
    expect(run(scoreTable('COLLECT', points, 'MIN'), { Score: 35 }).values.Result).toBe(0.1);
    expect(run(scoreTable('COLLECT', points, 'MAX'), { Score: 35 }).values.Result).toBe(5);
    expect(run(scoreTable('COLLECT', points, 'COUNT'), { Score: 25 }).values.Result).toBe(2);
    expect(run(scoreTable('COLLECT', points, 'COUNT'), { Score: 1 }).values.Result).toBe(0);
    expect(run(scoreTable('COLLECT', points, 'SUM'), { Score: 1 }).values.Result).toBe(null);
  });

  it('uses the default output when no rule matches', () => {
    const r = run(scoreTable('UNIQUE', overlap, undefined, [{ name: 'Result', default: '"none"' }]), { Score: 1 });
    expect(r.values.Result).toBe('none');
    expect(r.issues).toEqual([]);
    expect(r.decisions.d_Result.table?.usedDefault).toBe(true);
  });

  it('checks the type of a default output, as for a rule output', () => {
    const m = scoreTable('UNIQUE', [['> 100', '1']], undefined, [{ name: 'Result', default: '"oops"' }]);
    ((m.drgElements[1] as Decision).expression as DecisionTable).outputs[0].typeRef = 'number';
    const r = run(m, { Score: 1 });
    expect(r.values.Result).toBe(null);
    expect(r.issues[0]).toMatchObject({ code: 'TYPE_MISMATCH', cell: { column: 0, part: 'defaultOutput' } });
  });

  it('gives a context when the table has more than one output', () => {
    const m = model(
      input('Score', 'number'),
      decision('Result', table('UNIQUE', ['Score'], ['Grade', 'Bonus'], [['>= 50', '"pass"', 'Score * 2'], ['< 50', '"fail"', '0']]), ['in_Score']),
    );
    expect(run(m, { Score: 60 }).values.Result).toEqual({ Grade: 'pass', Bonus: 120 });
  });

  it('reports an error in one cell with its place', () => {
    const r = run(scoreTable('FIRST', [['>= ', '"a"'], ['> "x"', '"b"'], ['-', 'Scor']]), { Score: 5 });
    expect(r.values.Result).toBe(null);
    const [syntax, compare, name] = r.issues;
    expect(syntax).toMatchObject({ code: 'FEEL_SYNTAX', cell: { rule: 0, column: 0, part: 'input' }, elementId: 'd_Result', source: '>= ' });
    expect(syntax.message).toBe('Rule 1, input column 1: A value is expected here, but the text ends.');
    expect(compare).toMatchObject({ code: 'BAD_COMPARE', cell: { rule: 1, column: 0, part: 'input' } });
    expect(compare.message).toBe(`Rule 2, input column 1: The test '> "x"' cannot be used on 5 (number).`);
    expect(name).toMatchObject({ code: 'UNKNOWN_NAME', cell: { rule: 2, column: 0, part: 'output' }, span: { start: 0, end: 4 } });
    expect(r.decisions.d_Result.table?.cellMatches).toEqual([[null], [null], [true]]);
  });
});

describe('the requirements graph', () => {
  it('passes results from decision to decision', () => {
    const m = model(input('A', 'number'), decision('B', 'A + 1', ['in_A']), decision('C', 'B * 2', ['d_B']), decision('D', 'B + C', ['d_B', 'd_C']));
    expect(run(m, { A: 1 }).values).toEqual({ B: 2, C: 4, D: 6 });
  });

  it('tells you to draw a line when a name is not connected', () => {
    const m = model(input('A', 'number'), decision('B', 'A + 1'));
    const r = run(m, { A: 1 });
    expect(r.values.B).toBe(null);
    expect(r.issues[0]).toMatchObject({ severity: 'error', code: 'UNKNOWN_NAME', elementId: 'd_B', source: 'A + 1', span: { start: 0, end: 1 } });
    expect(r.issues[0].message).toBe('The name "A" is not known here. Draw a requirement line from "A" to "B".');
    expect(validateModel(m)[0].message).toBe('The name "A" is not known here. Draw a requirement line from "A" to "B".');
  });

  it('finds loops', () => {
    const m = model(decision('A', 'B + 1', ['d_B']), decision('B', 'A + 1', ['d_A']));
    const r = run(m, {});
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === 'CYCLE' && i.message.includes('A → B → A'))).toBe(true);
    expect(validateModel(m).find((i) => i.code === 'CYCLE')?.message).toBe('There is a loop in the requirements: A → B → A. A decision cannot need itself.');
  });

  it('reports broken links and decisions without logic', () => {
    const m = model(decision('A', undefined), decision('B', '1', ['d_missing']));
    const r = run(m, {});
    expect(r.issues.map((i) => i.code).sort()).toEqual(['BROKEN_LINK', 'NO_LOGIC']);
    expect(validateModel(m).map((i) => `${i.severity}:${i.code}`).sort()).toEqual(['error:BROKEN_LINK', 'warning:NO_LOGIC']);
  });

  it('warns when a result does not fit its type', () => {
    const m = model(input('A', 'number'), decision('B', 'string(A)', ['in_A'], 'number'));
    const r = run(m, { A: 1 });
    expect(r.values.B).toBe(null);
    expect(r.issues[0]).toMatchObject({ severity: 'warning', code: 'TYPE_MISMATCH' });
    expect(r.issues[0].message).toBe('The result of "B" does not fit its type number: "1" is of type string, not number. So the result is null.');
    expect(r.ok).toBe(true);
  });

  it('accepts a time without seconds as an input value, as a browser field gives it', () => {
    const m = model(input('At', 'time'), input('When', 'date and time'), decision('Out', '[At.minute, When.hour, string(When)]', ['in_At', 'in_When']));
    const r = run(m, { At: '13:45', When: '2026-12-01T13:45' });
    expect(r.issues).toEqual([]);
    expect(r.values.Out).toEqual([45, 13, '2026-12-01T13:45:00']);
    expect(run(m, { At: '13:45+02:00', When: '2026-12-01T13:45Z' }).issues).toEqual([]);
    expect(run(m, { At: '13:4', When: '2026-12-01T13' }).issues.map((i) => i.code)).toEqual(['INPUT_TYPE', 'INPUT_TYPE']);
  });

  it('treats another name for a list type as a list type', () => {
    const m = model(decision('One', '2', [], 'Numbers'), decision('Two', '2', [], 'Alias'));
    m.itemDefinitions = [
      { id: 't1', name: 'Numbers', typeRef: 'number', isCollection: true, components: [] },
      { id: 't2', name: 'Alias', typeRef: 'Numbers', isCollection: false, components: [] },
    ];
    const r = run(m, {});
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ One: [2], Two: [2] });
  });

  it('works with dates as inputs', () => {
    const m = model(input('Birth date', 'date'), decision('Age', 'years and months duration(Birth date, today()).years', ['in_Birth date']));
    const r = createEngine(m, { now: new Date(2026, 11, 1) }).evaluate({ 'Birth date': '1990-12-02' });
    expect(r.issues).toEqual([]);
    expect(r.values.Age).toBe(35);
    const bad = createEngine(m).evaluate({ 'Birth date': '02/12/1990' });
    expect(bad.issues[0].message).toBe('The input "Birth date" must be of type date, but the value is "02/12/1990". Write a date as "2026-01-31".');
  });
});

describe('BKMs and boxed expressions', () => {
  const withBkm = (body: Expression, params: string[], call: string) => {
    const m = model(input('N', 'number'), {
      kind: 'bkm',
      id: 'bkm_F',
      name: 'F',
      variable: { name: 'F' },
      encapsulatedLogic: { kind: 'function', parameters: params.map((name) => ({ name })), body },
      knowledgeRequirements: [{ requiredKnowledge: 'bkm_F' }],
      authorityRequirements: [],
    });
    const d = decision('R', call, ['in_N']);
    d.knowledgeRequirements = [{ requiredKnowledge: 'bkm_F' }];
    m.drgElements.push(d);
    return m;
  };

  it('calls a BKM with positions and with names', () => {
    const m = withBkm({ kind: 'literal', text: 'first value - second' }, ['first value', 'second'], 'F(N, 1) + F(second: 10, first value: 20)');
    const r = run(m, { N: 5 });
    expect(r.issues).toEqual([]);
    expect(r.values.R).toBe(14);
  });

  it('checks the types of the arguments of a BKM call', () => {
    const m = withBkm({ kind: 'literal', text: 'p' }, ['p'], 'F("oops")');
    (m.drgElements[1] as any).encapsulatedLogic.parameters[0].typeRef = 'number';
    const r = run(m, { N: 1 });
    expect(r.values.R).toBe(null);
    expect(r.issues[0]).toMatchObject({ code: 'BAD_ARGUMENT', elementId: 'bkm_F' });
    expect(r.issues[0].message).toBe('"F" was called with a value that does not fit the parameter "p" of type number: "oops" is of type string, not number. So the call gives null.');
    (m.drgElements[2] as Decision).expression = { kind: 'literal', text: 'F(N) + F([2])' };
    expect(run(m, { N: 1 }).values.R).toBe(3);
  });

  it('checks the result of a BKM against the declared type of its body', () => {
    const m = withBkm({ kind: 'literal', text: '"oops"', typeRef: 'number' }, ['p'], 'F(1)');
    const r = run(m, { N: 1 });
    expect(r.values.R).toBe(null);
    expect(r.issues[0]).toMatchObject({ code: 'TYPE_MISMATCH', elementId: 'bkm_F' });
    expect(createEngine(m).invoke('F', [1]).value).toBe(null);
    // the type can also be written on the function and not on its body
    const onFunction = withBkm({ kind: 'literal', text: '"oops"' }, ['p'], 'F(1)');
    (onFunction.drgElements[1] as any).encapsulatedLogic.typeRef = 'number';
    const again = createEngine(onFunction).invoke('F', [1]);
    expect(again.value).toBe(null);
    expect(again.issues[0].code).toBe('TYPE_MISMATCH');
  });

  it('checks the allowed values of a structure for a result too', () => {
    const m = model(input('Age', 'number'), decision('Person', '{age: Age}', ['in_Age'], 'tPerson'));
    m.itemDefinitions = [{ id: 't', name: 'tPerson', isCollection: false, allowedValues: { text: '?.age >= 18' }, components: [{ id: 'c', name: 'age', typeRef: 'number', isCollection: false, components: [] }] }];
    expect(run(m, { Age: 30 }).values.Person).toEqual({ age: 30 });
    const r = run(m, { Age: 10 });
    expect(r.values.Person).toBe(null);
    expect(r.issues[0].message).toBe('The result of "Person" does not fit its type tPerson: {age: 10} is not one of the allowed values (?.age >= 18). So the result is null.');
  });

  it('reports a broken knowledge line of a BKM to every decision that calls it', () => {
    const m = withBkm({ kind: 'literal', text: '42' }, [], 'F()');
    (m.drgElements[1] as any).knowledgeRequirements = [{ requiredKnowledge: 'bkm_missing' }];
    const second = decision('S', 'F() + 1');
    second.knowledgeRequirements = [{ requiredKnowledge: 'bkm_F' }];
    m.drgElements.push(second);
    const r = run(m, { N: 1 });
    expect(r.values).toMatchObject({ R: 42, S: 43 });
    expect(r.ok).toBe(false);
    expect(r.decisions.d_R.issues.map((i) => i.code)).toEqual(['BROKEN_LINK']);
    expect(r.decisions.d_S.issues.map((i) => i.code)).toEqual(['BROKEN_LINK']);
    expect(createEngine(m).invoke('F', []).issues.map((i) => i.code)).toEqual(['BROKEN_LINK']);
  });

  it('lets a BKM call itself', () => {
    const m = withBkm({ kind: 'literal', text: 'if n <= 1 then 1 else n * F(n - 1)' }, ['n'], 'F(N)');
    expect(run(m, { N: 10 }).values.R).toBe(3628800);
  });

  it('stops a BKM that never ends', () => {
    const m = withBkm({ kind: 'literal', text: 'F(n + 1)' }, ['n'], 'F(N)');
    const r = run(m, { N: 1 });
    expect(r.values.R).toBe(null);
    expect(r.issues.some((i) => i.code === 'RECURSION' && i.elementId === 'bkm_F')).toBe(true);
  });

  it('reports an error inside a BKM at the BKM', () => {
    const m = withBkm({ kind: 'literal', text: 'n + missing' }, ['n'], 'F(N)');
    const r = run(m, { N: 1 });
    expect(r.issues[0]).toMatchObject({ code: 'UNKNOWN_NAME', elementId: 'bkm_F', elementName: 'F', source: 'n + missing' });
  });

  it('uses a decision table as the body of a BKM', () => {
    const m = withBkm(table('UNIQUE', ['n'], ['size'], [['< 10', '"small"'], ['>= 10', '"large"']]), ['n'], 'F(N)');
    expect(run(m, { N: 12 }).values.R).toBe('large');
  });

  it('a boxed invocation of a built-in function uses the parameter list that fits the names', () => {
    const m = withBkm({ kind: 'literal', text: 'a * b' }, ['a', 'b'], '0');
    const d = m.drgElements[2] as Decision;
    const call = (bindings: [string, string][]) => ({
      kind: 'invocation' as const,
      callee: { kind: 'literal' as const, text: 'date' },
      bindings: bindings.map(([name, text]) => ({ parameter: { name }, expression: { kind: 'literal' as const, text } })),
    });
    d.expression = { kind: 'context', entries: [{ expression: call([['year', '2026'], ['month', '1'], ['day', '31']]) }] };
    let r = run(m, { N: 3 });
    expect(r.issues).toEqual([]);
    expect(String(r.values.R)).toBe('2026-01-31');
    d.expression = { kind: 'context', entries: [{ expression: call([['from', '"2026-02-01"']]) }] };
    r = run(m, { N: 3 });
    expect(String(r.values.R)).toBe('2026-02-01');
    d.expression = { kind: 'context', entries: [{ expression: call([['nothing', '1']]) }] };
    r = run(m, { N: 3 });
    expect(r.issues[0].message).toContain('year, month, day');
  });

  it('evaluates context, invocation, list and relation', () => {
    const m = withBkm({ kind: 'literal', text: 'a * b' }, ['a', 'b'], '0');
    const d = m.drgElements[2] as Decision;
    d.expression = {
      kind: 'context',
      entries: [
        { variable: { name: 'Base amount' }, expression: { kind: 'literal', text: 'N * 10' } },
        {
          variable: { name: 'Product' },
          expression: {
            kind: 'invocation',
            callee: { kind: 'literal', text: 'F' },
            bindings: [
              { parameter: { name: 'a' }, expression: { kind: 'literal', text: 'Base amount' } },
              { parameter: { name: 'b' }, expression: { kind: 'literal', text: '2' } },
            ],
          },
        },
        { variable: { name: 'Items' }, expression: { kind: 'list', items: [{ kind: 'literal', text: 'Product' }, { kind: 'literal', text: '1' }] } },
        {
          variable: { name: 'Rows' },
          expression: { kind: 'relation', columns: [{ name: 'x' }, { name: 'y' }], rows: [{ cells: [{ kind: 'literal', text: '1' }, { kind: 'literal', text: 'Base amount' }] }] },
        },
        { expression: { kind: 'literal', text: '{total: sum(Items), rows: Rows}' } },
      ],
    };
    const r = run(m, { N: 3 });
    expect(r.issues).toEqual([]);
    expect(r.values.R).toEqual({ total: 61, rows: [{ x: 1, y: 30 }] });
    expect(validateModel(m)).toEqual([]);
  });

  it('checks the declared type of an expression that is inside another one', () => {
    const d = decision('Items', { kind: 'list', items: [{ kind: 'literal', text: '"oops"', typeRef: 'number' }, { kind: 'literal', text: '2', typeRef: 'number' }] });
    const r = run(model(d), {});
    expect(r.values.Items).toEqual([null, 2]);
    expect(r.issues.map((i) => i.code)).toEqual(['TYPE_MISMATCH']);
  });

  it('checks the cells of a relation against the column types', () => {
    const d = decision('Rows', { kind: 'relation', columns: [{ name: 'amount', typeRef: 'number' }, { name: 'note' }], rows: [{ cells: [{ kind: 'literal', text: '5' }, { kind: 'literal', text: '"ok"' }] }, { cells: [{ kind: 'literal', text: '"oops"' }, { kind: 'literal', text: '1' }] }] });
    const r = run(model(d), {});
    expect(r.values.Rows).toEqual([{ amount: 5, note: 'ok' }, { amount: null, note: 1 }]);
    expect(r.issues.map((i) => i.code)).toEqual(['TYPE_MISMATCH']);
  });

  it('calls a decision service as a function', () => {
    const m = model(
      input('A', 'number'),
      decision('Double', 'A * 2', ['in_A']),
      decision('Plus one', 'Double + 1', ['d_Double']),
      { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d_Plus one'], encapsulatedDecisions: ['d_Double'], inputDecisions: [], inputData: ['in_A'] },
    );
    const caller = decision('Caller', 'Service(10) + Service(A: 1)');
    caller.knowledgeRequirements = [{ requiredKnowledge: 'ds' }];
    m.drgElements.push(caller);
    const r = run(m, { A: 100 });
    expect(r.issues).toEqual([]);
    expect(r.values).toMatchObject({ Double: 200, 'Plus one': 201, Caller: 24 });
  });

  it('counts the rules that a decision reaches inside a decision service', () => {
    const m = model(
      input('A', 'number'),
      decision('Kind', table('UNIQUE', ['A'], ['Kind'], [['0', '"zero"'], ['1', '"one"']]), ['in_A']),
      { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d_Kind'], encapsulatedDecisions: [], inputDecisions: [], inputData: ['in_A'] },
    );
    const caller = decision('Caller', 'Service(1)');
    caller.knowledgeRequirements = [{ requiredKnowledge: 'ds' }];
    m.drgElements.push(caller);
    const r = run(m, { A: 0 });
    expect(r.values).toMatchObject({ Kind: 'zero', Caller: 'one' });
    // the result of the decision has the rule of the evaluation with the inputs of the case only
    expect(r.decisions['d_Kind'].table?.matchedRules).toEqual([0]);
    expect(r.decisionRules?.['d_Kind']).toEqual({ matchedRules: [0, 1], selectedRules: [0, 1] });
    expect(r.functionRules?.ds.calls).toBe(1);
  });

  it('checks the arguments of a decision service against the types of its inputs', () => {
    const m = model(
      input('A', 'number'),
      decision('Echo', 'A', ['in_A']),
      { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d_Echo'], encapsulatedDecisions: [], inputDecisions: [], inputData: ['in_A'] },
    );
    const caller = decision('Caller', '[Service(5), Service([6]), Service("oops")]');
    caller.knowledgeRequirements = [{ requiredKnowledge: 'ds' }];
    m.drgElements.push(caller);
    const r = createEngine(m).evaluate({ A: 1 }, 'Caller');
    expect(r.values.Caller).toEqual([5, 6, null]);
    expect(r.issues.map((i) => i.code)).toEqual(['BAD_ARGUMENT']);
    expect(createEngine(m).invoke('Service', ['oops']).value).toBe(null);
  });

  it('reads the arguments of a decision service call from JSON by the types of its inputs', () => {
    const m = model(
      input('Day', 'date'),
      input('Base', 'number'),
      decision('Year', 'Day.year + Base', ['in_Day', 'in_Base']),
      { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d_Year'], encapsulatedDecisions: [], inputDecisions: [], inputData: ['in_Day', 'in_Base'] },
    );
    expect(createEngine(m).invoke('Service', { Day: '2026-12-09', Base: 1 })).toMatchObject({ json: 2027, issues: [] });
    expect(createEngine(m).invoke('Service', ['2026-12-09', 1]).json).toBe(2027);
    const wrong = createEngine(m).invoke('Service', ['not a date', 1]);
    expect(wrong.json).toBe(null);
    expect(wrong.issues.map((i) => i.code)).toContain('INPUT_TYPE');
  });

  it('gives the decisions inside a decision service call, and the result in the type of the service (1.19)', () => {
    const m = model(
      input('A', 'number'),
      decision('Kind', table('UNIQUE', ['A'], ['Kind'], [['0', '"zero"'], ['1', '"one"']]), ['in_A']),
      decision('Label', 'Kind + "!"', ['d_Kind']),
      { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service', typeRef: 'string' }, outputDecisions: ['d_Label'], encapsulatedDecisions: ['d_Kind'], inputDecisions: [], inputData: ['in_A'] },
      { kind: 'decisionService', id: 'ds2', name: 'Wrong', variable: { name: 'Wrong', typeRef: 'number' }, outputDecisions: ['d_Label'], encapsulatedDecisions: ['d_Kind'], inputDecisions: [], inputData: ['in_A'] },
    );
    const called = createEngine(m).invoke('Service', [1]);
    expect(called).toMatchObject({ json: 'one!', issues: [] });
    expect(Object.keys(called.decisions ?? {}).sort()).toEqual(['d_Kind', 'd_Label']);
    expect(called.decisions?.d_Kind).toMatchObject({ json: 'one', table: { matchedRules: [1] } });
    expect(createEngine(m).invoke('Wrong', [1])).toMatchObject({ json: null });
    expect(createEngine(m).invoke('Wrong', [1]).issues.map((i) => i.code)).toEqual(['TYPE_MISMATCH']);
    const day = model(
      input('D', 'date'),
      decision('Same', 'D', ['in_D']),
      { kind: 'decisionService', id: 'ds', name: 'Stamp', variable: { name: 'Stamp', typeRef: 'dateTime' }, outputDecisions: ['d_Same'], encapsulatedDecisions: [], inputDecisions: [], inputData: ['in_D'] },
    );
    expect(createEngine(day).invoke('Stamp', ['2026-12-11']).json).toBe('2026-12-11T00:00:00Z');
  });

  it('reports a broken link inside a decision service to the caller', () => {
    const broken = decision('Answer', '42', ['d_missing']);
    const m = model(broken, { kind: 'decisionService', id: 'ds', name: 'Service', variable: { name: 'Service' }, outputDecisions: ['d_Answer'], encapsulatedDecisions: [], inputDecisions: [], inputData: [] });
    const caller = decision('Caller', 'Service()');
    caller.knowledgeRequirements = [{ requiredKnowledge: 'ds' }];
    m.drgElements.push(caller);
    const r = createEngine(m).evaluate({}, 'Caller');
    expect(r.values.Caller).toBe(42);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ severity: 'error', code: 'BROKEN_LINK', elementId: 'd_Answer' });
  });
});

describe('the model check', () => {
  it('finds problems before any value is known', () => {
    const m = model(
      input('Score', 'tScore'),
      input('Score'),
      decision('Result', table('COLLECT', ['Score', 'Scor'], ['A', 'B'], [['> 5', '1 +'], ['-', '-', '1', '2']], 'SUM'), ['in_Score']),
    );
    const issues = validateModel(m);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('DUPLICATE_ID');
    expect(codes).toContain('DUPLICATE_NAME');
    expect(codes).toContain('UNKNOWN_TYPE');
    expect(issues.filter((i) => i.code === 'TABLE_SHAPE').map((i) => i.message)).toEqual([
      'Hit policy COLLECT with SUM works only with one output column.',
      'Rule 1 has 2 input cells and 0 output cells, but the table has 2 input columns and 2 output columns.',
    ]);
    expect(issues.find((i) => i.code === 'UNKNOWN_NAME')).toMatchObject({ cell: { column: 1, part: 'inputExpression' }, message: 'Input column 2: The name "Scor" is not known here.' });
    expect(issues.find((i) => i.code === 'FEEL_SYNTAX')).toMatchObject({ cell: { rule: 0, column: 1, part: 'input' }, source: '1 +' });
  });

  it('accepts names that the expression defines itself', () => {
    const m = model(
      input('Orders'),
      decision('Total', 'sum(for o in Orders return o.amount) + count(Orders[amount > 10]) + {x: 1, y: x}.y + (function(a) a)(1)', ['in_Orders']),
    );
    expect(validateModel(m)).toEqual([]);
    expect(run(m, { Orders: [{ amount: 5 }, { amount: 20 }] }).values.Total).toBe(28);
  });
});
