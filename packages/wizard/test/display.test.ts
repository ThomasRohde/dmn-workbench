/**
 * The key `display` of a guided question and of a form field, and the key `icon` of a choice: which
 * display fits which choices, what the view and the form plan give, and the check. The page itself is in
 * the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { validateWizard } from '../src/sidecar';
import { choiceDisplay, displayMisfit } from '../src/choices';
import { ICONS, ICON_NAMES, isIconName } from '../src/icons';
import { buildFormPlan } from '../src/form';
import { questionView } from '../src/view';
import type { FormSidecar } from '../src/types';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, SCOPE, answerAll, api, reportSidecar, reportWizard } from './helpers';

const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
const guided = (change: (data: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  change(data);
  return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
};
/** The loan sample without the descriptions of its choices: the tests below give their own. */
const loanData = () => {
  const data = parse(LOAN_YAML);
  for (const choice of Object.values(data.steps[1].fields.employment.choices)) if (choice && typeof choice === 'object') delete (choice as { description?: string }).description;
  return data;
};
const form = (change: (data: Record<string, any>) => void) => {
  const data = loanData();
  change(data);
  return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
};
const employment = (data: Record<string, any>) => data.steps[1].fields.employment;

describe('which display fits', () => {
  const labels = (n: number, word = 'Choice') => Array.from({ length: n }, (_, i) => `${word} ${i + 1}`);
  it('list, cards and chips fit any choices', () => {
    for (const d of ['list', 'cards', 'chips'] as const) for (const n of [1, 2, 12]) expect(displayMisfit(d, { labels: labels(n) }), `${d} ${n}`).toBeNull();
    expect(displayMisfit('chips', { labels: labels(9), multiple: true })).toBeNull();
  });
  it('tiles: 2 to 8 choices', () => {
    expect(displayMisfit('tiles', { labels: labels(8) })).toBeNull();
    expect(displayMisfit('tiles', { labels: labels(9) })).toBe('Tiles are for 2 to 8 choices, and there are 9.');
    expect(displayMisfit('tiles', { labels: labels(1) })).toBe('Tiles are for 2 to 8 choices, and there are 1.');
  });
  it('segments: 2 to 4 short choices, one answer', () => {
    expect(displayMisfit('segments', { labels: ['Yes', 'No', 'Not sure yet'] })).toBeNull();
    expect(displayMisfit('segments', { labels: labels(5) })).toBe('Segments are for 2 to 4 choices, and there are 5.');
    expect(displayMisfit('segments', { labels: ['Yes', 'No, nobody is on a roster yet'] })).toBe('Segments are for short labels (24 characters or fewer), and "No, nobody is on a roster yet" is longer.');
    expect(displayMisfit('segments', { labels: ['A', 'B'], multiple: true })).toBe('Segments are for one answer only.');
  });
  it('dropdown: one answer', () => {
    expect(displayMisfit('dropdown', { labels: labels(30) })).toBeNull();
    expect(displayMisfit('dropdown', { labels: labels(3), multiple: true })).toBe('A dropdown is for one answer only.');
  });
  it('falls back to list', () => {
    expect(choiceDisplay('tiles', { labels: labels(3) })).toBe('tiles');
    expect(choiceDisplay('tiles', { labels: labels(9) })).toBe('list');
    expect(choiceDisplay('carousel', { labels: labels(3) })).toBe('list');
    expect(choiceDisplay(undefined, { labels: labels(3) })).toBe('list');
  });
});

