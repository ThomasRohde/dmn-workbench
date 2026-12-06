import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine, createModel, evaluateFeel, feelTypes, fieldsOfType, parseDmn, typeText, typeWarnings, validateModel } from '../src';

const empty = createModel('Types');
const types = (text: string) => feelTypes(empty, text);
const typeOf = (text: string) => typeText(types(text).type);

describe('static types of FEEL text (version 1.1)', () => {
  it('knows the type of literals, operators, lists, contexts and built-in functions', () => {
    const cases: [string, string][] = [
      ['1 + 2', 'number'],
      ['"a" + "b"', 'string'],
      ['1 < 2', 'boolean'],
      ['not(true)', 'boolean'],
      ['date("2026-01-01")', 'date'],
      ['@"2026-01-01" + @"P1D"', 'date'],
      ['@"2026-01-02" - @"2026-01-01"', 'days and time duration'],
      ['@"P1D" * 2', 'days and time duration'],
      ['@"P2D" / @"P1D"', 'number'],
      ['@"P1Y" + @"P2M"', 'years and months duration'],
      ['date and time("2026-01-01T10:00:00").hour', 'number'],
      ['[1, 2, 3]', 'list of number'],
      ['[1, "a"]', 'list of values'],
      ['[1, 2, 3][1]', 'number'],
      ['[1, 2, 3][item > 1]', 'list of number'],
      ['{a: 1, b: "x"}.b', 'string'],
      ['[{a: 1}, {a: 2}].a', 'list of number'],
      ['for x in [1, 2] return x * 2', 'list of number'],
      ['some x in [1, 2] satisfies x > 1', 'boolean'],
      ['if true then 1 else 2', 'number'],
      ['if true then 1 else "a"', 'not known'],
      ['if true then 1 else null', 'number'],
      ['string length("abc")', 'number'],
      ['substring("abc", 2)', 'string'],
      ['split("a b", " ")', 'list of string'],
      ['count([1, 2])', 'number'],
      ['max([1, 2])', 'number'],
      ['max(1, 2)', 'number'],
      ['sort(["b", "a"])', 'list of string'],
      ['append([1], 2)', 'list of number'],
      ['abs(@"-P1D")', 'days and time duration'],
      ['today()', 'date'],
      ['[1..5]', 'range of number'],
      ['function(a: number, b) a + 1', 'function (a, b) that gives number'],
      ['unknown name + 1', 'not known'],
      ['null', 'null'],
    ];
    for (const [text, type] of cases) {
      expect([text, typeOf(text)]).toEqual([text, type]);
      expect([text, types(text).warnings.map((w) => w.message)]).toEqual([text, []]);
    }
  });

  it('says nothing where the type is not known, and nothing for what FEEL allows', () => {
    const fine = [
      'x + 1',
      'x.y.z',
      'x = "a"',
      'if x then 1 else 2',
      '1 in [1..3]',
      '1 in (1, 2, [5..9])',
      '"a" in ("a", "b")',
      '5 in (> 3, < 9)',
      '1[1]',
      'count(1)',
      'sum(1, 2, 3)',
      'sum([1, 2, 3])',
      'number("1")',
      'string(1)',
      'date(2026, 1, 1)',
      'time(date("2026-01-01"))',
      'date and time(date("2026-01-01"), time("10:00:00"))',
      '@"2026-01-02T00:00:00Z" - @"2026-01-01"',
      'false and 1',
      'true or "a"',
      'null + 1',
      'null = 1',
      '[1] = [1]',
      '{a: 1} = {a: 1}',
      '[1, 2][item > x]',
      'for i in 1..3 return i * 2',
      'x[a > 1].b',
      'x instance of number',
      'string join(["a", "b"], ", ")',
      'list contains([1, 2], "a")',
      'contains("abc", "b")',
      'decimal(1.234, 2)',
      'floor(1.5)',
      'is(1, "a")',
      'get value({a: 1}, "a")',
      '{a: 1, b: a + 1}.b',
      'function(a) a + 1',
      '(function(a: number) a + 1)(2)',
    ];
    for (const text of fine) expect([text, types(text).warnings.map((w) => w.message)]).toEqual([text, []]);
  });

  // The rule of the plan: a false warning is worse than no warning. So each text here must give null when it runs
  // (or the warning says in plain words what happens: a test that never matches, an `if` that always takes else).
  it('warns where the types surely do not fit, and the engine gives null at each such place', () => {
    const faults: [string, RegExp][] = [
      ['1 + "a"', /cannot add a number and a string/],
      ['"a" + 1', /cannot add a string and a number/],
      ['true + 1', /cannot add a boolean and a number/],
      ['"a" * 2', /cannot multiply a string and a number/],
      ['@"2026-01-01" + 1', /cannot add a date and a number/],
      ['@"10:00:00" + @"P1Y"', /cannot add a time and a years and months duration/],
      ['@"P1Y" + @"P1D"', /cannot add/],
      ['2 / @"P1D"', /cannot divide a number and a days and time duration/],
      ['@"P1D" * @"P1D"', /does not work with two days and time duration values/],
      ['1 ** "2"', /cannot raise/],
      ['-"a"', /minus sign does not work in front of a string/],
      ['1 = "1"', /A number is compared with a string/],
      ['1 != "1"', /A number is compared with a string/],
      ['1 < "2"', /A number is compared with a string/],
      ['true = 1', /A boolean is compared with a number/],
      ['true < false', /does not work with true and false/],
      ['@"2026-01-01" = @"2026-01-01T00:00:00"', /A date is compared with a date and time/],
      ['@"P1D" = @"P1Y"', /is compared with/],
      ['1 between "a" and "c"', /A number is compared with a string/],
      ['"abc".length', /A string has no fields/],
      ['(1).x', /A number has no fields/],
      ['@"2026-01-01".hour', /A date has no field "hour". Its fields are: year, month, day, weekday/],
      ['@"P1Y".days', /has no field "days"/],
      ['1 and true', /"and" needs true or false on each side, but the left side is a number/],
      ['true and "a"', /the right side is a string/],
      ['substring(5, 1)', /Parameter 1 of "substring" must be a string, but it gets a number/],
      ['substring("abc", "1")', /Parameter 2 of "substring" must be a number, but it gets a string/],
      ['string length(5)', /Parameter 1 of "string length" must be a string/],
      ['upper case(1)', /must be a string/],
      ['abs("x")', /must be a number or a duration/],
      ['floor("1")', /must be a number/],
      ['contains(1, "1")', /must be a string/],
      ['not(1)', /must be a boolean/],
      ['date(1)', /Parameter 1 of "date" must be a string/],
      ['sum("a")', /must be a number/],
      ['sum(["a"])', /must be a list of numbers, but it gets a list of string values/],
      ['(function(a: number) a + 1)("x")', /The parameter "a" has the type number, but it gets a string/],
    ];
    for (const [text, message] of faults) {
      const w = types(text).warnings;
      expect([text, w.length]).toEqual([text, 1]);
      expect(w[0]).toMatchObject({ severity: 'warning', code: 'TYPE', source: text });
      expect(w[0].message).toMatch(message);
      expect([text, evaluateFeel(text).value]).toEqual([text, null]);
    }
    // these say what happens in other words than "null"
    expect(types('1 in ("a", "b")').warnings.map((w) => w.message)).toEqual([
      'The value is a number, and it is compared with a string. This test never matches.',
      'The value is a number, and it is compared with a string. This test never matches.',
    ]);
    expect(evaluateFeel('1 in ("a", "b")').value).toBe(null);
    expect(types('if 1 then 2 else 3').warnings[0].message).toBe('The condition of "if" is a number, not true or false. So the result is always the "else" part.');
    expect(evaluateFeel('if 1 then 2 else 3').value).toBe(3);
    expect(types('{a: 1}.b').warnings[0].message).toBe('This context has no field "b". Its fields are: a.');
    expect(evaluateFeel('{a: 1}.b').value).toBe(null);
  });

  it('gives the place of the fault, and the type of each part of the text', () => {
    const t = types('1 + string length(5)');
    expect(t.warnings[0].span).toEqual({ start: 18, end: 19 });
    const r = types('{a: {b: 1}}.a');
    expect(typeText(r.at(13)!.type)).toBe('context with the field b');
    expect(fieldsOfType(r.at(13)!.type).map((f) => `${f.name}: ${typeText(f.type)}`)).toEqual(['b: number']);
    expect(fieldsOfType(types('@"2026-01-01"').type).map((f) => f.name)).toEqual(['year', 'month', 'day', 'weekday']);
    expect(fieldsOfType(types('[1..2]').type).map((f) => f.name)).toEqual(['start', 'end', 'start included', 'end included']);
  });

  it('reads unary tests against the type of the value', () => {
    const tests = (text: string, inputTypeRef: string) => feelTypes(empty, text, { mode: 'unaryTests', inputTypeRef }).warnings.map((w) => w.message);
    expect(tests('"a", "b"', 'string')).toEqual([]);
    expect(tests('> 5', 'number')).toEqual([]);
    expect(tests('[1..5], 9', 'number')).toEqual([]);
    expect(tests('not("a")', 'string')).toEqual([]);
    expect(tests('-', 'number')).toEqual([]);
    expect(tests('? > 5', 'number')).toEqual([]);
    expect(tests('starts with(?, "a")', 'string')).toEqual([]);
    expect(tests('"a"', 'number')).toEqual(['The value is a number, and it is compared with a string. This test never matches.']);
    expect(tests('> "a"', 'number')).toEqual(['The value is a number, and it is compared with a string. This test never matches.']);
    expect(tests('[1..5]', 'string')).toEqual(['The value is a string, and the range is of number values. This test never matches.']);
    expect(tests('"a"', 'Any')).toEqual([]);
  });
});

