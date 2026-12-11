/**
 * The theme of `look`: the contrast check, the classes and the CSS variables for the root element,
 * the page style of the built file, and the check of the sidecar keys. The look in a browser is in
 * the browser test.
 */
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { validateWizard } from '../src/sidecar';
import { buildWizardHtml } from '../src/compile';
import { accentProblem, buttonsOf, contrast, layoutOf, lookClasses, pageCss, parseHex, themeVariables } from '../src/theme';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api } from './helpers';

const WHITE = [255, 255, 255] as [number, number, number];
const DARK_PAPER = parseHex('#16252F')!;

const form = (look: unknown) => {
  const data = parse(LOAN_YAML);
  data.look = look;
  return validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
};
const guided = (look: unknown) => {
  const data = parse(REPORT_YAML);
  data.look = look;
  return validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api);
};
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);

describe('colours', () => {
  it('reads #RGB and #RRGGBB, and nothing else', () => {
    expect(parseHex('#0077a4')).toEqual([0, 119, 164]);
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    for (const t of ['0077A4', '#0077A', 'blue', '#0077A4FF', 'rgb(0,0,0)']) expect(parseHex(t), t).toBeNull();
  });

  it('gives the WCAG contrast ratio', () => {
    expect(contrast([0, 0, 0], WHITE)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, WHITE)).toBe(1);
    expect(contrast(parseHex('#767676')!, WHITE)).toBeCloseTo(4.54, 2);
  });

  it('refuses an accent that white text cannot be read on, and a text that is not a colour', () => {
    expect(accentProblem('#0077A4')).toBeNull();
    expect(accentProblem('#767676')).toBeNull();
    // 4.478 to 1: just too light, and the message does not round it up to 4.5
    expect(accentProblem('#777777')).toBe('The accent #777777 is too light: white text on it has a contrast of 4.47 to 1, and it must be 4.5 to 1 or more. Use a darker colour.');
    expect(accentProblem('#7FD3F5')).toMatch(/too light: white text on it has a contrast of 1\.6\d to 1/);
    expect(accentProblem('teal')).toBe('"teal" is not a colour. Write it as #RRGGBB or #RGB, for example "#0077A4", in quotes.');
  });
});

