/**
 * The Look tab of the Wizard view: the keys of `look` as controls. Each change writes the key into the
 * sidecar text (a value that is the default removes the key), and the preview shows it a moment later,
 * with the answers it had. The text stays the one place of truth: undo, save and the check work as for a
 * change that is typed.
 */
import { useEffect, useState } from 'preact/hooks';
import { accentProblem, contrast, parseHex } from '@dmn-workbench/wizard';
import { looseData } from '../wizard/complete';
import { lookProblem, lookValue, setLook } from '../wizard/look-edit';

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
const MODES: Option[] = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'As the system']];
const SURFACES: Option[] = [['sand', 'Sand'], ['white', 'White']];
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

export function WizardLook({ text, mode, readOnly, onEdit }: { text: string; mode: 'guided' | 'form'; readOnly: boolean; onEdit: (next: string, label: string, key: string) => void }) {
  const data = looseData(text);
  const problem = lookProblem(text);
  const get = (...path: string[]) => lookValue(data, path);
  const off = readOnly || !!problem;
  const set = (path: string[], value: unknown, label: string) => {
    if (off) return;
    try {
      const next = setLook(text, path, value);
      if (next !== text) onEdit(next, `Look: ${label}`, `look-${path.join('.')}`);
    } catch { /* lookProblem says why */ }
  };
  /** The first option is the default: choosing it removes the key. */
  const pick = (path: string[], options: Option[], label: string) => (v: string) => set(path, v === options[0][0] ? undefined : v, label);

  const layout = textOf(get('layout')) || undefined;
  const help = textOf(get('help')) || undefined;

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
      <p class="muted small">The look of the wizard. Each change goes into <code>look</code> in the sidecar, and the preview shows it. A value that is the default is not written.</p>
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
    </div>
  );
}
