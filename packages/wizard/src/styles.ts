/**
 * The style of the wizard, as text. Style A "Nordic light" of the DMN Workbench.
 * Every rule starts with `.wz`, so the style can live inside the workbench without side effects.
 * "Danske Text" is used when it is installed on the machine; no font file is part of this package.
 */
import { VALUE_VIEW_CSS } from './value-view';

const BASE_CSS = /* css */ `
.wz {
  color-scheme: light;
  --wz-cerulean-50: #E6F6FC; --wz-cerulean-100: #C3E9F8; --wz-cerulean-500: #009EDC; --wz-cerulean-700: #0077A4; --wz-cerulean-800: #005F82;
  --wz-prussian-50: #E6EDF1; --wz-prussian-100: #C3D2DB; --wz-prussian-300: #5C7F96; --wz-prussian-500: #003755; --wz-prussian-600: #002E48;
  --wz-progress-light: #C3E0EB; --wz-pampas: #F6F4F2; --wz-pampas-2: #EEEAE5;
  --wz-n-100: #F3F4F6; --wz-n-200: #E5E7EB; --wz-n-300: #D1D5DB; --wz-n-500: #6B7280; --wz-n-600: #4B5563; --wz-ink: #222222;
  --wz-success: #2E7D4F; --wz-success-bg: #E8F3EC; --wz-warning: #8A5714; --wz-warning-bg: #FBF1E1; --wz-danger: #B3261E; --wz-danger-bg: #FBE9E8;
  --wz-font: "Danske Text", "Inter", system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  --wz-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --wz-shadow: 0 1px 2px rgba(0, 55, 85, 0.06), 0 4px 16px rgba(0, 55, 85, 0.05);
  box-sizing: border-box; min-height: 100%; background: var(--wz-pampas); color: var(--wz-ink);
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
.wz :focus-visible { outline: 2px solid var(--wz-cerulean-500); outline-offset: 2px; border-radius: 2px; }
.wz .wz-title:focus, .wz .wz-alert:focus { outline: none; }
.wz ::selection { background: var(--wz-cerulean-100); color: var(--wz-prussian-500); }
.wz code { font: 13px/20px var(--wz-mono); background: var(--wz-n-100); border-radius: 3px; padding: 1px 5px; color: var(--wz-prussian-500); }
.wz-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.wz-muted { color: var(--wz-n-600); }
.wz-icon { flex: none; }

/* ------------------------------------------------------------ header */
.wz-top { max-width: 1120px; margin: 0 auto; padding: 20px 0 16px; display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 24px; }
.wz-top-text { min-width: 0; flex: 1 1 280px; display: flex; flex-direction: column; gap: 4px; }
.wz-app-title { font-size: 18px; line-height: 28px; font-weight: 700; color: var(--wz-prussian-500); letter-spacing: -0.005em; }
.wz-disclaimer { display: flex; gap: 6px; align-items: flex-start; font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-disclaimer .wz-icon { margin-top: 2px; color: var(--wz-prussian-300); }

/* ------------------------------------------------------------ layout */
.wz-body { max-width: 1120px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.wz-body-single { max-width: 680px; }
.wz-body-single ~ .wz-top, .wz:has(.wz-body-single) .wz-top { max-width: 680px; }
.wz-main, .wz-side { min-width: 0; }
.wz-side { display: flex; flex-direction: column; gap: 16px; }
@media (min-width: 960px) {
  .wz { padding: 0 32px 64px; }
  .wz-body:not(.wz-body-single) { grid-template-columns: minmax(0, 1fr) 368px; gap: 24px; }
  .wz-side { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; padding-bottom: 2px; }
}

/* ------------------------------------------------------------ card */
.wz-card { background: #fff; border-radius: 8px; box-shadow: var(--wz-shadow); overflow: hidden; }
.wz-card-body { padding: 20px 16px 24px; display: flex; flex-direction: column; gap: 20px; }
@media (min-width: 600px) { .wz-card-body { padding: 28px 32px 32px; gap: 24px; } }
.wz-progress { display: flex; gap: 3px; }
.wz-seg { flex: 1; height: 8px; background: var(--wz-progress-light); }
.wz-seg.is-done { background: var(--wz-cerulean-700); }
.wz-seg.is-current { background: var(--wz-cerulean-500); }
.wz-intro { font-size: 16px; line-height: 24px; color: var(--wz-n-600); padding-bottom: 20px; border-bottom: 1px solid var(--wz-n-200); }
.wz-kicker { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-bottom: -16px; }
.wz-title { font-size: 24px; line-height: 32px; font-weight: 500; color: var(--wz-prussian-500); letter-spacing: -0.01em; text-wrap: balance; }
@media (min-width: 600px) { .wz-title { font-size: 28px; line-height: 36px; } }
.wz-about { display: flex; flex-wrap: wrap; gap: 8px; margin-top: -8px; }
.wz-about-item { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 12px; border-radius: 999px; background: var(--wz-prussian-50); font-size: 14px; line-height: 20px; }
.wz-about dt { color: var(--wz-n-600); font-size: 12px; }
.wz-about dd { color: var(--wz-prussian-500); font-weight: 500; }
.wz-h3 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-prussian-500); letter-spacing: 0.02em; margin-bottom: 6px; }
.wz-h4 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-prussian-500); margin: 12px 0 4px; }
.wz-h4:first-child { margin-top: 0; }
.wz-why { display: flex; flex-direction: column; gap: 4px; color: var(--wz-n-600); font-size: 15px; }
.wz-why .wz-h3 { margin-bottom: 2px; }
.wz-source { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-top: 2px; }
.wz-source-label { font-weight: 500; color: var(--wz-prussian-500); }
.wz-before { background: var(--wz-pampas); border-radius: 6px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; font-size: 15px; }
.wz-before .wz-h3 { margin-bottom: 0; }
.wz-check-text { font-weight: 500; color: var(--wz-ink); }
.wz-recovery { color: var(--wz-ink); }
.wz-help { color: var(--wz-n-600); }
.wz-list { display: flex; flex-direction: column; gap: 4px; padding-left: 0; }
.wz-list > li { position: relative; padding-left: 18px; }
.wz-list > li::before { content: ""; position: absolute; left: 4px; top: 10px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-prussian-300); }
.wz-lens-list { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.wz-lens { border: 1px solid var(--wz-n-200); border-radius: 6px; padding: 10px 12px; font-size: 14px; line-height: 20px; }
.wz-lens dt { font-weight: 500; color: var(--wz-prussian-500); }
.wz-lens dd { color: var(--wz-n-600); }
.wz-alert { background: var(--wz-danger-bg); color: var(--wz-danger); border-radius: 6px; padding: 10px 14px; font-size: 14px; line-height: 20px; font-weight: 500; }

/* ------------------------------------------------------------ options */
.wz-options { display: flex; flex-direction: column; gap: 8px; }
.wz-fieldset { display: flex; flex-direction: column; gap: 8px; }
.wz-hint { font-size: 14px; line-height: 20px; color: var(--wz-n-600); padding-bottom: 8px !important; }
.wz-option { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 12px 14px 12px 16px; text-align: left; background: #fff; border: 1px solid var(--wz-n-300); border-radius: 6px; color: var(--wz-prussian-500); transition: background 120ms, border-color 120ms, box-shadow 120ms; }
.wz-option:hover { background: var(--wz-cerulean-50); border-color: var(--wz-cerulean-500); }
.wz-option:active { background: var(--wz-cerulean-100); }
.wz-option .wz-icon-chevron { color: var(--wz-prussian-300); margin-left: auto; }
.wz-option:hover .wz-icon-chevron { color: var(--wz-cerulean-700); }
.wz-option.is-before { border-color: var(--wz-cerulean-700); box-shadow: inset 0 0 0 1px var(--wz-cerulean-700); background: var(--wz-cerulean-50); }
.wz-option .wz-tag { margin-left: auto; }
.wz-option .wz-tag + .wz-icon-chevron { margin-left: 0; }
.wz-option-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.wz-option-label { font-size: 16px; line-height: 24px; font-weight: 500; }
.wz-option-desc { font-size: 14px; line-height: 20px; color: var(--wz-n-600); font-weight: 400; }
.wz-option-check { cursor: pointer; }
.wz-option-check:has(.wz-check:checked) { border-color: var(--wz-cerulean-700); box-shadow: inset 0 0 0 1px var(--wz-cerulean-700); background: var(--wz-cerulean-50); }
.wz-option-check:has(.wz-check:focus-visible) { outline: 2px solid var(--wz-cerulean-500); outline-offset: 2px; }
.wz-check, .wz-radio { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--wz-cerulean-700); }
.wz-or { display: flex; flex-direction: column; gap: 8px; }
.wz-or-label { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--wz-n-600); margin: 4px 0; }
.wz-or-label::before, .wz-or-label::after { content: ""; flex: 1; height: 1px; background: var(--wz-n-200); }
.wz-tag { flex: none; font-size: 12px; line-height: 16px; padding: 2px 8px; border-radius: 999px; background: #fff; border: 1px solid var(--wz-cerulean-700); color: var(--wz-cerulean-800); font-weight: 500; white-space: nowrap; }

/* ------------------------------------------------------------ buttons */
.wz-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 1px solid var(--wz-n-300); border-radius: 4px; background: #fff; color: var(--wz-prussian-500); font-size: 15px; font-weight: 500; white-space: nowrap; transition: background 120ms, border-color 120ms; }
.wz-btn:hover:not(:disabled) { background: var(--wz-n-100); }
.wz-btn:disabled { color: #8a919c; border-color: var(--wz-n-200); background: var(--wz-n-100); }
.wz-btn-primary { border-color: transparent; background: var(--wz-cerulean-700); color: #fff; padding: 0 22px; }
.wz-btn-primary:hover:not(:disabled) { background: var(--wz-cerulean-800); }
.wz-btn-ghost { border-color: transparent; background: transparent; }
.wz-btn-ghost:hover:not(:disabled) { background: var(--wz-prussian-50); }
.wz-btn-sm { min-height: 36px; padding: 0 12px; font-size: 14px; }
.wz-restart { margin-right: -12px; }
.wz-link { border: 0; background: none; padding: 4px 0; color: var(--wz-cerulean-700); font-size: 14px; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }
.wz-link:hover { color: var(--wz-cerulean-800); }
.wz-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding-top: 4px; }
.wz-actions:has(> span:first-child:empty):not(:has(.wz-actions-right > *)) { display: none; }
.wz-actions-right { display: flex; gap: 12px; margin-left: auto; }
.wz-options + .wz-actions { margin-top: 20px; }

/* ------------------------------------------------------------ disclosure */
.wz-disclosure-button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 0; border: 0; background: none; text-align: left; color: var(--wz-cerulean-700); font-size: 15px; font-weight: 500; }
.wz-disclosure-button:hover { color: var(--wz-cerulean-800); }
.wz-disclosure-button .wz-icon { transition: transform 120ms; }
.wz-disclosure-button[aria-expanded="true"] .wz-icon { transform: rotate(90deg); }
.wz-details { border-top: 1px solid var(--wz-n-200); }
.wz-details .wz-disclosure-body { padding: 4px 0 8px 24px; font-size: 15px; color: var(--wz-n-600); display: flex; flex-direction: column; gap: 4px; }
.wz-details .wz-disclosure-body > div { display: flex; flex-direction: column; gap: 4px; }

/* ------------------------------------------------------------ pills and states */
.wz-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.wz-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; background: var(--wz-n-100); color: var(--wz-n-600); white-space: nowrap; }
.wz-status-provisional, .wz-pill-value { background: var(--wz-prussian-50); color: var(--wz-prussian-500); }
.wz-status-blocked { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-pill-compared { background: var(--wz-cerulean-50); color: var(--wz-cerulean-800); }
.wz-pill-preferred { background: var(--wz-prussian-500); color: #fff; }
.wz-pill-mitigation, .wz-pill-warn { background: var(--wz-warning-bg); color: var(--wz-warning); }
.wz-pill-here { background: var(--wz-cerulean-700); color: #fff; }
.wz-proposed { display: inline-block; padding: 1px 10px; border: 1px dashed var(--wz-prussian-300); border-radius: 999px; background: var(--wz-pampas); color: var(--wz-prussian-500); font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.wz-state { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px 2px 7px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; border: 1px solid transparent; }
.wz-state-met { background: var(--wz-success-bg); color: var(--wz-success); }
.wz-state-mitigated { background: var(--wz-warning-bg); color: var(--wz-warning); border-style: dashed; border-color: currentColor; }
.wz-state-failed { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-state-unknown { background: var(--wz-n-100); color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-waiting { background: #fff; color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-skipped { background: #fff; color: var(--wz-n-500); border-style: dashed; border-color: var(--wz-n-300); }
.wz-gates { display: flex; flex-direction: column; }
.wz-gate { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 7px 0; border-top: 1px solid var(--wz-n-200); font-size: 14px; line-height: 20px; }
.wz-gate:first-child { border-top: 0; }
.wz-gate-label { min-width: 0; }

/* ------------------------------------------------------------ result */
.wz-callout { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px dashed var(--wz-prussian-300); border-radius: 6px; background: var(--wz-pampas); font-size: 14px; line-height: 20px; color: var(--wz-prussian-500); }
.wz-callout .wz-icon { margin-top: 2px; }
.wz-next { font-size: 17px; line-height: 26px; }
.wz-preferred p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-designs { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.wz-design { border: 1px solid var(--wz-n-200); border-radius: 6px; padding: 14px 16px 8px; display: flex; flex-direction: column; gap: 8px; }
.wz-design.is-compared { border-color: var(--wz-prussian-100); }
.wz-design-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.wz-design-title, .wz-finding-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-prussian-500); margin: 0; }
.wz-blocked { font-size: 14px; line-height: 20px; color: var(--wz-danger); }
.wz-design .wz-details { margin-top: auto; }
.wz-export { display: flex; flex-direction: column; gap: 10px; margin-top: -18px; }
.wz-export-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.wz-export-status { font-size: 14px; line-height: 20px; color: var(--wz-success); font-weight: 500; min-height: 0; }
.wz-export-status:empty { display: none; }
.wz-note { font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-record-panel { display: flex; flex-direction: column; gap: 6px; }
.wz-record-text { width: 100%; padding: 12px; border: 1px solid var(--wz-n-300); border-radius: 4px; background: var(--wz-pampas); font: 12px/18px var(--wz-mono); color: var(--wz-ink); resize: vertical; }

/* ------------------------------------------------------------ side panels */
.wz-panel { background: #fff; border-radius: 8px; box-shadow: var(--wz-shadow); }
.wz-panel-disclosure > .wz-disclosure-button { padding: 0 16px; min-height: 48px; color: var(--wz-prussian-500); }
.wz-panel-title { font-size: 15px; font-weight: 700; }
.wz-panel-disclosure > .wz-disclosure-body { padding: 0 16px 16px; font-size: 14px; line-height: 20px; }
.wz-trail { display: flex; flex-direction: column; counter-reset: wz-trail; }
.wz-trail-item { counter-increment: wz-trail; border-top: 1px solid var(--wz-n-200); }
.wz-trail-item:first-child { border-top: 0; }
.wz-trail-button { position: relative; display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; column-gap: 6px; width: 100%; padding: 8px 4px 8px 0; border: 0; background: none; text-align: left; border-radius: 4px; }
.wz-trail-button::before { content: counter(wz-trail); grid-row: 1 / span 2; font-size: 12px; line-height: 20px; color: var(--wz-n-500); font-variant-numeric: tabular-nums; text-align: right; padding-right: 4px; }
.wz-trail-button:hover { background: var(--wz-cerulean-50); }
.wz-trail-q { grid-column: 2; color: var(--wz-n-600); font-size: 13px; line-height: 20px; }
.wz-trail-a { grid-column: 2; color: var(--wz-prussian-500); font-weight: 500; }
.wz-trail-change { grid-column: 3; grid-row: 1 / span 2; align-self: center; font-size: 13px; color: var(--wz-cerulean-700); font-weight: 500; opacity: 0; padding: 0 4px; }
.wz-trail-button:hover .wz-trail-change, .wz-trail-button:focus-visible .wz-trail-change { opacity: 1; }
.wz-trail-button .wz-tag { grid-column: 2; justify-self: start; margin-top: 4px; }
.wz-trail-item.is-kept .wz-trail-q, .wz-trail-item.is-kept .wz-trail-a { color: var(--wz-n-500); font-weight: 400; }
.wz-trail-item.is-here { box-shadow: inset 3px 0 0 var(--wz-cerulean-500); }
.wz-trail-item.is-here .wz-trail-button { padding-left: 6px; }
.wz-finding { border: 1px solid var(--wz-n-200); border-radius: 6px; padding: 10px 12px 4px; margin-top: 8px; }
.wz-boundary { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--wz-n-200); font-size: 12px; line-height: 18px; color: var(--wz-n-600); }

/* ------------------------------------------------------------ route map */
.wz-map { display: flex; flex-direction: column; }
.wz-node { position: relative; padding: 0 0 16px 28px; }
.wz-node::before { content: ""; position: absolute; left: 7px; top: 12px; bottom: -6px; width: 2px; background: var(--wz-n-300); }
.wz-node:last-child { padding-bottom: 0; }
.wz-node:last-child::before { display: none; }
.wz-node::after { content: ""; position: absolute; left: 2px; top: 4px; width: 12px; height: 12px; border-radius: 50%; background: #fff; border: 2px solid var(--wz-n-300); }
.wz-node.is-done::before { background: var(--wz-cerulean-700); }
.wz-node.is-done::after { background: var(--wz-cerulean-700); border-color: var(--wz-cerulean-700); }
.wz-node.is-here::after { border-color: var(--wz-cerulean-500); box-shadow: 0 0 0 4px var(--wz-cerulean-100); background: var(--wz-cerulean-500); }
.wz-node-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 20px; }
.wz-node-label { font-weight: 700; font-size: 14px; color: var(--wz-prussian-500); }
.wz-node:not(.is-done):not(.is-here) .wz-node-label { color: var(--wz-n-600); font-weight: 500; }
.wz-node-answers, .wz-node-text { font-size: 13px; line-height: 20px; margin-top: 2px; }
.wz-node-text .wz-pill { margin-top: 4px; white-space: normal; }
.wz-map-empty { font-size: 13px; margin-top: 2px; }
.wz-map-designs { display: flex; flex-direction: column; margin-top: 8px; }
.wz-map-design { display: grid; grid-template-columns: minmax(0, 1fr) 20px; }
.wz-map-card { border: 1px dashed var(--wz-n-300); border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; display: flex; flex-direction: column; gap: 6px; background: #fff; }
.wz-map-design.is-compared .wz-map-card { border: 1px solid var(--wz-cerulean-700); }
.wz-map-design.is-stopped .wz-map-card { background: var(--wz-n-100); }
.wz-rail { position: relative; }
.wz-rail::before { content: ""; position: absolute; left: 9px; width: 2px; background: var(--wz-cerulean-700); top: 0; bottom: 0; }
.wz-rail::after { content: ""; position: absolute; left: 0; top: 18px; width: 11px; height: 2px; background: var(--wz-cerulean-700); }
.wz-rail-none::before, .wz-rail-none::after, .wz-rail-pass::after { display: none; }
.wz-rail-start::before { top: 18px; border-top-right-radius: 2px; }
.wz-node-comparison.has-rail { margin-right: 0; }
.wz-node-comparison.has-rail .wz-node-head::after { content: ""; flex: 1; height: 2px; min-width: 16px; margin-right: 9px; background: var(--wz-cerulean-700); align-self: center; }
.wz-node[data-node="designs"]:has(.wz-rail-start, .wz-rail-join, .wz-rail-pass) { padding-bottom: 0; }
.wz-node[data-node="designs"]:has(.wz-rail-start) .wz-map-designs::after { content: ""; display: block; width: 2px; height: 26px; margin-left: calc(100% - 11px); margin-top: -8px; background: var(--wz-cerulean-700); }
.wz-dots { display: flex; flex-wrap: wrap; gap: 4px; }
.wz-dot { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; border: 1px solid transparent; }

/* ------------------------------------------------------------ form mode */
.wz-form { display: flex; flex-direction: column; gap: 20px; }
.wz-fields { display: flex; flex-direction: column; gap: 20px; }
.wz-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wz-label { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-ink); }
.wz-input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--wz-n-300); border-radius: 4px; background: #fff; font-size: 16px; line-height: 24px; color: var(--wz-ink); }
.wz-input::placeholder { color: #8a919c; }
.wz-input:hover { border-color: var(--wz-prussian-300); }
.wz-input:focus-visible { outline: none; border-color: var(--wz-cerulean-500); box-shadow: 0 0 0 1px var(--wz-cerulean-500); border-radius: 4px; }
.wz-input[aria-invalid="true"] { border-color: var(--wz-danger); box-shadow: 0 0 0 1px var(--wz-danger); }
.wz-textarea { resize: vertical; }
.wz-input-unit { display: flex; align-items: center; gap: 10px; }
.wz-input-unit .wz-input { max-width: 240px; }
.wz-unit { font-size: 15px; color: var(--wz-n-600); }
.wz-field-help { font-size: 14px; line-height: 20px; color: var(--wz-n-600); }
.wz-field-error { font-size: 14px; line-height: 20px; color: var(--wz-danger); font-weight: 500; }
.wz-radios { display: flex; flex-direction: column; gap: 8px; }
.wz-radios-inline { flex-direction: row; flex-wrap: wrap; }
.wz-radio-row { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--wz-n-300); border-radius: 6px; cursor: pointer; font-size: 16px; color: var(--wz-prussian-500); background: #fff; }
.wz-radios-inline .wz-radio-row { min-width: 112px; }
.wz-radio-row:hover { background: var(--wz-cerulean-50); border-color: var(--wz-cerulean-500); }
.wz-radio-row:has(.wz-radio:checked) { border-color: var(--wz-cerulean-700); box-shadow: inset 0 0 0 1px var(--wz-cerulean-700); background: var(--wz-cerulean-50); font-weight: 500; }
.wz-radio-row:has(.wz-radio:focus-visible) { outline: 2px solid var(--wz-cerulean-500); outline-offset: 2px; }
.wz-group { border: 1px solid var(--wz-n-200) !important; border-radius: 6px; padding: 12px 16px 16px !important; display: flex; flex-direction: column; gap: 12px; }
.wz-group > legend { padding: 0 6px !important; margin-left: -6px; color: var(--wz-prussian-500); }
.wz-list-item { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px; }
.wz-list-item > :first-child { flex: 1 1 220px; }
.wz-list-group > .wz-btn { align-self: flex-start; }
.wz-outcome { display: flex; flex-direction: column; gap: 8px; padding: 18px 20px; border-radius: 6px; background: var(--wz-prussian-50); border-left: 0; }
.wz-outcome-positive { background: var(--wz-success-bg); }
.wz-outcome-positive .wz-title { color: #1f5c39; }
.wz-outcome-caution { background: var(--wz-warning-bg); }
.wz-outcome-caution .wz-title { color: #6b430e; }
.wz-outcome-negative { background: var(--wz-danger-bg); }
.wz-outcome-negative .wz-title { color: #8c1d17; }
.wz-reasons { display: flex; flex-direction: column; }
.wz-reason { padding: 10px 0; border-top: 1px solid var(--wz-n-200); display: flex; flex-direction: column; gap: 6px; }
.wz-reason:first-of-type { border-top: 0; padding-top: 2px; }
.wz-reason-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.wz-reason-label { font-weight: 500; color: var(--wz-prussian-500); }
.wz-rules { display: flex; flex-direction: column; gap: 4px; }
.wz-rule { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; font-size: 14px; line-height: 22px; color: var(--wz-n-600); }
.wz-rule-no { font-size: 12px; font-weight: 700; color: var(--wz-prussian-300); white-space: nowrap; }
.wz-summary { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }
.wz-summary-group { border: 1px solid var(--wz-n-200); border-radius: 6px; padding: 12px 16px; }
.wz-summary-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.wz-summary-head .wz-h4 { margin: 0; }
.wz-summary-row { display: flex; justify-content: space-between; gap: 16px; padding: 5px 0; border-top: 1px solid var(--wz-n-200); font-size: 14px; line-height: 20px; }
.wz-summary-row:first-child { border-top: 0; }
.wz-summary-row dt { color: var(--wz-n-600); }
.wz-summary-row dd { text-align: right; font-weight: 500; }
.wz-summary-row dd.wz-muted { font-weight: 400; font-style: italic; }
.wz-depth-1 dt { padding-left: 12px; } .wz-depth-2 dt { padding-left: 24px; } .wz-depth-3 dt { padding-left: 36px; }

@media (prefers-reduced-motion: reduce) { .wz * { transition: none !important; } }

/* ------------------------------------------------------------ print */
@media print {
  .wz { background: #fff; padding: 0; font-size: 11pt; line-height: 1.45; }
  .wz-top, .wz-body { max-width: none; }
  .wz-body, .wz-body:not(.wz-body-single) { display: block; }
  .wz-card, .wz-panel { box-shadow: none; border: 1px solid var(--wz-n-300); margin-bottom: 12pt; break-inside: auto; }
  .wz-side { position: static; max-height: none; overflow: visible; display: block; }
  .wz-progress, .wz-actions, .wz-restart, .wz-export, .wz-trail-change, .wz-link, .wz-export + .wz-actions, .wz-icon-chevron { display: none !important; }
  .wz-result .wz-card-body > .wz-h3:last-of-type { display: none; }
  .wz .wz-disclosure-body[hidden] { display: flex !important; }
  .wz .wz-panel-disclosure > .wz-disclosure-body[hidden] { display: block !important; }
  .wz-disclosure-button { min-height: 0; padding-top: 8pt !important; padding-bottom: 4pt !important; color: var(--wz-prussian-500); }
  .wz-design, .wz-finding, .wz-map-design, .wz-reason, .wz-summary-group, .wz-gate, .wz-trail-item { break-inside: avoid; }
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