describe('the classes and the variables of the root element', () => {
  it('has no class and no variable without a theme', () => {
    expect(lookClasses(undefined)).toEqual([]);
    expect(lookClasses({ help: 'tips' })).toEqual([]);
    expect(themeVariables(undefined)).toEqual({});
    expect(themeVariables({ theme: {} })).toEqual({});
  });

  it('gives a class for dark, auto, the white surface, compact and single fields', () => {
    expect(lookClasses({ theme: { mode: 'light' } })).toEqual([]);
    expect(lookClasses({ theme: { mode: 'dark' } })).toEqual(['wz-dark']);
    expect(lookClasses({ theme: { mode: 'auto', surface: 'white' }, density: 'compact' })).toEqual(['wz-auto', 'wz-surface-white', 'wz-compact']);
    expect(lookClasses({ theme: { surface: 'sand' }, density: 'comfortable' })).toEqual([]);
    expect(lookClasses({ fields: 'single' })).toEqual(['wz-fields-single']);
    expect(lookClasses({ fields: 'columns' })).toEqual([]);
  });

  it('puts the buttons of the result page in the bar, unless look.buttons says top or end', () => {
    expect(buttonsOf(undefined)).toBe('bar');
    expect(buttonsOf({ buttons: 'top' })).toBe('top');
    expect(buttonsOf({ buttons: 'end' })).toBe('end');
    expect(buttonsOf({ buttons: 'side' as never })).toBe('bar');
  });

  it('gives a class for the layouts focus, document and conversation, and none for card or a layout it does not know', () => {
    expect(lookClasses({ layout: 'focus' })).toEqual(['wz-layout-focus']);
    expect(lookClasses({ layout: 'document', density: 'compact' })).toEqual(['wz-layout-document', 'wz-compact']);
    expect(lookClasses({ layout: 'conversation' })).toEqual(['wz-layout-conversation']);
    expect(lookClasses({ layout: 'card' })).toEqual([]);
    expect(lookClasses({ layout: 'chat' as never })).toEqual([]);
    expect(layoutOf(undefined)).toBe('card');
    expect(layoutOf({ layout: 'chat' as never })).toBe('card');
    expect(layoutOf({ layout: 'conversation' })).toBe('conversation');
    expect(layoutOf({ layout: 'document' })).toBe('document');
  });

  it('makes the tints of an accent, and a dark mode text colour that is easy to read', () => {
    for (const accent of ['#0077A4', '#2E7D4F', '#6B2C91', '#003755', '#C8102E', '#767676', '#000000']) {
      const v = themeVariables({ theme: { accent } });
      expect(v['--wz-a-700'], accent).toBe(accent.toUpperCase());
      expect(Object.keys(v).sort()).toEqual(['--wz-a-100', '--wz-a-50', '--wz-a-500', '--wz-a-700', '--wz-a-800', '--wz-a-dark-100', '--wz-a-dark-50', '--wz-a-dark-text', '--wz-a-progress']);
      // the darker shade is darker, the tints are lighter
      expect(contrast(parseHex(v['--wz-a-800']!)!, WHITE), accent).toBeGreaterThanOrEqual(contrast(parseHex(accent)!, WHITE));
      expect(contrast(parseHex(v['--wz-a-50']!)!, WHITE), accent).toBeLessThan(1.3);
      // the accent as text on a dark card
      expect(contrast(parseHex(v['--wz-a-dark-text']!)!, DARK_PAPER), accent).toBeGreaterThanOrEqual(4.5);
    }
    expect(themeVariables({ theme: { accent: '#0077a4' } })['--wz-a-800']).toBe('#005F83');
  });

  it('leaves out a value that the check refuses', () => {
    expect(themeVariables({ theme: { accent: '#7FD3F5', corners: 40, font: ['Bad"Font'] } })).toEqual({});
    expect(themeVariables({ theme: { corners: 2.5 } })).toEqual({});
  });

  it('gives the corners of the card, the boxes and the fields', () => {
    expect(themeVariables({ theme: { corners: 0 } })).toEqual({ '--wz-r-card': '0px', '--wz-r-box': '0px', '--wz-r-ctl': '0px' });
    expect(themeVariables({ theme: { corners: 16 } })).toEqual({ '--wz-r-card': '16px', '--wz-r-box': '12px', '--wz-r-ctl': '8px' });
    expect(themeVariables({ theme: { corners: 3 } })).toEqual({ '--wz-r-card': '3px', '--wz-r-box': '2px', '--wz-r-ctl': '2px' });
  });

  it('puts the font names before the default fonts', () => {
    expect(themeVariables({ theme: { font: 'Segoe UI' } })['--wz-font']).toMatch(/^"Segoe UI", "Inter", system-ui, /);
    expect(themeVariables({ theme: { font: ['IBM Plex Sans', 'Arial'] } })['--wz-font']).toMatch(/^"IBM Plex Sans", "Arial", "Inter", /);
    expect(themeVariables({ theme: { font: 'IBM Plex Sans, Arial' } })['--wz-font']).toMatch(/^"IBM Plex Sans", "Arial", "Inter", /);
  });
});

describe('the page of the built file', () => {
  it('follows the surface and the mode', () => {
    expect(pageCss(undefined)).toBe('');
    expect(pageCss({ theme: { surface: 'white' } })).toBe('html,body{background:#fff}');
    // only on a screen: a printed record is light on the whole page
    expect(pageCss({ theme: { mode: 'dark' } })).toBe('@media screen{html,body{background:#0E1A22;color-scheme:dark}}');
    expect(pageCss({ theme: { mode: 'dark', surface: 'white' } })).toBe('@media screen{html,body{background:#16252F;color-scheme:dark}}');
    expect(pageCss({ theme: { mode: 'auto' } })).toBe('@media screen and (prefers-color-scheme:dark){html,body{background:#0E1A22;color-scheme:dark}}');
  });

  it('is in the style element, and the content security policy has the hash of the full style', async () => {
    const { createHash } = await import('node:crypto');
    const data = parse(LOAN_YAML);
    data.look = { theme: { mode: 'dark', accent: '#6B2C91' } };
    const html = buildWizardHtml({ mode: 'form', sidecar: data, dmnXml: LOAN_DMN, meta: {} }, { engineIife: 'var DmnEngine={};', runtimeJs: '/* runtime */' });
    const css = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;
    expect(css).toContain('@media screen{html,body{background:#0E1A22;color-scheme:dark}}');
    const hash = createHash('sha256').update(css, 'utf8').digest('base64');
    expect(html).toContain(`style-src 'sha256-${hash}'`);
    // the accent is not in the style: the page sets it on the root element when it starts
    expect(css).not.toContain('#6B2C91');
  });
});

