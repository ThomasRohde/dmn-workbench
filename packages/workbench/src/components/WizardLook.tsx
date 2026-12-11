/**
 * The Look tab of the Wizard view: the keys of `look` as controls (with `look.buttons`, the place of the buttons of the
 * result page), and the other keys of the page: the steps or
 * the route (`navigation.style`, `navigation.progress`), the language of the built-in words (`language`) and the
 * Print button (`export.explicitActions`). Each change writes the key into the sidecar text (a value that is the
 * default removes the key), and the preview shows it a moment later, with the answers it had. The text stays the
 * one place of truth: undo, save and the check work as for a change that is typed.
 */
import { useEffect, useState } from 'preact/hooks';
import { accentProblem, contrast, languageOf, parseHex } from '@dmn-workbench/wizard';
import { looseData } from '../wizard/complete';
import { hasPrint, keyValue, lookProblem, lookValue, setKey, setLook, setPrint } from '../wizard/look-edit';

type Option = [value: string, label: string];

const LAYOUTS: Option[] = [['card', 'Card'], ['focus', 'Focus'], ['document', 'Document'], ['conversation', 'Chat']];
const LAYOUT_NOTE: Record<string, string> = {
  card: 'A card, with the route at the side on a wide screen. For most wizards.',
  focus: 'One question, large, in the middle. The route is behind a button. For phones and kiosks.',
  document: 'All parts on one long page. A part that is done folds to one line. For forms that people print.',
  conversation: 'The answers so far as a chat, and the question after them. For short guided routes.',
};
const HELP_PLACES: Option[] = [['inline', 'In the page'], ['tips', 'In tips'], ['panel', 'In a panel']];
const DENSITIES: Option[] = [['comfortable', 'Comfortable'], ['compact', 'Compact']];
const FIELD_LAYOUTS: Option[] = [['columns', 'Two in a row'], ['single', 'One in a row']];
const FIELD_LAYOUT_NOTE: Record<string, string> = {
  columns: 'Numbers, dates, yes or no, short choice lists and one-line texts are two in a row when the card is wide enough.',
  single: 'Each field has a row of its own.',
};
const MODES: Option[] = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'As the system']];
const SURFACES: Option[] = [['sand', 'Sand'], ['white', 'White']];
const LANGUAGE_NAMES: Option[] = [['en', 'English'], ['da', 'Dansk'], ['sv', 'Svenska'], ['nb', 'Norsk'], ['de', 'Deutsch']];
const PRINT: Option[] = [['off', 'No'], ['on', 'Yes']];
// look.buttons: where Back, Copy, Download, Print and Submit are on the result page
const BUTTON_PLACES: Option[] = [['bar', 'Bar at the bottom'], ['top', 'Under the result'], ['end', 'At the end']];
const BUTTON_PLACE_NOTE: Record<string, string> = {
  bar: 'The buttons are in a bar at the bottom of the window. The bar stays in view when the user scrolls.',
  top: 'The buttons are under the result, above the reasons and the details. The user sees them at once.',
  end: 'The buttons are at the end of the page, after the reasons and the details. The user scrolls to them.',
};
// navigation.style: what each layout can do with it
const FORM_STYLES: Option[] = [['tabs', 'Tabs'], ['columns', 'Columns'], ['overview', 'Overview'], ['outline', 'At the left'], ['none', 'None']];
const FORM_STYLE_NOTE: Record<string, string> = {
  tabs: 'The steps as tabs above the card. A tab that is done shows what was entered. For most forms.',
  columns: 'Each step is a column, and the card is the wide one. A step that is done shows its answers. For 3 to 6 steps where a later step uses an earlier one.',
  overview: 'All steps as tiles on a first page, done in any order. "Show the result" is on when each step is done. For steps that do not depend on one another.',
  outline: 'The steps at the left, with what was entered and the sections of the step. For long steps with sections.',
  none: 'No steps. "Your answers so far" is under the card.',
};
const FOCUS_FORM_STYLES: Option[] = [['button', 'Behind a button'], ['overview', 'Overview'], ['none', 'None']];
const DOCUMENT_STYLES: Option[] = [['page', 'All steps'], ['none', 'Up to this step']];
const GUIDED_STYLES: Option[] = [['board', 'Board'], ['band', 'Band'], ['outline', 'At the left'], ['none', 'None']];
const GUIDED_STYLE_NOTE: Record<string, string> = {
  board: 'The parts of the route as columns above the question, each with its answers. Less than 1080 pixels wide, it is the band. For most guided wizards.',
  band: 'The parts as one row above the question, and the answers of one part as chips. For short routes, and when the question must be high on the page.',
  outline: 'The route at the left, with the answers so far and the designs. For routes with many designs or the hub.',
  none: 'No route. The question is in one column.',
};
const FOCUS_GUIDED_STYLES: Option[] = [['outline', 'Behind a button'], ['none', 'None']];
/** Under the steps of the focus and document layouts: the wide styles are choices of the card layout. */
const FORM_CARD_HINT = ' Tabs, Columns and At the left are choices of the layout Card.';
const GUIDED_CARD_HINT = ' Board, Band and At the left are choices of the layout Card.';
// navigation.progress: the text above the title
const FORM_PROGRESS: Option[] = [['steps', 'Step 2 of 5'], ['none', 'None']];
const GUIDED_PROGRESS: Option[] = [['parts', 'Part'], ['answers', 'Answers so far'], ['model', 'Questions left'], ['none', 'None']];
const GUIDED_PROGRESS_NOTE: Record<string, string> = {
  parts: 'The part and the design, for example "Designs · File export (c1)".',
  answers: 'The number of answers so far, for example "3 answers so far".',
  model: 'The questions that the model expects to ask, for example "About 9 questions left". The intake decision must return progress.remaining. Without it, the text is the part.',
  none: 'No text above the question.',
};
const DEFAULT_ACCENT = '#0077A4';
const DEFAULT_CORNERS = 8;

