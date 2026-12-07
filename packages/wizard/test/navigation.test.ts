import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { routeOutline } from '../src/outline';
import { guidedRecord } from '../src/record';
import { loadSidecar } from '../src/sidecar';
import type { GuidedSidecar } from '../src/types';
import { questionView } from '../src/view';
import { REPORT_YAML, SCOPE, answerAll, reportWizard } from './helpers';

const NAVIGATION = {
  progress: 'answers',
  parts: [
    { title: 'About the report', stages: ['Scope', 'Handover', 'Requirements'] },
    { title: 'Designs', stages: ['Designs'], repeat: { title: '{kind}' } },
    { title: 'Your choice', stages: ['Comparison'] },
  ],
};
const load = (edit: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  edit(data);
  return loadSidecar(stringify(data));
};
const problemsOf = (navigation: unknown, severity: 'error' | 'warning' = 'error') =>
  load((d) => (d.navigation = navigation)).problems.filter((p) => p.severity === severity).map((p) => [p.path, p.message]);

describe('navigation in a guided sidecar', () => {
  it('is optional, and a full navigation gives no problem', () => {
    const loaded = load((d) => (d.navigation = NAVIGATION));
    expect(loaded.problems).toEqual([]);
    expect((loaded.sidecar as GuidedSidecar).navigation).toEqual(NAVIGATION);
  });

  it('refuses a style or a progress that a guided wizard does not have', () => {
    expect(problemsOf({ style: 'steps' })).toEqual([['navigation.style', '"steps" is not a style of a guided wizard. Use outline or none.']]);
    expect(problemsOf({ progress: 'model' })).toEqual([['navigation.progress', '"model" is not a progress of a guided wizard. Use parts, answers, none.']]);
  });

  it('needs each stage in exactly one part', () => {
    const parts = (list: unknown[]) => problemsOf({ parts: list }).map(([path, message]) => `${path}: ${message}`);
    expect(parts([{ title: 'All', stages: ['Scope', 'Handover', 'Requirements', 'Designs', 'Comparison', 'Payment'] }])).toEqual([
      expect.stringMatching(/^navigation\.parts\[0\]\.stages\[5\]: "Payment" is not a stage of a question/),
    ]);
    expect(parts([{ title: 'A', stages: ['Scope', 'Handover', 'Requirements'] }, { title: 'B', stages: ['Scope', 'Designs', 'Comparison'] }])).toEqual([
      'navigation.parts[1].stages[0]: The stage "Scope" is already in the part "A". A stage can be in one part only.',
    ]);
    expect(parts([{ title: 'A', stages: ['Scope', 'Handover', 'Requirements', 'Designs'] }])).toEqual([
      'navigation.parts: The stage "Comparison" is in no part. Add it to the "stages" of a part.',
    ]);
    expect(parts([])).toEqual([expect.stringMatching(/^navigation\.parts: "parts" must be a list with at least one part/)]);
    expect(parts([{ stages: ['Scope', 'Handover', 'Requirements', 'Designs', 'Comparison'] }])).toEqual([expect.stringMatching(/^navigation\.parts\[0\]\.title: /)]);
  });

  it('allows one repeat, on the part that adds the designs, with only {kind} and {id}', () => {
    const stages = ['Scope', 'Handover', 'Requirements', 'Designs', 'Comparison'];
    expect(problemsOf({ parts: [{ title: 'A', stages: stages.slice(0, 4), repeat: {} }, { title: 'B', stages: ['Comparison'], repeat: {} }] })).toEqual([
      ['navigation.parts', 'Only one part can have "repeat": the designs are one loop.'],
    ]);
    expect(problemsOf({ parts: [{ title: 'A', stages: ['Scope'], repeat: { title: '{name}' } }, { title: 'B', stages: stages.slice(1) }] }, 'warning')).toEqual([
      ['navigation.parts[0].repeat', expect.stringMatching(/^No question of the part "A" adds a design/)],
      ['navigation.parts[0].repeat.title', '"{name}" is not filled in: the title of a design can use only {kind} and {id}.'],
    ]);
  });
});

describe('a guided wizard with navigation', () => {
  const wizard = () => reportWizard(load((d) => (d.navigation = NAVIGATION)).sidecar as GuidedSidecar);

  it('has the parts of navigation in the outline, and the designs in the part with repeat', () => {
    const w = wizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met']);
    const o = routeOutline(w);
    expect(o.parts.map((p) => [p.title, p.state, p.answers])).toEqual([
      ['About the report', 'done', 5],
      ['Designs', 'now', 3],
      ['Your choice', 'later', 0],
    ]);
    expect(o.here).toEqual({ part: 'Designs', group: 'c1' });
    expect(o.parts[1].items).toMatchObject([{ kind: 'group', group: { id: 'c1', label: 'File export' } }]);
  });

  it('names a design by the title of repeat: on the page, in the question title and in the record', () => {
    const w = wizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY']]);
    const v = questionView(w.sidecar, w.current!, w.previousAnswer);
    expect(v.title).toBe('Can the File export meet the check “Required columns”?');
    expect(v.designLabel).toBe('File export');
    answerAll(w, ['met', 'met', 'met', 'met', 'done']);
    expect(guidedRecord(w, { meta: { generator: 'test' } as any, date: new Date('2026-12-07T12:00:00Z') })).toContain('### File export\n');
  });
});
