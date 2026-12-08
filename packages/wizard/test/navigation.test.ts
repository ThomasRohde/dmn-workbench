import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { routeOutline } from '../src/outline';
import { createGuidedEvaluator, readGuidedResult } from '../src/runtime';
import { guidedRecord } from '../src/record';
import { loadSidecar, validateWizard } from '../src/sidecar';
import type { GuidedSidecar } from '../src/types';
import { questionView } from '../src/view';
import { LOAN_YAML, REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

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

  it('takes each style of a guided wizard', () => {
    for (const style of ['board', 'band', 'outline', 'none']) expect(problemsOf({ style }), style).toEqual([]);
  });

  it('refuses a style or a progress that a guided wizard does not have', () => {
    expect(problemsOf({ style: 'steps' })).toEqual([['navigation.style', '"steps" is not a style of a guided wizard. Use board, band, outline, none.']]);
    expect(problemsOf({ progress: 'steps' })).toEqual([['navigation.progress', '"steps" is not a progress of a guided wizard. Use parts, answers, model, none.']]);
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

  it('needs a title of its own for each part', () => {
    expect(problemsOf({ parts: [{ title: 'A', stages: ['Scope', 'Handover', 'Requirements'] }, { title: 'A', stages: ['Designs', 'Comparison'] }] })).toEqual([
      ['navigation.parts[1].title', 'The title "A" is already the title of another part. Give each part its own title.'],
    ]);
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

describe('progress from the model', () => {
  const first = () => {
    const s = reportSidecar();
    return { s, value: createGuidedEvaluator(api, REPORT_DMN, s)(s.replay.initial as Parameters<ReturnType<typeof createGuidedEvaluator>>[0]).value as Record<string, unknown> };
  };

  it('is optional: without it the result has progress null', () => {
    const { s, value } = first();
    expect(readGuidedResult(value, s).result!.progress).toBeNull();
    expect(readGuidedResult({ ...value, progress: null }, s).result!.progress).toBeNull();
  });

  it('reads progress.remaining as a whole number of 0 or more', () => {
    const { s, value } = first();
    expect(readGuidedResult({ ...value, progress: { remaining: 9 } }, s).result!.progress).toEqual({ remaining: 9 });
    expect(readGuidedResult({ ...value, progress: { remaining: '4' } }, s).result!.progress).toEqual({ remaining: 4 });
    expect(readGuidedResult({ ...value, progress: { remaining: 2.6 } }, s).result!.progress).toEqual({ remaining: 3 });
    for (const bad of [5, { remaining: -1 }, { remaining: 'many' }, { left: 3 }]) {
      expect(readGuidedResult({ ...value, progress: bad }, s).problem).toMatch(/"progress" must be a context with "remaining"/);
    }
  });

  it('is a progress that navigation can name', () => {
    expect(problemsOf({ progress: 'model' })).toEqual([]);
  });
});

describe('navigation in a form sidecar', () => {
  const form = (navigation: unknown) => loadSidecar(`${LOAN_YAML}\nnavigation: ${JSON.stringify(navigation)}\n`).problems.map((p) => [p.severity, p.path, p.message]);

  it('takes each style of a form, and can leave out "Step 2 of 3"', () => {
    expect(form({ style: 'none', progress: 'none' })).toEqual([]);
    for (const style of ['tabs', 'columns', 'overview', 'outline']) expect(form({ style, progress: 'steps' }), style).toEqual([]);
  });

  it('says that steps is now tabs', () => {
    expect(form({ style: 'steps' })).toEqual([['error', 'navigation.style', '"steps" is now "tabs": the steps as tabs above the card, with what was entered. Use tabs (the default), columns, overview, outline or none.']]);
  });

  it('warns about columns in a form with 8 steps or more', () => {
    /** A model with n text inputs and one decision that uses all of them; the form has one step for each input. */
    const columnsCheck = (n: number) => {
      const names = Array.from({ length: n }, (_, i) => `Input ${i + 1}`);
      const xml = `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="m" namespace="n">
        ${names.map((name, i) => `<inputData id="i${i}" name="${name}"><variable name="${name}" typeRef="string"/></inputData>`).join('')}
        <decision id="d" name="All"><variable name="All"/>
          ${names.map((_, i) => `<informationRequirement><requiredInput href="#i${i}"/></informationRequirement>`).join('')}
          <literalExpression><text>${names.join(' + ')}</text></literalExpression></decision></definitions>`;
      const sidecarText = stringify({ schemaVersion: 1, mode: 'form', title: 'Many steps', model: { decision: 'All' }, navigation: { style: 'columns' }, steps: names.map((input) => ({ input })) });
      return validateWizard({ sidecarText, xml, fileName: 'many.dmn' }, api).problems.filter((p) => p.path === 'navigation.style').map((p) => [p.severity, p.message]);
    };
    expect(columnsCheck(7)).toEqual([]);
    expect(columnsCheck(8)).toEqual([
      ['warning', 'The form has 8 steps. With columns, most of them are thin bars. Use tabs or outline for a form with 8 steps or more.'],
    ]);
  });

  it('refuses another style, a progress of a guided wizard, and parts', () => {
    expect(form({ style: 'map', progress: 'answers', parts: [] }).sort()).toEqual([
      ['error', 'navigation.progress', '"answers" is not a progress of a form. Use steps or none.'],
      ['error', 'navigation.style', '"map" is not a style of a form. Use tabs, columns, overview, outline, none.'],
      ['warning', 'navigation.parts', expect.stringMatching(/not a known key/)],
    ]);
  });
});
