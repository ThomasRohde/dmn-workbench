/**
 * The EU bank workload placement example (examples/eu-bank-workload-placement): a root model and five imported
 * models. examples.test.ts runs its tests file. These tests use the engine directly:
 *
 * - each acceptance fixture of the handoff, compared with the projection that the fixture file describes;
 * - the order of the input lists never changes a result;
 * - the catalogue is the companion catalogue (policy-and-catalogue.json);
 * - direct calls of the BKMs of the imported models, for the boundaries of the policy;
 * - each rule of each table of the imported models is reached by a test of this file;
 * - a missing import fails clearly.
 *
 * The fixtures are copies of the companion files of the handoff. Example EU Bank and its policy are fictional.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as engine from '@dmn-workbench/engine';
import type { DmnModel, Expression } from '@dmn-workbench/engine';

const dir = fileURLToPath(new URL('../../../examples/eu-bank-workload-placement/', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/eu-bank-placement/', import.meta.url));
const FX = JSON.parse(readFileSync(join(fixtures, 'acceptance-fixtures.json'), 'utf8'));
const POLICY = JSON.parse(readFileSync(join(fixtures, 'policy-and-catalogue.json'), 'utf8'));

const FILES = {
  types: 'placement-types.dmn',
  recovery: 'recovery-policy.dmn',
  catalogue: 'platform-catalogue.dmn',
  eligibility: 'component-eligibility.dmn',
  planning: 'placement-planning.dmn',
} as const;
type Alias = keyof typeof FILES;
const NS = (alias: Alias) => `https://example.org/dmn/eu-bank-placement/${alias}`;

const parse = (file: string): DmnModel => {
  const r = engine.parseDmn(readFileSync(join(dir, file), 'utf8'));
  if (!r.model) throw new Error(`${file} cannot be read: ${JSON.stringify(r.issues)}`);
  return r.model;
};
const load = (model: DmnModel) => engine.resolveImports(model, (uri: string) => parse(uri));

const root = parse('workload-placement.dmn');
const rootImports = load(root);
const main = engine.createEngine(root, { imports: rootImports.imports });

// ---------------------------------------------------------------- the rules that the tests reach
const hits = new Map<string, Set<number>>();
const hit = (key: string, rules: number[]) => {
  let s = hits.get(key);
  if (!s) hits.set(key, (s = new Set()));
  for (const r of rules) s.add(r);
};
const evaluate = (inputs: Record<string, unknown>) => {
  const res = main.evaluate(inputs as never);
  for (const [id, f] of Object.entries(res.functionRules ?? {})) hit(id, f.matchedRules);
  return res;
};

const engines = new Map<Alias, ReturnType<typeof engine.createEngine>>();
/** Calls a BKM of one imported model. The call must give no issue. */
function call(alias: Alias, name: string, ...args: unknown[]): any {
  let e = engines.get(alias);
  if (!e) {
    const model = parse(FILES[alias]);
    engines.set(alias, (e = engine.createEngine(model, { imports: load(model).imports })));
  }
  const r = e.invoke(name, args);
  expect(r.issues.map(i => `${i.code}: ${i.message}`), `the issues of ${alias}.${name}`).toEqual([]);
  for (const c of r.invocations) if (c.table) hit(c.elementId.includes('#') ? c.elementId : `${NS(alias)}#${c.elementId}`, c.table.matchedRules);
  return r.json;
}

// ---------------------------------------------------------------- the projection of the fixture file
function planOf(rec: any) {
  return rec.status === 'RECOMMENDED' ? rec.recommendedPlan : rec.status === 'REVIEW_REQUIRED' ? rec.provisionalPlan : null;
}
function checkFixture(exp: any, rec: any) {
  expect(rec.status).toBe(exp.status);
  const codes = rec.findings.map((f: any) => f.code);
  for (const c of exp.reasonCodesContain ?? []) expect(codes, 'the finding codes').toContain(c);
  if (exp.status === 'RECOMMENDED') {
    expect(rec.recommendedPlan).not.toBeNull();
    expect(rec.provisionalPlan).toBeNull();
  } else if (exp.status === 'REVIEW_REQUIRED') {
    expect(rec.recommendedPlan).toBeNull();
    expect(rec.provisionalPlan).not.toBeNull();
  } else {
    expect(rec.recommendedPlan).toBeNull();
    expect(rec.provisionalPlan).toBeNull();
    expect(rec.topology).toBeNull();
  }
  const plan = planOf(rec);
  if (exp.selectedPatterns) expect(Object.fromEntries(plan.placements.map((p: any) => [p.componentId, p.patternId]))).toEqual(exp.selectedPatterns);
  if (exp.topology) {
    expect(plan.topology).toBe(exp.topology);
    expect(rec.topology).toBe(exp.topology);
  }
  for (const [serviceId, want] of Object.entries<any>(exp.serviceRecovery ?? {})) {
    const s = plan.serviceRecovery.find((x: any) => x.serviceId === serviceId);
    expect(s, `the recovery of ${serviceId}`).toBeTruthy();
    // a null RPO must be there as null: no durable component, not zero and not a missing field
    expect(s).toHaveProperty('achievedRpoMinutes');
    expect({ rtoMinutes: s.achievedRtoMinutes, rpoMinutes: s.achievedRpoMinutes }).toEqual(want);
  }
  if ('totalCostUnits' in exp) expect(plan.totalCostUnits).toBe(exp.totalCostUnits);
  if ('platformMoves' in exp) expect(plan.platformMoveCount).toBe(exp.platformMoves);
}