const textOf = (v: unknown) => (typeof v === 'string' ? v : '');
const fontText = (v: unknown) => (Array.isArray(v) ? v.filter(f => typeof f === 'string').join(', ') : textOf(v));

/** A row of buttons: one of them is on. A click on a button writes its value; the first value is the default. */
function Choice({ id, label, options, value, onPick, disabled, note }: { id: string; label: string; options: Option[]; value: string | undefined; onPick: (v: string) => void; disabled?: (v: string) => string | null; note?: string | null }) {
  const current = value ?? options[0][0];
  return (
    <div class="wl-row" data-look={id}>
      <span class="wl-label" id={`wl-${id}`}>{label}</span>
      <div class="seg wl-seg" role="group" aria-labelledby={`wl-${id}`}>
        {options.map(([v, text]) => {
          const why = disabled?.(v) ?? null;
          return <button key={v} type="button" aria-pressed={current === v} data-value={v} disabled={!!why && current !== v} title={why ?? undefined} onClick={() => onPick(v)}>{text}</button>;
        })}
      </div>
      {note && <p class="wl-note">{note}</p>}
    </div>
  );
}

export function WizardLook({ text, mode, formSteps, readOnly, onEdit }: { text: string; mode: 'guided' | 'form'; formSteps?: number | null; readOnly: boolean; onEdit: (next: string, label: string, key: string) => void }) {
  const data = looseData(text);
  const problem = lookProblem(text);
  const get = (...path: string[]) => lookValue(data, path);
  const off = readOnly || !!problem;
  const write = (change: (t: string) => string, label: string, key: string) => {
    if (off) return;
    try {
      const next = change(text);
      if (next !== text) onEdit(next, `Look: ${label}`, key);
    } catch { /* lookProblem says why */ }
  };
  const set = (path: string[], value: unknown, label: string) => write(t => setLook(t, path, value), label, `look-${path.join('.')}`);
  /** A key at the top of the sidecar, for example `navigation.style` or `language`. */
  const setTop = (path: string[], value: unknown, label: string) => write(t => setKey(t, path, value), label, path.join('.'));
  /** The first option is the default: choosing it removes the key. */
  const pick = (path: string[], options: Option[], label: string) => (v: string) => set(path, v === options[0][0] ? undefined : v, label);

  const layout = textOf(get('layout')) || undefined;
  const help = textOf(get('help')) || undefined;
  const shownLayout = layout === 'conversation' && mode === 'form' ? 'card' : layout ?? 'card';

  // navigation: the steps of a form, or the route of a guided wizard. What a style does depends on the layout.
  const style = textOf(keyValue(data, ['navigation', 'style'])) || undefined;
  const progress = textOf(keyValue(data, ['navigation', 'progress'])) || undefined;
  const setStyle = (v: string | undefined) => setTop(['navigation', 'style'], v, 'steps');
  const styleRow = (() => {
    const label = mode === 'form' ? 'Steps' : 'Route outline';
    if (mode === 'form' && shownLayout === 'card') {
      const current = style ?? 'tabs';
      const many = (formSteps ?? 0) >= 8 && current === 'columns' ? ` This form has ${formSteps} steps: most columns are thin bars.` : '';
      return { label, options: FORM_STYLES, value: current, onPick: (v: string) => setStyle(v === 'tabs' ? undefined : v), note: (FORM_STYLE_NOTE[current] ?? `"${current}" is not a style.`) + many };
    }
    if (mode === 'form' && shownLayout === 'focus') {
      const current = style === 'none' || style === 'overview' ? style : 'button';
      // "Behind a button" keeps tabs, columns or outline as they are: they all show as the button in the focus layout
      return { label, options: FOCUS_FORM_STYLES, value: current, onPick: (v: string) => (v === 'button' ? (style === 'none' || style === 'overview' ? setStyle(undefined) : undefined) : setStyle(v)), note: (current === 'none' ? 'No button for the steps in the header.' : current === 'overview' ? 'All steps as tiles on a first page, done in any order. The steps are also behind a button in the header.' : 'The steps are behind a button in the header.') + FORM_CARD_HINT };
    }
    if (shownLayout === 'focus') {
      const current = style === 'none' ? 'none' : 'outline';
      return { label, options: FOCUS_GUIDED_STYLES, value: current, onPick: (v: string) => (v === 'none' ? setStyle('none') : style === 'none' ? setStyle(undefined) : undefined), note: (current === 'none' ? 'No button for the route in the header.' : 'The route is behind a button in the header.') + GUIDED_CARD_HINT };
    }
    if (mode === 'form' && shownLayout === 'document') {
      const current = style === 'none' ? 'none' : 'page';
      return { label, options: DOCUMENT_STYLES, value: current, onPick: (v: string) => setStyle(v === 'none' ? 'none' : undefined), note: (current === 'none' ? 'The page shows the steps that are done and the step that is open. The steps to come are not shown.' : 'The steps to come are a line each, under the card.') + FORM_CARD_HINT.replace('Columns and', 'Columns, Overview and') };
    }
    if (mode === 'guided' && shownLayout === 'card') {
      const current = style ?? 'board';
      return { label, options: GUIDED_STYLES, value: current, onPick: (v: string) => setStyle(v === 'board' ? undefined : v), note: GUIDED_STYLE_NOTE[current] ?? `"${current}" is not a style.` };
    }
    // guided: the document layout and the conversation layout have no route to show or hide
    const why = shownLayout === 'document' ? 'The document layout shows the route in the page.' : 'The chat layout shows the answers as a log.';
    return { label, options: GUIDED_STYLES, value: style ?? 'board', onPick: (v: string) => setStyle(v === 'board' ? undefined : v), disabled: (v: string) => (v === 'board' ? null : why), note: style ? `${why} "style" has no effect here.` : why };
  })();
  const progressOptions = mode === 'form' ? FORM_PROGRESS : GUIDED_PROGRESS;
  const progressNote = mode === 'form' ? (progress === 'none' ? 'The title of the step has no "Step 2 of 5".' : null) : GUIDED_PROGRESS_NOTE[progress ?? 'parts'] ?? `"${progress}" is not a progress text.`;

  // language: the built-in words. "da-DK" counts as "da", and "no" as "nb".
  const languageRaw = keyValue(data, ['language']);
  const language = typeof languageRaw === 'string' ? languageOf({ language: languageRaw } as never) : 'en';
  const languageNote = typeof languageRaw === 'string' && language === 'en' && !/^en\b/i.test(languageRaw.trim()) ? `"${languageRaw}" has no word list: the words are English.` : 'The buttons, the headings and the hints. Your own texts in the sidecar do not change.';
  const print = hasPrint(data) ? 'on' : 'off';

  // The colour and the font are typed: the text field keeps what is typed, and only a value that can be used goes into the sidecar.
  const accent = textOf(get('theme', 'accent'));
  const [accentText, setAccentText] = useState(accent);
  useEffect(() => setAccentText(accent), [accent]);
  const typed = accentText.trim();
  const rgb = parseHex(typed);
  const accentMessage = !typed ? 'Default colour.' : !rgb ? 'Write a colour as #RRGGBB, for example #2E7D4F.' : accentProblem(typed) ?? `White text on it: ${(Math.floor(contrast(rgb, [255, 255, 255] as [number, number, number]) * 10) / 10).toFixed(1)} to 1. Good.`;
  const accentBad = !!typed && (!rgb || !!accentProblem(typed));
  const writeAccent = (value: string) => {
    const v = value.trim();
    if (!v) return set(['theme', 'accent'], undefined, 'accent');
    // a colour that white text cannot be read on stays in the field, with the reason: the sidecar keeps the last good one
    if (parseHex(v) && !accentProblem(v)) set(['theme', 'accent'], v.toUpperCase(), 'accent');
  };
  const hex6 = (() => {
    const c = parseHex(accent) ?? parseHex(DEFAULT_ACCENT)!;
    return '#' + c.map(n => n.toString(16).padStart(2, '0')).join('');
  })();

  const font = fontText(get('theme', 'font'));
  const [fontValue, setFontValue] = useState(font);
  useEffect(() => setFontValue(font), [font]);

  const cornersRaw = get('theme', 'corners');
  const corners = typeof cornersRaw === 'number' && Number.isInteger(cornersRaw) && cornersRaw >= 0 && cornersRaw <= 16 ? cornersRaw : DEFAULT_CORNERS;

  const logoRaw = get('logo');
  const logoFile = typeof logoRaw === 'string' ? logoRaw : textOf((logoRaw as Record<string, unknown> | undefined)?.file);
  const logoAlt = typeof logoRaw === 'object' && logoRaw ? textOf((logoRaw as Record<string, unknown>).alt) : '';
  // what is typed stays while the preview starts again; it goes into the sidecar when the field is left
  const [logoDraft, setLogoDraft] = useState(logoFile);
  useEffect(() => setLogoDraft(logoFile), [logoFile]);
  const [altDraft, setAltDraft] = useState(logoAlt);
  useEffect(() => setAltDraft(logoAlt), [logoAlt]);
  const writeLogo = (file: string) => {
    const f = file.trim();
    if (!f) return set(['logo'], undefined, 'logo');
    set(typeof logoRaw === 'object' && logoRaw ? ['logo', 'file'] : ['logo'], f, 'logo');
  };
  const writeAlt = (alt: string) => {
    const a = alt.trim();
    if (!logoFile) return;
    if (typeof logoRaw === 'object' && logoRaw) set(['logo', 'alt'], a || undefined, 'logo text');
    else if (a) set(['logo'], { file: logoFile, alt: a }, 'logo text');
  };

  return (
    <div class="wl" data-look-panel>
      <p class="muted small">The look of the wizard. Each change goes into the sidecar, and the preview shows it. A value that is the default is not written.</p>
      {readOnly && <p class="banner warn" role="status">The sidecar is read-only in this host.</p>}
      {problem && !readOnly && <p class="banner warn" role="status">{problem}</p>}
      <fieldset class="wl-group" disabled={off}>
        <legend class="wl-title">Page</legend>
        <Choice
          id="layout" label="Layout" options={LAYOUTS} value={layout} onPick={pick(['layout'], LAYOUTS, 'layout')}
          disabled={v => (v === 'conversation' && mode === 'form' ? 'The chat layout is for guided wizards.' : null)}
          note={layout === 'conversation' && mode === 'form' ? 'A form shows as with the layout Card.' : LAYOUT_NOTE[layout ?? 'card'] ?? `"${layout}" is not a layout.`}
        />
        <Choice
          id="help" label="Help texts" options={HELP_PLACES} value={help} onPick={pick(['help'], HELP_PLACES, 'help')}
          disabled={v => (v !== 'panel' ? null : mode === 'form' ? 'The help panel is for guided wizards.' : layout && layout !== 'card' ? 'The help panel needs the card layout.' : null)}
          note={help === 'panel' && (mode === 'form' || (layout && layout !== 'card')) ? 'The help panel is not used here: the help is in the page.' : help === 'tips' ? 'The longer help goes into the "?" tips.' : null}
        />
        <Choice id="density" label="Density" options={DENSITIES} value={textOf(get('density')) || undefined} onPick={pick(['density'], DENSITIES, 'density')} />
        {mode === 'form' && <Choice id="fields" label="Short fields" options={FIELD_LAYOUTS} value={textOf(get('fields')) || undefined} onPick={pick(['fields'], FIELD_LAYOUTS, 'fields')} note={FIELD_LAYOUT_NOTE[textOf(get('fields')) || 'columns'] ?? `"${textOf(get('fields'))}" is not a way to put the fields.`} />}
        <Choice id="language" label="Language of the built-in words" options={LANGUAGE_NAMES} value={language} onPick={v => setTop(['language'], v === 'en' ? undefined : v, 'language')} note={languageNote} />
      </fieldset>
      <fieldset class="wl-group" disabled={off}>
        <legend class="wl-title">Navigation</legend>
        <Choice id="nav-style" {...styleRow} />
        <Choice id="nav-progress" label={mode === 'form' ? 'Step number' : 'Text above the question'} options={progressOptions} value={progress} onPick={v => setTop(['navigation', 'progress'], v === progressOptions[0][0] ? undefined : v, 'progress')} note={progressNote} />
      </fieldset>
      <fieldset class="wl-group" disabled={off}>
        <legend class="wl-title">Theme</legend>
        <Choice id="mode" label="Mode" options={MODES} value={textOf(get('theme', 'mode')) || undefined} onPick={pick(['theme', 'mode'], MODES, 'mode')} />
        <div class="wl-row" data-look="accent">
          <label class="wl-label" for="wl-accent-text">Accent colour</label>
          <div class="wl-inline">
            <input type="color" class="wl-color" aria-label="Pick the accent colour" value={hex6} onInput={e => { const v = (e.target as HTMLInputElement).value; setAccentText(v.toUpperCase()); writeAccent(v); }} />
            <input id="wl-accent-text" class={`input mono wl-hex${accentBad ? ' bad' : ''}`} value={accentText} placeholder={DEFAULT_ACCENT} spellcheck={false} aria-describedby="wl-accent-note"
              onInput={e => { const v = (e.target as HTMLInputElement).value; setAccentText(v); if (!v.trim() || parseHex(v)) writeAccent(v); }} />
            {accent && <button type="button" class="btn sm" data-action="accent-default" onClick={() => { setAccentText(''); writeAccent(''); }}>Default</button>}
          </div>
          <p class={`wl-note${accentBad ? ' bad' : ''}`} id="wl-accent-note" role="status">{accentMessage}</p>
        </div>
        <Choice id="surface" label="Page behind the card" options={SURFACES} value={textOf(get('theme', 'surface')) || undefined} onPick={pick(['theme', 'surface'], SURFACES, 'surface')} />
        <div class="wl-row" data-look="corners">
          <label class="wl-label" for="wl-corners">Corners</label>
          <div class="wl-inline">
            <input id="wl-corners" type="range" min={0} max={16} step={1} value={corners} aria-valuetext={`${corners} pixels`}
              onInput={e => { const n = Number((e.target as HTMLInputElement).value); set(['theme', 'corners'], n === DEFAULT_CORNERS ? undefined : n, 'corners'); }} />
            <span class="mono small wl-value">{corners} px{corners === DEFAULT_CORNERS ? ' (default)' : ''}</span>
          </div>
        </div>
        <div class="wl-row" data-look="font">
          <label class="wl-label" for="wl-font">Font names</label>
          <input id="wl-font" class="input" value={fontValue} placeholder="Inter, the system font" spellcheck={false}
            onInput={e => setFontValue((e.target as HTMLInputElement).value)}
            onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); set(['theme', 'font'], v || undefined, 'font'); }} />
          <p class="wl-note">Names split by commas. The font must be on the computer of the user; else the next name is used.</p>
        </div>
      </fieldset>
      <fieldset class="wl-group" disabled={off}>
        <legend class="wl-title">Logo</legend>
        <div class="wl-row" data-look="logo">
          <label class="wl-label" for="wl-logo">Picture file</label>
          <input id="wl-logo" class="input mono" value={logoDraft} placeholder="logo.svg" spellcheck={false} onInput={e => setLogoDraft((e.target as HTMLInputElement).value)} onChange={e => writeLogo((e.target as HTMLInputElement).value)} />
          <p class="wl-note">A PNG, SVG, JPEG, WebP or GIF file next to the model, at most 512 KB. The build puts it into the HTML file.</p>
        </div>
        <div class="wl-row" data-look="logo-alt">
          <label class="wl-label" for="wl-logo-alt">What the logo says</label>
          <input id="wl-logo-alt" class="input" value={altDraft} placeholder="For example the name of the company" disabled={!logoFile} onInput={e => setAltDraft((e.target as HTMLInputElement).value)} onChange={e => writeAlt((e.target as HTMLInputElement).value)} />
        </div>
      </fieldset>
      <fieldset class="wl-group" disabled={off}>
        <legend class="wl-title">Result page</legend>
        <Choice id="buttons" label="Buttons" options={BUTTON_PLACES} value={textOf(get('buttons')) || undefined} onPick={pick(['buttons'], BUTTON_PLACES, 'buttons')} note={BUTTON_PLACE_NOTE[textOf(get('buttons')) || 'bar'] ?? `"${textOf(get('buttons'))}" is not a place for the buttons.`} />
        <Choice id="print" label="Print button" options={PRINT} value={print} onPick={v => write(t => setPrint(t, v === 'on'), 'Print button', 'export.print')} note="Copy and Download are always on the result page." />
      </fieldset>
    </div>
  );
}
