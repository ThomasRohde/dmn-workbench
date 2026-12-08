import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { outlineParts, routeOutline, type OutlineGroup, type OutlineLine, type RouteOutline } from '../src/outline';
import { createGuidedEvaluator, createGuidedWizard } from '../src/runtime';
import { loadSidecar } from '../src/sidecar';
import type { GuidedSidecar } from '../src/types';
import { SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const part = (o: RouteOutline, title: string) => o.parts.find((p) => p.title === title)!;
const groupsOf = (o: RouteOutline, title: string): OutlineGroup[] => part(o, title).items.flatMap((it) => (it.kind === 'group' ? [it.group] : []));
const linesOf = (o: RouteOutline, title: string): OutlineLine[] => part(o, title).items.flatMap((it) => (it.kind === 'line' ? [it.line] : []));
const allLines = (o: RouteOutline): OutlineLine[] => o.parts.flatMap((p) => p.items.flatMap((it) => (it.kind === 'group' ? it.group.lines : [it.line])));

/** Two designs, each with its checks, then the comparison. */
const LOOP = [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'met', 'met', 'met', 'email', 'none', 'met', 'met', 'met', 'done'];

describe('the route outline of a guided wizard', () => {
  it('has one part for each stage, in the order of the questions', () => {
    expect(outlineParts(reportSidecar())).toEqual([
      { title: 'Scope', stages: ['Scope'] },
      { title: 'Handover', stages: ['Handover'] },
      { title: 'Requirements', stages: ['Requirements'] },
      { title: 'Designs', stages: ['Designs'] },
      { title: 'Comparison', stages: ['Comparison'] },
    ]);
  });

  it('puts a stage that only writes to designs into the part that adds the designs', () => {
    const s = reportSidecar();
    // without own parts: the outline makes them
    delete s.navigation;
    s.questions['report-checks'].stage = 'Checks';
    s.questions['gate-feasibility'].stage = 'Checks';
    expect(outlineParts(s).map((p) => p.stages)).toEqual([['Scope'], ['Handover'], ['Requirements'], ['Designs', 'Checks'], ['Comparison']]);
  });

  it('shows the first question as the line that is now, and the other parts as later', () => {
    const o = routeOutline(reportWizard());
    expect(o.here).toEqual({ part: 'Scope', group: null });
    expect(o.parts.map((p) => p.state)).toEqual(['now', 'later', 'later', 'later', 'later']);
    expect(linesOf(o, 'Scope')).toEqual([{ index: null, label: 'Schedule', answer: '', state: 'now' }]);
    expect(o.answers).toBe(0);
  });

  it('shows each design of a loop as a group with its answers and its open checks', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'met']);
    const o = routeOutline(w);
    expect(o.here).toEqual({ part: 'Designs', group: 'c1' });
    expect(o.parts.map((p) => p.state)).toEqual(['done', 'done', 'done', 'now', 'later']);
    expect(part(o, 'Designs').moreCanFollow).toBe(true);
    const [c1] = groupsOf(o, 'Designs');
    expect(c1.state).toBe('now');
    expect(c1.status).toBe('In progress');
    expect(c1.answers).toBe(4);
    expect(c1.lines.map((l) => [l.label, l.state, l.gate?.state ?? null])).toEqual([
      ['Design', 'done', null],
      ['Extra checks', 'done', null],
      ['Required columns', 'done', 'met'],
      ['Delivery window', 'done', 'met'],
      ['Access control', 'now', 'waiting'],
      ['Archive copy', 'later', 'waiting'],
    ]);
  });

  it('has one line for each answer, and the designs in the order they were added', () => {
    const w = reportWizard();
    answerAll(w, LOOP);
    const o = routeOutline(w);
    expect(allLines(o).filter((l) => l.index !== null).map((l) => l.index).sort((a, b) => a! - b!)).toEqual(w.events.map((_, i) => i));
    expect(groupsOf(o, 'Designs').map((g) => [g.id, g.state, g.answers])).toEqual([
      ['c1', 'done', 6],
      ['c2', 'done', 5],
    ]);
    expect(part(o, 'Designs').items.at(-1)).toMatchObject({ kind: 'line', line: { answer: 'No further designs', state: 'done' } });
    expect(o.here).toEqual({ part: 'Comparison', group: null });
    expect(part(o, 'Designs').moreCanFollow).toBe(false);
  });

  it('marks the answers after the page as kept after Back', () => {
    const w = reportWizard();
    answerAll(w, LOOP);
    w.goTo(7);
    const o = routeOutline(w);
    expect(o.answers).toBe(7);
    const lines = allLines(o).filter((l) => l.index !== null);
    expect(lines.filter((l) => l.state === 'done').map((l) => l.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(lines.find((l) => l.index === 7)!.state).toBe('now');
    expect(lines.filter((l) => l.state === 'kept')).toHaveLength(w.events.length - 8);
    expect(groupsOf(o, 'Designs').map((g) => g.state)).toEqual(['now', 'kept']);
    expect(part(o, 'Comparison').state).toBe('later');
  });

  it('has no place on the result page, and all parts are done', () => {
    const w = reportWizard();
    answerAll(w, [...LOOP, 'c2']);
    const o = routeOutline(w);
    expect(o.here).toBeNull();
    expect(o.parts.every((p) => p.state === 'done')).toBe(true);
    expect(o.answers).toBe(w.events.length);
  });

  it('marks the parts that the route did not need as skipped', () => {
    const file = (name: string) => readFileSync(fileURLToPath(new URL(`../../../examples/psd2-sca-exemptions/${name}`, import.meta.url)), 'utf8');
    const example = loadSidecar(file('psd2-sca-exemptions.wizard.yaml')).sidecar as GuidedSidecar;
    const partsOf = (s: GuidedSidecar) => {
      const w = createGuidedWizard(s, createGuidedEvaluator(api, file('psd2-sca-exemptions.dmn'), s));
      // The first option of each question: a contactless card payment to a trusted beneficiary.
      for (let i = 0; i < 30 && !w.atResult; i++) {
        const q = w.current!.result.question!;
        const first = w.current!.options[0].id;
        answerAll(w, [s.questions[q.key].control === 'single' ? first : [first]]);
      }
      expect(w.events).toHaveLength(7);
      return routeOutline(w).parts.map((p) => [p.title, p.state]);
    };
    // the parts of the example (navigation.parts join some stages)
    expect(partsOf(example)).toEqual([
      ['The action', 'done'],
      ['Access to account information', 'skipped'],
      ['The provider', 'done'],
      ['The payment', 'done'],
      ['Transaction risk analysis', 'skipped'],
    ]);
    // without navigation: one part for each stage
    const { navigation: _, ...plain } = example;
    expect(partsOf(plain)).toEqual([
      ['Action', 'done'],
      ['Account information', 'skipped'],
      ['Provider', 'done'],
      ['Payment', 'done'],
      ['Limits', 'skipped'],
      ['Payer and payee', 'skipped'],
      ['Risk analysis', 'skipped'],
    ]);
  });
});