describe('the EU bank workload placement example', () => {
  it('has six models that load, with no import problem, no error and no type warning', () => {
    expect(rootImports.issues).toEqual([]);
    expect(Object.keys(rootImports.imports).sort()).toEqual((Object.keys(FILES) as Alias[]).map(NS).sort());
    expect(engine.validateModel(root, { imports: rootImports.imports })).toEqual([]);
    expect(engine.typeWarnings(root, { imports: rootImports.imports })).toEqual([]);
    for (const file of Object.values(FILES)) {
      const model = parse(file);
      const { imports, issues } = load(model);
      expect(issues, file).toEqual([]);
      expect(engine.validateModel(model, { imports }), file).toEqual([]);
      expect(engine.typeWarnings(model, { imports }), file).toEqual([]);
    }
  });

  for (const fx of FX.fixtures) {
    it(`${fx.id}: ${fx.name}`, () => {
      const res = evaluate(fx.inputs);
      expect(res.issues.map(i => `${i.code}: ${i.message}`)).toEqual([]);
      checkFixture(fx.expect, res.values['Placement recommendation']);
    });
  }

  it('gives the same result for each fixture when the input lists are in another order', () => {
    for (const fx of FX.fixtures) {
      const before = evaluate(fx.inputs).values;
      const reversed = structuredClone(fx.inputs);
      for (const k of ['Business services', 'Components', 'Dependencies']) if (Array.isArray(reversed[k])) reversed[k].reverse();
      for (const s of reversed['Business services'] ?? []) {
        if (Array.isArray(s.requiredComponentIds)) s.requiredComponentIds.reverse();
        if (Array.isArray(s.requiredScenarios)) s.requiredScenarios.reverse();
      }
      expect(evaluate(reversed).values, fx.id).toEqual(before);
    }
  });

  it('gives the flagship recovery calculation of the handoff', () => {
    const rec = evaluate(FX.fixtures[0].inputs).values['Placement recommendation'] as any;
    const [mvb, reporting] = rec.recommendedPlan.serviceRecovery;
    // 5 declaration + 3 links + 5 ledger + 5 API + 1 channel + 5 validation = 24
    expect(mvb).toMatchObject({ serviceId: 'minimum-bank', requiredRtoMinutes: 30, achievedRtoMinutes: 24, linkMinutes: 3, waveMinutes: [5, 5, 1, 0, 0, 0], achievedRpoMinutes: 0 });
    // 5 declaration + 3 links + 5 ledger + 240 reporting + 5 validation = 258
    expect(reporting).toMatchObject({ serviceId: 'reporting-service', requiredRtoMinutes: 480, achievedRtoMinutes: 258, waveMinutes: [5, 240, 0, 0, 0, 0], achievedRpoMinutes: 60 });
    expect(rec.recommendedPlan).toMatchObject({ totalCostUnits: 27, totalComplexityUnits: 17, platformMoveCount: 0, platforms: ['AWS', 'AZURE', 'MAINFRAME', 'PRIVATE'] });
    // AWS-HS also meets the 30 minutes (28), but costs one unit more
    expect(rec.alternatives[0]).toMatchObject({ planKey: 'api:PC-SYNC|channel:AWS-HS|ledger:MF-SYNC|reporting:AZ-BR', totalCostUnits: 28 });
    expect(rec.searchSummary).toEqual({ candidateCounts: [{ componentId: 'api', candidates: 6 }, { componentId: 'channel', candidates: 3 }, { componentId: 'ledger', candidates: 1 }, { componentId: 'reporting', candidates: 2 }], completeAssignments: 36, assignmentLimit: 20000, evaluatedPlans: 36, feasiblePlans: 4 });
    expect(rec.notAssessed.length).toBeGreaterThan(0);
  });

  it('has the patterns, platforms, links and envelope of the companion catalogue', () => {
    expect(call('catalogue', 'Pattern ids')).toEqual(POLICY.patterns.map((p: any) => p.id));
    for (const p of POLICY.patterns) {
      const { id, platform, runtimes, stateKinds, scenarios, recoveryMinutes, durableRpoMinutes, capacityPercent, costUnits, complexityUnits } = p;
      expect(call('catalogue', 'Pattern', p.id), p.id).toMatchObject({ id, platform, runtimes, stateKinds, scenarios, recoveryMinutes, durableRpoMinutes, capacityPercent, costUnits, complexityUnits });
    }
    for (const p of POLICY.platforms) expect(call('catalogue', 'Platform profile', p.id)).toMatchObject({ id: p.id, hostingBoundary: p.boundary, bankOwned: p.bankOwned, areas: p.areas });
    for (const l of POLICY.links) {
      const want = { approved: l.approved, maxRoundTripMs: l.maxRoundTripMs, recoveryMinutes: l.recoveryMinutes, costUnits: l.costUnits, complexityUnits: l.complexityUnits, scenarios: l.scenarios, clause: l.clause };
      expect(call('catalogue', 'Link profile', l.a, l.b), `${l.a}/${l.b}`).toMatchObject(want);
      expect(call('catalogue', 'Link profile', l.b, l.a), `${l.b}/${l.a}`).toMatchObject(want);
    }
    expect(call('catalogue', 'Qualification envelope')).toEqual({ maxDataGiB: POLICY.limits.dataGiBPerComponent, maxPeakOpsPerSecond: POLICY.limits.peakOpsPerSecondPerComponent });
  });

  describe('the recovery policy', () => {
    const service = (o: Record<string, unknown> = {}) => ({
      id: 's', name: 'S', supportsResolutionCriticalFunction: 'NO', supportsDoraCriticalOrImportantFunction: 'NO', requiredForMvb: 'NO',
      maxTolerableDisruptionMinutes: 300, safetyMarginMinutes: 20, maxDataLossMinutes: 60, minimumCapacityPercent: 100,
      requiredScenarios: [], requiredComponentIds: ['c'], consistencyMode: 'SINGLE_DURABLE_STORE', ...o,
    });

    it('takes the strictest of the BIA objective and each cap', () => {
      expect(call('recovery', 'Classification caps', service())).toEqual([]);
      expect(call('recovery', 'Service requirements', service())).toMatchObject({ requiredRtoMinutes: 280, requiredRpoMinutes: 60, requiredScenarios: ['LOCAL_FAILURE'], sourceClauses: ['FP-REC-01'] });
      expect(call('recovery', 'Service requirements', service({ requiredForMvb: 'YES' }))).toMatchObject({ requiredRtoMinutes: 30, requiredRpoMinutes: 0, requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'], mvbScope: true });
      expect(call('recovery', 'Service requirements', service({ supportsResolutionCriticalFunction: 'YES', supportsDoraCriticalOrImportantFunction: 'YES' }))).toMatchObject({ requiredRtoMinutes: 60, requiredRpoMinutes: 5, sourceClauses: ['FP-REC-01', 'FP-REC-03', 'FP-REC-04'] });
      expect(call('recovery', 'Service requirements', service({ supportsDoraCriticalOrImportantFunction: 'YES' }))).toMatchObject({ requiredRtoMinutes: 120, requiredRpoMinutes: 15, requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'] });
      // a BIA that is stricter than the cap wins: 60 - 10 = 50 is below the DORA cap of 120
      expect(call('recovery', 'Service requirements', service({ supportsDoraCriticalOrImportantFunction: 'YES', maxTolerableDisruptionMinutes: 60, safetyMarginMinutes: 10, maxDataLossMinutes: 3 }))).toMatchObject({ requiredRtoMinutes: 50, requiredRpoMinutes: 3 });
    });

    it('follows hard dependencies to the suppliers, never back to the consumers', () => {
      const d = (id: string, consumerId: string, supplierId: string, hard: boolean) => ({ id, consumerId, supplierId, hard, recoveryPredecessor: false, interaction: 'ASYNC_EVENT', maxLatencyMs: null });
      const deps = [d('1', 'a', 'b', true), d('2', 'b', 'c', true), d('3', 'c', 'd', false), d('4', 'e', 'a', true)];
      expect(call('recovery', 'Service scope', ['a'], deps)).toEqual(['a', 'b', 'c']);
      expect(call('recovery', 'Service scope', ['e'], deps)).toEqual(['a', 'b', 'c', 'e']);
      expect(call('recovery', 'Service scope', ['d'], deps)).toEqual(['d']);
    });

    it('gives a component the strictest needs of the services that need it, and no RPO when it is stateless', () => {
      const reqs = [
        { serviceId: 'one', requiredRtoMinutes: 30, requiredRpoMinutes: 0, requiredCapacityPercent: 50, requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'] },
        { serviceId: 'two', requiredRtoMinutes: 480, requiredRpoMinutes: 60, requiredCapacityPercent: 100, requiredScenarios: ['LOCAL_FAILURE'] },
      ];
      const scopes = [{ serviceId: 'one', componentIds: ['db', 'web'] }, { serviceId: 'two', componentIds: ['db'] }];
      expect(call('recovery', 'Component requirement', { id: 'db', stateKind: 'DURABLE' }, reqs, scopes)).toMatchObject({ supportingServiceIds: ['one', 'two'], requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'], requiredCapacityPercent: 100, requiredRpoMinutes: 0, requiredRecoveryCeilingMinutes: 20 });
      const web = call('recovery', 'Component requirement', { id: 'web', stateKind: 'STATELESS' }, reqs, scopes);
      expect(web).toHaveProperty('requiredRpoMinutes', null);
      expect(web).toMatchObject({ supportingServiceIds: ['one'], requiredCapacityPercent: 50 });
    });
  });

  describe('the candidate test', () => {
    const component = (o: Record<string, unknown> = {}) => ({ id: 'c', name: 'C', runtime: 'PORTABLE_CONTAINER', stateKind: 'DURABLE', hostingBoundary: 'EU_APPROVED', changePermission: 'NEW', currentPlatform: null, currentPatternId: null, recoveryWave: 1, dataGiB: 10, peakOpsPerSecond: 10, ...o });
    const requirement = (o: Record<string, unknown> = {}) => ({ componentId: 'c', requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'], requiredRecoveryCeilingMinutes: 50, requiredRpoMinutes: 5, requiredCapacityPercent: 50, ...o });
    const reasons = (pattern: string, c: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => call('eligibility', 'Pattern rejection reasons', component(c), requirement(r), call('catalogue', 'Pattern', pattern));

    it('accepts capacity at 50 % for 50 %, and rejects it for 51 %', () => {
      expect(reasons('AWS-WS')).toEqual([]);
      expect(reasons('AWS-WS', {}, { requiredCapacityPercent: 51 })).toEqual(['CAPACITY_INSUFFICIENT']);
    });
    it('never takes zonal zero loss for area loss, nor an asynchronous copy for zero loss', () => {
      expect(reasons('AWS-ZR', {}, { requiredRpoMinutes: 0 })).toEqual(['SCENARIO_NOT_COVERED']);
      expect(reasons('AWS-WS', {}, { requiredRpoMinutes: 0 })).toEqual(['RPO_EXCEEDED']);
    });
    it('gives a stateless component no RPO check', () => {
      expect(reasons('AWS-WS', { stateKind: 'STATELESS' }, { requiredRpoMinutes: null })).toEqual([]);
    });
    it('checks the runtime, the state kind, the hosting boundary and the envelope', () => {
      expect(reasons('AWS-WS', { runtime: 'WINDOWS_VM' })).toEqual(['RUNTIME_NOT_SUPPORTED']);
      expect(reasons('AWS-AA')).toEqual(['STATE_KIND_NOT_SUPPORTED']);
      expect(reasons('AWS-WS', { hostingBoundary: 'BANK_OWNED' })).toEqual(['HOSTING_BOUNDARY_EXCLUDED']);
      expect(reasons('AWS-WS', { dataGiB: 1001 })).toEqual(['QUALIFICATION_ENVELOPE_EXCEEDED']);
      expect(reasons('AWS-BR', {}, { requiredRpoMinutes: 60 })).toEqual(['RECOVERY_TOO_SLOW']);
    });
    it('keeps a fixed platform and a fixed pattern, and allows a new pattern on a fixed platform', () => {
      expect(reasons('AWS-WS', { changePermission: 'PLATFORM_FIXED', currentPlatform: 'PRIVATE', currentPatternId: 'PC-BR' })).toEqual(['FIXED_PLATFORM']);
      expect(reasons('AWS-WS', { changePermission: 'PLATFORM_FIXED', currentPlatform: 'AWS', currentPatternId: 'AWS-BR' })).toEqual([]);
      expect(reasons('AWS-WS', { changePermission: 'PATTERN_FIXED', currentPlatform: 'AWS', currentPatternId: 'AWS-BR' })).toEqual(['FIXED_PATTERN']);
      expect(reasons('AWS-WS', { changePermission: 'PATTERN_FIXED', currentPlatform: 'AWS', currentPatternId: 'AWS-WS' })).toEqual([]);
    });
    it('collects every reason of a pattern', () => {
      expect(reasons('MF-SYNC', { stateKind: 'STATELESS', changePermission: 'PATTERN_FIXED', currentPlatform: 'PRIVATE', currentPatternId: 'PC-BR' })).toEqual(['RUNTIME_NOT_SUPPORTED', 'STATE_KIND_NOT_SUPPORTED', 'FIXED_PLATFORM', 'FIXED_PATTERN']);
    });
    it('keeps every candidate, also an expensive one', () => {
      const all = POLICY.patterns.map((p: any) => call('catalogue', 'Pattern', p.id));
      const result = call('eligibility', 'Component candidates', component({ id: 'api', stateKind: 'STATELESS' }), requirement({ componentId: 'api', requiredRpoMinutes: null, requiredRecoveryCeilingMinutes: 20 }), all);
      expect(result.candidates.map((c: any) => c.patternId)).toEqual(['AWS-WS', 'AWS-HS', 'AWS-AA', 'AZ-HS', 'AZ-AA', 'PC-SYNC']);
      expect(result.candidateCount + result.rejected.length).toBe(17);
      for (const c of result.candidates) expect(c).toHaveProperty('durableRpoMinutes', null);
    });
  });

  describe('the checks of the request', () => {
    const findings = (bkm: string, facts: Record<string, unknown>) => call('eligibility', bkm, facts).map((f: any) => f.code);
    const each = (bkm: string, neutral: Record<string, unknown>, rows: [Record<string, unknown>, string][]) => {
      expect(findings(bkm, neutral), `${bkm}, no finding`).toEqual([]);
      for (const [change, code] of rows) expect(findings(bkm, { ...neutral, ...change }), `${bkm}: ${code}`).toEqual([code]);
    };

    it('of the workload', () => {
      each('Workload checks', { id: 'w', missing: [], validId: true, knownValues: true }, [
        [{ missing: ['name'] }, 'MISSING_INFORMATION'], [{ validId: false }, 'INVALID_IDENTIFIER'], [{ knownValues: false }, 'INVALID_ENUM_VALUE'],
      ]);
    });
    it('of a business service', () => {
      each('Service checks', { id: 's', missing: [], validId: true, knownValues: true, unknownClassification: false, brrdWithoutDora: false, validNumbers: true, numbers: 'numbers', duplicateScenarios: false, unsupportedScenarios: [], unknownComponents: [], consistencyMode: 'SINGLE_DURABLE_STORE', durableInScope: 1 }, [
        [{ missing: ['biaEvidenceRef'] }, 'MISSING_INFORMATION'], [{ validId: false }, 'INVALID_IDENTIFIER'], [{ knownValues: false }, 'INVALID_ENUM_VALUE'],
        [{ unknownClassification: true }, 'CLASSIFICATION_INFORMATION_REQUIRED'], [{ brrdWithoutDora: true }, 'CLASSIFICATION_CONFLICT'],
        [{ validNumbers: false }, 'INVALID_BUSINESS_REQUIREMENT'], [{ duplicateScenarios: true }, 'DUPLICATE_SCENARIO'],
        [{ unsupportedScenarios: ['PROVIDER_OUTAGE'] }, 'UNSUPPORTED_FAILURE_SCENARIO'], [{ unknownComponents: ['x'] }, 'UNKNOWN_COMPONENT_REFERENCE'],
        [{ durableInScope: 2 }, 'MULTIPLE_DURABLE_STORES_REQUIRE_CONSISTENCY_MODE'], [{ consistencyMode: 'ATOMIC_MULTI_STORE', durableInScope: 2 }, 'ATOMIC_MULTI_STORE_UNSUPPORTED'],
      ]);
      // reconciled stores and atomic consistency for one store are valid
      expect(findings('Service checks', { id: 's', missing: [], validId: true, knownValues: true, unknownClassification: false, brrdWithoutDora: false, validNumbers: true, duplicateScenarios: false, unsupportedScenarios: [], unknownComponents: [], consistencyMode: 'RECONCILED_STORES', durableInScope: 3 })).toEqual([]);
    });
    it('of a component', () => {
      each('Component checks', { id: 'c', missing: [], validId: true, knownValues: true, validWave: true, wave: '1', validEnvelope: true, withinQualification: true, size: 'size', validPlacement: true, placement: 'placement', assigned: true }, [
        [{ missing: ['runtime'] }, 'MISSING_INFORMATION'], [{ validId: false }, 'INVALID_IDENTIFIER'], [{ knownValues: false }, 'INVALID_ENUM_VALUE'],
        [{ validWave: false }, 'INVALID_RECOVERY_WAVE'], [{ validEnvelope: false }, 'INVALID_COMPONENT_ENVELOPE'], [{ withinQualification: false }, 'COMPONENT_ENVELOPE_EXCEEDED'],
        [{ validPlacement: false }, 'INVALID_CURRENT_PLACEMENT'], [{ assigned: false }, 'UNASSIGNED_COMPONENT'],
      ]);
    });
    it('of a dependency', () => {
      each('Dependency checks', { id: 'd', missing: [], validId: true, unknownReference: false, ends: 'ends', selfDependency: false, knownInteraction: true, validLatency: true, latency: 'latency', validPredecessor: true, predecessor: 'predecessor' }, [
        [{ missing: ['hard'] }, 'MISSING_INFORMATION'], [{ validId: false }, 'INVALID_IDENTIFIER'], [{ unknownReference: true }, 'UNKNOWN_COMPONENT_REFERENCE'],
        [{ selfDependency: true }, 'SELF_DEPENDENCY'], [{ knownInteraction: false }, 'INVALID_ENUM_VALUE'], [{ validLatency: false }, 'INVALID_LATENCY'],
        [{ validPredecessor: false }, 'INVALID_RECOVERY_PREDECESSOR'],
      ]);
    });
    it('of the request as a whole, with its size limits', () => {
      each('Request checks', { id: 'r', serviceCount: 1, componentCount: 1, dependencyCount: 0, duplicateIds: [], evidenceMissing: false }, [
        [{ serviceCount: 0 }, 'MISSING_INFORMATION'], [{ componentCount: 0 }, 'MISSING_INFORMATION'], [{ serviceCount: 5 }, 'SERVICE_LIMIT'],
        [{ componentCount: 7 }, 'COMPONENT_LIMIT'], [{ dependencyCount: 13 }, 'DEPENDENCY_LIMIT'], [{ duplicateIds: ['x'] }, 'DUPLICATE_ID'], [{ evidenceMissing: true }, 'MISSING_INFORMATION'],
      ]);
      expect(findings('Request checks', { id: 'r', serviceCount: 4, componentCount: 6, dependencyCount: 12, duplicateIds: [], evidenceMissing: false })).toEqual([]);
    });
    it('of the facts: unknown values, a placement on another platform, a recovery order', () => {
      const facts = call('eligibility', 'Component facts', { id: 'c', name: 'C', runtime: 'ZOS_CICS_DB2', stateKind: 'DURABLE', hostingBoundary: 'EU_APPROVED', changePermission: 'MOVABLE', currentPlatform: 'AWS', currentPatternId: 'MF-SYNC', recoveryWave: 1, dataGiB: 0, peakOpsPerSecond: 1 }, [{ serviceId: 's', componentIds: ['c'] }]);
      expect(facts).toMatchObject({ missing: [], validId: true, knownValues: true, validWave: true, validEnvelope: true, withinQualification: true, validPlacement: false, assigned: true });
      const service = call('eligibility', 'Service facts', { id: 's', name: 'S', functionRef: 'F', classificationEvidenceRef: 'C', biaEvidenceRef: 'B', minimumServiceDescription: 'M', supportsResolutionCriticalFunction: 'YES', supportsDoraCriticalOrImportantFunction: 'NO', requiredForMvb: 'UNKNOWN', maxTolerableDisruptionMinutes: 60, safetyMarginMinutes: 60, maxDataLossMinutes: 0, minimumCapacityPercent: 100, requiredScenarios: ['AREA_LOSS', 'AREA_LOSS', 'CYBER_CORRUPTION'], requiredComponentIds: ['c', 'x'], consistencyMode: 'SINGLE_DURABLE_STORE' }, [{ id: 'c', stateKind: 'DURABLE' }], ['c']);
      expect(service).toMatchObject({ missing: [], unknownClassification: true, brrdWithoutDora: true, validNumbers: false, duplicateScenarios: true, unsupportedScenarios: ['CYBER_CORRUPTION'], unknownComponents: ['x'], durableInScope: 1 });
      const comps = [{ id: 'a', recoveryWave: 2 }, { id: 'b', recoveryWave: 2 }];
      expect(call('eligibility', 'Dependency facts', { id: 'd', consumerId: 'a', supplierId: 'b', hard: true, recoveryPredecessor: true, interaction: 'SYNC_API', maxLatencyMs: 0 }, comps)).toMatchObject({ validLatency: false, validPredecessor: false });
      expect(call('eligibility', 'Dependency facts', { id: 'd', consumerId: 'a', supplierId: 'a', hard: false, recoveryPredecessor: false, interaction: 'ASYNC_EVENT', maxLatencyMs: null }, comps)).toMatchObject({ selfDependency: true, validLatency: true, validPredecessor: true });
    });
  });

  describe('the planning', () => {
    it('checks each link: approval, the latency bound with equality, and the scenarios', () => {
      const link = (a: string, b: string) => call('catalogue', 'Link profile', a, b);
      const sync = (maxLatencyMs: number) => ({ id: 'd', consumerId: 'a', supplierId: 'b', hard: true, recoveryPredecessor: true, interaction: 'SYNC_API', maxLatencyMs });
      const both = ['AREA_LOSS', 'LOCAL_FAILURE'];
      expect(call('planning', 'Link rejection reasons', link('AWS', 'PRIVATE'), sync(35), both)).toEqual([]);
      expect(call('planning', 'Link rejection reasons', link('PRIVATE', 'AWS'), sync(34), both)).toEqual(['DEPENDENCY_LATENCY_EXCEEDED']);
      expect(call('planning', 'Link rejection reasons', link('AWS', 'AZURE'), sync(50), both)).toEqual(['UNAPPROVED_PLATFORM_LINK']);
      const zonal = { pair: 'X/Y', approved: true, maxRoundTripMs: 5, recoveryMinutes: 0, costUnits: 0, complexityUnits: 0, scenarios: ['LOCAL_FAILURE'], clause: 'test' };
      expect(call('planning', 'Link rejection reasons', zonal, sync(10), both)).toEqual(['LINK_SCENARIO_NOT_COVERED']);
      expect(call('planning', 'Link rejection reasons', zonal, sync(10), [])).toEqual([]);
    });

    it('checks the placement mode', () => {
      expect(call('planning', 'Placement mode reasons', 'SINGLE_PLATFORM', ['AWS', 'PRIVATE'])).toEqual(['SINGLE_PLATFORM_CONSTRAINT']);
      expect(call('planning', 'Placement mode reasons', 'SINGLE_PLATFORM', ['PRIVATE'])).toEqual([]);
      expect(call('planning', 'Placement mode reasons', 'HYBRID_ALLOWED', ['AWS', 'PRIVATE'])).toEqual([]);
    });

    it('calculates the full recovery of a service from its own scope only, with equality passing', () => {
      const place = (componentId: string, recoveryWave: number, recoveryMinutes: number, durableRpoMinutes: number | null) => ({ componentId, platform: 'PRIVATE', patternId: 'PC-SYNC', recoveryWave, recoveryMinutes, durableRpoMinutes, capacityPercent: 100, scenarios: ['AREA_LOSS', 'LOCAL_FAILURE'], costUnits: 1, complexityUnits: 1, movedFromPlatform: null });
      const placements = [place('a', 1, 5, 0), place('b', 2, 1, null), place('slow', 2, 300, 60)];
      const links = [{ dependencyId: 'b-a', consumerId: 'b', supplierId: 'a', hard: true, recoveryMinutes: 3, reasons: [] }, { dependencyId: 'slow-a', consumerId: 'slow', supplierId: 'a', hard: true, recoveryMinutes: 9, reasons: [] }];
      const req = (requiredRtoMinutes: number) => ({ serviceId: 's', requiredRtoMinutes, requiredRpoMinutes: 0, requiredCapacityPercent: 50, requiredScenarios: ['AREA_LOSS', 'LOCAL_FAILURE'] });
      // 5 + 3 + 5 + 1 + 5 = 19: the slow component of another service does not count
      expect(call('planning', 'Service recovery', req(19), ['a', 'b'], placements, links)).toMatchObject({ achievedRtoMinutes: 19, achievedRpoMinutes: 0, linkMinutes: 3, waveMinutes: [5, 1, 0, 0, 0, 0], achievedCapacityPercent: 100, reasons: [] });
      expect(call('planning', 'Service recovery', req(18), ['a', 'b'], placements, links).reasons).toEqual(['SERVICE_RTO_EXCEEDED']);
      // a scope of one stateless component with no hard dependency: 5 + 1 + 5 = 11, and no RPO
      const stateless = call('planning', 'Service recovery', req(30), ['b'], placements, []);
      expect(stateless).toHaveProperty('achievedRpoMinutes', null);
      expect(stateless).toMatchObject({ achievedRtoMinutes: 11, linkMinutes: 0, reasons: [] });
      expect(call('planning', 'Service recovery reasons', { achievedRtoMinutes: 10, requiredRtoMinutes: 10, achievedRpoMinutes: 5, requiredRpoMinutes: 1, achievedCapacityPercent: 50, requiredCapacityPercent: 100 })).toEqual(['SERVICE_RPO_EXCEEDED', 'SERVICE_CAPACITY_INSUFFICIENT']);
    });

    it('ranks plans by moves, then cost, then platforms, then complexity, then plan key', () => {
      const plan = (o: Record<string, unknown> = {}) => ({ platformMoveCount: 0, totalCostUnits: 10, platforms: ['AWS'], totalComplexityUnits: 5, planKey: 'a:X', ...o });
      const precedes = (a: Record<string, unknown>, b: Record<string, unknown>) => call('planning', 'Plan precedes', plan(a), plan(b));
      expect(precedes({}, { platformMoveCount: 1, totalCostUnits: 1 })).toBe(true);
      expect(precedes({ platformMoveCount: 1, totalCostUnits: 1 }, {})).toBe(false);
      expect(precedes({ totalCostUnits: 9 }, {})).toBe(true);
      expect(precedes({ totalCostUnits: 11 }, {})).toBe(false);
      expect(precedes({}, { platforms: ['AWS', 'PRIVATE'] })).toBe(true);
      expect(precedes({ platforms: ['AWS', 'PRIVATE'] }, {})).toBe(false);
      expect(precedes({ totalComplexityUnits: 4 }, {})).toBe(true);
      expect(precedes({ totalComplexityUnits: 6 }, {})).toBe(false);
      expect(precedes({ planKey: 'a:W' }, {})).toBe(true);
      expect(precedes({}, {})).toBe(false);
      expect(precedes({ planKey: 'a:Y' }, {})).toBe(false);
    });

    it('orders findings by severity, entity, code and message', () => {
      const finding = (o: Record<string, unknown> = {}) => ({ code: 'B', status: 'INVALID_INPUT', severity: 'ERROR', entityId: 'b', message: 'm', sourceClauses: [], ...o });
      const precedes = (a: Record<string, unknown>, b: Record<string, unknown>) => call('planning', 'Finding precedes', finding(a), finding(b));
      expect(precedes({}, { severity: 'WARNING' })).toBe(true);
      expect(precedes({ severity: 'WARNING' }, {})).toBe(false);
      expect(precedes({ entityId: 'a' }, {})).toBe(true);
      expect(precedes({ entityId: 'c' }, {})).toBe(false);
      expect(precedes({ code: 'A' }, {})).toBe(true);
      expect(precedes({ code: 'C' }, {})).toBe(false);
      expect(precedes({ message: 'l' }, {})).toBe(true);
      expect(precedes({}, {})).toBe(false);
      expect(call('planning', 'Text order', null, 'a')).toBe(-1);
      expect(call('planning', 'Text order', 'a', null)).toBe(1);
    });

    it('explains each check of a complete plan', () => {
      for (const code of ['SINGLE_PLATFORM_CONSTRAINT', 'UNAPPROVED_PLATFORM_LINK', 'DEPENDENCY_LATENCY_EXCEEDED', 'LINK_SCENARIO_NOT_COVERED', 'SERVICE_RTO_EXCEEDED', 'SERVICE_RPO_EXCEEDED', 'SERVICE_CAPACITY_INSUFFICIENT']) {
        const r = call('planning', 'Plan check', code);
        expect(r.clause, code).toMatch(/^FP-/);
        expect(r.explanation, code).toBeTruthy();
      }
    });

    it('asks for the evidence that applies, and only that', () => {
      const facts = { entityId: 'dossier', biaApproved: true, dependencyInventoryVerified: true, platformBaselineApproved: true, recoveryExercisePassed: true, cloudControlsApproved: true, mvbIndependentRecoveryApproved: true, dataReconciliationApproved: true, usesPublicCloud: true, mvbService: true, multipleDurableStores: true };
      const codes = (f: Record<string, unknown>) => call('planning', 'Assurance checks', { ...facts, ...f }).map((x: any) => x.code);
      expect(codes({})).toEqual([]);
      expect(codes({ biaApproved: false })).toEqual(['BIA_APPROVAL_REQUIRED']);
      expect(codes({ dependencyInventoryVerified: false })).toEqual(['DEPENDENCY_INVENTORY_REVIEW_REQUIRED']);
      expect(codes({ platformBaselineApproved: false })).toEqual(['PLATFORM_BASELINE_REVIEW_REQUIRED']);
      expect(codes({ recoveryExercisePassed: false })).toEqual(['RECOVERY_EXERCISE_REQUIRED']);
      expect(codes({ cloudControlsApproved: false })).toEqual(['CLOUD_CONTROLS_REVIEW_REQUIRED']);
      expect(codes({ mvbIndependentRecoveryApproved: false })).toEqual(['MVB_INDEPENDENT_RECOVERY_REVIEW_REQUIRED']);
      expect(codes({ dataReconciliationApproved: false })).toEqual(['DATA_RECONCILIATION_REVIEW_REQUIRED']);
      expect(codes({ usesPublicCloud: false, cloudControlsApproved: false, mvbService: false, mvbIndependentRecoveryApproved: false, multipleDurableStores: false, dataReconciliationApproved: false })).toEqual([]);
      const plan = { platforms: ['PRIVATE'], placements: [{ componentId: 'one', durableRpoMinutes: 0 }, { componentId: 'two', durableRpoMinutes: 0 }] };
      expect(call('planning', 'Assurance facts', null, plan, [{ serviceId: 's', mvbScope: false }], [{ serviceId: 's', componentIds: ['one', 'two'] }])).toMatchObject({ entityId: '(evidence)', biaApproved: false, usesPublicCloud: false, mvbService: false, multipleDurableStores: true });
    });

    it('lists the topics that it does not assess', () => {
      const topics = call('planning', 'Topics not assessed');
      expect(topics.length).toBeGreaterThan(3);
      for (const t of topics) expect(t.sourceClauses.length, t.topic).toBeGreaterThan(0);
    });
  });

  it('reaches each rule of each table of the imported models', () => {
    const missing: string[] = [];
    for (const alias of Object.keys(FILES) as Alias[]) {
      const model = parse(FILES[alias]);
      for (const el of model.drgElements) {
        const expr: Expression | undefined = el.kind === 'bkm' ? el.encapsulatedLogic?.body : el.kind === 'decision' ? el.expression : undefined;
        if (expr?.kind !== 'decisionTable') continue;
        const reached = hits.get(`${NS(alias)}#${el.id}`) ?? new Set<number>();
        expr.rules.forEach((_r, i) => { if (!reached.has(i)) missing.push(`${alias}.${el.name}, rule ${i + 1}`); });
      }
    }
    expect(missing, 'rules that no test reaches').toEqual([]);
  });

  it('says clearly that an import is missing', () => {
    const alone = engine.createEngine(root, { imports: {} });
    expect(alone.importIssues.map(i => i.code)).toEqual(['IMPORT_MISSING', 'IMPORT_MISSING', 'IMPORT_MISSING', 'IMPORT_MISSING', 'IMPORT_MISSING']);
    const res = alone.evaluate(FX.fixtures[0].inputs);
    expect(res.ok).toBe(false);
    expect(res.values['Placement recommendation'] ?? null).toBeNull();
  });
});