describe('the icons', () => {
  it('has more than 50 icons for choices, each one path in the 16 by 16 box', () => {
    expect(ICON_NAMES.length).toBeGreaterThan(70);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
    expect(ICON_NAMES.slice(0, 3)).toEqual(['person', 'team', 'id-card']);
    for (const name of ICON_NAMES) {
      expect(name, name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(ICONS[name], name).toMatch(/^M[0-9MLHVCSQTAZmlhvcsqtaz .,-]+$/);
      // every number is inside the box
      for (const n of ICONS[name]!.match(/\d*\.?\d+/g)!) expect(Number(n), `${name} ${n}`).toBeLessThanOrEqual(16);
    }
  });
  it('knows its names, and nothing from the prototype', () => {
    expect(isIconName('globe')).toBe(true);
    expect(isIconName('chevron')).toBe(true);
    expect(isIconName('Globe')).toBe(false);
    expect(isIconName('constructor')).toBe(false);
    expect(isIconName('__proto__')).toBe(false);
  });
});

describe('display in guided mode', () => {
  it('the view has the display, with the icons of the choices', () => {
    const sidecar = reportSidecar();
    sidecar.questions['schedule-needed']!.display = 'segments';
    const wizard = reportWizard(sidecar);
    expect(questionView(sidecar, wizard.current!).display).toBe('segments');
    sidecar.questions['report-audience']!.display = 'tiles';
    (sidecar.questions['report-audience']!.choices!.external as { icon?: string }).icon = 'globe';
    answerAll(wizard, ['yes']);
    const v = questionView(sidecar, wizard.current!);
    expect(v.display).toBe('tiles');
    // "internal" has its icon in the example; "unknown" has none
    expect(v.options.map((o) => o.icon)).toEqual(['team', 'globe', undefined]);
  });

  it('with more answers, the display is for the options of the model', () => {
    const sidecar = reportSidecar();
    sidecar.questions['report-checks']!.display = 'chips';
    const wizard = reportWizard(sidecar);
    answerAll(wizard, [...SCOPE, 'file']);
    expect(wizard.current!.result.question!.key).toBe('report-checks');
    expect(questionView(sidecar, wizard.current!).display).toBe('chips');
    sidecar.questions['report-checks']!.display = 'segments';
    expect(questionView(sidecar, wizard.current!).display).toBe('list');
  });

  it('the check accepts each display and an icon', () => {
    expect(issues(guided((d) => {
      d.questions['schedule-needed'].display = 'segments';
      d.questions['report-audience'].display = 'cards';
      d.questions['report-audience'].choices.external.icon = 'globe';
      d.questions['handover-owner'].display = 'tiles';
      d.questions['personal-data'].display = 'chips';
      d.questions['failure-cover'].display = 'dropdown';
      d.questions['delivery-design'].display = 'tiles';
      d.questions['report-checks'].display = 'chips';
    }))).toEqual([]);
  });

  it('refuses an unknown display and an unknown icon', () => {
    expect(issues(guided((d) => (d.questions['schedule-needed'].display = 'buttons')))).toEqual(['error questions.schedule-needed.display: "buttons" is not a display. Use one of: list, cards, tiles, chips, segments, dropdown.']);
    const r = issues(guided((d) => (d.questions['report-audience'].choices.external.icon = 'planet')));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^error questions\.report-audience\.choices\.external\.icon: "planet" is not a built-in icon or a picture file \(\.png, \.svg, \.jpg, \.webp or \.gif\)\. The icons are: person, team, id-card, /);
  });

  it('warns when a display does not fit, and when a short display leaves out a tip, an icon or a description', () => {
    expect(issues(guided((d) => (d.questions['failure-cover'].display = 'segments')))).toEqual([
      'warning questions.failure-cover.display: Segments are for short labels (24 characters or fewer), and "No, nobody is on a roster" is longer. The page shows the choices as a list.',
    ]);
    expect(issues(guided((d) => (d.questions['report-checks'].display = 'dropdown')))).toEqual(['warning questions.report-checks.display: A dropdown is for one answer only. The page shows the choices as a list.']);
    expect(issues(guided((d) => {
      d.questions['report-audience'].display = 'segments';
      d.questions['report-audience'].choices = { internal: { label: 'Internal', tip: 'Staff only.', icon: 'building' }, external: { label: 'External', description: 'Customers too.' } };
    }))).toEqual([
      'warning questions.report-audience.choices.internal.tip: A tip on a choice does not show with the display segments. Put the text in the tip of the question or the field, or use another display.',
      'warning questions.report-audience.choices.internal.icon: An icon does not show with the display segments. Use cards, tiles, chips or list.',
      'warning questions.report-audience.choices.external.description: A description does not show with the display segments. Use cards, tiles or list, or put the text in a tip.',
    ]);
  });
});

