import { describe, expect, it } from 'vitest';
import { detachCase, matchesExpected, parseTests, stringifyTests } from '../src/tests-file';

const SOURCE = `# Tests for the loan model
model: loan.dmn

cases:
  # the normal path
  - name: Medium risk
    inputs:
      Loan request: { amount: 180000, rate: 0.041, months: 240 }   # flow style stays
      Applicant: { age: 34, credit score: 668 }
    expect:
      Pre-approval: Approved   # the final answer

  - name: At the limit
    description: Policy 4.2
    inputs:
      Applicant:
        age: 25
        credit score: 620
    expected:
      Pre-approval: Referred
`;

describe('tests file', () => {
  it('writes the same text when nothing changed', () => {
    const { doc, error } = parseTests(SOURCE);
    expect(error).toBeUndefined();
    expect(stringifyTests(doc, 'loan.dmn')).toBe(SOURCE);
  });

  it('keeps comments and formatting when one value changes', () => {
    const { doc } = parseTests(SOURCE);
    doc.cases[0].inputs.Applicant.age = 35;
    doc.cases[1].expect['Pre-approval'] = 'Approved';
    const out = stringifyTests(doc, 'loan.dmn');
    expect(out).toContain('# Tests for the loan model');
    expect(out).toContain('# the normal path');
    expect(out).toContain('Loan request: { amount: 180000, rate: 0.041, months: 240 }   # flow style stays');
    expect(out).toContain('Applicant: { age: 35, credit score: 668 }');
    expect(out).toContain('Pre-approval: Approved   # the final answer');
    expect(out).toContain('expected:\n      Pre-approval: Approved');
    expect(out).not.toContain('age: 34');
    // only the two changed lines are different
    const before = SOURCE.split('\n'), after = out.split('\n');
    expect(after.length).toBe(before.length);
    expect(after.filter((line, i) => line !== before[i]).length).toBe(2);
  });

  it('adds, removes, renames and moves cases without touching the others', () => {
    const { doc } = parseTests(SOURCE);
    doc.cases[1].name = 'Exactly at the limit';
    doc.cases.push({ name: 'New case', inputs: { Applicant: { age: 70 } }, expect: { 'Pre-approval': 'Referred' } });
    doc.cases.reverse();
    const out = stringifyTests(doc, 'loan.dmn');
    const again = parseTests(out).doc;
    expect(again.cases.map(c => c.name)).toEqual(['New case', 'Exactly at the limit', 'Medium risk']);
    expect(out).toContain('# the normal path');
    expect(out).toContain('description: Policy 4.2');
    expect(out).toContain('# the final answer');
    expect(again.cases[0].inputs).toEqual({ Applicant: { age: 70 } });

    const { doc: d2 } = parseTests(SOURCE);
    d2.cases.splice(0, 1);
    const out2 = stringifyTests(d2, 'loan.dmn');
    expect(parseTests(out2).doc.cases.map(c => c.name)).toEqual(['At the limit']);
    expect(out2).toContain('# Tests for the loan model');
  });

  it('a copied case is a new entry and the original keeps its comments', () => {
    const { doc } = parseTests(SOURCE);
    const copy = detachCase(doc.cases[0]);
    copy.name = 'Medium risk (copy)';
    doc.cases.splice(1, 0, copy);
    const out = stringifyTests(doc, 'loan.dmn');
    expect(parseTests(out).doc.cases.map(c => c.name)).toEqual(['Medium risk', 'Medium risk (copy)', 'At the limit']);
    expect(out.match(/# the final answer/g)?.length).toBe(1);
  });

  it('changes the kind of a value and removes keys', () => {
    const { doc } = parseTests(SOURCE);
    doc.cases[0].inputs['Loan request'] = 5;
    delete doc.cases[0].expect['Pre-approval'];
    doc.cases[0].expect.Affordability = true;
    delete doc.cases[1].description;
    const again = parseTests(stringifyTests(doc, 'loan.dmn')).doc;
    expect(again.cases[0].inputs['Loan request']).toBe(5);
    expect(again.cases[0].expect).toEqual({ Affordability: true });
    expect(again.cases[1].description).toBeUndefined();
  });

  it('writes a new file from nothing and sets the model name', () => {
    const text = stringifyTests({ cases: [{ name: 'A', inputs: { x: 1 }, expect: { y: 'b' } }] }, 'm.dmn');
    expect(text).toBe('model: m.dmn\ncases:\n  - name: A\n    inputs:\n      x: 1\n    expect:\n      y: b\n');
    const renamed = stringifyTests(parseTests(SOURCE).doc, 'other.dmn');
    expect(renamed).toContain('model: other.dmn');
    expect(renamed).toContain('# Tests for the loan model');
  });

  it('keeps a string that looks like a number as a string', () => {
    const { doc } = parseTests('cases:\n  - name: A\n    inputs: { code: abc }\n    expect: {}\n');
    doc.cases[0].inputs.code = '123';
    expect(parseTests(stringifyTests(doc)).doc.cases[0].inputs.code).toBe('123');
  });

  it('compares numbers at the precision of the test', () => {
    expect(matchesExpected(1100.26, 1100.2567)).toBe(true);
    expect(matchesExpected(1100.26, '1100.2567000000000000000000000001')).toBe(true);
    expect(matchesExpected(1100.26, 1100.27)).toBe(false);
    // small numbers are not all the same number
    expect(matchesExpected(1e-10, 0)).toBe(false);
    expect(matchesExpected(1e-12, 9e-10)).toBe(false);
    expect(matchesExpected(0, 1e-10)).toBe(false);
    expect(matchesExpected(0, 0)).toBe(true);
    expect(matchesExpected(1e-10, 1.0000000000001e-10)).toBe(true);
    expect(matchesExpected('Approved', 'Approved')).toBe(true);
    expect(matchesExpected({ a: [1, 2] }, { a: [1, 2], b: 3 })).toBe(true);
  });
});

describe('a tests file with its own spacing', () => {
  const COMPACT = `model: fleet.dmn
cases:
- name:   One car
  inputs:
    Policy: {"start date":"2026-03-01","months":18, "cover":"comprehensive"}
    Fleet: {"vehicles":[{"id":"c1","kind":"car","garaged":true},{"id":"c2","kind":"car, large","garaged":false}],"drivers":[]}
    Tags: [ a,b ,  c ]
  expect:
    Premium:    1200.50
- name: Two cars
  inputs:
    Policy: {"start date":"2026-03-01","months":24, "cover":"comprehensive"}
  expect: {Premium: 2000}
`;

  it('stays as it is, character for character, when nothing changed', () => {
    expect(stringifyTests(parseTests(COMPACT).doc, 'fleet.dmn')).toBe(COMPACT);
  });

  it('the sample files stay as they are when nothing changed', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = new URL('../samples/', import.meta.url);
    const names = readdirSync(dir).filter(n => n.endsWith('.tests.yaml'));
    expect(names.length).toBeGreaterThan(2);
    for (const name of names) {
      const text = readFileSync(new URL(name, dir), 'utf8');
      const { doc, error } = parseTests(text);
      expect(error, name).toBeUndefined();
      expect(stringifyTests(doc, name.replace('.tests.yaml', '.dmn')), name).toBe(text);
    }
  });

  it('changes only the line of the value that changed', () => {
    const { doc } = parseTests(COMPACT);
    doc.cases[1].expect.Premium = 2100;
    const out = stringifyTests(doc, 'fleet.dmn').split('\n');
    const lines = COMPACT.split('\n');
    expect(out.length).toBe(lines.length);
    const different = out.map((line, i) => (line === lines[i] ? '' : line)).filter(Boolean);
    expect(different).toEqual(['  expect: { Premium: 2100 }']);
  });

  it('does not take a changed text for the old text because only spaces differ', () => {
    const { doc } = parseTests(COMPACT);
    doc.cases[0].inputs.Fleet.vehicles[1].kind = 'car,large';
    const out = stringifyTests(doc, 'fleet.dmn');
    expect(parseTests(out).doc.cases[0].inputs.Fleet.vehicles[1].kind).toBe('car,large');
    expect(out).toContain('    Policy: {"start date":"2026-03-01","months":18, "cover":"comprehensive"}\n');
    expect(out).toContain('    Tags: [ a,b ,  c ]\n');
  });

  it('saves a file where 2,000 cases changed without a long wait', () => {
    const text = 'model: m.dmn\ncases:\n' + Array.from({ length: 2000 }, (_, i) => `  - name: Case ${i}\n    inputs: {"a":${i}, "b":[1,2]}\n    expect:\n      Out: ${i}\n`).join('');
    const { doc } = parseTests(text);
    for (const c of doc.cases) { c.inputs.c = c.inputs.a; delete c.inputs.a; }
    const start = Date.now();
    const out = stringifyTests(doc, 'm.dmn');
    expect(Date.now() - start).toBeLessThan(4000);
    expect(parseTests(out).doc.cases[1999].inputs).toEqual({ b: [1, 2], c: 1999 });
  });

  it('does not take null for infinity', () => {
    const INF = `model: m.dmn
cases:
  - name: Big
    inputs: { x: .inf }
    expect:
      Out: 1
`;
    const { doc } = parseTests(INF);
    expect(stringifyTests(doc, 'm.dmn')).toBe(INF);
    doc.cases[0].inputs.x = null;
    expect(parseTests(stringifyTests(doc, 'm.dmn')).doc.cases[0].inputs.x).toBe(null);
  });

  it('keeps a change of only spaces inside a block of text', () => {
    const BLOCK = `model: m.dmn
cases:
  - name: Block
    inputs:
      Text: |
        {"a": 1}
    expect:
      Out: 1
`;
    const { doc } = parseTests(BLOCK);
    expect(doc.cases[0].inputs.Text).toBe('{"a": 1}\n');
    doc.cases[0].inputs.Text = '{"a":1}\n';
    const out = stringifyTests(doc, 'm.dmn');
    expect(parseTests(out).doc.cases[0].inputs.Text).toBe('{"a":1}\n');
    expect(stringifyTests(parseTests(BLOCK).doc, 'm.dmn')).toBe(BLOCK);
  });
});

describe('a tests file in the wrong form', () => {
  it('is reported, so that a save cannot replace it with an empty list', async () => {
    const { parseTests } = await import('../src/tests-file');
    const mapping = parseTests('model: m.dmn\ncases:\n  name: A\n  inputs: { X: 1 }\n');
    expect(mapping.error).toMatch(/"cases:" must be a list/);
    expect(parseTests('cases:\n  - name: A\n  - just text\n').error).toMatch(/case 2/);
    expect(parseTests('cases:\n  - name: A\n    inputs: { X: 1 }\n').error).toBeUndefined();
    expect(parseTests('model: m.dmn\n').error).toBeUndefined();
  });

  it('reports "inputs" or "expect" that is not a map, with the words of the command dmn (since 1.27.2)', async () => {
    const { readTestCases } = await import('../../wizard/src/decision/build-core');
    for (const text of ['cases:\n  - name: A\n    inputs: [2]\n    expect: { Fee: null }\n', 'cases:\n  - name: A\n    inputs: { X: 1 }\n    expect: 99\n', 'cases:\n  - inputs: { X: 1 }\n    expected: yes\n']) {
      const error = parseTests(text).error;
      expect(error).toMatch(/is (a list|the number 99|a text)\. It must be a map of/);
      expect(error).toBe(readTestCases(text).error);
    }
    // empty is an empty map, as before
    expect(parseTests('cases:\n  - name: A\n    inputs:\n    expect:\n')).toMatchObject({ doc: { cases: [{ inputs: {}, expect: {} }] } });
  });
});

describe('the test clock', () => {
  it('runs every case with the time of "now:" at the top of the file, as dmn test does', async () => {
    const engine = await import('../src/engine');
    const { evaluateAll } = await import('../src/store');
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Clock" namespace="urn:clock">
      <decision id="d_year" name="Year"><variable name="Year" typeRef="number"/><literalExpression><text>now().year</text></literalExpression></decision>
    </definitions>`;
    const model = engine.parseDmn(xml).model!;
    const file = 'now: 2025-06-15T12:00:00Z\ncases:\n  - name: Year of the clock\n    inputs: {}\n    expect: { Year: 2025 }\n';
    const { doc } = parseTests(file);
    expect(evaluateAll(model, doc).results[0].pass).toBe(true);
    // the key stays when the file is saved
    expect(stringifyTests(doc)).toMatch(/^now: 2025-06-15T12:00:00Z$/m);
    // with no clock, the case runs with the time of the run
    const { doc: noClock } = parseTests(file.replace(/^now: .*\n/, ''));
    expect(evaluateAll(model, noClock).results[0].pass).toBe(new Date().getFullYear() === 2025);
  });

  it('gives today() the date at the offset of "now:", and a date alone is 00:00 UTC (1.17.5)', async () => {
    const engine = await import('../src/engine');
    const { evaluateAll } = await import('../src/store');
    const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="c" name="Clock" namespace="urn:clock">
      <decision id="d_day" name="Day"><variable name="Day" typeRef="string"/><literalExpression><text>string(today())</text></literalExpression></decision>
    </definitions>`;
    const model = engine.parseDmn(xml).model!;
    const run = (now: string, day: string) => evaluateAll(model, parseTests(`now: "${now}"\ncases:\n  - name: Day\n    inputs: {}\n    expect: { Day: "${day}" }\n`).doc).results[0].pass;
    // the same date on each computer, whatever its time zone (Node.js reads TZ at once)
    const zone = process.env.TZ;
    try {
      for (const tz of ['America/New_York', 'Asia/Tokyo', 'UTC']) {
        process.env.TZ = tz;
        expect(run('2026-12-09', '2026-12-09')).toBe(true);
        expect(run('2026-12-09T23:30:00-05:00', '2026-12-09')).toBe(true);
        expect(run('2026-12-10T00:30:00+01:00', '2026-12-10')).toBe(true);
      }
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});
