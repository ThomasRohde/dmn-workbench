/**
 * Stress tests: a large realistic model (fleet insurance) checked against the same rules written
 * a second time in plain JavaScript, and synthetic extremes (very large tables, deep nesting, long lists).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeTable, createEngine, createModel, evaluateFeel, parseDmn, serializeDmn, validateModel } from '../src';
import type { Decision, DecisionTable, DmnModel } from '../src';

const xml = readFileSync(new URL('./fixtures/fleet-insurance.dmn', import.meta.url), 'utf8');
const model = () => parseDmn(xml).model!;

type Claim = { date: string; amount: number; 'at fault': boolean };
type Driver = { name: string; 'birth date': string; 'licence date': string; points: number; claims: Claim[] };
type Vehicle = { id: string; kind: string; value: number; year: number; mileage: number; garaged: boolean };
interface Case {
  Fleet: { vehicles: Vehicle[]; drivers: Driver[] };
  Policy: { 'start date': string; months: number; cover: string; excess: number; region: string };
  Company: { name: string; founded: string; sector: string };
}

const base: Case = {
  Policy: { 'start date': '2026-03-01', months: 18, cover: 'comprehensive', excess: 500, region: 'city' },
  Company: { name: 'Nordic Haulage & Sons', founded: '1998-06-15', sector: 'logistics' },
  Fleet: {
    vehicles: [
      { id: 't1', kind: 'truck', value: 95000, year: 2015, mileage: 180000, garaged: true },
      { id: 't2', kind: 'truck', value: 160000, year: 2022, mileage: 60000, garaged: true },
      { id: 'v1', kind: 'van', value: 28000, year: 2019, mileage: 95000, garaged: false },
      { id: 'c1', kind: 'car', value: 18000, year: 2021, mileage: 30000, garaged: true },
      { id: 'c2', kind: 'car', value: 52000, year: 2024, mileage: 5000, garaged: true },
      { id: 'm1', kind: 'motorcycle', value: 9000, year: 2012, mileage: 12000, garaged: false },
    ],
    drivers: [
      { name: 'Anna', 'birth date': '1980-05-20', 'licence date': '1999-01-10', points: 0, claims: [] },
      {
        name: 'Ben',
        'birth date': '2003-11-02',
        'licence date': '2022-06-01',
        points: 3,
        claims: [
          { date: '2025-08-10', amount: 4000, 'at fault': true },
          { date: '2020-01-01', amount: 9000, 'at fault': true },
        ],
      },
      {
        name: 'Carl',
        'birth date': '1954-02-01',
        'licence date': '1975-03-03',
        points: 1,
        claims: [
          { date: '2024-12-24', amount: 30000, 'at fault': true },
          { date: '2025-01-15', amount: 1200, 'at fault': false },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- the same rules in plain JavaScript

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
function years(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return ty - fy - (tm < fm || (tm === fm && td < fd) ? 1 : 0);
}
function minusYears(date: string, n: number): string {
  const [y, m, d] = date.split('-');
  return `${Number(y) - n}-${m}-${d}`;
}
function baseRate(kind: string, value: number): number {
  if (kind === 'car') return value < 15000 ? 0.031 : value < 40000 ? 0.027 : 0.035;
  if (kind === 'van') return value < 25000 ? 0.036 : 0.033;
  if (kind === 'truck') return value < 60000 ? 0.042 : value <= 120000 ? 0.039 : 0.047;
  return kind === 'motorcycle' ? 0.058 : 0.05;
}
function reference(c: Case) {
  const start = c.Policy['start date'];
  const profiles = c.Fleet.drivers.map((d) => {
    const age = years(d['birth date'], start);
    const licensed = years(d['licence date'], start);
    const recent = d.claims.filter((x) => x.date >= minusYears(start, 3));
    const fault = recent.reduce((s, x) => s + (x['at fault'] ? x.amount : 0), 0);
    const score =
      (age < 21 ? 40 : age < 25 ? 25 : age >= 70 ? 20 : 5) +
      (licensed < 2 ? 20 : licensed < 5 ? 10 : 0) +
      Math.min(30, recent.length * 12) +
      (fault > 10000 ? 25 : fault > 2500 ? 10 : 0) +
      d.points * 3;
    return { name: d.name, age, score, band: score >= 70 ? 'high' : score >= 35 ? 'medium' : 'low', 'recent claims': recent.length };
  });
  const startYear = Number(start.slice(0, 4));
  const premiums = c.Fleet.vehicles.map((v) => {
    const rate = baseRate(v.kind, v.value);
    const age = startYear - v.year > 10 ? 1.25 : startYear - v.year > 5 ? 1.1 : 1;
    const mileage = 1 + Math.min(0.5, Math.floor(v.mileage / 10000) * 0.02);
    const garage = v.garaged ? 0.95 : 1;
    // FEEL decimal() rounds an exact tie to the even digit. The product is calculated in whole numbers
    // (value x rate/1000 x age/100 x mileage/100 x garage/100), so that the tie is exact here too.
    const scaled = BigInt(v.value) * BigInt(Math.round(rate * 1000)) * BigInt(Math.round(age * 100)) * BigInt(Math.round(mileage * 100)) * BigInt(Math.round(garage * 100));
    const unit = 10n ** 7n; // from 9 decimals to 2
    let cents = scaled / unit;
    const rest = scaled % unit;
    if (rest * 2n > unit || (rest * 2n === unit && cents % 2n === 1n)) cents += 1n;
    return { id: v.id, kind: v.kind, 'base rate': rate, 'age factor': age, 'mileage factor': mileage, 'garage factor': garage, premium: Number(cents) / 100 };
  });
  const region =
    c.Policy.region === 'north' ? (c.Company.sector === 'logistics' ? 1.15 : 1.05) : c.Policy.region === 'south' ? 0.95 : c.Policy.region === 'city' ? (['logistics', 'construction'].includes(c.Company.sector) ? 1.3 : 1.2) : 1;
  const n = c.Fleet.vehicles.length;
  const recentClaims = profiles.reduce((s, p) => s + p['recent claims'], 0);
  const discounts = [n >= 10 ? 0.05 : 0, n >= 5 && n < 10 ? 0.02 : 0, c.Fleet.vehicles.every((v) => v.garaged) ? 0.03 : 0, c.Policy.months >= 24 ? 0.04 : 0, recentClaims === 0 ? 0.06 : 0].filter((d) => d > 0);
  const discount = discounts.length ? discounts.reduce((a, b) => a + b, 0) : null;
  const worst = Math.max(...profiles.map((p) => p.score));
  const reasons = [
    ...profiles.filter((p) => p.band === 'high').map((p) => `Driver ${p.name} has a high risk score (${p.score})`),
    ...c.Fleet.vehicles.filter((v) => v.value > 150000).map((v) => `Vehicle ${v.id.toUpperCase()} is worth more than 150000`),
    ...(n > 25 ? ['The fleet has more than 25 vehicles'] : []),
    ...(c.Fleet.drivers.some((d) => d.claims.some((x) => x['at fault'] && x.amount > 20000)) ? ['A driver has an at-fault claim above 20000'] : []),
    ...(/^[A-Z][A-Za-z0-9 &.-]{2,}$/.test(c.Company.name) ? [] : [`The company name looks wrong: ${c.Company.name}`]),
  ];
  const yearsCount = Math.ceil(c.Policy.months / 12);
  const afterDiscount = premiums.reduce((s, p) => s + p.premium, 0) * region * (1 + worst / 200) * (1 - Math.min(0.15, discount ?? 0));
  const inflated = afterDiscount * Math.pow(1.03, Math.max(0, yearsCount - 1));
  const credit = c.Policy.excess >= 1000 ? 0.07 : c.Policy.excess >= 500 ? 0.03 : 0;
  const gross = round2(inflated * (1 - credit) * (c.Policy.cover === 'comprehensive' ? 1 : 0.6));
  const decision = reasons.length >= 3 || worst >= 90 ? 'Decline' : reasons.length >= 1 || worst >= 70 || gross > 250000 ? 'Refer' : 'Accept';
  return { profiles, premiums, region, discount, worst, reasons, gross, decision };
}

function close(actual: unknown, expected: unknown, path = ''): void {
  if (typeof expected === 'number') expect(actual as number, path).toBeCloseTo(expected, 6);
  else if (Array.isArray(expected)) {
    expect((actual as unknown[]).length, path).toBe(expected.length);
    expected.forEach((e, i) => close((actual as unknown[])[i], e, `${path}[${i}]`));
  } else if (expected && typeof expected === 'object') for (const k of Object.keys(expected)) close((actual as Record<string, unknown>)[k], (expected as Record<string, unknown>)[k], `${path}.${k}`);
  else expect(actual, path).toEqual(expected);
}

function check(c: Case) {
  const r = createEngine(model()).evaluate(c as unknown as Record<string, unknown>);
  expect(r.issues.filter((i) => i.code !== 'NO_RULE_MATCHED')).toEqual([]);
  const ref = reference(c);
  close(r.values['Driver profiles'], ref.profiles, 'profiles');
  close(r.values['Vehicle premiums'], ref.premiums, 'premiums');
  close(r.values['Region factor'], ref.region, 'region');
  close(r.values['Discount rate'], ref.discount, 'discount');
  close(r.values['Worst driver score'], ref.worst, 'worst');
  close(r.values['Referral reasons'], ref.reasons, 'reasons');
  close(r.values['Gross premium'], ref.gross, 'gross');
  close(r.values['Quote decision'], ref.decision, 'decision');
  return { r, ref };
}

/** A small random number generator with a seed, so that each run uses the same cases. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('the fleet insurance model', () => {
  it('reads, checks and writes without problems', () => {
    const parsed = parseDmn(xml);
    expect(parsed.issues).toEqual([]);
    expect(validateModel(parsed.model!)).toEqual([]);
    const again = parseDmn(serializeDmn(parsed.model!));
    expect(again.issues).toEqual([]);
    expect(again.model).toEqual(parsed.model);
    expect(parsed.model!.drgElements.filter((e) => e.kind === 'decision')).toHaveLength(17);
  });

  it('gives the same results as the rules written in JavaScript', () => {
    const { r, ref } = check(base);
    expect(ref.decision).toBe('Decline');
    expect(r.values['Quote summary']).toMatchObject({
      title: 'Nordic Haulage & Sons fleet quote',
      'first due': '2026-03-01',
      'last due': '2027-08-01',
      'start day': 'Sunday',
      decision: 'Decline',
      'company age': 27,
    });
    const schedule = r.values['Payment schedule'] as { month: number; due: string; amount: number }[];
    expect(schedule).toHaveLength(18);
    expect(schedule.reduce((s, p) => s + p.amount, 0)).toBeCloseTo(ref.gross, 6);
    expect(schedule[11].due).toBe('2027-02-01');
    expect(r.values['Fleet statistics']).toMatchObject({ count: 6, total: 362000, median: 40000, 'oldest year': 2012, kinds: ['car', 'motorcycle', 'truck', 'van'] });
    expect((r.values['Fleet statistics'] as any)['by kind'][2]).toEqual({ kind: 'truck', count: 2, value: 255000 });
    expect((r.values['High value vehicles'] as Vehicle[]).map((v) => v.id)).toEqual(['t1', 't2', 'c2']);
    expect(r.values['Vehicle labels']).toEqual(['truck t1', 'truck t2', 'van v1', 'car c1', 'car c2', 'motorcycle m1']);
    expect(r.values['Has young driver']).toBe(true);
    expect(r.values['Cover note']).toBe('Young drivers need an extra excess');
    expect(r.values['Excess options']).toEqual([{ excess: 0, credit: 0 }, { excess: 500, credit: 0.03 }, { excess: 1000, credit: 0.07 }]);
    close(r.values['Three year projection'], [ref.gross, ref.gross * 1.03, ref.gross * 1.03 * 1.03], 'projection');
    const trace = r.decisions.d_quote.table!;
    expect(trace.hitPolicy).toBe('PRIORITY');
    expect(trace.matchedRules).toContain(0);
    expect(trace.selectedRules).toHaveLength(1);
    expect(trace.selectedRules[0]).toBeGreaterThanOrEqual(4);
    // BKM calls: 3 drivers (each with 2 age calls), 6 vehicles, compound, summary, young driver check, projection
    expect(r.invocations.filter((i) => i.elementName === 'Vehicle base rate')).toHaveLength(6);
    expect(r.invocations.filter((i) => i.elementName === 'Driver risk')).toHaveLength(3);
  });

  it('agrees with the JavaScript rules for 300 random fleets', () => {
    const next = random(42);
    const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)];
    const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
    const date = (y1: number, y2: number) => `${int(y1, y2)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`;
    const outcomes: Record<string, number> = {};
    for (let n = 0; n < 300; n++) {
      const c: Case = {
        Policy: { 'start date': date(2026, 2027), months: int(1, 60), cover: pick(['third party', 'comprehensive']), excess: pick([0, 250, 500, 1000, 2500]), region: pick(['north', 'south', 'city', 'island']) },
        Company: { name: pick(['Acme Transport', 'nordic haulage', 'B2 Vans & Co.', 'X']), founded: date(1950, 2025), sector: pick(['logistics', 'construction', 'retail']) },
        Fleet: {
          vehicles: Array.from({ length: int(2, 30) }, (_v, i) => ({ id: `v${i + 1}`, kind: pick(['car', 'van', 'truck', 'motorcycle']), value: int(2, 200) * 1000, year: int(2005, 2026), mileage: int(0, 400000), garaged: next() < 0.7 })),
          drivers: Array.from({ length: int(1, 8) }, (_d, i) => ({
            name: `Driver ${i + 1}`,
            'birth date': date(1950, 2008),
            'licence date': date(1970, 2025),
            points: int(0, 12),
            claims: Array.from({ length: int(0, 4) }, () => ({ date: date(2019, 2025), amount: int(1, 400) * 100, 'at fault': next() < 0.5 })),
          })),
        },
      };
      const { ref } = check(c);
      outcomes[ref.decision] = (outcomes[ref.decision] ?? 0) + 1;
    }
    // the random cases reach more than one result
    expect(Object.keys(outcomes)).toEqual(expect.arrayContaining(['Decline', 'Refer']));
    // and a small, safe fleet is accepted
    const safe: Case = JSON.parse(JSON.stringify(base));
    safe.Fleet.vehicles = base.Fleet.vehicles.filter((v) => v.kind === 'car');
    safe.Fleet.drivers = [base.Fleet.drivers[0]];
    expect(check(safe).ref.decision).toBe('Accept');
  });

  it('is fast: a fleet of 500 vehicles and 200 drivers', () => {
    const c: Case = JSON.parse(JSON.stringify(base));
    c.Fleet.vehicles = Array.from({ length: 500 }, (_v, i) => ({ ...base.Fleet.vehicles[i % 6], id: `v${i}` }));
    c.Fleet.drivers = Array.from({ length: 200 }, (_d, i) => ({ ...base.Fleet.drivers[i % 3], name: `D${i}` }));
    const engine = createEngine(model());
    const t = performance.now();
    const r = engine.evaluate(c as unknown as Record<string, unknown>);
    const ms = performance.now() - t;
    expect(r.issues).toEqual([]);
    expect((r.values['Vehicle premiums'] as unknown[]).length).toBe(500);
    console.log(`fleet of 500 vehicles and 200 drivers: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(5000);
  });

  it('reports bad input data at the right field', () => {
    const c: any = JSON.parse(JSON.stringify(base));
    c.Fleet.vehicles[2].kind = 'boat';
    c.Fleet.drivers[1].claims[0].date = '10-08-2025';
    c.Policy.months = 99;
    const r = createEngine(model()).evaluate(c);
    expect(r.issues.filter((i) => i.path).map((i) => `${i.code} ${i.path}`)).toEqual([
      'INPUT_NOT_ALLOWED Fleet.vehicles[3].kind',
      'INPUT_TYPE Fleet.drivers[2].claims[1].date',
      'INPUT_NOT_ALLOWED Policy.months',
    ]);
  });
});

describe('extremes', () => {
  function bigTable(rules: number, columns: number): DmnModel {
    const m = createModel('Big');
    const names = Array.from({ length: columns }, (_c, i) => `Input ${i + 1}`);
    const table: DecisionTable = {
      kind: 'decisionTable',
      hitPolicy: 'COLLECT',
      aggregation: 'COUNT',
      inputs: names.map((text) => ({ expression: { kind: 'literal', text } })),
      outputs: [{ name: 'out' }],
      annotations: [],
      rules: Array.from({ length: rules }, (_r, r) => ({
        inputEntries: names.map((_n, c) => ({ text: c === 0 ? `[${r}..${r + 10})` : c % 2 ? `> ${(r * (c + 3)) % 97}, < ${-((r + c) % 13)}` : `not("${'abcdefgh'[(r + c) % 8]}")` })),
        outputEntries: [{ text: `"rule " + string(${r}) + " of ${rules}"` }],
        annotationEntries: [],
      })),
    };
    m.drgElements = [
      ...names.map((name, i) => ({ kind: 'inputData' as const, id: `in_${i}`, name, variable: { name, typeRef: i === 0 || i % 2 ? 'number' : 'string' } })),
      { kind: 'decision', id: 'd', name: 'Hits', variable: { name: 'Hits' }, informationRequirements: names.map((_n, i) => ({ requiredInput: `in_${i}` })), knowledgeRequirements: [], authorityRequirements: [], expression: table } as Decision,
    ];
    return m;
  }

  it('a decision table with 5000 rules and 8 inputs', () => {
    const m = bigTable(5000, 8);
    const inputs: Record<string, unknown> = { 'Input 1': 2500.5 };
    for (let i = 1; i < 8; i++) inputs[`Input ${i + 1}`] = i % 2 ? 50 : 'z';
    let t = performance.now();
    const xmlText = serializeDmn(m);
    const back = parseDmn(xmlText);
    const io = performance.now() - t;
    expect(back.issues).toEqual([]);
    expect(back.model!.drgElements).toEqual(m.drgElements);
    t = performance.now();
    const engine = createEngine(back.model!);
    const first = engine.evaluate(inputs);
    const cold = performance.now() - t;
    t = performance.now();
    for (let i = 0; i < 20; i++) engine.evaluate({ ...inputs, 'Input 1': i * 250 });
    const warm = (performance.now() - t) / 20;
    expect(first.issues).toEqual([]);
    expect(first.decisions.d.table!.cellMatches).toHaveLength(5000);
    expect(typeof first.values.Hits).toBe('number');
    t = performance.now();
    expect(validateModel(back.model!)).toEqual([]);
    const check = performance.now() - t;
    console.log(`5000 rules x 8 inputs: file ${(xmlText.length / 1e6).toFixed(1)} MB, write+read ${io.toFixed(0)} ms, first run ${cold.toFixed(0)} ms, next runs ${warm.toFixed(0)} ms, model check ${check.toFixed(0)} ms`);
    expect(cold).toBeLessThan(10000);
    expect(warm).toBeLessThan(3000);
  }, 120_000);

  it('the gap and overlap check on a table with 400 rules', () => {
    const m = bigTable(400, 3);
    const t = performance.now();
    const a = analyzeTable(m, 'd');
    console.log(`gap and overlap check, 400 rules x 3 inputs: ${(performance.now() - t).toFixed(0)} ms, status ${a.status}${a.reason ? ' (' + a.reason + ')' : ''}`);
    expect(['complete', 'problems', 'unknown']).toContain(a.status);
  }, 120_000);

  it('deep and long expressions', () => {
    const depth = 3000;
    const nested = '('.repeat(depth) + '1' + ')'.repeat(depth);
    // too deep: a clear problem, never a crash
    const tooDeep = evaluateFeel(nested);
    expect(tooDeep.value).toBe(null);
    expect(tooDeep.issues[0]).toMatchObject({ severity: 'error', code: 'FEEL_SYNTAX', message: 'The expression is nested too deeply (more than 250 levels).' });
    expect(evaluateFeel('('.repeat(200) + '1' + ')'.repeat(200)).json).toBe(1);
    expect(evaluateFeel('-'.repeat(5000) + '1').issues[0].code).toBe('FEEL_SYNTAX');
    expect(evaluateFeel('{f: function(n) f(n + 1), r: f(1)}.r').issues[0].code).toBe('TOO_DEEP');
    // long chains are fine
    const sum = Array.from({ length: 20000 }, (_x, i) => String(i + 1)).join(' + ');
    expect(evaluateFeel(sum).json).toBe(200010000);
    const logic = Array.from({ length: 20000 }, (_x, i) => `x != ${i + 1}`).join(' and ');
    expect(evaluateFeel(logic, { x: 0 }).json).toBe(true);
    const ifs = Array.from({ length: 200 }, (_x, i) => `if x = ${i} then "v${i}" else `).join('') + '"none"';
    expect(evaluateFeel(ifs, { x: 199 }).json).toBe('v199');
    // a context entry with the name of a built-in function does not break a call of that function
    expect(evaluateFeel('{count: 3, date: "x", total: count([1, 2]) + count, day: date("2026-01-02").day}').json).toEqual({ count: 3, date: 'x', total: 5, day: 2 });
    const ctx = Array.from({ length: 2000 }, (_x, i) => `k${i}: ${i === 0 ? 1 : `k${i - 1} + 1`}`).join(', ');
    expect(evaluateFeel(`{${ctx}}.k1999`).json).toBe(2000);
  });

  it('long lists and text', () => {
    let t = performance.now();
    expect(evaluateFeel('sum(for i in 1..200000 return i * 0.01)').json).toBe(200001000);
    expect(evaluateFeel('count(sort(for i in 1..50000 return modulo(i * 7919, 10007), function(a, b) a < b))').json).toBe(50000);
    expect(evaluateFeel('count(distinct values(for i in 1..3000 return modulo(i, 100)))').json).toBe(100);
    expect(evaluateFeel('string length(string join(for i in 1..50000 return "ab", ""))').json).toBe(100000);
    expect(evaluateFeel('count(for a in 1..300, b in 1..300 return a * b)').json).toBe(90000);
    expect(evaluateFeel('every x in (for i in 1..100000 return i) satisfies x > 0').json).toBe(true);
    console.log(`long lists and text: ${(performance.now() - t).toFixed(0)} ms`);
    t = performance.now();
    const big = Array.from({ length: 20000 }, (_x, i) => ({ id: i, group: `g${i % 50}`, amount: (i * 37) % 1000, tags: ['a', 'b', `t${i % 7}`] }));
    const r = evaluateFeel('{groups: distinct values(rows.group), totals: for g in groups return {group: g, total: sum(rows[group = g].amount), top: max(rows[group = g].amount)}, tagged: count(rows[list contains(tags, "t3")])}', { rows: big });
    expect(r.issues).toEqual([]);
    const out = r.json as { totals: { group: string; total: number }[]; tagged: number };
    expect(out.totals).toHaveLength(50);
    expect(out.totals[7].total).toBe(big.filter((x) => x.group === 'g7').reduce((s, x) => s + x.amount, 0));
    expect(out.tagged).toBe(big.filter((x) => x.tags.includes('t3')).length);
    console.log(`group and total 20000 rows in 50 groups: ${(performance.now() - t).toFixed(0)} ms`);
  }, 120_000);

  it('numbers at the limits', () => {
    expect(evaluateFeel('{f: function(n) if n <= 1 then 1 else n * f(n - 1), r: f(30)}.r').value?.toString()).toBe('265252859812191058636308480000000');
    expect(evaluateFeel('product(for i in 1..25 return i)').value?.toString()).toBe('15511210043330985984000000');
    expect(evaluateFeel('sum(for i in 1..1000 return 0.001)').json).toBe(1);
    expect(evaluateFeel('1 / 3 + 1 / 3 + 1 / 3').value?.toString()).toBe('0.9999999999999999999999999999999999');
    expect(evaluateFeel('(10 ** 30 + 1) - 10 ** 30').json).toBe(1);
    expect(evaluateFeel('0.1 * 3 = 0.3 and 1.1 + 2.2 = 3.3 and 4.35 * 100 = 435').json).toBe(true);
  });

  it('a chain of 300 decisions', () => {
    const m = createModel('Chain');
    m.drgElements.push({ kind: 'inputData', id: 'in', name: 'Start', variable: { name: 'Start', typeRef: 'number' } });
    for (let i = 1; i <= 300; i++)
      m.drgElements.push({
        kind: 'decision',
        id: `d${i}`,
        name: `Step ${i}`,
        variable: { name: `Step ${i}` },
        informationRequirements: [i === 1 ? { requiredInput: 'in' } : { requiredDecision: `d${i - 1}` }],
        knowledgeRequirements: [],
        authorityRequirements: [],
        expression: { kind: 'literal', text: `${i === 1 ? 'Start' : `Step ${i - 1}`} + 1` },
      });
    expect(validateModel(m)).toEqual([]);
    const r = createEngine(m).evaluate({ Start: 0 }, 'Step 300');
    expect(r.issues).toEqual([]);
    expect(r.values['Step 300']).toBe(300);
  });
});