describe('display in form mode', () => {
  const plan = (change: (data: Record<string, any>) => void) => {
    const data = loanData();
    change(data);
    const p = buildFormPlan(api, api.parseDmn(LOAN_DMN).model!, data as FormSidecar);
    return p.inputs.flatMap((part) => part.root.children).find((f) => f.name === 'employment')!;
  };

  it('the plan has the display, the widget that goes with it, and the icons', () => {
    expect(plan(() => {}).display).toBeUndefined();
    const tiles = plan((d) => {
      employment(d).display = 'tiles';
      employment(d).choices.Employed = { label: 'Employed', icon: 'building' };
    });
    expect([tiles.display, tiles.widget]).toEqual(['tiles', 'radio']);
    expect(tiles.choices!.map((c) => c.icon)).toEqual(['building', undefined, undefined, undefined]);
    const dropdown = plan((d) => (employment(d).display = 'dropdown'));
    expect([dropdown.display, dropdown.widget]).toEqual(['dropdown', 'select']);
    // "Self-employed" is short, so segments fit the four choices
    expect(plan((d) => (employment(d).display = 'segments')).display).toBe('segments');
  });

  it('the check accepts a display and icons, and warns about widget next to it', () => {
    expect(issues(form((d) => {
      employment(d).display = 'chips';
      delete employment(d).widget;
      employment(d).choices.Retired = { label: 'Retired', icon: 'leaf' };
    }))).toEqual([]);
    expect(issues(form((d) => (employment(d).display = 'cards')))).toEqual(['warning steps[1].fields.employment.widget: "display" wins over "widget" for the choices. Remove "widget: radio".']);
  });

  it('a choice can have a description: the plan has it, and a short display leaves it out with a warning', () => {
    const cards = plan((d) => {
      employment(d).display = 'cards';
      delete employment(d).widget;
      employment(d).choices.Employed = { label: 'Employed', description: 'A contract with an employer.', icon: 'building' };
    });
    expect(cards.choices!.find((c) => c.value === 'Employed')).toEqual({ value: 'Employed', label: 'Employed', description: 'A contract with an employer.', icon: 'building' });
    expect(issues(form((d) => {
      employment(d).display = 'cards';
      delete employment(d).widget;
      employment(d).choices.Employed = { label: 'Employed', description: 'A contract with an employer.' };
    }))).toEqual([]);
    expect(issues(form((d) => {
      employment(d).display = 'segments';
      delete employment(d).widget;
      delete employment(d).choices['Self-employed'].tip;
      employment(d).choices.Employed = { label: 'Employed', description: 'A contract with an employer.' };
    }))).toEqual(['warning steps[1].fields.employment.choices.Employed.description: A description does not show with the display segments. Use cards, tiles or list, or put the text in a tip.']);
  });

  it('warns when the display is for another field, or does not show a tip', () => {
    expect(issues(form((d) => (d.steps[1].fields['monthly income'] = { display: 'tiles' })))).toEqual([
      'warning steps[1].fields.monthly income.display: "display" is for a field with allowed values to choose one from, and "monthly income" is not such a field. Remove it.',
    ]);
    expect(issues(form((d) => {
      employment(d).display = 'dropdown';
      delete employment(d).widget;
    }))).toEqual(['warning steps[1].fields.employment.choices.Self-employed.tip: A tip on a choice does not show with the display dropdown. Put the text in the tip of the question or the field, or use another display.']);
    expect(issues(form((d) => (employment(d).display = 'grid')))).toEqual([expect.stringMatching(/^error steps\[1\]\.fields\.employment\.display: "grid" is not a display\./)]);
  });
});
