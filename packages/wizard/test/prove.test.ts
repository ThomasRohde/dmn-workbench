import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateUnaryTests } from '@dmn-workbench/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { daysFromCivil, leanProject, leanString, LEAN_TOOLCHAIN } from '../src/prove';

const seeded = fileURLToPath(new URL('./prove/seeded.dmn', import.meta.url));
const psd2 = fileURLToPath(new URL('../../../examples/psd2-sca-exemptions/psd2-sca-exemptions.dmn', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8');
const table = (p: ReturnType<typeof leanProject>, id: string) => p.tables.find((t) => t.id === id)!;

/** A text column whose allowed values leave out "(other)", with one rule for "A": a gap at each other text. */
const otherModel = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="other" name="Other text" namespace="urn:dmn-workbench:test:prove-other">
  <itemDefinition name="tCode"><typeRef>string</typeRef><allowedValues><text>not("(other)")</text></allowedValues></itemDefinition>
  <inputData id="i_code" name="Code"><variable name="Code" typeRef="tCode"/></inputData>
  <decision id="d_other" name="Other">
    <variable name="Other" typeRef="number"/>
    <informationRequirement><requiredInput href="#i_code"/></informationRequirement>
    <decisionTable id="d_other_t" hitPolicy="UNIQUE">
      <input id="d_other_in0" label="Code"><inputExpression typeRef="tCode"><text>Code</text></inputExpression></input>
      <output id="d_other_out" name="Other" typeRef="number"></output>
      <rule id="d_other_r1"><inputEntry><text>"A"</text></inputEntry><outputEntry><text>1</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>
`;

const folders: string[] = [];
function folder() {
  const name = mkdtempSync(join(tmpdir(), 'dmn prove '));
  folders.push(name);
  return name;
}
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function call(args: string[]) {
  const out: string[] = [], err: string[] = [];
  const code = await runCli(args, { out: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

/** Tests with null: FEEL answers "< null" with null, so not(< null) never matches, but != null always does. */
const nullModel = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="nulls" name="Null tests" namespace="urn:dmn-workbench:test:prove-nulls">
  <inputData id="i_amount" name="Amount"><variable name="Amount" typeRef="number"/></inputData>
${[
  { id: 'd_not_less', rules: ['not(< null)'] },
  { id: 'd_not_equal', rules: ['!= null'] },
  { id: 'd_or_less', rules: ['< 5, < null', '>= 5'] },
  { id: 'd_not_range', rules: ['not(>= 5, [1..null])', '>= 5'] },
].map(({ id, rules }) => `  <decision id="${id}" name="${id}">
    <variable name="${id}" typeRef="number"/>
    <informationRequirement><requiredInput href="#i_amount"/></informationRequirement>
    <decisionTable id="${id}_t" hitPolicy="UNIQUE">
      <input id="${id}_in0" label="Amount"><inputExpression typeRef="number"><text>Amount</text></inputExpression></input>
      <output id="${id}_out" name="${id}" typeRef="number"></output>
${rules.map((r, i) => `      <rule id="${id}_r${i + 1}"><inputEntry><text>${r.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text></inputEntry><outputEntry><text>${i + 1}</text></outputEntry></rule>`).join('\n')}
    </decisionTable>
  </decision>`).join('\n')}
</definitions>
`;

describe('the Lean text of dmn prove', () => {
  const plain = leanProject({ dmnXml: read(seeded), source: 'seeded.dmn' });

  it('asks for the proof that the hit policy needs, and leaves out the tables that need none', () => {
    const duties = Object.fromEntries(plain.tables.map((t) => [t.id, t.duty]));
    expect(duties).toEqual({
      d_gap: ['unique'], d_overlap: ['unique'], d_ok: ['unique'], d_any: ['complete', 'sameOutput'], d_whole: ['unique'],
      d_date: ['complete'], d_code: ['unique'], d_name: ['unique'], d_default: [], d_collect: [],
    });
    expect(table(plain, 'd_ok').text).toContain('theorem unique : Unique allowed rules := by');
    expect(table(plain, 'd_date').text).toContain('theorem complete : Complete allowed rules := by');
    expect(table(plain, 'd_default').text).not.toContain('theorem');
    expect(plain.files['lean-toolchain']).toBe(`${LEAN_TOOLCHAIN}\n`);
    expect(plain.files['Proofs.lean']).toContain('import Proofs.d_ok');
    expect(plain.files['Proofs.lean']).not.toContain('d_name');
  });

  it('turns each gap and overlap of the gap check into a theorem, and then does not try the proof', () => {
    const gap = table(plain, 'd_gap');
    expect(gap.workbench.status).toBe('problems');
    expect(gap.examples.map((e) => [e.kind, e.input])).toEqual([['gap', { Amount: 10 }]]);
    expect(gap.text).toContain('def gap_1_input : Input := ⟨(10 : Rat)⟩');
    expect(gap.text).toContain('theorem gap_1 : allowed gap_1_input = true ∧ hitCount rules gap_1_input = 0 := by');
    expect(gap.text).not.toContain('theorem unique');
    const overlap = table(plain, 'd_overlap');
    expect(overlap.examples[0]).toMatchObject({ kind: 'overlap', rules: ['R1', 'R2'] });
    expect(overlap.text).toContain('hitNames rules overlap_1_input = ["R1", "R2"]');
    // ANY: the rules that match together give different outputs
    const any = table(plain, 'd_any');
    expect(any.examples[0]).toMatchObject({ kind: 'overlap', rules: ['R2', 'R3'] });
    expect(any.text).toContain('2 ≤ hitCount (byOutput rules outputs) overlap_1_input');
    expect(any.text).toContain('def outputs : List (List String) := [["\\"a\\""], ["\\"b\\""]]');
  });

  it('uses whole numbers for a count, with its limits rounded, and days for a date', () => {
    const whole = table(plain, 'd_whole').text!;
    expect(whole).toContain('c1 : Int');
    // < 2.5 on whole numbers is < 3; a count is never below 0
    expect(whole).toContain('decide (x.c1 < (3 : Int))');
    expect(whole).toContain('def allowed (x : Input) : Bool :=\n  decide ((0 : Int) ≤ x.c1)');
    expect(table(plain, 'd_whole').workbench.status).toBe('complete');
    expect(table(plain, 'd_date').text).toContain(`decide (x.c1 < (${daysFromCivil(2026, 1, 1)} : Int))`);
    expect([daysFromCivil(1970, 1, 1), daysFromCivil(2000, 3, 1), daysFromCivil(1969, 12, 31)]).toEqual([0, 11017, -1]);
  });

  it('makes an allowed list of texts a Lean type, and keeps other texts as text', () => {
    const ok = table(plain, 'd_ok').text!;
    expect(ok).toContain('inductive V1 where\n  | S\n  | M\n  | L\n  deriving DecidableEq, Repr');
    expect(ok).toContain('(x.c1 == .M || x.c1 == .L)');
    expect(table(plain, 'd_code').text).toContain('fun x => !(x.c1 == "A")');
    const psd2Project = leanProject({ dmnXml: read(psd2) });
    expect(table(psd2Project, 'd_etv').text).toContain('| «Credit transfer»');
  });

  it('says why a table is not translated, and writes no file for it', () => {
    const name = table(plain, 'd_name');
    expect(name.reason).toBe('The cell "> Limit" of input column 1 ("Amount") uses other values or a calculation.');
    expect(name.file).toBeUndefined();
  });

  it('checks the translation of each cell against the FEEL engine', () => {
    const ok = table(plain, 'd_ok').text!;
    expect(ok).toContain('#guard (fun (v : Rat) => decide (v < (100 : Rat))) (100 : Rat) == false');
    expect(ok).toContain('#guard (fun (v : Rat) => decide (v < (100 : Rat))) (99 : Rat) == true');
    expect(ok).toContain('#guard (fun (v : V1) => (v == .M || v == .L)) .L == true');
  });

  it('with empty values: each column is an Option, and an empty value matches as the FEEL engine says', () => {
    const empty = leanProject({ dmnXml: read(seeded), empty: true });
    const code = table(empty, 'd_code');
    expect(code.text).toContain('c1 : Option String');
    // not("A") on null: the answer of the engine is in the Lean text
    const notA = evaluateUnaryTests('not("A")', null).matches === true;
    expect(code.text).toContain(`Feel.orNull ${notA} (fun v => !(v == "A")) x.c1`);
    expect(code.text).toContain('Feel.orNull false (fun v => v == "A") x.c1');
    expect(code.workbench.status).toBe(notA ? 'complete' : 'problems');
    const ok = table(empty, 'd_ok');
    expect(ok.workbench.status).toBe('problems');
    expect(ok.examples.map((e) => e.input)).toContainEqual({ Size: null });
    expect(ok.text).toContain('⟨none, none⟩');
  });

  it('writes a number with an exponent, such as 1e1, as a plain decimal', () => {
    const xml = read(seeded)
      .replace('&lt; 2.5<', '&lt; 25e-1<')
      .replace('&gt;= 3<', '&gt;= 0.3E+1<')
      .replace('&lt; 10<', '&lt; 1e1<')
      .replace('&gt; 10<', '&gt; 1000e-2<');
    const p = leanProject({ dmnXml: xml });
    const whole = table(p, 'd_whole');
    expect(whole.reason).toBeUndefined();
    expect(whole.text).toContain('decide (x.c1 < (3 : Int))');
    expect(whole.text).toContain('decide ((3 : Int) ≤ x.c1)');
    const gap = table(p, 'd_gap');
    expect(gap.text).toContain('decide (v < (10 : Rat))');
    expect(gap.text).toContain('decide ((10 : Rat) < v)');
    expect(gap.text).toContain('def gap_1_input : Input := ⟨(10 : Rat)⟩');
    // Only the comments keep the text of the cell.
    for (const t of [whole, gap]) expect(t.text!.replace(/--.*$/gm, '')).not.toMatch(/\d[eE][-+]?\d/);
  });

  it('takes an example for "any other value" that the allowed values of the column accept', () => {
    const p = leanProject({ dmnXml: otherModel });
    const t = table(p, 'd_other');
    expect(t.workbench.status).toBe('problems');
    expect(t.text).toContain('def gap_1_input : Input := ⟨"(other)*"⟩');
  });

  it('keeps the third answer of FEEL: a test with < null never matches, also inside not(…)', () => {
    const p = leanProject({ dmnXml: nullModel });
    expect(table(p, 'd_not_less').text).toContain('⟨"R1", fun _ => false, ["1"]⟩');
    expect(table(p, 'd_not_equal').text).toContain('⟨"R1", fun _ => true, ["1"]⟩');
    expect(table(p, 'd_or_less').text).toContain('⟨"R1", fun x => decide (x.c1 < (5 : Rat)), ["1"]⟩');
    expect(table(p, 'd_not_range').text).toContain('⟨"R1", fun _ => false, ["1"]⟩');
    // The translation check also compares a column whose cells name no value but null.
    expect(table(p, 'd_not_less').text).toContain('#guard (fun (_ : Unit) => false) () == false  -- not(< null) on "x"');
    expect(evaluateUnaryTests('not(< null)', 'x').matches).toBeNull();
  });

  it('writes Lean strings with escapes', () => {
    expect(leanString('a "b" \\ c\nd\u0001')).toBe('"a \\"b\\" \\\\ c\\nd\\x01"');
  });

  it('translates every table of the PSD2 example, and the gap check finds no problem in them', () => {
    const p = leanProject({ dmnXml: read(psd2) });
    expect(p.tables).toHaveLength(21);
    expect(p.tables.filter((t) => t.reason)).toEqual([]);
    expect(p.tables.filter((t) => t.duty.length)).toHaveLength(19);
    expect(p.tables.filter((t) => t.workbench.status !== 'complete')).toEqual([]);
  });
});

describe('the command dmn prove', () => {
  it('writes the Lean project with --out and --no-run, and needs no Lean for that', async () => {
    const out = join(folder(), 'proofs');
    const r = await call(['prove', seeded, '--out', out, '--no-run', '--json']);
    expect(r.code).toBe(0);
    const report = JSON.parse(r.out);
    expect(report).toMatchObject({ ok: true, model: 'seeded.dmn', empty: false, lean: null, toolchain: LEAN_TOOLCHAIN });
    expect(Object.fromEntries(report.tables.map((t: { id: string; status: string }) => [t.id, t.status]))).toMatchObject({ d_gap: 'not-run', d_name: 'not-translated', d_collect: 'no-duty' });
    for (const f of ['lean-toolchain', 'lakefile.toml', 'Dmn.lean', 'Proofs.lean', 'README.md', 'Proofs/d_ok.lean']) expect(existsSync(join(out, f))).toBe(true);
    // a second run replaces the files of the first run
    writeFileSync(join(out, 'Proofs', 'old.lean'), '-- old');
    expect((await call(['prove', seeded, '--out', out, '--no-run', '--decision', 'Gap'])).code).toBe(0);
    expect(existsSync(join(out, 'Proofs', 'old.lean'))).toBe(false);
    expect(existsSync(join(out, 'Proofs', 'd_ok.lean'))).toBe(false);
    expect(existsSync(join(out, 'Proofs', 'd_gap.lean'))).toBe(true);
  });

  it('refuses a wrong command line with exit code 2', async () => {
    const other = folder();
    writeFileSync(join(other, 'notes.txt'), 'mine');
    const cases: [string[], string][] = [
      [['prove', seeded, '--no-run'], '--no-run needs --out <folder>'],
      [['prove', seeded, '--bogus'], 'Unknown option "--bogus" for prove.'],
      [['prove', join(folder(), 'none.dmn')], 'does not exist'],
      [['prove', seeded, '--out', other, '--no-run'], 'has other files'],
      [['prove', seeded, '--decision', 'Nothing', '--out', join(folder(), 'x'), '--no-run'], 'No decision table for "Nothing"'],
      [['prove', seeded, '--timeout', '0'], '--timeout takes a whole number'],
    ];
    for (const [args, message] of cases) {
      const r = await call(args);
      expect([r.code, r.err]).toEqual([2, expect.stringContaining(message)]);
    }
    expect(read(join(other, 'notes.txt'))).toBe('mine');
  });

  it('has a help text, and "lean" points to it', async () => {
    const help = await call(['help', 'prove']);
    expect(help.code).toBe(0);
    expect(help.out).toContain('Usage: dmn prove <model.dmn> [options]');
    expect((await call(['prove', '--help'])).out).toBe(help.out);
    const lean = await call(['lean', seeded]);
    expect([lean.code, lean.err]).toEqual([2, expect.stringContaining('use "dmn prove <model.dmn>"')]);
  });

  it('says that Lean is not installed, with exit code 1', async () => {
    const r = await call(['prove', seeded, '--lake', join(folder(), 'no-lake'), '--json']);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out)).toMatchObject({ ok: false, lean: null, problem: expect.stringContaining('does not run as lake') });
  });

  // Only where Lean is installed: CI runs these proofs in the job "prove" (scripts/prove-examples.mjs).
  const lake = process.env.DMN_LAKE ?? 'lake';
  const hasLean = spawnSync(lake, ['--version'], { encoding: 'utf8' }).status === 0;
  it.skipIf(!hasLean)('proves, and confirms each seeded gap and overlap with Lean', async () => {
    const out = join(folder(), 'lean');
    mkdirSync(out);
    const r = await call(['prove', seeded, '--json', '--lake', lake, '--out', out]);
    const report = JSON.parse(r.out);
    expect(Object.fromEntries(report.tables.map((t: { id: string; status: string }) => [t.id, t.status]))).toEqual({
      d_gap: 'gap', d_overlap: 'overlap', d_ok: 'proved', d_any: 'overlap', d_whole: 'proved', d_date: 'proved',
      d_code: 'proved', d_name: 'not-translated', d_default: 'no-duty', d_collect: 'no-duty',
    });
    expect(report.tables.filter((t: { agrees?: boolean }) => t.agrees === false)).toEqual([]);
    expect(r.code).toBe(1);
  }, 300_000);

  it.skipIf(!hasLean)('proves no false fact when a test compares with null', async () => {
    const dir = folder();
    const model = join(dir, 'nulls.dmn');
    writeFileSync(model, nullModel);
    const r = await call(['prove', model, '--json', '--lake', lake, '--out', join(dir, 'lean')]);
    const report = JSON.parse(r.out);
    expect(Object.fromEntries(report.tables.map((t: { id: string; status: string }) => [t.id, t.status]))).toEqual({
      d_not_less: 'not-proved', d_not_equal: 'proved', d_or_less: 'proved', d_not_range: 'gap',
    });
    expect(report.tables.filter((t: { agrees?: boolean }) => t.agrees === false)).toEqual([]);
  }, 300_000);

  it.skipIf(!hasLean)('confirms a gap at a text that the allowed values accept', async () => {
    const dir = folder();
    const model = join(dir, 'other.dmn');
    writeFileSync(model, otherModel);
    const r = await call(['prove', model, '--json', '--lake', lake, '--out', join(dir, 'lean')]);
    expect(JSON.parse(r.out).tables).toMatchObject([{ id: 'd_other', status: 'gap', agrees: true }]);
  }, 300_000);
});
