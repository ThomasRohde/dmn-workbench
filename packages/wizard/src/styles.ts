/**
 * The style of the wizard, as text. Style A "Nordic light" of the DMN Workbench.
 * Every rule starts with `.wz`, so the style can live inside the workbench without side effects.
 * The font is Inter when it is installed on the machine, else the font of the system. No font file is part of this package.
 */
import { VALUE_VIEW_CSS } from './value-view';

const BASE_CSS = /* css */ `
.wz {
  color-scheme: light;
  --wz-navy-50: #E6EDF1; --wz-navy-100: #C3D2DB; --wz-navy-300: #5C7F96; --wz-navy-500: #003755; --wz-navy-600: #002E48;
  --wz-sand: #F6F4F2; --wz-sand-2: #EEEAE5;
  --wz-n-100: #F3F4F6; --wz-n-200: #E5E7EB; --wz-n-300: #D1D5DB; --wz-n-500: #6B7280; --wz-n-600: #4B5563; --wz-ink: #222222;
  --wz-success: #2E7D4F; --wz-success-bg: #E8F3EC; --wz-warning: #8A5714; --wz-warning-bg: #FBF1E1; --wz-danger: #B3261E; --wz-danger-bg: #FBE9E8;
  --wz-font: "Inter", system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  --wz-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --wz-shadow: 0 1px 2px rgba(0, 55, 85, 0.06), 0 4px 16px rgba(0, 55, 85, 0.05);
  /* the tokens of the theme (look.theme): the build can change the accent (--wz-a-*), the corners and the font */
  --wz-sky-700: var(--wz-a-700, #0077A4); --wz-sky-800: var(--wz-a-800, #005F82); --wz-sky-500: var(--wz-a-500, #009EDC);
  --wz-sky-100: var(--wz-a-100, #C3E9F8); --wz-sky-50: var(--wz-a-50, #E6F6FC); --wz-progress-light: var(--wz-a-progress, #C3E0EB);
  --wz-accent-text: var(--wz-sky-700); --wz-accent-hover: var(--wz-sky-800); --wz-page: var(--wz-sand); --wz-paper: #fff; --wz-on-fill: #fff; --wz-fill-strong: var(--wz-navy-500);
  --wz-faint: #8a919c; --wz-glass: rgba(255, 255, 255, 0.97); --wz-success-fill: #2E7D4F;
  --wz-success-ink: #1f5c39; --wz-warning-ink: #6b430e; --wz-danger-ink: #8c1d17;
  --wz-r-card: 8px; --wz-r-box: 6px; --wz-r-ctl: 4px;
  box-sizing: border-box; min-height: 100%; background: var(--wz-page); color: var(--wz-ink);
  font: 16px/24px var(--wz-font); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
  padding: 0 16px 48px; overflow-wrap: anywhere;
}
.wz *, .wz *::before, .wz *::after { box-sizing: border-box; }
.wz :where(h1, h2, h3, h4, p, ul, ol, dl, dd, fieldset, legend) { margin: 0; padding: 0; }
.wz :where(fieldset) { border: 0; min-width: 0; }
.wz :where(ul, ol) { list-style: none; }
.wz :where(button, input, select, textarea) { font: inherit; color: inherit; }
.wz :where(button) { cursor: pointer; }
.wz button:disabled { cursor: not-allowed; }
.wz [hidden] { display: none !important; }
.wz :focus-visible { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; border-radius: 2px; }
.wz .wz-title:focus, .wz .wz-alert:focus { outline: none; }
.wz ::selection { background: var(--wz-sky-100); color: var(--wz-navy-500); }
.wz code { font: 13px/20px var(--wz-mono); background: var(--wz-n-100); border-radius: 3px; padding: 1px 5px; color: var(--wz-navy-500); }
.wz-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.wz-muted { color: var(--wz-n-600); }
.wz-icon { flex: none; }
.wz-btn-label { display: contents; }

/* ------------------------------------------------------------ header */
.wz-top { max-width: 1120px; margin: 0 auto; padding: 20px 0 16px; display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 24px; }
.wz-top-text { min-width: 0; flex: 1 1 280px; display: flex; flex-direction: column; gap: 4px; }
.wz-logo { display: block; margin-bottom: 8px; line-height: 0; }
.wz-logo-img { display: block; width: auto; height: 32px; max-width: 160px; object-fit: contain; object-position: left center; }
.wz-logo .wz-img-missing { line-height: 16px; }
.wz-app-title { font-size: 18px; line-height: 28px; font-weight: 700; color: var(--wz-navy-500); letter-spacing: -0.005em; }
.wz-disclaimer { display: flex; gap: 6px; align-items: flex-start; font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-disclaimer .wz-icon { margin-top: 2px; color: var(--wz-navy-300); }

/* ------------------------------------------------------------ layout */
.wz-body { max-width: 1120px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.wz-body-single { max-width: 680px; }
.wz-body-single ~ .wz-top, .wz:has(.wz-body-single) .wz-top { max-width: 680px; }
.wz-main, .wz-route { min-width: 0; }
@media (min-width: 960px) {
  .wz { padding: 0 32px 64px; }
  .wz-body:not(.wz-body-single) { grid-template-columns: 312px minmax(0, 1fr); gap: 24px; }
  .wz-route { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; }
}
/* look.help: panel. The page is wider; the help panel is at the right of the card. */
.wz-body.wz-wide, .wz:has(.wz-wide) .wz-top { max-width: 1440px; }
.wz-body-single.wz-wide, .wz:has(.wz-body-single.wz-wide) .wz-top { max-width: 1024px; }
.wz-with-panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.wz-help-panel { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); padding: 20px; display: flex; flex-direction: column; gap: 20px; font-size: 15px; }
.wz-panel-more { display: flex; flex-direction: column; gap: 4px; color: var(--wz-n-600); }
/* the page has the panel only when the wizard is wide enough (render-guided.ts measures the wizard) */
.wz-with-panel:has(> .wz-help-panel) { grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; }
.wz-with-panel > .wz-help-panel { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; }

/* ------------------------------------------------------------ card */
.wz-card { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); overflow: hidden; }
.wz-card-body { padding: 20px 16px 24px; display: flex; flex-direction: column; gap: 20px; }
@media (min-width: 600px) { .wz-card-body { padding: 28px 32px 32px; gap: 24px; } }
.wz-intro { font-size: 16px; line-height: 24px; color: var(--wz-n-600); padding-bottom: 20px; border-bottom: 1px solid var(--wz-n-200); }
.wz-kicker { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-bottom: -16px; }
.wz-title { font-size: 24px; line-height: 32px; font-weight: 500; color: var(--wz-navy-500); letter-spacing: -0.01em; text-wrap: balance; }
@media (min-width: 600px) { .wz-title { font-size: 28px; line-height: 36px; } }
.wz-about { display: flex; flex-wrap: wrap; gap: 8px; margin-top: -8px; }
.wz-about-item { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 12px; border-radius: 999px; background: var(--wz-navy-50); font-size: 14px; line-height: 20px; }
.wz-about dt { color: var(--wz-n-600); font-size: 12px; }
.wz-about dd { color: var(--wz-navy-500); font-weight: 500; }
.wz-h3 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-navy-500); letter-spacing: 0.02em; margin-bottom: 6px; }
.wz-h4 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-navy-500); margin: 12px 0 4px; }
.wz-h4:first-child { margin-top: 0; }
.wz-why { display: flex; flex-direction: column; gap: 4px; color: var(--wz-n-600); font-size: 15px; }
.wz-why .wz-h3 { margin-bottom: 2px; }
.wz-source { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-top: 2px; }
.wz-source-label { font-weight: 500; color: var(--wz-navy-500); }
.wz-before { background: var(--wz-sand); border-radius: var(--wz-r-box); padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; font-size: 15px; }
.wz-before .wz-h3 { margin-bottom: 0; }
.wz-check-text { font-weight: 500; color: var(--wz-ink); }
.wz-recovery { color: var(--wz-ink); }
.wz-help { color: var(--wz-n-600); }
.wz-list { display: flex; flex-direction: column; gap: 4px; padding-left: 0; }
.wz-list > li { position: relative; padding-left: 18px; }
.wz-list > li::before { content: ""; position: absolute; left: 4px; top: 10px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-navy-300); }
.wz-lens-list { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.wz-lens { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); padding: 10px 12px; font-size: 14px; line-height: 20px; }
.wz-lens dt { font-weight: 500; color: var(--wz-navy-500); }
.wz-lens dd { color: var(--wz-n-600); }
.wz-alert { background: var(--wz-danger-bg); color: var(--wz-danger); border-radius: var(--wz-r-box); padding: 10px 14px; font-size: 14px; line-height: 20px; font-weight: 500; }

/* ------------------------------------------------------------ options */
.wz-options { display: flex; flex-direction: column; gap: 8px; }
.wz-fieldset { display: flex; flex-direction: column; gap: 8px; }
.wz-hint { font-size: 14px; line-height: 20px; color: var(--wz-n-600); padding-bottom: 8px !important; }
.wz-option { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 12px 14px 12px 16px; text-align: left; background: var(--wz-paper); border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); color: var(--wz-navy-500); transition: background 120ms, border-color 120ms, box-shadow 120ms; }
.wz-option:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-option:active { background: var(--wz-sky-100); }
.wz-option .wz-icon-chevron { color: var(--wz-navy-300); margin-left: auto; }
.wz-option:hover .wz-icon-chevron { color: var(--wz-accent-text); }
.wz-option.is-before { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); }
.wz-option .wz-tag { margin-left: auto; }
.wz-option .wz-tag + .wz-icon-chevron { margin-left: 0; }
.wz-option-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.wz-option-label { font-size: 16px; line-height: 24px; font-weight: 500; }
/* a word of a choice breaks only when it is longer than the line: "Self-employed" breaks after the hyphen, not in the word */
.wz :is(.wz-option-label, .wz-radio-label, .wz-seg-text) { overflow-wrap: break-word; }
.wz-option-desc { font-size: 14px; line-height: 20px; color: var(--wz-n-600); font-weight: 400; }
.wz-option-check { cursor: pointer; }
.wz-option-check:has(.wz-check:checked) { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); }
.wz-option-check:has(.wz-check:focus-visible) { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; }
.wz-check, .wz-radio { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--wz-sky-700); }
.wz-or { display: flex; flex-direction: column; gap: 8px; }
.wz-or-label { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--wz-n-600); margin: 4px 0; }
.wz-or-label::before, .wz-or-label::after { content: ""; flex: 1; height: 1px; background: var(--wz-n-200); }
.wz-tag { flex: none; font-size: 12px; line-height: 16px; padding: 2px 8px; border-radius: 999px; background: var(--wz-paper); border: 1px solid var(--wz-sky-700); color: var(--wz-sky-800); font-weight: 500; white-space: nowrap; }

/* ------------------------------------------------------------ choice displays (display of a question or a field) */
.wz-option-icon { display: inline-flex; flex: none; color: var(--wz-accent-text); }
.wz-choice-mark { display: none; flex: none; color: var(--wz-accent-text); }
:is(.wz-option-check, .wz-radio-row):has(:checked) > .wz-choice-mark { display: inline-flex; }
:is(.wz-display-tiles, .wz-display-chips) :is(.wz-check, .wz-radio) { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option, .wz-radio-row) { position: relative; flex-direction: column; height: 100%; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) { position: relative; align-items: stretch; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) > .wz-tip-btn { position: absolute; bottom: 8px; right: 8px; margin: 0; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) > :is(.wz-option, .wz-radio-row) { padding-right: 40px; }
.wz-display-cards, .wz-radios.wz-display-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
.wz-display-cards :is(.wz-option, .wz-radio-row) { align-items: flex-start; gap: 8px; min-height: 104px; padding: 16px; }
.wz-display-cards .wz-option .wz-tag { margin: auto 0 0; }
.wz-display-cards .wz-option-check .wz-check, .wz-display-cards .wz-radio { position: absolute; top: 16px; right: 16px; }
.wz-display-cards .wz-option-check, .wz-display-cards .wz-radio-row { padding-right: 48px; }
.wz-display-cards .wz-radio-label { font-weight: 500; }
.wz-display-tiles, .wz-radios.wz-display-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 136px), 1fr)); gap: 12px; }
.wz-display-tiles :is(.wz-option, .wz-radio-row) { justify-content: center; align-items: center; gap: 10px; min-height: 128px; padding: 16px 12px; text-align: center; }
.wz-display-tiles .wz-option-text { align-items: center; }
.wz-display-tiles .wz-option-desc { font-size: 13px; line-height: 18px; }
.wz-display-tiles .wz-choice-mark { position: absolute; top: 10px; right: 10px; }
.wz-display-tiles .wz-radio-label { font-weight: 500; }
.wz-display-chips, .wz-radios.wz-display-chips { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-display-chips > .wz-hint { flex-basis: 100%; }
.wz-display-chips :is(.wz-option, .wz-radio-row) { width: auto; min-height: 40px; padding: 6px 16px; gap: 6px; border-radius: 999px; }
.wz-display-chips .wz-option-label { font-size: 15px; line-height: 20px; }
.wz-display-chips :is(.wz-option-row, .wz-choice-row) { gap: 4px; }
.wz-display-chips :is(.wz-option-row, .wz-choice-row) > :is(.wz-option, .wz-radio-row) { flex: none; }
.wz-display-segments { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); max-width: 560px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); background: var(--wz-paper); overflow: hidden; }
.wz-display-segments .wz-option { justify-content: center; min-height: 48px; padding: 8px 12px; border: 0; border-radius: 0; text-align: center; }
.wz-display-segments .wz-option + .wz-option { border-left: 1px solid var(--wz-n-300); }
.wz-display-segments .wz-option-text { align-items: center; min-width: 0; overflow-wrap: anywhere; }
.wz-display-segments .wz-option:focus-visible { outline-offset: -4px; }
.wz-display-segments .wz-option.is-before { background: var(--wz-sky-700); color: var(--wz-on-fill); box-shadow: none; }
.wz-display-dropdown .wz-select { max-width: 480px; }
.wz-answer-number > .wz-input, .wz-answer-number > .wz-input-unit, .wz-answer-date > .wz-input { max-width: 280px; }
.wz-answer-text > input.wz-input { max-width: 560px; }
.wz-answer-box > .wz-or { margin-top: 8px; }

/* ------------------------------------------------------------ buttons */
.wz-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); color: var(--wz-navy-500); font-size: 15px; font-weight: 500; white-space: nowrap; transition: background 120ms, border-color 120ms; }
.wz-btn:hover:not(:disabled) { background: var(--wz-n-100); }
.wz-btn:disabled { color: var(--wz-faint); border-color: var(--wz-n-200); background: var(--wz-n-100); }
.wz-btn-primary { border-color: transparent; background: var(--wz-sky-700); color: var(--wz-on-fill); padding: 0 22px; }
.wz-btn-primary:hover:not(:disabled) { background: var(--wz-accent-hover); }
.wz-btn-ghost { border-color: transparent; background: transparent; }
.wz-btn-ghost:hover:not(:disabled) { background: var(--wz-navy-50); }
.wz-btn-sm { min-height: 36px; padding: 0 12px; font-size: 14px; }
.wz-restart { margin-right: -12px; }
.wz-link { border: 0; background: none; padding: 4px 0; color: var(--wz-accent-text); font-size: 14px; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }
.wz-link:hover { color: var(--wz-sky-800); }
.wz-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding-top: 4px; }
.wz-actions:has(> span:first-child:empty):not(:has(.wz-actions-right > *)) { display: none; }
.wz-actions-right { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px 12px; margin-left: auto; }
.wz-options + .wz-actions { margin-top: 20px; }

/* ------------------------------------------------------------ disclosure */
.wz-disclosure-button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 0; border: 0; background: none; text-align: left; color: var(--wz-accent-text); font-size: 15px; font-weight: 500; }
.wz-disclosure-button:hover { color: var(--wz-sky-800); }
.wz-disclosure-button .wz-icon { transition: transform 120ms; }
.wz-disclosure-button[aria-expanded="true"] .wz-icon { transform: rotate(90deg); }
.wz-details { border-top: 1px solid var(--wz-n-200); }
.wz-details .wz-disclosure-body { padding: 4px 0 8px 24px; font-size: 15px; color: var(--wz-n-600); display: flex; flex-direction: column; gap: 4px; }
.wz-details .wz-disclosure-body > div { display: flex; flex-direction: column; gap: 4px; }

/* ------------------------------------------------------------ pills and states */
.wz-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.wz-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; background: var(--wz-n-100); color: var(--wz-n-600); white-space: nowrap; }
.wz-status-provisional, .wz-pill-value { background: var(--wz-navy-50); color: var(--wz-navy-500); }
.wz-status-blocked { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-pill-compared { background: var(--wz-sky-50); color: var(--wz-sky-800); }
.wz-pill-preferred { background: var(--wz-fill-strong); color: var(--wz-on-fill); }
.wz-pill-mitigation, .wz-pill-warn { background: var(--wz-warning-bg); color: var(--wz-warning); }
.wz-proposed { display: inline-block; padding: 1px 10px; border: 1px dashed var(--wz-navy-300); border-radius: 999px; background: var(--wz-sand); color: var(--wz-navy-500); font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.wz-state { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px 2px 7px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; border: 1px solid transparent; }
.wz-state-met { background: var(--wz-success-bg); color: var(--wz-success); }
.wz-state-mitigated { background: var(--wz-warning-bg); color: var(--wz-warning); border-style: dashed; border-color: currentColor; }
.wz-state-failed { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-state-unknown { background: var(--wz-n-100); color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-waiting { background: var(--wz-paper); color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-skipped { background: var(--wz-paper); color: var(--wz-n-500); border-style: dashed; border-color: var(--wz-n-300); }
.wz-gates { display: flex; flex-direction: column; }
.wz-gate { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 7px 0; border-top: 1px solid var(--wz-n-200); font-size: 14px; line-height: 20px; }
.wz-gate:first-child { border-top: 0; }
.wz-gate-label { min-width: 0; }

/* ------------------------------------------------------------ result */
.wz-callout { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px dashed var(--wz-navy-300); border-radius: var(--wz-r-box); background: var(--wz-sand); font-size: 14px; line-height: 20px; color: var(--wz-navy-500); }
.wz-callout .wz-icon { margin-top: 2px; }
.wz-next { font-size: 17px; line-height: 26px; }
.wz-preferred p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-designs { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.wz-design { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); padding: 14px 16px 8px; display: flex; flex-direction: column; gap: 8px; }
.wz-design.is-compared { border-color: var(--wz-navy-100); }
.wz-design-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.wz-design-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); margin: 0; }
.wz-blocked { font-size: 14px; line-height: 20px; color: var(--wz-danger); }
.wz-design .wz-details { margin-top: auto; }
.wz-hub { display: flex; flex-direction: column; gap: 12px; }
.wz-hub .wz-h3 { margin-bottom: 0; }
.wz-hub-items { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); }
.wz-hub-item { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); background: var(--wz-paper); padding: 12px 16px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.wz-hub-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; width: 100%; }
.wz-hub-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); margin: 0; }
.wz-hub-facts { font-size: 13px; line-height: 18px; color: var(--wz-n-600); margin: 0; }
.wz-hub .wz-actions { margin-top: 8px; }
.wz-removal { background: var(--wz-warning-bg); color: var(--wz-warning-ink); border-left: 4px solid var(--wz-warning); font-weight: 400; display: flex; flex-direction: column; gap: 10px; }
.wz-removal p { margin: 0; }
.wz-removal-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.wz-export { display: flex; flex-direction: column; gap: 10px; margin-top: -18px; }
.wz-export-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.wz-export-status { font-size: 14px; line-height: 20px; color: var(--wz-success); font-weight: 500; min-height: 0; }
.wz-export-status:empty { display: none; }
.wz-export-buttons .wz-submit-status { flex: 0 0 100%; margin: 0; }
.wz-export-status.is-error { color: var(--wz-danger, #b42318); }
.wz-btn[data-action="submit"][data-state="done"]:disabled { opacity: 1; background: var(--wz-success-fill); color: var(--wz-on-fill); }
.wz-note { font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-record-panel { display: flex; flex-direction: column; gap: 6px; }
.wz-record-text { width: 100%; padding: 12px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-sand); font: 12px/18px var(--wz-mono); color: var(--wz-ink); resize: vertical; }

/* ------------------------------------------------------------ route outline */
.wz-route { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); }
.wz-route-disclosure > .wz-disclosure-button { padding: 0 16px; min-height: 48px; color: var(--wz-navy-500); }
.wz-route-head { flex: 1; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 8px; }
.wz-route-title { font-size: 15px; font-weight: 700; }
.wz-route-count { font-size: 13px; font-weight: 400; color: var(--wz-n-600); }
.wz-route-disclosure > .wz-disclosure-body { padding: 0 10px 14px; font-size: 14px; line-height: 20px; }
.wz-tree, .wz-tree :is(.wz-route-part, .wz-route-group) > ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
/* only the lists of the route: in the document layout, the card of the question is in the tree */
.wz-tree :is(.wz-route-part, .wz-route-group) > ol { margin: 2px 0 6px 14px; padding-left: 8px; border-left: 2px solid var(--wz-n-200); }
.wz-tree :is(.wz-route-part, .wz-route-group) > ol[hidden] { display: none; }
.wz-row { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 8px; align-items: start; width: 100%; min-height: 32px; padding: 5px 6px; border: 0; border-radius: var(--wz-r-ctl); background: none; text-align: left; color: var(--wz-navy-500); font-size: 14px; line-height: 20px; }
button.wz-row:hover { background: var(--wz-sky-50); }
.wz-row-text { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.wz-row-label { font-weight: 500; overflow-wrap: anywhere; }
.wz-row-sub { font-size: 13px; line-height: 18px; color: var(--wz-n-600); overflow-wrap: anywhere; }
.wz-row-sub .wz-tag { display: inline-block; margin-top: 4px; }
.wz-row-end, .wz-row-now { font-size: 12px; line-height: 20px; color: var(--wz-n-600); white-space: nowrap; font-variant-numeric: tabular-nums; }
.wz-row-now { color: var(--wz-sky-800); font-weight: 700; }
.wz-row[aria-expanded="true"] .wz-row-summary { display: none; }
.wz-mk { width: 16px; height: 16px; margin-top: 2px; border-radius: 50%; border: 2px solid var(--wz-n-300); background: var(--wz-paper); display: inline-flex; align-items: center; justify-content: center; color: var(--wz-on-fill); }
.wz-mk .wz-icon { flex: none; }
.is-done > .wz-row > .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
/* only the line of the question on the page has a background; its part and its design show it by the mark */
.wz-route-line.is-now > .wz-row { background: var(--wz-sky-50); }
.is-now > .wz-row > .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
.is-now > .wz-row .wz-row-label { font-weight: 700; }
.is-kept > .wz-row > .wz-mk { border-style: dashed; border-color: var(--wz-sky-700); }
.is-kept > .wz-row .wz-row-label, .is-later > .wz-row .wz-row-label, .is-skipped > .wz-row .wz-row-label { color: var(--wz-n-600); font-weight: 400; }
.is-skipped > .wz-row > .wz-mk { border-style: dashed; color: var(--wz-n-500); }
/* an answer that a later answer replaced (the model asked again): it stays for Back, but the model does not use it */
.wz-route-line.is-replaced > .wz-row .wz-row-label { color: var(--wz-n-600); font-weight: 400; }
.wz-route-line.is-replaced > .wz-row .wz-row-sub { text-decoration: line-through; }
.is-maybe > .wz-row { font-style: italic; color: var(--wz-n-600); }
.is-maybe > .wz-row > .wz-mk { border-style: dashed; }
.is-done[data-state="failed"] > .wz-row > .wz-mk, .wz-route-group[data-state="failed"] > .wz-row > .wz-mk { background: var(--wz-danger); border-color: var(--wz-danger); }
.is-done[data-state="mitigated"] > .wz-row > .wz-mk, .is-done[data-state="unknown"] > .wz-row > .wz-mk { background: var(--wz-warning); border-color: var(--wz-warning); }
.is-done[data-state="skipped"] > .wz-row > .wz-mk { background: var(--wz-n-500); border-color: var(--wz-n-500); }
.wz-boundary { margin: 12px 6px 0; padding-top: 10px; border-top: 1px solid var(--wz-n-200); font-size: 12px; line-height: 18px; color: var(--wz-n-600); }

/* ------------------------------------------------------------ form mode: page */
.wz-mode-form .wz-top { align-items: center; padding: 14px 0 12px; }
.wz-mode-form .wz-body-single, .wz-mode-form:has(.wz-body-single) .wz-top { max-width: 800px; }
.wz-mode-form .wz-card { overflow: clip; }
.wz-mode-form .wz-card-body { gap: 24px; }
.wz-mode-form .wz-kicker { margin: 0; }
.wz-step-head, .wz-start-head { display: flex; flex-direction: column; gap: 6px; }
.wz-title-xl { font-size: 28px; line-height: 36px; }
@media (min-width: 600px) { .wz-title-xl { font-size: 34px; line-height: 42px; } }
.wz-lead { font-size: 17px; line-height: 26px; color: var(--wz-n-600); max-width: 60ch; margin-top: 4px; }
.wz-btn-lg { min-height: 48px; padding: 0 26px; font-size: 16px; }
.wz-btn-primary-soft { border-color: var(--wz-sky-700); color: var(--wz-sky-800); background: var(--wz-paper); }
.wz-btn-primary-soft:hover:not(:disabled) { background: var(--wz-sky-50); }
.wz-notice { display: flex; gap: 8px; align-items: flex-start; padding: 10px 14px; border-radius: var(--wz-r-box); background: var(--wz-success-bg); color: var(--wz-success-ink); font-size: 14px; line-height: 20px; }
.wz-notice .wz-icon { margin-top: 2px; }

/* ------------------------------------------------------------ navigation.style of a form: tabs, columns, overview */
/* the page of the new styles: the card and the tabs up to 1120 px, the columns up to 1440 px */
.wz-mode-form .wz-body-single.wz-body-wide, .wz-mode-form:has(.wz-body-wide) .wz-top { max-width: 1120px; }
.wz-mode-form .wz-body-single.wz-body-cols, .wz-mode-form:has(.wz-body-cols) .wz-top { max-width: 1440px; }
:is(.wz-body-wide, .wz-body-cols) .wz-step-head > p { max-width: 75ch; }
/* tabs: the steps across the width, above the card */
.wz-tabs { margin: 0 0 12px; }
.wz-tabs > ol { display: grid; grid-template-columns: repeat(var(--wz-tab-count, 4), minmax(0, 1fr)) minmax(96px, 0.6fr); gap: 8px; }
.wz-tab { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; height: 100%; min-height: 64px; padding: 8px 12px 10px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: transparent; color: var(--wz-n-600); text-align: left; font-size: 13px; line-height: 18px; }
.wz-tab.is-done { background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-ink); }
button.wz-tab:hover { border-color: var(--wz-sky-500); background: var(--wz-sky-50); }
.wz-tab.is-now { background: var(--wz-paper); border-color: var(--wz-sky-700); box-shadow: inset 0 -3px 0 var(--wz-sky-700), var(--wz-shadow); color: var(--wz-ink); }
.wz-tab-head { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); font-variant-numeric: tabular-nums; }
.wz-tab-head > .wz-mk { margin-top: 0; }
.wz-tab.is-done .wz-tab-head > .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-tab.is-now .wz-tab-head > .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
.wz-tab-title { font-size: 14px; line-height: 19px; font-weight: 700; color: var(--wz-navy-500); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-tab.is-later .wz-tab-title { font-weight: 500; color: var(--wz-n-600); }
.wz-tab-sub { color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz[data-w="l"] .wz-tab.is-done .wz-tab-sub { -webkit-line-clamp: 2; }
.wz-tab.is-now .wz-tab-sub { color: var(--wz-sky-800); font-weight: 700; }
/* the tabs scroll sideways (480 to 719 px, or a tab of less than 110 px) */
.wz-tabs.is-strip { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; padding-bottom: 4px; }
.wz-tabs.is-strip > ol { display: flex; }
.wz-tabs.is-strip > ol > li { flex: 0 0 150px; }
.wz-tabs.is-strip > ol > li:last-child { flex-basis: 110px; }
/* columns: each step is a column, and the card is the wide one */
.wz-cols-row { display: flex; align-items: stretch; gap: 12px; }
.wz-col-here { flex: 1 1 auto; min-width: 0; }
.wz-col { flex: none; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 12px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: transparent; color: var(--wz-ink); text-align: left; font-size: 13px; line-height: 18px; }
.wz-col.is-done { width: 200px; background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-col.is-later { width: 128px; border: 1px dashed var(--wz-n-300); color: var(--wz-n-600); }
button.wz-col:hover { border-color: var(--wz-sky-500); background: var(--wz-sky-50); }
.wz-col-head { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); }
.wz-col-head > .wz-mk, .wz-col.is-thin > .wz-mk { margin-top: 0; }
.wz-col.is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-col-title { font-size: 14px; line-height: 19px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-col.is-later .wz-col-title { font-weight: 500; color: var(--wz-n-600); }
.wz-col-answers { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.wz-col-answer { display: flex; flex-direction: column; }
.wz-col-key { color: var(--wz-n-600); font-size: 12px; line-height: 16px; overflow-wrap: anywhere; }
.wz-col-value { color: var(--wz-ink); font-weight: 500; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.wz-col-none, .wz-col-more { color: var(--wz-n-600); }
.wz-col-change { margin-top: auto; padding-top: 4px; font-size: 13px; font-weight: 600; color: var(--wz-accent-text); }
/* a thin bar: the mark, and the title written upwards */
.wz-col.is-thin { width: 52px; align-items: center; padding: 12px 0; }
.wz-col-vt { writing-mode: vertical-rl; transform: rotate(180deg); max-height: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--wz-navy-500); }
.wz-col.is-later .wz-col-vt { font-weight: 500; color: var(--wz-n-600); }
/* overview: all steps as tiles; in a step, a bar back to them */
.wz-tiles-page { display: flex; flex-direction: column; gap: 16px; }
.wz-tiles-head { display: flex; flex-direction: column; gap: 4px; }
.wz-tiles-lead { color: var(--wz-n-600); }
.wz-tiles { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.wz[data-w="m"] .wz-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.wz[data-w="l"] .wz-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.wz-tiles > li { display: flex; }
.wz-tile-step, .wz-tile-result { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; min-height: 148px; padding: 16px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-ink); text-align: left; font-size: 14px; line-height: 20px; }
.wz-tile-step:hover { border-color: var(--wz-sky-500); }
.wz-tile-step.is-next { border-color: var(--wz-sky-700); }
.wz-tile-result { background: var(--wz-sky-50); box-shadow: none; border: 1px dashed var(--wz-sky-700); }
.wz-tile-head { display: flex; align-items: center; gap: 8px; width: 100%; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); }
.wz-tile-head > .wz-mk { margin-top: 0; }
.wz-tile-step.is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-tile-head .wz-pill { margin-left: auto; }
.wz-pill-done { background: var(--wz-success-bg); color: var(--wz-success-ink); }
.wz-tile-title { font-size: 17px; line-height: 24px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-tile-sub { color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-tile-go { display: inline-flex; align-items: center; gap: 4px; margin-top: auto; padding-top: 6px; font-weight: 600; color: var(--wz-accent-text); }
.wz-tile-result .wz-btn { margin-top: auto; }
.wz-overview-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 0 0 12px; padding: 4px 12px 4px 4px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-overview-where { flex: 1 1 160px; min-width: 0; font-size: 14px; line-height: 20px; font-weight: 600; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-overview-dots { display: flex; gap: 4px; }
.wz-overview-dots > i { width: 8px; height: 8px; border-radius: 50%; background: var(--wz-n-300); }
.wz-overview-dots > i.is-done { background: var(--wz-sky-700); }
.wz-overview-dots > i.is-now { width: 16px; border-radius: 4px; background: var(--wz-sky-500); }
/* guided: the route board and the parts band above the question (navigation.style board and band) */
.wz-body-single.wz-body-board, .wz:has(.wz-body-board) .wz-top { max-width: 1120px; }
.wz-body-single.wz-body-board.wz-wide, .wz:has(.wz-body-board.wz-wide) .wz-top { max-width: 1440px; }
.wz-body-board .wz-card-body > :is(p, .wz-why, .wz-before) { max-width: 75ch; }
.wz-board, .wz-band { margin: 0 0 16px; background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); display: flex; flex-direction: column; }
.wz-board { padding: 12px 6px 10px; gap: 8px; }
.wz-board-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 0 10px; }
.wz-board-boundary { margin-left: auto; font-size: 12.5px; line-height: 16px; color: var(--wz-n-600); }
.wz-board-cols, .wz-band-parts { list-style: none; margin: 0; padding: 0; display: flex; }
.wz-board-col { flex: 1 1 0; min-width: 0; padding: 0 10px; border-left: 1px solid var(--wz-n-200); display: flex; flex-direction: column; gap: 2px; }
.wz-board-col:first-child { border-left: 0; }
.wz-board-col.is-skipped { flex: 0 0 150px; }
.wz-board-col.is-now { background: linear-gradient(var(--wz-sky-50), transparent 60%); border-radius: 6px; }
.wz-board-head, .wz-band-button { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 0 8px; align-items: start; }
.wz-board-head { padding: 2px 4px 6px; }
:is(.wz-board-head, .wz-band-button) > .wz-mk { margin-top: 1px; }
.wz-nav-title { font-size: 13.5px; line-height: 18px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-nav-count { grid-column: 2; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
:is(.wz-board-col, .wz-band-part):is(.is-later, .is-skipped) .wz-nav-title { color: var(--wz-n-600); font-weight: 500; }
:is(.wz-board-col, .wz-band-part).is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
:is(.wz-board-col, .wz-band-part).is-now .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
:is(.wz-board-col, .wz-band-part).is-skipped .wz-mk { border-style: dashed; color: var(--wz-n-500); }
.wz-board-line { border: 0; background: none; font: inherit; color: inherit; text-align: left; padding: 4px 6px; border-radius: 4px; display: flex; flex-direction: column; align-items: flex-start; }
button.wz-board-line { cursor: pointer; }
button.wz-board-line:hover { background: var(--wz-n-100); }
.wz-board-line .wz-nav-label { font-size: 11.5px; line-height: 15px; color: var(--wz-n-600); overflow-wrap: anywhere; }
.wz-board-line .wz-nav-value { font-size: 13px; line-height: 18px; color: var(--wz-ink); font-weight: 500; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-board-line.is-now { background: var(--wz-sky-50); box-shadow: inset 2px 0 0 var(--wz-sky-700); }
.wz-board-line.is-now .wz-nav-value { color: var(--wz-sky-800); font-weight: 700; }
.wz-board-line.is-kept .wz-nav-value { color: var(--wz-n-600); font-weight: 400; }
.wz-board-line .wz-tag { margin-top: 2px; }
.wz-board-group { margin: 6px 6px 0; font-size: 12px; line-height: 16px; font-weight: 700; color: var(--wz-navy-500); }
.wz-board-status { font-weight: 400; color: var(--wz-n-600); }
.wz-board-more { align-self: flex-start; border: 0; background: none; font: inherit; font-size: 12.5px; line-height: 18px; font-weight: 600; color: var(--wz-accent-text); padding: 4px 6px; border-radius: 4px; cursor: pointer; }
.wz-board-more:hover { background: var(--wz-n-100); }
.wz-board > .wz-board-more { margin-left: 10px; }
.wz-board-maybe { margin: 2px 6px; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
.wz-band { padding: 8px 10px 10px; gap: 8px; }
.wz-band-parts { gap: 6px; }
.wz-band-part { flex: 1 1 0; min-width: 0; display: flex; }
.wz-band-part.is-skipped { flex-grow: 0.7; }
.wz-band-part.is-focus { flex-grow: 1.5; }
.wz-band.is-strip .wz-band-parts { overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: thin; padding-bottom: 2px; }
.wz-band.is-strip .wz-band-part { flex: 0 0 168px; scroll-snap-align: start; }
.wz-band-button { flex: 1; min-width: 0; align-content: start; border: 0; background: none; font: inherit; color: inherit; text-align: left; padding: 8px 10px 9px; border-radius: 6px 6px 2px 2px; box-shadow: inset 0 -3px 0 var(--wz-n-200); cursor: pointer; }
.wz-band-button .wz-nav-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz-band-part.is-done .wz-band-button { box-shadow: inset 0 -3px 0 var(--wz-sky-700); }
.wz-band-part.is-now .wz-band-button { box-shadow: inset 0 -3px 0 var(--wz-navy-500); }
.wz-band-part.is-skipped .wz-band-button { box-shadow: none; background-image: linear-gradient(90deg, var(--wz-n-300) 50%, transparent 50%); background-size: 8px 3px; background-repeat: repeat-x; background-position: bottom; }
.wz-band-part.is-focus .wz-band-button { background-color: var(--wz-sky-50); }
.wz-band-button:hover { background-color: var(--wz-n-100); }
.wz-band-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px 4px 0; }
.wz-band-chip { max-width: 100%; display: inline-flex; align-items: baseline; gap: 6px; border: 1px solid var(--wz-n-300); background: var(--wz-paper); border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 13px; line-height: 18px; color: inherit; text-align: left; }
button.wz-band-chip { cursor: pointer; }
button.wz-band-chip:hover { border-color: var(--wz-sky-500); }
.wz-band-chip .wz-nav-label { flex: 0 1 auto; min-width: 3em; color: var(--wz-n-600); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wz-band-chip .wz-nav-value { flex: 0 1 auto; min-width: 0; color: var(--wz-navy-500); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wz-band-chip.is-now { background: var(--wz-sky-50); border-color: var(--wz-sky-700); }
.wz-band-chip.is-now .wz-nav-value { color: var(--wz-sky-800); font-weight: 700; }
.wz-band-chip.is-kept { border-style: dashed; }
.wz-band-chip .wz-tag { padding: 0 6px; }
.wz-band-none { font-size: 13px; line-height: 18px; color: var(--wz-n-600); padding: 2px 6px; }

/* first screen */
.wz-start .wz-card-body { gap: 28px; }
@media (min-width: 600px) { .wz-start .wz-card-body { padding: 40px 40px 32px; } }
.wz-start .wz-kicker { font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--wz-sky-800); }
.wz-start-steps .wz-h3 { margin-bottom: 12px; }
.wz-plan { display: flex; flex-direction: column; }
.wz-plan-item { position: relative; display: flex; gap: 14px; padding-bottom: 16px; }
.wz-plan-item:last-child { padding-bottom: 0; }
.wz-plan-item:not(:last-child)::before { content: ""; position: absolute; left: 13px; top: 30px; bottom: 2px; width: 2px; border-radius: 1px; background: var(--wz-progress-light); }
.wz-plan-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 13px; font-weight: 700; }
.wz-plan-result .wz-plan-mark { background: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-plan-text { display: flex; flex-direction: column; min-width: 0; padding-top: 2px; }
.wz-plan-title { font-size: 16px; line-height: 24px; font-weight: 500; color: var(--wz-navy-500); }
.wz-plan-needs { font-size: 14px; line-height: 20px; color: var(--wz-n-600); }
.wz-start-actions { justify-content: flex-start; padding-top: 0; }
.wz-start .wz-disclaimer { padding-top: 16px; border-top: 1px solid var(--wz-n-200); }

/* ------------------------------------------------------------ form mode: fields */
.wz-form { display: flex; flex-direction: column; gap: 24px; }
.wz-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; min-width: 0; }
.wz-part { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.wz-part + .wz-part { border-top: 1px solid var(--wz-n-200); padding-top: 20px; }
.wz-part-title { font-size: 16px; line-height: 24px; font-weight: 500; letter-spacing: 0; margin: 0; }
.wz-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--wz-r-box); border-left: 3px solid var(--wz-sky-700); background: var(--wz-sky-50); color: var(--wz-ink); font-size: 14px; line-height: 20px; }
.wz-note > .wz-icon { flex: none; margin-top: 2px; color: var(--wz-accent-text); }
.wz-note-text { min-width: 0; }
.wz-note-caution { border-left-color: var(--wz-warning); background: var(--wz-warning-bg); }
.wz-note-caution > .wz-icon { color: var(--wz-warning); }
.wz-note-positive { border-left-color: var(--wz-success); background: var(--wz-success-bg); }
.wz-note-positive > .wz-icon { color: var(--wz-success); }
.wz-text { color: var(--wz-ink); font-size: 15px; line-height: 22px; }
.wz-quote { margin: 0; padding: 4px 0 4px 16px; border-left: 3px solid var(--wz-n-200); }
.wz-quote blockquote { margin: 0; color: var(--wz-n-600); font-size: 15px; line-height: 22px; font-style: italic; }
.wz-quote figcaption { margin-top: 6px; color: var(--wz-n-600); font-size: 13px; line-height: 18px; }
.wz-quote figcaption::before { content: '— '; }
.wz-picture { margin: 0; }
.wz-picture-img { display: block; max-width: 100%; height: auto; max-height: 480px; border-radius: var(--wz-r-box); }
.wz-picture figcaption { margin-top: 6px; color: var(--wz-n-600); font-size: 13px; line-height: 18px; }
.wz-img-missing { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 6px 10px; border: 1px dashed var(--wz-n-300); border-radius: var(--wz-r-ctl); color: var(--wz-n-600); font-size: 12px; line-height: 16px; overflow-wrap: anywhere; }
.wz-icon-img { display: block; object-fit: contain; }
.wz-cell[data-off] { visibility: hidden; }
.wz-fields > * { grid-column: 1 / -1; min-width: 0; }
@media (min-width: 520px) { .wz-fields > .wz-field-half { grid-column: span 1; } }
/* look.fields: columns. A one-line text is next to another short field when the card is wide (the class wz-cols). single: one field in each row. */
.wz-cols .wz-fields > .wz-field-short { grid-column: span 1; }
.wz-fields-single .wz-fields > :is(.wz-field-half, .wz-field-short) { grid-column: 1 / -1; max-width: 560px; }
.wz-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wz-label { display: flex; align-items: baseline; gap: 8px; font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-ink); }
.wz-mark { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--wz-n-600); }
.wz-mark-required { color: var(--wz-danger); font-size: 15px; font-weight: 700; margin-left: -4px; }
.wz-input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); font-size: 16px; line-height: 24px; color: var(--wz-ink); }
.wz-input::placeholder { color: var(--wz-faint); }
.wz-input:hover { border-color: var(--wz-navy-300); }
.wz-input:focus-visible { outline: none; border-color: var(--wz-sky-500); box-shadow: 0 0 0 1px var(--wz-sky-500); border-radius: var(--wz-r-ctl); }
.wz-input[aria-invalid="true"] { border-color: var(--wz-danger); box-shadow: 0 0 0 1px var(--wz-danger); }
.wz-input-number { font-variant-numeric: tabular-nums; }
.wz-field-text > .wz-input, .wz-field-duration > .wz-input { max-width: 480px; }
.wz-textarea { resize: vertical; }
.wz-select { appearance: none; padding-right: 36px; background-image: linear-gradient(45deg, transparent 50%, var(--wz-navy-300) 50%), linear-gradient(135deg, var(--wz-navy-300) 50%, transparent 50%); background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%; background-size: 5px 5px, 5px 5px; background-repeat: no-repeat; }
.wz-input-unit { display: flex; align-items: center; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); }
.wz-input-unit:hover { border-color: var(--wz-navy-300); }
.wz-input-unit:focus-within { border-color: var(--wz-sky-500); box-shadow: 0 0 0 1px var(--wz-sky-500); }
.wz-input-unit:has([aria-invalid="true"]) { border-color: var(--wz-danger); box-shadow: 0 0 0 1px var(--wz-danger); }
.wz-input-unit .wz-input, .wz-input-unit .wz-input:focus-visible, .wz-input-unit .wz-input[aria-invalid="true"] { flex: 1; min-width: 0; min-height: 42px; border: 0; box-shadow: none; background: transparent; }
.wz-unit { flex: none; padding: 0 12px 0 4px; font-size: 15px; color: var(--wz-n-600); white-space: nowrap; }
.wz-field-help { font-size: 14px; line-height: 20px; color: var(--wz-n-600); }
.wz-field-error { font-size: 14px; line-height: 20px; color: var(--wz-danger); font-weight: 500; }
.wz-radios { display: flex; flex-direction: column; gap: 8px; }
.wz-radios-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); }
.wz-radio-row { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); cursor: pointer; font-size: 16px; color: var(--wz-navy-500); background: var(--wz-paper); transition: background 120ms, border-color 120ms; }
.wz-radio-row:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-radio-row:has(.wz-radio:checked) { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); font-weight: 500; }
.wz-radio-row:has(.wz-radio:focus-visible) { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; }
/* a chosen chip is filled: after the radio rows, which have the same weight */
.wz-display-chips :is(.wz-option-check, .wz-radio-row):has(:checked) { background: var(--wz-sky-700); border-color: var(--wz-sky-700); box-shadow: none; color: var(--wz-on-fill); }
.wz-display-chips :is(.wz-option-check, .wz-radio-row):has(:checked) :is(.wz-choice-mark, .wz-option-icon) { color: var(--wz-on-fill); }
.wz-seg-group { display: inline-flex; align-self: flex-start; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); background: var(--wz-paper); overflow: hidden; }
.wz-seg-option { position: relative; display: flex; cursor: pointer; }
.wz-seg-option + .wz-seg-option { border-left: 1px solid var(--wz-n-300); }
.wz-seg-text { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 42px; min-width: 76px; padding: 0 16px; font-size: 15px; font-weight: 500; color: var(--wz-navy-500); transition: background 120ms, color 120ms; }
.wz-seg-text .wz-icon { display: none; }
.wz-seg-option:hover .wz-seg-text { background: var(--wz-sky-50); }
.wz-seg-option input:checked + .wz-seg-text { background: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-seg-option input:checked + .wz-seg-text .wz-icon { display: block; }
.wz-seg-option input:focus-visible + .wz-seg-text { outline: 2px solid var(--wz-navy-500); outline-offset: -4px; border-radius: var(--wz-r-box); }
/* a form field with display: segments: equal parts that fit the field, also four of them on a phone */
.wz-seg-group.wz-display-segments { display: grid; width: 100%; align-self: stretch; }
.wz-display-segments .wz-seg-text { flex: 1; min-width: 0; padding: 6px 10px; text-align: center; overflow-wrap: anywhere; }
.wz-group { border: 1px solid var(--wz-n-200) !important; border-radius: var(--wz-r-card); padding: 12px 16px 16px !important; display: flex; flex-direction: column; gap: 12px; }
.wz-group > legend { padding: 0 6px !important; margin-left: -6px; color: var(--wz-navy-500); }

/* ------------------------------------------------------------ form mode: lists */
.wz-list-block { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.wz-list-block + .wz-list-block { padding-top: 8px; }
.wz-list-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-height: 36px; }
.wz-list-title { display: flex; align-items: center; gap: 8px; font-size: 18px; line-height: 26px; font-weight: 500; color: var(--wz-navy-500); }
.wz-count { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; padding: 1px 8px; border-radius: 999px; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 12px; line-height: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
.wz-add { align-self: flex-start; }
.wz-empty { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; padding: 16px; border: 1px dashed var(--wz-navy-300); border-radius: var(--wz-r-card); background: var(--wz-sand); }
.wz-empty-text { font-size: 15px; line-height: 22px; color: var(--wz-n-600); }
.wz-items { display: flex; flex-direction: column; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); overflow: clip; }
.wz-item + .wz-item { border-top: 1px solid var(--wz-n-200); }
.wz-item-toggle { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 12px; border: 0; background: none; text-align: left; color: var(--wz-navy-500); }
.wz-item-toggle:hover { background: var(--wz-sky-50); }
.wz-item-toggle:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-item-toggle .wz-icon-chevron { color: var(--wz-navy-300); transition: transform 120ms; }
.wz-item-toggle[aria-expanded="true"] .wz-icon-chevron { transform: rotate(90deg); }
.wz-item-no { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 999px; background: var(--wz-navy-50); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.wz-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.wz-item-title { font-size: 15px; line-height: 22px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wz-item-summary { font-size: 13px; line-height: 18px; color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@media (min-width: 600px) { .wz-item-text { flex-direction: row; align-items: baseline; gap: 12px; } .wz-item-title { flex: none; max-width: 60%; } .wz-item-summary { display: block; font-size: 14px; line-height: 20px; white-space: nowrap; text-overflow: ellipsis; } }
.wz-item-flag { display: none; flex: none; padding: 2px 10px; border-radius: 999px; background: var(--wz-danger-bg); color: var(--wz-danger); font-size: 12px; line-height: 16px; font-weight: 500; }
.wz-item.has-problem .wz-item-flag { display: inline-flex; }
.wz-item.is-open > .wz-item-head .wz-item-toggle { background: var(--wz-sand); }
.wz-item.is-open > .wz-item-head .wz-item-no { background: var(--wz-fill-strong); color: var(--wz-on-fill); }
.wz-item-body { display: flex; flex-direction: column; gap: 16px; padding: 16px 12px 12px; border-top: 1px solid var(--wz-n-200); }
@media (min-width: 600px) { .wz-item-body { padding: 20px 16px 12px; } }
.wz-item-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid var(--wz-n-200); }
.wz-item-tools-right { display: flex; gap: 2px; margin-left: auto; }
.wz-icon-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--wz-r-box); background: none; color: var(--wz-n-600); transition: background 120ms, color 120ms; }
.wz-icon-btn:hover:not(:disabled) { background: var(--wz-navy-50); color: var(--wz-navy-500); }
.wz-icon-btn[data-action="remove"]:hover:not(:disabled) { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-icon-btn:disabled { color: var(--wz-n-300); }
.wz-list-nested { padding: 12px; border-radius: var(--wz-r-card); background: var(--wz-sand); }
.wz-list-nested .wz-list-title { font-size: 15px; line-height: 22px; }
.wz-list-nested .wz-list-head { min-height: 0; }
.wz-list-nested .wz-empty { background: var(--wz-paper); padding: 12px; }
.wz-values { display: flex; flex-direction: column; gap: 8px; }
.wz-value-item { display: flex; align-items: flex-start; gap: 4px; }
.wz-value-item > .wz-cell { flex: 1; max-width: 480px; }
/* a small flat group as rows of a table */
.wz-rows { display: flex; flex-direction: column; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); overflow: clip; }
.wz-row { display: grid; align-items: center; gap: 4px 8px; padding: 6px 4px 6px 8px; }
.wz-row + .wz-row { border-top: 1px solid var(--wz-n-200); }
.wz-row-head { padding-top: 7px; padding-bottom: 7px; background: var(--wz-sand); font-size: 13px; line-height: 20px; font-weight: 500; color: var(--wz-n-600); }
/* a long column name takes a second line: it is not cut */
.wz-row-head { align-items: end; }
.wz-row-th { min-width: 0; padding-left: 2px; overflow-wrap: break-word; }
.wz-row-unit { margin-left: 4px; font-weight: 400; }
.wz-row-no { font-size: 12px; font-weight: 700; color: var(--wz-n-500); text-align: center; font-variant-numeric: tabular-nums; }
/* the number of an item is its handle: drag it to move the item */
.wz-drag { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.wz-row-no.wz-drag { align-self: stretch; display: inline-flex; align-items: center; justify-content: center; min-width: 24px; min-height: 36px; border-radius: var(--wz-r-ctl); }
.wz-row-no.wz-drag:hover, .wz-item-no.wz-drag:hover { background: var(--wz-navy-100, var(--wz-navy-50)); color: var(--wz-navy-500); }
.wz-value-no { flex: none; margin-top: 4px; }
.wz-dragging { position: relative; z-index: 2; background: var(--wz-paper); box-shadow: 0 6px 18px rgba(0, 32, 70, 0.18); border-radius: var(--wz-r-box); opacity: 0.96; }
.wz-dragging .wz-drag { cursor: grabbing; }
.wz-sorting { user-select: none; -webkit-user-select: none; }
.wz-drop-before { box-shadow: inset 0 3px 0 var(--wz-navy-500); }
.wz-drop-after { box-shadow: inset 0 -3px 0 var(--wz-navy-500); }
@media (prefers-reduced-motion: no-preference) { .wz-sorting > [data-item]:not(.wz-dragging) { transition: box-shadow 80ms; } }
/* search in a long list and in a long choice list */
.wz-search { min-height: 36px; max-width: 240px; padding: 5px 10px; font-size: 14px; line-height: 20px; }
.wz-list-head .wz-search { flex: 1 1 140px; margin-left: auto; }
.wz-choice-search { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-bottom: 4px; }
.wz-search-status { font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-row-tools { display: flex; justify-content: flex-end; }
.wz-row-tools .wz-icon-btn { width: 36px; height: 36px; }
.wz-row-errors { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 2px; padding: 0 4px 2px 34px; }
.wz-row-errors:not(:has(.wz-field-error:not([hidden]))) { display: none; }
.wz-cell { min-width: 0; }
.wz-cell .wz-input { min-height: 40px; padding: 6px 9px; font-size: 15px; line-height: 22px; }
.wz-cell .wz-select { padding-right: 26px; background-position: calc(100% - 14px) 50%, calc(100% - 9px) 50%; }
.wz-cell .wz-seg-group { display: flex; }
.wz-cell .wz-seg-option { flex: 1; }
.wz-cell .wz-seg-text { flex: 1; min-height: 38px; min-width: 0; padding: 0 8px; font-size: 14px; }
.wz-cell .wz-seg-option input:checked + .wz-seg-text .wz-icon { display: none; }
.wz-row:focus-within { background: var(--wz-sky-50); }
.wz-row-head:focus-within { background: var(--wz-sand); }
/* the rows of an outline are not rows of a table */
.wz-tree .wz-route-line > .wz-row, .wz-tree :is(.wz-route-part, .wz-route-group) > .wz-row { align-items: start; gap: 8px; padding: 5px 6px; }

/* what was entered on the earlier steps */
.wz-sofar { margin-top: 16px; padding: 16px 16px 8px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
@media (min-width: 600px) { .wz-sofar { padding: 20px 32px 12px; } }
.wz-sofar .wz-h3 { margin-bottom: 4px; }
.wz-sofar-item { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 0; border-top: 1px solid var(--wz-n-200); }
.wz-sofar-item:first-child { border-top: 0; }
.wz-sofar-text { min-width: 0; display: flex; flex-direction: column; }
.wz-sofar-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); }
.wz-sofar-summary { font-size: 14px; line-height: 20px; color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz-sofar .wz-link { flex: none; min-height: 36px; }

/* ------------------------------------------------------------ form mode: result */
.wz-outcome { display: flex; flex-direction: column; gap: 12px; padding: 20px 16px; border-radius: var(--wz-r-card); background: var(--wz-navy-50); }
@media (min-width: 600px) { .wz-outcome { padding: 24px; } }
.wz-outcome .wz-kicker { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-outcome .wz-proposed { background: var(--wz-paper); }
.wz-outcome-positive { background: var(--wz-success-bg); }
.wz-outcome-positive .wz-title, .wz-outcome-positive .wz-stat-main dd { color: var(--wz-success-ink); }
.wz-outcome-caution { background: var(--wz-warning-bg); }
.wz-outcome-caution .wz-title, .wz-outcome-caution .wz-stat-main dd { color: var(--wz-warning-ink); }
.wz-outcome-negative { background: var(--wz-danger-bg); }
.wz-outcome-negative .wz-title, .wz-outcome-negative .wz-stat-main dd { color: var(--wz-danger-ink); }
.wz-outcome-value { font-size: 15px; line-height: 22px; color: var(--wz-n-600); }
.wz-outcome-value strong { color: var(--wz-ink); font-weight: 500; }
.wz-stats { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 0; }
.wz-stat { flex: 1 1 150px; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 10px 14px 12px; border-radius: var(--wz-r-box); background: var(--wz-paper); }
.wz-stat dt { font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-stat dd { font-size: 20px; line-height: 28px; font-weight: 500; color: var(--wz-navy-500); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.wz-stat-main { flex-basis: 100%; padding: 12px 16px 14px; }
.wz-stat-main dd { font-size: 30px; line-height: 38px; font-weight: 700; letter-spacing: -0.01em; }
.wz-outcome-more { padding: 2px 14px; border-radius: var(--wz-r-box); background: var(--wz-paper); }
.wz-outcome-more > .wz-v-scroll, .wz-outcome-more > .wz-v-block { margin: 12px 0; }
.wz-outcome-more > .wz-v-chips, .wz-outcome-more > .wz-v-lines { padding: 12px 0; }
.wz-reasons { display: flex; flex-direction: column; }
.wz-reasons > .wz-h3, .wz-inputs .wz-h3 { margin-bottom: 8px; }
.wz-reason-list { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); overflow: clip; }
.wz-reason + .wz-reason { border-top: 1px solid var(--wz-n-200); }
.wz-reason > .wz-disclosure-button, .wz-reason-line { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 14px; color: var(--wz-navy-500); font-size: 15px; line-height: 22px; font-weight: 500; }
.wz-reason > .wz-disclosure-button:hover { background: var(--wz-sky-50); color: var(--wz-navy-500); }
.wz-reason > .wz-disclosure-button:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-reason > .wz-disclosure-button > .wz-icon { color: var(--wz-navy-300); }
.wz-reason > .wz-disclosure-button > span, .wz-reason-line { justify-content: space-between; }
.wz-reason > .wz-disclosure-button > span { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.wz-reason-line { padding-left: 40px; gap: 12px; }
.wz-reason-label { min-width: 0; }
.wz-reason .wz-pill { flex: 0 0 auto; max-width: 58%; white-space: normal; text-align: right; font-size: 13px; line-height: 18px; padding: 3px 10px; border-radius: 12px; font-variant-numeric: tabular-nums; }
.wz-reason-body.wz-disclosure-body { display: flex; flex-direction: column; gap: 10px; padding: 2px 14px 14px; }
@media (min-width: 600px) { .wz-reason-body.wz-disclosure-body { padding-left: 40px; } }
.wz-rules { display: flex; flex-direction: column; gap: 4px; }
.wz-rule { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; font-size: 14px; line-height: 22px; color: var(--wz-n-600); }
.wz-rule-no { font-size: 12px; font-weight: 700; color: var(--wz-navy-300); white-space: nowrap; }
.wz-inputs-disclosure { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); overflow: clip; }
.wz-inputs-disclosure > .wz-disclosure-button { min-height: 48px; padding: 8px 14px; color: var(--wz-navy-500); font-weight: 700; }
.wz-inputs-disclosure > .wz-disclosure-button:hover { background: var(--wz-sky-50); }
.wz-inputs-disclosure > .wz-disclosure-button > .wz-icon { color: var(--wz-navy-300); }
.wz-inputs-disclosure > .wz-disclosure-button:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-summary.wz-disclosure-body { display: flex; flex-direction: column; gap: 20px; padding: 4px 14px 16px; }
.wz-summary-group { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.wz-summary-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 2px; border-bottom: 2px solid var(--wz-navy-50); }
.wz-summary-head .wz-h4 { margin: 0; font-size: 15px; }
.wz-result .wz-export { display: contents; }
.wz-result-bar { position: sticky; bottom: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 12px 16px; border-top: 1px solid var(--wz-n-200); border-radius: 0 0 var(--wz-r-card) var(--wz-r-card); background: var(--wz-glass); box-shadow: 0 -6px 16px rgba(0, 55, 85, 0.06); }
@media (min-width: 600px) { .wz-result-bar { padding: 12px 32px; } }
.wz-result-bar .wz-export-buttons { margin-left: auto; justify-content: flex-end; }
/* a sticky bar needs a card that clips but does not scroll (overflow: hidden makes the card the scroller of the bar) */
.wz-card.wz-result { overflow: clip; }
/* look.buttons: "end" keeps the bar at the end of the card, where the page scrolls it. "top" puts it in the card, under the result. */
.wz-result-bar.wz-buttons-end { position: static; box-shadow: none; }
.wz-result-bar.wz-buttons-top { position: static; padding: 12px 0; border-top: 1px solid var(--wz-n-200); border-bottom: 1px solid var(--wz-n-200); border-radius: 0; background: none; box-shadow: none; }
@media (max-width: 899px) {
  /* a narrow bar keeps one line: the less used actions show their icon only (the name stays for screen readers and as a tooltip) */
  .wz-result-bar { flex-wrap: nowrap; }
  .wz-result-bar .wz-export-buttons { flex-wrap: nowrap; }
  .wz-result-bar .wz-export-buttons .wz-btn:not(.wz-btn-primary) { padding: 0; width: 44px; }
  .wz-result-bar .wz-export-buttons .wz-btn:not(.wz-btn-primary) .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
/* with a Submit button the bar has one action more: the same one line, at each width. The group of buttons may still wrap: the message after Submit takes a line of its own. */
.wz-result-bar:has(.wz-export-buttons .wz-btn-primary) { flex-wrap: nowrap; }
.wz-result-bar .wz-export-buttons:has(.wz-btn-primary) .wz-btn:not(.wz-btn-primary) { padding: 0; width: 44px; }
.wz-result-bar .wz-export-buttons:has(.wz-btn-primary) .wz-btn:not(.wz-btn-primary) .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 479px) {
  /* a phone: Back is an arrow. Each action that the sidecar asks for stays (Print too, 1.23.1). The actions flow
     after Back, at the right, and go on in a second line when they do not fit in one. */
  .wz-result-bar, .wz-result-bar:has(.wz-export-buttons .wz-btn-primary) { flex-wrap: wrap; justify-content: flex-end; padding: 10px 12px; gap: 8px; }
  .wz-result-bar .wz-export-buttons { display: contents; }
  .wz-result-bar > :first-child { margin-right: auto; }
  .wz-result-bar .wz-submit-status { order: 1; }
  .wz-result-bar .wz-btn-primary { padding: 0 14px; }
  .wz-result-bar > .wz-btn { padding: 0; width: 44px; }
  .wz-result-bar > .wz-btn .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}

/* ------------------------------------------------------------ "?" tips and help texts */
.wz-tip-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; margin-left: 2px; border: 1px solid var(--wz-n-300); border-radius: 999px; background: var(--wz-paper); color: var(--wz-accent-text); vertical-align: middle; transition: background 120ms, border-color 120ms, color 120ms; }
.wz-tip-btn:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-tip-btn[aria-expanded="true"] { background: var(--wz-sky-700); border-color: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-tip-btn:focus-visible { border-radius: 999px; }
.wz-tip-btn .wz-icon path { stroke-width: 1.9; }
.wz-title .wz-tip-btn { position: relative; top: -3px; margin-left: 8px; }
.wz-list-title .wz-tip-btn { margin-left: 0; }
.wz-tip-slot { position: absolute; width: 0; height: 0; }
.wz-tip-slot-inline { position: static; }
.wz-tip { position: fixed; z-index: 50; top: 0; left: 0; width: max-content; max-width: min(360px, calc(100vw - 16px)); overflow: auto; overscroll-behavior: contain; padding: 12px 40px 12px 14px; background: var(--wz-paper); color: var(--wz-ink); border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); box-shadow: 0 2px 4px rgba(0, 55, 85, 0.08), 0 10px 28px rgba(0, 55, 85, 0.18); font: 400 14px/20px var(--wz-font); letter-spacing: normal; text-transform: none; text-align: left; white-space: normal; }
.wz-tip-title { font-weight: 600; color: var(--wz-navy-500); margin-bottom: 4px; }
.wz-tip-note { margin-top: 8px; font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-tip-close { position: absolute; top: 6px; right: 6px; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--wz-r-box); background: none; color: var(--wz-n-600); }
.wz-tip-close:hover { background: var(--wz-n-100); color: var(--wz-navy-500); }
.wz-rich { display: flex; flex-direction: column; gap: 8px; }
.wz-rich ol.wz-list { list-style: decimal; padding-left: 22px; }
.wz-rich ol.wz-list > li { padding-left: 2px; }
.wz-rich ol.wz-list > li::before { display: none; }
.wz-rich strong { font-weight: 600; }
.wz-md-link { color: var(--wz-accent-text); text-decoration: underline; text-underline-offset: 2px; }
.wz-md-link:hover { color: var(--wz-sky-800); }
.wz-link-address { font: 13px/20px var(--wz-mono); background: var(--wz-n-100); border-radius: 3px; padding: 1px 5px; color: var(--wz-navy-500); user-select: all; -webkit-user-select: all; overflow-wrap: anywhere; }
.wz-link-copy { border: 0; background: none; padding: 0 2px; color: var(--wz-accent-text); font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.wz-link-status { margin-left: 4px; color: var(--wz-n-600); font-size: 13px; }
.wz-term { display: inline; padding: 0; margin: 0; border: 0; border-radius: 3px; background: none; font: inherit; letter-spacing: inherit; text-align: inherit; color: inherit; text-decoration: underline dotted var(--wz-navy-300); text-decoration-thickness: 1.5px; text-underline-offset: 3px; cursor: help; }
.wz-term:hover { color: var(--wz-sky-800); text-decoration-color: var(--wz-sky-700); }
.wz-term[aria-expanded="true"] { background: var(--wz-sky-50); text-decoration-style: solid; text-decoration-color: var(--wz-sky-700); }
.wz-label-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wz-label-row > .wz-label { min-width: 0; }
.wz-option-row, .wz-choice-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.wz-option-row > .wz-option, .wz-choice-row > .wz-radio-row { flex: 1; min-width: 0; }
.wz-group > legend .wz-tip-btn, .wz-row-th .wz-tip-btn { margin-left: 6px; }

@media (prefers-reduced-motion: reduce) { .wz * { transition: none !important; } }

/* ------------------------------------------------------------ look.layout: the tools of the header */
.wz-top-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px; }
.wz-top-tools:empty { display: none; }
.wz-route-btn .wz-route-btn-count { color: var(--wz-n-600); font-weight: 400; }
.wz-route-btn .wz-route-btn-count::before { content: "·"; margin-right: 6px; }
@media (max-width: 479px) { .wz-route-btn .wz-route-btn-count { display: none; } }

/* ------------------------------------------------------------ a narrow wizard (less than 480 px): one button, and the route from the bottom */
.wz-narrow-nav { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; margin: 0 0 12px; padding: 8px 12px 8px 16px; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-navy-500); text-align: left; }
.wz-narrow-nav:hover { border-color: var(--wz-sky-500); }
.wz-narrow-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.wz-narrow-here { font-size: 15px; line-height: 20px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wz-narrow-where { font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-narrow-bar { flex: none; display: flex; gap: 3px; }
.wz-narrow-bar > i { width: 6px; height: 6px; border-radius: 50%; background: var(--wz-n-300); }
.wz-narrow-bar > i.is-done { background: var(--wz-sky-700); }
.wz-narrow-bar > i.is-now { width: 14px; border-radius: 3px; background: var(--wz-sky-500); }
.wz-narrow-bar.is-line { width: 64px; height: 6px; border-radius: 3px; background: var(--wz-n-300); overflow: hidden; }
.wz-narrow-bar.is-line > i { display: block; height: 100%; border-radius: 0; }
.wz-narrow-open { flex: none; display: inline-flex; align-items: center; gap: 4px; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--wz-accent-text); }
.wz-narrow-open .wz-icon { transform: rotate(90deg); }
.wz[data-w="xs"] .wz-drawer { inset: auto 0 0 0; width: 100%; max-width: 100%; height: auto; max-height: 85%; }
.wz[data-w="xs"] .wz-drawer-box { height: auto; max-height: 85vh; border-radius: 12px 12px 0 0; }
.wz[data-w="xs"] .wz-drawer-head { padding-top: 10px; }
.wz[data-w="xs"] .wz-drawer-head::before { content: ""; position: absolute; top: 6px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: var(--wz-n-300); }
.wz[data-w="xs"] .wz-drawer-box { position: relative; }

/* ------------------------------------------------------------ look.layout: focus */
/* one question, large, in the middle. The route is in a dialog at the side (layout.ts). */
.wz-drawer { position: fixed; inset: 0 auto 0 0; width: min(400px, 100vw); max-width: 100vw; height: 100%; max-height: 100%; margin: 0; padding: 0; border: 0; background: transparent; color: var(--wz-ink); font: 16px/24px var(--wz-font); overflow: visible; }
.wz-drawer::backdrop { background: rgba(0, 25, 40, 0.45); }
.wz-drawer-box { height: 100%; display: flex; flex-direction: column; background: var(--wz-paper); box-shadow: 0 2px 4px rgba(0, 55, 85, 0.08), 0 10px 28px rgba(0, 55, 85, 0.18); }
.wz-drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 14px 8px 10px 20px; border-bottom: 1px solid var(--wz-n-200); }
.wz-drawer-title { display: flex; flex-direction: column; padding-top: 6px; font-size: 16px; line-height: 22px; font-weight: 700; color: var(--wz-navy-500); }
.wz-drawer-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 10px 10px 24px; font-size: 14px; line-height: 20px; }
.wz-layout-focus .wz-main { padding-top: 2vh; }
.wz-layout-focus .wz-title { font-size: 28px; line-height: 36px; }
@media (min-width: 600px) {
  .wz-layout-focus .wz-title { font-size: 34px; line-height: 42px; }
  .wz-layout-focus .wz-card-body { padding: 40px 40px 32px; gap: 28px; }
}
.wz-layout-focus .wz-display-list .wz-option { min-height: 64px; }
.wz-layout-focus :is(.wz-display-list, .wz-display-cards) .wz-option-label { font-size: 18px; line-height: 26px; }
.wz-layout-focus .wz-input { min-height: 48px; font-size: 17px; }
.wz-layout-focus .wz-actions .wz-btn { min-height: 48px; }

/* ------------------------------------------------------------ look.layout: conversation */
/* the answers so far are a log, as in a chat: the question at the left, the answer at the right */
.wz-convo { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 760px; margin: 0 auto; }
.wz-convo-log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.wz-convo-turn { display: flex; flex-direction: column; gap: 6px; }
.wz-convo-ask { align-self: flex-start; max-width: 85%; background: var(--wz-paper); box-shadow: var(--wz-shadow); border-radius: 2px var(--wz-r-card) var(--wz-r-card) var(--wz-r-card); padding: 10px 16px; }
.wz-convo-stage { margin: 0 0 2px; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
.wz-convo-question { margin: 0; font-size: 15px; line-height: 22px; color: var(--wz-navy-500); }
.wz-convo-answer { align-self: flex-end; max-width: 85%; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-end; gap: 4px 14px; background: var(--wz-sky-100); border-radius: var(--wz-r-card) 2px var(--wz-r-card) var(--wz-r-card); padding: 10px 16px; }
.wz-convo-said { margin: 0; font-weight: 500; color: var(--wz-navy-500); overflow-wrap: anywhere; white-space: pre-line; }
.wz-convo-answer .wz-link { padding: 0; font-size: 13px; line-height: 20px; }
.wz-convo-now > .wz-card { border-top-left-radius: 2px; }

/* ------------------------------------------------------------ look.layout: document */
/* all parts in the page: a part that is done is one line, and the part where the user is holds the card */
.wz-doc { display: flex; flex-direction: column; gap: 8px; }
.wz-doc-steps { list-style: none; margin: 0; padding: 0; }
/* a form: the card and the rows are up to 1120 px wide. A row has the title, what was entered (or what a step to come needs) and Change. */
.wz-mode-form.wz-layout-document .wz-body-single, .wz-mode-form.wz-layout-document .wz-top { max-width: 1120px; }
.wz-mode-form.wz-layout-document .wz-step-head > :is(.wz-lead, .wz-intro, p) { max-width: 75ch; }
.wz-doc-row { min-height: 48px; padding: 12px 16px; border-radius: var(--wz-r-card); grid-template-columns: 18px minmax(0, 1fr) auto; gap: 2px 12px; align-items: start; }
.wz-doc-row > .wz-row-text { display: contents; }
.wz-doc-row .wz-row-label { grid-column: 2; grid-row: 1; font-size: 16px; line-height: 22px; }
.wz-doc-row .wz-row-sub { grid-column: 2 / -1; grid-row: 2; font-size: 14px; line-height: 20px; }
.wz-doc-row > .wz-doc-change { grid-column: 3; grid-row: 1; }
/* what a step to come needs: two lines at most */
.wz-doc-step.is-later .wz-row-sub { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row { grid-template-columns: 18px minmax(160px, 0.32fr) minmax(0, 1fr) auto; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row .wz-row-sub { grid-column: 3; grid-row: 1; padding-top: 1px; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row > .wz-doc-change { grid-column: 4; }
.wz-doc-row > .wz-mk { grid-column: 1; grid-row: 1; margin-top: 3px; }
.wz-doc-step.is-done > .wz-doc-row { background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-doc-step.is-done > .wz-doc-row:hover { background: var(--wz-sky-50); }
.wz-doc-step.is-later > .wz-doc-row { padding-top: 8px; padding-bottom: 8px; min-height: 40px; }
.wz-doc-change { align-self: center; font-size: 14px; line-height: 20px; font-weight: 500; color: var(--wz-accent-text); }
.wz-doc-here { margin: 4px 0; }
/* guided: the parts of the route */
.wz-doc-tree { gap: 8px; }
.wz-doc-tree > .wz-route-part { padding: 6px 8px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-doc-tree > .wz-route-part:is(.is-later, .is-skipped) { background: transparent; box-shadow: none; }
.wz-doc-tree > .wz-route-part > .wz-row { min-height: 40px; padding: 8px; font-size: 16px; line-height: 22px; }
.wz-doc-tree > .wz-route-part > .wz-row > .wz-mk { margin-top: 3px; }
.wz-doc-tree > .wz-route-part.is-now { padding-bottom: 10px; }
.wz-doc-tree .wz-doc-here > .wz-card { box-shadow: none; border: 1px solid var(--wz-sky-100); }
.wz-doc-tree .wz-doc-here > .wz-card > .wz-card-body { padding: 20px; gap: 20px; }
@media (max-width: 599px) {
  /* a narrow screen: the lists of the part where the user is do not move to the right, so the card keeps its width */
  .wz-doc-tree .is-now > ol { margin-left: 0; padding-left: 0; border-left: 0; }
}

/* ------------------------------------------------------------ look: theme and density (theme.ts gives the values of a sidecar) */
.wz-surface-white { --wz-page: var(--wz-paper); }
@media screen {
  .wz.wz-dark { color-scheme: dark; --wz-sand: #0E1A22; --wz-sand-2: #13222C; --wz-paper: #16252F; --wz-ink: #E6EDF1; --wz-on-fill: #fff; --wz-navy-50: #1C2E39; --wz-navy-100: #2A3D4A; --wz-navy-300: #8FA9BA; --wz-navy-500: #DCE7EE; --wz-navy-600: #C3D2DB; --wz-fill-strong: #35576B; --wz-n-100: #1E2D37; --wz-n-200: #2A3A45; --wz-n-300: #40525F; --wz-n-500: #8B98A3; --wz-n-600: #A9B5BF; --wz-faint: #7A8893; --wz-sky-800: var(--wz-a-dark-text, #6CCDF2); --wz-accent-text: var(--wz-a-dark-text, #6CCDF2); --wz-sky-500: var(--wz-a-dark-text, #6CCDF2); --wz-accent-hover: var(--wz-a-800, #005F82); --wz-sky-50: var(--wz-a-dark-50, #133140); --wz-sky-100: var(--wz-a-dark-100, #174559); --wz-progress-light: var(--wz-a-dark-100, #174559); --wz-success: #5FBF86; --wz-success-bg: #16301F; --wz-success-ink: #8EDCAE; --wz-warning: #E0A955; --wz-warning-bg: #33270F; --wz-warning-ink: #F5C77E; --wz-danger: #F08A80; --wz-danger-bg: #3A1B19; --wz-danger-ink: #FF9E94; --wz-glass: rgba(22, 37, 47, 0.97); --wz-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 16px rgba(0, 0, 0, 0.3); }
}
@media screen and (prefers-color-scheme: dark) {
  .wz.wz-auto { color-scheme: dark; --wz-sand: #0E1A22; --wz-sand-2: #13222C; --wz-paper: #16252F; --wz-ink: #E6EDF1; --wz-on-fill: #fff; --wz-navy-50: #1C2E39; --wz-navy-100: #2A3D4A; --wz-navy-300: #8FA9BA; --wz-navy-500: #DCE7EE; --wz-navy-600: #C3D2DB; --wz-fill-strong: #35576B; --wz-n-100: #1E2D37; --wz-n-200: #2A3A45; --wz-n-300: #40525F; --wz-n-500: #8B98A3; --wz-n-600: #A9B5BF; --wz-faint: #7A8893; --wz-sky-800: var(--wz-a-dark-text, #6CCDF2); --wz-accent-text: var(--wz-a-dark-text, #6CCDF2); --wz-sky-500: var(--wz-a-dark-text, #6CCDF2); --wz-accent-hover: var(--wz-a-800, #005F82); --wz-sky-50: var(--wz-a-dark-50, #133140); --wz-sky-100: var(--wz-a-dark-100, #174559); --wz-progress-light: var(--wz-a-dark-100, #174559); --wz-success: #5FBF86; --wz-success-bg: #16301F; --wz-success-ink: #8EDCAE; --wz-warning: #E0A955; --wz-warning-bg: #33270F; --wz-warning-ink: #F5C77E; --wz-danger: #F08A80; --wz-danger-bg: #3A1B19; --wz-danger-ink: #FF9E94; --wz-glass: rgba(22, 37, 47, 0.97); --wz-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 16px rgba(0, 0, 0, 0.3); }
}
.wz-compact .wz-card-body { padding: 16px 16px 20px; gap: 16px; }
@media (min-width: 600px) { .wz-compact .wz-card-body { padding: 20px 24px 24px; gap: 16px; } }
.wz-compact.wz-mode-form .wz-card-body, .wz-compact .wz-form { gap: 16px; }
.wz-compact .wz-fields { gap: 14px 12px; }
.wz-compact .wz-title { font-size: 22px; line-height: 28px; }
@media (min-width: 600px) { .wz-compact .wz-title { font-size: 24px; line-height: 32px; } }
.wz-compact .wz-option { min-height: 44px; padding: 8px 12px 8px 14px; }
.wz-compact .wz-options, .wz-compact .wz-fieldset { gap: 6px; }
.wz-compact :is(.wz-display-cards, .wz-display-tiles) { gap: 8px; }
.wz-compact .wz-display-cards :is(.wz-option, .wz-radio-row) { min-height: 80px; padding: 12px; }
.wz-compact .wz-display-tiles :is(.wz-option, .wz-radio-row) { min-height: 104px; padding: 12px 8px; }
.wz-compact .wz-display-chips :is(.wz-option, .wz-radio-row) { min-height: 36px; padding: 4px 12px; }
.wz-compact .wz-display-segments .wz-option { min-height: 40px; }
.wz-compact .wz-radio-row { min-height: 36px; padding: 6px 12px; }
/* only the height: the room at the sides stays, so the arrow of a list box keeps its place */
.wz-compact .wz-input { min-height: 36px; padding-top: 6px; padding-bottom: 6px; }
.wz-compact .wz-btn { min-height: 36px; }

@media print {
  .wz { background: #fff; padding: 0; font-size: 11pt; line-height: 1.45; }
  .wz-top, .wz-body { max-width: none; }
  .wz-body, .wz-body:not(.wz-body-single) { display: block; }
  .wz-card, .wz-route { box-shadow: none; border: 1px solid var(--wz-n-300); margin-bottom: 12pt; break-inside: auto; }
  .wz-body:not(.wz-body-single) { display: flex; flex-direction: column; }
  .wz-route { order: 2; position: static; max-height: none; overflow: visible; }
  .wz-with-panel { display: block; }
  .wz-help-panel { position: static; max-height: none; overflow: visible; box-shadow: none; border: 1px solid var(--wz-n-300); margin-top: 12pt; }
  .wz-tip-btn, .wz-tip-slot, .wz-link-copy, .wz-link-status { display: none !important; }
  .wz-term { text-decoration: none; }
  .wz-route-btn, .wz-doc-change, .wz-drawer { display: none !important; }
  .wz-doc-step.is-done > .wz-doc-row, .wz-doc-tree > .wz-route-part { box-shadow: none; border: 1px solid var(--wz-n-300); }
  .wz-actions, .wz-restart, .wz-export, .wz-link, .wz-export + .wz-actions, .wz-icon-chevron, .wz-tabs, .wz-overview-bar, .wz-narrow-nav, .wz-col, .wz-board, .wz-band, .wz-result-bar, .wz-sofar { display: none !important; }
  .wz-cols-row { display: block; }
  .wz-result .wz-card-body > .wz-h3:last-of-type { display: none; }
  .wz .wz-disclosure-body[hidden] { display: flex !important; }
  .wz .wz-route-disclosure > .wz-disclosure-body[hidden] { display: block !important; }
  .wz .wz-tree :is(.wz-route-part, .wz-route-group) > ol[hidden] { display: flex !important; }
  .wz-disclosure-button { min-height: 0; padding-top: 8pt !important; padding-bottom: 4pt !important; color: var(--wz-navy-500); }
  .wz-design, .wz-rule, .wz-stat, .wz-v-table tr, .wz-gate, .wz-route-line { break-inside: avoid; }
  .wz-title { font-size: 18pt; line-height: 1.25; }
  .wz * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

/** Adds the wizard style to a document once. Not needed in the compiled HTML file, which has the style inline. */
export function injectWizardStyles(doc: Document = document): void {
  if (doc.querySelector('style[data-wizard-style]')) return;
  const style = doc.createElement('style');
  style.setAttribute('data-wizard-style', '');
  style.textContent = WIZARD_CSS;
  doc.head.appendChild(style);
}

/** All styles of the wizard. Every rule starts with a `.wz` class. */
export const WIZARD_CSS = BASE_CSS + VALUE_VIEW_CSS;
