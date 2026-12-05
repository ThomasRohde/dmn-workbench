/**
 * A large model with lists of groups (vehicles, drivers with claims) and results that are lists and
 * groups of values: what the wizard makes of it with no sidecar, and with the keys that steer it.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { FormWizard, createFormWizard } from '../src/form';
import { decimalsFor, fillTemplate, formatDate, formatNumber, formatTypedNumber, rangeHint, singular, templateFields, withArticle } from '../src/format';
import { formRecord } from '../src/record';
import { loadSidecar, validateWizard } from '../src/sidecar';
import { captureState, restoreState } from '../src/state';
import type { FormSidecar } from '../src/types';
import { api, example } from './helpers';

const FLEET_DMN = example('fleet-insurance.dmn');
const FLEET_YAML = example('fleet-insurance.wizard.yaml');
const CASES = parse(example('fleet-insurance.tests.yaml')).cases as { name: string; inputs: Record<string, unknown>; expect: Record<string, unknown> }[];
const sidecar = () => loadSidecar(FLEET_YAML).sidecar as FormSidecar;
const date = new Date('2026-12-01T10:00:00Z');
const nbsp = (text: string) => text.replace(/ /g, ' ');

/** A wizard with the values of a test case, on the result page. */
function filled(index: number, side: FormSidecar | null = null) {
  const w = createFormWizard(api, FLEET_DMN, side);
  w.setExample({ name: CASES[index].name, values: CASES[index].inputs });
  expect(w.useExample()).toBe(true);
  for (let i = 0; i < w.plan.steps.length; i++) expect(w.next()).toEqual({ ok: true });
  return w;
}

describe('words and numbers for people', () => {
  it('numbers: digit groups from five digits, 2 decimals for amounts, no long tails', () => {
    expect(nbsp(formatNumber(31277.44))).toBe('31 277.44');
    expect(nbsp(formatNumber(11541.4))).toBe('11 541.40');
    expect(formatNumber(2015)).toBe('2015');
    expect(formatNumber(1.3)).toBe('1.3');
    expect(formatNumber(0.027)).toBe('0.027');
    expect(nbsp(formatNumber(33181.236096))).toBe('33 181.2361');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(nbsp(formatNumber(-1200.5))).toBe('−1200.50');
    expect(nbsp(formatNumber(27, { unit: 'years' }))).toBe('27 years');
    expect(formatNumber(5, { decimals: 2 })).toBe('5.00');
    expect(formatNumber(31277.44, { group: false })).toBe('31277.44');
    expect(nbsp(formatTypedNumber('180000'))).toBe('180 000');
    expect(formatTypedNumber('a lot')).toBe('a lot');
  });

  it('a column of amounts gets the same decimals; factors stay as they are', () => {
    expect(decimalsFor([1737.64, 1737.3, 4000])).toEqual({ decimals: 2 });
    expect(decimalsFor([1.25, 1, 1.1])).toEqual({});
    expect(decimalsFor([1, 2, 3])).toEqual({});
    expect(decimalsFor([0.123456789, 0.5])).toEqual({ maxDecimals: 6 });
    expect(formatNumber(0.5, { maxDecimals: 6 })).toBe('0.5');
    expect(formatNumber(0.123456789, { maxDecimals: 6 })).toBe('0.123457');
  });

  it('dates read as day, month, year', () => {
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026');
    expect(formatDate('2026-03-01T09:30:00')).toBe('1 Mar 2026, 09:30');
    expect(formatDate('2026-13-01')).toBe('2026-13-01');
    expect(formatDate('city')).toBe('city');
  });

  it('the word for one item comes from the list name or the type name, when that is safe', () => {
    expect(singular('vehicles')).toBe('vehicle');
    expect(singular('claims')).toBe('claim');
    expect(singular('policies')).toBe('policy');
    expect(singular('addresses')).toBe('address');
    expect(singular('orderLines')).toBe('order line');
    expect(singular('fleet', 'tVehicle')).toBe('vehicle');
    expect(singular('status')).toBeNull();
    expect(singular('data', 'string')).toBeNull();
    expect(withArticle('vehicle')).toBe('a vehicle');
    expect(withArticle('item')).toBe('an item');
  });

  it('an item label template leaves out what has no value', () => {
    const values: Record<string, string> = { id: 't1', kind: 'truck', note: '' };
    const of = (k: string) => values[k] ?? '';
    expect(fillTemplate('{id} · {kind}', of)).toBe('t1 · truck');
    expect(fillTemplate('{id} · {note}', of)).toBe('t1');
    expect(fillTemplate('{note} · {kind}', of)).toBe('truck');
    expect(fillTemplate('{note} ({missing})', of)).toBe('');
    expect(templateFields('{id} · {kind}')).toEqual(['id', 'kind']);
  });

  it('simple allowed values of a number become a hint', () => {
    expect(rangeHint('[0..12]')).toBe('From 0 to 12');
    expect(rangeHint('>= 0')).toBe('0 or more');
    expect(rangeHint('< 100')).toBe('Less than 100');
    expect(rangeHint('(0..1]')).toBe('More than 0 to 1');
    expect(rangeHint('"a", "b"')).toBeNull();
  });
});