const lit = (text: string, attrs = '') => `<literalExpression${attrs}><text>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></literalExpression>`;
const model = (body: string) =>
  parseDmn(`<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="M" namespace="n">
  <itemDefinition name="tPerson"><itemComponent name="name"><typeRef>string</typeRef></itemComponent><itemComponent name="age"><typeRef>number</typeRef></itemComponent>
    <itemComponent name="home address"><itemComponent name="city"><typeRef>string</typeRef></itemComponent></itemComponent></itemDefinition>
  <itemDefinition name="tPeople" isCollection="true"><typeRef>tPerson</typeRef></itemDefinition>
  <itemDefinition name="tLevel"><typeRef>string</typeRef><allowedValues><text>"low", "high"</text></allowedValues></itemDefinition>
  <inputData id="i_person" name="Person"><variable name="Person" typeRef="tPerson"/></inputData>
  <inputData id="i_people" name="People"><variable name="People" typeRef="tPeople"/></inputData>
  <inputData id="i_free" name="Free"><variable name="Free"/></inputData>
  <businessKnowledgeModel id="b_fee" name="Fee"><variable name="Fee"/>
    <encapsulatedLogic><formalParameter name="amount" typeRef="number"/><formalParameter name="level" typeRef="tLevel"/>${lit('if level = "high" then amount * 2 else amount')}</encapsulatedLogic>
  </businessKnowledgeModel>
  ${body}
</definitions>`).model!;
const needs = `<informationRequirement><requiredInput href="#i_person"/></informationRequirement><informationRequirement><requiredInput href="#i_people"/></informationRequirement><informationRequirement><requiredInput href="#i_free"/></informationRequirement><knowledgeRequirement><requiredKnowledge href="#b_fee"/></knowledgeRequirement>`;
const decision = (logic: string, typeRef = '') => model(`<decision id="d" name="D"><variable name="D"${typeRef ? ` typeRef="${typeRef}"` : ''}/>${needs}${logic}</decision>`);
const messages = (m: ReturnType<typeof model>) => typeWarnings(m).map((w) => w.message);