describe('the check of look.theme and look.density', () => {
  it('accepts every correct value', () => {
    const look = { density: 'compact', theme: { mode: 'auto', accent: '#2E7D4F', surface: 'white', corners: 12, font: ['Segoe UI', 'Arial'] } };
    expect(issues(form(look))).toEqual([]);
    expect(issues(guided(look))).toEqual([]);
    expect(issues(form({ density: 'comfortable', theme: { mode: 'light', surface: 'sand', corners: 0, font: 'Inter' } }))).toEqual([]);
  });

  it('refuses wrong values with a reason', () => {
    expect(issues(form({ density: 'tight' }))).toEqual(['error look.density: "tight" is not a density. Use comfortable or compact.']);
    expect(issues(form({ theme: { mode: 'night' } }))).toEqual(['error look.theme.mode: "night" is not a mode. Use light, dark or auto.']);
    expect(issues(form({ theme: { surface: 'grey' } }))).toEqual(['error look.theme.surface: "grey" is not a surface. Use sand or white.']);
    expect(issues(form({ theme: { accent: '#7FD3F5' } }))).toEqual([expect.stringMatching(/^error look\.theme\.accent: The accent #7FD3F5 is too light/)]);
    expect(issues(form({ theme: { accent: 'blue' } }))).toEqual([expect.stringMatching(/^error look\.theme\.accent: "blue" is not a colour/)]);
    expect(issues(form({ theme: { corners: 20 } }))).toEqual(['error look.theme.corners: "corners" must be a whole number of pixels from 0 to 16, but it is the number 20.']);
    expect(issues(form({ theme: { corners: '8px' } }))).toEqual([expect.stringMatching(/^error look\.theme\.corners: .* but it is the text "8px"\.$/)]);
    expect(issues(form({ theme: { font: ['Inter', 'Comic";x'] } }))).toEqual([expect.stringMatching(/^error look\.theme\.font\[1\]: "Comic";x" is not a font name/)]);
    expect(issues(form({ theme: { font: [] } }))).toEqual(['error look.theme.font: "font" is an empty list. Give one or more font names, or remove the key.']);
    expect(issues(form({ theme: { font: 'Inter, Segoe UI' } }))).toEqual([]);
    expect(issues(form({ theme: { font: 'Inter,,Arial' } }))).toEqual(['error look.theme.font: A font name is empty. Remove the extra comma, or write a name.']);
    expect(issues(form({ theme: { font: ['Inter', 3] } }))).toEqual(['error look.theme.font[1]: A font name must be a text, but it is the number 3.']);
    expect(issues(form({ theme: { font: 'Inter; color: red' } }))).toEqual([expect.stringMatching(/^error look\.theme\.font: "Inter; color: red" is not a font name/)]);
    expect(issues(form({ theme: 'dark' })).map((i) => i.split(':')[0])).toEqual(['error look.theme']);
    expect(issues(form({ theme: { colour: 'red' } }))).toEqual([expect.stringMatching(/^warning look\.theme\.colour: /)]);
  });

  it('says why an accent without quotes is empty', () => {
    const text = LOAN_YAML + '\nlook:\n  theme:\n    accent: #0077A4\n';
    const r = validateWizard({ sidecarText: text, xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api);
    expect(issues(r)).toEqual(['error look.theme.accent: The accent is empty. In YAML, "#" starts a comment: put the colour in quotes, for example accent: "#0077A4".']);
    expect(r.problems[0]!.line).toBeGreaterThan(1);
  });
});