describe('a large model with no sidecar', () => {
  it('the first screen says what the wizard answers and what each step needs', () => {
    const w = createFormWizard(api, FLEET_DMN);
    expect(w.started).toBe(false);
    expect(w.intro()).toEqual({
      title: 'Fleet insurance quote',
      lead: 'Answer 3 steps and get a proposed answer for "Quote summary", with the reasons behind it.',
      answer: 'Quote summary',
      steps: [
        { title: 'Fleet', needs: 'Vehicles and drivers' },
        { title: 'Policy', needs: 'Start date, months, cover, excess and region' },
        { title: 'Company', needs: 'Name, founded and sector' },
      ],
    });
    w.start();
    expect(w.started).toBe(true);
  });

  it('lists know the word for one item, and numbers know their range', () => {
    const w = createFormWizard(api, FLEET_DMN);
    const [vehicles, drivers] = w.plan.steps[0].root.children;
    expect([vehicles.itemName, drivers.itemName, drivers.children[4].itemName]).toEqual(['vehicle', 'driver', 'claim']);
    expect(drivers.children[3]).toMatchObject({ name: 'points', kind: 'number', hint: 'From 0 to 12' });
    expect(vehicles.children[1]).toMatchObject({ name: 'kind', kind: 'choice', widget: 'radio' });
  });

  it('items can be added, copied, moved and removed, and read as one line', () => {
    const w = createFormWizard(api, FLEET_DMN);
    const vehicles = w.plan.steps[0].root.children[0];
    w.addItem('Fleet', ['vehicles']);
    expect(w.itemLine(vehicles, w.getValue('Fleet', ['vehicles', 0]), 0)).toEqual({ title: 'Vehicle 1', summary: '', empty: true });
    for (const [k, v] of Object.entries({ id: 't1', kind: 'truck', value: '95000', year: '2015', garaged: true })) w.setValue('Fleet', ['vehicles', 0, k], v);
    expect(w.itemLine(vehicles, w.getValue('Fleet', ['vehicles', 0]), 0)).toMatchObject({ title: 't1 · truck', empty: false });
    expect(nbsp(w.itemLine(vehicles, w.getValue('Fleet', ['vehicles', 0]), 0).summary)).toBe('value 95 000 · year 2015 · garaged');
    w.duplicateItem('Fleet', ['vehicles'], 0);
    w.setValue('Fleet', ['vehicles', 1, 'id'], 't2');
    w.setValue('Fleet', ['vehicles', 1, 'garaged'], false);
    expect(w.itemLine(vehicles, w.getValue('Fleet', ['vehicles', 1]), 1).summary).toMatch(/not garaged$/);
    expect(w.moveItem('Fleet', ['vehicles'], 1, 0)).toBe(true);
    expect((w.values.Fleet as any).vehicles.map((v: any) => v.id)).toEqual(['t2', 't1']);
    expect(w.moveItem('Fleet', ['vehicles'], 0, 5)).toBe(false);
    w.removeItem('Fleet', ['vehicles'], 0);
    expect((w.values.Fleet as any).vehicles).toHaveLength(1);
    // a list inside an item
    w.addItem('Fleet', ['drivers']);
    w.setValue('Fleet', ['drivers', 0, 'name'], 'Ben');
    w.addItem('Fleet', ['drivers', 0, 'claims']);
    w.setValue('Fleet', ['drivers', 0, 'claims', 0, 'amount'], '4000');
    const drivers = w.plan.steps[0].root.children[1];
    expect(w.itemLine(drivers, w.getValue('Fleet', ['drivers', 0]), 0)).toEqual({ title: 'Ben', summary: '1 claim', empty: false });
    expect(w.stepSummary(0)).toBe('1 vehicle · 1 driver');
    expect(w.stepSummary(1)).toBe('');
  });

  it('the engine says where a problem is, and the message names the field by its label', () => {
    const w = createFormWizard(api, FLEET_DMN);
    w.setValue('Fleet', ['vehicles'], [{ id: 't1', kind: 'truck' }, { id: 't2', kind: 'truck' }, { id: 'x', kind: 'boat' }]);
    w.setValue('Fleet', ['drivers'], [{ name: 'Ben', points: '99', claims: [{ amount: 'much' }] }]);
    const p = w.problemsOf(0);
    expect([...p.byLabel.keys()].sort()).toEqual(['Fleet.drivers[1].claims[1].amount', 'Fleet.drivers[1].points', 'Fleet.vehicles[3].kind']);
    expect(p.other).toEqual([]);
    expect(w.fieldMessage(0, 'Fleet.drivers[1].points', p.byLabel.get('Fleet.drivers[1].points')![0])).toBe('The value 99 is not allowed for "Points". Allowed values: [0..12].');
    expect(FormWizard.segmentsOf('Fleet', 'Fleet.drivers[1].claims[2].at fault')).toEqual(['drivers', 0, 'claims', 1, 'at fault']);
    expect(FormWizard.segmentsOf('Fleet', 'Fleetwood.x')).toBeNull();
    expect(w.fieldAt(0, ['drivers', 0, 'claims', 1, 'at fault'])).toMatchObject({ label: 'At fault', kind: 'boolean' });
    expect(w.next().ok).toBe(false);
  });

  it('example values from the host fill one step or all steps', () => {
    const w = createFormWizard(api, FLEET_DMN);
    expect(w.hasExample()).toBe(false);
    expect(w.useExample()).toBe(false);
    w.setExample({ name: 'x', values: { Nothing: 1 } });
    expect(w.hasExample()).toBe(false);
    w.setExample({ name: CASES[1].name, values: CASES[1].inputs });
    expect([w.hasExample(), w.hasExample(1)]).toEqual([true, true]);
    w.setValue('Company', ['name'], 'Mine');
    expect(w.useExample(1)).toBe(true);
    expect(w.values.Policy).toEqual(CASES[1].inputs.Policy);
    expect(w.values.Company).toEqual({ name: 'Mine' });
    expect(w.values.Fleet).toBeUndefined();
    expect(w.started).toBe(true);
  });

  it('the result has the answer first, then the decisions behind it, with the values of the engine', () => {
    for (const [i, c] of CASES.entries()) {
      const w = filled(i);
      const r = w.result();
      const byName = Object.fromEntries(r.reasons.map((x) => [x.name, x.json]));
      for (const [name, value] of Object.entries(c.expect)) if (name in byName) expect(byName[name], `${c.name}: ${name}`).toEqual(value);
      expect(r.headline!.fields).toEqual([{ key: 'decision', label: 'Decision', value: c.expect['Quote decision'] }]);
      expect(r.copyKey).toBe(c.expect['Quote decision']);
      expect(r.title).toBe('Nordic Haulage & Sons fleet quote');
      expect(Object.keys(r.headline!.rest)).toEqual(['line', 'first due', 'last due', 'start day', 'company age', 'reasons']);
      // the answer itself is not repeated under "Why": it has no rules to show
      expect(r.why.map((x) => x.name)).not.toContain('Quote summary');
      expect(r.why.map((x) => x.name)).toContain('Quote decision');
    }
    const r = filled(0).result();
    const line = Object.fromEntries(r.why.map((x) => [x.name, nbsp(x.summary)]));
    expect(line).toMatchObject({ 'Quote decision': 'Decline', 'Gross premium': '31 277.44', 'Payment schedule': '18 rows', 'Referral reasons': '3 values', 'Fleet statistics': '8 values', 'Worst driver score': '72', 'Region factor': '1.3' });
  });

  it('the record shows lists and groups as Markdown lists and tables, not as FEEL text', () => {
    const text = formRecord(filled(0), { meta: { modelFile: 'fleet-insurance.dmn' }, date });
    for (const part of [
      '# Quote summary',
      '**Nordic Haulage & Sons fleet quote** (Quote summary)',
      '- Decision: Decline',
      '- First due: 2026-03-01',
      '- Quote decision: **Decline**',
      '  - Rule 5: Reasons `>= 3` → `"Decline"`',
      '- Gross premium: **31277.44**',
      '### Payment schedule',
      '| # | Month | Due | Amount |',
      '|---:|---:|---|---:|',
      '| 1 | 1 | 2026-03-01 | 1737.64 |',
      '### Referral reasons',
      '- Driver Carl has a high risk score (72)',
      '| # | Id | Kind | Base rate | Age factor | Mileage factor | Garage factor | Premium |',
      '| 5 | c2 | car | 0.035 | 1 | 1 | 0.95 | 1729.00 |',
      '- Kinds: car, motorcycle, truck, van',
      '- By kind: 4 rows (below)',
      '**By kind**',
      '### Fleet',
      '**Vehicles**',
      '| # | Id | Kind | Value | Year | Mileage | Garaged |',
      '| 1 | t1 | truck | 95000 | 2015 | 180000 | Yes |',
      '| 2 | Ben | 2003-11-02 | 2022-06-01 | 3 | 2 rows |',
      '**Drivers, Claims of row 2**',
      '| 1 | 2025-08-10 | 4000 | Yes |',
      '- Start date: 2026-03-01',
    ]) expect(text, part).toContain(part);
    // no FEEL contexts or lists anywhere
    expect(text).not.toMatch(/\{\s*\w[\w ]*:/);
    expect(text).not.toMatch(/\[\{|\[object/);
    // every table row has as many cells as its header
    const lines = text.split('\n');
    lines.forEach((l, i) => {
      if (/^\|---/.test(l)) {
        const cells = lines[i - 1].split('|').length;
        for (let j = i + 1; j < lines.length && lines[j].startsWith('|'); j++) expect(lines[j].split('|').length, lines[j]).toBe(cells);
      }
    });
  });

  it('a list that was left empty goes to the engine as an empty list, not as a missing value', () => {
    const w = createFormWizard(api, FLEET_DMN);
    const c = CASES[1].inputs as any;
    w.setValue('Policy', [], c.Policy);
    w.setValue('Company', [], c.Company);
    // the driver has no "claims" at all: the page shows "No claims yet"
    w.setValue('Fleet', [], { vehicles: c.Fleet.vehicles, drivers: [{ name: 'Anna', 'birth date': '1980-05-20', 'licence date': '1999-01-10', points: '0' }] });
    expect((w.engineValues().Fleet as any).drivers[0].claims).toEqual([]);
    expect((w.values.Fleet as any).drivers[0].claims).toBeUndefined();
    const r = w.result();
    expect(r.reasons.find((x) => x.name === 'Worst driver score')!.json).toBe(CASES[1].expect['Worst driver score']);
    expect(r.reasons.find((x) => x.name === 'Gross premium')!.json).toBe(CASES[1].expect['Gross premium']);
    expect(r.problems).toEqual([]);
  });

  it('the first screen is part of the state of the wizard', () => {
    const w = createFormWizard(api, FLEET_DMN);
    expect(captureState(w)).toMatchObject({ cursor: 0, started: false });
    const fresh = createFormWizard(api, FLEET_DMN);
    restoreState(fresh, captureState(w));
    expect(fresh.started).toBe(false);
    w.start();
    const next = createFormWizard(api, FLEET_DMN);
    restoreState(next, captureState(w));
    expect(next.started).toBe(true);
    // a state from before the first screen existed goes on where it was
    const old = createFormWizard(api, FLEET_DMN);
    restoreState(old, { mode: 'form', values: {}, cursor: 0, atResult: false });
    expect(old.started).toBe(true);
    w.restart();
    expect(w.started).toBe(false);
  });
});

describe('the sidecar keys that steer a large model', () => {
  it('the example sidecar is valid', () => {
    expect(validateWizard({ sidecarText: FLEET_YAML, xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api)).toMatchObject({ ok: true, mode: 'form', problems: [] });
  });

  it('intro, order of steps, item labels and required fields', () => {
    const w = createFormWizard(api, FLEET_DMN, sidecar());
    expect(w.intro()).toMatchObject({ title: 'Fleet insurance quote', lead: expect.stringMatching(/^Enter the fleet/), answer: 'Quote', steps: [{ title: 'The company' }, { title: 'The policy' }, { title: 'The fleet', needs: expect.stringMatching(/^Add every vehicle/) }] });
    const [vehicles, drivers] = w.plan.steps[2].root.children;
    expect(vehicles).toMatchObject({ itemTemplate: '{id} · {kind}', itemName: 'vehicle' });
    expect(drivers.children[4]).toMatchObject({ label: 'Claims', required: false, itemTemplate: '{date} · {amount}' });
    w.setValue('Fleet', ['drivers'], [{ name: 'Ben', claims: [{ date: '2025-08-10', amount: 4000, 'at fault': true }, {}] }]);
    const claims = drivers.children[4];
    expect(nbsp(w.itemLine(claims, w.getValue('Fleet', ['drivers', 0, 'claims', 0]), 0).title)).toBe('10 Aug 2025 · 4000 EUR');
    expect(w.itemLine(claims, w.getValue('Fleet', ['drivers', 0, 'claims', 0]), 0).summary).toBe('at fault');
    expect(w.itemLine(claims, {}, 1)).toEqual({ title: 'Claim 2', summary: '', empty: true });
    // required: the step waits, with a plain message at the field
    expect(w.next()).toMatchObject({ ok: false, problem: 'Fill in this field.' });
    expect([...w.problemsOf(0).byLabel.keys()]).toEqual(['Company.name']);
    w.setValue('Company', ['name'], 'Nordic Haulage');
    expect(w.next()).toEqual({ ok: true });
    expect([...w.problemsOf(1).byLabel.keys()]).toEqual(['Policy.start date', 'Policy.months']);
  });

  it('"required: true" on a step makes each of its fields needed, but not a list, a switch or an optional field', () => {
    const s = sidecar();
    s.steps![2].required = true;
    const w = createFormWizard(api, FLEET_DMN, s);
    const [vehicles, drivers] = w.plan.steps[2].root.children;
    expect(vehicles.required).toBeUndefined();
    expect(vehicles.children.filter((c) => !c.list && c.widget !== 'toggle').every((c) => c.required === true)).toBe(true);
    expect(vehicles.children.filter((c) => c.widget === 'toggle').every((c) => c.required === undefined)).toBe(true);
    expect(drivers.children[4].required).toBe(false);
    // a step without the key is as before
    expect(w.plan.steps[0].root.children.filter((c) => c.required === true).map((c) => c.name)).toEqual(['name']);
    w.setValue('Fleet', ['vehicles'], [{}]);
    expect([...w.problemsOf(2).byLabel.keys()]).toContain('Fleet.vehicles[1].id');
    const check = parse(FLEET_YAML);
    check.steps[2].required = 'yes';
    expect(validateWizard({ sidecarText: stringify(check), xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api).problems[0]).toMatchObject({ severity: 'error', path: 'steps[2].required' });
    check.steps[2].required = true;
    expect(validateWizard({ sidecarText: stringify(check), xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api)).toMatchObject({ ok: true });
  });

  it('headline fields, the decisions under "Why" in the given order, tone by the answer field, number formats', () => {
    const w = filled(0, sidecar());
    const r = w.result();
    expect(r.headline!.fields.map((f) => [f.key, f.value])).toEqual([['decision', 'Decline'], ['first due', '2026-03-01'], ['last due', '2027-08-01']]);
    expect(r).toMatchObject({ tone: 'negative', copyKey: 'Decline', message: expect.stringMatching(/cannot be insured/) });
    expect(r.why.map((x) => x.label)).toEqual(['Decision', 'Reasons to refer or decline', 'Premium for the whole policy', 'Premium for each vehicle', 'Monthly payments', 'Risk of each driver']);
    expect(nbsp(r.why[2].summary)).toBe('31 277.44 EUR');
    expect(w.formatOf(['Payment schedule', 'amount'])).toEqual({ decimals: 2, unit: 'EUR' });
    expect(w.formatOf(['Payment schedule', 'due'])).toBeUndefined();
    expect(filled(1, sidecar()).result()).toMatchObject({ tone: 'positive', copyKey: 'Accept' });
    const text = formRecord(w, { date });
    expect(text).toContain('| 1 | 1 | 2026-03-01 | 1737.64 EUR |');
    expect(text).toContain('- Premium for the whole policy: **31277.44 EUR**');
    expect(text).toContain('- Company age: 27 years');
    expect(text).not.toContain('Fleet statistics');
  });

  it('wrong keys are reported with their place', () => {
    const check = (edit: (d: any) => void) => {
      const d = parse(FLEET_YAML);
      edit(d);
      return validateWizard({ sidecarText: stringify(d), xml: FLEET_DMN, fileName: 'fleet-insurance.dmn' }, api).problems;
    };
    const fleet = (d: any) => d.steps[2].fields;
    expect(check((d) => (fleet(d).vehicles.item = '{id} · {colour}'))[0]).toMatchObject({ severity: 'error', path: 'steps[2].fields.vehicles.item', message: expect.stringMatching(/"colour".*"id"/) });
    expect(check((d) => (fleet(d).vehicles.item = 'Vehicle'))[0]).toMatchObject({ severity: 'error', path: 'steps[2].fields.vehicles.item', message: expect.stringMatching(/braces/) });
    expect(check((d) => (fleet(d)['vehicles.id'].item = '{id}'))[0]).toMatchObject({ severity: 'error', path: 'steps[2].fields.vehicles.id.item', message: expect.stringMatching(/not a list/) });
    expect(check((d) => (fleet(d)['vehicles.id'].itemName = 'id'))[0]).toMatchObject({ severity: 'error', path: 'steps[2].fields.vehicles.id.itemName' });
    expect(check((d) => (fleet(d).drivers.required = 'yes'))[0]).toMatchObject({ severity: 'error', path: 'steps[2].fields.drivers.required' });
    expect(check((d) => d.results.why.push('Premium'))[0]).toMatchObject({ severity: 'error', path: 'results.why[6]', message: expect.stringMatching(/not a decision behind "Quote summary"/) });
    expect(check((d) => (d.results.why = 'Quote decision'))[0]).toMatchObject({ severity: 'error', path: 'results.why' });
    expect(check((d) => d.results.why.push('Quote decision'))[0]).toMatchObject({ severity: 'error', path: 'results.why[6]', message: expect.stringMatching(/two times/) });
    expect(check((d) => (d.results.headline = [1]))[0]).toMatchObject({ severity: 'error', path: 'results.headline[0]' });
    expect(check((d) => (d.results.format['Gross premium'].decimals = 2.5))[0]).toMatchObject({ severity: 'error', path: 'results.format.Gross premium.decimals' });
    expect(check((d) => (d.results.format['Gross premium'] = {}))[0]).toMatchObject({ severity: 'error', path: 'results.format.Gross premium' });
    expect(check((d) => (d.results.format['Net premium'] = { decimals: 2 }))[0]).toMatchObject({ severity: 'warning', path: 'results.format.Net premium' });
    expect(check((d) => (d.results.decisions['Driver profiles'].hide = true))[0]).toMatchObject({ severity: 'warning', path: 'results.why[5]' });
    expect(check((d) => (d.results.rules = []))[0]).toMatchObject({ severity: 'warning', path: 'results.rules' });
  });
});