describe('type warnings of a model (version 1.1)', () => {
  it('reads the types of the inputs, and finds a field that the type does not have', () => {
    expect(messages(decision(lit('Person.age + 1')))).toEqual([]);
    expect(messages(decision(lit('Person.home address.city + "!"')))).toEqual([]);
    expect(messages(decision(lit('People[age > 18].name')))).toEqual([]);
    expect(messages(decision(lit('for p in People return p.age * 2')))).toEqual([]);
    expect(messages(decision(lit('Free.anything + Free')))).toEqual([]);
    const w = typeWarnings(decision(lit('Person.agee + 1')));
    expect(w).toEqual([
      { severity: 'warning', code: 'TYPE', message: 'The type tPerson has no field "agee". Its fields are: name, age, home address.', elementId: 'd', elementName: 'D', span: { start: 0, end: 11 }, source: 'Person.agee + 1' },
    ]);
    expect(messages(decision(lit('Person.name + 1')))).toEqual(['"+" cannot add a string and a number. The result is null.']);
    expect(messages(decision(lit('People[name > 18]')))).toEqual(['A string is compared with a number. The result is null, so the comparison is never true.']);
    expect(messages(decision(lit('for p in People return p.age + p.name')))).toEqual(['"+" cannot add a number and a string. The result is null.']);
    expect(messages(decision(lit('some p in People satisfies p.city = "x"')))).toEqual(['The type tPerson has no field "city". Its fields are: name, age, home address.']);
  });

  it('is apart from the model check: validateModel does not have a type warning', () => {
    const m = decision(lit('Person.name + 1'));
    expect(validateModel(m).filter((i) => i.code === 'TYPE')).toEqual([]);
    expect(createEngine(m).evaluate({ Person: { name: 'a', age: 1 } }).values.D).toBe(null);
  });

  it('checks the result against the declared type', () => {
    expect(messages(decision(lit('Person.age'), 'number'))).toEqual([]);
    expect(messages(decision(lit('Person.age'), 'tLevel'))).toEqual(['The value is a number, but the type of "D" is tLevel (string). A value that does not fit its type becomes null.']);
    expect(messages(decision(lit('Person'), 'string'))).toEqual(['The value is a value of the type tPerson, but the type of "D" is string. A value that does not fit its type becomes null.']);
    // one value fits a list, a list can fit one value, a date fits a date and time
    expect(messages(decision(lit('Person'), 'tPeople'))).toEqual([]);
    expect(messages(decision(lit('People'), 'tPerson'))).toEqual([]);
    expect(messages(decision(lit('today()'), 'dateTime'))).toEqual([]);
    expect(messages(decision(lit('[1, 2]'), 'tPeople'))).toEqual(['The value is a list of number values, but the type of "D" is list of tPerson. A value that does not fit its type becomes null.']);
    const m = decision(lit('Person.age'), 'tLevel');
    expect(createEngine(m).evaluate({ Person: { name: 'a', age: 1 } }).values.D).toBe(null);
  });

  it('checks the cells of a decision table', () => {
    const table = (rules: [string, string][], out = '') => `<decisionTable hitPolicy="FIRST"><input><inputExpression><text>Person.age</text></inputExpression></input><output name="o"${out}/>
      ${rules.map(([i, o]) => `<rule><inputEntry><text>${i.replace(/</g, '&lt;')}</text></inputEntry><outputEntry><text>${o}</text></outputEntry></rule>`).join('')}</decisionTable>`;
    expect(messages(decision(table([['< 18', '"young"'], ['[18..65]', '"adult"'], ['-', '"old"']]), 'string'))).toEqual([]);
    const w = typeWarnings(decision(table([['"18"', '"young"'], ['-', '5']]), 'string'));
    expect(w.map((i) => [i.message, i.cell])).toEqual([
      ['Rule 1, input column 1: The value is a number, and it is compared with a string. This test never matches.', { rule: 0, column: 0, part: 'input' }],
      ['Rule 2, output column 1: The value is a number, but the type of "D" is string. A value that does not fit its type becomes null.', { rule: 1, column: 0, part: 'output' }],
    ]);
    expect(messages(decision(table([['-', '5']], ' typeRef="boolean"')))).toEqual(['Rule 1, output column 1: The value is a number, but the type of the column is boolean. A value that does not fit its type becomes null.']);
    // the type of a table with no declared type comes from its cells
    const two = model(`<decision id="a" name="A"><variable name="A"/>${needs}${table([['< 18', '1'], ['-', '2']])}</decision>
      <decision id="d" name="D"><variable name="D"/><informationRequirement><requiredDecision href="#a"/></informationRequirement>${lit('A + "x"')}</decision>`);
    expect(messages(two)).toEqual(['"+" cannot add a number and a string. The result is null.']);
  });

  it('checks a call of a BKM: the parameters and the result', () => {
    expect(messages(decision(lit('Fee(Person.age, "high") + 1')))).toEqual([]);
    expect(messages(decision(lit('Fee(Person.name, "high")')))).toEqual(['The parameter "amount" of "Fee" has the type number, but it gets a string. The call then gives null.']);
    expect(messages(decision(lit('Fee(amount: 1, level: 2)')))).toEqual(['The parameter "level" of "Fee" has the type tLevel (string), but it gets a number. The call then gives null.']);
    expect(messages(decision(lit('Fee(1, "high") + "x"')))).toEqual(['"+" cannot add a number and a string. The result is null.']);
    const boxed = `<invocation>${lit('Fee')}<binding><parameter name="amount"/>${lit('"ten"')}</binding><binding><parameter name="level"/>${lit('"low"')}</binding></invocation>`;
    expect(messages(decision(boxed))).toEqual(['The value is a string, but the type of the parameter "amount" of "Fee" is number. A value that does not fit its type becomes null.']);
    expect(createEngine(decision(boxed)).evaluate({}).values.D).toBe(null);
  });

  it('checks a boxed context, a relation and the boxed if, filter and loops', () => {
    const context = `<context><contextEntry><variable name="base" typeRef="number"/>${lit('Person.name')}</contextEntry><contextEntry><variable name="twice"/>${lit('base * 2')}</contextEntry><contextEntry>${lit('twice + "x"')}</contextEntry></context>`;
    expect(messages(decision(context))).toEqual([
      'The value is a string, but the type of the entry "base" is number. A value that does not fit its type becomes null.',
      '"+" cannot add a number and a string. The result is null.',
    ]);
    const filter = `<filter><in>${lit('People')}</in><match>${lit('age > "18"')}</match></filter>`;
    expect(messages(decision(filter))).toEqual(['A number is compared with a string. The result is null, so the comparison is never true.']);
    const loop = `<for iteratorVariable="one"><in>${lit('People')}</in><return>${lit('one.age + one.name')}</return></for>`;
    expect(messages(decision(loop))).toEqual(['"+" cannot add a number and a string. The result is null.']);
    const cond = `<conditional><if>${lit('Person.age')}</if><then>${lit('1')}</then><else>${lit('2')}</else></conditional>`;
    expect(messages(decision(cond))).toEqual(['The box "if" gives number, not true or false. So the result is null.']);
    expect(createEngine(decision(cond)).evaluate({ Person: { name: 'a', age: 1 } }).values.D).toBe(null);
  });

  it('gives the types of one text for an editor, with the names of the element and more names', () => {
    const m = decision(lit('1'));
    const t = feelTypes(m, 'Person.home address', { element: 'D' });
    expect(typeText(t.type)).toBe('context with the field city');
    expect(typeText(t.at(3)!.type)).toBe('tPerson');
    expect(fieldsOfType(t.at(3)!.type).map((f) => f.name)).toEqual(['name', 'age', 'home address']);
    expect(typeText(feelTypes(m, 'People.age', { element: 'D' }).type)).toBe('list of number');
    expect(typeText(feelTypes(m, 'Fee', { element: 'D' }).type)).toBe('function (amount, level) that gives number');
    expect(feelTypes(m, 'x + "a"', { element: 'D', names: [{ name: 'x', typeRef: 'number' }] }).warnings.map((w) => w.message)).toEqual(['"+" cannot add a number and a string. The result is null.']);
    expect(feelTypes(m, 'f(1)', { names: [{ name: 'f', typeRef: 'string', parameters: [{ name: 'a', typeRef: 'string' }] }] }).warnings.map((w) => w.message)).toEqual([
      'The parameter "a" of "f" has the type string, but it gets a number. The call then gives null.',
    ]);
    // text that cannot be read has no types and no warnings: the syntax check says what is wrong
    expect(feelTypes(m, '1 +', { element: 'D' })).toMatchObject({ type: { kind: 'any' }, warnings: [] });
    // a name with no declared type: the item of a list, and the value of an earlier name
    const messages = (text: string, names: { name: string; typeRef?: string; valueText?: string; itemOf?: string }[]) => feelTypes(m, text, { names }).warnings.map((w) => w.message);
    expect(messages('p * "a"', [{ name: 'p', itemOf: '[1, 2, 3]' }])).toEqual(['"*" cannot multiply a number and a string. The result is null.']);
    expect(messages('p * 2', [{ name: 'p', itemOf: '[1, 2, 3]' }])).toEqual([]);
    expect(messages('p * 2', [{ name: 'p', itemOf: '"abc"' }]).length).toBe(1);
    expect(messages('Tax + "a"', [{ name: 'Net', valueText: '100' }, { name: 'Tax', valueText: 'Net * 0.25' }])).toEqual(['"+" cannot add a number and a string. The result is null.']);
    expect(messages('p + "a"', [{ name: 'p', typeRef: 'string', itemOf: '[1, 2]' }])).toEqual([]);
    expect(messages('p + "a"', [{ name: 'p', itemOf: '1 +' }])).toEqual([]);
  });

  // The gate of the plan: no type warning on the worked examples and the samples.
  it('has no warning on the samples and the worked examples', () => {
    const root = resolve(__dirname, '../../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(join(dir, e.name));
        else if (e.name.endsWith('.dmn')) files.push(join(dir, e.name));
      }
    };
    walk(join(root, 'examples'));
    walk(join(root, 'packages/workbench/samples'));
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const m = parseDmn(readFileSync(file, 'utf8')).model!;
      expect([file, typeWarnings(m).map((w) => `${w.elementName}: ${w.message}`)]).toEqual([file, []]);
    }
  });
});
