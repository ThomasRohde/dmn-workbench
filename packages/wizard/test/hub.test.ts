import { describe, expect, it } from 'vitest';
import { routeOutline } from '../src/outline';
import { validateWizard } from '../src/sidecar';
import { REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const messages = (yaml: string) => validateWizard({ sidecarText: yaml, xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api).problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
/** Two designs with five answers each (file export, email), then the hub again. */
const TWO_DESIGNS = [...SCOPE, 'file', 'none', 'met', 'met', 'met', 'email', 'none', 'met', 'met', 'met'];

describe('the hub of the designs (repeat.display: hub)', () => {
  it('the report example has the hub on the part that adds the designs, and the outline is as before', () => {
    const s = reportSidecar();
    expect(s.navigation?.parts?.find((p) => p.repeat)).toEqual({ title: 'Designs', stages: ['Designs'], repeat: { display: 'hub' } });
    const w = reportWizard(s);
    answerAll(w, TWO_DESIGNS);
    expect(w.current!.result.question!.key).toBe('delivery-design');
    const designs = routeOutline(w).parts.find((p) => p.title === 'Designs')!;
    expect(designs.items.flatMap((i) => (i.kind === 'group' ? [[i.group.id, i.group.state, i.group.answers]] : []))).toEqual([
      ['c1', 'done', 5],
      ['c2', 'done', 5],
    ]);
  });

  it('says how many later answers a changed answer removes; the same answer removes none', () => {
    const w = reportWizard();
    answerAll(w, TWO_DESIGNS);
    const all = w.events.length;
    // back to the answer that added the first design
    w.goTo(SCOPE.length);
    expect(w.current!.result.question!.key).toBe('delivery-design');
    expect(w.removes('file')).toBe(0);
    expect(w.removes('dashboard')).toBe(all - SCOPE.length - 1);
    expect(w.removes('no-such-option')).toBe(0);
    // at the end there is nothing later to remove
    w.goTo(all);
    expect(w.removes('done')).toBe(0);
    // removes changes nothing
    expect(w.events.length).toBe(all);
  });

  it('the check knows the values of repeat.display', () => {
    const withDisplay = (value: string) => REPORT_YAML.replace('repeat: {display: hub}', `repeat: {display: ${value}}`);
    expect(messages(REPORT_YAML)).toEqual([]);
    expect(messages(withDisplay('outline'))).toEqual([]);
    expect(messages(withDisplay('cards'))).toContain('error navigation.parts[3].repeat.display: "cards" is not a display of the designs. Use outline or hub.');
  });
});
